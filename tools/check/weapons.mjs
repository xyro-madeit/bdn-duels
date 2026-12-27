// One-command look at every weapon in hand: the resting hold plus a frozen frame of its main moves
// (fire/swing, reload, inspect, ability), on a fake clock so every run is frame-for-frame the same.
// Compares each shot with the last accepted run and flags what changed, plus any console errors.
//
//   npm run check                       check every weapon
//   npm run check -- --only scythe,knife   just these
//   npm run check -- --skins            also every knife and scythe skin
//   npm run check -- --accept           take this run as the new baseline
//   npm run check -- --only a,b --part 1   its own latest-1/ and report-1.*, so several groups can run at the same time
//
// Output: .checks/latest/*.png, .checks/report.png (contact sheet, changed shots outlined in red),
// .checks/report.txt. Baseline: .checks/baseline/. Exit code 1 when something changed or errored.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openRange, equip, freeze, reset, settle, sync, weaponList, arg, OUT, mkdir } from './lib.mjs';

const SIZE = +arg('size', 320);
const only = arg('only') ? String(arg('only')).split(',') : null;
const PART = arg('part') ? '-' + arg('part') : '';
const LATEST = mkdir(path.join(OUT, 'latest' + PART)), BASE = path.join(OUT, 'baseline');
const THRESH = +arg('threshold', 0.5); // % of pixels that must differ before a shot counts as changed
for (const f of fs.readdirSync(LATEST)) fs.unlinkSync(path.join(LATEST, f));

// which frozen frames to take for each weapon
function shotsFor(w) {
  const s = [['hold', null, 0]];
  if (w.slot === 'melee') s.push(['swing', 'swing', 0.45]);
  else if (w.slot !== 'utility') s.push(['fire', 'fire', 0]);
  if (w.mag && w.slot !== 'utility') s.push(['reload', 'reload', 0.5]);
  s.push(['inspect', 'inspect', 0.45]);
  if (w.ability && w.slot === 'melee') s.push(['ability', 'ability', 0.3]);
  return s;
}

const { browser, page, errors } = await launch({ w: SIZE, h: SIZE, clock: true });
const results = [];
try {
  await openRange(page, { hud: false });
  let list = await weaponList(page);
  if (only) list = list.filter((w) => only.includes(w.id));
  const jobs = list.map((w) => ({ w, skin: null }));
  const skinPairs = await page.evaluate(async () => { const m = await import('/src/progression/skins.js'); return Object.entries(m.SKINS).flatMap(([wid, s]) => Object.keys(s).filter((k) => k !== 'none').map((k) => [wid, k])); });
  const hasSkins = new Set(skinPairs.map(([wid]) => wid));
  if (arg('skins')) for (const [wid, k] of skinPairs) { const w = list.find((x) => x.id === wid); if (w) jobs.push({ w, skin: k }); }
  for (const { w, skin } of jobs) {
    const before = errors.length;
    await equip(page, w.id, { skin: skin || (hasSkins.has(w.id) ? 'none' : null) }); // the plain weapon unless a skin is asked for
    const tag = w.id + (skin ? '-' + skin : '');
    for (const [name, state, p] of shotsFor(w)) {
      await freeze(page, null); await reset(page, { seed: tag + name }); await settle(page, 400); await sync(page); // each shot starts fresh, on a frame boundary
      if (state === 'fire') { // a real shot (recoil, flash): fire one frame, look 50 ms later
        await freeze(page, null);
        await page.evaluate(() => { BDN.debug.fire = true; }); await settle(page, 16);
        await page.evaluate(() => { BDN.debug.fire = false; }); await settle(page, 32);
      } else await freeze(page, state, p);
      const file = `${tag}__${name}.png`;
      await page.screenshot({ path: path.join(LATEST, file) });
      results.push({ file, tag, name, errors: [] });
    }
    await freeze(page, null);
    const errs = errors.slice(before);
    if (errs.length) results.filter((r) => r.tag === tag).forEach((r) => { r.errors = errs; });
  }

  // compare with the baseline (in a blank page: draw both, count pixels that moved noticeably)
  const cmp = await browser.newPage();
  for (const r of results) {
    const bp = path.join(BASE, r.file);
    if (!fs.existsSync(bp)) { r.diff = null; continue; }
    const a = 'data:image/png;base64,' + fs.readFileSync(path.join(LATEST, r.file)).toString('base64');
    const b = 'data:image/png;base64,' + fs.readFileSync(bp).toString('base64');
    r.diff = await cmp.evaluate(async ([a, b]) => {
      const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return 100;
      const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const da = px(ia), db = px(ib); let n = 0;
      for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 40) n++;
      return +(100 * n / (da.length / 4)).toFixed(2);
    }, [a, b]);
  }

  // contact sheet
  const cells = results.map((r) => {
    const changed = r.diff !== null && r.diff > THRESH, bad = r.errors.length > 0;
    const label = `${r.tag} · ${r.name}${r.diff === null ? ' · new' : changed ? ` · ${r.diff}% changed` : ''}${bad ? ' · ERRORS' : ''}`;
    const src = 'data:image/png;base64,' + fs.readFileSync(path.join(LATEST, r.file)).toString('base64');
    return `<figure class="${changed || bad ? 'hot' : ''}"><img src="${src}"><figcaption>${label}</figcaption></figure>`;
  }).join('');
  await cmp.setViewportSize({ width: 6 * 210 + 20, height: 400 });
  await cmp.setContent(`<style>body{margin:8px;background:#111;font:11px system-ui;color:#ddd;display:grid;grid-template-columns:repeat(6,200px);gap:10px}
    figure{margin:0;border:3px solid #333}figure.hot{border-color:#f33}img{width:194px;display:block}figcaption{padding:3px;white-space:nowrap;overflow:hidden}</style>${cells}`);
  await cmp.screenshot({ path: path.join(OUT, `report${PART}.png`), fullPage: true });

  const changed = results.filter((r) => r.diff !== null && r.diff > THRESH), errd = results.filter((r) => r.errors.length), fresh = results.filter((r) => r.diff === null);
  const lines = [`${results.length} shots of ${jobs.length} items`, `changed: ${changed.length}`, ...changed.map((r) => `  ${r.file}  ${r.diff}%`),
    `new (no baseline): ${fresh.length}`, `with errors: ${errd.length}`, ...[...new Set(errd.map((r) => r.tag))].map((t) => `  ${t}: ${results.find((r) => r.tag === t).errors.join(' | ')}`)];
  fs.writeFileSync(path.join(OUT, `report${PART}.txt`), lines.join('\n') + '\n');
  console.log(lines.join('\n') + `\nsheet: ${path.join(OUT, `report${PART}.png`)}`);

  if (arg('accept')) {
    mkdir(BASE);
    for (const r of results) fs.copyFileSync(path.join(LATEST, r.file), path.join(BASE, r.file));
    console.log(`baseline updated (${results.length} shots)`);
  } else if (changed.length || errd.length) process.exitCode = 1;
} finally { await browser.close(); }
