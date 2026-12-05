import type { Scene } from '../core';

/** Browser-only synthesis. No audio state enters the simulation or replay. */
export function createAudio() {
 let ctx:AudioContext|undefined,master:GainNode|undefined;
 let wind:GainNode,water:GainNode,flog:GainNode,windFilter:BiquadFilterNode,waterFilter:BiquadFilterNode,whistle:GainNode,whistleFilter:BiquadFilterNode;
 let previous:Scene|undefined, nextGull=30, disposed=false;
 const sources:AudioScheduledSourceNode[]=[];
 /** A looping noise bed. `brown` integrates white noise (a soft roar, no hiss); its drift is removed so the loop has no seam. */
 function noise(frequency:number,{brown=false,type='bandpass' as BiquadFilterType,q=.6,seconds=2}={}){
  const buffer=ctx!.createBuffer(1,ctx!.sampleRate*seconds,ctx!.sampleRate),data=buffer.getChannelData(0);
  let seed=2925,acc=0;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/2147483648-1;if(brown){acc=acc*.998+white*.06;data[i]=acc;}else data[i]=white;}
  if(brown){const n=data.length,drift=data[n-1]-data[0];let peak=0;for(let i=0;i<n;i++){data[i]-=drift*i/n;peak=Math.max(peak,Math.abs(data[i]));}for(let i=0;i<n;i++)data[i]/=peak||1;}
  const source=ctx!.createBufferSource();source.buffer=buffer;source.loop=true;
  const filter=ctx!.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;
  const gain=ctx!.createGain();gain.gain.value=0;source.connect(filter).connect(gain).connect(master!);source.start();sources.push(source);return {gain,filter};
 }
 function start(){
  if(disposed)return;
  if(!ctx){try{ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
   const w=noise(400,{brown:true,type:'lowpass',q:.5,seconds:6});wind=w.gain;windFilter=w.filter;const r=noise(900,{q:9,seconds:3});whistle=r.gain;whistleFilter=r.filter;const wt=noise(700,{brown:true,type:'lowpass',q:.4,seconds:4});water=wt.gain;waterFilter=wt.filter;flog=noise(90).gain;
  }catch{return;}}
  if(!document.hidden)void ctx.resume().catch(()=>{});
 }
 function tone(hz:number,duration:number,level:number,type:OscillatorType='sine',end=hz,delay=0){
  if(!ctx||!master||ctx.state!=='running')return;
  const now=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,now);o.frequency.exponentialRampToValueAtTime(Math.max(1,end),now+duration);
  g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(level,now+.008);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
  o.connect(g).connect(master);o.start(now);o.stop(now+duration+.01);o.onended=()=>{o.disconnect();g.disconnect();};
 }
 const gesture=()=>start();window.addEventListener('pointerdown',gesture);window.addEventListener('keydown',gesture,true);
 function visibility(){if(document.hidden){if(master&&ctx)master.gain.setValueAtTime(0,ctx.currentTime);void ctx?.suspend();}else if(ctx)void ctx.resume().catch(()=>{}); }
 document.addEventListener('visibilitychange',visibility);
 return {
  unlock: start,
  update(scene:Scene){
   // A gamepad press is also a first gesture where the browser allows audio activation.
   if(!ctx&&(Math.hypot(scene.rightStick.x,scene.rightStick.y)>.6||Math.abs(scene.current.rudderAngle)>.1))start();
   if(!ctx||!master){previous=scene;return;}
   const b=scene.current,p=previous?.current,now=ctx.currentTime;
   const live=!document.hidden&&!scene.settings.muted,playing=live&&!scene.status.paused;
   master.gain.setTargetAtTime(live?scene.settings.volume*.65:0,now,.025);
   // Wind is heard as the apparent wind on deck, rising and falling with the puffs rather than a
   // steady hiss (Will, task 2926): a low brown-noise roar whose level and brightness follow the
   // apparent speed and the gust field, swelling on two slow unrelated beats, and a faint rigging
   // whistle only in a real breeze. Water is a soft low wash with boat speed.
   const v=scene.environment.wind(b.position.x,b.position.y,b.time),aws=Math.hypot(v.x-b.velocity.x,v.y-b.velocity.y)/.514444;
   const gust=scene.windAt(b.position.x,b.position.y,b.time).gust,t=b.time;
   const swell=.62+.38*(.5+.5*Math.sin(t*.41+Math.sin(t*.13)*2))*(.6+.4*Math.max(0,gust-.7)/.8);
   const loud=Math.min(1,(aws/18)**1.6);
   wind.gain.setTargetAtTime(playing?.11*loud*swell:0,now,.5);windFilter.frequency.setTargetAtTime(220+aws*22*swell,now,.5);
   const breeze=Math.max(0,Math.min(1,(aws-13)/8));
   whistle.gain.setTargetAtTime(playing?.012*breeze*(.4+.6*Math.max(0,Math.sin(t*.29+1.7))):0,now,.8);whistleFilter.frequency.setTargetAtTime(700+aws*28+90*Math.sin(t*.17),now,.8);
   // Water along the hull: louder and brighter as she speeds up, so speed is heard as well as seen.
   water.gain.setTargetAtTime(playing?Math.min(.2,b.speed*.04)*(.85+.15*Math.sin(t*1.9)):0,now,.12);waterFilter.frequency.setTargetAtTime(260+b.speed*320,now,.2);
   flog.gain.setTargetAtTime(playing?(Number(b.main.luffing)+Number(b.jib.luffing))*.035*(.6+.4*Math.sin(b.time*29)):0,now,.015);
   if(playing&&p&&b.time>=p.time){
    if(Math.floor(b.mainTrim*20)>Math.floor(p.mainTrim*20)||Math.floor(b.jibTrim*20)>Math.floor(p.jibTrim*20))tone(1600,.025,.065,'square',700);
    if((scene.run?.nextTarget??0)>(previous?.run?.nextTarget??0)){tone(880,.8,.13);tone(1320,.5,.045);}
    if(scene.run?.status==='finished'&&previous?.run?.status!=='finished'){[660,880,1100].forEach((f,i)=>tone(f,1,.12,'sine',f,i*.15));}
    if(b.time>=nextGull){tone(1400,.45,.025,'sine',2100);tone(1900,.5,.02,'sine',1200,.38);nextGull=b.time+37;}
    for(const e of scene.events){if(e.kind==='boom')tone(90,.2,.15,'triangle',35);if(e.kind==='aground')tone(110,.7,.15,'sawtooth',28);}
   }
   if(p&&b.time<p.time)nextGull=30;
   previous=scene;
  },
  dispose(){disposed=true;window.removeEventListener('pointerdown',gesture);window.removeEventListener('keydown',gesture,true);document.removeEventListener('visibilitychange',visibility);sources.forEach(s=>s.stop());void ctx?.close();}
 };
}
