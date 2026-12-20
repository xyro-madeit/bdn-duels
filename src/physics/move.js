import * as THREE from 'three';

// Movement tuning. These numbers ARE the game feel; see the plan's direction table.
export const MOVE = {
  run: 7.4, ads: 4.2, crouch: 3.2,
  accel: 15, friction: 9, stopSpeed: 3.2,          // snappy starts, crisp stops
  airAccel: 70, airCap: 0.9,
  gravity: 27, fallMul: 1.15, apexMul: 0.65, apexBand: 1.6, jumpV: 9.0, // ~1.45 m jump with a little hang at the top
  coyote: 0.12, jumpBuffer: 0.12,
  // Sliding is the main source of speed: it starts faster and carries further, and jumping out of it costs some momentum
  // (slideJumpKeep) so chains of jumps and turns can't replace it.
  slideMin: 5, slideBoost: 14.4, slideTime: 0.72, slideCurve: 1.9, slideCd: 0.4, slideBuffer: 0.15,
  slideJumpKeep: 0.82, slideTurn: 1.6,
  airExcessDecay: 0.5,                              // 1/s: speed above running speed bleeds off slowly in the air
  airSlideBoost: 2.6,                               // crouch in mid-air: instant burst toward where you steer (once per jump)
  trimpMinRise: 0.9, trimpMinRatio: 0.75, trimpMax: 13, // run up a steep ramp and its lip throws you upward
  rampJumpK: 1, rampJumpMax: 6,                     // jump while running up a ramp: the climb's upward speed is added to the jump
  airSteer: 10,                                     // rad/s: extra mid-air speed (slide-jump, bhop) turns toward where you steer
  airControl: 9,                                    // 1/s: in the air you can still go left, right and back almost like on the ground
  maxSpeed: 18,
  knockSteer: 4,                                    // m/s²: how much WASD bends a knockback (barely)
  bhopWindow: 0.08, bhopLoss: 0.02,
  stepUp: 0.55,
  mapJump: 1,                                       // set per map (map.jump): the classic ROBLOX level wants a higher jump
  ledgeForgive: 0.4, ledgeMaxFall: 7,             // ledge snap: lift onto a ledge your feet just missed (airborne)
  radius: 0.4, hStand: 1.8, hCrouch: 1.1,
};

const EPS = 0.001;

export class Mover {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.prevPos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.r = MOVE.radius;
    this.h = MOVE.hStand;
    this.onGround = false;
    this.groundTime = 0;
    this.airTime = 0;
    this.crouched = false;
    this.sliding = false;
    this.slideT = 0;
    this.slideCd = 0;
    this.slideDir = new THREE.Vector3(1, 0, 0);
    this.airSlid = false;                      // already used the mid-air slide burst this jump
    this.airJumped = new Set(); this.jumpSrc = null; // weapons whose air jump was used since you last stood on the ground
    this.climbRise = 0; this.climbT = 9; this.climbN = 0; this.climbT0 = 0; this.climbT1 = 0; this.simT = 0; // a run of step-ups (a ramp) for the trimp launch
    this.jumpBuf = 0;
    this.justLanded = false;
    this.stepOffset = 0; // how far we were lifted by step-up this tick (camera smooths it)
    this.events = []; // {type:'land'|'jump'|'slide'|'slidejump'|'fell', v}
    this.speedMul = 1;
    this.dashT = 0; this.dashDir = new THREE.Vector3(); this.dashSpeed = 0; this.dashExit = 9;
    this.knockT = 0; this.knockAge = 0; // knocked flying (parkour's spinning bars): speed is kept, steering is weak
    // parkour surfaces and gear (set each step by parkourLive.js): grip scales friction and ground acceleration (ice < 1),
    // surfMul scales run speed (ice shoes), ride takes over the whole step while it returns true (ziplines)
    this.grip = 1; this.surfMul = 1; this.ride = null;
  }

  knock(vx, vy, vz, t = 1.5) {
    this.vel.set(vx, vy, vz); this.onGround = false; this.knockT = t; this.knockAge = 0;
    if (this.sliding) this.endSlide();
  }

  spawn(x, y, z) {
    this.pos.set(x, y, z); this.prevPos.copy(this.pos); this.vel.set(0, 0, 0);
    this.sliding = false; this.crouched = false; this.h = MOVE.hStand;
  }

  get hSpeed() { return Math.hypot(this.vel.x, this.vel.z); }
  get state() { return this.sliding ? 'slide' : !this.onGround ? 'air' : this.crouched ? 'crouch' : 'ground'; }

  overlaps(b, y = this.pos.y, h = this.h) {
    const p = this.pos, r = this.r;
    return p.x + r > b.min[0] && p.x - r < b.max[0] &&
      y + h > b.min[1] && y < b.max[1] &&
      p.z + r > b.min[2] && p.z - r < b.max[2];
  }
  free(boxes, y, h) { for (const b of boxes) if (this.overlaps(b, y, h)) return false; return true; }

  step(dt, c) {
    const M = MOVE;
    this.prevPos.copy(this.pos);
    this.stepOffset = 0;
    this.events.length = 0;
    this.simT += dt; this.climbT += dt;
    if (this.ride && this.ride(dt, c)) { this.justLanded = false; this.onGround = false; this.airTime = MOVE.coyote + 1; return; }

    this.jumpBuf = c.jumpPressed ? M.jumpBuffer : Math.max(0, this.jumpBuf - dt);
    const wantJump = this.jumpBuf > 0 || c.jumpHeld; // holding jump = auto-hop
    this.slideCd = Math.max(0, this.slideCd - dt);

    // Wish direction in world space. forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)
    const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
    let wx = -s * c.fwd + co * c.side, wz = -co * c.fwd - s * c.side;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }

    if (this.knockT > 0) { this.knockT -= dt; this.knockAge += dt; if (this.onGround && this.knockAge > 0.12) this.knockT = 0; } // ends when you land
    const knocked = this.knockT > 0;
    let hs = this.hSpeed;
    const boxes = this.world.near(this.pos.x, this.pos.y, this.pos.z, 3 + hs * dt);

    // ---- dash (scythe special / dash utility / knife lunge): fixed-speed burst, no gravity
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vel.set(this.dashDir.x * this.dashSpeed, this.dashDir.y * this.dashSpeed, this.dashDir.z * this.dashSpeed);
      const wasG = this.onGround; this.onGround = false;
      this.collide(dt, boxes, wasG);
      if (this.dashT <= 0) { // exit with a little carry
        const k = this.dashExit / Math.max(1e-3, this.hSpeed);
        this.vel.x *= Math.min(1, k); this.vel.z *= Math.min(1, k); this.vel.y = Math.min(this.vel.y, 2);
        this.events.push({ type: 'dashEnd' });
      }
      this.justLanded = false; this.airTime = this.onGround ? 0 : this.airTime + dt;
      return;
    }

    // ---- slide start: tap crouch while running (press is buffered so a tap just before
    // landing still slides), or land while holding crouch. Releasing crouch (or pulling back) stops it.
    this.crouchBuf = c.crouchPressed ? M.slideBuffer : Math.max(0, (this.crouchBuf || 0) - dt);
    if (!this.sliding && this.onGround && hs >= M.slideMin && this.slideCd <= 0 &&
        (this.crouchBuf > 0 || (this.justLanded && c.crouchHeld))) {
      this.sliding = true;
      this.crouchBuf = 0;
      this.slideT = M.slideTime;
      // 8-way slide, d-pad style: forward, diagonals, sideways and backwards follow the movement keys
      this.slideKey = { f: Math.abs(c.fwd) > 0.3 ? Math.sign(c.fwd) : 0, sd: Math.abs(c.side) > 0.3 ? Math.sign(c.side) : 0 };
      if (!this.slideKey.f && !this.slideKey.sd) this.slideKey.f = 1;
      this.slideDir.set(-s * this.slideKey.f + co * this.slideKey.sd, 0, -co * this.slideKey.f - s * this.slideKey.sd).normalize();
      this.slideSpeed = this.slideStart = Math.min(M.maxSpeed, Math.max(hs, M.slideBoost * (this.slideBoostMul || 1)));
      this.events.push({ type: 'slide', v: this.slideSpeed });
    }

    let jumped = false;
    // standing on the ground gives your air jumps back, sliding included (a slide straight out of a landing used to keep
    // them spent, so a slide-jump right after a double jump had no double jump)
    if (this.onGround) this.airJumped.clear();
    const canJump = this.onGround || this.airTime < M.coyote;

    if (this.sliding) {
      if (wantJump && canJump) {
        // slide-jump: keeps most of the slide's speed, not all of it
        const v = Math.min(M.maxSpeed, this.slideSpeed * M.slideJumpKeep);
        this.vel.x = this.slideDir.x * v; this.vel.z = this.slideDir.z * v;
        this.vel.y = M.jumpV * (this.jumpMul ?? 1) * M.mapJump + this.rampLift();
        this.endSlide();
        jumped = true;
        this.events.push({ type: 'slidejump', v });
      } else {
        // friction bites immediately: ease-out curve loses speed fastest at the start, then settles
        const p = 1 - Math.max(0, this.slideT - dt) / M.slideTime;
        const k = 1 - Math.pow(1 - p, M.slideCurve);
        this.slideSpeed = M.crouch + (this.slideStart - M.crouch) * (1 - k);
        { // steer by turning the camera: the slide keeps its key direction (forward, back, side...) relative to the view
          const k = this.slideKey || { f: 1, sd: 0 };
          let tx = -s * k.f + co * k.sd, tz = -co * k.f - s * k.sd; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          const cross = this.slideDir.x * tz - this.slideDir.z * tx;
          const ang = Math.max(-M.slideTurn * dt, Math.min(M.slideTurn * dt, Math.atan2(cross, this.slideDir.x * tx + this.slideDir.z * tz)));
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const nx = this.slideDir.x * ca - this.slideDir.z * sa, nz = this.slideDir.x * sa + this.slideDir.z * ca;
          this.slideDir.set(nx, 0, nz);
        }
        this.vel.x = this.slideDir.x * this.slideSpeed; this.vel.z = this.slideDir.z * this.slideSpeed;
        this.slideT -= dt;
        // cancel early: let go of crouch or pull back, and the slide bleeds off like a real stop
        const held = M.slideTime - this.slideT;
        const against = wl > 0 && wx * this.slideDir.x + wz * this.slideDir.z < -0.5;
        const cancel = held > 0.12 && (!c.crouchHeld || against);
        if (cancel) { this.vel.x *= 0.55; this.vel.z *= 0.55; }
        if (cancel || this.slideT <= 0 || !this.onGround) this.endSlide();
      }
    } else {
      if (wantJump && canJump) {
        this.vel.y = M.jumpV * (this.jumpMul ?? 1) * M.mapJump + this.rampLift();
        jumped = true;
        this.jumpBuf = 0;
        this.events.push({ type: 'jump', v: hs });
      } else if (c.jumpPressed && !this.onGround && this.extraJumps > 0 && !this.airJumped.has(this.jumpSrc) && this.airTime > 0.08) {
        // double jump (Fists, Daggers, Crystal Shard): a fresh press in mid-air. Each such weapon has its own air jump, whatever
        // you left the ground with (a jump, a slide, a ledge), so swapping to a second one mid-air gives a third jump.
        this.vel.y = M.jumpV * 0.92; this.airJumped.add(this.jumpSrc);
        this.events.push({ type: 'jump', v: hs, air: true });
      }
      if (this.onGround && !jumped) {
        // Friction is skipped for the first bhopWindow after landing so a quick re-jump keeps speed.
        if (this.groundTime >= M.bhopWindow) this.applyFriction(dt * this.grip);
        const wish = c.ads ? M.ads : this.crouched ? M.crouch : M.run;
        this.accelerate(wx, wz, wl > 0 ? wish * this.speedMul * this.surfMul * Math.min(1, wl) : 0, M.accel * this.grip, dt); // analog stick: partial tilt = slower
      } else if (knocked) {
        // knocked flying: WASD only nudges you (no air control, no mid-air slide)
        if (wl > 0) { this.vel.x += wx * M.knockSteer * dt; this.vel.z += wz * M.knockSteer * dt; }
      } else if (!this.onGround && c.crouchPressed && !this.airSlid) {
        // mid-air slide: an instant burst of speed toward where you steer; the tucked hitbox comes with the crouch
        const k = hs > 0.5 ? 1 / hs : 0;
        const dx = wl > 0 ? wx : hs > 0.5 ? this.vel.x * k : -s, dz = wl > 0 ? wz : hs > 0.5 ? this.vel.z * k : -co;
        const sp = Math.min(M.maxSpeed, Math.max(hs, M.run) + M.airSlideBoost);
        this.vel.x = dx * sp; this.vel.z = dz * sp; this.airSlid = true;
        this.events.push({ type: 'airslide', v: sp });
      } else {
        // Source-style air accel: tiny wishspeed cap, big accel = air strafing
        if (wl > 0) {
          const run = M.run * this.speedMul * this.surfMul, h0 = Math.hypot(this.vel.x, this.vel.z);
          if (h0 <= run + 0.3) {
            // normal jumps: full air control, so left, right and back work mid-air (no friction, a quick ramp)
            const k = Math.min(1, M.airControl * dt);
            this.vel.x += (wx * run - this.vel.x) * k; this.vel.z += (wz * run - this.vel.z) * k;
          } else this.airAccelerate(wx, wz, run, dt);
          // parkour: extra speed from a slide-jump or bhop is kept and turns toward where you steer
          const h = Math.hypot(this.vel.x, this.vel.z);
          if (h > run + 0.3) {
            const cur = Math.atan2(this.vel.z, this.vel.x);
            let da = Math.atan2(wz, wx) - cur;
            da = ((da + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
            const a = cur + Math.sign(da) * Math.min(Math.abs(da), M.airSteer * dt);
            this.vel.x = Math.cos(a) * h; this.vel.z = Math.sin(a) * h;
          }
        }
      }
    }

    // speed above running speed bleeds off slowly in the air, so slides (not jump-and-turn chains) are the fast way to move
    if (!this.onGround && !this.sliding && !knocked) {
      const h = this.hSpeed, run = M.run * this.speedMul * this.surfMul;
      if (h > run + 0.3) { const ns = run + (h - run) * Math.exp(-M.airExcessDecay * dt); this.vel.x *= ns / h; this.vel.z *= ns / h; }
    }

    // horizontal speed cap
    hs = this.hSpeed;
    if (hs > M.maxSpeed && !knocked) { this.vel.x *= M.maxSpeed / hs; this.vel.z *= M.maxSpeed / hs; }

    // ---- crouch height
    const wantCrouch = c.crouchHeld || this.sliding;
    if (wantCrouch && !this.crouched) { this.crouched = true; this.h = M.hCrouch; }
    else if (!wantCrouch && this.crouched) {
      if (this.free(this.world.near(this.pos.x, this.pos.y, this.pos.z, 3), this.pos.y, M.hStand)) { this.crouched = false; this.h = M.hStand; }
    }

    // ---- gravity + collide
    // lighter gravity near the apex = a little hang time; slightly heavier on the way down
    const gMul = Math.abs(this.vel.y) < M.apexBand && !this.onGround ? M.apexMul : this.vel.y < 0 ? M.fallMul : 1;
    this.vel.y -= M.gravity * gMul * (this.gravityScale ?? 1) * dt;
    const wasGround = this.onGround;
    this.onGround = false;
    this.collide(dt, boxes, wasGround && !jumped);

    // ground snap when walking down steps
    if (!this.onGround && wasGround && !jumped && this.vel.y <= 0) {
      let best = null;
      for (const b of boxes) {
        const top = b.max[1];
        if (top <= this.pos.y + EPS && this.pos.y - top <= M.stepUp &&
            this.pos.x + this.r > b.min[0] && this.pos.x - this.r < b.max[0] &&
            this.pos.z + this.r > b.min[2] && this.pos.z - this.r < b.max[2]) {
          if (best === null || top > best) best = top;
        }
      }
      if (best !== null) { this.stepOffset += best - this.pos.y; this.pos.y = best; this.vel.y = 0; this.onGround = true; }
    }

    // trimp: you ran or slid up a steep ramp (a quick run of step-ups) and its top edge just ended: the climb turns into
    // an upward launch instead of dropping you flat
    if (!this.onGround && wasGround && !jumped && this.climbN >= 4 && this.climbRise >= M.trimpMinRise && this.climbT < 0.3) { // 0.3 s: your body overhangs the last step by about a radius
      const rate = this.climbRise / Math.max(0.08, (this.climbT1 - this.climbT0) * this.climbN / (this.climbN - 1)), h = this.hSpeed;
      if (h > 4 && rate / h >= M.trimpMinRatio) {
        this.vel.y = Math.max(this.vel.y, Math.min(M.trimpMax, rate));
        this.airTime = M.coyote + 1;
        this.events.push({ type: 'trimp', v: this.vel.y });
      }
      this.climbRise = 0; this.climbN = 0;
    }

    // ---- landing / timers
    this.justLanded = false;
    if (this.onGround) {
      this.airSlid = false;
      if (!wasGround) {
        this.justLanded = true;
        this.vel.x *= 1 - M.bhopLoss; this.vel.z *= 1 - M.bhopLoss;
        this.events.push({ type: 'land', v: this.landVy || 0 });
        this.groundTime = 0;
      } else this.groundTime += dt;
      this.airTime = 0;
    } else {
      this.airTime = jumped ? M.coyote + 1 : this.airTime + dt; // jumping consumes coyote time
      this.groundTime = 0;
    }

    // the void far below, or lava / water a map floods its low ground with
    if (this.pos.y < this.world.killY || (this.world.hazardY != null && this.pos.y < this.world.hazardY)) this.events.push({ type: 'fell' });
  }

  endSlide() { this.sliding = false; this.slideCd = MOVE.slideCd; }

  // Upward speed to add to a jump taken while running up a ramp (a run of step-ups that is still going), 0 otherwise.
  rampLift() {
    if (this.climbT > 0.15 || this.climbN < 3) return 0;
    const rate = this.climbRise / Math.max(0.08, (this.climbT1 - this.climbT0) * this.climbN / (this.climbN - 1));
    this.climbRise = 0; this.climbN = 0; // the climb is spent (no trimp on top of it)
    return Math.min(MOVE.rampJumpMax, rate * MOVE.rampJumpK);
  }

  // Burst `dist` meters along `dir` (normalized, may include y) over `time` seconds.
  dash(dir, dist, time = 0.22, exit = 9) {
    this.dashDir = dir.clone().normalize();
    this.dashSpeed = dist / time;
    this.dashT = time;
    this.dashExit = exit;
    if (this.sliding) this.endSlide();
  }
  launch(vy) { this.vel.y = vy; this.onGround = false; this.airTime = MOVE.coyote + 1; this.jumpBuf = 0; }

  applyFriction(dt) {
    const sp = this.hSpeed;
    if (sp < 1e-4) { this.vel.x = this.vel.z = 0; return; }
    const control = Math.max(sp, MOVE.stopSpeed);
    const ns = Math.max(0, sp - control * MOVE.friction * dt);
    this.vel.x *= ns / sp; this.vel.z *= ns / sp;
  }
  accelerate(wx, wz, wish, accel, dt) {
    const cur = this.vel.x * wx + this.vel.z * wz;
    const add = wish - cur;
    if (add <= 0) return;
    const a = Math.min(accel * wish * dt, add);
    this.vel.x += a * wx; this.vel.z += a * wz;
  }
  airAccelerate(wx, wz, wish, dt) {
    const cur = this.vel.x * wx + this.vel.z * wz;
    const add = Math.min(wish, MOVE.airCap) - cur;
    if (add <= 0) return;
    const a = Math.min(MOVE.airAccel * wish * dt, add);
    this.vel.x += a * wx; this.vel.z += a * wz;
  }

  collide(dt, boxes, allowStep) {
    const p = this.pos, v = this.vel;
    const dist = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.1));
    const sdt = dt / n;
    this.landVy = 0;
    for (let i = 0; i < n; i++) {
      // X
      p.x += v.x * sdt;
      for (const b of boxes) if (this.overlaps(b)) {
        if (allowStep && this.tryStep(b, boxes)) continue;
        if (!allowStep && this.ledgeSnap && this.tryLedge(b, boxes)) continue;
        p.x = v.x > 0 ? b.min[0] - this.r - EPS : b.max[0] + this.r + EPS;
        v.x = 0;
      }
      // Z
      p.z += v.z * sdt;
      for (const b of boxes) if (this.overlaps(b)) {
        if (allowStep && this.tryStep(b, boxes)) continue;
        if (!allowStep && this.ledgeSnap && this.tryLedge(b, boxes)) continue;
        p.z = v.z > 0 ? b.min[2] - this.r - EPS : b.max[2] + this.r + EPS;
        v.z = 0;
      }
      // Y
      p.y += v.y * sdt;
      for (const b of boxes) if (this.overlaps(b)) {
        if (v.y <= 0) { this.landVy = Math.max(this.landVy, -v.y); p.y = b.max[1]; v.y = 0; this.onGround = true; }
        else { p.y = b.min[1] - this.h - EPS; v.y = 0; }
      }
    }
  }

  // Ledge snap (airborne): you hit the side of a block with your feet only a little under its top
  // edge and you're not plummeting, so we lift you onto it and keep your sideways speed.
  tryLedge(b, boxes) {
    const rise = b.max[1] - this.pos.y;
    if (rise <= 0 || rise > (this.ledgeForgive ?? MOVE.ledgeForgive) + (this.crouched ? 0.25 : 0) || this.vel.y < -MOVE.ledgeMaxFall) return false; // a tucked (air-crouched) body clears a bit more
    if (!this.free(boxes, b.max[1] + EPS, this.h)) return false;
    this.pos.y = b.max[1] + EPS;
    this.vel.y = Math.max(0, this.vel.y * 0.3);
    this.stepOffset += rise;
    this.events.push({ type: 'ledge', v: rise });
    return true;
  }

  tryStep(b, boxes) {
    // A ramp is built from thin risers, so several can be under the front of the body at once: if the first one's top is
    // blocked by the next riser, step onto that one instead (as long as the total rise stays within a step), never stall.
    let top = b.max[1];
    for (let k = 0; ; k++) {
      if (top - this.pos.y <= 0 || top - this.pos.y > MOVE.stepUp || k > 8) return false;
      let blk = null;
      for (const o of boxes) if (this.overlaps(o, top + EPS, this.h) && (!blk || o.max[1] > blk.max[1])) blk = o;
      if (!blk) break;
      top = blk.max[1];
    }
    const rise = top - this.pos.y;
    this.pos.y = top + EPS;
    this.stepOffset += rise;
    if (this.climbT > 0.12) { this.climbRise = 0; this.climbN = 0; this.climbT0 = this.simT; } // a new run of steps starts
    this.climbRise += rise; this.climbN++; this.climbT1 = this.simT; this.climbT = 0;
    return true;
  }
}
