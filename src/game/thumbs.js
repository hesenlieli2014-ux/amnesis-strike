// Side-view pictures of each gun wearing each skin, rendered once from the game's own models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { WEAPONS, SKINS } from './weaponDefs.js';

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' }));
const cache = new Map();
let renderer, queue = Promise.resolve();

async function render(w, url) {
  renderer ||= new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(400, 240, false);
  const [gltf, tex] = await Promise.all([loader.loadAsync(WEAPONS[w].model), url ? new THREE.TextureLoader().loadAsync(url) : null]);
  if (tex) { tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; }
  const gun = gltf.scene;
  gun.traverse((o) => { if (o.isMesh && tex) for (const m of [o.material].flat()) { m.map = tex; m.color.set(0xffffff); } });
  gun.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gun);
  const size = box.getSize(new THREE.Vector3()).toArray();
  const mid = box.getCenter(new THREE.Vector3());
  // Longest side runs across the picture; look along the thinnest side.
  const [long, tall, thin] = [0, 1, 2].sort((a, b) => size[b] - size[a]);
  const axis = (i) => new THREE.Vector3().setComponent(i, 1);
  const half = Math.max(size[long] / 2, (size[tall] / 2) * (400 / 240)) * 1.12;
  const cam = new THREE.OrthographicCamera(-half, half, half * 0.6, -half * 0.6, 0.001, half * 20);
  cam.up.copy(axis(tall));
  cam.position.copy(mid).addScaledVector(axis(thin), half * 5);
  cam.lookAt(mid);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.copy(cam.position).addScaledVector(axis(tall), half * 3);
  scene.add(gun, sun, new THREE.HemisphereLight(0xffffff, 0x445066, 2.2));
  renderer.render(scene, cam);
  const out = renderer.domElement.toDataURL();
  gun.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); [o.material].flat().forEach((m) => { m.map?.dispose(); m.dispose(); }); } });
  return out;
}

// One at a time, so a single WebGL context is shared safely.
export function thumb(key) {
  const [w, id] = key.split(':');
  const skin = SKINS[w]?.find((s) => s.id === id);
  if (skin?.preview) return Promise.resolve(skin.preview);
  if (!cache.has(key)) {
    const p = queue.then(() => render(w, SKINS[w]?.find((s) => s.id === id)?.color)).catch((e) => { console.warn('[thumbs]', key, e); cache.delete(key); return ''; });
    queue = p;
    cache.set(key, p);
  }
  return cache.get(key);
}
// Uncached picture of a skin that is still being designed.
export function preview(w, url) {
  const p = queue.then(() => render(w, url));
  queue = p.catch(() => {});
  return p;
}
export function fillThumbs(root) {
  return Promise.all([...root.querySelectorAll('img[data-thumb]')].map(async (img) => { img.src = await thumb(img.dataset.thumb); }));
}
