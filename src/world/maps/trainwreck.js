// A country road cut by a derailed train. Get across through the gaps or the open boxcar.
export function trainwreck(k) {
  const { box, cyl, cone, ball, paint, tree, crate, barrel, rnd } = k;
  k.ground('#8a7f5c');
  k.bounds('#6e5f4d', 7);

  // The road, north to south
  paint(0, 0, 11, 68, '#3b3d40');
  for (let z = -31; z <= 31; z += 4) paint(0, z, 0.25, 2, '#d8c35a', 2);
  for (const x of [-5.1, 5.1]) paint(x, 0, 0.18, 68, '#d9d9d2', 2);

  // The railway, east to west
  paint(0, 0, 68, 4.2, '#6b655c', 3);
  for (let x = -33; x <= 33; x += 1.3) box(x, 0, 0.45, 0.08, 3.2, '#4a3526', { kind: 'deco' });
  for (const z of [-1, 1]) box(0, z, 68, 0.14, 0.12, '#8b8f94', { kind: 'deco' });

  // Places a part along a car that has been turned by ry.
  const at = (x, z, ry, along, side = 0) => [x + Math.cos(ry) * along + Math.sin(ry) * side, z - Math.sin(ry) * along + Math.cos(ry) * side];
  function wheels(x, z, ry, len) {
    for (const a of [-len / 2 + 1.1, len / 2 - 1.1]) for (const s of [-1.1, 1.1]) {
      const [px, pz] = at(x, z, ry, a, s);
      cyl(px, pz, 0.5, 0.25, '#1f2023', { y: 0.38, rx: Math.PI / 2, ry });
    }
  }
  function boxcar(x, z, ry, color, len = 9) {
    box(x, z, len, 2.8, 2.7, color, { ry, y: 0.6 });
    box(x, z, len + 0.1, 0.25, 2.85, '#33302d', { ry, y: 3.4 });
    for (let a = -len / 2 + 0.8; a < len / 2; a += 1.5) for (const s of [-1.38, 1.38]) {
      const [px, pz] = at(x, z, ry, a, s);
      box(px, pz, 0.14, 2.7, 0.07, '#4a2b20', { ry, y: 0.65, kind: 'deco' });
    }
    wheels(x, z, ry, len);
    for (const s of [-1.42, 1.42]) {
      let [px, pz] = at(x, z, ry, 0, s);
      box(px, pz, 2.2, 2.4, 0.08, '#4a2b20', { ry, y: 0.75, kind: 'deco' });
      box(px, pz, len, 0.18, 0.1, '#1f2023', { ry, y: 0.55, kind: 'deco' });
      [px, pz] = at(x, z, ry, 2.8, s * 1.02);
      box(px, pz, 1.6, 0.5, 0.03, '#d9d9d2', { ry, y: 2.2, kind: 'deco' });
    }
    for (const a of [-len / 2 - 0.35, len / 2 + 0.35]) { const [px, pz] = at(x, z, ry, a); box(px, pz, 0.7, 0.25, 0.3, '#1f2023', { ry, y: 0.75, kind: 'deco' }); }
  }
  // Doors open on both sides: a way through at ground level.
  function openCar(x, z, ry, color) {
    for (const a of [-3.2, 3.2]) { const [px, pz] = at(x, z, ry, a); box(px, pz, 2.6, 2.8, 2.7, color, { ry }); }
    box(x, z, 9, 0.25, 2.85, '#33302d', { ry, y: 2.8 });
    paint(x, z, 3.8, 2.7, '#5b4634', 5, ry);
  }
  function tanker(x, z, ry) {
    box(x, z, 8, 0.4, 2.2, '#2b2c2f', { ry, y: 0.7 });
    cyl(x, z, 1.35, 7.6, '#c9ccd1', { y: 1.1 - 2.45, rz: Math.PI / 2, ry, sides: 14 });
    box(x, z, 1.2, 0.3, 1.2, '#8a2f26', { ry, y: 3.7 });
    wheels(x, z, ry, 8);
  }

  // The crash: cars thrown across the road at angles.
  boxcar(-9, 3.5, 0.55, '#8a3b2a');
  openCar(2.5, -0.5, -0.12, '#2f6150');
  tanker(14, -2.5, 0.35);
  boxcar(24.5, 0.5, -0.2, '#7d5a2c');
  openCar(-20, -0.5, 0.15, '#3d4f7a');
  // One car lying on its side by the west verge
  box(-30, 0.5, 6, 2.7, 3, '#6d6a35', { ry: 0.3 });
  box(-30, 0.5, 6.1, 0.3, 3.1, '#1f2023', { ry: 0.3, y: 2.7 });

  // The locomotive ploughed off the line and toppled into the verge
  box(14, 8, 9.5, 2.6, 2.8, '#c9a227', { ry: -0.75, rz: 0.16, y: -0.1 });
  box(10.6, 4.9, 2.4, 3.6, 3, '#a8321f', { ry: -0.75, rz: 0.16 });
  cyl(17, 10.7, 1.2, 2.2, '#24262a', { y: 0.1, rz: Math.PI / 2, ry: -0.75, sides: 12 });
  for (let i = 0; i < 7; i += 1) ball(17 + rnd() * 2, 3.4 + i * 1.1, 10 + rnd() * 2, 0.6 + i * 0.22, i % 2 ? '#4d4a48' : '#66625e');
  for (const [x, z] of [[11, 4], [16, 6], [9, 8]]) { cone(x, z, 0.45, 0.9, '#ff8a1f', { kind: 'glow', sides: 6 }); cone(x, z, 0.25, 0.6, '#ffd23c', { y: 0.3, kind: 'glow', sides: 5 }); }
  for (let i = 0; i < 70; i += 1) { // debris
    const x = rnd() * 44 - 22; const z = rnd() * 16 - 8;
    box(x, z, 0.2 + rnd() * 0.6, 0.06 + rnd() * 0.14, 0.15 + rnd() * 0.4, ['#3a3430', '#6a3326', '#8b8f94'][i % 3], { ry: rnd() * 3, kind: 'deco' });
  }

  k.backdrop(['#6b5a2a', '#7a4a24', '#4d5528'], '#8a6a63');
  k.tufts(600, '#c2a75a');
  for (let i = 0; i < 24; i += 1) box(rnd() * 8 - 4, rnd() * 20 - 10, 0.22, 0.01, 1.5 + rnd() * 3, '#141416', { y: 0.03, ry: rnd() - 0.5, kind: 'deco' }); // skid marks
  for (const s of [-1, 1]) for (let z = -30; z <= 30; z += 2) {
    if (Math.abs(z) < 8) continue;
    box(s * 6.3, z, 0.12, 0.8, 0.12, '#5a3d28', { kind: 'deco' });
    box(s * 6.3, z + 1, 0.06, 0.25, 2, '#8f969c', { y: 0.5, kind: 'deco' });
  }
  for (const [x, z] of [[-3.5, 6], [3.8, -4], [-1, -8], [2, 8]]) { cone(x, z, 0.25, 0.7, '#ff6a1f', { sides: 8, kind: 'deco' }); cyl(x, z, 0.17, 0.12, '#f2f2f2', { y: 0.25, sides: 8, kind: 'deco' }); }

  // Vehicles stopped on the road
  function car(x, z, ry, color) {
    box(x, z, 1.9, 0.75, 4, color, { ry, y: 0.35 });
    box(x, z, 1.75, 0.65, 2, color, { ry, y: 1.1 });
    for (const e of [-1, 1]) for (const s of [-0.6, 0.6]) box(x + Math.cos(ry) * s + Math.sin(ry) * e * 2.01, z - Math.sin(ry) * s + Math.cos(ry) * e * 2.01, 0.4, 0.2, 0.05, e > 0 ? '#fff3c0' : '#e03a2a', { ry, y: 0.75, kind: 'glow' });
    box(x, z, 1.8, 0.4, 1.7, '#26384a', { ry, y: 1.2, kind: 'deco' });
    for (const s of [-0.95, 0.95]) for (const a of [-1.3, 1.3]) {
      cyl(x + Math.cos(ry) * s + Math.sin(ry) * a, z - Math.sin(ry) * s + Math.cos(ry) * a, 0.38, 0.25, '#151517', { y: 0.25, rz: Math.PI / 2, ry });
    }
  }
  car(-2.8, 10, 0.2, '#2d5d8c');
  car(2.6, -12, -0.4, '#8c2d2d');
  car(-3, -24, 0.05, '#c9c9c4');
  car(3, 25, 3.1, '#3f6e46');
  // A truck jack-knifed short of each spawn blocks the long view
  box(-1, 19, 7.5, 3, 2.6, '#c4c0b4', { ry: 0.06, y: 0.2 });
  box(4.3, 18.6, 2.2, 2.5, 2.6, '#b5542a', { ry: -0.15 });
  box(1.2, -18.5, 7.5, 3, 2.6, '#8f969c', { ry: -0.1, y: 0.2 });
  box(-4.2, -18.9, 2.2, 2.5, 2.6, '#2c4b66', { ry: 0.2 });

  // Road barriers, cargo and cover
  for (const [x, z, r] of [[-4, 14, 0.3], [4, -6.5, -0.2], [-4.5, -10, 0.1], [4.5, 13, 0]]) box(x, z, 2.4, 0.95, 0.6, '#b9b6ad', { ry: r });
  for (const [x, z] of [[-13, 9], [-14.4, 9.3], [8, -7], [19, -17], [22, -23.5], [-18, -18], [-22, -23], [-16, 18], [20, 19]]) crate(x, z, 1.3, rnd());
  crate(-13.7, 9.1, 1.1, 0.4, 1.3);
  for (const [x, z] of [[9.5, -8], [-9, -6], [17, -25], [-17, -25], [-25, 10], [25, -10]]) barrel(x, z, '#2f6b8a');
  // Shipping containers thrown clear, framing the bombsites
  box(12, -22, 2.6, 2.8, 7, '#31655a', { ry: 0.12 });
  box(-12, -22, 2.6, 2.8, 7, '#8a4b25', { ry: -0.15 });
  box(26, -15, 7, 2.8, 2.6, '#6c3f6e', { ry: 0.3 });
  box(-26, -15, 7, 2.8, 2.6, '#35557d', { ry: -0.25 });
  box(-18, 13, 6, 2.8, 2.6, '#7a2f2f', { ry: 0.5 });
  box(23, 15, 2.6, 2.8, 6, '#3d6b3a', { ry: -0.3 });

  // Telegraph poles, rocks and trees
  for (let z = -28; z <= 28; z += 11) {
    if (Math.abs(z) < 7) continue;
    cyl(-7.2, z, 0.18, 6, '#4a3526', { sides: 6 });
    box(-7.2, z, 1.4, 0.14, 0.14, '#4a3526', { y: 5.5, kind: 'deco' });
  }
  for (const [x, z, r] of [[-28, 20, 2.2], [29, 25, 1.8], [-29, -25, 2], [28, -27, 2.4], [30, 8, 1.6]]) cyl(x, z, r, r * 1.1, '#7b7369', { top: r * 0.55, sides: 7 });
  for (const [x, z] of [[-31, 30], [-22, 27], [-12, 31], [13, 29], [22, 31], [31, 18], [-31, 14], [-31, -31], [31, -31], [-21, -31], [21, -31], [31, -20], [-31, -8]]) tree(x, z, '#5f6e2e');
}
