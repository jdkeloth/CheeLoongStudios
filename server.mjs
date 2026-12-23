// Chee Loong Studios (CL App Studios) — Local & Google AI Studio Preview Server
// Serves Static WebApp + Disk-Persisted Studio CMS + Gemini Helium Co-Author APIs

import * as http from "node:http";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GEMINI_STUDIO_MODEL,
  normalizeStudioContent,
  draftNewProductWithGemini,
  planSiteEditWithGemini,
  slugifyId
} from "./src/gemini-studio.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.join(PUBLIC_DIR, "data", "studio-content.json");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "assets", "uploads");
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
} catch {
  // Optional if node_modules not installed yet; REST Interactions API fallback works out-of-the-box.
}

function createSdkClient(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key || !GoogleGenAI) return null;
  return new GoogleGenAI({ apiKey: key });
}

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

const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB

function readJsonDataFile() {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > MAX_BODY_BYTES) throw new Error("Request body exceeds 12 MB limit.");
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

export function createStudioServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || `localhost:${PORT}`}`);
      const pathname = decodeURIComponent(url.pathname);

      if (req.method === "OPTIONS" && pathname.startsWith("/api/")) {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        });
        res.end();
        return;
      }

      if (pathname === "/api/health" && req.method === "GET") {
        const data = readJsonDataFile();
        sendJson(res, 200, {
          ok: true,
          studio: data?.studio?.name || "Chee Loong Studios",
          productCount: Array.isArray(data?.products) ? data.products.length : 0,
          runtime: {
            persistence: "disk",
            geminiConfigured: Boolean(SERVER_GEMINI_API_KEY),
            sdkLoaded: Boolean(GoogleGenAI),
            model: GEMINI_STUDIO_MODEL
          }
        });
        return;
      }

      if (pathname === "/api/studio/content" && req.method === "GET") {
        const data = readJsonDataFile();
        sendJson(res, 200, {
          ok: true,
          data,
          runtime: {
            persistence: "disk",
            geminiConfigured: Boolean(SERVER_GEMINI_API_KEY),
            model: GEMINI_STUDIO_MODEL
          }
        });
        return;
      }

      if (pathname === "/api/studio/content" && req.method === "POST") {
        const body = await readJsonBody(req);
        const current = readJsonDataFile();
        const normalized = normalizeStudioContent(body?.data, current);
        fs.writeFileSync(DATA_FILE, JSON.stringify(normalized, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true, data: normalized });
        return;
      }

      if (pathname === "/api/studio/upload" && req.method === "POST") {
        const body = await readJsonBody(req);
        const dataUrl = String(body?.dataUrl || "");
        const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (!match) {
          sendJson(res, 400, { ok: false, error: "Invalid image data URL." });
          return;
        }
        const mime = match[1].toLowerCase();
        const ext = UPLOAD_MIME_EXT[mime];
        if (!ext) {
          sendJson(res, 400, { ok: false, error: `Unsupported image type: ${mime}` });
          return;
        }
        const rawBuf = Buffer.from(match[2], "base64");
        if (rawBuf.length > 6 * 1024 * 1024) {
          sendJson(res, 400, { ok: false, error: "Uploaded image exceeds 6 MB." });
          return;
        }
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        const baseName = slugifyId(String(body?.fileName || "screenshot").replace(/\.[^.]+$/, ""), "shot");
        const finalName = `${baseName}-${Date.now().toString(36)}${ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, finalName), rawBuf);
        sendJson(res, 200, { ok: true, url: `assets/uploads/${finalName}` });
        return;
      }

      if (pathname === "/api/gemini/draft-app" && req.method === "POST") {
        const body = await readJsonBody(req);
        const effectiveKey = SERVER_GEMINI_API_KEY || String(body?.byokApiKey || "").trim();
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

      if (pathname === "/api/gemini/edit-site" && req.method === "POST") {
        const body = await readJsonBody(req);
        const currentData = body?.currentData || readJsonDataFile();
        const effectiveKey = SERVER_GEMINI_API_KEY || String(body?.byokApiKey || "").trim();
        const result = await planSiteEditWithGemini({
          instruction: body?.instruction || "",
          currentData,
          apiKey: effectiveKey,
          sdkClient: createSdkClient(effectiveKey)
        });
        sendJson(res, 200, result);
        return;
      }

      // Static asset serving + SPA fallback
      const normalizedRel = pathname === "/" ? "/index.html" : pathname;
      const candidate = path.resolve(PUBLIC_DIR, "." + normalizedRel);
      if (candidate.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        const mime = MIME_TYPES[ext] || "application/octet-stream";
        const data = req.method === "HEAD" ? null : fs.readFileSync(candidate);
        res.writeHead(200, { "Content-Type": mime });
        res.end(data);
        return;
      }

      if (!path.extname(pathname)) {
        const html = req.method === "HEAD" ? null : fs.readFileSync(path.join(PUBLIC_DIR, "index.html"));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
    } catch (err) {
      console.error("[Chee Loong Studios Server Error]", err?.message || err);
      sendJson(res, 500, { ok: false, error: err?.message || "Internal server error" });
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
