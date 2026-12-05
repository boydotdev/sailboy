# Accuracy audit — task 2921

Audited from `8ffa2a6` (including physics `209c83b`, controls `981073f`, world `7480dee`).
This is a deterministic numerical audit, not a sea trial. Ordinary force coefficients, control
settings and wind constants were left unchanged. Three defects in measurement/roll handling were
fixed. The remaining uncertainty is chiefly the conversion from optimum-trim VPP sail data to
arbitrary attack angle, and the estimated hull/keel stability constants.

## Method and reproduction

Read every file in `src/sim`, `src/input` and `src/world` against the design contracts. Also traced
`src/core/loop.ts`, replay, and the composition root's polling and first-step consumption. Checked
the actual owner-manual transcriptions in Catalina 25's `sail-plan.md` and
`profile-accommodation.md`: the smaller cloth areas in the manual are intentional, distinct from
triangles calculated from I/J/P/E. No change to another repository was made.

Run after `npm ci`, from the project worktree:

```sh
mkdir -p artifacts
node tools/accuracy.mjs > artifacts/accuracy.json
node tools/accuracy-probes.mjs > artifacts/accuracy-probes.json
npm run polar -- --twa 30,45,60,90,120,150,180 --json
npm run check
npm run test:browser
node tests/browser/input.mjs
node tests/browser/accuracy.mjs
npm run map -- --wind --time 120
```

`accuracy.mjs` does not call the supplied polar search. It runs a complete coarse two-sheet grid
(0.2 travel), then a local 0.04 grid, with fixed trims, a fresh boat per trial, 100 s per trial,
last 20 s averaged. A local PI pilot holds **track**, and trials more than 2° off course are
rejected. Its dead run starts the jib on the opposite side. This is a finite search, not a proof
of the global optimum. The separate production search was corrected and agrees within 0.02 kn
on this grid. The scripts also drive manoeuvres and real-world passages with the exported crew.
Measurements include their controller, not an artificially constrained boat.

## Polar measurements

Knots; TWA here is **track through the water**, not bow heading. Independent fixed-trim search:

| Track TWA | 6 kn measured / expected | 10 kn measured / expected | 16 kn measured / expected |
|---|---:|---:|---:|
| 45° | 3.70 / 3.5 | 5.08 / 4.7 | 5.69 / 5.4 |
| 60° | 4.26 / 4.1 | 5.59 / 5.3 | 6.17 / 5.9 |
| 90° | 4.43 / 4.4 | 5.76 / 5.8 | 6.77 / 6.4 |
| 120° | 3.94 / 4.0 | 5.52 / 5.7 | 6.70 / 6.6 |
| 150° | 2.76 / **2.8** | 4.31 / **4.3** | 5.79 / **5.8** |
| 180° | 2.60 / 2.6 | 4.15 / 4.2 | 5.75 / 5.8 |

All retained bands pass (±0.4 kn, ±0.5 in 16 kn). Bold estimates replace 3.1/4.8/6.3. Both independent
and corrected production searches find the slower broad reach: the boom is limited to 85° and the
jib is blanketed. There is no empirical Catalina polar justifying more power on this one row.
The other reaches already meet their bands; forcing more sail drive would spoil them.

An outside primary comparison is the [ORC 2021 J/24 one-design test certificate](https://data.orc.org/public/od/2021/j24.od.html?nav=1).
At 10 kn it predicts 6.01/6.23/6.21/5.45 kn at 60°/90°/120°/150°, versus our 5.59/5.76/5.52/4.31.
Its optimum beat is 40.7° and 4.05 kn VMG; ours is 40.2° and 3.65. This lighter 7.32 m boat has
larger sails and a spinnaker, so the difference is plausible, especially downwind. It is a broad
sanity comparison, not validation of a Catalina's exact polar.

[The manufacturer's Catalina 25 brochure](https://www.catalinayachts.com/wp-content/uploads/2016/12/Cat-25-Brochure-Spec-Sheets.pdf)
corroborates the hull, displacement and rig dimensions; it does not provide performance data.
No measured Catalina 25 polar was found. The original speed table was an estimate and remains one.

## Behaviours, exploits and numerical checks

| Check | Measured | Expected / judgement |
|---|---|---|
| Best upwind track, 6/10/16 kn | 46.6° / 40.2° / 42.2° | Revised estimated range 40–48°; 42° lower bound lacked empirical support |
| Best downwind track, 6/10/16 kn | 177.3° / 177.3° / 180° | Goose-winged dead run must be considered |
| 30° maintained track | 6 kn: 1.54 kn, 42% of 45° speed | Under half; in 10/16 kn the search found no course within 2°, reports zero plus `courseError`, not a claimed equilibrium |
| Dead upwind, 6/10/16 kn | Surge −0.59 / −1.81 / −2.96 kn at 120 s | Sternway, no forward propulsion |
| 18° requested heading | All three winds gather sternway | Head-to-wind helm cannot keep an exact angle without steerage |
| Leeway, 10 kn / 45° track | 4.87° | 3–6°; 6 kn at 30° track grows to 7.3° |
| Heel at best 45° track, 6/10/16 kn | 6.69° / 16.71° / 28.28° | <10° / 12–18° / 25–32° with main eased |
| Tack, 10 kn, 2/3 helm | 6.50 s; minimum 71.7%; 90% recovered 13.21 s | 6–9 s; retention estimate revised 55–75%; <20 s recovery |
| Lazy 4 kn tack, 0.1 helm | Still in turn after 40 s, TWA −6.83° | Stuck near head to wind |
| Irons recovery | Sternway −0.94 kn; off wind in 28.52 s; 5.36 kn at 60 s | Reversed helm in sternway, then trim |
| Gust 10→18 kn, cleated trim | Peak heel 39.06°; >15° round-up at 8.82 s | Gust begins 5 s: round-up 3.82 s later |
| Same gust, main eased halfway | Peak 23.44°; heading error 4.05° | <25°, course held |
| Beam reach, fixed best crew trim | 5.75 kn | Reference for bad trim |
| Same, sheets 0.3 looser / tighter | 4.28 / 3.17 kn (−26% / −45%) | Both cost ≥15% |
| Further over-sheeting, +0.5 | 2.87 kn | Does not grow faster as sheets pin |
| Hard helm near 5 kn | 5.23 kn entry, peak 22.28°/s, 70.9% speed after 90° | 15–25°/s; about a third scrubbed |
| Helm below 0.5 kn | 1.13° heading change in 5 s | Almost no steerage |
| Carrying way from 5 kn | 38.35 m | 25–45 m |
| Beam-reach acceleration from rest | 90% in 22.07 s | 20–35 s; jib first, main eased until moving |
| Slam / controlled gybe, 16 kn | Main sheet impulse 131.14 / 21.72 N·m·s; boom crosses in both | Eased slam is 6.0× larger |
| Rudder or either-sheet pumping | Maximum progress gain **0.48%** over steady trim | ≤few percent; 27 cases, 45/90/150°, 0.25/1/3 Hz, helm ±0.3 or trim ±0.12 |
| No wind, at rest, working helm/sheet | Exactly zero speed and displacement after 120 s | No free propulsion or drift |
| Mirrored real-wind input log | Position discrepancy 8.1e−12 m, speed 3.1e−15 m/s | Reflection symmetry, floating-point tolerance |
| 1/120 vs 1/240, smooth 90° course change | Speed 0.316%, heading 0.104°, position 0.742 m | Close agreement; existing explicit tack regression also passes |
| Replay, real wind, 12,000 steps | `e17bcbd1` twice; browser replay `1ff849f4` twice | Bit-identical on this engine; existing mutation test distinguishes changed input |
| Extreme matrix | 36 cases finite: 0/40/80 kn wind, −10/0/10/20 m/s initial surge, −80/0/80° heel, full alternating helm, initial roll rate 1 rad/s | No NaN; roll now remains an orientation. Storm speeds are not validated boat performance |

A sharp discontinuous course reversal is more sensitive than the smooth manoeuvre: the first audit
trace, switching on accumulated floating-point time, differed by 3.51% speed / 2.67° at 50 s.
That is not an identical control log across step sizes. Do not interpret the smaller smooth-trace
error as a universal bound around broach/recovery thresholds.

## Force and table reading

World ↔ body transforms use x-forward/y-starboard; compass heading and positive helm are clockwise.
True wind is a toward velocity, and sail apparent wind subtracts translation, yaw, roll and sail
swing velocity. Lift is perpendicular to flow; drag follows relative flow; moments use actual
outboard CE and foil depths. Keel and rudder oppose leeway; reversed foil flow reverses steering.
Added-mass Coriolis/Munk terms cancel power: `(myHull−mx)uvr` from translation is cancelled by yaw.
Skin drag uses ITTC Reynolds number, wave resistance uses Froude number and weight, and roll torque
is N·m with inertia kg·m². Sheet deltas are dimensionless and hauling constrains angle immediately;
only easing/swing and the documented blade slew take time. No wall clock or random stream enters
the sim or the wind.

Checked the source [ORC VPP Documentation 2023](https://orc.org/uploads/files/ORC-VPP-Documentation-2023.pdf),
Tables 5.1 and 5.4. The quoted low-set lift/drag anchors and quadratic drag constants are present.
These are optimum-trim coefficients versus **apparent wind angle**, not measured lift versus
arbitrary attack angle. Their conversion, the main plateau placement, luff delays, stall bridge,
flat-plate continuation and blanket factor are modelling assumptions. The finite-foil slope,
post-stall/reversed lift, resistance and GZ tables are continuous estimates, not Catalina data.
A tuning label must not turn those estimates into a claim of wind-tunnel accuracy.

## Sticks and browser

All input sources were read through `createInput → sweep/rudderCommand → ControlFrame → step`.
No moving average, angular velocity gain or debounce lies on the stick path. Calibration is one
connection sample; 0.06 dead zone/exponent and grab/release hysteresis match CONTROLS.md. Radius
only selects grip. Keyboard's documented ramps and minimum tap are separate. Trim lives in the
boat; discarded stop travel is not banked. Source/config changes release grip.

Added traces: irregular 0.65–0.95 rim radius, square/diagonal gates, every seventh sample retained,
triplicated samples, slow horizontal crossing, rim jitter across an endpoint, snap through a
sampled centre and grab of the opposite half. Same arc yields 0.36, no opposite-sheet leakage.
An unobserved centre crossing or an arc >180° between polls cannot be reconstructed; the contract
uses shortest observed travel. This audit does not invent missing motion.

`tests/browser/accuracy.mjs` replaces RAF with a deterministic frame clock before app load, while
leaving the actual animation loop running. At 60 Hz it supplies fake-pad samples and examines
sim state immediately after that frame. Rudder changes and half-sweep main/jib travel (0.18) occur
with **zero added animation frames**; duplicate samples add zero trim; two sim steps happen per
frame. A frame with no fixed step must retain travel until the next step, as the foundation loop
requires. Existing browser scripts also drive keyboard, full sweeps, release, persistence and
two-pointer touch, with no page errors. No physical gamepad, actuator or thumb-feel check was possible.

## World and real passages

Seed 2919, default northerly, one-hour offshore sample: gust factor 0.7056–1.4938 (mean 1.0775),
shift −9.99°…+9.89°. The 137/83/179 s sines are in the specified 1–3 minute interval. The two
advected noise scales are 110/43 m; translating 10 s at 0.7 base wind reproduces gust amplitude
to 3.8e−14. Repeat calls/instances agree. Harbour shadow is 0.429; farther south at y −350/−800/−1800
it fades 0.486/0.685/0.998, with no upwind shadow at y 600. Channel squeeze peaks near 9%.
Shadows follow the instantaneous downwind vector; the gust field advects with base wind.

The chart has 100 m Narrows for 600 m, 110 m Sisters gap, seven 20–40 m Crumbs, a broad sandy
shelf and at least 1.5 km clear windward water. Home is 420×710 m, larger than the design's rough
400 m suggestion because its long side supplies the 600 m channel; retained. Signed distance,
bilinear depth continuity, anchors and wind bounds pass the existing world tests.

With the real sim, not the old point-mass contact test, the keel stops at minimum depth
1.219993 m (draft 1.22), and backing 30 s reaches 2.197 m. A separate real headwind run grounds
briefly and backs itself into 4.235 m depth after 120 s, with no state injection. Four cardinal
edge runs start at 4100 m outward at 3 m/s: max radius 4106.03 m, all finish inside 3862.84 m after
600 s; no trap. Existing shore/buoy tests also pass. No contact code change was needed.

Real wind/real crew passages: Narrows from (250,−190) to y 410 in **356.525 s**, 27 short tacks,
minimum shore distance **37.818 m**, zero grounded steps. A 10 s look-ahead inside x 225–275 keeps
room for the bow and tack inertia. Home lee from (−350,−350) to x 650 in **412.717 s**, wind
**3.36–13.62 kn**. Looked at the wind/depth map and both plotted paths in Chromium, plus actual
game, phone Feel and touch screenshots. The foundation painter still omits islands; the map tool
is the chart visualization at this node. No final artwork was built or approved here.

## Changes and handoff

- `boat.ts` / `tables.ts`: periodic roll orientation and GZ, zero righting moment at exact inversion.
  Before the fix GZ stayed at −0.3 after 180° forever, even at 360°/390°; the two reproductions
  failed before the fix. Ventilation now also uses physical roll orientation. Ordinary angles
  retain their coefficients.
- `polar.ts`: local PI course correction, 90 s settlement / 20 s averaging, actual signed VMG,
  `courseError` metadata and zero speed for failed courses; no dynamic-trim transient fallback.
  Global coarse VMG brackets include endpoints before refinement, so goose-winged runs are found.
  Regression tests cover track accuracy, sternway rejection and the missed downwind endpoint.
- PHYSICS.md: clarified track/heading, revised the estimated 150° speeds, 40–48° beat range and
  55–75% tack-retention band. Removed old per-point test exceptions. No other force retuning.
- New audit tools and input/sim/browser regressions. No package/lockfile, input runtime, world,
  core, composition root, renderer or Brain source changes. Registry sync was the only authorized
  canonical Brain write.

Next node uses the existing `createSim`, `crewFrame`, `helmToHeading`, `createInput` and world APIs.
`PolarPoint` adds `courseError` (degrees); `sailSteady` returns it too. `speed === 0` plus error >2°
means that measurement failed to hold its track, not proof that the physical optimum is zero.
`trueWindAngle` and crew `twa` remain heading-based; the polar remains track-based. Do not feed
heading directly to a potential-speed chart without leeway correction. The default sparse table
starts at 45°; `polarSpeed` clamps below that angle, so include no-go samples before using it as
an upwind coaching score. Do not compute the full polar inside a render loop.

Known weak spots for Will/on-water comparison: GM 1.3 m and GZ; keel area 1.6 m² / AR 1.9; hull
added-mass coupling; sail attack-angle conversion; downwind blanketing and by-the-lee threshold
20°; gybe's small attitude kick versus large sheet impulse. No flooding or immersed-rig drag is
modelled, so inverted/storm states are robustness probes only. Starting pinned at rest can skid
and round up: crew assists should keep the main eased until surge is about 0.8 m/s. PD heading
hold has a steady weather-helm error; only the polar pilot gained an integral. Do not hide that
by filtering a player's helm. For feel tuning watch default rudder slew 140°/s, exponent 1.6,
sweep gain 0.36, and physical sail inertia/damping (main 52 kg·m² / 6 N·m·s); change the boat rather
than adding stick lag. Will must settle real-pad rim feel, rudder authority, actual keel and sails,
and whether the estimated boat matches his own.
