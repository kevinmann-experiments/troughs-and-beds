// node tools/build-puzzles.mjs
// Adds patches to js/puzzles.js until each season has as many as `plan` asks for.
// Progress is saved by season and number, so patches already in the file are never
// changed, moved or removed: only add to the end of a season.
import { writeFileSync } from 'node:fs';
import { generate, solve, countSolutions } from '../js/engine.js';
import { PUZZLES } from '../js/puzzles.js';

// Four more groups of 12 a season. Each group climbs in size, and later groups are harder.
const group = (...runs) => runs.flatMap(([w, h, n]) => Array.from({ length: n }, () => [w, h]));
const plan = {
  spring: group([5, 6, 3], [6, 6, 4], [5, 8, 2], [6, 7, 3]),
  summer: group([6, 8, 3], [7, 7, 3], [7, 8, 3], [8, 8, 3]),
  autumn: group([8, 9, 4], [8, 10, 4], [9, 9, 4]),
  winter: group([9, 10, 3], [10, 10, 3], [10, 11, 3], [10, 12, 3]),
};
const FIRST = 12, GROUPS = 4, POOL = 120;
const shape = (p) => p[2].map((c) => c.slice(2).join()); // plots only
const pack = (p) => [p.w, p.h, p.clues.map((c, j) => [c.x, c.y, p.plots[j].x, p.plots[j].y, p.plots[j].w, p.plots[j].h])];
const unpack = ([w, h, l]) => [w, h, l.map(([x, y, , , a, b]) => ({ x, y, n: a * b }))];
const out = structuredClone(PUZZLES);
const made = Object.values(out).flat();
let added = 0;
for (const [season, sizes] of Object.entries(plan)) {
  for (let i = out[season].length; i < FIRST + GROUPS * 12; i++) {
    const [w, h] = sizes[(i - FIRST) % 12], grp = Math.floor((i - FIRST) / 12);
    const pool = Array.from({ length: POOL }, (_, k) => generate(w, h, `${season}/${i + 1}/${k}`, w <= 6 ? 12 : 16)).sort((a, b) => a.effort - b.effort);
    const others = made.filter((q) => q[0] === w && q[1] === h).map((q) => new Set(shape(q)));
    const near = (p) => { const s = shape(pack(p)); return others.some((o) => s.filter((r) => o.has(r)).length > s.length * 0.4); };
    let k = Math.round((0.3 + 0.2 * grp) * (POOL - 1));
    for (let n = 0; n < POOL && near(pool[k]); n++) k = (k + 1) % POOL;
    if (near(pool[k])) throw new Error(`${season} ${i + 1}: every option is too like an earlier patch`);
    const p = pack(pool[k]);
    out[season].push(p); made.push(p); added++;
  }
}
for (const [season, list] of Object.entries(out)) list.forEach((p, i) => {
  const args = unpack(p);
  if (!solve(...args).solved) throw new Error(`${season} ${i + 1} needs guessing`);
  if (countSolutions(...args) !== 1) throw new Error(`${season} ${i + 1} is not unique`);
});
writeFileSync(new URL('../js/puzzles.js', import.meta.url),
  `// Built by tools/build-puzzles.mjs. Original puzzles, each with one solution reachable without guessing.\n` +
  `// Progress is saved by season and number: add patches at the end of a season, never reorder them.\n` +
  `// [columns, rows, [[numberX, numberY, plotX, plotY, plotW, plotH], ...]]\nexport const PUZZLES = {\n` +
  Object.entries(out).map(([s, l]) => `  ${s}: [\n${l.map((p) => '    ' + JSON.stringify(p)).join(',\n')},\n  ],`).join('\n') + `\n};\n`);
console.log(`${added} added, ${made.length} in all, every one checked by both solvers.`);
