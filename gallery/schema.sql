-- The gallery's database on Cloudflare (D1). The pictures themselves are in KV, under board/<id> and thumb/<id>.
CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, title TEXT NOT NULL, name TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, token TEXT NOT NULL, reports INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS boards_feed ON boards (created DESC, id DESC);
-- who reported what, so that one person counts once; `who` is a scrambled internet address, never the address itself
CREATE TABLE IF NOT EXISTS reports (board TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (board, who));
-- how often someone shared, reported or searched in the current hour
CREATE TABLE IF NOT EXISTS counts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
-- answers from Pixabay, kept for a day
CREATE TABLE IF NOT EXISTS searches (k TEXT PRIMARY KEY, d TEXT NOT NULL, until INTEGER NOT NULL);
-- one random value, mixed in when an address is scrambled
CREATE TABLE IF NOT EXISTS salt (v TEXT NOT NULL);
INSERT INTO salt SELECT lower(hex(randomblob(16))) WHERE NOT EXISTS (SELECT 1 FROM salt);
