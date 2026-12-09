import * as THREE from 'three';

// Auras for an item in hand, by the skin's fx:
//   'frost' (the Crystal Scythe, from the user's clips): icy white-cyan energy flowing over the whole model, sparkles that
//     twinkle and drift off it, and a frosty streak behind the blade while it swings.
//   'arch' (the Arch Katana, from the user's picture): emerald wisps over the blade, green embers, grey-green smoke curling up off
//     it, and a green streak on swings.
// The energy is unlit and additive, so the hand-held glow (fx/glow.js) blooms it; the smoke is drawn normally (a thin grey veil).
//   const f = new Frost(item, { tip, base, style }); rig.add(f.trail);  ...  f.update(dt, swinging, rig) every frame

const STYLES = {
  frost: { c1: [0.35, 0.8, 1.0], c2: [0.92, 1.0, 1.0], cut: [0.5, 0.78], flow: 0.9, spark: ['rgba(200,245,255,0.9)', 'rgba(120,220,255,0)'],
    trail: [0.4, 0.85, 1.0], trailHi: [1, 1, 1], sparks: 70, sparkPx: 34 },
  arch: { c1: [0.02, 0.75, 0.32], c2: [0.55, 1.0, 0.72], cut: [0.56, 0.8], flow: 1.3, spark: ['rgba(150,255,200,0.9)', 'rgba(30,220,120,0)'],
    trail: [0.05, 0.85, 0.4], trailHi: [0.7, 1.0, 0.82], sparks: 40, sparkPx: 20, smoke: 22, plainOnly: true },
};
const v3 = (a) => new THREE.Vector3(...a);

const NOISE = `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { return 0.55 * n3(p) + 0.3 * n3(p * 2.1) + 0.15 * n3(p * 4.3); }`;

// a thin shell over the model with flowing wisps of frost (and a soft rim)
function shellMaterial(uni, st) {
  return new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: `uniform float uGrow; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main() { vP = position; vec3 p = position + normal * uGrow;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uBoost; uniform vec3 uC1; uniform vec3 uC2; varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
      void main() {
        float n = fbm(vP * 9.0 + vec3(0.0, -uT * ${st.flow.toFixed(2)}, uT * 0.45));
        float wisp = smoothstep(${st.cut[0].toFixed(2)}, ${st.cut[1].toFixed(2)}, n);                         // flowing streaks
        float rim = pow(1.0 - abs(dot(vN, vV)), 2.5);                  // brighter round the edges
        float a = clamp(wisp * 0.95 + rim * 0.45, 0.0, 1.0) * uBoost;
        vec3 c = mix(uC1, uC2, wisp);
        gl_FragColor = vec4(c * a * 1.35, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

const spriteTex = {};
function sparkTex(st) {
  const key = st.spark.join();
  if (spriteTex[key]) return spriteTex[key];
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, st.spark[0]); gr.addColorStop(1, st.spark[1]);
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(15, 2, 2, 28); g.fillRect(2, 15, 28, 2); // a little star
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (spriteTex[key] = t);
}
// a soft, lumpy puff of grey-green smoke
let puffTex = null;
function smokeTex() {
  if (puffTex) return puffTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  for (const [x, y, r] of [[32, 34, 22], [22, 28, 14], [42, 26, 15], [30, 20, 12], [40, 40, 13]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(78,98,90,0.32)'); gr.addColorStop(0.6, 'rgba(60,82,74,0.14)'); gr.addColorStop(1, 'rgba(50,70,62,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }
  puffTex = new THREE.CanvasTexture(c); puffTex.colorSpace = THREE.SRGBColorSpace;
  return puffTex;
}

const TRAIL_N = 14, TRAIL_LIFE = 0.2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Frost {
  constructor(item, { tip, base, style = 'frost' } = {}) {
    const st = this.st = STYLES[style] || STYLES.frost;
    this.item = item; this.t = 0;
    this.uni = { uT: { value: 0 }, uGrow: { value: 0.006 }, uBoost: { value: 1 }, uC1: { value: v3(st.c1) }, uC2: { value: v3(st.c2) } };
    const mat = shellMaterial(this.uni, st), verts = [];
    // (plainOnly: not over the model's own see-through smoke and haze cards, which would show as glowing rectangles)
    const plain = (o) => !st.plainOnly || ![].concat(o.material).some((m) => m && (m.map || m.transparent));
    const meshes = []; item.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.normal && plain(o)) meshes.push(o); });
    for (const o of meshes) {
      const s = new THREE.Mesh(o.geometry, mat); s.name = 'frost_shell'; s.renderOrder = 5; o.add(s);
      // sparkle spawn points: vertices in the item's own space
      const p = o.geometry.attributes.position, m = new THREE.Matrix4();
      o.updateWorldMatrix(true, false); item.updateWorldMatrix(true, false);
      m.copy(item.matrixWorld).invert().multiply(o.matrixWorld);
      for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 300))) verts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m));
    }
    this.verts = verts.length ? verts : [new THREE.Vector3()];
    // sparkles
    const N = st.sparks; this.sp = [];
    const pos = new Float32Array(N * 3), size = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    for (let i = 0; i < N; i++) this.sp.push(this.spawn({}, Math.random()));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: sparkTex(st) } },
      vertexShader: `attribute float size; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = size; gl_PointSize = ${st.sparkPx.toFixed(1)} * size / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main() { vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb * c.a * 1.6, c.a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.name = 'frost_sparkles'; this.points.frustumCulled = false; this.points.renderOrder = 6;
    item.add(this.points);
    if (st.smoke) this.makeSmoke(st.smoke);
    // swing trail (lives in the rig's space; filled from the blade's two edge points)
    this.tip = tip ? tip.clone() : new THREE.Vector3(0, 1, 0);
    this.base = base ? base.clone() : this.tip.clone().multiplyScalar(0.5);
    this.hist = [];
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
    tg.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2), 1));
    const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      uniforms: { uT: this.uni.uT, uC: { value: v3(st.trail) }, uHi: { value: v3(st.trailHi) } },
      vertexShader: `attribute float alpha; varying float vA; varying vec3 vP; void main() { vA = alpha; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform vec3 uC; uniform vec3 uHi; varying float vA; varying vec3 vP; ${NOISE}
        void main() { float n = fbm(vP * 14.0 + vec3(uT * 2.0, 0.0, 0.0)); float a = vA * (0.45 + 0.75 * smoothstep(0.35, 0.75, n));
          gl_FragColor = vec4(mix(uC, uHi, n) * a * 1.4, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.trail.name = 'frost_trail'; this.trail.frustumCulled = false; this.trail.visible = false; this.trail.renderOrder = 6;
  }

  // smoke: soft grey-green puffs that leave the blade, curl upward, swell and fade (normal blending)
  makeSmoke(N) {
    this.sm = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(N), 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(N), 1));
    for (let i = 0; i < N; i++) this.sm.push(this.spawnSmoke({}, Math.random()));
    this.smoke = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: smokeTex() } },
      vertexShader: `attribute float size; attribute float alpha; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = alpha; gl_PointSize = 62.0 * size / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main() { vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb, c.a * vA); }`,
      transparent: true, depthWrite: false,
    }));
    this.smoke.name = 'aura_smoke'; this.smoke.frustumCulled = false; this.smoke.renderOrder = 4;
    this.item.add(this.smoke);
  }
  spawnSmoke(s, age = 0) {
    // from the blade only (above the guard), so it streams off the edge
    let v = this.verts[(Math.random() * this.verts.length) | 0];
    for (let k = 0; k < 6 && v.y < 0.3; k++) v = this.verts[(Math.random() * this.verts.length) | 0];
    s.p = v.clone(); s.v = new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.05 + Math.random() * 0.07, (Math.random() - 0.5) * 0.06);
    s.life = 1.0 + Math.random() * 1.2; s.age = age * s.life; s.k = 0.6 + Math.random() * 0.6; s.sw = Math.random() * 6.28;
    return s;
  }
  updateSmoke(dt) {
    const g = this.smoke.geometry, pa = g.attributes.position, sa = g.attributes.size, aa = g.attributes.alpha;
    for (let i = 0; i < this.sm.length; i++) {
      const s = this.sm[i]; s.age += dt;
      if (s.age >= s.life) this.spawnSmoke(s);
      s.p.addScaledVector(s.v, dt); s.p.x += Math.sin(this.t * 1.7 + s.sw) * 0.012 * dt; // a slow curl
      const f = s.age / s.life;
      pa.setXYZ(i, s.p.x, s.p.y, s.p.z); sa.setX(i, s.k * (0.35 + 0.9 * f)); aa.setX(i, Math.sin(Math.PI * Math.min(1, f * 1.3)) * 0.7);
    }
    pa.needsUpdate = true; sa.needsUpdate = true; aa.needsUpdate = true;
  }

  spawn(s, age = 0) {
    const v = this.verts[(Math.random() * this.verts.length) | 0];
    s.p = v.clone(); s.v = new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.02 + Math.random() * 0.05, (Math.random() - 0.5) * 0.05);
    s.life = 0.5 + Math.random() * 0.9; s.age = age * s.life; s.ph = Math.random() * 6.28; s.k = 0.5 + Math.random() * 0.7;
    return s;
  }

  // swinging: the blade is moving fast (a swing or the dash), so it leaves a trail; rig: the trail's parent
  update(dt, swinging, rig) {
    this.t += dt; this.uni.uT.value = this.t;
    this.uni.uBoost.value += ((swinging ? 1.35 : 1) - this.uni.uBoost.value) * Math.min(1, dt * 8);
    const pa = this.points.geometry.attributes.position, sa = this.points.geometry.attributes.size;
    for (let i = 0; i < this.sp.length; i++) {
      const s = this.sp[i]; s.age += dt;
      if (s.age >= s.life) this.spawn(s);
      s.p.addScaledVector(s.v, dt);
      const f = s.age / s.life, tw = 0.55 + 0.45 * Math.sin(this.t * 14 + s.ph);
      pa.setXYZ(i, s.p.x, s.p.y, s.p.z); sa.setX(i, s.k * tw * Math.sin(Math.PI * f));
    }
    pa.needsUpdate = true; sa.needsUpdate = true;
    if (this.smoke) this.updateSmoke(dt);
    // trail: the blade's two edge points each frame, in the rig's space, dropped after TRAIL_LIFE
    if (!rig) return;
    if (swinging) {
      this.item.updateWorldMatrix(true, false);
      _a.copy(this.tip).applyMatrix4(this.item.matrixWorld); _b.copy(this.base).applyMatrix4(this.item.matrixWorld);
      rig.worldToLocal(_a); rig.worldToLocal(_b);
      this.hist.unshift({ a: _a.clone(), b: _b.clone(), age: 0 });
    }
    for (const h of this.hist) h.age += dt;
    while (this.hist.length && (this.hist.length > TRAIL_N || this.hist[this.hist.length - 1].age > TRAIL_LIFE)) this.hist.pop();
    const n = this.hist.length;
    this.trail.visible = n > 1;
    if (n < 2) return;
    const P = this.trail.geometry.attributes.position, A = this.trail.geometry.attributes.alpha;
    for (let i = 0; i < TRAIL_N; i++) {
      const h = this.hist[Math.min(i, n - 1)], k = i < n ? (1 - h.age / TRAIL_LIFE) * (1 - i / TRAIL_N) : 0;
      P.setXYZ(i * 2, h.a.x, h.a.y, h.a.z); P.setXYZ(i * 2 + 1, h.b.x, h.b.y, h.b.z);
      A.setX(i * 2, k * 0.95); A.setX(i * 2 + 1, k * 0.25);
    }
    P.needsUpdate = true; A.needsUpdate = true;
  }
}
