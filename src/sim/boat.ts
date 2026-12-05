// The Catalina 25 force model: three planar degrees of freedom plus roll, two sails that the wind
// sets against their sheets, keel and rudder as foils, wave-making hull. PHYSICS.md is the brief;
// README.md lists sources and every estimate.
import { catalina25, clamp } from '../core';
import type { BoatParams, BoatState, ControlFrame, Environment, SailReadout, Sim } from '../core';
import { createModel, G, NU_WATER, RHO_AIR, RHO_WATER, type BoatModel, type FoilGeometry, type SailGeometry } from './model';
import { foilCoefficients, gzOverGm, JIB, kheff, MAIN, residuaryPerWeight, sailCoefficients, type SailTable } from './tables';


const PI = Math.PI, TWO_PI = 2 * Math.PI;
const wrapPi = (a: number) => Math.abs(a) <= PI ? a : ((a % TWO_PI) + 3 * PI) % TWO_PI - PI;

/** Sheet limit (rad, unsigned) for a trim of 0 (all out) … 1 (block-to-block). */
export const sheetLimit = (sail: SailGeometry, trim: number) => sail.outLimit - (sail.outLimit - sail.inLimit) * clamp(trim);
/** Trim that puts the sheet limit at the given sail angle. */
export const trimForAngle = (sail: SailGeometry, angle: number) => clamp((sail.outLimit - Math.abs(angle)) / (sail.outLimit - sail.inLimit));

export interface BoatOptions {
  position?: { x: number; y: number }; heading?: number; speed?: number;
  mainTrim?: number; jibTrim?: number;
  /** Compass bearing the wind blows from; only used to start the sails on the leeward side. */
  windFrom?: number;
  params?: BoatParams;
}

const sail = (): SailReadout => ({ apparentWind: { x: 0, y: 0 }, apparentWindAngle: 0, attackAngle: 0, luffing: true, stalled: false, load: 0 });

/** A boat at rest or under way, sails on the leeward side at their sheet limits. Defaults: heading
 * east at 2 m/s with half sheet out, for the foundation's ten-knot northerly. */
export function createBoat(options: BoatOptions = {}): BoatState {
  const model = createModel(options.params ?? catalina25());
  const heading = options.heading ?? PI / 2, speed = options.speed ?? 2;
  const mainTrim = options.mainTrim ?? 0.5, jibTrim = options.jibTrim ?? 0.5;
  const twa = wrapPi((options.windFrom ?? 0) - heading);
  const side = twa >= 0 ? -1 : 1; // wind over starboard puts the sails to port
  const position = options.position ?? { x: 0, y: 0 };
  return {
    time: 0, position: { x: position.x, y: position.y }, heading, surge: speed, sway: 0,
    yawRate: 0, heel: 0, heelRate: 0, rudderAngle: 0, mainTrim, jibTrim,
    boomAngle: side * sheetLimit(model.main, mainTrim), jibAngle: side * sheetLimit(model.jib, jibTrim),
    boomRate: 0, jibRate: 0,
    velocity: { x: Math.sin(heading) * speed, y: Math.cos(heading) * speed }, speed, trueWindAngle: twa,
    leeway: 0, main: sail(), jib: sail(), rudderStalled: false, rudderLoad: 0,
    grounded: false, collisionImpulse: 0, gybeImpulse: 0,
  };
}

// Scratch space: the step allocates nothing but its result.
const coef = new Float64Array(2);

interface SailResult { x: number; y: number; k: number; n: number; torque: number; qa: number; readout: SailReadout }

export function createSim(params: BoatParams = catalina25()): Sim & { model: BoatModel } {
  const m = createModel(params);
  const mx = m.mass + m.massX, my = m.mass + m.massY, myc = m.mass + m.massYHull;

  function sailForces(g: SailGeometry, table: SailTable, delta: number, omega: number, trueX: number, trueY: number,
    u: number, v: number, yr: number, p: number, cphi: number, sphi: number, blanket: (awa: number, delta: number) => number,
    induced: number, sinH: number, cosH: number): SailResult {
    // Centre of effort in the deck plane, and its velocity from surge, sway, yaw, roll and the sail's own swing.
    const sd = Math.sin(delta), cd = Math.cos(delta);
    const cx = g.pivotX - g.arm * cd, cy = g.arm * sd;
    const ax = trueX - (u - yr * cy + g.arm * sd * omega);
    const ayRaw = trueY - (v + yr * cx + p * g.height + g.arm * cd * omega);
    const awa = Math.atan2(-ayRaw, -ax);
    // Heel tilts the rig: the sail sees only the part of the cross-wind square to its mast.
    const ay = ayRaw * cphi;
    const theta = Math.atan2(ay, -ax);
    const alpha = wrapPi(theta - delta);
    const q = 0.5 * RHO_AIR * (ax * ax + ay * ay) * blanket(awa, delta);
    sailCoefficients(table, alpha, coef);
    const cl = coef[0], cdrag = coef[1] + cl * cl * induced;
    const lift = cl * q * g.area, drag = cdrag * q * g.area;
    const st = Math.sin(theta), ct = Math.cos(theta);
    const fx = -drag * ct + lift * st, fy = drag * st + lift * ct; // fy is square to the mast
    const y = fy * cphi;
    const lateral = cy * cphi + g.height * sphi;                     // CE moves outboard with the boom and with heel
    const torque = g.arm * (fx * sd + fy * cd);
    const load = Math.hypot(fx, fy);
    // World-frame apparent wind (toward), unheeled, for the painter.
    const wx = ax * sinH + ayRaw * cosH, wy = ax * cosH - ayRaw * sinH;
    return { x: fx, y, k: fy * g.height, n: cx * y - lateral * fx, torque, qa: q * g.area * g.arm,
      readout: { apparentWind: { x: wx, y: wy }, apparentWindAngle: awa, attackAngle: alpha,
        luffing: Math.abs(alpha) < g.luff, stalled: Math.abs(alpha) > g.stall && Math.abs(alpha) < PI - g.stall, load } };
  }

  function foilForces(f: FoilGeometry, chord: number, u: number, v: number, yr: number, p: number, cphi: number, sphi: number, liftFactor: number) {
    const vl = (v * (1 - f.downwash) + yr * f.x - p * f.depth) * cphi;
    const theta = Math.atan2(-vl, u);
    const alpha = wrapPi(theta - chord);
    const q = 0.5 * RHO_WATER * (u * u + vl * vl);
    foilCoefficients(f, alpha, coef);
    const lift = coef[0] * liftFactor * q * f.area, drag = coef[1] * q * f.area;
    const st = Math.sin(theta), ct = Math.cos(theta);
    const fx = -drag * ct + lift * st, fy = drag * st + lift * ct;
    const y = fy * cphi, lateral = -f.depth * sphi;
    return { x: fx, y, k: -fy * f.depth, n: f.x * y - lateral * fx, alpha, load: Math.hypot(fx, fy) };
  }

  return { model: m, step(b: BoatState, frame: ControlFrame, env: Environment, dt: number): BoatState {
    // --- Controls: sheets are lengths, the rudder follows the helm at the arm's rate.
    const mainTrim = clamp(b.mainTrim + (frame.mainDelta || 0));
    const jibTrim = clamp(b.jibTrim + (frame.jibDelta || 0));
    const target = clamp(frame.helm || 0, -1, 1) * m.rudderMax;
    const rate = frame.rudderRate ?? m.rudderRate; // the Feel panel's rudder rate, applied here, never in input
    const rudder = b.rudderAngle + clamp(target - b.rudderAngle, -rate * dt, rate * dt);
    const mainLimit = sheetLimit(m.main, mainTrim), jibLimit = sheetLimit(m.jib, jibTrim);
    // Hauling in moves the sail at once; easing waits for the wind.
    let boom = b.boomAngle, boomRate = b.boomRate ?? 0, jib = b.jibAngle, jibRate = b.jibRate ?? 0;
    // A sheet hauled against a sail still swinging out takes its momentum (counted with the stop below).
    let haulImpulse = 0;
    if (Math.abs(boom) > mainLimit) { boom = Math.sign(boom) * mainLimit; if (boomRate * boom > 0) { haulImpulse = m.main.inertia * boomRate; boomRate = 0; } }
    if (Math.abs(jib) > jibLimit) { jib = Math.sign(jib) * jibLimit; if (jibRate * jib > 0) jibRate = 0; }

    const heading = b.heading, sinH = Math.sin(heading), cosH = Math.cos(heading);
    const u = b.surge, v = b.sway, yr = b.yawRate, phi = wrapPi(b.heel), p = b.heelRate;
    const cphi = Math.cos(phi), sphi = Math.sin(phi);
    const wind = env.wind(b.position.x, b.position.y, b.time);
    const trueX = wind.x * sinH + wind.y * cosH;   // body frame: x forward
    const trueY = wind.x * cosH - wind.y * sinH;   //             y starboard

    // --- Induced drag of the rig (ORC eq. 5.34, 5.43–5.46) from the apparent wind at the boat.
    const awaBoat = Math.atan2(-(trueY - v), -(trueX - u));
    const heff = m.spanCorrection * kheff(awaBoat) * m.rigHeight;
    const induced = m.kpp + (m.main.area + m.jib.area) / (PI * heff * heff);

    const main = sailForces(m.main, MAIN, boom, boomRate, trueX, trueY, u, v, yr, p, cphi, sphi, () => 1, induced, sinH, cosH);
    // Deep downwind the main blankets a jib on its own side (wing-and-wing escapes).
    const jibBlanket = (awa: number, d: number) => {
      const a = Math.abs(awa);
      if (a <= 135 * PI / 180 || d * boom < 0) return 1;
      return 1 - 0.7 * Math.min(1, (a - 135 * PI / 180) / (40 * PI / 180));
    };
    const jibF = sailForces(m.jib, JIB, jib, jibRate, trueX, trueY, u, v, yr, p, cphi, sphi, jibBlanket, induced, sinH, cosH);

    // --- Keel and rudder.
    const keel = foilForces(m.keel, 0, u, v, yr, p, cphi, sphi, 1);
    const aphi = Math.abs(phi);
    const vent = aphi <= m.ventStart ? 1 : aphi >= m.ventEnd ? m.ventFloor : 1 - (1 - m.ventFloor) * (aphi - m.ventStart) / (m.ventEnd - m.ventStart);
    const rud = foilForces(m.rudder, rudder, u, v, yr, p, cphi, sphi, vent);

    // --- Hull: friction (ITTC-57) plus wave-making, more when heeled; worse going backwards.
    const speed = Math.abs(u);
    const re = Math.max(1e5, speed * 0.7 * params.waterlineLength / NU_WATER);
    const cf = 0.075 / ((Math.log10(re) - 2) ** 2);
    const fn = speed / Math.sqrt(G * params.waterlineLength);
    const resist = (0.5 * RHO_WATER * m.wetted * cf * m.formFactor * u * u + m.weight * residuaryPerWeight(fn) * (1 + 0.5 * sphi * sphi)) * (u < 0 ? 1.3 : 1);
    let X = -Math.sign(u) * resist, Y = 0, N = 0, K = 0;
    for (const s of m.strips) {
      const vs = (v + yr * s.x) * cphi;
      const fy = -0.5 * RHO_WATER * m.crossflowCd * s.area * vs * Math.abs(vs);
      Y += fy * cphi; N += s.x * fy * cphi; K -= fy * s.depth;
    }

    // --- Windage on hull and bare rig.
    const wax = trueX - u, way = trueY - (v + yr * m.windX + p * m.windH);
    const wq = 0.5 * RHO_AIR * Math.hypot(wax, way);
    const wfx = wq * 0.8 * m.windageAreaX * wax, wfy = wq * 1.0 * m.windageAreaY * way * cphi;
    X += wfx; Y += wfy; N += m.windX * wfy; K += wfy * m.windH;

    X += main.x + jibF.x + keel.x + rud.x;
    Y += main.y + jibF.y + keel.y + rud.y;
    N += main.n + jibF.n + keel.n + rud.n;
    K += main.k + jibF.k + keel.k + rud.k;

    // --- Righting moment and roll damping.
    K -= m.weight * m.gm * gzOverGm(phi) + m.rollDamping * p;

    // --- The world: grounding, collisions.
    const response = env.response(b, params, dt);
    X += response.force.x * sinH + response.force.y * cosH;
    Y += response.force.x * cosH - response.force.y * sinH;
    N += response.yawMoment;

    // --- Integrate (semi-implicit Euler, body frame with added-mass coupling).
    // Kirchhoff coupling uses the rigid body plus the canoe body's added mass; with the Munk moment
    // that keeps the ideal-flow part energy-conserving. The keel's added mass only resists sway.
    N -= (m.massYHull - m.massX) * u * v;
    const nu = u + dt * (X + myc * v * yr) / mx;
    let nv = v + dt * (Y - mx * u * yr) / my;
    let nr = yr + dt * N / m.inertiaZ;
    let np = p + dt * K / m.inertiaX;

    // --- Sails swing to the wind and stop on their sheets.
    let gybeImpulse = 0;
    const swingSail = (g: SailGeometry, angle: number, rate: number, torque: number, qa: number, awa: number, limit: number) => {
      // By the lee (wind from the sail's own side, past the stern) a soft sail cannot hold the wind on
      // its leech: past the limit the leech folds, the wind gets behind the cloth and takes it across,
      // pushing as a flat plate would on the cross-stern part of the wind.
      const lee = angle * awa > 0 && Math.abs(awa) > PI / 2 ? PI - Math.abs(awa) : 0;
      if (lee > m.byTheLee) {
        const fold = Math.min(1, (lee - m.byTheLee) / (5 * PI / 180));
        const across = Math.max(Math.abs(torque), 1.34 * Math.sin(lee) * qa);
        torque = (1 - fold) * torque - fold * Math.sign(angle) * across;
      }
      let r = rate + dt * (torque - g.damping * rate) / g.inertia;
      let a = angle + dt * r;
      let impulse = 0;
      if (Math.abs(a) > limit) {
        a = Math.sign(a) * limit;
        if (r * a > 0) { impulse = g.inertia * r; r = 0; }
      }
      return { a, r, impulse };
    };
    const ms = swingSail(m.main, boom, boomRate, main.torque, main.qa, main.readout.apparentWindAngle, mainLimit);
    const js = swingSail(m.jib, jib, jibRate, jibF.torque, jibF.qa, jibF.readout.apparentWindAngle, jibLimit);
    // A sail stopped by its sheet hands its momentum to the hull: a kick in yaw and in roll.
    for (const [g, s, angle] of [[m.main, ms, ms.a], [m.jib, js, js.a]] as const) {
      if (s.impulse === 0) continue;
      const omega = s.impulse / g.inertia;
      nr -= s.impulse / m.inertiaZ;
      const lateral = g.swingMass * g.arm * Math.cos(angle) * omega;
      nv += lateral / my;
      np += lateral * g.swingHeight / m.inertiaX;
    }
    gybeImpulse = Math.abs(ms.impulse) + Math.abs(haulImpulse);

    const heel = wrapPi(phi + dt * np);
    const newHeading = ((heading + dt * nr) % TWO_PI + TWO_PI) % TWO_PI;
    const sn = Math.sin(newHeading), cn = Math.cos(newHeading);
    const vx = nu * sn + nv * cn, vy = nu * cn - nv * sn;
    const windFrom = Math.atan2(-wind.x, -wind.y);

    return {
      time: b.time + dt,
      position: { x: b.position.x + vx * dt, y: b.position.y + vy * dt },
      heading: newHeading, surge: nu, sway: nv, yawRate: nr, heel, heelRate: np,
      rudderAngle: rudder, mainTrim, jibTrim,
      boomAngle: ms.a, jibAngle: js.a, boomRate: ms.r, jibRate: js.r,
      velocity: { x: vx, y: vy }, speed: Math.hypot(nu, nv),
      trueWindAngle: wrapPi(windFrom - newHeading),
      leeway: Math.atan2(nv, Math.abs(nu) + 1e-9),
      main: main.readout, jib: jibF.readout,
      rudderStalled: Math.abs(rud.alpha) > m.rudder.stall && Math.abs(rud.alpha) < PI - m.rudder.stall && Math.abs(u) > 0.3,
      rudderLoad: rud.load,
      grounded: response.grounded, collisionImpulse: response.collisionImpulse, gybeImpulse,
    };
  } };
}
