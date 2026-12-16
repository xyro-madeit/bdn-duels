// Parkour: obstacle courses, one per level, each inside a closed room (walls, a ceiling and a lava floor). You run
// from the start platform to the glowing finish pad; touching the lava sends you back to the last checkpoint.
// Some levels hand you the tool they're built around (rocket jumps, double jumps, grapples, dashes, blast jumps).
//
// Every gap here is sized from the movement as measured (see move.js; edge-to-edge, the body adds ~0.8 m):
//   running jump 5.2 m (clears ~6 m edge to edge) and 1.4 m up (+0.4 m ledge snap)
//   slide-jump up to 7.5 m (~8.3 m edge to edge) · bunny hops keep 9.5 -> 7.3 m/s over five hops
//   double jump (Daggers, Fists) 8.5 m and 2.7 m up · RPG rocket jump ~5.7 m up and well forward
//   Twin Fang blast jump +1.9 m on top of a jump · Scythe dash 7 m where you look · Knife lunge 5 m flat
// Tool charges: every level hands you a set number of uses of each movement ability (rocket jumps, grapples, dashes,
// lunges, blast jumps), counted from the obstacles that need them plus one spare per section; a checkpoint refills
// them for its own section. RPG rockets are off (shooting your feet would be a free rocket jump).
// Weapon pickups: some levels start you on the basic kit and place the tool weapon partway along.
// To add a hand-made level: append to LEVELS (they're numbered by position). Levels past those are generated from the
// same tested segments (genLevel), with gaps kept inside the ranges the hand-made levels already use.

// You only ever hold what a level hands you. 'base' levels are empty-handed: the hidden, inert Katana there only keeps
// the run speed the courses were measured with (main.js hides it and drops every combat input; see pkUnarmed).
export const PK_KITS = {
  base:    { loadout: ['katana'], hold: 0, unarmed: true },
  daggers: { loadout: ['daggers'], hold: 0 },
  rpg:     { loadout: ['rpg'], hold: 0 },
  fists:   { loadout: ['fists'], hold: 0 },
  quill:   { loadout: ['quill'], hold: 0 },
  scythe:  { loadout: ['scythe'], hold: 0 },
  knife:   { loadout: ['knife'], hold: 0 },
  twin:    { loadout: ['twinfang'], hold: 0 },
  mixA:    { loadout: ['rpg', 'daggers', 'scythe'], hold: 1 },
  mixB:    { loadout: ['quill', 'daggers', 'fists'], hold: 2 },
};
// the weapon each kit is built around (shown floating over its pickup)
export const PK_SIG = { daggers: 'daggers', rpg: 'rpg', fists: 'fists', quill: 'quill', scythe: 'scythe', knife: 'knife', twin: 'twinfang' };
// movement abilities that are rationed, and how the HUD names them
export const PK_CHARGE = { rocketjump: 'ROCKET JUMPS', grapple: 'GRAPPLES', reaper: 'DASHES', lunge: 'LUNGES', blastjump: 'BLAST JUMPS' };

// colour themes, one per 10 levels: platforms (3), runways, bars, room walls, lava
const THEMES = [
  { p: ['#5aa9ff', '#ffd23f', '#ff6b6b'], run: '#e9edf5', roof: '#8a6cff', wall: '#2b3350', sky: ['#1b2440', '#2c3a66', '#3f4f86'], lava: '#ff5a1f' },
  { p: ['#34d399', '#fbbf24', '#f472b6'], run: '#f1f5f9', roof: '#0ea5e9', wall: '#21323a', sky: ['#13262b', '#1f3d44', '#2e5a63'], lava: '#ff4d6d' },
  { p: ['#f97316', '#a3e635', '#38bdf8'], run: '#fafaf9', roof: '#e11d48', wall: '#3a2a22', sky: ['#2a1a12', '#46291b', '#6a3e27'], lava: '#ffb020' },
  { p: ['#c084fc', '#22d3ee', '#facc15'], run: '#f5f3ff', roof: '#f43f5e', wall: '#2a2140', sky: ['#1a1230', '#2b1e4d', '#40306e'], lava: '#ff3d7f' },
  { p: ['#f8fafc', '#fb7185', '#60a5fa'], run: '#e2e8f0', roof: '#f59e0b', wall: '#1f2430', sky: ['#0f131c', '#1c2333', '#2b3550'], lava: '#ff6a00' },
  // (161 on: five more, so the 300 levels cycle through ten looks)
  { p: ['#2dd4bf', '#f0abfc', '#fde047'], run: '#ecfeff', roof: '#7c3aed', wall: '#16302e', sky: ['#081c1a', '#0f3330', '#1a4d48'], lava: '#ff2e63' },
  { p: ['#fb923c', '#4ade80', '#818cf8'], run: '#fff7ed', roof: '#0f766e', wall: '#33221a', sky: ['#24140c', '#3b2112', '#5c341c'], lava: '#ff7b00' },
  { p: ['#e879f9', '#67e8f9', '#bef264'], run: '#fdf4ff', roof: '#be123c', wall: '#2a1531', sky: ['#160a1c', '#2a1236', '#431d55'], lava: '#ff4400' },
  { p: ['#93c5fd', '#fca5a5', '#fcd34d'], run: '#f8fafc', roof: '#1d4ed8', wall: '#1b2638', sky: ['#0a1220', '#14223a', '#203457'], lava: '#ff5500' },
  { p: ['#facc15', '#f87171', '#a78bfa'], run: '#fefce8', roof: '#111827', wall: '#2b2410', sky: ['#1a1505', '#2e260b', '#4a3d14'], lava: '#ff3300' },
];

// the lists a corner swings round (everything placed in the world)
const ROT_KEYS = ['blocks', 'decor', 'pads', 'teleports', 'checks', 'pickups', 'movers', 'crumbles', 'blinks', 'sweepers', 'lasers', 'winds', 'boosts', 'enemies'];
const launchV = (h) => Math.sqrt((h - 0.073) * 54 + 2.56); // pad speed for an apex h m above the pad (move.js gravity)

function rng(seed) { // mulberry32: the same level always comes out the same
  let a = seed * 2654435761 >>> 0;
  return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// A course builder. The course runs toward -z (straight ahead from the start). The cursor is the last platform:
// x its centre, y its top, z its front edge (the side facing the next jump), w/d its size.
class Course {
  constructor(seed, kit) {
    this.r = rng(seed); this.blocks = []; this.pads = []; this.teleports = []; this.checks = []; this.decor = []; this.pickups = [];
    this.kit = kit; this.sec = {};
    this.x = 0; this.y = 6; this.z = 0; this.w = 0; this.d = 0; this.pi = 0; this.lane0 = 0;
    this.lane = 0; this.lanes = []; // x extent of each teleporter lane's platforms
    // moving parts (see parkourLive.js): platforms that slide, crumble or blink, spinning bars, laser gates, wind, boost
    // pads and lava creatures
    this.movers = []; this.crumbles = []; this.blinks = []; this.sweepers = []; this.lasers = []; this.winds = []; this.boosts = []; this.enemies = [];
    this.gaps = [];               // every plain jump between two platforms (lava creatures leap across these)
    this.turns = []; this.heading = 0; this.tpUsed = false;
  }
  use(key) { this.sec[key] = (this.sec[key] || 0) + 1; return this; } // this section needs one more of `key`
  rr(a, b) { return a + (b - a) * this.r(); }
  pick(v) { return Array.isArray(v) ? this.rr(v[0], v[1]) : v; }
  key() { this.pi = (this.pi + 1) % 3; return 'p' + this.pi; }
  // a platform as a pillar down to the lava (Roblox-obby style); returns [x0, z0, x1, z1]
  box(cx, top, cz, w, d, key = this.key(), thick = null) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const L = this.lanes[this.lane] || (this.lanes[this.lane] = { x0: 1e9, x1: -1e9 }); L.x0 = Math.min(L.x0, x0); L.x1 = Math.max(L.x1, x1);
    this.blocks.push([x0, thick == null ? 0 : top - thick, z0, x1, top, z1, key]);
    return [x0, z0, x1, z1];
  }
  // next platform: `gap` m ahead of the cursor's front edge, dy up, dx sideways
  hop(gap, w, d = w, dy = 0, dx = 0, key) {
    const cz = this.adv(gap, w, d, dy, dx);
    this.box(this.x, this.y, cz, w, d, key);
    return this;
  }
  // move the cursor on to the next platform's place without building it (moving parts build their own); returns its z
  adv(gap, w, d = w, dy = 0, dx = 0) {
    const cz = this.z - gap - d / 2, px = this.x, py = this.y, pz = this.z, pw = this.w;
    this.x += dx; this.y += dy;
    if (gap >= 1.6 && gap <= 7 && Math.abs(dy) < 1.2) this.gaps.push({ x: (px + this.x) / 2, y: Math.max(py, this.y), z: pz - gap / 2, len: gap, w: Math.min(pw || w, w), tn: this.turns.length });
    this.z = cz - d / 2; this.w = w; this.d = d;
    return cz;
  }
  start() { this.box(0, this.y, -3.5, 7, 7, 'run'); this.z = -7; this.w = 7; this.d = 7; this.spawn = { x: 0, y: this.y, z: -2, yaw: 0, kit: this.kit, need: this.sec }; return this; }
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
  rocketWall(h = 4.6) { return this.use('rocketjump').hop(2, 6, 7).hop(0.6, 6, 10, h); }
  rocketGap(g = 9, dy = 0) { return this.use('rocketjump').hop(2, 6, 6).hop(g, 7, 9, dy); }
  // Quill: a long gap to grapple across. A wall stands at the far side of the landing to catch the bolt (and you);
  // the way on is round its right-hand end
  grapple(g = 15, dy = 2) {
    this.use('grapple').hop(g, 8, 7, dy);
    this.blocks.push([this.x - 2.5, 0, this.z - 1, this.x + 2.5, this.y + 6, this.z, 'roof']);
    this.x += 5.5;
    return this.hop(1.4, 3.5, 3.5);
  }
  // Scythe: jump, then dash where you look (7 m)
  dashGap(g = 9.5) { return this.use('reaper').runway(8).hop(g, 6, 7); }
  dashHop(g = 9.2) { return this.use('reaper').hop(g, 5, 7); } // island to island, no runway
  dashLedge(h = 3.8) { return this.use('reaper').runway(6).hop(2, 6, 9, h); }
  // Knife: a flat 5 m lunge, in the air too
  lungeGap(g = 8.6) { return this.use('lunge').runway(8).hop(g, 6, 6); }
  // Twin Fang: jump, blast at the top of it (+1.9 m)
  blastLedge(h = 3.0) { return this.use('blastjump').runway(5).hop(1.0, 4, 4, h); }
  blastGap(g = 8.4) { return this.use('blastjump').runway(8).hop(g, 6, 6); }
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
    if (this.turns.length) return this.hops(2); // (lanes sit side by side in the unturned frame: they don't mix with turns)
    this.tpUsed = true;
    this.hop(2, 4, 4);
    const a = [this.x, this.y, this.z + 2];
    this.lane0 = Math.max(this.lane0 + 30, this.lanes[this.lane].x1 + 18); this.lane++; this.x = this.lane0; this.z = 0; // (always well clear of this lane)
    this.box(this.x, this.y, -2.5, 5, 5, 'run'); this.z = -5; this.w = 5; this.d = 5;
    const b = [this.x, this.y, -2.5];
    this.teleports.push({ a, b, r: 1.1 });
    for (const p of [a, b]) { this.blocks.push([p[0] - 1.1, p[1] + 0.005, p[2] - 1.1, p[0] + 1.1, p[1] + 0.03, p[2] + 1.1, 'tp']); this.decor.push([p[0] - 0.9, p[1], p[2] - 0.9, p[0] + 0.9, p[1] + 3.2, p[2] + 0.9, 'tpb']); }
    return this;
  }
  // a weapon on a glowing pad: walk over it to swap to that kit
  pickup(kit) {
    this.hop(2.2, 6, 6);
    this.pickups.push({ x: this.x, y: this.y, z: this.z + 3, r: 1.8, kit, w: PK_SIG[kit] });
    this.blocks.push([this.x - 1.6, this.y + 0.005, this.z + 1.4, this.x + 1.6, this.y + 0.03, this.z + 4.6, 'pick']);
    this.kit = kit;
    return this;
  }
  // ---- moving parts

  // a corner: the course turns 90° left or right here (never doubling back on itself)
  turn(dir = 0) {
    if (this.tpUsed) return this;
    if (this.heading) dir = -this.heading; else if (!dir) dir = this.r() < 0.5 ? -1 : 1;
    this.hop(2.2, 6, 6, 0, 0, 'run');
    this.turns.push({ mark: this.mark(), px: this.x, pz: this.z + 3, dir });
    this.heading += dir;
    return this;
  }
  // a slab riding back and forth across a long gap: ride it over
  ferry(len = 12, w = 0.8) {
    this.hop(2, 5, 5);
    const top = this.y, z0 = this.z, s = 3.6, amp = (len - s - 0.8) / 2, mid = z0 - len / 2;
    this.movers.push({ box: [this.x - s / 2, top - 0.6, mid - s / 2, this.x + s / 2, top, mid + s / 2, this.key()], dir: [0, 0, 1], amp, w, ph: Math.PI / 2 });
    this.z = z0 - len;
    return this.hop(0, 5, 5);
  }
  // a row of slabs sliding side to side: hop across as they line up
  sliders(n = 3, amp = 2.8, w = 1.3) {
    this.hop(2, 4, 4);
    for (let i = 0; i < n; i++) {
      const cz = this.adv(2.3, 3, 3);
      this.movers.push({ box: [this.x - 1.5, this.y - 0.6, cz - 1.5, this.x + 1.5, this.y, cz + 1.5, this.key()], dir: [1, 0, 0], amp, w: w * (i % 2 ? -1 : 1), ph: i * 1.1 });
    }
    return this.hop(2.3, 4, 4);
  }
  // a lift going up and down: ride it to the high ledge
  elevator(h = 5) {
    this.hop(2, 5, 5);
    const cz = this.adv(0.9, 3.6, 3.6);
    this.movers.push({ box: [this.x - 1.8, this.y + h / 2 - 0.6, cz - 1.8, this.x + 1.8, this.y + h / 2, cz + 1.8, this.key()], dir: [0, 1, 0], amp: h / 2, w: 0.75, ph: -Math.PI / 2 });
    return this.hop(0.9, 5, 5, h);
  }
  // platforms that crack and drop into the lava a moment after you land (they come back a few seconds later)
  crumbleRun(n = 4, gap = 2.3, size = 3) {
    for (let i = 0; i < n; i++) {
      const cz = this.adv(gap, size, size, i % 3 === 2 ? 0.6 : 0, (i % 2 ? 1 : -1) * this.rr(0, 1.6));
      this.crumbles.push({ box: [this.x - size / 2, this.y - 0.8, cz - size / 2, this.x + size / 2, this.y, cz + size / 2, 'crumble'] });
    }
    return this.hop(2.3, 4.5, 4.5);
  }
  // platforms that blink in and out, two sets taking turns (2.0 s on, 1.2 s off)
  blinkRun(n = 4, gap = 2.4) {
    for (let i = 0; i < n; i++) {
      const cz = this.adv(gap, 3.2, 3.2);
      this.blinks.push({ box: [this.x - 1.6, this.y - 0.7, cz - 1.6, this.x + 1.6, this.y, cz + 1.6, i % 2 ? 'blinkB' : 'blinkA'], period: 3.2, on: 2.0, ph: i % 2 ? 1.6 : 0 });
    }
    return this.hop(2.4, 4.5, 4.5);
  }
  // a big platform with a bar spinning round a post: jump the low bar, crouch or slide under the high one
  sweeper(kind = 'low', w = 1.8) {
    const S = 8;
    this.hop(2.2, S, S);
    const cz = this.z + S / 2, low = kind === 'low';
    this.blocks.push([this.x - 0.35, this.y, cz - 0.35, this.x + 0.35, this.y + (low ? 0.95 : 1.75), cz + 0.35, 'roof']);
    this.sweepers.push({ x: this.x, y: this.y, z: cz, R: S / 2 - 0.2, band: low ? [0.2, 0.7] : [1.2, 1.6], w: w * (this.r() < 0.5 ? -1 : 1), ph: this.rr(0, 6.28) });
    return this;
  }
  // a runway crossed by laser curtains that switch on and off; each gate a beat after the one before
  laserRun(n = 3, period = 2.4) {
    const len = 3 + n * 4.6;
    this.runway(len, 4);
    for (let i = 0; i < n; i++) {
      const zg = this.z + len - 3 - i * 4.6;
      this.lasers.push({ box: [this.x - 2, this.y, zg - 0.08, this.x + 2, this.y + 2.8, zg + 0.08], period, on: period / 2, ph: -i * 0.62 });
      for (const sx of [-1, 1]) this.blocks.push([this.x + sx * 2.18 - 0.18, this.y, zg - 0.22, this.x + sx * 2.18 + 0.18, this.y + 3, zg + 0.22, 'roof']);
    }
    return this;
  }
  // a narrow bridge in a crosswind that pushes you sideways (the wind turns round partway)
  wind(len = 16, s = 3) {
    this.runway(len, 2.4);
    const parts = len > 18 ? 3 : 2, L = len / parts;
    for (let k = 0; k < parts; k++) {
      const z1 = this.z + len - k * L, z0 = z1 - L, sx = (k % 2 ? -1 : 1) * (this.r() < 0.5 ? -1 : 1);
      this.winds.push({ box: [this.x - 7, this.y - 1, z0, this.x + 7, this.y + 6, z1], dir: [sx, 0, 0], s });
    }
    return this.hop(2, 4.5, 4.5);
  }
  // a boost pad at the end of a runway: it flings you across a gap far too wide to jump
  boost(gap = 9) {
    this.runway(8, 4);
    this.boosts.push({ x: this.x, y: this.y, z: this.z + 2, r: 1.5, dir: [0, 0, -1], s: 18, vy: 11 }); // (simulated: ~13.7 m from the pad to the same height)
    this.blocks.push([this.x - 1.5, this.y + 0.005, this.z + 0.5, this.x + 1.5, this.y + 0.03, this.z + 3.5, 'boost']);
    return this.hop(gap, 6, 7);
  }
  // a chain of small islands with lava creatures leaping across every gap
  lavaRun(n = 4) {
    const g0 = this.gaps.length;
    this.hops(n, { gap: [2.4, 3.0], size: [2.8, 3.2] });
    for (const g of this.gaps.slice(g0)) this.leaper(g);
    return this;
  }
  leaper(g, side = this.r() < 0.5 ? -1 : 1) {
    if (g.used) return this; g.used = true;
    const span = 6 + this.r() * 1.5;
    this.enemies.push({ kind: 'leaper', from: [g.x - side * span, g.z], to: [g.x + side * span, g.z], apex: g.y + 1.1 + this.r() * 0.5, period: 3.2 + this.r() * 1.2, air: 1.15, ph: this.r() * 4, tn: g.tn });
    return this;
  }
  spitter(x, z, y, tn = this.turns.length) { this.enemies.push({ kind: 'spitter', x, z, y, period: 2.6 + this.r() * 0.8, ph: this.r() * 2, tn }); return this; }

  // ---- turns: the course is built straight, then everything after each corner is swung round it (last corner first)
  mark() { const m = {}; for (const k of ROT_KEYS) m[k] = this[k].length; return m; }
  applyTurns() {
    for (let t = this.turns.length - 1; t >= 0; t--) {
      const { mark, px, pz, dir } = this.turns[t];
      const P = (x, z) => { const dx = x - px, dz = z - pz; return dir > 0 ? [px + dz, pz - dx] : [px - dz, pz + dx]; };
      const V = (x, z) => (dir > 0 ? [z, -x] : [-z, x]);
      const box = (b) => { const [ax, az] = P(b[0], b[2]), [bx, bz] = P(b[3], b[5]); b[0] = Math.min(ax, bx); b[3] = Math.max(ax, bx); b[2] = Math.min(az, bz); b[5] = Math.max(az, bz); };
      const pt = (o) => { [o.x, o.z] = P(o.x, o.z); if (o.yaw != null) o.yaw += dir * Math.PI / 2; };
      for (const k of ROT_KEYS) for (let i = k === 'enemies' ? 0 : mark[k]; i < this[k].length; i++) {
        const o = this[k][i];
        if (k === 'enemies' && !(t < o.tn)) continue; // (creatures go by the corners passed before their spot)
        if (Array.isArray(o)) { box(o); continue; }
        if (o.box) box(o.box);
        if (o.x != null) pt(o);
        if (o.dir) { const [vx, vz] = V(o.dir[0], o.dir[2]); o.dir[0] = vx; o.dir[2] = vz; }
        if (o.from) { o.from = P(...o.from); o.to = P(...o.to); }
        if (o.a) { const a = P(o.a[0], o.a[2]), b = P(o.b[0], o.b[2]); o.a = [a[0], o.a[1], a[1]]; o.b = [b[0], o.b[1], b[1]]; }
      }
      if (this.goal) pt(this.goal);
    }
    return this;
  }
  check() {
    this.hop(2.2, 6, 6);
    const c = { x: this.x, y: this.y, z: this.z + 3, yaw: 0, r: 3, kit: this.kit, need: this.sec = {} };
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
  ['Dash Chain', 'scythe', 'Island to island.', (c) => c.runway(8).dashHop(9).dashHop(9.2).check().dashHop(9.4).dashHop(9.5)],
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

// ---- generated levels (51 on). Each block of 10 runs every kit once: base, one per tool weapon, and a gauntlet where
// you pick the tools up along the way. Difficulty climbs block by block, only ever inside the tested gap ranges.
const GEN_COUNT = 110;
const ADJ = ['Amber', 'Brisk', 'Cobalt', 'Dizzy', 'Ember', 'Frosty', 'Gilded', 'Hollow', 'Ivory', 'Jade', 'Kinetic', 'Lunar', 'Mossy',
  'Neon', 'Onyx', 'Polar', 'Quartz', 'Rusty', 'Solar', 'Tidal', 'Upper', 'Velvet', 'Windy'];
const NOUN = ['Alley', 'Bridge', 'Canyon', 'Ducts', 'Echo', 'Falls', 'Gardens', 'Heights', 'Isles', 'Junction', 'Keep', 'Ladder', 'Maze',
  'Needles', 'Orbit', 'Pylons', 'Quarry', 'Rafters', 'Spiral', 'Terrace', 'Underpass', 'Vault', 'Walkway', 'Crossing', 'Yard', 'Zenith',
  'Steps', 'Sprint', 'Overlook'];
const ROMAN = (n) => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((o, [v, r]) => { while (n >= v) { o += r; n -= v; } return o; }, '');
const ORDER = ['base', 'daggers', 'rpg', 'fists', 'quill', 'scythe', 'knife', 'twin', 'pick', 'gauntlet'];
const TOOLS = ['daggers', 'rpg', 'fists', 'quill', 'scythe', 'knife', 'twin'];
const TIPS = {
  base: 'No tools: jumps, slides, beams and bounces.',
  daggers: 'Daggers: jump again in mid-air.',
  rpg: 'RPG: E to rocket jump. You get a set number (top left), so make each one count.',
  fists: 'Fists: double jump, and longer slides.',
  quill: 'Quill: E fires a grapple bolt. Aim at the wall behind each far platform. Grapples are limited.',
  scythe: 'Scythe: jump, then E to dash where you look. Dashes are limited.',
  knife: 'Knife: jump, then E to lunge forward. Lunges are limited.',
  twin: 'Twin Fang: jump, then E at the top to blast higher. Blast jumps are limited.',
  pick: 'Walk over the floating weapon to pick it up.',
  gauntlet: 'Pick up each weapon as you reach it. Each one is only good for its own obstacles.',
};
// the moves that need no tool, scaled by d (0 easy .. 1 hard)
const BASE_SEGS = [
  (c, d) => c.hops(3 + Math.round(d * 2), { gap: [1.8 + d * 0.8, 2.6 + d * 1.2], size: [2.8 - d * 0.8, 3.6 - d * 1], dy: [-0.6, 0.8] }),
  (c, d) => c.hops(3 + Math.round(d * 2), { gap: [2.4, 3.0], size: [1.7 - d * 0.4, 2.0 - d * 0.3], dy: [-0.4, 0.8] }),
  (c, d) => c.stairs(3 + Math.round(d * 2), 0.9 + d * 0.2),
  (c, d) => c.zig(4, 2.3, 2.6 - d * 0.4, 3.2),
  (c, d) => c.beam(8 + Math.round(d * 3), 0.8 - d * 0.3).hop(2, 3, 3),
  (c, d) => c.runway(8).hop(4.0 + d * 0.8, 4, 4),
  (c, d) => c.slideGap(6.6 + d * 0.5),
  (c, d) => c.tunnel(10 + Math.round(d * 4)),
  (c, d) => c.pad(5 + Math.round(d * 2)).hops(1),
  (c) => c.tp().hops(1),
  (c, d) => (d > 0.3 ? c.bhop([3.4, 3.2, 3.0]) : c.hops(2)),
];
// the obstacles each tool is for
const TOOL_SEGS = {
  daggers: [(c, d) => c.dblGap(7.4 + d * 0.4), (c, d) => c.dblLedge(2.2 + d * 0.2), (c, d) => c.runway(8).hop(6.6 + d * 0.6, 3.4, 3.4).hop(6.6 + d * 0.6, 3.4, 3.4)],
  rpg: [(c, d) => c.rocketWall(4.4 + d * 0.4), (c, d) => c.rocketGap(8.5 + d, c.rr(0, 1.5))],
  fists: [(c, d) => c.slideGap(7.6 + d * 0.4), (c, d) => c.dblLedge(2.3 + d * 0.1), (c, d) => c.dblGap(7.6 + d * 0.4), (c, d) => c.runway(14).hop(9.4 + d * 0.6, 6, 6)],
  quill: [(c, d) => c.grapple(13 + d * 5, c.rr(0, 3)), (c, d) => c.grapple(11, 4 + d)],
  scythe: [(c, d) => c.dashGap(9 + d * 0.5), (c, d) => c.dashLedge(3.6 + d * 0.2)],
  knife: [(c, d) => c.lungeGap(8.4 + d * 0.4)],
  twin: [(c, d) => c.blastLedge(2.9 + d * 0.2), (c, d) => c.blastGap(8.0 + d * 0.4)],
};
function genLevel(n) {
  const i = n - LEVELS.length - 1, block = Math.floor(i / 10), type = ORDER[i % 10], d = Math.min(1, block / 10 + (i % 10) * 0.004);
  const tool = TOOLS[(block * 3 + i) % TOOLS.length], tool2 = TOOLS[(block * 3 + i + 3) % TOOLS.length];
  const name = type === 'gauntlet' ? `Gauntlet ${ROMAN(block + 5)}` : `${ADJ[(n * 5) % ADJ.length]} ${NOUN[(n * 7) % NOUN.length]}`;
  const kit = type === 'base' || type === 'pick' || type === 'gauntlet' ? 'base' : type;
  const segs = 5 + Math.round(d * 4); // 5 .. 9 obstacles, a checkpoint after every three
  const build = (c) => {
    const base = (k) => { for (let j = 0; j < k; j++) BASE_SEGS[Math.floor(c.r() * BASE_SEGS.length)](c, d); };
    const sig = (t) => { const L = TOOL_SEGS[t]; L[Math.floor(c.r() * L.length)](c, d); };
    if (type === 'base') {
      for (let j = 0; j < segs; j++) { BASE_SEGS[Math.floor(c.r() * BASE_SEGS.length)](c, d); if (j % 3 === 2 && j < segs - 1) c.check(); }
    } else if (type === 'pick' || type === 'gauntlet') {
      const tools = type === 'pick' ? [tool] : [tool, tool2];
      base(2);
      tools.forEach((t, k) => {
        if (k) c.check(); // a checkpoint before each pickup after the first
        c.pickup(t);
        const m = (type === 'pick' ? 3 : 2) + Math.round(d);
        for (let j = 0; j < m; j++) { sig(t); if (type === 'pick' && j === 1 && j < m - 1) c.check(); }
      });
    } else {
      for (let j = 0; j < segs; j++) { (j % 2 ? base(1) : sig(type)); if (j % 3 === 2 && j < segs - 1) c.check(); }
      if (segs % 2 === 0) sig(type); // always end on the tool
    }
  };
  const tip = type === 'pick' ? `${TIPS.pick} ${TIPS[tool]}` : TIPS[type];
  return [name, kit, tip, build];
}
// ---- levels 161-300: the moving-parts era. Every block of 10 brings in one new obstacle and keeps the older ones in the
// mix: moving platforms, crumbling platforms, spinning bars, blinking platforms, laser gates, wind, boost pads, then corners
// everywhere. Lava creatures leap across the gaps (more of them as you go). Levels 200, 250 and 300 are hand-made.
const GEN2_FROM = LEVELS.length + GEN_COUNT + 1; // 161
const GEN2_TO = 300;
const FEATS = ['move', 'crumble', 'sweep', 'blink', 'laser', 'wind', 'boost', 'turn'];
const FEAT_NAME = { move: 'Moving platforms', crumble: 'Crumbling platforms', sweep: 'Spinning bars', blink: 'Blinking platforms', laser: 'Laser gates', wind: 'Crosswinds', boost: 'Boost pads', turn: 'Corners' };
const FEAT_TIP = {
  move: 'Moving platforms: ride them, and jump when they line up.',
  crumble: 'Crumbling platforms drop into the lava just after you land: keep moving.',
  sweep: 'Spinning bars: jump the low ones, crouch or slide under the high ones.',
  blink: 'Blinking platforms: two sets take turns. Jump as the next one appears.',
  laser: 'Laser gates switch on and off: wait for the gap, then run.',
  wind: 'Crosswinds push you sideways: lean into them.',
  boost: 'Boost pads fling you across the big gaps: run straight over them.',
  turn: 'The course turns corners: watch where it goes next.',
};
const FEAT_SEGS = {
  move: [(c, d) => c.ferry(11 + d * 3, 0.75 + d * 0.2), (c, d) => c.sliders(3 + Math.round(d), 2.4 + d, 1.1 + d * 0.5), (c, d) => c.elevator(4.5 + d * 1.5)],
  crumble: [(c, d) => c.crumbleRun(4 + Math.round(d * 3), 2.2 + d * 0.5, 3.2 - d * 0.6)],
  sweep: [(c, d) => c.sweeper('low', 1.5 + d), (c, d) => c.sweeper('high', 1.5 + d), (c, d) => c.sweeper('low', 1.6 + d).sweeper('high', 1.6 + d)],
  blink: [(c, d) => c.blinkRun(4 + Math.round(d * 3), 2.2 + d * 0.5)],
  laser: [(c, d) => c.laserRun(3 + Math.round(d * 2), 2.6 - d * 0.5)],
  wind: [(c, d) => c.wind(14 + d * 8, 2.4 + d * 1.6)],
  boost: [(c, d) => c.boost(8 + d * 2)],
  turn: [(c, d) => c.turn().hops(2 + Math.round(d), { gap: [2, 2.8], size: [2.6, 3.4] })],
};
const ADJ2 = ['Ashen', 'Blazing', 'Cinder', 'Drifting', 'Eclipse', 'Fractured', 'Glass', 'Hazard', 'Iron', 'Jagged', 'Kindled', 'Lava', 'Magma',
  'Night', 'Obsidian', 'Phantom', 'Quaking', 'Radiant', 'Scorched', 'Thunder', 'Umbral', 'Volcanic', 'Warped'];
const NOUN2 = ['Arcade', 'Bastion', 'Circuit', 'Drift', 'Engine', 'Forge', 'Gate', 'Hollow', 'Inferno', 'Jungle', 'Kiln', 'Labyrinth', 'Mill',
  'Nest', 'Outpost', 'Pit', 'Reactor', 'Rift', 'Sanctum', 'Tower', 'Undercroft', 'Vortex', 'Wharf', 'Crucible', 'Yards', 'Zone', 'Spire'];
function genLevel2(n) {
  const i = n - GEN2_FROM, block = Math.floor(i / 10), slot = i % 10;
  const d = Math.min(1, 0.25 + block * 0.055 + slot * 0.006);
  const learned = FEATS.slice(0, Math.min(FEATS.length, block + 1));
  const focus = block < FEATS.length ? FEATS[block] : null; // from 241 on: every level mixes what you've learned
  const tool = TOOLS[(block * 3 + slot) % TOOLS.length], tool2 = TOOLS[(block * 3 + slot + 4) % TOOLS.length];
  const type = slot < 3 ? 'base' : slot < 7 ? 'tool' : slot === 7 ? 'pick' : slot === 8 ? 'remix' : 'gauntlet';
  const kit = type === 'tool' ? tool : 'base';
  const name = type === 'gauntlet' ? `Gauntlet ${ROMAN(block + 16)}` : `${ADJ2[(n * 5) % ADJ2.length]} ${NOUN2[(n * 7) % NOUN2.length]}`;
  const build = (c) => {
    const pool = learned.filter((f) => f !== 'turn'); // (corners come from `turns` below)
    const pickF = () => (focus && focus !== 'turn' && type !== 'remix' && c.r() < 0.6 ? focus : pool[Math.floor(c.r() * pool.length)]);
    const feat = (f = pickF()) => { const L = FEAT_SEGS[f]; L[Math.floor(c.r() * L.length)](c, d); };
    const base = () => BASE_SEGS[Math.floor(c.r() * BASE_SEGS.length)](c, d);
    const sig = (t) => { const L = TOOL_SEGS[t]; L[Math.floor(c.r() * L.length)](c, d); };
    const turns = focus === 'turn' ? 3 : block >= 1 && c.r() < 0.3 + block * 0.03 ? 1 + Math.floor(c.r() * 2) : 0;
    const segs = (type === 'gauntlet' ? 8 : 6) + Math.round(d * 3);
    const turnAt = new Set(Array.from({ length: turns }, () => 1 + Math.floor(c.r() * (segs - 1))));
    const plan = [];
    for (let j = 0; j < segs; j++) {
      if (type === 'tool') plan.push(j % 3 === 1 ? 'sig' : j % 3 === 0 ? 'feat' : c.r() < 0.5 ? 'base' : 'feat');
      else plan.push(j % 2 === 0 ? 'feat' : c.r() < 0.7 ? 'base' : 'feat');
    }
    if (type === 'tool' && !plan.includes('sig')) plan[1] = 'sig';
    const picks = type === 'pick' ? { [Math.floor(segs / 2)]: tool } : type === 'gauntlet' ? { 2: tool, [segs - 3]: tool2 } : {};
    let hold = null; // the tool in hand since its pickup
    for (let j = 0; j < segs; j++) {
      if (picks[j]) { if (j) c.check(); c.pickup(picks[j]); hold = picks[j]; sig(hold); continue; }
      if (turnAt.has(j)) c.turn();
      const p = plan[j];
      if (p === 'sig') sig(kit); else if (p === 'feat') feat(); else if (hold && c.r() < 0.5) sig(hold); else base();
      if (j % 3 === 2 && j < segs - 1 && !picks[j + 1]) c.check();
    }
    if (focus && focus !== 'turn') feat(focus); // always end on the block's new obstacle
  };
  const tip = [focus ? FEAT_TIP[focus] : 'Everything at once.', type === 'tool' ? TIPS[tool] : type === 'pick' || type === 'gauntlet' ? TIPS.pick : 'Watch out for lava creatures.'].join(' ');
  return [name, kit, tip, build];
}
// hand-made milestones
const SPECIAL = {
  200: ['Molten Core', 'base', 'The lava fights back. Time every jump.', (c) => c.lavaRun(5).check().ferry(13, 0.9).sweeper('low', 2.2).check().crumbleRun(5, 2.4, 2.8).turn().lavaRun(4).check().elevator(6).blinkRun(5).check().sweeper('high', 2.4).lavaRun(4)],
  250: ['Storm Spire', 'mixA', 'Wind, lasers and corners. RPG, Daggers and Scythe: switch with 1-3.', (c) => c.wind(18, 3.4).rocketWall(4.6).check().turn().laserRun(4, 2.2).dblGap(7.6).check().turn().wind(20, 3.8).dashGap(9.4).check().sliders(4, 3.2, 1.6).rocketGap(9, 1).check().turn().laserRun(5, 2.0).dblLedge(2.4)],
  300: ['The Final Ascent', 'base', 'Level 300. Everything you have learned, one last time.', (c) => c.boost(10).sweeper('low', 2.4).check().pickup('quill').grapple(16, 2).turn().crumbleRun(5, 2.5, 2.6).check().pickup('daggers').dblGap(7.8).blinkRun(5, 2.6).check().turn().laserRun(5, 2.0).elevator(6).check().pickup('scythe').dashGap(9.5).wind(20, 4).check().turn().sliders(4, 3.4, 1.7).sweeper('high', 2.6).sweeper('low', 2.6).check().pickup('rpg').rocketWall(4.8).lavaRun(5).boost(10)],
};
// lava creatures: from level 51 on, a few leap across the gaps (more as you go); from 101 on, spitters lob fireballs too.
// They come from their own random stream, so the courses themselves are the same as before.
function addCreatures(c, n) {
  if (n < 51) return;
  const r = rng(n * 131 + 17), free = c.gaps.filter((g) => !g.used && g.len >= 1.8 && g.len <= 6.5);
  const leapers = Math.min(free.length, n < 101 ? 1 + Math.floor(r() * 2) : n < 161 ? 2 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2 + (n - 160) / 50));
  for (let k = 0; k < leapers; k++) { const g = free.splice(Math.floor(r() * free.length), 1)[0]; c.leaper(g, r() < 0.5 ? -1 : 1); }
  const spit = n < 101 ? 0 : n < 161 ? (r() < 0.5 ? 1 : 0) : 1 + Math.floor(r() * (1 + (n - 160) / 70));
  const tops = c.blocks.map((b, i) => [b, c.turns.filter((t) => t.mark.blocks <= i).length]).filter(([b]) => b[6] && b[6][0] === 'p' && b[1] === 0 && b[2] < -12 && b[3] - b[0] >= 2.5);
  for (let k = 0; k < spit && tops.length; k++) {
    const [b, tn] = tops.splice(Math.floor(r() * tops.length), 1)[0], side = r() < 0.5 ? -1 : 1;
    c.spitter((side > 0 ? b[3] : b[0]) + side * 5.5, (b[2] + b[5]) / 2, b[4], tn);
  }
}
const levelDef = (n) => (n <= LEVELS.length ? LEVELS[n - 1] : SPECIAL[n] || (n < GEN2_FROM ? genLevel(n) : genLevel2(n)));
export const PARKOUR_COUNT = GEN2_TO;
export const levelName = (n) => levelDef(n)[0];

const CACHE = {};
// level n (1-based) as a map the game can load, plus { loadout, hold, tip, spawn, goal, checks }
export function parkourLevel(n) {
  if (CACHE[n]) return CACHE[n];
  const [name, kit, tip, build] = levelDef(n);
  const T = THEMES[n < GEN2_FROM ? Math.floor((n - 1) / 10) % 5 : 5 + Math.floor((n - GEN2_FROM) / 10) % 5];
  const c = new Course(n * 7919, kit).start();
  build(c);
  c.finish();
  addCreatures(c, n);
  c.applyTurns();
  // the room: walls, ceiling and a lava floor around the whole course
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0;
  const grow = (b) => { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[3]); z0 = Math.min(z0, b[2]); z1 = Math.max(z1, b[5]); top = Math.max(top, b[4]); };
  c.blocks.forEach(grow);
  for (const m of c.movers) { const b = m.box, [dx, dy, dz] = m.dir.map((v) => v * m.amp); grow([b[0] - Math.abs(dx), b[1], b[2] - Math.abs(dz), b[3] + Math.abs(dx), b[4] + Math.abs(dy), b[5] + Math.abs(dz)]); }
  for (const k of ['crumbles', 'blinks']) for (const o of c[k]) grow(o.box);
  for (const e of c.enemies) for (const [x, z] of e.from ? [e.from, e.to] : [[e.x, e.z]]) grow([x - 2, 0, z - 2, x + 2, 0, z + 2]);
  x0 -= 8; x1 += 8; z0 -= 8; z1 += 8;
  const H = top + 14, t = 1;
  const room = [
    [x0 - t, -1, z0 - t, x1 + t, 0, z1 + t, 'floor'],
    [x0 - t, H, z0 - t, x1 + t, H + t, z1 + t, 'wall'],
    [x0 - t, 0, z0 - t, x0, H, z1 + t, 'wall'], [x1, 0, z0 - t, x1 + t, H, z1 + t, 'wall'],
    [x0, 0, z0 - t, x1, H, z0, 'wall'], [x0, 0, z1, x1, H, z1 + t, 'wall'],
  ];
  // invisible walls between teleporter lanes, floor to ceiling, so no tool (rocket jump, grapple, dash) can carry you
  // across to the next lane; grapple bolts and rockets that touch one just vanish (see 'inv' in build.js)
  for (let k = 0; k + 1 < c.lanes.length; k++) {
    const mid = (c.lanes[k].x1 + c.lanes[k + 1].x0) / 2;
    room.push([mid - 0.5, 0, z0, mid + 0.5, H, z1, 'inv']);
  }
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
    palette: { p0: T.p[0], p1: T.p[1], p2: T.p[2], run: T.run, roof: T.roof, wall: '#7a7c92', floor: '#1a1a1a', fin: '#5dff9a', finb: '#5dff9a', cp: '#ffe066', pad: '#ff4fd8', tp: '#5ad1ff', tpb: '#5ad1ff', pick: '#ffb84d', boost: '#3dff8b', crumble: '#c9a27a', blinkA: '#4de1ff', blinkB: '#ff5ad1' },
    surfaces: { p0: 'img:stud', p1: 'img:stud', p2: 'img:stud', run: 'img:stud', roof: 'img:stud', wall: 'gridwall', floor: 'ceiling', inv: 'none', fin: 'glow', cp: 'glow', pad: 'glow', tp: 'glow', pick: 'glow', finb: 'beam', tpb: 'beam', boost: 'glow', crumble: 'img:stud', blinkA: 'img:stud', blinkB: 'img:stud' },
    round: { p0: 0.3, p1: 0.3, p2: 0.3, run: 0.3, roof: 0.3, crumble: 0.3, blinkA: 0.3, blinkB: 0.3 }, // rounded corners (build.js)
    texTile: 2.24, gridTile: 2, // walls and ceiling: the Arena's grey tiles, 2 m each
    liquid: { kind: 'lava', y: 0.5, color: T.lava, size: size + 20 },
    env: { sky: T.sky, fog: 0x000000, fogNear: 200, fogFar: 400, sun: 1.9, sunPos: [16, 22, 12], shadows: size < 140, hemi: 0.75, hemiGround: 0xff7a3a },
    spawns: [{ x: sp.x, z: sp.z, yaw: 0 }], teamSpawns: [[{ x: sp.x, z: sp.z, yaw: 0 }], [{ x: sp.x, z: sp.z, yaw: 0 }]], ffaSpawns: [{ x: sp.x, z: sp.z, yaw: 0 }],
    blocks: [...room, ...c.blocks].map(mv),
    decor: c.decor.map(mv),
    pads: c.pads.map(mp), teleports: c.teleports.map((t) => ({ ...t, a: ma(t.a), b: ma(t.b) })),
    // parkour data
    level: n, tip, ...PK_KITS[kit], kit, spawn: sp, goal: mp(c.goal), checks: c.checks.map(mp), pickups: c.pickups.map(mp),
    // moving parts, run by parkourLive.js
    live: {
      movers: c.movers.map((o) => ({ ...o, box: mv(o.box) })),
      crumbles: c.crumbles.map((o) => ({ ...o, box: mv(o.box) })),
      blinks: c.blinks.map((o) => ({ ...o, box: mv(o.box) })),
      sweepers: c.sweepers.map(mp),
      lasers: c.lasers.map((o) => ({ ...o, box: mv([...o.box, 'laser']) })),
      winds: c.winds.map((o) => ({ ...o, box: mv([...o.box, 'wind']) })),
      boosts: c.boosts.map(mp),
      enemies: c.enemies.map((e) => (e.from ? { ...e, from: [e.from[0] - cx, e.from[1] - cz], to: [e.to[0] - cx, e.to[1] - cz] } : mp(e))),
    },
  };
  return (CACHE[n] = m);
}
