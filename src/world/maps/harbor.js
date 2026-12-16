import { blocks, stairHints } from './util.js';
import { detailKit } from './detail.js';

// Dusk Harbor: a container port at sunset. Built in two passes:
//  1. greybox (the blocks): brick warehouses along the north with a loading balcony and stairs, rows of shipping
//     containers (one and two high, some with stairs onto their roofs) making long lanes east-west, a gantry crane
//     over the south quay with a catwalk at 6 m (stair towers at both ends), a sea wall, a guard booth at the gate.
//  2. dressing (details, drawn only): corrugated ribs and door bars on every container, brick window frames and
//     roller doors, the crane's girders, cables and hook, bollards, oil drums, pallets, a forklift, lamp posts.
// Mirror-symmetric across x = 0. The flag sits in the open plaza in the middle.
const W = 30, D = 22;
const CONT = []; // containers [x0, y0, z0, x1, y1, z1, colour key] (they get ribs and doors in the dressing pass)

const B = blocks(({ box, mir, stairs, cage }) => {
  box(-W - 4, -1, -D - 4, W + 4, 0, D + 4, 'ground');
  cage(W, D, 40);
  const cont = (x0, y0, z0, x1, y1, z1, k, m = true) => { (m ? mir : box)(x0, y0, z0, x1, y1, z1, k); CONT.push([x0, y0, z0, x1, y1, z1, k]); if (m && Math.abs(x0 + x1) > 0.01) CONT.push([-x1, y0, z0, -x0, y1, z1, k]); };
  // north: two brick warehouses, a loading balcony (y = 4) in front of each, stairs down at the outer ends
  mir(8, 0, 13, W, 9, D, 'brick'); mir(7.6, 9, 12.6, W, 9.6, D, 'roof');
  mir(9, 3.6, 10.5, W - 2.4, 4, 13, 'deck');
  mir(9, 4, 10.5, 9.2, 5, 13, 'rail'); mir(9.2, 4, 10.5, 23.8, 5, 10.7, 'rail'); // balcony walls (open at the stairs)
  stairs(24, W - 2.4, 4.1, +1, 8, 'step');
  for (const x of [10, 15, 20, 26.6]) mir(x, 0, 10.6, x + 0.4, 3.6, 11, 'post');
  // the gate between them: a guard booth and fence posts
  box(-2, 0, 17, 2, 3, 20, 'booth'); box(-2.3, 3, 16.7, 2.3, 3.3, 20.3, 'roof');
  mir(5, 0, 21, 8, 2.2, 21.4, 'rail');
  // container rows (2.6 high each). Row north (z 4..6.4) and row south (z -6.4..-4), with a stack two high in each
  cont(3, 0, 4, 9, 2.6, 6.4, 'ca'); cont(15, 0, 4, 21, 2.6, 6.4, 'cb'); cont(15, 2.6, 4, 21, 5.2, 6.4, 'cc');
  cont(4, 0, -6.4, 10, 2.6, -4, 'cd'); cont(4, 2.6, -6.4, 10, 5.2, -4, 'cb'); cont(17, 0, -6.4, 23, 2.6, -4, 'ce');
  cont(W - 4.8, 0, -7.4, W - 2.4, 2.6, -1.4, 'cc'); // end containers against the wall, turned north-south
  cont(10.5, 0, 7, 13, 2.6, 10.4, 'ce');
  // stairs onto the one-high containers (a roof to shoot from)
  stairs(4.2, 6, 9.4, -1, 5, 'step', 0, 0.6); stairs(17.2, 19, -9.4, 1, 5, 'step', 0, 0.6);
  // the perimeter east and west: a wall of containers three high
  for (const z of [-D, -D + 6.5, -D + 13, -D + 19.5, -D + 26, -D + 32.5, -D + 39]) for (let k = 0; k < 3; k++) { const zz = Math.min(z + 6.2, 13); if (zz - z > 1) cont(W - 2.4, k * 2.6, z, W, (k + 1) * 2.6, zz, ['cb', 'ca', 'ce', 'cd', 'cc'][(Math.round(z) + k * 3 + 25) % 5]); }
  // south: the sea wall, and the gantry crane over the quay (catwalk y = 6, girders y = 9)
  box(-W, 0, -D, W, 1.1, -D + 0.6, 'seawall');
  for (const z of [-19, -12.6]) mir(11, 0, z, 12, 9, z + 1, 'crane');
  mir(10.6, 9, -19.4, 12.4, 10.2, -11.2, 'crane'); box(-12.4, 9, -19.4, 12.4, 10.2, -18.6, 'crane'); box(-12.4, 9, -12, 12.4, 10.2, -11.2, 'crane');
  box(-12.2, 5.6, -15.9, 12.2, 6, -14.1, 'grate');
  for (const z of [-16.05, -14.1]) box(-12.2, 6, z, 12.2, 6.95, z + 0.15, 'rail');
  mir(12.2, 5.6, -16.2, 14.6, 6, -13.8, 'grate'); mir(14.4, 6, -16.2, 14.6, 6.95, -13.8, 'rail');
  stairs(12.4, 14.6, -4.2, -1, 12, 'step', 0, 0.8);
  // quay clutter: pallets of crates, a forklift, oil drums (their colliders; the looks are in the dressing)
  mir(3, 0, -12, 5.4, 1.3, -10.2, 'crate'); mir(3.4, 1.3, -11.7, 5, 2.4, -10.5, 'crate');
  mir(20, 0, -16, 22.4, 1.3, -14, 'crate');
  box(-17.6, 0, 8.4, -15.6, 2.1, 10.4, 'ground'); // forklift
  mir(6.6, 0, 14.2, 8, 1.1, 15.6, 'ground'); // drums by the booth
  mir(25, 0, -19.4, 26.4, 1.1, -18, 'ground');
});

// ---- dressing
const K = detailKit(23);
const PAL = { ca: '#b5443a', cb: '#2f6f9f', cc: '#4f8a4a', cd: '#d07a2a', ce: '#8a9099' };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join(''); };
// containers: vertical ribs on the long sides, top rails, door bars on the ends
for (const [x0, y0, z0, x1, y1, z1, k] of CONT) {
  const col = shade(PAL[k], 0.82), alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0;
  for (let t = 0.35; t < L - 0.2; t += 0.42) for (const side of [0, 1]) {
    if (alongX) { const z = side ? z1 + 0.03 : z0 - 0.03; K.beam([x0 + t, y0 + 0.12, z], [x0 + t, y1 - 0.12, z], 0.12, 0.06, 'container', col, 0.01); }
    else { const x = side ? x1 + 0.03 : x0 - 0.03; K.beam([x, y0 + 0.12, z0 + t], [x, y1 - 0.12, z0 + t], 0.06, 0.12, 'container', col, 0.01); }
  }
  // top and bottom rails, corner posts
  for (const y of [y0 + 0.08, y1 - 0.08]) {
    if (alongX) for (const z of [z0 - 0.04, z1 + 0.04]) K.beam([x0, y, z], [x1, y, z], 0.12, 0.16, 'steel', shade(PAL[k], 0.6), 0.01);
    else for (const x of [x0 - 0.04, x1 + 0.04]) K.beam([x, y, z0], [x, y, z1], 0.12, 0.16, 'steel', shade(PAL[k], 0.6), 0.01);
  }
  // door end (the +x or +z end): four locking bars
  for (let i = 0; i < 4; i++) {
    const u = (i + 0.5) / 4;
    if (alongX) { const x = x1 + 0.05, z = z0 + (z1 - z0) * u; K.beam([x, y0 + 0.2, z], [x, y1 - 0.2, z], 0.05, 0.05, 'steel', '#c9ccd1', 0); }
    else { const z = z1 + 0.05, x = x0 + (x1 - x0) * u; K.beam([x, y0 + 0.2, z], [x, y1 - 0.2, z], 0.05, 0.05, 'steel', '#c9ccd1', 0); }
  }
}
const mirX = (fn) => { fn(1); fn(-1); };
mirX((s) => {
  // warehouses: roller doors under the balcony, window frames upstairs, a cornice, roof vents
  for (const x of [12, 19]) {
    K.box(s > 0 ? x : -x - 4.2, 0, 12.9, s > 0 ? x + 4.2 : -x, 3.4, 13.05, 'steel', '#8d949c', 0.02);
    for (let y = 0.3; y < 3.3; y += 0.22) K.beam([s * x, y, 12.88], [s * (x + 4.2), y, 12.88], 0.03, 0.04, 'steel', '#6a7078', 0);
  }
  for (const x of [10.5, 14, 17.5, 21, 24.5]) {
    const a = s * x, b = s * (x + 1.8);
    K.box(Math.min(a, b), 5.6, 12.92, Math.max(a, b), 7.6, 13.0, 'glow', '#ffcf8a', 0.01);
    K.box(Math.min(a, b) - 0.15, 5.45, 12.8, Math.max(a, b) + 0.15, 5.6, 13, 'concrete', '#d8cfc0', 0.02);
    K.box(Math.min(a, b) - 0.15, 7.6, 12.8, Math.max(a, b) + 0.15, 7.75, 13, 'concrete', '#d8cfc0', 0.02);
    K.beam([s * (x + 0.9), 5.6, 12.88], [s * (x + 0.9), 7.6, 12.88], 0.08, 0.06, 'concrete', '#d8cfc0', 0);
  }
  K.box(Math.min(s * 8, s * W), 8.4, 12.75, Math.max(s * 8, s * W), 8.7, 13, 'concrete', '#c8bfb0', 0.03);
  for (const x of [13, 22]) K.box(Math.min(s * x, s * (x + 2)), 9.6, 16, Math.max(s * x, s * (x + 2)), 10.6, 18, 'steel', '#9aa1a8', 0.08);
  // balcony: handrail tubes on the walls
  K.beam([s * 9.3, 5.05, 10.6], [s * 23.8, 5.05, 10.6], 0.07, 0.07, 'steel', '#e0a92e', 0.02);
  // crane: diagonal ties on the legs, a hook on cables hanging from the trolley
  for (const z of [-18.5, -12.1]) K.beam([s * 11.5, 0.5, z], [s * 11.5, 8.6, z === -18.5 ? -12.6 : -18.5], 0.16, 0.16, 'steel', '#d89a2a', 0.02);
  K.beam([s * 11.5, 3, -18.5], [s * 11.5, 3, -12.1], 0.2, 0.2, 'steel', '#d89a2a', 0.02);
  // bollards along the sea wall and lamp posts
  for (const x of [6, 14, 22]) K.lathe([[0, 0], [0.26, 0], [0.24, 0.5], [0.18, 0.62], [0.3, 0.7], [0.28, 0.8], [0, 0.82]], s * x, 1.1, -D + 0.3, 'steel', '#2d3238', 12);
  K.lamp(s * 8, 0, -8.5, 4.6); K.lamp(s * 22.6, 0, 8.4, 4.6); K.lamp(s * 3.4, 0, 11.6, 4.2);
  // oil drums by the booth and on the quay
  for (const [x, z] of [[7, 14.6], [7.6, 15.3], [25.4, -18.7], [26, -18.4]]) K.lathe([[0, 0], [0.32, 0], [0.33, 0.06], [0.31, 0.3], [0.33, 0.33], [0.31, 0.62], [0.33, 0.66], [0.32, 0.92], [0, 0.92]], s * x, 0, z, 'steel', x > 20 ? '#2f6f9f' : '#b5443a', 14);
  // pallets under the crate stacks
  K.box(Math.min(s * 2.9, s * 5.5), 0, -12.1, Math.max(s * 2.9, s * 5.5), 0.14, -10.1, 'wood', '#9b7048', 0.02);
});
// stairs: a yellow nosing strip on every step and a handrail on both sides
const stairDress = (x0, x1, z0, dir, n, run = 0.8, base = 0) => mirX((s) => {
  const xa = Math.min(s * x0, s * x1), xb = Math.max(s * x0, s * x1);
  for (let i = 0; i < n; i++) { const z = z0 + dir * i * run + dir * 0.04, y = base + (i + 1) * 0.5 + 0.01; K.beam([xa + 0.02, y, z], [xb - 0.02, y, z], 0.08, 0.03, 'steel', '#e0b43a', 0); }
  const zEnd = z0 + dir * n * run, top = base + n * 0.5;
  for (const x of [xa + 0.08, xb - 0.08]) {
    K.beam([x, base + 1.4, z0 + dir * 0.1], [x, top + 0.95, zEnd - dir * 0.1], 0.06, 0.06, 'steel', '#e0a92e', 0.02);
    for (let i = 0; i <= n; i += Math.max(2, Math.round(n / 3))) { const z = z0 + dir * (i * run + 0.15), y = base + Math.max(1, i) * 0.5; K.beam([x, y, z], [x, y + 0.95 + (i ? 0 : 0.4), z], 0.05, 0.05, 'steel', '#e0a92e', 0); }
  }
});
stairDress(24, W - 2.4, 4.1, 1, 8); stairDress(4.2, 6, 9.4, -1, 5, 0.6); stairDress(17.2, 19, -9.4, 1, 5, 0.6); stairDress(12.4, 14.6, -4.2, -1, 12);
// crane: trolley and hook in the middle of the girders
K.box(-1.2, 8.6, -19.2, 1.2, 9.0, -11.4, 'steel', '#d89a2a', 0.05);
for (const x of [-0.3, 0.3]) K.beam([x, 8.6, -15], [x, 3.6, -15], 0.03, 0.03, 'steel', '#2d3238', 0);
K.lathe([[0, 0], [0.35, 0.05], [0.4, 0.3], [0.3, 0.55], [0, 0.6]], 0, 3, -15, 'steel', '#d89a2a', 12);
K.extrude([[0, 0], [0.12, 0], [0.12, -0.5], [0.4, -0.75], [0.55, -0.55], [0.48, -0.48], [0.36, -0.6], [0.0, -0.4]], 0.12, 0, 3, -15, 0, 'steel', '#3a3f45', 0.01);
// forklift (its collider is in the greybox)
K.box(-17.5, 0.35, 8.5, -15.7, 1.4, 10.3, 'steel', '#e0a92e', 0.08);
K.box(-17.3, 1.4, 8.9, -15.9, 1.5, 10.3, 'steel', '#2d3238', 0.03);
for (const [x, z] of [[-17.5, 8.9], [-15.7, 8.9], [-17.5, 10.3], [-15.7, 10.3]]) K.beam([x, 1.5, z], [x, 2.1, z], 0.06, 0.06, 'steel', '#2d3238', 0);
K.box(-17.6, 2.05, 8.8, -15.6, 2.12, 10.4, 'steel', '#2d3238', 0.02);
for (const x of [-17.2, -16]) K.beam([x, 0.08, 8.4], [x, 0.08, 7.2], 0.14, 0.05, 'steel', '#6a7078', 0);
K.beam([-17.4, 0.1, 8.45], [-17.4, 2.0, 8.45], 0.08, 0.08, 'steel', '#2d3238', 0); K.beam([-15.8, 0.1, 8.45], [-15.8, 2.0, 8.45], 0.08, 0.08, 'steel', '#2d3238', 0);
for (const [x, z] of [[-17.5, 8.7], [-15.7, 8.7], [-17.5, 10.1], [-15.7, 10.1]]) K.lathe([[0, -0.3], [0.3, -0.3], [0.3, 0.0], [0, 0.0]], x, 0.3, z, 'steel', '#1f2226', 12);
// painted lane lines on the dock (yellow), and a big hazard hatch around the flag
for (const z of [-2.6, 2.6]) K.box(-24, 0.005, z - 0.06, 24, 0.02, z + 0.06, 'plain', '#e0b43a', 0.005);
for (const x of [-14, 14]) K.box(x - 0.06, 0.005, -9, x + 0.06, 0.02, 9, 'plain', '#e0b43a', 0.005);

export const HARBOR = {
  id: 'harbor', name: 'Dusk Harbor', size: 62, bounds: { x0: -W + 0.6, x1: W - 0.6, z0: -D + 0.6, z1: D - 0.6 },
  palette: { ground: '#5a5c62', brick: '#a4553f', roof: '#4a4e55', deck: '#7b8088', rail: '#c9a03a', post: '#6a7078', step: '#8d949c', booth: '#d9d2c4', seawall: '#a39d93', crane: '#d89a2a', grate: '#7b8088', crate: '#9b7048', ...PAL },
  surfaces: { ground: 'asphalt', brick: 'brick', roof: 'steel', deck: 'steel', rail: 'steel', post: 'steel', step: 'steel', booth: 'concrete', seawall: 'concrete', crane: 'steel', grate: 'steel', crate: 'wood', ca: 'container', cb: 'container', cc: 'container', cd: 'container', ce: 'container' },
  round: { booth: 0.08, seawall: 0.12, crate: 0.06, step: 0.03, roof: 0.05, crane: 0.06, ca: 0.05, cb: 0.05, cc: 0.05, cd: 0.05, ce: 0.05 },
  env: { sky: ['#283a6e', '#c4685a', '#f7c07a'], fog: 0xd29a78, fogNear: 60, fogFar: 190, sun: 2.7, sunColor: 0xffbf86, hemi: 1.05, hemiSky: 0xb8b0e0, hemiGround: 0x6a5450, sunPos: [-26, 16, -22] },
  flag: { x: 0, y: 0, z: 0 },
  teamSpawns: [
    [{ x: -26, y: 0, z: 0.5, yaw: -Math.PI / 2 }, { x: -23.5, y: 0, z: 2, yaw: -Math.PI / 2 }, { x: -23.5, y: 0, z: -1, yaw: -Math.PI / 2 }],
    [{ x: 26, y: 0, z: 0.5, yaw: Math.PI / 2 }, { x: 23.5, y: 0, z: 2, yaw: Math.PI / 2 }, { x: 23.5, y: 0, z: -1, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -26.5, y: 0, z: -9, yaw: -Math.PI / 2 }, { x: 22, y: 0, z: 8.6, yaw: Math.PI / 2 }, { x: -18, y: 4, z: 11.8, yaw: Math.PI }, { x: 18, y: 4, z: 11.8, yaw: Math.PI },
    { x: -6, y: 0, z: 10, yaw: Math.PI }, { x: 6, y: 0, z: -14, yaw: 0 }, { x: -22, y: 0, z: -17, yaw: -Math.PI / 4 }, { x: 22, y: 0, z: -17, yaw: Math.PI / 4 },
    { x: -12, y: 0, z: 1, yaw: -Math.PI / 2 }, { x: 12, y: 0, z: -1, yaw: Math.PI / 2 },
  ],
  navHints: [...stairHints(25.8, 4.1, 1, 8), ...stairHints(5.1, 9.4, -1, 5, 0.6), ...stairHints(18.1, -9.4, 1, 5, 0.6), ...stairHints(13.5, -4.2, -1, 12)],
  blocks: B,
  details: K.P,
};
