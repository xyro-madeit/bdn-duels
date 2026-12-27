// Procedural noise, once for the CPU (texture maps) and once for shaders. Seeded, so every load looks the same.

// Tileable gradient-free value noise summed over octaves: Float32Array (size * size) in 0..1.
// period = how many lumps fit across the tile at the first octave.
export function tileFbm(size, { period = 4, octaves = 4, seed = 1, gain = 0.5 } = {}) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = period << o, lat = new Float32Array(n * n);
    let s = (seed * 7919 + o * 104729) >>> 0;
    for (let i = 0; i < lat.length; i++) { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; lat[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    const X = new Int32Array(size), X1 = new Int32Array(size), F = new Float32Array(size);
    for (let x = 0; x < size; x++) { const u = (x / size) * n, i = Math.floor(u), f = u - i; X[x] = i % n; X1[x] = (i + 1) % n; F[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < size; y++) {
      const a = X[y] * n, b = X1[y] * n, fy = F[y];
      for (let x = 0; x < size; x++) {
        const fx = F[x], p = lat[a + X[x]], q = lat[a + X1[x]], r = lat[b + X[x]], t = lat[b + X1[x]];
        out[y * size + x] += amp * ((p + (q - p) * fx) * (1 - fy) + (r + (t - r) * fx) * fy);
      }
    }
    total += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export const NOISE_GLSL = /* glsl */`
float nHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nVal(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y); }
float nFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * nVal(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s / 0.9375; }
float nIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
