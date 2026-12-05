// How a sail is drawn to read: one number from the sim's own readout, no DOM. The sim flags a sail
// luffing below its luff attack angle and stalled above its stall angle (sim README: 4° / 29°
// main, 7° / 30° jib); between them `optimumAttack` is the angle the physics node's trimmer aims
// for. `flow` places the sail on that scale: −1 luffing, 0 about right, +1 stalled.
import type { SailReadout } from '../core';
import { optimumAttack } from '../sim';

export const SAIL_LIMITS = { main: { luff: 4, stall: 29 }, jib: { luff: 7, stall: 30 } } as const;
const DEG = Math.PI / 180;

export type TrimWord = 'luffing' | 'about right' | 'stalled';
export interface TrimReading { flow: number; word: TrimWord }

export function readTrim(sail: 'main' | 'jib', r: SailReadout): TrimReading {
 if (r.luffing) return { flow: -1, word: 'luffing' };
 const a = Math.abs(r.attackAngle) / DEG, lim = SAIL_LIMITS[sail], opt = optimumAttack(sail, r.apparentWindAngle) / DEG;
 // Deep downwind the best a sail can do is stand square to the wind: stalled is its working state,
 // so there it reads "about right" until it is sheeted well inside that.
 if (opt > lim.stall) { const f = Math.max(-1, Math.min(1, (opt - a) / 30)); return { flow: Math.max(0, f), word: f >= 1 ? 'stalled' : 'about right' }; }
 if (r.stalled) return { flow: 1, word: 'stalled' };
 const best = Math.min(lim.stall - 2, Math.max(lim.luff + 2, opt));
 const flow = a < best ? -(best - a) / (best - lim.luff) : (a - best) / (lim.stall - best);
 const f = Math.max(-1, Math.min(1, flow));
 // Words follow the sim's own flags (handled above); `flow` only shades how close she is to them.
 return { flow: f, word: 'about right' };
}

/** How hard the cloth flutters, 0…1: full when luffing, nothing once it is drawing. */
export const flutter = (t: TrimReading) => t.flow <= -1 ? 1 : Math.max(0, (-t.flow - 0.75) / 0.25) * 0.6;
