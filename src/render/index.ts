// The look: camera, sea, islands, boat, marks and HUD, drawn in code on a 2D canvas. Reads only the
// Scene (core/types.ts); keeps its own painter state (camera, tile cache, wake, the sailor's seat).
// Order, back to front: the still world (depth bands, islands) → gust and lull patches (masked off
// the land) → ripples → haze → wake → course → ghost → boat → life (gulls, seal, whale, light) → HUD. See README.md.
import { angleDifference } from '../core';
import type { Scene, Vec2 } from '../core';
import { createCamera, toScreen, visibleBox, worldMatrix } from './camera';
import type { View } from './camera';
import { placeFeatures } from './features';
import type { Features } from './features';
import { createTiles, levelFor } from './tiles';
import { createSea } from './sea';
import { drawBoat, ghostDraw, poseOf, HALF_LENGTH } from './boat';
import { createWake } from './wake';
import { drawLife } from './life';
import { drawCourse, edgeArrow, targetPoint } from './marks';
import { drawHud, mapLabels } from './hud';
import type { Layout } from './hud';
import { palette, sizes } from './palette';
export { palette, font, sizes } from './palette';
export { readTrim } from './trim';
export type { TrimReading, TrimWord } from './trim';
export { panel } from './hud';

/** How much larger than life the boat is drawn at a given camera scale (CSS px per metre). */
export const boatScale = (scale: number, width: number, height: number) => {
 const want = Math.max(sizes.boatMinPx, Math.min(sizes.boatMaxPx, sizes.boatMinShare * Math.min(width, height)));
 return Math.max(1, Math.min(sizes.boatMaxScale, want / (7.62 * scale)));
};

type Profile = Record<string, number[]>;
/** Set `window.__sailboyProfile = {}` to collect per-layer paint times (ms) and where the boat is drawn. */
const NONE = new Set<string>();
declare global { interface Window { __sailboySkip?: Set<string>; __sailboyProfile?: Profile; __sailboyLook?: { boat: Vec2; boatPx: number; scale: number; level: number; built?: number; tiles?: number; composed?: number } } }

export function createRenderer(canvas: HTMLCanvasElement) {
 const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas 2D unavailable');
 const c = ctx;
 const camera = createCamera(), sea = createSea(), wake = createWake();
 let features: Features | undefined, tiles: ReturnType<typeof createTiles> | undefined, tileKey = '';
 let layoutKey = '', layout: Layout | undefined;
 let lastT = -1, lastWall = 0, sailor = 1, view: View | undefined, lastLevel: number | undefined;

 function measure(w: number, h: number): Layout {
  const key = `${w}x${h}`; if (layout && key === layoutKey) return layout;
  const style = getComputedStyle(canvas), safe = (e: string) => parseFloat(style.getPropertyValue('--safe-' + e)) || 0;
  const inset = { left: safe('left'), right: safe('right'), top: safe('top'), bottom: safe('bottom') };
  const u = Math.max(0.74, Math.min(1.25, Math.min(w, h) / 720));
  // On a touch screen the trim ring sits inside the right thumb pad, which is drawn as that ring.
  // (input/touch.ts labels the sheet pad "main / jib" and hides its own dot and words; this ring is its face.)
  const right = Array.from(document.querySelectorAll<HTMLElement>('.sailboy-thumb[aria-label="main / jib"]')).map(p => p.getBoundingClientRect()).find(r => r.width > 0);
  const trim = right ? { x: right.left + right.width / 2, y: right.top + right.height / 2, r: right.width / 2 * 0.82 }
   : { x: w - inset.right - sizes.margin - (sizes.trimRing + 16) * u, y: h - inset.bottom - sizes.margin - (sizes.trimRing + 22) * u, r: sizes.trimRing * u };
  layoutKey = key; return layout = { w, h, u, inset, trim, touch: !!right };
 }

 return { paint(scene: Scene) {
  const prof = window.__sailboyProfile, mark = prof ? (k: string, t0: number) => { (prof[k] ??= []).push(performance.now() - t0); return performance.now(); } : (_k: string, t0: number) => t0;
  let t0 = prof ? performance.now() : 0; const start = t0;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.width / dpr, h = canvas.height / dpr;
  const L = measure(w, h);
  const b = scene.current, prev = scene.previous, a = scene.alpha;
  const pos = { x: prev.position.x + (b.position.x - prev.position.x) * a, y: prev.position.y + (b.position.y - prev.position.y) * a };
  const lerpAngle = (x: number, y: number, k: number) => x + angleDifference(x, y) * k;
  const pose = poseOf(prev, b, a, lerpAngle), t = prev.time + (b.time - prev.time) * a;

  // Painter clock: sim time while sailing, wall time while paused (so the map still opens).
  const now = performance.now(); let dt: number, snap = false;
  if (lastT < 0 || t < lastT - 1e-9) { snap = true; dt = 0; }
  else if (t > lastT) dt = Math.min(0.25, t - lastT);
  else dt = Math.min(0.1, Math.max(0, (now - lastWall) / 1000));
  for (const e of scene.events) {
   if (e.kind === 'restart') { snap = true; wake.reset(); }
   if (e.kind === 'buoy' || e.kind === 'aground') wake.ring(pos, e.time, e.kind);
  }
  lastT = t; lastWall = now;
  const v = view = camera.update({ width: w, height: h, position: pos, heading: pose.heading, velocity: b.velocity, speed: b.speed, dt,
   zoom: scene.camera.zoom, tactical: scene.camera.tactical, map: !!scene.camera.map, mode: scene.settings.camera, snap });
  const wm = worldMatrix(v), m = wm.map(x => x * dpr);
  const box = visibleBox(v, 8), px = 1 / v.scale;

  // The still world.
  const draft = scene.settings.keelType === 'swing' ? 1.52 : 1.22; // catalina25() drafts
  const key = `${draft}`;
  if (!tiles || key !== tileKey) { features ??= placeFeatures(scene.chart); tiles = createTiles(scene.chart, features, draft); tileKey = key;
 }
  const skip = window.__sailboySkip ?? NONE;
  const level = lastLevel = levelFor(v.scale * dpr, lastLevel), budget = { until: now + 6, built: 0 };
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = palette.deep; c.fillRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingEnabled = true;
  // Water and land, one opaque image; per-tile drawing only if the backdrop would be absurdly big.
  const world = () => {
   const bd = tiles!.backdrop(level, box, budget);
   if (!bd) { tiles!.draw(c, 'water', level, box, m, budget); tiles!.draw(c, 'land', level, box, m, budget); return; }
   const k = 1 / 2 ** bd.level;
   c.setTransform(m[0] * k, m[1] * k, -m[2] * k, -m[3] * k, m[0] * bd.x0 + m[2] * bd.y1 + m[4], m[1] * bd.x0 + m[3] * bd.y1 + m[5]);
   c.drawImage(bd.canvas, 0, 0);
  };
  if (!skip.has('world')) world(); t0 = mark('world', t0);
  if (!skip.has('gusts')) sea.patches(c, scene, box, v.scale, t, m, v.mapBlend > 0.5 ? 0.8 : 1); t0 = mark('gusts', t0);
  if (!skip.has('ripples')) sea.ripples(c, scene, box, v.scale, t, m); t0 = mark('ripples', t0);
  if (!skip.has('flecks') && v.mapBlend < 0.5) sea.flecks(c, scene, box, v.scale, t, m, b.velocity); t0 = mark('flecks', t0);
  sea.haze(c, box, scene.chart.seaRadius, m);

  // Wake under the boat, in world metres.
  // Zoomed far out (tactical, map) she becomes a marker about 22 px long.
  const S = Math.max(v.scale * boatScale(v.scale, w, h), 2.9), E = S / v.scale;
  wake.push(pos, pose.heading, b.speed, t);
  c.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  // Aground: the keel stirs up a sandy cloud round her.
  if (b.grounded) { const r = 2.44 * E * 1.3; const g = c.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r * 1.6);
   g.addColorStop(0, 'rgba(214,186,128,0.55)'); g.addColorStop(1, 'rgba(214,186,128,0)'); c.fillStyle = g; c.beginPath(); c.arc(pos.x, pos.y, r * 1.6, 0, Math.PI * 2); c.fill(); }
  if (v.mapBlend < 0.5 && !skip.has('wake')) wake.draw(c, { p: pos, h: pose.heading, v: b.speed }, t, HALF_LENGTH * E, 2.44 * E, px); t0 = mark('wake', t0);

  // Course and buoys, then the ghost.
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCourse(c, v, scene.course, scene.run, scene.obstacles, t, pos); t0 = mark('course', t0);
  const boatAt = (p: Vec2, heading: number) => { const q = toScreen(v, p); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.translate(q.x, q.y); c.rotate(heading + v.rotation); c.scale(S, S); };
  if (scene.ghost) { c.globalAlpha = 0.33; boatAt(scene.ghost.position, scene.ghost.heading); drawBoat(c, ghostDraw(scene.ghost, t), 1 / S); c.globalAlpha = 1; }

  // The boat.
  const side = Math.abs(b.trueWindAngle) > 0.05 ? Math.sign(b.trueWindAngle) : sailor;
  sailor += (side - sailor) * (1 - Math.exp(-dt / 0.7));
  const ch = Math.cos(pose.heading), sh = Math.sin(pose.heading), aw = b.main.apparentWind;
  // Apparent wind "from", in boat-local metres (x starboard, y aft).
  const fromLocal = { x: -(aw.x * ch - aw.y * sh), y: (aw.x * sh + aw.y * ch) };
  boatAt(pos, pose.heading);
  if (v.mapBlend < 0.5) wake.bow(c, b.speed, 1 / S, HALF_LENGTH, t);
  drawBoat(c, { pose, main: b.main, jib: b.jib, rudderStalled: b.rudderStalled, grounded: b.grounded, sailorSide: sailor, apparentLocal: fromLocal, t, simple: v.scale < 1.5 }, 1 / S);
  t0 = mark('boat', t0);

  c.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  if (!skip.has('life')) drawLife(c, t, pos, box, px, features!, v.scale); t0 = mark('life', t0);

  // HUD in CSS pixels.
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (scene.course) { const tp = targetPoint(scene.course, scene.run); if (tp && v.mapBlend < 0.5) edgeArrow(c, v, tp.at, pos, { left: L.inset.left, right: L.inset.right, top: L.inset.top + (scene.run ? sizes.margin + 83 * L.u : 0), bottom: L.inset.bottom }); } // below the run panel (task 2926)
  if (v.mapBlend > 0.05) mapLabels(c, scene, L, p => toScreen(v, p), Math.min(1, v.mapBlend * 1.5));
  if (!skip.has('hud')) drawHud(c, scene, L, v, b, pose.heading, pos, t);
  t0 = mark('hud', t0);
  if (prof) { (prof.total ??= []).push(performance.now() - start); window.__sailboyLook = { boat: toScreen(v, pos), boatPx: 7.62 * S, scale: v.scale, level, built: budget.built, tiles: tiles.size, composed: tiles.composed }; }
 }, get view() { return view; } };
}
