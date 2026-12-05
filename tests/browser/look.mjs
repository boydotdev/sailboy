// The look, by eye: stage each point of sail through the real loop (the pilot moves the scripted
// fake gamepad, one deterministic 60 Hz frame at a time) and screenshot it at the Steam Deck,
// 1080p and phone sizes. A stub time trial puts the boat where the picture needs her and lays a
// little course round her so the marks, lines and timer show. Screenshots only, no assertions on
// pixels; it fails on page errors. Run after `npm run build`:
//   node tests/browser/look.mjs [--only deck,phone,hd] [--shots close,reach,...]
import { mkdir } from 'node:fs/promises';
import { withGame } from './harness.mjs';
import { installFakeGamepad } from './fake-gamepad.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(',') : d; };
const VIEWS = { deck: { viewport: { width: 1280, height: 800 }, dpr: 1 }, hd: { viewport: { width: 1920, height: 1080 }, dpr: 1 }, phone: { viewport: { width: 844, height: 390 }, dpr: 2, touch: true } };
const DEG = Math.PI / 180;
// Each shot: a spawn (position, heading, speed), a wind preset, pilot orders for some seconds.
const SHOTS = {
 close: { wind: 'fresh', at: [150, -430], heading: 45, legs: [[{ twa: -45, main: 'best', jib: 'best' }, 12]] },
 reach: { wind: 'fresh', at: [150, -430], heading: 95, legs: [[{ twa: -95, main: 'best', jib: 'best' }, 12]] },
 run: { wind: 'fresh', at: [150, -430], heading: 165, legs: [[{ twa: -165, main: 'best', jib: 'best' }, 12]] },
 luff: { wind: 'fresh', at: [150, -430], heading: 50, legs: [[{ twa: -48, main: 'best', jib: 'best' }, 8], [{ twa: -48, main: 0.02, jib: 0.02 }, 4]] },
 stall: { wind: 'fresh', at: [150, -430], heading: 95, legs: [[{ twa: -95, main: 'best', jib: 'best' }, 8], [{ twa: -95, main: 1, jib: 1 }, 4]] },
 aground: { wind: 'fresh', at: [760, -560], heading: 180, legs: [[{ toward: { x: 760, y: -760 }, main: 'best', jib: 'best' }, 'aground']] },
 gybe: { wind: 'fresh', at: [150, -430], heading: 160, legs: [[{ twa: -160, main: 'best', jib: 'best' }, 8], [{ twa: -160, main: 0.75, jib: 'best' }, 3], [{ helm: 0.5, main: 0.75 }, 'gybe']] },
 'light-close': { wind: 'light', at: [150, -430], heading: 45, legs: [[{ twa: -45, main: 'best', jib: 'best' }, 14]] },
 'light-reach': { wind: 'light', at: [150, -430], heading: 95, legs: [[{ twa: -95, main: 'best', jib: 'best' }, 14]] },
 harbour: { free: 'moderate', legs: [[{ twa: 170, main: 'best', jib: 'best' }, 6]] },
 tactical: { wind: 'gusty', at: [-200, 900], heading: 45, legs: [[{ twa: -45, main: 'best', jib: 'best' }, 10]], view: 'tactical' },
 map: { wind: 'fresh', at: [150, -430], heading: 95, legs: [[{ twa: -95, main: 'best', jib: 'best' }, 4]], view: 'map' },
 'boat-up': { wind: 'fresh', at: [150, -430], heading: 95, legs: [[{ twa: -60, main: 'best', jib: 'best' }, 10]], view: 'boat-up' },
 edge: { wind: 'moderate', at: [150, -430], heading: 95, next: 3, legs: [[{ twa: -80, main: 'best', jib: 'best' }, 6]] },
 coach: { wind: 'moderate', at: [150, -430], heading: 95, legs: [[{ twa: -80, main: 'best', jib: 'best' }, 12]], view: 'coach' },
};
const only = arg('--only', Object.keys(VIEWS)), shots = arg('--shots', Object.keys(SHOTS));
await mkdir('artifacts/look', { recursive: true });

async function stage(page, name, s) {
 return page.evaluate(({ name, s, DEG }) => {
  const g = window.sailboy;
  g.settings.camera = s.view === 'boat-up' ? 'boat-up' : 'north-up'; g.settings.coach = s.view === 'coach'; g.setZoom(1); window.fakeGamepad.set({ axes: [0, 0, 0, 0], buttons: { 4: 0 } });
  if (s.free) g.free(s.free);
  else {
   const [x, y] = s.at, h = s.heading * DEG, fx = Math.sin(h), fy = Math.cos(h);
   const course = { id: 'look', name: 'look', windPreset: s.wind, seed: 2923,
    spawn: { position: { x, y }, heading: h, speed: 2.4 },
    start: { id: 'start', a: { x: x - 30 * fy - 40 * fx, y: y + 30 * fx - 40 * fy }, b: { x: x + 30 * fy - 40 * fx, y: y - 30 * fx - 40 * fy }, normal: { x: fx, y: fy } },
    finish: { id: 'finish', a: { x: x - 30 * fy - 40 * fx, y: y + 30 * fx - 40 * fy }, b: { x: x + 30 * fy - 40 * fx, y: y - 30 * fx - 40 * fy }, normal: { x: -fx, y: -fy } },
    targets: [
     { kind: 'mark', mark: { id: 'one', position: { x: x + 25 * fx - 30 * fy, y: y + 25 * fy + 30 * fx }, radius: 2, side: 'port' } },
     { kind: 'mark', mark: { id: 'two', position: { x: x + 70 * fx + 22 * fy, y: y + 70 * fy - 22 * fx }, radius: 2, side: 'starboard' } },
     { kind: 'gate', gate: { id: 'gate', port: { x: x + 140 * fx - 20 * fy, y: y + 140 * fy + 20 * fx }, starboard: { x: x + 140 * fx + 20 * fy, y: y + 140 * fy - 20 * fx } } },
     { kind: 'mark', mark: { id: 'far', position: { x: x + 600 * fx, y: y + 600 * fy }, radius: 2, side: 'port' } },
    ], medalTimes: { gold: 60, silver: 90, bronze: 120 } };
   const race = { course, obstacles: [],
    start: () => ({ status: 'running', nextTarget: s.next ?? 1, elapsed: 41.2, splits: [41.2], penalties: 0, topSpeed: 0, tacks: 0, gybes: 0, potentialSpeedSum: 0, samples: 0 }),
    step: (run, _p, _c, _e, dt) => ({ ...run, elapsed: run.elapsed + dt }) };
   g.shell.setMode({ kind: 'trial', race });
  }
  g.pause(false);
  const pilot = g.createPilot(g.settings, g.model());
  const twaOf = b => { const w = g.windSample(b.position.x, b.position.y, b.time).velocity, from = Math.atan2(-w.x, -w.y), d = from - b.heading; return Math.atan2(Math.sin(d), Math.cos(d)); };
  for (const [orders0, secs] of s.legs) {
   const orders = { ...orders0 }; if (orders.twa !== undefined) orders.twa *= DEG;
   for (let i = 0; i < (typeof secs === 'string' ? 3600 : secs * 60); i++) {
    const b = g.state();
    if (secs === 'gybe' && twaOf(b) > -0.15 && Math.abs(b.boomAngle) < 0.55) break;
    if (secs === 'aground' && b.grounded && b.speed < 0.3) break;
    window.fakeGamepad.set({ axes: pilot.frame(b, g.environment(), orders).axes, buttons: { 4: s.view === 'tactical' ? 1 : 0 } });
    window.gameFrame();
   }
  }
  if (s.view === 'map') { g.setMap(true); for (let i = 0; i < 40; i++) window.gameFrame(); }
  const b = g.state();
  return { name, kn: +(b.speed / 0.514444).toFixed(2), heelDeg: +(b.heel / DEG).toFixed(1), twa: +(b.trueWindAngle / DEG).toFixed(0), boom: +(b.boomAngle / DEG).toFixed(0),
   main: b.main.luffing ? 'luffing' : b.main.stalled ? 'stalled' : 'drawing', jib: b.jib.luffing ? 'luffing' : b.jib.stalled ? 'stalled' : 'drawing', grounded: b.grounded };
 }, { name, s, DEG });
}

const results = [];
for (const v of only) {
 const cfg = VIEWS[v];
 await withGame(async (page0, errors, browser) => {
  let page = page0;
  if (cfg.touch) {
   const ctx = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.dpr, hasTouch: true, isMobile: true });
   page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
   await page.addInitScript(installFakeGamepad);
   await page.addInitScript(() => { let queue = [], now = 100; window.requestAnimationFrame = fn => { queue.push(fn); return queue.length; }; window.gameFrame = () => { now += 1000 / 60; const q = queue; queue = []; q.forEach(fn => fn(now)); }; });
   await page.goto(page0.url()); await page.waitForFunction(() => !!window.sailboy);
  }
  await page.evaluate(() => { window.__sailboyProfile = {}; window.gameFrame(); });
  for (const name of shots) {
   const r = await stage(page, name, SHOTS[name]);
   const path = `artifacts/look/${v}-${name}.png`; await page.screenshot({ path });
   // And a close-up of the boat, the instrument.
   const look = await page.evaluate(() => window.__sailboyLook), half = Math.round(look.boatPx * 1.1);
   const clip = { x: Math.max(0, look.boat.x - half), y: Math.max(0, look.boat.y - half), width: 2 * half, height: 2 * half };
   if (SHOTS[name].view !== 'map') await page.screenshot({ path: `artifacts/look/${v}-${name}-boat.png`, clip });
   results.push({ view: v, ...r, boatPx: +look.boatPx.toFixed(0), pxPerM: +look.scale.toFixed(2), path });
   console.log(JSON.stringify(results[results.length - 1]));
   if (SHOTS[name].view === 'map') await page.evaluate(() => window.sailboy.setMap(false));
  }
  if (errors.length) throw new Error(errors.join('\n'));
 }, { viewport: cfg.viewport, deviceScaleFactor: cfg.dpr });
}
