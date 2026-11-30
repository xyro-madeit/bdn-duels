// Pre-match flow screens: the LOADING screen (who is playing, which mode and map, progress) and the
// LOADOUT pick (10 s to choose primary, secondary, melee and utility; picking the utility with a full
// setup locks it in and closes the screen). Pure DOM; main.js supplies the data and callbacks.
import { WEAPONS, SLOTS, byslot } from '../weapons/defs.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const SLOT_NAMES = ['Primary', 'Secondary', 'Melee', 'Utility'];
const SLOT_ICON = {
  0: '<svg viewBox="0 0 48 24"><path d="M2 11h26l3-4h10v5h5v4H33l-2 4h-6l-1-4H2z" fill="currentColor"/></svg>',
  1: '<svg viewBox="0 0 48 24"><path d="M8 6h28v6h-9v6h-7v-6H8z" fill="currentColor"/></svg>',
  2: '<svg viewBox="0 0 48 24"><path d="M6 20 28 4l4 4L12 22zM30 3l12-1-1 12-4-4z" fill="currentColor"/></svg>',
  3: '<svg viewBox="0 0 48 24"><circle cx="24" cy="14" r="8" fill="currentColor"/><rect x="21" y="2" width="6" height="5" rx="1" fill="currentColor"/></svg>',
};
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
      <div class="ld-pill"><span class="ico">⚔</span><b>${esc(info.modeName)}</b><u></u><span class="ico pin">◉</span><b>${esc(info.mapName)}</b></div>
      <div class="ld-teams n${info.teams.length}">${panels}</div>
      <div class="ld-load"><svg class="spin" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 1-8.5 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><b id="ldLabel">LOADING MATCH…</b></div>
      <div class="ld-bar"><i id="ldFill"></i><span id="ldPct">0%</span></div>
      <div class="ld-tip"><span>💡</span><b>TIP:</b> ${esc(TIPS[this.tipI++ % TIPS.length])}</div>`;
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
        <div class="pk-timer" id="pkTimer">0:${String(cfg.seconds).padStart(2, '0')}</div>
        <div class="pk-chips opp" id="pkOpp"></div>
      </div>
      <button class="pk-leave" id="pkLeave">✕ Leave</button>
      <div class="pk-title" id="pkTitle"></div>
      <div class="pk-tabs" id="pkTabs"></div>
      <div class="pk-grid" id="pkGrid"></div>
      <div class="pk-hint" id="pkHint"></div>`;
    this.root.querySelector('#pkLeave').onclick = () => { this.stop(); this.cfg.onLeave && this.cfg.onLeave(); };
    this.renderChips(); this.render();
    clearInterval(this.iv); const t0 = performance.now();
    this.iv = setInterval(() => {
      this.left = Math.max(0, cfg.seconds - (performance.now() - t0) / 1000);
      const el = this.root.querySelector('#pkTimer'); if (!el) return;
      const s = Math.ceil(this.left); el.textContent = '0:' + String(s).padStart(2, '0'); el.classList.toggle('hot', this.left <= 3);
      if (this.left <= 0) this.lock('timer');
    }, 100);
    this.keyH = (e) => { if (this.done) return; const n = +e.key; if (n >= 1 && n <= 4) { this.go(n - 1); e.preventDefault(); } };
    addEventListener('keydown', this.keyH);
  }

  renderChips() {
    const c = this.cfg, chip = (p) => `<div class="pk-chip ${p.locked ? 'ok' : ''}" style="--tc:${hex(p.color ?? 0x36d6b0)}">${avatar(p.color ?? 0x36d6b0)}<span class="nm">${esc(p.name)}</span>${p.bot ? '<span class="botbadge">BOT</span>' : star(p.lvl ?? 1)}<em>${p.locked ? '✓ READY' : 'PICKING…'}</em></div>`;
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
      return `<button class="pk-tab ${k === i ? 'on' : ''} ${this.conf[k] ? 'ok' : ''}" data-i="${k}"><span class="num">${k + 1}</span>${T[w.id] ? `<img src="${T[w.id]}" alt="">` : SLOT_ICON[k]}<b>${SLOT_NAMES[k]}</b><small>${esc(w.name)}</small>${this.conf[k] ? '<i class="chk">✓</i>' : ''}</button>`;
    }).join('');
    const list = byslot(SLOTS[i]);
    this.root.querySelector('#pkGrid').innerHTML = `<button class="pk-card rand" data-id="random"><svg viewBox="0 0 24 24"><path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>Random</b></button>`
      + list.map((w) => { const ok = this.o.has(w.id); return `<button class="pk-card ${this.sel[i] === w.id ? 'on' : ''} ${ok ? '' : 'locked'}" data-id="${w.id}" title="${esc(w.desc || '')}">${T[w.id] ? `<img src="${T[w.id]}" alt="">` : ''}<b>${esc(w.name)}</b>${ok ? '' : `<i class="lk">🔒 LV ${this.o.levelFor(w.id)}</i>`}</button>`; }).join('');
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
