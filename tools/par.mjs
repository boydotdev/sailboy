import { runnerImport } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';
const {module:r}=await runnerImport(new URL('../src/race/index.ts',import.meta.url).pathname,{configFile:false});
const ids=process.argv.slice(2).filter(x=>!x.startsWith('--')),rows=[],pars={},tracks={};
for(const c of r.courses.filter(c=>!ids.length||ids.includes(c.id))){
 const s=r.sailCourse(c),time=r.totalTime(s.run);const row={id:c.id,status:s.run.status,seconds:+time.toFixed(3),splits:s.run.splits,penalties:s.run.penalties,minimumDepth:s.minimumDepth,groundings:s.groundings,waypoint:s.pilot.waypoint,next:s.run.nextTarget,position:s.boat.position,hash:s.hash,medalTimes:c.medalTimes,tacks:s.run.tacks,gybes:s.run.gybes,potentialShare:r.potentialShare(s.run)};
 console.log(JSON.stringify(row));rows.push(row);pars[c.id]=time;tracks[c.id]=s.track;
}
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/par.json',JSON.stringify(rows,null,2));await writeFile('artifacts/par-tracks.json',JSON.stringify(tracks));
if(process.argv.includes('--write')){if(rows.length!==7||rows.some(r=>r.status!=='finished'||r.groundings||r.penalties||r.seconds<120||r.seconds>(r.id==='grand-tour'?3600:600)))throw Error('Refusing pars: all seven must finish cleanly');await writeFile('src/race/pars.json',JSON.stringify(pars,null,2)+'\n');}
