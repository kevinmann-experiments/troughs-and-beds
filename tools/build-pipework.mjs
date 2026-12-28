// node tools/build-pipework.mjs
// Adds Pipework patches to js/pipework.js until each kind has as many as `sizes` asks for.
// Progress is saved by kind and number, so patches already in the file are never
// changed, moved or removed: only add to the end.
import { writeFileSync, existsSync } from 'node:fs';
import { makePipes, unpackPipes, solve, countSolutions } from '../js/pipes.js';

const sizes = [[5, 5], [6, 6], [7, 7], [8, 8], [8, 10], [10, 10]].flatMap((s) => [s, s, s, s]);
const file = new URL('../js/pipework.js', import.meta.url);
const out = existsSync(file) ? structuredClone((await import(file)).PIPES) : { ring: [], run: [] };
let added = 0;
for (const kind of ['ring', 'run']) for (let i = out[kind].length; i < sizes.length; i++) {
  const [w, h] = sizes[i], density = 0.62 - 0.03 * Math.floor(i / 4) - 0.01 * (i % 4);
  out[kind].push(makePipes(w, h, `${kind}/${i + 1}`, { run: kind === 'run', density }));
  added++;
}
for (const [kind, list] of Object.entries(out)) list.forEach((entry, i) => {
  const p = unpackPipes(entry);
  if (solve(p.L, p.grid, p.pe) !== 'solved') throw new Error(`${kind} ${i + 1} cannot be reasoned out`);
  if (countSolutions(p.L, p.grid, p.pe) !== 1) throw new Error(`${kind} ${i + 1} is not unique`);
});
writeFileSync(file,
  `// Built by tools/build-pipework.mjs. Original puzzles, each with one answer.\n` +
  `// Progress is saved by kind and number: add patches at the end, never reorder them.\n` +
  `// [columns, rows, numbers ('.' for none), answer (one digit per line), run ends]\nexport const PIPES = {\n` +
  Object.entries(out).map(([k, l]) => `  ${k}: [\n${l.map((p) => '    ' + JSON.stringify(p)).join(',\n')},\n  ],`).join('\n') + `\n};\n`);
console.log(`${added} added, ${out.ring.length + out.run.length} in all, each solved and counted.`);
