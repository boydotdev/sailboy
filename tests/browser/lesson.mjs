import {withGame} from './harness.mjs';
import assert from 'node:assert/strict';
for(const sheets of ['easy','scoop']){const N=sheets==='easy'?7:9,at=k=>new RegExp(`${k} / ${N}`),late=k=>`${k-(9-N)} / ${N}`;
await withGame(async(page,errors)=>{
 await page.evaluate(sheets=>{sailboy.settings.sheets=sheets;},sheets);
 await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await page.evaluate(()=>sailboy.pause());
 const step=()=>page.locator('.shell-lesson small').innerText();
 const work=async(key)=>{await page.keyboard.down(key);await page.evaluate(()=>sailboy.advance(45));await page.keyboard.up(key);};
 assert.match(await step(),at(1));await page.evaluate(()=>sailboy.advance(120));assert.match(await step(),at(1));
 await work('ArrowRight');assert.match(await step(),at(2));
 await work('z');assert.match(await step(),at(3));
 await work('x');assert.match(await step(),at(4));
 if(sheets==='scoop'){await work('a');assert.match(await step(),at(5));
 await work('s');assert.match(await step(),at(6));}
 const trace=await page.evaluate(([l7,l8,l9])=>{
  const pilot=sailboy.createPilot(sailboy.settings,sailboy.model()),env=sailboy.environment(),records=[];
  const line=()=>document.querySelector('.shell-lesson small')?.textContent;
  function drive(orders,done,max=4000){for(let i=0;i<max;i++){const b=sailboy.state();fakeGamepad.set({axes:pilot.frame(b,env,orders).axes});sailboy.advance(12);if(done())return i;}throw Error('lesson stuck '+line()+' at '+JSON.stringify(sailboy.state().position));}
  const trim={main:'best',jib:'best',heelLimit:.4};
  drive({toward:{x:300,y:-430},...trim},()=>sailboy.state().position.x>260);records.push(line());
  drive({twa:.05,...trim},()=>line()?.includes(l7));records.push(line());
  drive({twa:1.1,...trim},()=>line()?.includes(l8));records.push(line());
  const helm=sailboy.state().trueWindAngle>0?.65:-.65;
  drive({helm,...trim},()=>line()?.includes(l9));records.push(line());
  drive({helm,...trim},()=>!document.querySelector('.shell-lesson'));records.push(document.querySelector('h2')?.textContent);
  return records;
 },[late(7),late(8),late(9)]);
 assert.equal(trace.at(-1),'A moment ashore');assert.deepEqual(errors,[]);console.log(`All ${N} lesson steps (${sheets} sheets) completed via keyboard and fake-pad pilot:`,trace);
},{query:''});
}
