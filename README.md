# Sailboy

**A tactile browser sailing simulator that teaches real sail trim, apparent wind, tacking, and timed course racing on a sunlit archipelago.**

[![Live App](https://img.shields.io/badge/Live-sail.boy.dev-24494e?style=flat-square&logoColor=fff)](https://sail.boy.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Stack](https://img.shields.io/badge/Stack-TypeScript%20%C2%B7%20Canvas%202D%20%C2%B7%20Web%20Audio%20%C2%B7%20Vite-5caa94?style=flat-square)](#architecture--tech-highlights)

<p align="center">
  <img src="docs/screenshots/hero-sailing.png" alt="Sailboy active sailing through The Narrows channel with whitecaps, wake, wind compass, and trim ring" width="100%" />
</p>

## Showcase

<table>
  <tr>
    <td width="68%" align="center">
      <img src="docs/screenshots/time-trials.png" alt="Sailboy Time Trials screen showing six nautical SVG course charts with wind arrows and par times" width="100%" />
      <br />
      <sub><b>Time Trials</b> — Six handcrafted nautical courses with wind vectors, splits, medals, and deterministic replay ghosts</sub>
    </td>
    <td width="32%" align="center">
      <img src="docs/screenshots/mobile-sailing.png" alt="Sailboy mobile view leaving the sunlit harbour dock with dual touch rudder and sheet trim controls" width="100%" />
      <br />
      <sub><b>Touch &amp; Gamepad</b> — Dual virtual rudder and sheet-scoop rings on mobile, plus full gamepad rumble and keyboard play</sub>
    </td>
  </tr>
</table>

## Key Features

- **Authentic Sail Trim & Apparent Wind** — Independently sheet the **main** and **jib** while reading true vs. apparent wind, the shaded no-go zone, sail luffing/stalling feedback, heel angle, and velocity-made-good.
- **Free Sail & Guided Lessons** — Cruise out of the harbour in *Light (6 kn)*, *Moderate (10 kn)*, *Fresh (15 kn)*, or *Gusty* shifting puffs, or step through the interactive 9-part **How to sail** lesson covering steering, sheeting, bearing away, tacking, and gybing.
- **Six Timed Courses** — Race *Harbour Hop*, *Windward-Leeward*, *Triangle*, *Crumbs Slalom*, *Lighthouse Lap*, and *The Narrows* with split deltas, par times, medals, and recorded ghost replays.
- **Multi-Modal Controls & Tactile Feel** — Built first-class for **gamepads** (including analog sheet-scooping and rumble cues), **keyboard** (`←`/`→` steer, `Z`/`X` main, `A`/`S` jib), and **touch** controls, with configurable camera (*north-up* / *boat-up*), fixed or swing keel, and coach line.
- **Offline-Ready PWA** — Installs cleanly with a service worker (`public/sw.js`) and zero runtime network dependencies.

## Architecture & Tech Highlights

| Module | Responsibility |
| --- | --- |
| `src/sim/` | Fixed-timestep hydrodynamic & aerodynamic sailboat model (`boat.ts`, `model.ts`, `polar.ts`, `helm.ts`, `tables.ts`) |
| `src/world/` | Procedural archipelago islands, island wind-shadow fields, gust puffs, and nautical chart geometry (`terrain.ts`, `wind.ts`, `contacts.ts`) |
| `src/race/` | Timed course definitions, mark/gate rounding rules, par calibration, bot pacesetters, and localStorage best-run/ghost persistence |
| `src/render/` | Custom Canvas 2D renderer for animated sea tiles, dynamic wakes, luffing sails, gulls, buoys, wind compass, and trim rings |
| `src/input/` & `src/audio/` | Unified keyboard, touch, and gamepad input with rumble curves plus procedural Web Audio wind/water soundscape |

Deep dives: [`docs/CONTROLS.md`](docs/CONTROLS.md) · [`docs/PHYSICS.md`](docs/PHYSICS.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## Local Development

```sh
npm ci
npm run dev        # Starts Vite at http://127.0.0.1:4864
```

### Build, Test & Tooling

```sh
npm run check      # Typecheck (tsc --noEmit) + Vitest suite + production build
npm run preview    # Preview production dist/ at http://127.0.0.1:4864
bun server.ts      # Optional lightweight static server on http://127.0.0.1:4863
```

Calibration utilities are also included for polar curves (`npm run polar`), course par times (`npm run par`), and chart exports (`npm run map`).

## License

Released under the [MIT License](LICENSE).
