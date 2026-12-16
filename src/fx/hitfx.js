import * as THREE from 'three';

// Hit reaction for anyone you damage (bots, dummies, the online opponent): a quick red flash over the whole
// body plus a short jitter, so a hit reads instantly even at range. The flash is an additive red copy of each
// mesh, built the first time that actor is hit; the jitter is applied just before the draw and taken back
// right after, so it never fights the actor's own movement code.
const LIVE = new Map(); // model root -> { mat, ov, t, str, ox, oz, on }
const DUR = 0.24;

export function hitFlash(root, strength = 1) {
  if (!root) return;
  let f = LIVE.get(root);
  if (!f) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2418, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false });
    const meshes = []; root.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.hitov && !o.userData.noFx && !o.userData.isXray) meshes.push(o); });
    const ov = meshes.map((o) => { const m = new THREE.Mesh(o.geometry, mat); m.userData.hitov = true; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.visible = false; o.add(m); return m; });
    f = { mat, ov, t: 0, str: 1, ox: 0, oz: 0, on: false };
    LIVE.set(root, f);
  }
  f.t = DUR; f.str = strength;
  for (const m of f.ov) m.visible = true;
}

// advance the timers (call once per frame)
export function tickHitFx(dt) {
  for (const [root, f] of LIVE) {
    if (f.t <= 0) continue;
    f.t = Math.max(0, f.t - dt);
    const k = f.t / DUR;
    f.mat.opacity = 0.7 * f.str * k;
    if (f.t === 0) for (const m of f.ov) m.visible = false;
  }
}

// jitter on for the draw, off straight after
export function applyHitShake() {
  for (const [root, f] of LIVE) {
    if (f.t <= 0) continue;
    const k = f.t / DUR;
    f.ox = (Math.random() - 0.5) * 0.14 * k; f.oz = (Math.random() - 0.5) * 0.14 * k;
    root.position.x += f.ox; root.position.z += f.oz; f.on = true;
  }
}
export function restoreHitShake() {
  for (const [root, f] of LIVE) if (f.on) { root.position.x -= f.ox; root.position.z -= f.oz; f.on = false; }
}

// Ice tint: a steady pale-blue glow over anyone chilled or frozen (level 0..1; 0 removes it)
const ICE = new Map(); // model root -> { mat, ov }
export function iceTint(root, level) {
  if (!root) return;
  let f = ICE.get(root);
  if (!f) {
    if (level <= 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const meshes = []; root.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.hitov && !o.userData.iceov && !o.userData.noFx && !o.userData.isXray) meshes.push(o); });
    const ov = meshes.map((o) => { const m = new THREE.Mesh(o.geometry, mat); m.userData.iceov = true; m.renderOrder = 5; m.castShadow = m.receiveShadow = false; m.visible = false; o.add(m); return m; });
    f = { mat, ov, lv: 0 }; ICE.set(root, f);
  }
  if (Math.abs(f.lv - level) < 0.01) return;
  f.lv = level; f.mat.opacity = 0.55 * level;
  for (const m of f.ov) m.visible = level > 0;
}
