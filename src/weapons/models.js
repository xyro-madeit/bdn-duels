import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { wrapMaterial } from '../progression/cosmetics.js';
import { prepareWrapped } from '../progression/wraps.js';
import { cloneModel, ROLE_BY_MATERIAL } from './glb.js';
import { SKIN_BUILDERS } from './skinmodels.js';
import { skinOf } from '../progression/skins.js';

// Procedural toy-box models for every weapon + blocky arms. Origin = where the right hand
// grips, x right, y up, barrel toward -z. Each builder returns anchors the viewmodel animates:
// muzzle, mag, rightHand/Elbow, leftHand/Elbow (null = one-handed), and optional moving parts.
// Grounded materials: metal parts reflect the environment map, polymer is matte, wood is satin.
export const PALETTE = {
  body: 0x34383f, dark: 0x1c1e22, wrap: 0x5f6b4e, mag: 0x2b2d31, accent: 0x7d5a3c, wood: 0x6e4428,
  steel: 0xbfc5cd, gold: 0xa8843c, pink: 0xa83232, purple: 0x474b63,
  sleeve: 0x3a414b, cuff: 0x1a1c1f, skin: 0x8b8f97,
};
const SURF = {
  [PALETTE.body]: { metalness: 0.75, roughness: 0.38 }, [PALETTE.steel]: { metalness: 0.9, roughness: 0.22 },
  [PALETTE.gold]: { metalness: 0.85, roughness: 0.3 }, [PALETTE.dark]: { metalness: 0.1, roughness: 0.75 },
  [PALETTE.mag]: { metalness: 0.5, roughness: 0.5 }, [PALETTE.wood]: { metalness: 0, roughness: 0.55 },
  [PALETTE.sleeve]: { metalness: 0, roughness: 0.95 }, [PALETTE.skin]: { metalness: 0, roughness: 0.85 },
};
const M = {};
function mat(hex, extra = {}) {
  const k = hex + JSON.stringify(extra);
  return M[k] || (M[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.2, ...(SURF[hex] || {}), ...extra }));
}

// Box part. Thin bevel-less boxes read fine at viewmodel scale; no cartoon outlines.
export function part(parent, w, h, d, color, x, y, z, rx = 0, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, typeof color === 'object' ? color : mat(color, opts.mat || {}));
  m.position.set(x, y, z); m.rotation.x = rx;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.ry) m.rotation.y = opts.ry;
  m.castShadow = true;
  if (typeof color !== 'object') m.userData.hex = color; // lets cosmetics find body/blade parts
  parent.add(m);
  return m;
}
const P = PALETTE;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function holo(g, y, z, color = P.wrap) {
  part(g, 0.05, 0.022, 0.09, P.dark, 0, y - 0.019, z + 0.03);
  part(g, 0.08, 0.009, 0.014, color, 0, y + 0.034, z, 0, { outline: false });
  part(g, 0.009, 0.05, 0.014, color, -0.0355, y + 0.007, z, 0, { outline: false });
  part(g, 0.009, 0.05, 0.014, color, 0.0355, y + 0.007, z, 0, { outline: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.05), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.14, depthWrite: false }));
  glass.position.set(0, y + 0.007, z); g.add(glass);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 16), new THREE.MeshBasicMaterial({ color: 0xff2d55 }));
  dot.position.set(0, y, z - 0.002); g.add(dot);
}
function irons(g, y, zRear, zFront) {
  part(g, 0.008, 0.014, 0.01, P.dark, -0.012, y, zRear, 0, { outline: false });
  part(g, 0.008, 0.014, 0.01, P.dark, 0.012, y, zRear, 0, { outline: false });
  part(g, 0.007, 0.014, 0.01, P.mag, 0, y, zFront, 0, { outline: false });
}


// One throwing dagger (our design): a leaf-shaped blade, dark in the middle with bright steel bevels, and a flat black
// grip with four cut-outs. Grip at the origin, blade toward -z, the flat of the blade facing up (+y).
const DAGGER_GEO = {};
function leaf(len, half, depth) {
  const k = [len, half, depth].join();
  if (DAGGER_GEO[k]) return DAGGER_GEO[k];
  const sh = new THREE.Shape();
  sh.moveTo(-half * 0.62, 0); sh.lineTo(-half, len * 0.55); sh.lineTo(0, len); sh.lineTo(half, len * 0.55); sh.lineTo(half * 0.62, 0); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.5, bevelSize: Math.min(half * 0.18, 0.004), bevelSegments: 1 });
  g.translate(0, 0, -depth / 2); g.rotateX(-Math.PI / 2); // length along -z, thickness along y
  return (DAGGER_GEO[k] = g);
}
export function buildDagger(parent) {
  const d = new THREE.Group(); parent.add(d);
  const edge = new THREE.Mesh(leaf(0.24, 0.03, 0.004), mat(P.steel, { metalness: 0.85, roughness: 0.2 })); edge.position.z = -0.012; edge.userData.hex = P.steel;
  const core = new THREE.Mesh(leaf(0.205, 0.02, 0.009), mat(0x1c1f26, { metalness: 0.55, roughness: 0.35 })); core.position.z = -0.014; core.userData.hex = P.purple;
  edge.castShadow = core.castShadow = true; d.add(edge, core);
  part(d, 0.052, 0.018, 0.016, P.dark, 0, 0, -0.006);                    // collar
  part(d, 0.009, 0.014, 0.13, P.dark, -0.0155, 0, 0.06);                 // grip: two rails...
  part(d, 0.009, 0.014, 0.13, P.dark, 0.0155, 0, 0.06);
  for (let i = 0; i < 5; i++) part(d, 0.04, 0.014, 0.011, P.dark, 0, 0, 0.0045 + i * 0.0275); // ...and bars, leaving four holes
  return d;
}

const BUILDERS = {
  striker(g, o) {
    part(g, 0.075, 0.1, 0.4, P.body, 0, 0.02, -0.14);
    part(g, 0.072, 0.075, 0.22, P.wrap, 0, 0.012, -0.45);
    part(g, 0.03, 0.03, 0.16, P.dark, 0, 0.026, -0.63);
    part(g, 0.046, 0.046, 0.05, P.dark, 0, 0.026, -0.72);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.07, 0.02, 0.25);
    o.mag = part(g, 0.05, 0.16, 0.08, P.mag, 0, -0.11, -0.17, -0.12);
    part(g, 0.06, 0.08, 0.2, P.body, 0, 0.0, 0.16);
    part(g, 0.066, 0.115, 0.035, P.dark, 0, -0.012, 0.27);
    holo(g, 0.1, -0.15, P.dark);
    o.muzzle.set(0, 0.026, -0.75);
    o.left = [V(-0.005, -0.03, -0.45), V(-0.2, -0.22, -0.18)];
  },
  triburst(g, o) {
    part(g, 0.08, 0.1, 0.44, P.body, 0, 0.02, -0.15);
    part(g, 0.074, 0.08, 0.2, P.accent, 0, 0.012, -0.47);
    part(g, 0.03, 0.03, 0.12, P.dark, 0, 0.026, -0.63);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.07, 0.02, 0.25);
    o.mag = part(g, 0.05, 0.15, 0.075, P.mag, 0, -0.105, -0.19, -0.2);
    part(g, 0.065, 0.09, 0.22, P.body, 0, -0.005, 0.17);
    part(g, 0.05, 0.05, 0.15, P.dark, 0, 0.1, -0.14); // 2x scope
    part(g, 0.056, 0.056, 0.02, P.accent, 0, 0.1, -0.22);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshBasicMaterial({ color: 0x5ff0ff }));
    lens.position.set(0, 0.1, -0.0645); lens.rotation.y = Math.PI; g.add(lens);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.003, 12), new THREE.MeshBasicMaterial({ color: 0xff2d55 }));
    dot.position.set(0, 0.1, -0.23); g.add(dot);
    o.muzzle.set(0, 0.026, -0.7);
    o.left = [V(-0.005, -0.035, -0.47), V(-0.2, -0.22, -0.2)];
  },
  wasp(g, o) {
    part(g, 0.07, 0.1, 0.3, P.purple, 0, 0.02, -0.1);
    part(g, 0.028, 0.028, 0.12, P.dark, 0, 0.03, -0.31);
    part(g, 0.05, 0.11, 0.06, P.dark, 0, -0.07, 0.02, 0.25);
    o.mag = part(g, 0.045, 0.2, 0.06, P.mag, 0, -0.14, -0.13);
    part(g, 0.04, 0.1, 0.05, P.dark, 0, -0.07, -0.24); // front grip
    part(g, 0.02, 0.06, 0.18, P.dark, 0.02, 0.0, 0.13); // folded stock
    irons(g, 0.077, 0.02, -0.24);
    o.muzzle.set(0, 0.03, -0.38);
    o.left = [V(0, -0.11, -0.24), V(-0.2, -0.26, -0.02)];
  },
  // rough draft: cryo SMG, frosted white receiver, glowing coolant cell as the magazine, finned shroud
  permafrost(g, o) {
    const ICE = 0xdbe9f2, GLOW = { emissive: 0x2a9fd6, emissiveIntensity: 1.3 };
    part(g, 0.07, 0.1, 0.32, ICE, 0, 0.02, -0.1, 0, { mat: { metalness: 0.45, roughness: 0.35 } });
    part(g, 0.05, 0.06, 0.22, P.dark, 0, 0.03, -0.38);
    for (let i = 0; i < 4; i++) part(g, 0.064, 0.074, 0.012, 0x7fd8ff, 0, 0.03, -0.3 - i * 0.05, 0, { outline: false, mat: GLOW });
    part(g, 0.024, 0.024, 0.08, P.dark, 0, 0.03, -0.54);
    part(g, 0.05, 0.11, 0.06, P.dark, 0, -0.07, 0.02, 0.25);
    o.mag = part(g, 0.05, 0.2, 0.07, 0x7fd8ff, 0, -0.14, -0.14, 0, { mat: { ...GLOW, roughness: 0.2 } });
    part(g, 0.04, 0.1, 0.05, P.dark, 0, -0.07, -0.26); // front grip
    part(g, 0.024, 0.07, 0.18, ICE, 0, 0.0, 0.15);     // stock
    irons(g, 0.077, 0.02, -0.26);
    o.muzzle.set(0, 0.03, -0.59);
    o.left = [V(0, -0.11, -0.26), V(-0.2, -0.26, -0.02)];
  },
  // rough draft: carbine with a thick blade folded flat under the barrel
  gunblade(g, o) {
    part(g, 0.075, 0.1, 0.38, P.body, 0, 0.02, -0.08);
    part(g, 0.03, 0.03, 0.4, P.dark, 0, 0.035, -0.46);
    part(g, 0.016, 0.075, 0.5, P.steel, 0, -0.04, -0.5, 0, { mat: { metalness: 0.6, roughness: 0.2 } }); // the folded blade
    part(g, 0.062, 0.018, 0.05, P.gold, 0, -0.082, -0.27);                                              // guard
    part(g, 0.05, 0.11, 0.06, P.dark, 0, -0.07, 0.04, 0.25);
    part(g, 0.068, 0.11, 0.26, P.body, 0, 0.0, 0.22);
    o.mag = part(g, 0.05, 0.14, 0.06, P.mag, 0, -0.1, -0.12);
    irons(g, 0.077, 0.02, -0.3);
    o.muzzle.set(0, 0.035, -0.68);
    o.left = [V(-0.005, -0.03, -0.3), V(-0.2, -0.24, -0.1)];
  },
  // the Gunblade's sword form: the rifle's body becomes the hilt, the blade swings out to the front
  gunblade_blade(g, o) {
    part(g, 0.04, 0.2, 0.04, P.dark, 0, 0, 0);
    part(g, 0.08, 0.08, 0.2, P.body, 0, 0.15, 0.02);
    part(g, 0.12, 0.016, 0.07, P.gold, 0, 0.21, 0);
    part(g, 0.022, 0.82, 0.075, P.steel, 0, 0.64, 0, 0, { mat: { metalness: 0.6, roughness: 0.2 } });
    part(g, 0.008, 0.8, 0.012, 0xffffff, 0, 0.64, -0.04, 0, { outline: false });
    o.left = [V(0, -0.1, 0), V(-0.22, -0.3, 0.2)]; o.melee = true; o.tip = V(0, 1.04, 0);
  },
  // simple fallbacks (the Blender GLBs replace these once loaded)
  energy(g, o) {
    // the left pistol sits in its own group, pivoting in the left hand, so animations can move it alone
    const lg = new THREE.Group(); lg.name = 'left_gun'; lg.position.set(-0.26, -0.055, 0.03); g.add(lg); o.leftGun = lg;
    for (const [p, x, y, z] of [[g, 0, 0, 0], [lg, 0, 0.055, -0.03]]) {
      part(p, 0.05, 0.07, 0.22, 0xe8edf3, x, 0.02 + y, -0.05 + z, 0, { mat: { metalness: 0.5, roughness: 0.3 } });
      part(p, 0.052, 0.02, 0.06, 0x2ee6ff, x, 0.0 + y, -0.06 + z, 0, { outline: false, mat: { emissive: 0x2ee6ff, emissiveIntensity: 2.5 } });
      part(p, 0.04, 0.1, 0.05, P.dark, x, -0.06 + y, 0.03 + z, 0.25);
    }
    o.muzzle.set(0, 0.03, -0.17); o.left = [V(-0.26, -0.055, 0.03), V(-0.4, -0.2, 0.3)]; // akimbo: left hand holds the second pistol
  },
  // Daggers: one in each hand (the left one in its own group, like the Energy Pistols), thrown right then left
  daggers(g, o) {
    const r = new THREE.Group(); r.name = 'right_blade'; g.add(r); o.rightBlade = r;
    buildDagger(r).rotation.set(0.55, 0, -0.12);
    const lg = new THREE.Group(); lg.name = 'left_gun'; lg.position.set(-0.34, -0.035, 0.03); g.add(lg); o.leftGun = lg;
    buildDagger(lg).rotation.set(0.55, 0, 0.2);
    o.muzzle.set(0, 0.13, -0.2); o.left = [V(-0.34, -0.08, 0.05), V(-0.5, -0.22, 0.3)];
    o.right = [V(0.002, -0.045, 0.05), V(0.13, -0.2, 0.3)];
  },
  trowel(g, o) {
    part(g, 0.04, 0.16, 0.04, 0xb5642e, 0, 0, 0);
    part(g, 0.016, 0.06, 0.016, P.steel, 0, 0.1, -0.01);
    part(g, 0.012, 0.3, 0.2, 0x3e4a6b, 0, 0.27, -0.06, 0, { mat: { metalness: 0.6, roughness: 0.35 } });
    o.left = null; o.melee = true; o.tip = V(0, 0.47, -0.025);
  },
  medkit(g, o) { part(g, 0.2, 0.15, 0.08, 0xf2f2f2, 0, 0.05, 0); part(g, 0.2, 0.05, 0.085, 0xd8332b, 0, 0.05, 0, 0, { outline: false }); part(g, 0.05, 0.13, 0.086, 0xd8332b, 0, 0.05, 0, 0, { outline: false }); o.left = null; o.util = true; },
  warhorn(g, o) { part(g, 0.05, 0.05, 0.2, 0x7a4a2a, 0, 0.03, -0.05); part(g, 0.09, 0.09, 0.08, 0x7a4a2a, 0, 0.06, -0.18); part(g, 0.1, 0.1, 0.02, P.gold, 0, 0.06, -0.22); o.left = null; o.util = true; },
  breacher(g, o) {
    part(g, 0.08, 0.1, 0.32, P.body, 0, 0.02, -0.08);
    part(g, 0.045, 0.045, 0.52, P.dark, 0, 0.04, -0.46);
    part(g, 0.04, 0.04, 0.42, P.dark, 0, -0.012, -0.42);
    o.pump = part(g, 0.075, 0.065, 0.18, P.wrap, 0, -0.012, -0.42);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.07, 0.03, 0.3);
    part(g, 0.065, 0.1, 0.24, P.wood, 0, -0.005, 0.2);
    part(g, 0.012, 0.012, 0.012, P.mag, 0, 0.068, -0.7, 0, { outline: false });
    part(g, 0.03, 0.01, 0.06, P.dark, 0, 0.068, -0.02, 0, { outline: false });
    o.muzzle.set(0, 0.04, -0.73);
    o.left = [V(-0.005, -0.04, -0.42), V(-0.2, -0.22, -0.16)];
  },
  twinfang(g, o) {
    part(g, 0.075, 0.09, 0.2, P.body, 0, 0.02, -0.06);
    part(g, 0.034, 0.034, 0.5, P.dark, -0.019, 0.035, -0.4);
    part(g, 0.034, 0.034, 0.5, P.dark, 0.019, 0.035, -0.4);
    part(g, 0.07, 0.05, 0.26, P.wood, 0, -0.01, -0.3);
    part(g, 0.055, 0.12, 0.065, P.wood, 0, -0.07, 0.03, 0.35);
    part(g, 0.065, 0.1, 0.26, P.wood, 0, -0.01, 0.2);
    part(g, 0.012, 0.008, 0.48, P.gold, 0, 0.056, -0.4, 0, { outline: false });
    o.muzzle.set(0, 0.035, -0.66);
    o.left = [V(0, -0.045, -0.3), V(-0.2, -0.22, -0.06)];
  },
  longshot(g, o) {
    part(g, 0.075, 0.095, 0.42, P.body, 0, 0.02, -0.1);
    part(g, 0.032, 0.032, 0.6, P.dark, 0, 0.03, -0.6);
    part(g, 0.05, 0.05, 0.06, P.dark, 0, 0.03, -0.92);
    part(g, 0.056, 0.056, 0.28, P.dark, 0, 0.1, -0.12); // scope
    part(g, 0.066, 0.066, 0.04, P.wrap, 0, 0.1, -0.27);
    part(g, 0.064, 0.064, 0.03, P.wrap, 0, 0.1, 0.03);
    o.bolt = part(g, 0.05, 0.02, 0.02, P.steel, 0.05, 0.04, 0.0);
    o.mag = part(g, 0.05, 0.08, 0.09, P.mag, 0, -0.07, -0.13);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.07, 0.04, 0.3);
    part(g, 0.068, 0.115, 0.3, P.body, 0, -0.005, 0.24);
    o.muzzle.set(0, 0.03, -0.96);
    o.left = [V(-0.005, -0.03, -0.42), V(-0.2, -0.22, -0.16)];
  },
  quill(g, o) {
    part(g, 0.06, 0.08, 0.5, P.wood, 0, 0.01, -0.15);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.07, 0.03, 0.3);
    part(g, 0.64, 0.03, 0.04, P.wrap, 0, 0.05, -0.42);
    part(g, 0.05, 0.08, 0.05, P.dark, -0.31, 0.05, -0.38);
    part(g, 0.05, 0.08, 0.05, P.dark, 0.31, 0.05, -0.38);
    o.string = part(g, 0.6, 0.006, 0.006, P.steel, 0, 0.055, -0.3, 0, { outline: false });
    o.bolt = part(g, 0.012, 0.012, 0.42, P.steel, 0, 0.065, -0.36);
    part(g, 0.03, 0.03, 0.04, P.pink, 0, 0.065, -0.13, 0, { outline: false });
    irons(g, 0.08, -0.02, -0.38);
    o.muzzle.set(0, 0.065, -0.58);
    o.left = [V(0, -0.04, -0.3), V(-0.2, -0.24, -0.06)];
  },
  buzzsaw(g, o) {
    part(g, 0.14, 0.14, 0.32, P.body, 0, 0.0, -0.05);
    const spin = new THREE.Group(); spin.position.set(0, 0, -0.2); g.add(spin);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(spin, 0.026, 0.026, 0.5, P.dark, Math.cos(a) * 0.04, Math.sin(a) * 0.04, -0.25); }
    part(spin, 0.11, 0.11, 0.03, P.accent, 0, 0, -0.45);
    o.spin = spin;
    part(g, 0.03, 0.03, 0.16, P.dark, 0, 0.11, -0.1);
    part(g, 0.03, 0.05, 0.03, P.dark, 0, 0.085, -0.02);
    part(g, 0.03, 0.05, 0.03, P.dark, 0, 0.085, -0.18);
    o.mag = part(g, 0.12, 0.12, 0.13, P.mag, -0.13, -0.03, -0.02);
    part(g, 0.055, 0.12, 0.065, P.dark, 0, -0.1, 0.06, 0.3);
    o.muzzle.set(0, 0, -0.72);
    o.left = [V(0, 0.11, -0.1), V(-0.22, -0.1, 0.1)];
  },
  sidekick(g, o) {
    part(g, 0.046, 0.055, 0.22, P.body, 0, 0.045, -0.08);
    part(g, 0.043, 0.03, 0.18, P.accent, 0, 0.004, -0.065);
    part(g, 0.042, 0.115, 0.056, P.dark, 0, -0.06, 0.012, 0.2);
    o.mag = part(g, 0.032, 0.03, 0.045, P.mag, 0, -0.12, 0.024, 0.2);
    part(g, 0.02, 0.02, 0.02, P.dark, 0, 0.045, -0.198);
    irons(g, 0.078, 0.0, -0.18);
    o.muzzle.set(0, 0.045, -0.21);
    o.left = [V(-0.028, -0.07, 0.0), V(-0.2, -0.24, 0.24)];
  },
  judge(g, o) {
    part(g, 0.04, 0.045, 0.22, P.steel, 0, 0.045, -0.17);
    o.cyl = part(g, 0.066, 0.066, 0.085, P.gold, 0, 0.032, -0.04);
    part(g, 0.046, 0.075, 0.12, P.body, 0, 0.02, 0.0);
    part(g, 0.044, 0.125, 0.058, P.wood, 0, -0.065, 0.035, 0.35);
    part(g, 0.014, 0.03, 0.02, P.dark, 0, 0.075, 0.05);
    irons(g, 0.075, 0.02, -0.27);
    o.muzzle.set(0, 0.045, -0.29);
    o.left = [V(-0.028, -0.075, 0.02), V(-0.2, -0.24, 0.26)];
  },
  hornet(g, o) {
    part(g, 0.046, 0.06, 0.2, P.purple, 0, 0.04, -0.07);
    part(g, 0.022, 0.022, 0.05, P.dark, 0, 0.045, -0.19);
    part(g, 0.042, 0.11, 0.05, P.dark, 0, -0.06, 0.012, 0.15);
    o.mag = part(g, 0.032, 0.17, 0.04, P.mag, 0, -0.1, 0.02, 0.15);
    irons(g, 0.077, 0.0, -0.16);
    o.muzzle.set(0, 0.045, -0.22);
    o.left = [V(-0.03, -0.08, -0.02), V(-0.2, -0.25, 0.24)];
  },
  rpg(g, o) {
    // launcher tube with a flared rear, front collar, a grip + foregrip and the rocket's warhead poking out the front
    part(g, 0.095, 0.095, 0.5, P.body, 0, 0.055, -0.17);
    part(g, 0.122, 0.122, 0.07, P.dark, 0, 0.055, 0.1);
    part(g, 0.108, 0.108, 0.045, P.dark, 0, 0.055, -0.42);
    part(g, 0.045, 0.11, 0.06, P.dark, 0, -0.055, 0.02, 0.25);
    part(g, 0.036, 0.09, 0.045, P.dark, 0, -0.04, -0.24);
    part(g, 0.026, 0.05, 0.036, P.mag, 0, 0.13, -0.32, 0, { outline: false });
    irons(g, 0.108, 0.0, -0.36);
    const rocket = new THREE.Group();
    part(rocket, 0.062, 0.062, 0.1, P.wrap, 0, 0, 0.0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.12, 4), mat(P.accent)); tip.rotation.x = -Math.PI / 2; tip.rotation.y = Math.PI / 4; tip.position.set(0, 0, -0.105); tip.castShadow = true; tip.userData.hex = P.accent; rocket.add(tip);
    rocket.position.set(0, 0.055, -0.52); g.add(rocket);
    o.ball = rocket;
    o.muzzle.set(0, 0.055, -0.62);
    o.left = [V(-0.03, -0.045, -0.24), V(-0.2, -0.24, 0.26)];
  },
  // Pulsar: the real model is public/models/pulsar.glb (tools/pulsar_glb.py); these are only its anchors until it loads
  pulsar(g, o) {
    o.muzzle.set(0, 0.046, -0.216);
    o.left = [V(-0.028, -0.07, 0.004), V(-0.2, -0.24, 0.24)];
  },
  xenogun(g, o) { // stand-in until public/models/xenogun.glb loads: a ray-gun barrel over a short grip
    part(g, 0.08, 0.08, 0.34, P.body, 0, 0.14, -0.2);
    part(g, 0.12, 0.12, 0.12, P.accent, 0, 0.14, 0.02);
    part(g, 0.05, 0.12, 0.06, P.dark, 0, 0.02, 0.03, 0.3);
    o.muzzle.set(0, 0.14, -0.4);
    o.right = [V(0, -0.02, 0.01), V(0.04, -0.4, 0.5)]; // one long arm reaching out from below (Rivals)
    o.left = [V(-0.2, -0.14, 0.14), V(-0.26, -0.56, 0.42)]; // only comes up in the reload (vm.oneHand)
  },
  signal(g, o) {
    part(g, 0.06, 0.06, 0.22, P.accent, 0, 0.045, -0.12);
    part(g, 0.07, 0.07, 0.03, P.mag, 0, 0.045, -0.23);
    part(g, 0.046, 0.06, 0.1, P.accent, 0, 0.01, 0.0);
    part(g, 0.044, 0.12, 0.058, P.dark, 0, -0.065, 0.03, 0.3);
    irons(g, 0.085, 0.0, -0.2);
    o.muzzle.set(0, 0.045, -0.25);
    o.left = [V(-0.03, -0.075, 0.02), V(-0.2, -0.24, 0.26)];
  },

  // ---- melee: held in the right hand, blade up (+y); the viewmodel tilts it forward
  fists(g, o) {
    o.left = [V(-0.17, 0.0, -0.05), V(-0.46, -0.66, 0.5)]; o.melee = true;
    // locker / third-person model: two rounded dark fists with a taped tan band. Hidden in first person,
    // where the arms are the fists. Tagged as blade so the equipped wrap covers them.
    const pv = new THREE.Group(); o.previewOnly = pv; g.add(pv);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d1f29, roughness: 0.55, metalness: 0.1 });
    const tan = new THREE.MeshStandardMaterial({ color: 0xd9b48b, roughness: 0.8 });
    const fist = (x, y, z, rx, ry, rz) => {
      const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.set(rx, ry, rz);
      const c = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.11, 0.11, 3, 0.022), dark); c.userData.hex = P.steel; c.castShadow = true;
      const band = new THREE.Mesh(new RoundedBoxGeometry(0.114, 0.036, 0.114, 2, 0.012), tan); band.position.y = 0.012; band.castShadow = true;
      const tip = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.1, 0.116, 2, 0.014), tan); tip.position.set(0.028, -0.004, 0); // tape over the knuckles
      f.add(c, band, tip); pv.add(f);
    };
    fist(0.0, 0.065, 0.0, 0.35, 0.65, 0.25);
    fist(0.025, -0.06, 0.03, -0.25, 0.4, -0.35);
  },
  // base combat knife: chunky thick blade with a sawtooth spine (fallback until knife.glb loads)
  knife(g, o) {
    part(g, 0.04, 0.15, 0.036, P.dark, 0, 0.0, 0);
    part(g, 0.046, 0.018, 0.074, P.gold, 0, 0.083, -0.012);
    part(g, 0.018, 0.24, 0.05, P.steel, 0, 0.21, -0.002, 0, { mat: { metalness: 0.6, roughness: 0.25 } });
    for (let i = 0; i < 6; i++) part(g, 0.016, 0.01, 0.012, P.steel, 0, 0.115 + i * 0.0175, 0.028, 0, { outline: false });
    o.left = null; o.melee = true; o.tip = V(0, 0.34, -0.011);
  },
  // hidden skin of the Knife
  butterfly(g, o) {
    part(g, 0.032, 0.1, 0.036, P.dark, 0, 0.0, 0);
    part(g, 0.065, 0.014, 0.045, P.gold, 0, 0.056, 0);
    part(g, 0.012, 0.19, 0.04, P.steel, 0, 0.16, 0, 0, { mat: { metalness: 0.6, roughness: 0.25 } });
    part(g, 0.006, 0.19, 0.008, P.wrap, 0, 0.16, -0.02, 0, { outline: false });
    o.left = null; o.melee = true; o.tip = V(0, 0.26, 0);
  },
  katana(g, o) {
    part(g, 0.036, 0.26, 0.036, P.dark, 0, 0.03, 0);
    for (let i = 0; i < 5; i++) part(g, 0.04, 0.012, 0.04, P.wrap, 0, -0.07 + i * 0.05, 0, 0, { outline: false });
    part(g, 0.1, 0.014, 0.1, P.gold, 0, 0.165, 0);
    part(g, 0.012, 0.86, 0.048, P.steel, 0, 0.6, 0, 0, { mat: { metalness: 0.6, roughness: 0.2 } });
    part(g, 0.006, 0.86, 0.01, 0xffffff, 0, 0.6, -0.026, 0, { outline: false });
    o.left = [V(0, -0.1, 0), V(-0.22, -0.3, 0.2)]; o.melee = true; o.tip = V(0, 1.03, 0);
  },
  doubleedge(g, o) {
    part(g, 0.04, 0.34, 0.04, P.dark, 0, 0, 0);
    part(g, 0.09, 0.016, 0.07, P.gold, 0, 0.18, 0); part(g, 0.09, 0.016, 0.07, P.gold, 0, -0.18, 0);
    part(g, 0.016, 0.5, 0.07, P.purple, 0, 0.44, 0, 0, { mat: { metalness: 0.4, roughness: 0.25 } });
    part(g, 0.016, 0.5, 0.07, P.purple, 0, -0.44, 0, 0, { mat: { metalness: 0.4, roughness: 0.25 } });
    o.left = [V(0, -0.12, 0), V(-0.22, -0.3, 0.2)]; o.melee = true; o.tip = V(0, 0.7, 0);
  },
  scythe(g, o) {
    part(g, 0.036, 1.4, 0.036, P.wood, 0, 0.3, 0);
    part(g, 0.05, 0.05, 0.05, P.gold, 0, 1.0, 0);
    // one continuous crescent blade: overlapping segments along an arc, tapering to a point
    const blade = new THREE.Group(); blade.position.set(0, 0.98, 0); g.add(blade);
    const cx = -0.3, cy = -0.12, R = 0.33, N = 9;
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const a = 0.42 + (i / N) * 2.0; // from just right of the pole top, sweeping over and down to the left
      const p = new THREE.Vector2(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      if (prev) {
        const mid = prev.clone().add(p).multiplyScalar(0.5), len = prev.distanceTo(p) + 0.012;
        const w = 0.07 * (1 - i / (N + 2)) + 0.012;
        part(blade, len, w, 0.012, P.steel, mid.x, mid.y - w * 0.3, 0, 0, { rz: Math.atan2(p.y - prev.y, p.x - prev.x), mat: { metalness: 0.85, roughness: 0.28 } });
      }
      prev = p;
    }
    part(blade, 0.07, 0.07, 0.03, P.dark, -0.02, 0.0, 0);
    o.left = [V(0, 0.35, 0), V(-0.24, 0.0, 0.25)]; o.melee = true; o.tip = V(-0.5, 0.9, 0);
  },
  hammer(g, o) {
    part(g, 0.04, 0.62, 0.04, P.wood, 0, 0.18, 0);
    part(g, 0.3, 0.16, 0.16, P.dark, 0, 0.5, 0);
    part(g, 0.02, 0.17, 0.17, P.gold, 0.16, 0.5, 0); part(g, 0.02, 0.17, 0.17, P.gold, -0.16, 0.5, 0);
    o.left = [V(0, 0.2, 0), V(-0.24, -0.1, 0.25)]; o.melee = true; o.tip = V(0, 0.58, 0);
  },
  axe(g, o) {
    part(g, 0.04, 0.6, 0.04, P.wood, 0, 0.17, 0);
    part(g, 0.05, 0.09, 0.07, P.dark, 0, 0.42, 0.03);
    part(g, 0.02, 0.22, 0.2, P.steel, 0, 0.42, -0.12, 0, { mat: { metalness: 0.6, roughness: 0.25 } });
    part(g, 0.022, 0.24, 0.02, P.wrap, 0, 0.42, -0.22, 0, { outline: false });
    o.left = null; o.melee = true; o.tip = V(0, 0.5, -0.2);
  },

  karambit(g, o) {
    part(g, 0.03, 0.11, 0.032, P.dark, 0, 0.0, 0);
    part(g, 0.01, 0.12, 0.034, P.steel, 0, 0.11, -0.03, 0.5, { mat: { metalness: 0.7, roughness: 0.25 } });
    o.left = null; o.melee = true; o.tip = V(0, 0.16, -0.08);
  },
  rapier(g, o) {
    part(g, 0.03, 0.14, 0.03, P.dark, 0, 0.0, 0);
    part(g, 0.12, 0.012, 0.04, P.gold, 0, 0.08, 0);
    part(g, 0.008, 0.9, 0.014, P.steel, 0, 0.53, 0, 0, { mat: { metalness: 0.8, roughness: 0.2 } });
    o.left = null; o.melee = true; o.tip = V(0, 0.98, 0);
  },
  bat(g, o) {
    part(g, 0.04, 0.3, 0.04, P.wood, 0, 0.08, 0);
    part(g, 0.065, 0.42, 0.065, P.wood, 0, 0.42, 0);
    part(g, 0.043, 0.1, 0.043, 0x1a1a1a, 0, -0.02, 0);
    o.left = [V(0, -0.1, 0), V(-0.22, -0.3, 0.2)]; o.melee = true; o.tip = V(0, 0.64, 0);
  },
  shard(g, o) {
    part(g, 0.03, 0.1, 0.032, 0xbfe8ff, 0, 0.0, 0, 0, { mat: { transparent: true, opacity: 0.5, metalness: 0.2, roughness: 0.05 } });
    part(g, 0.01, 0.17, 0.04, 0xd8f4ff, 0, 0.14, 0, 0, { mat: { transparent: true, opacity: 0.35, metalness: 0.2, roughness: 0.02 } });
    o.left = null; o.melee = true; o.tip = V(0, 0.23, 0);
  },
  glasscannon(g, o) {
    const gl = { mat: { transparent: true, opacity: 0.4, metalness: 0.2, roughness: 0.03 } };
    part(g, 0.04, 0.045, 0.24, 0xcfeeff, 0, 0.045, -0.17, 0, gl);
    part(g, 0.066, 0.066, 0.085, 0xcfeeff, 0, 0.032, -0.04, 0, gl);
    part(g, 0.046, 0.075, 0.12, 0xcfeeff, 0, 0.02, 0.0, 0, gl);
    part(g, 0.044, 0.125, 0.058, 0xcfeeff, 0, -0.065, 0.035, 0.35, gl);
    o.muzzle.set(0, 0.045, -0.3);
    o.left = [V(-0.028, -0.075, 0.02), V(-0.2, -0.24, 0.26)];
  },

  // ---- utilities (held in the right hand)
  frag(g, o) { part(g, 0.075, 0.08, 0.075, 0x4d5a3a, 0, 0.04, 0); part(g, 0.035, 0.03, 0.035, P.dark, 0, 0.095, 0); o.pin = part(g, 0.03, 0.03, 0.006, P.gold, 0.03, 0.11, 0); o.left = null; o.util = true; },
  flash(g, o) { part(g, 0.06, 0.11, 0.06, 0xd9dde3, 0, 0.05, 0); part(g, 0.065, 0.02, 0.065, P.wrap, 0, 0.06, 0); part(g, 0.03, 0.025, 0.03, P.dark, 0, 0.115, 0); o.left = null; o.util = true; },
  molotov(g, o) {
    const glass = { mat: { transparent: true, opacity: 0.55, roughness: 0.08, metalness: 0.1 } };
    part(g, 0.07, 0.1, 0.07, 0x5a7a3a, 0, 0.05, 0, 0, glass);
    part(g, 0.062, 0.06, 0.062, 0xb36a1a, 0, 0.03, 0, 0, { mat: { roughness: 0.3 } });
    part(g, 0.03, 0.06, 0.03, 0x5a7a3a, 0, 0.13, 0, 0, glass);
    part(g, 0.034, 0.05, 0.034, 0xd9c7a0, 0, 0.175, 0, 0.2, { mat: { roughness: 0.95 } });
    part(g, 0.03, 0.03, 0.03, 0xffb13a, 0, 0.21, 0, 0, { mat: { emissive: 0xff6a1a, emissiveIntensity: 3 } });
    o.left = null; o.util = true;
  },
  smoke(g, o) { part(g, 0.065, 0.12, 0.065, 0x8a8fa3, 0, 0.055, 0); part(g, 0.07, 0.025, 0.07, P.accent, 0, 0.12, 0); o.left = null; o.util = true; },
  jumppad(g, o) { part(g, 0.16, 0.035, 0.16, P.wrap, 0, 0.03, 0); part(g, 0.06, 0.04, 0.06, P.mag, 0, 0.06, 0); o.left = null; o.util = true; },
  dash(g, o) { part(g, 0.09, 0.05, 0.11, P.dark, 0, -0.02, 0.08); part(g, 0.05, 0.03, 0.05, 0x7ff9ff, 0, 0.01, 0.08, 0, { mat: { emissive: 0x2ee6c5, emissiveIntensity: 2 } }); o.left = null; o.util = true; },
};

// cos: { wrap } cosmetic id (optional)
export function buildGun(def, cos = null) {
  const g = new THREE.Group();
  const out = { group: g, mag: null, muzzle: new THREE.Vector3(), right: [V(0.005, -0.055, 0.03), V(0.12, -0.2, 0.3)], left: null };
  const skin = cos && cos.skins ? skinOf(def.id, cos.skins) : null; // a skin swaps the model (and its inspect), nothing else
  const mid = skin ? skin.model : def.model || def.id; // a weapon can show another weapon's model (the Gunblade's sword form uses the rifle)
  (BUILDERS[mid] || SKIN_BUILDERS[mid] || BUILDERS[def.id] || BUILDERS.striker)(g, out); // (a skin with only a made model starts from its weapon's anchors)
  if (skin) { out.inspect = skin.inspect || null; out.skin = skin; out.skinAnim = skin.anim || null; }
  out.rightBlade = out.rightBlade || null;
  // Blender model available? Swap the visuals, keep the procedural anchors as fallbacks.
  const glb = cloneModel(mid);
  if (glb) {
    for (const c of [...g.children]) g.remove(c);
    g.add(glb.group);
    glb.group.traverse((o) => { if (o.isMesh && o.material && ROLE_BY_MATERIAL[o.material.name]) o.userData.hex = P[ROLE_BY_MATERIAL[o.material.name]]; });
    out.ball = glb.ball || null; out.mag = glb.mag; out.pump = glb.pump || null; out.bolt = glb.bolt || null; out.spin = glb.spin || null; out.string = glb.string || null;
    if (glb.muzzle) out.muzzle.copy(glb.muzzle);
    if (glb.leftHand && out.left) out.left = [glb.leftHand, out.left[1]];
    if (glb.tip) out.tip = glb.tip;
    out.cyl = glb.cyl || null; out.ball = glb.ball || out.ball || null; out.handleA = glb.handleA; out.handleB = glb.handleB;
    out.leftGun = glb.leftGun || null;
    out.detailed = true;
  }
  if (out.util) out.right = [V(0, -0.02, 0), V(0.14, -0.22, 0.28)];
  if (out.melee && def.id !== 'fists') {
    out.right = [V(0, -0.02, 0), null]; // elbows are computed by the viewmodel after the hold pose
    // hold pose: blade up, tip leaning a little forward and in toward the screen center
    out.pose = { x: -0.28, y: 0.1, z: def.id === 'hammer' ? 0.25 : 0.38 };
    // scythe: held low across the body, the shaft running forward-left into the screen and the blade lying flat,
    // pointing right toward the crosshair
    if (def.id === 'scythe') out.pose = { x: 0.088, y: -0.744, z: 1.584 }; // fitted to the user's reference clip
    if (def.id === 'katana') out.pose = { x: -0.3, y: 0.3, z: -0.16 }; // Rivals: held upright in both hands, leaning a little right
  }
  if (skin && out.melee && def.id === 'knife') out.pose = { x: -0.28, y: 0.9, z: 0.3, ...(skin.pose || {}) }; // knife skins: turned so you see the flat of the blade, not its spine
  else if (skin && skin.pose) out.pose = { ...out.pose, ...skin.pose };
  if (def.pose) out.pose = def.pose; // a fixed hold angle for the item (the Gunblade's sword form: the rifle held up to the right)
  if (def.leftHand && out.left) out.left = [V(...def.leftHand), out.left[1]]; // e.g. the Gunblade's sword form: both hands on the receiver
  if (def.id === 'fists') out.right = [V(0.17, 0.0, -0.05), V(0.46, -0.66, 0.5)];
  out.thickArms = !!(out.melee || out.util); // one-handed items and fists: Rivals-style thick, long sleeves
  if (cos && (!skin || skin.wrapable)) applyCosmetics(out, cos);
  return out;
}

// Wraps paint gun bodies/handguards/accents and melee blades.
export function applyCosmetics(out, cos) {
  const gunParts = new Set([P.body, P.wrap, P.accent, P.purple]);
  const bladeParts = new Set([P.steel, P.purple]);
  const wm = !out.melee && !out.util ? wrapMaterial(cos.wrap) : null;
  const sm = out.melee ? wrapMaterial(cos.wrap) : null;
  const hit = [];
  out.group.traverse((o) => {
    if (!o.isMesh || o.userData.hex === undefined) return;
    if (wm && gunParts.has(o.userData.hex)) { o.material = wm; hit.push(o); }
    if (sm && bladeParts.has(o.userData.hex)) { o.material = sm; hit.push(o); }
  });
  // procedural wraps read the gun's shape (gun-space position, distance to edges) from vertex attributes
  const m = wm || sm;
  if (m && m.userData.wrap && m.userData.wrap.proc && hit.length) prepareWrapped(out.group, hit);
}

// First-person arm, blocky (Roblox / Rivals style): a long box sleeve with two cream stripes, an avatar-colour band at
// the wrist and a square skin-tone hand block at `hand`, reaching toward `elbow` (parent-local coordinates).
// thick = one-handed items and fists: a much wider sleeve and a bigger hand block.
const ARM = {
  sleeve: new THREE.MeshStandardMaterial({ color: 0x24262d, roughness: 0.62, metalness: 0.05 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xeee3cf, roughness: 0.7, metalness: 0 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xe2ae7e, roughness: 0.75, metalness: 0 }),
};
const ARM_GEO = {};
const boxGeo = (w, h, d) => { const k = [w, h, d].join(); return ARM_GEO[k] || (ARM_GEO[k] = new THREE.BoxGeometry(w, h, d)); };
export function buildArm(hand, elbow, cuff = P.cuff, thick = false) {
  const arm = new THREE.Group();
  const w = thick ? 0.15 : 0.092;
  const dir = new THREE.Vector3().subVectors(elbow, hand);
  const len = dir.length() + 0.14;
  dir.normalize();
  const fore = new THREE.Group(); // +z runs up the forearm toward the elbow
  fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  arm.add(fore);
  const add = (gw, gh, gd, m, z) => { const o = new THREE.Mesh(boxGeo(gw, gh, gd), m); o.position.z = z; o.castShadow = true; fore.add(o); return o; };
  // hand: a square block, the same width as the sleeve (thick arms: a short block lined up with the arm)
  const hl = thick ? 0.11 : 0.1, hw = w * 0.92;
  const h = add(hw, hw, hl, ARM.skin, -hl / 2 + 0.02);
  const s0 = 0.03; // sleeve starts just behind the wrist
  add(w, w, len, ARM.sleeve, s0 + len / 2);
  add(w + 0.008, w + 0.008, thick ? 0.05 : 0.022, mat(cuff), s0 + (thick ? 0.03 : 0.014)); // avatar-colour band at the wrist
  add(w + 0.006, w + 0.006, thick ? 0.075 : 0.05, ARM.stripe, s0 + len * 0.3);      // two cream stripes up the sleeve
  add(w + 0.006, w + 0.006, thick ? 0.04 : 0.026, ARM.stripe, s0 + len * 0.3 + (thick ? 0.12 : 0.08));
  arm.position.copy(hand);
  arm.userData.hand = h;
  return arm;
}

// Small world-space models for projectiles / thrown utilities.
export function buildProjectile(kind, color) {
  const g = new THREE.Group();
  if (kind === 'bolt') { part(g, 0.02, 0.02, 0.5, P.steel, 0, 0, 0); part(g, 0.05, 0.05, 0.06, P.pink, 0, 0, 0.22, 0, { outline: false }); }
  else if (kind === 'ball') part(g, 0.14, 0.14, 0.14, P.accent, 0, 0, 0);
  else if (kind === 'rocket') {
    part(g, 0.1, 0.1, 0.34, 0x5c6b3a, 0, 0, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.18, 4), mat(0xd9482b)); tip.rotation.x = -Math.PI / 2; tip.rotation.y = Math.PI / 4; tip.position.z = -0.26; g.add(tip);
    for (const [x, y] of [[0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]]) part(g, x ? 0.08 : 0.02, y ? 0.08 : 0.02, 0.1, 0x2a2d33, x, y, 0.18, 0, { outline: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 6), new THREE.MeshBasicMaterial({ color: 0xffa23a })); flame.rotation.x = Math.PI / 2; flame.position.z = 0.46; g.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.25, 6), new THREE.MeshBasicMaterial({ color: 0xfff1c4 })); core.rotation.x = Math.PI / 2; core.position.z = 0.4; g.add(core);
  }
  else if (kind === 'frost') { part(g, 0.16, 0.16, 0.16, 0xbff0ff, 0, 0, 0, 0, { mat: { emissive: 0x5ec8ff, emissiveIntensity: 2.2 } }); part(g, 0.1, 0.1, 0.24, 0x9fe0ff, 0, 0, 0.14, 0, { outline: false, mat: { emissive: 0x5ec8ff, emissiveIntensity: 1.5 } }); }
  else if (kind === 'dagger') { buildDagger(g).rotation.y = Math.PI; g.scale.setScalar(1.6); } // flies tip first (+z faces the way it moves)
  else if (kind === 'flash') { // a thrown dagger: a white streak trailing behind its point (+z is the way it flies)
    const len = 2.2;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.004, len, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.008, len, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    for (const m of [core, halo]) { m.rotation.x = Math.PI / 2; m.position.z = -len / 2; m.castShadow = false; g.add(m); } // wide end at the point, thin tail behind
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); g.add(tip);
  }
  else if (kind === 'orb') { // Pulsar shot: a white-hot core in a coloured halo, with a fading tail
    const c = new THREE.Color(color ?? 0x3dffd0);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.65), toneMapped: false }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.5, 12, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    tail.rotation.x = -Math.PI / 2; tail.position.z = -0.27; // (lookAt turns +z along the flight, so the tail trails at -z)
    for (const m of [core, halo, tail]) { m.castShadow = false; g.add(m); }
    g.userData.halo = halo;
  }
  else if (kind === 'plasma') { // Xenogun blast: a hot white core in a lime glow, with a short fading tail (+z is the way it flies)
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: 0xc8ff4a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.01, 0.9, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xb8ff3a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    tail.rotation.x = Math.PI / 2; tail.position.z = -0.45;
    for (const m of [core, glow, tail]) { m.castShadow = false; g.add(m); }
  }
  else if (kind === 'flare') { part(g, 0.08, 0.08, 0.08, 0xffe066, 0, 0, 0, 0, { mat: { emissive: 0xff7a1a, emissiveIntensity: 3 } }); }
  else { const glb = cloneModel(kind); if (glb) g.add(glb.group); else { const b = BUILDERS[kind]; if (b) b(g, { muzzle: new THREE.Vector3() }); } g.scale.setScalar(1.6); } // thrown utilities use their Blender model when it's loaded
  return g;
}
