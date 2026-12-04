import { blocks, shapeKit } from './util.js';

// Harbor: a concrete quay between two warehouses (the spawns). Rows of containers make long east-west lanes for
// long angles, with crates, barrels and cones as close cover; a pier juts into the water on the north edge under a
// gantry crane. The north edge is open water (falling in eliminates); a two-high container wall closes the south.
// Mirror-symmetric across x = 0.
const X = 27, ZN = 20, ZS = -20, SEA = -1.4;
const K = shapeKit();
for (const [x, z] of [[9.2, -2.9], [9.9, -2.2], [3.5, 9.5], [16, 13.5], [12.5, -15.5]]) K.mirS({ g: 'cyl', p: [x, 0, z], r: 0.42, h: 1.1, color: (x * 3) % 2 > 1 ? 'barrel' : 'barrel2', sides: 12, solid: true });
for (const [x, z] of [[6, 4.5], [6.6, 4.9], [11, -9], [2.6, -6.5]]) K.mirS({ g: 'cone', p: [x, 0, z], r: 0.26, h: 0.7, color: 'cone', sides: 10 });
for (let x = -2.4; x <= 2.4; x += 4.8) for (const z of [23, 27]) K.add({ g: 'cyl', p: [x, 0, z], r: 0.25, h: 0.6, color: '#2b2d31', sides: 10, solid: true }); // bollards on the pier
// hills across the water (scenery)
for (let i = 0; i < 9; i++) K.add({ g: 'cone', p: [-80 + i * 20, SEA - 1, 95 + (i % 3) * 12], r: 22 + (i % 3) * 8, h: 18 + (i % 4) * 6, color: '#8ba38f', sides: 7 });

export const HARBOR = {
  id: 'harbor', name: 'Harbor', size: 60, noGround: true, killY: -8,
  bounds: { x0: -X + 0.5, x1: X - 0.5, z0: ZS + 0.5, z1: ZN + 8 },
  liquid: { kind: 'water', y: SEA, color: '#3e86b0' },
  palette: { quay: '#a3a7ad', line: '#e9c341', wh: '#e8eaee', whb: '#8a909a', roof: '#6b7280', red: '#c0392b', yel: '#e8b52b', pur: '#8e44ad', blu: '#2e64b5', grn: '#2f8a57',
    crate: '#c9a36b', barrel: '#c0392b', barrel2: '#2e64b5', cone: '#f07a1a', crane: '#c8332b', crane2: '#e8b52b', pier: '#7a5a3a' },
  surfaces: { quay: 'concrete', line: 'plain', wh: 'container', whb: 'steel', roof: 'steel', red: 'container', yel: 'container', pur: 'container', blu: 'container', grn: 'container', crate: 'wood', crane: 'steel', crane2: 'steel', pier: 'wood' },
  env: { sky: ['#4b98e0', '#a6cff0', '#eef6fc'], fog: 0xdbe9f4, fogNear: 70, fogFar: 230, sun: 3.3 },
  teamSpawns: [
    [{ x: -22, z: 0, yaw: -Math.PI / 2 }, { x: -22, z: -4, yaw: -Math.PI / 2 }, { x: -22, z: 4, yaw: -Math.PI / 2 }],
    [{ x: 22, z: 0, yaw: Math.PI / 2 }, { x: 22, z: 4, yaw: Math.PI / 2 }, { x: 22, z: -4, yaw: Math.PI / 2 }],
  ],
  ffaSpawns: [
    { x: -22, z: 0, yaw: -Math.PI / 2 }, { x: 22, z: 0, yaw: Math.PI / 2 }, { x: -20, z: 16, yaw: -Math.PI / 4 }, { x: 20, z: -16.5, yaw: Math.PI * 0.75 },
    { x: 0, z: 24, yaw: 0 }, { x: 0, z: -11.5, yaw: Math.PI }, { x: -8, z: -8, yaw: -Math.PI / 2 }, { x: 8, z: 8, yaw: Math.PI / 2 },
  ],
  shapes: K.S,
  decor: [
    // gantry crane straddling the pier
    [-6.4, 0, 19.6, -5.6, 14, 20.4, 'crane'], [5.6, 0, 19.6, 6.4, 14, 20.4, 'crane'], [-6.4, 0, 27.6, -5.6, 14, 28.4, 'crane'], [5.6, 0, 27.6, 6.4, 14, 28.4, 'crane'],
    [-6.6, 13.4, 19.4, 6.6, 14.6, 20.6, 'crane2'], [-6.6, 13.4, 27.4, 6.6, 14.6, 28.6, 'crane2'], [-1, 14.6, 14, 1, 15.6, 40, 'crane2'], [-1.6, 12.4, 22.5, 1.6, 13.4, 25, 'crane'],
    // warehouse roof ridges
    [-25.2, 6.4, -8.2, -13.8, 7.2, 8.2, 'roof'], [-24, 7.2, -8.2, -15, 7.8, 8.2, 'roof'], [13.8, 6.4, -8.2, 25.2, 7.2, 8.2, 'roof'], [15, 7.2, -8.2, 24, 7.8, 8.2, 'roof'],
  ],
  blocks: blocks(({ box, mir, stairs }) => {
    // quay slab and the pier
    box(-X, -1.6, ZS - 2, X, 0, ZN, 'quay');
    box(-3.5, -0.4, ZN, 3.5, 0, ZN + 9, 'pier');
    box(-X, 0, ZN - 0.4, -3.5, 0.02, ZN - 0.2, 'line'); box(3.5, 0, ZN - 0.4, X, 0.02, ZN - 0.2, 'line');
    // end walls (east/west) and the south container wall (two high)
    mir(X - 0.5, 0, ZS - 2, X, 5, ZN, 'whb');
    for (let x = -X; x < X; x += 6.2) { const k = ['red', 'blu', 'yel', 'pur', 'grn'][Math.abs(Math.round(x / 6.2)) % 5]; box(x, 0, ZS - 2, x + 6.1, 2.6, ZS, k); box(x, 2.6, ZS - 2, x + 6.1, 5.2, ZS, ['grn', 'red', 'blu', 'yel', 'pur'][Math.abs(Math.round(x / 6.2)) % 5]); }
    // warehouses: walls with a big door to the middle and side doors, flat roof
    const wh = () => {
      mir(14, 0, -8.2, 14.4, 6, -2.2, 'wh'); mir(14, 0, 2.2, 14.4, 6, 8.2, 'wh'); mir(14, 4.4, -2.2, 14.4, 6, 2.2, 'wh');   // front + door lintel
      mir(14, 0, -8.2, 17.6, 6, -7.8, 'wh'); mir(20.4, 0, -8.2, 26.5, 6, -7.8, 'wh'); mir(17.6, 3, -8.2, 20.4, 6, -7.8, 'wh'); // south + side door
      mir(14, 0, 7.8, 17.6, 6, 8.2, 'wh'); mir(20.4, 0, 7.8, 26.5, 6, 8.2, 'wh'); mir(17.6, 3, 7.8, 20.4, 6, 8.2, 'wh');       // north + side door
      mir(13.8, 6, -8.4, 26.5, 6.4, 8.4, 'roof');
      mir(13.9, 0, -2.4, 14.5, 4.4, -2.2, 'whb'); mir(13.9, 0, 2.2, 14.5, 4.4, 2.4, 'whb');
    };
    wh();
    // inside: crate stacks and a shelf you can climb
    const crate = (x, z, y = 0) => mir(x, y, z, x + 1.2, y + 1.2, z + 1.2, 'crate');
    crate(17, -6.5); crate(17, -5.3); crate(17, -6.5, 1.2); crate(17, 4.8); crate(18.2, 4.8);
    mir(23.5, 0, -7.6, 26.4, 1.5, -4.4, 'whb'); stairs(23.5, 26.4, -2.0, -1, 3, 'whb');
    // container rows outside (long lanes run east-west between them)
    const ct = (x0, z0, k, two = false, k2 = 'yel') => { mir(x0, 0, z0, x0 + 6.1, 2.6, z0 + 2.45, k); if (two) mir(x0 + 0.3, 2.6, z0, x0 + 6.4, 5.2, z0 + 2.45, k2); };
    ct(5, 10, 'red', true, 'yel'); ct(4, -12.5, 'blu'); ct(7, 14.5, 'pur'); ct(6.5, -6, 'yel');
    box(-3.05, 0, -17.2, 3.05, 2.6, -14.75, 'grn'); box(-3.05, 0, 4.6, 3.05, 2.6, 7.05, 'red'); box(-2.8, 2.6, 4.6, 3.3, 5.2, 7.05, 'blu');
    // steps up onto the low container in the middle (crates)
    crate(3.2, 3.2); box(-0.6, 0, -14.75, 0.6, 1.2, -13.55, 'crate');
    // crates and pallets in the open
    crate(10, -1); crate(11.2, -1); crate(10.6, -1, 1.2); crate(12, 6.5); crate(2, 15.5); crate(15.5, -13.5); crate(1.5, -3.8);
    mir(19, 0, 12, 20.2, 0.3, 13, 'crate');
  }),
};
