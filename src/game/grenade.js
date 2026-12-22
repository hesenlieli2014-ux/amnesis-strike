import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const THROW_SPEED = { high: 18, mid: 13, low: 8 };
const GRAVITY = 15; const FUSE = 1.6; const SIZE = 0.06;
export const BLAST_RADIUS = 9; const MAX_DAMAGE = 98;

// Damage at a distance from the blast: full at the centre, zero at the edge.
export const blastDamage = (d) => (d >= BLAST_RADIUS ? 0 : Math.round(MAX_DAMAGE * (1 - (d / BLAST_RADIUS) ** 1.5)));

export function createGrenades({ scene, map, models, onBounce, onExplode, onPop, onBurn, onSound }) {
  const live = []; const fx = [];
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const light = new THREE.PointLight(0xffa040, 0, 18);
  scene.add(light);

  const zones = []; // smoke clouds, fires, decoys
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.6, 'rgba(255,255,255,0.8)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const soft = new THREE.CanvasTexture(canvas);

  function zone(type, pos, n) {
    const z = { type, pos: pos.clone(), age: 0, life: type === 'smoke' ? 18 : type === 'decoy' ? 10 : 7, tick: 0, sprites: [], remote: n.remote, by: n.by };
    const fire = type === 'fire';
    for (let i = 0; i < (type === 'decoy' ? 0 : fire ? 45 : 70); i += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, depthWrite: false, transparent: true,
        color: fire ? (i % 2 ? 0xff6a00 : 0xffb020) : 0x9a9ea3, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending }));
      const a = Math.random() * Math.PI * 2; const r = Math.sqrt(Math.random()) * (fire ? 2.8 : 2.7);
      const home = new THREE.Vector3(Math.cos(a) * r, fire ? 0.25 : 0.4 + Math.random() * 2.2, Math.sin(a) * r).add(pos);
      sprite.userData = { home, size: fire ? 0.5 + Math.random() * 0.6 : 2 + Math.random(), phase: Math.random() * 6 };
      scene.add(sprite);
      z.sprites.push(sprite);
    }
    zones.push(z);
    if (type === 'smoke') for (let i = zones.length - 1; i >= 0; i -= 1) if (zones[i].type === 'fire' && zones[i].pos.distanceTo(pos) < 4) drop(i);
  }

  function drop(i) {
    for (const s of zones[i].sprites) { scene.remove(s); s.material.dispose(); }
    zones.splice(i, 1);
  }

  const smoked = (p) => zones.some((z) => z.type === 'smoke' && z.pos.distanceTo(p) < 3.5);
  // Is the line from a to b cut by a smoke cloud?
  function blocked(a, b) {
    const line = new THREE.Line3(a, b); const near = new THREE.Vector3(); const centre = new THREE.Vector3();
    return zones.some((z) => {
      if (z.type !== 'smoke' || z.age < 0.6) return false;
      centre.copy(z.pos).y += 1.3;
      return line.closestPointToPoint(centre, true, near).distanceTo(centre) < 2.8;
    });
  }

  function updateZones(dt) {
    for (let i = zones.length - 1; i >= 0; i -= 1) {
      const z = zones[i];
      z.age += dt; z.tick -= dt;
      if (z.age >= z.life) { if (z.type === 'decoy') onPop('decoy', z.pos); drop(i); continue; }
      const grow = Math.min(1, z.age / 0.9); const fade = Math.min(1, (z.life - z.age) / 2);
      for (const s of z.sprites) {
        const { home, size, phase } = s.userData; const wave = Math.sin(z.age * (z.type === 'fire' ? 11 : 0.8) + phase);
        s.position.lerpVectors(z.pos, home, grow);
        s.position.y += wave * 0.12;
        s.scale.setScalar(size * grow * (z.type === 'fire' ? 1 + wave * 0.35 : 1));
        s.material.opacity = (z.type === 'fire' ? 0.7 : 0.95) * fade;
      }
      if (z.tick > 0) continue;
      if (z.type === 'fire') { z.tick = 0.5; onBurn(z.pos, z.remote, z.by); if (Math.round(z.age * 2) % 4 === 0) onSound('molotov_burn', z.pos); }
      if (z.type === 'decoy') { z.tick = 0.15 + Math.random() * 1.1; onSound('decoy', z.pos); }
    }
  }

  function detonate(n) {
    const pos = n.mesh.position;
    if (n.type === 'hegrenade') { explode(pos, n.remote, n.by); return; }
    onPop(n.type, pos);
    if (n.type === 'smokegrenade') zone('smoke', pos, n);
    if (n.type === 'decoy') zone('decoy', pos, n);
    // Fire only takes on the ground, and not inside smoke.
    if ((n.type === 'molotov' || n.type === 'incgrenade') && n.landed && !smoked(pos)) zone('fire', pos, n);
  }

  function throwNade(origin, velocity, remote = false, by = null, type = 'hegrenade') {
    // The Molotov GLB is skinned; use SkeletonUtils so its internal bones are
    // cloned with the projectile instead of still pointing at the cached model.
    const mesh = cloneSkinned(models[type] ?? models.hegrenade);
    mesh.position.copy(origin);
    scene.add(mesh);
    live.push({ mesh, v: velocity.clone(), fuse: type === 'hegrenade' || type === 'flashbang' ? FUSE : type === 'molotov' || type === 'incgrenade' ? 2.2 : 4, resting: false, remote, by, type });
  }

  function puff(pos, color, size, grow, life, opacity, v, glow) {
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
    mesh.position.copy(pos);
    mesh.scale.setScalar(size);
    scene.add(mesh);
    fx.push({ mesh, size, grow, life, max: life, opacity, v });
  }

  const rnd = (s) => new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(s);

  function explode(pos, remote, by) {
    const c = pos.clone(); c.y += 0.25;
    puff(c, 0xfff2b0, 0.4, 14, 0.14, 1, new THREE.Vector3(), true);
    for (let i = 0; i < 10; i += 1) puff(c.clone().add(rnd(1)), 0xff7a1a, 0.35, 3.5, 0.3, 0.8, rnd(5), true);
    for (let i = 0; i < 14; i += 1) puff(c.clone().add(rnd(1.4)), 0x4a443c, 0.3, 1, 1 + Math.random(), 0.35, rnd(2.5), false);
    for (let i = 0; i < 18; i += 1) puff(c, 0xffcf6a, 0.04, 0, 0.5, 1, rnd(20), true);
    light.position.copy(c);
    light.intensity = 90;
    onExplode(c, remote, by);
  }

  function step(n, dt) {
    if (n.resting) return;
    n.v.y -= GRAVITY * dt;
    const move = n.v.clone().multiplyScalar(dt);
    const length = move.length();
    const hit = length > 1e-5 && map.castRay(n.mesh.position, move, length + SIZE);
    if (!hit) { n.mesh.position.add(move); return; }
    const normal = hit.normal.dot(n.v) > 0 ? hit.normal.clone().negate() : hit.normal;
    n.mesh.position.copy(hit.point).addScaledVector(normal, SIZE);
    const impact = -n.v.dot(normal);
    n.v.addScaledVector(normal, impact * 1.45).multiplyScalar(0.68);
    if (impact > 1.5) onBounce(n.mesh.position);
    if (normal.y > 0.7 && (n.type === 'molotov' || n.type === 'incgrenade')) { n.landed = true; n.resting = true; n.fuse = 0; return; }
    if (normal.y > 0.7 && n.v.length() < 1) { n.resting = true; if (n.type === 'smokegrenade' || n.type === 'decoy') n.fuse = Math.min(n.fuse, 0.4); }
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i -= 1) {
      const n = live[i];
      for (let k = 0; k < 4; k += 1) step(n, dt / 4);
      if (!n.resting) { n.mesh.rotation.x += dt * 9; n.mesh.rotation.z += dt * 5; }
      n.fuse -= dt;
      if (n.fuse <= 0) { scene.remove(n.mesh); live.splice(i, 1); detonate(n); }
    }
    updateZones(dt);
    light.intensity = Math.max(0, light.intensity - dt * 450);
    for (let i = fx.length - 1; i >= 0; i -= 1) {
      const p = fx[i];
      p.life -= dt;
      if (p.life <= 0) { scene.remove(p.mesh); p.mesh.material.dispose(); fx.splice(i, 1); continue; }
      p.mesh.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(Math.exp(-3 * dt));
      p.mesh.scale.setScalar(p.size + p.grow * (p.max - p.life));
      p.mesh.material.opacity = p.opacity * (p.life / p.max);
    }
  }

  function clear() {
    for (const n of live.splice(0)) scene.remove(n.mesh);
    while (zones.length) drop(0);
  }

  return { throwNade, update, clear, blocked };
}
