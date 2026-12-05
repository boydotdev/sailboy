import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { readdir, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
const args=process.argv.slice(2), flag=name=>args.includes(name), arg=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const output=resolve(arg('--out',flag('--wind')?'artifacts/chart-wind.png':'artifacts/chart.png'));
const seed=Number(arg('--seed',2919)),time=Number(arg('--time',120)),preset=arg('--preset','moderate');
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await server.listen();
async function find(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isFile()&&['Chromium','Google Chrome for Testing','chrome','headless_shell','chrome-headless-shell'].includes(e.name))return p;if(e.isDirectory()){const v=await find(p);if(v)return v;}}}
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??await find(join(homedir(),'Library/Caches/ms-playwright')),headless:true});
 const page=await browser.newPage({viewport:{width:1100,height:1050},deviceScaleFactor:1});
 await page.goto(server.resolvedUrls.local[0]);
 const stats=await page.evaluate(async({seed,time,preset,showWind,showCourses})=>{
  const w=await import('/src/world/index.ts'),env=w.createEnvironment(seed,{preset});
  document.body.innerHTML='<canvas width="1100" height="1050"></canvas>'; const c=document.querySelector('canvas'),ctx=c.getContext('2d');
  const extent={left:-1400,right:1600,bottom:-1100,top:2500},scale=0.25,ox=165,oy=90;
  const X=x=>ox+(x-extent.left)*scale,Y=y=>oy+(extent.top-y)*scale;
  ctx.fillStyle='#f5f1df';ctx.fillRect(0,0,1100,1050);
  ctx.fillStyle='#203f47';ctx.font='28px sans-serif';ctx.fillText('the little sea',50,43);
  ctx.font='14px sans-serif';ctx.fillText(showWind?`${preset} · seed ${seed} · ${time} s · arrows blow toward`:'depth in metres · east / north · default wind from north',50,67);
  for(let py=0;py<900;py+=2)for(let px=0;px<750;px+=2){const x=extent.left+px/scale,y=extent.top-py/scale,d=env.depth(x,y),land=env.shoreDistance(x,y)<0;
   let shade=Math.min(1,d/22),gust=showWind?(env.windSample(x,y,time).gust-0.7)/0.8:0;
   ctx.fillStyle=land?'#c4ce96':`rgb(${Math.round(157-100*shade-15*gust)},${Math.round(222-65*shade-17*gust)},${Math.round(210-42*shade-10*gust)})`;ctx.fillRect(ox+px,oy+py,2,2);
  }
  for(const i of w.islands){ctx.beginPath();i.outline.forEach((p,j)=>j?ctx.lineTo(X(p.x),Y(p.y)):ctx.moveTo(X(p.x),Y(p.y)));ctx.closePath();ctx.fillStyle=i.kind==='rock'?'#939e99':i.kind==='sand'?'#e4d69e':'#b9c98d';ctx.fill();ctx.strokeStyle='#f4e8bc';ctx.lineWidth=2;ctx.stroke();}
  ctx.strokeStyle='#806c52';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(X(w.dock.from.x),Y(w.dock.from.y));ctx.lineTo(X(w.dock.to.x),Y(w.dock.to.y));ctx.stroke();
  if(showWind){ctx.strokeStyle='#264e62aa';ctx.lineWidth=1;for(let y=-1000;y<=2400;y+=160)for(let x=-1300;x<=1500;x+=160){if(env.shoreDistance(x,y)<0)continue;const v=env.wind(x,y,time),a=X(x),b=Y(y),dx=v.x*3,dy=-v.y*3,angle=Math.atan2(dy,dx);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a+dx,b+dy);ctx.lineTo(a+dx-4*Math.cos(angle-0.5),b+dy-4*Math.sin(angle-0.5));ctx.moveTo(a+dx,b+dy);ctx.lineTo(a+dx-4*Math.cos(angle+0.5),b+dy-4*Math.sin(angle+0.5));ctx.stroke();}}
  ctx.font='12px sans-serif';ctx.fillStyle='#183e48';ctx.strokeStyle='#ffffff';ctx.lineWidth=3;
  const labels=[['Home Island',-170,210],['the Narrows',340,570],['the Sisters',-1000,570],['the Crumbs',-990,-530],['Long Sandy',600,-920],['Lighthouse Rock',1030,290],['open water',-180,2200]];
  for(const [name,x,y]of labels){ctx.strokeText(name,X(x),Y(y));ctx.fillText(name,X(x),Y(y));}
  ctx.font='11px sans-serif';for(const [name,p]of Object.entries(w.anchors)){ctx.fillStyle='#d6694d';ctx.beginPath();ctx.arc(X(p.x),Y(p.y),3,0,Math.PI*2);ctx.fill();ctx.fillStyle='#233f48';const lx=X(p.x)+6,ly=Y(p.y)+(name==='harbourStart'?26:-5);ctx.strokeText(name,lx,ly);ctx.fillText(name,lx,ly);}
  if(showCourses){
   const {courses}=await import('/src/race/index.ts'),colors=['#8c2442','#214ca0','#854caa','#d05218','#176d55','#883e07','#323944'];
   courses.forEach((c,i)=>{const middle=l=>({x:(l.a.x+l.b.x)/2,y:(l.a.y+l.b.y)/2}),points=[middle(c.start),...c.targets.map(t=>t.kind==='mark'?t.mark.position:{x:(t.gate.port.x+t.gate.starboard.x)/2,y:(t.gate.port.y+t.gate.starboard.y)/2}),middle(c.finish)];
    ctx.strokeStyle=colors[i];ctx.fillStyle=colors[i];ctx.lineWidth=2;ctx.beginPath();points.forEach((p,j)=>j?ctx.lineTo(X(p.x),Y(p.y)):ctx.moveTo(X(p.x),Y(p.y)));ctx.stroke();
    points.forEach((p,j)=>{ctx.beginPath();ctx.arc(X(p.x),Y(p.y),3,0,Math.PI*2);ctx.fill();if(!j){ctx.font='bold 16px sans-serif';ctx.fillText(String(i+1),X(p.x)+6,Y(p.y)-8);}});
    ctx.font='13px sans-serif';ctx.fillText(`${i+1}. ${c.name}`,920,340+i*30);
   });
  }
  ctx.strokeStyle='#254a53';ctx.fillStyle='#254a53';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(955,200);ctx.lineTo(955,140);ctx.lineTo(949,152);ctx.moveTo(955,140);ctx.lineTo(961,152);ctx.stroke();ctx.font='18px sans-serif';ctx.fillText('N',948,130);
  ctx.beginPath();ctx.moveTo(70,1010);ctx.lineTo(195,1010);ctx.moveTo(70,1005);ctx.lineTo(70,1015);ctx.moveTo(195,1005);ctx.lineTo(195,1015);ctx.stroke();ctx.font='13px sans-serif';ctx.fillText('500 m',109,1002);
  ctx.fillText('0',940,690);ctx.fillText('5',940,725);ctx.fillText('20+',940,760);for(let i=0;i<3;i++){ctx.fillStyle=['#9dded2','#73c3be','#399da8'][i];ctx.fillRect(970,677+i*35,30,22);}ctx.fillStyle='#254a53';ctx.fillText('depth',938,665);
  let checksum=0;const count=100000,start=performance.now();for(let i=0;i<count;i++){const v=env.wind((i*17)%3000-1400,(i*29)%3500-1000,i/120);checksum+=v.x+v.y;}const windMs=performance.now()-start;
  const startTerrain=performance.now();for(let i=0;i<count;i++)checksum+=env.depth((i*17)%3000-1400,(i*29)%3000-1500)+env.shoreDistance((i*17)%3000-1400,(i*29)%3000-1500);
  const terrainPairMicroseconds=(performance.now()-startTerrain)/count*1000;
  let low=Infinity,high=0,shiftLow=0,shiftHigh=0;for(let t=0;t<3600;t+=0.7){const s=env.windSample(0,1700,t);low=Math.min(low,s.gust);high=Math.max(high,s.gust);shiftLow=Math.min(shiftLow,s.shift);shiftHigh=Math.max(shiftHigh,s.shift);}
  const nearStart=performance.now();for(let i=0;i<count;i++){const v=env.wind((i*17)%2400-1100,(i*29)%1400-800,i/120);checksum+=v.x+v.y;}const nearMicroseconds=(performance.now()-nearStart)/count*1000;
  return {nearMicroseconds,gustRange:[low,high],shiftDegrees:[shiftLow*180/Math.PI,shiftHigh*180/Math.PI],windSamples:count,windMs,windMicroseconds:windMs/count*1000,terrainPairMicroseconds,checksum,field:w.terrainField};
 },{seed,time,preset,showWind:flag('--wind'),showCourses:flag('--courses')});
 await mkdir(dirname(output),{recursive:true});await page.locator('canvas').screenshot({path:output});console.log(JSON.stringify({output,...stats}));
}finally{await browser?.close();await server.close();}
