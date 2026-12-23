// Chee Loong Studios — Cloudflare Workers Edge Runtime
// Serves Static Assets + KV-backed Studio CMS & Media Uploads +
// Google Gemini (gemini-helium) Co-Author with Cloudflare Workers AI fallback.

import {
  GEMINI_STUDIO_MODEL,
  normalizeStudioContent,
  sanitizeProduct,
  draftNewProductWithGemini,
  planSiteEditWithGemini,
  applyPatchToStudioContent,
  slugifyId,
  cleanText,
  safeUrl
} from "./gemini-studio.mjs";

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
      "Access-Control-Allow-Headers": "Content-Type"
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
      try { return JSON.parse(saved); } catch { /* fallback to bundle */ }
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
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    try {
      if (pathname === "/api/health") {
        const data = await getCurrentContent(request, env);
        return jsonResponse({
          ok: true,
          studio: data?.studio?.name || "Chee Loong Studios",
          productCount: Array.isArray(data?.products) ? data.products.length : 0,
          runtime: {
            persistence: env.STUDIO_KV ? "kv" : "browser",
            geminiConfigured: Boolean(env.GEMINI_API_KEY),
            workersAiReady: Boolean(env.AI),
            model: env.GEMINI_API_KEY ? GEMINI_STUDIO_MODEL : (env.AI ? "Cloudflare Workers AI + Gemini Ready" : GEMINI_STUDIO_MODEL)
          }
        });
      }

      if (pathname === "/api/studio/content" && request.method === "GET") {
        const data = await getCurrentContent(request, env);
        return jsonResponse({
          ok: true,
          data,
          runtime: {
            persistence: env.STUDIO_KV ? "kv" : "browser",
            geminiConfigured: Boolean(env.GEMINI_API_KEY),
            workersAiReady: Boolean(env.AI),
            model: env.GEMINI_API_KEY ? GEMINI_STUDIO_MODEL : (env.AI ? "Workers AI / Gemini Ready" : GEMINI_STUDIO_MODEL)
          }
        });
      }

      if (pathname === "/api/studio/content" && request.method === "POST") {
        const body = await request.json();
        const current = await getCurrentContent(request, env);
        const normalized = normalizeStudioContent(body?.data, current);
        if (env.STUDIO_KV) {
          await env.STUDIO_KV.put(KV_CONTENT_KEY, JSON.stringify(normalized));
        }
        return jsonResponse({ ok: true, data: normalized });
      }

      if (pathname === "/api/studio/upload" && request.method === "POST") {
        const body = await request.json();
        const dataUrl = String(body?.dataUrl || "");
        const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (!match) return jsonResponse({ ok: false, error: "Invalid image data URL." }, 400);
        const mime = match[1].toLowerCase();
        if (!ALLOWED_MEDIA_MIMES.has(mime)) {
          return jsonResponse({ ok: false, error: `Unsupported image type: ${mime}` }, 400);
        }
        const b64 = match[2];
        if (b64.length > 5_500_000) {
          return jsonResponse({ ok: false, error: "Image too large (max ~4 MB for edge KV)." }, 400);
        }
        if (!env.STUDIO_KV) {
          return jsonResponse({ ok: true, url: dataUrl });
        }
        const base = slugifyId(String(body?.fileName || "shot").replace(/\.[^.]+$/, ""), "shot");
        const mediaId = `${base}-${Date.now().toString(36)}`;
        await env.STUDIO_KV.put(
          `${KV_MEDIA_PREFIX}${mediaId}`,
          JSON.stringify({ mime, b64 })
        );
        return jsonResponse({ ok: true, url: `/api/studio/media/${mediaId}` });
      }

      if (pathname.startsWith("/api/studio/media/") && request.method === "GET") {
        if (!env.STUDIO_KV) return new Response("Not Found", { status: 404 });
        const mediaId = pathname.slice("/api/studio/media/".length).replace(/[^a-zA-Z0-9_-]/g, "");
        if (!mediaId) return new Response("Not Found", { status: 404 });
        const raw = await env.STUDIO_KV.get(`${KV_MEDIA_PREFIX}${mediaId}`);
        if (!raw) return new Response("Not Found", { status: 404 });
        const parsed = JSON.parse(raw);
        const bytes = base64ToUint8Array(parsed.b64);
        return new Response(bytes, {
          status: 200,
          headers: {
            "Content-Type": parsed.mime || "image/png",
            "Cache-Control": "public, max-age=31536000, immutable"
          }
        });
      }

      if (pathname === "/api/gemini/draft-app" && request.method === "POST") {
        const body = await request.json();
        const effectiveKey = String(env.GEMINI_API_KEY || body?.byokApiKey || "").trim();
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

        // Zero-setup Cloudflare Workers AI cloud drafting when GEMINI_API_KEY is not yet configured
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
              return jsonResponse({
                ok: true,
                engine: "Cloudflare Workers AI (Built-in Edge AI · Add GEMINI_API_KEY for Gemini Helium)",
                usedGemini: false,
                product
              });
            }
          } catch { /* fallback cleanly */ }
        }

        const fallback = await draftNewProductWithGemini({
          rawNotes, liveUrl, githubUrl, screenshots, existingCount, apiKey: ""
        });
        return jsonResponse(fallback);
      }

      if (pathname === "/api/gemini/edit-site" && request.method === "POST") {
        const body = await request.json();
        const currentData = body?.currentData || (await getCurrentContent(request, env));
        const effectiveKey = String(env.GEMINI_API_KEY || body?.byokApiKey || "").trim();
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
              studio: { heroHeadline: currentData.studio.heroHeadline, heroSubheadline: currentData.studio.heroSubheadline, tagline: currentData.studio.tagline },
              creator: { roleSubtitle: currentData.creator.roleSubtitle, bio: currentData.creator.bio, philosophy: currentData.creator.philosophy },
              products: (currentData.products || []).map((p) => ({ id: p.id, name: p.name, version: p.version, status: p.status }))
            };
            const patch = await runWorkersAiJson(
              env,
              "You are the Studio CMS Editor for Chee Loong App Studios. Return ONLY valid JSON with keys: changeSummary (string), optional studioUpdates ({heroHeadline, heroSubheadline, tagline}), optional creatorUpdates ({roleSubtitle, bio, philosophy, addCertification:{title,issuer,date,url}}), optional productUpdates (array of {id, version, status, tagline, summary, addHighlights, addTechStack, updatePlatformStatus:{platformId,status}}). Keep changes strictly non-destructive.",
              `Current snapshot:\n${JSON.stringify(snapshot)}\n\nCreator request:\n${instruction}`
            );
            if (patch?.changeSummary) {
              return jsonResponse({
                ok: true,
                engine: "Cloudflare Workers AI (Built-in Edge AI · Add GEMINI_API_KEY for Gemini Helium)",
                usedGemini: false,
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
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Worker error" }, 500);
    }

    return env.ASSETS.fetch(request);
  }
};
