// Photographs every map from its spawns (and, with --bots, a character line-up) and times a frame on each.
//   node tools/check/maps.mjs [--only arena,harbor] [--out .checks/maps] [--w 1280 --h 720] [--gfx high|medium|low]
import fs from 'node:fs';
import path from 'node:path';
import { launch, openRange, settle, arg, OUT, mkdir } from './lib.mjs';

const only = arg('only', ''), out = mkdir(path.resolve(String(arg('out', path.join(OUT, 'maps')))));
const { browser, page, errors } = await launch({ w: +arg('w', 1280), h: +arg('h', 720) });
await openRange(page, { hud: false });
const gfx = arg('gfx', '');
if (gfx) await page.evaluate((g) => { BDN.settings.gfx = g; BDN.applySettings && BDN.applySettings(); }, gfx);
const ids = only ? String(only).split(',') : ['range', 'arena', 'courtyard', 'crateyard', 'crossroads', 'halls', 'harbor', 'quarry', 'rooftops', 'snowbridge', 'warehouse'];
const rows = [];
for (const id of ids) {
  const has = await page.evaluate((id) => { if (id !== 'range') { BDN.loadMap(id); } BDN.respawn(); BDN.input.pitch = -0.02; return BDN.map.id; }, id);
  // --wide: from a corner above the map instead of a spawn
  if (arg('wide', false)) await page.evaluate(() => { const h = (BDN.map.size || 40) * 0.36; BDN.debug.cam = BDN.map.id === 'halls' ? null : { at: [h, BDN.map.id === 'arena' ? 6 : 7, h * 0.72], to: [-h * 0.3, 0.5, -h * 0.2] }; });
  await settle(page, 700);
  await page.screenshot({ path: path.join(out, id + '.png') });
  const b = await page.evaluate(() => { const gl = BDN.renderer.getContext(); const f = BDN.benchFrame || null; return BDN.bench(25); });
  rows.push({ id, map: has, ...b });
}
console.table(rows);
fs.writeFileSync(path.join(out, 'bench.json'), JSON.stringify(rows, null, 1));
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 8));
await browser.close();
