// Where made skins and gifts are kept. With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set
// they live in an online database that updates and redeploys do not touch; without them, in local files.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));
// .env.storage is for running on your own computer; the host uses its environment variables.
try { process.loadEnvFile(file('.env.storage')); } catch { /* not there */ }

const readFile = (name, empty) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : empty);
const writeFile = (name, data) => writeFileSync(file(name), JSON.stringify(data));

function fileStorage() {
  return {
    where: 'local files',
    skins: async () => readFile('skins.json', []),
    addSkin: async (skin) => writeFile('skins.json', [...readFile('skins.json', []), skin]),
    removeSkin: async (id) => writeFile('skins.json', readFile('skins.json', []).filter((s) => s.id !== id)),
    gifts: async (player) => readFile('gifts.json', {})[player] || [],
    addGift: async (player, gift) => {
      const all = readFile('gifts.json', {});
      all[player] = [...new Set([...(all[player] || []), gift])];
      writeFile('gifts.json', all);
    },
  };
}

function onlineStorage(url, token) {
  const run = async (...command) => {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(command), signal: AbortSignal.timeout(10000) });
    const body = await res.json();
    if (!res.ok || body.error) throw new Error(body.error || `Storage answered ${res.status}`);
    return body.result;
  };
  const addSkin = (skin) => run('HSET', 'amnesis:skins', skin.id, JSON.stringify(skin));
  const addGift = (player, gift) => run('SADD', `amnesis:gifts:${player}`, gift);

  // Copies what is in the local files into the database, each item only once, so deleted ones stay deleted.
  let copied;
  const copyFiles = () => copied ||= (async () => {
    for (const skin of readFile('skins.json', [])) {
      if (!await run('SISMEMBER', 'amnesis:copied', skin.id)) { await addSkin(skin); await run('SADD', 'amnesis:copied', skin.id); }
    }
    for (const [player, gifts] of Object.entries(readFile('gifts.json', {}))) {
      for (const gift of gifts) {
        const mark = `${player}:${gift}`;
        if (!await run('SISMEMBER', 'amnesis:copied', mark)) { await addGift(player, gift); await run('SADD', 'amnesis:copied', mark); }
      }
    }
  })().catch((err) => { copied = null; throw err; });

  // Skins are large and asked for on every page load, so keep them for a few minutes.
  let cache = null, until = 0;
  return {
    where: 'the online database',
    skins: async () => {
      await copyFiles();
      if (cache && Date.now() < until) return cache;
      const list = [];
      // One at a time: all of them in one answer could pass the database's size limit.
      for (const id of await run('HKEYS', 'amnesis:skins')) {
        const skin = await run('HGET', 'amnesis:skins', id);
        if (skin) list.push(JSON.parse(skin));
      }
      cache = list;
      until = Date.now() + 5 * 60000;
      return list;
    },
    addSkin: async (skin) => { await addSkin(skin); cache = null; },
    removeSkin: async (id) => { await run('HDEL', 'amnesis:skins', id); cache = null; },
    gifts: async (player) => { await copyFiles(); return run('SMEMBERS', `amnesis:gifts:${player}`); },
    addGift,
  };
}

export function openStorage() {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = process.env;
  return url && token ? onlineStorage(url.trim(), token.trim()) : fileStorage();
}
