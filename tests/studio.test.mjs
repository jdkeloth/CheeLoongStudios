import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GEMINI_STUDIO_MODEL,
  sanitizeProduct,
  sanitizeAppearance,
  normalizeStudioContent,
  draftProductLocally,
  applyPatchToStudioContent
} from "../src/gemini-studio.mjs";
import worker from "../src/worker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_PATH = path.join(PUBLIC_DIR, "data", "studio-content.json");

function createMockEnv() {
  const kvStore = new Map();
  return {
    STUDIO_KV: {
      async get(key) { return kvStore.get(key) ?? null; },
      async put(key, val) { kvStore.set(key, String(val)); },
      async delete(key) { kvStore.delete(key); }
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
}

test("studio-content.json contains all 3 flagship platforms, appearance settings, and valid assets", () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  assert.equal(data.studio.name, "Chee Loong Studios");
  assert.equal(data.studio.fullName, "Chee Loong App Studios");
  assert.equal(data.studio.portfolioUrl, "https://justyn-portfolio.clappstudio.workers.dev");
  assert.equal(data.creator.socials.portfolio, "https://justyn-portfolio.clappstudio.workers.dev");
  assert.equal(data.appearance.pineColor, "#143C32");

  const ids = data.products.map((p) => p.id);
  assert.deepEqual(ids, ["justtaxlah", "stagepulsesuper", "quiethorizon"]);

  for (const prod of data.products) {
    assert.ok(prod.platforms.length >= 3);
    assert.ok(prod.screenshots.length >= 2);
    assert.ok(fs.existsSync(path.join(PUBLIC_DIR, prod.icon)));
    for (const shot of prod.screenshots) {
      assert.ok(fs.existsSync(path.join(PUBLIC_DIR, shot.src)), `Missing screenshot: ${shot.src}`);
    }
  }
  assert.ok(fs.existsSync(path.join(PUBLIC_DIR, data.creator.portrait)));
});

test("no confusing internal/technical status banners exist in public UI files", () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
  const js = fs.readFileSync(path.join(PUBLIC_DIR, "app.js"), "utf8");
  const geminiSrc = fs.readFileSync(path.join(ROOT, "src", "gemini-studio.mjs"), "utf8");
  for (const forbidden of ["Smart Local Structurer", "Disk Auto-Save", "Smart Structurer Active", "Smart Local Patcher", "Client Smart Structurer"]) {
    assert.ok(!html.includes(forbidden), `Forbidden UI string in index.html: ${forbidden}`);
    assert.ok(!js.includes(forbidden), `Forbidden UI string in app.js: ${forbidden}`);
    assert.ok(!geminiSrc.includes(forbidden), `Forbidden string in gemini-studio.mjs: ${forbidden}`);
  }
});

test("sanitizes product payloads and appearance customization", () => {
  assert.equal(GEMINI_STUDIO_MODEL, "gemini-helium");
  const clean = sanitizeProduct({
    name: "<script>alert(1)</script>HabitLeaf",
    links: { live: "javascript:alert(1)", github: "https://github.com/jdkeloth/HabitLeaf" },
    accentHex: "bad"
  }, 4);
  assert.equal(clean.name, "alert(1)HabitLeaf");
  assert.equal(clean.links.live, undefined);
  assert.equal(clean.accentHex, "#143C32");

  const ap = sanitizeAppearance({ defaultTheme: "obsidian", heroLayout: "centered", pineColor: "#22493A", fontStyle: "invalid" });
  assert.equal(ap.defaultTheme, "obsidian");
  assert.equal(ap.heroLayout, "centered");
  assert.equal(ap.pineColor, "#22493A");
  assert.equal(ap.fontStyle, "editorial");
});

test("enforces Creator login on all write/AI routes while keeping public showcase open", async () => {
  const mockEnv = createMockEnv();

  // Public reads succeed without login
  const health = await (await worker.fetch(new Request("https://cl.local/api/health"), mockEnv)).json();
  assert.equal(health.ok, true);
  assert.equal(health.productCount, 3);

  const pubContent = await (await worker.fetch(new Request("https://cl.local/api/studio/content"), mockEnv)).json();
  assert.equal(pubContent.ok, true);

  // Unauthenticated writes & AI endpoints are strictly blocked (401)
  const unauthSave = await worker.fetch(new Request("https://cl.local/api/studio/content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: pubContent.data })
  }), mockEnv);
  assert.equal(unauthSave.status, 401);

  const unauthDraft = await worker.fetch(new Request("https://cl.local/api/gemini/draft-app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rawNotes: "Test app" })
  }), mockEnv);
  assert.equal(unauthDraft.status, 401);

  // First-time Creator setup succeeds once and returns session token
  const setupRes = await (await worker.fetch(new Request("https://cl.local/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "jdkeloth@gmail.com", passcode: "StudioTestPass2026!" })
  }), mockEnv)).json();
  assert.equal(setupRes.ok, true);
  assert.ok(setupRes.token.length >= 32);

  // Second setup attempt is rejected (403)
  const setupAgain = await worker.fetch(new Request("https://cl.local/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "other@example.com", passcode: "AnotherPass999!" })
  }), mockEnv);
  assert.equal(setupAgain.status, 403);

  // Wrong passcode login rejected (401); correct passcode succeeds (200)
  const badLogin = await worker.fetch(new Request("https://cl.local/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "WrongPasscode123" })
  }), mockEnv);
  assert.equal(badLogin.status, 401);

  const goodLogin = await (await worker.fetch(new Request("https://cl.local/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "StudioTestPass2026!" })
  }), mockEnv)).json();
  assert.equal(goodLogin.ok, true);

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${goodLogin.token}` };

  // Authenticated appearance & content save succeeds
  const updated = JSON.parse(JSON.stringify(pubContent.data));
  updated.appearance.defaultTheme = "obsidian";
  updated.appearance.heroLayout = "centered";
  const saveRes = await (await worker.fetch(new Request("https://cl.local/api/studio/content", {
    method: "POST",
    headers,
    body: JSON.stringify({ data: updated })
  }), mockEnv)).json();
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.data.appearance.defaultTheme, "obsidian");
  assert.equal(saveRes.data.appearance.heroLayout, "centered");

  // Authenticated AI draft & upload succeed
  const draft = await (await worker.fetch(new Request("https://cl.local/api/gemini/draft-app", {
    method: "POST",
    headers,
    body: JSON.stringify({ rawNotes: "Created FocusPine — calm timer for Mac and Web." })
  }), mockEnv)).json();
  assert.equal(draft.ok, true);
  assert.match(draft.product.name, /FocusPine/i);
  assert.equal(draft.engine, undefined);

  const tinyPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const uploadRes = await (await worker.fetch(new Request("https://cl.local/api/studio/upload", {
    method: "POST",
    headers,
    body: JSON.stringify({ fileName: "demo.png", dataUrl: `data:image/png;base64,${tinyPngB64}` })
  }), mockEnv)).json();
  assert.equal(uploadRes.ok, true);
  const mediaRes = await worker.fetch(new Request(`https://cl.local${uploadRes.url}`), mockEnv);
  assert.equal(mediaRes.status, 200);

  // Logout revokes token
  await worker.fetch(new Request("https://cl.local/api/auth/logout", { method: "POST", headers }), mockEnv);
  const afterLogout = await worker.fetch(new Request("https://cl.local/api/studio/content", {
    method: "POST",
    headers,
    body: JSON.stringify({ data: updated })
  }), mockEnv);
  assert.equal(afterLogout.status, 401);
});

test("applyPatchToStudioContent supports appearance + product patches cleanly", () => {
  const original = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const patched = applyPatchToStudioContent(original, {
    changeSummary: "Switched to Obsidian dark mode and updated JustTaxLah",
    appearanceUpdates: { defaultTheme: "obsidian", heroLayout: "centered" },
    productUpdates: [{ id: "justtaxlah", version: "v6.2.0" }]
  });
  assert.equal(patched.appearance.defaultTheme, "obsidian");
  assert.equal(patched.appearance.heroLayout, "centered");
  assert.equal(patched.products[0].version, "v6.2.0");
  assert.equal(normalizeStudioContent(patched, original).products.length, 3);
  assert.ok(draftProductLocally({ rawNotes: "Built HabitLeaf for iOS and Web" }).name);
});
