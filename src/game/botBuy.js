import { WEAPONS } from './weaponDefs.js';

// How each gun plays in a bot's hands: damage range, pause between shots, shots before reloading.
export const BOT_GUNS = {
  usps: { hurt: [7, 13], wait: 0.5, burst: 12 },
  deagle: { hurt: [15, 25], wait: 0.9, burst: 7 },
  ssg08: { hurt: [35, 50], wait: 1.6, burst: 10 },
  ak47: { hurt: [9, 19], wait: 0.6, burst: 8 },
  m4a4: { hurt: [8, 18], wait: 0.55, burst: 8 },
  m4a1s: { hurt: [9, 18], wait: 0.6, burst: 8 },
  awp: { hurt: [80, 110], wait: 2.2, burst: 5 },
};
const PISTOLS = ['usps', 'deagle'];
const pick = (list) => list[Math.random() * list.length | 0];

// Spends from the wallet and returns the gun the bot starts this round with.
export function buyGun(wallet, side, round) {
  const pay = (id) => { wallet.money -= WEAPONS[id].price; wallet.gun = id; return id; };
  // Pistol round: everyone gets a random pistol. The USP-S is the free one.
  if (round === 1) {
    const id = pick(PISTOLS);
    if (id === 'deagle') return pay(id);
    wallet.gun = id;
    return id;
  }
  if (wallet.gun && !PISTOLS.includes(wallet.gun)) return wallet.gun; // survived with a big gun
  const can = (id) => wallet.money >= WEAPONS[id].price;
  const rifles = (side === 't' ? ['ak47'] : ['m4a4', 'm4a1s']).filter(can);
  if (can('awp') && Math.random() < 0.2) return pay('awp');
  if (rifles.length) return pay(pick(rifles));
  if (can('ssg08')) return pay('ssg08');
  if (wallet.gun) return wallet.gun;
  if (can('deagle') && Math.random() < 0.5) return pay('deagle');
  wallet.gun = 'usps';
  return 'usps';
}
