// Saved skin inventory and credits, shared by the menu store and the game.
import { SKINS, KNIVES } from './weaponDefs.js';

const KEY = 'amnesis-skins';

// Skins made on the admin page join the built-in ones before anything reads SKINS.
const PRICE = { common: 300, rare: 500, legendary: 800 };
try {
  const made = await (await fetch('/api/skins', { cache: 'no-store', signal: AbortSignal.timeout(15000) })).json();
  for (const { weapon, ...skin } of made) (SKINS[weapon] ||= [{ id: 'default', name: 'Default', color: null }]).push({ ...skin, price: PRICE[skin.tier] });
} catch { /* no skin server */ }
export function load() {
  const data = { credits: 1000, owned: [], equipped: {} };
  try { Object.assign(data, JSON.parse(localStorage.getItem(KEY))); } catch { /* fresh profile */ }
  return data;
}
export function save(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ } }
export function skinFor(weapon) {
  const id = load().equipped[weapon];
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
export function earn(amount) { const d = load(); d.credits += amount; save(d); }

// This browser's ID, which the admin uses to send skins to it.
export function playerId() {
  const d = load();
  if (!d.id) { d.id = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0'); save(d); }
  return d.id;
}
export async function claimGifts() {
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
