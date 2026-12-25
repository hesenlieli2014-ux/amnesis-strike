// Skins made on the admin page, and gifts of skins or credits. Changing either needs the admin key.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WEAPONS, WEAPON_ORDER, SKINS, KNIVES } from './src/game/weaponDefs.js';
import { openStorage } from './storage.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

function adminKey() {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const file = here('./.env.admin'); // Vite never serves .env.* files
  if (!existsSync(file)) writeFileSync(file, randomBytes(8).toString('hex'));
  return readFileSync(file, 'utf8').trim();
}

// An answer the caller should see, with its status.
const refuse = (status, message) => Object.assign(new Error(message), { status });

const readBody = (req, limit) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > limit) req.destroy();
  });
  req.on('end', () => {
    try { resolve(JSON.parse(body)); } catch { reject(refuse(400, 'The request could not be read.')); }
  });
  req.on('error', reject);
});

export function giftsApi() {
  const storage = openStorage();
  const key = adminKey();
  console.log(`Skin admin API ready. Skins and gifts are kept in ${storage.where}.`);

  const send = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const allow = (req) => { if (req.headers['x-admin-key'] !== key) throw refuse(401, 'Wrong admin key.'); };

  // A gift is either one skin or an amount of credits.
  async function give(req) {
    const { player, skin, credits } = await readBody(req, 1000);
    if (!/^[A-Z0-9]{6}$/.test(player)) throw refuse(400, 'Check the player ID.');
    let gift = skin;
    if (credits !== undefined) {
      if (!Number.isInteger(credits) || credits < 1 || credits > 100000) throw refuse(400, 'Give between 1 and 100000 credits.');
      gift = `credits:${credits}:${randomBytes(6).toString('hex')}`; // the ID lets each gift count once
    } else {
      const [weapon, id] = String(skin).split(':');
      const real = (id === 'default' && KNIVES.includes(weapon)) || (id !== 'default' && SKINS[weapon]?.some((s) => s.id === id))
        || (await storage.skins()).some((s) => s.weapon === weapon && s.id === id);
      if (!real) throw refuse(400, 'Check the skin.');
    }
    await storage.addGift(player, gift);
    return {};
  }

  async function make(req) {
    const { weapon, name, tier, color } = await readBody(req, 3e6);
    const ok = WEAPON_ORDER.includes(weapon) && WEAPONS[weapon].class !== 'grenade'
      && /^[\p{L}\p{N} _-]{1,24}$/u.test(name) && ['common', 'rare', 'legendary'].includes(tier)
      && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(color);
    if (!ok) throw refuse(400, 'Check the weapon, name (letters and numbers, up to 24) and picture.');
    const id = `custom_${randomBytes(5).toString('hex')}`;
    await storage.addSkin({ id, weapon, name, tier, color });
    return { id };
  }

  async function answer(req, url) {
    if (url.pathname === '/api/gifts') {
      const player = url.searchParams.get('player') || '';
      if (req.method === 'GET') return /^[A-Z0-9]{6}$/.test(player) ? storage.gifts(player) : [];
      if (req.method !== 'POST') throw refuse(405, 'Not allowed.');
      allow(req);
      return give(req);
    }
    if (req.method === 'GET') return storage.skins();
    allow(req);
    if (req.method === 'POST') return make(req);
    if (req.method !== 'DELETE') throw refuse(405, 'Not allowed.');
    await storage.removeSkin(url.searchParams.get('id'));
    return {};
  }

  // Returns true when the request was for skins or gifts.
  return (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/api/gifts' && url.pathname !== '/api/skins') return false;
    answer(req, url).then((body) => send(res, 200, body), (err) => {
      if (!err.status) console.error(err);
      send(res, err.status || 503, { error: err.status ? err.message : 'Skin storage is not answering. Try again.' });
    });
    return true;
  };
}
