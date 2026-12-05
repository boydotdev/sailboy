import type { Vec2, Line, CourseTarget, BoatState } from '../core';
export const sub = (a:Vec2,b:Vec2):Vec2=>({x:a.x-b.x,y:a.y-b.y});
export const add = (a:Vec2,b:Vec2):Vec2=>({x:a.x+b.x,y:a.y+b.y});
export const mul = (a:Vec2,n:number):Vec2=>({x:a.x*n,y:a.y*n});
export const dot=(a:Vec2,b:Vec2)=>a.x*b.x+a.y*b.y;
export const cross=(a:Vec2,b:Vec2)=>a.x*b.y-a.y*b.x;
export const norm=(a:Vec2)=>Math.hypot(a.x,a.y);
export const unit=(a:Vec2)=>mul(a,1/(norm(a)||1));
export const mid=(a:Vec2,b:Vec2)=>mul(add(a,b),0.5);
export const center=(t:CourseTarget)=>t.kind==='mark'?t.mark.position:mid(t.gate.port,t.gate.starboard);
export const bow=(b:BoatState)=>add(b.position,{x:Math.sin(b.heading)*3.81,y:Math.cos(b.heading)*3.81});
/** Exact fraction along a swept segment; endpoints count once, reverse crossings never count. */
export function crossing(a:Vec2,b:Vec2,l:Line):number|undefined {
 const da=dot(sub(a,l.a),l.normal),db=dot(sub(b,l.a),l.normal);
 if(da>=0||db<0)return;
 const f=da/(da-db),q=add(a,mul(sub(b,a),f)),edge=sub(l.b,l.a),u=dot(sub(q,l.a),edge)/dot(edge,edge);
 if(u>=0&&u<=1)return f;
}
export function gateLine(t:Extract<CourseTarget,{kind:'gate'}>):Line { const {id,port:a,starboard:b}=t.gate,e=sub(b,a);return {id,a,b,normal:unit({x:-e.y,y:e.x})}; }
export function line(id:string,c:Vec2,normal:Vec2,width=60):Line {const n=unit(normal),r={x:n.y,y:-n.x};return{id,a:add(c,mul(r,-width/2)),b:add(c,mul(r,width/2)),normal:n};}
export function rounding(previous:Vec2,m:Vec2,next:Vec2,side:'port'|'starboard') {
 const incoming=unit(sub(m,previous)),outgoing=unit(sub(next,m)),sign=side==='port'?1:-1;
 const entry={x:sign*incoming.y,y:-sign*incoming.x},exit={x:sign*outgoing.y,y:-sign*outgoing.x};
 let sweep=sign*Math.atan2(cross(entry,exit),dot(entry,exit));if(sweep<=1e-6)sweep+=2*Math.PI;
 return {entry,exit,sign,sweep};
}
