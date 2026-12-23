// Skins made on the admin page (skins.json), plus old gifts (gifts.json). Changing skins needs the admin key.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WEAPONS, WEAPON_ORDER } from './src/game/weaponDefs.js';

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
  console.log('Skin admin API ready at /api/skins. Set ADMIN_KEY in the host environment to configure access.');

  const send = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
    return true;
  };

  const skinStore = here('./skins.json');
  const readSkins = () => (existsSync(skinStore) ? JSON.parse(readFileSync(skinStore, 'utf8')) : []);
  const writeSkins = (list) => writeFileSync(skinStore, JSON.stringify(list));

  // Returns true when the request was for skins or gifts.
  return (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/gifts' && req.method === 'GET') return send(res, 200, read()[url.searchParams.get('player')] || []);
    if (url.pathname !== '/api/skins') return false;
    if (req.method === 'GET') return send(res, 200, readSkins());
    if (req.headers['x-admin-key'] !== key) return send(res, 401, { error: 'Wrong admin key.' });
    if (req.method === 'DELETE') {
      writeSkins(readSkins().filter((s) => s.id !== url.searchParams.get('id')));
      return send(res, 200, {});
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed.' });
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 3e6) req.destroy();
    });
    req.on('end', () => {
      try {
        const { weapon, name, tier, color } = JSON.parse(body);
        const ok = WEAPON_ORDER.includes(weapon) && WEAPONS[weapon].class !== 'grenade'
          && /^[\p{L}\p{N} _-]{1,24}$/u.test(name) && ['common', 'rare', 'legendary'].includes(tier)
          && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(color);
        if (!ok) return send(res, 400, { error: 'Check the weapon, name (letters and numbers, up to 24) and picture.' });
        const id = `custom_${randomBytes(5).toString('hex')}`;
        writeSkins([...readSkins(), { id, weapon, name, tier, color }]);
        send(res, 200, { id });
      } catch {
        send(res, 400, { error: 'The skin could not be saved.' });
      }
    });
    return true;
  };
}
