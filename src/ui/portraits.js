import * as THREE from 'three';
import { buildSoldier, setSoldierLook } from '../game/soldier.js';

// Round headshots for the top bar: each player's own avatar (outfit, hat, colour) rendered head-and-shoulders,
// face-on, once per look in a small offscreen renderer and cached as a data URL.
const S = 160;
const cache = {};
let renderer = null, scene = null, cam = null;

function setup() {
  renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(-1.2, 1.6, -2.5); scene.add(key);
  cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
}

// look: { teamColor, outfit, hat, color }
export function portrait(look) {
  const key = [look.outfit, look.teamColor, look.hat || 'none', look.color ?? ''].join('|');
  if (cache[key] !== undefined) return cache[key];
  try {
    if (!renderer) setup();
    const s = buildSoldier(look.teamColor, look.outfit);
    setSoldierLook(s, { color: look.color ?? look.teamColor, hat: look.hat });
    scene.add(s.group); s.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(s.head), c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).y;
    // the face looks down -z: put the camera in front of it, a touch above, framing head and the top of the shoulders
    const target = new THREE.Vector3(c.x, c.y - h * 0.08, c.z);
    const dist = (h * 0.78) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.position.set(target.x - dist * 0.12, target.y + dist * 0.06, target.z - dist); cam.lookAt(target);
    renderer.render(scene, cam);
    cache[key] = renderer.domElement.toDataURL('image/png');
    scene.remove(s.group);
    s.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  } catch (e) { cache[key] = null; }
  return cache[key];
}
