// Pipework: a Slitherlink generator, solver and hints. No DOM in here, so
// tools/build-pipework.mjs can run the same code in Node.
// Lines are named like Plan notes: 'h2,3' is the line above square 2,3 and
// 'v2,3' is the line to its left.
import { rng } from './engine.js';

const layouts = new Map();
export function layout(w, h) {
  const id = `${w}x${h}`;
  if (layouts.has(id)) return layouts.get(id);
  const HN = w * (h + 1), E = HN + (w + 1) * h, V = (w + 1) * (h + 1);
  const ends = new Int16Array(E * 2), vertEdges = Array.from({ length: V }, () => []), cellEdges = [];
  const H = (x, y) => y * w + x, U = (x, y) => HN + y * (w + 1) + x, vert = (x, y) => y * (w + 1) + x;
  for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) { ends[H(x, y) * 2] = vert(x, y); ends[H(x, y) * 2 + 1] = vert(x + 1, y); }
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) { ends[U(x, y) * 2] = vert(x, y); ends[U(x, y) * 2 + 1] = vert(x, y + 1); }
  for (let e = 0; e < E; e++) { vertEdges[ends[e * 2]].push(e); vertEdges[ends[e * 2 + 1]].push(e); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cellEdges.push([H(x, y), H(x, y + 1), U(x, y), U(x + 1, y)]);
  const key = (e) => (e < HN ? `h${e % w},${(e / w) | 0}` : `v${(e - HN) % (w + 1)},${((e - HN) / (w + 1)) | 0}`);
  const index = (k) => { const [x, y] = k.slice(1).split(',').map(Number); return k[0] === 'h' ? H(x, y) : U(x, y); };
  const L = { w, h, E, V, ends, vertEdges, cellEdges, key, index, vert, xy: (v) => [v % (w + 1), (v / (w + 1)) | 0] };
  layouts.set(id, L);
  return L;
}

// Line states: 0 unknown, 1 pipe, 2 no pipe. clues[cell] is 0 to 3, or -1 for none.
// pe is the two end corners of a run, or null for a ring.
// Applies every forced move it can find. Returns false if the state is impossible.
function propagate(L, clues, pe, st) {
  const { E, V, ends, vertEdges, cellEdges } = L, parent = new Int16Array(V);
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (;;) {
    let changed = false;
    for (let c = 0; c < clues.length; c++) {
      const n = clues[c];
      if (n < 0) continue;
      let on = 0, un = 0;
      for (const e of cellEdges[c]) { if (st[e] === 1) on++; else if (!st[e]) un++; }
      if (on > n || on + un < n) return false;
      if (un && (on === n || on + un === n)) { for (const e of cellEdges[c]) if (!st[e]) st[e] = on === n ? 2 : 1; changed = true; }
    }
    for (let v = 0; v < V; v++) {
      let on = 0, un = 0;
      for (const e of vertEdges[v]) { if (st[e] === 1) on++; else if (!st[e]) un++; }
      const want = pe && (v === pe[0] || v === pe[1]) ? 1 : 2; // pipes through a corner
      if (on > want || (want === 1 && on + un < 1) || (want === 2 && on === 1 && !un)) return false;
      if (!un) continue;
      let set = 0;
      if (on === want) set = 2;
      else if (un === 1) set = want === 1 || on === 1 ? 1 : 2;
      if (set) { for (const e of vertEdges[v]) if (!st[e]) st[e] = set; changed = true; }
    }
    // The pipe must be one piece, so no stretch may close on itself early.
    for (let v = 0; v < V; v++) parent[v] = v;
    let total = 0, cycles = 0;
    for (let e = 0; e < E; e++) if (st[e] === 1) { total++; const a = find(ends[e * 2]), b = find(ends[e * 2 + 1]); if (a === b) cycles++; else parent[a] = b; }
    const whole = () => { let root = -1; for (let e = 0; e < E; e++) if (st[e] === 1) { const r = find(ends[e * 2]); if (root < 0) root = r; else if (r !== root) return false; } return true; };
    if (cycles && (pe || cycles > 1)) return false;
    if (cycles || (pe && total && find(pe[0]) === find(pe[1]))) {
      if (!whole()) return false;
      for (let e = 0; e < E; e++) if (!st[e]) { st[e] = 2; changed = true; }
    } else for (let e = 0; e < E; e++) {
      if (st[e] || find(ends[e * 2]) !== find(ends[e * 2 + 1])) continue;
      let ok = !pe && whole(); // closing is fine only if it finishes the ring
      for (let c = 0; c < clues.length && ok; c++) {
        if (clues[c] < 0) continue;
        let on = 0;
        for (const f of cellEdges[c]) if (st[f] === 1 || f === e) on++;
        ok = on === clues[c];
      }
      if (!ok) { st[e] = 2; changed = true; }
    }
    if (!changed) return true;
  }
}

function valid(L, clues, pe, st) {
  const { E, V, ends, vertEdges, cellEdges } = L;
  for (let c = 0; c < clues.length; c++) if (clues[c] >= 0 && cellEdges[c].filter((e) => st[e] === 1).length !== clues[c]) return false;
  for (let v = 0; v < V; v++) {
    const d = vertEdges[v].filter((e) => st[e] === 1).length;
    if (pe && (v === pe[0] || v === pe[1]) ? d !== 1 : d !== 0 && d !== 2) return false;
  }
  const parent = Array.from({ length: V }, (_, i) => i), find = (a) => { while (parent[a] !== a) a = parent[a]; return a; };
  let total = 0, root = -1;
  for (let e = 0; e < E; e++) if (st[e] === 1) { total++; parent[find(ends[e * 2])] = find(ends[e * 2 + 1]); }
  for (let e = 0; e < E; e++) if (st[e] === 1) { const r = find(ends[e * 2]); if (root < 0) root = r; else if (r !== root) return false; }
  return total > 0;
}

// Solves by forced moves, looking one line ahead when stuck. 'solved' proves one answer.
export function solve(L, clues, pe, st = new Int8Array(L.E)) {
  if (!propagate(L, clues, pe, st)) return 'bad';
  for (;;) {
    if (!st.includes(0)) return valid(L, clues, pe, st) ? 'solved' : 'bad';
    let progress = false;
    for (let e = 0; e < L.E; e++) {
      if (st[e]) continue;
      for (const guess of [1, 2]) {
        const t = st.slice();
        t[e] = guess;
        if (propagate(L, clues, pe, t)) continue;
        st[e] = 3 - guess;
        if (!propagate(L, clues, pe, st)) return 'bad';
        progress = true;
        break;
      }
    }
    if (!progress) return 'stuck';
  }
}

// Counts answers by trying both states of every open line. Used by the build script.
export function countSolutions(L, clues, pe, limit = 2, st = new Int8Array(L.E)) {
  if (!propagate(L, clues, pe, st)) return 0;
  const e = st.indexOf(0);
  if (e < 0) return valid(L, clues, pe, st) ? 1 : 0;
  let n = 0;
  for (const guess of [1, 2]) {
    const t = st.slice();
    t[e] = guess;
    n += countSolutions(L, clues, pe, limit - n, t);
    if (n >= limit) break;
  }
  return n;
}

// A wiggly blob of squares with no holes and no pinch points: its edge is one ring.
function blob(w, h, rand) {
  const inside = new Uint8Array(w * h), at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x] ? 1 : 0);
  const target = Math.round(w * h * (0.42 + rand() * 0.16));
  inside[((rand() * h) | 0) * w + ((rand() * w) | 0)] = 1;
  for (let n = 1, tries = 0; n < target && tries < w * h * 80; tries++) {
    const x = (rand() * w) | 0, y = (rand() * h) | 0;
    if (inside[y * w + x]) continue;
    const near = at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1);
    if (!near || (near > 1 && rand() < 0.6)) continue;
    const ring = [at(x - 1, y - 1), at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y)];
    if (ring.filter((v, i) => v !== ring[(i + 1) % 8]).length !== 2) continue;
    inside[y * w + x] = 1; n++;
  }
  return inside;
}

// The corners the pipe visits, in order. For a run it starts at the first end.
function trace(L, on, pe) {
  const next = (v, not) => L.vertEdges[v].find((e) => on[e] && e !== not);
  const start = pe ? pe[0] : L.ends[on.indexOf(1) * 2], pts = [start];
  for (let v = start, e = next(v, -1); e !== undefined;) {
    v = L.ends[e * 2] === v ? L.ends[e * 2 + 1] : L.ends[e * 2];
    if (v === start) return { pts, closed: true };
    pts.push(v);
    e = next(v, e);
  }
  return { pts, closed: false };
}

// density is the share of squares that keep their number.
export function makePipes(w, h, seed, { run = false, density = 0.55 } = {}) {
  const rand = rng(seed), L = layout(w, h);
  for (;;) {
    const inside = blob(w, h, rand), at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? inside[y * w + x] : 0);
    const on = new Int8Array(L.E);
    for (let e = 0; e < L.E; e++) { const k = L.key(e), [x, y] = k.slice(1).split(',').map(Number); on[e] = k[0] === 'h' ? at(x, y) ^ at(x, y - 1) : at(x, y) ^ at(x - 1, y); }
    let pe = null;
    if (run) { // lift a short stretch of the ring; its two loose ends become the tap and the butt
      const { pts } = trace(L, on, null), gap = 2 + ((rand() * 3) | 0), s = (rand() * pts.length) | 0;
      if (pts.length < gap + 8) continue;
      for (let i = 0; i < gap; i++) { const a = pts[(s + i) % pts.length], b = pts[(s + i + 1) % pts.length]; on[L.vertEdges[a].find((e) => L.vertEdges[b].includes(e))] = 0; }
      pe = [pts[(s + gap) % pts.length], pts[s]];
    }
    const clues = Int8Array.from(L.cellEdges, (c) => c.filter((e) => on[e]).length);
    if (solve(L, clues, pe) !== 'solved') continue;
    const order = [...clues.keys()].sort(() => rand() - 0.5);
    let left = clues.length;
    for (const c of order) {
      if (left <= Math.round(w * h * density)) break;
      const n = clues[c];
      clues[c] = -1;
      if (solve(L, clues, pe) === 'solved') left--; else clues[c] = n;
    }
    return pack(L, clues, pe, on);
  }
}

// Stored as [columns, rows, numbers ('.' for none), answer (one digit per line), run ends].
const pack = (L, clues, pe, on) => [L.w, L.h, [...clues].map((n) => (n < 0 ? '.' : n)).join(''), on.join(''), ...(pe ? [pe.flatMap((v) => L.xy(v))] : [])];
export function unpackPipes([w, h, numbers, answer, e]) {
  const L = layout(w, h), grid = Int8Array.from(numbers, (c) => (c === '.' ? -1 : +c));
  return {
    w, h, grid, L,
    clues: [...grid].map((n, i) => ({ x: i % w, y: (i / w) | 0, n })).filter((c) => c.n >= 0),
    ends: e ? [[e[0], e[1]], [e[2], e[3]]] : null,
    pe: e ? [L.vert(e[0], e[1]), L.vert(e[2], e[3])] : null,
    solution: new Set([...answer].flatMap((c, i) => (c === '1' ? [L.key(i)] : []))),
  };
}
const state = (p, lines) => { const st = new Int8Array(p.L.E).fill(2); for (const k in lines) if (lines[k] === 1) st[p.L.index(k)] = 1; return st; };

// lines is { 'h2,3': 1 for pipe or 2 for a "no pipe" mark }.
export function checkPipes(p, lines) {
  const st = state(p, lines);
  // whole: the pipe laid is one closed ring, or one run from tap to butt, whatever the numbers say.
  const on = st.map((v) => (v === 1 ? 1 : 0)), n = on.reduce((a, b) => a + b, 0), deg = (v) => p.L.vertEdges[v].filter((e) => on[e]).length;
  let whole = n > 0 && p.L.vertEdges.every((_, v) => { const d = deg(v); return p.pe?.includes(v) ? d === 1 : d === 0 || d === 2; });
  if (whole) { const t = trace(p.L, on, p.pe); whole = p.pe ? t.pts.length === n + 1 && t.pts.at(-1) === p.pe[1] : t.closed && t.pts.length === n; }
  return { done: valid(p.L, p.grid, p.pe, st), numbers: p.L.cellEdges.every((c, i) => p.grid[i] < 0 || c.filter((e) => st[e] === 1).length === p.grid[i]), whole };
}
export function routeOf(p, lines) {
  const st = state(p, lines), { pts, closed } = trace(p.L, st.map((v) => (v === 1 ? 1 : 0)), p.pe);
  return { pts: pts.map((v) => p.L.xy(v)), closed };
}
// Squares the water reaches: everything inside a ring, or every square a run passes.
export function watered(p) {
  const out = [], has = (k) => p.solution.has(k), LOW = [105, 102, 101, 106, 104], TALL = [103, 107], turn = p.clues.length;
  for (let y = 0; y < p.h; y++) for (let x = 0, inside = false; x < p.w; x++) {
    if (has(`v${x},${y}`)) inside = !inside;
    const sides = [`h${x},${y}`, `h${x},${y + 1}`, `v${x},${y}`, `v${x + 1},${y}`].filter(has).length;
    // Every square is planted, a row to a crop. Tall crops only grow where no pipe passes, so the pipe stays in view.
    out.push({ x, y, w: 1, h: 1, plant: sides ? LOW[(y + turn) % LOW.length] : TALL[(y + turn) % TALL.length] });
  }
  return out;
}
// The next thing worth telling the player.
export function hintPipes(p, lines) {
  for (const k in lines) if ((lines[k] === 1) !== p.solution.has(k)) return { kind: 'wrong', edge: k, mark: lines[k] === 2 };
  const { L } = p, st = new Int8Array(L.E);
  for (const k in lines) st[L.index(k)] = lines[k];
  const fresh = (s) => { for (let e = 0; e < L.E; e++) if (s[e] === 1 && lines[L.key(e)] !== 1) return { kind: 'next', edge: L.key(e) }; return null; };
  propagate(L, p.grid, p.pe, st);
  let found = fresh(st);
  for (let e = 0; e < L.E && !found; e++) {
    if (st[e]) continue;
    const t = st.slice();
    t[e] = 2;
    if (!propagate(L, p.grid, p.pe, t)) found = { kind: 'next', edge: L.key(e) };
  }
  const rest = [...p.solution].find((k) => lines[k] !== 1);
  return found || (rest ? { kind: 'next', edge: rest } : null);
}
