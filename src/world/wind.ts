import { knotsToMps, valueNoise } from '../core';
import type { Vec2, WindPreset } from '../core';
import { islands } from './chart';
export interface WindOptions { preset?: WindPreset; /** Wind-from bearing, radians clockwise north. */ direction?: number; /** Override base in m/s. */ speed?: number }
const shadows = islands.map(i=>{
 const xs=i.outline.map(p=>p.x),ys=i.outline.map(p=>p.y);
 const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
 return { outline:i.outline,x,y,rx:(Math.max(...xs)-Math.min(...xs))/2,ry:(Math.max(...ys)-Math.min(...ys))/2 };
});
export interface WindSample { velocity: Vec2; baseSpeed: number; shift: number; gust: number; shadow: number; squeeze: number; veer: number }
const smooth = (x:number) => { const u=Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };
export function createWind(seed:number,options:WindOptions={}) {
 const preset=options.preset??'moderate', base=options.speed??knotsToMps({light:6,moderate:10,fresh:15,gusty:10}[preset]);
 const bearing=options.direction??0, phase=valueNoise(seed,0.25,0.75)*Math.PI*2;
 const advect={x:-Math.sin(bearing)*base*0.7,y:-Math.cos(bearing)*base*0.7};
 function sample(x:number,y:number,t:number):WindSample {
  const shift=(Math.sin(t*2*Math.PI/137+phase)*0.55+Math.sin(t*2*Math.PI/83+phase*1.7)*0.3+Math.sin(t*2*Math.PI/179-phase)*0.15)*Math.PI/18;
  const px=x-advect.x*t,py=y-advect.y*t;
  const n=valueNoise(seed,px/110,py/110)*0.7+valueNoise(seed^0x51f,px/43,py/43)*0.3;
  // Smooth bounded patches: 0.7..1.5. Gusty retains the same physical bounds, with stronger contrast.
  const q=preset==='gusty' ? smooth((n-0.2)/0.6) : smooth(n);
  const gust=0.7+0.8*q, veer=(gust-1)*Math.PI/30;
  const direction=bearing+shift+veer,dx=-Math.sin(direction),dy=-Math.cos(direction);
  let shadow=1;
  for(const i of shadows) {
   const along=(x-i.x)*dx+(y-i.y)*dy;
   // Ellipse support in along/across directions; shadow starts at the lee coast, never windward.
   const radius=Math.hypot(i.rx*dx,i.ry*dy), width=Math.hypot(i.rx*dy,i.ry*dx);
   let lee=along-radius;
   if(along < -radius || along>radius+width*8) continue;
   // Upwind ray finds real lee coast, including Home's concave harbour.
   // The broad ellipse below supplies a soft spreading wake outside the silhouette.
   let hit=Infinity;
   for(let k=0,j=i.outline.length-1;k<i.outline.length;j=k++) {
    const a=i.outline[j],b=i.outline[k],ex=b.x-a.x,ey=b.y-a.y;
    const den=dx*ey-dy*ex;
    if(Math.abs(den)<1e-9) continue;
    const u=((a.x-x)*dy-(a.y-y)*dx)/den;
    const r=-((a.x-x)*ey-(a.y-y)*ex)/den;
    if(u>=0 && u<=1 && r>=0) hit=Math.min(hit,r);
   }
   if(hit<Infinity) lee=hit;
   if(lee<=0 || lee>width*8) continue;
   const across=Math.abs((x-i.x)*dy-(y-i.y)*dx);
   const lateral=1-smooth(across/(width*1.1+lee*0.12));
   const strength=0.6*(1-smooth(lee/(width*8)))*smooth(lee/8)*lateral;
   shadow=Math.min(shadow,1-strength);
  }
  // Broad continuous channel jet, localised to water. No hard box boundaries.
  const squeeze=1+0.09*Math.exp(-(((x-250)/48)**2)-((y-100)/320)**4)*Math.abs(dy);
  const speed=base*gust*shadow*squeeze;
  return { velocity:{x:dx*speed,y:dy*speed},baseSpeed:base,shift,gust,shadow,squeeze,veer };
 }
 return { wind:(x:number,y:number,t:number)=>sample(x,y,t).velocity, sample };
}
