// Parkour: obstacle courses, one per level, each inside a closed room (walls, a ceiling and a lava floor). You run
// from the start platform to the glowing finish pad; touching the lava sends you back to the last checkpoint.
// Some levels hand you the tool they're built around (rocket jumps, double jumps, grapples, dashes, blast jumps).
//
// Every gap here is sized from the movement as measured (see move.js; edge-to-edge, the body adds ~0.8 m):
//   running jump 5.2 m (clears ~6 m edge to edge) and 1.4 m up (+0.4 m ledge snap)
//   slide-jump up to 7.5 m (~8.3 m edge to edge) · bunny hops keep 9.5 -> 7.3 m/s over five hops
//   double jump (Daggers, Fists) 8.5 m and 2.7 m up · RPG rocket jump ~5.7 m up and well forward
//   Twin Fang blast jump +1.9 m on top of a jump · Scythe dash 7 m where you look · Knife lunge 5 m flat
// To add a level: append to LEVELS (they're numbered by position).

export const PK_KITS = {
  base:    { loadout: ['wasp', 'sidekick', 'katana', 'smoke'], hold: 2 },
  daggers: { loadout: ['wasp', 'daggers', 'katana', 'smoke'], hold: 1 },
  rpg:     { loadout: ['rpg', 'sidekick', 'katana', 'smoke'], hold: 0 },
  fists:   { loadout: ['wasp', 'sidekick', 'fists', 'smoke'], hold: 2 },
  quill:   { loadout: ['quill', 'sidekick', 'katana', 'smoke'], hold: 0 },
  scythe:  { loadout: ['wasp', 'sidekick', 'scythe', 'smoke'], hold: 2 },
  knife:   { loadout: ['wasp', 'sidekick', 'knife', 'smoke'], hold: 2 },
  twin:    { loadout: ['twinfang', 'sidekick', 'katana', 'smoke'], hold: 0 },
  mixA:    { loadout: ['rpg', 'daggers', 'scythe', 'smoke'], hold: 1 },
  mixB:    { loadout: ['quill', 'daggers', 'fists', 'smoke'], hold: 2 },
};

// colour themes, one per 10 levels: platforms (3), runways, bars, room walls, lava
const THEMES = [
  { p: ['#5aa9ff', '#ffd23f', '#ff6b6b'], run: '#e9edf5', roof: '#8a6cff', wall: '#2b3350', sky: ['#1b2440', '#2c3a66', '#3f4f86'], lava: '#ff5a1f' },
  { p: ['#34d399', '#fbbf24', '#f472b6'], run: '#f1f5f9', roof: '#0ea5e9', wall: '#21323a', sky: ['#13262b', '#1f3d44', '#2e5a63'], lava: '#ff4d6d' },
  { p: ['#f97316', '#a3e635', '#38bdf8'], run: '#fafaf9', roof: '#e11d48', wall: '#3a2a22', sky: ['#2a1a12', '#46291b', '#6a3e27'], lava: '#ffb020' },
  { p: ['#c084fc', '#22d3ee', '#facc15'], run: '#f5f3ff', roof: '#f43f5e', wall: '#2a2140', sky: ['#1a1230', '#2b1e4d', '#40306e'], lava: '#ff3d7f' },
  { p: ['#f8fafc', '#fb7185', '#60a5fa'], run: '#e2e8f0', roof: '#f59e0b', wall: '#1f2430', sky: ['#0f131c', '#1c2333', '#2b3550'], lava: '#ff6a00' },
];

const launchV = (h) => Math.sqrt((h - 0.073) * 54 + 2.56); // pad speed for an apex h m above the pad (move.js gravity)

function rng(seed) { // mulberry32: the same level always comes out the same
  let a = seed * 2654435761 >>> 0;
  return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// A course builder. The course runs toward -z (straight ahead from the start). The cursor is the last platform:
// x its centre, y its top, z its front edge (the side facing the next jump), w/d its size.
class Course {
  constructor(seed) {
    this.r = rng(seed); this.blocks = []; this.pads = []; this.teleports = []; this.checks = []; this.decor = [];
    this.x = 0; this.y = 6; this.z = 0; this.w = 0; this.d = 0; this.pi = 0; this.lane0 = 0;
  }
  rr(a, b) { return a + (b - a) * this.r(); }
  pick(v) { return Array.isArray(v) ? this.rr(v[0], v[1]) : v; }
  key() { this.pi = (this.pi + 1) % 3; return 'p' + this.pi; }
  // a platform as a pillar down to the lava (Roblox-obby style); returns [x0, z0, x1, z1]
  box(cx, top, cz, w, d, key = this.key(), thick = null) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    this.blocks.push([x0, thick == null ? 0 : top - thick, z0, x1, top, z1, key]);
    return [x0, z0, x1, z1];
  }
  // next platform: `gap` m ahead of the cursor's front edge, dy up, dx sideways
  hop(gap, w, d = w, dy = 0, dx = 0, key) {
    const cz = this.z - gap - d / 2;
    this.x += dx; this.y += dy;
    this.box(this.x, this.y, cz, w, d, key);
    this.z = cz - d / 2; this.w = w; this.d = d;
    return this;
  }
  start() { this.box(0, this.y, -3.5, 7, 7, 'run'); this.z = -7; this.w = 7; this.d = 7; this.spawn = { x: 0, y: this.y, z: -2, yaw: 0 }; return this; }
  hops(n, { gap = [1.6, 2.6], size = [3, 4], dy = [0, 0], dx = [0, 0] } = {}) {
    for (let i = 0; i < n; i++) { const s = this.pick(size); this.hop(this.pick(gap), s, s, this.pick(dy), this.pick(dx) * (this.r() < 0.5 ? -1 : 1)); }
    return this;
  }
  stairs(n, rise = 1.0, gap = 1.4, size = 3) { for (let i = 0; i < n; i++) this.hop(gap, size, size, rise, (i % 2 ? 1.2 : -1.2)); return this; }
  zig(n, gap = 2.4, size = 2.6, off = 3.2) { for (let i = 0; i < n; i++) this.hop(gap, size, size, 0, i % 2 ? off : -off); return this; }
  beam(len, w = 0.7, gap = 2) { return this.hop(gap, w, len, 0, 0, 'run'); }
  runway(len, w = 4, gap = 2, dy = 0) { return this.hop(gap, w, len, dy, 0, 'run'); }
  // a gap only a slide-jump clears (a plain running jump reaches ~6 m)
  slideGap(g = 6.9, land = 6) { return this.runway(14).hop(g, land, land); }
  // a runway under low bars: crouch or slide under them (crouched you're 1.1 m tall, the bars start at 1.3 m)
  tunnel(len = 14, w = 3.2) {
    this.runway(len, w);
    const z1 = this.z + len, top = this.y;
    for (let z = z1 - 2.5; z > this.z + 1.5; z -= 3.2) this.blocks.push([this.x - w / 2, top + 1.3, z - 0.7, this.x + w / 2, top + 2.2, z, 'roof']);
    // side rails so you can't step around the bars
    for (const sx of [-1, 1]) this.blocks.push([this.x + sx * w / 2 - (sx > 0 ? 0 : 0.35), top, this.z, this.x + sx * w / 2 + (sx > 0 ? 0.35 : 0), top + 2.2, z1, 'roof']);
    return this;
  }
  // a ledge only a double jump (Daggers, Fists) reaches: 2.7 m up at most
  dblLedge(h = 2.3) { return this.runway(5, 4, 2).hop(1.2, 4, 4, h); }
  dblGap(g = 7.8) { return this.runway(10).hop(g, 5, 5); }
  // RPG: a wall to rocket over (rocket jump ~5.7 m up)
  rocketWall(h = 4.6) { return this.hop(2, 6, 7).hop(0.6, 6, 10, h); }
  rocketGap(g = 9, dy = 0) { return this.hop(2, 6, 6).hop(g, 7, 9, dy); }
  // Quill: a long gap to grapple across. A wall stands at the far side of the landing to catch the bolt (and you);
  // the way on is round its right-hand end
  grapple(g = 15, dy = 2) {
    this.hop(g, 8, 7, dy);
    this.blocks.push([this.x - 2.5, 0, this.z - 1, this.x + 2.5, this.y + 6, this.z, 'roof']);
    this.x += 5.5;
    return this.hop(1.4, 3.5, 3.5);
  }
  // Scythe: jump, then dash where you look (7 m)
  dashGap(g = 9.5) { return this.runway(8).hop(g, 6, 7); }
  dashLedge(h = 3.8) { return this.runway(6).hop(2, 6, 9, h); }
  // Knife: a flat 5 m lunge, in the air too
  lungeGap(g = 8.6) { return this.runway(8).hop(g, 6, 6); }
  // Twin Fang: jump, blast at the top of it (+1.9 m)
  blastLedge(h = 3.0) { return this.runway(5).hop(1.0, 4, 4, h); }
  blastGap(g = 8.4) { return this.runway(8).hop(g, 6, 6); }
  // bunny hops: a slide-jump onto a small island, then a quick chain of small islands (jump the moment you land
  // to keep the slide's speed)
  bhop(gaps = [3.4, 3.2, 3.0], first = 6.6) { this.runway(14).hop(first, 3, 3); for (const g of gaps) this.hop(g, 2.6, 2.6); return this; }
  // a trampoline on a small platform: it throws you `h` m up to the next platform, just ahead
  pad(h = 7) {
    this.hop(2, 4, 4);
    this.pads.push({ x: this.x, z: this.z + 2, r: 1.5, y: this.y, vy: launchV(h + 1.4) });
    this.blocks.push([this.x - 1.5, this.y + 0.005, this.z + 0.5, this.x + 1.5, this.y + 0.03, this.z + 3.5, 'pad']);
    return this.hop(1.2, 5, 5, h);
  }
  // a teleporter: step on it and you're at the start of a new lane alongside
  tp() {
    this.hop(2, 4, 4);
    const a = [this.x, this.y, this.z + 2];
    this.lane0 += 30; this.x = this.lane0; this.z = 0;
    this.box(this.x, this.y, -2.5, 5, 5, 'run'); this.z = -5; this.w = 5; this.d = 5;
    const b = [this.x, this.y, -2.5];
    this.teleports.push({ a, b, r: 1.1 });
    for (const p of [a, b]) { this.blocks.push([p[0] - 1.1, p[1] + 0.005, p[2] - 1.1, p[0] + 1.1, p[1] + 0.03, p[2] + 1.1, 'tp']); this.decor.push([p[0] - 0.9, p[1], p[2] - 0.9, p[0] + 0.9, p[1] + 3.2, p[2] + 0.9, 'tpb']); }
    return this;
  }
  check() {
    this.hop(2.2, 6, 6);
    const c = { x: this.x, y: this.y, z: this.z + 3, yaw: 0, r: 3 };
    this.checks.push(c);
    this.blocks.push([this.x - 2.6, this.y + 0.005, this.z + 0.4, this.x + 2.6, this.y + 0.03, this.z + 5.6, 'cp']);
    return this;
  }
  finish() {
    this.hop(2.4, 7, 7);
    this.goal = { x: this.x, y: this.y, z: this.z + 3.5, r: 3.2 };
    this.blocks.push([this.x - 3, this.y + 0.005, this.z + 0.5, this.x + 3, this.y + 0.03, this.z + 6.5, 'fin']);
    this.decor.push([this.x - 2.2, this.y, this.z + 1.3, this.x + 2.2, this.y + 9, this.z + 5.7, 'finb']);
    return this;
  }
}

// [name, kit, tip, build(course)]
const LEVELS = [
  // 1-10: the basics
  ['First Steps', 'base', 'Jump from platform to platform. Reach the glowing pad.', (c) => c.hops(5, { gap: [1.4, 2.2] })],
  ['Step Up', 'base', 'Each platform is a little higher.', (c) => c.stairs(5, 1.0).hops(3, { gap: [2, 2.8], dy: [-1, 0] })],
  ['Tightrope', 'base', 'Narrow beams: keep your aim straight.', (c) => c.beam(10, 0.8).hop(2, 3, 3).beam(9, 0.6).hop(2, 3, 3).beam(8, 0.5)],
  ['Zig Zag', 'base', 'Side to side.', (c) => c.zig(7, 2.3, 2.6, 3.2)],
  ['Pillars', 'base', 'Small tops, no room to spare.', (c) => c.hops(6, { gap: [2.4, 3.0], size: [1.4, 1.8], dy: [-0.4, 0.8] }).check().hops(5, { gap: [2.6, 3.2], size: [1.3, 1.6], dy: [-0.5, 0.9] })],
  ['Long Jump', 'base', 'Run up and jump right at the edge.', (c) => c.runway(10).hop(4.4, 4, 4).runway(8).hop(4.8, 4, 4).hops(2, { gap: [3.5, 4.2] })],
  ['Slide Jump', 'base', 'Too far to jump: crouch while running to slide, then jump out of the slide.', (c) => c.slideGap(6.8).hops(2).slideGap(7.0)],
  ['Low Bars', 'base', 'Crouch or slide under the bars.', (c) => c.tunnel(14).hops(3).tunnel(11).hop(2.2, 4, 4)],
  ['Launch', 'base', 'Step on the trampoline and steer onto the platform above.', (c) => c.pad(7).hops(3, { gap: [2, 2.8] }).pad(6).hops(2)],
  ['Portal', 'base', 'Teleporters take you to the next lane.', (c) => c.hops(4).tp().hops(3).slideGap(6.8)],
  // 11-15: the Daggers' double jump
  ['Light Feet', 'daggers', 'Holding the Daggers: jump again in mid-air.', (c) => c.dblGap(7.6).check().dblLedge(2.3)],
  ['Double Climb', 'daggers', 'Double jump up each ledge.', (c) => c.dblLedge(2.2).dblLedge(2.3).dblLedge(2.4)],
  ['Islands', 'daggers', 'Every gap needs the second jump.', (c) => c.runway(8).hops(5, { gap: [6.6, 7.2], size: [3.4, 3.4] })],
  ['High Wire', 'daggers', 'Beams and double jumps.', (c) => c.beam(8, 0.7).dblGap(7.4).beam(8, 0.6).dblLedge(2.3)],
  ['Dagger Tower', 'daggers', 'Up and up.', (c) => c.dblLedge(2.3).zig(2, 2.2, 3, 2.5).dblLedge(2.4).zig(2, 2.2, 3, 2.5).dblLedge(2.4).check().tunnel(10).dblGap(7.8)],
  // 16-20: RPG rocket jumps
  ['Rocket Jump', 'rpg', 'RPG: stand still, look ahead and press E to rocket jump.', (c) => c.rocketWall(4.4).hops(2).rocketWall(4.6)],
  ['Over the Wall', 'rpg', 'Rocket over the walls.', (c) => c.runway(8).rocketWall(4.8).hops(2).rocketWall(4.8).hop(2.2, 4, 4)],
  ['Rocket Gap', 'rpg', 'Run to the edge, then rocket jump across the gap.', (c) => c.rocketGap(8.5, 1).check().rocketGap(9.5, 1.5)],
  ['Skyline', 'rpg', 'Walls, gaps and a trampoline.', (c) => c.rocketWall(4.6).rocketGap(9, 0).pad(6).hops(2)],
  ['Big Climb', 'rpg', 'Three walls, one after another.', (c) => c.rocketWall(4.6).rocketWall(4.6).check().rocketWall(4.8).hops(2)],
  // 21-25: Fists (double jump + stronger slides)
  ['Double Fist', 'fists', 'Fists: double jump, and your slides go further.', (c) => c.dblLedge(2.4).dblGap(7.8)],
  ['Power Slide', 'fists', 'Slide-jump across: the Fists slide faster.', (c) => c.slideGap(7.8).hops(2).slideGap(8.0)],
  ['Slide and Double', 'fists', 'Slide, jump, jump again.', (c) => c.runway(14).hop(9.6, 6, 6).check().runway(14).hop(10, 6, 6)],
  ['Bars and Ledges', 'fists', 'Under the bars, over the ledges.', (c) => c.tunnel(12).dblLedge(2.4).tunnel(10).slideGap(7.6)],
  ['Fist Gauntlet', 'fists', 'Everything the Fists can do.', (c) => c.slideGap(7.6).dblLedge(2.4).check().pad(6).tp().dblGap(8).zig(4, 2.4, 2.6, 3)],
  // 26-30: Quill grapple
  ['Grapple', 'quill', 'Quill: press E to fire a grapple bolt. Aim at the wall behind the far platform.', (c) => c.grapple(14, 1).hops(2)],
  ['Chasm', 'quill', 'Two long gaps.', (c) => c.grapple(17, 0).hops(2).grapple(16, 2)],
  ['Upward', 'quill', 'Grapple up to the high ledges.', (c) => c.grapple(11, 5).grapple(11, 5)],
  ['Swing Set', 'quill', 'Grapples and a teleporter.', (c) => c.hops(3).grapple(15, 2).tp().hops(2).grapple(16, 3)],
  ['Grapple Gauntlet', 'quill', 'Slide, grapple, bounce.', (c) => c.slideGap(6.8).grapple(19, 3).check().pad(6).grapple(15, 0)],
  // 31-35: Scythe dash and Knife lunge
  ['Reaper Dash', 'scythe', 'Scythe: jump, then press E to dash where you look.', (c) => c.dashGap(9).hops(2).dashGap(9.5)],
  ['Dash Up', 'scythe', 'Look up and dash to reach the ledge.', (c) => c.dashLedge(3.6).hops(2).dashLedge(3.8)],
  ['Lunge', 'knife', 'Knife: jump, then press E to lunge 5 m forward.', (c) => c.lungeGap(8.4).hops(2).lungeGap(8.8)],
  ['Dash Chain', 'scythe', 'Island to island.', (c) => c.runway(8).hop(9, 5, 7).hop(9.2, 5, 7).check().hop(9.4, 5, 7).hop(9.5, 5, 7)],
  ['Dash and Bars', 'scythe', 'Bars, gaps, ledges.', (c) => c.tunnel(12).dashGap(9.5).dashLedge(3.8).zig(3)],
  // 36-40: movement tech
  ['Bunny Hop', 'base', 'Slide, jump, and jump again the moment you land to keep your speed.', (c) => c.bhop().hops(1).bhop([3.4, 3.2, 3.2, 3.0], 6.8)],
  ['Pad Hopping', 'base', 'Trampoline to trampoline.', (c) => c.pad(5).pad(5).check().pad(6).hops(2)],
  ['Portal Maze', 'base', 'Lane after lane.', (c) => c.hops(3).tp().zig(3).tp().beam(9, 0.6).tp().slideGap(6.9)],
  ['Speed Run', 'base', 'Keep your speed up.', (c) => c.slideGap(7.0).bhop([3.2, 3.0]).check().slideGap(7.2)],
  ['Classic Obby', 'base', 'A bit of everything.', (c) => c.zig(3).beam(8, 0.6).hops(3, { gap: [2.4, 3], size: [1.4, 1.7] }).check().tunnel(10).pad(6).hops(2)],
  // 41-45: Twin Fang blast jumps
  ['Blast Jump', 'twin', 'Twin Fang: jump, then press E at the top to blast yourself higher.', (c) => c.blastLedge(2.9).hops(2).blastLedge(3.0)],
  ['Blast Steps', 'twin', 'Ledge after ledge.', (c) => c.blastLedge(3.0).blastLedge(3.0).blastLedge(3.0)],
  ['Blast Gap', 'twin', 'Jump, blast at the top (look down) to fly further.', (c) => c.blastGap(8.0).hops(2).blastGap(8.4)],
  ['Blast Tower', 'twin', 'Up the tower.', (c) => c.blastLedge(3.0).zig(2, 2.2, 3, 2.5).blastLedge(3.1).check().zig(2, 2.2, 3, 2.5).blastLedge(3.1)],
  ['Blast and Bars', 'twin', 'Bars, gaps, ledges.', (c) => c.tunnel(12).blastGap(8.2).blastLedge(3.0).hops(2)],
  // 46-50: gauntlets (switch weapons with 1-4)
  ['Gauntlet I', 'mixA', 'RPG, Daggers and Scythe: switch with 1-3.', (c) => c.rocketWall(4.6).dblGap(7.6).check().dashGap(9.5).hops(2)],
  ['Gauntlet II', 'mixB', 'Quill, Daggers and Fists.', (c) => c.grapple(15, 2).dblLedge(2.4).check().slideGap(7.8).hops(2)],
  ['Gauntlet III', 'mixA', 'Lanes of trouble.', (c) => c.rocketGap(9, 1).tp().dblLedge(2.4).dashGap(9.4).check().tp().bhop([3.2, 3.0])],
  ['Gauntlet IV', 'mixB', 'Bounce, swing, squeeze.', (c) => c.pad(6).grapple(16, 1).check().tunnel(10).dblGap(7.8).hops(4, { gap: [2.4, 3], size: [1.4, 1.7] })],
  ['The Summit', 'mixA', 'The last climb. Everything you have learned.', (c) => c.zig(3).slideGap(7.0).dblLedge(2.4).check().rocketWall(4.8).tunnel(10).check().dashGap(9.4).pad(6).check().tp().bhop([3.2, 3.0]).rocketGap(9, 2).dblGap(7.8)],
];
export const PARKOUR_COUNT = LEVELS.length;
export const levelName = (n) => LEVELS[n - 1][0];

const CACHE = {};
// level n (1-based) as a map the game can load, plus { loadout, hold, tip, spawn, goal, checks }
export function parkourLevel(n) {
  if (CACHE[n]) return CACHE[n];
  const [name, kit, tip, build] = LEVELS[n - 1];
  const T = THEMES[Math.floor((n - 1) / 10) % THEMES.length];
  const c = new Course(n * 7919).start();
  build(c);
  c.finish();
  // the room: walls, ceiling and a lava floor around the whole course
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0;
  for (const b of c.blocks) { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[3]); z0 = Math.min(z0, b[2]); z1 = Math.max(z1, b[5]); top = Math.max(top, b[4]); }
  x0 -= 8; x1 += 8; z0 -= 8; z1 += 8;
  const H = top + 14, t = 1;
  const room = [
    [x0 - t, -1, z0 - t, x1 + t, 0, z1 + t, 'floor'],
    [x0 - t, H, z0 - t, x1 + t, H + t, z1 + t, 'wall'],
    [x0 - t, 0, z0 - t, x0, H, z1 + t, 'wall'], [x1, 0, z0 - t, x1 + t, H, z1 + t, 'wall'],
    [x0, 0, z0 - t, x1, H, z0, 'wall'], [x0, 0, z1, x1, H, z1 + t, 'wall'],
  ];
  // centre everything on the origin (the sun's shadow area is centred there)
  const cx = Math.round((x0 + x1) / 2), cz = Math.round((z0 + z1) / 2), size = Math.max(x1 - x0, z1 - z0);
  const mv = (b) => [b[0] - cx, b[1], b[2] - cz, b[3] - cx, b[4], b[5] - cz, b[6]];
  const mp = (p) => p && { ...p, x: p.x - cx, z: p.z - cz };
  const ma = (a) => [a[0] - cx, a[1], a[2] - cz];
  x0 -= cx; x1 -= cx; z0 -= cz; z1 -= cz;
  const sp = mp(c.spawn);
  const m = {
    id: 'pk' + n, name: `${n}. ${name}`, parkour: true, size, noGround: true, killY: -6,
    bounds: { x0, x1, z0, z1 },
    palette: { p0: T.p[0], p1: T.p[1], p2: T.p[2], run: T.run, roof: T.roof, wall: T.wall, floor: '#1a1a1a', fin: '#5dff9a', finb: '#5dff9a', cp: '#ffe066', pad: '#ff4fd8', tp: '#5ad1ff', tpb: '#5ad1ff' },
    surfaces: { p0: 'img:stud', p1: 'img:stud', p2: 'img:stud', run: 'img:stud', roof: 'img:stud', wall: 'ceiling', floor: 'ceiling', fin: 'glow', cp: 'glow', pad: 'glow', tp: 'glow', finb: 'beam', tpb: 'beam' },
    texTile: 2.24,
    liquid: { kind: 'lava', y: 0.5, color: T.lava, size: size + 20 },
    env: { sky: T.sky, fog: 0x000000, fogNear: 200, fogFar: 400, sun: 1.9, sunPos: [16, 22, 12], shadows: size < 140, hemi: 0.75, hemiGround: 0xff7a3a },
    spawns: [{ x: sp.x, z: sp.z, yaw: 0 }], teamSpawns: [[{ x: sp.x, z: sp.z, yaw: 0 }], [{ x: sp.x, z: sp.z, yaw: 0 }]], ffaSpawns: [{ x: sp.x, z: sp.z, yaw: 0 }],
    blocks: [...room, ...c.blocks].map(mv),
    decor: c.decor.map(mv),
    pads: c.pads.map(mp), teleports: c.teleports.map((t) => ({ ...t, a: ma(t.a), b: ma(t.b) })),
    // parkour data
    level: n, tip, ...PK_KITS[kit], kit, spawn: sp, goal: mp(c.goal), checks: c.checks.map(mp),
  };
  return (CACHE[n] = m);
}
