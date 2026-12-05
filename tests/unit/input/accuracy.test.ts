import { expect, it } from 'vitest';
import { defaultSettings } from '../../../src/core';
import { emptySweep, sweep } from '../../../src/input/sweep';
import type { Vec2 } from '../../../src/core';
const at=(a:number,r=1):Vec2=>({x:r*Math.cos(a),y:r*Math.sin(a)});
function trace(points:Vec2[]) {
 let state=emptySweep(),main=0,jib=0;
 for(const p of points){const r=sweep(state,p,defaultSettings);state=r.state;main+=r.mainDelta;jib+=r.jibDelta;}
 return {main,jib,state};
}
it('noisy circular and diagonal gates, dropped/duplicate samples preserve angular travel',()=>{
 const angles=Array.from({length:241},(_,i)=>-Math.PI*i/240);
 const points=angles.map((a,i)=>at(a,0.8+0.15*Math.sin(i*17)));
 const diagonal=points.map(p=>{const r=Math.max(Math.abs(p.x),Math.abs(p.y));return {x:p.x/r,y:p.y/r};});
 const dropped=points.filter((_,i)=>i===0||i===240||i%7===0);
 const duplicate=points.flatMap(p=>[p,p,p]);
 for(const p of [points,diagonal,dropped,duplicate]){const t=trace(p);expect(t.main).toBeCloseTo(0.36,12);expect(t.jib).toBe(0);}
});
it('slow horizontal drift retains ownership; snapback releases before the other sheet grabs',()=>{
 const points=[at(-0.3),...Array.from({length:301},(_,i)=>at(-0.3+i*0.002)),at(0.3,0.4),at(0.5),at(1)];
 const t=trace(points);expect(t.main).toBeCloseTo(-0.3/Math.PI*0.36,12);expect(t.jib).toBeCloseTo(0.5/Math.PI*0.36,12);
});
it('rim noise across an endpoint cannot accumulate travel on the other sheet',()=>{
 const points=[at(-0.3),...Array.from({length:1000},(_,i)=>at(0.01*Math.sin(i*1.7))),at(-0.3)];
 const t=trace(points);expect(t.main).toBeCloseTo(0,12);expect(t.jib).toBe(0);
});
