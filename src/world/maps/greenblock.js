import { blocks, shapeKit } from './util.js';

// Greenblock: open, blocky green country. Two dirt paths cross in the middle; grass terraces step up in each
// quarter, a white stone ruin and a scaffold tower (yellow stairs, three floors) sit on the mirror line, and round
// trees and low walls break up the long lanes. A white crenellated wall rings it. Greenblock XL is the same idea
// spread 1.5x wider with more of everything, for bigger lobbies. Mirror-symmetric across x = 0.
function build(S) {
  const W = Math.round(21 * S), P = (v) => v * S;
  const K = shapeKit();
  const leafs = ['#b5d64a', '#86c34b', '#cfe05a'];
  const trees = [[6, 17], [15, -15], [17.5, 7.5], [3, -18], [12, 9], [9, -4.5], [17.5, -8]];
  if (S > 1) trees.push([16, 18], [18.5, -5], [12, -19], [5, 19.5], [19, 12.5], [10, 18.5], [-2.5, -19]);
  trees.forEach(([x, z], i) => K.tree(P(x), P(z), { h: 1.8 + (i % 3) * 0.5, r: 1.0 + (i % 2) * 0.4, leaf: leafs[i % 3], trunk: '#7b5a3c', solid: true }));
  // decorative trees beyond the wall
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; K.tree(Math.cos(a) * (W + 6 + (i % 3) * 3), Math.sin(a) * (W + 6 + (i % 2) * 4), { h: 3 + (i % 3), r: 2 + (i % 2), leaf: leafs[i % 3], m: false }); }

  const B = blocks(({ box, mir, stairs, cage }) => {
    box(-W, -1, -W, W, 0, W, 'ground'); cage(W + 1, W + 1);
    // crenellated border wall
    box(-W - 1, 0, -W - 1, W + 1, 1.8, -W, 'stone'); box(-W - 1, 0, W, W + 1, 1.8, W + 1, 'stone');
    box(-W - 1, 0, -W, -W, 1.8, W, 'stone'); box(W, 0, -W, W + 1, 1.8, W, 'stone');
    for (let t = -W; t < W; t += 1.6) { box(t, 1.8, -W - 1, t + 0.8, 2.5, -W, 'stone'); box(t, 1.8, W, t + 0.8, 2.5, W + 1, 'stone'); box(-W - 1, 1.8, t, -W, 2.5, t + 0.8, 'stone'); box(W, 1.8, t, W + 1, 2.5, t + 0.8, 'stone'); }
    // dirt paths crossing in the middle (paint on the grass)
    box(-W, 0, -1.6, W, 0.02, 1.6, 'dirt'); box(-1.6, 0, -W, 1.6, 0.02, W, 'dirt');
    // grass terraces (1 m and 2 m tiers, 0.5 m steps)
    const terrace = (x0, z0, x1, z1, h, sx, sz, sdir) => { mir(P(x0), 0, P(z0), P(x1), h, P(z1), 'g2'); mir(P(x0), h - 0.08, P(z0), P(x1), h, P(z1), 'g1'); if (sx != null) stairs(P(sx), P(sx) + 1.6, sz, sdir, Math.round(h / 0.5), 'g2', 0, 0.6); };
    terrace(8, -7, 14, 1, 1, 9.5, P(-7) - 2 * 0.6, 1);
    mir(P(10), 1, P(-7), P(14), 2, P(-3), 'g2'); mir(P(10), 1.92, P(-7), P(14), 2, P(-3), 'g1'); stairs(P(10.2), P(10.2) + 1.4, P(-3) + 2 * 0.6, -1, 2, 'g2', 1, 0.6);
    terrace(5, 8, 11, 14, 1, 6.5, P(8) - 2 * 0.6, 1);
    terrace(15, 11, 19, 19, 1.5, 15.5, P(11) - 3 * 0.6, 1);
    // white stone ruin on the mirror line (south): stepped blocks with a doorway
    box(P(-4), 0, P(-14), P(4), 1, P(-10), 'stone'); box(P(-3), 1, P(-13.5), P(3), 2, P(-10.5), 'stone'); box(P(-1.5), 2, P(-13), P(1.5), 3, P(-11), 'stone2');
    stairs(-0.8, 0.8, P(-10) + 2 * 0.6, -1, 2, 'stone', 0, 0.6, false);
    mir(1.2, 0, P(-10) - 0.01, P(4), 0.5, P(-10) + 0.6, 'stone2');
    // scaffold tower on the mirror line (north): dark posts, pale-blue floors, yellow stairs outside
    const tz = P(12);
    for (const [x, z] of [[-2, tz - 2], [2, tz - 2], [-2, tz + 2], [2, tz + 2]]) box(x - 0.15, 0, z - 0.15, x + 0.15, 7.9, z + 0.15, 'post');
    for (const y of [2.5, 5, 7.5]) box(-2, y - 0.25, tz - 2, 2, y, tz + 2, 'glass');
    stairs(-3.4, -2.2, tz - 2 - 2 * 0.6 - 0.6, 1, 5, 'yel', 0, 0.6, false);           // ground -> 2.5 (west side)
    stairs(2.2, 3.4, tz + 2, -1, 5, 'yel', 2.5, 0.6, false);                           // 2.5 -> 5 (east side)
    stairs(-3.4, -2.2, tz - 2 + 0.2, 1, 5, 'yel', 5, 0.6, false);                      // 5 -> 7.5 (west side, upper)
    box(-2, 7.5, tz - 2, 2, 8.4, tz - 1.9, 'post'); box(-2, 7.5, tz + 1.9, 2, 8.4, tz + 2, 'post');
    // low white walls and dirt blocks (cover)
    mir(P(4.5), 0, P(3), P(4.5) + 3, 1.1, P(3) + 0.6, 'stone'); mir(P(4.5), 0, P(-4), P(4.5) + 0.6, 1.1, P(-4) + 3, 'stone');
    mir(P(16), 0, P(-2), P(16) + 1.2, 1.2, P(-2) + 1.2, 'earth'); mir(P(13), 0, P(4.5), P(13) + 1.2, 1.2, P(4.5) + 1.2, 'earth'); mir(P(13), 1.2, P(4.5), P(13) + 1.2, 2.4, P(4.5) + 1.2, 'g2');
    mir(P(7), 0, P(-14), P(7) + 2.4, 1.2, P(-14) + 1.2, 'earth');
    // spawn plaza: cream slab and a low wall
    mir(W - 6, 0, -5, W, 0.02, 5, 'cream'); mir(W - 6.5, 0, -2, W - 5.9, 1.3, 2, 'stone');
    if (S > 1) {
      // XL: a yellow arched bridge over the east-west path, a second ruin, one more terrace, extra cover
      const ax = P(10);
      stairs(ax, ax + 1.6, -1.8 - 6 * 0.6, 1, 6, 'yel', 0, 0.6); stairs(ax, ax + 1.6, 1.8 + 6 * 0.6, -1, 6, 'yel', 0, 0.6);
      mir(ax, 2.4, -1.8, ax + 1.6, 3.0, 1.8, 'yel');
      mir(P(17), 0, P(-19.5), P(20), 1, P(-14.5), 'g2'); mir(P(17), 0.92, P(-19.5), P(20), 1, P(-14.5), 'g1'); stairs(P(17.5), P(17.5) + 1.6, P(-14.5) + 2 * 0.6, -1, 2, 'g2', 0, 0.6);
      box(-3, 0, P(-19.5), 3, 1.5, P(-16.5), 'stone'); box(-2, 1.5, P(-19), 2, 3, P(-17), 'stone2');
      mir(P(18.5), 0, P(9), P(18.5) + 3, 1.1, P(9) + 0.6, 'stone'); mir(P(20), 0, P(-6), P(20) + 1.2, 1.2, P(-6) + 1.2, 'earth');
    }
  });
  return { blocks: B, shapes: K.S, W };
}

const base = {
  palette: { ground: '#7cc35a', g1: '#86cc5e', g2: '#5fa94a', stone: '#e9e7df', stone2: '#cfcac0', dirt: '#9a6b45', earth: '#a8794e', post: '#2f3440', glass: '#bfe3f2', yel: '#f2c230', cream: '#efe6cf' },
  surfaces: { ground: 'grass', g1: 'grass', g2: 'plain', stone: 'plain', stone2: 'plain', dirt: 'plain', earth: 'plain', post: 'steel', glass: 'plain', yel: 'plain', cream: 'plain' },
  env: { sky: ['#4a9de8', '#a3d3f7', '#f0f9ff'], fog: 0xe2f2ff, fogNear: 70, fogFar: 220, sun: 3.3 },
};
const spawnsFor = (W) => ({
  teamSpawns: [
    [{ x: -(W - 3), z: 0, yaw: -Math.PI / 2 }, { x: -(W - 3), z: -3.5, yaw: -Math.PI / 2 }, { x: -(W - 3), z: 3.5, yaw: -Math.PI / 2 }],
    [{ x: W - 3, z: 0, yaw: Math.PI / 2 }, { x: W - 3, z: 3.5, yaw: Math.PI / 2 }, { x: W - 3, z: -3.5, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -(W - 3), z: 0, yaw: -Math.PI / 2 }, { x: W - 3, z: 0, yaw: Math.PI / 2 }, { x: -(W - 3), z: -(W - 1.5), yaw: -Math.PI * 0.75 }, { x: W - 3, z: W - 1.5, yaw: Math.PI * 0.25 },
    { x: -(W - 3), z: W - 1.5, yaw: -Math.PI * 0.25 }, { x: W - 3, z: -(W - 1.5), yaw: Math.PI * 0.75 }, { x: 9, z: W - 4, yaw: 0 }, { x: -9, z: -(W - 4), yaw: Math.PI },
  ],
});
const g1 = build(1), g2 = build(1.5);
export const GREENBLOCK = { id: 'greenblock', name: 'Greenblock', size: 2 * g1.W + 4, groundSize: 2 * g1.W + 70, ...base, ...spawnsFor(g1.W), blocks: g1.blocks, shapes: g1.shapes };
export const GREENBLOCK_XL = { id: 'greenblockxl', name: 'Greenblock XL', size: 2 * g2.W + 4, groundSize: 2 * g2.W + 70, ...base, ...spawnsFor(g2.W), blocks: g2.blocks, shapes: g2.shapes };
