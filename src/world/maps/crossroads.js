import { CROSSROADS_PARTS as X, CROSSROADS_PADS } from './crossroads.parts.js';

// Crossroads: the classic ROBLOX level (2011), used under Roblox Corporation's MIT license (see crossroads.parts.js
// and public/licenses/crossroads-mit.txt). Four walled quarters (castle, tower, house, brickyard) around a crossing
// in the middle, on a floating baseplate: walking off the edge drops you into the void.
// The whole level is drawn at SCALE x the converter's size (1 = 0.28 m per stud, 112 m across). Everything below is
// written in the original's metres and scaled at the end.
const SCALE = 0.5;
const S = SCALE;
const PADS = CROSSROADS_PADS;
// two pads are dead ends for bots (the 14 m castle top and the south wall strip): keep them as scenery, don't spawn there
const OPEN = PADS.filter((p) => !(p[1] > 12) && !(p[0] < -50 && p[2] < -50) && !(S < 0.8 && p[1] > 10)); // (the house roof is boxed in below 0.8 scale)
// our edit: the Tower's four flights of stairs (1.12 m wide in the original) doubled to 2.24 m; there are 2.8 m between its posts
const wideStairs = (b) => {
  const [x0, y0, z0, x1, y1, z1, k] = b, w = x1 - x0, d = z1 - z0;
  if (k !== 'c24' || Math.abs(y1 - y0 - 0.336) > 0.01 || y0 > 11 || x0 < -28 || x1 > -20 || z0 < -27 || z1 > -19) return b;
  if (Math.abs(w - 1.12) < 0.01 && Math.abs(d - 0.56) < 0.01) { const c = (x0 + x1) / 2; return [c - 1.12, y0, z0, c + 1.12, y1, z1, k]; }
  if (Math.abs(d - 1.12) < 0.01 && Math.abs(w - 0.56) < 0.01) { const c = (z0 + z1) / 2; return [x0, y0, c - 1.12, x1, y1, c + 1.12, k]; }
  return b;
};
// the teleporters' roofs: at small scales they sit lower than a player's head, so they become scenery you pass through
const teleRoof = (b) => b[1] > 3.5 && ((Math.abs((b[0] + b[3]) / 2 - 10) < 1.3 && Math.abs((b[2] + b[5]) / 2 - 11.12) < 1.3) || (Math.abs((b[0] + b[3]) / 2 - 53.4) < 1.3 && Math.abs((b[2] + b[5]) / 2 + 30.72) < 1.3 && b[1] > 19));
const sc = (b) => [b[0] * S, b[1] * S, b[2] * S, b[3] * S, b[4] * S, b[5] * S, b[6]];
// our edit: no outer wall (the four 112 m long walls round the baseplate): the edge is open, the void is below
const outerWall = (b) => b[6] === 'c119' && Math.max(b[3] - b[0], b[5] - b[2]) > 100;
// our edit: no baseplate (the 112 m floor under everything): the quarters and roads are the ground, gaps drop to the void
const baseplate = (b) => b[6] === 'c151' && b[3] - b[0] > 100;
// our edit: the Tower (the open frame by the trampoline) is stretched upward 1.5x so its floors have standing room
// once the level is shrunk (its floors were 2.8 m apart at full size: 1.4 m at half size)
const TOWER_UP = S < 0.8 ? 1.5 : 1, GROUND = 0.224;
const inTower = (b) => b[0] >= -28 && b[3] <= -20 && b[2] >= -27 && b[5] <= -19 && b[1] >= GROUND - 0.01;
const stretch = (b) => (inTower(b) ? [b[0], GROUND + (b[1] - GROUND) * TOWER_UP, b[2], b[3], GROUND + (b[4] - GROUND) * TOWER_UP, b[5], b[6]] : b);
const TOWER_TOP = GROUND + (14.45 - GROUND) * TOWER_UP;
// with the baseplate gone, the slits it hid between the floor plates are filled with lawn
const SEAMS = [
  [-55.44, 0.11, 3.36, -3.08, 0.22, 3.92, 'c141'], // left road | castle lawn
  [4.2, 0.11, 3.36, 55.16, 0.22, 3.5, 'c28'],      // right road | house lawn
  [-55.44, 0.11, -49.84, -3.08, 0.22, -49.56, 'c28'], // back ledge | tower lawn
];
const BLOCKS = [...X.blocks.filter((b) => !outerWall(b) && !baseplate(b)), ...SEAMS].map(wideStairs).map(stretch);
// launch speed for an apex `h` m above the pad (move.js: gravity 27, 0.65 of it within 1.6 m/s of the top)
const launchV = (h) => Math.sqrt((h - 0.073) * 54 + 2.56);
const face = (x, z) => Math.atan2(x, z); // yaw that looks from (x, z) toward the middle (forward = -sin, -cos)
const pad = ([x, y, z], dx = 0, dz = 0) => ({ x: x * S + dx, y: y * S, z: z * S + dz, yaw: face(x, z) });
const [A, B] = [PADS.find((p) => p[0] < -40 && p[2] > 40), PADS.find((p) => p[0] > 30 && p[2] < 0 && p[1] < 6)];

const SCALED = BLOCKS.filter((b) => !(S < 0.8 && teleRoof(b))).map(sc);
// bot waypoints on the Tower's stairs (too short and steep for the 1.5 m nav grid): one on the uncovered part of each step
const STEPS = SCALED.filter((b) => b[6] === 'c24' && b[0] >= -28 * S && b[3] <= -20 * S && b[2] >= -27 * S && b[5] <= -19 * S && Math.abs(b[4] - b[1] - 0.336 * TOWER_UP * S) < 0.01 && Math.max(b[3] - b[0], b[5] - b[2]) > 2 * S); // (not the post caps)
const stepHints = STEPS.map((b) => {
  const nx = STEPS.find((o) => Math.abs(o[1] - b[4]) < 0.01 && o[0] < b[3] && o[3] > b[0] && o[2] < b[5] && o[5] > b[2]);
  let [x0, , z0, x1, , z1] = b;
  if (nx) { // keep the part of this step the next one doesn't cover
    if (x1 - x0 < z1 - z0 + 1e-6 && (nx[0] > x0 + 1e-3 || nx[3] < x1 - 1e-3)) { if (nx[0] > x0 + 1e-3) x1 = nx[0]; else x0 = nx[3]; }
    else if (nx[2] > z0 + 1e-3) z1 = nx[2]; else if (nx[5] < z1 - 1e-3) z0 = nx[5];
  }
  return { x: (x0 + x1) / 2, y: b[4], z: (z0 + z1) / 2, b, nx };
});
// plus a landing at the foot and the head of each flight, and one in the middle of every floor tile of the Tower
const landings = [];
for (const h of stepHints) {
  const up = h.nx && stepHints.find((o) => o.b === h.nx), down = stepHints.find((o) => o.nx === h.b);
  const other = up || down; if (!other) continue;
  let dx = other.x - h.x, dz = other.z - h.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  if (!down) landings.push({ x: h.x - dx * 0.45, y: h.b[1], z: h.z - dz * 0.45 }); // foot: on the floor before the first step
  if (!up) landings.push({ x: h.x + dx * 0.45, y: h.y, z: h.z + dz * 0.45 });       // head: on the floor past the top step
}
const tiles = SCALED.filter((b) => b[0] >= -28 * S && b[3] <= -20 * S && b[2] >= -27 * S && b[5] <= -19 * S && b[3] - b[0] > 3 * S && b[5] - b[2] > 3 * S && b[1] > 1 * S)
  .map((b) => ({ x: (b[0] + b[3]) / 2, y: b[4], z: (b[2] + b[5]) / 2 }));
const towerHints = [...stepHints.map(({ x, y, z }) => ({ x, y, z })), ...landings, ...tiles];

export const CROSSROADS = {
  id: 'crossroads', name: 'Crossroads', size: 112 * S, noGround: true, killY: -10,
  bounds: { x0: -55.5 * S, x1: 55.5 * S, z0: -55.5 * S, z1: 55.5 * S },
  // the level was built for a 2011 ROBLOX jump (ledges up to ~2 m at full size): above ~0.6 scale everyone jumps higher
  // here (the ledge snap covers the rest) and bots path up ledges that high
  ...(S > 0.6 ? { jump: 1.15, navClimb: 2.1 * S } : {}),
  safeDrop: 12 * S, // the baseplate is under every quarter: dropping off a ledge or roof is fine, only the outer edge is the void
  palette: { ...X.palette, ...Object.fromEntries(X.decor.map((b) => [b[6] + 'b', X.palette[b[6]]])) },
  // every part wears the same stud texture (public/textures/stud.png, 8 x 8 studs: one stud per 0.28 m at full size)
  surfaces: { ...Object.fromEntries(Object.keys(X.palette).map((k) => [k, 'img:stud'])), ...Object.fromEntries(X.decor.map((b) => [b[6] + 'b', 'beam'])) },
  texTile: 0.28 * 8 * S,
  // the two teleporters: the pad by the crossing and the one on top of the tower
  // the big trampoline by the Tower launches you 1.5 m above the Tower's top, normal gravity on the way down
  pads: [{ x: -37.52 * S, z: -16.52 * S, r: 3.3 * S, y: 1.57 * S, vy: launchV((TOWER_TOP - 1.57) * S + 1.5) }],
  teleports: [{ a: [10 * S, 0.9 * S, 11.12 * S], b: [53.4 * S, 17.02 * S, -30.72 * S], r: Math.max(0.35, 0.6 * S) }],
  env: { sky: ['#4f93df', '#9fcbf2', '#e8f3fc'], fog: 0xdbe9f6, fogNear: 90, fogFar: 260, sun: 3.2 },
  teamSpawns: [
    [pad(A), pad(A, 0.75, 0), pad(A, -0.75, 0)],
    [pad(B), pad(B, 0, 0.75), pad(B, 0, -0.75)],
  ],
  ffaSpawns: [...OPEN, [31.5, 0.224, 10.5], [-31.5, 0.224, -37.5]].map((p) => pad(p)), // (+ two of ours on open lawn, so 6 players never share a pad)
  blocks: SCALED,
  navHints: towerHints,
  decor: [...X.decor.map((b) => sc([...b.slice(0, 6), b[6] + 'b'])), ...(S < 0.8 ? BLOCKS.filter(teleRoof).map(sc) : [])], // (the teleporter beams)
  shapes: X.shapes.map((h) => ({ ...h, p: h.p.map((v) => v * S), r: h.r * S, ...(h.h != null ? { h: h.h * S } : {}), ...(h.rt != null ? { rt: h.rt * S } : {}) })),
};
