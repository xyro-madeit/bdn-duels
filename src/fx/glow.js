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
export const GLOW = { strength: 1.6, radius: 0.35, threshold: 0.5, cap: 0.35, limit: 0.25, parts: 0.6, wraps: 0.5 }; // tuned on the neon wraps: a halo, not a haze;
// cap: most light one pixel may feed the blur; limit: soft ceiling on the glow added over the frame (both stop big hot
// areas, like Accretion's disc on the katana, from turning into a white blob).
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
    // which light feeds the blur: only the part of each pixel above the cut-off (measured on its strongest colour
    // channel, so red and deep blue pass as easily as cyan), and never more than GLOW.cap per pixel, so a big
    // white-hot patch (Accretion's disc on a long blade) glows like a neon line does instead of becoming a sun
    const hp = bloom.materialHighPassFilter;
    hp.uniforms.cap = { value: GLOW.cap };
    hp.fragmentShader = `
      uniform sampler2D tDiffuse; uniform float luminosityThreshold; uniform float smoothWidth; uniform float cap;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D( tDiffuse, vUv ).rgb;
        float v = max( c.r, max( c.g, c.b ) );
        c *= smoothstep( 0.0, smoothWidth, v - luminosityThreshold ) * max( v - luminosityThreshold, 0.0 ) / max( v, 1e-4 );
        float m = max( c.r, max( c.g, c.b ) );
        gl_FragColor = vec4( c * min( 1.0, cap / max( m, 1e-4 ) ), 1.0 );
      }`;
    hp.needsUpdate = true; bloom.highPassUniforms.smoothWidth.value = 0.12;
    // the blur is added with a soft ceiling (GLOW.limit): faint halos pass almost as they are, but where a big bright
    // area piles the blur up it levels off instead of washing the blade out to white
    quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, limit: { value: GLOW.limit } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `uniform sampler2D map; uniform float limit; varying vec2 vUv;
        void main() { vec3 c = texture2D( map, vUv ).rgb; float m = max( c.r, max( c.g, c.b ) );
          gl_FragColor = vec4( c * limit / ( limit + m ), 1.0 ); }`,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    }));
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

  bloom.strength = GLOW.strength; bloom.radius = GLOW.radius; bloom.threshold = GLOW.threshold; bloom.highPassUniforms.cap.value = GLOW.cap;
  bloom.render(renderer, null, rt, 0, false);

  renderer.setRenderTarget(null); renderer.autoClear = false;
  quad.material.uniforms.map.value = bloom.renderTargetsHorizontal[0].texture; quad.material.uniforms.limit.value = GLOW.limit; // the blur alone (the part itself is already on screen)
  quad.render(renderer);

  renderer.setRenderTarget(prevRT); renderer.autoClear = autoClear; renderer.setClearColor(_cc, clearA);
}
