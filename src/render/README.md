# render: the look (task 2923)

`createRenderer(canvas).paint(scene)`, once per animation frame, reading only the Scene
(`core/types.ts`, seam described in [game/README.md](../game/README.md#seam-1-the-scene-the-painter-receives-coretypests)).
Everything is drawn in code: flat pastel shapes, soft ink outlines, no textures, no downloaded art.
Painter state (camera, tile cache, wake trail, the sailor's seat) lives here; the Scene is never
mutated. Animation runs on interpolated sim time, so gulls, buoys and flapping sails pause with
the game; the camera smooths on sim time while sailing and on wall time while paused.

| File | Holds |
|---|---|
| `index.ts` | Paint order, layout (safe areas, touch pad), boat scale, opt-in profiling |
| `palette.ts` | Colours, `font(px, weight)`, sizes: **the shell should reuse these** |
| `camera.ts` | Pure camera: follow, lead, speed zoom, shoulder zoom, tactical, map, boat-up; world↔screen |
| `trim.ts` | `readTrim(sail, readout)`: luffing / about right / stalled, and a continuous `flow` |
| `tiles.ts` | The still world in power-of-two tiles (water: depth bands; land: islands and all on them), composed into one opaque backdrop round the view |
| `features.ts` | Fixed-hash placement of trees, houses, boulders, tufts; the lighthouse and the seal's rock |
| `sea.ts` | Gust and lull patches and ripples from `scene.windAt`; whitecaps; haze at the edge |
| `boat.ts` | The sloop, sails, telltales, windex, sailor, rudder and tiller; the ghost |
| `wake.ts` | Wake, foam, bow wave, splash rings for `buoy` / `aground` events |
| `marks.ts` | Buoys, gates, start/finish lines, the next target, the edge arrow |
| `life.ts` | Gulls, the seal, the whale spout, the lighthouse beam |
| `hud.ts` | Speed and heel, wind ring, trim ring, run timer and splits, coach line, pause card, map names |
| `polar-table.ts` | Coach-line polar baked from `npm run polar` (regenerate after sim changes; command in the file) |

Paint order: the still world (one backdrop: depth bands, islands) → gust patches (masked off the
land) → ripples → haze → wake → course → ghost → boat → life → HUD.

## What it reads from the Scene

`previous`/`current`/`alpha` (position, heading, heel, boom/jib/rudder angles interpolated; trims,
`main`/`jib` readouts, `rudderStalled`, `grounded`, `trueWindAngle`, `velocity`, `speed`, `time`
from `current`); `chart` (islands, kinds, dock, `depth`, `shoreDistance`, `seaRadius`); `windAt`
(gust × shadow − 1 is the shading; velocity orients ripples); `course`, `run` (status,
`nextTarget`, `elapsed`, `splits`, `penalties`), `obstacles`, `ghost`; `rightStick`; `camera`
(`zoom`, `tactical`, `map`); `settings` (`camera` north-up/boat-up, `keelType` for the touching
band, `grabRadius`, `swapHalves`, `reverseSweep`, `assist`, and the new optional `coach`);
`events` (`restart`, `buoy`, `aground`); `status` (paused, mode, time scale).

## The boat

Drawn larger than life so trim reads on a phone: at least 12% of the screen's short side, 64–100
CSS px long (`boatScale`), never smaller than true size, at most 3×. Measured while sailing: 1.7× at 1280×800
(96 px), 1.75× at 1920×1080 (100 px), 2.3× on an 844×390 phone (64 px); in the tactical view and
on the map she is a 22 px marker. Collisions use the true hull (sim/world), not the drawing. The
beam is drawn 12% broad ("chunky"), sail camber about twice life, and the masthead's heel lean at
0.42 of its true top-down projection (at 30° the real one would bury the hull in sail).

How to read her: **about right**: clean white sails bellied to leeward, both red telltales
streaming aft. **Luffing** (sim flag): the sail goes pink, flattens and ripples, the windward
telltale lifts and twirls; the trim ring arc turns coral and says "main · luffing". **Stalled**
(sim flag): white eddies tumble off the leeward side, the leeward telltale curls; the arc turns
violet. On a run a sail square to the wind is at its best, so the sim's stall flag reads "about
right" there until it is sheeted well in (`readTrim`). Windex at the masthead points into the
apparent wind; the sailor (yellow jacket) eases across to the high side.

## Camera

North up; boat-up with `settings.camera = 'boat-up'` (URL `?camera=boat-up` until the shell's
settings carry it). Base scale = short side / 88 m (3.6–9 px/m), times `camera.zoom`, times
(1 − 0.2 × speed / hull speed); tactical (LB held) × 0.3; map (M / Select) fits the archipelago
with room for the HUD. Lead 2.2 s of travel, capped at a fifth of the short side.

## Palette and sizes (for the shell's menus)

`import { palette, font, sizes, panel } from '../render'`. Panels: `palette.panel` fill,
`palette.panelEdge` 1 px edge, 12 px corners (`sizes.corner`), `palette.ink` for all text,
`palette.inkSoft` for secondary. Type: `font(px, weight)` (ui-rounded, 600–750). Accents:
`palette.good` (green), `palette.luff` (coral), `palette.stall` (violet), `palette.next` (pale
yellow highlight), `palette.port` / `palette.starboard` (marks). Words lower-case, few, no
exclamation marks. HUD sizes scale with `u = clamp(min(w, h) / 720, 0.74, 1.25)`.

Touch: `input/touch.ts` names the sheet pad `aria-label="main / jib"`; its CSS (restyled here)
hides that pad's own dot and words, and the HUD draws the trim ring inside it as its face.

## Measured (Mac mini, headless Chromium, CPU throttled 4× as a phone stand-in; not a phone)

**Real frames** (`node tests/browser/fps.mjs`: the game's own requestAnimationFrame loop, 844×390
at DPR 2, pilot on the sticks, 300 frames; headless rAF runs at 120 Hz, so a miss shows as ≥ 16 ms):
sailing median 8.3 ms, p95 10–16, frames over 20 ms 0–3% across runs; the map median 8.3, p95
17–18, 2–5% over 20 ms. Unthrottled, nothing misses. 60 fps holds with room; the map is the
tightest view.

**Forced-raster cost** (`node tests/browser/perf.mjs`, the foundation's measure: getImageData after
each frame): sailing median 22 ms throttled at DPR 2, 7.5 at DPR 1. Treat this as a CPU-raster
worst case: reading a canvas back makes Chromium move it to a CPU-backed canvas, after which
every frame is rasterised in software (seen directly: the first run in a page is fast, every
later one slow with nothing else changed). A phone keeps the GPU canvas.

Where the time goes: JavaScript paint 0.5–2 ms (`window.__sailboyProfile = {}`, or
`node tests/browser/paint-cost.mjs` for per-layer medians). The biggest JS part is sampling the
wind for the gust patches (0.3 ms sailing; on the map ~700 cells a frame, time-sliced). Raster:
one opaque full-screen image (the still world) plus the smoothed gust overlay; then ripples and
wake. Tile building happens only as new water comes into view, budgeted to ~6 ms a frame with a
coarser tile standing in. First frame ≤ 52 ms; opening the map ≤ 17 ms.

What mattered, measured on the way: drawing ~40 tiles per layer per frame (91 ms forced-raster
throttled); a backdrop recomposed every frame because the tile cache was smaller than a backdrop
(fixed: incremental composition); and land as a separate full-screen alpha layer (~18 ms of 39).
Now water and land are one opaque backdrop, the gusts are masked off the land per cell, and
`window.__sailboySkip = new Set(['world', 'gusts', …])` turns layers off for measuring.

## Checks

- `node tests/browser/fps.mjs`: real frame intervals, 1× and 4× CPU (see above).

- `npx vitest run tests/unit/render`: camera transforms, lead, zooms, smoothing and snap; trim reading.
- `npm run build && node tests/browser/look.mjs [--only deck,hd,phone] [--shots close,reach,…]`:
  stages close-hauled, reaching, running, luffing, stalled, aground, mid-gybe, light wind, the
  harbour, tactical, map, boat-up, coach line and an off-screen mark through the pilot and a stub
  time trial; full frames and boat close-ups in `artifacts/look/`. Fails only on page errors.

## Flicker fix (task 2926)

Will saw "weird flickering where it looks tiled and blurry". On a DPR 2 screen 1920 CSS px wide the
backdrop exceeded its 6144 px cap, so every frame fell back to per-tile drawing with a 48-tile cache
for a ~300-tile screen: tiles were rebuilt every frame and coarse stand-ins showed (1800 of 1800
frames built tiles; islands could vanish). Now the backdrop is sized in whole tiles under the cap,
keeps its size at a level and slides its pixels when it recentres (only the uncovered strip is
drawn), the per-tile path's cache grows to hold a screen, and the level has hysteresis
(`levelFor(pxPerMetre, previous)`). Same run: 77 of 1800 frames build. The gust overlay is drawn
at up to 4× its cell grid with smoothstep interpolation instead of a cell-sized image stretched by
the browser's bilinear filter (creases and diamond blocks).

## Sense of speed (task 2926)

Will: "improve the feel / sense of speed". Real speeds are kept (5 kn is a third of a boat length a
second); the painter now shows them better. `sea.flecks` scatters small flecks fixed in the water
every few metres and draws each as a streak along her motion through the water, as long as about
0.8 s of travel (at most 16 px): faint sparkles at rest, the sea streaming past at speed. The speed zoom-out
dropped from 20% to 6% at hull speed (zooming out slowed the picture down). The bow throws spray
above about 3.5 kn and the wake lasts 12 s. The water sound gets louder and brighter with speed.

## Known

- In the `gusty` preset the puffs show axis-aligned blocks: that is the wind field itself (value
  noise on a square lattice in `core/random.ts`, used by `world/wind.ts`), drawn as the sails feel it.
  A rotated or gradient noise in the world would fix the look; not changed here.
- Map labels for West and East Sister crowd each other on a phone.

## Changed outside src/render (task 2923)

- `core/types.ts`: `Settings.coach?: boolean` (optional, additive; off unless set).
- `game/index.ts`: URL switches `?camera=boat-up` and `?coach=1`, until the shell's settings carry them.
- `input/touch.ts`: CSS only. Pads restyled to the palette; the sheet pad (`aria-label="main / jib"`)
  hides its own dot and labels because the HUD draws the trim ring as its face; the rudder label
  moved below the dot.
- `tests/unit/render/`, `tests/browser/look.mjs`, `fps.mjs`, `paint-cost.mjs`: new.
