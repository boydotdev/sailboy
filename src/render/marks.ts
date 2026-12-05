// Racing furniture from the Scene: bobbing red and green buoys, flagged gates, dashed start and
// finish lines with their pins, the next target highlighted (a pulse and a rounding arrow), and an
// arrow at the screen edge with the distance when it is out of sight. Drawn in screen pixels at
// positions from the camera, so a buoy stays a buoy at any zoom.
import type { Course, RunState, Vec2 } from '../core';
import { palette, font } from './palette';
import { toScreen } from './camera';
import type { View } from './camera';

function buoy(c: CanvasRenderingContext2D, p: Vec2, colour: string, r: number, t: number, phase: number, flag = false) {
 const bob = Math.sin(t * 2.1 + phase), y = p.y + bob * r * 0.08, rr = r * (1 + 0.05 * bob);
 // Ring of water it stirs, shadow, body, a white band, a highlight.
 c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, p.y, rr * (1.5 + 0.12 * Math.sin(t * 2.1 + phase + 1)), 0, Math.PI * 2); c.stroke();
 c.fillStyle = 'rgba(20,60,80,0.2)'; c.beginPath(); c.arc(p.x + r * 0.3, y + r * 0.35, rr, 0, Math.PI * 2); c.fill();
 c.fillStyle = colour; c.beginPath(); c.arc(p.x, y, rr, 0, Math.PI * 2); c.fill();
 c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1.2, rr * 0.22); c.beginPath(); c.arc(p.x, y, rr * 0.62, 0, Math.PI * 2); c.stroke();
 c.strokeStyle = palette.ink; c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, y, rr, 0, Math.PI * 2); c.stroke();
 if (flag) {
  const sway = Math.sin(t * 3 + phase) * 0.15;
  c.strokeStyle = palette.ink; c.lineWidth = 1.4; c.beginPath(); c.moveTo(p.x, y); c.lineTo(p.x, y - r * 2.6); c.stroke();
  c.fillStyle = colour; c.beginPath(); c.moveTo(p.x, y - r * 2.6); c.lineTo(p.x + r * 1.5, y - r * (2.2 - sway)); c.lineTo(p.x, y - r * 1.8); c.closePath(); c.fill(); c.stroke();
 }
}

/** Screen radius of a buoy: true size when close, never smaller than a thumbnail dot. */
const buoyPx = (v: View, radius: number) => Math.max(5, Math.min(14, radius * v.scale * 1.6));

export function targetPoint(course: Course, run: RunState | undefined): { at: Vec2; label: string } | undefined {
 if (!run || run.status === 'finished') return undefined;
 if (run.status === 'ready') return { at: mid(course.start.a, course.start.b), label: 'start' };
 const tg = course.targets[run.nextTarget];
 if (!tg) return { at: mid(course.finish.a, course.finish.b), label: 'finish' };
 return { at: tg.kind === 'mark' ? tg.mark.position : mid(tg.gate.port, tg.gate.starboard), label: tg.kind === 'mark' ? tg.mark.id : tg.gate.id };
}
const mid = (a: Vec2, b: Vec2) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function drawCourse(c: CanvasRenderingContext2D, v: View, course: Course | undefined, run: RunState | undefined, obstacles: readonly { id: string; position: Vec2; radius: number }[], t: number, boat: Vec2) {
 const next = run && run.status !== 'finished' ? (run.status === 'ready' ? -1 : run.nextTarget) : -2;
 const drawn: Vec2[] = [];
 if (course) {
  // Lines: dashed, a pin buoy at each end. The one that matters now is brighter.
  const line = (l: Course['start'], live: boolean, finish: boolean) => {
   const a = toScreen(v, l.a), b = toScreen(v, l.b);
   c.setLineDash([7, 6]); c.lineDashOffset = -t * 8; c.lineCap = 'butt';
   c.strokeStyle = live ? palette.line : 'rgba(255,253,242,0.45)'; c.lineWidth = live ? 3 : 2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]);
   for (const [p, w] of [[a, l.a], [b, l.b]] as const) { buoy(c, p, finish ? palette.line : palette.pin, 6, t, w.x * 0.1, true); drawn.push(w); }
   if (finish) { // a chequer on the pin flags reads "finish"
    for (const p of [a, b]) { c.fillStyle = palette.ink; c.fillRect(p.x + 1, p.y - 15, 3, 3); c.fillRect(p.x + 4, p.y - 12, 3, 3); }
   }
  };
  const lastLeg = !!run && run.status === 'running' && run.nextTarget >= course.targets.length;
  line(course.start, !run || run.status === 'ready', false);
  if (course.finish.id !== course.start.id || lastLeg) line(course.finish, lastLeg, true);
  course.targets.forEach((tg, i) => {
   const live = i === next;
   const marks = tg.kind === 'mark' ? [{ p: tg.mark.position, col: tg.mark.side === 'port' ? palette.port : palette.starboard, r: tg.mark.radius, flag: false }]
    : [{ p: tg.gate.port, col: palette.port, r: 2, flag: true }, { p: tg.gate.starboard, col: palette.starboard, r: 2, flag: true }];
   if (tg.kind === 'gate') { const a = toScreen(v, tg.gate.port), b = toScreen(v, tg.gate.starboard);
    c.setLineDash([2, 6]); c.strokeStyle = live ? 'rgba(255,253,242,0.8)' : 'rgba(255,253,242,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]); }
   for (const m of marks) {
    const p = toScreen(v, m.p), r = buoyPx(v, m.r); drawn.push(m.p);
    if (live) { // pulse
     const k = (t * 0.8) % 1; c.strokeStyle = `rgba(255,243,160,${0.9 * (1 - k)})`; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, r * (1.8 + 2.2 * k), 0, Math.PI * 2); c.stroke();
     c.strokeStyle = palette.next; c.lineWidth = 2.5; c.beginPath(); c.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2); c.stroke();
    }
    buoy(c, p, m.col, r, t, m.p.x * 0.07 + m.p.y * 0.05, m.flag);
    if (live && tg.kind === 'mark') roundingArrow(c, p, r * 3.2, tg.mark.side, boat, m.p, v);
   }
   if (!live && i < next) { // already rounded: a small tick
    const p = toScreen(v, tg.kind === 'mark' ? tg.mark.position : mid(tg.gate.port, tg.gate.starboard));
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 4, p.y - 14); c.lineTo(p.x - 1, p.y - 11); c.lineTo(p.x + 5, p.y - 18); c.stroke();
   }
  });
 }
 // Any other buoy the hull can bump.
 for (const o of obstacles) {
  if (drawn.some(d => Math.hypot(d.x - o.position.x, d.y - o.position.y) < 0.5)) continue;
  buoy(c, toScreen(v, o.position), palette.pin, buoyPx(v, o.radius), t, o.position.x);
 }
}

/** A curved arrow round the next mark: anticlockwise for "leave to port", clockwise for starboard. */
function roundingArrow(c: CanvasRenderingContext2D, p: Vec2, r: number, side: 'port' | 'starboard', boat: Vec2, mark: Vec2, v: View) {
 const toBoat = Math.atan2(-(boat.y - mark.y), boat.x - mark.x) + v.rotation;
 // Screen y is down, so screen-anticlockwise is a decreasing canvas angle.
 const dir = side === 'port' ? -1 : 1, a0 = toBoat + dir * 0.4, a1 = a0 + dir * 1.9;
 c.strokeStyle = palette.next; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.arc(p.x, p.y, r, a0, a1, dir < 0); c.stroke();
 const ex = p.x + Math.cos(a1) * r, ey = p.y + Math.sin(a1) * r, tx = -Math.sin(a1) * dir, ty = Math.cos(a1) * dir;
 c.fillStyle = palette.next; c.beginPath(); c.moveTo(ex + tx * 7, ey + ty * 7); c.lineTo(ex - tx * 1 + Math.cos(a1) * 5, ey - ty * 1 + Math.sin(a1) * 5); c.lineTo(ex - tx * 1 - Math.cos(a1) * 5, ey - ty * 1 - Math.sin(a1) * 5); c.closePath(); c.fill();
}

/** Off-screen target: an arrow on the edge pointing at it, with the distance. */
export function edgeArrow(c: CanvasRenderingContext2D, v: View, at: Vec2, from: Vec2, inset: { left: number; right: number; top: number; bottom: number }) {
 const p = toScreen(v, at), x0 = inset.left + 24, x1 = v.width - inset.right - 24, y0 = inset.top + 24, y1 = v.height - inset.bottom - 24;
 if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) return;
 const cx = v.width / 2, cy = v.height / 2, dx = p.x - cx, dy = p.y - cy;
 const k = Math.min(dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : Infinity, dy > 0 ? (y1 - cy) / dy : dy < 0 ? (y0 - cy) / dy : Infinity);
 const ex = cx + dx * k, ey = cy + dy * k, a = Math.atan2(dy, dx), dist = Math.hypot(at.x - from.x, at.y - from.y);
 c.save(); c.translate(ex, ey);
 c.fillStyle = palette.panel; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.fill(); c.strokeStyle = palette.panelEdge; c.lineWidth = 1; c.stroke();
 c.rotate(a); c.fillStyle = palette.ink; c.beginPath(); c.moveTo(18, 0); c.lineTo(9, -6); c.lineTo(9, 6); c.closePath(); c.fill(); c.rotate(-a);
 c.fillStyle = palette.ink; c.font = font(11, 700); c.textAlign = 'center'; c.textBaseline = 'middle';
 c.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)}k` : `${Math.round(dist)}`, 0, 0);
 c.font = font(9, 600); c.fillText('m', 0, 10);
 c.restore();
}
