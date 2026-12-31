// What a shared board must look like. Used by server.js and by the gallery on Cloudflare.
export const clean = (s, n) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n);

// Width and height from a JPEG's own header; null when the bytes are not a JPEG.
export function jpegSize(b) {
  const two = i => b[i] << 8 | b[i + 1];
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: two(i + 5), w: two(i + 7) };
    i += 2 + two(i + 2);
  }
  return null;
}

// A shared board arrives as a form: title, name, and two JPEGs, the board and a small copy of it. Null when it is not one.
export async function boardFrom(form) {
  const [img, thumb] = await Promise.all(['image', 'thumb'].map(async k => { const f = form.get(k); return new Uint8Array(f?.arrayBuffer ? await f.arrayBuffer() : 0); }));
  const a = jpegSize(img), t = jpegSize(thumb);
  if (!a || !t || a.w > 2400 || a.h > 2400 || a.w < 100 || a.h < 100 || t.w > 900 || t.h > 2000 || img.length > 4e6 || thumb.length > 6e5) return null;
  return { title: clean(form.get('title'), 60) || 'Untitled', name: clean(form.get('name'), 40), w: a.w, h: a.h, img, thumb };
}

// Where the next page of boards starts. An id can hold underscores itself, so only the first one separates it from the time.
export function after(s) { const [, created, id] = (s || '').match(/^(\d+)_(.+)$/) || []; return id && Number.isFinite(+created) ? { created: +created, id } : null; }
