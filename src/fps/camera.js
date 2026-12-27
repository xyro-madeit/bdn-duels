import * as THREE from 'three';

// First-person camera feel: interpolated position, smoothed eye height, step smoothing,
// spring landing dip, slide roll, head bob, speed FOV and hit shake.
export class FPSCamera {
  constructor(camera) {
    this.cam = camera;
    this.baseHFov = 90;
    this.eye = 1.62;
    this.stepSmooth = 0;
    this.dip = 0; this.dipV = 0;
    this.roll = 0;
    this.bob = 0;
    this.fovBoost = 0;
    this.bobScale = 1; // 0 turns head bob off (settings)
    this.zoom = 1; // ADS magnification (set each frame by the weapon system)
    this.shakeT = 0; this.shakeAmp = 0; this.shakeLen = 0.15;
    this.kickDeg = 0; this.kickShown = 0; // a burst of speed widens the view for a moment
    this.tmp = new THREE.Vector3();
  }

  onEvents(events) {
    for (const e of events) {
      if (e.type === 'land' && e.v > 4) this.dipV -= Math.min(e.v, 22) * 0.03;
      if (e.type === 'slide') { this.dipV -= 0.25; this.fovKick(5); }
    }
  }
  onStep(offset) {} // (step-ups are smoothed by the height tracker in update)
  // hits stack on each other (up to a limit) and fade out smoothly
  shake(amp = 0.012, t = 0.15) {
    const left = this.shakeT > 0 ? this.shakeAmp * (this.shakeT / this.shakeLen) ** 2 : 0;
    this.shakeAmp = Math.min(Math.max(amp, 0.05), Math.max(amp, left) + Math.min(amp, left) * 0.6);
    this.shakeT = this.shakeLen = Math.max(this.shakeT, t);
  }
  fovKick(deg = 7) { this.kickDeg = Math.max(this.kickDeg, deg); }

  update(m, input, alpha, dt) {
    const c = this.cam;
    const p = this.tmp.lerpVectors(m.prevPos, m.pos, alpha);
    const targetEye = m.crouched ? 0.95 : 1.62;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 16);
    // Camera height tracker: on the ground the eye follows the body through a 2nd-order filter that also tracks the climb
    // rate, so a ramp (which the colliders build from tiny risers) reads as one smooth slope with no lag and no head shake,
    // and a single step-up is eased instead of snapped. In the air it follows the body exactly.
    if (this.sy === undefined || !m.onGround || Math.abs(p.y - this.sy) > 1.2) { this.sy = p.y; this.sv = m.onGround ? 0 : m.vel.y; }
    else {
      const w = 13, e = p.y - this.sy;
      this.sv += w * w * e * dt;
      this.sy += (this.sv + 2 * w * e) * dt;
    }
    this.stepSmooth = this.sy - p.y;
    // spring for landing dip
    const k = 140, d = 18;
    this.dipV += (-k * this.dip - d * this.dipV) * dt;
    this.dip += this.dipV * dt;
    this.dip = Math.max(-0.35, Math.min(0.1, this.dip));

    const hs = m.hSpeed;
    let bobY = 0, bobRoll = 0;
    if (m.onGround && !m.sliding && hs > 0.5) {
      this.bob += hs * dt * 1.3;
      const amt = Math.min(1, hs / 7.4);
      bobY = Math.sin(this.bob * 2) * 0.014 * amt * this.bobScale;
      bobRoll = Math.sin(this.bob) * 0.003 * amt * this.bobScale;
    }
    const targetRoll = m.sliding ? THREE.MathUtils.degToRad(3) : 0;
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 10);

    let sx = 0, sy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const k = this.shakeAmp * 1.3 * Math.max(0, this.shakeT / this.shakeLen) ** 2;
      sx = (Math.random() - 0.5) * k; sy = (Math.random() - 0.5) * k;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    c.position.set(p.x, p.y + this.eye + this.stepSmooth + this.dip + bobY, p.z);
    c.rotation.set(input.pitch + sy, input.yaw + sx, this.roll + bobRoll);

    // FOV: horizontal base converted to the vertical fov three.js expects, +6° above 8 m/s
    const boostT = hs > 8.5 ? Math.min(1, (hs - 8.5) / 3) * 4 : 0;
    this.fovBoost += (boostT - this.fovBoost) * Math.min(1, dt * 5);
    this.kickDeg = Math.max(0, this.kickDeg - dt * 16);
    this.kickShown += (this.kickDeg - this.kickShown) * Math.min(1, dt * 18);
    const hf = THREE.MathUtils.degToRad(this.baseHFov + (this.zoom > 1.01 ? 0 : this.fovBoost + this.kickShown));
    const vf = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / this.zoom / c.aspect));
    if (Math.abs(vf - c.fov) > 0.01) { c.fov = vf; c.updateProjectionMatrix(); }
  }
}
