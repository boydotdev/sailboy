// Measurements, not a test: what each layer of the painter costs per frame at the phone size
// (844×390 CSS px, DPR 2), unthrottled and with the CPU throttled 4x as a stand-in for a phone,
// sailing (pilot on the sticks), in the tactical view and on the map. Uses the renderer's opt-in
// profile (`window.__sailboyProfile`). Run after `npm run build`: node tests/browser/paint-cost.mjs
import { withGame } from './harness.mjs';
const stats = a => { const c = [...a].sort((x, y) => x - y); const at = q => +c[Math.min(c.length - 1, Math.floor(c.length * q))].toFixed(2); return { median: at(0.5), p95: at(0.95), p99: at(0.99) }; };
const out = {};
await withGame(async (page, errors) => {
 const cdp = await page.context().newCDPSession(page);
 for (const rate of [1, 4]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  for (const view of ['sailing', 'tactical', 'map']) {
   const r = await page.evaluate(view => {
    const g = window.sailboy; g.free('gusty', 2922); g.pause(false); g.setZoom(1); g.setMap(view === 'map');
    const pilot = g.createPilot(g.settings, g.model()), frame = [];
    // Warm the tile cache for this view first, as a player would have by then.
    for (let i = 0; i < 90; i++) { window.fakeGamepad.set({ axes: pilot.frame(g.state(), g.environment(), { toward: { x: 300, y: -500 }, main: 'best', jib: 'best' }).axes, buttons: { 4: view === 'tactical' ? 1 : 0 } }); window.gameFrame(); }
    window.__sailboyProfile = {};
    for (let i = 0; i < 400; i++) {
     window.fakeGamepad.set({ axes: pilot.frame(g.state(), g.environment(), { toward: { x: 300, y: -500 }, main: 'best', jib: 'best' }).axes, buttons: { 4: view === 'tactical' ? 1 : 0 } });
     const t0 = performance.now(); window.gameFrame(); document.querySelector('#sea').getContext('2d').getImageData(0, 0, 1, 1); frame.push(performance.now() - t0);
    }
    const p = window.__sailboyProfile; window.__sailboyProfile = undefined; g.setMap(false); window.fakeGamepad.set({ axes: [0, 0, 0, 0], buttons: { 4: 0 } });
    return { frame, p };
   }, view);
   const layers = Object.fromEntries(Object.entries(r.p).map(([k, v]) => [k, stats(v).median]));
   out[`${view} cpu/${rate}`] = { frameWithRaster: stats(r.frame), paintLayersMedian: layers };
  }
 }
 if (errors.length) throw new Error(errors.join('\n'));
}, { viewport: { width: 844, height: 390 }, deviceScaleFactor: Number(process.env.DPR ?? 2) });
console.log(JSON.stringify(out, null, 1));
