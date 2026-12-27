import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { NOISE_GLSL } from './noise.js';
import { SURF } from './surface.js';

// The picture after the world is drawn. Order each frame:
//   floor reflection (half size) -> world into an HDR image with depth -> ambient occlusion (half size) ->
//   light shafts marched through the shadow map (quarter size) -> bloom (half size and down) ->
//   one last pass: camera motion blur, occlusion, shafts, bloom, filmic tone mapping, colour grade, vignette.
// The item in hand is drawn afterwards straight on the canvas, so it always stays sharp.
//   high: everything.  medium: no floor reflection, no motion blur.  low: the world goes straight to the canvas.
export const LEVELS = {
  high: { samples: 4, ao: true, shafts: true, bloom: true, blur: true, reflect: true },
  medium: { samples: 2, ao: true, shafts: true, bloom: true, blur: false, reflect: false },
  low: null,
};

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`
uniform highp sampler2D tDepth; uniform mat4 projInv;
vec3 viewPos(vec2 uv, float d) { vec4 p = projInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
// (rebuilt from the middle of the depth pixel that was read: the half-size passes sample on pixel borders, and a position
// that doesn't belong to its depth draws stripes on walls seen at a flat angle)
vec3 viewAt(vec2 uv) { vec2 s = vec2(textureSize(tDepth, 0)); ivec2 i = ivec2(clamp(uv * s, vec2(0.0), s - 1.0)); return viewPos((vec2(i) + 0.5) / s, texelFetch(tDepth, i, 0).r); }`;
const pass = (fragmentShader, uniforms, extra = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra }));
const U = (value) => ({ value });
const target = (opt = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...opt });

export class Post {
  constructor(renderer) {
    this.renderer = renderer; this.level = 'high'; this.blurAmount = 0.5; this.w = this.h = 0;
    this.shared = { tDepth: U(null), projInv: U(new THREE.Matrix4()) };
    this.scene = null; this.hist = { vp: new THREE.Matrix4(), pos: new THREE.Vector3(), ok: false };
    this.reflCam = new THREE.PerspectiveCamera(); this.grade = {};
    this.ao = pass(/* glsl */`varying vec2 vUv; uniform vec2 px; uniform float focal; ${DEPTH} ${NOISE_GLSL}
      void main() {
        float d = texture2D(tDepth, vUv).r; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
        vec3 p = viewAt(vUv), l = viewAt(vUv - vec2(px.x, 0)), r = viewAt(vUv + vec2(px.x, 0)), b = viewAt(vUv - vec2(0, px.y)), t = viewAt(vUv + vec2(0, px.y));
        bvec2 lo = lessThan(vUv, px), hi = greaterThan(vUv, 1.0 - px); // (at the screen edge only the inner neighbour exists)
        vec3 dx = !lo.x && (hi.x || abs(l.z - p.z) < abs(r.z - p.z)) ? p - l : r - p, dy = !lo.y && (hi.y || abs(b.z - p.z) < abs(t.z - p.z)) ? p - b : t - p;
        vec3 n = normalize(cross(dx, dy)); float R = 0.75, rad = min(R * focal / -p.z, 0.16), phi = nIgn(gl_FragCoord.xy) * 6.2832, o = 0.0;
        for (int i = 0; i < 10; i++) {
          float k = (float(i) + 0.5) / 10.0, a = float(i) * 2.39996 + phi; vec2 q = vUv + vec2(cos(a) * px.x / px.y, sin(a)) * rad * k;
          vec3 v = viewAt(q) - p; float vv = dot(v, v), vn = dot(v, n) - 0.012 - 0.0022 * -p.z;
          o += max(0.0, vn) / (vv + 0.02) * pow(max(0.0, 1.0 - vv / (R * R)), 2.0);
        }
        o = clamp(1.0 - o * 0.34, 0.0, 1.0);
        gl_FragColor = vec4(mix(o, 1.0, smoothstep(28.0, 60.0, -p.z)), 0.0, 0.0, 1.0);
      }`, { ...this.shared, px: U(new THREE.Vector2()), focal: U(1) });
    // depth-aware blur, used for the occlusion and the shafts
    this.blur = pass(/* glsl */`varying vec2 vUv; uniform sampler2D map; uniform vec2 dir; ${DEPTH}
      void main() { float z = viewAt(vUv).z; vec4 s = texture2D(map, vUv) * 1.0; float w = 1.0;
        for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = vUv + dir * float(i); float zz = viewAt(q).z, k = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(zz - z) / (0.25 + abs(z) * 0.04)); s += texture2D(map, q) * k; w += k; }
        gl_FragColor = s / w; }`, { ...this.shared, map: U(null), dir: U(new THREE.Vector2()) });
    // light shafts: step along the view ray and ask the sun's shadow map whether each point of the haze is lit
    this.shafts = pass(/* glsl */`varying vec2 vUv; precision highp sampler2DShadow; uniform sampler2DShadow shadowMap; uniform mat4 shadowMat, camMat; uniform vec3 camPos, sunDir, sunCol; uniform float density, hasShadow; ${DEPTH} ${NOISE_GLSL}
      void main() {
        vec3 vp = viewAt(vUv), dir = mat3(camMat) * normalize(vp); float len = min(length(vp), 48.0), st = len / 18.0, t = st * nIgn(gl_FragCoord.xy), sum = 0.0;
        for (int i = 0; i < 18; i++) { vec3 w = camPos + dir * t; vec4 s = shadowMat * vec4(w, 1.0); s.xyz /= s.w; float lit = 1.0;
          if (hasShadow > 0.5 && all(greaterThan(s.xyz, vec3(0.0))) && all(lessThan(s.xyz, vec3(1.0)))) lit = texture(shadowMap, vec3(s.xy, s.z - 0.0015));
          sum += lit * exp(-max(w.y, 0.0) * 0.09) * st; t += st; }
        float c = dot(dir, sunDir), g = 0.62, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.18 + 0.05;
        gl_FragColor = vec4(sunCol * sum * density * ph, 1.0);
      }`, { ...this.shared, shadowMap: U(null), shadowMat: U(new THREE.Matrix4()), camMat: U(new THREE.Matrix4()), camPos: U(new THREE.Vector3()), sunDir: U(new THREE.Vector3()), sunCol: U(new THREE.Color()), density: U(0.012), hasShadow: U(1) });
    this.down = pass(/* glsl */`varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float cut;
      void main() { vec3 c = texture2D(map, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0); c += texture2D(map, vUv + o * px).rgb; } c /= 8.0;
        if (cut > 0.0) { c = min(c, vec3(12.0)); float m = max(c.r, max(c.g, c.b)); c *= max(0.0, m - cut) / max(m, 1e-4); } gl_FragColor = vec4(c, 1.0); }`, { map: U(null), px: U(new THREE.Vector2()), cut: U(0) });
    this.up = pass(/* glsl */`varying vec2 vUv; uniform sampler2D map; uniform vec2 px;
      void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(map, vUv + vec2(x, y) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(c / 16.0, 1.0); }`,
      { map: U(null), px: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = pass(/* glsl */`varying vec2 vUv; uniform sampler2D tScene, tAO, tShafts, tBloom; uniform mat4 toPrev; uniform float blurK, aoK, bloomK, exposure, contrast, sat, vig; uniform vec3 shadowTint, lightTint; ${DEPTH} ${NOISE_GLSL}
      vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c) {
        const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        return clamp(B * fit(A * (c / 0.6)), 0.0, 1.0); }
      void main() {
        vec3 c;
        if (blurK > 0.0) { // where this point was on screen last frame (camera movement only)
          vec4 p = toPrev * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0); vec2 v = (vUv - (p.xy / p.w * 0.5 + 0.5)) * blurK;
          float l = length(v); v *= min(1.0, 0.035 / max(l, 1e-5)); float j = nIgn(gl_FragCoord.xy) - 0.5; c = vec3(0.0);
          if (l < 0.0008) c = texture2D(tScene, vUv).rgb; else { for (int i = 0; i < 8; i++) c += min(texture2D(tScene, vUv + v * ((float(i) + 0.5 + j) / 8.0 - 0.5)).rgb, vec3(16.0)); c /= 8.0; }
        } else c = texture2D(tScene, vUv).rgb;
        float ao = mix(1.0, texture2D(tAO, vUv).r, aoK); c *= mix(vec3(ao), vec3(1.0), (1.0 - ao) * 0.35 * c / (c + 0.4)); // (coloured bounce keeps corners from going grey)
        c += texture2D(tShafts, vUv).rgb + texture2D(tBloom, vUv).rgb * bloomK;
        c = aces(c * exposure);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c += (shadowTint - 0.5) * 0.24 * (1.0 - y) * (1.0 - y) + (lightTint - 0.5) * 0.24 * y * y;                        // split tone
        float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); c = mix(vec3(y), c, 1.0 + sat * (1.0 - 0.6 * (hi - lo))); // vibrance: dull colours gain more
        c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
        vec2 q = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.25, 0.85, dot(q, q) * 1.7);
        gl_FragColor = vec4(c + (nHash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
      }`, { ...this.shared, tScene: U(null), tAO: U(null), tShafts: U(null), tBloom: U(null), toPrev: U(new THREE.Matrix4()), blurK: U(0), aoK: U(1), bloomK: U(0.5), exposure: U(1), contrast: U(0.18), sat: U(0.16), vig: U(0.18), shadowTint: U(new THREE.Color()), lightTint: U(new THREE.Color()) });
    const px = (r) => { const t = new THREE.DataTexture(new Uint8Array(r), 1, 1); t.needsUpdate = true; return t; };
    this.white = px([255, 255, 255, 255]); this.black = px([0, 0, 0, 255]);
  }

  // a map's look: env.grade = { exposure, contrast, sat, vig, shadow: '#hex', light: '#hex', bloom, haze }, env.reflect = 0..1, env.puddles = 0..1
  setMap(env = {}) {
    const g = { exposure: 1, contrast: 0.1, sat: 0.2, vig: 0.14, shadow: '#767f8c', light: '#878280', bloom: 0.45, haze: 0.006, ...(env.grade || {}) }, u = this.out.material.uniforms;
    for (const k of ['exposure', 'contrast', 'sat', 'vig']) u[k].value = g[k];
    u.bloomK.value = g.bloom; this.haze = g.haze;
    u.shadowTint.value.setStyle(g.shadow, THREE.LinearSRGBColorSpace); u.lightTint.value.setStyle(g.light, THREE.LinearSRGBColorSpace);
    this.reflect = env.reflect || 0; this.puddles = env.puddles || 0; this.cut();
  }
  cut() { this.hist.ok = false; } // the camera jumped: don't smear this frame

  size(w, h, L) {
    if (this.w === w && this.h === h && this.rt && this.rt.samples === L.samples) return;
    if (!this.rt || this.rt.samples !== L.samples) {
      if (this.rt) this.rt.dispose();
      this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: L.samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
      this.a ||= target({ format: THREE.RedFormat, type: THREE.UnsignedByteType }); this.b ||= this.a.clone();
      this.s ||= target(); this.s2 ||= target(); this.mips ||= [0, 1, 2, 3, 4].map(() => target());
      this.refl ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    }
    this.w = w; this.h = h; const f = (k) => [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))];
    this.rt.setSize(w, h); this.a.setSize(...f(2)); this.b.setSize(...f(2)); this.s.setSize(...f(4)); this.s2.setSize(...f(4));
    this.mips.forEach((m, i) => m.setSize(...f(2 << i))); this.refl.setSize(...f(2));
  }
  run(quad, rt) { this.renderer.setRenderTarget(rt); quad.render(this.renderer); }

  // the world seen from under the floor, clipped at the floor
  drawReflection(scene, camera, y, hide) {
    const r = this.renderer, c = this.reflCam, me = camera.matrixWorld, p = new THREE.Vector3().setFromMatrixPosition(me);
    if (p.y <= y + 0.02) { SURF.reflK.value = 0; return; }
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(me), up = new THREE.Vector3(0, 1, 0).transformDirection(me);
    c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(up.x, -up.y, up.z); c.lookAt(c.position.x + fwd.x, c.position.y - fwd.y, c.position.z + fwd.z);
    c.near = camera.near; c.far = camera.far; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    SURF.reflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - 0.004).applyMatrix4(c.matrixWorldInverse), e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(pl.normal.x) + e[8]) / e[0], (Math.sign(pl.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]), v = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    v.multiplyScalar(2 / v.dot(q)); e[2] = v.x; e[6] = v.y; e[10] = v.z + 1; e[14] = v.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const auto = r.shadowMap.autoUpdate, was = hide.map((o) => o.visible); r.shadowMap.autoUpdate = false; hide.forEach((o) => (o.visible = false));
    SURF.reflK.value = 0; SURF.tRefl.value = null; const pud = SURF.puddle.value; SURF.puddle.value = 0;
    r.setRenderTarget(this.refl); r.clear(); r.render(scene, c);
    hide.forEach((o, i) => (o.visible = was[i])); r.shadowMap.autoUpdate = auto; SURF.puddle.value = pud;
    SURF.tRefl.value = this.refl.texture; SURF.reflK.value = this.reflect || 1;
  }

  // draws the world onto the canvas. sun: the directional light; hide: objects to leave out of the reflection
  render(scene, camera, { sun, dt = 1 / 60, hide = [] } = {}) {
    const r = this.renderer, L = LEVELS[this.level];
    if (!L) { SURF.reflK.value = 0; SURF.puddle.value = this.puddles; r.setRenderTarget(null); r.clear(); r.render(scene, camera); this.hist.ok = false; SURF.puddle.value = 0; return; }
    const sz = r.getDrawingBufferSize(new THREE.Vector2()); this.size(sz.x, sz.y, L);
    SURF.puddle.value = this.puddles;
    if (L.reflect && (this.reflect || this.puddles)) this.drawReflection(scene, camera, 0, hide); else SURF.reflK.value = 0;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    this.shared.tDepth.value = this.rt.depthTexture; this.shared.projInv.value.copy(camera.projectionMatrixInverse);
    const o = this.out.material.uniforms, w = this.a.width, h = this.a.height;
    let u = this.ao.material.uniforms; u.px.value.set(1 / w, 1 / h); u.focal.value = camera.projectionMatrix.elements[5] * 0.5;
    this.run(this.ao, this.a); this.smooth(this.a, this.b, 1);
    const lit = sun && sun.intensity > 0.6 && this.haze > 0;
    if (lit) {
      const sm = sun.castShadow && r.shadowMap.enabled && sun.shadow.map; u = this.shafts.material.uniforms;
      u.shadowMap.value = sm ? sm.depthTexture : null; u.hasShadow.value = sm ? 1 : 0; u.shadowMat.value.copy(sun.shadow.matrix); u.camMat.value.copy(camera.matrixWorld); u.camPos.value.setFromMatrixPosition(camera.matrixWorld);
      u.sunDir.value.copy(sun.position).sub(sun.target.position).normalize(); u.sunCol.value.copy(sun.color).multiplyScalar(sun.intensity); u.density.value = this.haze;
      this.run(this.shafts, this.s); this.smooth(this.s, this.s2, 1);
    }
    let src = this.rt; u = this.down.material.uniforms;
    this.mips.forEach((m, i) => { u.map.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.cut.value = i ? 0 : 1.7; this.run(this.down, m); src = m; });
    u = this.up.material.uniforms;
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; u.map.value = m.texture; u.px.value.set(1 / m.width, 1 / m.height); this.run(this.up, this.mips[i - 1]); }
    // camera motion since the last frame, as if the shutter stayed open for part of a 60 fps frame (same smear at any frame rate)
    const H = this.hist, vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), pos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const blur = L.blur && this.blurAmount > 0 && H.ok && pos.distanceTo(H.pos) < 1.5 ? this.blurAmount * Math.min(2, (1 / 60) / Math.max(dt, 1 / 240)) : 0;
    o.toPrev.value.copy(vp).invert().premultiply(H.vp); H.vp.copy(vp); H.pos.copy(pos); H.ok = true;
    o.blurK.value = blur; o.tScene.value = this.rt.texture; o.tAO.value = this.a.texture; o.tShafts.value = lit ? this.s.texture : this.black; o.tBloom.value = this.mips[0].texture;
    this.run(this.out, null);
    SURF.reflK.value = SURF.puddle.value = 0; SURF.tRefl.value = null; // (map previews draw the same materials in another context)
  }
  smooth(a, b, k) {
    const u = this.blur.material.uniforms;
    u.map.value = a.texture; u.dir.value.set(k / a.width, 0); this.run(this.blur, b);
    u.map.value = b.texture; u.dir.value.set(0, k / a.height); this.run(this.blur, a);
  }
}
