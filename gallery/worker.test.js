// The gallery's rules, on this computer with an empty database: node --test gallery/worker.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const here = new URL('.', import.meta.url).pathname, tool = here + 'node_modules/.bin/wrangler', port = 8798, base = 'http://127.0.0.1:' + port, site = 'https://sparkledream.github.io';
const jpg = (w, h, extra = 20) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), Buffer.alloc(extra)]);

test('gallery on Cloudflare', async t => {
  const dir = await mkdtemp(tmpdir() + '/gallery-'), env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
  execFileSync(tool, ['d1', 'execute', 'gallery', '--local', '--persist-to', dir, '--file', 'schema.sql', '-y'], { cwd: here, env, stdio: 'pipe' });
  // stands in for Pixabay: busy at first, then two photos
  const asked = [], pixabay = createServer((q, r) => { asked.push(new URL(q.url, base).searchParams); if (asked.length === 1) return r.writeHead(429, { 'Retry-After': '1' }).end(); const photo = { tags: 'living-room, sofa', user: 'ann', webformatURL: 'https://pixabay.com/get/a_640.jpg', largeImageURL: 'https://pixabay.com/get/a_1280.jpg', webformatWidth: 640, webformatHeight: 320 }; r.end(JSON.stringify({ totalHits: 50, hits: [photo, { ...photo, isAiGenerated: true }] })); }).listen(8797, '127.0.0.1');
  t.after(() => pixabay.close());
  const dev = spawn(tool, ['dev', '--var', 'PIXABAY:http://127.0.0.1:8797/', '--var', 'PIXABAY_KEY:test', '--port', port, '--ip', '127.0.0.1', '--persist-to', dir], { cwd: here, env, stdio: 'pipe' });
  let said = ''; dev.stdout.on('data', d => said += d); dev.stderr.on('data', d => said += d);
  t.after(async () => { dev.kill('SIGTERM'); await new Promise(r => dev.on('exit', r)); await rm(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { if (await fetch(base + '/healthz').then(r => r.ok, () => false)) break; if (i > 120) throw new Error('did not start\n' + said); await new Promise(r => setTimeout(r, 250)); }

  const call = (p, o = {}, ip = '1.1.1.1') => fetch(base + p, { ...o, headers: { Origin: site, 'CF-Connecting-IP': ip, ...o.headers } }), json = async r => (await r).json();
  const feed = async () => (await json(call('/api/boards'))).boards;
  const post = (d, ip, headers) => { const f = new FormData(); for (const [k, v] of Object.entries(d)) f.append(k, typeof v === 'string' ? v : new Blob([v])); return call('/api/boards', { method: 'POST', body: f, headers }, ip); };
  const good = { title: ' My\n2027 ', name: 'K', image: jpg(1400, 900, 3e5), thumb: jpg(600, 380) };

  assert.equal((await post({ ...good, image: Buffer.from('<svg onload=alert(1)>') })).status, 400);
  assert.equal((await post({ ...good, image: jpg(9000, 9000) })).status, 400);
  assert.equal((await post({ title: 'no pictures' })).status, 400);
  assert.equal((await post(good, '1.1.1.2', { Origin: 'https://elsewhere.example' })).status, 403, 'other websites cannot share here');
  const made = await post(good); assert.equal(made.status, 201); assert.equal(made.headers.get('access-control-allow-origin'), site);
  const { id, token } = await made.json(), [b] = await feed();
  assert.equal(b.id, id); assert.equal(b.title, 'My 2027'); assert.deepEqual([b.w, b.h, b.name], [1400, 900, 'K']); assert.ok(!('token' in b) && !('reports' in b));
  const pic = await call('/board/' + id); assert.equal(pic.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(Buffer.from(await pic.arrayBuffer()), good.image, 'the picture comes back exactly');
  assert.deepEqual(Buffer.from(await (await call('/thumb/' + id)).arrayBuffer()), good.thumb);
  const ask = await call('/api/boards/' + id, { method: 'OPTIONS' }); assert.equal(ask.status, 204); assert.match(ask.headers.get('access-control-allow-methods'), /DELETE/); assert.match(ask.headers.get('access-control-allow-headers'), /x-board-token/);

  const drop = (id, key) => call('/api/boards/' + id, { method: 'DELETE', headers: { 'x-board-token': key } });
  assert.equal((await drop(id, 'nope')).status, 403);
  const report = ip => call(`/api/boards/${id}/report`, { method: 'POST' }, ip);
  for (let i = 0; i < 3; i++) await report('2.2.2.2');
  assert.equal((await feed()).length, 1, 'one person cannot take a board down');
  await report('3.3.3.3'); await report('4.4.4.4'); assert.equal((await feed()).length, 0, 'three people take it down');
  assert.equal((await call('/board/' + id)).status, 404, 'its picture comes down too');
  assert.equal((await drop(id, token)).status, 200);
  const other = await (await post(good, '5.5.5.5')).json(); assert.equal((await feed()).length, 1); assert.equal((await drop(other.id, other.token)).status, 200); assert.equal((await feed()).length, 0); assert.equal((await call('/thumb/' + other.id)).status, 404);

  const look = (q, headers) => call('/api/search?q=' + encodeURIComponent(q), { headers }), found = await json(look(' Living  Room or sofa'));
  assert.equal(asked.length, 2, 'waits and asks again when Pixabay is busy'); assert.equal(asked[1].get('q'), 'living room or sofa'); assert.equal(asked[1].get('safesearch'), 'true');
  assert.deepEqual([found.from, found.pages, found.results.length], ['Pixabay', 3, 1]);
  assert.deepEqual(found.results[0], { title: 'living room, sofa', by: 'ann', license: 'Pixabay', url: 'https://pixabay.com/get/a_1280.jpg', thumb: 'https://pixabay.com/get/a_340.jpg', a: 2, tags: ['living room', 'sofa', 'livingroom'] });
  assert.deepEqual(await json(look('living room or sofa')), found); assert.equal(asked.length, 2, 'the answer is kept for a day');
  assert.equal((await look('sofa', { Origin: 'https://elsewhere.example' })).status, 403); assert.equal((await look(' ')).status, 400);

  for (let i = 0; i < 30; i++) assert.equal((await post({ ...good, title: 'B' + i }, '9.9.9.' + i)).status, 201);
  const one = await json(call('/api/boards')), two = await json(call('/api/boards?after=' + one.next));
  assert.equal(one.boards.length, 24); assert.equal(two.boards.length, 6); assert.equal(two.next, null); assert.equal(new Set([...one.boards, ...two.boards].map(b => b.id)).size, 30); assert.equal(one.boards[0].title, 'B29');
  let last; for (let i = 0; i < 7; i++) last = await post(good, '7.7.7.7'); assert.equal(last.status, 429);
  assert.equal((await call('/nothing')).status, 404);
  assert.doesNotMatch(said, /\[ERROR\]|Error:/);
});
