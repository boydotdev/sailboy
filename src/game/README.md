# game: the composition root

First-playable (task 2922) wired the real modules: gamepad, keyboard and touch (`input`) into the
Catalina 25 (`sim`) in the archipelago and its wind (`world`), painted by the debug painter
(`render`, still a stand-in), with the seams the look (2923), time-trial (2924) and shell (2925)
nodes build on. Imports only through each module's `index.ts`.

| File | Holds |
|---|---|
| `index.ts` | DOM entry: input, RAF loop, Scene, `GameShell`, free-sail keys, URL switches, `window.sailboy` |
| `session.ts` | `createSession`: the game without the DOM. Mode, world, sim, assists, events, race, fixed loop, time scale, pause, hash |
| `types.ts` | `GameEvent`, `RaceModule`, `Mode`, `GameShell` |
| `pilot.ts`, `journey.ts` | Scripted thumbs and the sea-trial script, for tests and checks (they move sticks, never write frames) |
| `headless.ts` | Pad axes → `ControlFrame` through the same pure recogniser and rudder curve, for Node |

## The loop (ARCHITECTURE.md, exactly)

Each animation frame: `input.read(dt)` once (pad, keys, touch); `session.frame(frame, elapsed)`:
travel and button edges go to the **first** fixed step, helm and `rudderRate` persist through
catch-up steps; at most five 1/120 s steps per pass, the rest dropped; a frame with no step keeps
its travel for the next step (never lost, never doubled). 2x and 4x run the pass two or four
times (up to 20 steps, never a longer dt), in free sailing only. Paint interpolates between
`previous` and `current` with the loop's alpha. Pause (Esc / Start) stops stepping and clears
frame debt; restart (R / hold Y) rebuilds the world and the boat. Hidden tabs take no steps.
`input.feedback(boat)` runs after every step (rumble).

Free sail starts at `anchors.harbourStart` heading south with 1.5 m/s of way (`HARBOUR_SPEED`,
about 3 kn: "just off the dock", so the helm answers at once), sails on the leeward side.
Wind preset and seed: `?wind=light|moderate|fresh|gusty&seed=N`, or keys 1–4 (restart with that
preset), T cycles 1x/2x/4x. `?keel=swing`, `?steering=tiller`, `?assist=jib|both` set the
settings the Feel panel does not carry. The shell replaces these with menus. M / Select toggles
the whole-chart map, −/= and RB/LB zoom (LB held: wide tactical view).

### Assists (`settings.assist`, off by default)

The crew uses the physics node's trimmer (`bestTrim`) with a hand on the sheet at the keyboard's
0.6 sheet/s, inside the sim step, so it is deterministic and replays. `jib`: the crew owns the jib
sheet; the player's jib travel is ignored. `both`: also the main, eased to hold heel under 25°
(`CREW_HEEL_LIMIT`), and held at 0.15 until surge passes 0.8 m/s (audit 2921: pinned from rest
she skids and rounds up). The player only steers. `keelType` picks `createSim(catalina25(keel))`
and the boat's params at the next restart; `steering` (wheel/tiller) is applied by input.

## Seam 1: the Scene the painter receives (`core/types.ts`)

`renderer.paint(scene)` once per animation frame; never mutate it. Existing fields: `previous`,
`current`, `alpha`, `environment`, `course?`, `run?`, `ghost?` (unset until 2924), `rightStick`
(up-positive), `camera { zoom, tactical, map? }`, `settings`. Added here:

- `chart: SceneChart` — `islands` (id, name, kind `island|rock|sand`, outline, shelf), `seaRadius`,
  `dock`, and `depth(x,y)` / `shoreDistance(x,y)`: the same queries the keel and hull feel. The
  keel touches where `depth < draft` (1.22 m fixed, 1.52 m swing).
- `windAt(x, y, t): SceneWind` — `velocity` (toward), `baseSpeed`, `gust` (0.7–1.5), `shadow` (≤1).
  The same field the sails meet; `gust · shadow − 1` is the darker/lighter water. Pass
  `current.time` (sim seconds) as `t`. About 0.6 µs a sample.
- `obstacles` — the race's buoys `{ id, position, radius }` (the hull bumps these).
- `events` — `GameEvent`s since the last paint (wakes, splashes, the boom).
- `status { mode, paused, timeScale, preset, seed }`.

Camera: north up, centred on the interpolated boat; `camera.zoom` 0.25–4 (the debug painter uses
3 px/m at zoom 1); `tactical` while LB is held; `map` for the whole chart. Smooth follow, lead,
speed zoom and boat-up are the look node's.

## Seam 2: the race module (`game/types.ts`)

```ts
interface RaceModule {
  readonly course: Course;                          // spawn, start/finish lines, targets, windPreset, seed
  readonly obstacles: readonly CircleObstacle[];    // buoys: built into the world, so buoy events carry their ids
  start(): RunState;
  step(run, previous: BoatState, current: BoatState, events: readonly GameEvent[], dt): RunState; // after every fixed step
}
shell.setMode({ kind: 'trial', race })               // or session.setMode in Node
```

The game builds `createEnvironment(course.seed, { preset: course.windPreset, obstacles })`, spawns
at `course.spawn` (position, heading, speed: "80 m behind the line with way on"), forces 1x time,
and calls `step` after each step with that step's events. `step` must be pure (same log, same
RunState); the session hash covers `{ boat, run }`, so ghosts and par times replay. The race module
owns penalties (a `buoy` event is one touch, latched), crossing tests against `previous`/`current`,
tacks and gybes (the `tack`/`gybe` events, or its own debounce), and potential speed
(`polarSpeed`, track-based: see the sim README). Restart is `shell.restart()`.

## Seam 3: the shell (`GameShell`, handed to `createUI(shell)`)

`mode` / `setMode(mode)`, `restart()`, `paused` / `setPaused(v)`, `timeScale` / `setTimeScale(1|2|4)`,
`settings` (the live object input and sim read; edit in place then `settingsChanged()`; `keelType`
applies at the next restart), `on(listener)` → unsubscribe, `boat`, `run`. A lesson is free sailing
plus listeners and overlays; add a `Mode` kind if it needs its own spawn.

### Events (`GameEvent`, pure, sim-time stamped)

`tack` / `gybe` (heading TWA changes sign: bow or stern through the wind), `boom { impulse, slam }`
(the boom came across and landed on the sheet; `slam` at ≥ 60 N·m·s), `aground { id: 'keel' }` /
`afloat`, `shore { id: 'coast'|'dock' }` and `buoy { id }` (latched: one per touch), `restart`,
`pause { paused }`. Sound reads them from `scene.events` or `shell.on`. Sail flog, ratchet and hull
water are continuous: read `current` (luffing flags, trims, speed) rather than events.

## Debug handle (`window.sailboy`)

Foundation API unchanged: `state()`, `hash()` (now of `{ boat, run }`), `reset()` (restart the
current mode), `pause(v)`, `advance(steps, frame?)`, `feed(frames)`, `installFakeGamepad(pad)`.
Added: `shell`, `settings`, `free(preset, seed?)`, `setTimeScale`, `events()`, `view()`,
`setZoom`, `setMap`, `windSample`, `depth`, `createPilot`, `createJourney`, `environment()`,
`model()`, and `replay(log)`: a recorded `{ axes, elapsed }[]` pad log through a fresh DOM-free
session, returning its hash.

## Determinism, measured

Within one JavaScript engine the whole loop is bit-repeatable: the Chromium sea trial (100,363
frames) gives the same hash live, live again, and through `replay`. **Across engines it is not**:
the same stick log and frame clock hash to 0658bbb8 in Chromium, e160b785 in Node 26 (V8) and
e8df7711 in Bun (JavaScriptCore); transcendental `Math` functions differ in the last bit and
the boat amplifies it. So par times computed in Node are references, not bit-exact predictions of
a browser run, and a ghost should store poses, not only inputs, if it must play back on another
browser.

## Measured (Mac mini, headless Chromium, task 2922)

Stick to state: 0 frames buffered. Sim step with the real wind and world: 2.2–2.3 µs (0.27 ms per
real second). Whole frame (input, two steps, paint, forced raster) at 844×390: DPR 2 median
2.9 ms; with the CPU throttled 4x, median 9.2, p95 12.5, p99 14.2 ms (DPR 1: 6.8 / 8.6 / 10.4).
First paint builds the chart bitmap (~0.3 s unthrottled). Software raster in headless Chromium;
not a phone measurement.

## Checks

- `npx vitest run tests/unit/game`: the sea trial through the sticks (every stage reached; two
  tacks, a gybe, aground on Long Sandy and off, in order; tack speed retention 55–75%), replay of a
  stick log under irregular frame times, zero-frame stick-to-state, kept travel on stepless
  frames, 2x/4x, pause/restart, assists, keel, tiller, the race seam with a stub course.
- `npm run build && node tests/browser/journey.mjs`: the same sea trial in Chromium through the
  fake gamepad and a deterministic 60 Hz frame clock, screenshots in `artifacts/journey/`; the
  stick log replays through a fresh session and through the live loop to the live hash. About
  three minutes.
- `node tests/browser/perf.mjs`: step and frame cost, 4x CPU throttle (measurements, no asserts).
- `node tests/browser/record.mjs`: `artifacts/sea-trial.mp4` (needs the system ffmpeg).
- Foundation and controls checks still pass: `check.mjs`, `accuracy.mjs`, `input.mjs`.
