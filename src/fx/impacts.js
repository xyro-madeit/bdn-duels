import * as THREE from 'three';
import { Particles } from './particles.js';

// Tracers, bullet holes and impact bursts, all from fixed pools: nothing is created or thrown away while you shoot.
// Tracers and holes are one instanced draw call each; chips, dust and sparks share the particle pool.
const TRACERS = 48, HOLES = 96, LIFE = 0.06;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const pool = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.userData.noFx = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO); return m; };

function holeTexture() { // a dark dent with a lighter chipped rim
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  r.addColorStop(0, 'rgba(16,14,20,.95)'); r.addColorStop(0.36, 'rgba(28,25,34,.9)'); r.addColorStop(0.5, 'rgba(120,114,120,.55)'); r.addColorStop(0.7, 'rgba(40,36,46,.28)'); r.addColorStop(1, 'rgba(40,36,46,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Impacts {
  constructor(scene) {
    this.scene = scene; this.fx = new Particles(scene);
    this.tracers = pool(new THREE.CylinderGeometry(0.009, 0.004, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), TRACERS);
    this.tracers.setColorAt(0, _c.set(0)); this.tLive = []; for (let i = 0; i < TRACERS; i++) this.tLive.push({ t: 1, color: new THREE.Color() });
    this.holes = pool(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), HOLES);
    this.ti = this.hi = 0; scene.add(this.tracers, this.holes);
  }

  tracer(from, to, color = 0xfff2b0) {
    const i = this.ti; this.ti = (i + 1) % TRACERS;
    _d.subVectors(to, from); const len = _d.length(); if (len < 0.01) return;
    this.tracers.setMatrixAt(i, _m.compose(from, _q.setFromUnitVectors(Z, _d.divideScalar(len)), _s.set(1, 1, len))); this.tracers.instanceMatrix.needsUpdate = true;
    const L = this.tLive[i]; L.t = 0; L.color.set(color).multiplyScalar(1.6); this.tracers.setColorAt(i, L.color); this.tracers.instanceColor.needsUpdate = true;
  }

  hole(point, normal) {
    const i = this.hi; this.hi = (i + 1) % HOLES; _d.set(...normal);
    _q.setFromUnitVectors(Z, _d).multiply(_q2.setFromAxisAngle(Z, Math.random() * 6.28)); _p.copy(point).addScaledVector(_d, 0.004);
    this.holes.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(0.8 + Math.random() * 0.45))); this.holes.instanceMatrix.needsUpdate = true;
  }

  // a hit on something: chips fly off, with a breath of dust and (on hard surfaces) a couple of sparks
  puff(point, normal, color = 0xe8e2d2, n = 6) {
    const dir = normal || [0, 1, 0], world = color === 0xe8e2d2;
    this.fx.burst(point, n, { color, dir, speed: [1.5, 3.5], spread: 2.6, life: [0.3, 0.55], size: [0.045, 0.085] });
    if (n > 1) this.fx.burst(point, 2, { kind: 'puff', color, dir, speed: [0.4, 1], spread: 0.5, life: [0.35, 0.7], size: [0.16, 0.26], gravity: -0.3, drag: 3, grow: 1.6, alpha: world ? 0.4 : 0.3 });
    if (n > 2 && world) this.fx.burst(point, 3, { kind: 'spark', color: 0xffc066, bright: 4, dir, speed: [3, 6], spread: 4, life: [0.12, 0.25], size: [0.05, 0.08], gravity: 12 });
  }
  // feet: a ring of dust when you land hard, a trail while you slide
  dust(pos, power = 1, color = 0xe6dfd0) {
    this.fx.burst({ x: pos.x, y: pos.y + 0.06, z: pos.z }, Math.round(4 + 8 * power), { kind: 'puff', color, dir: [0, 0.25, 0], speed: [0.5, 1.2], spread: 3.2 * power, life: [0.35, 0.8], size: [0.16, 0.34], gravity: -0.2, drag: 3.4, grow: 1.4, alpha: 0.3, jitter: 0.3 });
  }
  confetti(pos) {
    for (const color of [0xffdb38, 0x48f2db, 0x2e69f1, 0xff5a5a, 0xffffff]) this.fx.burst(pos, 9, { color, dir: [0, 1, 0], speed: [2.5, 5.5], spread: 4.5, life: [0.8, 1.5], size: [0.06, 0.1], gravity: 7, drag: 1.2, jitter: 0.4 });
  }
  clear() { for (let i = 0; i < HOLES; i++) this.holes.setMatrixAt(i, ZERO); for (let i = 0; i < TRACERS; i++) { this.tracers.setMatrixAt(i, ZERO); this.tLive[i].t = 1; } this.holes.instanceMatrix.needsUpdate = this.tracers.instanceMatrix.needsUpdate = true; this.fx.clear(); }

  update(dt, scale) {
    this.fx.update(dt, scale);
    for (let i = 0; i < TRACERS; i++) {
      const L = this.tLive[i]; if (L.t >= LIFE) continue;
      L.t += dt; const k = Math.max(0, 1 - L.t / LIFE);
      if (k === 0) { this.tracers.setMatrixAt(i, ZERO); this.tracers.instanceMatrix.needsUpdate = true; }
      this.tracers.setColorAt(i, _c.copy(L.color).multiplyScalar(k)); this.tracers.instanceColor.needsUpdate = true;
    }
  }
}
