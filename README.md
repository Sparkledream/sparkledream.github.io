# Vision board studio

Cut pictures out with scissors and arrange them on a board. Plain HTML, CSS and JavaScript: no build step.

- `/` is the gallery: a wall of boards people have shared
- `/studio` is the board maker. Boards stay in the visitor's own browser until they choose to share one
- `/review` is where the owner approves or hides shared boards, using the review key

Nothing appears in the gallery until it is approved. Three reports from different people send a board back to review, and whoever shared a board can remove it from the same browser.

| File | What it does |
| --- | --- |
| `start.js` | starts the website and connects to the database |
| `server.js` | pages, sharing, review and rate limits |
| `store.js` | keeps shared boards and their pictures in Postgres |
| `public/studio.html` | the whole board maker |
| `public/site.js` | saves boards in the browser, downloads, search through [Openverse](https://openverse.org), sharing |
| `scene/` | the Blender scripts that made the cathedral backdrop |

## Run it

```sh
npm install
ADMIN_KEY=pick-something npm start
```

Then open http://localhost:10000. Without `DATABASE_URL`, shared boards are kept in memory and vanish on restart.

`npm test` runs the gallery rules. Set `TEST_DATABASE_URL` to an empty Postgres database to run them there too.

## Settings

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Required in production |
| `ADMIN_KEY` | the review key for `/review`. Keep it private |

`render.yaml` sets both up on Render. Render's free Postgres databases expire after 30 days, so move to a paid one before inviting people.
