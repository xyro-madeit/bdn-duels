import * as THREE from 'three';
import { tileFbm, NOISE_GLSL } from './noise.js';

// Everything that makes a flat painted surface react to light:
//   detailMaps(canvas, look)  normal, roughness and ambient-occlusion maps worked out from the drawn texture
//   enhance(material, opts)   large-scale world noise (so tiles don't look stamped), planar floor reflections,
//                             puddles, and light passing through soft materials (subsurface scattering)
//   softShadows()             shadow edges that are crisp at the contact point and blur with distance

// How each surface kind reads as relief: depth = how strongly drawn lines become dents, grain = fine noise bumps,
// ao = darkness in the dents, wear = how much roughness varies across the tile.
export const RELIEF = {
  grid: { depth: 2.6, grain: 0.05, ao: 0.8, wear: 0.16, rough: 0.5 }, gridwall: { depth: 2.4, grain: 0.05, ao: 0.8, wear: 0.16, rough: 0.6 }, gridfloor: { depth: 2.6, grain: 0.05, ao: 0.8, wear: 0.2, rough: 0.42 },
  concrete: { depth: 1.6, grain: 0.5, ao: 0.6, wear: 0.3 }, floor: { depth: 1.8, grain: 0.45, ao: 0.7, wear: 0.4, rough: 0.62 },
  container: { depth: 5, grain: 0.15, ao: 0.9, wear: 0.35 }, wood: { depth: 2.4, grain: 0.3, ao: 0.8, wear: 0.3 }, steel: { depth: 0.8, grain: 0.1, ao: 0.4, wear: 0.5 },
  brick: { depth: 3.4, grain: 0.5, ao: 0.9, wear: 0.2 }, sandstone: { depth: 3, grain: 0.7, ao: 0.8, wear: 0.15 }, stone: { depth: 2.4, grain: 0.4, ao: 0.7, wear: 0.3 },
  asphalt: { depth: 1.6, grain: 1, ao: 0.6, wear: 0.3 }, sand: { depth: 0.8, grain: 0.9, ao: 0.3, wear: 0.1 }, grass: { depth: 1.6, grain: 0.8, ao: 0.6, wear: 0.1 },
  carpet: { depth: 1.2, grain: 0.9, ao: 0.5, wear: 0 }, wallpaper: { depth: 0.9, grain: 0.25, ao: 0.3, wear: 0.15 }, plain: { depth: 0.6, grain: 0.35, ao: 0.2, wear: 0.15 }, ceiling: { depth: 0.8, grain: 0.7, ao: 0.4, wear: 0 },
  toon: { depth: 3, grain: 0.18, ao: 0.8, wear: 0.15 },
};
export const reliefOf = (kind) => RELIEF[kind] || (kind.startsWith('toon:') ? RELIEF.toon : null);

function wrapBlur(src, n, r) { // box blur that wraps at the edges (two passes)
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n), w = 1 / (r * 2 + 1);
  for (const [a, b, sx, sy] of [[src, tmp, 1, n], [tmp, out, n, 1]]) {
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[j * sy + ((k + n) % n) * sx];
      for (let i = 0; i < n; i++) { b[j * sy + i * sx] = sum * w; sum += a[j * sy + ((i + r + 1) % n) * sx] - a[j * sy + ((i - r + n) % n) * sx]; }
    }
  }
  return out;
}

const tex = (data, n) => {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
};

export function detailMaps(canvas, look, seed = 1) {
  const n = canvas.width, px = canvas.getContext('2d').getImageData(0, 0, n, n).data;
  const lum = new Float32Array(n * n);
  // DataTextures are stored bottom row first and the canvas top row first: flip here so all maps line up
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = ((n - 1 - y) * n + x) * 4; lum[y * n + x] = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255; }
  const h = wrapBlur(lum, n, 1), wide = wrapBlur(lum, n, Math.max(3, n >> 5));
  const grain = tileFbm(n, { period: Math.max(16, n >> 3), octaves: 2, seed }), smudge = tileFbm(n, { period: 3, octaves: 4, seed: seed + 5 });
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - wide[i] * 0.75) * look.depth + // (stains and shading stay flat: only fine lines become dents)
      grain[i] * look.grain * 0.12;
  const nor = new Uint8Array(n * n * 4), orm = new Uint8Array(n * n * 4), k = n / 128; // (slope per texel, so depth means the same at any size)
  for (let y = 0; y < n; y++) {
    const up = ((y + 1) % n) * n, dn = ((y - 1 + n) % n) * n, row = y * n;
    for (let x = 0; x < n; x++) {
      const i = row + x, dx = (h[row + (x + 1) % n] - h[row + (x - 1 + n) % n]) * k, dy = (h[up + x] - h[dn + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1), o = i * 4;
      nor[o] = (-dx * l * 0.5 + 0.5) * 255; nor[o + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[o + 2] = (l * 0.5 + 0.5) * 255; nor[o + 3] = 255;
      const cavity = Math.max(0, wide[i] - lum[i]);
      orm[o] = 255 * Math.max(0.25, 1 - cavity * 4 * look.ao);                                                          // R: occlusion
      orm[o + 1] = 255 * Math.min(1, Math.max(0.2, 0.86 + (smudge[i] - 0.5) * 2 * look.wear + cavity * 0.8));            // G: roughness (times the material's own)
      orm[o + 2] = 255; orm[o + 3] = 255;                                                                               // B: metalness as is
    }
  }
  return { normalMap: tex(nor, n), orm: tex(orm, n) };
}

// Shared by every enhanced material and set once per frame / per map (see fx/post.js and main.js).
export const SURF = {
  tRefl: { value: null }, reflMat: { value: new THREE.Matrix4() }, reflK: { value: 0 }, reflY: { value: 0 }, puddle: { value: 0 },
};

// floor: false leaves out the floor effects (reflection, puddles).  rim: a light edge on characters, as on the cover art.
export function enhance(mat, { macro = 0.07, sss = null, floor = true, rim = 0 } = {}) {
  const key = `enh|${macro ? 1 : 0}|${sss ? 1 : 0}|${floor ? 1 : 0}|${rim}`;
  const own = { macroK: { value: macro }, sssC: { value: new THREE.Color(sss ? sss.color : 0) }, sssP: { value: new THREE.Vector2(sss ? sss.wrap ?? 0.4 : 0, sss ? sss.through ?? 0.5 : 0) } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, floor ? SURF : {}, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWN;
        ${floor ? 'uniform sampler2D tRefl; uniform mat4 reflMat; uniform float reflK, reflY, puddle;' : ''} uniform float macroK; uniform vec3 sssC; uniform vec2 sssP;
        ${NOISE_GLSL}
        float gWet = 0.0, gMacro = 0.5;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${macro ? `gMacro = nFbm((vWPos.xz + vWPos.y * vec2(0.71, 1.37)) * 0.45);
        diffuseColor.rgb *= 1.0 + (gMacro - 0.5) * 2.0 * macroK;` : ''}
        ${floor ? `if (puddle > 0.0 && vWN.y > 0.9 && abs(vWPos.y - reflY) < 0.06) {
          gWet = smoothstep(0.52, 0.62, nFbm(vWPos.xz * 0.23 + 7.0)) * puddle; diffuseColor.rgb *= 1.0 - gWet * 0.5; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${macro ? 'roughnessFactor = clamp(roughnessFactor * (0.82 + gMacro * 0.36), 0.05, 1.0);' : ''}
        roughnessFactor = mix(roughnessFactor, 0.06, gWet);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, gWet));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${sss ? `#if NUM_DIR_LIGHTS > 0
        { // light creeping past the shadow edge and glowing through from behind
          vec3 L = directionalLights[0].direction; float nl = dot(normal, L);
          float wrapL = max(0.0, (nl + sssP.x) / (1.0 + sssP.x)); wrapL = wrapL * wrapL - max(nl, 0.0) * max(nl, 0.0);
          float back = pow(max(0.0, dot(normalize(vViewPosition), -normalize(L + normal * 0.35))), 3.0) * sssP.y;
          reflectedLight.directDiffuse += diffuseColor.rgb * sssC * directionalLights[0].color * RECIPROCAL_PI * (max(wrapL, 0.0) * 0.8 + back);
        }
        #endif` : ''}`)
      .replace('#include <opaque_fragment>', `
        ${rim ? `outgoingLight += (diffuseColor.rgb * 0.7 + 0.3) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * ${rim.toFixed(2)} * (0.4 + 0.6 * clamp(vWN.y + 0.4, 0.0, 1.0));` : ''}
        ${floor ? `if (reflK > 0.0 && vWN.y > 0.9 && abs(vWPos.y - reflY) < 0.06) { // planar reflection on the floor
          vec4 rp = reflMat * vec4(vWPos.x, reflY, vWPos.z, 1.0);
          vec2 ruv = rp.xy / rp.w + (normal - nonPerturbedNormal).xy * 0.05;
          float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
          float amt = max(gWet * (0.18 + 0.82 * fres), puddle > 0.0 ? 0.0 : reflK * (0.1 + 0.9 * fres) * (1.15 - roughnessFactor));
          outgoingLight = mix(outgoingLight, textureLod(tRefl, ruv, mix(roughnessFactor * 4.0, 0.0, gWet)).rgb, clamp(amt, 0.0, 0.9));
        }` : ''}
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// Contact-hardening shadows. three compares each shadow texel in hardware, so the real blocker distance can't be read;
// instead a few wide taps ask "is something still in the way 2.5% of the depth range closer to the sun?". If so, what
// casts the shadow is far away and the edge is blurred wide; if not it's right there and the edge stays crisp.
export function softShadows() {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('shadow = (\n'), end = ') * 0.2;', b = src.indexOf(end, a);
  if (a < 0 || b < 0) { console.warn('softShadows: three changed its shadow code, using the built-in edges'); return; }
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + `
    float far = 0.0;
    for (int i = 0; i < 4; i++) far += 1.0 - texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 4, phi) * radius * 2.0, shadowCoord.z - 0.025));
    vec2 rad = radius * mix(0.45, 2.0, far * 0.25);
    shadow = 0.0;
    for (int i = 0; i < 9; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 9, phi) * rad, shadowCoord.z));
    shadow /= 9.0;` + src.slice(b + end.length);
}
