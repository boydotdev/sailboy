# Physics

"Make it really accurate." The boat is simulated as forces on a real hull, keel, rudder and two
sails, in SI units, and tuned until it does what a 25-foot masthead sloop does. The cute part is
the drawing; the motion underneath is honest.

## Conventions

- World: `x` east, `y` north, metres. Time in seconds. Angles in radians internally.
- Heading is a compass bearing, clockwise from north. Wind direction is where it blows **from**.
- True wind angle (TWA) is signed: positive with the wind over the starboard side.
- Knots only at the display edge. 1 kn = 0.514444 m/s.
- Fixed step of 1/120 s. No wall clock, no `Math.random`, no dependence on frame rate. The same
  seed and the same input log give bit-identical state.

## The boat: a 1978 Catalina 25, standard rig

From the owner's manual plates Will's Catalina 25 guide already holds
(using Catalina 25 dimensions):

| | Imperial | SI |
|---|---|---|
| Length overall | 25' 0" | 7.62 m |
| Waterline length | 22' 2" | 6.76 m |
| Beam | 8' 0" | 2.44 m |
| Draft, fixed keel | 4' 0" | 1.22 m |
| Displacement, fixed keel | 4550 lb | 2064 kg |
| Ballast, fixed keel | 1900 lb | 862 kg |
| I, J | 29.0 ft, 10.5 ft | 8.84 m, 3.20 m |
| P, E | 24.66 ft, 9.58 ft | 7.52 m, 2.92 m |
| Mainsail | 115.1 sq ft | 10.7 m² |
| 110% jib | 156.9 sq ft | 14.6 m² |

Hull speed is 1.34·√22.17 = 6.31 kn, the same figure someone pencilled on the manual's plate.
The swing-keel boat is 4150 lb (1882 kg) with 1500 lb ballast and draws 5' 0" (1.52 m) keel down;
Will's guide does not yet record which keel he has, so keel type is a parameter and the fixed keel
is the default. Foil areas, centres of effort, inertias and the righting arm are not in the
manual: estimate them from the profile drawing and standard naval-architecture ratios, write down
each assumption beside the constant, and start the metacentric height near 1.0 m (that puts
close-hauled heel in 10 kn at about 15° under full sail).

## State

Position, heading, surge and sway speed in the boat frame, yaw rate, heel and heel rate, rudder
angle, main and jib trim (sheet length, 0–1), boom angle and jib angle. Three planar degrees of
freedom plus roll. No pitch, no heave, no waves.

## Forces

**Apparent wind** at each sail's centre of effort: true wind at the boat, minus boat velocity,
minus the velocity the yaw rate gives that point.

**Sheets set a limit, the wind sets the sail.** A sheet is a rope: it stops the sail going out
further than its length allows, and does nothing else. Each sail swings to leeward until either
the sheet comes taut or the sail lies along the apparent wind. Taut and filled, it drives. Lying
along the wind it luffs: lift collapses, it flogs and drags a little. Mainsheet travel 0→1 takes
the boom limit from about 85° (on the shrouds) to 3°; jib sheet travel takes the jib from flying
free to a 10° sheeting angle. Hauling in moves the sail at once. Easing lets it out only as fast
as the wind pushes it: quickly in a breeze, lazily in a drifter.

**Sail force** = ½·ρ_air·A·V²·(C_L across the apparent wind + C_D along it), ρ_air = 1.225 kg/m³,
with C_L(α) and C_D(α) from tables that cover the whole range of attack angle: attached flow
rising to a peak C_L near 1.3–1.5, stall, then flat-plate drag of about 1.2 square to the wind.
Use published soft-sail data (Marchaj's *Aero-Hydrodynamics of Sailing* is the usual source) and
cite what you used. The jib and main may have different tables. Deep downwind the main blankets
the jib unless the jib is on the other side.

Each sail force resolves into drive, side force, a yaw moment (its centre of effort sits ahead
of or behind the keel, and moves outboard as the boom goes out and the boat heels) and a heeling
moment (side force times the height of the centre of effort above the keel's).

**Keel and hull** resist sideways motion as a lifting foil: side force grows with leeway angle and
the square of boat speed, stalls past about 15°, and costs induced drag. This is why the boat
makes leeway, why it makes more when slow, and why it will not point if you pinch it to a crawl.

**Rudder** is a foil in the water flowing past the stern, which includes the stern's own swing.
It does nothing at rest, stalls and brakes when put hard over at speed, costs drag whenever it
is off centre, and works backwards when the boat is making sternway.

**Hull resistance** is skin friction plus wave-making that climbs steeply approaching hull speed,
plus the extra drag of heel and leeway.

**Heel** is its own degree of freedom: heeling moment against the righting moment and roll
damping. Heel spills wind (less projected sail), shifts the drive outboard so the boat wants to
turn into the wind (weather helm), and past about 35° lifts the rudder until it loses grip.

**Windage** on hull and rig, so that head to wind the boat stops, drifts back and falls off.

**Gybe**: when the wind crosses the stern the boom comes across at the speed the wind drives it
and stops on the sheet. A long eased sheet means a slam: a kick in roll and yaw. Sheeting in
first makes it gentle, as on the water.

Grounding and collisions belong to the world module ([ARCHITECTURE.md](ARCHITECTURE.md)); the
sim accepts an external force and a depth under the keel. Keel on sand slides with Coulomb
friction, μ 0.5 of the force the bottom bears (task 2922), so a boat driven onto a bar stays
there and one sailed off toward deep water comes free.

## Wind

`wind(x, y, t)` returns a velocity vector and is a pure function of the seed.

- A base direction and speed per session or course.
- Slow shifts: the direction swings about ±10° over one to three minutes (two or three sines
  with unrelated periods).
- Gusts and lulls: a noise field carried downwind at about 0.7 of the wind speed, patches 40–150 m
  across, speed between 0.7 and 1.5 of base, with a small veer. The renderer draws the same field
  as darker and lighter water, so a puff can be seen coming.
- Islands cast wind shadows several island-widths to leeward (down to about 0.4 of the wind
  close in) and squeeze the wind a little through channels.

## What the boat must do

Flat water, mainsail and 110% jib, best trim, steady state. Boat speed in knots. In this
table TWA is the track through the water relative to true wind; heading is higher by leeway.
The live `trueWindAngle` readout remains heading-based:

| TWA | 6 kn wind | 10 kn wind | 16 kn wind |
|---|---|---|---|
| 45° | 3.5 | 4.7 | 5.4 |
| 60° | 4.1 | 5.3 | 5.9 |
| 90° | 4.4 | 5.8 | 6.4 |
| 120° | 4.0 | 5.7 | 6.6 |
| 150° | 2.8 | 4.3 | 5.8 |
| 180° | 2.6 | 4.2 | 5.8 |

Land within ±0.4 kn (±0.5 at 16 kn). The 150° row was revised by the independent audit:
the 85° boom stop and blanketed jib produce
2.76/4.31/5.79 kn on a verified 150° track. Inflating sail force to reach the original row would
make the other reaches too fast. These are estimates for this size and type of boat (PHRF
about 225), not a measured Catalina 25 polar; none exists in our sources. If the physics node
finds better-sourced figures, it corrects this table and says where they came from.

And the behaviour, which matters more than any one number:

- **No-go zone.** Best speed made good upwind is at 40–48° track TWA (the audit found
  40° in 10 kn; the ORC J/24 reference is 40.7°, so 42° was an unnecessarily tight lower bound).
  At a maintained 30° track the boat makes under half its 45° speed. Inside 20° heading TWA
  it stops and gathers sternway. A 30° heading is not a 30° track: leeway lets her move faster
  while slipping farther off the wind.
- **Leeway** close-hauled in 10 kn is 3–6°, and more when the boat is slow.
- **Heel** close-hauled: under 10° in 6 kn, 12–18° in 10 kn, 25–32° in 16 kn with the main eased
  to keep her on her feet.
- **Tacking** in 10 kn with two-thirds helm goes from close-hauled to close-hauled in 6–9 s,
  drops to 55–75% of entry speed, and is back to 90% within 20 s. The audit measured 72%;
  the original 70% upper bound was an estimate, not a sea trial. A lazy tack in 4 kn can stall
  head to wind.
- **In irons** is recoverable the real way: sternway, rudder reversed, bow falls off, sheet in.
- **A gust** from 10 to 18 kn, close-hauled with everything pinned: heel passes 30° and the boat
  rounds up within a few seconds. Easing the main by about half holds heel under 25° and the
  course steady. This is the loop the right stick exists for.
- **Sail trim matters.** Sheeted in too far the sail stalls, eased too far it luffs; either
  costs at least 15% of speed on a reach against best trim.
- **Rudder** at 5 kn hard over turns at roughly 15–25°/s and scrubs a third of the speed in a
  quarter turn. Under half a knot there is almost no steerage.
- **Way.** From 5 kn, turned head to wind with sails flogging, the boat carries 25–45 m. From
  rest on a beam reach in 10 kn it reaches 90% of speed in 20–35 s.
- **Gybing** with the main eased slams; with the main sheeted in it does not.

## Tools the physics node owns

- `npm run polar`: the table above from the live model (best trim found by search), plus best
  upwind and downwind angles. The unit tests pin the model to the bands with this.
- A helmsman and trimmer for tests, par times, assists and the lesson: hold a heading or a TWA,
  tack, gybe, and trim either sail to its best angle for the current apparent wind.
- Deterministic replay: an input log in, a state hash out.

## Independent audit

See [reviews/accuracy.md](reviews/accuracy.md) for measured values, the ORC J/24 comparison,
method limits and the distinction between a requested course and an achieved track. No empirical
Catalina 25 polar or stability curve was found. The righting curve beyond capsize is a symmetric,
periodic estimate with zero moment exactly inverted; flooding and recovery from capsize are not
modelled. Do not tune ordinary sailing against storm or inverted states.
