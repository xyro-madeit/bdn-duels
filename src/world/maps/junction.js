import { blocks, shapeKit, stairHints } from './util.js';

// Pine Junction: a small country station at dusk. One track runs north-south down the middle with a boxcar (walk
// through its open doors) and a loaded flatcar on it; a raised platform with a canopy lines each side. Behind each
// platform stands a wooden station house with windows and doors, a freight shed and a log pile, and the spawns are
// in the yard behind the house. A steel footbridge over the north end of the track is the high ground.
// Mirror-symmetric across x = 0.
const W = 24, FB = 4.5; // fence half-size, footbridge deck height
const K = shapeKit();
// pines and dusky hills outside the fence (scenery)
for (let i = 0; i < 13; i++) { const z = -34 + i * 5.6 + (i % 2) * 1.8; K.pine(28 + (i % 3) * 3.2, z, { h: 8 + (i % 4) * 1.5, leaf: '#26452f' }); }
for (let i = 0; i < 8; i++) { const x = -21 + i * 6; if (Math.abs(x) < 6) continue; K.pine(x, 29 + (i % 2) * 2.5, { h: 9 + (i % 3), leaf: '#26452f', m: false }); K.pine(x + 2.5, -29 - (i % 2) * 2.5, { h: 8 + (i % 3), leaf: '#26452f', m: false }); }
for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3; K.add({ g: 'cone', p: [Math.cos(a) * 110, -2, Math.sin(a) * 110], r: 30 + (i % 3) * 10, h: 20 + (i % 4) * 6, color: '#5d5a78', sides: 7 }); }
// platform lamps (glowing globes under the canopy) and the yard lamps
for (const z of [-10, -3.5, 3.5, 10]) K.mirS({ g: 'ball', p: [4.5, 3.85, z], r: 0.2, color: '#ffd48a', glow: true });
for (const z of [-9, 9]) { K.mirS({ g: 'cyl', p: [20.5, 0, z], r: 0.08, h: 4.2, color: '#2c2f36', sides: 6 }); K.mirS({ g: 'ball', p: [20.5, 4.3, z], r: 0.24, color: '#ffd48a', glow: true }); }
// water tower tank (decor; its legs are decor blocks)
K.mirS({ g: 'cyl', p: [13, 5.4, -16], r: 2.1, h: 3.2, color: 'tank', sides: 14 });
K.mirS({ g: 'cone', p: [13, 8.6, -16], r: 2.3, h: 1.1, color: 'roof2', sides: 14 });
// boxcar and flatcar wheels
for (const z of [5.2, 6.4, 12.6, 13.8, -14, -12.8, -7.2, -6]) K.mirS({ g: 'cyl', p: [1.25, 0.45, z], r: 0.32, h: 0.2, color: '#2b2d31', sides: 10, rot: [0, 0, Math.PI / 2] });
// barrels and the log ends
for (const [x, z] of [[8.2, -3], [16.2, 13], [21.5, -14], [9.8, 21]]) K.mirS({ g: 'cyl', p: [x, 0, z], r: 0.42, h: 1.1, color: 'barrel', sides: 12, solid: true });

const decor = [
  // rails run on past the fence both ways
  [-0.84, 0.32, -80, -0.72, 0.46, 80, 'rail'], [0.72, 0.32, -80, 0.84, 0.46, 80, 'rail'],
  [-2.2, 0, -80, 2.2, 0.2, -W, 'ballast'], [-2.2, 0, W, 2.2, 0.2, 80, 'ballast'],
  // station name boards hung from the canopies
  [2.55, 3.3, -1.4, 2.65, 3.95, 1.4, 'sign'], [-2.65, 3.3, -1.4, -2.55, 3.95, 1.4, 'sign'],
  // pitched station roofs and the water tower legs
  [10.4, 3.9, -6.4, 17.6, 4.5, 6.4, 'roof2'], [11.8, 4.5, -6.4, 16.2, 5.1, 6.4, 'roof2'], [13.2, 5.1, -6.4, 14.8, 5.5, 6.4, 'roof2'],
  [-17.6, 3.9, -6.4, -10.4, 4.5, 6.4, 'roof2'], [-16.2, 4.5, -6.4, -11.8, 5.1, 6.4, 'roof2'], [-14.8, 5.1, -6.4, -13.2, 5.5, 6.4, 'roof2'],
  ...[[11.6, -17.4], [14.4, -17.4], [11.6, -14.6], [14.4, -14.6]].flatMap(([x, z]) => [[x - 0.12, 0, z - 0.12, x + 0.12, 5.4, z + 0.12, 'post'], [-x - 0.12, 0, z - 0.12, -x + 0.12, 5.4, z + 0.12, 'post']]),
  // level-crossing barrier arms at the fence gaps
  [-2.4, 1.1, W - 0.4, 2.4, 1.25, W - 0.25, 'stripe'], [-2.4, 1.1, -W + 0.25, 2.4, 1.25, -W + 0.4, 'stripe'],
];
for (let z = -79; z < 80; z += 0.9) decor.push([-1.3, 0.2, z, 1.3, 0.32, z + 0.32, 'tie']);

export const JUNCTION = {
  id: 'junction', name: 'Pine Junction', size: 52, groundSize: 220,
  palette: { ground: '#a98a63', ballast: '#7b736c', tie: '#4e3524', rail: '#a3a9b1', car: '#8e3b2a', car2: '#4a4f57', plat: '#bdb6aa', stripe: '#e8c13a', post: '#33373e',
    roof: '#4f6a52', wall: '#a8613a', trim: '#eadcc0', roof2: '#3d4658', crate: '#c79a5e', bench: '#7a5232', kiosk: '#2e6a8e', cart: '#5a616c', fence: '#7d5b3d',
    logs: '#8b5e3c', bridge: '#5a6573', shed: '#7a5638', tank: '#7f8b97', barrel: '#2f6b8e', sign: '#1f5136' },
  surfaces: { ground: 'sand', ballast: 'stone', tie: 'wood', rail: 'steel', car: 'container', car2: 'steel', plat: 'concrete', stripe: 'plain', post: 'steel', roof: 'steel',
    wall: 'wood', trim: 'plain', roof2: 'plain', crate: 'wood', bench: 'wood', kiosk: 'container', cart: 'steel', fence: 'wood', logs: 'wood', bridge: 'steel', shed: 'wood', sign: 'plain' },
  env: { sky: ['#2c3566', '#b86d7a', '#f7b27a'], fog: 0xd99a86, fogNear: 45, fogFar: 150, sun: 2.6, sunColor: 0xffa266, sunPos: [26, 11, 9],
    hemi: 1.35, hemiSky: 0xb7a3df, hemiGround: 0x7a5643 },
  teamSpawns: [
    [{ x: -21, z: 0, yaw: -Math.PI / 2 }, { x: -21, z: -4.5, yaw: -Math.PI / 2 }, { x: -21, z: 4.5, yaw: -Math.PI / 2 }],
    [{ x: 21, z: 0, yaw: Math.PI / 2 }, { x: 21, z: 4.5, yaw: Math.PI / 2 }, { x: 21, z: -4.5, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -21, z: 0, yaw: -Math.PI / 2 }, { x: 21, z: 0, yaw: Math.PI / 2 }, { x: -20.5, z: 20.5, yaw: -Math.PI / 4 }, { x: 20.5, z: -20.5, yaw: Math.PI * 0.75 },
    { x: 0, y: FB, z: 20.5, yaw: Math.PI }, { x: 0, y: 0.2, z: -20, yaw: Math.PI }, { x: -14, z: -9.5, yaw: -Math.PI / 2 }, { x: 14, z: 9.5, yaw: Math.PI / 2 },
  ],
  shapes: K.S,
  navHints: [...stairHints(7.6, 19.5 - 9 * 0.8, 1, 9), ...[-7.6, -6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6, 7.6].map((x) => ({ x, y: FB, z: 20.5 }))],
  decor,
  blocks: blocks(({ box, mir, stairs, cage }) => {
    box(-W, -1, -W, W, 0, W, 'ground'); cage(W, W);
    // picket fence (gaps where the track leaves)
    mir(2.2, 0, -W - 0.2, W, 1.5, -W, 'fence'); mir(2.2, 0, W, W, 1.5, W + 0.2, 'fence'); mir(W, 0, -W, W + 0.2, 1.5, W, 'fence');
    for (let t = 2.2; t <= W; t += 3.6) { mir(t - 0.1, 0, -W - 0.3, t + 0.1, 1.8, -W + 0.1, 'post'); mir(t - 0.1, 0, W - 0.1, t + 0.1, 1.8, W + 0.3, 'post'); }
    for (let t = -W; t <= W; t += 3.6) mir(W - 0.1, 0, t - 0.1, W + 0.3, 1.8, t + 0.1, 'post');
    // track bed
    box(-2.2, 0, -W, 2.2, 0.2, W, 'ballast');
    // boxcar (z 4..15): hollow, with open sliding doors on both sides so you can walk through it
    box(-1.5, 0.2, 4, 1.5, 0.7, 15, 'car2');
    mir(1.3, 0.7, 4, 1.5, 3.4, 8.4, 'car'); mir(1.3, 0.7, 10.6, 1.5, 3.4, 15, 'car'); mir(1.3, 2.9, 8.4, 1.5, 3.4, 10.6, 'car');
    box(-1.3, 0.7, 4, 1.3, 3.4, 4.2, 'car'); box(-1.3, 0.7, 14.8, 1.3, 3.4, 15, 'car'); box(-1.55, 3.4, 3.95, 1.55, 3.6, 15.05, 'car');
    // flatcar (z -15..-5) with a crate load
    box(-1.5, 0.2, -15, 1.5, 1.1, -5, 'car2');
    box(-1.1, 1.1, -13.6, 1.1, 2.4, -11.2, 'crate'); box(-0.75, 1.1, -8.2, 0.75, 2.1, -6.6, 'crate');
    // platforms (1 m) with steps at both ends and a step in the middle of the back edge
    mir(2.2, 0, -17, 6.4, 1, 17, 'plat'); mir(2.2, 1, -17, 2.6, 1.02, 17, 'stripe');
    stairs(2.6, 6.0, 18.6, -1, 2, 'plat'); stairs(2.6, 6.0, -18.6, 1, 2, 'plat');
    mir(6.4, 0, -1.4, 7.2, 0.5, 1.4, 'plat'); mir(6.4, 0, 9.6, 7.2, 0.5, 12, 'plat'); mir(6.4, 0, -12, 7.2, 0.5, -9.6, 'plat');
    // canopy on posts; a kiosk and benches on the platform
    for (const z of [-12.5, -6.25, 0, 6.25, 12.5]) mir(5.5, 1, z - 0.12, 5.74, 4.2, z + 0.12, 'post');
    mir(2.4, 4.2, -13.2, 6.8, 4.45, 13.2, 'roof');
    mir(4.7, 1, 2.6, 6.1, 3.1, 4.2, 'kiosk'); mir(4.8, 1, -9.2, 5.3, 1.45, -6.8, 'bench'); mir(4.8, 1, 6.8, 5.3, 1.45, 9.2, 'bench');
    // station house (x 10..18, z -6..6): windows and a door toward the platform, a door to the spawn yard, a side door
    const wallX = (x0, x1) => {
      mir(x0, 0, -6, x1, 3.6, -4.5, 'wall'); mir(x0, 0, -2.5, x1, 3.6, -1.2, 'wall'); mir(x0, 0, 1.2, x1, 3.6, 2.5, 'wall'); mir(x0, 0, 4.5, x1, 3.6, 6, 'wall');
      mir(x0, 2.6, -1.2, x1, 3.6, 1.2, 'wall');
    };
    wallX(10, 10.3); mir(10, 0, -4.5, 10.3, 1, -2.5, 'trim'); mir(10, 2.3, -4.5, 10.3, 3.6, -2.5, 'wall'); mir(10, 0, 2.5, 10.3, 1, 4.5, 'trim'); mir(10, 2.3, 2.5, 10.3, 3.6, 4.5, 'wall');
    wallX(17.7, 18); mir(17.7, 0, -4.5, 18, 3.6, -2.5, 'wall'); mir(17.7, 0, 2.5, 18, 3.6, 4.5, 'wall');
    mir(10.3, 0, -6, 13, 3.6, -5.7, 'wall'); mir(15, 0, -6, 17.7, 3.6, -5.7, 'wall'); mir(13, 2.6, -6, 15, 3.6, -5.7, 'wall');          // south + side door
    mir(10.3, 0, 5.7, 13, 3.6, 6, 'wall'); mir(15, 0, 5.7, 17.7, 3.6, 6, 'wall'); mir(13, 0, 5.7, 15, 1, 6, 'trim'); mir(13, 2.3, 5.7, 15, 3.6, 6, 'wall'); // north + window
    mir(9.8, 3.6, -6.4, 18.2, 3.9, 6.4, 'roof2');
    mir(13.4, 0, -4.2, 14.1, 1.1, -1.4, 'bench'); mir(11, 0, 3.8, 12.8, 0.5, 4.6, 'bench'); mir(15.4, 0, 3.8, 17.2, 0.5, 4.6, 'bench');
    // freight shed (x 10..17, z 12..19), open to the south, crates inside
    mir(10, 0, 18.7, 17, 3.4, 19, 'shed'); mir(10, 0, 12, 10.3, 3.4, 18.7, 'shed'); mir(16.7, 0, 12, 17, 3.4, 18.7, 'shed'); mir(9.8, 3.4, 11.8, 17.2, 3.65, 19.2, 'roof2');
    const crate = (x, z, y = 0, s = 1.2) => mir(x, y, z, x + s, y + s, z + s, 'crate');
    crate(11, 17.3); crate(12.2, 17.3); crate(11.6, 17.3, 1.2); crate(14.8, 13.5); crate(7.6, -6.5); crate(7.4, -16.4); crate(7.4, -16.4, 1.2, 1);
    crate(19.5, 9.8); crate(20.7, 9.8, 0, 1); crate(19.5, -11); crate(22, 16); crate(22, -18.5); crate(3.5, 21.5);
    // log pile under the water tower, a luggage cart on the lane
    mir(11, 0, -16.8, 15, 1.1, -13.4, 'logs'); mir(11.4, 1.1, -16.4, 14.6, 1.7, -13.8, 'logs');
    mir(7.3, 0, 4.5, 9, 1.1, 7, 'cart');
    // footbridge over the north end: stairs up from each side to a deck at FB with parapets
    stairs(6.8, 8.4, 19.5 - 9 * 0.8, 1, 9, 'bridge');
    box(-8.4, FB - 0.2, 19.5, 8.4, FB, 21.5, 'bridge');
    box(-8.4, FB, 21.3, 8.4, FB + 0.95, 21.5, 'bridge'); box(-6.8, FB, 19.5, 6.8, FB + 0.95, 19.7, 'bridge');
    mir(1.8, 0.2, 20.2, 2.2, FB - 0.2, 20.8, 'post'); mir(8.4, 0, 20.2, 8.8, FB, 20.8, 'post');
  }),
};
