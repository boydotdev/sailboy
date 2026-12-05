// The speed table from the live model: sail a steady course in a uniform wind, search the two sheets
// for the fastest trim, report speed, VMG, heel and leeway. Used by `npm run polar` and the tests.
import { catalina25, FIXED_DT, KNOT, neutralFrame } from '../core';
import type { BoatParams, BoatState } from '../core';
import { createBoat, createSim } from './boat';
import { uniformEnvironment } from './environment';
import { bestTrim, helmToHeading, trimForHeel } from './helm';

const DEG = Math.PI / 180;

export interface PolarPoint {
  tws: number; twa: number;          // knots, degrees
  speed: number; vmg: number;        // knots; vmg positive toward (upwind) or away from (downwind) the wind
  heel: number; leeway: number;      // degrees, magnitude
  rudder: number;                    // degrees of helm needed to hold the course (positive: to windward bow turn)
  mainTrim: number; jibTrim: number;
  /** Mean achieved track error in degrees; a failed course has zero potential speed. */
  courseError: number;
}
export interface Polar {
  tws: number[]; twa: number[];
  points: PolarPoint[];
  beat: PolarPoint[]; run: PolarPoint[];
}

interface Run { state: BoatState; speed: number; vmg: number; heel: number; leeway: number; rudder: number; courseError: number }

/** Sail a steady course with the sheets fixed (or trimmed for best, easing the main past 28° of heel,
 * if a trim is undefined) and return the mean of the last `average` seconds. Wind blows from north.
 * The angle is the TRACK through the water to the true wind, as in a VPP: the helmsman steers
 * `leeway` higher so the boat's motion, not its bow, is at `twa`. */
export function sailSteady(params: BoatParams, tws: number, twa: number, start: BoatState | undefined,
  mainTrim: number | undefined, jibTrim: number | undefined, settle = 90, average = 20): Run {
  const sim = createSim(params), env = uniformEnvironment({ from: 0, speed: tws });
  const heading = ((-twa % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // From scratch, start moving at about two-thirds of hull speed with the sails half in: a standing
  // start with the sheets hard in slides the keel into a stall and rounds her up.
  let b = start ? { ...start, position: { x: 0, y: 0 }, time: 0, heading }
    : createBoat({ heading, speed: 0.65 * params.hullSpeed, windFrom: 0, mainTrim: 0.5, jibTrim: 0.5, params });
  if (mainTrim !== undefined) b = { ...b, mainTrim };
  if (jibTrim !== undefined) b = { ...b, jibTrim };
  const n = Math.round((settle + average) / FIXED_DT), from = Math.round(settle / FIXED_DT);
  let speed = 0, vmg = 0, heel = 0, leeway = 0, rudder = 0, integral = 0, east = 0;
  const f = neutralFrame();
  for (let i = 0; i < n; i++) {
    // A PD helmsman needs a heading error to counter weather helm. Without this local
    // integral the labelled polar angle can be several degrees away from the actual track.
    const error = Math.atan2(Math.sin(heading - b.leeway - b.heading), Math.cos(heading - b.leeway - b.heading));
    integral = Math.max(-0.6, Math.min(0.6, integral + 0.2 * error * FIXED_DT));
    f.helm = Math.max(-1, Math.min(1, helmToHeading(b, heading - b.leeway) + integral));
    f.mainDelta = mainTrim === undefined ? trimForHeel(b, bestTrim(b, 'main'), 28 * DEG) - b.mainTrim : 0;
    f.jibDelta = jibTrim === undefined ? bestTrim(b, 'jib') - b.jibTrim : 0;
    b = sim.step(b, f, env, FIXED_DT);
    if (i >= from) {
      speed += b.speed; vmg += b.velocity.y; east += b.velocity.x; heel += Math.abs(b.heel); leeway += Math.abs(b.leeway);
      rudder += b.rudderAngle * Math.sign(twa || 1);
    }
  }
  const k = 1 / (n - from);
  const track = Math.atan2(east, vmg);
  const courseError = Math.abs(Math.atan2(Math.sin(track + twa), Math.cos(track + twa))) / DEG;
  // Never advertise fast sternway or a broach as a successful polar point.
  return { state: b, speed: courseError <= 2 ? speed * k : 0, courseError, vmg: vmg * k, heel: heel * k, leeway: leeway * k, rudder: rudder * k };
}

/** Best steady speed at one true wind speed (m/s) and angle (rad), searching both sheets. */
export function polarPoint(tws: number, twa: number, params: BoatParams = catalina25(), start?: BoatState): PolarPoint & { state: BoatState } {
  const one = trimSearch(params, tws, twa, start);
  // Near a dead run try the jib goose-winged on the windward side too, and keep the faster.
  if (Math.abs(twa) < 165 * DEG) return one;
  const s = one.state, wing = { ...s, jibAngle: -Math.sign(s.boomAngle) * Math.abs(s.jibAngle), jibRate: 0 };
  const other = trimSearch(params, tws, twa, wing);
  return other.speed > one.speed && other.state.jibAngle * other.state.boomAngle < 0 ? other : one;
}

function trimSearch(params: BoatParams, tws: number, twa: number, start?: BoatState): PolarPoint & { state: BoatState } {
  // First let a trimmer chase the best angle for 30 s, then hill-climb each sheet on fixed trims.
  let base = sailSteady(params, tws, twa, start, undefined, undefined, 30, 5);
  // Pinching in a breeze the trimmer can round her up into irons before she settles; a start on
  // the jib alone (main let fly) is the seamanlike fallback. Keep whichever is moving faster.
  const jibOnly = sailSteady(params, tws, twa, start, 0, undefined, 30, 5);
  if (jibOnly.speed > base.speed) base = jibOnly;
  let main = base.state.mainTrim, jib = base.state.jibTrim;
  // Every trial starts from the trimmer's healthy steady state: a trial that broaches must not
  // become the starting point of the next.
  const from = base.state;
  let best = sailSteady(params, tws, twa, from, main, jib);
  // Compare only settled fixed-sheet runs, never a faster transient with changing trim.
  // A luffing sail is a plateau (any trim looser than the luff gives the same speed), so scan each
  // sheet over its whole travel before climbing.
  for (const which of ['main', 'jib'] as const) {
    for (let i = 0; i <= 10; i++) {
      const m = which === 'main' ? i / 10 : main, j = which === 'jib' ? i / 10 : jib;
      const r = sailSteady(params, tws, twa, from, m, j);
      if (r.speed > best.speed + 1e-4) { best = r; main = m; jib = j; }
    }
  }
  for (const step of [0.08, 0.04, 0.02]) {
    for (const which of ['main', 'jib', 'main'] as const) {
      for (;;) {
        let improved = false;
        for (const dir of [1, -1]) {
          const m = which === 'main' ? Math.min(1, Math.max(0, main + dir * step)) : main;
          const j = which === 'jib' ? Math.min(1, Math.max(0, jib + dir * step)) : jib;
          if (m === main && j === jib) continue;
          const r = sailSteady(params, tws, twa, from, m, j);
          if (r.speed > best.speed + 1e-4) { best = r; main = m; jib = j; improved = true; break; }
        }
        if (!improved) break;
      }
    }
  }
  base = best;

  return { tws: Math.round(tws / KNOT * 100) / 100, twa: Math.round(Math.abs(twa) / DEG * 10) / 10, speed: base.speed / KNOT, vmg: base.vmg * (Math.cos(twa) >= 0 ? 1 : -1) / KNOT,
    heel: base.heel / DEG, leeway: base.leeway / DEG, rudder: base.rudder / DEG, mainTrim: main, jibTrim: jib, courseError: base.courseError, state: base.state };
}

/** Scan including endpoints, then refine the best bracket: wing-and-wing makes VMG non-unimodal. */
function bestVmg(params: BoatParams, tws: number, lo: number, hi: number): PolarPoint {
  const g = (Math.sqrt(5) - 1) / 2;
  const cache = new Map<number, PolarPoint>();
  const at = (a: number) => { const key = Math.round(a / DEG * 10) / 10; let p = cache.get(key); if (!p) { p = polarPoint(tws, key * DEG, params); cache.set(key, p); } return p; };
  const score = (p: PolarPoint) => p.speed > 0 ? p.vmg : -Infinity;
  let best = at(lo);
  for (let angle = lo + 5 * DEG; angle < hi; angle += 5 * DEG) {
    const p = at(angle); if (score(p) > score(best)) best = p;
  }
  const end = at(hi); if (score(end) > score(best)) best = end;
  let a = Math.max(lo, (best.twa - 5) * DEG), b = Math.min(hi, (best.twa + 5) * DEG);
  while (b - a > 1 * DEG) {
    const c = b - g * (b - a), d = a + g * (b - a);
    if (score(at(c)) >= score(at(d))) b = d; else a = c;
  }
  const refined = at((a + b) / 2);
  return score(refined) > score(best) ? refined : best;
}

export function computePolar(options: { tws?: number[]; twa?: number[]; params?: BoatParams; vmg?: boolean } = {}): Polar {
  const tws = options.tws ?? [6, 10, 16], twa = options.twa ?? [45, 60, 90, 120, 150, 180];
  const params = options.params ?? catalina25();
  const points: PolarPoint[] = [], beat: PolarPoint[] = [], run: PolarPoint[] = [];
  for (const w of tws) {
    for (const a of twa) { const { state: _s, ...p } = polarPoint(w * KNOT, a * DEG, params); points.push(p); }
    if (options.vmg !== false) {
      beat.push(bestVmg(params, w * KNOT, 30 * DEG, 60 * DEG));
      run.push(bestVmg(params, w * KNOT, 130 * DEG, 180 * DEG));
    }
  }
  return { tws, twa, points, beat: beat.map(strip), run: run.map(strip) };
}
const strip = (p: PolarPoint & { state?: BoatState }): PolarPoint => { const { state: _s, ...rest } = p; return rest; };

/** Polar speed (knots) at any wind speed and angle, bilinear in the table (clamped at its edges).
 * The race node uses it for "percent of potential". Angles fold to 0–180°. */
export function polarSpeed(polar: Pick<Polar, 'tws' | 'twa' | 'points'>, tws: number, twa: number): number {
  const a = Math.min(180, Math.abs(((twa % 360) + 540) % 360 - 180));
  const at = (i: number, j: number) => polar.points[i * polar.twa.length + j].speed;
  const bracket = (xs: number[], x: number): [number, number, number] => {
    if (x <= xs[0]) return [0, 0, 0];
    for (let i = 0; i < xs.length - 1; i++) if (x <= xs[i + 1]) return [i, i + 1, (x - xs[i]) / (xs[i + 1] - xs[i])];
    return [xs.length - 1, xs.length - 1, 0];
  };
  const [i0, i1, fi] = bracket(polar.tws, tws), [j0, j1, fj] = bracket(polar.twa, a);
  const lo = at(i0, j0) + (at(i0, j1) - at(i0, j0)) * fj, hi = at(i1, j0) + (at(i1, j1) - at(i1, j0)) * fj;
  // Below the lightest wind in the table, speed scales with wind.
  const scale = tws < polar.tws[0] ? Math.max(0, tws) / polar.tws[0] : 1;
  return (lo + (hi - lo) * fi) * scale;
}
