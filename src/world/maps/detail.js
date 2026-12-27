// Detail pieces for hand-made maps: the dressing that goes over a greybox (braces, rails, rocks, lamp posts, sandbags,
// corrugated container ribs...). They're drawn, not solid (the greybox blocks are the colliders), textured with the
// map's surface kinds and tinted per piece. Built here as geometry + kind; build.js merges them per kind.
//
// const D = detailKit(); D.beam([x,y,z], [x,y,z], w, h, 'wood', '#8a5a34'); ... map.details = D.P
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function detailKit(seed = 7) {
  const P = [];
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const push = (g, kind, color) => { P.push({ g: g.index ? g.toNonIndexed() : g, kind, color }); return g; };

  // a bevelled bar from a to b (w wide, h tall): braces, rails, beams, cables
  const beam = (a, b, w, h, kind, color, r = 0.02) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const g = r > 0.005 ? new RoundedBoxGeometry(w, h, L, r > 0.06 ? 2 : 1, Math.min(r, w / 2.2, h / 2.2)) : new THREE.BoxGeometry(w, h, L);
    const m = new THREE.Matrix4().lookAt(A, B, Math.abs(B.y - A.y) > L * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    g.applyMatrix4(m); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return push(g, kind, color);
  };
  // a bevelled block (not solid)
  const box = (x0, y0, z0, x1, y1, z1, kind, color, r = 0.04) => {
    const g = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, r > 0.06 ? 2 : 1, /* small bevels don't show a second step */ Math.min(r, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return push(g, kind, color);
  };
  // a boulder: a subdivided ball pushed in and out at random, squashed, then faceted
  const rock = (x, y, z, r, { kind = 'stone', color = '#8d7a66', sy = 0.7, sx = 1, sz = 1, rough = 0.28 } = {}) => {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.attributes.position, v = new THREE.Vector3(), seen = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const key = v.toArray().map((n) => n.toFixed(3)).join(',');
      let k = seen.get(key); if (k === undefined) { k = 1 + (rnd() - 0.5) * 2 * rough; seen.set(key, k); }
      v.multiplyScalar(k); v.x *= sx; v.y *= sy; v.z *= sz;
      if (v.y < -r * 0.15) v.y = -r * 0.15; // flat bottom, sunk into the floor
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.rotateY(rnd() * Math.PI); g.translate(x, y + r * 0.12, z);
    g.computeVertexNormals();
    return push(g, kind, color);
  };
  // a turned shape from [radius, y] points (lamp posts, bollards, barrels, lanterns)
  const lathe = (pts, x, y, z, kind, color, seg = 14) => {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    g.translate(x, y, z);
    return push(g, kind, color);
  };
  // an extruded outline (x, y points) d deep along z, turned by yaw: arches, gables, trusses
  const extrude = (pts, d, x, y, z, yaw, kind, color, bevel = 0.03) => {
    const sh = new THREE.Shape(); pts.forEach(([px, py], i) => (i ? sh.lineTo(px, py) : sh.moveTo(px, py))); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
    g.translate(0, 0, -d / 2); g.rotateY(yaw); g.translate(x, y, z);
    return push(g, kind, color);
  };
  // a row of sandbags (two staggered layers) from a to b on the floor at y
  const sandbags = (a, b, y, color = '#b39d74', layers = 2) => {
    const A = new THREE.Vector2(a[0], a[1]), B = new THREE.Vector2(b[0], b[1]), L = A.distanceTo(B), n = Math.max(1, Math.round(L / 0.62)), yaw = Math.atan2(B.x - A.x, B.y - A.y);
    for (let l = 0; l < layers; l++) for (let i = 0; i < n - (l % 2); i++) {
      const t = (i + 0.5 + (l % 2) * 0.5) / n, px = A.x + (B.x - A.x) * t, pz = A.y + (B.y - A.y) * t;
      const g = new RoundedBoxGeometry(0.42, 0.24, 0.66, 2, 0.1);
      g.rotateY(yaw + (rnd() - 0.5) * 0.12); g.translate(px, y + 0.12 + l * 0.22, pz);
      push(g, 'plain', color);
    }
  };
  // a lamp post with a glowing head
  const lamp = (x, y, z, h = 4.2, color = '#2d3238') => {
    lathe([[0, 0], [0.16, 0], [0.16, 0.1], [0.09, 0.22], [0.06, 0.3], [0.05, h - 0.3], [0.08, h - 0.2], [0.05, h], [0, h]], x, y, z, 'steel', color, 10);
    beam([x, y + h - 0.12, z], [x + 0.6, y + h - 0.12, z], 0.07, 0.07, 'steel', color);
    lathe([[0, 0], [0.2, 0.02], [0.16, 0.14], [0, 0.16]], x + 0.62, y + h - 0.34, z, 'glow', '#ffe2a0', 12);
  };
  return { P, rnd, beam, box, rock, lathe, extrude, sandbags, lamp };
}
