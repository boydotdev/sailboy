import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../../src/core';
import { emptySweep, rudderCommand, sweep } from '../../../src/input/sweep';
import type { Vec2 } from '../../../src/core';
const settings = { ...defaultSettings };
const point = (angle: number, radius = 1): Vec2 => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
const arc = (start: number, end: number, count: number) => Array.from({ length: count + 1 }, (_, i) => point(start + (end - start) * i / count));
function trace(points: Vec2[], config = settings) {
 let state = emptySweep(), main = 0, jib = 0;
 for (const p of points) { const r = sweep(state, p, config); state = r.state; main += r.mainDelta; jib += r.jibDelta; }
 return { main, jib, state };
}
const centre = { x: 0, y: 0 };
describe('sheet recogniser', () => {
 it('gives a slow sweep and a fast flick the same gain, exactly repeatably', () => {
 const slow = trace(arc(0, -Math.PI, 240)); const fast = trace(arc(0, -Math.PI, 2));
 expect(slow.main).toBeCloseTo(0.36, 12); expect(fast.main).toBeCloseTo(slow.main, 12); expect(slow.jib).toBe(0);
 expect(trace(arc(0, -Math.PI, 240))).toEqual(slow);
 expect(trace(arc(0, Math.PI, 2)).jib).toBeCloseTo(0.36, 12);
 expect(trace(arc(-Math.PI, 0, 20)).main).toBeCloseTo(-0.36, 12);
 });
 it('hauls hand over hand without counting release or centre-to-rim jumps', () => {
 const haul = arc(0, -Math.PI, 20);
 expect(trace([...haul, centre, ...haul, centre, ...haul]).main).toBeCloseTo(1.08, 12);
 expect(trace([centre, point(-2), centre, point(-0.2), centre]).main).toBe(0);
 });
 it('holds the grabbed half at the horizontal through overshoot, then returns along it', () => {
 const r = trace([...arc(0, -Math.PI, 20), ...arc(-Math.PI, -Math.PI - 0.4, 10), ...arc(-Math.PI - 0.4, -Math.PI, 10)]);
 expect(r.main).toBeCloseTo(0.36, 12); expect(r.jib).toBe(0);
 const back = trace([...arc(0, -Math.PI - 0.4, 30), ...arc(-Math.PI - 0.4, -Math.PI / 2, 30)]);
 expect(back.main).toBeCloseTo(0.18, 12); expect(back.jib).toBe(0);
 });
 it('uses hysteresis and ignores resting offsets and jitter within release', () => {
 expect(trace(Array.from({ length: 300 }, (_, i) => point(i, 0.44))).main).toBe(0);
 const first = sweep(emptySweep(), point(-0.5, 0.61), settings);
 expect(sweep(first.state, point(-0.6, 0.5), settings).state.grabbed).toBe(true);
 expect(sweep(first.state, point(-0.6, 0.44), settings).state.grabbed).toBe(false);
 expect(first.mainDelta).toBe(0);
 });
 it('waits for motion into a half when grabbed near horizontal', () => {
 const first = sweep(emptySweep(), point(0), settings); expect(first.state.half).toBeNull();
 expect(sweep(first.state, point(-0.03), settings).state.half).toBe('main');
 expect(sweep(first.state, point(-0.03), settings).mainDelta).toBeCloseTo(0.36 * 0.03 / Math.PI, 12);
 expect(sweep(first.state, point(0.3), settings).state.half).toBe('jib');
 expect(trace([point(Math.PI), ...arc(Math.PI, 0, 40)]).jib).toBeCloseTo(-0.36, 12);
 });
 it('uses shortest angular travel and ignores square-gate radius', () => {
 const circular = arc(-0.2, -2.9, 90);
 const square = circular.map(p => { const factor = 1 / Math.max(Math.abs(p.x), Math.abs(p.y)); return { x: p.x * factor, y: p.y * factor }; });
 expect(trace(square).main).toBeCloseTo(trace(circular).main, 12);
 expect(trace([point(-3.1), point(3.1), point(-3.1)]).main).toBeCloseTo(0, 12);
 });
 it('is identical at 60, 120 and 240 Hz over the same arc', () => {
 const result = [60, 120, 240].map(hz => trace(arc(0, -Math.PI, hz * 2)).main);
 result.forEach(value => expect(value).toBeCloseTo(0.36, 12));
 });
 it('has no trim or stop bank; it emits the immediate reverse travel', () => {
 const points = [...arc(0, -Math.PI, 20), ...arc(-Math.PI, -Math.PI / 2, 10)];
 let state = emptySweep(), trim = 0.95;
 for (const p of points) { const r = sweep(state, p, settings); state = r.state; trim = Math.max(0, Math.min(1, trim + r.mainDelta)); }
 expect(trim).toBeCloseTo(0.82, 12);
 });
 it('reverses and swaps halves without changing gain', () => {
 const r = trace(arc(0, -Math.PI, 20), { ...settings, reverseSweep: true, swapHalves: true });
 expect(r.main).toBe(0); expect(r.jib).toBeCloseTo(-0.36, 12);
 });
});
it('rudder dead zone, response and wheel/tiller signs are direct commands', () => {
 expect(rudderCommand(0.06, settings)).toBe(0);
 expect(rudderCommand(0.53, settings)).toBeCloseTo(0.5 ** 1.6);
 expect(rudderCommand(-1, settings)).toBe(-1);
 expect(rudderCommand(-1, { ...settings, steering: 'tiller' })).toBe(1);
});
