import { ALLOWED_HOSTS } from "./site.js";

const enc = new TextEncoder();

export const SESSION_MS = 14 * 24 * 60 * 60 * 1000;
export const COOKIE = "pk_session";

/* ---------------------------------------------------------------- respons */

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

export const fail = (status, message, extra = {}) => json({ error: message, ...extra }, status);

/* ---------------------------------------------------------------- URL */

/** Mengembalikan URL https dana.id yang bersih, atau null. */
export function normalizeDanaUrl(input) {
  let raw = String(input ?? "").trim().replace(/^[("'<\[]+|[)"'>\].,;:!?]+$/g, "");
  if (!raw || raw.length > 500 || /\s/.test(raw)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol === "http:") u.protocol = "https:";
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.some((h) => host === h || host.endsWith("." + h))) return null;
  u.hash = "";
  return u.href;
}

/** Ambil semua link dana.id dari teks bebas (mis. teks bagikan dari aplikasi). */
export function extractDanaUrls(text) {
  const out = [];
  const seen = new Set();
  for (const token of String(text ?? "").split(/\s+/)) {
    if (!token.toLowerCase().includes("dana.id")) continue;
    const url = normalizeDanaUrl(token);
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

export const clip = (v, max) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/* ---------------------------------------------------------------- sesi & password */

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** null bila konfigurasi benar, selain itu pesan masalahnya. */
export function configProblem(env) {
  if (!env.DB) return "Database D1 belum dihubungkan. Tambahkan binding D1 dengan nama variabel DB.";
  if (!env.ADMIN_PASSWORD) return "ADMIN_PASSWORD belum diatur di Cloudflare.";
  if (String(env.ADMIN_PASSWORD).length < 8) return "ADMIN_PASSWORD minimal 8 karakter.";
  return null;
}

const sessionKey = (env) => `${env.SESSION_SECRET || ""}|${env.ADMIN_PASSWORD}`;

export async function checkPassword(env, input) {
  const a = await hmac("pw-check", String(input ?? ""));
  const b = await hmac("pw-check", String(env.ADMIN_PASSWORD));
  return safeEqual(a, b);
}

export async function makeSession(env) {
  const payload = String(Date.now() + SESSION_MS);
  const sig = b64url(await hmac(sessionKey(env), "session." + payload));
  return `${payload}.${sig}`;
}

export async function verifySession(env, token) {
  if (!token || !env.ADMIN_PASSWORD) return false;
  const [payload, sig] = String(token).split(".");
  if (!payload || !sig || !/^\d+$/.test(payload)) return false;
  if (Number(payload) < Date.now()) return false;
  const good = b64url(await hmac(sessionKey(env), "session." + payload));
  return safeEqual(enc.encode(sig), enc.encode(good));
}

export function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export function sessionCookie(request, value, maxAgeSec) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure}`;
}
