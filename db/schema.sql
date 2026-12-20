-- Skema database D1 untuk Pojok Kaget.
-- Jalankan sekali di D1 Console (dashboard Cloudflare) atau:
--   npx wrangler d1 execute NAMA_DB --remote --file=db/schema.sql
-- Aman dijalankan ulang (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS links (
  id          TEXT PRIMARY KEY,
  url         TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL DEFAULT 'DANA Kaget',
  note        TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,          -- ms epoch, saat admin menayangkan link
  expires_at  INTEGER NOT NULL,          -- created_at + 24 jam - 3 menit
  ended_at    INTEGER                    -- diisi bila admin mengakhiri lebih awal
);

CREATE INDEX IF NOT EXISTS idx_links_expires ON links (expires_at);
CREATE INDEX IF NOT EXISTS idx_links_created ON links (created_at);

-- Pembatas percobaan login (anti tebak password).
CREATE TABLE IF NOT EXISTS login_attempts (
  ip  TEXT NOT NULL,
  ts  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_ip ON login_attempts (ip, ts);
