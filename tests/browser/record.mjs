// A short screen recording of the sea trial (not a test): the first tack and the gybe, captured
// frame by frame from the deterministic loop and encoded with the system ffmpeg into
// artifacts/sea-trial.mp4. Usage: npm run build && node tests/browser/record.mjs
import { mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { withGame } from './harness.mjs';
const dir = 'artifacts/record'; await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
let n = 0;
await withGame(async (page, errors) => {
 await page.evaluate(() => { window.gameFrame(); window.sailboy.reset(); window.sailboy.setZoom(2);
  window.journey = window.sailboy.createJourney(window.sailboy.settings, window.sailboy.model());
  window.step = () => { const g = window.sailboy, axes = window.journey.frame(g.state(), g.environment()); window.fakeGamepad.set({ axes }); window.gameFrame(); }; });
 // Segments: run until the predicate, then capture `seconds` at 20 fps (every third 60 Hz frame).
 for (const [until, seconds] of [["s => s.position.x > 1035", 13], ["s => window.journey.leg === 'sheet in for gybe'", 12], ["s => window.journey.leg === 'aground'", 0], ["s => s.time > window.groundAt + 0", 8]]) {
  await page.evaluate(src => { const p = eval(src); let i = 0; while (!p(window.sailboy.state()) && i++ < 150000) window.step(); if (window.journey.leg === 'aground' && !window.groundAt) window.groundAt = window.sailboy.state().time - 2; }, until);
  for (let f = 0; f < seconds * 20; f++) { await page.evaluate(() => { for (let k = 0; k < 3; k++) window.step(); }); await page.screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 70 }); }
 }
 if (errors.length) throw new Error(errors.join('\n'));
}, { viewport: { width: 720, height: 480 } });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '20', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', 'artifacts/sea-trial.mp4']);
console.log(JSON.stringify({ frames: n, video: 'artifacts/sea-trial.mp4' }));
