// Starts the website. Kept apart from server.js so tests can load the app without starting it.
import { app } from './server.js';
import { postgres, memory } from './store.js';

const { DATABASE_URL, ADMIN_KEY, PORT = 10000, NODE_ENV } = process.env;
if (!ADMIN_KEY) console.warn('ADMIN_KEY is not set, so the owner has no way to remove a board.');

async function connect() {
  if (!DATABASE_URL) {
    if (NODE_ENV === 'production') throw new Error('DATABASE_URL is not set. Add it in the Environment tab: without it, shared boards would vanish on every restart.');
    console.warn('No DATABASE_URL: shared boards are kept in memory only.');
    return memory();
  }
  // a brand new database can take a minute to accept connections
  for (let n = 1; ; n++) {
    try { return await postgres(DATABASE_URL.trim()); }
    catch (e) {
      console.error(`Database not ready (try ${n} of 12): ${e.code || ''} ${e.message}`);
      if (n === 12) throw e;
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

const store = await connect();
app(store, ADMIN_KEY).listen(PORT, '0.0.0.0', () => console.log('Listening on ' + PORT));
