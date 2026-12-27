import * as THREE from 'three';
import './ui/ui.css';
import './ui/rivals.css';
import './ui/home.css';
import './ui/arcade.css';
import { renderHomeModes, renderHomeSelection } from './ui/home.js';
import { startLoop } from './core/loop.js';
import { Input, IDLE_CMD, BINDS, BIND_LABELS, setBind, resetBinds, keyName, PAD_BINDS, setPadBind, PADCFG, savePadCfg, PAD_NAMES } from './core/input.js';
import { PadNav } from './ui/padnav.js';
import { World, rayAABB } from './physics/world.js';
import { WeaponSystem, OPEN_LOCK } from './weapons/weapons.js';
import { DEFAULT_LOADOUT, WEAPONS, SLOTS, byslot } from './weapons/defs.js';
import { Projectiles } from './game/projectiles.js';
import { Viewmodel } from './fps/viewmodel.js';
import { Impacts } from './fx/impacts.js';
import { hitFlash, tickHitFx, applyHitShake, restoreHitShake, iceTint } from './fx/hitfx.js';
import { addChill, addFreeze, tickStatus, slowOf, isFrozen, iceLevel } from './game/status.js';
import { Bricks } from './game/bricks.js';
import { Dummy } from './game/targets.js';
import { Bot, NAMES as BOT_NAMES } from './bots/bot.js';
import { NavGraph } from './bots/nav.js';
import { Match, MODES, breakFor } from './modes/match.js';
import { icon } from './ui/icons.js';
import { Killcam } from './game/killcam.js';
import { buildSoldier, poseSoldier, setSoldierLook, setSoldierGun, soldierShot, TEAM_COLORS, nextBotOutfit } from './game/soldier.js';
import { initFinishers, updateFinishers, playFinisher, FINISHERS } from './fx/finishers.js';
import { Hud } from './ui/hud.js';
import { Chat } from './ui/chat.js';
import { portrait } from './ui/portraits.js';
import { sfx } from './audio/sfx.js';
import { Mover, MOVE } from './physics/move.js';
import { buildMap } from './world/build.js';
import { CRATE_YARD } from './world/maps/crateyard.js';
import { parkourLevel, parkourCustom, PARKOUR_COUNT, levelName, PK_KITS, PK_CHARGE } from './world/maps/parkour.js';
import { ParkourLive } from './world/parkourLive.js';
import { MAPS } from './world/maps/index.js';
import { LEDGE_LAB } from './world/maps/ledgelab.js';
import { FPSCamera } from './fps/camera.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { renderThumbs } from './ui/thumbs.js';
import { HoverPreview } from './ui/hoverpreview.js';
import { Turntable } from './ui/turntable.js';
import { LoadingScreen, PickScreen, MapVote, PartyVote } from './ui/flow.js';
import { sniperRules, SD_LOADOUT, SD_HP, SD_HITBOX_GROW, SD_VARIANTS, FLAG, SD_SHIELD } from './modes/sniper.js';
import { FlagSite, setXray, setOutline, setShieldFx, setMarkColor } from './modes/ctf.js';
import { finImg } from './ui/finIcons.js';
import { tickCosmetics } from './progression/cosmetics.js';
import { prepareGlass, releaseGlass } from './fx/glass.js';
import { preloadModels } from './weapons/glb.js';
import { renderGlow, GLOW } from './fx/glow.js';
import { buildGun } from './weapons/models.js';
import { Progress, XP_RULES, xpToNext, MAX_LEVEL, UNLOCKS, BONUS, BONUS2 } from './progression/xp.js';
import { WRAPS, COLORS, HATS, rewardInfo } from './progression/cosmetics.js';
import { SKINS, SKIN_WEAPON, skinOf, weaponName } from './progression/skins.js';
import { findMatch, newCode } from './net/lobby.js';
import { RemotePlayer, SNAP_HZ } from './net/remote.js';
import { music } from './audio/music.js';
import { dailyList, dailyBump } from './progression/daily.js';
import { buildTutorial, TUTORIAL_TIPS } from './world/tutorial.js';
import { ENEMY_COLORS, setEnemyColor } from './game/soldier.js';
import { Sky } from './world/sky.js';
import { lookFor } from './world/looks.js';
import { Post, LEVELS } from './fx/post.js';
import { softShadows } from './fx/surface.js';
import { Air } from './fx/particles.js';
import { backend, myId } from './net/net.js';
import { Party } from './net/party.js';

const $ = (id) => document.getElementById(id);

// ---------- renderer / scene
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// Adaptive resolution keeps the frame rate steady: start at up to 1.5x pixel density, drop a step
// whenever frames start missing the display refresh, and climb back only after a long stable stretch
// (never above a level that already dropped frames, so it can't oscillate).
const PR = { max: Math.min(devicePixelRatio, 1.5), min: 0.6, cur: Math.min(devicePixelRatio, 1.5), ceil: Math.min(devicePixelRatio, 1.5), slow: 0, n: 0, t: 0, stable: 0 };
renderer.setPixelRatio(PR.cur);
// Detect a browser frame cap: frames arrive every ~33 ms while the game itself needs only a few ms
// (Chrome Energy Saver / Safari Low Power Mode cap pages at 30 fps). Tell the player how to lift it.
const CAP = { n: 0, slowInt: 0, work: 0, t: 0, shown: false };
function capCheck(dt, workMs) {
  CAP.n++; CAP.t += dt; CAP.work += workMs; CAP.last = CAP.last === undefined ? workMs : CAP.last * 0.95 + workMs * 0.05; if (dt > 0.028 && dt < 0.04) CAP.slowInt++;
  if (CAP.t < 3) return;
  const capped = CAP.slowInt / CAP.n > 0.8 && CAP.work / CAP.n < 12;
  if (capped && !CAP.shown) {
    CAP.shown = true;
    const el = document.createElement('div'); el.id = 'capNote';
    el.innerHTML = `<b>Your browser is limiting the game to 30 fps</b><span>The game only needs ${(CAP.work / CAP.n).toFixed(1)} ms per frame. This cap comes from <b>Energy Saver</b> (Chrome: Settings → Performance, or plug in your charger) or <b>Low Power Mode</b> (Mac: System Settings → Battery).</span><button>OK</button>`;
    el.querySelector('button').onclick = () => el.remove();
    document.body.appendChild(el); setTimeout(() => el.remove(), 15000);
  }
  CAP.n = CAP.slowInt = CAP.work = CAP.t = 0;
}
function adaptResolution(dt) {
  PR.n++; PR.t += dt; if (dt > 1 / 50) PR.slow++;
  if (PR.t < 1) return;
  const bad = PR.slow / PR.n > 0.06;
  if (bad && PR.cur > PR.min) { PR.ceil = PR.cur - 0.05; PR.cur = Math.max(PR.min, +(PR.cur - 0.15).toFixed(2)); renderer.setPixelRatio(PR.cur); PR.stable = 0; }
  else if (!bad && ++PR.stable >= 10 && PR.cur + 0.1 <= PR.ceil) { PR.cur = +(PR.cur + 0.1).toFixed(2); renderer.setPixelRatio(PR.cur); PR.stable = 0; }
  else if (!bad && PR.stable >= 30) { PR.ceil = Math.min(PR.max, PR.ceil + 0.1); PR.stable = 10; } // a one-off hitch doesn't cap quality forever
  // Auto graphics: still slow after giving up some sharpness? Drop an effects level rather than a blurry screen.
  if (bad && gfxAuto && PR.cur <= Math.max(PR.min, PR.max * 0.7) && post.level !== 'low') { gfxLevel(post.level === 'high' ? 'medium' : 'low'); PR.cur = PR.ceil = PR.max; renderer.setPixelRatio(PR.cur); PR.stable = 0; }
  PR.slow = 0; PR.n = 0; PR.t = 0;
}
softShadows(); // (before anything compiles)
renderer.setSize(innerWidth, innerHeight);
// Filmic tone mapping + an environment map for real reflections on metal (grounded look).
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // edges widen with distance from what casts them (surface.js softShadows)
renderer.autoClear = false; // world pass, then depth clear, then viewmodel pass

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9d6e0, 55, 170);
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// the world's reflections and ambient light come from the map's own HDR sky; the item in hand keeps the studio lighting
const sky = new Sky(renderer), post = new Post(renderer), air = new Air(scene);
scene.add(sky.mesh);
let gfxAuto = true, gfxAutoLevel = null; // (auto remembers what it settled on until you reload)
function gfxLevel(id) { if (gfxAuto) gfxAutoLevel = id; post.level = LEVELS[id] === undefined ? 'high' : id; post.cut(); }
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 400);
camera.rotation.order = 'YXZ';
scene.add(camera);

const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8a8070, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
sun.position.set(18, 30, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
sun.shadow.bias = -0.0007;
sun.shadow.normalBias = 0.085; sun.shadow.radius = 2.6;
scene.add(sun);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- world / player
const world = new World();
const bricks = new Bricks(scene, world);
bricks.isFree = (min, max) => {
  const who = match ? match.actors : [player];
  for (const a of who) {
    if (!a.alive || !a.pos) continue;
    const p = a.pos;
    if (p.x + 0.4 > min[0] && p.x - 0.4 < max[0] && p.z + 0.4 > min[2] && p.z - 0.4 < max[2] && p.y + 1.8 > min[1] && p.y < max[1]) return false;
  }
  return true;
}; // Trowel walls
let map = CRATE_YARD;
let mapGroup = buildMap(scene, world, map);
// Swap the arena: rebuild geometry + colliders, nav graph, sky and fog for the map's mood.
const ROOM_ECHO = { warehouse: [0.3, 1.5], halls: [0.32, 1.1], crossroads: [0.05, 0.6], harbor: [0.09, 0.9] }; // [how much, how long]
sfx.setOccluder((a, b) => {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], len = Math.hypot(...d);
  return !!world.raycast([a.x, a.y, a.z], d.map((v) => v / len), len - 0.7);
});
// a map's sky, air and picture grade
function lookOf(m) {
  const env = lookFor(m);
  sky.mesh.visible = true; // (the light is taken from the dome, so it must be on even if the last map hid it)
  scene.environment = sky.set(env); scene.environmentIntensity = env.envLight;
  sky.mesh.visible = !env.noSky; scene.background = new THREE.Color(env.fog ?? 0xc9d6e0);
  post.setMap(env); air.set(env.air ?? 'dust');
}
lookOf(map);
function loadMap(id) {
  const m = (id && typeof id === 'object' ? id : null) || MAPS[id] || (id === 'ledgelab' ? LEDGE_LAB : null) || CRATE_YARD; // (a map object: parkour levels)
  if (m === map && mapGroup) return;
  scene.remove(mapGroup);
  mapGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  map = m;
  bricks.clear(); // (before the colliders are rebuilt)
  MOVE.mapJump = map.jump || 1;
  mapGroup = buildMap(scene, world, map);
  nav = new NavGraph(world, navOpts(map));
  botCtx.nav = nav;
  const env = map.env || {};
  scene.fog.color.setHex(env.fog ?? 0xc9d6e0); scene.fog.near = env.fogNear ?? 55; scene.fog.far = env.fogFar ?? 170;
  sun.intensity = env.sun ?? 3.2;
  sun.color.setHex(env.sunColor ?? 0xfff1dc); hemi.intensity = env.hemi ?? 1.15; hemi.color.setHex(env.hemiSky ?? 0xcfe6ff); hemi.groundColor.setHex(env.hemiGround ?? 0x8a8070);
  // shadows cover the whole map (bigger maps get a bigger, slightly softer shadow area)
  const half = Math.max(26, (map.size || 44) / 2 + 4);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: 80 + half * 2 });
  sun.position.set(...(env.sunPos || [18, 30, 10])).multiplyScalar(half / 26); sun.shadow.camera.updateProjectionMatrix();
  sun.castShadow = env.shadows !== false;
  lookOf(map);
  sfx.setRoom(...(m.parkour ? [0.2, 1.6] : ROOM_ECHO[m.id] || [0.07, 0.7]));
}

const input = new Input(canvas);
const me = new Mover(world);
const fcam = new FPSCamera(camera);
const brickPeer = (id) => (id[0] === 'r' ? id.slice(1) : 'r' + id); // the same wall's name on the other client
let nav = new NavGraph(world);
// bots' walkable grid: the map's own bounds (bigger maps) and nothing below its lava or water
function navOpts(m) {
  const h = (m.size || 44) / 2 - 2.5;
  return { climb: m.navClimb, hints: m.navHints, bounds: m.bounds || (m.size ? { x0: -h, x1: h, z0: -h, z1: h } : undefined), minY: world.hazardY != null ? world.hazardY + 0.3 : undefined };
}
// ---- Parkour: progress is saved in this browser (the furthest level you've reached, where you are, best times)
const PK_KEY = 'bdn_duels_parkour';
function loadPk() {
  try { const s = JSON.parse(localStorage.getItem(PK_KEY)); if (s && s.unlocked) return { unlocked: Math.min(PARKOUR_COUNT, s.unlocked), cur: s.cur || 1, best: s.best || {} }; } catch (e) {}
  return { unlocked: 1, cur: 1, best: {} };
}
const pk = { save: loadPk(), lvl: null, ci: -1, t: 0, done: false, kit: null, charges: {}, picks: null, live: null }; // live: the level's moving parts and lava creatures
const savePk = () => { try { localStorage.setItem(PK_KEY, JSON.stringify(pk.save)); } catch (e) {} };
function respawn() {
  if (pk.lvl && map === pk.lvl) { pkRespawn(); return; }
  const s = (map.spawns || map.teamSpawns[0])[0]; // every map has team spawns; the range maps also list free spawns
  me.spawn(s.x, 0.01, s.z);
  input.yaw = s.yaw; input.pitch = 0;
}
respawn();

// The player as an "actor": same interface as bots/dummies so all damage code is shared.
const player = {
  isPlayer: true, name: 'You', team: 0, mover: me, get def() { return ws.def; }, maxHp: 150, hp: 150, alive: true, kills: 0, deaths: 0, dmgDealt: 0,
  get pos() { return me.pos; }, get yaw() { return input.yaw; }, get pitch() { return input.pitch; },
  eye() { return new THREE.Vector3(me.pos.x, me.pos.y + fcam.eye, me.pos.z); },
  chest() { return new THREE.Vector3(me.pos.x, me.pos.y + me.h * 0.6, me.pos.z); },
  hitboxes() {
    const p = me.pos, h = me.h;
    return [
      { part: 'head', min: [p.x - 0.19, p.y + h - 0.36, p.z - 0.19], max: [p.x + 0.19, p.y + h + 0.04, p.z + 0.19] },
      { part: 'body', min: [p.x - 0.36, p.y, p.z - 0.24], max: [p.x + 0.36, p.y + h - 0.36, p.z + 0.24] },
    ];
  },
  damage(n, w) {
    if (!this.alive || godMode) return false;
    if (ws.buffs.deflect > 0 && !(w && w.pierceDeflect)) { sfx.deflect(); hud.toast('DEFLECTED'); return false; } // (thrown daggers slip past a deflect)
    this.hp -= n;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; this.deaths++; return true; }
    return false;
  },
  knock(v) { me.vel.add(v); }, launch(vy) { me.launch(vy); },
  burn(dps, time, by = null) { this.burnDps = dps; this.burnT = time; this.burnTick = 0; this.burnBy = by; }, mark() {},
  chill(n, t) { addChill(this, n, t); }, freeze(t) { addFreeze(this, t); },
};
let godMode = false;
const playerSoldier = buildSoldier(TEAM_COLORS[0], 'you'); // your body, seen only in the killcam
playerSoldier.group.visible = false;
scene.add(playerSoldier.group);


// ---------- settings (saved in this browser)
const SETTINGS_KEY = 'bdn_duels_settings';
const settings = { sens: 0.8, fov: 90, bob: 0.6, diff: 'normal', finisher: 'shatter', mode: 'duel', map: 'random', wrap: 'none', skins: {}, sfxVol: 1, musicVol: 0.5, enemyColor: 'red', color: 'graphite', hat: 'none', crosshair: 'cross', aimAnim: true, shadows: true, perf: false, gfx: 'auto', motionBlur: 0.4, padSens: 1, invertY: false, aimAssist: 'strong', name: 'Player' + Math.floor(1000 + Math.random() * 9000) };
const progress = new Progress();
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
if (settings.aimAssist === true || settings.aimAssist === false || settings.aimAssist === undefined) settings.aimAssist = 'strong';
if (!settings.v2) { if (settings.color === 'teal') settings.color = 'graphite'; settings.v2 = 1; } // neutral arms by default
function applySettings() {
  input.sens = settings.sens; input.padSens = settings.padSens; input.invertY = !!settings.invertY;
  // graphics: shadows on/off, performance mode caps resolution for weaker machines
  if (renderer.shadowMap.enabled !== !!settings.shadows) { renderer.shadowMap.enabled = !!settings.shadows; scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); }); }
  PR.max = settings.perf ? 0.75 : Math.min(devicePixelRatio, 1.5); PR.ceil = Math.min(PR.ceil, PR.max); if (PR.cur > PR.max) { PR.cur = PR.max; renderer.setPixelRatio(PR.cur); }
  gfxAuto = !settings.perf && settings.gfx === 'auto'; const lv = settings.perf ? 'low' : gfxAuto ? (gfxAutoLevel || 'high') : settings.gfx; if (post.level !== lv) gfxLevel(lv);
  post.blurAmount = settings.motionBlur;
  sfx.setVolume(settings.sfxVol); music.setVolume(settings.musicVol);
  setEnemyColor(settings.enemyColor); setMarkColor(TEAM_COLORS[1]);
  fcam.baseHFov = settings.fov;
  fcam.bobScale = settings.bob;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
}
for (const [id, key, fmt] of [['Sens', 'sens', (v) => v.toFixed(2)], ['Fov', 'fov', (v) => v + '°'], ['Bob', 'bob', (v) => Math.round(v * 100) + '%'], ['PadSens', 'padSens', (v) => v.toFixed(2)], ['SfxVol', 'sfxVol', (v) => Math.round(v * 100) + '%'], ['MusicVol', 'musicVol', (v) => Math.round(v * 100) + '%'], ['MBlur', 'motionBlur', (v) => (v ? Math.round(v * 100) + '%' : 'Off')]]) {
  const el = $('s' + id), out = $('v' + id);
  const paint = () => { el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); out.textContent = fmt(+el.value); };
  el.value = settings[key]; paint();
  el.oninput = () => { settings[key] = +el.value; paint(); applySettings(); };
}
applySettings();
$('sInvert').checked = !!settings.invertY; $('sInvert').onchange = () => { settings.invertY = $('sInvert').checked; applySettings(); };
function renderAssist() {
  $('sAssist').innerHTML = [['off', 'Off'], ['slight', 'Slight'], ['strong', 'Strong']].map(([k, n]) => `<button class="${settings.aimAssist === k ? 'on' : ''}" data-k="${k}">${n}</button>`).join('');
  $('sAssist').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.aimAssist = b.dataset.k; applySettings(); renderAssist(); sfx.ui(); });
}
renderAssist();
function renderEnemyColor() {
  $('sEnemy').innerHTML = Object.entries(ENEMY_COLORS).map(([k, [n]]) => `<button class="${settings.enemyColor === k ? 'on' : ''}" data-k="${k}">${n}</button>`).join('');
  $('sEnemy').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.enemyColor = b.dataset.k; applySettings(); renderEnemyColor(); sfx.ui(); });
}
renderEnemyColor();
const GFX_NOTE = { auto: 'Starts on High and steps down by itself if your computer struggles.', high: 'Everything: floor reflections, light shafts, motion blur, soft shadows.', medium: 'No floor reflections or motion blur.', low: 'No screen effects. Fastest.' };
function renderGfx() {
  $('sGfx').innerHTML = ['auto', 'high', 'medium', 'low'].map((k) => `<button class="${settings.gfx === k ? 'on' : ''}" data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('');
  $('sGfxNote').textContent = settings.perf ? 'Performance mode is on, so this stays on Low.' : GFX_NOTE[settings.gfx];
  $('sGfx').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.gfx = b.dataset.k; gfxAutoLevel = null; applySettings(); renderGfx(); sfx.ui(); });
}
renderGfx();
$('sAimAnim').checked = settings.aimAnim !== false; $('sAimAnim').onchange = () => { settings.aimAnim = $('sAimAnim').checked; applySettings(); vm.aimAnim = hud.aimAnim = settings.aimAnim; };
$('sShadows').checked = !!settings.shadows; $('sShadows').onchange = () => { settings.shadows = $('sShadows').checked; applySettings(); };
$('sPerf').checked = !!settings.perf; $('sPerf').onchange = () => { settings.perf = $('sPerf').checked; applySettings(); renderGfx(); };
// crosshair style picker (Settings)
const XH_STYLES = { cross: 'Dynamic', static: 'Static', dot: 'Dot', crossdot: 'Cross + dot', circle: 'Circle', tee: 'T' };
function renderXh() {
  $('sXh').innerHTML = Object.entries(XH_STYLES).map(([k, n]) => `<button class="${settings.crosshair === k ? 'on' : ''}" data-x="${k}">${n}</button>`).join('');
  $('sXh').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.crosshair = b.dataset.x; applySettings(); renderXh(); });
  const st = settings.crosshair === 'static' ? 'cross' : settings.crosshair;
  $('xh').dataset.style = st; document.querySelector('.xhp').dataset.style = st; hudXh(settings.crosshair);
}
let hudXh = () => {};

// ---------- start overlay
const start = $('start');
// Play starts a fresh match of the chosen mode; Resume returns to the one in progress.
let flowActive = false, flowToken = 0;   // true while the loading screen / loadout pick is up (the lobby stays hidden)
const loading = new LoadingScreen($('loading'));
$('play').onclick = () => {
  if (settings.mode === 'online') { startSearch('quick'); return; }
  if (MODES[settings.mode].party) { sfx.ui(); openParty(settings.mode); return; } // Sniper Deathmatch, Online 2v2 / 1v1v1
  if (MODES[settings.mode].range) { startMatch(settings.mode); input.lock(); return; }
  offlineFlow(settings.mode);
};
$('resume').onclick = () => input.lock();
$('joinBtn').onclick = () => { sfx.ui(); if (MODES[settings.mode].party) openParty(settings.mode, { joinOnly: true }); };
// Esc during a real match never opens the lobby (so nobody can start a second match on top of it):
// between rounds it opens the loadout picker, mid-round a pause menu with only Resume or Leave match.
// The Practice Range keeps the full lobby.
// the round countdown waits while you (or, for at most a minute, the other player) are choosing a loadout
const roundHold = () => breakPick || !!(net && net.oppPicking && performance.now() - net.oppPickT < 60000);
const inRealMatch = () => !!(match && !match.mode.range && match.state !== 'over' && match.state !== 'idle');
input.onLockChange = (locked) => {
  const lobby = !locked && !flowActive && !inRealMatch();
  start.classList.toggle('hidden', !lobby);
  if (locked) { $('enter').classList.add('hidden'); $('pause').classList.add('hidden'); if (breakPick) closeBreakPick(); }
  if (!lobby) { turntable.stop(); gridTT.stop(); detailTT.stop(); }
  else if ($('tab-locker').classList.contains('on')) turntable.start();
  else if ($('tab-loadout').classList.contains('on')) { gridTT.start(); detailTT.start(); }
  if (!locked && !flowActive && inRealMatch() && $('results').classList.contains('hidden') && !breakPick) {
    if (match.between) openBreakPick(); else $('pause').classList.remove('hidden');
  }
  if (!locked) $('resume').classList.toggle('hidden', !(match && match.state !== 'over'));
};
$('pzResume').innerHTML = `${icon('play', { size: 22, stroke: 2.4 })}<span>Resume</span>`;
$('pzLeave').innerHTML = `${icon('log-out', { size: 18, stroke: 2.2 })}<span>Leave match</span>`;
$('onClose').innerHTML = icon('x', { size: 20, stroke: 2.4 });
$('pzResume').onclick = () => { $('pause').classList.add('hidden'); input.lock(); };
$('pzLeave').onclick = () => { $('pause').classList.add('hidden'); leaveToLobby(); };
function leaveToLobby() { clearMatch(); startMatch('range'); $('enter').classList.add('hidden'); start.classList.remove('hidden'); }
// loadout picker during the break between rounds (Esc); it closes itself when the next round starts
let breakPick = false;
function openBreakPick() {
  breakPick = true; nsend('pk', { o: 1 });
  pickScreen.show({
    loadout: loadout.slice(), seconds: Infinity, // unlimited: the round waits until you've chosen
    me: { name: settings.name, lvl: progress.level, color: TEAM_COLORS[0] }, others: pickOthers(),
    onLock(lo) {
      loadout = lo; try { localStorage.setItem(LOADOUT_KEY, JSON.stringify(loadout)); } catch (e) {}
      ws.setLoadout(loadout);
      try { input.lock(); } catch (e) {} // inside the click that picked the last item, so the browser allows it
      setTimeout(() => { if (breakPick && !input.locked) { closeBreakPick(); if (inRealMatch()) $('enter').classList.remove('hidden'); } }, 400);
    },
    onLeave: () => { closeBreakPick(); leaveToLobby(); },
  });
}
function closeBreakPick() { if (breakPick) nsend('pk', { o: 0 }); breakPick = false; pickScreen.stop(); pickScreen.hide(); }

// ---------- debug HUD
let peak = 0, peakT = 0, fpsN = 0, fpsT = 0;
const hist = new Float32Array(220);
let histI = 0;
const gctx = $('graph').getContext('2d');
function drawGraph() {
  const g = gctx; g.clearRect(0, 0, 220, 48);
  g.strokeStyle = 'rgba(22,19,31,.15)'; g.beginPath();
  for (const v of [MOVE.run, MOVE.slideBoost]) { const y = 46 - (v / MOVE.maxSpeed) * 44; g.moveTo(0, y); g.lineTo(220, y); }
  g.stroke();
  g.strokeStyle = '#16131f'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < 220; i++) { const v = hist[(histI + i) % 220]; const y = 46 - (v / MOVE.maxSpeed) * 44; i ? g.lineTo(i, y) : g.moveTo(i, y); }
  g.stroke();
}

// ---------- weapons, targets, fx, hud
const vm = new Viewmodel();
const impacts = new Impacts(scene);
const hud = new Hud($('hud'));
vm.aimAnim = hud.aimAnim = settings.aimAnim !== false; // aiming animations off: aiming still zooms and tightens your aim, but the sights don't come up
// Top-bar portraits: everyone's own avatar headshot, level and device (mouse + keyboard or controller)
hud.setProfiles((a) => {
  if (a.isPlayer) return { img: portrait({ teamColor: TEAM_COLORS[0], outfit: 'you', hat: settings.hat, color: (COLORS[settings.color] || {}).hex }), lvl: progress.level, dev: input.device };
  if (a.look) return { img: portrait(a.look), lvl: a.lvl, dev: a.dev }; // bots, and people in a party
  if (a.isRemote) { const o = (net && net.opp) || {}; return { img: portrait({ teamColor: TEAM_COLORS[1], outfit: 'enemy', hat: o.hat }), lvl: o.lvl || 1, dev: (net && net.oppDev) || o.dev || 'kbm' }; }
  if (a.look) return { img: portrait(a.look), lvl: a.lvl, dev: a.dev };
  return {};
});
// Chat: your line shows under your portrait and goes to the online opponent
const chat = new Chat($('hud'), input, (text) => { hud.say(player, text); sfx.ui(); nsend('chat', text); });
// bots sometimes chat at the start and end of a match
function botSay(lines, chance) {
  const m = match;
  for (const a of m.actors) if (a.isBot && Math.random() < chance) setTimeout(() => { if (match === m) hud.say(a, lines[Math.floor(Math.random() * lines.length)]); }, 400 + Math.random() * 2200);
}
hudXh = (st) => { hud.xhStyle = st; };
renderXh();
const dummies = [
  new Dummy(scene, -9, 0, -1),
  new Dummy(scene, -5, 0, 6),
  new Dummy(scene, 0, 0, -6.5, { move: { axis: 'x', range: 5, speed: 1.1 } }),
  new Dummy(scene, 0, 3, 0),
  new Dummy(scene, 11, 0, 3),
];
const _o = new THREE.Vector3(), _m = new THREE.Vector3(), _end = new THREE.Vector3();
function eyePos(out) { return out.set(me.pos.x, me.pos.y + fcam.eye, me.pos.z); }
function falloff(def, t) { const [a, b, k] = def.falloff; return t <= a ? 1 : t >= b ? k : 1 + (k - 1) * ((t - a) / (b - a)); }

// ---------- match state
let match = null;          // current Match (null before the first Play)
let lab = null;            // Ledge Lab test map state (?lab=ledge)
let net = null;            // online session: { ch, host, opp, remote, started } (see "online 1v1")
const nsend = (k, d) => { if (net && net.ch) net.ch.send(k, d); };
let matchXP = { kills: 0, heads: 0, rounds: 0 };
const lightHit = { dmg: 0, w: null, t: 0 }; // rapid-fire hits on the online opponent, sent ~10 times a second
let bots = [];
const killcam = new Killcam();
let spectate = null;       // ally actor we're watching after death
let matchTime = 0;
const isRange = () => !match || match.mode.range;
const isSD = () => !!(match && match.mode.sniper); // Sniper Deathmatch
// Capture the Flag: the flag's spot and who carries it (offline / the party host decides; see sdStep)
const ctf = { site: null, home: null, holder: null };
const inParkour = () => !!(match && match.mode.parkour && pk.lvl && map === pk.lvl);
// parkour level with nothing handed to you: no weapon in hand, no shooting, swinging or abilities
const pkUnarmed = () => inParkour() && !!pk.kit && !!PK_KITS[pk.kit].unarmed;
const NO_COMBAT = { fireHeld: false, firePressed: false, adsHeld: false, ads: false, reloadPressed: false, inspectPressed: false, utilPressed: false, abilityPressed: false, slot: null, wheel: 0, lastPressed: false };
// load parkour level n: its room, its weapons, you on the start platform
// `done`: [title, time] for the level you just finished (the next one loads straight away)
function pkLoad(n, done = null) {
  const custom = typeof n === 'object'; // (a test course from parkourCustom)
  if (!custom) n = Math.max(1, Math.min(n, pk.save.unlocked, PARKOUR_COUNT));
  const L = custom ? n : parkourLevel(n);
  if (custom) n = 0;
  pk.lvl = L; pk.ci = -1; pk.t = 0; pk.done = false; pk.kit = null;
  if (!custom) { pk.save.cur = n; savePk(); }
  loadMap(L);
  if (!pk.live || pk.live.map !== L) pk.live = new ParkourLive(L, world, mapGroup, { sound: (k) => sfx[k] && sfx[k](), toast: (t) => hud.toast(t) });
  pkPickups(L);
  pkRespawn();
  if (done) hud.big(done[0], `${done[1]} · NEXT: ${n}. ${levelName(n).toUpperCase()}`);
  else hud.big(L.tutorial ? 'TUTORIAL' : `LEVEL ${n}`, L.tutorial ? 'LEARN THE MOVES' : levelName(n).toUpperCase());
  pkHud();
}
// swap to one of the parkour kits. RPG rockets are emptied: firing at your feet would be an unlimited rocket jump.
function pkKit(kit) {
  const K = PK_KITS[kit];
  pk.kit = kit;
  ws.setLoadout(K.loadout);
  for (const s of ws.slots) if (s.def.id === 'rpg') { s.mag = 0; s.reserve = 0; s.keep = true; }
  if (K.hold != null) ws.switchTo(K.hold, true);
}
// the movement abilities a section needs, plus one spare of each
function pkRefill(need) { pk.charges = {}; for (const k in need) pk.charges[k] = need[k] + 1; }
// called by the weapon system before a movement ability fires: spend a charge or refuse
function pkUseCharge(key) {
  if (!PK_CHARGE[key]) return true;
  if ((pk.charges[key] || 0) > 0) { pk.charges[key]--; pkHud(); return true; }
  hud.toast(`NO ${PK_CHARGE[key]} LEFT`); sfx.dry();
  return false;
}
function pkRespawn() {
  const L = pk.lvl, s = pk.ci >= 0 ? L.checks[pk.ci] : L.spawn;
  if (pk.kit !== s.kit) pkKit(s.kit); // back to the weapons you had at that checkpoint
  pkRefill(s.need);
  if (pk.live) pk.live.reset(s.gear || null);
  me.spawn(s.x, s.y + 0.01, s.z); me.vel.set(0, 0, 0);
  input.yaw = s.yaw || 0; input.pitch = 0;
  const hold = PK_KITS[pk.kit].hold;
  if (hold != null && ws.cur !== hold && !pk.done) ws.switchTo(hold, true); // back to the level's tool
}
// the weapons waiting on pickup pads: a spinning model over each
function pkPickups(L) {
  if (pk.picks) { scene.remove(pk.picks); pk.picks = null; } // (shared model geometry: removed, not disposed)
  if (!L || !L.pickups || !L.pickups.length) return;
  pk.picks = new THREE.Group();
  for (const p of L.pickups) {
    const g = new THREE.Group(), m = buildGun(WEAPONS[p.w]).group;
    m.scale.setScalar(2.6); g.add(m);
    m.position.sub(new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3())); // spin about its middle
    g.position.set(p.x, p.y + 1.3, p.z); g.userData.p = p;
    pk.picks.add(g);
  }
  scene.add(pk.picks);
}
function pkHud() {
  const el = document.getElementById('pkHud'); if (!el) return;
  const L = pk.lvl, on = !!(L && match && match.mode.parkour);
  const tip = $('tutTip'), make = on && L.tutorial && TUTORIAL_TIPS[pk.ci + 1];
  tip.classList.toggle('on', !!make); if (make) { const text = make((a) => keyName(BINDS[a][0])); if (tip.textContent !== text) tip.textContent = text; }
  el.classList.toggle('on', on); document.body.classList.toggle('pkUnarmed', on && pkUnarmed()); document.body.classList.toggle('pkLowG', !!(on && pk.live && pk.live.mech.zone)); if (!on) { const zp = document.getElementById('pkPrompt'); if (zp) zp.classList.remove('on'); return; }
  el.querySelector('b').textContent = L.tutorial ? 'Tutorial' : `${L.level}. ${levelName(L.level)}`;
  const ch = Object.keys(pk.charges).map((k) => ` · ${PK_CHARGE[k]} ${pk.charges[k]}`).join('') + (pk.live && pk.live.mech.gear === 'ice' ? ' · ICE SHOES' : '') + (pk.live && pk.live.mech.zone ? ' · LOW GRAVITY' : '');
  el.querySelector('small').textContent = `${L.tutorial ? 'LEARN THE MOVES' : `LEVEL ${L.level} / ${PARKOUR_COUNT}`} · ${fmtTime(pk.t)}${pk.ci >= 0 ? ` · CHECKPOINT ${pk.ci + 1}` : ''}${ch}`;
  el.querySelector('i').textContent = L.tip;
  const zp = document.getElementById('pkPrompt'), near = !!(pk.live && pk.live.mech.zipNear);
  if (zp) { zp.classList.toggle('on', near); if (near) zp.innerHTML = `<kbd>${keyName(BINDS.ability[0] || 'KeyE')}</kbd> ZIPLINE`; }
}
// each step: checkpoints, the finish pad, and the hop to the next level
function pkStep(dt) {
  const L = pk.lvl, p = me.pos;
  if (pk.done) return;
  pk.t += dt;
  const on = (c) => me.onGround && Math.hypot(p.x - c.x, p.z - c.z) < c.r && Math.abs(p.y - c.y) < 0.6;
  for (let i = pk.ci + 1; i < L.checks.length; i++) if (on(L.checks[i])) { pk.ci = i; pkRefill(L.checks[i].need); hud.toast('CHECKPOINT'); sfx.pad(); }
  if (pk.picks) for (const g of pk.picks.children) {
    const q = g.userData.p, here = pk.kit === q.kit;
    g.visible = !here; g.rotation.y += dt * 1.6; g.position.y = q.y + 1.3 + Math.sin(pk.t * 2.4) * 0.15;
    if (!here && Math.hypot(p.x - q.x, p.z - q.z) < q.r && Math.abs(p.y - q.y) < 1.2) { pkKit(q.kit); hud.toast(`PICKED UP ${wname(WEAPONS[q.w]).toUpperCase()}`); sfx.pad(); }
  }
  if (on(L.goal)) {
    if (L.tutorial) { tutorialDone(); return; }
    daily('parkour');
    const n = L.level, first = !pk.save.best[n], best = !pk.save.best[n] || pk.t < pk.save.best[n];
    if (best) pk.save.best[n] = +pk.t.toFixed(2);
    pk.save.unlocked = Math.min(PARKOUR_COUNT, Math.max(pk.save.unlocked, n + 1));
    pk.save.cur = Math.min(PARKOUR_COUNT, n + 1); savePk();
    sfx.roundWin();
    const time = `${fmtTime(pk.t)}${best && !first ? ' · NEW BEST' : ''}`;
    if (n < PARKOUR_COUNT) { pkLoad(n + 1, [`LEVEL ${n} CLEARED`, time]); return; } // straight on to the next level
    pk.done = true; hud.big('ALL LEVELS CLEARED', time); cheer();
  }
  if ((pk.hudT = (pk.hudT || 0) - dt) <= 0) { pk.hudT = 0.1; pkHud(); }
}
// Everything `attacker` can damage: enemy actors (+ dummies in the range)
function targetsFor(attacker = player) {
  const out = [];
  if (isRange()) { if (attacker === player) for (const d of dummies) if (d.alive) out.push(d); }
  else for (const a of match.actors) if (a !== attacker && a.alive && (match.mode.ffa || a.team !== attacker.team)) out.push(a);
  return out;
}

// Nearest hit along a ray: map geometry or a target hitbox (dummy, bot or player).
// (hit.kind is 'dummy' for any damageable target; hit.dummy is that target.)
function hitscan(o, d, range, attacker = player) {
  const oa = [o.x, o.y, o.z], da = [d.x, d.y, d.z];
  const w = world.raycast(oa, da, range);
  let best = w ? { t: w.t, kind: 'world', normal: w.normal, box: w.box } : null;
  const g = isSD() ? SD_HITBOX_GROW : 0; // Sniper Deathmatch: every hitbox a little bigger
  for (const dm of targetsFor(attacker)) {
    if (!dm.alive) continue;
    for (const hb of dm.hitboxes()) {
      const t = g ? rayAABB(oa, da, [hb.min[0] - g, hb.min[1] - g, hb.min[2] - g], [hb.max[0] + g, hb.max[1] + g, hb.max[2] + g], best ? best.t : range) : rayAABB(oa, da, hb.min, hb.max, best ? best.t : range);
      if (t !== null && (!best || t < best.t)) best = { t, kind: 'dummy', dummy: dm, part: hb.part };
    }
  }
  return best;
}

function lookDir() { const cp = Math.cos(input.pitch); return new THREE.Vector3(-Math.sin(input.yaw) * cp, Math.sin(input.pitch), -Math.cos(input.yaw) * cp); }
function flatForward() { return new THREE.Vector3(-Math.sin(input.yaw), 0, -Math.cos(input.yaw)); }
let lastCmd = { ...IDLE_CMD };
function moveDirOrForward() {
  const s = Math.sin(input.yaw), c = Math.cos(input.yaw);
  const v = new THREE.Vector3(-s * lastCmd.fwd + c * lastCmd.side, 0, -c * lastCmd.fwd - s * lastCmd.side);
  return v.lengthSq() > 0 ? v.normalize() : flatForward();
}
const chest = (dm) => new THREE.Vector3(dm.pos.x, dm.pos.y + 1.1, dm.pos.z);
function clearLine(a, b) { const d = b.clone().sub(a); const len = d.length(); const w = world.raycast([a.x, a.y, a.z], [d.x / len, d.y / len, d.z / len], len); return !w; }

// All damage goes through here. attacker/weapon drive the killfeed, stats and finishers.
function dealDamage(dm, dmg, head, point, quiet, attacker = player, weapon = ws.def) {
  if (!dm.alive) return false;
  if (dm.shieldT > 0 && isSD()) { if (attacker === player) sfx.ui(); return false; } // spawn protection: no damage at all
  // Katana deflect: gunfire (not rockets, blasts or blades) bounces back at whoever shot it
  if (dm === player && ws.buffs.deflect > 0 && attacker && attacker !== player && attacker.alive && weapon && ['auto', 'semi', 'burst', 'pump', 'spin'].includes(weapon.kind)) {
    sfx.deflect(); hud.toast('REFLECTED');
    return dealDamage(attacker, dmg, head, chest(attacker), true, player, weapon);
  }
  // Frozen solid: the ice soaks half of every hit. Online the shooter's side already halved it, so don't halve it again here.
  if (isFrozen(dm) && !(dm === player && attacker && attacker.isRemote)) dmg *= 0.5;
  if (dm.isRemote && net && net.party) { if (attacker === player || (attacker && attacker.isBot && !attacker.isRemote && net.host)) nsend('hit', { to: dm.netId, by: attacker.netId, dmg: +dmg.toFixed(2), head: !!head, w: weapon && weapon.id }); }
  else if (dm.isRemote && attacker === player) { if (weapon && weapon.light) { lightHit.dmg += dmg; lightHit.w = weapon.id; } else nsend('hit', { dmg, head, w: weapon && weapon.id }); }
  if (point && point.isVector3) dm.lastHit = point.clone(); // (finishers can start from where the killing hit landed)
  const hpBefore = dm.hp;
  const killed = dm.damage(dmg, weapon);
  if (dm === player && dmg > 0) ws.cancelChannel();
  if (dm !== player && dmg > 0 && dm.model) hitFlash(dm.model, head ? 1 : 0.85); // red flash + jitter on whoever you hit
  if (dm.alert) dm.alert(attacker);
  if (dm === player && !killed && player.alive && dmg > 0 && attacker && attacker !== player) {
    hud.hurt(attacker.pos, me.pos, input.yaw); sfx.hurt(); fcam.shake(0.006, 0.1); input.rumble(0.7, 0.3, 140);
  }
  if (attacker === player && dm !== player) {
    if (match && !match.mode.range && match.state === 'live') {
      daily('damage', Math.min(dmg, hpBefore));
      if (killed) dailyKill(head, weapon);
    }
    player.dmgDealt += dmg;
    hud.number(point, dmg, head, dm); hud.hit(head, killed);
    if (killed) { sfx.kill(); fcam.shake(0.008, 0.12); input.rumble(0.4, 0.8, 160); stats.kills++; if (dm.isBot && match && !match.mode.range && match.state === 'live') { matchXP.kills++; if (head) matchXP.heads++; } }
    else if (!quiet) head ? sfx.head() : sfx.hit();
  } else if (attacker && attacker.isBot) attacker.dmgDealt += dmg;
  if (killed) onKilled(dm, attacker, weapon, head);
  return killed;
}

function onKilled(victim, killer, weapon, head) {
  if (victim.isDummy) { victim.finished = true; if (killer === player) playFinisher(settings.finisher, victim.pos.clone(), victim.model.rotation.y, 0xd8433a, victim.model, victim.lastHit); return; }
  // online: tell the opponent first, so they count the kill before the host's round-over arrives
  if (net && net.party) { // party: you announce your own death; the host announces its bots'
    if (victim === player) nsend('dead', { id: myId, by: killer ? killer.netId || null : null, w: weapon && weapon.id, head: !!head });
    else if (net.host && victim.isBot && !victim.isRemote) nsend('dead', { id: victim.netId, by: killer ? killer.netId || null : null, w: weapon && weapon.id, head: !!head });
  } else if (victim === player) nsend('dead', { by: killer && killer.isRemote ? 1 : 0, w: weapon && weapon.id, head: !!head });
  hud.feed(killer, victim, weapon, head);
  if (killer === player && victim !== player && victim.pos) impacts.confetti({ x: victim.pos.x, y: victim.pos.y + 1.2, z: victim.pos.z });
  let counted = true;
  const roundOver = match && !match.mode.range && (() => { counted = match.onKill(victim, killer, weapon) !== false; return match.state === 'roundEnd'; })();
  if (isSD()) sdOnKill(victim, killer, weapon, counted);
  // finisher on the last kill of a round (or every kill in FFA)
  // (Sniper Deathmatch: only your own kills get one, else dozens of bot-on-bot kills a minute pile up effects and lag)
  if ((roundOver || (match && match.mode.ffa)) && !(isSD() && killer !== player)) {
    const kind = killer === player ? settings.finisher : killer && killer.finisher;
    if (victim.isBot || victim.isRemote) playFinisher(kind || 'shatter', victim.pos.clone(), victim.yaw, 0xd8433a, victim.model, victim.lastHit);
  }
  if (victim === player) {
    vm.hidden = true;
    if (killer && (killer.isBot || killer.isRemote)) setTimeout(() => { if (!player.alive && killcam.start(killer, player, matchTime)) hud.killcam(killer, weapon); }, 500);
  }
}

// Area damage with line-of-sight and linear falloff (frag, cannon splash). Hurts the owner too (half).
function splash(point, r, maxDmg, skip, attacker = player, weapon, selfMul = 0.5) {
  const list = targetsFor(attacker);
  if (attacker && attacker.alive && !list.includes(attacker)) list.push(attacker);
  for (const dm of list) {
    if (!dm.alive || dm === skip) continue;
    const c = chest(dm), d = c.distanceTo(point);
    const self = dm === attacker ? selfMul : 1;
    if (self === 0) continue; // e.g. your own rockets never hurt you
    if (d < r && clearLine(point.clone().add(new THREE.Vector3(0, 0.2, 0)), c)) dealDamage(dm, (maxDmg * (1 - d / r) * 0.85 + maxDmg * 0.15) * self, false, c, true, attacker, weapon || WEAPONS.frag);
  }
  for (const b of bricks.near(point, r)) breakBrick(b.box, maxDmg);
  const pd = point.distanceTo(me.pos);
  if (pd < r * 2.5) fcam.shake(0.02 * (1 - pd / (r * 2.5)), 0.3);
}
// damage a brick (any owner); tells the other client when one breaks
function breakBrick(box, dmg) {
  const r = bricks.hit(box, dmg);
  if (r && r.broke) { nsend('brkx', { w: r.b.wall, i: r.b.i }); impacts.puff(r.b.mesh.position.clone(), [0, 1, 0], 0x9a9ea6, 8); sfx.brickBreak(); }
  return r;
}

// Rocket blast knockback: everyone near the explosion (you included) is thrown away from it, biased up and forward.
// Rocket blast knockback: only the shooter is thrown (that's the rocket jump); enemies just take the damage.
function blast(point, r, kb, attacker = player) {
  const list = [];
  if (attacker && attacker.alive) list.push(attacker);
  for (const dm of list) {
    if (!dm.alive) continue;
    const c = chest(dm), d = c.distanceTo(point);
    if (d > r + 0.5) continue;
    const k = 1 - Math.min(1, Math.max(0, d - 0.3) / (r + 0.2));
    const v = c.clone().sub(point); v.y = Math.max(v.y, 0) + 0.7; v.normalize();
    const mag = kb * (0.4 + 0.6 * k);
    const flat = new THREE.Vector3(v.x, 0, v.z).multiplyScalar(mag * 0.85);
    if (dm === player) { me.vel.add(flat); me.launch(Math.min(16, mag * (0.55 + v.y))); }
  }
}

function flashPlayer(point, r) {
  if (player.alive) {
    eyePos(_o);
    const d = point.distanceTo(_o);
    if (d <= r && clearLine(_o, point)) {
      const facing = (lookDir().dot(point.clone().sub(_o).normalize()) + 1) / 2; // 1 = staring at it
      const k = Math.pow(facing, 2.2) * Math.sqrt(1 - d / r);
      if (k > 0.05) hud.flash(k, 0.4 + 2.6 * k);
    }
  }
  // bots get blinded the same way (based on where they're looking)
  for (const b of bots) {
    if (!b.alive) continue;
    const e = b.eye(), d = point.distanceTo(e);
    if (d > r || !clearLine(e, point)) continue;
    const f = new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
    const facing = (f.dot(point.clone().sub(e).setY(0).normalize()) + 1) / 2;
    const k = Math.pow(facing, 2) * Math.sqrt(1 - d / r);
    if (k > 0.15) b.blind(0.4 + 2.6 * k);
  }
}

// Melee: everything in the swing arc (wide weapons cleave, narrow ones hit the nearest).
// opts: { reach, all: hit in 360°, range, knock, launch }
// Whether a backstab would land: behind the target (they're facing away from you), or squeezed together in a
// corner (positions overlap) both facing the same way.
function isBehind(h, def) {
  const yaw = h.dm.yaw ?? (h.dm.model ? h.dm.model.rotation.y : 0);
  const tf = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), toMe = me.pos.clone().sub(h.dm.pos).setY(0);
  const lim = def.backstabDot ?? -0.25;
  const byPos = toMe.lengthSq() > 0.04 && tf.dot(toMe.normalize()) < lim;
  const byFacing = h.dist < 1.2 && tf.dot(flatForward()) > 0.55;
  return byPos || byFacing;
}
// At the start of a knife swing: is the target it will hit someone whose back is turned? (knife skins play their backstab move)
function predictBackstab(def) {
  if (!def.backstab) return false;
  const hits = meleeTargets(def, {});
  return !!hits.length && isBehind(hits[0], def);
}
function meleeTargets(def, opts) {
  eyePos(_o);
  // melee reaches all the way round (360°), not just the way you face; the arc only decides whether a swing cleaves
  const range = (opts.range || def.range) + (opts.reach || 0);
  const hits = [];
  for (const dm of targetsFor(player)) {
    if (!dm.alive) continue;
    const c = chest(dm), v = c.clone().sub(_o);
    const dist = Math.max(0, v.length() - 0.45);
    if (dist > range) continue;
    // point-blank (pressed together in a corner) the eye-to-chest line can graze the corner walls: try the head too
    if (!clearLine(_o, c) && !(dist < 0.9 && clearLine(_o, c.clone().setY(c.y + 0.35)))) continue;
    hits.push({ dm, dist, c });
  }
  return hits.sort((a, b) => a.dist - b.dist);
}
function meleeHit(def, dmg, opts = {}) {
  const hits = meleeTargets(def, opts); // (sets _o to the eye)
  const f = lookDir();
  const range = (opts.range || def.range) + (opts.reach || 0);
  if (def.id === 'trowel') { // what the swing touches first: a brick?
    const w = world.raycast([_o.x, _o.y, _o.z], [f.x, f.y, f.z], range + 0.4);
    if (w && w.box && w.box.brick && !hits.some((h) => h.dist < w.t)) {
      const b = w.box.brickRef;
      if (b.mine) trowelLaunch(b); else breakBrick(w.box, dmg);
      sfx.meleeHit(def); return 1;
    }
  }
  const cleave = opts.all || def.arc >= 100;
  for (const h of cleave ? hits : hits.slice(0, 1)) {
    let dd = dmg;
    if (def.backstab && dmg === def.dmg && isBehind(h, def)) { dd = def.backstab; hud.toast('BACKSTAB'); } // behind the target = backstab
    dealDamage(h.dm, dd, dd !== dmg, h.c, true); // a backstab counts as a critical (red number)
    sfx.meleeHit(def);
    impacts.puff(h.c, [-f.x, -f.y, -f.z], 0xb03a2e, 6);
    const kb = opts.knock || def.knock;
    if (kb) h.dm.knock(h.c.clone().sub(me.pos).setY(0).normalize().multiplyScalar(kb));
    if (opts.launch) h.dm.launch(opts.launch);
  }
  if (hits.length) {
    fcam.shake(def.knock || opts.knock ? 0.02 : 0.009, 0.12);
    const heavy = def.id === 'hammer' || def.id === 'axe' || def.id === 'scythe', killed = hits.some((h) => !h.dm.alive);
    impactFrame(killed ? 0.11 : heavy ? 0.09 : 0.055, killed || heavy);
  }
  // Gunblade: a slash that connects fires a point-blank bonus round, reloads the rifle and snaps it back
  if (hits.length && def.hybridGun) {
    const h = hits[0], g = ws.slot.gunDef;
    if (h.dm.alive) dealDamage(h.dm, 15, false, h.c, true);
    if (g) { ws.slot.mag = g.mag; sfx.fire(g); vm.shot(); }
    ws.queueMorph(false);
  }
  return hits.length;
}

// Hit stop: the weapon in your hand freezes for a few frames and the screen edge flashes, so a blow feels heavy.
// Only what you see stops; the game itself keeps running, so it changes nothing online.
let hitStopT = 0;
function impactFrame(secs, big) {
  hitStopT = Math.max(hitStopT, secs);
  const el = $('impactFx');
  el.classList.remove('on', 'big'); void el.offsetWidth; el.classList.add('on'); if (big) el.classList.add('big');
}
let akimboSide = 1;
let dashHits = null; // reaper dash damage window
let stepT = 0;
let pendingSlam = null; // hammer slam fired in the air lands later

// Everyone else's footsteps and landings, from where they are: enemies full volume, teammates softer.
const strides = new WeakMap();
function otherSteps(dt) {
  if (!match || match.mode.range) return;
  for (const a of match.actors) {
    if (a === player || !a.alive || !a.mover) continue;
    const m = a.mover, s = strides.get(a) || { d: 0, air: 0 };
    strides.set(a, s);
    const dist = a.pos.distanceTo(me.pos), gain = (!match.mode.ffa && a.team === player.team ? 0.45 : 1) * (m.crouched ? 0.35 : 1);
    const range = m.crouched ? 9 : 28;
    if (!m.onGround) { s.air += dt; continue; }
    if (s.air > 0.25 && dist < range) sfx.at(a.pos, () => sfx.otherLand(gain), range + 6);
    s.air = 0;
    if (m.hSpeed > 2.2) { s.d += dt * m.hSpeed; if (s.d >= 2.6) { s.d = 0; if (dist < range) sfx.at(a.pos, () => sfx.otherStep(gain), range + 6); } }
  }
}

// Trowel jump: the struck brick and every brick above it in that column shoot up and freeze; if you're standing on or
// right against them, they throw you up with them.
function trowelLaunch(b, remote = false) {
  const fp = bricks.launchWall(b); if (!fp) return;
  sfx.brickBuild(); sfx.pad();
  if (remote) return;
  nsend('brkl', { w: b.wall, i: b.i });
  // trowel boost: anyone standing at (or on) the wall when it goes up is thrown high with it
  const m = 1.2, p = me.pos;
  if (p.x > fp.min[0] - m && p.x < fp.max[0] + m && p.z > fp.min[2] - m && p.z < fp.max[2] + m && p.y > fp.min[1] - 0.6 && p.y < fp.max[1] + 0.8) {
    me.launch(17); fcam.shake(0.008, 0.2);
  }
}
// War Horn: you and every teammate (bots on your side) move faster for a while; the whole arena hears it
function hornBlast(def, by = player) {
  sfx.horn();
  const team = match && !match.mode.ffa ? match.actors.filter((a) => a.alive && a.team === by.team) : [by];
  for (const a of team) { if (a === player) { ws.buffs.horn = def.dur; ws.hornMul = def.boost; } else if (a.isBot) a.hornT = def.dur; }
  if (by === player) { hud.toast('WAR HORN: +25% SPEED'); nsend('horn', {}); }
}

// Buzzsaw Bullet Shield: temporary wall (blocks bullets + movement) in front of the player
const shields = [];
function placeShield(dur) {
  const f = flatForward(), c = me.pos.clone().addScaledVector(f, 1.6);
  const r = new THREE.Vector3(-f.z, 0, f.x); // perpendicular
  const half = 1.5, t = 0.15, h = 2.2;
  const ax = Math.abs(f.x) > Math.abs(f.z); // snap to the nearest axis so it is an AABB
  const min = ax ? [c.x - t, c.y, c.z - half] : [c.x - half, c.y, c.z - t];
  const max = ax ? [c.x + t, c.y + h, c.z + half] : [c.x + half, c.y + h, c.z + t];
  addShield(min, max, dur);
  nsend('shield', { min, max, dur });
  void r;
}
function addShield(min, max, dur) {
  const h = max[1] - min[1];
  const box = world.add(min, max, { temp: true });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(max[0] - min[0], h, max[2] - min[2]),
    new THREE.MeshStandardMaterial({ color: 0x7fd8ff, emissive: 0x2a7fb0, emissiveIntensity: 0.6, transparent: true, opacity: 0.35, roughness: 0.2, metalness: 0.3, depthWrite: false }));
  mesh.position.set((min[0] + max[0]) / 2, min[1] + h / 2, (min[2] + max[2]) / 2);
  scene.add(mesh);
  shields.push({ box, mesh, t: dur });
}
// projectiles the opponent should see (as harmless ghosts)
const v3 = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
let flashSide = -1;
function shootP(def, o, d, extra = {}) {
  proj.shoot(def, o, d, extra);
  nsend('proj', { w: def.id, o: v3(o), d: v3(d), x: { proj: extra.proj, spin: extra.spin, axe: extra.axe ? 1 : 0, boom: extra.boom ? 1 : 0, model: extra.model, color: extra.color } });
}
function throwP(def, o, v, fuse) {
  proj.throw(def, o, v, fuse);
  nsend('nade', { w: def.id, o: v3(o), v: v3(v), f: fuse });
}
function fxNet(pos, color, size) { proj.explosion(pos, color, size); nsend('fx', { p: v3(pos), c: color, s: size }); }
// ---- weapon abilities (E). Buffs/one-shot modifiers live in WeaponSystem; world effects here.
function useAbility(def, a) {
  hud.toast(a.name.toUpperCase());
  sfx.ability();
  const up = new THREE.Vector3(0, 1, 0);
  switch (a.key) {
    case 'overclock': case 'steady': case 'drum': case 'hotmag': case 'deflect': case 'mark': case 'slug': sfx.equip(); break;
    case 'blastjump': { // both barrels at your feet: up and away from where you look
      const back = lookDir().multiplyScalar(-1);
      me.launch(10); me.vel.x += back.x * 7; me.vel.z += back.z * 7;
      sfx.fire(def); fcam.shake(0.02, 0.25); fxNet(me.pos.clone(), 0xffd7a0, 0.9); break;
    }
    case 'rocketjump': {
      const d = moveDirOrForward();
      me.launch(17.5); me.vel.x += d.x * 9; me.vel.z += d.z * 9;
      sfx.boom(0.9); fcam.shake(0.025, 0.3); fxNet(me.pos.clone(), 0xff8a3d, 2.0); splash(me.pos.clone(), 2.5, 40, null, player, def, 0); vm.shot(); break;
    }
    case 'ping': for (const dm of targetsFor(player)) if (dm.alive) dm.mark(a.dur); sfx.pad(); break;
    case 'grapple': eyePos(_o); shootP(def, _o.clone().addScaledVector(lookDir(), 0.5), lookDir(), { proj: { speed: 140, gravity: 0, model: 'bolt', life: a.range / 140 }, grapple: true }); vm.shot(); sfx.fire(def); break; // the bolt dies at a.range, so it can't latch onto a far wall and fling you across the map
    case 'shield': placeShield(a.dur); sfx.pad(); break;
    case 'fan': break;
    case 'flarefan': eyePos(_o); for (const off of [-0.14, 0, 0.14]) { const d = lookDir().applyAxisAngle(up, off); shootP(def, _o.clone().addScaledVector(d, 0.5), d); } vm.shot(); sfx.fire(def); break;
    // straight where the crosshair points (up/down too)
    case 'reaper': me.dash(lookDir(), a.dist, 0.25, 9); dashHits = { set: new Set(), dmg: a.dmg, t: 0.32 }; sfx.dash(); fcam.fovKick(9); fcam.shake(0.006, 0.2); break;
    case 'lunge': me.dash(flatForward(), a.dist, 0.2, 7); sfx.dash(); fcam.fovKick(8); break;
    case 'build': { eyePos(_o); const w = bricks.build(bricks.spot(_o, lookDir(), a.reach), player, { life: a.life, max: a.max, mine: true }); if (w) { nsend('wall', w); sfx.brickBuild(); } else { sfx.dry(); ws.slot.abilityCd = 0.3; } break; }
    case 'bladedash': me.dash(lookDir(), a.dist, 0.22, 8); sfx.dash(); fcam.fovKick(8); fcam.shake(0.005, 0.15); break;
    case 'slam': if (!me.onGround) { me.vel.y = -28; pendingSlam = a; } break;
    // a fast, wide, flat-spinning boomerang: loops out ahead of you, then curves back to your hand
    case 'axethrow': eyePos(_o); shootP(def, _o.clone().addScaledVector(lookDir(), 0.5), lookDir(), { boom: true, axe: a.dmg, spin: 26, model: skinOf('axe', settings.skins)?.model }); ws.axeAway = 99; sfx.swing(def); fcam.shake(0.006, 0.12); break;
  }
}
// melee abilities land mid-animation
function abilityHit(def, a) {
  if (a.key === 'whirl') { meleeHit(def, a.dmg, { all: true, range: a.range }); sfx.swing(def); }
  if (a.key === 'uppercut') meleeHit(def, 40, { launch: 9 });
  if (a.key === 'lunge') meleeHit(def, a.dmg, { reach: 0.8 });
  if (a.key === 'homerun') { meleeHit(def, a.dmg, { knock: 17, launch: 6, reach: 0.3 }); fcam.shake(0.012, 0.15); }
  if (a.key === 'slam' && !pendingSlam) doSlam(a);
}
function doSlam(a) {
  const feet = me.pos.clone();
  fxNet(feet.clone().setY(feet.y + 0.1), 0xd9d2c0, a.range * 0.6);
  sfx.slam(); fcam.shake(0.03, 0.35);
  for (const dm of targetsFor(player)) {
    if (!dm.alive) continue;
    const c = chest(dm);
    if (c.distanceTo(feet.clone().setY(feet.y + 1)) < a.range) { dealDamage(dm, a.dmg, false, c, true); dm.knock(c.clone().sub(feet).setY(0).normalize().multiplyScalar(10)); dm.launch(5); }
  }
}

// Molotov pools burn everyone standing in them (twice a second) — including the thrower.
// A flare lands: it burns on the floor under the impact. Flares on your side are green (safe), enemy ones red.
// Permafrost freeze grenade: everyone near the impact is rooted and chilled; the more rounds were left in the magazine, the longer
function freezeBurst(point, def, frac, ammo) {
  const fz = def.proj.freeze, t = Math.max(fz.min, fz.max * frac), dmg = def.dmg * ammo * fz.damageMul;
  proj.explosion(point, 0x7fd8ff, fz.r, fz.r * 0.55); sfx.boom(0.6);
  for (const dm of targetsFor(player)) {
    if (!dm.alive) continue;
    const c = chest(dm);
    if (c.distanceTo(point) > fz.r || !clearLine(point.clone().add(new THREE.Vector3(0, 0.3, 0)), c)) continue;
    dealDamage(dm, dmg, false, c, true, player, def); // the burst itself lands before the ice forms, so it isn't halved
    if (dm.freeze) dm.freeze(t); if (dm.chill) dm.chill(10, t + 1);
    hud.toast(`FROZEN ${t.toFixed(1)}s`);
  }
}
function flareLand(point, def, victim, ghost) {
  const z = def.proj.zone;
  proj.makeFire(point, { radius: z.radius, life: z.life, dps: z.dps, afterburn: z.afterburn }, ghost ? null : player, { flare: true, friendly: !ghost, ghost, weapon: def });
  if (victim && z.afterburn && victim.burn) victim.burn(z.afterburn.dps, z.afterburn.time);
  sfx.ignite && sfx.ignite();
}
const sameSide = (a, b) => a === b || (!!a && !!b && match && !match.mode.ffa && a.team === b.team);
function burnFires(dt) {
  for (const f of proj.fires || []) {
    f.tick += dt; if (f.tick < 0.5) continue; f.tick -= 0.5;
    if (f.ghost) { if (player.alive && proj.fireAt(me.pos) === f) {} continue; } // opponent's fire: their client sends the damage
    const victims = isRange() ? dummies.filter((d) => d.alive) : (match ? match.actors.filter((a) => a.alive) : [player]);
    for (const v of victims) if (Math.hypot(v.pos.x - f.pos.x, v.pos.z - f.pos.z) < f.r && Math.abs(v.pos.y - f.pos.y) < 1.6) {
      if (f.flare) {
        // flares: friendly fire is safe, one flare's damage per tick per victim, and standing in them keeps stacking the afterburn
        if (sameSide(v, f.owner || player) || (v._flareT !== undefined && matchTime - v._flareT < 0.4)) continue;
        v._flareT = matchTime;
        dealDamage(v, f.def.dps * 0.5, false, chest(v), true, f.owner || player, f.weapon || f.def); sfx.burn();
        const ab = f.def.afterburn;
        if (ab && v.alive && v.burn) v.burn(v.burnT > 0 ? Math.min(ab.dps * ab.max, (v.burnDps || 0) + ab.dps * 0.5) : ab.dps, ab.time);
        continue;
      }
      if (sameSide(v, f.owner || player)) continue; // molotov fire only burns enemies
      dealDamage(v, f.def.dps * 0.5, false, chest(v), true, f.owner || player, f.def); sfx.burn();
    }
  }
}
function updateShields(dt) {
  for (let i = shields.length - 1; i >= 0; i--) {
    const s = shields[i]; s.t -= dt;
    s.mesh.material.opacity = 0.35 * Math.min(1, s.t / 0.4);
    if (s.t <= 0) { scene.remove(s.mesh); world.boxes.splice(world.boxes.indexOf(s.box), 1); shields.splice(i, 1); }
  }
}

const proj = new Projectiles(scene, world, {
  hitscan: (o, d, r, p) => hitscan(o, d, r, p && p.ghost && net ? net.remote : player),
  onHit(p, hit, point) {
    const def = p.def;
    if (hit.kind === 'world' && hit.box && hit.box.barrier) return; // an invisible lane wall: the projectile just vanishes (no blast, no grapple)
    if (p.ghost) { // the opponent's projectile: visuals only (their client sends the damage)
      if (hit.kind === 'world') impacts.puff(point, hit.normal, def.proj && def.proj.model === 'flare' ? 0xff8a2a : undefined);
      if (def.proj && def.proj.zone) flareLand(point, def, null, true);
      if (def.proj && def.proj.orb) { sfx.orbHit(point.distanceTo(me.pos)); return; } // (the burst itself is drawn by the projectile)
      if (def.proj && def.proj.splash) { proj.explosion(point, def.proj.splash.color ?? 0xff8a3d, def.proj.splash.r * 0.5, (def.proj.splash.core || 0) * 0.5); sfx.boom(def.proj.splash.r > 2.5 ? 1 : 0.5); }
      if (def.proj && def.proj.freeze) { proj.explosion(point, 0x7fd8ff, def.proj.freeze.r * 0.6, 0); sfx.at(point, () => sfx.boom(0.6), 60); }
      return;
    }
    if (p.grapple) { // Quill grapple: pull the player to the impact point
      const to = point.clone().sub(me.pos).add(new THREE.Vector3(0, 0.6, 0));
      const dist = Math.max(0, to.length() - 1.0);
      if (dist > 0.5 && dist <= (def.ability.range || 35) + 2) { me.dash(to, dist, Math.max(0.15, dist / 32), 8); sfx.dash(); }
      return;
    }
    if (p.axe) { if (hit.kind === 'dummy') { dealDamage(hit.dummy, p.axe, false, point); sfx.meleeHit(def); } else sfx.bounce(); return; }
    if (hit.kind === 'world') { if (!def.proj.orb) { impacts.hole(point, hit.normal); impacts.puff(point, hit.normal, def.proj.model === 'flare' ? 0xff8a2a : undefined); } }
    else {
      const head = hit.part === 'head';
      dealDamage(hit.dummy, def.dmg * (head ? def.head : 1) * (def.proj.rangeFalloff ? falloff(def, point.distanceTo(p.from)) : 1), head, point);
      if (def.proj.burn) { hit.dummy.burn(def.proj.burn.dps, def.proj.burn.time); hit.dummy.mark(def.proj.burn.time); sfx.burn(); }
    }
    if (def.proj.zone) flareLand(point, def, hit.kind === 'dummy' ? hit.dummy : null, false);
    if (def.proj.freeze) freezeBurst(point, def, p.frost ?? 1, p.ammo ?? def.mag);
    if (def.proj.orb) { // Xenogun: splash to everyone else in the blast (not you), weaker with the orb's travel like the direct hit
      const sp = def.proj.splash; splash(point, sp.r, sp.dmg * falloff(def, point.distanceTo(p.from)), hit.kind === 'dummy' ? hit.dummy : null, player, def, sp.self || 0);
      sfx.orbHit(point.distanceTo(me.pos)); return;
    }
    if (def.proj.splash) { const sp = def.proj.splash; splash(point, sp.core || sp.r, sp.dmg, hit.kind === 'dummy' ? hit.dummy : null, player, def, 0); if (sp.kb) blast(point, sp.r, sp.kb); sfx.boom(sp.r > 2.5 ? 1 : 0.5); }
  },
  onExplode(kind, point, def, p) {
    if (kind === 'frag' && p && p.ghost) { sfx.at(point, () => sfx.boom(1), 70); const pd = point.distanceTo(me.pos); if (pd < def.radius * 2.5) fcam.shake(0.02 * (1 - pd / (def.radius * 2.5)), 0.3); return; }
    if (kind === 'frag') { sfx.at(point, () => sfx.boom(1), 70); splash(point, def.radius, def.dmg, null, (p && p.owner) || player, def); }
    if (kind === 'flash') { sfx.at(point, () => sfx.flashbang(), 60); flashPlayer(point, def.radius); }
    if (kind === 'smoke') sfx.at(point, () => sfx.smoke(), 50);
    if (kind === 'molotov' && p && !p.ghost && def.hit) { // the shattering bottle: flat impact damage to anyone within 1.6 m
      const att = p.owner || player, list = targetsFor(att); // enemies only: the thrower and teammates are never hurt
      for (const dm of list) { if (!dm.alive) continue; const c = chest(dm); if (c.distanceTo(point) < def.hitRadius) dealDamage(dm, def.hit, false, c, true, att, def); }
    }
    if (kind === 'molotov') { sfx.ignite && sfx.ignite(); if (p && !p.ghost) proj.fires[proj.fires.length - 1].owner = (p && p.owner) || player; else if (p && p.ghost) proj.fires[proj.fires.length - 1].ghost = true; }
    if (kind === 'pad') sfx.pad();
  },
  onBounce() { sfx.bounce(); },
  // boomerang axe: where it returns to, who it can hit, what a hit does, and when it is caught
  boomHome(p) { return p.ghost && net && net.remote ? chest(net.remote) : chest(player); },
  boomTargets(p) { return p.ghost ? [] : targetsFor(player).filter((dm) => dm.alive); },
  onBoomHit(p, dm, point) { dealDamage(dm, p.axe, false, point, false, player, p.def); sfx.meleeHit(p.def); },
  onBoomEnd(p) { if (!p.ghost) { ws.axeAway = 0; sfx.equip(); } },
  hitActor(p) { // a thrown molotov bursts on contact with an opponent too, not only on walls
    const att = p.owner || player;
    return targetsFor(att).some((dm) => dm.alive && dm !== att && Math.hypot(dm.pos.x - p.pos.x, dm.pos.z - p.pos.z) < 0.5 && p.pos.y > dm.pos.y && p.pos.y < dm.pos.y + 1.8);
  },
});

const LOADOUT_KEY = 'bdn_duels_loadout';
function savedLoadout() {
  let l = DEFAULT_LOADOUT.slice();
  // each slot is checked on its own: a pick that moved slots or became a hidden skin falls back to that slot's default
  try { const s = JSON.parse(localStorage.getItem(LOADOUT_KEY) || 'null'); if (Array.isArray(s) && s.length === 4) l = s.map(id => id === 'pulsar' ? 'xenogun' : id).map((id, i) => (WEAPONS[id] && WEAPONS[id].slot === SLOTS[i] && !WEAPONS[id].skin ? id : DEFAULT_LOADOUT[i])); } catch (e) {}
  // anything not unlocked yet falls back to the starter item for that slot
  return l.map((id, i) => (progress.has('w:' + id) ? id : DEFAULT_LOADOUT[i]));
}
let loadout = savedLoadout();

const ws = new WeaponSystem(loadout, {
  onShot({ def, dirs, slug, mark, dmgMul = 1 }) {
    input.rumble(Math.min(1, def.kick * 6), Math.min(1, def.kick * 9), 55);
    eyePos(_o);
    dirs = magnetize(dirs, _o, def);
    vm.muzzleView(_m); camera.localToWorld(_m);
    if (def.akimbo) { akimboSide = -akimboSide; _m.addScaledVector(new THREE.Vector3(Math.cos(input.yaw), 0, -Math.sin(input.yaw)), akimboSide < 0 ? -0.24 : 0); }
    vm.shot(); sfx.fire(def); fcam.shake(def.shake, 0.06); player.firedT = matchTime;
    if (!def.light || ws.shots % 3 === 0) nsend('shot', { w: def.id, o: v3(_o), d: dirs.slice(0, 3).map(v3) });
    if (def.id === 'longshot') setTimeout(sfx.bolt, 380);
    for (const b of bots) b.hear(me.pos, matchTime, settings.diff);
    const agg = new Map();
    dirs.forEach((dir, i) => {
      const hit = hitscan(_o, dir, def.range);
      const end = _o.clone().addScaledVector(dir, Math.min(hit ? hit.t : 120, 150));
      if (i < 4) impacts.tracer(_m, end);
      if (!hit) return;
      if (hit.kind === 'world') {
        if (hit.box && hit.box.barrier) return; // invisible lane wall: no bullet holes hanging in the air
        if (hit.box && hit.box.pkTarget && pk.live && inParkour()) pk.live.mech.shoot(hit.box.pkTarget); // parkour shoot-target
        if (hit.box && hit.box.brick) breakBrick(hit.box, (slug ? 90 : def.dmg) * dmgMul);
        if (def.light) { if (Math.random() < 0.3) impacts.puff(end, hit.normal, 0x7ff9ff, 1); return; }
        if (i < 5) impacts.hole(end, hit.normal); impacts.puff(end, hit.normal, undefined, dirs.length > 1 ? 2 : 6); if (i === 0) sfx.impact(); return;
      }
      const head = hit.part === 'head';
      const a = agg.get(hit.dummy) || { dmg: 0, head: false, point: end, n: 0 };
      a.n++;
      a.dmg += (slug ? 90 : def.dmg * falloff(def, hit.t)) * (head ? def.head : 1) * dmgMul;
      a.head = a.head || head;
      agg.set(hit.dummy, a);
      if (!def.light) impacts.puff(end, [-dir.x, -dir.y, -dir.z], 0xb03a2e, dirs.length > 1 ? 2 : 5);
    });
    for (const [dm, a] of agg) {
      dealDamage(dm, a.dmg, a.head, a.point, def.light && (ws.shots % 3 !== 0)); if (mark) { dm.mark(5); hud.toast('TARGET MARKED'); }
      if (def.chill && dm.alive && dm.chill) dm.chill(a.n * (def.chill.per ? Math.round(def.chill.per * 20) : 1), def.chill.time);
    }
    if (def.hybridBlade && agg.size) ws.queueMorph(true); // a shot that lands turns the Gunblade into a sword
  },
  onFreeze({ def, ammo, frac }) {
    eyePos(_o);
    const dir = magnetize([lookDir()], _o, def)[0];
    shootP(def, _o.clone().addScaledVector(dir, 0.5), dir, { frost: frac, ammo });
    vm.shot(); sfx.fire(def); fcam.shake(0.012, 0.1);
  },
  canHeal() { return player.hp < player.maxHp; },
  onChannel({ def, quick }) { sfx.equip(); hud.toast(quick ? 'QUICK HEAL' : 'HEALING… HOLD FIRE'); },
  onChannelEnd(done) { if (!done) hud.toast('HEAL CANCELLED'); },
  onUse({ def, kind }) {
    if (kind === 'full' || kind === 'quick') {
      const hp = kind === 'full' ? def.full.hp : def.quickHeal.hp;
      player.hp = Math.min(player.maxHp, player.hp + hp); sfx.heal(); hud.toast(`+${hp} HP`);
    } else if (kind === 'horn') hornBlast(def);
  },
  onMorph(nd) { sfx.equip(); hud.toast(nd.kind === 'melee' ? 'BLADE' : 'RIFLE'); },
  onFireFx(def) { vm.shot(); sfx.fire(def); },
  onAbilityDenied() { sfx.dry(); },
  onAbility({ def, a }) { useAbility(def, a); },
  canAbility(def, a) { if (isSD()) return false; /* Sniper Deathmatch: just the sniper and the knife */ return !inParkour() || pkUseCharge(a.key); },
  onAbilityHit({ def, a }) { abilityHit(def, a); },
  onProjectile({ def, dir }) {
    eyePos(_o);
    dir = magnetize([dir], _o, def)[0];
    // launched from the eye line so it flies where the crosshair points
    let vis;
    if (def.proj && def.proj.model === 'flash') { // a thrown dagger's flash is drawn coming out of the throwing hand (right, then left) and merges into the true path
      const side = (flashSide = -flashSide);
      vis = new THREE.Vector3(side * 0.2, -0.17, 0).applyQuaternion(camera.quaternion);
    }
    const sk = def.proj && def.proj.orb ? skinOf(def.id, settings.skins) : null; // a Xenogun skin's orb colour
    shootP(def, _o.clone().addScaledVector(dir, 0.5), dir, { ...(vis ? { vis } : {}), ...(sk && sk.orb ? { color: sk.orb } : {}) });
    vm.shot(); sfx.fire(def); fcam.shake(def.shake, 0.06);
  },
  onPump() { sfx.pump(); },
  onInspect() { sfx.inspect(); },
  inspectFor(d) { const s = skinOf(d.id, settings.skins); return s && s.inspect; }, // a knife skin's own inspect
  onSwing(def) { sfx.swing(def); nsend('swing', { w: def.id }); vm.skinStab = predictBackstab(def); },
  onMelee({ def, dmg, reach }) { meleeHit(def, dmg || def.dmg, { reach }); },
  onThrow({ def, fuseLeft }) {
    eyePos(_o);
    const dir = lookDir();
    const v = dir.clone().multiplyScalar(def.throwSpeed).add(new THREE.Vector3(0, 2.5, 0)).addScaledVector(me.vel, 0.4);
    throwP(def, _o.clone().addScaledVector(dir, 0.45).add(new THREE.Vector3(0, -0.12, 0)), v, fuseLeft);
    sfx.toss();
  },
  onPin() { sfx.pin(); },
  onEquip() { sfx.equip(); },
  onDry() { sfx.dry(); },
  onItemGone(def) { hud.toast(def.kind === 'util' ? `OUT OF ${wname(def).toUpperCase()}` : `${wname(def).toUpperCase()} EMPTY`); sfx.dry(); },
  onReloadStep(step, d) { if (d && d.proj && d.proj.orb) { sfx.recharge(step); return; } step === 'shell' ? sfx.shell() : step === 'out' ? sfx.magOut() : sfx.magIn(); },
});
const stats = { kills: 0 };
const debug = { ads: false, strafe: false }; // automation-only overrides (window.BDN.debug)

initFinishers(scene, camera);
// equipped cosmetics must be unlocked (e.g. after a progress reset)
for (const [k, pre, def] of [['finisher', 'fin', 'shatter'], ['wrap', 'wrap', 'none'], ['color', 'color', 'graphite'], ['hat', 'hat', 'none']]) if (!progress.has(pre + ':' + settings[k])) settings[k] = def;
if (!WRAPS[settings.wrap]) settings.wrap = 'none'; // (a wrap that was retired)
if (!settings.skins || typeof settings.skins !== 'object') settings.skins = {};
// Keep existing model selections. Retired recolours fall back to the base model.
if (settings.skins.xenogun === 'solar') settings.skins.xenogun = 'singularity';
delete settings.skins.pulsar;
for (const w in settings.skins) if (!SKINS[w] || !SKINS[w][settings.skins[w]] || !progress.has('skin:' + settings.skins[w])) delete settings.skins[w];
function applyCosmetics() {
  vm.setCosmetics({ wrap: settings.wrap, cuff: COLORS[settings.color].hex, skins: { ...settings.skins } });
  setSoldierLook(playerSoldier, { color: COLORS[settings.color].hex, hat: settings.hat });
  applySettings();
}
vm.scene.environment = envMap;
vm.scene.environmentIntensity = 0.7;


// ---------- keybinds: every action can be rebound (2 keys each), saved in this browser
let listening = null; // { action, index, el }
function renderBinds() {
  $('bindList').innerHTML = `<div class="brow bh"><span></span><span>Key</span><span>Alt key</span><span>Controller</span></div>` + Object.keys(BIND_LABELS).map((a) => `<div class="brow"><span>${BIND_LABELS[a]}</span>${[0, 1].map((i) => {
    const c = BINDS[a][i]; return `<button data-a="${a}" data-i="${i}" class="${c ? '' : 'empty'}">${c ? keyName(c) : '—'}</button>`; }).join('')}${['forward', 'back', 'left', 'right'].includes(a) ? '<button class="empty" disabled>Left stick</button>' : `<button data-a="${a}" data-i="2" data-pad="1" class="${PAD_BINDS[a] && PAD_BINDS[a][0] ? '' : 'empty'}">${PAD_BINDS[a] && PAD_BINDS[a].length ? PAD_BINDS[a].map(keyName).join(' / ') : '—'}</button>`}</div>`).join('');
  $('bindList').querySelectorAll('button').forEach((b) => b.onclick = (e) => {
    e.stopPropagation();
    if (listening) listening.el.classList.remove('listen');
    listening = { action: b.dataset.a, index: +b.dataset.i, el: b, pad: !!b.dataset.pad };
    b.classList.add('listen'); b.textContent = b.dataset.pad ? 'Press a button…' : 'Press…';
  });
}
function captureBind(code) {
  if (!listening) return false;
  const { action, index, pad } = listening;
  if (pad && code !== 'Escape' && code !== 'Backspace' && !code.startsWith('GP_')) return true; // controller column wants a pad button
  if (!pad && code.startsWith('GP_')) return true;
  listening = null;
  if (pad) { if (code !== 'Escape') setPadBind(action, code === 'Backspace' ? null : code); sfx.ui(); renderBinds(); return true; }
  if (code === 'Escape') { renderBinds(); return true; }
  setBind(action, Math.min(index, BINDS[action].length), code === 'Backspace' ? null : code);
  sfx.ui(); renderBinds(); return true;
}
addEventListener('keydown', (e) => { if (listening) { e.preventDefault(); e.stopPropagation(); captureBind(e.code); } }, true);
addEventListener('mousedown', (e) => { if (listening && !e.target.closest('#bindList button')) { e.preventDefault(); captureBind('Mouse' + e.button); } }, true);
addEventListener('wheel', (e) => { if (listening) captureBind(e.deltaY < 0 ? 'WheelUp' : 'WheelDown'); }, { capture: true, passive: true });
$('bReset').onclick = () => { resetBinds(); sfx.ui(); renderBinds(); };
renderBinds();

// ---------- lobby: loadout with rendered weapon images
const gridTT = new Turntable(280, 150), detailTT = new Turntable(520, 260);
const THUMBS = renderThumbs(Object.values(WEAPONS));
hud.thumbs = THUMBS;
const wname = (d) => weaponName(d, settings.skins); // your weapon's name, with your skin's name if it wears one
hud.nameOf = wname;
// Blender models stream in after boot: refresh thumbnails, the viewmodel and the lobby when ready
preloadModels().then(() => {
  Object.assign(THUMBS, renderThumbs(Object.values(WEAPONS)));
  vm.cosKey = null; applyCosmetics();
  if (typeof renderLobby === 'function') renderLobby();
  hud.slotKey = null;
});
const SLOT_NAMES = ['Primary', 'Secondary', 'Melee', 'Utility'];
// Your loadout is fixed once a real match (not the practice range) has started: no swapping to refill ammo or reset cooldowns.
const loadoutLocked = () => !!(match && !match.mode.range && match.state !== 'over');
const KIND_NAMES = { auto: 'Automatic', semi: 'Semi-auto', burst: 'Burst', pump: 'Pump-action', spin: 'Heavy', proj: 'Projectile', melee: 'Melee', util: 'Throwable' };
let pickSlot = 0, hoverId = null;
const pct = (v) => Math.round(Math.max(0.04, Math.min(1, v)) * 100);
function statsOf(w) {
  if (w.kind === 'melee') return [['Damage', w.dmg / 75, w.dmg], ['Speed', 0.32 / w.swing, (1 / w.swing).toFixed(1) + '/s'], ['Reach', w.range / 3, w.range + ' m']];
  if (w.kind === 'util') return [['Charges', w.charges / 2, w.charges], ['Recharge', isFinite(w.recharge) ? 8 / w.recharge : 0, isFinite(w.recharge) ? w.recharge + ' s' : 'none']];
  const shot = w.dmg * (w.pellets || 1);
  const rps = 1 / w.rate;
  return [['Damage', shot / 120, Math.round(shot)], ['Fire rate', Math.min(1, rps / 15), rps.toFixed(1) + '/s'], ['Range', (w.falloff[1] || 60) / 80, w.falloff[1] + ' m'], ['Mobility', w.moveMul || 1, Math.round((w.moveMul || 1) * 100) + '%'], ['Magazine', Math.min(1, w.mag / 40), w.mag]];
}
const lockTag = (id) => (progress.has(id) ? '' : `<span class="lock">${icon('lock', { size: 12, stroke: 2.5 })} LV ${progress.levelFor(id)}</span>`);
function renderModes() {
  renderHomeModes($('lmodes'), MODES, settings.mode);
  renderHomeSelection(MODES[settings.mode], import.meta.env.BASE_URL);
  if (!$('ldiff').children.length) $('ldiff').innerHTML = ['easy', 'normal', 'hard'].map((d) => `<button data-d="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('');
  $('ldiff').querySelectorAll('button').forEach((b) => { const on = settings.diff === b.dataset.d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  $('lmodes').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.mode = b.dataset.m; applySettings(); sfx.ui(); renderModes(); });
  $('ldiff').querySelectorAll('button').forEach((b) => b.onclick = () => { settings.diff = b.dataset.d; applySettings(); sfx.ui(); renderModes(); });
  const rng = MODES[settings.mode].range, onl = MODES[settings.mode].online;
  const labPlay = lab && rng; // in the lab, Practice Range means "enter the lab"; any other pick plays normally
  $('play').querySelector('span').textContent = labPlay ? 'Enter Ledge Lab' : 'Play';
  $('play').setAttribute('aria-label', labPlay ? 'Enter Ledge Lab' : 'Play ' + MODES[settings.mode].name);
  $('ldiffBox').classList.toggle('hidden', !!rng || !!onl || !!MODES[settings.mode].parkour);
  // 1v1s and parties don't pick a map here: everyone votes on it once they're in. Bigger bot modes use the slider.
  const pty = !!MODES[settings.mode].party;
  $('mapBlock').classList.toggle('off', !!rng || !!onl || pty || settings.mode === 'duel');
  $('joinBtn').classList.toggle('hidden', !pty); // parties: Play (find or make one) or Join (with a code)
  $('pkBlock').classList.toggle('off', !MODES[settings.mode].parkour);
  if (MODES[settings.mode].parkour) renderPk();
  layoutMaps();
}
// the parkour level picker: every level you've reached, the next one to beat highlighted
function renderPk() {
  const S = pk.save, cur = Math.min(S.cur, S.unlocked);
  $('pkGrid').innerHTML = Array.from({ length: PARKOUR_COUNT }, (_, i) => { const n = i + 1; return `<button data-n="${n}" class="${S.best[n] ? 'done' : ''} ${n === cur ? 'cur' : ''}" ${n > S.unlocked ? 'disabled' : ''} title="${n <= S.unlocked ? levelName(n) : 'Locked'}">${n}</button>`; }).join('');
  const curB = $('pkGrid').querySelector('.cur'); if (curB) $('pkGrid').scrollTop = curB.offsetTop - $('pkGrid').offsetTop - 34; // 500 levels: open the list at yours
  const cleared = Object.keys(S.best).length;
  $('pkInfo').textContent = `Level ${cur}: ${levelName(cur)} · ${cleared} / ${PARKOUR_COUNT} cleared${S.best[cur] ? ' · best ' + fmtTime(S.best[cur]) : ''}`;
  $('pkGrid').querySelectorAll('button').forEach((b) => b.onclick = () => { S.cur = +b.dataset.n; savePk(); sfx.ui(); renderPk(); });
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const mapShot = (id) => `${import.meta.env.BASE_URL}maps/${id}-shot.webp`;

// ---- map slider: an endless carousel. The picked map sits in the middle on a 1:1 preview (45 degree view), the
// outermost two are half faded, and every move sweeps a highlight across with a horizontal motion blur.
const mapItems = () => [{ id: 'random', name: 'Random' }, ...Object.values(MAPS).map((m) => ({ id: m.id, name: m.name }))];
const mapImg = (id) => `${import.meta.env.BASE_URL}maps/${id}.webp`;
let mapBuilt = false, mapDrag = null;
function buildMaps() {
  const items = mapItems();
  $('mapTrack').innerHTML = items.map((it, i) => {
    const img = it.id === 'random' ? `<span class="mc-img mc-rand">${['arena', 'crateyard', 'warehouse', 'courtyard'].map((k) => `<img src="${mapImg(k)}" alt="" draggable="false">`).join('')}<b>${icon('dices', { size: 54, stroke: 1.8 })}</b></span>` : `<span class="mc-img"><img src="${mapImg(it.id)}" alt="" draggable="false"></span>`;
    return `<button class="mc-card" data-i="${i}" data-id="${it.id}" aria-label="${it.name}">${img}<span class="mc-cap">${it.name}</span></button>`;
  }).join('');
  $('mapTrack').querySelectorAll('.mc-card').forEach((c) => c.onclick = () => { if (mapDrag && mapDrag.moved) return; stepMaps(wrapDelta(+c.dataset.i, mapIndex(), items.length)); });
  $('mapPrev').innerHTML = icon('chevron-left', { size: 26, stroke: 2.6 }); $('mapNext').innerHTML = icon('chevron-right', { size: 26, stroke: 2.6 });
  $('mapPrev').onclick = () => stepMaps(-1);
  $('mapNext').onclick = () => stepMaps(1);
  // drag / swipe sideways, or scroll sideways over the slider
  const view = $('mapView');
  view.onpointerdown = (e) => { mapDrag = { x: e.clientX, acc: 0, moved: false }; view.setPointerCapture(e.pointerId); };
  view.onpointermove = (e) => { if (!mapDrag) return; mapDrag.acc += e.clientX - mapDrag.x; mapDrag.x = e.clientX; if (Math.abs(mapDrag.acc) > 6) mapDrag.moved = true; while (Math.abs(mapDrag.acc) > 78) { const s = mapDrag.acc < 0 ? 1 : -1; mapDrag.acc += 78 * -s; stepMaps(s); } };
  view.onpointerup = view.onpointercancel = () => { setTimeout(() => { mapDrag = null; }, 0); };
  let wheelAcc = 0;
  view.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); wheelAcc += e.deltaX; if (Math.abs(wheelAcc) > 70) { stepMaps(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; } }, { passive: false });
  addEventListener('keydown', (e) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (!$('tab-home').classList.contains('on') || $('mapBlock').classList.contains('off') || $('mapCar').classList.contains('hidden') || $('mapBlock').offsetParent === null) return;
    stepMaps(e.key === 'ArrowRight' ? 1 : -1);
  });
  mapBuilt = true;
}
const mapIndex = () => Math.max(0, mapItems().findIndex((m) => m.id === settings.map));
const wrapDelta = (i, sel, n) => { let d = ((i - sel) % n + n) % n; if (d > n / 2) d -= n; return d; };
const MAP_SCALE = [1.16, 0.9, 0.72, 0.6], MAP_FADE = [1, 0.9, 0.5, 0]; // by distance from the middle: outermost two are half faded
function layoutMaps() {
  if (!mapBuilt) buildMaps();
  const items = mapItems(), n = items.length, sel = mapIndex();
  $('mapTrack').querySelectorAll('.mc-card').forEach((c, i) => {
    const d = wrapDelta(i, sel, n), a = Math.min(3, Math.abs(d));
    c.style.setProperty('--d', d); c.style.setProperty('--s', MAP_SCALE[a]); c.style.setProperty('--o', MAP_FADE[a]); c.style.setProperty('--z', 10 - a);
    c.dataset.a = a; c.classList.toggle('on', d === 0); c.tabIndex = a < 3 ? 0 : -1;
  });
}
function stepMaps(delta) {
  if (!delta) return;
  const items = mapItems(), n = items.length;
  settings.map = items[((mapIndex() + delta) % n + n) % n].id;
  applySettings(); sfx.ui(); layoutMaps(); mapSweepFx(Math.sign(delta), Math.abs(delta));
}
let mapFx = null;
function mapSweepFx(dir, steps) {
  const track = $('mapTrack'), std = $('mcBlurStd'), peak = Math.min(5, 2 + (steps - 1));
  $('mapSweep').animate([{ transform: `translateX(${dir > 0 ? 160 : -160}%) skewX(-18deg)`, opacity: 0 }, { opacity: 0.5, offset: 0.4 }, { transform: `translateX(${dir > 0 ? -160 : 160}%) skewX(-18deg)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)' });
  const run = mapFx = { t0: performance.now() }; // a newer move takes over the blur
  track.style.filter = 'url(#mcBlur)';
  const tick = (t) => {
    if (run !== mapFx) return;
    const k = Math.min(1, (t - run.t0) / 480);
    std.setAttribute('stdDeviation', `${(peak * Math.sin(Math.PI * k)).toFixed(2)} 0`);
    if (k < 1) requestAnimationFrame(tick); else { track.style.filter = ''; std.setAttribute('stdDeviation', '0 0'); }
  };
  requestAnimationFrame(tick);
}
function renderLobby() {
  $('lslots').innerHTML = SLOTS.map((s, i) => { const w = WEAPONS[loadout[i]]; return `<button class="lslot ${i === pickSlot ? 'on' : ''}" data-i="${i}"><div class="k">${i + 1} · ${SLOT_NAMES[i]}</div><img src="${THUMBS[w.id]}" alt=""><b>${wname(w)}</b></button>`; }).join('')
    + `<button class="lslot fin ${pickSlot === 4 ? 'on' : ''}" data-i="4"><div class="k">Finisher</div><img class="finimg" src="${finImg(settings.finisher)}" alt=""><b>${FINISHERS[settings.finisher].name}</b></button>`;
  if (pickSlot === 4) {
    $('ptitle').textContent = 'Choose Finisher · plays on the last kill of a round';
    $('lgrid').innerHTML = Object.entries(FINISHERS).map(([id, f]) => `<button class="wcard fcard ${settings.finisher === id ? 'on' : ''} ${progress.has('fin:' + id) ? '' : 'locked'}" data-f="${id}"><img class="finimg" src="${finImg(id)}" alt=""><b>${f.name}</b><small>${f.desc}</small>${lockTag('fin:' + id)}</button>`).join('');
    $('ldetail').innerHTML = `<img class="finimg big" src="${finImg(settings.finisher)}" alt=""><div class="type">Finisher</div><h2>${FINISHERS[settings.finisher].name}</h2><p>${FINISHERS[settings.finisher].desc}</p><p class="muted">Plays on the final elimination of each round, and on every elimination in Free-for-All and the Practice Range.</p>`;
    $('lslots').querySelectorAll('.lslot').forEach((b) => b.onclick = () => { pickSlot = +b.dataset.i; hoverId = null; sfx.ui(); renderLobby(); });
    $('lgrid').querySelectorAll('.fcard').forEach((b) => b.onclick = () => { if (!progress.has('fin:' + b.dataset.f)) { sfx.dry(); return; } settings.finisher = b.dataset.f; applySettings(); sfx.ui(); renderLobby(); });
    return;
  }
  $('ptitle').textContent = `Choose ${SLOT_NAMES[pickSlot]}`;
  $('lgrid').innerHTML = byslot(SLOTS[pickSlot]).map((w) => `<button class="wcard ${loadout[pickSlot] === w.id ? 'on' : ''} ${progress.has('w:' + w.id) ? '' : 'locked'}" data-id="${w.id}"><canvas class="tt" width="280" height="150"></canvas><b>${wname(w)}</b><small>${KIND_NAMES[w.kind]}${w.ability ? ' · ' + w.ability.name : ''}</small>${lockTag('w:' + w.id)}</button>`).join('');
  // every weapon card is a live model, turning slowly
  gridTT.set([...$('lgrid').querySelectorAll('.wcard')].map((b) => ({ canvas: b.querySelector('canvas'), def: WEAPONS[b.dataset.id], cos: { wrap: settings.wrap, skins: settings.skins } })));
  if (!input.active) gridTT.start();
  renderDetail(hoverId || loadout[pickSlot]);
  $('lslots').querySelectorAll('.lslot').forEach((b) => b.onclick = () => { pickSlot = +b.dataset.i; hoverId = null; sfx.ui(); renderLobby(); });
  $('lgrid').querySelectorAll('.wcard').forEach((b) => {
    b.onclick = () => { if (!progress.has('w:' + b.dataset.id)) { sfx.dry(); return; }
      if (loadoutLocked()) { sfx.dry(); hud.toast('LOADOUT LOCKED DURING A MATCH'); return; } // swapping mid-match would refill ammo (molotov spam)
      loadout[pickSlot] = b.dataset.id; try { localStorage.setItem(LOADOUT_KEY, JSON.stringify(loadout)); } catch (e) {} if (!inParkour()) ws.setLoadout(loadout); sfx.ui(); renderLobby(); };
    b.onmouseenter = () => { hoverId = b.dataset.id; renderDetail(hoverId); };
    b.onmouseleave = () => { hoverId = null; renderDetail(loadout[pickSlot]); };
  });
}
function renderDetail(id) {
  const w = WEAPONS[id];
  $('ldetail').innerHTML = `<canvas class="tt big" width="520" height="260"></canvas><div class="type">${SLOT_NAMES[SLOTS.indexOf(w.slot)]} · ${KIND_NAMES[w.kind]}</div><h2>${wname(w)}</h2><p>${w.desc}</p>
    ${statsOf(w).map(([n, v, t]) => `<div class="stat"><span>${n}</span><i><u style="width:${pct(v)}%"></u></i><em>${t}</em></div>`).join('')}
    ${w.ability ? `<div class="abilitybox"><div class="t">${w.ability.name}<span>${w.ability.passive ? 'Passive' : 'E · ' + w.ability.cd + 's'}</span></div><p>${w.ability.desc}</p></div>` : ''}`;
  detailTT.set([{ canvas: $('ldetail').querySelector('canvas'), def: w, cos: { wrap: settings.wrap, skins: settings.skins } }]);
  if (!input.active) detailTT.start();
}
document.querySelectorAll('#ltabs button').forEach((b) => b.onclick = () => {
  if (b.dataset.tab === 'locker') renderLocker(); else turntable.stop();
  if (b.dataset.tab === 'loadout') { renderLobby(); gridTT.start(); detailTT.start(); } else { gridTT.stop(); detailTT.stop(); }
  document.querySelectorAll('#ltabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.ltab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab));
});
// ---------- level bar + Locker tab
function renderLevel() {
  const need = xpToNext(progress.level);
  $('lvl').innerHTML = `<b>LV ${progress.level}</b><i><u style="width:${progress.level >= MAX_LEVEL ? 100 : (progress.xp / need) * 100}%"></u></i><small>${progress.level >= MAX_LEVEL ? 'MAX' : progress.xp + ' / ' + need + ' XP'}</small>`;
}
const turntable = new HoverPreview();
function renderLocker() {
  const sec = (title, kind, items, cur, img, wpn = '') => `<div class="lsec"><div class="lph">${title}</div><div class="lgrid small">${Object.entries(items).map(([k, it]) => {
    const id = kind + ':' + k, ok = progress.has(id);
    const vis = img ? `<canvas class="sw" width="256" height="256" data-tt="${id}"${wpn ? ` data-w="${wpn}"` : ''}></canvas>` : kind === 'color' ? `<div class="swatch" style="background:#${it.hex.toString(16).padStart(6, '0')}"></div>` : `<div class="ficon">${icon({ none: 'ban', beanie: 'snowflake', cap: 'hard-hat', headset: 'headphones', bucket: 'sun', crown: 'crown', halo: 'circle-dashed' }[k], { size: 34, stroke: 1.8 })}</div>`;
    return `<button class="wcard ${cur === k ? 'on' : ''} ${ok ? '' : 'locked'}" data-kind="${kind}" data-k="${k}"${wpn ? ` data-w="${wpn}"` : ''}>${vis}<b>${it.name}</b>${it.desc && kind !== 'skin' ? `<small>${it.desc}</small>` : ''}${lockTag(id)}</button>`; // skin cards: model + name only
  }).join('')}</div></div>`;
  $('tab-locker').innerHTML = sec('Wrap', 'wrap', WRAPS, settings.wrap, true) + sec('Knife skin', 'skin', SKINS.knife, settings.skins.knife || 'none', true, 'knife')
    + sec('Katana skin', 'skin', SKINS.katana, settings.skins.katana || 'none', true, 'katana')
    + sec('Scythe skin', 'skin', SKINS.scythe, settings.skins.scythe || 'none', true, 'scythe')
    + sec('Battle Axe skin', 'skin', SKINS.axe, settings.skins.axe || 'none', true, 'axe')
    + sec('Xenogun skin', 'skin', SKINS.xenogun, settings.skins.xenogun || 'none', true, 'xenogun')
    + sec('Avatar color', 'color', COLORS, settings.color, false) + sec('Headwear', 'hat', HATS, settings.hat, false)
    + `<div class="lsec"><div class="lph">Level track</div><div class="track">${Object.entries(UNLOCKS).map(([l, id]) => { const nm = (x) => { const r = rewardInfo(x); return r.kind === 'w' ? WEAPONS[r.key].name : r.kind === 'fin' ? FINISHERS[r.key].name : r.name; }; return `<div class="ti ${progress.level >= +l ? 'got' : ''}"><b>${l}</b><span>${nm(id)}${BONUS[l] ? ' + ' + nm(BONUS[l]) : ''}${BONUS2[l] ? ' + ' + nm(BONUS2[l]) : ''}</span></div>`; }).join('')}</div></div>`;
  // every wrap card shows a live swatch sheet; hovering spins weapons wearing it
  turntable.set([...$('tab-locker').querySelectorAll('canvas.sw')].map((cv) => {
    const [kind, k] = cv.dataset.tt.split(':');
    return { canvas: cv, kind, key: k, weapon: cv.dataset.w };
  }));
  turntable.start();
  $('tab-locker').querySelectorAll('.wcard').forEach((b) => b.onclick = () => {
    const kind = b.dataset.kind, k = b.dataset.k;
    if (!progress.has(kind + ':' + k)) { sfx.dry(); return; }
    if (kind === 'skin') settings.skins = { ...settings.skins, [b.dataset.w]: k };
    else settings[{ wrap: 'wrap', color: 'color', hat: 'hat' }[kind]] = k;
    applyCosmetics(); sfx.ui(); renderLocker();
  });
}
// sandbox switch for testing everything without grinding
$('sUnlock').checked = progress.unlockAll;
$('sUnlock').onchange = () => { progress.unlockAll = $('sUnlock').checked; progress.save(); loadout = savedLoadout(); if (!loadoutLocked() && !inParkour()) ws.setLoadout(loadout); renderLobby(); renderLocker(); };
renderLevel();
applyCosmetics();
// ---------- daily challenges and the tutorial
function daily(id, n = 1) {
  const c = dailyBump(id, n);
  if (!c) return;
  const ups = progress.add(c.xp);
  renderLevel(); renderDaily();
  hud.toast(`CHALLENGE DONE · +${c.xp} XP`); sfx.unlock();
  if (ups.length) { hud.toast(`LEVEL ${progress.level}`); renderLobby(); }
}
function dailyKill(head, weapon) { daily('kills'); if (head) daily('heads'); if (weapon && weapon.slot === 'melee') daily('melee'); }
function renderDaily() {
  $('dailyList').innerHTML = dailyList().map((c) => `<div class="home-challenge ${c.have >= c.goal ? 'done' : ''}"><b>${c.text}</b><progress max="${c.goal}" value="${Math.min(c.have, c.goal)}" aria-label="${c.text}"></progress><div class="home-challenge-meta"><span>${c.have >= c.goal ? 'Done' : `${c.have} / ${c.goal}`}</span><span class="xp">+${c.xp} XP</span></div></div>`).join('');
}
const TUT_KEY = 'bdn_duels_tutorial'; // 'done' or 'skipped'
const tutState = () => { try { return localStorage.getItem(TUT_KEY); } catch (e) { return null; } };
const setTutState = (v) => { try { localStorage.setItem(TUT_KEY, v); } catch (e) {} };
function renderTutorialCard() {
  const fresh = !tutState() && !progress.total;
  $('tutBox').classList.toggle('new', fresh);
  $('tutText').textContent = fresh ? 'New here? Learn the moves in a short course.' : 'Practise the moves: slide jump, double jump, zipline.';
  $('tutSkip').classList.toggle('hidden', !fresh);
}
function startTutorial() {
  setTutState(tutState() || 'skipped');
  start.classList.add('hidden');
  startMatch('parkour');
  pkLoad(buildTutorial());
  input.lock();
}
function tutorialDone() {
  pk.done = true;
  const first = tutState() !== 'done';
  setTutState('done');
  if (first) { progress.add(500); renderLevel(); }
  sfx.roundWin(); hud.big('TUTORIAL DONE', first ? '+500 XP' : 'NICE');
  const lvl = pk.lvl;
  setTimeout(() => { if (pk.lvl !== lvl) return; document.exitPointerLock && document.exitPointerLock(); leaveToLobby(); renderTutorialCard(); }, 2200);
}

renderLobby();
renderModes();
renderDaily(); renderTutorialCard();
// the challenge counts are redrawn whenever the lobby comes back
new MutationObserver(() => { if (!start.classList.contains('hidden')) renderDaily(); }).observe(start, { attributes: true, attributeFilter: ['class'] });
$('tutBtn').onclick = () => { sfx.ui(); startTutorial(); };
$('tutSkip').onclick = () => { sfx.ui(); setTutState('skipped'); renderTutorialCard(); };

// ---------- matches (offline, vs bots)

function botShoot(bot, dirs) {
  const def = bot.def, o = bot.eye(); bot.firedT = matchTime; if (bot.soldier) soldierShot(bot.soldier);
  const f = new THREE.Vector3(-Math.sin(bot.yaw), 0, -Math.cos(bot.yaw)), r = new THREE.Vector3(Math.cos(bot.yaw), 0, -Math.sin(bot.yaw));
  const muzzle = o.clone().addScaledVector(f, 0.7).addScaledVector(r, 0.18).add(new THREE.Vector3(0, -0.2, 0));
  const agg = new Map();
  dirs.forEach((dir, i) => {
    const hit = hitscan(o, dir, def.range, bot);
    const end = o.clone().addScaledVector(dir, Math.min(hit ? hit.t : 120, 150));
    if (i < 3) impacts.tracer(muzzle, end, 0xffe2a8);
    if (!hit) return;
    if (hit.kind === 'world') { if (i < 3) impacts.hole(end, hit.normal); impacts.puff(end, hit.normal, undefined, 2); return; }
    const head = hit.part === 'head';
    const a = agg.get(hit.dummy) || { dmg: 0, head: false, point: end };
    a.dmg += def.dmg * (head ? def.head : 1) * falloff(def, hit.t);
    a.head = a.head || head;
    agg.set(hit.dummy, a);
  });
  bot.shots = (bot.shots || 0) + 1; if (agg.has(player)) bot.hits = (bot.hits || 0) + 1; // stats for tuning
  for (const [t, a] of agg) dealDamage(t, a.dmg, a.head, a.point, true, bot, def);
  if (net && net.party && net.host) nsend('shot', { w: def.id, o: v3(o), d: dirs.slice(0, 3).map(v3), by: bot.netId });
  for (const b of bots) if (b !== bot && (match.mode.ffa || b.team !== bot.team)) b.hear(bot.pos, matchTime, settings.diff);
  const dist = bot.pos.distanceTo(me.pos);
  sfx.at(muzzle, () => sfx.enemyFire(def, Math.max(0, 1 - dist / 55) * 0.8, dist));
}
function botFrag(bot, target) {
  const o = bot.eye(), d = Math.hypot(target.x - o.x, target.z - o.z), speed = 13, t = d / speed, g = 18;
  const v = new THREE.Vector3((target.x - o.x) / t, ((target.y + 0.2) - o.y + 0.5 * g * t * t) / t, (target.z - o.z) / t);
  proj.throw(WEAPONS.frag, o, v, Math.max(0.8, 2.3 - t), { owner: bot });
  sfx.at(o, () => sfx.toss(), 30);
}
const botCtx = {
  diff: 'normal', nav, time: 0, live: false,
  // is there ground under (x,z) close below y? only matters on maps with chasms
  get chasm() { return !!map.noGround; },
  safe: (x, y, z) => {
    if (!map.noGround) return true;
    for (const b of world.boxes) if (x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2] && b.max[1] <= y + 1.1 && b.max[1] >= y - (map.safeDrop || 3)) return true; // (a ledge a jump clears counts)
    return false;
  },
  enemies: (b) => match.enemiesOf(b),
  // Sniper Deathmatch: bots mostly fight each other; a person only comes first when no bot is near as close
  weigh: (b, e) => (isSD() && (e.isPlayer || (e.isRemote && !e.isBot)) ? 2 : 1),
  los: (a, b) => clearLine(a, b) && !proj.smokeBlocks(a, b),
  shoot: botShoot, throwFrag: botFrag, melee: (b, t, def) => botMelee(b, t, def), objective: (b) => botObjective(b),
  onDot: (b, n) => dealDamage(b, n, false, chest(b), true, player, WEAPONS.signal),
  onFell: (b) => { botCtx.falls = (botCtx.falls || 0) + 1; (botCtx.fallLog = botCtx.fallLog || []).push({ at: b.lastGround && b.lastGround.toArray().map((n) => +n.toFixed(1)), vis: b.visible, path: !!(b.path && b.path.length), dashOrKnock: b.mover.dashT > 0 }); onKilled(b, null, null, false); },
};

function respawnActor(a, sp) {
  if (a === player) {
    me.spawn(sp.x, (sp.y || 0) + 0.01, sp.z); input.yaw = sp.yaw; input.pitch = 0;
    player.maxHp = isSD() ? SD_HP : 150; player.hp = player.maxHp; player.alive = true; player.burnT = 0;
    ws.setLoadout(isSD() ? SD_LOADOUT : loadout); vm.hidden = false; killcam.stop(); spectate = null; hud.killcam(null);
  } else { if (isSD()) a.maxHp = SD_HP; a.spawn(sp.x, sp.z, sp.yaw, sp.y || 0); }
}

function clearMatch() {
  flowToken++; loading.cancel(); pickScreen.stop(); document.body.classList.remove('flow'); flowActive = false;
  leaveOnline();
  for (const b of bots) scene.remove(b.model);
  hud.intermission(null); $('pause').classList.add('hidden'); if (breakPick) closeBreakPick();
  bots = []; match = null; spectate = null; killcam.stop(); killcam.frames.length = 0; hud.killcam(null); hud.round(null);
  sdCleanup();
  for (const s of [...shields]) { s.t = 0; } updateShields(0);
  bricks.clear();
}

function startMatch(modeId, { defer = false } = {}) {
  clearMatch();
  const sdMode = !!MODES[modeId].sniper;
  sniperRules(sdMode); // Sniper Deathmatch weapon numbers (Longshot 100 / 300, 0.5 s; Knife 50 / 100)
  player.maxHp = sdMode ? SD_HP : 150;
  matchXP = { kills: 0, heads: 0, rounds: 0 };
  player.kills = 0; player.deaths = 0; player.dmgDealt = 0;
  botCtx.diff = settings.diff;
  const range = !!MODES[modeId].range;
  ws.cdCap = range ? 1 : Infinity; // Practice Range: every ability and utility is ready again within 1 s
  godMode = range; // Practice Range: you can't die
  // the range always uses Crate Yard (that's where the mannequins live); matches use the picked map
  const ids = Object.keys(MAPS), pkMode = !!MODES[modeId].parkour;
  loadMap(pkMode ? parkourLevel(Math.min(pk.save.cur, pk.save.unlocked)) : range ? 'crateyard' : settings.map === 'random' ? ids[Math.floor(Math.random() * ids.length)] : settings.map);
  for (const d of dummies) { d.model.visible = range && !pkMode; d.alive = range && !pkMode; d.hp = d.maxHp; d.bar.draw(1); }
  if (!pkMode) { pk.lvl = null; pk.live = null; pkPickups(null); pkHud(); }
  // parkour is forgiving: catch a platform's edge with your feet up to 0.6 m under its top and you're lifted on
  if (!lab) { me.ledgeSnap = pkMode; me.ledgeForgive = pkMode ? 0.6 : MOVE.ledgeForgive; }
  match = new Match(modeId, {
    map, player,
    makeBot: (team, colorIdx) => { const b = new Bot(scene, world, team, { colorIdx, ...(sdMode ? SD_BOT : {}) }); if (sdMode) b.maxHp = b.hp = SD_HP; bots.push(b); return b; },
    respawnActor,
    emit: onMatchEvent, hold: roundHold,
  });
  player.side = undefined;
  if (pkMode) { player.alive = true; player.hp = player.maxHp; pkLoad(pk.save.cur); }
  else if (range) { player.alive = true; player.hp = player.maxHp; respawn(); ws.setLoadout(loadout); } else if (!defer) match.startRound();
  matchTime = 0;
  hud.feedClear();
}

function onMatchEvent(type, d) {
  if (net && net.host && net.party) { // party host: absolute teams
    if (type === 'roundStart') nsend('rs', { round: d.round, sc: match.score, first: match.lastSpreadFirst });
    if (type === 'roundEnd') { if (match.mode.ffa) nsend('pre', { win: d.team }); else nsend('re', { win: d.team, sc: match.score, final: d.final }); }
    if (type === 'matchOver') nsend('over', { win: d.winner });
  } else if (net && net.host) {
    if (type === 'roundStart') nsend('rs', { round: d.round, sc: sideScore() });
    if (type === 'roundEnd') nsend('re', { win: sideOf(d.team), sc: sideScore(), final: d.final });
    if (type === 'matchOver') nsend('over', { win: sideOf(d.winner) });
  }
  const escKey = document.body.classList.contains('pad') ? 'Start' : 'Esc';
  if (type === 'roundStart' && d.round === 1) botSay(['glhf', 'good luck', 'gl', "let's go"], 0.35);
  if (type === 'matchOver') botSay(['gg', 'gg wp', 'gg!'], 0.6);
  if (type === 'roundStart') { bricks.clear(); endFlowUI(); if (isSD()) hud.big((match.variantName || 'Sniper Deathmatch').toUpperCase(), SD_SUB[match.variant] || ''); else hud.big(`ROUND ${d.round}`, match.mode.ffa ? 'First to ' + match.mode.goal : scoreLine()); sfx.countdown(false); if (match.between) hud.intermission(breakFor(match.mode), escKey); }
  if (type === 'tick') {
    if (match.between) hud.intermission(d.n, escKey); else hud.intermission(null); // the break: a small timer with the Esc hint
    if (d.n <= 3) { hud.big(String(d.n), ''); sfx.countdown(false); }
  }
  if (type === 'go') { hud.intermission(null); hud.big('FIGHT', ''); sfx.countdown(true); ws.openLock = OPEN_LOCK; if (breakPick && !pickScreen.done) pickScreen.lock(); }
  if (type === 'roundEnd' || type === 'matchOver') hud.intermission(null);
  if (type === 'roundEnd') {
    const won = d.team === player.team;
    if (won && !match.mode.ffa) { matchXP.rounds++; daily('rounds'); }
    if (match.mode.ffa) {
      const top = d.killer || match.ranking()[0];
      hud.big(won ? 'VICTORY' : 'DEFEAT', match.timeLimit ? `${nameOf(top)} wins with ${match.points(top)}` : `${nameOf(top)} reached ${match.goal}`);
      if (isSD()) showPodium();
    }
    else hud.big(won ? 'ROUND WON' : d.team < 0 ? 'DRAW' : 'ROUND LOST', scoreLine());
    won ? sfx.roundWin() : sfx.roundLose();
    if (won) cheer();
  }
  if (type === 'matchOver') { hud.podium(null); showResults(d.winner === player.team); }
}
// a round, level or match won: confetti a few metres ahead of the camera
function cheer() { const d = camera.getWorldDirection(new THREE.Vector3()), side = new THREE.Vector3(-d.z, 0, d.x).normalize(); for (const k of [-2.2, 0, 2.2]) impacts.confetti(camera.position.clone().addScaledVector(d, 4.5).addScaledVector(side, k).add(new THREE.Vector3(0, 0.6, 0))); }
const scoreLine = () => match && match.score ? `${match.score[0]} – ${match.score[1]}` : '';

function showResults(won, note = '') {
  // XP for this match
  const X = matchXP, lines = [['Eliminations', X.kills * XP_RULES.kill], ['Headshots', X.heads * XP_RULES.headshot], ['Rounds won', X.rounds * XP_RULES.roundWin], ['Match played', XP_RULES.matchPlayed]];
  if (won) lines.push(['Victory', XP_RULES.matchWin]);
  const total = lines.reduce((a, [, v]) => a + v, 0);
  daily('matches'); if (won) daily('wins');
  const startLevel = progress.level;
  const ups = progress.add(total);
  renderLevel();
  const unlockHtml = ups.map((u) => { if (!u.reward) return `<div class="unl"><b>LEVEL ${u.level}</b><span>Level up</span></div>`; const r = rewardInfo(u.reward); const nm = r.kind === 'w' ? WEAPONS[r.key].name : r.kind === 'fin' ? FINISHERS[r.key].name : r.name; return `<div class="unl"><b>LEVEL ${u.level}</b><span>Unlocked ${nm}</span></div>`; }).join('');
  if (ups.length) { setTimeout(() => sfx.levelUp(), 400); loadout = savedLoadout(); renderLobby(); }
  const rows = match.ranking ? match.ranking() : [...match.actors].sort((a, b) => (b.kills || 0) - (a.kills || 0));
  const flagCol = match.variant === 'ctf';
  $('results').innerHTML = `<div class="rcard panel"><div class="rt ${won ? 'win' : 'lose'}">${won ? 'VICTORY' : 'DEFEAT'}</div><div class="rs">${match.mode.name}${match.variantName ? ' · ' + match.variantName : ''}${match.mode.ffa ? '' : ' · ' + scoreLine()}${note ? ' · ' + note : ''}</div>
    <table><tr><th>Player</th>${flagCol ? '<th>Flag pts</th>' : ''}<th>Kills</th><th>Deaths</th><th>Damage</th></tr>${rows.map((a) => `<tr class="${a === player ? 'me' : ''}"><td><i style="background:#${(a.isPlayer ? TEAM_COLORS[0] : (match.mode.ffa ? TEAM_COLORS[a.team % 8] : TEAM_COLORS[a.team])).toString(16).padStart(6, '0')}"></i>${a.name}</td>${flagCol ? `<td>${match.points(a)}</td>` : ''}<td>${a.kills || 0}</td><td>${a.deaths || 0}</td><td>${Math.round(a.dmgDealt || 0)}</td></tr>`).join('')}</table>
    <div class="xp"><div class="xl">${lines.filter(([, v]) => v).map(([n, v]) => `<div><span>${n}</span><b>+${v}</b></div>`).join('')}<div class="tot"><span>Total</span><b>+${total} XP</b></div></div>
      <div class="xbar"><small>LV ${progress.level}${progress.level > startLevel ? ` (from ${startLevel})` : ''}</small><i><u style="width:${progress.level >= MAX_LEVEL ? 100 : (progress.xp / xpToNext(progress.level)) * 100}%"></u></i></div>${unlockHtml}</div>
    <div class="rb"><button id="rAgain" class="playbtn"><span>Play again</span></button><button id="rLobby" class="ghostbtn">Lobby</button></div></div>`;
  $('results').classList.remove('hidden');
  document.exitPointerLock && document.exitPointerLock();
  $('rAgain').onclick = () => { $('results').classList.add('hidden'); if (match.mode.party) { const id = match.mode.id; clearMatch(); startMatch('range'); openParty(id); return; } if (match.mode.online) { clearMatch(); startMatch('range'); start.classList.remove('hidden'); startSearch('quick'); return; } offlineFlow(match.mode.id); };
  $('rLobby').onclick = () => { $('results').classList.add('hidden'); clearMatch(); startMatch('range'); start.classList.remove('hidden'); };
}

// pose actor models from killcam frames (or hide your own body when back in first person)
// Third-person killcam: the camera circles slowly behind the killer's shoulder, kept out of walls.
function killcamOrbit(k) {
  const P = killcam.play, prog = (P.t - P.t0) / Math.max(0.01, P.t1 - P.t0);
  const c = new THREE.Vector3(k.x, k.y + 1.35, k.z);
  const ang = k.yaw + 0.55 - prog * 1.1, r = 3.4;
  const want = new THREE.Vector3(c.x + Math.sin(ang) * r, c.y + 0.75, c.z + Math.cos(ang) * r);
  const d = want.clone().sub(c), len = d.length(); d.normalize();
  const hit = world.raycast([c.x, c.y, c.z], [d.x, d.y, d.z], len);
  camera.position.copy(c).addScaledVector(d, hit ? Math.max(0.6, hit.t - 0.3) : len);
  const look = c.clone().add(new THREE.Vector3(-Math.sin(k.yaw) * 1.5, -0.1, -Math.cos(k.yaw) * 1.5));
  camera.lookAt(look);
}
function applyKillcamFrame(frame) {
  for (const s of frame) {
    const model = s.a === player ? playerSoldier : s.a.soldier;
    if (!model) continue;
    model.group.visible = s.alive || s.a !== player;
    if (s.w && WEAPONS[s.w]) setSoldierGun(model, WEAPONS[s.w]); // holding what they held at that moment
    poseSoldier(model, { pos: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw, pitch: s.pitch, speed: s.sp, crouched: s.cr, t: s.t, onGround: s.g, recoil: Math.max(0, 1 - (s.t - s.f) * 8) });
    model.group.rotation.x = 0;
  }
}


// ---------- pre-match flow: loading screen -> 10 s loadout pick -> round countdown
const PICK_SECONDS = 10;
const pickScreen = new PickScreen($('pick'), { thumbs: () => THUMBS, name: (w) => wname(w), has: (id) => progress.has('w:' + id), levelFor: (id) => progress.levelFor('w:' + id), sfx });
const MODE_BADGE = { duel: '1V1 DUELS', '2v2': '2V2 DUELS', '1v1v1': '1V1V1 DUELS', '3v3': '3V3 DUELS', ffa: 'FREE FOR ALL', online: '1V1 ONLINE', sniper: 'SNIPER DEATHMATCH', '2v2on': '2V2 ONLINE', '1v1v1on': '1V1V1 ONLINE' };

// who is playing, from the match that was just built (names and levels for players, BOT badges for bots)
function loadingInfo() {
  const m = match.mode, you = { name: settings.name, lvl: progress.level, you: true, color: TEAM_COLORS[0] };
  const row = (a) => (a.isPlayer ? you : a.look && a.isRemote ? { name: a.name, lvl: a.lvl || 1, bot: !!a.isBot, color: a.look.teamColor } : a.isRemote ? { name: a.name, lvl: (net && net.opp && net.opp.lvl) || 1, color: TEAM_COLORS[1] } : { name: a.name, bot: true, color: a.look ? a.look.teamColor : TEAM_COLORS[a.team] ?? 0x9aa3ad });
  let teams, grid = false;
  if (m.ffa) { grid = true; teams = [{ title: m.sniper ? 'SNIPER DEATHMATCH' : 'FREE FOR ALL', color: TEAM_COLORS[2], rows: match.actors.map((a, i) => ({ ...row(a), color: a.isPlayer ? TEAM_COLORS[0] : a.look ? a.look.teamColor : TEAM_COLORS[i % 8] })) }]; }
  else { const solo = m.teams.every((n) => n === 1); teams = m.teams.map((_, t) => ({ title: solo ? `PLAYER ${t + 1}` : `TEAM ${t + 1}`, color: TEAM_COLORS[t], rows: match.actors.filter((a) => a.team === t).map(row) })); }
  return { modeName: MODE_BADGE[m.id] || m.name.toUpperCase(), mapName: map.name.toUpperCase(), teams, grid };
}
const pickOthers = () => match.actors.filter((a) => !a.isPlayer).slice(0, 5).map((a) => ({ name: a.name, bot: !!a.isBot, lvl: a.isRemote && !a.look && net && net.opp ? net.opp.lvl : a.lvl || 1, color: a.look ? a.look.teamColor : TEAM_COLORS[a.isRemote ? 1 : a.team] ?? 0x9aa3ad, locked: !!a.isBot }));

// before the first round: stand at your spawn on the map that was chosen. (Left where the last map had you, you could be
// inside a wall or in mid-air and die before the match began; the pick screen also shows the map behind its cards.)
function standAtSpawn() {
  const sp = (map.teamSpawns[player.team] || map.teamSpawns[0])[0];
  me.spawn(sp.x, (sp.y || 0) + 0.01, sp.z); input.yaw = sp.yaw; input.pitch = 0;
  player.hp = player.maxHp; player.alive = true; player.burnT = 0; vm.hidden = false; spectate = null; killcam.stop(); hud.killcam(null);
  if (match) for (const a of match.actors) a.deaths = 0;
}
function showPick(onLocked) {
  standAtSpawn();
  pickScreen.show({
    loadout: savedLoadout(), seconds: PICK_SECONDS,
    me: { name: settings.name, lvl: progress.level, color: TEAM_COLORS[0] }, others: pickOthers(),
    onLock(lo) {
      loadout = lo; try { localStorage.setItem(LOADOUT_KEY, JSON.stringify(loadout)); } catch (e) {}
      ws.setLoadout(loadout);
      try { input.lock(); } catch (e) {} // runs inside the click that picked the last item, so the browser allows it
      onLocked(lo);
    },
    onLeave: () => leaveFlow(),
  });
}
function closeFlowUI() { flowToken++; flowActive = false; document.body.classList.remove('flow'); loading.cancel(); pickScreen.stop(); pickScreen.hide(); loading.hide(); if (!$('vote').classList.contains('hidden')) mapVote.hide(); }

// ---------- 1v1 map vote: both players vote; same pick = that map, different picks = 50/50, no vote = no preference
const VOTE_SECONDS = 10;
const mapVote = new MapVote($('vote'), { items: () => mapItems().map((it) => ({ ...it, img: mapShot(it.id) })), sfx });
function resolveVote(a, b) {
  const ids = Object.keys(MAPS);
  const win = !a && !b ? 'random' : !a || !b || a === b ? a || b : Math.random() < 0.5 ? a : b;
  return { win, map: win === 'random' ? ids[Math.floor(Math.random() * ids.length)] : win };
}
// offline duel: the bot votes too, a second or two in
function voteVsBot(opp, token) {
  return new Promise((resolve) => {
    let mine = null, theirs = null, over = false;
    const finish = async () => {
      if (over) return; over = true;
      const r = resolveVote(mine, theirs);
      await mapVote.reveal(mine, theirs, r.win, MAPS[r.map].name);
      if (token !== flowToken) { resolve(null); return; }
      mapVote.hide(); resolve(r);
    };
    mapVote.show({ seconds: VOTE_SECONDS, me: { name: settings.name, color: TEAM_COLORS[0] }, opp,
      onVote: (id) => { mine = id; if (theirs) setTimeout(finish, 450); }, onTimeout: finish,
      onLeave: () => { over = true; resolve(null); leaveFlow(); } });
    setTimeout(() => { if (over) return; const ids = Object.keys(MAPS); theirs = ids[Math.floor(Math.random() * ids.length)]; mapVote.setVote('opp', theirs); if (mine) setTimeout(finish, 450); }, 1200 + Math.random() * 1600);
  });
}
// ---------- Sniper Deathmatch: 8-player free-for-all, Longshot + Knife, three voted variants (see modes/sniper.js)
const SD_BOT = { weapon: 'longshot', scoped: true, reactMul: 1.6, noUtil: true }; // bots aim down the scope, a beat slower to fire
const SD_SUB = { standard: 'First to 40 · the 40th kill has to be a knife kill', randomizer: '4 minutes · most kills wins · every kill rolls a new skin', ctf: 'Take the flag in the red circle · 5 minutes' };
const SD_ICONS = { standard: 'crosshair', randomizer: 'shuffle', ctf: 'flag' };
const SD_VOTE_SECONDS = 15;
const nameOf = (a) => (a === player ? settings.name : a ? a.name : '—');
const sdMapIds = () => Object.keys(MAPS);
const partyVote = new PartyVote($('vote'), { items: () => sdMapIds().map((id) => ({ id, name: MAPS[id].name, img: mapShot(id) })), sfx });
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
let sdSkinRolled = false;

// offline: you + 7 bots vote on the variant and the map; bots vote at random a few seconds in
function sdVoteOffline(token) {
  return new Promise((resolve) => {
    let over = false;
    const modes = Object.values(SD_VARIANTS).map((v) => ({ id: v.id, name: v.name, desc: v.desc, icon: SD_ICONS[v.id] }));
    const voters = [{ id: 'me', name: nameOf(player), color: TEAM_COLORS[0], bot: false, me: true }]; // (bots don't vote: only people do)
    const finish = async () => {
      if (over) return; over = true;
      const r = { mode: PartyVote.tally(partyVote.votes, 'mode', Object.keys(SD_VARIANTS)), map: PartyVote.tally(partyVote.votes, 'map', sdMapIds()) };
      await partyVote.reveal({ ...r, modeName: SD_VARIANTS[r.mode].name, mapName: MAPS[r.map].name });
      if (token !== flowToken) { resolve(null); return; }
      partyVote.hide(); resolve({ variant: r.mode, map: r.map });
    };
    const check = () => { if (!over && partyVote.allIn()) setTimeout(finish, 500); };
    partyVote.show({ seconds: SD_VOTE_SECONDS, modes, voters, onVote: check, onTimeout: finish, onLeave: () => { over = true; resolve(null); leaveFlow(); } });
  });
}

// once the variant and map are known
function sdSetup() {
  for (const a of match.actors) { a.flagScore = 0; a.flag = false; a.shieldT = 0; a.sdAlive = undefined; if (a !== player) setOutline(a.model, true); }
  sdWasLive = false;
  if (match.variant === 'ctf') { ctf.home = flagHome(); ctf.site = new FlagSite(scene, ctf.home); ctf.holder = null; }
}
function sdCleanup() {
  sniperRules(false);
  if (ctf.holder) setXray(ctf.holder.model, false);
  if (ctf.site) ctf.site.dispose();
  ctf.site = null; ctf.holder = null; ctf.home = null;
  hud.flagCarrier(false); hud.sdHint(''); hud.podium(null); document.body.classList.remove('sdShield');
  player.maxHp = 150; player.flag = false; player.flagScore = 0;
  if (sdSkinRolled) { sdSkinRolled = false; vm.setCosmetics({ wrap: settings.wrap, cuff: COLORS[settings.color].hex, skins: { ...settings.skins } }); }
}

// where the flag stands: the map's own flag spot, or the open floor nearest the middle of the spawns
function flagHome() {
  if (map.flag) return new THREE.Vector3(map.flag.x, map.flag.y || 0, map.flag.z);
  const S = map.ffaSpawns, cx = S.reduce((s, p) => s + p.x, 0) / S.length, cz = S.reduce((s, p) => s + p.z, 0) / S.length;
  const cand = nav.nodes.map((n) => ({ n, d: Math.hypot(n.x - cx, n.z - cz) + Math.abs(n.y) * 0.8 })).sort((a, b) => a.d - b.d);
  for (const { n } of cand.slice(0, 400)) {
    let open = !world.raycast([n.x, n.y + 0.4, n.z], [0, 1, 0], 3.2); // head room
    for (let i = 0; i < 8 && open; i++) { const a = (i / 8) * Math.PI * 2; if (world.raycast([n.x, n.y + 0.9, n.z], [Math.cos(a), 0, Math.sin(a)], FLAG.r * 0.8)) open = false; }
    if (open) return new THREE.Vector3(n.x, n.y, n.z);
  }
  const s = S[0]; return new THREE.Vector3(s.x, s.y || 0, s.z);
}

// every frame of a Sniper Deathmatch match
let sdWasLive = false;
function sdStep(dt) {
  const V = match.variant;
  hud.sdHint(V === 'standard' && match.live && player.alive && (player.kills || 0) === match.goal - 1 ? 'Final kill: knife only' : '');
  // spawn protection: 1 s when the match goes live, and 1 s after every respawn
  if (match.live && !sdWasLive) for (const a of match.actors) if (a.alive) a.shieldT = SD_SHIELD;
  sdWasLive = match.live;
  for (const a of match.actors) {
    if (a.alive && a.sdAlive === false) a.shieldT = SD_SHIELD;
    a.sdAlive = a.alive;
    if (a.shieldT > 0) a.shieldT -= dt;
    const on = a.alive && a.shieldT > 0;
    if (a === player) document.body.classList.toggle('sdShield', on); else setShieldFx(a.model, on);
  }
  // Standard, one kill from the goal: the sniper is gone, only the knife can finish it
  if (V === 'standard' && match.goal && (player.kills || 0) >= match.goal - 1) {
    const si = ws.slots.findIndex((s) => s.def.id === 'longshot');
    if (si >= 0 && !ws.slots[si].gone) { ws.slots[si].gone = true; if (ws.cur === si) ws.switchTo(ws.slots.findIndex((s) => !s.gone), true); }
  }
  if (V !== 'ctf' || !ctf.site || !match.live) return;
  const h = ctf.holder;
  if (h && h.alive) h.flagScore = (h.flagScore || 0) + dt; // a point a second while you hold it
  if (!h && !match.ctx.passive) for (const a of match.actors) {
    if (a.alive && Math.hypot(a.pos.x - ctf.home.x, a.pos.z - ctf.home.z) < FLAG.r && Math.abs(a.pos.y - ctf.home.y) < 2.5) { ctfSet(a); break; }
  }
}
// the flag changes hands (null: back to its circle). Only the deciding side calls this; partyFlag tells the others.
function ctfSet(a) { ctfApply(a); if (typeof partyFlag === 'function') partyFlag(a); }
function ctfApply(a) {
  if (ctf.holder && ctf.holder !== a) { ctf.holder.flag = false; setXray(ctf.holder.model, false); }
  ctf.holder = a || null;
  if (!a) { hud.announce('The flag is back', 'It returned to its circle', 'grey'); sfx.countdown(false); return; }
  a.flag = true;
  if (a === player) { player.maxHp = FLAG.hp; player.hp = FLAG.hp; }
  else { if (!a.isRemote) { a.maxHp = FLAG.hp; a.hp = FLAG.hp; } setXray(a.model, true); } // (a person online sets their own health)
  hud.announce(`${nameOf(a)} has captured the flag`, a === player ? 'That\'s you: 300 health, and everyone can see you' : '');
  sfx.countdown(true);
}

function sdOnKill(victim, killer, weapon, counted) {
  const goal = match.goal;
  if (match.variant === 'standard' && goal) {
    if (killer === player && !counted) hud.toast('ONLY A KNIFE KILL WINS IT');
    if (killer === player && counted && player.kills === goal - 1) hud.announce('Match point', 'Finish it with a knife kill', 'gold');
    for (const a of match.actors) if (a.isBot && a.setMelee) a.setMelee((a.kills || 0) >= goal - 1); // bots one kill away go for the knife
  }
  if (killer === player && counted && match.variant === 'randomizer') rollSniperSkin();
  if (match.variant === 'ctf' && victim.flag && !match.ctx.passive) ctfSet(killer && killer !== victim && killer.alive ? killer : null); // killing the carrier hands you the flag
}

// Randomizer: each kill puts a random Longshot skin on for the rest of the match (the sniper skins come in a later update)
function rollSniperSkin() {
  const ids = Object.keys(SKINS.longshot || {}).filter((k) => k !== 'none');
  if (!ids.length) return;
  const pick = pickOne(ids);
  vm.setCosmetics({ wrap: settings.wrap, cuff: COLORS[settings.color].hex, skins: { ...settings.skins, longshot: pick } });
  sdSkinRolled = true; hud.toast('NEW SKIN: ' + String(SKINS.longshot[pick].name).toUpperCase());
}

// final standings (top 5) when a Sniper Deathmatch game ends
function showPodium() {
  const rows = match.ranking().slice(0, 5).map((a, i) => ({ place: i + 1, name: nameOf(a), pts: match.points(a), img: (hud.profileOf && hud.profileOf(a) || {}).img, me: a === player }));
  hud.podium(rows, match.variant === 'ctf' ? 'POINTS' : 'KILLS');
}

// a bot's knife stab (Sniper Deathmatch final kill): 100 in the back, 50 elsewhere
function botMelee(bot, T, def) {
  if (bot.soldier) soldierShot(bot.soldier);
  const d = bot.pos.distanceTo(me.pos); if (d < 16) sfx.at(bot.chest(), () => sfx.swing(def));
  if (typeof partySwing === 'function') partySwing(bot, def);
  if (!T.alive || !clearLine(bot.eye(), chest(T))) return;
  const yaw = T.yaw ?? 0, tf = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), to = bot.pos.clone().sub(T.pos).setY(0);
  const behind = to.lengthSq() > 0.04 && tf.dot(to.normalize()) < (def.backstabDot ?? -0.25);
  dealDamage(T, behind ? def.backstab || def.dmg : def.dmg, behind, chest(T), true, bot, def);
  if (d < 16) sfx.at(bot.chest(), () => sfx.meleeHit(def));
}
// where bots head when they can't see anyone: Capture the Flag pulls them to the flag, or to whoever has it
function botObjective(b) {
  if (!isSD() || match.variant !== 'ctf' || !ctf.home || !match.live) return null;
  if (!ctf.holder) return ctf.home;
  return ctf.holder === b ? null : ctf.holder.alive ? ctf.holder.pos.clone() : null;
}

// the round is starting: put the loading / pick screens away (locking in whatever is selected if the pick was still open)
function endFlowUI() {
  if (!flowActive) return;
  if (!pickScreen.done) pickScreen.lock();
  closeFlowUI();
  setTimeout(() => { if (!input.locked && match && match.state !== 'over' && !match.mode.range && start.classList.contains('hidden')) $('enter').classList.remove('hidden'); }, 350);
}
function leaveFlow() { clearMatch(); startMatch('range'); closeFlowUI(); $('enter').classList.add('hidden'); start.classList.remove('hidden'); }
$('enterBtn').onclick = () => { input.lock(); $('enter').classList.add('hidden'); };

async function offlineFlow(modeId) {
  start.classList.add('hidden'); $('results').classList.add('hidden'); $('enter').classList.add('hidden');
  startMatch(modeId, { defer: true }); // builds the map and bots behind the loading screen
  standAtSpawn();
  const token = ++flowToken; flowActive = true; document.body.classList.add('flow');
  if (modeId === 'duel') { // 1v1: vote on the map with the bot first
    const bot = match.actors.find((a) => a.isBot);
    const r = await voteVsBot({ name: bot ? bot.name : 'Bot', color: TEAM_COLORS[1], bot: true }, token);
    if (token !== flowToken || !r) return;
    if (r.map !== map.id) { loadMap(r.map); match.ctx.map = map; }
    standAtSpawn();
  }
  if (MODES[modeId].sniper) { // Sniper Deathmatch: everyone votes on the mode and the map (you + 7 bots)
    const r = await sdVoteOffline(token);
    if (token !== flowToken || !r) return;
    if (r.map !== map.id) { loadMap(r.map); match.ctx.map = map; }
    standAtSpawn();
    match.setVariant(r.variant, SD_VARIANTS[r.variant]); sdSetup();
  }
  const ok = await loading.run(loadingInfo(), { min: 2300 });
  if (token !== flowToken || !ok) return;
  loading.hide();
  if (MODES[modeId].sniper) { match.startRound(); return; } // (fixed loadout: no pick)
  showPick(() => { if (match) match.startRound(); });
}

// Online: both clients show loading until BOTH have built the match ('lr' handshake), then pick for 10 s;
// each side sends 'lo' when locked in, and the host starts the round once both are (or 3 s after the timer).
async function onlineFlow(n) {
  const token = ++flowToken; flowActive = true; document.body.classList.add('flow'); start.classList.add('hidden'); $('enter').classList.add('hidden');
  n.loadedIv = setInterval(() => nsend('lr', {}), 500); nsend('lr', {});
  const t0 = performance.now();
  const ok = await loading.run(loadingInfo(), { min: 2400, until: () => n.peerLoaded || performance.now() - t0 > 14000 });
  setTimeout(() => clearInterval(n.loadedIv), 1500);
  if (token !== flowToken || !ok || net !== n) return;
  loading.hide();
  n.pickDeadline = performance.now() + PICK_SECONDS * 1000;
  showPick(() => { n.meLocked = true; const send = () => nsend('lo', {}); send(); setTimeout(send, 250); setTimeout(send, 700); maybeStartRound(); });
  if (n.oppLocked) pickScreen.setOther(0, true);
}
function maybeStartRound() {
  const n = net; if (!n || !n.host || n.roundStarted || !match || !n.meLocked) return;
  if (n.oppLocked || performance.now() > n.pickDeadline + 3000) { n.roundStarted = true; setTimeout(() => { if (net === n && match) match.startRound(); }, n.oppLocked ? 500 : 0); }
}

// ---------- online 1v1
// Each client owns its own health: the shooter detects hits and sends them, the victim applies them
// and announces its death. The host (whoever waited longest / made the room) runs the round flow;
// the guest's Match is passive and mirrors it. Not cheat-proof; fine for friendly duels.
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const sideOf = (team) => (team < 0 || team === undefined || team === null ? -1 : team === 0 ? player.side : net.remote.side);
const localTeam = (side) => (side < 0 ? -1 : side === player.side ? 0 : 1);
const sideScore = () => ({ [player.side]: match.score[0], [net.remote.side]: match.score[1] });
const localScore = (sc) => ({ 0: sc[player.side] || 0, 1: sc[net.remote.side] || 0 });
let search = null, lastKind = 'quick';

function leaveOnline() {
  if (!net) return;
  if (net.party) { // a party game: leave the party too
    const n = net, p = n.party;
    if (match) for (const a of match.actors) if (a.isRemote) a.dispose(scene);
    clearInterval(n.lrIv); clearTimeout(n.voteGuard);
    p.leave(); if (party === p) party = null;
    net = null; player.side = undefined; player.netId = undefined;
    return;
  }
  nsend('bye', {});
  if (net.ch) net.ch.leave();
  if (net.readyIv) clearInterval(net.readyIv);
  if (net.remote) net.remote.dispose(scene);
  net = null; player.side = undefined;
}

function beginOnline({ ch, host, opp }) {
  clearMatch();
  net = { ch, host, opp, remote: null, started: false, snapT: 0, myVote: null, oppVote: null, voteDone: false };
  const n = net;
  ch.onMsg = onNetMsg;
  ch.onPeers = (peers) => { if (net && net.ch === ch && !peers.some((p) => p.id === opp.id)) opponentLeft(); };
  // both players vote on the map; the host settles it and tells the guest (with both votes, so both see the same flip)
  closeOnline(); start.classList.add('hidden'); $('results').classList.add('hidden'); $('enter').classList.add('hidden');
  flowActive = true; document.body.classList.add('flow');
  mapVote.show({ seconds: VOTE_SECONDS, me: { name: settings.name, color: TEAM_COLORS[0] }, opp: { name: opp.name || 'Opponent', color: TEAM_COLORS[1] },
    onVote: (id) => { n.myVote = id; nsend('mv', { v: id }); if (n.host) hostMaybeResolve(); },
    onTimeout: () => { if (n.host) hostResolve(); },
    onLeave: () => leaveFlow() });
  if (!host) { const ping = () => nsend('ready', { v: n.myVote }); ping(); n.readyIv = setInterval(ping, 600); }
  else { n.voteDeadline = performance.now() + (VOTE_SECONDS + 2) * 1000; n.voteIv = setInterval(() => { if (net !== n || n.voteDone) { clearInterval(n.voteIv); return; } if (performance.now() > n.voteDeadline) hostResolve(); }, 250); }
}
function hostMaybeResolve() { const n = net; if (n && n.host && !n.voteDone && n.myVote && n.oppVote) setTimeout(() => { if (net === n) hostResolve(); }, 450); }
function hostResolve() {
  const n = net; if (!n || !n.host || n.voteDone) return;
  n.voteDone = true; clearInterval(n.voteIv);
  const r = resolveVote(n.myVote, n.oppVote);
  n.map = r.map; n.startMsg = { map: r.map, a: n.myVote, b: n.oppVote, win: r.win };
  nsend('start', n.startMsg);
  revealThenStart(n, n.myVote, n.oppVote, r);
}
async function revealThenStart(n, mine, theirs, r) {
  mapVote.setVote('opp', theirs);
  await mapVote.reveal(mine, theirs, r.win, (MAPS[r.map] || { name: r.map }).name);
  if (net !== n) return;
  mapVote.hide();
  startOnlineMatch(r.map);
}

function startOnlineMatch(mapId) {
  const n = net;
  if (n.readyIv) { clearInterval(n.readyIv); n.readyIv = null; }
  matchXP = { kills: 0, heads: 0, rounds: 0 };
  player.kills = 0; player.deaths = 0; player.dmgDealt = 0;
  loadMap(MAPS[mapId] ? mapId : 'crateyard');
  for (const d of dummies) { d.model.visible = false; d.alive = false; }
  const r = n.remote = new RemotePlayer(scene, n.opp);
  nsend('dev', input.device);
  player.side = n.host ? 0 : 1; r.side = 1 - player.side;
  // effects we cause on them are applied by their client
  r.knock = (v) => nsend('knock', v3(v)); r.launch = (vy) => nsend('launch', vy); r.burn = (dps, t) => nsend('burn', [dps, t]);
  r.chill = (n, t) => { addChill(r, n, t); nsend('chill', [n, t]); }; r.freeze = (t) => { addFreeze(r, t); nsend('frz', t); }; // (also tracked here so the ice tint shows)
  match = new Match('online', { map, player, makeRemote: () => r, respawnActor, emit: onMatchEvent, passive: !n.host, hold: roundHold });
  n.started = true; matchTime = 0; hud.feedClear(); n.meLocked = false; n.roundStarted = false; n.stT = n.pgT = 0;
  closeOnline();
  onlineFlow(n);
}

function onNetMsg(k, d, from) {
  const n = net; if (!n) return;
  if (n.party && onPartyMsg(n, k, d, from)) return;
  const r = n.party ? (d && d.by && n.byId.get(d.by)) || n.byId.get(from) : n.remote;
  switch (k) {
    case 'ready': if (n.host) { if (d && d.v !== undefined && !n.voteDone) { n.oppVote = d.v; mapVote.setVote('opp', d.v); hostMaybeResolve(); } if (n.startMsg) nsend('start', n.startMsg); } break;
    case 'mv': if (!n.voteDone) { n.oppVote = d.v; mapVote.setVote('opp', d.v); if (n.host) hostMaybeResolve(); } break;
    case 'start': if (!n.host && !n.started && !n.voteDone) { n.voteDone = true; if (n.readyIv) { clearInterval(n.readyIv); n.readyIv = null; } revealThenStart(n, d.b, d.a, { map: d.map, win: d.win }); } break;
    case 'lr': n.peerLoaded = true; break;
    case 'pk': n.oppPicking = !!d.o; n.oppPickT = performance.now(); break;
    case 'lo': n.oppLocked = true; pickScreen.setOther(0, true); maybeStartRound(); break;
    case 'pg': nsend('po', d); break;
    case 'po': n.rtt = performance.now() - d.t; break;
  }
  if (!n.started) return;
  if (!r) return; // (party: someone not in this match)
  switch (k) {
    case 's': r.push(d); break;
    case 'shot': {
      const def = WEAPONS[d.w]; if (!def) break;
      r.firedT = matchTime; if (r.soldier) soldierShot(r.soldier);
      const o = V(d.o), m = r.alive ? r.muzzle() : o;
      d.d.forEach((a, i) => {
        const dir = V(a), w = world.raycast(d.o, a, def.range || 120);
        const end = o.clone().addScaledVector(dir, Math.min(w ? w.t : 120, 150));
        impacts.tracer(m, end, 0xffe2a8);
        if (w && i < 3) { impacts.hole(end, w.normal); impacts.puff(end, w.normal, undefined, 2); }
      });
      const dist = r.pos.distanceTo(me.pos);
      sfx.at(m, () => sfx.enemyFire(def, Math.max(0.12, 1 - dist / 55) * 0.85, dist));
      break;
    }
    case 'swing': if (r.pos.distanceTo(me.pos) < 14 && WEAPONS[d.w]) sfx.at(r.chest(), () => sfx.swing(WEAPONS[d.w])); break;
    case 'hit': if (player.alive && match.live) dealDamage(player, +d.dmg || 0, !!d.head, chest(player), true, r, WEAPONS[d.w] || r.def); break;
    case 'knock': if (player.alive) me.vel.add(V(d)); break;
    case 'launch': if (player.alive) me.launch(+d); break;
    case 'burn': if (player.alive) player.burn(d[0], d[1], r); break;
    case 'wall': bricks.build({ c: V(d.c), ax: d.ax }, r, { mine: false, id: brickPeer(d.id), hue: d.hue }); sfx.brickBuild(); break;
    case 'brkx': { const b = bricks.find(brickPeer(d.w), d.i); if (b) { sfx.at(b.mesh.position, () => sfx.brickBreak(), 40); bricks.remove(b); } break; }
    case 'brkl': { const b = bricks.find(brickPeer(d.w), d.i); if (b) trowelLaunch(b, true); break; }
    case 'horn': sfx.horn(); hud.toast('ENEMY WAR HORN'); break;
    case 'chill': if (player.alive) player.chill(+d[0] || 1, +d[1] || 1.5); break;
    case 'chat': hud.say(r, String(d || '').slice(0, 80)); sfx.ui(); break;
    case 'dev': n.oppDev = d === 'pad' ? 'pad' : 'kbm'; r.dev = n.oppDev; break;
    case 'frz': if (player.alive) { player.freeze(Math.min(3.2, +d || 1)); hud.toast('FROZEN'); } break;
    case 'dead': {
      if (!r.alive) break;
      r.die();
      const mine = !!d.by;
      if (mine) {
        sfx.kill(); hud.hit(!!d.head, true); stats.kills++;
        if (match.state === 'live') { matchXP.kills++; if (d.head) matchXP.heads++; dailyKill(!!d.head, WEAPONS[d.w]); }
      }
      onKilled(r, mine ? player : null, WEAPONS[d.w] || null, !!d.head);
      break;
    }
    case 'proj': { const def = WEAPONS[d.w]; if (def && r.soldier) soldierShot(r.soldier); if (def) proj.shoot(def, V(d.o), V(d.d), { ...(d.x.proj ? { proj: d.x.proj } : {}), spin: d.x.spin, axe: d.x.axe || undefined, boom: d.x.boom || undefined, model: d.x.model || undefined, color: d.x.color ?? undefined, ghost: true }); break; }
    case 'nade': { const def = WEAPONS[d.w]; if (def) proj.throw(def, V(d.o), V(d.v), d.f, { ghost: true, owner: r }); break; }
    case 'fx': proj.explosion(V(d.p), d.c, d.s); break;
    case 'shield': addShield(d.min, d.max, d.dur); break;
    case 'rs': if (!n.host) match.applyRoundStart(d.round, localScore(d.sc)); break;
    case 're': if (!n.host) match.applyRoundEnd(localTeam(d.win), localScore(d.sc), d.final); break;
    case 'over': if (!n.host) match.applyOver(localTeam(d.win)); break;
    case 'st': if (!n.host && match) { // host's heartbeat: catch up if we missed a round start or the end
      if (d.r > match.round && (d.s === 'countdown' || d.s === 'live')) match.applyRoundStart(d.r, localScore(d.sc));
      else if (d.s === 'over' && match.state !== 'over') match.applyOver(localTeam(d.w));
      else if (match.state !== 'over') match.score = localScore(d.sc);
    } break;
    case 'bye': opponentLeft(); break;
  }
}

function netStep(dt) {
  const n = net;
  if (n.party) { partyStep(dt); return; }
  n.remote.update(dt);
  if (n.host && n.meLocked && !n.roundStarted) maybeStartRound();
  n.pgT += dt; if (n.pgT >= 1.5) { n.pgT = 0; nsend('pg', { t: performance.now() }); }
  n.stT += dt; if (n.host && n.stT >= 1.5) { n.stT = 0; nsend('st', { r: match.round, s: match.state, sc: sideScore(), w: match.winner === null ? -1 : sideOf(match.winner) }); }
  n.snapT += dt;
  if (n.snapT >= 1 / SNAP_HZ) {
    n.snapT = 0;
    nsend('s', { t: +(performance.now() / 1000).toFixed(3), p: v3(me.pos), y: +input.yaw.toFixed(3), pi: +input.pitch.toFixed(3), c: me.crouched ? 1 : 0, s: +me.hSpeed.toFixed(1), g: me.onGround ? 1 : 0, w: ws.def.id });
  }
  if (performance.now() / 1000 - n.remote.lastMsg > 10) opponentLeft();
}

function opponentLeft() {
  const n = net; if (!n || !n.ch) return;
  n.ch.leave(); n.ch = null;
  if (!n.started) { closeFlowUI(); net = null; player.side = undefined; start.classList.remove('hidden'); $('online').classList.remove('hidden'); onlineStatus('Your opponent left before the match started.'); return; }
  closeFlowUI();
  if (match && match.state !== 'over') {
    match.winner = 0; match.state = 'over';
    hud.big('OPPONENT LEFT', 'You win by forfeit');
    setTimeout(() => { if (match && match.mode.online) showResults(true, 'opponent left'); }, 1800);
  }
}

// ---------- parties: Sniper Deathmatch, Online 2v2, Online 1v1v1 (online with friends or strangers; bots fill the rest)
// The party screen gathers people (quick match into a public party, or a private one by code); the host's Start (or a
// full party) sends 'go' with the roster: people in join order, then bots. Everyone votes (the host casts the bots'
// votes), then plays. In the match each person owns their own health as in the 1v1 (shooter sends 'hit', victim
// announces 'dead'); the host runs the bots (sending their poses in 'bs') and the round flow, the clock, the scores
// and the flag ('pst' heartbeat, 'flag').
const PARTY_HZ = 15;
let party = null; // the Party while its screen is up and during its game
const partyMeta = () => ({ name: settings.name, hat: settings.hat, lvl: progress.level, dev: input.device, fin: settings.finisher });
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function openParty(modeId, { joinOnly = false } = {}) {
  closeParty(false);
  const nm = ($('homeName').value || settings.name || '').trim().slice(0, 16); if (nm) { settings.name = nm; applySettings(); }
  const M = MODES[modeId];
  const p = party = new Party(modeId, M.party, partyMeta(), { onChange: () => renderParty(), onMsg: (k, d, from) => partyLobbyMsg(p, k, d, from), onFull: () => setTimeout(() => { if (party === p && p.isHost && !p.started) partyGo(); }, 1200) });
  p.state = joinOnly ? 'join' : 'search'; p.err = '';
  const el = $('party');
  el.innerHTML = `<div class="pt-card">
    <button class="pt-x" id="ptClose" aria-label="Close">${icon('x', { size: 20, stroke: 2.4 })}</button>
    <div class="pt-mode">${esc(M.name)}</div>
    <div class="pt-found" id="ptFound"></div>
    <div class="pt-slots" id="ptSlots"></div>
    <div class="pt-code" id="ptCodeRow"></div>
    <div class="pt-go" id="ptGo"></div>
    <div class="pt-join"><span>Have a code?</span><input id="ptCode" placeholder="ENTER CODE" maxlength="6" spellcheck="false" autocomplete="off"><button id="ptJoin" class="ghostbtn">Join</button><button id="ptQuick" class="ghostbtn">Quick match</button><button id="ptNew" class="ghostbtn">Private party</button></div>
    <div class="pt-err" id="ptErr"></div>
    <small class="pt-note">${backend === 'supabase' ? '' : 'Local test mode: no server keys are set, so only other tabs of this browser can join.'}</small>
  </div>`;
  start.classList.add('hidden'); el.classList.remove('hidden');
  $('ptClose').onclick = () => { sfx.ui(); closeParty(); };
  const joinCode = () => { const c = cleanCode($('ptCode').value); if (c.length !== 6) { p.err = 'Codes are 6 characters.'; renderParty(); return; } sfx.ui(); partyConnect(modeId, (q) => q.join(c)); };
  $('ptJoin').onclick = joinCode;
  $('ptCode').onkeydown = (e) => { if (e.key === 'Enter') joinCode(); };
  $('ptQuick').onclick = () => { sfx.ui(); partyConnect(modeId, (q) => q.quick()); };
  $('ptNew').onclick = () => { sfx.ui(); partyConnect(modeId, (q) => q.create(true)); };
  renderParty();
  if (joinOnly) { setTimeout(() => $('ptCode') && $('ptCode').focus(), 50); return; }
  partyConnect(modeId, (q) => q.quick(), p);
}
// (re)connect the party screen: a fresh Party for each attempt, so a failed join leaves nothing behind
function partyConnect(modeId, how, reuse = null) {
  let p = reuse;
  if (!p) {
    if (party) party.leave();
    const M = MODES[modeId];
    p = party = new Party(modeId, M.party, partyMeta(), { onChange: () => renderParty(), onMsg: (k, d, from) => partyLobbyMsg(p, k, d, from), onFull: () => setTimeout(() => { if (party === p && p.isHost && !p.started) partyGo(); }, 1200) });
  }
  p.state = 'search'; p.err = ''; renderParty();
  how(p).then(() => { if (party !== p) return; p.state = 'in'; renderParty(); })
    .catch((e) => { if (party !== p) return; p.state = 'join'; p.err = e.message || 'Could not connect.'; renderParty(); });
}
function closeParty(toLobby = true) {
  if (party && !party.begun) { party.leave(); party = null; }
  $('party').classList.add('hidden');
  if (toLobby) start.classList.remove('hidden');
}
function renderParty() {
  const p = party; if (!p || p.begun || !$('ptFound')) return;
  const M = MODES[p.mode], n = p.members.length, size = p.size;
  $('ptFound').innerHTML = p.state === 'search' ? `<b>${icon('loader', { size: 26, stroke: 2.6, cls: 'spin' })}</b><span>Looking for a party…</span>`
    : p.state === 'join' ? '<span>Join a party with its code, or find one</span>'
    : `<b>${n}</b><span>${n === 1 ? 'player' : 'players'} found</span><small>${n} / ${size}</small>`;
  const slots = [];
  for (let i = 0; i < size; i++) {
    const m = p.state === 'in' ? p.members[i] : null;
    const t = M.teams ? M.teams.flatMap((k, tt) => Array(k).fill(tt))[i] : null;
    slots.push(m ? `<div class="pt-slot on${m.id === myId ? ' me' : ''}"${t != null ? ` data-t="${t}"` : ''}><b>${esc(m.name || 'Player')}</b><small>LV ${m.lvl || 1}${i === 0 ? ' · HOST' : ''}${m.id === myId ? ' · YOU' : ''}</small></div>`
      : `<div class="pt-slot"${t != null ? ` data-t="${t}"` : ''}><b>Open</b><small>a bot if nobody joins</small></div>`);
  }
  $('ptSlots').innerHTML = slots.join('');
  $('ptSlots').classList.toggle('teams', !!M.teams);
  $('ptCodeRow').innerHTML = p.state === 'in' ? `<span>Party code</span><b id="ptCodeVal">${p.code}</b><button class="ghostbtn" id="ptCopy">${icon('copy', { size: 15 })} Copy</button>`
    + (p.isHost ? `<label class="pt-priv"><input type="checkbox" id="ptPriv" ${p.priv ? 'checked' : ''}> Private (code only)</label>` : `<span class="pt-pub">${p.priv ? 'Private party' : 'Public party'}</span>`) : '';
  if ($('ptCopy')) $('ptCopy').onclick = () => { try { navigator.clipboard.writeText(p.code); } catch (e) {} $('ptCopy').innerHTML = `${icon('check', { size: 15 })} Copied`; };
  if ($('ptPriv')) $('ptPriv').onchange = (e) => { p.setPrivate(e.target.checked); sfx.ui(); };
  const bots = size - n;
  $('ptGo').innerHTML = p.state !== 'in' ? '' : p.isHost ? `<button id="ptStart" class="playbtn"><span>Start${bots ? ` with ${bots} bot${bots > 1 ? 's' : ''}` : ''}</span></button><small>${p.priv ? 'Send your friends the code.' : 'Others can find this party with Play.'} Starts by itself when full.</small>`
    : `<div class="pt-wait">${icon('loader', { size: 18, stroke: 2.6, cls: 'spin' })} Waiting for ${esc((p.members[0] || {}).name || 'the host')} to start…</div>`;
  if ($('ptStart')) $('ptStart').onclick = () => { sfx.ui(); partyGo(); };
  $('ptErr').textContent = p.err || '';
}

// the host starts: roster = people in join order, then bots (teams: people fill the first team first)
function partyGo() {
  const p = party; if (!p || !p.isHost || p.begun || p.state !== 'in') return;
  const M = MODES[p.mode];
  const teamOf = M.teams ? M.teams.flatMap((k, t) => Array(k).fill(t)) : Array.from({ length: p.size }, (_, i) => i);
  const used = new Set(p.members.map((m) => m.name));
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5).filter((x) => !used.has(x));
  const roster = teamOf.map((team, i) => {
    const m = p.members[i];
    if (m) return { id: m.id, name: (m.name || 'Player').slice(0, 16), lvl: m.lvl || 1, hat: m.hat, dev: m.dev, fin: m.fin, team };
    return { id: 'b' + i, bot: 1, name: names[i % names.length], team, outfit: nextBotOutfit(), lvl: 3 + Math.floor(Math.random() * 40), dev: Math.random() < 0.3 ? 'pad' : 'kbm', fin: pickOne(['ghost', 'lightning', 'confetti', 'shatter', 'ember']) };
  });
  p.markStarted();
  const go = { roster, mode: p.mode };
  p.send('go', go); setTimeout(() => p.send('go', go), 350); setTimeout(() => p.send('go', go), 1000);
  beginParty(go);
}
function partyLobbyMsg(p, k, d, from) {
  if (k === 'go' && !p.begun && d && Array.isArray(d.roster) && from === p.hostId) {
    if (!d.roster.some((r) => r.id === myId)) { p.leave(); party = null; p.err = ''; openParty(p.mode, { joinOnly: true }); party.err = 'That game started without you (it was full).'; renderParty(); return; }
    p.markStarted(); beginParty(d);
  }
}

// everyone: the vote, then the match
function beginParty(go) {
  const p = party; if (!p || p.begun) return;
  p.begun = true; p.roster = go.roster;
  $('party').classList.add('hidden');
  clearMatch(); // (net is still null here, so the party stays)
  const n = net = { party: p, ch: p.ch, host: p.isHost, roster: go.roster, byId: new Map(), started: false, snapT: 0, bsT: 0, stT: 0, pgT: 0, loaded: new Set([myId]), locked: new Set(), votes: {} };
  p.cb.onMsg = (k, d, from) => { if (net === n) onNetMsg(k, d, from); };
  // a hidden tab stops the game loop (no snapshots, no heartbeat): keep saying "still here" from a timer so the
  // others don't drop us (or end the game when we host) while someone alt-tabs
  n.kaIv = setInterval(() => { if (net !== n) { clearInterval(n.kaIv); return; } if (n.started && performance.now() - (n.stepAt || 0) > 1200) nsend('ka', {}); partyAbsent(n); }, 1000);
  p.cb.onChange = () => { if (net === n) partyPeers(n); };
  p.cb.onFull = null;
  start.classList.add('hidden'); $('results').classList.add('hidden'); $('enter').classList.add('hidden');
  flowActive = true; document.body.classList.add('flow');
  const M = MODES[p.mode], myIdx = go.roster.findIndex((r) => r.id === myId);
  const voters = go.roster.map((r, i) => ({ id: r.id, name: r.name, color: TEAM_COLORS[partyColor(go.roster, i, myIdx, M)], bot: !!r.bot, me: r.id === myId })).filter((v) => !v.bot); // (bots don't vote)
  const modes = M.sniper ? Object.values(SD_VARIANTS).map((v) => ({ id: v.id, name: v.name, desc: v.desc, icon: SD_ICONS[v.id] })) : null;
  const check = () => { if (n.host && !n.voteDone && partyVote.allIn()) setTimeout(() => partyResolve(n), 500); };
  n.checkVote = check;
  partyVote.show({ seconds: SD_VOTE_SECONDS, modes, voters,
    onVote: (kind, id) => { nsend('v', { voter: myId, kind, id }); check(); },
    onTimeout: () => { if (n.host) partyResolve(n); },
    onLeave: () => leaveFlow() });
  // safety: a guest that never hears the result gives up after a while
  if (!n.host) n.voteGuard = setTimeout(() => { if (net === n && !n.started) partyHostGone(n); }, (SD_VOTE_SECONDS + 15) * 1000);
}
// colours: you are teal; free-for-all = one colour each, teams = your team teal, the others red / gold
function partyColor(roster, i, myIdx, M) {
  if (M.ffa) return i === myIdx ? 0 : i === 0 ? myIdx % 8 : i % 8;
  const t = roster[i].team, mine = roster[myIdx].team;
  return t === mine ? 0 : t === 0 ? mine : t;
}
function partyResolve(n) {
  if (net !== n || !n.host || n.voteDone) return;
  n.voteDone = true;
  const M = MODES[n.party.mode];
  const r = window.__forceVote || { mode: M.sniper ? PartyVote.tally(partyVote.votes, 'mode', Object.keys(SD_VARIANTS)) : null, map: PartyVote.tally(partyVote.votes, 'map', sdMapIds()) }; // (__forceVote: tests)
  n.result = r;
  for (const ms of [0, 400, 1200, 2500, 4000]) setTimeout(() => { if (net === n) nsend('vr', r); }, ms);
  partyReveal(n, r);
}
async function partyReveal(n, r) {
  if (n.revealing) return; n.revealing = true; n.voteDone = true; clearTimeout(n.voteGuard);
  await partyVote.reveal({ mode: r.mode, map: r.map, modeName: r.mode ? SD_VARIANTS[r.mode].name : null, mapName: (MAPS[r.map] || { name: r.map }).name });
  if (net !== n) return;
  partyVote.hide();
  startPartyMatch(n, r.map, r.mode);
}

function startPartyMatch(n, mapId, variant) {
  if (n.started) return;
  const M = MODES[n.party.mode], sdMode = !!M.sniper;
  matchXP = { kills: 0, heads: 0, rounds: 0 };
  player.kills = 0; player.deaths = 0; player.dmgDealt = 0; player.flag = false; player.flagScore = 0;
  sniperRules(sdMode); player.maxHp = sdMode ? SD_HP : 150;
  botCtx.diff = settings.diff;
  ws.cdCap = Infinity; godMode = false;
  loadMap(MAPS[mapId] ? mapId : 'crateyard');
  for (const d of dummies) { d.model.visible = false; d.alive = false; }
  pk.lvl = null; pk.live = null; pkPickups(null); pkHud();
  const myIdx = n.roster.findIndex((r) => r.id === myId);
  const actors = n.roster.map((r, i) => {
    if (r.id === myId) { player.team = r.team; player.netId = myId; return player; }
    const c = partyColor(n.roster, i, myIdx, M);
    if (r.bot && n.host) {
      const b = new Bot(scene, world, r.team, { colorIdx: c, name: r.name, outfit: r.outfit, lvl: r.lvl, finisher: r.fin, ...(sdMode ? SD_BOT : {}) });
      b.dev = r.dev; b.netId = r.id; if (sdMode) b.maxHp = b.hp = SD_HP; bots.push(b); return b;
    }
    const rp = new RemotePlayer(scene, { name: r.name, hat: r.hat, finisher: r.fin }, { team: r.team, colorIdx: c, outfit: r.bot ? r.outfit : 'enemy' });
    rp.netId = r.id; rp.lvl = r.lvl; rp.dev = r.dev; rp.isBot = !!r.bot; rp.isPuppet = !!r.bot;
    rp.look = { teamColor: TEAM_COLORS[c], outfit: r.bot ? r.outfit : 'enemy', hat: r.hat };
    if (sdMode) rp.maxHp = rp.hp = SD_HP;
    // effects we cause on them are applied by whoever runs them (their own client, or the host for bots)
    const to = r.id;
    rp.knock = (v) => nsend('knock', { to, v: v3(v) }); rp.launch = (vy) => nsend('launch', { to, v: vy }); rp.burn = (dps, t) => nsend('burn', { to, v: [dps, t] });
    rp.chill = (k, t) => { addChill(rp, k, t); nsend('chill', { to, v: [k, t] }); }; rp.freeze = (t) => { addFreeze(rp, t); nsend('frz', { to, v: t }); };
    return rp;
  });
  match = new Match(n.party.mode, { map, player, actors, respawnActor, emit: onMatchEvent, passive: !n.host, hold: () => breakPick });
  if (sdMode) { match.setVariant(variant || 'standard', SD_VARIANTS[variant || 'standard']); sdSetup(); }
  n.byId = new Map(actors.map((a) => [a.netId, a]));
  n.started = true; matchTime = 0; hud.feedClear(); n.meLocked = false; n.roundStarted = false;
  partyFlow(n);
}
async function partyFlow(n) {
  const token = ++flowToken; flowActive = true; document.body.classList.add('flow'); start.classList.add('hidden'); $('enter').classList.add('hidden');
  n.lrIv = setInterval(() => nsend('lr', {}), 500); nsend('lr', {});
  const people = n.roster.filter((r) => !r.bot).map((r) => r.id), t0 = performance.now();
  const ok = await loading.run(loadingInfo(), { min: 2400, until: () => people.every((id) => n.loaded.has(id) || !n.byId.has(id)) || performance.now() - t0 > 15000 });
  setTimeout(() => clearInterval(n.lrIv), 1500);
  if (token !== flowToken || !ok || net !== n) return;
  loading.hide();
  if (MODES[n.party.mode].sniper) { // fixed loadout: straight in
    if (n.host) setTimeout(() => { if (net === n && match && match.state === 'idle') match.startRound(); }, 300);
    return;
  }
  n.pickDeadline = performance.now() + PICK_SECONDS * 1000;
  showPick(() => { n.meLocked = true; const send = () => nsend('lo', {}); send(); setTimeout(send, 250); setTimeout(send, 700); partyMaybeStart(); });
  for (const id of n.locked) partyMarkLocked(n, id);
}
function partyMarkLocked(n, id) { const i = match ? match.actors.filter((a) => !a.isPlayer).slice(0, 5).findIndex((a) => a.netId === id) : -1; if (i >= 0) pickScreen.setOther(i, true); }
function partyMaybeStart() {
  const n = net; if (!n || !n.party || !n.host || n.roundStarted || !match || !n.meLocked) return;
  const waiting = n.roster.filter((r) => !r.bot && r.id !== myId && n.byId.has(r.id) && !n.locked.has(r.id));
  if (!waiting.length || performance.now() > n.pickDeadline + 3000) { n.roundStarted = true; setTimeout(() => { if (net === n && match) match.startRound(); }, 400); }
}

// in-match messages for parties (true = handled here)
function onPartyMsg(n, k, d, from) {
  const by = (id) => n.byId.get(id);
  const snd = by(from); if (snd && snd.isRemote) snd.lastMsg = performance.now() / 1000; // anything they send means they're still here
  switch (k) {
    case 'ka': return true;
    case 'go': return true;
    case 'v': if (!n.voteDone && d && d.voter) { partyVote.setVote(d.voter, d.kind, d.id); n.checkVote && n.checkVote(); } return true;
    case 'vr': if (!n.host && d && d.map && !n.started) partyReveal(n, d); return true;
    case 'lr': n.loaded.add(from); return true;
    case 'lo': n.locked.add(from); partyMarkLocked(n, from); partyMaybeStart(); return true;
    case 'pk': case 'ready': case 'mv': case 'start': return true;
    case 'bye': partyGone(n, from); return true;
  }
  if (!n.started || !match) return ['s', 'bs', 'hit', 'dead', 'rs', 're', 'pre', 'over', 'pst', 'flag', 'knock', 'launch', 'burn', 'chill', 'frz'].includes(k);
  switch (k) {
    case 's': { // a person's pose (and whether they're alive: free-for-all people respawn themselves)
      const r = by(from); if (!r || !r.isRemote) return true;
      if (d.a && !r.alive) r.spawn(d.p[0], d.p[2], d.y, d.p[1]);
      else if (!d.a && r.alive) { r.deadSnaps = (r.deadSnaps || 0) + 1; if (r.deadSnaps > 8) { r.alive = false; r.hp = 0; } } // (their 'dead' got lost)
      if (d.a) r.deadSnaps = 0;
      r.push(d); return true;
    }
    case 'bs': { // the host's bots
      if (n.host) return true;
      for (const b of d.b || []) {
        const r = by(b[0]); if (!r || !r.isPuppet) continue;
        if (b[9] && !r.alive) r.spawn(b[1], b[3], b[4], b[2]);
        if (!b[9] && r.alive) { r.deadSnaps = (r.deadSnaps || 0) + 1; if (r.deadSnaps > 8) { r.alive = false; r.hp = 0; } } else r.deadSnaps = 0;
        r.push({ t: d.t, p: [b[1], b[2], b[3]], y: b[4], pi: b[5], c: b[6], s: b[7], g: b[8], w: b[10] || 'longshot' });
      }
      return true;
    }
    case 'hit': {
      const a = by(d.by || from) || null, w = WEAPONS[d.w] || (a && a.def);
      if (d.to === myId) { if (player.alive && match.live) dealDamage(player, +d.dmg || 0, !!d.head, chest(player), true, a, w); }
      else if (n.host) { const b = by(d.to); if (b && b.isBot && !b.isRemote && b.alive && match.live) dealDamage(b, +d.dmg || 0, !!d.head, chest(b), true, a, w); }
      return true;
    }
    case 'dead': {
      const v = by(d.id || from); if (!v || v === player || !v.alive) return true;
      if (v.isRemote) v.die(); else { v.hp = 0; v.alive = false; v.deaths++; }
      const k2 = d.by ? by(d.by) || null : null;
      if (k2 === player) { sfx.kill(); hud.hit(!!d.head, true); stats.kills++; if (match.state === 'live') { dailyKill(!!d.head, WEAPONS[d.w]); matchXP.kills++; if (d.head) matchXP.heads++; } }
      onKilled(v, k2, WEAPONS[d.w] || null, !!d.head);
      return true;
    }
    case 'flag': if (!n.host) ctfApply(d.id ? by(d.id) || null : null); return true;
    case 'knock': if (d.to === myId) { if (player.alive) me.vel.add(V(d.v)); } else if (n.host) { const b = by(d.to); if (b && !b.isRemote) b.knock(V(d.v)); } return true;
    case 'launch': if (d.to === myId) { if (player.alive) me.launch(+d.v); } else if (n.host) { const b = by(d.to); if (b && !b.isRemote) b.launch(+d.v); } return true;
    case 'burn': if (d.to === myId && player.alive) player.burn(d.v[0], d.v[1], by(from)); else if (n.host) { const b = by(d.to); if (b && !b.isRemote) b.burn(d.v[0], d.v[1]); } return true;
    case 'chill': if (d.to === myId && player.alive) player.chill(+d.v[0] || 1, +d.v[1] || 1.5); else if (n.host) { const b = by(d.to); if (b && !b.isRemote) b.chill(+d.v[0] || 1, +d.v[1] || 1.5); } return true;
    case 'frz': if (d.to === myId && player.alive) { player.freeze(Math.min(3.2, +d.v || 1)); hud.toast('FROZEN'); } else if (n.host) { const b = by(d.to); if (b && !b.isRemote) b.freeze(Math.min(3.2, +d.v || 1)); } return true;
    case 'rs': if (!n.host) match.applyRoundStart(d.round, d.sc || {}, d.first); return true;
    case 're': if (!n.host) match.applyRoundEnd(d.win, d.sc || {}, d.final); return true;
    case 'pre': if (!n.host) match.applyFfaEnd(d.win); return true;
    case 'over': if (!n.host && match.state !== 'over') match.applyOver(d.win); return true;
    case 'pst': { // the host's heartbeat: round, clock, scores, flag
      if (n.host) return true;
      if (d.r > match.round && (d.s === 'countdown' || d.s === 'live')) match.applyRoundStart(d.r, d.sc || {}, d.first);
      else if (d.s === 'over' && match.state !== 'over') match.applyOver(d.w);
      if (match.state !== 'over') { if (d.sc) match.score = d.sc; if (d.c != null) match.clock = d.c; }
      for (const [id, k3, de, f] of d.k || []) { const a = by(id); if (a) { a.kills = k3; a.deaths = de; a.flagScore = f; } }
      if (isSD() && match.variant === 'ctf') { const h = d.f ? by(d.f) || null : null; if (h !== ctf.holder) ctfApply(h); }
      return true;
    }
  }
  return false;
}

// every step of a party match
function partyStep(dt) {
  const n = net, now = performance.now() / 1000;
  n.stepAt = performance.now();
  for (const a of match.actors) if (a.isRemote) { a.update(dt); tickStatus(a, dt); iceTint(a.model, a.alive ? iceLevel(a) : 0); }
  if (n.host && n.meLocked && !n.roundStarted) partyMaybeStart();
  n.pgT += dt; if (n.pgT >= 2) { n.pgT = 0; nsend('pg', { t: performance.now() }); }
  n.stT += dt;
  if (n.host && n.stT >= 1) {
    n.stT = 0;
    nsend('pst', { r: match.round, s: match.state, sc: match.score, c: +match.clock.toFixed(2), w: match.winner, first: match.lastSpreadFirst, f: ctf.holder ? ctf.holder.netId : null, k: match.actors.map((a) => [a.netId, a.kills || 0, a.deaths || 0, +(a.flagScore || 0).toFixed(2)]) });
  }
  n.snapT += dt;
  if (n.snapT >= 1 / PARTY_HZ) {
    n.snapT = 0;
    nsend('s', { t: +now.toFixed(3), p: v3(me.pos), y: +input.yaw.toFixed(3), pi: +input.pitch.toFixed(3), c: me.crouched ? 1 : 0, s: +me.hSpeed.toFixed(1), g: me.onGround ? 1 : 0, w: ws.def.id, a: player.alive ? 1 : 0 });
    if (n.host && bots.length) nsend('bs', { t: +now.toFixed(3), b: bots.map((b) => [b.netId, +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(3), +b.pitch.toFixed(3), b.mover.crouched ? 1 : 0, +b.mover.hSpeed.toFixed(1), b.mover.onGround ? 1 : 0, b.alive ? 1 : 0, b.held.id]) });
  }
  // someone silent for 15 s has gone (a hidden tab still sends keep-alives)
  for (const a of match.actors) if (a.isRemote && !a.isPuppet && now - a.lastMsg > 15) partyGone(n, a.netId);
  if (!n.host) { const h = n.byId.get(n.roster[0].id); if (!h || (h.isRemote && now - h.lastMsg > 15)) partyHostGone(n); }
}
// presence changed: anyone from the roster who isn't in the party any more has left
// (presence can blink while a tab is busy loading a map: someone counts as gone after 8 s missing, or at once on 'bye')
function partyPeers(n) {
  const here = new Set(n.party.members.map((m) => m.id)), now = performance.now() / 1000;
  n.absent = n.absent || {};
  for (const r of n.roster) {
    if (r.bot || r.id === myId) continue;
    if (here.has(r.id)) delete n.absent[r.id]; else if (n.absent[r.id] == null) n.absent[r.id] = now;
  }
}
function partyAbsent(n) {
  const now = performance.now() / 1000;
  for (const id in n.absent || {}) if (now - n.absent[id] > 8) { delete n.absent[id]; partyGone(n, id); }
}
function partyGone(n, id) {
  if (net !== n || id === myId) return;
  if (id === n.roster[0].id && !n.host) { partyHostGone(n); return; }
  const a = n.byId.get(id); if (!a || !a.isRemote || a.isPuppet) return;
  n.byId.delete(id);
  if (!n.started || !match) return;
  hud.toast(`${a.name.toUpperCase()} LEFT`);
  if (ctf.holder === a && n.host) ctfSet(null);
  a.alive = false; a.dispose(scene);
  match.actors = match.actors.filter((x) => x !== a);
  if (n.host && match.mode.rounds && match.state === 'live') { // their team may be out now
    const teams = new Set(match.actors.filter((x) => x.alive).map((x) => x.team));
    if (teams.size <= 1) match.endRound(teams.size ? [...teams][0] : -1, a, null);
  }
}
function partyHostGone(n) {
  if (net !== n || n.hostGone) return;
  n.hostGone = true;
  closeFlowUI();
  if (!n.started || !match || match.state === 'over') { clearMatch(); startMatch('range'); openParty(n.party.mode, { joinOnly: true }); if (party) { party.err = 'The host left, so the game ended.'; renderParty(); } return; }
  match.state = 'over';
  hud.big('HOST LEFT', 'The match has ended');
  setTimeout(() => { if (match && net === n) showResults(match.ranking ? match.ranking()[0] === player : false, 'the host left'); }, 1800);
}
// the host tells everyone when its bots swing a knife, and when the flag changes hands
function partySwing(bot, def) { if (net && net.party && net.host) nsend('swing', { w: def.id, by: bot.netId }); }
function partyFlag(a) { if (net && net.party && net.host) nsend('flag', { id: a ? a.netId : null }); }

// ---- search panel
let searchT0 = 0, waitIv = 0, searchInfo = { waiting: 1 };
function onlineStatus(t, info) { $('onStatus').textContent = t; if (info && info.waiting) searchInfo.waiting = info.waiting; }
function tickWait() {
  const sec = Math.floor((performance.now() - searchT0) / 1000);
  $('onWait').textContent = `${searchInfo.waiting} searching · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  $('onBot').classList.toggle('hidden', lastKind !== 'quick' || sec < 20); // nobody around: offer a bot
}
const stopWait = () => { clearInterval(waitIv); waitIv = 0; };
function openOnline() {
  $('online').classList.remove('hidden');
  $('onName').value = settings.name;
  $('onBackend').textContent = backend === 'supabase' ? '' : 'Local test mode: no server keys are set, so only other tabs in this browser can find you. See README to go online.';
  showOnlineIdle();
}
function closeOnline() { stopWait(); $('online').classList.add('hidden'); }
function showOnlineIdle() { stopWait(); $('onIdle').classList.remove('hidden'); $('onBusy').classList.add('hidden'); onlineStatus(''); }
function startSearch(kind, code) {
  const nm = ($('homeName').value || settings.name || '').trim().slice(0, 16); if (nm) settings.name = nm; applySettings();
  $('homeName').value = settings.name;
  lastKind = kind; searchInfo = { waiting: 1 };
  if (search) search.cancel();
  $('online').classList.remove('hidden'); $('onName').value = settings.name;
  $('onBackend').textContent = backend === 'supabase' ? '' : 'Local test mode: no server keys are set, so only other tabs in this browser can find you. See README to go online.';
  $('onIdle').classList.add('hidden'); $('onBusy').classList.remove('hidden'); $('onBot').classList.add('hidden');
  $('onCode').textContent = kind === 'room' ? code : '';
  searchT0 = performance.now(); stopWait(); waitIv = setInterval(tickWait, 500); tickWait();
  const s = search = findMatch(kind, { name: settings.name, hat: settings.hat, finisher: settings.finisher, lvl: progress.level, dev: input.device }, onlineStatus, code);
  s.promise.then((found) => { stopWait(); if (search !== s) { found.ch.leave(); return; } search = null; sfx.unlock(); beginOnline(found); })
    .catch((e) => { stopWait(); if (search !== s) return; search = null; if (e.message !== 'cancelled') { showOnlineIdle(); onlineStatus(e.message); } });
}
const cleanCode = (v) => (v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const joinWith = (v) => { const c = cleanCode(v); if (c.length !== 6) { onlineStatus('Room codes are 6 characters.'); $('homeCode').placeholder = '6 CHARACTERS'; $('homeCode').focus(); return; } sfx.ui(); startSearch('room', c); };
$('onQuick').onclick = () => { sfx.ui(); $('homeName').value = $('onName').value || $('homeName').value; startSearch('quick'); };
$('onCreate').onclick = () => { sfx.ui(); $('homeName').value = $('onName').value || $('homeName').value; startSearch('room', newCode()); };
$('onJoin').onclick = () => { $('homeName').value = $('onName').value || $('homeName').value; joinWith($('onJoinCode').value); };
const cancelSearch = () => { if (search) { search.cancel(); search = null; } if (net && !net.started) leaveOnline(); };
$('onCancel').onclick = () => { cancelSearch(); showOnlineIdle(); };
$('onClose').onclick = () => { cancelSearch(); closeOnline(); };
$('onBot').onclick = () => { cancelSearch(); closeOnline(); settings.mode = 'duel'; applySettings(); renderModes(); offlineFlow('duel'); };
// Home: name, quick match, rooms
$('homeName').value = settings.name;
$('homeName').oninput = () => { const v = $('homeName').value.trim().slice(0, 16); if (v) { settings.name = v; applySettings(); } };
$('homeBackend').textContent = backend === 'supabase' ? '' : 'Local test mode: only tabs of this browser can find each other';
$('homeQuick').onclick = () => { sfx.ui(); startSearch('quick'); };
$('homeCreate').onclick = () => { sfx.ui(); startSearch('room', newCode()); };
$('homeJoin').onclick = () => joinWith($('homeCode').value);
$('homeCode').onkeydown = (e) => { if (e.key === 'Enter') joinWith($('homeCode').value); };
input.onLockChange = ((prev) => (locked) => { prev(locked); if (locked) $('resume').textContent = 'Resume'; })(input.onLockChange);


// ---------- controller: aim assist, menus, device prompts
// Slight aim assist (controller only): the look stick slows near an enemy (friction), and while you
// move or turn the aim drifts a little toward their chest (magnetism). Off for mouse; toggle in Settings.
// Aim assist levels (controller only):
//  slight: slowdown near targets + a gentle pull while you move.
//  strong: lock-on tracking inside a wide cone (follows the target even with the stick still) and
//          bullet magnetism: ~90% of shots that leave near the target are bent onto its body.
const ASSIST = {
  slight: { cone: (d) => Math.max(0.045, Math.atan(1.1 / d)), fric: 0.62, fricAds: 0.5, rate: 2.2, rateAds: 3.2, k: 0.6, needMove: true, magnet: 0 },
  strong: { cone: (d) => Math.max(0.17, Math.atan(2.6 / d)), fric: 0.45, fricAds: 0.35, rate: 9, rateAds: 13, k: 1, needMove: false, magnet: 0.85 },
};
let assistTarget = null;
function aimAssist(dt, cmd) {
  input.assistMul = 1; assistTarget = null;
  const A = ASSIST[settings.aimAssist];
  if (!A || !ws.isGun && ws.def.kind !== 'melee') return;
  const e = eyePos(new THREE.Vector3()), f = lookDir();
  let best = null, bestA = Infinity;
  for (const t of targetsFor(player)) {
    if (!t.alive) continue;
    const c = chest(t), v = c.clone().sub(e), d = v.length();
    if (d > (ws.isGun ? Math.min(ws.def.range || 80, 80) : 4.5)) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, f.dot(v.clone().normalize()))));
    const cone = A.cone(d);
    if (ang < cone && ang < bestA && clearLine(e, c) && !proj.smokeBlocks(e, c)) { best = { t, c, v, d, cone }; bestA = ang; }
  }
  if (!best) return;
  assistTarget = best;
  const ads = ws.adsT > 0.5;
  input.assistMul = ads ? A.fricAds : A.fric; // friction
  if (A.needMove && !(input.padLookMag > 0.08 || Math.hypot(cmd.fwd, cmd.side) > 0.2)) return;
  // track where they'll be a moment from now so a strafing target doesn't drag behind the crosshair
  const lead = best.t.mover && best.t.mover.vel ? best.t.mover.vel.clone().setY(0).multiplyScalar(0.06) : new THREE.Vector3();
  const v = best.v.clone().add(lead);
  const wantYaw = Math.atan2(-v.x, -v.z), wantPitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
  let dy = wantYaw - input.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const edge = A.needMove ? 1 - bestA / best.cone : 1;
  const pull = Math.min(1, (ads ? A.rateAds : A.rate) * dt) * edge * A.k;
  input.yaw += dy * pull; input.pitch += (wantPitch - input.pitch) * pull * 0.8;
}
// Bullet magnetism (strong assist): bend each shot onto the locked target's body ~90% of the time.
function magnetize(dirs, origin, def) {
  const A = ASSIST[settings.aimAssist];
  if (!A || !A.magnet || input.device !== 'pad' || !assistTarget || !assistTarget.t.alive) return dirs;
  const t = assistTarget.t, speed = def.proj ? def.proj.speed : 0;
  return dirs.map((d) => {
    if (Math.random() > A.magnet) return d;
    const p = t.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.55 + Math.random() * 0.75, (Math.random() - 0.5) * 0.3));
    if (speed && t.mover && t.mover.vel) { const tt = p.distanceTo(origin) / speed; p.addScaledVector(t.mover.vel, tt); p.y += 0.5 * (def.proj.gravity || 0) * tt * tt; }
    return p.sub(origin).normalize();
  });
}

const padnav = new PadNav(input, {
  back: () => {
    if (!$('online').classList.contains('hidden')) { $('onClose').click(); return; }
    if (listening) { captureBind('Escape'); return; }
    const t = document.querySelector('#ltabs button[data-tab=home]'); if (t && !t.classList.contains('on')) t.click();
  },
  tab: (d) => {
    const tabs = [...document.querySelectorAll('#ltabs button')], i = tabs.findIndex((t) => t.classList.contains('on'));
    tabs[(i + d + tabs.length) % tabs.length].click(); sfx.ui(); padnav.cur = null;
  },
  start: () => {
    if (!$('results').classList.contains('hidden')) { $('rAgain').click(); return; }
    if (!$('resume').classList.contains('hidden')) $('resume').click(); else $('play').click();
  },
  ui: () => sfx.ui(),
});

// prompts follow the device you're using
input.onDevice = (d) => {
  document.body.classList.toggle('pad', d === 'pad');
  hud.slotKey = null; hud.padMode = d === 'pad'; hud.label = (a) => input.label(a);
  nsend('dev', d); // the opponent's top bar shows which one you're on
};
hud.label = (a) => input.label(a);

// Controller setup: learn which physical button is which (for pads that report an unusual layout)
let padSetup = null;
const SETUP_ORDER = ['GP_A', 'GP_B', 'GP_X', 'GP_Y', 'GP_LB', 'GP_RB', 'GP_LT', 'GP_RT', 'GP_SELECT', 'GP_START', 'GP_L3', 'GP_R3', 'GP_HOME'];
function startPadSetup() {
  padSetup = { i: 0, map: {}, prev: null };
  $('padSetup').classList.remove('hidden'); renderPadSetup();
}
function renderPadSetup() {
  const k = SETUP_ORDER[padSetup.i];
  $('psStep').textContent = `${padSetup.i + 1} / ${SETUP_ORDER.length}`;
  $('psBtn').textContent = PAD_NAMES[k];
  $('psHint').textContent = input.pad ? `Press ${PAD_NAMES[k]} on your controller` : 'Press any button on your controller to wake it up';
}
function padSetupFrame() {
  const pad = input.pad; input.takePadUI();
  if (!pad) return renderPadSetup();
  const now = pad.buttons.map((b) => b.pressed || b.value > 0.5);
  if (padSetup.prev) {
    const i = now.findIndex((on, j) => on && !padSetup.prev[j]);
    if (i >= 0) { padSetup.map[i] = SETUP_ORDER[padSetup.i]; sfx.ui(); padSetup.i++; if (padSetup.i >= SETUP_ORDER.length) return finishPadSetup(true); renderPadSetup(); }
  }
  padSetup.prev = now;
}
function finishPadSetup(save) {
  if (save) { PADCFG.custom = padSetup.map; savePadCfg(); sfx.unlock(); }
  padSetup = null; $('padSetup').classList.add('hidden'); renderPadCfg();
}
function renderPadCfg() {
  $('padLayout').textContent = PADCFG.custom ? 'Custom layout (from setup)' : input.pad ? (input.pad.mapping === 'standard' ? 'Standard layout' : 'Generic layout (your Pad Bench mapping)') : 'No controller detected yet';
  $('padAxes').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.ax === PADCFG.rightAxes));
}
$('psSkip').onclick = () => { padSetup.i++; if (padSetup.i >= SETUP_ORDER.length) finishPadSetup(true); else renderPadSetup(); };
$('psCancel').onclick = () => finishPadSetup(false);
$('padSetupBtn').onclick = () => startPadSetup();
$('padReset').onclick = () => { PADCFG.custom = null; savePadCfg(); renderPadCfg(); sfx.ui(); };
$('padAxes').querySelectorAll('button').forEach((b) => b.onclick = () => { PADCFG.rightAxes = b.dataset.ax; savePadCfg(); renderPadCfg(); sfx.ui(); });
addEventListener('gamepadconnected', () => { renderPadCfg(); hud.toast && hud.toast('CONTROLLER CONNECTED'); });
renderPadCfg();


// ---------- Ledge Lab (local test map for ledge snap): open the game with ?lab=ledge
function onLedgeSnap(rise) {
  sfx.land(3);
  if (!lab) return;
  lab.snaps++; lab.last = rise;
  hud.toast(`LEDGE SNAP · ${rise.toFixed(2)} m`);
  renderLab();
}
function renderLab() {
  if (!lab) return;
  $('labPanel').innerHTML = `<b>LEDGE LAB</b>
    <div>Ledge snap: <span class="${me.ledgeSnap ? 'on' : 'off'}">${me.ledgeSnap ? 'ON' : 'OFF'}</span> <kbd>L</kbd></div>
    <div>Forgiveness: <b>${(me.ledgeForgive ?? MOVE.ledgeForgive).toFixed(2)} m</b> <kbd>[</kbd> <kbd>]</kbd></div>
    <div>Snaps: <b>${lab.snaps}</b>${lab.last ? ` · last lifted ${lab.last.toFixed(2)} m` : ''}</div>
    <div class="muted">Jump peaks at 1.40 m · <kbd>P</kbd> back to start</div>`;
}
function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = 'rgba(16,18,22,.78)'; g.beginPath(); g.roundRect(4, 8, 504, 80, 18); g.fill();
  g.fillStyle = '#fff'; g.font = '600 40px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true })); sp.scale.set(3.8, 0.71, 1);
  return sp;
}
function enterLabMap() {
  if (match && !match.mode.range) startMatch('range');
  loadMap('ledgelab');
  for (const d of dummies) { d.model.visible = false; d.alive = false; }
  respawn();
}
function enterLab() {
  enterLabMap();
  me.ledgeSnap = true; me.ledgeForgive = MOVE.ledgeForgive;
  lab = { snaps: 0, last: 0, group: new THREE.Group() };
  for (const [x, y, z, text] of LEDGE_LAB.labels) { const sp = labelSprite(text); sp.position.set(x, y, z); lab.group.add(sp); }
  scene.add(lab.group);
  const el = document.createElement('div'); el.id = 'labPanel'; document.body.appendChild(el);
  // in the lab, Play (and Resume) drop you into the lab instead of starting a match on another map
  $('play').querySelector('span').textContent = 'Enter Ledge Lab';
  // Play enters the lab only with Practice Range picked; any other mode leaves the lab and plays normally
  const normalPlay = $('play').onclick, normalResume = $('resume').onclick;
  $('play').onclick = () => {
    if (settings.mode !== 'range') { exitLab(); $('play').onclick = normalPlay; $('resume').onclick = normalResume; normalPlay(); return; }
    if (map.id !== 'ledgelab') enterLabMap(); respawn(); input.lock();
  };
  $('resume').onclick = () => { if (lab && map.id !== 'ledgelab') enterLabMap(); input.lock(); };
  renderLab();
  addEventListener('keydown', (e) => {
    if (!lab || listening) return;
    if (e.code === 'KeyL') { me.ledgeSnap = !me.ledgeSnap; sfx.ui(); renderLab(); hud.toast(me.ledgeSnap ? 'LEDGE SNAP ON' : 'LEDGE SNAP OFF'); }
    if (e.code === 'BracketRight') { me.ledgeForgive = Math.min(1, +(me.ledgeForgive + 0.05).toFixed(2)); renderLab(); }
    if (e.code === 'BracketLeft') { me.ledgeForgive = Math.max(0.05, +(me.ledgeForgive - 0.05).toFixed(2)); renderLab(); }
  });
}

function exitLab() {
  if (!lab) return;
  scene.remove(lab.group); $('labPanel')?.remove();
  me.ledgeSnap = false; lab = null;
}

startMatch('range'); // boot into the practice range behind the lobby
if (new URLSearchParams(location.search).get('lab') === 'ledge') enterLab();

// Trampolines (map.pads: { x, z, r, y, vy }): landing on one throws you (or a bot) high into the air.
function bouncePads() {
  if (!map.pads) return;
  for (const m of [me, ...bots.map((b) => b.mover)]) {
    if (!m.onGround) continue;
    for (const p of map.pads) if (Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < p.r && Math.abs(m.pos.y - (p.y || 0)) < 0.35) { m.launch(p.vy || 16); if (m === me) sfx.pad(); if (p.drum && pk.live && inParkour()) pk.live.bounced(p); }
  }
}
// Teleporters (map.teleports: [{ a: [x, y, z], b: [x, y, z], r }]): step on one pad and you're on the other. You stay on
// the arrival pad until you step off it, so you don't bounce straight back.
function teleporters() {
  if (!map.teleports) return;
  for (const m of [me, ...bots.map((b) => b.mover)]) {
    let on = null;
    for (const t of map.teleports) for (const [p, q] of [[t.a, t.b], [t.b, t.a]]) {
      if (Math.hypot(m.pos.x - p[0], m.pos.z - p[2]) < (t.r || 0.6) && Math.abs(m.pos.y - p[1]) < 0.4) on = { p, q };
    }
    if (!on) { m.tpLock = null; continue; }
    if (m.tpLock || !m.onGround) continue;
    m.pos.set(on.q[0], on.q[1] + 0.01, on.q[2]); m.prevPos.copy(m.pos); m.vel.set(0, 0, 0);
    m.tpLock = on.q;
    if (m === me) sfx.pad();
  }
}

// the world on the canvas, through the effects chain (fx/post.js)
const NO_REFLECT = [impacts.fx.obj, impacts.holes, impacts.tracers];
let shadowTick = 0;
renderer.shadowMap.autoUpdate = false; // one shadow pass a frame at most, whatever else draws the scene
const drawWorld = (dt) => {
  if (post.level === 'high' || (shadowTick ^= 1)) renderer.shadowMap.needsUpdate = true; // below High: every second frame
  post.render(scene, camera, { sun, dt, hide: air.obj ? [...NO_REFLECT, air.obj] : NO_REFLECT });
};

// ---------- loop
const LOOP = {
  hz: 120,
  step(dt) {
    if (isRange() && input.consume('respawn')) respawn();
    const chatOK = !!(match && !match.mode.range && input.active), wantChat = input.consume('chat');
    if (chat.open) { if (chatOK) chat.frame(); else chat.close(); }
    else if (chatOK && wantChat) { if (input.device === 'pad') chat.openQuick(); else chat.openType(); }
    matchTime += dt;
    ws.cdCap = match && match.mode.range ? 1 : Infinity; // 1 s cooldowns only in the Practice Range, never in real modes
    godMode = !!(match && match.mode.range); // immortal only in the Practice Range, never in real modes
    if (match && !match.mode.range) match.update(dt);
    if (isSD()) sdStep(dt);
    const frozen = match && match.frozen, canAct = player.alive && !frozen && !(match && match.state === 'over');
    const cmd = input.active && canAct && !chat.open ? input.command() : { ...IDLE_CMD, yaw: input.yaw };
    if (canAct && input.device === 'pad') aimAssist(dt, cmd);
    if (!canAct) input.pressed.clear();
    if (debug.ads) cmd.adsHeld = true;
    if (debug.fire && canAct) { cmd.fireHeld = true; cmd.firePressed = true; }
    if (debug.strafe && canAct) { cmd.side = Math.sin(matchTime * 2.4) > 0 ? 1 : -1; cmd.fwd = 0; } // test: a player that dodges
    if (debug.move && canAct) { // test: scripted movement for the clip tool ({ fwd, crouch, jump }; crouch/jump press once, then hold)
      const m = debug.move; cmd.fwd = m.fwd ?? cmd.fwd; cmd.side = m.side ?? cmd.side;
      if (m.crouch) { cmd.crouchHeld = true; if (!m.c0) cmd.crouchPressed = m.c0 = true; }
      if (m.jump) { if (!m.j0) cmd.jumpPressed = cmd.jumpHeld = m.j0 = true; }
      if (m.hold) cmd.jumpHeld = true; // (test: keep jump held)
      if (m.use) { if (!m.u0) cmd.abilityPressed = m.u0 = true; } // (test: press E once)
    }
    if (debug.hold) { ws.state = debug.hold.state; ws.stateDur = 1; ws.timer = 1 - debug.hold.p; } // freeze an animation pose
    lastCmd = cmd;
    cmd.ads = ws.adsT > 0.35;
    // bots
    botCtx.time = matchTime; botCtx.live = !!match && match.live;
    // round won: moon gravity for everyone until the next round (floaty, much higher jumps), and the void can't kill
    const floaty = !!match && !match.mode.range && (match.state === 'roundEnd' || match.state === 'over');
    const MOON = 0.3;
    botCtx.floaty = floaty; me.gravityScale = floaty ? MOON : 1;
    for (const b of bots) b.mover.gravityScale = floaty ? MOON : 1;
    for (const b of bots) b.update(dt, botCtx);
    bouncePads(); teleporters();
    if (net && net.started) netStep(dt);
    otherSteps(dt);
    if (match && !match.mode.range) killcam.record(dt, matchTime, match.actors);
    if (player.burnT > 0) { player.burnT -= dt; player.burnTick += dt; if (player.burnTick >= 0.5) { player.burnTick -= 0.5; dealDamage(player, player.burnDps * 0.5, false, chest(player), true, player.burnBy || null); } }
    tickStatus(player, dt);
    if (net && net.remote) { tickStatus(net.remote, dt); iceTint(net.remote.model, net.remote.alive ? iceLevel(net.remote) : 0); }
    if (!player.alive) { proj.update(dt); updateShields(dt); bricks.update(dt); return; }
    ws.slowMul = slowOf(player) || 1; ws.frozen = isFrozen(player);
    if (ws.frozen && me.onGround) { me.vel.x = 0; me.vel.z = 0; } // frozen solid: no sliding either
    me.grip = 1; me.surfMul = 1; me.ride = null; // (parkour's ice, ice shoes and ziplines set these again each step)
    if (pk.live && inParkour()) pk.live.pre(dt, me, cmd); // moving platforms carry you, wind, boost pads, 301-on mechanics
    me.step(dt, cmd);
    ws.infinite = isRange() || isSD(); // (Sniper Deathmatch: infinite ammo)
    ws.tick(dt, pkUnarmed() ? { ...cmd, ...NO_COMBAT } : cmd, me, input);
    input.adsSensMul = 1 + (ws.def.adsSens - 1) * ws.adsT;
    if (me.stepOffset) fcam.onStep(me.stepOffset);
    // footsteps: one per stride while running on the ground (quiet when crouched, none while sliding)
    if (me.onGround && !me.sliding && me.hSpeed > 2.2) { stepT -= dt * me.hSpeed; if (stepT <= 0) { stepT = 2.6; sfx.step(me.crouched); } } else stepT = 0.4;
    fcam.onEvents(me.events);
    for (const e of me.events) { if (e.type === 'land') { sfx.land(e.v); if (e.v > 5) impacts.dust(me.pos, Math.min(1, e.v / 14)); } if (e.type === 'slide') { sfx.slide(); impacts.dust(me.pos, 0.5); } if (e.type === 'ledge') onLedgeSnap(e.v); }
    if (inParkour()) pkStep(dt);
    if (pk.live && inParkour() && !pk.done) { // spinning bars and laser gates
      const got = pk.live.post(dt, me);
      if (got) { hud.toast(got === 'laser' ? 'ZAPPED!' : 'KNOCKED OFF!'); sfx.hurt(); fcam.shake(0.01, 0.2); respawn(); }
    }
    if (!floaty && me.events.some((e) => e.type === 'fell')) { if (isRange()) respawn(); else { player.hp = 0; player.alive = false; player.deaths++; onKilled(player, null, null, false); } }
    // scythe dash: damages everything it passes through, once each
    if (dashHits) {
      dashHits.t -= dt;
      for (const dm of targetsFor(player)) if (dm.alive && !dashHits.set.has(dm) && chest(dm).distanceTo(me.pos.clone().setY(me.pos.y + 1)) < 1.7) { dashHits.set.add(dm); dealDamage(dm, dashHits.dmg, false, chest(dm)); }
      if (dashHits.t <= 0) dashHits = null;
    }
    if (pendingSlam && me.onGround) { doSlam(pendingSlam); pendingSlam = null; }
    if (ws.axeAway > 0) ws.axeAway -= dt;
    updateShields(dt);
    bricks.update(dt);
    lightHit.t -= dt; if (lightHit.dmg > 0 && lightHit.t <= 0) { nsend('hit', { dmg: +lightHit.dmg.toFixed(2), head: false, w: lightHit.w }); lightHit.dmg = 0; lightHit.t = 0.1; }
    const pad = proj.padAt(me.pos);
    if (pad) { me.launch(pad.launch); me.vel.x *= 1.15; me.vel.z *= 1.15; pad.cool = 0.4; sfx.pad(); fcam.shake(0.006, 0.15); }
    proj.update(dt);
    burnFires(dt);
    if (isRange() && !lab && !inParkour()) for (const d of dummies) d.update(dt, me.pos, (dm, n) => dealDamage(dm, n, false, chest(dm), true));
  },
  render(alpha, dt) {
    input.pollPad(dt);
    if (listening && listening.pad) { const ui = input.takePadUI(); const c = [...ui][0]; if (c) captureBind(c); }
    else if (padSetup) padSetupFrame();
    else if (!input.active) padnav.frame(dt);
    else {
      input.takePadUI();
      if (input.pressed.delete('GP_START')) { input.setPadPlaying(false); if (input.locked) document.exitPointerLock(); }
    }
    const workT0 = performance.now();
    if (!document.hidden) adaptResolution(dt);
    updateFinishers(dt);
    tickCosmetics(performance.now() / 1000);
    if (mapGroup.userData.tick) mapGroup.userData.tick(performance.now() / 1000, dt, camera.position); // live lava
    let thirdPerson = false;
    if (debug.cam) { camera.position.set(...debug.cam.at); camera.lookAt(...debug.cam.to); thirdPerson = true; } // test: a fixed camera
    else if (killcam.active) {
      // replay from the killer's eyes
      const frame = killcam.step(dt);
      if (frame) {
        applyKillcamFrame(frame);
        const k = frame.find((s) => s.a === killcam.play.killer);
        if (k) { killcamOrbit(k); thirdPerson = true; }
      } else {
        hud.killcam(null);
        playerSoldier.group.visible = false;
        for (const b of bots) if (b.alive) b.model.visible = true;
        if (net && net.remote) net.remote.model.visible = net.remote.alive;
      }
    }
    if (!thirdPerson && !player.alive && match && !match.mode.range) {
      // spectate a living teammate (or float above your body)
      if (!spectate || !spectate.alive) spectate = match.alliesOf(player)[0] || null;
      if (spectate) { const e = spectate.eye(); camera.position.copy(e); camera.rotation.set(spectate.pitch, spectate.yaw, 0); hud.spectate(spectate.name); }
      else { camera.position.set(me.pos.x, me.pos.y + 6, me.pos.z + 6); camera.lookAt(me.pos); hud.spectate(null); }
      thirdPerson = true;
    }
    if (!thirdPerson) {
      fcam.zoom = 1 + (ws.def.adsZoom - 1) * ws.adsT;
      fcam.update(me, input, alpha, dt);
      hud.spectate(null);
    }
    vm.setWeapon(ws.def);
    vm.hidden = thirdPerson || !player.alive || pkUnarmed() || (!!ws.def.scope && ws.adsT > 0.85 && settings.aimAnim !== false); // scoped: the HUD scope replaces the gun
    const look = input.takeLook();
    if (hitStopT > 0) hitStopT -= dt; else vm.update(dt, ws, me, fcam, look);
    const ptScale = renderer.domElement.height * 0.5 * camera.projectionMatrix.elements[5]; // pixels per metre at 1 m
    impacts.update(dt, ptScale);
    hud.update(dt, ws, camera);
    hud.health(player.hp, player.maxHp, player.alive);
    hud.ping(net && net.started && net.rtt != null ? net.rtt : null);
    hud.root.classList.toggle('dead', !player.alive);
    if (match && !match.mode.range) hud.round(match, player); else hud.round(null);
    if (ctf.site) { ctf.site.update(dt, ctf.holder, ctf.holder === player); hud.flagCarrier(ctf.holder === player && player.alive); }
    if (document.body.classList.contains('sdMode') !== isSD()) document.body.classList.toggle('sdMode', isSD());
    const hs = me.hSpeed;
    if (hs > peak || (peakT += dt) > 3) { peak = hs; peakT = 0; }
    hist[histI] = hs; histI = (histI + 1) % 220;
    $('spd').textContent = hs.toFixed(1);
    $('state').textContent = me.state;
    $('peak').textContent = 'peak ' + peak.toFixed(1);
    fpsN++; fpsT += dt;
    if (fpsT > 0.5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' fps · ' + (CAP.last || 0).toFixed(1) + ' ms · ' + Math.round(PR.cur * 100) + '%'; fpsN = 0; fpsT = 0; drawGraph(); }
    camera.updateMatrixWorld();
    sfx.listen(camera);
    music.setMood(match && !match.mode.range && match.state === 'live' ? 'fight' : 'calm');
    tickHitFx(dt); applyHitShake();
    sky.tick(dt); air.update(dt, camera.position, ptScale);
    drawWorld(dt);
    restoreHitShake();
    renderer.clearDepth();
    if (vm.def && vm.def.glass && !vm.hidden) prepareGlass(renderer, performance.now() / 1000);
    vm.render(renderer);
    releaseGlass();
    if (!settings.perf && vm.hasGlow()) renderGlow(renderer, vm.scene, vm.cam); // real glow for glowing parts in hand (off in Performance mode)
    capCheck(dt, performance.now() - workT0);
  },
};
const LOOP_CTL = startLoop(LOOP);


// ---------- debug / automation hooks
// BDN.sim(fn, seconds): runs the mover headless at 120 Hz with fn(t, mover) -> partial command,
// returns a trace. Used to verify the movement numbers.
window.BDN = { THREE, sfx, renderer, scene, sun, PR, loop: LOOP_CTL,
  me, input, MOVE, respawn, ws, dummies, GLOW, dealDamage, hud, chat, WEAPONS, hitscan, debug, proj, vm, camera, impacts, sky, post, applySettings,
  get loadout() { return loadout; }, offlineFlow, startSearch, pickScreen, loading,
  get match() { return match; }, get net() { return net; }, fcam, progress, renderLevel, get bots() { return bots; }, player, startMatch, get nav() { return nav; }, killcam, settings, loadMap, get map() { return map; }, world,
  set god(v) { godMode = v; }, botCtx, pk, pkLoad, parkourCustom, ctf, partyVote,
  // test: a Sniper Deathmatch game with no vote (variant, map)
  sdTest(variant, mapId) { start.classList.add('hidden'); startMatch('sniper', { defer: true }); loadMap(mapId); match.ctx.map = map; match.setVariant(variant, SD_VARIANTS[variant]); sdSetup(); match.startRound(); }, // (parkour: pk.save.unlocked = 300; pkLoad(n))
  // headless: run the full game step for `sec` seconds of game time
  run(sec) { for (let i = 0; i < sec * 120; i++) LOOP.step(1 / 120); },
  // GPU-synced cost of one full frame (world + viewmodel), in ms
  bench(n = 30) {
    const gl = renderer.getContext(), px = new Uint8Array(4), info = renderer.info;
    info.autoReset = false; info.reset(); drawWorld(1 / 60); const once = { drawCalls: info.render.calls, triangles: info.render.triangles }; info.autoReset = true;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { drawWorld(1 / 60); renderer.clearDepth(); vm.render(renderer); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return { msPerFrame: +((performance.now() - t0) / n).toFixed(2), ...once };
  },
  // Headless time-to-kill: stand at `dist` m from a dummy, aim at chest (or head), hold fire.
  // `w` = weapon id (or slot index). Projectiles and burn are simulated too.
  ttk(w, { dist = 10, head = false, ads = true, time = 3 } = {}) {
    const d = dummies[0], dt = 1 / 120;
    if (typeof w === 'string') { const lo = loadout.slice(); lo[SLOTS.indexOf(WEAPONS[w].slot)] = w; ws.setLoadout(lo); w = SLOTS.indexOf(WEAPONS[w].slot); }
    // open lane along the south wall (z = -18.5), clear from x = -19.5 to 19.5
    d.alive = true; d.hp = 100; d.pos.set(10, 0, -18.5); d.home.copy(d.pos); d.move = null; d.burnT = 0; d.knockV = null;
    me.spawn(10 - dist, 0, -18.5); me.onGround = true;
    ws.switchTo(w); ws.cur = w; ws.setState('ready'); ws.slot.mag = ws.def.mag; ws.slot.reserve = 99; ws.adsT = ads && ws.isGun ? 1 : 0; ws.cd = 0; ws.recoilAccum = 0; ws.shots = 0; ws.bloom = 0; ws.spinT = ws.def.spinUp || 0;
    input.yaw = -Math.PI / 2;
    input.pitch = Math.atan2((head ? 1.72 : 1.15) - fcam.eye, dist);
    const pitch0 = input.pitch;
    const fired = [];
    let t = 0, prevMag = ws.slot.mag, deadAt = null, swings = 0;
    for (; t < time && deadAt === null; t += dt) {
      if (ws.def.kind === 'melee') input.pitch = pitch0;
      const cmd = { ...IDLE_CMD, fireHeld: true, firePressed: ws.def.kind === 'semi' || ws.def.kind === 'pump' || ws.def.kind === 'burst' || ws.def.kind === 'proj', adsHeld: ads && ws.isGun, yaw: input.yaw };
      const st = ws.state;
      ws.tick(dt, cmd, me, input);
      if (ws.state === 'swing' && st !== 'swing') { swings++; fired.push(+t.toFixed(3)); }
      if (ws.isGun && ws.slot.mag < prevMag) { fired.push(+t.toFixed(3)); prevMag = ws.slot.mag; }
      if (ws.isGun) prevMag = ws.slot.mag;
      proj.update(dt);
      d.update(dt, me.pos, (dm, n) => dealDamage(dm, n, false, chest(dm), true));
      if (!d.alive) deadAt = +t.toFixed(3);
    }
    const r = { weapon: ws.def.name, killed: deadAt !== null, ttk: deadAt, shots: fired.length, hpLeft: Math.round(d.hp) };
    ws.setLoadout(loadout);
    return r;
  },
  sim(fn, seconds, opts = {}) {
    const dt = 1 / 120, out = [];
    let prev = {};
    for (let i = 0, t = 0; t < seconds; i++, t = i * dt) {
      const c = { fwd: 0, side: 0, jumpHeld: false, crouchHeld: false, yaw: input.yaw, ads: false, ...fn(t, me) };
      c.jumpPressed = c.jumpHeld && !prev.jumpHeld;
      c.crouchPressed = c.crouchHeld && !prev.crouchHeld;
      prev = c;
      me.step(dt, c);
      if (opts.every === undefined || i % opts.every === 0) out.push({ t: +t.toFixed(3), hs: +me.hSpeed.toFixed(2), y: +me.pos.y.toFixed(2), x: +me.pos.x.toFixed(2), st: me.state, ev: me.events.map((e) => e.type).join(',') });
    }
    return out;
  },
};
