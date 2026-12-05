// A scripted thumb pair for tests and checks: it decides what a sailor wants (a heading, a wind
// angle, a trim) and moves the *sticks* to get it, so everything downstream (dead zone, rudder
// curve, sweep recogniser, the loop) is the real path. It never writes a ControlFrame. Output is
// Gamepad API axes, y down-positive. Deterministic: plain state, no clocks.
import { angleDifference, clamp } from '../core/index';
import { EASY_DEAD_ZONE } from '../input/index';
import type { BoatState, Environment, Settings } from '../core/index';
import { bestTrim, helmToHeading, trimForHeel, windFromAt } from '../sim/index';
import type { BoatModel } from '../sim/index';

export interface PilotOrders {
 /** Compass heading, a waypoint to steer for, or a signed heading TWA (positive: wind over starboard). */
 heading?: number; toward?: { x: number; y: number }; twa?: number;
 /** Fixed helm −1…1 (a committed tack or gybe); overrides steering orders. */
 helm?: number;
 /** Trim targets; 'best' asks the trimmer; omitted leaves the sheet cleated. */
 main?: 'best' | number; jib?: 'best' | number;
 /** Ease the main to keep heel under this (rad). */
 heelLimit?: number;
}
export interface Thumbs { axes: [number, number, number, number]; sweeps: { main: number; jib: number } }

/** Rim arc the thumb uses, in sweep position s (0 right … 1 left), and per-frame thumb speed. */
const ARC_START = 0.08, ARC_END = 0.92, THUMB_PER_FRAME = 0.1;
/** A sailor trims when the sheet is clearly off, and looks again after a moment, not every frame. */
const TOLERANCE = 0.05, URGENT = 0.15, PAUSE_FRAMES = 20;
/** A helmsman does not jam the tiller past the blade's stall (20°) to steer; 0.6 helm is ~16° through the curve. */
const HELM_LIMIT = 0.6;

export function createPilot(settings: Pick<Settings, 'sweepGain' | 'rudderExponent' | 'steering'> & Partial<Pick<Settings, 'sheets' | 'reverseSweep'>>, model?: BoatModel) {
 let phase: 'rest' | 'sweep' | 'release' = 'rest', sheet: 'main' | 'jib' = 'main', dir = 1, s = 0, idle = PAUSE_FRAMES;
 const sweeps = { main: 0, jib: 0 };
 /** Inverse of CONTROLS.md's rudder curve: the stick x that commands this helm. */
 const stickFor = (helm: number) => {
  if (Math.abs(helm) < 1e-6) return 0;
  const x = Math.sign(helm) * (0.06 + 0.94 * Math.min(1, Math.abs(helm)) ** (1 / settings.rudderExponent));
  return settings.steering === 'tiller' ? -x : x;
 };
 const rim = (half: 'main' | 'jib', pos: number): [number, number] => {
  const a = (half === 'main' ? -1 : 1) * pos * Math.PI; // CONTROLS.md: bottom s = −a/π, top s = a/π
  return [Math.cos(a), -Math.sin(a)]; // API y is down-positive
 };
 function target(boat: BoatState, which: 'main' | 'jib', orders: PilotOrders) {
  const o = orders[which]; if (o === undefined) return undefined;
  let t = o === 'best' ? bestTrim(boat, which, model) : o;
  if (which === 'main' && orders.heelLimit !== undefined) t = trimForHeel(boat, t, orders.heelLimit);
  return clamp(t);
 }
 return {
  sweeps,
  /** Sticks for this animation frame. */
  frame(boat: BoatState, env: Environment, orders: PilotOrders): Thumbs {
   let helm = 0;
   if (orders.helm !== undefined) helm = orders.helm;
   else {
    let heading = orders.heading;
    if (orders.toward) heading = Math.atan2(orders.toward.x - boat.position.x, orders.toward.y - boat.position.y);
    if (orders.twa !== undefined) heading = windFromAt(boat, env) - orders.twa;
    if (heading !== undefined) helm = clamp(helmToHeading(boat, heading), -HELM_LIMIT, HELM_LIMIT);
   }
   let right: [number, number] = [0, 0];
   if (settings.sheets === 'easy') {
    // Easy sheets: hold the stick where the main should be (the crew trims the jib); the inverse of
    // input/sweep.ts easySheet. A cleated order holds the present trim.
    const t = target(boat, 'main', orders); // the crew has the jib in easy sheets
    if (t === undefined) return { axes: [stickFor(helm), 0, 0, 0], sweeps }; // thumb off: the sheets stay
    const s = 2 * t - 1;
    const y = Math.abs(s) < 1e-6 ? EASY_DEAD_ZONE + 1e-6 : Math.sign(s) * (EASY_DEAD_ZONE + (1 - EASY_DEAD_ZONE) * Math.min(1, Math.abs(s)));
    if (Math.abs(t - boat.mainTrim) > 0.004) sweeps.main++;
    return { axes: [stickFor(helm), 0, 0, settings.reverseSweep ? -y : y], sweeps }; // API y down-positive: down hauls in
   }
   if (phase === 'release') { phase = 'rest'; idle = 0; }
   else {
    if (phase === 'rest') {
     idle++;
     for (const which of ['main', 'jib'] as const) {
      const t = target(boat, which, orders), trim = which === 'main' ? boat.mainTrim : boat.jibTrim;
      if (t !== undefined && Math.abs(t - trim) > (idle < PAUSE_FRAMES ? URGENT : TOLERANCE)) { sheet = which; dir = t > trim ? 1 : -1; s = dir > 0 ? ARC_START : ARC_END; phase = 'sweep'; sweeps[which]++; break; }
     }
     if (phase === 'sweep') right = rim(sheet, s); // centre to rim: grab, no travel
    } else {
     const t = target(boat, sheet, orders), trim = sheet === 'main' ? boat.mainTrim : boat.jibTrim;
     const need = t === undefined ? 0 : (t - trim) * dir / settings.sweepGain;
     const move = Math.min(THUMB_PER_FRAME, Math.max(0, need), dir > 0 ? ARC_END - s : s - ARC_START);
     s += dir * move;
     right = rim(sheet, s);
     if (move < THUMB_PER_FRAME || (dir > 0 ? s >= ARC_END : s <= ARC_START)) phase = 'release';
    }
   }
   return { axes: [stickFor(helm), 0, right[0], right[1]], sweeps };
  },
 };
}

/** Signed heading-based TWA for a heading. */
export const twaFor = (boat: BoatState, env: Environment, heading: number) => angleDifference(heading, windFromAt(boat, env));
