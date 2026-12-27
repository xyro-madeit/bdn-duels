import * as THREE from 'three';

// Every loose particle in the game lives in one fixed pool drawn in a single call. A burst only writes start values
// into the next free slots; the movement, fading and shrinking all happen on the graphics card.
//   kinds: 'chip' (little tumbling squares), 'puff' (soft smoke or dust that grows), 'spark' (hot dot that adds light)
const MAX = 1536, KIND = { chip: 0, puff: 1, spark: 2 };
const V3 = new THREE.Vector3(), C = new THREE.Color();

const SHAPE = /* glsl */`
varying vec4 vCol; varying float vKind, vSpin;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; float a;
  if (vKind < 0.5) { float c = cos(vSpin), s = sin(vSpin); p = mat2(c, -s, s, c) * p * 1.42; vec2 q = abs(p); a = step(max(q.x, q.y), 0.94); }
  else { float r = dot(p, p); a = vKind < 1.5 ? pow(max(0.0, 1.0 - r), 1.6) : max(0.0, 1.0 - r) * max(0.0, 1.0 - r); }
  a *= vCol.a; if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, vKind > 1.5 ? 0.0 : a); // premultiplied: alpha 0 adds light
}`;
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export class Particles {
  constructor(scene) {
    this.i = 0; this.t = 0; this.dirty = null;
    const g = this.geo = new THREE.BufferGeometry(), at = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.p = at('position', 3); this.v = at('vel', 3); this.c = at('tint', 4); this.k = at('info', 4); this.m = at('move', 3); // info: birth, life, size, kind; move: gravity, drag, growth
    for (let i = 0; i < MAX; i++) this.k.setXYZW(i, -99, 1, 0, 0);
    this.mat = new THREE.ShaderMaterial({ ...BLEND, uniforms: { time: { value: 0 }, scale: { value: 500 } },
      vertexShader: /* glsl */`attribute vec3 vel, move; attribute vec4 tint, info; uniform float time, scale; varying vec4 vCol; varying float vKind, vSpin;
        void main() { float t = time - info.x, k = t / info.y; if (k < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); gl_PointSize = 0.0; return; }
          float dr = move.y > 0.0 ? (1.0 - exp(-move.y * t)) / move.y : t;
          vec4 mv = modelViewMatrix * vec4(position + vel * dr + vec3(0.0, -0.5 * move.x * t * t, 0.0), 1.0); gl_Position = projectionMatrix * mv;
          float s = info.z * (1.0 + move.z * k); if (info.w < 0.5) s *= 1.0 - k * 0.6;
          gl_PointSize = clamp(s * scale / max(0.1, -mv.z), 0.0, 220.0);
          vCol = vec4(tint.rgb, tint.a * (info.w < 0.5 ? smoothstep(1.0, 0.7, k) : (1.0 - k)) * smoothstep(0.15, 0.6, -mv.z)); vKind = info.w; vSpin = info.x * 37.0 + t * 9.0 * sign(vel.x + 0.001); }`,
      fragmentShader: SHAPE });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 4; this.obj.userData.noFx = true; scene.add(this.obj);
  }
  // n particles at `at`, thrown along `dir` with `spread` of randomness (m/s)
  burst(at, n, { kind = 'chip', color = 0xffffff, dir = [0, 1, 0], speed = [1, 3], spread = 1.5, life = [0.3, 0.6], size = [0.04, 0.07], gravity = 9, drag = 0, grow = 0, alpha = 1, bright = 1, jitter = 0 } = {}) {
    C.set(color).multiplyScalar(bright); const R = (r) => r[0] + Math.random() * (r[1] - r[0]);
    for (let j = 0; j < n; j++) {
      const i = this.i, sp = R(speed); this.i = (i + 1) % MAX;
      this.p.setXYZ(i, at.x + (Math.random() - 0.5) * jitter, at.y + (Math.random() - 0.5) * jitter, at.z + (Math.random() - 0.5) * jitter);
      this.v.setXYZ(i, dir[0] * sp + (Math.random() - 0.5) * spread, dir[1] * sp + (Math.random() - 0.5) * spread, dir[2] * sp + (Math.random() - 0.5) * spread);
      const s = 0.85 + Math.random() * 0.3; this.c.setXYZW(i, C.r * s, C.g * s, C.b * s, alpha);
      this.k.setXYZW(i, this.t, R(life), R(size), KIND[kind]); this.m.setXYZ(i, gravity, drag, grow);
    }
    this.dirty = true;
  }
  clear() { for (let i = 0; i < MAX; i++) this.k.setX(i, -99); this.dirty = true; }
  update(dt, scale) {
    this.t += dt; this.mat.uniforms.time.value = this.t; if (scale) this.mat.uniforms.scale.value = scale;
    if (this.dirty) { for (const a of [this.p, this.v, this.c, this.k, this.m]) a.needsUpdate = true; this.dirty = false; }
  }
}

// What hangs in a map's air: a box of drifting specks that wraps around the camera. One draw call, nothing updated per speck.
const AIR = {
  dust: { n: 260, box: 16, size: 0.014, color: 0xfff4dc, fall: [0.12, -0.03, 0.05], sway: 0.35, alpha: 0.5, kind: 1 },
  snow: { n: 900, box: 26, size: 0.045, color: 0xffffff, fall: [0.5, -1.5, 0.25], sway: 0.6, alpha: 0.9, kind: 1 },
  sand: { n: 340, box: 20, size: 0.02, color: 0xf0d8ac, fall: [1.7, -0.06, 0.6], sway: 0.4, alpha: 0.5, kind: 1 },
  ember: { n: 240, box: 20, size: 0.03, color: 0xff8a2c, fall: [0.2, 0.7, 0.1], sway: 0.7, alpha: 0.9, kind: 2, bright: 3 },
};
export class Air {
  constructor(scene) {
    this.scene = scene; this.obj = null; this.t = 0;
    this.mat = new THREE.ShaderMaterial({ ...BLEND, uniforms: { time: { value: 0 }, scale: { value: 500 }, cam: { value: V3.clone() }, box: { value: 16 }, size: { value: 0.02 }, fall: { value: new THREE.Vector3() }, sway: { value: 0 }, tint: { value: new THREE.Vector4() }, kind: { value: 1 } },
      vertexShader: /* glsl */`uniform float time, scale, box, size, sway, kind; uniform vec3 cam, fall; uniform vec4 tint; varying vec4 vCol; varying float vKind, vSpin;
        void main() { vec3 s = position, p = s * box + fall * time + sway * vec3(sin(time * 0.7 + s.y * 40.0), sin(time * 0.5 + s.z * 40.0) * 0.3, cos(time * 0.6 + s.x * 40.0));
          p = mod(p - cam + box * 0.5, box) - box * 0.5; float d = length(p); vec4 mv = viewMatrix * vec4(p + cam, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * (0.6 + s.x * 0.8) * scale / max(0.2, -mv.z), 1.0, 40.0);
          vCol = vec4(tint.rgb, tint.a * smoothstep(box * 0.5, box * 0.3, d) * smoothstep(0.3, 1.0, d)); vKind = kind; vSpin = 0.0; }`,
      fragmentShader: SHAPE });
  }
  set(kind) {
    if (this.obj) { this.scene.remove(this.obj); this.obj.geometry.dispose(); this.obj = null; }
    const A = AIR[kind]; if (!A) return;
    const a = new Float32Array(A.n * 3); let s = 9; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const u = this.mat.uniforms;
    u.box.value = A.box; u.size.value = A.size; u.fall.value.set(...A.fall); u.sway.value = A.sway; u.kind.value = A.kind; C.set(A.color).multiplyScalar(A.bright || 1); u.tint.value.set(C.r, C.g, C.b, A.alpha);
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 3; this.obj.userData.noFx = true; this.scene.add(this.obj);
  }
  update(dt, cam, scale) { this.t += dt; const u = this.mat.uniforms; u.time.value = this.t; u.cam.value.copy(cam); u.scale.value = scale; }
}
