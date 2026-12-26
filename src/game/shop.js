// Saved skin inventory and credits, shared by the menu store and the game.
// When a user is signed in with Google, data lives on the server (tied to the
// Google account). Otherwise it stays in this browser's localStorage as before.
import { SKINS, KNIVES } from './weaponDefs.js';
import { isLoggedIn, getUser, sync } from '../auth.js';

const KEY = 'amnesis-skins';

// Skins made on the admin page join the built-in ones before anything reads SKINS.
const PRICE = { common: 300, rare: 500, legendary: 800 };
try {
  const made = await (await fetch('/api/skins', { cache: 'no-store', signal: AbortSignal.timeout(15000) })).json();
  for (const { weapon, ...skin } of made) (SKINS[weapon] ||= [{ id: 'default', name: 'Default', color: null }]).push({ ...skin, price: PRICE[skin.tier] });
} catch { /* no skin server */ }

function empty() { return { credits: 1000, owned: [], equipped: {} }; }

export function load() {
  if (isLoggedIn()) {
    const u = getUser();
    const skins = u.skins || { credits: 1000, owned: [], equipped: {} };
    return { credits: skins.credits ?? u.credits ?? 1000, owned: skins.owned ?? [], equipped: skins.equipped ?? {}, id: u.id };
  }
  const data = empty();
  try { Object.assign(data, JSON.parse(localStorage.getItem(KEY))); } catch { /* fresh profile */ }
  return data;
}

export async function save(data) {
  if (isLoggedIn()) {
    const u = getUser();
    const skins = { ...u.skins, credits: data.credits, owned: data.owned, equipped: data.equipped };
    const before = u.skins;
    u.skins = skins;
    try { await sync('skins', { skins }); } catch (err) { u.skins = before; console.error(err); }
    return;
  }
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ }
}

export function skinFor(weapon) {
  const d = load();
  const id = d.equipped[weapon];
  return SKINS[weapon]?.find((s) => s.id === id) || SKINS[weapon]?.[0];
}
// The knife on key 3: the case knife that is equipped, or else the team's normal one.
export function knifeFor(team) {
  const d = load();
  const id = d.equipped.knife;
  if (KNIVES.includes(id) && d.owned.some((item) => item.startsWith(`${id}:`))) return id;
  return team === 't' ? 'knife_t' : 'knife_ct';
}
// Only one case knife can be equipped at a time.
export function equipItem(d, weapon, skin) {
  d.equipped[weapon] = skin;
  if (KNIVES.includes(weapon)) d.equipped.knife = weapon;
}
export function earn(amount) {
  if (isLoggedIn()) return; // the server pays signed-in players
  const d = load();
  d.credits += amount;
  save(d);
}

// This browser's ID, which the admin uses to send skins to it.
// Signed-in users use their short player id so gifts can target them.
export function playerId() {
  if (isLoggedIn()) return getUser().shortId;
  const d = load();
  if (!d.id) { d.id = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0'); save(d); }
  return d.id;
}
export async function claimGifts() {
  if (isLoggedIn()) { await sync('claim').catch(() => {}); return; }
  try {
    const gifts = await (await fetch(`/api/gifts?player=${playerId()}`, { cache: 'no-store' })).json();
    const d = load();
    d.claimed ||= [];
    for (const gift of gifts) {
      const [kind, amount] = gift.split(':');
      if (kind !== 'credits') { if (!d.owned.includes(gift)) d.owned.push(gift); }
      else if (!d.claimed.includes(gift)) { d.credits += Number(amount); d.claimed.push(gift); }
    }
    save(d);
  } catch { /* no gift server */ }
}
