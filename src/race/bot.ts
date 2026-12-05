import type { BoatState, Environment, Vec2 } from '../core';
import { angleDifference, clamp, FIXED_DT, defaultSettings } from '../core';
import { crewFrame, windFromAt } from '../sim';
import { createSession } from '../game/session';
import type { TrialCourse } from './courses';
import { createRace } from './rules';
import { add, sub, mul, unit, norm, dot, mid, center, rounding } from './geometry';
export interface PilotPoint { position:Vec2; target:number }
/** Clearance arcs are navigation advice only; the independent race rules decide passage. */
export function pilotRoute(c:TrialCourse):PilotPoint[] {
 const route:PilotPoint[]=[{position:add(mid(c.start.a,c.start.b),mul(c.start.normal,18)),target:-1}];
 c.targets.forEach((t,i)=>{
  const p=center(t),prev=i?center(c.targets[i-1]):mid(c.start.a,c.start.b),next=i+1<c.targets.length?center(c.targets[i+1]):mid(c.finish.a,c.finish.b);
  if(t.kind==='gate') {const e=sub(t.gate.starboard,t.gate.port),n=unit({x:-e.y,y:e.x});route.push({position:add(p,mul(n,-18)),target:i},{position:add(p,mul(n,18)),target:i});}
  else {const g=rounding(prev,p,next,t.mark.side),start=Math.atan2(g.entry.y,g.entry.x),count=Math.ceil(g.sweep/(Math.PI/6));
   for(let j=0;j<=count+1;j++){const a=start+g.sign*g.sweep*j/count;route.push({position:add(p,{x:Math.cos(a)*28,y:Math.sin(a)*28}),target:i});}
  }
 });
 route.push({position:add(mid(c.finish.a,c.finish.b),mul(c.finish.normal,25)),target:c.targets.length});return route;
}
export interface PilotState { waypoint:number; tack:number; changed:number; integral:number }
export const startPilot=():PilotState=>({waypoint:0,tack:1,changed:-100,integral:0});
export function pilotStep(c:TrialCourse,route:readonly PilotPoint[],state:PilotState,b:BoatState,env:Environment,nextTarget?:number) {
 let s={...state};
 while(s.waypoint<route.length-1){
 const q=route[s.waypoint].position,prev=s.waypoint?route[s.waypoint-1].position:c.spawn.position;
 const delta=sub(b.position,q),leg=unit(sub(q,prev));
 if(norm(delta)<10||(dot(delta,leg)>0&&Math.abs(delta.x*leg.y-delta.y*leg.x)<14))s.waypoint++;else break;
 }
 if(nextTarget!==undefined&&route[s.waypoint].target>nextTarget){const index=route.findIndex(p=>p.target===nextTarget);if(index>=0)s.waypoint=index;}
 const goal=route[s.waypoint].position,d=sub(goal,b.position),bearing=Math.atan2(d.x,d.y),wind=windFromAt(b,env),rel=angleDifference(wind,bearing);
 let heading=bearing-b.leeway;
 const upwind=Math.abs(rel)<0.87,downwind=Math.abs(rel)>2.85&&norm(d)>90;
 if(upwind||downwind){
  const angle=upwind?0.79:2.65,axis={x:Math.cos(wind),y:-Math.sin(wind)},across=dot(d,axis);
  // Hold a tack until a layline or the corridor edge; hysteresis prevents wind-shift chatter.
  const desired=Math.sign(across)||s.tack;
  if(b.time-s.changed>8&&(Math.abs(across)>c.tackWidth||Math.abs(rel)>(upwind?0.68:3.0))&&desired!==s.tack){s.tack=desired;s.changed=b.time;s.integral=0;}
  heading=wind+s.tack*angle-b.leeway;
 }
 // Look ahead through the actual keel chart. Choose the closest safe sailing heading.
 const safe=(h:number)=>{for(const distance of [12,25,45]){const x=b.position.x+Math.sin(h)*distance,y=b.position.y+Math.cos(h)*distance;if(env.depth(x,y)<2.3||env.shoreDistance(x,y)<9)return false;}return true;};
 if(!safe(heading)) {
  let best=Infinity,choice=heading;
  for(let i=-12;i<=12;i++){const h=heading+i*Math.PI/12,wa=Math.abs(angleDifference(wind,h));if(wa<0.65||!safe(h))continue;
   const score=Math.abs(angleDifference(bearing,h))+0.15*Math.abs(angleDifference(b.heading,h));if(score<best){best=score;choice=h;}}
  heading=choice;s.tack=Math.sign(angleDifference(wind,heading))||s.tack;
 }
 const error=angleDifference(b.heading,heading);s.integral=clamp(s.integral+0.2*error*FIXED_DT,-0.5,0.5);
 const frame=crewFrame(b,env,{heading,main:b.surge<0.8?0.15:'best',jib:'best',heelLimit:25*Math.PI/180},FIXED_DT);
 frame.helm=clamp(frame.helm+s.integral,-1,1);
 return {state:s,frame};
}
export function sailCourse(c:TrialCourse,limit=c.id==='grand-tour'?4800:1200) {
 const session=createSession({settings:{...defaultSettings,sheets:'scoop'},mode:{kind:'trial',race:createRace(c)}}),route=pilotRoute(c);
 let pilot=startPilot(),minimumDepth=Infinity,groundings=0;const track:number[][]=[];
 for(let i=0;i<limit*120&&session.run?.status!=='finished';i++){
  const p=pilotStep(c,route,pilot,session.boat,session.environment,session.run?.nextTarget);pilot=p.state;session.step(p.frame);
  if(session.boat.grounded)groundings++;minimumDepth=Math.min(minimumDepth,session.environment.depth(session.boat.position.x,session.boat.position.y));
  if(i%120===0)track.push([session.boat.position.x,session.boat.position.y]);
  session.drain();
 }
 return {run:session.run!,boat:session.boat,pilot,minimumDepth,groundings,track,hash:session.hash()};
}
