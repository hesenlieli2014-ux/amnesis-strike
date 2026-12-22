// Skins the admin has given to players, kept in gifts.json. Giving needs the admin key.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SKINS } from './src/game/weaponDefs.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

function adminKey() {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const file = here('./.env.admin'); // Vite never serves .env.* files
  if (!existsSync(file)) writeFileSync(file, randomBytes(8).toString('hex'));
  return readFileSync(file, 'utf8').trim();
}

export function giftsApi() {
  const store = here('./gifts.json');
  const read = () => (existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : {});
  const key = adminKey();
  console.log('Skin admin API ready at /api/gifts. Set ADMIN_KEY in the host environment to configure access.');

  const send = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
    return true;
  };

  // Returns true when the request was for gifts.
  return (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/api/gifts') return false;
    if (req.method === 'GET') return send(res, 200, read()[url.searchParams.get('player')] || []);
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed.' });
    if (req.headers['x-admin-key'] !== key) return send(res, 401, { error: 'Wrong admin key.' });
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1000) req.destroy();
    });
    req.on('end', () => {
      try {
        const { player, skin } = JSON.parse(body);
        const [weapon, id] = String(skin).split(':');
        const real = id !== 'default' && SKINS[weapon]?.some((s) => s.id === id);
        if (!/^[A-Z0-9]{6}$/.test(player) || !real) return send(res, 400, { error: 'Check the player ID and skin.' });
        const all = read();
        all[player] = [...new Set([...(all[player] || []), skin])];
        writeFileSync(store, JSON.stringify(all, null, 1));
        send(res, 200, {});
      } catch {
        send(res, 400, { error: 'The skin could not be given.' });
      }
    });
    return true;
  };
}
