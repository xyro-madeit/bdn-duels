// Ledge Lab: a local test map for ledge snap (not in the lobby; open the game with ?lab=ledge).
// A full jump peaks at ~1.40 m. Height lane (blocks you run at from the spawn):
//   1.25 easy · 1.55 / 1.70 need ledge snap · 1.85 just past 0.4 m forgiveness · 2.20 impossible.
// Gap course (z = 12..16): pads get 0.2 m higher and the gaps wider, so late jumps arrive low.
// Blocks: [x0, y0, z0, x1, y1, z1, colorKey]
export const LEDGE_LAB = {
  id: 'ledgelab',
  name: 'Ledge Lab',
  palette: {
    ground: '#c9c4b8', wall: '#e8e3d8', trim: '#a9a293',
    a: '#5fbf6a', b: '#36b9a0', c: '#f2a33d', d: '#e2553b', e: '#7a3b8f', f: '#3d8bc7',
  },
  env: { sky: ['#2f8fe8', '#7fc0f5', '#e6f4ff'], fog: 0xd6ecfb, fogNear: 70, fogFar: 200, sun: 3.6 },
  spawns: [{ x: -18, z: -2, yaw: -Math.PI / 2 }],
  teamSpawns: [[{ x: -18, z: -2, yaw: -Math.PI / 2 }], [{ x: 18, z: -2, yaw: Math.PI / 2 }]],
  ffaSpawns: [{ x: -18, z: -2, yaw: -Math.PI / 2 }],
  // floating labels drawn by the game (x, y, z, text)
  labels: [
    [4, 2.1, -12, '1.25 m · easy'], [4, 2.4, -7, '1.55 m · needs snap'], [4, 2.55, -2, '1.70 m · needs snap'],
    [4, 2.7, 3, '1.85 m · past 0.4 m'], [4, 3.05, 8, '2.20 m · impossible'],
    [-19, 1.7, 14, 'start'], [-11, 1.9, 14, '4.5 m gap · +0.2 m'], [-2.5, 2.1, 14, '5.5 m gap · +0.2 m'], [7.2, 2.3, 14, '6.5 m gap · +0.2 m'],
  ],
  blocks: (() => {
    const B = [];
    const box = (x0, y0, z0, x1, y1, z1, k) => B.push([x0, y0, z0, x1, y1, z1, k]);
    box(-26, -1, -18, 26, 0, 18, 'ground');
    // low rails around the edge (keeps the view open)
    box(-26, 0, -18, 26, 0.6, -17.4, 'trim'); box(-26, 0, 17.4, 26, 0.6, 18, 'trim');
    box(-26, 0, -17.4, -25.4, 0.6, 17.4, 'trim'); box(25.4, 0, -17.4, 26, 0.6, 17.4, 'trim');
    // height lane: run at these from the spawn
    const lanes = [[-12, 1.25, 'a'], [-7, 1.55, 'b'], [-2, 1.7, 'b'], [3, 1.85, 'c'], [8, 2.2, 'd']];
    for (const [z, h, k] of lanes) box(2, 0, z - 2, 6, h, z + 2, k);
    // gap course
    box(-22, 0, 12, -21, 0.4, 16, 'e');      // step
    box(-21, 0, 12, -17, 0.8, 16, 'e');      // pad A  0.8
    box(-12.5, 0, 12, -9.5, 1.0, 16, 'f');   // pad B  1.0  (4.5 m gap)
    box(-4, 0, 12, -1, 1.2, 16, 'f');        // pad C  1.2  (5.5 m gap)
    box(5.5, 0, 12, 9, 1.4, 16, 'f');        // pad D  1.4  (6.5 m gap)
    return B;
  })(),
};
