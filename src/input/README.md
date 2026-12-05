# Input

`createInput(window, settings): SailInput` preserves the foundation's `InputSource` interface:
`read(dt)` polls hardware **once at frame start**, returning a `ControlFrame`; `rightStick` is
up-positive; `dispose()` removes listeners and DOM. Settings are a shared mutable object, loaded
from local storage at creation. `read` consumes travel and button edges once. The composition root
must deliver that travel to the first sim step, then repeat only helm and `rudderRate` across
catch-up steps. `dt` is elapsed frame seconds (zero when hidden); it advances keyboard rates and
the pad's restart hold, including while paused.

Additional `SailInput` members: `leftStick` (after stick swap), `tactical` (LB held), and
`feedback(boat)` called after **every** sim step for ratchet travel and event impulses. This uses
Chromium's feature-detected `vibrationActuator.playEffect('dual-rumble', ...)`, with caught failures.
A tick is 18 ms per 5% travel; load scales its strength, with 2000 N treated as full load. Event
thumps last 100 ms. The gybe thump fires when the boom lands within 5 s of crossing the centreline
(task 2922): `gybeImpulse` also rises when the main is hauled briskly, which made every haul thump. Multiple thresholds in one step coalesce into one hardware pulse. Rumble off
resets the actuator and travel counters. Physical sensation needs a real pad.

Pure exports through `index.ts`: `emptySweep()`, `sweep(previous, {x,y}, settings)` →
`{state, mainDelta, jibDelta}`, and `rudderCommand(x, settings)` → normalized helm. No trim is
stored here: the sim clamps and discards travel at sheet stops. `SweepState.position` is an
unwrapped angle along the owned half, clipped only when computing travel, so overshoot beyond a
horizontal end holds until the stick returns. Grab within 10° of horizontal waits for the next
angular motion into a half; even a tiny motion then earns its actual travel. No filter, time-based
gain, or centre-to-rim credit. Square gates use angle, not their varying radius.

Pad calibration takes one resting sample per connection; offsets under 0.25 are subtracted,
while a stick already held away from rest is treated as intentional input. Movement over 0.01
(accumulated against the previous meaningful sample) or changed buttons chooses the last-touched
pad. Removing the active pad immediately selects a remaining pad. Switching sources resets grip.
Standard mapping uses axes 0/1 and 2/3. Nonstandard mapping opens Feel and offers “push the right
stick · pick”: click it, push right, release, then push up. It learns both arbitrary axes and
signs, remembered per pad id; remaining axes supply the left stick. Unusual left-stick layouts
still need hardware verification. The picker can be run again. All DOM reads live in the source
adapters, not the pure recogniser.

Keyboard: arrows ramp 70°/s and centre 140°/s, Shift limits to 12°; Z/X and A/S are 0.6/s with a
2% minimum tap. R, Esc, M, −/= provide the documented commands. Inputs/selects/buttons in Feel
keep their normal keyboard behavior. Touch pads use independent captured pointer IDs and the
same recogniser, with cancellation and blur releasing both thumbs. Touch surfaces are hidden on
fine-pointer desktops, visible on phones, and use `touch-action:none`; the Feel panel itself scrolls.

Easy sheets (task 2926, default): `settings.sheets === 'easy'` skips the recogniser and sets
`frame.sheetTarget = easySheet(rightStick, settings)` (CONTROLS.md); `'scoop'` is the rim sweep.
The session turns the target into mainsheet travel in the first step and puts the crew on the jib.

Feel saves only these keys in `sailboy.feel.v1`: `sheets`, `steering`, `sweepGain`, `reverseSweep`,
`swapHalves`, `swapSticks`, `grabRadius`, `releaseRadius`, `rudderExponent`, `rudderRate`, `rumble`,
`assist`. `rudderRate` is **rad/s** internally. `feelValues(settings)` returns just those values;
copy writes one JSON line. Nonstandard mappings live in `sailboy.pad-axes.v1` as pad-id →
`{axes:[x,y], signs:[xSign,ySign]}` (signs normalize to the Gamepad API's down-positive convention).
Storage/clipboard denial never blocks sailing. `FEEL_STORAGE_KEY` and `PAD_STORAGE_KEY` are exported.
Assists are exposed as settings; the first-playable node wires the sim trimmer, as planned.

Small integration changes outside this directory: `ControlFrame.rudderRate?: number` in core;
the stand-in sim applies it instead of a hard-coded blade slew rate (140°/s fallback); game
preserves it over catch-up steps, calls `feedback`, passes `tactical` to the camera, and reads
time for restart while paused. The physics owner must preserve the optional rate in its final
sim. No CONTROLS.md values changed. No package/lockfile edits.

Checks: `npm run check`; `npm run test:browser` (foundation regression);
`node tests/browser/input.mjs` (fake-pad main/jib/release, settings persistence, two-pointer touch,
desktop and phone Feel captures). Browser checks serve only ephemeral loopback. Exact traces run
synchronously while paused through the foundation debug API; no sleeps or timing assertions.
