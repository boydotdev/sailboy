// Measurements, not a test (no timing assertions): the cost of a sim step with the real wind and
// world, and the cost of a whole animation frame (input, two steps, paint) at a phone-sized
// viewport (844×390 CSS px at DPR 2, the canvas's cap; DPR=1 env to compare), unthrottled and with the CPU throttled 4x as a stand-in for a phone.
import { withGame } from './harness.mjs';
const stats = a => { const c = [...a].sort((x, y) => x - y); const at = q => +c[Math.min(c.length - 1, Math.floor(c.length * q))].toFixed(3); return { median: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1), n: c.length }; };
const result = {};
await withGame(async (page, errors) => {
 const cdp = await page.context().newCDPSession(page);
 // Sim step: 24,000 fixed steps (200 s) sailing in the gusty preset among the islands' shadows.
 result.step = await page.evaluate(() => { const g = window.sailboy; window.gameFrame(); g.free('gusty', 2922); g.pause();
  const t0 = performance.now(); g.advance(24000, { helm: 0.05, mainDelta: 0, jibDelta: 0 }); const ms = performance.now() - t0;
  return { steps: 24000, usPerStep: +(ms * 1000 / 24000).toFixed(2), msPerRealSecond: +(ms / 200).toFixed(3), note: 'includes one paint' }; });
 for (const rate of [1, 4]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  for (const view of ['sailing', 'map']) {
   const frames = await page.evaluate(view => { const g = window.sailboy; g.free('gusty', 2922); g.pause(false); g.setMap(view === 'map'); g.setZoom(1);
    const pilot = g.createPilot(g.settings, g.model()), cost = [];
    for (let i = 0; i < 600; i++) { const s = g.state(); window.fakeGamepad.set({ axes: pilot.frame(s, g.environment(), { toward: { x: 300, y: -500 }, main: 'best', jib: 'best' }).axes });
     // getImageData forces the canvas to rasterise now, so the cost includes the drawing itself.
     const t0 = performance.now(); window.gameFrame(); document.querySelector('#sea').getContext('2d').getImageData(0, 0, 1, 1); cost.push(performance.now() - t0); }
    g.setMap(false); return cost; }, view);
   result[`frame ${view} cpu/${rate}`] = stats(frames.slice(30));
  }
 }
 if (errors.length) throw new Error(errors.join('\n'));
}, { viewport: { width: 844, height: 390 }, deviceScaleFactor: Number(process.env.DPR ?? 2) });
console.log(JSON.stringify(result, null, 1));
