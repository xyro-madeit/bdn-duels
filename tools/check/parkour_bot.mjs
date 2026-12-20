// Parkour bot: plays test courses (or whole levels) in the real game, headless, and says which it clears.
//   node tools/check/parkour_bot.mjs            every mechanic's test course (301-on pieces and a few older ones)
//   node tools/check/parkour_bot.mjs 400 350    whole levels (the bot knows the 301-on mechanics, slides and jumps;
//                                               it can't crouch under bars, use tool weapons or ride trampolines well)
// Needs the dev server (npm run dev). A FAIL on a test course means the piece needs another look.
import { launch } from './lib.mjs';
async function open() {
  const { browser, page, errors } = await launch({ w: 480, h: 320 });
  await page.evaluate(() => { BDN.progress.unlockAll = true; BDN.startMatch('parkour'); });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const B = window.BDN;
    const PLAT = new Set(['p0', 'p1', 'p2', 'run', 'ice', 'slime', 'conv', 'cp', 'fin', 'gear', 'gearoff']);
    window.F = {
      course(src, kit = 'base') { const build = eval(src); const L = B.parkourCustom(build, kit); B.pkLoad(L); B.run(0.05); return L; },
      plats() {
        const L = B.map, out = [], room = L.blocks.findIndex((b) => b[6] !== 'floor' && b[6] !== 'wall' && b[6] !== 'inv');
        const gs = (L.live.ghosts || []).slice();
        L.blocks.forEach((b, k) => {
          while (gs.length && gs[0].at + 6 + L.blocks.filter((x) => x[6] === 'inv').length <= k) out.push(gs.shift().box);
          if (PLAT.has(b[6]) && b[4] - b[1] > 0.3) out.push(b);
        });
        out.push(...gs.map((g) => g.box)); void room;
        return out;
      },
      on(b) { // (standing on a platform, or on the bounce drum sitting on it)
        const p = B.me.pos, inXZ = p.x > b[0] - 0.3 && p.x < b[3] + 0.3 && p.z > b[2] - 0.3 && p.z < b[5] + 0.3;
        if (!B.me.onGround || !inXZ) return false;
        if (Math.abs(p.y - b[4]) < 0.12) return true;
        return (B.map.pads || []).some((d) => d.drum && Math.abs(p.y - d.y) < 0.12 && d.x > b[0] && d.x < b[3] && d.z > b[2] && d.z < b[5]);
      },
      yawTo(x, z) { const p = B.me.pos; return Math.atan2(-(x - p.x), -(z - p.z)); },
      press(hold = false) { B.debug.move = { ...(B.debug.move || {}), jump: true, j0: false, hold }; },
      groundAhead(d) { // the ground runs out where you're looking, or where you're sliding if that's roughly the same way
        const p = B.me.pos, y = B.input.yaw, v = B.me.vel, h = Math.hypot(v.x, v.z), lx = -Math.sin(y), lz = -Math.cos(y);
        const at = (fx, fz, dd) => !!B.world.raycast([p.x + fx * dd, p.y + 0.3, p.z + fz * dd], [0, -1, 0], 0.9);
        if (!at(lx, lz, d + h * 0.03)) return false;
        return !(h > 2 && (v.x * lx + v.z * lz) / h > 0.7 && !at(v.x / h, v.z / h, d + h * 0.03));
      },
      // run the course: hooks.step(ctx) may override; returns { ok, t, reached, fell }
      run(T = 40, hooks = {}) {
        const plats = F.plats(), goal = B.map.goal, me = B.me, M = B.pk.live.mech;
        let i = 0, falls = 0; const log = [];
        for (let k = 0; k < T * 120; k++) {
          const t = k / 120;
          for (let j = plats.length - 1; j > i; j--) if (F.on(plats[j])) { i = j; break; }
          const nx = plats[Math.min(i + 1, plats.length - 1)], cx = (nx[0] + nx[3]) / 2, cz = (nx[2] + nx[5]) / 2;
          B.debug.fire = false;
          B.input.yaw = F.yawTo(cx, cz); B.input.pitch = 0;
          const m = { fwd: 1, side: 0 };
          const dxy = Math.hypot(cx - me.pos.x, cz - me.pos.z);
          B.debug.move = { ...(B.debug.move || {}), fwd: !me.onGround && dxy < 1.2 ? 0 : 1, side: 0, hold: false };
          if (B.debug.move.jump && B.debug.move.j0) B.debug.move.jump = false;
          const tp = (B.map.teleports || []).find((tp) => F.on(plats[i]) && tp.a[0] > plats[i][0] && tp.a[0] < plats[i][3] && tp.a[2] > plats[i][2] && tp.a[2] < plats[i][5]);
          if (tp && !F.on(nx)) { B.input.yaw = F.yawTo(tp.a[0], tp.a[2]); }
          const ctx = { t, i, plats, nx, cx, cz, M, me, log, tp };
          let auto = true;
          if (hooks.step) auto = hooks.step(ctx) !== false;
          if (auto && tp) auto = false;
          if (auto) {
            // jump at the edge when the next platform isn't straight underfoot
            // slide-jump the long gaps (no belt, pad or wall to help): slide 3 m out, jump at the edge
            const cur = plats[i], gap = Math.max(nx[2] - cur[5], cur[2] - nx[5], nx[0] - cur[3], cur[0] - nx[3]);
            const help = (B.map.live.belts || []).some((b) => b.box === cur || (b.box[0] === cur[0] && b.box[2] === cur[2])) || (B.map.live.kicks || []).length && gap > 8;
            if (me.onGround && gap > 5.4 && gap < 8.6 && !help && nx[4] - cur[4] < 0.5) {
              const fx = -Math.sin(B.input.yaw), fz = -Math.cos(B.input.yaw);
              const toEdge = (() => { for (let d = 0; d < 8; d += 0.25) if (!B.world.raycast([me.pos.x + fx * d, me.pos.y + 0.3, me.pos.z + fz * d], [0, -1, 0], 0.9)) return d; return 9; })();
              if (me.sliding) { B.debug.move.crouch = false; F.press(); }
              else if (toEdge < 0.7 && me.hSpeed > 6) B.debug.move = { ...B.debug.move, crouch: true, c0: false };
              else B.debug.move.crouch = false;
            } else B.debug.move.crouch = false;
            if (me.onGround && !F.groundAhead(0.1) && !F.on(nx)) F.press(nx[4] - me.pos.y > 1.6);
            if (nx[4] - me.pos.y > 1.6) B.debug.move.hold = true;
            // wall hops: press jump touching a kick wall
            for (const kw of B.map.live.kicks || []) {
              const b = kw.box, n = kw.dir, ax = n[0] ? 0 : 2, face = n[ax] > 0 ? b[ax + 3] : b[ax], d = ((ax ? me.pos.z : me.pos.x) - face) * n[ax] - me.r;
              const o = ax ? me.pos.x : me.pos.z, lo = ax ? b[0] : b[2], hi = ax ? b[3] : b[5];
              if (!me.onGround && d > -0.05 && d < 0.3 && o > lo && o < hi && me.pos.y < b[4] && M.kickFrom !== kw) { F.press(); log.push('kick@' + t.toFixed(2)); }
            }
          }
          const q = me.pos.clone(), lv = B.map;
          B.run(1 / 120);
          if (B.map !== lv) return { ok: true, t: +t.toFixed(2), log: log.slice(-4) };
          if (me.pos.distanceTo(q) > 3) { falls++; log.push(`fell@${t.toFixed(2)} after plat ${i}/${plats.length} at ${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)}`); i = 0; if (falls >= (hooks.maxFalls ?? 1)) return { ok: false, t, log }; }
          if (me.onGround && Math.hypot(me.pos.x - goal.x, me.pos.z - goal.z) < 3 && Math.abs(me.pos.y - goal.y) < 0.6) return { ok: true, t: +t.toFixed(2), log: log.slice(-6) };
          if (B.pk.lvl !== B.map) return { ok: true, t, log: ['level changed'] };
        }
        return { ok: false, t: T, stuck: i, of: plats.length, pos: [me.pos.x, me.pos.y, me.pos.z].map((v) => +v.toFixed(1)), log: log.slice(-6) };
      },
    };
  });
  return { browser, page, errors };
}

const COURSES = {
  slideGap: ['(c) => c.slideGap(6.6).slideGap(7.2)'],
  bhop: ['(c) => c.bhop([3.4, 3.2, 3.0], 6.8)'],
  slimeRun: ['(c) => c.slimeRun(4, [4.3, 4.6])'],
  slimeClimb: ['(c) => c.slimeClimb(3, 2.2)'],
  slimeHigh: ['(c) => c.slimeHigh(4.3)'],
  beltBoost: ['(c) => c.beltBoost(4, 7.4)'],
  beltAgainst: ['(c) => c.beltAgainst(16, 5)'],
  beltSide: ['(c) => c.beltSide(20, 3.6, 2.2)'],
  iceShoes: ["(c) => c.gearPad(\"ice\").iceGap(7.0).iceZig(4).gearPad(null)"],
  iceRun: ['(c) => c.iceRun(18, 2.2)'],
  launch: ['(c) => c.launch(15, 2, 3).launch(10, -1, -3).launch(15, 0, 0)'],
  lowGrav: ['(c) => c.lowGrav(4, 1)'],
  ring: ['(c) => c.ringGap(-2).ringGap(0)'],
  zipline: ['(c) => c.zipline(28, 5.5)'],
  plateBridge: ['(c) => c.plateBridge(16, 1.8)'],
  plateIslands: ['(c) => c.plateIslands(6, 1.6)'],
  slimeZip: ['(c) => c.slimeZip()'],
  beltRing: ['(c) => c.beltRing()'],
  iceLaunch: ['(c) => c.iceLaunch(1)'],
  carousel: ['(c) => c.carousel(5.2, 0.9)'],
  ferris: ['(c) => c.ferris(4, 0.7)'],
  wallHop: ['(c) => c.wallHop(8.8, 1).wallHop(9.4, -1)'],
  chimney: ['(c) => c.chimney(4.4).chimney(6.8)'],
  targetBridge: ['(c) => c.targetBridge(5, 3.2).targetBridge(3, 4.2)', 'pistol'],
  zipCatch: ['(c) => c.zipCatch().zipCatch()', 'pistol'],
  padKickCatch: ['(c) => c.padKickCatch(1).padKickCatch(-1)', 'pistol'],
};
const { browser, page, errors } = await open();
const args = process.argv.slice(2), levels = args.filter((a) => /^\d+$/.test(a)).map(Number);
const jobs = levels.length ? levels.map((n) => [String(n), n]) : Object.entries(COURSES).filter(([k]) => !args.length || args.includes(k)).map(([k, v]) => [k, v]);
let fails = 0;
for (const [name, job] of jobs) {
  const r = await page.evaluate(([job]) => {
    const T = typeof job === 'number' ? 150 : 40;
    if (typeof job === 'number') { BDN.pk.save.unlocked = 500; BDN.pkLoad(job); BDN.run(0.05); } else F.course(job[0], job[1] || 'base');
    const B = BDN, live = B.pk.live, M = live.mech, me = B.me, kicks = B.map.live.kicks || [];
    const gapXZ = (a, b) => Math.max(0, Math.max(a[0], b[0]) - Math.min(a[3], b[3]), Math.max(a[2], b[2]) - Math.min(a[5], b[5]));
    const meBox = () => [me.pos.x - 0.4, 0, me.pos.z - 0.4, me.pos.x + 0.4, 0, me.pos.z + 0.4];
    let mode = 'follow', ride = null, waitT = 0;

    const orbitStep = (ctx) => {
      const onMover = live.movers.find((m) => me.onGround && Math.abs(me.pos.y - m.cur[4]) < 0.1 && gapXZ(meBox(), m.cur) === 0);
      const plats = ctx.plats, Bp = plats[ctx.i + 1];
      if (!me.onGround && ride) { // flying onto a mover: steer for its middle
        const c = [(ride.cur[0] + ride.cur[3]) / 2, (ride.cur[2] + ride.cur[5]) / 2], d = Math.hypot(c[0] - me.pos.x, c[1] - me.pos.z);
        B.input.yaw = F.yawTo(c[0], c[1]); B.debug.move.fwd = d > 0.5 ? 1 : 0; return false;
      }
      if (onMover) ride = null;
      if (onMover) { // riding: wait till the next platform is close and not much higher
        const g = gapXZ(onMover.cur, Bp), dy = Bp[4] - onMover.cur[4];
        B.input.yaw = F.yawTo(ctx.cx, ctx.cz);
        if (g < 2.6 && dy < 0.8 && dy > -3) { B.debug.move.fwd = 1; if (!F.groundAhead(0.1)) F.press(); } else B.debug.move.fwd = 0;
        return false;
      }
      // on a platform with a gap the next platform can't be reached: wait for a mover close by
      if (me.onGround && ctx.i >= 1 && gapXZ(plats[ctx.i], Bp) > 6 && live.movers.some((m) => m.orbit && gapXZ(plats[ctx.i], m.cur) < 14)) {
        const cur = plats[ctx.i];
        const m = live.movers.map((m) => ({ m, g: gapXZ(cur, m.cur), dy: m.cur[4] - cur[4] })).filter((o) => o.g < (o.m.orbit.plane === 'v' ? 4.6 : 2.6) && o.dy > -1 && o.dy < 0.3).sort((a, b) => a.g - b.g)[0];
        if (m) { B.input.yaw = F.yawTo((m.m.cur[0] + m.m.cur[3]) / 2, (m.m.cur[2] + m.m.cur[5]) / 2); B.debug.move.fwd = 1; if (!F.groundAhead(0.1)) { F.press(); ride = m.m; } }
        else { const cx = (cur[0] + cur[3]) / 2, cz = (cur[2] + cur[5]) / 2, d = Math.hypot(cx - me.pos.x, cz - me.pos.z) ; B.input.yaw = F.yawTo(cx, cz - 1.5); B.debug.move.fwd = d > 0.6 ? 1 : 0; }
        return false;
      }
    };
    let kickedFrom = null, lastKicks = 0;
    const gapZ = (a, b) => Math.max(a[2], b[2]) - Math.min(a[5], b[5]);
    const res = F.run(T, { maxFalls: 1, step(ctx) {
      if (M.zipNear && !M.zip && !B.debug.move.use) { B.debug.move.use = true; B.debug.move.u0 = false; } // E grabs the zipline
      if (!M.zipNear && B.debug.move.use) B.debug.move.use = false;
      if (orbitStep(ctx) === false) return false;

      const cur = ctx.plats[ctx.i], nx = ctx.nx;
      // shoot-targets: if the next platform is a dead ghost, shoot its target
      const gh = M.ghosts.find((g) => g.box === nx || (g.box[0] === nx[0] && g.box[2] === nx[2] && g.box[4] === nx[4]));
      if (gh && !(M.on[gh.id] > 0) && M.targets.some((t) => t.id === gh.id)) {
        const tg = M.targets.find((t) => t.id === gh.id), b = tg.box;
        const e = me.pos.y + B.fcam.eye, tx = (b[0] + b[3]) / 2, ty = (b[1] + b[4]) / 2, tz = b[5];
        const zipping = !!M.zip, near = Math.hypot(tx - me.pos.x, tz - me.pos.z) < 60;
        if ((me.onGround && !M.zip && !B.map.live.launchers.some((l) => Math.hypot(l.x - me.pos.x, l.z - me.pos.z) < 8) && !B.map.live.zips.some((z) => Math.hypot(z.a[0] - me.pos.x, z.a[2] - me.pos.z) < 6)) || zipping || (!me.onGround && M.kickFrom)) {
          B.input.yaw = F.yawTo(tx, tz); B.input.pitch = Math.atan2(ty - e, Math.hypot(tx - me.pos.x, tz - me.pos.z)); B.debug.fire = near;
          B.debug.move.fwd = zipping || !me.onGround ? 0 : 0;
          if (me.onGround && !zipping) return false; // stand and shoot
          if (zipping) return false;
        }
      }
      // pad + wall: fly along the pad's throw until the kick
      if (!me.onGround && !M.kickFrom && kicks.length) {
        const k = kicks.find((k) => { const b = k.box; return me.pos.z > b[2] - 1 && me.pos.z < b[5] + 6 && Math.abs((k.dir[0] > 0 ? b[3] : b[0]) - me.pos.x) < 6; });
        if (k && gapZ(cur, nx) > 6.5) { const face = k.dir[0] > 0 ? k.box[3] : k.box[0]; B.input.yaw = F.yawTo(face, me.pos.z - 3); B.debug.move.fwd = 1; return true; }
      }
      // wall-hop run-up: run at the wall
      if (me.onGround && gapZ(cur, nx) > 6.5 && nx[4] - cur[4] < 1) {
        const k = kicks.find((k) => k.box[5] <= cur[2] + 0.5 && k.box[5] > cur[2] - 3 && k.box[0] < cur[3] + 3 && k.box[3] > cur[0] - 3);
        if (k) { const face = k.dir[0] > 0 ? k.box[3] : k.box[0]; B.input.yaw = F.yawTo(face, cur[2] - 2.5); return true; }
      }
      // chimney: the next platform is a ledge right ahead, high up, between two kick walls
      const ch = kicks.filter((k) => k.box[1] <= cur[4] + 0.1 && k.box[1] >= cur[4] - 0.1 && k.box[2] >= cur[2] - 0.1 && k.box[5] <= cur[5] + 0.1);
      if (ch.length === 2 || (ctx.chim && !me.onGround)) {
        ctx.chim = true;
        const ledge = nx;
        B.input.yaw = F.yawTo((ledge[0] + ledge[3]) / 2, (ledge[2] + ledge[5]) / 2);
        if (me.pos.y > ledge[4] - 0.3) { B.debug.move.fwd = 1; B.debug.move.side = 0; return true; }
        B.debug.move.fwd = 0;
        if (me.onGround) { B.debug.move.side = -1; F.press(); } else B.debug.move.side = M.kickFrom ? 0 : -1;
        return true;
      }
    } });
    B.debug.fire = false; B.debug.move = null;
    return res;
  }, [job]);
  if (!r.ok) fails++;
  console.log(name.padEnd(14), r.ok ? 'OK  ' : 'FAIL', `${r.t}s`, r.ok ? '' : JSON.stringify(r.log));
}
if (errors.length) console.log('page errors:', errors.slice(0, 5));
await browser.close();
process.exit(fails ? 1 : 0);
