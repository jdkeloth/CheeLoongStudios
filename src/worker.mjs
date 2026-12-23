// Chee Loong Studios — Cloudflare Workers Edge Runtime
// Serves Static Assets + optional KV-backed Studio CMS + Gemini Helium Co-Author

import {
  GEMINI_STUDIO_MODEL,
  normalizeStudioContent,
  draftNewProductWithGemini,
  planSiteEditWithGemini
} from "./gemini-studio.mjs";

const KV_CONTENT_KEY = "cl_studios_content_v1";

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
            model: GEMINI_STUDIO_MODEL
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
            model: GEMINI_STUDIO_MODEL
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

      if (pathname === "/api/gemini/draft-app" && request.method === "POST") {
        const body = await request.json();
        const effectiveKey = String(env.GEMINI_API_KEY || body?.byokApiKey || "").trim();
        const result = await draftNewProductWithGemini({
          rawNotes: body?.rawNotes || "",
          liveUrl: body?.liveUrl || "",
          githubUrl: body?.githubUrl || "",
          screenshots: Array.isArray(body?.screenshots) ? body.screenshots : [],
          existingCount: Number(body?.existingCount) || 3,
          apiKey: effectiveKey
        });
        return jsonResponse(result);
      }

      if (pathname === "/api/gemini/edit-site" && request.method === "POST") {
        const body = await request.json();
        const currentData = body?.currentData || (await getCurrentContent(request, env));
        const effectiveKey = String(env.GEMINI_API_KEY || body?.byokApiKey || "").trim();
        const result = await planSiteEditWithGemini({
          instruction: body?.instruction || "",
          currentData,
          apiKey: effectiveKey
        });
        return jsonResponse(result);
      }
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Worker error" }, 500);
    }

    return env.ASSETS.fetch(request);
  }
};
