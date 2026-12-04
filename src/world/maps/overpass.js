import { blocks, shapeKit } from './util.js';

// Overpass: a long, narrow highway bridge (70 m along x, 14 m wide). Stalled buses and cars break the view down
// the lanes; concrete barriers give low cover; the railings and fence on both sides stop you falling into the river.
// Toll booths close each end (the spawns). Mirror-symmetric across x = 0.
const L = 35, HW = 7;
const K = shapeKit();
// suspension cables from the two pylons down to the deck edges (scenery)
for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 1; i <= 5; i++) {
  const x0 = sx * 18, y0 = 26 - i * 1.2, x1 = sx * (18 - i * 3.2), y1 = 1.4, z = sz * 8.6;
  const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(x1 - x0, y0 - y1);
  K.add({ g: 'cyl', p: [x1, y1, z], r: 0.07, h: len, color: '#d9dde3', sides: 5, rot: [0, 0, a] });
  K.add({ g: 'cyl', p: [sx * (18 + i * 3.2), y1, z], r: 0.07, h: len, color: '#d9dde3', sides: 5, rot: [0, 0, -a] });
}
// street lamps along both rails
for (let x = -30; x <= 30; x += 12) for (const sz of [-1, 1]) {
  K.add({ g: 'cyl', p: [x, 1.2, sz * 7.5], r: 0.1, h: 5, color: '#3a3d44', sides: 6 });
  K.add({ g: 'cyl', p: [x, 6.1, sz * 7.5], r: 0.08, h: 1.6, color: '#3a3d44', sides: 6, rot: [-sz * 1.45, 0, 0] });
}

export const OVERPASS = {
  id: 'overpass', name: 'Overpass', size: 74, noGround: true, killY: -10,
  bounds: { x0: -33, x1: 33, z0: -6.4, z1: 6.4 },
  liquid: { kind: 'water', y: -22, color: '#5e8fa8' },
  palette: { ground: '#5b5e64', road: '#55585e', wall: '#c9ccd2', trim: '#a9adb5', line: '#f2f2ee', yel: '#f1c40f',
    bus: '#f3c21a', busb: '#2d5fbf', glass: '#1d2733', car: '#c0392b', car2: '#ecf0f1', car3: '#2c3e50', d: '#6d7179', pylon: '#b8bcc4', sky1: '#aab7c8', sky2: '#c3ceda', sign: '#2f8f4e', sign2: '#2563b5' },
  surfaces: { road: 'asphalt', wall: 'concrete', trim: 'concrete', line: 'plain', yel: 'plain', bus: 'container', busb: 'plain', glass: 'steel', car: 'steel', car2: 'steel', car3: 'steel', d: 'steel', pylon: 'concrete', sky1: 'plain', sky2: 'plain', sign: 'plain', sign2: 'plain' },
  env: { sky: ['#7fa7d0', '#bcd2e6', '#eef3f8'], fog: 0xd3dfeb, fogNear: 55, fogFar: 210, sun: 3.0 },
  teamSpawns: [
    [{ x: -31, z: 0, yaw: -Math.PI / 2 }, { x: -31, z: -3.5, yaw: -Math.PI / 2 }, { x: -31, z: 3.5, yaw: -Math.PI / 2 }],
    [{ x: 31, z: 0, yaw: Math.PI / 2 }, { x: 31, z: 3.5, yaw: Math.PI / 2 }, { x: 31, z: -3.5, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -31, z: 0, yaw: -Math.PI / 2 }, { x: 31, z: 0, yaw: Math.PI / 2 }, { x: -21, z: -2, yaw: -Math.PI / 2 }, { x: 21, z: 2, yaw: Math.PI / 2 },
    { x: -9, z: 5.5, yaw: -Math.PI / 2 }, { x: 9, z: -5.5, yaw: Math.PI / 2 }, { x: -26, z: 5, yaw: -Math.PI / 2 }, { x: 26, z: -5, yaw: Math.PI / 2 },
  ],
  shapes: K.S,
  // skyline and river banks (scenery)
  decor: (() => {
    const out = []; let seed = 11; const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 46; i++) {
      const x = -110 + i * 4.9 + r() * 3, z = 70 + r() * 60, w = 5 + r() * 9, h = 14 + r() * 48;
      out.push([x - w / 2, -22, z - w / 2, x + w / 2, h, z + w / 2, r() < 0.5 ? 'sky1' : 'sky2']);
      if (i % 2) out.push([x - w / 2, -22, -z - w / 2, x + w / 2, h * 0.7, -z + w / 2, r() < 0.5 ? 'sky2' : 'sky1']);
    }
    // pylons: rise from the river through the deck edges
    for (const sx of [-18, 18]) for (const sz of [-1, 1]) out.push([sx - 0.9, -22, sz * 8.6 - 0.9, sx + 0.9, 27, sz * 8.6 + 0.9, 'pylon']);
    for (const sx of [-18, 18]) out.push([sx - 0.7, 24, -9.5, sx + 0.7, 25.6, 9.5, 'pylon']);
    // deck underside and piers
    out.push([-L - 4, -2.4, -HW - 1, L + 4, -0.6, HW + 1, 'trim']);
    for (const px of [-28, -9, 9, 28]) out.push([px - 1.6, -22, -4, px + 1.6, -2.4, 4, 'trim']);
    // overhead sign gantry across the middle
    out.push([-0.3, 0, -7.4, 0.3, 6.4, -6.8, 'd'], [-0.3, 0, 6.8, 0.3, 6.4, 7.4, 'd'], [-0.35, 6.0, -7.4, 0.35, 6.6, 7.4, 'd']);
    out.push([-0.15, 4.4, -5.8, 0.15, 6.0, -1.4, 'sign'], [-0.15, 4.4, -1.2, 0.15, 6.0, 1.8, 'sign2'], [-0.15, 4.4, 2.0, 0.15, 6.0, 5.6, 'yel']);
    return out;
  })(),
  blocks: blocks(({ box, mir }) => {
    // deck
    box(-L - 3, -0.6, -HW, L + 3, 0, HW, 'road');
    // lane markings (paint, just above the road)
    for (let x = -32; x < 32; x += 4) { box(x, 0, -2.4, x + 2, 0.02, -2.25, 'line'); box(x, 0, 2.25, x + 2, 0.02, 2.4, 'line'); }
    box(-L, 0, -0.08, L, 0.02, 0.08, 'yel');
    // side barriers + fence posts + two rails (too tall to jump over)
    for (const sz of [-1, 1]) {
      box(-L - 3, 0, sz > 0 ? HW - 0.5 : -HW, L + 3, 1.1, sz > 0 ? HW : -HW + 0.5, 'wall');
      box(-L - 3, 1.9, sz > 0 ? HW - 0.3 : -HW, L + 3, 2.05, sz > 0 ? HW : -HW + 0.3, 'd');
      box(-L - 3, 2.9, sz > 0 ? HW - 0.3 : -HW, L + 3, 3.05, sz > 0 ? HW : -HW + 0.3, 'd');
      for (let x = -L - 2; x <= L + 2; x += 2.5) box(x - 0.06, 1.1, sz > 0 ? HW - 0.25 : -HW + 0.13, x + 0.06, 3.05, sz > 0 ? HW - 0.13 : -HW + 0.25, 'd');
    }
    // ends: toll plaza walls and booths (spawns)
    mir(L, 0, -HW, L + 1, 4, HW, 'wall');
    mir(L - 6, 0, -4.6, L - 4.6, 2.6, -3.2, 'trim'); mir(L - 6, 0, 3.2, L - 4.6, 2.6, 4.6, 'trim');   // booths
    mir(L - 6.6, 2.6, -HW, L - 4, 2.9, HW, 'd');                                                // canopy
    mir(L - 9, 0, -0.5, L - 7.4, 1.0, 0.5, 'wall');
    // buses (12 x 2.6 x 3.2): body, blue skirt, window band, roof unit
    const bus = (x0, z0, z1) => {
      mir(x0, 0.35, z0, x0 + 11, 3.1, z1, 'bus'); mir(x0, 0.35, z0 - 0.02, x0 + 11, 1.1, z1 + 0.02, 'busb');
      mir(x0 + 0.4, 1.7, z0 - 0.03, x0 + 10.6, 2.6, z1 + 0.03, 'glass'); mir(x0 + 3, 3.1, z0 + 0.5, x0 + 6, 3.5, z1 - 0.5, 'car2');
      mir(x0 - 0.02, 1.7, z0 + 0.3, x0 + 0.1, 2.7, z1 - 0.3, 'glass');
    };
    bus(9, 1.2, 3.8); bus(12.5, -5.6, -3.0);
    // cars (4.2 x 1.8): body + cabin
    const car = (x, z, k) => { mir(x, 0.25, z, x + 4.2, 1.05, z + 1.8, k); mir(x + 1.0, 1.05, z + 0.12, x + 3.1, 1.65, z + 1.68, 'glass'); };
    car(3.2, -5.4, 'car'); car(14.5, -1.2, 'car2'); car(22.5, 1.4, 'car3'); car(17, 4.6, 'car');
    // jersey barriers (low cover) in the lanes
    const jb = (x, z, len = 3, ax = 'x') => (ax === 'x' ? mir(x, 0, z - 0.3, x + len, 0.95, z + 0.3, 'wall') : mir(x - 0.3, 0, z, x + 0.3, 0.95, z + len, 'wall'));
    jb(5.5, 2.6); jb(11, -1.4, 2.5, 'z'); jb(19.5, 0.2, 3); jb(24.5, -4.8, 2.6, 'z'); jb(22.2, 5.2, 2.3);
    // centre: a broken-down truck across the middle lane forces you to the sides
    box(-3.2, 0.35, -2.2, 3.2, 3.2, 1.0, 'trim'); box(-3.2, 0.35, -2.22, 3.2, 1.0, 1.02, 'd');
    box(-1.0, 0, 3.2, 1.0, 1.0, 4.4, 'wall'); box(-1.0, 0, -5.8, 1.0, 1.0, -4.6, 'wall');
  }),
};
