import { islands } from './chart';
import type { Island } from './chart';
/** Signed Euclidean distance to polygon, positive outside. Also used by chart verification. */
export function coastDistance(x: number, y: number, island: Island): number {
 let inside = false, best = Infinity;
 const p = island.outline;
 for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
  const a = p[j], b = p[i], dx = b.x-a.x, dy = b.y-a.y;
  const u = Math.max(0, Math.min(1, ((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
  best = Math.min(best, (x-a.x-u*dx)**2+(y-a.y-u*dy)**2);
  if ((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside = !inside;
 }
 return Math.sqrt(best)*(inside ? -1 : 1);
}
const profiles = islands.map(island => ({ island,
 minX: Math.min(...island.outline.map(p=>p.x)), maxX: Math.max(...island.outline.map(p=>p.x)),
 minY: Math.min(...island.outline.map(p=>p.y)), maxY: Math.max(...island.outline.map(p=>p.y)),
}));
export function exactShoreDistance(x: number, y: number): number {
 let d = Infinity;
 for (const p of profiles) {
  if (Math.hypot(Math.max(p.minX-x,0,x-p.maxX),Math.max(p.minY-y,0,y-p.maxY)) > Math.max(0,d)) continue;
  d = Math.min(d, coastDistance(x,y,p.island));
 }
 return d;
}
// One shared, immutable field for all sessions. 4 m cells; bilinear, never nearest-neighbour.
// The shelf depth is a minimum of continuous per-coast ramps, avoiding nearest-coast seams.
const min = -1600, max = 1600, cell = 4, size = (max-min)/cell+1;
const distance = new Float32Array(size*size), depths = new Float32Array(size*size);
for (let iy=0; iy<size; iy++) for(let ix=0; ix<size; ix++) {
 const x=min+ix*cell, y=min+iy*cell; let d=Infinity, z=60;
 for(const p of profiles) {
  const lower=Math.hypot(Math.max(p.minX-x,0,x-p.maxX),Math.max(p.minY-y,0,y-p.maxY));
  if(lower>d && lower/p.island.shelf*10>z) continue;
  const s=coastDistance(x,y,p.island); d=Math.min(d,s); z=Math.min(z,Math.max(0,s)*10/p.island.shelf);
 }
 distance[iy*size+ix]=d; depths[iy*size+ix]=z;
}
function sample(field: Float32Array,x:number,y:number):number {
 const fx=(x-min)/cell, fy=(y-min)/cell, ix=Math.min(size-2,Math.floor(fx)), iy=Math.min(size-2,Math.floor(fy));
 const a=fx-ix,b=fy-iy,k=iy*size+ix;
 return (field[k]*(1-a)+field[k+1]*a)*(1-b)+(field[k+size]*(1-a)+field[k+size+1]*a)*b;
}
export function shoreDistance(x:number,y:number):number {
 return x>=min && x<=max && y>=min && y<=max ? sample(distance,x,y) : exactShoreDistance(x,y);
}
export function depth(x:number,y:number):number {
 if(x>=min && x<=max && y>=min && y<=max) return sample(depths,x,y);
 return Math.min(60,...islands.map(i=>Math.max(0,coastDistance(x,y,i))*10/i.shelf));
}
/** Outward unit normal from continuous field; symmetric derivative handles cell edges. */
export function shoreNormal(x:number,y:number) {
 const dx=shoreDistance(x+0.5,y)-shoreDistance(x-0.5,y),dy=shoreDistance(x,y+0.5)-shoreDistance(x,y-0.5);
 const l=Math.hypot(dx,dy)||1; return { x:dx/l,y:dy/l };
}
export const terrainField = { cell, min, max, bytes: distance.byteLength+depths.byteLength };
