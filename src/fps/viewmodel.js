import * as THREE from 'three';
import { buildGun, buildArm } from '../weapons/models.js';
import { WEAPONS } from '../weapons/defs.js';
import { Frost } from '../fx/frost.js';

// First-person weapon rendered in its own scene + camera (fixed FOV, never clips walls).
// Rig hierarchy: rig (pose/anim) > holder (scale + per-class base angle) > { item, rightArm, leftArm }.
// The item is a sibling of the arms so it can leave the hands: inspect = toss it up, spin, catch.
const VM_SCALE = 0.6;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const TAU = Math.PI * 2;

// Keyframe track: K = [[t, [v0, v1, ...]], ...] sorted by t; smoothstep between keys, held past the ends.
function track(p, K) {
  if (p <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) {
    if (p <= K[i][0]) {
      const [t0, a] = K[i - 1], [t1, b] = K[i], k = ease((p - t0) / (t1 - t0));
      return a.map((v, j) => v + (b[j] - v) * k);
    }
  }
  return K[K.length - 1][1];
}
const Z6 = [0, 0, 0, 0, 0, 0], Z3 = [0, 0, 0];
// Rotation track: K = [[t, [rx, ry, rz]], ...] Euler keys, blended as rotations (slerp) so big turns take the short way round.
function qtrack(p, K, out) {
  if (!K.q) K.q = K.map(([, v]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0], v[1], v[2])));
  if (p <= K[0][0]) return out.copy(K.q[0]);
  for (let i = 1; i < K.length; i++) if (p <= K[i][0]) return out.slerpQuaternions(K.q[i - 1], K.q[i], ease((p - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
  return out.copy(K.q[K.length - 1]);
}
const _thR = new THREE.Quaternion(), _thE = new THREE.Euler(), _thQ = new THREE.Quaternion(), _thP = new THREE.Quaternion(), _thPi = new THREE.Quaternion(), _thV = new THREE.Vector3();

// Knife skin move sets, keyed from the reference clips. Each part: rig keys ([x, y, z, rx, ry, rz] over 0..1),
// spin(t) = the knife's turn in its own blade plane about `pivot` ([y, z] in the knife's frame: the karambit's ring,
// the balisong's pins), handles(t) = [A, B] balisong handle angles (0 = open in the hand, +-PI = folded over the blade).
// lift(t) 0..1 pushes the knife out past the fingertips (`lift` = camera-space offset; or lift(t) returns its own offset) while it spins, so the hand
// block doesn't hide it. equip plays on its own clock (dur in seconds) and runs on past the 0.45 s equip until you swing.
// swing / swing2 alternate per click; stab is the backstab (you were behind someone when you swung).
const sm = (t, a, b) => ease(clamp01((t - a) / (b - a)));
const _skV = new THREE.Vector3(), _skQ = new THREE.Quaternion();
const bump = (t, a, b) => Math.sin(Math.PI * clamp01((t - a) / (b - a)));
const SKIN_ANIM = {
  karambit: {
    pivot: [-0.122, -0.016], lift: [-0.03, 0.13, -0.05],
    equip: { dur: 1.15, rig: [[0, [0.02, -0.25, 0.05, -0.6, 0, 0]], [0.12, [-0.03, 0.0, -0.05, 0.2, 0, 0.1]], [0.68, [-0.03, 0.0, -0.05, 0.2, 0, 0.1]], [0.82, [-0.06, -0.06, 0, -0.2, 0, 0.25]], [1, Z6]],
      spin: (t) => -TAU * 3 * sm(t, 0.06, 0.68), lift: (t) => sm(t, 0.02, 0.12) * (1 - sm(t, 0.66, 0.8)) },
    // right-to-left slash out of view, back up spinning once round the finger
    swing: { rig: [[0, Z6], [0.18, [0.07, 0.05, 0.02, 0.2, -0.6, -0.5]], [0.38, [-0.12, 0, -0.08, -0.1, 0.7, 0.6]], [0.5, [-0.28, -0.1, -0.05, -0.3, 1.1, 0.9]], [0.62, [-0.18, -0.2, 0.02, -0.5, 0.6, 0.4]], [0.8, [-0.03, 0.03, 0, 0.15, 0.1, 0.1]], [1, Z6]],
      spin: (p) => -TAU * sm(p, 0.58, 0.98), lift: (p) => bump(p, 0.55, 1) },
    // high, then down to the left
    swing2: { rig: [[0, Z6], [0.18, [0.05, 0.1, 0.03, 0.7, -0.2, -0.3]], [0.38, [-0.08, -0.1, -0.08, -0.7, 0.3, 0.5]], [0.5, [-0.16, -0.24, -0.02, -1.1, 0.5, 0.7]], [0.65, [-0.1, -0.15, 0.02, -0.5, 0.3, 0.3]], [0.82, [-0.02, 0.03, 0, 0.15, 0, 0.1]], [1, Z6]],
      spin: (p) => -TAU * sm(p, 0.6, 0.98), lift: (p) => bump(p, 0.57, 1) },
    // backstab: raised high, driven forward and down into their back, pulled out with a spin
    stab: { rig: [[0, Z6], [0.2, [0.02, 0.14, 0.06, 0.9, 0, -0.1]], [0.38, [-0.06, -0.02, -0.16, -0.5, 0.2, 0.2]], [0.5, [-0.07, -0.04, -0.18, -0.55, 0.2, 0.2]], [0.68, [0, -0.05, 0, -0.2, 0, 0]], [1, Z6]],
      spin: (p) => -TAU * sm(p, 0.62, 0.98), lift: (p) => bump(p, 0.6, 1) },
    // up and spun three and a half times, held up close with the hook hanging down, spun back the right way up, lowered
    inspect: { rig: [[0, Z6], [0.06, [-0.03, 0.0, -0.05, 0.2, 0, 0.1]], [0.24, [-0.03, 0.0, -0.05, 0.2, 0, 0.1]], [0.3, [-0.03, 0.1, 0.0, 0.1, 0, 0.2]], [0.5, [-0.025, 0.105, 0.0, 0.08, 0.08, 0.24]], [0.72, [-0.03, 0.1, 0.0, 0.1, 0, 0.2]], [0.78, [-0.03, 0.0, -0.05, 0.2, 0, 0.1]], [0.9, [-0.04, -0.02, 0, 0.1, 0, 0.1]], [1, Z6]],
      spin: (t) => -TAU * (3.42 * sm(t, 0.06, 0.26) + 1.58 * sm(t, 0.76, 0.92)),
      lift: (t) => { // while it hangs from the finger it's held up and in front of the hand
        const a = sm(t, 0.02, 0.08) * (1 - sm(t, 0.9, 0.98)), h = sm(t, 0.24, 0.3) * (1 - sm(t, 0.74, 0.8));
        return [-0.03 * a - 0.09 * h, 0.13 * a + 0.12 * h, -0.05 * a + 0.1 * h];
      } },
  },
  balisong: {
    pivot: [0.03, 0], lift: [-0.04, 0.1, -0.04],
    // comes up folded, flips open twice with the latch handle swinging round, settles lying flat
    equip: { dur: 1.25, rig: [[0, [0.03, -0.22, 0.04, -0.6, 0, 0]], [0.1, [-0.05, 0.06, 0, 0.3, 0, -0.3]], [0.75, [-0.04, 0.04, 0, 0.2, 0, -0.2]], [1, Z6]],
      spin: (t) => TAU * 2 * sm(t, 0.08, 0.78), handles: (t) => [Math.PI * (1 - sm(t, 0.55, 0.8)), -Math.PI - TAU * 2.5 * sm(t, 0.08, 0.8)], lift: (t) => sm(t, 0.02, 0.12) * (1 - sm(t, 0.75, 0.95)) },
    swing: { rig: [[0, Z6], [0.18, [0.1, 0.03, 0.02, 0.1, -0.5, 0]], [0.38, [-0.12, 0, -0.1, 0, 0.6, 0]], [0.5, [-0.3, -0.06, -0.05, 0, 1.0, 0.1]], [0.65, [-0.12, -0.12, 0, 0, 0.4, 0]], [0.85, [-0.02, 0.02, 0, 0.1, 0, 0]], [1, Z6]],
      spin: (p) => TAU * sm(p, 0.55, 0.95), handles: (p) => [Math.PI * 0.6 * bump(p, 0.55, 0.9), -TAU * sm(p, 0.5, 0.95)], lift: (p) => bump(p, 0.5, 1) },
    swing2: { rig: [[0, Z6], [0.18, [-0.1, 0.02, 0.02, 0, 0.5, 0]], [0.38, [0.1, -0.02, -0.1, 0, -0.5, 0]], [0.5, [0.24, -0.06, -0.04, 0, -0.9, 0]], [0.65, [0.1, -0.12, 0, 0, -0.3, 0]], [0.85, [0.01, 0.02, 0, 0.1, 0, 0]], [1, Z6]],
      spin: (p) => -TAU * sm(p, 0.55, 0.95), handles: (p) => [Math.PI * 0.6 * bump(p, 0.55, 0.9), TAU * sm(p, 0.5, 0.95)], lift: (p) => bump(p, 0.5, 1) },
    stab: { rig: [[0, Z6], [0.2, [0.03, 0.1, 0.06, 0.5, -0.4, -0.6]], [0.38, [-0.04, -0.02, -0.18, 0, -1.2, 0]], [0.5, [-0.05, -0.03, -0.2, 0, -1.25, 0]], [0.68, [0, -0.04, 0, 0, -0.4, 0]], [1, Z6]],
      spin: (p) => TAU * sm(p, 0.6, 0.98), handles: (p) => [Math.PI * 0.6 * bump(p, 0.6, 0.92), -TAU * sm(p, 0.55, 0.95)], lift: (p) => bump(p, 0.55, 1) },
    // flips, then stood up blade-up to show the handles, flipped blade-down and held, flipped back and laid down again
    inspect: { rig: [[0, Z6], [0.05, [-0.04, 0.05, 0, 0.2, 0, -0.4]], [0.25, [-0.04, 0.05, 0, 0.2, 0, -0.4]], [0.3, [-0.05, 0.04, 0.06, 0.1, 0.85, -1.5]], [0.5, [-0.05, 0.045, 0.06, 0.1, 0.95, -1.52]], [0.52, [-0.05, 0.04, 0.06, 0.1, 0.85, -1.5]],
      [0.6, [-0.05, 0.06, 0.06, 0.1, -0.8, -1.5]], [0.78, [-0.05, 0.06, 0.06, 0.1, -0.9, -1.48]], [0.8, [-0.05, 0.06, 0.06, 0.1, -0.8, -1.5]], [0.92, [-0.04, 0.04, 0, 0.2, 0, -0.4]], [1, Z6]],
      spin: (t) => TAU * 2 * sm(t, 0.05, 0.25) + Math.PI * sm(t, 0.52, 0.6) + (Math.PI + TAU) * sm(t, 0.8, 0.92),
      handles: (t) => [Math.PI * 0.8 * (bump(t, 0.05, 0.25) + bump(t, 0.52, 0.6) + bump(t, 0.8, 0.92)), -TAU * (3 * sm(t, 0.05, 0.25) + sm(t, 0.52, 0.6) + 2 * sm(t, 0.8, 0.92))],
      lift: (t) => sm(t, 0.02, 0.06) * (1 - sm(t, 0.92, 0.99)) },
  },
};

// Assault rifle animations, keyed from the reference clips. Rig offsets are [x, y, z, rx, ry, rz]
// (rx > 0 muzzle up, ry > 0 muzzle left, rz > 0 rolls the top to the left, so the magazine side faces you).
const RIFLE = {
  // equip: swung up from low right, rolled over, settles with a small overshoot
  equip: [[0, [0.05, -0.26, 0.04, 0.5, 0, 1.1]], [0.45, [0.01, -0.03, 0.01, 0.22, 0.05, 0.2]], [0.78, [0, 0.006, 0, -0.04, 0, -0.04]], [1, Z6]],
  // reload: tilt the mag side toward you, left hand pulls the mag down and away, brings a fresh one up,
  // seats it, then the rifle is tipped muzzle-up (charging check) and drops back into the hold
  reload: [
    [0, Z6], [0.12, [-0.03, 0.06, -0.015, 0.35, 0.18, -0.85]], [0.24, [-0.035, 0.065, -0.02, 0.32, 0.22, -1.0]],
    [0.46, [-0.03, 0.06, -0.02, 0.3, 0.25, -1.05]], [0.56, [-0.03, 0.055, -0.015, 0.34, 0.2, -0.85]],
    [0.68, [-0.04, 0.04, 0, 0.45, 0.08, -0.3]], [0.8, [-0.06, 0.02, 0.02, 0.75, 0, -0.1]], [0.91, [-0.01, -0.01, 0, 0.06, 0, 0.02]], [1, Z6],
  ],
  reloadHand: [[0, [0]], [0.08, [0]], [0.2, [1]], [0.58, [1]], [0.7, [0]], [1, [0]]],          // 1 = left hand on the mag
  reloadMag: [[0, Z3], [0.2, Z3], [0.33, [-0.06, -0.42, 0.06]], [0.38, [-0.06, -0.42, 0.06]], [0.49, [-0.01, -0.1, 0]], [0.55, Z3], [1, Z3]],
  // inspect: turn the left side toward you, pop the mag and hold it out to look at it, seat it,
  // then stand the rifle muzzle-up to show the other side, and back to the hold
  inspect: [
    [0, Z6], [0.07, [-0.03, 0.06, -0.01, 0.36, 0.2, -0.9]], [0.3, [-0.025, 0.065, -0.015, 0.32, 0.24, -1.0]], [0.48, [-0.03, 0.06, -0.015, 0.34, 0.22, -0.95]],
    [0.6, [-0.03, 0.055, -0.01, 0.32, 0.2, -0.85]], [0.66, [-0.02, 0.01, 0.01, 0.22, 0.05, -0.1]], [0.73, [-0.06, 0.02, 0.04, 1.05, -0.18, -0.36]],
    [0.9, [-0.05, 0.022, 0.04, 0.95, -0.28, -0.26]], [0.97, [0, -0.006, 0, -0.04, 0, 0.02]], [1, Z6],
  ],
  inspectHand: [[0, [0]], [0.08, [0]], [0.14, [1]], [0.52, [1]], [0.6, [0]], [0.65, [0]], [0.72, [1]], [0.93, [1]], [0.99, [0]], [1, [0]]], // then holds the mag well while it stands upright
  inspectDrop: [[0, [0]], [0.04, [0.5]], [0.08, [0]], [1, [0]]], // left hand lets go of the handguard
  inspectMag: [[0, Z3], [0.14, Z3], [0.21, [-0.17, -0.1, 0.03]], [0.46, [-0.15, -0.08, 0.03]], [0.53, [-0.02, -0.05, 0]], [0.58, Z3], [1, Z3]],
};
const MAG_GRIP = [-0.035, -0.12, 0]; // left hand cups the bottom of the mag

// Akimbo (Energy Pistols): each hand has its own track, [dx, dy, dz, rx, ry, rz] in gun units, applied to that
// pistol around its grip and to its arm. With the muzzle up (rx ~1.3), rz rolls the pistol about its barrel so a side faces you.
const AKIMBO = {
  // equip: both come up from below muzzle-up, tip forward into the hold (the left one a beat later), small dip and settle
  equipR: [[0, [-0.06, -0.4, 0.12, 1.5, 0, 0]], [0.45, [-0.03, -0.08, 0.05, 1.25, 0, 0]], [0.75, [0, 0.01, 0, -0.15, 0, 0]], [1, Z6]],
  equipL: [[0, [0.06, -0.4, 0.12, 1.5, 0, 0]], [0.12, [0.06, -0.4, 0.12, 1.5, 0, 0]], [0.55, [0.03, -0.08, 0.05, 1.25, 0, 0]], [0.85, [0, 0.01, 0, -0.18, 0, 0]], [1, Z6]],
  // inspect: both up, the right one crosses over to show its side while the left drops, both side-on together,
  // then they swap (left one up and turned, right one lowered), both muzzle-up and back down into the hold
  inspectR: [
    [0, Z6], [0.09, Z6], [0.13, [-0.06, 0.04, 0.02, 1.3, 0, 0]], [0.19, [-0.2, 0.07, -0.02, 1.05, 0, -1.45]], [0.32, [-0.21, 0.07, -0.02, 1.0, 0.1, -1.5]],
    [0.38, [-0.1, 0.03, 0, 1.15, 0, -1.45]], [0.54, [-0.09, 0.035, 0, 1.2, 0.05, -1.5]], [0.6, [0.03, -0.1, 0.04, 0.55, -0.35, -1.4]],
    [0.8, [0.04, -0.11, 0.04, 0.5, -0.4, -1.45]], [0.86, [-0.05, 0.02, 0.02, 1.25, 0, 0]], [0.94, [0, 0.008, 0, -0.12, 0, 0]], [1, Z6],
  ],
  inspectL: [
    [0, Z6], [0.09, Z6], [0.13, [0.06, 0.04, 0.02, 1.3, 0, 0]], [0.19, [0.06, -0.2, 0.06, 0.35, 0, 0.3]], [0.32, [0.06, -0.21, 0.06, 0.3, 0, 0.35]],
    [0.38, [0.1, -0.02, 0.02, 1.05, 0, 1.4]], [0.54, [0.1, -0.01, 0.02, 1.1, 0.05, 1.45]], [0.6, [0.2, 0.06, -0.02, 1.1, 0, 1.45]],
    [0.8, [0.21, 0.065, -0.02, 1.05, -0.1, 1.5]], [0.86, [0.05, 0.02, 0.02, 1.25, 0, 0]], [0.95, [0, 0.008, 0, -0.12, 0, 0]], [1, Z6],
  ],
};
// Bolt sniper (Longshot). Rig offsets as RIFLE. Hand tracks: [bolt, mag] weights for the right hand (0 = on the grip),
// `open` = how far the bolt is worked (0 closed, 0.5 lifted, 1 lifted and pulled back), mag = [dx, dy, dz] in gun units.
const S1 = [1], S0 = [0];
const SNIPER = {
  // equip: comes up rolled over with the scope to the left, right hand works the bolt, swings into the hold
  equip: [[0, [-0.05, -0.12, 0.03, 0.45, 0.1, 0.9]], [0.15, [-0.04, -0.04, 0.02, 0.3, 0.1, 0.8]], [0.45, [-0.035, -0.035, 0.02, 0.28, 0.12, 0.75]], [0.7, [-0.01, -0.01, 0.01, 0.1, 0.03, 0.25]], [0.85, [0, 0.004, 0, -0.03, 0, -0.03]], [1, Z6]],
  equipHand: [[0, [0, 0]], [0.08, [0, 0]], [0.16, [1, 0]], [0.5, [1, 0]], [0.6, [0, 0]], [1, [0, 0]]],
  equipOpen: [[0, S0], [0.16, S0], [0.24, [0.5]], [0.32, S1], [0.4, [0.5]], [0.48, S0], [1, S0]],
  // empty reload: rolled scope-left, bolt open, the right hand swaps the mag from below, bolt closed, back
  full: [[0, Z6], [0.1, [-0.04, 0.02, 0.02, 0.3, 0.12, 0.85]], [0.5, [-0.045, 0.025, 0.02, 0.28, 0.14, 0.9]], [0.84, [-0.04, 0.02, 0.02, 0.3, 0.12, 0.85]], [0.93, [0, -0.01, 0, 0.05, 0, 0.05]], [1, Z6]],
  fullHand: [[0, [0, 0]], [0.08, [0, 0]], [0.14, [1, 0]], [0.25, [1, 0]], [0.31, [0, 1]], [0.62, [0, 1]], [0.68, [1, 0]], [0.82, [1, 0]], [0.9, [0, 0]], [1, [0, 0]]],
  fullOpen: [[0, S0], [0.14, S0], [0.19, [0.5]], [0.24, S1], [0.7, S1], [0.75, [0.5]], [0.8, S0], [1, S0]],
  fullMag: [[0, Z3], [0.32, Z3], [0.42, [0.05, -0.4, 0.05]], [0.48, [0.05, -0.4, 0.05]], [0.57, [0.01, -0.1, 0]], [0.62, Z3], [1, Z3]],
  // partial reload: rolled the other way (scope right), the left hand swaps the mag, no bolt
  part: [[0, Z6], [0.12, [0.0, 0.025, 0.02, 0.25, -0.1, -0.8]], [0.5, [0.005, 0.03, 0.02, 0.24, -0.12, -0.85]], [0.8, [0, 0.025, 0.02, 0.25, -0.1, -0.8]], [0.92, [0, -0.01, 0, 0.05, 0, -0.04]], [1, Z6]],
  partLeft: [[0, S0], [0.1, S0], [0.22, S1], [0.68, S1], [0.8, S0], [1, S0]],
  partMag: [[0, Z3], [0.22, Z3], [0.34, [-0.06, -0.4, 0.06]], [0.4, [-0.06, -0.4, 0.06]], [0.52, [-0.01, -0.1, 0]], [0.6, Z3], [1, Z3]],
  // inspect: turned to show its left side while the left hand holds the mag up beside it; mag back in, then tipped
  // muzzle-up and rolled to show the right side with the bolt open (chamber check), bolt closed, back to the hold
  inspect: [
    [0, Z6], [0.05, [0.02, 0.03, 0.01, 0.25, -0.85, -0.1]], [0.28, [0.025, 0.035, 0.01, 0.28, -0.9, -0.12]], [0.33, [0.01, 0.01, 0.01, 0.15, -0.3, 0]],
    [0.4, [-0.03, 0.02, 0.02, 0.4, 0.1, 0.6]], [0.45, [-0.04, 0.03, 0.02, 0.7, 0.2, 0.8]], [0.62, [-0.04, 0.03, 0.02, 0.72, 0.24, 0.85]],
    [0.72, [-0.03, 0.02, 0.02, 0.5, 0.15, 0.6]], [0.84, [0, -0.008, 0, 0.04, 0, 0.02]], [1, Z6],
  ],
  inspectHand: [[0, [0, 0]], [0.34, [0, 0]], [0.4, [1, 0]], [0.46, [1, 0]], [0.52, [0, 0]], [0.62, [0, 0]], [0.66, [1, 0]], [0.72, [1, 0]], [0.78, [0, 0]], [1, [0, 0]]],
  inspectOpen: [[0, S0], [0.4, S0], [0.43, [0.5]], [0.46, S1], [0.66, S1], [0.69, [0.5]], [0.72, S0], [1, S0]],
  inspectLeft: [[0, S0], [0.04, S0], [0.1, S1], [0.3, S1], [0.36, S0], [1, S0]],
  inspectMag: [[0, Z3], [0.1, Z3], [0.16, [-0.12, 0.06, 0.12]], [0.27, [-0.11, 0.07, 0.12]], [0.33, Z3], [1, Z3]],
  // after each shot (unscoped you see it): right hand up to the bolt, lift, pull, push, down, back to the grip
  cycleHand: [[0, S0], [0.12, S0], [0.24, S1], [0.82, S1], [0.95, S0], [1, S0]],
  cycleOpen: [[0, S0], [0.24, S0], [0.34, [0.5]], [0.45, S1], [0.58, S1], [0.68, [0.5]], [0.78, S0], [1, S0]],
};
// Wasp (SMG), keyed from its clips. Each clip: rig = rig offsets, hand = left hand on the mag (0..1), mag = mag offset
// (gun units), hide = [from, to] while the mag is out of sight, spin = mag tumble (radians), jolts = when it slams home.
const SMG = {
  equip: { rig: [[0, [-0.06, -0.1, 0.03, 0.2, 0.55, 0.35]], [0.55, [0.005, 0.006, 0, -0.04, -0.04, -0.05]], [0.8, [0, -0.002, 0, 0.01, 0.01, 0.01]], [1, Z6]] },
  // short reload: tipped up and rolled so the mag points left, left hand swaps it from below
  reload: {
    rig: [[0, Z6], [0.15, [-0.02, 0.05, 0, 0.55, 0.25, -0.95]], [0.5, [-0.025, 0.055, 0, 0.58, 0.28, -1.0]], [0.75, [-0.02, 0.05, 0, 0.5, 0.22, -0.9]], [0.9, [0, -0.008, 0, 0.04, 0, 0.02]], [1, Z6]],
    hand: [[0, S0], [0.1, S0], [0.25, S1], [0.7, S1], [0.85, S0], [1, S0]],
    mag: [[0, Z3], [0.25, Z3], [0.36, [-0.07, -0.38, 0.05]], [0.44, [-0.07, -0.38, 0.05]], [0.58, [-0.01, -0.1, 0]], [0.66, Z3], [1, Z3]],
    hide: [0.36, 0.44], jolts: [0.64],
  },
  // empty reload: the left hand yanks the mag and flings it away down to the right, brings a fresh one up from
  // the lower left, seats it, then the gun is cocked with a snap
  empty: {
    rig: [[0, Z6], [0.12, [-0.02, 0.05, 0, 0.6, 0.3, -1.0]], [0.3, [-0.025, 0.06, 0, 0.75, 0.45, -0.6]], [0.45, [-0.02, 0.05, 0, 0.55, 0.25, -1.05]],
      [0.72, [-0.02, 0.05, 0, 0.55, 0.25, -1.0]], [0.8, [0, 0.02, 0, 0.25, 0, -0.2]], [0.9, [0, -0.01, 0, 0.05, 0, 0.03]], [1, Z6]],
    hand: [[0, S0], [0.08, S0], [0.18, S1], [0.3, S1], [0.34, S0], [0.42, S0], [0.52, S1], [0.7, S1], [0.8, S0], [1, S0]],
    mag: [[0, Z3], [0.18, Z3], [0.28, [-0.06, -0.14, 0.02]], [0.3, [-0.06, -0.14, 0.02]], [0.4, [0.6, -0.12, 0.1]], [0.48, [-0.15, -0.45, 0.05]], [0.6, [-0.01, -0.1, 0]], [0.68, Z3], [1, Z3]],
    spin: [[0, S0], [0.3, S0], [0.4, [4]], [0.41, S0], [1, S0]],
    hide: [0.4, 0.48], jolts: [0.66, 0.79],
  },
  // inspect: mag side up, flip to the other side and back, pull the mag and hold it up beside the gun, look the gun
  // over side-on, then seat the mag and back to the hold
  inspect: {
    rig: [[0, Z6], [0.1, Z6], [0.14, [-0.02, 0.05, 0.01, 0.45, 0.3, -0.95]], [0.22, [-0.02, 0.055, 0.01, 0.5, 0.35, -1.0]], [0.25, [-0.01, 0.05, 0.01, 0.9, 0.1, -0.2]],
      [0.29, [0, 0.05, 0.01, 0.5, -0.3, 1.0]], [0.32, [0, 0.05, 0.01, 0.5, -0.3, 0.95]], [0.36, [-0.02, 0.05, 0.01, 0.45, 0.3, -0.95]], [0.42, [0.01, 0.04, 0, 0.5, -0.3, -0.35]],
      [0.54, [0.01, 0.04, 0, 0.52, -0.32, -0.38]], [0.58, [0, 0.03, 0, 0.75, -0.1, -0.1]], [0.66, [0, 0.03, 0, 0.78, -0.12, -0.12]], [0.7, [-0.02, 0.05, 0.01, 0.45, 0.3, -0.95]],
      [0.78, [-0.02, 0.05, 0.01, 0.45, 0.28, -0.9]], [0.84, [0, -0.008, 0, 0.04, 0, 0.02]], [0.88, Z6], [1, Z6]],
    hand: [[0, S0], [0.34, S0], [0.4, S1], [0.72, S1], [0.78, S0], [1, S0]],
    mag: [[0, Z3], [0.4, Z3], [0.46, [-0.14, -0.02, 0.05]], [0.55, [-0.16, 0, 0.05]], [0.6, [-0.12, 0.1, 0.06]], [0.66, [-0.12, 0.1, 0.06]], [0.71, [-0.01, -0.06, 0]], [0.74, Z3], [1, Z3]],
    held: true, jolts: [0.73],
  },
};

const BOLT_GRIP = [0.025, 0.0, 0.035]; // where the right hand holds the bolt knob (behind and right of it)

const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);

// Gunblade, keyed from the reference clips. Both forms show the same rifle model; the sword form (gunblade_blade)
// holds it up to the right like a blade through its def's fixed pose, rolled so its flat side faces you. Sword-form
// offsets are relative to that hold. Inspect tracks run over the def's inspect.dur (4.2 s rifle, 5.2 s sword).
const GBD = WEAPONS.gunblade_blade, GB_POSE = new THREE.Euler(GBD.pose.x, GBD.pose.y, GBD.pose.z);
const GB_DHIP = WEAPONS.gunblade.vm.hip.map((v, i) => v - GBD.vm.hip[i]); // rifle hip minus sword hip
const gbAdd = (a, b) => a.map((v, i) => v + b[i]);
// the sword rig turned back so the model lines up with the rifle hold (start of the rifle -> sword flip)
const GB_ASGUN = (() => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(GB_POSE).invert(), 'XYZ'); return [...GB_DHIP, e.x, e.y, e.z]; })();
const GB = {
  // rifle equip: comes up from low right with the barrel stood up, swings into the hold with a small overshoot
  equip: [[0, [0.05, -0.26, 0.03, 0.95, 0, -0.35]], [0.3, [0.01, -0.06, 0.01, 0.4, 0.08, 0.18]], [0.5, [0, 0.006, 0, -0.04, 0, -0.02]], [0.65, Z6]],
  // weapon swap onto the Gunblade while it's a sword: rises from below into the hold
  bladeEquip: [[0, [0.04, -0.28, 0.04, -0.5, 0, 0.3]], [0.6, [0, 0.008, 0, 0.05, 0, -0.04]], [1, Z6]],
  // rifle -> sword (after a shot lands): tips up and over to the left, then drops into the sword hold with an overshoot
  toBlade: [[0, GB_ASGUN], [0.4, gbAdd(GB_ASGUN.map((v) => v * 0.45), [-0.03, 0.06, 0.02, 0.35, 0.3, 0])], [0.75, [0.01, 0.01, 0, 0.08, -0.06, -0.1]], [1, Z6]],
  // sword -> rifle (after a slash lands): the reverse flip
  toGun: [[0, [-GB_DHIP[0], -GB_DHIP[1], 0, GB_POSE.x, GB_POSE.y, GB_POSE.z]], [0.4, [-0.04, 0.06, 0.02, 0.75, 0.05, -0.25]], [0.75, [0, -0.005, 0, -0.05, 0, -0.03]], [1, Z6]],
  // rifle inspect (4.2 s): raised and turned to show the right side with the folded blade, then across to show the left, back
  inspect: [[0.09, Z6], [0.2, [0.03, 0.05, 0.02, 0.95, 0.55, 0.12]], [0.43, [0.035, 0.055, 0.02, 0.9, 0.5, 0.18]],
    [0.52, [-0.1, 0.0, 0.03, 0.85, 0.25, -0.85]], [0.74, [-0.09, 0.0, 0.03, 0.88, 0.22, -0.75]], [0.84, [0, -0.004, 0, -0.04, 0, 0.02]], [0.92, Z6]],
  // sword inspect (5.2 s): stood straight up, turned on its long axis a few times to flash both faces, back down
  // (the ry slot here is that twirl; animGunblade applies it to the gun alone)
  bladeInspect: [[0.2, Z6], [0.31, [0.03, 0.02, 0.02, 0, 0, 0.75]], [0.38, [0.02, 0.02, 0.02, 0, 0.75, 0.75]], [0.46, [0.04, 0.02, 0.02, 0, -0.7, 0.75]],
    [0.54, [0.02, 0.02, 0.02, 0, 0.7, 0.75]], [0.62, [0.04, 0.02, 0.02, 0, -0.6, 0.75]], [0.7, [0.03, 0.02, 0.02, 0, 0.3, 0.75]],
    [0.74, [0.03, 0.02, 0.02, 0, 0, 0.75]], [0.82, [0, 0.006, 0, 0.04, 0, -0.03]], [0.88, Z6]],
};
// one sword slash: s = +1 sweeps right to left, -1 left to right. Roll the blade flat (rz), wind it out to the side,
// sweep it across the middle (the hit lands mid-sweep), carry it off-screen, then come back up into the hold
const GB_FLAT = -0.81;
function gbSlash(s) {
  // the backhand (s = -1) rolls the blade over the top so it lies flat pointing left, then mirrors the forehand
  const r = s > 0 ? GB_FLAT : GB_FLAT + Math.PI, a = -0.5 * s, b = 1.1 * s;
  return [[0, Z6], [0.28, [0.13 * s, 0.02, 0.03, 0.1, a, r]], [0.5, [-0.24 * s, -0.04, 0, 0, b, r]],
    [0.68, [-0.3 * s, -0.16, 0.05, -0.2, b + 0.15 * s, r + 0.21 * s]], [1, Z6]];
}
const GB_SLASH = { 1: gbSlash(1), '-1': gbSlash(-1) };
const _zAxis = new THREE.Vector3(0, 0, 1);

// Clip-keyed guns that use animKeyed (same format as SMG). Times are fractions of the state's duration.
const KEYED = {
  // Permafrost: equip swings up from the lower right and overshoots toward you; the reload tips it up, rolls it over,
  // drops the mag out of sight and brings a fresh one up; inspect shows the gauge side, then the other side
  permafrost: {
    equip: { rig: [[0, [0.05, -0.14, 0.05, -0.55, -0.35, -0.5]], [0.5, [-0.01, 0.012, 0.03, 0.06, 0.05, 0.1]], [0.8, [0, -0.003, 0.005, -0.01, 0, -0.01]], [1, Z6]] },
    reload: {
      rig: [[0, Z6], [0.12, [-0.02, 0.05, 0, 0.6, 0.15, 0.5]], [0.25, [-0.03, 0.05, 0, 0.55, 0.2, 0.85]], [0.45, [-0.04, 0.06, 0, 0.8, 0.1, 0.3]],
        [0.75, [-0.04, 0.06, 0, 0.85, 0.1, 0.25]], [0.88, [0, -0.01, 0, 0.04, 0, 0.02]], [1, Z6]],
      hand: [[0, S0], [0.12, S0], [0.2, S1], [0.75, S1], [0.86, S0], [1, S0]],
      mag: [[0, Z3], [0.2, Z3], [0.32, [-0.05, -0.4, 0.05]], [0.5, [-0.08, -0.45, 0.05]], [0.64, [-0.01, -0.1, 0]], [0.72, Z3], [1, Z3]],
      hide: [0.33, 0.5], jolts: [0.72],
    },
    inspect: {
      rig: [[0, Z6], [0.08, Z6], [0.15, [-0.06, 0.05, 0.02, 0.6, 0.6, -0.2]], [0.38, [-0.07, 0.06, 0.02, 0.65, 0.55, -0.15]],
        [0.5, [-0.08, 0.04, 0, 0.7, -0.5, 0.6]], [0.8, [-0.08, 0.05, 0, 0.72, -0.45, 0.55]], [0.88, [0, -0.01, 0, 0.04, 0, 0.02]], [0.94, Z6], [1, Z6]],
      drop: [[0.4, S0], [0.47, S1], [0.8, S1], [0.87, S0]],
    },
  },
  // Buzzsaw (minigun): equip snaps up from below with a small overshoot; inspect hefts it up and turns the
  // ammo-box side toward you, holds it there, then lowers it back
  minigun: {
    equip: { rig: [[0, [0.02, -0.22, 0, -0.45, 0, 0]], [0.18, [0.03, 0.012, 0, 0.06, -0.04, -0.05]], [0.4, [0, -0.006, 0, -0.02, 0.02, 0.02]], [0.65, Z6]] },
    inspect: {
      rig: [[0, Z6], [0.16, Z6], [0.26, [0, 0.05, 0.02, 0.5, 0.6, 0.2]], [0.32, [-0.03, 0.04, 0.02, 0.45, 0.75, 0.15]], [0.5, [-0.035, 0.045, 0.02, 0.48, 0.72, 0.12]],
        [0.68, [-0.03, 0.045, 0.02, 0.47, 0.74, 0.14]], [0.74, [0, -0.01, 0, 0.03, 0, 0.01]], [0.78, Z6], [1, Z6]],
    },
  },
  // Tri-Burst: equip rises from the lower left and overshoots; the reload drops the mag while lowering the rifle,
  // swings it side-on (muzzle left) to seat a new one, then back; inspect: side-on profile, then flipped toward the
  // upper right showing the other side, a quick dip and back up
  burst: {
    equip: { rig: [[0, [-0.06, -0.18, 0.02, -0.5, 0.4, 0.6]], [0.3, [0.01, 0.02, 0.02, 0.08, -0.03, -0.08]], [0.55, [0, -0.004, 0, -0.02, 0.01, 0.01]], [0.75, Z6]] },
    reload: {
      rig: [[0, Z6], [0.14, [0.02, -0.06, 0, 0.3, 0.3, 0.6]], [0.29, [-0.03, -0.02, 0, 0.6, 0.4, 0.9]], [0.43, [-0.05, 0.04, 0.03, 0.05, 1.3, 0.1]],
        [0.57, [-0.04, 0.05, 0.03, 0.15, 1.15, 0.15]], [0.71, [-0.02, 0.06, 0.04, 0.25, 0.9, -0.3]], [0.86, [0.01, 0, 0.01, 0.05, 0.3, 0]], [1, Z6]],
      hand: [[0, S0], [0.06, S0], [0.12, S1], [0.62, S1], [0.72, S0], [1, S0]],
      mag: [[0, Z3], [0.12, Z3], [0.2, [-0.04, -0.35, 0.04]], [0.42, [-0.08, -0.4, 0.04]], [0.52, [-0.01, -0.08, 0]], [0.58, Z3], [1, Z3]],
      hide: [0.21, 0.42], jolts: [0.58],
    },
    inspect: {
      rig: [[0, Z6], [0.19, Z6], [0.24, [0, 0.03, 0.02, 0.1, 0.9, 0.1]], [0.29, [-0.1, 0.07, 0, 0, 1.45, 0]], [0.52, [-0.1, 0.07, 0, 0.03, 1.4, 0.03]],
        [0.57, [-0.1, 0.02, 0.04, 0.5, -0.9, -0.3]], [0.76, [-0.1, 0.02, 0.04, 0.55, -0.85, -0.25]], [0.81, [-0.02, -0.05, 0.04, 0.3, -0.4, -0.2]],
        [0.86, [0, -0.2, 0, -0.6, 0, 0]], [0.9, Z6], [1, Z6]],
    },
  },
  // Breacher (pump shotgun): equip rises from below; inspect turns it side-on (muzzle up-left), then stands it
  // up on the left with the right hand while the left lets go. Shell reloads are in animShotgun.
  shotgun: {
    equip: { rig: [[0, [0, -0.2, 0.02, -0.6, 0.1, 0.2]], [0.45, [0.005, 0.01, 0.01, 0.06, -0.02, -0.04]], [0.75, [0, -0.004, 0, -0.01, 0, 0.01]], [1, Z6]] },
    inspect: {
      rig: [[0, Z6], [0.16, Z6], [0.21, [-0.02, 0.03, 0.02, 0.15, 0.6, 0.25]], [0.26, [-0.05, 0.05, 0.02, 0.2, 0.95, 0.3]], [0.42, [-0.05, 0.05, 0.02, 0.22, 0.9, 0.3]],
        [0.47, [-0.02, 0.02, 0.02, 0.4, 0.3, 0.1]], [0.53, [-0.1, 0, 0.02, 1.0, 0.1, -0.3]], [0.84, [-0.1, 0.01, 0.02, 1.05, 0.1, -0.25]],
        [0.89, [0, 0, 0, 0.2, -0.2, 0.3]], [0.95, Z6], [1, Z6]],
      drop: [[0.48, S0], [0.53, S1], [0.84, S1], [0.89, S0]],
    },
  },
  // Signal (flare pistol): equip whips in from the right across to the left, then centres; inspect tilts it to
  // show the side, swings it left, stands it up, twirls it over and brings it back, one-handed
  flare: {
    equip: { rig: [[0, [0.05, -0.12, 0.08, 0.4, -0.6, -0.4]], [0.3, [0, 0, 0.06, 0, 1.1, 0.2]], [0.55, [-0.08, -0.03, 0, -0.2, 0.6, 0.3]], [0.8, [0, 0.005, 0, 0.03, -0.03, 0]], [1, Z6]] },
    inspect: {
      rig: [[0, Z6], [0.2, Z6], [0.27, [0, 0.04, 0.03, 0.6, 0.6, 0.6]], [0.33, [-0.06, 0.03, 0.04, 0.4, 0.9, 0.5]], [0.4, [-0.08, 0.03, 0.04, 0.5, 0.8, 0.4]],
        [0.47, [-0.01, 0.03, 0.04, 1.1, 0, 0]], [0.53, [-0.01, 0.03, 0.04, 1.15, 0.05, -0.05]], [0.6, [0, 0, 0.05, 0.3, -1.2, -1.5]],
        [0.67, [0.02, -0.02, 0.04, -0.3, -1.6, -0.4]], [0.73, [0.03, 0.04, 0.08, 1.2, 0, 0]], [0.8, [0, -0.005, 0, 0.03, 0, 0]], [0.84, Z6], [1, Z6]],
      drop: [[0.18, S0], [0.25, S1], [0.78, S1], [0.84, S0]],
    },
  },
  // Judge (revolver), one-handed: equip sweeps in from the right; reload tips it muzzle-up and the left hand comes
  // up to the cylinder, then it snaps shut rolled right; inspect twirls it on the trigger finger and looks it over
  revolver: {
    equip: { rig: [[0, [0.08, -0.1, 0.05, 0.2, -0.7, -0.3]], [0.45, [0, 0.005, 0, 0.03, 0.02, 0]], [0.7, Z6]] },
    reload: {
      rig: [[0, Z6], [0.1, [-0.02, 0.02, 0, 0.4, 0.2, 0.6]], [0.25, [-0.04, 0.04, 0.02, 1.0, 0.1, 0.3]], [0.65, [-0.04, 0.04, 0.02, 1.05, 0.1, 0.25]],
        [0.78, [0.01, 0.01, 0, 0.3, -0.1, -0.5]], [0.9, [0, -0.005, 0, 0.03, 0, 0.02]], [1, Z6]],
      reach: { at: 'muzzle', off: [-0.02, -0.05, 0.12], w: [[0.12, S0], [0.28, S1], [0.66, S1], [0.78, S0]], push: [0.35, 0.6, 0.04] },
      jolts: [0.78],
    },
    inspect: {
      rig: [[0, Z6], [0.1, Z6], [0.2, [0, 0.04, 0.02, 0.5, 0, 0]], [0.42, [0, 0.04, 0.02, 0.5 - 6.283, 0, 0]], [0.5, [-0.03, 0.03, 0.02, 0.9 - 6.283, 0.1, 0.3]],
        [0.72, [-0.03, 0.03, 0.02, 0.95 - 6.283, 0.1, 0.25]], [0.8, [0, 0.02, 0.01, 0.2 - 6.283, -0.3, -0.6]], [0.9, [0, 0, 0, -6.283, 0, 0]], [1, [0, 0, 0, -6.283, 0, 0]]],
    },
  },
  // Twin Fang (double-barrel, from the Shorty clips): equip sweeps up from the right; reload breaks it open tipped
  // up-left, the left hand fetches shells and feeds the breech, then it snaps shut muzzle-up; inspect turns it side-on
  shorty: {
    equip: { rig: [[0, [0.07, -0.14, 0.04, -0.2, -0.6, -0.3]], [0.4, [0, 0.01, 0, 0.05, 0.02, -0.02]], [0.7, Z6]] },
    reload: {
      rig: [[0, Z6], [0.15, [-0.03, 0.02, 0, 0.5, 0.4, 0.5]], [0.35, [-0.04, 0.04, 0.02, 0.75, 0.2, 0.2]], [0.65, [-0.03, 0.04, 0.02, 0.8, 0.1, 0.1]],
        [0.78, [0, 0.03, 0.02, 1.0, 0, 0]], [0.9, [0, -0.005, 0, 0.04, 0, 0]], [1, Z6]],
      drop: [[0.18, S0], [0.28, S1], [0.4, S1], [0.5, S0]],
      reach: { at: 'home', off: [0, 0.05, 0.16], w: [[0.45, S0], [0.55, S1], [0.7, S1], [0.8, S0]], push: [0.55, 0.7, 0.04] },
      jolts: [0.78],
    },
    inspect: {
      rig: [[0, Z6], [0.12, Z6], [0.22, [-0.08, 0.04, 0.02, 0.15, 1.2, 0.1]], [0.43, [-0.08, 0.05, 0.02, 0.2, 1.15, 0.1]], [0.55, [-0.06, 0.05, 0.02, 0.5, 0.8, 0.4]],
        [0.72, [-0.06, 0.05, 0.02, 0.55, 0.75, 0.45]], [0.8, [0, 0, 0, 0.05, 0, 0]], [0.86, Z6], [1, Z6]],
      drop: [[0.15, S0], [0.22, S1], [0.75, S1], [0.82, S0]],
    },
  },
  // Pulsar (energy blaster): equip twirls in from the lower right on its roll axis and overshoots; the reload tips the
  // muzzle up so the energy cell faces you, the cell kicks back out of its cradle, the left hand slaps it home and it
  // flares, then a quick snap back; inspect turns it to show one side, then the other, left hand off
  pulsar: {
    equip: { rig: [[0, [0.06, -0.2, 0.04, -0.4, -0.3, -1.6]], [0.5, [-0.005, 0.012, 0, 0.07, 0.03, 0.12]], [0.75, [0, -0.003, 0, -0.015, 0, -0.02]], [1, Z6]] },
    reload: {
      rig: [[0, Z6], [0.15, [0.025, 0.03, 0.02, 0.5, -0.3, -0.45]], [0.5, [0.03, 0.035, 0.02, 0.55, -0.32, -0.5]], [0.6, [0.02, 0.02, 0.02, 0.42, -0.25, -0.38]],
        [0.82, [-0.004, -0.004, 0, 0.03, 0.02, 0.03]], [1, Z6]],
      mag: [[0, Z3], [0.18, Z3], [0.3, [0, 0.012, 0.045]], [0.46, [0, 0.012, 0.045]], [0.55, Z3], [1, Z3]],
      reach: { at: 'home', off: [-0.01, 0.12, 0.12], w: [[0.12, S0], [0.28, S1], [0.6, S1], [0.76, S0]], push: [0.44, 0.55, 0.05] },
      jolts: [0.55],
    },
    inspect: {
      rig: [[0, Z6], [0.1, Z6], [0.2, [-0.06, 0.05, 0.03, 0.25, 0.9, 0.15]], [0.45, [-0.065, 0.055, 0.03, 0.3, 0.85, 0.2]],
        [0.55, [-0.05, 0.04, 0.04, 0.7, -0.6, -0.4]], [0.8, [-0.05, 0.045, 0.04, 0.72, -0.55, -0.35]], [0.9, [0, -0.005, 0, 0.03, 0, 0]], [0.95, Z6], [1, Z6]],
      drop: [[0.12, S0], [0.2, S1], [0.85, S1], [0.92, S0]],
    },
  },
  // ---- melee (swing keys are for one side; mirror: alternate swings flip x / yaw / roll) ----
  // Katana (the user's Rivals clip): held upright in both hands. Every swing is the same fast right-to-left slash that
  // ends with both arms across the view and the blade flat to the left, held a moment, swept off to the left, then
  // brought back up from below. Inspect: the left hand lets go and the right holds the blade up to the right, turning
  // its edge to the light, tips it toward you and down edge-on, twirls it (spun round flat, right-left-right), then
  // takes it back in both hands.
  katana: {
    swing: { rig: [[0, Z6], [1, Z6]],
      rot: [[0, Z3], [0.12, [0.2, -0.3, -0.5]], [0.3, [-0.5, 0.3, 0.9]], [0.42, [-0.4, 0.5, 1.75]], [0.62, [-0.35, 0.55, 1.85]], [0.78, [-0.2, 0.8, 2.0]], [0.9, [0.1, 0.1, 0.3]], [1, Z3]],
      pos: [[0, Z3], [0.12, [0.08, 0.04, 0]], [0.3, [-0.04, 0, -0.05]], [0.42, [-0.16, 0.05, -0.05]], [0.62, [-0.2, 0.03, -0.03]], [0.78, [-0.45, -0.3, 0.05]], [0.9, [-0.05, -0.25, 0]], [1, Z3]] },
    inspect: { rig: [[0, Z6], [1, Z6]],
      drop: [[0.02, S0], [0.07, S1], [0.9, S1], [0.96, S0]],
      rot: [[0.02, Z3], [0.07, [0.1, 0.35, -0.62]], [0.25, [0.1, 0.5, -0.55]], [0.4, [0.05, 0.7, -0.42]], [0.47, [0.6, 0.3, -0.3]], [0.55, [0.45, 0, -0.1]], [0.62, [0.4, 0, -0.1]],
        [0.66, [0, 0, -1.57]], [0.7, [0, 1.2, -1.57]], [0.74, [0, 2.4, -1.57]], [0.78, [0, 3.6, -1.57]], [0.82, [0, 4.8, -1.57]], [0.86, [0, 6.0, -1.57]], [0.91, [0.1, 6.283, -0.3]], [0.96, Z3]],
      pos: [[0.02, Z3], [0.07, [-0.04, 0.03, 0.02]], [0.4, [-0.04, 0.04, 0.02]], [0.47, [-0.02, -0.04, 0.04]], [0.55, [0.02, -0.16, 0]], [0.62, [0.02, -0.18, 0]],
        [0.66, [0, -0.03, 0]], [0.86, [0, -0.02, 0]], [0.91, [0, -0.04, 0]], [0.96, Z3]] },
    // Deflect (the user's clip): a glint on the guard, the blade snapped out flat to the left across the view (a white
    // star flash on it, see deflectFx), held for the whole deflect (1.1 s), then swung back up
    ability: { rig: [[0, Z6], [1, Z6]],
      rot: [[0.02, Z3], [0.05, [0, 0, 1.89]], [0.815, [0, -0.25, 1.89]], [0.91, [0.1, 0, 0.85]], [1, Z3]],
      pos: [[0.02, Z3], [0.05, [0.32, 0.38, 0.05]], [0.815, [0.32, 0.33, 0.05]], [0.91, [0.11, 0.14, 0.02]], [1, Z3]] },
  },
  // Knife: flipped up out of the hand and caught on equip; diagonal down slash; inspect spins it in the fingers
  knife: {
    equip: { rig: [[0, [0.02, -0.15, 0.03, -0.6, 0, 0]], [0.3, [0, 0.01, 0, 0.05, 0, 0]], [0.6, Z6]], itemPos: [[0.1, Z3], [0.3, [0, 0.12, 0]], [0.5, Z3]], itemRot: [[0.1, Z3], [0.5, [-6.283, 0, 0]], [1, [-6.283, 0, 0]]] },
    swing: { mirror: true, rig: [[0, Z6], [0.28, [0.05, 0.07, 0.03, 0.6, -0.4, -0.6]], [0.4, [-0.06, -0.02, -0.06, -0.6, 0.5, 0.6]], [0.55, [-0.14, -0.08, -0.02, -1.0, 0.8, 0.8]], [0.8, [-0.04, -0.03, 0, -0.3, 0.2, 0.2]], [1, Z6]] },
    inspect: { rig: [[0, Z6], [0.08, Z6], [0.2, [-0.03, 0.04, 0, 0.1, 0.2, 0.3]], [0.75, [-0.03, 0.04, 0, 0.1, 0.2, 0.3]], [0.85, Z6], [1, Z6]],
      itemRot: [[0.15, Z3], [0.35, [0, 3.14, 0]], [0.5, [0, 3.14, 1.4]], [0.65, [0, 6.283, 1.4]], [0.78, [-6.283, 6.283, 0]], [1, [-6.283, 6.283, 0]]] },
  },
  // Scythe (from the user's clips): the scythe turns in the hands (rot/pos: turnInHands) while the long sleeves keep
  // coming up from below the screen. Equip: brought up from below with the shaft upright and the blade edge-on, then
  // tipped down across the body. Swings alternate (the first click plays `swing2`, as swingN is already odd): wind up
  // left and sweep left to right out of view, then come up from the right and sweep off to the left, rising back
  // from the lower left. Inspect: head up to the upper left,
  // held across the top to look along the blade, then stood upright with the other side of the blade toward you.
  // (Rotations were solved for the base scythe's shaft and blade directions; the skins share them.)
  scythe: {
    equip: { rig: [[0, Z6], [1, Z6]],
      rot: [[0, [1.997, -0.079, 1.561]], [0.1, [1.997, -0.079, 1.561]], [0.2, [1.8, -0.15, 1.2]], [0.3, [1.537, -0.203, 0.773]], [0.42, [0.15, 0, -0.25]], [0.52, [0.02, 0, -0.06]], [0.62, Z3]],
      pos: [[0, [-0.25, -0.8, -0.4]], [0.1, [-0.25, -0.25, -0.45]], [0.2, [-0.2, -0.15, -0.35]], [0.3, [-0.12, -0.08, -0.2]], [0.42, [-0.04, -0.02, -0.06]], [0.52, [-0.01, 0, -0.01]], [0.62, Z3]] },
    swing2: { rig: [[0, Z6], [0.3, [0, -0.01, -0.02, 0, 0, 0]], [0.5, Z6], [1, Z6]],
      rot: [[0, Z3], [0.14, [0.1, 0.55, -0.3]], [0.3, [0, 0.15, 0]], [0.45, [-0.1, -0.9, 0.4]], [0.55, [-0.2, -1.3, 0.5]], [0.72, [-0.25, -1.3, 0.5]], [0.88, [-0.05, -0.3, 0.15]], [1, Z3]],
      pos: [[0, Z3], [0.14, [-0.14, 0.05, 0]], [0.3, [-0.08, 0, -0.05]], [0.45, [0.25, -0.1, 0]], [0.55, [0.38, -0.2, 0]], [0.72, [0.4, -0.45, 0.1]], [0.88, [0.08, -0.08, 0]], [1, Z3]] },
    swing: { rig: [[0, Z6], [0.3, [0, -0.01, -0.02, 0, 0, 0]], [0.5, Z6], [1, Z6]],
      rot: [[0, Z3], [0.12, [-0.1, -0.5, 0.3]], [0.32, [0.15, 0.3, -0.3]], [0.45, [0.1, 1.0, -0.5]], [0.55, [0.1, 1.3, -0.5]], [0.66, [0.1, 1.0, -0.6]], [0.76, [0, 0.4, -0.9]], [0.86, [2.113, 0.365, 1.938]], [0.94, [0.1, 0.05, -0.3]], [1, Z3]],
      pos: [[0, Z3], [0.12, [0.15, -0.12, 0]], [0.32, [-0.05, 0.05, -0.1]], [0.45, [-0.3, 0, 0]], [0.55, [-0.42, -0.1, 0]], [0.66, [-0.45, -0.45, 0.1]], [0.76, [-0.35, -0.2, -0.1]], [0.86, [-0.25, -0.3, -0.4]], [0.94, [-0.04, -0.02, -0.04]], [1, Z3]] },
    inspect: { rig: [[0, Z6], [1, Z6]],
      rot: [[0.195, Z3], [0.244, [0.1, 0.1, -0.45]], [0.305, [0.25, 0.15, -0.35]], [0.36, [0.3, 0.15, -0.2]], [0.451, [0.32, 0.1, -0.18]], [0.488, [0.946, 0.819, 2.665]],
        [0.537, [1.64, 0.748, 2.79]], [0.67, [1.75, 0.674, 2.709]], [0.805, [1.64, 0.748, 2.79]], [0.835, [1.997, -0.079, 1.561]], [0.878, Z3]],
      pos: [[0.195, Z3], [0.244, [-0.1, -0.02, -0.15]], [0.305, [-0.14, 0.03, -0.1]], [0.36, [-0.18, 0.05, -0.05]], [0.451, [-0.2, 0.06, -0.05]], [0.488, [-0.15, -0.55, -0.1]],
        [0.537, [-0.25, -0.45, -0.9]], [0.67, [-0.22, -0.45, -0.9]], [0.805, [-0.25, -0.45, -0.9]], [0.835, [-0.2, -0.25, -0.4]], [0.878, Z3]] },
  },
  // Keythe and Bug Net (scythe skins, the user's clips): the scythe's equip and swings, their own inspects.
  // Keythe: raised close on the upper left, spun over, held with the head on the right, spun back.
  // Bug Net: net up close on the left, lowered across, flipped over to the right, held there, dropped back.
  keythe: { inspect: { rig: [[0, Z6], [1, Z6]],
    rot: [[0.03, Z3], [0.09, [0.3, 0.15, -0.35]], [0.21, [0.32, 0.1, -0.3]], [0.27, [0.5, 0.2, -0.6]], [0.36, [0.5, 0.2, -0.55]], [0.4, [1.997, -0.079, 1.561]], [0.43, [1.997, -0.079, 1.561]],
      [0.47, [1.121, -0.424, 2.598]], [0.78, [1.215, -0.289, 2.252]], [0.815, [1.997, -0.079, 1.561]], [0.86, [0.05, 0, -0.15]], [0.9, Z3]],
    pos: [[0.03, Z3], [0.09, [-0.12, -0.04, -0.05]], [0.21, [-0.14, -0.02, -0.03]], [0.27, [-0.2, 0.04, 0]], [0.36, [-0.2, 0.04, 0]], [0.4, [-0.15, -0.25, -0.3]], [0.43, [-0.15, -0.25, -0.3]],
      [0.47, [-0.6, -0.2, -0.15]], [0.78, [-0.58, -0.22, -0.15]], [0.815, [-0.15, -0.25, -0.3]], [0.86, [-0.03, -0.02, -0.03]], [0.9, Z3]] } },
  bugnet: { inspect: { rig: [[0, Z6], [1, Z6]],
    rot: [[0.027, Z3], [0.07, [0.2, 0.2, -0.4]], [0.2, [0.22, 0.15, -0.38]], [0.235, [-0.1, 0.05, 0.05]], [0.36, [-0.1, 0.05, 0.08]], [0.395, [1.997, -0.079, 1.561]],
      [0.455, [0.784, 0.42, -2.841]], [0.85, [0.75, 0.45, -2.75]], [0.895, [1.997, -0.079, 1.561]], [0.95, [0.03, 0, -0.08]], [0.975, Z3]],
    pos: [[0.027, Z3], [0.07, [0, -0.06, 0.05]], [0.2, [0, -0.05, 0.05]], [0.235, [-0.05, -0.03, 0.05]], [0.36, [-0.05, -0.03, 0.05]], [0.395, [-0.2, -0.2, -0.2]],
      [0.455, [-0.7, -0.3, -0.2]], [0.85, [-0.68, -0.32, -0.2]], [0.895, [-0.15, -0.3, -0.3]], [0.95, [-0.02, -0.01, -0.02]], [0.975, Z3]] } },
  // Axe: overhead chop, then a flat horizontal swing on the next click
  axe: {
    swing: { rig: [[0, Z6], [0.35, [0.02, 0.12, 0.06, 1.1, 0, 0.1]], [0.5, [-0.04, -0.02, -0.06, -0.8, 0.1, 0.2]], [0.62, [-0.05, -0.06, -0.03, -1.0, 0.1, 0.2]], [0.85, [0, -0.02, 0, -0.3, 0, 0]], [1, Z6]] },
    swing2: { rig: [[0, Z6], [0.3, [0.1, 0.02, 0.04, 0.2, -0.8, -0.9]], [0.5, [-0.12, -0.02, -0.05, -0.2, 0.9, 1.1]], [0.62, [-0.18, -0.04, -0.02, -0.2, 1.2, 1.2]], [0.85, [-0.04, 0, 0, -0.05, 0.3, 0.3]], [1, Z6]] },
  },
  // Trowel: scoop-and-jab swing; the wall build swings the flat of it toward you; inspect flips it up and catches it
  trowel: {
    swing: { rig: [[0, Z6], [0.25, [0.06, 0.06, 0.02, 0.6, -0.3, -0.3]], [0.4, [-0.03, -0.03, -0.08, -0.8, 0.2, 0.3]], [0.55, [-0.05, -0.05, -0.04, -0.9, 0.3, 0.3]], [0.8, [0, -0.01, 0, -0.2, 0, 0]], [1, Z6]] },
    ability: { rig: [[0, Z6], [0.25, [-0.08, 0.05, 0.08, 0.4, 0.6, 0.9]], [0.45, [-0.04, -0.02, 0, -0.5, 0.2, 0.3]], [0.7, [0, 0, 0, -0.1, 0, 0]], [1, Z6]] },
    inspect: { rig: [[0, Z6], [0.12, Z6], [0.22, [0, 0.03, 0, 0.3, 0.2, 0.4]], [0.33, [0, -0.04, 0, -0.2, 0, 0]], [0.44, [0.02, -0.08, 0, -0.3, 0, 0]], [0.55, [0, 0.01, 0, 0.1, 0, 0]],
      [0.65, [-0.02, 0.03, 0, 0.2, -0.4, -0.5]], [0.87, [-0.02, 0.03, 0, 0.25, -0.35, -0.45]], [0.95, Z6], [1, Z6]],
      itemPos: [[0.36, Z3], [0.44, [0.05, 0.35, 0]], [0.52, Z3]], itemRot: [[0.36, Z3], [0.52, [-6.283, 0, 0]], [1, [-6.283, 0, 0]]] },
  },
  // Glass Shard: a straight forward stab; inspect brings it up close and turns it in the light
  shard: {
    equip: { rig: [[0, [0, -0.2, 0.02, -0.5, 0, 0]], [0.4, [0, 0.008, 0, 0.04, 0, 0]], [0.7, Z6]] },
    swing: { rig: [[0, Z6], [0.25, [0, 0.06, 0.06, 0.5, 0, 0]], [0.4, [-0.04, 0, -0.2, -0.6, 0, 0]], [0.55, [-0.04, -0.02, -0.15, -0.5, 0, 0]], [0.8, [0, -0.01, 0, -0.1, 0, 0]], [1, Z6]] },
    inspect: { rig: [[0, Z6], [0.25, Z6], [0.32, [-0.05, 0.03, 0.04, 0.3, 0.3, 0.2]], [0.42, [-0.08, 0.05, 0.1, 0.4, 0.6, 0.3]], [0.53, [-0.08, 0.05, 0.1, 0.4, 1.2, 0.3]],
      [0.64, [-0.04, 0.02, 0.05, 0.3, 0.4, 0.2]], [0.74, Z6], [1, Z6]] },
  },
  // ---- utilities ----
  // Grenades (frag, flash, molotov, smoke): swing in big from the right; inspect holds it up, turns it, tosses it
  nade: {
    equip: { rig: [[0, [0.1, 0.02, 0.1, 0.3, -0.9, -0.6]], [0.4, [0.02, 0.01, 0.03, 0.05, -0.1, -0.05]], [0.7, Z6]] },
    inspect: { rig: [[0, Z6], [0.25, Z6], [0.33, [-0.04, 0.05, 0.06, 0.3, 0.4, 0.2]], [0.55, [-0.05, 0.05, 0.07, 0.35, 0.6, 0.25]], [0.65, [0, -0.02, 0, 0, 0, 0]],
      [0.76, [0, -0.04, 0, -0.2, 0, 0]], [0.86, Z6], [1, Z6]],
      itemPos: [[0.68, Z3], [0.74, [0, 0.15, 0]], [0.8, Z3]], itemRot: [[0.68, Z3], [0.8, [-6.283, 0, 0]], [1, [-6.283, 0, 0]]] },
  },
  // Medkit: healing lifts it toward you while the left hand works at it; inspect turns it over and holds it up close
  medkit: {
    channel: { rig: [[0, Z6], [0.12, [-0.03, 0.04, 0.06, 0.5, 0.3, 0.3]], [0.85, [-0.03, 0.04, 0.06, 0.55, 0.3, 0.3]], [1, Z6]],
      reach: { at: 'home', off: [0.06, 0.08, -0.04], w: [[0.08, S0], [0.2, S1], [0.8, S1], [0.92, S0]] } },
    inspect: { rig: [[0, Z6], [0.08, Z6], [0.15, [0, 0.02, 0, 0.2, 0.3, 0.4]], [0.3, [-0.02, 0.03, 0.02, 0.4, -0.3, -0.3]], [0.55, [-0.04, 0.06, 0.1, 0.7, 0.2, 0.2]],
      [0.76, [-0.04, 0.06, 0.1, 0.75, 0.25, 0.25]], [0.87, [0, -0.1, 0, -0.4, 0, 0]], [0.95, Z6], [1, Z6]],
      drop: [[0.18, S0], [0.25, S1], [0.85, S1], [0.92, S0]] },
  },
  // War Horn: rises from below; the blast raises it to your mouth; inspect turns it to show off the bell
  horn: {
    equip: { rig: [[0, [0.02, -0.2, 0.03, -0.6, 0, 0.2]], [0.45, [0, 0.01, 0, 0.05, 0, 0]], [0.7, Z6]] },
    throw: { rig: [[0, Z6], [0.3, [-0.1, 0.08, 0.15, 1.2, 0.3, 0.2]], [0.8, [-0.1, 0.08, 0.15, 1.25, 0.3, 0.2]], [1, Z6]], keep: true },
    inspect: { rig: [[0, Z6], [0.2, Z6], [0.32, [-0.04, 0.06, 0.04, 0.4, 0.6, 0.5]], [0.5, [-0.04, 0.06, 0.04, 0.45, 0.55, 0.5]], [0.56, [-0.02, 0.03, 0.04, 0.3, 1.2, 0.2]],
      [0.78, [-0.02, 0.03, 0.04, 0.32, 1.15, 0.2]], [0.88, Z6], [1, Z6]],
      drop: [[0.2, S0], [0.28, S1], [0.8, S1], [0.88, S0]] },
  },
  // Glass Cannon, one-handed: rises in from below; after the shot the left hand comes up alongside to set a new
  // crystal; inspect rolls it to one side, then the other
  cannon: {
    equip: { rig: [[0, [0.02, -0.18, 0.03, -0.5, 0, 0.1]], [0.45, [0, 0.008, 0, 0.04, 0, -0.02]], [0.7, Z6]] },
    reload: {
      rig: [[0, Z6], [0.2, [-0.02, 0.03, 0, 0.25, 0.15, 0.2]], [0.8, [-0.02, 0.03, 0, 0.27, 0.15, 0.18]], [1, Z6]],
      reach: { at: 'muzzle', off: [-0.03, -0.03, 0.12], w: [[0.1, S0], [0.25, S1], [0.75, S1], [0.9, S0]], push: [0.3, 0.6, 0.05] },
      jolts: [0.62],
    },
    inspect: {
      rig: [[0, Z6], [0.12, Z6], [0.22, [-0.03, 0.03, 0.02, 0.3, 0.5, 0.6]], [0.4, [-0.03, 0.03, 0.02, 0.35, 0.45, 0.55]], [0.5, [0, 0.03, 0.02, 0.3, -0.4, -0.6]],
        [0.75, [0, 0.03, 0.02, 0.35, -0.35, -0.55]], [0.85, Z6], [1, Z6]],
    },
  },
};
// Xenogun (the user's Exogun clips), held out in one hand. equip: the arm swings up from below and settles;
// reload: turned side-on with the muzzle up-left so the cell faces you, the left hand comes up, the cell recharges in a
// burst (xenoFx), back down; inspect: turned side-on, then stood muzzle-up showing the cell, rocked, and back.
KEYED.xeno = {
  equip: { rig: [[0, [0.02, -0.26, 0.06, -0.5, 0.1, 0.1]], [0.3, [0, 0.008, 0, 0.05, 0, 0]], [0.55, [0, -0.003, 0, -0.015, 0, 0]], [0.8, Z6], [1, Z6]] },
  reload: {
    rig: [[0, Z6], [0.2, [-0.03, 0.03, 0.02, 1.7, 0.75, 0.85]], [0.75, [-0.03, 0.035, 0.02, 1.75, 0.78, 0.85]], [0.92, [0, -0.004, 0, -0.03, 0.02, 0]], [1, Z6]],
    lift: [[0.06, S0], [0.22, S1], [0.72, S1], [0.9, S0]],
  },
  // (rig angles are X-Y-Z Euler: [1.57, 0, 1.57] stands it muzzle-up with its right side, the cell, toward you)
  inspect: {
    rig: [[0, Z6], [0.08, Z6], [0.16, [-0.03, 0.04, 0.02, 1.57, 0.79, 1.57]], [0.33, [-0.03, 0.045, 0.02, 1.5, 0.75, 1.5]],
      [0.42, [-0.06, 0.05, 0.03, 1.57, 0, 1.57]], [0.58, [-0.06, 0.05, 0.03, 1.57, 0.05, 1.6]], [0.66, [-0.05, 0.05, 0.03, 1.57, 0, 1.92]],
      [0.76, [-0.05, 0.05, 0.03, 1.57, 0.25, 1.27]], [0.84, [-0.02, 0.02, 0.01, 0.6, 0.3, 0.5]], [0.9, [0, -0.004, 0, -0.03, 0, 0]], [0.95, Z6], [1, Z6]],
    lift: [[0.08, S0], [0.12, S1], [0.16, S0]],
  },
};
for (const k of ['keythe', 'bugnet']) KEYED[k] = { ...KEYED.scythe, ...KEYED[k] }; // the scythe skins' sets: the Scythe's moves with their own inspect

// Shotgun shell loading (one reload state per shell, chained). The gun holds a loading pose while shells go in:
// TUBE = rolled top-right so the loading port faces the left hand; PORT = the first shell into an empty gun, swung
// up-left with the ejection port on top.
// Flare reload after each shot: muzzle up, the left hand feeds a flare in at the muzzle end, snapped shut rolled right.
const FLARE_RELOAD = [[0, [0, 0.02, 0.02, 0.6, 0, 0.3]], [0.15, [-0.03, 0.03, 0.03, 0.9, 0.1, 0.1]], [0.55, [-0.03, 0.03, 0.03, 0.95, 0.1, 0.05]],
  [0.7, [0.01, 0, 0.01, 0.3, -0.1, -0.4]], [0.85, [0, -0.005, 0, 0.03, 0, 0.02]], [1, Z6]];
const FLARE_HAND = [[0.05, S0], [0.2, S1], [0.6, S1], [0.72, S0]];
const SHELL_TUBE = [-0.03, 0.04, 0.02, 0.35, -0.1, -0.75], SHELL_PORT = [-0.06, 0.05, 0.02, 0.55, 0.5, 0.9];

// Crossbow (Quill), keyed from the reference clips. The string is the model's 'string' group: it snaps forward when
// a bolt is fired (squashed toward the cams) and the left hand draws it back during the reload; the bolt shows once cocked.
const QUILL = {
  // reload: tips muzzle-up to near vertical, the left hand comes up and draws the string, swings back down past the hold
  reload: [[0, Z6], [0.12, [-0.03, 0.02, 0.01, 0.55, 0.15, 0.45]], [0.28, [-0.09, 0.05, 0.03, 1.25, 0.05, 0.12]], [0.6, [-0.09, 0.05, 0.03, 1.3, 0, 0.05]], [0.8, [-0.02, 0, 0, -0.22, 0.05, -0.1]], [0.94, Z6]],
  hand: [[0.2, [0]], [0.34, [1]], [0.6, [1]], [0.74, [0]]],  // left hand on the string
  pull: [[0.36, [0.03]], [0.56, [1]]],                       // string: 0.03 forward (fired) .. 1 drawn
  // inspect: hold, turned to show the left side (limbs arcing up-left), then the right side (limbs up-right), back
  inspect: [[0.17, Z6], [0.24, [-0.02, 0.04, -0.02, 0.94, 0.69, 0.44]], [0.46, [-0.03, 0.05, -0.02, 1.0, 0.64, 0.4]],
    [0.55, [-0.1, 0.03, 0, 1.3, 0.4, -0.25]], [0.77, [-0.1, 0.04, 0, 1.25, 0.45, -0.2]], [0.83, [-0.03, 0, 0, -0.3, 0.1, 0.1]], [0.88, Z6]],
  inspectLeft: [[0.15, [0]], [0.21, [1]], [0.82, [1]], [0.87, [0]]], // the left hand lets go while it is turned
};

// RPG, keyed from the reference clips. The warhead is the model's 'ball' group (hidden while the tube is empty).
const RPG = {
  // equip: starts tipped down and back with the rear flare toward you, swings forward and settles
  equip: [[0, [0.06, 0.05, 0.12, -1.1, 0.7, 0.6]], [0.25, [0.02, -0.04, 0.04, 0.25, 0.1, 0.3]], [0.5, [0, 0.008, 0, -0.04, 0, -0.03]], [0.75, Z6]],
  // reload (after every shot): tip the muzzle up and left, rolled so the tube's side faces you; the left hand drops
  // out of view for a fresh warhead, brings it up to the muzzle and pushes it in, then the launcher comes back down
  reload: [[0, Z6], [0.15, [-0.04, 0.03, 0.02, 0.35, 0.45, 0.5]], [0.78, [-0.045, 0.03, 0.02, 0.38, 0.42, 0.48]], [1, Z6]],
  ball: [[0.28, [-0.3, -0.45, 0.15]], [0.48, [0, 0, -0.28]], [0.72, Z3]],   // warhead offset from its seat (gun space)
  hand: [[0, [0]], [0.22, [1]], [0.72, [1]], [0.92, [0]]],                   // left hand: home -> on the warhead
  // inspect (12.4 s): drop the launcher out of view, juggle three warheads, then bring the launcher back up
  inspect: [[0.1, Z6], [0.16, [0.02, -0.5, 0.05, -0.5, 0, 0.2]]],
  back: [[0.87, [0.06, 0.05, 0.12, -1.1, 0.7, 0.6]], [0.93, [0.02, -0.04, 0.04, 0.25, 0.1, 0.3]], [0.96, [0, 0.008, 0, -0.04, 0, -0.03]], [0.98, Z6]],
};
const JUGGLE = { t0: 3.2, t1: 9.7, beat: 0.42, flight: 2.4 }; // seconds into the inspect; cascade timing in beats

class Spring {
  constructor(k = 220, c = 24) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
  // sub-stepped so long frames (tab hitches) can't make the spring explode
  step(dt, target = 0) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - target) - this.c * this.v) * h; this.x += this.v * h; }
    if (!Number.isFinite(this.x)) { this.x = 0; this.v = 0; }
    return this.x;
  }
}

export class Viewmodel {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 10);
    this.scene.add(new THREE.HemisphereLight(0xdff1ff, 0x9a8f7a, 1.7));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(0.6, 1, 0.4); this.scene.add(key);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.rigs = {};
    this.rig = null;
    this.def = null;
    this.kickZ = new Spring(260, 26); this.kickR = new Spring(240, 22);
    this.kickX = new Spring(220, 22); this.kickRz = new Spring(200, 20); // rifle: sideways shove and roll per shot
    this.kickGR = new Spring(300, 24); this.kickGL = new Spring(300, 24);   // akimbo: each pistol flips on its own shot
    this.akSide = 1;
    this.swayX = new Spring(120, 18); this.swayY = new Spring(120, 18); this.swayR = new Spring(120, 18);
    this.bob = 0;
    this.flashT = 0;
    this.pumpT = 1; this.spinA = 0; this.shellW = 0; this.shellPort = 0; this.shellLast = undefined;
    this.flash = makeFlash();
    this.hidden = false;
    addEventListener('resize', () => { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); });
  }

  // cosmetics change -> drop cached rigs so they rebuild with the new wrap/skin/cuff color
  setCosmetics(cos) {
    const k = JSON.stringify(cos);
    if (k === this.cosKey) return;
    this.cosKey = k; this.cos = cos;
    for (const id in this.rigs) this.root.remove(this.rigs[id].rig);
    this.rigs = {}; this.def = null; this.rig = null;
  }

  setWeapon(def) {
    if (this.def === def) return;
    this.def = def; this.shellW = 0; this.shellPort = 0; this.shellLast = undefined;
    if (!this.rigs[def.id]) {
      const gun = buildGun(def, this.cos);
      if (gun.previewOnly) gun.previewOnly.visible = false; // e.g. the fists' locker model: in first person the arms are the fists
      const rig = new THREE.Group();
      const holder = new THREE.Group();
      holder.scale.setScalar(VM_SCALE);
      rig.add(holder);
      // pose: the resting hold angle (melee: blade up, leaning slightly forward and inward).
      // The item sits inside it so toss/inspect can still animate the item freely.
      const pose = new THREE.Group();
      if (gun.pose) pose.rotation.set(gun.pose.x, gun.pose.y, gun.pose.z);
      if (def.vm.itemScale) pose.scale.setScalar(def.vm.itemScale); // a bigger item held further out: same size on screen, smaller hands
      pose.updateMatrix();
      holder.add(pose);
      pose.add(gun.group);
      gun.poseGroup = pose;
      // hands follow the pose; elbows always hang down and back (camera space) so sleeves come from below
      const toHolder = (v) => v.clone().applyMatrix4(pose.matrix);
      const rh = toHolder(gun.right[0]);
      const AL = def.vm.armLen || 1; // longer sleeves (the scythe swings wide: its arms must still run off the bottom of the screen)
      const re = gun.pose || !gun.right[1] ? rh.clone().add((gun.thickArms ? new THREE.Vector3(0.32, -0.62, 0.5) : new THREE.Vector3(0.17, -0.38, 0.22)).multiplyScalar(AL)) : toHolder(gun.right[1]);
      const cuff = this.cos && this.cos.cuff;
      gun.rightArm = buildArm(rh, re, cuff, gun.thickArms);
      holder.add(gun.rightArm);
      if (gun.left) {
        const lh = toHolder(gun.left[0]);
        const le = gun.pose ? lh.clone().add(new THREE.Vector3(-0.24, -0.34, 0.24).multiplyScalar(AL)) : toHolder(gun.left[1]);
        gun.leftArm = buildArm(lh, le, cuff, gun.thickArms, true); holder.add(gun.leftArm); gun.leftHome = gun.leftArm.position.clone();
      }
      gun.rightHome = gun.rightArm.position.clone();
      gun.magHome = gun.mag ? gun.mag.position.clone() : null;
      gun.pumpHome = gun.pump ? gun.pump.position.clone() : null;
      gun.boltHome = gun.bolt ? gun.bolt.position.clone() : null;
      gun.leftGunHome = gun.leftGun ? gun.leftGun.position.clone() : null;
      gun.ballHome = gun.ball ? gun.ball.position.clone() : null;
      if (gun.string) { // the string's extent along the bow: cams (front) .. nock (back), in its own frame
        gun.stringHome = gun.string.position.clone(); gun.stringSz = gun.string.scale.z;
        const b = new THREE.Box3(); gun.string.updateMatrixWorld(true);
        const inv = gun.string.matrixWorld.clone().invert();
        gun.string.traverse((o) => { if (o.geometry) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
        gun.stringZ = [b.min.z, b.max.z, (b.min.y + b.max.y) / 2];
      }
      if (gun.skin && gun.skin.fx) { // an aura: energy over the model, sparkles (and smoke), a trail behind the blade (fx/frost.js)
        const tip = gun.tip || new THREE.Vector3(0, 1, 0), base = gun.left ? gun.left[0].clone().lerp(tip, 0.55) : tip.clone().multiplyScalar(0.5);
        gun.frost = new Frost(gun.group, { tip, base, style: gun.skin.fx }); rig.add(gun.frost.trail);
      }
      let glow = !!gun.frost; gun.group.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => m && m.userData.glow)) glow = true; });
      this.rigs[def.id] = { rig, gun, holder, glow };
      this.root.add(rig);
    }
    for (const k in this.rigs) this.rigs[k].rig.visible = k === def.id;
    this.rig = this.rigs[def.id];
    this.rig.gun.group.add(this.flash);
    this.flash.position.copy(this.rig.gun.muzzle);
  }

  shot() {
    const d = this.def;
    if (!d || !d.kick) return;
    if (d.anim === 'daggers') { // right hand first, then left (a click more than 0.25 s after the last starts with the right again)
      const now = performance.now() / 1000;
      this.dagSide = now - (this.dagLast || 0) > 0.25 ? 0 : 1 - this.dagSide; this.dagLast = now;
      if (this.dagSide === 0) this.dagR = 0; else this.dagL = 0;
      this.kickZ.v += d.kick * 12; this.kickR.v -= d.kickRot * 6; return;
    } // thrown blades: no muzzle flash; the hands do the work (animDaggers)
    this.kickZ.v += d.kick * 30;
    this.kickR.v += d.kickRot * 30;
    if (d.anim === 'akimbo' && this.rig.gun.leftGun) { // alternate guns: flash and flip on the one that fired
      this.akSide = -this.akSide;
      const g = this.rig.gun, left = this.akSide < 0;
      (left ? g.leftGun : g.group).add(this.flash);
      if (left) this.flash.position.copy(g.muzzle).sub(g.leftGunHome); else this.flash.position.copy(g.muzzle);
      (left ? this.kickGL : this.kickGR).v += 2.2;
    }
    if (d.anim === 'smg') { this.kickX.v -= d.kick * (6 + Math.random() * 8); this.kickRz.v += (Math.random() - 0.5) * d.kickRot * 45; this.kickR.v += d.kickRot * 12; }
    if (d.anim === 'permafrost') { this.kickX.v -= d.kick * (5 + Math.random() * 3); this.kickRz.v -= d.kickRot * (8 + Math.random() * 4); this.kickZ.v += d.kick * 12; }
    if (d.anim === 'minigun') { this.kickX.v += (Math.random() - 0.5) * d.kick * 12; this.kickRz.v += (Math.random() - 0.5) * d.kickRot * 30; }
    if (d.anim === 'burst') { this.kickX.v += d.kick * 4; this.kickRz.v += d.kickRot * (6 + Math.random() * 4); }
    if (d.anim === 'shotgun') { this.kickRz.v += d.kickRot * (8 + Math.random() * 4); this.kickX.v -= d.kick * 2; }
    if (d.anim === 'flare') { this.kickZ.v += d.kick * 15; this.kickRz.v += d.kickRot * 6; }
    if (d.anim === 'pulsar') { this.kickR.v += d.kickRot * 14; this.kickZ.v -= d.kick * 8; this.kickRz.v += (Math.random() - 0.5) * d.kickRot * 10; } // a quick upward flick that settles fast
    if (d.anim === 'revolver') { this.kickR.v += d.kickRot * 25; this.kickZ.v += d.kick * 8; this.kickRz.v += d.kickRot * 6; }
    if (d.anim === 'shorty') { this.kickR.v += d.kickRot * 18; this.kickRz.v += d.kickRot * (6 + Math.random() * 4); }
    if (d.anim === 'cannon') { this.kickZ.v += d.kick * 15; this.kickR.v += d.kickRot * 12; }
    if (d.anim === 'crossbow') { this.kickR.v += d.kickRot * 10; this.kickRz.v -= d.kickRot * 4; }
    if (d.anim === 'rpg') { this.kickX.v -= d.kick * 6; this.kickRz.v += d.kickRot * 6; }
    if (d.anim === 'gunblade') { this.kickX.v += d.kick * (7 + Math.random() * 3); this.kickRz.v -= d.kickRot * (9 + Math.random() * 4); }
    if (d.anim === 'rifle') { this.kickX.v += d.kick * (9 + Math.random() * 6); this.kickRz.v += (Math.random() - 0.35) * d.kickRot * 22; }
    this.flashT = 0.045;
    this.flash.material.rotation = Math.random() * Math.PI;
    this.flash.scale.setScalar(0.12 * (0.8 + Math.random() * 0.5) * (d.pellets > 1 ? 1.6 : 1));
    this.pumpT = 0;
  }

  // muzzle position in the viewmodel camera's space (used to start tracers)
  muzzleView(out) {
    if (!this.rig) return out.set(0.15, -0.1, -0.6);
    this.root.updateMatrixWorld(true);
    return out.copy(this.rig.gun.muzzle).applyMatrix4(this.rig.gun.group.matrixWorld);
  }

  update(dt, ws, mover, fcam, look) {
    if (!this.rig) return;
    const d = this.def, g = this.rig.gun, rig = this.rig.rig;
    this.root.visible = !this.hidden;
    const a = this.aimAnim === false ? 0 : ease(ws.adsT); // aiming animations off: the gun stays at the hip
    // hold the weapon a little further out than the raw hip pose (less crowded view)
    const far = d.kind === 'melee' && d.anim !== 'gunblade' ? 0 : 1;
    const hip = [d.vm.hip[0] + 0.012 * far, d.vm.hip[1] - 0.008 * far, d.vm.hip[2] - 0.075 * far];
    let x = hip[0] * (1 - a), y = hip[1] + (-d.vm.sightY * VM_SCALE - hip[1]) * a, z = hip[2] + (d.vm.adsZ - hip[2]) * a;
    let rx = 0, ry = 0, rz = 0;

    // sway from mouse movement (less when aiming)
    const [dx, dy] = look;
    const sw = 1 - 0.8 * a;
    this.swayX.v += -dx * 0.0011 * sw; this.swayY.v += dy * 0.0011 * sw; this.swayR.v += -dx * 0.004 * sw;
    x += this.swayX.step(dt); y += this.swayY.step(dt); ry += this.swayR.step(dt) * 0.6; rz += this.swayR.x * 0.4;

    // movement bob
    const hs = mover.hSpeed;
    if (mover.onGround && !mover.sliding && hs > 0.5) this.bob += hs * dt * 1.3;
    const bAmt = Math.min(1, hs / 7.4) * (mover.onGround && !mover.sliding ? 1 : 0) * (1 - 0.85 * a);
    // (Rivals-sized: the arms swing side to side and bounce with each step)
    x += Math.sin(this.bob) * 0.026 * bAmt;
    y += -Math.abs(Math.cos(this.bob)) * 0.022 * bAmt;
    rz += Math.sin(this.bob) * 0.06 * bAmt; ry += Math.cos(this.bob * 2) * 0.03 * bAmt; // a figure-eight roll in the run
    // jumps and slides blend in and out instead of snapping
    const ease1 = (cur, want, rate) => cur + (want - cur) * (1 - Math.exp(-rate * dt));
    this.mAir = ease1(this.mAir || 0, mover.onGround ? 0 : 1, 10);
    this.mSlide = ease1(this.mSlide || 0, mover.sliding ? 1 : 0, 12);
    this.mVy = ease1(this.mVy || 0, mover.onGround ? 0 : Math.max(-1, Math.min(1, (mover.vel ? mover.vel.y : 0) / 9)), 9);
    const na = 1 - a;
    // in the air the arms drop low (as in Rivals): furthest on the way up, tipped up by the jump, tipped down as you fall
    y += (-0.075 * this.mAir - 0.045 * this.mVy) * na; rx += (0.14 * this.mVy - 0.06 * this.mAir) * na; z += 0.03 * this.mAir * na;
    y += fcam.dip * 0.5 * na;
    // slide: dropped low and rolled well over to the side, pulled in a little
    rz += 0.75 * this.mSlide * na; y -= 0.07 * this.mSlide * na; x -= 0.035 * this.mSlide * na; rx += 0.08 * this.mSlide * na;

    // recoil spring
    z += this.kickZ.step(dt) * (1 - 0.5 * a);
    rx += this.kickR.step(dt) * (1 - 0.6 * a);
    x += this.kickX.step(dt) * (1 - 0.7 * a);
    rz += this.kickRz.step(dt) * (1 - 0.7 * a);

    // reset animated sub-parts
    const item = g.group;
    this.itemAway = false; // set by an animation that puts the weapon away for a while (the RPG's juggling inspect)
    item.position.set(0, 0, 0); item.rotation.set(0, 0, 0);
    if (g.handleA) g.handleA.rotation.x = 0; if (g.handleB) g.handleB.rotation.x = 0; if (g.cyl) g.cyl.rotation.z = 0;
    g.rightArm.position.copy(g.rightHome); g.rightArm.rotation.set(0, 0, 0);
    if (g.leftArm) { g.leftArm.position.copy(g.leftHome); g.leftArm.visible = !d.vm.oneHand; } // (one-handed guns: the left hand only comes up for a lift track)
    if (g.mag) { g.mag.position.copy(g.magHome); g.mag.rotation.set(0, 0, 0); g.mag.visible = true; }
    if (g.ball && g.ballHome) g.ball.position.copy(g.ballHome);
    if (g.juggle) for (const b of g.juggle) b.visible = false;

    const p = ws.progress;
    const rifle = d.anim === 'rifle' && (ws.state === 'equip' || ws.state === 'reload' || ws.state === 'inspect');
    const KS = g.skinAnim ? null : d.anim === 'smg' ? SMG : g.skin && g.skin.moves ? KEYED[g.skin.moves] : KEYED[d.anim]; // (knife skins bring their own moves; skin.moves: a scythe skin's own set)
    const kspec = KS && (ws.state === 'reload' ? (KS.empty && Math.abs(ws.stateDur - d.reloadEmpty) < 1e-3 && d.reloadEmpty !== d.reload ? KS.empty : KS.reload)
      : ws.state === 'swing' ? (KS.swing2 && ws.swingN % 2 ? KS.swing2 : KS.swing)
      : ws.state === 'inspect' && this.rig && this.rig.gun && this.rig.gun.inspect && !(g.skin && g.skin.moves) ? null // a skin with its own inspect
      : ws.state === 'equip' || ws.state === 'inspect' || ws.state === 'ability' || ws.state === 'channel' || ws.state === 'throw' ? KS[ws.state] : null);
    this.kMirror = !!(kspec && kspec.mirror && ws.swingN % 2);
    let gb = g.skinAnim ? this.animSkin(g.skinAnim, ws, p, dt, g, item) : d.anim === 'daggers' ? this.animDaggers(ws, p, dt, g) : d.anim === 'gunblade' ? this.animGunblade(ws, p, d, g) : d.anim === 'rpg' ? this.animRpg(ws, p, d, g, item) : d.anim === 'crossbow' ? this.animCrossbow(ws, p, d, g) : d.anim === 'shotgun' ? this.animShotgun(ws, p, dt, g) : d.anim === 'flare' && ws.state === 'reload' ? this.animFlareReload(p, g) : null;
    if (gb) {
      x += gb[0]; y += gb[1]; z += gb[2]; rx += gb[3]; ry += gb[4]; rz += gb[5];
    } else if (kspec) {
      const r = this.animKeyed(kspec, p, g);
      x += r[0]; y += r[1]; z += r[2]; rx += r[3]; ry += r[4]; rz += r[5];
    } else if (d.anim === 'sniper') {
      const r = this.animSniper(ws, p, g, d);
      x += r[0]; y += r[1]; z += r[2]; rx += r[3]; ry += r[4]; rz += r[5];
    } else if (rifle) {
      const r = this.animRifle(ws.state, p, g);
      x += r[0]; y += r[1]; z += r[2]; rx += r[3]; ry += r[4]; rz += r[5];
    } else if (d.anim === 'akimbo' && g.leftGun && (ws.state === 'equip' || ws.state === 'inspect')) {
      // handled per hand in animAkimbo
    } else if (ws.state === 'equip') {
      const e = ease(p);
      y -= (1 - e) * 0.28; rx -= (1 - e) * 0.9;
    } else if (ws.state === 'reload') {
      this.animReload(p, ws, g, d, (dx2, dy2, drx, drz) => { x += dx2; y += dy2; rx += drx; rz += drz; });
    } else if (ws.state === 'inspect') {
      this.animToss(p, d, g, item);
    } else if (ws.state === 'swing' || ws.state === 'ability') {
      const r = this.animMelee(p, ws, d, g);
      x += r[0]; y += r[1]; z += r[2]; rx += r[3]; ry += r[4]; rz += r[5];
    } else if (ws.state === 'cook' || ws.state === 'throw') {
      const r = this.animThrow(ws, d);
      x += r[0]; y += r[1]; z += r[2]; rx += r[3];
      if (ws.state === 'throw' && p > 0.35 && !d.instant) item.visible = false;
    }
    if (!(ws.state === 'throw' && p > 0.35 && !d.instant && !(kspec && kspec.keep)) && !this.itemAway) item.visible = !(ws.axeAway > 0 && d.id === 'axe');

    if (d.anim === 'akimbo' && g.leftGun) this.animAkimbo(ws, dt, g, item);

    if (d.anim === 'pulsar') this.pulsarCell(g, ws, p);
    if (g.frost) g.frost.update(dt, ws.state === 'swing' || ws.state === 'ability', this.rig.rig);
    if (d.ability && d.ability.key === 'deflect') this.deflectFx(g, ws);
    if (d.anim === 'xeno') this.xenoFx(g, ws);
    // weapon-specific moving parts
    this.pumpT = Math.min(1, this.pumpT + dt / Math.max(0.2, (d.rate || 0.5) * 0.7));
    if (g.pump) { const k = Math.sin(clamp01((this.pumpT - 0.25) / 0.6) * Math.PI); g.pump.position.z = g.pumpHome.z + k * 0.09; if (d.anim === 'shotgun') { rz += k * 0.22; x -= k * 0.01; } if (g.leftArm) g.leftArm.position.z += k * 0.09; }
    if (g.bolt && d.id === 'longshot' && d.anim !== 'sniper') { const k = Math.sin(clamp01((this.pumpT - 0.2) / 0.6) * Math.PI); g.bolt.position.z = g.boltHome.z + k * 0.08; rz += k * 0.12; }
    if (d.anim === 'crossbow' && ws.state !== 'reload') { if (g.bolt) g.bolt.visible = ws.slot.mag > 0; this.xbString(g, ws.slot.mag > 0 ? 1 : 0.03); }
    if (g.spin) { this.spinA += (ws.spinT / (d.spinUp || 1)) * dt * 40; g.spin.rotation.z = this.spinA; }
    if (g.ball && !(d.anim === 'rpg' && (ws.state === 'reload' || ws.state === 'inspect'))) g.ball.visible = ws.slot.mag > 0;

    rig.position.set(x, y, z);
    rig.rotation.set(rx, ry, rz);

    if (this.flashT > 0) { this.flashT -= dt; this.flash.visible = true; } else this.flash.visible = false;
  }

  // Pulsar energy cell: dims while it is pulled out on a reload, flares when it is slammed home, then settles
  pulsarCell(g, ws, p) {
    if (!g.mag) return;
    if (g.cellMat === undefined) { g.cellMat = null; g.mag.traverse((o) => { if (o.isMesh && o.material && o.material.userData.glow) g.cellMat = o.material; }); if (g.cellMat) g.cellBase = g.cellMat.userData.glowBase; }
    const m = g.cellMat; if (!m) return;
    let k = 1;
    if (ws.state === 'reload') k = p < 0.25 ? 1 - 0.7 * clamp01((p - 0.15) / 0.1) : p < 0.55 ? 0.3 : 0.3 + 2.4 * Math.exp(-(p - 0.55) * 9);
    else if (ws.slot && ws.slot.mag === 0) k = 0.35; // empty: a dim cell
    m.userData.glowBase = g.cellBase * k;
  }

  // Daggers: a blade in each hand. Each throw is a quick flick of that hand (right first, then left); a thrown blade is
  // gone from the hand for 0.3 s, then a fresh one rises into it. Equip: both spin into the hands. Inspect: the right
  // one flips twice in the palm, then the left one twirls, then both settle. Returns the rig offsets.
  animDaggers(ws, p, dt, g) {
    this.dagR = (this.dagR ?? 9) + dt; this.dagL = (this.dagL ?? 9) + dt;
    const flick = (u) => (u < 0.05 ? ease(u / 0.05) : 1 - ease(clamp01((u - 0.05) / 0.26)));
    // a thrown blade is out of the hand for 0.3 s, then a fresh one comes up into it (about when the 0.15 s re-draw ends)
    const back = (u) => (u < 0.3 ? 1 : 1 - ease(clamp01((u - 0.3) / 0.12)));
    const fr = flick(this.dagR), fl = flick(this.dagL), br = back(this.dagR), bl = back(this.dagL);
    const R = g.rightBlade, L = g.leftGun;
    if (R) { R.visible = this.dagR >= 0.3; R.position.set(0, 0.03 * fr - 0.12 * br, -0.09 * fr); R.rotation.set(-0.8 * fr - 0.6 * br, 0, 0); }
    if (L) { L.visible = this.dagL >= 0.3; L.position.set(g.leftGunHome.x, g.leftGunHome.y + 0.03 * fl - 0.12 * bl, g.leftGunHome.z - 0.09 * fl); L.rotation.set(-0.8 * fl - 0.6 * bl, 0, 0); }
    g.rightArm.position.set(g.rightHome.x, g.rightHome.y + 0.03 * fr - 0.05 * br, g.rightHome.z - 0.09 * fr);
    if (g.leftArm) g.leftArm.position.set(g.leftHome.x, g.leftHome.y + 0.03 * fl - 0.05 * bl, g.leftHome.z - 0.09 * fl);
    const out = [0.004 * (fl - fr), 0, 0, 0.02 * (fr + fl), 0.04 * (fl - fr), 0];
    if (ws.state === 'equip') {
      const e = ease(p);
      out[1] -= (1 - e) * 0.28; out[3] -= (1 - e) * 0.8;
      if (R) R.rotation.x -= (1 - e) * Math.PI * 2; if (L) L.rotation.x -= (1 - Math.min(1, e * 1.15)) * Math.PI * 2;
    } else if (ws.state === 'inspect') {
      const a1 = clamp01(p / 0.42), a2 = clamp01((p - 0.4) / 0.42), back = clamp01((p - 0.84) / 0.16);
      const up = Math.sin(Math.PI * clamp01(p / 0.92)) * (1 - back);
      out[1] += 0.035 * up; out[2] += 0.03 * up; out[3] += 0.25 * up;
      out[4] += (-0.22 * Math.sin(Math.PI * a1) + 0.26 * Math.sin(Math.PI * a2)) ;
      if (R) R.rotation.x += -Math.PI * 4 * ease(a1);             // two flips in the palm
      if (L) { L.rotation.z += Math.PI * 4 * ease(a2); L.position.y += 0.03 * Math.sin(Math.PI * a2); } // the left one twirls
    }
    return out;
  }

  // Assault rifle equip / reload / inspect (keyframed, see RIFLE). Moves the mag and left hand, returns rig offsets.
  animRifle(state, p, g) {
    if (state === 'equip') return track(p, RIFLE.equip);
    const ins = state === 'inspect';
    const w = track(p, ins ? RIFLE.inspectHand : RIFLE.reloadHand)[0];
    const off = track(p, ins ? RIFLE.inspectMag : RIFLE.reloadMag);
    if (g.mag) {
      g.mag.position.set(g.magHome.x + off[0], g.magHome.y + off[1], g.magHome.z + off[2]);
      if (ins) { const held = Math.min(1, Math.hypot(off[0], off[1]) / 0.12); g.mag.rotation.set(0.25 * held, 0.5 * held + Math.sin(p * 9) * 0.15 * held, 0.35 * held); }
      else g.mag.visible = !(p > 0.33 && p < 0.38); // swap: old mag is let go below the screen, a fresh one comes up
    }
    if (g.leftArm && g.magHome) {
      const hx = g.magHome.x + MAG_GRIP[0] + off[0], hy = g.magHome.y + MAG_GRIP[1] + off[1], hz = g.magHome.z + MAG_GRIP[2] + off[2];
      g.leftArm.position.set(g.leftHome.x + (hx - g.leftHome.x) * w, g.leftHome.y + (hy - g.leftHome.y) * w, g.leftHome.z + (hz - g.leftHome.z) * w);
      if (ins) { const dr = track(p, RIFLE.inspectDrop)[0]; g.leftArm.position.y -= 0.22 * dr; g.leftArm.position.x -= 0.06 * dr; }
    }
    const r = track(p, ins ? RIFLE.inspect : RIFLE.reload).slice();
    if (!ins) { const j = Math.sin(clamp01((p - 0.53) / 0.07) * Math.PI); r[1] += 0.012 * j; r[3] -= 0.06 * j; } // mag seats: small jolt
    else { const h = clamp01((p - 0.14) / 0.38) * (1 - clamp01((p - 0.5) / 0.04)); r[4] += Math.sin(p * 7) * 0.03 * h; } // idle turn while looking
    return r;
  }

  // Keyframed mag-fed gun (see SMG): rig offsets, left hand to the mag, mag offset / tumble / hide, slam-home jolts.
  // RPG (see RPG): equip, the reload after each shot (left hand loads a fresh warhead at the muzzle) and the juggling
  // inspect. Returns rig offsets, or null to fall through.
  // Crossbow string: s = 1 drawn (as modelled), down to ~0 snapped forward onto the cams.
  xbString(g, s) {
    if (!g.string || !g.stringZ) return;
    g.string.scale.z = g.stringSz * s;
    g.string.position.z = g.stringHome.z + g.stringZ[0] * g.stringSz * (1 - s);
  }

  animCrossbow(ws, p, d, g) {
    if (ws.state === 'inspect') {
      const k = track(p, QUILL.inspectLeft)[0];
      if (g.leftArm) { g.leftArm.position.y -= 0.3 * k; g.leftArm.position.z += 0.15 * k; g.leftArm.visible = k < 0.6; }
      return track(p, QUILL.inspect);
    }
    if (ws.state !== 'reload') return null;
    const pull = track(p, QUILL.pull)[0];
    this.xbString(g, pull);
    if (g.bolt) g.bolt.visible = p > 0.62;
    const w = track(p, QUILL.hand)[0];
    if (g.leftArm && g.string && g.stringZ && w > 0) { // left hand on the nock (string centre), in holder space
      g.string.updateMatrix();
      _v.set(0, g.stringZ[2], g.stringZ[1]).applyMatrix4(g.string.matrix).applyMatrix4(g.string.parent.matrixWorld);
      this.rig.holder.worldToLocal(_v);
      const hx = _v.x, hy = _v.y - 0.04, hz = _v.z + 0.05;
      g.leftArm.position.set(g.leftHome.x + (hx - g.leftHome.x) * w, g.leftHome.y + (hy - g.leftHome.y) * w, g.leftHome.z + (hz - g.leftHome.z) * w);
    }
    return track(p, QUILL.reload);
  }

  // Shotgun shells: a smoothed weight holds the loading pose across chained shell states; each shell the left hand
  // dips away for a shell and pushes it in.
  animShotgun(ws, p, dt, g) {
    const loading = ws.state === 'reload';
    if (loading && this.shellLast === undefined) { this.shellLast = p; this.shellN = 0; this.shellEmpty = ws.slot.mag === 0; }
    if (loading && p < this.shellLast - 0.3) this.shellN++;
    if (!loading) this.shellLast = undefined; else this.shellLast = p;
    this.shellW = (this.shellW || 0) + ((loading ? 1 : 0) - (this.shellW || 0)) * Math.min(1, dt * 12);
    this.shellPort = (this.shellPort || 0) + ((loading && this.shellEmpty && this.shellN === 0 ? 1 : 0) - (this.shellPort || 0)) * Math.min(1, dt * 8);
    if (this.shellW < 0.002 || ws.state === 'equip' || ws.state === 'inspect') return null;
    const w = ease(clamp01(this.shellW)), q = this.shellPort;
    const r = SHELL_TUBE.map((v, i) => (v + (SHELL_PORT[i] - v) * q) * w);
    if (loading) {
      const fetch = Math.sin(clamp01(p / 0.6) * Math.PI), push = Math.sin(clamp01((p - 0.6) / 0.3) * Math.PI);
      r[3] -= 0.04 * push; r[2] += 0.01 * push;
      if (g.leftArm) {
        g.leftArm.position.x += (-0.05 * fetch) * w;
        g.leftArm.position.y += (0.01 + 0.08 * q - 0.2 * fetch) * w;
        g.leftArm.position.z += (0.2 - 0.04 * push) * w;
      }
    } else if (g.leftArm) { g.leftArm.position.y += 0.01 * w; g.leftArm.position.z += 0.2 * w; }
    return r;
  }

  animFlareReload(p, g) {
    const w = track(p, FLARE_HAND)[0];
    if (g.leftArm && g.muzzle && w > 0) { // left hand to the muzzle end, pushing the flare in
      const push = clamp01((p - 0.25) / 0.3) * 0.06;
      const hx = g.muzzle.x - 0.02, hy = g.muzzle.y - 0.05, hz = g.muzzle.z + 0.02 + push;
      g.leftArm.position.set(g.leftHome.x + (hx - g.leftHome.x) * w, g.leftHome.y + (hy - g.leftHome.y) * w, g.leftHome.z + (hz - g.leftHome.z) * w);
    }
    return track(p, FLARE_RELOAD);
  }

  animRpg(ws, p, d, g, item) {
    if (ws.state === 'equip') return track(p, RPG.equip);
    if (ws.state === 'reload') {
      const r = track(p, RPG.reload);
      if (g.ball && g.ballHome) {
        const o = track(p, RPG.ball);
        g.ball.position.set(g.ballHome.x + o[0], g.ballHome.y + o[1], g.ballHome.z + o[2]);
        g.ball.visible = p > 0.22;
        if (g.leftArm) { // the hand rides just under and behind the warhead while it carries it
          const w = track(p, RPG.hand)[0];
          g.leftArm.position.set(
            g.leftHome.x + (g.ball.position.x - g.leftHome.x) * w,
            g.leftHome.y + (g.ball.position.y - 0.06 - g.leftHome.y) * w,
            g.leftHome.z + (g.ball.position.z + 0.05 - g.leftHome.z) * w);
        }
      }
      return r;
    }
    if (ws.state !== 'inspect') return null;
    const T = p * ws.stateDur;
    if (p < 0.2) return track(p, RPG.inspect);          // launcher (and hands) drop out of view
    if (p >= 0.85) { if (g.ball) g.ball.visible = ws.slot.mag > 0; return track(p, RPG.back); } // launcher comes back up
    if (g.ball) g.ball.visible = false;
    item.visible = false; this.itemAway = true;
    // juggling: the rig sits at the camera so the hands can be placed in screen terms (holder units = metres / 0.6)
    const H = [d.vm.hip[0] + 0.012, d.vm.hip[1] - 0.008, d.vm.hip[2] - 0.075];
    const J = JUGGLE, B = J.beat;
    const up = clamp01((T - J.t0) / 0.3) - clamp01((T - J.t1) / 0.35);   // hands rise into view, later drop away
    const drop = (1 - ease(up)) * 0.7;
    const tb = Math.max(0, T - J.t0 - 0.2) / B;                             // time in beats since the first throw
    const throwing = T < J.t1 - 0.5;
    const hand = (i, t) => { // i: 0 right, 1 left. Each hand dips as it catches and scoops inward to throw
      const ph = ((t - i) % 2 + 2) % 2 / 2, s = i ? -1 : 1;
      return [s * (0.24 - 0.06 * Math.sin(ph * TAU)), -0.3 - drop - 0.07 * (1 - Math.cos(ph * TAU)) / 2, -1.05];
    };
    const tStop = throwing ? tb : (J.t1 - 0.5 - J.t0 - 0.2) / B;           // no new throws in the last half second
    if (!g.juggle && g.ball) {
      g.juggle = [0, 1, 2].map(() => { const c = g.ball.clone(true); c.visible = false; c.scale.setScalar(0.6); this.rig.holder.add(c); return c; });
    }
    if (g.juggle) g.juggle.forEach((b, k) => {
      let pos;
      if (tb < k) pos = hand(k % 2, tb);                                     // still waiting in a hand for its first throw
      else {
        const n = k + 3 * Math.floor((Math.min(tb, tStop + 3) - k) / 3), u = tb - n;
        if (u < J.flight) { // in the air: a parabola from one hand to the other
          const A = hand(n % 2, n), Bp = hand((n + 1) % 2, n + J.flight), q = u / J.flight;
          pos = [A[0] + (Bp[0] - A[0]) * q, A[1] + (Bp[1] - A[1]) * q + 4 * 0.75 * q * (1 - q), A[2]];
          b.rotation.set(u * 2.4 + k, 0.6, u * 0.8);
        } else pos = hand((n + 1) % 2, tb);
        if (u >= J.flight || tb < k) b.rotation.set(-0.3, 0.2 * k, 0);
      }
      b.position.set(pos[0], pos[1], pos[2]);
      b.visible = up > 0.01 && pos[1] > -1.3;
    });
    // the arms follow the hands
    const r = hand(0, tb), l = hand(1, tb);
    g.rightArm.position.set(r[0], r[1] - 0.06, r[2] + 0.04);
    if (g.leftArm) g.leftArm.position.set(l[0], l[1] - 0.06, l[2] + 0.04);
    return [-H[0], -H[1], -H[2], 0, 0, 0];
  }

  // Gunblade (see GB): rifle equip / inspect, the morph flips, and the whole sword form (hold, slashes, dash, inspect).
  // Returns rig offsets, or null to fall through to the shared animations.
  animGunblade(ws, p, d, g) {
    const blade = d.kind === 'melee';
    if (blade && g.poseGroup) g.poseGroup.rotation.set(d.pose.x, d.pose.y, d.pose.z); // undo last frame's backhand roll
    if (ws.state === 'equip') {
      // flipping back to the rifle: the left hand lets go and re-grabs the barrel once it has come down
      if (ws.morphAnim && !blade && g.leftArm && p < 0.45) g.leftArm.visible = false;
      return track(p, ws.morphAnim ? (blade ? GB.toBlade : GB.toGun) : blade ? GB.bladeEquip : GB.equip);
    }
    if (ws.state === 'inspect') {
      if (!blade) return track(p, GB.inspect);
      // sword inspect: the twirl (keyed in the ry slot) turns the gun on its own long axis so the hands stay on it
      const r = track(p, GB.bladeInspect); g.group.rotation.z = r[4] * 1.8;
      return [r[0], r[1], r[2], r[3], 0, r[5]];
    }
    if (!blade) return null;
    if (ws.state === 'swing') {
      const s = ws.swingN % 2 ? 1 : -1, r = track(p, GB_SLASH[s]);
      if (s > 0) return r;
      // backhand: roll the gun alone about the grip (rolling the whole rig would swing the arms up into view)
      // and let go with the left hand while the blade is rolled over
      _q.setFromAxisAngle(_zAxis, r[5]); g.poseGroup.quaternion.premultiply(_q);
      if (g.leftArm) g.leftArm.visible = Math.abs(r[5]) < 0.9;
      return [r[0], r[1], r[2], r[3], r[4], 0];
    }
    if (ws.state === 'ability') return this.animMelee(p, ws, d, g); // dash: thrust forward
    return Z6;
  }

  // Turn the item about the right-hand grip by `rot` (a quaternion, or Euler [rx, ry, rz] in screen axes: +rx tips the
  // far end up, +ry turns it left, +rz rolls it anticlockwise) and move it by `pos` (screen axes, holder units); both hands ride along on
  // their grips while the sleeves keep pointing down and back, so the arms always come up from below the screen
  // (the scythe's moves: turning the whole rig would roll the arms round with it).
  turnInHands(rot, pos, g) {
    const P = g.poseGroup;
    if (Array.isArray(rot)) { _thE.set(rot[0], rot[1], rot[2]); _thQ.setFromEuler(_thE); } else _thQ.copy(rot);
    _thP.copy(P.quaternion); _thPi.copy(P.quaternion).invert();
    g.group.quaternion.copy(_thPi).multiply(_thQ).multiply(_thP); // the screen-axes turn, seen from inside the pose
    const grip = g.right[0];
    _thV.copy(grip).applyQuaternion(g.group.quaternion);
    g.group.position.copy(grip).sub(_thV); // pivot on the grip
    _thV.set(pos[0], pos[1], pos[2]).applyQuaternion(_thPi).divideScalar(P.scale.x);
    g.group.position.add(_thV);
    g.group.updateMatrix();
    g.rightArm.position.copy(grip).applyMatrix4(g.group.matrix).applyMatrix4(P.matrix);
    if (g.leftArm && g.left) g.leftArm.position.copy(g.left[0]).applyMatrix4(g.group.matrix).applyMatrix4(P.matrix);
  }

  animKeyed(spec, p, g) {
    const r = track(p, spec.rig).slice();
    const w = spec.hand ? track(p, spec.hand)[0] : 0, off = spec.mag ? track(p, spec.mag) : Z3;
    if (g.mag && spec.mag) {
      g.mag.position.set(g.magHome.x + off[0], g.magHome.y + off[1], g.magHome.z + off[2]);
      if (spec.hide) g.mag.visible = !(p > spec.hide[0] && p < spec.hide[1]);
      if (spec.spin) g.mag.rotation.x = track(p, spec.spin)[0];
      if (spec.held) { const h = Math.min(1, Math.hypot(off[0], off[1]) / 0.12); g.mag.rotation.set(0.3 * h, 0.5 * h + Math.sin(p * 11) * 0.15 * h, 0.3 * h); }
    }
    if (g.leftArm && g.magHome && spec.hand) {
      const hx = g.magHome.x + MAG_GRIP[0] + off[0], hy = g.magHome.y + MAG_GRIP[1] + off[1], hz = g.magHome.z + MAG_GRIP[2] + off[2];
      g.leftArm.position.set(g.leftHome.x + (hx - g.leftHome.x) * w, g.leftHome.y + (hy - g.leftHome.y) * w, g.leftHome.z + (hz - g.leftHome.z) * w);
    }
    if (g.leftArm && spec.reach) { // left hand to a point near the muzzle or its own home (+off), pushing in along z
      const R = spec.reach, w = track(p, R.w)[0];
      if (w > 0) {
        const b = R.at === 'muzzle' ? g.muzzle : g.leftHome, ps = R.push ? clamp01((p - R.push[0]) / (R.push[1] - R.push[0])) * R.push[2] : 0;
        const hx = b.x + R.off[0], hy = b.y + R.off[1], hz = b.z + R.off[2] - ps, a = g.leftArm.position;
        a.set(a.x + (hx - a.x) * w, a.y + (hy - a.y) * w, a.z + (hz - a.z) * w);
      }
    }
    if (spec.rot || spec.pos) this.turnInHands(spec.rot ? qtrack(p, spec.rot, _thR) : _thR.identity(), spec.pos ? track(p, spec.pos) : Z3, g);
    if (g.leftArm && spec.lift) { const k = 1 - track(p, spec.lift)[0]; g.leftArm.position.y -= 0.4 * k; g.leftArm.position.z += 0.15 * k; g.leftArm.visible = k < 0.9; } // a one-handed gun's left hand rising into view
    if (g.leftArm && spec.drop) { const k = track(p, spec.drop)[0]; g.leftArm.position.y -= 0.3 * k; g.leftArm.position.z += 0.15 * k; g.leftArm.visible = k < 0.6; } // (after turnInHands, which places the hands)
    if (spec.itemRot) { const q = track(p, spec.itemRot); g.group.rotation.set(q[0], q[1], q[2]); }
    if (spec.itemPos) { const q = track(p, spec.itemPos); g.group.position.set(q[0], q[1], q[2]); }
    if (this.kMirror) { r[0] = -r[0]; r[4] = -r[4]; r[5] = -r[5]; }
    for (const t of spec.jolts || []) { const j = Math.sin(clamp01((p - t + 0.03) / 0.06) * Math.PI); r[1] += 0.01 * j; r[3] -= 0.06 * j; }
    return r;
  }

  // Bolt sniper: equip, empty (full) and partial reload, inspect, and the bolt cycle after each shot.
  animSniper(ws, p, g, d) {
    const st = ws.state, S = SNIPER;
    let rig = Z6, hand = [0, 0], open = 0, left = 0, mag = Z3;
    if (st === 'equip') { rig = track(p, S.equip); hand = track(p, S.equipHand); open = track(p, S.equipOpen)[0]; }
    else if (st === 'reload') {
      const full = Math.abs(ws.stateDur - d.reloadEmpty) < 1e-3 && d.reloadEmpty !== d.reload;
      if (full) { rig = track(p, S.full); hand = track(p, S.fullHand); open = track(p, S.fullOpen)[0]; mag = track(p, S.fullMag); }
      else { rig = track(p, S.part); left = track(p, S.partLeft)[0]; mag = track(p, S.partMag); }
      if (g.mag) g.mag.visible = !(full ? p > 0.42 && p < 0.48 : p > 0.34 && p < 0.4);
    } else if (st === 'inspect') {
      rig = track(p, S.inspect); hand = track(p, S.inspectHand); open = track(p, S.inspectOpen)[0]; left = track(p, S.inspectLeft)[0]; mag = track(p, S.inspectMag);
      const h = clamp01((p - 0.47) / 0.04) * (1 - clamp01((p - 0.6) / 0.04)); rig = rig.slice(); rig[5] += Math.sin(p * 30) * 0.04 * h; // turn it in the light
    } else if (this.pumpT < 1) { // bolt cycle after a shot
      hand = [track(this.pumpT, S.cycleHand)[0], 0]; open = track(this.pumpT, S.cycleOpen)[0];
      rig = [0, 0, 0, 0.04 * hand[0], 0, 0.18 * hand[0]];
    }
    // bolt: lift (rotate up about the barrel axis), then slide back
    const lift = clamp01(open * 2), slide = clamp01(open * 2 - 1);
    if (g.bolt) { g.bolt.position.copy(g.boltHome); g.bolt.position.z += 0.075 * slide; g.bolt.rotation.set(0, 0, 1.15 * lift); }
    if (g.mag) g.mag.position.set(g.magHome.x + mag[0], g.magHome.y + mag[1], g.magHome.z + mag[2]);
    // right hand: grip -> bolt knob / mag
    const rh = g.rightHome;
    if (g.bolt && (hand[0] > 0 || hand[1] > 0)) {
      const kx = g.boltHome.x + 0.085 * Math.cos(1.15 * lift) + BOLT_GRIP[0], ky = g.boltHome.y + 0.085 * Math.sin(1.15 * lift) + BOLT_GRIP[1], kz = g.boltHome.z + 0.075 * slide + BOLT_GRIP[2];
      const mx = g.magHome.x + mag[0] + 0.03, my = g.magHome.y + mag[1] - 0.1, mz = g.magHome.z + mag[2];
      const w0 = 1 - hand[0] - hand[1];
      g.rightArm.position.set(rh.x * w0 + kx * hand[0] + mx * hand[1], rh.y * w0 + ky * hand[0] + my * hand[1], rh.z * w0 + kz * hand[0] + mz * hand[1]);
    }
    // left hand: handguard -> mag
    if (g.leftArm && left > 0 && g.magHome) {
      const hx = g.magHome.x + MAG_GRIP[0] + mag[0], hy = g.magHome.y + MAG_GRIP[1] + mag[1], hz = g.magHome.z + MAG_GRIP[2] + mag[2];
      g.leftArm.position.set(g.leftHome.x + (hx - g.leftHome.x) * left, g.leftHome.y + (hy - g.leftHome.y) * left, g.leftHome.z + (hz - g.leftHome.z) * left);
    }
    if (st === 'inspect' && g.mag) g.mag.rotation.set(0.3 * left, 0.6 * left, 0);
    return rig;
  }

  // Akimbo: pose each pistol (and its arm) from its own track. The right pistol is the item itself; the left one is a
  // child of it, so its local transform is solved so it ends up where its own track puts it.
  animAkimbo(ws, dt, g, item) {
    const p = ws.progress, st = ws.state;
    const R = st === 'equip' ? track(p, AKIMBO.equipR) : st === 'inspect' ? track(p, AKIMBO.inspectR) : Z6;
    const L = st === 'equip' ? track(p, AKIMBO.equipL) : st === 'inspect' ? track(p, AKIMBO.inspectL) : Z6;
    const kr = this.kickGR.step(dt) * 0.35, kl = this.kickGL.step(dt) * 0.35;
    const pose = (t, pivot, k, out) => { // holder-space matrix that turns the pistol about `pivot` and moves it by t
      _e.set(t[3] + k, t[4], t[5]); _q.setFromEuler(_e);
      _v.copy(pivot).applyQuaternion(_q).negate().add(pivot).add(new THREE.Vector3(t[0], t[1], t[2] + k * 0.25));
      return out.compose(_v, _q, _one);
    };
    const pr = g.rightHome, pl = g.leftGunHome;
    pose(R, pr, kr, _m1); _m1.decompose(item.position, item.quaternion, _v);
    g.rightArm.position.set(pr.x + R[0], pr.y + R[1], pr.z + R[2] + kr * 0.25); g.rightArm.rotation.set(R[3] * 0.55, R[4] * 0.55, R[5] * 0.35);
    // left pistol: world = T(pl + t) * Rot, local = item^-1 * world
    _e.set(L[3] + kl, L[4], L[5]); _q.setFromEuler(_e);
    _m2.compose(_v.set(pl.x + L[0], pl.y + L[1], pl.z + L[2] + kl * 0.25), _q, _one);
    _m1.invert().multiply(_m2).decompose(g.leftGun.position, g.leftGun.quaternion, _v);
    if (g.leftArm) { g.leftArm.position.set(g.leftHome.x + L[0], g.leftHome.y + L[1], g.leftHome.z + L[2] + kl * 0.25); g.leftArm.rotation.set(L[3] * 0.55, L[4] * 0.55, L[5] * 0.35); }
  }

  animReload(p, ws, g, d, add) {
    if (d.kind === 'pump') { // push a shell in each cycle
      const k = Math.sin(p * Math.PI);
      add(0, -k * 0.02, k * 0.08, k * 0.25);
      if (g.leftArm) { g.leftArm.position.y -= k * 0.1; g.leftArm.position.z += k * 0.25; }
      return;
    }
    const tin = ease(clamp01(p / 0.18)), tout = ease(clamp01((1 - p) / 0.18));
    const tilt = Math.min(tin, tout);
    add(-tilt * 0.02, -tilt * 0.035, tilt * 0.22, tilt * 0.55);
    const mo = d.magOutAt, mi = d.magInAt;
    let magY = 0;
    if (p >= mo - 0.05 && p < mo + 0.15) magY = -ease(clamp01((p - mo + 0.05) / 0.2)) * 0.3;
    else if (p >= mo + 0.15 && p < mi) magY = -0.3 + ease(clamp01((p - mo - 0.15) / (mi - mo - 0.15))) * 0.3;
    if (g.mag) { g.mag.position.y += magY; g.mag.visible = magY > -0.28; }
    const leftOff = Math.sin(clamp01((p - mo + 0.1) / (mi - mo + 0.2)) * Math.PI);
    if (g.leftArm) { g.leftArm.position.y -= leftOff * 0.12; g.leftArm.position.z += leftOff * (g.magHome ? Math.max(0, g.magHome.z - g.leftHome.z) * 0.8 : 0.05); }
  }

  // Inspect: flick the weapon up out of the hand, it spins on its axis, drop back and catch.
  animToss(p, d, g, item) {
    const ins = g.inspect || d.inspect || { axis: 'x', turns: 1, height: 0.4 };
    if (ins.axis === 'none') { // fists: crack knuckles, bump fists
      const k = Math.sin(clamp01(p) * Math.PI);
      g.rightArm.position.x -= k * 0.12; g.rightArm.position.y += k * 0.06 + Math.sin(p * 40) * 0.006 * k;
      if (g.leftArm) { g.leftArm.position.x += k * 0.12; g.leftArm.position.y += k * 0.06; }
      return;
    }
    if (ins.style && this.customInspect(ins.style, p, g, item)) return;
    if (g.cyl) g.cyl.rotation.z = ease(clamp01((p - 0.05) / 0.5)) * TAU * 2; // revolvers: spin the cylinder too
    const wind = 0.12, air0 = 0.18, air1 = 0.72, catchEnd = 0.86;
    let ty = 0, spin = 0, handY = 0, tz = 0;
    if (p < wind) { const k = ease(p / wind); ty = -0.05 * k; handY = -0.05 * k; }
    else if (p < air0) { const k = (p - wind) / (air0 - wind); ty = -0.05 + 0.08 * k; handY = -0.05 + 0.1 * k; }
    else if (p < air1) {
      const u = (p - air0) / (air1 - air0);
      ty = 0.03 + 4 * u * (1 - u) * ins.height * 0.55;   // parabola up and back down (kept on screen)
      spin = ins.turns * TAU * ease(u);
      tz = -Math.sin(u * Math.PI) * 0.06;
      handY = 0.05 - 0.05 * u;                            // hand waits, open
    } else if (p < catchEnd) { const k = (p - air1) / (catchEnd - air1); ty = -0.04 * Math.sin(k * Math.PI); handY = ty; spin = ins.turns * TAU; }
    else spin = ins.turns * TAU;
    item.position.y = ty; item.position.z = tz;
    const ax = ins.axis === 'y' ? 'y' : ins.axis === 'z' ? 'z' : 'x';
    item.rotation[ax] = spin;
    // the gun spins around its own middle, not the grip
    // (offset = P - R(P) for the pivot P = (0,0,c) halfway down the weapon)
    const c = (g.muzzle && g.muzzle.z < -0.05 ? g.muzzle.z : g.tip ? -0.0 : 0) * 0.45;
    if (ax === 'x') { item.position.z += c - c * Math.cos(spin); item.position.y += c * Math.sin(spin); }
    if (ax === 'y') { item.position.z += c - c * Math.cos(spin); item.position.x += -c * Math.sin(spin); }
    if (g.tip) { // melee: pivot halfway up the blade (P = (0,h,0))
      const h = g.tip.y * 0.4;
      if (ax === 'x') { item.position.y += h - h * Math.cos(spin); item.position.z += -h * Math.sin(spin); }
      if (ax === 'z') { item.position.y += h - h * Math.cos(spin); item.position.x += h * Math.sin(spin); }
    }
    g.rightArm.position.y += handY;
    if (g.leftArm) { const away = p > wind && p < catchEnd ? 1 : 0; g.leftArm.position.y -= 0.15 * away; g.leftArm.position.x -= 0.05 * away; }
  }

  // Knife skin moves (SKIN_ANIM). Returns rig offsets, or null when there's nothing to play (plain idle).
  animSkin(fam, ws, p, dt, g, item) {
    const S = SKIN_ANIM[fam], st = ws.state;
    if (st !== this.skinSt) { this.skinFlo = st === 'equip' ? 0 : st === 'ready' ? this.skinFlo : null; this.skinSt = st; }
    let K, t;
    if ((st === 'equip' || st === 'ready') && this.skinFlo != null) {
      this.skinFlo += dt; t = this.skinFlo / S.equip.dur; K = S.equip;
      if (t >= 1) { this.skinFlo = null; return null; }
    } else if (st === 'swing') { K = this.skinStab ? S.stab : ws.swingN % 2 ? S.swing : S.swing2; t = p; }
    else if (st === 'inspect') { K = S.inspect; t = p; }
    else return null;
    const spin = K.spin ? K.spin(t) : 0;
    if (spin) { // turn in the blade plane about the pivot (P - R(P) keeps the pivot still)
      const [py, pz] = S.pivot, c = Math.cos(spin), s = Math.sin(spin);
      item.rotation.x = spin; item.position.y += py - (py * c - pz * s); item.position.z += pz - (py * s + pz * c);
    }
    if (K.handles) { const [a, b] = K.handles(t); if (g.handleA) g.handleA.rotation.x = a; if (g.handleB) g.handleB.rotation.x = b; }
    const L = K.lift ? K.lift(t) : 0;
    if (L && g.poseGroup) item.position.add((Array.isArray(L) ? _skV.fromArray(L) : _skV.fromArray(S.lift).multiplyScalar(L)).applyQuaternion(_skQ.copy(g.poseGroup.quaternion).invert()));
    return track(t, K.rig);
  }

  // Signature inspects. Return true when handled.
  customInspect(style, p, g, item) {
    const k = Math.sin(clamp01(p) * Math.PI); // 0 -> 1 -> 0 envelope
    if (style === 'balisong') {
      // butterfly knife: raise it, then aerial flips (bite handle swings a full circle around the pin)
      // while the knife twirls, then a fast close-open and back to grip
      item.position.set(-0.04 * k, 0.07 * k, -0.03 * k);
      item.rotation.y = ease(clamp01((p - 0.15) / 0.6)) * TAU;
      item.rotation.z = Math.sin(p * TAU * 2) * 0.35 * k;
      const flips = clamp01((p - 0.08) / 0.8);
      if (g.handleB) g.handleB.rotation.x = -ease(flips) * TAU * 3;
      if (g.handleA) g.handleA.rotation.x = ease(clamp01((p - 0.45) / 0.35)) * TAU;
      g.rightArm.position.y += 0.07 * k; g.rightArm.position.x -= 0.04 * k;
      return true;
    }
    if (style === 'karambit') {
      // spin around the index finger through the ring, twice, then catch
      const spin = ease(clamp01((p - 0.1) / 0.75)) * TAU * 2, ry = -0.07;
      item.rotation.z = -spin;
      item.position.set(-ry * Math.sin(spin), ry - ry * Math.cos(spin) + 0.05 * k, 0); // pivot at the finger ring
      g.rightArm.position.y += 0.05 * k;
      return true;
    }
    if (style === 'keyturn') {
      // Skeleton Key: push it forward into an imaginary lock, turn it a quarter, back, turn again (click), pull out
      const a = ease(clamp01(p / 0.18)) * (1 - ease(clamp01((p - 0.82) / 0.18)));
      const turn = ease(clamp01((p - 0.22) / 0.12)) - ease(clamp01((p - 0.4) / 0.1)) + ease(clamp01((p - 0.52) / 0.1)) - ease(clamp01((p - 0.7) / 0.1));
      const click = Math.max(0, Math.sin(clamp01((p - 0.62) / 0.06) * Math.PI)) * 0.012;
      item.rotation.x = -1.25 * a; item.rotation.y = turn * Math.PI / 2;
      item.position.set(-0.06 * a, 0.03 * a, -0.05 * a - click);
      g.rightArm.position.x -= 0.06 * a; g.rightArm.position.y += 0.03 * a; g.rightArm.position.z -= 0.05 * a + click;
      return true;
    }
    if (style === 'salute') {
      // rapier salute: blade up in front of the face, hold, then a quick flick down and back to guard
      const up = ease(clamp01(p / 0.3)), down = ease(clamp01((p - 0.62) / 0.2)), back = ease(clamp01((p - 0.82) / 0.18));
      const a = up * (1 - down);
      item.rotation.x = -0.9 * a + 1.1 * down * (1 - back);
      item.rotation.z = 0.35 * a - 0.6 * down * (1 - back);
      item.position.set(-0.14 * a, 0.06 * a, -0.04 * a);
      g.rightArm.position.x -= 0.14 * a; g.rightArm.position.y += 0.06 * a;
      return true;
    }
    if (style === 'shoulder') {
      // rest it on the shoulder, two easy taps, back down
      const a = ease(clamp01(p / 0.25)) * (1 - ease(clamp01((p - 0.8) / 0.2)));
      const tap = Math.max(0, Math.sin(clamp01((p - 0.3) / 0.45) * Math.PI * 2)) * a;
      item.rotation.x = 1.15 * a - 0.18 * tap;
      item.rotation.z = -0.35 * a;
      item.position.set(0.06 * a, 0.09 * a + 0.02 * tap, 0.12 * a);
      g.rightArm.position.y += 0.08 * a; g.rightArm.position.z += 0.08 * a;
      return true;
    }
    if (style === 'admire') {
      // hold the crystal up to the light and turn it slowly, the air warping behind it
      const a = ease(clamp01(p / 0.2)) * (1 - ease(clamp01((p - 0.85) / 0.15)));
      item.rotation.y = ease(clamp01((p - 0.15) / 0.7)) * TAU;
      item.rotation.x = -0.35 * a;
      item.position.set(-0.12 * a, 0.12 * a, -0.06 * a);
      g.rightArm.position.x -= 0.12 * a; g.rightArm.position.y += 0.12 * a;
      return true;
    }
    return false;
  }

  // Melee swings alternate direction; fists alternate hands. Returns rig offsets.
  animMelee(p, ws, d, g) {
    const side = ws.swingN % 2 ? 1 : -1;
    if (ws.state === 'ability') {
      const k = Math.sin(clamp01(p) * Math.PI), key = d.ability.key;
      if (key === 'whirl') return [0, -0.04 * k, 0, 0, ease(p) * TAU, 0.3 * k];
      if (key === 'slam') { const up = p < 0.45 ? ease(p / 0.45) : 1 - ease((p - 0.45) / 0.55); return [-0.08 * up, 0.12 * up, 0.05 * up, 0.9 * up - (p > 0.45 ? 0.8 * k : 0), 0, 0]; }
      if (key === 'uppercut') { g.rightArm.position.y += 0.25 * k; g.rightArm.position.z -= 0.18 * k; return [0, 0, 0, 0, 0, 0]; }
      if (key === 'deflect') return [-0.12 * k, 0.06 * k, -0.04 * k, 0.1 * k, 0, 1.25 * k];
      if (key === 'axethrow') return [0.02 * k, 0.1 * k, 0.12 * k, 0.9 * (p < 0.5 ? k : -k), 0, 0];
      if (key === 'reaper') { // scythe dash: dropped out of view at once, kept down through the dash, then swung back up from the lower left
        const down = [0.06, -0.5, 0.05, -0.5, 0, -0.35], back = [-0.18, -0.45, 0.05, -0.3, 0, 0.45];
        if (p < 0.14) { const t = ease(p / 0.14); return down.map((v) => v * t); }
        if (p < 0.62) return down;
        const t = ease((p - 0.62) / 0.38); // (the jump from `down` to `back` happens out of view)
        return back.map((v) => v * (1 - t));
      }
      return [-0.05 * k, -0.02 * k, -0.1 * k, -0.6 * k, 0, 0]; // lunge: thrust forward, low
    }
    if (d.id === 'fists') {
      const k = p < 0.4 ? ease(p / 0.4) : 1 - ease((p - 0.4) / 0.6);
      const arm = side > 0 ? g.rightArm : g.leftArm;
      if (arm) { arm.position.z -= k * 0.35; arm.position.x += (side > 0 ? -0.06 : 0.08) * k; arm.position.y += 0.03 * k; }
      return [0, 0, 0, 0, 0, 0];
    }
    const h = d.hitAt;
    if (d.id === 'scythe') {
      // overhead chop: haul it back over the right shoulder, then drive it down and across to the left
      const w1 = h * 0.8, s1 = Math.min(0.97, h + 0.12);
      let a; // pose blend: 0 = rest, -1 = wound back, +1 = follow-through
      if (p < w1) a = -ease(p / w1);
      else if (p < s1) { const k = (p - w1) / (s1 - w1); a = -1 + 2 * (1 - Math.pow(1 - k, 3)); } // snaps down fast
      else a = 1 - ease((p - s1) / (1 - s1));
      const back = Math.max(0, -a), fwd = Math.max(0, a);
      // the strike ends with the blade biting into the middle of the screen (impact), then recovers
      return [
        0.05 * back - 0.2 * fwd,             // x: right shoulder -> toward center
        0.1 * back + 0.09 * fwd,             // y: up high -> chest height
        0.06 * back - 0.2 * fwd,             // z: pulled back -> reaching forward
        1.0 * back - 0.75 * fwd,             // rx: blade tipped back -> tipped down onto the target
        -0.15 * back + 0.3 * fwd,            // ry
        -0.35 * back + 0.55 * fwd,           // rz: diagonal across the screen
      ];
    }
    let rx = 0, ry = 0, x = 0, y = 0, z = 0;
    if (p < h * 0.75) { const k = ease(p / (h * 0.75)); rx = 0.55 * k; ry = -0.5 * side * k; x = 0.06 * side * k; y = 0.04 * k; }
    else if (p < h + 0.15) { const k = ease((p - h * 0.75) / (h * 0.25 + 0.15)); rx = 0.55 - 1.6 * k; ry = (-0.5 + 1.5 * k) * side; x = (0.06 - 0.2 * k) * side; y = 0.04 - 0.1 * k; z = -0.08 * Math.sin(k * Math.PI); }
    else { const k = ease((p - h - 0.15) / (1 - h - 0.15)); rx = -1.05 * (1 - k); ry = 1.0 * side * (1 - k); x = -0.14 * side * (1 - k); y = -0.06 * (1 - k); }
    return [x, y, z, rx, ry, rx * 0.2 * side];
  }

  animThrow(ws, d) {
    if (ws.state === 'cook') return [0.02, 0.06, 0.1, 0.5]; // wound back, pin pulled
    const p = ws.progress;
    if (p < 0.35) { const k = ease(p / 0.35); return [0.02, 0.06 * (1 - k), 0.1 - 0.35 * k, 0.5 - 1.1 * k]; }
    const k = ease((p - 0.35) / 0.65);
    return [0.02, -0.15 * (1 - k), -0.25 * (1 - k), -0.6 * (1 - k)];
  }

  // Katana deflect flash (the user's clip): a small glint on the guard, then a white ring with a four-point star that
  // sits on the blade as it snaps out and drifts along it toward the tip, turning slightly and fading
  deflectFx(g, ws) {
    const on = ws.state === 'ability';
    if (!g.spark) { if (!on) return; g.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false, color: 0xb8b8b8 })); g.spark.renderOrder = 9; g.group.add(g.spark); } // (dimmed a little: the glow pass adds the halo)
    const s = g.spark, t = on ? ws.progress * ws.stateDur : 9, tip = g.tip || new THREE.Vector3(0, 1, 0);
    s.visible = t < 0.55;
    if (!s.visible) return;
    if (t < 0.05) { s.position.copy(tip).multiplyScalar(0.17); s.scale.setScalar(0.12 + 1.2 * t); s.material.opacity = 1; s.material.rotation = 0; return; }
    const k = (t - 0.05) / 0.5; // 0..1 over the flash
    s.position.copy(tip).multiplyScalar(0.3 + 0.3 * k);
    s.scale.setScalar(0.6 + 0.08 * k);
    s.material.opacity = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7;
    s.material.rotation = 0.6 * k;
  }

  // Xenogun reload (the user's clip): the cell recharges in a yellow-white burst on the body that swells and fades
  xenoFx(g, ws) {
    const on = ws.state === 'reload';
    if (!g.burst) { if (!on) return; g.burst = makeFlash(); g.burst.material.color.setHex(0xf4ff9a); g.burst.material.toneMapped = false; g.burst.position.set(0, 0.14, -0.08); g.group.add(g.burst); }
    const b = g.burst, k = on ? (ws.progress - 0.42) / 0.36 : 9;
    b.visible = k > 0 && k < 1;
    if (!b.visible) return;
    b.scale.setScalar(0.12 + 0.3 * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2));
    b.material.opacity = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
    b.material.rotation = 1.4 * k;
  }

  render(renderer) { renderer.render(this.scene, this.cam); }
  // true while the item in hand has a glowing part (fx/glow.js then adds real glow)
  hasGlow() { const r = this.def && this.rigs[this.def.id]; return !!(r && (r.glow || (r.gun.spark && r.gun.spark.visible) || (r.gun.burst && r.gun.burst.visible)) && !this.hidden && this.root.visible); }
}

// the deflect flash: a glowing white ring with a four-point star in it (a long upright point pair, a shorter
// sideways pair, and faint diagonal rays)
let _spark = null;
function sparkTex() {
  if (_spark) return _spark;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), m = N / 2;
  const gr = x.createRadialGradient(m, m, 0, m, m, m * 0.5); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, N, N);
  x.shadowColor = 'rgba(255,255,255,1)'; x.shadowBlur = 14; x.strokeStyle = 'rgba(255,255,255,1)'; x.lineWidth = 6;
  x.beginPath(); x.arc(m, m, m * 0.74, 0, Math.PI * 2); x.stroke();
  const ray = (a, len, w) => { x.save(); x.translate(m, m); x.rotate(a); x.beginPath(); x.moveTo(0, -len); x.lineTo(w, 0); x.lineTo(0, len); x.lineTo(-w, 0); x.closePath(); x.fill(); x.restore(); };
  x.fillStyle = 'rgba(255,255,255,1)'; ray(0.12, m * 0.92, 7); ray(0.12 + Math.PI / 2, m * 0.62, 6);
  x.fillStyle = 'rgba(255,255,255,0.55)'; ray(0.12 + Math.PI / 4, m * 0.4, 4); ray(0.12 - Math.PI / 4, m * 0.4, 4);
  _spark = new THREE.CanvasTexture(c); _spark.colorSpace = THREE.SRGBColorSpace;
  return _spark;
}

function makeFlash() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.3, 'rgba(255,214,120,.9)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 12 : 32; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(0.12);
  s.visible = false;
  return s;
}
