import { expect, it } from 'vitest';
import { gzOverGm } from '../../../src/sim/tables';
import { createBoat, createSim, uniformEnvironment } from '../../../src/sim';
import { neutralFrame } from '../../../src/core';
const d=Math.PI/180;
it('righting torque repeats with orientation, stays odd and vanishes exactly inverted',()=>{
 for(const degrees of [0,30,60,90,120,150,180]) {
  const angle=degrees*d;
  expect(gzOverGm(angle+2*Math.PI)).toBeCloseTo(gzOverGm(angle),12);
  expect(gzOverGm(-angle)).toBeCloseTo(-gzOverGm(angle),12);
 }
 expect(gzOverGm(Math.PI)).toBeCloseTo(0,12);
 expect(gzOverGm(150*d)).toBeLessThan(0);
});
it('equivalent roll orientations give equivalent motion after a full turn',()=>{
 const sim=createSim(),env=uniformEnvironment({speed:20}),a={...createBoat(),heel:30*d},b={...a,heel:a.heel+2*Math.PI};
 const x=sim.step(a,neutralFrame(),env,1/120),y=sim.step(b,neutralFrame(),env,1/120);
 expect(y.heelRate).toBeCloseTo(x.heelRate,12);expect(y.speed).toBeCloseTo(x.speed,12);
});

it('polar measurement actually sails its labelled track despite weather helm',async()=>{
 const { sailSteady }=await import('../../../src/sim');
 const { catalina25, KNOT }=await import('../../../src/core');
 const r=sailSteady(catalina25(),10*KNOT,120*d,undefined,0.28,0.28);
 const track=Math.abs(Math.atan2(r.state.velocity.x,r.state.velocity.y))/d;
 expect(track).toBeCloseTo(120,1);
 expect(r.speed/KNOT).toBeGreaterThan(5.3);
});
it('extreme roll remains a finite orientation under sustained storm wind and full helm',()=>{
 const sim=createSim(),env=uniformEnvironment({speed:80*0.514444});
 let b={...createBoat({heading:-1,speed:20,mainTrim:1,jibTrim:1}),heelRate:1};
 for(let i=0;i<7200;i++) {
  b=sim.step(b,{...neutralFrame(),helm:i%1200<600?1:-1},env,1/120);
  expect([b.heel,b.heelRate,b.speed,b.yawRate].every(Number.isFinite)).toBe(true);
  expect(Math.abs(b.heel)).toBeLessThanOrEqual(Math.PI);
 }
});

it('does not count sternway on an unachievable track as sailing potential',async()=>{
 const { sailSteady }=await import('../../../src/sim');
 const { catalina25, KNOT }=await import('../../../src/core');
 const r=sailSteady(catalina25(),10*KNOT,0,undefined,0,0,60,10);
 expect(r.courseError).toBeGreaterThan(90);expect(r.speed).toBe(0);expect(r.vmg).toBeLessThan(0);
});
it('VMG search includes the dead-run endpoint beyond the goose-wing transition',async()=>{
 const { computePolar }=await import('../../../src/sim');
 const p=computePolar({tws:[10],twa:[180]});
 expect(p.run[0].vmg).toBeGreaterThanOrEqual(p.points[0].vmg-0.01);
 expect(p.run[0].twa).toBeGreaterThan(165);
},600_000);
