/** Mulberry32, explicit per-instance state. Seed coerced to uint32. */
export function createRandom(seed: number): () => number {
 let state = seed >>> 0;
 return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state;
 t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
 return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** Continuous seeded 2D value noise in [0,1]. No mutable random stream. */
export function valueNoise(seed: number, x: number, y: number): number {
 const ix = Math.floor(x), iy = Math.floor(y);
 const smooth = (v: number) => v * v * (3 - 2 * v);
 const at = (a: number, b: number) => createRandom(seed ^ Math.imul(a, 374761393) ^ Math.imul(b, 668265263))();
 const u = smooth(x - ix), v = smooth(y - iy);
 const mix = (a: number, b: number, t: number) => a + (b - a) * t;
 return mix(mix(at(ix, iy), at(ix + 1, iy), u), mix(at(ix, iy + 1), at(ix + 1, iy + 1), u), v);
}
