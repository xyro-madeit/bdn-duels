// Parkour's moving parts (the map's `live` lists from parkour.js): platforms that slide, ride or lift, platforms that
// crumble or blink, spinning bars, laser gates, crosswinds and boost pads. Each level gets a fresh ParkourLive (the
// meshes go in the map's group, so they're cleared with it).
//   pre(dt, me)  before the player's move step: moves platforms (carrying whoever stands on them), wind, boost pads
//   post(dt, me) after it: returns what got you ('bar' | 'laser') or null
import * as THREE from 'three';
import { blockGeometry, surfaceMaterial, surfaceOf } from './build.js';
import { hullBox, OUTLINE_MAT } from './pillars.js';

const OFF = -1e4; // a switched-off collider is parked far below the world

// ---------- models (also exported as GLBs by tools/maps/export_parkour.mjs)

// the chevrons on a boost pad (a texture that scrolls toward where it throws you)
let chevTex = null;
function chevronTexture() {
  if (chevTex) return chevTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
  g.strokeStyle = '#d8ffe6'; g.lineWidth = 12; g.lineJoin = 'miter';
  for (const y of [20, 84]) { g.beginPath(); g.moveTo(8, y + 28); g.lineTo(32, y + 4); g.lineTo(56, y + 28); g.stroke(); }
  chevTex = new THREE.CanvasTexture(c); chevTex.wrapS = chevTex.wrapT = THREE.RepeatWrapping;
  return chevTex;
}
export function makeBoostChevrons(size = 3) {
  const t = chevronTexture().clone(); t.needsUpdate = true; t.repeat.set(1, 1.5);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.8, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x3dff8b }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function makeSweeperBar(R, band) {
  const g = new THREE.Group(), h = band[1] - band[0];
  const bar = new THREE.Mesh(new THREE.BoxGeometry(R * 2, h, 0.3), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x551010, roughness: 0.4 }));
  bar.position.y = (band[0] + band[1]) / 2; bar.castShadow = true; g.add(bar);
  for (let i = -2; i <= 2; i++) if (i) { // white stripes
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, h + 0.02, 0.32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    s.position.set(i * R * 0.4, bar.position.y, 0); g.add(s);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, h + 0.12, 16), new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: 0.6, roughness: 0.35 }));
  hub.position.y = bar.position.y; g.add(hub);
  return g;
}
export function makeLaser(w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xff2440, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const lines = new THREE.Group(); // bright horizontal beams in the curtain
  for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0xffb0bc })); l.position.y = -h / 2 + 0.25 + k * (h - 0.5) / 5; lines.add(l); }
  m.add(lines); m.userData.lines = lines;
  return m;
}

// ---------- runtime

const near = (me, b, pad = 0) => me.pos.x + me.r > b[0] - pad && me.pos.x - me.r < b[3] + pad && me.pos.z + me.r > b[2] - pad && me.pos.z - me.r < b[5] + pad;
const standing = (me, b) => me.onGround && Math.abs(me.pos.y - b[4]) < 0.08 && near(me, b);
const setBox = (col, b) => { col.min[0] = b[0]; col.min[1] = b[1]; col.min[2] = b[2]; col.max[0] = b[3]; col.max[1] = b[4]; col.max[2] = b[5]; };
const offBox = (col) => { col.min[1] = OFF - 1; col.max[1] = OFF; };
export class ParkourLive {
  // hooks: { sound(name) } (optional)
  constructor(map, world, group, hooks = {}) {
    this.map = map; this.world = world; this.hooks = hooks; this.t = 0;
    const L = map.live || {};
    this.group = new THREE.Group(); group.add(this.group);
    const blockMesh = (b) => {
      const c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
      const m = new THREE.Mesh(blockGeometry(map, b, [0, 0, 0]), surfaceMaterial(surfaceOf(map, b[6])));
      m.position.set(...c); m.castShadow = m.receiveShadow = true; this.group.add(m);
      if (map.outlines) { const o = new THREE.Mesh(hullBox(b, map, [0, 0, 0]), OUTLINE_MAT); o.userData.outline = true; m.add(o); m.userData.outlineMesh = o; } // black outline
      return m;
    };
    this.movers = (L.movers || []).map((o) => ({ ...o, home: o.box.slice(), cur: o.box.slice(), mesh: blockMesh(o.box), col: world.add(o.box.slice(0, 3), o.box.slice(3, 6)) }));
    this.crumbles = (L.crumbles || []).map((o) => { const mesh = blockMesh(o.box); return { ...o, mesh, home: mesh.position.clone(), col: world.add(o.box.slice(0, 3), o.box.slice(3, 6)), st: 'idle', st_t: 0 }; });
    this.blinks = (L.blinks || []).map((o) => { const mesh = blockMesh(o.box); mesh.material.transparent = true; return { ...o, mesh, col: world.add(o.box.slice(0, 3), o.box.slice(3, 6)), on: true }; });
    this.sweepers = (L.sweepers || []).map((o) => { const mesh = makeSweeperBar(o.R, o.band); mesh.position.set(o.x, o.y, o.z); this.group.add(mesh); return { ...o, mesh, a: o.ph }; });
    this.lasers = (L.lasers || []).map((o) => {
      const b = o.box, wx = b[3] - b[0], wz = b[5] - b[2], mesh = makeLaser(Math.max(wx, wz), b[4] - b[1]);
      mesh.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); if (wz > wx) mesh.rotation.y = Math.PI / 2;
      this.group.add(mesh); return { ...o, mesh, lit: false };
    });
    this.winds = (L.winds || []).map((o) => {
      const N = 36, b = o.box, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.04, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), N);
      const seeds = Array.from({ length: N }, (_, i) => [Math.abs(Math.sin(i * 12.9898)) % 1, Math.abs(Math.sin(i * 78.233)) % 1, Math.abs(Math.sin(i * 37.719)) % 1]);
      im.frustumCulled = false; this.group.add(im);
      return { ...o, im, seeds, dummy: new THREE.Object3D(), b };
    });
    this.boosts = (L.boosts || []).map((o) => { const mesh = makeBoostChevrons(3); mesh.position.set(o.x, o.y + 0.04, o.z); mesh.rotation.z = Math.atan2(-o.dir[0], -o.dir[2]); this.group.add(mesh); return { ...o, mesh, cool: 0 }; });
  }

  reset() { // back to a checkpoint: crumbled platforms back in place
    for (const c of this.crumbles) { c.st = 'idle'; c.st_t = 0; setBox(c.col, c.box); c.mesh.visible = true; c.mesh.position.copy(c.home); c.mesh.scale.setScalar(1); c.mesh.rotation.set(0, 0, 0); }
  }

  pre(dt, me) {
    const t = (this.t += dt);
    // moving platforms: carry whoever stands on them
    for (const m of this.movers) {
      const off = m.amp * Math.sin(m.w * t + m.ph), h = m.home;
      const nb = [h[0] + m.dir[0] * off, h[1] + m.dir[1] * off, h[2] + m.dir[2] * off, h[3] + m.dir[0] * off, h[4] + m.dir[1] * off, h[5] + m.dir[2] * off];
      const dx = nb[0] - m.cur[0], dy = nb[1] - m.cur[1], dz = nb[2] - m.cur[2];
      if (standing(me, m.cur)) { me.pos.x += dx; me.pos.y += dy; me.pos.z += dz; me.prevPos.x += dx; me.prevPos.y += dy; me.prevPos.z += dz; }
      m.cur = nb; setBox(m.col, nb);
      m.mesh.position.set((nb[0] + nb[3]) / 2, (nb[1] + nb[4]) / 2, (nb[2] + nb[5]) / 2);
    }
    // crumbling platforms: shake once stood on, drop, come back
    for (const c of this.crumbles) {
      c.st_t += dt;
      if (c.st === 'idle' && standing(me, c.box)) { c.st = 'shake'; c.st_t = 0; this.sound('burn'); }
      else if (c.st === 'shake') {
        c.mesh.position.set(c.home.x + (Math.random() - 0.5) * 0.12, c.home.y + (Math.random() - 0.5) * 0.05, c.home.z + (Math.random() - 0.5) * 0.12);
        if (c.st_t > 0.5) { c.st = 'gone'; c.st_t = 0; offBox(c.col); this.sound('brickBreak'); }
      } else if (c.st === 'gone') {
        if (c.st_t < 1.2) { c.mesh.position.y = c.home.y - c.st_t * c.st_t * 9; c.mesh.rotation.x = c.st_t * 0.6; c.mesh.rotation.z = c.st_t * 0.3; }
        else c.mesh.visible = false;
        if (c.st_t > 3 && !near(me, c.box, 0.2)) { c.st = 'back'; c.st_t = 0; setBox(c.col, c.box); c.mesh.visible = true; c.mesh.position.copy(c.home); c.mesh.rotation.set(0, 0, 0); }
      } else if (c.st === 'back') { c.mesh.scale.setScalar(Math.min(1, 0.3 + c.st_t * 3)); if (c.st_t > 0.25) { c.st = 'idle'; c.mesh.scale.setScalar(1); } }
    }
    // blinking platforms: on for `on` s of every `period`, flickering just before they go
    for (const b of this.blinks) {
      const u = (((t + b.ph) % b.period) + b.period) % b.period, on = u < b.on;
      if (on !== b.on_) { b.on_ = on; if (on) setBox(b.col, b.box); else offBox(b.col); }
      const warn = on && u > b.on - 0.5, soon = !on && u > b.period - 0.35;
      b.mesh.material.opacity = on ? (warn && Math.floor(u * 14) % 2 ? 0.35 : 1) : soon ? 0.3 : 0.08;
      b.mesh.material.depthWrite = on;
      if (b.mesh.userData.outlineMesh) b.mesh.userData.outlineMesh.visible = on && b.mesh.material.opacity > 0.5; // (no black ghost when it's gone)
    }
    // crosswinds push you sideways (on the ground and in the air)
    for (const w of this.winds) {
      const b = w.b, p = me.pos;
      if (p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5] && p.y > b[1] && p.y < b[4]) { p.x += w.dir[0] * w.s * dt; p.z += w.dir[2] * w.s * dt; }
      // streaks blowing across
      for (let i = 0; i < w.seeds.length; i++) {
        const [a, c, d] = w.seeds[i], along = ((a + t * w.s * 0.25) % 1);
        const ax = w.dir[0] ? b[0] + (w.dir[0] > 0 ? along : 1 - along) * (b[3] - b[0]) : b[0] + c * (b[3] - b[0]);
        const az = w.dir[2] ? b[2] + (w.dir[2] > 0 ? along : 1 - along) * (b[5] - b[2]) : b[2] + c * (b[5] - b[2]);
        w.dummy.position.set(w.dir[0] ? ax : ax, b[1] + 1 + d * 4, w.dir[0] ? b[2] + c * (b[5] - b[2]) : az);
        w.dummy.rotation.set(0, Math.atan2(w.dir[0], w.dir[2]), 0); w.dummy.updateMatrix();
        w.im.setMatrixAt(i, w.dummy.matrix);
      }
      w.im.instanceMatrix.needsUpdate = true;
    }
    // boost pads
    for (const b of this.boosts) {
      b.cool -= dt; b.mesh.material.map.offset.y = -t * 1.6;
      if (b.cool <= 0 && me.onGround && Math.hypot(me.pos.x - b.x, me.pos.z - b.z) < b.r && Math.abs(me.pos.y - b.y) < 0.35) {
        me.vel.x = b.dir[0] * b.s; me.vel.z = b.dir[2] * b.s; me.launch(b.vy); if (me.sliding) me.endSlide();
        b.cool = 0.5; this.sound('pad');
      }
    }
  }

  // after the move step: spinning bars and lasers. Returns what got you, or null.
  post(dt, me) {
    const t = this.t, p = me.pos;
    let hit = null;
    for (const s of this.sweepers) {
      s.a = s.ph + s.w * t; s.mesh.rotation.y = -s.a;
      const y0 = s.y + s.band[0], y1 = s.y + s.band[1];
      if (p.y < y1 && p.y + me.h > y0) {
        const ux = Math.cos(s.a), uz = Math.sin(s.a), rx = p.x - s.x, rz = p.z - s.z;
        const k = Math.max(-s.R, Math.min(s.R, rx * ux + rz * uz));
        if (Math.hypot(rx - ux * k, rz - uz * k) < me.r + 0.15) hit = 'bar';
      }
    }
    for (const l of this.lasers) {
      const u = (((t + l.ph) % l.period) + l.period) % l.period, on = u < l.on, soon = !on && u > l.period - 0.3;
      if (on && !l.lit && Math.abs(p.x - (l.box[0] + l.box[3]) / 2) + Math.abs(p.z - (l.box[2] + l.box[5]) / 2) < 12) this.sound('zap');
      l.lit = on;
      l.mesh.material.opacity = on ? 0.55 + Math.sin(t * 60) * 0.12 : soon ? 0.2 : 0.04;
      l.mesh.userData.lines.visible = on;
      const b = l.box;
      if (on && p.x + me.r * 0.7 > b[0] && p.x - me.r * 0.7 < b[3] && p.z + me.r * 0.7 > b[2] && p.z - me.r * 0.7 < b[5] && p.y < b[4] && p.y + me.h > b[1]) hit = 'laser';
    }
    return hit;
  }

  sound(n) { if (this.hooks.sound) this.hooks.sound(n); }
}
