import { describe,it,expect } from 'vitest';
import { anchors,islands,coastDistance,depth,shoreDistance,createEnvironment,createWind } from '../../../src/world';
import { catalina25 } from '../../../src/core';
import { createBoat } from '../../../src/sim';
describe('authored chart',()=>{
 it('keeps a 90–120 m channel along all 600 m, a 110 m Sisters gap and seven small Crumbs',()=>{
  const home=islands[0],east=islands[1];
  for(let y=-200;y<=400;y+=5){let left=250,right=250;while(coastDistance(left,y,home)>0)left-=0.5;while(coastDistance(right,y,east)>0)right+=0.5;expect(right-left).toBeGreaterThanOrEqual(90);expect(right-left).toBeLessThanOrEqual(120);}
  for(let y=345;y<=415;y+=5){expect(coastDistance(-780,y,islands[2])).toBeCloseTo(55,5);expect(coastDistance(-780,y,islands[3])).toBeCloseTo(55,5);}
  const crumbs=islands.filter(i=>i.id.startsWith('crumb'));expect(crumbs).toHaveLength(7);for(const i of crumbs){const width=Math.max(...i.outline.map(p=>p.x))-Math.min(...i.outline.map(p=>p.x));expect(width).toBeGreaterThanOrEqual(15);expect(width).toBeLessThanOrEqual(40);}
 });
 it('puts every anchor in navigable water with its advertised clearance; clear windward rectangle is 1.5 km long',()=>{
  for(const p of Object.values(anchors))for(let a=0;a<Math.PI*2;a+=Math.PI/16){const x=p.x+Math.cos(a)*p.clearance,y=p.y+Math.sin(a)*p.clearance;expect(shoreDistance(x,y)).toBeGreaterThan(5);expect(depth(x,y)).toBeGreaterThan(1.52);}
  for(let y=700;y<=2200;y+=25)for(let x=-600;x<=600;x+=25)expect(depth(x,y)).toBeGreaterThan(10);
 });
 it('has continuous distance and shelf depths across field cells and outer edges',()=>{
  for(let x=-1620;x<1620;x+=7.13)for(const y of [-760,-200,380,1600]){expect(Math.abs(shoreDistance(x+0.01,y)-shoreDistance(x,y))).toBeLessThan(0.016);expect(Math.abs(depth(x+0.01,y)-depth(x,y))).toBeLessThan(0.02);}
  expect(depth(770,-840)).toBeLessThan(4);expect(depth(770,-1100)).toBeGreaterThan(10);
 });
});
describe('wind',()=>{
 it('is pure, seed-dependent, preset-scaled, continuous and bounded over an hour',()=>{
  const a=createWind(2919),b=createWind(2919),c=createWind(20);let low=Infinity,high=0,shiftLow=0,shiftHigh=0;
  for(let t=0;t<3600;t+=0.7){const s=a.sample(0,1700,t);expect(s).toEqual(b.sample(0,1700,t));low=Math.min(low,s.gust);high=Math.max(high,s.gust);shiftLow=Math.min(shiftLow,s.shift);shiftHigh=Math.max(shiftHigh,s.shift);expect(s.gust).toBeGreaterThanOrEqual(0.7);expect(s.gust).toBeLessThanOrEqual(1.5);expect(Math.abs(s.shift)).toBeLessThanOrEqual(Math.PI/18);}
  expect(low).toBeLessThan(0.82);expect(high).toBeGreaterThan(1.35);expect(shiftLow).toBeLessThan(-0.12);expect(shiftHigh).toBeGreaterThan(0.12);
  expect(a.wind(0,1700,100)).not.toEqual(c.wind(0,1700,100));
  for(const [preset,knots]of [['light',6],['moderate',10],['fresh',15]]as const)expect(createWind(1,{preset}).sample(0,1700,0).baseSpeed).toBeCloseTo(knots*0.514444,5);
  const s=a.wind(80,1700,100),next=a.wind(80.001,1700,100.001);expect(Math.hypot(s.x-next.x,s.y-next.y)).toBeLessThan(0.01);
 });
 it('casts a lee shadow with no windward shadow, and a modest channel jet',()=>{
  const w=createWind(2919);expect(w.sample(0,-350,0).shadow).toBeLessThan(0.65);expect(w.sample(0,600,0).shadow).toBe(1);expect(w.sample(anchors.harbourStart.x,anchors.harbourStart.y,0).shadow).toBeLessThan(0.65);expect(w.sample(250,100,0).squeeze).toBeGreaterThan(1.08);
  const puff=w.sample(0,1700,0);const carried=w.sample(0,1700-puff.baseSpeed*0.7*10,10);expect(carried.gust).toBeCloseTo(puff.gust,10);
 });
});
describe('force-only contacts',()=>{
 it('stops an inward-driven keel on the sandy shelf and permits backing off',()=>{
  const env=createEnvironment(),p=catalina25(),b=createBoat(),dt=1/120;b.position={x:770,y:-900};b.velocity={x:0,y:3};b.heading=0;
  let thump=false,minDepth=Infinity;
  for(let i=0;i<6000;i++){const r=env.response(b,p,dt);thump ||= r.events.some(e=>e.kind==='grounding');b.velocity.y+=(r.force.y/p.mass+0.15)*dt;b.position.y+=b.velocity.y*dt;minDepth=Math.min(minDepth,depth(b.position.x,b.position.y));}
  expect(minDepth).toBeGreaterThan(p.draft-0.1);expect(Math.abs(b.velocity.y)).toBeLessThan(0.1);expect(thump).toBe(true);
  const stopped=b.position.y;for(let i=0;i<1200;i++){const r=env.response(b,p,dt);b.velocity.y+=(r.force.y/p.mass-0.25)*dt;b.position.y+=b.velocity.y*dt;}
  expect(b.position.y).toBeLessThan(stopped-8);expect(env.response(b,p,dt).grounded).toBe(false);
 });
 it('keeps a driven hull outside steep rock and reports buoy nudges without mutating state',()=>{
  const p=catalina25(),b=createBoat(),dt=1/120;b.position={x:1250,y:210};b.velocity={x:0,y:-3};b.heading=Math.PI;
  const env=createEnvironment();for(let i=0;i<6000;i++){const r=env.response(b,p,dt);b.velocity.y+=(r.force.y/p.mass-0.15)*dt;b.position.y+=b.velocity.y*dt;expect(shoreDistance(b.position.x,b.position.y-p.length/2)).toBeGreaterThan(0);}
  b.position={x:0,y:1002};b.velocity={x:0,y:-2};b.heading=Math.PI/2;
  const buoy=createEnvironment(1,{obstacles:[{id:'mark',position:{x:0,y:1000},radius:1}]});const copy=structuredClone(b),r=buoy.response(b,p,dt);expect(b).toEqual(copy);expect(r.force.y).toBeGreaterThan(0);expect(r.events.some(e=>e.kind==='buoy'&&e.id==='mark')).toBe(true);
  b.position={x:0,y:4200};b.velocity={x:0,y:2};b.heading=0;expect(env.response(b,p,dt).force.y).toBeLessThan(0);
 });
});
