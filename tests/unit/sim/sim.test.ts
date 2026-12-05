// Pins the Catalina 25 model to PHYSICS.md: the speed table, the no-go zone, leeway, heel, tacking,
// irons, the gust, trim, the rudder, carrying way, acceleration, gybes, symmetry, determinism and
// stability. Uniform wind from the sim's own test environment; nothing from the world module.
// Timeouts are hang guards only: the polar searches take ~60 s alone and longer when other nodes
// load the Mini, so a tight wall-clock limit made a deterministic test pass and fail (task 2926).
import { beforeAll, describe, expect, it } from 'vitest';
import { angleDifference, FIXED_DT, InputLog, KNOT, neutralFrame, stateHash } from '../../../src/core';
import type { BoatState, ControlFrame, Environment } from '../../../src/core';
import {
  computePolar, createBoat, createSim, crewFrame, helmToHeading, maneuverFrame, polarPoint, sailSteady,
  sheetToward, startManeuver, uniformEnvironment, type Gust, type Polar,
} from '../../../src/sim';
import { catalina25 } from '../../../src/core';

const DEG = Math.PI / 180, dt = FIXED_DT;
const sim = createSim();
const env = (knots: number, gusts?: Gust[]) => uniformEnvironment({ from: 0, speed: knots * KNOT, gusts });
const kn = (v: number) => v / KNOT;

/** Sail at a heading-based TWA with the crew trimming for best, for `seconds`. */
function settle(knots: number, twa: number, seconds = 60, e: Environment = env(knots)): BoatState {
  let b = createBoat({ heading: -twa, speed: 2, windFrom: 0 });
  for (let i = 0; i < seconds * 120; i++) b = sim.step(b, crewFrame(b, e, { twa, main: 'best', jib: 'best', sheetRate: 5 }, dt), e, dt);
  return { ...b, time: 0 };
}
const run = (b: BoatState, e: Environment, seconds: number, control: (b: BoatState) => ControlFrame, each?: (b: BoatState) => void) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) { b = sim.step(b, control(b), e, dt); each?.(b); }
  return b;
};

// PHYSICS.md speed table (knots), TWA 45 60 90 120 150 180, TWS 6 10 16.
const TABLE: Record<number, number[]> = { 6: [3.5, 4.1, 4.4, 4.0, 2.8, 2.6], 10: [4.7, 5.3, 5.8, 5.7, 4.3, 4.2], 16: [5.4, 5.9, 6.4, 6.6, 5.8, 5.8] };

describe('polar', { timeout: 600_000 }, () => {
  let polar: Polar;
  beforeAll(() => { polar = computePolar({ vmg: false }); }, 600_000);
  it('lands every point of the speed table inside its band', () => {
    for (const p of polar.points) {
      const want = TABLE[p.tws][polar.twa.indexOf(p.twa)], band = p.tws === 16 ? 0.5 : 0.4;
      expect(Math.abs(p.speed - want), `${p.tws} kn at ${p.twa}°: ${p.speed.toFixed(2)} vs ${want}`).toBeLessThanOrEqual(band);
    }
  });
  it('heels under 10° in 6 kn and 12–18° in 10 kn close-hauled at best trim', () => {
    const at = (tws: number) => polar.points.find(p => p.tws === tws && p.twa === 45)!;
    expect(at(6).heel).toBeLessThan(10);
    expect(at(10).heel).toBeGreaterThanOrEqual(12); expect(at(10).heel).toBeLessThanOrEqual(18);
  });
  it('makes 3–6° of leeway close-hauled in 10 kn', () => {
    const p = polar.points.find(p => p.tws === 10 && p.twa === 45)!;
    expect(p.leeway).toBeGreaterThanOrEqual(3); expect(p.leeway).toBeLessThanOrEqual(6);
  });
});

describe('no-go zone', { timeout: 600_000 }, () => {
  it('makes its best upwind VMG between 40° and 48°', () => {
    for (const tws of [6, 10, 16]) {
      const beat = computePolar({ tws: [tws], twa: [], vmg: true }).beat[0];
      expect(beat.twa, `${tws} kn`).toBeGreaterThanOrEqual(40); expect(beat.twa).toBeLessThanOrEqual(48);
    }
  });
  it('makes under half its 45° speed on a maintained 30° track', () => {
    for (const tws of [6, 10, 16]) {
      const p = polarPoint(tws * KNOT, 30 * DEG);
      expect(p.speed / polarPoint(tws * KNOT, 45 * DEG).speed).toBeLessThan(0.5);
      // An unsuccessful course must not masquerade as fast sternway or a broach.
      if (p.courseError > 2) expect(p.speed).toBe(0);
    }
  });
  it('stops and gathers sternway pointed inside 20°', () => {
    const b = settle(10, 18 * DEG, 60);
    expect(b.surge).toBeLessThan(0);
  });
  it('makes more leeway when pinched slow than when footing', () => {
    const footing = settle(10, 45 * DEG, 60), pinched = settle(10, 32 * DEG, 60);
    expect(kn(pinched.surge)).toBeLessThan(kn(footing.surge));
    expect(Math.abs(pinched.leeway)).toBeGreaterThan(Math.abs(footing.leeway));
  });
});

describe('heel and the main', { timeout: 600_000 }, () => {
  it('in 16 kn close-hauled, easing the main keeps her at 25–32°, pinned she goes past it', () => {
    const e = env(16);
    const eased = run(createBoat({ heading: -45 * DEG, speed: 2, windFrom: 0 }), e, 90, b => crewFrame(b, e, { twa: 45 * DEG, main: 'best', jib: 'best', heelLimit: 28 * DEG }, dt));
    expect(Math.abs(eased.heel) / DEG).toBeGreaterThanOrEqual(25); expect(Math.abs(eased.heel) / DEG).toBeLessThanOrEqual(32);
    let pinnedHeel = 0;
    run({ ...eased, mainTrim: 1, jibTrim: 1 }, e, 10, b => ({ ...neutralFrame(), helm: helmToHeading(b, eased.heading) }),
      b => { pinnedHeel = Math.max(pinnedHeel, Math.abs(b.heel)); });
    expect(pinnedHeel / DEG).toBeGreaterThan(32);
  });
  it('a gust from 10 to 18 kn rounds a pinned boat up; easing the main by half holds her', () => {
    const gust = env(10, [{ start: 5, full: 7, speed: 18 * KNOT }]);
    const start = settle(10, 45 * DEG, 60);
    const h0 = start.heading, trim0 = start.mainTrim;
    const watch = (ease: boolean) => {
      let maxHeel = 0, maxTurn = 0, roundedAt = -1;
      run(start, gust, 20, b => {
        const f = neutralFrame(); f.helm = helmToHeading(b, h0);
        if (ease && b.time > 6) f.mainDelta = sheetToward(b.mainTrim, trim0 / 2, 0.6, dt);
        return f;
      }, b => {
        maxHeel = Math.max(maxHeel, Math.abs(b.heel));
        const turn = Math.abs(angleDifference(h0, b.heading)); maxTurn = Math.max(maxTurn, turn);
        if (roundedAt < 0 && turn > 15 * DEG) roundedAt = b.time;
      });
      return { maxHeel: maxHeel / DEG, maxTurn: maxTurn / DEG, roundedAt };
    };
    const pinned = watch(false), eased = watch(true);
    expect(pinned.maxHeel).toBeGreaterThan(30);
    expect(pinned.roundedAt).toBeGreaterThan(5); expect(pinned.roundedAt).toBeLessThan(10); // within a few seconds of the gust
    expect(eased.maxHeel).toBeLessThan(25);
    expect(eased.maxTurn).toBeLessThan(5);
  });
});

describe('maneuvers', { timeout: 600_000 }, () => {
  it('tacks in 10 kn with two-thirds helm in 6–9 s, keeps 55–75 % of its speed, back to 90 % inside 20 s', () => {
    const e = env(10);
    let b = settle(10, 45 * DEG, 60);
    const entry = b.speed, m = startManeuver('tack', b, e);
    let turned = -1, slowest = entry, recovered = -1;
    b = run(b, e, 30, s => maneuverFrame(m, s, e, dt), s => {
      slowest = Math.min(slowest, s.speed);
      if (turned < 0 && m.phase !== 'turn') turned = s.time;
      if (turned > 0 && recovered < 0 && s.speed >= 0.9 * entry) recovered = s.time;
    });
    expect(turned).toBeGreaterThanOrEqual(6); expect(turned).toBeLessThanOrEqual(9);
    // The independent audit revised the estimated retention band to 55–75 %.
    expect(slowest / entry).toBeGreaterThanOrEqual(0.55); expect(slowest / entry).toBeLessThanOrEqual(0.75);
    expect(recovered).toBeGreaterThan(0); expect(recovered).toBeLessThanOrEqual(20);
    expect(b.trueWindAngle).toBeLessThan(-35 * DEG);
  });
  it('a lazy tack in 4 kn stalls head to wind', () => {
    const e = env(4), m = startManeuver('tack', settle(4, 45 * DEG, 60), e, { helm: 0.1 });
    const b = run(settle(4, 45 * DEG, 60), e, 40, s => maneuverFrame(m, s, e, dt));
    expect(m.phase).toBe('turn');
    expect(Math.abs(b.trueWindAngle)).toBeLessThan(20 * DEG);
  });
  it('gets out of irons the real way: sternway, rudder reversed, bow falls off, sheet in', () => {
    const e = env(10);
    let b = createBoat({ heading: 0, speed: 0, windFrom: 0, mainTrim: 0.9, jibTrim: 0.9 });
    let sternway = 0, out = -1;
    b = run(b, e, 60, s => {
      if (out < 0 && Math.abs(s.trueWindAngle) < 50 * DEG) {
        const f = neutralFrame();
        f.mainDelta = -s.mainTrim;          // let the main go
        f.helm = s.surge < -0.1 ? -1 : 0;   // going backwards: tiller over the "wrong" way to push the bow off
        return f;
      }
      if (out < 0) out = s.time;
      return crewFrame(s, e, { twa: Math.sign(s.trueWindAngle) * 50 * DEG, main: 'best', jib: 'best' }, dt);
    }, s => { sternway = Math.min(sternway, s.surge); });
    expect(sternway).toBeLessThan(-0.3);
    expect(out).toBeGreaterThan(0); expect(out).toBeLessThan(45);
    expect(kn(b.speed)).toBeGreaterThan(4);
  });
  it('gybing with the main eased slams; sheeted in first it does not', () => {
    const e = env(16);
    const gybe = (sheetIn?: number) => {
      let b = settle(16, 160 * DEG, 60, e); const side = Math.sign(b.boomAngle);
      const m = startManeuver('gybe', b, e, { sheetIn, helm: 0.5 });
      let impulse = 0;
      b = run(b, e, 25, s => maneuverFrame(m, s, e, dt), s => { impulse = Math.max(impulse, s.gybeImpulse); });
      expect(Math.sign(b.boomAngle)).toBe(-side);
      expect(Number.isFinite(b.heel + b.yawRate)).toBe(true);
      return impulse;
    };
    const slam = gybe(), gentle = gybe(1);
    expect(slam).toBeGreaterThan(3 * gentle);
  });
});

describe('trim', { timeout: 600_000 }, () => {
  it('over- and under-trim each cost at least 15 % on a beam reach', () => {
    const best = polarPoint(10 * KNOT, 90 * DEG);
    const at = (m: number, j: number) => kn(sailSteady(catalina25(), 10 * KNOT, 90 * DEG, best.state, Math.min(1, m), Math.max(0, j), 40, 10).speed);
    expect(at(best.mainTrim + 0.3, best.jibTrim + 0.3)).toBeLessThan(0.85 * best.speed);
    expect(at(best.mainTrim - 0.3, best.jibTrim - 0.3)).toBeLessThan(0.85 * best.speed);
  });
});

describe('rudder and way', { timeout: 600_000 }, () => {
  it('hard over at 5 kn turns 15–25°/s and scrubs about a third of the speed in a quarter turn', () => {
    const e = env(8);
    let b = settle(8, 90 * DEG, 60);
    const v0 = b.speed, h0 = b.heading;
    expect(kn(v0)).toBeGreaterThan(4.6); expect(kn(v0)).toBeLessThan(5.4);
    let peak = 0, after = -1;
    run(b, e, 15, s => { const f = crewFrame(s, e, { main: 'best', jib: 'best' }, dt); f.helm = 1; return f; }, s => {
      peak = Math.max(peak, s.yawRate);
      if (after < 0 && Math.abs(angleDifference(h0, s.heading)) >= 90 * DEG) after = s.speed;
    });
    expect(peak / DEG).toBeGreaterThanOrEqual(15); expect(peak / DEG).toBeLessThanOrEqual(25);
    expect(after / v0).toBeGreaterThan(0.55); expect(after / v0).toBeLessThan(0.8);
  });
  it('has almost no steerage under half a knot', () => {
    const e = env(0);
    const b = run(createBoat({ heading: 0, speed: 0.25, mainTrim: 0, jibTrim: 0 }), e, 5, () => ({ ...neutralFrame(), helm: 1 }));
    expect(Math.abs(angleDifference(0, b.heading)) / DEG).toBeLessThan(3);
  });
  it('carries 25–45 m of way from 5 kn turned head to wind with the sails flogging', () => {
    const e = env(10);
    let travelled = 0;
    run(createBoat({ heading: 0, speed: 5 * KNOT, windFrom: 0, mainTrim: 0, jibTrim: 0 }), e, 60,
      s => ({ ...neutralFrame(), helm: helmToHeading(s, 0) }), s => { travelled = Math.max(travelled, s.position.y); });
    expect(travelled).toBeGreaterThanOrEqual(25); expect(travelled).toBeLessThanOrEqual(45);
  });
  it('from rest on a beam reach in 10 kn reaches 90 % of its speed in 20–35 s', () => {
    const e = env(10), target = polarPoint(10 * KNOT, 90 * DEG).speed * KNOT;
    let reached = -1;
    run(createBoat({ heading: 90 * DEG, speed: 0, windFrom: 0, mainTrim: 0, jibTrim: 0 }), e, 60,
      // Jib first, main once she is moving (sheeted hard from a standstill she slides off and rounds up).
      s => crewFrame(s, e, { heading: 90 * DEG, main: s.surge < 0.8 ? 0 : 'best', jib: 'best' }, dt),
      s => { if (reached < 0 && s.speed >= 0.9 * target) reached = s.time; });
    expect(reached).toBeGreaterThanOrEqual(20); expect(reached).toBeLessThanOrEqual(35);
  });
});

describe('integration', { timeout: 600_000 }, () => {
  const script = (b: BoatState, e: Environment, step: number, seconds: number) => {
    const s = createSim();
    let m: ReturnType<typeof startManeuver> | undefined;
    for (let i = 0; i < Math.round(seconds / step); i++) {
      const t = b.time;
      let f: ControlFrame;
      if (t < 20) f = crewFrame(b, e, { twa: 45 * DEG, main: 'best', jib: 'best' }, step);
      else { m ??= startManeuver('tack', b, e); f = maneuverFrame(m, b, e, step); }
      b = s.step(b, f, e, step);
    }
    return b;
  };
  it('agrees at 1/240 s with 1/120 s to within a couple of percent', () => {
    const e = env(12), start = createBoat({ heading: -45 * DEG, speed: 2.4, windFrom: 0 });
    const a = script(start, e, 1 / 120, 40), b = script(start, e, 1 / 240, 40);
    expect(Math.abs(a.speed - b.speed) / a.speed).toBeLessThan(0.02);
    expect(Math.abs(angleDifference(a.heading, b.heading))).toBeLessThan(2 * DEG);
    const dist = Math.hypot(a.position.x, a.position.y);
    expect(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) / dist).toBeLessThan(0.02);
  });
  it('port and starboard are mirror images', () => {
    const e = env(12);
    const mirror = (s: BoatState) => ({
      x: -s.position.x, y: s.position.y, heading: -angleDifference(0, s.heading), sway: -s.sway, surge: s.surge,
      yaw: -s.yawRate, heel: -s.heel, boom: -s.boomAngle, jib: -s.jibAngle, rudder: -s.rudderAngle,
    });
    const plain = (s: BoatState) => ({ x: s.position.x, y: s.position.y, heading: angleDifference(0, s.heading), sway: s.sway, surge: s.surge,
      yaw: s.yawRate, heel: s.heel, boom: s.boomAngle, jib: s.jibAngle, rudder: s.rudderAngle });
    let p = createBoat({ heading: 50 * DEG, speed: 2, windFrom: 0 }), s = createBoat({ heading: -50 * DEG, speed: 2, windFrom: 0 });
    for (let i = 0; i < 3600; i++) {
      const helm = Math.sin(i / 200) * 0.8, main = i % 300 < 150 ? 0.002 : -0.002;
      p = sim.step(p, { ...neutralFrame(), helm, mainDelta: main, jibDelta: main }, e, dt);
      s = sim.step(s, { ...neutralFrame(), helm: -helm, mainDelta: main, jibDelta: main }, e, dt);
    }
    const a = plain(p), b = mirror(s);
    for (const k of Object.keys(a) as Array<keyof typeof a>) expect(a[k], k).toBeCloseTo(b[k], 9);
  });
  it('replays an input log to the same state hash', () => {
    const e = env(14, [{ start: 10, full: 12, fade: 20, end: 25, speed: 20 * KNOT, shift: 10 * DEG }]);
    const start = createBoat({ heading: 60 * DEG, speed: 2, windFrom: 0 });
    const log = new InputLog(); let b = start;
    for (let i = 0; i < 4000; i++) {
      const f = { ...neutralFrame(), helm: Math.sin(i / 150), mainDelta: (i % 400 < 200 ? 1 : -1) * 0.003, jibDelta: (i % 250 < 125 ? 1 : -1) * 0.004 };
      log.record(f); b = sim.step(b, f, e, dt);
    }
    expect(stateHash(log.replay(createSim(), start, e))).toBe(stateHash(b));
    log.frames[2000] = { ...log.frames[2000], helm: log.frames[2000].helm + 1e-6 };
    expect(stateHash(log.replay(createSim(), start, e))).not.toBe(stateHash(b));
  });
});

describe('stays finite and sensible', { timeout: 600_000 }, () => {
  const finite = (b: BoatState) => [b.surge, b.sway, b.yawRate, b.heel, b.heelRate, b.boomAngle, b.jibAngle, b.position.x, b.position.y]
    .every(Number.isFinite);
  it('hard over both ways at full speed', () => {
    const e = env(16); let b = settle(16, 100 * DEG, 30);
    let maxHeel = 0;
    b = run(b, e, 40, s => ({ ...neutralFrame(), helm: s.time % 10 < 5 ? 1 : -1 }), s => { maxHeel = Math.max(maxHeel, Math.abs(s.heel)); });
    expect(finite(b)).toBe(true); expect(maxHeel).toBeLessThan(70 * DEG); expect(kn(b.speed)).toBeLessThan(9);
  });
  it('40 kn of wind, sheets pinned', () => {
    const e = env(40); let b = createBoat({ heading: -50 * DEG, speed: 2, windFrom: 0, mainTrim: 1, jibTrim: 1 });
    let maxHeel = 0, maxSpeed = 0;
    b = run(b, e, 60, s => ({ ...neutralFrame(), helm: helmToHeading(s, -50 * DEG) }), s => { maxHeel = Math.max(maxHeel, Math.abs(s.heel)); maxSpeed = Math.max(maxSpeed, s.speed); });
    expect(finite(b)).toBe(true); expect(maxHeel).toBeLessThan(100 * DEG); expect(kn(maxSpeed)).toBeLessThan(10);
  });
  it('a slam gybe in 30 kn', () => {
    const e = env(30); let b = settle(30, 165 * DEG, 30, e);
    const m = startManeuver('gybe', b, e, { helm: 1 });
    b = run(b, e, 20, s => maneuverFrame(m, s, e, dt));
    expect(finite(b)).toBe(true); expect(Math.abs(b.heel)).toBeLessThan(60 * DEG);
  });
  it('no wind: at rest stays exactly at rest, under way coasts to a stop', () => {
    const e = env(0);
    const rest = run(createBoat({ speed: 0 }), e, 10, () => ({ ...neutralFrame(), helm: 0.5, mainDelta: 0.01 }));
    expect(rest.speed).toBe(0); expect(rest.heel).toBe(0); expect(Math.hypot(rest.position.x, rest.position.y)).toBe(0);
    let last = 3, slowing = true;
    const moving = run(createBoat({ speed: 3 }), e, 120, () => neutralFrame(), s => { slowing &&= s.speed <= last; last = s.speed; });
    expect(finite(moving)).toBe(true); expect(slowing).toBe(true); expect(moving.speed).toBeLessThan(0.15 * 3);
  });
});
