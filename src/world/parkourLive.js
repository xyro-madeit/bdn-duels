// Parkour's moving parts (the map's `live` lists from parkour.js): platforms that slide, ride or lift, platforms that
// crumble or blink, spinning bars, laser gates, crosswinds and boost pads. Each level gets a fresh ParkourLive (the
// meshes go in the map's group, so they're cleared with it).
//   pre(dt, me)  before the player's move step: moves platforms (carrying whoever stands on them), wind, boost pads
//   post(dt, me) after it: returns what got you ('bar' | 'laser') or null
import * as THREE from 'three';
import { blockGeometry, paintBlock, surfaceMaterial, surfaceOf } from './build.js';
import { hullBox, hullOf, OUTLINE_MAT } from './pillars.js';
import { PkMech } from './parkourPhys.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// the bounce drum (trampolines) and spring arrow (slanted launch pads): Marius's models, each with its own animation
// (Bounce, Launch) played when it throws you. Loaded once; until they arrive the old flat pads stand in.
const PROPS = {};
let propsLoading = null;
function loadProps() {
  if (propsLoading) return propsLoading;
  const L = new GLTFLoader(), base = import.meta.env.BASE_URL + 'models/';
  propsLoading = Promise.all([['drum', 'pk_bouncedrum'], ['spring', 'pk_springarrow']].map(([k, f]) => L.loadAsync(base + f + '.glb').then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    PROPS[k] = { scene: g.scene, clip: g.animations[0] };
  }).catch(() => {})));
  return propsLoading;
}
loadProps();
const DRUM = { scale: 0.8, sink: 0.3, top: 0.5 }; // sunk a little so its head is 0.5 m over the platform, a step up (parkour.js pad())
const SPRING = { scale: 0.8 };

const OFF = -1e4; // a switched-off collider is parked far below the world
let dustTex = null;

// ---------- models (also exported as GLBs by tools/maps/export_parkour.mjs)

// the chevrons on a boost pad (a texture that scrolls toward where it throws you)
let chevTex = null;
function chevronTexture() {
  if (chevTex) return chevTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
  g.strokeStyle = '#d8ffe6'; g.lineWidth = 12; g.lineJoin = 'miter';
  for (const y of [20, 84]) { g.beginPath(); g.moveTo(8, y + 28); g.lineTo(32, y + 4); g.lineTo(56, y + 28); g.stroke(); }
  chevTex = new THREE.CanvasTexture(c); chevTex.wrapS = chevTex.wrapT = THREE.RepeatWrapping;
  return chevTex;
}
export function makeBoostChevrons(size = 3) {
  const t = chevronTexture().clone(); t.needsUpdate = true; t.repeat.set(1, 1.5);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.8, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x3dff8b }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function makeSweeperBar(R, band) {
  const g = new THREE.Group(), h = band[1] - band[0];
  const bar = new THREE.Mesh(new THREE.BoxGeometry(R * 2, h, 0.3), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x551010, roughness: 0.4 }));
  bar.position.y = (band[0] + band[1]) / 2; bar.castShadow = true; g.add(bar);
  for (let i = -2; i <= 2; i++) if (i) { // white stripes
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, h + 0.02, 0.32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    s.position.set(i * R * 0.4, bar.position.y, 0); g.add(s);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, h + 0.12, 16), new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: 0.6, roughness: 0.35 }));
  hub.position.y = bar.position.y; g.add(hub);
  return g;
}
export function makeLaser(w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xff2440, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const lines = new THREE.Group(); // bright horizontal beams in the curtain
  for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0xffb0bc })); l.position.y = -h / 2 + 0.25 + k * (h - 0.5) / 5; lines.add(l); }
  m.add(lines); m.userData.lines = lines;
  return m;
}

// the bullseye on a shoot-target
let bullTex = null;
function bullseyeTexture() {
  if (bullTex) return bullTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  ['#ffffff', '#ff3b3b', '#ffffff', '#ff3b3b', '#ffffff'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, 62 - i * 12.5, 0, Math.PI * 2); g.fill(); });
  bullTex = new THREE.CanvasTexture(c); bullTex.colorSpace = THREE.SRGBColorSpace;
  return bullTex;
}
export function makeTarget(size = 1.6) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(size / 2, 40), new THREE.MeshBasicMaterial({ map: bullseyeTexture(), color: 0xffffff }));
  return m;
}
export function makeRing(R = 1.6) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 12, 48), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa800, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.4 }));
  return m;
}
// a launch pad's arrow: a tilted plate with chevrons pointing where it throws you
export function makeLauncher() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 2.2), new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: 0.5, roughness: 0.4 }));
  plate.rotation.x = -0.35; plate.position.y = 0.35; g.add(plate);
  const ch = makeBoostChevrons(2.2); ch.material.color.set(0xffde3d); ch.rotation.x = -Math.PI / 2 - 0.35; ch.position.y = 0.45; g.add(ch);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), plate.material); strut.position.set(0, 0.2, 0.75); g.add(strut);
  g.userData.chev = ch;
  return g;
}
// the ice shoes floating over their pad: two clear blue blocks
// Ice shoes are two little-giant ice blocks: chunky rounded cubes, see-through, with a frosty core and a bright rim.
const ICE_MAT = new THREE.MeshPhysicalMaterial({ color: 0x8fdcff, emissive: 0x1f7fe0, emissiveIntensity: 0.35, roughness: 0.05, metalness: 0, transmission: 0.2, transparent: true, opacity: 0.78, clearcoat: 1, clearcoatRoughness: 0.08 });
const ICE_CORE = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fdcff, emissiveIntensity: 0.4, roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false });
const ICE_EDGE = new THREE.LineBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.5 });
export function makeIceBlock(w = 0.6, h = 0.5, d = 0.85) {
  const g = new THREE.Group(), geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.16);
  g.add(new THREE.Mesh(geo, ICE_MAT));
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(Math.min(w, h, d) * 0.3, 0), ICE_CORE); core.scale.set(w / h, 1, d / h); core.rotation.set(0.4, 0.7, 0.2); g.add(core);
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 0.8, h * 0.8, d * 0.8)), ICE_EDGE)); // frost lines inside
  return g;
}
export function makeIceShoes() {
  const g = new THREE.Group();
  for (const sx of [-0.4, 0.4]) { const b = makeIceBlock(0.62, 0.55, 0.9); b.position.set(sx, 0, 0); b.rotation.y = sx * 0.2; g.add(b); }
  return g;
}

// A low-gravity wall. Gates: soft purple light rising up the wall, brighter at the rim, always shown.
// Sides and ceiling: a grid that is only there near you (fades in within ~5 m), so the zone never looks like a big box.
function zoneMaterial(gate, w, h) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMe: { value: new THREE.Vector3(1e5, 1e5, 1e5) }, uGate: { value: gate ? 1 : 0 }, uSize: { value: new THREE.Vector2(w, h) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uGate; uniform vec3 uMe; uniform vec2 uSize; varying vec2 vUv; varying vec3 vW;
      void main() {
        vec2 p = vUv * uSize;                                   // metres across the wall
        float edge = min(min(p.x, uSize.x - p.x), min(p.y, uSize.y - p.y));
        float rim = smoothstep(0.6, 0.0, edge);                 // a bright frame round the wall
        float near = smoothstep(5.0, 1.0, distance(vW, uMe));   // how close you are to this bit of wall
        vec2 c = abs(fract(p / 1.2) - 0.5);
        float grid = smoothstep(0.47, 0.5, max(c.x, c.y));
        float a;
        if (uGate > 0.5) {
          float streak = pow(0.5 + 0.5 * sin(p.x * 2.3 + sin(p.x * 0.7) * 2.0), 6.0) * (0.5 + 0.5 * sin(p.y * 0.9 - uTime * 2.2 + p.x));
          float fade = smoothstep(0.0, 2.5, p.y) * (0.55 + 0.45 * smoothstep(uSize.y, uSize.y - 3.0, p.y));
          a = (0.12 + streak * 0.3) * fade + rim * 0.7 + near * grid * 0.35;
        } else {
          a = near * (grid * 0.4 + 0.04);
        }
        gl_FragColor = vec4(mix(vec3(0.62, 0.38, 1.0), vec3(0.9, 0.8, 1.0), rim), a);
      }`,
  });
}

// ---------- runtime

const near = (me, b, pad = 0) => me.pos.x + me.r > b[0] - pad && me.pos.x - me.r < b[3] + pad && me.pos.z + me.r > b[2] - pad && me.pos.z - me.r < b[5] + pad;
const standing = (me, b) => me.onGround && Math.abs(me.pos.y - b[4]) < 0.08 && near(me, b);
const inside = (me, b) => near(me, b) && me.pos.y < b[4] - 0.05 && me.pos.y + 1.8 > b[1]; // (their body is in the box)

// Crumbling and timed platforms look like one platform until they go. Cracks spread over the top, then it breaks
// along them into jagged chunks. Each chunk has its own collider (the platform shrinks chunk by chunk), tumbles off
// in a random direction and splashes into the lava; then they all rise back out of the lava and fade in together.
// Everything is a function of the time since the crumble began, so a timed platform does the same thing every cycle.
const CRACK = 1.0, SHAKE = 0.2, RISE = 0.6, G = 14, BEV = 0.06;
function seeded(seed) { let s = Math.abs(Math.floor(seed)) % 233280 || 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
// the crack network: a grid of corners (inner ones nudged), every inner edge a zigzag shared by the two chunks it parts
function crackNet(box, rad, r) {
  const [x0, , z0, x1, , z1] = box, w = x1 - x0, d = z1 - z0;
  const nx = Math.max(2, Math.round(w / 1.1)), nz = Math.max(2, Math.round(d / 1.1)), cw = w / nx, cd = d / nz;
  const C = [];
  for (let i = 0; i <= nx; i++) { C.push([]); for (let j = 0; j <= nz; j++) C[i].push([x0 + i * cw + (i > 0 && i < nx ? (r() - 0.5) * 0.3 * cw : 0), z0 + j * cd + (j > 0 && j < nz ? (r() - 0.5) * 0.3 * cd : 0)]); }
  const zig = (a, b, inner) => {
    if (!inner) return [a, b];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), out = [a];
    for (let k = 1; k <= 3; k++) { const t = k / 4 + (r() - 0.5) * 0.08, o = (r() - 0.5) * 0.24; out.push([a[0] + dx * t - (dz / L) * o, a[1] + dz * t + (dx / L) * o]); }
    out.push(b); return out;
  };
  const H = [], V = []; // H[i][j]: corner (i,j) -> (i+1,j); V[i][j]: corner (i,j) -> (i,j+1)
  for (let i = 0; i < nx; i++) { H.push([]); for (let j = 0; j <= nz; j++) H[i].push(zig(C[i][j], C[i + 1][j], j > 0 && j < nz)); }
  for (let i = 0; i <= nx; i++) { V.push([]); for (let j = 0; j < nz; j++) V[i].push(zig(C[i][j], C[i][j + 1], i > 0 && i < nx)); }
  // the platform's rounded corners stay rounded
  const corner = (p, prev, next) => {
    const sx = p[0] === x0 ? 1 : -1, sz = p[1] === z0 ? 1 : -1, o = [p[0] + sx * rad, p[1] + sz * rad];
    const towards = (q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) / L) * rad, p[1] + ((q[1] - p[1]) / L) * rad]; };
    const a = towards(prev), b = towards(next), a0 = Math.atan2(a[1] - o[1], a[0] - o[0]);
    let da = Math.atan2(b[1] - o[1], b[0] - o[0]) - a0; da = ((da + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    return Array.from({ length: 5 }, (_, k) => [o[0] + Math.cos(a0 + (da * k) / 4) * rad, o[1] + Math.sin(a0 + (da * k) / 4) * rad]);
  };
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    let poly = [...H[i][j].slice(0, -1), ...V[i + 1][j].slice(0, -1), ...H[i][j + 1].slice().reverse().slice(0, -1), ...V[i][j].slice().reverse().slice(0, -1)];
    if (rad > 0.02) poly = poly.flatMap((p, k) => ((p[0] === x0 || p[0] === x1) && (p[1] === z0 || p[1] === z1) ? corner(p, poly[(k + poly.length - 1) % poly.length], poly[(k + 1) % poly.length]) : [p]));
    cells.push({ poly, b: [x0 + i * cw, z0 + j * cd, x0 + (i + 1) * cw, z0 + (j + 1) * cd] });
  }
  const cracks = [];
  for (let i = 0; i < nx; i++) for (let j = 1; j < nz; j++) cracks.push(H[i][j]);
  for (let i = 1; i < nx; i++) for (let j = 0; j < nz; j++) cracks.push(V[i][j]);
  return { cells, cracks };
}
// a chunk: its outline pushed up into a slab with softened top and bottom edges, painted like the platform
function chunkGeometry(map, box, poly) {
  const [, y0, , , y1] = box, shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0 - 2 * BEV, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelOffset: -BEV, bevelSegments: 2, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + BEV, 0); g.computeVertexNormals();
  paintBlock(map, g, box);
  return g;
}
// black ribbons along the cracks, draped over the platform's top; nearest the middle first, so they spread outward
function crackGeometry(box, rad, cracks) {
  const [x0, y0, z0, x1, y1, z1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, segs = [];
  const top = (x, z) => { const e = Math.min(x - x0, x1 - x, z - z0, z1 - z); return e >= rad ? y1 : y1 - rad + Math.sqrt(Math.max(0, rad * rad - (rad - e) ** 2)); };
  for (const line of cracks) for (let k = 0; k < line.length - 1; k++) segs.push([line[k], line[k + 1]]);
  segs.sort((a, b) => Math.hypot(a[0][0] + a[1][0] - 2 * cx, a[0][1] + a[1][1] - 2 * cz) - Math.hypot(b[0][0] + b[1][0] - 2 * cx, b[0][1] + b[1][1] - 2 * cz));
  const P = [];
  for (const [a, b] of segs) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, w = 0.035, px = (-dz / L) * w, pz = (dx / L) * w;
    const v = [[a[0] + px, a[1] + pz], [a[0] - px, a[1] - pz], [b[0] - px, b[1] - pz], [b[0] + px, b[1] + pz]].map(([x, z]) => [x - cx, top(x, z) + 0.012 - cy, z - cz]);
    P.push(...v[0], ...v[2], ...v[1], ...v[0], ...v[3], ...v[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return { g, n: segs.length };
}
const CRACK_MAT = new THREE.MeshBasicMaterial({ color: 0x111111, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
class Pieces {
  // timed: chunks go `span` s after the cracks; crumbling: one every `step` s, and the one you landed on goes last
  constructor(live, box, { step = null, span = 1.0 } = {}) {
    const [x0, y0, z0, x1, y1, z1, key] = box, map = live.map;
    const R = (map.round && map.round[key]) || 0, rad = Math.min(R, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2);
    const r = seeded(x0 * 131 + z0 * 71 + y1 * 13), net = crackNet(box, rad, r);
    this.live = live; this.box = box; this.c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    this.whole = live.blockMesh(box); // the platform as it looks until it cracks
    const ck = crackGeometry(box, rad, net.cracks); this.cracks = new THREE.Mesh(ck.g, CRACK_MAT); this.crackN = ck.n; this.cracks.visible = false; this.whole.add(this.cracks);
    this.mat = surfaceMaterial(surfaceOf(map, key), { moving: true });
    this.list = net.cells.map(({ poly, b: [bx0, bz0, bx1, bz1] }) => {
      const g = chunkGeometry(map, box, poly), at = new THREE.Vector3((bx0 + bx1) / 2, (y0 + y1) / 2, (bz0 + bz1) / 2);
      g.translate(-at.x, -at.y, -at.z);
      const mesh = new THREE.Mesh(g, this.mat); mesh.position.copy(at); mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; live.group.add(mesh);
      if (map.outlines) { const o = new THREE.Mesh(hullOf(g), OUTLINE_MAT); o.userData.outline = true; mesh.add(o); mesh.userData.outlineMesh = o; }
      const b = [bx0, y0, bz0, bx1, y1, bz1, key], a = r() * Math.PI * 2;
      return { b, mesh, home: at, col: live.world.add(b.slice(0, 3), b.slice(3, 6)), solid: true,
        vx: Math.cos(a) * (1 + r() * 1.6), vz: Math.sin(a) * (1 + r() * 1.6), vy: 0.6 + r() * 1.4, ax: r() - 0.5, az: r() - 0.5, spin: 3 + r() * 5 };
    });
    for (let i = this.list.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [this.list[i], this.list[k]] = [this.list[k], this.list[i]]; } // the order they go in
    this.step = step ?? span / Math.max(1, this.list.length - 1);
    this.lastDrop = CRACK + (this.list.length - 1) * this.step;
  }
  lastFor(me) { // crumbling: whatever you're standing on goes last
    const k = this.list.findIndex((p) => near(me, p.b, -0.05)), i = k >= 0 ? k : this.list.findIndex((p) => near(me, p.b));
    if (i >= 0) this.list.push(...this.list.splice(i, 1));
  }
  // tau: seconds since the cracks began (< 0: whole); rise: seconds into rising back (null: not rising)
  pose(tau, rise, me) {
    const lavaY = this.live.lavaY, mat = this.mat, w = this.whole;
    const loud = Math.hypot(this.c[0] - me.pos.x, this.c[2] - me.pos.z) < 14; // only the ones near you make a sound
    const intact = rise == null && tau < CRACK; // the one-piece platform is showing
    w.visible = intact; w.position.set(this.c[0], this.c[1], this.c[2]);
    if (intact && tau >= 0) { // cracking: the lines spread from the middle and it trembles more and more
      const f = tau / CRACK, j = 0.012 + f * 0.035;
      this.cracks.visible = true; this.cracks.geometry.setDrawRange(0, 6 * Math.ceil(this.crackN * Math.min(1, f / 0.75)));
      w.position.x += (Math.random() - 0.5) * j; w.position.z += (Math.random() - 0.5) * j;
      if (!this.creaked) { this.creaked = true; if (loud) this.live.sound('burn'); }
    } else { this.cracks.visible = false; if (tau < 0) this.creaked = false; }
    let opacity = 1;
    this.list.forEach((p, k) => {
      const m = p.mesh, t0 = CRACK + k * this.step;
      let solid = true;
      m.rotation.set(0, 0, 0); m.position.copy(p.home); m.visible = !intact;
      if (rise != null) { // up out of the lava, a little staggered, fading in as they come together
        const u = Math.min(1, Math.max(0, (rise - (k % 4) * 0.05) / (RISE - 0.15))), e = 1 - Math.pow(1 - u, 3);
        m.position.y = lavaY - 1.2 + (p.home.y - lavaY + 1.2) * e; opacity = Math.min(1, rise / RISE); solid = false; p.splashed = p.dropped = false;
      } else if (tau >= t0 - SHAKE && tau < t0) { // about to go: a last wobble
        m.position.x += (Math.random() - 0.5) * 0.08; m.position.z += (Math.random() - 0.5) * 0.08; m.rotation.z = (Math.random() - 0.5) * 0.06;
      } else if (tau >= t0) { // falling: off in its own direction, tumbling, into the lava
        const f = tau - t0; solid = false;
        if (!p.dropped) { p.dropped = true; if (loud && k % 2 === 0) this.live.sound('brickBreak'); }
        m.position.set(p.home.x + p.vx * f, p.home.y + p.vy * f - 0.5 * G * f * f, p.home.z + p.vz * f);
        m.rotation.set(p.ax * p.spin * f, 0, p.az * p.spin * f);
        if (m.position.y < lavaY) { if (!p.splashed) { p.splashed = true; this.live.splashAt(m.position.x, m.position.z, 0.5); } m.visible = false; }
      } else p.dropped = p.splashed = false;
      // the collider follows, but a chunk never closes up around someone standing in its place
      if (solid && !p.solid && !inside(me, p.b)) { p.solid = true; setBox(p.col, p.b); }
      else if (!solid && p.solid) { p.solid = false; offBox(p.col); }
      if (m.userData.outlineMesh) m.userData.outlineMesh.visible = opacity > 0.75;
    });
    const fade = opacity < 1;
    if (mat.transparent !== fade) { mat.transparent = fade; mat.needsUpdate = true; }
    mat.opacity = opacity; mat.depthWrite = opacity > 0.6;
  }
}
const setBox = (col, b) => { col.min[0] = b[0]; col.min[1] = b[1]; col.min[2] = b[2]; col.max[0] = b[3]; col.max[1] = b[4]; col.max[2] = b[5]; };
const offBox = (col) => { col.min[1] = OFF - 1; col.max[1] = OFF; };
export class ParkourLive {
  // hooks: { sound(name) } (optional)
  constructor(map, world, group, hooks = {}) {
    this.map = map; this.world = world; this.hooks = hooks; this.t = 0;
    const L = map.live || {};
    this.group = new THREE.Group(); group.add(this.group);
    this.lavaY = map.liquid ? map.liquid.y : -6;
    this.splash = group.userData.splash || null;
    const blockMesh = this.blockMesh = (b) => {
      const c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
      const m = new THREE.Mesh(blockGeometry(map, b, [0, 0, 0]), surfaceMaterial(surfaceOf(map, b[6]), { moving: true }));
      m.position.set(...c); m.castShadow = m.receiveShadow = true; this.group.add(m);
      if (map.outlines) { const o = new THREE.Mesh(hullBox(b, map, [0, 0, 0]), OUTLINE_MAT); o.userData.outline = true; m.add(o); m.userData.outlineMesh = o; } // black outline
      return m;
    };
    this.movers = (L.movers || []).map((o) => ({ ...o, home: o.box.slice(), cur: o.box.slice(), mesh: blockMesh(o.box), col: world.add(o.box.slice(0, 3), o.box.slice(3, 6)) }));
    // crumbling (stand on it and it goes) and timed (it goes on a fixed beat) platforms: both break up piece by piece
    this.crumbles = (L.crumbles || []).map((o) => ({ ...o, pc: new Pieces(this, o.box, { step: 0.3 }), st: 'idle', st_t: 0 }));
    this.blinks = (L.blinks || []).map((o) => ({ ...o, pc: new Pieces(this, o.box, { span: o.span ?? 1.0 }) }));
    this.sweepers = (L.sweepers || []).map((o) => { const mesh = makeSweeperBar(o.R, o.band); mesh.position.set(o.x, o.y, o.z); this.group.add(mesh); return { ...o, mesh, a: o.ph }; });
    this.lasers = (L.lasers || []).map((o) => {
      const b = o.box, wx = b[3] - b[0], wz = b[5] - b[2], mesh = makeLaser(Math.max(wx, wz), b[4] - b[1]);
      mesh.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); if (wz > wx) mesh.rotation.y = Math.PI / 2;
      this.group.add(mesh); return { ...o, mesh, lit: false };
    });
    this.winds = (L.winds || []).map((o) => {
      const N = 36, b = o.box, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.04, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), N);
      const seeds = Array.from({ length: N }, (_, i) => [Math.abs(Math.sin(i * 12.9898)) % 1, Math.abs(Math.sin(i * 78.233)) % 1, Math.abs(Math.sin(i * 37.719)) % 1]);
      im.frustumCulled = false; this.group.add(im);
      return { ...o, im, seeds, dummy: new THREE.Object3D(), b };
    });
    this.boosts = (L.boosts || []).map((o) => { const mesh = makeBoostChevrons(3); mesh.position.set(o.x, o.y + 0.04, o.z); mesh.rotation.z = Math.atan2(-o.dir[0], -o.dir[2]); this.group.add(mesh); return { ...o, mesh, cool: 0 }; });
    // ---- 301 on: the mechanics in parkourPhys.js, and how they look
    this.mech = new PkMech(L, world, { sound: (n) => this.sound(n), toast: (t) => hooks.toast && hooks.toast(t), launched: (b) => this.launched(b) });
    const yawOf = (d) => Math.atan2(-d[0], -d[2]);
    this.beltFx = (L.belts || []).map((o) => {
      const b = o.box, w = b[3] - b[0], d = b[5] - b[2], along = o.dir[0] ? w : d, across = o.dir[0] ? d : w;
      const m = makeBoostChevrons(1); m.geometry.dispose(); m.geometry = new THREE.PlaneGeometry(across * 0.8, along); m.material.color.set(0x9aa4b8); m.material.opacity = 0.5;
      m.material.map.repeat.set(1, along / 1.6); m.position.set((b[0] + b[3]) / 2, b[4] + 0.02, (b[2] + b[5]) / 2); m.rotation.z = yawOf(o.dir);
      this.group.add(m); return { m, s: o.s, along };
    });
    this.launchFx = (L.launchers || []).map((o) => { const g = makeLauncher(); g.position.set(o.x, o.y, o.z); g.rotation.y = yawOf(o.dir); this.group.add(g); return g; });
    // the models: a drum on every trampoline, a spring arrow on every slanted pad
    this.props = []; this.dust = [];
    loadProps().then(() => {
      if (!this.group.parent) return; // (the level was left before they loaded)
      const add = (k, x, y, z, yaw, scale) => {
        const P = PROPS[k]; if (!P) return null;
        const g = P.scene.clone(); g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(scale); this.group.add(g);
        const mixer = new THREE.AnimationMixer(g), act = P.clip ? mixer.clipAction(P.clip) : null;
        if (act) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = false; }
        const it = { g, mixer, act }; this.props.push(it); return it;
      };
      for (const p of map.pads || []) if (p.drum) p.fx = add('drum', p.x, p.y - DRUM.top - DRUM.sink, p.z, 0, DRUM.scale);
      (L.launchers || []).forEach((o, i) => { const it = add('spring', o.x, o.y, o.z, yawOf(o.dir), SPRING.scale); if (it) { o.fx = it; this.launchFx[i].visible = false; } });
    });
    this.gearFx = (L.gear || []).map((o) => {
      if (!o.gear) return null;
      const g = makeIceShoes(); g.position.set(o.x, o.y + 1.3, o.z); g.scale.setScalar(1.5); this.group.add(g); return { g, o };
    }).filter(Boolean);
    this.ringFx = (L.rings || []).map((o) => { const m = makeRing(o.R); m.position.set(o.x, o.y, o.z); m.rotation.y = yawOf(o.dir); this.group.add(m); return { m, o }; });
    // low-gravity zones: a shimmering gate where you go in and where you come out; the sides and top stay hidden
    // until you get close to them, then a grid fades in around you so you can see you're about to leave
    this.zoneFx = (L.zones || []).map((o) => {
      const b = o.box, along = o.dir && Math.abs(o.dir[0]) > 0.5 ? 0 : 2, g = new THREE.Group(), mats = [];
      const W = b[3] - b[0], H = b[4] - b[1], D = b[5] - b[2], cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2;
      const face = (w, h, pos, ry, rx, gate) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), zoneMaterial(gate, w, h)); m.position.set(...pos); m.rotation.set(rx, ry, 0); m.renderOrder = 2; g.add(m); mats.push(m.material);
      };
      // gates: across the course at both ends
      if (along === 2) { for (const z of [b[2], b[5]]) face(W, H, [cx, cy, z], 0, 0, true); for (const x of [b[0], b[3]]) face(D, H, [x, cy, cz], Math.PI / 2, 0, false); }
      else { for (const x of [b[0], b[3]]) face(D, H, [x, cy, cz], Math.PI / 2, 0, true); for (const z of [b[2], b[5]]) face(W, H, [cx, cy, z], 0, 0, false); }
      face(W, D, [cx, b[4], cz], 0, -Math.PI / 2, false); // the ceiling
      this.group.add(g);
      const N = 60, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xe2c6ff }), N); im.frustumCulled = false; this.group.add(im);
      return { b, im, N, mats, seeds: Array.from({ length: N }, (_, i) => [Math.abs(Math.sin(i * 12.9898)) % 1, Math.abs(Math.sin(i * 78.233)) % 1, Math.abs(Math.sin(i * 37.719)) % 1]), dummy: new THREE.Object3D() };
    });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: 0.7, roughness: 0.35 });
    for (const z of L.zips || []) {
      const a = new THREE.Vector3(...z.a), b = new THREE.Vector3(...z.b), len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 6), cableMat); m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); this.group.add(m);
      for (const p of [a, b]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x664400 })); post.position.copy(p); this.group.add(post); }
    }
    this.handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x664400 })); this.handle.visible = false; this.group.add(this.handle);
    // the ice blocks on your own feet while you wear the shoes (look down to see them)
    this.feet = makeIceShoes(); this.feet.scale.setScalar(0.85); this.feet.visible = false; this.group.add(this.feet); this.stride = 0;
    // ghost platforms: see-through until switched on; they flicker in their last second
    this.ghostFx = this.mech.ghosts.map((g) => {
      const m = blockMesh(g.box); m.material = m.material.clone(); m.material.transparent = true; m.material.color.set(0x7cf3ff); return { g, m };
    });
    this.plateFx = (L.plates || []).map((o) => {
      const b = o.box, m = new THREE.Mesh(new THREE.BoxGeometry(b[3] - b[0], 0.08, b[5] - b[2]), new THREE.MeshStandardMaterial({ color: 0xff4040, emissive: 0x991010, roughness: 0.4 }));
      m.position.set((b[0] + b[3]) / 2, b[4] + 0.04, (b[2] + b[5]) / 2); this.group.add(m); return { o, m };
    });
    this.targetFx = this.mech.targets.map((tg) => {
      const b = tg.box, m = makeTarget(1.6);
      m.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2 + tg.dir[2] * 0.07); m.position.x += tg.dir[0] * 0.07;
      m.rotation.y = Math.atan2(tg.dir[0], tg.dir[2]); this.group.add(m); return { tg, m };
    });
  }

  // drawn state of the 301-on mechanics
  tickFx(dt, me) {
    const t = this.t, M = this.mech;
    for (const f of this.beltFx) f.m.material.map.offset.y = -t * f.s / 1.6 * 0.66;
    for (const g of this.launchFx) g.userData.chev.material.map.offset.y = -t * 1.6;
    for (const { g, o } of this.gearFx) { g.visible = M.gear !== o.gear; g.rotation.y += dt * 1.4; g.position.y = o.y + 1.3 + Math.sin(t * 2.4) * 0.15; }
    for (const { m, o } of this.ringFx) { const f = Math.max(0, o.flash || 0); m.scale.setScalar(1 + f * 0.6); m.material.emissiveIntensity = 0.9 + f * 3; }
    for (const z of this.zoneFx) { // slow motes drifting up; the walls know where you are
      const b = z.b;
      for (const m of z.mats) { m.uniforms.uTime.value = t; if (me) m.uniforms.uMe.value.set(me.pos.x, me.pos.y + 0.9, me.pos.z); }
      for (let i = 0; i < z.N; i++) { const [a, c, d] = z.seeds[i]; z.dummy.position.set(b[0] + a * (b[3] - b[0]), b[1] + ((d + t * 0.05) % 1) * (b[4] - b[1]), b[2] + c * (b[5] - b[2])); z.dummy.updateMatrix(); z.im.setMatrixAt(i, z.dummy.matrix); }
      z.im.instanceMatrix.needsUpdate = true;
    }
    for (const { g, m } of this.ghostFx) {
      const left = M.on[g.id] || 0, on = g.solid;
      m.material.opacity = on ? (left < 1 ? (Math.sin(t * 30) > 0 ? 0.95 : 0.35) : 0.95) : 0.3 + Math.sin(t * 3) * 0.06; // (off: a faint shimmer so you can see where it will be)
      m.material.depthWrite = on;
      if (m.userData.outlineMesh) m.userData.outlineMesh.visible = on;
    }
    for (const { o, m } of this.plateFx) { const on = (M.on[o.id] || 0) > 0; m.material.color.set(on ? 0x3dff6b : 0xff4040); m.material.emissive.set(on ? 0x0b6620 : 0x991010); }
    for (const { tg, m } of this.targetFx) m.material.color.set(tg.hitT > 0 ? 0x5dff7a : 0xffffff);
    for (const it of this.props) it.mixer.update(dt);
    for (let i = this.dust.length - 1; i >= 0; i--) { // dust puffs: drift out and up, grow, fade
      const d = this.dust[i]; d.t += dt; const u = d.t / d.life;
      if (u >= 1) { this.group.remove(d.m); d.m.material.dispose(); this.dust.splice(i, 1); continue; }
      d.m.position.addScaledVector(d.v, dt); d.v.multiplyScalar(Math.exp(-3.2 * dt)); d.v.y -= 0.6 * dt;
      d.m.scale.setScalar(d.s0 * (1 + u * 2.2)); d.m.material.opacity = 0.8 * (1 - u) * Math.min(1, u * 8);
    }
    if (me) { // ice blocks on your feet: under you, facing where you look, shuffling as you slide along
      const F = this.feet, sp = Math.hypot(me.vel.x, me.vel.z); F.visible = M.gear === 'ice';
      if (F.visible) {
        this.stride += dt * sp * (me.onGround ? 1.1 : 0.2);
        F.position.set(me.pos.x, me.pos.y + 0.24, me.pos.z); F.rotation.y = this._yaw || 0;
        const k = Math.min(1, sp / 8) * 0.22;
        F.children[0].position.z = Math.sin(this.stride) * k; F.children[1].position.z = -Math.sin(this.stride) * k;
      }
    }
    const Z = M.zip; this.handle.visible = !!Z;
    if (Z) { this.handle.position.set(me.pos.x, me.pos.y + 2.05, me.pos.z); this.handle.rotation.y = Math.atan2(Z.d[0], Z.d[2]) + Math.PI / 2; }
  }

  reset(gear = null) { // back to a checkpoint: crumbled platforms back in place, switches off, the gear you had there
    for (const c of this.crumbles) { c.st = 'idle'; c.st_t = 0; c.pc.pose(-1, null, { pos: { x: 1e9, y: 1e9, z: 1e9 }, r: 0 }); }
    this.mech.reset(gear);
  }

  pre(dt, me, cmd = {}) {
    const t = (this.t += dt);
    if (cmd) this._yaw = cmd.yaw;
    this.mech.pre(dt, me, cmd); this.mech.t = t;
    this.tickFx(dt, me);
    // moving platforms: carry whoever stands on them
    for (const m of this.movers) {
      const h = m.home;
      let ox, oy, oz;
      if (m.orbit) { // round a circle: flat (carousel) or upright (ferris wheel)
        const a = m.w * t + m.ph, c = Math.cos(a) * m.orbit.R, sn = Math.sin(a) * m.orbit.R, u = m.dir;
        if (m.orbit.plane === 'h') { ox = u[0] * c - u[2] * sn; oy = 0; oz = u[2] * c + u[0] * sn; } else { ox = u[0] * c; oy = sn; oz = u[2] * c; }
      } else { const off = m.amp * Math.sin(m.w * t + m.ph); ox = m.dir[0] * off; oy = m.dir[1] * off; oz = m.dir[2] * off; }
      const nb = [h[0] + ox, h[1] + oy, h[2] + oz, h[3] + ox, h[4] + oy, h[5] + oz];
      const dx = nb[0] - m.cur[0], dy = nb[1] - m.cur[1], dz = nb[2] - m.cur[2];
      if (standing(me, m.cur)) { me.pos.x += dx; me.pos.y += dy; me.pos.z += dz; me.prevPos.x += dx; me.prevPos.y += dy; me.prevPos.z += dz; }
      m.cur = nb; setBox(m.col, nb);
      m.mesh.position.set((nb[0] + nb[3]) / 2, (nb[1] + nb[4]) / 2, (nb[2] + nb[5]) / 2);
    }
    // crumbling platforms: stand on one and it breaks up piece by piece; 2 s after the last piece it rises back
    for (const c of this.crumbles) {
      c.st_t += dt;
      if (c.st === 'idle') { if (c.pc.list.some((p) => standing(me, p.b))) { c.st = 'go'; c.st_t = 0; c.pc.lastFor(me); } else continue; }
      if (c.st === 'go' && c.st_t > c.pc.lastDrop + 2 && !near(me, c.box, 0.2)) { c.st = 'rise'; c.st_t = 0; }
      if (c.st === 'rise' && c.st_t >= RISE) { c.st = 'idle'; c.st_t = 0; c.pc.pose(-1, null, me); continue; }
      c.pc.pose(c.st === 'go' ? c.st_t : 0, c.st === 'rise' ? c.st_t : null, me);
    }
    // timed platforms: whole for `on` s, then crumble piece by piece, and rise back out of the lava before the next
    // period starts (same order and timing every time, so you can learn it)
    for (const b of this.blinks) {
      const u = (((t + b.ph) % b.period) + b.period) % b.period;
      b.pc.pose(u - b.on, u >= b.period - RISE ? u - (b.period - RISE) : null, me);
    }
    // crosswinds push you sideways (on the ground and in the air)
    for (const w of this.winds) {
      const b = w.b, p = me.pos;
      if (p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5] && p.y > b[1] && p.y < b[4]) { p.x += w.dir[0] * w.s * dt; p.z += w.dir[2] * w.s * dt; }
      // streaks blowing across
      for (let i = 0; i < w.seeds.length; i++) {
        const [a, c, d] = w.seeds[i], along = ((a + t * w.s * 0.25) % 1);
        const ax = w.dir[0] ? b[0] + (w.dir[0] > 0 ? along : 1 - along) * (b[3] - b[0]) : b[0] + c * (b[3] - b[0]);
        const az = w.dir[2] ? b[2] + (w.dir[2] > 0 ? along : 1 - along) * (b[5] - b[2]) : b[2] + c * (b[5] - b[2]);
        w.dummy.position.set(w.dir[0] ? ax : ax, b[1] + 1 + d * 4, w.dir[0] ? b[2] + c * (b[5] - b[2]) : az);
        w.dummy.rotation.set(0, Math.atan2(w.dir[0], w.dir[2]), 0); w.dummy.updateMatrix();
        w.im.setMatrixAt(i, w.dummy.matrix);
      }
      w.im.instanceMatrix.needsUpdate = true;
    }
    // boost pads
    for (const b of this.boosts) {
      b.cool -= dt; b.mesh.material.map.offset.y = -t * 1.6;
      if (b.cool <= 0 && me.onGround && Math.hypot(me.pos.x - b.x, me.pos.z - b.z) < b.r && Math.abs(me.pos.y - b.y) < 0.35) {
        me.vel.x = b.dir[0] * b.s; me.vel.z = b.dir[2] * b.s; me.launch(b.vy); if (me.sliding) me.endSlide();
        b.cool = 0.5; this.sound('pad');
      }
    }
  }

  // after the move step: spinning bars and lasers. Returns what got you, or null.
  post(dt, me) {
    const t = this.t, p = me.pos;
    let hit = null;
    for (const s of this.sweepers) {
      s.a = s.ph + s.w * t; s.mesh.rotation.y = -s.a; s.cool = (s.cool || 0) - dt;
      const y0 = s.y + s.band[0], y1 = s.y + s.band[1];
      if (p.y < y1 && p.y + me.h > y0) {
        const ux = Math.cos(s.a), uz = Math.sin(s.a), rx = p.x - s.x, rz = p.z - s.z;
        const k = Math.max(-s.R, Math.min(s.R, rx * ux + rz * uz));
        // hit: flung hard the way the bar is sweeping (and up), instead of eliminated
        if (Math.hypot(rx - ux * k, rz - uz * k) < me.r + 0.15 && !(s.cool > 0)) {
          const sg = Math.sign(k * s.w) || 1, tx = -uz * sg, tz = ux * sg, rl = Math.hypot(rx, rz) || 1;
          // a hard knock: way past running speed, kept all the way down (WASD only nudges it)
          me.knock((tx * 0.85 + (rx / rl) * 0.35) * 34, Math.max(me.vel.y, 11), (tz * 0.85 + (rz / rl) * 0.35) * 34, 1.6);
          s.cool = 0.35; this.sound('slam');
        }
      }
    }
    for (const l of this.lasers) {
      const u = (((t + l.ph) % l.period) + l.period) % l.period, on = u < l.on, soon = !on && u > l.period - 0.3;
      if (on && !l.lit && Math.abs(p.x - (l.box[0] + l.box[3]) / 2) + Math.abs(p.z - (l.box[2] + l.box[5]) / 2) < 12) this.sound('zap');
      l.lit = on;
      l.mesh.material.opacity = on ? 0.55 + Math.sin(t * 60) * 0.12 : soon ? 0.2 : 0.04;
      l.mesh.userData.lines.visible = on;
      const b = l.box;
      if (on && p.x + me.r * 0.7 > b[0] && p.x - me.r * 0.7 < b[3] && p.z + me.r * 0.7 > b[2] && p.z - me.r * 0.7 < b[5] && p.y < b[4] && p.y + me.h > b[1]) hit = 'laser';
    }
    return hit;
  }

  play(it) { if (it && it.act) { it.act.reset(); it.act.play(); } }
  bounced(p) { this.play(p.fx); this.puff(p.x, p.y - DRUM.top, p.z, 1.2, 18); }
  launched(o) { this.play(o.fx); this.puff(o.x, o.y, o.z, 0.9, 8); }
  // a ring of soft dust kicked up round (x, y, z)
  puff(x, y, z, R = 1.2, n = 14) {
    if (!dustTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); dustTex = new THREE.CanvasTexture(c); }
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4, sp = 2.2 + Math.random() * 1.8;
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0xcbbfa8, transparent: true, opacity: 0, depthWrite: false }));
      m.position.set(x + Math.cos(a) * R, y + 0.15 + Math.random() * 0.2, z + Math.sin(a) * R); this.group.add(m);
      const s0 = 0.6 + Math.random() * 0.4; m.scale.setScalar(s0);
      this.dust.push({ m, t: 0, life: 0.7 + Math.random() * 0.35, s0, v: new THREE.Vector3(Math.cos(a) * sp, 0.6 + Math.random() * 0.8, Math.sin(a) * sp) });
    }
  }
  sound(n) { if (this.hooks.sound) this.hooks.sound(n); }
  splashAt(x, z, r) { if (this.splash) this.splash(x, z, r); }
}
