# Chee Loong Studios (`CL App Studios`)

Official multi-product studio platform, Creator About showcase, and **Gemini-assisted Studio CMS** for **Chee Loong App Studios** — created by **Keloth Chee Loong Justyn Dylan**.

- **Live Cloudflare WebApp:** https://chee-loong-studios.clappstudio.workers.dev
- **Studio CMS & AI Co-Author:** https://chee-loong-studios.clappstudio.workers.dev/studio
- **About & Creator Page:** https://chee-loong-studios.clappstudio.workers.dev/about
- **GitHub Repository:** https://github.com/jdkeloth/CheeLoongStudios
- **Brand Icon & Palette:** Official `CL` emblem (`public/assets/brand/cl-app-studios-logo.svg`) — Deep Studio Pine (`#143C32`), Architectural Brass Gold (`#D8A25E`), Warm Alabaster (`#F7F4EC`), and Studio Emerald Spark (`#34D399`)
- **Design Heritage:** Squarespace **Adri × Syncra** editorial studio layout (50/50 split showcase, architectural numbered index rows, daylight alabaster + obsidian pine themes)

## Showcased Flagship Platforms

| # | Platform | Live WebApp | AI Studio | GitHub | Ecosystems |
| --- | --- | --- | --- | --- | --- |
| **01** | **JustTaxLah!** (`v6.1.0`) | [justtaxlah.clappstudio.workers.dev](https://justtaxlah.clappstudio.workers.dev/) | [justtaxlah.ai.studio](https://justtaxlah.ai.studio/) | [jdkeloth/JustTaxLah](https://github.com/jdkeloth/JustTaxLah) | Web, Apple (5 OSes), Android, HarmonyOS, Offline HTML |
| **02** | **StagePulseSuper** (`v4.14`) | [stagepulsesuper.sryze.cc](https://stagepulsesuper.sryze.cc) | [stagepulsesuper.ai.studio](https://stagepulsesuper.ai.studio/) | [jdkeloth/StagePulseSuper](https://github.com/jdkeloth/StagePulseSuper) | Web + KV, Apple, Android / HMS, HarmonyOS NEXT |
| **03** | **Quiet Horizon** (`v1.2`) | [quiethorizon.dpdns.org](https://quiethorizon.dpdns.org/) | [AI Studio Project](https://aistudio.google.com/apps/848bfe99-38a8-4765-bea6-b12cbc537be8?showPreview=true&showAssistant=true) | [jdkeloth/QuietHorizon](https://github.com/jdkeloth/QuietHorizon) | Cloudflare Workers + D1 + Workers AI, WordPress Mirror |

## Editable Studio CMS + Gemini AI Co-Author ("Lazy Mode")

Open `/studio` (**Studio CMS**) inside the WebApp to:
1. **Add Future Apps Automatically with Gemini:** Paste rough notes, README text, a GitHub repo link, AI Studio link, or screenshots — Gemini (`gemini-helium` via Interactions API) drafts the polished showcase copy, highlights, platform availability badges, and tech stack so you can publish in 1 click.
2. **Edit Existing Apps or Creator Bio in Plain English:** Tell Gemini what to update, inspect the structured change preview, and apply live.
3. **Manual Product & Screenshot Manager:** Edit any product, reorder listings, upload new screenshots (`public/assets/uploads/`), and manage your About & Creator page.
4. **GitHub Sync & JSON Portability:** Running locally auto-saves directly to `public/data/studio-content.json`; online, export JSON or commit directly to GitHub via the built-in GitHub Publish panel.

## Local Development & Verification

```bash
npm install          # Optional: installs @google/genai SDK (server also works with zero dependencies)
npm start            # Launch local WebApp + Disk-persisted Studio CMS at http://localhost:3088
npm run validate     # Runs syntax lint, automated tests, and Cloudflare Workers bundle build
npm run deploy       # Deploys to Cloudflare Workers via official `cf deploy --prebuilt`
```

> To enable live Gemini AI authoring locally, copy `.env.example` to `.env` and add your `GEMINI_API_KEY`. Never commit `.env` or API keys to GitHub.
