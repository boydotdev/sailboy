import type { GameShell } from '../game/types';
import type { Scene, WindPreset, Vec2 } from '../core';
import { courses, createRace, readBest, result, medal } from '../race';
import type { TrialCourse } from '../race';
import { islands } from '../world';
import './style.css';

type Page = 'title'|'free'|'courses'|'settings'|'feel'|'pause'|'results'|null;
export interface MenuSample { buttons: readonly boolean[]; left: Vec2; right: Vec2; connected: boolean; restart: number; needsPicker?: boolean }
export const time = (s:number) => `${Math.floor(s/60)}:${(s%60).toFixed(2).padStart(5,'0')}`;
const lessonLines = ['Steer with the left stick · ← → on keys.', 'Scoop the bottom rim right to left to haul the main · Z.', 'Scoop back along the bottom to ease the main · X.', 'The top arc hauls the jib · A.', 'Sweep back across the top to ease the jib · S.', 'Point into the wind arrow · the shaded wedge is the no-go zone.', 'Bear away from the wind until the sails fill.', 'Tack: turn the bow through the wind.', 'Gybe: turn the stern through the wind.'];
export function createUI(shell:GameShell) {
 const root=document.createElement('div');root.className='sailboy-shell';document.body.append(root);
 const storage={getItem:(k:string)=>localStorage.getItem(k),setItem:(k:string,v:string)=>localStorage.setItem(k,v)};
 try { const saved=JSON.parse(storage.getItem('sailboy.shell.v1')??'{}');
  for(const k of ['camera','keelType'] as const) if((k==='camera'?['north-up','boat-up']:['fixed','swing']).includes(saved[k])) Object.assign(shell.settings,{[k]:saved[k]});
  if(typeof saved.volume==='number'&&Number.isFinite(saved.volume))shell.settings.volume=Math.max(0,Math.min(1,saved.volume));
  for(const k of ['muted','coach'] as const)if(typeof saved[k]==='boolean')Object.assign(shell.settings,{[k]:saved[k]});
 } catch { /* storage is optional */ }
 let lessonAssist: typeof shell.settings.assist | undefined;
 const stopLesson=()=>{lesson=-1;if(lessonAssist!==undefined){shell.settings.assist=lessonAssist;lessonAssist=undefined;}};
 let page:Page=null, returnPage:Page='title', lesson=-1, baseline=shell.boat, lastRun:Scene['run'], finished=false;
 let previousButtons:readonly boolean[]=[], axisLatch=false, connected=false, noticedPicker=false, lessonNode:HTMLElement|null=null;
 const feel=document.querySelector<HTMLDetailsElement>('.sailboy-feel');
 const changed=()=>{try{storage.setItem('sailboy.shell.v1',JSON.stringify(shell.settings));}catch{/* optional */}shell.settingsChanged();};
 const elements=()=>Array.from(root.querySelectorAll<HTMLElement>('button,input,select')).filter(e=>e.offsetParent!==null);
 function focus(i=0){const es=elements();es[(i+es.length)%es.length]?.focus();}
 function button(text:string,action:()=>void,parent:HTMLElement,primary=false){const b=document.createElement('button');b.textContent=text;if(primary)b.className='primary';b.onclick=action;parent.append(b);return b;}
 function launch(preset:WindPreset='moderate',course?:TrialCourse,teach=false){
  stopLesson();if(teach){lessonAssist=shell.settings.assist;shell.settings.assist='off';}finished=false;lastRun=undefined;
  if(course){const best=readBest(storage,course);shell.setMode({kind:'trial',race:createRace(course,best?.splits,best?.time)});}
  else shell.setMode({kind:'free',preset,seed:2915});
  show(null);shell.setPaused(false);
  if(teach){lesson=0;baseline=structuredClone(shell.boat);drawLesson();}
 }
 function goBack(){if(page==='feel')show('settings');else if(page==='settings')show(returnPage);else if(page==='pause'){show(null);shell.setPaused(false);}else show('title');}
 function row(panel:HTMLElement,label:string,key:'camera'|'keelType'|'coach'|'volume'|'muted',choices?:string[]){
  const l=document.createElement('label');l.className='shell-row';l.append(label);const input=document.createElement(choices?'select':'input');input.setAttribute('aria-label',label);
  if(input instanceof HTMLSelectElement){for(const value of choices!){const o=document.createElement('option');o.value=value;o.textContent=value.replaceAll('-',' ');input.append(o);}input.value=String(shell.settings[key]);input.onchange=()=>{Object.assign(shell.settings,{[key]:input.value});changed();};}
  else{input.type=key==='volume'?'range':'checkbox';if(key==='volume'){input.min='0';input.max='1';input.step='.05';input.value=String(shell.settings.volume);}else input.checked=!!shell.settings[key];input.oninput=()=>{Object.assign(shell.settings,{[key]:key==='volume'?Number(input.value):input.checked});changed();};}l.append(input);panel.append(l);
 }
 function show(next:Page){
  if(feel?.parentElement!==document.body){document.body.append(feel!);feel!.open=false;}
  page=next;root.replaceChildren();lessonNode=null;document.body.classList.toggle('shell-menu',!!page);
  if(!page){button('pause',()=>{shell.setPaused(true);show('pause');},root).className='shell-pause';if(lesson>=0)drawLesson();return;}
  shell.setPaused(true);
  const screen=document.createElement('div');screen.className='shell-screen';screen.setAttribute('role','dialog');screen.setAttribute('aria-label',page);
  const panel=document.createElement('section');panel.className='shell-paper'+(page==='title'?' title':'');screen.append(panel);root.append(screen);
  if(page!=='title')button('back',goBack,panel).className='shell-back';
  const h=document.createElement(page==='title'?'h1':'h2');h.textContent=({title:'sailboy',free:'Free sail',courses:'Time trials',settings:'Settings',feel:'Feel',pause:'A moment ashore',results:'Home again'})[page];panel.append(h);
  const p=(text:string)=>{const e=document.createElement('p');e.textContent=text;panel.append(e);};
  const actions=document.createElement('div');actions.className='shell-actions';
  if(page==='title'){
   const kicker=document.createElement('div');kicker.className='shell-kicker';kicker.textContent='a little sea of your own';panel.prepend(kicker);
   button('Free sail',()=>show('free'),actions,true);button('Time trials',()=>show('courses'),actions);button('How to sail',()=>launch('moderate',undefined,true),actions);button('Settings',()=>{returnPage='title';show('settings');},actions);
   panel.append(actions);const note=document.createElement('p');note.className='shell-hint';note.dataset.connection='';note.textContent=connected?'A to choose · B to go back':'Connect a pad, then press any button. Keys and touch work too.';panel.append(note);
  }else if(page==='free'){
   p('From the harbour, with nowhere to be.');
   for(const [v,label]of [['light','Light · 6 kn'],['moderate','Moderate · 10 kn'],['fresh','Fresh · 15 kn'],['gusty','Gusty · shifting puffs']]as const)button(label,()=>launch(v),actions);panel.append(actions);
  }else if(page==='courses'){
   const cards=document.createElement('div');cards.className='shell-courses';
   for(const c of courses){const b=button('',()=>launch('moderate',c),cards);b.className='shell-course';b.innerHTML=chart(c);const best=readBest(storage,c);const strong=document.createElement('strong');strong.textContent=c.name;const small=document.createElement('small');small.textContent=`${c.description} · ${c.windPreset}\n${best?time(best.time)+' · '+(medal(c,best.time)??'finished'):'no best yet'} · par ${time(c.par)}`;small.style.whiteSpace='pre-line';b.append(strong,small);}panel.append(cards);
  }else if(page==='settings'){
   button('Feel · sticks, sheets, crew & rumble',()=>show('feel'),actions,true);panel.append(actions);
   row(panel,'Camera','camera',['north-up','boat-up']);row(panel,'Keel · free sail, next start','keelType',['fixed','swing']);row(panel,'Coach line','coach');row(panel,'Sound','volume');row(panel,'Mute','muted');p('Time trials use the fixed keel.');
  }else if(page==='feel'){
   if(feel){feel.open=true;panel.append(feel);}p('Left / right adjusts · A toggles · B returns');
  }else if(page==='pause'){
   button('Sail on',()=>{show(null);shell.setPaused(false);},actions,true);button('Restart',()=>{shell.restart();finished=false;show(null);shell.setPaused(false);},actions);
   button('Settings',()=>{returnPage='pause';show('settings');},actions);button('Home',()=>{stopLesson();show('title');},actions);panel.append(actions);
  }else if(page==='results'&&shell.mode.kind==='trial'&&shell.run){
   const c=shell.mode.race.course,r=result(c,shell.run);p(`${c.name} · ${r.medal??'finished'}`);
   const stats=document.createElement('div');stats.className='shell-stats';
   for(const [v,k]of [[time(r.time),'time'],[(r.topSpeed/.514444).toFixed(1)+' kn','top speed'],[Math.round(r.potentialShare*100)+'%','potential'],[r.tacks,'tacks'],[r.gybes,'gybes'],[r.penalties+' s','penalties']]){const d=document.createElement('div');d.innerHTML=`<strong>${v}</strong><small>${k}</small>`;stats.append(d);}panel.append(stats);
   const splits=document.createElement('div');splits.className='shell-splits';splits.textContent=r.splits.map((s,i)=>`Mark ${i+1}  ${time(s)}  ${((r.splitDeltas??[])[i]??0)>=0?'+':''}${((r.splitDeltas??[])[i]??0).toFixed(2)} s`).join(' · ');panel.append(splits);
   button('Restart',()=>launch('moderate',courses.find(x=>x.id===c.id)),actions,true);button('Next course',()=>launch('moderate',courses[(courses.findIndex(x=>x.id===c.id)+1)%courses.length]),actions);button('Courses',()=>show('courses'),actions);panel.append(actions);
  }
  focus(page==='title'?0:1);
 }
 function chart(c:TrialCourse){
  const mid=(a:Vec2,b:Vec2)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});const pts=[mid(c.start.a,c.start.b),...c.targets.map(t=>t.kind==='mark'?t.mark.position:mid(t.gate.port,t.gate.starboard)),mid(c.finish.a,c.finish.b)];
  const minX=Math.min(...pts.map(p=>p.x))-130,maxX=Math.max(...pts.map(p=>p.x))+130,minY=Math.min(...pts.map(p=>p.y))-180,maxY=Math.max(...pts.map(p=>p.y))+180;
  const map=(p:Vec2)=>`${p.x},${-p.y}`, arrowScale=Math.max((maxX-minX)/2,maxY-minY)*.0025;
  return `<svg viewBox="${minX} ${-maxY} ${maxX-minX} ${maxY-minY}" role="img" aria-label="${c.name} chart, wind from ${Math.round(c.windDirection*180/Math.PI)} degrees"><g fill="#acd391" stroke="#f3e3b5" stroke-width="20">${islands.map(i=>`<polygon points="${i.outline.map(map).join(' ')}"/>`).join('')}</g><polyline points="${pts.map(map).join(' ')}" fill="none" stroke="#fffaf0" stroke-width="7" stroke-dasharray="16 10"/>${pts.map((p,i)=>`<circle cx="${p.x}" cy="${-p.y}" r="12" fill="${i===0?'#24494e':'#e8686b'}"/>`).join('')}<g transform="translate(${minX+55*arrowScale} ${-maxY+60*arrowScale}) scale(${arrowScale}) rotate(${c.windDirection*180/Math.PI})"><path d="M0 -30V30M-14 10L0 30L14 10" fill="none" stroke="#24494e" stroke-width="7"/></g></svg>`;
 }
 function drawLesson(){lessonNode?.remove();lessonNode=null;if(lesson<0)return;
  const box=document.createElement('div');box.className='shell-lesson';box.innerHTML='<svg viewBox="0 0 100 100" aria-label="trim ring"><circle cx="50" cy="50" r="38" fill="none" stroke="#cad6c8" stroke-width="8"/><path class="main" fill="none" stroke="#e8b85c" stroke-width="8"/><path class="jib" fill="none" stroke="#5caa94" stroke-width="8"/><circle class="stick" r="4" fill="#24494e"/></svg><div><small></small><p></p></div>';
  const mainArc=shell.settings.swapHalves?'top':'bottom',jibArc=shell.settings.swapHalves?'bottom':'top';
  const direction=shell.settings.reverseSweep?'left to right':'right to left';
  const sheetStick=shell.settings.swapSticks?'left':'right',[inWay,outWay]=shell.settings.reverseSweep?['up','down']:['down','up'];
  const easy=shell.settings.sheets!=='scoop'?[`Hold the ${sheetStick} stick ${inWay} to sheet the main in · Z.`,`Hold it ${outWay} to let the main out · X. The crew trims the jib.`,'',''] :undefined;
  const lines=easy?[`Steer with the ${shell.settings.swapSticks?'right':'left'} stick · ← → on keys.`,...easy,...lessonLines.slice(5)]:[`Steer with the ${shell.settings.swapSticks?'right':'left'} stick · ← → on keys.`,`Scoop the ${mainArc} rim ${direction} to haul the main · Z.`,`Scoop back along the ${mainArc} to ease the main · X.`,`The ${jibArc} arc hauls the jib · A.`,`Sweep back across the ${jibArc} to ease the jib · S.`,...lessonLines.slice(5)];
  const skipped=easySkipped(),shown=lesson+1-skipped.filter(i=>i<lesson).length;box.querySelector('small')!.textContent=`How to sail · ${shown} / ${lessonLines.length-skipped.length}`;box.querySelector('p')!.textContent=lines[lesson];button('skip',()=>{stopLesson();box.remove();},box);root.append(box);lessonNode=box;
 }
 function easySkipped(){return shell.settings.sheets!=='scoop'?[3,4]:[];} // the crew has the jib in easy sheets
 function advanceLesson(){lesson++;while(easySkipped().includes(lesson))lesson++;baseline=structuredClone(shell.boat);if(lesson>=lessonLines.length){stopLesson();show('pause');}else drawLesson();}
 const off=shell.on(e=>{if(e.kind==='restart'&&lesson>=0)baseline=structuredClone(shell.boat);if(!page&&((lesson===7&&e.kind==='tack')||(lesson===8&&e.kind==='gybe')))advanceLesson();});
 function adjust(el:HTMLElement,dir:number){if(el instanceof HTMLInputElement&&el.type==='range'){el.value=String(Number(el.value)+dir*Number(el.step||1));el.dispatchEvent(new Event('input',{bubbles:true}));}else if(el instanceof HTMLSelectElement){el.selectedIndex=(el.selectedIndex+dir+el.options.length)%el.options.length;el.dispatchEvent(new Event('change',{bubbles:true}));}}
 function nav(direction:number,horizontal=0,activate=false,back=false){if(!page)return;const es=elements(),el=document.activeElement as HTMLElement,i=es.indexOf(el);if(back){goBack();return;}if(direction)focus(i+direction);if(horizontal)adjust(el,horizontal);if(activate){if(el instanceof HTMLInputElement&&el.type==='range')return;if(el instanceof HTMLSelectElement)adjust(el,1);else el?.click();}}
 function key(e:KeyboardEvent){if(!page){if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();shell.setPaused(true);show('pause');}return;}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Space','Escape'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;nav(e.code==='ArrowDown'?1:e.code==='ArrowUp'?-1:0,e.code==='ArrowRight'?1:e.code==='ArrowLeft'?-1:0,['Enter','Space'].includes(e.code),e.code==='Escape');}}
 window.addEventListener('keydown',key,true);
 // Deep links are useful for replay tooling; ordinary visits open the title.
 if(!new URLSearchParams(location.search).has('course')&&!new URLSearchParams(location.search).has('play'))show('title');else show(null);
 if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{/* dev or unavailable */});
 return {
  get modal(){return !!page;},
  navigate(sample:MenuSample){connected=sample.connected;if(!connected)noticedPicker=false;if(sample.needsPicker&&!noticedPicker){noticedPicker=true;returnPage=page??'pause';show('feel');}const note=root.querySelector<HTMLElement>('[data-connection]');if(note)note.textContent=connected?'A to choose · B to go back':'Connect a pad, then press any button. Keys and touch work too.';
   const b=sample.buttons,edge=(i:number)=>!!b[i]&&!previousButtons[i];const y=Math.abs(sample.left.y)>.5?sample.left.y:sample.right.y,x=Math.abs(sample.left.x)>.5?sample.left.x:sample.right.x;
   const vertical=b[12]? -1:b[13]?1:y>.55?-1:y<-.55?1:0,horizontal=b[14]?-1:b[15]?1:x>.55?1:x<-.55?-1:0;
   if(!page&&edge(9)){shell.setPaused(true);show('pause');}else if(page==='pause'&&edge(9)){show(null);shell.setPaused(false);}else if(page){nav(!axisLatch?vertical:0,!axisLatch?horizontal:0,edge(0),edge(1));}if(!page&&lesson>=0&&edge(1)){stopLesson();lessonNode?.remove();lessonNode=null;}previousButtons=[...b];axisLatch=!!(vertical||horizontal);
   let ring=root.querySelector<HTMLElement>('.shell-restart');if(!page&&sample.restart>0&&sample.restart<1){if(!ring){ring=document.createElement('div');ring.className='shell-restart';ring.innerHTML='<span>restart</span>';root.append(ring);}ring.style.setProperty('--hold',String(sample.restart));}else ring?.remove();
  },
  update(s:Scene){
   if(s.run?.status==='finished'&&!finished){finished=true;show('results');}if(lastRun&&s.run?.status==='ready')finished=false;lastRun=s.run;
   if(lesson>=0&&!page){const b=s.current;const done=lesson===0?Math.abs(b.rudderAngle)>.18:lesson===1?b.mainTrim-baseline.mainTrim>.12:lesson===2?baseline.mainTrim-b.mainTrim>.12:lesson===3?b.jibTrim-baseline.jibTrim>.12:lesson===4?baseline.jibTrim-b.jibTrim>.12:lesson===5?Math.abs(b.trueWindAngle)<.5:lesson===6?Math.abs(b.trueWindAngle)>.85&&!b.main.luffing:false;if(done)advanceLesson();
    if(lessonNode){for(const [name,trim,sign]of [['main',b.mainTrim,1],['jib',b.jibTrim,-1]]as const){const a=trim*Math.PI;lessonNode.querySelector('.'+name)!.setAttribute('d',`M88 50 A38 38 0 ${trim>.999?1:0} ${(shell.settings.swapHalves?-sign:sign)===1?1:0} ${50+38*Math.cos(a)} ${50+sign*(shell.settings.swapHalves?-1:1)*38*Math.sin(a)}`);}const dot=lessonNode.querySelector('.stick')!;dot.setAttribute('cx',String(50+s.rightStick.x*38));dot.setAttribute('cy',String(50-s.rightStick.y*38));}
   }
  },
  dispose(){off();window.removeEventListener('keydown',key,true);if(feel)document.body.append(feel);root.remove();}
 };
}
