// Builds Cloudflare Workers Prebuilt Output (.cloudflare/output/v0) for `cf deploy --prebuilt`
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
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else if (entry.isFile()) fs.copyFileSync(srcPath, destPath);
  }
}

fs.rmSync(path.join(ROOT, ".cloudflare"), { recursive: true, force: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(BUNDLE_DIR, { recursive: true });

copyDir(PUBLIC_DIR, ASSETS_DIR);
fs.copyFileSync(path.join(SRC_DIR, "worker.mjs"), path.join(BUNDLE_DIR, "worker.mjs"));
fs.copyFileSync(path.join(SRC_DIR, "gemini-studio.mjs"), path.join(BUNDLE_DIR, "gemini-studio.mjs"));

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
      "gemini-studio.mjs": { type: "esm" }
    }
  }
};

fs.writeFileSync(
  path.join(WORKER_DIR, "worker.config.json"),
  JSON.stringify(workerConfig, null, 2) + "\n"
);

console.log(`Built Cloudflare Workers bundle -> ${OUTPUT_V0}`);
