// Weapon stats. Angles in degrees, times in seconds, distances in metres, damage per bullet/pellet.
// Tuned to Roblox Rivals (150 HP): same damage, fire rate, reload, equip time and move speed where Rivals has a
// counterpart. Rivals distances are in studs; Rivals walks 16 studs/s and we walk 7.4 m/s, so 1 stud = 7.4 / 16 m.
// Shotgun / Twin Fang: a full pellet group up close is 80, so two blasts kill. Longshot: headshot = elimination.
// Melee: faster swings hit softer. Weapons with `skin: true` are hidden (future skins of another weapon).
//
// kind: auto | semi | burst | pump | spin | proj | melee | util
// inspect: how the toss-and-catch spins it  { axis: 'x'|'y'|'z', turns, height }

export const STUD = 7.4 / 16; // metres per Rivals stud

const gun = (o) => ({
  head: 1.6, falloff: [30, 60, 0.8], range: 200,
  spreadHip: 1.5, spreadAds: 0.1, spreadMove: 1.2, spreadAir: 3.0, bloomPer: 0.12, bloomMax: 1.2,
  adsTime: 0.25, adsZoom: 1.3, adsSens: 0.85, equip: 0.4, pellets: 1,
  magOutAt: 0.22, magInAt: 0.62,
  recoil: { up: [0.6], side: 0.25, recover: 10 },
  kick: 0.03, kickRot: 0.05, shake: 0.004,
  inspect: { axis: 'x', turns: 1, height: 0.42 },
  ...o,
});

export const WEAPONS = {
  // ---------------- primaries
  striker: gun({
    id: 'striker', name: 'Striker', slot: 'primary', kind: 'auto', desc: 'Full-auto rifle. Steady all-rounder.',
    dmg: 12, head: 1.25, rate: 0.1, mag: 30, reserve: 120, reload: 1.5, reloadEmpty: 1.9, falloff: [50 * STUD, 200 * STUD, 0.5],
    recoil: { up: [0.45, 0.55, 0.65, 0.75, 0.8, 0.75, 0.7, 0.65], side: 0.32, recover: 9 },
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.12, sightY: 0.1 },
  }),
  triburst: gun({
    id: 'triburst', name: 'Tri-Burst', slot: 'primary', kind: 'burst', desc: '3-round burst rifle. Reward for precise taps.',
    dmg: 20, head: 1.25, rate: 0.08, burst: 3, burstDelay: 0.6, mag: 12, reserve: 60, reload: 1.6, reloadEmpty: 2.0, equip: 0.75,
    spreadHip: 1.8, adsZoom: 1.45, adsTime: 0.28,
    recoil: { up: [0.5, 0.6, 0.7], side: 0.18, recover: 12 },
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.13, sightY: 0.1 },
    inspect: { axis: 'z', turns: 2, height: 0.4 },
  }),
  wasp: gun({
    id: 'wasp', name: 'Wasp', slot: 'primary', kind: 'auto', desc: 'Fast SMG. Melts up close, falls off fast.',
    dmg: 9, head: 1.25, rate: 0.06, mag: 30, reserve: 120, reload: 1.5, reloadEmpty: 1.8,
    falloff: [12, 30, 0.6], range: 120, spreadHip: 2.0, spreadAds: 0.35, spreadMove: 0.6, adsZoom: 1.15, adsTime: 0.18, equip: 0.5,
    recoil: { up: [0.3, 0.35, 0.4], side: 0.4, recover: 12 },
    vm: { hip: [0.12, -0.13, -0.26], adsZ: -0.16, sightY: 0.075 },
    inspect: { axis: 'y', turns: 2, height: 0.45 },
  }),
  breacher: gun({
    id: 'breacher', name: 'Shotgun', slot: 'primary', kind: 'pump', desc: 'Pump shotgun. Two pumps up close.',
    dmg: 8, head: 1.5, pellets: 10, rate: 0.7, mag: 6, reserve: 30, shellTime: 0.45, reload: 0.45, reloadEmpty: 0.45, equip: 0.6,
    falloff: [4, 14, 0.3], range: 45, spreadHip: 4.5, spreadAds: 3.4, spreadMove: 0.5, spreadAir: 1, bloomPer: 0, adsZoom: 1.1,
    recoil: { up: [3.2], side: 0.6, recover: 16 }, kick: 0.07, kickRot: 0.2, shake: 0.012,
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.16, sightY: 0.07 },
  }),
  twinfang: gun({
    id: 'twinfang', name: 'Twin Fang', slot: 'primary', kind: 'semi', desc: 'Double-barrel. Two huge blasts, then reload.',
    dmg: 8, head: 1.5, pellets: 10, rate: 0.12, mag: 2, reserve: 18, reload: 1.7, reloadEmpty: 1.7, magOutAt: 0.3, magInAt: 0.7, equip: 0.6,
    falloff: [5, 14, 0.3], range: 35, spreadHip: 6, spreadAds: 5, spreadMove: 0.5, spreadAir: 1, bloomPer: 0, adsZoom: 1.08,
    recoil: { up: [3.8], side: 0.8, recover: 14 }, kick: 0.08, kickRot: 0.24, shake: 0.016,
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.16, sightY: 0.06 },
    inspect: { axis: 'x', turns: -1, height: 0.38 },
  }),
  longshot: gun({
    id: 'longshot', name: 'Longshot', slot: 'primary', kind: 'semi', desc: 'Bolt sniper. Headshot = elimination.',
    dmg: 50, head: 3.0, rate: 1.5, mag: 5, reserve: 15, reload: 1.8, reloadEmpty: 2.13,
    falloff: [200, 300, 1], range: 400, spreadHip: 6, spreadAds: 0, spreadMove: 3, spreadAir: 6, bloomPer: 0,
    adsZoom: 3.6, adsTime: 0.35, adsSens: 0.4, scope: true, equip: 1.15,
    recoil: { up: [2.6], side: 0.3, recover: 6 }, kick: 0.06, kickRot: 0.16, shake: 0.01,
    vm: { hip: [0.13, -0.13, -0.3], adsZ: -0.2, sightY: 0.1 },
  }),
  quill: gun({
    id: 'quill', name: 'Quill', slot: 'primary', kind: 'proj', desc: 'Crossbow. Bolts drop a little; headshots hit double.',
    dmg: 37.5, head: 2.0, rate: 0.15, mag: 1, reserve: 20, reload: 1.15, reloadEmpty: 1.15, autoReload: true, equip: 1.15,
    proj: { speed: 90, gravity: 4, model: 'bolt' }, spreadHip: 1.2, spreadAds: 0, bloomPer: 0, adsZoom: 1.6,
    recoil: { up: [1.0], side: 0.1, recover: 10 }, kick: 0.04, kickRot: 0.06,
    vm: { hip: [0.13, -0.13, -0.28], adsZ: -0.15, sightY: 0.08 },
    inspect: { axis: 'y', turns: 1, height: 0.36 },
  }),
  buzzsaw: gun({
    id: 'buzzsaw', name: 'Buzzsaw', slot: 'primary', kind: 'spin', desc: 'Minigun. Spin up, then shred. Slows you down.',
    dmg: 8, head: 1.25, rate: 0.05, spinUp: 0.8, mag: 300, reserve: 0, reload: 0, reloadEmpty: 0, 
    falloff: [15, 40, 0.6], range: 150, spreadHip: 2.4, spreadAds: 1.4, bloomPer: 0.03, bloomMax: 1, adsZoom: 1.1, equip: 1.0,
    recoil: { up: [0.12], side: 0.25, recover: 14 }, kick: 0.012, kickRot: 0.015, shake: 0.003,
    vm: { hip: [0.12, -0.16, -0.32], adsZ: -0.25, sightY: 0.12 },
    inspect: { axis: 'z', turns: 1, height: 0.2 },
  }),

  // ---------------- secondaries
  rpg: gun({
    id: 'rpg', name: 'RPG', slot: 'primary', kind: 'proj', desc: 'Rocket launcher. 50 direct (100 critical), big splash, and the blast throws you up and forward.',
    dmg: 50, head: 2, rate: 0.25, mag: 1, reserve: 17, reload: 1.04, reloadEmpty: 1.04, autoReload: true,
    proj: { speed: 42, gravity: 1.5, model: 'rocket', splash: { r: 16 * STUD, dmg: 50, kb: 15 } }, spreadHip: 0.5, spreadAds: 0, bloomPer: 0, adsZoom: 1.2, adsTime: 0.3,
    recoil: { up: [4.0], side: 0.3, recover: 9 }, kick: 0.1, kickRot: 0.26, shake: 0.02, equip: 1.0,
    vm: { hip: [0.17, -0.17, -0.46], adsZ: -0.36, sightY: 0.142 },
    inspect: { axis: 'z', turns: 1, height: 0.3 },
  }),
  glasscannon: gun({
    id: 'glasscannon', name: 'Glass Cannon', slot: 'secondary', kind: 'semi', desc: 'One crystal round. 150 damage anywhere it lands.',
    dmg: 150, head: 1, rate: 0.6, mag: 1, reserve: 0, reload: 1.5, reloadEmpty: 1.5, glass: true, openLock: true,
    range: 220, falloff: [999, 1000, 1], spreadHip: 0.9, spreadAds: 0, spreadMove: 0.6, bloomPer: 0, adsZoom: 1.35, adsTime: 0.22, equip: 1.0,
    recoil: { up: [5.5], side: 0.4, recover: 8 }, kick: 0.09, kickRot: 0.35, shake: 0.016,
    vm: { hip: [0.1, -0.1, -0.27], adsZ: -0.22, sightY: 0.072 },
    inspect: { axis: 'y', turns: 2, height: 0.45 },
  }),
  sidekick: gun({
    id: 'sidekick', name: 'Sidekick', slot: 'secondary', kind: 'semi', desc: 'Reliable pistol. Fast and accurate.',
    dmg: 12, head: 1.25, rate: 0.13, mag: 13, reserve: 91, reload: 1.06, reloadEmpty: 1.26, magOutAt: 0.2, magInAt: 0.6,
    range: 120, falloff: [20, 45, 0.7], spreadHip: 1.0, spreadAds: 0.08, spreadMove: 0.8, spreadAir: 2.5, bloomPer: 0.3, bloomMax: 1.0,
    adsTime: 0.18, adsZoom: 1.15, adsSens: 0.9, equip: 0.2,
    recoil: { up: [1.25], side: 0.22, recover: 14 }, kick: 0.045, kickRot: 0.11,
    vm: { hip: [0.095, -0.095, -0.25], adsZ: -0.2, sightY: 0.078 },
    inspect: { axis: 'z', turns: 3, height: 0.4 },
  }),
  judge: gun({
    id: 'judge', name: 'Judge', slot: 'secondary', kind: 'semi', desc: 'Revolver. Slow, accurate and heavy-hitting.',
    dmg: 30, head: 40 / 30, rate: 0.4, mag: 6, reserve: 36, reload: 1.8, reloadEmpty: 1.8, magOutAt: 0.25, magInAt: 0.7,
    range: 150, falloff: [25, 50, 0.8], spreadHip: 1.1, spreadAds: 0.05, bloomPer: 0.4, adsZoom: 1.2, adsTime: 0.2, equip: 0.6,
    recoil: { up: [2.2], side: 0.3, recover: 12 }, kick: 0.05, kickRot: 0.2, shake: 0.007,
    vm: { hip: [0.095, -0.095, -0.25], adsZ: -0.2, sightY: 0.07 },
    inspect: { axis: 'y', turns: 3, height: 0.42 },
  }),
  hornet: gun({
    id: 'hornet', name: 'Hornet', slot: 'secondary', kind: 'auto', desc: 'Machine pistol. Spray at close range.',
    dmg: 7, head: 9.25 / 7, rate: 0.07, mag: 30, reserve: 120, reload: 1.5, reloadEmpty: 1.8,
    falloff: [8, 22, 0.55], range: 90, spreadHip: 2.5, spreadAds: 0.9, spreadMove: 0.5, adsZoom: 1.1, adsTime: 0.16, equip: 0.45,
    recoil: { up: [0.35], side: 0.5, recover: 12 }, kick: 0.025, kickRot: 0.05,
    vm: { hip: [0.095, -0.1, -0.25], adsZ: -0.2, sightY: 0.07 },
    inspect: { axis: 'z', turns: 2, height: 0.35 },
  }),
  signal: gun({
    id: 'signal', name: 'Signal', slot: 'secondary', kind: 'proj', desc: 'Flare gun. Sets targets on fire and lights them up.',
    dmg: 30, head: 1.5, rate: 0.3, mag: 1, reserve: 12, reload: 1.6, reloadEmpty: 1.6, autoReload: true,
    proj: { speed: 45, gravity: 9, model: 'flare', burn: { dps: 10, time: 4 } }, spreadHip: 0.6, spreadAds: 0, bloomPer: 0, adsZoom: 1.1,
    recoil: { up: [2.5], side: 0.2, recover: 10 }, kick: 0.05, kickRot: 0.18, equip: 0.35,
    vm: { hip: [0.1, -0.1, -0.26], adsZ: -0.22, sightY: 0.075 },
    inspect: { axis: 'x', turns: 2, height: 0.45 },
  }),

  // ---------------- melee (LMB swing; RMB special where listed)
  fists: melee({ id: 'fists', name: 'Fists', desc: 'Fast, heavy jabs. Double jump and faster slides.', vm: { hip: [0.0, -0.02, -0.4], adsZ: -0.3, sightY: 0 }, dmg: 30, swing: 0.35, equip: 0.55, doubleJump: true, slideBoost: 1.18, hitAt: 0.45, range: 2.8, arc: 80, inspect: { axis: 'none', turns: 0, height: 0 } }),
  knife: melee({ id: 'knife', vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 }, name: 'Knife', desc: 'Combat knife. Quick slashes, 75 in the back.', dmg: 40, backstab: 75, swing: 0.6, hitAt: 0.4, range: 2.3, arc: 70, equip: 0.45, inspect: { axis: 'x', turns: 2, height: 0.45, dur: 1.8 } }),
  butterfly: melee({ id: 'butterfly', skin: true, vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Butterfly Knife', desc: 'Balisong. Quick slash, flashy flips.', dmg: 30, swing: 0.4, hitAt: 0.4, range: 2.3, arc: 70, inspect: { axis: 'x', turns: 3, height: 0.5, style: 'balisong', dur: 2.2 } }),
  katana: melee({ id: 'katana', name: 'Katana', desc: 'Long reach. Right-click deflects and reflects gunfire.', dmg: 45, swing: 0.7, rmbAbility: true, hitAt: 0.42, range: 2.8, arc: 90, inspect: { axis: 'z', turns: 1, height: 0.55 } }),
  doubleedge: melee({ id: 'doubleedge', name: 'Sword', desc: 'Two-sided blade, heavy swing.', dmg: 52, swing: 0.62, hitAt: 0.45, range: 2.7, arc: 110, inspect: { axis: 'y', turns: 2, height: 0.5 } }),
  scythe: melee({ id: 'scythe', name: 'Scythe', desc: 'Wide sweep that hits everything in front of you.', dmg: 35, swing: 0.7, equip: 1.0, hitAt: 0.5, range: 3.0, arc: 150, vm: { hip: [0.3, -0.42, -0.58], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'y', turns: 1, height: 0.3 } }),
  hammer: melee({ id: 'hammer', name: 'Hammer', desc: 'Slow, heavy, knocks back.', dmg: 50, swing: 0.85, equip: 0.8, hitAt: 0.55, range: 2.5, arc: 70, knock: 9, vm: { hip: [0.24, -0.32, -0.46], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'x', turns: 1, height: 0.25, style: 'shoulder', dur: 2.0 } }),
  karambit: melee({ id: 'karambit', skin: true, vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Karambit', desc: 'Hooked blade. Very fast slashes.', dmg: 24, swing: 0.3, hitAt: 0.4, range: 2.1, arc: 75, inspect: { axis: 'z', turns: 2, height: 0.35, style: 'karambit' } }),
  rapier: melee({ id: 'rapier', skin: true, name: 'Rapier', desc: 'Thrusting sword. Longest reach, narrow hit.', dmg: 42, swing: 0.45, hitAt: 0.45, range: 3.2, arc: 35, inspect: { axis: 'z', turns: 1, height: 0.5, style: 'salute', dur: 2.0 } }),
  bat: melee({ id: 'bat', skin: true, name: 'Baseball Bat', desc: 'Taped wooden bat. Big swings, knocks back.', dmg: 60, swing: 0.75, hitAt: 0.5, range: 2.6, arc: 100, knock: 7, vm: { hip: [0.22, -0.3, -0.44], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'x', turns: 1, height: 0.4, style: 'shoulder', dur: 2.0 } }),
  shard: melee({ id: 'shard', vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Crystal Shard', desc: 'Glass blade. 1 damage from the front, 150 in the back. Lets you double jump.', dmg: 1, backstab: 150, doubleJump: true, swing: 0.6, equip: 0.45, hitAt: 0.4, range: 2.2, arc: 70, glass: true, inspect: { axis: 'y', turns: 2, height: 0.45, style: 'admire', dur: 2.4 } }),
  axe: melee({ id: 'axe', name: 'Axe', desc: 'Chunky chop. Throw it as a boomerang.', dmg: 55, swing: 0.7, equip: 0.75, hitAt: 0.5, range: 2.5, arc: 80, inspect: { axis: 'x', turns: 2, height: 0.6 } }),

  // ---------------- utilities: throwables only (LMB throw; Q quick-throw from any slot)
  frag: util({ id: 'frag', name: 'Frag Grenade', desc: 'Hold to cook (2 s fuse). Up to 75 damage.', charges: 1, recharge: 30, fuse: 2.0, throwSpeed: 18, radius: 16 * STUD, dmg: 75, equip: 0.5 }),
  flash: util({ id: 'flash', name: 'Flash Bomb', desc: 'Blinds anyone looking at it. 2 per round.', charges: 2, recharge: Infinity, fuse: 1.5, throwSpeed: 20, radius: 18, equip: 0.5 }),
  molotov: util({ id: 'molotov', name: 'Molotov', desc: 'Shatters on impact for 10 damage, then burns on the ground: 25 damage per second for 7 s.', charges: 1, recharge: 30, fuse: 9, impact: true, throwSpeed: 17, radius: 16 * STUD, life: 7, dps: 25, hit: 10, hitRadius: 1.6, equip: 0.5 }),
  smoke: util({ id: 'smoke', name: 'Smoke Bomb', desc: 'Thick cloud that blocks sight for 15 s. 3 per round.', charges: 3, recharge: Infinity, fuse: 1.0, throwSpeed: 16, radius: 24 * STUD, life: 15, equip: 0.5 }),
};

// Every weapon has an ability on E with its own cooldown (tracked per slot).
const ABILITIES = {
  striker: { key: 'overclock', name: 'Overclock', desc: '+35% fire rate for 4 s.', cd: 14, dur: 4 },
  triburst: { key: 'mark', name: 'Tracker Round', desc: 'Your next burst marks the target through walls for 5 s.', cd: 12 },
  wasp: { key: 'steady', name: 'Steady Hands', desc: 'No spread penalty from moving or jumping for 4 s.', cd: 12, dur: 4 },
  breacher: { key: 'slug', name: 'Slug Round', desc: 'Next shot fires one pinpoint 90-damage slug.', cd: 10 },
  twinfang: { key: 'blastjump', name: 'Blast Jump', desc: 'Fire both barrels at your feet to launch yourself.', cd: 8 },
  longshot: { key: 'ping', name: 'Recon Ping', desc: 'Reveals every enemy through walls for 3 s.', cd: 18, dur: 3 },
  quill: { key: 'grapple', name: 'Grapple Bolt', desc: 'Fires a bolt that pulls you to where it lands.', cd: 10 },
  buzzsaw: { key: 'shield', name: 'Bullet Shield', desc: 'Drops a 3 m wall in front of you for 5 s.', cd: 18, dur: 5 },
  sidekick: { key: 'hotmag', name: 'Hot Mag', desc: 'Instant reload and +20% damage for 3 s.', cd: 10, dur: 3 },
  judge: { key: 'fan', name: 'Fan the Hammer', desc: 'Empties the cylinder in under half a second.', cd: 10 },
  hornet: { key: 'drum', name: 'Drum Mag', desc: 'Uses no ammo for 3 s.', cd: 14, dur: 3 },
  rpg: { key: 'rocketjump', name: 'Rocket Jump', desc: 'A blast at your feet throws you high and forward.', cd: 8 },
  signal: { key: 'flarefan', name: 'Flare Spread', desc: 'Fires three flares in a fan.', cd: 12 },
  fists: { key: 'doublejump', name: 'Double Jump', desc: 'Passive: press jump again in mid-air for a second jump, and slides carry 18% more speed.', cd: 0, passive: true },
  knife: { key: 'lunge', name: 'Lunge', desc: 'Lunge 5 m into a 50-damage stab.', cd: 4, dist: 5, dmg: 50 },
  butterfly: { key: 'lunge', name: 'Lunge', desc: 'Lunge 5 m into a 50-damage stab.', cd: 4, dist: 5, dmg: 50 },
  katana: { key: 'deflect', name: 'Deflect', desc: 'Right-click: block all damage for 0.8 s and reflect gunfire back at the shooter.', cd: 8, dur: 0.8 },
  doubleedge: { key: 'whirl', name: 'Whirlwind', desc: '360° spin: 40 damage to everyone around you.', cd: 8, dmg: 40, range: 3.2 },
  scythe: { key: 'reaper', name: 'Reaper Dash', desc: 'Dash 7 m, hitting everything you pass for 40.', cd: 4, dist: 7, dmg: 40 },
  hammer: { key: 'slam', name: 'Ground Slam', desc: 'Shockwave: 50 damage and knockback within 3.5 m.', cd: 10, dmg: 50, range: 3.5 },
  glasscannon: { key: 'steady', name: 'Focus', desc: 'Perfect accuracy while moving and jumping for 3 s.', cd: 14, dur: 3 },
  karambit: { key: 'whirl', name: 'Hook Spin', desc: 'Spin and rake everyone within 2.6 m for 30.', cd: 6, dmg: 30, range: 2.6 },
  rapier: { key: 'lunge', name: 'Flèche', desc: 'Lunge 6 m into a 60-damage thrust.', cd: 5, dist: 6, dmg: 60 },
  bat: { key: 'homerun', name: 'Home Run', desc: 'A full swing for 45 that sends the target flying.', cd: 8, dmg: 45 },
  shard: { key: 'doublejump', name: 'Double Jump', desc: 'Passive: press jump again in mid-air for a second jump.', cd: 0, passive: true },
  axe: { key: 'axethrow', name: 'Axe Boomerang', desc: 'Hurl the axe in a fast spinning loop for 80 damage. It comes back to you.', cd: 8, dmg: 80 },
};
for (const id in ABILITIES) WEAPONS[id].ability = ABILITIES[id];

// Weight: [move speed multiplier, jump multiplier]. Heavier = slower and lower jumps; melee is full speed.
const WEIGHT = {
  striker: [0.90, 0.97], triburst: [0.90, 0.97], wasp: [0.97, 1], breacher: [1.0, 0.96], twinfang: [1.0, 0.97],
  longshot: [0.80, 0.94], quill: [1.05, 0.97], buzzsaw: [0.75, 0.86], glasscannon: [1.0, 0.98],
  sidekick: [1.0, 1], judge: [0.95, 1], hornet: [1.0, 1], rpg: [0.85, 0.95], signal: [0.98, 1],
  fists: [1.05, 1], knife: [1.10, 1], butterfly: [1.10, 1], shard: [1.10, 1], axe: [0.90, 1],
  hammer: [0.92, 0.97], scythe: [1.0, 1],
};
for (const w of Object.values(WEAPONS)) { const k = WEIGHT[w.id] || [1, 1]; w.moveMul = k[0]; w.jumpMul = k[1]; }

function melee(o) {
  return { slot: 'melee', kind: 'melee', head: 1, equip: 0.3, adsZoom: 1, adsTime: 0.2, adsSens: 1, spread: 0, mag: 0, reserve: 0,
    vm: { hip: [0.2, -0.26, -0.38], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'x', turns: 1, height: 0.45 }, ...o };
}
function util(o) {
  return { slot: 'utility', kind: 'util', head: 1, equip: 0.25, adsZoom: 1, adsTime: 0.2, adsSens: 1, mag: 0, reserve: 0,
    vm: { hip: [0.14, -0.14, -0.3], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'y', turns: 2, height: 0.45 }, ...o };
}

export const SLOTS = ['primary', 'secondary', 'melee', 'utility'];
export const byslot = (s) => Object.values(WEAPONS).filter((w) => w.slot === s && !w.skin);
export const DEFAULT_LOADOUT = ['striker', 'sidekick', 'fists', 'frag'];
