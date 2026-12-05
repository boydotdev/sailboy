import { runnerImport } from 'vite';
import { writeFile } from 'node:fs/promises';
const {module:m}=await runnerImport(new URL('../src/sim/index.ts',import.meta.url).pathname,{configFile:false});
const p=m.computePolar({tws:[4,6,10,16,24],twa:[0,15,30,45,60,90,120,150,180],vmg:false});
await writeFile(new URL('../src/race/polar.json',import.meta.url),JSON.stringify(p,null,1)+'\n');
console.log('race polar generated from live model');
