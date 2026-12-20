import { LIFETIME_MS } from "../_lib/site.js";
import {
  json, fail, clip, extractDanaUrls, configProblem, checkPassword,
  makeSession, verifySession, readCookie, sessionCookie, COOKIE, SESSION_MS,
} from "../_lib/util.js";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 5;
const MAX_BATCH = 40;
const HISTORY_PAGE = 30;

/* ---------------------------------------------------------------- bentuk data */

const statusOf = (r, now) => (r.ended_at != null ? "ended" : r.expires_at <= now ? "expired" : "active");

const full = (r, now) => ({
  id: r.id,
  title: r.title,
  note: r.note,
  url: r.url,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
  endedAt: r.ended_at,
  status: statusOf(r, now),
});

/* ---------------------------------------------------------------- publik */

async function listActive(env) {
  const now = Date.now();
  const { results } = await env.DB
    .prepare("SELECT * FROM links WHERE ended_at IS NULL AND expires_at > ? ORDER BY created_at DESC, id DESC LIMIT 200")
    .bind(now)
    .all();
  return json({
    now,
    links: results.map((r) => ({ id: r.id, title: r.title, note: r.note, url: r.url, createdAt: r.created_at, expiresAt: r.expires_at })),
  }, 200, { "cache-control": "public, max-age=5" });
}

async function listHistory(env, url) {
  const now = Date.now();
  const before = Number(url.searchParams.get("before"));
  const beforeId = url.searchParams.get("beforeId") || "";
  const hasCursor = Number.isFinite(before) && url.searchParams.has("before");
  const endAt = "COALESCE(ended_at, expires_at)";
  const where = `(ended_at IS NOT NULL OR expires_at <= ?)`;
  const sql = hasCursor
    ? `SELECT *, ${endAt} AS end_at FROM links WHERE ${where} AND (${endAt} < ? OR (${endAt} = ? AND id < ?)) ORDER BY end_at DESC, id DESC LIMIT ?`
    : `SELECT *, ${endAt} AS end_at FROM links WHERE ${where} ORDER BY end_at DESC, id DESC LIMIT ?`;
  const binds = hasCursor ? [now, before, before, beforeId, HISTORY_PAGE + 1] : [now, HISTORY_PAGE + 1];
  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  const more = results.length > HISTORY_PAGE;
  const rows = results.slice(0, HISTORY_PAGE);
  const last = rows[rows.length - 1];
  return json({
    now,
    links: rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      endAt: r.end_at,
      reason: r.ended_at != null ? "ended" : "expired",
    })),
    next: more && last ? { before: last.end_at, beforeId: last.id } : null,
  }, 200, { "cache-control": "public, max-age=15" });
}

/* ---------------------------------------------------------------- login */

async function login(request, env) {
  const problem = configProblem(env);
  if (problem) return fail(503, problem);

  const ip = request.headers.get("cf-connecting-ip") || "local";
  const now = Date.now();
  await env.DB.prepare("DELETE FROM login_attempts WHERE ts < ?").bind(now - LOGIN_WINDOW_MS).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n, MIN(ts) AS first FROM login_attempts WHERE ip = ?").bind(ip).first();
  if (row && row.n >= LOGIN_MAX_FAILS) {
    const wait = Math.max(1, Math.ceil((row.first + LOGIN_WINDOW_MS - now) / 60000));
    return fail(429, `Terlalu banyak percobaan. Coba lagi dalam ${wait} menit.`);
  }

  let body;
  try { body = await request.json(); } catch { return fail(400, "Permintaan tidak valid."); }

  if (!(await checkPassword(env, body && body.password))) {
    await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(ip, now).run();
    return fail(401, "Password salah.");
  }
  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
  const token = await makeSession(env);
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, token, Math.floor(SESSION_MS / 1000)) });
}

/* ---------------------------------------------------------------- admin */

async function adminList(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare("SELECT * FROM links ORDER BY created_at DESC, id DESC LIMIT 400").all();
  return json({ now, links: results.map((r) => full(r, now)) });
}

async function adminAdd(request, env) {
  let body;
  try { body = await request.json(); } catch { return fail(400, "Permintaan tidak valid."); }
  const urls = extractDanaUrls(body && body.text).slice(0, MAX_BATCH);
  if (!urls.length) return fail(400, "Tidak ada link dana.id yang valid di teks itu. Tempel link yang diawali https://link.dana.id/…");

  const title = clip(body.title, 80) || "DANA Kaget";
  const note = clip(body.note, 240);
  const now = Date.now();
  const added = [];
  const skipped = [];

  for (let i = 0; i < urls.length; i++) {
    const createdAt = now - i; // baris pertama tampil paling atas
    const id = crypto.randomUUID();
    const res = await env.DB
      .prepare("INSERT OR IGNORE INTO links (id, url, title, note, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, urls[i], title, note, createdAt, createdAt + LIFETIME_MS)
      .run();
    if (res.meta && res.meta.changes > 0) added.push(id);
    else skipped.push(urls[i]);
  }
  return json({ added: added.length, skipped: skipped.length, expiresAt: now + LIFETIME_MS }, 201);
}

async function adminUpdate(request, env, id) {
  let body;
  try { body = await request.json(); } catch { return fail(400, "Permintaan tidak valid."); }
  const row = await env.DB.prepare("SELECT * FROM links WHERE id = ?").bind(id).first();
  if (!row) return fail(404, "Link tidak ditemukan.");
  const now = Date.now();

  if (body.action === "end") {
    if (statusOf(row, now) !== "active") return fail(409, "Link ini sudah tidak aktif.");
    await env.DB.prepare("UPDATE links SET ended_at = ? WHERE id = ?").bind(now, id).run();
  } else if (body.action === "reopen") {
    if (row.ended_at == null) return fail(409, "Link ini tidak diakhiri manual.");
    if (row.expires_at <= now) return fail(409, "Masa tayang link ini sudah lewat, tidak bisa dibuka lagi.");
    await env.DB.prepare("UPDATE links SET ended_at = NULL WHERE id = ?").bind(id).run();
  } else if (body.action !== undefined) {
    return fail(400, "Aksi tidak dikenal.");
  }

  if (body.title !== undefined || body.note !== undefined) {
    const title = body.title !== undefined ? clip(body.title, 80) || "DANA Kaget" : row.title;
    const note = body.note !== undefined ? clip(body.note, 240) : row.note;
    await env.DB.prepare("UPDATE links SET title = ?, note = ? WHERE id = ?").bind(title, note, id).run();
  }
  const fresh = await env.DB.prepare("SELECT * FROM links WHERE id = ?").bind(id).first();
  return json({ link: full(fresh, Date.now()) });
}

async function adminDelete(env, id) {
  const res = await env.DB.prepare("DELETE FROM links WHERE id = ?").bind(id).run();
  if (!res.meta || res.meta.changes === 0) return fail(404, "Link tidak ditemukan.");
  return json({ ok: true });
}

/* ---------------------------------------------------------------- router */

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url);
  const path = "/" + [].concat(params.path || []).join("/");
  const method = request.method;

  try {
    const problem = configProblem(env);

    // Publik
    if (method === "GET" && (path === "/links" || path === "/history")) {
      if (!env.DB) return fail(503, "Database belum terhubung.");
      return path === "/links" ? await listActive(env) : await listHistory(env, url);
    }

    if (!path.startsWith("/admin/")) return fail(404, "Tidak ditemukan.");

    // Perlindungan CSRF untuk semua perubahan: asal harus sama + header kustom.
    if (method !== "GET" && method !== "HEAD") {
      const origin = request.headers.get("origin");
      if (origin && new URL(origin).host !== url.host) return fail(403, "Asal permintaan tidak diizinkan.");
      if (request.headers.get("x-requested-with") !== "pojok") return fail(403, "Permintaan ditolak.");
    }

    if (path === "/admin/login" && method === "POST") return await login(request, env);

    if (path === "/admin/logout" && method === "POST") {
      return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
    }

    if (problem) return fail(503, problem);
    if (!(await verifySession(env, readCookie(request, COOKIE)))) return fail(401, "Belum masuk.");

    if (path === "/admin/me" && method === "GET") return json({ ok: true });
    if (path === "/admin/links" && method === "GET") return await adminList(env);
    if (path === "/admin/links" && method === "POST") return await adminAdd(request, env);

    const m = path.match(/^\/admin\/links\/([0-9a-f-]{36})$/i);
    if (m && method === "PATCH") return await adminUpdate(request, env, m[1]);
    if (m && method === "DELETE") return await adminDelete(env, m[1]);

    return fail(404, "Tidak ditemukan.");
  } catch (e) {
    console.error("api error", e && e.stack ? e.stack : e);
    return fail(500, "Terjadi kesalahan di server. Coba lagi sebentar lagi.");
  }
}
