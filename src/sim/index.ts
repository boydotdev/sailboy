// Public face of the physics module. See README.md.
export { createBoat, createSim, sheetLimit, trimForAngle } from './boat';
export type { BoatOptions } from './boat';
export { createModel } from './model';
export type { BoatModel, SailGeometry, FoilGeometry } from './model';
export * from './environment';
export * from './helm';
export * from './polar';
