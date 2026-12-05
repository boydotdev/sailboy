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
 await page.evaluate(() => { window.sailboy.pause(); window.sailboy.reset(); });
 const before = await page.evaluate(() => window.sailboy.state());
 await page.keyboard.down('ArrowRight'); await page.evaluate(() => window.sailboy.advance(240)); await page.keyboard.up('ArrowRight');
 const after = await page.evaluate(() => window.sailboy.state());
 assert.ok(after.heading - before.heading > 0.1, 'keyboard helm turns bow starboard'); assert.ok(Math.abs(after.time - before.time - 2) < 1e-10);
 await page.evaluate(() => { window.fakeGamepad.set({ axes: [0.4, 0, 0.8, -0.6], buttons: { 0: 1 } }); });
 assert.deepEqual(await page.evaluate(() => Array.from(navigator.getGamepads()[0].axes)), [0.4, 0, 0.8, -0.6]);
 await page.evaluate(() => window.fakeGamepad.connect(false));
 assert.equal(await page.evaluate(() => navigator.getGamepads()[0]), null);
 await page.evaluate(() => window.fakeGamepad.connect());
 assert.equal(await page.evaluate(() => navigator.getGamepads()[0].mapping), 'standard');
 const hash = await page.evaluate(() => { const f = { helm: -0.5, mainDelta: 0.001, jibDelta: 0, pause: false, restart: false, map: false, zoom: 0 }; window.sailboy.feed(Array.from({ length: 120 }, () => f)); return window.sailboy.hash(); });
 // Repeat an explicit input log from the same initial state, independently of RAF timing.
 const replayHashes = await page.evaluate(() => {
 const frames = Array.from({ length: 240 }, (_, i) => ({ helm: i < 120 ? 0.4 : -0.2, mainDelta: 0.001, jibDelta: 0, pause: false, restart: false, map: false, zoom: 0 }));
 window.sailboy.reset(); window.sailboy.feed(frames); const a = window.sailboy.hash();
 window.sailboy.reset(); window.sailboy.feed(frames); return [a, window.sailboy.hash()];
 });
 assert.equal(replayHashes[0], replayHashes[1], 'browser input replay hashes match');
 await mkdir('artifacts', { recursive: true }); await page.screenshot({ path: 'artifacts/foundation.png' });
 await page.setViewportSize({ width: 740, height: 360 }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
 await page.screenshot({ path: 'artifacts/foundation-phone.png' });
 assert.deepEqual(errors, []); console.log(JSON.stringify({ headingBefore: before.heading, headingAfter: after.heading, steps: 240, hash, replayHashes, screenshots: ['artifacts/foundation.png', 'artifacts/foundation-phone.png'], pageErrors: errors }));
} finally { await browser?.close(); await new Promise(r => server.close(r)); }
