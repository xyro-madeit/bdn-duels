import * as THREE from 'three';

// Gun wraps. The artwork is one sheet (public/textures/wraps.webp, 4 x 3 tiles). At start-up each
// tile is cut out, its rounded corners trimmed, and its edges cross-faded with the opposite edge so
// it repeats without seams. The gun models have no UVs, so the shader projects the tile triplanar in
// object space, then layers the wrap's effects on top: self-glow, twinkling sparkles, light sweeps,
// colour pulses and scrolling. tickWraps(t) drives the animation (called every frame).

const ORDER = ['neon', 'arctic', 'jungle', 'carbon', 'candy', 'chrome', 'galaxy', 'lava', 'lilac', 'cheetah', 'gold'];
const COLS = [15, 356, 695, 1034], ROWS = [15, 391, 763], TW = 327, TH = 324, INSET = 15;
const OUT = 512, BLEND = 128; // output tile size, cross-fade band
const SHEET = (typeof window !== 'undefined' && window.__BDN_WRAPS) || import.meta.env.BASE_URL + 'textures/wraps.webp';

const tiles = {};
function blankTex() {
  const c = document.createElement('canvas'); c.width = c.height = OUT;
  const g = c.getContext('2d'); g.fillStyle = '#8a8d96'; g.fillRect(0, 0, OUT, OUT); // neutral until the sheet loads
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
for (const id of ORDER) tiles[id] = blankTex();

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
  img.onload = () => ORDER.forEach((id, i) => seamlessTile(img, i, tiles[id]));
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
    uRimCol: { value: v3(cfg.rim?.col ?? 0xffffff) }, uRim: { value: cfg.rim?.k ?? 0 }, uRimPow: { value: cfg.rim?.pow ?? 2.5 },
  };
  m.userData.wrap = { id, cfg, u };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWrapP; varying vec3 vWrapN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWrapP = position; vWrapN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tWrap; uniform sampler2D tSpark; uniform float uRim, uRimPow; uniform vec3 uRimCol;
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
totalEmissiveRadiance += uSweepCol * smoothstep(uSweepWidth, 0.0, abs(sweepPh - 0.5)) * uSweep;`);
  };
  m.customProgramCacheKey = () => SHADER_KEY;
  LIVE.push(m);
  return m;
}

const hue = new THREE.Color();
export function tickWraps(t) {
  for (const m of LIVE) {
    const { u, cfg } = m.userData.wrap;
    u.uTime.value = t;
    if (cfg.sweep?.hue) u.uSweepCol.value.copy(hue.setHSL((t * 0.12) % 1, 0.8, 0.55)); // oil-slick: the sheen cycles through colours
  }
}

export const WRAPS = {
  none: { name: 'Factory', desc: 'Plain finish.', mat: null },
  neon: { name: 'Neon Runner', desc: 'Teal and pink light trails race along the gun.', mat: () => wrapMat('neon', {
    scale: 5, scroll: [0.22, 0.22], rough: 0.35, metal: 0.25,
    glow: { col: 0xffffff, k: 1.2, pow: 2.6 }, rim: { col: 0x40f0ff, k: 0.18, pow: 3 }, pulse: { speed: 6, amt: 0.25 }, sweep: { col: 0x7ff6ff, k: 0.35, speed: 0.6, width: 0.05 } }) },
  arctic: { name: 'Arctic Camo', desc: 'Snow-field camo with drifting frost glints.', mat: () => wrapMat('arctic', {
    scale: 4.5, scroll: [0.01, 0.015], rough: 0.6,
    spark: { col: 0xd7efff, k: 2.2, scale: 5, drift: [0.03, 0.05] }, sweep: { col: 0xbfe6ff, k: 0.18, speed: 0.15, width: 0.12 } }) },
  jungle: { name: 'Jungle Camo', desc: 'Woodland camo under drifting leaf light.', mat: () => wrapMat('jungle', {
    scale: 4.5, scroll: [0.012, 0.006], rough: 0.7,
    sweep: { col: 0x9adf6a, k: 0.16, speed: 0.08, width: 0.2 } }) },
  carbon: { name: 'Carbon Weave', desc: 'Woven carbon fiber with a light sweep.', mat: () => wrapMat('carbon', {
    scale: 6, rough: 0.28, metal: 0.45,
    sweep: { col: 0xa9c4ff, k: 0.7, speed: 0.35, width: 0.05 } }) },
  candy: { name: 'Candy Cane', desc: 'Glossy candy stripes, always turning.', mat: () => wrapMat('candy', {
    scale: 5, scroll: [0.14, 0], rough: 0.18, metal: 0.05,
    sweep: { col: 0xffffff, k: 0.35, speed: 0.4, width: 0.06 }, spark: { col: 0xffd6e4, k: 0.6, scale: 7 } }) },
  chrome: { name: 'Chrome', desc: 'Liquid mirror chrome with an oil-slick sheen.', mat: () => wrapMat('chrome', {
    scale: 3, scroll: [0.05, 0.02], rough: 0.06, metal: 1, env: 1.6,
    sweep: { col: 0xffffff, k: 0.55, speed: 0.25, width: 0.14, hue: true } }) },
  galaxy: { name: 'Galaxy', desc: 'Drifting nebula with twinkling stars.', mat: () => wrapMat('galaxy', {
    scale: 3.5, scroll: [0.02, 0.008], rough: 0.3, metal: 0.25,
    glow: { col: 0xd9a6ff, k: 1.1, pow: 2.4 }, rim: { col: 0x9a6bff, k: 0.4, pow: 3 }, pulse: { speed: 2.5, amt: 0.2 }, spark: { col: 0xffffff, k: 3, scale: 6, drift: [-0.01, 0.015] } }) },
  lava: { name: 'Molten', desc: 'Cooling rock; the cracks pulse and flow.', mat: () => wrapMat('lava', {
    scale: 4.5, scroll: [0, 0.03], rough: 0.8,
    glow: { col: 0xffb060, k: 3.2, pow: 3.2 }, rim: { col: 0xff6a1a, k: 0.35, pow: 3 }, pulse: { speed: 2.2, amt: 0.4 }, spark: { col: 0xff7a20, k: 1.2, scale: 5, drift: [0, 0.12] } }) },
  lilac: { name: 'Neon Lilac', desc: 'Light-purple glow with a pulsing circuit grid.', mat: () => wrapMat('lilac', {
    scale: 5, scroll: [0, 0.03], rough: 0.3, metal: 0.2,
    glow: { col: 0xf0d0ff, k: 2.2, pow: 3.2 }, rim: { col: 0xb97dff, k: 1.1, pow: 2.2 }, pulse: { speed: 3.2, amt: 0.3 }, sweep: { col: 0xd9a8ff, k: 0.35, speed: 0.55, width: 0.04 } }) },
  cheetah: { name: 'Cheetah', desc: 'Golden cheetah print with a satin sheen.', mat: () => wrapMat('cheetah', {
    scale: 8, rough: 0.45, metal: 0.1,
    sweep: { col: 0xffdca0, k: 0.3, speed: 0.2, width: 0.1 } }) },
  gold: { name: 'Solid Gold', desc: 'Max level. Mirror gold that sparkles.', mat: () => wrapMat('gold', {
    scale: 4, scroll: [0.03, 0.01], rough: 0.12, metal: 1, env: 1.6,
    spark: { col: 0xfff0b0, k: 3.2, scale: 7, drift: [0.05, -0.035] }, sweep: { col: 0xfff6d8, k: 0.6, speed: 0.3, width: 0.06 } }) },
};

// ---- 2D swatch: the wrap's texture drawn flat at 1:1, animated the way it moves on the gun
// (scroll, glow pulse, twinkling sparkles, light sweep). Used by the locker cards.
const MATS = {};
export const wrapMaterialFor = (id) => (WRAPS[id] && WRAPS[id].mat ? (MATS[id] || (MATS[id] = WRAPS[id].mat())) : null);
export function drawSwatch(ctx, id, t, size) {
  const cfg = wrapMaterialFor(id)?.userData.wrap.cfg; const tile = tiles[id];
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  if (!cfg || !tile) { // Factory: plain gun-metal
    const g = ctx.createLinearGradient(0, 0, size, size); g.addColorStop(0, '#4a4f59'); g.addColorStop(1, '#23262c'); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size); return;
  }
  const scroll = cfg.scroll || [0, 0], rep = 2, cell = size / rep;
  const ox = (((scroll[0] * t) % 1) + 1) % 1 * cell, oy = (((scroll[1] * t) % 1) + 1) % 1 * cell;
  const paint = () => { for (let y = -1; y <= rep; y++) for (let x = -1; x <= rep; x++) ctx.drawImage(tile.image, x * cell + ox, y * cell - oy, cell + 1, cell + 1); };
  paint();
  if (cfg.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(0.55, cfg.glow.k * 0.16 * (1 + Math.sin(t * (cfg.pulse?.speed || 0)) * (cfg.pulse?.amt || 0))); paint(); }
  ctx.globalAlpha = 1;
  if (cfg.spark) { // sparkles: a deterministic field of dots that twinkle and drift
    ctx.globalCompositeOperation = 'lighter';
    const r = rnd(7), n = Math.round(30 * cfg.spark.k);
    for (let i = 0; i < n; i++) {
      const x = (((r() + (cfg.spark.drift?.[0] || 0) * t * 2) % 1) + 1) % 1 * size, y = (((r() + (cfg.spark.drift?.[1] || 0) * t * 2) % 1) + 1) % 1 * size, ph = r() * 9;
      const a = Math.max(0, Math.sin(t * 4 + ph)) * 0.9, z = 1.5 + r() * 2.2;
      ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x - z / 2, y - z / 2, z, z);
      if (r() > 0.7) { ctx.fillRect(x - z * 3, y - 0.5, z * 6, 1); ctx.fillRect(x - 0.5, y - z * 3, 1, z * 6); }
    }
  }
  if (cfg.sweep) { // diagonal band of light moving across
    const ph = (t * cfg.sweep.speed * 1.4) % 1.4 - 0.2, w = size * Math.max(0.08, cfg.sweep.width * 2);
    const x = ph * size * 1.6 - size * 0.3, c = '#' + new THREE.Color(cfg.sweep.hue ? hue.setHSL((t * 0.12) % 1, 0.8, 0.6) : (cfg.sweep.col ?? 0xffffff)).getHexString();
    const g = ctx.createLinearGradient(x - w, 0, x + w, size * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, c + 'cc'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, cfg.sweep.k * 1.3); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size); ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = 'source-over';
}
