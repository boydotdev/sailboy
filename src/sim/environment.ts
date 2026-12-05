// A plain test sea for the physics: uniform wind, deep water, nothing to hit. Scripted gusts ramp the
// wind speed (and optionally its direction) over time. Pure function of its arguments.
import type { Environment, Vec2 } from '../core';

export interface Gust {
  /** Seconds: ramp starts, ramp complete, ramp back starts, back to base. */
  start: number; full: number; fade?: number; end?: number;
  /** Wind speed at full strength, m/s; optional shift of the from-bearing at full strength, rad. */
  speed: number; shift?: number;
}
export interface UniformWind { from?: number; speed: number; gusts?: Gust[] }

/** Wind toward-vector at time t for a from-bearing and speed. */
export const windVector = (from: number, speed: number): Vec2 => ({ x: -Math.sin(from) * speed, y: -Math.cos(from) * speed });

export function uniformEnvironment({ from = 0, speed, gusts = [] }: UniformWind, seed = 0): Environment {
  const at = (t: number) => {
    let s = speed, f = from;
    for (const g of gusts) {
      const fade = g.fade ?? Infinity, end = g.end ?? Infinity;
      const w = t <= g.start ? 0 : t < g.full ? (t - g.start) / (g.full - g.start)
        : t <= fade ? 1 : t < end ? 1 - (t - fade) / (end - fade) : 0;
      s += (g.speed - speed) * w; f += (g.shift ?? 0) * w;
    }
    return windVector(f, s);
  };
  return {
    seed,
    wind: (_x, _y, t) => at(t),
    depth: () => 100,
    shoreDistance: () => 1e6,
    response: () => ({ force: { x: 0, y: 0 }, yawMoment: 0, grounded: false, collisionImpulse: 0 }),
  };
}
