# Troughs and Beds

A Shikaku puzzle game with a garden theme. Plain HTML, CSS and JavaScript modules, no build step.

- Play locally: `python3 -m http.server 8437`, then open http://127.0.0.1:8437
- Host it: upload `index.html`, `css/` and `js/` to any static host.
- Rebuild the 48 patches: `node tools/build-puzzles.mjs`. This replaces every puzzle, and saved progress is stored by patch number.

`js/engine.js` generator, solver and hints. `js/flora.js` the plants and which plot size grows which. `js/scene.js` board and garden drawing. `js/app.js` screens, touch and saving.
