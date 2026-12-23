// Host-side checks on what the joining player claims. The joiner's game is never trusted.
import * as THREE from 'three';
import { WEAPONS } from './weaponDefs.js';

const MAX_SPEED = 12; // bunny hopping tops out at 9 m/s, plus 20% for network jitter
const MAX_BANK = 8; // metres that can be caught up after a lag spike
const NADE_SPEED = 28;

export const isVector = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
export const newWallet = () => ({ money: 800, primary: null, secondary: 'usps', nades: {}, dead: false });
export const owns = (w, gun) => WEAPONS[gun]?.class === 'knife' || w.primary === gun || w.secondary === gun;

export function resetTracking(bot, now) {
  Object.assign(bot, { budget: 1, movedAt: now, hover: 0, credit: 1, shotAt: now, spawn: bot.spawn ?? bot.mesh.position.clone() });
}

// Speed, walls and flying. False means the position is rejected.
export function checkMove(map, bot, p, now) {
  if (!isVector(p)) return false;
  const from = bot.mesh.position;
  const to = new THREE.Vector3().fromArray(p);
  const elapsed = Math.max(0, (now - bot.movedAt) / 1000);
  bot.movedAt = now;
  bot.budget = Math.min(MAX_BANK, bot.budget + elapsed * MAX_SPEED);
  // Falling off the map puts a player back on their spawn.
  if (from.y < -4 && to.distanceTo(bot.spawn) < 0.5) return true;
  const flat = Math.hypot(to.x - from.x, to.z - from.z);
  if (flat > bot.budget || to.y - from.y > 1.5) return false;
  const a = from.clone().setY(from.y + 0.9);
  const step = to.clone().setY(to.y + 0.9).sub(a);
  if (step.length() > 0.01 && map.castRay(a, step, step.length())) return false;
  const height = to.y - map.groundHeightAt(to.x, to.z, to.y);
  if (height > 1.6 && to.y > from.y + 0.01) return false;
  bot.hover = height > 0.35 && to.y >= from.y - 0.01 ? bot.hover + Math.min(elapsed, 0.1) : 0;
  if (bot.hover > 0.8) return false;
  bot.budget -= flat;
  return true;
}

// Weapon owned, fire rate, range and line of sight. `trail` holds the target's recent positions,
// because the joiner sees it slightly in the past. Returns the damage, or 0 if rejected.
export function checkShot(map, bot, wallet, gun, head, trail, crouched, now) {
  if (!Object.hasOwn(WEAPONS, gun) || !owns(wallet, gun)) return 0;
  const def = WEAPONS[gun];
  const cost = 60 / def.rpm;
  bot.credit = Math.min(cost + 0.25, bot.credit + (now - bot.shotAt) / 1000);
  bot.shotAt = now;
  if (bot.credit < cost * 0.9) return 0;
  bot.credit -= cost;
  const eye = bot.mesh.position.clone();
  eye.y += bot.crouch ? 1.08 : 1.65;
  const range = (def.range || 80) + 1.5;
  for (const at of trail) {
    const side = new THREE.Vector3(at.z - eye.z, 0, eye.x - at.x).normalize();
    for (const lean of [0, 0.35, -0.35]) {
      const from = eye.clone().addScaledVector(side, lean);
      // Never lean through a wall.
      if (lean && map.castRay(eye, from.clone().sub(eye), Math.abs(lean))) continue;
      for (const [y, x] of [[crouched ? 0.9 : 1.2, 0], [crouched ? 1.2 : 1.65, 0], [0.4, 0], [1, 0.3], [1, -0.3]]) {
        const to = at.clone().addScaledVector(side, x);
        to.y += y;
        const ray = to.sub(from);
        const d = ray.length();
        if (d <= range && !map.castRay(from, ray, d)) return def.damage * (head ? 4 : 1);
      }
    }
  }
  return 0;
}

export function checkThrow(bot, p, v) {
  if (!isVector(p) || !isVector(v) || Math.hypot(...v) > NADE_SPEED) return false;
  const eye = bot.mesh.position.clone();
  eye.y += bot.crouch ? 1.08 : 1.65;
  return eye.distanceTo(new THREE.Vector3().fromArray(p)) < 2.5;
}
