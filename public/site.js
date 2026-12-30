// Used only when the page runs as its own website, not inside Claude.
// Keeps the board in this browser (IndexedDB), saves files, and searches Openverse for photos.
if (!window.claude && window.top === window.self) {
  const open = new Promise((ok, no) => {
    const r = indexedDB.open('vision-board', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('blobs'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async (store, mode, fn) => {
    const t = (await open).transaction(store, mode), q = fn(t.objectStore(store));
    return new Promise((ok, no) => {
      t.oncomplete = () => ok(q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  const meta = { fromCache: false, hasPendingWrites: false };
  const snap = (id, d) => ({ id, exists: d !== undefined, data: () => d, metadata: meta });
  const db = {
    doc: path => ({
      set: d => run('docs', 'readwrite', s => s.put(JSON.parse(JSON.stringify(d)), path)),
      delete: () => run('docs', 'readwrite', s => s.delete(path)),
      onSnapshot(next, fail) { run('docs', 'readonly', s => s.get(path)).then(d => next(snap(path.split('/').pop(), d)), fail); }
    }),
    collection: name => ({
      onSnapshot(next, fail) {
        const range = IDBKeyRange.bound(name + '/', name + '/\uffff');
        Promise.all([run('docs', 'readonly', s => s.getAllKeys(range)), run('docs', 'readonly', s => s.getAll(range))])
          .then(([k, v]) => next({ docs: k.map((p, i) => snap(p.slice(name.length + 1), v[i])), metadata: meta }), fail);
      }
    })
  };
  const assets = {
    async upload(blob) {
      const id = crypto.randomUUID();
      await run('blobs', 'readwrite', s => s.put(blob, id));
      navigator.storage?.persist?.();
      return { id };
    },
    delete: id => run('blobs', 'readwrite', s => s.delete(id))
  };
  const downloads = {
    async save({ filename, data }) {
      const file = new File([data], filename, { type: data.type });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return { status: 'saved' }; }
        catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = filename;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return { status: 'saved' };
    }
  };
  window.claude = { use: async n => (n === 'db' ? await open.then(() => db, () => null) : n === 'assets' ? await open.then(() => assets, () => null) : n === 'downloads' ? downloads : null) };
  const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  window.studio = {
    gallery: () => fetch('/healthz').then(r => r.ok, () => false),
    async share({ title, name, image, thumb }) {
      const r = await fetch('/api/boards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, name, image: await b64(image), thumb: await b64(thumb) }) })
        .catch(() => { throw new Error('Could not reach the gallery. Check your connection and try again.'); });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'That did not send. Try again.');
      // the token is what lets this browser remove the board later
      try { localStorage.vbMine = JSON.stringify({ ...JSON.parse(localStorage.vbMine || '{}'), [d.id]: d.token }); } catch (e) { /* private mode */ }
    },
    // the board kept in this browser, or null when nothing has been put on it yet
    async board() {
      const [board, pieces] = await Promise.all([run('docs', 'readonly', s => s.get('meta/board')), run('docs', 'readonly', s => s.getAll(IDBKeyRange.bound('pieces/', 'pieces/\uffff')))]);
      return pieces.length ? { size: 'wide', bg: '#ffffff', title: '', ...board, pieces } : null;
    },
    blob: id => run('blobs', 'readonly', s => s.get(id)).catch(() => undefined),
    async search(q) {
      // searches are limited, so a repeated one is answered from this tab's memory
      const key = 'vbFind:' + q.toLowerCase();
      try { const kept = sessionStorage.getItem(key); if (kept) return JSON.parse(kept); } catch (e) { /* private mode */ }
      // the site's own key first; without one, or if it is stuck, this browser asks Openverse itself
      let r = await fetch('/api/search?q=' + encodeURIComponent(q)).catch(() => null);
      if (!r?.ok) r = await fetch('https://api.openverse.org/v1/images/?page_size=20&mature=false&q=' + encodeURIComponent(q));
      if (r.status === 429) {
        const wait = +(await r.text()).match(/available in (\d+) second/)?.[1] || 86400;
        throw Object.assign(new Error('search limit'), { wait });
      }
      if (!r.ok) throw new Error('search ' + r.status);
      const found = (await r.json()).results.map(p => ({ title: p.title || 'Untitled', by: p.creator || '', license: ('CC ' + p.license + ' ' + (p.license_version || '')).trim(), url: p.url, thumb: p.thumbnail }));
      try { sessionStorage.setItem(key, JSON.stringify(found)); } catch (e) { /* full or private mode */ }
      return found;
    },
    async fetch(p) {
      for (const u of [p.url, p.thumb]) {
        try {
          const r = await fetch(u), b = r.ok && await r.blob();
          if (b && b.type.startsWith('image/')) return new File([b], p.title, { type: b.type });
        } catch (e) { /* this copy is not shareable: try the smaller one */ }
      }
      throw new Error('no copy');
    }
  };
}
