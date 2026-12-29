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
  window.studio = {
    blob: id => run('blobs', 'readonly', s => s.get(id)).catch(() => undefined),
    async search(q) {
      const r = await fetch('https://api.openverse.org/v1/images/?page_size=20&mature=false&q=' + encodeURIComponent(q));
      if (!r.ok) throw new Error('search ' + r.status);
      return (await r.json()).results.map(p => ({ title: p.title || 'Untitled', by: p.creator || '', license: ('CC ' + p.license + ' ' + (p.license_version || '')).trim(), url: p.url, thumb: p.thumbnail }));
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
