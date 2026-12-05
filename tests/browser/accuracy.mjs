// Deterministic RAF clock: count actual animation frames, without sleeps or timing thresholds.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { installFakeGamepad } from './fake-gamepad.mjs';
const root=resolve('dist');
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/')&&path!==root){res.writeHead(403).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[extname(path)]??'text/html');res.end(await readFile(path===root?join(root,'index.html'):path));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 async function find(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isFile()&&['Chromium','Google Chrome for Testing','chrome','headless_shell','chrome-headless-shell'].includes(e.name))return p;if(e.isDirectory()){const p2=await find(p);if(p2)return p2;}}}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??await find(join(homedir(),'Library/Caches/ms-playwright')),headless:true});
 const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(installFakeGamepad);
 await page.addInitScript(()=>{let queue=[],now=100;window.requestAnimationFrame=fn=>{queue.push(fn);return queue.length;};window.auditFrame=()=>{now+=1000/60;const q=queue;queue=[];q.forEach(fn=>fn(now));};});
 await page.goto(`http://127.0.0.1:${server.address().port}/?play=1`);await page.waitForFunction(()=>!!window.sailboy);
 const data=await page.evaluate(()=>{
 const g=window.sailboy,pad=window.fakeGamepad,frame=window.auditFrame;
 g.settings.sheets='scoop'; // the scoop's own path; easy sheets are measured below
 frame();frame();const initial=g.state();
 pad.set({axes:[1,0,1,0]});frame();const grab=g.state();
 pad.set({axes:[-1,0,0,1]});frame();const bottom=g.state();
 // Duplicate sample must earn no further trim, rudder reverses immediately.
 frame();const duplicate=g.state();
 pad.set({axes:[0,0,0,0]});frame();pad.set({axes:[0,0,1,0]});frame();
 pad.set({axes:[0,0,0,-1]});frame();const top=g.state();
 // Easy sheets (the default): the held stick is the sheet in the frame it is read.
 g.settings.sheets='easy';pad.set({axes:[0,0,0,0]});frame();
 pad.set({axes:[0,0,0,1]});frame();const easyIn=g.state();
 pad.set({axes:[0,0,0,-1]});frame();const easyOut=g.state();
 return {initial,grab,bottom,duplicate,top,easyIn,easyOut};
 });
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
 near(data.grab.mainTrim,data.initial.mainTrim);assert.ok(data.grab.rudderAngle>0);
 near(data.bottom.mainTrim-data.grab.mainTrim,0.18);near(data.bottom.jibTrim,data.grab.jibTrim);assert.ok(data.bottom.rudderAngle<data.grab.rudderAngle);
 near(data.duplicate.mainTrim,data.bottom.mainTrim);near(data.top.jibTrim-data.bottom.jibTrim,0.18);
 near(data.easyIn.mainTrim,1);near(data.easyOut.mainTrim,0);
 near(data.grab.time-data.initial.time,1/60);near(data.bottom.time-data.grab.time,1/60);
 await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/accuracy-browser.png'});
 assert.deepEqual(errors,[]);console.log(JSON.stringify({sampleToRudderFrames:0,sampleToMainFrames:0,sampleToJibFrames:0,stepsPerFrame:2,easySheetFrames:0,mainTravel:data.bottom.mainTrim-data.grab.mainTrim,jibTravel:data.top.jibTrim-data.bottom.jibTrim,pageErrors:errors}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
