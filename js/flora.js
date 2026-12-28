// Every plot size has its own plant. All artwork is drawn here once, into
// sprites, and reused by the board, the home garden and the icons.
import { rng } from './engine.js';

const TAU = Math.PI * 2;
const PX = 192;

// per: plants per square. tall: full height in squares. head: flower width in squares.
export const PLANTS = {
  2: { name: 'Viola', color: '#7a4fc0', per: 4.5, tall: 0.34, head: 0.42, leaf: 'fern' },
  3: { name: 'Daisy', color: '#f2b91d', per: 4.5, tall: 0.42, head: 0.4, leaf: 'spoon' },
  4: { name: 'Tulip', color: '#ef5d57', per: 3.6, tall: 0.78, head: 0.42, leaf: 'blade' },
  5: { name: 'Poppy', color: '#f0642a', per: 3.2, tall: 0.86, head: 0.54, leaf: 'fern' },
  6: { name: 'Lavender', color: '#8c74dc', per: 4.2, tall: 0.92, head: 0.34, leaf: 'needle', spike: 0.56 },
  7: { name: 'Cornflower', color: '#2f63d6', per: 4, tall: 0.8, head: 0.44, leaf: 'needle' },
  8: { name: 'Cosmos', color: '#ea5fa2', per: 3.2, tall: 0.92, head: 0.54, leaf: 'fern' },
  9: { name: 'Sunflower', color: '#f3a712', per: 2, tall: 1.3, head: 0.74, leaf: 'heart' },
  10: { name: 'Foxglove', color: '#c43d8e', per: 2.8, tall: 1.2, head: 0.52, leaf: 'spoon', spike: 0.92 },
  12: { name: 'Dahlia', color: '#b3224c', per: 2.4, tall: 0.86, head: 0.66, leaf: 'heart' },
  14: { name: 'Hydrangea', color: '#5b8fe0', per: 1.9, tall: 0.74, head: 0.8, leaf: 'heart' },
};
// Vegetables grow in the Troughs game. Keys start at 101 so they never meet a plot size.
export const VEG = {
  101: { name: 'Cabbage', color: '#6fae52', per: 1.1, tall: 0.14, head: 0.8, leaf: 'heart' },
  102: { name: 'Carrot', color: '#f08a1c', per: 2.8, tall: 0.2, head: 0.44, leaf: 'fern' },
  103: { name: 'Tomato', color: '#e8402e', per: 1.5, tall: 0.86, head: 0.5, leaf: 'fern' },
  104: { name: 'Pumpkin', color: '#f08a1c', per: 0.9, tall: 0.12, head: 0.8, leaf: 'heart' },
  105: { name: 'Lettuce', color: '#9ccc52', per: 1.6, tall: 0.12, head: 0.62, leaf: 'spoon' },
  106: { name: 'Beetroot', color: '#c93a6a', per: 2.1, tall: 0.2, head: 0.52, leaf: 'spoon' },
  107: { name: 'Runner bean', color: '#e8402e', per: 2.3, tall: 1.2, head: 0.3, leaf: 'heart' },
};
export const plantKey = (n) => (VEG[n] ? n : n >= 14 ? 14 : n);
export const plantFor = (n) => VEG[n] || PLANTS[n >= 14 ? 14 : n] || PLANTS[2];

function sheet(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'));
  // Half-size copies keep small drawings crisp instead of shimmering.
  const mips = [c];
  while (mips.at(-1).height > 20) {
    const from = mips.at(-1), to = document.createElement('canvas');
    to.width = Math.max(1, from.width >> 1); to.height = from.height >> 1;
    const g = to.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, to.width, to.height);
    mips.push(to);
  }
  return mips;
}
export function pick(mips, px) {
  let i = 0;
  while (i < mips.length - 1 && mips[i + 1].height >= px) i++;
  return mips[i];
}
const flower = (paint) => sheet(PX, PX, (g) => { g.translate(PX / 2, PX / 2); g.scale(PX / 2.12, PX / 2.12); paint(g); });

// A petal pointing up from the origin. notch > 0 dents the tip, < 0 points it.
function petal(g, len, wide, colors, { notch = 0, from = 0.06, shade = 0.3, veins = 0, vein = '#0003' } = {}) {
  const w = wide / 2;
  g.beginPath();
  g.moveTo(0, -from);
  g.bezierCurveTo(-w * 0.55, -len * 0.3, -w * 1.25, -len * 0.62, -w * 0.62, -len * 0.93);
  if (notch > 0) { g.quadraticCurveTo(-w * 0.3, -len * 1.05, 0, -len * (1 - notch)); g.quadraticCurveTo(w * 0.3, -len * 1.05, w * 0.62, -len * 0.93); }
  else g.quadraticCurveTo(0, -len * (1.06 - notch), w * 0.62, -len * 0.93);
  g.bezierCurveTo(w * 1.25, -len * 0.62, w * 0.55, -len * 0.3, 0, -from);
  const f = g.createLinearGradient(0, 0, 0, -len);
  colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
  g.fillStyle = f;
  g.save();
  g.shadowColor = `rgba(30,8,30,${shade})`; g.shadowBlur = 7; g.shadowOffsetY = 1.5;
  g.fill();
  g.restore();
  g.lineWidth = 0.012; g.strokeStyle = 'rgba(255,255,255,.28)'; g.stroke();
  if (veins) {
    g.lineWidth = 0.012; g.strokeStyle = vein;
    for (let i = 0; i < veins; i++) {
      const a = (i / Math.max(1, veins - 1) - 0.5) * w * 1.1;
      g.beginPath(); g.moveTo(a * 0.25, -len * 0.28); g.quadraticCurveTo(a * 0.9, -len * 0.6, a, -len * 0.84); g.stroke();
    }
  }
}
function ring(g, n, turn, draw) {
  for (let i = 0; i < n; i++) { g.save(); g.rotate(turn + (i / n) * TAU); draw(i); g.restore(); }
}
function dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function dome(g, r, light, dark, seeds, grain) {
  const f = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  f.addColorStop(0, light); f.addColorStop(1, dark);
  g.save(); g.shadowColor = 'rgba(40,20,0,.45)'; g.shadowBlur = 8; dot(g, 0, 0, r, f); g.restore();
  for (let i = 1; i < seeds; i++) { // sunflower spiral
    const a = i * 2.39996, d = r * 0.94 * Math.sqrt(i / seeds);
    dot(g, Math.cos(a) * d, Math.sin(a) * d, r * 0.055, grain[i % grain.length]);
  }
}

const HEADS = {
  2(g, v) {
    const up = ['#6b3fb5', '#8d4bc0', '#4d3aa8'][v], side = ['#a98ae6', '#d3a3e8', '#8d90ea'][v];
    [-0.42, 0.42].forEach((a) => { g.save(); g.rotate(a); petal(g, 0.98, 0.95, [up, up, '#5a2f9f']); g.restore(); });
    [-1.62, 1.62].forEach((a) => { g.save(); g.rotate(a); petal(g, 0.86, 0.8, ['#fff3c4', side, side], { veins: 3, vein: '#4a218088' }); g.restore(); });
    g.save(); g.rotate(Math.PI); petal(g, 0.95, 1.12, ['#ffb300', '#ffd84a', '#fff0a8'], { veins: 5, vein: '#4a2180aa', notch: 0.05 }); g.restore();
    dot(g, 0, 0.02, 0.1, '#ff9d00'); dot(g, 0, -0.03, 0.045, '#fff7d6');
  },
  3(g, v) {
    const tip = ['#ffffff', '#ffe3ec', '#fffdf2'][v];
    ring(g, 17, 0.1, () => petal(g, 1, 0.27, ['#dfe7d8', '#f3f5ee', tip], { shade: 0.22 }));
    ring(g, 15, 0.28, () => petal(g, 0.86, 0.25, ['#e8ecdf', '#ffffff', '#ffffff'], { shade: 0.2 }));
    dome(g, 0.32, '#ffe45c', '#eda200', 70, ['#fff09a', '#d98b00', '#ffd12e']);
  },
  4(g, v) {
    const [a, b, c] = [['#c42f45', '#ee5a57', '#ff9b86'], ['#c62f69', '#ef6a97', '#ffb3c6'], ['#d1531f', '#f68a4c', '#ffc78a']][v];
    ring(g, 3, 0.52, () => petal(g, 0.98, 1.02, [a, b, c], { notch: -0.1, veins: 3, vein: '#ffffff2e' }));
    ring(g, 3, -0.52, () => petal(g, 0.86, 0.94, [a, b, c], { notch: -0.1, veins: 3, vein: '#ffffff2e' }));
    ring(g, 6, 0, () => petal(g, 0.36, 0.3, ['#2b1626', '#6b2036', '#f6cf4f'], { shade: 0 }));
    ring(g, 6, 0.3, () => { g.lineWidth = 0.03; g.strokeStyle = '#efe08a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.22); g.stroke(); dot(g, 0, -0.24, 0.042, '#2b1626'); });
    dot(g, 0, 0, 0.09, '#d9e39a');
  },
  5(g, v) {
    const [a, b, c] = [['#d8380f', '#f4622b', '#ff9a4d'], ['#c9271a', '#ea4334', '#ff8a6a'], ['#e07a0c', '#f99a26', '#ffcb66']][v];
    ring(g, 3, 0.2, () => petal(g, 1, 1.5, [a, b, c], { notch: 0.05, veins: 9, vein: '#7d150022' }));
    ring(g, 3, 1.25, () => petal(g, 0.86, 1.3, [a, b, c], { notch: 0.07, veins: 9, vein: '#7d150022' }));
    ring(g, 6, 0.2, () => { g.fillStyle = '#35122188'; g.beginPath(); g.ellipse(0, -0.24, 0.09, 0.15, 0, 0, TAU); g.fill(); });
    ring(g, 26, 0, (i) => { const l = 0.24 + (i % 3) * 0.05; g.lineWidth = 0.018; g.strokeStyle = '#2a1020'; g.beginPath(); g.moveTo(0, -0.1); g.lineTo(0, -l); g.stroke(); dot(g, 0, -l, 0.03, i % 2 ? '#f3cf57' : '#2a1020'); });
    dome(g, 0.14, '#cfe08c', '#7c9a45', 0, []);
    ring(g, 8, 0, () => { g.lineWidth = 0.022; g.strokeStyle = '#4d6428'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.12); g.stroke(); });
  },
  6(g, v) { floretBall(g, [['#7a60cf', '#a18cec', '#cfc2ff'], ['#6c55c6', '#9380e4', '#c0b4fb'], ['#8a62cc', '#b18be8', '#dcc6ff']][v], 34, 0.88, 0.2, 5, v); },
  7(g, v) {
    const [a, b] = [['#1f49b8', '#5f92f5'], ['#2a3fb0', '#6d84f2'], ['#1a62c4', '#62aef6']][v];
    ring(g, 11, 0, (i) => {
      const l = 1 - (i % 2) * 0.1;
      g.save(); g.shadowColor = 'rgba(8,12,50,.4)'; g.shadowBlur = 6;
      const f = g.createLinearGradient(0, -0.2, 0, -l); f.addColorStop(0, a); f.addColorStop(1, b);
      g.fillStyle = f; g.beginPath(); g.moveTo(-0.03, -0.1); g.lineTo(-0.21, -l * 0.82);
      g.lineTo(-0.15, -l); g.lineTo(-0.08, -l * 0.84); g.lineTo(0, -l * 1.04); g.lineTo(0.08, -l * 0.84); g.lineTo(0.15, -l); g.lineTo(0.21, -l * 0.82); g.lineTo(0.03, -0.1); g.fill(); g.restore();
    });
    ring(g, 14, 0.2, () => petal(g, 0.46, 0.13, ['#3b1d7a', '#6a3cc0', '#a77bee'], { notch: -0.1, shade: 0.3 }));
    ring(g, 9, 0, () => petal(g, 0.27, 0.1, ['#2b1560', '#8d55d8', '#ffd3f4'], { shade: 0.2 }));
  },
  8(g, v) {
    const [a, b, c] = [['#c92f7e', '#ec6cab', '#ffb0d3'], ['#d95a96', '#f7a3c8', '#ffdcea'], ['#a81e63', '#d93f8c', '#f58abb']][v];
    ring(g, 8, 0, (i) => petal(g, i % 2 ? 1 : 0.96, 0.7, [a, b, c], { notch: 0.09, veins: 4, vein: '#8a0d4c30' }));
    dome(g, 0.21, '#ffe768', '#e39a06', 40, ['#fff2a0', '#b86c00', '#ffcf2a']);
  },
  9(g, v) {
    const [a, b, c] = [['#d97a00', '#f7ad12', '#ffd54a'], ['#cf6700', '#f39a10', '#ffc83a'], ['#e08c00', '#fbbf24', '#ffe36e']][v];
    ring(g, 19, 0, () => petal(g, 1, 0.34, [a, b, c], { notch: -0.12, veins: 2, vein: '#a04e0030' }));
    ring(g, 17, 0.17, () => petal(g, 0.88, 0.3, [a, b, c], { notch: -0.12, veins: 2, vein: '#a04e0030' }));
    dome(g, 0.45, '#7a4420', '#2f170c', 150, ['#a5622a', '#1f0e07', '#c98a3a']);
    ring(g, 26, 0, () => dot(g, 0, -0.42, 0.028, '#e0a03c'));
  },
  10(g, v) {
    const [a, b, c] = [['#8f1f68', '#cc4a9a', '#f3a3d0'], ['#7c2a86', '#b85bc4', '#e8b0ee'], ['#a82a5c', '#e0608f', '#ffc0d4']][v];
    ring(g, 7, 0, () => { g.translate(0, -0.6); bell(g, 0.36, a, b, c); });
    ring(g, 5, 0.4, () => { g.translate(0, -0.27); bell(g, 0.27, a, b, c); });
    ring(g, 5, 0, () => dot(g, 0, -0.08, 0.07, '#b8c66a'));
  },
  12(g, v) {
    const p = [['#6d0f2f', '#a81f48', '#d84a68'], ['#7c1233', '#c02a52', '#f0718a'], ['#a83a2c', '#e0694f', '#ffb08c']][v];
    [[18, 1, 0.36], [17, 0.86, 0.34], [15, 0.7, 0.3], [12, 0.53, 0.26], [9, 0.36, 0.2], [5, 0.2, 0.14]].forEach(([n, l, w], i) =>
      ring(g, n, i * 0.21, () => petal(g, l, w, p, { notch: -0.12, shade: 0.42 })));
  },
  101(g, v) {
    const [a, b, c] = [['#3f7d3a', '#6fae52', '#b9dc8c'], ['#3a7a4a', '#69ab66', '#b4dba0'], ['#56793a', '#8fb357', '#d2e39a']][v];
    ring(g, 7, 0.2, () => petal(g, 1, 1.02, [a, b, b], { veins: 5, vein: '#ffffff30', notch: 0.04 }));
    ring(g, 6, 0.6, () => petal(g, 0.74, 0.88, [a, b, c], { veins: 3, vein: '#ffffff38' }));
    ring(g, 5, 0.1, () => petal(g, 0.5, 0.68, [b, c, c], { shade: 0.25 }));
    dome(g, 0.26, '#eef7cf', c, 0, []);
  },
  102(g, v) {
    const gr = [['#3f8a3c', '#7dc356'], ['#4a8f45', '#8fcf62'], ['#39803a', '#74b84f']][v];
    g.save(); g.shadowColor = 'rgba(8,30,15,.4)'; g.shadowBlur = 5; ring(g, 9, v, (i) => leaf(g, 'fern', i % 2 ? 1 : 0.8, gr)); g.restore();
    dome(g, 0.25, '#ffb04a', '#e06a0a', 0, []); dot(g, 0, 0, 0.07, '#7dc356');
  },
  103(g, v) {
    const [a, b] = [['#b81f14', '#f4573f'], ['#c23a10', '#f47a2e'], ['#a81a2a', '#ec4f5a']][v];
    for (const [x, y, r] of [[-0.44, 0.3, 0.5], [0.46, 0.26, 0.46], [0, -0.4, 0.52]]) {
      g.save(); g.translate(x, y); dome(g, r, b, a, 0, []); dot(g, -r * 0.36, -r * 0.4, r * 0.17, '#ffffff70');
      g.fillStyle = '#3f7d3a'; ring(g, 5, x * 3, () => { g.beginPath(); g.ellipse(0, -r * 0.22, r * 0.075, r * 0.25, 0, 0, TAU); g.fill(); }); g.restore();
    }
  },
  104(g, v) {
    const [a, b, c] = [['#c9560a', '#f08a1c', '#ffc35a'], ['#b9480c', '#e2701a', '#ffa94a'], ['#c9780a', '#f2a21e', '#ffd774']][v];
    g.save(); g.shadowColor = 'rgba(40,15,0,.45)'; g.shadowBlur = 8; g.fillStyle = a; g.beginPath(); g.ellipse(0, 0.06, 0.96, 0.8, 0, 0, TAU); g.fill(); g.restore();
    for (const [x, w] of [[-0.6, 0.36], [0.6, 0.36], [-0.32, 0.4], [0.32, 0.4], [0, 0.36]]) {
      const f = g.createLinearGradient(0, -0.8, 0, 0.85); f.addColorStop(0, c); f.addColorStop(0.45, b); f.addColorStop(1, a);
      g.fillStyle = f; g.beginPath(); g.ellipse(x, 0.06, w, 0.8 - Math.abs(x) * 0.22, 0, 0, TAU); g.fill(); g.lineWidth = 0.022; g.strokeStyle = '#7a2e0050'; g.stroke();
    }
    g.fillStyle = '#5d7a2c'; g.beginPath(); g.moveTo(-0.1, -0.66); g.quadraticCurveTo(-0.12, -0.98, 0.14, -1); g.lineTo(0.2, -0.9); g.quadraticCurveTo(0.08, -0.86, 0.1, -0.66); g.fill();
  },
  105(g, v) {
    const [a, b, c] = [['#5e9c3a', '#9ccc52', '#dcf09a'], ['#7a3f4a', '#a8805c', '#c8d77a'], ['#4f9440', '#8fc95f', '#d6f0a2']][v];
    [[11, 1, 0.5], [10, 0.8, 0.46], [8, 0.6, 0.4], [6, 0.4, 0.32]].forEach(([n, l, w], i) => ring(g, n, i * 0.3, () => petal(g, l, w, [a, b, c], { notch: 0.12, shade: 0.3 })));
    dot(g, 0, 0, 0.12, c);
  },
  106(g, v) {
    const [a, b] = [['#2f6b3a', '#5a9a4a'], ['#4d2f4a', '#7a5670'], ['#356f3c', '#6aa552']][v];
    ring(g, 8, 0.2, (i) => petal(g, i % 2 ? 1 : 0.82, 0.5, [a, b, b], { veins: 3, vein: '#d81b60bb' }));
    dome(g, 0.27, '#d5497a', '#7a1238', 0, []);
  },
  107(g, v) {
    const [a, b] = [['#c81e1e', '#ff5a3c'], ['#d0342a', '#ff7a5a'], ['#b81a3a', '#f0506a']][v];
    ring(g, 5, v, () => { g.translate(0, -0.5); petal(g, 0.5, 0.62, [a, b, b], { notch: 0.1 }); g.rotate(Math.PI); petal(g, 0.42, 0.5, [a, a, b]); });
    dot(g, 0, 0, 0.16, '#6fae52');
  },
  14(g, v) { floretBall(g, [['#4775cf', '#7da9ee', '#c3dcff'], ['#6d6bd0', '#a19bee', '#dcd6ff'], ['#3d8fc4', '#7cc3e6', '#c8ecf7']][v], 46, 0.96, 0.235, 4, v + 5); },
};
function floretBall(g, [a, b, c], n, r, size, petals, seed) {
  const rand = rng('ball' + seed);
  dot(g, 0, 0, r * 0.92, a);
  for (let i = n; i > 0; i--) {
    const t = i * 2.39996, d = r * 0.86 * Math.sqrt(i / n), lift = 1 - d / r;
    g.save(); g.translate(Math.cos(t) * d, Math.sin(t) * d); g.rotate(rand() * TAU);
    const s = size * (0.8 + rand() * 0.35);
    g.save(); g.shadowColor = 'rgba(15,15,70,.4)'; g.shadowBlur = 5; g.fillStyle = lift > 0.45 ? c : lift > 0.18 ? b : a;
    if (rand() > 0.72) g.fillStyle = c;
    ring(g, petals, 0, () => { g.beginPath(); g.ellipse(0, -s * 0.55, s * 0.48, s * 0.58, 0, 0, TAU); g.fill(); });
    g.restore(); dot(g, 0, 0, s * 0.17, '#fff8dc'); g.restore();
  }
}
function bell(g, s, a, b, c) {
  g.save(); g.scale(s, s); g.shadowColor = 'rgba(40,0,40,.4)'; g.shadowBlur = 6;
  const f = g.createLinearGradient(-0.7, 0, 0.8, 0.4); f.addColorStop(0, c); f.addColorStop(0.45, b); f.addColorStop(1, a);
  g.fillStyle = f; g.beginPath(); g.moveTo(-0.3, -0.85); g.bezierCurveTo(-0.75, -0.5, -0.6, 0.3, -0.85, 0.75);
  g.quadraticCurveTo(0, 1.2, 0.85, 0.75); g.bezierCurveTo(0.6, 0.3, 0.75, -0.5, 0.3, -0.85); g.quadraticCurveTo(0, -1.02, -0.3, -0.85); g.fill(); g.restore();
  g.save(); g.scale(s, s); g.fillStyle = '#fbe3f1'; g.beginPath(); g.ellipse(0, 0.72, 0.58, 0.2, 0, 0, TAU); g.fill();
  [[-0.25, 0.7], [0.05, 0.78], [0.28, 0.68]].forEach(([x, y]) => dot(g, x, y, 0.075, '#7a1450')); g.restore();
}

// Side views, used once the garden tips up. Spikes hang from the top of the stem.
const SIDES = {
  4: (v) => flower((g) => {
    const [a, b, c] = [['#b9283f', '#ee5a57', '#ffa18b'], ['#bd2862', '#ef6a97', '#ffbccd'], ['#cb4a1a', '#f68a4c', '#ffcf96']][v];
    const side = (m) => { g.save(); g.scale(m, 1); g.fillStyle = a; g.beginPath(); g.moveTo(0, 0.95); g.bezierCurveTo(0.95, 0.9, 0.85, -0.1, 0.62, -0.92); g.bezierCurveTo(0.2, -0.6, -0.1, 0, 0, 0.95); g.fill(); g.restore(); };
    side(1); side(-1);
    g.save(); g.shadowColor = 'rgba(80,0,20,.4)'; g.shadowBlur = 10;
    const f = g.createLinearGradient(-0.5, -0.8, 0.5, 0.9); f.addColorStop(0, c); f.addColorStop(0.5, b); f.addColorStop(1, a);
    g.fillStyle = f; g.beginPath(); g.moveTo(0, 0.98); g.bezierCurveTo(-0.95, 0.8, -0.72, -0.2, 0, -0.98); g.bezierCurveTo(0.72, -0.2, 0.95, 0.8, 0, 0.98); g.fill(); g.restore();
    g.strokeStyle = '#ffffff55'; g.lineWidth = 0.03;
    [-0.2, 0, 0.2].forEach((x) => { g.beginPath(); g.moveTo(x * 0.5, 0.75); g.quadraticCurveTo(x * 1.7, 0.1, x * 0.4, -0.7); g.stroke(); });
  }),
  6: (v) => sheet(PX / 2, PX, (g) => {
    const [a, b, c] = [['#6a50c0', '#9a84ea', '#d2c6ff'], ['#5c47b6', '#8a77e0', '#c3b8fc'], ['#7a54be', '#aa84e6', '#e0ccff']][v], rand = rng('lav' + v);
    g.translate(PX / 4, 0);
    for (let i = 0; i < 11; i++) {
      const y = PX * (0.95 - i * 0.082), w = PX * (0.17 - Math.abs(i - 3.5) * 0.012);
      for (let k = -2; k <= 2; k++) {
        g.save(); g.translate(k * w * 0.42, y - Math.abs(k) * -2); g.rotate(k * 0.42);
        g.fillStyle = [c, b, a, b][(k + 2 + i + (rand() * 2 | 0)) % 4];
        g.beginPath(); g.ellipse(0, -4, w * 0.27, PX * 0.052, 0, 0, TAU); g.fill(); g.restore();
      }
    }
  }),
  102: (v) => flower((g) => { // carrot tops, with the shoulder of the root showing
    const gr = [['#3f8a3c', '#7dc356'], ['#4a8f45', '#8fcf62'], ['#39803a', '#74b84f']][v];
    g.translate(0, 0.72);
    for (const k of [-3, 3, -2, 2, -1, 1, 0]) { g.save(); g.rotate(k * 0.3); leaf(g, 'fern', 1.62 - Math.abs(k) * 0.14, gr); g.restore(); }
    const f = g.createLinearGradient(-0.3, 0, 0.3, 0); f.addColorStop(0, '#ffb04a'); f.addColorStop(1, '#d9620a');
    g.fillStyle = f; g.beginPath(); g.moveTo(-0.3, 0.06); g.quadraticCurveTo(0, -0.3, 0.3, 0.06); g.lineTo(0.22, 0.28); g.lineTo(-0.22, 0.28); g.fill();
  }),
  10: (v) => sheet(PX / 2, PX, (g) => {
    const [a, b, c] = [['#8f1f68', '#cc4a9a', '#f3a3d0'], ['#7c2a86', '#b85bc4', '#e8b0ee'], ['#a82a5c', '#e0608f', '#ffc0d4']][v];
    g.translate(PX / 4, 0);
    for (let i = 9; i >= 0; i--) {
      const y = PX * (0.09 + i * 0.09), s = PX * (0.035 + i * 0.0085);
      if (i < 2) { dot(g, 0, y, s * 0.9, '#b9c878'); continue; }
      [-1, 1, 0].forEach((k) => { if (k === 0 && i % 2) return; g.save(); g.translate(k * s * 1.05, y); g.rotate(-k * 0.55); bell(g, s, a, b, c); g.restore(); });
    }
  }),
};

// Foliage: a rosette seen from above and a tuft seen from the side.
const GREENS = { fern: ['#4f8a3c', '#7db356'], spoon: ['#4a8f45', '#86bd5c'], blade: ['#3f8565', '#7fb893'], needle: ['#6b9374', '#a4c29b'], heart: ['#2f7440', '#63a64f'] };
function leaf(g, kind, len, [dark, light]) {
  const wide = { fern: 0.16, spoon: 0.34, blade: 0.26, needle: 0.09, heart: 0.56 }[kind] * len;
  const f = g.createLinearGradient(-wide, 0, wide, -len); f.addColorStop(0, light); f.addColorStop(1, dark);
  g.fillStyle = f; g.strokeStyle = dark;
  if (kind === 'fern') {
    g.lineWidth = len * 0.035; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
    for (let i = 1; i < 7; i++) [-1, 1].forEach((m) => { g.save(); g.translate(0, -len * i * 0.145); g.rotate(m * 0.85); g.beginPath(); g.ellipse(0, -len * 0.13, len * 0.045, len * (0.17 - i * 0.012), 0, 0, TAU); g.fill(); g.restore(); });
    return;
  }
  g.beginPath(); g.moveTo(0, 0);
  if (kind === 'heart') { g.bezierCurveTo(-wide * 0.95, -len * 0.12, -wide * 0.8, -len * 0.7, 0, -len); g.bezierCurveTo(wide * 0.8, -len * 0.7, wide * 0.95, -len * 0.12, 0, 0); }
  else { g.bezierCurveTo(-wide * 0.7, -len * 0.35, -wide * 0.6, -len * 0.8, 0, -len); g.bezierCurveTo(wide * 0.6, -len * 0.8, wide * 0.7, -len * 0.35, 0, 0); }
  g.fill();
  g.lineWidth = len * 0.02; g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(0, -len * 0.05); g.lineTo(0, -len * 0.88); g.stroke();
}
const rosette = (kind) => flower((g) => {
  const n = kind === 'needle' ? 16 : kind === 'heart' ? 6 : 8;
  g.shadowColor = 'rgba(8,30,15,.45)'; g.shadowBlur = 6;
  ring(g, n, 0, (i) => leaf(g, kind, i % 2 ? 0.98 : 0.8, GREENS[kind]));
  ring(g, n >> 1, 0.4, () => leaf(g, kind, 0.55, GREENS[kind]));
});
const tuft = (kind) => sheet(PX, PX, (g) => {
  g.translate(PX / 2, PX * 0.98); g.shadowColor = 'rgba(8,30,15,.35)'; g.shadowBlur = 5;
  const n = kind === 'needle' ? 13 : kind === 'heart' ? 5 : 7;
  for (let k = 0; k < n; k++) { const i = k % 2 ? n - 1 - (k >> 1) : k >> 1, a = (i / (n - 1) - 0.5) * (kind === 'blade' ? 1.1 : 2); g.save(); g.rotate(a); leaf(g, kind, PX * Math.min(kind === 'heart' ? 0.7 : 0.92, 0.46 / (Math.abs(Math.sin(a)) + ({ heart: 0.24, spoon: 0.16, blade: 0.13 }[kind] || 0.08))), GREENS[kind]); g.restore(); }
});

const cache = new Map();
export function art(n) {
  const key = plantKey(n);
  if (!cache.has(key)) {
    const p = plantFor(key), v = [0, 1, 2];
    cache.set(key, {
      top: v.map((i) => flower((g) => HEADS[key](g, i))),
      side: SIDES[key] ? v.map(SIDES[key]) : null,
      rosette: rosette(p.leaf), tuft: tuft(p.leaf), stem: GREENS[p.leaf][0],
    });
  }
  return cache.get(key);
}

// Fills a <canvas data-plant="6"> with that plant's flower.
export function paintIcon(canvas) {
  const n = +canvas.dataset.plant, a = art(n), px = canvas.width, g = canvas.getContext('2d');
  g.clearRect(0, 0, px, px);
  g.imageSmoothingQuality = 'high';
  if (canvas.dataset.stem) {
    // A whole plant, for the plant guide.
    const p = plantFor(n), H = canvas.height, base = H * 0.99, tall = H * (0.34 + p.tall * 0.26), x = px / 2;
    g.clearRect(0, 0, px, H);
    [[-0.24, 0.8, 1], [0.25, 0.7, 2], [0, 1, 0]].forEach(([dx, k, v]) => {
      const tx = x + dx * px * 1.05, ty = base - tall * k;
      g.strokeStyle = a.stem; g.lineWidth = px * 0.018; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + dx * px * 0.3, base); g.quadraticCurveTo(x + dx * px * 0.4, base - tall * k * 0.6, tx, ty); g.stroke();
      const s = px * (p.spike ? 0.2 : 0.18 + p.head * 0.42);
      if (p.spike) g.drawImage(a.side[v][0], tx - s / 2 * 1.2, ty - s * 0.3, s * 1.2, s * 2.4);
      else g.drawImage((a.side || a.top)[v][0], tx - s / 2, ty - s * (a.side ? 0.85 : 0.5), s, s);
    });
    g.drawImage(a.tuft[0], x - px * 0.27, base - px * 0.5, px * 0.54, px * 0.54);
    return;
  }
  if (a.side && plantFor(n).spike) { const s = px * 0.52; g.drawImage(a.side[0][0], (px - s) / 2, 0, s, px); }
  else g.drawImage((a.side || a.top)[0][0], 0, 0, px, px);
}

// One flower at any size, for the app icon (tools/brand.html).
export const paintHead = (g, n, v = 0) => HEADS[plantKey(n)](g, v);
