// Builds Cloudflare Workers Prebuilt Output (.cloudflare/output/v0) for `cf deploy --prebuilt`
// Generates true dedicated multi-page HTML routes so every navigation click loads its own page cleanly.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const SRC_DIR = path.join(ROOT, "src");
const OUTPUT_V0 = path.join(ROOT, ".cloudflare", "output", "v0");
const WORKER_DIR = path.join(OUTPUT_V0, "workers", "default");
const ASSETS_DIR = path.join(WORKER_DIR, "assets");
const BUNDLE_DIR = path.join(WORKER_DIR, "bundle");

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "e17e99cba981a9eca2369ae0919d5637";
const STUDIO_KV_ID = process.env.CL_STUDIO_KV_ID || "7af8995bccfb4e3598c2ef3670f7189c";
const WORKER_NAME = process.env.CL_STUDIO_WORKER_NAME || "chee-loong-studios";

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else if (entry.isFile()) fs.copyFileSync(srcPath, destPath);
  }
}

function renderStaticRouteHtml(baseHtml, { view, nav, title }) {
  let out = baseHtml.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);

  // Pre-activate the requested page view so there is zero homepage flash on page load
  out = out.replace(/<div id="view-([a-z-]+)" class="page-view" data-view="([a-z-]+)"(?:\s+hidden)?>/g, (_m, id, dv) => {
    return dv === view
      ? `<div id="view-${id}" class="page-view" data-view="${dv}">`
      : `<div id="view-${id}" class="page-view" data-view="${dv}" hidden>`;
  });

  // Pre-highlight the active navigation item
  out = out.replace(/\saria-current="page"/g, "");
  out = out.replace(new RegExp(`(data-nav="${nav}")`, "g"), `$1 aria-current="page"`);
  return out;
}

fs.rmSync(path.join(ROOT, ".cloudflare"), { recursive: true, force: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(BUNDLE_DIR, { recursive: true });

copyDir(PUBLIC_DIR, ASSETS_DIR);
fs.copyFileSync(path.join(SRC_DIR, "worker.mjs"), path.join(BUNDLE_DIR, "worker.mjs"));
fs.copyFileSync(path.join(SRC_DIR, "gemini-studio.mjs"), path.join(BUNDLE_DIR, "gemini-studio.mjs"));
fs.copyFileSync(path.join(SRC_DIR, "studio-auth.mjs"), path.join(BUNDLE_DIR, "studio-auth.mjs"));

// Generate dedicated static HTML route files for every studio page & product showcase
const baseHtml = fs.readFileSync(path.join(ASSETS_DIR, "index.html"), "utf8");
const studioJson = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "data", "studio-content.json"), "utf8"));
const studioName = studioJson?.studio?.name || "Chee Loong Studios";

const routePages = [
  { outPath: "products/index.html", view: "products", nav: "products", title: `Products — ${studioName}` },
  { outPath: "platforms/index.html", view: "platforms", nav: "platforms", title: `Platform Availability — ${studioName}` },
  { outPath: "about/index.html", view: "about", nav: "about", title: `About &amp; Creator — ${studioName}` },
  { outPath: "studio/index.html", view: "studio", nav: "studio", title: `Creator Sign In — ${studioName}` },
  ...(studioJson.products || []).map((p) => ({
    outPath: `products/${p.id}/index.html`,
    view: "product-detail",
    nav: "products",
    title: `${p.name} — ${studioName}`
  }))
];

for (const page of routePages) {
  const fullTarget = path.join(ASSETS_DIR, page.outPath);
  fs.mkdirSync(path.dirname(fullTarget), { recursive: true });
  fs.writeFileSync(fullTarget, renderStaticRouteHtml(baseHtml, page), "utf8");
}

fs.writeFileSync(
  path.join(OUTPUT_V0, "config.json"),
  JSON.stringify({ accountId: ACCOUNT_ID, buildContext: { isPreview: false } }, null, 2) + "\n"
);

const workerConfig = {
  name: WORKER_NAME,
  compatibilityDate: "2026-12-23",
  workersDev: true,
  observability: {
    enabled: true,
    traces: {
      enabled: true
    }
  },
  assets: {
    htmlHandling: "drop-trailing-slash",
    notFoundHandling: "single-page-application",
    runWorkerFirst: ["/api/*"]
  },
  env: {
    ASSETS: { type: "assets" },
    STUDIO_KV: { type: "kv", id: STUDIO_KV_ID },
    AI: { type: "ai" }
  },
  manifest: {
    type: "complete",
    mainModule: "worker.mjs",
    modules: {
      "worker.mjs": { type: "esm" },
      "gemini-studio.mjs": { type: "esm" },
      "studio-auth.mjs": { type: "esm" }
    }
  }
};

fs.writeFileSync(
  path.join(WORKER_DIR, "worker.config.json"),
  JSON.stringify(workerConfig, null, 2) + "\n"
);

console.log(`Built Cloudflare Workers multi-page bundle (${routePages.length + 1} routes) -> ${OUTPUT_V0}`);
