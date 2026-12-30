// Picture search through Openverse with the site's own free key. The key stays on the server.
const API = 'https://api.openverse.org/v1/', DAY = 86400e3;

export async function getToken(id, secret, get = fetch) {
  const r = await get(API + 'auth_tokens/token/', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Openverse did not accept the key: ' + r.status);
  return r.json();
}

export function openverse(id, secret, get = fetch) {
  const kept = new Map(); let token = null, until = 0;
  const ask = async q => {
    if (!token || Date.now() > until) { const t = await getToken(id, secret, get); token = t.access_token; until = Date.now() + (t.expires_in - 60) * 1000; }
    return get(API + 'images/?page_size=20&mature=false&q=' + encodeURIComponent(q), { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000) });
  };
  return async q => {
    const k = q.toLowerCase(), old = kept.get(k);
    if (old && Date.now() - old.at < DAY) return old.results;
    let r = await ask(q);
    if (r.status === 401) { token = null; r = await ask(q); } // the token was withdrawn early: get a new one, once
    if (!r.ok) throw new Error('Openverse search: ' + r.status);
    const results = (await r.json()).results.map(p => ({ title: p.title, creator: p.creator, license: p.license, license_version: p.license_version, url: p.url, thumbnail: p.thumbnail }));
    if (kept.size > 500) kept.clear();
    kept.set(k, { at: Date.now(), results });
    return results;
  };
}
