import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildGun } from '../weapons/models.js';
import { WEAPONS } from '../weapons/defs.js';
import { tickCosmetics } from '../progression/cosmetics.js';
import { wrapMaterialFor, prepareWrapped } from '../progression/wraps.js';

// Locker cards for wraps and knife skins (a skin card shows the knife itself, turning). Every card shows a curled sheet wearing the wrap (rendered live, so it animates exactly
// the way it does on the gun).
// Hover a card and that square becomes a 3D preview: a weapon spins one full turn wearing it, then
// the next weapon swaps in (rifle, revolver, shotgun, SMG, blades...) to show the variety. Unhover
// and the card goes back to the image. One shared offscreen renderer; only the hovered card renders 3D.
const SHOW = ['striker', 'judge', 'breacher', 'wasp', 'katana', 'longshot', 'scythe', 'hornet', 'knife'];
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
    this.scene.environmentIntensity = 0.65; // (as in the game, so wraps look the same here as in your hands)
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 1.5); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc8ff, 1.4); rim.position.set(-2, 1, -2); this.scene.add(rim);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    this.cards = []; this.hover = null; this.on = false; this.cache = new Map();
  }

  // a sheet of material curling back at the top, like a swatch held up to the light
  sheet(id) {
    const k = 'sheet|' + id;
    let m = this.cache.get(k);
    if (!m) {
      const geo = new THREE.PlaneGeometry(0.62, 0.62, 40, 40), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), u = Math.max(0, (y + 0.31) / 0.62); p.setZ(i, -Math.pow(u, 2.2) * 0.28 + Math.sin(x * 4.0) * 0.015); p.setY(i, y - Math.pow(u, 3) * 0.06); }
      geo.computeVertexNormals();
      const mat = wrapMaterialFor(id) || new THREE.MeshStandardMaterial({ color: 0x3b4049, metalness: 0.75, roughness: 0.38 });
      const mesh = new THREE.Mesh(geo, mat); mesh.userData.hex = 0;
      const holder = new THREE.Group(); holder.add(mesh); holder.rotation.set(-0.55, 0.28, 0.06); holder.visible = false; this.scene.add(holder);
      if (mat.userData.wrap && mat.userData.wrap.proc) prepareWrapped(holder, [mesh], true); // (the sheet's own border is its edge)
      m = { holder }; this.cache.set(k, m);
    }
    return m;
  }

  // cards: [{ canvas, kind: 'wrap', key }]
  set(cards) {
    this.cards = cards.map((c) => ({ ...c, ctx: c.canvas.getContext('2d') }));
    for (const c of this.cards) {
      const el = c.canvas.closest('.wcard') || c.canvas;
      el.onmouseenter = () => { this.hover = c; c.t0 = performance.now() / 1000; };
      el.onmouseleave = () => { if (this.hover === c) this.hover = null; };
    }
  }

  model(wid, cos) {
    const k = wid + '|' + (cos.wrap || '') + '|' + JSON.stringify(cos.skins || {});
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
        if (c.kind === 'skin') { // skin cards: the weapon wearing it, always turning (faster while hovered)
          const wid = c.weapon || 'knife', m = this.model(wid, { skins: { [wid]: c.key } });
          m.holder.visible = true;
          const sp = c === this.hover ? 1.6 : 0.5;
          m.holder.rotation.set(0.15, t * sp + 0.9, 0);
          const half = m.r * 0.78;
          Object.assign(this.cam, { left: -half, right: half, top: half, bottom: -half });
          this.cam.position.set(0, 0, 5); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
          this.r.setClearColor(0x0d0f14, 1); this.r.clear(); this.r.render(this.scene, this.cam);
          c.ctx.drawImage(this.r.domElement, 0, 0, w, w);
          m.holder.visible = false; continue;
        }
        if (c !== this.hover) { // the swatch sheet
          const sm = this.sheet(c.key); sm.holder.visible = true;
          Object.assign(this.cam, { left: -0.36, right: 0.36, top: 0.36, bottom: -0.36 });
          this.cam.position.set(0, 0, 5); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
          this.r.setClearColor(0x0d0f14, 1); this.r.clear(); this.r.render(this.scene, this.cam);
          c.ctx.drawImage(this.r.domElement, 0, 0, w, w);
          sm.holder.visible = false; continue;
        }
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
