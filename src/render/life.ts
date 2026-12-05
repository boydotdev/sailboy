// Small life, animated on sim time so it pauses with the game: gulls wheeling (two keep the boat
// company, the rest work the islands), a seal on a Crumb, a whale spout far out, the light turning.
import type { Vec2 } from '../core';
import { palette } from './palette';

const GULL_HOMES = [{ x: -40, y: 150, r: 70 }, { x: 640, y: 120, r: 55 }, { x: -800, y: 420, r: 45 }, { x: 780, y: -730, r: 80 }, { x: 1240, y: 120, r: 35 }];
/** Far out on the ocean side, to windward of the open-water course. */
export const WHALE = { x: 1900, y: 1300 };

function gull(c: CanvasRenderingContext2D, p: Vec2, dir: number, flap: number, size: number, px: number) {
 // Shadow on the water below and to the side: they fly ten-odd metres up.
 const sh = { x: p.x + size * 1.6, y: p.y - size * 2.2 };
 for (const [q, col] of [[sh, 'rgba(30,70,90,0.15)'], [p, '#ffffff']] as const) {
  c.save(); c.translate(q.x, q.y); c.rotate(dir);
  c.strokeStyle = col; c.lineWidth = Math.max(1.6 * px, size * 0.16); c.lineCap = 'round'; c.lineJoin = 'round';
  const w = size * (0.75 + 0.25 * flap);
  c.beginPath(); c.moveTo(-w, -size * 0.15 * flap); c.quadraticCurveTo(-w * 0.45, size * 0.38, 0, 0); c.quadraticCurveTo(w * 0.45, size * 0.38, w, -size * 0.15 * flap); c.stroke();
  if (col === '#ffffff') { c.strokeStyle = palette.inkSoft; c.lineWidth = Math.max(0.8 * px, size * 0.05); c.stroke(); }
  c.restore();
 }
}

export function drawLife(c: CanvasRenderingContext2D, t: number, boat: Vec2, box: { x0: number; x1: number; y0: number; y1: number }, px: number, feature: { lighthouse?: Vec2; seal?: Vec2 }, scale: number) {
 const seen = (p: Vec2, m: number) => p.x > box.x0 - m && p.x < box.x1 + m && p.y > box.y0 - m && p.y < box.y1 + m;
 const size = Math.max(1.1, 9 * px);
 // Gulls: drawn bigger than life when zoomed out so they stay birds, not dots.
 if (scale > 0.8) {
  const homes = [...GULL_HOMES, { x: boat.x + 18 * Math.sin(t * 0.05), y: boat.y + 14, r: 22 }, { x: boat.x - 10, y: boat.y - 16 * Math.cos(t * 0.04), r: 30 }];
  homes.forEach((h, i) => {
   const w = (i % 2 ? 1 : -1) * (0.22 + 0.04 * i), a = t * w + i * 2.1, p = { x: h.x + Math.cos(a) * h.r, y: h.y + Math.sin(a) * h.r * 0.8 };
   if (!seen(p, 30)) return;
   // Local −y is forward; the world frame here is y-up, so this turns her along her flight.
   const vx = -Math.sin(a) * h.r * w, vy = Math.cos(a) * h.r * 0.8 * w, dir = Math.atan2(vx, -vy);
   const flap = Math.max(0, Math.sin(t * 6 + i * 1.3)) * (Math.sin(t * 0.7 + i) > 0 ? 1 : 0.2);
   gull(c, p, dir, flap, size, px);
  });
 }
 // The seal: a grey comma on its rock, head up now and then.
 if (feature.seal && seen(feature.seal, 20) && scale > 0.8) {
  const s = feature.seal, up = Math.max(0, Math.sin(t * 0.4)) ** 4;
  c.save(); c.translate(s.x + 2, s.y + 3); c.rotate(0.5);
  c.fillStyle = '#8e9aa3'; c.beginPath(); c.ellipse(0, 0, 3.4, 1.5, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(3.1 + up * 0.4, 0.3 + up * 0.5, 1.15, 0, Math.PI * 2); c.fill();
  c.strokeStyle = palette.inkSoft; c.lineWidth = Math.max(0.15, 0.8 * px); c.stroke();
  c.fillStyle = palette.ink; c.beginPath(); c.arc(3.6 + up * 0.4, 0.6 + up * 0.5, 0.2, 0, Math.PI * 2); c.fill();
  c.restore();
 }
 // The whale: every 24 s a spout and a dark back, far out.
 const wt = (t % 24) / 24;
 if (seen(WHALE, 60) && wt < 0.35) {
  const k = wt / 0.35, back = Math.sin(Math.PI * k);
  c.fillStyle = `rgba(60,90,110,${0.55 * back})`; c.beginPath(); c.ellipse(WHALE.x, WHALE.y, 9, 3.2, 0.3, 0, Math.PI * 2); c.fill();
  if (k < 0.6) { const r = 2 + k * 14, a = 0.8 * (1 - k / 0.6);
   c.fillStyle = `rgba(255,255,255,${a})`; for (const [dx, dy, s] of [[0, 0, 1], [-r * 0.5, r * 0.3, 0.6], [r * 0.5, r * 0.35, 0.6], [0, r * 0.6, 0.5]]) { c.beginPath(); c.arc(WHALE.x + 3 + dx, WHALE.y + 1 + dy, r * 0.45 * s, 0, Math.PI * 2); c.fill(); } }
 }
 // The light: a soft beam sweeping round.
 if (feature.lighthouse && seen(feature.lighthouse, 140)) {
  const p = feature.lighthouse, a = t * 0.9, r = 120;
  const g = c.createRadialGradient(p.x, p.y, 2, p.x, p.y, r); g.addColorStop(0, 'rgba(255,246,190,0.5)'); g.addColorStop(1, 'rgba(255,246,190,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, r, a - 0.13, a + 0.13); c.closePath(); c.fill();
  c.fillStyle = palette.lamp; c.beginPath(); c.arc(p.x, p.y, 1.3, 0, Math.PI * 2); c.fill();
 }
}
