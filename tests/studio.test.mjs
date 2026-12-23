import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GEMINI_STUDIO_MODEL,
  sanitizeProduct,
  normalizeStudioContent,
  draftProductLocally,
  applyPatchToStudioContent
} from "../src/gemini-studio.mjs";
import worker from "../src/worker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_PATH = path.join(PUBLIC_DIR, "data", "studio-content.json");

test("studio-content.json contains all 3 flagship platforms and valid local assets", () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  assert.equal(data.studio.name, "Chee Loong Studios");
  assert.equal(data.studio.fullName, "Chee Loong App Studios");
  assert.equal(data.studio.shortMark, "CL");

  const ids = data.products.map((p) => p.id);
  assert.deepEqual(ids, ["justtaxlah", "stagepulsesuper", "quiethorizon"]);

  for (const prod of data.products) {
    assert.ok(prod.name, "product name required");
    assert.ok(prod.platforms.length >= 3, `${prod.name} should list platforms`);
    assert.ok(prod.screenshots.length >= 2, `${prod.name} should include screenshots`);
    assert.ok(prod.links.github?.startsWith("https://github.com/jdkeloth/"), `${prod.name} GitHub link`);

    if (prod.icon && !prod.icon.startsWith("http")) {
      assert.ok(fs.existsSync(path.join(PUBLIC_DIR, prod.icon)), `Missing icon: ${prod.icon}`);
    }
    for (const shot of prod.screenshots) {
      assert.ok(fs.existsSync(path.join(PUBLIC_DIR, shot.src)), `Missing screenshot: ${shot.src}`);
    }
  }

  assert.ok(fs.existsSync(path.join(PUBLIC_DIR, data.creator.portrait)), "Missing creator portrait");
  assert.ok(fs.existsSync(path.join(PUBLIC_DIR, "assets/brand/cl-app-studios-logo.svg")), "Missing CL brand SVG");
});

test("uses current Gemini model and sanitizes untrusted product payloads", () => {
  assert.equal(GEMINI_STUDIO_MODEL, "gemini-helium");
  const clean = sanitizeProduct({
    name: "<script>alert(1)</script>HabitLeaf",
    links: { live: "javascript:alert(1)", github: "https://github.com/jdkeloth/HabitLeaf" },
    accentHex: "not-a-hex"
  }, 4);
  assert.equal(clean.name, "alert(1)HabitLeaf");
  assert.equal(clean.links.live, undefined);
  assert.equal(clean.links.github, "https://github.com/jdkeloth/HabitLeaf");
  assert.equal(clean.accentHex, "#143C32");
  assert.equal(clean.index, "04");
});

test("local Gemini fallback drafts a structured product from rough creator notes", () => {
  const drafted = draftProductLocally({
    rawNotes: "Built AussieTax Pro — local-first Australian ATO tax and ESPP planner for Apple and Web.",
    liveUrl: "https://aussietax.clappstudio.workers.dev",
    githubUrl: "https://github.com/jdkeloth/AussieTaxPro",
    existingCount: 3
  });
  assert.equal(drafted.index, "04");
  assert.match(drafted.name, /AussieTax Pro/i);
  assert.equal(drafted.category, "Personal Finance");
  assert.ok(drafted.platforms.some((p) => p.id === "web"));
  assert.ok(drafted.platforms.some((p) => p.id === "apple"));
  assert.equal(drafted.links.github, "https://github.com/jdkeloth/AussieTaxPro");
});

test("applyPatchToStudioContent updates non-destructively", () => {
  const original = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const patched = applyPatchToStudioContent(original, {
    changeSummary: "Updated JustTaxLah version",
    productUpdates: [{ id: "justtaxlah", version: "v6.2.0", addTechStack: ["Offline PWA"] }]
  });
  assert.equal(patched.products.length, original.products.length);
  assert.equal(patched.products[0].version, "v6.2.0");
  assert.ok(patched.products[0].techStack.includes("Offline PWA"));
  assert.equal(normalizeStudioContent(patched, original).products.length, 3);
});

test("Cloudflare Worker API responds cleanly on health, content, Gemini draft, edit, and SPA routes", async () => {
  const kvStore = new Map();
  const mockEnv = {
    STUDIO_KV: {
      async get(key) { return kvStore.get(key) ?? null; },
      async put(key, val) { kvStore.set(key, String(val)); }
    },
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        const rel = u.pathname === "/" ? "/index.html" : u.pathname;
        const candidate = path.resolve(PUBLIC_DIR, "." + rel);
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return new Response(fs.readFileSync(candidate), { status: 200 });
        }
        return new Response(fs.readFileSync(path.join(PUBLIC_DIR, "index.html")), { status: 200 });
      }
    }
  };

  const health = await (await worker.fetch(new Request("https://cl.local/api/health"), mockEnv)).json();
  assert.equal(health.ok, true);
  assert.equal(health.productCount, 3);
  assert.equal(health.runtime.persistence, "kv");

  const content = await (await worker.fetch(new Request("https://cl.local/api/studio/content"), mockEnv)).json();
  assert.equal(content.ok, true);
  assert.equal(content.data.products.length, 3);

  const draft = await (await worker.fetch(new Request("https://cl.local/api/gemini/draft-app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawNotes: "Created FocusPine — calm Pomodoro timer for Mac and Web.",
      liveUrl: "https://focuspine.clappstudio.workers.dev"
    })
  }), mockEnv)).json();
  assert.equal(draft.ok, true);
  assert.match(draft.product.name, /FocusPine/i);

  const edit = await (await worker.fetch(new Request("https://cl.local/api/gemini/edit-site", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instruction: "Update JustTaxLah to v6.2.0 with faster startup"
    })
  }), mockEnv)).json();
  assert.equal(edit.ok, true);
  assert.equal(edit.updatedContent.products[0].version, "v6.2.0");

  const spaRes = await worker.fetch(new Request("https://cl.local/products/justtaxlah"), mockEnv);
  assert.equal(spaRes.status, 200);
  const html = await spaRes.text();
  assert.match(html, /Chee Loong Studios/);

  // Verify KV-backed screenshot upload and serving
  const tinyPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const uploadRes = await (await worker.fetch(new Request("https://cl.local/api/studio/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: "demo.png", dataUrl: `data:image/png;base64,${tinyPngB64}` })
  }), mockEnv)).json();
  assert.equal(uploadRes.ok, true);
  assert.match(uploadRes.url, /^\/api\/studio\/media\//);

  const mediaRes = await worker.fetch(new Request(`https://cl.local${uploadRes.url}`), mockEnv);
  assert.equal(mediaRes.status, 200);
  assert.equal(mediaRes.headers.get("Content-Type"), "image/png");
});
