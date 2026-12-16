// Shared harness for the tools/check scripts: opens the game in headless Chrome, drops into the Practice Range
// and puts any weapon in hand. Needs the dev server (npm run dev) on http://localhost:5173 (or BDN_URL).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT = path.join(ROOT, '.checks'); // gitignored: baseline, latest run, clips
export const URL = process.env.BDN_URL || 'http://localhost:5173/';
const MAC = process.platform === 'darwin';
const CHROME = process.env.CHROME || (MAC ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/opt/pw-browsers/chromium'); // (Linux: the cloud box's Chromium)

// slot index in the loadout for each weapon slot
const SLOT_INDEX = { primary: 0, secondary: 1, melee: 2, utility: 3 };

export function arg(name, def) { // --name value  or  --flag
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}

// Launch Chrome on the game. { w, h }: viewport. clock: install Playwright's fake clock before the page loads,
// so time only moves when you call page.clock.runFor(ms) (used for frame-exact clips).
export async function launch({ w = 480, h = 480, clock = false } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, args: MAC ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  // seeded Math.random (window.__seed(n) restarts it), so spread, flashes and debris come out the same every run
  await page.addInitScript(() => {
    let s = 1;
    Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__seed = (n) => { s = n | 0; };
  });
  if (clock) { await page.clock.install(); page._fakeClock = true; }
  try { await page.goto(URL); } catch (e) { await browser.close(); throw new Error(`can't open ${URL} — is the dev server running (npm run dev)?`); }
  if (clock) { // let the game boot on the fake clock
    for (let i = 0; i < 300; i++) { await page.clock.runFor(100); if (await page.evaluate(() => !!(window.BDN && BDN.startMatch))) break; await page.waitForTimeout(20); }
    await page.clock.runFor(2500);
    await page.clock.pauseAt(await page.evaluate((ms) => Date.now() + ms, MAC ? 10 : 1000)); // from here on time moves only on runFor (a screenshot would otherwise let it run)
  } else {
    await page.waitForFunction(() => window.BDN && BDN.startMatch, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
  }
  return { browser, page, errors };
}

// Into the Practice Range with everything unlocked; the game thinks it has focus (no click-to-play screen).
export async function openRange(page, { hud = true } = {}) {
  await page.evaluate(() => { BDN.progress.unlockAll = true; BDN.startMatch('range'); });
  await settle(page, 600);
  await page.evaluate((hud) => {
    const st = document.getElementById('chk-style') || Object.assign(document.createElement('style'), { id: 'chk-style' });
    BDN.renderer.domElement.id = BDN.renderer.domElement.id || 'chk-gl';
    const gl = '#' + BDN.renderer.domElement.id; // only the game's own canvas (not the speed graph etc.)
    st.textContent = '#start{display:none!important}' + (hud ? '' : ` body *:not(${gl}){visibility:hidden!important} ${gl}{visibility:visible!important}`);
    document.head.appendChild(st);
    try { Object.defineProperty(BDN.input, 'active', { get: () => true, configurable: true }); } catch (e) {}
  }, hud);
}

// Put weapon `id` in hand (its own loadout slot), optionally with a skin / wrap, standing at the spawn looking at
// `yaw`/`pitch`. Returns the weapon's slot ('primary' | 'secondary' | 'melee' | 'utility').
export async function equip(page, id, { skin = null, wrap = null, yaw = 2.6, pitch = 0.1 } = {}) {
  const slot = await page.evaluate(({ id, skin, wrap, yaw, pitch, SLOT_INDEX }) => {
    const d = BDN.WEAPONS[id];
    if (!d) throw new Error('no weapon ' + id);
    const cos = { ...(BDN.vm.cos || {}) };
    if (skin !== null || wrap !== null) {
      if (skin !== null) { cos.skins = { ...(cos.skins || {}), [id]: skin }; BDN.settings.skins = { ...(BDN.settings.skins || {}), [id]: skin }; } // (the settings too: a skin's inspect timing comes from there)
      if (wrap !== null) cos.wrap = wrap;
      BDN.vm.setCosmetics(cos);
    }
    BDN.debug.hold = null;
    const i = SLOT_INDEX[d.slot] ?? 2;
    const lo = BDN.loadout.slice(); lo[i] = id;
    BDN.ws.setLoadout(lo); BDN.ws.switchTo(i, true); BDN.ws.setState('ready');
    return d.slot;
  }, { id, skin, wrap, yaw, pitch, SLOT_INDEX });
  await reset(page, { yaw, pitch, seed: id + (skin || '') });
  await settle(page, 900);
  return slot;
}

// Back to the spawn, standing still, looking at yaw/pitch, with nothing left over from earlier shots (bullet holes,
// tracers, flares, rockets, fires, smoke) and the random numbers restarted from `seed`, so a shot looks the same
// whatever ran before it.
export async function reset(page, { yaw = 2.6, pitch = 0.1, seed = '' } = {}) {
  await page.evaluate(({ yaw, pitch, seed }) => {
    BDN.respawn && BDN.respawn();
    BDN.me.vel.set(0, 0, 0);
    const im = BDN.impacts;
    if (im) { for (const m of im.decals) im.scene.remove(m); for (const l of im.live) im.scene.remove(l.obj); im.decals.length = 0; im.live.length = 0; }
    if (BDN.proj && BDN.proj.clear) BDN.proj.clear();
    let h = 7; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) | 0; window.__seed && window.__seed(h);
    BDN.input.yaw = yaw; BDN.input.pitch = pitch;
  }, { yaw, pitch, seed });
}

// Freeze the item in hand at point p (0..1) of an animation state ('swing', 'inspect', 'reload', 'ability',
// 'equip', 'throw', ...), or release it with state = null.
export async function freeze(page, state, p = 0.5) {
  await page.evaluate(({ state, p }) => { BDN.debug.hold = state ? { state, p } : null; if (!state) BDN.ws.setState('ready'); }, { state, p });
  await settle(page, 250);
}

// Wait real time, or move the fake clock if one is installed.
// On the fake clock waits are whole 16 ms frames, so after sync() every shot lands on the same loop tick.
export async function settle(page, ms) {
  if (page._fakeClock) await page.clock.runFor(Math.max(1, Math.round(ms / 16)) * 16); else await page.waitForTimeout(ms);
}

// Line the game loop up with the next animation frame: no leftover time carried in from earlier, so what follows
// steps the same way whatever ran before it (fake clock only).
export async function sync(page) {
  if (!page._fakeClock) return;
  await page.evaluate(() => { window.__synced = false; requestAnimationFrame(() => { BDN.loop && BDN.loop.sync(); window.__synced = true; }); });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__synced)); i++) await page.clock.runFor(1);
  if (!(await page.evaluate(() => window.__synced))) throw new Error("sync: no animation frame");
}

// The playable weapons (no removed ones, no skin-only variants), grouped by slot order.
export async function weaponList(page) {
  return page.evaluate(() => Object.values(BDN.WEAPONS).filter((d) => !d.removed && !d.skin)
    .sort((a, b) => ['primary', 'secondary', 'melee', 'utility'].indexOf(a.slot) - ['primary', 'secondary', 'melee', 'utility'].indexOf(b.slot))
    .map((d) => ({ id: d.id, slot: d.slot, kind: d.kind, ability: d.ability && !d.ability.passive ? d.ability.key : null, mag: !!d.mag })));
}

export function mkdir(p) { fs.mkdirSync(p, { recursive: true }); return p; }
