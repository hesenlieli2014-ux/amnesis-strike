import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRelay } from './relay.js';
import { giftsApi } from './giftsApi.js';
import { authMiddleware, sendJson } from './authApi.js';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const distDir = join(root, 'dist');
const port = Number.parseInt(process.env.PORT ?? '8080', 10);
const host = process.env.HOST ?? '0.0.0.0';

// Load local .env for development (never committed; Render uses its own env vars).
try { process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url))); } catch { /* not there */ }

const handleAuth = authMiddleware();


if (!existsSync(distDir)) {
  console.error('The production bundle was not found. Run "npm run build" first.');
  process.exit(1);
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function resolveRequestPath(requestUrl) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(requestUrl ?? '/', 'http://localhost').pathname); } catch { return null; }
  const relativePath = normalize(pathname).replace(/^([/\\])+/, '');
  const filePath = resolve(distDir, relativePath || 'index.html');

  const pathFromDist = relative(distDir, filePath);
  if (pathFromDist.startsWith('..') || isAbsolute(pathFromDist)) {
    return null;
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    return filePath;
  }

  return join(distDir, '404.html');
}

const gifts = giftsApi();
const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  if (pathname.startsWith('/auth/') || pathname.startsWith('/api/user/')) {
    handleAuth(request, response).catch((err) => {
      console.error('Auth error:', err);
      sendJson(response, 503, { error: 'Auth service is not answering. Try again.' });
    });
    return;
  }
  if (pathname === '/healthz') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ ok: true, service: 'amnesis-strike' }));
    return;
  }
  if (gifts(request, response)) return;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('Method Not Allowed');
    return;
  }

  const filePath = resolveRequestPath(request.url);
  if (!filePath) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  const extension = extname(filePath).toLowerCase();
  response.writeHead(filePath === join(distDir, '404.html') ? 404 : 200, {
    'Content-Type': mimeTypes[extension] ?? 'application/octet-stream',
    'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=3600',
  });

  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
});

attachRelay(server);

server.listen(port, host, () => {
  console.log(`Amnesis Strike is available at http://localhost:${port}`);
});
