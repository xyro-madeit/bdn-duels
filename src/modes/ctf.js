// Capture the Flag (Sniper Deathmatch): the flag, its red capture circle, and the red see-through-walls highlight
// on whoever carries it. The rules live in main.js (the host decides who has it).
import * as THREE from 'three';
import { FLAG } from './sniper.js';

const RED = 0xff2a2a;

// a turned profile (lathe) from [radius, y] points: the pole, its foot and the knob on top
const lathe = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export class FlagSite {
  constructor(scene, pos) {
    this.scene = scene; this.home = pos.clone(); this.t = 0;
    const g = this.group = new THREE.Group();
    g.position.copy(this.home);
    // the circle: a bright outline and a faint red fill, sitting just above the floor
    this.fill = new THREE.Mesh(new THREE.CircleGeometry(FLAG.r, 64), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.16, depthWrite: false }));
    this.fill.rotation.x = -Math.PI / 2; this.fill.position.y = 0.035; this.fill.renderOrder = 2;
    this.edge = new THREE.Mesh(new THREE.RingGeometry(FLAG.r - 0.14, FLAG.r, 72), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.95, depthWrite: false }));
    this.edge.rotation.x = -Math.PI / 2; this.edge.position.y = 0.04; this.edge.renderOrder = 3;
    // a second, thinner ring inside that breathes in and out
    this.pulse = new THREE.Mesh(new THREE.RingGeometry(FLAG.r * 0.55 - 0.05, FLAG.r * 0.55, 64), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.5, depthWrite: false }));
    this.pulse.rotation.x = -Math.PI / 2; this.pulse.position.y = 0.045; this.pulse.renderOrder = 3;
    g.add(this.fill, this.edge, this.pulse);
    // stepped stone foot under the pole
    const foot = new THREE.Mesh(lathe([[0, 0], [0.62, 0], [0.62, 0.08], [0.5, 0.12], [0.5, 0.2], [0.32, 0.24], [0, 0.24]], 24), new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.7, metalness: 0.2 }));
    foot.castShadow = foot.receiveShadow = true;
    g.add(foot);
    this.flag = this.buildFlag();
    this.flag.position.y = 0.2;
    g.add(this.flag);
    scene.add(g);
    this.carried = false;
  }

  buildFlag() {
    const f = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.3, metalness: 0.85 });
    const pole = new THREE.Mesh(lathe([[0, 0], [0.045, 0], [0.045, 0.06], [0.035, 0.1], [0.035, 2.45], [0.05, 2.5], [0.07, 2.56], [0.07, 2.62], [0.05, 2.68], [0, 2.7]]), metal);
    pole.castShadow = true;
    f.add(pole);
    // the cloth: a 16 x 8 grid so it can ripple; its left edge is fixed to the pole
    const geo = new THREE.PlaneGeometry(1.35, 0.85, 16, 8);
    geo.translate(0.675 + 0.03, 2.05, 0);
    this.cloth0 = geo.attributes.position.array.slice();
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: RED, emissive: 0x7a0000, emissiveIntensity: 0.35, roughness: 0.65, side: THREE.DoubleSide }));
    cloth.castShadow = true;
    this.cloth = cloth;
    f.add(cloth);
    return f;
  }

  // holder: the actor carrying it (null = it's home). mine: you carry it (first person: no flag in your face)
  update(dt, holder, mine = false) {
    this.t += dt;
    const k = 0.5 + 0.5 * Math.sin(this.t * 3);
    this.pulse.scale.setScalar(0.85 + k * 0.4); this.pulse.material.opacity = 0.55 - k * 0.4;
    this.fill.material.opacity = holder ? 0.08 : 0.14 + k * 0.06;
    // ripple the cloth: waves run away from the pole, stronger toward the free edge
    const p = this.cloth.geometry.attributes.position, a = p.array, b = this.cloth0;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i] - 0.03, w = Math.min(1, x / 1.35);
      a[i + 2] = Math.sin(x * 4.2 - this.t * 6) * 0.12 * w + Math.sin(b[i + 1] * 5 + this.t * 3.1) * 0.03 * w;
    }
    p.needsUpdate = true; this.cloth.geometry.computeVertexNormals();
    if (holder) {
      if (!this.carried) { this.carried = true; this.group.remove(this.flag); this.scene.add(this.flag); this.flag.scale.setScalar(0.55); }
      // on their back, sticking up over the shoulder
      const yaw = holder.yaw || 0;
      this.flag.position.set(holder.pos.x + Math.sin(yaw) * 0.32, holder.pos.y + 0.75, holder.pos.z + Math.cos(yaw) * 0.32);
      this.flag.rotation.set(0, yaw + Math.PI / 2, 0.12);
      this.flag.visible = !mine && holder.alive !== false;
    } else if (this.carried) {
      this.carried = false; this.scene.remove(this.flag); this.group.add(this.flag);
      this.flag.scale.setScalar(1); this.flag.position.set(0, 0.2, 0); this.flag.rotation.set(0, 0, 0); this.flag.visible = true;
    } else this.flag.rotation.y += dt * 0.6; // home: turns slowly so it reads from every side
  }

  dispose() { this.scene.remove(this.group); this.scene.remove(this.flag); }
}

// The red highlight that shows through walls: every mesh of the model gets a red twin drawn on top of everything.
const XRAY = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
export function setXray(model, on) {
  if (!model) return;
  if (on && !model.userData.xray) {
    const twins = [];
    model.traverse((o) => { if (o.isMesh && !o.userData.isXray && !o.userData.noFx && !o.isSprite) twins.push(o); });
    model.userData.xray = twins.map((o) => { const t = new THREE.Mesh(o.geometry, XRAY); t.userData.isXray = true; t.renderOrder = 998; o.add(t); return t; });
  } else if (!on && model.userData.xray) {
    for (const t of model.userData.xray) t.parent && t.parent.remove(t);
    model.userData.xray = null;
  }
}

// Sniper Deathmatch: a thin red outline around every other player, only where you can see them (not through walls).
// Inverted hull: a back-face copy of each part, grown by the same few cm on every side, drawn in flat red.
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0xff2638, side: THREE.BackSide });
// the see-through and outline colour follows the enemy colour setting
export function setMarkColor(hex) { XRAY.color.set(hex); OUTLINE.color.set(hex); }
export function setOutline(model, on, w = 0.035) {
  if (!model) return;
  if (on && !model.userData.outline) {
    model.updateMatrixWorld(true);
    const parts = [];
    model.traverse((o) => { if (o.isMesh && !o.isSprite && !o.userData.isXray && !o.userData.noFx && !o.userData.hitov && !o.userData.iceov && !(o.material && o.material.transparent)) parts.push(o); });
    model.userData.outline = [];
    const sz = new THREE.Vector3(), c = new THREE.Vector3(), ws = new THREE.Vector3();
    for (const o of parts) {
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      g.boundingBox.getSize(sz); g.boundingBox.getCenter(c); o.getWorldScale(ws);
      if (Math.min(sz.x * ws.x, sz.y * ws.y, sz.z * ws.z) < 0.02) continue; // flat decals: no outline
      const t = new THREE.Mesh(g, OUTLINE);
      t.scale.set(1 + (2 * w) / (sz.x * ws.x), 1 + (2 * w) / (sz.y * ws.y), 1 + (2 * w) / (sz.z * ws.z));
      t.position.set(c.x * (1 - t.scale.x), c.y * (1 - t.scale.y), c.z * (1 - t.scale.z)); // grow around the part's centre
      t.userData.noFx = true; t.castShadow = t.receiveShadow = false; t.raycast = () => {};
      o.add(t); model.userData.outline.push(t);
    }
  } else if (!on && model.userData.outline) {
    for (const t of model.userData.outline) t.parent && t.parent.remove(t);
    model.userData.outline = null;
  }
}

// spawn protection: a soft blue bubble around someone for their first second
const SHIELD_GEO = new THREE.IcosahedronGeometry(1, 2);
const SHIELD_MAT = new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
export function setShieldFx(model, on) {
  if (!model) return;
  let b = model.userData.shieldFx;
  if (on && !b) {
    b = new THREE.Mesh(SHIELD_GEO, SHIELD_MAT); b.scale.set(0.85, 1.15, 0.85); b.position.y = 1.0;
    b.userData.noFx = true; b.castShadow = false; b.raycast = () => {}; b.renderOrder = 5;
    model.add(b); model.userData.shieldFx = b;
  }
  if (b) b.visible = !!on;
}
