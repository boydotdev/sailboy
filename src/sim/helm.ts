// A helmsman and a trimmer for the assists, the lesson, the course bot, the par-time tool and the
// physics tests. Everything here reads the boat state and returns stick-free commands in the same
// units a player produces: helm −1…1 and sheet travel per step. Deterministic, no hidden state
// except in a Maneuver, which is a plain object the caller owns.
import { angleDifference, clamp, neutralFrame } from '../core';
import type { BoatState, ControlFrame, Environment } from '../core';
import { createModel, type BoatModel, type SailGeometry } from './model';
import { catalina25 } from '../core';
import { JIB, MAIN, sailCoefficients, type SailTable } from './tables';

const PI = Math.PI, DEG = PI / 180;
const defaultModel = createModel(catalina25());

/** Compass bearing the wind at the boat blows from. */
export function windFromAt(boat: BoatState, env: Environment): number {
  const w = env.wind(boat.position.x, boat.position.y, boat.time);
  return Math.atan2(-w.x, -w.y);
}

export interface HelmGains { kp: number; kd: number }
export const defaultGains: HelmGains = { kp: 1.6, kd: 1.2 };

/** Helm to steer toward a compass heading: proportional on heading error, damped on yaw rate.
 * Reverses itself in sternway, where the rudder works backwards. */
export function helmToHeading(boat: BoatState, heading: number, gains: HelmGains = defaultGains): number {
  const error = angleDifference(boat.heading, heading);
  // Rudder force goes with speed squared, so a helmsman puts on more helm when slow.
  const slow = Math.min(6, Math.max(1, (2.5 / Math.max(0.3, Math.abs(boat.surge))) ** 2));
  let helm = slow * (gains.kp * error - gains.kd * boat.yawRate);
  if (boat.surge < -0.15) helm = -helm;
  return clamp(helm, -1, 1);
}

/** Helm to hold a signed true wind angle (positive: wind over starboard). */
export function helmToTwa(boat: BoatState, env: Environment, twa: number, gains: HelmGains = defaultGains): number {
  return helmToHeading(boat, windFromAt(boat, env) - twa, gains);
}

// Best attack angle for drive at each apparent wind angle, per sail, from its own table: maximise
// C_L·sin β − C_D·cos β with a typical induced-drag factor. Upwind this lands near 15–20°; deep
// downwind the answer is "as far out as it goes", which the sheet stop then decides.
function optimumTable(t: SailTable): Float64Array {
  const out = new Float64Array(181), c = new Float64Array(2);
  for (let b = 0; b <= 180; b++) {
    const beta = b * DEG; let best = -Infinity, bestA = 0;
    for (let a = 0; a <= 120; a += 0.25) {
      sailCoefficients(t, a * DEG, c);
      const drive = c[0] * Math.sin(beta) - (c[1] + 0.05 * c[0] * c[0]) * Math.cos(beta);
      if (drive > best + 1e-12) { best = drive; bestA = a * DEG; }
    }
    out[b] = bestA;
  }
  return out;
}
const OPT_MAIN = optimumTable(MAIN), OPT_JIB = optimumTable(JIB);
export const optimumAttack = (sail: 'main' | 'jib', awa: number) => {
  const t = sail === 'main' ? OPT_MAIN : OPT_JIB, x = Math.min(180, Math.abs(awa) / DEG), i = Math.min(179, x | 0), f = x - i;
  return t[i] + (t[i + 1] - t[i]) * f;
};

/** Trim (0…1) that sets a sail at its best attack angle for the apparent wind it sees now. */
export function bestTrim(boat: BoatState, sail: 'main' | 'jib', model: BoatModel = defaultModel): number {
  const r = sail === 'main' ? boat.main : boat.jib, g: SailGeometry = sail === 'main' ? model.main : model.jib;
  const angle = sail === 'main' ? boat.boomAngle : boat.jibAngle;
  const flow = angle + r.attackAngle;                 // direction the air moves past the sail, from aft
  const want = Math.abs(flow) - optimumAttack(sail, r.apparentWindAngle);
  if (want <= g.inLimit) return 1;
  return clamp((g.outLimit - want) / (g.outLimit - g.inLimit));
}

/** Sheet travel this step to move toward a target trim at a hand's rate (sheet per second). */
export const sheetToward = (current: number, target: number, rate: number, dt: number) => clamp(target - current, -rate * dt, rate * dt);

/** Main trim that keeps heel under a limit: ease in proportion to the excess, never trim harder than
 * `target`. Returns the trim to aim for. */
export function trimForHeel(boat: BoatState, target: number, limit: number, gain = 4): number {
  const excess = Math.abs(boat.heel) - limit;
  if (excess > 0) return Math.min(target, boat.mainTrim - gain * excess);
  if (excess > -3 * DEG) return Math.min(target, boat.mainTrim);
  return target;
}

export interface CrewOrders {
  /** Steer: a compass heading, or a signed true wind angle, or leave the helm centred. */
  heading?: number; twa?: number;
  /** 'best' trims for the present apparent wind; a number holds that trim; omitted leaves the sheet. */
  main?: 'best' | number; jib?: 'best' | number;
  /** Ease the main to keep heel under this angle (rad). */
  heelLimit?: number;
  /** Hand speed on the sheets, sheet length per second. Default 0.6 (the keyboard's rate). */
  sheetRate?: number;
  gains?: HelmGains;
}

/** One step of a crew obeying standing orders. */
export function crewFrame(boat: BoatState, env: Environment, orders: CrewOrders, dt: number, model: BoatModel = defaultModel): ControlFrame {
  const f = neutralFrame(), rate = orders.sheetRate ?? 0.6;
  if (orders.heading !== undefined) f.helm = helmToHeading(boat, orders.heading, orders.gains);
  else if (orders.twa !== undefined) f.helm = helmToTwa(boat, env, orders.twa, orders.gains);
  if (orders.main !== undefined) {
    let t = orders.main === 'best' ? bestTrim(boat, 'main', model) : orders.main;
    if (orders.heelLimit !== undefined) t = trimForHeel(boat, t, orders.heelLimit);
    f.mainDelta = sheetToward(boat.mainTrim, t, rate, dt);
  }
  if (orders.jib !== undefined) f.jibDelta = sheetToward(boat.jibTrim, orders.jib === 'best' ? bestTrim(boat, 'jib', model) : orders.jib, rate, dt);
  return f;
}

export interface ManeuverOptions {
  /** Helm used through the turn, 0…1. Default two-thirds. */
  helm?: number;
  /** True wind angle to settle on afterwards (signed). Default: the mirror of the entry angle. */
  exitTwa?: number;
  /** Gybe only: haul the main to this trim before turning (a controlled gybe), ease after. */
  sheetIn?: number;
  sheetRate?: number;
}
export interface Maneuver {
  kind: 'tack' | 'gybe';
  phase: 'prepare' | 'turn' | 'settle' | 'done';
  exitTwa: number; helm: number; sheetIn?: number; sheetRate: number;
  /** Time spent in the turn and settle phases, s. */
  elapsed: number;
}

/** Start a tack (bow through the wind) or a gybe (stern through the wind) from the present angle. */
export function startManeuver(kind: 'tack' | 'gybe', boat: BoatState, env: Environment, options: ManeuverOptions = {}): Maneuver {
  const twa = angleDifference(boat.heading, windFromAt(boat, env));
  return { kind, phase: kind === 'gybe' && options.sheetIn !== undefined ? 'prepare' : 'turn',
    exitTwa: options.exitTwa ?? -twa, helm: options.helm ?? 2 / 3, sheetIn: options.sheetIn,
    sheetRate: options.sheetRate ?? 0.6, elapsed: 0 };
}

/** Advance a maneuver one step: mutates `m`'s phase and returns the controls. Jib and main are
 * trimmed for best while settling (main to the sheet-in trim first if one was asked for). */
export function maneuverFrame(m: Maneuver, boat: BoatState, env: Environment, dt: number, model: BoatModel = defaultModel): ControlFrame {
  const f = neutralFrame();
  const twa = angleDifference(boat.heading, windFromAt(boat, env));
  if (m.phase === 'prepare') {
    f.mainDelta = sheetToward(boat.mainTrim, m.sheetIn!, m.sheetRate, dt);
    f.helm = helmToHeading(boat, boat.heading);
    if (Math.abs(boat.mainTrim - m.sheetIn!) < 1e-6) m.phase = 'turn';
    return f;
  }
  m.elapsed += dt;
  if (m.phase === 'turn') {
    // Tack: turn toward the wind side; gybe: turn away from it. Exit sign is the new side.
    const toward = m.kind === 'tack' ? Math.sign(m.exitTwa) * -1 : Math.sign(m.exitTwa);
    f.helm = toward * m.helm;
    if (m.sheetIn !== undefined) f.mainDelta = sheetToward(boat.mainTrim, m.sheetIn, m.sheetRate, dt);
    // Tacking, the crew lets the old jib sheet fly as the bow reaches the wind and hauls the new one
    // in once it fills on the other side, hand over hand.
    const released = m.kind === 'tack' && Math.abs(twa) < 15 * DEG && Math.sign(twa) !== Math.sign(m.exitTwa);
    f.jibDelta = released ? -boat.jibTrim : sheetToward(boat.jibTrim, bestTrim(boat, 'jib', model), m.sheetRate, dt);
    // Done turning once on the new side and within a few degrees of the exit angle (the helmsman
    // then steadies, rather than overshooting).
    const crossed = Math.sign(twa) === Math.sign(m.exitTwa) && (m.kind === 'tack' ? Math.abs(twa) > 10 * DEG : Math.abs(twa) < 170 * DEG);
    const lead = m.kind === 'tack' ? Math.abs(twa) >= Math.abs(m.exitTwa) - 6 * DEG : Math.abs(twa) <= Math.abs(m.exitTwa) + 6 * DEG;
    if (crossed && lead) m.phase = 'settle';
    return f;
  }
  f.helm = helmToTwa(boat, env, m.exitTwa);
  // A controlled gybe keeps the main in until the boom has come across, then eases it.
  const across = Math.sign(boat.boomAngle) === -Math.sign(m.exitTwa) && Math.abs(boat.boomRate ?? 0) < 0.05;
  f.mainDelta = m.sheetIn !== undefined && !across ? sheetToward(boat.mainTrim, m.sheetIn, m.sheetRate, dt)
    : sheetToward(boat.mainTrim, bestTrim(boat, 'main', model), m.sheetRate, dt);
  f.jibDelta = sheetToward(boat.jibTrim, bestTrim(boat, 'jib', model), m.sheetRate, dt);
  if (m.phase === 'settle' && Math.abs(angleDifference(-twa, -m.exitTwa)) < 3 * DEG && Math.abs(boat.yawRate) < 2 * DEG) m.phase = 'done';
  return f;
}
