import { PUZZLES } from './puzzles.js';
import { generate, partition, rng, clueFor, overlaps, sameRect, hint } from './engine.js';
import { PLANTS, plantFor, plantKey, paintIcon } from './flora.js';
import { Scene, still, calm } from './scene.js';
import { sound, play, buzz } from './sound.js';

const $ = (id) => document.getElementById(id);
const SEASONS = Object.keys(PUZZLES);
const title = (s) => s[0].toUpperCase() + s.slice(1);
const KEY = 'troughs-and-beds';

/* Saved progress: { done: {id: ms}, saves: {id: {r: plots, n: notes, ms}}, fresh: {size: seed}, last: id, sound } */
/* ids are season-number, so patches may only ever be added to the end of a season. */
let store = { done: {}, saves: {}, fresh: {}, sound: true };
let stored = false;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { store = { ...store, ...s }; stored = true; } } catch { /* private mode: play on without saving */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* as above */ } };

/* Patches */
const unpack = ([w, h, list]) => ({ w, h, clues: list.map(([x, y, , , pw, ph]) => ({ x, y, n: pw * ph })), plots: list.map(([, , x, y, pw, ph]) => ({ x, y, w: pw, h: ph })) });
const FRESH = { small: [6, 6, 12], medium: [8, 8, 16], large: [10, 12, 16] };
const DAYS = [[9, 9], [6, 6], [6, 7], [7, 7], [7, 8], [8, 8], [8, 9]]; // Sunday first
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seasonNow = () => (nextUp() || 'spring-1').split('-')[0];
function patch(route) {
  let m = route.match(/^(spring|summer|autumn|winter)-(\d+)$/);
  if (m && PUZZLES[m[1]][m[2] - 1]) return { id: route, season: m[1], name: `${title(m[1])} ${m[2]}`, puzzle: unpack(PUZZLES[m[1]][m[2] - 1]) };
  if (route === 'today') {
    const day = dayKey(), [w, h] = DAYS[new Date().getDay()];
    return { id: `today-${day}`, season: SEASONS[new Date().getDate() % 4], name: 'Today’s patch', puzzle: generate(w, h, `day-${day}`) };
  }
  m = route.match(/^fresh-(small|medium|large)$/);
  if (m) {
    const seed = (store.fresh[m[1]] ||= String(Math.random()).slice(2, 10)), [w, h, big] = FRESH[m[1]];
    return { id: route, season: SEASONS[+seed % 4], name: 'Fresh ground', puzzle: generate(w, h, seed, big) };
  }
  return null;
}
const routes = SEASONS.flatMap((s) => PUZZLES[s].map((_, i) => `${s}-${i + 1}`));
const grown = (id) => store.done[id] !== undefined;
// Carry on from the last patch finished, so new patches in an early season never pull anyone back.
const reached = () => (store.last ? routes.indexOf(store.last) : routes.findLastIndex(grown));
const nextUp = (after = reached()) => routes.find((r, i) => i > after && !grown(r)) || routes.find((r) => !grown(r));

/* Home */
const hero = new Scene($('herobed'));
let homeY = 0, grew = null, heroW = 0;
function plantHero() {
  const c = $('herobed'), W = c.clientWidth, S = Math.min(88, Math.max(52, W / 8), c.clientHeight / 4.75);
  if (!W || W === heroW) return;
  heroW = W;
  const w = Math.ceil(W / S) + 2, h = 4, plots = partition(w, h, rng('hero-bed-' + w), 14);
  hero.cover = S; hero.season = seasonNow();
  hero.setPuzzle({ w, h, plots, clues: plots.map((r) => ({ x: r.x, y: r.y, n: r.w * r.h })) });
  hero.sync(plots, performance.now(), null, true);
  hero.tags = 0;
  hero.bloom(performance.now() + 250, { x: w / 2, y: 2 });
}
const look = new IntersectionObserver((seen) => seen.forEach((e) => { if (e.isIntersecting) { look.unobserve(e.target); paintPatch(e.target); } }), { rootMargin: '300px' });
function paintPatch(canvas) {
  const id = canvas.dataset.id, p = patch(id), done = store.done[id] !== undefined;
  still(canvas, p.puzzle, done ? p.puzzle.plots : store.saves[id]?.r || [], done, p.season);
}
// A season shows 12 patches at a time.
const GROUP = 12, shown = {};
function beds(s, next) {
  const all = PUZZLES[s], n = all.filter((_, i) => grown(`${s}-${i + 1}`)).length, groups = Math.ceil(all.length / GROUP);
  const here = (id) => id?.startsWith(s + '-') && Math.floor((id.split('-')[1] - 1) / GROUP);
  const open = [here(grew), shown[s], here(next), Math.floor(all.findLastIndex((_, i) => grown(`${s}-${i + 1}`)) / GROUP)].find((g) => Number.isInteger(g) && g >= 0) ?? 0;
  shown[s] = open;
  const big = all.reduce((a, b) => (b[0] * b[1] > a[0] * a[1] ? b : a));
  const words = n === all.length ? `All ${n} patches in bloom.` : n ? `${n} of ${all.length} patches in bloom.` : `${all.length} patches, ${all[0].slice(0, 2).join(' by ')} up to ${big.slice(0, 2).join(' by ')}.`;
  return `<h2 id="h-${s}">${title(s)}</h2><p>${words}</p><div class="groups" role="group" aria-label="${title(s)} patches">` +
    Array.from({ length: groups }, (_, g) => { const from = g * GROUP + 1, to = Math.min(all.length, from + GROUP - 1), full = all.slice(from - 1, to).every((_, i) => grown(`${s}-${from + i}`));
      return `<button data-season="${s}" data-group="${g}" aria-pressed="${g === open}"${full ? ` aria-label="${from} to ${to}, all in bloom"` : ''}>${from}–${to}${full ? '<canvas width="40" height="40" data-plant="3" aria-hidden="true"></canvas>' : ''}</button>`; }).join('') + '</div><div class="patches">' +
    all.slice(open * GROUP, (open + 1) * GROUP).map((p, k) => { const i = open * GROUP + k + 1, id = `${s}-${i}`;
      return `<a class="patch${id === next ? ' now' : ''}${id === grew ? ' grew' : ''}" href="#${id}" aria-label="${title(s)} ${i}, ${p[0]} by ${p[1]}${grown(id) ? ', in bloom' : ''}"><canvas data-id="${id}" aria-hidden="true"></canvas><span>${i}</span></a>`; }).join('') + '</div>';
}
function watch(root) { root.querySelectorAll('.patch canvas').forEach((c) => look.observe(c)); root.querySelectorAll('.groups canvas').forEach(paintIcon); }
function showHome() {
  const now = seasonNow(), next = nextUp(), count = Object.keys(store.done).filter((k) => routes.includes(k)).length;
  document.title = 'Troughs and Beds';
  dress(now);
  $('home').className = now;
  const started = count || Object.keys(store.saves).length;
  $('carry').textContent = !next ? 'Start again' : started ? `Carry on with ${patch(next).name}` : 'Start planting';
  $('carry').href = '#' + (next || 'spring-1');
  $('daily').textContent = store.done['today-' + dayKey()] !== undefined ? 'Today’s patch, in bloom' : 'Today’s patch';
  $('seasons').innerHTML = SEASONS.map((s) => `<section class="season ${s}" aria-labelledby="h-${s}">${beds(s, next)}</section>`).join('');
  $('play').hidden = true; $('home').hidden = false;
  document.querySelector('.more').className = 'more ' + SEASONS[(SEASONS.indexOf(now) + 1) % 4];
  watch($('seasons'));
  heroW ? hero.poke() : plantHero();
  const back = grew && document.querySelector(`.patch.grew`);
  scrollTo(0, homeY);
  if (back) back.scrollIntoView({ block: 'center' });
  grew = null;
}
function dress(season) {
  document.body.className = season;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}

/* Play */
const board = $('board'), scene = new Scene(board);
let game = null;
function open(route) {
  const p = patch(route);
  if (!p) { location.hash = 'garden'; return; }
  const save = store.saves[p.id], done = store.done[p.id] !== undefined;
  game = { ...p, route, rects: done ? p.puzzle.plots.slice() : save?.r || [], notes: (!done && save?.n) || [], canPlan: p.puzzle.w * p.puzzle.h > 42, ms: save?.ms || 0, tick: performance.now(), undo: [], redo: [], over: done, tip: null };
  document.title = `${p.name}, Troughs and Beds`;
  $('name').textContent = p.name;
  dress(p.season);
  $('home').hidden = true; $('play').hidden = false; $('play').className = p.season;
  hero.stop();
  $('result').hidden = !done; $('working').hidden = false;
  scene.season = p.season;
  buildTray();
  scene.setPuzzle(p.puzzle);
  scene.notes = game.notes;
  setPlan(false);
  document.querySelector('.tools [data-act=plan]').hidden = !game.canPlan;
  scene.sync(game.rects, performance.now(), null, true);
  say(game.route === 'spring-1' && !done ? `Drag across ${p.puzzle.clues[0].n} squares to plant the ${p.puzzle.clues[0].n}.` : '');
  if (done) finish(true);
  else {
    lesson(); refresh();
    if (p.puzzle.w * p.puzzle.h >= 64 && !store.planTip) { store.planTip = true; keep(); say('Bigger patches are easier with notes. Tap Plan to mark lines and squares.'); }
  }
}
function lesson() { if (game.route === 'spring-1' && !game.rects.length && !game.over) { scene.demo = { plot: game.puzzle.plots[0], at: performance.now() }; scene.poke(); } }
const say = (t) => { if ($('say').textContent !== t) $('say').textContent = t; };
function clock() { const now = performance.now(); if (!document.hidden && !game.over) game.ms += Math.min(now - game.tick, 60000); game.tick = now; }

function buildTray() {
  const sizes = [...new Set(game.puzzle.clues.map((c) => c.n))].sort((a, b) => a - b);
  $('tray').innerHTML = sizes.map((n) => `<li data-n="${n}"><canvas width="96" height="96" data-plant="${n}" aria-hidden="true"></canvas><span>${n}</span><i></i></li>`).join('');
  $('tray').querySelectorAll('canvas').forEach(paintIcon);
}
function refresh() {
  const planted = game.rects.map((r) => clueFor(game.puzzle, r)).filter((i) => i !== -1).map((i) => game.puzzle.clues[i].n);
  $('tray').querySelectorAll('li').forEach((li) => {
    const n = +li.dataset.n, left = game.puzzle.clues.filter((c) => c.n === n).length - planted.filter((k) => k === n).length;
    li.className = left ? '' : 'none'; li.lastChild.textContent = left ? `${left} left` : 'done';
    li.setAttribute('aria-label', `${plantFor(n).name}, ${n} squares, ${left} left`);
  });
  const act = (a) => document.querySelector(`.tools [data-act=${a}]`);
  act('undo').disabled = !game.undo.length; act('redo').disabled = !game.redo.length; act('clear').disabled = !game.rects.length && !game.notes.length;
}
const snap = () => ({ rects: game.rects, notes: game.notes });
function change(rects, from, notes = game.notes) {
  clock();
  game.undo.push(snap()); game.redo = []; game.tip = null;
  apply({ rects, notes }, from);
}
function save() {
  if (game.rects.length || game.notes.length) store.saves[game.id] = { r: game.rects, n: game.notes, ms: Math.round(game.ms) };
  else delete store.saves[game.id];
  keep();
}
function apply({ rects, notes }, from) {
  game.rects = rects; game.notes = scene.notes = notes;
  scene.demo = null; scene.flash = null; scene.anchor = null;
  scene.sync(rects, performance.now(), from);
  save(); refresh();
  const { puzzle } = game, good = rects.filter((r) => clueFor(puzzle, r) !== -1), covered = rects.reduce((n, r) => n + r.w * r.h, 0);
  if (good.length === puzzle.clues.length && covered === puzzle.w * puzzle.h) { game.over = true; game.from = from; finish(false); }
  else say(covered === puzzle.w * puzzle.h ? 'The patch is full, but the roped plots don’t match a number yet.' : '');
}
function plantPlot(r, from) {
  const clue = clueFor(game.puzzle, r);
  change([...game.rects.filter((q) => !overlaps(q, r)), r], from);
  if (clue !== -1) { if (!game.over) play.plant(r.w * r.h); buzz(12); } else play.mark();
}
function lift(r) { change(game.rects.filter((q) => q !== r)); play.lift(); buzz(6); }

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function finish(again) {
  const { puzzle, id } = game, mid = game.from ? { x: game.from.x, y: game.from.y } : null;
  game.notes = scene.notes = []; setPlan(false);
  if (!again) { store.done[id] = Math.min(store.done[id] ?? Infinity, Math.round(game.ms)); delete store.saves[id]; if (routes.includes(id)) grew = store.last = id; keep(); }
  const slim = puzzle.plots.filter((r) => Math.min(r.w, r.h) === 1).length, wide = puzzle.plots.length - slim;
  const s = Math.round((again ? store.done[id] : game.ms) / 1000), time = s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} s`;
  $('tally').textContent = `${[slim && plural(slim, 'trough'), wide && plural(wide, 'bed')].filter(Boolean).join(' and ')} planted in ${time}.`;
  const kinds = {}; puzzle.clues.forEach((c) => { const k = plantKey(c.n); kinds[k] = (kinds[k] || 0) + c.n; });
  $('grown').innerHTML = Object.keys(kinds).map((k) => `<li><canvas width="60" height="60" data-plant="${k}" aria-hidden="true"></canvas>${PLANTS[k].name}</li>`).join('');
  $('grown').querySelectorAll('canvas').forEach(paintIcon);
  const next = /^fresh-/.test(game.route) ? game.route : nextUp(routes.indexOf(game.route));
  $('next').textContent = /^fresh-/.test(game.route) ? 'Another patch' : 'Next patch';
  $('next').href = '#' + (next || 'garden');
  scene.bloom(performance.now(), mid, again);
  say('');
  if (!again) { play.bloom(puzzle.clues.length); buzz([15, 60, 15, 60, 30]); }
  const run = game;
  const reveal = () => { if (game !== run || !game.over) return; $('working').hidden = true; $('result').hidden = false; if (!again) $('result').querySelector('h2').focus({ preventScroll: true }); };
  again || calm.matches ? reveal() : setTimeout(reveal, 2300);
}

const ACT = {
  undo() { if (game.over || !game.undo.length) return; game.redo.push(snap()); apply(game.undo.pop()); play.lift(); },
  redo() { if (game.over || !game.redo.length) return; game.undo.push(snap()); apply(game.redo.pop()); play.mark(); },
  plan() { if (game.over || !game.canPlan) return; setPlan(!scene.plan); play.step(scene.plan ? 5 : 3); say(scene.plan ? 'Drag along a line to lay string, or tap a square to drop a pebble.' : ''); },
  // While planning, Clear sweeps up the notes and leaves the plots alone.
  clear() {
    if (game.over || (!game.rects.length && !game.notes.length)) return;
    if (scene.plan && !game.notes.length) { say('No notes to clear. Turn Plan off to clear the plots.'); return; }
    const notesOnly = scene.plan;
    change(notesOnly ? game.rects : [], null, []); play.lift(); say(`${notesOnly ? 'Notes' : 'Patch'} cleared. Undo brings ${notesOnly ? 'them' : 'it'} back.`);
  },
  hint() {
    if (game.over) return;
    const h = hint(game.puzzle, game.rects);
    if (!h) return;
    const now = performance.now();
    if (h.kind === 'wrong') { scene.flash = { ...h.plot, at: now, bad: true }; say('This plot isn’t right. Tap it to lift it.'); scene.poke(); return; }
    const c = game.puzzle.clues[h.clue];
    if (game.tip === h.clue) { plantPlot(h.plot, { x: c.x + 0.5, y: c.y + 0.5 }); return; }
    game.tip = h.clue; scene.demo = null;
    scene.flash = { x: c.x, y: c.y, w: 1, h: 1, at: now };
    say(`Only one plot fits this ${c.n}. Tap Hint again to plant it.`); scene.poke();
  },
  again() { delete store.saves[game.id]; const id = game.id, best = store.done[id]; delete store.done[id]; open(game.route); if (best !== undefined) store.done[id] = best; if (!$('board').matches(':focus')) board.focus({ preventScroll: true }); },
  help() { $('help').showModal(); drawLesson(); },
  sound() { sound.on = store.sound = !store.sound; keep(); showSound(); if (sound.on) play.plant(4); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]();
  const t = e.target.closest('[data-group]');
  if (t) { const { season, group } = t.dataset, box = t.closest('section'); shown[season] = +group; box.innerHTML = beds(season, nextUp()); watch(box); box.querySelector(`[data-group="${group}"]`).focus({ preventScroll: true }); }
  const a = e.target.closest('a[href^="#"]');
  // "Another patch" keeps the same address, so it needs new soil by hand.
  if (a?.id === 'next' && game && /^fresh-/.test(game.route)) { e.preventDefault(); const k = game.route.slice(6); delete store.fresh[k]; delete store.done[game.id]; keep(); open(game.route); }
});
function showSound() { document.querySelectorAll('[data-act=sound]').forEach((b) => { b.setAttribute('aria-pressed', store.sound); b.querySelector('use').setAttribute('href', store.sound ? '#i-on' : '#i-off'); }); }
function drawLesson() {
  const c = $('lesson'), plots = [{ x: 0, y: 0, w: 3, h: 2 }, { x: 3, y: 0, w: 1, h: 3 }, { x: 4, y: 0, w: 3, h: 3 }, { x: 0, y: 2, w: 3, h: 1 }];
  const s = new Scene(c, { still: true });
  s.setPuzzle({ w: 7, h: 3, plots, clues: [{ x: 1, y: 1, n: 6 }, { x: 3, y: 1, n: 3 }, { x: 5, y: 1, n: 9 }, { x: 2, y: 2, n: 3 }] });
  s.sync([plots[0], plots[1], plots[2]], 0, null, true); s.draw(performance.now());
}

/* Planning notes. They never count towards finishing a patch. */
function setPlan(on) {
  scene.plan = on; scene.anchor = null; scene.stroke = null;
  document.querySelector('.tools [data-act=plan]').setAttribute('aria-pressed', on);
  scene.poke();
}
const toggle = (list, k) => (list.includes(k) ? list.filter((q) => q !== k) : [...list, k]);
function pebble(c) {
  if (plotAt(c) || game.puzzle.clues.some((q) => q.x === c.x && q.y === c.y)) { say('Pebbles go on empty squares.'); return; }
  change(game.rects, null, toggle(game.notes, `s${c.x},${c.y}`)); play.mark(); buzz(6);
}
// The line between two neighbouring grid corners; the outer edge needs no string.
function segment(a, b) {
  const { w, h } = game.puzzle, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  if (a.y === b.y) return y > 0 && y < h ? `h${x},${y}` : null;
  return x > 0 && x < w ? `v${x},${y}` : null;
}
const spot = (e) => { const b = board.getBoundingClientRect(); return scene.cellAt(e.clientX - b.left, e.clientY - b.top); };
const corner = (c) => ({ x: Math.min(game.puzzle.w, Math.max(0, Math.round(c.x))), y: Math.min(game.puzzle.h, Math.max(0, Math.round(c.y))) });
// Follow the finger from grid corner to grid corner, unpicking if it goes back.
function pull(to) {
  const { path } = drag;
  for (let at = path.at(-1); at.x !== to.x || at.y !== to.y; at = path.at(-1)) {
    const dx = to.x - at.x, dy = to.y - at.y, next = Math.abs(dx) >= Math.abs(dy) ? { x: at.x + Math.sign(dx), y: at.y } : { x: at.x, y: at.y + Math.sign(dy) };
    const back = path.at(-2);
    if (back && back.x === next.x && back.y === next.y) path.pop(); else path.push(next);
    play.step(Math.min(8, path.length)); buzz(4);
  }
  lay(path.slice(1).map((p, i) => segment(path[i], p)));
}
function lay(segs) {
  segs = [...new Set(segs.filter(Boolean))];
  scene.stroke = segs.length ? { segs, erase: game.notes.includes(segs[0]) } : null; scene.poke();
}
function tie() {
  const s = scene.stroke; scene.stroke = null; scene.poke();
  if (!s) return;
  change(game.rects, null, s.erase ? game.notes.filter((k) => !s.segs.includes(k)) : [...new Set([...game.notes, ...s.segs])]);
  play.mark(); buzz(10);
}

/* Touch, mouse and pen. A drag draws; a tap sets a corner or lifts a plot. */
let drag = null, edge = null;
const cell = (e, clampIt) => {
  const b = board.getBoundingClientRect(), c = scene.cellAt(e.clientX - b.left, e.clientY - b.top), { w, h } = game.puzzle;
  if (!clampIt && !c.inside) return null;
  return { x: Math.min(w - 1, Math.max(0, Math.floor(c.x))), y: Math.min(h - 1, Math.max(0, Math.floor(c.y))) };
};
const span = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });
const plotAt = (c) => game.rects.find((r) => c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h);
// If a drag leaves a plot from one of its corners, stretch that plot instead of starting afresh.
function stretch(plot, from, to) {
  const { x, y, w, h } = plot, r = x + w - 1, b = y + h - 1;
  if ((from.x !== x && from.x !== r) || (from.y !== y && from.y !== b)) return null;
  if (to.x >= x && to.x <= r && to.y >= y && to.y <= b) return null;
  const far = (v, lo, hi, t) => (lo === hi ? lo : v === lo ? (t <= lo ? hi : null) : t >= hi ? lo : null);
  const ax = far(from.x, x, r, to.x), ay = far(from.y, y, b, to.y);
  return ax === null || ay === null ? null : { x: ax, y: ay };
}
function showDrag(a, b) {
  const r = span(a, b), n = r.w * r.h, last = scene.preview;
  if (last && sameRect(last, r)) return;
  scene.preview = r; scene.poke();
  if (last) { play.step(n); buzz(4); }
  const fits = clueFor(game.puzzle, r) !== -1, tip = $('count');
  tip.className = fits ? 'fits' : ''; tip.hidden = false;
  tip.firstChild.textContent = n; tip.lastChild.textContent = fits ? plantFor(n).name : `${r.w} by ${r.h}`;
  const [x0, y0] = scene.at(r.x, r.y), [x1] = scene.at(r.x + r.w, r.y), tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.transform = `translate(${Math.min(scene.W - tw - 6, Math.max(6, (x0 + x1 - tw) / 2))}px, ${Math.max(0, y0 - th - 7)}px)`;
}
function endDrag() { drag = null; scene.preview = null; scene.stroke = null; $('count').hidden = true; scene.poke(); }

board.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  if (game.over) { edge = { x: e.clientX }; return; }
  if (drag) { cancelDrag(); return; } // a second finger calls the first one off
  const c = cell(e);
  if (!c) return;
  scene.cursor = null; scene.demo = null;
  drag = { id: e.pointerId, start: c, from: c, moved: false, plot: plotAt(c), x: e.clientX, y: e.clientY };
  try { board.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (scene.plan) { drag.origin = spot(e); drag.path = [corner(drag.origin)]; return; }
  if (!drag.plot && !scene.anchor) showDrag(c, c);
});
board.addEventListener('pointermove', (e) => {
  if (game?.over) { if (e.pointerType === 'mouse' || edge) { const b = board.getBoundingClientRect(); scene.ruffle(e.clientX - b.left, e.clientY - b.top, edge ? e.clientX - edge.x : e.movementX); if (edge) edge.x = e.clientX; } return; }
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.path) {
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < Math.min(14, scene.S * 0.35)) return;
    drag.moved = true;
    const at = spot(e), o = drag.origin;
    pull(corner(at));
    // A short stroke that stays near one corner still means the line it runs along.
    if (drag.path.length === 1) {
      const mx = (at.x + o.x) / 2, my = (at.y + o.y) / 2, p = drag.path[0], across = Math.abs(at.x - o.x) > Math.abs(at.y - o.y);
      lay([segment(p, across ? { x: p.x + (mx > p.x ? 1 : -1), y: p.y } : { x: p.x, y: p.y + (my > p.y ? 1 : -1) })]);
    }
    return;
  }
  const c = cell(e, true);
  if (!drag.moved) {
    // Ignore the wobble of a tap that lands on a line between squares.
    if ((c.x === drag.start.x && c.y === drag.start.y) || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < Math.min(14, scene.S * 0.35)) return;
    drag.moved = true; scene.anchor = null; scene.flash = null;
    const pull = drag.plot && stretch(drag.plot, drag.start, c);
    if (pull) { drag.from = pull; scene.sync(game.rects.filter((r) => r !== drag.plot)); }
  }
  showDrag(drag.from, c);
});
function cancelDrag() { const pulled = drag?.from !== drag?.start; endDrag(); if (pulled) scene.sync(game.rects); }
board.addEventListener('pointerup', (e) => {
  edge = null;
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.path) { const { moved, start } = drag; if (moved) tie(); endDrag(); if (!moved) pebble(start); return; }
  const { moved, from, start, plot } = drag, c = cell(e, true), r = moved && scene.preview;
  if (moved) {
    endDrag();
    if (r.w * r.h > 1) plantPlot(r, { x: c.x + 0.5, y: c.y + 0.5 }); else if (from !== start) scene.sync(game.rects);
    return;
  }
  endDrag(); tap(start, plot);
});
board.addEventListener('pointercancel', () => { edge = null; if (drag) cancelDrag(); });
function tap(c, plot) {
  const a = scene.anchor;
  if (a) {
    scene.anchor = null;
    if (a.x === c.x && a.y === c.y) { scene.poke(); say(''); return; }
    plantPlot(span(a, c), { x: c.x + 0.5, y: c.y + 0.5 });
  } else if (plot) lift(plot);
  else { scene.anchor = c; scene.poke(); play.step(1); say('Now tap the opposite corner, or drag to draw.'); }
}

/* Keyboard */
board.addEventListener('keydown', (e) => {
  if (!game || game.over) return;
  const k = e.key, move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k], { w, h, clues } = game.puzzle;
  if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? ACT.redo() : ACT.undo(); return; }
  if (k.toLowerCase() === 'p' && game.canPlan) { e.preventDefault(); ACT.plan(); return; }
  if (scene.plan && scene.cursor && move && e.shiftKey) {
    e.preventDefault(); const { x, y } = scene.cursor, a = { x: x + (move[0] > 0 ? 1 : 0), y: y + (move[1] > 0 ? 1 : 0) }, seg = segment(a, move[0] ? { x: a.x, y: a.y + 1 } : { x: a.x + 1, y: a.y });
    if (seg) { change(game.rects, null, toggle(game.notes, seg)); play.mark(); say(game.notes.includes(seg) ? 'String laid.' : 'String lifted.'); }
    return;
  }
  if (scene.plan && scene.cursor && (k === 'Enter' || k === ' ')) { e.preventDefault(); pebble(scene.cursor); return; }
  if (move) {
    e.preventDefault(); scene.demo = null;
    const c = scene.cursor || { x: 0, y: 0 };
    scene.cursor = scene.cursor ? { x: Math.min(w - 1, Math.max(0, c.x + move[0])), y: Math.min(h - 1, Math.max(0, c.y + move[1])) } : c;
    if (scene.anchor) showDrag(scene.anchor, scene.cursor);
    const q = scene.cursor, n = clues.find((t) => t.x === q.x && t.y === q.y);
    say(`Row ${q.y + 1}, column ${q.x + 1}${n ? `, number ${n.n}` : ''}${plotAt(q) ? ', planted' : ''}${game.notes.includes(`s${q.x},${q.y}`) ? ', pebble' : ''}${scene.anchor ? `, ${scene.preview.w * scene.preview.h} squares` : ''}`);
    scene.poke();
  } else if ((k === 'Enter' || k === ' ') && scene.cursor) {
    e.preventDefault(); const c = scene.cursor, a = scene.anchor;
    if (a) { scene.preview = null; $('count').hidden = true; } 
    tap(c, a ? null : plotAt(c));
  } else if ((k === 'Delete' || k === 'Backspace') && scene.cursor) { e.preventDefault(); const p = plotAt(scene.cursor); if (p) lift(p); }
  else if (k === 'Escape') { scene.anchor = null; endDrag(); say(''); }
});

/* Garden on the home screen */
$('herobed').addEventListener('pointermove', (e) => { const b = $('herobed').getBoundingClientRect(); hero.ruffle(e.clientX - b.left, e.clientY - b.top, e.movementX); });
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const d = $('help'), outside = (e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let down = false; d.addEventListener('pointerdown', (e) => { down = outside(e); }); d.addEventListener('pointerup', (e) => { if (down && outside(e)) d.close(); });
}

function route() {
  const name = location.hash.slice(1);
  if (!$('home').hidden) homeY = scrollY;
  if (game && !game.over) { clock(); save(); }
  if (drag) endDrag();
  if (patch(name)) open(name); else { game = null; scene.stop(); showHome(); }
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (game) clock(); if (!document.hidden) { scene.puzzle && game && scene.poke(); if (!$('home').hidden) hero.poke(); } });
new ResizeObserver(() => { if (game) scene.resize(); }).observe(board);
let settle; addEventListener('resize', () => { clearTimeout(settle); settle = setTimeout(() => { if (!$('home').hidden) { plantHero(); document.querySelectorAll('.patch canvas').forEach((c) => look.observe(c)); } }, 200); });

$('plants').innerHTML = Object.entries(PLANTS).map(([n, p]) => `<li><canvas width="192" height="312" data-plant="${n}" data-stem="1" aria-hidden="true"></canvas><b>${n}${n === '14' ? '+' : ''}</b>${p.name}</li>`).join('');
$('plants').querySelectorAll('canvas').forEach(paintIcon);

function start(old) {
  if (!stored && old?.store) store = { ...store, ...old.store };
  sound.on = store.sound; showSound(); route();
  document.fonts?.load('700 20px "Albert Sans"').then(() => { if (game) scene.poke(); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ store }));
hot?.ready ? hot.ready(start) : start(hot?.data);
export const debug = { scene, hero, get game() { return game; } };
