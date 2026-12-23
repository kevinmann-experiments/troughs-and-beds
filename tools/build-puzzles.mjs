// node tools/build-puzzles.mjs  ->  writes js/puzzles.js
import { writeFileSync } from 'node:fs';
import { generate, solve, countSolutions } from '../js/engine.js';
const plan = {
  spring: [[4,4],[5,5],[5,5],[5,5],[5,6],[5,6],[6,6],[6,6],[6,6],[6,7],[6,7],[6,7]],
  summer: [[7,7],[7,7],[7,7],[7,7],[7,8],[7,8],[7,8],[7,8],[8,8],[8,8],[8,8],[8,8]],
  autumn: [[8,8],[8,8],[8,9],[8,9],[8,9],[8,9],[8,10],[8,10],[9,9],[9,9],[9,9],[9,9]],
  winter: [[9,10],[9,10],[9,10],[9,10],[10,10],[10,10],[10,10],[10,11],[10,11],[10,12],[10,12],[10,12]],
};
const POOL = 90, seen = new Set(), out = {};
let total = 0;
for (const [season, sizes] of Object.entries(plan)) {
  out[season] = [];
  sizes.forEach(([w, h], i) => {
    const maxArea = w <= 4 ? 6 : w <= 5 ? 9 : w <= 6 ? 12 : 16;
    const pool = [];
    for (let k = 0; k < POOL; k++) pool.push(generate(w, h, `${season}-${i}-${k}`, maxArea));
    pool.sort((a, b) => a.effort - b.effort);
    // Difficulty climbs inside runs of the same size.
    const run = sizes.filter((s) => s[0] === w && s[1] === h).length;
    const at = i - sizes.findIndex((s) => s[0] === w && s[1] === h);
    let k = Math.round((0.25 + 0.7 * (run === 1 ? 0.2 : at / (run - 1))) * (POOL - 1));
    const key = (p) => JSON.stringify([p.w, p.h, p.clues]);
    // Skip anything that shares too many plots with a patch already chosen.
    const near = (p) => Object.values(out).flat().some((q) => q[0] === w && q[1] === h &&
      p.plots.filter((r) => q[2].some((c) => c[2] === r.x && c[3] === r.y && c[4] === r.w && c[5] === r.h)).length > p.plots.length * 0.34);
    for (let n = 0; n < POOL && (seen.has(key(pool[k])) || near(pool[k])); n++) k = (k + 1) % POOL;
    const p = pool[k];
    seen.add(key(p));
    if (!solve(w, h, p.clues).solved) throw new Error('needs guessing');
    if (countSolutions(w, h, p.clues) !== 1) throw new Error('not unique');
    out[season].push([w, h, p.clues.map((c, j) => [c.x, c.y, p.plots[j].x, p.plots[j].y, p.plots[j].w, p.plots[j].h])]);
    total++;
  });
}
writeFileSync(new URL('../js/puzzles.js', import.meta.url),
  `// Built by tools/build-puzzles.mjs. Original puzzles, each with one solution reachable without guessing.\n` +
  `// [columns, rows, [[numberX, numberY, plotX, plotY, plotW, plotH], ...]]\nexport const PUZZLES = {\n` +
  Object.entries(out).map(([s, l]) => `  ${s}: [\n${l.map((p) => '    ' + JSON.stringify(p)).join(',\n')},\n  ],`).join('\n') + `\n};\n`);
const hist = {};
Object.values(out).flat().forEach((p) => p[2].forEach((c) => { const n = c[4] * c[5]; hist[n] = (hist[n] || 0) + 1; }));
console.log(total, 'puzzles, all verified unique by a second solver. Sizes used:', hist);
for (const s of [[6,6],[9,10],[10,12]]) { const t = performance.now(); for (let i = 0; i < 30; i++) generate(...s, 't' + i); console.log(s.join('x'), 'avg ms', ((performance.now() - t) / 30).toFixed(1)); }
