import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { isPillar, capBlock, pillarGeometry, hullBox, pillarMeshes, PLATFORM_KEYS, pillarSplit, pillarInset } from './pillars.js';
import { TOON } from './toon.js';
import { buildLava } from './lava.js';
import { detailMaps, enhance, reliefOf } from '../fx/surface.js';

// Turns a map's block list into colliders + merged meshes, one per surface type.
// Each block gets world-scale UVs (box-projected, 1 texture tile = 2 m) so textures never stretch,
// and its palette color as a vertex tint over a neutral procedural detail texture.
const SURFACE = { ground: 'concrete', wall: 'concrete', trim: 'concrete', a: 'container', c: 'container', b: 'wood', d: 'steel' };

export function buildMap(scene, world, map) {
  world.clear();
  const group = new THREE.Group();
  group.userData.isMap = true;
  const buckets = {};
  // decor blocks render but don't collide (skylines, distant mountains)
  const pStone = [], pLine = [];
  const all = map.blocks.map((b) => [...b, true]).concat((map.decor || []).map((b) => [...b, false]));
  // mesh maps (made from a model): collide with the sliced boxes, draw the model's own triangles
  for (const c of map.colliders || []) world.add([c[0], c[1], c[2]], [c[3], c[4], c[5]]);
  if (map.mesh) group.add(meshFromTris(map));
  for (const [x0, y0, z0, x1, y1, z1, key, solid] of all) {
    const surf = (map.surfaces && map.surfaces[key]) || SURFACE[key] || 'concrete';
    // (paint: road lines, stripes, paths don't collide). Surface 'none': an invisible barrier that also eats projectiles
    if (solid && y1 - y0 > 0.03) {
      if (map.pillars && isPillar(map, [x0, y0, z0, x1, y1, z1, key])) { // a column: the top is full size, the shaft below it is as thin as it looks
        const [, cy] = pillarSplit([x0, y0, z0, x1, y1, z1, key]), k = pillarInset() - 0.02;
        world.add([x0, cy, z0], [x1, y1, z1]); world.add([x0 + k, y0, z0 + k], [x1 - k, cy, z1 - k]);
      } else world.add([x0, y0, z0], [x1, y1, z1], surf === 'none' ? { barrier: true } : {});
    }
    if (key === 'ground' || surf === 'none') continue;
    let blk = [x0, y0, z0, x1, y1, z1, key];
    // parkour: a black outline round every platform, and tall ones drawn as columns under their top slab (pillars.js)
    if (map.outlines && solid && PLATFORM_KEYS.includes(key)) {
      if (isPillar(map, blk)) { const [s, l] = pillarGeometry(map, blk); pStone.push(...s); pLine.push(...l); blk = capBlock(blk); }
      else pLine.push(hullBox(blk, map));
    }
    const g = blockGeometry(map, blk);
    const toon = toonOf(surf);
    if (toon && toon.side) { // cartoon kinds can dress the sides differently (grass on top, dirt down the sides)
      const [top, side] = splitTop(g);
      if (top) (buckets[surf] || (buckets[surf] = [])).push(top);
      if (side) { const sk = 'toon:' + toon.side; (buckets[sk] || (buckets[sk] = [])).push(side); }
    } else (buckets[surf] || (buckets[surf] = [])).push(g);
  }
  for (const surf in buckets) { // ('gridwall': room walls and roofs, cast no shadow or they'd shade the whole room)
    const mat = surfaceMaterial(surf, map.id === 'snowbridge' && surf === 'concrete' ? { sss: SNOW_SSS } : {});
    for (const geo of mergeCells(buckets[surf])) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = surf !== 'ceiling' && surf !== 'gridwall' && surf !== 'glow' && surf !== 'beam'; mesh.receiveShadow = surf !== 'glow' && surf !== 'beam';
      mesh.userData.surface = surf; // (map previews hide ceilings to show the layout from above)
      group.add(mesh);
    }
  }
  if (pStone.length || pLine.length) group.add(...pillarMeshes(pStone, pLine, surfaceMaterial('plain')));
  // round things: pillars, cones, tree crowns, palm fronds (see util.js shape helpers)
  if (map.shapes && map.shapes.length) group.add(...buildShapes(map, world));
  // dressing over the greybox (maps/detail.js): drawn only, merged per surface kind
  if (map.details && map.details.length) group.add(...buildDetails(map));
  // lava or water: a flat sheet that eliminates whoever drops into it
  world.hazardY = null;
  if (map.liquid) {
    const L = map.liquid;
    if (L.kind === 'lava') { // a live liquid with bubbles (lava.js); the map's tick animates it
      const lava = buildLava(L, L.size || 600, map.bounds);
      group.add(lava.group); group.userData.tick = lava.tick; group.userData.splash = lava.splash;
    } else {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(L.size || 600, L.size || 600), liquidMaterial(L));
      sheet.rotation.x = -Math.PI / 2; sheet.position.y = L.y; sheet.receiveShadow = true;
      group.add(sheet);
    }
    world.hazardY = L.y + (L.depth ?? 0.15);
  }

  // the void eliminates you only well below the arena (falling a few seconds first)
  world.killY = (map.killY ?? -25) - 30;
  if (map.noGround || map.mesh) {
    if (map.mesh) { scene.add(group); return group; }
    // chasm maps: a dim floor far below for depth (not solid; falling past killY eliminates)
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 1 }));
    deep.rotation.x = -Math.PI / 2; deep.position.y = world.killY - 12;
    group.add(deep);
    scene.add(group);
    return group;
  }
  // ground: big concrete slab with expansion joints every 4 m
  const gk = map.surfaces && map.surfaces.ground;
  const gmat = surfaceMaterial(gk === 'grid' ? 'gridfloor' : GROUND_KINDS.includes(gk) ? gk : 'floor');
  gmat.vertexColors = false; gmat.needsUpdate = true;
  gmat.color.set(map.palette.ground);
  const GS = map.groundSize || map.size || 44; // groundSize: the ground runs on past the fence under the scenery
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS), gmat);
  const gtile = map.surfaces && map.surfaces.ground === 'grid' ? Math.round(GS / GRID_TILE) : Math.round(GS / 4);
  ground.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * gtile; });
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  group.add(ground);

  scene.add(group);
  return group;
}

// Merge geometries into as few meshes as is useful: one when they're light, or one per 20 m cell when they're heavy, so
// the parts of a detailed map behind you (or outside a reflection) are skipped instead of drawn.
const CELL = 20, HEAVY = 9000; // metres; vertices
function mergeCells(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g)), n = list.reduce((s, g) => s + g.attributes.position.count, 0);
  if (n < HEAVY) return [mergeGeometries(list)];
  const cells = new Map();
  for (const g of list) { g.computeBoundingBox(); const b = g.boundingBox, k = Math.floor((b.min.x + b.max.x) / 2 / CELL) + ',' + Math.floor((b.min.z + b.max.z) / 2 / CELL); (cells.get(k) || cells.set(k, []).get(k)).push(g); }
  return [...cells.values()].map((l) => mergeGeometries(l));
}

// One map block as a box geometry: world-scale UVs and the palette colour as vertex tint (with a contact shadow at the
// base). `at` [x, y, z] builds it centred there instead of at the block's own place (parkour's moving platforms).
export function surfaceOf(map, key) { return (map.surfaces && map.surfaces[key]) || SURFACE[key] || 'concrete'; }
export function blockGeometry(map, [x0, y0, z0, x1, y1, z1, key], at = null) {
  const surf = surfaceOf(map, key);
  const R = surf === 'soft' ? 0.35 : (map.round && map.round[key]) || 0; // map.round: a corner radius per block key
  const rad = R ? Math.min(R, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2) : 0;
  const g = rad > 0.02 ? new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, surf === 'soft' ? 2 : rad > 0.15 ? 3 : 1, rad) : new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  paintBlock(map, g, [x0, y0, z0, x1, y1, z1, key]);
  if (at) g.translate(at[0] - (x0 + x1) / 2, at[1] - (y0 + y1) / 2, at[2] - (z0 + z1) / 2);
  return g;
}
// texture coordinates and vertex colours for a block's geometry (in world space), as blockGeometry does them; also used
// for the jagged chunks a crumbling platform breaks into (parkourLive.js)
export function paintBlock(map, g, [x0, y0, z0, x1, y1, z1, key]) {
  const surf = surfaceOf(map, key), col = new THREE.Color();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  const colors = new Float32Array(pos.count * 3);
  col.set(map.palette[key] || '#888888');
  const jitter = 0.94 + (Math.abs(Math.sin(x0 * 12.9 + z0 * 78.2 + y0 * 3.7)) * 0.12);
  const toon = toonOf(surf);
  const grid = surf === 'grid' || surf === 'gridwall';
  const tile = toon ? toon.tile : surf === 'container' ? 2.6 : surf === 'sandstone' ? 4 : grid ? map.gridTile || GRID_TILE : surf.startsWith('img:') ? map.texTile || 2 : surf.startsWith('pic:') ? 3.2 : 2;
  // grid tiles: every face is split into whole tiles, edge to edge (no cut-off tiles at the edges)
  const fit = (v, lo, hi) => ((v - lo) / (hi - lo)) * Math.max(1, Math.round((hi - lo) / tile));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (grid) {
      if (ny > 0.5) uv.setXY(i, fit(x, x0, x1), fit(z, z0, z1));
      else if (nx > 0.5) uv.setXY(i, fit(z, z0, z1), fit(y, y0, y1));
      else uv.setXY(i, fit(x, x0, x1), fit(y, y0, y1));
    }
    // box projection: pick the plane facing the normal
    else if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
    let k = jitter;
    if (ny < 0.5 && y - y0 < 0.01) k *= 0.7; // contact shadow at the base
    colors[i * 3] = col.r * k; colors[i * 3 + 1] = col.g * k; colors[i * 3 + 2] = col.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

// A model's triangle soup -> one textured mesh. Triangles are grouped into faces (same plane,
// touching), and each face gets whole tiles from edge to edge, so no tile is cut off at an edge.
// Walls get a soft darkening toward the floor (cheap contact shading).
function meshFromTris(map) {
  const t = map.mesh, n = t.length / 9;
  const pos = new Float32Array(t), uv = new Float32Array(n * 6), colors = new Float32Array(n * 9);
  const col = new THREE.Color(map.palette.wall || '#aeb1c4');
  const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const normals = [], planes = [];
  for (let f = 0; f < n; f++) {
    const a = P(f * 3), b = P(f * 3 + 1), c = P(f * 3 + 2);
    const nr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    normals.push(nr);
    planes.push(`${nr.x.toFixed(2)},${nr.y.toFixed(2)},${nr.z.toFixed(2)},${nr.dot(a).toFixed(2)}`);
  }
  // union triangles on the same plane that share a vertex
  const parent = [...Array(n).keys()];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const seen = new Map();
  for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) {
    const v = (f * 3 + k) * 3, key = `${planes[f]}|${pos[v].toFixed(3)},${pos[v + 1].toFixed(3)},${pos[v + 2].toFixed(3)}`;
    if (seen.has(key)) parent[find(f)] = find(seen.get(key)); else seen.set(key, f);
  }
  const faces = new Map();
  for (let f = 0; f < n; f++) { const r = find(f); (faces.get(r) || faces.set(r, []).get(r)).push(f); }
  const up = new THREE.Vector3(0, 1, 0);
  for (const tris of faces.values()) {
    const nr = normals[tris[0]];
    // in-plane axes: u horizontal, v "up the face" (floors and ceilings use world x / z)
    let tu, tv;
    if (Math.abs(nr.y) > 0.9) { tu = new THREE.Vector3(1, 0, 0); tv = new THREE.Vector3(0, 0, 1); }
    else { tu = new THREE.Vector3(nr.z, 0, -nr.x).normalize(); tv = up.clone().addScaledVector(nr, -nr.y).normalize(); }
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const f of tris) for (let k = 0; k < 3; k++) { const p = P(f * 3 + k), u = p.dot(tu), v = p.dot(tv); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const gt = map.gridTile || GRID_TILE; // a map can set its own tile unit (the Arena: long side = 26 tiles)
    const nu = Math.max(1, Math.round((u1 - u0) / gt)), nv = Math.max(1, Math.round((v1 - v0) / gt));
    const wall = Math.abs(nr.y) < 0.5;
    for (const f of tris) for (let k = 0; k < 3; k++) {
      const i = f * 3 + k, p = P(i);
      uv[i * 2] = ((p.dot(tu) - u0) / Math.max(1e-6, u1 - u0)) * nu;
      uv[i * 2 + 1] = ((p.dot(tv) - v0) / Math.max(1e-6, v1 - v0)) * nv;
      const kd = wall ? 0.8 + 0.2 * Math.min(1, p.y / 2.5) : 0.92; // floors a touch darker: they face the sun
      colors.set([col.r * kd, col.g * kd, col.b * kd], i * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const fk = map.surfaces && map.surfaces.floor, wk = (map.surfaces && map.surfaces.wall) || 'grid';
  if (!fk) { const mesh = new THREE.Mesh(g, surfaceMaterial(wk)); mesh.castShadow = mesh.receiveShadow = true; return mesh; }
  // upward faces (floors, ledge tops) get the floor kind and colour, the rest the wall kind
  const [top, side] = splitTop(g), grp = new THREE.Group();
  if (top && map.palette.ground) { const c = new THREE.Color(map.palette.ground), wc = new THREE.Color(map.palette.wall || '#aeb1c4'), a = top.attributes.color.array; for (let i = 0; i < a.length; i += 3) { const k = a[i] / Math.max(1e-6, wc.r); a[i] = c.r * k; a[i + 1] = c.g * k; a[i + 2] = c.b * k; } }
  for (const [geo, kind] of [[top, fk], [side, wk]]) if (geo) { const m = new THREE.Mesh(geo, surfaceMaterial(kind)); m.castShadow = m.receiveShadow = true; m.userData.surface = kind; grp.add(m); }
  return grp;
}

// ---------- shapes: { g: 'cyl' | 'cone' | 'ball', p: [x, y, z] (base centre; ball = centre), r, h, sides, rot: [x, y, z],
// scale: [x, y, z], color (hex or palette key), gloss, glow, solid }. Solid shapes collide as an upright box inside
// the outline (so you can stand on pillars). Everything is merged into a few meshes.
function buildShapes(map, world) {
  const groups = { matte: [], gloss: [], glow: [] }, col = new THREE.Color(), e = new THREE.Euler(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  for (const s of map.shapes) {
    const sides = s.sides || (s.g === 'ball' ? 0 : 10);
    let g = s.g === 'ball' ? new THREE.IcosahedronGeometry(s.r, s.detail ?? 1)
      : new THREE.CylinderGeometry(s.g === 'cone' ? 0.001 : (s.rt ?? s.r), s.r, s.h, sides);
    if (s.g !== 'ball') g.translate(0, s.h / 2, 0);
    g = g.toNonIndexed();
    e.set(...(s.rot || [0, 0, 0])); q.setFromEuler(e);
    m.compose(new THREE.Vector3(...s.p), q, new THREE.Vector3(...(s.scale || [1, 1, 1])));
    g.applyMatrix4(m);
    col.set(map.palette[s.color] || s.color || '#888888');
    const pos = g.attributes.position, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.92 + (Math.abs(Math.sin(i * 7.31 + s.p[0])) * 0.08) * (s.g === 'ball' ? 1.6 : 1);
      colors[i * 3] = col.r * k; colors[i * 3 + 1] = col.g * k; colors[i * 3 + 2] = col.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    groups[s.glow ? 'glow' : s.gloss ? 'gloss' : 'matte'].push(g);
    if (s.solid) { const a = s.r * (sides === 6 ? 0.866 : 0.74); /* hexes: flat-to-flat, so neighbours on a hex grid touch */ world.add([s.p[0] - a, s.p[1], s.p[2] - a], [s.p[0] + a, s.p[1] + s.h, s.p[2] + a]); }
  }
  const out = [];
  for (const k in groups) {
    if (!groups[k].length) continue;
    const mat = k === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k === 'gloss' ? 0.32 : 0.8, flatShading: true }), { macro: 0.1 });
    const mesh = new THREE.Mesh(mergeGeometries(groups[k]), mat);
    mesh.castShadow = k !== 'glow'; mesh.receiveShadow = k !== 'glow';
    out.push(mesh);
  }
  return out;
}

function buildDetails(map) {
  const byKind = {}, col = new THREE.Color();
  for (const { g, kind, color } of map.details) {
    const pos = g.attributes.position, nor = g.attributes.normal;
    const uv = new Float32Array(pos.count * 2), colors = new Float32Array(pos.count * 3);
    col.set(map.palette[color] || color || '#888888');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
      // box projection in world space, like the blocks (so a brace's grain runs along it)
      if (ny >= nx && ny >= nz) { uv[i * 2] = x / 2; uv[i * 2 + 1] = z / 2; } else if (nx >= nz) { uv[i * 2] = z / 2; uv[i * 2 + 1] = y / 2; } else { uv[i * 2] = x / 2; uv[i * 2 + 1] = y / 2; }
      const k = 0.95 + Math.abs(Math.sin(x * 3.1 + z * 1.7)) * 0.08;
      colors[i * 3] = col.r * k; colors[i * 3 + 1] = col.g * k; colors[i * 3 + 2] = col.b * k;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', pos); out.setAttribute('normal', nor);
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (byKind[kind] || (byKind[kind] = [])).push(out);
  }
  const out = [];
  for (const kind in byKind) {
    const mat = surfaceMaterial(kind);
    for (const geo of mergeCells(byKind[kind])) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = kind !== 'glow'; mesh.receiveShadow = kind !== 'glow'; mesh.userData.surface = kind;
      out.push(mesh);
    }
  }
  return out;
}

// water: a glossy tinted sheet (lava is its own live shader, see lava.js)
function liquidMaterial(L) {
  const map = canvasTex(256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.globalAlpha = 0.35;
    for (let i = 0; i < 60; i++) { const x = Math.random() * s, y = Math.random() * s; g.fillStyle = 'rgba(200,235,255,.6)'; g.fillRect(x, y, 8 + Math.random() * 30, 2); }
  });
  map.repeat.set((L.size || 600) / 10, (L.size || 600) / 10);
  return new THREE.MeshStandardMaterial({ map, color: new THREE.Color(L.color || '#2f9fd8'), roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.92 });
}

// cartoon kinds are named 'toon:<kind>' (see toon.js)
const toonOf = (surf) => (surf && surf.startsWith('toon:') ? TOON[surf.slice(5)] : null);
// split a box into its upward faces and the rest (two non-indexed geometries; null when empty)
function splitTop(g) {
  const ng = g.index ? g.toNonIndexed() : g, nor = ng.attributes.normal, n = nor.count / 3, keep = [[], []];
  for (let t = 0; t < n; t++) keep[nor.getY(t * 3) > 0.5 ? 0 : 1].push(t);
  return keep.map((tris) => {
    if (!tris.length) return null;
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const a = ng.attributes[name], k = a.itemSize, arr = new Float32Array(tris.length * 3 * k);
      tris.forEach((t, j) => arr.set(a.array.subarray(t * 3 * k, (t + 1) * 3 * k), j * 3 * k));
      out.setAttribute(name, new THREE.BufferAttribute(arr, k));
    }
    return out;
  });
}

// A texture image from public/textures/<name>.png. It's brightened so its flat background reads near white: the
// block's palette colour tints it (a mid-grey picture would otherwise darken every colour by half).
function imageTexture(name, raw = false) { // raw: a full-colour picture used as is (ext .jpg), not brightened for tinting
  if (raw) { // (straight from the image: nothing is uploaded until it has loaded, so the GPU texture is made at full size)
    const img = new Image(), t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    img.onload = () => { t.needsUpdate = true; };
    img.src = `${import.meta.env.BASE_URL}textures/${name}.jpg`;
    return t;
  }
  const c = document.createElement('canvas'); c.width = c.height = 1; c.getContext('2d').fillStyle = '#fff'; c.getContext('2d').fillRect(0, 0, 1, 1); // white until the picture loads
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data, hist = new Uint32Array(256);
    for (let i = 0; i < a.length; i += 4) hist[(a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) | 0]++;
    let n = 0, median = 128; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= a.length / 8) { median = v; break; } }
    const k = 232 / Math.max(1, median);
    for (let i = 0; i < a.length; i += 4) for (let ch = 0; ch < 3; ch++) a[i + ch] = Math.min(255, a[i + ch] * k);
    g.putImageData(d, 0, 0); t.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}textures/${name}.png`;
  return t;
}

// ---------- procedural textures (generated once, cached)
const GROUND_KINDS = ['grass', 'carpet', 'plain', 'asphalt', 'sand'];
// 'grid': clean video-game tiles (light lavender-grey, thin seams, a small + at every corner)
const GRID_TILE = 0.75; // metres per tile (rounded per face so every face holds whole tiles)
const CACHE = {};
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function noise(g, s, n, a, light = false) { for (let i = 0; i < n; i++) { const v = light ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; const r = Math.random() * 2.5 + 0.5; g.fillRect(Math.random() * s, Math.random() * s, r, r); } }
function stains(g, s, n) { for (let i = 0; i < n; i++) { const x = Math.random() * s, y = Math.random() * s, r = 20 + Math.random() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${0.04 + Math.random() * 0.06})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }

// soft things let light through: snow glows blue in its shadows, leaves and lawns glow green against the sun
const SSS = { grass: { color: '#7fae3a', wrap: 0.35, through: 0.5 }, 'toon:grass': { color: '#7fae3a', wrap: 0.35, through: 0.5 }, 'toon:hedge': { color: '#86b83c', wrap: 0.4, through: 0.8 }, soft: { color: '#ffb0a0', wrap: 0.4, through: 0.6 } };
export const SNOW_SSS = { color: '#9cc4ff', wrap: 0.5, through: 0.35 };
// moving: parts that travel (parkour platforms) skip the world-space noise, or it would swim across them
export function surfaceMaterial(kind, { moving = false, sss = SSS[kind] } = {}) {
  const m = baseMaterial(kind).clone();
  return m.isMeshStandardMaterial ? enhance(m, { macro: moving ? 0 : 0.07, sss }) : m;
}
function baseMaterial(kind) {
  if (CACHE[kind]) return CACHE[kind];
  let map, bump = null, rough = 0.85, metal = 0;
  const toon = toonOf(kind);
  if (toon) {
    rough = toon.rough;
    map = canvasTex(512, (g, s) => toon.draw(g, s));
  } else if (kind === 'grid' || kind === 'gridfloor' || kind === 'gridwall') {
    rough = 0.85;
    // neutral tile: the palette colour tints it. Seams ~86% and the + marks ~74% of the tile brightness,
    // like the reference sheet. Corners carry a quarter of a + each, so whole tiles meet in a full +.
    map = canvasTex(256, (g, s) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(60,62,90,.04)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);                      // faint panel shading
      g.fillStyle = '#dcdce2';                                         // seams (2 px each side -> 4 px when tiled)
      g.fillRect(0, 0, s, 2); g.fillRect(0, s - 2, s, 2); g.fillRect(0, 0, 2, s); g.fillRect(s - 2, 0, 2, s);
      g.fillStyle = '#bcbdc8';                                         // chunky + at every corner
      const arm = 30, th = 8;
      for (const [cx, cy] of [[0, 0], [s, 0], [0, s], [s, s]]) { g.fillRect(cx - arm, cy - th, arm * 2, th * 2); g.fillRect(cx - th, cy - arm, th * 2, arm * 2); }
    });
  } else if (kind === 'concrete' || kind === 'floor') {
    map = canvasTex(256, (g, s) => {
      g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s);
      stains(g, s, 3); noise(g, s, 4000, 0.08); noise(g, s, 1500, 0.08, true); // (big blotches come from the world noise, which never repeats)
      if (kind === 'floor') { g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); }
      else { g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 4; i++) g.fillRect(Math.random() * s, 0, 1, s); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, s - 3, s, 3); }
    });
  } else if (kind === 'container') {
    rough = 0.6; metal = 0.45;
    map = canvasTex(256, (g, s) => {
      g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, s, s);
      // corrugation: vertical ribs
      for (let x = 0; x < s; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(255,255,255,.18)'); g.fillStyle = gr; g.fillRect(x, 0, 16, s); }
      stains(g, s, 8); noise(g, s, 2500, 0.08);
      g.fillStyle = 'rgba(120,60,20,.12)'; for (let i = 0; i < 30; i++) g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 8 + Math.random() * 30); // rust streaks
    });
  } else if (kind === 'wood') {
    rough = 0.75;
    map = canvasTex(256, (g, s) => {
      g.fillStyle = '#d6c4a4'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.06})`; g.fillRect(0, y, s, 32); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, s, 2); }
      for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(80,50,20,${Math.random() * 0.12})`; g.beginPath(); const y = Math.random() * s; g.moveTo(0, y); g.bezierCurveTo(s / 3, y + Math.random() * 6 - 3, (2 * s) / 3, y + Math.random() * 6 - 3, s, y); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, 4, s); g.fillRect(s - 4, 0, 4, s); // frame edges
    });
  } else if (kind.startsWith('pic:')) { // a full-colour picture from public/textures/<name>.jpg (give the block a white palette colour)
    rough = 0.25;
    map = imageTexture(kind.slice(4), true);
  } else if (kind.startsWith('img:')) { // a picture from public/textures (map.texTile = metres per repeat)
    rough = 0.6;
    map = imageTexture(kind.slice(4));
    bump = map; // the same picture as relief, so the studs still show on dark parts (colour alone only darkens them)
  } else if (kind === 'soft') { // inflatable vinyl: plain and shiny
    rough = 0.3;
    map = canvasTex(64, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); });
  } else if (kind === 'beam') { // see-through light (teleporter beams): no shadows, no depth write
    CACHE[kind] = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false });
    return CACHE[kind];
  } else if (kind === 'glow') {
    CACHE[kind] = new THREE.MeshBasicMaterial({ vertexColors: true });
    return CACHE[kind];
  } else if (kind === 'plain' || kind === 'ceiling') {
    rough = 0.9;
    map = canvasTex(128, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 500, 0.04); });
  } else if (kind === 'grass') {
    rough = 0.95;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 6000, 0.1); noise(g, s, 2500, 0.12, true); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,40,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * s, Math.random() * s, 1, 3 + Math.random() * 4); } });
  } else if (kind === 'sand') {
    rough = 0.95;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 7000, 0.12); noise(g, s, 3000, 0.1, true); });
  } else if (kind === 'asphalt') {
    rough = 0.9;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#d4d4d4'; g.fillRect(0, 0, s, s); noise(g, s, 9000, 0.14); noise(g, s, 3000, 0.08, true); stains(g, s, 8); });
  } else if (kind === 'carpet') {
    rough = 1;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 12000, 0.1); stains(g, s, 14); });
  } else if (kind === 'wallpaper') { // faded vertical stripes
    rough = 0.9;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 32) { g.fillStyle = 'rgba(90,70,0,.10)'; g.fillRect(x, 0, 12, s); g.fillStyle = 'rgba(90,70,0,.05)'; g.fillRect(x + 18, 0, 3, s); } stains(g, s, 10); noise(g, s, 2000, 0.05); });
  } else if (kind === 'stone') { // dark basalt with faint facets
    rough = 0.7;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.beginPath(); g.moveTo(Math.random() * s, Math.random() * s); for (let k = 0; k < 4; k++) g.lineTo(Math.random() * s, Math.random() * s); g.fill(); } noise(g, s, 3000, 0.1); });
  } else if (kind === 'sandstone') { // layered rock: wavy strata bands, pits and a few cracks (tiles every 4 m)
    rough = 0.92;
    map = canvasTex(512, (g, s) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s;) { const h = 10 + Math.random() * 34, v = Math.random();
        g.fillStyle = v < 0.5 ? `rgba(120,80,40,${0.04 + v * 0.12})` : `rgba(255,240,220,${(v - 0.5) * 0.3})`;
        g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= s; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + y) * 3); for (let x = s; x >= 0; x -= 32) g.lineTo(x, y + h + Math.sin(x * 0.02 + y + 1) * 3); g.fill();
        g.fillStyle = 'rgba(60,35,15,0.10)'; g.fillRect(0, y + h - 1.5, s, 1.5); y += h; }
      for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(50,30,15,${0.12 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random(); g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 30; g.lineTo(x, y); } g.stroke(); }
      noise(g, s, 7000, 0.1); noise(g, s, 2500, 0.08, true); stains(g, s, 10);
    });
  } else if (kind === 'brick') {
    rough = 0.9;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, s, s); for (let y = 0, r = 0; y < s; y += 32, r++) for (let x = (r % 2) * -32; x < s; x += 64) { g.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.2})`; g.fillRect(x + 3, y + 3, 58, 26); } noise(g, s, 2000, 0.08); });
  } else { // steel
    rough = 0.45; metal = 0.8;
    map = canvasTex(256, (g, s) => { g.fillStyle = '#c4c6ca'; g.fillRect(0, 0, s, s); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(0, Math.random() * s, s, 1); } noise(g, s, 1500, 0.07); stains(g, s, 6); });
  }
  // relief, roughness and occlusion maps are worked out from the picture just drawn (pictures from files keep their own bump)
  const look = !bump && !kind.startsWith('pic:') && kind !== 'soft' && reliefOf(kind), d = look ? detailMaps(map.image, look, kind.length + kind.charCodeAt(kind.length - 1)) : null;
  if (look && look.rough) rough = look.rough;
  CACHE[kind] = new THREE.MeshStandardMaterial({ map, vertexColors: kind !== 'floor' && kind !== 'gridfloor', roughness: rough, metalness: metal, ...(bump ? { bumpMap: bump, bumpScale: 2 } : {}),
    ...(d ? { normalMap: d.normalMap, aoMap: d.orm, roughnessMap: d.orm, metalnessMap: metal ? d.orm : null } : {}) });
  return CACHE[kind];
}
