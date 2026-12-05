import {withGame} from './harness.mjs';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import assert from 'node:assert/strict';
const original=await readFile('dist/index.html','utf8');
try{
 await withGame(async(page,errors)=>{
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const client=await page.context().newCDPSession(page),manifest=await client.send('Page.getAppManifest');assert.deepEqual(manifest.errors,[]);
  await writeFile('dist/version.json',JSON.stringify({commit:'first'}));assert.equal(await page.evaluate(async()=> (await (await fetch('/version.json')).json()).commit),'first');
  await writeFile('dist/version.json',JSON.stringify({commit:'second'}));assert.equal(await page.evaluate(async()=> (await (await fetch('/version.json')).json()).commit),'second');
  await page.context().setOffline(true);await page.reload();await page.waitForFunction(()=>!!window.sailboy);
  assert.equal(await page.locator('h1').innerText(),'sailboy');
  await page.context().setOffline(false);
  await writeFile('dist/assets/release-probe.js',"window.shellRelease='second';");
  await writeFile('dist/index.html',original.replace('</head>','<script src="/assets/release-probe.js"></script></head>'));
  await page.reload();await page.waitForFunction(()=>window.shellRelease==='second');
  await page.waitForFunction(async()=>{for(const name of await caches.keys()){const cache=await caches.open(name),r=await cache.match('/index.html');if(r&&(await r.text()).includes('release-probe')&&await cache.match('/assets/release-probe.js'))return true;}return false;});
  await page.context().setOffline(true);await page.reload();await page.waitForFunction(()=>!!window.sailboy);
  assert.equal(await page.evaluate(()=>window.shellRelease),'second');
  assert.deepEqual(errors,[]);console.log('Manifest, fresh version, offline reload and new-release offline asset replacement passed (unchanged service worker).');
 },{frameClock:false,query:''});
}finally{await writeFile('dist/index.html',original);await unlink('dist/assets/release-probe.js').catch(()=>{});await unlink('dist/version.json').catch(()=>{});}
