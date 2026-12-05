# The shell (task 2925)

`createUI(shell)` returns `navigate(sample)`, `update(scene)`, `modal` and `dispose()`.
The game calls navigation after input's single hardware poll, before deciding whether to pass a
neutral frame into the session. Modal menus pause the boat. Start / Esc opens pause; B / Esc goes
back; arrows, D-pad and either stick move focus; left/right adjusts sliders and selects; A / Enter
activates. Native buttons/inputs provide touch and Tab access. Gameplay controls are unchanged.
Programmatic debug pause does not open a menu, so deterministic browser drivers can still work.

Ordinary visits open the title. `?play=1` boots straight into free sail for existing test tools;
`?course=id` still starts a trial. Title, wind picker, seven chart cards, pause, results, settings
and the existing live Feel panel are DOM over the painter. The Feel panel is moved, not copied:
its axis picker, storage and copy behavior remain owned by input. A nonstandard pad opens it once
per connection. Shell settings (camera, keel, coach, volume, mute) use `sailboy.shell.v1`, with
validation and failure-tolerant storage. Feel values retain their original storage key. Trials
keep the race node's fixed keel. Results show all race result fields; cards reread browser bests.

How to sail starts in the harbour with crew assists temporarily off. Nine short prompts wait for
actual rudder, sheet travel, no-go/filled-sail angles, tack and gybe events. It is skippable by touch,
Tab/Enter or pad B. The trim picture mirrors actual trim and the right stick. Assist choice is
restored when the lesson is skipped, finished or left. Pause preserves the current prompt.

`public/manifest.webmanifest`, two code-drawn boat icons and `public/sw.js` install the built app.
The worker fetches index and version fresh online. Each navigation atomically stages a complete
content-addressed shell, including hashed JS/CSS and icons, before removing the older shell. This
also updates offline assets when a release changes but the worker's own bytes do not. Failed
staging leaves the prior complete release usable. No user data or course bests enter the cache.

## Checks

After `npm run build`:

- `node tests/browser/shell.mjs`: fake-pad-only and keyboard-only navigation, both sticks,
  Feel adjustment, pause, restart ring, restart/next-course, a full Harbour Hop control log through
  the real session, best/medal cards; viewport captures at 1280×800, 1920×1080 and 844×390.
- `node tests/browser/lesson.mjs`: every lesson prompt waits for and responds to keyboard or
  fake-pad pilot controls, including no-go, filling sails, tack and gybe.
- `node tests/browser/offline.mjs`: offline reload; a new shell and new asset become available
  offline even though the service-worker source did not change.
- `node tests/browser/touch-shell.mjs`: landscape touch menus, no-pad prompt and lesson skip.
- (`audio.mjs` was deleted in task 2926: it waited on the real audio device's suspend/resume and
  was seen to pass and fail on the same commit. Sound has no automated check now.)

Physical pad feel/rumble, audio balance by ear, Safari/iOS installation and real touch ergonomics
remain for the final node and Will. Short landscape menus scroll; focused controls scroll into view.

## Small integration changes

`game/index.ts` forwards UI updates and input's already-polled menu sample, suppresses sim commands
while modal, and unlocks audio on pad interaction. `input/index.ts` exposes that snapshot (buttons,
sticks, connected/picker state and restart progress); `input/buttons.ts` exposes existing hold
progress. No recogniser, frame, physics or race rules changed. `index.html` links the manifest/icons.
Existing browser harnesses enter via `?play=1` so they can continue driving the simulation directly.
