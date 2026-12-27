import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glassMaterial } from '../fx/glass.js';
import { addDetail } from '../fx/detail.js';

// Detailed weapon models built in Blender (tools/blender/guns.py) and exported as GLB to
// public/models/<id>.glb. They're optional: until a model has loaded (or if it's missing), the
// game uses the procedural box model from models.js.
// Node names the game reads: mag / pump / bolt / spin / string (animated parts), muzzle and
// left_hand (anchor markers). Material names map to cosmetic roles so wraps still apply.
export const MODEL_IDS = ['striker', 'triburst', 'wasp', 'breacher', 'twinfang', 'longshot', 'quill', 'buzzsaw', 'glasscannon',
  'sidekick', 'judge', 'hornet', 'signal', 'rpg', 'xenogun',
  'knife', 'butterfly', 'karambit', 'rapier', 'bat', 'shard', 'katana', 'doubleedge', 'scythe', 'hammer', 'axe', 'permafrost', 'gunblade', 'gunblade_blade',
  'energy', 'trowel', 'medkit', 'warhorn', 'flash', 'frag', 'molotov',
  'sk_butterfly', 'sk_talon', 'sk_gilded', 'sk_skeleton', 'sk_machete', 'sk_peppermint', 'sk_prism',
  'sc_sakura', 'sc_glorious', 'sc_cryo', 'sc_crystal', 'sc_batwing', 'sc_bugnet', 'sc_anchor', 'sc_gothic', 'sc_palm', 'sc_keythe',
  'kt_cutlass', 'kt_linked', 'kt_pixel', 'kt_swordfish', 'kt_keytana', 'kt_saber', 'kt_riptide', 'kt_crystalk', 'kt_stellar', 'kt_arch',
  'ax_balloon', 'ax_cerulean', 'ax_glorious', 'ax_keyttle', 'ax_mimic', 'ax_nordic', 'ax_street', 'ax_tiki',
  'xg_mintman', 'xg_solar', 'xg_gothic', 'xg_repulsar', 'xg_rosy', 'xg_glorious', 'xg_twilight']; // knife skins (sk_<id>), scythe skins (sc_<id>) and katana skins (kt_<id>) with a made model (the skin's model id in skins.js)
const cache = {};
// red-dot optics: clear, faintly blue glass you look straight through, and an unlit red dot on it
const SIGHT_GLASS = new THREE.MeshBasicMaterial({ name: 'M_SightGlass', color: 0xa8dcff, transparent: true, opacity: 0.16, depthWrite: false });
const SIGHT_DOT = new THREE.MeshBasicMaterial({ name: 'M_Dot', color: 0xff2424 });
export const ROLE_BY_MATERIAL = { M_Body: 'body', M_Furniture: 'wrap', M_Accent: 'accent', M_Blade: 'steel' };

export function preloadModels(onEach) {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL + 'models/';
  return Promise.all(MODEL_IDS.map((id) => {
    const src = (window.__BDN_MODELS && window.__BDN_MODELS[id]) || base + id + '.glb';
    return loader.loadAsync(src).then((g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        unpack(o.geometry);
        o.castShadow = true; o.receiveShadow = true;
        if (o.material && o.material.name === 'M_GlassWeapon') { o.material = glassMaterial(); o.castShadow = false; o.renderOrder = 2; }
        else if (o.material && o.material.name === 'M_SightGlass') { o.material = SIGHT_GLASS; o.castShadow = false; o.renderOrder = 2; }
        else if (o.material && o.material.name === 'M_Dot') { o.material = SIGHT_DOT; o.castShadow = false; o.renderOrder = 3; }
        else if (o.material && o.material.name.startsWith('M_Glow')) markGlow(o.material);
        else addDetail(o.material);
      });
      cache[id] = mergeStatic(g.scene);
      onEach && onEach(id);
    }).catch((e) => console.warn('model', id, e.message));
  }));
}

// The files store normals and UVs in fewer bytes (tools/shrink_glb.py); turn them back into floats so everything
// downstream (merging, wraps, finishers) sees ordinary geometry.
function unpack(g) {
  for (const name of ['normal', 'uv', 'uv1']) {
    const a = g.attributes[name];
    if (!a || a.array instanceof Float32Array) continue;
    const f = new Float32Array(a.count * a.itemSize), get = [a.getX, a.getY, a.getZ, a.getW]; // (these undo the integer storage)
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = get[j].call(a, i);
    g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
  }
}

export const hasModel = (id) => !!cache[id];

// Glowing parts: any material named M_Glow (or M_Glow_<anything>) gives off its emission colour, pulses gently and
// gets real glow from fx/glow.js while it's in your hand. If the model forgot an emission colour, its own colour is used.
const GLOW_MATS = new Set();
function markGlow(m) {
  if (!m.emissive) return;
  if (m.emissive.getHex() === 0) m.emissive.copy(m.color || new THREE.Color(1, 1, 1));
  // brightness is set here, not by the model: too bright and the part washes out to white on screen, too dim and it
  // doesn't pass the glow cut-off. Its brightest channel ends up at 1.0-1.4 whatever emission strength was exported.
  const peak = Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity;
  if (peak > 0) m.emissiveIntensity *= Math.min(Math.max(peak, 1.0), 1.4) / peak;
  m.userData.glow = true; m.userData.glowBase = m.emissiveIntensity; m.toneMapped = true;
  GLOW_MATS.add(m);
}
export function tickGlow(t) {
  const k = 0.84 + 0.16 * Math.sin(t * 2.4);
  for (const m of GLOW_MATS) m.emissiveIntensity = m.userData.glowBase * k;
}

// A fresh copy of the model plus its anchors, or null if it isn't loaded.
export function cloneModel(id) {
  const src = cache[id];
  if (!src) return null;
  const g = src.clone(true);
  const find = (n) => g.getObjectByName(n) || null;
  const pos = (n) => { const o = find(n); if (!o) return null; o.updateWorldMatrix(true, false); const p = new THREE.Vector3(); o.getWorldPosition(p); return p; };
  g.updateMatrixWorld(true);
  return { group: g, mag: find('mag'), pump: find('pump'), bolt: find('bolt'), spin: find('spin'), string: find('string'), muzzle: pos('muzzle'), leftHand: pos('left_hand'), tip: pos('tip'), cyl: find('cyl'), ball: find('ball'), handleA: find('handle_a'), handleB: find('handle_b'), leftGun: find('left_gun') };
}

// Draw-call diet: every mesh that isn't part of an animated group is merged with the others that
// share its material (a 45-part rifle becomes ~8 meshes; shadows halve too). Animated groups
// (mag, pump, bolt, spin, string, cylinder, ball, butterfly handles) are merged inside themselves.
const ANIMATED = new Set(['mag', 'pump', 'bolt', 'spin', 'string', 'cyl', 'ball', 'handle_a', 'handle_b', 'left_gun']);
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const containers = [root];
  root.traverse((o) => { if (ANIMATED.has(o.name)) containers.push(o); });
  for (const c of containers) {
    const inv = new THREE.Matrix4().copy(c.matrixWorld).invert();
    const byMat = new Map();
    c.traverse((o) => {
      if (!o.isMesh) return;
      // belongs to this container only if no animated group sits between them
      let p = o.parent; while (p && p !== c && !ANIMATED.has(p.name)) p = p.parent;
      if (p !== c) return;
      const k = o.material; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(o);
    });
    for (const [mat, list] of byMat) {
      if (list.length < 2 || mat.map) continue; // textured parts keep their own UVs
      // vertex colours survive the merge when every part has them; otherwise the material stops reading them (a missing
      // colour attribute reads as black, which turned shared gold and brass parts black)
      const keepCol = !!mat.vertexColors && list.every((o) => o.geometry.attributes.color && o.geometry.attributes.color.itemSize === list[0].geometry.attributes.color.itemSize);
      if (mat.vertexColors && !keepCol) { mat.vertexColors = false; mat.needsUpdate = true; }
      const geos = list.map((o) => {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && !(keepCol && n === 'color')) g.deleteAttribute(n);
        if (keepCol && !(g.attributes.color.array instanceof Float32Array)) { // one array type for the merge
          const c = g.attributes.color, f = new Float32Array(c.count * c.itemSize);
          const get = [c.getX, c.getY, c.getZ, c.getW]; // (these undo the normalised integer storage)
          for (let i = 0; i < c.count; i++) for (let j = 0; j < c.itemSize; j++) f[i * c.itemSize + j] = get[j].call(c, i);
          g.setAttribute('color', new THREE.BufferAttribute(f, c.itemSize));
        }
        return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      });
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      const m = new THREE.Mesh(merged, mat); m.castShadow = list[0].castShadow; m.receiveShadow = true; m.renderOrder = list[0].renderOrder;
      for (const o of list) o.parent.remove(o);
      c.add(m);
    }
  }
  return root;
}
