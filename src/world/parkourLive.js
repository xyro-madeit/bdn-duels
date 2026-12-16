// Parkour's moving parts (the map's `live` lists from parkour.js): platforms that slide, ride or lift, platforms that
// crumble or blink, spinning bars, laser gates, crosswinds, boost pads and the lava creatures. Each level gets a fresh
// ParkourLive (the meshes go in the map's group, so they're cleared with it).
//   pre(dt, me)  before the player's move step: moves platforms (carrying whoever stands on them), wind, boost pads
//   post(dt, me) after it: returns what got you ('bar' | 'laser' | 'burn') or null
//   targets()    the lava creatures you can shoot (actor-like: hitboxes, damage, ...)
import * as THREE from 'three';
import { blockGeometry, surfaceMaterial, surfaceOf } from './build.js';

const OFF = -1e4; // a switched-off collider is parked far below the world
const LAVA_Y = 0.5;

// ---------- models (also exported as GLBs by tools/maps/export_parkour.mjs)

const crustMat = () => new THREE.MeshStandardMaterial({ color: 0x2a140e, roughness: 0.85, flatShading: true });
// A lava creature: a molten blob with a cracked crust, glowing eyes and (spitter) a mouth that glows when it fires.
export function makeLavaCreature(kind = 'leaper') {
  const g = new THREE.Group(), big = kind === 'spitter';
  const R = big ? 0.85 : 0.62;
  const geo = new THREE.IcosahedronGeometry(R, 2), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { // molten: hot cracks of yellow through orange
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), n = Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 7.7 - y * 3.1);
    const hot = n > 0.35 ? 1 : 0.55 + n * 0.3;
    col[i * 3] = 1; col[i * 3 + 1] = 0.25 + 0.55 * hot * hot; col[i * 3 + 2] = 0.05 * hot;
    const k = 1 + n * 0.06; pos.setXYZ(i, x * k, y * k * (big ? 1.25 : 0.92), z * k);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff4a0a, emissiveIntensity: 0.9, roughness: 0.5, flatShading: true }));
  body.name = 'body'; g.add(body);
  // crust plates
  const cm = crustMat();
  for (let i = 0; i < (big ? 9 : 6); i++) {
    const a = i * 2.39996, y = (i / (big ? 9 : 6)) * 1.6 - 0.5, rr = Math.sqrt(Math.max(0, 1 - y * y));
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 0.38, 0), cm);
    p.position.set(Math.cos(a) * rr * R * 0.92, y * R * (big ? 1.2 : 0.9), Math.sin(a) * rr * R * 0.92);
    p.scale.set(1, 0.45, 1); p.lookAt(p.position.clone().multiplyScalar(2)); p.rotateX(Math.PI / 2);
    if (p.position.z < -R * 0.45 && Math.abs(p.position.y) < R * 0.5) continue; // keep the face clear
    g.add(p);
  }
  // spikes along the back (leapers) / a crown of horns (spitters)
  for (let i = 0; i < (big ? 4 : 3); i++) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 5), cm);
    if (big) { const a = -0.9 + i * 0.6; s.position.set(Math.sin(a) * R * 0.6, R * 1.12, Math.cos(a) * R * 0.25); s.rotation.z = -a * 0.6; }
    else { s.position.set(0, R * 0.82 - i * 0.12, 0.08 + i * 0.26); s.rotation.x = 0.5 + i * 0.35; }
    g.add(s);
  }
  // eyes (they look down -z)
  const white = new THREE.MeshBasicMaterial({ color: 0xfff3b0 }), pupil = new THREE.MeshBasicMaterial({ color: 0x140500 });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.16 : 0.13, 10, 8), white);
    e.position.set(sx * R * 0.36, R * (big ? 0.42 : 0.22), -R * 0.86); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.08 : 0.065, 8, 6), pupil);
    p.position.set(0, -0.01, -(big ? 0.12 : 0.1)); e.add(p);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.08), cm); // angry brows
    brow.position.set(sx * R * 0.34, R * (big ? 0.62 : 0.4), -R * 0.84); brow.rotation.z = sx * 0.45; g.add(brow);
  }
  if (big) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd040 }));
    m.name = 'mouth'; m.scale.set(1.2, 0.7, 0.5); m.position.set(0, -R * 0.12, -R * 0.95); g.add(m);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.R = R;
  return g;
}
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
// distance from point p to the player's body box
function boxDist(me, x, y, z) {
  const dx = Math.max(me.pos.x - me.r - x, 0, x - me.pos.x - me.r), dy = Math.max(me.pos.y - y, 0, y - me.pos.y - me.h), dz = Math.max(me.pos.z - me.r - z, 0, z - me.pos.z - me.r);
  return Math.hypot(dx, dy, dz);
}

export class ParkourLive {
  // hooks: { sound(name), splash(pos) } (optional)
  constructor(map, world, group, hooks = {}) {
    this.map = map; this.world = world; this.hooks = hooks; this.t = 0;
    const L = map.live || {};
    this.group = new THREE.Group(); group.add(this.group);
    const blockMesh = (b) => {
      const c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
      const m = new THREE.Mesh(blockGeometry(map, b, [0, 0, 0]), surfaceMaterial(surfaceOf(map, b[6])));
      m.position.set(...c); m.castShadow = m.receiveShadow = true; this.group.add(m);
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
    this.enemies = (L.enemies || []).map((o) => this.makeEnemy(o));
    this.balls = [];
    this.ballGeo = new THREE.IcosahedronGeometry(0.32, 1); this.ballMat = new THREE.MeshBasicMaterial({ color: 0xffa020 });
    this.ringGeo = new THREE.RingGeometry(0.5, 0.75, 24); this.ringGeo.rotateX(-Math.PI / 2);
  }

  makeEnemy(o) {
    const model = makeLavaCreature(o.kind); this.group.add(model);
    const ring = new THREE.Mesh(this.ringGeo || (this.ringGeo = new THREE.RingGeometry(0.5, 0.75, 24).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0, depthWrite: false }));
    this.group.add(ring);
    const R = model.userData.R;
    const e = {
      ...o, isLava: true, model, ring, R, alive: true, hp: o.kind === 'spitter' ? 60 : 35, maxHp: o.kind === 'spitter' ? 60 : 35, deadT: 0, yaw: 0, up: 0, fireT: o.ph || 0,
      c: new THREE.Vector3(), pos: new THREE.Vector3(), out: false,
      hitboxes() { const c = this.c, r = this.R * 0.95; return [{ part: 'body', min: [c.x - r, c.y - r, c.z - r], max: [c.x + r, c.y + r * 1.2, c.z + r] }]; },
      damage(n) { if (!this.alive) return false; this.hp -= n; if (this.hp <= 0) { this.alive = false; this.deadT = this.kind === 'spitter' ? 6 : 3; return true; } return false; },
      knock() {}, launch() {}, burn() {}, mark() {}, chill() {}, freeze() {},
    };
    return e;
  }

  reset() { // back to a checkpoint: platforms back in place, fireballs gone, creatures alive
    for (const c of this.crumbles) { c.st = 'idle'; c.st_t = 0; setBox(c.col, c.box); c.mesh.visible = true; c.mesh.position.copy(c.home); c.mesh.scale.setScalar(1); c.mesh.rotation.set(0, 0, 0); }
    for (const b of this.balls) this.group.remove(b.mesh);
    this.balls.length = 0;
    for (const e of this.enemies) { e.alive = true; e.hp = e.maxHp; e.deadT = 0; }
  }

  targets() { return this.enemies.filter((e) => e.alive && e.out); }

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

  // after the move step: spinning bars, lasers, creatures and fireballs. Returns what got you, or null.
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
    // lava creatures
    for (const e of this.enemies) {
      if (!e.alive) { e.deadT -= dt; e.out = false; e.model.visible = false; e.ring.material.opacity = 0; if (e.deadT <= 0) { e.alive = true; e.hp = e.maxHp; } continue; }
      if (e.kind === 'leaper') this.leaper(e, t, me); else this.spitter(e, dt, me);
      e.pos.set(e.c.x, e.c.y - 1.1, e.c.z); // (shots number at chest height = the blob's middle)
      if (e.out && boxDist(me, e.c.x, e.c.y, e.c.z) < e.R * 0.85) hit = 'burn';
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i]; b.t += dt;
      const step = b.v.clone().multiplyScalar(dt), len = step.length();
      const w = this.world.raycast([b.p.x, b.p.y, b.p.z], [step.x / len, step.y / len, step.z / len], len);
      b.p.add(step); b.v.y -= 4 * dt; b.mesh.position.copy(b.p); b.mesh.rotation.x += dt * 8;
      if (boxDist(me, b.p.x, b.p.y, b.p.z) < 0.35) { hit = 'burn'; b.t = 99; }
      if (w || b.t > 3.5 || b.p.y < LAVA_Y) { this.group.remove(b.mesh); this.balls.splice(i, 1); }
    }
    return hit;
  }

  // leapers: wait under the lava (bubbling where they'll come up), then arc across the gap, back and forth
  leaper(e, t, me) {
    const k0 = (t + e.ph) / e.period, cyc = Math.floor(k0), u = (k0 - cyc) * e.period;
    const [A, B] = cyc % 2 ? [e.to, e.from] : [e.from, e.to];
    if (u < e.air) {
      const k = u / e.air, y = LAVA_Y - 0.3 + (e.apex - LAVA_Y + 0.3) * 4 * k * (1 - k);
      e.c.set(A[0] + (B[0] - A[0]) * k, y, A[1] + (B[1] - A[1]) * k);
      e.out = y > LAVA_Y - 0.2;
      e.model.visible = true; e.model.position.copy(e.c);
      e.model.rotation.set((k - 0.5) * 1.4, Math.atan2(-(B[0] - A[0]), -(B[1] - A[1])), 0, 'YXZ');
      const sq = 1 + Math.sin(k * Math.PI) * 0.15; e.model.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      if (u < 0.12 || u > e.air - 0.12) this.splash(e, u < 0.12 ? A : B, 1);
      else e.ring.material.opacity *= 0.9;
    } else {
      e.out = false; e.model.visible = false;
      const warn = e.period - u; // bubbling ring where it'll come up next
      const C = cyc % 2 ? e.from : e.to;
      if (warn < 0.7) this.splash(e, C, 0.4 + 0.6 * (1 - warn / 0.7) * (0.6 + 0.4 * Math.sin(t * 30)));
      else e.ring.material.opacity *= 0.9;
    }
  }
  splash(e, P, a) { e.ring.position.set(P[0], LAVA_Y + 0.05, P[1]); e.ring.material.opacity = a; e.ring.scale.setScalar(1 + (1 - a) * 1.5); }

  // spitters: rise out of the lava when you're near and lob fireballs at you
  spitter(e, dt, me) {
    const dx = me.pos.x - e.x, dz = me.pos.z - e.z, d = Math.hypot(dx, dz), want = d < 24 && me.pos.y > LAVA_Y + 1;
    e.up = Math.max(0, Math.min(1, e.up + (want ? dt : -dt) * 1.6));
    e.out = e.up > 0.3;
    e.c.set(e.x, LAVA_Y - 0.9 + e.up * 1.9 + Math.sin(this.t * 2.2) * 0.08 * e.up, e.z);
    e.model.visible = e.up > 0.02; e.model.position.copy(e.c);
    e.model.rotation.set(0, Math.atan2(-dx, -dz), 0);
    if (e.up > 0 && e.up < 1) this.splash(e, [e.x, e.z], 0.6 * (1 - e.up)); else e.ring.material.opacity *= 0.9;
    const mouth = e.model.getObjectByName('mouth');
    if (e.up >= 1) {
      e.fireT -= dt;
      if (mouth) mouth.scale.y = 0.7 + Math.max(0, 0.4 - e.fireT) * 2.5;
      if (e.fireT <= 0) {
        e.fireT = e.period;
        const from = e.c.clone().add(new THREE.Vector3(0, 0.1, 0)), aim = new THREE.Vector3(me.pos.x + me.vel.x * 0.35, me.pos.y + 1.0, me.pos.z + me.vel.z * 0.35);
        const v = aim.sub(from), fl = Math.hypot(v.x, v.z), T = Math.max(0.6, fl / 12);
        v.set(v.x / T, v.y / T + 2 * T, v.z / T); // a slight lob (fireballs fall at 4 m/s²)
        const mesh = new THREE.Mesh(this.ballGeo, this.ballMat); mesh.position.copy(from); this.group.add(mesh);
        this.balls.push({ p: from, v, t: 0, mesh });
        this.sound('ignite');
      }
    } else e.fireT = Math.max(e.fireT, 0.8);
  }
  sound(n) { if (this.hooks.sound) this.hooks.sound(n); }
}
