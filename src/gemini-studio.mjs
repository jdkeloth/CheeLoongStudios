// Chee Loong Studios — Gemini Co-Author Engine & Studio Data Normalizer
// Uses Google GenAI Interactions API with current `gemini-helium` model
// (structured JSON output) + clean deterministic fallback when offline/no key.

export const GEMINI_STUDIO_MODEL = "gemini-helium";

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function cleanText(value, maxLen = 400) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLen);
}

export function safeUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (
    raw.startsWith("assets/") ||
    raw.startsWith("/assets/") ||
    raw.startsWith("/api/studio/media/") ||
    raw.startsWith("data:image/")
  ) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    return SAFE_PROTOCOLS.has(parsed.protocol) ? parsed.toString() : "";
  } catch {
    return "";
  }
}

export function slugifyId(name, fallback = "app") {
  const slug = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return slug || `${fallback}-${Date.now().toString(36)}`;
}

export function normalizeHexColor(value, fallback = "#143C32") {
  const raw = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

export function sanitizeProduct(raw, indexNum = 1) {
  const name = cleanText(raw?.name, 80) || `Studio App ${indexNum}`;
  const id = slugifyId(raw?.id || name, `app-${indexNum}`);
  const index = String(indexNum).padStart(2, "0");

  const highlights = (Array.isArray(raw?.highlights) ? raw.highlights : [])
    .map((h) => cleanText(h, 200))
    .filter(Boolean)
    .slice(0, 8);

  const platforms = (Array.isArray(raw?.platforms) ? raw.platforms : [])
    .map((p) => {
      if (!p || typeof p !== "object") return null;
      const pName = cleanText(p.name, 70);
      if (!pName) return null;
      return {
        id: slugifyId(p.id || pName, "platform"),
        name: pName,
        detail: cleanText(p.detail, 120),
        status: cleanText(p.status, 32) || "Live",
        url: safeUrl(p.url)
      };
    })
    .filter(Boolean)
    .slice(0, 8);

  const screenshots = (Array.isArray(raw?.screenshots) ? raw.screenshots : [])
    .map((s) => {
      if (!s || typeof s !== "object") return null;
      const src = safeUrl(s.src);
      if (!src) return null;
      return {
        src,
        title: cleanText(s.title, 100) || `${name} Preview`,
        caption: cleanText(s.caption, 220)
      };
    })
    .filter(Boolean)
    .slice(0, 10);

  const techStack = (Array.isArray(raw?.techStack) ? raw.techStack : [])
    .map((t) => cleanText(t, 48))
    .filter(Boolean)
    .slice(0, 10);

  const linksIn = raw?.links && typeof raw.links === "object" ? raw.links : {};
  const links = {
    live: safeUrl(linksIn.live),
    liveMirror: safeUrl(linksIn.liveMirror),
    aiStudio: safeUrl(linksIn.aiStudio),
    aiStudioLive: safeUrl(linksIn.aiStudioLive),
    github: safeUrl(linksIn.github),
    download: safeUrl(linksIn.download),
    wordpress: safeUrl(linksIn.wordpress)
  };
  for (const key of Object.keys(links)) {
    if (!links[key]) delete links[key];
  }

  return {
    id,
    index,
    name,
    subtitle: cleanText(raw?.subtitle, 120) || "Chee Loong App Studios Release",
    version: cleanText(raw?.version, 24) || "v1.0",
    category: cleanText(raw?.category, 48) || "Studio App",
    accentHex: normalizeHexColor(raw?.accentHex, "#143C32"),
    icon: safeUrl(raw?.icon) || "assets/brand/cl-app-studios-logo.svg",
    status: cleanText(raw?.status, 80) || "Live on WebApp",
    tagline: cleanText(raw?.tagline, 180) || `${name} by Chee Loong App Studios.`,
    summary: cleanText(raw?.summary, 420) || cleanText(raw?.description, 420),
    description: cleanText(raw?.description, 1200) || cleanText(raw?.summary, 1200),
    highlights: highlights.length ? highlights : ["Crafted under Chee Loong App Studios with calm, privacy-first design."],
    platforms: platforms.length
      ? platforms
      : [{ id: "web", name: "WebApp", detail: "Browser experience", status: "Live", url: links.live || "" }],
    screenshots,
    links,
    techStack
  };
}

export const DEFAULT_APPEARANCE = {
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

export function sanitizeAppearance(raw, fallback = DEFAULT_APPEARANCE) {
  const base = { ...DEFAULT_APPEARANCE, ...(fallback || {}) };
  const input = raw && typeof raw === "object" ? raw : {};
  const pick = (val, allowed, def) => (allowed.includes(val) ? val : def);

  return {
    preset: cleanText(input.preset || base.preset, 40) || "cl-classic",
    defaultTheme: pick(input.defaultTheme, ["alabaster", "obsidian"], base.defaultTheme),
    pineColor: normalizeHexColor(input.pineColor, base.pineColor),
    goldColor: normalizeHexColor(input.goldColor, base.goldColor),
    bgColor: normalizeHexColor(input.bgColor, base.bgColor),
    sparkColor: normalizeHexColor(input.sparkColor, base.sparkColor),
    fontStyle: pick(input.fontStyle, ["editorial", "modern", "architectural"], base.fontStyle),
    heroLayout: pick(input.heroLayout, ["split", "centered", "reverse"], base.heroLayout),
    cornerStyle: pick(input.cornerStyle, ["soft", "sharp", "gallery"], base.cornerStyle),
    showIndexBand: typeof input.showIndexBand === "boolean" ? input.showIndexBand : base.showIndexBand,
    showPillars: typeof input.showPillars === "boolean" ? input.showPillars : base.showPillars,
    showCreatorTeaser: typeof input.showCreatorTeaser === "boolean" ? input.showCreatorTeaser : base.showCreatorTeaser,
    allowVisitorThemeToggle: typeof input.allowVisitorThemeToggle === "boolean" ? input.allowVisitorThemeToggle : base.allowVisitorThemeToggle
  };
}

export function normalizeStudioContent(raw, fallbackContent) {
  const base = fallbackContent && typeof fallbackContent === "object" ? fallbackContent : {};
  const input = raw && typeof raw === "object" ? raw : {};

  const studioIn = { ...(base.studio || {}), ...(input.studio || {}) };
  const creatorIn = { ...(base.creator || {}), ...(input.creator || {}) };
  const appearance = sanitizeAppearance(input.appearance, base.appearance || DEFAULT_APPEARANCE);
  const rawProducts = Array.isArray(input.products) && input.products.length
    ? input.products
    : Array.isArray(base.products)
      ? base.products
      : [];

  const products = rawProducts.map((p, idx) => sanitizeProduct(p, idx + 1));

  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    appearance,
    studio: {
      ...studioIn,
      name: cleanText(studioIn.name, 80) || "Chee Loong Studios",
      fullName: cleanText(studioIn.fullName, 100) || "Chee Loong App Studios",
      shortMark: cleanText(studioIn.shortMark, 6) || "CL",
      tagline: cleanText(studioIn.tagline, 180),
      heroKicker: cleanText(studioIn.heroKicker, 120),
      heroHeadline: cleanText(studioIn.heroHeadline, 180),
      heroSubheadline: cleanText(studioIn.heroSubheadline, 520),
      githubUrl: safeUrl(studioIn.githubUrl) || "https://github.com/jdkeloth",
      portfolioUrl: safeUrl(studioIn.portfolioUrl) || "https://justyn-portfolio.clappstudio.workers.dev",
      contactEmail: cleanText(studioIn.contactEmail, 120) || "jdkeloth@gmail.com"
    },
    products,
    creator: {
      ...creatorIn,
      displayName: cleanText(creatorIn.displayName, 100) || "Keloth Chee Loong Justyn Dylan",
      studioAlias: cleanText(creatorIn.studioAlias, 60) || "Chee Loong (Justyn)",
      title: cleanText(creatorIn.title, 120),
      roleSubtitle: cleanText(creatorIn.roleSubtitle, 180),
      bio: cleanText(creatorIn.bio, 1200),
      philosophy: cleanText(creatorIn.philosophy, 600),
      socials: {
        github: safeUrl(creatorIn?.socials?.github) || "https://github.com/jdkeloth",
        linkedin: safeUrl(creatorIn?.socials?.linkedin),
        portfolio: safeUrl(creatorIn?.socials?.portfolio),
        wordpress: safeUrl(creatorIn?.socials?.wordpress),
        email: cleanText(creatorIn?.socials?.email, 120) || "jdkeloth@gmail.com"
      }
    }
  };
}

const DRAFT_PRODUCT_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Clean product name" },
    subtitle: { type: "string", description: "Concise 3-7 word subtitle describing what the platform is" },
    version: { type: "string", description: "Version tag such as v1.0" },
    category: { type: "string", description: "Short category such as Personal Finance, Productivity, Community, Wellness, or Developer Tool" },
    accentHex: { type: "string", description: "Hex color matching the app personality, e.g. #143C32" },
    status: { type: "string", description: "Short availability status line, e.g. Live on WebApp · Apple & Android Coming Soon" },
    tagline: { type: "string", description: "Memorable 1-sentence editorial tagline" },
    summary: { type: "string", description: "Clear 2-sentence plain-English overview of what the platform does" },
    description: { type: "string", description: "Rich 1-paragraph studio showcase description explaining purpose, user benefit, and craft" },
    highlights: {
      type: "array",
      items: { type: "string" },
      description: "4 to 6 crisp feature highlights"
    },
    platforms: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "One of: web, apple, android, harmonyos, aistudio, offline, github, wordpress" },
          name: { type: "string" },
          detail: { type: "string" },
          status: { type: "string", description: "Live, Coming Soon, Connecting, Available, or Open Source" },
          url: { type: "string" }
        },
        required: ["id", "name", "detail", "status"]
      }
    },
    screenshotCaptions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          caption: { type: "string" }
        },
        required: ["title", "caption"]
      },
      description: "If screenshots were attached, matching short title & caption for each screenshot in order"
    },
    techStack: {
      type: "array",
      items: { type: "string" },
      description: "3 to 6 technology pills"
    }
  },
  required: ["name", "subtitle", "category", "status", "tagline", "summary", "description", "highlights", "platforms", "techStack"]
};

const SITE_EDIT_SCHEMA = {
  type: "object",
  properties: {
    changeSummary: { type: "string", description: "Concise 1-2 sentence summary of what was updated" },
    appearanceUpdates: {
      type: "object",
      properties: {
        defaultTheme: { type: "string", description: "alabaster or obsidian" },
        pineColor: { type: "string" },
        goldColor: { type: "string" },
        bgColor: { type: "string" },
        fontStyle: { type: "string", description: "editorial, modern, or architectural" },
        heroLayout: { type: "string", description: "split, centered, or reverse" },
        cornerStyle: { type: "string", description: "soft, sharp, or gallery" }
      }
    },
    studioUpdates: {
      type: "object",
      properties: {
        heroHeadline: { type: "string" },
        heroSubheadline: { type: "string" },
        tagline: { type: "string" }
      }
    },
    creatorUpdates: {
      type: "object",
      properties: {
        roleSubtitle: { type: "string" },
        bio: { type: "string" },
        philosophy: { type: "string" },
        addCertification: {
          type: "object",
          properties: {
            title: { type: "string" },
            issuer: { type: "string" },
            date: { type: "string" },
            url: { type: "string" }
          }
        }
      }
    },
    productUpdates: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "Exact existing product id to update" },
          version: { type: "string" },
          status: { type: "string" },
          tagline: { type: "string" },
          summary: { type: "string" },
          description: { type: "string" },
          addHighlights: { type: "array", items: { type: "string" } },
          addTechStack: { type: "array", items: { type: "string" } },
          updatePlatformStatus: {
            type: "object",
            properties: {
              platformId: { type: "string" },
              status: { type: "string" }
            }
          }
        },
        required: ["id"]
      }
    }
  },
  required: ["changeSummary"]
};

function parseJsonLoose(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch { /* noop */ }
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { /* noop */ }
    }
    return null;
  }
}

async function callGeminiInteractions({ apiKey, input, systemInstruction, schema, sdkClient }) {
  // Prefer official @google/genai SDK client when available in Node runtime
  if (sdkClient) {
    const interaction = await sdkClient.interactions.create({
      model: GEMINI_STUDIO_MODEL,
      system_instruction: systemInstruction,
      input,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema
      }
    });
    const parsed = parseJsonLoose(interaction?.output_text);
    if (!parsed) throw new Error("Gemini returned non-JSON structured output.");
    return parsed;
  }

  // Fallback for Edge/Cloudflare Workers using official v1 Interactions REST API
  const res = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      model: GEMINI_STUDIO_MODEL,
      system_instruction: systemInstruction,
      input,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema
      }
    })
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error?.message || `Gemini API HTTP ${res.status}`);
  }

  let outputText = payload?.output_text || "";
  if (!outputText && Array.isArray(payload?.steps)) {
    for (const step of payload.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === "text" && item.text) outputText += item.text;
        }
      }
    }
  }
  const parsed = parseJsonLoose(outputText);
  if (!parsed) throw new Error("Gemini REST response did not contain valid JSON.");
  return parsed;
}

export function draftProductLocally({ rawNotes = "", liveUrl = "", githubUrl = "", screenshots = [], existingCount = 3 }) {
  const text = cleanText(rawNotes, 3000);
  const urlMatches = text.match(/https?:\/\/[^\s),]+/gi) || [];
  const detectedLive = safeUrl(liveUrl) || urlMatches.find((u) => !/github\.com/i.test(u)) || "";
  const detectedGh = safeUrl(githubUrl) || urlMatches.find((u) => /github\.com/i.test(u)) || "";
  const detectedAiStudio = urlMatches.find((u) => /aistudio\.google\.com|\.ai\.studio/i.test(u)) || "";

  // Extract likely app name
  let guessedName = "";
  const builtMatch = text.match(/(?:built|created|made|launching|app(?:\s+called|\s+named)?)\s+([A-Z][A-Za-z0-9!+\- ]{1,32}?)(?:\s*[—\-–:,.]|$)/i);
  if (builtMatch) guessedName = builtMatch[1].trim();
  if (!guessedName && detectedGh) {
    const ghPart = detectedGh.replace(/\/+$/, "").split("/").pop();
    if (ghPart) guessedName = ghPart.replace(/[-_]+/g, " ");
  }
  if (!guessedName) {
    const firstLine = text.split("\n")[0].split(/[—\-–:.]/)[0].trim();
    guessedName = firstLine.slice(0, 36) || `Studio App ${existingCount + 1}`;
  }

  const lower = text.toLowerCase();
  const platforms = [];
  if (detectedLive || /web|pwa|browser|cloudflare/i.test(lower)) {
    platforms.push({ id: "web", name: "WebApp", detail: "Instant browser app", status: "Live", url: detectedLive });
  }
  if (detectedAiStudio) {
    platforms.push({ id: "aistudio", name: "Google AI Studio", detail: "Interactive AI Studio preview", status: "Live", url: detectedAiStudio });
  }
  if (/apple|ios|iphone|ipad|macos|watchos|swift/i.test(lower)) {
    platforms.push({ id: "apple", name: "Apple (iOS / iPadOS / macOS)", detail: "Native Apple ecosystem build", status: /live on apple|app store live/i.test(lower) ? "Live" : "Coming Soon", url: detectedLive });
  }
  if (/android|google play|kotlin/i.test(lower)) {
    platforms.push({ id: "android", name: "Android (Google Play)", detail: "Native Android experience", status: /live on android/i.test(lower) ? "Live" : "Coming Soon", url: detectedLive });
  }
  if (/harmony|huawei|appgallery/i.test(lower)) {
    platforms.push({ id: "harmonyos", name: "Huawei HarmonyOS NEXT", detail: "Native ArkUI build", status: "Coming Soon", url: detectedLive });
  }
  if (detectedGh) {
    platforms.push({ id: "github", name: "GitHub Repository", detail: "Source code & documentation", status: "Open Source", url: detectedGh });
  }
  if (!platforms.length) {
    platforms.push({ id: "web", name: "WebApp", detail: "Browser experience", status: "Live", url: detectedLive });
  }

  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[\-•*]\s*/, "").trim())
    .filter((s) => s.length > 10);

  const highlights = sentences.slice(0, 5).map((s) => s.slice(0, 150));
  if (highlights.length < 2) {
    highlights.push("Designed under Chee Loong App Studios with calm, accessible editorial craft.");
    highlights.push("Privacy-first workflow built for effortless everyday use.");
  }

  let category = "Studio App";
  if (/tax|finance|miles|money|budget|bank|equity|krisflyer/i.test(lower)) category = "Personal Finance";
  else if (/speak|club|toastmasters|community|event|vote/i.test(lower)) category = "Community & Productivity";
  else if (/journal|blog|habit|calm|wellness|reflect/i.test(lower)) category = "Editorial & Wellness";
  else if (/transit|mrt|bus|transport|map/i.test(lower)) category = "Civic & Transit";

  const techStack = [];
  if (/cloudflare/i.test(lower)) techStack.push("Cloudflare Workers");
  if (/gemini/i.test(lower)) techStack.push("Google Gemini AI");
  if (/supabase/i.test(lower)) techStack.push("Supabase");
  if (/swift|apple|ios/i.test(lower)) techStack.push("SwiftUI");
  if (/kotlin|android/i.test(lower)) techStack.push("Kotlin");
  if (/pwa|offline/i.test(lower)) techStack.push("Offline PWA");
  if (!techStack.length) techStack.push("HTML5 & Modern JS", "Cloudflare Edge", "CL App Studios UI");

  const mappedShots = (Array.isArray(screenshots) ? screenshots : []).map((shot, idx) => ({
    src: shot.src || shot.dataUrl || "",
    title: shot.title || `${guessedName} — Screen ${idx + 1}`,
    caption: shot.caption || `Preview screenshot for ${guessedName}.`
  })).filter((s) => s.src);

  return sanitizeProduct({
    name: guessedName,
    subtitle: `${category} Platform by CL App Studios`,
    version: "v1.0",
    category,
    accentHex: "#143C32",
    status: platforms.map((p) => p.name.split(" ")[0]).slice(0, 3).join(" · "),
    tagline: sentences[0] ? sentences[0].slice(0, 150) : `${guessedName} — crafted by Chee Loong App Studios.`,
    summary: sentences.slice(0, 2).join(" ").slice(0, 360) || text.slice(0, 360),
    description: text || `${guessedName} is an independent product built under Chee Loong App Studios.`,
    highlights,
    platforms,
    screenshots: mappedShots,
    links: {
      live: detectedLive,
      aiStudio: detectedAiStudio,
      github: detectedGh
    },
    techStack
  }, existingCount + 1);
}

export async function draftNewProductWithGemini({
  rawNotes,
  liveUrl = "",
  githubUrl = "",
  screenshots = [],
  existingCount = 3,
  apiKey = "",
  sdkClient = null
}) {
  const cleanNotes = cleanText(rawNotes, 4000);
  if (!cleanNotes && !liveUrl && !githubUrl) {
    throw new Error("Please provide some app notes, a README snippet, or a URL for Gemini to work from.");
  }

  const effectiveKey = String(apiKey || "").trim();
  if (!effectiveKey && !sdkClient) {
    const product = draftProductLocally({ rawNotes: cleanNotes, liveUrl, githubUrl, screenshots, existingCount });
    return {
      ok: true,
      usedGemini: false,
      product
    };
  }

  const systemInstruction = [
    "You are the Editorial Product Copywriter for Chee Loong App Studios (CL App Studios), founded by Keloth Chee Loong Justyn Dylan.",
    "Turn the creator's rough notes, URLs, and optional screenshots into a polished, accurate, honest showcase entry matching our calm Squarespace editorial voice.",
    "Never invent fake awards, fake user counts, or fake URLs. Only include URLs explicitly provided by the creator."
  ].join(" ");

  const promptText = [
    "Draft a structured Chee Loong Studios product showcase entry from the creator's input below.",
    `Creator rough notes:\n${cleanNotes || "(none)"}`,
    liveUrl ? `Provided Live / AI Studio URL: ${liveUrl}` : "",
    githubUrl ? `Provided GitHub URL: ${githubUrl}` : "",
    screenshots.length ? `The creator attached ${screenshots.length} screenshot(s). Write crisp matching screenshotCaptions in the same order.` : ""
  ].filter(Boolean).join("\n\n");

  const inputParts = [{ type: "text", text: promptText }];
  for (const shot of screenshots.slice(0, 3)) {
    const dataUrl = String(shot?.dataUrl || "");
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      inputParts.push({
        type: "image",
        mime_type: match[1],
        data: match[2]
      });
    }
  }

  try {
    const aiData = await callGeminiInteractions({
      apiKey: effectiveKey,
      sdkClient,
      systemInstruction,
      input: inputParts.length === 1 ? promptText : inputParts,
      schema: DRAFT_PRODUCT_SCHEMA
    });

    const mappedShots = (Array.isArray(screenshots) ? screenshots : []).map((shot, idx) => ({
      src: shot.src || shot.dataUrl || "",
      title: aiData?.screenshotCaptions?.[idx]?.title || shot.title || `${aiData.name || "App"} Preview ${idx + 1}`,
      caption: aiData?.screenshotCaptions?.[idx]?.caption || shot.caption || ""
    })).filter((s) => s.src);

    const product = sanitizeProduct({
      ...aiData,
      screenshots: mappedShots,
      links: {
        live: safeUrl(liveUrl) || (aiData.platforms || []).find((p) => p.id === "web")?.url || "",
        aiStudio: /aistudio\.google\.com/i.test(liveUrl) ? safeUrl(liveUrl) : "",
        github: safeUrl(githubUrl)
      }
    }, existingCount + 1);

    return {
      ok: true,
      usedGemini: true,
      product
    };
  } catch {
    const product = draftProductLocally({ rawNotes: cleanNotes, liveUrl, githubUrl, screenshots, existingCount });
    return {
      ok: true,
      usedGemini: false,
      product
    };
  }
}

export function applyPatchToStudioContent(currentData, patch) {
  const next = JSON.parse(JSON.stringify(currentData));

  if (patch?.appearanceUpdates && typeof patch.appearanceUpdates === "object") {
    next.appearance = sanitizeAppearance({ ...(next.appearance || {}), ...patch.appearanceUpdates }, next.appearance);
  }

  if (patch?.studioUpdates && typeof patch.studioUpdates === "object") {
    const s = patch.studioUpdates;
    if (s.heroHeadline) next.studio.heroHeadline = cleanText(s.heroHeadline, 180);
    if (s.heroSubheadline) next.studio.heroSubheadline = cleanText(s.heroSubheadline, 520);
    if (s.tagline) next.studio.tagline = cleanText(s.tagline, 180);
  }

  if (patch?.creatorUpdates && typeof patch.creatorUpdates === "object") {
    const c = patch.creatorUpdates;
    if (c.roleSubtitle) next.creator.roleSubtitle = cleanText(c.roleSubtitle, 180);
    if (c.bio) next.creator.bio = cleanText(c.bio, 1200);
    if (c.philosophy) next.creator.philosophy = cleanText(c.philosophy, 600);
    if (c.addCertification?.title) {
      next.creator.certifications = Array.isArray(next.creator.certifications) ? next.creator.certifications : [];
      next.creator.certifications.unshift({
        title: cleanText(c.addCertification.title, 140),
        issuer: cleanText(c.addCertification.issuer, 100) || "Verified Credential",
        date: cleanText(c.addCertification.date, 32) || "2026",
        url: safeUrl(c.addCertification.url)
      });
    }
  }

  if (Array.isArray(patch?.productUpdates)) {
    for (const upd of patch.productUpdates) {
      const target = (next.products || []).find((p) => p.id === upd.id);
      if (!target) continue;
      if (upd.version) target.version = cleanText(upd.version, 24);
      if (upd.status) target.status = cleanText(upd.status, 80);
      if (upd.tagline) target.tagline = cleanText(upd.tagline, 180);
      if (upd.summary) target.summary = cleanText(upd.summary, 420);
      if (upd.description) target.description = cleanText(upd.description, 1200);
      if (Array.isArray(upd.addHighlights)) {
        for (const h of upd.addHighlights) {
          const ch = cleanText(h, 200);
          if (ch && !target.highlights.includes(ch)) target.highlights.push(ch);
        }
      }
      if (Array.isArray(upd.addTechStack)) {
        for (const t of upd.addTechStack) {
          const ct = cleanText(t, 48);
          if (ct && !target.techStack.includes(ct)) target.techStack.push(ct);
        }
      }
      if (upd.updatePlatformStatus?.platformId && upd.updatePlatformStatus?.status) {
        const plat = (target.platforms || []).find((pl) => pl.id === upd.updatePlatformStatus.platformId);
        if (plat) plat.status = cleanText(upd.updatePlatformStatus.status, 32);
      }
    }
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

export async function planSiteEditWithGemini({ instruction, currentData, apiKey = "", sdkClient = null }) {
  const cleanInstr = cleanText(instruction, 2000);
  if (!cleanInstr) throw new Error("Please describe the update you would like Gemini to prepare.");

  const effectiveKey = String(apiKey || "").trim();
  if (!effectiveKey && !sdkClient) {
    const lower = cleanInstr.toLowerCase();
    const matchedProd = (currentData.products || []).find((p) => lower.includes(p.id) || lower.includes(p.name.toLowerCase().replace(/!/g, "")));
    const patch = { changeSummary: "Prepared a draft update from your instruction." };

    if (/dark|obsidian|midnight/.test(lower) || /centered hero|center hero/.test(lower) || /modern sans|sharp corner/.test(lower)) {
      const appUpd = {};
      if (/dark|obsidian|midnight/.test(lower)) appUpd.defaultTheme = "obsidian";
      if (/light|alabaster/.test(lower)) appUpd.defaultTheme = "alabaster";
      if (/centered hero|center hero/.test(lower)) appUpd.heroLayout = "centered";
      if (/modern sans/.test(lower)) appUpd.fontStyle = "modern";
      if (/sharp/.test(lower)) appUpd.cornerStyle = "sharp";
      patch.appearanceUpdates = appUpd;
      patch.changeSummary = "Prepared visual appearance changes matching your request.";
    } else if (matchedProd) {
      const verMatch = cleanInstr.match(/v\d+\.\d+(?:\.\d+)?/i);
      const upd = { id: matchedProd.id };
      if (verMatch) upd.version = verMatch[0];
      upd.addHighlights = [cleanInstr.slice(0, 180)];
      patch.productUpdates = [upd];
      patch.changeSummary = `Prepared update for ${matchedProd.name}${verMatch ? ` (${verMatch[0]})` : ""}.`;
    } else {
      patch.creatorUpdates = {
        bio: `${currentData.creator.bio} ${cleanInstr}`.slice(0, 1180)
      };
      patch.changeSummary = "Prepared an update for your Creator About bio.";
    }
    return {
      ok: true,
      usedGemini: false,
      patch,
      updatedContent: applyPatchToStudioContent(currentData, patch)
    };
  }

  const compactSnapshot = {
    studio: {
      heroHeadline: currentData.studio.heroHeadline,
      heroSubheadline: currentData.studio.heroSubheadline,
      tagline: currentData.studio.tagline
    },
    creator: {
      roleSubtitle: currentData.creator.roleSubtitle,
      bio: currentData.creator.bio,
      philosophy: currentData.creator.philosophy
    },
    products: (currentData.products || []).map((p) => ({
      id: p.id,
      name: p.name,
      version: p.version,
      status: p.status,
      platforms: (p.platforms || []).map((pl) => ({ id: pl.id, name: pl.name, status: pl.status }))
    }))
  };

  const systemInstruction = [
    "You are the Studio CMS Editor for Chee Loong App Studios.",
    "Translate the creator's plain-English request into a minimal, strictly non-destructive JSON patch.",
    "Only modify fields requested by the creator. Preserve all existing products and authentic facts."
  ].join(" ");

  const prompt = `Current site snapshot:\n${JSON.stringify(compactSnapshot, null, 2)}\n\nCreator request:\n${cleanInstr}`;

  try {
    const patch = await callGeminiInteractions({
      apiKey: effectiveKey,
      sdkClient,
      systemInstruction,
      input: prompt,
      schema: SITE_EDIT_SCHEMA
    });
    return {
      ok: true,
      usedGemini: true,
      patch,
      updatedContent: applyPatchToStudioContent(currentData, patch)
    };
  } catch (err) {
    throw new Error(`Gemini update failed: ${cleanText(err?.message, 160)}`);
  }
}
