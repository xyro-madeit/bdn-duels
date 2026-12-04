import * as THREE from 'three';
import { buildGun } from '../weapons/models.js';

// Killfeed weapon icons: a flat white side-on silhouette of each weapon's own model (muzzle / blade tip to the
// right), rendered once on first use in a small offscreen renderer and cached as a data URL.
const W = 224, H = 84;
const cache = {};
let renderer = null, scene = null, cam = null;
const white = new THREE.MeshBasicMaterial({ color: 0xffffff });

function setup() {
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2); renderer.setSize(W, H, false); renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  cam.position.set(10, 0, 0); cam.lookAt(0, 0, 0); // looking at the right side: -z (forward) reads to the right
}

export function killIcon(def) {
  if (!def) return null;
  const key = def.model || def.id;
  if (cache[key] !== undefined) return cache[key];
  try {
    if (!renderer) setup();
    const out = buildGun(def);
    const g = out.group;
    if (out.melee || def.kind === 'melee') g.rotation.x = -Math.PI / 2; // melee models stand blade-up (+y): lay them along -z
    g.traverse((o) => { if (o.isMesh) { o.material = white; o.visible = true; } });
    const holder = new THREE.Group(); holder.add(g); scene.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    holder.position.sub(c);
    const pad = 1.08, aspect = W / H, len = s.z * pad, ht = s.y * pad;
    const halfH = Math.max(ht, len / aspect) / 2;
    cam.left = -halfH * aspect; cam.right = halfH * aspect; cam.top = halfH; cam.bottom = -halfH; cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    cache[key] = renderer.domElement.toDataURL('image/png');
    scene.remove(holder);
  } catch (e) { cache[key] = null; }
  return cache[key];
}
