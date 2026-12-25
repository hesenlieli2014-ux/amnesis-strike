// Full-screen 3D weapon viewer: drag to spin, scroll or pinch to zoom.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS, SKINS, KNIVES, WEAPON_ORDER, NADES } from './weaponDefs.js';
import { load } from './shop.js';
import './knifeViewer.css';

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' }));

const GROUPS = { all: 'All', rifle: 'Rifles', sniper: 'Snipers', pistol: 'Pistols', knife: 'Knives', grenade: 'Grenades' };
const SNIPERS = ['awp', 'ssg08'];
const PISTOLS = ['deagle', 'usps'];
const groupOf = (w) => (SNIPERS.includes(w) ? 'sniper' : PISTOLS.includes(w) ? 'pistol' : WEAPONS[w].slot === 'nade' ? 'grenade' : w.startsWith('knife') ? 'knife' : 'rifle');

// Every weapon in every skin, in group order.
function list(group, ownedOnly) {
  const owned = load().owned;
  const items = [];
  const order = Object.keys(GROUPS);
  const ids = [...WEAPON_ORDER, 'knife_ct', 'knife_t', ...NADES].sort((a, b) => order.indexOf(groupOf(a)) - order.indexOf(groupOf(b)));
  for (const w of ids) {
    if (group !== 'all' && groupOf(w) !== group) continue;
    for (const s of SKINS[w] || [{ id: 'default', color: null }]) {
      const key = `${w}:${s.id}`;
      // Default guns, team knives and grenades come with the game. Case knives do not.
      const has = (s.id === 'default' && !KNIVES.includes(w)) || owned.includes(key);
      if (ownedOnly && !has) continue;
      const base = w === 'knife_ct' ? 'CT knife' : w === 'knife_t' ? 'T knife' : WEAPONS[w].name;
      const skin = s.id !== 'default' ? s.name : KNIVES.includes(w) ? 'Vanilla' : '';
      items.push({ key, w, url: s.color, preview: s.preview, previewModel: s.previewModel, name: skin ? `${base} | ${skin}` : base, has });
    }
  }
  return items;
}

function dispose(root) {
  root?.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
  });
}

export function openWeaponViewer(startKey) {
  const box = document.createElement('dialog');
  box.className = 'kv';
  box.setAttribute('aria-label', '3D weapon viewer');
  box.innerHTML = `<canvas tabindex="0" aria-label="Drag or use arrow keys to spin the weapon"></canvas>
    <header><h2></h2><p></p><button data-close>Close</button></header>
    <footer><div class="kv-groups"></div><div class="kv-list"></div><div class="kv-tools"><button data-spin aria-pressed="true">Auto spin</button><button data-reset>Reset view</button><button data-owned aria-pressed="false">Owned only</button></div></footer>`;
  document.body.append(box);
  box.showModal();
  const $ = (q) => box.querySelector(q);
  const canvas = $('canvas');

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch {
    $('h2').textContent = '3D is not available in this browser';
    $('[data-close]').onclick = () => box.remove();
    box.addEventListener('close', () => box.remove());
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 3, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const spinner = new THREE.Group();
  scene.add(spinner);

  let group = 'all', ownedOnly = false, current, token = 0, zoom = 1, spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let vx = 0, vy = 0, last = performance.now();
  const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(1, 0, 0);
  const turn = (x, y) => {
    const q = new THREE.Quaternion().setFromAxisAngle(up, x);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(right, y));
    spinner.quaternion.premultiply(q);
  };
  const reset = () => { spinner.quaternion.identity(); zoom = 1; vx = vy = 0; };

  async function show(item) {
    current = item;
    const mine = ++token;
    $('h2').textContent = item.name;
    $('p').textContent = 'Loading...';
    draw();
    try {
      // Community skins use their own exported, textured 3D mesh rather than a flat image plane.
      const modelPath = item.previewModel || WEAPONS[item.w].model;
      const [gltf, tex] = await Promise.all([loader.loadAsync(modelPath), item.url && !item.previewModel ? new THREE.TextureLoader().loadAsync(item.url) : null]);
      const model = gltf.scene;
      if (mine !== token) { dispose(model); tex?.dispose(); return; }
      if (tex) { tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; }
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        if (tex) for (const m of [o.material].flat()) { m.map?.dispose(); m.map = tex; m.color.set(0xffffff); }
      });
      // Longest side across the screen, thinnest side toward the camera, centred on its own middle.
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3()).toArray();
      const [long, tall] = [0, 1, 2].sort((a, b) => size[b] - size[a]);
      const x = new THREE.Vector3().setComponent(long, 1);
      const y = new THREE.Vector3().setComponent(tall, 1);
      const basis = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).invert();
      model.position.sub(bounds.getCenter(new THREE.Vector3()));
      const aligned = new THREE.Group().add(model);
      aligned.quaternion.setFromRotationMatrix(basis);
      const holder = new THREE.Group().add(aligned);
      // Squat models like grenades are limited by height, so they clear the buttons.
      holder.scale.setScalar(2 / Math.max(size[long], size[tall] * 1.8));
      spinner.children.forEach(dispose);
      spinner.clear();
      spinner.add(holder);
      reset();
      $('p').textContent = item.previewModel ? '3D skin model · drag to rotate' : item.has ? '' : 'Preview only, you do not own this one';
    } catch (e) {
      console.warn('[weapon viewer]', item.key, e);
      if (mine === token) $('p').textContent = 'Could not load this weapon. Pick it again to retry.';
    }
  }

  function draw() {
    const button = (textContent, pressed, onclick) => {
      const b = Object.assign(document.createElement('button'), { textContent, onclick });
      b.setAttribute('aria-pressed', pressed);
      return b;
    };
    $('.kv-groups').replaceChildren(...Object.entries(GROUPS).map(([id, label]) => button(label, id === group, () => {
      group = id;
      draw();
      $('.kv-list').scrollLeft = 0;
      const items = list(group, ownedOnly);
      if (items.length && !items.some((i) => i.key === current?.key)) show(items[0]);
    })));
    const items = list(group, ownedOnly);
    $('.kv-list').replaceChildren(...items.map((item) => button(item.name, item.key === current?.key, () => show(item))));
    if (!items.length) $('.kv-list').textContent = 'You do not own any weapons in this group yet.';
  }

  // One pointer spins, two pinch to zoom.
  const points = new Map();
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); points.set(e.pointerId, e); vx = vy = 0; };
  canvas.onpointermove = (e) => {
    const before = points.get(e.pointerId);
    if (!before) return;
    const other = [...points.values()].find((p) => p.pointerId !== e.pointerId);
    points.set(e.pointerId, e);
    if (other) {
      const was = Math.hypot(before.clientX - other.clientX, before.clientY - other.clientY);
      const now = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY);
      if (now) setZoom(zoom * was / now);
      return;
    }
    vx = (e.clientX - before.clientX) * 0.01;
    vy = (e.clientY - before.clientY) * 0.01;
    turn(vx, vy);
    before.stamp = performance.now();
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => { points.delete(e.pointerId); };
  const setZoom = (z) => { zoom = THREE.MathUtils.clamp(z, 0.45, 2); };
  canvas.onwheel = (e) => { e.preventDefault(); setZoom(zoom * Math.exp(e.deltaY * 0.001)); };
  canvas.onkeydown = (e) => {
    const step = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
    if (step) { e.preventDefault(); turn(...step); }
  };

  const setSpin = (on) => { spin = on; $('[data-spin]').setAttribute('aria-pressed', on); };
  setSpin(spin);
  $('[data-spin]').onclick = () => setSpin(!spin);
  $('[data-reset]').onclick = reset;
  $('[data-owned]').onclick = () => { ownedOnly = !ownedOnly; $('[data-owned]').setAttribute('aria-pressed', ownedOnly); draw(); };
  $('[data-close]').onclick = () => box.close();
  box.addEventListener('close', () => {
    token++;
    renderer.setAnimationLoop(null);
    spinner.children.forEach(dispose);
    env.dispose(); pmrem.dispose(); room.dispose();
    renderer.dispose(); renderer.forceContextLoss();
    box.remove();
  });

  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Far enough that a 2-unit model fits on narrow screens too.
    camera.position.z = zoom * Math.max(1, 1.5 / camera.aspect) * 4.6;
    camera.updateProjectionMatrix();
    if (!points.size) {
      if (Math.abs(vx) + Math.abs(vy) > 0.002) { turn(vx, vy); const fade = Math.exp(-dt * 4); vx *= fade; vy *= fade; }
      else if (spin) turn(dt * 0.7, 0);
    }
    renderer.render(scene, camera);
  });

  // Start on the skin that was clicked, else the first weapon.
  const items = list(group, ownedOnly);
  show(items.find((i) => i.key === startKey) || items[0]);
  $('.kv-list [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
