import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilder } from './maps/builder.js';
import { village } from './maps/village.js';
import { trainwreck } from './maps/trainwreck.js';
import { funfair } from './maps/funfair.js';
import { findMap } from './maps/index.js';

const STEP = 0.45; // tallest ledge you can walk up
const ray = new THREE.Ray();
const DOWN = new THREE.Vector3(0, -1, 0);

// Triangles bucketed into a top-down grid: light enough for a 268k-triangle map.
const CELL = 1.5;
const cellKey = (i, j) => (i + 512) * 1024 + (j + 512);

export function createCollision(object) {
  object.updateMatrixWorld(true);
  const data = [];
  const v = new THREE.Vector3();
  object.traverse((o) => {
    if (!o.isMesh) return;
    const { position } = o.geometry.attributes;
    const index = o.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 1) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
      data.push(v.x, v.y, v.z);
    }
  });
  const verts = new Float32Array(data);
  const grid = new Map();
  for (let t = 0; t < verts.length; t += 9) {
    const xs = [verts[t], verts[t + 3], verts[t + 6]];
    const zs = [verts[t + 2], verts[t + 5], verts[t + 8]];
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i += 1) {
      for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j += 1) {
        const k = cellKey(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(t);
      }
    }
  }
  const tri = new THREE.Triangle();
  const load = (t) => { tri.a.fromArray(verts, t); tri.b.fromArray(verts, t + 3); tri.c.fromArray(verts, t + 6); return tri; };
  const hitPoint = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const closest = new THREE.Vector3();

  function castRay(origin, direction, far = 200) {
    ray.origin.copy(origin);
    ray.direction.copy(direction).normalize();
    let best = far;
    let found = false;
    const normal = new THREE.Vector3();
    let last = null;
    const flat = Math.hypot(ray.direction.x, ray.direction.z);
    const stride = flat > 1e-6 ? (CELL * 0.25) / flat : far;
    // March cell by cell, checking neighbours so corner crossings are not missed.
    for (let d = 0; d - stride <= best; d += stride) {
      const i = Math.floor((origin.x + ray.direction.x * d) / CELL);
      const j = Math.floor((origin.z + ray.direction.z * d) / CELL);
      const here = cellKey(i, j);
      if (here === last) continue;
      last = here;
      const reach = flat > 1e-6 ? 1 : 0;
      for (let a = -reach; a <= reach; a += 1) {
        for (let b = -reach; b <= reach; b += 1) {
          for (const t of grid.get(cellKey(i + a, j + b)) || []) {
            load(t);
            if (!ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPoint)) continue;
            const distance = hitPoint.distanceTo(origin);
            if (distance <= best) { best = distance; found = true; tri.getNormal(normal); }
          }
        }
      }
      if (flat <= 1e-6) break;
    }
    return found ? { distance: best, point: origin.clone().addScaledVector(ray.direction, best), normal } : null;
  }

  // Push a standing capsule (checked as stacked spheres) sideways out of geometry.
  function pushOut(p, radius, height) {
    const low = p.y + STEP + radius;
    const high = Math.max(p.y + height - radius, low);
    const spheres = Math.ceil((high - low) / radius) + 1;
    for (let i = Math.floor((p.x - radius) / CELL); i <= Math.floor((p.x + radius) / CELL); i += 1) {
      for (let j = Math.floor((p.z - radius) / CELL); j <= Math.floor((p.z + radius) / CELL); j += 1) {
        for (const t of grid.get(cellKey(i, j)) || []) {
          load(t);
          if (Math.max(tri.a.y, tri.b.y, tri.c.y) < low - radius || Math.min(tri.a.y, tri.b.y, tri.c.y) > high + radius) continue;
          for (let s = 0; s < spheres; s += 1) {
            centre.set(p.x, spheres > 1 ? low + ((high - low) * s) / (spheres - 1) : low, p.z);
            tri.closestPointToPoint(centre, closest);
            const distance = centre.distanceTo(closest);
            const flat = Math.hypot(centre.x - closest.x, centre.z - closest.z);
            if (distance >= radius || flat < 1e-5) continue;
            const push = (radius - distance) / flat;
            p.x += (centre.x - closest.x) * push;
            p.z += (centre.z - closest.z) * push;
          }
        }
      }
    }
  }

  // Highest floor under the feet, ignoring anything more than a step above them.
  function groundHeightAt(x, z, y = 0, radius = 0.2) {
    let best = -20;
    for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      const hit = castRay(new THREE.Vector3(x + dx, y + STEP, z + dz), DOWN);
      if (hit) best = Math.max(best, hit.point.y);
    }
    return best;
  }

  // Slide a capsule along walls. Short sub-steps stop it tunnelling through thin ones.
  function resolvePosition(position, delta, radius, height) {
    const result = position.clone();
    const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / (radius * 0.4)));
    for (let i = 0; i < steps; i += 1) {
      result.x += delta.x / steps;
      result.z += delta.z / steps;
      pushOut(result, radius, height);
    }
    return result;
  }

  return { castRay, groundHeightAt, resolvePosition };
}

const BUILDERS = { village, trainwreck, funfair };

// Gradient sky with soft clouds that stays centred on the camera.
function skyDome(horizon) {
  const top = new THREE.Color(horizon).multiply(new THREE.Color(0.25, 0.4, 0.75));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { low: { value: new THREE.Color(horizon) }, high: { value: top } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 low; uniform vec3 high; varying vec3 d;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 n = normalize(d); float h = max(n.y, 0.0);
        vec2 p = n.xz / (h + 0.15) * 2.0;
        float c = smoothstep(0.5, 0.85, nz(p) * 0.65 + nz(p * 3.1) * 0.35) * smoothstep(0.02, 0.2, h);
        gl_FragColor = vec4(mix(mix(low, high, pow(h, 0.6)), low * 1.25, c * 0.7), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (r, s, camera) => { dome.position.copy(camera.position); dome.updateMatrixWorld(); };
  return dome;
}

export async function createMap(scene, id, sky) {
  let root; let solid;
  const { model, layout } = findMap(id);
  if (BUILDERS[id]) {
    const kit = createBuilder();
    BUILDERS[id](kit);
    ({ root, solid } = kit.build());
    if (sky) scene.add(skyDome(sky));
  } else if (model) {
    const inner = (await new GLTFLoader().loadAsync(model.url)).scene;
    root = solid = new THREE.Group();
    root.add(inner);
    root.scale.setScalar(model.scale);
    const bounds = new THREE.Box3().setFromObject(root);
    const centre = bounds.getCenter(new THREE.Vector3());
    root.position.set(-centre.x, -bounds.min.y, -centre.z);
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; [o.material].flat().forEach((m) => { m.side = THREE.DoubleSide; }); } });
  } else {
    root = solid = (await new GLTFLoader().loadAsync('/assets/maps/map_main.glb')).scene; // added once, with its transforms intact
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  root.name = 'MapMain';
  scene.add(root);
  return { root, layout, ...createCollision(solid), zoneAt: () => 'MAP' };
}
