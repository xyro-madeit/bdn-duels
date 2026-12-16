// Saves every parkour piece as a GLB: node tools/maps/export_parkour.mjs <outdir>  (needs the dev server)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] || '.checks/parkour_kit';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : [] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto((process.env.BDN_URL || 'http://localhost:5173/') + 'textures/stud.png'); // (any page of the dev server, not the game)
await page.waitForTimeout(500);
const files = await page.evaluate(async () => (await import('/tools/maps/parkour_kit.js')).exportAll());
for (const [name, b64] of Object.entries(files)) {
  const f = path.join(dir, (name === '_all' ? 'parkour_kit_all' : name) + '.glb');
  fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  console.log(f, Math.round(fs.statSync(f).size / 1024) + ' KB');
}
await browser.close();
