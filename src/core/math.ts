import type { Vec2 } from './types';
export const TAU = 2 * Math.PI;
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
/** Signed clockwise difference from a to b, in [-pi, pi). */
export const angleDifference = (a: number, b: number) => wrap(b - a + Math.PI) - Math.PI;
export const bearingToMath = (a: number) => wrap(Math.PI / 2 - a);
export const mathToBearing = bearingToMath;
export const forward = (heading: number): Vec2 => ({ x: Math.sin(heading), y: Math.cos(heading) });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, n: number): Vec2 => ({ x: a.x * n, y: a.y * n });
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
export const length = (a: Vec2) => Math.hypot(a.x, a.y);
export const KNOT = 0.514444;
export const knotsToMps = (n: number) => n * KNOT;
export const mpsToKnots = (n: number) => n / KNOT;
export const degToRad = (n: number) => n * Math.PI / 180;
export const radToDeg = (n: number) => n * 180 / Math.PI;
