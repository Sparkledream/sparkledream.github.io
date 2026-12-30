# Vision board studio

Cut pictures out with scissors and arrange them on a board. Plain HTML, CSS and JavaScript: no build step.

- `/` is the gallery: your own saved board, if this browser has one, above a wall of boards people have shared
- `/studio` is the board maker. Boards stay in the visitor's own browser until they choose to share one

Boards appear in the gallery as soon as they are shared. Three reports from different people take a board down, and whoever shared a board can remove it from the same browser.

The owner can remove any board with the owner key. The board's id is the last part of its picture's address, `/board/<id>`:

```sh
curl -X DELETE -H "Authorization: Bearer $ADMIN_KEY" https://<your site>/api/boards/<id>
```

| File | What it does |
| --- | --- |
| `start.js` | starts the website and connects to the database |
| `server.js` | pages, sharing, reports and rate limits |
| `store.js` | keeps shared boards and their pictures in Postgres |
| `public/studio.html` | the whole board maker |
| `public/draw.js` | draws words, tape and whole boards, for both the board maker and the home page |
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
| `ADMIN_KEY` | the owner key, for removing any board. Keep it private |

`render.yaml` sets both up on Render. Render's free Postgres databases expire after 30 days, so move to a paid one before inviting people.
