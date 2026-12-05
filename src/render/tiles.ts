// The still world, drawn once and kept: square tiles at power-of-two resolutions, in two layers so
// the moving wind can lie between them. `water` is depth shading from the chart's own depth (the
// band where the keel touches included); `land` is the islands with their beaches, trees, houses,
// rocks, the lighthouse and the dock, and is empty (null) over open sea. A frame draws a dozen or
// so cached bitmaps near 1:1; a missing tile is built within a time budget or stood in for by a
// coarser one, so zooming never stalls a frame.
import type { SceneChart, Vec2, ChartIsland } from '../core';
import { palette } from './palette';
import type { Features } from './features';
import { hash } from './features';

export const TILE = 256;
export const MIN_LEVEL = -4, MAX_LEVEL = 5;
// Backdrops hold what is on screen; the cache only saves rebuilding nearby tiles. Each is 256 KB,
// and a large cache of canvases measurably slowed the raster (canvas memory pressure). When the
// per-tile path has to draw a whole screen (very large displays), the cache grows to hold it:
// a cache smaller than one screen rebuilt tiles every frame and flickered coarse stand-ins (2926).
const MIN_TILES = 48;
/** Longest backdrop side, device pixels. */
const MAX_BACKDROP = 6144;

type Layer = 'water' | 'land';
const LAYERS: Layer[] = ['water', 'land'];
type Tile = HTMLCanvasElement | null;
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** Depth bands (metres) and their colours, shallow to deep. `touch` is set per draft. */
function bands(draft: number) {
 return { edges: [draft, 2.6, 5, 10, 22], colours: [palette.touch, palette.shoal, palette.shallow, palette.mid, palette.sea, palette.deep].map(rgb) };
}

/** A closed outline with its corners rounded off (cosmetic; the chart polygon is the truth). */
export function roundedPath(c: CanvasRenderingContext2D, pts: readonly Vec2[], radius: number) {
 const n = pts.length; c.beginPath();
 for (let i = 0; i < n; i++) {
  const p = pts[(i + n - 1) % n], q = pts[i], r = pts[(i + 1) % n];
  const l1 = Math.hypot(q.x - p.x, q.y - p.y), l2 = Math.hypot(r.x - q.x, r.y - q.y);
  const k1 = Math.min(radius, l1 / 2) / l1, k2 = Math.min(radius, l2 / 2) / l2;
  const a = { x: q.x + (p.x - q.x) * k1, y: q.y + (p.y - q.y) * k1 }, b = { x: q.x + (r.x - q.x) * k2, y: q.y + (r.y - q.y) * k2 };
  if (i === 0) c.moveTo(a.x, a.y); else c.lineTo(a.x, a.y);
  c.quadraticCurveTo(q.x, q.y, b.x, b.y);
 }
 c.closePath();
}

const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };

/** One island with everything on it, in world metres (y north). `px` is metres per device pixel. */
export function drawIsland(c: CanvasRenderingContext2D, isl: ChartIsland, f: Features, px: number) {
 const round = isl.kind === 'rock' ? 4 : 14, ink = Math.max(0.35, 1.3 * px);
 // Surf: a soft white collar where the sea meets the shore.
 roundedPath(c, isl.outline, round); c.lineJoin = 'round';
 c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = isl.kind === 'rock' ? 3.5 : 6; c.stroke();
 c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = isl.kind === 'rock' ? 1.6 : 2.6; c.stroke();
 if (isl.kind === 'rock') {
  c.fillStyle = palette.rockShade; c.fill();
  const m = isl.outline.reduce((s, p) => ({ x: s.x + p.x / isl.outline.length, y: s.y + p.y / isl.outline.length }), { x: 0, y: 0 });
  c.save(); c.translate(m.x - 1.2, m.y + 1.2); c.scale(0.78, 0.78); c.translate(-m.x, -m.y); roundedPath(c, isl.outline, round); c.fillStyle = palette.rock; c.fill(); c.restore();
  roundedPath(c, isl.outline, round); c.strokeStyle = palette.inkSoft; c.lineWidth = ink; c.stroke();
  return;
 }
 c.fillStyle = isl.kind === 'sand' ? palette.sand : palette.grass; c.fill();
 c.save(); c.clip();
 if (isl.kind === 'island') { c.strokeStyle = palette.sand; c.lineWidth = 14; c.stroke(); c.strokeStyle = palette.sandShade; c.lineWidth = 3; c.stroke(); }
 else { c.strokeStyle = palette.sandShade; c.lineWidth = 5; c.stroke(); }
 c.restore();
 roundedPath(c, isl.outline, round); c.strokeStyle = palette.inkSoft; c.lineWidth = ink; c.stroke();
 const b = f.bounds.get(isl.id)!;
 const within = (p: Vec2) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
 for (const r of f.boulders) if (within(r)) { circle(c, r.x + 0.4, r.y - 0.4, r.r, palette.rockShade); circle(c, r.x - 0.2, r.y + 0.2, r.r * 0.7, palette.rock); }
 for (const t of f.tufts) if (within(t)) { c.strokeStyle = palette.grassShade; c.lineWidth = 0.8; c.lineCap = 'round'; c.beginPath();
  for (const k of [-1, 0, 1]) { c.moveTo(t.x, t.y); c.lineTo(t.x + k * 1.6, t.y + 2.4 - Math.abs(k) * 0.6); } c.stroke(); }
 // Houses: shadow, two roof planes, a ridge.
 for (const h of f.houses) if (within(h)) {
  c.save(); c.translate(h.x, h.y); c.rotate(h.angle);
  c.fillStyle = 'rgba(40,70,60,0.18)'; c.fillRect(-h.w / 2 + 1.6, -h.h / 2 - 1.6, h.w, h.h);
  const roof = palette.roofs[h.roof];
  c.fillStyle = roof; c.fillRect(-h.w / 2, 0, h.w, h.h / 2);
  c.fillStyle = shade(roof, 0.82); c.fillRect(-h.w / 2, -h.h / 2, h.w, h.h / 2);
  c.strokeStyle = palette.ink; c.globalAlpha = 0.55; c.lineWidth = ink; c.strokeRect(-h.w / 2, -h.h / 2, h.w, h.h);
  c.beginPath(); c.moveTo(-h.w / 2, 0); c.lineTo(h.w / 2, 0); c.stroke(); c.globalAlpha = 1;
  c.fillStyle = palette.wall; c.fillRect(h.w * 0.18, h.h * 0.12, h.w * 0.14, h.h * 0.22); // chimney
  c.restore();
 }
 // Trees: shadow, crown, a lit cap.
 for (const t of f.trees) if (within(t)) circle(c, t.x + t.r * 0.35, t.y - t.r * 0.35, t.r, 'rgba(40,80,55,0.2)');
 for (const t of f.trees) if (within(t)) {
  circle(c, t.x, t.y, t.r, t.tone > 0.5 ? palette.tree : palette.treeShade);
  circle(c, t.x - t.r * 0.28, t.y + t.r * 0.28, t.r * 0.55, t.tone > 0.5 ? palette.treeLight : palette.tree);
 }
}

/** Darken a #rrggbb colour. */
export function shade(hex: string, k: number) { const [r, g, b] = rgb(hex); return `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`; }

function drawLighthouse(c: CanvasRenderingContext2D, p: Vec2) {
 circle(c, p.x + 1.6, p.y - 1.6, 5, 'rgba(40,60,70,0.22)');
 circle(c, p.x, p.y, 5, palette.wall); c.strokeStyle = palette.lightRed; c.lineWidth = 1.6; c.beginPath(); c.arc(p.x, p.y, 3.6, 0, Math.PI * 2); c.stroke();
 c.strokeStyle = palette.ink; c.lineWidth = 0.4; c.beginPath(); c.arc(p.x, p.y, 5, 0, Math.PI * 2); c.stroke();
 circle(c, p.x, p.y, 1.9, palette.ink); circle(c, p.x, p.y, 1.3, palette.lamp);
 // Keeper's cottage.
 c.fillStyle = palette.wall; c.fillRect(p.x - 13, p.y - 9, 7, 5); c.fillStyle = palette.lightRed; c.fillRect(p.x - 13, p.y - 6.5, 7, 2.5);
}

function drawDock(c: CanvasRenderingContext2D, d: SceneChart['dock'], px: number) {
 const dx = d.to.x - d.from.x, dy = d.to.y - d.from.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux, hw = d.width / 2;
 c.fillStyle = 'rgba(40,70,80,0.2)'; c.beginPath();
 for (const [s, k] of [[0, -1], [len, -1], [len, 1], [0, 1]]) c.lineTo(d.from.x + ux * s + nx * hw * k + 0.8, d.from.y + uy * s + ny * hw * k - 0.8); c.fill();
 c.fillStyle = palette.wood; c.beginPath();
 for (const [s, k] of [[0, -1], [len, -1], [len, 1], [0, 1]]) c.lineTo(d.from.x + ux * s + nx * hw * k, d.from.y + uy * s + ny * hw * k); c.closePath(); c.fill();
 c.strokeStyle = palette.woodShade; c.lineWidth = Math.max(0.12, 0.8 * px); c.beginPath();
 for (let s = 0.8; s < len; s += 0.9) { c.moveTo(d.from.x + ux * s + nx * hw, d.from.y + uy * s + ny * hw); c.lineTo(d.from.x + ux * s - nx * hw, d.from.y + uy * s - ny * hw); } c.stroke();
 for (let s = 0; s <= len; s += len / 3) for (const k of [-1, 1]) circle(c, d.from.x + ux * s + nx * hw * k, d.from.y + uy * s + ny * hw * k, 0.45, palette.woodShade);
}

function makeBackdrop() {
 const canvas = document.createElement('canvas');
 return { canvas, ctx: canvas.getContext('2d')!, image: canvas as CanvasImageSource, level: NaN, x0: 0, x1: 0, y0: 0, y1: 0,
  complete: false, empty: true, used: { x: 0, y: 0, w: 0, h: 0 }, done: new Set<string>() };
}

export function createTiles(chart: SceneChart, features: Features, draft: number) {
 const cache = new Map<string, Tile>();
 const band = bands(draft);
 const touch = (k: string) => { const t = cache.get(k); if (t !== undefined) { cache.delete(k); cache.set(k, t); } return t; };
 let limit = MIN_TILES;
 const put = (k: string, t: Tile) => { cache.set(k, t); while (cache.size > limit) cache.delete(cache.keys().next().value!); };
 let composed = 0;
 const backdrop = makeBackdrop();
 const islandBoxes = chart.islands.map(isl => ({ isl, b: features.bounds.get(isl.id)! }));

 function buildWater(level: number, i: number, j: number): HTMLCanvasElement {
  const ppm = 2 ** level, size = TILE / ppm, x0 = i * size, y1 = (j + 1) * size;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = TILE;
  const c = canvas.getContext('2d')!, img = c.createImageData(TILE, TILE), data = img.data;
  // Depth on a grid no finer than the chart's 4 m field, bilinear between, then into bands.
  const step = Math.max(4, size / 64), n = Math.ceil(size / step) + 1, grid = new Float32Array(n * n);
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) grid[v * n + u] = chart.depth(x0 + u * step, y1 - v * step);
  const { edges, colours } = band, soft = 0.22;
  for (let py = 0; py < TILE; py++) {
   const gy = (py + 0.5) / ppm / step, v0 = Math.min(n - 2, gy | 0), fy = gy - v0;
   for (let px = 0; px < TILE; px++) {
    const gx = (px + 0.5) / ppm / step, u0 = Math.min(n - 2, gx | 0), fx = gx - u0, o = v0 * n + u0;
    const d = (grid[o] * (1 - fx) + grid[o + 1] * fx) * (1 - fy) + (grid[o + n] * (1 - fx) + grid[o + n + 1] * fx) * fy;
    let k = 0; while (k < edges.length && d > edges[k]) k++;
    let col = colours[k], r = col[0], g = col[1], b = col[2];
    // Soften each band edge a little: flat pastel steps, not stair-stepped pixels.
    if (k < edges.length) { const e = edges[k], t = (d - e * (1 - soft * 0.4)) / (e * soft * 0.4); if (t > 0) { const nx = colours[k + 1]; r += (nx[0] - r) * t * 0.5; g += (nx[1] - g) * t * 0.5; b += (nx[2] - b) * t * 0.5; } }
    const q = (py * TILE + px) * 4; data[q] = r; data[q + 1] = g; data[q + 2] = b; data[q + 3] = 255;
   }
  }
  c.putImageData(img, 0, 0); return canvas;
 }
 function buildLand(level: number, i: number, j: number): Tile {
  const ppm = 2 ** level, size = TILE / ppm, x0 = i * size, x1 = x0 + size, y0 = j * size, y1 = y0 + size;
  const hits = islandBoxes.filter(({ b }) => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1);
  const d = chart.dock, dockHere = Math.max(d.from.x, d.to.x) + 4 > x0 && Math.min(d.from.x, d.to.x) - 4 < x1 && Math.max(d.from.y, d.to.y) + 4 > y0 && Math.min(d.from.y, d.to.y) - 4 < y1;
  if (!hits.length && !dockHere) return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = TILE;
  const c = canvas.getContext('2d')!; c.setTransform(ppm, 0, 0, -ppm, -x0 * ppm, y1 * ppm);
  for (const { isl } of hits) drawIsland(c, isl, features, 1 / ppm);
  if (features.lighthouse && hits.some(h => h.isl.id === 'lighthouse')) drawLighthouse(c, features.lighthouse);
  if (dockHere) drawDock(c, d, 1 / ppm);
  return canvas;
 }
 const key = (layer: Layer, level: number, i: number, j: number) => `${layer}${level}:${i}:${j}`;
 function get(layer: Layer, level: number, i: number, j: number, build: boolean): Tile | undefined {
  const k = key(layer, level, i, j), hit = touch(k); if (hit !== undefined || !build) return hit;
  const t = layer === 'water' ? buildWater(level, i, j) : buildLand(level, i, j); put(k, t); return t;
 }
 return {
  /** Draw a layer over a world box. `m` is the world→device matrix; returns tiles built. */
  draw(c: CanvasRenderingContext2D, layer: Layer, level: number, box: { x0: number; x1: number; y0: number; y1: number }, m: number[], budget: { until: number; built: number }) {
   const size = TILE / 2 ** level;
   const needed = (Math.floor(box.y1 / size) - Math.floor(box.y0 / size) + 1) * (Math.floor(box.x1 / size) - Math.floor(box.x0 / size) + 1);
   limit = Math.max(limit, Math.ceil(needed * 2.5));
   for (let j = Math.floor(box.y0 / size); j <= Math.floor(box.y1 / size); j++) for (let i = Math.floor(box.x0 / size); i <= Math.floor(box.x1 / size); i++) {
    let t = get(layer, level, i, j, false), lv = level, ii = i, jj = j;
    if (t === undefined && (budget.built < 2 || performance.now() < budget.until)) { t = get(layer, level, i, j, true); budget.built++; }
    if (t === undefined) {
     // Stand in with a coarser tile while this one waits its turn.
     for (lv = level - 1; lv >= MIN_LEVEL; lv--) { ii = Math.floor(i * 2 ** (lv - level)); jj = Math.floor(j * 2 ** (lv - level)); t = get(layer, lv, ii, jj, false); if (t !== undefined) break; }
     if (t === undefined) continue;
    }
    if (!t) continue;
    const s = TILE / 2 ** lv, x0 = ii * s, y1 = (jj + 1) * s, k = s / TILE;
    // Each tile is drawn a hair oversize so neighbours never show a seam.
    const e = 0.6 / Math.hypot(m[0], m[1]);
    c.setTransform(m[0] * k, m[1] * k, -m[2] * k, -m[3] * k, m[0] * (x0 - e) + m[2] * (y1 + e) + m[4], m[1] * (x0 - e) + m[3] * (y1 + e) + m[5]);
    c.drawImage(t, 0, 0, TILE, TILE, 0, 0, TILE + 2 * e / k, TILE + 2 * e / k);
   }
  },
  /** One opaque canvas holding water and land round the view, world-anchored at the level's
   * resolution with a margin, so a frame draws one image instead of dozens of tiles and no
   * full-screen alpha layer (each cost a phone frame's worth in software raster). Started afresh
   * when the view leaves it or the level changes; missing tiles are filled in on later frames. */
  backdrop(level: number, view: { x0: number; x1: number; y0: number; y1: number }, budget: { until: number; built: number }) {
   const b = backdrop, ppm = 2 ** level;
   const inside = b.level === level && view.x0 >= b.x0 && view.x1 <= b.x1 && view.y0 >= b.y0 && view.y1 <= b.y1;
   if (inside && b.complete) return b;
   const size = TILE / ppm;
   let { x0, x1, y0, y1 } = b;
   if (!inside) {
    // A new frame of world round the view, with a margin so a moving boat keeps it for a while,
    // in whole tiles and no bigger than MAX_BACKDROP. At the same level it keeps its size and the
    // pixels it already has are slid across, so only the newly uncovered strip is drawn: rebuilding
    // the whole backdrop on every recentre showed coarse stand-in tiles flickering (task 2926).
    const cap = Math.floor(MAX_BACKDROP / TILE), same = b.level === level;
    const cols = (view.x1 - view.x0) / size, rows = (view.y1 - view.y0) / size;
    const nx = Math.min(cap, Math.max(Math.ceil(cols * 1.7) + 1, same ? b.canvas.width / TILE : 0));
    const ny = Math.min(cap, Math.max(Math.ceil(rows * 1.7) + 1, same ? b.canvas.height / TILE : 0));
    if (nx < Math.ceil(cols) + 2 || ny < Math.ceil(rows) + 2) return undefined; // too big: let the caller draw tiles
    x0 = Math.floor(view.x0 / size - (nx - cols) / 2) * size; x1 = x0 + nx * size;
    y0 = Math.floor(view.y0 / size - (ny - rows) / 2) * size; y1 = y0 + ny * size;
    const W = nx * TILE, H = ny * TILE;
    if (same && b.canvas.width === W && b.canvas.height === H && x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0) {
     b.ctx.globalCompositeOperation = 'copy'; b.ctx.drawImage(b.canvas, (b.x0 - x0) * ppm, (y1 - b.y1) * ppm); b.ctx.globalCompositeOperation = 'source-over';
     const i0 = Math.round(x0 / size), i1 = Math.round(x1 / size), j0 = Math.round(y0 / size), j1 = Math.round(y1 / size);
     for (const k of [...b.done]) { const [i, j] = k.split(':').map(Number); if (i < i0 || i >= i1 || j < j0 || j >= j1) b.done.delete(k); }
     Object.assign(b, { x0, x1, y0, y1, empty: false, used: { x: 0, y: 0, w: W, h: H } });
    } else {
     if (b.canvas.width !== W || b.canvas.height !== H) { b.canvas.width = W; b.canvas.height = H; } else b.ctx.clearRect(0, 0, W, H);
     Object.assign(b, { level, x0, x1, y0, y1, empty: true, used: { x: 0, y: 0, w: 0, h: 0 } }); b.done.clear(); composed++;
    }
   }
   // Fill in what is missing: each tile once, built within the frame's budget; a coarser tile stands
   // in until then. The tile cache can be small because the backdrop keeps what it was given.
   let complete = true; const u = b.used;
   let ux0 = b.empty ? Infinity : u.x, uy0 = b.empty ? Infinity : u.y, ux1 = b.empty ? -Infinity : u.x + u.w, uy1 = b.empty ? -Infinity : u.y + u.h;
   const used = (px: number, py: number) => { b.empty = false; ux0 = Math.min(ux0, px); uy0 = Math.min(uy0, py); ux1 = Math.max(ux1, px + TILE); uy1 = Math.max(uy1, py + TILE); };
   for (let j = Math.round(y0 / size); j < Math.round(y1 / size); j++) for (let i = Math.round(x0 / size); i < Math.round(x1 / size); i++) {
    const k = i + ':' + j; if (b.done.has(k)) continue;
    const px = (i * size - x0) * ppm, py = (y1 - (j + 1) * size) * ppm;
    const ts = LAYERS.map(layer => {
     let t = get(layer, level, i, j, false);
     if (t === undefined && (budget.built < 2 || performance.now() < budget.until)) { t = get(layer, level, i, j, true); budget.built++; }
     return t;
    });
    if (ts.every(t => t !== undefined)) { b.done.add(k); for (const t of ts) if (t) { used(px, py); b.ctx.drawImage(t, px, py); } continue; }
    complete = false;
    LAYERS.forEach((layer, n) => {
     if (ts[n]) { used(px, py); b.ctx.drawImage(ts[n]!, px, py); return; }
     for (let lv = level - 1; lv >= MIN_LEVEL; lv--) {
      const ii = Math.floor(i * 2 ** (lv - level)), jj = Math.floor(j * 2 ** (lv - level)), s2 = TILE / 2 ** lv, tt = get(layer, lv, ii, jj, false);
      if (tt === undefined) continue;
      if (tt) { used(px, py); const r = TILE / s2; b.ctx.drawImage(tt, (i * size - ii * s2) * r, ((jj + 1) * s2 - (j + 1) * size) * r, size * r, size * r, px, py, TILE, TILE); }
      break;
     }
    });
   }
   if (!b.empty) { u.x = ux0; u.y = uy0; u.w = ux1 - ux0; u.h = uy1 - uy0; } b.complete = complete;
   return b;
  },
  get size() { return cache.size; },
  get composed() { return composed; },
 };
}
export const levelFor = (pxPerMetre: number, previous?: number) => {
 const x = Math.log2(pxPerMetre) - 0.25;
 // Hysteresis: a speed zoom hovering on a boundary must not flip levels (each flip recomposes).
 if (previous !== undefined && x > previous - 1 - 0.15 && x <= previous + 0.15) return previous;
 return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.ceil(x)));
};
export { hash };
