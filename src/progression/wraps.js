import * as THREE from 'three';

// Gun wraps. Factory (none), the Leopard print (a tile cut from public/textures/wraps.webp, projected triplanar)
// and the procedural wraps further down, which are pure shaders.

const OUT = 512, BLEND = 128; // output tile size, cross-fade band
const SHEET = (typeof window !== 'undefined' && window.__BDN_WRAPS) || import.meta.env.BASE_URL + 'textures/wraps.webp';
const COLS = [15, 356, 695, 1034], ROWS = [15, 391, 763], TW = 327, TH = 324, INSET = 15;

const tiles = {};
function blankTex() {
  const c = document.createElement('canvas'); c.width = c.height = OUT;
  const g = c.getContext('2d'); g.fillStyle = '#8a8d96'; g.fillRect(0, 0, OUT, OUT); // neutral until the sheet loads
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
tiles.cheetah = blankTex();

// cut one tile and make it seamless: scale the crop to OUT + BLEND, then fade the first BLEND
// pixels of each axis into the pixels one tile further on, so the last column meets the first.
function seamlessTile(img, i, dst) {
  const W = OUT + BLEND;
  const c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d', { willReadFrequently: true });
  const x0 = COLS[i % 4] + INSET, y0 = ROWS[Math.floor(i / 4)] + INSET;
  g.drawImage(img, x0, y0, TW - INSET * 2, TH - INSET * 2, 0, 0, W, W);
  const src = g.getImageData(0, 0, W, W).data;
  const ease = (a) => a * a * (3 - 2 * a);
  const tmp = new Float32Array(OUT * W * 4); // fade across x
  for (let y = 0; y < W; y++) for (let x = 0; x < OUT; x++) {
    const o = (y * OUT + x) * 4, s = (y * W + x) * 4;
    if (x < BLEND) { const a = ease(x / BLEND), s2 = (y * W + x + OUT) * 4; for (let k = 0; k < 4; k++) tmp[o + k] = src[s2 + k] * (1 - a) + src[s + k] * a; }
    else for (let k = 0; k < 4; k++) tmp[o + k] = src[s + k];
  }
  const out = new ImageData(OUT, OUT); // fade across y
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    const o = (y * OUT + x) * 4, s = (y * OUT + x) * 4;
    if (y < BLEND) { const a = ease(y / BLEND), s2 = ((y + OUT) * OUT + x) * 4; for (let k = 0; k < 4; k++) out.data[o + k] = tmp[s2 + k] * (1 - a) + tmp[s + k] * a; }
    else for (let k = 0; k < 4; k++) out.data[o + k] = tmp[s + k];
  }
  dst.image.getContext('2d').putImageData(out, 0, 0);
  dst.needsUpdate = true;
}
if (typeof document !== 'undefined') {
  const img = new Image();
  img.onload = () => seamlessTile(img, 9, tiles.cheetah); // the Leopard print is tile 9 of the sheet
  img.src = SHEET;
}

// seamless sparkle field (black background): drawn 9 times so dots crossing an edge wrap around
const rnd = (seed) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
let SPARK = null;
function sparkTex() {
  if (SPARK) return SPARK;
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
  for (const dy of [-s, 0, s]) for (const dx of [-s, 0, s]) {
    const r = rnd(9);
    for (let i = 0; i < 90; i++) {
      const x = r() * s + dx, y = r() * s + dy, z = 1 + r() * 1.8, a = 0.5 + r() * 0.5;
      g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x - z / 2, y - z / 2, z, z);
      if (r() > 0.78) { g.fillRect(x - z * 3, y - 0.6, z * 6, 1.2); g.fillRect(x - 0.6, y - z * 3, 1.2, z * 6); } // star glints
    }
  }
  SPARK = new THREE.CanvasTexture(c); SPARK.wrapS = SPARK.wrapT = THREE.RepeatWrapping;
  return SPARK;
}

const LIVE = [];
const SHADER_KEY = 'bdn-wrap-v2';
// cfg: scale (tiles per metre), scroll [u,v] per second, glow {col,k,pow}, spark {col,k,scale,drift},
//      sweep {col,k,speed,width,hue}, pulse {speed,amt}, rough, metal, env
function wrapMat(id, cfg) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: cfg.rough ?? 0.45, metalness: cfg.metal ?? 0.1, envMapIntensity: cfg.env ?? 1 });
  const v3 = (c) => new THREE.Color(c ?? 0x000000);
  const u = {
    tWrap: { value: tiles[id] }, tSpark: { value: sparkTex() }, uTime: { value: 0 },
    uScale: { value: cfg.scale ?? 3 }, uScroll: { value: new THREE.Vector2(...(cfg.scroll || [0, 0])) },
    uGlowCol: { value: v3(cfg.glow?.col ?? 0xffffff) }, uGlow: { value: cfg.glow?.k ?? 0 }, uGlowPow: { value: cfg.glow?.pow ?? 2 },
    uSparkCol: { value: v3(cfg.spark?.col ?? 0xffffff) }, uSpark: { value: cfg.spark?.k ?? 0 }, uSparkScale: { value: cfg.spark?.scale ?? 6 },
    uSparkDrift: { value: new THREE.Vector2(...(cfg.spark?.drift || [0.02, 0.03])) },
    uSweepCol: { value: v3(cfg.sweep?.col ?? 0xffffff) }, uSweep: { value: cfg.sweep?.k ?? 0 }, uSweepSpeed: { value: cfg.sweep?.speed ?? 0.3 }, uSweepWidth: { value: cfg.sweep?.width ?? 0.08 },
    uPulseSpeed: { value: cfg.pulse?.speed ?? 0 }, uPulseAmt: { value: cfg.pulse?.amt ?? 0 },
    uRimCol: { value: v3(cfg.rim?.col ?? 0xffffff) }, uRim: { value: cfg.rim?.k ?? 0 }, uRimPow: { value: cfg.rim?.pow ?? 2.5 }, uGain: U.uGain,
  };
  m.userData.wrap = { id, cfg, u }; m.userData.glow = Math.max(cfg.glow?.k ?? 0, cfg.rim?.k ?? 0, cfg.spark?.k ?? 0, cfg.sweep?.k ?? 0) >= 0.5;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWrapP; varying vec3 vWrapN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWrapP = position; vWrapN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tWrap; uniform sampler2D tSpark; uniform float uRim, uRimPow, uGain; uniform vec3 uRimCol;
uniform float uTime, uScale, uGlow, uGlowPow, uSpark, uSparkScale, uSweep, uSweepSpeed, uSweepWidth, uPulseSpeed, uPulseAmt;
uniform vec2 uScroll, uSparkDrift; uniform vec3 uGlowCol, uSparkCol, uSweepCol;
varying vec3 vWrapP; varying vec3 vWrapN;
vec3 wrapTri(sampler2D t, vec3 p, vec2 off) {
  vec3 w = pow(abs(normalize(vWrapN)), vec3(4.0)); w /= (w.x + w.y + w.z);
  return texture2D(t, p.zy + off).rgb * w.x + texture2D(t, p.xz + off).rgb * w.y + texture2D(t, p.xy + off).rgb * w.z;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 wrapCol = wrapTri(tWrap, vWrapP * uScale, uScroll * uTime);
diffuseColor.rgb *= wrapCol;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wrapPulse = 1.0 + sin(uTime * uPulseSpeed) * uPulseAmt;
totalEmissiveRadiance += min(uGlowCol * pow(wrapCol, vec3(uGlowPow)) * uGlow * wrapPulse, vec3(1.6)); // capped: glows, never blows out
float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), uRimPow);
totalEmissiveRadiance += uRimCol * rimF * uRim * wrapPulse; // soft edge halo, like an LED glowing around the part
vec3 sp = wrapTri(tSpark, vWrapP * uSparkScale, uSparkDrift * uTime);
float tw = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 5.0 + dot(floor(vWrapP * uSparkScale * 6.0), vec3(12.9, 78.2, 37.7))));
totalEmissiveRadiance += uSparkCol * sp.r * uSpark * tw;
float sweepPh = fract(dot(vWrapP, normalize(vec3(1.0, 0.7, -0.6))) * 1.6 - uTime * uSweepSpeed);
totalEmissiveRadiance += uSweepCol * smoothstep(uSweepWidth, 0.0, abs(sweepPh - 0.5)) * uSweep;
totalEmissiveRadiance *= uGain;`);
  };
  m.customProgramCacheKey = () => SHADER_KEY;
  LIVE.push(m);
  return m;
}


// ---- procedural wraps. Every one is a shader over the gun's own shape: no textures, no UVs needed.
// Each wrapped mesh gets two vertex attributes, worked out once per geometry:
//   aGun  - the vertex in the gun's own space (metres, centred on the gun), so patterns run across the whole gun
//           instead of repeating on every part
//   aEdge - distance to the three sides of its triangle, with sides that aren't real edges (the diagonal of a flat
//           face, the seams of a smooth curve) pushed far away; the smallest of the three is the distance to the
//           nearest real edge, which is what draws the neon outlines.
const SHARP = Math.cos(35 * Math.PI / 180), FAR = 10;
const PREP = new WeakMap();
function prepGeometry(src, toGun, center, openEdges) {
  if (PREP.has(src)) return PREP.get(src);
  const g = src.index ? src.toNonIndexed() : src.clone();
  const P = g.attributes.position, n = P.count / 3;
  const v = (i) => new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i));
  const q = (i) => `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`;
  const fn = [], edges = new Map(), keys = new Array(P.count);
  for (let i = 0; i < P.count; i++) keys[i] = q(i);
  const ek = (a, b) => (keys[a] < keys[b] ? keys[a] + '|' + keys[b] : keys[b] + '|' + keys[a]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    A.copy(v(t * 3)); B.copy(v(t * 3 + 1)); C.copy(v(t * 3 + 2));
    fn.push(new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)).normalize());
    for (let k = 0; k < 3; k++) { const key = ek(t * 3 + (k + 1) % 3, t * 3 + (k + 2) % 3); (edges.get(key) || edges.set(key, []).get(key)).push(t); }
  }
  const edge = new Float32Array(P.count * 3), gun = new Float32Array(P.count * 3);
  for (let t = 0; t < n; t++) {
    const p = [v(t * 3), v(t * 3 + 1), v(t * 3 + 2)];
    const area2 = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0])).length();
    for (let k = 0; k < 3; k++) {
      const a = (k + 1) % 3, b = (k + 2) % 3, len = p[a].distanceTo(p[b]);
      const h = area2 > 1e-12 && len > 1e-9 ? area2 / len : FAR; // distance from vertex k to the side opposite it
      // a real edge is a crease between two faces; an unshared side is usually a modelling seam (a T-junction where
      // a long side meets two short ones), so it only counts on open sheets (openEdges)
      const others = edges.get(ek(t * 3 + a, t * 3 + b)).filter((o) => o !== t);
      const sharp = others.length ? others.some((o) => fn[t].dot(fn[o]) < SHARP) : openEdges;
      for (let j = 0; j < 3; j++) edge[(t * 3 + j) * 3 + k] = (j === k ? h : 0) + (sharp ? 0 : FAR);
    }
  }
  const w = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { w.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(toGun).sub(center); gun[i * 3] = w.x; gun[i * 3 + 1] = w.y; gun[i * 3 + 2] = w.z; }
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 3));
  g.setAttribute('aGun', new THREE.BufferAttribute(gun, 3));
  PREP.set(src, g);
  return g;
}
// swap the geometry of every mesh wearing a procedural wrap for its prepared copy
export function prepareWrapped(root, meshes, openEdges = false) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  for (const o of meshes) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); box.union(tmp); }
  const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  for (const o of meshes) o.geometry = prepGeometry(o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), center, openEdges);
}

const GLSL = `
uniform float uTime; uniform float uGain;
varying vec3 vEdge; varying vec3 vGun;
float wH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wH(i), wH(i + vec3(1,0,0)), f.x), mix(wH(i + vec3(0,1,0)), wH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wH(i + vec3(0,0,1)), wH(i + vec3(1,0,1)), f.x), mix(wH(i + vec3(0,1,1)), wH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float wFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * wN(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
vec2 wVor(vec3 p) { vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(x, y, z), r = o + vec3(wH(i + o), wH(i + o + 17.0), wH(i + o + 31.0)) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d1), sqrt(d2)); }
vec3 wHsv(float h, float s, float v) { vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
float wTw(vec3 p, float T) { // twinkling glints: a few cells light up at a time
  vec3 c = floor(p); float h = wH(c); vec3 f = fract(p) - 0.5;
  return step(0.93, h) * smoothstep(0.22, 0.0, length(f)) * max(0.0, sin(T * (2.0 + h * 4.0) + h * 40.0)); }
`;
const U = { uTime: { value: 0 }, uGain: { value: 1 } }; // uGain: how much of a wrap's light feeds the glow pass (1 on screen)
export function setWrapGlowGain(g) { U.uGain.value = g; }
const LIVE_P = [];
function procMat(id, recipe, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2, transparent: !!opts.see, depthWrite: !opts.see, side: opts.see ? THREE.DoubleSide : THREE.FrontSide });
  m.envMapIntensity = opts.env ?? 1; // dark and glowing wraps reflect the room less, or it washes them out
  m.userData.wrap = { id, proc: true }; m.userData.glow = /wEmit/.test(recipe); // anything that gives off light gets real glow
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uGain = U.uGain;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aEdge; attribute vec3 aGun; varying vec3 vEdge; varying vec3 vGun;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vGun = aGun;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 P = vGun; float E = min(min(vEdge.x, vEdge.y), vEdge.z); float T = uTime;
vec3 GN = normalize(cross(dFdx(vGun), dFdy(vGun)));
vec3 wBase = vec3(0.5); float wRough = 0.5; float wMetal = 0.2; vec3 wEmit = vec3(0.0); float wAlpha = 1.0; vec3 wRim = vec3(0.0); float wRimPow = 3.0;
${recipe}
diffuseColor.rgb = pow(max(wBase, vec3(0.0)), vec3(2.2)); diffuseColor.a *= wAlpha; // (recipes pick colours as on screen; lighting works in linear)`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = wMetal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), wRimPow);
totalEmissiveRadiance += wEmit + wRim * wF;
totalEmissiveRadiance *= uGain;
${opts.see ? 'diffuseColor.a = clamp(diffuseColor.a + wF * 0.5, 0.0, 1.0);' : ''}`);
  };
  m.customProgramCacheKey = () => 'bdn-wrap3-' + id;
  LIVE_P.push(m);
  return m;
}
// neon edge: a bright core line plus a soft glow running in from it (fx/glow.js adds the real halo on top)
const NEON = (col, k0, w = '0.0045') => { const k = Number(k0).toFixed(2); return `{ float ec = smoothstep(${w}, ${w} * 0.35, E), eg = exp(-E / (${w} * 1.1)); wEmit += ${col} * (ec * ${k} + eg * ${k} * 0.22); wBase = mix(wBase, ${col}, ec * 0.6); }`; };

// The wraps (our own takes on the references). Recipes write wBase / wRough / wMetal / wEmit / wRim / wAlpha.
const RECIPES = {
  // a black body with a white-hot disc of light swirling round the middle of the gun, lavender at its edges
  accretion: [`
float r = length(P.yz * vec2(1.6, 1.0)), th = atan(P.y, P.z);
float arms = pow(0.5 + 0.5 * sin(th * 2.0 + log(r + 0.02) * 9.0 - T * 2.6), 3.0);
float disc = smoothstep(0.34, 0.0, r) * (0.35 + 0.65 * arms) + exp(-r * 18.0) * 1.4;
float dust = wFbm(vec3(P.z * 9.0 - T * 0.4, P.y * 9.0, P.x * 9.0));
wBase = mix(vec3(0.015, 0.01, 0.03), vec3(0.09, 0.06, 0.16), dust * 0.8); wRough = 0.3; wMetal = 0.55;
vec3 hot = mix(vec3(0.62, 0.48, 1.0), vec3(1.0, 0.97, 1.0), clamp(disc - 0.35, 0.0, 1.0));
wEmit += hot * disc * 2.2 + vec3(0.35, 0.22, 0.7) * dust * dust * 0.35;
${NEON('vec3(0.92, 0.86, 1.0)', 1.6)}
wRim = vec3(0.7, 0.55, 1.0) * 0.41; wRimPow = 3.5;`, { env: 0.15 }],
  // black with violet-blue ink drifting across it and glowing blue edges
  arcane: [`
vec3 q = P * 7.0 + vec3(0.0, T * 0.12, T * 0.2);
q += vec3(wFbm(q * 0.7 + T * 0.05), wFbm(q * 0.7 + 4.0), wFbm(q * 0.7 + 9.0)) * 1.6;
float ink = smoothstep(0.52, 0.6, wFbm(q)), core = smoothstep(0.62, 0.75, wFbm(q));
wBase = mix(vec3(0.008, 0.008, 0.02), vec3(0.42, 0.38, 0.95), ink); wRough = 0.55; wMetal = 0.15;
wEmit += vec3(0.32, 0.26, 1.0) * ink * (0.7 + 0.3 * sin(T * 2.0 + P.z * 8.0)) + vec3(0.6, 0.6, 1.0) * core * 0.8;
${NEON('vec3(0.2, 0.45, 1.0)', 1.4)}
wRim = vec3(0.3, 0.45, 1.0) * 0.45; wRimPow = 3.5;`, { env: 0.1 }],
  // every colour at once, the rainbow sliding down the gun
  chromatic: [`
float h = fract(P.z * 1.1 + P.y * 0.7 - T * 0.22 + wFbm(P * 3.0) * 0.25);
float spk = step(0.82, wN(P * 70.0));
vec3 c = wHsv(h, 0.88, 1.0);
wBase = mix(c, wHsv(fract(h + 0.12), 0.9, 0.75), spk * 0.7); wRough = 0.22; wMetal = 0.15;
wEmit += c * 0.22;
${NEON('wHsv(fract(h + 0.5), 0.6, 1.0)', 0.9, '0.0035')}
wRim = vec3(1.0) * 0.14; wRimPow = 3.5;`, { env: 0.5 }],
  // frosted ice: pale and glassy, hairline cracks, glints, and a cold blue glow round every edge
  glacier: [`
vec2 v = wVor(P * 28.0); float crack = smoothstep(0.06, 0.0, v.y - v.x);
float fr = wFbm(P * 16.0);
wBase = mix(vec3(0.52, 0.7, 0.86), vec3(0.8, 0.9, 0.98), fr); wBase = mix(wBase, vec3(0.35, 0.65, 0.95), crack * 0.7);
wRough = 0.14 + fr * 0.2; wMetal = 0.08;
wEmit += vec3(0.1, 0.25, 0.4) * 0.3 + vec3(0.5, 0.85, 1.0) * crack * 0.4 + vec3(1.0) * wTw(P * 90.0, T) * 2.5;
${NEON('vec3(0.35, 0.8, 1.0)', 1.2, '0.006')}
wRim = vec3(0.5, 0.85, 1.0) * 0.59; wRimPow = 3.5;`, { env: 0.6 }],
  // a slowly turning purple nebula with tiny stars, edged in hot magenta light that breathes
  darkmatter: [`
vec3 q = P * 5.0 + vec3(T * 0.06, -T * 0.04, T * 0.05);
float n = wFbm(q + wFbm(q * 1.3) * 1.5);
wBase = mix(vec3(0.01, 0.0, 0.02), vec3(0.22, 0.04, 0.34), n * n * 1.2); wRough = 0.6; wMetal = 0.15;
wEmit += vec3(0.4, 0.05, 0.6) * pow(n, 3.0) * 0.45 + vec3(1.0, 0.85, 1.0) * wTw(P * 120.0, T * 0.6) * 1.6;
float pulse = 0.8 + 0.2 * sin(T * 2.2);
${NEON('vec3(0.85, 0.2, 1.0) * pulse', 1.5)}
wRim = vec3(0.75, 0.2, 1.0) * 0.41; wRimPow = 3.5;`, { env: 0.1 }],
  // pattern-welded steel: dark folded layers rippling along the metal, with a light sweep
  damascus: [`
float f = wFbm(P * 6.0) * 7.0 + P.y * 26.0 + sin(P.z * 22.0) * 0.8;
float band = abs(fract(f) - 0.5) * 2.0;
float layer = smoothstep(0.25, 0.75, band);
wBase = mix(vec3(0.02, 0.02, 0.025), vec3(0.3, 0.3, 0.32), layer); wRough = mix(0.42, 0.22, layer); wMetal = 0.9;
float sw = fract(dot(P, normalize(vec3(0.3, 0.7, -1.0))) * 1.3 - T * 0.25);
wEmit += vec3(0.55, 0.57, 0.62) * smoothstep(0.06, 0.0, abs(sw - 0.5)) * 0.25 * layer;`],
  // see-through blue light: scanlines rolling up, a flicker, bright edges
  hologram: [`
float scan = 0.55 + 0.45 * sin(P.y * 260.0 - T * 7.0);
float band = smoothstep(0.0, 0.03, abs(fract(P.y * 2.0 - T * 0.35) - 0.5) - 0.42);
float flick = 0.9 + 0.1 * sin(T * 37.0) * sin(T * 13.0);
wBase = vec3(0.02, 0.08, 0.16); wRough = 0.4; wMetal = 0.0;
wEmit += vec3(0.22, 0.62, 1.0) * (0.55 * scan + 0.6 * band) * flick;
wAlpha = 0.32 + 0.18 * scan;
{ float ec = smoothstep(0.005, 0.0015, E); wEmit += vec3(0.6, 0.9, 1.0) * ec * 2.2; wAlpha = max(wAlpha, ec); }
wRim = vec3(0.35, 0.75, 1.0) * 0.63; wRimPow = 3.5;`, { see: true, env: 0 }],
  // white diamond-plate scales that catch the light one by one, framed in glowing gold
  diamond: [`
vec3 an = abs(GN); vec2 uv = an.x > an.y && an.x > an.z ? P.zy : an.y > an.z ? P.xz : P.xy;
uv = mat2(0.7071, -0.7071, 0.7071, 0.7071) * uv * 55.0;
vec2 c = floor(uv), f = fract(uv) - 0.5;
float face = step(abs(f.x), abs(f.y)) * sign(f.y) + step(abs(f.y), abs(f.x)) * sign(f.x) * 2.0; // which of the 4 facets
float shade = 0.74 + 0.1 * face + 0.08 * wH(vec3(c, 3.0));
float seam = smoothstep(0.44, 0.5, max(abs(f.x), abs(f.y)));
wBase = vec3(0.86, 0.87, 0.92) * shade * (1.0 - seam * 0.4); wRough = 0.12; wMetal = 0.2;
float gl = wTw(vec3(c, 0.0) + 0.5, T * 1.5);
wEmit += vec3(1.0, 0.98, 0.92) * gl * 1.5;
${NEON('vec3(1.0, 0.58, 0.08)', 1.0, '0.0055')}
wRim = vec3(1.0, 0.75, 0.3) * 0.50; wRimPow = 3.5;`, { env: 0.6 }],
};

export function tickWraps(t) {
  U.uTime.value = t;
  for (const m of LIVE) m.userData.wrap.u.uTime.value = t;
}

export const WRAPS = {
  none: { name: 'Factory', desc: 'Plain finish.', mat: null },
  cheetah: { name: 'Leopard', desc: 'Golden leopard print with a satin sheen.', mat: () => wrapMat('cheetah', {
    scale: 8, rough: 0.45, metal: 0.1,
    sweep: { col: 0xffdca0, k: 0.3, speed: 0.2, width: 0.1 } }) },
  glacier: { name: 'Glacier', desc: 'Frosted ice with a cold blue glow on every edge.' },
  hologram: { name: 'Hologram', desc: 'See-through blue light with rolling scanlines.' },
  chromatic: { name: 'Chromatic', desc: 'Every colour at once, always shifting.' },
  damascus: { name: 'Black Damascus', desc: 'Folded black steel, rippling with layers.' },
  arcane: { name: 'Arcane', desc: 'Black, with violet ink drifting over it and blue-lit edges.' },
  darkmatter: { name: 'Dark Matter', desc: 'A purple nebula edged in hot magenta light.' },
  accretion: { name: 'Accretion', desc: 'A white-hot disc of light swirls round a black body.' },
  diamond: { name: 'Diamond', desc: 'White diamond scales framed in glowing gold.' },
};
for (const [id, r] of Object.entries(RECIPES)) WRAPS[id].mat = () => procMat(id, r[0], r[1]);

const MATS = {};
export const wrapMaterialFor = (id) => (WRAPS[id] && WRAPS[id].mat ? (MATS[id] || (MATS[id] = WRAPS[id].mat())) : null);
export const isProcWrap = (id) => !!RECIPES[id];
