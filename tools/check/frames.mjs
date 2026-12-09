// Split an animated .webp / .gif (e.g. a reference clip) into frames, decoded by Chrome, and tile them into a
// contact sheet with each frame's time, to read a move frame by frame.
//
//   node tools/check/frames.mjs "<clip.webp>" [--cols 6] [--every 1] [--width 220] [--from s] [--to s] [--out dir]
//
// Writes <out>/<name>/f_000.png ... and <out>/<name>_sheet.png (default out: .checks/refs). Prints frame times.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { arg, OUT, mkdir } from './lib.mjs';

const file = process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
if (!file) { console.log('usage: node tools/check/frames.mjs <clip.webp|gif> [--cols 6] [--every 1] [--width 220]'); process.exit(1); }
const cols = +arg('cols', 6), every = +arg('every', 1), width = +arg('width', 220), from = +arg('from', 0), to = +arg('to', 1e9);
const name = path.basename(file).replace(/\.[^.]+$/, '').trim().replace(/\s+/g, '_');
const dir = mkdir(path.join(arg('out', path.join(OUT, 'refs')), name));
for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
const type = file.toLowerCase().endsWith('.gif') ? 'image/gif' : 'image/webp';
const b64 = fs.readFileSync(file).toString('base64');

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const page = await browser.newPage();
  // ImageDecoder only exists on secure pages: serve a blank one from a localhost address (counts as secure)
  await page.route('http://localhost:9/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#111"></body>' }));
  await page.goto('http://localhost:9/');
  const res = await page.evaluate(async ({ b64, type, every, from, to }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dec = new ImageDecoder({ data: bytes, type });
    await dec.tracks.ready;
    const n = dec.tracks.selectedTrack.frameCount, out = [];
    let t = 0;
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      const dur = (image.duration || 0) / 1e6, at = t; t += dur;
      if (i % every || at < from - 1e-6 || at > to + 1e-6) { image.close(); continue; }
      const c = new OffscreenCanvas(image.displayWidth, image.displayHeight);
      c.getContext('2d').drawImage(image, 0, 0); image.close();
      const blob = await c.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
      out.push({ i, at: +at.toFixed(3), png: btoa(s), w: c.width, h: c.height });
    }
    return { n, total: +t.toFixed(3), frames: out };
  }, { b64, type, every, from, to });
  for (const f of res.frames) fs.writeFileSync(path.join(dir, `f_${String(f.i).padStart(3, '0')}.png`), Buffer.from(f.png, 'base64'));
  // contact sheet
  const cells = res.frames.map((f) => `<figure><img src="data:image/png;base64,${f.png}"><figcaption>#${f.i} · ${f.at.toFixed(2)}s</figcaption></figure>`).join('');
  await page.setViewportSize({ width: cols * (width + 6) + 10, height: 300 });
  await page.setContent(`<style>body{margin:4px;background:#111;font:12px system-ui;color:#fff;display:grid;grid-template-columns:repeat(${cols},${width}px);gap:6px}
    figure{margin:0}img{width:${width}px;display:block}figcaption{padding:2px 0}</style>${cells}`);
  const sheet = path.join(path.dirname(dir), name + '_sheet.png');
  await page.screenshot({ path: sheet, fullPage: true });
  console.log(`${res.n} frames, ${res.total}s, ${res.frames[0] ? res.frames[0].w + 'x' + res.frames[0].h : ''}; kept ${res.frames.length}\nsheet: ${sheet}`);
} finally { await browser.close(); }
