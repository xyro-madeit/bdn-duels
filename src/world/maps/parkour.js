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
  pistol:  { loadout: ['sidekick'], hold: 0 }, // (301 on: for the shoot-targets)
};
// the weapon each kit is built around (shown floating over its pickup)
export const PK_SIG = { daggers: 'daggers', rpg: 'rpg', fists: 'fists', quill: 'quill', scythe: 'scythe', knife: 'knife', twin: 'twinfang', pistol: 'sidekick' };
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
const ROT_KEYS = ['blocks', 'decor', 'pads', 'teleports', 'checks', 'pickups', 'movers', 'crumbles', 'blinks', 'sweepers', 'lasers', 'winds', 'boosts'];
// (301 on: run by parkourPhys.js)
const MECH_KEYS = ['ice', 'slime', 'belts', 'gear', 'launchers', 'kicks', 'zones', 'rings', 'zips', 'plates', 'targets', 'ghosts'];
ROT_KEYS.push(...MECH_KEYS);
const launchV = (h) => Math.sqrt((h - 0.073) * 54 + 2.56); // pad speed for an apex h m above the pad (move.js gravity)
// A slanted launch pad's throw: flown point by point with move.js's gravity (a little hang at the top, heavier on the
// way down). The pad locks your steering for `lock` s, then speed above a run bleeds off at 0.5/s. Returns how far you've
// gone when you come back down through dy.
function flight(H, vy, dy, lock = 0.35) {
  let x = 0, y = 0, t = 0; const dt = 1 / 120;
  for (let i = 0; i < 1200; i++) {
    if (t > lock && H > 7.7) H = 7.4 + (H - 7.4) * Math.exp(-0.5 * dt);
    vy -= 27 * (Math.abs(vy) < 1.6 ? 0.65 : vy < 0 ? 1.15 : 1) * dt;
    x += H * dt; y += vy * dt; t += dt;
    if (vy < 0 && y <= dy) return x;
  }
  return x;
}
// the speed that lands you `dist` m out and dy up, with an apex comfortably over the landing
function solveLaunch(dist, dy) {
  const vy = launchV(Math.max(dy + 2.2, 3.2));
  let lo = 4, hi = 30;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (flight(m, vy, dy) < dist) lo = m; else hi = m; }
  return { s: +((lo + hi) / 2).toFixed(2), vy: +vy.toFixed(2) };
}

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
    // pads
    this.movers = []; this.crumbles = []; this.blinks = []; this.sweepers = []; this.lasers = []; this.winds = []; this.boosts = [];
    this.turns = []; this.heading = 0; this.tpUsed = false;
    for (const k of MECH_KEYS) this[k] = [];
    this.gearNow = null; this.sid = 0; // ice shoes on since the last gear pad; switch ids (plates and targets)
  }
  use(key) { this.sec[key] = (this.sec[key] || 0) + 1; return this; } // this section needs one more of `key`
  rr(a, b) { return a + (b - a) * this.r(); }
  pick(v) { return Array.isArray(v) ? this.rr(v[0], v[1]) : v; }
  key() { this.pi = (this.pi + 1) % 3; return 'p' + this.pi; }
  // a platform as a pillar down to the lava (Roblox-obby style); returns [x0, z0, x1, z1]
  box(cx, top, cz, w, d, key = this.key(), thick = null) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const L = this.lanes[this.lane] || (this.lanes[this.lane] = { x0: 1e9, x1: -1e9 }); L.x0 = Math.min(L.x0, x0); L.x1 = Math.max(L.x1, x1);
    const blk = [x0, thick == null ? 0 : top - thick, z0, x1, top, z1, key];
    this.blocks.push(blk);
    if (key === 'ice' || key === 'slime') this[key].push({ box: blk.slice() }); // (a copy: a corner swings each list once)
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
    const cz = this.z - gap - d / 2;
    this.x += dx; this.y += dy;
    this.z = cz - d / 2; this.w = w; this.d = d;
    return cz;
  }
  start() { this.box(0, this.y, -3.5, 7, 7, 'run'); this.z = -7; this.w = 7; this.d = 7; this.spawn = { x: 0, y: this.y, z: -2, yaw: 0, kit: this.kit, need: this.sec, gear: null }; return this; }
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
      this.blinks.push({ box: [this.x - 1.6, this.y - 0.7, cz - 1.6, this.x + 1.6, this.y, cz + 1.6, i % 2 ? 'blinkB' : 'blinkA'], period: 6.5, on: 3, ph: i % 2 ? 3.25 : 0 }); // (whole for `on` s, cracks for 1 s, crumbles over 1 s, rises back before the next period)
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
  // a chain of small islands
  islandRun(n = 4) { return this.hops(n, { gap: [2.4, 3.0], size: [2.8, 3.2] }); }

  // ---- 301 on: the newer mechanics (parkourPhys.js runs them). Gaps were measured with the move step, and
  // tools/check/parkour_bot.mjs plays every piece in the real game.
  last() { return this.blocks[this.blocks.length - 1]; }
  // keep the course well above the lava before a part that drops you (a trampoline up if not)
  ensureY(min = 7) { if (this.y < min) this.pad(Math.min(7, Math.max(4, min - this.y + 2))); return this; }
  // slime islands: you bounce as you land (~3 m up, ~7 m on); hold jump to bounce higher (~5 m up, ~9 m on)
  slimeRun(n = 3, gap = [3.4, 4.4]) {
    for (let i = 0; i < n; i++) this.hop(this.pick(gap), 3.2, 3.2, 0, this.rr(-1, 1), 'slime');
    return this.hop(this.pick(gap), 4.5, 4.5);
  }
  slimeClimb(n = 3, rise = 2) { this.hop(2.4, 3.2, 3.2, 0, 0, 'slime'); for (let i = 0; i < n; i++) this.hop(2.6, 3.2, 3.2, rise, 0, i < n - 1 ? 'slime' : undefined); return this; }
  slimeHigh(h = 4) { return this.hop(2.4, 3.4, 3.4, 0, 0, 'slime').hop(1.4, 4.5, 4.5, h); } // needs the held-jump bounce
  // conveyor belts: they carry you, and a jump off one keeps the belt's speed
  belt(len, w, dir, s, gap = 2) { this.hop(gap, w, len, 0, 0, 'conv'); this.belts.push({ box: this.last().slice(), dir, s }); return this; }
  beltBoost(s = 4, g = 7) { return this.belt(12, 4, [0, 0, -1], s).hop(g, 5, 5); } // ~8.4 m with the belt behind you (6 without)
  beltAgainst(len = 14, s = 4.5) { return this.belt(len, 3.4, [0, 0, 1], s).hop(2.6, 4, 4); }
  beltSide(len = 16, s = 3, w = 2.6) { // a narrow belt that shoves you sideways, then the other way
    const sx = this.r() < 0.5 ? -1 : 1;
    this.belt(len / 2, w, [sx, 0, 0], s).belt(len / 2, w, [-sx, 0, 0], s, 0);
    return this.hop(2.2, 4, 4);
  }
  // ice shoes: a pad puts them on (35% faster, but everything is slippery), another takes them off
  gearPad(gear) {
    this.hop(2.2, 6, 6);
    this.gear.push({ x: this.x, y: this.y, z: this.z + 3, r: 1.8, gear });
    this.blocks.push([this.x - 1.6, this.y + 0.005, this.z + 1.4, this.x + 1.6, this.y + 0.03, this.z + 4.6, gear ? 'gear' : 'gearoff']);
    this.gearNow = gear;
    return this;
  }
  // with ice shoes on: a run-up and a gap only their speed clears (~7.8 m edge to edge; 6 without)
  iceGap(g = 6.8) { return this.runway(10, 4).hop(g, 5, 5); }
  iceZig(n = 4) { for (let i = 0; i < n; i++) this.hop(2.6, 4.8, 4.8, 0, i % 2 ? 3 : -3); return this; }
  iceShoes(d) { // a whole ice-shoe section: on, two tricks, off
    this.gearPad('ice');
    for (let k = 0; k < 2; k++) (this.r() < 0.6 ? this.iceGap(6.4 + d * 0.6) : this.iceZig(3 + Math.round(d)));
    return this.gearPad(null);
  }
  // ice floors: slippery underfoot (no extra speed)
  iceRun(len = 14, w = 2.6) { return this.hop(2.2, w, len, 0, 0, 'ice').hop(2.2, 3, 3, 0, 0, 'ice').hop(2.4, 2.6, 5, 0, this.r() < 0.5 ? 2 : -2, 'ice').hop(2.2, 4.5, 4.5); }
  // a slanted launch pad: it throws you up and out toward the next platform, `dist` m ahead, dy up and dx sideways
  launch(dist = 12, dy = 0, dx = 0) {
    this.hop(2.2, 5, 5);
    const px = this.x, py = this.y, pz = this.z + 1.6, L = Math.hypot(dx, dist), { s, vy } = solveLaunch(L, dy);
    this.launchers.push({ x: px, y: py, z: pz, r: 1.3, dir: [dx / L, 0, -dist / L], s, vy });
    this.blocks.push([px - 1.3, py + 0.005, pz - 1.3, px + 1.3, py + 0.03, pz + 1.3, 'launch']);
    const w = 6, d = 6;
    this.x = px + dx; this.y = py + dy; this.box(this.x, this.y, pz - dist, w, d);
    this.z = pz - dist - d / 2; this.w = w; this.d = d;
    return this;
  }
  // wall hops: striped walls you kick off in mid-air (jump as you touch one). Each wall once until you land.
  kickWall(x0, y0, z0, x1, y1, z1, dir) { this.blocks.push([x0, y0, z0, x1, y1, z1, 'kick']); this.kicks.push({ box: [x0, y0, z0, x1, y1, z1, 'kick'], dir }); }
  // a gap too long to jump (or slide-jump), a wall along one side: jump into the wall and kick off it
  wallHop(gap = 9, side = this.r() < 0.5 ? -1 : 1) {
    this.runway(8, 4);
    const top = this.y, fx = this.x + side * 2.4, z = this.z, y0 = Math.max(0.6, top - 3.5);
    if (side > 0) this.kickWall(fx, y0, z - 12, fx + 0.6, top + 5, z - 1, [-1, 0, 0]);
    else this.kickWall(fx - 0.6, y0, z - 12, fx, top + 5, z - 1, [1, 0, 0]);
    return this.hop(gap, 5.5, 6, 0, -side * 0.6);
  }
  // a chimney: two walls 3 m apart; kick from one to the other up to the ledge (~1.9 m a kick)
  chimney(h = 6) {
    this.hop(2.2, 3, 4);
    const top = this.y, x = this.x, z = this.z;
    this.kickWall(x - 2.1, top, z, x - 1.5, top + h + 1.2, z + 4, [1, 0, 0]);
    this.kickWall(x + 1.5, top, z, x + 2.1, top + h + 1.2, z + 4, [-1, 0, 0]);
    // the ledge is one solid block from the floor up (a pillar's thin shaft would leave room to climb in under its top)
    const cz = this.adv(0, 3, 4, h); this.box(this.x, this.y, cz, 3, 4, this.key(), h + 0.6);
    return this.hop(2.2, 4, 4);
  }
  // low gravity: a purple haze where you float (~3.4 m jumps, ~12 m long)
  lowGrav(n = 3, d = 0.5) {
    this.runway(6, 4);
    const zs = this.z + 6, ys = this.y, x0 = this.x;
    let ylo = this.y, yhi = this.y, xlo = this.x, xhi = this.x;
    for (let i = 0; i < n; i++) {
      if (this.r() < 0.55) this.hop(7.6 + d * 1.6, 4, 4, 0, this.rr(-2, 2)); else this.hop(2.6, 4, 4, 2.4 + d * 0.4, this.rr(-1.5, 1.5));
      ylo = Math.min(ylo, this.y); yhi = Math.max(yhi, this.y); xlo = Math.min(xlo, this.x); xhi = Math.max(xhi, this.x);
    }
    this.zones.push({ box: [xlo - 7, ylo - 5, this.z, xhi + 7, yhi + 9, zs, 'zone'], g: 0.45 });
    void ys; void x0;
    return this.hop(2.2, 4.5, 4.5);
  }
  // a boost ring just past the edge: jump through it and it fires you across (~13 m)
  ringGap(dy = -1) {
    this.runway(10, 4);
    this.rings.push({ x: this.x, y: this.y + 2.2, z: this.z - 3, R: 1.6, dir: [0, 0, -1], s: 17, vy: 7 });
    return this.hop(10, 6, 6.5, dy);
  }
  // a zipline: jump up and grab it, ride it down, let go at the end (or jump off)
  zipline(len = 24, drop = 5, ghost = null) {
    this.ensureY(drop + 4);
    this.hop(2.2, 5, 6);
    const top = this.y, a = [this.x, top + 2.9, this.z + 1.5], b = [this.x, top - drop + 2.6, this.z - len];
    this.zips.push({ a, b });
    this.y = top - drop;
    if (ghost != null) this.ghosts.push({ box: [this.x - 3, this.y - 0.8, b[2] - 8.5, this.x + 3, this.y, b[2] + 0.5, 'ghost'], id: ghost, at: this.blocks.length });
    else this.box(this.x, this.y, b[2] - 4, 5, 9);
    this.z = b[2] - 8.5; this.w = ghost != null ? 6 : 5; this.d = 9;
    return this;
  }
  // a pressure plate: stand on it and a bridge of ghost platforms turns solid; it lasts `dur` s after you step off
  plate(dur) {
    this.hop(2.2, 5, 5);
    const id = ++this.sid;
    this.plates.push({ box: [this.x - 1.2, this.y, this.z + 1.3, this.x + 1.2, this.y, this.z + 3.7, 'plate'], id, dur });
    return id;
  }
  ghost(id, gap, w, d, dy = 0, dx = 0) {
    const cz = this.adv(gap, w, d, dy, dx);
    this.ghosts.push({ box: [this.x - w / 2, this.y - 0.6, cz - d / 2, this.x + w / 2, this.y, cz + d / 2, 'ghost'], id, at: this.blocks.length }); // (at: its place in the course)
    return this;
  }
  plateBridge(len = 12, slack = 2.5) {
    const n = Math.max(2, Math.round(len / 3.6)), id = this.plate(len / 7.4 + slack);
    for (let i = 0; i < n; i++) this.ghost(id, 0.6, 3, 3);
    return this.hop(0.6, 4.5, 4.5);
  }
  plateIslands(n = 4, slack = 2) {
    const id = this.plate(n * 0.75 + slack);
    for (let i = 0; i < n; i++) this.ghost(id, 2.4, 2.8, 2.8, 0, i % 2 ? 2.6 : -2.6);
    return this.hop(2.4, 4.5, 4.5);
  }
  // a shoot-target on a board: shoot it (any gun) and its ghost platforms turn solid for `dur` s
  target(id, x, y, z, dur, side = 0) {
    const bx = x + side;
    this.blocks.push([bx - 1.4, y - 2.2, z - 0.6, bx + 1.4, y + 2.2, z, 'roof']); // the board
    this.targets.push({ box: [bx - 0.8, y - 0.8, z, bx + 0.8, y + 0.8, z + 0.12, 'target'], dir: [0, 0, 1], id, dur });
  }
  targetBridge(n = 3, dur = 4) {
    this.runway(6, 4);
    const id = ++this.sid, x = this.x, y = this.y;
    for (let i = 0; i < n; i++) this.ghost(id, 2.4, 3, 3, 0, this.rr(-1.5, 1.5));
    this.hop(2.4, 6, 6);
    this.target(id, x, y + 3.4, this.z, dur, 0); // (on the far side of the landing: you shoot it from the start)
    this.x += this.r() < 0.5 ? -4.6 : 4.6; // the way on is round the board
    return this.hop(2.4, 4, 4);
  }
  // THE combo: a slanted pad throws you at a wall, you kick off it, and in the air you shoot a target so a platform
  // appears under you (it holds while you stand on it). Miss the shot and you're in the lava.
  padKickCatch(side = this.r() < 0.5 ? -1 : 1, dur = 2.2) {
    this.ensureY(7);
    this.hop(2.2, 6, 6);
    const x = this.x, y = this.y, z = this.z, id = ++this.sid;
    const L = Math.hypot(0.5, 1);
    this.launchers.push({ x, y, z: z + 1.5, r: 1.3, dir: [side * 0.5 / L, 0, -1 / L], s: 12, vy: 13 });
    this.blocks.push([x - 1.3, y + 0.005, z + 0.2, x + 1.3, y + 0.03, z + 2.8, 'launch']);
    const fx = x + side * 4.6, y0 = Math.max(0.6, y - 4);
    if (side > 0) this.kickWall(fx, y0, z - 22, fx + 0.6, y + 7, z - 2, [-1, 0, 0]); else this.kickWall(fx - 0.6, y0, z - 22, fx, y + 7, z - 2, [1, 0, 0]);
    const cx = x - side * 0.15, cy = y - 1.5;
    this.ghosts.push({ box: [cx - 3.35, cy - 0.8, z - 24, cx + 3.35, cy, z - 15.5, 'ghost'], id, at: this.blocks.length });
    this.target(id, x + side * 0.6, y + 4, z - 30, dur);
    this.x = cx; this.y = cy; this.z = z - 24; this.w = 6.7; this.d = 8.5;
    return this.hop(2.4, 4, 4, 0.5, -side * 5);
  }
  // ride a zipline whose landing is a ghost platform: shoot the target past the end while you ride
  zipCatch(dur = 2.6) {
    const id = ++this.sid;
    this.zipline(26, 5, id);
    this.target(id, this.x, this.y + 3.2, this.z - 5, dur);
    return this.hop(2.4, 4, 4, 0.5, this.r() < 0.5 ? -5 : 5);
  }
  // bounce on slime to reach a zipline too high to jump to
  slimeZip() {
    this.ensureY(9);
    this.hop(2.4, 3.4, 3.4, 0, 0, 'slime');
    const top = this.y, a = [this.x, top + 4.6, this.z + 1.7], b = [this.x, top - 2.4, this.z - 22];
    this.zips.push({ a, b });
    this.y = top - 5; this.box(this.x, this.y, b[2] - 4, 5, 9); this.z = b[2] - 8.5; this.w = 5; this.d = 9;
    return this;
  }
  // ice shoes onto a slanted pad: the slide makes you work to stop on it
  iceLaunch(d) { return this.gearPad('ice').iceZig(2).launch(12 + d * 3, this.rr(-1, 1.5), this.rr(-2, 2)).gearPad(null); }
  // a belt into a ring: the belt's speed gets you to the ring
  beltRing() { this.belt(12, 4, [0, 0, -1], 4); this.rings.push({ x: this.x, y: this.y + 2.2, z: this.z - 3, R: 1.6, dir: [0, 0, -1], s: 17, vy: 7 }); return this.hop(10.5, 6, 6.5, -1); }
  // platforms circling a point (carousel) or turning like a big wheel (ferris): ride one round to the far side
  carousel(R = 4.6, w = 0.7, n = 3) {
    this.hop(2.2, 5, 5);
    const cz = this.z - 2.2 - 1.5 - R, key = this.key();
    for (let k = 0; k < n; k++) this.movers.push({ box: [this.x - 1.5, this.y - 0.6, cz - 1.5, this.x + 1.5, this.y, cz + 1.5, key], orbit: { R, plane: 'h' }, dir: [0, 0, 1], amp: R, w, ph: (k * Math.PI * 2) / n });
    this.z = cz - R - 1.5;
    return this.hop(2.2, 5, 5);
  }
  ferris(R = 3.6, w = 0.55) {
    this.hop(2.2, 5, 5);
    const y = this.y, cz = this.z - R - 1.8, key = this.key();
    for (let k = 0; k < 2; k++) this.movers.push({ box: [this.x - 1.5, y + R - 0.6, cz - 1.5, this.x + 1.5, y + R, cz + 1.5, key], orbit: { R, plane: 'v' }, dir: [0, 0, 1], amp: R, w, ph: k * Math.PI });
    this.y = y + 2 * R - 0.4; this.z = cz - R - 1.8 + 0; this.box(this.x, this.y, this.z - 2.5, 5, 5); this.z -= 5; this.w = 5; this.d = 5;
    return this;
  }

  // ---- turns: the course is built straight, then everything after each corner is swung round it (last corner first)
  mark() { const m = {}; for (const k of ROT_KEYS) m[k] = this[k].length; return m; }
  applyTurns() {
    for (let t = this.turns.length - 1; t >= 0; t--) {
      const { mark, px, pz, dir } = this.turns[t];
      const P = (x, z) => { const dx = x - px, dz = z - pz; return dir > 0 ? [px + dz, pz - dx] : [px - dz, pz + dx]; };
      const V = (x, z) => (dir > 0 ? [z, -x] : [-z, x]);
      const box = (b) => { const [ax, az] = P(b[0], b[2]), [bx, bz] = P(b[3], b[5]); b[0] = Math.min(ax, bx); b[3] = Math.max(ax, bx); b[2] = Math.min(az, bz); b[5] = Math.max(az, bz); };
      const pt = (o) => { [o.x, o.z] = P(o.x, o.z); if (o.yaw != null) o.yaw += dir * Math.PI / 2; };
      for (const k of ROT_KEYS) for (let i = mark[k]; i < this[k].length; i++) {
        const o = this[k][i];
        if (Array.isArray(o)) { box(o); continue; }
        if (o.box) box(o.box);
        if (o.x != null) pt(o);
        if (o.dir) { const [vx, vz] = V(o.dir[0], o.dir[2]); o.dir[0] = vx; o.dir[2] = vz; }
        if (o.a) { const a = P(o.a[0], o.a[2]), b = P(o.b[0], o.b[2]); o.a = [a[0], o.a[1], a[1]]; o.b = [b[0], o.b[1], b[1]]; }
      }
      if (this.goal) pt(this.goal);
    }
    return this;
  }
  check() {
    this.hop(2.2, 6, 6);
    const c = { x: this.x, y: this.y, z: this.z + 3, yaw: 0, r: 3, kit: this.kit, need: this.sec = {}, gear: this.gearNow };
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
// everywhere. Levels 200, 250 and 300 are hand-made.
const GEN2_FROM = LEVELS.length + GEN_COUNT + 1; // 161
const GEN2_TO = 300;
const FEATS = ['move', 'crumble', 'sweep', 'blink', 'laser', 'wind', 'boost', 'turn'];
const FEAT_NAME = { move: 'Moving platforms', crumble: 'Crumbling platforms', sweep: 'Spinning bars', blink: 'Timed platforms', laser: 'Laser gates', wind: 'Crosswinds', boost: 'Boost pads', turn: 'Corners' };
const FEAT_TIP = {
  move: 'Moving platforms: ride them, and jump when they line up.',
  crumble: 'Crumbling platforms drop into the lava just after you land: keep moving.',
  sweep: 'Spinning bars: jump the low ones, crouch or slide under the high ones.',
  blink: 'Timed platforms crack, crumble into the lava and rise again. Two sets take turns: cross on the whole ones.',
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
  const tip = [focus ? FEAT_TIP[focus] : 'Everything at once.', type === 'tool' ? TIPS[tool] : type === 'pick' || type === 'gauntlet' ? TIPS.pick : 'Mind the lava.'].join(' ');
  return [name, kit, tip, build];
}
// ---- levels 301-500: new mechanics. Each block of 10 brings in one (slime, belts, ice shoes, slanted pads, wall hops,
// low gravity, boost rings, ziplines, pressure plates, shoot-targets, orbiting platforms, then combos of them), and from
// 421 on every level mixes all of them with the older moving parts. Levels 350, 400, 450 and 500 are hand-made.
const GEN3_FROM = 301;
const GEN3_TO = 500;
const FEATS3 = ['slime', 'belt', 'ice', 'launch', 'kick', 'lowg', 'ring', 'zip', 'plate', 'target', 'orbit', 'combo'];
const FEAT3_TIP = {
  slime: 'Slime bounces you as you land. Hold jump for a higher bounce, hold crouch to stop.',
  belt: 'Conveyor belts carry you. Jump off one going your way and you fly further.',
  ice: 'Ice shoes: 35% faster, but everything is slippery. Ice floors are slippery too.',
  launch: 'Slanted launch pads throw you up and out. Let them carry you, then steer onto the landing.',
  kick: 'Wall hops: jump into a striped wall, then press jump as you touch it to kick off. Chimneys: kick side to side up.',
  lowg: 'Low gravity: inside the purple haze you float. Jumps go much higher and further.',
  ring: 'Boost rings: jump through one and it fires you across the gap.',
  zip: 'Ziplines: jump up to grab the cable. Jump to let go, or ride it to the end.',
  plate: 'Pressure plates: stand on one and the ghost platforms turn solid for a few seconds. Run!',
  target: 'Shoot the target and its ghost platforms turn solid for a few seconds.',
  orbit: 'Orbiting platforms: hop on, ride round to the far side, hop off.',
  combo: 'Combos: pad, wall hop, then shoot the target in mid-air so a platform catches you.',
};
const FEAT3_SEGS = {
  slime: [(c, d) => c.slimeRun(3 + Math.round(d * 2), [3.4, 3.9 + d * 0.6]), (c, d) => c.slimeClimb(3, 1.8 + d * 0.4), (c, d) => c.slimeHigh(3.6 + d * 0.7)],
  belt: [(c, d) => c.beltBoost(4, 6.6 + d * 0.8), (c, d) => c.beltAgainst(12 + d * 4, 4 + d), (c, d) => c.beltSide(14 + d * 6, 2.2 + d)],
  ice: [(c, d) => c.iceShoes(d), (c, d) => c.iceRun(12 + d * 6, 2.8 - d * 0.6)],
  launch: [(c, d) => c.launch(10 + d * 5, c.rr(-1, 2), c.rr(-3, 3) * d), (c, d) => c.launch(10 + d * 3, c.rr(0, 2)).launch(11 + d * 4, c.rr(-1, 1), c.rr(-2, 2))],
  kick: [(c, d) => c.wallHop(8.8 + d * 0.6), (c, d) => c.chimney(4.4 + d * 2.4)],
  lowg: [(c, d) => c.lowGrav(2 + Math.round(d * 2), d)],
  ring: [(c) => c.ensureY(6).ringGap(c.rr(-2, 0))],
  zip: [(c, d) => c.zipline(20 + d * 8, 3.5 + d * 2)],
  plate: [(c, d) => c.plateBridge(10 + d * 6, 3 - d * 1.2), (c, d) => c.plateIslands(4 + Math.round(d * 2), 2.4 - d * 0.8)],
  target: [(c, d) => c.targetBridge(3 + Math.round(d * 2), 4.2 - d)],
  orbit: [(c, d) => c.carousel(4.2 + d, 0.6 + d * 0.3, 3), (c, d) => c.ferris(3.4 + d * 0.6, 0.5 + d * 0.2)],
  combo: [(c) => c.padKickCatch(), (c) => c.zipCatch(), (c) => c.slimeZip(), (c, d) => c.iceLaunch(d), (c) => c.beltRing()],
};
const GUNS3 = new Set(['target']); // features that need a gun in hand
const GUN_COMBOS = [0, 1]; // padKickCatch, zipCatch
const ADJ3 = ['Arctic', 'Bouncing', 'Chrome', 'Dazzling', 'Electric', 'Floating', 'Glacial', 'Humming', 'Icy', 'Jolting', 'Kinetic', 'Luminous',
  'Magnetic', 'Nimble', 'Orbital', 'Prism', 'Quicksilver', 'Rubber', 'Sliding', 'Turbo', 'Uplift', 'Vapor', 'Whirling'];
const NOUN3 = ['Atrium', 'Belts', 'Cables', 'Depot', 'Express', 'Foundry', 'Gondola', 'Hangar', 'Icefield', 'Jetstream', 'Kickway', 'Lift', 'Monorail',
  'Nexus', 'Orbit', 'Pistons', 'Quay', 'Rings', 'Skyway', 'Transit', 'Updraft', 'Viaduct', 'Wheelhouse', 'Crossfire', 'Yard', 'Ziprun', 'Slipway'];
function genLevel3(n) {
  const i = n - GEN3_FROM, block = Math.floor(i / 10), slot = i % 10;
  const d = Math.min(1, 0.3 + block * 0.04 + slot * 0.005);
  const learned = FEATS3.slice(0, Math.min(FEATS3.length, block + 1));
  const focus = block < FEATS3.length ? FEATS3[block] : null; // from 421 on: every level mixes what you've learned
  const tool = TOOLS[(block * 3 + slot) % TOOLS.length], tool2 = TOOLS[(block * 3 + slot + 2) % TOOLS.length];
  const type = slot < 6 ? 'focus' : slot < 8 ? 'tool' : slot === 8 ? 'remix' : 'gauntlet';
  const gunLevel = type === 'focus' && focus === 'target';
  const kit = type === 'tool' ? tool : gunLevel ? 'pistol' : 'base';
  const name = type === 'gauntlet' ? `Gauntlet ${ROMAN(block + 30)}` : `${ADJ3[(n * 5) % ADJ3.length]} ${NOUN3[(n * 7) % NOUN3.length]}`;
  const build = (c) => {
    const old = FEATS.filter((f) => f !== 'turn'); // the moving parts from 161-300
    const pool = learned.filter((f) => type !== 'tool' || !GUNS3.has(f));
    const pickF = () => (focus && type === 'focus' && c.r() < 0.65 ? focus : pool[Math.floor(c.r() * pool.length)]);
    let hold = type === 'tool' ? tool : null;
    const gun = () => { if (c.kit !== 'pistol') { c.pickup('pistol'); hold = null; } };
    const feat = (f = pickF()) => {
      let L = FEAT3_SEGS[f], k = Math.floor(c.r() * L.length);
      if (f === 'combo' && type === 'tool' && GUN_COMBOS.includes(k)) k = 2 + Math.floor(c.r() * 3); // (no gun in hand)
      if (GUNS3.has(f) || (f === 'combo' && GUN_COMBOS.includes(k))) gun();
      L[k](c, d);
    };
    const oldFeat = () => { const L = FEAT_SEGS[old[Math.floor(c.r() * old.length)]]; L[Math.floor(c.r() * L.length)](c, d); };
    const base = () => BASE_SEGS[Math.floor(c.r() * BASE_SEGS.length)](c, d);
    const sig = (t) => { const L = TOOL_SEGS[t]; L[Math.floor(c.r() * L.length)](c, d); };
    const turns = block >= 2 && c.r() < 0.25 + block * 0.02 ? 1 + Math.floor(c.r() * 2) : 0;
    const segs = (type === 'gauntlet' ? 8 : 6) + Math.round(d * 2);
    const turnAt = new Set(Array.from({ length: turns }, () => 1 + Math.floor(c.r() * (segs - 1))));
    const picks = type === 'gauntlet' ? { 2: tool, [segs - 3]: tool2 } : {};
    for (let j = 0; j < segs; j++) {
      if (picks[j]) { if (j) c.check(); c.pickup(picks[j]); hold = picks[j]; sig(hold); continue; }
      if (turnAt.has(j)) c.turn();
      const roll = c.r();
      if (type === 'tool' && j % 3 === 1) sig(tool);
      else if (j % 2 === 0 || roll < 0.45) feat();
      else if (block >= 12 && roll < 0.7) oldFeat();
      else if (hold && roll < 0.85) sig(hold);
      else base();
      if (j % 3 === 2 && j < segs - 1 && !picks[j + 1]) c.check();
    }
    if (focus) feat(focus); // always end on the block's new mechanic
  };
  const tip = [focus ? FEAT3_TIP[focus] : 'Everything at once.', type === 'tool' ? TIPS[tool] : type === 'gauntlet' ? TIPS.pick : ''].join(' ').trim();
  return [name, kit, tip, build];
}
// hand-made milestones
const SPECIAL = {
  200: ['Molten Core', 'base', 'Islands, ferries, spinning bars and crumbling floors. Time every jump.', (c) => c.islandRun(5).check().ferry(13, 0.9).sweeper('low', 2.2).check().crumbleRun(5, 2.4, 2.8).turn().islandRun(4).check().elevator(6).blinkRun(5).check().sweeper('high', 2.4).islandRun(4)],
  250: ['Storm Spire', 'mixA', 'Wind, lasers and corners. RPG, Daggers and Scythe: switch with 1-3.', (c) => c.wind(18, 3.4).rocketWall(4.6).check().turn().laserRun(4, 2.2).dblGap(7.6).check().turn().wind(20, 3.8).dashGap(9.4).check().sliders(4, 3.2, 1.6).rocketGap(9, 1).check().turn().laserRun(5, 2.0).dblLedge(2.4)],
  300: ['The Final Ascent', 'base', 'Level 300. Everything you have learned, one last time.', (c) => c.boost(10).sweeper('low', 2.4).check().pickup('quill').grapple(16, 2).turn().crumbleRun(5, 2.5, 2.6).check().pickup('daggers').dblGap(7.8).blinkRun(5, 2.6).check().turn().laserRun(5, 2.0).elevator(6).check().pickup('scythe').dashGap(9.5).wind(20, 4).check().turn().sliders(4, 3.4, 1.7).sweeper('high', 2.6).sweeper('low', 2.6).check().pickup('rpg').rocketWall(4.8).islandRun(5).boost(10)],
  // 301 on
  350: ['Wall Hop Tower', 'base', 'Wall hops all the way up. Jump into a striped wall and jump again as you touch it.', (c) => c.chimney(5).wallHop(9, 1).check().chimney(6.5).wallHop(9.2, -1).check().launch(12, 1, 2).chimney(7).wallHop(9.4, 1)],
  400: ['Catch Me', 'pistol', 'Launch pad, wall hop, then shoot the target in mid-air so a platform catches you.', (c) => c.launch(11, 0.5).padKickCatch(1).check().zipCatch().check().targetBridge(4, 3.4).padKickCatch(-1).check().padKickCatch(1)],
  450: ['Frozen Circuit', 'base', 'Ice shoes, belts and slime. Mind your footing.', (c) => c.gearPad('ice').iceGap(6.9).iceZig(4).gearPad(null).check().beltBoost(4, 7.2).slimeRun(4, [3.6, 4.4]).check().iceRun(16, 2.4).beltSide(18, 3).check().iceLaunch(0.8).slimeHigh(4.2).ringGap(-1)],
  500: ['The Last Leap', 'base', 'Level 500. Every trick there is, one last time.', (c) => c.slimeRun(3).beltBoost(4, 7.2).check().gearPad('ice').iceGap(7).gearPad(null).launch(14, 1, 3).check().wallHop(9.4).chimney(6.5).check().lowGrav(4, 1).ringGap(-1.5).check().zipline(26, 5).plateIslands(6, 1.6).check().pickup('pistol').targetBridge(5, 3.2).padKickCatch(1).check().zipCatch().carousel(5, 0.85).ferris(4, 0.65).check().padKickCatch(-1).slimeZip().beltRing()],
};
const levelDef = (n) => (n <= LEVELS.length ? LEVELS[n - 1] : SPECIAL[n] || (n < GEN2_FROM ? genLevel(n) : n < GEN3_FROM ? genLevel2(n) : genLevel3(n)));
export const PARKOUR_COUNT = GEN3_TO;
export const levelName = (n) => (n < 1 ? 'Test' : levelDef(n)[0]);

const CACHE = {};
// level n (1-based) as a map the game can load, plus { loadout, hold, tip, spawn, goal, checks }
export function parkourLevel(n) {
  if (CACHE[n]) return CACHE[n];
  return (CACHE[n] = buildLevel(n, levelDef(n)));
}
// a one-off course from a build function, numbered 0 (for testing pieces: BDN.pkLoad(parkourCustom((c) => c.chimney(6))))
export function parkourCustom(build, kit = 'base', name = 'Test', seed = 1) { return buildLevel(0, [name, kit, '', build], seed); }
function buildLevel(n, [name, kit, tip, build], seed = n) {
  const T = THEMES[n < 1 ? 0 : n < GEN2_FROM ? Math.floor((n - 1) / 10) % 5 : n < GEN3_FROM ? 5 + Math.floor((n - GEN2_FROM) / 10) % 5 : Math.floor((n - GEN3_FROM) / 10 * 3) % THEMES.length];
  const c = new Course(seed * 7919, kit).start();
  build(c);
  c.finish();
  c.applyTurns();
  // the room: walls, ceiling and a lava floor around the whole course
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0;
  const grow = (b) => { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[3]); z0 = Math.min(z0, b[2]); z1 = Math.max(z1, b[5]); top = Math.max(top, b[4]); };
  c.blocks.forEach(grow);
  for (const m of c.movers) {
    const b = m.box, [dx, dy, dz] = m.orbit ? (m.orbit.plane === 'h' ? [m.amp, 0, m.amp] : [m.dir[0] * m.amp, m.amp, m.dir[2] * m.amp]) : m.dir.map((v) => v * m.amp);
    grow([b[0] - Math.abs(dx), b[1], b[2] - Math.abs(dz), b[3] + Math.abs(dx), b[4] + Math.abs(dy), b[5] + Math.abs(dz)]);
  }
  for (const k of ['crumbles', 'blinks', 'ghosts', 'targets']) for (const o of c[k]) grow(o.box);
  for (const z of c.zips) { grow([...z.a, ...z.a]); grow([...z.b, ...z.b]); }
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
    id: 'pk' + n, name: `${n}. ${name}`, parkour: true, size, noGround: true, killY: -6, pillars: true, outlines: true, // (pillars.js)
    bounds: { x0, x1, z0, z1 },
    palette: { p0: T.p[0], p1: T.p[1], p2: T.p[2], run: T.run, roof: T.roof, wall: '#7a7c92', floor: '#1a1a1a', fin: '#5dff9a', finb: '#5dff9a', cp: '#ffe066', pad: '#ff4fd8', tp: '#5ad1ff', tpb: '#5ad1ff', pick: '#ffb84d', boost: '#3dff8b', crumble: '#c9a27a', blinkA: '#4de1ff', blinkB: '#ff5ad1',
      ice: '#bdeeff', slime: '#6dff4d', conv: '#3b4150', kick: '#ff9f1c', gear: '#9be7ff', gearoff: '#ff8a8a', launch: '#ffde3d', ghost: '#7cf3ff' },
    surfaces: { p0: 'img:stud', p1: 'img:stud', p2: 'img:stud', run: 'img:stud', roof: 'img:stud', wall: 'gridwall', floor: 'ceiling', inv: 'none', fin: 'glow', cp: 'glow', pad: 'glow', tp: 'glow', pick: 'glow', finb: 'beam', tpb: 'beam', boost: 'glow', crumble: 'img:stud', blinkA: 'img:stud', blinkB: 'img:stud',
      ice: 'soft', slime: 'soft', conv: 'plain', kick: 'img:stud', gear: 'glow', gearoff: 'glow', launch: 'glow', ghost: 'plain' },
    round: { p0: 0.3, p1: 0.3, p2: 0.3, run: 0.3, roof: 0.3, crumble: 0.3, blinkA: 0.3, blinkB: 0.3, ice: 0.3, slime: 0.45, conv: 0.15, kick: 0.15 }, // rounded corners (build.js)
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
      ...Object.fromEntries(MECH_KEYS.map((k) => [k, c[k].map((o) => ({ ...o, ...(o.box && { box: mv(o.box) }), ...(o.x != null && { x: o.x - cx, z: o.z - cz }), ...(o.a && { a: ma(o.a), b: ma(o.b) }) }))])),
    },
  };
  return m;
}
