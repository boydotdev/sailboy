// Wake and foam behind the boat, and the splash rings events leave (a buoy touched, the keel on the
// bottom, the boom slamming across). Painter state only: it remembers where the stern has been.
import type { Vec2 } from '../core';
import { hash } from './features';

interface Point { x: number; y: number; h: number; v: number; t: number }
interface Ring { x: number; y: number; t: number; kind: string }
const KEEP = 12, EVERY = 0.08;

export function createWake() {
 let trail: Point[] = [], rings: Ring[] = [];
 return {
  reset() { trail = []; rings = []; },
  push(p: Vec2, heading: number, speed: number, t: number) {
   const last = trail[trail.length - 1];
   if (last && (t < last.t || Math.hypot(p.x - last.x, p.y - last.y) > 40)) trail = [];
   const l2 = trail[trail.length - 1];
   if (!l2 || t - l2.t >= EVERY) trail.push({ x: p.x, y: p.y, h: heading, v: speed, t });
   while (trail.length && trail[0].t < t - KEEP) trail.shift();
   while (rings.length && rings[0].t < t - 2) rings.shift();
  },
  ring(p: Vec2, t: number, kind: string) { rings.push({ x: p.x, y: p.y, t, kind }); },
  /** World transform set by the caller. `stern` is how far aft of the centre the drawn stern is. */
  draw(c: CanvasRenderingContext2D, now: { p: Vec2; h: number; v: number }, t: number, stern: number, beam: number, px: number) {
   const pts = [...trail, { x: now.p.x, y: now.p.y, h: now.h, v: now.v, t }];
   if (pts.length > 1) {
    const edge = (q: Point, side: number) => {
     const age = t - q.t, fx = Math.sin(q.h), fy = Math.cos(q.h), w = beam * 0.45 + age * (0.25 + 0.16 * q.v);
     return { x: q.x - fx * stern + side * fy * w, y: q.y - fy * stern - side * fx * w, age };
    };
    // Foam: a pale band between the two arms, fading with age and with less speed.
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = pts.length - 1; i > 0; i--) {
     const a = pts[i], b = pts[i - 1], age = t - b.t, life = 1 - age / KEEP, sp = Math.min(1, (a.v + b.v) / 2 / 2.6);
     if (sp < 0.04 || life <= 0) continue;
     const l0 = edge(a, -1), l1 = edge(b, -1), r0 = edge(a, 1), r1 = edge(b, 1);
     c.fillStyle = `rgba(255,255,255,${0.2 * life * life * sp})`; c.beginPath(); c.moveTo(l0.x, l0.y); c.lineTo(l1.x, l1.y); c.lineTo(r1.x, r1.y); c.lineTo(r0.x, r0.y); c.fill();
     c.strokeStyle = `rgba(255,255,255,${0.55 * life * sp})`; c.lineWidth = Math.max(px * 1.2, 0.15 + 0.15 * sp);
     c.beginPath(); c.moveTo(l0.x, l0.y); c.lineTo(l1.x, l1.y); c.moveTo(r0.x, r0.y); c.lineTo(r1.x, r1.y); c.stroke();
    }
    // Bubbles in the churned water right behind her.
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = pts.length - 1; i > Math.max(0, pts.length - 40); i--) {
     const q = pts[i], age = t - q.t, sp = Math.min(1, q.v / 2.6); if (sp < 0.15) continue;
     const k = Math.round(q.t / EVERY), side = hash(k, 3) - 0.5, fx = Math.sin(q.h), fy = Math.cos(q.h), w = beam * 0.4 + age * 0.3 * q.v;
     const r = (0.12 + 0.18 * hash(k, 4)) * sp * (1 - age / 4); if (r <= 0) continue;
     c.beginPath(); c.arc(q.x - fx * stern + fy * side * w, q.y - fy * stern - fx * side * w, Math.max(r, px * 0.8), 0, Math.PI * 2); c.fill();
    }
   }
   for (const r of rings) {
    const age = t - r.t, k = age / 2; if (k < 0 || k > 1) continue;
    c.strokeStyle = r.kind === 'aground' ? `rgba(190,160,100,${0.7 * (1 - k)})` : `rgba(255,255,255,${0.85 * (1 - k)})`;
    c.lineWidth = Math.max(px * 1.5, 0.3);
    for (const s of [1, 0.6]) { c.beginPath(); c.arc(r.x, r.y, (2 + age * 7) * s, 0, Math.PI * 2); c.stroke(); }
   }
  },
  /** A little white bow wave growing with speed (boat-local transform, bow at −y). */
  bow(c: CanvasRenderingContext2D, speed: number, px: number, halfLength: number, t?: number) {
   const s = Math.min(1, speed / 3); if (s < 0.08) return;
   c.strokeStyle = `rgba(255,255,255,${0.5 + 0.4 * s})`; c.lineWidth = Math.max(1.5 * px, 0.18 + 0.15 * s); c.lineCap = 'round';
   for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, -halfLength - 0.1); c.quadraticCurveTo(k * (0.9 + 0.5 * s), -halfLength + 0.6, k * (1.6 + 0.9 * s), -halfLength + 1.6 + 1.6 * s); c.stroke(); }
   // Spray off the bow once she is really moving (task 2926): flecks flung out and aft, more with speed.
   const fast = Math.max(0, Math.min(1, (speed - 1.8) / 1.4)); if (fast <= 0 || t === undefined) return;
   c.fillStyle = `rgba(255,255,255,${0.55 + 0.35 * fast})`;
   const n = Math.round(4 + 10 * fast);
   for (let i = 0; i < n; i++) {
    const life = 0.45, phase = ((t / life) + hash(i, 11)) % 1, side = i % 2 ? 1 : -1, out = (0.6 + 1.6 * hash(i, 12)) * (0.4 + phase) * (0.6 + 0.6 * fast);
    const x = side * (0.5 + out), y = -halfLength + 0.4 + phase * (1.2 + 2.2 * fast) + hash(i, 13) * 0.6, r = (0.07 + 0.1 * hash(i, 14)) * (1 - phase);
    c.beginPath(); c.arc(x, y, Math.max(r, px * 0.7), 0, Math.PI * 2); c.fill();
   }
  },
 };
}
