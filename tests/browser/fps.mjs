// Measurements, not a test: frames delivered by the real requestAnimationFrame loop (no fake
// frame clock, no getImageData: reading the canvas back makes Chromium move it to a CPU-backed
// canvas, which then measures something no phone runs). The pilot sails from the harbour toward
// Long Sandy in the gusty preset; the CPU is throttled 1x or 4x. Reports frame intervals: at 60 Hz
// a frame that misses shows as a ~33 ms interval. Run after `npm run build`:
//   node tests/browser/fps.mjs            (844×390 at DPR 2; DPR=1 env to compare)
import { withGame } from './harness.mjs';
const stats = a => { const c = [...a].sort((x, y) => x - y); const at = q => +c[Math.min(c.length - 1, Math.floor(c.length * q))].toFixed(1); return { median: at(0.5), p95: at(0.95), p99: at(0.99), over20ms: +(a.filter(x => x > 20).length / a.length * 100).toFixed(1) + '%', n: a.length }; };
const out = {};
await withGame(async (page, errors) => {
 const cdp = await page.context().newCDPSession(page);
 for (const rate of [1, 4]) for (const view of ['sailing', 'map']) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const r = await page.evaluate(view => new Promise(done => {
   const g = window.sailboy; g.free('gusty', 2922); g.setZoom(1); g.setMap(view === 'map');
   const pilot = g.createPilot(g.settings, g.model()), times = [];
   const tick = now => {
    window.fakeGamepad.set({ axes: pilot.frame(g.state(), g.environment(), { toward: { x: 300, y: -500 }, main: 'best', jib: 'best' }).axes });
    times.push(now);
    if (times.length < 330) requestAnimationFrame(tick); else { g.setMap(false); const d = []; for (let i = 31; i < times.length; i++) d.push(times[i] - times[i - 1]); done(d); }
   };
   requestAnimationFrame(tick);
  }), view);
  out[`${view} cpu/${rate}`] = stats(r);
 }
 if (errors.length) throw new Error(errors.join('\n'));
}, { viewport: { width: 844, height: 390 }, deviceScaleFactor: Number(process.env.DPR ?? 2), frameClock: false });
console.log(JSON.stringify(out, null, 1));
