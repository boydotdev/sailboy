// Independent audit, deliberately not using polarPoint/sailSteady's trim search.
// Run: node tools/accuracy.mjs > artifacts/accuracy.json
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const load = async p => (await runnerImport(resolve(p), { configFile: false, logLevel: 'silent' })).module;
const S = await load('src/sim/index.ts'), C = await load('src/core/index.ts'), W = await load('src/world/index.ts');
const d = Math.PI / 180, dt = 1 / 120, sim = S.createSim(), params = C.catalina25();
const env = kn => S.uniformEnvironment({ speed: kn * C.KNOT });
const run = (start, e, seconds, command, step = dt, watch = () => {}) => {
 let b = structuredClone(start);
 for (let i = 0; i < Math.round(seconds / step); i++) { b = sim.step(b, command(b, i, step), e, step); watch(b); }
 return b;
};
const pilot = (e, twa, step=dt) => b => S.crewFrame(b,e,{twa:twa*d,main:'best',jib:'best',heelLimit:28*d},step);
const settled = (kn,twa) => run(S.createBoat({heading:-twa*d,speed:2,windFrom:0}),env(kn),90,pilot(env(kn),twa));
const results = { polar: [], behaviours: {}, exploits: [], world: {} };
// Fixed trims, independently settled for 100 s. Search a coarse full two-sheet grid, then local
// 0.04 grid. Track controller compensates leeway; report measured track error, not just its target.
function fixed(kn,twa,main,jib,seconds=100) {
 const e=env(kn), h=-twa*d;
 let b=S.createBoat({heading:h,speed:2,windFrom:0,mainTrim:main,jibTrim:jib});
 if(twa===180) b.jibAngle=-b.boomAngle;
 let sum=0, count=0, north=0, east=0, integral=0;
 b=run(b,e,seconds,b=>{ const error=C.angleDifference(b.heading,h-b.leeway); integral=C.clamp(integral+error*dt*0.2,-0.6,0.6); return {...C.neutralFrame(),helm:C.clamp(S.helmToHeading(b,h-b.leeway)+integral,-1,1)}; },dt,b=>{
  if(b.time>seconds-20) {sum+=b.speed; north+=b.velocity.y; east+=b.velocity.x; count++;}
 });
 return { speed:sum/count/C.KNOT, main,jib,heel:Math.abs(b.heel)/d,leeway:Math.abs(b.leeway)/d,
  track:Math.abs(Math.atan2(east,north))/d,state:b };
}
for(const kn of [6,10,16]) for(const twa of [45,60,90,120,150,180]) {
 let best={speed:-Infinity};
 for(let i=0;i<=5;i++) for(let j=0;j<=5;j++) {const r=fixed(kn,twa,i/5,j/5); if(Math.abs(r.track-twa)<2&&r.speed>best.speed)best=r;}
 const m=best.main,j=best.jib;
 for(const dm of [-0.08,-0.04,0,0.04,0.08]) for(const dj of [-0.08,-0.04,0,0.04,0.08]) {
  const r=fixed(kn,twa,C.clamp(m+dm),C.clamp(j+dj));if(Math.abs(r.track-twa)<2&&r.speed>best.speed)best=r;
 }
 const {state,...point}=best;results.polar.push({kn,twa,...point});
}
for(const kn of [6,10,16]) {
 const e=env(kn), b=settled(kn,45), pinched=settled(kn,30), irons=settled(kn,0);
 results.behaviours['wind'+kn]={heel:Math.abs(b.heel)/d,leeway:Math.abs(b.leeway)/d,pinchRatio:pinched.speed/b.speed,ironsSurge:irons.surge/C.KNOT};
}
const e=env(10), start=settled(10,45);start.time=0;
let min=start.speed,turn=-1,recovered=-1;const m=S.startManeuver('tack',start,e);
run(start,e,30,b=>S.maneuverFrame(m,b,e,dt),dt,b=>{min=Math.min(min,b.speed);if(turn<0&&b.trueWindAngle< -39*d)turn=b.time;if(turn>0&&recovered<0&&b.speed>0.9*start.speed)recovered=b.time;});
results.behaviours.tack={turn,minRatio:min/start.speed,recovered};
const lazy=settled(4,45);lazy.time=0;const lm=S.startManeuver('tack',lazy,env(4),{helm:0.1});
const lb=run(lazy,env(4),40,b=>S.maneuverFrame(lm,b,env(4),dt));results.behaviours.lazyTack={twa:lb.trueWindAngle/d,speed:lb.speed/C.KNOT,phase:lm.phase};
let stern=0,out=-1;
const ib=run(S.createBoat({heading:0,speed:0,mainTrim:0.9,jibTrim:0.9}),e,60,b=>{
 if(out<0&&Math.abs(b.trueWindAngle)<50*d)return {...C.neutralFrame(),mainDelta:-b.mainTrim,helm:b.surge< -0.1?-1:0};
 if(out<0)out=b.time;return pilot(e,Math.sign(b.trueWindAngle)*50)(b);
},dt,b=>stern=Math.min(stern,b.surge));results.behaviours.ironsRecovery={stern:stern/C.KNOT,out,speed:ib.speed/C.KNOT};
const gust=S.uniformEnvironment({speed:10*C.KNOT,gusts:[{start:5,full:7,speed:18*C.KNOT}]});
for(const ease of [false,true]) {
 let heel=0,round=-1,headingError=0;
 run(start,gust,20,b=>({...C.neutralFrame(),helm:S.helmToHeading(b,start.heading),mainDelta:ease&&b.time>6?S.sheetToward(b.mainTrim,start.mainTrim/2,0.6,dt):0}),dt,b=>{
 heel=Math.max(heel,Math.abs(b.heel)/d);const err=Math.abs(C.angleDifference(start.heading,b.heading))/d;headingError=Math.max(headingError,err);if(round<0&&err>15)round=b.time;
 });results.behaviours['gust'+ease]={heel,round,headingError};
}
const beam=settled(10,90);beam.time=0;
for(const change of [-0.3,0,0.3,0.5]){
 const b=run({...beam,mainTrim:C.clamp(beam.mainTrim+change),jibTrim:C.clamp(beam.jibTrim+change)},e,100,b=>({...C.neutralFrame(),helm:S.helmToHeading(b,beam.heading)}));
 results.behaviours['trim'+change]=b.speed/C.KNOT;
}
let carried=0,accel=-1;
run(S.createBoat({heading:0,speed:5*C.KNOT,mainTrim:0,jibTrim:0}),e,90,b=>({...C.neutralFrame(),helm:S.helmToHeading(b,0)}),dt,b=>carried=Math.max(carried,b.position.y));
run(S.createBoat({heading:Math.PI/2,speed:0,mainTrim:0,jibTrim:0}),e,60,b=>S.crewFrame(b,e,{heading:Math.PI/2,main:b.surge<0.8?0:'best',jib:'best'},dt),dt,b=>{if(accel<0&&b.speed>0.9*beam.speed)accel=b.time;});
results.behaviours.way={carried,accel};
let quarter=-1,peak=0;const rstart=settled(8,90);rstart.time=0;
run(rstart,env(8),15,b=>({...pilot(env(8),90)(b),helm:1}),dt,b=>{peak=Math.max(peak,b.yawRate/d);if(quarter<0&&Math.abs(C.angleDifference(rstart.heading,b.heading))>90*d)quarter=b.speed/rstart.speed;});
const slow=run(S.createBoat({heading:0,speed:0.25,mainTrim:0,jibTrim:0}),env(0),5,()=>({...C.neutralFrame(),helm:1}));
results.behaviours.rudder={entry:rstart.speed/C.KNOT,peak,quarter,slowTurn:Math.abs(C.angleDifference(0,slow.heading))/d};
for(const sheetIn of [undefined,1]){
 const b=settled(16,160);b.time=0;const g=S.startManeuver('gybe',b,env(16),{sheetIn,helm:0.5});let impulse=0;
 const end=run(b,env(16),25,b=>S.maneuverFrame(g,b,env(16),dt),dt,b=>impulse=Math.max(impulse,b.gybeImpulse));
 results.behaviours['gybe'+sheetIn]={impulse,boomBefore:b.boomAngle/d,boomAfter:end.boomAngle/d};
}
// Equal elapsed time and mean trim; compare distance along commanded heading, not a transient peak.
for(const twa of [45,90,150]) for(const hz of [0.25,1,3]) for(const kind of ['helm','main','jib']) {
 const initial=settled(10,twa);initial.time=0;const heading=initial.heading;
 const control=(b,i,step)=>({...C.neutralFrame(),helm:S.helmToHeading(b,heading)+(kind==='helm'?0.3*Math.sin(2*Math.PI*hz*b.time):0),mainDelta:kind==='main'?C.clamp(initial.mainTrim+0.12*Math.sin(2*Math.PI*hz*b.time))-b.mainTrim:0,jibDelta:kind==='jib'?C.clamp(initial.jibTrim+0.12*Math.sin(2*Math.PI*hz*b.time))-b.jibTrim:0});
 const moving=run(initial,e,120,control),base=run(initial,e,120,b=>({...C.neutralFrame(),helm:S.helmToHeading(b,heading)}));
 const progress=b=>(b.position.x-initial.position.x)*Math.sin(heading)+(b.position.y-initial.position.y)*Math.cos(heading);
 results.exploits.push({twa,hz,kind,ratio:progress(moving)/progress(base)});
}
const zero=run(S.createBoat({speed:0}),env(0),120,(b,i)=>({...C.neutralFrame(),helm:Math.sin(i/10),mainDelta:0.02*Math.cos(i/10)}));results.behaviours.noWind={speed:zero.speed,distance:Math.hypot(zero.position.x,zero.position.y)};
const script=(b,i,step)=>S.crewFrame(b,env(12),{twa:(45-90*(0.5-0.5*Math.cos(Math.min(1,Math.max(0,(i*step-20)/10))*Math.PI)))*d,main:'best',jib:'best'},step);
const a=run(S.createBoat({heading:-45*d,speed:2.4}),env(12),50,script),b=run(S.createBoat({heading:-45*d,speed:2.4}),env(12),50,script,1/240);
results.behaviours.steps={speedFraction:Math.abs(a.speed-b.speed)/a.speed,heading:Math.abs(C.angleDifference(a.heading,b.heading))/d,distance:Math.hypot(a.position.x-b.position.x,a.position.y-b.position.y)};
const log=Array.from({length:12000},(_,i)=>({...C.neutralFrame(),helm:0.6*Math.sin(i/90),mainDelta:0.003*Math.sin(i/41),jibDelta:0.003*Math.cos(i/71)}));
const replay=()=>log.reduce((b,f)=>sim.step(b,f,W.createEnvironment(42),dt),S.createBoat({position:{x:0,y:1700},heading:-1}));
results.behaviours.replay=[C.stateHash(replay()),C.stateHash(replay())];
const extremes=[];
for(const wind of [0,40,80])for(const speed of [-10,0,10,20])for(const heel of [-80,0,80]) {
 const b=run({...S.createBoat({heading:-1,speed,mainTrim:1,jibTrim:1}),heel:heel*d,heelRate:1},env(wind),30,(b,i)=>({...C.neutralFrame(),helm:i%1200<600?1:-1}));
 extremes.push({wind,speed,heel,finite:[b.speed,b.heel,b.yawRate,b.position.x,b.position.y].every(Number.isFinite),endSpeed:b.speed,endHeel:b.heel/d});
}results.behaviours.extremes=extremes;
// Wind bounds, advection and shadow measured off the coast over 1 h.
const w=W.createWind(2919);let low=Infinity,high=0,shiftLow=0,shiftHigh=0,sum=0,n=0,advectError=0;
for(let t=0;t<3600;t+=1){const s=w.sample(0,1700,t);low=Math.min(low,s.gust);high=Math.max(high,s.gust);shiftLow=Math.min(shiftLow,s.shift/d);shiftHigh=Math.max(shiftHigh,s.shift/d);sum+=s.gust;n++;const moved=w.sample(0,1700-s.baseSpeed*0.7*10,t+10);advectError=Math.max(advectError,Math.abs(moved.gust-s.gust));}
results.world.wind={low,high,mean:sum/n,shiftLow,shiftHigh,advectError,shadow:[-205,-350,-800,-1800].map(y=>({y,shadow:w.sample(0,y,0).shadow})),windward:w.sample(0,600,0).shadow};
// Real boat in real wind. Tack early using a look-ahead margin for inertia and bow length.
let boat=S.createBoat({position:{x:250,y:-190},heading:-45*d,speed:2.3}),side=1,tacks=0,minShore=Infinity,grounded=0,path=[];
const world=W.createEnvironment(2919);
for(let i=0;i<120*1200&&boat.position.y<410;i++){
 const v=boat.velocity.x,lead=boat.position.x+v*10;
 if(side===1&&lead<225){side=-1;tacks++;}else if(side===-1&&lead>275){side=1;tacks++;}
 boat=sim.step(boat,S.crewFrame(boat,world,{twa:side*47*d,main:'best',jib:'best',heelLimit:28*d},dt),world,dt);
 minShore=Math.min(minShore,world.shoreDistance(boat.position.x,boat.position.y));grounded+=Number(boat.grounded);if(i%120===0)path.push({...boat.position});
}
results.world.narrows={time:boat.time,position:boat.position,tacks,minShore,grounded,path};
let minWind=Infinity,maxWind=0;boat=S.createBoat({position:{x:-350,y:-350},heading:Math.PI/2,speed:2.3,windFrom:0});path=[];
for(let i=0;i<120*600&&boat.position.x<650;i++){
 boat=sim.step(boat,S.crewFrame(boat,world,{heading:Math.PI/2,main:'best',jib:'best'},dt),world,dt);
 const speed=Math.hypot(...Object.values(world.wind(boat.position.x,boat.position.y,boat.time)));minWind=Math.min(minWind,speed);maxWind=Math.max(maxWind,speed);if(i%120===0)path.push({...boat.position});
}
results.world.lee={time:boat.time,position:boat.position,minWind:minWind/C.KNOT,maxWind:maxWind/C.KNOT,path};
console.log(JSON.stringify(results,null,2));
