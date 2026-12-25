import * as THREE from 'three';
import { SITE_RADIUS } from './match.js';
import { createC4 } from './c4.js';

function label(text, width, height) {
  const c = document.createElement('canvas');
  c.width = width * 128; c.height = height * 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b3261e'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.font = `bold ${c.height * 0.75}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
}

// Site markings and the bomb. Added after collision is built, so none of it blocks movement.
export function createSites(scene, match, layout, map) {
  const add = (mesh, x, y, z, turn = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = turn; scene.add(mesh); return mesh; };
  const red = new THREE.MeshBasicMaterial({ color: 0xb3261e, side: THREE.DoubleSide });
  // Drape the site ring over the floor so steps and uneven ground never hide it.
  function groundRing(pos) {
    const geometry = new THREE.RingGeometry(SITE_RADIUS - 0.25, SITE_RADIUS, 64, 1);
    geometry.rotateX(-Math.PI / 2);
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i += 1) {
      const x = pos.x + vertices.getX(i);
      const z = pos.z + vertices.getZ(i);
      const height = map?.groundHeightAt ? map.groundHeightAt(x, z, pos.y + 0.5) : pos.y;
      vertices.setY(i, (height > -5 ? height : pos.y) + 0.045);
    }
    vertices.needsUpdate = true;
    geometry.computeBoundingSphere();
    return add(new THREE.Mesh(geometry, red), pos.x, 0, pos.z);
  }
  for (const { name, pos } of match.sites) {
    groundRing(pos);
    const floorY = map?.groundHeightAt ? map.groundHeightAt(pos.x, pos.z, pos.y + 0.5) : pos.y;
    const floor = add(label(name, 2, 2), pos.x, (floorY > -5 ? floorY : pos.y) + 0.06, pos.z);
    floor.rotation.x = -Math.PI / 2;
    for (const turn of [0, Math.PI]) add(label(name, 1.6, 1.6), pos.x, pos.y + 4.5, pos.z, turn);
  }
  if (!layout) {
    add(label('← B      A →', 6, 1), 0, 3.6, 20);
    add(label('← A      B →', 6, 1), 0, 3.6, -20, Math.PI);
  }
  const bomb = add(createC4(), 0, 0, 0);
  return {
    update() {
      bomb.visible = !!match.bomb;
      if (!match.bomb) return;
      bomb.position.copy(match.bomb.pos).y += 0.05;
      bomb.rotation.y = match.bomb.yaw ?? 0;
      bomb.userData.lamp.visible = performance.now() % 600 < 300;
    },
  };
}

export function createRadar(hud, map, match, player, camera) {
  const SIZE = 180;
  const at = (v) => (v / (map.layout?.span ?? 66) + 0.5) * SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas.style.cssText = 'position:absolute;left:24px;top:96px;border:2px solid #fff6;border-radius:8px;background:#11130fcc';
  const action = document.createElement('div');
  action.style.cssText = 'position:absolute;left:0;right:0;top:62%;text-align:center;font:bold 22px sans-serif;color:#fff;text-shadow:0 2px 4px #000';
  hud.append(canvas, action);
  const g = canvas.getContext('2d');
  const floor = document.createElement('canvas');
  floor.width = floor.height = SIZE;
  const f = floor.getContext('2d');
  f.fillStyle = '#6d7364';
  for (const { pos } of match.cells) f.fillRect(at(pos.x) - 2, at(pos.z) - 2, 4, 4);
  const spotted = new Map();
  const forward = new THREE.Vector3();
  let scan = 0; let now = 0;
  const dot = (p, color, r = 4) => { g.fillStyle = color; g.beginPath(); g.arc(at(p.x), at(p.z), r, 0, 7); g.fill(); };
  const clear = (from, to) => !map.castRay(from, to.clone().sub(from), from.distanceTo(to));
  const chest = (b) => b.mesh.position.clone().setY(b.mesh.position.y + 1.4);

  // An enemy is spotted when you or a living teammate has a line of sight to it.
  function look() {
    camera.getWorldDirection(forward);
    const mates = match.bots.filter((b) => b.team === match.team && b.hp > 0);
    for (const enemy of match.bots) {
      if (enemy.team === match.team || enemy.hp <= 0) continue;
      const target = chest(enemy);
      const mine = match.health > 0 && target.clone().sub(camera.position).normalize().dot(forward) > 0.6 && clear(camera.position, target);
      const theirs = () => mates.some((m) => {
        const eye = chest(m);
        const d = target.clone().sub(eye);
        const facing = (d.x * Math.sin(m.mesh.rotation.y) + d.z * Math.cos(m.mesh.rotation.y)) / Math.hypot(d.x, d.z);
        return d.length() < 45 && facing > 0.4 && clear(eye, target);
      });
      if (mine || theirs()) spotted.set(enemy, { until: now + 1.5, pos: enemy.mesh.position.clone() });
    }
  }

  return {
    update(dt) {
      now += dt; scan -= dt;
      action.textContent = match.action;
      if (scan <= 0) { scan = 0.25; look(); }
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(floor, 0, 0);
      g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd34d';
      for (const { name, pos } of match.sites) g.fillText(name, at(pos.x), at(pos.z));
      for (const b of match.bots) {
        if (b.hp <= 0) continue;
        if (b.team === match.team) dot(b.mesh.position, '#4db2ff');
        else if (spotted.get(b)?.until > now) dot(spotted.get(b).pos, '#ff453a');
      }
      if (match.bomb) dot(match.bomb.pos, now % 0.6 < 0.3 ? '#ff453a' : '#fff', 5);
      g.save();
      g.translate(at(player.position.x), at(player.position.z));
      camera.getWorldDirection(forward);
      g.rotate(Math.atan2(forward.x, -forward.z));
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(-5, 5); g.fill();
      g.restore();
    },
  };
}
