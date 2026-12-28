// node tools/build-pipework.mjs
// Adds Troughs (pipe) patches to js/pipework.js until each kind has as many as `sizes` asks for.
// Progress is saved by kind and number, so patches already in the file are never
// changed, moved or removed: only add to the end.
import { writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { makePipes, unpackPipes, solve, countSolutions } from '../js/pipes.js';

// The first 24 of each kind, as first built. Never change these.
const sizes = [[5, 5], [6, 6], [7, 7], [8, 8], [8, 10], [10, 10]].flatMap((s) => [s, s, s, s]);
// Later patches: [columns, rows, share of squares that keep a number]. Fewer numbers is harder. Only add to the end.
const later = [
  ...Array(4).fill([8, 8, 0.48]),                                   // 25-28, summer
  ...Array(4).fill([8, 10, 0.45]), ...Array(4).fill([10, 10, 0.43]), // 29-36, autumn
  ...Array(8).fill([10, 10, 0.4]), ...Array(8).fill([10, 12, 0.4]), ...Array(8).fill([10, 12, 0.36]), // 37-60, winter
];
const total = sizes.length + later.length, span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// Which numbered patches each season shows, easiest season first. A season can grow at its end.
const seasons = { spring: span(1, 8), summer: [...span(9, 16), ...span(25, 28)], autumn: [...span(17, 20), ...span(29, 32), ...span(21, 24), ...span(33, 36)], winter: span(37, 60) };
const file = new URL('../js/pipework.js', import.meta.url);
const out = existsSync(file) ? structuredClone((await import(file)).PIPES) : { ring: [], run: [] };
let added = 0;
for (const kind of ['ring', 'run']) for (let i = out[kind].length; i < total; i++) {
  const [w, h, density = 0.62 - 0.03 * Math.floor(i / 4) - 0.01 * (i % 4)] = i < sizes.length ? sizes[i] : later[i - sizes.length];
  // Each patch is made and counted in its own process, so one that takes too long is dropped and another seed tried.
  let made = null;
  for (let attempt = 0; !made; attempt++) {
    const seed = `${kind}/${i + 1}${attempt ? '/' + attempt : ''}`, t0 = Date.now();
    const job = spawnSync(process.execPath, ['--input-type=module', '-e', `import { makePipes, unpackPipes, countSolutions } from ${JSON.stringify(new URL('../js/pipes.js', import.meta.url).href)};
      const m = makePipes(${w}, ${h}, ${JSON.stringify(seed)}, { run: ${kind === 'run'}, density: ${density} }), p = unpackPipes(m);
      if (countSolutions(p.L, p.grid, p.pe) === 1) console.log(JSON.stringify(m));`], { timeout: 15000, encoding: 'utf8' });
    if (job.status === 0 && job.stdout.trim()) made = JSON.parse(job.stdout);
    console.log(`${kind} ${i + 1} ${w}x${h} seed ${seed}: ${made ? 'made' : 'dropped'} in ${Date.now() - t0} ms`);
  }
  out[kind].push(made);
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
  Object.entries(out).map(([k, l]) => `  ${k}: [\n${l.map((p) => '    ' + JSON.stringify(p)).join(',\n')},\n  ],`).join('\n') + `\n};\n` +
  `// The numbered patches each season shows, for rings and runs alike.\nexport const PIPE_SEASONS = ${JSON.stringify(seasons)};\n`);
console.log(`${added} added, ${out.ring.length + out.run.length} in all, each solved and counted.`);
