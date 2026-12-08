import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { setWrapGlowGain } from '../progression/wraps.js';

// Real glow (bloom) for the item in your hand. Only runs while that item has a glowing part (an M_Glow material
// on a made model, or a glowing wrap), so every other weapon costs nothing.
// 1. the viewmodel is drawn again into a half-size image with its lights and reflections switched off, so lit
//    surfaces come out black and only things that give off their own light show (hands in front still hide them);
// 2. the bright parts of that image are blurred at several sizes (three's UnrealBloomPass);
// 3. the blur is added over the finished frame, so the light spills past the part's edges.
export const GLOW = { strength: 0.55, radius: 0.35, threshold: 0.7, parts: 0.6, wraps: 0.5 }; // tuned on the neon wraps: a halo, not a haze;
// parts / wraps: how strongly M_Glow parts of made models and glowing wraps feed the glow. Wraps give off a lot of
// medium light all over, so only their hottest neon lines should pass the cut-off.

let rt = null, bloom = null, quad = null, w = 0, h = 0;
const _sz = new THREE.Vector2(), _cc = new THREE.Color(), _lights = [], _mats = [];

export function renderGlow(renderer, scene, cam) {
  renderer.getDrawingBufferSize(_sz);
  const W = Math.max(1, Math.round(_sz.x / 2)), H = Math.max(1, Math.round(_sz.y / 2));
  if (!rt) {
    rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
    bloom = new UnrealBloomPass(new THREE.Vector2(W, H), GLOW.strength, GLOW.radius, GLOW.threshold);
    // cut-off on the strongest colour channel, not eye brightness, so red and deep blue glows pass as easily as cyan
    const hp = bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace('float v = luminance( texel.xyz );', 'float v = max( texel.r, max( texel.g, texel.b ) );');
    hp.needsUpdate = true; bloom.highPassUniforms.smoothWidth.value = 0.12;
    quad = new FullScreenQuad(new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
    w = W; h = H;
  }
  if (W !== w || H !== h) { rt.setSize(W, H); bloom.setSize(W, H); w = W; h = H; }

  // emissive only: lights to zero (no shader change, unlike hiding them) and no reflections
  _lights.length = 0;
  scene.traverse((o) => { if (o.isLight) { _lights.push(o, o.intensity); o.intensity = 0; } });
  const env = scene.environmentIntensity; scene.environmentIntensity = 0;
  const prevRT = renderer.getRenderTarget(), autoClear = renderer.autoClear, clearA = renderer.getClearAlpha();
  renderer.getClearColor(_cc);

  _mats.length = 0;
  scene.traverse((o) => { const m = o.isMesh && o.visible && o.material; if (m && m.userData && m.userData.glowBase !== undefined && !_mats.includes(m)) { _mats.push(m, m.emissiveIntensity); m.emissiveIntensity *= GLOW.parts; } });

  setWrapGlowGain(GLOW.wraps);
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.render(scene, cam);
  setWrapGlowGain(1);
  for (let i = 0; i < _mats.length; i += 2) _mats[i].emissiveIntensity = _mats[i + 1];
  for (let i = 0; i < _lights.length; i += 2) _lights[i].intensity = _lights[i + 1];
  scene.environmentIntensity = env;

  bloom.strength = GLOW.strength; bloom.radius = GLOW.radius; bloom.threshold = GLOW.threshold;
  bloom.render(renderer, null, rt, 0, false);

  renderer.setRenderTarget(null); renderer.autoClear = false;
  quad.material.map = bloom.renderTargetsHorizontal[0].texture; // the blur alone (the part itself is already on screen)
  quad.render(renderer);

  renderer.setRenderTarget(prevRT); renderer.autoClear = autoClear; renderer.setClearColor(_cc, clearA);
}
