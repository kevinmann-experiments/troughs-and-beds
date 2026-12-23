// Puzzle logic: seeded generator, no-guess solver, and hints. No DOM in here,
// so tools/build-puzzles.mjs can run the same code in Node.

// Plot sizes the generator may use. Every size maps to a plant in flora.js.
export const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16];
const WEIGHT = { 2: 0.35, 3: 1.2, 4: 2, 5: 2.6, 6: 2.8, 7: 3, 8: 2.4, 9: 3.4, 10: 2.4, 12: 1.6, 14: 0.5, 15: 0.6, 16: 0.5 };

export function rng(seed) {
  let a = 2166136261;
  for (const ch of String(seed)) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cut a w by h patch into rectangles of allowed sizes. Returns [{x,y,w,h}].
export function partition(w, h, rand, maxArea = 16) {
  for (;;) {
    const taken = new Uint8Array(w * h);
    const out = [];
    let stuck = false;
    for (let i = 0; i < w * h && !stuck; i++) {
      if (taken[i]) continue;
      const x = i % w, y = (i / w) | 0;
      let room = 0;
      while (x + room < w && !taken[i + room]) room++;
      const options = [];
      let total = 0;
      for (let rw = 1; rw <= room; rw++) for (let rh = 1; y + rh <= h; rh++) {
        const area = rw * rh;
        if (area > maxArea || !WEIGHT[area]) continue;
        // Long troughs are a treat, not the norm.
        const slim = Math.min(rw, rh) === 1 ? (area > 4 ? 0.45 : 0.8) : 1.25;
        const weight = WEIGHT[area] * slim;
        options.push([rw, rh, weight]);
        total += weight;
      }
      if (!options.length) { stuck = true; break; }
      let pick = rand() * total, k = 0;
      while (k < options.length - 1 && (pick -= options[k][2]) > 0) k++;
      const [rw, rh] = options[k];
      for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) taken[yy * w + xx] = 1;
      out.push({ x, y, w: rw, h: rh });
    }
    if (!stuck) return out;
  }
}

function cellsOf(r, w) {
  const out = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push(y * w + x);
  return out;
}

// Every rectangle that could belong to each clue, before any deduction.
function candidates(w, h, clues) {
  const clueAt = new Int16Array(w * h).fill(-1);
  clues.forEach((c, i) => { clueAt[c.y * w + c.x] = i; });
  return clues.map((c, i) => {
    const list = [];
    for (let rw = 1; rw <= Math.min(w, c.n); rw++) {
      if (c.n % rw) continue;
      const rh = c.n / rw;
      if (rh > h) continue;
      for (let x = Math.max(0, c.x - rw + 1); x <= Math.min(c.x, w - rw); x++)
        for (let y = Math.max(0, c.y - rh + 1); y <= Math.min(c.y, h - rh); y++) {
          const r = { x, y, w: rw, h: rh };
          r.cells = cellsOf(r, w);
          if (r.cells.every((k) => clueAt[k] === -1 || clueAt[k] === i)) list.push(r);
        }
    }
    return list;
  });
}

// One pass of the two deductions a person makes:
//  1. squares shared by every option for a clue are spoken for;
//  2. a square only one clue can reach must go to that clue.
function deduce(w, h, cand) {
  let changed = false;
  const must = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < cand.length; i++) {
    if (!cand[i].length) return null;
    const count = new Map();
    for (const r of cand[i]) for (const k of r.cells) count.set(k, (count.get(k) || 0) + 1);
    for (const [k, n] of count) if (n === cand[i].length) {
      if (must[k] !== -1 && must[k] !== i) return null;
      must[k] = i;
    }
  }
  for (let i = 0; i < cand.length; i++) {
    const keep = cand[i].filter((r) => r.cells.every((k) => must[k] === -1 || must[k] === i));
    if (keep.length !== cand[i].length) { cand[i] = keep; changed = true; }
    if (!keep.length) return null;
  }
  const reach = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < cand.length; i++) for (const r of cand[i]) for (const k of r.cells)
    if (reach[k] === -1) reach[k] = i; else if (reach[k] !== i) reach[k] = -2;
  for (let k = 0; k < w * h; k++) if (reach[k] === -1) return null;
  for (let i = 0; i < cand.length; i++) {
    if (cand[i].length < 2) continue;
    const need = [...new Set(cand[i].flatMap((r) => r.cells))].filter((k) => reach[k] === i);
    if (!need.length) continue;
    const keep = cand[i].filter((r) => need.every((k) => r.cells.includes(k)));
    if (keep.length !== cand[i].length) { cand[i] = keep; changed = true; }
    if (!keep.length) return null;
  }
  return { changed };
}

// Solves by deduction alone. solved === true proves the answer is unique.
export function solve(w, h, clues) {
  const cand = candidates(w, h, clues);
  const start = cand.reduce((n, c) => n + c.length, 0);
  let rounds = 0;
  for (;;) {
    const step = deduce(w, h, cand);
    if (!step) return { solved: false, dead: true, cand, rounds };
    if (!step.changed) break;
    rounds++;
  }
  return { solved: cand.every((c) => c.length === 1), cand, rounds, effort: rounds * 4 + (start - clues.length) / clues.length };
}

// Independent check used by the build script: counts solutions by brute force.
export function countSolutions(w, h, clues, limit = 2) {
  const cand = candidates(w, h, clues);
  const by = Array.from({ length: w * h }, () => []);
  cand.forEach((list, i) => list.forEach((r) => by[r.cells[0]].push([i, r])));
  const taken = new Uint8Array(w * h), used = new Uint8Array(clues.length);
  let found = 0;
  (function walk(k) {
    while (k < w * h && taken[k]) k++;
    if (k === w * h) { found++; return; }
    for (const [i, r] of by[k]) {
      if (used[i] || r.cells.some((c) => taken[c])) continue;
      used[i] = 1; r.cells.forEach((c) => { taken[c] = 1; });
      walk(k + 1);
      used[i] = 0; r.cells.forEach((c) => { taken[c] = 0; });
      if (found >= limit) return;
    }
  })(0);
  return found;
}

export function generate(w, h, seed, maxArea = 16) {
  const rand = rng(seed);
  for (;;) {
    const plots = partition(w, h, rand, maxArea);
    const place = (r) => ({ x: r.x + ((rand() * r.w) | 0), y: r.y + ((rand() * r.h) | 0), n: r.w * r.h });
    const clues = plots.map(place);
    for (let tries = 0; tries < 40; tries++) {
      const s = solve(w, h, clues);
      if (s.solved) return { w, h, clues, plots, effort: s.effort };
      // Move only the numbers that are still ambiguous.
      s.cand.forEach((c, i) => { if (c.length !== 1 && rand() < 0.6) clues[i] = place(plots[i]); });
    }
  }
}

export const sameRect = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Index of the clue a plot satisfies, or -1.
export function clueFor(puzzle, r) {
  let hit = -1;
  for (let i = 0; i < puzzle.clues.length; i++) {
    const c = puzzle.clues[i];
    if (c.x < r.x || c.x >= r.x + r.w || c.y < r.y || c.y >= r.y + r.h) continue;
    if (hit !== -1) return -1;
    hit = i;
  }
  return hit !== -1 && puzzle.clues[hit].n === r.w * r.h ? hit : -1;
}

// The next thing worth telling the player.
export function hint(puzzle, placed) {
  const wrong = placed.find((r) => !puzzle.plots.some((p) => sameRect(p, r)));
  if (wrong) return { kind: 'wrong', plot: wrong };
  const done = new Set(placed.map((r) => clueFor(puzzle, r)));
  const cand = candidates(puzzle.w, puzzle.h, puzzle.clues);
  done.forEach((i) => { cand[i] = [{ ...puzzle.plots[i], cells: cellsOf(puzzle.plots[i], puzzle.w) }]; });
  for (let pass = 0; pass < 60; pass++) {
    const i = cand.findIndex((c, k) => c.length === 1 && !done.has(k));
    if (i !== -1) return { kind: 'next', clue: i, plot: puzzle.plots[i] };
    const step = deduce(puzzle.w, puzzle.h, cand);
    if (!step || !step.changed) break;
  }
  const i = puzzle.clues.findIndex((c, k) => !done.has(k));
  return i === -1 ? null : { kind: 'next', clue: i, plot: puzzle.plots[i] };
}
