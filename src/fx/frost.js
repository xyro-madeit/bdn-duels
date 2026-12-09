import * as THREE from 'three';

// Frost aura for an item in hand (the Crystal Scythe, from the user's clips): icy white-cyan energy flowing over the
// whole model, sparkles that twinkle and drift off it, and a frosty streak behind the blade while it swings.
// Everything is unlit and additive, so the hand-held glow (fx/glow.js) blooms it.
//   const f = new Frost(item, { tip, base }); rig.add(f.trail);  ...  f.update(dt, swinging, rig) every frame

const NOISE = `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { return 0.55 * n3(p) + 0.3 * n3(p * 2.1) + 0.15 * n3(p * 4.3); }`;

// a thin shell over the model with flowing wisps of frost (and a soft rim)
function shellMaterial(uni) {
  return new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: `uniform float uGrow; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main() { vP = position; vec3 p = position + normal * uGrow;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uBoost; varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
      void main() {
        float n = fbm(vP * 9.0 + vec3(0.0, -uT * 0.9, uT * 0.45));
        float wisp = smoothstep(0.5, 0.78, n);                         // flowing streaks
        float rim = pow(1.0 - abs(dot(vN, vV)), 2.5);                  // brighter round the edges
        float a = clamp(wisp * 0.95 + rim * 0.45, 0.0, 1.0) * uBoost;
        vec3 c = mix(vec3(0.35, 0.8, 1.0), vec3(0.92, 1.0, 1.0), wisp);
        gl_FragColor = vec4(c * a * 1.35, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

let spriteTex = null;
function sparkTex() {
  if (spriteTex) return spriteTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(200,245,255,0.9)'); gr.addColorStop(1, 'rgba(120,220,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(15, 2, 2, 28); g.fillRect(2, 15, 28, 2); // a little star
  spriteTex = new THREE.CanvasTexture(c); spriteTex.colorSpace = THREE.SRGBColorSpace;
  return spriteTex;
}

const TRAIL_N = 14, TRAIL_LIFE = 0.2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Frost {
  constructor(item, { tip, base } = {}) {
    this.item = item; this.t = 0;
    this.uni = { uT: { value: 0 }, uGrow: { value: 0.006 }, uBoost: { value: 1 } };
    const mat = shellMaterial(this.uni), verts = [];
    const meshes = []; item.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.normal) meshes.push(o); });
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
    const N = 70; this.sp = [];
    const pos = new Float32Array(N * 3), size = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    for (let i = 0; i < N; i++) this.sp.push(this.spawn({}, Math.random()));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: sparkTex() } },
      vertexShader: `attribute float size; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = size; gl_PointSize = 34.0 * size / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main() { vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb * c.a * 1.6, c.a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.name = 'frost_sparkles'; this.points.frustumCulled = false; this.points.renderOrder = 6;
    item.add(this.points);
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
      uniforms: { uT: this.uni.uT },
      vertexShader: `attribute float alpha; varying float vA; varying vec3 vP; void main() { vA = alpha; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying float vA; varying vec3 vP; ${NOISE}
        void main() { float n = fbm(vP * 14.0 + vec3(uT * 2.0, 0.0, 0.0)); float a = vA * (0.45 + 0.75 * smoothstep(0.35, 0.75, n));
          gl_FragColor = vec4(mix(vec3(0.4, 0.85, 1.0), vec3(1.0), n) * a * 1.4, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.trail.name = 'frost_trail'; this.trail.frustumCulled = false; this.trail.visible = false; this.trail.renderOrder = 6;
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
