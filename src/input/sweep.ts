import type { Settings, Vec2 } from '../core';
export type SweepHalf = 'main' | 'jib';
export interface SweepState {
 grabbed: boolean; half: SweepHalf | null; angle: number; position: number; start: Vec2;
}
export const emptySweep = (): SweepState => ({ grabbed: false, half: null, angle: 0, position: 0, start: { x: 0, y: 0 } });
export type SweepSettings = Pick<Settings, 'sweepGain' | 'grabRadius' | 'releaseRadius' | 'reverseSweep' | 'swapHalves'>;
/** Pure angular travel. Radius decides grip only; square gates therefore have the same gain. */
export function sweep(previous: SweepState, stick: Vec2, settings: SweepSettings) {
 const state = { ...previous, start: { ...previous.start } };
 const result = { state, mainDelta: 0, jibDelta: 0 };
 const radius = Math.min(1, Math.hypot(stick.x, stick.y));
 if (radius < settings.releaseRadius) { result.state = emptySweep(); return result; }
 if (!state.grabbed) {
 if (radius < settings.grabRadius) return result;
 state.grabbed = true; state.start = { ...stick }; state.angle = Math.atan2(stick.y, stick.x);
 if (Math.abs(stick.y) / Math.hypot(stick.x, stick.y) > Math.sin(Math.PI / 18)) {
 state.half = stick.y < 0 ? 'main' : 'jib';
 state.position = (state.half === 'main' ? -1 : 1) * state.angle;
 }
 return result; // A centre-to-rim jump earns no travel.
 }
 const angle = Math.atan2(stick.y, stick.x);
 if (!state.half) {
 if (Math.abs(stick.y) < 1e-12 || Math.abs(Math.atan2(Math.sin(angle - state.angle), Math.cos(angle - state.angle))) < 1e-12) return result;
 state.half = stick.y < 0 ? 'main' : 'jib';
 const sign = state.half === 'main' ? -1 : 1;
 const initial = sign * Math.atan2(state.start.y, state.start.x);
 state.position = initial < 0 ? (state.start.x < 0 ? Math.PI : 0) : initial;
 state.angle = state.half === 'main' ? -state.position : state.position;
 }
 const old = Math.max(0, Math.min(Math.PI, state.position));
 const delta = Math.atan2(Math.sin(angle - state.angle), Math.cos(angle - state.angle));
 state.position += (state.half === 'main' ? -1 : 1) * delta;
 state.angle = angle;
 const travel = (Math.max(0, Math.min(Math.PI, state.position)) - old) / Math.PI * settings.sweepGain * (settings.reverseSweep ? -1 : 1);
 const half = settings.swapHalves ? (state.half === 'main' ? 'jib' : 'main') : state.half;
 result[half === 'main' ? 'mainDelta' : 'jibDelta'] = travel;
 return result;
}
export function rudderCommand(x: number, settings: Pick<Settings, 'rudderExponent' | 'steering'>): number {
 const magnitude = Math.max(0, Math.min(1, (Math.abs(x) - 0.06) / 0.94));
 return Math.sign(x) * magnitude ** settings.rudderExponent * (settings.steering === 'tiller' ? -1 : 1);
}

/** Easy sheets (Will, task 2926): the right stick's up/down position *is* the mainsheet as long as
 * it is held (the crew trims the jib). Down hauls in (block-to-block at the bottom), up lets out,
 * just off centre is half. Inside the dead zone the stick commands nothing, so keys still work and a
 * released stick leaves the sheets where its return passed (about half). `reverseSweep` flips it.
 * `stick` is up-positive. No filter or rate: the sim moves the sails. */
export const EASY_DEAD_ZONE = 0.12;
export function easySheet(stick: Vec2, settings: Pick<Settings, 'reverseSweep'>): number | undefined {
 const y = Math.max(-1, Math.min(1, stick.y)), m = Math.abs(y);
 if (m <= EASY_DEAD_ZONE) return undefined;
 const down = (y < 0 ? 1 : -1) * (settings.reverseSweep ? -1 : 1), s = (m - EASY_DEAD_ZONE) / (1 - EASY_DEAD_ZONE);
 return 0.5 + 0.5 * down * s;
}
