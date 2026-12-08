import * as THREE from 'three';

// Knife skin models. Same frame as every melee model in models.js: origin = where the right hand grips, blade up +y,
// the cutting edge facing forward (-z). Profiles are drawn in (u, v) = (forward, up), i.e. u is -z.
// Look: chunky toy-like knives — thick wide blades, matte satin colours, a clear bevel strip along the edge, sized to
// read next to the blocky hand. Blades are real blade solids (flat spine, flat sides, a ground bevel to the edge).
const STEEL_HEX = 0xbfc5cd; // = PALETTE.steel: parts tagged with it take the equipped wrap
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial(o);
const MAT = {
  steel: std({ color: 0xa9adc2, metalness: 0.45, roughness: 0.36 }),       // satin lavender-grey steel
  blueSteel: std({ color: 0x7f89a6, metalness: 0.5, roughness: 0.34 }),
  grip: std({ color: 0x17181c, metalness: 0.05, roughness: 0.55 }),
  latch: std({ color: 0xc9ccd6, metalness: 0.6, roughness: 0.3 }),
  gold: std({ color: 0xffc81a, metalness: 0.55, roughness: 0.32 }),        // bright toy gold
  goldDeep: std({ color: 0xe0a30c, metalness: 0.55, roughness: 0.38 }),
  inlay: std({ color: 0x141416, metalness: 0.2, roughness: 0.4 }),
  ruby: std({ color: 0xe0122e, metalness: 0.1, roughness: 0.12, emissive: 0x60000f, emissiveIntensity: 0.5, flatShading: true }),
  crystal: std({ color: 0xc7cadf, metalness: 0.15, roughness: 0.3, flatShading: true }),  // pale lavender facets
  crystalCyan: std({ color: 0x6fe3e8, metalness: 0.1, roughness: 0.25, emissive: 0x1aa8b8, emissiveIntensity: 0.55, flatShading: true }),
  pearl: std({ color: 0xeef4f8, metalness: 0.1, roughness: 0.25, emissive: 0x9fe8ff, emissiveIntensity: 0.25 }),
  ribbon: std({ color: 0x2fae52, metalness: 0.05, roughness: 0.45 }),
};

function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true;
  if (mat === MAT.steel) m.userData.hex = STEEL_HEX;
  parent.add(m); return m;
}

// Blade solid between a spine curve and an edge curve, both s in [0,1] -> [u, v], meeting at the tip (s = 1).
// t = half thickness at the spine; grind = where the edge bevel starts (0 spine .. 1 edge); n = segments (low = faceted).
function blade(spine, edge, { n = 28, t = 0.01, grind = 0.6 } = {}) {
  const ring = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, [su, sv] = spine(s), [eu, ev] = edge(s);
    const tt = t * (1 - 0.35 * s * s) * Math.min(1, (1 - s) * 6);
    const gu = su + (eu - su) * grind, gv = sv + (ev - sv) * grind;
    ring.push([V(tt, sv, -su), V(-tt, sv, -su), V(-tt * 0.97, gv, -gu), V(0, ev, -eu), V(tt * 0.97, gv, -gu)]);
  }
  const pos = [];
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) {
    const a0 = ring[i][k], b0 = ring[i][(k + 1) % 5], a1 = ring[i + 1][k], b1 = ring[i + 1][(k + 1) % 5];
    tri(a0, b1, b0); tri(a0, a1, b1);
  }
  const r = ring[0]; tri(r[0], r[2], r[1]); tri(r[0], r[3], r[2]); tri(r[0], r[4], r[3]); // base cap
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
const bez = (p0, p1, p2, p3) => (s) => { const a = 1 - s; return [0, 1].map((j) => a * a * a * p0[j] + 3 * a * a * s * p1[j] + 3 * a * s * s * p2[j] + s * s * s * p3[j]); };

// A rounded slab from a side-view outline (grips, handles). t = full thickness across x. holes: outlines cut through.
function slab(pts, t, bevel = 0.008, holes = [], seg = 3) {
  const sh = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const d = Math.max(0.001, t - 2 * bevel);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: seg, curveSegments: 10 });
  geo.translate(0, 0, -d / 2); geo.rotateY(Math.PI / 2); // shape x (u) -> -z, extrusion -> x
  return geo;
}
// outline round a centreline: c(s) -> [u, v], half widths front/back (functions of s)
function gripOutline(c, front, back, n = 24) {
  const f = [], b = [];
  for (let i = 0; i <= n; i++) { const s = i / n, [u, v] = c(s); f.push([u + front(s), v]); b.push([u - back(s), v]); }
  return [...f, ...b.reverse()];
}
const rounded = (u0, v0, u1, v1, r, n = 4) => { // rounded rectangle outline
  const pts = [], cs = [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]];
  for (const [cu, cv, q] of cs) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; pts.push([cu + Math.cos(a) * r, cv + Math.sin(a) * r]); }
  return pts;
};
// ring lying in the blade plane (the finger goes through it sideways)
function ring(parent, r, tube, mat, u, v, seg = 28) {
  const m = mesh(parent, new THREE.TorusGeometry(r, tube, 10, seg), mat, 0, v, -u); m.rotation.y = Math.PI / 2; return m;
}

// ---- Talon: karambit. Thick black grip curving back, a big wide crescent blade hooking forward, steel ring at the butt.
function karambit(g, o, gold) {
  const n = gold ? 9 : 30; // the gold one is cut in flat facets
  const M = gold ? { blade: MAT.gold, grip: MAT.gold, ring: MAT.gold, bolster: MAT.goldDeep } : { blade: MAT.blueSteel, grip: MAT.grip, ring: MAT.blueSteel, bolster: MAT.grip };
  const c = (s) => [0.008 - 0.026 * Math.sin(s * Math.PI * 0.9), -0.092 + 0.168 * s];
  mesh(g, slab(gripOutline(c, (s) => 0.022 + 0.004 * Math.max(0, Math.sin(s * Math.PI * 3)), () => 0.021, gold ? 8 : 24), 0.042, 0.012, [], gold ? 1 : 3), M.grip);
  ring(g, 0.03, 0.01, M.ring, 0.016, -0.122, gold ? 8 : 28);
  if (gold) {
    for (const v of [-0.05, -0.012, 0.026]) mesh(g, new THREE.BoxGeometry(0.046, 0.009, 0.052), MAT.inlay, 0, v, 0.012 + v * 0.1);
    const gem = mesh(g, new THREE.OctahedronGeometry(0.013, 0), MAT.ruby, 0, -0.122, 0.016); gem.scale.set(1.5, 1, 1);
  }
  const sp = bez([-0.022, 0.07], [-0.036, 0.21], [0.05, 0.29], [0.185, 0.2]);
  const ed = bez([0.038, 0.07], [0.042, 0.15], [0.085, 0.19], [0.185, 0.2]);
  mesh(g, blade(sp, ed, { t: 0.0115, grind: 0.58, n }), M.blade);
  o.tip = V(0, 0.2, -0.185);
}

// ---- Machete: a broad satin blade with a curved belly and a rounded upswept tip; a plain black grip block.
function machete(g, o) {
  mesh(g, slab(rounded(-0.026, -0.1, 0.03, 0.075, 0.012), 0.044, 0.01), MAT.grip);
  mesh(g, slab([[-0.03, 0.066], [0.044, 0.066], [0.05, 0.084], [-0.03, 0.084]], 0.05, 0.006), MAT.grip);
  const sp = bez([-0.024, 0.08], [-0.03, 0.24], [-0.048, 0.39], [-0.03, 0.47]);
  const ed = bez([0.036, 0.08], [0.078, 0.2], [0.115, 0.37], [-0.03, 0.47]);
  mesh(g, blade(sp, ed, { t: 0.008, grind: 0.72, n: 34 }), MAT.steel);
  o.tip = V(0, 0.47, 0.03);
}

// ---- Butterfly: a wide clip-point blade between two slotted black handles that swing on the pins (balisong inspect).
function butterfly(g, o) {
  const sp = bez([-0.024, 0.07], [-0.026, 0.23], [-0.02, 0.27], [0.012, 0.335]);
  const ed = bez([0.032, 0.07], [0.046, 0.2], [0.05, 0.3], [0.012, 0.335]);
  mesh(g, blade(sp, ed, { t: 0.0085, grind: 0.6, n: 30 }), MAT.steel);
  mesh(g, slab(rounded(-0.026, 0.056, 0.034, 0.08, 0.006), 0.022, 0.004), MAT.latch); // tang
  const slots = [0, 1, 2].map((i) => rounded(-0.008, -0.135 + i * 0.045, 0.008, -0.105 + i * 0.045, 0.006));
  for (const [sd, key] of [[1, 'handleA'], [-1, 'handleB']]) {
    const h = new THREE.Group(); h.position.set(sd * 0.0175, 0.068, 0); g.add(h); // pivot on its pin
    mesh(h, slab(rounded(-0.02, -0.165, 0.024, 0.0, 0.012), 0.016, 0.005, slots), MAT.grip, 0, 0, 0);
    mesh(h, new THREE.CylinderGeometry(0.006, 0.006, 0.02, 12), MAT.latch, 0, -0.008, 0).rotation.z = Math.PI / 2;
    if (sd > 0) mesh(h, slab(rounded(-0.006, -0.185, 0.012, -0.155, 0.004), 0.012, 0.003), MAT.latch, 0.004, 0, 0); // latch
    o[key] = h;
  }
  o.tip = V(0, 0.335, -0.012);
}

// ---- Keylisong: a chunky gold key on balisong handles. The key shaft is the blade (key teeth on its back); the grip is
// two square gold handles that swing on pins at the guard, the round clover bow hanging off the end of one of them.
function skeleton(g, o) {
  const PIN = 0.072;
  mesh(g, new THREE.BoxGeometry(0.05, 0.022, 0.05), MAT.goldDeep, 0, 0.08, 0); // guard / tang
  const sp = (s) => [-0.016 + 0.016 * s * s, 0.09 + 0.29 * s], ed = (s) => [0.016 - 0.016 * s * s, 0.09 + 0.29 * s];
  mesh(g, blade(sp, ed, { t: 0.014, grind: 0.5, n: 6 }), MAT.gold);
  for (const [v, l] of [[0.215, 0.036], [0.245, 0.022], [0.275, 0.044]]) mesh(g, new THREE.BoxGeometry(0.022, 0.026, l), MAT.gold, 0, v, 0.012 + l / 2);
  const bow = [];
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; bow.push([Math.cos(a) * 0.05, Math.sin(a) * 0.05]); }
  const clover = [0, 1, 2].map((k) => { const a0 = -Math.PI / 2 + k * (Math.PI * 2 / 3), pts = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; pts.push([Math.cos(a0) * 0.019 + Math.cos(a) * 0.012, Math.sin(a0) * 0.019 + Math.sin(a) * 0.012]); } return pts.reverse(); });
  for (const [sd, key] of [[1, 'handleA'], [-1, 'handleB']]) {
    const h = new THREE.Group(); h.position.set(sd * 0.0085, PIN, 0); g.add(h);
    mesh(h, new THREE.BoxGeometry(0.016, 0.16, 0.034), MAT.gold, 0, -0.08, 0);
    for (const v of [-0.13, -0.075, -0.02]) mesh(h, new THREE.BoxGeometry(0.019, 0.012, 0.038), MAT.goldDeep, 0, v, 0);
    mesh(h, new THREE.CylinderGeometry(0.007, 0.007, 0.02, 10), MAT.goldDeep, 0, -0.008, 0).rotation.z = Math.PI / 2;
    if (sd > 0) { // the bow rides on the latch side
      mesh(h, new THREE.BoxGeometry(0.03, 0.026, 0.04), MAT.goldDeep, -0.008, -0.17, 0);
      mesh(h, slab(bow, 0.024, 0.007, clover), MAT.gold, -0.008, -0.225, 0);
    }
    o[key] = h;
  }
  o.tip = V(0, 0.38, 0);
}

// ---- Prism: pale lavender crystal. Faceted dark-lilac grip, a long flat hexagonal crystal blade with a cyan crystal
// core showing at the guard, and a cluster of cyan shards round the guard and pommel.
function crystal(parent, r, h, cap, mat, x, y, z, rx = 0, rz = 0, flat = 1, base = 0) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.set(rx, 0, rz); parent.add(grp);
  if (base) mesh(grp, new THREE.ConeGeometry(r, base, 6), mat, 0, -base / 2, 0).rotation.x = Math.PI;
  mesh(grp, new THREE.CylinderGeometry(r, r, h, 6), mat, 0, h / 2, 0);
  mesh(grp, new THREE.ConeGeometry(r, cap, 6), mat, 0, h + cap / 2, 0);
  grp.scale.set(flat, 1, 1);
  return grp;
}
function prism(g, o) {
  crystal(g, 0.022, 0.12, 0.02, MAT.crystal, 0, -0.075, 0, 0, 0, 0.85, 0.03);         // grip
  for (const v of [-0.06, 0.02]) mesh(g, new THREE.CylinderGeometry(0.026, 0.026, 0.012, 6), MAT.crystalCyan, 0, v, 0);
  crystal(g, 0.03, 0.2, 0.12, MAT.crystal, 0, 0.09, 0, 0, 0, 0.45, 0.04);              // blade
  crystal(g, 0.016, 0.07, 0.04, MAT.crystalCyan, 0, 0.085, 0, 0, 0, 0.6, 0.02);        // core at the guard
  for (const [r, h, rx, rz] of [[0.012, 0.05, 0.7, 0.2], [0.011, 0.045, -0.75, -0.15], [0.01, 0.04, 0.2, 0.9], [0.01, 0.04, -0.2, -0.9]])
    crystal(g, r, h, h * 0.6, MAT.crystalCyan, 0, 0.075, 0, rx, rz, 0.8);
  mesh(g, new THREE.IcosahedronGeometry(0.018, 0), MAT.pearl, 0, -0.118, 0);
  o.tip = V(0, 0.41, 0);
}

// ---- Peppermint: a thick glossy candy cane sharpened into a hook, a green ribbon at the guard, a mint pommel.
const TEX = {};
function stripeTex() {
  if (TEX.stripe) return TEX.stripe;
  const W = 512, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = ((x / W) * 9 + (y / H)) % 1; // wide helical bands
    const c = f < 0.46 ? [226, 28, 40] : [252, 250, 246];
    const i = (y * W + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (TEX.stripe = t);
}
function mintTex() {
  if (TEX.mint) return TEX.mint;
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fcfaf6'; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#e21c28';
  for (let k = 0; k < 8; k += 2) { // a pinwheel of curved red wedges
    ctx.beginPath(); ctx.moveTo(S / 2, S / 2);
    for (let i = 0; i <= 12; i++) { const r = (i / 12) * S * 0.48, a = (k / 8) * Math.PI * 2 + (i / 12) * 0.9; ctx.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
    for (let i = 12; i >= 0; i--) { const r = (i / 12) * S * 0.48, a = ((k + 1) / 8) * Math.PI * 2 + (i / 12) * 0.9; ctx.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return (TEX.mint = t);
}
function peppermint(g, o) {
  const pts = [[0, -0.1], [0, 0.0], [0, 0.1], [-0.01, 0.22], [0.03, 0.32], [0.1, 0.35], [0.16, 0.31], [0.18, 0.26]].map(([u, v]) => V(0, v, -u));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const TS = 90, RS = 18, geo = new THREE.TubeGeometry(curve, TS, 1, RS, false), p = geo.attributes.position;
  for (let j = 0; j <= TS; j++) { // thick grip, tapering from the guard to a point
    const s = j / TS, c = curve.getPointAt(s), r = s < 0.34 ? 0.025 : 0.025 * Math.pow(1 - (s - 0.34) / 0.66, 0.7) + 0.001;
    for (let k = 0; k <= RS; k++) { const i = j * (RS + 1) + k; p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r); }
  }
  geo.computeVertexNormals();
  mesh(g, geo, new THREE.MeshPhysicalMaterial({ map: stripeTex(), roughness: 0.3, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  const band = mesh(g, new THREE.TorusGeometry(0.027, 0.008, 8, 24), MAT.ribbon, 0, 0.095, 0); band.rotation.x = Math.PI / 2;
  for (const sd of [-1, 1]) { const loop = mesh(g, new THREE.TorusGeometry(0.016, 0.006, 8, 16), MAT.ribbon, 0, 0.1, 0.03); loop.rotation.set(0, Math.PI / 2, sd * 0.9); loop.position.z += 0.012; loop.position.y += 0.01 * sd; loop.scale.set(1, 0.7, 1); }
  const side = new THREE.MeshPhysicalMaterial({ color: 0xfcfaf6, roughness: 0.3, clearcoat: 0.7 }), face = new THREE.MeshPhysicalMaterial({ map: mintTex(), roughness: 0.3, clearcoat: 0.7 });
  const mint = mesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.024, 36), [side, face, face], 0, -0.13, 0); mint.rotation.z = Math.PI / 2;
  o.tip = V(0, 0.26, -0.18);
}

const melee = (fn) => (g, o) => { fn(g, o); o.left = null; o.melee = true; };
export const SKIN_BUILDERS = {
  sk_talon: melee((g, o) => karambit(g, o, false)),
  sk_gilded: melee((g, o) => karambit(g, o, true)),
  sk_machete: melee(machete),
  sk_butterfly: melee(butterfly),
  sk_peppermint: melee(peppermint),
  sk_skeleton: melee(skeleton),
  sk_prism: melee(prism),
};
