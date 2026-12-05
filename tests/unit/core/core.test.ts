import { describe, expect, it } from 'vitest';
import { angleDifference, bearingToMath, mathToBearing, forward, wrap, degToRad, knotsToMps, mpsToKnots, createRandom, valueNoise, createFixedLoop, FIXED_DT, InputLog, neutralFrame, stateHash, catalina25 } from '../../../src/core';
import { createSim, createBoat } from '../../../src/sim';
import { createEnvironment } from '../../../src/world';
describe('coordinate conventions', () => {
 it('north/east and signed starboard wind', () => {
 expect(forward(0)).toEqual({ x: 0, y: 1 }); expect(forward(Math.PI / 2).x).toBe(1);
 expect(bearingToMath(0)).toBeCloseTo(Math.PI / 2); expect(bearingToMath(Math.PI / 2)).toBe(0);
 expect(mathToBearing(bearingToMath(1.2))).toBeCloseTo(1.2);
 expect(angleDifference(degToRad(350), degToRad(10))).toBeCloseTo(degToRad(20));
 expect(angleDifference(0, Math.PI / 2)).toBeGreaterThan(0); expect(wrap(-0.1)).toBeCloseTo(Math.PI * 2 - 0.1);
 expect(mpsToKnots(knotsToMps(10))).toBe(10);
 });
 it('has both Catalina keel variants', () => { expect(catalina25().mass).toBe(2064); expect(catalina25('swing').draft).toBe(1.52); });
});
it('seeded streams and continuous noise repeat', () => {
 const a = createRandom(17), b = createRandom(17), other = createRandom(18);
 const seq = Array.from({ length: 50 }, a); expect(seq).toEqual(Array.from({ length: 50 }, b)); expect(seq).not.toEqual(Array.from({ length: 50 }, other));
 expect(seq.every(v => v >= 0 && v < 1)).toBe(true);
 expect(valueNoise(9, -2.3, 4.5)).toBe(valueNoise(9, -2.3, 4.5));
 expect(valueNoise(9, 1 - 1e-6, 2)).toBeCloseTo(valueNoise(9, 1 + 1e-6, 2), 5);
 expect(valueNoise(9, 0.5, 0.5)).not.toBe(valueNoise(10, 0.5, 0.5));
});
it('accounts for fractional steps, caps and drops backlog', () => {
 const loop = createFixedLoop(); let n = 0; const step = () => n++;
 expect(loop.advance(FIXED_DT / 2, step).steps).toBe(0);
 expect(loop.advance(FIXED_DT, step)).toEqual({ steps: 1, dropped: 0, alpha: expect.closeTo(0.5) });
 const capped = loop.advance(10 * FIXED_DT, step); expect(capped.steps).toBe(5); expect(capped.dropped).toBe(5); expect(capped.alpha).toBeCloseTo(0.5);
 expect(n).toBe(6); loop.reset(); expect(loop.advance(0, step).alpha).toBe(0);
});
it('hash is stable across property ordering and sensitive to state', () => {
 expect(stateHash({ x: 1, y: [2, 3] })).toBe(stateHash({ y: [2, 3], x: 1 }));
 expect(stateHash({ x: 1 })).not.toBe(stateHash({ x: 2 }));
});
it('logs copied per-step input and replays the identical state hash', () => {
 const initial = createBoat(), sim = createSim(), env = createEnvironment(); const log = new InputLog(); let boat = initial;
 for (let i = 0; i < 240; i++) { const f = { ...neutralFrame(), helm: i < 120 ? 0.7 : -0.2, mainDelta: 0.001 }; log.record(f); boat = sim.step(boat, f, env, FIXED_DT); f.helm = 100; }
 expect(stateHash(log.replay(sim, initial, env))).toBe(stateHash(boat)); expect(initial.time).toBe(0);
 expect(stateHash(log.replay(sim, initial, env))).toBe(stateHash(log.replay(sim, initial, env)));
});
