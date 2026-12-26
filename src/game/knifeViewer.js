// Full-screen 3D knife viewer: drag to spin, scroll or pinch to zoom.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS, SKINS, KNIVES } from './weaponDefs.js';
import { load } from './shop.js';
import './knifeViewer.css';

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' }));

function list(all) {
  const owned = load().owned;
  const items = [];
  for (const w of [...KNIVES, 'knife_ct', 'knife_t']) {
    const free = !KNIVES.includes(w);
    for (const s of SKINS[w] || [{ id: 'default', color: null }]) {
      const key = `${w}:${s.id}`;
      const has = free || owned.includes(key);
      if (!all && !has) continue;
      const name = free ? `${w === 'knife_ct' ? 'CT' : 'T'} knife` : `${WEAPONS[w].name} | ${s.id === 'default' ? 'Vanilla' : s.name}`;
      items.push({ key, w, url: s.color, name, has });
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

export function openKnifeViewer(startKey) {
  const box = document.createElement('dialog');
  box.className = 'kv';
  box.setAttribute('aria-label', '3D knife viewer');
  box.innerHTML = `<canvas tabindex="0" aria-label="Drag or use arrow keys to spin the knife"></canvas>
    <header><h2></h2><p></p><button data-close>Close</button></header>
    <footer><div class="kv-list"></div><div class="kv-tools"><button data-spin aria-pressed="true">Auto spin</button><button data-reset>Reset view</button><button data-all aria-pressed="false">Show all knives</button></div></footer>`;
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

  let all = false, current, token = 0, zoom = 1, spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      const [gltf, tex] = await Promise.all([loader.loadAsync(WEAPONS[item.w].skinModel || WEAPONS[item.w].model), item.url ? new THREE.TextureLoader().loadAsync(item.url) : null]);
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
      holder.scale.setScalar(2 / size[long]);
      spinner.children.forEach(dispose);
      spinner.clear();
      spinner.add(holder);
      reset();
      $('p').textContent = item.has ? '' : 'Preview only, you do not own this one';
    } catch (e) {
      console.warn('[knife viewer]', item.key, e);
      if (mine === token) $('p').textContent = 'Could not load this knife. Pick it again to retry.';
    }
  }

  function draw() {
    const items = list(all);
    $('.kv-list').replaceChildren(...items.map((item) => {
      const b = Object.assign(document.createElement('button'), { textContent: item.name, onclick: () => show(item) });
      b.setAttribute('aria-pressed', item.key === current?.key);
      return b;
    }));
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
  $('[data-all]').onclick = () => { all = !all; $('[data-all]').setAttribute('aria-pressed', all); draw(); };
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
    // Far enough that a 2-unit knife fits on narrow screens too.
    camera.position.z = zoom * Math.max(1, 1.5 / camera.aspect) * 4.6;
    camera.updateProjectionMatrix();
    if (!points.size) {
      if (Math.abs(vx) + Math.abs(vy) > 0.002) { turn(vx, vy); const fade = Math.exp(-dt * 4); vx *= fade; vy *= fade; }
      else if (spin) turn(dt * 0.7, 0);
    }
    renderer.render(scene, camera);
  });

  // Start on the knife that was clicked, else the equipped one, else the first.
  const d = load();
  const wanted = startKey || `${d.equipped.knife}:${d.equipped[d.equipped.knife]}`;
  let items = list(all);
  if (startKey && !items.some((i) => i.key === startKey)) { all = true; $('[data-all]').setAttribute('aria-pressed', true); items = list(all); }
  show(items.find((i) => i.key === wanted) || items[0]);
}
