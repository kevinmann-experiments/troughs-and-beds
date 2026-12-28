# Troughs and Beds

A Shikaku puzzle game with a garden theme. Plain HTML, CSS and JavaScript modules, no build step.

- Play locally: `python3 -m http.server 8437`, then open http://127.0.0.1:8437
- Host it: upload `index.html`, `site.webmanifest`, `css/`, `js/` and `img/` to any static host, and change the preview addresses in `index.html`.
- Add patches: raise `GROUPS` in `tools/build-puzzles.mjs` and run it with Node. It only adds to the end of each season. Progress is saved by season and number, so never reorder or remove patches.

`js/pipes.js` the Veg troughs (Slitherlink) generator, solver and hints, with `tools/build-pipework.mjs` to add patches. `js/engine.js` generator, solver and hints. `js/flora.js` the plants and which plot size grows which. `js/scene.js` board and garden drawing. `js/app.js` screens, touch and saving.
