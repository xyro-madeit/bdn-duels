// Weapon skins: a different model for a weapon (same stats, same swings). The Knife, the Katana, the Scythe and the Battle Axe have skins.
// model: a builder id in models.js (or a Blender model id). inspect: the skin's own inspect (overrides the weapon's).
// wrapable: the skin's blade is plain steel, so an equipped wrap still paints it.
// anim: a move set in viewmodel.js (SKIN_ANIM): 'karambit' (finger spins round the ring) or 'balisong' (handle flips);
// pose: the resting hold (the balisongs rest with the blade lying flat, pointing left). inspect.dur/lead time the inspect.
export const SKINS = {
  knife: {
    none: { name: 'Combat Knife', desc: 'Standard issue.' },
    talon: { name: 'Karambit', desc: 'Hooked karambit with a finger ring. Spins round your finger.', model: 'sk_talon', wrapable: true, anim: 'karambit', pose: { x: -0.28, y: -0.9, z: 0.3 }, inspect: { dur: 5.0, lead: 0.04 } },
    machete: { name: 'Machete', desc: 'Wide jungle blade with a rubber grip. Rests on your shoulder.', model: 'sk_machete', wrapable: true, inspect: { style: 'shoulder', dur: 2.1 } },
    peppermint: { name: 'Candy Cane', desc: 'A sharpened candy cane.', model: 'sk_peppermint', inspect: { axis: 'x', turns: 2, height: 0.45, dur: 1.9 } },
    balisong: { name: 'Balisong', desc: 'Butterfly knife. Flips open and shut in your hand.', model: 'sk_butterfly', wrapable: true, anim: 'balisong', pose: { x: 0.5, y: 0, z: 1.5708 }, inspect: { dur: 8.2, lead: 0.03 } },
    skeleton: { name: 'Keylisong', desc: 'A chunky gold key on balisong handles. Flips open and shut.', model: 'sk_skeleton', anim: 'balisong', pose: { x: 0.5, y: 0, z: 1.5708 }, inspect: { dur: 8.2, lead: 0.03 } },
    prism: { name: 'Prism', desc: 'A pale crystal blade with cyan shards round the guard.', model: 'sk_prism', inspect: { axis: 'y', turns: 2, height: 0.4, dur: 1.9 } },
    gilded: { name: 'Keyrambit', desc: 'Solid gold karambit with key teeth on its back and a ruby in the ring.', model: 'sk_gilded', anim: 'karambit', pose: { x: -0.28, y: -0.9, z: 0.3 }, inspect: { dur: 5.0, lead: 0.04 } },
  },
  // battle axe skins: the user's own models (public/models/ax_<id>.glb), made in the axe's own frame (grip at the origin,
  // head up, same tip), so they keep its hold, chops, inspect and boomerang throw. M_Glow_* parts glow.
  axe: {
    none: { name: 'Battle Axe', desc: 'Standard issue.' },
    street: { name: 'Street Sign', desc: 'A yellow warning sign on its pole.', model: 'ax_street' },
    balloon: { name: 'Balloon Axe', desc: 'Twisted from yellow, blue and green balloons.', model: 'ax_balloon' },
    keyttle: { name: 'Keyttle Axe', desc: 'A double-bitted axe in solid gold, with a key for a pommel.', model: 'ax_keyttle' },
    tiki: { name: 'Tiki Axe', desc: 'A carved tiki face between two wooden blades, crowned with leaves.', model: 'ax_tiki' },
    mimic: { name: 'Mimic Axe', desc: 'A ring of fangs round a red throat. It bites back.', model: 'ax_mimic' },
    nordic: { name: 'Nordic Axe', desc: 'Dark iron with runes that glow ice blue.', model: 'ax_nordic' },
    gloriousaxe: { name: 'Glorious Battle Axe', desc: 'Violet and gold, double-headed.', model: 'ax_glorious' },
    cerulean: { name: 'Cerulean Axe', desc: 'A glowing blue crescent on a black spiked haft.', model: 'ax_cerulean' },
  },
  // katana skins: the user's own models (public/models/kt_<id>.glb), made in the Katana's own frame, so they keep its hold,
  // swings, inspect and deflect. fx: 'arch' adds the Arch Katana's aura (fx/frost.js)
  katana: {
    none: { name: 'Katana', desc: 'Standard issue.' },
    cutlass: { name: 'Cutlass', desc: 'A pirate\'s blade with a brass basket guard.', model: 'kt_cutlass', wrapable: true },
    linked: { name: 'Linked Sword', desc: 'Blue steel, gold guard, a long straight blade.', model: 'kt_linked', wrapable: true },
    pixel: { name: 'Pixel Katana', desc: 'Every edge a staircase.', model: 'kt_pixel' },
    swordfish: { name: 'Swordfish', desc: 'Hold it by the tail.', model: 'kt_swordfish' },
    keytana: { name: 'Keytana', desc: 'A long gold key with a katana\'s curve.', model: 'kt_keytana' },
    saber: { name: 'Saber', desc: 'A blade of cyan light.', model: 'kt_saber' },
    riptide: { name: 'Riptide Katana', desc: 'Navy and cyan, ringed in gold, curling like a wave.', model: 'kt_riptide' },
    crystalk: { name: 'Crystal Katana', desc: 'A blade of faceted ice.', model: 'kt_crystalk' },
    stellar: { name: 'Stellar Katana', desc: 'Midnight blue and starlight, with white wings at the guard.', model: 'kt_stellar' },
    arch: { name: 'Arch Katana', desc: 'Obsidian and jade with feathered wings. Shrouded in green smoke.', model: 'kt_arch', fx: 'arch' },
  },
  // Pulsar skins: recoloured copies of its model (tools/pulsar_glb.py VARIANTS), so they keep every move. orb: the colour of
  // the shots, their trail and their burst (anyone who sees you fire sees it too).
  pulsar: {
    none: { name: 'Pulsar', desc: 'Standard issue. Mint orbs.', orb: 0x3dffd0 },
    solar: { name: 'Solar Pulsar', desc: 'Ivory and gold. Fires little suns.', model: 'pl_solar', orb: 0xffae2e },
    abyss: { name: 'Abyss Pulsar', desc: 'Black and violet. Its orbs hum.', model: 'pl_abyss', orb: 0xc06bff },
    toxic: { name: 'Toxic Pulsar', desc: 'Olive and hazard yellow. Acid-green orbs.', model: 'pl_toxic', orb: 0x8cff3a },
  },
  // scythe skins: the user's own models (public/models/sc_<id>.glb); they keep the Scythe's hold, equip and swings, and its
  // inspect unless `moves` names their own keyed moves in viewmodel.js (KEYED) with `inspect` timing them
  scythe: {
    none: { name: 'Scythe', desc: 'Standard issue.' },
    glorious: { name: 'Glorious Scythe', desc: 'Purple and gold, with gilded scrolls up the shaft.', model: 'sc_glorious', wrapable: true },
    anchor: { name: 'Anchor', desc: 'A blackened ship\'s anchor with an ivory-bound grip.', model: 'sc_anchor', wrapable: true },
    sakura: { name: 'Sakura Scythe', desc: 'A cherry branch with a pink blade.', model: 'sc_sakura' },
    batwing: { name: 'Bat Scythe', desc: 'A bat\'s wing for a blade.', model: 'sc_batwing' },
    palm: { name: 'Palm Scythe', desc: 'A palm tree, coconuts and all.', model: 'sc_palm' },
    cryo: { name: 'Cryo Scythe', desc: 'Frozen blue, with spikes of ice.', model: 'sc_cryo' },
    crystal: { name: 'Crystal Scythe', desc: 'Carved from one piece of ice. Wrapped in frost.', model: 'sc_crystal', fx: 'frost' },
    gothic: { name: 'Gothic Pickaxe', desc: 'A double-bladed pick in blackened tracery.', model: 'sc_gothic', wrapable: true },
    bugnet: { name: 'Bug Net', desc: 'For catching bugs, and players.', model: 'sc_bugnet', moves: 'bugnet', inspect: { dur: 5.6, lead: 0.018 } },
    keythe: { name: 'Keythe', desc: 'A giant gold key bent into a scythe.', model: 'sc_keythe', moves: 'keythe', inspect: { dur: 6.6, lead: 0.03 } },
  },
  // Keep the existing skin keys and model URLs so saved loadouts and unlocks continue to work.
  xenogun: {
    none: { name: 'Xenogun', desc: 'Red enamel, gold trim and a glowing green core.' },
    rosy: { name: 'Ray Gun', desc: 'A sky-blue orb, floating rings and a bright gold dish.', model: 'xg_rosy' },
    gothicxeno: { name: 'Gothic Xenogun', desc: 'Black bat wings and curved silver talons.', model: 'xg_gothic' },
    repulsar: { name: 'Repulsor', desc: 'Crimson armor with icy blue light panels and a holographic sight.', model: 'xg_repulsar' },
    mintman: { name: 'Redman Xenogun', desc: 'A little red buddy carries a miniature Xenogun.', model: 'xg_mintman' },
    gloriousxeno: { name: 'Glorious Xenogun', desc: 'A raised gold star and curling filigree over royal purple.', model: 'xg_glorious' },
    twilight: { name: 'Midnight Festive Xenogun', desc: 'Blue and lilac lights twinkle against a midnight finish.', model: 'xg_twilight' },
    singularity: { name: 'Singularity', desc: 'Three silver rings frame a dark core traced in violet light.', model: 'xg_solar' },
  },
};

// every skin id is unique across weapons, so unlock ids are just 'skin:<id>'
export const SKIN_LIST = Object.fromEntries(Object.values(SKINS).flatMap((s) => Object.entries(s)).filter(([k]) => k !== 'none'));
// skin id -> the weapon it belongs to ('talon' -> 'knife')
export const SKIN_WEAPON = Object.fromEntries(Object.entries(SKINS).flatMap(([w, s]) => Object.keys(s).filter((k) => k !== 'none').map((k) => [k, w])));

// The name to show for a weapon: the equipped skin's name when it wears one ('Bat Scythe'), else the weapon's own.
export function weaponName(def, skins) { const s = def && skinOf(def.id, skins); return s ? s.name : def ? def.name : ''; }

// The skin a weapon wears for the given choices ({ knife: 'talon' }), or null for its own model.
export function skinOf(weaponId, skins) {
  const k = skins && skins[weaponId];
  return k && k !== 'none' && SKINS[weaponId] && SKINS[weaponId][k] ? SKINS[weaponId][k] : null;
}
