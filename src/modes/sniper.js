// Sniper Deathmatch: an 8-player free-for-all where everyone has the Longshot and the Knife. Three variants, voted on
// before each game:
//   standard    first to 40 kills, and the 40th must be a knife kill
//   randomizer  4 minutes, kills unlimited, every kill rolls a new sniper skin; most kills wins
//   ctf         one flag in a red circle: holding it scores a point a second and gives 300 health, but shows you
//               through walls; killing the holder hands you the flag. 5 minutes, most points wins
// The weapon numbers below replace the normal Longshot / Knife ones while a Sniper Deathmatch match is on.
import { WEAPONS } from '../weapons/defs.js';

export const SD_LOADOUT = ['longshot', 'knife'];
export const SD_HP = 100;
export const SD_SHIELD = 1; // s of spawn protection (match start and every respawn)
export const SD_HITBOX_GROW = 0.1; // m added on every side of every hitbox ("slightly larger")
export const SD_VARIANTS = {
  standard: { id: 'standard', name: 'Standard', desc: 'First to 40 kills. The 40th has to be a knife kill.', goal: 40 },
  randomizer: { id: 'randomizer', name: 'Randomizer', desc: '4 minutes, unlimited kills. Every kill rolls a new sniper skin.', time: 240 },
  ctf: { id: 'ctf', name: 'Capture the Flag', desc: 'Hold the flag for a point a second (and 300 health). 5 minutes.', time: 300 },
};
export const FLAG = { r: 2.6, hp: 300 }; // capture circle radius (m), the holder's health

// Longshot: 100 body / 300 head, a 1 s bolt between shots, no reloads, dead accurate (scoped or not). Knife: 50, 100 in the back, the longest melee reach.
// Swapping either way takes the same 1 s.
const RULES = {
  longshot: { dmg: 100, head: 3, rate: 1, mag: 99, reserve: 999, reload: 1, reloadEmpty: 1, infAmmo: true, equip: 1, falloff: [999, 1000, 1],
    spreadHip: 0, spreadAds: 0, spreadMove: 0, spreadAir: 0, bloomPer: 0 }, // no spread or bloom: every shot goes where the crosshair is
  knife: { dmg: 50, backstab: 100, range: 2.8, equip: 1 }, // (range: set to the longest melee reach when the rules go on)
};
let saved = null;
// switch the Sniper Deathmatch weapon numbers on or off (the originals are put back exactly)
export function sniperRules(on) {
  if (on && !saved) {
    // the knife gets the longest reach of any melee weapon in the game
    RULES.knife.range = Math.max(...Object.values(WEAPONS).filter((w) => w.slot === 'melee' && !w.skin && !w.removed && w.range).map((w) => w.range));
    saved = {};
    for (const [id, o] of Object.entries(RULES)) { saved[id] = {}; for (const k in o) saved[id][k] = WEAPONS[id][k]; Object.assign(WEAPONS[id], o); }
  } else if (!on && saved) {
    for (const id in saved) { for (const k in saved[id]) { if (saved[id][k] === undefined) delete WEAPONS[id][k]; else WEAPONS[id][k] = saved[id][k]; } }
    saved = null;
  }
}
export const sniperRulesOn = () => !!saved;
