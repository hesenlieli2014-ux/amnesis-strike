// A small village: cottage lanes on both flanks, a square with a well in the middle.
// T spawns at z = +29, CT at z = -29, bombsite A at (19, -21), B at (-19, -21).
export function village(k) {
  const { box, cyl, cone, add, paint, tree, crate, barrel, rnd } = k;
  k.ground('#6f8f4a');
  k.bounds('#8d8a80', 5);

  // Dirt roads and the cobbled square
  paint(0, 0, 6, 68, '#a58a63');
  paint(0, -21, 52, 5, '#a58a63', 2);
  paint(0, 17, 52, 4, '#a58a63', 2);
  paint(0, 0, 18, 18, '#9a958a', 3);

  // Thick enough to block shots, with doorways bots can walk through.
  function wall(x, z, len, along, color, door) {
    const put = (offset, size, y, h) => box(
      along === 'x' ? x + offset : x, along === 'x' ? z : z + offset,
      along === 'x' ? size : 0.3, h, along === 'x' ? 0.3 : size, color, { y });
    if (!door) { put(0, len, 0, 3.2); return; }
    const side = (len - 2.6) / 2;
    put(-(1.3 + side / 2), side, 0, 3.2);
    put(1.3 + side / 2, side, 0, 3.2);
    put(0, 2.6, 2.4, 0.8);
  }
  function roof(x, z, w, d, color, y = 3.2) {
    // Two sloped slabs meeting at a ridge.
    const ridgeAlongX = w >= d;
    const span = ridgeAlongX ? d : w;
    const length = (ridgeAlongX ? w : d) + 0.6;
    const half = (span + 0.8) / 2;
    const slope = Math.hypot(half, 1.8);
    const tilt = Math.atan2(1.8, half);
    const h = span / 2; const eave = 0.72 / half;
    const tri = new k.THREE.Shape([[-h, 0], [h, 0], [h, eave], [0, 1.75], [-h, eave]].map(([a, b]) => new k.THREE.Vector2(a, b)));
    for (const s of [-1, 1]) {
      const end = (length - 0.6) / 2 * s;
      add(new k.THREE.ExtrudeGeometry(tri, { depth: 0.24, bevelEnabled: false }).translate(0, 0, -0.12), '#d9c7a0',
        ridgeAlongX ? x + end : x, y, ridgeAlongX ? z : z + end, { ry: ridgeAlongX ? Math.PI / 2 : 0 });
      if (ridgeAlongX) box(x, z + s * half / 2, length, 0.18, slope, color, { y: y + 0.82, rx: s * tilt });
      else box(x + s * half / 2, z, slope, 0.18, length, color, { y: y + 0.82, rz: -s * tilt });
    }
  }
  // doors: any of 'n' (-z), 's' (+z), 'e' (+x), 'w' (-x). No doors = a closed house.
  function house(x, z, w, d, color, roofColor, doors = '') {
    wall(x, z - d / 2, w, 'x', color, doors.includes('n'));
    wall(x, z + d / 2, w, 'x', color, doors.includes('s'));
    wall(x - w / 2, z, d, 'z', color, doors.includes('w'));
    wall(x + w / 2, z, d, 'z', color, doors.includes('e'));
    box(x, z, w, 0.2, d, '#6b5138', { y: 3.2 });
    roof(x, z, w, d, roofColor);
    box(x + w / 4, z + d / 6, 0.7, 2.6, 0.7, '#7d5347', { y: 3.6 });
    // Windows (paint only) on the two long faces
    for (const s of [-1, 1]) for (const o of [-w / 3, w / 3]) {
      const f = z + s * (d / 2 + 0.17); const deco = (dx, y, bw, bh, c, bd = 0.08) => box(x + o + dx, f + s * 0.02, bw, bh, bd, c, { y, kind: 'deco' });
      box(x + o, f, 0.9, 0.9, 0.04, '#2f3f55', { y: 1.3, kind: 'deco' });
      deco(0, 2.2, 1.1, 0.12, '#f2ead8'); deco(0, 1.18, 1.2, 0.12, '#f2ead8', 0.2); deco(0, 1.3, 0.06, 0.9, '#f2ead8');
      for (const e of [-0.68, 0.68]) deco(e, 1.3, 0.36, 0.9, '#3f6b57');
      deco(0, 0.98, 1, 0.2, '#5a3d28', 0.24);
      for (let i = 0; i < 6; i += 1) k.ball(x + o - 0.4 + i * 0.16, 1.24, f + s * 0.08, 0.09, ['#e0485a', '#ffd166', '#f2f2f2'][i % 3]);
    }
    // Timber frame: corner posts and a beam under the eaves
    for (const a of [-1, 1]) {
      box(x, z + a * (d / 2 + 0.16), w + 0.4, 0.18, 0.06, '#5a3d28', { y: 2.95, kind: 'deco' });
      for (const b of [-1, 1]) box(x + a * (w / 2 + 0.08), z + b * (d / 2 + 0.08), 0.22, 3.2, 0.22, '#5a3d28', { kind: 'deco' });
    }
  }

  house(-9.5, 25, 7, 6, '#d9c7a0', '#8c3f31');
  house(9.5, 25, 7, 6, '#e3d9c6', '#4f5d73');
  house(-22, 24, 8, 7, '#c9b18c', '#6e3b2c', 'ne');
  house(22, 24, 8, 7, '#d4bfa4', '#8c3f31', 'nw');
  house(-12, 10, 7, 7, '#e0d2b4', '#4f5d73', 'ew');
  house(12, 10, 7, 7, '#cdb89a', '#8c3f31', 'ns');
  house(-24, 7, 9, 8, '#d9c7a0', '#6e3b2c', 'se');
  house(25, 4, 8, 10, '#e3d9c6', '#4f5d73', 'ns');
  house(-12, -10, 8, 7, '#d4bfa4', '#8c3f31', 'ns');
  house(12, -10, 7, 7, '#c9b18c', '#6e3b2c', 'ew');
  house(-26, -8, 7, 7, '#e0d2b4', '#4f5d73');

  // Barn on the B flank: walls sit under the eaves, open to the south, clear of the site ring.
  wall(-9, -24, 8, 'z', '#8f3b2e', true);
  wall(-14.4, -24, 8, 'z', '#8f3b2e', true);
  wall(-11.7, -28, 5.4, 'x', '#8f3b2e');
  roof(-11.7, -24, 5.4, 8, '#4a2a20');
  box(-11.7, -20, 5.4, 0.2, 0.3, '#5a3d28', { y: 3.05 }); // tie beam under the front gable
  // Church with a tower, a landmark on the A side of the square
  house(9, -26, 6, 7, '#b9b5a8', '#3d4454', 's');
  box(14, -30, 3.6, 9, 3.6, '#aaa699');
  cone(14, -30, 2.9, 4, '#3d4454', { y: 9, sides: 4, ry: Math.PI / 4 });
  box(14, -30, 0.2, 1.6, 0.2, '#d8c46a', { y: 13, kind: 'deco' });
  box(14, -30, 0.9, 0.2, 0.2, '#d8c46a', { y: 14, kind: 'deco' });

  k.backdrop(['#35602f', '#44733a', '#2d5230'], '#6d8a78');
  k.tufts(500, '#86ab52');
  for (const [x, z] of [[-4, 8], [4, -9], [-8, -8], [8, 8], [-4, 27], [4, -27]]) k.lamp(x, z);
  for (let z = -32; z <= 32; z += 8) for (const s of [-1, 1]) box(s * 33.9, z, 0.7, 5.5, 1, '#aaa699', { kind: 'deco' });
  for (let i = 0; i < 70; i += 1) { // bushes along the walls
    const a = rnd() * 64 - 32; const s = i % 2 ? 33.3 : -33.3;
    k.ball(i % 4 < 2 ? s : a, 0.3, i % 4 < 2 ? a : s, 0.5 + rnd() * 0.5, ['#4c7d38', '#5f9142'][i % 2]);
  }

  // Gate walls so the spawns cannot see each other
  box(0, 21, 7, 2.6, 0.8, '#8d8a80');
  box(0, -19, 7, 2.6, 0.8, '#8d8a80');

  // The well
  cyl(0, 0, 1.6, 1.1, '#77736b', { sides: 12 });
  cyl(0, 0, 1.25, 0.05, '#27435a', { y: 1.1, sides: 12, kind: 'deco' });
  for (const s of [-1.35, 1.35]) box(s, 0, 0.18, 3, 0.18, '#5a3d28');
  cone(0, 0, 2.2, 1.1, '#8c3f31', { y: 3, sides: 4, ry: Math.PI / 4, kind: 'deco' });

  // Market stalls
  for (const [x, z, c] of [[-6, 5, '#b83a3a'], [6, -5, '#3a6ab8']]) {
    box(x, z, 2.6, 1, 1.1, '#8a6336');
    for (const s of [-1.2, 1.2]) box(x + s, z - 0.5, 0.12, 2.5, 0.12, '#5a3d28');
    box(x, z - 0.2, 3, 0.12, 1.8, c, { y: 2.5 });
    for (let i = 0; i < 5; i += 1) box(x - 1 + i * 0.5, z, 0.3, 0.2, 0.3, i % 2 ? '#d9822b' : '#8fae3c', { y: 1, kind: 'deco' });
  }

  // Cart
  box(5.5, 6, 2.4, 0.9, 1.4, '#7a5430', { y: 0.5, ry: 0.5 });
  for (const s of [-1, 1]) add(wheel(), '#3a2a1c', 5.5 + s * 0.4, 0.6, 6 + s * 0.75, { ry: 0.5 });
  function wheel() { return new k.THREE.TorusGeometry(0.55, 0.09, 6, 12); }

  // Hay bales, barrels, crates and fences for cover
  for (const [x, z] of [[-18, -15], [-20, -15], [-19, -27], [-30, 16], [17, 16]]) cyl(x, z, 0.85, 1.3, '#d2aa45', { sides: 12 });
  for (const [x, z] of [[18, -17], [22, -24], [-23, -22], [-4, -14], [4, 13]]) crate(x, z, 1.2, rnd());
  crate(19.2, -17.2, 1.2, 0.2);
  crate(18.6, -17.1, 1, 0.5, 1.2);
  for (const [x, z] of [[-5.5, 24], [6, 19], [16, -13], [-15, 3]]) barrel(x, z);
  function fence(x, z, len, along) {
    for (let o = -len / 2; o <= len / 2; o += 1.4) box(along === 'x' ? x + o : x, along === 'x' ? z : z + o, 0.14, 1.1, 0.14, '#6b4a2c');
    for (const y of [0.5, 0.9]) box(x, z, along === 'x' ? len : 0.08, 0.12, along === 'x' ? 0.08 : len, '#7d5934', { y });
  }
  fence(-28, -15, 8, 'x');
  fence(28, -12, 8, 'x');
  fence(18, -3, 6, 'z');
  fence(-18, 17, 5, 'z');

  for (const [x, z] of [[-31, 30], [31, 30], [-31, -30], [31, -30], [30, 14], [-31, 0], [31, -18], [-17, 31], [17, 31], [28, -30], [-27, -31], [3.8, 31], [-30, -20]]) tree(x, z);
  for (let i = 0; i < 90; i += 1) { // tufts of grass
    const x = rnd() * 64 - 32; const z = rnd() * 64 - 32;
    if (Math.abs(x) > 4 && Math.abs(z + 21) > 3) k.cone(x, z, 0.18, 0.3, '#57783a', { sides: 4, kind: 'deco' });
  }
}
