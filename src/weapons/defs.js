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
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.13, sightY: 0.15 },
    anim: 'rifle', inspect: { style: 'rifle', dur: 5 },
  }),
  triburst: gun({
    id: 'triburst', name: 'Tri-Burst', slot: 'primary', kind: 'burst', desc: '3-round burst rifle. Reward for precise taps.',
    dmg: 20, head: 1.25, rate: 0.08, burst: 3, burstDelay: 0.6, mag: 12, reserve: 60, reload: 1.6, reloadEmpty: 2.0, equip: 0.75,
    spreadHip: 1.8, adsZoom: 1.45, adsTime: 0.28,
    recoil: { up: [0.5, 0.6, 0.7], side: 0.18, recover: 12 },
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.14, sightY: 0.155 }, anim: 'burst',
    inspect: { style: 'burst', dur: 8.4, lead: 0.189 },
  }),
  wasp: gun({
    id: 'wasp', name: 'Wasp', slot: 'primary', kind: 'auto', desc: 'Fast SMG. Melts up close, falls off fast.',
    dmg: 9, head: 1.25, rate: 0.06, mag: 30, reserve: 120, reload: 1.5, reloadEmpty: 1.8,
    falloff: [12, 30, 0.6], range: 120, spreadHip: 2.0, spreadAds: 0.35, spreadMove: 0.6, adsZoom: 1.15, adsTime: 0.18, equip: 0.5,
    recoil: { up: [0.3, 0.35, 0.4], side: 0.4, recover: 12 },
    vm: { hip: [0.12, -0.13, -0.26], adsZ: -0.16, sightY: 0.1 },
    anim: 'smg', inspect: { style: 'smg', dur: 7, lead: 0.099 },
  }),
  breacher: gun({
    id: 'breacher', name: 'Shotgun', slot: 'primary', kind: 'pump', desc: 'Pump shotgun. Two pumps up close.',
    dmg: 8, head: 1.5, pellets: 10, rate: 0.7, mag: 6, reserve: 30, shellTime: 0.45, reload: 0.45, reloadEmpty: 0.45, equip: 0.6,
    falloff: [4, 14, 0.3], range: 45, spreadHip: 4.5, spreadAds: 3.4, spreadMove: 0.5, spreadAir: 1, bloomPer: 0, adsZoom: 1.1,
    recoil: { up: [3.2], side: 0.6, recover: 16 }, kick: 0.07, kickRot: 0.2, shake: 0.012,
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.16, sightY: 0.085 }, anim: 'shotgun',
    inspect: { style: 'shotgun', dur: 7.6, lead: 0.158 },
  }),
  twinfang: gun({
    id: 'twinfang', name: 'Twin Fang', slot: 'primary', kind: 'semi', desc: 'Double-barrel. Two huge blasts, then reload.',
    dmg: 8, head: 1.5, pellets: 10, rate: 0.12, mag: 2, reserve: 18, reload: 1.7, reloadEmpty: 1.7, magOutAt: 0.3, magInAt: 0.7, equip: 0.6,
    falloff: [5, 14, 0.3], range: 35, spreadHip: 6, spreadAds: 5, spreadMove: 0.5, spreadAir: 1, bloomPer: 0, adsZoom: 1.08,
    recoil: { up: [3.8], side: 0.8, recover: 14 }, kick: 0.08, kickRot: 0.24, shake: 0.016,
    vm: { hip: [0.13, -0.135, -0.28], adsZ: -0.16, sightY: 0.085 }, anim: 'shorty', inspect: { style: 'shorty', dur: 7.8, lead: 0.119 },
  }),
  longshot: gun({
    id: 'longshot', name: 'Longshot', slot: 'primary', kind: 'semi', desc: 'Bolt sniper. Headshot = elimination.',
    dmg: 50, head: 3.0, rate: 1.5, mag: 5, reserve: 15, reload: 1.8, reloadEmpty: 2.13,
    falloff: [200, 300, 1], range: 400, spreadHip: 6, spreadAds: 0, spreadMove: 3, spreadAir: 6, bloomPer: 0,
    adsZoom: 3.6, adsTime: 0.35, adsSens: 0.4, scope: true, unscope: true, equip: 1.15,
    recoil: { up: [2.6], side: 0.3, recover: 6 }, kick: 0.06, kickRot: 0.16, shake: 0.01,
    vm: { hip: [0.13, -0.13, -0.3], adsZ: -0.2, sightY: 0.1 },
    anim: 'sniper', inspect: { style: 'sniper', dur: 6 },
  }),
  quill: gun({
    id: 'quill', name: 'Quill', slot: 'primary', kind: 'proj', desc: 'Crossbow. Bolts drop a little; headshots hit double.',
    dmg: 37.5, head: 2.0, rate: 0.15, mag: 1, reserve: 20, reload: 1.15, reloadEmpty: 1.15, autoReload: true, equip: 1.15,
    proj: { speed: 90, gravity: 4, model: 'bolt' }, spreadHip: 1.2, spreadAds: 0, bloomPer: 0, adsZoom: 1.6,
    recoil: { up: [1.0], side: 0.1, recover: 10 }, kick: 0.04, kickRot: 0.06,
    vm: { hip: [0.13, -0.13, -0.28], adsZ: -0.15, sightY: 0.13 }, anim: 'crossbow', scope: 'crossbow',
    inspect: { style: 'crossbow', dur: 6.5, lead: 0.148 },
  }),
  buzzsaw: gun({
    id: 'buzzsaw', name: 'Buzzsaw', slot: 'primary', kind: 'spin', desc: 'Minigun. Spin up, then shred. Slows you down.',
    dmg: 8, head: 1.25, rate: 0.05, spinUp: 0.8, mag: 300, reserve: 0, reload: 0, reloadEmpty: 0, 
    falloff: [15, 40, 0.6], range: 150, spreadHip: 2.4, spreadAds: 1.4, bloomPer: 0.03, bloomMax: 1, adsZoom: 1.1, equip: 1.0,
    recoil: { up: [0.12], side: 0.25, recover: 14 }, kick: 0.012, kickRot: 0.015, shake: 0.003,
    vm: { hip: [0.12, -0.16, -0.32], adsZ: -0.25, sightY: 0.12 }, anim: 'minigun',
    inspect: { style: 'minigun', dur: 7.6, lead: 0.158 },
  }),

  permafrost: gun({
    id: 'permafrost', name: 'Permafrost', slot: 'primary', kind: 'burst', desc: 'Cryo burst SMG. Every hit stacks a slow (up to -50%). Right-click empties the magazine into a freeze grenade: the more ammo left, the longer the freeze.',
    dmg: 14, head: 1.25, rate: 0.06, burst: 2, burstDelay: 0.15, mag: 24, reserve: 72, reload: 1.9, reloadEmpty: 1.9,
    falloff: [20 * STUD, 80 * STUD, 0.5], range: 150, spreadHip: 2.0, spreadAds: 0, spreadMove: 0.7, adsZoom: 1.15, adsTime: 0.18,
    chill: { max: 10, per: 0.05, time: 1.5 }, altFire: 'freeze',
    proj: { speed: 34, gravity: 14, model: 'frost', freeze: { r: 15 * STUD, max: 3.0, min: 0.5, damageMul: 0.15 } },
    recoil: { up: [0.4, 0.5], side: 0.3, recover: 12 }, kick: 0.03, kickRot: 0.06,
    vm: { hip: [0.12, -0.13, -0.27], adsZ: -0.16, sightY: 0.075 }, anim: 'permafrost',
    inspect: { style: 'permafrost', dur: 5.0, lead: 0.076 },
  }),
  gunblade: gun({
    id: 'gunblade', name: 'Gunblade', slot: 'primary', kind: 'semi', desc: 'A rifle that becomes a sword when a shot lands. A slash that connects fires a bonus point-blank round and snaps it back to a rifle. Out of rounds, it stays a sword.',
    dmg: 45, head: 55 / 45, rate: 0.75, mag: 12, reserve: 0, reload: 0, reloadEmpty: 0, range: 300, falloff: [999, 1000, 1],
    spreadHip: 1.4, spreadAds: 0, spreadMove: 0.8, bloomPer: 0, adsZoom: 2.2, adsTime: 0.3, equip: 1.0,
    hybridBlade: 'gunblade_blade',
    recoil: { up: [2.0], side: 0.2, recover: 9 }, kick: 0.06, kickRot: 0.14, shake: 0.01,
    vm: { hip: [0.13, -0.13, -0.3], adsZ: -0.2, sightY: 0.09 },
    anim: 'gunblade', inspect: { style: 'gunblade', dur: 4.2, lead: 0.083 },
  }),

  // ---------------- secondaries
  rpg: gun({
    id: 'rpg', name: 'RPG', slot: 'primary', kind: 'proj', desc: 'Rocket launcher. 50 direct (100 critical) plus a red damage core; the wider blast only throws you, never hurts you.',
    dmg: 50, head: 2, rate: 0.25, mag: 1, reserve: 17, reload: 1.04, reloadEmpty: 1.04, autoReload: true, autoReloadDelay: 0.25, // 1.29 s from one rocket to the next (the user's Rivals number): a 0.25 s beat, then a 1.04 s reload
    proj: { speed: 42, gravity: 1.5, model: 'rocket', splash: { r: 16 * STUD, core: 16 * STUD * 0.6, dmg: 50, kb: 15 } }, spreadHip: 0.5, spreadAds: 0, bloomPer: 0, adsZoom: 1.2, adsTime: 0.3,
    recoil: { up: [4.0], side: 0.3, recover: 9 }, kick: 0.1, kickRot: 0.26, shake: 0.02, equip: 1.0,
    vm: { hip: [0.17, -0.17, -0.46], adsZ: -0.36, sightY: 0.142 },
    anim: 'rpg', inspect: { style: 'rpg', dur: 12.4, lead: 0.101 },
  }),
  glasscannon: gun({
    id: 'glasscannon', name: 'Glass Cannon', slot: 'secondary', kind: 'semi', desc: 'One crystal round. 150 damage anywhere it lands.',
    dmg: 150, head: 1, rate: 0.6, mag: 1, reserve: 0, reload: 1.5, reloadEmpty: 1.5, glass: true, openLock: true,
    range: 220, falloff: [999, 1000, 1], spreadHip: 0.9, spreadAds: 0, spreadMove: 0.6, bloomPer: 0, adsZoom: 1.35, adsTime: 0.22, equip: 1.0,
    recoil: { up: [5.5], side: 0.4, recover: 8 }, kick: 0.09, kickRot: 0.35, shake: 0.016,
    vm: { hip: [0.1, -0.1, -0.27], adsZ: -0.22, sightY: 0.088 },
    anim: 'cannon', inspect: { style: 'cannon', dur: 5.2, lead: 0.115 },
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
    anim: 'revolver', inspect: { style: 'revolver', dur: 5.5, lead: 0.102 },
  }),
  hornet: gun({
    id: 'hornet', name: 'Hornet', slot: 'secondary', kind: 'auto', desc: 'Machine pistol. Spray at close range.',
    dmg: 7, head: 9.25 / 7, rate: 0.07, mag: 30, reserve: 120, reload: 1.5, reloadEmpty: 1.8,
    falloff: [8, 22, 0.55], range: 90, spreadHip: 2.5, spreadAds: 0.9, spreadMove: 0.5, adsZoom: 1.1, adsTime: 0.16, equip: 0.45,
    recoil: { up: [0.35], side: 0.5, recover: 12 }, kick: 0.025, kickRot: 0.05,
    vm: { hip: [0.095, -0.1, -0.25], adsZ: -0.2, sightY: 0.07 },
    inspect: { axis: 'z', turns: 2, height: 0.35 },
  }),
  energy: gun({
    id: 'energy', name: 'Energy Pistols', slot: 'secondary', kind: 'auto', desc: 'Akimbo laser pistols. Tiny damage at a blistering rate, perfectly accurate, never reload.',
    dmg: 2.1, head: 1, rate: 0.04, mag: 1, reserve: 0, reload: 0, reloadEmpty: 0, infAmmo: true, akimbo: true, light: true,
    falloff: [999, 1000, 1], range: 200, spreadHip: 0, spreadAds: 0, spreadMove: 0, bloomPer: 0, adsZoom: 1.1, adsTime: 0.18, equip: 0.6,
    recoil: { up: [0], side: 0, recover: 20 }, kick: 0.004, kickRot: 0.006, shake: 0,
    vm: { hip: [0.11, -0.11, -0.27], adsZ: -0.2, sightY: 0.07 },
    anim: 'akimbo', inspect: { style: 'akimbo', dur: 5, lead: 0.086 },
  }),
  pulsar: gun({
    id: 'pulsar', name: 'Pulsar', slot: 'secondary', kind: 'proj', auto: true,
    desc: 'Energy blaster. Hold to fire fast glowing orbs that burst on contact: 20 direct (40 on the head) plus 10 splash to anyone nearby, so shots at feet and walls still chip. A Katana can\'t deflect them.',
    // the user's Rivals targets: 0.28 s per shot, 6/28 ammo, 0.65 s reload, 0.70 s equip, 0.628° spread, 6.28-stud splash,
    // damage falls to 20% from 60 to 280 studs of travel
    dmg: 20, head: 2, rate: 0.28, mag: 6, reserve: 28, reload: 0.65, reloadEmpty: 0.65, magOutAt: 0.18, magInAt: 0.55, equip: 0.7,
    falloff: [60 * STUD, 280 * STUD, 0.2], range: 300, pierceDeflect: true,
    proj: { speed: 80, gravity: 0, model: 'orb', color: 0x3dffd0, rangeFalloff: true, orb: true, splash: { r: 6.28 * STUD, dmg: 10, self: 0 } },
    spreadHip: 0.628, spreadAds: 0, spreadMove: 0.4, spreadAir: 1.2, bloomPer: 0, adsZoom: 1.15, adsTime: 0.18,
    recoil: { up: [0.9], side: 0.12, recover: 14 }, kick: 0.035, kickRot: 0.09, shake: 0.004,
    vm: { hip: [0.1, -0.105, -0.27], adsZ: -0.21, sightY: 0.112 }, anim: 'pulsar',
    inspect: { style: 'pulsar', dur: 4.6, lead: 0.1 },
  }),
  daggers: gun({
    id: 'daggers', name: 'Daggers', slot: 'secondary', kind: 'proj', desc: 'A pair of throwing daggers: one click throws both, 20 each (40 on the head). They drop over distance and slip past a Katana deflect. While held: +10% speed and a double jump.',
    dmg: 20, head: 2, rate: 0.1, burst: 2, burstDelay: 0.6, mag: 2, reserve: 60, reload: 0.15, reloadEmpty: 0.15, autoReload: true, equip: 0.6,
    proj: { speed: 55, gravity: 9, model: 'flash' }, pierceDeflect: true, doubleJump: true, // flies as a white flash (Rivals)
    range: 120, spreadHip: 1.1, spreadAds: 0.25, spreadMove: 0.4, spreadAir: 1.2, bloomPer: 0, adsZoom: 1.1, adsTime: 0.16,
    recoil: { up: [0.6], side: 0.15, recover: 14 }, kick: 0.035, kickRot: 0.1, shake: 0,
    vm: { hip: [0.11, -0.12, -0.27], adsZ: -0.2, sightY: 0.06 }, anim: 'daggers',
    inspect: { style: 'daggers', dur: 3.2 },
  }),
  signal: gun({
    id: 'signal', name: 'Flare', slot: 'secondary', kind: 'proj', desc: 'Area denial. The flare sticks where it lands and burns enemies nearby for 30 a second for 5 s, plus a short afterburn.',
    dmg: 10, head: 1, rate: 0.3, mag: 1, reserve: 1, reload: 1.4, reloadEmpty: 1.4, autoReload: true,
    proj: { speed: 45, gravity: 9, model: 'flare', zone: { radius: 6 * STUD, life: 5, dps: 30, afterburn: { dps: 8, time: 2, max: 2 } } }, spreadHip: 0.6, spreadAds: 0, bloomPer: 0, adsZoom: 1.2,
    recoil: { up: [2.5], side: 0.2, recover: 10 }, kick: 0.05, kickRot: 0.18, equip: 0.35,
    vm: { hip: [0.1, -0.1, -0.26], adsZ: -0.22, sightY: 0.075 }, anim: 'flare',
    inspect: { style: 'flare', dur: 6.0, lead: 0.177 },
  }),
  // Xenogun: the user's own ray gun (models: public/models/xenogun.glb + xg_<skin>.glb). Numbers from the Rivals
  // Exogun guide: 20 on a direct hit plus a 10 splash (6.28 studs), 0.28 s between shots, 6 rounds, 0.65 s reload, 0.7 s equip
  xenogun: gun({
    id: 'xenogun', name: 'Xenogun', slot: 'secondary', kind: 'semi', desc: 'Ray gun. Fast energy blasts: 20 on a direct hit plus a small 10-damage burst where they land, so near misses still count.',
    dmg: 20, head: 1, rate: 0.28, mag: 6, reserve: 28, reload: 0.65, reloadEmpty: 0.65,
    proj: { speed: 90, gravity: 0, model: 'plasma', splash: { r: 6.28 * STUD, dmg: 10, color: 0xd8ff6a } },
    spreadHip: 0.63, spreadAds: 0.3, spreadMove: 0.4, spreadAir: 1.2, bloomPer: 0, adsZoom: 1.15, adsTime: 0.18, equip: 0.7,
    recoil: { up: [0.9], side: 0.15, recover: 14 }, kick: 0.03, kickRot: 0.08, shake: 0.003,
    vm: { hip: [0.04, -0.09, -0.55], adsZ: -0.4, sightY: 0.14, oneHand: true }, anim: 'xeno',
    inspect: { style: 'xeno', dur: 3.0 },
  }),

  // ---------------- melee (LMB swing; RMB special where listed)
  // the Gunblade's sword form: a hidden skin-like weapon that the Gunblade slot swaps to and from.
  // It shows the same rifle model (model: 'gunblade'), held up like a sword with the blade along the barrel.
  gunblade_blade: melee({ id: 'gunblade_blade', skin: true, slot: 'primary', name: 'Gunblade', desc: 'Sword form. A landed slash fires a bonus round and returns it to a rifle.', dmg: 35, swing: 0.5, hitAt: 0.4, range: 8 * STUD, arc: 90, equip: 0.3, hybridGun: 'gunblade', rmbAbility: true, model: 'gunblade', anim: 'gunblade', pose: { x: 0.7, y: -0.6, z: 2.5 }, leftHand: [0, -0.04, -0.06], vm: { hip: [0.05, -0.115, -0.43], adsZ: -0.2, sightY: 0.09 }, inspect: { style: 'gunblade', dur: 5.2, lead: 0.196 } }),
  trowel: melee({ id: 'trowel', name: 'Trowel', desc: 'Heavy swings for 50. Right-click lays a brick wall that blocks shots and blasts; hit your own bricks to launch them and ride them up.', dmg: 50, swing: 0.6, hitAt: 0.4, range: 6 * STUD, arc: 80, equip: 1.0, rmbAbility: true, vm: { hip: [0.17, -0.2, -0.36], adsZ: -0.3, sightY: 0 }, anim: 'trowel', inspect: { style: 'trowel', dur: 6.4, lead: 0.122 } }),
  fists: melee({ id: 'fists', name: 'Fists', desc: 'Fast, heavy jabs. Double jump and faster slides.', vm: { hip: [0.0, -0.02, -0.4], adsZ: -0.3, sightY: 0 }, dmg: 30, swing: 0.35, equip: 0.55, doubleJump: true, slideBoost: 1.18, hitAt: 0.45, range: 2.8, arc: 80, inspect: { axis: 'none', turns: 0, height: 0 } }),
  knife: melee({ id: 'knife', vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 }, name: 'Knife', desc: 'Combat knife. Quick slashes, 150 in the back (anywhere behind their shoulders).', dmg: 40, backstab: 150, backstabDot: 0.2, swing: 0.6, hitAt: 0.4, range: 2.3, arc: 70, equip: 0.45, anim: 'knife', inspect: { style: 'knife', dur: 5.5, lead: 0.082 } }),
  butterfly: melee({ id: 'butterfly', skin: true, vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Butterfly Knife', desc: 'Balisong. Quick slash, flashy flips.', dmg: 30, swing: 0.4, hitAt: 0.4, range: 2.3, arc: 70, inspect: { axis: 'x', turns: 3, height: 0.5, style: 'balisong', dur: 2.2 } }),
  katana: melee({ id: 'katana', name: 'Katana', desc: 'Long reach. Right-click deflects and reflects gunfire.', dmg: 45, swing: 0.7, rmbAbility: true, hitAt: 0.42, range: 2.8, arc: 90, anim: 'katana', inspect: { style: 'katana', dur: 5.6 },
    vm: { hip: [0.06, -0.16, -0.42], adsZ: -0.3, sightY: 0 } }), // centred low, both hands on the grip (Rivals)
  doubleedge: melee({ id: 'doubleedge', skin: true, name: 'Sword', desc: 'Two-sided blade, heavy swing.', dmg: 52, swing: 0.62, hitAt: 0.45, range: 2.7, arc: 110, inspect: { axis: 'y', turns: 2, height: 0.5 } }),
  scythe: melee({ id: 'scythe', name: 'Scythe', desc: 'Wide sweep that hits everything in front of you.', dmg: 35, swing: 0.7, equip: 1.0, hitAt: 0.5, range: 3.0, arc: 150, vm: { hip: [0.159, -0.285, -0.463], itemScale: 2, armLen: 2.5, adsZ: -0.3, sightY: 0 }, anim: 'scythe', inspect: { style: 'scythe', dur: 8.2, lead: 0.189 } }),
  hammer: melee({ id: 'hammer', skin: true, removed: true, name: 'Hammer', desc: 'Slow, heavy, knocks back.', dmg: 50, swing: 0.85, equip: 0.8, hitAt: 0.55, range: 2.5, arc: 70, knock: 9, vm: { hip: [0.24, -0.32, -0.46], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'x', turns: 1, height: 0.25, style: 'shoulder', dur: 2.0 } }),
  karambit: melee({ id: 'karambit', skin: true, vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Karambit', desc: 'Hooked blade. Very fast slashes.', dmg: 24, swing: 0.3, hitAt: 0.4, range: 2.1, arc: 75, inspect: { axis: 'z', turns: 2, height: 0.35, style: 'karambit' } }),
  rapier: melee({ id: 'rapier', skin: true, name: 'Rapier', desc: 'Thrusting sword. Longest reach, narrow hit.', dmg: 42, swing: 0.45, hitAt: 0.45, range: 3.2, arc: 35, inspect: { axis: 'z', turns: 1, height: 0.5, style: 'salute', dur: 2.0 } }),
  bat: melee({ id: 'bat', skin: true, name: 'Baseball Bat', desc: 'Taped wooden bat. Big swings, knocks back.', dmg: 60, swing: 0.75, hitAt: 0.5, range: 2.6, arc: 100, knock: 7, vm: { hip: [0.22, -0.3, -0.44], adsZ: -0.3, sightY: 0 }, inspect: { axis: 'x', turns: 1, height: 0.4, style: 'shoulder', dur: 2.0 } }),
  shard: melee({ id: 'shard', vm: { hip: [0.15, -0.17, -0.34], adsZ: -0.3, sightY: 0 },  name: 'Crystal Shard', desc: 'Glass blade. 1 damage from the front, 150 in the back. Lets you double jump.', dmg: 1, backstab: 150, doubleJump: true, swing: 0.6, equip: 0.45, hitAt: 0.4, range: 2.2, arc: 70, glass: true, anim: 'shard', inspect: { style: 'shard', dur: 9.2, lead: 0.25 } }),
  axe: melee({ id: 'axe', name: 'Battle Axe', desc: 'Chunky chop. Throw it as a boomerang.', dmg: 55, swing: 0.7, equip: 0.75, hitAt: 0.5, range: 2.5, arc: 80, anim: 'axe', inspect: { axis: 'x', turns: 2, height: 0.6, dur: 2.4 } }),

  // ---------------- utilities: throwables only (LMB throw; Q quick-throw from any slot)
  frag: util({ id: 'frag', name: 'Grenade', desc: 'Hold to cook (2 s fuse). Up to 75 damage.', charges: 1, recharge: 30, fuse: 2.0, throwSpeed: 18, radius: 16 * STUD, dmg: 75, equip: 0.5, anim: 'nade', inspect: { style: 'nade', dur: 6.4, lead: 0.247 } }),
  flash: util({ id: 'flash', name: 'Flashbang', desc: 'Blinds anyone looking at it. 2 charges, 25 s each.', charges: 2, recharge: 25, fuse: 1.5, throwSpeed: 20, radius: 18, equip: 0.5, anim: 'nade', inspect: { style: 'nade', dur: 6.4, lead: 0.247 } }),
  molotov: util({ id: 'molotov', name: 'Molotov', desc: 'Shatters on impact for 10 damage, then burns on the ground: 25 damage per second for 7 s.', charges: 1, recharge: 30, fuse: 9, impact: true, throwSpeed: 17, radius: 16 * STUD, life: 7, dps: 25, hit: 10, hitRadius: 1.6, equip: 0.5, anim: 'nade', inspect: { style: 'nade', dur: 6.4, lead: 0.247 } }),
  medkit: util({ id: 'medkit', name: 'Medkit', desc: 'Hold fire to heal 70 over 6 s. Quick use (Q or E) heals 25 in 0.45 s. Taking damage or switching cancels it.', use: 'heal', full: { hp: 70, time: 6 }, quickHeal: { hp: 25, time: 0.45 }, charges: 1, recharge: 90, equip: 0.9, anim: 'medkit', inspect: { style: 'medkit', dur: 7.1, lead: 0.077 } }),
  warhorn: util({ id: 'warhorn', name: 'War Horn', desc: 'One loud blast: you and your whole team move 25% faster for 6 s. Everyone hears it.', use: 'horn', boost: 1.25, dur: 6, charges: 1, recharge: 45, equip: 0.5, anim: 'horn', inspect: { style: 'horn', dur: 5.3, lead: 0.2 } }),
  smoke: util({ id: 'smoke', name: 'Smoke Bomb', desc: 'Thick cloud that blocks sight for 15 s. 3 charges, 20 s each. You see only a faint haze in your own smoke.', charges: 3, recharge: 20, fuse: 1.0, throwSpeed: 16, radius: 24 * STUD, life: 15, equip: 0.5, anim: 'nade', inspect: { style: 'nade', dur: 6.4, lead: 0.247 } }),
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
  signal: { key: 'flarefan', name: 'Flare Spread', desc: 'Fires three flares in a fan (no ammo used).', cd: 20 },
  fists: { key: 'doublejump', name: 'Double Jump', desc: 'Passive: press jump again in mid-air for a second jump, and slides carry 18% more speed.', cd: 0, passive: true },
  knife: { key: 'lunge', name: 'Lunge', desc: 'Lunge 5 m into a 50-damage stab.', cd: 4, dist: 5, dmg: 50 },
  butterfly: { key: 'lunge', name: 'Lunge', desc: 'Lunge 5 m into a 50-damage stab.', cd: 4, dist: 5, dmg: 50 },
  katana: { key: 'deflect', name: 'Deflect', desc: 'Right-click: block all damage for 1.1 s and reflect gunfire back at the shooter.', cd: 8, dur: 1.1 },
  doubleedge: { key: 'whirl', name: 'Whirlwind', desc: '360° spin: 40 damage to everyone around you.', cd: 8, dmg: 40, range: 3.2 },
  scythe: { key: 'reaper', name: 'Reaper Dash', desc: 'Dash 7 m, hitting everything you pass for 40.', cd: 4, dist: 7, dmg: 40 },
  hammer: { key: 'slam', name: 'Ground Slam', desc: 'Shockwave: 50 damage and knockback within 3.5 m.', cd: 10, dmg: 50, range: 3.5 },
  glasscannon: { key: 'steady', name: 'Focus', desc: 'Perfect accuracy while moving and jumping for 3 s.', cd: 14, dur: 3 },
  karambit: { key: 'whirl', name: 'Hook Spin', desc: 'Spin and rake everyone within 2.6 m for 30.', cd: 6, dmg: 30, range: 2.6 },
  rapier: { key: 'lunge', name: 'Flèche', desc: 'Lunge 6 m into a 60-damage thrust.', cd: 5, dist: 6, dmg: 60 },
  bat: { key: 'homerun', name: 'Home Run', desc: 'A full swing for 45 that sends the target flying.', cd: 8, dmg: 45 },
  daggers: { key: 'doublejump', name: 'Light Feet', desc: 'Passive while held: +10% move speed and a double jump in mid-air.', cd: 0, passive: true },
  shard: { key: 'doublejump', name: 'Double Jump', desc: 'Passive: press jump again in mid-air for a second jump.', cd: 0, passive: true },
  trowel: { key: 'build', name: 'Brick Wall', desc: 'Right-click: build a brick wall where you aim (up to 50 studs). Bricks last 30 s, 25 at most.', cd: 4, reach: 50 * STUD, life: 30, max: 25 },
  gunblade_blade: { key: 'bladedash', name: 'Dash', desc: 'Right-click: dash forward to close the distance.', cd: 1.5, dist: 6 },
  axe: { key: 'axethrow', name: 'Axe Boomerang', desc: 'Hurl the axe in a fast spinning loop for 80 damage. It comes back to you.', cd: 8, dmg: 80 },
};
for (const id in ABILITIES) WEAPONS[id].ability = ABILITIES[id];

// Weight: [move speed multiplier, jump multiplier]. Heavier = slower and lower jumps; melee is full speed.
const WEIGHT = {
  striker: [0.90, 0.97], triburst: [0.90, 0.97], wasp: [0.97, 1], breacher: [1.0, 0.96], twinfang: [1.0, 0.97],
  longshot: [0.80, 0.94], quill: [1.05, 0.97], buzzsaw: [0.75, 0.86], glasscannon: [1.0, 0.98],
  sidekick: [1.0, 1], judge: [0.95, 1], hornet: [1.0, 1], rpg: [0.85, 0.95], signal: [1.1, 1], daggers: [1.1, 1], xenogun: [1.0, 1],
  permafrost: [1.0, 1], gunblade: [1.0, 1], gunblade_blade: [1.0, 1], fists: [1.05, 1], knife: [1.10, 1], butterfly: [1.10, 1], shard: [1.10, 1], axe: [0.90, 1],
  pulsar: [1.0, 1], hammer: [0.92, 0.97], scythe: [1.0, 1], trowel: [1.10, 1], energy: [1.0, 1], medkit: [0.90, 1], warhorn: [1.0, 1],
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
