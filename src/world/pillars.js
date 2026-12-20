// Parkour platforms as columns, and the black outline round every platform.
//
// The design (capital, fluted shaft, base: profiles, flute shape, sizes) is drawn in C++ by
// tools/pillar/pillar_design.cpp, which writes maps/pillar_design.json; this file turns it into meshes for each
// platform, whatever its size. A tall platform (standing on the floor, at least D.minHeight high) keeps its studded
// top slab and gets a capital under it, a fluted stone shaft and a moulded base at the lava line. Colliders don't
// change: the column only ever sits inside the platform's box.
// The outline is an inverted hull: a slightly bigger copy of each piece showing only its back faces, in flat black.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import D from './maps/pillar_design.json';

export const PLATFORM_KEYS = ['p0', 'p1', 'p2', 'run', 'roof', 'crumble', 'blinkA', 'blinkB', 'ice', 'slime', 'conv'];
export const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
const SEG = 3; // points per rounded corner (plus its two ends)

export const isPillar = (map, [, y0, , , y1, , key]) => !!map.pillars && y0 <= 0.01 && y1 - y0 >= D.minHeight && PLATFORM_KEYS.includes(key) && key !== 'slime'; // (slime stays a solid block so its picture shows all over)
// the part of a pillar block drawn as the platform itself (its studded top slab)
export const capBlock = ([x0, , z0, x1, y1, z1, key]) => [x0, y1 - D.cap, z0, x1, y1, z1, key];
// colliders: where the full-size top part (slab + capital) ends, and how far in the shaft sits
export const pillarSplit = ([, y0, , , y1]) => [y0, y1 - D.cap - D.capital[D.capital.length - 1][1] + 0.1];
export const pillarInset = () => D.inset;

// a rounded rectangle around (cx, cz): half sizes hx, hz, corner radius r. Points go round in a fixed order.
function ring(cx, cz, hx, hz, r) {
  r = Math.max(0.004, Math.min(r, hx - 0.002, hz - 0.002));
  const out = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]]) {
    for (let i = 0; i <= SEG; i++) { const a = a0 + (i / SEG) * Math.PI / 2; out.push([cx + sx * (hx - r) + r * Math.cos(a), cz + sz * (hz - r) + r * Math.sin(a)]); }
  }
  return out;
}
// the shaft's cross-section: the rounded rectangle with flutes cut into each straight side
function flutedRing(cx, cz, hx, hz, r) {
  const F = D.flute, out = [];
  r = Math.max(0.01, Math.min(r, hx - 0.01, hz - 0.01));
  const corners = [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]];
  for (let k = 0; k < 4; k++) {
    const [sx, sz, a0] = corners[k];
    for (let i = 0; i <= SEG; i++) { const a = a0 + (i / SEG) * Math.PI / 2; out.push([cx + sx * (hx - r) + r * Math.cos(a), cz + sz * (hz - r) + r * Math.sin(a), 0]); }
    // the straight side from this corner's end to the next corner's start
    const p0 = out[out.length - 1], [nx, nz, na] = corners[(k + 1) % 4];
    const p1 = [cx + nx * (hx - r) + r * Math.cos(na), cz + nz * (hz - r) + r * Math.sin(na)];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.floor(L / F.spacing);
    if (n < 1) continue;
    const tx = (p1[0] - p0[0]) / L, tz = (p1[1] - p0[1]) / L, w = Math.min(F.width, (L / n) * 0.75);
    const ox = (sx === nx ? sx : 0), oz = (sz === nz ? sz : 0); // the side's outward direction
    for (let j = 0; j < n; j++) {
      const c = (j + 0.5) * (L / n);
      for (let s = 0; s < F.shape.length; s++) {
        const u = c - w / 2 + (w * s) / (F.shape.length - 1), d = F.depth * F.shape[s];
        out.push([p0[0] + tx * u - ox * d, p0[1] + tz * u - oz * d, F.shape[s]]);
      }
    }
  }
  return out;
}

// join rings (each [[x, z, shade?], ...] at a height y, all the same length) into a skin; `cut` starts a new strip
// at a sharp bend so creases stay crisp. Returns geometries with position (+ colour when col is given).
function loft(rings, col = null) {
  const geos = [];
  let strip = [];
  const flush = () => {
    if (strip.length < 2) { strip = strip.slice(-1); return; }
    const N = strip[0].pts.length, pos = new Float32Array(strip.length * N * 3), cl = col ? new Float32Array(strip.length * N * 3) : null, idx = [];
    strip.forEach((r, k) => r.pts.forEach((p, i) => {
      const o = (k * N + i) * 3; pos[o] = p[0]; pos[o + 1] = r.y; pos[o + 2] = p[1];
      if (cl) { const sh = 1 - 0.28 * (p[2] || 0); cl[o] = col.r * sh; cl[o + 1] = col.g * sh; cl[o + 2] = col.b * sh; }
    }));
    for (let k = 0; k + 1 < strip.length; k++) for (let i = 0; i < N; i++) {
      const a = k * N + i, b = k * N + ((i + 1) % N), c = (k + 1) * N + ((i + 1) % N), d = (k + 1) * N + i;
      idx.push(a, c, b, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (cl) g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(idx);
    if (cl) g.computeVertexNormals(); // (smooth within a strip; strips meet at the creases)
    geos.push(g);
    strip = strip.slice(-1);
  };
  for (const r of rings) { if (r.cut) { strip.push(r); flush(); strip = [r]; continue; } strip.push(r); }
  flush();
  return geos;
}
// a profile ([out, dy] pairs) swept round the shaft: y(dy) places each ring; extra pushes the rings out (outline)
function sweep(profile, cx, cz, hx, hz, r, y, extra = 0, every = 1) {
  const rings = [], ids = [];
  for (let i = 0; i < profile.length; i += every) ids.push(i);
  if (ids[ids.length - 1] !== profile.length - 1) ids.push(profile.length - 1);
  for (const i of ids) {
    const [o, dy] = profile[i];
    let cut = false;
    if (i > 0 && i + 1 < profile.length) { // a sharp bend in the profile: start a new strip so the crease stays crisp
      const a = profile[i - 1], b = profile[i + 1];
      const v1 = [o - a[0], dy - a[1]], v2 = [b[0] - o, b[1] - dy], l1 = Math.hypot(...v1) || 1, l2 = Math.hypot(...v2) || 1;
      cut = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2) < 0.6;
    }
    rings.push({ y: y(dy), pts: ring(cx, cz, hx + o + extra, hz + o + extra, r + o + extra), cut });
  }
  rings.sort((a, b) => a.y - b.y);
  return rings;
}

const STONE = new THREE.Color(D.stone);
// the column under a tall platform: [stone geometries (with colours), outline geometries]
export function pillarGeometry(map, [x0, y0, z0, x1, y1, z1, key]) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 - D.inset, hz = (z1 - z0) / 2 - D.inset;
  const rc = Math.min((map.round && map.round[key]) || 0.3, (x1 - x0) / 2.2, (z1 - z0) / 2.2), r = Math.max(0.03, rc - D.inset);
  const col = STONE.clone().lerp(new THREE.Color(map.palette[key] || '#888'), D.tint);
  const capY = y1 - D.cap, capH = D.capital[D.capital.length - 1][1], baseH = D.base[D.base.length - 1][1];
  const top = capY - capH, bot = y0 + baseH, t = D.outline;
  const stone = [], line = [];
  // capital (down from under the top slab) and base (up from the floor)
  stone.push(...loft(sweep(D.capital, cx, cz, hx, hz, r, (dy) => capY - dy), col));
  stone.push(...loft(sweep(D.base, cx, cz, hx, hz, r, (dy) => y0 + dy), col));
  // fluted shaft
  const fr = flutedRing(cx, cz, hx, hz, Math.min(D.flute.corner, r + 0.1));
  stone.push(...loft([{ y: bot, pts: fr }, { y: top, pts: fr }], col));
  // outline: the same pieces a little bigger (fewer rings), the shaft as its plain outer shape
  line.push(...loft(sweep(D.capital, cx, cz, hx, hz, r, (dy) => capY - dy, t, 2)));
  line.push(...loft(sweep(D.base, cx, cz, hx, hz, r, (dy) => y0 + dy, t, 2)));
  const sr = ring(cx, cz, hx + t, hz + t, r + t);
  line.push(...loft([{ y: bot, pts: sr }, { y: top, pts: sr }]));
  line.push(hullBox(capBlock([x0, y0, z0, x1, y1, z1, key]), map));
  return [stone, line];
}
// a rounded box a little bigger than a block, for its outline (position only)
export function hullBox([x0, y0, z0, x1, y1, z1, key], map, at = null) {
  const t = D.outline, R = (map.round && map.round[key]) || 0;
  const rad = Math.min(R, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2);
  const g = rad > 0.02 ? new RoundedBoxGeometry(x1 - x0 + 2 * t, y1 - y0 + 2 * t, z1 - z0 + 2 * t, 2, rad + t) : new THREE.BoxGeometry(x1 - x0 + 2 * t, y1 - y0 + 2 * t, z1 - z0 + 2 * t);
  if (at) g.translate(...at); else g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
}
// the outline for any small solid (a crumbling platform's chunk): its shape stretched by the outline width each way
export function hullOf(g) {
  const h = new THREE.BufferGeometry(), t = D.outline, s = new THREE.Vector3(), c = new THREE.Vector3();
  h.setAttribute('position', g.attributes.position.clone()); if (g.index) h.setIndex(g.index.clone());
  h.computeBoundingBox(); h.boundingBox.getSize(s); h.boundingBox.getCenter(c);
  h.translate(-c.x, -c.y, -c.z); h.scale((s.x + 2 * t) / s.x, (s.y + 2 * t) / s.y, (s.z + 2 * t) / s.z); h.translate(c.x, c.y, c.z);
  return h;
}
// one merged mesh of stone and one of outline for the whole map
export function pillarMeshes(stoneGeos, lineGeos, stoneMat) {
  const out = [];
  if (stoneGeos.length) {
    const g = mergeGeometries(stoneGeos.map((x) => (x.index ? x.toNonIndexed() : x)));
    const m = new THREE.Mesh(g, stoneMat); m.castShadow = m.receiveShadow = true; out.push(m);
  }
  if (lineGeos.length) { const m = new THREE.Mesh(mergeGeometries(lineGeos.map((x) => (x.index ? x.toNonIndexed() : x))), OUTLINE_MAT); m.userData.outline = true; out.push(m); }
  return out;
}
