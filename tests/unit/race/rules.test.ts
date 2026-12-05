import { describe,it,expect } from 'vitest';
import { createBoat } from '../../../src/sim';
import type { Course, Vec2 } from '../../../src/core';
import { createRace,startRun,totalTime,courseObstacles,courses } from '../../../src/race';
import { line } from '../../../src/race/geometry';
const p=(x:number,y:number)=>({x,y});
const base:Course={id:'test',name:'test',windPreset:'moderate',seed:1,spawn:{position:p(0,-80),heading:0,speed:2},start:line('start',p(0,0),p(0,1),100),finish:line('finish',p(0,200),p(0,1),100),targets:[],medalTimes:{gold:100,silver:120,bronze:160}};
// Synthetic track uses the bow as the supplied coordinate.
const boat=(v:Vec2,t=0)=>({...createBoat({position:p(v.x,v.y-3.81),heading:0,speed:2}),time:t});
describe('ordered swept track rules',()=>{
 it('starts on the bow, interpolates crossings and ignores wrong-way/outside line',()=>{
  const r=createRace(base);expect(r.step(r.start(),boat(p(0,10)),boat(p(0,-10)),[],1).status).toBe('ready');
  expect(r.step(r.start(),boat(p(80,-10)),boat(p(80,10)),[],1).status).toBe('ready');
  const s=r.step(r.start(),boat(p(0,-10)),boat(p(0,10)),[],1);expect(s.elapsed).toBeCloseTo(.5);expect(s.startedAt).toBeCloseTo(.5);
 });
 it('does not tunnel through ordered gates or the finish, with correct fractional times',()=>{
  const c={...base,targets:[50,100].map((y,i)=>({kind:'gate' as const,gate:{id:String(i),port:p(-20,y),starboard:p(20,y)}}))};
  const r=createRace(c),s=r.step(r.start(),boat(p(0,-50)),boat(p(0,250)),[],3);
  expect(s.status).toBe('finished');expect(s.splits).toEqual([.5,1]);expect(s.elapsed).toBeCloseTo(2);
 });
 it('missed gates hold up later gates and finish; returning correctly recovers',()=>{
  const c={...base,targets:[50,100].map((y,i)=>({kind:'gate' as const,gate:{id:String(i),port:p(-10,y),starboard:p(10,y)}}))};const r=createRace(c);
  let s={...startRun(),status:'running' as const};s=r.step(s,boat(p(20,0)),boat(p(20,250)),[],2) as typeof s;expect(s.nextTarget).toBe(0);
  const done=r.step(s,boat(p(0,0)),boat(p(0,250)),[],2);expect(done.status).toBe('finished');
 });
 it.each(['port','starboard'] as const)('accepts tight and wide %s rounding, rejects wrong side and unwinds doubling back',side=>{
  const sign=side==='port'?1:-1,c:Course={...base,start:line('start',p(-100,0),p(1,0)),finish:line('finish',p(-100,0),p(-1,0)),targets:[{kind:'mark',mark:{id:'turn',position:p(0,0),radius:1,side}}]};
  const r=createRace(c);
  const run=(angles:number[],radius:number)=>{let s={...startRun(),status:'running' as const};for(let i=1;i<angles.length;i++){const q=(a:number)=>p(radius*Math.cos(a),sign*radius*Math.sin(a));s=r.step(s,boat(q(angles[i-1])),boat(q(angles[i])),[],.1) as typeof s;}return s;};
  for(const radius of [6,30,200])expect(run([-2,-1.5,-1,0,1,1.6,2],radius).nextTarget).toBe(1);
  expect(run([-2,-2.5,-3,-4,-5],30).nextTarget).toBe(0);
  expect(run([-2,-1,0,-1,-2,-1,0,1],30).nextTarget).toBe(0);
  expect(run([-2,-1,0,-1,-2,-1,0,1,2],30).nextTarget).toBe(1);
 });
 it('counts latched contact events as five seconds and keeps finished state fixed',()=>{
  const r=createRace(base),s=r.step({...r.start(),status:'running'},boat(p(0,10)),boat(p(0,11)),[{kind:'buoy',id:'a',time:1,impulse:1}],1);
  expect(s.penalties).toBe(5);expect(totalTime(s)).toBe(6);const done={...s,status:'finished' as const};expect(r.step(done,boat(p(0,10)),boat(p(0,11)),[],1)).toBe(done);
 });
});

it('coincident start and finish buoys are one physical obstacle, not two penalties',()=>{
 const obstacles=courseObstacles(courses[0]);expect(obstacles).toHaveLength(3);
});

it('instant restart keeps the fastest splits, including across an abandoned attempt',()=>{
 const race=createRace(base,[20],100),initial=race.start();
 const fresh=race.start({...initial,status:'finished',elapsed:90,splits:[18]});expect(fresh.bestTime).toBe(90);expect(fresh.bestSplits).toEqual([18]);
 const slower=race.start({...fresh,status:'finished',elapsed:95,splits:[17]});expect(slower.bestSplits).toEqual([18]);
 expect(race.start({...slower,status:'running',elapsed:10}).bestTime).toBe(90);
});
