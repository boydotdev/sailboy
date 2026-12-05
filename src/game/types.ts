// The seams the nodes after first-playable build against: race (2924), shell and sound (2925).
// The painter's seam is core's Scene. See README.md.
import type { BoatState, Course, RunState, Settings, WindPreset } from '../core/index';
import type { CircleObstacle } from '../world/index';

/** Something that happened in one fixed step. Times are sim seconds. Pure: the same input log
 * gives the same events. Contacts are latched: one event per touch, not per step. */
export type GameEvent =
 | { kind: 'tack' | 'gybe'; time: number }                    // bow / stern through the wind (heading TWA changes sign)
 | { kind: 'boom'; time: number; impulse: number; slam: boolean } // the boom came across and landed on the sheet; impulse N·m·s (~20–40 controlled, 60+ slam)
 | { kind: 'aground'; time: number; id: string; impulse: number } // keel touched (id 'keel')
 | { kind: 'afloat'; time: number }                           // keel clear again
 | { kind: 'shore' | 'buoy'; time: number; id: string; impulse: number } // hull touched coast/dock or a buoy (id = obstacle id)
 | { kind: 'restart'; time: number }
 | { kind: 'pause'; time: number; paused: boolean };

/** What the time-trial module plugs into the game. The game builds the world with `obstacles`
 * (the buoys, so the hull bumps them and buoy contact events carry their ids), spawns the boat at
 * `course.spawn`, takes the wind from `course.windPreset` and `course.seed`, and calls `step` after
 * every fixed step. `step` must be a pure function of its arguments (the same input log gives the
 * same RunState); return a new object or the same one, never mutate `previous`/`current`. */
export interface RaceModule {
 readonly course: Course;
 readonly obstacles: readonly CircleObstacle[];
 /** Previous run is supplied on same-course restart, to carry its best splits forward. */
 start(previous?: RunState): RunState;
 step(run: RunState, previous: BoatState, current: BoatState, events: readonly GameEvent[], dt: number): RunState;
}

export type Mode =
 | { kind: 'free'; preset: WindPreset; seed: number }
 | { kind: 'trial'; race: RaceModule };

/** What the shell (menus, lesson, settings, results, sound) drives the game through. Handed to
 * `createUI(shell)`; also on `window.sailboy.shell`. Everything else stays inside game/. */
export interface GameShell {
 readonly mode: Mode;
 /** Start free sailing (from the harbour) or a trial (from its spawn). Restarts the boat. */
 setMode(mode: Mode): void;
 restart(): void;
 readonly paused: boolean;
 setPaused(paused: boolean): void;
 /** 1, 2 or 4; free sailing only (a trial forces 1). */
 readonly timeScale: number;
 setTimeScale(scale: 1 | 2 | 4): void;
 /** The live settings object input and the sim read. Change fields in place, then call
  * settingsChanged(); keelType takes effect at the next restart (it changes the boat). */
 readonly settings: Settings;
 settingsChanged(): void;
 /** Every game event as it happens (sound, lesson steps, results). Returns an unsubscribe. */
 on(listener: (event: GameEvent) => void): () => void;
 /** The boat and run now (read-only copies are the caller's job; do not mutate). */
 readonly boat: BoatState;
 readonly run: RunState | undefined;
}
