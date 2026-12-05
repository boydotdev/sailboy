import type { BoatParams, ControlFrame, Settings } from './types';
export const neutralFrame = (): ControlFrame => ({ helm: 0, mainDelta: 0, jibDelta: 0, pause: false, restart: false, zoom: 0, map: false });
export const defaultSettings: Settings = {
 steering: 'wheel', sweepGain: 0.36, reverseSweep: false, swapHalves: false, swapSticks: false,
 grabRadius: 0.6, releaseRadius: 0.45, rudderExponent: 1.6, rudderRate: 140 * Math.PI / 180,
 rumble: true, assist: 'off', sheets: 'easy', camera: 'north-up', volume: 0.5, muted: false, keelType: 'fixed'
};
export function catalina25(keelType: BoatParams['keelType'] = 'fixed'): BoatParams {
 return { keelType, length: 7.62, waterlineLength: 6.76, beam: 2.44,
 draft: keelType === 'fixed' ? 1.22 : 1.52, mass: keelType === 'fixed' ? 2064 : 1882,
 ballast: keelType === 'fixed' ? 862 : 680.389, rigI: 8.84, rigJ: 3.20, rigP: 7.52, rigE: 2.92,
 mainArea: 10.7, jibArea: 14.6, hullSpeed: 6.31 * 0.514444 };
}
