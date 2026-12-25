// The reload timetable, one for the simulation (when the rounds are in the gun) and for the first- and third-person animations.
import { WEAPONS } from './weapons.js';

// Reload timing templates shared by the first- and third-person animations: [key, action seconds, hold weight, stretch weight].
// Every action keeps its real-world duration whatever the weapon's reload time (a mag yank is ~0.17 s on an
// MP9 and on an AUG alike); the slack of a long reload is spread (weighted) over the holds after the keys and,
// for the long guns, mostly over the travelling moves themselves (stretch): measured on CS:GO, the hands are nearly always
// under way there, only the grasp, the seated magazine and the closed action are short beats. The whole thing spans W.reload. scheduleReload() turns a template into a table
// of fractions: T[key] = the moment the action ends, T['_' + key] = the moment it starts (end of the hold).
// keys: g grab (catch pressed), o mag out, a hand at the pouch, n fresh mag at the well, s seated, b0 hand on
// the release / handle, u bolt lifted, b1 pulled / pressed, f bolt pushed home, b2 locked / closed, e hand back
// on the fore-end; HK: l0 hand on the handle, l1 handle locked up; MG: feed cover c0..c1, box out0..out1, new
// box new0, seat, belt laid, cover shut s0..s1; tube shotguns: a at the port, b shells done; R8: l lift, c crane
// out, u muzzle up, d dump, p pouch, r loader at the cylinder, i loaded, c1 hand to the side, x snapped shut.
export const RELOAD_TPL = {
  mag: [['g', 0.22, 0.1, 1.2], ['o', 0.15, 0, 0.3], ['a', 0.22, 0.9, 0.6], ['n', 0.2, 0.1, 1], ['s', 0.08, 0.5], ['b0', 0.22, 0.25, 1.2], ['b1', 0.15, 0.1, 0.4], ['b2', 0.05, 0.4], ['e', 0.28, 0.5, 1.5]],
  pistol: [['g', 0.16, 0.1, 0.5], ['o', 0.12, 0, 0.2], ['a', 0.2, 0.9, 0.5], ['n', 0.24, 0.1, 1], ['s', 0.07, 0.4], ['b0', 0.24, 0.15, 1], ['b1', 0.12, 0.1, 0.4], ['b2', 0.05, 0.3], ['e', 0.24, 0.5, 1.5]],
  sniper: [['g', 0.25, 0.15, 1], ['o', 0.18, 0, 0.3], ['a', 0.25, 1.2, 0.8], ['n', 0.25, 0.15, 1.2], ['s', 0.09, 0.7], ['b0', 0.28, 0.2, 0.9], ['u', 0.1, 0.05, 0.2], ['b1', 0.15, 0.15, 0.3], ['f', 0.14, 0.05, 0.3], ['b2', 0.1, 0.4, 0.2], ['e', 0.3, 0.5, 1.5]],
  hk: [['l0', 0.24, 0.05, 0.7], ['l1', 0.12, 0.25, 0.2], ['g', 0.18, 0.1, 0.9], ['o', 0.15, 0, 0.3], ['a', 0.22, 0.9, 0.6], ['n', 0.2, 0.1, 1], ['s', 0.08, 0.5], ['b0', 0.22, 0.25, 0.9], ['b1', 0.08, 0], ['b2', 0.04, 0.4], ['e', 0.28, 0.9, 1.1]],
  mg: [['c0', 0.3, 0.1, 0.4], ['c1', 0.2, 0.3, 0.4], ['out0', 0.28, 0.1, 0.4], ['out1', 0.22, 0.2, 0.2], ['new0', 0.6, 0.2, 1.4], ['seat', 0.14, 0.5], ['belt', 0.4, 0.3, 0.8], ['s0', 0.28, 0.1, 0.6], ['s1', 0.14, 0.4, 0.1], ['b0', 0.3, 0.1, 0.6], ['b1', 0.2, 0.1, 0.2], ['b2', 0.07, 0.5], ['e', 0.36, 0.8, 0.8]],
  r8: [['l', 0.15, 0.3], ['c', 0.12, 0.3], ['u', 0.14, 0.2], ['d', 0.1, 0.8], ['p', 0.22, 1.5], ['r', 0.22, 0], ['i', 0.1, 1], ['c1', 0.18, 0.2], ['x', 0.08, 1], ['e', 0.25, 2]],
  // one after the other: g both raised, o both magazines out, r1 the right one down out of view, r2 back up with a fresh magazine, m seated;
  // l1, l2, s the same on the left; b1 both slides released
  dual: [['g', 0.24, 0.15], ['o', 0.12, 0.5], ['r1', 0.3, 1.1], ['r2', 0.36, 0.1, 0.4], ['m', 0.09, 0.5], ['l1', 0.32, 0.8, 0.2], ['l2', 0.36, 0.3, 0.4], ['s', 0.1, 0.5], ['b1', 0.06, 0.35, 1.1], ['e', 0.3, 0.7, 0.5]],
};
export function scheduleReload(tpl, dur, out) {
  let act = 0, wsum = 0;
  for (const s of tpl) { act += s[1]; wsum += s[2] + (s[3] || 0); }
  const span = dur * 0.97, scale = act > span ? span / act : 1, slack = Math.max(0, span - act) / (wsum || 1);
  let t = 0;
  for (const s of tpl) { out['_' + s[0]] = t / dur; t += s[1] * scale + slack * (s[3] || 0); out[s[0]] = t / dur; t += slack * s[2]; }
  return out;
}

// which template a weapon follows
const HK = new Set(['mp5sd', 'g3sg1']);
export function reloadKind(id) {
  const W = WEAPONS[id];
  return !W || !W.reload ? 'mag' : W.shells ? 'tube' : W.revolver ? 'r8' : W.dual ? 'dual' : W.type === 'mg' ? 'mg' : W.type === 'pistol' ? 'pistol' : HK.has(id) ? 'hk' : W.type === 'sniper' && !W.auto ? 'sniper' : 'mag';
}
// Guns loaded shell by shell: s to get to the port, per shell, and for the action at the end (b0 hand on it, b1 back, b2 forward, e home).
// Shell i is in the gun SHELL_IN of the way through its turn
export const SHELL = { open: 0.4, per: 0.46, close: 0.7 }, SHELL_IN = 0.84;
export const shellsFor = (W, ws) => Math.max(0, Math.min(W.mag - ws.mag, ws.reserve));
const cache = new Map();
// { T: the key times as fractions, dur: seconds }; n = shells to load (guns loaded shell by shell only)
export function reloadTable(id, n = 1) {
  const kind = reloadKind(id), key = kind === 'tube' ? id + n : id; let R = cache.get(key);
  if (R) return R;
  if (kind === 'tube') {
    const S = SHELL, dur = S.open + n * S.per + S.close, b = S.open + n * S.per, T = { _a: 0, a: S.open / dur, _b: S.open / dur, b: b / dur };
    for (const [k, from, to] of [['b0', 0, 0.2], ['b1', 0.21, 0.34], ['b2', 0.36, 0.42], ['e', 0.42, 0.68]]) { T['_' + k] = (b + from) / dur; T[k] = (b + to) / dur; }
    R = { T, dur };
  } else {
    const dur = WEAPONS[id]?.reload || 2.5; R = { T: scheduleReload(RELOAD_TPL[kind], dur / (WEAPONS[id]?.reloadPace || 1), {}), dur };   // (reloadPace: the actions themselves are that much slower too)
    if (['mag', 'hk', 'mg', 'pistol'].includes(kind) && WEAPONS[id]?.type !== 'sniper') R.T._e = R.T.b2;   // (the action is closed: the hand goes straight back)
  }
  cache.set(key, R);
  return R;
}
// s from the start of the reload until the rounds count: the magazine seated (R8: the loader pushed in, machine guns: the feed cover shut over the new belt)
export function insertTime(id) {
  const { T, dur } = reloadTable(id);
  return (T.s1 ?? T.s ?? T.i) * dur;
}
