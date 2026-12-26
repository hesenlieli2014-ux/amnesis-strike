import { defineConfig } from 'vite';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { attachRelay } from './relay.js';
import { giftsApi } from './giftsApi.js';
import { authMiddleware } from './authApi.js';

// Unknown page addresses get 404.html, in dev and preview as in server.js.
function notFound(server, roots, page) {
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0];
    const isPage = req.headers.accept?.includes('text/html');
    const exists = path === '/' || roots.some((root) => existsSync(join(root, path)) && statSync(join(root, path)).isFile());
    if (!isPage || exists) return next();
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(readFileSync(page));
  });
}
const missingPage = {
  name: 'custom-404',
  configureServer: (s) => () => notFound(s, ['.', 'public'], 'public/404.html'),
  configurePreviewServer: (s) => notFound(s, ['dist'], 'dist/404.html'),
};

const relay = {
  name: 'mp-relay',
  configureServer: (s) => attachRelay(s.httpServer),
  configurePreviewServer: (s) => attachRelay(s.httpServer),
};

function giftsPlugin() {
  const api = giftsApi();
  const use = (s) => {
    s.middlewares.use(authMiddleware());
    s.middlewares.use((req, res, next) => { if (!api(req, res)) next(); });
  };
  return { name: 'gifts-api', configureServer: use, configurePreviewServer: use };
}

export default defineConfig({
  plugins: [giftsPlugin(), relay, missingPage],
  appType: 'mpa', // no silent fallback to the menu
  // index.html is the menu, game.html the game: both must be in the build.
  build: { target: 'esnext', rollupOptions: { input: ['index.html', 'game.html', 'admin.html'] } },
  server: {
    host: true,
    allowedHosts: ['carpool-washcloth-uranium.ngrok-free.dev'],
  },
  preview: {
    host: true,
    allowedHosts: ['carpool-washcloth-uranium.ngrok-free.dev'],
  },
});