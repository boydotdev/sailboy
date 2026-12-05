// The game without the browser: one boat in one world, stepped at a fixed 1/120 s. Everything here
// is a pure function of the mode, the settings and the control frames it is given, so the same
// frames replay to the same hash in Node and in the page. index.ts adds the DOM, the RAF loop and
// the debug handle; nothing in this file reads a clock, the DOM or Math.random.
import { catalina25, clamp, createFixedLoop, FIXED_DT, neutralFrame, stateHash } from '../core/index';
import type { BoatState, ControlFrame, RunState, Settings, WindPreset } from '../core/index';
import { bestTrim, createBoat, createSim, sheetToward } from '../sim/index';
import { anchors, createEnvironment } from '../world/index';
import type { ContactEvent, WorldEnvironment } from '../world/index';
import type { GameEvent, Mode, RaceModule } from './types';

export const FREE_SAIL_SEED = 2916;
/** Free sail leaves the harbour with a little way on (about 3 kn), as if just off the dock, so the helm answers at once. */
export const HARBOUR_SPEED = 1.5;
/** Crew hand speed on a sheet, sheet length per second: the keyboard's rate. */
export const CREW_SHEET_RATE = 0.6;
/** The crew keeps the main eased until she has steerage way (audit 2921: pinned from rest she skids). */
export const CREW_MAIN_UNTIL_SURGE = 0.8;
export const CREW_MAIN_EASED = 0.15;
/** Heel the crew eases the main to hold, in "crew trims both". */
export const CREW_HEEL_LIMIT = 25 * Math.PI / 180;
/** A gybe whose sheet impulse passes this is reported as a slam (sim README: ~20–40 controlled, 130 slam). */
export const BOOM_SLAM_IMPULSE = 60;
export const TIME_SCALES = [1, 2, 4] as const;
export type TimeScale = typeof TIME_SCALES[number];

export interface SessionOptions {
 mode?: Mode; settings: Settings;
 /** Called after every fixed step with the new state (rumble's ratchet and thumps). */
 afterStep?: (boat: BoatState) => void;
}

/** Wind-from bearing at a point and time. */
const windFrom = (env: WorldEnvironment, x: number, y: number, t: number) => { const w = env.wind(x, y, t); return Math.atan2(-w.x, -w.y); };

export function createSession(options: SessionOptions) {
 const settings = options.settings;
 let mode: Mode = options.mode ?? { kind: 'free', preset: 'moderate', seed: FREE_SAIL_SEED };
 let race: RaceModule | undefined, env!: WorldEnvironment, sim!: ReturnType<typeof createSim>;
 let boat!: BoatState, previous!: BoatState, run: RunState | undefined;
 let contacts: ContactEvent[] = [], events: GameEvent[] = [], stepEvents: GameEvent[] = [];
 let paused = false, boomCrossed = -1, timeScale: TimeScale = 1, pending = neutralFrame(), aground = new Set<string>();
 const loop = createFixedLoop();
 const listeners = new Set<(e: GameEvent) => void>();

 function build() {
  race = mode.kind === 'trial' ? mode.race : undefined;
  const preset: WindPreset = race ? race.course.windPreset : mode.kind === 'free' ? mode.preset : 'moderate';
  const seed = race ? race.course.seed : mode.kind === 'free' ? mode.seed : FREE_SAIL_SEED;
  const world = createEnvironment(seed, { preset, direction: race?.course.windDirection, obstacles: race?.obstacles ?? [] });
  // The sim calls response() exactly once per step; keep its contact list for events and race.
  env = { ...world, response: (b, p, dt) => { const r = world.response(b, p, dt); contacts = r.events; return r; } };
  sim = createSim(catalina25(race ? 'fixed' : settings.keelType));
  if (mode.kind !== 'free') timeScale = 1;
 }
 function spawn(): BoatState {
  const s = race ? race.course.spawn : { position: { x: anchors.harbourStart.x, y: anchors.harbourStart.y }, heading: anchors.harbourStart.heading, speed: HARBOUR_SPEED };
  return createBoat({ position: { ...s.position }, heading: s.heading, speed: s.speed, params: catalina25(race ? 'fixed' : settings.keelType),
   windFrom: windFrom(env, s.position.x, s.position.y, 0) });
 }
 function emit(e: GameEvent) { events.push(e); stepEvents.push(e); for (const l of listeners) l(e); }
 function restart() {
  const oldRace=race; build(); boat = spawn(); previous = boat; run = race?.start(oldRace===race?run:undefined); pending = neutralFrame(); loop.reset(); aground.clear(); boomCrossed = -1;
  emit({ kind: 'restart', time: 0 });
 }

 /** The crew's hands, when an assist is on. Same units and hand speed a player has. */
 function assisted(frame: ControlFrame): ControlFrame {
  // Easy sheets put the crew on the jib (task 2926): one sheet moving both sails could not keep the
  // jib drawing while the main is eased, so she could not be got moving, depowered or out of irons.
  if (settings.assist === 'off' && settings.sheets !== 'easy') return frame;
  const f = { ...frame };
  f.jibDelta = sheetToward(boat.jibTrim, bestTrim(boat, 'jib', sim.model), CREW_SHEET_RATE, FIXED_DT);
  if (settings.assist === 'both') {
   let target = boat.surge < CREW_MAIN_UNTIL_SURGE ? Math.min(CREW_MAIN_EASED, bestTrim(boat, 'main', sim.model)) : bestTrim(boat, 'main', sim.model);
   const excess = Math.abs(boat.heel) - CREW_HEEL_LIMIT;
   if (excess > 0) target = Math.min(target, boat.mainTrim - 4 * excess);
   f.mainDelta = sheetToward(boat.mainTrim, clamp(target), CREW_SHEET_RATE, FIXED_DT);
  }
  return f;
 }

 function detect(before: BoatState, after: BoatState) {
  const t = after.time, a = before.trueWindAngle, b = after.trueWindAngle;
  // Bow or stern through the wind: the heading-based TWA changes sign.
  if (a !== 0 && b !== 0 && Math.sign(a) !== Math.sign(b)) emit({ kind: Math.abs(b) < Math.PI / 2 ? 'tack' : 'gybe', time: t });
  // The boom coming across: armed when it changes side, reported when it lands on the sheet.
  // (gybeImpulse also rises when a sheet is hauled against the sail's swing; that is not a gybe.)
  if (after.boomAngle !== 0 && Math.sign(after.boomAngle) !== Math.sign(before.boomAngle) && before.boomAngle !== 0) boomCrossed = t;
  if (boomCrossed >= 0 && after.gybeImpulse > 1) { emit({ kind: 'boom', time: t, impulse: after.gybeImpulse, slam: after.gybeImpulse >= BOOM_SLAM_IMPULSE }); boomCrossed = -1; }
  else if (boomCrossed >= 0 && t - boomCrossed > 5) boomCrossed = -1;
  const now = new Set<string>();
  for (const c of contacts) {
   const key = c.kind + ':' + c.id;
   if (now.has(key)) continue; now.add(key);
   if (!aground.has(key)) emit({ kind: c.kind === 'grounding' ? 'aground' : c.kind, time: t, id: c.id, impulse: c.impulse });
  }
  if (after.grounded && !before.grounded && !now.has('grounding:keel')) { now.add('grounding:keel'); if (!aground.has('grounding:keel')) emit({ kind: 'aground', time: t, id: 'keel', impulse: 0 }); }
  if (!after.grounded && before.grounded) emit({ kind: 'afloat', time: t });
  // Contacts are latched while they last: one event per touch, not per hull sample or step.
  for (const k of aground) if (!now.has(k) && !(k === 'grounding:keel' && after.grounded)) aground.delete(k);
  for (const k of now) aground.add(k);
 }

 /** One fixed step with exactly this frame. */
 function step(frame: ControlFrame) {
  stepEvents = [];
  // Easy sheets: the held stick says where the mainsheet is; the step moves it there (hauling at
  // once, easing as fast as the wind lets the sail out, as for any sheet travel). The crew has the jib.
  const held = frame.sheetTarget === undefined ? frame : { ...frame, mainDelta: frame.mainDelta + clamp(frame.sheetTarget) - boat.mainTrim };
  const f = assisted(held);
  previous = boat; contacts = [];
  boat = sim.step(boat, f, env, FIXED_DT);
  detect(previous, boat);
  if (race && run) run = race.step(run, previous, boat, stepEvents, FIXED_DT);
  options.afterStep?.(boat);
  return f;
 }

 function accumulate(frame: ControlFrame) {
  pending = { ...frame, mainDelta: pending.mainDelta + frame.mainDelta, jibDelta: pending.jibDelta + frame.jibDelta, sheetTarget: frame.sheetTarget ?? pending.sheetTarget,
   pause: pending.pause || frame.pause, restart: pending.restart || frame.restart, map: pending.map || frame.map };
 }
 // Travel and edges reach the first step only; helm and the blade rate persist through catch-up steps.
 function consume() { const f = pending; pending = { ...neutralFrame(), helm: f.helm, rudderRate: f.rudderRate }; return f; }

 restart(); events = [];
 return {
  settings,
  get mode() { return mode; }, get boat() { return boat; }, get previous() { return previous; },
  get run() { return run; }, get race() { return race; }, get environment() { return env; }, get sim() { return sim; },
  get paused() { return paused; }, get timeScale() { return timeScale; },
  /** Events since the last drain (the painter and sound read these once per animation frame). */
  drain() { const e = events; events = []; return e; },
  on(listener: (e: GameEvent) => void) { listeners.add(listener); return () => listeners.delete(listener); },
  setMode(next: Mode) { mode = next; restart(); },
  restart,
  setPaused(value: boolean) { if (value !== paused) { paused = value; loop.reset(); pending = neutralFrame(); emit({ kind: 'pause', time: boat.time, paused }); } },
  setTimeScale(scale: TimeScale) { timeScale = mode.kind === 'free' && TIME_SCALES.includes(scale) ? scale : 1; },
  step,
  /** One animation frame: the frame read from input this frame, and the real seconds since the last.
   * Returns the steps taken and the interpolation alpha. Time scale runs the fixed loop that many
   * times, each capped at five steps, so 4x is up to twenty steps and never a bigger dt. */
  frame(frame: ControlFrame, elapsed: number) {
   if (frame.pause) this.setPaused(!paused);
   if (frame.restart) restart();
   if (paused) return { steps: 0, dropped: 0, alpha: 1 };
   accumulate(frame);
   let steps = 0, dropped = 0, alpha = 0;
   for (let i = 0; i < timeScale; i++) { const r = loop.advance(elapsed, () => { step(consume()); }); steps += r.steps; dropped += r.dropped; alpha = r.alpha; }
   return { steps, dropped, alpha };
  },
  /** Clear frame debt and pending input (after pause, hidden tab, or a scripted fixture). */
  settle() { loop.reset(); pending = neutralFrame(); },
  hash() { return stateHash({ boat, run: run ?? null }); },
 };
}
export type Session = ReturnType<typeof createSession>;
