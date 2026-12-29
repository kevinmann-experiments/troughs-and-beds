// Draws a patch. tilt 0 looks straight down (for playing); tilting up turns the
// same patch into a garden you look across. bloomAt starts the grown-up garden.
import { rng, clueFor } from './engine.js';
import { art, pick, plantFor } from './flora.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const outCubic = (t) => 1 - (1 - clamp(t)) ** 3;
const outBack = (t, s = 1.5) => { t = clamp(t) - 1; return 1 + (s + 1) * t ** 3 + s * t ** 2; };
const TILT = 0.86;
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const DRIFT = { spring: ['#ffd3df', '#fff', '#f7a9c0'], summer: ['#fff4b8', '#fff', '#ffd76b'], autumn: ['#d9542b', '#f0a02c', '#a8323a'], winter: ['#ffffff', '#eef3ff', '#dfe8ff'], pipes: ['#c9f1ff', '#ffffff', '#93dcf5'] };

export class Scene {
  constructor(canvas, { still = false, kerb = true, season = 'spring' } = {}) {
    Object.assign(this, { canvas, still, kerb, season, g: canvas.getContext('2d'), plots: [], ghosts: [], tilt: 0, tiltTo: 0, bloomAt: Infinity,
      preview: null, notes: [], stroke: null, plan: false, pipes: null, anchor: null, cursor: null, flash: null, demo: null, drift: [], flies: [], windUntil: 0, tags: 1, frame: 0, raf: 0, cover: 0 });
    this.tick = this.tick.bind(this);
  }
  setPuzzle(p) {
    this.puzzle = p; this.plots = []; this.ghosts = []; this.drift = []; this.flies = [];
    this.tilt = this.tiltTo = 0; this.bloomAt = Infinity; this.tags = 1; this.soil = null;
    this.preview = this.anchor = this.flash = this.demo = this.cursor = this.stroke = null;
    this.notes = []; this.plan = false; this.pipes = null;
    this.resize();
  }
  // Match the plots on screen to the game state, animating the difference.
  sync(rects, now = performance.now(), from = null, instant = false) {
    const same = (a, r) => a.x === r.x && a.y === r.y && a.w === r.w && a.h === r.h;
    for (const p of this.plots) if (!rects.some((r) => same(p, r))) { p.gone = now; if (!this.still && !calm.matches) this.ghosts.push(p); }
    this.plots = this.plots.filter((p) => !p.gone);
    for (const r of rects) if (!this.plots.some((p) => same(p, r))) this.plots.push(this.makePlot(r, instant ? -1e9 : now, from));
    this.plots.sort((a, b) => a.y - b.y || a.x - b.x);
    this.poke();
  }
  makePlot(r, born, from) {
    // Pipework plants straight into the soil: { plant: size } picks the flower.
    const clue = r.plant ? 0 : clueFor(this.puzzle, r), n = r.plant || r.w * r.h, plot = { ...r, n, clue, born, bare: !!r.plant, plants: [] };
    if (clue === -1) return plot;
    const sp = plantFor(n), rand = rng(`${r.x},${r.y},${r.w},${r.h}`), m = r.plant ? 0.12 : 0.25;
    const slim = Math.min(r.w, r.h) === 1;
    plot.lift = plot.bare ? 0.02 : slim ? 0.34 : 0.17;
    // Vegetables stand in a neat row across their square; flowers scatter to fill the plot.
    const row = plot.bare ? Math.max(1, Math.round(sp.per)) : 0, total = row || Math.round(n * sp.per * 1.55), first = row || n * sp.per, pts = [];
    for (let i = 0; i < total; i++) {
      let best = row ? [r.x + (i + 0.5) / row + (rand() - 0.5) * 0.07, r.y + 0.5 + (rand() - 0.5) * 0.12] : null, far = -1;
      for (let k = 0; k < 9 && !row; k++) {
        const q = [r.x + m + rand() * (r.w - 2 * m), r.y + m + rand() * (r.h - 2 * m)];
        let d = 9;
        for (const o of pts) d = Math.min(d, (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2);
        if (d > far) { far = d; best = q; }
      }
      pts.push(best);
      const d = from ? Math.hypot(best[0] - from.x, best[1] - from.y) : rand() * 2;
      plot.plants.push({ x: best[0], y: best[1], late: i >= first, wait: 70 + d * 60 + rand() * 90, tall: sp.tall * (0.8 + rand() * 0.38), size: sp.head * (0.84 + rand() * 0.32), v: (rand() * 3) | 0, spin: rand() * 6.28, lean: (rand() - 0.5) * 0.16, bend: 0, vel: 0 });
    }
    plot.plants.sort((a, b) => a.y - b.y);
    return plot;
  }
  resize() {
    if (!this.puzzle) return;
    const { canvas } = this, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    this.dpr = Math.min(this.still ? 2 : 2.5, devicePixelRatio || 1);
    const pw = Math.round(W * this.dpr), ph = Math.round(H * this.dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const { w, h } = this.puzzle, edge = (this.kerb ? 0.62 : 0.3) + 2 * this.gap;
    this.W = W; this.H = H;
    this.S = this.cover || Math.min((W - 8) / (w + edge), (H - 8) / (h + edge + 0.62), 92);
    this.soil = null;
    this.draw(performance.now()); this.poke();
  }
  // Veg troughs keep a strip of bare soil outside the outer dots, so the edge lines read as places pipe can go.
  get gap() { return this.season === 'pipes' ? 0.36 : 0; }
  // The soil's outer corners on screen: the grid plus that strip.
  bounds() { const { S, puzzle: { w, h } } = this, m = this.gap * S, mc = m * Math.cos(this.tilt), [x0, y0] = this.at(0, 0), [x1, y1] = this.at(w, h); return [x0 - m, y0 - mc, x1 + m, y1 + mc]; }
  // Patch coordinates (squares) to screen pixels.
  at(x, y, z = 0) {
    const { S, puzzle: { w, h } } = this, c = Math.cos(this.tilt), s = Math.sin(this.tilt);
    // The home garden stands on its front edge and grows upwards.
    if (this.cover) return [this.W / 2 + (x - w / 2) * S, this.H - 0.62 * S + (y - h) * S * c - z * S * s];
    return [this.W / 2 + (x - w / 2) * S, this.H / 2 + 0.2 * S * (1 - s) + s * 0.45 * S + (y - h / 2) * S * c - z * S * s];
  }
  cellAt(px, py) {
    const { S, puzzle: { w, h } } = this, c = Math.cos(this.tilt), [ox, oy] = this.at(0, 0);
    return { x: (px - ox) / S, y: (py - oy) / (S * c), inside: px > ox - S * 0.4 && py > oy - S * 0.4 && px < ox + (w + 0.4) * S && py < oy + (h + 0.4) * S * c };
  }
  bloom(now = performance.now(), from = null, instant = false) {
    this.bloomFrom = from || { x: this.puzzle.w / 2, y: this.puzzle.h / 2 };
    this.bloomAt = instant ? -1e9 : now + 380;
    this.tiltAt = now; this.tiltFrom = this.tilt; this.tiltTo = TILT;
    this.preview = this.anchor = this.cursor = this.flash = this.demo = null;
    if (instant || calm.matches) { this.tilt = TILT; this.tags = 0; this.bloomAt = -1e9; this.draw(now); this.poke(); return; }
    this.windUntil = now + 17000;
    const flowers = this.plots.flatMap((p) => p.plants).filter((p) => !p.late);
    if (!this.cover) this.drift = Array.from({ length: 30 }, (_, i) => ({ x: Math.random(), y: -0.1 - Math.random() * 0.9, s: 3 + Math.random() * 5, v: 0.09 + Math.random() * 0.08, a: Math.random() * 6, c: DRIFT[this.season][i % 3], at: now + 900 }));
    this.flies = Array.from({ length: Math.min(3, 1 + (flowers.length >> 6)) }, (_, i) => ({ to: flowers[(Math.random() * flowers.length) | 0], x: i % 2 ? 1.1 : -0.1, y: 0.1 + Math.random() * 0.4, at: now + 2000 + i * 900, hops: 3, c: [['#ffb42e', '#6b2a12'], ['#7fc4ff', '#1f3f8a'], ['#fff6e2', '#6e5a48']][i] }));
    this.poke();
  }
  // Brush a finger through the flowers.
  ruffle(px, py, dx) {
    const reach = this.S * 0.95;
    for (const p of this.plots) for (const f of p.plants) {
      const [x, y] = this.at(f.x, f.y, p.lift + f.tall * 0.7), d = Math.hypot(x - px, y - py);
      if (d < reach) f.vel += clamp(dx / 14, -1, 1) * 0.055 * (1 - d / reach);
    }
    this.windUntil = Math.max(this.windUntil, performance.now() + 2600);
    this.poke();
  }
  poke() { if (!this.raf && !this.still && !document.hidden) this.raf = requestAnimationFrame(this.tick); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  tick(now) {
    this.raf = 0;
    if (!this.canvas.isConnected || !this.canvas.clientWidth) return;
    if (this.tilt !== this.tiltTo) { const t = (now - this.tiltAt) / 1700; this.tilt = lerp(this.tiltFrom, this.tiltTo, smooth(t)); this.tags = 1 - clamp(t * 2.2); if (t >= 1) { this.tilt = this.tiltTo; this.tags = 0; } }
    this.draw(now);
    const settled = this.plots.every((p) => now - p.born > 1100) && !this.ghosts.length && this.tilt === this.tiltTo
      && !(now > this.bloomAt - 400 && now < this.bloomAt + 5200) && now > this.windUntil && !this.anchor && !this.flash && !this.demo && !this.drift.length;
    if (!settled) this.poke();
  }

  draw(now) {
    const { g, dpr, puzzle } = this;
    if (!this.S) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    g.imageSmoothingQuality = 'medium';
    this.up = smooth((Math.sin(this.tilt) / Math.sin(TILT) - 0.2) / 0.6);
    this.wind = calm.matches ? 0 : clamp((this.windUntil - now) / 3500);
    this.ground();
    this.ghosts = this.ghosts.filter((p) => now - p.gone < 170);
    for (const p of this.ghosts) { g.globalAlpha = 1 - (now - p.gone) / 170; this.box(p, now, 1); this.plants(p, now, 1 - (now - p.gone) / 170); g.globalAlpha = 1; }
    for (const p of this.plots) this.box(p, now);
    if (this.kerb) this.nearKerb();
    if (this.pipes) this.pipework(now);
    for (const p of this.plots) if (this.tilt < 0.05) this.plants(p, now);
    if (this.tilt >= 0.05) this.allPlants(now);
    if (this.plan || this.notes.length || this.stroke) this.planning();
    if (this.preview) this.string(this.preview, 1);
    if (this.tags > 0) this.labels(now);
    if (this.demo) this.drawDemo(now);
    if (this.anchor) this.peg(this.anchor, now);
    if (this.cursor) this.ringCell(this.cursor);
    else if (this.focused) { // keyboard focus, before a square is picked: a ring round the patch itself, not the whole play area
      const { g, S } = this, [x0, y0] = this.at(0, 0), [x1, y1] = this.at(this.puzzle.w, this.puzzle.h), m = S * 0.1;
      this.round(x0 - m, y0 - m, x1 + m, y1 + m, S * 0.16); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#14342b'; g.lineWidth = 1; g.stroke();
    }
    if (this.flash) { const t = (now - this.flash.at) / 2600; if (t > 1) this.flash = null; else this.glow(this.flash, t); }
    this.life(now);
  }

  round(x0, y0, x1, y1, r) { const { g } = this; g.beginPath(); g.roundRect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0), Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2))); }

  ground() {
    const { g, S, puzzle: { w, h } } = this, c = Math.cos(this.tilt), s = Math.sin(this.tilt), k = 0.24, z = 0.16;
    const [gx0, gy0] = this.at(0, 0), [gx1, gy1] = this.at(w, h), [x0, y0, x1, y1] = this.bounds();
    if (this.kerb) {
      const e = k * S, r = 0.2 * S, ec = e * c, d = z * S * s;
      this.round(x0 - e + S * 0.1, y0 - ec + S * 0.16, x1 + e + S * 0.12, y1 + ec + S * 0.2, r); g.fillStyle = 'rgba(28,22,48,.2)'; g.fill();
      this.round(x0 - e, y0 - ec - d, x1 + e, y1 + ec, r); g.fillStyle = '#b9b3a6'; g.fill();
      this.round(x0 - e, y0 - ec - d, x1 + e, y1 + ec - d, r);
      const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, '#fbf8ef'); f.addColorStop(1, '#ddd7c9'); g.fillStyle = f; g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(96,84,70,.28)'; g.lineWidth = Math.max(0.75, S * 0.018); g.beginPath();
      for (let i = 1.5; i < w; i += 1.5) { g.moveTo(x0 + i * S, y0 - ec - d); g.lineTo(x0 + i * S, y0 - d); g.moveTo(x0 + i * S, y1 - d); g.lineTo(x0 + i * S, y1 + ec - d); }
      for (let i = 1.5; i < h; i += 1.5) { g.moveTo(x0 - e, y0 + i * S * c - d); g.lineTo(x0, y0 + i * S * c - d); g.moveTo(x1, y0 + i * S * c - d); g.lineTo(x1 + e, y0 + i * S * c - d); }
      g.stroke(); g.restore();
      this.round(x0, y0 - d, x1, y1, S * 0.08); g.fillStyle = '#8f8674'; g.fill();
    }
    if (!this.soil) this.soil = this.till();
    g.save(); this.round(x0, y0, x1, y1, S * 0.08); g.clip();
    if (this.gap) { g.fillStyle = '#5a3b2b'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    g.drawImage(this.soil, gx0, gy0, gx1 - gx0, gy1 - gy0);
    if (this.kerb) { const f = g.createLinearGradient(0, y0, 0, y0 + S * 0.3); f.addColorStop(0, 'rgba(20,8,4,.5)'); f.addColorStop(1, 'rgba(20,8,4,0)'); g.fillStyle = f; g.fillRect(x0, y0, x1 - x0, S * 0.3);
      const q = g.createLinearGradient(x0, 0, x0 + S * 0.25, 0); q.addColorStop(0, 'rgba(20,8,4,.4)'); q.addColorStop(1, 'rgba(20,8,4,0)'); g.fillStyle = q; g.fillRect(x0, y0, S * 0.25, y1 - y0); }
    g.restore();
  }
  till() {
    const { S, dpr, puzzle: { w, h } } = this, u = S * dpr, c = document.createElement('canvas'), rand = rng('soil' + w + h);
    c.width = Math.ceil(w * u); c.height = Math.ceil(h * u);
    const g = c.getContext('2d');
    g.fillStyle = '#60402f'; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 2) { g.fillStyle = 'rgba(28,10,6,.13)'; g.fillRect(x * u, y * u, u, u); }
    const crumbs = Math.min(6000, w * h * (this.still ? 14 : 55));
    for (let i = 0; i < crumbs; i++) {
      const r = u * (0.008 + rand() ** 3 * 0.042); g.fillStyle = ['rgba(30,14,8,.36)', 'rgba(140,98,70,.42)', 'rgba(96,62,44,.6)', 'rgba(182,140,106,.3)'][(rand() * 4) | 0];
      g.beginPath(); g.ellipse(rand() * c.width, rand() * c.height, r * 1.3, r, rand() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(255,232,208,.2)'; g.lineWidth = Math.max(1, u * 0.018); g.setLineDash([u * 0.07, u * 0.07]);
    g.beginPath();
    for (let x = 1; x < w; x++) { g.moveTo(x * u, 0); g.lineTo(x * u, c.height); }
    for (let y = 1; y < h; y++) { g.moveTo(0, y * u); g.lineTo(c.width, y * u); }
    g.stroke();
    return c;
  }
  nearKerb() {
    const { g, S, puzzle: { w, h } } = this, s = Math.sin(this.tilt);
    if (s < 0.05) return;
    const e = 0.24 * S, d = 0.16 * S * s, ec = e * Math.cos(this.tilt), [x0, , x1, y1] = this.bounds();
    g.save(); g.beginPath(); g.rect(x0 - e - 1, y1 - d, x1 - x0 + 2 * e + 2, ec + d + 1); g.clip();
    this.round(x0 - e, y1 - S, x1 + e, y1 + ec, 0.2 * S); g.fillStyle = '#b3ac9d'; g.fill();
    this.round(x0 - e, y1 - S, x1 + e, y1 + ec - d, 0.2 * S); g.fillStyle = '#e6e0d3'; g.fill(); g.restore();
  }

  // A trough (one square wide, galvanised) or a bed (wider, oak-edged).
  box(p, now, gone) {
    if (p.bare) return;
    const { g, S } = this, s = Math.sin(this.tilt);
    const t = gone || calm.matches ? 1 : outBack((now - p.born) / 300, 1.1);
    if (p.clue === -1) { this.string(p, gone ? 0.6 : 0.85); return; }
    const slim = Math.min(p.w, p.h) === 1, e = 0.07 + (1 - t) * 0.22, z = p.lift;
    const [x0, y0] = this.at(p.x + e, p.y + e, z), [x1, y1] = this.at(p.x + p.w - e, p.y + p.h - e, z), foot = z * S * s;
    const r = S * (slim ? 0.17 : 0.09), rim = S * (slim ? 0.085 : 0.115);
    this.round(x0 + S * 0.05, y0 + foot + S * 0.07, x1 + S * 0.07, y1 + foot + S * 0.09, r); g.fillStyle = 'rgba(18,6,6,.42)'; g.fill();
    if (foot > 0.5) {
      this.round(x0, y0 + (y1 - y0) / 2, x1, y1 + foot, r);
      const f = g.createLinearGradient(x0, 0, x1, 0);
      if (slim) { f.addColorStop(0, '#93a5a8'); f.addColorStop(0.3, '#c3d0d0'); f.addColorStop(1, '#7c8f94'); } else { f.addColorStop(0, '#a8753f'); f.addColorStop(1, '#885a2d'); }
      g.fillStyle = f; g.fill();
      g.strokeStyle = slim ? 'rgba(255,255,255,.35)' : 'rgba(60,30,8,.35)'; g.lineWidth = Math.max(0.6, S * 0.014); g.beginPath();
      const y = y1 + foot * 0.55; g.moveTo(x0 + S * 0.04, y); g.lineTo(x1 - S * 0.04, y); g.stroke();
    }
    this.round(x0, y0, x1, y1, r);
    const f = g.createLinearGradient(x0, y0, x1, y1);
    if (slim) { f.addColorStop(0, '#eef4f2'); f.addColorStop(0.5, '#c2cfcf'); f.addColorStop(1, '#9fb0b3'); } else { f.addColorStop(0, '#e6bd84'); f.addColorStop(1, '#bb8648'); }
    g.fillStyle = f; g.fill();
    if (!slim && S > 16) {
      g.strokeStyle = 'rgba(92,52,16,.42)'; g.lineWidth = Math.max(0.6, S * 0.014); g.beginPath();
      [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, a, b]) => { g.moveTo(x + a * S * 0.02, y + b * S * 0.02); g.lineTo(x + a * rim, y + b * rim); }); g.stroke();
    }
    this.round(x0 + rim, y0 + rim, x1 - rim, y1 - rim, r * 0.6);
    g.fillStyle = '#3d251b'; g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(14,4,2,.5)'; g.lineWidth = S * 0.09; this.round(x0 + rim - S * 0.02, y0 + rim - S * 0.02, x1 - rim + S * 0.08, y1 - rim + S * 0.08, r * 0.6); g.stroke(); g.restore();
  }

  plants(p, now, fade = 1) { for (const f of p.plants) this.plant(p, f, now, fade); }
  allPlants(now) {
    if (this.order?.n !== this.plots.length || this.order.key !== this.plots[0]) {
      this.order = this.plots.flatMap((p) => p.plants.map((f) => [p, f])).sort((a, b) => a[1].y - b[1].y);
      this.order.n = this.plots.length; this.order.key = this.plots[0];
    }
    for (const [p, f] of this.order) this.plant(p, f, now, 1);
  }
  plant(p, f, now, fade) {
    const { g, S, up } = this, a = art(p.n), sp = plantFor(p.n);
    const young = calm.matches ? 1 : outBack((now - p.born - f.wait) / 420, 1.8);
    const wave = this.bloomFrom ? Math.hypot(f.x - this.bloomFrom.x, f.y - this.bloomFrom.y) * 125 : 0;
    const grown = now < this.bloomAt ? 0 : outBack((now - this.bloomAt - wave - (f.late ? 260 : 0)) / 1150, 1.25);
    const live = f.late ? grown : young;
    if (live <= 0.01) return;
    f.vel = (f.vel - f.bend * 0.045) * 0.93; f.bend += f.vel;
    const sway = f.lean + f.bend * 3 + this.wind * 0.07 * Math.sin(now / 760 + f.x * 0.9 + f.y * 0.5) + this.wind * 0.025 * Math.sin(now / 290 + f.spin);
    const tall = f.tall * live * lerp(0.4, 1, grown), z = p.lift || 0.2;
    const [bx, by] = this.at(f.x, f.y, z), [, ty] = this.at(f.x, f.y, z + tall), tx = bx + sway * tall * S * Math.max(up, Math.abs(f.bend) > 0.002 ? 0.6 : 0);
    const size = f.size * S * live * lerp(0.98, 1, grown) * fade * lerp(1, 0.94, up);
    const base = g.globalAlpha, px = size * this.dpr;
    const leaf = S * 0.46 * live * fade;
    if (up < 1) { g.globalAlpha = base * (1 - up); g.drawImage(pick(a.rosette, leaf * this.dpr), bx - leaf * 0.6, by - leaf * 0.6, leaf * 1.2, leaf * 1.2); }
    if (up > 0) {
      g.globalAlpha = base * up; g.drawImage(pick(a.tuft, leaf * this.dpr), bx - leaf / 2, by - leaf * 0.94, leaf, leaf);
      g.strokeStyle = a.stem; g.lineWidth = Math.max(0.7, S * 0.03); g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx, lerp(by, ty, 0.6), tx, ty); g.stroke();
    }
    if (up < 1) {
      g.globalAlpha = base * (1 - up) * 0.3; g.fillStyle = '#14060a'; g.beginPath(); g.arc(tx + S * 0.03, ty + S * 0.045, size * 0.44, 0, 7); g.fill();
      g.globalAlpha = base * (a.side ? 1 - up : 1); this.head(a.top[f.v], tx, ty, size, size, f.spin, px);
    }
    if (up > 0 && a.side) {
      g.globalAlpha = base * up;
      if (sp.spike) { const hh = sp.spike * S * live * lerp(0.6, 1, grown) * f.size / sp.head; this.head(a.side[f.v], tx, ty + hh * 0.3, hh * 0.5, hh, sway * 0.6, hh * this.dpr); }
      else this.head(a.side[f.v], tx, ty - size * 0.28, size * 0.92, size, sway * 0.8, px);
    } else if (up >= 1) this.head(a.top[f.v], tx, ty, size, size * 0.93, f.spin * 0.12 + sway * 0.5, px);
    g.globalAlpha = base;
  }
  head(mips, x, y, w, h, turn, px) {
    const { g } = this;
    if (turn) { g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(pick(mips, px), -w / 2, -h / 2, w, h); g.restore(); }
    else g.drawImage(pick(mips, px), x - w / 2, y - h / 2, w, h);
  }

  labels(now) {
    const { g, S, puzzle } = this;
    const planted = new Map(this.plots.map((p) => [p.clue, p]));
    puzzle.clues.forEach((c, i) => {
      const p = planted.get(i), [x, y] = this.at(c.x + 0.5, c.y + 0.5, p ? p.lift : 0), r = p ? Math.min(S * 0.335, Math.max(S * 0.25, 11)) : S * 0.335;
      g.globalAlpha = this.tags;
      g.fillStyle = 'rgba(16,4,6,.45)'; g.beginPath(); g.arc(x + S * 0.03, y + S * 0.05, r, 0, 7); g.fill();
      g.fillStyle = plantFor(c.n).color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = '#fffdf8'; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill();
      if (S > 15) {
        g.fillStyle = '#14342b'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `700 ${r * (c.n > 9 ? 0.92 : 1.12)}px "Albert Sans", system-ui, sans-serif`; g.fillText(c.n, x, y + r * 0.06);
      }
      g.globalAlpha = 1;
    });
  }
  // Pipework. this.pipes = { lines: { 'h2,3': 1 pipe | 2 "no pipe" mark }, nums: [{x, y, n}],
  // ends: the tap and water butt of a run, stroke: the drag in progress, route: set once finished }.
  pipework(now) {
    const { g, S, puzzle: { w, h }, pipes } = this, { lines, stroke, ends, nums, route } = pipes;
    const span = (k) => { const [x, y] = k.slice(1).split(',').map(Number); return k[0] === 'h' ? [x, y, x + 1, y] : [x, y, x, y + 1]; };
    if (this.tags > 0) {
      g.fillStyle = '#fff1d6'; g.globalAlpha = this.tags * 0.8;
      for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { const [px, py] = this.at(x, y); g.beginPath(); g.arc(px, py, Math.max(1.7, S * 0.05), 0, 7); g.fill(); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${S * 0.52}px "Albert Sans", system-ui, sans-serif`;
      for (const c of nums) {
        const [px, py] = this.at(c.x + 0.5, c.y + 0.5); // numbers never change with the pipe: no fading, no marking
        g.globalAlpha = this.tags;
        g.fillStyle = 'rgba(20,6,4,.6)'; g.fillText(c.n, px + S * 0.02, py + S * 0.07);
        g.fillStyle = '#fff6e4'; g.fillText(c.n, px, py + S * 0.04);
      }
      g.globalAlpha = 1;
    }
    const layer = (keys, width, color, dy = 0) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      for (const k of keys) { const [a, b, c, d] = span(k), [x0, y0] = this.at(a, b), [x1, y1] = this.at(c, d); g.moveTo(x0, y0 + dy); g.lineTo(x1, y1 + dy); }
      g.stroke();
    };
    const going = stroke?.erase ? stroke.segs : [], fresh = stroke && !stroke.erase ? stroke.segs : [];
    const laid = [...new Set([...Object.keys(lines).filter((k) => lines[k] === 1 && !going.includes(k)), ...fresh])];
    g.lineCap = g.lineJoin = 'round';
    layer(laid, S * 0.25, 'rgba(22,8,4,.62)', S * 0.02); // the trench
    layer(laid, S * 0.14, '#1b8fa6'); layer(laid, S * 0.045, '#9be7f1', -S * 0.032);
    const bad = pipes.bad; // set by Show issues, until the next change
    if (bad?.size) { const wrong = laid.filter((k) => bad.has(k)); layer(wrong, S * 0.14, '#e5484d'); layer(wrong, S * 0.045, '#ffc2bd', -S * 0.032); }
    if (going.length) { g.globalAlpha = 0.3; layer(going, S * 0.14, '#1b8fa6'); g.globalAlpha = 1; }
    const r = S * 0.085;
    g.strokeStyle = 'rgba(255,241,214,.8)'; g.lineWidth = Math.max(1.4, S * 0.035); g.beginPath();
    for (const k in lines) if (lines[k] === 2 && !fresh.includes(k)) { const [a, b, c, d] = span(k), [x, y] = this.at((a + c) / 2, (b + d) / 2); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); }
    g.stroke();
    if (bad?.size) { g.strokeStyle = '#ff6b6b'; g.lineWidth = Math.max(2.2, S * 0.06); g.beginPath();
      for (const k of bad) if (lines[k] === 2) { const [a, b, c, d] = span(k), [x, y] = this.at((a + c) / 2, (b + d) / 2), q = r * 1.25; g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); }
      g.stroke(); }
    if (route && now > this.bloomAt && this.wind > 0) { // water on its way round
      g.globalAlpha = Math.min(1, this.wind * 2); g.strokeStyle = '#effcff'; g.lineWidth = S * 0.055;
      g.setLineDash([S * 0.16, S * 0.36]); g.lineDashOffset = -now / 24; g.beginPath();
      route.pts.forEach(([x, y], i) => { const [px, py] = this.at(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); });
      if (route.closed) g.closePath();
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    g.lineCap = g.lineJoin = 'butt';
    if (ends) ends.forEach(([x, y], i) => {
      const [px, py] = this.at(x, y), q = Math.max(S * 0.27, 7);
      g.fillStyle = 'rgba(16,4,4,.45)'; g.beginPath(); g.arc(px + q * 0.15, py + q * 0.3, q, 0, 7); g.fill();
      g.fillStyle = i ? '#1d4f3b' : '#8a6a1e'; g.beginPath(); g.arc(px, py, q, 0, 7); g.fill();
      g.fillStyle = i ? '#2f7a58' : '#ecd078'; g.beginPath(); g.arc(px, py, q * 0.8, 0, 7); g.fill();
      if (i) { g.fillStyle = '#86d9f2'; g.beginPath(); g.arc(px, py, q * 0.55, 0, 7); g.fill(); g.fillStyle = '#d9f6ff'; g.beginPath(); g.ellipse(px - q * 0.15, py - q * 0.18, q * 0.22, q * 0.1, -0.5, 0, 7); g.fill(); } // water butt, seen from above
      else { g.strokeStyle = '#7a5a14'; g.lineWidth = q * 0.28; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - q * 0.5, py); g.lineTo(px + q * 0.5, py); g.moveTo(px, py - q * 0.5); g.lineTo(px, py + q * 0.5); g.stroke(); g.lineCap = 'butt'; g.fillStyle = '#c4443c'; g.beginPath(); g.arc(px, py, q * 0.2, 0, 7); g.fill(); } // tap handle
    });
  }
  // The player's own notes: blue string along the lines, pebbles on squares.
  // 'h2,3' is the line above square 2,3; 'v2,3' the line to its left; 's2,3' a pebble.
  planning() {
    const { g, S, puzzle: { w, h }, stroke } = this;
    const home = (x, y) => this.plots.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
    if (this.plan) {
      g.fillStyle = 'rgba(160,228,255,.6)';
      for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
        const at = home(x, y); if (at && at === home(x - 1, y - 1)) continue;
        const [px, py] = this.at(x, y); g.beginPath(); g.arc(px, py, Math.max(1.6, S * 0.045), 0, 7); g.fill();
      }
    }
    const old = new Set(this.notes), fresh = stroke ? stroke.segs : [], ends = new Map();
    const line = (k, alpha) => {
      const [x, y] = k.slice(1).split(',').map(Number), across = k[0] === 'h', x2 = x + (across ? 1 : 0), y2 = y + (across ? 0 : 1);
      const a = home(x, y), b = across ? home(x, y - 1) : home(x - 1, y);
      if (a && b) return; // both sides are planted, so the note has done its job
      const [x0, y0] = this.at(x, y), [x1, y1] = this.at(x2, y2);
      g.globalAlpha = alpha; g.lineCap = 'round';
      g.strokeStyle = 'rgba(16,4,4,.5)'; g.lineWidth = S * 0.12; g.beginPath(); g.moveTo(x0, y0 + S * 0.03); g.lineTo(x1, y1 + S * 0.03); g.stroke();
      g.strokeStyle = '#8fdcff'; g.lineWidth = Math.max(2.4, S * 0.08); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      if (alpha === 1) for (const [ex, ey] of [[x, y], [x2, y2]]) { const id = `${ex},${ey}`; ends.set(id, (ends.get(id) || 0) + 1); }
    };
    for (const k of old) if (k[0] !== 's') line(k, stroke?.erase && fresh.includes(k) ? 0.25 : 1);
    if (stroke && !stroke.erase) for (const k of fresh) if (!old.has(k)) line(k, 1);
    g.globalAlpha = 1; g.lineCap = 'butt';
    for (const [id, n] of ends) if (n === 1) { const [x, y] = this.at(...id.split(',').map(Number)); g.fillStyle = '#e4f7ff'; g.beginPath(); g.arc(x, y, Math.max(2.4, S * 0.075), 0, 7); g.fill(); }
    for (const k of old) {
      if (k[0] !== 's') continue;
      const [x, y] = k.slice(1).split(',').map(Number); if (home(x, y)) continue;
      const [px, py] = this.at(x + 0.5, y + 0.5), r = S * 0.19;
      g.fillStyle = 'rgba(16,4,4,.45)'; g.beginPath(); g.ellipse(px + r * 0.15, py + r * 0.35, r * 1.1, r * 0.86, -0.2, 0, 7); g.fill();
      const f = g.createLinearGradient(px - r, py - r, px + r, py + r); f.addColorStop(0, '#e6eef2'); f.addColorStop(1, '#8fa3ae');
      g.fillStyle = f; g.beginPath(); g.ellipse(px, py, r * 1.1, r * 0.86, -0.2, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(px - r * 0.35, py - r * 0.32, r * 0.34, r * 0.17, -0.4, 0, 7); g.fill();
    }
  }
  // Garden string pulled tight between pegs.
  string(r, alpha) {
    const { g, S } = this, e = 0.1, [x0, y0] = this.at(r.x + e, r.y + e), [x1, y1] = this.at(r.x + r.w - e, r.y + r.h - e);
    const clue = clueFor(this.puzzle, r);
    g.save(); g.globalAlpha *= alpha;
    this.round(x0, y0, x1, y1, S * 0.05);
    g.fillStyle = clue !== -1 ? plantFor(r.w * r.h).color + 'a6' : 'rgba(255,248,232,.2)'; g.fill();
    g.lineWidth = S * 0.06; g.strokeStyle = 'rgba(16,4,4,.35)'; g.save(); g.translate(S * 0.02, S * 0.045); g.stroke(); g.restore();
    g.strokeStyle = '#fff8e6'; g.lineWidth = Math.max(1.6, S * 0.045); g.stroke();
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) this.stake(x, y);
    g.restore();
  }
  stake(x, y) {
    const { g, S } = this, r = S * 0.085;
    g.fillStyle = 'rgba(16,4,4,.4)'; g.beginPath(); g.arc(x + r * 0.35, y + r * 0.55, r, 0, 7); g.fill();
    g.fillStyle = '#e9bd7d'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#fbe3b8'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.45, 0, 7); g.fill();
  }
  peg(c, now) {
    const { g, S } = this, [x, y] = this.at(c.x + 0.5, c.y + 0.5), t = calm.matches ? 0.5 : (now / 1100) % 1;
    g.strokeStyle = `rgba(255,248,230,${1 - t})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, S * (0.14 + t * 0.32), 0, 7); g.stroke();
    this.stake(x, y);
  }
  ringCell(c) { const { g, S } = this, [x, y] = this.at(c.x, c.y); this.round(x + 2, y + 2, x + S - 2, y + S - 2, S * 0.12); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#14342b'; g.lineWidth = 1; g.stroke(); }
  glow(f, t) {
    const { g, S } = this, [x0, y0] = this.at(f.x, f.y), k = calm.matches ? 1 : 0.55 + 0.45 * Math.cos(t * Math.PI * 6);
    this.round(x0 + 1, y0 + 1, x0 + f.w * S - 1, y0 + f.h * S - 1, S * 0.14);
    g.globalAlpha = k * Math.min(1, (1 - t) * 4); g.lineWidth = Math.max(3, S * 0.09); g.strokeStyle = f.bad ? '#ff4a3d' : '#fff3a6'; g.stroke(); g.globalAlpha = 1;
  }
  // First-patch lesson: a ghost finger draws the first plot.
  drawDemo(now) {
    const { g, S, demo } = this, t = calm.matches ? 0.7 : ((now - demo.at) % 3000) / 3000, r = demo.plot;
    if (t > 0.9) return;
    const k = smooth((t - 0.12) / 0.5), w = lerp(1, r.w, k), h = lerp(1, r.h, k);
    if (t > 0.1) this.string({ x: r.x, y: r.y, w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }, clamp((0.9 - t) * 8) * 0.9);
    const [x, y] = this.at(r.x + w - 0.5, r.y + h - 0.5), press = t > 0.1 && t < 0.72;
    g.globalAlpha = clamp((0.9 - t) * 8) * clamp(t * 12);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x, y, S * (press ? 0.3 : 0.4), 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(x, y, S * 0.19, 0, 7); g.fill(); g.globalAlpha = 1;
  }

  life(now) {
    const { g, W, H } = this;
    this.drift = this.drift.filter((d) => {
      const t = (now - d.at) / 1000; if (t < 0) return true;
      const y = (d.y + t * d.v * 1.6) * H, x = (d.x + Math.sin(t * 0.9 + d.a) * 0.035 + t * 0.012) * W;
      if (y > H + 10) return false;
      g.save(); g.translate(x, y); g.rotate(d.a + t * 1.3); g.globalAlpha = clamp((H - y) / 90) * clamp(y / 40); g.fillStyle = d.c;
      g.beginPath(); if (this.season === 'winter' || this.season === 'pipes') g.arc(0, 0, d.s * 0.45, 0, 7); else g.ellipse(0, 0, d.s, d.s * (0.35 + 0.3 * Math.abs(Math.sin(t * 2 + d.a))), 0, 0, 7); g.fill(); g.restore();
      return true;
    });
    for (const b of this.flies) {
      if (now < b.at || !b.to) continue;
      const home = this.plots.find((p) => p.plants.includes(b.to));
      if (!home) continue;
      const [lx, ly] = this.at(b.to.x, b.to.y, home.lift + b.to.tall * 1.04), t = clamp((now - b.at) / 3000), e = smooth(t), rest = t >= 1;
      const x = lerp(b.x * W, lx, e) + (rest ? 0 : Math.sin(t * 13) * 16 * (1 - t)), y = lerp(b.y * H, ly, e) - Math.sin(t * Math.PI) * 42 + (rest ? 0 : Math.cos(t * 17) * 9 * (1 - t));
      if (rest && b.hops > 0 && now > b.at + 5200) { const all = home.plants.length > 3 ? this.plots[(Math.random() * this.plots.length) | 0].plants : home.plants; b.x = lx / W; b.y = ly / H; b.to = all[(Math.random() * all.length) | 0] || b.to; b.at = now; b.hops--; }
      const flap = rest ? 0.45 + 0.35 * Math.sin(now / 420) * this.wind : 0.2 + 0.8 * Math.abs(Math.sin(now / 62)), s = clamp(this.S * 0.17, 5, 13);
      g.save(); g.translate(x, y); g.rotate(rest ? 0.15 : Math.sin(t * 9) * 0.35);
      for (const m of [-1, 1]) { g.save(); g.scale(m * flap, 1); g.fillStyle = b.c[0]; g.strokeStyle = b.c[1]; g.lineWidth = s * 0.12;
        g.beginPath(); g.ellipse(s * 0.72, -s * 0.42, s * 0.78, s * 0.55, -0.6, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(s * 0.55, s * 0.4, s * 0.52, s * 0.42, 0.6, 0, 7); g.fill(); g.stroke(); g.restore(); }
      g.fillStyle = b.c[1]; g.beginPath(); g.ellipse(0, 0, s * 0.11, s * 0.62, 0, 0, 7); g.fill(); g.restore();
    }
  }
}

// One finished frame, for the garden on the home screen.
export function still(canvas, puzzle, rects, bloomed, season) {
  const s = new Scene(canvas, { still: true, season });
  s.setPuzzle(puzzle); s.sync(rects, 0, null, true);
  s.tilt = s.tiltTo = TILT; s.tags = 0;
  if (bloomed) { s.bloomFrom = { x: 0, y: 0 }; s.bloomAt = -1e9; }
  s.draw(performance.now());
}

// A solved example, seen from above with its numbers, for How to play.
export function demoPipes(canvas, puzzle) {
  const s = new Scene(canvas, { still: true, season: 'pipes' });
  s.setPuzzle({ w: puzzle.w, h: puzzle.h, clues: [], plots: [] });
  s.pipes = { lines: Object.fromEntries([...puzzle.solution].map((k) => [k, 1])), ends: puzzle.ends, nums: puzzle.clues, stroke: null, route: null };
  s.draw(performance.now());
}
// One finished frame of a Pipework patch. plants is the watered squares once it is done.
export function stillPipes(canvas, puzzle, pipes, plants) {
  const s = new Scene(canvas, { still: true, season: 'pipes' });
  s.setPuzzle({ w: puzzle.w, h: puzzle.h, clues: [], plots: [] });
  s.pipes = pipes; s.tilt = s.tiltTo = TILT; s.tags = 0;
  if (plants) { s.sync(plants, 0, null, true); s.bloomFrom = { x: 0, y: 0 }; s.bloomAt = -1e9; }
  s.draw(performance.now());
}
