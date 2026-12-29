import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from './server.js';
import { memory, postgres } from './store.js';

// the smallest header jpegSize accepts: start marker, then a frame saying how big the picture is
const jpg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), Buffer.alloc(20)]).toString('base64');
const stores = { memory: async () => memory() };
if (process.env.TEST_DATABASE_URL) stores.postgres = () => postgres(process.env.TEST_DATABASE_URL);

for (const [kind, make] of Object.entries(stores)) test('gallery rules: ' + kind, async t => {
  const s = app(await make(), 'secret').listen(0); t.after(() => s.close());
  const base = 'http://127.0.0.1:' + s.address().port, admin = { authorization: 'Bearer secret' };
  const call = (p, o = {}) => fetch(base + p, o), feed = async () => (await (await call('/api/boards')).json()).boards;
  const post = (d, ip = '1.1.1.1') => call('/api/boards', { method: 'POST', body: JSON.stringify(d), headers: { 'x-forwarded-for': ip } });
  const good = { title: ' My\n2027 ', name: 'K', image: jpg(1400, 900), thumb: jpg(600, 380) };

  assert.equal((await post({ ...good, image: Buffer.from('<svg onload=alert(1)>').toString('base64') })).status, 400);
  assert.equal((await post({ ...good, image: jpg(9000, 9000) })).status, 400);
  const r = await post(good); assert.equal(r.status, 201); const { id, token } = await r.json();
  assert.deepEqual(await feed(), [], 'a new board waits for review');
  assert.equal((await call('/board/' + id)).status, 404, 'its picture is hidden too');
  assert.equal((await call('/api/boards?review=1')).status, 401);
  assert.equal((await call(`/api/boards/${id}/approve`, { method: 'POST' })).status, 401);
  assert.equal((await (await call('/api/boards?review=1', { headers: admin })).json()).boards.length, 1);
  assert.equal((await call(`/api/boards/${id}/approve`, { method: 'POST', headers: admin })).status, 200);
  const [b] = await feed(); assert.equal(b.title, 'My 2027'); assert.equal(b.w, 1400); assert.ok(!('token' in b));
  assert.equal((await call('/thumb/' + id)).headers.get('content-type'), 'image/jpeg');
  assert.equal((await call('/api/boards/' + id, { method: 'DELETE', headers: { 'x-board-token': 'nope' } })).status, 403);
  const report = ip => call(`/api/boards/${id}/report`, { method: 'POST', headers: { 'x-forwarded-for': ip } });
  await report('2.2.2.2'); await report('2.2.2.2'); await report('2.2.2.2'); assert.equal((await feed()).length, 1, 'one person cannot take a board down');
  await report('3.3.3.3'); await report('4.4.4.4'); assert.equal((await feed()).length, 0, 'three people send it back to review');
  assert.equal((await call('/api/boards/' + id, { method: 'DELETE', headers: { 'x-board-token': token } })).status, 200);
  assert.equal((await (await call('/api/boards?review=1', { headers: admin })).json()).boards.length, 0);
  // paging: 30 boards arrive as 24 then 6, none repeated
  for (let i = 0; i < 30; i++) { const j = await (await post({ ...good, title: 'B' + i }, '9.9.9.' + i)).json(); await call(`/api/boards/${j.id}/approve`, { method: 'POST', headers: admin }); }
  const one = await (await call('/api/boards')).json(), two = await (await call('/api/boards?after=' + one.next)).json();
  assert.equal(one.boards.length, 24); assert.equal(two.boards.length, 6); assert.equal(two.next, null);
  assert.equal(new Set([...one.boards, ...two.boards].map(b => b.id)).size, 30);
  let last; for (let i = 0; i < 7; i++) last = await post(good, '7.7.7.7'); assert.equal(last.status, 429);
});
