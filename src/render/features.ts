// Where the still things go: trees, houses, boulders, tufts, the lighthouse and the seal's rock.
// Placed once per chart from the chart's own shore distance, with a fixed hash, so every run and
// every screenshot shows the same island. Painting may have its own randomness; this has none.
import type { SceneChart, Vec2 } from '../core';

export const hash = (i: number, j: number, k = 0) => {
 let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1);
 h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
 return (h >>> 0) / 4294967296;
};

export interface Tree { x: number; y: number; r: number; tone: number }
export interface House { x: number; y: number; w: number; h: number; angle: number; roof: number }
export interface Boulder { x: number; y: number; r: number }
export interface Features {
 trees: Tree[]; houses: House[]; boulders: Boulder[]; tufts: Vec2[];
 lighthouse?: Vec2; seal?: Vec2; bounds: Map<string, { x0: number; x1: number; y0: number; y1: number }>;
}

export function centroid(pts: readonly Vec2[]): Vec2 {
 let x = 0, y = 0; for (const p of pts) { x += p.x; y += p.y; } return { x: x / pts.length, y: y / pts.length };
}
export function bounds(pts: readonly Vec2[], margin = 0) {
 let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
 for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
 return { x0: x0 - margin, x1: x1 + margin, y0: y0 - margin, y1: y1 + margin };
}
function inside(pts: readonly Vec2[], x: number, y: number) {
 let c = false;
 for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
  const a = pts[i], b = pts[j];
  if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
 }
 return c;
}
/** Distance inland from the drawn outline (positive inside), exact for the polygon. */
function inland(pts: readonly Vec2[], x: number, y: number) {
 let d = Infinity;
 for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
  const a = pts[j], b = pts[i], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey)));
  d = Math.min(d, Math.hypot(x - a.x - ex * t, y - a.y - ey * t));
 }
 return inside(pts, x, y) ? d : -d;
}

/** Houses by the harbour on Home, one on East Holm, a cottage by the light. Metres, from the chart. */
const HOUSE_SPOTS = [
 { island: 'home', x: -40, y: -95, angle: 0.15 }, { island: 'home', x: 12, y: -88, angle: -0.05 }, { island: 'home', x: 66, y: -100, angle: 0.3 },
 { island: 'home', x: -95, y: -60, angle: 0.5 }, { island: 'home', x: 40, y: -45, angle: -0.2 }, { island: 'home', x: 120, y: -60, angle: 0.1 },
 { island: 'east', x: 430, y: 330, angle: -0.4 }, { island: 'sister-west', x: -925, y: 395, angle: 0.6 },
];

export function placeFeatures(chart: SceneChart): Features {
 const f: Features = { trees: [], houses: [], boulders: [], tufts: [], bounds: new Map() };
 for (const isl of chart.islands) f.bounds.set(isl.id, bounds(isl.outline, 12));
 HOUSE_SPOTS.forEach((s, n) => {
  const isl = chart.islands.find(i => i.id === s.island); if (!isl || inland(isl.outline, s.x, s.y) < 12) return;
  f.houses.push({ x: s.x, y: s.y, w: 9 + 4 * hash(n, 1), h: 7 + 3 * hash(n, 2), angle: s.angle, roof: n % 4 });
 });
 const nearHouse = (x: number, y: number) => f.houses.some(h => Math.hypot(h.x - x, h.y - y) < 13);
 for (const isl of chart.islands) {
  const b = bounds(isl.outline), seed = isl.id.length * 131 + Math.round(b.x0);
  if (isl.kind === 'island') {
   const cell = isl.outline.length > 10 ? 11 : 9;
   for (let gx = Math.floor(b.x0 / cell); gx <= b.x1 / cell; gx++) for (let gy = Math.floor(b.y0 / cell); gy <= b.y1 / cell; gy++) {
    const x = (gx + 0.15 + 0.7 * hash(gx, gy, seed)) * cell, y = (gy + 0.15 + 0.7 * hash(gx, gy, seed + 1)) * cell;
    const d = inland(isl.outline, x, y); if (d < 10 || nearHouse(x, y)) continue;
    // Clumps: a slow lumpy field decides where the woods are.
    const clump = 0.5 + 0.5 * Math.sin(x * 0.021 + seed) * Math.cos(y * 0.017 - seed * 0.3);
    if (hash(gx, gy, seed + 2) > 0.25 + 0.75 * clump) continue;
    f.trees.push({ x, y, r: 3.6 + 2.6 * hash(gx, gy, seed + 3), tone: hash(gx, gy, seed + 4) });
   }
   // Boulders scattered along the beach.
   isl.outline.forEach((p, i) => { const q = isl.outline[(i + 1) % isl.outline.length];
    if (hash(i, seed, 5) < 0.45) { const t = hash(i, seed, 6); f.boulders.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, r: 1.6 + 2 * hash(i, seed, 7) }); } });
  }
  if (isl.kind === 'sand') for (let n = 0; n < 26; n++) {
   const x = b.x0 + (b.x1 - b.x0) * hash(n, seed, 8), y = b.y0 + (b.y1 - b.y0) * hash(n, seed, 9);
   if (inland(isl.outline, x, y) > 12) f.tufts.push({ x, y });
  }
 }
 const light = chart.islands.find(i => i.id === 'lighthouse'); if (light) f.lighthouse = centroid(light.outline);
 const seal = chart.islands.find(i => i.id === 'crumb-4') ?? chart.islands.find(i => i.kind === 'rock'); if (seal) f.seal = centroid(seal.outline);
 return f;
}

