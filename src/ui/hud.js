import * as THREE from 'three';
import { killIcon } from './killicons.js';
import { OPEN_LOCK } from '../weapons/weapons.js';
import { icon } from './icons.js';
import { censor } from './chat.js';

const CHAT_LIFE = 6; // seconds a chat bubble stays up
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Combat HUD: dynamic crosshair (gap = real spread), hitmarker, kill X, damage numbers,
// ammo + weapon slots. Sticker-style panels from the art direction.
export class Hud {
  constructor(root) {
    this.root = root;
    root.insertAdjacentHTML('afterbegin', `<div id="scopeOv"><i></i></div><div id="flashOv"></div>`);
    root.insertAdjacentHTML('beforeend', `
      <div id="hm"><i></i><i></i><i></i><i></i></div>
      <div id="killx"><i></i><i></i></div>
      <div id="dmgs"></div>
      <div id="ammoBox" class="sticker"><div id="wname"></div><div id="ammo"><b id="mag">30</b><span id="res">/ 120</span></div><div id="rbar"><i></i></div><div id="abil"><span class="n"></span><span class="cd"></span></div></div>
      <div id="slots"></div>
      <div id="lockBar"><i></i><span>ARMING</span></div>
      <div id="toast"></div>
      <div id="hp"><div class="hpn"><span class="plus">${icon('plus', { size: 30, stroke: 3.4 })}</span><b>100</b><small>/ 150</small></div><div class="hpbar"><i></i><u></u></div></div>
      <div id="ping"></div>
      <div id="keyHints"></div>
      <div id="feed"></div>
      <div id="roundBar"></div>
      <div id="breakBar"></div>
      <div id="bigMsg"><b></b><small></small></div>
      <div id="pkHud"><b></b><small></small><i></i></div>
      <div id="pkPrompt"></div>
      <div id="hurtRing"></div>
      <div id="vignette"></div>
      <div id="kcLabel"></div>
      <div id="announce"><b></b><small></small></div>
      <div id="podium"></div>
      <div id="flagOv"></div>
      <div id="sdHint"></div>`);
    this.annT = 0;
    this.bigT = 0; this.hurtT = 0; this.lastHp = 100; this.roundKey = ''; this.chats = new Map(); this.profileOf = null;
    this.xh = root.querySelector('#xh');
    this.hm = root.querySelector('#hm');
    this.killx = root.querySelector('#killx');
    this.dmgs = root.querySelector('#dmgs');
    this.nums = []; this.clock = 0;
    this.hmT = 0; this.killT = 0; this.toastT = 0;
    this.slotKey = '';
    this.v = new THREE.Vector3();
  }

  hit(head, kill) {
    this.hm.className = kill ? 'kill' : head ? 'head' : '';
    this.hm.style.opacity = 1; this.hm.style.transform = 'scale(1.25)';
    this.hmT = 0.16;
    if (kill) { this.killx.style.opacity = 1; this.killx.style.transform = 'translate(-50%,-50%) scale(1.25)'; this.killT = 0.5; }
  }

  // Damage numbers. Hits on the same target close together stack into one counter (17, 34, 51 ...) that keeps
  // growing until the gap is too long. Bigger totals draw bigger (17 = normal, 100 = 1.2x); crits and backstabs are red.
  number(worldPos, n, crit, key) {
    const e = key && this.nums.find((x) => x.key === key && this.clock - x.last < 0.75);
    if (e) { e.total += n; e.crit = e.crit || !!crit; e.last = this.clock; e.t = 0; e.p.copy(worldPos); this.paintNum(e); return; }
    const el = document.createElement('div');
    this.dmgs.appendChild(el);
    const o = { el, key, p: worldPos.clone(), t: 0, dx: (Math.random() - 0.5) * 30, total: n, crit: !!crit, last: this.clock, size: 1 };
    this.paintNum(o);
    this.nums.push(o);
  }
  paintNum(o) {
    o.el.className = 'dn' + (o.crit ? ' h' : '');
    o.el.textContent = Math.round(o.total);
    o.size = 1 + 0.2 * Math.min(1.5, Math.max(0, (o.total - 17) / 83));
  }

  // full white-out that holds, then fades (k = 0..1 strength)
  flash(k, dur) { this.flashK = Math.max(this.flashK || 0, k); this.flashT = Math.max(this.flashT || 0, dur); this.flashDur = this.flashT; }

  // ---- match HUD
  health(hp, max, alive) {
    const r = this.root.querySelector('#hp');
    r.style.opacity = alive ? 1 : 0.35;
    this.maxHpV = max;
    r.querySelector('b').textContent = Math.ceil(hp); r.querySelector('small').textContent = '/ ' + max;
    r.querySelector('i').style.width = (hp / max) * 100 + '%';
    r.classList.toggle("low", hp <= max * 0.3);
    if (hp < this.lastHp) { r.querySelector('u').style.width = (this.lastHp / max) * 100 + '%'; this.trailT = 0.6; }
    this.lastHp = hp;
    const v = this.root.querySelector('#vignette');
    v.style.opacity = alive ? Math.max(0, (max * 0.4 - hp) / (max * 0.4)) * 0.8 : 0;
  }

  // red arc on the ring pointing toward whoever hit you
  hurt(from, me, yaw) {
    const a = Math.atan2(-(from.x - me.x), -(from.z - me.z)) - yaw; // 0 = in front
    const el = this.root.querySelector('#hurtRing');
    el.style.setProperty('--a', (-a) + 'rad');
    el.style.opacity = 1; this.hurtT = 0.9;
  }

  feed(killer, victim, weapon, head) {
    const f = this.root.querySelector('#feed');
    const nm = (a) => !a ? '' : `<span class="${a.isPlayer ? 'me' : a.team === 0 ? 'ally' : 'enemy'}">${a.name}</span>`;
    const d = document.createElement('div');
    d.className = 'fi' + (killer && killer.isPlayer ? ' mine' : '') + (victim.isPlayer ? ' dead' : '');
    const icon = weapon && killIcon(weapon);
    const wn = !weapon ? '' : killer && killer.isPlayer && this.nameOf ? this.nameOf(weapon) : weapon.name; // your kills show your skin's name
    const wpn = !weapon ? '' : icon ? `<img class="kfi" src="${icon}" alt="${wn}" title="${wn}">` : `<em>${wn}</em>`;
    const hs = head ? `<svg class="kfh" viewBox="0 0 24 24" aria-label="headshot"><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>` : '';
    d.innerHTML = killer ? `${nm(killer)}${wpn}${hs}${nm(victim)}` : `${nm(victim)}<em>fell</em>`;
    f.prepend(d);
    while (f.children.length > 5) f.lastChild.remove();
    setTimeout(() => d.remove(), 6000);
  }
  feedClear() { this.root.querySelector('#feed').innerHTML = ''; }

  big(text, sub) {
    const b = this.root.querySelector('#bigMsg');
    b.querySelector('b').textContent = text; b.querySelector('small').textContent = sub || '';
    b.style.opacity = 1; b.style.transform = 'translate(-50%,-50%) scale(1.06)';
    this.bigT = 1.1;
  }

  killcam(killer, weapon) {
    const el = this.root.querySelector('#kcLabel');
    if (!killer) { if (el.dataset.mode === 'kc') { el.style.opacity = 0; el.dataset.mode = ''; } return; }
    el.dataset.mode = 'kc';
    el.innerHTML = `<small>KILLCAM</small><b>Eliminated by <span class="enemy">${killer.name}</span></b><small>${weapon ? weapon.name : ''} · ${Math.max(0, Math.ceil(killer.hp))} HP left</small>`;
    el.style.opacity = 1;
  }
  spectate(name) {
    const el = this.root.querySelector('#kcLabel');
    if (el.dataset.mode === 'kc') return;
    if (!name) { if (el.dataset.mode === 'sp') { el.style.opacity = 0; el.dataset.mode = ''; } return; }
    el.dataset.mode = 'sp';
    el.innerHTML = `<small>SPECTATING</small><b>${name}</b>`;
    el.style.opacity = 1;
  }

  // Top bar: team score + a round headshot of every player (dimmed when dead) with their level and device,
  // and their latest chat line as a bubble underneath. profileOf(actor) -> { img, lvl, dev } comes from main.
  setProfiles(fn) { this.profileOf = fn; }
  say(actor, text) { this.chats.set(actor, { text: censor(text), t: this.clock }); }
  round(match, player) {
    const el = this.root.querySelector('#roundBar');
    if (!match) { if (this.roundKey) { el.innerHTML = ''; this.roundKey = ''; } return; }
    for (const [a, c] of this.chats) if (this.clock - c.t > CHAT_LIFE) this.chats.delete(a);
    const prof = (a) => (this.profileOf && this.profileOf(a)) || {};
    const chatKey = (a) => { const c = this.chats.get(a); return c ? c.t : ''; };
    const pf = (a) => {
      const p = prof(a), c = this.chats.get(a);
      return `<div class="pf${a.alive ? '' : ' dead'}${a.isPlayer ? ' me' : ''}"><div class="av">${p.img ? `<img src="${p.img}" alt="">` : ''}</div>`
        + (p.lvl ? `<span class="lv"><b>${p.lvl}</b></span>` : '')
        + (p.dev ? `<span class="dv">${icon(p.dev === 'pad' ? 'gamepad' : 'monitor', { size: 17, stroke: 2.4 })}</span>` : '')
        + (c ? `<div class="bub" style="animation-delay:-${(this.clock - c.t).toFixed(2)}s">${esc(c.text)}</div>` : '') + '</div>';
    };
    let key, build;
    if (match.mode.ffa) {
      // like the team bar: you on the left (teal), the leader among the others on the right (red), the clock or the
      // goal between, and every player's headshot and score in a row underneath
      const pts = (a) => (match.points ? match.points(a) : a.kills || 0);
      const order = match.ranking ? match.ranking() : [...match.actors].sort((a, b) => pts(b) - pts(a));
      const rival = order.find((a) => a !== player) || player;
      const left = match.timeLeft ? match.timeLeft() : null, goal = match.goal ?? match.mode.goal;
      const clock = left != null ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : `FIRST TO ${goal}`;
      const tag = (match.variantName || match.mode.name).toUpperCase();
      key = 'ffa|' + clock + '|' + tag + '|' + order.map((a) => [a.name, pts(a), a.alive, a.flag ? 1 : 0, chatKey(a), prof(a).img ? 1 : 0].join(',')).join(';');
      const big = (a, cls) => `<div class="bn ${cls}">${cls === 'ally' ? `<div class="tm">${pf(a)}</div><b>${pts(a)}</b>` : `<b>${pts(a)}</b><div class="tm">${pf(a)}</div>`}</div>`;
      build = () => `<div class="ffa2">${big(player, 'ally')}<div class="clock"><small>${tag}</small><b>${clock}</b></div>${big(rival, 'enemy t1')}</div>`
        + `<div class="pfrow">${order.map((a, i) => `<div class="pfk${a.flag ? ' flag' : ''}">${pf(a)}<em><small>#${i + 1}</small>${pts(a)}</em></div>`).join('')}</div>`;
    } else {
      const team = (t) => match.actors.filter((a) => a.team === t);
      key = 'tm|' + match.round + '|' + match.mode.goal + '|' + match.mode.teams.map((_, t) => match.score[t] + ':' + team(t).map((a) => [a.name, a.alive, chatKey(a), prof(a).img ? 1 : 0, prof(a).dev].join(',')).join(';')).join('|');
      const mine = player.team ?? 0; // (online parties: your team can be any of them)
      const banner = (t, left) => { const ps = `<div class="tm">${team(t).map(pf).join('')}</div>`, sc = `<b>${match.score[t]}</b>`; return `<div class="bn ${t === mine ? 'ally' : 'enemy'} t${t}">${left ? ps + sc : sc + ps}</div>`; };
      build = () => banner(0, true) + `<div class="clock"><small>ROUND ${match.round}</small><b>FIRST TO ${match.mode.goal}</b></div>` + match.mode.teams.map((_, t) => (t ? banner(t, false) : '')).join('');
    }
    if (key !== this.roundKey) { el.innerHTML = build(); this.roundKey = key; }
  }

  // small readouts: ping chip (online) and the key hints under the ammo
  ping(ms) { const el = this.root.querySelector('#ping'); if (ms == null) { if (el.textContent) el.textContent = ''; return; } const t = `ONLINE · ${Math.round(ms)} ms`; if (el.textContent !== t) { el.textContent = t; el.dataset.q = ms < 70 ? 'good' : ms < 130 ? 'ok' : 'bad'; } }
  hints(L) { const el = this.root.querySelector('#keyHints'), h = `<span><kbd>${L('ability')}</kbd>Ability</span><span><kbd>${L('util')}</kbd>Utility</span><span><kbd>${L('inspect')}</kbd>Inspect</span>`; if (el.innerHTML !== h) el.innerHTML = h; }

  // the 10 s break between rounds: a small timer plus how to change loadout (null hides it)
  intermission(n, key = 'Esc') {
    const el = this.root.querySelector('#breakBar');
    if (n == null) { el.classList.remove('on'); return; }
    el.innerHTML = `<span>Next round in</span><b>${n}</b><span class="sep"></span><kbd>${key}</kbd><span>Change loadout</span>`;
    el.classList.add('on');
  }

  // a headline under the scoreboard (Capture the Flag: "VEX HAS CAPTURED THE FLAG")
  announce(text, sub = '', kind = 'red') {
    const a = this.root.querySelector('#announce');
    a.querySelector('b').textContent = text; a.querySelector('small').textContent = sub;
    a.className = 'on ' + kind; this.annT = 2.6;
    void a.offsetWidth; a.classList.add('pop');
  }
  // the final standings at the end of a free-for-all: rows = [{ place, name, pts, img, me }] (top 5)
  podium(rows, unit = 'KILLS') {
    const el = this.root.querySelector('#podium');
    if (!rows) { el.className = ''; el.innerHTML = ''; return; }
    const suf = (n) => (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
    el.innerHTML = `<div class="pd-h">FINAL STANDINGS</div>` + rows.map((r, i) => `<div class="pd-r p${r.place}${r.me ? ' me' : ''}" style="animation-delay:${0.15 + i * 0.22}s"><span class="pd-n">${r.place}<sup>${suf(r.place)}</sup></span><span class="pd-av">${r.img ? `<img src="${r.img}" alt="">` : ''}</span><b>${esc(r.name)}</b><em>${r.pts} <small>${unit}</small></em></div>`).join('');
    el.className = 'on';
  }
  // you carry the flag: a red edge on the screen; a persistent hint line (Sniper Deathmatch: "knife kill to win")
  flagCarrier(on) { const el = this.root.querySelector('#flagOv'); if (el.classList.contains('on') !== !!on) el.classList.toggle('on', !!on); }
  sdHint(text) { const el = this.root.querySelector('#sdHint'); const t = text || ''; if (el.textContent !== t) { el.textContent = t; el.classList.toggle('on', !!t); } }

  toast(text) { const t = this.root.querySelector('#toast'); t.textContent = text; t.style.opacity = 1; this.toastT = 1.4; }

  update(dt, ws, camera) {
    this.clock += dt;
    if (this.annT > 0) { this.annT -= dt; if (this.annT <= 0) this.root.querySelector('#announce').className = ''; }
    // crosshair: arms sit at the actual spread radius in pixels
    const d = ws.def;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const px = (Math.tan(THREE.MathUtils.degToRad(ws.spread)) / Math.tan(vf)) * (innerHeight / 2);
    // bloom is shown, but compressed: the crosshair grows at most a little past its resting size
    const style = this.xhStyle || 'cross';
    const gap = style === 'static' ? 5 : Math.max(4, Math.min(22, 4 + px * 0.45));
    this.xh.style.setProperty('--gap', gap + 'px');
    const isGun = ws.isGun;
    this.xh.style.opacity = (isGun && ws.adsT > 0.5 && this.aimAnim !== false) || ws.state === 'inspect' ? 0 : 1; // (aiming animations off: keep the crosshair)
    if (!isGun) this.xh.style.setProperty('--gap', '4px');
    const sc = this.root.querySelector('#scopeOv'), on = !!d.scope && ws.adsT > 0.85 && this.aimAnim !== false;
    sc.style.opacity = on ? 1 : 0;
    const xb = d.scope === 'crossbow'; // crossbow optic: a lens circle with the world still visible around it
    if (xb !== sc.classList.contains('xb')) sc.classList.toggle('xb', xb);
    if (on !== sc.classList.contains('on')) sc.classList.toggle('on', on); // scope-in: the view opens up from a small hole
    const fo = this.root.querySelector('#flashOv');
    if (this.flashT > 0) {
      this.flashT -= dt;
      const r = this.flashT / this.flashDur; // hold full white for the first 60%, then fade
      fo.style.opacity = this.flashK * (r > 0.4 ? 1 : r / 0.4);
      if (this.flashT <= 0) { this.flashK = 0; fo.style.opacity = 0; }
    }

    if (this.hmT > 0) { this.hmT -= dt; this.hm.style.transform = 'scale(1)'; if (this.hmT <= 0) this.hm.style.opacity = 0; }
    if (this.killT > 0) { this.killT -= dt; this.killx.style.transform = 'translate(-50%,-50%) scale(1)'; if (this.killT <= 0) this.killx.style.opacity = 0; }
    if (this.bigT > 0) { this.bigT -= dt; const b = this.root.querySelector('#bigMsg'); b.style.transform = 'translate(-50%,-50%) scale(1)'; if (this.bigT <= 0) b.style.opacity = 0; }
    if (this.hurtT > 0) { this.hurtT -= dt; if (this.hurtT <= 0) this.root.querySelector('#hurtRing').style.opacity = 0; }
    if (this.trailT > 0) { this.trailT -= dt; if (this.trailT <= 0) this.root.querySelector('#hp u').style.width = (this.lastHp / (this.maxHpV || 150)) * 100 + '%'; }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.root.querySelector('#toast').style.opacity = 0; }

    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt;
      const v = this.v.copy(n.p).project(camera);
      if (v.z > 1 || n.t > 0.8) { n.el.remove(); this.nums.splice(i, 1); continue; }
      const k = n.t / 0.8;
      n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth + n.dx * k}px, ${(-v.y * 0.5 + 0.5) * innerHeight - 40 * k}px) translate(-50%,-50%) scale(${(k < 0.12 ? 1.4 - k * 3 : 1) * n.size})`;
      n.el.style.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    }

    // opening lockout bar: grey fill drains right to left, then the weapon is live
    const lb = this.root.querySelector('#lockBar'), lk = d.openLock && ws.openLock > 0 ? ws.openLock / OPEN_LOCK : 0;
    lb.style.opacity = lk > 0 ? 1 : 0;
    if (lk > 0) lb.firstElementChild.style.transform = `scaleX(${lk})`;

    // ammo
    const s = ws.slot;
    const nameOf = this.nameOf || ((x) => x.name); // (with the equipped skin's name)
    this.root.querySelector('#wname').textContent = nameOf(d).toUpperCase();
    const magEl = this.root.querySelector('#mag'), resEl = this.root.querySelector('#res');
    const rb = this.root.querySelector('#rbar');
    if (isGun && !d.infAmmo) {
      magEl.textContent = s.mag; magEl.dataset.k = '';
      magEl.className = s.mag === 0 ? 'empty' : s.mag <= d.mag * 0.25 ? 'low' : '';
      resEl.textContent = '/ ' + s.reserve;
      rb.style.opacity = ws.state === 'reload' ? 1 : 0;
      rb.firstElementChild.style.width = (ws.state === 'reload' ? ws.progress * 100 : 0) + '%';
    } else if (d.kind === 'melee' || d.infAmmo) {
      if (magEl.dataset.k !== 'inf') { magEl.innerHTML = icon('infinity', { size: 34, stroke: 2.6 }); magEl.dataset.k = 'inf'; }
      magEl.className = ''; resEl.textContent = '';
      rb.style.opacity = 0;
    } else {
      magEl.textContent = '×' + s.charges; magEl.dataset.k = ''; magEl.className = s.charges === 0 ? 'empty' : '';
      const rch = Math.min(d.recharge, ws.cdCap);
      resEl.textContent = ws.state === 'cook' ? `fuse ${Math.max(0, d.fuse - ws.cookT).toFixed(1)}s` : ws.state === 'channel' ? 'healing…' : s.charges < d.charges && isFinite(rch) ? `${Math.ceil(rch - s.recharge)}s` : '';
      if (ws.state === 'channel') { rb.style.opacity = 1; rb.firstElementChild.style.width = ws.progress * 100 + '%'; }
      else { rb.style.opacity = s.charges < d.charges && isFinite(rch) ? 1 : 0; rb.firstElementChild.style.width = (s.recharge / rch) * 100 + '%'; }
    }

    // ability (E) readout
    const ab = this.root.querySelector('#abil');
    if (d.ability) {
      ab.style.display = '';
      ab.querySelector('.n').textContent = d.ability.name;
      const cd = s.abilityCd;
      ab.querySelector('.cd').textContent = cd > 0 ? Math.ceil(cd) + 's' : d.ability.passive ? '—' : d.rmbAbility ? 'RMB' : (this.label ? this.label('ability') : 'E');
      ab.classList.toggle('wait', cd > 0);
    } else ab.style.display = 'none';

    if (this.label) this.hints(this.label);
    const key = ws.cur + ':' + ws.slots.map((x) => nameOf(x.def) + x.charges + (x.gone ? 'x' : '')).join(',');
    if (key !== this.slotKey) {
      this.slotKey = key;
      const T = this.thumbs || {};
      this.root.querySelector('#slots').innerHTML = ws.slots.filter((x) => !x.gone).map((x, vi) => { const i = ws.slots.indexOf(x); return `<div class="slot ${i === ws.cur ? 'on' : ''}"><kbd>${this.padMode ? (x.def.kind === 'melee' ? 'R3' : x.def.kind === 'util' ? 'LB' : 'Y') : vi + 1}</kbd>${T[x.def.id] ? `<img src="${T[x.def.id]}" alt="">` : ''}<span>${nameOf(x.def)}</span>${x.def.kind === 'util' ? `<span class="ch">×${x.charges}</span>` : ''}</div>`; }).join('');
    }
  }
}
