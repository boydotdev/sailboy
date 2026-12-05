// The look's logic that is not pixels: the camera (follow, lead, zoom, boat-up, map) and how a sail
// is read (luffing / about right / stalled), which the boat and the trim ring both draw from.
import { describe, expect, it } from 'vitest';
import { createCamera, targetView, toScreen, toWorld, worldMatrix, baseScale, mapScale, LEAD_SECONDS } from '../../../src/render/camera';
import type { CameraInput } from '../../../src/render/camera';
import { readTrim } from '../../../src/render/trim';
import type { SailReadout } from '../../../src/core';

const input = (over: Partial<CameraInput> = {}): CameraInput => ({ width: 844, height: 390, position: { x: 100, y: -200 }, heading: Math.PI / 2,
 velocity: { x: 0, y: 0 }, speed: 0, dt: 1 / 60, zoom: 1, tactical: false, map: false, mode: 'north-up', ...over });

describe('camera', () => {
 it('maps world to screen and back, north up and boat-up', () => {
  for (const rotation of [0, -1.1]) {
   const v = { ...targetView(input()), rotation };
   const p = { x: 130, y: -170 }, back = toWorld(v, toScreen(v, p));
   expect(back.x).toBeCloseTo(p.x, 9); expect(back.y).toBeCloseTo(p.y, 9);
   const m = worldMatrix(v), s = toScreen(v, p);
   expect(m[0] * p.x + m[2] * p.y + m[4]).toBeCloseTo(s.x, 9); expect(m[1] * p.x + m[3] * p.y + m[5]).toBeCloseTo(s.y, 9);
  }
  // North is up on screen in north-up.
  const v = targetView(input()); expect(toScreen(v, { x: 100, y: -190 }).y).toBeLessThan(toScreen(v, { x: 100, y: -200 }).y);
 });
 it('boat-up puts the bow at the top of the screen', () => {
  const v = targetView(input({ mode: 'boat-up', heading: 2.3 })), ahead = { x: 100 + Math.sin(2.3) * 10, y: -200 + Math.cos(2.3) * 10 };
  const a = toScreen(v, ahead), c = toScreen(v, { x: 100, y: -200 });
  expect(a.x - c.x).toBeCloseTo(0, 9); expect(a.y).toBeLessThan(c.y);
 });
 it('leads in the direction of travel, bounded to a fifth of the short side', () => {
  const slow = targetView(input({ velocity: { x: 1, y: 0 }, speed: 1 }));
  expect(slow.centre.x - 100).toBeCloseTo(LEAD_SECONDS, 9);
  const fast = targetView(input({ velocity: { x: 0, y: 50 }, speed: 3 }));
  expect(fast.centre.y + 200).toBeCloseTo(0.2 * 390 / fast.scale, 6);
 });
 it('zooms out with speed, on the shoulder zoom and for the tactical view; fits the map', () => {
  const rest = targetView(input()).scale;
  expect(rest).toBeCloseTo(baseScale(844, 390), 12);
  expect(targetView(input({ speed: 3.25 })).scale).toBeLessThan(rest);
  expect(targetView(input({ zoom: 2 })).scale).toBeCloseTo(2 * rest, 12);
  expect(targetView(input({ tactical: true })).scale).toBeLessThan(0.4 * rest);
  const map = targetView(input({ map: true })); expect(map.scale).toBe(mapScale(844, 390)); expect(map.mapBlend).toBe(1);
 });
 it('follows smoothly, holds still with no time, and snaps on restart', () => {
  const cam = createCamera(); cam.update(input());
  const moved = cam.update(input({ position: { x: 140, y: -200 } }));
  expect(moved.centre.x).toBeGreaterThan(100); expect(moved.centre.x).toBeLessThan(140);
  const held = cam.update(input({ position: { x: 140, y: -200 }, dt: 0 }));
  expect(held.centre.x).toBe(moved.centre.x);
  expect(cam.update(input({ position: { x: 900, y: 900 }, snap: true })).centre).toEqual({ x: 900, y: 900 });
 });
});

const sail = (attackDeg: number, awaDeg: number, flags: Partial<SailReadout> = {}): SailReadout => ({ apparentWind: { x: 0, y: 0 },
 apparentWindAngle: awaDeg * Math.PI / 180, attackAngle: attackDeg * Math.PI / 180, luffing: false, stalled: false, load: 0, ...flags });

describe('reading the trim', () => {
 it('says what the sim flags say', () => {
  expect(readTrim('main', sail(2, 40, { luffing: true })).word).toBe('luffing');
  expect(readTrim('jib', sail(35, 60, { stalled: true })).word).toBe('stalled');
  expect(readTrim('main', sail(15, 50)).word).toBe('about right');
 });
 it('shades toward the luff or the stall continuously between the flags', () => {
  const near = readTrim('main', sail(5, 50)).flow, mid = readTrim('main', sail(14, 50)).flow, deep = readTrim('main', sail(27, 50)).flow;
  expect(near).toBeLessThan(mid); expect(mid).toBeLessThan(deep);
  expect(near).toBeLessThan(-0.5); expect(deep).toBeGreaterThan(0.5);
 });
 it('does not call a sail stalled on a run, where standing square to the wind is its best', () => {
  expect(readTrim('main', sail(85, 170, { stalled: true })).word).toBe('about right');
 });
});
