import type { Environment } from '../core';
import { depth, shoreDistance } from './terrain';
import { createWind } from './wind';
import type { WindOptions } from './wind';
import { contactResponse } from './contacts';
import type { CircleObstacle, ContactResponse } from './contacts';
export * from './chart';
export { shoreDistance, depth, coastDistance, exactShoreDistance, terrainField } from './terrain';
export { createWind } from './wind';
export type { WindOptions, WindSample } from './wind';
export type { CircleObstacle, ContactEvent, ContactResponse } from './contacts';
export interface WorldOptions extends WindOptions { obstacles?: readonly CircleObstacle[] }
export interface WorldEnvironment extends Environment {
 response(...args: Parameters<Environment['response']>): ContactResponse;
 windSample: ReturnType<typeof createWind>['sample'];
}
export function createEnvironment(seed=2916,options:WorldOptions={}):WorldEnvironment {
 const wind=createWind(seed,options);
 // Snapshot callers' obstacle data; later edits cannot alter an existing replay environment.
 const obstacles=(options.obstacles??[]).map(o=>({...o,position:{...o.position}}));
 return { seed,wind:wind.wind,windSample:wind.sample,depth,shoreDistance,
  response:(boat,params,dt)=>contactResponse(boat,params,dt,obstacles) };
}
