// The final node's sea trial (task 2926): every course start to finish twice in the real page —
// once with the reference sailor's frames, once with its decisions moved through the scripted fake
// gamepad and the real loop — then the incidents (restart mid-run, a missed mark, a buoy hit, a slam
// and a controlled gybe, in irons and out), free sailing in each wind, and bests, ghosts and settings
// across a reload. Deterministic 60 Hz frame clock; measurements are printed, not timed.
// Run after `npm ci`: `node tests/browser/final.mjs [course-id…]`. Screenshots in artifacts/final/.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
import { installFakeGamepad } from './fake-gamepad.mjs';

async function find(dir) { for (const e of await readdir(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isFile() && ['Chromium', 'Google Chrome for Testing', 'chrome', 'headless_shell', 'chrome-headless-shell'].includes(e.name)) return p; if (e.isDirectory()) { const r = await find(p); if (r) return r; } } }
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
await mkdir('artifacts/final', { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' }); await server.listen();
const base = server.resolvedUrls.local[0];
let browser; const report = { courses: [], incidents: {}, winds: [], reload: {} };
const log = (k, v) => { console.log(JSON.stringify({ [k]: v })); };
try {
 browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? await find(join(homedir(), 'Library/Caches/ms-playwright')), headless: true });
 const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
 await context.addInitScript(installFakeGamepad);
 await context.addInitScript(() => { let queue = [], now = 100; window.requestAnimationFrame = fn => { queue.push(fn); return queue.length; };
  window.gameFrame = () => { now += 1000 / 60; const q = queue; queue = []; q.forEach(fn => fn(now)); }; });
 const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
 const open = async query => { await page.goto(base + query); await page.waitForFunction(() => window.sailboy);
  await page.evaluate(async () => { window.R = await import('/src/race/index.ts'); window.G = await import('/src/game/session.ts'); window.C = await import('/src/core/index.ts'); window.S = await import('/src/sim/index.ts'); window.P = await import('/src/game/pilot.ts');
   // Helpers shared by every scenario. `drive(orders, until, seconds)` moves the fake pad each frame.
   window.padPilot = P.createPilot(sailboy.settings, sailboy.model());
   window.twaNow = () => { const b = sailboy.state(); const d = S.windFromAt(b, sailboy.environment()) - b.heading; return Math.atan2(Math.sin(d), Math.cos(d)); };
   window.drive = (orders, until, seconds) => { const t0 = sailboy.state().time; let frames = 0;
    while (sailboy.state().time - t0 < seconds) { const b = sailboy.state(); if (until(b)) return { ok: true, t: b.time - t0, frames };
     const o = typeof orders === 'function' ? orders(b) : orders; fakeGamepad.set({ axes: padPilot.frame(b, sailboy.environment(), o).axes }); gameFrame(); frames++; }
    fakeGamepad.set({ axes: [0, 0, 0, 0] }); return { ok: false, t: sailboy.state().time - t0, frames }; };
   window.dialog = () => document.querySelector('[role=dialog]')?.getAttribute('aria-label') ?? null;
  }); };
 const shot = async name => page.screenshot({ path: `artifacts/final/${name}.jpg`, type: 'jpeg', quality: 70 });

 // 1. Seven courses: bot frames through the live session, then the bot's helm and trim through the pad.
 await open('?course=harbour-hop');
 const ids = await page.evaluate(() => R.courses.map(c => c.id));
 for (const id of ids.filter(id => !only.length || only.includes(id))) {
  await open(`?course=${id}`);
  const bot = await page.evaluate(id => {
   const c = R.courseById(id), session = G.createSession({ settings: { ...C.defaultSettings, sheets: 'scoop' }, mode: { kind: 'trial', race: R.createRace(c) } }), route = R.pilotRoute(c); let pilot = R.startPilot(); const frames = [];
   const limit = (id === 'grand-tour' ? 4800 : 1200) * 120;
   while (session.run.status !== 'finished' && frames.length < limit) { const p = R.pilotStep(c, route, pilot, session.boat, session.environment, session.run.nextTarget); pilot = p.state; frames.push(p.frame); session.step(p.frame); session.drain(); }
   sailboy.settings.sheets = 'scoop'; sailboy.pause(); sailboy.reset(); sailboy.feed(frames); sailboy.settings.sheets = 'easy'; const run = sailboy.shell.run;
   return { status: run.status, time: R.totalTime(run), penalties: run.penalties, par: c.par, live: sailboy.hash(), headless: session.hash(), splits: run.splits.length, targets: c.targets.length };
  }, id);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) gameFrame(); });
  const resultsDialog = await page.evaluate(() => dialog());
  if (id === 'crumbs-slalom') await shot('results-bot-crumbs');
  // Results → A restarts the same course, the menu closes, the run is ready again.
  await page.evaluate(() => { fakeGamepad.set({ buttons: { 0: 1 } }); gameFrame(); fakeGamepad.set({ buttons: { 0: 0 } }); gameFrame(); });
  const afterRestart = await page.evaluate(() => ({ status: sailboy.shell.run.status, dialog: dialog(), paused: sailboy.shell.paused, best: sailboy.shell.run.bestTime }));
  const pad = await page.evaluate(id => {
   if (sailboy.shell.paused) sailboy.pause(false);
   const c = R.courseById(id), route = R.pilotRoute(c); let pilot = R.startPilot(), groundings = 0, buoys = 0, wasGrounded = false, frames = 0, shotAt = 0;
   const limit = (id === 'grand-tour' ? 4800 : 1200) * 60, before = sailboy.events().length;
   while (sailboy.shell.run.status !== 'finished' && frames < limit) {
    const b = sailboy.state(), env = sailboy.environment(), p = R.pilotStep(c, route, pilot, b, env, sailboy.shell.run.nextTarget); pilot = p.state;
    const orders = { helm: p.frame.helm, main: b.surge < 0.8 ? 0.15 : 'best', jib: 'best', heelLimit: 25 * Math.PI / 180 };
    fakeGamepad.set({ axes: padPilot.frame(b, env, orders).axes }); gameFrame(); frames++;
    if (b.grounded && !wasGrounded) groundings++; wasGrounded = b.grounded;
    if (!shotAt && sailboy.shell.run.status === 'running' && sailboy.shell.run.elapsed > 60) shotAt = frames;
   }
   fakeGamepad.set({ axes: [0, 0, 0, 0] });
   const run = sailboy.shell.run, ev = sailboy.events().slice(before);
   return { status: run.status, time: R.totalTime(run), penalties: run.penalties, frames, groundings, buoyEvents: ev.filter(e => e.kind === 'buoy').length, tacks: run.tacks, gybes: run.gybes, sweeps: padPilot.sweeps.main + padPilot.sweeps.jib };
  }, id);
  const row = { id, bot, resultsDialog, afterRestart, pad };
  report.courses.push(row); log('course', row);
  assert.equal(bot.status, 'finished', `${id}: bot finishes in the page`); assert.equal(bot.live, bot.headless, `${id}: live feed = headless hash`);
  assert.equal(resultsDialog, 'results'); assert.equal(afterRestart.status, 'ready'); assert.equal(afterRestart.dialog, null);
 }
 // A mid-course picture with the ghost, at each of the three sizes.
 for (const [w, h, id, secs] of [[1280, 800, 'triangle', 200], [1920, 1080, 'crumbs-slalom', 260], [844, 390, 'lighthouse-lap', 150]]) {
  await page.setViewportSize({ width: w, height: h }); await open(`?course=${id}`);
  await page.evaluate(([id, secs]) => { const c = R.courseById(id), route = R.pilotRoute(c); let pilot = R.startPilot();
   if (sailboy.shell.paused) sailboy.pause(false);
   for (let i = 0; i < secs * 60; i++) { const b = sailboy.state(), env = sailboy.environment(), p = R.pilotStep(c, route, pilot, b, env, sailboy.shell.run.nextTarget); pilot = p.state;
    fakeGamepad.set({ axes: padPilot.frame(b, env, { helm: p.frame.helm, main: b.surge < 0.8 ? 0.15 : 'best', jib: 'best', heelLimit: 25 * Math.PI / 180 }).axes }); gameFrame(); } }, [id, secs]);
  await shot(`sailing-${w}x${h}-${id}`);
 }
 await page.setViewportSize({ width: 1280, height: 800 });

 // 2. Incidents.
 // Restart mid-run: hold Y through the real loop.
 await open('?course=harbour-hop');
 report.incidents.restart = await page.evaluate(() => {
  const c = R.courseById('harbour-hop'), route = R.pilotRoute(c); let pilot = R.startPilot(); if (sailboy.shell.paused) sailboy.pause(false);
  for (let i = 0; i < 60 * 70; i++) { const b = sailboy.state(), env = sailboy.environment(), p = R.pilotStep(c, route, pilot, b, env, sailboy.shell.run.nextTarget); pilot = p.state; fakeGamepad.set({ axes: padPilot.frame(b, env, { helm: p.frame.helm, main: 'best', jib: 'best' }).axes }); gameFrame(); }
  fakeGamepad.set({ axes: [0, 0, 0, 0] }); const mid = { status: sailboy.shell.run.status, elapsed: sailboy.shell.run.elapsed, x: sailboy.state().position.x };
  let held = 0; fakeGamepad.set({ buttons: { 3: 1 } }); while (sailboy.shell.run.status !== 'ready' && held < 120) { gameFrame(); held++; }
  fakeGamepad.set({ buttons: { 3: 0 } }); gameFrame();
  const b = sailboy.state(); return { mid, framesHeld: held, heldSeconds: held / 60, after: sailboy.shell.run.status, atSpawn: Math.hypot(b.position.x - c.spawn.position.x, b.position.y - c.spawn.position.y) < 3, restartEvent: sailboy.events().some(e => e.kind === 'restart' && e.time < 1) };
 });
 log('restart', report.incidents.restart); assert.equal(report.incidents.restart.mid.status, 'running'); assert.equal(report.incidents.restart.after, 'ready');

 // A missed mark on the Triangle: sail the route without mark 1, then go back for it.
 await open('?course=triangle');
 report.incidents.missedMark = await page.evaluate(() => {
  const c = R.courseById('triangle'), full = R.pilotRoute(c), skip = full.filter(p => p.target !== 0), session = G.createSession({ settings: { ...C.defaultSettings, sheets: 'scoop' }, mode: { kind: 'trial', race: R.createRace(c) } });
  let pilot = R.startPilot(); const frames = []; let n = 0;
  while (pilot.waypoint < skip.length - 1 && n < 900 * 120) { const p = R.pilotStep(c, skip, pilot, session.boat, session.environment); pilot = p.state; frames.push(p.frame); session.step(p.frame); session.drain(); n++; }
  for (let i = 0; i < 60 * 120; i++) { const p = R.pilotStep(c, skip, pilot, session.boat, session.environment); pilot = p.state; frames.push(p.frame); session.step(p.frame); session.drain(); }
  const missed = { status: session.run.status, nextTarget: session.run.nextTarget, splits: session.run.splits.length, elapsed: session.run.elapsed };
  pilot = R.startPilot(); let m = 0;
  while (session.run.status !== 'finished' && m < 1200 * 120) { const p = R.pilotStep(c, full, pilot, session.boat, session.environment, session.run.nextTarget); pilot = p.state; frames.push(p.frame); session.step(p.frame); session.drain(); m++; }
  sailboy.settings.sheets = 'scoop'; sailboy.pause(); sailboy.reset(); sailboy.feed(frames); sailboy.settings.sheets = 'easy';
  return { missed, recovered: { status: sailboy.shell.run.status, time: R.totalTime(sailboy.shell.run), par: c.par, splits: sailboy.shell.run.splits.length } };
 });
 log('missedMark', report.incidents.missedMark);
 assert.equal(report.incidents.missedMark.missed.nextTarget, 0); assert.notEqual(report.incidents.missedMark.missed.status, 'finished'); assert.equal(report.incidents.missedMark.recovered.status, 'finished');

 // A buoy hit: steer through the pad straight at the first mark.
 await open('?course=harbour-hop');
 report.incidents.buoy = await page.evaluate(() => {
  const c = R.courseById('harbour-hop'), t = c.targets[0], mark = t.kind === 'mark' ? t.mark.position : t.gate.port; if (sailboy.shell.paused) sailboy.pause(false);
  const before = sailboy.events().length;
  const r = drive({ toward: mark, main: 'best', jib: 'best' }, () => sailboy.events().slice(before).some(e => e.kind === 'buoy'), 400);
  const p0 = sailboy.shell.run.penalties; drive({ heading: sailboy.state().heading + 1.2, main: 'best', jib: 'best' }, () => false, 8);
  const run = sailboy.shell.run, ev = sailboy.events().slice(before).filter(e => e.kind === 'buoy' || e.kind === 'shore'); return { penaltiesAtFirstTouch: p0, contacts: ev.map(e => `${e.kind}:${e.id}@${e.time.toFixed(2)}`), hit: r.ok, t: r.t, penalties: run.penalties, penaltySeconds: R.totalTime(run) - run.elapsed, speedKn: sailboy.state().speed / 0.514444 };
 });
 await shot('buoy-hit'); log('buoy', report.incidents.buoy); assert.ok(report.incidents.buoy.hit);

 // Slam and controlled gybes, in irons and out: the Windward–Leeward water in the fresh preset.
 const openWater = async () => { await open('?course=windward-leeward'); await page.evaluate(() => { const c = R.courseById('windward-leeward'); sailboy.shell.setMode({ kind: 'trial', race: R.createRace({ ...c, windPreset: 'fresh' }) }); if (sailboy.shell.paused) sailboy.pause(false);
  // The course spawns head to wind with way on; bear away onto port tack first.
  drive({ helm: 0.6, main: 0.3, jib: 'best' }, () => Math.abs(twaNow()) > 80 * Math.PI / 180, 30); }); };
 await openWater();
 report.incidents.gybes = await page.evaluate(() => {
  const D = Math.PI / 180, out = {};
  for (const [name, main, side] of [['slam', 0.02, -1], ['controlled', 0.95, 1]]) {
   drive({ twa: side * 150 * D, main: 'best', jib: 'best' }, () => false, 25);
   drive({ twa: side * 168 * D, main, jib: 'best' }, () => false, 15);
   const before = sailboy.events().length, b0 = sailboy.state();
   const r = drive({ helm: -side * 0.5, main }, () => sailboy.events().slice(before).some(e => e.kind === 'boom'), 30);
   drive({ helm: 0, main }, () => false, 3);
   const boom = sailboy.events().slice(before).find(e => e.kind === 'boom'), maxHeel = Math.abs(sailboy.state().heel) / D;
   out[name] = { boomCame: r.ok, impulse: boom?.impulse, slam: boom?.slam, mainTrim: b0.mainTrim, entryKn: b0.speed / 0.514444, heelAfterDeg: maxHeel };
  }
  return out;
 });
 log('gybes', report.incidents.gybes); assert.equal(report.incidents.gybes.slam.slam, true); assert.equal(report.incidents.gybes.controlled.slam, false);
 await openWater();
 report.incidents.irons = await page.evaluate(() => {
  const D = Math.PI / 180;
  const trim = { main: 'best', jib: 'best', heelLimit: 22 * D };
  drive({ twa: -50 * D, ...trim }, () => false, 30);
  const entry = sailboy.state().speed / 0.514444;
  let minSurge = Infinity; drive({ twa: 0, main: 0.8, jib: 0.8 }, b => { minSurge = Math.min(minSurge, b.surge); return b.surge < -0.25; }, 60);
  const sternway = minSurge / 0.514444, twaInIrons = twaNow() / D;
  // Out the real way: helm over while she makes sternway, sheets eased, until she lies across the
  // wind; then helm amidships and the jib in until she has way on again, then sail.
  const fall = drive({ helm: 0.8, main: 0.05, jib: 0.05 }, () => Math.abs(twaNow()) > 70 * D, 60);
  const way = drive({ helm: 0, main: 0.3, jib: 'best' }, b => b.surge > 0.5, 30);
  // Main eased until she is moving, as the reference sailor does: sheeted hard at 1.5 kn she rounds up again.
  const side = Math.sign(twaNow()); drive(b => ({ twa: side * 80 * D, ...trim, main: b.surge < 1.5 ? 0.2 : 'best' }), () => false, 30);
  return { entryKn: entry, sternwayKn: sternway, twaInIronsDeg: twaInIrons, fellOff: fall.ok, fallSeconds: fall.t, wayOn: way.ok, waySeconds: way.t, speedAfter30sKn: sailboy.state().speed / 0.514444 };
 });
 await shot('after-irons'); log('irons', report.incidents.irons); assert.ok(report.incidents.irons.sternwayKn < 0); assert.ok(report.incidents.irons.fellOff); assert.ok(report.incidents.irons.speedAfter30sKn > 4);

 // 3. Free sailing in each wind: out of the harbour and a reach east past Long Sandy, through the pad.
 for (const wind of ['light', 'moderate', 'fresh', 'gusty']) {
  await open(`?play=1&wind=${wind}`);
  const r = await page.evaluate(() => { if (sailboy.shell.paused) sailboy.pause(false); const trim = { main: 'best', jib: 'best', heelLimit: 22 * Math.PI / 180 };
   const leave = drive({ toward: { x: 300, y: -430 }, ...trim }, b => Math.hypot(b.position.x - 300, b.position.y + 430) < 40, 400);
   let max = 0, sum = 0, n = 0, heel = 0, grounded = false;
   const reach = drive({ toward: { x: 820, y: -420 }, ...trim }, b => { max = Math.max(max, b.speed); sum += b.speed; n++; heel = Math.max(heel, Math.abs(b.heel)); grounded ||= b.grounded; return b.position.x > 800; }, 400);
   const w = sailboy.windSample(sailboy.state().position.x, sailboy.state().position.y, sailboy.state().time);
   return { leave: leave.ok, leaveS: +leave.t.toFixed(1), reach: reach.ok, reachS: +reach.t.toFixed(1), meanKn: +(sum / n / 0.514444).toFixed(2), maxKn: +(max / 0.514444).toFixed(2), maxHeelDeg: +(heel * 180 / Math.PI).toFixed(1), grounded, windKn: +(Math.hypot(w.velocity?.x ?? 0, w.velocity?.y ?? 0) / 0.514444).toFixed(1) }; });
  await shot(`free-${wind}`); report.winds.push({ wind, ...r }); log('wind', { wind, ...r });
  assert.ok(r.leave && r.reach && !r.grounded, `${wind}: out of the harbour and reached east`);
 }

 // 4. Reload: Feel and shell settings and course bests/ghosts survive.
 await open('?play=1');
 const set = await page.evaluate(() => { const feel = JSON.parse(localStorage.getItem('sailboy.feel.v1') ?? 'null'), shellSettings = localStorage.getItem('sailboy.shell.v1'); return { feel, shellSettings: !!shellSettings }; });
 await open('');
 const key = async k => { await page.keyboard.press(k); await page.evaluate(() => gameFrame()); };
 for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter', 'Enter']) await key(k);
 const gainBefore = await page.evaluate(() => sailboy.settings.sweepGain);
 await page.locator('.shell-paper input[type=range]').first().focus(); await key('ArrowRight'); await key('ArrowRight');
 const gainSet = await page.evaluate(() => sailboy.settings.sweepGain);
 await key('Escape'); await page.selectOption('select[aria-label=Camera]', 'boat-up'); await page.selectOption('select[aria-label^=Keel]', 'swing');
 await page.reload(); await page.waitForFunction(() => window.sailboy);
 const after = await page.evaluate(async () => { const R = await import('/src/race/index.ts'); return { gain: sailboy.settings.sweepGain, camera: sailboy.settings.camera, keel: sailboy.settings.keelType, bests: R.courses.map(c => { const b = R.readBest(localStorage, c); return b ? { id: c.id, time: +b.time.toFixed(3), ghostRows: b.track.length } : { id: c.id, none: true }; }) }; });
 await open('?course=harbour-hop'); const ghost = await page.evaluate(() => { if (sailboy.shell.paused) sailboy.pause(false); drive({ heading: Math.PI / 2, main: 'best', jib: 'best' }, () => false, 20); return { bestTime: sailboy.shell.run.bestTime }; });
 report.reload = { before: set, gainBefore, gainSet, after, ghost };
 log('reload', report.reload); assert.notEqual(gainSet, gainBefore); assert.equal(after.gain, gainSet); assert.equal(after.camera, 'boat-up'); assert.equal(after.keel, 'swing'); assert.ok(after.bests.every(b => !b.none) || only.length); assert.ok(ghost.bestTime > 0 || only.length);

 assert.deepEqual(errors, []);
 await writeFile('artifacts/final/report.json', JSON.stringify(report, null, 1));
 console.log('final sea trial passed');
} finally { await browser?.close(); await server.close(); }
