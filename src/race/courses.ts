import type { Course, CourseTarget, Vec2, WindPreset } from '../core';
import { anchors as a } from '../world';
import { add, sub, unit, mul, line, center } from './geometry';
import pars from './pars.json';
export interface TrialCourse extends Course { windDirection:number; par:number; description:string; tackWidth:number; revision:number }
const v=(x:number,y:number):Vec2=>({x,y});
const mark=(id:string,p:Vec2,side:'port'|'starboard'='port'):CourseTarget=>({kind:'mark',mark:{id,position:p,radius:1,side}});
const gate=(id:string,p:Vec2,n:Vec2,width=45):CourseTarget=>{const l=line(id,p,n,width);return{kind:'gate',gate:{id,port:l.a,starboard:l.b}}};
function course(id:string,name:string,description:string,start:Vec2,targets:CourseTarget[],finish:Vec2,windPreset:WindPreset,windDirection=0,tackWidth=85):TrialCourse {
 const initial=unit(sub(center(targets[0]),start)),last=unit(sub(finish,center(targets.at(-1)!)));
 const par=(pars as Record<string,number>)[id]??0;
 return {id,name,description,revision:1,windPreset,windDirection,seed:2924+id.length*101,par,tackWidth,
 start:line(id+'-start',start,initial,tackWidth<30?50:80),finish:line(id+'-finish',finish,last,tackWidth<30?50:80),targets,
 spawn:{position:add(start,mul(initial,-80)),heading:Math.atan2(initial.x,initial.y),speed:2.4},
 medalTimes:{gold:par*0.95,silver:par*1.12,bronze:par*1.6}};
}
export const courses:TrialCourse[]=[
 course('harbour-hop','Harbour Hop','out and back on a beam reach',v(a.harbourStart.x,-340),[mark('hop',v(340,-340),'starboard')],v(20,-340),'moderate'),
 course('windward-leeward','Windward–Leeward','beat up, gybe home',v(-250,a.windwardArea.y-300),[mark('windward',v(-250,a.windwardArea.y+80))],v(-250,a.windwardArea.y-300),'moderate'),
 course('triangle','Triangle','a beat and two reaches',v(250,a.windwardArea.y-300),[mark('triangle-top',v(250,1740),'starboard'),mark('triangle-wing',v(570,1450),'starboard')],v(250,1400),'moderate'),
 course('crumbs-slalom','Crumbs Slalom','gates through the wind shadows',v(-1020,-250),[
 gate('crumb-1',a.crumb1,v(120,-15),55),gate('crumb-2',a.crumb2,v(130,-90),55),gate('crumb-3',a.crumb3,v(120,100),55),gate('crumb-4',a.crumb4,v(120,-145),55),gate('crumb-5',a.crumb5,v(110,110),55),gate('crumb-6',a.crumb6,v(100,-165),55),gate('crumb-7',a.crumb7,v(140,-90),55)],v(-60,-590),'fresh',-Math.PI/4,35),
 course('lighthouse-lap','Lighthouse Lap','every point of sail round the rock',v(1030,-50),[
 mark('light-east',v(a.lighthouseRock.x+140,0)),mark('light-north',v(1390,220)),mark('light-west',v(1090,220))],v(1030,-50),'fresh'),
 course('the-narrows','The Narrows','short-tack up the channel',v(a.narrowsSouth.x,-160),[
 gate('narrows-1',v(250,0),v(0,1),55),gate('narrows-2',v(250,180),v(0,1),55)],v(a.narrowsNorth.x,380),'fresh',0,20),
 course('grand-tour','Grand Tour','once round the whole archipelago',v(-350,-760),[
 mark('tour-sandy-west',v(440,-1000)),mark('tour-sandy-east',v(1180,-1000)),mark('tour-light',v(1480,240)),mark('tour-north',v(550,750)),mark('tour-sisters-east',v(-650,720)),mark('tour-sisters-west',v(-1200,600)),mark('tour-crumbs',v(-1150,-600))],v(-350,-760),'fresh',0,90),
];
export const courseById=(id:string)=>courses.find(c=>c.id===id);
/** Compatibility for foundation fixtures. */
export const sampleCourse:Course=courses[0];
