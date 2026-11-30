import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildGun } from '../weapons/models.js';
import { WEAPONS } from '../weapons/defs.js';
import { tickCosmetics } from '../progression/cosmetics.js';
import { drawSwatch } from '../progression/wraps.js';

// Locker cards for wraps. Every card shows a flat, animated 1:1 image of the cosmetic.
// Hover a card and that square becomes a 3D preview: a weapon spins one full turn wearing it, then
// the next weapon swaps in (rifle, revolver, shotgun, SMG, blades...) to show the variety. Unhover
// and the card goes back to the image. One shared offscreen renderer; only the hovered card renders 3D.
const SHOW = ['striker', 'judge', 'breacher', 'wasp', 'katana', 'longshot', 'scythe', 'hornet', 'karambit'];
const TURN = 2.4; // seconds per weapon (one full 360 degree spin)
const SIZE = 256;

export class HoverPreview {
  constructor() {
    this.r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.r.setPixelRatio(1); this.r.setSize(SIZE, SIZE, false);
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.15;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 1.5); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc8ff, 1.4); rim.position.set(-2, 1, -2); this.scene.add(rim);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    this.cards = []; this.hover = null; this.on = false; this.cache = new Map();
  }

  // cards: [{ canvas, kind: 'wrap', key, swatch: (ctx, t, size) => void }]
  set(cards) {
    this.cards = cards.map((c) => ({ ...c, ctx: c.canvas.getContext('2d') }));
    for (const c of this.cards) {
      const el = c.canvas.closest('.wcard') || c.canvas;
      el.onmouseenter = () => { this.hover = c; c.t0 = performance.now() / 1000; };
      el.onmouseleave = () => { if (this.hover === c) this.hover = null; };
    }
  }

  model(wid, cos) {
    const k = wid + '|' + (cos.wrap || '') ;
    let m = this.cache.get(k);
    if (!m) {
      const gun = buildGun(WEAPONS[wid], cos);
      const pivot = new THREE.Group(); pivot.add(gun.group);
      if (gun.melee) gun.group.rotation.set(-0.85, 0, 0);
      const c = new THREE.Box3().setFromObject(pivot).getCenter(new THREE.Vector3()); gun.group.position.sub(c);
      const holder = new THREE.Group(); holder.add(pivot); holder.visible = false; this.scene.add(holder);
      m = { holder, r: new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere()).radius };
      this.cache.set(k, m);
    }
    return m;
  }

  start() {
    if (this.on) return; this.on = true;
    const loop = () => {
      if (!this.on) return;
      requestAnimationFrame(loop);
      const t = performance.now() / 1000;
      tickCosmetics(t);
      for (const c of this.cards) {
        if (!c.canvas.isConnected) continue;
        const w = c.canvas.width;
        if (c !== this.hover) { c.swatch(c.ctx, t, w); continue; }
        const el = t - c.t0, idx = Math.floor(el / TURN) % SHOW.length, ph = (el % TURN) / TURN;
        const m = this.model(SHOW[idx], { wrap: c.key });
        m.holder.visible = true;
        m.holder.rotation.set(0.18, ph * Math.PI * 2 + 0.6, 0);
        const half = m.r * 0.66;
        Object.assign(this.cam, { left: -half, right: half, top: half, bottom: -half });
        this.cam.position.set(0, 0, 5); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
        this.r.setClearColor(0x0d0f14, 1); this.r.clear(); this.r.render(this.scene, this.cam);
        c.ctx.drawImage(this.r.domElement, 0, 0, w, w);
        m.holder.visible = false;
      }
    };
    loop();
  }
  stop() { this.on = false; this.hover = null; }
}
