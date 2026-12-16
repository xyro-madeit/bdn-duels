import { blocks, stairHints } from './util.js';
import { detailKit } from './detail.js';

// Dust Quarry: a sunken sandstone pit for long shots. Built in two passes:
//  1. greybox (the blocks: what you stand on and hide behind): the pit floor, raised terraces north and south with
//     stairs, two timber sniper towers east and west joined by an ore bridge across the middle (on trestles), mine
//     shacks on the terraces, boulders and ore crates in the pit.
//  2. dressing (details: drawn over the greybox, not solid): cross-braced trestles, tower bracing and roofs, bridge
//     rails and planks, sandbag lines on the terrace edges, rock piles along the cliffs, lamp posts, rails and a cart.
// Mirror-symmetric across x = 0 (and the terraces across z = 0). The flag sits in the middle, under the bridge.
const W = 31, D = 23; // inner half-size of the cliff ring

const B = blocks(({ box, mir, stairs, cage }) => {
  box(-W - 6, -1, -D - 6, W + 6, 0, D + 6, 'ground');
  // cliffs: stepped rock walls round the pit (the step heights wander so it reads as rock, not a wall)
  // (each segment sits a little in or out, with a ledge part-way up and a set-back cap, so the face isn't flat)
  for (let i = 0; i < 9; i++) {
    const x0 = -W - 4 + i * 8, h = 10 + ((i * 7) % 5), o = ((i * 5) % 3) * 0.35, l = 3.5 + ((i * 3) % 4);
    box(x0, 0, D + o, x0 + 8, h, D + 4, 'cliff'); box(x0, 0, -D - 4, x0 + 8, h - 1, -D - o, 'cliff');
    box(x0 + 0.6, l, D + o - 0.5, x0 + 7.4, l + 0.7, D + o, 'cliff'); box(x0 + 0.6, l + 1, -D - o, x0 + 7.4, l + 1.7, -D - o + 0.5, 'cliff');
    box(x0 + 1, h, D + 1.2, x0 + 7, h + 1.6, D + 4, 'cliff'); box(x0 + 1, h - 1, -D - 4, x0 + 7, h + 0.8, -D - 1.2, 'cliff');
  }
  for (let i = 0; i < 6; i++) {
    const z0 = -D + i * (2 * D / 6), h = 11 + ((i * 5) % 4), o = ((i * 7) % 3) * 0.35, l = 4 + ((i * 5) % 3);
    mir(W + o, 0, z0, W + 4, h, z0 + 2 * D / 6, 'cliff');
    mir(W + o - 0.5, l, z0 + 0.6, W + o, l + 0.7, z0 + 2 * D / 6 - 0.6, 'cliff');
    mir(W + 1.2, h, z0 + 1, W + 4, h + 1.4, z0 + 2 * D / 6 - 1, 'cliff');
  }
  cage(W + 0.2, D + 0.2, 40);
  // terraces (walk on y = 3) with a wide stair in the middle and one each side
  box(-W, 0, 14, W, 3, D, 'rock'); box(-W, 0, -D, W, 3, -14, 'rock');
  box(-W, 3, 14, W, 3.15, 14.5, 'trim'); box(-W, 3, -14.5, W, 3.15, -14, 'trim'); // worn lip on the edge
  stairs(-3, 3, 9.2, +1, 6, 'step', 0, 0.8, false); stairs(-3, 3, -9.2, -1, 6, 'step', 0, 0.8, false);
  stairs(18, 21, 9.2, +1, 6, 'step'); stairs(18, 21, -9.2, -1, 6, 'step');
  // low walls on the terrace edges (cover for the terrace snipers), gaps at the stairs
  for (const z of [14.5, -15.1]) { mir(3.6, 3, z, 17.4, 3.95, z + 0.6, 'trim'); mir(21.6, 3, z, W, 3.95, z + 0.6, 'trim'); }
  // mine shacks on the terraces: walls with a door and windows to the pit, roof slab
  for (const sz of [1, -1]) {
    const zf = sz * 17, zb = sz * 21.5;
    mir(8, 3, Math.min(zb, zb + sz * 0.3), 12.5, 7, Math.max(zb, zb + sz * 0.3), 'plank');        // back wall
    mir(8, 3, Math.min(zf, zb), 8.3, 7, Math.max(zf, zb), 'plank'); mir(12.2, 3, Math.min(zf, zb), 12.5, 7, Math.max(zf, zb), 'plank'); // sides
    const fz0 = Math.min(zf, zf + sz * 0.3), fz1 = Math.max(zf, zf + sz * 0.3);
    mir(8, 3, fz0, 9.2, 7, fz1, 'plank'); mir(11, 3, fz0, 12.5, 7, fz1, 'plank');                // door posts
    mir(9.2, 6, fz0, 11, 7, fz1, 'plank');                                                      // over the door
    mir(7.7, 7, Math.min(zf, zb) - 0.4, 12.8, 7.3, Math.max(zf, zb) + 0.4, 'roof');           // roof
  }
  // the towers (platform y = 5, roof y = 8.4) and their stairs
  mir(23, 4.6, -2, 27.5, 5, 2, 'deck');
  for (const [x, z] of [[23, -2], [27.1, -2], [23, 1.6], [27.1, 1.6]]) mir(x, 0, z, x + 0.4, 8.4, z + 0.4, 'post');
  mir(27.1, 5, -1.6, 27.5, 6, 1.6, 'plank'); mir(23.4, 5, 1.6, 27.1, 6, 2, 'plank'); // parapet (west side and the back)
  mir(22.6, 8.4, -2.4, 27.9, 8.7, 2.4, 'roof');
  stairs(24.5, 27.1, -10, +1, 10, 'step');
  // the ore bridge across the pit (deck y = 5) on trestles, with waist-high rails
  box(-23, 4.6, -1.2, 23, 5, 1.2, 'deck');
  for (const z of [-1.35, 1.2]) box(-23, 5, z, 23, 5.95, z + 0.15, 'rail');
  for (const x of [8, 16]) for (const z of [-1.1, 0.7]) mir(x - 0.2, 0, z, x + 0.2, 4.6, z + 0.4, 'post');
  // pit cover: boulders and ore crates
  mir(9, 0, 4, 13, 2.2, 7, 'boulder'); mir(9, 0, -7, 13, 2.2, -4, 'boulder');
  mir(3.5, 0, 6.5, 6, 1.5, 8.5, 'boulder'); mir(3.5, 0, -8.5, 6, 1.5, -6.5, 'boulder');
  mir(17, 0, 5, 18.6, 1.6, 6.6, 'crate'); mir(17, 0, -6.6, 18.6, 1.6, -5, 'crate'); mir(17.3, 1.6, 5.3, 18.3, 2.6, 6.3, 'crate');
  mir(13, 0, -0.8, 14.4, 1.4, 0.6, 'crate');
  mir(25, 0, 7, 27.5, 1.2, 9, 'crate'); mir(25, 0, -16, 28, 1.4, -14.6, 'crate');
  // (invisible: the sandbag line by each tower and the parked ore cart are solid)
  mir(21.65, 0, -4, 22.35, 0.6, 4, 'ground');
  box(-21.1, 0, 5, -18.9, 1.3, 7, 'ground');
});

// ---- dressing
const K = detailKit(11);
const mirX = (fn) => { fn(1); fn(-1); };
// trestles: X-braces between each pair of posts, a cap beam under the deck
for (const x of [8, 16]) mirX((s) => {
  const X = s * x;
  K.beam([X, 0.4, -0.9], [X, 4.4, 0.9], 0.14, 0.14, 'wood', '#6d4a2c'); K.beam([X, 0.4, 0.9], [X, 4.4, -0.9], 0.14, 0.14, 'wood', '#6d4a2c');
  K.beam([X, 4.45, -1.5], [X, 4.45, 1.5], 0.26, 0.26, 'wood', '#5c3d24');
});
// bridge: planks across the deck, rail posts every 2 m, ore-cart rails along it
for (let x = -22.6; x <= 22.6; x += 0.62) K.box(x - 0.27, 5, -1.18, x + 0.27, 5.05, 1.18, 'wood', '#9b7048', 0.02);
for (let x = -22; x <= 22; x += 2) for (const z of [-1.28, 1.28]) K.beam([x, 5, z], [x, 5.95, z], 0.1, 0.1, 'wood', '#6d4a2c');
for (const z of [-0.45, 0.45]) K.beam([-23, 5.08, z], [23, 5.08, z], 0.08, 0.06, 'steel', '#6f747b', 0.01);
// towers: diagonal bracing on the open sides, roof ridge, a hanging lantern
mirX((s) => {
  const x0 = s * 23.2, x1 = s * 27.3;
  K.beam([x0, 0.3, -1.8], [x0, 4.5, 1.8], 0.14, 0.14, 'wood', '#6d4a2c'); K.beam([x1, 0.3, 1.8], [x1, 4.5, -1.8], 0.14, 0.14, 'wood', '#6d4a2c');
  K.beam([s * 23.2, 0.3, 1.8], [s * 27.3, 4.5, 1.8], 0.14, 0.14, 'wood', '#6d4a2c');
  K.extrude([[-2.7, 0], [2.7, 0], [0, 0.9]], 5.2, s * 25.25, 8.7, 0, 0, 'wood', '#7a3b2a', 0.02);
  K.lathe([[0, 0], [0.12, 0.02], [0.14, 0.18], [0.1, 0.3], [0, 0.32]], s * 25.2, 7.6, 0, 'glow', '#ffcf7a', 10);
  K.beam([s * 25.2, 7.92, 0], [s * 25.2, 8.4, 0], 0.02, 0.02, 'steel', '#2d3238', 0);
});
// shacks: plank battens, gable over the roof, a lamp by the door
for (const sz of [1, -1]) mirX((s) => {
  for (let x = 8.2; x <= 12.4; x += 0.7) K.beam([s * x, 3, sz * 16.95], [s * x, 7, sz * 16.95], 0.08, 0.05, 'wood', '#5c3d24', 0.01);
  K.extrude([[-2.6, 0], [2.6, 0], [0, 1.1]], 5.4, s * 10.25, 7.3, sz * 19.25, Math.PI / 2, 'wood', '#7a3b2a', 0.02);
  K.lamp(s * 13.6, 3, sz * 16.4, 3.4);
});
// sandbags along the terrace edges (in front of the low walls), and round the tower feet
for (const sz of [1, -1]) mirX((s) => { K.sandbags([s * 5, sz * 13.9], [s * 16, sz * 13.9], 0); K.sandbags([s * 23, sz * 13.9], [s * 29.5, sz * 13.9], 0); });
mirX((s) => K.sandbags([s * 22, -4], [s * 22, 4], 0, '#a8916a', 2));
// rock piles along the cliff feet and round the boulders
for (let i = 0; i < 26; i++) {
  const side = i % 4, t = K.rnd() * 2 - 1, r = side < 2 ? 0.6 + K.rnd() * 1.4 : 0.5 + K.rnd() * 0.7;
  const [x, z] = side === 0 ? [t * (W - 2), D - 0.4] : side === 1 ? [t * (W - 2), -D + 0.4] : side === 2 ? [W - 0.4, t * (D - 9)] : [-W + 0.4, t * (D - 9)];
  K.rock(x, side < 2 ? 3 : 0, z, r, { color: '#a8865e', sy: 0.6, kind: 'sandstone' });
}
// boulders crowning the cliff tops
for (let i = 0; i < 18; i++) {
  const t = (i + 0.5) / 18, x = -W - 3 + t * (2 * W + 6), seg = Math.min(8, Math.floor((x + W + 4) / 8)), h = 10 + ((seg * 7) % 5), north = i % 2 === 1;
  K.rock(x, north ? h + 1.6 : h - 0.2, north ? D + 2.6 : -D - 2.6, 1.2 + K.rnd() * 1.2, { color: '#b9906a', sy: 0.55, kind: 'sandstone', rough: 0.35 });
}
mirX((s) => { for (const [x, z, r] of [[11, 5.5, 1.5], [10, -5.5, 1.3], [4.7, 7.5, 1.0], [4.7, -7.5, 0.9], [14, 7.4, 0.6], [12.6, -7.6, 0.7]]) K.rock(s * x, 0, z, r, { color: '#b08d64', sy: 0.75, kind: 'sandstone' }); });
// ore crates: lids and corner straps
mirX((s) => { for (const [x0, y0, z0, x1, y1, z1] of [[17, 0, 5, 18.6, 1.6, 6.6], [17, 0, -6.6, 18.6, 1.6, -5], [13, 0, -0.8, 14.4, 1.4, 0.6]]) {
  K.box(s > 0 ? x0 - 0.04 : -x1 - 0.04, y1 - 0.02, z0 - 0.04, s > 0 ? x1 + 0.04 : -x0 + 0.04, y1 + 0.08, z1 + 0.04, 'wood', '#6d4a2c', 0.03);
  for (const zz of [z0 + 0.15, z1 - 0.15]) K.beam([s * x0 - s * 0.02, (y0 + y1) / 2, zz], [s * x1 + s * 0.02, (y0 + y1) / 2, zz], 0.06, y1 - y0 + 0.02, 'steel', '#4a4f56', 0.01);
} });
// mine rails across the pit floor (north-south), with sleepers, and a parked ore cart
for (const x of [-20.6, -19.4]) K.beam([x, 0.06, -8.6], [x, 0.06, 8.6], 0.08, 0.08, 'steel', '#6f747b', 0.01);
for (let z = -8.4; z <= 8.4; z += 0.9) K.box(-21, 0, z - 0.12, -19, 0.06, z + 0.12, 'wood', '#5c3d24', 0.01);
K.box(-21.1, 0.25, 5, -18.9, 1.3, 7, 'steel', '#7b4a2a', 0.08);
for (const [x, z] of [[-20.6, 5.4], [-19.4, 5.4], [-20.6, 6.6], [-19.4, 6.6]]) K.lathe([[0, 0], [0.22, 0], [0.22, 0.08], [0.06, 0.1], [0, 0.1]], x, 0.22, z, 'steel', '#2d3238', 12);
K.rock(-20, 1.1, 6, 0.55, { color: '#6b5f55', sy: 0.5 }); K.rock(-19.6, 1.15, 5.6, 0.4, { color: '#5a4f47', sy: 0.5 });
// lamp posts in the pit
mirX((s) => { K.lamp(s * 6, 0, 11.5, 4.2); K.lamp(s * 6, 0, -11.5, 4.2); });

export const QUARRY = {
  id: 'quarry', name: 'Dust Quarry', size: 64, bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -D + 0.5, z1: D - 0.5 },
  palette: { ground: '#d8b98a', cliff: '#c4956a', rock: '#c9a173', trim: '#b38b62', step: '#bf9a70', plank: '#a7774c', post: '#6d4a2c', roof: '#8e4a33', deck: '#9b7048', rail: '#6d4a2c', boulder: '#b28c63', crate: '#a8783f' },
  surfaces: { ground: 'sand', cliff: 'sandstone', rock: 'sandstone', trim: 'sandstone', step: 'concrete', plank: 'wood', post: 'wood', roof: 'wood', deck: 'wood', rail: 'wood', boulder: 'sandstone', crate: 'wood' },
  round: { cliff: 0.3, rock: 0.25, trim: 0.06, boulder: 0.7, crate: 0.06, step: 0.05, deck: 0.04, plank: 0.03, roof: 0.05 },
  env: { sky: ['#4f8fd0', '#a9c9e4', '#f4dcb8'], fog: 0xe8d3b4, fogNear: 70, fogFar: 200, sun: 3.6, sunColor: 0xfff0d6, hemiGround: 0xa68a66, sunPos: [24, 34, 12] },
  flag: { x: 0, y: 0, z: 0 },
  teamSpawns: [
    [{ x: -28.5, y: 0, z: 5, yaw: -Math.PI / 2 }, { x: -28.5, y: 0, z: 8, yaw: -Math.PI / 2 }, { x: -26, y: 0, z: 11, yaw: -Math.PI / 2 }],
    [{ x: 28.5, y: 0, z: -5, yaw: Math.PI / 2 }, { x: 28.5, y: 0, z: -8, yaw: Math.PI / 2 }, { x: 26, y: 0, z: -11, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -28, y: 3, z: 19, yaw: -Math.PI * 0.75 }, { x: 28, y: 3, z: -19, yaw: Math.PI * 0.25 }, { x: 28, y: 3, z: 19, yaw: Math.PI * 0.75 }, { x: -28, y: 3, z: -19, yaw: -Math.PI * 0.25 },
    { x: 0, y: 3, z: 20, yaw: 0 }, { x: 0, y: 3, z: -20, yaw: Math.PI }, { x: -28.5, y: 0, z: 6, yaw: -Math.PI / 2 }, { x: 28.5, y: 0, z: -6, yaw: Math.PI / 2 },
    { x: -14, y: 0, z: 10, yaw: -Math.PI / 2 }, { x: 14, y: 0, z: -10, yaw: Math.PI / 2 },
  ],
  navHints: [...stairHints(1.5, 9.2, 1, 6, 0.8, 0, false), ...stairHints(-1.5, 9.2, 1, 6, 0.8, 0, false), ...stairHints(1.5, -9.2, -1, 6, 0.8, 0, false), ...stairHints(-1.5, -9.2, -1, 6, 0.8, 0, false),
    ...stairHints(19.5, 9.2, 1, 6), ...stairHints(19.5, -9.2, -1, 6), ...stairHints(25.8, -10, 1, 10)],
  blocks: B,
  details: K.P,
};
