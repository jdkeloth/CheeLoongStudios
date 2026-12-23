// Chee Loong Studios — Cloudflare Workers Edge Runtime
// Public Showcase + Server-Enforced Creator Login (PBKDF2-SHA256 & WebAuthn Passkeys)
// + KV-backed Studio CMS, Appearance Customizer, Media Uploads & Gemini Co-Author.

import {
  normalizeStudioContent,
  sanitizeProduct,
  draftNewProductWithGemini,
  planSiteEditWithGemini,
  applyPatchToStudioContent,
  slugifyId,
  cleanText,
  safeUrl
} from "./gemini-studio.mjs";
import {
  getAuthRecord,
  isCreatorConfigured,
  setCreatorPasscode,
  verifyCreatorPasscode,
  createCreatorSession,
  verifyRequestAuth,
  revokeCreatorSession,
  extractBearerToken,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogin,
  loadPasskeys,
  savePasskeys,
  summarizePasskeys,
  createPasskeyChallenge,
  consumePasskeyChallenge,
  verifyPasskeyAssertion,
  getStoredGeminiKey,
  saveStoredGeminiKey,
  bytesToBase64Url
} from "./studio-auth.mjs";

const KV_CONTENT_KEY = "cl_studios_content_v1";
const KV_MEDIA_PREFIX = "cl_studios_media:";
const WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const ALLOWED_MEDIA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml"
]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
}

function parseJsonLoose(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return null;
  try { return JSON.parse(trimmed); } catch { /* continue */ }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try { return JSON.parse(fenced[1].trim()); } catch { /* continue */ }
  }
  const s = trimmed.indexOf("{");
  const e = trimmed.lastIndexOf("}");
  if (s !== -1 && e > s) {
    try { return JSON.parse(trimmed.slice(s, e + 1)); } catch { /* continue */ }
  }
  return null;
}

async function runWorkersAiJson(env, systemPrompt, userPrompt) {
  if (!env.AI || typeof env.AI.run !== "function") return null;
  const out = await env.AI.run(WORKERS_AI_MODEL, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ],
    max_tokens: 1400,
    temperature: 0.35
  });
  const text = typeof out === "string"
    ? out
    : (out?.response || out?.choices?.[0]?.message?.content || "");
  return parseJsonLoose(text);
}

async function loadBundledContent(request, env) {
  const assetUrl = new URL("/data/studio-content.json", request.url);
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
  if (!res.ok) throw new Error("Missing bundled studio-content.json");
  return res.json();
}

async function getCurrentContent(request, env) {
  if (env.STUDIO_KV) {
    const saved = await env.STUDIO_KV.get(KV_CONTENT_KEY);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* fallback */ }
    }
  }
  return loadBundledContent(request, env);
}

function base64ToUint8Array(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function resolveEffectiveGeminiKey(env, body) {
  const fromBody = String(body?.byokApiKey || "").trim();
  if (fromBody) return fromBody;
  const fromKv = await getStoredGeminiKey(env.STUDIO_KV);
  if (fromKv) return fromKv;
  return String(env.GEMINI_API_KEY || "").trim();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS" && pathname.startsWith("/api/")) {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization"
        }
      });
    }

    try {
      // ==================== PUBLIC HEALTH & CONTENT ====================
      if (pathname === "/api/health" && request.method === "GET") {
        const data = await getCurrentContent(request, env);
        return jsonResponse({
          ok: true,
          studio: data?.studio?.name || "Chee Loong Studios",
          productCount: Array.isArray(data?.products) ? data.products.length : 0
        });
      }

      if (pathname === "/api/studio/content" && request.method === "GET") {
        const data = await getCurrentContent(request, env);
        return jsonResponse({ ok: true, data });
      }

      if (pathname.startsWith("/api/studio/media/") && request.method === "GET") {
        if (!env.STUDIO_KV) return new Response("Not Found", { status: 404 });
        const mediaId = pathname.slice("/api/studio/media/".length).replace(/[^a-zA-Z0-9_-]/g, "");
        if (!mediaId) return new Response("Not Found", { status: 404 });
        const raw = await env.STUDIO_KV.get(`${KV_MEDIA_PREFIX}${mediaId}`);
        if (!raw) return new Response("Not Found", { status: 404 });
        const parsed = JSON.parse(raw);
        return new Response(base64ToUint8Array(parsed.b64), {
          status: 200,
          headers: {
            "Content-Type": parsed.mime || "image/png",
            "Cache-Control": "public, max-age=31536000, immutable"
          }
        });
      }

      // ==================== CREATOR AUTHENTICATION ====================
      if (pathname === "/api/auth/status" && request.method === "GET") {
        const authRec = await getAuthRecord(env.STUDIO_KV);
        const passkeys = await loadPasskeys(env.STUDIO_KV);
        const session = await verifyRequestAuth(env.STUDIO_KV, request.headers);
        const signedIn = Boolean(session);
        const hasGeminiKey = signedIn
          ? Boolean(env.GEMINI_API_KEY || (await getStoredGeminiKey(env.STUDIO_KV)))
          : false;
        return jsonResponse({
          ok: true,
          configured: Boolean(authRec),
          signedIn,
          authMethod: session?.method || null,
          email: authRec?.email || "jdkeloth@gmail.com",
          hasPasskeys: passkeys.length > 0,
          ...(signedIn ? { passkeys: summarizePasskeys(passkeys), hasGeminiKey } : {})
        });
      }

      if (pathname === "/api/auth/setup" && request.method === "POST") {
        if (!env.STUDIO_KV) return jsonResponse({ ok: false, error: "Storage unavailable." }, 503);
        if (await isCreatorConfigured(env.STUDIO_KV)) {
          return jsonResponse({ ok: false, error: "Creator account is already set up. Please sign in." }, 403);
        }
        const body = await request.json();
        const rec = await setCreatorPasscode(env.STUDIO_KV, body?.email, body?.passcode);
        const token = await createCreatorSession(env.STUDIO_KV, "passcode");
        return jsonResponse({
          ok: true,
          token,
          authMethod: "passcode",
          email: rec.email,
          passkeys: [],
          hasGeminiKey: Boolean(env.GEMINI_API_KEY)
        });
      }

      if (pathname === "/api/auth/login" && request.method === "POST") {
        if (!env.STUDIO_KV) return jsonResponse({ ok: false, error: "Storage unavailable." }, 503);
        const clientIp = request.headers.get("CF-Connecting-IP") || "client";
        const rl = await checkLoginRateLimit(env.STUDIO_KV, clientIp);
        if (!rl.allowed) return jsonResponse({ ok: false, error: rl.message }, 429);

        const body = await request.json();
        const valid = await verifyCreatorPasscode(env.STUDIO_KV, body?.passcode);
        if (!valid) {
          await recordFailedLogin(env.STUDIO_KV, rl);
          return jsonResponse({ ok: false, error: "Incorrect passcode. Please try again." }, 401);
        }
        await clearFailedLogin(env.STUDIO_KV, rl);
        const token = await createCreatorSession(env.STUDIO_KV, "passcode");
        const authRec = await getAuthRecord(env.STUDIO_KV);
        const passkeys = await loadPasskeys(env.STUDIO_KV);
        const hasGeminiKey = Boolean(env.GEMINI_API_KEY || (await getStoredGeminiKey(env.STUDIO_KV)));
        return jsonResponse({
          ok: true,
          token,
          authMethod: "passcode",
          email: authRec?.email || "jdkeloth@gmail.com",
          passkeys: summarizePasskeys(passkeys),
          hasGeminiKey
        });
      }

      if (pathname === "/api/auth/logout" && request.method === "POST") {
        const token = extractBearerToken(request.headers);
        if (token) await revokeCreatorSession(env.STUDIO_KV, token);
        return jsonResponse({ ok: true });
      }

      if (pathname === "/api/auth/passkey/login/options" && request.method === "POST") {
        const passkeys = await loadPasskeys(env.STUDIO_KV);
        if (!passkeys.length) {
          return jsonResponse({ ok: false, error: "No passkeys registered yet. Sign in with your passcode first." }, 404);
        }
        const { challengeId, challenge } = await createPasskeyChallenge(
          env.STUDIO_KV, "login", url.hostname, url.origin
        );
        return jsonResponse({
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
      }

      if (pathname === "/api/auth/passkey/login/verify" && request.method === "POST") {
        const body = await request.json();
        const chal = await consumePasskeyChallenge(env.STUDIO_KV, body?.challengeId, "login");
        if (!chal) return jsonResponse({ ok: false, error: "Sign-in challenge expired. Please try again." }, 400);
        const passkeys = await loadPasskeys(env.STUDIO_KV);
        const pk = passkeys.find((item) => item.id === body?.credentialId);
        if (!pk) return jsonResponse({ ok: false, error: "Unrecognized passkey." }, 401);

        const verified = await verifyPasskeyAssertion({
          challengeRecord: chal,
          passkey: pk,
          clientDataJSON: body?.clientDataJSON,
          authenticatorData: body?.authenticatorData,
          signature: body?.signature
        });
        if (!verified) return jsonResponse({ ok: false, error: "Passkey verification failed." }, 401);

        const token = await createCreatorSession(env.STUDIO_KV, "passkey");
        const authRec = await getAuthRecord(env.STUDIO_KV);
        const hasGeminiKey = Boolean(env.GEMINI_API_KEY || (await getStoredGeminiKey(env.STUDIO_KV)));
        return jsonResponse({
          ok: true,
          token,
          authMethod: "passkey",
          email: authRec?.email || "jdkeloth@gmail.com",
          passkeys: summarizePasskeys(passkeys),
          hasGeminiKey
        });
      }

      // ==================== AUTHENTICATED CREATOR ENDPOINTS ====================
      const protectedPostRoutes = new Set([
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

      if (protectedPostRoutes.has(pathname) && request.method === "POST") {
        const session = await verifyRequestAuth(env.STUDIO_KV, request.headers);
        if (!session) {
          return jsonResponse({ ok: false, error: "Please sign in as Creator to make changes." }, 401);
        }

        const body = await request.json();

        if (pathname === "/api/auth/change-passcode") {
          const valid = await verifyCreatorPasscode(env.STUDIO_KV, body?.currentPasscode);
          if (!valid) return jsonResponse({ ok: false, error: "Current passcode is incorrect." }, 401);
          const rec = await setCreatorPasscode(env.STUDIO_KV, body?.email, body?.newPasscode);
          return jsonResponse({ ok: true, email: rec.email });
        }

        if (pathname === "/api/auth/gemini-key") {
          const saved = await saveStoredGeminiKey(env.STUDIO_KV, body?.apiKey);
          return jsonResponse({ ok: true, hasGeminiKey: Boolean(saved || env.GEMINI_API_KEY) });
        }

        if (pathname === "/api/auth/passkey/register/options") {
          const authRec = await getAuthRecord(env.STUDIO_KV);
          const passkeys = await loadPasskeys(env.STUDIO_KV);
          const { challengeId, challenge } = await createPasskeyChallenge(
            env.STUDIO_KV, "register", url.hostname, url.origin
          );
          const userId = bytesToBase64Url(new TextEncoder().encode(authRec?.email || "jdkeloth@gmail.com"));
          return jsonResponse({
            ok: true,
            challengeId,
            options: {
              challenge,
              rp: { name: "Chee Loong App Studios", id: url.hostname },
              user: {
                id: userId,
                name: authRec?.email || "jdkeloth@gmail.com",
                displayName: "Chee Loong (Creator)"
              },
              pubKeyCredParams: [{ type: "public-key", alg: -7 }],
              authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
              timeout: 60000,
              excludeCredentials: passkeys.map((pk) => ({ id: pk.id, type: "public-key" }))
            }
          });
        }

        if (pathname === "/api/auth/passkey/register/verify") {
          const chal = await consumePasskeyChallenge(env.STUDIO_KV, body?.challengeId, "register");
          if (!chal) return jsonResponse({ ok: false, error: "Registration expired. Please try again." }, 400);
          const id = cleanText(body?.credentialId, 200);
          const spki = cleanText(body?.publicKeySpki, 600);
          if (!id || !spki) return jsonResponse({ ok: false, error: "Missing passkey public key." }, 400);
          const passkeys = await loadPasskeys(env.STUDIO_KV);
          if (!passkeys.some((p) => p.id === id)) {
            passkeys.push({
              id,
              publicKeySpki: spki,
              label: cleanText(body?.label, 80) || "Synced Passkey",
              createdAt: new Date().toISOString()
            });
            await savePasskeys(env.STUDIO_KV, passkeys);
          }
          return jsonResponse({ ok: true, passkeys: summarizePasskeys(passkeys) });
        }

        if (pathname === "/api/auth/passkey/delete") {
          const passkeys = (await loadPasskeys(env.STUDIO_KV)).filter((p) => p.id !== body?.credentialId);
          await savePasskeys(env.STUDIO_KV, passkeys);
          return jsonResponse({ ok: true, passkeys: summarizePasskeys(passkeys) });
        }

        if (pathname === "/api/studio/content") {
          const current = await getCurrentContent(request, env);
          const normalized = normalizeStudioContent(body?.data, current);
          if (env.STUDIO_KV) {
            await env.STUDIO_KV.put(KV_CONTENT_KEY, JSON.stringify(normalized));
          }
          return jsonResponse({ ok: true, data: normalized });
        }

        if (pathname === "/api/studio/upload") {
          const dataUrl = String(body?.dataUrl || "");
          const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (!match) return jsonResponse({ ok: false, error: "Invalid image format." }, 400);
          const mime = match[1].toLowerCase();
          if (!ALLOWED_MEDIA_MIMES.has(mime)) {
            return jsonResponse({ ok: false, error: "Please upload a PNG, JPG, WebP, or SVG image." }, 400);
          }
          const b64 = match[2];
          if (b64.length > 5_500_000) {
            return jsonResponse({ ok: false, error: "Please upload an image under 4 MB." }, 400);
          }
          if (!env.STUDIO_KV) return jsonResponse({ ok: true, url: dataUrl });
          const base = slugifyId(String(body?.fileName || "shot").replace(/\.[^.]+$/, ""), "shot");
          const mediaId = `${base}-${Date.now().toString(36)}`;
          await env.STUDIO_KV.put(`${KV_MEDIA_PREFIX}${mediaId}`, JSON.stringify({ mime, b64 }));
          return jsonResponse({ ok: true, url: `/api/studio/media/${mediaId}` });
        }

        if (pathname === "/api/gemini/draft-app") {
          const effectiveKey = await resolveEffectiveGeminiKey(env, body);
          const rawNotes = cleanText(body?.rawNotes || "", 4000);
          const liveUrl = String(body?.liveUrl || "").trim();
          const githubUrl = String(body?.githubUrl || "").trim();
          const screenshots = Array.isArray(body?.screenshots) ? body.screenshots : [];
          const existingCount = Number(body?.existingCount) || 3;

          if (effectiveKey) {
            const result = await draftNewProductWithGemini({
              rawNotes, liveUrl, githubUrl, screenshots, existingCount, apiKey: effectiveKey
            });
            return jsonResponse(result);
          }

          if (env.AI && rawNotes) {
            try {
              const parsed = await runWorkersAiJson(
                env,
                "You are the Editorial Product Copywriter for Chee Loong App Studios (CL App Studios). Return ONLY valid JSON (no markdown) with keys: name, subtitle, version, category, accentHex, status, tagline, summary, description, highlights (4-6 strings), platforms (array of {id,name,detail,status,url}), techStack (3-6 strings). Never invent URLs not provided.",
                `Creator rough notes:\n${rawNotes}\nLive URL: ${liveUrl || "(none)"}\nGitHub URL: ${githubUrl || "(none)"}`
              );
              if (parsed?.name) {
                const mappedShots = screenshots.map((s, idx) => ({
                  src: s.src || s.dataUrl || "",
                  title: s.title || `${parsed.name} Preview ${idx + 1}`,
                  caption: s.caption || ""
                })).filter((s) => s.src);
                const product = sanitizeProduct({
                  ...parsed,
                  screenshots: mappedShots,
                  links: {
                    live: safeUrl(liveUrl),
                    aiStudio: /aistudio\.google\.com/i.test(liveUrl) ? safeUrl(liveUrl) : "",
                    github: safeUrl(githubUrl)
                  }
                }, existingCount + 1);
                return jsonResponse({ ok: true, usedGemini: true, product });
              }
            } catch { /* fallback cleanly */ }
          }

          const fallback = await draftNewProductWithGemini({
            rawNotes, liveUrl, githubUrl, screenshots, existingCount, apiKey: ""
          });
          return jsonResponse(fallback);
        }

        if (pathname === "/api/gemini/edit-site") {
          const currentData = body?.currentData || (await getCurrentContent(request, env));
          const effectiveKey = await resolveEffectiveGeminiKey(env, body);
          const instruction = cleanText(body?.instruction || "", 2000);

          if (effectiveKey) {
            const result = await planSiteEditWithGemini({
              instruction, currentData, apiKey: effectiveKey
            });
            return jsonResponse(result);
          }

          if (env.AI && instruction) {
            try {
              const snapshot = {
                appearance: currentData.appearance,
                studio: { heroHeadline: currentData.studio.heroHeadline, heroSubheadline: currentData.studio.heroSubheadline, tagline: currentData.studio.tagline },
                creator: { roleSubtitle: currentData.creator.roleSubtitle, bio: currentData.creator.bio, philosophy: currentData.creator.philosophy },
                products: (currentData.products || []).map((p) => ({ id: p.id, name: p.name, version: p.version, status: p.status }))
              };
              const patch = await runWorkersAiJson(
                env,
                "You are the Studio Editor for Chee Loong App Studios. Return ONLY valid JSON with keys: changeSummary (string), optional appearanceUpdates ({defaultTheme, pineColor, goldColor, bgColor, fontStyle, heroLayout, cornerStyle}), optional studioUpdates ({heroHeadline, heroSubheadline, tagline}), optional creatorUpdates ({roleSubtitle, bio, philosophy, addCertification:{title,issuer,date,url}}), optional productUpdates (array of {id, version, status, tagline, summary, addHighlights, addTechStack, updatePlatformStatus:{platformId,status}}). Keep changes strictly non-destructive.",
                `Current snapshot:\n${JSON.stringify(snapshot)}\n\nCreator request:\n${instruction}`
              );
              if (patch?.changeSummary) {
                return jsonResponse({
                  ok: true,
                  usedGemini: true,
                  patch,
                  updatedContent: applyPatchToStudioContent(currentData, patch)
                });
              }
            } catch { /* fallback cleanly */ }
          }

          const fallback = await planSiteEditWithGemini({
            instruction, currentData, apiKey: ""
          });
          return jsonResponse(fallback);
        }
      }
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Something went wrong. Please try again." }, 500);
    }

    return env.ASSETS.fetch(request);
  }
};
