import * as THREE from 'three';
import { buildProjectile } from '../weapons/models.js';

// Everything that flies: crossbow bolts, hand-cannon balls, flares (swept ray each tick),
// and thrown utilities that bounce off the map (frag, flash, smoke, jump pad).
// The game supplies callbacks: hitscan(o,d,range), onHit(proj, hit, point), onExplode(kind, point, def).
const G = 18; // grenade gravity

export class Projectiles {
  constructor(scene, world, cb) {
    this.scene = scene; this.world = world; this.cb = cb;
    this.list = [];
    this.pads = [];
    this.smokes = [];
    // Glows (flying flares/rockets, fire pools) come from a fixed pool of point lights that never leave the scene:
    // adding or removing a light makes three.js recompile every lit material, a big hitch on every shot.
    this.lightPool = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 1); l.userData.busy = false; scene.add(l); this.lightPool.push(l); }
    this.fx = [];
  }

  // extra: { proj: {speed, gravity, model} override, grapple, axe(dmg), spin }
  shoot(def, origin, dir, extra = {}) {
    if (extra.boom) return this.boomerang(def, origin, dir, extra);
    const p = extra.proj || def.proj;
    const color = extra.color ?? p.color; // (a Pulsar skin brings its own orb colour)
    const obj = buildProjectile(p.model, color);
    obj.position.copy(origin);
    this.scene.add(obj);
    const glow = p.model === 'flare' ? this.light(0xff8a2a, 3, 8) : p.model === 'rocket' ? this.light(0xff8a2a, 5, 12) : p.model === 'frost' ? this.light(0x6fd0ff, 3, 9) : p.model === 'orb' ? this.light(color, 2.5, 6) : p.model === 'plasma' ? this.light(0xc8ff4a, 3, 7) : null;
    if (glow) glow.position.copy(origin);
    this.list.push({ type: 'proj', def, obj, pos: origin.clone(), from: origin.clone(), vel: dir.clone().multiplyScalar(p.speed), g: p.gravity, life: 4, ...(p.spin ? { spin: p.spin } : {}), ...extra, color, cfg: p, glow });
  }

  // a free light from the pool (null when all are lit: that glow is skipped); free it with unlight()
  light(color, intensity, distance) {
    const l = this.lightPool.find((x) => !x.userData.busy);
    if (!l) return null;
    l.userData.busy = true; l.color.setHex(color); l.intensity = intensity; l.distance = distance;
    return l;
  }
  unlight(l) { if (l) { l.userData.busy = false; l.intensity = 0; } }

  // Boomerang axe: a big flat-spinning blade that loops out ahead (curving to one side), turns at the far end or on
  // the first wall it meets, then sweeps back to the thrower. Hits each target once. The game supplies
  // boomHome(p) (where it returns to), boomTargets(p), onBoomHit(p, target, point) and onBoomEnd(p).
  boomerang(def, origin, dir, extra = {}) {
    const obj = buildProjectile(extra.model || def.id); // the thrower's skin, if they wear one
    let s = 2.6;
    if (extra.model) { obj.scale.setScalar(1); const r = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).length(); if (r > 0.77) s *= 0.77 / r; } // a bigger skin flies the same size as the axe
    obj.scale.setScalar(s); obj.rotation.order = 'YXZ'; obj.rotation.x = Math.PI / 2; // lies flat, spins about the vertical
    obj.position.copy(origin); this.scene.add(obj);
    const d = dir.clone().normalize();
    const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0));
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    this.list.push({ type: 'boom', def, obj, pos: origin.clone(), origin: origin.clone(), dir: d, side, s: 0, phase: 'out', u: 0, life: 3.6, hit: new Set(), ...extra });
  }

  stepBoom(p, dt) {
    const RANGE = 15, ARC = 3.4, HIT_R = 1.3;
    p.life -= dt;
    const prev = p.pos.clone();
    if (p.phase === 'out') {
      const k = Math.min(1, p.s / RANGE);
      p.s += dt * (36 * (1 - 0.55 * k) + 6);                 // fast off the hand, slowing toward the turn
      p.pos.copy(p.origin).addScaledVector(p.dir, p.s).addScaledVector(p.side, ARC * Math.pow(Math.min(1, p.s / RANGE), 3)); // straight at the crosshair first, curving late
      const step = p.pos.clone().sub(prev), len = step.length();
      const wall = len > 1e-4 && this.world.raycast([prev.x, prev.y, prev.z], [step.x / len, step.y / len, step.z / len], len + 0.25);
      if (wall || p.s >= RANGE) {                               // turn around
        p.phase = 'back'; p.turn = wall ? prev : p.pos.clone(); p.u = 0;
        p.backT = Math.min(0.85, Math.max(0.45, p.turn.distanceTo(this.cb.boomHome(p)) / 30));
        if (wall) p.pos.copy(prev);
      }
    } else {
      p.u = Math.min(1, p.u + dt / p.backT);
      const home = this.cb.boomHome(p), e = Math.pow(p.u, 1.35);
      p.pos.copy(p.turn).lerp(home, e).addScaledVector(p.side, ARC * 0.9 * Math.sin(Math.PI * p.u));
      if (p.u >= 1) { this.cb.onBoomEnd && this.cb.onBoomEnd(p); return true; }
    }
    for (const dm of this.cb.boomTargets(p)) {
      if (p.hit.has(dm)) continue;
      if (Math.hypot(dm.pos.x - p.pos.x, dm.pos.y + 1.1 - p.pos.y, dm.pos.z - p.pos.z) < HIT_R) { p.hit.add(dm); this.cb.onBoomHit(p, dm, p.pos.clone()); }
    }
    p.obj.position.copy(p.pos);
    p.obj.rotation.y += dt * 28;
    if (p.life <= 0) { this.cb.onBoomEnd && this.cb.onBoomEnd(p); return true; }
    return false;
  }

  throw(def, origin, vel, fuse, extra = {}) {
    const obj = buildProjectile(def.id);
    obj.position.copy(origin);
    this.scene.add(obj);
    this.list.push({ type: 'nade', def, obj, pos: origin.clone(), vel, fuse: def.id === 'jumppad' ? 99 : fuse, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0), rest: false, ...extra });
  }

  // drop everything in flight, burning or smoking at once (tools/check resets the range between weapons with it)
  clear() {
    for (const p of this.list) { this.scene.remove(p.obj); this.unlight(p.glow); }
    this.list.length = 0;
    for (const pad of this.pads) pad.life = 0;
    for (const s of this.smokes) s.t = s.life;
    for (const f of this.fires || []) f.t = f.life;
    this.update(0);
    for (const f of this.fx) { this.scene.remove(f.obj); if (f.done) f.done(); }
    this.fx.length = 0;
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.type === 'proj' ? this.stepProj(p, dt) : p.type === 'boom' ? this.stepBoom(p, dt) : this.stepNade(p, dt)) { this.scene.remove(p.obj); this.unlight(p.glow); this.list.splice(i, 1); }
    }
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const pad = this.pads[i]; pad.life -= dt; pad.cool = Math.max(0, pad.cool - dt);
      pad.obj.children[0] && (pad.obj.rotation.y += dt * 1.5);
      if (pad.life <= 0) { this.scene.remove(pad.obj); this.pads.splice(i, 1); }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]; s.t += dt;
      const k = s.t < 0.6 ? s.t / 0.6 : s.t > s.life - 1.5 ? Math.max(0, (s.life - s.t) / 1.5) : 1;
      for (const b of s.blobs) { b.m.scale.setScalar(b.s * (0.4 + 0.6 * Math.min(1, s.t / 0.8))); b.m.material.opacity = (s.own ? 0.08 : 0.92) * k; b.m.position.y += dt * 0.05; }
      if (s.t >= s.life) { for (const b of s.blobs) { this.scene.remove(b.m); b.m.material.dispose(); } this.smokes.splice(i, 1); }
    }
    for (let i = (this.fires || []).length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t += dt;
      const k = Math.min(1, f.t / 0.3) * Math.min(1, (f.life - f.t) / 1.0);
      for (const sp of f.flames) { const u = sp.userData; const fl = 0.75 + Math.sin(f.t * 13 + u.ph) * 0.25; sp.scale.set(u.s * fl * k, u.s * 1.6 * fl * k, 1); sp.position.y = 0.3 + 0.35 * u.s * fl; }
      if (f.light) f.light.intensity = (5 + Math.sin(f.t * 17) * 1.5) * k;
      if (f.t >= f.life) { this.scene.remove(f.obj); this.unlight(f.light); f.flames.forEach((sp) => sp.material.dispose()); this.fires.splice(i, 1); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t += dt; if (f.step(f.t)) { this.scene.remove(f.obj); this.fx.splice(i, 1); } }
  }

  stepProj(p, dt) {
    p.life -= dt;
    p.vel.y -= p.g * dt;
    const step = p.vel.length() * dt;
    const dir = p.vel.clone().normalize();
    const hit = this.cb.hitscan(p.pos, dir, step, p);
    if (hit) {
      const point = p.pos.clone().addScaledVector(dir, hit.t);
      this.cb.onHit(p, hit, point, dir);
      if (p.cfg.orb && !(hit.box && hit.box.barrier)) this.burst(point, p.color ?? 0x3dffd0, p.cfg.splash ? p.cfg.splash.r : 1);
      else if (p.cfg.splash && !(hit.box && hit.box.barrier)) this.explosion(point, p.cfg.splash.color ?? 0xff8a3d, p.cfg.splash.r, p.cfg.splash.core); // (barrier: it just vanishes)
      return true;
    }
    p.pos.addScaledVector(p.vel, dt);
    p.obj.position.copy(p.pos);
    if (p.vis) { // drawn offset (from the hand) that fades into the true path; the streak points along the drawn motion
      p.age = (p.age || 0) + dt;
      const k = Math.exp(-p.age * 22), dk = 22 * k;
      p.obj.position.addScaledVector(p.vis, k);
      if (p.glow) p.glow.position.copy(p.obj.position);
      p.obj.lookAt(p.obj.position.clone().add(p.vel.clone().addScaledVector(p.vis, -dk)));
    } else {
    if (p.glow) p.glow.position.copy(p.pos);
    p.obj.lookAt(p.pos.clone().add(p.vel));
    }
    if (p.cfg.model === 'flare') this.flareTrail(p, dt);
    if (p.cfg.orb) this.orbTrail(p, dt);
    if (p.spin) { p.spinA = (p.spinA || 0) + dt * p.spin; p.obj.rotateX(p.spinA); }
    if (p.life <= 0 && this.cb.onExpire) this.cb.onExpire(p);
    return p.life <= 0;
  }

  // Pulsar orb: the halo shimmers and it sheds small fading motes of its colour
  orbTrail(p, dt) {
    const h = p.obj.userData.halo; p.age2 = (p.age2 || 0) + dt;
    if (h) h.scale.setScalar(1 + 0.18 * Math.sin(p.age2 * 55));
    p.trailT = (p.trailT || 0) - dt;
    if (p.trailT > 0) return;
    p.trailT = 0.025;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex(), color: p.color ?? 0x3dffd0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    sp.position.copy(p.obj.position).add(new THREE.Vector3((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06));
    const sz = 0.12 + Math.random() * 0.06; sp.scale.setScalar(sz); this.scene.add(sp);
    this.fx.push({ obj: sp, t: 0, step: (t) => { const k = t / 0.28; sp.scale.setScalar(sz * (1 - 0.7 * k)); sp.material.opacity = 1 - k; if (k >= 1) sp.material.dispose(); return k >= 1; } });
  }
  dotTex() {
    if (this._dot) return this._dot;
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (this._dot = new THREE.CanvasTexture(c));
  }
  // Pulsar impact: a quick white flash, a coloured shell that swells to the splash radius and fades, a ring of motes
  // thrown outward and a short burst of light
  burst(pos, color, r) {
    const c = new THREE.Color(color), obj = new THREE.Group(); obj.position.copy(pos);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    obj.add(flash, shell);
    const motes = [];
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      motes.push({ sp, v: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(r * (0.5 + Math.random() * 0.5)) });
      obj.add(sp);
    }
    this.scene.add(obj);
    const light = this.light(color, 6, r * 2.5); if (light) light.position.copy(pos);
    const done = () => { this.unlight(light); obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); };
    this.fx.push({ obj, t: 0, done, step: (t) => {
      const k = Math.min(1, t / 0.32);
      flash.scale.setScalar(0.15 + r * 0.3 * Math.sqrt(Math.min(1, t / 0.08))); flash.material.opacity = Math.max(0, 1 - t / 0.12);
      shell.scale.setScalar(0.2 + r * 0.6 * (1 - Math.pow(1 - k, 3))); // (drawn smaller than the real splash: a full-size bubble hides too much) shell.material.opacity = 0.5 * (1 - k);
      if (light) light.intensity = 6 * (1 - k);
      for (const m of motes) { m.sp.position.copy(m.v).multiplyScalar(1 - Math.pow(1 - k, 2)); m.sp.scale.setScalar(0.16 * (1 - k)); m.sp.material.opacity = 1 - k; }
      if (k >= 1) done();
      return k >= 1;
    } });
  }

  // sparks and a thin smoke trail behind a flying flare, so you can see (and dodge) the arc
  flareTrail(p, dt) {
    p.trailT = (p.trailT || 0) - dt;
    if (p.trailT > 0) return;
    p.trailT = 0.03;
    const map = this.flameTex('orange'), smoke = Math.random() < 0.4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial(smoke ? { color: 0x9a9aa6, transparent: true, opacity: 0.35, depthWrite: false } : { map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.copy(p.pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12));
    const sz = smoke ? 0.35 : 0.22, vy = smoke ? 0.5 : 0.8;
    sp.scale.setScalar(sz); sp.userData.y0 = sp.position.y; this.scene.add(sp);
    this.fx.push({ obj: sp, t: 0, step: (t) => { const k = t / (smoke ? 0.9 : 0.35); sp.position.y = sp.userData.y0 + vy * t; sp.scale.setScalar(sz * (1 + (smoke ? 2.2 : 0.2) * k)); sp.material.opacity = (smoke ? 0.35 : 1) * (1 - k); if (k >= 1) { sp.material.dispose(); } return k >= 1; } });
  }

  // sphere (r = 0.08) vs boxes, bounce with restitution; utilities settle, frags keep fusing
  stepNade(p, dt) {
    const r = 0.08;
    p.fuse -= dt;
    if (!p.rest) {
      p.vel.y -= G * dt;
      const n = Math.max(1, Math.ceil(p.vel.length() * dt / 0.05));
      const sdt = dt / n;
      for (let s = 0; s < n; s++) {
        p.pos.addScaledVector(p.vel, sdt);
        if (p.def.impact && !p.ghost && this.cb.hitActor && this.cb.hitActor(p)) { this.detonate(p); this.scene.remove(p.obj); return true; } // molotov: shatters on a direct hit
        for (const b of this.world.near(p.pos.x, p.pos.y, p.pos.z, 1)) {
          if (p.pos.x + r <= b.min[0] || p.pos.x - r >= b.max[0] || p.pos.y + r <= b.min[1] || p.pos.y - r >= b.max[1] || p.pos.z + r <= b.min[2] || p.pos.z - r >= b.max[2]) continue;
          // push out along the axis of least penetration
          const pen = [
            [b.max[0] - (p.pos.x - r), 0, 1], [(p.pos.x + r) - b.min[0], 0, -1],
            [b.max[1] - (p.pos.y - r), 1, 1], [(p.pos.y + r) - b.min[1], 1, -1],
            [b.max[2] - (p.pos.z - r), 2, 1], [(p.pos.z + r) - b.min[2], 2, -1],
          ].sort((a, c) => a[0] - c[0])[0];
          const ax = ['x', 'y', 'z'][pen[1]];
          p.pos[ax] += pen[0] * pen[2];
          if (p.def.id === 'jumppad' && pen[1] === 1 && pen[2] > 0) { this.placePad(p); return true; }
          if (p.def.impact) { p.pos[ax] += 0.02 * pen[2]; this.detonate(p); this.scene.remove(p.obj); return true; } // molotov: shatters on contact
          p.vel[ax] *= -0.38;
          for (const o of ['x', 'y', 'z']) if (o !== ax) p.vel[o] *= 0.72;
          if (pen[1] === 1 && pen[2] > 0 && Math.abs(p.vel.y) < 1.2 && Math.hypot(p.vel.x, p.vel.z) < 0.6) p.rest = true;
          this.cb.onBounce && this.cb.onBounce(p);
        }
      }
      p.obj.rotation.x += p.spin.x * dt; p.obj.rotation.y += p.spin.y * dt;
      if (p.pos.y < this.world.killY) return true;
    }
    p.obj.position.copy(p.pos);
    if (p.fuse <= 0) { this.detonate(p); return true; }
    return false;
  }

  placePad(p) {
    const obj = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0x2ee6c5, emissive: 0x0d7f6c, emissiveIntensity: 0.6 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.08;
    obj.add(base, ring);
    obj.position.copy(p.pos); obj.position.y -= 0.02;
    this.scene.add(obj);
    this.pads.push({ obj, pos: obj.position.clone(), life: p.def.life, cool: 0, launch: p.def.launch });
    this.cb.onExplode && this.cb.onExplode('pad', p.pos, p.def);
  }

  detonate(p) {
    const id = p.def.id;
    if (id === 'frag') this.explosion(p.pos, 0xff8a3d, p.def.radius * 0.5);
    if (id === 'flash') this.explosion(p.pos, 0xffffff, 1.2);
    if (id === 'smoke') { this.makeSmoke(p.pos, p.def, !p.ghost && !(p.owner && p.owner.isBot)); for (const f of this.fires || []) if (f.pos.distanceTo(p.pos) < p.def.radius + f.r * 0.5) f.t = f.life; } // smoke puts fires (flares, molotovs) out
    if (id === 'molotov') this.makeFire(p.pos, p.def, p.owner);
    this.cb.onExplode && this.cb.onExplode(id, p.pos.clone(), p.def, p);
  }

  // Molotov fire pool: flickering flame sprites + a warm light; the game damages anyone standing in it.
  flameTex(kind) {
    this.flameTexs = this.flameTexs || {};
    if (this.flameTexs[kind]) return this.flameTexs[kind];
    const C = { orange: ['255,240,180', '255,150,40', '255,60,0'], red: ['255,225,200', '255,70,50', '200,0,10'], green: ['235,255,215', '90,235,110', '10,150,40'] }[kind];
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 40, 2, 32, 36, 30); gr.addColorStop(0, `rgba(${C[0]},1)`); gr.addColorStop(0.35, `rgba(${C[1]},0.9)`); gr.addColorStop(1, `rgba(${C[2]},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(60, 40, 32, 62); g.quadraticCurveTo(4, 40, 32, 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (this.flameTexs[kind] = t);
  }

  // Fire pool. Molotov: orange, 26 low flames. Flare (opts.flare): a roaring column in the middle, a ring of smaller flames
  // and a glowing outline of the damage radius, all green when the flare is on your side (safe to walk through) and red
  // when it is an enemy's. opts: { flare, friendly, ghost, weapon }.
  makeFire(pos, def, owner, opts = {}) {
    // The pool always sits on the surface below the impact: a wall hit or a mid-air burst drops to the floor
    // (or the ramp / platform that is directly under it).
    const down = this.world.raycast([pos.x, pos.y + 0.3, pos.z], [0, -1, 0], 60);
    const gy = down ? pos.y + 0.3 - down.t + 0.02 : pos.y;
    const obj = new THREE.Group(); obj.position.set(pos.x, Math.round(gy * 10) / 10, pos.z);
    const kind = opts.flare ? (opts.friendly ? 'green' : 'red') : 'orange';
    const map = this.flameTex(kind);
    const flames = [];
    const add = (r, a, s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r); sp.userData = { ph: Math.random() * 10, s };
      obj.add(sp); flames.push(sp);
    };
    if (opts.flare) {
      for (let i = 0; i < 16; i++) add(Math.sqrt(Math.random()) * def.radius * 0.92, Math.random() * Math.PI * 2, 0.4 + Math.random() * 0.5);
      for (let i = 0; i < 9; i++) add(Math.random() * 0.35, Math.random() * Math.PI * 2, 1.3 + Math.random() * 1.0); // the column
      const col = opts.friendly ? 0x55ff88 : 0xff3322;
      const ring = new THREE.Mesh(new THREE.RingGeometry(def.radius - 0.14, def.radius, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; obj.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(def.radius, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; obj.add(disc);
    } else for (let i = 0; i < 26; i++) add(Math.sqrt(Math.random()) * def.radius * 0.9, Math.random() * Math.PI * 2, 0.5 + Math.random() * 0.6);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(opts.flare ? def.radius * 0.5 : def.radius, 24), new THREE.MeshBasicMaterial({ color: 0x1a0d06, transparent: true, opacity: 0.55, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.03; obj.add(scorch);
    const light = this.light(opts.flare ? (opts.friendly ? 0x55ff88 : 0xff4422) : 0xff7a1a, opts.flare ? 8 : 6, def.radius * 4);
    if (light) light.position.set(obj.position.x, obj.position.y + 0.8, obj.position.z);
    this.scene.add(obj);
    const f = { obj, flames, light, pos: obj.position.clone(), r: def.radius, life: def.life, t: 0, def, owner, tick: 0, flare: !!opts.flare, friendly: !!opts.friendly, ghost: !!opts.ghost, weapon: opts.weapon };
    (this.fires = this.fires || []).push(f);
    return f;
  }
  fireAt(p) { return (this.fires || []).find((f) => f.t < f.life && Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < f.r && Math.abs(p.y - f.pos.y) < 1.6); }

  // own = thrown by you: you see only a faint haze (to know where it is), never a wall of smoke on your own screen
  makeSmoke(pos, def, own = false) {
    const blobs = [];
    for (let i = 0; i < 26; i++) {
      const s = 1.2 + Math.random() * 1.2;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xe9e6f2, roughness: 1, transparent: true, opacity: 0, depthWrite: false, flatShading: true }));
      const a = Math.random() * Math.PI * 2, r = Math.random() * def.radius * 0.8;
      m.position.set(pos.x + Math.cos(a) * r, pos.y + 0.6 + Math.random() * 2.2, pos.z + Math.sin(a) * r);
      this.scene.add(m);
      blobs.push({ m, s });
    }
    this.smokes.push({ pos: pos.clone(), r: def.radius, t: 0, life: def.life, blobs, own });
  }

  // Explosion flash: a quick fireball that grows and fades. (`core` is accepted but unused: the old transparent blast
  // dome that showed the radius was removed.)
  explosion(pos, color, radius, core = 0) { // eslint-disable-line no-unused-vars
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.copy(pos);
    this.scene.add(m);
    this.fx.push({ obj: m, t: 0, step: (t) => { const k = t / 0.35; m.scale.setScalar(0.2 + radius * Math.sqrt(k)); m.material.opacity = 0.9 * (1 - k); if (k >= 1) { m.geometry.dispose(); m.material.dispose(); } return k >= 1; } });
  }

  // jump pads: returns the pad the feet are standing on (and ready), else null
  padAt(pos) {
    for (const pad of this.pads) if (pad.cool <= 0 && Math.hypot(pos.x - pad.pos.x, pos.z - pad.pos.z) < 0.9 && Math.abs(pos.y - pad.pos.y) < 0.4) return pad;
    return null;
  }

  // is the segment a->b inside any smoke cloud? (for bots later)
  smokeBlocks(a, b) {
    for (const s of this.smokes) {
      if (s.t < 0.5 || s.t > s.life - 1) continue;
      const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, s.pos.clone().sub(a).dot(ab) / ab.lengthSq()));
      if (a.clone().addScaledVector(ab, t).distanceTo(s.pos) < s.r) return true;
    }
    return false;
  }
}
