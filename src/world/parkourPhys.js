// The physics side of parkour's newer mechanics (levels 301 on): no meshes here, so tools can run it headless.
// parkourLive.js owns one PkMech per level, draws everything and calls pre() before the player's move step.
//   ice floors and ice shoes · conveyor belts · slime blocks · slanted launch pads · wall hops · low-gravity zones ·
//   boost rings · ziplines · pressure plates and shoot-targets that switch ghost platforms on for a few seconds
// Every list holds plain data from parkour.js (boxes are [x0, y0, z0, x1, y1, z1, key]).

export const ICE = { speed: 1.35, grip: 0.28 };       // ice floors: you slide about
export const SHOES = { speed: 1.8, grip: 0.1, drag: 0.6 }; // ice shoes: 80% faster and far slipperier than an ice floor; drag slows you a bit on the ground
export const KICK = { out: 7.5, up: 10.5, keep: 0.9, slide: -2.5, reach: 0.32, buf: 0.15, lock: 0.22 }; // wall hop
export const SLIME = { vy: 13.1, big: 16.4 };          // bounce (~3.2 m up), holding jump bounces higher (~5 m)
export const ZIP = { hang: 2.05, reach: 1.2, accel: 9, max: 17, min: 5 }; // reach: how close to the line E grabs it
const OFF = -1e4;

const near = (me, b, pad = 0) => me.pos.x + me.r > b[0] - pad && me.pos.x - me.r < b[3] + pad && me.pos.z + me.r > b[2] - pad && me.pos.z - me.r < b[5] + pad;
const standing = (me, b) => me.onGround && Math.abs(me.pos.y - b[4]) < 0.08 && near(me, b);
const setBox = (col, b) => { col.min[0] = b[0]; col.min[1] = b[1]; col.min[2] = b[2]; col.max[0] = b[3]; col.max[1] = b[4]; col.max[2] = b[5]; };
const offBox = (col) => { col.min[1] = OFF - 1; col.max[1] = OFF; };

export class PkMech {
  // L: the map's live lists; world: the collision world; hooks: { sound(name), toast(text) }
  constructor(L, world, hooks = {}) {
    this.L = L; this.world = world; this.hooks = hooks; this.t = 0;
    this.gear = null; this.kickFrom = null; this.kickBuf = 0; this.zip = null; this.zipNear = null; this.zipCool = 0; this.belt = null; this.slimeCool = 0;
    this.on = {}; // switch id -> seconds left
    this.ghosts = (L.ghosts || []).map((o) => { const col = world.add(o.box.slice(0, 3), o.box.slice(3, 6)); offBox(col); return { ...o, col, solid: false }; });
    // shoot-targets: a thin box on a wall that bullets hit (main.js checks hit.box.pkTarget)
    this.targets = (L.targets || []).map((o) => { const t = { ...o, hitT: 0 }; t.col = world.add(o.box.slice(0, 3), o.box.slice(3, 6), { pkTarget: t }); return t; });
    this.rideFn = (dt, c) => this.ride(dt, c);
  }
  reset(gear = null) {
    this.gear = gear; this.zone = null; this.on = {}; this.zip = null; this.zipCool = 0; this.belt = null; this.kickFrom = null; this.kickBuf = 0;
    for (const g of this.ghosts) if (g.solid) { g.solid = false; offBox(g.col); }
    for (const t of this.targets) t.hitT = 0;
  }
  sound(n) { if (this.hooks.sound) this.hooks.sound(n); }
  toast(s) { if (this.hooks.toast) this.hooks.toast(s); }
  trigger(id, dur) { const was = (this.on[id] || 0) > 0; this.on[id] = Math.max(this.on[id] || 0, dur); return !was; }
  shoot(t) { if (this.trigger(t.id, t.dur)) this.sound('hit'); t.hitT = t.dur; }

  // before the move step. cmd is the step's input (a wall hop eats its jump press)
  pre(dt, me, cmd) {
    const L = this.L, t = (this.t += dt), p = me.pos;
    this._mv = me;
    me.grip = 1; me.surfMul = 1;
    // gear pads: ice shoes on (or off)
    for (const g of L.gear || []) if (me.onGround && Math.hypot(p.x - g.x, p.z - g.z) < g.r && Math.abs(p.y - g.y) < 0.6 && this.gear !== g.gear) {
      this.gear = g.gear; this.sound('pad'); this.toast(g.gear === 'ice' ? 'ICE SHOES ON' : 'ICE SHOES OFF');
    }
    for (const b of L.ice || []) if (standing(me, b.box)) me.grip = ICE.grip;
    if (this.gear === 'ice') {
      me.surfMul = SHOES.speed; me.grip = SHOES.grip;
      if (me.onGround) { const k = Math.exp(-SHOES.drag * dt); me.vel.x *= k; me.vel.z *= k; }
    }
    // conveyor belts: carry whoever stands on them, and a jump off one keeps the belt's speed
    let belt = null;
    for (const b of L.belts || []) if (standing(me, b.box)) { belt = b; p.x += b.dir[0] * b.s * dt; p.z += b.dir[2] * b.s * dt; me.prevPos.x += b.dir[0] * b.s * dt; me.prevPos.z += b.dir[2] * b.s * dt; }
    if (belt) this.belt = belt;
    else if (this.belt && !me.onGround) { // (only a belt running your way flings you: side and backward belts don't)
      const B = this.belt, h = Math.hypot(me.vel.x, me.vel.z);
      if (h > 1 && (me.vel.x * B.dir[0] + me.vel.z * B.dir[2]) / h > 0.7) { me.vel.x += B.dir[0] * B.s; me.vel.z += B.dir[2] * B.s; }
      this.belt = null;
    }
    else this.belt = null;
    // slime: bounce straight back up, keeping your speed; hold jump to bounce higher, hold crouch to stop on it
    this.slimeCool -= dt;
    for (const b of L.slime || []) if (standing(me, b.box) && this.slimeCool <= 0 && !cmd.crouchHeld) {
      me.launch(cmd.jumpHeld ? SLIME.big : SLIME.vy); if (me.sliding) me.endSlide(); cmd.jumpPressed = false; this.slimeCool = 0.15; this.sound('bounce'); break;
    }
    // slanted launch pads: thrown up and out in the pad's direction
    for (const b of L.launchers || []) {
      b.cool = (b.cool || 0) - dt;
      if (b.cool <= 0 && me.onGround && Math.hypot(p.x - b.x, p.z - b.z) < b.r && Math.abs(p.y - b.y) < 0.35) {
        // (a short knock: your keys can't steer it straight for the first moment, so the slant decides where you go)
        me.knock(b.dir[0] * b.s, b.vy, b.dir[2] * b.s, b.lock ?? 0.35); me.airTime = 1; me.jumpBuf = 0; cmd.jumpPressed = false;
        b.cool = 0.5; this.sound('pad'); if (this.hooks.launched) this.hooks.launched(b);
      }
    }
    // low gravity
    let inZone = null;
    for (const z of L.zones || []) { const b = z.box; if (p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5] && p.y > b[1] && p.y < b[4]) { me.gravityScale = (me.gravityScale ?? 1) * z.g; inZone = z; } }
    if (!!inZone !== !!this.zone) { this.sound('pad'); this.toast(inZone ? 'LOW GRAVITY' : 'LEFT LOW GRAVITY'); }
    this.zone = inZone;
    // boost rings: fly through one and it fires you on
    for (const r of L.rings || []) {
      r.cool = (r.cool || 0) - dt;
      const cy = p.y + 1.0, dx = p.x - r.x, dy = cy - r.y, dz = p.z - r.z, along = dx * r.dir[0] + dz * r.dir[2];
      const off = Math.hypot(dx - along * r.dir[0], dy, dz - along * r.dir[2]);
      if (r.cool <= 0 && Math.abs(along) < 0.7 && off < r.R) {
        me.vel.x = r.dir[0] * r.s; me.vel.z = r.dir[2] * r.s; me.launch(Math.max(me.vel.y, r.vy)); if (this.zip) this.zip = null;
        r.cool = 0.8; this.sound('pad'); r.flash = 0.4;
      }
      if (r.flash > 0) r.flash -= dt;
    }
    // wall hops: touch a striped wall in mid-air and jump to kick off it (each wall once until you land or touch another)
    if (me.onGround) this.kickFrom = null;
    this.kickBuf = cmd.jumpPressed ? KICK.buf : Math.max(0, this.kickBuf - dt);
    if (!me.onGround && !this.zip) for (const k of L.kicks || []) {
      const b = k.box, n = k.dir, ax = n[0] ? 0 : 2, face = (n[ax] > 0 ? b[ax + 3] : b[ax]), d = (p.getComponent(ax) - face) * n[ax] - me.r;
      const o = ax === 0 ? 2 : 0;
      if (d < -0.05 || d > KICK.reach || p.getComponent(o) < b[o] - 0.1 || p.getComponent(o) > b[o + 3] + 0.1 || p.y + me.h < b[1] || p.y > b[4]) continue;
      if (me.vel.y < KICK.slide) me.vel.y = KICK.slide; // sliding down the wall
      if (this.kickBuf > 0 && this.kickFrom !== k) {
        const vt = (ax === 0 ? me.vel.z : me.vel.x) * KICK.keep;
        // (a short knock: for a moment your keys can't pull you straight back into the wall)
        me.knock(ax === 0 ? n[0] * KICK.out : vt, KICK.up, ax === 0 ? vt : n[2] * KICK.out, KICK.lock); me.airTime = 1; me.jumpBuf = 0;
        this.kickFrom = k; this.kickBuf = 0; cmd.jumpPressed = false; this.sound('dash'); k.flash = 0.3;
        if (me.events) me.events.push({ type: 'walljump' });
      }
      break;
    }
    // ziplines: get close to one and press E (the ability key) to grab it, ride it down, jump or E to let go.
    // You can grab the same line again as often as you like.
    this.zipCool -= dt; this.zipNear = null;
    if (!this.zip && this.zipCool <= 0) for (const z of L.zips || []) {
      const [ax, ay, az] = z.a, [bx, by, bz] = z.b, ux = bx - ax, uy = by - ay, uz = bz - az, len = Math.hypot(ux, uy, uz);
      const hx = p.x - ax, hy = p.y + ZIP.hang - ay, hz = p.z - az, s = Math.max(0, Math.min(len - 0.5, (hx * ux + hy * uy + hz * uz) / len));
      if (s < len - 2 && Math.hypot(hx - ux * s / len, hy - uy * s / len, hz - uz * s / len) < ZIP.reach) { // (not the last 2 m, where you fly off)
        this.zipNear = z;
        if (cmd && cmd.abilityPressed) {
          cmd.abilityPressed = false; // (E grabs the line instead of using the weapon's ability)
          const d = [ux / len, uy / len, uz / len];
          this.zip = { z, s, len, d, v: Math.max(ZIP.min, me.vel.x * d[0] + me.vel.z * d[2]) }; this.zipNear = null; this.sound('pad');
        }
        break;
      }
    }
    me.ride = this.zip ? this.rideFn : null;
    // switches: plates (stand on them) and targets (shoot them) turn their ghost platforms solid for a while
    for (const pl of L.plates || []) if (standing(me, pl.box)) { if (this.trigger(pl.id, pl.dur)) this.sound('pop'); this.on[pl.id] = pl.dur; }
    for (const id in this.on) this.on[id] = Math.max(0, this.on[id] - dt);
    for (const tg of this.targets) tg.hitT = Math.max(0, tg.hitT - dt);
    for (const g of this.ghosts) {
      if (g.solid && standing(me, g.box)) this.on[g.id] = Math.max(this.on[g.id] || 0, 0.8); // it holds while you stand on it
      const want = (this.on[g.id] || 0) > 0;
      if (want && !g.solid) { g.solid = true; setBox(g.col, g.box); } else if (!want && g.solid) { g.solid = false; offBox(g.col); }
    }
    return t;
  }

  // the zipline ride (Mover.ride): along the line, hanging under it
  ride(dt, c) {
    const Z = this.zip, mv = this._mv;
    if (!Z || !mv) return false;
    Z.v = Math.min(ZIP.max, Z.v + ZIP.accel * dt); Z.s += Z.v * dt;
    const [ax, ay, az] = Z.z.a, d = Z.d;
    const done = Z.s >= Z.len - 0.2, jump = c.jumpPressed || c.abilityPressed;
    if (c.abilityPressed) c.abilityPressed = false;
    mv.prevPos.copy(mv.pos);
    mv.pos.set(ax + d[0] * Z.s, ay + d[1] * Z.s - ZIP.hang, az + d[2] * Z.s);
    mv.vel.set(d[0] * Z.v, d[1] * Z.v, d[2] * Z.v);
    if (done || jump) {
      mv.vel.y = jump ? 8 : 3; this.zip = null; this.zipCool = 0.25; mv.ride = null;
      mv.airTime = 1; mv.events.push({ type: 'jump', v: Z.v });
    }
    return true;
  }
}
