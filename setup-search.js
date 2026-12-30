// Gets a free Openverse key for picture search and saves it in .env. Run it again to see how the key is doing.
//   OPENVERSE_EMAIL=you@example.com node setup-search.js
import { appendFileSync } from 'node:fs';
import { getToken } from './openverse.js';

try { process.loadEnvFile(); } catch { /* no .env yet */ }
let { OPENVERSE_ID: id, OPENVERSE_SECRET: secret, OPENVERSE_EMAIL: email } = process.env;
if (!id) {
  if (!email) { console.error('Add your email first:  OPENVERSE_EMAIL=you@example.com node setup-search.js'); process.exit(1); }
  const r = await fetch('https://api.openverse.org/v1/auth_tokens/register/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Vision board studio', email, description: 'A small vision board and collage website. Visitors type a word or two, see openly licensed photos, and pick one to cut out and place on their own board.' })
  });
  if (!r.ok) { console.error('Openverse said no (' + r.status + '): ' + (await r.text()).slice(0, 300)); process.exit(1); }
  ({ client_id: id, client_secret: secret } = await r.json());
  appendFileSync('.env', `OPENVERSE_ID=${id}\nOPENVERSE_SECRET=${secret}\n`, { mode: 0o600 });
  console.log('Got a key and saved it in .env. Now open the email from Openverse and click its link.');
}
const { access_token } = await getToken(id, secret);
// Openverse's own "verified" answer can lag, so look at the limit it really applies.
// The number makes the search a new one: common searches come back as stored copies showing someone else's limits.
const r = await fetch('https://api.openverse.org/v1/images/?page_size=1&q=sea+' + Date.now(), { headers: { Authorization: 'Bearer ' + access_token } });
const day = [...r.headers].find(([k, v]) => k.startsWith('x-ratelimit-limit-oauth2') && v.endsWith('/day'))?.[1];
console.log(day ? `The key is working: up to ${day.split('/')[0]} searches a day.` : 'Waiting for you to click the link in the email. Until then the limit is still 10 searches a day.');
