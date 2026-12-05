/* Index and version are always network-first. Asset URLs carry Vite content hashes.
 * A release installs its entire shell before taking control; old caches are then removed. */
const PREFIX='sailboy-shell-';
let activeCache;
async function shell(documentResponse) {
 const response=documentResponse || await fetch('/index.html',{cache:'no-store'});
 if(!response.ok)throw new Error('shell unavailable');
 const html=await response.clone().text();
 const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"#]+)"/g)].map(m=>m[1]);
 if(!assets.length)throw new Error('not a built shell');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html));
 const name=PREFIX+Array.from(new Uint8Array(digest)).slice(0,12).map(n=>n.toString(16).padStart(2,'0')).join('');
 const cache=await caches.open(name);
 await cache.addAll([...new Set(assets),'/manifest.webmanifest','/icon-192.png','/icon-512.png']);
 await cache.put('/index.html',response);
 activeCache=name;return name;
}
self.addEventListener('install',event=>event.waitUntil(shell().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const name=activeCache||await shell();
 await Promise.all((await caches.keys()).filter(n=>n.startsWith(PREFIX)&&n!==name).map(n=>caches.delete(n)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(url.origin!==self.location.origin||request.method!=='GET')return;
 if(url.pathname==='/version.json'){event.respondWith(fetch(request,{cache:'no-store'}));return;}
 if(request.mode==='navigate'||url.pathname==='/index.html'){
  event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
   if(response.ok)event.waitUntil(shell(response.clone()).then(async name=>{
    await Promise.all((await caches.keys()).filter(n=>n.startsWith(PREFIX)&&n!==name).map(n=>caches.delete(n)));
   }).catch(()=>{}));
   return response;
  }).catch(async()=>{
   // Only a fully installed release supplies an offline document.
   const names=(await caches.keys()).filter(n=>n.startsWith(PREFIX));
   for(const name of names.reverse()){const hit=await (await caches.open(name)).match('/index.html');if(hit)return hit;}
   return Response.error();
  }));return;
 }
 event.respondWith(caches.match(request).then(hit=>hit||fetch(request)));
});
