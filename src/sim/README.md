# sim: the Catalina 25

The boat as forces, built by task 2917 to [PHYSICS.md](../../docs/PHYSICS.md). Three planar degrees
of freedom plus roll, two sails that the wind sets against their sheets, keel and rudder as foils,
a wave-making hull. Pure: `step(boat, frame, env, dt)` reads nothing else and allocates only its
result. About 0.7 µs a step in Node 26 on the Mini (`npm run polar -- --bench`), so roughly ten
thousand times faster than real time.

| File | Holds |
|---|---|
| `boat.ts` | `createBoat`, `createSim`: the step |
| `model.ts` | Every hull, rig and foil number, each with how it was got |
| `tables.ts` | Sail, foil, wave-resistance and righting-arm tables |
| `helm.ts` | Helmsman and trimmer, tack and gybe |
| `polar.ts` | Steady-state runs, trim search, the polar, `polarSpeed` |
| `environment.ts` | `uniformEnvironment`: uniform wind with scripted gusts, for tests and tools |

## Interface

```ts
createBoat(options?: { position?, heading?, speed?, mainTrim?, jibTrim?, windFrom?, params? }): BoatState
createSim(params = catalina25()): Sim & { model: BoatModel }   // createSim(catalina25('swing')) for the swing keel
sheetLimit(sail, trim), trimForAngle(sail, angle)               // trim ↔ sheet stop, sail = sim.model.main | .jib
uniformEnvironment({ from = 0, speed, gusts? }): Environment    // gust: { start, full, fade?, end?, speed, shift? }
```

`createBoat()` with no options is the foundation's start (east at 2 m/s, half sheet, sails to
starboard for a northerly). Pass `windFrom` to start the sails on the right side.

**State the step writes** (all in `BoatState`): surge/sway (body frame, m/s, sway starboard-positive),
yaw rate, heel and heel rate (starboard down positive), rudder angle (positive: trailing edge to
starboard, bow turns to starboard), `boomAngle`/`jibAngle` (positive to starboard) and their swing
rates `boomRate`/`jibRate` (new optional fields in `core/types.ts`), trims. **Readouts:** `speed`,
`velocity`, `trueWindAngle` (heading-based, signed), `leeway` (`atan2(sway, surge)`), and per sail
`apparentWind` (world vector, at the sail's centre of effort), `apparentWindAngle`, `attackAngle`,
`luffing` (attack under 4° main / 7° jib), `stalled` (over 29° / 30°), `load` (sail force, N).
`rudderStalled`, `rudderLoad` (N). `gybeImpulse`: angular impulse (N·m·s) the mainsheet took this
step when the boom hit its stop or was hauled against its swing. Around 2 resting on the sheet,
20–40 for a controlled gybe, 130 for a slam in 16 kn: the rumble and sound key off it.

Controls: `frame.helm` × 35° is the rudder target, followed at `frame.rudderRate` (default 140°/s, CONTROLS.md; the Feel panel sets it). `mainDelta`,
`jibDelta` add to trim, clamped 0…1. Main stop 85° → 3°, jib 85° → 10°. Hauling moves the sail at
once; easing lets it out only as fast as the wind pushes it. The world's `response()` force (world
frame) and yaw moment are applied each step; its `grounded` and `collisionImpulse` are copied.

### Helmsman and trimmer (`helm.ts`)

```ts
helmToHeading(boat, heading, gains?) → helm      // PD on heading, more helm when slow, reversed in sternway
helmToTwa(boat, env, twa, gains?) → helm         // signed TWA, positive wind over starboard
bestTrim(boat, 'main' | 'jib', model?) → trim    // trim for the best attack angle in the present apparent wind
trimForHeel(boat, target, limit) → trim          // ease the main to keep heel under limit
sheetToward(current, target, rate, dt) → delta   // hand-speed sheet travel for one step
crewFrame(boat, env, orders, dt) → ControlFrame  // orders: heading | twa, main/jib 'best' | number, heelLimit, sheetRate
startManeuver('tack' | 'gybe', boat, env, { helm = 2/3, exitTwa, sheetIn, sheetRate }) → Maneuver
maneuverFrame(maneuver, boat, env, dt) → ControlFrame   // phase: prepare → turn → settle → done
windFromAt(boat, env), optimumAttack(sail, awa)
```

A tack lets the jib fly at the wind and hauls it on the new side; a gybe with `sheetIn` (1 for a
proper controlled gybe) hauls the main first and eases it once the boom has landed.

### Polar (`polar.ts`, `npm run polar`)

`computePolar({ tws?, twa?, params?, vmg? })` → `{ tws, twa, points, beat, run }`, each point
`{ tws, twa, speed, vmg, heel, leeway, rudder, mainTrim, jibTrim }` (knots and degrees).
`polarPoint(tws m/s, twa rad)`, `sailSteady(...)`, and `polarSpeed(polar, twsKn, twaDeg)` (bilinear,
folds angles, scales below the lightest wind). The race node's "percent of potential" is
`speed / polarSpeed(...)`. `npm run polar -- --json` prints `{ tws, twa, speed[tws][twa], points,
beat, run }`; `--tws 4,8,12 --twa 40,90` picks the grid. **TWA in the polar is the track through the
water to the true wind** (a VPP's definition: the helmsman steers leeway higher). The game's
`trueWindAngle` readout is heading-based. Trim is found by search: a trimmer settles the boat, then
each sheet is scanned over its whole travel and hill-climbed, every trial starting from the same
healthy state. Near a dead run the jib is also tried goose-winged.

## Sources

- **Sail coefficients: ORC VPP Documentation 2023** (Offshore Racing Congress), Table 5.1 (mainsail,
  "low" set: fixed forestay, backstay only, which is this rig) and Table 5.4 (jib, "low" set);
  induced drag from effective rig height, eqs. 5.34 and 5.42–5.46 with the k_heff curve of Fig. 5.14
  (read off the plot); quadratic parasite drag kpmm 0.01379, kpj 0.016; CE height 0.40·P;
  jib-blanketing onset at 135° from §5.6.2.
- **Boat**: owner's manual numbers in PHYSICS.md (`catalina25()` in core). keelindex.com lists the
  Catalina 25 at PHRF 222 and hull speed 6.3 kn and publishes no polar. No published polar for
  the Catalina 25 or a close sister turned up, so **the PHYSICS.md speed table stands as written**.
- Hull friction: ITTC-1957 line. Wetted area: Larsson & Eliasson's canoe-body formula. Foil
  lift slope: Helmbold. Post-stall plates: Hoerner's normal-force coefficients.

### Where we interpolated or guessed

- ORC tabulates sail C_L/C_D against apparent wind angle at optimum trim. We need them against
  attack angle. We read α = β − sheeting angle, then delay the onset of lift for a cloth sail's luff:
  jib +5°, main +1°. Those delays are our estimate, tuned inside 0–2° (main) and 3–5° (jib) to put the
  best VMG angle inside 42–48°. The stall from the ORC plateau to 50°, and the onset of drag, are our
  interpolation. Past 50° each sail is a flat plate: C_N 1.34 for the main and 1.0 for the boomless jib,
  values that reproduce ORC's downwind rows. Past 90° the flow is from the leech. Confidence: good
  upwind and reaching (ORC data), fair downwind.
- Downwind the main blankets a jib on its own side: lift and drag of the jib fall to 30 % by 175°
  AWA. ORC's own function barely blankets a 110 % jib. Ours is stronger, as PHYSICS.md asks.
  Goose-winged, there is no blanketing.
- By the lee: a flat sail pivoted at its luff would hold the wind on its leech until the wind is
  nearly abeam. A cloth sail folds sooner. Past 20° by the lee (apparent), the wind takes the sail
  across, pushing as a plate on the cross-stern part of the wind. This is a guess: dinghies carry
  20–30°.
- Wave-making resistance: Delft-series shape for L/∇^⅓ ≈ 5.4, magnitudes estimated. Heel adds
  50 %·sin²φ of it. Sternway costs 30 % more.
- Righting arm: a generic ballasted-keelboat curve on GM, vanishing near 120°.

## Estimated constants (all in `model.ts`, each commented)

| Constant | Value | How | Confidence |
|---|---|---|---|
| GM | 1.3 m (swing 1.2) | PHYSICS.md said start near 1.0. 1.0 heeled 22° close-hauled in 10 kn, so tuned to 1.3 | fair |
| Keel lift | 1.6 m², AR_e 1.9, x +0.25 m, CLR 0.77 m down | Fin 1.1 m² plus canoe-body lift. AR_e = 2T²/A. First pass (1.35, 1.5) gave 7–8° leeway | fair |
| Rudder | 0.30 m², AR_e 3, x −3.51 m, stall 20°, downwash 0.5 | Profile drawing, lifting-line downwash | fair |
| Added mass | surge 5 %, sway 110 % (hull 600 kg in the coupling) | Plate and half-body formulas. Half the canoe body's slender-body Munk term | fair-low |
| Inertia | yaw m(0.25 LOA)² + hull, roll 1.2·m·1.0² | Radii of gyration for the type | fair |
| Roll damping | 10 % critical, plus sails and keel | Typical | low |
| Sail CE | main E/3 abaft mast at 0.4 P above boom; jib 40 % of its chord at 0.39 I | ORC heights, triangle centroids | good |
| Sail inertia | main 52, jib 30 kg·m² | Boom, cloth, entrained air | low |
| Windage | C·A 3.0 m² ahead, 7.3 m² abeam, centre 0.4 m forward | Profile areas | fair |
| Wetted area | 13.3 m², form factor 1.10 | Larsson & Eliasson plus appendages | fair |
| Ventilation | rudder grip falls from 35° to a quarter at 50° heel | PHYSICS.md, guess past it | low |

## What the model does against PHYSICS.md (tests in `tests/unit/sim/sim.test.ts`)

Met: 17 of 18 speed-table points. Best VMG angle 42–47°. Inside 20° she stops and goes astern.
Leeway 4.8° close-hauled in 10 kn, and more when pinched. Heel 7° (6 kn) and 15° (10 kn) at best
trim. In 16 kn, held to 25–32° by easing the main, and past 32° pinned. Tack 6.3 s, back to 90 % in
13 s. A lazy tack in 4 kn stalls in irons. Irons is recovered by sternway and reversed rudder. In
the gust, pinned, heel reaches 39° and she rounds up past 15° 3.8 s after it arrives. Eased by half,
heel stays at 23° and the course within 4°. Over- and under-trim each cost 20–50 %. Hard over at
5 kn: inside 15–25°/s (25°/s from 5.7 kn), 72 % of the speed left after a quarter turn. Steerage is negligible under half a knot.
She carries 38 m of way. From rest she reaches 90 % in 22 s. A slam gybe puts 6× the sheet impulse
of a controlled one. Mirror-exact to 1e-9. 1/240 s agrees with 1/120 s within 2 %.

Not met, after honest tuning:
- **10 kn at 150°**: 4.39 kn against 4.8 ± 0.4. The eased main is on its stop with the jib behind it.
  The model's 150° row sits 0.3–0.45 kn under the table at every wind speed.
- **At 30°** the model makes 62 % of its 45° speed in 6 kn, 50 % in 10 kn and 43 % in 16 kn.
  PHYSICS.md asks under half. In light air the sails lift at small attack angles with little side
  force for the keel to fight.
- **Tack minimum speed**: 72 % of entry, against 55–70 %.
- **Speed-optimal heel in 16 kn** is 21–24°, against 25–32°. That band holds only with a crew easing
  to keep her near 28°.
- **Gybe kick**: the slam's sheet impulse is large, but the boat's attitude barely moves (yaw
  under 1°/s, roll a few degrees). Physically the boom's momentum at its stop is fore-and-aft, so the
  felt kick belongs to rumble and sound (`gybeImpulse`).
- Sheeted hard from a standstill, she slides sideways (keel stalled) and rounds up. A crew starts
  on the jib. The trimmer's 'best' maximises drive, not side force, so callers starting from rest
  should hold the main eased until she moves (see the acceleration test).

## Independent accuracy audit (2921)

[Audit and measured tables](../../docs/reviews/accuracy.md) supersede the historical tuning
summary above. `polarPoint` / `computePolar` now add `courseError` (degrees): failed tracks
(error >2°) report zero potential speed, rather than the magnitude of sternway or a broach.
`sailSteady` settles 90 s and averages 20 s by default, with local PI correction for weather helm.
The public heading helmsman remains stateless PD. VMG uses actual velocity; angle search includes
endpoints and brackets the goose-wing transition. Roll/GZ are periodic and exactly inverted
righting moment is zero. No ordinary-sailing force constants were retuned. Reproduction tools:
`node tools/accuracy.mjs` and `node tools/accuracy-probes.mjs`; actual RAF latency:
`node tests/browser/accuracy.mjs` after build.
