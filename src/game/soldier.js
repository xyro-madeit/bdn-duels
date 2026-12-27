import * as THREE from 'three';
import { buildGun } from '../weapons/models.js';
import { buildHat } from '../progression/cosmetics.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { enhance } from '../fx/surface.js';

// Third-person characters: soft-edged blocky avatars with elbows and knees. The arms reach for the weapon's own grip
// points (two-bone IK) and the knees bend with the stride; hit detection uses its own boxes and never looks at this.
// Bots wear a team-colored armband so sides
// read at a glance; the player outfits (cyan = you, red = the online opponent) are team colored.
export const TEAM_COLORS = [0x36d6b0, 0xd8433a, 0xe0a33a, 0x5a8fe0, 0xb15ad8, 0x6fcf4a, 0xe06aa0, 0x9aa3ad];
// the other team's colour (Settings), for players who can't easily tell red from teal. Applies to soldiers built from now on.
export const ENEMY_COLORS = { red: ['Red', 0xd8433a], yellow: ['Yellow', 0xffd21f], magenta: ['Magenta', 0xe83fd0], blue: ['Blue', 0x2f6bff] };
export function setEnemyColor(id) { TEAM_COLORS[1] = (ENEMY_COLORS[id] || ENEMY_COLORS.red)[1]; }
const M = {};
// Plain-coloured parts share two materials (cloth, and skin that light sinks into) and carry their colour per vertex, so a
// whole limb is one draw call however many colours it has.
const CLOTH = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 }), { macro: 0, floor: false, rim: 0.22 });
const FLESH = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0 }), { macro: 0, floor: false, rim: 0.22, sss: { color: '#ff8a62', wrap: 0.45, through: 0.35 } });
const FLESHY = new Set([0xf2c9a0, 0xf5cd30, 0xf4f4f4]);
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return M[k] || (M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0.05, ...o })); };

// Rounded box part (Roblox parts have soft edges). r = corner radius.
const GEO = {};
function rgeo(w, h, d, r) {
  const k = [w, h, d, r].map((v) => v.toFixed(3)).join();
  return GEO[k] || (GEO[k] = r > 0 ? new RoundedBoxGeometry(w, h, d, r > 0.045 ? 3 : 1, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d));
}
function box(parent, w, h, d, color, x, y, z, o = {}) {
  const { ry = 0, rz = 0, rx = 0, r = 0.03, ...mo } = o;
  const plain = typeof color === 'number' && !Object.keys(mo).length;
  const m = new THREE.Mesh(rgeo(w, h, d, r), plain ? (FLESHY.has(color) ? FLESH : CLOTH) : typeof color === 'object' ? color : mat(color, mo));
  if (plain) m.userData.tint = color;
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
// a flat printed decal (face, shirt print) just in front of a surface, facing -z
function decal(parent, tex, w, h, x, y, z, glow = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: true })
    : new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, metalness: 0 }));
  m.position.set(x, y, z); m.rotation.y = Math.PI; m.renderOrder = 1;
  parent.add(m);
  return m;
}

function mergeChildren(grp) {
  const byMat = new Map();
  for (const o of grp.children) if (o.isMesh) { if (!byMat.has(o.material)) byMat.set(o.material, []); byMat.get(o.material).push(o); }
  for (const [mat, list] of byMat) {
    const tinted = mat === CLOTH || mat === FLESH;
    if (list.length < 2 && !tinted) continue;
    const geos = list.map((o) => {
      o.updateMatrix(); let g2 = o.geometry.clone(); if (g2.index) g2 = g2.toNonIndexed();
      g2.applyMatrix4(o.matrix); for (const n of Object.keys(g2.attributes)) if (n !== 'position' && n !== 'normal') g2.deleteAttribute(n);
      if (tinted) { const c = new THREE.Color(o.userData.tint), a = new Float32Array(g2.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g2.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      return g2;
    });
    const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.castShadow = true; m.receiveShadow = true;
    for (const o of list) grp.remove(o);
    grp.add(m);
  }
}

// ---- printed textures (drawn once, shared) ----
const TEX = {};
function canvasTex(key, size, draw) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (TEX[key] = t);
}
function star(g, cx, cy, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  g.closePath();
}
// Faces, after the cover art: brows and eyes (or squints, a wink) over an open grin or clenched teeth.
const FACES = { // eyes: 'open' | 'happy' | 'laugh' | 'wink'; brow: how angry; mouth: 'grin' | 'teeth'
  you: ['open', 1, 'grin'], enemy: ['wink', 1, 'teeth'], bot1: ['open', 1.2, 'teeth'], bot2: ['happy', 0, 'grin'], bot3: ['open', 1, 'grin'],
  bot4: ['open', 1.2, 'teeth'], bot5: ['tv', 0, 'tv'], bot6: ['none', 0, 'teeth'], bot7: ['laugh', 0.7, 'grin'],
};
const faceTex = (kind) => canvasTex('face_' + kind, 256, (g) => {
  const [eyes, brow, mouth] = FACES[kind] || FACES.you, tv = eyes === 'tv', ink = tv ? '#5dff7a' : '#17151a';
  g.fillStyle = g.strokeStyle = ink; g.lineCap = g.lineJoin = 'round';
  const line = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const arc = (x, y, r, a, b, w) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
  for (const s of [-1, 1]) {
    const x = 128 + s * 44, shut = eyes === 'wink' && s > 0;
    if (eyes === 'happy' || tv) { if (tv) line(12, x - 20, 100, x, 78, x + 20, 100); else arc(x, 104, 22, Math.PI * 1.12, Math.PI * 1.88, 11); }
    else if (eyes === 'laugh' || shut) line(11, x + s * 18, 82, x - s * 16, 96, x + s * 18, 110);
    else if (eyes === 'open') { g.beginPath(); g.ellipse(x, 98, 12, 20, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 3, 90, 4.5, 0, Math.PI * 2); g.fill(); g.fillStyle = ink; }
    if (brow && !shut) line(13, x + s * 24, 62 - brow * 6, x - s * 20, 62 + brow * 12);
  }
  const M = new Path2D(); // a lopsided open smile
  M.moveTo(74, 152); M.quadraticCurveTo(128, 166, 188, 142); M.quadraticCurveTo(184, 212, 132, 214); M.quadraticCurveTo(86, 212, 74, 152); M.closePath();
  if (mouth === 'tv') { g.lineWidth = 11; const T = new Path2D(); T.moveTo(96, 138); T.lineTo(160, 138); T.quadraticCurveTo(158, 186, 128, 186); T.quadraticCurveTo(98, 186, 96, 138); T.closePath(); g.stroke(T); return; }
  g.save(); g.clip(M);
  if (mouth === 'grin') {
    g.fillStyle = '#5c1420'; g.fillRect(60, 130, 140, 100);
    g.fillStyle = '#f0626a'; g.beginPath(); g.ellipse(136, 214, 36, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(60, 130); g.lineTo(200, 130); g.lineTo(200, 158); g.quadraticCurveTo(128, 184, 60, 166); g.fill();
  } else {
    g.fillStyle = '#fff'; g.fillRect(60, 130, 140, 100); g.strokeStyle = '#8f8c98';
    line(5, 70, 184, 128, 190, 194, 178); for (const x of [102, 130, 158]) line(5, x, 146, x + 2, 214);
  }
  g.restore(); g.strokeStyle = ink; g.lineWidth = 9; g.stroke(M);
});
const printTex = (kind) => canvasTex('print_' + kind, 256, (g, S) => {
  if (kind === 'star') { g.fillStyle = '#26324f'; star(g, 128, 120, 78, 32); g.fill(); g.strokeStyle = '#d8332b'; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke(); }
  if (kind === 'pad') {
    g.fillStyle = '#c9ced8'; g.beginPath(); g.roundRect(36, 86, 184, 92, 40); g.fill();
    g.fillStyle = '#2a2e38'; g.fillRect(70, 118, 44, 14); g.fillRect(85, 103, 14, 44);
    for (const [x, y, c] of [[166, 110, '#e04848'], [186, 130, '#3d8bff'], [146, 130, '#f2c230'], [166, 150, '#3fc96a']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); }
  }
  if (kind === 'flames') {
    g.fillStyle = '#9b4dff';
    g.beginPath(); g.moveTo(0, S);
    for (let i = 0; i <= 8; i++) { const x = i * S / 8; g.quadraticCurveTo(x - 10, S - 150 - (i % 2) * 40, x + 8, S - 70 - (i % 3) * 20); }
    g.lineTo(S, S); g.closePath(); g.fill();
    star(g, 128, 70, 40, 17); g.fill();
  }
  if (kind === 'scarf') { // a dark neckerchief
    g.fillStyle = '#34363e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(S, 0); g.lineTo(S * 0.6, S * 0.6); g.quadraticCurveTo(S * 0.5, S * 0.7, S * 0.4, S * 0.58); g.closePath(); g.fill();
    g.strokeStyle = '#4a4d58'; g.lineWidth = 6; g.beginPath(); g.moveTo(20, 20); g.lineTo(S * 0.44, S * 0.5); g.moveTo(S - 24, 26); g.lineTo(S * 0.58, S * 0.46); g.stroke();
  }
  if (kind === 'R') {
    g.fillStyle = '#f1e6cc'; g.font = 'bold 150px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = '#1b3f27'; g.lineWidth = 10; g.strokeText('R', 70, 92); g.fillText('R', 70, 92);
  }
});

// Blocky Roblox-style (R6) avatars. `you` and `enemy` are the player outfits (the sleeve stripes take
// your avatar color); bot1..bot7 are the bot outfits. Front of the body is -z.
const SKIN = 0xf2c9a0, BLACK = 0x1d1e22;
export const OUTFITS = {
  you:   { head: SKIN, shirt: 0x3fd2e6, sleeves: 0x3fd2e6, arms: SKIN, pants: BLACK, stripes: true },
  enemy: { head: SKIN, shirt: 0xf0706a, sleeves: 0xf0706a, arms: SKIN, pants: BLACK, stripes: true },
  bot1:  { head: 0xf4f4f4, shirt: 0xf4f4f4, sleeves: 0xf4f4f4, arms: 0xf4f4f4, pants: BLACK, print: 'scarf' },
  bot2:  { head: 0xf5cd30, shirt: 0x0d69ac, sleeves: 0xf5cd30, arms: 0xf5cd30, pants: 0xa4bd47 },                 // classic noob
  bot3:  { head: SKIN, shirt: 0xf1e6cc, sleeves: 0xf1e6cc, arms: SKIN, pants: 0x3f5f8f, cap: 0xd8332b, print: 'star' },
  bot4:  { head: SKIN, shirt: 0x26272c, sleeves: 0x26272c, arms: 0x26272c, pants: 0x2a2c31, beanie: 0x18191c, hood: true, track: true },
  bot5:  { head: 0x8d939c, shirt: 0x1f2a4d, sleeves: 0x1f2a4d, arms: SKIN, pants: 0x8b8f97, tv: true, print: 'pad' },
  bot6:  { head: SKIN, shirt: 0x17171b, sleeves: 0x17171b, arms: 0x17171b, pants: 0x17171b, hair: 0x101012, shades: 0x9b4dff, hood: true, print: 'flames', purpleLeg: true },
  bot7:  { head: SKIN, shirt: 0x2f8f4e, sleeves: 0xf1e6cc, arms: SKIN, pants: 0xf1e6cc, hair: 0x6b4325, print: 'R', varsity: true },
};
export const BOT_OUTFITS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7'];
let botOutfitI = 0;
export const nextBotOutfit = () => BOT_OUTFITS[botOutfitI++ % BOT_OUTFITS.length];

// body measurements (metres): R6 ratios, head center ~1.65 m to match head hits
const U = 0.32;                    // limb width; torso = 2U wide
const LEG = 0.78, HALF = LEG / 2, TORSO = 0.68, HEAD = 0.42, HIP_Y = LEG;

export function buildSoldier(teamColor, outfit = 'enemy') {
  const O = OUTFITS[outfit] || OUTFITS.enemy;
  // `team` is recolored by setSoldierLook: the sleeve stripes on player outfits, team armbands on bots
  const team = O.stripes
    ? new THREE.MeshStandardMaterial({ color: 0x2b2e33, emissive: 0x2b2e33, emissiveIntensity: 0.15, roughness: 0.7 })
    : new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.35, roughness: 0.5 });
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = HIP_Y; g.add(hips);
  box(hips, 2 * U - 0.06, 0.16, U - 0.06, O.pants, 0, 0.03, 0, { r: 0.05 }); // (so a bent waist shows no gap)
  const legs = [], knees = [];
  for (const sx of [-U / 2, U / 2]) {
    const leg = new THREE.Group(); leg.position.set(sx, 0, 0); hips.add(leg);
    const knee = new THREE.Group(); knee.position.y = -HALF; leg.add(knee);
    const W = U - 0.012, out = sx > 0 ? U / 2 - 0.012 : -U / 2 + 0.012;
    box(leg, W, HALF + 0.12, W, O.pants, 0, -HALF / 2 + 0.005, 0, { r: 0.07 });
    box(knee, W - 0.022, HALF + 0.03, W - 0.022, O.pants, 0, -HALF / 2 + 0.035, 0.002, { r: 0.06 });
    if (O.track) { box(leg, 0.02, HALF - 0.02, 0.05, 0xe8e8ea, out, -HALF / 2, 0, { r: 0.008 }); box(knee, 0.02, HALF - 0.1, 0.05, 0xe8e8ea, out * 0.94, -HALF / 2 + 0.04, 0, { r: 0.008 }); }
    if (O.purpleLeg) box(knee, W + 0.004, 0.2, W + 0.004, 0x7b3fe4, 0, -HALF + 0.2, 0, { r: 0.05 });
    box(knee, U + 0.012, 0.14, U + 0.07, 0x2a2b30, 0, -HALF + 0.07, -0.03, { r: 0.05 });       // shoe
    box(knee, U + 0.02, 0.035, U + 0.08, 0x43454d, 0, -HALF + 0.018, -0.03, { r: 0.015 });     // its sole
    legs.push(leg); knees.push(knee);
  }
  const torso = new THREE.Group(); torso.position.y = HIP_Y; g.add(torso);
  box(torso, 2 * U, TORSO, U, O.shirt, 0, TORSO / 2, 0, { r: 0.065 });
  const F = -U / 2 - 0.003; // chest front
  if (O.hood) box(torso, 0.42, 0.12, 0.14, O.shirt, 0, TORSO - 0.02, U / 2 - 0.02, { r: 0.05 });
  if (O.varsity) box(torso, 2 * U + 0.006, 0.06, U + 0.006, 0xf1e6cc, 0, 0.04, 0, { r: 0.02 });   // waistband
  if (O.print === 'R') decal(torso, printTex('R'), 0.6, 0.6, 0.02, TORSO / 2 + 0.02, F);
  else if (O.print) decal(torso, printTex(O.print), 0.58, 0.58, 0, O.print === 'scarf' ? TORSO - 0.31 : TORSO / 2 + 0.03, F);
  // head: a rounded block with a printed face
  const head = new THREE.Group(); head.position.y = TORSO; torso.add(head);
  const HY = HEAD / 2 + 0.03;
  box(head, 0.14, 0.06, 0.14, O.head, 0, 0.02, 0, { r: 0.02 });                                     // neck
  if (O.tv) {
    box(head, HEAD * 1.18, HEAD * 0.92, HEAD * 0.95, O.head, 0, HY, 0, { r: 0.07 });
    box(head, HEAD * 0.98, HEAD * 0.72, 0.02, 0x0d1114, 0, HY, -HEAD * 0.475, { r: 0.01, roughness: 0.25 });
    decal(head, faceTex('bot5'), 0.36, 0.36, 0, HY + 0.01, -HEAD * 0.475 - 0.012, true);
    for (const sx of [-1, 1]) box(head, 0.018, 0.14, 0.018, 0x2a2c31, sx * 0.07, HY + HEAD * 0.46 + 0.05, 0, { rz: -sx * 0.45, r: 0 });
  } else {
    box(head, HEAD * 1.05, HEAD, HEAD, O.head, 0, HY, 0, { r: 0.1 });
    decal(head, faceTex(outfit), 0.39, 0.39, 0, HY + (O.shades ? -0.03 : 0), -HEAD / 2 - 0.003);
    if (O.shades) box(head, HEAD * 0.9, 0.07, 0.03, O.shades, 0, HY + 0.04, -HEAD / 2 - 0.01, { r: 0.015, metalness: 0.5, roughness: 0.25 });
  }
  // headwear: hidden when the player wears a hat
  const wear = new THREE.Group(); head.add(wear);
  const top = HY + HEAD / 2;
  if (O.cap) { box(wear, HEAD * 1.1, 0.13, HEAD * 1.06, O.cap, 0, top, 0, { r: 0.06 }); box(wear, HEAD * 0.8, 0.03, 0.17, O.cap, 0, top - 0.05, HEAD / 2 + 0.06, { r: 0.012 }); } // backwards cap
  if (O.beanie) { box(wear, HEAD * 1.1, 0.17, HEAD * 1.07, O.beanie, 0, top - 0.01, 0, { r: 0.07 }); box(wear, HEAD * 1.12, 0.06, HEAD * 1.09, 0x2b2d33, 0, top - 0.09, 0, { r: 0.02 }); }
  if (O.hair) {
    box(wear, HEAD * 1.1, 0.1, HEAD * 1.07, O.hair, 0, top, 0.005, { r: 0.04 });
    box(wear, HEAD * 1.1, HEAD * 0.6, 0.1, O.hair, 0, top - HEAD * 0.3, HEAD / 2 - 0.03, { r: 0.03 });    // back
    box(wear, HEAD * 1.1, 0.07, 0.08, O.hair, 0, top - 0.05, -HEAD / 2 + 0.01, { r: 0.03 });              // fringe
  }
  // arms: `arms` is the aim pivot at the shoulders (it pitches with the look) and carries the weapon. Each arm is an upper
  // and a lower block hung from the torso, bent to reach its hand's spot on that weapon (see reach / armTo).
  const arms = new THREE.Group(); arms.position.y = SHOULDER; torso.add(arms);
  const gunMount = new THREE.Group(); arms.add(gunMount);
  const limbs = [1, -1].map((sx) => {
    const upper = new THREE.Group(), fore = new THREE.Group(); torso.add(upper, fore);
    const W = U - 0.045;
    box(upper, W, ARM_A + 0.17, W, O.sleeves, 0, -ARM_A / 2 + 0.03, 0, { r: 0.075 });
    box(fore, W - 0.02, ARM_B + 0.15, W - 0.02, O.arms, 0, -ARM_B / 2 - 0.005, 0, { r: 0.065 });
    if (O.sleeves !== O.arms) box(fore, W + 0.004, 0.13, W + 0.004, O.sleeves, 0, 0.012, 0, { r: 0.05 });
    if (O.stripes) box(fore, W + 0.014, 0.045, W + 0.014, team, 0, -0.03, 0, { r: 0.015 });
    else box(upper, W + 0.014, 0.075, W + 0.014, team, 0, -0.03, 0, { r: 0.02 });                 // team armband
    if (O.varsity) box(fore, W - 0.008, 0.045, W - 0.008, 0x2f8f4e, 0, -ARM_B + 0.08, 0, { r: 0.015 });
    return { sx, upper, fore, hand: new THREE.Vector3() };
  });
  // merge each animated group's parts by material (one draw call per material and part)
  for (const grp of [hips, ...legs, ...knees, torso, head, wear, ...limbs.flatMap((l) => [l.upper, l.fore])]) mergeChildren(grp);
  const s = { group: g, hips, legs, knees, torso, arms, limbs, head, gunMount, gun: null, team, helmet: wear, outfit, hipY: HIP_Y };
  holdPose(s, null); armsTo(s, 0, 0);
  return s;
}

// ---- hands. Points are in the aim pivot's space: right hand, left hand (null = free, it swings), metres from the shoulders.
const SHOULDER = TORSO - 0.13, SHX = U * 1.5 - 0.03, ARM_A = 0.3, ARM_B = 0.33;
const RELAX = [new THREE.Vector3(0.52, -0.52, -0.1), new THREE.Vector3(-0.52, -0.52, -0.1)];
function holdPose(s, gun, def) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  if (!gun) { s.hold = { r: RELAX[0].clone(), l: null, twist: 0 }; return; }
  if (def.id === 'fists') { s.hold = { r: V(0.2, -0.02, -0.4), l: V(-0.2, 0.02, -0.46), twist: -0.1 }; return; }
  const g = gun.group, k = g.scale.x, grip = gun.right[0].clone().multiplyScalar(k).applyQuaternion(g.quaternion);
  const long = !gun.melee && gun.left && gun.left[0].z < -0.1; // two hands on a long gun: turn side-on and tuck it into the shoulder
  const r = gun.melee ? V(gun.left ? 0.16 : 0.32, -0.16, -0.38) : long ? V(0.17, -0.17, -0.24) : gun.left ? V(0.13, -0.08, -0.46) : V(0.24, -0.06, -0.5);
  g.position.copy(r).sub(grip); // the weapon goes where the hand is, by its own grip point
  const l = gun.left ? gun.left[0].clone().multiplyScalar(k).applyQuaternion(g.quaternion).add(g.position) : null;
  s.hold = { r, l, twist: long ? -0.5 : gun.left ? -0.22 : gun.melee ? 0.12 : 0.2 };
}
const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _j = new THREE.Vector3(), _sh = new THREE.Vector3(), _mx = new THREE.Matrix4(), _swing = new THREE.Vector3();
// bend one arm so its hand lands on `t` (torso space), the elbow falling toward `pole`
function reach(L, t, px, py, pz) {
  _sh.set(L.sx * SHX, SHOULDER, 0); _d.subVectors(t, _sh);
  const len = Math.min(Math.max(_d.length(), 0.12), ARM_A + ARM_B - 0.004); _d.normalize();
  const c = (ARM_A * ARM_A + len * len - ARM_B * ARM_B) / (2 * ARM_A * len), q = Math.sqrt(Math.max(0, 1 - c * c));
  _p.set(px, py, pz).addScaledVector(_d, -_p.dot(_d)).normalize();
  _j.copy(_sh).addScaledVector(_d, ARM_A * c).addScaledVector(_p, ARM_A * q); L.hand.copy(_sh).addScaledVector(_d, len);
  const seg = (o, a, b) => { const y = _t.subVectors(a, b).normalize(); _x.crossVectors(_p, _d).normalize(); _x.addScaledVector(y, -_x.dot(y)).normalize(); _z.crossVectors(_x, y); o.position.copy(a); o.quaternion.setFromRotationMatrix(_mx.makeBasis(_x, y, _z)); };
  seg(L.upper, _sh, _j); seg(L.fore, _j, L.hand);
}
const _h = new THREE.Vector3();
function armsTo(s, swingL, run) {
  const A = s.arms, H = s.hold; A.updateMatrix();
  reach(s.limbs[0], _h.copy(H.r).add(_swing).applyMatrix4(A.matrix), 0.75, -1, 0.25);
  if (H.l) reach(s.limbs[1], _h.copy(H.l).add(_swing).applyMatrix4(A.matrix), -0.75, -1, 0.1);
  else reach(s.limbs[1], _h.set(-0.5 + 0.06 * run, SHOULDER - 0.5 + 0.16 * run + Math.max(0, swingL) * 0.12, -0.1 - 0.12 * run - swingL * 0.3), -0.5, -0.3, 1);
}

// avatar color (sleeve stripes or armbands) and hat
export function setSoldierLook(s, { color, hat }) {
  if (color !== undefined) { s.team.color.setHex(color); s.team.emissive.setHex(color); }
  if (s.hat) { s.head.remove(s.hat); s.hat = null; }
  s.helmet.visible = !hat || hat === 'none';
  if (hat && hat !== 'none') { s.hat = buildHat(hat, color); s.hat.scale.setScalar(1.3); s.hat.position.y = 0.065; s.head.add(s.hat); }
}

export function setSoldierGun(s, def) {
  if (s.gunId === def.id) return;
  s.gunId = def.id;
  if (s.gun) s.gunMount.remove(s.gun);
  const gun = buildGun(def);
  gun.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  if (gun.melee) gun.group.rotation.x = -0.55; // blade up and a little forward
  if (gun.previewOnly || def.id === 'fists') gun.group.visible = false; // (the arms are the fists)
  gun.group.scale.setScalar(gun.melee ? 1.5 : 1.7); // viewmodel-sized models read as toys in a blocky hand
  s.melee = !!gun.melee; holdPose(s, gun, def);
  s.gun = gun.group;
  s.gunMuzzle = gun.muzzle;
  s.gunMount.add(gun.group);
}

// a shot was fired: the arms kick back and the chest jolts (decays in poseSoldier)
export function soldierShot(s) { if (s.melee) s.swingT = 1; else s.shotK = 1; }

const damp = (cur, want, rate, dt) => cur + (want - cur) * (1 - Math.exp(-rate * dt));

// pose the model from simulation state. Velocity is read from how the model moved since the last pose, so bots,
// the online opponent and the kill-cam replay all animate the same way without extra state.
//   run: stride-locked leg swing that follows the direction you move (forward, backpedal, strafe), chest lean and bob
//   jump: front knee tucked going up, legs open and reaching for the floor coming down; a dip when you land
//   slide: hips low, the lead leg out in front, the back leg folded under, the body leaning back (gun stays on aim)
//   shot: the arms kick back and up, the chest jolts
export function poseSoldier(s, { pos, yaw, pitch, speed, crouched, t, onGround, recoil = 0, sliding }) {
  const now = performance.now() / 1000;
  const dt = s.lastNow == null ? 1 / 60 : Math.min(0.1, Math.max(0, now - s.lastNow));
  s.lastNow = now;
  // velocity from how far it moved over the last 10+ ms of real time (bots are posed every 120 Hz physics step, often
  // twice per drawn frame); a teleport or respawn resets it
  if (!s.prev) { s.prev = pos.clone(); s.vT = now; }
  const span = now - s.vT;
  if (span >= 0.01) {
    let vx = (pos.x - s.prev.x) / span, vy = (pos.y - s.prev.y) / span, vz = (pos.z - s.prev.z) / span;
    if (span > 0.25 || Math.hypot(pos.x - s.prev.x, pos.z - s.prev.z) > 3 || Math.abs(pos.y - s.prev.y) > 3) vx = vy = vz = 0;
    s.vx = damp(s.vx || 0, vx, 18, span); s.vz = damp(s.vz || 0, vz, 18, span); s.vy = damp(s.vy || 0, vy, 14, span);
    s.prev.copy(pos); s.vT = now;
  }
  const hsp = speed ?? Math.hypot(s.vx, s.vz);
  // movement direction in the body's frame (front is -z)
  const hv = Math.hypot(s.vx, s.vz) || 1;
  const fwd = -(s.vx * Math.sin(yaw) + s.vz * Math.cos(yaw)) / hv, side = (s.vx * Math.cos(yaw) - s.vz * Math.sin(yaw)) / hv;

  s.group.position.copy(pos);
  s.group.rotation.y = yaw;
  const slide = sliding ?? (crouched && hsp > 5.5);
  const air = !onGround && !slide;
  // blends (0..1), eased so poses flow into each other
  s.kRun = damp(s.kRun || 0, onGround && !slide ? Math.min(1, hsp / 7) : 0, 10, dt);
  s.kAir = damp(s.kAir || 0, air ? 1 : 0, 12, dt);
  s.kSlide = damp(s.kSlide || 0, slide ? 1 : 0, 14, dt);
  s.kCrouch = damp(s.kCrouch || 0, crouched && !slide ? 1 : 0, 14, dt);
  s.kUp = damp(s.kUp || 0, Math.max(-1, Math.min(1, s.vy / 6)), 10, dt); // +1 rising fast, -1 falling fast
  if (s.wasAir && onGround && (s.fallV || 0) < -5) s.land = Math.min(1, -(s.fallV) / 14);
  s.wasAir = !onGround; if (!onGround) s.fallV = s.vy;
  s.land = Math.max(0, (s.land || 0) - dt * 5);
  s.shotK = Math.max(recoil, Math.max(0, (s.shotK || 0) - dt * 9));
  // stride: one full cycle per ~1.7 m of ground covered
  s.ph = ((s.ph || 0) + (onGround && !slide ? Math.max(hsp, 0.6 * s.kRun) * dt * (Math.PI * 2 / 1.7) : 0)) % (Math.PI * 200);
  const run = s.kRun, A = s.kAir, S = s.kSlide, C = s.kCrouch;
  const sw = Math.sin(s.ph) * (0.35 + 0.5 * run) * run;      // leg swing angle
  const fx = Math.abs(fwd) > 0.3 ? Math.sign(fwd) * Math.max(Math.abs(fwd), 0.6) : fwd; // forward/back part of the stride
  // legs. A thigh swings forward (+) and back; its knee folds (-) while that foot is off the ground, coming through.
  const up = Math.max(0, s.kUp), down = Math.max(0, -s.kUp), mix = (a, b, k) => a + (b - a) * k;
  const lift = [Math.max(0, Math.cos(s.ph)), Math.max(0, -Math.cos(s.ph))], still = 1 - run;
  const thigh = [sw * fx + 0.14 * run * Math.abs(fx) + 0.16 * still, -sw * fx + 0.14 * run * Math.abs(fx) - 0.1 * still];
  const knee = [-(lift[0] * 1.25 + 0.12) * run - 0.2 * still, -(lift[1] * 1.25 + 0.12) * run - 0.12 * still];
  // crouching: kneel on the back leg when still, a low walk when moving
  const K = [[1.36, -1.36], [-0.12, -1.42]];
  for (let i = 0; i < 2; i++) {
    thigh[i] = mix(thigh[i], mix(K[i][0], 0.85 + thigh[i] * 0.55, run), C); knee[i] = mix(knee[i], mix(K[i][1], -1.55 + knee[i] * 0.15, run), C);
    thigh[i] = mix(thigh[i], i ? -0.35 * up + 0.12 * down : 1.15 * up + 0.5 * down + 0.15, A); knee[i] = mix(knee[i], i ? -1.0 * up - 0.3 * down - 0.2 : -1.5 * up - 0.45 * down - 0.1, A);
    thigh[i] = mix(thigh[i], i ? 1.02 : 1.5, S); knee[i] = mix(knee[i], i ? -1.9 : -0.12, S); // slide: lead leg out straight, the other folded under
    s.legs[i].rotation.x = thigh[i]; s.knees[i].rotation.x = knee[i];
  }
  const strafe = sw * side * 0.55 * (1 - A) * (1 - S), stance = 0.05 * still * (1 - C);
  s.legs[0].rotation.z = strafe - 0.08 * A - stance; s.legs[1].rotation.z = -strafe + 0.08 * A + stance + 0.55 * S;

  // hips: as high as the longer of the two bent legs, so the standing foot stays on the floor in every pose
  const tall = (i) => (HALF * Math.cos(thigh[i]) + HALF * Math.cos(thigh[i] + knee[i])) * Math.cos(s.legs[i].rotation.z);
  let hipY = mix(Math.max(tall(0), tall(1)), HIP_Y, A);
  hipY = mix(hipY, 0.3, S) - 0.13 * s.land * (1 - S) + Math.sin(now * 2) * 0.006 * still;
  s.hips.position.y = hipY; s.torso.position.y = hipY;

  // chest: lean into the run (forward, or back when backpedalling), into strafes, back in a slide; a twist against the stride
  const H = s.hold, lean = -0.2 * run * fwd + 0.06 * A * s.kUp + 0.55 * S + 0.12 * s.land - 0.05 * s.shotK - 0.12 * C * still;
  s.swingT = Math.max(0, (s.swingT || 0) - dt * 3.4);
  const cut = s.swingT > 0 ? 1 - s.swingT : 0, chop = s.swingT > 0 ? Math.sin(Math.min(1, cut * 1.25) * Math.PI) : 0; // a melee swing: up and back, then across
  s.torso.rotation.x = lean;
  s.torso.rotation.z = -0.07 * run * side + Math.sin(s.ph) * 0.03 * run;
  s.torso.rotation.y = H.twist * (1 - 0.4 * S) + Math.cos(s.ph) * 0.1 * run * (1 - S) + chop * 0.35;
  s.hips.rotation.y = s.torso.rotation.y * 0.35;
  s.head.rotation.x = -lean * 0.7 + Math.max(-0.5, Math.min(0.5, pitch)) * 0.55 + Math.sin(now * 1.7) * 0.02;
  s.head.rotation.y = -s.torso.rotation.y;
  // the weapon stays on aim whatever the chest does; a shot kicks it back and up
  s.arms.rotation.set(Math.max(-1.2, Math.min(1.2, pitch)) - lean + s.shotK * 0.2 + Math.sin(s.ph * 2) * 0.03 * run, -s.torso.rotation.y, 0);
  s.arms.position.z = s.shotK * 0.07;
  _swing.set(-0.42 * chop * (cut > 0.35 ? 1 : -0.4), (cut < 0.35 ? 0.3 : -0.14) * chop, -0.14 * chop);
  s.gunMount.position.copy(_swing);
  if (s.gun) { s.gunMount.rotation.set(chop * -0.5, 0, chop * 0.9); s.gunMount.position.add(_t.copy(H.r).sub(_x.copy(H.r).applyEuler(s.gunMount.rotation))); } // turn about the hand
  armsTo(s, Math.sin(s.ph) * run * (fwd >= 0 ? 1 : -1), run);
  _swing.set(0, 0, 0);
}
