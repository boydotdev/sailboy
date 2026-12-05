// The boat, the instrument Will reads trim from. A chunky Catalina 25 seen from above, drawn in its
// own metres (x to starboard, y aft, bow at −y) and scaled up past life size so the sails read on a
// phone. Every moving part comes from BoatState: sail angles (interpolated), the luffing/stalled
// flags and attack angles (through readTrim), heel (the masthead and the sails' heads swing out to
// leeward, as seen from straight above), rudder and tiller, and the true wind side for the sailor.
import type { BoatState, GhostPose, SailReadout } from '../core';
import { palette } from './palette';
import { flutter, readTrim } from './trim';
import type { TrimReading } from './trim';

export const HALF_LENGTH = 3.81, MAST_Y = -0.85, BOOM = 2.92, JIB_FOOT = 3.4, TACK_Y = -3.5;
/** Masthead height over the deck plane for the top-down heel projection (I = 8.84 m plus freeboard). */
export const MAST_HEIGHT = 9.4, HEEL_DRAWN = 0.42;

export interface BoatPose {
 heading: number; heel: number; boomAngle: number; jibAngle: number; rudderAngle: number;
 mainTrim: number; jibTrim: number; speed: number;
}

function hull(c: CanvasRenderingContext2D, k = 1) {
 // A touch broader than life (1.12×) so she looks chunky.
 const w = 1.22 * 1.12 * k, t = 1.0 * 1.12 * k, L = HALF_LENGTH * k;
 c.beginPath(); c.moveTo(0, -L);
 c.bezierCurveTo(0.62 * w, -0.88 * L, w, -0.42 * L, w, 0.1 * L);
 c.bezierCurveTo(w, 0.58 * L, 0.98 * t, 0.9 * L, t, L);
 c.lineTo(-t, L);
 c.bezierCurveTo(-0.98 * t, 0.9 * L, -w, 0.58 * L, -w, 0.1 * L);
 c.bezierCurveTo(-w, -0.42 * L, -0.62 * w, -0.88 * L, 0, -L);
 c.closePath();
}
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
 c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

interface SailSpec { tackX: number; tackY: number; headX: number; headY: number; angle: number; foot: number; trim: number; reading: TrimReading; deep: number }

/** One sail: straight luff-to-clew chord on the windward edge, a belly to leeward that deepens
 * as the sheet is eased and flattens as it comes in, rippling when it luffs. */
function sail(c: CanvasRenderingContext2D, s: SailSpec, t: number, px: number, phase: number) {
 const dx = Math.sin(s.angle), dy = Math.cos(s.angle), side = s.angle >= 0 ? 1 : -1;
 const nx = side * dy, ny = -side * dx; // toward leeward, square to the chord
 const cx = s.tackX + dx * s.foot, cy = s.tackY + dy * s.foot;
 const fl = flutter(s.reading), depth = s.foot * s.deep * (1 - 0.82 * fl);
 const pts: [number, number][] = [];
 for (let i = 0; i <= 16; i++) {
  const u = i / 16, arch = 4 * u * (1 - u) * (1 - 0.35 * u);
  const ripple = fl * s.foot * 0.13 * Math.sin(u * Math.PI * 5 - t * 26 + phase) * Math.sin(Math.PI * u);
  const off = depth * arch + ripple;
  pts.push([s.tackX + dx * s.foot * u + nx * off, s.tackY + dy * s.foot * u + ny * off]);
 }
 // Cloth: tack → belly → clew → head (the leech) → tack (the luff, up the mast or forestay).
 c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
 for (const p of pts) c.lineTo(p[0], p[1]);
 const lx = cx + (s.headX - cx) * 0.5 - nx * fl * Math.sin(t * 19 + phase) * s.foot * 0.06, ly = cy + (s.headY - cy) * 0.5 - ny * fl * Math.sin(t * 19 + phase) * s.foot * 0.06;
 c.quadraticCurveTo(lx + nx * depth * 0.4, ly + ny * depth * 0.4, s.headX, s.headY);
 c.closePath();
 { const m = c.getTransform(); c.save(); c.setTransform(m.a, m.b, m.c, m.d, m.e + 2, m.f + 3); c.fillStyle = 'rgba(20,50,60,0.13)'; c.fill(); c.restore(); }
 c.fillStyle = fl > 0.02 ? mix(palette.sail, palette.sailLuff, Math.min(1, fl * 1.1)) : palette.sail; c.fill();
 c.strokeStyle = palette.ink; c.lineWidth = 1.7 * px; c.lineJoin = 'round'; c.stroke();
 // Shade the belly side so the curve reads as cloth.
 c.beginPath(); c.moveTo(pts[2][0], pts[2][1]); for (let i = 2; i <= 13; i++) c.lineTo(pts[i][0] - nx * depth * 0.22, pts[i][1] - ny * depth * 0.22);
 c.strokeStyle = palette.sailShade; c.lineWidth = Math.max(1.6 * px, depth * 0.35); c.lineCap = 'round'; c.stroke();
 return { nx, ny, dx, dy, at: pts[4], pts };
}

/** Telltales: two ribbons near the luff, one each side. Both stream aft when the trim is right; the
 * windward one lifts and twirls as the sail starts to luff, the leeward one droops and curls when
 * it stalls. Drawn long and bright so they read at phone size. */
function telltales(c: CanvasRenderingContext2D, g: { nx: number; ny: number; dx: number; dy: number; at: [number, number]; pts: [number, number][] }, r: TrimReading, t: number, px: number, len: number) {
 // A stalled sail sheds eddies off its leeward side: small curls tumbling aft.
 if (r.word === 'stalled') {
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1.4 * px, 0.09); c.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
   const age = (t * 1.3 + k / 3) % 1, q = g.pts[5 + k * 3], d = 0.35 + age * 1.1, rr = 0.18 + age * 0.22;
   const ex = q[0] + g.nx * d + g.dx * age * 0.9, ey = q[1] + g.ny * d + g.dy * age * 0.9;
   c.globalAlpha = 1 - age; c.beginPath(); c.arc(ex, ey, rr, t * 7 + k, t * 7 + k + 4.2); c.stroke(); c.globalAlpha = 1;
  }
 }
 c.lineCap = 'round'; c.lineWidth = Math.max(2.2 * px, 0.16);
 for (const side of [-1, 1]) {
  // side −1 windward, +1 leeward.
  const bad = side < 0 ? Math.max(0, -r.flow) : Math.max(0, r.flow);
  const lift = bad > 0.45 ? (bad - 0.45) / 0.55 : 0;
  const ox = g.at[0] + side * g.nx * 0.12, oy = g.at[1] + side * g.ny * 0.12;
  // Stream: along the chord. Lift: turn up to 110° out to its side, and wave.
  const turn = lift * 1.9 + Math.sin(t * (9 + 6 * lift) + side) * (0.12 + 0.5 * lift);
  const ax = g.dx * Math.cos(turn) + side * g.nx * Math.sin(turn), ay = g.dy * Math.cos(turn) + side * g.ny * Math.sin(turn);
  const curl = lift * 0.8 * Math.sin(t * 14 + side * 2);
  const l = len * (1 - 0.35 * lift);
  c.strokeStyle = palette.telltale; c.beginPath(); c.moveTo(ox, oy);
  c.quadraticCurveTo(ox + ax * l * 0.55 - ay * l * curl * 0.4, oy + ay * l * 0.55 + ax * l * curl * 0.4, ox + ax * l - ay * l * curl, oy + ay * l + ax * l * curl);
  c.stroke();
 }
}

export function mix(a: string, b: string, t: number) {
 const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
 const x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}

export interface BoatDraw {
 pose: BoatPose; main?: SailReadout; jib?: SailReadout; rudderStalled?: boolean; grounded?: boolean;
 /** −1 or +1: which side the sailor sits, eased by the caller (−1 port). */
 sailorSide: number;
 trueWindLocal?: { x: number; y: number }; apparentLocal?: { x: number; y: number };
 t: number; ghost?: boolean; simple?: boolean;
}

/** Draw the boat with the context already at her centre, rotated to her heading and scaled so 1 =
 * one metre of boat. `px` is one screen pixel in those units. */
export function drawBoat(c: CanvasRenderingContext2D, d: BoatDraw, px: number) {
 // The masthead's lean is drawn at under half its true projection: at 30° the real one would sit
 // 4.7 m outboard and bury the hull under its own sails.
 const p = d.pose, heelOut = Math.sin(p.heel) * MAST_HEIGHT * HEEL_DRAWN;
 const main = d.main ? readTrim('main', d.main) : { flow: 0, word: 'about right' as const };
 const jib = d.jib ? readTrim('jib', d.jib) : { flow: 0, word: 'about right' as const };
 // Shadow on the water, offset toward the bottom right of the screen whatever the heading.
 if (!d.ghost) {
  c.save(); const m = c.getTransform(), sh = 0.55; c.setTransform(m.a, m.b, m.c, m.d, m.e + 3, m.f + 4);
  hull(c); c.fillStyle = `rgba(20,60,80,${0.16 * sh * 2})`; c.fill(); c.restore();
 }
 // Rudder blade under the stern.
 c.lineCap = 'round';
 c.strokeStyle = d.rudderStalled ? palette.port : palette.rudder; c.lineWidth = 0.3;
 c.beginPath(); c.moveTo(0, HALF_LENGTH - 0.1); c.lineTo(Math.sin(p.rudderAngle) * 1.05, HALF_LENGTH - 0.1 + Math.cos(p.rudderAngle) * 1.05); c.stroke();
 // Hull, with the leeward rail lower: a darker topside band shows on the side she heels to.
 hull(c); c.fillStyle = d.grounded ? '#f6dcc4' : palette.hull; c.fill();
 const heelSide = p.heel >= 0 ? 1 : -1, heelAmt = Math.min(1, Math.abs(p.heel) / 0.5);
 if (heelAmt > 0.02) {
  c.save(); hull(c); c.clip(); c.fillStyle = `rgba(36,73,78,${0.1 + 0.12 * heelAmt})`;
  c.translate(heelSide * (1.5 - 0.3 * heelAmt), 0); hull(c, 1.02); c.fill(); c.restore();
 }
 hull(c); c.strokeStyle = palette.ink; c.lineWidth = 1.6 * px; c.stroke();
 // Deck, shifted a little toward the high side as she heels.
 c.save(); c.translate(-heelSide * 0.12 * heelAmt, 0); hull(c, 0.86); c.fillStyle = palette.deck; c.fill(); c.restore();
 // Cockpit, tiller, cabin.
 roundRect(c, -0.7, 0.95, 1.4, 2.45, 0.45); c.fillStyle = palette.cockpit; c.fill(); c.strokeStyle = palette.inkSoft; c.lineWidth = 1 * px; c.stroke();
 const tillerTip = { x: -Math.sin(p.rudderAngle) * 1.55, y: HALF_LENGTH - 0.15 - Math.cos(p.rudderAngle) * 1.55 };
 c.strokeStyle = palette.woodShade; c.lineWidth = 0.16; c.beginPath(); c.moveTo(0, HALF_LENGTH - 0.15); c.lineTo(tillerTip.x, tillerTip.y); c.stroke();
 roundRect(c, -0.78, -2.05, 1.56, 2.75, 0.55); c.fillStyle = palette.cabin; c.fill(); c.strokeStyle = palette.ink; c.lineWidth = 1.1 * px; c.stroke();
 roundRect(c, -0.36, -1.7, 0.72, 0.6, 0.15); c.fillStyle = palette.deck; c.fill();
 if (!d.simple) { c.fillStyle = '#9fd0dc'; for (const s of [-1, 1]) for (const y of [-1.3, -0.6, 0.1]) { c.beginPath(); c.arc(s * 0.62, y, 0.11, 0, Math.PI * 2); c.fill(); } }
 // Booms and sails: main from the mast, jib from the stem; heads swung out by heel.
 const boomEnd = { x: Math.sin(p.boomAngle) * BOOM, y: MAST_Y + Math.cos(p.boomAngle) * BOOM };
 c.strokeStyle = palette.ink; c.lineWidth = Math.max(1.8 * px, 0.13); c.beginPath(); c.moveTo(0, MAST_Y); c.lineTo(boomEnd.x, boomEnd.y); c.stroke();
 // Camber drawn about twice life so the belly reads at phone size: deep eased, flat sheeted hard.
 const deep = (trim: number, sailName: 'main' | 'jib') => sailName === 'main' ? 0.34 - 0.17 * trim : 0.36 - 0.18 * trim;
 const jibG = sail(c, { tackX: 0, tackY: TACK_Y, headX: heelOut * 0.92, headY: MAST_Y - 0.25, angle: p.jibAngle, foot: JIB_FOOT, trim: p.jibTrim, reading: jib, deep: deep(p.jibTrim, 'jib') }, d.t, px, 1.7);
 const mainG = sail(c, { tackX: 0, tackY: MAST_Y, headX: heelOut, headY: MAST_Y + 0.15, angle: p.boomAngle, foot: BOOM, trim: p.mainTrim, reading: main, deep: deep(p.mainTrim, 'main') }, d.t, px, 0);
 if (!d.simple && !d.ghost) { telltales(c, jibG, jib, d.t, px, 1.5); telltales(c, mainG, main, d.t + 0.37, px, 1.3); }
 // Mast: foot on the cabin top, a line up to the masthead as seen from above, and the windex.
 c.strokeStyle = palette.ink; c.lineWidth = Math.max(2 * px, 0.14); c.beginPath(); c.moveTo(0, MAST_Y); c.lineTo(heelOut, MAST_Y + 0.15); c.stroke();
 c.fillStyle = palette.ink; c.beginPath(); c.arc(0, MAST_Y, 0.17, 0, Math.PI * 2); c.fill();
 if (d.apparentLocal && !d.simple) {
  const a = d.apparentLocal, m = Math.hypot(a.x, a.y) || 1, ux = a.x / m, uy = a.y / m, hx = heelOut, hy = MAST_Y + 0.15;
  c.strokeStyle = palette.ink; c.lineWidth = Math.max(1.4 * px, 0.08); c.beginPath(); c.moveTo(hx - ux * 0.35, hy - uy * 0.35); c.lineTo(hx + ux * 0.75, hy + uy * 0.75); c.stroke();
  c.fillStyle = palette.telltale; c.beginPath(); c.moveTo(hx + ux * 0.75, hy + uy * 0.75); c.lineTo(hx + ux * 0.45 - uy * 0.22, hy + uy * 0.45 + ux * 0.22); c.lineTo(hx + ux * 0.45 + uy * 0.22, hy + uy * 0.45 - ux * 0.22); c.fill();
 }
 // The sailor on the high side, hand on the tiller.
 if (!d.ghost) {
  const sx = d.sailorSide * 0.52, sy = 2.45;
  c.strokeStyle = palette.skin; c.lineWidth = 0.13; c.beginPath(); c.moveTo(sx * 0.8, sy - 0.1); c.lineTo(tillerTip.x * 0.9 + sx * 0.1, tillerTip.y + 0.15); c.stroke();
  c.fillStyle = palette.jacket; c.beginPath(); c.ellipse(sx, sy + 0.12, 0.42, 0.34, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = palette.inkSoft; c.lineWidth = 1 * px; c.stroke();
  c.fillStyle = palette.skin; c.beginPath(); c.arc(sx, sy - 0.05, 0.22, 0, Math.PI * 2); c.fill();
  c.fillStyle = palette.jacket; c.beginPath(); c.arc(sx, sy - 0.12, 0.2, Math.PI * 1.05, Math.PI * 1.95); c.fill();
 }
 return { main, jib };
}

/** The ghost of a best run: the same boat, faint, no crew. */
export function ghostDraw(g: GhostPose, t: number): BoatDraw {
 return { pose: { heading: g.heading, heel: g.heel, boomAngle: g.boomAngle, jibAngle: g.jibAngle, rudderAngle: 0, mainTrim: 0.5, jibTrim: 0.5, speed: 0 }, sailorSide: 1, t, ghost: true };
}

export function poseOf(prev: BoatState, cur: BoatState, a: number, angle: (x: number, y: number, a: number) => number): BoatPose {
 const l = (x: number, y: number) => x + (y - x) * a;
 return { heading: angle(prev.heading, cur.heading, a), heel: l(prev.heel, cur.heel), boomAngle: l(prev.boomAngle, cur.boomAngle), jibAngle: l(prev.jibAngle, cur.jibAngle),
  rudderAngle: l(prev.rudderAngle, cur.rudderAngle), mainTrim: cur.mainTrim, jibTrim: cur.jibTrim, speed: l(prev.speed, cur.speed) };
}
