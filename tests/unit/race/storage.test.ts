import {it,expect} from 'vitest';
import {courses,startRun,saveBest,readBest,ghostAt,STORAGE_VERSION} from '../../../src/race';
it('keeps the fastest compatible run, isolates format and physics bumps, tolerates corruption and denied storage',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}},c=courses[0];
 const run={...startRun(),status:'finished' as const,elapsed:200,splits:[100],ghostTrack:[[0,1,2,6.2,0,0,0],[1,3,4,.1,0,0,0]]};
 expect(saveBest(storage,c,run)).toBe(true);expect(readBest(storage,c)?.time).toBe(200);expect(saveBest(storage,c,{...run,elapsed:210})).toBe(false);
 expect(readBest(storage,c,'future-physics')).toBeUndefined();expect(readBest(storage,c,undefined,STORAGE_VERSION+1)).toBeUndefined();expect(readBest(storage,c)?.time).toBe(200);
 expect(ghostAt(readBest(storage,c),.5)?.position).toEqual({x:2,y:3});expect(ghostAt(readBest(storage,c),.5)!.heading).toBeGreaterThan(6.2);
 expect(ghostAt(readBest(storage,c),2)).toBeUndefined();
 data.set([...data.keys()][0],'{broken');expect(readBest(storage,c)).toBeUndefined();
 const denied={getItem:()=>{throw Error('denied');},setItem:()=>{throw Error('quota');}};expect(saveBest(denied,c,run)).toBe(false);expect(readBest(denied,c)).toBeUndefined();
});
