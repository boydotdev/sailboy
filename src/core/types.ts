/** SI units; compass headings clockwise from north. Body sway/angles are starboard-positive. */
export interface Vec2 { x: number; y: number }
export interface ControlFrame {
 helm: number; mainDelta: number; jibDelta: number;
 /** Blade slew rate in rad/s; the sim applies this limit, never the input. */
 rudderRate?: number;
 /** Easy sheets (task 2926): where the held right stick puts both sheets, 0 out … 1 block-to-block.
  * Applied in the first step only, as a delta from the boat's trim; undefined when the stick rests. */
 sheetTarget?: number;
 pause: boolean; restart: boolean; zoom: number; map: boolean;
}
export interface BoatParams {
 keelType: 'fixed' | 'swing'; length: number; waterlineLength: number; beam: number;
 draft: number; mass: number; ballast: number; rigI: number; rigJ: number; rigP: number; rigE: number;
 mainArea: number; jibArea: number; hullSpeed: number;
}
export interface SailReadout {
 apparentWind: Vec2; apparentWindAngle: number; attackAngle: number;
 luffing: boolean; stalled: boolean; load: number;
}
export interface BoatState {
 time: number; position: Vec2; heading: number; surge: number; sway: number;
 yawRate: number; heel: number; heelRate: number; rudderAngle: number;
 mainTrim: number; jibTrim: number; boomAngle: number; jibAngle: number;
 /** Sail swing rates (rad/s, starboard-positive like the angles). Added by the physics node. */
 boomRate?: number; jibRate?: number;
 velocity: Vec2; speed: number; trueWindAngle: number; leeway: number;
 main: SailReadout; jib: SailReadout; rudderStalled: boolean; rudderLoad: number;
 grounded: boolean; collisionImpulse: number; gybeImpulse: number;
}
export interface WorldResponse { force: Vec2; yawMoment: number; grounded: boolean; collisionImpulse: number }
export interface Environment {
 seed: number;
 /** Velocity toward, not wind-from bearing. */
 wind(x: number, y: number, t: number): Vec2;
 depth(x: number, y: number): number;
 /** Positive offshore, negative inside land. */
 shoreDistance(x: number, y: number): number;
 response(boat: BoatState, params: BoatParams, dt: number): WorldResponse;
}
export interface Sim { step(boat: BoatState, frame: ControlFrame, env: Environment, dt: number): BoatState }
export interface Mark { id: string; position: Vec2; radius: number; side: 'port' | 'starboard' }
export interface Gate { id: string; port: Vec2; starboard: Vec2 }
/** Cross from negative to positive side of the directed normal. */
export interface Line { id: string; a: Vec2; b: Vec2; normal: Vec2 }
export type CourseTarget = { kind: 'mark'; mark: Mark } | { kind: 'gate'; gate: Gate };
export type WindPreset = 'light' | 'moderate' | 'fresh' | 'gusty';
export interface Course {
 id: string; name: string; start: Line; finish: Line; targets: CourseTarget[];
 windPreset: WindPreset; seed: number; windDirection?: number; spawn: { position: Vec2; heading: number; speed: number };
 medalTimes: { gold: number; silver: number; bronze: number };
}
export interface RunState {
 status: 'ready' | 'running' | 'finished'; nextTarget: number; elapsed: number;
 splits: number[]; penalties: number; topSpeed: number; tacks: number; gybes: number;
 potentialSpeedSum: number; samples: number;
 /** Race-owned serializable progress; optional for older shell fixtures. */
 rounding?: { target:number; angle:number; armed:boolean };
 startedAt?:number; splitDeltas?:number[]; bestSplits?:number[]; bestTime?:number;
 ghostTrack?: number[][]; nextGhostAt?:number; speedSum?:number;
}
export interface Settings {
 steering: 'wheel' | 'tiller'; sweepGain: number; reverseSweep: boolean; swapHalves: boolean;
 swapSticks: boolean; grabRadius: number; releaseRadius: number; rudderExponent: number;
 rudderRate: number; rumble: boolean; assist: 'off' | 'jib' | 'both';
 /** Right stick: 'easy' (default, task 2926) holds both sheets by its up/down position; 'scoop' is the rim sweep. */
 sheets: 'easy' | 'scoop';
 camera: 'north-up' | 'boat-up'; volume: number; muted: boolean; keelType: 'fixed' | 'swing';
 /** Show the coach line (percent of best speed at this wind angle). Added by the look (2923); off unless set. */
 coach?: boolean;
}
export interface GhostPose { position: Vec2; heading: number; heel: number; boomAngle: number; jibAngle: number }
/** map: the whole-chart view (M / Select). */
export interface CameraWishes { zoom: number; tactical: boolean; target?: Vec2; map?: boolean }
/** The chart as the painter needs it: authored outlines plus the same depth and shore queries the keel feels. */
export interface ChartIsland { id: string; name: string; kind: 'island' | 'rock' | 'sand'; outline: readonly Vec2[]; shelf: number }
export interface SceneChart {
 islands: readonly ChartIsland[]; seaRadius: number; dock: { from: Vec2; to: Vec2; width: number };
 depth(x: number, y: number): number; shoreDistance(x: number, y: number): number;
}
/** The wind the sails meet, with its parts: gust 0.7…1.5 of base, shadow ≤ 1 behind islands. */
export interface SceneWind { velocity: Vec2; baseSpeed: number; gust: number; shadow: number }
export interface SceneStatus { mode: string; paused: boolean; timeScale: number; preset: WindPreset; seed: number }
export interface SceneEvent { kind: string; time: number }
export interface Scene {
 previous: BoatState; current: BoatState; alpha: number; environment: Environment;
 course?: Course; run?: RunState; ghost?: GhostPose; rightStick: Vec2;
 camera: CameraWishes; settings: Settings;
 /** Added by first-playable (2922). */
 chart: SceneChart; windAt(x: number, y: number, t: number): SceneWind;
 obstacles: readonly { id: string; position: Vec2; radius: number }[];
 /** Game events since the last paint (tack, gybe, boom, aground, …; see game/types.ts). */
 events: readonly SceneEvent[]; status: SceneStatus;
}
export interface InputSource {
 /** Poll hardware once per animation frame; deltas/edges are consumed exactly once. */
 read(dt: number): ControlFrame;
 readonly rightStick: Vec2;
 dispose(): void;
}
