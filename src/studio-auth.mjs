// Shared WebCrypto Authentication Module (Cloudflare Workers + Node 22+)
// PBKDF2-SHA256 Passcode Hashing, Signed Session Tokens, WebAuthn ES256 Passkeys,
// and Encrypted/Server-Side Gemini API Key Storage.

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const CHALLENGE_TTL_SECONDS = 300;        // 5 minutes

export const AUTH_KEYS = {
  AUTH: "cl_owner:auth",
  PASSKEYS: "cl_owner:passkeys",
  GEMINI_KEY: "cl_owner:gemini_key",
  SESSION_PREFIX: "cl_owner:session:",
  CHALLENGE_PREFIX: "cl_owner:challenge:",
  RATELIMIT_PREFIX: "cl_owner:rl:"
};

function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(b64url) {
  let b64 = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  return base64ToBytes(b64);
}

function randomBytes(len = 32) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return arr;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function concatBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

async function sha256Bytes(data) {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
}

async function derivePbkdf2(passcode, saltBytes, iterations = 100000) {
  const keyMat = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passcode),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
    keyMat,
    256
  );
  return new Uint8Array(bits);
}

// Convert ASN.1 DER ECDSA signature (WebAuthn ES256) to IEEE P1363 64-byte (r || s)
function derSigToP1363(der) {
  if (!der || der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) offset = 2 + (der[1] & 0x7f);
  if (offset + 2 >= der.length || der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  if (rLen === 0 || rStart + rLen + 2 >= der.length) return null;
  const rBytes = der.slice(rStart, rStart + rLen);
  const sTagIdx = rStart + rLen;
  if (der[sTagIdx] !== 0x02) return null;
  const sLen = der[sTagIdx + 1];
  const sStart = sTagIdx + 2;
  if (sLen === 0 || sStart + sLen > der.length) return null;
  const sBytes = der.slice(sStart, sStart + sLen);

  const normalize32 = (raw) => {
    let b = raw;
    while (b.length > 32 && b[0] === 0x00) b = b.slice(1);
    if (b.length > 32) return null;
    const out = new Uint8Array(32);
    out.set(b, 32 - b.length);
    return out;
  };
  const r32 = normalize32(rBytes);
  const s32 = normalize32(sBytes);
  if (!r32 || !s32) return null;
  return concatBytes(r32, s32);
}

export async function getAuthRecord(kv) {
  if (!kv) return null;
  const raw = await kv.get(AUTH_KEYS.AUTH);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function isCreatorConfigured(kv) {
  return Boolean(await getAuthRecord(kv));
}

export async function setCreatorPasscode(kv, email, passcode) {
  const cleanPass = String(passcode || "").trim();
  if (cleanPass.length < 8) {
    throw new Error("Please choose a passcode of at least 8 characters.");
  }
  const cleanEmail = String(email || "jdkeloth@gmail.com").trim().slice(0, 120) || "jdkeloth@gmail.com";
  const saltBytes = randomBytes(16);
  const iterations = 100000;
  const hashBytes = await derivePbkdf2(cleanPass, saltBytes, iterations);
  const record = {
    email: cleanEmail,
    salt: bytesToBase64(saltBytes),
    hash: bytesToBase64(hashBytes),
    iterations,
    updatedAt: new Date().toISOString()
  };
  await kv.put(AUTH_KEYS.AUTH, JSON.stringify(record));
  return record;
}

export async function verifyCreatorPasscode(kv, passcode) {
  const rec = await getAuthRecord(kv);
  if (!rec || !passcode || typeof passcode !== "string") return false;
  try {
    const saltBytes = base64ToBytes(rec.salt);
    const expected = base64ToBytes(rec.hash);
    const derived = await derivePbkdf2(passcode.trim(), saltBytes, rec.iterations || 100000);
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function createCreatorSession(kv, method = "passcode") {
  const token = bytesToBase64Url(randomBytes(32));
  await kv.put(
    `${AUTH_KEYS.SESSION_PREFIX}${token}`,
    JSON.stringify({ createdAt: Date.now(), method }),
    { expirationTtl: SESSION_TTL_SECONDS }
  );
  return token;
}

export async function getSessionRecord(kv, token) {
  if (!kv || !token || typeof token !== "string") return null;
  const clean = token.trim();
  if (clean.length < 24 || clean.length > 128) return null;
  const raw = await kv.get(`${AUTH_KEYS.SESSION_PREFIX}${clean}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function revokeCreatorSession(kv, token) {
  if (!kv || !token || typeof kv.delete !== "function") return;
  await kv.delete(`${AUTH_KEYS.SESSION_PREFIX}${token.trim()}`);
}

export function extractBearerToken(headers) {
  const auth = headers?.get ? (headers.get("Authorization") || "") : (headers?.authorization || headers?.Authorization || "");
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export async function verifyRequestAuth(kv, headers) {
  const token = extractBearerToken(headers);
  if (!token) return null;
  return getSessionRecord(kv, token);
}

export async function checkLoginRateLimit(kv, clientKey) {
  if (!kv) return { allowed: true };
  const key = `${AUTH_KEYS.RATELIMIT_PREFIX}${String(clientKey || "anon").slice(0, 64)}`;
  const raw = await kv.get(key);
  const count = raw ? Number(raw) : 0;
  if (count >= 8) {
    return { allowed: false, message: "Too many sign-in attempts. Please wait a few minutes and try again." };
  }
  return { allowed: true, key, count };
}

export async function recordFailedLogin(kv, rlInfo) {
  if (!kv || !rlInfo?.key) return;
  await kv.put(rlInfo.key, String((rlInfo.count || 0) + 1), { expirationTtl: 300 });
}

export async function clearFailedLogin(kv, rlInfo) {
  if (!kv || !rlInfo?.key || typeof kv.delete !== "function") return;
  await kv.delete(rlInfo.key);
}

/* ============================================================================
   WEBAUTHN PASSKEYS (Touch ID / Face ID / Apple iCloud Keychain / Google Passkey)
   ============================================================================ */
export async function loadPasskeys(kv) {
  if (!kv) return [];
  const raw = await kv.get(AUTH_KEYS.PASSKEYS);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function savePasskeys(kv, list) {
  await kv.put(AUTH_KEYS.PASSKEYS, JSON.stringify(list));
}

export function summarizePasskeys(list) {
  return (Array.isArray(list) ? list : []).map((pk) => ({
    id: pk.id,
    label: pk.label || "Synced Passkey",
    createdAt: pk.createdAt || null
  }));
}

export async function createPasskeyChallenge(kv, purpose, rpId, origin) {
  const challengeId = bytesToBase64Url(randomBytes(16));
  const challenge = bytesToBase64Url(randomBytes(32));
  await kv.put(
    `${AUTH_KEYS.CHALLENGE_PREFIX}${challengeId}`,
    JSON.stringify({ challenge, purpose, rpId, origin, createdAt: Date.now() }),
    { expirationTtl: CHALLENGE_TTL_SECONDS }
  );
  return { challengeId, challenge };
}

export async function consumePasskeyChallenge(kv, challengeId, expectedPurpose) {
  const key = `${AUTH_KEYS.CHALLENGE_PREFIX}${String(challengeId || "").trim()}`;
  const raw = await kv.get(key);
  if (!raw) return null;
  if (typeof kv.delete === "function") await kv.delete(key);
  try {
    const rec = JSON.parse(raw);
    if (rec.purpose !== expectedPurpose) return null;
    return rec;
  } catch {
    return null;
  }
}

export async function verifyPasskeyAssertion({
  challengeRecord,
  passkey,
  clientDataJSON,
  authenticatorData,
  signature
}) {
  const clientBytes = base64UrlToBytes(clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientBytes));
  if (clientData.type !== "webauthn.get") return false;
  if (clientData.challenge !== challengeRecord.challenge) return false;
  if (clientData.origin !== challengeRecord.origin) return false;

  const authDataBytes = base64UrlToBytes(authenticatorData);
  if (authDataBytes.length < 37) return false;
  const rpHash = authDataBytes.slice(0, 32);
  const expectedRpHash = await sha256Bytes(challengeRecord.rpId);
  if (!timingSafeEqual(rpHash, expectedRpHash)) return false;

  // User Present flag (bit 0) must be set
  if ((authDataBytes[32] & 0x01) === 0) return false;

  const clientHash = await sha256Bytes(clientBytes);
  const signedData = concatBytes(authDataBytes, clientHash);

  const derSig = base64UrlToBytes(signature);
  const p1363Sig = derSigToP1363(derSig);
  if (!p1363Sig) return false;

  const pubKeyBytes = base64UrlToBytes(passkey.publicKeySpki);
  const cryptoKey = await crypto.subtle.importKey(
    "spki",
    pubKeyBytes,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );

  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    p1363Sig,
    signedData
  );
}

/* ============================================================================
   SERVER-SIDE GEMINI API KEY STORAGE (NEVER EXPOSED BACK TO CLIENT)
   ============================================================================ */
export async function getStoredGeminiKey(kv) {
  if (!kv) return "";
  return String((await kv.get(AUTH_KEYS.GEMINI_KEY)) || "").trim();
}

export async function saveStoredGeminiKey(kv, apiKey) {
  const clean = String(apiKey || "").trim();
  if (!clean) {
    if (typeof kv.delete === "function") await kv.delete(AUTH_KEYS.GEMINI_KEY);
    return false;
  }
  await kv.put(AUTH_KEYS.GEMINI_KEY, clean);
  return true;
}
