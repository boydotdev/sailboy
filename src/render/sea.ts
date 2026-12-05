// The wind made visible, from the same field the sails meet (`scene.windAt`): gust patches as
// darker water and lulls (wind shadows behind islands included) as lighter, ripples lying across
// the wind and drifting with it, streaks in a fresh breeze, and haze at the edge of the world.
import type { Scene } from '../core';
import { palette } from './palette';
import { hash } from './features';

export interface WindGrid { x0: number; y0: number; cell: number; cols: number; rows: number; vx: Float32Array; vy: Float32Array; f: Float32Array; water: Float32Array }

export function createSea() {
 const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
 let img: ImageData | undefined;
 let grid: WindGrid | undefined, tick = 0;

 /** Sample the wind over the view on a world-anchored grid (so patches do not swim with the camera). */
 function sample(scene: Scene, box: { x0: number; x1: number; y0: number; y1: number }, scale: number, t: number): WindGrid {
  // Cells no coarser than 32 m: the field's smallest puffs are ~43 m, and coarser sampling aliases
  // them into blocks. Wide views (tactical, map) refresh about 700 cells per paint, a slice of rows at a time.
  const want = (box.x1 - box.x0) / 72, cell = Math.max(8, Math.min(32, 2 ** Math.round(Math.log2(Math.max(1, want)))));
  const x0 = Math.floor(box.x0 / cell) * cell - cell, y0 = Math.floor(box.y0 / cell) * cell - cell;
  const cols = Math.ceil((box.x1 - x0) / cell) + 2, rows = Math.ceil((box.y1 - y0) / cell) + 2, n = cols * rows;
  const same = !!grid && grid.x0 === x0 && grid.y0 === y0 && grid.cell === cell && grid.cols === cols && grid.rows === rows;
  if (!grid || grid.vx.length < n) grid = { x0, y0, cell, cols, rows, vx: new Float32Array(n * 2), vy: new Float32Array(n * 2), f: new Float32Array(n * 2), water: new Float32Array(n * 2) };
  Object.assign(grid, { x0, y0, cell, cols, rows });
  const slice = same ? Math.max(1, Math.ceil(n / 700)) : 1; tick++;
  for (let j = tick % slice; j < rows; j += slice) for (let i = 0; i < cols; i++) {
   const w = scene.windAt(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, t), o = j * cols + i;
   grid.vx[o] = w.velocity.x; grid.vy[o] = w.velocity.y; grid.f[o] = w.gust * w.shadow - 1;
   // How much of the cell is water: the patches lie on the sea, not on the islands under them.
   if (!same || slice > 1) grid.water[o] = Math.max(0, Math.min(1, scene.chart.shoreDistance(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell) / cell + 0.5));
  }
  void scale; return grid;
 }

 return {
  get grid() { return grid; },
  /** Gust and lull shading under the land layer. `m` is the world→device matrix. */
  patches(ctx: CanvasRenderingContext2D, scene: Scene, box: { x0: number; x1: number; y0: number; y1: number }, scale: number, t: number, m: number[], strength = 1) {
   const g = sample(scene, box, scale, t);
   // Drawn at UP× the cell grid with smoothstep interpolation between cell centres. A cell-sized
   // image stretched by the browser's bilinear filter showed straight creases and diamond blocks
   // that slid and flickered as the boat moved (task 2926); this is soft and cheap (≤ ~20k px).
   const UP = Math.max(1, Math.min(4, Math.floor(Math.sqrt(16000 / (g.cols * g.rows))))), W = g.cols * UP, H = g.rows * UP;
   if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; img = undefined; }
   img ??= c.createImageData(W, H);
   const d = img.data, dark = palette.gustDark.split(',').map(Number), light = palette.lullLight.split(',').map(Number);
   const C = g.cols, R = g.rows, F = g.f, Wt = g.water;
   for (let y = 0; y < H; y++) {
    // Image row 0 is the north edge; sample positions in cell units from the grid's south-west.
    const gy = (H - 1 - y + 0.5) / UP - 0.5, jj = Math.floor(gy); let fy = gy - jj; fy = fy * fy * (3 - 2 * fy);
    const ra = Math.min(R - 1, Math.max(0, jj)) * C, rb = Math.min(R - 1, Math.max(0, jj + 1)) * C;
    for (let x = 0; x < W; x++) {
     const gx = (x + 0.5) / UP - 0.5, ii = Math.floor(gx); let fx = gx - ii; fx = fx * fx * (3 - 2 * fx);
     const ia = Math.min(C - 1, Math.max(0, ii)), ib = Math.min(C - 1, Math.max(0, ii + 1));
     const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
     const f = F[ra + ia] * w00 + F[ra + ib] * w10 + F[rb + ia] * w01 + F[rb + ib] * w11;
     const water = Wt[ra + ia] * w00 + Wt[ra + ib] * w10 + Wt[rb + ia] * w01 + Wt[rb + ib] * w11;
     const q = (y * W + x) * 4, col = f > 0 ? dark : light;
     d[q] = col[0]; d[q + 1] = col[1]; d[q + 2] = col[2]; d[q + 3] = 255 * Math.min(0.36, Math.abs(f) * (f > 0 ? 0.85 : 0.75)) * strength * water;
    }
   }
   c.putImageData(img, 0, 0);
   const k = g.cell / UP, xa = g.x0, yb = g.y0 + g.rows * g.cell;
   ctx.setTransform(m[0] * k, m[1] * k, -m[2] * k, -m[3] * k, m[0] * xa + m[2] * yb + m[4], m[1] * xa + m[3] * yb + m[5]);
   ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
   ctx.drawImage(canvas, 0, 0);
  },
  /** The sense of speed (task 2926): small flecks fixed in the water, every few metres, drawn as
   * streaks along the boat's motion through the water, as long as the distance she covers in a short
   * "shutter". At rest they are faint sparkles; at speed the whole sea streams past. Cosmetic only. */
  flecks(ctx: CanvasRenderingContext2D, scene: Scene, box: { x0: number; x1: number; y0: number; y1: number }, scale: number, t: number, m: number[], vel: { x: number; y: number }) {
   if (scale < 1.2) return;
   const speed = Math.hypot(vel.x, vel.y), px = 1 / scale, cell = Math.max(5, 26 * px);
   const ux = speed > 0.01 ? vel.x / speed : 0, uy = speed > 0.01 ? vel.y / speed : 0;
   const len = Math.min(16 * px, speed * 0.8), k = Math.min(1, speed / 2.6); // about 0.8 s of travel, at most 16 px
   ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); ctx.lineCap = 'round';
   const dots = new Path2D(), streaks = new Path2D();
   for (let j = Math.floor(box.y0 / cell); j <= box.y1 / cell; j++) for (let i = Math.floor(box.x0 / cell); i <= box.x1 / cell; i++) {
    const x = (i + hash(i, j, 91)) * cell, y = (j + hash(i, j, 92)) * cell;
    if (scene.chart.shoreDistance(x, y) < 3) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * (0.7 + hash(i, j, 93)) + hash(i, j, 94) * 6.28);
    if (len < 0.6) { if (tw > 0.75) dots.rect(x - 0.6 * px, y - 0.6 * px, 1.6 * px, 1.6 * px); continue; }
    const l = len * (0.6 + 0.4 * hash(i, j, 95));
    streaks.moveTo(x, y); streaks.lineTo(x + ux * l, y + uy * l); // the smear lies toward where the camera (the boat) is going
   }
   ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill(dots);
   ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.2 * k})`; ctx.lineWidth = Math.max(0.15, 1.4 * px); ctx.stroke(streaks);
  },
  /** Ripple crests across the wind, drifting downwind, brighter in the puffs; streaks when it blows. */
  ripples(ctx: CanvasRenderingContext2D, scene: Scene, box: { x0: number; x1: number; y0: number; y1: number }, scale: number, t: number, m: number[]) {
   const g = grid; if (!g || scale < 0.6) return;
   const cell = 2 ** Math.round(Math.log2(46 / scale)), px = 1 / scale;
   ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
   ctx.lineCap = 'round';
   const paths = [new Path2D(), new Path2D(), new Path2D()], streaks = new Path2D();
   let anyStreak = false;
   for (let j = Math.floor(box.y0 / cell); j <= box.y1 / cell; j++) for (let i = Math.floor(box.x0 / cell); i <= box.x1 / cell; i++) {
    const hx = hash(i, j, 77), hy = hash(i, j, 78), ph = hash(i, j, 79);
    let x = (i + hx) * cell, y = (j + hy) * cell;
    const gi = Math.floor((x - g.x0) / g.cell), gj = Math.floor((y - g.y0) / g.cell);
    if (gi < 0 || gj < 0 || gi >= g.cols || gj >= g.rows) continue;
    const o = gj * g.cols + gi, vx = g.vx[o], vy = g.vy[o], sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp;
    if (scene.chart.shoreDistance(x, y) < 2) continue;
    // Each ripple lives for a few seconds, drifting downwind, fading in and out.
    const life = 3.2, age = ((t / life + ph) % 1), drift = (age - 0.5) * sp * 0.9 * life * 0.35;
    x += ux * drift; y += uy * drift;
    const fade = Math.sin(Math.PI * age), f = g.f[o], strong = fade * (0.55 + Math.max(-0.4, f) * 1.2) * Math.min(1, sp / 3);
    const bucket = strong > 0.6 ? 2 : strong > 0.32 ? 1 : strong > 0.12 ? 0 : -1; if (bucket < 0) continue;
    const half = Math.min(cell * 0.32, (5 + sp * 0.7) * Math.max(1, px * 7)), bow = half * 0.35;
    const p = paths[bucket];
    // A small arc, crest square to the wind, its middle pushed downwind.
    p.moveTo(x - uy * half, y + ux * half); p.quadraticCurveTo(x + ux * bow, y + uy * bow, x + uy * half, y - ux * half);
    // Whitecaps where it blows hard: a small foam crest, more of them the harder it blows.
    if (sp > 6.6 && hash(i, j, 80) < (sp - 6.6) / 7) { anyStreak = true; const r = half * 0.55; streaks.moveTo(x - uy * r, y + ux * r); streaks.quadraticCurveTo(x + ux * r * 0.9, y + uy * r * 0.9, x + uy * r, y - ux * r); streaks.quadraticCurveTo(x + ux * r * 0.2, y + uy * r * 0.2, x - uy * r, y + ux * r); }
   }
   ctx.lineWidth = Math.max(0.25, 1.4 * px);
   ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0.55)'].forEach((s, k) => { ctx.strokeStyle = s; ctx.stroke(paths[k]); });
   if (anyStreak) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(streaks); }
  },
  /** The sea fades into haze past 3.3 km; the boat is turned back near 4 km. */
  haze(ctx: CanvasRenderingContext2D, box: { x0: number; x1: number; y0: number; y1: number }, seaRadius: number, m: number[]) {
   const far = Math.max(Math.hypot(box.x0, box.y0), Math.hypot(box.x1, box.y0), Math.hypot(box.x0, box.y1), Math.hypot(box.x1, box.y1));
   if (far < seaRadius - 800) return;
   ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
   const gr = ctx.createRadialGradient(0, 0, seaRadius - 800, 0, 0, seaRadius + 250);
   gr.addColorStop(0, 'rgba(227,241,238,0)'); gr.addColorStop(0.7, 'rgba(227,241,238,0.75)'); gr.addColorStop(1, palette.haze);
   ctx.fillStyle = gr; ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  },
 };
}
