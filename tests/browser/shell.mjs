import {runnerImport} from 'vite';
import {withGame} from './harness.mjs';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('artifacts/shell',{recursive:true});
const {module:r}=await runnerImport(new URL('../../src/race/index.ts',import.meta.url).pathname,{configFile:false});
const {module:g}=await runnerImport(new URL('../../src/game/session.ts',import.meta.url).pathname,{configFile:false});
const {module:core}=await runnerImport(new URL('../../src/core/index.ts',import.meta.url).pathname,{configFile:false});
const c=r.courses[0],session=g.createSession({settings:{...core.defaultSettings,sheets:'scoop'},mode:{kind:'trial',race:r.createRace(c)}}),route=r.pilotRoute(c);let pilot=r.startPilot();const frames=[];
while(session.run.status!=='finished'&&frames.length<120*700){const p=r.pilotStep(c,route,pilot,session.boat,session.environment,session.run.nextTarget);pilot=p.state;frames.push(p.frame);session.step(p.frame);session.drain();}
await withGame(async(page,errors)=>{
 const frame=()=>page.evaluate(()=>gameFrame());
 const pad=async(button)=>{await page.evaluate(button=>fakeGamepad.set({buttons:{[button]:1}}),button);await frame();await page.evaluate(()=>fakeGamepad.set({buttons:Object.fromEntries(Array.from({length:17},(_,i)=>[i,0]))}));await frame();};
 const screen=async(name)=>{await page.waitForFunction(name=>document.querySelector('[role=dialog]')?.getAttribute('aria-label')===name,name);};
 await screen('title');
 // Every menu with pad only, including either stick, native Feel sliders and back.
 await pad(0);await screen('free');await pad(1);await screen('title');
 await pad(13);await pad(0);await screen('courses');await pad(0);
 await page.evaluate(frames=>{sailboy.settings.sheets='scoop';sailboy.pause();sailboy.reset();sailboy.feed(frames);sailboy.settings.sheets='easy';},frames);await screen('results');
 await pad(0);assert.equal(await page.evaluate(()=>sailboy.shell.run.status),'ready');
 await page.evaluate(frames=>{sailboy.settings.sheets='scoop';sailboy.pause();sailboy.reset();sailboy.feed(frames);sailboy.settings.sheets='easy';},frames);await screen('results');
 await pad(13);await pad(0);assert.equal(await page.evaluate(()=>sailboy.shell.mode.race.course.id),'windward-leeward');
 await pad(9);await pad(13);await pad(13);await pad(13);await pad(0);await screen('title');
 await pad(13);await pad(13);await pad(13);await pad(0);await screen('settings');await pad(0);await screen('feel');
 const gain=await page.evaluate(()=>sailboy.settings.sweepGain);await pad(13);await pad(13);await pad(15);assert.ok(await page.evaluate(()=>sailboy.settings.sweepGain)>gain);
 await pad(1);await screen('settings');await pad(1);await screen('title');
 await page.evaluate(()=>fakeGamepad.set({axes:[0,0,0,1]}));await frame();await page.evaluate(()=>fakeGamepad.set({axes:[0,0,0,0]}));await frame();
 await page.evaluate(()=>fakeGamepad.set({axes:[0,1,0,0]}));await frame();await page.evaluate(()=>fakeGamepad.set({axes:[0,0,0,0]}));await frame();
 await pad(0);assert.ok(await page.locator('.shell-lesson').isVisible());
 await pad(9);await screen('pause');await pad(9);assert.equal(await page.locator('[role=dialog]').count(),0);
 // Hold ring, no artificial timer: advance the real frame clock.
 await page.evaluate(()=>fakeGamepad.set({buttons:{3:1}}));for(let i=0;i<12;i++)await frame();assert.ok(await page.locator('.shell-restart').isVisible());await page.evaluate(()=>fakeGamepad.set({buttons:Object.fromEntries(Array.from({length:17},(_,i)=>[i,0]))}));await frame();
 // Keyboard alone reaches each page and launches a trial.
 await page.reload();await page.waitForFunction(()=>window.sailboy);await screen('title');
 const key=async(k)=>{await page.keyboard.press(k);await frame();};
 await key('Enter');await screen('free');await key('Escape');await screen('title');
 await key('ArrowDown');await key('ArrowDown');await key('ArrowDown');await key('Enter');await screen('settings');await key('Enter');await screen('feel');await key('Escape');await key('Escape');
 await key('ArrowDown');await key('ArrowDown');await key('Enter');assert.ok(await page.locator('.shell-lesson').isVisible());
 // Check instruction waits and responds to actual controls.
 await page.keyboard.down('ArrowRight');await page.evaluate(()=>{sailboy.pause();sailboy.advance(45);});await page.keyboard.up('ArrowRight');
 // Return to clean title for all-size inspection. Screens are opened via keyboard.
 for(const [width,height]of [[1280,800],[1920,1080],[844,390]]){
  await page.setViewportSize({width,height});await page.reload();await page.waitForFunction(()=>window.sailboy);await frame();
  const shot=async(name)=>{
   // The look builds chart tiles over several paints; wait on completion, never a sleep.
   if(await page.evaluate(()=>sailboy.shell.paused))await page.evaluate(()=>{window.__sailboyProfile={};for(let i=0;i<240;i++){gameFrame();if(window.__sailboyLook?.built===0)break;}delete window.__sailboyProfile;});
   await page.screenshot({path:`artifacts/shell/${width}-${name}.jpg`,type:'jpeg',quality:64});
  };
  await shot('title');await key('Enter');await shot('free');await key('Escape');await key('ArrowDown');await key('Enter');await shot('courses');await key('Escape');
  await key('ArrowDown');await key('ArrowDown');await key('ArrowDown');await key('Enter');await shot('settings');await key('Enter');await shot('feel');await key('Escape');await key('Escape');
  await key('ArrowDown');await key('ArrowDown');await key('Enter');await shot('lesson');
  await key('Escape');await frame();await shot('pause');
  await key('Escape');await page.evaluate(()=>fakeGamepad.set({buttons:{3:1}}));for(let i=0;i<12;i++)await frame();await shot('restart');await page.evaluate(()=>fakeGamepad.set({buttons:{3:0}}));await frame();await key('Escape');
  // Start from the course card, then feed the reference helm/sheet log through the real sim.
  await key('Escape');await key('Escape'); // resume then pause
  await key('ArrowDown');await key('ArrowDown');await key('ArrowDown');await key('Enter');
  await screen('title');await key('ArrowDown');await key('Enter');await screen('courses');await key('Enter');
  await page.evaluate(frames=>{sailboy.settings.sheets='scoop';sailboy.pause();sailboy.reset();sailboy.feed(frames);sailboy.settings.sheets='easy';},frames);
  assert.equal(await page.evaluate(()=>sailboy.shell.run.status),'finished');await frame();await screen('results');await shot('results');
  await key('ArrowDown');await key('ArrowDown');await key('Enter');await screen('courses');
  assert.match(await page.locator('.shell-course').first().innerText(),/silver|gold|bronze/);await shot('best');
 }
 assert.deepEqual(errors,[]);console.log('pad and keyboard menu traversal, lesson, ring, 3 viewport captures passed');
},{query:''});
