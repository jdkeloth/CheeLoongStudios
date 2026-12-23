// Chee Loong Studios (CL App Studios) — Public Showcase, Appearance Engine,
// Creator Authentication (Passcode + WebAuthn Passkeys) & Studio Editor

const THEME_KEY = "cl_studios_visitor_theme_v1";
const SESSION_KEY = "cl_studios_creator_session_v1";

const DEFAULT_APPEARANCE = {
  preset: "cl-classic",
  defaultTheme: "alabaster",
  pineColor: "#143C32",
  goldColor: "#D8A25E",
  bgColor: "#F7F4EC",
  sparkColor: "#34D399",
  fontStyle: "editorial",
  heroLayout: "split",
  cornerStyle: "soft",
  showIndexBand: true,
  showPillars: true,
  showCreatorTeaser: true,
  allowVisitorThemeToggle: true
};

const APPEARANCE_PRESETS = {
  "cl-classic": {
    preset: "cl-classic",
    defaultTheme: "alabaster",
    pineColor: "#143C32",
    goldColor: "#D8A25E",
    bgColor: "#F7F4EC",
    sparkColor: "#34D399"
  },
  "midnight-obsidian": {
    preset: "midnight-obsidian",
    defaultTheme: "obsidian",
    pineColor: "#143C32",
    goldColor: "#E8BD5B",
    bgColor: "#F7F4EC",
    sparkColor: "#34D399"
  },
  "botanical-sage": {
    preset: "botanical-sage",
    defaultTheme: "alabaster",
    pineColor: "#22493A",
    goldColor: "#C8944A",
    bgColor: "#FAF8F3",
    sparkColor: "#2EB67D"
  },
  "architectural-slate": {
    preset: "architectural-slate",
    defaultTheme: "alabaster",
    pineColor: "#182B3A",
    goldColor: "#D8A25E",
    bgColor: "#F4F6F8",
    sparkColor: "#38BDF8"
  }
};

let studioData = null;
let authState = {
  configured: true,
  signedIn: false,
  token: "",
  authMethod: null,
  email: "jdkeloth@gmail.com",
  hasPasskeys: false,
  passkeys: [],
  hasGeminiKey: false
};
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

function loadStoredToken() {
  try { return sessionStorage.getItem(SESSION_KEY) || ""; } catch { return ""; }
}

function saveStoredToken(token) {
  try {
    if (token) sessionStorage.setItem(SESSION_KEY, token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    ...(authState.token ? { Authorization: `Bearer ${authState.token}` } : {})
  };
}

function base64UrlToUint8(b64url) {
  let b64 = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bufferToBase64Url(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function supportsWebAuthn() {
  return Boolean(
    window.PublicKeyCredential &&
    navigator.credentials &&
    typeof navigator.credentials.create === "function" &&
    typeof navigator.credentials.get === "function"
  );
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
   LIVE APPEARANCE & THEME ENGINE
   ============================================================================ */
function applyTheme(theme, persistVisitorChoice = true) {
  const safeTheme = theme === "obsidian" ? "obsidian" : "alabaster";
  document.documentElement.setAttribute("data-theme", safeTheme);
  if (persistVisitorChoice) {
    try { localStorage.setItem(THEME_KEY, safeTheme); } catch {}
  }
  const lbl = document.getElementById("themeToggleLabel");
  const ico = document.getElementById("themeToggleIcon");
  if (lbl) lbl.textContent = safeTheme === "obsidian" ? "Alabaster" : "Obsidian";
  if (ico) {
    ico.innerHTML = safeTheme === "obsidian"
      ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
      : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`;
  }
}

function applyAppearance(rawAppearance, forceDefaultTheme = false) {
  const ap = { ...DEFAULT_APPEARANCE, ...(rawAppearance || {}) };
  const root = document.documentElement;

  root.setAttribute("data-font-style", ap.fontStyle || "editorial");
  root.setAttribute("data-hero-layout", ap.heroLayout || "split");
  root.setAttribute("data-corner-style", ap.cornerStyle || "soft");

  // Apply custom palette colors cleanly
  const isCustomPine = ap.pineColor && ap.pineColor.toLowerCase() !== "#143c32";
  const isCustomGold = ap.goldColor && ap.goldColor.toLowerCase() !== "#d8a25e";
  const isCustomBg = ap.bgColor && ap.bgColor.toLowerCase() !== "#f7f4ec";
  const isCustomSpark = ap.sparkColor && ap.sparkColor.toLowerCase() !== "#34d399";

  if (isCustomPine) {
    root.style.setProperty("--pine", ap.pineColor);
    root.style.setProperty("--band-dark", ap.pineColor);
  } else {
    root.style.removeProperty("--pine");
    root.style.removeProperty("--band-dark");
  }

  if (isCustomGold) {
    root.style.setProperty("--gold", ap.goldColor);
    root.style.setProperty("--gold-bright", ap.goldColor);
  } else {
    root.style.removeProperty("--gold");
    root.style.removeProperty("--gold-bright");
  }

  if (isCustomSpark) {
    root.style.setProperty("--spark", ap.sparkColor);
  } else {
    root.style.removeProperty("--spark");
  }

  const savedVisitorTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })();
  const targetTheme = forceDefaultTheme
    ? ap.defaultTheme
    : (ap.allowVisitorThemeToggle && savedVisitorTheme ? savedVisitorTheme : ap.defaultTheme);
  applyTheme(targetTheme, false);

  if (targetTheme === "alabaster" && isCustomBg) {
    root.style.setProperty("--bg", ap.bgColor);
    root.style.setProperty("--hero-tint", `color-mix(in srgb, ${ap.bgColor} 92%, ${ap.pineColor || "#143C32"} 8%)`);
  } else {
    root.style.removeProperty("--bg");
    root.style.removeProperty("--hero-tint");
  }

  // Section visibility
  const toggleEl = (id, show) => { const el = document.getElementById(id); if (el) el.hidden = !show; };
  toggleEl("homeIndexBandSection", ap.showIndexBand !== false);
  toggleEl("homePillarsSection", ap.showPillars !== false);
  toggleEl("homeCreatorSection", ap.showCreatorTeaser !== false);

  const themeBtn = document.getElementById("themeToggleBtn");
  if (themeBtn) themeBtn.hidden = ap.allowVisitorThemeToggle === false;
}

/* ============================================================================
   DATA & AUTH SYNC
   ============================================================================ */
async function loadStudioData() {
  try {
    const res = await fetch("/api/studio/content", { cache: "no-store" });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload.data) {
        studioData = payload.data;
        return;
      }
    }
  } catch {}

  try {
    const res = await fetch("/data/studio-content.json", { cache: "no-store" });
    if (res.ok) studioData = await res.json();
  } catch {}
}

async function checkAuthStatus() {
  authState.token = loadStoredToken();
  try {
    const res = await fetch("/api/auth/status", {
      headers: authState.token ? { Authorization: `Bearer ${authState.token}` } : {},
      cache: "no-store"
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok) {
        authState.configured = Boolean(data.configured);
        authState.signedIn = Boolean(data.signedIn);
        authState.authMethod = data.authMethod || null;
        authState.email = data.email || "jdkeloth@gmail.com";
        authState.hasPasskeys = Boolean(data.hasPasskeys);
        authState.passkeys = Array.isArray(data.passkeys) ? data.passkeys : [];
        authState.hasGeminiKey = Boolean(data.hasGeminiKey);
        if (!authState.signedIn && authState.token) {
          authState.token = "";
          saveStoredToken("");
        }
      }
    }
  } catch {}
  syncAuthChrome();
}

function syncAuthChrome() {
  const signedIn = Boolean(authState.signedIn);
  const studioBtn = document.getElementById("headerCreatorStudioBtn");
  const signOutBtn = document.getElementById("headerSignOutBtn");
  const footerLink = document.getElementById("footerCreatorAuthLink");
  const mobileLink = document.getElementById("mobileCreatorNavLink");
  const platAddBtn = document.getElementById("platformsAddAppBtn");

  if (studioBtn) studioBtn.hidden = !signedIn;
  if (signOutBtn) signOutBtn.hidden = !signedIn;
  if (platAddBtn) platAddBtn.hidden = !signedIn;
  if (footerLink) footerLink.textContent = signedIn ? "Creator Studio (Signed In)" : "Creator Sign In";
  if (mobileLink) mobileLink.textContent = signedIn ? "Creator Studio" : "Creator Sign In";

  // Auth gate vs. private workspace
  const gate = document.getElementById("creatorAuthGate");
  const workspace = document.getElementById("creatorStudioWorkspace");
  if (gate) gate.hidden = signedIn;
  if (workspace) workspace.hidden = !signedIn;

  if (!signedIn) {
    const setupForm = document.getElementById("creatorSetupForm");
    const loginBox = document.getElementById("creatorLoginBox");
    const title = document.getElementById("authGateTitle");
    const sub = document.getElementById("authGateSubtitle");
    const loginEmail = document.getElementById("loginEmailInput");
    const setupEmail = document.getElementById("setupEmailInput");
    const passkeyBlock = document.getElementById("passkeySignInBlock");

    if (loginEmail) loginEmail.value = authState.email || "jdkeloth@gmail.com";
    if (setupEmail && !setupEmail.value) setupEmail.value = authState.email || "jdkeloth@gmail.com";

    if (!authState.configured) {
      if (title) title.textContent = "Set Up Your Creator Account";
      if (sub) sub.textContent = "Create your private Creator passcode once to edit content, customize the design, and publish updates live.";
      if (setupForm) setupForm.hidden = false;
      if (loginBox) loginBox.hidden = true;
    } else {
      if (title) title.textContent = "Creator Sign In";
      if (sub) sub.textContent = "Sign in as Chee Loong to edit products, customize how the site looks, and publish updates live.";
      if (setupForm) setupForm.hidden = true;
      if (loginBox) loginBox.hidden = false;
      if (passkeyBlock) passkeyBlock.hidden = !(authState.hasPasskeys && supportsWebAuthn());
    }
  }
}

function handleUnauthorized(res, fallbackMsg = "Your session expired. Please sign in again.") {
  if (res && res.status === 401) {
    authState.signedIn = false;
    authState.token = "";
    saveStoredToken("");
    syncAuthChrome();
    showAuthStatus(fallbackMsg, true);
    return true;
  }
  return false;
}

function showAuthStatus(msg, isErr = false) {
  const el = document.getElementById("authGateStatus");
  if (!el) return;
  el.textContent = msg;
  el.className = `cms-toast${isErr ? " err" : ""}`;
  el.hidden = false;
  announce(msg);
}

function showCmsToast(msg, isError = false) {
  const el = document.getElementById("cmsGlobalToast");
  if (!el) return;
  el.textContent = msg;
  el.className = `cms-toast${isError ? " err" : ""}`;
  el.hidden = false;
  announce(msg);
}

async function persistStudioData(nextData, successMessage = "Changes published live.") {
  const res = await fetch("/api/studio/content", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ data: nextData })
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.ok) {
    if (!handleUnauthorized(res)) {
      showCmsToast(payload.error || "Could not save changes. Please try again.", true);
    }
    return false;
  }
  studioData = payload.data || nextData;
  applyAppearance(studioData.appearance);
  renderAll();
  showCmsToast(successMessage);
  return true;
}

/* ============================================================================
   MULTI-PAGE ROUTE HELPERS (Genuine Full-Page Navigation)
   ============================================================================ */
function parseRouteFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const qView = params.get("view");
  if (qView) return { view: qView, param: params.get("id") || "" };
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, "");
  if (!cleanPath || cleanPath === "index.html") return { view: "home", param: "" };
  const parts = cleanPath.split("/");
  if (parts[0] === "products" && parts[1]) return { view: "product-detail", param: decodeURIComponent(parts[1]) };
  if (["products", "platforms", "about", "studio"].includes(parts[0])) return { view: parts[0], param: "" };
  return { view: "home", param: "" };
}

function navigateTo(route, param = "", query = "") {
  const baseUrl = route === "home"
    ? "/"
    : route === "product-detail"
      ? `/products/${encodeURIComponent(param)}`
      : `/${route}`;
  const fullUrl = query ? `${baseUrl}?${query}` : baseUrl;
  window.location.assign(fullUrl);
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
    syncAuthChrome();
    if (authState.signedIn) populateCmsForms();
  }

  const baseName = studioData?.studio?.name || "Chee Loong Studios";
  const titles = {
    home: `${baseName} — CL App Studios`,
    products: `Products — ${baseName}`,
    "product-detail": `${(studioData?.products || []).find((p) => p.id === activeRoute.param)?.name || "Product"} — ${baseName}`,
    platforms: `Platform Availability — ${baseName}`,
    about: `About & Creator — ${baseName}`,
    studio: authState.signedIn ? `Creator Studio — ${baseName}` : `Creator Sign In — ${baseName}`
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
   PUBLIC RENDERING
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

  ["headerGithubLink", "heroGithubLink", "homeGithubLink"].forEach((id) => {
    const a = document.getElementById(id);
    if (a && studio.githubUrl) a.href = studio.githubUrl;
  });
  const portLink = document.getElementById("homePortfolioLink");
  if (portLink && studio.portfolioUrl) portLink.href = studio.portfolioUrl;

  renderHeroStage();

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
      ${authState.signedIn ? `<button type="button" class="btn btn-ghost btn-sm" id="detailEditInCmsBtn">Edit ${esc(prod.name)}</button>` : ""}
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
    navigateTo("studio", "", `tab=products&edit=${encodeURIComponent(prod.id)}`);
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
  if (activeRoute.view === "studio" && authState.signedIn) populateCmsForms();
}

/* ============================================================================
   CREATOR STUDIO WORKSPACE (AUTHENTICATED ONLY)
   ============================================================================ */
function switchCmsTab(tabName) {
  document.querySelectorAll("[data-cms-tab]").forEach((btn) => {
    btn.setAttribute("aria-selected", String(btn.dataset.cmsTab === tabName));
  });
  document.querySelectorAll(".cms-panel").forEach((panel) => {
    panel.hidden = panel.id !== `cmsPanel-${tabName}`;
  });
}

function readAppearanceFromForm() {
  const activePreset = document.querySelector(".preset-card.active")?.dataset.preset || "custom";
  return {
    preset: activePreset,
    defaultTheme: document.getElementById("appDefaultTheme")?.value || "alabaster",
    pineColor: document.getElementById("appPineColor")?.value || "#143C32",
    goldColor: document.getElementById("appGoldColor")?.value || "#D8A25E",
    bgColor: document.getElementById("appBgColor")?.value || "#F7F4EC",
    sparkColor: document.getElementById("appSparkColor")?.value || "#34D399",
    fontStyle: document.getElementById("appFontStyle")?.value || "editorial",
    heroLayout: document.getElementById("appHeroLayout")?.value || "split",
    cornerStyle: document.getElementById("appCornerStyle")?.value || "soft",
    showIndexBand: Boolean(document.getElementById("appShowIndexBand")?.checked),
    showPillars: Boolean(document.getElementById("appShowPillars")?.checked),
    showCreatorTeaser: Boolean(document.getElementById("appShowCreatorTeaser")?.checked),
    allowVisitorThemeToggle: Boolean(document.getElementById("appAllowThemeToggle")?.checked)
  };
}

function populateAppearanceForm(ap) {
  const a = { ...DEFAULT_APPEARANCE, ...(ap || {}) };
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

  setVal("appPineColor", a.pineColor); setText("appPineHex", a.pineColor.toUpperCase());
  setVal("appGoldColor", a.goldColor); setText("appGoldHex", a.goldColor.toUpperCase());
  setVal("appBgColor", a.bgColor); setText("appBgHex", a.bgColor.toUpperCase());
  setVal("appSparkColor", a.sparkColor); setText("appSparkHex", a.sparkColor.toUpperCase());
  setVal("appDefaultTheme", a.defaultTheme);
  setVal("appFontStyle", a.fontStyle);
  setVal("appHeroLayout", a.heroLayout);
  setVal("appCornerStyle", a.cornerStyle);
  setChk("appShowIndexBand", a.showIndexBand !== false);
  setChk("appShowPillars", a.showPillars !== false);
  setChk("appShowCreatorTeaser", a.showCreatorTeaser !== false);
  setChk("appAllowThemeToggle", a.allowVisitorThemeToggle !== false);

  document.querySelectorAll(".preset-card").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.preset === a.preset);
  });
}

function renderPasskeysList() {
  const el = document.getElementById("registeredPasskeysList");
  if (!el) return;
  if (!authState.passkeys.length) {
    el.innerHTML = `<p class="cms-hint" style="margin:0;">No passkeys enrolled yet. Add Touch ID or Face ID above for one-tap sign-in.</p>`;
    return;
  }
  el.innerHTML = authState.passkeys.map((pk) => {
    const dt = pk.createdAt ? new Date(pk.createdAt).toLocaleDateString() : "Active";
    return `
      <div class="passkey-item">
        <div>
          <strong>${esc(pk.label || "Synced Passkey")}</strong>
          <span>Added ${esc(dt)}</span>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-delete-passkey="${esc(pk.id)}">Remove</button>
      </div>
    `;
  }).join("");

  el.querySelectorAll("[data-delete-passkey]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await fetch("/api/auth/passkey/delete", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ credentialId: btn.dataset.deletePasskey })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (!handleUnauthorized(res)) showCmsToast(data.error || "Could not remove passkey.", true);
        return;
      }
      authState.passkeys = data.passkeys || [];
      authState.hasPasskeys = authState.passkeys.length > 0;
      renderPasskeysList();
      showCmsToast("Passkey removed.");
    });
  });
}

function populateCmsForms() {
  if (!studioData || !authState.signedIn) return;

  populateAppearanceForm(studioData.appearance);
  renderPasskeysList();

  const keyStatus = document.getElementById("geminiKeyStatusText");
  const clearKeyBtn = document.getElementById("clearServerGeminiKeyBtn");
  if (keyStatus) {
    keyStatus.textContent = authState.hasGeminiKey
      ? "Your personal Google AI Studio API key is connected and stored privately on your server."
      : "Optionally connect your Google AI Studio API key (stored privately on your server) for enhanced Gemini writing and screenshot inspection.";
  }
  if (clearKeyBtn) clearKeyBtn.hidden = !authState.hasGeminiKey;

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
        await persistStudioData(next, "Product order updated.");
      });
    });
  }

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
    setVal("editProdPlatforms", (prod.platforms || []).map((pl) => `${pl.name} | ${pl.status} | ${pl.detail || ""} | ${pl.url || ""}`).join("\n"));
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
          await persistStudioData(next, "Screenshot removed.");
        });
      });
    }
  } else if (form) {
    form.hidden = true;
  }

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

async function uploadImageToServer(file) {
  const dataUrl = await readFileAsDataUrl(file);
  const res = await fetch("/api/studio/upload", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ fileName: file.name, dataUrl })
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.ok) {
    if (!handleUnauthorized(res)) showCmsToast(payload.error || "Image upload failed.", true);
    return null;
  }
  return { src: payload.url, dataUrl, title: file.name.replace(/\.[^.]+$/, "") };
}

function renderGeminiDraftPreview(result) {
  const slot = document.getElementById("geminiPreviewSlot");
  if (!slot) return;
  const p = result.product;
  const firstShot = p.screenshots?.[0]?.src;

  slot.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <span class="product-version-pill"><span class="spark-dot"></span><span>Draft Preview</span></span>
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
      <button type="button" class="btn btn-pine" id="publishGeminiDraftBtn">Publish Live</button>
      <button type="button" class="btn btn-ghost btn-sm" id="discardGeminiDraftBtn">Discard</button>
    </div>
  `;

  document.getElementById("publishGeminiDraftBtn")?.addEventListener("click", async () => {
    if (!pendingGeminiDraft?.product) return;
    const next = JSON.parse(JSON.stringify(studioData));
    const newProd = JSON.parse(JSON.stringify(pendingGeminiDraft.product));
    if (next.products.some((item) => item.id === newProd.id)) {
      newProd.id = `${newProd.id}-${Date.now().toString(36).slice(-4)}`;
    }
    newProd.index = String(next.products.length + 1).padStart(2, "0");
    next.products.push(newProd);
    const saved = await persistStudioData(next, `Published "${newProd.name}" live!`);
    if (!saved) return;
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
        <p>Your new app is live across Chee Loong Studios.</p>
        <a class="btn btn-pine btn-sm" href="/products/${esc(newProd.id)}" data-route="product-detail" data-param="${esc(newProd.id)}">View Live Product Page &rarr;</a>
      </div>
    `;
  });

  document.getElementById("discardGeminiDraftBtn")?.addEventListener("click", () => {
    pendingGeminiDraft = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Draft cleared</strong><p>Paste new notes whenever you are ready.</p></div>`;
  });
}

function renderGeminiEditPreview(result) {
  const slot = document.getElementById("geminiPreviewSlot");
  if (!slot) return;

  slot.innerHTML = `
    <div style="margin-bottom:14px;">
      <span class="product-version-pill"><span class="spark-dot"></span><span>Proposed Update</span></span>
    </div>
    <h3 class="serif-h3">Ready to Apply</h3>
    <p class="editorial-body">${esc(result.patch?.changeSummary || "Your requested changes are ready.")}</p>
    <div class="cms-actions-row" style="margin-top:16px;">
      <button type="button" class="btn btn-pine" id="applyGeminiEditBtn">Publish Update Live</button>
      <button type="button" class="btn btn-ghost btn-sm" id="discardGeminiEditBtn">Cancel</button>
    </div>
  `;

  document.getElementById("applyGeminiEditBtn")?.addEventListener("click", async () => {
    if (!pendingGeminiEditResult?.updatedContent) return;
    const saved = await persistStudioData(pendingGeminiEditResult.updatedContent, "Update published live!");
    if (!saved) return;
    pendingGeminiEditResult = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Update published live!</strong><p>Your changes are live across Chee Loong Studios.</p></div>`;
  });

  document.getElementById("discardGeminiEditBtn")?.addEventListener("click", () => {
    pendingGeminiEditResult = null;
    slot.innerHTML = `<div class="preview-empty"><strong>Update cancelled</strong><p>No changes were made.</p></div>`;
  });
}

async function runGeminiDraft() {
  const rawNotes = document.getElementById("geminiRawNotes")?.value.trim() || "";
  const liveUrl = document.getElementById("geminiLiveUrl")?.value.trim() || "";
  const githubUrl = document.getElementById("geminiGithubUrl")?.value.trim() || "";
  const statusEl = document.getElementById("geminiStatusBox");
  const btn = document.getElementById("runGeminiDraftBtn");

  if (!rawNotes && !liveUrl && !githubUrl) {
    if (statusEl) { statusEl.textContent = "Add a few notes or a link first."; statusEl.hidden = false; }
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.textContent = "Drafting your showcase..."; statusEl.hidden = false; }

  try {
    const res = await fetch("/api/gemini/draft-app", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        rawNotes,
        liveUrl,
        githubUrl,
        screenshots: pendingGeminiUploads,
        existingCount: studioData.products.length
      })
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.ok) {
      if (!handleUnauthorized(res)) {
        if (statusEl) statusEl.textContent = payload.error || "Could not create draft right now.";
      }
      return;
    }
    pendingGeminiDraft = payload;
    renderGeminiDraftPreview(payload);
    if (statusEl) statusEl.textContent = "Draft ready — review on the right and click Publish Live when it looks good.";
  } catch {
    if (statusEl) statusEl.textContent = "Could not connect. Please try again.";
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function runGeminiEdit() {
  const instruction = document.getElementById("geminiEditInstruction")?.value.trim() || "";
  const statusEl = document.getElementById("geminiStatusBox");
  const btn = document.getElementById("runGeminiEditBtn");
  if (!instruction) {
    if (statusEl) { statusEl.textContent = "Describe the change you would like first."; statusEl.hidden = false; }
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.textContent = "Preparing your update..."; statusEl.hidden = false; }

  try {
    const res = await fetch("/api/gemini/edit-site", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ instruction, currentData: studioData })
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.ok) {
      if (!handleUnauthorized(res)) {
        if (statusEl) statusEl.textContent = payload.error || "Could not prepare update.";
      }
      return;
    }
    pendingGeminiEditResult = payload;
    renderGeminiEditPreview(payload);
    if (statusEl) statusEl.textContent = "Update ready — review on the right and click Publish Update Live.";
  } catch {
    if (statusEl) statusEl.textContent = "Could not connect. Please try again.";
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function signOutCreator() {
  try {
    await fetch("/api/auth/logout", { method: "POST", headers: authHeaders() });
  } catch {}
  authState.signedIn = false;
  authState.token = "";
  saveStoredToken("");
  syncAuthChrome();
  renderAll();
  if (activeRoute.view === "studio") {
    showAuthStatus("You have signed out.");
  } else {
    announce("Signed out of Creator Studio.");
  }
}

async function pushContentToGithub() {
  const repo = document.getElementById("ghRepoInput")?.value.trim();
  const token = document.getElementById("ghTokenInput")?.value.trim();
  const statusEl = document.getElementById("ghSyncStatus");
  if (!repo || !repo.includes("/") || !token) {
    if (statusEl) { statusEl.textContent = "Enter your GitHub repository and Personal Access Token first."; statusEl.hidden = false; }
    return;
  }
  if (statusEl) { statusEl.textContent = "Syncing to GitHub..."; statusEl.hidden = false; }
  const apiUrl = `https://api.github.com/repos/${repo}/contents/public/data/studio-content.json`;
  try {
    let sha;
    const getRes = await fetch(`${apiUrl}?ref=main`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" }
    });
    if (getRes.ok) sha = (await getRes.json()).sha;
    const jsonStr = JSON.stringify(studioData, null, 2) + "\n";
    const bytes = new TextEncoder().encode(jsonStr);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify({ message: "chore(studio): sync content from Creator Studio", content: btoa(bin), branch: "main", ...(sha ? { sha } : {}) })
    });
    const putData = await putRes.json();
    if (!putRes.ok) throw new Error(putData.message || "GitHub sync failed.");
    if (statusEl) statusEl.textContent = `Synced cleanly to ${repo}.`;
  } catch (err) {
    if (statusEl) statusEl.textContent = `GitHub sync failed: ${err.message}`;
  }
}

/* ============================================================================
   EVENT WIRING
   ============================================================================ */
function wireEvents() {
  // Links use genuine multi-page navigation (<a href="..."> loads each dedicated route cleanly).
  // Keyboard shortcut Alt+O opens Creator Studio / Sign In
  document.addEventListener("keydown", (e) => {
    if (e.altKey && (e.key === "o" || e.key === "O")) {
      e.preventDefault();
      navigateTo("studio");
    }
    const modal = document.getElementById("lightboxModal");
    if (!modal || modal.hidden) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") stepLightbox(-1);
    else if (e.key === "ArrowRight") stepLightbox(1);
  });

  document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "obsidian" ? "alabaster" : "obsidian", true);
  });

  document.getElementById("mobileMenuBtn")?.addEventListener("click", function () {
    const drawer = document.getElementById("mobileNavDrawer");
    if (!drawer) return;
    drawer.hidden = !drawer.hidden;
    this.setAttribute("aria-expanded", String(!drawer.hidden));
  });

  ["headerSignOutBtn", "workspaceSignOutBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", signOutCreator);
  });

  // First-time Creator setup
  document.getElementById("creatorSetupForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("setupEmailInput").value.trim();
    const passcode = document.getElementById("setupPasscodeInput").value;
    const confirm = document.getElementById("setupPasscodeConfirm").value;
    if (passcode !== confirm) {
      showAuthStatus("Passcodes do not match. Please try again.", true);
      return;
    }
    const btn = document.getElementById("creatorSetupSubmitBtn");
    if (btn) btn.disabled = true;
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, passcode })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showAuthStatus(data.error || "Could not create account.", true);
        return;
      }
      authState = { ...authState, configured: true, signedIn: true, token: data.token, authMethod: data.authMethod, email: data.email, passkeys: data.passkeys || [], hasGeminiKey: Boolean(data.hasGeminiKey) };
      saveStoredToken(data.token);
      syncAuthChrome();
      populateCmsForms();
      renderAll();
      showCmsToast("Creator account ready! Welcome to Chee Loong App Studios.");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Creator Passcode Login
  document.getElementById("creatorLoginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const passcode = document.getElementById("loginPasscodeInput").value;
    const btn = document.getElementById("creatorLoginSubmitBtn");
    if (btn) btn.disabled = true;
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showAuthStatus(data.error || "Incorrect passcode.", true);
        return;
      }
      document.getElementById("loginPasscodeInput").value = "";
      authState = { ...authState, configured: true, signedIn: true, token: data.token, authMethod: data.authMethod, email: data.email, passkeys: data.passkeys || [], hasPasskeys: (data.passkeys || []).length > 0, hasGeminiKey: Boolean(data.hasGeminiKey) };
      saveStoredToken(data.token);
      syncAuthChrome();
      populateCmsForms();
      renderAll();
      showCmsToast("Signed in as Chee Loong.");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Passkey Login (Touch ID / Face ID)
  document.getElementById("passkeyLoginBtn")?.addEventListener("click", async function () {
    if (!supportsWebAuthn()) return;
    this.disabled = true;
    try {
      const optRes = await fetch("/api/auth/passkey/login/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.ok) { showAuthStatus(optData.error || "No passkeys found.", true); return; }
      const publicKey = {
        ...optData.options,
        challenge: base64UrlToUint8(optData.options.challenge),
        allowCredentials: (optData.options.allowCredentials || []).map((c) => ({ ...c, id: base64UrlToUint8(c.id) }))
      };
      const cred = await navigator.credentials.get({ publicKey });
      if (!cred?.response) return;
      const verRes = await fetch("/api/auth/passkey/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: optData.challengeId,
          credentialId: cred.id,
          clientDataJSON: bufferToBase64Url(cred.response.clientDataJSON),
          authenticatorData: bufferToBase64Url(cred.response.authenticatorData),
          signature: bufferToBase64Url(cred.response.signature)
        })
      });
      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok || !verData.ok) { showAuthStatus(verData.error || "Passkey sign-in failed.", true); return; }
      authState = { ...authState, configured: true, signedIn: true, token: verData.token, authMethod: "passkey", email: verData.email, passkeys: verData.passkeys || [], hasPasskeys: true, hasGeminiKey: Boolean(verData.hasGeminiKey) };
      saveStoredToken(verData.token);
      syncAuthChrome();
      populateCmsForms();
      renderAll();
      showCmsToast("Signed in with Passkey.");
    } catch {
      showAuthStatus("Passkey prompt cancelled. You can also sign in with your passcode.", true);
    } finally {
      this.disabled = false;
    }
  });

  // Register Passkey
  document.getElementById("registerPasskeyBtn")?.addEventListener("click", async function () {
    if (!supportsWebAuthn()) { showCmsToast("Passkeys are not supported in this browser.", true); return; }
    this.disabled = true;
    try {
      const optRes = await fetch("/api/auth/passkey/register/options", { method: "POST", headers: authHeaders(), body: "{}" });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.ok) {
        if (!handleUnauthorized(optRes)) showCmsToast(optData.error || "Could not start passkey setup.", true);
        return;
      }
      const publicKey = {
        ...optData.options,
        challenge: base64UrlToUint8(optData.options.challenge),
        user: { ...optData.options.user, id: base64UrlToUint8(optData.options.user.id) },
        excludeCredentials: (optData.options.excludeCredentials || []).map((c) => ({ ...c, id: base64UrlToUint8(c.id) }))
      };
      const cred = await navigator.credentials.create({ publicKey });
      if (!cred?.response || typeof cred.response.getPublicKey !== "function") {
        showCmsToast("Browser did not return a compatible passkey.", true);
        return;
      }
      const spki = bufferToBase64Url(cred.response.getPublicKey());
      const label = document.getElementById("passkeyLabelInput")?.value.trim() || "Synced Device Passkey";
      const verRes = await fetch("/api/auth/passkey/register/verify", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ challengeId: optData.challengeId, credentialId: cred.id, publicKeySpki: spki, label })
      });
      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok || !verData.ok) { showCmsToast(verData.error || "Could not save passkey.", true); return; }
      authState.passkeys = verData.passkeys || [];
      authState.hasPasskeys = authState.passkeys.length > 0;
      document.getElementById("passkeyLabelInput").value = "";
      renderPasskeysList();
      showCmsToast("Passkey enrolled! You can now sign in with Touch ID / Face ID.");
    } catch {
      showCmsToast("Passkey enrollment cancelled.", true);
    } finally {
      this.disabled = false;
    }
  });

  // Change Passcode
  document.getElementById("changePasscodeForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const currentPasscode = document.getElementById("currentPasscodeInput").value;
    const newPasscode = document.getElementById("newPasscodeInput").value;
    const res = await fetch("/api/auth/change-passcode", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ currentPasscode, newPasscode, email: authState.email })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!handleUnauthorized(res)) showCmsToast(data.error || "Could not update passcode.", true);
      return;
    }
    document.getElementById("currentPasscodeInput").value = "";
    document.getElementById("newPasscodeInput").value = "";
    showCmsToast("Creator passcode updated.");
  });

  // Save/Clear private server Gemini Key
  document.getElementById("saveServerGeminiKeyBtn")?.addEventListener("click", async () => {
    const apiKey = document.getElementById("serverGeminiKeyInput").value.trim();
    if (!apiKey) return;
    const res = await fetch("/api/auth/gemini-key", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ apiKey })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { if (!handleUnauthorized(res)) showCmsToast(data.error || "Could not save key.", true); return; }
    document.getElementById("serverGeminiKeyInput").value = "";
    authState.hasGeminiKey = Boolean(data.hasGeminiKey);
    populateCmsForms();
    showCmsToast("Personal Gemini API key saved privately.");
  });

  document.getElementById("clearServerGeminiKeyBtn")?.addEventListener("click", async () => {
    const res = await fetch("/api/auth/gemini-key", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ apiKey: "" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { if (!handleUnauthorized(res)) showCmsToast(data.error || "Could not remove key.", true); return; }
    authState.hasGeminiKey = Boolean(data.hasGeminiKey);
    populateCmsForms();
    showCmsToast("Removed personal Gemini API key.");
  });

  // Hero & Lightbox
  document.getElementById("heroStageLightboxBtn")?.addEventListener("click", () => {
    const prod = studioData?.products?.[heroStageIndex];
    if (prod?.screenshots?.length) openLightbox(prod.screenshots, 0);
  });

  ["homeCreatorZoomBtn", "aboutCreatorZoomBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => {
      if (!studioData?.creator?.portrait) return;
      openLightbox([{ src: studioData.creator.portrait, title: studioData.creator.displayName, caption: studioData.creator.portraitCaption || studioData.creator.roleSubtitle }], 0);
    });
  });

  document.getElementById("lightboxCloseBtn")?.addEventListener("click", closeLightbox);
  document.getElementById("lightboxPrevBtn")?.addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lightboxNextBtn")?.addEventListener("click", () => stepLightbox(1));
  document.getElementById("lightboxModal")?.addEventListener("click", (e) => {
    if (e.target.id === "lightboxModal") closeLightbox();
  });

  // CMS Tabs
  document.querySelectorAll("[data-cms-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchCmsTab(btn.dataset.cmsTab));
  });

  // Gemini Mode Toggle
  document.querySelectorAll("[data-gemini-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.geminiMode;
      document.querySelectorAll("[data-gemini-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      document.getElementById("geminiNewAppBox").hidden = mode !== "new-app";
      document.getElementById("geminiEditSiteBox").hidden = mode !== "edit-site";
    });
  });

  // Appearance Presets + Live Preview
  document.querySelectorAll(".preset-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = APPEARANCE_PRESETS[btn.dataset.preset];
      if (!preset) return;
      const merged = { ...readAppearanceFromForm(), ...preset };
      populateAppearanceForm(merged);
      applyAppearance(merged, true);
    });
  });

  const livePreviewInputs = [
    "appPineColor", "appGoldColor", "appBgColor", "appSparkColor",
    "appDefaultTheme", "appFontStyle", "appHeroLayout", "appCornerStyle",
    "appShowIndexBand", "appShowPillars", "appShowCreatorTeaser", "appAllowThemeToggle"
  ];
  livePreviewInputs.forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
      const current = readAppearanceFromForm();
      document.getElementById("appPineHex").textContent = current.pineColor.toUpperCase();
      document.getElementById("appGoldHex").textContent = current.goldColor.toUpperCase();
      document.getElementById("appBgHex").textContent = current.bgColor.toUpperCase();
      document.getElementById("appSparkHex").textContent = current.sparkColor.toUpperCase();
      applyAppearance(current, id === "appDefaultTheme");
    });
  });

  document.getElementById("appearanceForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const next = JSON.parse(JSON.stringify(studioData));
    next.appearance = readAppearanceFromForm();
    await persistStudioData(next, "Appearance published live!");
  });

  document.getElementById("resetAppearanceBtn")?.addEventListener("click", async () => {
    const next = JSON.parse(JSON.stringify(studioData));
    next.appearance = { ...DEFAULT_APPEARANCE };
    populateAppearanceForm(next.appearance);
    applyAppearance(next.appearance, true);
    await persistStudioData(next, "Restored CL Classic Pine & Brass appearance.");
  });

  // Samples & Gemini Controls
  document.getElementById("fillSampleAppBtn")?.addEventListener("click", () => {
    document.getElementById("geminiRawNotes").value =
      "Built AussieTax Pro — my local-first Australian personal tax & ATO myTax planner for FY 2024-27. Handles Div 83A ESPP/RSU equity vesting, 12-month 50% CGT discount countdown, Tax Put-Aside Vault, and rolling local JSON backups. Built as an Offline PWA and Apple 5-OS SwiftUI app.";
    document.getElementById("geminiLiveUrl").value = "https://justyn-portfolio.clappstudio.workers.dev/aussietax-pro";
    document.getElementById("geminiGithubUrl").value = "https://github.com/jdkeloth";
  });

  document.getElementById("fillSampleApp2Btn")?.addEventListener("click", () => {
    document.getElementById("geminiRawNotes").value =
      "Built UOB KrisFlyer & Kris+ Miles Stack Tracker — a non-custodial Singapore credit card miles calculator that models S$5 UOB rounding blocks, deferred 2.4 mpd SIA spend thresholds, and Kris+ merchant stacking without ever asking for bank logins. Available free on Web.";
    document.getElementById("geminiLiveUrl").value = "https://justyn-portfolio.clappstudio.workers.dev/uob-krisflyer";
    document.getElementById("geminiGithubUrl").value = "https://github.com/jdkeloth";
  });

  document.querySelectorAll("[data-edit-example]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("geminiEditInstruction").value = btn.dataset.editExample;
    });
  });

  document.getElementById("geminiShotUpload")?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    for (const f of files) {
      const uploaded = await uploadImageToServer(f);
      if (uploaded) pendingGeminiUploads.push(uploaded);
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

  // Product Editor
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
    await persistStudioData(next, "Added blank app draft.");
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
    target.highlights = document.getElementById("editProdHighlights").value.split("\n").map((s) => s.trim()).filter(Boolean);
    target.platforms = document.getElementById("editProdPlatforms").value.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [name, status = "Live", detail = "", url = ""] = line.split("|").map((s) => s.trim());
      return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, ""), name, status, detail, url };
    });
    target.links = {
      ...(target.links || {}),
      live: document.getElementById("editProdLiveUrl").value.trim(),
      aiStudio: document.getElementById("editProdAiStudioUrl").value.trim(),
      github: document.getElementById("editProdGithubUrl").value.trim()
    };
    target.techStack = document.getElementById("editProdTechStack").value.split(",").map((s) => s.trim()).filter(Boolean);

    await persistStudioData(next, `Saved "${target.name}" live.`);
  });

  document.getElementById("editProdAddShotInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCmsProductId) return;
    const uploaded = await uploadImageToServer(file);
    if (!uploaded) return;
    const next = JSON.parse(JSON.stringify(studioData));
    const target = next.products.find((p) => p.id === selectedCmsProductId);
    if (!target) return;
    target.screenshots = Array.isArray(target.screenshots) ? target.screenshots : [];
    target.screenshots.push({ src: uploaded.src, title: uploaded.title, caption: `${target.name} screenshot` });
    await persistStudioData(next, "Screenshot uploaded.");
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

  // Brand & About Form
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
    await persistStudioData(next, "Saved Brand & About updates live.");
  });

  // Export / Import / GitHub
  document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(studioData, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studio-content.json";
    a.click();
    URL.revokeObjectURL(url);
    showCmsToast("Downloaded studio-content.json backup.");
  });

  document.getElementById("importJsonInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed.products)) throw new Error("Invalid backup file.");
      await persistStudioData(parsed, "Restored backup live.");
    } catch (err) {
      showCmsToast(`Restore failed: ${err.message}`, true);
    }
    e.target.value = "";
  });

  document.getElementById("pushGithubBtn")?.addEventListener("click", pushContentToGithub);
}

async function init() {
  wireEvents();
  await Promise.all([loadStudioData(), checkAuthStatus()]);
  applyAppearance(studioData?.appearance);
  activeRoute = parseRouteFromLocation();

  const qParams = new URLSearchParams(window.location.search);
  if (activeRoute.view === "studio") {
    const editProd = qParams.get("edit");
    if (editProd) selectedCmsProductId = editProd;
    const targetTab = qParams.get("tab");
    if (targetTab) switchCmsTab(targetTab);
  }

  renderAll();
  updateVisibleView();
}

init();
