import type { BoatParams, BoatState, Vec2, WorldResponse } from '../core';
import { seaRadius, dock } from './chart';
import { depth, shoreDistance, shoreNormal } from './terrain';
/** Keel on sand, kinetic friction coefficient (wet sand on painted lead/GRP, about 0.4–0.6). */
export const SAND_FRICTION=0.5;
export interface CircleObstacle { id: string; position: Vec2; radius: number }
export interface ContactEvent { kind: 'grounding' | 'shore' | 'buoy'; id: string; /** Approach impulse kg m/s; edge-detect for sound/penalties. */ impulse: number }
export interface ContactResponse extends WorldResponse { events: ContactEvent[] }
export function contactResponse(boat:BoatState,params:BoatParams,dt:number,obstacles:readonly CircleObstacle[]):ContactResponse {
 const force={x:0,y:0},events:ContactEvent[]=[]; let grounded=false,yawMoment=0,impulse=0;
 const step=Math.max(dt,1/1200),v=boat.velocity;
 // Stop inward motion before contact; spring only resolves any existing overlap. Never alters pose.
 function contact(gap:number,n:Vec2,id:string,kind:ContactEvent['kind'],arm:Vec2={x:0,y:0}) {
  const vn=(v.x+boat.yawRate*arm.y)*n.x+(v.y-boat.yawRate*arm.x)*n.y;
  const allowed=Math.sqrt(Math.max(0,2*3*gap));
  let acceleration=Math.max(0,(-vn-allowed)/step);
  if(gap<0) acceleration+=Math.min(12,-gap*18);
  if(acceleration===0) return 0;
  const f=Math.min(acceleration,Math.max(0,-vn)/step+12)*params.mass;
  force.x+=n.x*f;force.y+=n.y*f; yawMoment+=arm.y*n.x*f-arm.x*n.y*f;
  if(gap<0.35 && vn< -0.15) { const j=-vn*params.mass;impulse=Math.max(impulse,j);events.push({kind,id,impulse:j}); }
  return f;
 }
 const fwd={x:Math.sin(boat.heading),y:Math.cos(boat.heading)};
 const radius=params.beam/2+0.8; // conservative field error guard; physical hull remains 7.62 x 2.44 m
 for(const offset of [-1,0,1]) {
  const arm={x:fwd.x*offset*(params.length/2-params.beam/2),y:fwd.y*offset*(params.length/2-params.beam/2)};
  const x=boat.position.x+arm.x,y=boat.position.y+arm.y;
  contact(shoreDistance(x,y)-radius,shoreNormal(x,y),'coast','shore',arm);
  for(const o of obstacles) { const dx=x-o.position.x,dy=y-o.position.y,l=Math.hypot(dx,dy)||1;
   contact(l-o.radius-params.beam/2,{x:dx/l,y:dy/l},o.id,'buoy',arm); }
  const qy=Math.max(dock.to.y,Math.min(dock.from.y,y));
  const dx=x-dock.from.x,dy=y-qy,l=Math.hypot(dx,dy)||1;
  contact(l-dock.width/2-params.beam/2,{x:dx/l,y:dy/l},'dock','shore',arm);
 }
 const x=boat.position.x,y=boat.position.y,z=depth(x,y);
 if(z<params.draft+0.6) {
  const gx=(depth(x+0.5,y)-depth(x-0.5,y)),gy=(depth(x,y+0.5)-depth(x,y-0.5)),slope=Math.hypot(gx,gy);
  const n=slope>0.0001?{x:gx/slope,y:gy/slope}:shoreNormal(x,y);
  const gap=(z-params.draft)/Math.max(0.02,slope);
  const bearing=contact(gap,n,'keel','grounding');grounded=z<=params.draft+0.02;
  if(grounded && bearing>0) {
   // Sand friction on the keel: Coulomb, MU times the force the bottom bears (task 2922). Driven
   // onto the bar it holds her; sailing off toward deep water the bottom bears nothing and lets go.
   const vn=v.x*n.x+v.y*n.y,tx=v.x-vn*n.x,ty=v.y-vn*n.y,vt=Math.hypot(tx,ty);
   if(vt>1e-9) { const friction=Math.min(SAND_FRICTION*bearing,params.mass*vt/step); force.x-=tx/vt*friction;force.y-=ty/vt*friction; }
  }
 }
 const range=Math.hypot(x,y);
 if(range>seaRadius) {
  const n={x:-x/range,y:-y/range},outward=Math.max(0,-v.x*n.x-v.y*n.y);
  const f=params.mass*(Math.min(0.8,(range-seaRadius)*0.004)+outward*0.15);
  force.x+=n.x*f;force.y+=n.y*f;
  // Compass clockwise torque toward centre, bounded and damped.
  const error=Math.atan2(Math.sin(Math.atan2(n.x,n.y)-boat.heading),Math.cos(Math.atan2(n.x,n.y)-boat.heading));
  yawMoment+=params.mass*(error*0.3-boat.yawRate)*Math.min(1,(range-seaRadius)/200);
 }
 return {force,yawMoment,grounded,collisionImpulse:impulse,events};
}
