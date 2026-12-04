import { blocks, shapeKit } from './util.js';

// Scrimmage: a grass practice field fenced with planks. Free-standing plank partitions cut the open ground into
// short lanes and blind corners; tyre stacks and crate piles give low cover, two containers give the only
// solid high cover, and a raised lookout hut in each half overlooks the middle. Mirror-symmetric across x = 0.
const W = 22;
const K = shapeKit();
// pines outside the fence (scenery)
for (let i = 0; i < 14; i++) { const z = -26 + i * 4 + (i % 2) * 1.5; K.pine(27 + (i % 3) * 2.5, z, { h: 7 + (i % 4) }); }
for (let i = 0; i < 9; i++) { const x = -18 + i * 4.5; K.pine(x, 28 + (i % 2) * 2, { h: 8 + (i % 3), m: false }); K.pine(x + 2, -28 - (i % 2) * 2, { h: 7 + (i % 3), m: false }); }
// tyre stacks: three black rings each (low cover you can hop onto)
const tyres = (x, z, n = 3) => { for (let i = 0; i < n; i++) K.mirS({ g: 'cyl', p: [x, i * 0.32, z], r: 0.48, h: 0.3, color: 'tyre', sides: 12, solid: i === n - 1 }); };
tyres(6.5, -2.5); tyres(7.4, -1.8, 2); tyres(12, 7.6); tyres(3, 13.5); tyres(15.5, -11, 2); tyres(1.6, -7.5);

export const SCRIMMAGE = {
  id: 'scrimmage', name: 'Scrimmage', size: 48, groundSize: 150,
  palette: { ground: '#78a845', wall: '#b88a58', trim: '#8e6640', a: '#c99a64', b: '#a87a4c', c: '#2f6db5', d: '#c0392b', tyre: '#1c1c1e', roof: '#7a5636' },
  surfaces: { ground: 'grass', wall: 'wood', trim: 'wood', a: 'wood', b: 'wood', c: 'container', d: 'container', roof: 'wood' },
  env: { sky: ['#4f9fe6', '#9fd0f6', '#eef8ff'], fog: 0xdcefff, fogNear: 60, fogFar: 170, sun: 3.4 },
  teamSpawns: [
    [{ x: -19.5, z: 0, yaw: -Math.PI / 2 }, { x: -19.5, z: -4.5, yaw: -Math.PI / 2 }, { x: -19.5, z: 4.5, yaw: -Math.PI / 2 }],
    [{ x: 19.5, z: 0, yaw: Math.PI / 2 }, { x: 19.5, z: 4.5, yaw: Math.PI / 2 }, { x: 19.5, z: -4.5, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -19.5, z: 0, yaw: -Math.PI / 2 }, { x: 19.5, z: 0, yaw: Math.PI / 2 }, { x: -19.6, z: -19.6, yaw: -Math.PI * 0.75 }, { x: 18, z: 18, yaw: Math.PI * 0.25 },
    { x: -18, z: 18, yaw: -Math.PI * 0.25 }, { x: 19.6, z: -19.6, yaw: Math.PI * 0.75 }, { x: 0, z: 17, yaw: 0 }, { x: 0, z: -17, yaw: Math.PI },
  ],
  shapes: K.S,
  blocks: blocks(({ box, mir, stairs, cage }) => {
    box(-W, -1, -W, W, 0, W, 'ground'); cage(W, W);
    // plank fence with posts
    box(-W, 0, -W - 0.3, W, 2.6, -W, 'wall'); box(-W, 0, W, W, 2.6, W + 0.3, 'wall');
    box(-W - 0.3, 0, -W, -W, 2.6, W, 'wall'); box(W, 0, -W, W + 0.3, 2.6, W, 'wall');
    for (let t = -W; t <= W; t += 4) { box(t - 0.15, 0, -W - 0.45, t + 0.15, 2.9, -W - 0.15, 'trim'); box(t - 0.15, 0, W + 0.15, t + 0.15, 2.9, W + 0.45, 'trim'); box(-W - 0.45, 0, t - 0.15, -W - 0.15, 2.9, t + 0.15, 'trim'); box(W + 0.15, 0, t - 0.15, W + 0.45, 2.9, t + 0.15, 'trim'); }
    // partitions: 2.4 m plank walls on posts, 0.2 m thick
    const px = (x0, x1, z) => { mir(x0, 0, z - 0.1, x1, 2.4, z + 0.1, 'a'); mir(x0 - 0.12, 0, z - 0.14, x0 + 0.12, 2.55, z + 0.14, 'trim'); mir(x1 - 0.12, 0, z - 0.14, x1 + 0.12, 2.55, z + 0.14, 'trim'); };
    const pz = (x, z0, z1) => { mir(x - 0.1, 0, z0, x + 0.1, 2.4, z1, 'a'); mir(x - 0.14, 0, z0 - 0.12, x + 0.14, 2.55, z0 + 0.12, 'trim'); mir(x - 0.14, 0, z1 - 0.12, x + 0.14, 2.55, z1 + 0.12, 'trim'); };
    px(2.5, 6.5, 4.5); pz(9, 1, 6); px(11, 15, -3.5); pz(4.5, -12, -8); px(8, 12, -14); pz(14, 12, 17); px(6, 10, 17.5);
    pz(17.5, -18, -14); px(2, 5, -17); pz(11, 6.5, 11); px(15, 18.5, 4); pz(2.5, 8, 11.5); px(18, 21, -8.5);
    // centre: a crossed pair of partitions on the mirror line
    box(-3, 0, -0.1, 3, 2.4, 0.1, 'a'); box(-0.1, 0, -9, 0.1, 2.4, -5, 'a'); box(-0.1, 0, 5, 0.1, 2.4, 9, 'a');
    // crate piles (1 m crates, a 0.5 m step crate where they stack)
    const crate = (x, z, y = 0, s = 1) => mir(x, y, z, x + s, y + s, z + s, 'b');
    crate(9.5, -8); crate(10.5, -8); crate(10, -8, 1); mir(9, 0, -8, 9.5, 0.5, -7, 'b');
    crate(4, 6.6); crate(3, 7.2, 0, 0.8);
    crate(16, 13); crate(16, 14); crate(16, 13, 1);
    crate(-0.5 + 0.5, 15.5); crate(7, -6, 0, 0.8);
    // containers (one per side, 2.6 m tall)
    mir(12, 0, 16, 14.5, 2.6, 21.5, 'c'); box(-14.5, 0, -21.5, -12, 2.6, -16, 'd'); box(12, 0, -21.5, 14.5, 2.6, -16, 'd');
    // lookout huts: a 1.5 m deck on posts with a roof; stairs up the front, a rail toward the middle
    mir(14, 0, 8.5, 17.5, 1.5, 11.5, 'trim');
    for (const [x, z] of [[14.1, 8.6], [17.4, 8.6], [14.1, 11.4], [17.4, 11.4]]) mir(x - 0.12, 1.5, z - 0.12, x + 0.12, 3.9, z + 0.12, 'trim');
    mir(13.7, 3.9, 8.1, 17.9, 4.15, 11.9, 'roof');
    mir(14, 1.5, 8.5, 14.15, 2.4, 11.5, 'a');
    stairs(14.4, 17.1, 6.1, 1, 3, 'b', 0, 0.8);
  }),
};
