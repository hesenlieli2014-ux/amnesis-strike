// An abandoned funfair at night: ferris wheel, carousel, big top and bumper cars.
export function funfair(k) {
  const { add, box, cyl, cone, ball, paint, crate, barrel, rnd, THREE } = k;
  k.ground('#3d4a3a');
  k.bounds('#3b2d45', 6);
  paint(0, 0, 8, 68, '#6b5a4a');
  paint(0, -21, 56, 6, '#6b5a4a', 2);
  paint(0, 13, 56, 5, '#6b5a4a', 2);
  const BULBS = ['#ffd166', '#ff5d8f', '#4de1ff', '#b6ff5c'];

  function lights(x1, z1, x2, z2, y = 4) {
    const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / 1.1);
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      ball(x1 + (x2 - x1) * t, y - Math.sin(t * Math.PI) * 0.6, z1 + (z2 - z1) * t, 0.11, BULBS[i % 4], 'glow');
    }
    for (const [x, z] of [[x1, z1], [x2, z2]]) cyl(x, z, 0.1, y, '#2b2b30', { sides: 6 });
  }
  function tent(x, z, r, a, b) {
    cyl(x, z, r, 2.6, a, { sides: 8 });
    cone(x, z, r + 0.5, 2.6, b, { y: 2.6, sides: 8 });
    ball(x, 5.4, z, 0.22, '#ffd166', 'glow');
    cyl(x, z, 0.04, 1.2, '#888888', { y: 5.3, sides: 5, kind: 'deco' });
    box(x + 0.4, z, 0.8, 0.4, 0.03, a === '#d8d2c4' ? b : a, { y: 6.05, kind: 'deco' });
    for (let i = 0; i < 16; i += 1) { const t = i * Math.PI / 8; ball(x + Math.sin(t) * (r + 0.45), 2.6, z + Math.cos(t) * (r + 0.45), 0.09, BULBS[i % 4], 'glow'); }
    for (let i = 0; i < 8; i += 2) { // striped panels
      const t = (i + 0.5) * Math.PI / 4;
      const f = r * Math.cos(Math.PI / 8) + 0.02;
      box(x + Math.sin(t) * f, z + Math.cos(t) * f, r * 0.72, 2.6, 0.04, b, { ry: t, kind: 'deco' });
    }
  }
  function booth(x, z, ry, color) {
    box(x, z, 3.6, 1.1, 1.6, color, { ry });
    box(x - Math.sin(ry) * 0.9, z - Math.cos(ry) * 0.9, 3.6, 2.8, 0.25, color, { ry });
    box(x, z, 4, 0.2, 2.4, '#e8e2d0', { ry, y: 2.8 });
    for (let i = 0; i < 8; i += 1) {
      const a = -1.75 + i * 0.5;
      const px = x + Math.cos(ry) * a; const pz = z - Math.sin(ry) * a;
      box(px + Math.sin(ry) * 1.22, pz + Math.cos(ry) * 1.22, 0.5, 0.35, 0.05, i % 2 ? '#f4efe4' : '#c2304a', { ry, y: 2.45, kind: 'deco' });
      ball(px - Math.sin(ry) * 0.6, 1.9, pz - Math.cos(ry) * 0.6, 0.2, BULBS[i % 4]);
    }
    box(x + Math.sin(ry) * 1.2, z + Math.cos(ry) * 1.2, 4, 0.14, 0.08, '#ffd166', { ry, y: 2.72, kind: 'glow' });
  }

  // Carousel in the middle
  cyl(0, 0, 4.2, 0.3, '#8b2f55', { sides: 16 });
  cyl(0, 0, 1.3, 4.2, '#d9c27a', { sides: 12 });
  cone(0, 0, 5, 2, '#c23b6b', { y: 3.9, sides: 16, kind: 'deco' });
  for (let i = 0; i < 16; i += 1) { const t = i * Math.PI / 8; ball(Math.sin(t) * 4.8, 3.85, Math.cos(t) * 4.8, 0.14, BULBS[i % 4], 'glow'); }
  for (let i = 0; i < 6; i += 1) {
    const t = i * Math.PI / 3 + 0.3; const x = Math.sin(t) * 3.1; const z = Math.cos(t) * 3.1;
    cyl(x, z, 0.07, 3.6, '#e6d9a8', { y: 0.3, sides: 6 });
    box(x, z, 0.45, 0.6, 1.3, ['#f2efe8', '#e0a458', '#6fb7d6'][i % 3], { y: 0.9, ry: t + Math.PI / 2 });
    box(x + Math.cos(t) * 0.6, z - Math.sin(t) * 0.6, 0.3, 0.7, 0.35, '#f2efe8', { y: 1.3, ry: t + Math.PI / 2 });
  }

  // Ferris wheel towering at the west side
  const hub = { x: -27, y: 10, z: -2 };
  for (const r of [8, 5]) add(new THREE.TorusGeometry(r, 0.14, 5, 32), '#9aa3c0', hub.x, hub.y, hub.z, { ry: Math.PI / 2, kind: 'deco' });
  for (let i = 0; i < 12; i += 1) {
    const t = i * Math.PI / 6;
    const y = hub.y + Math.cos(t) * 8; const z = hub.z + Math.sin(t) * 8;
    add(new THREE.BoxGeometry(0.08, 0.08, 8), '#7c84a3', hub.x, (hub.y + y) / 2, (hub.z + z) / 2, { rx: -Math.atan2(y - hub.y, z - hub.z), kind: 'deco' });
    box(hub.x, z, 1.5, 1.1, 1.2, BULBS[i % 4], { y: y - 1.3, kind: 'deco' });
    ball(hub.x + 0.2, y, z, 0.2, BULBS[i % 4], 'glow');
  }
  for (const s of [-1, 1]) for (const x of [-28.6, -25.4]) box(x, hub.z + s * 2.5, 0.4, 11.2, 0.4, '#565d78', { rx: -s * 0.245, y: -0.45 });

  // Big top on the B side of the lower midway, plus smaller tents
  tent(-16, 3, 4.5, '#d8d2c4', '#b3303c');
  tent(14, -10, 3.4, '#d8d2c4', '#2f5fa8');
  tent(-12, -12, 3, '#d8d2c4', '#7a3fa0');
  tent(-24, 22, 3.6, '#d8d2c4', '#2c8a63');
  tent(11, 23, 3, '#d8d2c4', '#c27a1f');

  // Bumper car arena: low rails with two ways in on each long side
  for (const x of [11, 27]) for (const z of [-3, 9]) box(x, z, 0.3, 3.6, 0.3, '#53586e');
  box(19, 3, 17, 0.25, 13, '#40334f', { y: 3.6 });
  paint(19, 3, 16, 12, '#24262e', 4);
  for (const x of [11, 27]) box(x, 3, 0.4, 1.3, 6, '#c2a12f');
  for (const z of [-3, 9]) for (const x of [13.5, 24.5]) box(x, z, 5, 1.3, 0.4, '#c2a12f');
  for (let i = 0; i < 6; i += 1) {
    const x = 14 + (i % 3) * 5 + rnd(); const z = 0.5 + Math.floor(i / 3) * 5 + rnd();
    cyl(x, z, 0.8, 0.8, BULBS[i % 4], { sides: 12 });
    cyl(x, z, 0.04, 2.8, '#888888', { y: 0.8, sides: 5, kind: 'deco' });
  }

  // Entrance arches block the long view from spawn to spawn
  for (const [z, c] of [[20, '#7a2f66'], [-17, '#2f4a7a']]) {
    box(0, z, 6, 2.8, 1, c);
    for (const x of [-5.4, 5.4]) box(x, z, 1.2, 5, 1.2, c);
    box(0, z, 12, 1, 1.1, '#e8e2d0', { y: 4.2 });
    for (let x = -5.5; x <= 5.5; x += 1) for (const s of [-0.62, 0.62]) ball(x, 4.7, z + s, 0.16, BULBS[Math.abs(Math.round(x)) % 4], 'glow');
  }

  booth(-8, 11, 1.57, '#2c7f86');
  booth(8, 14, -1.57, '#a8452f');
  booth(8, -5, -1.57, '#6a3f94');
  booth(-8, -6, 1.57, '#b0852c');
  booth(26, -27, -0.6, '#a83466');
  booth(-26, -27, 0.6, '#2f7a4a');
  booth(-9, -27, 1.2, '#2f5fa8');
  booth(9, -27, -1.2, '#b3303c');
  booth(24, 20, 3.14, '#2c7f86');
  booth(-14, 18, 3.14, '#a8452f');

  lights(-9, 17, 9, 17);
  lights(-9, -14, 9, -14);
  lights(10, 16, 28, 16);
  lights(-30, -18, -13, -18);
  lights(13, -28, 28, -17);
  lights(-7, 4, -7, -9, 3.6);
  lights(7, 4, 7, 11, 3.6);
  lights(-28, 14, -12, 14);

  for (const [x, z] of [[18, -18], [20, -25], [-18, -18], [-21, -24], [-19, 9], [4.5, 8], [-4.5, -10], [21, 13]]) crate(x, z, 1.2, rnd());
  crate(-18.2, -18.1, 1, 0.4, 1.2);
  for (const [x, z] of [[23, -20], [-15, -24], [6, 17], [-6, 24], [28, 12]]) barrel(x, z, '#8b2f55');
  k.backdrop(['#14231f', '#1b2d2a'], '#1d1b3a');
  k.tufts(300, '#56704a');
  for (const [x, z] of [[-4.5, 25], [4.5, 25], [-4.5, -23], [4.5, -23], [-11, -21], [11, -21], [-31, 8], [31, -8]]) k.lamp(x, z);
  for (let i = 0; i < 500; i += 1) box(rnd() * 64 - 32, rnd() * 64 - 32, 0.12, 0.006, 0.09, BULBS[i % 4], { y: 0.025, ry: rnd() * 3, kind: 'deco' }); // confetti
  for (const [x, z] of [[-6, 15], [9, -15], [-22, 12], [25, 17]]) for (let i = 0; i < 6; i += 1) {
    ball(x + rnd() - 0.5, 3 + rnd(), z + rnd() - 0.5, 0.32, BULBS[i % 4]);
    cyl(x, z, 0.012, 3, '#cccccc', { sides: 3, kind: 'deco' });
  }
  ball(30, 40, -70, 4, '#fff6d8', 'glow'); // moon

  // Ticket kiosks
  for (const [x, z] of [[-5, 30], [5, -31], [18, 27], [-20, -7]]) {
    box(x, z, 2, 2.6, 2, '#c94f5d');
    cone(x, z, 1.8, 1.2, '#e8e2d0', { y: 2.6, sides: 4, ry: Math.PI / 4 });
    box(x, z, 1.2, 0.7, 2.06, '#ffd98a', { y: 1.3, kind: 'glow' });
  }
  for (let i = 0; i < 80; i += 1) ball(rnd() * 120 - 60, 28 + rnd() * 25, rnd() * 120 - 60, 0.09, '#cfd8ff', 'glow'); // stars
}
