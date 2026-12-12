// Pre-match flow screens: the LOADING screen (who is playing, which mode and map, progress) and the
// LOADOUT pick (10 s to choose primary, secondary, melee and utility; picking the utility with a full
// setup locks it in and closes the screen). Pure DOM; main.js supplies the data and callbacks.
import { icon } from './icons.js';
import { WEAPONS, SLOTS, byslot } from '../weapons/defs.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const SLOT_NAMES = ['Primary', 'Secondary', 'Melee', 'Utility'];
const SLOT_ICON = { 0: icon('crosshair', { size: 22 }), 1: icon('target', { size: 22 }), 2: icon('sword', { size: 22 }), 3: icon('bomb', { size: 22 }) };
const avatar = (color) => `<svg viewBox="0 0 40 40" class="av"><rect x="6" y="9" width="28" height="26" rx="7" fill="#d9b48b"/><rect x="6" y="9" width="28" height="12" rx="6" fill="${hex(color)}"/><rect x="13" y="23" width="4" height="5" rx="2" fill="#23252b"/><rect x="23" y="23" width="4" height="5" rx="2" fill="#23252b"/><rect x="15" y="30" width="10" height="2.5" rx="1.2" fill="#23252b" opacity=".55"/></svg>`;
const star = (n) => `<span class="lvlstar"><svg viewBox="0 0 24 24"><path d="M12 1.5l3 6.3 6.9.8-5.1 4.7 1.4 6.8L12 16.7 5.8 20.1l1.4-6.8L2.1 8.6l6.9-.8z" fill="#3fa9ff" stroke="#bfe3ff" stroke-width="1.2"/></svg><b>${n}</b></span>`;

const TIPS = [
  'Use movement (slides, jumps, and cover) to win more duels.',
  'Slide into a jump to carry your speed across gaps.',
  'You pick your weapons before every match. Choose all four, then your utility, to lock in.',
  'RPG blasts throw you up and forward: fire at your feet to rocket-jump.',
  'Headshots hurt more. Tap-fire at range instead of spraying.',
  'Molotovs burn whoever stands in them. Use them to block a doorway.',
  'No healing between rounds you lose: stay behind cover and trade smart.',
];

// ---------------------------------------------------------------- loading screen
export class LoadingScreen {
  constructor(root) { this.root = root; this.raf = 0; this.p = 0; this.tipI = Math.floor(Math.random() * TIPS.length); }

  // info: { modeName, mapName, teams: [{ title, color, rows: [{ name, lvl, bot, you, color }] }], grid }
  show(info) {
    const rowHtml = (r) => `<div class="ld-row ${r.you ? 'you' : ''}">${avatar(r.color ?? 0x36d6b0)}<span class="nm">${esc(r.name)}</span>${r.bot ? '<span class="botbadge">BOT</span>' : star(r.lvl ?? 1)}</div>`;
    const panel = (t) => `<div class="ld-team ${info.grid ? 'grid' : ''}" style="--tc:${hex(t.color)}"><div class="ld-th">${esc(t.title)}</div>${t.rows.map(rowHtml).join('')}</div>`;
    const mid = (i) => `<div class="ld-vs"><b>VS</b></div>`;
    const panels = info.teams.map((t, i) => (i ? mid(i) : '') + panel(t)).join('');
    this.root.innerHTML = `
      <div class="ld-title"><i></i><b>BDN DUELS</b><i></i></div>
      <div class="ld-pill"><span class="ico">${icon('swords', { size: 18 })}</span><b>${esc(info.modeName)}</b><u></u><span class="ico pin">${icon('map-pin', { size: 18 })}</span><b>${esc(info.mapName)}</b></div>
      <div class="ld-teams n${info.teams.length}">${panels}</div>
      <div class="ld-load">${icon('loader', { size: 22, stroke: 2.4, cls: 'spin' })}<b id="ldLabel">LOADING MATCH…</b></div>
      <div class="ld-bar"><i id="ldFill"></i><span id="ldPct">0%</span></div>
      <div class="ld-tip"><span>${icon('lightbulb', { size: 16 })}</span><b>TIP:</b> ${esc(TIPS[this.tipI++ % TIPS.length])}</div>`;
    this.fill = this.root.querySelector('#ldFill'); this.pct = this.root.querySelector('#ldPct'); this.label = this.root.querySelector('#ldLabel');
    this.root.classList.remove('hidden', 'out');
    this.p = 0; this.draw();
  }
  setLabel(t) { if (this.label) this.label.textContent = t; }
  draw() { if (!this.fill) return; const v = Math.round(this.p * 100); this.fill.style.width = v + '%'; this.pct.textContent = v + '%'; }

  // Fills the bar over at least `min` ms (creeping to 90%), then jumps to 100% once until() is true.
  // Resolves after a short hold. cancel() aborts it.
  run(info, { min = 2200, until = () => true, waitLabel = 'WAITING FOR OPPONENT…' } = {}) {
    this.cancel(); this.show(info);
    return new Promise((resolve) => {
      const t0 = performance.now(); let last = t0, doneAt = 0; this.abort = () => resolve(false);
      const frame = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        const el = now - t0, ready = el >= min && until();
        const target = ready ? 1 : Math.min(0.9, el / min * 0.9);
        if (el >= min && !ready) this.setLabel(waitLabel);
        this.p += (target - this.p) * Math.min(1, dt * 6) + (ready ? dt * 0.35 : 0); this.p = Math.min(1, this.p);
        this.draw();
        if (ready && this.p >= 0.995) { if (!doneAt) { doneAt = now; this.setLabel('MATCH READY'); } if (now - doneAt > 380) { this.raf = 0; this.abort = null; resolve(true); return; } }
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    });
  }
  cancel() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; if (this.abort) { const a = this.abort; this.abort = null; a(); } }
  hide() { this.cancel(); this.root.classList.add('out'); setTimeout(() => { if (this.root.classList.contains('out')) { this.root.classList.add('hidden'); this.root.innerHTML = ''; } }, 260); }
}

// ---------------------------------------------------------------- loadout pick
export class PickScreen {
  // opts: { thumbs: () => ({id: dataURL}), has: (id) => bool, levelFor: (id) => n, sfx: { ui(), dry() } }
  constructor(root, opts) { this.root = root; this.o = opts; this.timer = 0; this.iv = 0; this.done = true; }

  // cfg: { loadout: [4 ids], seconds, me: {name, lvl, color}, others: [{name, lvl, color, bot, locked}], onLock(loadout), onLeave() }
  show(cfg) {
    this.cfg = cfg; this.done = false;
    this.sel = cfg.loadout.slice(); this.conf = [false, false, false, false]; this.slot = 0; this.left = cfg.seconds;
    this.others = cfg.others.map((o) => ({ ...o }));
    this.root.classList.remove('hidden', 'out', 'locked');
    this.root.innerHTML = `
      <div class="pk-top">
        <div class="pk-chips me" id="pkMe"></div>
        <div class="pk-timer" id="pkTimer">${isFinite(cfg.seconds) ? '0:' + String(cfg.seconds).padStart(2, '0') : icon('infinity', { size: 26, stroke: 2.6 })}</div>
        <div class="pk-chips opp" id="pkOpp"></div>
      </div>
      <button class="pk-leave" id="pkLeave">${icon('log-out', { size: 16 })} Leave</button>
      <div class="pk-title" id="pkTitle"></div>
      <div class="pk-tabs" id="pkTabs"></div>
      <div class="pk-grid" id="pkGrid"></div>
      <div class="pk-hint" id="pkHint"></div>`;
    this.root.querySelector('#pkLeave').onclick = () => { this.stop(); this.cfg.onLeave && this.cfg.onLeave(); };
    this.renderChips(); this.render();
    clearInterval(this.iv); const t0 = performance.now();
    if (!isFinite(cfg.seconds)) return this.listen(); // between rounds: no timer, the round waits until you've chosen
    this.iv = setInterval(() => {
      this.left = Math.max(0, cfg.seconds - (performance.now() - t0) / 1000);
      const el = this.root.querySelector('#pkTimer'); if (!el) return;
      const s = Math.ceil(this.left); el.textContent = '0:' + String(s).padStart(2, '0'); el.classList.toggle('hot', this.left <= 3);
      if (this.left <= 0) this.lock('timer');
    }, 100);
    this.listen();
  }
  listen() {
    removeEventListener('keydown', this.keyH);
    this.keyH = (e) => { if (this.done) return; const n = +e.key; if (n >= 1 && n <= 4) { this.go(n - 1); e.preventDefault(); } };
    addEventListener('keydown', this.keyH);
  }

  renderChips() {
    const c = this.cfg, chip = (p) => `<div class="pk-chip ${p.locked ? 'ok' : ''}" style="--tc:${hex(p.color ?? 0x36d6b0)}">${avatar(p.color ?? 0x36d6b0)}<span class="nm">${esc(p.name)}</span>${p.bot ? '<span class="botbadge">BOT</span>' : star(p.lvl ?? 1)}<em>${p.locked ? icon('check', { size: 13, stroke: 3 }) + ' READY' : 'PICKING…'}</em></div>`;
    this.root.querySelector('#pkMe').innerHTML = chip({ ...c.me, locked: this.done && this.mine });
    this.root.querySelector('#pkOpp').innerHTML = this.others.map(chip).join('');
  }
  setOther(i, locked) { if (this.others[i]) { this.others[i].locked = locked; if (!this.done || this.root.classList.contains('locked')) this.renderChips(); } }

  go(i) { if (this.done) return; this.slot = i; this.o.sfx.ui(); this.render(); }

  render() {
    const T = this.o.thumbs(), i = this.slot;
    this.root.querySelector('#pkTitle').textContent = i === 3 ? 'Select a Utility' : `Choose a ${SLOT_NAMES[i]}`;
    this.root.querySelector('#pkTabs').innerHTML = SLOTS.map((s, k) => {
      const w = WEAPONS[this.sel[k]];
      return `<button class="pk-tab ${k === i ? 'on' : ''} ${this.conf[k] ? 'ok' : ''}" data-i="${k}"><span class="num">${k + 1}</span>${T[w.id] ? `<img src="${T[w.id]}" alt="">` : SLOT_ICON[k]}<b>${SLOT_NAMES[k]}</b><small>${esc(this.o.name ? this.o.name(w) : w.name)}</small>${this.conf[k] ? `<i class="chk">${icon('check', { size: 14, stroke: 3 })}</i>` : ''}</button>`;
    }).join('');
    const list = byslot(SLOTS[i]), grid = this.root.querySelector('#pkGrid');
    grid.className = 'pk-grid s' + i; // (utilities stand upright; guns and blades are tilted like the Rivals picker)
    const nm = (w) => { const n = this.o.name ? this.o.name(w) : w.name; return `<b class="${n.length > 11 ? 'sm' : ''}">${esc(n)}</b>`; };
    grid.innerHTML = `<button class="pk-card rand" data-id="random">${icon('shuffle', { size: 40, stroke: 2.4 })}<b>Random</b></button>`
      + list.map((w) => { const ok = this.o.has(w.id); return `<button class="pk-card ${this.sel[i] === w.id ? 'on' : ''} ${ok ? '' : 'locked'}" data-id="${w.id}" title="${esc(w.desc || '')}">${T[w.id] ? `<img src="${T[w.id]}" alt="">` : ''}${nm(w)}${ok ? '' : `<i class="lk">${icon('lock', { size: 12, stroke: 2.5 })} LV ${this.o.levelFor(w.id)}</i>`}</button>`; }).join('');
    const left = this.conf.slice(0, 4).map((c, k) => (c ? null : SLOT_NAMES[k])).filter(Boolean);
    this.root.querySelector('#pkHint').textContent = left.length ? `Still to choose: ${left.join(' · ')}. Pick your utility last to lock in, or wait for the timer.` : 'Setup ready.';
    this.root.querySelectorAll('.pk-tab').forEach((b) => (b.onclick = () => this.go(+b.dataset.i)));
    this.root.querySelectorAll('.pk-card').forEach((b) => (b.onclick = () => this.choose(b.dataset.id)));
  }

  choose(id) {
    if (this.done) return;
    const i = this.slot, pool = byslot(SLOTS[i]).filter((w) => this.o.has(w.id));
    if (id === 'random') id = pool[Math.floor(Math.random() * pool.length)].id;
    if (!this.o.has(id)) { this.o.sfx.dry(); return; }
    this.sel[i] = id; this.conf[i] = true; this.o.sfx.ui();
    if (this.conf.every(Boolean)) { this.lock('picked'); return; } // full setup chosen: locked in
    // jump to the next slot still to be chosen (after this one first)
    const order = [1, 2, 3, 0].map((d) => (i + d) % 4), next = order.find((k) => !this.conf[k]);
    if (i === 3 && next !== undefined) this.cfg.toast && this.cfg.toast(`PICK YOUR ${SLOT_NAMES[next].toUpperCase()} TOO`);
    this.slot = next ?? i; this.render();
  }

  // Calls onLock synchronously (inside the click, so the game can still request pointer lock)
  lock() {
    if (this.done) return;
    this.done = true; this.mine = true; clearInterval(this.iv); removeEventListener('keydown', this.keyH);
    this.root.classList.add('locked'); this.renderChips();
    const lo = this.sel.slice();
    this.cfg.onLock(lo);
  }
  // hide the screen (after the match start, or when leaving)
  hide() { this.stop(); this.root.classList.add('out'); setTimeout(() => { if (this.root.classList.contains('out')) { this.root.classList.add('hidden'); this.root.innerHTML = ''; } }, 220); }
  stop() { this.done = true; clearInterval(this.iv); removeEventListener('keydown', this.keyH); }
}

// ---------------------------------------------------------------- map vote (1v1s)
// Both players vote on a grid of map screenshots. Same pick = that map; different picks = a 50/50 flip
// that flickers between the two cards and lands on the winner. A missing vote counts as "no preference".
export class MapVote {
  // o: { items: () => [{ id, name, img }], sfx }
  constructor(root, o) { this.root = root; this.o = o; this.timer = 0; }

  // cfg: { seconds, me: { name, color }, opp: { name, color, bot }, onVote(id), onTimeout(), onLeave() }
  show(cfg) {
    this.cfg = cfg; this.votes = { me: null, opp: null }; this.done = false;
    const items = this.o.items();
    this.root.innerHTML = `
      <div class="mv-top"><div class="mv-title">Vote for a map</div><div class="mv-timer" id="mvTimer">0:${String(cfg.seconds).padStart(2, '0')}</div></div>
      <div class="mv-sub">Same pick: that map. Different picks: 50/50.</div>
      <div class="mv-grid">${items.map((it) => `<button class="mv-card" data-id="${it.id}"><span class="mg-img ${it.id === 'random' ? 'mg-rand' : ''}">${it.id === 'random' ? icon('dices', { size: 46, stroke: 1.7 }) : `<img src="${it.img}" alt="" draggable="false">`}<span class="mv-dots"></span></span><b>${esc(it.name)}</b></button>`).join('')}</div>
      <div class="mv-who"><span class="mv-p" style="--tc:${hex(cfg.me.color)}">${esc(cfg.me.name)} <em id="mvMe">voting…</em></span><span class="mv-p" style="--tc:${hex(cfg.opp.color)}">${esc(cfg.opp.name)}${cfg.opp.bot ? ' <span class="botbadge">BOT</span>' : ''} <em id="mvOpp">voting…</em></span></div>
      <div class="mv-result" id="mvResult"></div>
      <button class="pk-leave" id="mvLeave">${icon('log-out', { size: 16 })} Leave</button>`;
    this.root.querySelectorAll('.mv-card').forEach((b) => (b.onclick = () => { if (this.done) return; this.o.sfx && this.o.sfx.ui(); this.setVote('me', b.dataset.id); cfg.onVote && cfg.onVote(b.dataset.id); }));
    this.root.querySelector('#mvLeave').onclick = () => { this.stop(); cfg.onLeave && cfg.onLeave(); };
    this.root.classList.remove('hidden', 'out', 'rev');
    const t0 = performance.now();
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      const left = Math.max(0, cfg.seconds - (performance.now() - t0) / 1000);
      const el = this.root.querySelector('#mvTimer'); if (el) el.textContent = `0:${String(Math.ceil(left)).padStart(2, '0')}`;
      if (left <= 0) { clearInterval(this.timer); this.done = true; cfg.onTimeout && cfg.onTimeout(); }
    }, 100);
  }

  setVote(who, id) {
    if (!this.cfg) return;
    this.votes[who] = id;
    const name = (this.o.items().find((x) => x.id === id) || { name: '—' }).name;
    const el = this.root.querySelector(who === 'me' ? '#mvMe' : '#mvOpp'); if (el) el.textContent = id ? name : 'voting…';
    this.root.querySelectorAll('.mv-card').forEach((c) => {
      const dots = [['me', this.cfg.me.color], ['opp', this.cfg.opp.color]].filter(([w]) => this.votes[w] === c.dataset.id);
      c.querySelector('.mv-dots').innerHTML = dots.map(([, col]) => `<i style="background:${hex(col)}"></i>`).join('');
      c.classList.toggle('mine', this.votes.me === c.dataset.id);
    });
  }

  // a, b: the two votes (ids or null); win: the vote that won; mapName: the map that will be played.
  // Resolves once the flip has landed and the result has been shown.
  reveal(a, b, win, mapName) {
    this.stop(); this.done = true;
    this.root.classList.add('rev');
    const card = (id) => this.root.querySelector(`.mv-card[data-id="${id}"]`);
    const res = this.root.querySelector('#mvResult');
    const land = () => {
      this.root.querySelectorAll('.mv-card').forEach((c) => c.classList.remove('hot'));
      const c = card(win); if (c) c.classList.add('hot', 'won');
      res.innerHTML = `<span>Map</span><b>${esc(mapName)}</b>${win === 'random' ? '<small>picked at random</small>' : ''}`;
      res.classList.add('on');
      this.o.sfx && this.o.sfx.countdown && this.o.sfx.countdown(true);
    };
    return new Promise((done) => {
      if (!a || !b || a === b) { land(); setTimeout(done, 1500); return; }
      // 50/50: flicker between the two picks, slowing down, and stop on the winner
      const seq = []; let t = 0, gap = 70, on = Math.random() < 0.5 ? a : b;
      while (gap < 340) { seq.push([t, on]); on = on === a ? b : a; t += gap; gap *= 1.22; }
      if (seq[seq.length - 1][1] !== win) seq.push([t, win]), (t += gap);
      seq.forEach(([at, id]) => setTimeout(() => {
        this.root.querySelectorAll('.mv-card').forEach((c) => c.classList.remove('hot'));
        const c = card(id); if (c) c.classList.add('hot'); this.o.sfx && this.o.sfx.ui();
      }, at));
      setTimeout(() => { land(); setTimeout(done, 1500); }, t + 120);
    });
  }

  stop() { clearInterval(this.timer); }
  hide() { this.stop(); this.cfg = null; this.root.classList.add('out'); setTimeout(() => { if (this.root.classList.contains('out')) { this.root.classList.add('hidden'); this.root.innerHTML = ''; } }, 220); }
}
