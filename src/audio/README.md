# Synthesised sound (task 2925)

`createAudio()` returns `unlock()`, `update(scene)` and `dispose()`. A pointer, key or pad gesture
attempts to unlock Web Audio; browsers can require a key/tap before accepting pad-only audio.
Four looping noise beds carry wind, a rigging whistle, hull water and luffing. Wind (reworked in task
2926: Will found the constant white noise no good) is brown noise through a lowpass, following the
*apparent* wind on deck and the gust field, swelling on two slow unrelated beats; the whistle is a
narrow band that only sounds above about 13 kn apparent. Water is a low brown wash. Short oscillator envelopes
make the sheet ratchet, boom, keel scrape, mark bell, finish and occasional gull. Wind follows
apparent wind and puffs; water follows boat speed; the ratchet detects hauling through 5% steps.
No audio files, dependencies, physics changes or wall-clock input to the sim.

The master reads `settings.volume` and `settings.muted`. Pausing fades continuous beds while a
finish bell can ring out. Hidden tabs immediately silence and suspend the context; visibility
resumes it. Disposing stops loops, removes listeners and closes the context. No automated check: the browser test was deleted in task 2926 as flaky (real audio device).
Audible balance needs ears.
