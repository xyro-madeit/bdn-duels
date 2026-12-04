// Block-list helpers for map files. All maps are mirror-symmetric across x = 0 so both
// teams get the same lanes. Block = [x0, y0, z0, x1, y1, z1, colorKey].
export function blocks(fn) {
  const B = [];
  const box = (x0, y0, z0, x1, y1, z1, k) => B.push([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), k]);
  const mir = (x0, y0, z0, x1, y1, z1, k) => { box(x0, y0, z0, x1, y1, z1, k); box(-x1, y0, z0, -x0, y1, z1, k); };
  // stairs from (x0..x1) climbing along z from z0 toward z0 + n*run (dir = +1 / -1), 0.5 m risers
  const stairs = (x0, x1, z0, dir, n, k, base = 0, run = 0.8, m = true) => {
    for (let i = 0; i < n; i++) {
      const za = z0 + dir * i * run, zb = za + dir * run;
      (m ? mir : box)(x0, base, za, x1, base + (i + 1) * 0.5, zb, k);
    }
  };
  // invisible walls ('ground' blocks are collider-only) just outside a fence of half-size x by z, so nobody can
  // climb something tall and jump out of the map
  const cage = (x, z, h = 40) => { box(-x - 1, 0, -z - 1, x + 1, h, -z, 'ground'); box(-x - 1, 0, z, x + 1, h, z + 1, 'ground'); box(-x - 1, 0, -z, -x, h, z, 'ground'); box(x, 0, -z, x + 1, h, z, 'ground'); };
  fn({ box, mir, stairs, cage });
  return B;
}

// extra bot waypoints up a staircase made with stairs() (its x centre, same z0/dir/n/run): the 1.5 m nav grid
// can miss steps that are shorter than a grid cell
export const stairHints = (x, z0, dir, n, run = 0.8, base = 0, m = true) => {
  const out = [];
  for (let i = 0; i < n; i++) { const z = z0 + dir * (i + 0.5) * run, y = base + (i + 1) * 0.5; out.push({ x, y, z }); if (m) out.push({ x: -x, y, z }); }
  return out;
};

export const sideSpawns = (x, y, zs, yaw) => zs.map((z) => ({ x, y, z, yaw }));

// Round props for map.shapes (see buildShapes in build.js). Each helper pushes one or more shapes into S.
// Mirror helpers flip x (and the yaw of anything rotated) so both sides stay identical.
export function shapeKit() {
  const S = [];
  const add = (o) => { S.push(o); return o; };
  const flip = (o) => ({ ...o, p: [-o.p[0], o.p[1], o.p[2]], rot: o.rot ? [o.rot[0], -o.rot[1], -o.rot[2]] : undefined });
  const mirS = (o) => { add(o); if (Math.abs(o.p[0]) > 1e-3) add(flip(o)); };
  // round-crowned tree: trunk + 1-3 low-poly balls
  const tree = (x, z, { y = 0, h = 2.2, r = 1.4, trunk = '#7a5230', leaf = '#5fae45', solid = false, m = true } = {}) => {
    const f = m ? mirS : add;
    f({ g: 'cyl', p: [x, y, z], r: 0.22, h: h + r * 0.3, color: trunk, sides: 7, solid });
    f({ g: 'ball', p: [x, y + h + r * 0.6, z], r, color: leaf });
    f({ g: 'ball', p: [x + r * 0.45, y + h + r * 0.25, z - r * 0.2], r: r * 0.7, color: leaf });
  };
  // pine: trunk + three stacked cones
  const pine = (x, z, { y = 0, h = 7, trunk = '#5a3b22', leaf = '#2f6b3a', solid = false, m = true } = {}) => {
    const f = m ? mirS : add, r = h * 0.28;
    f({ g: 'cyl', p: [x, y, z], r: h * 0.035, h: h * 0.3, color: trunk, sides: 6, solid });
    for (let i = 0; i < 3; i++) f({ g: 'cone', p: [x, y + h * (0.18 + i * 0.22), z], r: r * (1 - i * 0.24), h: h * (0.42 - i * 0.05), color: leaf, sides: 8 });
  };
  // palm: leaning trunk + drooping fronds
  const palm = (x, z, { y = 0, h = 5, lean = 0.18, dir = 0, trunk = '#8a5a34', leaf = '#3fa63c', m = true } = {}) => {
    const f = m ? mirS : add;
    const tx = x + Math.sin(dir) * h * lean, tz = z + Math.cos(dir) * h * lean;
    f({ g: 'cyl', p: [x, y, z], r: 0.24, rt: 0.17, h: h * 1.02, color: trunk, sides: 7, rot: [Math.cos(dir) * lean, 0, -Math.sin(dir) * lean] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + dir;
      f({ g: 'cone', p: [tx, y + h - 0.1, tz], r: 0.55, h: 2.6, color: leaf, sides: 4, scale: [0.28, 1, 1], rot: [0, a, -(Math.PI / 2 + 0.45)] });
    }
  };
  // hex column (basalt, pillars): standable when solid
  const hex = (x, z, { y = 0, h = 2, r = 1.5, color = 'c', solid = true, m = true } = {}) => (m ? mirS : add)({ g: 'cyl', sides: 6, p: [x, y, z], r, h, color, solid });
  return { S, add, mirS, tree, pine, palm, hex };
}

// seeded random so generated details are the same on every client
export function rng(seed = 1) { return () => ((seed = (seed * 9301 + 49297) % 233280) / 233280); }
