// Level-up track: XP from matches. Levels never cap; there's an unlock at almost every level from 2 to 50 (34 is free for the next wrap; 40 has only the Gilded Talon knife skin), and past 50 you
// keep levelling for the number.
// Saved in this browser (localStorage). Online matches will feed the same award() calls.
const KEY = 'bdn_duels_progress';

export const XP_RULES = { kill: 100, headshot: 25, roundWin: 150, matchWin: 500, matchPlayed: 150 };
export const MAX_LEVEL = Infinity; // (no cap: the UI's MAX label never shows)
export const xpToNext = (level) => 500 + 75 * (level - 1);

// What you start with
export const STARTER = new Set(['w:striker', 'w:sidekick', 'w:fists', 'w:frag', 'wrap:none', 'fin:shatter', 'color:teal', 'color:graphite', 'hat:none', 'skin:none']);

// level -> reward id. Prefixes: w: weapon, wrap: wrap (guns and blades), fin: finisher, color: avatar color, hat: hat
export const UNLOCKS = {
  2: 'w:wasp', 3: 'w:knife', 4: 'w:flash', 5: 'w:judge', 6: 'w:breacher', 7: 'wrap:glacier', 8: 'w:smoke', 9: 'w:katana',
  10: 'wrap:hologram', 11: 'w:triburst', 12: 'wrap:cheetah', 13: 'w:hornet', 14: 'wrap:chromatic', 15: 'w:longshot', 16: 'fin:ghost',
  17: 'w:axe', 18: 'wrap:damascus', 19: 'w:twinfang', 20: 'w:glasscannon', 21: 'w:trowel', 22: 'wrap:arcane', 23: 'w:rpg',
  24: 'fin:confetti', 25: 'w:quill', 26: 'wrap:darkmatter', 27: 'w:scythe', 28: 'fin:lightning', 29: 'w:signal', 30: 'wrap:accretion',
  31: 'fin:midas', 32: 'fin:ember', 33: 'w:buzzsaw', 35: 'color:crimson', 36: 'fin:pixel', 37: 'hat:beanie',
  38: 'color:violet', 39: 'hat:cap', 41: 'hat:headset', 42: 'fin:balloon', 43: 'hat:bucket', 44: 'color:sunset',
  45: 'w:shard', 46: 'hat:crown', 47: 'color:ghost', 48: 'fin:spotlight', 49: 'hat:halo', 50: 'wrap:diamond',
};
// Second reward on some levels (newer items)
// Bat, Karambit, Butterfly Knife, Rapier and the Sword (future Katana skin) are hidden skins now (kept in defs.js), so they no longer unlock as weapons.
// Knife skins ride along as second rewards too (the Keyrambit tops them off at 40), and so do the katana skins (11-50) and scythe skins (29-48).
export const BONUS = { 7: 'w:pulsar', 4: 'w:molotov', 6: 'w:daggers', 8: 'skin:machete', 10: 'w:medkit', 12: 'skin:talon', 14: 'w:gunblade', 16: 'skin:peppermint', 18: 'w:energy', 20: 'skin:balisong',
  24: 'skin:skeleton', 28: 'w:warhorn', 32: 'skin:prism', 36: 'w:permafrost', 40: 'skin:gilded',
  // scythe skins, after the Scythe itself (27); Keythe last
  29: 'skin:glorious', 31: 'skin:anchor', 33: 'skin:sakura', 35: 'skin:batwing', 37: 'skin:palm', 39: 'skin:cryo', 42: 'skin:crystal',
  44: 'skin:gothic', 46: 'skin:bugnet', 48: 'skin:keythe',
  // katana skins, after the Katana itself (9); the Arch Katana tops them off at 50
  11: 'skin:cutlass', 13: 'skin:linked', 15: 'skin:pixel', 17: 'skin:swordfish', 19: 'skin:keytana', 21: 'skin:saber',
  23: 'skin:riptide', 25: 'skin:crystalk', 38: 'skin:stellar', 50: 'skin:arch',
  // battle axe skins, after the Battle Axe itself (17); the glowing Cerulean Axe last
  // Pulsar skins, after the Pulsar itself (7)
  9: 'skin:toxic', 45: 'skin:solar', 49: 'skin:abyss',
  22: 'skin:street', 26: 'skin:balloon', 27: 'skin:keyttle', 30: 'skin:tiki', 34: 'skin:mimic', 41: 'skin:nordic', 43: 'skin:gloriousaxe', 47: 'skin:cerulean' };
// Third reward on some levels: the Xenogun (7) and its skins (9-49), the glowing Singularity last
export const BONUS2 = { 7: 'w:xenogun', 9: 'skin:rosy', 14: 'skin:gothicxeno', 20: 'skin:repulsar', 26: 'skin:mintman', 32: 'skin:gloriousxeno', 40: 'skin:twilight', 49: 'skin:singularity' };
export const LEVEL_OF = Object.fromEntries([...Object.entries(UNLOCKS), ...Object.entries(BONUS), ...Object.entries(BONUS2)].map(([l, id]) => [id, +l]));

export class Progress {
  constructor() {
    this.level = 1; this.xp = 0; this.total = 0; this.unlockAll = false;
    this.listeners = [];
    try { Object.assign(this, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
    this.listeners = [];
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ level: this.level, xp: this.xp, total: this.total, unlockAll: this.unlockAll })); } catch (e) {} }

  has(id) { return this.unlockAll || STARTER.has(id) || (LEVEL_OF[id] !== undefined && LEVEL_OF[id] <= this.level); }
  levelFor(id) { return STARTER.has(id) ? 1 : LEVEL_OF[id] ?? 99; }

  // Adds XP; returns [{ level, reward }] for every level gained.
  add(amount) {
    const ups = [];
    this.total += amount;
    this.xp += amount;
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level++;
      ups.push({ level: this.level, reward: UNLOCKS[this.level] }); // (past 50: no reward, just the level)
      if (BONUS[this.level]) ups.push({ level: this.level, reward: BONUS[this.level] });
      if (BONUS2[this.level]) ups.push({ level: this.level, reward: BONUS2[this.level] });
    }
    this.save();
    return ups;
  }
}
