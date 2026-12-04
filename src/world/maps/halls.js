import { blocks } from './util.js';

// Yellow Halls: an enclosed maze of wallpapered pillars and wall stubs under a low ceiling with glowing panels.
// Mirror-symmetric across x = 0 (spawns at x = ±17). Sightlines rarely run longer than ~12 m: every lane is
// broken by a pillar or a wall stub, and two low platforms in each half give a small height edge.
const W = 21, CEIL = 4.2;
export const HALLS = {
  id: 'halls', name: 'Yellow Halls', size: 44,
  palette: { ground: '#75653a', wall: '#c9ad58', trim: '#b39647', a: '#d7bd66', b: '#a88c3e', ceil: '#b9a66a', glow: '#fff4c8' },
  surfaces: { ground: 'carpet', wall: 'wallpaper', a: 'wallpaper', b: 'plain', trim: 'plain', ceil: 'ceiling', glow: 'glow' },
  env: { sky: ['#2a2410', '#3a3218', '#4a4020'], fog: 0x5c4f22, fogNear: 14, fogFar: 52, sun: 0.35, sunColor: 0xfff0c0, hemi: 2.4, hemiSky: 0xfff2c4, hemiGround: 0x9a8040, shadows: false },
  teamSpawns: [
    [{ x: -17, z: 0, yaw: -Math.PI / 2 }, { x: -17, z: -5, yaw: -Math.PI / 2 }, { x: -17, z: 5, yaw: -Math.PI / 2 }],
    [{ x: 17, z: 0, yaw: Math.PI / 2 }, { x: 17, z: 5, yaw: Math.PI / 2 }, { x: 17, z: -5, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -17, z: 0, yaw: -Math.PI / 2 }, { x: 17, z: 0, yaw: Math.PI / 2 }, { x: -17, z: -17, yaw: -Math.PI * 0.75 }, { x: 17, z: 17, yaw: Math.PI * 0.25 },
    { x: -7, z: 17, yaw: 0 }, { x: 7, z: -17, yaw: Math.PI }, { x: 0, z: -6, yaw: Math.PI }, { x: 0, z: 6, yaw: 0 },
  ],
  blocks: blocks(({ box, mir, stairs }) => {
    box(-W, -1, -W, W, 0, W, 'ground');
    // outer walls up to the ceiling, and the ceiling itself (solid: no climbing out)
    box(-W - 1, 0, -W - 1, W + 1, CEIL, -W, 'wall'); box(-W - 1, 0, W, W + 1, CEIL, W + 1, 'wall');
    box(-W - 1, 0, -W, -W, CEIL, W, 'wall'); box(W, 0, -W, W + 1, CEIL, W, 'wall');
    box(-W - 1, CEIL, -W - 1, W + 1, CEIL + 0.4, W + 1, 'ceil');
    // pillars with a plinth: 1.7 m square shafts on a 2.2 m, 0.35 m tall base
    const pillar = (x, z) => { mir(x - 0.85, 0, z - 0.85, x + 0.85, CEIL, z + 0.85, 'a'); mir(x - 1.1, 0, z - 1.1, x + 1.1, 0.35, z + 1.1, 'trim'); };
    for (const z of [-15, -9, -3, 3, 9, 15]) for (const x of [4, 10, 16]) if (!(x === 16 && Math.abs(z) === 3)) pillar(x, z);
    // centre column pillars (on the mirror line: one each)
    for (const z of [-12, 12]) { box(-0.85, 0, z - 0.85, 0.85, CEIL, z + 0.85, 'a'); box(-1.1, 0, z - 1.1, 1.1, 0.35, z + 1.1, 'trim'); }
    // wall stubs between pillars: they turn the grid into short corridors and blind corners
    const wx = (x0, x1, z) => mir(x0, 0, z - 0.2, x1, CEIL, z + 0.2, 'wall');   // along x
    const wz = (x, z0, z1) => mir(x - 0.2, 0, z0, x + 0.2, CEIL, z1, 'wall');   // along z
    wx(4.85, 9.15, -9); wx(10.85, 15.15, 9); wx(4.85, 9.15, 15); wx(10.85, 15.15, -15);
    wz(4, 9.85, 14.15); wz(16, -14.15, -9.85); wz(10, -2.15, 2.15); wz(4, -8.15, -3.85);
    wx(16.85, 19, -9); wx(16.85, 19, 9);
    // half-height walls (crouch cover) and doorway lintels
    mir(6, 0, 4.8, 8.4, 1.1, 5.2, 'b'); mir(12, 0, -5.2, 14.4, 1.1, -4.8, 'b');
    mir(1.6, 0, -0.2, 2.6, 1.1, 0.2, 'b');
    wx(0.85, 3.15, 12); wx(0.85, 3.15, -12);
    // low platforms (1 m) with two 0.5 m steps
    mir(6.2, 0, -1.4, 8.6, 1, 1.4, 'b'); stairs(6.6, 8.2, 2.6, -1, 2, 'b', 0, 0.6);
    mir(12, 0, 11.6, 14.4, 1, 13.8, 'b'); stairs(12.4, 14, 10.4, 1, 2, 'b', 0, 0.6);
    // ceiling light panels (glow) between the pillars
    for (const z of [-12, -6, 0, 6, 12]) for (const x of [7, 13]) mir(x - 1.1, CEIL - 0.06, z - 1.1, x + 1.1, CEIL, z + 1.1, 'glow');
    for (const z of [-6, 6, 0]) box(-1.1, CEIL - 0.06, z - 1.1, 1.1, CEIL, z + 1.1, 'glow');
    mir(17.5, CEIL - 0.06, -1.1, 19.7, CEIL, 1.1, 'glow');
  }),
};
