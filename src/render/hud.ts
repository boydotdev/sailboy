// The HUD, kept small: speed and heel, the wind ring (true and apparent, the no-go wedge), the trim
// ring that mirrors the right stick with its live dot, the timer and splits in a run, the optional
// coach line, and the map's names. Words are few, plain and lower-case.
import type { BoatState, Scene, Vec2 } from '../core';
import { mpsToKnots, radToDeg } from '../core';
import { palette, font, sizes } from './palette';
import { readTrim } from './trim';
import type { TrimReading } from './trim';
import { COACH_POLAR } from './polar-table';

export interface Insets { left: number; right: number; top: number; bottom: number }
export interface Layout { w: number; h: number; u: number; inset: Insets; trim: { x: number; y: number; r: number }; touch: boolean }

export function panel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number = sizes.corner) {
 c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
 c.fillStyle = palette.panel; c.fill(); c.strokeStyle = palette.panelEdge; c.lineWidth = 1; c.stroke();
}
const stateColour = (r: TrimReading) => r.word === 'luffing' ? palette.luff : r.word === 'stalled' ? palette.stall : palette.good;

/** Best speed (knots) at a true wind speed and angle, bilinear in the baked polar. */
export function coachPolar(twsKn: number, twaDeg: number) {
 const { tws, twa, speed } = COACH_POLAR, a = Math.min(180, Math.abs(twaDeg));
 const br = (xs: number[], x: number): [number, number, number] => { if (x <= xs[0]) return [0, 0, 0]; for (let i = 0; i < xs.length - 1; i++) if (x <= xs[i + 1]) return [i, i + 1, (x - xs[i]) / (xs[i + 1] - xs[i])]; return [xs.length - 1, xs.length - 1, 0]; };
 const [i0, i1, fi] = br(tws, twsKn), [j0, j1, fj] = br(twa, a);
 const at = (i: number, j: number) => speed[i][j];
 const lo = at(i0, j0) + (at(i0, j1) - at(i0, j0)) * fj, hi = at(i1, j0) + (at(i1, j1) - at(i1, j0)) * fj;
 return (lo + (hi - lo) * fi) * (twsKn < tws[0] ? Math.max(0, twsKn) / tws[0] : 1);
}

export function drawHud(c: CanvasRenderingContext2D, scene: Scene, L: Layout, view: { rotation: number; mapBlend: number }, b: BoatState, heading: number, pos: Vec2, t: number) {
 const u = L.u, I = L.inset, m = sizes.margin;
 c.textBaseline = 'alphabetic';
 // Speed and heel, top left.
 {
  const x = I.left + m, y = I.top + m, w = 104 * u, h = 64 * u;
  panel(c, x, y, w, h);
  c.fillStyle = palette.ink; c.textAlign = 'left'; c.font = font(30 * u, 750);
  const kn = mpsToKnots(b.speed).toFixed(1); c.fillText(kn, x + 12 * u, y + 36 * u);
  const kw = c.measureText(kn).width; c.font = font(12 * u, 650); c.fillStyle = palette.inkSoft; c.fillText('kn', x + 15 * u + kw, y + 36 * u);
  c.font = font(12 * u, 650); c.fillStyle = palette.ink;
  const heel = Math.abs(radToDeg(b.heel));
  c.fillText(`heel ${heel.toFixed(0)}°`, x + 12 * u, y + 54 * u);
  // A tiny heel bar: how far toward the 30° rail-down.
  const bx = x + 70 * u, by = y + 50 * u, bw = 24 * u; c.fillStyle = palette.inkFaint; c.fillRect(bx, by, bw, 3 * u);
  c.fillStyle = heel > 25 ? palette.luff : palette.good; c.fillRect(bx, by, bw * Math.min(1, heel / 30), 3 * u);
  const extra = [b.grounded ? 'aground' : '', scene.status.timeScale > 1 ? `${scene.status.timeScale}x` : '', scene.settings.assist !== 'off' ? `crew ${scene.settings.assist}` : ''].filter(Boolean).join(' · ');
  if (extra) { c.font = font(11 * u, 650); c.fillStyle = b.grounded ? palette.lightRed : palette.inkSoft; c.fillText(extra, x + 4 * u, y + h + 15 * u); }
 }
 windRing(c, scene, L, view.rotation, b, heading, pos, t);
 trimRing(c, scene, L, b);
 if (scene.run && scene.course) runPanel(c, scene, L);
 if (scene.settings.coach) coachLine(c, scene, L, b, pos, t);
 if (scene.status.paused) pauseCard(c, scene, L);
}

function arrow(c: CanvasRenderingContext2D, cx: number, cy: number, ang: number, r0: number, r1: number, col: string, width: number) {
 // Drawn blowing toward the centre from the side the wind comes from (canvas angle `ang`).
 const sx = cx + Math.cos(ang) * r1, sy = cy + Math.sin(ang) * r1, ex = cx + Math.cos(ang) * r0, ey = cy + Math.sin(ang) * r0;
 c.strokeStyle = col; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
 const hx = -Math.cos(ang), hy = -Math.sin(ang), k = width * 2.2;
 c.fillStyle = col; c.beginPath(); c.moveTo(ex + hx * k * 0.6, ey + hy * k * 0.6); c.lineTo(ex - hx * k * 0.6 - hy * k, ey - hy * k * 0.6 + hx * k); c.lineTo(ex - hx * k * 0.6 + hy * k, ey - hy * k * 0.6 - hx * k); c.closePath(); c.fill();
}

function windRing(c: CanvasRenderingContext2D, scene: Scene, L: Layout, rot: number, b: BoatState, heading: number, pos: Vec2, t: number) {
 const R = sizes.windRing * L.u, x = L.w - L.inset.right - sizes.margin - R - 4, y = L.inset.top + sizes.margin + 40 + R;
 c.fillStyle = palette.panel; c.beginPath(); c.arc(x, y, R + 9 * L.u, 0, Math.PI * 2); c.fill(); c.strokeStyle = palette.panelEdge; c.lineWidth = 1; c.stroke();
 const w = scene.windAt(pos.x, pos.y, t), tw = w.velocity;
 // Canvas angle of a world direction (x east, y north) under the view's rotation.
 const canvasAngle = (vx: number, vy: number) => Math.atan2(-vy, vx) + rot;
 const from = canvasAngle(-tw.x, -tw.y);
 // No-go wedge: ±40° either side of where the wind comes from.
 c.fillStyle = 'rgba(232,104,107,0.14)'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, from - 0.7, from + 0.7); c.closePath(); c.fill();
 c.strokeStyle = palette.inkFaint; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.stroke();
 for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + rot - Math.PI / 2, l = k % 2 ? 3 : 5; c.beginPath(); c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); c.lineTo(x + Math.cos(a) * (R - l), y + Math.sin(a) * (R - l)); c.stroke(); }
 c.fillStyle = palette.ink; c.font = font(10 * L.u, 750); c.textAlign = 'center'; c.textBaseline = 'middle';
 c.fillText('n', x + Math.cos(rot - Math.PI / 2) * (R + 1) , y + Math.sin(rot - Math.PI / 2) * (R + 1));
 // The boat in the middle, pointing where she points.
 c.save(); c.translate(x, y); c.rotate(heading + rot); c.fillStyle = palette.hull; c.strokeStyle = palette.ink; c.lineWidth = 1.2;
 const s = R * 0.09; c.beginPath(); c.moveTo(0, -4 * s); c.quadraticCurveTo(1.8 * s, -1 * s, 1.2 * s, 3.5 * s); c.lineTo(-1.2 * s, 3.5 * s); c.quadraticCurveTo(-1.8 * s, -1 * s, 0, -4 * s); c.fill(); c.stroke(); c.restore();
 const aw = b.main.apparentWind;
 arrow(c, x, y, from, R * 0.48, R - 2, palette.trueWind, 3.2 * L.u);
 if (Math.hypot(aw.x, aw.y) > 0.2) arrow(c, x, y, canvasAngle(-aw.x, -aw.y), R * 0.48, R * 0.86, palette.apparent, 2.6 * L.u);
 c.textBaseline = 'alphabetic'; c.fillStyle = palette.ink; c.font = font(12 * L.u, 700);
 c.fillText(`${mpsToKnots(Math.hypot(tw.x, tw.y)).toFixed(0)} kn`, x, y + R + 24 * L.u);
 c.font = font(10 * L.u, 600); c.fillStyle = palette.inkSoft; c.fillText(`apparent ${mpsToKnots(Math.hypot(aw.x, aw.y)).toFixed(0)}`, x, y + R + 36 * L.u);
}

function trimRing(c: CanvasRenderingContext2D, scene: Scene, L: Layout, b: BoatState) {
 const { x, y, r: R } = L.trim, st = scene.settings, u = L.u;
 const main = readTrim('main', b.main), jib = readTrim('jib', b.jib);
 if (!L.touch) { c.fillStyle = palette.panel; c.beginPath(); c.arc(x, y, R + 12 * u, 0, Math.PI * 2); c.fill(); c.strokeStyle = palette.panelEdge; c.lineWidth = 1; c.stroke(); }
 // Track, the grab radius (inside it the stick lets go of the sheet), the horizon between halves.
 c.lineCap = 'round'; c.strokeStyle = 'rgba(36,73,78,0.12)'; c.lineWidth = 8 * u; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.stroke();
 c.setLineDash([2, 4]); c.strokeStyle = palette.inkFaint; c.lineWidth = 1; c.beginPath(); c.arc(x, y, R * st.grabRadius, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
 c.beginPath(); c.moveTo(x - R - 6, y); c.lineTo(x - R * st.grabRadius, y); c.moveTo(x + R * st.grabRadius, y); c.lineTo(x + R + 6, y); c.stroke();
 // Arcs fill from the right end toward the left as the sheet comes in (CONTROLS.md), the way the
 // thumb scoops; reversed sweep fills the other way. Colour: green drawing, coral luffing, violet stalled.
 const bottomIsMain = !st.swapHalves, rev = st.reverseSweep;
 const arc = (bottom: boolean, trim: number, r: TrimReading) => {
  const start = rev ? Math.PI : 0, span = Math.PI * trim, ccw = bottom === rev;
  const end = bottom ? (rev ? Math.PI - span : span) : (rev ? Math.PI + span : -span);
  c.strokeStyle = stateColour(r); c.lineWidth = 8 * u; c.beginPath(); c.arc(x, y, R, start, end, ccw); c.stroke();
 };
 arc(bottomIsMain, b.mainTrim, main); arc(!bottomIsMain, b.jibTrim, jib);
 // The live stick.
 const rs = scene.rightStick; c.fillStyle = palette.ink; c.beginPath(); c.arc(x + rs.x * R, y - rs.y * R, 5.5 * u, 0, Math.PI * 2); c.fill();
 c.fillStyle = '#fff'; c.beginPath(); c.arc(x + rs.x * R - 1.5 * u, y - rs.y * R - 1.5 * u, 1.6 * u, 0, Math.PI * 2); c.fill();
 c.font = font(11 * u, 700); c.textAlign = 'center';
 const label = (txt: string, r: TrimReading, top: boolean) => {
  const ty = top ? y - R - 14 * u : y + R + 22 * u;
  c.fillStyle = palette.ink; c.fillText(r.word === 'about right' ? txt : `${txt} · ${r.word}`, x, ty);
 };
 label(bottomIsMain ? 'jib' : 'main', bottomIsMain ? jib : main, true); label(bottomIsMain ? 'main' : 'jib', bottomIsMain ? main : jib, false);
}

const clock = (s: number) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };

function runPanel(c: CanvasRenderingContext2D, scene: Scene, L: Layout) {
 const run = scene.run!, course = scene.course!, u = L.u, x = L.w / 2, y = L.inset.top + sizes.margin;
 const n = course.targets.length;
 const lines: string[] = [];
 const big = run.status === 'ready' ? 'ready' : clock(run.elapsed + run.penalties);
 if (run.status === 'ready') lines.push(course.name);
 else if (run.status === 'running') lines.push(run.nextTarget < n ? `mark ${run.nextTarget + 1} of ${n}` : 'to the finish');
 else lines.push('finished');
 const last = run.splits[run.splits.length - 1];
 if (last !== undefined && run.splits.length) lines.push(`split ${clock(last)}${run.splits.length > 1 ? `  (+${clock(last - run.splits[run.splits.length - 2])})` : ''}`);
 if (run.penalties) lines.push(`+${run.penalties.toFixed(0)} s`);
 c.font = font(26 * u, 750); const w = Math.max(130 * u, c.measureText(big).width + 40 * u, ...lines.map(l => { c.font = font(11 * u, 650); return c.measureText(l).width + 30 * u; }));
 panel(c, x - w / 2, y, w, (38 + lines.length * 15) * u);
 c.textAlign = 'center'; c.fillStyle = palette.ink; c.font = font(26 * u, 750); c.fillText(big, x, y + 30 * u);
 c.font = font(11 * u, 650); c.fillStyle = palette.inkSoft; lines.forEach((l, i) => c.fillText(l, x, y + (48 + i * 15) * u));
}

function coachLine(c: CanvasRenderingContext2D, scene: Scene, L: Layout, b: BoatState, pos: Vec2, t: number) {
 const w = scene.windAt(pos.x, pos.y, t), tws = mpsToKnots(Math.hypot(w.velocity.x, w.velocity.y)), twa = Math.abs(radToDeg(b.trueWindAngle));
 const best = coachPolar(tws, twa);
 const text = twa < 33 || best < 0.3 ? 'too close to the wind' : `${Math.round(100 * mpsToKnots(b.speed) / best)}% of her best here · ${twa.toFixed(0)}° off the wind`;
 const u = L.u; c.font = font(12 * u, 650); const tw = c.measureText(text).width + 24 * u, y = L.h - L.inset.bottom - sizes.margin - 26 * u;
 panel(c, L.w / 2 - tw / 2, y, tw, 24 * u, 12 * u);
 c.fillStyle = palette.ink; c.textAlign = 'center'; c.fillText(text, L.w / 2, y + 16.5 * u);
}

function pauseCard(c: CanvasRenderingContext2D, scene: Scene, L: Layout) {
 const u = L.u, w = Math.min(L.w - 40, 380 * u), h = 74 * u, x = L.w / 2 - w / 2, y = L.h * 0.32;
 c.fillStyle = 'rgba(36,73,78,0.18)'; c.fillRect(0, 0, L.w, L.h);
 panel(c, x, y, w, h, 18 * u);
 c.textAlign = 'center'; c.fillStyle = palette.ink; c.font = font(22 * u, 750); c.fillText('paused', L.w / 2, y + 32 * u);
 c.font = font(11.5 * u, 600); c.fillStyle = palette.inkSoft;
 c.fillText(scene.status.mode === 'free' ? 'esc sail · r restart · 1–4 wind · t time · m map' : 'esc sail · r restart · m map', L.w / 2, y + 55 * u);
}

/** Names on the map, and a little "map" tag. Screen space; `pt` maps world to screen. */
export function mapLabels(c: CanvasRenderingContext2D, scene: Scene, L: Layout, pt: (v: Vec2) => Vec2, alpha: number) {
 c.globalAlpha = alpha; c.textAlign = 'center'; c.textBaseline = 'middle';
 const named = new Set<string>();
 for (const isl of scene.chart.islands) {
  // The Crumbs get one name between them.
  const name = isl.id.startsWith('crumb') ? 'the Crumbs' : isl.name; if (named.has(name)) continue; named.add(name);
  const pts = isl.id.startsWith('crumb') ? scene.chart.islands.filter(i => i.id.startsWith('crumb')).flatMap(i => i.outline) : isl.outline;
  let cx = 0, y1 = -Infinity; for (const p of pts) { cx += p.x / pts.length; y1 = Math.max(y1, p.y); }
  const p = pt({ x: cx, y: y1 }); c.font = font(11 * L.u, 700);
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,253,246,0.8)'; c.strokeText(name.toLowerCase(), p.x, p.y - 9); c.fillStyle = palette.ink; c.fillText(name.toLowerCase(), p.x, p.y - 9);
 }
 c.font = font(12 * L.u, 750); c.fillStyle = palette.ink; c.textAlign = 'center';
 c.fillText('map', L.w / 2, L.h - L.inset.bottom - sizes.margin - 6); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
}
