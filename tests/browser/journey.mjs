// The first-playable sea trial in Chromium: the journey script's thumbs move the scripted fake
// gamepad, one deterministic 60 Hz animation frame at a time, through the real input, loop, sim,
// world and painter. Screenshots at each stage; the stick log is then replayed through a fresh
// DOM-free session and through the live loop again, and all three hashes must agree.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { withGame } from './harness.mjs';
const shots = ['reach east', 'beat, port tack', 'tack 1', 'reach', 'gybe', 'aground', 'get off', 'sail clear', 'done'];
await mkdir('artifacts/journey', { recursive: true });
const out = await withGame(async (page, errors) => {
 await page.evaluate(() => { window.gameFrame(); window.sailboy.reset(); window.stickLog = []; window.journey = window.sailboy.createJourney(window.sailboy.settings, window.sailboy.model());
  // One frame of the run: thumbs from the state now, set the pad, let the real loop take the frame.
  window.journeyFrame = () => { const g = window.sailboy, j = window.journey, axes = j.frame(g.state(), g.environment());
   window.fakeGamepad.set({ axes }); const before = performance.now(); window.gameFrame(); window.frameCost.push(performance.now() - before);
   window.stickLog.push({ axes, elapsed: window.stickLog.length === 0 ? 0 : 1 / 60 }); };
  window.frameCost = []; });
 const stages = [];
 for (const leg of shots) {
  const r = await page.evaluate(leg => { const j = window.journey; let n = 0; while (!j.finished && j.leg !== leg && n < 150000) { window.journeyFrame(); n++; }
   const b = window.sailboy.state(); return { leg: j.leg, frames: n, time: b.time, x: b.position.x, y: b.position.y, kn: b.speed / 0.514444 }; }, leg);
  // A few frames into the stage, so the picture shows it happening.
  await page.evaluate(() => { for (let i = 0; i < 90 && !window.journey.finished; i++) window.journeyFrame(); });
  await page.screenshot({ path: `artifacts/journey/${String(stages.length).padStart(2, '0')}-${leg.replace(/[^a-z0-9]+/g, '-')}.png` });
  stages.push(r);
 }
 const result = await page.evaluate(() => ({ legs: window.journey.legs, events: window.sailboy.events().filter(e => e.kind !== 'pause'), hash: window.sailboy.hash(), frames: window.stickLog.length,
  costs: (() => { const c = [...window.frameCost].sort((a, b) => a - b); return { median: c[c.length >> 1], p99: c[Math.floor(c.length * 0.99)], max: c[c.length - 1] }; })() }));
 // The elapsed series the frame clock produced: replay must use the same seconds.
 const replayHash = await page.evaluate(() => { const clock = []; let now = 100; for (let i = 0; i < window.stickLog.length; i++) { const prev = now; now += 1000 / 60; clock.push(i === 0 ? 0 : (now - prev) / 1000); }
  return window.sailboy.replay(window.stickLog.map((f, i) => ({ axes: f.axes, elapsed: clock[i] }))); });
 const loopAgain = await page.evaluate(() => { const g = window.sailboy, log = window.stickLog;
  // Same starting input state as the first run: stick centred and read once while paused (no steps).
  g.pause(); window.fakeGamepad.set({ axes: [0, 0, 0, 0] }); window.gameFrame(); g.reset(); g.pause(false);
  for (const f of log) { window.fakeGamepad.set({ axes: f.axes }); window.gameFrame(); } return g.hash(); });
 assert.deepEqual(errors, []);
 return { stages, ...result, replayHash, loopAgain };
});
console.log(JSON.stringify({ stages: out.stages, legs: out.legs.map(l => ({ name: l.name, s: +(l.end - l.start).toFixed(1), minKn: +(l.minSpeed / 0.514444).toFixed(2), maxKn: +(l.maxSpeed / 0.514444).toFixed(2), heel: +(l.maxHeel * 180 / Math.PI).toFixed(0), sweeps: l.sweeps, timedOut: l.timedOut })),
 events: out.events.map(e => `${e.kind}@${e.time.toFixed(1)}`).join(' '), hash: out.hash, replayHash: out.replayHash, loopAgain: out.loopAgain, frames: out.frames, frameMs: out.costs }, null, 1));
assert.ok(out.legs.every(l => !l.timedOut || l.name === 'aground'), 'every leg reaches its goal');
assert.ok(out.events.some(e => e.kind === 'aground') && out.events.some(e => e.kind === 'afloat'), 'ran aground and got off');
assert.equal(out.events.filter(e => e.kind === 'tack').length, 2, 'two tacks'); assert.ok(out.events.some(e => e.kind === 'gybe'), 'a gybe');
assert.equal(out.replayHash, out.hash, 'DOM-free replay of the stick log matches the live loop');
assert.equal(out.loopAgain, out.hash, 'live loop replays the stick log to the same hash');
