# Vision board studio

Cut pictures out with scissors and arrange them on a board. Plain HTML, CSS and JavaScript: no build step.

**Live at https://sparkledream.github.io**, which is the `public` folder on GitHub Pages. It is free, never sleeps and needs no database. Every push to `main` updates it (`.github/workflows/pages.yml`).

The same code is kept in two places, so push to both: [Sparkledream/sparkledream.github.io](https://github.com/Sparkledream/sparkledream.github.io) publishes the address above, and [kayceecones/vision-board-studio](https://github.com/kayceecones/vision-board-studio) publishes the first address, https://kayceecones.github.io/vision-board-studio/. Boards are saved in the browser under the address they were made at, so the first address stays up for anyone with boards there.

GitHub Pages only serves files, so the gallery behind it runs on Cloudflare's free plan (`gallery/`): a Worker, a small database and a picture store. The free plan never charges. When a daily limit is reached, sharing stops until the next day. Picture search on that site goes straight from the browser to Openverse, about 10 searches a day for each internet connection. After that the Worker searches Pixabay instead and keeps each answer for a day.

The same app also runs as one Node server with its own gallery and search key, on this computer or on Render. `site.js` tells the two apart by the address.

- `/` is the front page, with the gallery of boards people have shared
- `/boards` is My boards: the ones saved in this browser
- `/studio` is the board maker. Boards stay in the visitor's own browser until they choose to share one

Boards appear in the gallery as soon as they are shared. Three reports from different people take a board down, and whoever shared a board can remove it from the same browser.

To remove any board from the gallery on Cloudflare, run this in `gallery/` with the board's id. The id is the last part of its picture's address, `/board/<id>`:

```sh
npx wrangler d1 execute gallery --remote --command "DELETE FROM boards WHERE id='<id>'"
npx wrangler kv key delete --binding PICS --remote "board/<id>"
npx wrangler kv key delete --binding PICS --remote "thumb/<id>"
```

On the Node server, the owner can remove any board with the owner key. The board's id is the last part of its picture's address, `/board/<id>`:

```sh
curl -X DELETE -H "Authorization: Bearer $ADMIN_KEY" https://<your site>/api/boards/<id>
```

| File | What it does |
| --- | --- |
| `start.js` | starts the website and connects to the database |
| `gallery/worker.js` | the gallery on Cloudflare: sharing, reports, rate limits and the Pixabay search |
| `gallery/schema.sql` | its database |
| `gallery/wrangler.jsonc` | its settings |
| `rules.js` | what a shared board must look like, for both galleries |
| `server.js` | the Node server: pages, sharing, reports and rate limits |
| `openverse.js` | picture search through [Openverse](https://openverse.org), with the site's own key |
| `setup-search.js` | gets that key |
| `store.js` | keeps shared boards and their pictures in Postgres |
| `public/index.html` | the home page: the way in, and the gallery |
| `public/boards.html` | My boards: everything made in this browser, finished or not |
| `public/studio.html` | the whole board maker |
| `public/draw.js` | draws words and whole boards (and tape, for boards made when there was some), for the board maker and My boards |
| `public/scraps.js` | the papers in the magazine pile: real quotes, portraits, letters, library cards and archive pictures ([sources](SCRAPS.md)), and the tearing and snipping |
| `public/magazine.js` | the magazine pile: made-up magazine pages laid out around free photographs, old covers and cut-out words. The pile itself (dealing, the floor you dig through) is in `studio.html` |
| `public/light.js` | lights the room by the visitor's own clock: dawn, daylight, golden hour, candlelight, moonlight. Add `?light=candle` to an address to see one early |
| `public/site.js` | saves boards in the browser, downloads, search, sharing |
| `public/moods.js` | picture search by mood: other words for each mood, the photo tags it looks for, and what is left out |
| `public/card.jpg`, `public/icon.png` | the picture shown when the link is sent to someone, and the icon in browser tabs and on phone home screens |
| `scene/` | the Blender scripts that made the cathedral backdrop. `room.jpg` and `tall.jpg` are those pictures, blurred and toned down so the board is what you look at |

## Run it

```sh
npm install
ADMIN_KEY=pick-something npm start
```

Then open http://localhost:10000. Without `DATABASE_URL`, shared boards are kept in memory and vanish on restart.

`node --test gallery/worker.test.js` runs the rules of the gallery on Cloudflare, on this computer (first `npm install` in `gallery/`). `npm run deploy` there publishes it.

`node --test server.test.js` runs the gallery rules of the Node server. Set `TEST_DATABASE_URL` to an empty Postgres database to run them there too.

## Settings

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Required in production |
| `ADMIN_KEY` | the owner key, for removing any board. Keep it private |
| `OPENVERSE_ID`, `OPENVERSE_SECRET` | the free picture search key. Without it each visitor gets about 10 searches a day |

The Worker has one secret, `PIXABAY_KEY`, the free key shown on https://pixabay.com/api/docs/ to anyone signed in. To set it, copy the key and run `pbpaste | npx wrangler secret put PIXABAY_KEY` in `gallery/`.

To get the Openverse key, run `OPENVERSE_EMAIL=you@example.com node setup-search.js` and click the link in the email. It saves the key in `.env`, which git ignores. On Render, add both values in the Environment tab.

`render.yaml` sets both up on Render. Render's free Postgres databases expire after 30 days, so move to a paid one before inviting people.
