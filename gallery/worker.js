// The gallery for the site on GitHub Pages, which can only serve files.
// Runs on Cloudflare's free plan: a Worker, a small database (DB) and a picture store (PICS). It answers at the same paths as server.js.
// Picture search is not here: Openverse turns away requests that come from Cloudflare, even with the site's own key.
import { Buffer } from 'node:buffer';
import { boardFrom, after } from '../rules.js';

const HOUR = 3600e3, PAGE = 24;
const sha = async s => Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(String(s)))).toString('hex');
const random = n => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
// one home or phone: a whole IPv4 address, or the first half of an IPv6 one
const place = ip => ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname, from = req.headers.get('Origin'), known = env.SITES.split(' ').includes(from);
    const cors = { Vary: 'Origin', ...(known && { 'Access-Control-Allow-Origin': from, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'x-board-token', 'Access-Control-Max-Age': '86400' }) };
    const send = (code, data) => Response.json(data, { status: code, headers: { ...cors, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    const one = (sql, ...v) => env.DB.prepare(sql).bind(...v).first(), run = (sql, ...v) => env.DB.prepare(sql).bind(...v).run();
    const who = async () => sha((await one('SELECT v FROM salt')).v + place(req.headers.get('CF-Connecting-IP') || ''));
    const limited = async (kind, max) => {
      const hour = Math.floor(Date.now() / HOUR);
      return (await one('INSERT INTO counts VALUES (?,1,?) ON CONFLICT (k) DO UPDATE SET n=n+1 RETURNING n', [kind, await who(), hour].join(), (hour + 1) * HOUR)).n > max;
    };
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (req.method !== 'GET' && from && !known) return send(403, { error: 'Boards can only be shared from the vision board site.' });
      if (req.method === 'GET' && p === '/') return Response.redirect(env.SITES.split(' ')[0]);
      if (req.method === 'GET' && p === '/healthz') return send(200, { ok: true });
      if (req.method === 'GET' && p === '/api/boards') {
        const a = after(url.searchParams.get('after')) || { created: Number.MAX_SAFE_INTEGER, id: '' };
        // three reports take a board down
        const { results } = await env.DB.prepare('SELECT id,title,name,w,h,created FROM boards WHERE reports<3 AND (created,id)<(?,?) ORDER BY created DESC, id DESC LIMIT ?').bind(a.created, a.id, PAGE + 1).all();
        const page = results.slice(0, PAGE), last = page.at(-1);
        return send(200, { boards: page, next: results.length > PAGE ? last.created + '_' + last.id : null });
      }
      const [, kind, id, report] = p.match(/^\/(api\/boards|board|thumb)\/([\w-]{8,40})(?:\/(report))?$/) || [];
      if (req.method === 'GET' && id && !report && kind !== 'api/boards') {
        const pic = await one('SELECT 1 FROM boards WHERE id=? AND reports<3', id) && await env.PICS.get(kind + '/' + id, 'stream');
        if (!pic) return send(404, { error: 'That board is not here.' });
        return new Response(pic, { headers: { ...cors, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (req.method === 'POST' && p === '/api/boards') {
        if (await limited('post', 6)) return send(429, { error: 'That is a lot of boards at once. Try again in an hour.' });
        const size = +req.headers.get('Content-Length');
        if (!size || size > 5e6) return send(413, { error: 'That board is too large to share.' });
        const form = await req.formData().catch(() => null);
        if (!form) return send(400, { error: 'That did not arrive in one piece. Try again.' });
        const b = await boardFrom(form);
        if (!b) return send(400, { error: 'That does not look like a finished board.' });
        const id = random(9), token = random(18);
        // the free plan stops at 1,000 saved pictures a day; it never charges
        try { await Promise.all([env.PICS.put('board/' + id, b.img), env.PICS.put('thumb/' + id, b.thumb)]); }
        catch (e) { console.error('Picture store:', e.message); return send(503, { error: 'The gallery cannot take more boards today. Try again tomorrow.' }); }
        await run('INSERT INTO boards (id,title,name,w,h,token,created) VALUES (?,?,?,?,?,?,?)', id, b.title, b.name, b.w, b.h, await sha(token), Date.now());
        ctx.waitUntil(run('DELETE FROM counts WHERE until<?', Date.now()));
        return send(201, { id, token });
      }
      if (req.method === 'POST' && report) {
        if (!await limited('report', 20) && await one('SELECT 1 FROM boards WHERE id=?', id)) {
          const { meta } = await run('INSERT OR IGNORE INTO reports VALUES (?,?)', id, await who());
          if (meta.changes) await run('UPDATE boards SET reports=reports+1 WHERE id=?', id);
        }
        return send(200, { ok: true });
      }
      if (req.method === 'DELETE' && id && kind === 'api/boards' && !report) {
        const gone = await one('DELETE FROM boards WHERE id=? AND token=? RETURNING id', id, await sha(req.headers.get('x-board-token') || ''));
        if (!gone && await one('SELECT 1 FROM boards WHERE id=?', id)) return send(403, { error: 'Only the person who shared this board can remove it.' });
        if (gone) await Promise.all([env.PICS.delete('board/' + id), env.PICS.delete('thumb/' + id), run('DELETE FROM reports WHERE board=?', id)]);
        return send(200, { ok: true });
      }
      return send(404, { error: 'Not found' });
    } catch (e) {
      console.error(e.stack || e);
      return send(500, { error: 'Something went wrong. Try again.' });
    }
  }
};
