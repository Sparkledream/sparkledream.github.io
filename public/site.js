// Used only when the page runs as its own website, not inside Claude.
// Keeps the board in this browser (IndexedDB), saves files, and searches Openverse for photos.
if (!window.claude && window.top === window.self) {
  let link = null; // browsers can drop the connection while the page sleeps, so it is opened again when needed
  const open = () => link ??= new Promise((ok, no) => {
    const r = indexedDB.open('vision-board', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('blobs'); };
    r.onsuccess = () => { r.result.onclose = () => { link = null; }; ok(r.result); };
    r.onerror = () => { link = null; no(r.error); };
  });
  const run = async (store, mode, fn) => {
    let t;
    try { t = (await open()).transaction(store, mode); } catch (e) { link = null; t = (await open()).transaction(store, mode); }
    const q = fn(t.objectStore(store));
    return new Promise((ok, no) => {
      t.oncomplete = () => ok(q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  // Which board this page is about: /studio?b=<id>, /studio?new for a fresh one, or plain /studio for the last one opened.
  // The first board is '' and has no prefix, because it was saved before there could be several.
  // GitHub Pages only serves files, so there the gallery is on Cloudflare (gallery/worker.js). Picture search asks Openverse, and Pixabay through that gallery once the free Openverse searches are used up
  const AT = location.hostname.endsWith('.github.io') ? 'https://gallery.vision-board-gallery.workers.dev' : '';
  const PAGE = /\/studio(\.html)?$/.test(location.pathname), ask = new URLSearchParams(location.search), keep = f => { try { return f(); } catch (e) { return null; } };
  const now = ask.has('new') ? Date.now().toString(36) + Math.random().toString(36).slice(2, 8) : ask.has('b') ? ask.get('b').replace(/[^a-z0-9]/g, '') : keep(() => localStorage.vbBoard) || '';
  if (PAGE) { keep(() => { localStorage.vbBoard = now; }); if (ask.has('new')) history.replaceState(null, '', '?b=' + now); }
  const pre = id => id ? 'b/' + id + '/' : '', P = pre(now), touched = id => ['boards/' + (id || 'first'), { at: Date.now() }];
  const range = p => IDBKeyRange.bound(p, p + '\uffff');
  const meta = { fromCache: false, hasPendingWrites: false };
  const snap = (id, d) => ({ id, exists: d !== undefined, data: () => d, metadata: meta });
  const db = {
    // several changes saved together: all of them or none
    batch: list => run('docs', 'readwrite', s => { for (const [path, d] of [...list.map(([path, d]) => [P + path, d]), touched(now)]) d ? s.put(JSON.parse(JSON.stringify(d)), path) : s.delete(path); return {}; }),
    doc: path => ({
      set: d => run('docs', 'readwrite', s => s.put(JSON.parse(JSON.stringify(d)), P + path)),
      delete: () => run('docs', 'readwrite', s => s.delete(P + path)),
      onSnapshot(next, fail) { run('docs', 'readonly', s => s.get(P + path)).then(d => next(snap(path.split('/').pop(), d)), fail); }
    }),
    collection: name => ({
      onSnapshot(next, fail) {
        const at = P + name + '/';
        Promise.all([run('docs', 'readonly', s => s.getAllKeys(range(at))), run('docs', 'readonly', s => s.getAll(range(at)))])
          .then(([k, v]) => next({ docs: k.map((p, i) => snap(p.slice(at.length), v[i])), metadata: meta }), fail);
      }
    })
  };
  const assets = {
    async upload(blob) {
      const id = crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      // a private window in Safari cannot keep a picture as it is, only its bytes
      try { await run('blobs', 'readwrite', s => s.put(blob, id)); }
      catch (e) { if (e?.name === 'QuotaExceededError') throw e; const bytes = await blob.arrayBuffer(); await run('blobs', 'readwrite', s => s.put({ bytes, type: blob.type }, id)); }
      navigator.storage?.persist?.();
      return { id };
    },
    delete: id => run('blobs', 'readwrite', s => s.delete(id))
  };
  // Where a saved board goes is up to the visitor: a computer asks for the folder and the name when its browser can,
  // an iPhone or iPad opens its share sheet (Photos, Files, AirDrop), and anything else downloads it.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1), touch = matchMedia('(pointer:coarse)').matches;
  const canSend = touch && !apple && !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] });
  const downloads = {
    async save({ filename, data, send }) {
      const file = new File([data], filename, { type: data.type });
      if ((apple || send) && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return { status: 'sent' }; }
        catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; }
      }
      if (!touch && window.showSaveFilePicker) {
        const pdf = data.type === 'application/pdf';
        let to;
        try { to = await showSaveFilePicker({ id: 'boards', suggestedName: filename, types: [{ description: pdf ? 'PDF' : 'Photo', accept: pdf ? { 'application/pdf': ['.pdf'] } : { 'image/jpeg': ['.jpg', '.jpeg'] } }] }); }
        catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; }
        if (to) { const w = await to.createWritable(); await w.write(file); await w.close(); return { status: 'saved', name: to.name }; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = filename;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return { status: 'saved' };
    }
  };
  window.claude = { use: async n => (n === 'db' ? await open().then(() => db, () => null) : n === 'assets' ? await open().then(() => assets, () => null) : n === 'downloads' ? downloads : null) };
  // A page can stay open for days, and a browser may keep its own copy for a few minutes. So a page looks for a newer one
  // when it opens and when someone comes back to it after a minute away, and moves to it by itself, unless something is half done.
  const born = Date.parse(document.lastModified);
  let ready = () => true, left = 0, used = false;
  const free = () => !document.querySelector('dialog[open]') && !document.activeElement?.matches('input') && ready();
  const newer = async opening => {
    try {
      const r = await fetch(location.href, { method: 'HEAD', cache: 'no-store' }), at = r.ok && r.headers.get('last-modified');
      if (!at || !(Date.parse(at) > born + 1000) || keep(() => sessionStorage.vbNew) === at) return;
      // fetch every part again first, so the new page never runs with old pieces
      const own = [...document.scripts].map(s => s.src).filter(s => s.startsWith(location.origin));
      await Promise.all([location.href, ...own].map(async u => { if (!(await fetch(u, { cache: 'reload' })).ok) throw 0; }));
      if (document.hidden || !free() || (opening && used)) return;
      if (keep(() => { sessionStorage.vbNew = at; return true; })) location.reload(); // once for each new version, never round and round
    } catch (e) { /* offline: it looks again next time */ }
  };
  addEventListener('pointerdown', () => { used = true; }, { once: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 60000) newer(false); });
  addEventListener('pageshow', e => { newer(!e.persisted); });
  window.studio = {
    // the page says when it can be swapped for a newer one
    calm(f) { ready = f; },
    canSend,
    at: AT,
    gallery: async () => fetch(AT + '/healthz').then(r => r.ok, () => false),
    async share({ title, name, image, thumb }) {
      const form = new FormData(); for (const [k, v] of Object.entries({ title, name: name || '', image, thumb })) form.append(k, v);
      const r = await fetch(AT + '/api/boards', { method: 'POST', body: form })
        .catch(() => { throw new Error('Could not reach the gallery. Check your connection and try again.'); });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'That did not send. Try again.');
      // the token is what lets this browser remove the board later
      try { localStorage.vbMine = JSON.stringify({ ...JSON.parse(localStorage.vbMine || '{}'), [d.id]: d.token }); } catch (e) { /* private mode */ }
    },
    id: now,
    // a board kept in this browser, or null when nothing has been put on it yet
    async board(id = now) {
      const [board, pieces, seen] = await Promise.all([run('docs', 'readonly', s => s.get(pre(id) + 'meta/board')), run('docs', 'readonly', s => s.getAll(range(pre(id) + 'pieces/'))), run('docs', 'readonly', s => s.get(touched(id)[0]))]);
      return pieces.length ? { size: 'wide', bg: '#ffffff', title: '', ...board, id, at: seen?.at || 0, pieces } : null;
    },
    // every board, the one worked on last first
    async boards() {
      const ids = (await run('docs', 'readonly', s => s.getAllKeys(range('boards/')))).map(k => k.slice(7)).filter(k => k !== 'first');
      return (await Promise.all(['', ...ids].map(id => this.board(id)))).filter(Boolean).sort((a, b) => b.at - a.at);
    },
    // which pictures the boards use, leaving out one board or one photo
    async used(but, photo) {
      const [k, v] = await Promise.all([run('docs', 'readonly', s => s.getAllKeys()), run('docs', 'readonly', s => s.getAll())]), of = key => key.startsWith('b/') ? key.split('/')[1] : '';
      return new Set(k.flatMap((key, i) => key.startsWith('boards/') || of(key) === but || photo && key === P + 'photos/' + photo ? [] : [v[i].asset, v[i].fromAsset]).filter(Boolean));
    },
    async remove(id) {
      const p = pre(id), parts = p ? [p] : ['meta/', 'pieces/', 'photos/'], docs = (await Promise.all(parts.map(q => run('docs', 'readonly', s => s.getAll(range(q)))))).flat(), kept = await this.used(id);
      await run('docs', 'readwrite', s => { for (const q of parts) s.delete(range(q)); s.delete(touched(id)[0]); return {}; });
      await run('blobs', 'readwrite', s => { for (const d of docs) for (const a of [d.asset, d.fromAsset]) if (a && !kept.has(a)) s.delete(a); return {}; });
      if (keep(() => localStorage.vbBoard) === id) keep(() => { delete localStorage.vbBoard; });
      window.BroadcastChannel && new BroadcastChannel('vision-board').postMessage(id);
    },
    blob: id => run('blobs', 'readonly', s => s.get(id)).then(b => b && !(b instanceof Blob) ? new Blob([b.bytes], { type: b.type }) : b, () => undefined),
    // One page of results: { shots, next, mood }. `source` says where to look: 'stocksnap' and '' are parts of Openverse, 'pixabay' is Pixabay.
    // Give `next` back to get the page after it; it is null at the end.
    // A mood ("soft life") is looked up by its tags. Anything else is looked for among the polished photos first, then everywhere.
    async search(q, { exact = false, next = null } = {}) {
      const mood = exact ? null : moodOf(q), at = next || { source: 'stocksnap', page: 1 };
      const what = mood?.tags ? { tags: mood.tags } : { q: mood?.words || bare(q) || q.toLowerCase() };
      const look = async (source, n) => {
        const d = await this.ask({ ...(source === 'pixabay' && mood ? { q: plainly(mood) } : what), ...(source && { source }), page: n });
        return { shots: sift(d.results, mood), next: n < Math.min(12, d.pages) ? { source, page: n + 1 } : source === 'stocksnap' && !mood ? { source: '', page: 1 } : null };
      };
      const page = (source, n) => look(source, n).catch(e => { if (!AT || source === 'pixabay') throw e; return look('pixabay', 1).catch(() => { throw e; }); });
      const got = await page(at.source, at.page);
      if (!next && got.shots.length < 12 && got.next && !got.next.source) { // too few polished ones: add what the whole library has
        const all = await page('', 1).catch(e => { if (!got.shots.length) throw e; return { shots: [], next: null }; });
        got.shots.push(...all.shots.filter(p => !got.shots.some(o => o.thumb === p.thumb))); got.next = all.next;
      }
      return { ...got, mood };
    },
    async ask(params) {
      // searches are limited to a few a day, so this browser remembers the answers for three days
      const query = String(new URLSearchParams(params)), key = 'vbFind:' + query, DAY = 86400e3;
      const old = keep(() => JSON.parse(localStorage.getItem(key))); if (old && Date.now() < (old.d.until || old.at + 3 * DAY)) return old.d; // Pixabay's picture links stop working after a day
      const d = await (params.source === 'pixabay' ? this.pixabay(query) : this.openverse(query));
      keep(() => {
        const mine = Object.keys(localStorage).filter(k => k.startsWith('vbFind:')).map(k => [k, keep(() => JSON.parse(localStorage.getItem(k)).at) || 0]).sort((a, b) => b[1] - a[1]);
        for (const [k, t] of mine.filter(([, t], i) => i >= 40 || Date.now() - t > 3 * DAY)) localStorage.removeItem(k);
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), d }));
      });
      return d;
    },
    async pixabay(query) {
      const r = await fetch(AT + '/api/search?' + query);
      if (!r.ok) throw new Error('search ' + r.status);
      return r.json();
    },
    async openverse(query) {
      const full = wait => Object.assign(new Error('search limit'), { wait }), left = (keep(() => +localStorage.vbRest) - Date.now()) / 1000;
      if (AT && left > 0) throw full(left); // it said when to come back
      // the site's own key first; without one, or if it is stuck, this browser asks Openverse itself
      let r = AT ? null : await fetch('/api/search?' + query).catch(() => null);
      if (!r?.ok) r = await fetch('https://api.openverse.org/v1/images/?page_size=20&mature=false&' + query);
      if (r.status === 429) {
        const wait = +(await r.text()).match(/available in (\d+) second/)?.[1] || 86400;
        keep(() => { localStorage.vbRest = Date.now() + wait * 1000; });
        throw full(wait);
      }
      if (!r.ok) throw new Error('search ' + r.status);
      const got = await r.json(), licence = p => p.license === 'cc0' ? 'CC0' : p.license === 'pdm' ? 'public domain' : ('CC ' + p.license.toUpperCase() + ' ' + (p.license_version || '')).trim();
      return { pages: got.pages || got.page_count || 1, results: got.results.map(p => ({ title: p.title || 'Untitled', by: p.creator || '', license: licence(p), url: p.source === 'stocksnap' ? '' : p.url, thumb: p.thumbnail, a: p.width / p.height || 1.5, tags: (p.tags || []).map(t => t.name) })) };
    },
    async fetch(p) {
      // some photo sites do not let other pages copy their files; the library's own copy is always shareable
      for (const u of [p.url, p.thumb + '?full_size=true', p.thumb].filter(Boolean)) {
        try {
          const r = await fetch(u), b = r.ok && await r.blob();
          if (b && b.type.startsWith('image/')) return new File([b], p.title, { type: b.type });
        } catch (e) { /* try the next copy */ }
      }
      throw new Error('no copy');
    }
  };
}
