// Record one move frame by frame on a fake clock, so every frame is exactly 1/fps apart however slow the
// machine is. Makes an mp4 (and a contact sheet) to look at motion and timing.
//
//   node tools/check/clip.mjs <weapon> <action> [--skin id] [--wrap id] [--fps 60] [--dur 1.0] [--lead 0.1]
//                                               [--size 480] [--hud] [--out name] [--clicks n --gap s]
//   action: ability | fire | swing | inspect | reload | equip | idle | jump | run | slide | runjump
//   e.g.    node tools/check/clip.mjs scythe ability
//
// Writes .checks/clips/<name>.mp4 and <name>_sheet.png (every 4th frame).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openRange, equip, arg, OUT, mkdir } from './lib.mjs';

const [id, action = 'idle'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
if (!id) { console.log('usage: node tools/check/clip.mjs <weapon> <action> [--skin id] [--fps 60] [--dur 1.0]'); process.exit(1); }
const fps = +arg('fps', 60), dur = +arg('dur', 1.0), lead = +arg('lead', 0.1), size = +arg('size', 480);
const name = arg('out', `${id}${arg('skin') ? '-' + arg('skin') : ''}_${action}`);
const dir = mkdir(path.join(OUT, 'clips', name + '_frames'));
for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));

const { browser, page, errors } = await launch({ w: size, h: size, clock: true });
try {
  await openRange(page, { hud: !!arg('hud') });
  await equip(page, id, { skin: arg('skin', null), wrap: arg('wrap', null) });
  const step = 1000 / fps, n = Math.round((dur + lead) * fps);
  let k = 0;
  const shot = async () => { await page.screenshot({ path: path.join(dir, `f_${String(k++).padStart(4, '0')}.png`) }); };
  for (let i = 0; i < Math.round(lead * fps); i++) { await page.clock.runFor(step); await shot(); }
  await page.evaluate(([action, clicks, gap]) => {
    const ws = BDN.ws, d = ws.def;
    if (action === 'ability') ws.tryAbility();
    else if (action === 'fire' || action === 'swing') { // --clicks n --gap s: click again every gap seconds
      for (let i = 0; i < clicks; i++) setTimeout(() => { BDN.debug.fire = true; setTimeout(() => { BDN.debug.fire = false; }, 20); }, i * gap * 1000);
    }
    else if (action === 'inspect') { const ins = (ws.hooks.inspectFor && ws.hooks.inspectFor(d)) || d.inspect || {}; ws.setState('inspect', ins.dur || 1.6); if (ins.lead) ws.timer *= 1 - ins.lead; } // (as the game starts it: the clip's still lead-in skipped)
    else if (action === 'reload') ws.startReload();
    else if (action === 'equip') { ws.switchTo((ws.cur + 1) % ws.slots.length, true); ws.switchTo(ws.slots.findIndex((s) => s.def === d)); }
    else if (action === 'jump') BDN.me.vel.y = 7;
    else if (action === 'run') BDN.debug.move = { fwd: 1 };
    else if (action === 'slide') { BDN.debug.move = { fwd: 1 }; setTimeout(() => { BDN.debug.move = { fwd: 1, crouch: true }; }, 500); }
    else if (action === 'runjump') { BDN.debug.move = { fwd: 1 }; setTimeout(() => { BDN.debug.move = { fwd: 1, jump: true }; }, 500); }
  }, [action, +arg('clicks', 1), +arg('gap', 0.75)]);
  for (; k < n;) { await page.clock.runFor(step); await shot(); }
  const mp4 = path.join(OUT, 'clips', name + '.mp4'), sheet = path.join(OUT, 'clips', name + '_sheet.png');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f_%04d.png'), '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', mp4]);
  const cols = 6, every = 4, cells = Math.ceil(k / every);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, 'f_%04d.png'), '-vf', `select='not(mod(n\\,${every}))',scale=200:-2,tile=${cols}x${Math.ceil(cells / cols)}`, '-frames:v', '1', sheet]);
  console.log(`${k} frames at ${fps} fps -> ${mp4}\nsheet (every ${every}th frame, ${(every / fps * 1000).toFixed(0)} ms apart) -> ${sheet}`);
  if (errors.length) console.log('errors:\n  ' + errors.join('\n  '));
} finally { await browser.close(); }
