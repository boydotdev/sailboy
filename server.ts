import { realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

export function createHandler(root: string) {
  const base = realpath(root);
  return async (request: Request): Promise<Response> => {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      headers.set('Allow', 'GET, HEAD');
      return new Response(null, { status: 405, headers });
    }
    let pathname: string;
    try { pathname = decodeURIComponent(new URL(request.url).pathname); }
    catch { return new Response(null, { status: 400, headers }); }
    if (pathname === '/healthz') {
      headers.set('Content-Type', 'text/plain; charset=utf-8');
      return new Response(request.method === 'HEAD' ? null : 'ok', { headers });
    }
    if (pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').includes('..')) {
      return new Response(null, { status: 403, headers });
    }
    try {
      const directory = await base;
      const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
      const path = await realpath(resolve(directory, relative));
      if (!path.startsWith(directory + sep)) return new Response(null, { status: 403, headers });
      const file = Bun.file(path);
      if (!(await file.stat()).isFile()) return new Response(null, { status: 404, headers });
      headers.set('Content-Length', String(file.size));
      headers.set('Content-Type', types[extname(path)] ?? 'application/octet-stream');
      if (/^assets\/.+-[A-Za-z0-9_-]{8,}\.[^/]+$/.test(relative)) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      }
      return new Response(request.method === 'HEAD' ? null : file, { headers });
    } catch { return new Response(null, { status: 404, headers }); }
  };
}

if (import.meta.main) {
  Bun.serve({ hostname: '127.0.0.1', port: 4863, fetch: createHandler(resolve(import.meta.dir, 'dist')) });
  console.log('sailboy listening on 127.0.0.1:4863');
}
