// Shared by the first-playable browser checks: serve dist on an ephemeral loopback port, launch the
// cached headless Chromium (no downloads), and optionally replace requestAnimationFrame with a
// deterministic 60 Hz frame clock so the real game loop runs exactly when the test says.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, extname, join } from 'node:path';
import { installFakeGamepad } from './fake-gamepad.mjs';

export async function withGame(fn, { viewport = { width: 1000, height: 700 }, deviceScaleFactor = 1, frameClock = true, query = '?play=1' } = {}) {
 const root = resolve('dist');
 const server = createServer(async (req, res) => {
  try { const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname); if (!path.startsWith(root + '/') && path !== root) { res.writeHead(403).end(); return; }
   const file = path === root ? join(root, 'index.html') : path;
   res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest':'application/manifest+json', '.png':'image/png' })[extname(file)] ?? 'application/octet-stream'); res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
 });
 await new Promise(r => server.listen(0, '127.0.0.1', r));
 let browser;
 try {
  async function find(dir) { for (const e of await readdir(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isFile() && ['Chromium', 'Google Chrome for Testing', 'chrome', 'headless_shell', 'chrome-headless-shell'].includes(e.name)) return p; if (e.isDirectory()) { const q = await find(p); if (q) return q; } } }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? await find(join(homedir(), 'Library/Caches/ms-playwright')), headless: true });
  const page = await browser.newPage({ viewport, deviceScaleFactor }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(installFakeGamepad);
  if (frameClock) await page.addInitScript(() => { let queue = [], now = 100; window.requestAnimationFrame = fn => { queue.push(fn); return queue.length; };
   window.gameFrame = () => { now += 1000 / 60; const q = queue; queue = []; q.forEach(fn => fn(now)); }; });
  await page.goto(`http://127.0.0.1:${server.address().port}/${query}`); await page.waitForFunction(() => !!window.sailboy);
  return await fn(page, errors, browser);
 } finally { await browser?.close(); await new Promise(r => server.close(r)); }
}
