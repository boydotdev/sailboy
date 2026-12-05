// The first-playable sea trial (task 2922, step 4), as a script for the pilot's thumbs: leave the
// harbour, reach east past Long Sandy, beat to windward with two tacks, reach, bear away, gybe,
// come back and run aground on Long Sandy, then get off. The same script runs headless in Vitest
// (tests/unit/game) and through the fake gamepad in Chromium (tests/browser/journey.mjs).
// Moderate preset, free-sail seed: the wind is a northerly about 10 kn with shifts and puffs.
import type { BoatState, Environment, Settings } from '../core/index';
import type { BoatModel } from '../sim/index';
import { windFromAt } from '../sim/index';
import { createPilot, type PilotOrders } from './pilot';

const DEG = Math.PI / 180;
export interface LegRecord { name: string; start: number; end: number; startSpeed: number; minSpeed: number; maxSpeed: number; maxHeel: number; position: { x: number; y: number }; sweeps: number; timedOut: boolean }
interface Leg { name: string; seconds: number; orders(b: BoatState, env: Environment, t: number): PilotOrders; done(b: BoatState, env: Environment, t: number): boolean }
const twaOf = (b: BoatState, env: Environment) => { const d = windFromAt(b, env) - b.heading; return Math.atan2(Math.sin(d), Math.cos(d)); };
const trim = { main: 'best', jib: 'best', heelLimit: 22 * DEG } as const;
const CLOSE = 45 * DEG;

export const journeyLegs: Leg[] = [
 { name: 'leave harbour', seconds: 240, orders: () => ({ toward: { x: 300, y: -430 }, ...trim }), done: b => Math.hypot(b.position.x - 300, b.position.y + 430) < 40 },
 { name: 'reach east', seconds: 240, orders: () => ({ toward: { x: 820, y: -420 }, ...trim }), done: b => b.position.x > 800 },
 { name: 'beat, port tack', seconds: 300, orders: () => ({ twa: -CLOSE, ...trim }), done: b => b.position.x > 1060 },
 // A tack: two-thirds helm, sheets cleated (the jib is self-tending), until she is round.
 { name: 'tack 1', seconds: 40, orders: () => ({ helm: -2 / 3 }), done: (b, env) => twaOf(b, env) > 35 * DEG },
 { name: 'beat, starboard tack', seconds: 300, orders: () => ({ twa: CLOSE, ...trim }), done: b => b.position.x < 760 },
 { name: 'tack 2', seconds: 40, orders: () => ({ helm: 2 / 3 }), done: (b, env) => twaOf(b, env) < -35 * DEG },
 { name: 'beat, port tack again', seconds: 300, orders: () => ({ twa: -CLOSE, ...trim }), done: b => b.position.y > 520 },
 { name: 'reach', seconds: 300, orders: () => ({ twa: -95 * DEG, ...trim }), done: b => b.position.x > 1500 },
 { name: 'bear away', seconds: 300, orders: () => ({ twa: -150 * DEG, ...trim }), done: b => b.position.y < 150 },
 // Gybe with the main hauled in first, as on the water; then ease once she is round.
 { name: 'sheet in for gybe', seconds: 20, orders: () => ({ twa: -160 * DEG, main: 0.75, jib: 'best' }), done: b => b.mainTrim > 0.72 },
 { name: 'gybe', seconds: 30, orders: () => ({ helm: 0.5, main: 0.75 }), done: (b, env) => twaOf(b, env) > 0 && twaOf(b, env) < 150 * DEG },
 { name: 'come back', seconds: 600, orders: () => ({ toward: { x: 760, y: -720 }, ...trim }), done: b => b.grounded },
 { name: 'aground', seconds: 6, orders: () => ({ toward: { x: 760, y: -720 }, ...trim }), done: () => false },
 // Getting off a bar the wind is pushing her onto: main out (it only drives her up into irons at
 // no speed), jib drawing, bow up toward deep water; she grinds off, then sheet in and sail clear.
 { name: 'get off', seconds: 180, orders: () => ({ twa: 50 * DEG, main: 0.1, jib: 'best' }), done: (b, env) => !b.grounded && env.depth(b.position.x, b.position.y) > 4 },
 { name: 'sail clear', seconds: 120, orders: () => ({ twa: 60 * DEG, ...trim }), done: (b, env) => env.depth(b.position.x, b.position.y) > 8 },
];

export function createJourney(settings: Pick<Settings, 'sweepGain' | 'rudderExponent' | 'steering'> & Partial<Pick<Settings, 'sheets' | 'reverseSweep'>>, model?: BoatModel) {
 const pilot = createPilot(settings, model);
 let index = 0, start = -1, sweepsAtStart = 0;
 const legs: LegRecord[] = [];
 return {
  legs,
  get finished() { return index >= journeyLegs.length; },
  get leg() { return journeyLegs[index]?.name ?? 'done'; },
  /** Sticks for this frame (Gamepad API axes), advancing the leg when its goal is met. */
  frame(b: BoatState, env: Environment): [number, number, number, number] {
   while (index < journeyLegs.length) {
    const leg = journeyLegs[index];
    if (start < 0) { start = b.time; sweepsAtStart = pilot.sweeps.main + pilot.sweeps.jib; legs.push({ name: leg.name, start, end: start, startSpeed: b.speed, minSpeed: b.speed, maxSpeed: b.speed, maxHeel: 0, position: { ...b.position }, sweeps: 0, timedOut: false }); }
    const r = legs[legs.length - 1];
    r.end = b.time; r.minSpeed = Math.min(r.minSpeed, b.speed); r.maxSpeed = Math.max(r.maxSpeed, b.speed); r.maxHeel = Math.max(r.maxHeel, Math.abs(b.heel));
    r.position = { ...b.position }; r.sweeps = pilot.sweeps.main + pilot.sweeps.jib - sweepsAtStart;
    const timedOut = b.time - start > leg.seconds;
    if (!timedOut && !leg.done(b, env, b.time - start)) {
     const orders = leg.orders(b, env, b.time - start);
     return pilot.frame(b, env, orders).axes;
    }
    r.timedOut = timedOut; index++; start = -1;
   }
   return [0, 0, 0, 0];
  },
 };
}
