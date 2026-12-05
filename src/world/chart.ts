import type { Vec2 } from '../core';
export interface Island { id: string; name: string; outline: Vec2[]; shelf: number; kind: 'island' | 'rock' | 'sand' }
const points = (pairs: number[][]): Vec2[] => pairs.map(([x, y]) => ({ x, y }));
/** Authored metres, east/north. No procedural coastline. Shelf = distance to 10 m depth. */
export const islands: Island[] = [
 { id: 'home', name: 'Home Island', shelf: 32, kind: 'island', outline: points([[-190,-220],[-220,-100],[-210,110],[-170,350],[-95,440],[100,440],[195,400],[200,250],[195,100],[200,-80],[200,-200],[125,-250],[95,-160],[20,-130],[-55,-160],[-75,-270]]) },
 { id: 'east', name: 'East Holm', shelf: 26, kind: 'island', outline: points([[300,-200],[300,-80],[300,100],[300,250],[300,400],[365,455],[490,420],[555,280],[540,80],[500,-150],[405,-255]]) },
 { id: 'sister-west', name: 'West Sister', shelf: 20, kind: 'island', outline: points([[-990,300],[-1010,370],[-970,450],[-895,470],[-835,420],[-835,340],[-900,295]]) },
 { id: 'sister-east', name: 'East Sister', shelf: 20, kind: 'island', outline: points([[-725,340],[-725,420],[-665,465],[-585,440],[-550,365],[-590,300],[-670,295]]) },
 { id: 'long-sandy', name: 'Long Sandy', shelf: 180, kind: 'sand', outline: points([[530,-700],[640,-655],[800,-670],[970,-715],[1000,-760],[875,-800],[700,-785],[560,-755]]) },
 { id: 'lighthouse', name: 'Lighthouse Rock', shelf: 15, kind: 'rock', outline: points([[1210,90],[1225,125],[1265,130],[1295,100],[1285,65],[1240,55]]) },
 ...[
 [-900,-320,18],[-770,-410,14],[-650,-310,12],[-530,-460,20],[-420,-345,10],[-320,-510,16],[-180,-600,13],
 ].map(([x,y,r], i): Island => ({ id: `crumb-${i+1}`, name: `Crumb ${i+1}`, shelf: 12, kind: 'rock', outline: points([[x-r,y-r*0.45],[x-r*0.4,y+r*0.9],[x+r*0.65,y+r],[x+r,y-r*0.3],[x,y-r]]) })),
];
export interface Anchor extends Vec2 { heading?: number; clearance: number }
/** All anchors are water, including lighthouse/crumb rounding centres (never rock centres). */
export const anchors = {
 harbourStart: { x: 20, y: -205, heading: Math.PI, clearance: 30 },
 narrowsSouth: { x: 250, y: -200, clearance: 30 },
 narrowsNorth: { x: 250, y: 400, clearance: 30 },
 sistersGap: { x: -780, y: 380, clearance: 30 },
 crumb1: { x: -900, y: -265, clearance: 20 },
 crumb2: { x: -770, y: -355, clearance: 20 },
 crumb3: { x: -650, y: -255, clearance: 20 },
 crumb4: { x: -530, y: -400, clearance: 20 },
 crumb5: { x: -420, y: -290, clearance: 20 },
 crumb6: { x: -320, y: -455, clearance: 20 },
 crumb7: { x: -180, y: -545, clearance: 20 },
 lighthouseRock: { x: 1250, y: 195, clearance: 30 },
 windwardArea: { x: 0, y: 1700, clearance: 700 },
} satisfies Record<string, Anchor>;
export const dock = { from: { x: 20, y: -133 }, to: { x: 20, y: -163 }, width: 4 };
export const narrows = { south: anchors.narrowsSouth, north: anchors.narrowsNorth };
export const seaRadius = 4000;
