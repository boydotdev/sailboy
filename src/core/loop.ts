export const FIXED_DT = 1 / 120;
export const MAX_STEPS = 5;
export function createFixedLoop() {
 let accumulator = 0;
 return {
 reset() { accumulator = 0; },
 advance(elapsed: number, step: () => void) {
 accumulator += Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
 const available = Math.floor((accumulator + 1e-12) / FIXED_DT);
 const steps = Math.min(MAX_STEPS, available);
 for (let i = 0; i < steps; i++) step();
 accumulator = Math.max(0, accumulator - available * FIXED_DT);
 return { steps, dropped: Math.max(0, available - steps), alpha: accumulator / FIXED_DT };
 }
 };
}
