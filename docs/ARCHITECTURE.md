# Architecture

## Stack

Vite + TypeScript (strict), Canvas 2D, plain DOM for menus. No runtime dependencies and no
framework: the game is a simulation, a recogniser and a painter. Vitest for logic, Playwright
with Chromium for browser checks. Use Node.js and npm for development.

## Layout and owners

| Path | Holds | Built by |
|---|---|---|
| `src/core/` | Shared types (the contracts below), vector maths, seeded PRNG, the fixed-step loop | A, foundation |
| `src/sim/` | Boat, sails, foils, heel; helmsman and trimmer; polar tool | B, physics |
| `src/input/` | Gamepad, keyboard and touch sources; the sweep recogniser; rumble; the Feel panel | C, controls |
| `src/world/` | Map data, coastline distance field, depth, grounding and collisions, wind field | D, world |
| `src/game/` | Composition root: wires input → sim → world → render, modes, pause | A, then G |
| `src/render/` | Camera, water, islands, boat, marks, HUD | H, look |
| `src/race/` | Course data and rules, timer, splits, ghosts, medals, course-sailing bot, storage | I, time trials |
| `src/ui/`, `src/audio/` | Menus, course picker, lesson, settings, results; sound | J, shell |
| `tools/` | `polar`, course par times, map preview | B, I, D |
| `server.ts` | Optional Bun static server | hosting |
| `tests/` | `unit/<module>/…` and `browser/…` | each module's owner |

Each module exports through its `index.ts`, and the composition root imports only from those. The
foundation ships a working stand-in behind every index (a boat that simply moves, keyboard-only
input, an empty sea, a debug painter), so the game runs from the first commit and each node
replaces the inside of its own directory without touching the wiring.

## Contracts

The foundation writes these in `src/core/types.ts`. Later nodes may add fields; changing or
removing one needs a line in the handoff saying who is affected.

- **`ControlFrame`**: what the player asked for during one sim step: `helm` in −1…1 (positive
  turns the bow to starboard, already through wheel/tiller mode and the response curve),
  `mainDelta` and `jibDelta` (sheet travel accumulated since the last step, positive hauls in),
  and button edges (pause, restart, zoom, map).
- **`BoatState`**: everything in the physics state list, plus derived readouts the painter and
  HUD need (speed, heading, apparent wind at each sail, each sail's angle and attack angle,
  luffing and stalled flags, rudder angle and stall, heel, leeway, loads for rumble).
- **`Environment`**: `wind(x, y, t)`, `depth(x, y)`, `shoreDistance(x, y)`, plus the collision
  response the world applies to the boat.
- **`Sim`**: `step(boat, frame, env, dt)` and nothing hidden: no globals, no timers.
- **`Course`** and **`RunState`**: marks, gates, lines, rounding sides, the wind preset and seed;
  progress, splits and penalties.

Trim lives in `BoatState`, not in the input layer. The recogniser reports travel; the sim owns
the sheet. That keeps assists, the lesson and ghosts simple.

## The loop

1. Top of the animation frame: read the pad, keys and touches.
2. Step the sim at a fixed 1/120 s as many times as the elapsed time needs, at most five steps;
   time beyond that is dropped rather than chased.
3. Paint, interpolating between the last two sim states.

Input read in a frame is applied in that frame's first step. Nothing sits between the stick and
the sim except the rules in [CONTROLS.md](CONTROLS.md).

## Determinism

The sim, the wind and the race rules are pure functions of state, input and seed. A recorded
input log replays to the same state hash on any machine. Ghosts, par times and the physics tests
all lean on this, so it is the one property no node may trade away. Painting and sound may use
their own randomness.

## Tests

Tests exist where they keep the game honest: the polar bands and behaviours in
[PHYSICS.md](PHYSICS.md), the recogniser traces in [CONTROLS.md](CONTROLS.md), the mark-rounding
rules, replay determinism. They are deterministic: no sleeps, no timing assertions, no network. A
test that has been seen to both pass and fail on the same code gets deleted. Browser checks drive
the game through the keyboard or a scripted fake gamepad, and anything visual is looked at in a
screenshot before it is called done.

## Hosting

Build the static site with `npm run build` and serve `dist/` from a static web server.
`bun server.ts` provides a local server with a `/healthz` endpoint.
