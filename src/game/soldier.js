import * as THREE from 'three';
import { buildGun } from '../weapons/models.js';
import { buildHat } from '../progression/cosmetics.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Third-person characters: blocky Roblox-style avatars. Bots wear a team-colored armband so sides
// read at a glance; the player outfits (cyan = you, red = the online opponent) are team colored.
export const TEAM_COLORS = [0x36d6b0, 0xd8433a, 0xe0a33a, 0x5a8fe0, 0xb15ad8, 0x6fcf4a, 0xe06aa0, 0x9aa3ad];
const M = {};
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return M[k] || (M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0.05, ...o })); };

// Rounded box part (Roblox parts have soft edges). r = corner radius.
const GEO = {};
function rgeo(w, h, d, r) {
  const k = [w, h, d, r].map((v) => v.toFixed(3)).join();
  return GEO[k] || (GEO[k] = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d));
}
function box(parent, w, h, d, color, x, y, z, o = {}) {
  const { ry = 0, rz = 0, rx = 0, r = 0.03, ...mo } = o;
  const m = new THREE.Mesh(rgeo(w, h, d, r), typeof color === 'object' ? color : mat(color, mo));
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
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      o.updateMatrix(); let g2 = o.geometry.clone(); if (g2.index) g2 = g2.toNonIndexed();
      g2.applyMatrix4(o.matrix); for (const n of Object.keys(g2.attributes)) if (n !== 'position' && n !== 'normal') g2.deleteAttribute(n); return g2;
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
// classic smile: two tall oval eyes and a curved grin
const faceTex = (kind) => canvasTex('face_' + kind, 128, (g) => {
  const ink = kind === 'tv' ? '#5dff7a' : '#151515';
  g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round';
  if (kind !== 'shades') for (const x of [44, 84]) { g.beginPath(); g.ellipse(x, 50, 7.5, 12, 0, 0, Math.PI * 2); g.fill(); }
  g.lineWidth = 7; g.beginPath(); g.arc(64, 58, 30, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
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
  bot1:  { head: 0xf4f4f4, shirt: 0xf4f4f4, sleeves: 0xf4f4f4, arms: 0xf4f4f4, pants: BLACK },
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
const LEG = 0.78, TORSO = 0.68, HEAD = 0.42, HIP_Y = LEG;

export function buildSoldier(teamColor, outfit = 'enemy') {
  const O = OUTFITS[outfit] || OUTFITS.enemy;
  // `team` is recolored by setSoldierLook: the sleeve stripes on player outfits, team armbands on bots
  const team = O.stripes
    ? new THREE.MeshStandardMaterial({ color: 0x2b2e33, emissive: 0x2b2e33, emissiveIntensity: 0.15, roughness: 0.7 })
    : new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.35, roughness: 0.5 });
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = HIP_Y; g.add(hips);
  const legs = [];
  for (const sx of [-U / 2, U / 2]) {
    const leg = new THREE.Group(); leg.position.set(sx, 0, 0); hips.add(leg);
    box(leg, U - 0.005, LEG, U, O.pants, 0, -LEG / 2, 0, { r: 0.035 });
    if (O.track) box(leg, 0.02, LEG - 0.06, 0.05, 0xe8e8ea, sx > 0 ? U / 2 : -U / 2, -LEG / 2, 0, { r: 0 });
    if (O.purpleLeg) box(leg, U + 0.004, 0.26, U + 0.004, 0x7b3fe4, 0, -LEG + 0.13, 0, { r: 0.035 });
    box(leg, U + 0.004, 0.07, U + 0.02, 0x2a2b30, 0, -LEG + 0.035, -0.01, { r: 0.025 });            // shoe
    legs.push(leg);
  }
  const torso = new THREE.Group(); torso.position.y = HIP_Y; g.add(torso);
  box(torso, 2 * U, TORSO, U, O.shirt, 0, TORSO / 2, 0, { r: 0.04 });
  const F = -U / 2 - 0.003; // chest front
  if (O.hood) box(torso, 0.42, 0.12, 0.14, O.shirt, 0, TORSO - 0.02, U / 2 - 0.02, { r: 0.05 });
  if (O.varsity) box(torso, 2 * U + 0.006, 0.06, U + 0.006, 0xf1e6cc, 0, 0.04, 0, { r: 0.02 });   // waistband
  if (O.print === 'R') decal(torso, printTex('R'), 0.6, 0.6, 0.02, TORSO / 2 + 0.02, F);
  else if (O.print) decal(torso, printTex(O.print), 0.58, 0.58, 0, TORSO / 2 + 0.03, F);
  // head: a rounded block with a printed face
  const head = new THREE.Group(); head.position.y = TORSO; torso.add(head);
  const HY = HEAD / 2 + 0.03;
  box(head, 0.14, 0.06, 0.14, O.head, 0, 0.02, 0, { r: 0.02 });                                     // neck
  if (O.tv) {
    box(head, HEAD * 1.18, HEAD * 0.92, HEAD * 0.95, O.head, 0, HY, 0, { r: 0.04 });
    box(head, HEAD * 0.98, HEAD * 0.72, 0.02, 0x0d1114, 0, HY, -HEAD * 0.475, { r: 0.01, roughness: 0.25 });
    decal(head, faceTex('tv'), 0.34, 0.34, 0, HY + 0.01, -HEAD * 0.475 - 0.012, true);
    for (const sx of [-1, 1]) box(head, 0.018, 0.14, 0.018, 0x2a2c31, sx * 0.07, HY + HEAD * 0.46 + 0.05, 0, { rz: -sx * 0.45, r: 0 });
  } else {
    box(head, HEAD * 1.05, HEAD, HEAD, O.head, 0, HY, 0, { r: 0.09 });
    decal(head, faceTex(O.shades ? 'shades' : 'smile'), 0.34, 0.34, 0, HY - 0.01, -HEAD / 2 - 0.003);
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
  // arms: one pivot at the shoulders (pitched with the aim); each arm hangs from its shoulder joint
  // and is raised forward to hold the weapon low in front of the chest
  const SH = TORSO - 0.15;
  const arms = new THREE.Group(); arms.position.y = SH; torso.add(arms);
  const L = TORSO;
  const hand = new THREE.Vector3();
  const arm = (sx, rx, ry) => {
    const a = new THREE.Group(); a.position.set(sx, 0, 0); a.rotation.set(rx, ry, 0, 'YXZ'); arms.add(a);
    const top = 0.15, sleeve = 0.4;
    box(a, U, sleeve, U, O.sleeves, 0, top - sleeve / 2, 0, { r: 0.035 });
    box(a, U - 0.01, L - sleeve, U - 0.01, O.arms, 0, top - sleeve - (L - sleeve) / 2 + 0.005, 0, { r: 0.035 });
    if (O.stripes) box(a, U + 0.008, 0.06, U + 0.008, team, 0, top - sleeve + 0.06, 0, { r: 0.015 });
    else box(a, U + 0.01, 0.08, U + 0.01, team, 0, top - 0.12, 0, { r: 0.015 });                 // team armband
    if (O.varsity) box(a, U + 0.006, 0.05, U + 0.006, 0x2f8f4e, 0, top - sleeve + 0.03, 0, { r: 0.015 });
    a.updateMatrix();
    for (const c of a.children) { c.updateMatrix(); c.applyMatrix4(a.matrix); }
    for (const c of [...a.children]) arms.add(c);
    arms.remove(a);
    return new THREE.Vector3(0, top - L + 0.06, 0).applyMatrix4(a.matrix);
  };
  hand.copy(arm(U * 1.5, 1.3, 0.12));
  arm(-U * 1.5, 1.22, -0.62);
  const gunMount = new THREE.Group(); gunMount.position.copy(hand).add(new THREE.Vector3(0, 0.02, -0.02)); arms.add(gunMount);
  // merge each animated group's parts by material (one draw call per material and part)
  for (const grp of [...legs, torso, head, wear, arms]) mergeChildren(grp);
  return { group: g, legs, torso, arms, head, gunMount, gun: null, team, helmet: wear, outfit, hipY: HIP_Y };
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
  gun.group.scale.setScalar(gun.melee ? 1.5 : 1.7); // viewmodel-sized models read as toys in a blocky hand
  s.gun = gun.group;
  s.gunMuzzle = gun.muzzle;
  s.gunMount.add(gun.group);
}

// pose the model from simulation state
export function poseSoldier(s, { pos, yaw, pitch, speed, crouched, t, onGround, recoil = 0 }) {
  s.group.position.copy(pos);
  s.group.rotation.y = yaw;
  const k = Math.min(1, speed / 7);
  const sw = Math.sin(t * 9) * 0.7 * k * (onGround ? 1 : 0.2);
  s.legs[0].rotation.x = sw; s.legs[1].rotation.x = -sw;
  s.arms.rotation.x = Math.max(-1.2, Math.min(1.2, pitch)) + recoil * 0.12;
  s.arms.position.z = recoil * 0.05;
  // upper body: run bob, slight lean into movement, idle breathing
  s.torso.rotation.x = -0.12 * k * (onGround ? 1 : 0.3);
  s.torso.rotation.z = Math.sin(t * 4.5) * 0.04 * k;
  s.head.rotation.x = -s.torso.rotation.x * 0.6 + Math.sin(t * 1.7) * 0.02;
  const c = crouched ? 1 : 0;
  const hy = s.hipY || 0.9;
  // crouch = kneel: hips drop so the back leg reaches the floor, the front thigh comes up
  const drop = hy - 0.48, kneel = Math.acos(Math.min(1, 0.48 / hy));
  s.group.children[0].position.y = hy - drop * c; // hips
  s.torso.position.y = hy - drop * c + Math.abs(Math.cos(t * 9)) * 0.03 * k + Math.sin(t * 2) * 0.006;
  s.legs[0].rotation.x += 1.15 * c; s.legs[1].rotation.x += -kneel * c;
}
