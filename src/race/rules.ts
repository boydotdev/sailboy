import type { BoatState, Course, RunState, Vec2 } from '../core';
import { KNOT } from '../core';
import type { RaceModule, GameEvent } from '../game/types';
import { createEnvironment } from '../world';
import { polarSpeed } from '../sim';
import polar from './polar.json';
import { add, mul, mid, center, sub, dot, cross, bow, crossing, gateLine, rounding } from './geometry';
export const PHYSICS_VERSION='c25-audit-2922-race-1';
export function startRun():RunState {return {status:'ready',nextTarget:0,elapsed:0,splits:[],penalties:0,topSpeed:0,tacks:0,gybes:0,potentialSpeedSum:0,samples:0,speedSum:0,splitDeltas:[],ghostTrack:[],nextGhostAt:0};}
export function courseObstacles(c:Course) {return [
 ...[c.start,c.finish].flatMap(l=>[{id:l.id+'-port',position:l.a,radius:1},{id:l.id+'-starboard',position:l.b,radius:1}]),
 ...c.targets.flatMap(t=>t.kind==='mark'?[{id:t.mark.id,position:t.mark.position,radius:t.mark.radius}]:[{id:t.gate.id+'-port',position:t.gate.port,radius:1},{id:t.gate.id+'-starboard',position:t.gate.starboard,radius:1}])].filter((b,i,all)=>all.findIndex(a=>a.position.x===b.position.x&&a.position.y===b.position.y&&a.radius===b.radius)===i);}
/** Net swept angle about a mark is the taut-string rule. Backtracking unwinds progress. The
 * incoming ray arms it, the outgoing ray releases it, with no arbitrary proximity circle. */
function roundMark(c:Course,r:RunState,a:Vec2,b:Vec2) {
 const i=r.nextTarget,t=c.targets[i];if(t.kind!=='mark')return {done:false,rounding:r.rounding};
 const m=t.mark.position,prev=i?center(c.targets[i-1]):mid(c.start.a,c.start.b),next=i+1<c.targets.length?center(c.targets[i+1]):mid(c.finish.a,c.finish.b);
 const g=rounding(prev,m,next,t.mark.side),u=sub(a,m),v=sub(b,m);
 const initial=g.sign*Math.atan2(cross(g.entry,u),dot(g.entry,u));
 const old=r.rounding?.target===i?r.rounding:{target:i,angle:initial,armed:Math.abs(initial)<Math.PI/2};
 // A segment through the buoy cannot supply a half-circle of free rounding credit.
 const e=sub(b,a),f=Math.max(0,Math.min(1,-dot(u,e)/(dot(e,e)||1))),closest=add(u,mul(e,f));
 if(dot(closest,closest)<t.mark.radius*t.mark.radius)return {done:false,rounding:{target:i,angle:initial,armed:false}};
 const angle=old.angle+g.sign*Math.atan2(cross(u,v),dot(u,v));
 const armed=old.armed||(old.angle<=0&&angle>=0);
 const done=armed&&old.angle<g.sweep&&angle>=g.sweep;
 return {done,fraction:done?Math.max(0,Math.min(1,-cross(g.exit,u)/(cross(g.exit,e)||1))):undefined,rounding:{target:i,angle,armed}};
}
export function createRace(course:Course,bestSplits:readonly number[]=[],bestTime?:number):RaceModule {
 const env=createEnvironment(course.seed,{preset:course.windPreset,direction:course.windDirection});
 return {course,obstacles:courseObstacles(course),start(previous?:RunState){
  const time=previous?.bestTime??bestTime,splits=previous?.bestSplits??bestSplits;
  const improved=previous?.status==='finished'&&totalTime(previous)<(time??Infinity);
  return {...startRun(),bestTime:improved?totalTime(previous!):time,bestSplits:[...(improved?previous!.splits:splits)]};
 },
 step(run:RunState,previous:BoatState,current:BoatState,events:readonly GameEvent[],dt:number):RunState {
  if(run.status==='finished')return run;
  let r={...run},a=bow(previous),b=bow(current),active=dt;
  if(r.status==='ready') {const f=crossing(a,b,course.start);if(f===undefined)return r;r.status='running';r.startedAt=previous.time+dt*f;active=dt*(1-f);a=add(a,mul(sub(b,a),f));}
  let cursor=r.elapsed,remaining=active;r.elapsed+=active;
  r.penalties+=events.filter(e=>e.kind==='buoy').length*5;
  r.tacks+=events.filter(e=>e.kind==='tack').length;r.gybes+=events.filter(e=>e.kind==='gybe').length;
  r.topSpeed=Math.max(r.topSpeed,current.speed);
  const wind=env.wind(current.position.x,current.position.y,current.time),track=Math.atan2(current.velocity.x,current.velocity.y),from=Math.atan2(-wind.x,-wind.y);
  const potential=polarSpeed(polar,Math.hypot(wind.x,wind.y)/KNOT,(from-track)*180/Math.PI)*KNOT;
  r.potentialSpeedSum+=potential*active;r.speedSum=(r.speedSum??0)+current.speed*active;r.samples++;
  // Consume ordered gates in one swept step; a missed target always blocks subsequent ones.
  for(let limit=0;limit<=course.targets.length;limit++) {
   const t=course.targets[r.nextTarget];
   if(!t) {const f=crossing(a,b,course.finish);if(f!==undefined){r.elapsed=cursor+remaining*f;r.status='finished';}break;}
   let f:number|undefined;
   if(t.kind==='gate')f=crossing(a,b,gateLine(t));
   else {const rounded=roundMark(course,r,a,b);r.rounding=rounded.rounding;if(rounded.done)f=rounded.fraction;}
   if(f===undefined)break;
   const split=cursor+remaining*f+r.penalties;
   r.splits=[...r.splits,split];r.splitDeltas=[...(r.splitDeltas??[]),split-((r.bestSplits??bestSplits)[r.nextTarget]??split)];r.nextTarget++;r.rounding=undefined;
   a=add(a,mul(sub(b,a),f));cursor+=remaining*f;remaining*=1-f;if(f===1)break;
  }
  const unused=active-(r.elapsed-run.elapsed);r.potentialSpeedSum-=potential*unused;r.speedSum-=current.speed*unused;
  if(r.elapsed>=(r.nextGhostAt??0)||r.status==='finished') {
   const pose=[r.elapsed,current.position.x,current.position.y,current.heading,current.heel,current.boomAngle,current.jibAngle].map((x,i)=>Math.round(x*(i<3?100:10000))/(i<3?100:10000));
   const track=r.ghostTrack??[];r.ghostTrack=[...(track.at(-1)?.[0]===pose[0]?track.slice(0,-1):track),pose];
   r.nextGhostAt=r.elapsed+0.5;
  }
  return r;
 }};
}
export const totalTime=(r:RunState)=>r.elapsed+r.penalties;
export function medal(c:Course,time:number):'gold'|'silver'|'bronze'|undefined {return (['gold','silver','bronze'] as const).find(m=>time<=c.medalTimes[m]);}
export const potentialShare=(r:RunState)=>r.potentialSpeedSum>0?(r.speedSum??0)/r.potentialSpeedSum:0;
export function result(c:Course,r:RunState){return {time:totalTime(r),splits:r.splits,splitDeltas:r.splitDeltas,penalties:r.penalties,medal:medal(c,totalTime(r)),topSpeed:r.topSpeed,tacks:r.tacks,gybes:r.gybes,potentialShare:potentialShare(r)};}
