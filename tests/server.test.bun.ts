import { test, expect } from 'bun:test';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHandler } from '../server';

test('static release boundaries, MIME, methods and caching', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'sailboy-server-'));
  try {
    const root = join(temporary, 'dist');
    await mkdir(join(root, 'assets'), { recursive: true });
    await writeFile(join(root, 'index.html'), '<canvas></canvas>');
    await writeFile(join(root, 'version.json'), '{"commit":"fixture"}');
    await writeFile(join(root, 'assets/game-Abcd1234.js'), 'export {}');
    await writeFile(join(temporary, 'secret'), 'private');
    await symlink(join(temporary, 'secret'), join(root, 'escape'));
    const handle = createHandler(root);
    const get = (path: string, method = 'GET') => handle(new Request('http://localhost' + path, { method }));
    const index = await get('/');
    expect(await index.text()).toBe('<canvas></canvas>');
    expect(index.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(index.headers.get('Cache-Control')).toBe('no-store');
    expect((await get('/version.json')).headers.get('Cache-Control')).toBe('no-store');
    const asset = await get('/assets/game-Abcd1234.js');
    expect(asset.headers.get('Content-Type')).toBe('text/javascript; charset=utf-8');
    expect(asset.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(await (await get('/healthz')).text()).toBe('ok');
    const head = await get('/', 'HEAD');
    expect(await head.text()).toBe('');
    expect(head.headers.get('Content-Length')).toBe('17');
    expect((await get('/', 'POST')).status).toBe(405);
    expect((await get('/missing')).status).toBe(404);
    expect((await get('/escape')).status).toBe(403);
    expect((await get('/assets/..%2f..%2fsecret')).status).toBe(403);
    expect((await get('/%00')).status).toBe(403);
    expect((await get('/%ZZ')).status).toBe(400);
  } finally { await rm(temporary, { recursive: true, force: true }); }
});
