// The camera: pure, no DOM, so it is unit-tested. North up by default, boat-up as a setting. It
// follows the boat smoothly with a little lead in the direction of travel, zooms out with speed,
// on the shoulder buttons (the game's camera.zoom), for the wide tactical view (LB held), and
// fits the whole chart for the map. Smoothing runs on sim time while the boat moves and on wall
// time while paused, so a test that drives frames faster than real time still sees the boat.
import type { Vec2 } from '../core';

export interface CameraInput {
 /** CSS pixels. */
 width: number; height: number;
 position: Vec2; heading: number; velocity: Vec2; speed: number;
 /** Seconds since the last paint to smooth over (see createCamera). */
 dt: number;
 zoom: number; tactical: boolean; map: boolean; mode: 'north-up' | 'boat-up';
 /** Jump straight to the target: first paint, restart, a teleport. */
 snap?: boolean;
}
export interface View {
 width: number; height: number;
 /** World point at the screen centre, CSS px per metre, screen rotation (radians, clockwise). */
 centre: Vec2; scale: number; rotation: number;
 /** 0 sailing … 1 whole-chart map. */
 mapBlend: number;
}

/** The archipelago's bounding box with a little sea round it: what the map fits. */
export const CHART_BOX = { x0: -1150, x1: 1420, y0: -960, y1: 620 };
/** How far ahead of the boat the camera looks, in seconds of travel. */
export const LEAD_SECONDS = 2.2;
/** Zoom out by this fraction at hull speed (3.25 m/s). Was 0.2; zooming out as she speeds up made
 * the sea crawl past slower, the opposite of the feel wanted (task 2926). */
export const SPEED_ZOOM = 0.06;
export const TACTICAL_ZOOM = 0.3;
const HULL_SPEED = 3.25;

/** CSS px per metre at zoom 1 and rest: about 88 m across the short side, within sane limits. */
export const baseScale = (width: number, height: number) => Math.max(3.6, Math.min(9, Math.min(width, height) / 88));

/** The map leaves room for the HUD in the corners and along the top. */
export function mapScale(width: number, height: number) {
 const short = height < 500;
 return Math.min((width - (short ? 260 : 120)) / (CHART_BOX.x1 - CHART_BOX.x0), (height - (short ? 70 : 150)) / (CHART_BOX.y1 - CHART_BOX.y0));
}

const ease = (dt: number, tau: number) => 1 - Math.exp(-Math.max(0, dt) / tau);
const wrapPi = (a: number) => { const t = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); return t - Math.PI; };

export function targetView(i: CameraInput): View {
 const s0 = baseScale(i.width, i.height) * i.zoom * (1 - SPEED_ZOOM * Math.min(1, Math.max(0, i.speed) / HULL_SPEED)) * (i.tactical ? TACTICAL_ZOOM : 1);
 // Lead: where she will be in a couple of seconds, but never more than a fifth of the short side.
 const room = 0.2 * Math.min(i.width, i.height) / s0;
 let lx = i.velocity.x * LEAD_SECONDS, ly = i.velocity.y * LEAD_SECONDS; const m = Math.hypot(lx, ly);
 if (m > room) { lx *= room / m; ly *= room / m; }
 if (i.map) return { width: i.width, height: i.height, centre: { x: (CHART_BOX.x0 + CHART_BOX.x1) / 2, y: (CHART_BOX.y0 + CHART_BOX.y1) / 2 }, scale: mapScale(i.width, i.height), rotation: 0, mapBlend: 1 };
 return { width: i.width, height: i.height, centre: { x: i.position.x + lx, y: i.position.y + ly }, scale: s0,
  rotation: i.mode === 'boat-up' ? -i.heading : 0, mapBlend: 0 };
}

export function createCamera() {
 let view: View | undefined;
 return {
  get view() { return view; },
  update(i: CameraInput): View {
   const t = targetView(i);
   if (!view || i.snap) return view = t;
   const opening = t.mapBlend !== view.mapBlend || i.tactical;
   const kc = ease(i.dt, opening ? 0.16 : 0.32), ks = ease(i.dt, opening ? 0.16 : 0.7), kr = ease(i.dt, 0.45), km = ease(i.dt, 0.14);
   const mapBlend = view.mapBlend + (t.mapBlend - view.mapBlend) * km;
   view = {
    width: t.width, height: t.height, mapBlend: Math.abs(mapBlend - t.mapBlend) < 1e-3 ? t.mapBlend : mapBlend,
    centre: { x: view.centre.x + (t.centre.x - view.centre.x) * kc, y: view.centre.y + (t.centre.y - view.centre.y) * kc },
    // Zoom eases in log space, so in and out feel the same.
    scale: Math.exp(Math.log(view.scale) + (Math.log(t.scale) - Math.log(view.scale)) * ks),
    rotation: view.rotation + wrapPi(t.rotation - view.rotation) * kr,
   };
   return view;
  },
  reset() { view = undefined; },
 };
}

/** World → screen (CSS px). */
export function toScreen(v: View, p: Vec2): Vec2 {
 const dx = (p.x - v.centre.x) * v.scale, dy = -(p.y - v.centre.y) * v.scale, c = Math.cos(v.rotation), s = Math.sin(v.rotation);
 return { x: v.width / 2 + dx * c - dy * s, y: v.height / 2 + dx * s + dy * c };
}
/** Screen (CSS px) → world. */
export function toWorld(v: View, p: Vec2): Vec2 {
 const x = p.x - v.width / 2, y = p.y - v.height / 2, c = Math.cos(v.rotation), s = Math.sin(v.rotation);
 const dx = x * c + y * s, dy = -x * s + y * c;
 return { x: v.centre.x + dx / v.scale, y: v.centre.y - dy / v.scale };
}
/** The canvas transform (before the DPR factor) that draws world metres, y north. */
export function worldMatrix(v: View): [number, number, number, number, number, number] {
 const c = Math.cos(v.rotation), s = Math.sin(v.rotation), k = v.scale;
 const a = k * c, b = k * s, cc = k * s, d = -k * c;
 return [a, b, cc, d, v.width / 2 - a * v.centre.x - cc * v.centre.y, v.height / 2 - b * v.centre.x - d * v.centre.y];
}
/** World-space bounding box of what the screen shows, plus a margin in metres. */
export function visibleBox(v: View, margin = 0) {
 const corners = [{ x: 0, y: 0 }, { x: v.width, y: 0 }, { x: 0, y: v.height }, { x: v.width, y: v.height }].map(p => toWorld(v, p));
 return { x0: Math.min(...corners.map(p => p.x)) - margin, x1: Math.max(...corners.map(p => p.x)) + margin,
  y0: Math.min(...corners.map(p => p.y)) - margin, y1: Math.max(...corners.map(p => p.y)) + margin };
}
