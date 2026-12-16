import * as THREE from 'three';

// Lava: a live liquid, not a texture. The surface is a shader: plates of cooling crust drift and jostle on slow
// currents, the molten channels between them glow and pulse, and the whole sheet heaves in gentle swells.
// On top of it, real 3D bubbles swell up from the surface near you, wobble, and pop, throwing out blobs of lava
// that arc and drop back in, with a flash where they burst.
// buildLava(L, size, bounds) -> { group, tick(t, dt, cameraPos) }

const lin = (hex) => new THREE.Color(hex); // (THREE.Color stores linear values; the shaders work in linear)

const NOISE = `
float lH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 lH2(vec2 p) { float n = lH(p); return vec2(n, lH(p + n + 19.19)); }
float lN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lH(i), lH(i + vec2(1, 0)), f.x), mix(lH(i + vec2(0, 1)), lH(i + vec2(1, 1)), f.x), f.y); }
float lFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * lN(p); p = p * 2.07 + 3.1; a *= 0.5; } return s; }
// moving cells: x = distance to the nearest seed, y = to the second nearest, z = the nearest cell's id
vec3 lVor(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), h = lH2(i + o);
    vec2 r = o + 0.5 + 0.36 * sin(t * 0.32 + 6.2831 * h) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = lH(i + o + 7.7); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float lSwell(vec2 w, float t) { return 0.09 * sin(w.x * 0.33 + t * 0.7) * cos(w.y * 0.29 - t * 0.55) + 0.05 * sin((w.x + w.y) * 0.8 + t * 1.3); }
`;

const VERT = `
uniform float uTime;
varying vec3 vW;
#include <fog_pars_vertex>
${NOISE}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += lSwell(w.xz, uTime);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = `
uniform float uTime; uniform vec3 uRockLo, uRockHi, uHot, uCore, uTint;
varying vec3 vW;
#include <fog_pars_fragment>
${NOISE}
// crust height at p: 0 in the channels, rising into a rounded plate
float lPlate(vec2 p, float t) { vec3 v = lVor(p, t); return smoothstep(0.04, 0.34, v.y - v.x); }
void main() {
  float t = uTime;
  vec2 p = vW.xz * 0.3;
  p += (vec2(lFbm(p * 0.35 + t * 0.03), lFbm(p * 0.35 + 7.0 - t * 0.025)) - 0.5) * 1.3 + vec2(t * 0.035, t * 0.018); // currents
  vec3 v = lVor(p, t);
  float edge = v.y - v.x;
  float crust = smoothstep(0.05, 0.16, edge);
  // light the plates like rounded rocks: height gradient from two extra samples
  float e = 0.02, h0 = lPlate(p, t);
  vec3 n = normalize(vec3((h0 - lPlate(p + vec2(e, 0.0), t)) * 2.2, 1.0, (h0 - lPlate(p + vec2(0.0, e), t)) * 2.2));
  float lit = 0.45 + 0.75 * max(0.0, dot(n, normalize(vec3(-0.55, 0.75, -0.35))));
  float grain = lFbm(p * 6.0 + v.z * 13.0);
  vec3 rock = mix(uRockLo, uRockHi, 0.35 + 0.45 * v.z + 0.3 * grain) * lit;
  rock += uHot * pow(1.0 - smoothstep(0.05, 0.2, edge), 2.0) * 0.9;                     // heat glowing up the plate rims
  float vein = smoothstep(0.035, 0.0, abs(lFbm(p * 3.0 + v.z * 5.0) - 0.5)) * 0.5;        // hairline cracks on the crust
  rock += uHot * vein * (0.5 + 0.5 * sin(t * 1.7 + v.z * 20.0));
  float pulse = 0.82 + 0.18 * sin(t * 2.1 + lFbm(p * 1.5) * 9.0);
  float c = 1.0 - smoothstep(0.0, 0.05, edge);
  vec3 molten = mix(uHot, uCore, c * 0.85 + 0.15 * lFbm(p * 4.0 - t * 0.6)) * (1.25 + 0.6 * c) * pulse;
  vec3 col = mix(molten, rock, crust);
  col = mix(col, col * uTint, 0.25);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// bubbles and splashes: hot in the middle, darker skin at the rim, with crust patches sliding over them
const BVERT = `
uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vO;
#include <fog_pars_vertex>
void main() {
  vO = position;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * w;
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BFRAG = `
uniform float uTime; uniform vec3 uRockLo, uHot, uCore;
varying vec3 vN; varying vec3 vV; varying vec3 vO;
#include <fog_pars_fragment>
float bH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bH(i), bH(i + vec3(1,0,0)), f.x), mix(bH(i + vec3(0,1,0)), bH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bH(i + vec3(0,0,1)), bH(i + vec3(1,0,1)), f.x), mix(bH(i + vec3(0,1,1)), bH(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float skin = smoothstep(0.55, 0.75, bN(vO * 3.5 + vec3(0.0, uTime * 0.8, 0.0)));
  vec3 col = mix(uCore * 1.6, uHot * 1.2, smoothstep(0.1, 0.7, f));
  col = mix(col, uRockLo * 1.6, skin * 0.75 + pow(f, 3.0) * 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const BUBBLES = 40, DROPS = 160, FLASHES = 24;
const rand = (a, b) => a + Math.random() * (b - a);

export function buildLava(L, size, bounds) {
  const group = new THREE.Group();
  const pal = {
    uRockLo: { value: lin('#3a0c04') }, uRockHi: { value: lin('#b5401a') },
    uHot: { value: lin('#ff6a10') }, uCore: { value: lin('#ffd84a') }, uTint: { value: lin(L.color || '#ff6a00') },
  };
  const uTime = { value: 0 };
  const segs = Math.max(32, Math.min(180, Math.round(size / 1.6)));
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(size, size, segs, segs), new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: VERT, fragmentShader: FRAG, fog: true,
  }));
  Object.assign(surf.material.uniforms, pal, { uTime });
  surf.rotation.x = -Math.PI / 2; surf.position.y = L.y;
  surf.userData.lava = true;
  group.add(surf);

  const bmat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: BVERT, fragmentShader: BFRAG, fog: true });
  Object.assign(bmat.uniforms, pal, { uTime });
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), bmat, BUBBLES);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), bmat, DROPS);
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTex() });
  const flashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), flashMat, FLASHES);
  flashes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLASHES * 3), 3);
  for (const m of [bubbles, drops, flashes]) { m.frustumCulled = false; m.count = 0; group.add(m); }

  const B = [], D = [], F = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const swell = (x, z, t) => 0.09 * Math.sin(x * 0.33 + t * 0.7) * Math.cos(z * 0.29 - t * 0.55) + 0.05 * Math.sin((x + z) * 0.8 + t * 1.3);
  let spawnAcc = 0;
  const half = size / 2;
  const inside = (x, z) => (bounds ? x > bounds.x0 + 1 && x < bounds.x1 - 1 && z > bounds.z0 + 1 && z < bounds.z1 - 1 : Math.abs(x) < half - 1 && Math.abs(z) < half - 1);

  function pop(b) {
    const n = Math.round(rand(5, 9) * Math.min(1.4, b.r / 0.45));
    for (let i = 0; i < n && D.length < DROPS; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(0.8, 2.6) * (0.6 + b.r);
      D.push({ x: b.x, y: b.y0 + b.r * 0.3, z: b.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(2.6, 5.2) * (0.7 + b.r * 0.6), r: rand(0.05, 0.12) * (0.6 + b.r) });
    }
    if (F.length < FLASHES) F.push({ x: b.x, z: b.z, y: b.y0 + 0.05, r: b.r, t: 0 });
  }

  function tick(t, dt, cam) {
    uTime.value = t;
    dt = Math.min(dt, 0.05);
    // spawn bubbles around the camera (only near enough to see)
    if (cam && cam.y > L.y - 2) {
      spawnAcc += dt * 7;
      while (spawnAcc > 1 && B.length < BUBBLES) {
        spawnAcc -= 1;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 30 + 2;
        const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
        if (!inside(x, z)) continue;
        const big = Math.random() < 0.2;
        B.push({ x, z, y0: L.y, r: big ? rand(0.55, 0.9) : rand(0.18, 0.45), life: big ? rand(1.8, 2.8) : rand(0.9, 1.8), t: 0, wob: Math.random() * 6 });
      }
      spawnAcc = Math.min(spawnAcc, 1);
    }
    // bubbles: swell up, wobble, then pop
    let n = 0;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) { pop(b); B.splice(i, 1); continue; }
      b.y0 = L.y + swell(b.x, b.z, t);
      const grow = 1 - Math.pow(1 - Math.min(1, k / 0.75), 3);         // eases up to full size...
      const strain = k > 0.85 ? 1 + (k - 0.85) * 0.9 : 1;                // ...then stretches just before it bursts
      const r = b.r * grow * strain, wob = 1 + Math.sin(t * 9 + b.wob) * 0.06;
      p3.set(b.x, b.y0 - r * 0.55 + r * 0.35 * grow, b.z);
      s3.set(r * wob, r * (2 - wob) * 0.85, r * wob);
      bubbles.setMatrixAt(n++, m4.compose(p3, q.identity(), s3));
    }
    bubbles.count = n; bubbles.instanceMatrix.needsUpdate = true;
    // splash blobs: fly, fall back in
    n = 0;
    for (let i = D.length - 1; i >= 0; i--) {
      const d = D[i];
      d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < L.y - d.r) { D.splice(i, 1); continue; }
      const st = Math.min(1.8, 1 + Math.abs(d.vy) * 0.08);
      p3.set(d.x, d.y, d.z); s3.set(d.r / Math.sqrt(st), d.r * st, d.r / Math.sqrt(st));
      drops.setMatrixAt(n++, m4.compose(p3, q.identity(), s3));
    }
    drops.count = n; drops.instanceMatrix.needsUpdate = true;
    // a brief glow where each bubble burst
    n = 0;
    for (let i = F.length - 1; i >= 0; i--) {
      const f = F[i]; f.t += dt;
      const k = f.t / 0.45;
      if (k >= 1) { F.splice(i, 1); continue; }
      p3.set(f.x, f.y, f.z); s3.setScalar(f.r * (2 + 4 * k));
      flashes.setMatrixAt(n, m4.compose(p3, flat, s3));
      const a = (1 - k) * (1 - k);
      flashes.instanceColor.setXYZ(n++, 1.0 * a, 0.62 * a, 0.2 * a);
    }
    flashes.count = n; flashes.instanceMatrix.needsUpdate = true; flashes.instanceColor.needsUpdate = true;
  }
  // something dropped in (crumbling platform pieces): a burst of blobs and a glow, sized r
  function splash(x, z, r = 0.6) { pop({ x, z, y0: L.y, r }); pop({ x, z, y0: L.y, r: r * 0.7 }); }
  return { group, tick, splash };
}

let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (GLOW = new THREE.CanvasTexture(c));
}
