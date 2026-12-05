import type { BoatState, ControlFrame, Environment, Sim } from './types';
import { FIXED_DT } from './loop';
/** Sorted keys make property insertion order irrelevant; all numeric state is preserved. */
export function stateHash(state: unknown): string {
 const canonical = (v: unknown): string => {
 if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
 if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
 const o = v as Record<string, unknown>;
 return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
 };
 let hash = 2166136261;
 for (const c of canonical(state)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
 return hash.toString(16).padStart(8, '0');
}
export class InputLog {
 readonly frames: ControlFrame[] = [];
 record(frame: ControlFrame) { this.frames.push({ ...frame }); }
 replay(sim: Sim, initial: BoatState, env: Environment): BoatState {
 return this.frames.reduce((boat, frame) => sim.step(boat, { ...frame }, env, FIXED_DT), structuredClone(initial));
 }
}
