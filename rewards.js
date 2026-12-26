// Signed-in players' stats and credits are worked out here, not in the browser.
import { users } from './users.js';
import { openStorage } from './storage.js';
import { QUESTS } from './src/game/questList.js';

const KEYS = ['kills', 'deaths', 'heads', 'nadekills', 'rounds', 'matches', 'dmkills', 'wingwins'];
const PAY = { kills: 100, rounds: 300 };
// [burst, seconds to earn one more]: faster reports than this are ignored.
const LIMIT = { kills: [10, 2], heads: [10, 2], rounds: [2, 30], matches: [1, 120], wingwins: [1, 120] };
const buckets = new Map();
function allowed(id, key) {
  const [size, every] = LIMIT[key] ?? [10, 2];
  const b = buckets.get(`${id}:${key}`) ?? { n: size, at: Date.now() };
  b.n = Math.min(size, b.n + (Date.now() - b.at) / 1000 / every);
  b.at = Date.now();
  buckets.set(`${id}:${key}`, b);
  if (b.n < 1) return false;
  b.n -= 1;
  return true;
}

// One change per player at a time, so quick kills do not overwrite each other.
const queues = new Map();
export function inTurn(id, job) {
  const next = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(job);
  queues.set(id, next);
  return next;
}

export const event = (id, key) => inTurn(id, async () => {
  const user = await users.get(id);
  const messages = [];
  if (!KEYS.includes(key) || !allowed(id, key)) return { user, messages };
  const stats = { ...user.stats, [key]: (user.stats[key] || 0) + 1 };
  let pay = PAY[key] ?? 0;
  for (const [name, k, goal, reward] of QUESTS) {
    if (k === key && stats[key] === goal) { pay += reward; messages.push(`QUEST DONE: ${name} +${reward} CR`); }
  }
  if (key === 'heads') {
    const day = new Date().toDateString();
    if (stats.day !== day) { stats.day = day; stats.daily = 0; }
    if ((stats.daily += 1) === 25) { pay += 250; messages.push('DAILY MISSION DONE // +250 CR'); }
  }
  const skins = { ...user.skins, credits: user.skins.credits + pay };
  return { user: await users.update(id, { stats, skins }), messages };
});

// The store may spend credits and equip, never add credits or free items.
export const spend = (id, next) => inTurn(id, async () => {
  const user = await users.get(id);
  const old = user.skins;
  const { credits, owned, equipped } = next;
  if (!Number.isInteger(credits) || !Array.isArray(owned) || !equipped || typeof equipped !== 'object') return null;
  const added = owned.filter((item) => !old.owned.includes(item));
  if (credits < 0 || credits > old.credits || added.length > 1 || (added.length && old.credits - credits < 250)) return null;
  return users.update(id, { skins: { ...old, credits, owned: [...old.owned, ...added], equipped } });
});

export const claim = (id) => inTurn(id, async () => {
  const user = await users.get(id);
  const skins = { claimed: [], ...user.skins };
  for (const gift of await openStorage().gifts(user.shortId)) {
    const [kind, amount] = gift.split(':');
    if (kind !== 'credits') { if (!skins.owned.includes(gift)) skins.owned = [...skins.owned, gift]; }
    else if (!skins.claimed.includes(gift)) { skins.credits += Number(amount); skins.claimed = [...skins.claimed, gift]; }
  }
  return users.update(id, { skins });
});
