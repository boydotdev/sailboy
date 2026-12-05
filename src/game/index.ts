// Composition root: input → session (sim + world + assists + race) → painter and sound. The loop is
// ARCHITECTURE.md's: read the pad, keys and touches once at the top of the animation frame; step
// the fixed 1/120 s loop as often as the elapsed time needs (at most five steps per pass, the rest
// dropped; 2x/4x run the pass two or four times); paint between the last two states. Input read
// in a frame reaches that frame's first step. See README.md for the seams.
import { clamp, defaultSettings, FIXED_DT, neutralFrame } from '../core/index';
import type { BoatState, ControlFrame, Scene, Settings, WindPreset } from '../core/index';
import { createInput } from '../input/index';
import { dock, islands, depth, shoreDistance, seaRadius } from '../world/index';
import { createRenderer } from '../render/index';
import { createUI } from '../ui/index';
import { createAudio } from '../audio/index';
import { createSession, FREE_SAIL_SEED } from './session';
import type { TimeScale } from './session';
import type { GameEvent, GameShell, Mode } from './types';
import { createPilot } from './pilot';
import { createJourney } from './journey';
import { createHeadlessPad } from './headless';
import { courseById, createRace, readBest, saveBest, ghostAt } from '../race';
import type { BestRun } from '../race';
export type { GameEvent, GameShell, Mode, RaceModule } from './types';

const PRESETS: WindPreset[] = ['light', 'moderate', 'fresh', 'gusty'];
const canvas = document.querySelector<HTMLCanvasElement>('#sea')!;
const settings: Settings = { ...defaultSettings };
const input = createInput(window, settings);
// URL switches for free sailing and the settings the Feel panel does not carry (shell replaces these).
const query = new URLSearchParams(location.search);
if (query.get('keel') === 'swing' || query.get('keel') === 'fixed') settings.keelType = query.get('keel') as Settings['keelType'];
if (query.get('steering') === 'tiller' || query.get('steering') === 'wheel') settings.steering = query.get('steering') as Settings['steering'];
if (['off', 'jib', 'both'].includes(query.get('assist') ?? '')) settings.assist = query.get('assist') as Settings['assist'];
// The look (2923): boat-up camera and the coach line, until the shell's settings carry them.
if (query.get('camera') === 'boat-up') settings.camera = 'boat-up';
if (query.get('coach') === '1') settings.coach = true;
const startPreset = PRESETS.includes(query.get('wind') as WindPreset) ? query.get('wind') as WindPreset : 'moderate';
const startSeed = Number.isSafeInteger(Number(query.get('seed'))) && query.get('seed') ? Number(query.get('seed')) >>> 0 : FREE_SAIL_SEED;

const trialCourse = courseById(query.get('course') ?? '');
const browserStorage = { getItem: (key:string) => localStorage.getItem(key), setItem: (key:string,value:string) => localStorage.setItem(key,value) };
const initialBest = trialCourse ? readBest(browserStorage,trialCourse) : undefined;
const session = createSession({ settings, mode: trialCourse ? { kind: 'trial', race: createRace(trialCourse,initialBest?.splits,initialBest?.time) } : { kind: 'free', preset: startPreset, seed: startSeed }, afterStep: boat => input.feedback(boat) });
const renderer = createRenderer(canvas), audio = createAudio();
const chart = { islands, seaRadius, dock, depth, shoreDistance };
let last: number | undefined, zoom = 1, mapOpen = false, alpha = 1;
const shell: GameShell = {
 get mode() { return session.mode; }, setMode: (m: Mode) => { session.setMode(m); paint(); },
 restart: () => { session.restart(); paint(); },
 get paused() { return session.paused; }, setPaused: v => { session.setPaused(v); last = undefined; },
 get timeScale() { return session.timeScale; }, setTimeScale: s => session.setTimeScale(s),
 settings, settingsChanged: () => paint(),
 on: l => session.on(l),
 get boat() { return session.boat; }, get run() { return session.run; },
};
const ui = createUI(shell);

let ghostCourse: typeof session.race, best: BestRun | undefined, savedRun: typeof session.run;
function scene(events: readonly GameEvent[]): Scene {
 if (session.race !== ghostCourse) { ghostCourse=session.race; best=ghostCourse?readBest(browserStorage,ghostCourse.course):undefined; savedRun=undefined; }
 if (session.race && session.run?.status==='finished' && session.run!==savedRun) {
  saveBest(browserStorage,session.race.course,session.run); savedRun=session.run;
 }
 if(session.run?.status==='ready' && savedRun) { best=session.race?readBest(browserStorage,session.race.course):undefined; savedRun=undefined; }
 const m = session.mode, env = session.environment;
 return {
  previous: session.previous, current: session.boat, alpha, environment: env,
  course: session.race?.course, run: session.run, ghost: ghostAt(best,session.run?.elapsed??-1), rightStick: input.rightStick,
  camera: { zoom, tactical: input.tactical, map: mapOpen }, settings,
  chart, windAt: (x, y, t) => env.windSample(x, y, t), obstacles: session.race?.obstacles ?? [], events,
  status: { mode: m.kind, paused: session.paused, timeScale: session.timeScale,
   preset: m.kind === 'free' ? m.preset : m.race.course.windPreset, seed: m.kind === 'free' ? m.seed : m.race.course.seed },
 };
}
function paint() { const s = scene(session.drain()); renderer.paint(s); audio.update(s); ui.update(s); }
function resize() {
 const dpr = Math.min(devicePixelRatio || 1, 2);
 canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr); paint();
}
/** Controls that are not the boat's: map, zoom. Pause and restart are the session's. */
function view(frame: ControlFrame, elapsed: number) {
 if (frame.map) mapOpen = !mapOpen;
 zoom = clamp(zoom * Math.exp(frame.zoom * Math.min(elapsed, 0.1) * 1.5), 0.25, 4);
}
function animate(now: number) {
 const elapsed = last === undefined ? 0 : Math.max(0, (now - last) / 1000); last = now;
 // Sources are read once at frame start, never inside a catch-up loop.
 const frame = input.read(document.hidden ? 0 : Math.min(elapsed, 5 * FIXED_DT));
 if(input.menu.buttons.some(Boolean))audio.unlock();
 const wasModal = ui.modal;
 ui.navigate(input.menu);
 const activeFrame = (wasModal || ui.modal) ? neutralFrame() : frame;
 view(activeFrame, elapsed);
 const result = session.frame(activeFrame, document.hidden ? 0 : elapsed);
 alpha = session.paused ? 1 : result.alpha;
 paint();
 requestAnimationFrame(animate);
}
// Free-sail keys the Feel panel does not cover: 1–4 wind, T time. The shell's menus replace them.
window.addEventListener('keydown', e => {
 if (e.target instanceof Element && e.target.closest('input,select,button,textarea')) return;
 const m = session.mode; if (m.kind !== 'free') return;
 const digit = /^Digit([1-4])$/.exec(e.code);
 if (digit) { session.setMode({ kind: 'free', preset: PRESETS[Number(digit[1]) - 1], seed: m.seed }); last = undefined; paint(); }
 if (e.code === 'KeyT') session.setTimeScale(([1, 2, 4] as const)[(([1, 2, 4] as number[]).indexOf(session.timeScale) + 1) % 3]);
});
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { last = undefined; session.settle(); });

export interface DebugHandle {
 state(): BoatState; hash(): string; pause(value?: boolean): void; reset(): void;
 advance(steps: number, frame?: Partial<ControlFrame>): void;
 feed(frames: ControlFrame[]): void;
 installFakeGamepad(pad: Gamepad | null): void;
 /** Added by first-playable. */
 shell: GameShell; settings: Settings; free(preset: WindPreset, seed?: number): void; setTimeScale(scale: TimeScale): void;
 events(): GameEvent[]; view(): { zoom: number; map: boolean; alpha: number };
 setZoom(zoom: number): void; setMap(open: boolean): void;
 windSample(x: number, y: number, t: number): ReturnType<typeof session.environment.windSample>;
 depth(x: number, y: number): number;
 createPilot: typeof createPilot; createJourney: typeof createJourney; environment(): typeof session.environment; model(): typeof session.sim.model;
 /** Replay a recorded pad log (standard axes and the frame's elapsed seconds) through a fresh
  * DOM-free session in the current mode and settings; returns its hash. */
 replay(log: readonly { axes: number[]; elapsed: number }[]): string;
}
declare global { interface Window { sailboy: DebugHandle } }
const log: GameEvent[] = []; session.on(e => { log.push(e); if (log.length > 2000) log.shift(); });
window.sailboy = {
 state: () => structuredClone(session.boat), hash: () => session.hash(),
 // Restores the start of the current mode; pause and hardware state are left alone.
 reset() { session.restart(); last = undefined; paint(); },
 pause(value = true) { session.setPaused(value); last = undefined; session.settle(); paint(); },
 advance(steps, frame) {
  if (!Number.isSafeInteger(steps) || steps < 0) throw new Error('steps must be a nonnegative integer');
  if (!session.paused) throw new Error('pause before advancing');
  for (let i = 0; i < steps; i++) { const f = frame ? { ...neutralFrame(), ...frame } : input.read(FIXED_DT); if (!frame) view(f, FIXED_DT); session.step(f); }
  alpha = 1; paint();
 },
 feed(frames) { if (!session.paused) throw new Error('pause before feeding'); for (const f of frames) session.step({ ...f }); alpha = 1; paint(); },
 installFakeGamepad(pad) { Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] }); },
 shell, settings,
 free(preset, seed = FREE_SAIL_SEED) { session.setMode({ kind: 'free', preset, seed }); last = undefined; paint(); },
 setTimeScale: s => session.setTimeScale(s),
 events: () => log.slice(), view: () => ({ zoom, map: mapOpen, alpha }),
 setZoom(z) { zoom = clamp(z, 0.25, 4); paint(); }, setMap(open) { mapOpen = open; paint(); },
 windSample: (x, y, t) => session.environment.windSample(x, y, t), depth,
 createPilot, createJourney, environment: () => session.environment, model: () => session.sim.model,
 replay(log) {
  const copy = { ...settings }, s = createSession({ settings: copy, mode: session.mode }), pad = createHeadlessPad(copy);
  for (const f of log) s.frame(pad.read(f.axes), f.elapsed);
  return s.hash();
 },
};
resize(); requestAnimationFrame(animate);
