# GEMINI.md — Engineering & Content Guide for Chee Loong Studios (`CL App Studios`)

This repository powers **Chee Loong Studios (Chee Loong App Studios)** — the brand home showcasing **JustTaxLah!**, **StagePulseSuper**, **Quiet Horizon**, and all future apps created by **Keloth Chee Loong Justyn Dylan**.

## 1. Fastest Way to Add or Edit Content (Single Source of Truth)

All studio copy, products, screenshots, platform availability badges, and Creator About details live in one structured JSON file:

- **`public/data/studio-content.json`** — Add a new product object to `products[]`, update platform statuses, or update creator credentials here. The entire site (Home Hero Stage, Syncra Index Band, Alternating 50/50 Product Showcases, Products Directory, Platform Matrix, Footer, and Studio CMS) updates automatically from this file.

## 2. File Map

| File | Purpose |
| --- | --- |
| `public/data/studio-content.json` | Canonical catalog of apps, screenshots, platform availability, brand copy & creator bio |
| `public/assets/brand/cl-app-studios-logo.svg` | Official CL App Studios emblem (`#143C32` Pine, `#D8A25E` Brass, `#F7F4EC` Alabaster, `#34D399` Spark) |
| `public/index.html` | Multi-page semantic HTML shell (Home, Products, Product Detail, Platforms, About & Creator, Studio CMS) |
| `public/styles.css` | Squarespace **Adri × Syncra** editorial CSS harmonized with the CL App Studios palette (Daylight Alabaster + Obsidian Pine) |
| `public/app.js` | SPA router, interactive galleries, lightbox, Platform Matrix, Studio CMS & Gemini Co-Author UI |
| `src/gemini-studio.mjs` | Gemini Co-Author engine (`gemini-helium` Interactions API with structured JSON output + local fallback) |
| `server.mjs` | Zero-build Node server for local dev and Google AI Studio preview with disk auto-save & screenshot uploads |
| `src/worker.mjs` | Cloudflare Workers production edge server |
| `scripts/build_cloudflare.mjs` | Generates `.cloudflare/output/v0` for `cf deploy --prebuilt` |
| `tests/studio.test.mjs` | Automated content integrity, sanitizer, and live API tests |

## 3. Rules for Gemini / AI Studio Edits

1. **Preserve the CL App Studios Brand Identity:** Keep the `CL` vector emblem and brand palette (`#143C32`, `#D8A25E`, `#F7F4EC`, `#34D399`) intact. Use crisp inline SVGs — never raw OS emojis as UI icons.
2. **Current Gemini Models Only:** Keep `GEMINI_STUDIO_MODEL` on current models (`gemini-helium` or `gemini-4-*`) via the official Interactions API (`@google/genai` >= 3.8.0). Never revert to deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*`.
3. **Strict Non-Destructive Additions:** Adding a future app should never remove `JustTaxLah!`, `StagePulseSuper`, or `Quiet Horizon`.
4. **Never Hardcode Secrets:** Keep `GEMINI_API_KEY` and GitHub tokens strictly in `.env`, Cloudflare secrets, or session memory.
5. **Verify Before Committing:** Run `npm run validate`.
