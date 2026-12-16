// Builds every parkour piece (platforms, pads, moving parts, lava creatures) as three.js objects, using the game's own
// builders, for tools/maps/export_parkour.mjs to save as GLBs. Served by the dev server (it imports from src/).
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { blockGeometry, surfaceMaterial, surfaceOf } from '/src/world/build.js';
import { parkourLevel } from '/src/world/maps/parkour.js';
import { makeLavaCreature, makeSweeperBar, makeLaser, makeBoostChevrons } from '/src/world/parkourLive.js';

export async function buildKit() {
  const map = parkourLevel(1); // (its palette: theme 1)
  const block = (b) => { const m = new THREE.Mesh(blockGeometry(map, b), surfaceMaterial(surfaceOf(map, b[6]))); return m; };
  const piece = (name, ...parts) => { const g = new THREE.Group(); g.name = name; for (const p of parts) g.add(p); return g; };
  const pillar = (w, d, h, key, y0 = 0) => block([-w / 2, y0, -d / 2, w / 2, y0 + h, d / 2, key]);
  const pad = (w, d, key) => block([-w / 2, 6.005, -d / 2, w / 2, 6.03, d / 2, key]);
  const P = [];
  P.push(piece('platform_3x3', pillar(3, 3, 6, 'p0')));
  P.push(piece('platform_4x4', pillar(4, 4, 6, 'p1')));
  P.push(piece('pillar_small', pillar(1.5, 1.5, 6, 'p2')));
  P.push(piece('beam', pillar(0.7, 10, 6, 'run')));
  P.push(piece('runway', pillar(4, 14, 6, 'run')));
  P.push(piece('start_platform', pillar(7, 7, 6, 'run')));
  P.push(piece('checkpoint', pillar(6, 6, 6, 'p0'), pad(5.2, 5.2, 'cp')));
  P.push(piece('finish', pillar(7, 7, 6, 'p1'), pad(6, 6, 'fin'), block([-2.2, 6, -2.2, 2.2, 15, 2.2, 'finb'])));
  P.push(piece('trampoline', pillar(4, 4, 6, 'p2'), pad(3, 3, 'pad')));
  P.push(piece('teleporter', pillar(4, 4, 6, 'p0'), pad(2.2, 2.2, 'tp'), block([-0.9, 6, -0.9, 0.9, 9.2, 0.9, 'tpb'])));
  P.push(piece('weapon_pickup', pillar(6, 6, 6, 'p1'), pad(3.2, 3.2, 'pick')));
  { // low-bar tunnel section
    const parts = [pillar(3.2, 14, 6, 'run')];
    for (let z = -5.5; z < 6; z += 3.2) parts.push(block([-1.6, 7.3, z - 0.7, 1.6, 8.2, z, 'roof']));
    for (const sx of [-1, 1]) parts.push(block([sx * 1.6 - (sx > 0 ? 0 : 0.35), 6, -7, sx * 1.6 + (sx > 0 ? 0.35 : 0), 8.2, 7, 'roof']));
    P.push(piece('tunnel', ...parts));
  }
  P.push(piece('grapple_wall', pillar(8, 7, 6, 'p2'), block([-2.5, 0, -4.5, 2.5, 14, -3.5, 'roof'])));
  // moving parts
  P.push(piece('moving_platform', pillar(3.6, 3.6, 0.6, 'p0', 5.4)));
  P.push(piece('crumbling_platform', pillar(3, 3, 0.8, 'crumble', 5.2)));
  P.push(piece('blinking_platform_a', pillar(3.2, 3.2, 0.7, 'blinkA', 5.3)));
  P.push(piece('blinking_platform_b', pillar(3.2, 3.2, 0.7, 'blinkB', 5.3)));
  for (const [kind, band, post] of [['low', [0.2, 0.7], 0.95], ['high', [1.2, 1.6], 1.75]]) {
    const bar = makeSweeperBar(3.8, band); bar.position.y = 6;
    P.push(piece('spinning_bar_' + kind, pillar(8, 8, 6, 'p1'), block([-0.35, 6, -0.35, 0.35, 6 + post, 0.35, 'roof']), bar));
  }
  { const l = makeLaser(4, 2.8); l.position.y = 7.4; P.push(piece('laser_gate', pillar(4, 3, 6, 'run'), l, ...[-1, 1].map((sx) => block([sx * 2.18 - 0.18, 6, -0.22, sx * 2.18 + 0.18, 9, 0.22, 'roof'])))); }
  { const c = makeBoostChevrons(3); c.position.y = 6.04; P.push(piece('boost_pad', pillar(4, 8, 6, 'run'), pad(3, 3, 'boost'), c)); }
  { const a = makeLavaCreature('leaper'); a.position.y = 0.7; P.push(piece('lava_leaper', a)); }
  { const a = makeLavaCreature('spitter'); a.position.y = 1; P.push(piece('lava_spitter', a)); }
  { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshBasicMaterial({ color: 0xffa020 })); f.position.y = 1; P.push(piece('fireball', f)); }
  // wait for the stud picture to load into the platforms' texture
  await new Promise((r) => setTimeout(r, 1500));
  return P;
}

export async function toGLB(obj) {
  const ex = new GLTFExporter();
  const buf = await ex.parseAsync(obj, { binary: true });
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

// all pieces in one file, laid out in a row (for a quick look in Blender)
export async function exportAll() {
  const P = await buildKit(), out = {};
  for (const p of P) out[p.name] = await toGLB(p);
  const row = new THREE.Group(); row.name = 'parkour_kit'; let x = 0;
  for (const p of P) { const c = p.clone(); const b = new THREE.Box3().setFromObject(c); c.position.x = x - b.min.x; x += b.max.x - b.min.x + 2; row.add(c); }
  out._all = await toGLB(row);
  return out;
}
