// In-match chat. Keyboard: the chat key (/ by default, rebindable in Keybinds) opens a text box, Enter sends, Esc cancels. Controller: the chat
// button opens a quick-chat list (D-pad up/down to pick, A to send, B to close). Messages show as a bubble under the
// sender's portrait in the top bar (see Hud.say). While it's open the game ignores movement and fire input.
export const QUICK = ["Let's go", 'gg', 'Nice shot', 'Good luck', 'One more?', 'Oops'];
export const MAX_LEN = 80;

export class Chat {
  constructor(root, input, onSend) {
    this.input = input; this.onSend = onSend; this.open = false; this.mode = null; this.sel = 0;
    root.insertAdjacentHTML('beforeend', `<div id="chatBox"><input maxlength="${MAX_LEN}" placeholder="Say something..." autocomplete="off" spellcheck="false"><small>ENTER to send · ESC to cancel</small></div><div id="quickChat"></div>`);
    this.box = root.querySelector('#chatBox'); this.field = this.box.querySelector('input'); this.quick = root.querySelector('#quickChat');
    this.field.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); const t = this.field.value.trim(); this.close(); if (t) this.onSend(t.slice(0, MAX_LEN)); }
      else if (e.key === 'Escape') this.close();
    });
    this.field.addEventListener('blur', () => { if (this.mode === 'type') this.close(); });
  }
  openType() {
    if (this.open) return;
    this.open = true; this.mode = 'type'; this.input.typing = true; this.input.down.clear(); this.input.pressed.clear();
    this.field.value = ''; this.box.classList.add('on'); setTimeout(() => this.field.focus(), 0);
  }
  openQuick() {
    if (this.open) return;
    this.open = true; this.mode = 'quick'; this.sel = 0; this.input.typing = true; this.input.down.clear(); this.input.pressed.clear();
    this.paintQuick(); this.quick.classList.add('on');
  }
  paintQuick() { this.quick.innerHTML = QUICK.map((q, i) => `<div class="${i === this.sel ? 'sel' : ''}">${q}</div>`).join('') + '<small>D-pad pick · A send · B close</small>'; }
  close() {
    if (!this.open) return;
    this.open = false; this.mode = null; this.input.typing = false; this.input.down.clear(); this.input.pressed.clear();
    this.box.classList.remove('on'); this.quick.classList.remove('on'); if (document.activeElement === this.field) this.field.blur();
  }
  // per tick: drive the controller list from the pad's presses (they still land in input.pressed)
  frame() {
    if (this.mode !== 'quick') return;
    const p = this.input.pressed, hit = (c) => p.delete(c);
    if (hit('GP_UP')) { this.sel = (this.sel + QUICK.length - 1) % QUICK.length; this.paintQuick(); }
    if (hit('GP_DOWN')) { this.sel = (this.sel + 1) % QUICK.length; this.paintQuick(); }
    if (hit('GP_A')) { const t = QUICK[this.sel]; this.close(); this.onSend(t); return; }
    if (hit('GP_B') || hit('GP_SELECT')) { this.close(); return; }
    p.clear();
  }
}

// Basic swear filter: the vowels of a listed word become asterisks ("f*ck", "sh*t"), so the message still reads.
// Long roots match inside words (fucking, bullshit); short ones only as whole words (or plurals), so "cockpit" or
// "Dickens" are left alone.
const ROOTS = ['fuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'pussy', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard', 'motherfuck', 'dickhead', 'wanker', 'twat'];
const STARTS = ['dick', 'cock', 'fag', 'damn', 'piss', 'crap', 'tits'];
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// letters may be stretched ("fuuuck") or broken up with . _ - between them ("f.u.c.k")
const loose = (w) => w.split('').map((c) => esc(c) + '+').join('[\\s._-]*');
const BAD = new RegExp(`(${ROOTS.map(loose).join('|')})|\\b(${STARTS.map(loose).join('|')})(?=s?\\b)`, 'gi');
const star = (m) => { const s = m.replace(/[aeiou]/gi, '*'); return s === m ? m[0] + '*'.repeat(m.length - 1) : s; };
export function censor(text) { return String(text).replace(BAD, star); }
