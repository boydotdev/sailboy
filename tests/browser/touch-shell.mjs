import {withGame} from './harness.mjs';
import assert from 'node:assert/strict';
await withGame(async(first,_errors,browser)=>{
 const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(first.url().replace('?play=1',''));await page.waitForFunction(()=>window.sailboy);
 assert.match(await page.locator('[data-connection]').innerText(),/Connect a pad/);await page.screenshot({path:'artifacts/shell/844-touch-title.jpg',type:'jpeg',quality:65});
 const tap=async(name)=>page.getByRole('button',{name,exact:true}).tap();
 await tap('Free sail');await tap('Moderate · 10 kn');assert.ok(await page.locator('.sailboy-touch').isVisible());await page.screenshot({path:'artifacts/shell/844-touch-sail.jpg',type:'jpeg',quality:65});
 await tap('pause');await tap('Settings');await tap('Feel · sticks, sheets, crew & rumble');assert.ok(await page.getByRole('slider',{name:'sweep gain',exact:true}).isVisible());
 await page.evaluate(()=>document.querySelector('.shell-paper').scrollTop=0);
 const client=await page.context().newCDPSession(page);await client.send('Input.synthesizeScrollGesture',{x:710,y:300,yDistance:-250,speed:700,gestureSourceType:'touch'});
 await page.waitForFunction(()=>document.querySelector('.shell-paper').scrollTop>100);
 await tap('back');await tap('back');await tap('Home');await tap('How to sail');assert.ok(await page.locator('.shell-lesson').isVisible());await page.screenshot({path:'artifacts/shell/844-touch-lesson.jpg',type:'jpeg',quality:65});await tap('skip');assert.equal(await page.locator('.shell-lesson').count(),0);
 await tap('pause');await tap('Home');await tap('Time trials');await page.locator('.shell-course').first().tap();assert.equal(await page.evaluate(()=>sailboy.shell.mode.kind),'trial');
 assert.deepEqual(errors,[]);await page.close();console.log('Landscape touch title, no-pad prompt, free sail, pause, settings, Feel, lesson skip and trial passed.');
});
