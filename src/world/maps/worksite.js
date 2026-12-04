import { blocks, shapeKit, stairHints } from './util.js';

// Worksite: a half-built steel-frame building in a fenced lot. Its upper deck (4 m) covers the middle, with gaps
// you can drop through, reached by concrete stairs on one side and plank ramps on the other; cinder-block stacks,
// pallets and barrels clutter the ground floor, and scaffold platforms in two corners give a second height.
// A container hangs from the crane over the deck. Mirror-symmetric across x = 0.
const W = 22, D = 4;
const K = shapeKit();
for (const [x, z] of [[11.5, -4.5], [12.2, -3.6], [17, 9.5], [6.5, 15.5], [3.5, -15]]) K.mirS({ g: 'cyl', p: [x, 0, z], r: 0.42, h: 1.1, color: 'barrel', sides: 12, solid: true });
// crane cable down to the hanging container
K.add({ g: 'cyl', p: [0, 9.6, 0], r: 0.05, h: 9, color: '#2b2d31', sides: 5 });

export const WORKSITE = {
  id: 'worksite', name: 'Worksite', size: 48, groundSize: 150,
  palette: { ground: '#8e8676', wall: '#c99b62', trim: '#8f969f', a: '#9aa3b5', b: '#bcbfc4', c: '#c0392b', d: '#2b63b8', e: '#b8874f', f: '#e8b12d', barrel: '#c0392b', slab: '#a9aeb5', tarp: '#2f6fd0' },
  surfaces: { ground: 'sand', wall: 'wood', trim: 'steel', a: 'steel', b: 'brick', c: 'container', d: 'plain', e: 'wood', f: 'steel', slab: 'concrete', tarp: 'plain' },
  env: { sky: ['#3f93e6', '#9ccbf3', '#f0f8ff'], fog: 0xdbeeff, fogNear: 60, fogFar: 180, sun: 3.5 },
  teamSpawns: [
    [{ x: -18.5, z: 0, yaw: -Math.PI / 2 }, { x: -18.5, z: -4, yaw: -Math.PI / 2 }, { x: -18.5, z: 4, yaw: -Math.PI / 2 }],
    [{ x: 18.5, z: 0, yaw: Math.PI / 2 }, { x: 18.5, z: 4, yaw: Math.PI / 2 }, { x: 18.5, z: -4, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -18.5, z: 0, yaw: -Math.PI / 2 }, { x: 18.5, z: 0, yaw: Math.PI / 2 }, { x: -12, z: -18.5, yaw: Math.PI }, { x: 12, z: 18.5, yaw: 0 },
    { x: 0, y: D, z: -5, yaw: Math.PI }, { x: 0, y: D, z: 5, yaw: 0 }, { x: -18, z: 17, yaw: -Math.PI / 4 }, { x: 18, z: -17, yaw: Math.PI * 0.75 },
  ],
  shapes: K.S,
  navHints: [...stairHints(6, -8.2 - 8 * 0.6, 1, 8, 0.6), ...stairHints(3.9, 8.2 + 8 * 0.6, -1, 8, 0.6), ...stairHints(13.15, 13 + 5 * 0.6, -1, 5, 0.6), ...stairHints(13.15, -13 - 5 * 0.6, 1, 5, 0.6)],
  decor: [
    // tower crane outside the lot: mast, jib over the middle, counterweight
    [-0.8, 0, -27.8, 0.8, 20, -26.2, 'f'], [-0.45, 19.6, -30, 0.45, 20.4, 2, 'f'], [-1.2, 18.4, -31, 1.2, 19.6, -29, 'trim'],
    [-0.5, 20.4, -27.5, 0.5, 23, -26.5, 'f'],
    // blue tarps hung on the frame's outer face
    [-8.2, 4.4, 8.05, -3, 7.2, 8.15, 'tarp'], [3, 4.4, -8.15, 8.2, 7.2, -8.05, 'tarp'],
  ],
  blocks: blocks(({ box, mir, stairs, cage }) => {
    box(-W, -1, -W, W, 0, W, 'ground'); cage(W, W);
    // plywood hoarding with steel posts
    box(-W, 0, -W - 0.3, W, 3, -W, 'wall'); box(-W, 0, W, W, 3, W + 0.3, 'wall');
    box(-W - 0.3, 0, -W, -W, 3, W, 'wall'); box(W, 0, -W, W + 0.3, 3, W, 'wall');
    for (let t = -W; t <= W; t += 5.5) { box(t - 0.1, 0, -W - 0.4, t + 0.1, 3.2, -W - 0.3, 'trim'); box(t - 0.1, 0, W + 0.3, t + 0.1, 3.2, W + 0.4, 'trim'); }
    // steel frame: columns, the upper deck (with drop-through gaps) and roof beams
    for (const x of [2, 8]) for (const z of [-8, 0, 8]) mir(x - 0.25, 0, z - 0.25, x + 0.25, 7.4, z + 0.25, 'a');
    mir(2, D - 0.3, -8.2, 8.2, D, -2.4, 'slab'); mir(2, D - 0.3, 2.4, 8.2, D, 8.2, 'slab');
    box(-2, D - 0.3, -8.2, 2, D, -3.2, 'slab'); box(-2, D - 0.3, 3.2, 2, D, 8.2, 'slab');
    mir(5, D - 0.3, -2.4, 8.2, D, 2.4, 'slab');                       // (gaps: x 2..5 around the middle, and the centre)
    for (const z of [-8, 0, 8]) box(-8.2, 7.4, z - 0.2, 8.2, 7.8, z + 0.2, 'a');
    mir(7.9, 7.4, -8.2, 8.3, 7.8, 8.2, 'a');
    // parapets on the deck's outer edges (half height, shoot over)
    mir(2, D, -8.2, 5.0, D + 0.9, -7.95, 'b'); mir(7.0, D, -8.2, 8.2, D + 0.9, -7.95, 'b'); // (gap where the stairs arrive)
    mir(7.95, D, 2.4, 8.2, D + 0.9, 8.2, 'b');
    // concrete stairs up the south side, plank ramps up the north side
    stairs(5.2, 6.8, -8.2 - 8 * 0.6, 1, 8, 'slab', 0, 0.6);
    stairs(3.2, 4.6, 8.2 + 8 * 0.6, -1, 8, 'e', 0, 0.6);
    // cinder-block stacks (stepped) and pallets
    const cinder = (x, z, w, d, h) => mir(x, 0, z, x + w, h, z + d, 'b');
    cinder(11, 2, 2.4, 1.2, 1.2); cinder(11, 3.2, 1.2, 1.2, 2.0); cinder(13.5, -10, 1.2, 2.4, 1.6); cinder(9.5, 12, 2.4, 1.2, 1.0);
    cinder(15.5, 6, 1.2, 1.2, 1.2); cinder(0.6, -13, 1.6, 1.2, 1.2); cinder(4, 13.5, 1.2, 1.2, 2.0);
    const pallet = (x, z, n = 1) => mir(x, 0, z, x + 1.2, 0.15 * n, z + 1.0, 'e');
    pallet(9.5, -6, 3); pallet(16.5, -14); pallet(10, 8.5, 2); pallet(1, 16, 4);
    // scaffold platforms (2.5 m) in two corners with stairs
    mir(14, 2.2, 13, 19, 2.5, 18.5, 'e');
    for (const [x, z] of [[14.1, 13.1], [18.9, 13.1], [14.1, 18.4], [18.9, 18.4]]) mir(x - 0.08, 0, z - 0.08, x + 0.08, 4.4, z + 0.08, 'trim');
    mir(14, 2.5, 13, 19, 3.4, 13.1, 'trim');
    stairs(12.4, 13.9, 13 + 5 * 0.6, -1, 5, 'e', 0, 0.6);
    box(-19, 2.2, -18.5, -14, 2.5, -13, 'e'); box(14, 2.2, -18.5, 19, 2.5, -13, 'e');
    for (const sx of [-1, 1]) for (const [x, z] of [[14.1, -13.1], [18.9, -13.1], [14.1, -18.4], [18.9, -18.4]]) box(sx * x - 0.08, 0, z - 0.08, sx * x + 0.08, 4.4, z + 0.08, 'trim');
    stairs(12.4, 13.9, -13 - 5 * 0.6, 1, 5, 'e', 0, 0.6);
    // spawn cover
    mir(15, 0, -1.5, 15.6, 1.4, 1.5, 'b');
    // the hanging container (solid, above the deck: something to hide under)
    box(-3, 7.9, -1.25, 3, 9.6, 1.25, 'c');
  }),
};
