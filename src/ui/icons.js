// Every UI icon comes from Lucide (https://lucide.dev, ISC licence). icon(name) returns an inline SVG string, so
// it drops straight into the HTML templates. Only the icons listed here end up in the bundle.
import {
  ChevronLeft, ChevronRight, Dices, Infinity as InfinityIcon, Plus, Swords, MapPin, Lightbulb, X, Check, Lock,
  LoaderCircle, Ban, Snowflake, HardHat, Headphones, Sun, Crown, CircleDashed, Play, LogOut, Crosshair, Target,
  Sword, Bomb, Pause, Monitor, Gamepad2, Shuffle, Flag, Users, Copy, Globe,
} from 'lucide';

const ICONS = {
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, dices: Dices, infinity: InfinityIcon, plus: Plus,
  swords: Swords, 'map-pin': MapPin, lightbulb: Lightbulb, x: X, check: Check, lock: Lock, loader: LoaderCircle,
  ban: Ban, snowflake: Snowflake, 'hard-hat': HardHat, headphones: Headphones, sun: Sun, crown: Crown,
  'circle-dashed': CircleDashed, play: Play, 'log-out': LogOut, crosshair: Crosshair, target: Target, sword: Sword,
  bomb: Bomb, pause: Pause, monitor: Monitor, gamepad: Gamepad2, shuffle: Shuffle,
  flag: Flag, users: Users, copy: Copy, globe: Globe,
};

export function icon(name, { size = 18, stroke = 2, cls = '' } = {}) {
  const node = ICONS[name];
  if (!node) return '';
  const inner = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<svg class="lc${cls ? ' ' + cls : ''}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
