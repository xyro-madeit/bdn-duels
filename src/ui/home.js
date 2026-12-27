// Home-only presentation. Match rules and event handlers stay in main.js.
import { icon } from './icons.js';

const groups = [
  { name: 'Play online', kind: 'online', ids: ['online', '2v2on', '1v1v1on', 'sniper'] },
  { name: 'Play vs bots', kind: 'bots', ids: ['duel', '2v2', '1v1v1', '3v3', 'ffa'] },
  { name: 'Training', kind: 'training', ids: ['range', 'parkour'] },
];
// Original BDN character key art is representative of the match type, not a promise of a particular map.
const presentation = {
  online:    { icon: 'swords',    short: 'Real opponent',      art: 'harbor', meta: '1 vs 1 · First to 5 rounds' },
  '2v2on':   { icon: 'users',     short: '2 teams of 2',       art: 'warehouse', meta: 'Team battle · Online' },
  '1v1v1on': { icon: 'target',    short: '3-player duel',     art: 'courtyard', meta: '3 players · Free-for-all' },
  sniper:    { icon: 'crosshair', short: '8-player FFA',       art: 'rooftops', meta: '8 players · Snipers & knives' },
  duel:      { icon: 'swords',    short: '1 opponent',         art: 'harbor', meta: '1 vs 1 · First to 5 rounds' },
  '2v2':     { icon: 'users',     short: '2 teams of 2',        art: 'warehouse', meta: 'Team battle · First to 5 rounds' },
  '1v1v1':   { icon: 'target',    short: '3-player duel',      art: 'courtyard', meta: '3 players · Free-for-all' },
  '3v3':     { icon: 'users',     short: '2 teams of 3',        art: 'crateyard', meta: 'Team battle · First to 5 rounds' },
  ffa:       { icon: 'crosshair', short: '6-player FFA',        art: 'quarry', meta: '6 players · First to 15 eliminations' },
  range:     { icon: 'target',    short: 'Test your loadout',   art: 'arena', meta: 'Free play · No time limit' },
  parkour:   { icon: 'flag',      short: 'Obstacle courses',   art: 'crossroads', meta: 'Solo · Saved progress' },
};
const esc = s => String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const info = m => presentation[m.id] || { icon: 'gamepad', short: m.desc, art: 'arena', meta: '' };
const art = (m, base = import.meta.env.BASE_URL) => presentation[m.id] ? base + 'ui/modes/' + m.id + '.webp' : base + 'ui/cover.webp';
const kind = m => m.online || m.party ? 'online' : m.range || m.parkour ? 'training' : 'bots';
const kindLabel = m => kind(m) === 'online' ? 'ONLINE' : kind(m) === 'training' ? 'TRAINING' : 'VS BOTS';

export function renderHomeModes(root, modes, selected) {
  const all = Object.values(modes);
  const signature = JSON.stringify(all.map(m => [m.id, m.name, m.desc]));
  // Keep the same elements when only selection changes; keyboard and controller focus stay put.
  if (root.dataset.modeSignature === signature) {
    root.querySelectorAll('[data-m]').forEach(b => {
      const on = b.dataset.m === selected;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    return;
  }
  const focused = document.activeElement?.closest('#lmodes button')?.dataset.m;
  root.dataset.modeSignature = signature;
  const groupIds = new Set(groups.flatMap(g => g.ids));
  const sections = [...groups, {name:'Other modes', kind:'other', ids:all.filter(m => !groupIds.has(m.id)).map(m => m.id)}];
  root.innerHTML = sections.map(g => {
    const list = g.ids.map(id => modes[id]).filter(Boolean);
    if (!list.length) return '';
    return `<section class="home-mode-group" data-kind="${g.kind}"><h3>${g.name}</h3><div class="home-mode-cards">${list.map(m => {
      const p = info(m), on = m.id === selected;
      return `<button class="mcard ${on ? 'on' : ''}" data-m="${esc(m.id)}" aria-pressed="${on}" title="${esc(m.desc)}"><span class="mode-art"><img src="${esc(art(m))}" alt="" draggable="false" decoding="async" /></span><span class="mode-copy"><b>${esc(m.name)}</b><small>${esc(p.short)}</small></span><span class="mode-selected">${icon('check', {size:15, stroke:3})}</span></button>`;
    }).join('')}</div></section>`;
  }).join('');
  if (focused) root.querySelectorAll('button').forEach(b => { if (b.dataset.m === focused) b.focus({preventScroll:true}); });
}
export function renderHomeSelection(m, baseURL = '/') {
  const p = info(m), hero = document.getElementById('homeHero');
  if (hero.dataset.mode === m.id) return;
  hero.dataset.mode = m.id;
  hero.dataset.kind = kind(m);
  hero.style.setProperty('--hero-image', `url("${art(m, baseURL)}")`);
  document.getElementById('homeModeName').textContent = m.name;
  document.getElementById('homeModeDesc').textContent = m.desc;
  document.getElementById('homeModeKind').textContent = kindLabel(m);
  document.getElementById('homeModeMeta').textContent = p.meta;
}
