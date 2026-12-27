import * as THREE from 'three';
import { NOISE_GLSL } from '../fx/noise.js';

// A procedural HDR sky: gradient, a sun brighter than white with its halo, and lit clouds that drift. The same sky is
// filtered into the scene's environment map, so floors, metal and characters pick up its light and colour.
const VERT = /* glsl */`
varying vec3 vDir;
void main() { vDir = position; mat4 v = viewMatrix; v[3] = vec4(0.0, 0.0, 0.0, 1.0);
  gl_Position = projectionMatrix * v * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`;
const FRAG = /* glsl */`
varying vec3 vDir;
uniform vec3 cTop, cMid, cLow, cGround, cSun, sunDir; uniform vec4 cloud; uniform float time, sunK, gain;
${NOISE_GLSL}
float clouds(vec2 p) { return nFbm(p + nFbm(p * 1.7 + 3.0) * 0.55); }
void main() {
  vec3 d = normalize(vDir); float y = d.y;
  vec3 c = mix(cLow, cMid, smoothstep(0.0, 0.13, y)); c = mix(c, cTop, smoothstep(0.06, 0.6, y));
  float s = max(dot(d, sunDir), 0.0);
  c += cSun * (pow(s, 6.0) * 0.10 + pow(s, 48.0) * 0.35);
  if (y > 0.02 && cloud.x > 0.0) { // a flat cloud layer seen from below; it thins out toward the horizon
    vec2 p = d.xz / (y + 0.16) * cloud.y + time * cloud.z;
    float n = clouds(p), a = smoothstep(1.0 - cloud.x, 1.0 - cloud.x + 0.13, n) * smoothstep(0.02, 0.2, y);
    float lit = clamp((n - clouds(p + normalize(sunDir.xz + 1e-4) * 0.16)) * 3.2 + 0.62, 0.0, 1.0); // side facing the sun
    vec3 cc = mix(mix(cMid, cLow, 0.55) * 0.92, vec3(1.25) * mix(vec3(1.0), cSun / max(cSun.r, 0.001), 0.65), lit);
    c = mix(c, cc + cSun * pow(s, 10.0) * 0.3, a * cloud.w);
    s *= 1.0 - a * 0.012;
  }
  c += cSun * smoothstep(0.99925, 0.99965, s) * sunK;
  c = mix(c, cGround, smoothstep(0.0, -0.06, y));
  gl_FragColor = vec4(c * gain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lin = (hex, sat = 1.25, k = 1.2) => { const c = new THREE.Color(hex), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return new THREE.Color(l + (c.r - l) * sat, l + (c.g - l) * sat, l + (c.b - l) * sat).multiplyScalar(k); };

export class Sky {
  constructor(renderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cLow: { value: new THREE.Color() }, cGround: { value: new THREE.Color() }, cSun: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, cloud: { value: new THREE.Vector4() }, time: { value: 0 }, sunK: { value: 24 }, gain: { value: 1 } },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 900; this.mesh.userData.noFx = true; // after the solid world, so hidden sky costs nothing
    this.mesh.name = 'sky';
    this.envScene = new THREE.Scene(); this.rt = null; this.key = '';
  }
  // env: the map's own block (sky: [top, middle, horizon], sunColor, sunPos, clouds: 0..1, fog). Returns the environment map.
  set(env = {}) {
    const u = this.mat.uniforms, sky = env.sky || ['#4f86b8', '#93b6d2', '#d7e1e8'];
    u.cTop.value.copy(lin(sky[0])); u.cMid.value.copy(lin(sky[1])); u.cLow.value.copy(lin(sky[2]));
    u.cGround.value.copy(lin(env.skyGround ?? env.fog ?? 0xc9d6e0, 1, 0.9));
    u.cSun.value.copy(new THREE.Color(env.sunColor ?? 0xfff1dc));
    u.sunDir.value.set(...(env.sunPos || [18, 30, 10])).normalize();
    const cl = env.clouds ?? 0.5;
    u.cloud.value.set(cl, env.cloudScale ?? 1.5, 0.006, env.cloudAlpha ?? 0.92);
    u.sunK.value = 0; // the sun's light comes from the directional light; its disc would only speckle the reflections
    // light from the sky is gentler in colour than the sky looks, or all shade would turn blue
    const cols = [u.cTop, u.cMid, u.cLow].map((c) => c.value), keep = cols.map((c) => c.clone()); cols.forEach((c) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.lerp(new THREE.Color(l, l, l), 0.5); });
    const seen = this.mesh.parent; this.envScene.add(this.mesh);
    // the ground half reflects what the floor would bounce back, not the haze
    const g = u.cGround.value.clone(); u.cGround.value.set(env.bounce ?? env.hemiGround ?? 0x8a8070);
    if (this.rt) this.rt.dispose();
    this.rt = this.pmrem.fromScene(this.envScene, 0.02);
    cols.forEach((c, i) => c.copy(keep[i])); u.cGround.value.copy(g); u.sunK.value = env.sun === undefined || env.sun > 1 ? 24 : 0;
    if (seen) seen.add(this.mesh); else this.envScene.remove(this.mesh);
    return this.rt.texture;
  }
  tick(dt) { this.mat.uniforms.time.value += dt; }
}
