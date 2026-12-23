// Chee Loong Studios (CL App Studios) — Frontend Application, Multi-Page Router & Gemini Studio CMS

const STORAGE_KEY = "cl_studios_content_v1";
const THEME_KEY = "cl_studios_theme_v1";
const BYOK_KEY_STORAGE = "cl_studios_byok_gemini_key";

let studioData = null;
let serverInfo = { persistence: "browser", geminiConfigured: false, model: "gemini-helium" };
let activeRoute = { view: "home", param: "" };
let heroStageIndex = 0;
let activeCategoryFilter = "All";
let selectedCmsProductId = null;
let pendingGeminiUploads = [];
let pendingGeminiDraft = null;
let pendingGeminiEditResult = null;
let lightboxItems = [];
let lightboxIndex = 0;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function announce(message) {
  const el = document.getElementById("live-announcer");
  if (!el) return;
  el.textContent = "";
  setTimeout(() => { el.textContent = message; }, 25);
}

function platformIconSvg(platformId) {
  const id = String(platformId || "").toLowerCase();
  if (id.includes("apple") || id.includes("ios") || id.includes("mac")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3"/></svg>`;
  }
  if (id.includes("android") || id.includes("play")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.6 9.48l1.84-3.18a.49.49 0 00-.18-.67.49.49 0 00-.67.18l-1.87 3.23A11.4 11.4 0 0012 8c-1.72 0-3.34.37-4.72 1.04L5.41 5.81a.49.49 0 00-.67-.18.49.49 0 00-.18.67L6.4 9.48C3.3 11.25 1.28 14.44 1 18h22c-.28-3.56-2.3-6.75-5.4-8.52zM7 15.25a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5zm10 0a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5z"/></svg>`;
  }
  if (id.includes("harmony") || id.includes("huawei")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9v3.5a3.5 3.5 0 007 0V9"/></svg>`;
  }
  if (id.includes("github")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.64-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.72 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0112 6.84c.85 0 1.71.12 2.51.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0022 12.26C22 6.58 17.52 2 12 2z"/></svg>`;
  }
  if (id.includes("aistudio") || id.includes("gemini")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z"/></svg>`;
  }
  if (id.includes("offline")) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
  }
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 010 18 14 14 0 010-18z"/></svg>`;
}

function isLiveStatus(status) {
  return /^(live|available|open source)/i.test(String(status || "").trim());
}

/* ============================================================================
   THEME MANAGEMENT (Daylight Alabaster <-> Studio Obsidian Pine)
   ============================================================================ */
function applyTheme(theme) {
  const safeTheme = theme === "obsidian" ? "obsidian" : "alabaster";
  document.documentElement.setAttribute("data-theme", safeTheme);
  try { localStorage.setItem(THEME_KEY, safeTheme); } catch {}
  const lbl = document.getElementById("themeToggleLabel");
  const ico = document.getElementById("themeToggleIcon");
  if (lbl) lbl.textContent = safeTheme === "obsidian" ? "Alabaster" : "Obsidian";
  if (ico) {
    ico.innerHTML = safeTheme === "obsidian"
      ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
      : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`;
  }
}

/* ============================================================================
   DATA LOADING & PERSISTENCE (Local Node Disk / Cloudflare KV / Browser Draft)
   ============================================================================ */
async function loadStudioData() {
  // 1. Try live backend API first (/api/studio/content)
  try {
    const res = await fetch("/api/studio/content", { cache: "no-store" });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload.data) {
        studioData = payload.data;
        serverInfo = payload.runtime || serverInfo;
        return;
      }
    }
  } catch { /* fallback to static JSON */ }

  // 2. Load static JSON bundle (GitHub Pages / static host)
  let baseData = null;
  try {
    const res = await fetch("/data/studio-content.json", { cache: "no-store" });
    if (res.ok) baseData = await res.json();
  } catch {}

  // 3. Layer local browser edits if running in pure static mode
  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.products?.length) {
        studioData = parsed;
        serverInfo = { persistence: "browser", geminiConfigured: false, model: "gemini-helium" };
        return;
      }
    }
  } catch {}

  studioData = baseData;
}

async function persistStudioData(nextData, successMessage = "Changes saved.") {
  studioData = nextData;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(studioData)); } catch {}

  let persistedToServer = false;
  try {
    const res = await fetch("/api/studio/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: studioData })
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok) {
        if (payload.data) studioData = payload.data;
        persistedToServer = true;
      }
    }
  } catch {}

  renderAll();
  showCmsToast(
    persistedToServer
      ? `${successMessage} Saved directly to ${serverInfo.persistence === "disk" ? "public/data/studio-content.json" : "Cloudflare KV"}.`
      : `${successMessage} Saved to browser storage (export JSON or push to GitHub in Tab 4).`
  );
}

function showCmsToast(msg, isError = false) {
  const el = document.getElementById("cmsGlobalToast");
  if (!el) return;
  el.textContent = msg;
  el.className = `cms-toast${isError ? " err" : ""}`;
  el.hidden = false;
  announce(msg);
}

/* ============================================================================
   CLIENT-SIDE MULTI-PAGE ROUTER
   ============================================================================ */
function parseRouteFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const qView = params.get("view");
  if (qView) {
    return { view: qView, param: params.get("id") || "" };
  }
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, "");
  if (!cleanPath || cleanPath === "index.html") return { view: "home", param: "" };
  const parts = cleanPath.split("/");
  if (parts[0] === "products" && parts[1]) return { view: "product-detail", param: decodeURIComponent(parts[1]) };
  if (["products", "platforms", "about", "studio"].includes(parts[0])) {
    return { view: parts[0], param: "" };
  }
  return { view: "home", param: "" };
}

function navigateTo(route, param = "", push = true) {
  activeRoute = { view: route, param };
  const url = route === "home"
    ? "/"
    : route === "product-detail"
      ? `/products/${encodeURIComponent(param)}`
      : `/${route}`;

  if (push && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    window.history.pushState({ route, param }, "", url);
  }
  updateVisibleView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateVisibleView() {
  document.querySelectorAll(".page-view").forEach((el) => {
    el.hidden = el.dataset.view !== activeRoute.view;
  });

  const navMatch = activeRoute.view === "product-detail" ? "products" : activeRoute.view;
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === navMatch) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  const mobileDrawer = document.getElementById("mobileNavDrawer");
  const mobileBtn = document.getElementById("mobileMenuBtn");
  if (mobileDrawer) mobileDrawer.hidden = true;
  if (mobileBtn) mobileBtn.setAttribute("aria-expanded", "false");

  if (activeRoute.view === "product-detail") {
    renderProductDetail(activeRoute.param);
  } else if (activeRoute.view === "studio") {
    populateCmsForms();
  }

  const baseName = studioData?.studio?.name || "Chee Loong Studios";
  const titles = {
    home: `${baseName} — CL App Studios`,
    products: `Products — ${baseName}`,
    "product-detail": `${(studioData?.products || []).find((p) => p.id === activeRoute.param)?.name || "Product"} — ${baseName}`,
    platforms: `Platform Availability — ${baseName}`,
    about: `About & Creator — ${baseName}`,
    studio: `Studio CMS & Gemini Co-Author — ${baseName}`
  };
  document.title = titles[activeRoute.view] || titles.home;
}

/* ============================================================================
   LIGHTBOX MODAL
   ============================================================================ */
function openLightbox(items, startIndex = 0) {
  if (!Array.isArray(items) || !items.length) return;
  lightboxItems = items;
  lightboxIndex = Math.max(0, Math.min(startIndex, items.length - 1));
  renderLightbox();
  const modal = document.getElementById("lightboxModal");
  if (modal) modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  const modal = document.getElementById("lightboxModal");
  if (modal) modal.hidden = true;
  document.body.style.overflow = "";
}

function stepLightbox(delta) {
  if (!lightboxItems.length) return;
  lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
  renderLightbox();
}

function renderLightbox() {
  const item = lightboxItems[lightboxIndex];
  if (!item) return;
  const img = document.getElementById("lightboxImg");
  const title = document.getElementById("lightboxTitle");
  const cap = document.getElementById("lightboxCaption");
  const counter = document.getElementById("lightboxCounter");
  if (img) { img.src = item.src; img.alt = item.title || "Product screenshot"; }
  if (title) title.textContent = item.title || "Preview";
  if (cap) cap.textContent = item.caption || "";
  if (counter) counter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`;
}

/* ============================================================================
   RENDERING — HOME, PRODUCTS, PLATFORMS, ABOUT & FOOTER
   ============================================================================ */
function renderHeroStage() {
  const products = studioData?.products || [];
  if (!products.length) return;
  if (heroStageIndex >= products.length) heroStageIndex = 0;
  const prod = products[heroStageIndex];
  const shot = prod.screenshots?.[0] || { src: "assets/brand/cl-app-studios-logo.svg", title: prod.name, caption: prod.subtitle };

  const lbl = document.getElementById("heroStageLabel");
  const live = document.getElementById("heroStageLiveLink");
  const img = document.getElementById("heroStageImg");
  const title = document.getElementById("heroStageTitle");
  const sub = document.getElementById("heroStageSubtitle");
  const tabs = document.getElementById("heroStageTabs");

  if (lbl) lbl.textContent = `${prod.index || "01"} / ${prod.name.toUpperCase()}`;
  if (live) {
    live.href = prod.links?.live || prod.links?.github || "#";
    live.hidden = !(prod.links?.live || prod.links?.github);
  }
  if (img) { img.src = shot.src; img.alt = `${prod.name} — ${shot.title}`; }
  if (title) title.textContent = prod.name;
  if (sub) sub.textContent = prod.subtitle;

  if (tabs) {
    tabs.innerHTML = products.map((p, idx) => `
      <button type="button" class="stage-tab-btn" role="tab" aria-selected="${idx === heroStageIndex}" data-stage-idx="${idx}">
        ${esc(p.index || String(idx + 1).padStart(2, "0"))} ${esc(p.name.replace(/!$/, ""))}
      </button>
    `).join("");
    tabs.querySelectorAll("[data-stage-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        heroStageIndex = Number(btn.dataset.stageIdx);
        renderHeroStage();
      });
    });
  }
}

function buildProductGalleryHtml(prod, uid) {
  const shots = prod.screenshots?.length
    ? prod.screenshots
    : [{ src: prod.icon || "assets/brand/cl-app-studios-logo.svg", title: prod.name, caption: prod.subtitle }];
  const first = shots[0];

  return `
    <div class="gallery-frame" data-gallery-uid="${esc(uid)}" data-prod-id="${esc(prod.id)}">
      <button type="button" class="gallery-main-btn" data-gallery-open="${esc(prod.id)}" data-shot-idx="0" aria-label="Enlarge ${esc(prod.name)} screenshot">
        <img src="${esc(first.src)}" alt="${esc(first.title || prod.name)}" loading="lazy" />
        <span class="gallery-zoom-hint">Click to zoom &middot; ${shots.length} ${shots.length === 1 ? "shot" : "shots"}</span>
      </button>
      <div class="gallery-caption-bar">
        <div>
          <div class="gallery-caption-title">${esc(first.title || prod.name)}</div>
          <div class="gallery-caption-sub">${esc(first.caption || prod.subtitle)}</div>
        </div>
        <span class="mono-micro" style="color:var(--ink-muted)">1 / ${shots.length}</span>
      </div>
      ${shots.length > 1 ? `
        <div class="gallery-thumbs" role="group" aria-label="${esc(prod.name)} screenshots">
          ${shots.map((s, idx) => `
            <button type="button" class="thumb-btn" data-thumb-idx="${idx}" aria-pressed="${idx === 0}" aria-label="Show screenshot: ${esc(s.title || `Screen ${idx + 1}`)}">
              <img src="${esc(s.src)}" alt="${esc(s.title || prod.name)}" loading="lazy" />
            </button>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function bindProductGalleries(rootEl) {
  rootEl.querySelectorAll(".gallery-frame").forEach((frame) => {
    const prod = (studioData?.products || []).find((p) => p.id === frame.dataset.prodId);
    if (!prod) return;
    const shots = prod.screenshots?.length
      ? prod.screenshots
      : [{ src: prod.icon || "assets/brand/cl-app-studios-logo.svg", title: prod.name, caption: prod.subtitle }];

    const mainBtn = frame.querySelector(".gallery-main-btn");
    const mainImg = mainBtn?.querySelector("img");
    const capTitle = frame.querySelector(".gallery-caption-title");
    const capSub = frame.querySelector(".gallery-caption-sub");
    const counter = frame.querySelector(".gallery-caption-bar .mono-micro");

    frame.querySelectorAll("[data-thumb-idx]").forEach((thumb) => {
      thumb.addEventListener("click", () => {
        const idx = Number(thumb.dataset.thumbIdx);
        const target = shots[idx];
        if (!target) return;
        if (mainImg) { mainImg.src = target.src; mainImg.alt = target.title || prod.name; }
        if (mainBtn) mainBtn.dataset.shotIdx = String(idx);
        if (capTitle) capTitle.textContent = target.title || prod.name;
        if (capSub) capSub.textContent = target.caption || prod.subtitle;
        if (counter) counter.textContent = `${idx + 1} / ${shots.length}`;
        frame.querySelectorAll("[data-thumb-idx]").forEach((t) => t.setAttribute("aria-pressed", String(t === thumb)));
      });
    });

    mainBtn?.addEventListener("click", () => {
      openLightbox(shots, Number(mainBtn.dataset.shotIdx || 0));
    });
  });
}

function buildPlatformBadgesHtml(platforms) {
  return (platforms || []).map((pl) => {
    const live = isLiveStatus(pl.status);
    const tag = pl.url ? "a" : "span";
    const attrs = pl.url ? `href="${esc(pl.url)}" target="_blank" rel="noopener noreferrer"` : "";
    return `
      <${tag} class="plat-badge" ${attrs} title="${esc(pl.detail || pl.name)}">
        ${platformIconSvg(pl.id)}
        <span>${esc(pl.name)}</span>
        <span class="plat-status${live ? " live" : ""}">${esc(pl.status)}</span>
      </${tag}>
    `;
  }).join("");
}

function renderHome() {
  const { studio, products, creator } = studioData;

  const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  setText("headerStudioName", studio.name);
  setText("headerStudioSub", studio.fullName);
  setText("heroKicker", studio.heroKicker);
  setText("heroHeadline", studio.heroHeadline);
  setText("heroSubheadline", studio.heroSubheadline);
  setText("heroPrimaryCta", studio.primaryCtaLabel || "Explore Products");
  setText("heroSecondaryCta", studio.secondaryCtaLabel || "Meet the Creator");

  const ghLinks = ["headerGithubLink", "heroGithubLink", "homeGithubLink"];
  ghLinks.forEach((id) => {
    const a = document.getElementById(id);
    if (a && studio.githubUrl) a.href = studio.githubUrl;
  });
  const portLink = document.getElementById("homePortfolioLink");
  if (portLink && studio.portfolioUrl) portLink.href = studio.portfolioUrl;

  renderHeroStage();

  // Dynamic metrics (reflect actual current product count!)
  const metrics = [
    { value: String(products.length).padStart(2, "0"), label: "Studio Platforms" },
    ...(studio.metrics || []).slice(1)
  ];
  const metricsGrid = document.getElementById("studioMetricsGrid");
  if (metricsGrid) {
    metricsGrid.innerHTML = metrics.map((m) => `
      <div class="metric-box">
        <span class="metric-val">${esc(m.value)}</span>
        <span class="metric-lbl">${esc(m.label)}</span>
      </div>
    `).join("");
  }

  // Syncra-inspired architectural numbered index rows
  const syncraEl = document.getElementById("syncraProductIndex");
  if (syncraEl) {
    syncraEl.innerHTML = products.map((p, idx) => `
      <a class="syncra-row" href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}">
        <span class="syncra-num">
          <span>${esc(p.index || String(idx + 1).padStart(2, "0"))}</span>
          <span class="syncra-square" aria-hidden="true"></span>
        </span>
        <span class="syncra-title-wrap">
          <img class="syncra-app-icon" src="${esc(p.icon || "assets/brand/cl-app-studios-logo.svg")}" alt="" />
          <span>
            <span class="syncra-name">${esc(p.name)}</span>
            <span class="syncra-sub">${esc(p.subtitle)} &middot; ${esc(p.version)}</span>
          </span>
        </span>
        <span class="syncra-platforms">
          ${(p.platforms || []).slice(0, 4).map((pl) => `
            <span class="syncra-chip${isLiveStatus(pl.status) ? " live" : ""}">${esc(pl.name.split(" (")[0])}</span>
          `).join("")}
        </span>
        <span class="syncra-arrow">Explore &rarr;</span>
      </a>
    `).join("");
  }

  // Adri-inspired alternating 50/50 product case-study showcase blocks
  const stackEl = document.getElementById("homeProductShowcases");
  if (stackEl) {
    stackEl.innerHTML = products.map((p, idx) => `
      <article class="case-study-block${idx % 2 === 1 ? " reverse" : ""}" id="product-${esc(p.id)}">
        <div class="case-media-col">
          ${buildProductGalleryHtml(p, `home-${p.id}`)}
        </div>

        <div class="case-copy-col">
          <div class="mono-kicker">${esc(p.index || String(idx + 1).padStart(2, "0"))} / ${esc(p.category)}</div>
          <div class="product-identity-row">
            <img class="product-icon-badge" src="${esc(p.icon || "assets/brand/cl-app-studios-logo.svg")}" alt="${esc(p.name)} icon" />
            <div>
              <h3 class="serif-h2" style="margin-bottom:4px;">${esc(p.name)}</h3>
              <span class="product-version-pill">
                <span class="spark-dot" aria-hidden="true"></span>
                <span>${esc(p.version)} &middot; ${esc(p.status)}</span>
              </span>
            </div>
          </div>

          <p class="product-tagline">&ldquo;${esc(p.tagline)}&rdquo;</p>
          <p class="editorial-body">${esc(p.summary)}</p>

          <ul class="feature-checklist">
            ${(p.highlights || []).slice(0, 4).map((h) => `
              <li><span class="feature-bullet" aria-hidden="true"></span><span>${esc(h)}</span></li>
            `).join("")}
          </ul>

          <div class="availability-box">
            <div class="mono-micro" style="color:var(--gold-ink)">WHERE IT'S AVAILABLE</div>
            <div class="availability-grid">
              ${buildPlatformBadgesHtml(p.platforms)}
            </div>
          </div>

          <div class="product-actions-row">
            ${p.links?.live ? `<a class="btn btn-pine btn-sm" href="${esc(p.links.live)}" target="_blank" rel="noopener noreferrer">Launch Live App &#8599;</a>` : ""}
            <a class="btn btn-brass-outline btn-sm" href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}">Full Showcase &rarr;</a>
            ${p.links?.aiStudioLive || p.links?.aiStudio ? `<a class="btn btn-ghost btn-sm" href="${esc(p.links.aiStudioLive || p.links.aiStudio)}" target="_blank" rel="noopener noreferrer">AI Studio &#8599;</a>` : ""}
            ${p.links?.github ? `<a class="btn btn-ghost btn-sm" href="${esc(p.links.github)}" target="_blank" rel="noopener noreferrer">GitHub &#8599;</a>` : ""}
          </div>
        </div>
      </article>
    `).join("");

    bindProductGalleries(stackEl);
  }

  // Pillars
  const pillarsEl = document.getElementById("studioPillarsGrid");
  if (pillarsEl) {
    pillarsEl.innerHTML = (studio.pillars || []).map((pl) => `
      <div class="pillar-card">
        <span class="pillar-num">${esc(pl.num)}</span>
        <h3>${esc(pl.title)}</h3>
        <p>${esc(pl.description)}</p>
      </div>
    `).join("");
  }

  // Creator teaser
  const portrait = document.getElementById("homeCreatorPortrait");
  if (portrait && creator.portrait) portrait.src = creator.portrait;
  setText("homeCreatorCaption", creator.portraitCaption || creator.displayName);
  setText("homeCreatorBio", creator.bio);
  setText("homeCreatorPhilosophy", `“${creator.philosophy}”`);

  const badgesEl = document.getElementById("homeCreatorBadges");
  if (badgesEl) {
    const badges = [
      "Flinders University MBA & Bachelor of IT",
      "Apple Retail Specialist (20× 5-Star NPS)",
      "YMCA Toastmasters VP Public Relations",
      "3× Google AI Certified (2026)"
    ];
    badgesEl.innerHTML = badges.map((b) => `<span class="credential-pill">${esc(b)}</span>`).join("");
  }
}

function renderProductsDirectory() {
  const products = studioData?.products || [];
  const categories = ["All", ...new Set(products.map((p) => p.category).filter(Boolean))];
  if (!categories.includes(activeCategoryFilter)) activeCategoryFilter = "All";

  const filterBar = document.getElementById("productsFilterBar");
  if (filterBar) {
    filterBar.innerHTML = categories.map((cat) => `
      <button type="button" class="filter-chip" role="tab" aria-selected="${cat === activeCategoryFilter}" data-cat="${esc(cat)}">
        ${esc(cat)}
      </button>
    `).join("");
    filterBar.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategoryFilter = btn.dataset.cat;
        renderProductsDirectory();
      });
    });
  }

  const filtered = activeCategoryFilter === "All"
    ? products
    : products.filter((p) => p.category === activeCategoryFilter);

  const grid = document.getElementById("productsDirectoryGrid");
  if (grid) {
    grid.innerHTML = filtered.map((p) => {
      const heroShot = p.screenshots?.[0]?.src || p.icon || "assets/brand/cl-app-studios-logo.svg";
      return `
        <article class="dir-card">
          <a class="dir-card-media" href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}">
            <img src="${esc(heroShot)}" alt="${esc(p.name)}" loading="lazy" />
          </a>
          <div class="dir-card-body">
            <div class="mono-kicker">${esc(p.index)} / ${esc(p.category)} &middot; ${esc(p.version)}</div>
            <h3>${esc(p.name)}</h3>
            <p>${esc(p.summary)}</p>
            <div class="availability-grid" style="margin-bottom:18px;">
              ${(p.platforms || []).slice(0, 4).map((pl) => `
                <span class="plat-badge">${platformIconSvg(pl.id)}<span>${esc(pl.name.split(" (")[0])}</span></span>
              `).join("")}
            </div>
            <div class="product-actions-row">
              <a class="btn btn-pine btn-sm" href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}">Inspect Platform &rarr;</a>
              ${p.links?.live ? `<a class="btn btn-ghost btn-sm" href="${esc(p.links.live)}" target="_blank" rel="noopener noreferrer">Live &#8599;</a>` : ""}
              ${p.links?.github ? `<a class="btn btn-ghost btn-sm" href="${esc(p.links.github)}" target="_blank" rel="noopener noreferrer">GitHub &#8599;</a>` : ""}
            </div>
          </div>
        </article>
      `;
    }).join("");
  }
}

function renderProductDetail(productId) {
  const container = document.getElementById("productDetailContainer");
  if (!container) return;
  const prod = (studioData?.products || []).find((p) => p.id === productId) || studioData?.products?.[0];
  if (!prod) return;

  container.innerHTML = `
    <div style="margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <a class="editorial-arrow-link" href="/products" data-route="products">&larr; Back to All Products</a>
      <button type="button" class="btn btn-ghost btn-sm" id="detailEditInCmsBtn">Edit ${esc(prod.name)} in Studio CMS</button>
    </div>

    <div class="case-study-block" style="border-bottom:0;padding-bottom:20px;">
      <div class="case-media-col">
        ${buildProductGalleryHtml(prod, `detail-${prod.id}`)}
      </div>

      <div class="case-copy-col">
        <div class="mono-kicker">${esc(prod.index)} / ${esc(prod.category)} &middot; ${esc(prod.version)}</div>
        <div class="product-identity-row">
          <img class="product-icon-badge" src="${esc(prod.icon || "assets/brand/cl-app-studios-logo.svg")}" alt="${esc(prod.name)} icon" />
          <div>
            <h1 class="serif-h2" style="margin-bottom:4px;">${esc(prod.name)}</h1>
            <span class="product-version-pill">
              <span class="spark-dot" aria-hidden="true"></span>
              <span>${esc(prod.status)}</span>
            </span>
          </div>
        </div>

        <p class="product-tagline">&ldquo;${esc(prod.tagline)}&rdquo;</p>
        <p class="editorial-body">${esc(prod.description)}</p>

        <div class="mono-kicker" style="margin-top:24px;">KEY CAPABILITIES</div>
        <ul class="feature-checklist">
          ${(prod.highlights || []).map((h) => `
            <li><span class="feature-bullet" aria-hidden="true"></span><span>${esc(h)}</span></li>
          `).join("")}
        </ul>

        <div class="availability-box">
          <div class="mono-micro" style="color:var(--gold-ink)">AVAILABLE PLATFORMS &amp; LINKS</div>
          <div class="availability-grid">
            ${buildPlatformBadgesHtml(prod.platforms)}
          </div>
        </div>

        ${prod.techStack?.length ? `
          <div style="margin-bottom:22px;">
            <div class="mono-micro" style="color:var(--ink-muted);margin-bottom:8px;">ARCHITECTURE &amp; STACK</div>
            <div class="creator-badges-row" style="margin-bottom:0;">
              ${prod.techStack.map((t) => `<span class="credential-pill">${esc(t)}</span>`).join("")}
            </div>
          </div>
        ` : ""}

        <div class="product-actions-row">
          ${prod.links?.live ? `<a class="btn btn-pine" href="${esc(prod.links.live)}" target="_blank" rel="noopener noreferrer">Launch Live WebApp &#8599;</a>` : ""}
          ${prod.links?.aiStudioLive ? `<a class="btn btn-brass-outline" href="${esc(prod.links.aiStudioLive)}" target="_blank" rel="noopener noreferrer">AI Studio Live &#8599;</a>` : ""}
          ${prod.links?.aiStudio ? `<a class="btn btn-ghost btn-sm" href="${esc(prod.links.aiStudio)}" target="_blank" rel="noopener noreferrer">AI Studio Project &#8599;</a>` : ""}
          ${prod.links?.github ? `<a class="btn btn-ghost btn-sm" href="${esc(prod.links.github)}" target="_blank" rel="noopener noreferrer">GitHub Repository &#8599;</a>` : ""}
          ${prod.links?.wordpress ? `<a class="btn btn-ghost btn-sm" href="${esc(prod.links.wordpress)}" target="_blank" rel="noopener noreferrer">WordPress Mirror &#8599;</a>` : ""}
        </div>
      </div>
    </div>
  `;

  bindProductGalleries(container);
  document.getElementById("detailEditInCmsBtn")?.addEventListener("click", () => {
    selectedCmsProductId = prod.id;
    navigateTo("studio");
    switchCmsTab("products");
  });
}

function renderPlatformsView() {
  const products = studioData?.products || [];
  const ecosystems = [
    { id: "web", title: "Cloudflare Edge WebApps", desc: "Zero-install, free web apps running globally on Cloudflare Workers, KV, D1, and Workers AI." },
    { id: "aistudio", title: "Google AI Studio", desc: "Connected AI Studio live apps with Gemini-assisted iteration and two-way GitHub sync." },
    { id: "apple", title: "Apple Ecosystem", desc: "Native SwiftUI apps built for iPhone, iPad Split View, Mac, Vision Pro, and Apple Watch." },
    { id: "android", title: "Android & Huawei HMS", desc: "Native Kotlin Material 3 / Jetpack Compose builds supporting Google Play & Huawei AppGallery." },
    { id: "harmonyos", title: "Huawei HarmonyOS NEXT", desc: "Native ArkTS & ArkUI builds engineered for HarmonyOS NEXT phones and tablets." },
    { id: "github", title: "GitHub Repositories", desc: "Structured source repositories under github.com/jdkeloth with automated CI & Gemini guides." }
  ];

  const ecoGrid = document.getElementById("ecosystemSummaryGrid");
  if (ecoGrid) {
    ecoGrid.innerHTML = ecosystems.map((eco) => `
      <div class="eco-card">
        <div class="mono-kicker" style="display:inline-flex;align-items:center;gap:6px;">
          ${platformIconSvg(eco.id)}
          <span>${esc(eco.id.toUpperCase())}</span>
        </div>
        <h3>${esc(eco.title)}</h3>
        <p>${esc(eco.desc)}</p>
      </div>
    `).join("");
  }

  const cols = [
    { key: "web", label: "WebApp" },
    { key: "aistudio", label: "AI Studio" },
    { key: "apple", label: "Apple" },
    { key: "android", label: "Android" },
    { key: "harmonyos", label: "HarmonyOS" },
    { key: "github", label: "GitHub" }
  ];

  const table = document.getElementById("platformMatrixTable");
  if (table) {
    table.innerHTML = `
      <thead>
        <tr>
          <th>Product</th>
          ${cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${products.map((p) => {
          const findPlat = (k) => {
            if (k === "github" && p.links?.github) return { status: "Linked", url: p.links.github };
            if (k === "aistudio" && (p.links?.aiStudioLive || p.links?.aiStudio)) {
              return { status: "Live", url: p.links.aiStudioLive || p.links.aiStudio };
            }
            return (p.platforms || []).find((pl) => pl.id.includes(k) || pl.name.toLowerCase().includes(k));
          };
          return `
            <tr>
              <td>
                <a href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}" style="font-weight:700;text-decoration:none;">
                  ${esc(p.name)}
                </a>
                <div style="font-size:0.78rem;color:var(--ink-muted)">${esc(p.version)} &middot; ${esc(p.category)}</div>
              </td>
              ${cols.map((c) => {
                const hit = findPlat(c.key);
                if (!hit) return `<td style="color:var(--ink-muted)">—</td>`;
                const live = isLiveStatus(hit.status) || hit.status === "Linked";
                const pill = `<span class="plat-status${live ? " live" : ""}">${esc(hit.status)}</span>`;
                return `<td>${hit.url ? `<a href="${esc(hit.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">${pill}</a>` : pill}</td>`;
              }).join("")}
            </tr>
          `;
        }).join("")}
      </tbody>
    `;
  }
}

function renderAboutView() {
  const { creator } = studioData;
  const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

  setText("aboutCreatorName", creator.displayName);
  setText("aboutCreatorSubtitle", `${creator.roleSubtitle} · ${creator.location}`);
  setText("aboutCreatorBio", creator.bio);
  setText("aboutCreatorPhilosophy", creator.philosophy);
  setText("aboutCreatorCaption", creator.portraitCaption || creator.displayName);

  const img = document.getElementById("aboutCreatorPortrait");
  if (img && creator.portrait) img.src = creator.portrait;

  const socials = creator.socials || {};
  const socialBar = document.getElementById("aboutSocialBar");
  if (socialBar) {
    const links = [
      socials.github && { label: "GitHub", href: socials.github, primary: true },
      socials.portfolio && { label: "Career Portfolio Site", href: socials.portfolio },
      socials.linkedin && { label: "LinkedIn", href: socials.linkedin },
      socials.wordpress && { label: "WordPress", href: socials.wordpress },
      socials.email && { label: socials.email, href: `mailto:${socials.email}` }
    ].filter(Boolean);

    socialBar.innerHTML = links.map((l) => `
      <a class="btn ${l.primary ? "btn-pine" : "btn-brass-outline"} btn-sm" href="${esc(l.href)}" ${l.href.startsWith("mailto:") ? "" : 'target="_blank" rel="noopener noreferrer"'}>
        ${esc(l.label)} ${l.href.startsWith("mailto:") ? "" : "&#8599;"}
      </a>
    `).join("");
  }

  const expEl = document.getElementById("aboutExperienceList");
  if (expEl) {
    expEl.innerHTML = (creator.experience || []).map((e) => `
      <div class="timeline-item">
        <div class="timeline-head">
          <h3>${esc(e.title)}</h3>
          <span class="timeline-period">${esc(e.period)}</span>
        </div>
        <div class="timeline-org">${esc(e.organization)}</div>
        <p class="timeline-desc">${esc(e.summary)}</p>
      </div>
    `).join("");
  }

  const eduEl = document.getElementById("aboutEducationList");
  if (eduEl) {
    eduEl.innerHTML = (creator.education || []).map((e) => `
      <div class="timeline-item">
        <div class="timeline-head">
          <h3>${esc(e.degree)}</h3>
          <span class="timeline-period">${esc(e.period)}</span>
        </div>
        <div class="timeline-org">${esc(e.institution)}</div>
      </div>
    `).join("");
  }

  const certEl = document.getElementById("aboutCertsList");
  if (certEl) {
    certEl.innerHTML = (creator.certifications || []).map((c) => `
      <div class="cert-row">
        <div>
          <strong>${esc(c.title)}</strong>
          <span>${esc(c.issuer)} &middot; ${esc(c.date)}</span>
        </div>
        ${c.url ? `<a class="editorial-arrow-link" style="font-size:0.8rem;" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Verify &#8599;</a>` : ""}
      </div>
    `).join("");
  }
}

function renderFooter() {
  const list = document.getElementById("footerProductsLinks");
  if (list) {
    list.innerHTML = (studioData?.products || []).map((p) => `
      <li><a href="/products/${esc(p.id)}" data-route="product-detail" data-param="${esc(p.id)}">${esc(p.name)}</a></li>
    `).join("");
  }
  const yr = document.getElementById("footerYear");
  if (yr) yr.textContent = String(new Date().getFullYear());
}

function renderAll() {
  if (!studioData) return;
  renderHome();
  renderProductsDirectory();
  renderPlatformsView();
  renderAboutView();
  renderFooter();
  if (activeRoute.view === "product-detail") renderProductDetail(activeRoute.param);
  if (activeRoute.view === "studio") populateCmsForms();
}

/* ============================================================================
   STUDIO CMS & GEMINI CO-AUTHOR WORKSPACE
   ============================================================================ */
function switchCmsTab(tabName) {
  document.querySelectorAll("[data-cms-tab]").forEach((btn) => {
    btn.setAttribute("aria-selected", String(btn.dataset.cmsTab === tabName));
  });
  document.querySelectorAll(".cms-panel").forEach((panel) => {
    panel.hidden = panel.id !== `cmsPanel-${tabName}`;
  });
}

function getByokKey() {
  try { return sessionStorage.getItem(BYOK_KEY_STORAGE) || ""; } catch { return ""; }
}

function populateCmsForms() {
  if (!studioData) return;

  // Runtime pill & Gemini status
  const runtimeLabel = document.getElementById("studioRuntimeLabel");
  if (runtimeLabel) {
    const modeText = serverInfo.persistence === "disk"
      ? "Local Server · Disk Auto-Save"
      : serverInfo.persistence === "kv"
        ? "Cloudflare Workers · Live Global KV"
        : "Static Mode · Browser + GitHub Push";
    const gemText = serverInfo.geminiConfigured || getByokKey()
      ? `Gemini (gemini-helium) Ready`
      : serverInfo.workersAiReady
        ? "Cloudflare Edge AI Active · Gemini BYOK Ready"
        : "Smart Structurer Active";
    runtimeLabel.textContent = `${modeText} · ${gemText}`;
  }

  const gemStatus = document.getElementById("geminiEngineStatusLine");
  if (gemStatus) {
    if (serverInfo.geminiConfigured) {
      gemStatus.textContent = `Server-side GEMINI_API_KEY is active (Model: gemini-helium). You do not need to enter a browser key.`;
    } else if (getByokKey()) {
      gemStatus.textContent = "Using your session-only Gemini API key from this browser tab (never saved to files or GitHub).";
    } else if (serverInfo.workersAiReady) {
      gemStatus.textContent = "Built-in Cloudflare Workers AI is live right now with zero setup! Optionally paste a session Gemini API key below (or set GEMINI_API_KEY as a Cloudflare Worker secret) to switch to Google Gemini (gemini-helium).";
    } else {
      gemStatus.textContent = "No server GEMINI_API_KEY detected yet. Set GEMINI_API_KEY in .env (or paste a temporary session key below) for live Gemini Helium AI authoring — Smart Local Structurer works immediately as a built-in fallback.";
    }
  }

  // Products list in Tab 2
  const listEl = document.getElementById("cmsProductsList");
  const products = studioData.products || [];
  if (!selectedCmsProductId || !products.some((p) => p.id === selectedCmsProductId)) {
    selectedCmsProductId = products[0]?.id || null;
  }

  if (listEl) {
    listEl.innerHTML = products.map((p, idx) => `
      <div class="cms-prod-row${p.id === selectedCmsProductId ? " active" : ""}" data-select-cms-prod="${esc(p.id)}">
        <div class="cms-prod-row-left">
          <img src="${esc(p.icon || "assets/brand/cl-app-studios-logo.svg")}" alt="" />
          <div>
            <span class="cms-prod-row-title">${esc(p.index || String(idx + 1).padStart(2, "0"))} · ${esc(p.name)}</span>
            <span class="cms-prod-row-sub">${esc(p.version)} · ${esc(p.category)}</span>
          </div>
        </div>
        <div style="display:flex;gap:4px;">
          <button type="button" class="mini-chip" data-move-prod="${esc(p.id)}" data-dir="-1" title="Move up" ${idx === 0 ? "disabled" : ""}>&uarr;</button>
          <button type="button" class="mini-chip" data-move-prod="${esc(p.id)}" data-dir="1" title="Move down" ${idx === products.length - 1 ? "disabled" : ""}>&darr;</button>
        </div>
      </div>
    `).join("");

    listEl.querySelectorAll("[data-select-cms-prod]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-move-prod]")) return;
        selectedCmsProductId = row.dataset.selectCmsProd;
        populateCmsForms();
      });
    });

    listEl.querySelectorAll("[data-move-prod]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = btn.dataset.moveProd;
        const dir = Number(btn.dataset.dir);
        const next = JSON.parse(JSON.stringify(studioData));
        const idx = next.products.findIndex((p) => p.id === id);
        const swap = idx + dir;
        if (idx < 0 || swap < 0 || swap >= next.products.length) return;
        [next.products[idx], next.products[swap]] = [next.products[swap], next.products[idx]];
        next.products.forEach((p, i) => { p.index = String(i + 1).padStart(2, "0"); });
        await persistStudioData(next, "Reordered products.");
      });
    });
  }

  // Product editor form
  const prod = products.find((p) => p.id === selectedCmsProductId);
  const form = document.getElementById("cmsProductForm");
  const heading = document.getElementById("cmsEditorHeading");
  if (prod && form) {
    form.hidden = false;
    if (heading) heading.textContent = `Editing ${prod.name}`;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
    setVal("editProdId", prod.id);
    setVal("editProdName", prod.name);
    setVal("editProdVersion", prod.version);
    setVal("editProdSubtitle", prod.subtitle);
    setVal("editProdCategory", prod.category);
    setVal("editProdStatus", prod.status);
    setVal("editProdAccent", prod.accentHex || "#143C32");
    setVal("editProdTagline", prod.tagline);
    setVal("editProdSummary", prod.summary);
    setVal("editProdDescription", prod.description);
    setVal("editProdHighlights", (prod.highlights || []).join("\n"));
    setVal(
      "editProdPlatforms",
      (prod.platforms || []).map((pl) => `${pl.name} | ${pl.status} | ${pl.detail || ""} | ${pl.url || ""}`).join("\n")
    );
    setVal("editProdLiveUrl", prod.links?.live);
    setVal("editProdAiStudioUrl", prod.links?.aiStudioLive || prod.links?.aiStudio);
    setVal("editProdGithubUrl", prod.links?.github);
    setVal("editProdTechStack", (prod.techStack || []).join(", "));

    const shotsEl = document.getElementById("editProdShotsList");
    if (shotsEl) {
      shotsEl.innerHTML = (prod.screenshots || []).map((s, idx) => `
        <div class="edit-shot-tile">
          <img src="${esc(s.src)}" alt="${esc(s.title || "")}" />
          <button type="button" data-remove-shot="${idx}">Remove</button>
        </div>
      `).join("");
      shotsEl.querySelectorAll("[data-remove-shot]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const next = JSON.parse(JSON.stringify(studioData));
          const target = next.products.find((p) => p.id === prod.id);
          if (!target) return;
          target.screenshots.splice(Number(btn.dataset.removeShot), 1);
          await persistStudioData(next, "Removed screenshot.");
        });
      });
    }
  } else if (form) {
    form.hidden = true;
  }

  // Brand & Creator tab
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
  setVal("brandStudioName", studioData.studio.name);
  setVal("brandFullName", studioData.studio.fullName);
  setVal("brandHeroHeadline", studioData.studio.heroHeadline);
  setVal("brandHeroSubheadline", studioData.studio.heroSubheadline);
  setVal("creatorNameInput", studioData.creator.displayName);
  setVal("creatorSubtitleInput", studioData.creator.roleSubtitle);
  setVal("creatorBioInput", studioData.creator.bio);
  setVal("creatorPhilosophyInput", studioData.creator.philosophy);
  setVal("creatorGithubInput", studioData.creator.socials?.github);
  setVal("creatorLinkedinInput", studioData.creator.socials?.linkedin);
  setVal("creatorPortfolioInput", studioData.creator.socials?.portfolio);
  setVal("creatorEmailInput", studioData.creator.socials?.email);
}

async function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

async function uploadImageToServerOrDataUrl(file) {
  const dataUrl = await readFileAsDataUrl(file);
  try {
    const res = await fetch("/api/studio/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, dataUrl })
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload.url) {
        return { src: payload.url, dataUrl, title: file.name.replace(/\.[^.]+$/, "") };
      }
    }
  } catch {}
  return { src: dataUrl, dataUrl, title: file.name.replace(/\.[^.]+$/, "") };
}

function renderGeminiDraftPreview(result) {
  const slot = document.getElementById("geminiPreviewSlot");
  if (!slot) return;
  const p = result.product;
  const firstShot = p.screenshots?.[0]?.src;

  slot.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <span class="product-version-pill"><span class="spark-dot"></span><span>${esc(result.engine)}</span></span>
      <span class="mono-micro" style="color:var(--gold-ink)">${esc(p.category)} &middot; ${esc(p.version)}</span>
    </div>
    ${firstShot ? `<img src="${esc(firstShot)}" alt="${esc(p.name)}" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;margin-bottom:16px;border:1px solid var(--line);" />` : ""}
    <h3 class="serif-h2" style="margin-bottom:4px;">${esc(p.name)}</h3>
    <div style="font-size:0.88rem;color:var(--gold-ink);font-weight:600;margin-bottom:10px;">${esc(p.subtitle)}</div>
    <p class="product-tagline" style="font-size:1rem;">&ldquo;${esc(p.tagline)}&rdquo;</p>
    <p class="editorial-body" style="font-size:0.9rem;">${esc(p.summary)}</p>
    <ul class="feature-checklist" style="margin:12px 0 16px;">
      ${(p.highlights || []).map((h) => `<li><span class="feature-bullet"></span><span>${esc(h)}</span></li>`).join("")}
    </ul>
    <div class="availability-grid" style="margin-bottom:18px;">
      ${buildPlatformBadgesHtml(p.platforms)}
    </div>
    <div class="cms-actions-row">
      <button type="button" class="btn btn-pine" id="publishGeminiDraftBtn">Publish to Chee Loong Studios</button>
      <button type="button" class="btn btn-ghost btn-sm" id="discardGeminiDraftBtn">Discard</button>
    </div>
  `;

  document.getElementById("publishGeminiDraftBtn")?.addEventListener("click", async () => {
    if (!pendingGeminiDraft?.product) return;
    const next = JSON.parse(JSON.stringify(studioData));
    const newProd = JSON.parse(JSON.stringify(pendingGeminiDraft.product));
    // Ensure unique id
    if (next.products.some((item) => item.id === newProd.id)) {
      newProd.id = `${newProd.id}-${Date.now().toString(36).slice(-4)}`;
    }
    newProd.index = String(next.products.length + 1).padStart(2, "0");
    next.products.push(newProd);
    await persistStudioData(next, `Published "${newProd.name}" onto Chee Loong Studios!`);
    pendingGeminiDraft = null;
    pendingGeminiUploads = [];
    document.getElementById("geminiUploadedThumbs").innerHTML = "";
    document.getElementById("geminiRawNotes").value = "";
    document.getElementById("geminiLiveUrl").value = "";
    document.getElementById("geminiGithubUrl").value = "";
    selectedCmsProductId = newProd.id;
    slot.innerHTML = `
      <div class="preview-empty">
        <strong>Published &ldquo;${esc(newProd.name)}&rdquo;!</strong>
        <p>It is now live in the Studio Home hero switcher, Product Index, Platforms Matrix, and Products Directory.</p>
        <a class="btn btn-pine btn-sm" href="/products/${esc(newProd.id)}" data-route="product-detail" data-param="${esc(newProd.id)}">View Live Product Page &rarr;</a>
      </div>
    `;
  });

  document.getElementById("discardGeminiDraftBtn")?.addEventListener("click", () => {
    pendingGeminiDraft = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Draft cleared</strong><p>Paste new notes on the left whenever you are ready.</p></div>`;
  });
}

function renderGeminiEditPreview(result) {
  const slot = document.getElementById("geminiPreviewSlot");
  if (!slot) return;

  slot.innerHTML = `
    <div style="margin-bottom:14px;">
      <span class="product-version-pill"><span class="spark-dot"></span><span>${esc(result.engine)}</span></span>
    </div>
    <h3 class="serif-h3">Proposed Site Update</h3>
    <p class="editorial-body">${esc(result.patch?.changeSummary || "Update ready to apply.")}</p>
    <pre style="background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;font-family:var(--font-mono);font-size:0.75rem;max-height:260px;">${esc(JSON.stringify(result.patch, null, 2))}</pre>
    <div class="cms-actions-row" style="margin-top:16px;">
      <button type="button" class="btn btn-pine" id="applyGeminiEditBtn">Apply Update Live</button>
      <button type="button" class="btn btn-ghost btn-sm" id="discardGeminiEditBtn">Cancel</button>
    </div>
  `;

  document.getElementById("applyGeminiEditBtn")?.addEventListener("click", async () => {
    if (!pendingGeminiEditResult?.updatedContent) return;
    await persistStudioData(pendingGeminiEditResult.updatedContent, "Applied Gemini update!");
    pendingGeminiEditResult = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Update applied live!</strong><p>Your Chee Loong Studios site has been updated.</p></div>`;
  });

  document.getElementById("discardGeminiEditBtn")?.addEventListener("click", () => {
    pendingGeminiEditResult = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Update cancelled</strong><p>No changes were applied.</p></div>`;
  });
}

async function runGeminiDraft() {
  const rawNotes = document.getElementById("geminiRawNotes")?.value.trim() || "";
  const liveUrl = document.getElementById("geminiLiveUrl")?.value.trim() || "";
  const githubUrl = document.getElementById("geminiGithubUrl")?.value.trim() || "";
  const statusEl = document.getElementById("geminiStatusBox");
  const btn = document.getElementById("runGeminiDraftBtn");

  if (!rawNotes && !liveUrl && !githubUrl) {
    if (statusEl) { statusEl.textContent = "Paste at least a few rough notes or a URL first."; statusEl.hidden = false; }
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.textContent = "Asking Gemini Co-Author to write copy, highlights & platform badges..."; statusEl.hidden = false; }

  try {
    const res = await fetch("/api/gemini/draft-app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rawNotes,
        liveUrl,
        githubUrl,
        screenshots: pendingGeminiUploads,
        existingCount: studioData.products.length,
        byokApiKey: getByokKey()
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    if (!payload.ok) throw new Error(payload.error || "Gemini drafting failed.");
    pendingGeminiDraft = payload;
    renderGeminiDraftPreview(payload);
    if (statusEl) statusEl.textContent = `Draft ready via ${payload.engine}. Review on the right and click Publish!`;
  } catch {
    // Graceful fallback when running purely as a static site (e.g. GitHub Pages)
    const fallback = await draftProductClientFallback({ rawNotes, liveUrl, githubUrl });
    pendingGeminiDraft = fallback;
    renderGeminiDraftPreview(fallback);
    if (statusEl) statusEl.textContent = `Draft ready via ${fallback.engine}. Review on the right and click Publish!`;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function draftProductClientFallback({ rawNotes, liveUrl, githubUrl }) {
  const idx = (studioData?.products?.length || 0) + 1;
  const firstSentence = rawNotes.split(/(?<=[.!?])\s+|\n+/)[0] || "New Studio App";
  const nameGuess = (rawNotes.match(/(?:built|created|made|launching)\s+([A-Z][A-Za-z0-9!+\- ]{1,30}?)(?:\s*[—\-–:,.]|$)/i)?.[1] || firstSentence.slice(0, 32)).trim();
  const byok = getByokKey();

  if (byok) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": byok },
        body: JSON.stringify({
          model: "gemini-helium",
          store: false,
          input: `Return ONLY valid JSON with keys: name, subtitle, version, category, status, tagline, summary, description, highlights (string[]), platforms (array of {id,name,detail,status,url}), techStack (string[]). Draft a Chee Loong Studios product showcase entry from:\n${rawNotes}\nLive URL: ${liveUrl}\nGitHub: ${githubUrl}`
        })
      });
      if (r.ok) {
        const j = await r.json();
        const text = j.output_text || j.steps?.find((s) => s.type === "model_output")?.content?.map((c) => c.text || "").join("") || "";
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          return {
            ok: true,
            engine: "Google Gemini (gemini-helium · Direct Browser Session)",
            product: {
              id: (parsed.name || nameGuess).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
              index: String(idx).padStart(2, "0"),
              accentHex: "#143C32",
              icon: "assets/brand/cl-app-studios-logo.svg",
              screenshots: pendingGeminiUploads.map((u) => ({ src: u.src, title: u.title, caption: "" })),
              links: { live: liveUrl, github: githubUrl },
              ...parsed
            }
          };
        }
      }
    } catch {}
  }

  return {
    ok: true,
    engine: "Client Smart Structurer (Static Fallback)",
    product: {
      id: nameGuess.toLowerCase().replace(/[^a-z0-9]+/g, "-") || `app-${idx}`,
      index: String(idx).padStart(2, "0"),
      name: nameGuess || `Studio App ${idx}`,
      subtitle: "Crafted by Chee Loong App Studios",
      version: "v1.0",
      category: "Studio App",
      accentHex: "#143C32",
      icon: "assets/brand/cl-app-studios-logo.svg",
      status: liveUrl ? "Live on WebApp" : "In Development",
      tagline: firstSentence.slice(0, 150),
      summary: rawNotes.slice(0, 320),
      description: rawNotes,
      highlights: rawNotes.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 8).slice(0, 5),
      platforms: [
        { id: "web", name: "WebApp", detail: "Browser experience", status: liveUrl ? "Live" : "Coming Soon", url: liveUrl },
        ...(githubUrl ? [{ id: "github", name: "GitHub", detail: "Source repository", status: "Open Source", url: githubUrl }] : [])
      ],
      screenshots: pendingGeminiUploads.map((u) => ({ src: u.src, title: u.title, caption: "" })),
      links: { live: liveUrl, github: githubUrl },
      techStack: ["CL App Studios", "WebApp"]
    }
  };
}

async function runGeminiEdit() {
  const instruction = document.getElementById("geminiEditInstruction")?.value.trim() || "";
  const statusEl = document.getElementById("geminiStatusBox");
  const btn = document.getElementById("runGeminiEditBtn");
  if (!instruction) {
    if (statusEl) { statusEl.textContent = "Describe the change you want Gemini to make first."; statusEl.hidden = false; }
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.textContent = "Preparing structured site update with Gemini..."; statusEl.hidden = false; }

  try {
    const res = await fetch("/api/gemini/edit-site", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instruction,
        currentData: studioData,
        byokApiKey: getByokKey()
      })
    });
    const payload = await res.json();
    if (!res.ok || !payload.ok) throw new Error(payload.error || "Could not prepare update.");
    pendingGeminiEditResult = payload;
    renderGeminiEditPreview(payload);
    if (statusEl) statusEl.textContent = `Update prepared via ${payload.engine}. Review and click Apply Update Live.`;
  } catch (err) {
    if (statusEl) statusEl.textContent = err.message || "Could not prepare site update.";
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function pushContentToGithub() {
  const repo = document.getElementById("ghRepoInput")?.value.trim();
  const branch = document.getElementById("ghBranchInput")?.value.trim() || "main";
  const token = document.getElementById("ghTokenInput")?.value.trim();
  const message = document.getElementById("ghCommitMsgInput")?.value.trim() || "chore(studio): update catalog";
  const statusEl = document.getElementById("ghSyncStatus");

  if (!repo || !repo.includes("/")) {
    if (statusEl) { statusEl.textContent = "Enter a valid owner/repo (e.g. jdkeloth/CheeLoongStudios)."; statusEl.hidden = false; }
    return;
  }
  if (!token) {
    if (statusEl) { statusEl.textContent = "Paste a fine-grained GitHub Personal Access Token (Contents: Read & Write) to push directly from the browser."; statusEl.hidden = false; }
    return;
  }

  if (statusEl) { statusEl.textContent = "Committing public/data/studio-content.json to GitHub..."; statusEl.hidden = false; }
  const apiUrl = `https://api.github.com/repos/${repo}/contents/public/data/studio-content.json`;

  try {
    let sha;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" }
    });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const jsonStr = JSON.stringify(studioData, null, 2) + "\n";
    const bytes = new TextEncoder().encode(jsonStr);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const contentB64 = btoa(bin);

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message, content: contentB64, branch, ...(sha ? { sha } : {}) })
    });
    const putData = await putRes.json();
    if (!putRes.ok) throw new Error(putData.message || `GitHub HTTP ${putRes.status}`);
    if (statusEl) statusEl.textContent = `Committed to ${repo}@${branch}! Commit SHA: ${String(putData.commit?.sha || "").slice(0, 7)}.`;
  } catch (err) {
    if (statusEl) statusEl.textContent = `GitHub push failed: ${err.message}`;
  }
}

/* ============================================================================
   EVENT WIRING & BOOTSTRAP
   ============================================================================ */
function wireEvents() {
  // Delegated SPA navigation
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[data-route]");
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateTo(link.dataset.route, link.dataset.param || "");
  });

  window.addEventListener("popstate", () => {
    activeRoute = parseRouteFromLocation();
    updateVisibleView();
  });

  // Theme toggle
  document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "obsidian" ? "alabaster" : "obsidian");
  });

  // Mobile nav
  document.getElementById("mobileMenuBtn")?.addEventListener("click", function () {
    const drawer = document.getElementById("mobileNavDrawer");
    if (!drawer) return;
    drawer.hidden = !drawer.hidden;
    this.setAttribute("aria-expanded", String(!drawer.hidden));
  });

  // Hero stage lightbox
  document.getElementById("heroStageLightboxBtn")?.addEventListener("click", () => {
    const prod = studioData?.products?.[heroStageIndex];
    if (prod?.screenshots?.length) openLightbox(prod.screenshots, 0);
  });

  // Creator portrait zoom
  ["homeCreatorZoomBtn", "aboutCreatorZoomBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => {
      if (!studioData?.creator?.portrait) return;
      openLightbox([{
        src: studioData.creator.portrait,
        title: studioData.creator.displayName,
        caption: studioData.creator.portraitCaption || studioData.creator.roleSubtitle
      }], 0);
    });
  });

  // Lightbox controls
  document.getElementById("lightboxCloseBtn")?.addEventListener("click", closeLightbox);
  document.getElementById("lightboxPrevBtn")?.addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lightboxNextBtn")?.addEventListener("click", () => stepLightbox(1));
  document.getElementById("lightboxModal")?.addEventListener("click", (e) => {
    if (e.target.id === "lightboxModal") closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    const modal = document.getElementById("lightboxModal");
    if (!modal || modal.hidden) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") stepLightbox(-1);
    else if (e.key === "ArrowRight") stepLightbox(1);
  });

  // CMS Tabs
  document.querySelectorAll("[data-cms-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchCmsTab(btn.dataset.cmsTab));
  });

  // Gemini Co-Author mode toggle
  document.querySelectorAll("[data-gemini-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.geminiMode;
      document.querySelectorAll("[data-gemini-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      document.getElementById("geminiNewAppBox").hidden = mode !== "new-app";
      document.getElementById("geminiEditSiteBox").hidden = mode !== "edit-site";
    });
  });

  // Sample prompt helpers
  document.getElementById("fillSampleAppBtn")?.addEventListener("click", () => {
    document.getElementById("geminiRawNotes").value =
      "Built AussieTax Pro — my local-first Australian personal tax & ATO myTax planner for FY 2024-27. Handles Div 83A ESPP/RSU equity vesting, 12-month 50% CGT discount countdown, Tax Put-Aside Vault, and rolling local JSON backups. Built as an Offline PWA and Apple 5-OS SwiftUI app.";
    document.getElementById("geminiLiveUrl").value = "https://justynkeloth.online/aussietax-pro";
    document.getElementById("geminiGithubUrl").value = "https://github.com/jdkeloth";
  });

  document.getElementById("fillSampleApp2Btn")?.addEventListener("click", () => {
    document.getElementById("geminiRawNotes").value =
      "Built UOB KrisFlyer & Kris+ Miles Stack Tracker — a non-custodial Singapore credit card miles calculator that models S$5 UOB rounding blocks, deferred 2.4 mpd SIA spend thresholds, and Kris+ merchant stacking without ever asking for bank logins. Available free on Web.";
    document.getElementById("geminiLiveUrl").value = "https://justynkeloth.online/uob-krisflyer";
    document.getElementById("geminiGithubUrl").value = "https://github.com/jdkeloth";
  });

  document.querySelectorAll("[data-edit-example]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("geminiEditInstruction").value = btn.dataset.editExample;
    });
  });

  // Gemini screenshot upload
  document.getElementById("geminiShotUpload")?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    for (const f of files) {
      const uploaded = await uploadImageToServerOrDataUrl(f);
      pendingGeminiUploads.push(uploaded);
    }
    const thumbs = document.getElementById("geminiUploadedThumbs");
    if (thumbs) {
      thumbs.innerHTML = pendingGeminiUploads.map((u) => `
        <div class="upload-thumb-item"><img src="${esc(u.src)}" alt="${esc(u.title)}" /></div>
      `).join("");
    }
  });

  document.getElementById("runGeminiDraftBtn")?.addEventListener("click", runGeminiDraft);
  document.getElementById("runGeminiEditBtn")?.addEventListener("click", runGeminiEdit);
  document.getElementById("clearGeminiDraftBtn")?.addEventListener("click", () => {
    document.getElementById("geminiRawNotes").value = "";
    document.getElementById("geminiLiveUrl").value = "";
    document.getElementById("geminiGithubUrl").value = "";
    pendingGeminiUploads = [];
    document.getElementById("geminiUploadedThumbs").innerHTML = "";
  });

  // Manual Product Editor
  document.getElementById("cmsNewBlankProductBtn")?.addEventListener("click", async () => {
    const next = JSON.parse(JSON.stringify(studioData));
    const idx = next.products.length + 1;
    const newId = `app-${Date.now().toString(36)}`;
    next.products.push({
      id: newId,
      index: String(idx).padStart(2, "0"),
      name: `New Studio App ${idx}`,
      subtitle: "Upcoming CL App Studios Release",
      version: "v1.0",
      category: "Studio App",
      accentHex: "#143C32",
      icon: "assets/brand/cl-app-studios-logo.svg",
      status: "In Development",
      tagline: "Crafted with calm clarity by Chee Loong App Studios.",
      summary: "Describe what this platform does and who it helps.",
      description: "Full description of your new application.",
      highlights: ["Privacy-first architecture", "Designed for everyday ease"],
      platforms: [{ id: "web", name: "WebApp", detail: "Browser app", status: "Coming Soon", url: "" }],
      screenshots: [],
      links: {},
      techStack: ["Cloudflare Workers"]
    });
    selectedCmsProductId = newId;
    await persistStudioData(next, "Added blank product draft.");
  });

  document.getElementById("cmsProductForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editProdId").value;
    const next = JSON.parse(JSON.stringify(studioData));
    const target = next.products.find((p) => p.id === id);
    if (!target) return;

    target.name = document.getElementById("editProdName").value.trim() || target.name;
    target.version = document.getElementById("editProdVersion").value.trim() || "v1.0";
    target.subtitle = document.getElementById("editProdSubtitle").value.trim();
    target.category = document.getElementById("editProdCategory").value.trim() || "Studio App";
    target.status = document.getElementById("editProdStatus").value.trim();
    target.accentHex = document.getElementById("editProdAccent").value || "#143C32";
    target.tagline = document.getElementById("editProdTagline").value.trim();
    target.summary = document.getElementById("editProdSummary").value.trim();
    target.description = document.getElementById("editProdDescription").value.trim();
    target.highlights = document.getElementById("editProdHighlights").value
      .split("\n").map((s) => s.trim()).filter(Boolean);
    target.platforms = document.getElementById("editProdPlatforms").value
      .split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
        const [name, status = "Live", detail = "", url = ""] = line.split("|").map((s) => s.trim());
        return {
          id: name.toLowerCase().replace(/[^a-z0-9]+/g, ""),
          name,
          status,
          detail,
          url
        };
      });
    target.links = {
      ...(target.links || {}),
      live: document.getElementById("editProdLiveUrl").value.trim(),
      aiStudio: document.getElementById("editProdAiStudioUrl").value.trim(),
      github: document.getElementById("editProdGithubUrl").value.trim()
    };
    target.techStack = document.getElementById("editProdTechStack").value
      .split(",").map((s) => s.trim()).filter(Boolean);

    await persistStudioData(next, `Saved "${target.name}".`);
  });

  document.getElementById("editProdAddShotInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCmsProductId) return;
    const uploaded = await uploadImageToServerOrDataUrl(file);
    const next = JSON.parse(JSON.stringify(studioData));
    const target = next.products.find((p) => p.id === selectedCmsProductId);
    if (!target) return;
    target.screenshots = Array.isArray(target.screenshots) ? target.screenshots : [];
    target.screenshots.push({ src: uploaded.src, title: uploaded.title, caption: `${target.name} screenshot` });
    await persistStudioData(next, "Uploaded new screenshot.");
    e.target.value = "";
  });

  document.getElementById("deleteProdBtn")?.addEventListener("click", async () => {
    if (!selectedCmsProductId) return;
    if ((studioData.products || []).length <= 1) {
      showCmsToast("Keep at least one product in your studio showcase.", true);
      return;
    }
    const next = JSON.parse(JSON.stringify(studioData));
    const removed = next.products.find((p) => p.id === selectedCmsProductId);
    next.products = next.products.filter((p) => p.id !== selectedCmsProductId);
    next.products.forEach((p, i) => { p.index = String(i + 1).padStart(2, "0"); });
    selectedCmsProductId = next.products[0]?.id || null;
    await persistStudioData(next, `Deleted "${removed?.name || "product"}".`);
  });

  // Brand & Creator Bio Form
  document.getElementById("cmsBrandForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const next = JSON.parse(JSON.stringify(studioData));
    next.studio.name = document.getElementById("brandStudioName").value.trim() || next.studio.name;
    next.studio.fullName = document.getElementById("brandFullName").value.trim() || next.studio.fullName;
    next.studio.heroHeadline = document.getElementById("brandHeroHeadline").value.trim();
    next.studio.heroSubheadline = document.getElementById("brandHeroSubheadline").value.trim();
    next.creator.displayName = document.getElementById("creatorNameInput").value.trim();
    next.creator.roleSubtitle = document.getElementById("creatorSubtitleInput").value.trim();
    next.creator.bio = document.getElementById("creatorBioInput").value.trim();
    next.creator.philosophy = document.getElementById("creatorPhilosophyInput").value.trim();
    next.creator.socials = {
      ...(next.creator.socials || {}),
      github: document.getElementById("creatorGithubInput").value.trim(),
      linkedin: document.getElementById("creatorLinkedinInput").value.trim(),
      portfolio: document.getElementById("creatorPortfolioInput").value.trim(),
      email: document.getElementById("creatorEmailInput").value.trim()
    };
    next.studio.githubUrl = next.creator.socials.github || next.studio.githubUrl;
    next.studio.portfolioUrl = next.creator.socials.portfolio || next.studio.portfolioUrl;
    next.studio.contactEmail = next.creator.socials.email || next.studio.contactEmail;
    await persistStudioData(next, "Saved Brand & Creator About changes.");
  });

  // BYOK Key & JSON Export / Import / GitHub Sync
  document.getElementById("saveByokKeyBtn")?.addEventListener("click", () => {
    const key = document.getElementById("byokGeminiKey").value.trim();
    if (!key) return;
    try { sessionStorage.setItem(BYOK_KEY_STORAGE, key); } catch {}
    document.getElementById("byokGeminiKey").value = "";
    populateCmsForms();
    showCmsToast("Saved Gemini API key to browser session storage (never committed).");
  });

  document.getElementById("clearByokKeyBtn")?.addEventListener("click", () => {
    try { sessionStorage.removeItem(BYOK_KEY_STORAGE); } catch {}
    populateCmsForms();
    showCmsToast("Cleared browser session Gemini key.");
  });

  document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(studioData, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studio-content.json";
    a.click();
    URL.revokeObjectURL(url);
    showCmsToast("Downloaded studio-content.json.");
  });

  document.getElementById("importJsonInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.products)) throw new Error("Invalid studio-content.json format.");
      await persistStudioData(parsed, "Imported studio-content.json.");
    } catch (err) {
      showCmsToast(`Import failed: ${err.message}`, true);
    }
    e.target.value = "";
  });

  document.getElementById("resetDefaultDataBtn")?.addEventListener("click", async () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    const res = await fetch("/data/studio-content.json", { cache: "no-store" });
    if (res.ok) {
      const fresh = await res.json();
      await persistStudioData(fresh, "Restored default studio catalog.");
    }
  });

  document.getElementById("pushGithubBtn")?.addEventListener("click", pushContentToGithub);
}

async function init() {
  const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return "alabaster"; } })();
  applyTheme(savedTheme || "alabaster");
  wireEvents();
  await loadStudioData();
  activeRoute = parseRouteFromLocation();
  renderAll();
  updateVisibleView();
}

init();
