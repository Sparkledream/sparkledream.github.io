// Where boards are kept. Postgres when DATABASE_URL is set; memory otherwise (local tryouts only).
import pg from 'pg';

const LIST = 'id, title, name, w, h, created::float8 AS created';

export async function postgres(url) {
  // Render's external database address only accepts encrypted connections; the internal one has no dots in its host
  const outside = new URL(url).hostname.endsWith('.render.com');
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10000, ssl: outside ? true : undefined });
  pool.on('error', e => console.error('Database connection dropped:', e.message)); // the pool reconnects by itself
  try { await pool.query('SELECT 1'); } catch (e) { await pool.end(); throw e; }
  await pool.query(`CREATE TABLE IF NOT EXISTS boards (
    id text PRIMARY KEY, title text NOT NULL, name text NOT NULL, w int NOT NULL, h int NOT NULL,
    img bytea NOT NULL, thumb bytea NOT NULL, status text NOT NULL DEFAULT 'pending',
    token text NOT NULL, reports int NOT NULL DEFAULT 0, created bigint NOT NULL)`);
  await pool.query('CREATE INDEX IF NOT EXISTS boards_feed ON boards (status, created DESC, id DESC)');
  const q = async (s, v) => (await pool.query(s, v)).rows;
  return {
    add: b => q('INSERT INTO boards (id,title,name,w,h,img,thumb,token,created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [b.id, b.title, b.name, b.w, b.h, b.img, b.thumb, b.token, b.created]),
    list: (status, n, c) => c
      ? q(`SELECT ${LIST} FROM boards WHERE status=$1 AND (created,id) < ($3,$4) ORDER BY created DESC, id DESC LIMIT $2`, [status, n, c.created, c.id])
      : q(`SELECT ${LIST} FROM boards WHERE status=$1 ORDER BY created DESC, id DESC LIMIT $2`, [status, n]),
    get: async id => (await q(`SELECT ${LIST}, status, token FROM boards WHERE id=$1`, [id]))[0],
    image: async (id, thumb) => (await q(`SELECT status, ${thumb ? 'thumb' : 'img'} AS data FROM boards WHERE id=$1`, [id]))[0],
    setStatus: (id, s) => q('UPDATE boards SET status=$2, reports=0 WHERE id=$1', [id, s]),
    // three reports take a board down until it is reviewed again
    report: id => q(`UPDATE boards SET reports=reports+1, status=CASE WHEN reports>=2 THEN 'pending' ELSE status END WHERE id=$1 AND status='approved'`, [id]),
    remove: id => q('DELETE FROM boards WHERE id=$1', [id]),
    pending: async () => (await q("SELECT count(*)::int AS n FROM boards WHERE status='pending'"))[0].n
  };
}

export function memory() {
  const m = new Map(), older = (a, c) => a.created < c.created || (a.created === c.created && a.id < c.id);
  const slim = ({ img, thumb, token, status, reports, ...b }) => b;
  return {
    add: async b => void m.set(b.id, { ...b, status: 'pending', reports: 0 }),
    list: async (s, n, c) => [...m.values()].filter(b => b.status === s && (!c || older(b, c))).sort((a, b) => older(a, b) ? 1 : -1).slice(0, n).map(slim),
    get: async id => m.get(id),
    image: async (id, t) => { const b = m.get(id); return b && { status: b.status, data: t ? b.thumb : b.img }; },
    setStatus: async (id, s) => { const b = m.get(id); if (b) { b.status = s; b.reports = 0; } },
    report: async id => { const b = m.get(id); if (b?.status === 'approved' && ++b.reports >= 3) b.status = 'pending'; },
    remove: async id => void m.delete(id),
    pending: async () => [...m.values()].filter(b => b.status === 'pending').length
  };
}
