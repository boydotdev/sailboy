import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { installFakeGamepad } from './fake-gamepad.mjs';
const root = resolve('dist');
const server = createServer(async (req, res) => {
 try { const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname); if (!path.startsWith(root + '/') && path !== root) { res.writeHead(403).end(); return; }
 const file = path === root ? join(root, 'index.html') : path;
 res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] ?? 'application/octet-stream'); res.end(await readFile(file));
 } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
let browser;
try {
 const cache = join(homedir(), 'Library/Caches/ms-playwright');
 async function find(dir) { for (const entry of await readdir(dir, { withFileTypes: true })) { const p = join(dir, entry.name); if (entry.isFile() && ['Chromium', 'Google Chrome for Testing', 'chrome', 'headless_shell', 'chrome-headless-shell'].includes(entry.name)) return p; if (entry.isDirectory()) { const found = await find(p); if (found) return found; } } }
 const executablePath = process.env.CHROMIUM_PATH ?? await find(cache); assert.ok(executablePath, 'cached Chromium not found');
 browser = await chromium.launch({ executablePath, headless: true });
 const page = await browser.newPage({ viewport: { width: 1000, height: 700 } }); const errors = [];
 page.on('pageerror', e => errors.push(e.message)); await page.addInitScript(installFakeGamepad);
 await page.goto(`http://127.0.0.1:${server.address().port}/?play=1`); await page.waitForFunction(() => !!window.sailboy);
 await page.evaluate(() => { window.sailboy.pause(); window.sailboy.reset(); window.sailboy.settings.sheets = 'scoop'; }); // the rim sweep's own path
 const measurements = await page.evaluate(() => {
 const game = window.sailboy;
 window.fakeGamepad.set({ axes: [0, 0, 0, 0] }); game.advance(1); game.reset();
 const start = game.state();
 const sweep = top => {
 for (let i = 0; i <= 60; i++) {
 const a = Math.PI * i / 60 * (top ? 1 : -1);
 window.fakeGamepad.set({ axes: [0, 0, Math.cos(a), -Math.sin(a)] }); game.advance(1);
 }
 };
 sweep(false); const bottom = game.state();
 window.fakeGamepad.set({ axes: [0, 0, 0, 0] }); game.advance(1); const released = game.state();
 sweep(true); const top = game.state();
 window.fakeGamepad.set({ axes: [0, 0, 0, 0] }); game.advance(1); const final = game.state();
 return { mainTravel: bottom.mainTrim - start.mainTrim, jibAfterBottom: bottom.jibTrim - start.jibTrim,
 jibTravel: top.jibTrim - released.jibTrim, mainAfterTop: top.mainTrim - released.mainTrim,
 releaseMain: released.mainTrim - bottom.mainTrim, releaseJib: final.jibTrim - top.jibTrim };
 });
 const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
 near(measurements.mainTravel, 0.36); near(measurements.jibAfterBottom, 0);
 near(measurements.jibTravel, 0.36); near(measurements.mainAfterTop, 0);
 near(measurements.releaseMain, 0); near(measurements.releaseJib, 0);
 await page.locator('.sailboy-feel summary').click();
 await page.getByRole('slider', { name: 'sweep gain', exact: true }).fill('0.42');
 assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sailboy.feel.v1')).sweepGain), 0.42);
 await page.getByRole('slider', { name: 'sweep gain', exact: true }).fill('0.36');
 await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copiedFeel = text; } } }); });
 await page.getByRole('button', { name: 'copy', exact: true }).click();
 const copied = await page.evaluate(() => window.copiedFeel);
 assert.equal(JSON.parse(copied).sweepGain, 0.36); assert.equal(copied.includes('\n'), false);
 await page.evaluate(() => { window.fakeGamepad.set({ axes: [-0.45, 0, 0, 1] }); window.sailboy.advance(1); window.fakeGamepad.set({ axes: [-0.45, 0, -0.8, 0.6] }); window.sailboy.advance(1); });
 await mkdir('artifacts', { recursive: true }); await page.screenshot({ path: 'artifacts/feel.png' });
 await page.setViewportSize({ width: 740, height: 360 });
 await page.evaluate(() => { window.dispatchEvent(new Event('resize')); document.querySelector('.sailboy-touch').style.display = 'block'; });
 await page.screenshot({ path: 'artifacts/feel-phone.png' });
 // Two simultaneous captured pointers operate independently; releasing the sheet cleats it.
 const touch = await page.evaluate(() => {
 const game = window.sailboy; window.fakeGamepad.set({ axes: [0, 0, 0, 0] }); game.advance(1); game.reset();
 const pads = [...document.querySelectorAll('.sailboy-thumb')];
 // Synthetic PointerEvents cannot set capture, so stub capture only for this deterministic trace.
 pads.forEach(p => { p.setPointerCapture = () => {}; });
 const event = (p, type, id, x, y) => { const r = p.getBoundingClientRect(); p.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, clientX: r.x + r.width * (x + 1) / 2, clientY: r.y + r.height * (1 - y) / 2 })); };
 event(pads[0], 'pointerdown', 1, 0.6, 0); event(pads[1], 'pointerdown', 2, 1, 0); game.advance(1);
 const start = game.state();
 for (let i = 1; i <= 30; i++) { const a = -Math.PI * i / 30; event(pads[1], 'pointermove', 2, Math.cos(a), Math.sin(a)); game.advance(1); }
 const end = game.state(); event(pads[1], 'pointerup', 2, 0, 0); game.advance(1); const released = game.state();
 event(pads[0], 'pointerup', 1, 0, 0);
 return { main: end.mainTrim - start.mainTrim, jib: end.jibTrim - start.jibTrim, release: released.mainTrim - end.mainTrim, rudder: end.rudderAngle };
 });
 near(touch.main, 0.36); near(touch.jib, 0); near(touch.release, 0); assert.ok(touch.rudder > 0);
 await page.locator('.sailboy-feel summary').click();
 await page.screenshot({ path: 'artifacts/touch-phone.png' });
 assert.deepEqual(errors, []); console.log(JSON.stringify({ measurements, touch, screenshots: ['artifacts/feel.png', 'artifacts/feel-phone.png', 'artifacts/touch-phone.png'], pageErrors: errors }));
} finally { await browser?.close(); await new Promise(r => server.close(r)); }
