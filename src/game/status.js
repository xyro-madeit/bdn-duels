// Chill and freeze, shared by everything that can be hit: dummies, bots, you and the online opponent.
//   chill  = stacking slow from the Permafrost's bullets (5% per stack, up to 50%), fades 1.5 s after the last hit
//   freeze = rooted (no walking or jumping, you can still shoot) for a time the freeze grenade decides
export const CHILL_PER = 0.05, CHILL_MAX = 10;
export function addChill(o, n = 1, time = 1.5) {
  o.chillN = Math.min(CHILL_MAX, (o.chillT > 0 ? o.chillN || 0 : 0) + n);
  o.chillT = Math.max(o.chillT || 0, time);
}
export function addFreeze(o, time) { o.freezeT = Math.max(o.freezeT || 0, time); }
export function tickStatus(o, dt) {
  if (o.chillT > 0) { o.chillT -= dt; if (o.chillT <= 0) o.chillN = 0; }
  if (o.freezeT > 0) o.freezeT -= dt;
}
export const isFrozen = (o) => (o.freezeT || 0) > 0;
// speed multiplier from the status (1 = none, 0 = frozen)
export const slowOf = (o) => (isFrozen(o) ? 0 : 1 - Math.min(CHILL_MAX * CHILL_PER, (o.chillT > 0 ? o.chillN || 0 : 0) * CHILL_PER));
// 0..1 how icy they look
export const iceLevel = (o) => (isFrozen(o) ? 1 : o.chillT > 0 ? Math.min(0.7, (o.chillN || 0) / CHILL_MAX * 0.7 + 0.1) : 0);
