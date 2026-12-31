import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { app } from './server.js';
import { memory, postgres } from './store.js';
import { openverse } from './openverse.js';

// the smallest header jpegSize accepts: start marker, then a frame saying how big the picture is
const jpg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), Buffer.alloc(20)]);
const form = d => { const f = new FormData(); for (const [k, v] of Object.entries(d)) f.append(k, typeof v === 'string' ? v : new Blob([v])); return f; };
const stores = { memory: async () => memory() };
if (process.env.TEST_DATABASE_URL) stores.postgres = () => postgres(process.env.TEST_DATABASE_URL);

for (const [kind, make] of Object.entries(stores)) test('gallery rules: ' + kind, async t => {
  const s = app(await make(), 'secret').listen(0); t.after(() => s.close());
  const base = 'http://127.0.0.1:' + s.address().port, admin = { authorization: 'Bearer secret' };
  const call = (p, o = {}) => fetch(base + p, o), feed = async () => (await (await call('/api/boards')).json()).boards;
  const post = (d, ip = '1.1.1.1') => call('/api/boards', { method: 'POST', body: form(d), headers: { 'x-forwarded-for': ip } });
  const good = { title: ' My\n2027 ', name: 'K', image: jpg(1400, 900), thumb: jpg(600, 380) };

  assert.equal((await post({ ...good, image: Buffer.from('<svg onload=alert(1)>') })).status, 400);
  assert.equal((await post({ ...good, image: jpg(9000, 9000) })).status, 400);
  const r = await post(good); assert.equal(r.status, 201); const { id, token } = await r.json();
  const [b] = await feed(); assert.equal(b?.id, id, 'a new board goes straight up'); assert.equal(b.title, 'My 2027'); assert.equal(b.w, 1400); assert.ok(!('token' in b));
  assert.equal((await call('/thumb/' + id)).headers.get('content-type'), 'image/jpeg');
  assert.equal((await call('/api/boards/' + id, { method: 'DELETE', headers: { 'x-board-token': 'nope' } })).status, 403);
  const report = ip => call(`/api/boards/${id}/report`, { method: 'POST', headers: { 'x-forwarded-for': ip } });
  await report('2.2.2.2'); await report('2.2.2.2'); await report('2.2.2.2'); assert.equal((await feed()).length, 1, 'one person cannot take a board down');
  await report('3.3.3.3'); await report('4.4.4.4'); assert.equal((await feed()).length, 0, 'three people take it down');
  assert.equal((await call('/board/' + id)).status, 404, 'its picture comes down too');
  assert.equal((await call('/api/boards/' + id, { method: 'DELETE', headers: { 'x-board-token': token } })).status, 200);
  const other = await (await post(good)).json(), del = h => call('/api/boards/' + other.id, { method: 'DELETE', headers: h });
  assert.equal((await del({ authorization: 'Bearer wrong' })).status, 403);
  assert.equal((await del(admin)).status, 200); assert.equal((await feed()).length, 0, 'the owner can remove any board');
  // paging: 30 boards arrive as 24 then 6, none repeated
  for (let i = 0; i < 30; i++) await post({ ...good, title: 'B' + i }, '9.9.9.' + i);
  const one = await (await call('/api/boards')).json(), two = await (await call('/api/boards?after=' + one.next)).json();
  assert.equal(one.boards.length, 24); assert.equal(two.boards.length, 6); assert.equal(two.next, null);
  assert.equal(new Set([...one.boards, ...two.boards].map(b => b.id)).size, 30);
  let last; for (let i = 0; i < 7; i++) last = await post(good, '7.7.7.7'); assert.equal(last.status, 429);
});

test('paging works when the last board on a page has underscores in its id', async t => {
  const store = memory(), s = app(store, 'secret').listen(0); t.after(() => s.close());
  for (let i = 0; i < 30; i++) await store.add({ id: i === 6 ? '_an_id_12345' : 'board' + (1e6 + i), title: 'T', created: 1000 + i });
  const page = async q => (await fetch(`http://127.0.0.1:${s.address().port}/api/boards${q}`)).json(), one = await page('');
  assert.equal(one.boards.at(-1).id, '_an_id_12345'); assert.equal((await page('?after=' + one.next)).boards.length, 6);
});

test('search uses the site key, remembers results, renews its pass, and never shows the key', async t => {
  let passes = 0, searches = 0, bad = false, asked;
  const fake = async (u, o) => {
    if (u.includes('/token/')) { passes++; return Response.json({ access_token: 'pass' + passes, expires_in: 3600 }); }
    searches++; asked = new URL(u).searchParams; assert.equal(o.headers.Authorization, 'Bearer pass' + passes);
    if (bad) { bad = false; return new Response('', { status: 401 }); }
    return u.includes('q=broken') ? new Response('', { status: 429 }) : Response.json({ results: [{ title: 'Sea', creator: 'A', license: 'by', license_version: '2.0', url: 'u', thumbnail: 't', secret: 'x' }] });
  };
  const s = app(memory(), 'secret', openverse('my-id', 'my-secret', fake)).listen(0), off = app(memory(), 'secret').listen(0); t.after(() => { s.close(); off.close(); });
  const get = (q, on = s) => fetch(`http://127.0.0.1:${on.address().port}/api/search?q=${q}`);
  const text = await (await get('ocean')).text(); assert.equal(JSON.parse(text).results[0].title, 'Sea'); assert.ok(!/secret|pass1/.test(text));
  await get('OCEAN'); assert.equal(searches, 1, 'a repeated search is remembered');
  await get('ocean&page=2'); assert.equal(searches, 2); assert.equal(asked.get('page'), '2');
  await get('&tags=candle|bath&source=stocksnap&page=99'); assert.deepEqual([asked.get('tags'), asked.get('source'), asked.get('page'), asked.has('q')], ['candle|bath', 'stocksnap', '12', false]);
  await get('sea&source=elsewhere&mature=true'); assert.deepEqual([asked.get('source'), asked.getAll('mature')], [null, ['false']], 'nothing else is passed on');
  bad = true; assert.equal((await get('forest')).status, 200); assert.equal(passes, 2, 'a withdrawn pass is renewed once');
  assert.equal((await get('broken')).status, 502); assert.equal((await get('')).status, 404); assert.equal((await get('ocean', off)).status, 404, 'no key: the browser asks for itself');
});

test('moods are found by other words for them, and unfit pictures are left out', async () => {
  const m = {}; new Function('module', await readFile(new URL('public/moods.js', import.meta.url), 'utf8'))(m); const { MOODS, moodOf, sift } = m.exports;
  assert.equal(moodOf('My Soft-Life vibes!').name, 'soft life'); assert.equal(moodOf('road trip').name, 'mountain road trip'); assert.equal(moodOf('small business').name, 'run a business');
  for (const q of ['rich chocolate cake', 'piano', 'café', '', 'the vibes']) assert.equal(moodOf(q), null, q);
  const words = MOODS.flatMap(o => [o.name, ...o.also.split(', ')]); assert.equal(new Set(words).size, words.length, 'no word belongs to two moods');
  for (const o of MOODS) { assert.ok(o.words || /^[a-z|]{1,200}$/.test(o.tags), o.name); assert.ok(o.say); }
  const p = (title, ...tags) => ({ title, tags, by: title }), travel = moodOf('travel');
  assert.deepEqual(sift([p('A', 'map'), p('B', 'map'), p('C', 'map', 'lingerie'), p('D', 'paris'), p('E', 'map', 'laptop')], travel).map(x => x.title), ['A', 'D', 'B', 'E'], 'take turns, desks last, unfit gone');
  assert.equal(sift([p('Desk', 'laptop'), p('Naked man')]).length, 1);
});
