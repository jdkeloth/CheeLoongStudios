// Chee Loong Studios (CL App Studios) — Local & Google AI Studio Server
// Uses the same PBKDF2 + Passkey auth module as Cloudflare Workers with local file-backed KV.

import * as http from "node:http";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeStudioContent,
  draftNewProductWithGemini,
  planSiteEditWithGemini,
  slugifyId,
  cleanText
} from "./src/gemini-studio.mjs";
import {
  getAuthRecord,
  isCreatorConfigured,
  setCreatorPasscode,
  verifyCreatorPasscode,
  createCreatorSession,
  verifyRequestAuth,
  revokeCreatorSession,
  extractBearerToken,
  loadPasskeys,
  savePasskeys,
  summarizePasskeys,
  createPasskeyChallenge,
  consumePasskeyChallenge,
  verifyPasskeyAssertion,
  getStoredGeminiKey,
  saveStoredGeminiKey,
  bytesToBase64Url
} from "./src/studio-auth.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.join(PUBLIC_DIR, "data", "studio-content.json");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "assets", "uploads");
const LOCAL_AUTH_FILE = path.join(__dirname, ".studio-auth.json");
const PORT = Number(process.env.PORT) || 3088;
const HOST = process.env.HOST || "0.0.0.0";

if (typeof process.loadEnvFile === "function") {
  try {
    const envPath = path.join(__dirname, ".env");
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  } catch { /* ignore */ }
}

const SERVER_GEMINI_API_KEY = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();

let GoogleGenAI = null;
try {
  const mod = await import("@google/genai");
  GoogleGenAI = mod.GoogleGenAI || null;
} catch { /* REST fallback active */ }

function createSdkClient(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key || !GoogleGenAI) return null;
  return new GoogleGenAI({ apiKey: key });
}

function createLocalKv() {
  const readStore = () => {
    try {
      if (fs.existsSync(LOCAL_AUTH_FILE)) {
        return JSON.parse(fs.readFileSync(LOCAL_AUTH_FILE, "utf8"));
      }
    } catch { /* ignore */ }
    return {};
  };
  const writeStore = (obj) => {
    fs.writeFileSync(LOCAL_AUTH_FILE, JSON.stringify(obj, null, 2) + "\n", "utf8");
  };
  return {
    async get(key) {
      const store = readStore();
      const entry = store[key];
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        delete store[key];
        writeStore(store);
        return null;
      }
      return entry.value;
    },
    async put(key, value, opts = {}) {
      const store = readStore();
      const expiresAt = opts?.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : null;
      store[key] = { value: String(value), expiresAt };
      writeStore(store);
    },
    async delete(key) {
      const store = readStore();
      delete store[key];
      writeStore(store);
    }
  };
}

const localKv = createLocalKv();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const UPLOAD_MIME_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/svg+xml": ".svg"
};

const MAX_BODY_BYTES = 12 * 1024 * 1024;

function readJsonDataFile() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > MAX_BODY_BYTES) throw new Error("Request too large.");
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

export function createStudioServer() {
  return http.createServer(async (req, res) => {
    try {
      const protocol = req.headers["x-forwarded-proto"] || "http";
      const host = req.headers.host || `localhost:${PORT}`;
      const url = new URL(req.url || "/", `${protocol}://${host}`);
      const pathname = decodeURIComponent(url.pathname);

      if (req.method === "OPTIONS" && pathname.startsWith("/api/")) {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization"
        });
        res.end();
        return;
      }

      if (pathname === "/api/health" && req.method === "GET") {
        const data = readJsonDataFile();
        sendJson(res, 200, {
          ok: true,
          studio: data?.studio?.name || "Chee Loong Studios",
          productCount: Array.isArray(data?.products) ? data.products.length : 0
        });
        return;
      }

      if (pathname === "/api/studio/content" && req.method === "GET") {
        sendJson(res, 200, { ok: true, data: readJsonDataFile() });
        return;
      }

      if (pathname === "/api/auth/status" && req.method === "GET") {
        const authRec = await getAuthRecord(localKv);
        const passkeys = await loadPasskeys(localKv);
        const session = await verifyRequestAuth(localKv, req.headers);
        const signedIn = Boolean(session);
        const hasGeminiKey = signedIn
          ? Boolean(SERVER_GEMINI_API_KEY || (await getStoredGeminiKey(localKv)))
          : false;
        sendJson(res, 200, {
          ok: true,
          configured: Boolean(authRec),
          signedIn,
          authMethod: session?.method || null,
          email: authRec?.email || "jdkeloth@gmail.com",
          hasPasskeys: passkeys.length > 0,
          ...(signedIn ? { passkeys: summarizePasskeys(passkeys), hasGeminiKey } : {})
        });
        return;
      }

      if (pathname === "/api/auth/setup" && req.method === "POST") {
        if (await isCreatorConfigured(localKv)) {
          sendJson(res, 403, { ok: false, error: "Creator account is already set up. Please sign in." });
          return;
        }
        const body = await readJsonBody(req);
        const rec = await setCreatorPasscode(localKv, body?.email, body?.passcode);
        const token = await createCreatorSession(localKv, "passcode");
        sendJson(res, 200, {
          ok: true,
          token,
          authMethod: "passcode",
          email: rec.email,
          passkeys: [],
          hasGeminiKey: Boolean(SERVER_GEMINI_API_KEY)
        });
        return;
      }

      if (pathname === "/api/auth/login" && req.method === "POST") {
        const body = await readJsonBody(req);
        const valid = await verifyCreatorPasscode(localKv, body?.passcode);
        if (!valid) {
          sendJson(res, 401, { ok: false, error: "Incorrect passcode. Please try again." });
          return;
        }
        const token = await createCreatorSession(localKv, "passcode");
        const authRec = await getAuthRecord(localKv);
        const passkeys = await loadPasskeys(localKv);
        const hasGeminiKey = Boolean(SERVER_GEMINI_API_KEY || (await getStoredGeminiKey(localKv)));
        sendJson(res, 200, {
          ok: true,
          token,
          authMethod: "passcode",
          email: authRec?.email || "jdkeloth@gmail.com",
          passkeys: summarizePasskeys(passkeys),
          hasGeminiKey
        });
        return;
      }

      if (pathname === "/api/auth/logout" && req.method === "POST") {
        const token = extractBearerToken(req.headers);
        if (token) await revokeCreatorSession(localKv, token);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (pathname === "/api/auth/passkey/login/options" && req.method === "POST") {
        const passkeys = await loadPasskeys(localKv);
        if (!passkeys.length) {
          sendJson(res, 404, { ok: false, error: "No passkeys registered yet." });
          return;
        }
        const { challengeId, challenge } = await createPasskeyChallenge(
          localKv, "login", url.hostname, url.origin
        );
        sendJson(res, 200, {
          ok: true,
          challengeId,
          options: {
            challenge,
            rpId: url.hostname,
            userVerification: "required",
            timeout: 60000,
            allowCredentials: passkeys.map((pk) => ({ id: pk.id, type: "public-key" }))
          }
        });
        return;
      }

      if (pathname === "/api/auth/passkey/login/verify" && req.method === "POST") {
        const body = await readJsonBody(req);
        const chal = await consumePasskeyChallenge(localKv, body?.challengeId, "login");
        if (!chal) { sendJson(res, 400, { ok: false, error: "Challenge expired." }); return; }
        const passkeys = await loadPasskeys(localKv);
        const pk = passkeys.find((item) => item.id === body?.credentialId);
        if (!pk) { sendJson(res, 401, { ok: false, error: "Unrecognized passkey." }); return; }
        const verified = await verifyPasskeyAssertion({
          challengeRecord: chal,
          passkey: pk,
          clientDataJSON: body?.clientDataJSON,
          authenticatorData: body?.authenticatorData,
          signature: body?.signature
        });
        if (!verified) { sendJson(res, 401, { ok: false, error: "Passkey verification failed." }); return; }
        const token = await createCreatorSession(localKv, "passkey");
        const authRec = await getAuthRecord(localKv);
        const hasGeminiKey = Boolean(SERVER_GEMINI_API_KEY || (await getStoredGeminiKey(localKv)));
        sendJson(res, 200, {
          ok: true,
          token,
          authMethod: "passkey",
          email: authRec?.email || "jdkeloth@gmail.com",
          passkeys: summarizePasskeys(passkeys),
          hasGeminiKey
        });
        return;
      }

      const protectedPost = new Set([
        "/api/studio/content",
        "/api/studio/upload",
        "/api/gemini/draft-app",
        "/api/gemini/edit-site",
        "/api/auth/change-passcode",
        "/api/auth/gemini-key",
        "/api/auth/passkey/register/options",
        "/api/auth/passkey/register/verify",
        "/api/auth/passkey/delete"
      ]);

      if (protectedPost.has(pathname) && req.method === "POST") {
        const session = await verifyRequestAuth(localKv, req.headers);
        if (!session) {
          sendJson(res, 401, { ok: false, error: "Please sign in as Creator to make changes." });
          return;
        }
        const body = await readJsonBody(req);

        if (pathname === "/api/auth/change-passcode") {
          const valid = await verifyCreatorPasscode(localKv, body?.currentPasscode);
          if (!valid) { sendJson(res, 401, { ok: false, error: "Current passcode is incorrect." }); return; }
          const rec = await setCreatorPasscode(localKv, body?.email, body?.newPasscode);
          sendJson(res, 200, { ok: true, email: rec.email });
          return;
        }

        if (pathname === "/api/auth/gemini-key") {
          const saved = await saveStoredGeminiKey(localKv, body?.apiKey);
          sendJson(res, 200, { ok: true, hasGeminiKey: Boolean(saved || SERVER_GEMINI_API_KEY) });
          return;
        }

        if (pathname === "/api/auth/passkey/register/options") {
          const authRec = await getAuthRecord(localKv);
          const passkeys = await loadPasskeys(localKv);
          const { challengeId, challenge } = await createPasskeyChallenge(
            localKv, "register", url.hostname, url.origin
          );
          const userId = bytesToBase64Url(new TextEncoder().encode(authRec?.email || "jdkeloth@gmail.com"));
          sendJson(res, 200, {
            ok: true,
            challengeId,
            options: {
              challenge,
              rp: { name: "Chee Loong App Studios", id: url.hostname },
              user: { id: userId, name: authRec?.email || "jdkeloth@gmail.com", displayName: "Chee Loong (Creator)" },
              pubKeyCredParams: [{ type: "public-key", alg: -7 }],
              authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
              timeout: 60000,
              excludeCredentials: passkeys.map((pk) => ({ id: pk.id, type: "public-key" }))
            }
          });
          return;
        }

        if (pathname === "/api/auth/passkey/register/verify") {
          const chal = await consumePasskeyChallenge(localKv, body?.challengeId, "register");
          if (!chal) { sendJson(res, 400, { ok: false, error: "Registration expired." }); return; }
          const id = cleanText(body?.credentialId, 200);
          const spki = cleanText(body?.publicKeySpki, 600);
          if (!id || !spki) { sendJson(res, 400, { ok: false, error: "Missing passkey data." }); return; }
          const passkeys = await loadPasskeys(localKv);
          if (!passkeys.some((p) => p.id === id)) {
            passkeys.push({ id, publicKeySpki: spki, label: cleanText(body?.label, 80) || "Synced Passkey", createdAt: new Date().toISOString() });
            await savePasskeys(localKv, passkeys);
          }
          sendJson(res, 200, { ok: true, passkeys: summarizePasskeys(passkeys) });
          return;
        }

        if (pathname === "/api/auth/passkey/delete") {
          const passkeys = (await loadPasskeys(localKv)).filter((p) => p.id !== body?.credentialId);
          await savePasskeys(localKv, passkeys);
          sendJson(res, 200, { ok: true, passkeys: summarizePasskeys(passkeys) });
          return;
        }

        if (pathname === "/api/studio/content") {
          const current = readJsonDataFile();
          const normalized = normalizeStudioContent(body?.data, current);
          fs.writeFileSync(DATA_FILE, JSON.stringify(normalized, null, 2) + "\n", "utf8");
          sendJson(res, 200, { ok: true, data: normalized });
          return;
        }

        if (pathname === "/api/studio/upload") {
          const dataUrl = String(body?.dataUrl || "");
          const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (!match) { sendJson(res, 400, { ok: false, error: "Invalid image format." }); return; }
          const ext = UPLOAD_MIME_EXT[match[1].toLowerCase()];
          if (!ext) { sendJson(res, 400, { ok: false, error: "Please upload PNG, JPG, WebP, or SVG." }); return; }
          const rawBuf = Buffer.from(match[2], "base64");
          if (rawBuf.length > 6 * 1024 * 1024) { sendJson(res, 400, { ok: false, error: "Image exceeds 6 MB." }); return; }
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
          const baseName = slugifyId(String(body?.fileName || "screenshot").replace(/\.[^.]+$/, ""), "shot");
          const finalName = `${baseName}-${Date.now().toString(36)}${ext}`;
          fs.writeFileSync(path.join(UPLOADS_DIR, finalName), rawBuf);
          sendJson(res, 200, { ok: true, url: `assets/uploads/${finalName}` });
          return;
        }

        if (pathname === "/api/gemini/draft-app") {
          const effectiveKey = String(body?.byokApiKey || (await getStoredGeminiKey(localKv)) || SERVER_GEMINI_API_KEY).trim();
          const result = await draftNewProductWithGemini({
            rawNotes: body?.rawNotes || "",
            liveUrl: body?.liveUrl || "",
            githubUrl: body?.githubUrl || "",
            screenshots: Array.isArray(body?.screenshots) ? body.screenshots : [],
            existingCount: Number(body?.existingCount) || 3,
            apiKey: effectiveKey,
            sdkClient: createSdkClient(effectiveKey)
          });
          sendJson(res, 200, result);
          return;
        }

        if (pathname === "/api/gemini/edit-site") {
          const currentData = body?.currentData || readJsonDataFile();
          const effectiveKey = String(body?.byokApiKey || (await getStoredGeminiKey(localKv)) || SERVER_GEMINI_API_KEY).trim();
          const result = await planSiteEditWithGemini({
            instruction: body?.instruction || "",
            currentData,
            apiKey: effectiveKey,
            sdkClient: createSdkClient(effectiveKey)
          });
          sendJson(res, 200, result);
          return;
        }
      }

      // Static asset serving + SPA fallback
      const normalizedRel = pathname === "/" ? "/index.html" : pathname;
      const candidate = path.resolve(PUBLIC_DIR, "." + normalizedRel);
      if (candidate.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        res.end(req.method === "HEAD" ? null : fs.readFileSync(candidate));
        return;
      }

      if (!path.extname(pathname)) {
        let html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
        const clean = pathname.replace(/^\/+|\/+$/g, "");
        const parts = clean ? clean.split("/") : [];
        let view = "home";
        if (parts[0] === "products" && parts[1]) view = "product-detail";
        else if (["products", "platforms", "about", "studio"].includes(parts[0])) view = parts[0];
        if (view !== "home") {
          html = html.replace(/<div id="view-([a-z-]+)" class="page-view" data-view="([a-z-]+)"(?:\s+hidden)?>/g, (_m, id, dv) => {
            return dv === view
              ? `<div id="view-${id}" class="page-view" data-view="${dv}">`
              : `<div id="view-${id}" class="page-view" data-view="${dv}" hidden>`;
          });
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(req.method === "HEAD" ? null : html);
        return;
      }

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || "Something went wrong." });
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const server = createStudioServer();
  server.listen(PORT, HOST, () => {
    console.log(`Chee Loong Studios running at http://localhost:${PORT}`);
  });
}
