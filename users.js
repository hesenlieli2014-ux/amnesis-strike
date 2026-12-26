// User accounts linked to Google Sign-In. Kept in users.json (local file)
// so game data survives redeploys and follows the Google account, not just
// this browser's localStorage. Falls back gracefully: when no user is signed
// in everything keeps using localStorage exactly as before.
import crypto from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));
try { process.loadEnvFile(file('.env.storage')); } catch { /* not there */ }

const readFile = (name, empty) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : empty);
const writeFile = (name, data) => writeFileSync(file(name), JSON.stringify(data, null, 2));

export const EMPTY_USER = { stats: { kills: 0, deaths: 0, heads: 0 }, loadout: { primary: 'ak47', secondary: 'usps' }, credits: 1000, skins: { credits: 1000, owned: [], equipped: {} } };

function setLocal(id, data) {
  const all = readFile('users.json', {});
  all[id] = data;
  writeFile('users.json', all);
}

export function openUsers() {
  return {
    where: 'local file',
    list: () => readFile('users.json', {}),
    get: (id) => readFile('users.json', {})[id] || null,
    set: setLocal,
    findByGoogleId: (googleId) => {
      const all = readFile('users.json', {});
      return Object.values(all).find((u) => u.googleId === googleId) || null;
    },
    create: (profile) => {
      const id = crypto.randomBytes(8).toString('hex');
      const shortId = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
      const user = { id, shortId, ...profile, ...EMPTY_USER, createdAt: Date.now(), updatedAt: Date.now() };
      set(id, user);
      return user;
    },
    updateStats: (id, patch) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      user.stats = { ...user.stats, ...patch };
      user.updatedAt = Date.now();
      all[id] = user;
      writeFile('users.json', all);
      return user;
    },
    updateLoadout: (id, loadout) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      user.loadout = loadout;
      user.updatedAt = Date.now();
      all[id] = user;
      writeFile('users.json', all);
      return user;
    },
    addCredits: (id, amount) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      user.credits = (user.credits || 0) + amount;
      user.updatedAt = Date.now();
      all[id] = user;
      writeFile('users.json', all);
      return user;
    },
    setCredits: (id, amount) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      user.credits = amount;
      user.updatedAt = Date.now();
      all[id] = user;
      writeFile('users.json', all);
      return user;
    },
    getSkins: (id) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      return user.skins || EMPTY_USER.skins;
    },
    setSkins: (id, skins) => {
      const all = readFile('users.json', {});
      const user = all[id];
      if (!user) return null;
      user.skins = skins;
      user.updatedAt = Date.now();
      all[id] = user;
      writeFile('users.json', all);
      return user;
    },
  };
}
