# Vision board studio

Cut pictures out with scissors and arrange them on a board. Plain HTML, CSS and JavaScript: no build step.

- `index.html`: the whole app
- `site.js`: website mode. Saves boards in the browser (IndexedDB), downloads, and picture search through [Openverse](https://openverse.org)
- `room.jpg`, `tall.jpg`, `paper.jpg`: the cathedral backdrop (wide and phone) and paper grain
- `scene/`: the Blender scripts that made the backdrop

## Run it

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy on Render

`render.yaml` describes a static site that publishes this folder.

Boards live only in the browser they were made in. Clearing that browser's site data deletes them, so save a JPEG or PDF of anything you want to keep.
