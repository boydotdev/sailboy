# The little sea

`createEnvironment(seed = 2916, options?: WorldOptions): WorldEnvironment` preserves the foundation
contract. Options: `preset` (`light`, `moderate`, `fresh`, `gusty`), `direction` (wind FROM, compass
radians), `speed` (base m/s override), `obstacles` (snapshot of `{ id, position, radius }` circles).
All queries are stateless functions of coordinates, simulation time and seed. No wall clock enters
the environment. The wind returns velocity TOWARD, world-space metres/second.

Exports through `index.ts`:

- `islands`: authored polygon outlines, `id`, name, kind and shelf distance to 10 m depth.
- `anchors`: `harbourStart` (heading south), `narrowsSouth`, `narrowsNorth`, `sistersGap`,
  `crumb1`…`crumb7`, `lighthouseRock`, `windwardArea`. Each has water coordinates and a tested
  clearance radius. Crumb and lighthouse anchors are **afloat**, offset north of their rocks;
  use island outlines to compute rock-centred rounding geometry. Names/IDs are stable for courses.
- `dock`, `narrows`, `seaRadius` (4000 m), `shoreDistance`, `depth`, `coastDistance`,
  `exactShoreDistance`, `terrainField`, `createWind`.
- `env.windSample(x,y,t)`: same wind query with `gust`, `shift`, `veer`, `shadow`, `squeeze` and
  `baseSpeed`, for drawing the actual puffs the sails encounter. Gust/shift are before shadow.
- `env.response(boat, params, dt)`: world-space newtons, starboard-positive yaw N m, grounded flag,
  peak approach `collisionImpulse` (kg m/s), and `events` (`grounding`, `shore`, `buoy`, each with
  contact ID and approach impulse). These are contact observations, not a mutable event queue.
  Consumers should coalesce by kind/ID and latch contacts for sound and race penalties; several
  hull sample points can report the same contact. Core `Environment` remains unchanged; use the
  exported `WorldEnvironment`/`ContactResponse` type when consuming events.

## Chart and integration

The group spans 2.3 km east/west. Home is about 420 m across, its eastern coast follows a 600 m
long, 100 m wide channel. Sisters' straight inner faces are 110 m apart. Seven Crumbs are 20–40 m
across. Long Sandy has a 180 m shelf, versus 12–32 m on steep shores. Open water is clear over a
1.2 x 1.5 km rectangle, x = -600…600 and y = 700…2200 (default northerly). The harbour indentation
is on Home's south lee shore, with a dock. Land is drawn from polygons; navigation queries use a
shared 4 m bilinear field (5,132,808 bytes), built once on module import. Beyond the field extent
(±1600 m), exact coast/profile queries continue to the open sea. Depth caps at 60 m. The hull gets
a conservative 0.8 m field-error cushion; draft uses interpolated depth, including wide shelves.

**Composition/physics must apply response forces and yaw moment during each fixed step.** The
foundation stand-in reads but ignores the force. This module never rewrites velocity or position.
Spawn at `anchors.harbourStart`, with its `heading`; foundation `createBoat()` at (0,0) is inside
Home. These two integration changes belong to the physics/first-playable nodes, not this module.
Sail/keel tests can use constant environments independently of this chart.

Keel on sand (task 2922): tangential friction is Coulomb, `SAND_FRICTION` (0.5) times the force
the bottom bears on the keel, not a velocity drag. The old drag (8/s at full depth, 13% of it at
mere touching) pinned a boat that ran onto Long Sandy's windward side for good: no heading or trim
got her off. Now a boat driven onto the bar is held, and one sailing off toward deep water (main
eased, jib drawing, bow up) is let go: in the sea trial she is afloat 8 s after the attempt starts. A force-integrated
fixture here drives at sand and rock at 3 m/s, checks draft/hull clearance, then backs off sand.
The 4 km boundary applies a gradual inward force and turning moment, never a teleport.

Wind uses three slow shift sines (83/137/179 s), two advected smooth-noise scales (43/110 m),
0.7× base downwind drift, bounded 0.7–1.5× puffs/lulls and a small veer. Shadows use upwind rays
through real polygons (including the harbour), with a broad, soft spreading lee wake up to eight
half-widths long. The Narrows gets up to a 9% northerly/southerly squeeze. This is an intentionally
cheap shelter model, not computational fluid dynamics. Default preset is 10 kn; light 6, fresh 15;
gusty increases patch contrast with the same bounds.

## Inspection and measured cost

`npm run map` writes `artifacts/chart.png`. `npm run map -- --wind --seed 2919 --time 120`
writes `artifacts/chart-wind.png`. Optional `--out PATH`, `--preset fresh`. It uses cached headless
Chromium and the real module via an ephemeral loopback Vite server, with no downloads. Images
include depth shading, names, anchors, north arrow and a 500 m scale. Wind arrows blow toward;
gust shading and arrow lengths use exactly the sail field. The tool prints a non-test benchmark
(no timing assertions): 100,000 samples, plus gust/shift extrema over one simulated hour.

On this Mac mini in headless Chromium, seed 2919: wind about 0.56–0.61 µs/sample, including samples
around the islands; about 0.15 ms CPU per real second for two sails at 120 Hz, or 0.25 ms for a
400-point painter grid. These are measurements, not a phone guarantee. One-hour open-water gust
range 0.7056–1.4938× base; shift -9.987°…+9.891°. `npm run check` passes geometry, clearance,
continuity, wind and force-response tests. The foundation browser harness passes keyboard steering,
fake-pad plumbing and repeated replay hashes. Gameplay islands still await the look node; no real
pad, phone performance, or full sailing-model integration was checked here.
