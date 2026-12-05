# Controls

Will's words: "Left stick controls rudder. Right stick controls tightness of sails, kinda like
skate, scoop along the bottom right to left to tighten mainsail, ltr to let it out. Top for jib.
Make it really accurate and tight."

Two rules follow from "tight":

1. **The stick is the rope and the tiller, not a request.** Stick travel maps one-to-one onto
   rudder angle and sheet travel in the same frame it is read. No smoothing filters, no
   acceleration curves on the sheets, no input buffering.
2. **The boat does the lagging, not the controls.** Anything that takes time (the boom swinging
   out, the bow coming round) takes time because the physics says so.

## Left stick: rudder

- Only the X axis is used. Dead zone 0.06 of travel, then rescaled to the full range.
- Helm command = `sign(x) · |x|^1.6`, times the 35° rudder limit. The curve gives fine control
  near centre, where fast sailing happens, and full lock at the rim.
- The rudder blade follows the command at up to 140°/s (hard over in a quarter second, about
  what an arm does to a tiller). That is the only rate limit. Let go and it centres.
- **Wheel mode** (default): stick left turns the bow left. **Tiller mode** (setting): stick left
  is tiller to port, so the bow turns right, as on the real boat.

## Right stick: sheets

Two modes. **Easy** (default) is described below the scoop; **scoop**, Will's original
rim sweep, follows.

Read the stick as `x` (right positive) and `y` (**up** positive: flip the Gamepad API's sign),
radius `r = hypot(x, y)` capped at 1, angle `a = atan2(y, x)`.

- **Bottom half (`y < 0`) is the mainsheet. Top half (`y > 0`) is the jib sheet.**
- **Grab**: the stick takes hold of a sheet when `r` rises past 0.60. It lets go when `r` falls
  below 0.45. Letting go cleats the sheet: trim stays exactly where it was.
- **Sweep position** `s` runs along the half-rim from the right end (`s = 0`) to the left end
  (`s = 1`). Bottom: `s = −a/π` for `a` in `[−π, 0]`, so straight down is 0.5. Top: `s = a/π` for
  `a` in `[0, π]`.
- **Every input sample while grabbed**: `trim += G · (s_now − s_prev)`. Right-to-left hauls in,
  left-to-right eases. `G = 0.36`, so one full sweep is about a third of the sheet and under
  three sweeps go from flying free to block-to-block. Trim clamps to `[0, 1]` and travel past a
  stop is discarded, not banked.
- A sweep belongs to the half it started in. If the stick strays across the horizontal while
  grabbed, `s` holds at that end; to change sheets, let the stick come back toward centre first.
- If the grab happens within 10° of horizontal, the half is the one the stick moves into next.
- Hauling hand over hand works the way it reads: sweep right-to-left, relax to centre (nothing
  changes), return to the right, sweep again. A small nudge along the rim is a small trim change.
- A sample that jumps from centre to the rim starts a grab there and credits no travel. Between
  samples, travel is the shortest way round within the owned half.

### Easy sheets (the default since task 2926)

Will, after first play: "an easy mode that is default where the right stick ... up and down on the
stick just control the tightness of the sails and you're meant to hold it." So by default:

- The right stick's **vertical position is the mainsheet**, held: **down hauls in** (fully down is
  block-to-block), **up lets out** (fully up, on the shrouds), and just off centre is half. **The crew
  trims the jib** (the same trimmer and hand speed as the "crew trims: jib" assist). One stick moving
  both sails was tried first and measured: in steady sailing it is within 0.1 kn of separate trim,
  but she cannot keep the jib drawing with the main eased, so from rest, overpowered or in irons she
  stalls; the reference sailor driven that way finished only 3 of 7 courses.
- Dead zone 0.12 of travel, then linear: `trim = 0.5 + 0.5 · s`, `s` the rescaled downward
  deflection. Inside the dead zone the stick commands nothing, so a released stick leaves the sheets
  where its return passed (about half) and the keys still work. X is ignored.
- It reaches the sim as `ControlFrame.sheetTarget`, applied in the frame's first step as sheet
  travel from the boat's trim; no filter, no rate. "Reverse sweep" flips up and down. The A / S
  keys and the crew's hand both touch the jib; the crew wins.
- The rim sweep below is the **scoop** setting (Feel → right stick: easy / scoop).

`trim` is sheet length: 0 is all the way out (boom against the shrouds, jib flying), 1 is
block-to-block. How that becomes a sail angle is in [PHYSICS.md](PHYSICS.md).

The trim gauge on the HUD is a ring drawn like the stick: the bottom arc fills right-to-left as
the main comes in, the top arc does the same for the jib, and a dot shows the live stick. The
picture is the instruction.

## Everything else on the pad

| Input | Does |
|---|---|
| Start / Options | Pause and menu |
| Hold Y / △ for 0.6 s | Restart the run from the start line |
| LB / RB | Zoom out / in (hold LB for the wide tactical view) |
| Select / Share | Map |
| D-pad, A / ✕, B / ○, either stick | Menus |

Rumble (where the browser offers it): a short tick for each 5% of sheet travel, like a ratchet,
heavier when the sail is loaded; a thump when the boom slams across in a gybe or the keel touches
bottom. It has an off switch.

## Gamepads in practice

- Poll `navigator.getGamepads()` once at the top of every animation frame. Use the pad that was
  touched last. Handle connect and disconnect without a reload.
- `mapping === "standard"`: axes 0/1 are the left stick, 2/3 the right. Anything else gets a
  one-time "push the right stick" picker in settings, remembered per pad id.
- Measure each stick's resting offset when the pad connects and subtract it. Sticks rarely rest
  at zero.
- The Gamepad API needs a secure context; the tailnet URL is HTTPS.

## Keyboard and touch

The game is playable without a pad, and the tests drive it this way too.

- **Keyboard**: ← → steer (the command ramps at 70°/s, centres at 140°/s; hold Shift for a gentle
  12° limit). Z / X haul and ease the main, A / S the jib, at 0.6 of the sheet per second, a tap
  being 2%. R restarts, Esc pauses, − / = zoom, M map.
- **Touch** (phone in landscape): a left thumb pad for the rudder and a right thumb ring that
  feeds the same sweep recogniser as the right stick, drawn as the same ring as the HUD gauge.

## Settings that change the feel

Wheel or tiller. Sweep gain `G`. Reverse the sweep. Swap halves (jib on the bottom). Swap sticks.
Grab and release radii. Rudder curve exponent and rate. Rumble. Assists, all off by default: the
crew trims the jib; the crew trims both sails (a child can then just steer).

A **Feel** panel exposes these as live sliders, saves them locally, and has a "copy" button that
puts the values on the clipboard as one line, so that "it feels mushy" can become numbers.

## What the recogniser must survive

Unit tests feed it recorded and synthetic stick traces. It has to give the same trim for a slow
sweep and a fast flick over the same arc; ignore a stick resting off-centre or jittering inside
the release radius; not leak main travel into the jib when a sweep overshoots the horizontal;
behave identically at 60, 120 and 240 Hz polling; and be exactly repeatable for a given trace.
