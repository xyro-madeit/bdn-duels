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
const inside = (me, b) => near(me, b) && me.pos.y < b[4] - 0.05 && me.pos.y + 1.8 > b[1]; // (their body is in the box)

// Crumbling platforms are tiles: each piece has its own collider, shakes, then drops (so the platform shrinks piece by
// piece), tumbles off in a random direction and splashes into the lava; then they all rise back out of the lava
// together and fade in, snapping into place. Everything is a function of the time since the crumble began, so a
// timed platform does the same thing every cycle.
const SHAKE = 0.3, RISE = 0.5, G = 14;
function seeded(seed) { let s = Math.abs(Math.floor(seed)) % 233280 || 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
class Pieces {
  constructor(live, box, step) {
    const [x0, y0, z0, x1, y1, z1, key] = box, w = x1 - x0, d = z1 - z0, gap = 0.05;
    const nx = Math.max(2, Math.round(w / 1.7)), nz = Math.max(2, Math.round(d / 1.7)), r = seeded(x0 * 131 + z0 * 71 + y1 * 13); // (about 1.6 m tiles)
    this.live = live; this.box = box; this.list = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const b = [x0 + (i * w) / nx + gap / 2, y0, z0 + (j * d) / nz + gap / 2, x0 + ((i + 1) * w) / nx - gap / 2, y1, z0 + ((j + 1) * d) / nz - gap / 2, key];
      const mesh = live.blockMesh(b), a = r() * Math.PI * 2;
      this.list.push({ b, mesh, home: mesh.position.clone(), col: live.world.add(b.slice(0, 3), b.slice(3, 6)), solid: true, splashed: false,
        vx: Math.cos(a) * (1 + r() * 1.6), vz: Math.sin(a) * (1 + r() * 1.6), vy: 0.6 + r() * 1.4, ax: r() - 0.5, az: r() - 0.5, spin: 3 + r() * 5 });
    }
    for (let i = this.list.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [this.list[i], this.list[k]] = [this.list[k], this.list[i]]; } // the order they go in
    this.step = step = step ?? Math.min(0.35, 1.4 / this.list.length); // timed ones: all gone ~1.4 s after the first shakes
    this.lastDrop = SHAKE + (this.list.length - 1) * step;
  }
  // tau: seconds since the crumble began (< 0: whole); rise: seconds into rising back (null: not rising)
  pose(tau, rise, me) {
    const lavaY = this.live.lavaY;
    this.list.forEach((p, k) => {
      const m = p.mesh, mat = m.material, t0 = k * this.step;
      let solid = true, opacity = 1;
      m.rotation.set(0, 0, 0); m.position.copy(p.home); m.visible = true;
      if (rise != null) { // up out of the lava, a little staggered, fading in as they come together
        const u = Math.min(1, Math.max(0, (rise - (k % 4) * 0.04) / (RISE - 0.12))), e = 1 - Math.pow(1 - u, 3);
        m.position.y = lavaY - 1.2 + (p.home.y - lavaY + 1.2) * e; opacity = u; solid = false; p.splashed = false;
      } else if (tau >= t0 && tau < t0 + SHAKE) { // shaking: about to go
        m.position.x += (Math.random() - 0.5) * 0.1; m.position.z += (Math.random() - 0.5) * 0.1; m.rotation.z = (Math.random() - 0.5) * 0.06;
        if (!p.shook) { p.shook = true; this.live.sound('burn'); }
      } else if (tau >= t0 + SHAKE) { // falling: off in its own direction, tumbling, into the lava
        const f = tau - t0 - SHAKE; solid = false;
        if (!p.dropped) { p.dropped = true; this.live.sound('brickBreak'); }
        m.position.set(p.home.x + p.vx * f, p.home.y + p.vy * f - 0.5 * G * f * f, p.home.z + p.vz * f);
        m.rotation.set(p.ax * p.spin * f, 0, p.az * p.spin * f);
        if (m.position.y < lavaY) { if (!p.splashed) { p.splashed = true; this.live.splashAt(m.position.x, m.position.z, 0.5); } m.visible = false; }
      } else { p.shook = p.dropped = false; p.splashed = false; }
      // the collider follows, but a piece never closes up around someone standing in its place
      if (solid && !p.solid && !inside(me, p.b)) { p.solid = true; setBox(p.col, p.b); }
      else if (!solid && p.solid) { p.solid = false; offBox(p.col); }
      const fade = opacity < 1;
      if (mat.transparent !== fade) { mat.transparent = fade; mat.needsUpdate = true; }
      mat.opacity = opacity; mat.depthWrite = opacity > 0.6;
      if (m.userData.outlineMesh) m.userData.outlineMesh.visible = opacity > 0.75;
    });
  }
  whole() { return this.list.every((p) => p.solid); }
}
const setBox = (col, b) => { col.min[0] = b[0]; col.min[1] = b[1]; col.min[2] = b[2]; col.max[0] = b[3]; col.max[1] = b[4]; col.max[2] = b[5]; };
const offBox = (col) => { col.min[1] = OFF - 1; col.max[1] = OFF; };
export class ParkourLive {
  // hooks: { sound(name) } (optional)
  constructor(map, world, group, hooks = {}) {
    this.map = map; this.world = world; this.hooks = hooks; this.t = 0;
    const L = map.live || {};
    this.group = new THREE.Group(); group.add(this.group);
    this.lavaY = map.liquid ? map.liquid.y : -6;
    this.splash = group.userData.splash || null;
    const blockMesh = this.blockMesh = (b) => {
      const c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
      const m = new THREE.Mesh(blockGeometry(map, b, [0, 0, 0]), surfaceMaterial(surfaceOf(map, b[6])));
      m.position.set(...c); m.castShadow = m.receiveShadow = true; this.group.add(m);
      if (map.outlines) { const o = new THREE.Mesh(hullBox(b, map, [0, 0, 0]), OUTLINE_MAT); o.userData.outline = true; m.add(o); m.userData.outlineMesh = o; } // black outline
      return m;
    };
    this.movers = (L.movers || []).map((o) => ({ ...o, home: o.box.slice(), cur: o.box.slice(), mesh: blockMesh(o.box), col: world.add(o.box.slice(0, 3), o.box.slice(3, 6)) }));
    // crumbling (stand on it and it goes) and timed (it goes on a fixed beat) platforms: both break up piece by piece
    this.crumbles = (L.crumbles || []).map((o) => ({ ...o, pc: new Pieces(this, o.box, 0.18), st: 'idle', st_t: 0 }));
    this.blinks = (L.blinks || []).map((o) => ({ ...o, pc: new Pieces(this, o.box) }));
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
    for (const c of this.crumbles) { c.st = 'idle'; c.st_t = 0; c.pc.pose(-1, null, { pos: { x: 1e9, y: 1e9, z: 1e9 }, r: 0 }); }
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
    // crumbling platforms: stand on one and it breaks up piece by piece; 2 s after the last piece it rises back
    for (const c of this.crumbles) {
      c.st_t += dt;
      if (c.st === 'idle') { if (c.pc.list.some((p) => standing(me, p.b))) { c.st = 'go'; c.st_t = 0; } else continue; }
      if (c.st === 'go' && c.st_t > c.pc.lastDrop + 2 && !near(me, c.box, 0.2)) { c.st = 'rise'; c.st_t = 0; }
      if (c.st === 'rise' && c.st_t >= RISE) { c.st = 'idle'; c.st_t = 0; c.pc.pose(-1, null, me); continue; }
      c.pc.pose(c.st === 'go' ? c.st_t : 0, c.st === 'rise' ? c.st_t : null, me);
    }
    // timed platforms: whole for `on` s, then crumble piece by piece, and rise back out of the lava before the next
    // period starts (same order and timing every time, so you can learn it)
    for (const b of this.blinks) {
      const u = (((t + b.ph) % b.period) + b.period) % b.period;
      b.pc.pose(u - b.on, u >= b.period - RISE ? u - (b.period - RISE) : null, me);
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
      s.a = s.ph + s.w * t; s.mesh.rotation.y = -s.a; s.cool = (s.cool || 0) - dt;
      const y0 = s.y + s.band[0], y1 = s.y + s.band[1];
      if (p.y < y1 && p.y + me.h > y0) {
        const ux = Math.cos(s.a), uz = Math.sin(s.a), rx = p.x - s.x, rz = p.z - s.z;
        const k = Math.max(-s.R, Math.min(s.R, rx * ux + rz * uz));
        // hit: flung hard the way the bar is sweeping (and up), instead of eliminated
        if (Math.hypot(rx - ux * k, rz - uz * k) < me.r + 0.15 && !(s.cool > 0)) {
          const sg = Math.sign(k * s.w) || 1, tx = -uz * sg, tz = ux * sg, rl = Math.hypot(rx, rz) || 1;
          me.vel.x = (tx * 0.85 + (rx / rl) * 0.35) * 24; me.vel.z = (tz * 0.85 + (rz / rl) * 0.35) * 24; me.vel.y = Math.max(me.vel.y, 9);
          me.onGround = false; s.cool = 0.35; this.sound('slam');
        }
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
  splashAt(x, z, r) { if (this.splash) this.splash(x, z, r); }
}
