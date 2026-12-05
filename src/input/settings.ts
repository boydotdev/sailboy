import type { Settings } from '../core';
export const FEEL_STORAGE_KEY = 'sailboy.feel.v1';
export const feelKeys = ['steering', 'sweepGain', 'reverseSweep', 'swapHalves', 'swapSticks', 'grabRadius', 'releaseRadius', 'rudderExponent', 'rudderRate', 'rumble', 'assist', 'sheets'] as const;
export function feelValues(settings: Settings) { return Object.fromEntries(feelKeys.map(key => [key, settings[key]])); }
export function saveFeel(storage: Storage, settings: Settings) { try { storage.setItem(FEEL_STORAGE_KEY, JSON.stringify(feelValues(settings))); } catch { /* Private storage may be unavailable. */ } }
export function loadFeel(storage: Storage, settings: Settings) {
 try {
 const saved = JSON.parse(storage.getItem(FEEL_STORAGE_KEY) ?? '{}');
 for (const key of feelKeys) {
 const value = saved[key];
 if (typeof value !== typeof settings[key]) continue;
 if (typeof value === 'number' && !Number.isFinite(value)) continue;
 if (key === 'steering' && !['wheel', 'tiller'].includes(value)) continue;
 if (key === 'assist' && !['off', 'jib', 'both'].includes(value)) continue;
 if (key === 'sheets' && !['easy', 'scoop'].includes(value)) continue;
 Object.assign(settings, { [key]: value });
 }
 settings.sweepGain = Math.max(0.01, Math.min(1, settings.sweepGain));
 settings.grabRadius = Math.max(0.1, Math.min(1, settings.grabRadius));
 settings.releaseRadius = Math.max(0.01, Math.min(settings.grabRadius - 0.01, settings.releaseRadius));
 settings.rudderExponent = Math.max(0.2, Math.min(4, settings.rudderExponent));
 settings.rudderRate = Math.max(0.1, Math.min(10, settings.rudderRate));
 } catch { /* Ignore malformed local settings. */ }
}
