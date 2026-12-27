// Three daily challenges, the same for everyone on a given day, saved in this browser. Finishing one pays XP.
const KEY = 'bdn_duels_daily';
export const CHALLENGES = {
  kills: { text: 'Get 10 eliminations', goal: 10, xp: 400 },
  heads: { text: 'Get 4 headshot eliminations', goal: 4, xp: 400 },
  melee: { text: 'Get 3 melee eliminations', goal: 3, xp: 400 },
  rounds: { text: 'Win 5 rounds', goal: 5, xp: 400 },
  wins: { text: 'Win 2 matches', goal: 2, xp: 500 },
  matches: { text: 'Finish 3 matches', goal: 3, xp: 350 },
  damage: { text: 'Deal 1500 damage', goal: 1500, xp: 350 },
  parkour: { text: 'Clear 5 parkour levels', goal: 5, xp: 400 },
};

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function pick(date) { // three different ones, always the same three for the same date
  let h = 2166136261;
  for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const ids = Object.keys(CHALLENGES), out = [];
  while (out.length < 3) { h = Math.imul(h ^ (h >>> 13), 1274126177) | 0; out.push(ids.splice((h >>> 0) % ids.length, 1)[0]); }
  return out;
}
let state = null;
function load() {
  const date = today();
  if (state && state.date === date) return state;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.date === date) return (state = s); } catch (e) {}
  return (state = { date, have: {} });
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

export function dailyList() {
  const s = load();
  return pick(s.date).map((id) => ({ id, ...CHALLENGES[id], have: Math.min(CHALLENGES[id].goal, Math.floor(s.have[id] || 0)) }));
}
// count `n` towards challenge `id`; returns the challenge if that just finished it
export function dailyBump(id, n = 1) {
  const s = load(), c = CHALLENGES[id];
  if (!pick(s.date).includes(id)) return null;
  const before = s.have[id] || 0;
  if (before >= c.goal) return null;
  s.have[id] = before + n; save();
  return s.have[id] >= c.goal ? c : null;
}
