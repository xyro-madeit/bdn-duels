// Weapon skins: a different model for a weapon (same stats, same swings). Only the Knife has skins so far.
// model: a builder id in models.js (or a Blender model id). inspect: the skin's own inspect (overrides the weapon's).
// wrapable: the skin's blade is plain steel, so an equipped wrap still paints it.
// anim: a move set in viewmodel.js (SKIN_ANIM): 'karambit' (finger spins round the ring) or 'balisong' (handle flips);
// pose: the resting hold (the balisongs rest with the blade lying flat, pointing left). inspect.dur/lead time the inspect.
export const SKINS = {
  knife: {
    none: { name: 'Combat Knife', desc: 'Standard issue.' },
    talon: { name: 'Karambit', desc: 'Hooked karambit with a finger ring. Spins round your finger.', model: 'sk_talon', wrapable: true, anim: 'karambit', pose: { x: -0.28, y: -0.9, z: 0.3 }, inspect: { dur: 5.0, lead: 0.04 } },
    machete: { name: 'Machete', desc: 'Wide jungle blade with a rubber grip. Rests on your shoulder.', model: 'sk_machete', wrapable: true, inspect: { style: 'shoulder', dur: 2.1 } },
    peppermint: { name: 'Peppermint', desc: 'A sharpened candy cane with a mint for a pommel.', model: 'sk_peppermint', inspect: { axis: 'x', turns: 2, height: 0.45, dur: 1.9 } },
    balisong: { name: 'Balisong', desc: 'Butterfly knife. Flips open and shut in your hand.', model: 'sk_butterfly', wrapable: true, anim: 'balisong', pose: { x: 0.5, y: 0, z: 1.5708 }, inspect: { dur: 8.2, lead: 0.03 } },
    skeleton: { name: 'Keylisong', desc: 'A chunky gold key on balisong handles. Flips open and shut.', model: 'sk_skeleton', anim: 'balisong', pose: { x: 0.5, y: 0, z: 1.5708 }, inspect: { dur: 8.2, lead: 0.03 } },
    prism: { name: 'Prism', desc: 'A pale crystal blade with cyan shards round the guard.', model: 'sk_prism', inspect: { axis: 'y', turns: 2, height: 0.4, dur: 1.9 } },
    gilded: { name: 'Keyrambit', desc: 'Solid gold karambit with key teeth on its back and a ruby in the ring.', model: 'sk_gilded', anim: 'karambit', pose: { x: -0.28, y: -0.9, z: 0.3 }, inspect: { dur: 5.0, lead: 0.04 } },
  },
};

// every skin id is unique across weapons, so unlock ids are just 'skin:<id>'
export const SKIN_LIST = Object.fromEntries(Object.values(SKINS).flatMap((s) => Object.entries(s)).filter(([k]) => k !== 'none'));

// The skin a weapon wears for the given choices ({ knife: 'talon' }), or null for its own model.
export function skinOf(weaponId, skins) {
  const k = skins && skins[weaponId];
  return k && k !== 'none' && SKINS[weaponId] && SKINS[weaponId][k] ? SKINS[weaponId][k] : null;
}
