import type { Course, GhostPose, RunState } from '../core';
import { angleDifference } from '../core';
import { PHYSICS_VERSION, totalTime } from './rules';
export interface BestRun { time:number; splits:number[]; track:number[][] }
export interface StorageLike {getItem(key:string):string|null;setItem(key:string,value:string):void}
export const STORAGE_VERSION=1;
const key=(c:Course,physics=PHYSICS_VERSION,version=STORAGE_VERSION)=>`sailboy:best:v${version}:${physics}:${c.id}:${c.seed}:${JSON.stringify([c.start,c.finish,c.targets,c.windPreset,c.windDirection])}`;
export function readBest(storage:StorageLike,c:Course,physics=PHYSICS_VERSION,version=STORAGE_VERSION):BestRun|undefined {
 try {const v=JSON.parse(storage.getItem(key(c,physics,version))??'null') as BestRun|null;
 if(!v||!Number.isFinite(v.time)||v.time<=0||!Array.isArray(v.splits)||v.splits.length!==c.targets.length||!v.splits.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=v.time&&(!i||x>=v.splits[i-1]))||!Array.isArray(v.track)||v.track.length>20000)return;
 if(!v.track.every((p,i)=>Array.isArray(p)&&p.length===7&&p.every(Number.isFinite)&&p[0]>=0&&(!i||p[0]>v.track[i-1][0])))return;
 return v;
 }catch{return;}
}
export function saveBest(storage:StorageLike,c:Course,r:RunState):boolean {
 if(r.status!=='finished')return false;const time=totalTime(r),old=readBest(storage,c);if(old&&old.time<=time)return false;
 try{storage.setItem(key(c),JSON.stringify({time,splits:r.splits,track:r.ghostTrack??[]}));return true;}catch{return false;}
}
/** Replay poses, not inputs: different JS engines need not reproduce transcendental last bits. */
export function ghostAt(best:BestRun|undefined,time:number):GhostPose|undefined {
 const t=best?.track;if(!t?.length||time<t[0][0]||time>t.at(-1)![0])return;
 let lo=0,hi=t.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(t[m][0]<=time)lo=m;else hi=m;}
 const a=t[lo],b=t[hi],f=b[0]===a[0]?0:(time-a[0])/(b[0]-a[0]),lerp=(i:number)=>a[i]+(b[i]-a[i])*f;
 return {position:{x:lerp(1),y:lerp(2)},heading:a[3]+angleDifference(a[3],b[3])*f,heel:lerp(4),boomAngle:lerp(5),jibAngle:lerp(6)};
}
