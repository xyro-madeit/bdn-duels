// The first-time course: one stretch per move, a checkpoint after each, and a line on screen saying what to do.
import { parkourCustom } from './maps/parkour.js';

// tip for the stretch after checkpoint i - 1 (index 0 is the start). key(action) names the player's own key.
export const TUTORIAL_TIPS = [
  (key) => `Move with ${key('forward')} ${key('left')} ${key('back')} ${key('right')}, look with the mouse, jump with ${key('jump')}`,
  (key) => `Slide jump: run, tap ${key('crouch')} to slide, then ${key('jump')} at the edge`,
  (key) => `Pick up the Daggers, then press ${key('jump')} again in mid-air`,
  () => 'Step onto the drum to bounce, and steer onto the platform above',
  (key) => `Jump at the line and press ${key('ability')} to grab it. ${key('ability')} or ${key('jump')} lets go`,
];

export function buildTutorial() {
  const L = parkourCustom((c) => c.hops(3, { gap: [1.6, 2.2] }).check()
    .slideGap(6.8).check()
    .pickup('daggers').dblGap(7.4).dblLedge(2.2).check()
    .pad(6).check()
    .zipline(22, 4), 'base', 'Tutorial', 3);
  L.tutorial = true;
  return L;
}
