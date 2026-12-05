// The game loop without the browser: the sea trial, replay through the whole loop, zero-frame
// stick-to-state, assists, keel and steering settings, time scale and the race seam.
import { describe, expect, it } from 'vitest';
import { defaultSettings, FIXED_DT, neutralFrame } from '../../../src/core';
import type { RunState, Settings } from '../../../src/core';
import { createSession, CREW_HEEL_LIMIT } from '../../../src/game/session';
import { createHeadlessPad } from '../../../src/game/headless';
import { createJourney } from '../../../src/game/journey';
import { createPilot } from '../../../src/game/pilot';
import type { GameEvent, RaceModule } from '../../../src/game/types';
import { sampleCourse } from '../../../src/race';

const DEG = Math.PI / 180;
const fresh = (over: Partial<Settings> = {}): Settings => ({ ...defaultSettings, ...over });

describe.each(['scoop', 'easy'] as const)('sea trial through the sticks, %s sheets (moderate northerly, free-sail seed)', sheets => {
 const settings = fresh({ sheets }), session = createSession({ settings }), pad = createHeadlessPad(settings);
 const journey = createJourney(settings, session.sim.model), events: GameEvent[] = [];
 session.on(e => events.push(e));
 let frames = 0;
 while (!journey.finished && frames < 60 * 60 * 45) { session.frame(pad.read(journey.frame(session.boat, session.environment)), frames ? 1 / 60 : 0); frames++; }
 const leg = (name: string) => journey.legs.find(l => l.name === name)!;

 it('every stage reaches its goal', () => {
  expect(journey.finished).toBe(true);
  expect(journey.legs.filter(l => l.timedOut).map(l => l.name)).toEqual(['aground']); // the scripted 6 s sit on the sand
 });
 it('two tacks, a gybe, aground on Long Sandy and off again, in that order', () => {
  const kinds = events.map(e => e.kind).filter(k => ['tack', 'gybe', 'aground', 'afloat'].includes(k));
  expect(kinds).toEqual(['tack', 'tack', 'gybe', 'aground', 'afloat']);
  const aground = leg('aground').position;
  expect(aground.x).toBeGreaterThan(530); expect(aground.x).toBeLessThan(1000); expect(aground.y).toBeLessThan(-600);
 });
 it('tacks with two-thirds helm keep 55–75% of entry speed and do not stall (PHYSICS.md)', () => {
  for (const name of ['tack 1', 'tack 2']) {
   const t = leg(name);
   expect(t.end - t.start).toBeLessThan(9);
   expect(t.minSpeed / t.startSpeed).toBeGreaterThan(0.55); expect(t.minSpeed / t.startSpeed).toBeLessThan(0.75);
  }
 });
 it.runIf(sheets === 'scoop')('the right stick trims in a handful of sweeps, not a flurry', () => {
  expect(leg('sheet in for gybe').sweeps).toBeLessThanOrEqual(4); // ~0.1 → 0.75 of the main
  expect(leg('beat, port tack').sweeps / (leg('beat, port tack').end - leg('beat, port tack').start)).toBeLessThan(1);
 });
});

describe('the loop', () => {
 // Irregular frames: 60 Hz, 144 Hz, a 30 Hz hitch and a 200 ms stall the five-step cap drops.
 const elapsed = (i: number) => i === 0 ? 0 : [1 / 60, 1 / 144, 1 / 30, 1 / 60, 0.2, 1 / 60][i % 6];
 function run(log: number[][]) {
  const settings = fresh(), s = createSession({ settings }), pad = createHeadlessPad(settings);
  log.forEach((axes, i) => s.frame(pad.read(axes), elapsed(i)));
  return s;
 }
 it('replays a stick log to the same hash, frame for frame', () => {
  const settings = fresh(), s = createSession({ settings }), pad = createHeadlessPad(settings);
  const j = createJourney(settings, s.sim.model), log: number[][] = [];
  for (let i = 0; i < 4000; i++) { const axes = j.frame(s.boat, s.environment); log.push(axes); s.frame(pad.read(axes), elapsed(i)); }
  expect(run(log).hash()).toBe(s.hash());
  expect(run(log).hash()).toBe(run(log).hash());
 });
 it('a stick sample reaches the sim in the frame it is read: zero frames buffered', () => {
  const settings = fresh({ sheets: 'scoop' }), s = createSession({ settings }), pad = createHeadlessPad(settings);
  s.frame(pad.read([0, 0, 0, 0]), 0);
  const before = s.boat;
  s.frame(pad.read([1, 0, 1, 0]), 1 / 60); // rudder hard over; right stick grabs the rim (no travel)
  expect(s.boat.rudderAngle).toBeGreaterThan(before.rudderAngle);
  expect(s.boat.mainTrim).toBe(before.mainTrim);
  const grabbed = s.boat;
  s.frame(pad.read([1, 0, 0, 1]), 1 / 60); // quarter sweep along the bottom: s 0 → 0.5
  expect(s.boat.mainTrim - grabbed.mainTrim).toBeCloseTo(0.18, 12);
 });
 it('travel read in a frame with no step is kept for the next step, never lost or doubled', () => {
  const settings = fresh({ sheets: 'scoop' }), s = createSession({ settings }), pad = createHeadlessPad(settings);
  s.frame(pad.read([0, 0, 0, 0]), 0); s.frame(pad.read([0, 0, 1, 0]), 1 / 60);
  const t0 = s.boat.mainTrim, time = s.boat.time;
  expect(s.frame(pad.read([0, 0, 0, 1]), FIXED_DT / 4).steps).toBe(0);
  expect(s.boat.mainTrim).toBe(t0);
  s.frame(pad.read([0, 0, 0, 1]), FIXED_DT);
  expect(s.boat.mainTrim - t0).toBeCloseTo(0.18, 12); expect(s.boat.time).toBeCloseTo(time + 2 * FIXED_DT - FIXED_DT, 12);
 });
 it('easy sheets: the held stick is the mainsheet in the frame it is read; at rest it commands nothing; the crew has the jib', () => {
  const settings = fresh(), s = createSession({ settings }), pad = createHeadlessPad(settings);
  expect(settings.sheets).toBe('easy');
  s.frame(pad.read([0, 0, 0, 0]), 0);
  s.frame(pad.read([0, 0, 0, 1]), 1 / 60); // held fully down (API y down-positive): block-to-block
  expect(s.boat.mainTrim).toBe(1);
  const jib = s.boat.jibTrim; s.frame({ ...pad.read([0, 0, 0, 1]), jibDelta: 0.3 }, 1 / 60); expect(Math.abs(s.boat.jibTrim - jib)).toBeLessThan(0.05); // player jib travel overruled
  s.frame(pad.read([0, 0, 0.3, -1]), 1 / 60); // fully up: both let out, x ignored
  expect(s.boat.mainTrim).toBe(0);
  s.frame(pad.read([0, 0, 0, 0.12 + 0.88 * 0.5]), 1 / 60); // halfway down: three quarters in
  expect(s.boat.mainTrim).toBeCloseTo(0.75, 12);
  const held = s.boat.mainTrim;
  for (let i = 0; i < 30; i++) s.frame(pad.read([0, 0, 0.05, 0.1]), 1 / 60); // inside the dead zone: nothing
  expect(s.boat.mainTrim).toBe(held);
  expect(s.frame({ ...pad.read([0, 0, 0, 0]), mainDelta: -0.1 }, 1 / 60).steps).toBeGreaterThan(0); // keys still work at rest
  expect(s.boat.mainTrim).toBeCloseTo(held - 0.1, 12);
 });
 it('2x and 4x run two and four times the steps per frame, in free sailing only', () => {
  const s = createSession({ settings: fresh() });
  for (const scale of [1, 2, 4] as const) { s.setTimeScale(scale); s.settle(); expect(s.frame(neutralFrame(), 1 / 60).steps).toBe(2 * scale); }
  s.setMode({ kind: 'trial', race: stubRace() }); s.setTimeScale(4);
  expect(s.timeScale).toBe(1);
 });
 it('pause stops stepping and restart puts her back in the harbour', () => {
  const s = createSession({ settings: fresh() }), events: GameEvent[] = []; s.on(e => events.push(e));
  s.frame(neutralFrame(), 0.05);
  const start = s.boat.time;
  s.frame({ ...neutralFrame(), pause: true }, 0.05); expect(s.paused).toBe(true);
  s.frame(neutralFrame(), 0.05); expect(s.boat.time).toBe(start);
  s.frame({ ...neutralFrame(), restart: true }, 0.05); expect(s.boat.time).toBe(0);
  expect(events.map(e => e.kind)).toEqual(['pause', 'restart']);
 });
});

describe('settings that reach the sim and the input', () => {
 it('assists are off by default', () => { expect(defaultSettings.assist).toBe('off'); });
 function sail(assist: Settings['assist'], preset: 'moderate' | 'fresh', seconds: number, jibInput = 0) {
  const s = createSession({ settings: fresh({ assist }), mode: { kind: 'free', preset, seed: 3 } }), pilot = createPilot(s.settings, s.sim.model), pad = createHeadlessPad(s.settings);
  let maxHeel = 0;
  // The player only steers: south out of the harbour and its lee, then a beam reach west.
  while (s.boat.time < seconds) {
   const f = pad.read(pilot.frame(s.boat, s.environment, s.boat.time < 120 ? { toward: { x: 0, y: -1000 } } : { twa: 90 * DEG }).axes);
   s.frame({ ...f, jibDelta: f.jibDelta + jibInput }, 1 / 60);
   if (s.boat.time > 130) maxHeel = Math.max(maxHeel, Math.abs(s.boat.heel));
  }
  return { s, maxHeel };
 }
 it('crew trims the jib: it sets the jib for the wind and overrules the player on that sheet', () => {
  const { s } = sail('jib', 'moderate', 180, 0.01);
  expect(Math.abs(s.boat.jib.attackAngle)).toBeLessThan(25 * DEG);
  expect(s.boat.jib.luffing).toBe(false);
  expect(s.boat.mainTrim).toBe(createSession({ settings: fresh() }).boat.mainTrim); // the main is still the player's
 });
 it('crew trims both: a child can just steer, and in fresh wind she is kept on her feet', () => {
  const { s, maxHeel } = sail('both', 'fresh', 220);
  expect(s.boat.speed).toBeGreaterThan(5 * 0.514444);
  expect(maxHeel).toBeLessThan(CREW_HEEL_LIMIT + 5 * DEG);
 });
 it('the swing keel reaches the sim', () => {
  expect(createSession({ settings: fresh({ keelType: 'swing' }) }).sim.model.mass).toBe(1882);
  expect(createSession({ settings: fresh() }).sim.model.mass).toBe(2064);
 });
 it('tiller mode reverses the stick: stick right is tiller to starboard, bow to port', () => {
  for (const steering of ['wheel', 'tiller'] as const) {
   const settings = fresh({ steering }), s = createSession({ settings }), pad = createHeadlessPad(settings);
   s.frame(pad.read([0.8, 0, 0, 0]), 0); s.frame(pad.read([0.8, 0, 0, 0]), 0.05);
   expect(Math.sign(s.boat.rudderAngle)).toBe(steering === 'wheel' ? 1 : -1);
  }
 });
});

function stubRace(): RaceModule & { calls: number } {
 // The stand-in course's geometry, spawned in open water north of the group with a buoy dead ahead.
 return { course: { ...sampleCourse, spawn: { position: { x: 0, y: 1500 }, heading: Math.PI / 2, speed: 2 } }, obstacles: [{ id: 'buoy-a', position: { x: 12, y: 1500 }, radius: 1 }], calls: 0,
  start: (): RunState => ({ status: 'ready', nextTarget: 0, elapsed: 0, splits: [], penalties: 0, topSpeed: 0, tacks: 0, gybes: 0, potentialSpeedSum: 0, samples: 0 }),
  step(run, previous, current, events) {
   this.calls++;
   expect(current.time - previous.time).toBeCloseTo(FIXED_DT, 12);
   return { ...run, elapsed: run.elapsed + FIXED_DT, penalties: run.penalties + events.filter(e => e.kind === 'buoy').length * 5, topSpeed: Math.max(run.topSpeed, current.speed) };
  } };
}
describe('the race seam', () => {
 it('a trial spawns at the course, owns its buoys as obstacles and gets every step', () => {
  const race = stubRace(), s = createSession({ settings: fresh(), mode: { kind: 'trial', race } }), events: GameEvent[] = [];
  s.on(e => events.push(e));
  expect(s.boat.position).toEqual({ x: 0, y: 1500 });
  for (let i = 0; i < 600; i++) s.step(neutralFrame()); // heading east at 2 m/s onto the buoy
  expect(race.calls).toBe(600); expect(s.run!.elapsed).toBeCloseTo(5, 9);
  const buoy = events.filter(e => e.kind === 'buoy');
  expect(buoy.length).toBe(1); expect(s.run!.penalties).toBe(5);
 });
});
