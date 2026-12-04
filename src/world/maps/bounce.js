import { blocks, shapeKit, stairHints } from './util.js';

// Bounce Bay: an inflatable play arena floating on the sea. A bumper wall rings it; a trampoline in the middle
// (guarded by four inflatable towers) throws you high over the field; humps, arches and two slide platforms per side
// give cover and height. Two water channels cut each half (jump them or use the arches). Water eliminates.
// Mirror-symmetric across x = 0.
const X = 19, Z = 15, SEA = -0.7;
const K = shapeKit();
// towers round the trampoline: blue tube, red cone roof, little flag
for (const [x, z] of [[4.2, 4.2], [4.2, -4.2]]) {
  K.mirS({ g: 'cyl', p: [x, 0, z], r: 0.85, h: 4.6, color: 'tb', sides: 14, gloss: true, solid: true });
  K.mirS({ g: 'cone', p: [x, 4.6, z], r: 1.05, h: 1.6, color: 'tr', sides: 14, gloss: true });
  K.mirS({ g: 'cyl', p: [x, 6.2, z], r: 0.04, h: 1.1, color: '#eeeeee', sides: 4 });
  K.mirS({ g: 'cone', p: [x + 0.32, 6.95, z], r: 0.2, h: 0.62, color: 'tr', sides: 3, rot: [0, 0, -Math.PI / 2] });
}
// palm islands out at sea (scenery)
for (const [x, z, n] of [[27, 9, 2], [25, -14, 3], [31, -2, 1], [8, 24, 2], [-6, -25, 2]]) {
  K.mirS({ g: 'cyl', p: [x, SEA - 0.6, z], r: 2.4, h: 0.9, color: 'sand', sides: 10 });
  for (let i = 0; i < n; i++) K.palm(x + i * 1.1 - 0.5, z + (i % 2) * 0.9, { y: SEA + 0.3, h: 4.2 + i * 0.8, dir: 0.6 + i * 1.7, m: true });
}

export const BOUNCE = {
  id: 'bounce', name: 'Bounce Bay', size: 52, noGround: true, killY: -6,
  bounds: { x0: -X, x1: X, z0: -Z, z1: Z },
  liquid: { kind: 'water', y: SEA, color: '#36a6d6' },
  pads: [{ x: 0, z: 0, r: 1.7, y: 0.05, vy: 15.5 }],
  palette: { f1: '#2e7be0', f2: '#f6c42e', f3: '#3fbf4c', f4: '#e8473b', wall: '#e8473b', wall2: '#f6c42e', g: '#3fbf4c', y: '#f6c42e', r: '#e8473b', bl: '#2e7be0',
    mat: '#2b2e35', tb: '#2e6fe0', tr: '#e3423a', sand: '#efd9a0' },
  surfaces: { f1: 'soft', f2: 'soft', f3: 'soft', f4: 'soft', wall: 'soft', wall2: 'soft', g: 'soft', y: 'soft', r: 'soft', bl: 'soft', mat: 'plain' },
  env: { sky: ['#3d9cf0', '#9fd3fb', '#f2fbff'], fog: 0xd8f0ff, fogNear: 60, fogFar: 190, sun: 3.4 },
  teamSpawns: [
    [{ x: -17, z: 0, yaw: -Math.PI / 2 }, { x: -17, z: -4, yaw: -Math.PI / 2 }, { x: -17, z: 4, yaw: -Math.PI / 2 }],
    [{ x: 17, z: 0, yaw: Math.PI / 2 }, { x: 17, z: 4, yaw: Math.PI / 2 }, { x: 17, z: -4, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -17, z: 0, yaw: -Math.PI / 2 }, { x: 17, z: 0, yaw: Math.PI / 2 }, { x: -15.3, y: 2, z: -11.2, yaw: -Math.PI * 0.75 }, { x: 15.3, y: 2, z: 11.2, yaw: Math.PI * 0.25 },
    { x: -9, z: 12.5, yaw: 0 }, { x: 9, z: -12.5, yaw: Math.PI }, { x: 0, z: 9, yaw: 0 }, { x: 0, z: -9, yaw: Math.PI },
  ],
  shapes: K.S,
  navHints: [...stairHints(16, 10 - 4 * 0.6, 1, 4, 0.6), ...stairHints(16, -10 + 4 * 0.6, -1, 4, 0.6)],
  blocks: blocks(({ box, mir, stairs }) => {
    // floor: 3.8 m inflatable tiles in a four-colour patchwork, with two water channels in each half
    const cols = ['f1', 'f2', 'f3', 'f4'];
    const channel = (cx, cz) => (cx === 2 && (cz === -3 || cz === 2)); // tile coords (per half) left as open water
    for (let cx = 0; cx < 5; cx++) for (let cz = -4; cz < 4; cz++) {
      if (channel(cx, cz)) continue;
      const x0 = cx * 3.8, z0 = cz * 3.8, k = cols[(cx + cz + 8) % 4];
      mir(x0 + 0.02, -0.6, z0 + 0.02, Math.min(X, x0 + 3.8) - 0.02, 0, z0 + 3.78, k);
    }
    // bumper wall all the way round
    const seg = 4;
    for (let x = -X; x < X; x += seg) { const k = Math.round((x + X) / seg) % 2 ? 'wall' : 'wall2'; box(x, -0.6, -Z - 1.2, x + seg, 1.5, -Z, k); box(x, -0.6, Z, x + seg, 1.5, Z + 1.2, k); }
    for (let z = -Z; z < Z; z += seg) { const k = Math.round((z + Z) / seg) % 2 ? 'wall2' : 'wall'; box(-X - 1.2, -0.6, z, -X, 1.5, Math.min(Z, z + seg), k); box(X, -0.6, z, X + 1.2, 1.5, Math.min(Z, z + seg), k); }
    // trampoline: blue frame round a dark mat
    box(-1.9, 0, -1.9, 1.9, 0.05, 1.9, 'mat');
    box(-2.6, 0, -2.6, 2.6, 0.45, -1.9, 'bl'); box(-2.6, 0, 1.9, 2.6, 0.45, 2.6, 'bl');
    box(-2.6, 0, -1.9, -1.9, 0.45, 1.9, 'bl'); box(1.9, 0, -1.9, 2.6, 0.45, 1.9, 'bl');
    // arches over the water channels, each with an inflatable bridge across the middle (or jump the gap)
    const arch = (z, k) => {
      mir(7.0, 0, z - 0.3, 7.6, 2.4, z + 0.3, k); mir(11.4, 0, z - 0.3, 12.0, 2.4, z + 0.3, k); mir(7.0, 2.0, z - 0.4, 12.0, 2.8, z + 0.4, k);
      mir(7.6, -0.6, z - 0.6, 11.4, 0, z + 0.6, k);
    };
    arch(-9.5, 'y'); arch(9.5, 'g');
    // humps (crouch cover)
    mir(5.5, 0, -1.2, 7.3, 1.1, 1.2, 'g'); mir(13, 0, -6, 14.4, 1.3, -3.6, 'r'); mir(13, 0, 3.6, 14.4, 1.3, 6, 'y');
    mir(1.2, 0, 9.4, 3.6, 1.1, 10.8, 'r'); mir(1.2, 0, -10.8, 3.6, 1.1, -9.4, 'bl');
    // slide platforms: 2 m deck, steps up one side, red slide steps down the other
    mir(14.4, 0, 10, 17.6, 2, 13.2, 'y'); stairs(14.6, 17.4, 10 - 4 * 0.6, 1, 4, 'g', 0, 0.6);
    mir(14.4, 0, -13.2, 17.6, 2, -10, 'y'); stairs(14.6, 17.4, -10 + 4 * 0.6, -1, 4, 'r', 0, 0.6);
    mir(16.2, 2, 12.4, 17.6, 2.9, 13.2, 'r'); mir(16.2, 2, -13.2, 17.6, 2.9, -12.4, 'r');
    // spawn cover
    mir(14.2, 0, -1.6, 15, 1.4, 1.6, 'bl');
  }),
};
