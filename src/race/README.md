# Time trials

Seven courses, pure swept-track rules, reference sailor, pars, splits, results, compact pose ghosts
and versioned browser bests. Task 2924. No server and no wall-clock input to racing.

## Shell and painter handoff

Import only from `src/race/index.ts`:

- `courses: TrialCourse[]`, `courseById(id)`. Each card has `id`, `name`, `description`, `windPreset`,
  `windDirection` (from, radians clockwise north), `seed`, `par` and `medalTimes` (seconds).
  Draw the card map from `start`, ordered `targets` and `finish`; the world chart is unchanged.
- `createRace(course, best?.splits, best?.time)` implements the existing `RaceModule` seam. Use
  `const best=readBest(storage,course);` then
  `shell.setMode({kind:'trial', race:createRace(course,best?.splits,best?.time)})`.
  `shell.restart()` resets boat, seeded wind and race instantly, carrying the latest best splits.
  The additive `RaceModule.start(previous?)` argument supplies the previous same-course run. Trial speed is always 1x.
- `run.elapsed` excludes penalties; `totalTime(run)` includes them. `splits` include penalties
  accrued before each target. `splitDeltas` are signed against the supplied best, zero if absent.
  `nextTarget` blocks later targets until the missed one is recovered. `status` is
  `ready | running | finished`. Clock starts on the bow, not the centre, at a directed crossing.
- `result(course,run)` gives time, splits, deltas, penalties, medal, top speed (m/s), tacks, gybes
  and `potentialShare` (fraction, multiply by 100 to display). Display results only when finished.
  Potential is actual speed integrated over the run divided by polar potential integrated over
  the same time, sampled at the actual local wind and track angle. Transient acceleration and
  interpolated steady polars can give slightly more than 100%; this is deliberately not clipped.
- `readBest(storage,course)`, `saveBest(storage,course,run)`, `ghostAt(best,elapsed)`.
  Storage is a `getItem`/`setItem` interface; browser localStorage is sufficient. Errors return
  undefined/false so private browsing or quota failures never prevent sailing.
  Bests use total penalized time. Ghost poses use sailing elapsed time, without penalty jumps.
- `scene.ghost` now receives the interpolated best pose from game/index. The game saves a completed
  run once and reloads its ghost on restart. The old debug painter does **not** draw ghosts; the
  look node should consume the existing `Scene.ghost` field. No render files were changed.
- For direct testing, `?course=harbour-hop` (or another id) starts a trial. The shell node owns
  the course picker, result panel and sound. These data/functions are ready for it.

The small changes outside race are additive `Course.windDirection` and optional race bookkeeping
on `RunState`, the game's forwarding of wind direction, fixed-keel trial selection, same-course restart handoff, URL trial
selection and browser best/ghost hookup; `tools/map.mjs --courses` draws the seven routes.
Free-sail keel selection remains available. Trials use the fixed keel so their physics matches
pars and stored bests; the shell should label that choice when offering keel settings.

## Courses and medals

| id | name | preset | wind from | par |
|---|---|---|---|---|
| harbour-hop | Harbour Hop | moderate | north | 4:47.085 |
| windward-leeward | Windward–Leeward | moderate | north | 7:35.000 |
| triangle | Triangle | moderate | north | 8:28.472 |
| crumbs-slalom | Crumbs Slalom | fresh | north-west | 9:51.269 |
| lighthouse-lap | Lighthouse Lap | fresh | north | 7:33.535 |
| the-narrows | The Narrows | fresh | north | 5:06.765 |
| grand-tour | Grand Tour | fresh | north | 44:47.796 |

Gold ≤ 95% of par, silver ≤ 112%, bronze ≤ 160%. The reference sailor earns silver. Its 28 m
rounding clearance, conservative tacking corridors, 25° heel limit and occasional recovery
approaches leave gains for better starts, trim and shorter clean routes. A separate clean Harbour Hop run with an 18 m rounding arc completed in 4:23.095,
24 seconds under reference par and inside gold; a 22 m arc also earned gold (4:30.448).
Bronze gives a clean
lap substantial room for slower handling; completion alone is not a medal guarantee.
Will explicitly exempted the full Grand Tour from ten minutes (thread message 23104). It goes
outside the Sisters, Lighthouse, Long Sandy and the Crumbs. Test band: 2–60 minutes; other six:
2–10 minutes. Real distances and real simulation speeds are retained.

`npm run par` simulates every course at 1/120 s with the live boat, actual terrain and wind.
`npm run par -- --write` refuses to update `pars.json` unless all seven finish without contact
penalties or grounding. Optional course ids select diagnostic runs. `artifacts/par.json` and
`artifacts/par-tracks.json` contain measurements and tracks. `node tools/par-polar.mjs`
regenerates the committed potential-speed data through `computePolar` from the physics module
(4/6/10/16/24 kn; track angles 0/15/30/45/60/90/120/150/180°). No physics values are tuned here.
`npm run map -- --courses` draws all seven on the world chart.

## Rules and navigation

Start, gates and finish intersect the segment between consecutive bow positions and interpolate
the crossing time. A segment can cross several ordered gates, but can never skip a missed one.
For a mark, the incoming and outgoing leg tangents define rays. Port uses positive mathematical
angle around the buoy; starboard negative. Net swept angle is unwrapped, reversals subtract, and
crossing the outgoing tangent after the incoming one completes the mark. There is no maximum
rounding radius. A segment through the physical buoy receives no rounding credit. The real world
module supplies the nudge; its latched buoy events add five seconds each, including repeat touches.
Ready-state contacts are outside the timed run. Finished states stay fixed.

The sailor uses the physics helmsman/trimmer, a tack corridor with layline hysteresis, broad-reach
legs with gybes on long runs, clearance arcs and directed gate approaches. Three depth lookaheads
select a safe sailing heading. Missed targets trigger a return to their approach. It never moves
the boat directly or alters time, forces, wind or race progress. `pilotStep` has explicit state;
`sailCourse` is the headless verification harness. Node repeat runs have identical full-state
hashes. Browser pose ghosts avoid the documented cross-engine transcendental differences.

## Storage compatibility

Bests are isolated by storage version, `PHYSICS_VERSION`, course id/seed/wind and full geometry.
A format or physics bump opens a new namespace; older records remain intact and are never
interpreted as current records. Bump `PHYSICS_VERSION` whenever boat/wind rules change and
regenerate pars and the polar. Bump `STORAGE_VERSION` for an incompatible record format.
Tests explicitly preserve and reread the old namespace after requesting bumped namespaces.
Track rows are `[elapsed, x, y, heading, heel, boomAngle, jibAngle]`, sampled every 0.5 s, at 1 cm
and 0.0001 rad precision, with an exact final pose rounded to those units. Heading interpolation
uses the short arc. A Grand Tour ghost is roughly 5,400 rows, comfortably below localStorage's
usual limit. Malformed records and non-monotonic tracks are rejected.

## Verification

`npm run check`: type-check, all unit tests, production build.
Race tests cover directed and swept crossings, ordered misses and recovery, tight/wide/reversed
rounding on both sides, penalties, best selection, storage bumps and malformed/denied storage.
Every course runs twice with identical full state, clean finish, allowed duration and keel
clearance. Direct course legs and buoy positions are also sampled against depth.
In the browser, `node tests/browser/final.mjs` sails every course with the reference sailor's
frames and through the fake pad, and checks bests and ghosts across a reload. (`race.mjs` was
deleted in task 2926: it raced the real animation loop and was seen to pass and fail on the same code.)
