// Tiny kit for building maps out of coloured shapes. Everything merges into a few meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Which pattern a colour gets: stone, wood, cobbles, roof tiles, earth, ribbed metal.
const SURF = {};
['8d8a80 aaa699 b9b5a8 77736b 6e5f4d', '8f3b2e 9a6f3c 8a6336 7a5430 7d5934 6b4a2c 5a3d28 6b5138 3b2d45 4a3526', '9a958a', '8c3f31 4f5d73 6e3b2c 3d4454 4a2a20',
  '6f8f4a a58a63 8a7f5c 6b655c 3d4a3a 6b5a4a 3b3d40 24262e', '8a3b2a 2f6150 7d5a2c 3d4f7a 6d6a35 31655a 8a4b25 6c3f6e 35557d 7a2f2f 3d6b3a c4c0b4 8f969c']
  .forEach((list, i) => list.split(' ').forEach((c) => { SURF[`#${c}`] = i + 1; }));

// World-space patterns, so nothing needs texture files or UVs.
function patterned(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float surf; varying float vSurf; varying vec3 vP; varying vec3 vN;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSurf = surf; vP = (modelMatrix * vec4(transformed, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vSurf; varying vec3 vP; varying vec3 vN;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
      float seam(float v){ return step(0.08, fract(v)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        bool top = abs(vN.y) > 0.6;
        vec2 q = top ? vP.xz : vec2(dot(vP.xz, normalize(vec2(-vN.z, vN.x) + 1e-5)), vP.y);
        int k = int(vSurf + 0.5);
        float near = 1.0 - smoothstep(0.03, 0.2, length(fwidth(q)));
        float base = 0.82 + 0.24 * nz(q * 0.9) + 0.12 * nz(q * 7.0);
        float d = 1.0;
        if (k == 1) { vec2 b = vec2(q.x / 0.8 + 0.5 * floor(q.y / 0.4), q.y / 0.4); d = (0.8 + 0.35 * hs(floor(b))) * mix(0.6, 1.0, seam(b.x) * seam(b.y)); }
        if (k == 2) { float x = q.x / 0.28; d = (0.82 + 0.28 * hs(vec2(floor(x), 1.0))) * mix(0.6, 1.0, seam(x)) * (0.9 + 0.2 * nz(vec2(q.x * 30.0, q.y * 2.0))); }
        if (k == 3) { vec2 b = q / 0.45; b.x += 0.5 * floor(b.y); d = (0.75 + 0.45 * hs(floor(b))) * mix(0.55, 1.0, smoothstep(0.7, 0.45, length(fract(b) - 0.5))); }
        if (k == 4) { vec2 b = vec2((vP.x + vP.z) / 0.35, vP.y / 0.22); b.x += 0.5 * floor(b.y); d = (0.8 + 0.35 * hs(floor(b))) * mix(0.55, 1.0, seam(b.y) * seam(b.x)); }
        if (k == 5) { d = 0.75 + 0.3 * nz(q * 0.25) + 0.3 * hs(floor(q * 14.0)) * near; }
        if (k == 6) { d = 0.9 + 0.18 * sin(q.x * 22.0) * near; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.06, 0.02), smoothstep(0.55, 0.85, nz(q * 1.7) * 0.7 + nz(q * 6.0) * 0.3)); }
        diffuseColor.rgb *= base * mix(1.0, d, k == 5 ? 1.0 : near);
        if (!top) diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 1.3, vP.y));
      }`);
  };
  return material;
}

export function createBuilder(seed = 1) {
  const parts = { solid: [], deco: [], glow: [] }; // deco and glow never block movement or bullets
  const colour = new THREE.Color();
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function add(geometry, color, x, y, z, { ry = 0, rx = 0, rz = 0, kind = 'solid' } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    colour.set(color);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) colour.toArray(colors, i * 3);
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count).fill(SURF[color] ?? 0), 1));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts[kind].push(g);
  }

  // y is the bottom of the shape, so things sit on the ground at y = 0.
  const box = (x, z, w, h, d, color, o = {}) => add(new THREE.BoxGeometry(w, h, d), color, x, (o.y ?? 0) + h / 2, z, o);
  const cyl = (x, z, r, h, color, o = {}) => add(new THREE.CylinderGeometry(o.top ?? r, r, h, o.sides ?? 10), color, x, (o.y ?? 0) + h / 2, z, o);
  const cone = (x, z, r, h, color, o = {}) => add(new THREE.ConeGeometry(r, h, o.sides ?? 10), color, x, (o.y ?? 0) + h / 2, z, o);
  const ball = (x, y, z, r, color, kind = 'deco') => add(new THREE.IcosahedronGeometry(r, 0), color, x, y, z, { kind });
  // A flat patch of paint on the ground: roads, paths, markings.
  const paint = (x, z, w, d, color, layer = 1, ry = 0) => box(x, z, w, 0.004, d, color, { y: layer * 0.004, ry, kind: 'deco' });

  function ground(color) { box(0, 0, 120, 1, 120, color, { y: -1 }); }
  function bounds(color, h = 6) {
    for (const s of [-1, 1]) {
      box(s * 34.5, 0, 1, h, 70, color);
      box(0, s * 34.5, 70, h, 1, color);
    }
  }
  function tree(x, z, leaf = '#3f6b35') {
    cyl(x, z, 0.35, 2.2, '#5a3d28', { sides: 7 });
    cone(x, z, 1.7, 2.4, leaf, { y: 1.9, sides: 8, kind: 'deco' });
    cone(x, z, 1.2, 2.1, leaf, { y: 3.2, sides: 8, kind: 'deco' });
  }
  // Treeline and hills beyond the walls.
  function backdrop(leaves, hill) {
    for (let i = 0; i < 150; i += 1) {
      const a = rnd() * 68 - 34; const out = 37 + rnd() * 10; const side = i % 4;
      const x = side < 2 ? a * 1.3 : (side === 2 ? out : -out);
      const z = side < 2 ? (side ? out : -out) : a * 1.3;
      cone(x, z, 1.8 + rnd() * 2, 7 + rnd() * 6, leaves[i % leaves.length], { sides: 7, kind: 'deco' });
    }
    for (let i = 0; i < 16; i += 1) { const t = i * Math.PI / 8; cone(Math.sin(t) * 68, Math.cos(t) * 68, 17 + rnd() * 8, 13 + rnd() * 12, hill, { sides: 7, kind: 'deco' }); }
  }
  function tufts(n, color) {
    for (let i = 0; i < n; i += 1) {
      const x = rnd() * 66 - 33; const z = rnd() * 66 - 33;
      if (Math.abs(x) < 6) continue;
      for (let j = 0; j < 3; j += 1) cone(x + rnd() * 0.3, z + rnd() * 0.3, 0.06, 0.2 + rnd() * 0.25, color, { sides: 3, kind: 'deco' });
    }
  }
  function lamp(x, z) {
    cyl(x, z, 0.09, 3.4, '#22242a', { sides: 6 });
    box(x, z, 0.55, 0.12, 0.55, '#22242a', { y: 3.75, kind: 'deco' });
    box(x, z, 0.34, 0.4, 0.34, '#ffdc8a', { y: 3.35, kind: 'glow' });
  }
  function crate(x, z, size = 1.2, ry = 0, y = 0) {
    box(x, z, size, size, size, '#9a6f3c', { ry, y });
    box(x, z, size + 0.04, 0.1, size + 0.04, '#6d4a24', { ry, y: y + size - 0.1, kind: 'deco' });
  }
  function barrel(x, z, color = '#7a3b2e') { cyl(x, z, 0.45, 1.15, color); }

  function build() {
    const root = new THREE.Group();
    const solid = new THREE.Group();
    const lit = patterned(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }));
    const unlit = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const [kind, list] of Object.entries(parts)) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(list), kind === 'glow' ? unlit : lit);
      mesh.castShadow = mesh.receiveShadow = kind !== 'glow';
      (kind === 'solid' ? solid : root).add(mesh);
    }
    root.add(solid);
    return { root, solid };
  }

  return { add, box, cyl, cone, ball, paint, ground, bounds, tree, crate, barrel, build, rnd, THREE, backdrop, tufts, lamp };
}
