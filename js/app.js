import { PUZZLES } from './puzzles.js';
import { generate, partition, rng, clueFor, overlaps, sameRect, hint } from './engine.js';
import { PLANTS, plantFor, plantKey, paintIcon } from './flora.js';
import { Scene, still, stillPipes, demoPipes, calm } from './scene.js';
import { PIPES, PIPE_SEASONS } from './pipework.js';
import { unpackPipes, makePipes, checkPipes, routeOf, watered, hintPipes } from './pipes.js';
import { sound, play, buzz } from './sound.js';

const $ = (id) => document.getElementById(id);
const SEASONS = Object.keys(PUZZLES);
const title = (s) => s[0].toUpperCase() + s.slice(1);
const KEY = 'troughs-and-beds';

/* Saved progress: { done: {id: ms}, saves: {id: {r: plots, n: notes, ms}}, fresh: {size: seed}, freshDone: count, last: id, sound } */
/* For rosettes: own and ownBig count patches finished without a hint, dayGames and both note a bed and a pipe patch on one day,
   freshSizes the fresh sizes finished, rosettes the ones already shown to the player. A save carries h: 1 once Hint was used. */
/* Troughs saves { l: lines, ms } under ring-number and run-number. */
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
  let m = route.match(/^(ring|run)-(\d+)$/);
  const place = m && PIPES[m[1]][m[2] - 1] && pipePlace(m[2]);
  if (place) return { id: route, season: 'pipes', pipes: true, kind: m[1], name: `${title(place[0])} ${m[1]} ${place[1]}`, puzzle: unpackPipes(PIPES[m[1]][m[2] - 1]) };
  m = route.match(/^(spring|summer|autumn|winter)-(\d+)$/);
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
let grew = null, heroW = 0, jump = null;
const homeY = {}, PAGES = { beds: 'Flower beds', troughs: 'Veg troughs', stats: 'Your garden' };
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
  if (p.pipes) { const lines = done ? allPipe(p.puzzle) : store.saves[id]?.l || {}; stillPipes(canvas, p.puzzle, { lines, ends: p.puzzle.ends, nums: [] }, done ? watered(p.puzzle) : null); return; }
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
      return `<a class="patch${id === next ? ' now' : ''}${id === grew ? ' grew' : ''}" href="#${id}" aria-label="${title(s)} ${i}, ${p[0]} by ${p[1]}${grown(id) ? ', in bloom' : ''}${starred(id) ? ', star for no help' : ''}"><canvas data-id="${id}" aria-hidden="true"></canvas><span>${i}${starred(id) ? STAR : ''}</span></a>`; }).join('') + '</div>';
}
// Troughs: rings and runs each have four seasons. A patch is saved as ring-7 or run-31; PIPE_SEASONS says where it is shown.
const KINDS = ['ring', 'run'];
const pipeIds = KINDS.flatMap((k) => SEASONS.flatMap((s) => PIPE_SEASONS[s].map((n) => `${k}-${n}`)));
const pipePlace = (n) => { for (const s of SEASONS) { const i = PIPE_SEASONS[s].indexOf(+n); if (i >= 0) return [s, i + 1]; } return null; };
const allPipe = (puzzle) => Object.fromEntries([...puzzle.solution].map((k) => [k, 1]));
function pipeBeds() {
  if (grew && pipeIds.includes(grew)) shown.kind = grew.split('-')[0];
  const kind = (shown.kind ||= (pipeIds.find((id) => !grown(id)) || 'ring-1').split('-')[0]), of = (k) => `${pipeIds.filter((id) => id.startsWith(k) && grown(id)).length} of ${PIPE_SEASONS.spring.length + PIPE_SEASONS.summer.length + PIPE_SEASONS.autumn.length + PIPE_SEASONS.winter.length}`;
  return `<section class="season pipes" aria-labelledby="h-pipes"><h2 id="h-pipes">Rings and runs</h2><p>Lay the watering pipe along the lines. Each number counts the sides of its square that the pipe runs along. A ring closes on itself. A run goes from the tap to the water butt.</p><div class="groups kinds" role="group" aria-label="Kind of patch">` +
    KINDS.map((k) => `<button data-kind="${k}" aria-pressed="${k === kind}">${title(k)}s<small>${of(k)}</small></button>`).join('') + '</div></section>' +
    SEASONS.map((s) => { const list = PIPE_SEASONS[s], ids = list.map((n) => `${kind}-${n}`), n = ids.filter(grown).length, groups = Math.ceil(list.length / GROUP), key = `${kind}/${s}`;
      const at = grew && ids.includes(grew) ? ids.indexOf(grew) : shown[key] !== undefined ? shown[key] * GROUP : Math.max(0, ids.findIndex((id) => !grown(id))), open = shown[key] = Math.floor(at / GROUP);
      const a = PIPES[kind][list[0] - 1], z = PIPES[kind][list.at(-1) - 1], words = n === list.length ? `All ${n} patches watered.` : n ? `${n} of ${list.length} patches watered.` : `${list.length} patches, ${a[0]} by ${a[1]} up to ${z[0]} by ${z[1]}.`;
      return `<section class="season ${s}" aria-labelledby="h-${kind}-${s}"><h2 id="h-${kind}-${s}">${title(s)}</h2><p>${words}</p>` +
        (groups > 1 ? `<div class="groups" role="group" aria-label="${title(s)} ${kind}s">` + Array.from({ length: groups }, (_, g) => { const from = g * GROUP + 1, to = Math.min(list.length, from + GROUP - 1), full = ids.slice(from - 1, to).every(grown);
          return `<button data-pgroup="${key}:${g}" aria-pressed="${g === open}"${full ? ` aria-label="${from} to ${to}, all watered"` : ''}>${from}–${to}${full ? '<canvas width="40" height="40" data-plant="3" aria-hidden="true"></canvas>' : ''}</button>`; }).join('') + '</div>' : '') +
        '<div class="patches">' + ids.slice(open * GROUP, (open + 1) * GROUP).map((id, j) => { const i = open * GROUP + j + 1, p = PIPES[kind][list[i - 1] - 1];
          return `<a class="patch${id === grew ? ' grew' : ''}" href="#${id}" aria-label="${title(s)} ${kind} ${i}, ${p[0]} by ${p[1]}${grown(id) ? ', watered' : ''}${starred(id) ? ', star for no help' : ''}"><canvas data-id="${id}" aria-hidden="true"></canvas><span>${i}${starred(id) ? STAR : ''}</span></a>`; }).join('') + '</div></section>'; }).join('');
}
function watch(root) { root.querySelectorAll('.patch canvas').forEach((c) => look.observe(c)); root.querySelectorAll('.groups canvas').forEach(paintIcon); }
function showHome(page = 'menu', returning = false) {
  const now = seasonNow(), next = nextUp(), count = Object.keys(store.done).filter((k) => routes.includes(k)).length;
  document.title = page === 'menu' ? 'Troughs and Beds' : `${PAGES[page]}, Troughs and Beds`;
  const ground = page === 'beds' ? 'spring' : page === 'troughs' ? 'pipes' : now;
  dress(ground);
  $('home').className = ground; $('home').dataset.page = page; $('page-name').textContent = PAGES[page] || '';
  $('carry').textContent = carryOn(next);
  $('carry').href = '#' + (next || 'spring-1');
  $('seasons').innerHTML = SEASONS.map((s) => `<section class="season ${s}" aria-labelledby="h-${s}">${beds(s, next)}</section>`).join('');
  $('play').hidden = true; $('home').hidden = false;
  document.querySelector('.more').className = 'more ' + SEASONS[(SEASONS.indexOf(now) + 1) % 4];
  $('pipes-home').innerHTML = pipeBeds();
  watch($('seasons')); watch($('pipes-home'));
  $('games').innerHTML = gamesHTML(); $('stats').innerHTML = statsHTML();
  document.querySelectorAll('#games canvas[data-cover]').forEach(paintCover); document.querySelectorAll('#games canvas[data-plant], #stats canvas').forEach(paintIcon);
  if (page !== 'menu') hero.stop(); else if (heroW) hero.poke(); else plantHero();
  const back = grew && document.querySelector(`.patch.grew`);
  scrollTo(0, (returning && homeY[page]) || 0);
  if (back) back.scrollIntoView({ block: 'center' });
  if (jump) land(false);
  grew = null;
}
const carryOn = (next) => (!next ? 'Start again' : routes.some(grown) || Object.keys(store.saves).length ? `Carry on with ${patch(next).name}` : 'Start planting');
/* The main menu's game cards */
function paintCover(c) {
  const p = patch(c.dataset.cover);
  if (p.pipes) { stillPipes(c, p.puzzle, { lines: allPipe(p.puzzle), ends: p.puzzle.ends, nums: [] }, watered(p.puzzle)); return; }
  const done = c.dataset.cover !== 'today' || grown(p.id);
  still(c, p.puzzle, done ? p.puzzle.plots : [], done, p.season);
}
function gamesHTML() {
  const t = tally(), card = (href, cls, art, name, words, note) => `<a class="game ${cls}" href="#${href}">${art}<h3>${name}</h3><p>${words}</p><small>${note}</small></a>`, cover = (id) => `<canvas data-cover="${id}" aria-hidden="true"></canvas>`;
  return '<h2 id="h-games">Choose a game</h2><div class="games">' +
    card('beds', 'beds', cover('spring-12'), 'Flower beds', 'Fence the patch into plots. Each number is the size of its plot.', t.beds.length ? `${t.beds.length} of ${routes.length} in bloom` : `${routes.length} patches`) +
    card('troughs', 'troughs', cover('ring-8'), 'Veg troughs', 'Lay one watering pipe through the trough and the vegetables grow. Each number counts the sides it runs along.', t.pipes.length ? `${t.pipes.length} of ${pipeIds.length} laid` : `${pipeIds.length} patches`) +
    card('today', 'today', cover('today'), 'Today’s patch', 'A new flower bed every day.', grown('today-' + dayKey()) ? `In bloom. ${plural(t.streak, 'day')} in a row` : t.streak ? `${plural(t.streak, 'day')} in a row so far` : 'Not planted yet') +
    card('stats', 'stats', '<canvas width="192" height="192" data-plant="9" aria-hidden="true"></canvas>', 'Your garden', 'Your rosettes and numbers: patches, time, streaks and favourite flowers.', (() => { const R = rosettes(t), n = R.filter((r) => r.got).length, next = nearest(R); return `${n} of ${R.length} rosettes.${next ? ` Next: ${next.name}${next.need > 1 ? `, ${next.have} of ${next.need}` : ''}` : ''}`; })()) + '</div>';
}
/* Rosettes: rewards worked out from the stats, so earlier progress counts. Ids are saved, so never rename one. */
function rosettes(t = tally()) {
  const R = [], add = (id, name, what, have, need, tone, plant) => R.push({ id, name, what, have: Math.min(have, need), need, got: have >= need, tone, plant });
  const TONE = { spring: '#d9578c', summer: '#dc9a14', autumn: '#c8572b', winter: '#5b76d6' }, B = '#b0683a', S = '#8f9aa5', G = '#d5a11c', PIPE = '#1b8fa6', LEAF = '#2f8a5b', RED = '#c8372f';
  add('first', 'First bloom', 'Finish any patch', t.total, 1, RED, 3);
  SEASONS.forEach((s, i) => { const n = t.beds.filter((id) => id.startsWith(s)).length, all = PUZZLES[s].length;
    add(s + '-12', `${title(s)} dozen`, `Finish 12 ${title(s)} patches`, n, 12, TONE[s], [4, 9, 12, 2][i]); add(s + '-all', `${title(s)} in full`, `Finish all ${all} ${title(s)} patches`, n, all, TONE[s], [5, 8, 10, 14][i]); });
  add('seasons', 'All year round', 'Finish every patch in all four seasons', t.beds.length, routes.length, G, 9);
  const rings = t.pipes.filter((id) => id.startsWith('ring')).length, runs = t.pipes.length - rings;
  add('ring-1', 'First ring', 'Lay a ring of pipe', rings, 1, PIPE, 7); add('run-1', 'First run', 'Lay a run of pipe', runs, 1, PIPE, 6);
  add('ring-all', 'Ring master', `Lay all ${PIPES.ring.length} rings`, rings, PIPES.ring.length, G, 7); add('run-all', 'Long run', `Lay all ${PIPES.run.length} runs`, runs, PIPES.run.length, G, 6);
  for (const [n, tone, name] of [[3, B, 'Three in a row'], [7, S, 'A full week'], [14, G, 'A fortnight'], [30, '#7a5cc4', 'A month of mornings']]) add('streak-' + n, name, `Finish ${n} daily patches in a row`, t.best, n, tone, 3);
  for (const [n, tone, name] of [[10, B, 'Regular'], [50, S, 'Old hand'], [100, G, 'Part of the garden']]) add('daily-' + n, name, `Finish ${n} daily patches`, t.days.length, n, tone, 2);
  add('flowers', 'One of everything', `Grow all ${Object.keys(PLANTS).length} kinds of flower`, Object.keys(t.flowers).length, Object.keys(PLANTS).length, LEAF, 12);
  for (const [n, tone, name] of [[100, B, 'Green fingers'], [500, S, 'Head gardener'], [1000, G, 'Master gardener']]) add('plots-' + n, name, `Plant ${n} plots`, t.plots, n, tone, 8);
  add('own', 'All my own work', 'Finish a patch without a hint', store.own || 0, 1, LEAF, 4);
  add('own-big', 'No help needed', 'Finish a patch of 100 squares or more without a hint', store.ownBig || 0, 1, G, 10);
  const quick = [...t.beds, ...t.pipes].some((id) => { const [k, i] = id.split('-'), z = (PUZZLES[k] || PIPES[k])[i - 1]; return z[0] * z[1] >= 36 && store.done[id] < 60000; });
  add('quick', 'Quick hands', 'Finish a patch of 36 squares or more in under a minute', +quick, 1, RED, 5);
  add('both', 'Spade and spanner', 'Finish a flower bed and a veg trough on the same day', store.both ? 1 : 0, 1, PIPE, 8);
  // Added later; ids are saved, so never rename them.
  SEASONS.forEach((s) => { const ids = KINDS.flatMap((k) => PIPE_SEASONS[s].map((n) => `${k}-${n}`)); add('pipes-' + s, `${title(s)} harvest`, `Lay every ${title(s)} ring and run`, ids.filter(grown).length, ids.length, TONE[s], { spring: 105, summer: 103, autumn: 104, winter: 101 }[s]); });
  for (const [n, tone, name] of [[10, B, 'Kitchen garden'], [50, S, 'Market gardener']]) add('veg-' + n, name, `Finish ${n} veg troughs`, t.pipes.length, n, tone, 102);
  for (const [n, tone, name] of [[1000, S, 'Plumbed in'], [5000, G, 'Mains supply']]) add('pipe-' + n, name, `Lay ${n} lengths of pipe`, t.pipe, n, tone, 6);
  for (const [n, tone, name] of [[50, B, 'Half a hundred'], [200, S, 'Two hundred up']]) add('total-' + n, name, `Finish ${n} patches of any kind`, t.total, n, tone, 10);
  for (const [n, tone, name] of [[1, B, 'An afternoon outdoors'], [5, S, 'Out till dusk']]) add('hours-' + n, name, `Spend ${n === 1 ? 'an hour' : n + ' hours'} on finished patches`, Math.floor(t.ms / 60000), n * 60, tone, 14);
  for (const [n, tone, name] of [[10, S, 'Self-taught'], [50, G, 'Nobody’s apprentice']]) add('own-' + n, name, `Finish ${n} patches without a hint`, store.own || 0, n, tone, 4);
  add('long-20', 'Worth the wait', 'Finish a patch that took you 20 minutes or more', (longest(t)?.ms || 0) >= 1200000 ? 1 : 0, 1, '#7a5cc4', 107);
  add('all', 'The whole garden', 'Finish every flower bed and every veg trough', t.beds.length + t.pipes.length, routes.length + pipeIds.length, G, 9);
  add('fresh', 'Fresh air', 'Finish a small, a medium and a large fresh patch', Object.keys(store.freshSizes || {}).length, 3, LEAF, 14);
  return R;
}
const ribbon = (r, px = 88) => `<span class="rosette${r.got ? '' : ' locked'}" style="--tone:${r.tone}"><canvas width="${px}" height="${px}" data-plant="${r.plant}" aria-hidden="true"></canvas></span>`;
// The unearned rosette that is closest to being earned.
const nearest = (R) => R.filter((r) => !r.got).sort((a, b) => b.have / b.need - a.have / a.need || a.need - b.need)[0];
// Called on a first-time finish, before saving.
// The longest any finished patch has taken, kept with its name so a quicker replay doesn't lose it.
function slowest() { const ms = Math.round(game.ms); if (!(store.long?.ms >= ms)) store.long = { name: $('name').textContent, ms }; }
function longest(t = tally()) {
  const id = [...t.beds, ...t.pipes].reduce((a, k) => (a === null || store.done[k] > store.done[a] ? k : a), null), old = id ? { name: patch(id).name, ms: store.done[id] } : null;
  return store.long && !(old?.ms > store.long.ms) ? store.long : old;
}
// A star marks a patch finished without Hint or Check. Once earned it stays, even if the patch is replayed with help.
const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.100 1.100-6.500L2.600 9.500l6.500-.900z"/></svg>';
const starred = (id) => !!store.stars?.[id] && grown(id);
function credit() {
  const day = dayKey(), today = store.dayGames?.day === day ? store.dayGames : (store.dayGames = { day });
  if (!game.hinted) { (store.stars ||= {})[game.id] = 1; store.own = (store.own || 0) + 1; if (game.puzzle.w * game.puzzle.h >= 100) store.ownBig = (store.ownBig || 0) + 1; }
  today[game.pipes ? 'p' : 'b'] = 1; if (today.p && today.b) store.both = 1;
  if (/^fresh-/.test(game.id)) (store.freshSizes ||= {})[game.id.slice(6)] = 1;
}
// On the finish screen: any rosette this patch has just earned.
function showWon(again) {
  const seen = (store.rosettes ||= {}), R = again ? [] : rosettes().filter((r) => r.got && !seen[r.id]);
  for (const r of R) seen[r.id] = 1;
  if (R.length) keep();
  game.won = R;
  $('won').innerHTML = R.slice(0, 2).map((r) => `<li>${ribbon(r)}<span><small>New rosette</small><b>${r.name}</b></span></li>`).join('') + (R.length > 2 ? `<li><span>and ${plural(R.length - 2, 'more rosette')} in Your garden</span></li>` : '');
  $('won').querySelectorAll('canvas').forEach(paintIcon);
}
// How to play opens by itself the first time each kind of patch is played: beds, ring or run.
function teach(mode) {
  const taught = (store.taught ||= {});
  if (taught[mode]) return;
  taught[mode] = 1; keep();
  const run = game; setTimeout(() => { if (game === run && !game.over && !document.querySelector('dialog[open]')) ACT.help(); }, 450);
}
// Resets ask first.
let sure = null;
function ask(titleText, what, yes, run) {
  sure = run; $('sure-title').textContent = titleText; $('sure-what').textContent = what; $('sure').querySelector('[data-act=sureYes]').textContent = yes;
  $('sure').showModal();
}
// The award: each new rosette is presented on its own, one after another.
let awards = [];
function award() {
  if (!game?.won?.length || $('award').open) return;
  awards = game.won; game.won = [];
  $('award').showModal(); nextAward();
}
function nextAward() {
  const r = awards.shift(), d = $('award');
  if (!r) { d.close(); return; }
  const R = rosettes(), tones = [r.tone, '#fff6e4', '#f6c945', r.tone, '#ff9db5'];
  d.style.setProperty('--tone', r.tone);
  $('award-rosette').innerHTML = ribbon(r, 192).replace('</span>', '<i class="glint"></i></span>');
  $('award-rosette').querySelectorAll('canvas').forEach(paintIcon);
  $('award-count').textContent = `New rosette, ${R.filter((x) => x.got).length - awards.length} of ${R.length}`;
  $('award-name').textContent = r.name; $('award-what').textContent = r.what + '.';
  d.querySelector('.btn').textContent = awards.length ? 'Next rosette' : 'Lovely';
  $('award-bits').innerHTML = Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * 6.283 + Math.random() * 0.4, far = 120 + Math.random() * 190;
    return `<i style="--x:${Math.round(Math.cos(a) * far)}px;--y:${Math.round(Math.sin(a) * far * 1.15 + 70)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;--t:${Math.round(Math.random() * 160)}ms;--c:${tones[i % tones.length]}"></i>`; }).join('');
  const card = d.querySelector('.card'); card.style.animation = 'none'; card.offsetWidth; card.style.animation = ''; // run the entrance again for each one
  play.award?.(); buzz([20, 50, 20, 50, 70]);
}
/* Player stats, worked out from the saved progress. */
function tally() {
  const beds = routes.filter(grown), pipes = pipeIds.filter(grown), days = Object.keys(store.done).filter((k) => /^today-\d{4}-\d\d-\d\d$/.test(k)).map((k) => k.slice(6)).sort();
  const num = (d) => { const [y, m, n] = d.split('-').map(Number); return Date.UTC(y, m - 1, n) / 864e5; };
  let best = 0, run = 0, prev = null;
  for (const d of days) { const n = num(d); run = prev !== null && n - prev === 1 ? run + 1 : 1; best = Math.max(best, run); prev = n; }
  const streak = prev !== null && num(dayKey()) - prev <= 1 ? run : 0; // still alive until today's patch is missed
  const flowers = {}; let plots = 0;
  for (const id of beds) { const [s, i] = id.split('-'); for (const r of PUZZLES[s][i - 1][2]) { const k = plantKey(r[4] * r[5]); flowers[k] = (flowers[k] || 0) + 1; plots++; } }
  const pipe = pipes.reduce((n, id) => { const [k, i] = id.split('-'); return n + PIPES[k][i - 1][3].split('1').length - 1; }, 0);
  const timed = [...beds, ...pipes, ...days.map((d) => 'today-' + d)], ms = timed.reduce((n, id) => n + store.done[id], 0), fresh = store.freshDone || 0;
  const quick = (ids) => ids.reduce((a, id) => (a === null || store.done[id] < store.done[a] ? id : a), null);
  return { beds, pipes, days, best, streak, flowers, plots, pipe, ms, fresh, total: timed.length + fresh, quickBed: quick(beds), quickPipe: quick(pipes) };
}
const took = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} s`; };
function statsHTML() {
  const t = tally();
  const R = rosettes(t), shelf = `<h3>Rosettes</h3><p>${R.filter((r) => r.got).length} of ${R.length} earned.</p><ul class="shelf">` + R.map((r) => `<li>${ribbon(r)}<b>${r.name}</b><small>${r.what}${r.got ? '' : r.need > 1 ? `. ${r.have} of ${r.need}` : ''}${r.got ? '. Earned' : ''}</small></li>`).join('') + '</ul>';
  if (!t.total) return '<h2 id="h-stats">Nothing grown yet</h2><p>Finish a patch and your numbers will start to grow here.</p><div class="go" style="margin-top:24px"><a class="btn main" href="#spring-1">Start planting</a></div>' + shelf;
  const mins = Math.round(t.ms / 60000), tile = (big, name, note = '') => `<li><b>${big}</b><span>${name}</span>${note && `<small>${note}</small>`}</li>`;
  const row = (name, ids, place) => { const n = ids.filter(grown).length; return `<li><a href="#${place.split('/')[0]}" data-jump="${place}"><span>${name}</span><i style="--at:${(n / ids.length) * 100}%"></i><small>${n} of ${ids.length}</small></a></li>`; };
  const favs = Object.entries(t.flowers).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return '<h2 id="h-stats">What you’ve grown</h2><ul class="tiles">' +
    tile(t.total, t.total === 1 ? 'Patch finished' : 'Patches finished') + tile(mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`, 'Time on finished patches') +
    tile(t.streak, t.streak === 1 ? 'Daily patch in a row' : 'Daily patches in a row', `Best run ${plural(t.best, 'day')}`) + tile(t.plots, t.plots === 1 ? 'Plot planted' : 'Plots planted') +
    tile(t.pipe, 'Lengths of pipe laid') + tile(t.fresh, t.fresh === 1 ? 'Fresh patch finished' : 'Fresh patches finished') + (() => { const n = [...t.beds, ...t.pipes].filter(starred).length; return tile(n, n === 1 ? 'Star for no help' : 'Stars for no help', `of ${routes.length + pipeIds.length} patches`); })() + '</ul>' + shelf +
    '<h3>Flower beds</h3><ul class="rows">' + SEASONS.map((s) => row(title(s), PUZZLES[s].map((_, i) => `${s}-${i + 1}`), 'beds/h-' + s)).join('') + '</ul>' +
    '<h3>Veg troughs</h3><ul class="rows">' + ['ring', 'run'].map((k) => row(title(k) + 's', pipeIds.filter((id) => id.startsWith(k)), 'troughs/h-pipes/' + k)).join('') + '</ul>' +
    (favs.length ? '<h3>Most planted</h3><ul class="favs">' + favs.map(([k, n]) => `<li><canvas width="88" height="88" data-plant="${k}" aria-hidden="true"></canvas>${plantFor(+k).name}, ${n}</li>`).join('') + '</ul>' : '') +
    (t.quickBed || t.quickPipe ? '<h3>Quickest</h3><p>' + [t.quickBed, t.quickPipe].filter(Boolean).map((id) => `${patch(id).name} in ${took(store.done[id])}.`).join(' ') + '</p>' : '') +
    (longest(t) ? `<h3>Longest</h3><p>${longest(t).name} took ${took(longest(t).ms)}.</p>` : '') +
    '<h3>Start again</h3><p>These clear what is saved on this device and can’t be undone.</p><div class="go" style="margin-top:16px"><button class="btn" data-act="askRosettes">Reset rosettes</button><button class="btn" data-act="askAll">Reset all progress</button></div>';
}
/* The menu: one list of every place in the game, reachable from any screen. */
function menu() {
  const next = nextUp(), row = (href, name, note = '', more = '') => `<a href="#${href}"${more}><span>${name}</span>${note && `<small>${note}</small>`}</a>`;
  const to = (place, name, note) => row(place.split('/')[0], name, note, ` data-jump="${place}"`), of = (ids) => `${ids.filter(grown).length} of ${ids.length}`;
  $('menu-list').innerHTML = row(next || 'spring-1', carryOn(next), '', ' class="main"') + '<div>' + row('garden', 'Main menu') + row('today', 'Today’s patch', grown('today-' + dayKey()) ? 'In bloom' : '') + '</div>' +
    '<h2>Flower beds</h2><div>' + SEASONS.map((s) => to('beds/h-' + s, title(s), of(PUZZLES[s].map((_, i) => `${s}-${i + 1}`)))).join('') + '</div>' +
    '<h2>Veg troughs</h2><div>' + ['ring', 'run'].map((k) => to('troughs/h-pipes/' + k, title(k) + 's', of(pipeIds.filter((id) => id.startsWith(k))))).join('') + '</div>' +
    '<h2>Fresh ground</h2><div class="three">' + row('fresh-small', 'Small', '6 by 6') + row('fresh-medium', 'Medium', '8 by 8') + row('fresh-large', 'Large', '10 by 12') + '</div>' +
    '<h2>Help and settings</h2><div>' + to('beds/h-guide', 'Flower guide') + row('stats', 'Your stats') + '<button data-act="help">How to play</button><button data-act="sound"><span>Sound</span><svg aria-hidden="true"><use href="#i-on"/></svg></button></div>';
  showSound();
}
function goTo(place) {
  const [page, id, kind] = place.split('/');
  if (kind) shown.kind = kind;
  jump = id || null;
  if ($('home').hidden || $('home').dataset.page !== page) { location.hash = page; return; }
  if (kind) { $('pipes-home').innerHTML = pipeBeds(); watch($('pipes-home')); }
  land(!calm.matches);
}
function land(smooth) {
  const h = $(jump); jump = null;
  if (!h) return;
  h.closest('section').scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
  h.tabIndex = -1; h.focus({ preventScroll: true });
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
  $('back').href = p.pipes ? '#troughs' : route === 'today' ? '#garden' : '#beds';
  if (p.pipes) { openPipes(p, route); return; }
  const save = store.saves[p.id], done = store.done[p.id] !== undefined;
  game = { ...p, route, rects: done ? p.puzzle.plots.slice() : save?.r || [], notes: (!done && save?.n) || [], canPlan: p.puzzle.w * p.puzzle.h > 42, hinted: !!save?.h, ms: save?.ms || 0, tick: performance.now(), undo: [], redo: [], over: done, tip: null };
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
  document.querySelector('.tools [data-act=plan]').hidden = !game.canPlan; document.querySelector('.tools [data-act=check]').hidden = true;
  scene.sync(game.rects, performance.now(), null, true);
  say(game.route === 'spring-1' && !done ? `Drag across ${p.puzzle.clues[0].n} squares to plant the ${p.puzzle.clues[0].n}.` : '');
  if (done) finish(true);
  else {
    lesson(); refresh(); teach('beds');
    if (p.puzzle.w * p.puzzle.h >= 64 && !store.planTip) { store.planTip = true; keep(); say('Bigger patches are easier with notes. Tap Plan to mark lines and squares.'); }
  }
}
function lesson() { if (game.route === 'spring-1' && !game.rects.length && !game.over) { scene.demo = { plot: game.puzzle.plots[0], at: performance.now() }; scene.poke(); } }
const say = (t) => { if ($('say').textContent !== t) $('say').textContent = t; };
function clock() { const now = performance.now(); if (!document.hidden && !game.over) game.ms += Math.min(now - game.tick, 60000); game.tick = now; }

function buildTray() {
  $('tray').className = '';
  const sizes = [...new Set(game.puzzle.clues.map((c) => c.n))].sort((a, b) => a - b);
  $('tray').innerHTML = sizes.map((n) => `<li data-n="${n}"><canvas width="96" height="96" data-plant="${n}" aria-hidden="true"></canvas><span>${n}</span><i></i></li>`).join('');
  $('tray').querySelectorAll('canvas').forEach(paintIcon);
}
function refresh() {
  if (game.pipes) { for (const [a, off] of [['undo', !game.undo.length], ['redo', !game.redo.length], ['clear', !Object.keys(game.lines).length]]) document.querySelector(`.tools [data-act=${a}]`).disabled = off; return; }
  const planted = game.rects.map((r) => clueFor(game.puzzle, r)).filter((i) => i !== -1).map((i) => game.puzzle.clues[i].n);
  $('tray').querySelectorAll('li').forEach((li) => {
    const n = +li.dataset.n, left = game.puzzle.clues.filter((c) => c.n === n).length - planted.filter((k) => k === n).length;
    li.className = left ? '' : 'none'; li.lastChild.textContent = left ? `${left} left` : 'done';
    li.setAttribute('aria-label', `${plantFor(n).name}, ${n} squares, ${left} left`);
  });
  const act = (a) => document.querySelector(`.tools [data-act=${a}]`);
  act('undo').disabled = !game.undo.length; act('redo').disabled = !game.redo.length; act('clear').disabled = !game.rects.length && !game.notes.length;
}
const snap = () => (game.pipes ? game.lines : { rects: game.rects, notes: game.notes });
function change(rects, from, notes = game.notes) {
  clock();
  game.undo.push(snap()); game.redo = []; game.tip = null;
  apply({ rects, notes }, from);
}
function save() {
  if (game.pipes) { if (Object.keys(game.lines).length) store.saves[game.id] = { l: game.lines, ms: Math.round(game.ms), h: game.hinted ? 1 : undefined }; else delete store.saves[game.id]; keep(); return; }
  if (game.rects.length || game.notes.length) store.saves[game.id] = { r: game.rects, n: game.notes, ms: Math.round(game.ms), h: game.hinted ? 1 : undefined };
  else delete store.saves[game.id];
  keep();
}
function apply(to, from) {
  if (game.pipes) { pipeApply(to); return; }
  const { rects, notes } = to;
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
  if (!again) { credit(); slowest(); store.done[id] = Math.min(store.done[id] ?? Infinity, Math.round(game.ms)); delete store.saves[id]; if (routes.includes(id)) grew = store.last = id; if (/^fresh-/.test(id)) store.freshDone = (store.freshDone || 0) + 1; keep(); }
  const slim = puzzle.plots.filter((r) => Math.min(r.w, r.h) === 1).length, wide = puzzle.plots.length - slim;
  const s = Math.round((again ? store.done[id] : game.ms) / 1000), time = s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} s`;
  showWon(again);
  $('result').querySelector('h2').textContent = 'In full bloom';
  $('tally').textContent = `${[slim && plural(slim, 'border'), wide && plural(wide, 'bed')].filter(Boolean).join(' and ')} planted in ${time}.${!again && !game.hinted ? ' No help used, so it earns a star.' : ''}`;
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
  const reveal = () => { if (game !== run || !game.over) return; $('working').hidden = true; $('result').hidden = false; if (!again) { $('result').querySelector('h2').focus({ preventScroll: true }); setTimeout(() => { if (game === run) award(); }, calm.matches ? 0 : 700); } };
  again || calm.matches ? reveal() : setTimeout(reveal, 2300);
}

const ACT = {
  undo() { if (game.over || !game.undo.length) return; game.redo.push(snap()); apply(game.undo.pop()); play.lift(); },
  redo() { if (game.over || !game.redo.length) return; game.undo.push(snap()); apply(game.redo.pop()); play.mark(); },
  plan() { if (game.over || !game.canPlan) return; setPlan(!scene.plan); play.step(scene.plan ? 5 : 3); say(scene.plan ? 'Drag along a line to lay string, or tap a square to drop a pebble.' : ''); },
  // While planning, Clear sweeps up the notes and leaves the plots alone.
  clear() {
    if (game.pipes) { if (game.over || !Object.keys(game.lines).length) return; pipeChange({}); play.lift(); say('Pipes cleared. Undo brings them back.'); return; }
    if (game.over || (!game.rects.length && !game.notes.length)) return;
    if (scene.plan && !game.notes.length) { say('No notes to clear. Turn Plan off to clear the plots.'); return; }
    const notesOnly = scene.plan;
    change(notesOnly ? game.rects : [], null, []); play.lift(); say(`${notesOnly ? 'Notes' : 'Patch'} cleared. Undo brings ${notesOnly ? 'them' : 'it'} back.`);
  },
  hint() {
    if (game.over) return;
    game.hinted = true;
    if (game.pipes) { pipeHint(); return; }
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
  menu() { menu(); $('menu').showModal(); },
  // Troughs only: marks every wrong line in red. It counts as a hint.
  check() {
    if (!game?.pipes || game.over) return;
    game.hinted = true; game.tip = null; scene.flash = null; save();
    const bad = Object.keys(game.lines).filter((k) => (game.lines[k] === 1) !== game.puzzle.solution.has(k));
    scene.pipes.bad = new Set(bad); scene.poke();
    say(bad.length ? `${plural(bad.length, 'line')} ${bad.length === 1 ? 'is' : 'are'} wrong, shown in red.` : Object.keys(game.lines).length ? 'Nothing wrong so far.' : 'Nothing laid yet, so nothing to check.');
    bad.length ? play.lift() : play.mark(); buzz(bad.length ? [12, 40, 12] : 8);
  },
  awardNext() { nextAward(); },
  help() {
    const d = $('help'), kind = game?.pipes ? game.kind : '';
    $('help-beds').hidden = !!kind; $('help-pipes').hidden = !!game && !kind; d.dataset.kind = kind; d.toggleAttribute('data-both', !game);
    d.showModal();
    if (!kind) drawLesson();
    if (!game || kind) demoPipes($('lesson-pipes'), unpackPipes(makePipes(5, 3, 'how-to-' + (kind || 'ring'), { run: kind === 'run', density: 0.7 })));
  },
  askRosettes() { ask('Reset rosettes?', 'Your rosettes for playing without hints, both games in a day and fresh ground are cleared. The others come from your progress, so they are presented to you again as you play. This can’t be undone.', 'Reset rosettes', () => { for (const k of ['own', 'ownBig', 'both', 'dayGames', 'freshSizes']) delete store[k]; store.rosettes = {}; }); },
  askAll() { ask('Reset all progress?', 'Every finished patch, half-finished patch, time, streak and rosette on this device is cleared. This can’t be undone.', 'Reset everything', () => { store = { done: {}, saves: {}, fresh: {}, sound: store.sound, rosettes: {}, taught: {} }; for (const k in shown) delete shown[k]; for (const k in homeY) delete homeY[k]; }); },
  sureNo() { $('sure').close(); },
  sureYes() { const run = sure; sure = null; $('sure').close(); if (!run) return; run(); keep(); if (location.hash === '#garden') showHome(); else location.hash = 'garden'; },
  sound() { sound.on = store.sound = !store.sound; keep(); showSound(); if (sound.on) play.plant(4); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]();
  if (e.target.closest('#menu-list a, #menu-list [data-act=help]')) $('menu').close();
  const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); goTo(j.dataset.jump); }
  const pg = e.target.closest('[data-kind], [data-pgroup]');
  if (pg) { const box = $('pipes-home'), sel = pg.dataset.kind ? `[data-kind="${pg.dataset.kind}"]` : `[data-pgroup="${pg.dataset.pgroup}"]`;
    if (pg.dataset.kind) shown.kind = pg.dataset.kind; else { const [key, g] = pg.dataset.pgroup.split(':'); shown[key] = +g; }
    box.innerHTML = pipeBeds(); watch(box); box.querySelector(sel).focus({ preventScroll: true }); }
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

/* Troughs: lay one pipe along the lines. game.lines is { 'h2,3': 1 pipe | 2 "no pipe" mark }. */
function openPipes(p, route) {
  const saved = store.saves[p.id], done = grown(p.id);
  game = { ...p, route, lines: done ? allPipe(p.puzzle) : saved?.l || {}, rects: [], notes: [], ms: saved?.ms || 0, tick: performance.now(), undo: [], redo: [], over: done, tip: null, hinted: !!saved?.h };
  document.title = `${p.name}, Troughs and Beds`;
  $('name').textContent = p.name;
  dress('pipes');
  $('home').hidden = true; $('play').hidden = false; $('play').className = 'pipes';
  hero.stop();
  $('result').hidden = !done; $('working').hidden = false;
  $('tray').className = 'legend';
  $('tray').innerHTML = p.kind === 'run' ? '<li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#8a6a1e"/><circle cx="12" cy="12" r="9" fill="#ecd078"/><path d="M6.5 12h11M12 6.5v11" stroke="#7a5a14" stroke-width="3"/><circle cx="12" cy="12" r="2.4" fill="#c4443c"/></svg>Tap</li><li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1d4f3b"/><circle cx="12" cy="12" r="9" fill="#2f7a58"/><circle cx="12" cy="12" r="6" fill="#86d9f2"/></svg>Water butt</li>' : '';
  document.querySelector('.tools [data-act=plan]').hidden = true; document.querySelector('.tools [data-act=check]').hidden = false;
  scene.season = 'pipes';
  scene.setPuzzle({ w: p.puzzle.w, h: p.puzzle.h, clues: [], plots: [] });
  game.lines = Object.fromEntries(Object.entries(game.lines).filter(([k]) => onPatch(k))); // drop any line an older version let stray off the patch
  scene.pipes = { lines: game.lines, ends: p.puzzle.ends, nums: p.puzzle.clues, stroke: null, route: null };
  setPlan(false);
  say(done ? '' : p.kind === 'ring' ? 'Lay one ring of pipe. Each number counts the sides it runs along.' : 'Run one pipe from the tap to the water butt. Numbers count the sides it runs along.');
  shown.kind = p.kind;
  if (done) finishPipes(true); else { refresh(); teach(p.kind); }
}
function pipeChange(lines) {
  clock();
  game.undo.push(game.lines); game.redo = []; game.tip = null;
  pipeApply(lines);
}
function pipeApply(lines) {
  game.lines = scene.pipes.lines = lines; scene.pipes.bad = null; scene.flash = null; scene.poke();
  save(); refresh();
  const { done, numbers, whole } = checkPipes(game.puzzle, lines);
  if (done) { game.over = true; finishPipes(false); }
  else say(whole && !numbers ? (game.kind === 'ring' ? 'The ring is closed, but not every number has the right count.' : 'The run reaches the water butt, but not every number has the right count.') : !numbers ? '' : game.kind === 'ring' ? 'Every number is right, but the pipe must be one closed ring.' : 'Every number is right, but the pipe must be one run from the tap to the water butt.');
}
// A tap lays pipe on the nearest line, a second marks it empty, a third clears it.
function cycle(k) {
  const next = { ...game.lines }, was = next[k] || 0;
  if (was === 2) delete next[k]; else next[k] = was + 1;
  pipeChange(next); if (!game.over) { was ? play.lift() : play.mark(); } buzz(6);
}
function pipeTap(o) {
  const { w, h } = game.puzzle, dx = Math.abs(o.x - Math.round(o.x)), dy = Math.abs(o.y - Math.round(o.y)), lim = (v, hi) => Math.min(hi, Math.max(0, v));
  if (Math.min(dx, dy) > 0.38) { say('Tap a line between the dots, or drag along the lines.'); return; }
  cycle(dy <= dx ? `h${lim(Math.floor(o.x), w - 1)},${lim(Math.round(o.y), h)}` : `v${lim(Math.round(o.x), w)},${lim(Math.floor(o.y), h - 1)}`);
}
function pipeHint() {
  const h = hintPipes(game.puzzle, game.lines);
  if (!h) return;
  const [x, y] = h.edge.slice(1).split(',').map(Number), now = performance.now();
  const box = h.edge[0] === 'h' ? { x, y: y - 0.16, w: 1, h: 0.32 } : { x: x - 0.16, y, w: 0.32, h: 1 };
  if (h.kind === 'wrong') { scene.flash = { ...box, at: now, bad: true }; say(h.mark ? 'Pipe does run along this line. Tap the mark to clear it.' : 'No pipe runs along this line. Tap it to mark it empty.'); scene.poke(); return; }
  if (game.tip === h.edge) { pipeChange({ ...game.lines, [h.edge]: 1 }); if (!game.over) play.mark(); return; }
  game.tip = h.edge; scene.flash = { ...box, at: now };
  say('Pipe must run along this line. Tap Hint again to lay it.'); scene.poke();
}
function finishPipes(again) {
  const { puzzle, id } = game;
  if (!again) { credit(); slowest(); store.done[id] = Math.min(store.done[id] ?? Infinity, Math.round(game.ms)); delete store.saves[id]; grew = id; keep(); }
  game.lines = scene.pipes.lines = Object.fromEntries(Object.keys(game.lines).filter((k) => game.lines[k] === 1).map((k) => [k, 1]));
  scene.pipes.route = routeOf(puzzle, game.lines);
  const plots = watered(puzzle), s = Math.round((again ? store.done[id] : game.ms) / 1000), time = s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} s`;
  scene.sync(plots, performance.now(), null, again);
  showWon(again);
  $('result').querySelector('h2').textContent = 'A fine crop';
  $('tally').textContent = `${plural(Object.keys(game.lines).length, 'length')} of pipe laid in ${time}.${!again && !game.hinted ? ' No help used, so it earns a star.' : ''}`;
  $('grown').innerHTML = [...new Set(plots.map((r) => r.plant))].sort((a, b) => a - b).map((k) => `<li><canvas width="60" height="60" data-plant="${k}" aria-hidden="true"></canvas>${plantFor(k).name}</li>`).join('');
  $('grown').querySelectorAll('canvas').forEach(paintIcon);
  const at = pipeIds.indexOf(id), next = pipeIds.find((r, i) => i > at && !grown(r)) || pipeIds.find((r) => !grown(r));
  $('next').textContent = 'Next patch'; $('next').href = '#' + (next || 'garden');
  scene.bloom(performance.now(), null, again);
  say('');
  if (!again) { play.bloom(puzzle.clues.length); buzz([15, 60, 15, 60, 30]); }
  const run = game;
  const reveal = () => { if (game !== run || !game.over) return; $('working').hidden = true; $('result').hidden = false; if (!again) { $('result').querySelector('h2').focus({ preventScroll: true }); setTimeout(() => { if (game === run) award(); }, calm.matches ? 0 : 700); } };
  again || calm.matches ? reveal() : setTimeout(reveal, 2300);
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
// True for a line that lies on the patch: pipe can run along the outer edge but never beyond it.
function onPatch(k) {
  const { w, h } = game.puzzle, [x, y] = k.slice(1).split(',').map(Number);
  return k[0] === 'h' ? x >= 0 && x < w && y >= 0 && y <= h : x >= 0 && x <= w && y >= 0 && y < h;
}
function segment(a, b) {
  if (game.pipes) { const k = a.y === b.y ? `h${Math.min(a.x, b.x)},${a.y}` : `v${a.x},${Math.min(a.y, b.y)}`; return onPatch(k) ? k : null; }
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
  const stroke = segs.length ? { segs, erase: game.pipes ? game.lines[segs[0]] === 1 : game.notes.includes(segs[0]) } : null;
  if (game.pipes) scene.pipes.stroke = stroke; else scene.stroke = stroke;
  scene.poke();
}
function tie() {
  if (game.pipes) {
    const s = scene.pipes.stroke; scene.pipes.stroke = null;
    if (!s) return;
    const next = { ...game.lines };
    for (const k of s.segs) { if (!s.erase) next[k] = 1; else if (next[k] === 1) delete next[k]; }
    pipeChange(next); if (!game.over) play.mark(); buzz(10);
    return;
  }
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
function endDrag() { drag = null; scene.preview = null; scene.stroke = null; if (scene.pipes) scene.pipes.stroke = null; $('count').hidden = true; scene.poke(); }

board.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  if (game.over) { edge = { x: e.clientX }; return; }
  if (drag) { cancelDrag(); return; } // a second finger calls the first one off
  const c = cell(e);
  if (!c) return;
  scene.cursor = null; scene.demo = null;
  drag = { id: e.pointerId, start: c, from: c, moved: false, plot: plotAt(c), x: e.clientX, y: e.clientY };
  try { board.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (scene.plan || game.pipes) { drag.origin = spot(e); drag.path = [corner(drag.origin)]; return; }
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
  if (drag.path) { const { moved, start, origin } = drag; if (moved) tie(); endDrag(); if (!moved) game.pipes ? pipeTap(origin) : pebble(start); return; }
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
  if (game.pipes) {
    if (move && e.shiftKey && scene.cursor) {
      e.preventDefault(); const { x, y } = scene.cursor, line = move[0] ? `v${x + (move[0] > 0 ? 1 : 0)},${y}` : `h${x},${y + (move[1] > 0 ? 1 : 0)}`;
      cycle(line); if (!game.over) say(['Line cleared.', 'Pipe laid.', 'Marked as no pipe.'][game.lines[line] || 0]);
      return;
    }
    if (!move) { if (k === 'Escape') say(''); return; }
  }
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
  for (const d of [$('help'), $('menu'), $('sure')]) { const outside = (e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let down = false; d.addEventListener('pointerdown', (e) => { down = outside(e); }); d.addEventListener('pointerup', (e) => { if (down && outside(e)) d.close(); }); }
}

function route() {
  const name = location.hash.slice(1);
  const back = $('home').hidden;
  if (!back) homeY[$('home').dataset.page] = scrollY;
  if (game && !game.over) { clock(); save(); }
  if (drag) endDrag();
  if ($('award').open) $('award').close();
  if (patch(name)) open(name); else { game = null; scene.stop(); showHome(PAGES[name] ? name : name === 'pipework' ? 'troughs' : 'menu', back); }
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (game) clock(); if (!document.hidden) { scene.puzzle && game && scene.poke(); if (!$('home').hidden) hero.poke(); } });
new ResizeObserver(() => { if (game) scene.resize(); }).observe(board);
let settle; addEventListener('resize', () => { clearTimeout(settle); settle = setTimeout(() => { if (!$('home').hidden) { plantHero(); document.querySelectorAll('.patch canvas').forEach((c) => look.observe(c)); } }, 200); });

$('plants').innerHTML = Object.entries(PLANTS).map(([n, p]) => `<li><canvas width="192" height="312" data-plant="${n}" data-stem="1" aria-hidden="true"></canvas><b>${n}${n === '14' ? '+' : ''}</b>${p.name}</li>`).join('');
$('plants').querySelectorAll('canvas').forEach(paintIcon);

// Anyone who has already finished a kind of patch needs no lesson in it.
if (!store.taught) store.taught = Object.fromEntries([['beds', Object.keys(store.done).some((k) => !/^(ring|run)-/.test(k))], ['ring', Object.keys(store.done).some((k) => k.startsWith('ring-'))], ['run', Object.keys(store.done).some((k) => k.startsWith('run-'))]].filter(([, v]) => v).map(([k]) => [k, 1]));
// Anyone arriving with progress already has those rosettes; only new ones are announced.
if (!store.rosettes) store.rosettes = Object.fromEntries(rosettes().filter((r) => r.got).map((r) => [r.id, 1]));
else if (!(store.rset >= 2)) for (const r of rosettes()) if (r.got && /^(pipes|veg|pipe|total|hours|own|long)-|^all$/.test(r.id) && r.id !== 'own-big') store.rosettes[r.id] = 1; // rosettes added later: ones already earned are shelved quietly, not announced in a flood
if (store.rset !== 2) { store.rset = 2; keep(); }
function start(old) {
  if (!stored && old?.store) store = { ...store, ...old.store };
  sound.on = store.sound; showSound(); route();
  document.fonts?.load('700 20px "Albert Sans"').then(() => { if (game) scene.poke(); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ store }));
hot?.ready ? hot.ready(start) : start(hot?.data);
// Keyboard focus is shown on the patch itself (see Scene), not as a box round the whole play area.
for (const type of ['focus', 'blur']) $('board').addEventListener(type, () => { if (!scene) return; scene.focused = type === 'focus' && $('board').matches(':focus-visible'); scene.poke(); });
export const debug = { scene, hero, get game() { return game; } };
