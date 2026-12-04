import * as THREE from 'three';

// Trowel brick walls, modelled on the Rivals Trowel:
//  - Right-click builds a stepped pyramid of 25 bricks (rows of 7, 6, 5, 4, 3) that rises row by row.
//  - Every brick is a real collider (blocks movement, hitscan, projectiles and blast line-of-sight),
//    has its own health and lasts `life` seconds. A player owns at most `max` bricks (oldest go first),
//    so with the default 25 a new wall replaces the old one.
//  - Hitting your own wall with the Trowel blows its bricks upward; they tumble for a moment, then
//    freeze in mid-air and turn grey, hanging there as platforms. Anyone standing at the wall when it
//    goes up is thrown high (the "trowel boost"; the launch itself is applied by main.js).
// Launch scatter uses a random generator seeded from the wall id, so both clients see the same bricks.
const W = 1.1, H = 0.75, T = 0.8;    // brick size: along the wall, height, thickness
const ROWS = [7, 6, 5, 4, 3];
const HP = 45;
const GRAV = 27;
const PALETTE = [0x2fe04a, 0x3b3df0, 0x7a2ff0, 0x16c7e0, 0xff8a1f, 0xff3d8a];
const GREY = new THREE.Color(0x9a9ca3);

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const baseId = (id) => id.replace(/^r/, ''); // the other client prefixes ids with 'r'

export class Bricks {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    this.list = [];
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.walls = 0;
    this.launches = {};          // wall id -> times launched (keeps the seeded scatter in step)
    this.isFree = null;          // (min, max) => true if no player stands in that box (set by main.js)
    this.onBreak = null;
  }

  // Where a wall would go for someone at `origin` aiming along `dir` (reach in metres). Returns { c, ax } or null.
  spot(origin, dir, reach) {
    const w = this.world.raycast([origin.x, origin.y, origin.z], [dir.x, dir.y, dir.z], reach);
    const p = origin.clone().addScaledVector(dir, w ? w.t : reach);
    if (w && Math.abs(w.normal[1]) < 0.5) p.add(new THREE.Vector3(w.normal[0], 0, w.normal[2]).multiplyScalar(T)); // on a wall: in front of it
    const down = this.world.raycast([p.x, p.y + 0.3, p.z], [0, -1, 0], 30);
    if (!down) return null;
    p.y = p.y + 0.3 - down.t;
    const flat = new THREE.Vector3(dir.x, 0, dir.z);
    return { c: p, ax: Math.abs(flat.x) > Math.abs(flat.z) ? 'x' : 'z' }; // the wall faces back toward the builder
  }

  // Build a wall; `id` names it so the other client can mirror it. Returns what the network message needs.
  build(spotOrNull, owner, { life = 30, max = 25, mine = true, id, hue } = {}) {
    const s = spotOrNull; if (!s) return null;
    const wid = id || `${mine ? 'm' : 't'}${++this.walls}`;
    const rand = rng(hash(baseId(wid)));
    const hueIdx = hue ?? Math.floor(Math.random() * PALETTE.length);
    const baseCol = new THREE.Color(PALETTE[hueIdx % PALETTE.length]);
    let i = 0;
    ROWS.forEach((n, r) => {
      for (let k = 0; k < n; k++, i++) {
        const off = (k - (n - 1) / 2) * W;
        const cx = s.ax === 'x' ? s.c.x : s.c.x + off, cz = s.ax === 'x' ? s.c.z + off : s.c.z;
        const hx = (s.ax === 'x' ? T : W) / 2, hz = (s.ax === 'x' ? W : T) / 2, y0 = s.c.y + r * H;
        const col = baseCol.clone().offsetHSL((rand() - 0.5) * 0.06, (rand() - 0.5) * 0.15, (rand() - 0.5) * 0.12 - 0.06);
        const mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.8, metalness: 0 }));
        mesh.scale.set(hx * 2 - 0.02, H - 0.02, hz * 2 - 0.02);
        mesh.position.set(cx, y0 + H / 2, cz);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.visible = false;
        this.scene.add(mesh);
        const b = {
          box: null, aabb: { min: [cx - hx, y0, cz - hz], max: [cx + hx, y0 + H - 0.01, cz + hz] }, mesh, hp: HP, owner, mine,
          t: life, wall: wid, i, row: r, off, ax: s.ax, ground: s.c.y, col, state: 'rise', delay: r * 0.09 + k * 0.012, riseT: 0,
          vel: new THREE.Vector3(), spin: new THREE.Vector3(), freezeIn: 0, greyT: 0,
        };
        this.list.push(b);
      }
    });
    // per-owner cap: remove the oldest
    const own = this.list.filter((b) => b.owner === owner);
    for (let j = 0; j < own.length - max; j++) this.remove(own[j], true);
    return { c: [s.c.x, s.c.y, s.c.z], ax: s.ax, id: wid, hue: hueIdx };
  }

  find(wall, i) { return this.list.find((b) => b.wall === wall && b.i === i); }

  // make a brick solid with its current box (waits while a player stands inside it)
  solidify(b, min, max) {
    if (this.isFree && !this.isFree(min, max)) { b.pending = { min, max }; return; }
    b.pending = null;
    b.box = this.world.add(min, max, { temp: true, brick: true, brickRef: b });
  }
  unsolid(b) {
    b.pending = null;
    if (!b.box) return;
    const j = this.world.boxes.indexOf(b.box); if (j >= 0) this.world.boxes.splice(j, 1);
    b.box = null;
  }

  // damage a brick by its collider; null if that collider isn't a brick
  hit(box, dmg) {
    const b = box && box.brickRef; if (!b) return null;
    b.hp -= dmg;
    if (b.hp <= 0) { this.remove(b); return { b, broke: true }; }
    return { b, broke: false };
  }

  // Trowel hit on your own wall: every brick of that wall blows upward, tumbles, then freezes in the air.
  // Returns the wall's footprint before the launch ({ min, max }) so main.js can boost whoever stood there.
  launchWall(b) {
    const wall = this.list.filter((o) => o.wall === b.wall);
    if (!wall.length) return null;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const o of wall) {
      const bb = o.box || o.pending || o.aabb;
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], bb.min[k]); max[k] = Math.max(max[k], bb.max[k]); }
    }
    const n = (this.launches[baseId(b.wall)] = (this.launches[baseId(b.wall)] || 0) + 1);
    const rand = rng(hash(baseId(b.wall)) ^ Math.imul(n, 0x9e3779b1));
    for (const o of wall) {
      this.unsolid(o);
      if (o.state === 'rise') { o.mesh.visible = true; o.mesh.scale.y = H - 0.02; }
      o.state = 'fly';
      const along = o.off * (0.9 + rand() * 0.6) + (rand() - 0.5) * 1.2;   // spread out sideways
      const across = (rand() - 0.5) * 3;
      o.vel.set(o.ax === 'x' ? across : along, 8 + rand() * 5 + o.row * 1.6, o.ax === 'x' ? along : across);
      o.spin.set((rand() - 0.5) * 7, (rand() - 0.5) * 7, (rand() - 0.5) * 7);
      o.freezeIn = 0.3 + rand() * 0.18;
      o.col.copy(o.mesh.material.color);
    }
    return { min, max };
  }

  remove(b, quiet = false) {
    const i = this.list.indexOf(b); if (i < 0) return;
    this.list.splice(i, 1);
    this.unsolid(b);
    this.scene.remove(b.mesh); b.mesh.material.dispose();
    if (!quiet && this.onBreak) this.onBreak(b);
  }
  clear() { for (const b of this.list.slice()) this.remove(b, true); this.launches = {}; }

  // bricks within r of a point (blasts damage them)
  near(p, r) { return this.list.filter((b) => b.box && b.mesh.position.distanceTo(p) < r); }

  update(dt) {
    for (const b of this.list.slice()) {
      b.t -= dt;
      if (b.t <= 0) { this.remove(b, true); continue; }
      const m = b.mesh;
      if (b.state === 'rise') {
        if ((b.delay -= dt) > 0) continue;
        m.visible = true;
        b.riseT = Math.min(1, b.riseT + dt / 0.14);
        const e = 1 - (1 - b.riseT) ** 3;
        m.scale.y = Math.max(0.02, (H - 0.02) * e);
        m.position.y = b.aabb.min[1] + (H - 0.01) * e / 2;
        if (b.riseT >= 1) { b.state = 'solid'; this.solidify(b, b.aabb.min, b.aabb.max); }
      } else if (b.state === 'fly') {
        b.vel.y -= GRAV * dt;
        m.position.addScaledVector(b.vel, dt);
        m.rotation.x += b.spin.x * dt; m.rotation.y += b.spin.y * dt; m.rotation.z += b.spin.z * dt;
        if (m.position.y < b.ground + 0.4) { m.position.y = b.ground + 0.4; b.freezeIn = 0; }
        if ((b.freezeIn -= dt) <= 0) {
          b.state = 'frozen'; b.greyT = 0;
          // collider: the rotated brick's bounds, pulled in a little so tilted corners don't snag
          m.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.42);
          this.solidify(b, [c.x - h.x, c.y - h.y, c.z - h.z], [c.x + h.x, c.y + h.y, c.z + h.z]);
        }
      } else if (b.state === 'frozen' && b.greyT < 1) {
        b.greyT = Math.min(1, b.greyT + dt / 0.25);
        m.material.color.copy(b.col).lerp(GREY, b.greyT); m.material.emissive.copy(m.material.color); m.material.emissiveIntensity = 0.3 * (1 - b.greyT) + 0.05;
      }
      if (b.pending) this.solidify(b, b.pending.min, b.pending.max);
      if (b.t < 1) m.scale.setScalar(1).multiply(new THREE.Vector3(...(b.ax === 'x' ? [T, H, W] : [W, H, T]))).multiplyScalar(Math.max(0.05, b.t));
    }
  }
}
