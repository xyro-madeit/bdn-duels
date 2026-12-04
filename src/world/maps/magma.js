import { shapeKit } from './util.js';

// Magma Spires: hexagonal basalt columns standing in a lava lake. A tall cluster of spires blocks the middle;
// around it the columns step up and down in 0.5 m stages, with open lava where columns are missing and a few tall
// perches you have to jump to. Three rows (the middle and the two flanks) are always complete, so every part of the
// map connects. Lava eliminates. Mirror-symmetric across x = 0.
const R = 1.5, AP = R * 0.866, DX = AP * 2, DZ = R * 1.5, BASE = -3;
const K = shapeKit();
const hash = (a, b, s = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const tone = (a, b) => (hash(a, b, 9) < 0.5 ? 'c' : 'd');
for (let j = -7; j <= 7; j++) {
  const odd = Math.abs(j) % 2 === 1;
  for (let i = 0; i <= 8; i++) {
    const x = DX * (i + (odd ? 0.5 : 0)), z = DZ * j, ax = x;
    if (ax > 21) continue;
    const key = Math.round(ax * 10), lane = j === 0 || Math.abs(j) === 4;
    let top;
    if (ax < 3 && Math.abs(z) < 3) top = 12 + hash(key, j) * 4;                          // central spires
    else if (ax >= 15.5 && Math.abs(z) <= 5) top = 0.5;                                     // spawn plateau
    else if (!lane && hash(key, j, 1) < 0.3) continue;                                     // lava gap
    else if (!lane && hash(key, j, 2) < 0.12) top = 2.5;                                    // perch
    else top = 0.5 + 0.5 * Math.floor(hash(key, j, 3) * 3);                                // 0.5 / 1 / 1.5
    if (Math.abs(j) === 7 && hash(key, j, 4) < 0.5) top = 5 + hash(key, j, 5) * 5;          // ragged outer edge
    K.hex(x, z, { y: BASE, h: top - BASE, r: R, color: tone(key, j) });
  }
}
// scattered columns out in the lava (scenery)
for (let n = 0; n < 40; n++) {
  const a = hash(n, 1, 6) * Math.PI * 2, d = 25 + hash(n, 2, 6) * 22;
  K.add({ g: 'cyl', sides: 6, p: [Math.cos(a) * d, BASE, Math.sin(a) * d], r: 0.8 + hash(n, 3, 6) * 1.8, h: 2 + hash(n, 4, 6) * 14, color: tone(n, 7) });
}
// spawns on the plateau: its middle column and the ones two rows either side
const team = (sx) => [0, -2, 2].map((j) => ({ x: sx * DX * 7, y: 0.5, z: DZ * j, yaw: sx > 0 ? Math.PI / 2 : -Math.PI / 2 }));

export const MAGMA = {
  id: 'magma', name: 'Magma Spires', size: 46, noGround: true, killY: -8,
  bounds: { x0: -21.5, x1: 21.5, z0: -16.5, z1: 16.5 },
  liquid: { kind: 'lava', y: -1 },
  palette: { c: '#2b2c32', d: '#36373e' },
  env: { sky: ['#2b0c06', '#7a2408', '#ff8c2e'], fog: 0xa8401a, fogNear: 30, fogFar: 120, sun: 2.4, sunColor: 0xffb070, hemi: 1.5, hemiSky: 0xffa060, hemiGround: 0xff5a10 },
  teamSpawns: [team(-1), team(1)],
  ffaSpawns: [...team(-1), ...team(1), { x: 0, y: 1.5, z: DZ * 4, yaw: 0 }, { x: 0, y: 1.5, z: -DZ * 4, yaw: Math.PI }],
  shapes: K.S,
  blocks: [],
};
