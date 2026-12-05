import {it,expect} from 'vitest';
import {courses,sailCourse,totalTime,courseObstacles} from '../../../src/race';
import {depth,shoreDistance} from '../../../src/world';
import {mid,sub,dot,norm,center} from '../../../src/race/geometry';
it.each(courses)('$name sails cleanly and repeats exactly with its seed',c=>{
 const a=sailCourse(c),b=sailCourse(c);expect(a.run.status).toBe('finished');expect(b.hash).toBe(a.hash);expect(b.run).toEqual(a.run);
 expect(a.run.penalties).toBe(0);expect(a.groundings).toBe(0);expect(a.minimumDepth).toBeGreaterThan(2.3);
 expect(totalTime(a.run)).toBe(c.par);expect(c.par).toBeGreaterThanOrEqual(120);expect(c.par).toBeLessThanOrEqual(c.id==='grand-tour'?3600:600);
 expect(a.run.splits).toHaveLength(c.targets.length);expect(a.run.ghostTrack!.length).toBeGreaterThan(200);
},30000);
it('spawns 80 m behind directed starts, all buoys and direct legs have keel clearance',()=>{
 for(const c of courses){
  expect(dot(sub(mid(c.start.a,c.start.b),c.spawn.position),c.start.normal)).toBeCloseTo(80);
  for(const b of courseObstacles(c)){expect(depth(b.position.x,b.position.y),b.id).toBeGreaterThan(2.3);expect(shoreDistance(b.position.x,b.position.y),b.id).toBeGreaterThan(4);}
  const points=[c.spawn.position,mid(c.start.a,c.start.b),...c.targets.map(center),mid(c.finish.a,c.finish.b)];
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.ceil(norm(sub(b,a))/5);for(let j=0;j<=n;j++){const x=a.x+(b.x-a.x)*j/n,y=a.y+(b.y-a.y)*j/n;expect(depth(x,y),`${c.id} leg ${i} at ${x},${y}`).toBeGreaterThan(2.3);}}
 }
});
