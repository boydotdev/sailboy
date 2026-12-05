import { runnerImport } from 'vite';import {resolve} from 'node:path';
const load=async p=>(await runnerImport(resolve(p),{configFile:false,logLevel:'silent'})).module;
const S=await load('src/sim/index.ts'),C=await load('src/core/index.ts'),W=await load('src/world/index.ts'),T=await load('src/sim/tables.ts');
const dt=1/120,d=Math.PI/180,sim=S.createSim(),env=W.createEnvironment(2919),params=C.catalina25();
function run(start,environment,seconds,control,watch=()=>{}){let b=start;for(let i=0;i<seconds*120;i++){b=sim.step(b,control(b,i),environment,dt);watch(b);}return b;}
const results={};
// A real headwind supplies the sternway to leave the shelf, without changing the boat state.
let contactCount=0,shallow=Infinity;
const recoveryWorld={...env,wind:()=>({x:0,y:-10*C.KNOT})};
const recovered=run(S.createBoat({position:{x:770,y:-840},heading:0,speed:2.5,mainTrim:0,jibTrim:0}),recoveryWorld,120,()=>C.neutralFrame(),b=>{contactCount+=Number(b.grounded);shallow=Math.min(shallow,env.depth(b.position.x,b.position.y));});
results.windBackoff={contactCount,shallow,end:recovered.position,depth:env.depth(recovered.position.x,recovered.position.y),grounded:recovered.grounded};
// Heading-based no-go versus actual course made good (the supplied polar is track-based).
for(const kn of [6,10,16])for(const twa of [0,18,30,45]){
 const e=S.uniformEnvironment({speed:kn*C.KNOT});const b=run(S.createBoat({heading:-twa*d,speed:2}),e,120,b=>S.crewFrame(b,e,{twa:twa*d,main:'best',jib:'best',sheetRate:5},dt));
 results[`noGo${kn}/${twa}`]={speed:b.speed/C.KNOT,surge:b.surge/C.KNOT,heading:Math.abs(C.angleDifference(0,b.heading))/d,track:Math.abs(Math.atan2(b.velocity.x,b.velocity.y))/d,vmg:b.velocity.y/C.KNOT};
}
// Force and moment check with realistic inertias/added mass and sail forces, not a point mass.
let minDepth=Infinity,grounded=false;
const water={...env,wind:()=>({x:0,y:0})};
let b=run(S.createBoat({position:{x:770,y:-840},heading:0,speed:2,mainTrim:0,jibTrim:0}),water,60,()=>C.neutralFrame(),b=>{minDepth=Math.min(minDepth,env.depth(b.position.x,b.position.y));grounded ||= b.grounded;});
const stopped={...b.position},before=env.depth(b.position.x,b.position.y);
b={...b,surge:-0.7,sway:0,velocity:{x:0,y:-0.7}};b=run(b,water,30,()=>C.neutralFrame());results.grounding={minDepth,grounded,stopped,end:b.position,depthBefore:before,depthAfter:env.depth(b.position.x,b.position.y),released:!b.grounded};
for(const bearing of [0,90,180,270]){
 const h=bearing*d;let maxRadius=0,minRadius=Infinity;
 const b=run(S.createBoat({position:{x:4100*Math.sin(h),y:4100*Math.cos(h)},heading:h,speed:3,mainTrim:0,jibTrim:0}),water,600,()=>C.neutralFrame(),b=>{const r=Math.hypot(b.position.x,b.position.y);maxRadius=Math.max(maxRadius,r);minRadius=Math.min(minRadius,r);});
 results['edge'+bearing]={maxRadius,minRadius,endRadius:Math.hypot(b.position.x,b.position.y),speed:b.speed/C.KNOT};
}
// Mirror with dynamic trim and wind reflected too (not just a northerly).
let a=S.createBoat({position:{x:0,y:1700},heading:0.9,speed:2,windFrom:0}),b2=S.createBoat({position:{x:0,y:1700},heading:-0.9,speed:2,windFrom:0});
const mirrorEnv={...env,wind:(x,y,t)=>{const w=env.wind(-x,y,t);return {x:-w.x,y:w.y};},response:(b,p,step)=>{const mirror={...b,position:{x:-b.position.x,y:b.position.y},heading:-b.heading,velocity:{x:-b.velocity.x,y:b.velocity.y},yawRate:-b.yawRate};const r=env.response(mirror,p,step);return {...r,force:{x:-r.force.x,y:r.force.y},yawMoment:-r.yawMoment};}};
for(let i=0;i<12000;i++){const f={...C.neutralFrame(),helm:0.5*Math.sin(i/100),mainDelta:0.002*Math.sin(i/40),jibDelta:0.002*Math.cos(i/70)};a=sim.step(a,f,env,dt);b2=sim.step(b2,{...f,helm:-f.helm},mirrorEnv,dt);}
results.mirror={position:Math.hypot(a.position.x+b2.position.x,a.position.y-b2.position.y),speed:a.speed-b2.speed,heel:a.heel+b2.heel,yaw:a.yawRate+b2.yawRate};
results.righting=[0,30,150,180,210,360,390,750].map(x=>({degrees:x,gz:T.gzOverGm(x*d)}));
console.log(JSON.stringify(results,null,2));
