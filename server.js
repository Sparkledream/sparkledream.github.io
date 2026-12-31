import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'], '/studio': ['studio.html', 'text/html; charset=utf-8'], '/boards': ['boards.html', 'text/html; charset=utf-8'],
  '/site.js': ['site.js', 'text/javascript; charset=utf-8'], '/moods.js': ['moods.js', 'text/javascript; charset=utf-8'], '/draw.js': ['draw.js', 'text/javascript; charset=utf-8'], '/light.js': ['light.js', 'text/javascript; charset=utf-8'], '/scraps.js': ['scraps.js', 'text/javascript; charset=utf-8'], '/magazine.js': ['magazine.js', 'text/javascript; charset=utf-8'],
  '/room.jpg': ['room.jpg', 'image/jpeg'], '/tall.jpg': ['tall.jpg', 'image/jpeg'], '/paper.jpg': ['paper.jpg', 'image/jpeg']
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};
const sha = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const clean = (s, n) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n);

// Width and height from a JPEG's own header; null when the bytes are not a JPEG.
export function jpegSize(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// `search` finds pictures; leave it out when there is no key and each browser asks Openverse itself
export function app(store, adminKey, search) {
  const hits = new Map();
  const limited = (ip, kind, max) => {
    const k = kind + ip, now = Date.now(), list = (hits.get(k) || []).filter(t => now - t < 3600e3);
    if (hits.size > 5000) hits.clear();
    list.push(now); hits.set(k, list);
    return list.length > max;
  };
  const isAdmin = req => !!adminKey && same(req.headers.authorization || '', 'Bearer ' + adminKey);
  const body = async req => {
    const parts = []; let n = 0;
    for await (const c of req) { if ((n += c.length) > 5e6) throw { code: 413, message: 'That board is too large to share.' }; parts.push(c); }
    try { return JSON.parse(Buffer.concat(parts)); } catch { throw { code: 400, message: 'That did not arrive in one piece. Try again.' }; }
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), p = url.pathname, ip = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
    const send = (code, data, h = {}) => { res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h }); res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
    try {
      const m = p.match(/^\/(api\/boards|board|thumb)\/([\w-]{8,40})(?:\/(report))?$/), id = m?.[2];
      const scrap = p.match(/^\/(scraps\/(?:small\/)?[a-z]+\.jpg)$/), file = FILES[p] || (scrap && [scrap[1], 'image/jpeg']);
      if (req.method === 'GET' && file) {
        const [f, type] = file;
        const data = await readFile(new URL('./public/' + f, import.meta.url)).catch(e => { if (scrap && e.code === 'ENOENT') return null; throw e; });
        if (!data) return send(404, { error: 'Not found.' });
        return send(200, data, { 'Content-Type': type, 'Cache-Control': type.startsWith('image') ? 'public, max-age=86400' : 'no-cache' });
      }
      if (req.method === 'GET' && p === '/healthz') return send(200, { ok: true });
      if (req.method === 'GET' && p === '/api/search') {
        const has = k => url.searchParams.get(k) || '', q = clean(has('q'), 100), tags = /^[a-z|]{1,200}$/.test(has('tags')) ? has('tags') : '';
        if (!search || !(q || tags) || limited(ip, 'search', 80)) return send(404, { error: 'Search is not available here.' });
        try { return send(200, await search({ q, tags, source: has('source') === 'stocksnap' ? 'stocksnap' : '', page: Math.max(1, Math.min(12, parseInt(has('page')) || 1)) })); } catch (e) { console.error(e.message); return send(502, { error: 'Search is not answering.' }); }
      }
      if (req.method === 'GET' && p === '/api/boards') {
        // an id can hold underscores itself, so only the first one separates it from the time
        const [, created, cid] = (url.searchParams.get('after') || '').match(/^(\d+)_(.+)$/) || [], n = 24;
        const rows = await store.list(n + 1, cid && Number.isFinite(+created) ? { created: +created, id: cid } : null), page = rows.slice(0, n), last = page.at(-1);
        return send(200, { boards: page, next: rows.length > n ? last.created + '_' + last.id : null });
      }
      if (req.method === 'GET' && m && !m[3] && m[1] !== 'api/boards') {
        const b = await store.image(id, m[1] === 'thumb');
        if (!b) return send(404, { error: 'That board is not here.' });
        return send(200, b.data, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=600' });
      }
      if (req.method === 'POST' && p === '/api/boards') {
        if (limited(ip, 'post', 6)) return send(429, { error: 'That is a lot of boards at once. Try again in an hour.' });
        const d = await body(req), img = Buffer.from(String(d.image || ''), 'base64'), thumb = Buffer.from(String(d.thumb || ''), 'base64'), a = jpegSize(img), t = jpegSize(thumb);
        if (!a || !t || a.w > 2400 || a.h > 2400 || a.w < 100 || a.h < 100 || t.w > 900 || t.h > 2000 || thumb.length > 6e5) return send(400, { error: 'That does not look like a finished board.' });
        const b = { id: randomBytes(9).toString('base64url'), title: clean(d.title, 60) || 'Untitled', name: clean(d.name, 40), w: a.w, h: a.h, img, thumb, created: Date.now() }, token = randomBytes(18).toString('base64url');
        await store.add({ ...b, token: sha(token).toString('hex') });
        return send(201, { id: b.id, token });
      }
      if (req.method === 'POST' && m?.[3] === 'report') {
        if (!limited(ip, 'report' + id, 1) && !limited(ip, 'report', 20)) await store.report(id);
        return send(200, { ok: true });
      }
      if (req.method === 'DELETE' && m?.[1] === 'api/boards' && !m[3]) {
        const b = await store.get(id);
        if (!b) return send(200, { ok: true });
        if (!isAdmin(req) && !same(sha(req.headers['x-board-token'] || '').toString('hex'), b.token)) return send(403, { error: 'Only the person who shared this board can remove it.' });
        await store.remove(id);
        return send(200, { ok: true });
      }
      send(404, { error: 'Not found' });
    } catch (e) {
      if (!e.code || typeof e.code !== 'number') console.error(e);
      if (!res.headersSent) send(typeof e.code === 'number' ? e.code : 500, { error: typeof e.code === 'number' ? e.message : 'Something went wrong. Try again.' }, { Connection: 'close' });
    }
  });
}
