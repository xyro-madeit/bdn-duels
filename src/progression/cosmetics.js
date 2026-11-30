import * as THREE from 'three';

// Cosmetics: gun wraps (painted over the gun body/handguard), melee blade skins,
// avatar colors (glove cuffs in first person, visor/armband in third person) and hats.
import { WRAPS, tickWraps } from './wraps.js';
export { WRAPS };

// Animated cosmetics: tickCosmetics(t) is called once per frame by the game and the locker preview.
export function tickCosmetics(t) { tickWraps(t); }

export const SKINS = {
  none: { name: 'Steel', desc: 'Standard blade.', mat: null },
  obsidian: { name: 'Obsidian', desc: 'Volcanic black glass.', mat: () => new THREE.MeshStandardMaterial({ color: 0x121216, metalness: 0.4, roughness: 0.08 }) },
  ruby: { name: 'Ruby', desc: 'Deep red gemstone.', mat: () => new THREE.MeshStandardMaterial({ color: 0x9b111e, emissive: 0x3a0008, metalness: 0.4, roughness: 0.15 }) },
  plasma: { name: 'Plasma', desc: 'A blade of pure energy.', mat: () => new THREE.MeshStandardMaterial({ color: 0x7ff9ff, emissive: 0x2ee6ff, emissiveIntensity: 1.6, roughness: 0.2 }) },
  gold: { name: 'Gilded', desc: 'Polished gold edge.', mat: () => new THREE.MeshStandardMaterial({ color: 0xd4a93a, metalness: 0.95, roughness: 0.2 }) },
};

export const COLORS = {
  graphite: { name: 'Graphite', hex: 0x2b2e33 },
  teal: { name: 'Teal', hex: 0x36d6b0 },
  crimson: { name: 'Crimson', hex: 0xd8433a },
  violet: { name: 'Violet', hex: 0x8e6cff },
  sunset: { name: 'Sunset', hex: 0xff9a3c },
  ghost: { name: 'Ghost White', hex: 0xeef2f5 },
};

export const HATS = {
  none: { name: 'Helmet', desc: 'Standard issue.' },
  beanie: { name: 'Beanie', desc: 'Warm and cozy.' },
  cap: { name: 'Ball Cap', desc: 'Brim forward, always.' },
  headset: { name: 'Headset', desc: 'Comms online.' },
  bucket: { name: 'Bucket Hat', desc: 'Effortless.' },
  crown: { name: 'Crown', desc: 'For the champion.' },
  halo: { name: 'Halo', desc: 'Glowing above it all.' },
};

const cache = {};
export const wrapMaterial = (id) => (WRAPS[id] && WRAPS[id].mat ? (cache['w' + id] || (cache['w' + id] = WRAPS[id].mat())) : null);
export const skinMaterial = (id) => (SKINS[id] && SKINS[id].mat ? (cache['s' + id] || (cache['s' + id] = SKINS[id].mat())) : null);

// Hat meshes sit on the soldier's head group (head origin = neck, top of head ~ y 0.32).
export function buildHat(id, color = 0x36d6b0) {
  const g = new THREE.Group();
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  const b = (w, h, d, mat, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  if (id === 'beanie') { b(0.34, 0.16, 0.34, m(color), 0, 0.36, 0); b(0.36, 0.05, 0.36, m(0x222428), 0, 0.29, 0); b(0.08, 0.06, 0.08, m(0xeeeeee), 0, 0.47, 0); }
  if (id === 'cap') { b(0.34, 0.12, 0.34, m(color), 0, 0.36, 0); b(0.3, 0.025, 0.16, m(color), 0, 0.31, -0.24); }
  if (id === 'headset') { b(0.36, 0.04, 0.08, m(0x222428), 0, 0.34, 0); b(0.05, 0.14, 0.12, m(0x222428), -0.18, 0.2, 0); b(0.05, 0.14, 0.12, m(0x222428), 0.18, 0.2, 0); b(0.03, 0.03, 0.16, m(color, { emissive: color, emissiveIntensity: 0.6 }), -0.17, 0.12, -0.1); }
  if (id === 'bucket') { b(0.32, 0.14, 0.32, m(0xc8b98f), 0, 0.37, 0); b(0.46, 0.025, 0.46, m(0xc8b98f), 0, 0.3, 0); }
  if (id === 'crown') { const gold = m(0xd4a93a, { metalness: 0.9, roughness: 0.25 }); b(0.32, 0.08, 0.32, gold, 0, 0.36, 0); for (const [x, z] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13], [0, -0.15]]) b(0.05, 0.1, 0.05, gold, x, 0.44, z); }
  if (id === 'halo') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffe066, emissiveIntensity: 1.5 })); t.rotation.x = Math.PI / 2; t.position.y = 0.52; g.add(t); }
  return g;
}

export function rewardInfo(id) {
  const [kind, key] = id.split(':');
  const map = { wrap: WRAPS, skin: SKINS, color: COLORS, hat: HATS }[kind];
  return { kind, key, name: map && map[key] ? map[key].name : key };
}
