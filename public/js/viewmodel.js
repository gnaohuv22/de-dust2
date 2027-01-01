// First-person weapon view model: rendered in its own scene on top of the world.
// PBR-lit guns with animated parts: multi-phase reloads with CS:GO timing — the actions are real-time moves
// (grab / yank / drop the mag, reach for the fresh one, slam it in with a jolt, then work the action, every
// time: release the slide / bolt that stayed open or pull it back by hand, flick the charging handle, HK-slap, cycle the bolt or pump) and the holds
// between them take up the weapon's reload time (RELOAD_TPL in shared/reload.js), bolt & pump cycling,
// ejected shells, muzzle light, holster and per-weapon draws (raise, then rack the handle / slide, cycle the bolt,
// pump, toss the grenade, knife flourish: DRAW_TPL in models.js), spring-damper recoil, landing dip, breathing sway and
// grenade pin / throw animations.
// Special cases: Dual Berettas (a pistol in each hand, alternating shots), the R8 revolver
// (cylinder indexing, hammer, swing-out reload) and belt-fed machine guns (feed cover + box reload).
import * as THREE from 'three';
import { gunInstance, gunType, hasGunTemplate, isDual, pbr, mergeStatic, warmGun, DRAW_TPL } from './models.js';
import { reloadTable, scheduleReload, SHELL_IN } from '../shared/reload.js';
import { WEAPONS } from '../shared/weapons.js';
import { MOVE } from '../shared/body.js';
import { gunView } from './guns/index.js';
import { paintGun, disposeSkins } from './skins.js';
import { SPIN, spinTime, spinStep, spinPose, spinDrop, drawSpin, spunDraw, drawCues } from './twirl.js';
import { swing, swingPose, restView, restElbow } from './knifeswing.js';
import { movePose, pickMove, attack, restAt, THROWN } from './knifemoves.js';
import { KNIFE_MODELS } from '../shared/knives.js';
import { MuzzleFlash, flashStyle } from './muzzleflash.js';
import { armHolds, buildArm, dropArms, freeArms, liveArms, warmArms } from './arms.js';

// Per-gun view-model settings live in the gun's own module (guns/<id>.js, `export const view = {...}`); every field is
// optional and the values below are the fallbacks. See GUN_STYLE.md.
//   pos: [x, y, z]       base pose of the gun in the view (replaces the per-class base in update())
//   rot: [rx, ry, rz]    extra rotation added to the pose (for knives it replaces the built-in (0.1, 0.22, -0.12))
//   swing: true          (knife) the resting hold and the attacks are the fitted poses of knifeswing.js
//   hand: {...}          options merged into the right hand's makeArm options (foreRx, foreRy, wrist, roll, r, len)
//   tracks: { inspectKnife }                    knife arm keyframes (TRACKS format) replacing the default
//   inspectSpin: (u, sm) => [aboutX, aboutZ]    knife inspect spin of the blade group (default: a half turn about Z, twice)
//   reload: { rel, rock, lock }                 reload choreography replacing the RELOAD table entry
// userData read from the gun: pivot (Vector3: the knife flips / spins about this point, default the origin),
// carrier + carrierTravel (a part that cycles on every shot, e.g. the bolt slab of an AR), boltFire = 0 (the bolt /
// charging handle does not cycle with the shots), grip.

const SLEEVE = { T: '#5d4c33', CT: '#2a3a52' };
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
// easing between a and b: sm = smoothstep, eo = ease-out (fast start, soft arrival: reaching for something),
// ei = ease-in (slow start, fast end: pulling / slapping), jolt = decaying wobble after an impact
// eio = ease-in-out (a decisive move: accelerate, arrive)
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eo = (a, b, x) => { const t = 1 - clamp01((x - a) / (b - a)); return 1 - t * t * t; };
const ei = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t; };
const sq = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t; };
const eio = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
// mj: minimum-jerk, how a hand travels from rest to rest (no snap in the middle as eio has)
const mj = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t * (10 + t * (6 * t - 15)); };
// knock: one push that dies away (a long gun's reload: a jolt that swings back reads as the gun being lifted again)
const knock = (a, d, x) => { const u = (x - a) / d; return u <= 0 || u >= 1 ? 0 : 6.75 * u * (1 - u) * (1 - u); };
const jolt = (a, d, x) => { if (x < a || x > a + d) return 0; const u = (x - a) / d; return Math.exp(-u * 4) * Math.sin(u * Math.PI * 2.5); };
const pulse = (s, d) => s < 0 || s > d ? 0 : Math.sin(s / d * Math.PI);
const DOWN = new THREE.Vector3(0, -1, 0), MAG_HAND = new THREE.Vector3(-0.01, -0.14, 0.01);
const DUAL_X = 0.2;   // dual pistols: each gun's offset from the centre (holder space)
// How the weapon is carried in view, on top of each gun module's base pose: scale = its size, then per class
// [x, y, z, rx, ry, rz]: up and closer to the eye, muzzle a little down, so the grip and the stock sit high on the screen
export const HOLD = {
  scale: 0.9,
  rifle: [0, 0.055, 0.11, -0.06, 0.02, 0], pistol: [-0.01, 0.055, 0.11, -0.055, 0, 0], mg: [0, 0.05, 0.08, -0.05, 0.02, 0],
  dual: [0, 0.045, 0.08, -0.04, 0, 0], knife: [0, 0.03, 0.05, 0, 0, 0], grenade: [0, 0.03, 0.04, 0, 0, 0], c4: [0, 0.03, 0.04, 0, 0, 0],
};
const HOLSTER = 0.09; // s: the old gun drops out of view before the next one comes up

// Reload choreography per weapon: how the action is worked once the rounds are in (rel), whether the mag
// rocks in from the front (AK pattern) and whether the action stays locked open on an empty mag (lock).
//   rack: slide, knob or charging handle pulled back by hand and let go, whether the magazine ran dry or not (one the
//         gun holds open is taken from where it stands): rackMove, the same move as in the draw
//   hk: handle locked up first, slapped down at the end      bolt: bolt-action cycle      pump: pump racked
const RELOAD = {
  ak47: { rel: 'rack', rock: 1 }, galil: { rel: 'rack', rock: 1 }, sg553: { rel: 'rack', rock: 1 }, famas: { rel: 'rack' }, aug: { rel: 'rack' },
  m4a4: { rel: 'rack' }, m4a1s: { rel: 'rack' }, scar20: { rel: 'rack', lock: 1 },
  mp5sd: { rel: 'hk' }, g3sg1: { rel: 'hk' },
  awp: { rel: 'bolt' }, ssg08: { rel: 'bolt' },
  tec9: { rel: 'rack', lock: 1 }, xm1014: { rel: 'rack', lock: 1 }, mag7: { rel: 'pump' },
};
// Phase times come from the RELOAD_TPL templates in shared/reload.js (actions in real seconds, the holds absorb the
// slack of the weapon's reload time), the simulation counts the rounds by the same table, and
// this.sec (fractions per second) sizes the jolts and snaps in real time too.
// How a long gun moves during its reload: poses [x, y, z, pitch, yaw, roll] (added to the hold) at the keys of the timetable, joined by one
// smooth curve (flow). Measured on CS:GO: the gun never stands still - the muzzle comes up as the hand goes to the magazine, drifts higher
// while the hand is away, dips to meet the fresh magazine, is bumped up as it seats, then turns the handle to the hand. '~' = on the way to that key
const LIFT = {
  mag: [['g', -0.03, 0.026, 0, 0.13, 0.09, -0.3], ['o', -0.048, 0.03, 0.006, 0.17, 0.15, -0.46], ['a', -0.058, 0.056, 0, 0.34, 0.18, -0.5], ['_n', -0.064, 0.064, 0, 0.32, 0.2, -0.58], ['n', -0.058, 0.044, 0.004, 0.22, 0.17, -0.52], ['s', -0.052, 0.062, 0, 0.29, 0.145, -0.46]],
  // a magazine on top (P90): the gun sinks and is held out, so the arm over it does not fill the screen
  top: [['g', 0.03, -0.028, -0.1, -0.03, -0.07, -0.18], ['o', 0.045, -0.066, -0.16, -0.05, -0.1, -0.27], ['a', 0.045, -0.05, -0.165, -0.02, -0.12, -0.3], ['_n', 0.048, -0.036, -0.155, -0.02, -0.11, -0.25], ['n', 0.045, -0.044, -0.15, -0.06, -0.105, -0.27], ['s', 0.043, -0.05, -0.145, -0.08, -0.1, -0.25]],
  hk: [['l0', -0.012, -0.004, 0, 0.03, 0.05, -0.2], ['l1', -0.016, 0.004, 0.016, 0.08, 0.06, -0.24]],   // (first)
  // the action, by who works it: handle on the right (the gun rolls over, the hand reaches across the top), on the left, a catch, a bolt handle, a pump
  // (on the right as on the AK: the gun swings over to the left and rolls on its side, magazine out to the right, so the handle faces up under the hand; the pull
  // lifts the muzzle against it, then everything comes home in one sweep)
  right: [['~b0', -0.07, 0.03, 0, 0.2, 0.17, 0.3], ['b0', -0.09, -0.004, 0, 0.2, 0.2, 1.12], ['b1', -0.08, 0.008, 0.02, 0.29, 0.17, 1.2], ['b2', -0.072, 0.01, 0.014, 0.29, 0.16, 1.02], ['~e', -0.02, 0.002, 0.002, 0.1, 0.05, 0.22]],
  left: [['b0', -0.03, -0.004, 0, 0.2, 0.12, -0.3], ['b1', -0.03, 0.008, 0.035, 0.34, 0.12, -0.34], ['b2', -0.028, 0.01, 0.02, 0.29, 0.11, -0.27]],
  // the HK slap: lower still, the handle is far out in front and the arm goes up to it
  slap: [['b0', -0.01, -0.045, -0.01, 0.03, 0.05, -0.24], ['b1', -0.01, -0.05, 0, 0.02, 0.05, -0.22], ['b2', -0.01, -0.045, -0.004, 0.02, 0.045, -0.18]],
  // on top (MAC-10, FAMAS): the muzzle up and the gun a little to the left, so the handle comes to a hand from below, not from above
  over: [['b0', -0.02, -0.02, -0.07, 0.28, 0.12, 0.2], ['b1', -0.02, 0, -0.045, 0.42, 0.12, 0.24], ['b2', -0.02, 0.005, -0.05, 0.38, 0.12, 0.18]],
  // the AR's T-handle (and the MP7's): the muzzle goes up, the rear comes to the hand, which pulls towards the eye (CS:GO, M4A1-S and M4A4)
  rear: [['b0', -0.05, 0.012, -0.05, 0.4, 0.16, -0.12], ['b1', -0.05, 0.04, -0.03, 0.54, 0.17, -0.1], ['b2', -0.05, 0.044, -0.04, 0.5, 0.17, -0.14]],
  // pistols: up and turned to the left while the magazine drops and the fresh one goes in, then muzzle up for the hand over the slide (the Tec-9's knob)
  pmag: [['g', -0.05, 0.07, 0.02, 0.2, 0.34, -0.2], ['o', -0.07, 0.1, 0.02, 0.3, 0.42, -0.26], ['a', -0.068, 0.098, 0.01, 0.27, 0.4, -0.28], ['_n', -0.068, 0.094, 0.01, 0.25, 0.38, -0.28], ['n', -0.068, 0.088, 0.01, 0.22, 0.35, -0.26], ['s', -0.065, 0.106, 0.008, 0.3, 0.32, -0.2]],
  slide: [['b0', -0.055, 0.05, -0.03, 0.46, 0.14, 0.04], ['b1', -0.055, 0.066, -0.012, 0.64, 0.12, 0.07], ['b2', -0.052, 0.058, -0.024, 0.52, 0.12, 0.05]],
  knob: [['b0', -0.055, 0.045, -0.03, 0.3, 0.2, -0.16], ['b1', -0.055, 0.055, -0.012, 0.42, 0.2, -0.18], ['b2', -0.052, 0.05, -0.024, 0.34, 0.18, -0.14]],
  bolt: [['b0', -0.004, 0.006, 0, 0.05, 0.03, 0.26], ['b1', 0, 0.004, 0.022, 0.09, 0.03, 0.32], ['f', 0, 0, -0.004, 0.03, 0.02, 0.26], ['b2', 0, 0, 0, 0.03, 0.015, 0.2]],
  pump: [['b0', -0.03, 0.02, 0, 0.1, 0.08, -0.2], ['b1', -0.026, 0.02, 0.024, 0.16, 0.08, -0.2], ['b2', -0.018, 0.008, -0.004, 0.05, 0.05, -0.12]],
  mg: [['c0', 0.036, -0.062, 0.016, 0.07, 0.2, 0.22], ['c1', 0.046, -0.084, 0.026, 0.03, 0.28, 0.31], ['out0', 0.046, 0.004, 0.02, 0.12, 0.3, 0.3], ['out1', 0.044, 0.024, 0.018, 0.17, 0.3, 0.25], ['~new0', 0.05, 0.012, 0.022, 0.14, 0.33, 0.34], ['new0', 0.046, 0.016, 0.02, 0.09, 0.3, 0.32], ['seat', 0.044, 0.03, 0.02, 0.14, 0.29, 0.29],
    ['belt', 0.046, -0.06, 0.02, 0.1, 0.29, 0.35], ['s0', 0.046, -0.08, 0.02, 0.11, 0.29, 0.34], ['s1', 0.045, -0.096, 0.024, 0.05, 0.27, 0.32], ['b0', 0.045, -0.1, 0.02, 0.1, 0.17, 0.49], ['b1', 0.045, -0.098, 0.044, 0.13, 0.17, 0.53], ['b2', 0.04, -0.088, 0.02, 0.115, 0.16, 0.46]],
  home: [['e', 0, 0, 0, 0, 0, 0]],
};
// the R8 (after CS:GO's): up to the middle, muzzle up while the empties fall, held so with the open cylinder to the eye, one sweep home
LIFT.r8 = [['l', -0.05, 0.07, 0.02, 0.16, 0.22, -0.18], ['c', -0.062, 0.085, 0.02, 0.26, 0.27, -0.2], ['u', -0.07, 0.1, 0.02, 0.62, 0.3, -0.12], ['d', -0.07, 0.112, 0.02, 0.7, 0.3, -0.1], ['p', -0.07, 0.098, 0.015, 0.48, 0.32, -0.2], ['r', -0.068, 0.088, 0.01, 0.4, 0.3, -0.22],
  ['i', -0.066, 0.1, 0.004, 0.44, 0.3, -0.22], ['c1', -0.064, 0.092, 0.012, 0.36, 0.28, -0.2], ['x', -0.058, 0.086, 0.012, 0.32, 0.22, -0.06], ['~e', -0.024, 0.04, 0.004, 0.13, 0.08, -0.02]];
// the Dual Berettas, each gun on its own, the right one as seen ('two' mirrors the left one's x, ry and rz)
const TWO = {
  R: [['g', -0.035, 0.05, 0.01, 0.42, 0.42, 0.3], ['o', -0.02, 0.066, 0.01, 0.5, 0.42, 0.28], ['_r1', 0, 0.05, 0.01, 0.46, 0.38, 0.22], ['r1', 0.02, -0.36, 0.05, -0.5, 0.1, 0], ['_r2', 0.02, -0.36, 0.05, -0.2, 0.7, 0],
    ['r2', -0.02, -0.055, 0.03, 0.72, 0.36, 0.12], ['m', -0.025, -0.02, 0.03, 0.86, 0.36, 0.14], ['_l1', -0.04, 0.012, 0.03, 0.9, 0.36, 0.14], ['l1', -0.01, 0.045, 0.05, 0.98, 0.42, 0.12], ['l2', -0.01, 0.055, 0.05, 1, 0.42, 0.12], ['s', -0.105, 0.028, 0.04, 0.9, 0.4, 0.16], ['_b1', -0.065, -0.012, 0.03, 0.78, 0.16, 0.04], ['b1', -0.06, -0.012, 0.03, 0.8, 0.15, 0.03], ['~e', -0.025, 0.004, 0.01, 0.3, 0.05, 0]],
  L: [['g', -0.035, 0.05, 0.01, 0.42, 0.42, 0.3], ['o', -0.015, 0.06, 0.01, 0.52, 0.42, 0.28], ['r1', 0, 0.03, 0.02, 0.62, 0.36, 0.26], ['m', 0.005, 0.04, 0.02, 0.68, 0.38, 0.28], ['_l1', 0, 0.034, 0.02, 0.66, 0.36, 0.26], ['l1', 0.02, -0.36, 0.05, -0.5, 0.1, 0], ['_l2', 0.03, -0.34, 0.05, 0, 1, -0.2],
    ['l2', -0.03, 0.035, 0.04, 0.5, 0.75, -0.75], ['s', -0.1, 0.004, 0.03, 0.72, 0.5, -0.45], ['_b1', -0.065, -0.012, 0.03, 0.78, 0.16, 0.02], ['b1', -0.06, -0.012, 0.03, 0.8, 0.15, 0.03], ['~e', -0.025, 0.004, 0.01, 0.3, 0.05, 0]],
  // the draw: the right one sweeps up across the middle, side on, the left one follows from below; apart, turned in, then rolled out level
  drawR: [['_r', -0.15, -0.12, 0.02, -0.1, 1, 0.1], ['r', -0.13, 0.06, 0.02, 0.12, 0.95, 0.12], ['c', -0.09, 0.075, 0.02, 0.55, 0.7, 0.15], ['a', -0.02, 0.035, 0.02, 0.46, 0.62, 0.2], ['t', 0.01, 0.012, 0.015, 0.34, 0.3, -0.12]],
  drawL: [['_r', -0.05, -0.4, 0.02, -0.2, 0.9, 0], ['r', -0.06, -0.34, 0.02, -0.1, 0.95, 0], ['c', -0.05, -0.05, 0.02, 0.1, 0.9, 0.1], ['a', -0.01, 0.02, 0.02, 0.36, 0.66, 0.2], ['t', 0.01, 0.012, 0.015, 0.36, 0.32, -0.1]],
};
LIFT.mgRack = LIFT.mg.filter(p => p[0][0] === 'b');
// how far the hand flies on past the handle it lets go of [right, up, back]; sight: clear of a scope
const FLY = { right: [0.03, 0.025, 0.075], sight: [0.06, -0.02, 0.05], left: [-0.03, 0.025, 0.075], rear: [-0.03, 0.012, 0.055], over: [-0.01, 0.012, 0.03], slide: [-0.012, 0.012, 0.05], knob: [-0.03, 0.015, 0.05], mgRack: [0.03, 0.02, 0.06] };
// how far back the action goes by hand (m): about the real ones' travel, as far as the model has room for it
const TRAVEL = { ak47: 0.12, galil: 0.12, sg553: 0.11, bizon: 0.105, famas: 0.1, aug: 0.1, m4a4: 0.095, m4a1s: 0.095, scar20: 0.1, xm1014: 0.1, mp5sd: 0.075, g3sg1: 0.085, ump45: 0.09, p90: 0.075, mp7: 0.08, mp9: 0.075, mac10: 0.075, negev: 0.13, m249: 0.13, awp: 0.115, ssg08: 0.095, tec9: 0.06, deagle: 0.05 };
// MG feed cover grab point e: on its left edge, about half-way (drawSetup); c = how far open (it turns about the hinge at its front)
const coverAt = (cv, e, c, out) => { const a = 1.15 * c; return out.set(e.x, e.y * Math.cos(a) + e.z * Math.sin(a), e.z * Math.cos(a) - e.y * Math.sin(a)).add(cv.position); };
// handling weight per class: bob / sway amplitude and lag, recoil spring (w = stiffness, z = damping, i = impulse)
// (stiff springs: a sharp kick that is back on target quickly; heavier guns ring a little longer)
const FEEL = {
  pistol: { wt: 0.65, w: 36, z: 0.55, i: 1.0 }, knife: { wt: 0.5, w: 34, z: 0.6, i: 0.6 }, grenade: { wt: 0.55, w: 34, z: 0.6, i: 0.6 }, c4: { wt: 0.8, w: 34, z: 0.6, i: 0.6 },
  smg: { wt: 0.8, w: 32, z: 0.55, i: 0.85 }, rifle: { wt: 1, w: 27, z: 0.6, i: 1 }, shotgun: { wt: 1.1, w: 19, z: 0.6, i: 1.4 },
  sniper: { wt: 1.25, w: 17, z: 0.62, i: 1.3 }, mg: { wt: 1.45, w: 24, z: 0.55, i: 1.0 },
};
const FEEL_ID = { deagle: { i: 1.5, w: 28 }, revolver: { i: 1.6, w: 26 }, awp: { i: 1.5 }, ssg08: { i: 1.2 }, g3sg1: { i: 0.8, w: 24 }, scar20: { i: 0.8, w: 24 }, elite: { i: 0.35 } };

// Draw (deploy) choreography, CS-style: the weapon comes up (DRAW_TPL key r), then the support hand works the action.
// The style is picked per model from where its parts are (setWeapon):
//   side: charging handle on the side, yanked back and let go (AK, Galil, SG 553, Bizon, XM1014, MGs on the right;
//         AUG, UMP-45, P90, SCAR-20 on the left)   top: handle on top (FAMAS under the carry handle, MAC-10 / MP9)
//   rear: AR T-handle pulled straight back (M4A4 / M4A1-S, MP7)   hk: pulled back, flicked up, slapped (MP5-SD, G3SG1)
//   bolt: bolt-action cycle (AWP, SSG 08)   slide: pistol slide racked over the top   knob: TEC-9 bolt knob
//   r8: spun once round the trigger finger (twirl.js)   pump: pump racked   dual: the right one across the middle, then the left, both rolled out into the aim
//   nade: grenade tossed up and caught (pin stays in)   knife: flip / twirl / reverse-grip turn   c4: raise only
// Pistols sound quietly: the hand as it comes up, then the slide (slide, knob), the grip caught after the spin (r8) or the second gun (dual).
// The action clock (dk) spans the weapon's deploy time less the holster, so it ends when the gun may fire; a shot,
// reload, switch, melee, pin pull or plant cuts it short and the pose blends out over DRAW_CUT.
const DRAW_TPL_OF = { side: 'rack', top: 'rack', rear: 'rear', hk: 'hk', bolt: 'bolt', slide: 'pistol', knob: 'pistol', r8: 'r8', pump: 'pump', dual: 'dual', nade: 'nade', knife: 'knife', c4: 'c4', none: 'c4' };
// gun lean while the hand works the action: [x, y, z, rx, ry, rz] (holder space); every other style takes the poses of the reload (LIFT)
const DRAW_LEAN = {
  pump: [0, 0.015, 0, 0.06, 0.04, 0.12],
};
// s from the start of a handling sound to its main hit (a slide, then the stop): the cue starts that much before the part gets there
const CUE_LEAD = { boltback: 0.057, chback: 0.055, boltpull: 0.07, boltpush: 0.068, pumpback: 0.057, pumpfwd: 0.052, magin: 0.044, shell: 0.049, hkslap: 0.014, pistolup: 0.055, pistolback: 0.045 };
// working the action after a shot: [s after it, sound]
const BOLT_CYCLE = [[0.35, 'boltlift'], [0.44, 'boltpull'], [0.65, 'boltpush'], [0.86, 'boltlock']], PUMP_CYCLE = [[0.31, 'pumpback'], [0.51, 'pumpfwd']];
const DRAW_CUT = 0.13;   // s (long enough for the hand to let go of a rear handle ~0.4 m from its home)
const TAU = Math.PI * 2;
const DKEYS = ['bolt', 'boltRot', 'slide', 'pump', 'cyl', 'ham', 'jolt', 'nadeY', 'nadeRx', 'nadeRy', 'nadeRz', 'flipX', 'spinZ', 'bladeY', 'lhRot'];
const zeroDraw = (o) => { for (let n = 0; n < DKEYS.length; n++) o[DKEYS[n]] = 0; for (let i = 0; i < 6; i++) o.pos[i] = o.arm[i] = 0; o.two.fill(0); o.lhOn = false; o.pz = 0; };
// the draw's offset of a part on top of its lock-open / shot offset: the locked-open rest is not added to the rack's travel
const drawOff = (q, rest) => q < 0 ? q : Math.max(0, q - rest);
const drawState =() => { const o = { pos: [0, 0, 0, 0, 0, 0], arm: [0, 0, 0, 0, 0, 0], two: new Array(12).fill(0), lh: new THREE.Vector3(), lhOn: false, pz: 0 }; for (const k of DKEYS) o[k] = 0; return o; };
const wrapA = (a, p) => a - p * Math.round(a / p);   // a symmetric part turned by a looks the same as turned by wrapA(a, period)
const _box = new THREE.Box3(), _box2 = new THREE.Box3();

// keyframed pose offsets: [u, x, y, z, rx, ry, rz], smoothly interpolated
const Z = [0, 0, 0, 0, 0, 0];
const TRACKS = {
  // knife tracks rotate the arm about the elbow in view space (rx raises the hand, ry swings it left,
  // rz rolls the arm counter-clockwise); x/y/z are extra offsets
  // inspect: turn the weapon to show its side, then the other side
  inspect: [[0, ...Z], [0.22, -0.08, 0.05, 0.06, 0.12, -0.8, 0.6], [0.52, -0.08, 0.05, 0.06, 0.12, -0.85, 0.65], [0.72, -0.04, 0.03, 0.03, -0.15, 0.45, -0.5], [0.86, -0.04, 0.03, 0.03, -0.15, 0.45, -0.5], [1, ...Z]],
  // held by nothing but the grip, the arms would stand in front of it like that: a pistol goes up, left side first, then rolls over to its
  // right side; a stock held at its wrist (Nova) turns further round
  inspectPistol: [[0, ...Z], [0.22, -0.05, 0.07, 0.03, 0.5, 0.75, -0.1], [0.48, -0.05, 0.07, 0.03, 0.52, 0.78, -0.13], [0.68, -0.06, 0.06, 0.03, 0.75, 0, 1], [0.84, -0.06, 0.06, 0.03, 0.75, 0, 1], [1, ...Z]],
  inspectStock: [[0, ...Z], [0.24, -0.12, 0.04, 0, 0.3, -1.2, 0.2], [0.52, -0.12, 0.04, 0, 0.32, -1.24, 0.22], [0.74, -0.04, 0.03, 0.03, -0.15, 0.45, -0.5], [0.86, -0.04, 0.03, 0.03, -0.15, 0.45, -0.5], [1, ...Z]],
  // dual pistols: raise both, tilt them inward to look at the sides, then back
  inspectDual: [[0, ...Z], [0.25, 0, 0.06, 0.05, 0.35, 0, 0], [0.55, 0, 0.06, 0.05, 0.35, 0, 0], [0.75, 0, 0.03, 0.03, -0.1, 0, 0], [1, ...Z]],
  // knife inspect: show the blade, flip it over in the hand, show the other face
  // (the blade itself flips over in the fist separately, see update)
  inspectKnife: [[0, ...Z], [0.2, -0.05, 0.04, 0.02, 0.3, 0.35, 0.1], [0.56, -0.05, 0.045, 0.02, 0.32, 0.38, 0.12], [0.72, -0.02, 0.03, 0.01, 0.2, 0.1, -0.1], [0.86, -0.02, 0.03, 0.01, 0.2, 0.1, -0.1], [1, ...Z]],
};
const TRK = [0, 0, 0, 0, 0, 0];
function track(frames, u) {
  let i = 0;
  while (i < frames.length - 2 && u > frames[i + 1][0]) i++;
  const a = frames[i], b = frames[i + 1];
  const t = sm(a[0], b[0], u);
  for (let k = 1; k <= 6; k++) TRK[k - 1] = a[k] + (b[k] - a[k]) * t;
  return TRK;
}

// soft warm "desert sky" environment so metal parts get believable reflections
export function makeEnv(renderer) {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const cols = [], pos = geo.attributes.position;
  const top = new THREE.Color('#cfe0f5'), hor = new THREE.Color('#f1dcb4'), bot = new THREE.Color('#6b5236');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    const c = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.7)) : hor.clone().lerp(bot, Math.pow(-y, 0.4));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.5, 4.5) }));
  sun.position.set(5, 7, 3); s.add(sun);
  const pm = new THREE.PMREMGenerator(renderer);
  const target = pm.fromScene(s, 0.03);   // (freed by ViewModel.dispose)
  pm.dispose();
  s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });   // the temporary sky is no longer needed
  return target;
}

// ------------------------------------------------------------------ hands
// Gloved hand + sleeve. The hand is built in "grip space": the object it holds runs along local Y
// through the origin (index finger at +Y), the palm / back of the hand sits at the back-right of it and
// the fingers curl around the front to the left side, the thumb closes over the left side. The hand
// group is then turned so that grip axis matches the real handle (pistol grip, knife handle, handguard).
// The forearm hangs off the wrist and runs back to (and past) the bottom edge of the screen.
const HAND_MAT = new Map();
function handMats(team) {
  if (!HAND_MAT.has(team)) {
    HAND_MAT.set(team, {
      glove: pbr(team === 'T' ? '#3a332b' : '#2a2c30', 'leather'),
      pad: pbr('#18191b', 'rubber'),
      skin: pbr('#b88a68', 'leather'),
      sleeve: Object.assign(pbr(SLEEVE[team] || SLEEVE.CT, 'cloth').clone(), { side: THREE.DoubleSide }),   // open tube: no hole if the near plane cuts it
      cuff: pbr(team === 'T' ? '#4b3f2c' : '#1f2b3c', 'cloth'),
      watch: pbr('#202224', 'metal'),
    });
  }
  return HAND_MAT.get(team);
}
const HGEO = new Map();
const hgeo = (key, make) => { let g = HGEO.get(key); if (!g) { g = make(); HGEO.set(key, g); } return g; };
// finger segment: capsule lying along X (length l, radius r)
const capX = (l, r) => hgeo(`cap${l},${r}`, () => new THREE.CapsuleGeometry(r, Math.max(0.001, l - 2 * r), 3, 8).rotateZ(Math.PI / 2));
const rbox = (w, h, d) => hgeo(`rb${w},${h},${d}`, () => new THREE.CapsuleGeometry(Math.min(w, d) / 2, Math.max(0.001, h - Math.min(w, d)), 3, 10).scale(w / Math.min(w, d), 1, d / Math.min(w, d)));

// o: { left, axis: 'y' | 'z', r (grip radius), tilt (grip rake, rad), roll (turn about the grip axis),
//      wrist: [x, y, z] (forearm attachment, arm space), foreRx / foreRy (forearm direction), len }
function makeArm(team, o = {}) {
  const real = buildArm(team, o); if (real) return real;   // the skinned arms (arms.js); below: the simple hand it falls back to
  const M = handMats(team), left = !!o.left, r = o.r ?? 0.026;
  const g = new THREE.Group();
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); parent.add(q); return q; };
  const hand = new THREE.Group(); g.add(hand); g.userData.hand = hand;
  if (left) hand.scale.x = -1;
  if (o.axis === 'z') hand.rotation.set(-Math.PI / 2, 0, o.roll ?? 0, 'ZYX');   // grip axis forward (-Z)
  else hand.rotation.set(o.tilt ?? 0, o.roll ?? 0, 0);
  // a point on the wrap circle (angle a: 0 = right side, 90 = front, 180 = left side, -90 = back)
  const P = (a, rr) => [rr * Math.cos(a * Math.PI / 180), -rr * Math.sin(a * Math.PI / 180)];
  const seg = (a, y, l, rad, m = M.glove) => { const [x, z] = P(a, r + rad * 0.9); return add(capX(l, rad), m, x, y, z, 0, (a + 90) * Math.PI / 180, 0, hand); };
  // palm + back of the hand: a rounded slab over the back-right of the grip
  const [px, pz] = P(-40, r + 0.009);
  add(rbox(0.02, 0.082, 0.056), M.glove, px, -0.004, pz, 0, (-40 + 90) * Math.PI / 180, 0, hand);
  // knuckle armour on the back of the hand (CS gloves) and the heel of the hand below
  const [kx, kz] = P(18, r + 0.019);
  add(rbox(0.009, 0.07, 0.022), M.pad, kx, 0.002, kz, 0, (20 + 90) * Math.PI / 180, 0, hand);
  // four fingers, index on top; three segments each wrapping around the front of the grip
  const fy = [0.031, 0.011, -0.009, -0.028], fs = [1, 1.04, 0.96, 0.82];
  for (let i = 0; i < 4; i++) {
    const s = fs[i], rad = 0.0088 * (i === 3 ? 0.9 : 1);
    seg(42, fy[i], 0.03 * s, rad);
    seg(98, fy[i], 0.026 * s, rad * 0.95);
    seg(150, fy[i] - 0.001, 0.022 * s, rad * 0.9);
  }
  // thumb: from the heel of the palm across the back, then along the left side, tip forward
  const [tx, tz] = P(-125, r + 0.012);
  add(capX(0.036, 0.011), M.glove, tx, 0.03, tz, 0, (-125 + 90) * Math.PI / 180, 0, hand);
  add(capX(0.04, 0.0095), M.glove, -(r + 0.008), 0.034, -0.012, 0, Math.PI / 2 + 0.15, -0.25, hand);
  // wrist & forearm
  const fore = new THREE.Group();
  fore.position.set(...(o.wrist || [0.006, -0.02, 0.042]));
  fore.rotation.set(o.foreRx ?? 0.75, o.foreRy ?? (left ? 0.5 : -0.12), 0, 'YXZ');
  g.add(fore); g.userData.fore = fore;
  const len = o.len ?? 0.62;
  add(hgeo('wr', () => new THREE.CylinderGeometry(0.03, 0.033, 0.06, 14)), M.glove, 0, 0, 0.02, Math.PI / 2, 0, 0, fore);       // glove cuff
  add(hgeo('wr2', () => new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14)), M.pad, 0, 0, 0.045, Math.PI / 2, 0, 0, fore);      // cuff strap
  add(hgeo('arm' + len, () => new THREE.CylinderGeometry(0.041, 0.052, len, 14, 1, true)), M.sleeve, 0, 0, 0.07 + len / 2, Math.PI / 2, 0, 0, fore);
  add(hgeo('sc', () => new THREE.CylinderGeometry(0.043, 0.043, 0.035, 14)), M.cuff, 0, 0, 0.075, Math.PI / 2, 0, 0, fore);       // rolled sleeve cuff
  for (const [dz, ry] of [[0.17, 0.3], [0.27, -0.4]]) add(hgeo('fold', () => new THREE.TorusGeometry(0.045, 0.006, 6, 14, Math.PI * 1.2)), M.sleeve, 0, 0, dz, 0, ry, 0.4, fore);   // folds
  mergeStatic(hand); mergeStatic(fore);   // ~30 parts -> one draw call per material
  return g;
}

// a 12-gauge shell / a revolver's speed loader with its rounds (r: the radius they sit on), lying along the bore, the base towards the camera
const LOADS = {};
function loadIn(r = 0) {
  let g = LOADS[r]; if (g) return g.clone();
  g = LOADS[r] = new THREE.Group(); const brass = pbr(0xc09a4a, 'brass'), tube = (r0, r1, l, x, y, z, m, n = 14) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, n).rotateX(Math.PI / 2), m); c.position.set(x, y, z); g.add(c); };
  if (!r) { tube(0.0092, 0.0092, 0.046, 0, 0, -0.012, pbr(0x8e1f1a, 'plastic')); tube(0.0095, 0.0095, 0.013, 0, 0, 0.0175, brass); tube(0.0105, 0.0105, 0.002, 0, 0, 0.025, brass); return g.clone(); }
  tube(r + 0.005, r + 0.005, 0.012, 0, 0, 0.004, pbr(0x1c1c1e, 'polymer'), 20); tube(0.0065, 0.0065, 0.019, 0, 0, 0.0185, pbr(0x26272a, 'polymer'), 16);   // the body and the knob it is held by
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, x = Math.cos(a) * r, y = Math.sin(a) * r; tube(0.0046, 0.0046, 0.026, x, y, -0.015, brass, 10); tube(0.0022, 0.0045, 0.01, x, y, -0.033, pbr(0x9a6a4a, 'metal'), 10); }
  return g.clone();
}
export class ViewModel {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
    try { this.envTarget = makeEnv(renderer); this.scene.environment = this.envTarget.texture; } catch { /* no PMREM support */ }
    this.scene.add(new THREE.HemisphereLight('#fff6e6', '#8a7458', 0.9));
    const d = new THREE.DirectionalLight('#fff3dc', 2.2); d.position.set(1, 2, 1.2); this.scene.add(d);
    this.muzzleLight = new THREE.PointLight('#ffb060', 0, 2.5, 2); this.scene.add(this.muzzleLight);
    this.holder = new THREE.Group();
    this.holder.scale.setScalar(HOLD.scale);
    this.scene.add(this.holder); warmArms(this);
    this.id = null; this.team = 'CT'; this.gun = null; this.pending = null; this.holsterT = -1;
    this.view = {}; this.tracks = TRACKS;   // the gun module's view settings and the knife keyframes in use (setWeapon)
    // recoil: a spring-damper (kick = displacement, kickV = velocity), per-weapon stiffness / impulse (FEEL)
    this.kick = 0; this.kickV = 0; this.kickRoll = 0; this.feel = FEEL.rifle;
    this.drawT = 1; this.deploy = 0.5; this.swayX = 0; this.swayY = 0; this.bob = 0; this.melee = null; this.inspT = -1; this.inspDur = 2.2;
    this.shotT = 9; this.rk = -1; this.lastRk = -1; this.rkEmpty = true; this.lockK = 0; this.air = 0; this.wasGround = true; this.breath = 0;
    this.landY = 0; this.landV = 0; this.crK = 0;              // landing dip spring, crouch blend
    this.camPitch = 0; this.camRoll = 0;                        // subtle main-camera dip / roll (read by game.js after update)
    this.primed = false; this.throwT = 9; this.onSound = null;
    this.shotStamp = 0; this.lastShotEject = 0; this.lastPumpEject = 0; this.ejectAt = -1; this.ejectType = 'rifle'; this.ejectGun = null;
    // dual pistols: per-gun shot clock & kick; revolver: chamber index & hammer cocking clock
    this.dual = false; this.gun2 = null; this.shotT2 = 9; this.kick1 = 0; this.kick2 = 0; this.nextLeft = false; this.fireGun = null;
    this.cylIdx = 0; this.cylFrom = 0; this.cockT = 9; this.cockDur = 0.24; this.cockMode = false; this.hamCocked = false;
    this.flash = new MuzzleFlash(true); this.flash2 = new MuzzleFlash(true);   // flash2: the left Beretta's
    this.holder.add(this.flash, this.flash2);   // (in the scene from the start, for the warm-up draw)
    this.debris = []; this.pool = [];   // ejected shells & dropped mags; spent shell meshes are reused
    this.shellGeo = { rifle: new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), pistol: new THREE.CylinderGeometry(0.0048, 0.0048, 0.018, 8), shell: new THREE.CylinderGeometry(0.009, 0.009, 0.04, 8) };
    this.brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 1, roughness: 0.3 });
    this.hull = new THREE.MeshStandardMaterial({ color: '#b02a22', metalness: 0.2, roughness: 0.5 });
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.eul = new THREE.Euler();
    // reload pose scratch (no per-frame allocation): hand target, hold point, two spares, part offsets
    this.tL = new THREE.Vector3(); this.tH = new THREE.Vector3(); this.tA = new THREE.Vector3(); this.tB = new THREE.Vector3();
    this.P = { tilt: 0, roll: 0, drop: 0, magOut: 0, magRock: 0, magVis: true, lh: null, lhRot: 0, bolt: 0, boltRot: 0, slide: 0, pump: 0, lock: 0, jolt: 0, pos: false, posA: [0, 0, 0, 0, 0, 0], cover: 0, beltVis: true, crane: 0, cylSpin: 0 };
    this.foreHome = new THREE.Vector3(); this.R = { rel: 'none', rock: false, lock: false };
    this.setTable('', 1);
    this.D = [0, 1].map(() => ({ p: [0, 0, 0, 0, 0, 0], magOut: 0, magVis: true, slide: 0 }));   // dual reload pose per gun
    // draw: action clock dk (0..1 over drawDur), phase table DT (DRAW_TPL), live pose DS, the pose frozen when the
    // draw was cut short DC (fades over DRAW_CUT from cutT = 0), their mix DQ (read by update)
    this.dk = 1; this.lastDk = 1; this.drawDur = 0.5; this.raiseSec = 0.3; this.DT = scheduleReload(DRAW_TPL.c4, 0.5, {});
    this.drawStyle = 'none'; this.act = 'none'; this.racks = false; this.dTravel = 0.06; this.dGrab = new THREE.Vector3();
    this.cutT = 9; this.drawW = 0; this.drawLive = false; this.drawFull = false;
    this.drawJit = 1; this.drawSign = 1;
    this.DS = drawState(); this.DC = drawState(); this.DQ = drawState();
    const carry = () => ({ on: false, t: 9, a: null, b: 0, v: new Float64Array(8), base: new Float64Array(8), last: new Float64Array(8), off: new Float64Array(8) });
    this.cPose = carry(); this.cArm = carry();
  }
  // Pose offsets that start and stop with the game's state (reload, plant, pin out; attack, inspect): when one is cut short, the gun goes on
  // from where it was and the difference fades out. c.v = the pose with them (changed in place), c.base = the pose without them
  carryOver(c, cut, dt) {
    const fade = (t) => t < 0.6 ? (1 + t * 20) * Math.exp(-t * 20) : 0, f = fade(c.t);
    if (!c.on) c.t = 9; else if (cut) c.t = 0; else c.t += dt;
    const g = fade(c.t); cut = cut && c.on; c.on = true;
    for (let i = 0; i < 8; i++) { const d = c.v[i] - c.base[i]; if (cut) c.off[i] = c.off[i] * f + c.last[i] - d; c.last[i] = d; if (g) c.v[i] += c.off[i] * g; }
    return c.v;
  }
  // frees the GPU memory of everything this renderer drew in first person (the shared models, their textures and the arms): the next match
  // has a renderer of its own and uploads them again
  dispose() {
    disposeSkins(); freeArms(this); this.flash.dispose(); this.flash2.dispose(); this.envTarget?.dispose(); for (const g of Object.values(LOADS)) g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    for (const id of [...Object.keys(WEAPONS), ...KNIFE_MODELS]) for (const hq of [true, false]) if (hasGunTemplate(id, hq)) warmGun(id, hq).traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { for (const n in m) if (m[n] && m[n].isTexture) m[n].dispose(); m.dispose(); } } });
  }

  // animation family: pistol, mag (rifles & SMGs), sniper, shotgun, mg, knife, grenade, c4
  kind(W) {
    const t = (W && W.type) || gunType(this.id);
    if (!t) return 'none';
    if (t === 'rifle' || t === 'smg') return 'mag';
    return t;
  }

  // Weapon switch: the gun in hand drops out of view first (HOLSTER s), then the new one is built and
  // drawn (it comes up from below with a roll over the weapon's deploy time). Called every frame.
  paint(finish) { this.finish = finish; paintGun(this.gun, finish); if (this.gun2) paintGun(this.gun2, finish); }
  setWeapon(id, team, pickup = false, finish = '') {   // finish: shared/skins.js
    if (!pickup && this.id && this.view?.moves?.throw && this.id !== id && this.throwT < 0.5) {
      if (this.throwT < THROWN) return;   // the arm is still on its way through the picture
      this.holsterT = HOLSTER;            // the hand is empty: nothing to put away
    }
    if (!pickup && this.id === id && this.team === team) {
      // switched back before the holster finished: come back up from where the gun got to
      // (the sim restarts the deploy, so the action is worked again from where the raise got to)
      if (finish !== this.finish) this.paint(finish);
      if (this.pending) {
        this.drawT = Math.min(this.drawT, 1 - eo(0, HOLSTER, this.holsterT)); this.pending = null; this.holsterT = -1;
        if (this.drawFull) this.dk = this.lastDk = this.DT.r * this.drawT;
      }
      return;
    }
    if (!pickup && this.gun && this.id && this.holsterT < 0) { this.pending = { id, team }; this.holsterT = 0; if (SPIN[this.id]) this.inspT = -1; return; }   // (a finger spin would hide the way down)
    if (!pickup && this.holsterT >= 0 && this.holsterT < HOLSTER) { this.pending = { id, team }; return; }   // still lowering: retarget
    this.pending = null; this.holsterT = -1;
    // a rebuild without a real switch (new spectate target: vm.id was cleared) only raises the weapon; a spawn (fullDraw) draws it
    const fresh = this.id == null && !this.fullDraw; this.fullDraw = false;
    this.id = id; this.team = team; this.cPose.on = this.cArm.on = false;
    // merged arm geometry is unique per build: free the old one (the gun's is shared with its cached template: kept)
    this.holder.traverse(o => { if (o.isMesh && o.geometry.userData.merged && !o.geometry.userData.cached) o.geometry.dispose(); });
    dropArms(this); this.holder.clear();
    const W = WEAPONS[id];
    const k = this.kind(W);
    const gun = gunInstance(id, true);
    this.view = gunView(id) || {}; if (this.view.swing) this.view = { ...this.view, ...restView(HOLD.knife) }; else if (this.view.moves) this.view = { ...this.view, ...restAt(this.view.moves, HOLD[this.kind(W)]) }; this.km = null; this.inspMove = this.drawMove = null; this.tracks = this.view.tracks ? Object.assign({}, TRACKS, this.view.tracks) : TRACKS;
    this.gun = gun; this.fireGun = gun;
    gun.updateMatrixWorld(true);   // not parented yet: world space is gun space (draw grab points below)
    this.holder.add(gun);
    this.dual = k === 'pistol' && isDual(id);
    this.gun2 = null; this.lh2 = null;
    // right hand: wrapped around the pistol grip / knife handle
    const rp = this.rightHand(k, gun.userData);
    this.rh = makeArm(team, Object.assign(rp.o, { hold: k === 'knife' || k === 'grenade' || k === 'c4' ? k : 'gun', gun, id, pos: rp.pos, rx: rp.rx }));
    this.rh.position.copy(rp.pos); this.rh.rotation.x = rp.rx || 0;
    this.rhHome = { pos: rp.pos.clone(), rx: rp.rx || 0 }; this.tw = null; this.tws = null; this.twoHome = null; this.ks = null;
    gun.add(this.rh);
    this.foreHome.copy(gun.userData.fore);
    // knife: slashes / stabs / inspect turn the arm about the elbow, so the forearm stays planted at
    // the screen edge while the hand and blade move (the pivot is a point down the forearm)
    if (k === 'knife') {
      const f = this.rh.userData.fore;
      this.elbow = new THREE.Vector3(0, 0, 0.3).applyEuler(f.rotation).add(f.position).add(this.rh.position);
      if (this.view.swing) this.elbow = restElbow(f.position.clone().add(this.rh.position));
    }
    if (this.dual) {
      // one pistol per hand, side by side; the left hand mirrors the right one
      gun.position.set(DUAL_X, 0, 0); gun.rotation.y = 0.05;
      const g2 = gunInstance(id, true);
      g2.position.set(-DUAL_X, 0, 0); g2.rotation.y = -0.05;
      const lp = this.rightHand(k, g2.userData, true);
      const lh2 = makeArm(team, Object.assign(lp.o, { hold: 'gun', gun: g2, id, pos: lp.pos })); lh2.position.copy(lp.pos); g2.add(lh2); this.lh2 = lh2;
      this.holder.add(g2);
      this.gun2 = g2; this.lh = null; this.shell = null;
      this.gunHome = [gun.position.clone(), g2.position.clone()];
    } else {
      // support hand: cupping the right hand (pistols), around the handguard / pump (long guns)
      let lo;
      if (k === 'pistol') {
        this.foreHome.copy(this.rh.position).add(new THREE.Vector3(-0.006, -0.026, 0.004));
        lo = { left: true, r: rp.o.r + 0.022, tilt: (rp.o.tilt || 0) - 0.1, wrist: [-0.01, -0.03, 0.05], foreRx: 0.85, foreRy: -0.55 };
      } else if (k === 'mag' || k === 'sniper' || k === 'shotgun' || k === 'mg') {
        this.foreHome.y += 0.012;   // centred on the handguard
        lo = { left: true, axis: 'z', roll: Math.PI / 2 - 0.25, r: 0.03, wrist: [-0.03, -0.035, 0.045], foreRx: 0.62, foreRy: -0.42 };
      } else lo = { left: true, r: 0.03, wrist: [-0.01, -0.03, 0.05], foreRx: 0.8, foreRy: -0.5 };
      this.lh = makeArm(team, Object.assign(lo, { hold: k === 'pistol' ? 'support' : lo.axis ? 'fore' : k, gun, id, pos: this.foreHome }));
      this.lh.visible = k !== 'knife';
      gun.add(this.lh);
      this.lh.position.copy(this.foreHome);
      this.shell = null;   // what the loading hand holds (armHolds: between thumb and index finger): a shell, the speed loader's rounds
      if (this.lh.userData.arm && (gun.userData.crane || (k === 'shotgun' && !gun.userData.mag))) { this.shell = loadIn(gun.userData.crane ? gun.userData.chambers || 0.0145 : 0); this.shell.visible = false; this.lh.add(this.shell); }
    }
    this.paint(finish);
    gun.add(this.flash);
    this.flash.position.copy(gun.userData.muzzle.position);
    if (this.gun2) { this.gun2.add(this.flash2); this.flash2.position.copy(this.gun2.userData.muzzle.position); }
    const ud = gun.userData, type = (W && W.type) || k;
    this.magHome = ud.mag ? ud.mag.userData.home : this.foreHome; this.magHand = ud.magHand || MAG_HAND; this.magDirV = ud.magDir || DOWN;
    const R = this.view.reload || RELOAD[id] || (k === 'pistol' && ud.slide ? { rel: 'rack', lock: 1 } : k === 'mag' || (k === 'sniper' && ud.semi) ? { rel: 'rack' } : k === 'sniper' ? { rel: 'bolt' } : { rel: 'none' });
    this.R = { rel: R.rel, rock: !!R.rock, lock: !!R.lock };
    this.setTable(id, (W && W.mag) || 1);
    this.feel = Object.assign({}, FEEL[type] || FEEL.rifle, FEEL_ID[id]);
    this.drawSetup(k, ud, R, W, type);
    armHolds(this, k);
    this.shotT = 9; this.shotT2 = 9; this.kick1 = 0; this.kick2 = 0; this.nextLeft = false; this.ejectAt = -1;
    this.rk = -1; this.lastRk = -1; this.throwT = 9; this.primed = this.throwLow = false; this.pinT = 0; this.melee = null; this.inspT = -1;
    this.hamWas = false; this.cockMode = false; this.hamCocked = false; this.lockK = 0;
    this.kick = 0; this.kickV = 0; this.kickRoll = 0; this.flash.stop(); this.flash2.stop(); this.muzzleLight.intensity = 0;   // no recoil / flash left over from the previous gun
    this.cylIdx = 0; this.cylFrom = 0; this.cylShown = 0; this.cockT = 9;
    this.deploy = (W && W.deploy) || 0.5;
    this.beginDraw(pickup || !fresh);
    this.drawPickup = pickup;
  }
  // the reload's phase table (fractions of it), its length, fractions per second; n: the shells to load, one by one
  setTable(id, n) { const { T, dur } = reloadTable(id, n); this.TE = T; this.rkDur = dur; this.rkN = n; this.sec = 1 / dur; }
  // draw style, phase table and the support-hand grab point for this model (once per build)
  drawSetup(k, ud, R, W, type) {
    let ds = 'none';
    const bh = ud.bolt ? ud.bolt.userData.home : null, G = this.dGrab;
    if (k === 'knife' || k === 'c4') ds = k;
    else if (k === 'grenade') ds = 'nade';
    else if (this.dual) ds = 'dual';
    else if (ud.crane) ds = 'r8';
    else if (k === 'pistol') ds = ud.slide ? 'slide' : bh ? 'knob' : 'none';
    else if (k === 'sniper' && !ud.semi) ds = bh ? 'bolt' : 'none';
    else if (ud.pump) ds = 'pump';
    else if (bh) ds = R.rel === 'hk' ? 'hk' : Math.abs(bh.x) > 0.01 ? 'side' : bh.z > -0.02 ? 'rear' : 'top';
    this.drawStyle = ds;
    this.spun = ds === 'r8' || k === 'pistol' && spunDraw(this.id) && !!this.rh?.userData.arm;   // drawn with a turn round the trigger finger (twirl.js), not racked
    // how the hand works it, in the draw and at the end of a reload (LIFT, FLY)
    this.racks = ds === 'side' || ds === 'top' || ds === 'rear' || ds === 'slide' || ds === 'knob';
    this.act = k === 'mg' ? 'mgRack' : ds === 'side' ? (bh.x > 0 ? 'right' : 'left') : ds === 'top' ? 'over' : ds === 'hk' ? 'slap' : ds;
    this.rackHigh = this.act === 'over';
    this.dTravel = TRAVEL[this.id] || (ds === 'slide' ? 0.044 : 0.08);
    this.pumpD = this.id === 'sawedoff' ? 0.078 : 0.085;   // (its fore-end has only 8 cm to go)
    // where the support hand takes hold (gun space): beside / above the handle, the rear of the slide, the cylinder
    if (ds === 'side') G.copy(bh).add(this.v.set(bh.x < 0 ? -0.02 : 0.02, 0, 0.02));
    else if (ds === 'top') G.copy(bh).add(this.v.set(-0.012, 0.028, 0.02));
    else if (ds === 'rear') G.copy(bh).add(this.v.set(-0.012, 0.03, 0.03));
    else if (ds === 'hk') G.copy(bh).add(this.v.set(-0.02, 0, 0.02));
    else if (ds === 'bolt') G.copy(bh).add(this.v.set(0.06, 0, 0.02));
    else if (ds === 'knob') G.copy(bh).add(this.v.set(-0.015, 0, 0.03));
    else if (ds === 'slide') {
      // (matrixWorld is still gun space here: set before the gun was parented, see setWeapon)
      _box.makeEmpty();
      ud.slide.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _box.union(_box2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
      G.set(ud.slide.userData.home.x - 0.004, _box.max.y + 0.012, _box.max.z - 0.012);
    }
    else G.copy(this.foreHome);
    this.coverE = (this.coverE || new THREE.Vector3()).set(-0.03, 0.022, 0.14);
    if (ud.cover) { _box.makeEmpty(); ud.cover.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); _box.union(_box2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }); this.coverE.x = _box.min.x; this.coverE.z = (_box.max.z - ud.cover.position.z) * 0.38; }
    // the action runs over the deploy time less the holster (the draw starts that much after the sim's switch);
    // a knife's flourish may run past its short deploy (a slash cuts it); the knives of knifemoves.js: as long as the draw picked in beginDraw
    this.drawDur = Math.max(0.25, ((W && W.deploy) || 0.5) - HOLSTER, this.spun || ds === 'knife' && !this.view.moves ? drawSpin(this.id) : ds === 'dual' ? 0.8 : 0);   // (these two run on past the moment they may fire, too: a shot cuts them)
    this.DT = scheduleReload(DRAW_TPL[this.spun ? 'r8' : DRAW_TPL_OF[ds]], this.drawDur, {});
    if (!this.spun && (this.racks || ds === 'hk')) this.DT._e = this.DT.b2;   // (it has let go: the hand goes straight home)
    this.raiseSec = Math.max(0.09, this.DT.r * this.drawDur);
  }
  // start a draw: the raise always, the action (dk) only on a real switch
  beginDraw(full) {
    this.drawT = 0; this.dk = this.lastDk = full ? 0 : 1; this.drawFull = !!full; this.justBuilt = true;
    this.drawPickup = false;
    this.cutT = 9; this.drawLive = false;
    zeroDraw(this.DS);   // (a cut before the first drawPose must not freeze the previous draw's leftover pose)
    this.drawJit = 0.85 + Math.random() * 0.3; this.drawSign = Math.random() < 0.5 ? -1 : 1;
    if (this.view.moves) { this.drawMove = pickMove(this, 'draw'); this.drawDur = this.drawMove.dur; }
  }
  // cut the draw short: freeze its current pose (DS) into DC, folded in with a cut still fading, and blend it out
  cutDraw() {
    if (this.dk >= 1) return;
    const S = this.DS, C = this.DC, w = this.cutT < DRAW_CUT ? 1 - sm(0, DRAW_CUT, this.cutT) : 0;
    for (let n = 0; n < DKEYS.length; n++) { const key = DKEYS[n]; C[key] = S[key] + C[key] * w; }
    for (let i = 0; i < 6; i++) { C.pos[i] = S.pos[i] + C.pos[i] * w; C.arm[i] = S.arm[i] + C.arm[i] * w; }
    for (let i = 0; i < 12; i++) C.two[i] = S.two[i] + C.two[i] * w;
    // spun parts fade back the short way (a full turn looks the same as none)
    C.flipX = wrapA(C.flipX, TAU); C.spinZ = wrapA(C.spinZ, TAU); C.nadeRy = wrapA(C.nadeRy, TAU); C.cyl = wrapA(C.cyl, Math.PI / 4);
    C.pz = S.pz;
    if (S.lhOn) { if (C.lhOn && w > 0) { this.tA.copy(C.lh); C.lh.copy(S.lh).lerp(this.tA, w); } else C.lh.copy(S.lh); C.lhOn = true; }
    else if (!(C.lhOn && w > 0)) C.lhOn = false;
    this.cutT = 0; this.dk = 1;
  }
  dcross(at, name) { at -= (0.01 + (CUE_LEAD[name] || 0)) / this.drawDur; if (this.lastDk < at && this.dk >= at) this.sound(name); }
  // The action pulled back by hand: the one move that ends a reload and makes a draw (in CS:GO the draw of the AK or the M4 is the end of
  // its reload). From `from` to the handle (null: the hand comes up on it), a deep pull that lets go at full speed, so the hand flies on
  // past, then home in one sweep. rest: how far back the action stands already. Returns how far back it is now; L: the hand
  rackMove(k, T, sec, from, rest, L) {
    const B = this.tB.copy(this.dGrab), tr = this.dTravel, go = rest + (tr - rest) * sq(T._b1, T.b1, k), w = eo(T.b1, T.b1 + 0.17 * sec, k), f = FLY[this.act === 'right' && WEAPONS[this.id].sight ? 'sight' : this.act];
    B.z += go; if (w > 0 && f) { B.x += f[0] * w; B.y += f[1] * w; B.z += f[2] * w; }
    if (k < T.b0 && from) L.copy(from).lerp(B, mj(T._b0, T.b0, k)); else if (k < T._e) L.copy(B); else L.copy(B).lerp(this.foreHome, mj(T._e, T.e, k));
    return go - tr * ei(T._b2, T.b2, k);
  }
  // support hand during a draw: home -> grab point (a small arc over the gun) -> riding the handle (hz back, hy up,
  // hx sideways) -> home again
  handPath(k, B, hz, hy, hx, ax, ay) {
    const T = this.DT, L = this.DS.lh, fh = this.foreHome;
    this.DS.lhOn = true;
    if (k < T._b0) L.copy(fh);
    else if (k < T.b0) { const u = eio(T._b0, T.b0, k), s = Math.sin(u * Math.PI); L.copy(fh).lerp(B, u); L.x += ax * s; L.y += ay * s; }
    else if (k < T._e) { L.copy(B); L.x += hx; L.y += hy; L.z += hz; }
    else { const u = eio(T._e, T.e, k), s = Math.sin(u * Math.PI); L.copy(B); L.x += hx; L.y += hy; L.z += hz; L.lerp(fh, u); L.x += ax * s; L.y += ay * 0.7 * s; }
  }
  // the draw pose at action progress k (0..1): writes this.DS (no allocation), plays the cues as k passes them
  drawPose(k) {
    const D = this.DS, T = this.DT, sec = 1 / this.drawDur, ds = this.spun ? 'r8' : this.drawStyle, racks = this.racks && !this.spun, B = this.dGrab, J = this.drawJit, k0 = this.kind(WEAPONS[this.id]);
    zeroDraw(D);
    const lean = DRAW_LEAN[ds];
    if (lean) {
      const inAt = T.b0 !== undefined ? T.b0 : T._b1, w = sm(T.r * 0.6, inAt, k) * (1 - sm(T._e, T.e, k));
      for (let i = 0; i < 6; i++) D.pos[i] = lean[i] * w;
    }
    if (racks || ds === 'hk' || ds === 'bolt') this.flow(k, 'draw' + this.act, T, D.pos, (this.drawKeys ||= {})[this.act] ||= LIFT[this.act].filter(p => p[0] !== '~b0'), LIFT.home);
    if (k0 === 'pistol') this.dcross(0.095 * sec, 'pistolup');
    if (racks) {
      D.lhOn = true; const z = this.rackMove(k, T, sec, null, 0, D.lh);
      if (ds === 'slide') D.slide = z; else D.bolt = z;
      D.jolt = 0.35 * knock(T.b2 - 0.01 * sec, 0.14 * sec, k);
      const pistol = k0 === 'pistol'; this.dcross(T.b1, pistol ? 'pistolback' : 'chback'); this.dcross(T.b2, pistol ? 'pistolfwd' : 'chfwd');
    } else if (ds === 'hk') {
      // HK: back and flicked up into the notch, a beat, then slapped down so it flies forward
      const pull = sq(T._b1, T.b1, k), slap = eo(T._b2, T.b2, k), L = D.lh.copy(B); D.lhOn = true;
      D.bolt = this.dTravel * (pull - slap); D.jolt = 0.4 * knock(T.b2, 0.16 * sec, k);
      L.z += this.dTravel * pull; L.y += 0.02 * pull - 0.03 * slap; if (k > T._e) L.lerp(this.foreHome, mj(T._e, T.e, k));
      this.dcross(T.b1, 'chback'); this.dcross(T.b2, 'hkslap');
    } else if (ds === 'bolt') {
      // bolt action: lift, pull back, shove home, lock down, the hand riding the handle
      const lift = ei(T._u, T.u, k) - ei(T._b2, T.b2, k), back = ei(T._b1, T.b1, k) - ei(T._f, T.f, k);
      D.boltRot = lift; D.bolt = this.dTravel * back;
      D.jolt = 0.4 * knock(T.b1, 0.14 * sec, k) + 0.4 * knock(T.f, 0.14 * sec, k);
      this.handPath(k, B, D.bolt, 0.035 * lift, -0.02 * lift, 0.02, 0.04);
      this.dcross(T.b0, 'grab'); this.dcross(T.u, 'boltlift'); this.dcross(T.b1, 'boltpull');
      this.dcross(T.f, 'boltpush'); this.dcross(T.b2, 'boltlock');
    } else if (ds === 'r8') {
      // (the R8 and the Desert Eagle spin round the trigger finger: twirl.js)
      this.dcross((this.id === 'deagle' ? 0.475 : 0.54) * sec, 'pistolcatch');
    } else if (ds === 'pump') {
      // pump racked hard, the support hand riding it; the gun rocks back with the pull
      D.pump = this.pumpD * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k));
      D.jolt = 0.5 * jolt(T.b1, 0.1 * sec, k) + 0.7 * jolt(T.b2, 0.12 * sec, k);
      D.pos[2] += 0.17 * D.pump; D.pos[3] += 0.6 * D.pump;
      D.lhOn = true; D.lh.copy(this.foreHome); D.lh.z += D.pump;
      this.dcross(T.b1, 'pumpback'); this.dcross(T.b2, 'pumpfwd');
    } else if (ds === 'dual') {
      this.dcross(0.275 * sec, 'pistolup'); this.twoFlow(k, 'drawR', T, D.two, 0); this.twoFlow(k, 'drawL', T, D.two, 6);
    } else if (ds === 'nade' && !this.view.moves) {
      // a small flick tosses it up out of the palm (one turn so the markings show), it drops back and the fingers
      // close on the spoon (the pin stays in: it is pulled when the grenade is primed)
      const up = eo(T._t, T.t, k) - ei(T._c, T.c, k), su = clamp01((k - T._t) / (T.c - T._t));
      D.nadeY = 0.065 * J * up;
      D.nadeRy = TAU * sm(0, 1, su) * this.drawSign;
      D.nadeRx = 0.3 * Math.sin(Math.PI * su);
      D.nadeRz = 0.15 * jolt(T.c, 0.22 * sec, k);
      D.jolt = 0.8 * jolt(T.c, 0.14 * sec, k);
      D.pos[3] = 0.1 * pulse(k - (T._t - 0.08 * sec), 0.12 * sec);
      this.dcross(T._t, 'nadetoss'); this.dcross(T.c, this.id === 'molotov' ? 'nadecatchglass' : 'nadecatch');
    } else if (ds === 'knife' || ds === 'nade') {
      // (the moves: keyed, in knifemoves.js, or round the finger ring, in twirl.js)
      for (const [at, name] of (this.view.moves ? this.drawMove.cues : drawCues(this.id)) || []) this.dcross(at / this.drawDur, name);
    }
  }
  // mix of the live draw pose and a cut one still fading (DQ; this.drawW = weight of the cut pose)
  mixDraw() {
    const Q = this.DQ, S = this.DS, C = this.DC, a = this.drawLive ? 1 : 0, b = this.cutT < DRAW_CUT ? 1 - sm(0, DRAW_CUT, this.cutT) : 0;
    this.drawW = C.lhOn ? b : 0;
    for (let n = 0; n < DKEYS.length; n++) { const key = DKEYS[n]; Q[key] = S[key] * a + C[key] * b; }
    for (let i = 0; i < 6; i++) { Q.pos[i] = S.pos[i] * a + C.pos[i] * b; Q.arm[i] = S.arm[i] * a + C.arm[i] * b; }
    for (let i = 0; i < 12; i++) Q.two[i] = S.two[i] * a + C.two[i] * b;
    Q.pz = a ? S.pz : C.pz;
    return Q;
  }
  // a pending switch is applied at once (a shot event for the new gun must not animate the old one)
  flushSwitch() {
    const p = this.pending;
    this.pending = null;
    if (!p) { this.holsterT = -1; return; }
    this.holsterT = HOLSTER;   // past the "start a holster" / "still lowering" checks: build now
    this.setWeapon(p.id, p.team);
  }

  // where the shooting hand goes on this model: position (gun space), arm rotation and makeArm options
  rightHand(k, ud, left = false) {
    if (k === 'knife' && !ud.grip) {
      // fist around the handle: index finger behind the guard, back of the hand up and to the right,
      // fingers curled underneath, forearm continuing back and down from the pinky side
      return { pos: new THREE.Vector3(0, 0, 0.042), o: { left, axis: 'z', roll: 0.45, r: 0.014, wrist: [0.012, -0.008, 0.048], foreRx: 0.55, foreRy: 0.32 } };
    }
    // (a knife whose module sets userData.grip, like the karambit, is held like a pistol grip: the code below)
    if (k === 'grenade') return { pos: new THREE.Vector3(0.006, -0.06, 0.02), rx: 0.35, o: { left, r: 0.03, tilt: -0.1, wrist: [0.008, -0.035, 0.035] } };
    const gr = ud.grip;
    if (!gr) return { pos: new THREE.Vector3(0, -0.055, 0.04), o: { left, r: 0.024, tilt: -0.25 } };
    // hand centred on the grip axis, index finger just under the trigger guard
    const ax = new THREE.Vector3(0, Math.cos(gr.rx), Math.sin(gr.rx));
    const pos = new THREE.Vector3(0, gr.y, gr.z).addScaledVector(ax, gr.h / 2 - 0.042);
    const r = Math.max(gr.w, gr.d) * 0.43;
    const wrist = new THREE.Vector3(0.008, -0.032, r + 0.012).applyEuler(new THREE.Euler(gr.rx, 0, 0));
    return { pos, o: Object.assign({ left, r, tilt: gr.rx, wrist: wrist.toArray(), foreRx: 0.72, foreRy: left ? 0.12 : -0.12 }, this.view.hand) };
  }

  // e (optional): the 'shot' event; e.lh picks the Dual Berettas hand, e.m === 'fan' for R8 fanning
  fire(e) {
    // a late event of the gun already switched away from (LAN / a slow sim) must not cut the new gun's draw
    if (e && e.w && e.w !== (this.pending ? this.pending.id : this.id)) return;
    this.flushSwitch();
    this.cutDraw();   // fired before the draw finished (CS: the shot cuts the rack short)
    const W = WEAPONS[this.id], k = this.kind(W);
    let gun = this.gun, left = false;
    if (this.dual && this.gun2) {
      left = e && e.lh !== undefined ? !!e.lh : this.nextLeft;
      this.nextLeft = !left;
      gun = left ? this.gun2 : this.gun;
      if (left) { this.shotT2 = 0; this.kick2 = 1; } else { this.shotT = 0; this.kick1 = 1; }
    } else this.shotT = 0;
    if (!gun) return;
    this.fireGun = gun;
    const ud = gun.userData;
    // recoil impulse into the spring (fanning the R8 and burst shots hit a bit softer, snipers hardest)
    this.kickV += this.feel.i * (e && e.m === 'fan' ? 0.7 : 1) * this.feel.w * 1.6;   // peak displacement ~0.8 * i
    this.kickRoll = (Math.random() - 0.5) * 2;
    spinDrop(this);
    this.shotStamp++; this.inspT = -1;   // per-shot effects (sniper/pump ejection) fire once per stamp
    const st = flashStyle(this.id), fl = left ? this.flash2 : this.flash, p = fl.fire(st);
    this.muzzleLight.position.set(0, 0.02, -st.r * 0.5); fl.localToWorld(this.muzzleLight.position);   // in the fire, just ahead of the muzzle
    this.muzzleLight.intensity = 1.8 * st.light * p;
    this.hamCocked = true;
    if (ud.cyl) {
      // revolver: the next chamber comes round (already there if the hammer was cocked first)
      this.cylFrom = this.cylShown || 0;
      this.cylIdx += 1;
      return;
    }
    // the case leaves the port as the action opens, a moment after the shot (never later than the next shot)
    if (k === 'mag' || k === 'mg' || k === 'pistol' || (k === 'sniper' && ud.semi) || (k === 'shotgun' && !ud.pump)) {
      if (this.ejectAt >= 0) this.ejectShell(this.ejectType, this.ejectGun);   // the previous one is still pending: flush it
      this.ejectType = k === 'pistol' ? 'pistol' : k === 'shotgun' ? 'shell' : 'rifle'; this.ejectGun = gun;
      this.ejectAt = Math.min(0.035, ((W && W.rof) || 0.1) * 0.3);
    }
  }
  // R8: the hammer is being pulled back (sim 'hammer' event); the cylinder turns while it cocks
  hammer(dur) {
    if (!this.gun || !this.gun.userData.cyl) return;
    this.cockMode = true; this.cockT = 0;
    const R = WEAPONS[this.id] && WEAPONS[this.id].revolver;
    this.cockDur = dur || (R && R.hammer) || 0.24;
  }

  // the grenade leaves the hand (low: lobbed with the right mouse button)
  throw(low = false) { this.throwT = 0; this.primed = false; this.throwLow = !!low; this.inspT = -1; if (this.view?.moves) { this.cutDraw(); this.drawT = 1; } }
  knife(heavy, combo) {
    if (WEAPONS[this.pending ? this.pending.id : this.id]?.type !== 'knife') return;   // (late, see fire)
    this.flushSwitch();
    this.inspT = -1; this.cutDraw();
    // light attacks alternate forehand (right to left) / backhand (left to right) for a karambit (view.altSlash);
    // the chain restarts with the forehand after a pause. Other knives keep the sim's combo flag.
    let back = combo;
    if ((this.view.altSlash || this.view.moves) && !heavy) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      back = now - (this.lastSlashAt ?? -9) < 1.2 ? !this.lastBack : false;
      this.lastSlashAt = now; this.lastBack = back;
    }
    const name = heavy ? 'stab' : back ? 'slashL' : 'slashR';
    this.melee = this.view.moves ? attack(this, name) : swing(this, name);
  }
  knifeImpact() { this.kickV += 0.6 * this.feel.w * 1.6; this.kickRoll = (Math.random() - 0.5); }
  // a finger-spin inspect (twirl.js); a pair of pistols and the guns that stay in the fist have it only with the real hands, not with the plain fallback ones
  spins() { return !!SPIN[this.id] && !((this.dual || SPIN[this.id].hold) && !this.rh.userData.arm); }
  inspect() {
    if (this.primed || this.throwT < 0.5) return;
    if (this.drawT < 1 || this.dk < 1 || this.rk >= 0 || this.melee) return;
    if (this.shotT < 1.1 && (this.boltHand || this.gun?.userData.pump)) return;   // (the bolt or the pump is still being worked)
    if (this.spins() && this.inspT >= 0) return;   // it runs to its end (the key held keeps a finger spin going)
    if (this.view.moves) { if (this.inspT >= 0) return; this.inspMove = pickMove(this, 'inspect'); }
    this.inspT = 0; this.inspDur = this.view.moves ? this.inspMove.dur : this.spins() ? spinTime(this.id) : 2.2; this.spinFresh = true;
  }

  // scope: 'in' = the gun is hidden behind a scope / sight: a point just below the lens, so that a tracer comes in from its edge;
  // 'out' = this very shot puts the gun back in view (bolt action): fov = the view it is about to be drawn in
  muzzleWorld(cam, out, scope = '', fov = cam.fov) {
    // approximate: project the view-model muzzle into world space using the main camera
    const gun = this.fireGun || this.gun;
    if (!gun) return out.copy(cam.position);
    const p = gun.userData.muzzle.getWorldPosition(this.v);
    // the gun is drawn with a narrower view than the world: spread the point out so that a tracer starts at the muzzle one sees
    const h = Math.tan(fov * Math.PI / 360), k = scope === 'in' ? -p.z * h * 1.1 / Math.max(0.01, Math.abs(p.y)) : h / Math.tan(this.camera.fov * Math.PI / 360); p.x *= k; p.y *= k;
    return out.copy(p).applyMatrix4(cam.matrixWorld);
  }

  shellMesh(type) {
    const geo = this.shellGeo[type], mat = type === 'shell' ? this.hull : this.brass;
    const m = this.pool.pop() || new THREE.Mesh(geo, mat);
    m.geometry = geo; m.material = mat;
    return m;
  }
  ejectShell(type, gun = this.gun) {
    this.ejectAt = -1;
    if (!gun || !gun.userData.eject) return;
    const ej = gun.userData.eject;
    ej.getWorldPosition(this.v);
    const m = this.shellMesh(type);
    m.position.copy(this.v);
    m.rotation.set(Math.random() * 3, 0, Math.PI / 2);
    this.scene.add(m);
    this.debris.push({ m, vx: 0.9 + Math.random() * 0.7, vy: 0.9 + Math.random() * 0.6, vz: 0.15 + Math.random() * 0.3, spin: 20 + Math.random() * 15, life: 0.7, pool: true });
  }
  // revolver reload: the empties fall out of the open cylinder
  dumpShells() {
    const c = this.gun && this.gun.userData.cyl;
    if (!c) return;
    c.getWorldPosition(this.v);
    for (let i = 0; i < 8; i++) {
      const m = this.shellMesh('pistol');
      const a = i / 8 * Math.PI * 2;
      m.position.set(this.v.x + Math.cos(a) * 0.015, this.v.y + Math.sin(a) * 0.015, this.v.z + 0.02);
      m.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0, 0);
      this.scene.add(m);
      this.debris.push({ m, vx: (Math.random() - 0.5) * 0.3, vy: -0.3 - Math.random() * 0.4, vz: 0.2 + Math.random() * 0.3, spin: 3 + Math.random() * 6, life: 0.8, pool: true });
    }
  }

  dropMag(gun = this.gun) {
    const mag = gun && gun.userData.mag;
    if (!mag) return;
    const c = mag.clone(true);
    mag.updateWorldMatrix(true, false);
    mag.matrixWorld.decompose(this.v, this.q, this.s);
    c.position.copy(this.v); c.quaternion.copy(this.q); c.scale.copy(this.s);
    this.scene.add(c);
    const dir = gun.userData.magDir;
    const d = { m: c, vx: -0.15, vy: -0.4, vz: 0.15, spin: 4, life: 0.8, pool: false };
    if (dir) {
      // mags that come out sideways / upwards (P90, Bizon, MG boxes) get tossed along their way out
      const w = this.v.copy(dir).transformDirection(gun.matrixWorld);
      d.vx += w.x * 0.6; d.vy += w.y * 0.6 + (dir.y > 0 ? 0.6 : 0); d.vz += w.z * 0.6; d.vx -= dir.y > 0 ? 0.4 : 0;
    }
    this.debris.push(d);
  }

  sound(name) { if (this.onSound) this.onSound(name, this.id); }
  // the sounds of working the action by hand after a shot (s: time since it), each once
  cycleSounds(s, list) {
    if (s > 1.2) { this.cycleShot = this.shotStamp; this.cycleAt = list.length; return; }
    if (this.cycleShot !== this.shotStamp) { this.cycleShot = this.shotStamp; this.cycleAt = s < list[0][0] ? 0 : list.length; }
    while (this.cycleAt < list.length && s >= list[this.cycleAt][0]) this.sound(list[this.cycleAt++][1]);
  }

  // left-hand target & part offsets for a reload at progress k (0..1). Writes this.P (no allocation).
  // Timing: T[key] = the moment an action ends, T['_' + key] = its start (see RELOAD_TPL in shared/reload.js); every
  // action is a real-time move — ease-out reaches, ease-in yanks / slams, a jolt on the hit — and the holds
  // between them are real pauses, so nothing drifts along slowly.
  reloadPose(kind, k, ud) {
    const P = this.P, sec = this.sec;
    P.tilt = P.roll = P.lift = P.drop = P.magOut = P.magRock = P.lhRot = P.bolt = P.boltRot = P.slide = P.pump = P.lock = P.jolt = P.cover = P.crane = P.cylSpin = 0;
    P.magVis = true; P.beltVis = true; P.pos = false; P.lh = null; P.shell = false;
    const L = this.tL, A = this.tA, B = this.tB, H = this.tH, fh = this.foreHome;
    if (kind === 'pistol' && ud.crane) {
      // R8: up to the middle, the cylinder out, muzzle up for the empties, the speed loader from the pouch, shut with the hand, home
      const T = this.TE;
      P.lift = eo(0, T.l, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
      P.pos = true; this.flow(k, 'r8', T, P.posA, LIFT.r8, LIFT.home);
      P.crane = ei(T._c, T.c, k) - ei(T._x, T.x, k);
      P.cylSpin = eo(T.x, T.x + 0.15 * sec, k) * Math.PI * 0.75;        // spins as it snaps shut
      P.jolt = jolt(T.x, 0.12 * sec, k) + 0.4 * jolt(T.c, 0.1 * sec, k) + 0.5 * jolt(T.i, 0.1 * sec, k);
      const a = 1.3 * P.crane, cy = ud.cyl.position, side = A.set(cy.x * Math.cos(a) - cy.y * Math.sin(a), cy.x * Math.sin(a) + cy.y * Math.cos(a), cy.z).add(ud.crane.position);   // the cylinder's middle, wherever the crane has it
      const rear = B.copy(side); rear.z += 0.06 - 0.03 * ei(T._i, T.i, k);   // (the loader is pushed in over _i..i)
      if (k < T.l) L.copy(fh).lerp(side, eo(0, T.l, k));
      else if (k < T._p) L.copy(side);
      else if (k < T.p) { H.set(-0.12, -0.25, 0.08); L.copy(side).lerp(H, eio(T._p, T.p, k)); }
      else if (k < T.r) { H.set(-0.12, -0.25, 0.08); L.copy(H).lerp(rear, eo(T._r, T.r, k)); }
      else if (k < T._c1) L.copy(rear);
      else if (k < T.x) L.copy(rear).lerp(side, eio(T._c1, T.c1, k));
      else L.copy(side).lerp(fh, eio(T._e, T.e, k));
      P.lh = L; P.shell = k > (T._p + T.p) / 2 && k < T.i;
      this.cross(k, T.c, 'magout'); this.cross(k, T._d + 0.02 * sec, 'dump'); this.cross(k, T.i, 'magin'); this.cross(k, T.x, 'boltfwd');
    } else if (kind === 'mag' || kind === 'pistol' || kind === 'sniper' || (kind === 'shotgun' && ud.mag)) {
      this.magFlow(kind, k, ud);
    } else if (kind === 'shotgun') {
      // tube loader: shells go in one by one through the port (dip to the belt, push, a beat), then
      // the pump is racked / the XM1014's bolt is dropped (rounds were left: pulled back and let go)
      const T = this.TE, open = this.rkEmpty && !ud.pump;
      P.roll = eo(0, T.a, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k)); P.tilt = P.roll * 0.5;
      if (open) P.lock = 1;   // XM1014: bolt held open until it is released at the end
      const port = ud.port ? A.fromArray(ud.port) : A.set(0, -0.05, -0.08);
      const n = this.rkN, a = T.a, b = T.b, seg = (b - a) / n;
      const belt = B.set(port.x - 0.05, port.y - 0.17, port.z + 0.05);
      if (k < a) L.copy(fh).lerp(belt, eio(0, a, k));
      else if (k < b) {
        // each shell: a quick dip to the belt (ease-out), a fast push up into the port (ease-in), a settle beat
        const i = Math.floor((k - a) / seg), f = (k - a) / seg - i;
        const dip = f < 0.4 ? i ? eio(0, 0.4, f) : 1 : 1 - eio(0.4, 0.74, f), push = f < 0.74 ? 0 : eo(0.74, 0.84, f) * (1 - eio(0.9, 1, f));
        L.copy(port).lerp(belt, dip); L.y += 0.012 * push - 0.012; L.z -= 0.022 * push; P.shell = f > 0.36 && f < 0.82;
        P.jolt += 0.4 * jolt(a + seg * (i + 0.8), 0.1 * sec, k);
        this.cross(k, a + seg * (i + SHELL_IN), 'shell');
      }
      P.lhRot = 0.4 * sm(a - 0.08 * sec, a, k) * (1 - sm(b, b + 0.1 * sec, k));
      if (ud.pump) {
        // back on the pump, then rack it with the hand riding along: a hard pull, a hard shove
        P.pump = this.pumpD * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k)); P.jolt += 0.5 * jolt(T.b1, 0.1 * sec, k) + 0.6 * jolt(T.b2, 0.12 * sec, k); this.cross(k, T.b1, 'pumpback'); this.cross(k, T.b2, 'pumpfwd');
        if (k >= b) { L.copy(port).lerp(fh, eio(T._b0, T.b0, k)); L.z += P.pump; }
      } else {
        // XM1014: the charging handle, from where it stands
        if (k >= b) { const z = this.rackMove(k, T, sec, A.copy(port), open ? 0.05 : 0, L); if (k >= T._b1) { P.lock = 0; P.bolt = z; } }
        const off = 1 - mj(T._b0, T.b0, k); P.roll *= off; P.tilt *= off; this.flow(k, 'tube', T, P.posA, LIFT.right, LIFT.home); P.pos = true;
        P.jolt += 0.3 * knock(T.b2 - 0.01 * sec, 0.14 * sec, k); this.cross(k, T.b1, 'boltback'); this.cross(k, T.b2, 'boltfwd');
      }
      P.lh = L;
    } else if (kind === 'mg') {
      // belt-fed: flip the feed cover open, swap the box, lay the belt, slam the cover, charge
      const T = this.TE;
      this.flow(k, 'mg', T, P.posA, LIFT.mg, LIFT.home); P.pos = true;
      P.cover = ei(T._c1, T.c1, k) - ei(T._s1, T.s1, k);
      P.beltVis = k < T._out1 + 0.03 * sec || k > T.belt;
      P.jolt = 0.8 * knock(T.seat, 0.2 * sec, k) + 0.4 * knock(T.c1, 0.16 * sec, k) + 0.6 * knock(T.s1, 0.18 * sec, k) + 0.2 * knock(T.b2, 0.16 * sec, k);
      P.drop = jolt(T.out1, 0.22 * sec, k);
      let handOut;
      if (k < T.out1) handOut = P.magOut = 0.18 * sq(T._out1, T.out1, k);
      else if (k < T.new0) { P.magVis = false; handOut = 0.18 + 0.04 * sm(T.out1, T.new0, k); }
      else handOut = P.magOut = 0.22 * (1 - ei(T._seat, T.seat, k));
      const box = this.hold(handOut, H), hc = sq(T._c1, T.c1, k) - sq(T._s1, T.s1 + 0.04 * sec, k);   // (the hand on the cover: not as abrupt at the end as the cover itself)
      const cv = ud.cover || ud.mag, ce = this.coverE;
      if (k < T.c0) L.copy(fh).lerp(coverAt(cv, ce, 0, A), mj(0, T.c0, k));
      else if (k < T._out0) coverAt(cv, ce, hc, L);
      else if (k < T.out0) L.copy(coverAt(cv, ce, 1, A)).lerp(box, mj(T._out0, T.out0, k));
      else if (k < T.out1) L.copy(box);
      else if (k < T.new0) {
        // down to the pouch with the empty box, back up with the fresh one
        this.hold(0, A); A.x -= 0.05; A.y -= 0.3; A.z += 0.05;
        const mid = (T._new0 + T.new0) / 2, h = mid - T.out1, t = clamp01((k - T.out1) / h), v = Math.min(0.36 / (T.out1 - T._out1) * h, 0.6);
        L.copy(box).lerp(A, t * t * (3 - 2 * t) - mj(mid, T.new0, k)).addScaledVector(this.magDirV, v * t * (1 - t) * (1 - t));   // (the pull carries on into the swing)
      }
      else if (k < T._belt) L.copy(box);
      else if (k < T.belt) L.copy(box).lerp(A.set(-0.05, 0.05, -0.13), mj(T._belt, T.belt, k));
      else if (k < T.s0) L.copy(A.set(-0.05, 0.05, -0.13)).lerp(coverAt(cv, ce, 1, B), mj(T._s0, T.s0, k));
      else if (k < T._b0) coverAt(cv, ce, hc, L);
      else {
        P.bolt = this.rackMove(k, T, sec, coverAt(cv, ce, 0, A), 0, L);
      }
      P.lh = L;
      this.cross(k, T.c1, 'boltback'); this.cross(k, T._out1 + 0.05 * sec, 'magout'); this.cross(k, T.out1, 'dropmag');
      this.cross(k, T.seat, 'magin'); this.cross(k, T.belt, 'shell'); this.cross(k, T.s1, 'boltfwd');
      this.cross(k, T.b1, 'boltback'); this.cross(k, T.b2, 'boltfwd');
    }
    return P;
  }
  // the gun's pose at k on the curve through `poses` (cubic, the speed carried through every key; at rest at both ends)
  flow(k, name, T, out, ...poses) {
    let F = (this.flowK ||= {})[name];
    if (!F || F.T !== T) {
      const at = (q) => q[0] === '~' ? (T['_' + q.slice(1)] + T[q.slice(1)]) / 2 : T[q];
      const P = poses.flat().map(p => [at(p[0]), ...p.slice(1)]), K = [...(name.startsWith('draw') && P[0][0] === 0 ? [] : [[0, 0, 0, 0, 0, 0, 0]]), ...P, [1, 0, 0, 0, 0, 0, 0]].filter((p, i, a) => !i || p[0] > a[i - 1][0] + 1e-4);
      const V = K.map((p, i) => p.map((v, j) => {
        if (!j || !i || i === K.length - 1) return 0;
        const a = (v - K[i - 1][j]) / (p[0] - K[i - 1][0]), b = (K[i + 1][j] - v) / (K[i + 1][0] - p[0]);
        return a * b <= 0 ? 0 : 3 * a * b / (a + b + Math.sign(a) * Math.max(Math.abs(a), Math.abs(b)));   // (no overshoot between keys)
      }));
      F = this.flowK[name] = { T, K, V };
    }
    const { K, V } = F, o = out; let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], t = clamp01((k - K[i][0]) / h), t2 = t * t, t3 = t2 * t;
    for (let j = 1; j < 7; j++) o[j - 1] = (2 * t3 - 3 * t2 + 1) * K[i][j] + (t3 - 2 * t2 + t) * h * V[i][j] + (3 * t2 - 2 * t3) * K[i + 1][j] + (t3 - t2) * h * V[i + 1][j];
  }
  // one of the Dual Berettas on its curve (TWO), into out[at ..]: the left one's keys are those of a right hand
  twoFlow(k, name, T, out, at) {
    const o = this.two6 ||= [0, 0, 0, 0, 0, 0], s = name.endsWith('L') ? -1 : 1; this.flow(k, name, T, o, TWO[name]);
    out[at] = s * o[0]; out[at + 1] = o[1]; out[at + 2] = o[2]; out[at + 3] = o[3]; out[at + 4] = s * o[4]; out[at + 5] = s * o[5];
  }
  // Box-magazine reload (pistols, rifles, SMGs, snipers, MAG-7): grab the mag (the gun tilts and rolls toward
  // the hand), a short grasp, yank it out (the gun bobs as the weight leaves) and drop it, hand to the pouch,
  // the fresh mag comes up fast and slams home (jolt), then the action is worked.
  // support-hand point on the magazine, d along the removal direction from the seated position
  hold(d, out) { return out.copy(this.magHome).add(this.magHand).addScaledVector(this.magDirV, d); }
  magFlow(kind, k, ud) {
    const P = this.P, R = this.R, sec = this.sec, L = this.tL, A = this.tA, B = this.tB, H = this.tH, fh = this.foreHome;
    const empty = this.rkEmpty, rel = R.rel, T = this.TE, pis = kind === 'pistol', hk = rel === 'hk' && !!ud.bolt;
    const lift = eo(0, T.g + 0.08 * sec, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
    const onTop = this.magDirV.y > 0.3, act = rel === 'none' ? 'none' : this.act;
    P.lift = lift * (1 - mj(T.s, T.e, k));
    this.flow(k, act + hk + onTop, T, P.posA, hk ? LIFT.hk : [], pis ? LIFT.pmag : onTop ? LIFT.top : LIFT.mag, LIFT[act] || [], LIFT.home); P.pos = true;
    if (empty && R.lock) P.lock = 1;   // the action stayed open on the last shot; released below
    // HK pattern: before touching the mag the handle is yanked up / back and locked (it stays there)
    let lockedUp = 0;
    if (hk) {
      lockedUp = sq(T._l1, T.l1, k);
      if (k < T.b1) P.bolt = this.dTravel * lockedUp;
    }
    // --- the magazine
    const magOut = 0.16;
    if (k < T.o) { P.magOut = magOut * (pis ? ei : sq)(T._o, T.o, k); P.magRock = R.rock ? 0.3 * sm(T._o, T._o + (T.o - T._o) * 0.5, k) : 0; }
    else if (k < T._n) { P.magVis = false; P.magOut = magOut; }
    else if (k < T._s) { P.magOut = 0.025; P.magRock = R.rock ? 0.3 : 0; }
    else { const seat = (pis ? ei : sq)(T._s, T.s, k); P.magOut = 0.025 * (1 - seat); P.magRock = R.rock ? 0.3 * (1 - seat) : 0; }
    P.drop = jolt(T.o, 0.22 * sec, k) * (pis ? 0.5 : 1);                            // the weight leaves: the gun bobs up and rolls
    P.jolt = 0.8 * knock(T.s, 0.2 * sec, k);          // the slam: it snaps back down
    // --- the support hand
    this.hold(P.magOut - 0.03, H);                               // riding the mag
    const pouch = this.hold(0, A); pouch.x -= this.magDirV.y > 0.3 ? 0.16 : 0.04; pouch.y -= 0.3; pouch.z += 0.03;   // belt pouch: below, off the screen
    if (hk && k < T.g) {
      // to the handle, yank it up and lock it, then down to the mag
      B.copy(ud.bolt ? ud.bolt.userData.home : fh); B.x -= 0.02; B.z += 0.02;
      if (k < T.l0) L.copy(fh).lerp(B, mj(0, T.l0, k));
      else if (k < T._g) { L.copy(B); L.z += P.bolt; L.y += 0.02 * lockedUp; }
      else { B.z += P.bolt; B.y += 0.02; L.copy(B).lerp(H, mj(T._g, T.g, k)); }
    } else if (pis && k < T.a) L.copy(fh).lerp(pouch, mj(T.g * 0.3, T.a, k));   // (a pistol's magazine drops by itself: the hand goes straight to the pouch)
    else if (k < T.g) L.copy(fh).lerp(H, mj(0, T.g, k));
    else if (k < T.o) L.copy(H);
    else if (k < T.a) {
      {   // the yank carries on into the swing down to the pouch: no stop where the magazine leaves the well
        const h = T.a - T.o, t = (k - T.o) / h, v = Math.min(2 * magOut / (T.o - T._o) * h, onTop ? 0.12 : 0.45);
        L.copy(H).lerp(pouch, t * t * (3 - 2 * t)).addScaledVector(this.magDirV, v * t * (1 - t) * (1 - t));
      }
    } else if (k < T.n) L.copy(pouch).lerp(H, mj(T._n, T.n, k));
    else if (k < T.s) L.copy(H);
    else if (rel === 'none') L.copy(H).lerp(fh, mj(T._e, T.e, k));
    else if (rel === 'hk') {
      // one slap on the handle that was locked up at the start: it flies home, the hand goes on past below it
      const rl = 1 - eo(T.b1, T.b1 + 0.04 * sec, k); if (k >= T.b1) P.bolt = this.dTravel * rl;
      B.copy(this.dGrab); B.z += P.bolt; B.y += 0.02 * rl; P.jolt += 0.6 * knock(T.b1, 0.16 * sec, k);
      if (k < T.b0) L.copy(H).lerp(B, mj(T._b0, T.b0, k)); else if (k < T._e) L.copy(B); else L.copy(B).lerp(fh, mj(T._e, T.e, k));
      this.cross(k, T.b1, 'boltrelease');
    } else if (rel === 'rack') {
      const z = this.rackMove(k, T, sec, H, empty && R.lock ? ud.slide ? 0.03 : pis ? 0.035 : 0.05 : 0, L);
      if (k >= T._b1) { P.lock = 0; if (ud.slide) P.slide = z; else P.bolt = z; }
      P.jolt += 0.35 * knock(T.b2 - 0.01 * sec, 0.14 * sec, k);
      if (pis) this.cross(k, T.b2, 'sliderelease'); else { this.cross(k, T.b1, 'boltback'); this.cross(k, T.b2, 'boltfwd'); }
    } else if (rel === 'bolt') {
      // bolt action: lift the handle, pull the bolt back, shove it home, lock it down — four snaps with a
      // beat between them; the hand rides the handle
      const lift2 = ei(T._u, T.u, k) - ei(T._b2, T.b2, k);
      const back = ei(T._b1, T.b1, k) - ei(T._f, T.f, k);
      P.boltRot = lift2; P.bolt = this.dTravel * back;
      P.jolt += 0.4 * knock(T.b1, 0.14 * sec, k) + 0.4 * knock(T.f, 0.14 * sec, k);
      B.copy(ud.bolt ? ud.bolt.userData.home : fh); B.x += 0.06; B.z += 0.02;
      if (k < T.b0) L.copy(H).lerp(B, mj(T._b0, T.b0, k));
      else if (k < T._e) { L.copy(B); L.z += P.bolt; L.y += 0.035 * lift2; L.x -= 0.02 * lift2; }
      else L.copy(B).lerp(fh, mj(T._e, T.e, k));
      this.cross(k, T.b1, 'boltback'); this.cross(k, T.f, 'boltfwd');
    } else if (rel === 'pump') {
      // MAG-7: back on the pump, rack it hard
      P.pump = this.pumpD * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k)); P.jolt += 0.4 * knock(T.b1, 0.14 * sec, k) + 0.4 * knock(T.b2, 0.14 * sec, k);
      if (k < T.b0) L.copy(H).lerp(fh, mj(T._b0, T.b0, k)); else { L.copy(fh); L.z += P.pump; }
      this.cross(k, T.b1, 'pumpback'); this.cross(k, T.b2, 'pumpfwd');
    }
    P.lh = L;
    // the mag hand turns to present the fresh mag to the well (a wrist twist on the rock-in mags)
    P.lhRot = 0.25 * sm(T._n, T.n, k) * (1 - sm(T._s, T.s, k)) + (R.rock ? 1.2 * P.magRock : 0);
    if (hk) this.cross(k, T.l1, 'boltback');
    this.cross(k, T.g, 'magrelease'); this.cross(k, T.o - 0.05 * sec, 'magout'); this.cross(k, T.o, 'dropmag');
    this.cross(k, T.s, 'magin');
  }
  // Dual Berettas reload, per gun (i = 0 right, 1 left), after CS:GO's: both come up and drop their empties, then one after the other goes
  // down out of view and comes back up with a fresh magazine that is pushed home, both slides snap forward together and both settle
  dualPose(k, i) {
    const T = this.TE, sec = this.sec, D = this.D[i], p = D.p, o = T.o + i * 0.06 * sec, up0 = i ? T._l2 : T._r2, up1 = i ? T.l2 : T.r2, s0 = i ? T._s : T._m, s1 = i ? T.s : T.m;
    this.twoFlow(k, i ? 'L' : 'R', T, p, 0);
    const seat = jolt(s1 - 0.01 * sec, 0.22 * sec, k), snap = jolt(T.b1, 0.24 * sec, k), drop = jolt(o, 0.22 * sec, k);
    p[1] += 0.012 * seat + 0.008 * snap + 0.006 * drop; p[3] += 0.07 * seat + 0.08 * snap + 0.03 * drop;
    D.magVis = k < o || k >= up0;
    D.magOut = k < o ? 0.12 * ei(T._o, o, k) : 0.095 - 0.025 * eio(up0, up1, k) - 0.07 * ei(s0, s1, k);
    D.slide = 0.03 * (this.rkEmpty ? 1 : ei(T.b1 - 0.16 * sec, T.b1 - 0.05 * sec, k)) * (1 - eo(T.b1, T.b1 + 0.04 * sec, k));   // open until the release (rounds were left: flicked back first)
    return D;
  }
  cross(k, at, name, gun) {
    if (name !== 'dropmag' && name !== 'dump') at -= (0.01 + (CUE_LEAD[name] || 0)) * this.sec;
    if (!(this.lastRk < at && k >= at)) return;
    if (name === 'dropmag') this.dropMag(gun);
    else if (name === 'dump') this.dumpShells();
    else this.sound(name);
  }

  // one spring-damper step (x, v) with stiffness w, damping ratio z; substepped so big frames stay stable
  spring(o, xk, vk, w, z, dt) {
    let x = o[xk], v = o[vk], t = Math.min(dt, 0.1);
    while (t > 0) {
      const h = Math.min(t, 1 / 240); t -= h;
      v += (-w * w * x - 2 * z * w * v) * h; x += v * h;
    }
    o[xk] = x; o[vk] = v;
  }

  update(dt, st) {
    // st: {moveSpeed, mouseDX, mouseDY, reload (0..1 or -1), empty (mag ran dry), planting, crouch, aspect, onGround, primed, hammer (R8 hammer being pulled)}
    this.camera.aspect = st.aspect; this.camera.updateProjectionMatrix();
    // holster: the old gun drops away, then the pending one is built (and drawn from below)
    let hol = 0;
    if (this.holsterT >= 0) {
      this.holsterT += dt;
      if (this.holsterT >= HOLSTER) this.flushSwitch();
      else hol = eo(0, HOLSTER, this.holsterT);
    }
    const W = WEAPONS[this.id] || {}, kind = this.kind(WEAPONS[this.id]), ud = this.gun ? this.gun.userData : {}, F = this.feel, wt = F.wt;
    const ddt = this.justBuilt ? 0 : dt; this.justBuilt = false;   // (the frame that built the gun does not count: a slow frame would skip the raise)
    this.drawT = Math.min(1, this.drawT + ddt / this.raiseSec);
    // draw: the action clock runs on unless something takes over the gun (then the pose blends out, see cutDraw)
    this.drawLive = false;
    if (this.dk < 1) {
      // the action stayed locked open on an empty mag (pistols, TEC-9, XM1014, SCAR-20): nothing to rack. The empty flag
      // may arrive late (snapshot latency), so it is watched until the rack starts, then the draw ends (blending out)
      if (st.empty && this.R.lock && !this.drawPickup && this.dk < this.DT.b0) this.cutDraw();
      if (this.dk < 1 && ((st.reload >= 0 && W.reload) || this.melee || this.holsterT >= 0 || st.planting || st.hammer)) this.cutDraw();
      if (this.dk < 1) {
        this.lastDk = this.dk; this.dk = Math.min(1, this.dk + ddt / this.drawDur);
        this.drawPose(this.dk); this.drawLive = true;
      }
    }
    if (this.cutT < DRAW_CUT) this.cutT += dt;
    const Q = this.mixDraw();
    // recoil spring, dual-gun kicks, clocks
    this.spring(this, 'kick', 'kickV', F.w, F.z, dt);
    const kd = Math.exp(-dt * 16);
    this.kick1 *= kd; this.kick2 *= kd;
    this.shotT += dt; this.shotT2 += dt; this.throwT += dt; this.breath += dt; this.cockT += dt;
    // mouse sway: heavier guns lag further behind the view
    const swRate = Math.min(1, dt * 13 / Math.sqrt(wt)), swAmp = 0.0012 * Math.pow(wt, 0.4);
    this.swayX += (Math.max(-30, Math.min(30, st.mouseDX)) * swAmp - this.swayX) * swRate;
    this.swayY += (Math.max(-30, Math.min(30, st.mouseDY)) * swAmp - this.swayY) * swRate;
    // walk / run bob: a figure-of-eight, slower and wider with heavy guns
    const mv = Math.min(1, st.moveSpeed / (5.5 * MOVE));
    this.bob += dt * (6 + mv * 5) / Math.pow(wt, 0.3) * (st.onGround ? 1 : 0.2);
    const bAmp = Math.sqrt(wt) * mv;
    const bx = Math.sin(this.bob) * 0.012 * bAmp, by = Math.abs(Math.cos(this.bob)) * 0.014 * bAmp, broll = Math.sin(this.bob) * 0.02 * bAmp;
    // jump / land: the dip on touchdown is a spring hit with an impulse that grows with the hang time
    if (!st.onGround) this.air = Math.min(1, this.air + dt * 3); else this.air = Math.max(0, this.air - dt * 8);
    if (st.onGround && !this.wasGround) this.landV -= 1.2 * (0.35 + this.air * Math.sqrt(wt));
    this.wasGround = st.onGround;
    this.spring(this, 'landY', 'landV', 18, 0.5, dt);
    // crouch: a blended dip, not a snap
    this.crK += ((st.crouch ? 1 : 0) - this.crK) * Math.min(1, dt * 9);
    // draw: a quartic ease-out (fast up, settles) with a small overshoot wobble as it lands in the hands
    const drawT = this.view.moves && this.drawFull ? 1 : this.drawT;   // (a keyed draw brings the hand up itself)
    const draw = 1 - Math.pow(1 - drawT, 4), drawRoll = Math.sin(Math.min(1, drawT) * Math.PI) * 0.3 + (1 - draw) * 0.3, drawSettle = jolt(0.6, 0.38, drawT);
    const base = this.view.pos || (this.dual ? [0, -0.2, -0.56] : kind === 'pistol' ? [0.19, -0.2, -0.56] : kind === 'knife' ? [0.17, -0.165, -0.45] : kind === 'c4' ? [0.1, -0.24, -0.5]
      : kind === 'grenade' ? [0.15, -0.15, -0.46] : kind === 'mg' ? [0.17, -0.19, -0.5] : [0.19, -0.2, -0.5]);
    // idle breathing: slow rise and fall with a hint of lateral drift, fades while moving
    const idle = (1 - mv * 0.7), br = this.breath, hold = HOLD[this.dual ? 'dual' : kind] || HOLD.rifle;
    const ix = Math.sin(br * 0.9) * 0.0015 * idle, iy = Math.sin(br * 1.6) * 0.003 * idle, irz = Math.sin(br * 0.7 + 1) * 0.006 * idle;
    const kick = Math.max(-0.4, Math.min(1.4, this.kick));
    let x = base[0] + hold[0] + bx - this.swayX * 0.6 + ix, y = base[1] + hold[1] - by + this.swayY * 0.5 + iy + this.air * 0.02 + this.landY * 0.05;
    let z = base[2] + hold[2] + kick * (kind === 'sniper' || kind === 'shotgun' ? 0.07 : kind === 'mg' ? 0.05 : 0.045);
    let rx = kick * (kind === 'sniper' || kind === 'shotgun' ? 0.2 : kind === 'mg' ? 0.09 : 0.075) + this.landY * 0.12, ry = this.swayX + kick * 0.02 * this.kickRoll, rz = kick * 0.04 * this.kickRoll + broll + irz;
    rz -= mv * 0.04 * wt; y -= mv * 0.01 * wt; rx += this.swayY * 0.3;
    rx += hold[3]; ry += hold[4]; rz += hold[5];
    // draw: up from below the screen with the muzzle down and a roll that settles; holster: the reverse, faster
    y -= (1 - draw) * 0.3 + hol * 0.28 + 0.006 * drawSettle; rx -= (1 - draw) * 0.9 + hol * 0.7 + 0.04 * drawSettle; rz += drawRoll * (kind === 'knife' ? 0.3 : 1) + hol * 0.3; x += (1 - draw) * 0.04;
    // crouch: the gun settles a touch lower and closer, rolled in a little
    y += 0.012 * this.crK - 0.02 * Math.sin(this.crK * Math.PI); z += 0.015 * this.crK; rz += 0.03 * this.crK;
    this.camPitch = this.landY * 0.06;   // the view dips with the landing (landY < 0)
    this.camRoll = 0;
    // machine guns: rolled a touch so the ammo box and belt on the left show; heavier, sag more on the move
    if (kind === 'mg') y -= mv * 0.012;   // (held upright: no roll of its own)
    else if (kind === 'pistol' && !this.dual) ry += 0.06;   // angle pistols in a little to show the slide's side
    // knife: the arm comes up while the knife twirls in the fist (only the knife spins, not the arm)
    let spin = 0, spinX = 0;
    if (kind === 'knife') { const r = this.view.rot || [0.1, 0.22, -0.12]; rx += r[0]; ry += r[1]; rz += r[2]; }
    else if (this.view.rot) { rx += this.view.rot[0]; ry += this.view.rot[1]; rz += this.view.rot[2]; }
    // draw: the lean while the action is worked, and the jolt of the handle / slide / bolt slamming home or the catch
    { const o = Q.pos, j = Q.jolt; x += o[0]; y += o[1] - 0.004 * j; z += o[2] + 0.01 * j; rx += o[3] + 0.04 * j; ry += o[4]; rz += o[5]; this.camPitch += 0.004 * j; }
    // melee / inspect offsets; for the knife these turn the arm about the elbow (see setWeapon)
    const dlt = this.dlt || (this.dlt = [0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 6; i++) dlt[i] = 0;
    if (this.melee) {   // (its pose: swingPose)
      this.melee.t += dt;
      if (this.melee.t >= this.melee.dur) this.melee = null;
    }
    if (this.inspT >= 0) {
      if (st.reload >= 0) this.inspT = -1;
      else {
        this.inspT += dt;
        const u = Math.min(1, this.inspT / this.inspDur);
        const o = this.spins() || this.view.moves ? Z : track(kind === 'knife' ? this.tracks.inspectKnife : this.dual ? TRACKS.inspectDual : kind === 'pistol' ? TRACKS.inspectPistol : this.gun.userData.grip?.rx < -0.7 ? TRACKS.inspectStock : TRACKS.inspect, u);
        for (let i = 0; i < 6; i++) dlt[i] += o[i];
        if (kind === 'knife' && !SPIN[this.id] && !this.view.moves) {
          if (this.view.inspectSpin) { const sp = this.view.inspectSpin(u, sm); spinX += sp[0]; spin += sp[1]; }   // the module's own twirl (karambit: about the ring)
          else spin += Math.PI * (sm(0.3, 0.44, u) + sm(0.66, 0.8, u));   // flip the blade over, then back
        }
        if (this.inspT >= this.inspDur) this.inspT = -1;
      }
    }
    {
      const c = this.cArm, v = c.v; for (let i = 0; i < 6; i++) v[i] = dlt[i]; v[6] = spinX; v[7] = spin;
      this.carryOver(c, this.melee !== c.a || this.inspT < c.b, dt); c.a = this.melee; c.b = this.inspT;
      for (let i = 0; i < 6; i++) dlt[i] = v[i]; spinX = v[6]; spin = v[7];
    }
    { const tw = spinStep(this, dt); if (kind === 'knife') spinX += tw.a; }
    if (kind === 'knife') for (let i = 0; i < 6; i++) dlt[i] += Q.arm[i];   // the draw flourish's wrist / arm moves
    let armQ = null;
    if (kind === 'knife' && this.elbow) {
      // rotate the arm about the elbow, in view space (rx: hand up, ry: swing left, rz: roll the arm
      // over): shift the holder so the elbow stays where the base pose puts it
      const s = this.holder.scale.x, e = this.v.copy(this.elbow).multiplyScalar(s);
      const q0 = this.q.setFromEuler(this.eul.set(rx, ry, rz, 'XYZ'));
      armQ = (this.armQ ||= new THREE.Quaternion()).setFromEuler(this.eul.set(dlt[3], dlt[4], dlt[5], 'YXZ'));
      const a = (this.va ||= new THREE.Vector3()).copy(e).applyQuaternion(q0);
      const b = e.applyQuaternion(q0.premultiply(armQ));
      x += dlt[0] + a.x - b.x; y += dlt[1] + a.y - b.y; z += dlt[2] + a.z - b.z;
    } else { x += dlt[0]; y += dlt[1]; z += dlt[2]; rx += dlt[3]; ry += dlt[4]; rz += dlt[5]; }
    if (ud.blade) {
      // spin: about the handle (inspect, draw twirl); flipX: end over end about the point pz along the knife (draw)
      // (ud.pivot, set by knives with a finger ring: the point the flips turn about; default the origin)
      const fx = Q.flipX + spinX, pv = ud.pivot, py = pv ? pv.y : 0, pzt = (pv ? pv.z : 0) + Q.pz, cs = Math.cos(fx), sn = Math.sin(fx);
      ud.blade.rotation.set(fx, 0, spin + Q.spinZ);
      ud.blade.position.set(0, py * (1 - cs) + pzt * sn + Q.bladeY, pzt * (1 - cs) - py * sn);
    }
    if (ud.nade) { ud.nade.position.set(0, Q.nadeY, 0); ud.nade.rotation.set(Q.nadeRx, Q.nadeRy, Q.nadeRz); }

    // reload: keep a smooth local clock, resync to the server's progress when it drifts. Whether the
    // mag ran dry is sampled when the reload starts (an action that stands open).
    if (st.reload < 0 || !W.reload) this.rk = -1;
    else if (this.rk < 0 || Math.abs(this.rk - st.reload) > 0.12) {
      // a new reload (or one restarted between two snapshots): sample the empty flag, replay the stages
      if (this.rk < 0 || st.reload < this.rk - 0.12) { this.rkEmpty = (st.dry ?? st.empty) !== false; this.lastRk = this.joinRk ? st.reload : -1; if (W.shells && st.shells) this.setTable(this.id, st.shells); }
      this.rk = st.reload;
    }
    else this.rk = Math.min(1, this.rk + dt * this.sec);
    this.joinRk = false;
    if (this.rk < 0) this.lastRk = -1;
    if (this.rk >= 0) this.cockT = 9;
    // action locked open on an empty mag (slides, TEC-9 knob, XM1014 / SCAR bolt) until the reload releases it
    const lockTarget = this.rk >= 0 ? 0 : st.empty && this.R.lock && this.shotT > 0.1 ? 1 : 0;
    this.lockK += (lockTarget - this.lockK) * Math.min(1, dt * 30);
    // R8: snapshot flag "hammer being pulled" (st.hammer) starts the cocking animation on its rising edge
    if (st.hammer && !this.hamWas && this.rk < 0) this.hammer();
    this.hamWas = !!st.hammer;
    { const b = this.cPose.base; b[0] = x; b[1] = y; b[2] = z; b[3] = rx; b[4] = ry; b[5] = rz; b[6] = this.camPitch; b[7] = this.camRoll; }
    let P = null;
    if (this.dual && this.gun2) this.updateDual(Q, dt);
    else if (this.rk >= 0 && this.gun) {
      P = this.reloadPose(kind, this.rk, ud);
      this.lastRk = this.rk;
      // the gun comes up and rolls toward the support hand so the mag well is in view (pistols sit low: they
      // are pulled up toward the centre, CS:GO style, rather than rolled as far)
      const tk = kind === 'pistol' ? 0.7 : 1;
      if (kind === 'pistol') { y += 0.11 * P.tilt; x -= 0.07 * P.tilt; z += 0.03 * P.tilt; rx += 0.05 * P.tilt; ry += 0.16 * P.tilt; rz -= 0.35 * P.roll; }
      else { y += 0.045 * P.tilt; x -= 0.05 * P.tilt; rx += 0.06 * P.tilt; ry += 0.12 * P.tilt; rz -= 0.55 * P.roll; if (this.magDirV.y > 0.3) z += 0.17 * P.tilt; }   // (a magazine on top: held out, so the arm over the gun does not fill the screen)
      if (P.pos) { const o = P.posA; x += o[0]; y += o[1]; z += o[2]; rx += o[3]; ry += o[4]; rz += o[5]; }
      // weight: the gun bobs up and rolls as the mag leaves (drop), the slap / snap jolts it back down and
      // forward; the camera gets short dip / roll spikes in sync (subtle)
      z += 0.012 * P.jolt; rx += 0.05 * P.jolt - 0.02 * P.drop; y -= 0.004 * P.jolt - 0.006 * P.drop; rz -= 0.04 * P.drop * tk;
      this.camPitch += 0.012 * (P.lift || P.tilt) + 0.006 * P.jolt - 0.003 * P.drop; this.camRoll += -0.01 * (P.lift || P.roll) * tk + 0.004 * P.jolt - 0.003 * P.drop;
    }
    // parts: mag, bolt (fire cycle or reload), slide, pump, feed cover, revolver, left hand
    if (this.gun && !this.dual) {
      const lock = P ? P.lock * (this.rkEmpty ? 1 : 0) : this.lockK;
      if (ud.mag) {
        ud.mag.position.copy(ud.mag.userData.home).addScaledVector(ud.magDir || DOWN, P ? P.magOut : 0); ud.mag.visible = P ? P.magVis : true;
        ud.mag.rotation.x = P ? -P.magRock : 0;
      }
      const s = this.shotT;
      if (ud.bolt) {
        ud.bolt.position.copy(ud.bolt.userData.home);
        if (kind === 'sniper' && !ud.semi) {
          // post-shot bolt cycle (the shell comes out half way)
          const c0 = 0.28, rot = sm(c0, c0 + 0.1, s) - sm(c0 + 0.5, c0 + 0.6, s), pull = sm(c0 + 0.12, c0 + 0.25, s) - sm(c0 + 0.32, c0 + 0.45, s);
          if (this.shotT < 0.99 && this.lastShotEject !== this.shotStamp && s > c0 + 0.24) { this.lastShotEject = this.shotStamp; this.ejectShell('rifle'); }
          this.cycleSounds(s, BOLT_CYCLE);
          ud.bolt.rotation.z = 1.1 * Math.max(rot, P ? P.boltRot : 0, Q.boltRot);
          ud.bolt.position.z += this.dTravel * pull + (P ? P.bolt : 0) + Q.bolt;
        } else {
          const lz = kind === 'pistol' ? 0.035 : 0.05;
          const rest = lz * lock;
          ud.bolt.position.z += Math.max(ud.boltFire === 0 ? 0 : 0.05 * pulse(s, 0.07), rest) + (P ? P.bolt : 0) + drawOff(Q.bolt, rest);
        }
      }
      if (ud.carrier) { const tr = ud.carrierTravel || 0.05; ud.carrier.position.copy(ud.carrier.userData.home); ud.carrier.position.z += Math.max(tr * pulse(s, 0.07), tr * lock, Math.min(tr, (P ? P.bolt : 0) + Q.bolt)); }   // the bolt slab of an AR / carrier cycling with the shots
      if (ud.slide) { ud.slide.position.copy(ud.slide.userData.home); ud.slide.position.z += Math.max(0.035 * pulse(s, 0.08), 0.03 * lock) + (P ? P.slide : 0) + drawOff(Q.slide, 0.03 * lock); }
      if (ud.pHammer) {
        // exposed pistol hammer: thrown back by the slide, rests cocked once the gun has cycled
        const back = Math.max(pulse(s, 0.08), lock);
        ud.pHammer.rotation.x = ud.pHammer.userData.rest + 0.45 * (this.hamCocked ? 1 : 0) + 0.2 * back;
      }
      if (ud.pump) {
        const pp = 0.08 * (sm(0.25, 0.38, s) - sm(0.42, 0.58, s));
        if (this.shotStamp !== this.lastPumpEject && s > 0.36 && s < 1) { this.lastPumpEject = this.shotStamp; this.ejectShell('shell'); }
        this.cycleSounds(s, PUMP_CYCLE);
        ud.pump.position.copy(ud.pump.userData.home); ud.pump.position.z += Math.max(pp, P ? P.pump : 0, Q.pump);
      }
      if (ud.cover) ud.cover.rotation.x = P ? -1.15 * P.cover : Math.min(0, ud.cover.rotation.x + dt * 9);   // (a reload that was cut: it falls shut)
      if (ud.belt) ud.belt.visible = P ? P.beltVis : true;
      if (ud.cyl) this.updateRevolver(ud, P, Q, dt);
      if (this.lh) {
        let target = P && P.lh ? P.lh : this.foreHome;
        if (ud.pump && !P) { target = this.tL.copy(this.foreHome); target.z += ud.pump.position.z - ud.pump.userData.home.z; }
        if (kind === 'grenade') target = this.primed ? this.tL.set(-0.09, 0.03, 0.05) : this.tL.set(-0.16, -0.2, 0.1);
        // draw: the hand is on its draw path; a cut-short draw lets go of the hand it held over DRAW_CUT
        const dl = this.drawLive && this.DS.lhOn && !P;
        if (dl) target = this.DS.lh;
        this.lh.position.lerp(target, P || dl || this.drawW > 0 ? 1 : Math.min(1, dt * 14));
        if (this.shell) this.shell.visible = !!(P && P.shell);
        if (this.drawW > 0) this.lh.position.lerp(this.DC.lh, this.drawW);
        this.lh.rotation.x += ((P ? P.lhRot : 0) + Q.lhRot - this.lh.rotation.x) * Math.min(1, dt * 20);
      }
    }
    // delayed case ejection (timed to the action opening after the shot)
    if (this.ejectAt >= 0 && (this.ejectGun === this.gun2 ? this.shotT2 : this.shotT) >= this.ejectAt) this.ejectShell(this.ejectType, this.ejectGun);
    if (st.planting) { y -= 0.06; rx -= 0.4 + Math.sin(performance.now() / 70) * 0.05; }
    // grenades: cock back while the pin is out, swing forward on release, then redraw
    if (kind === 'grenade' && this.view.moves) {   // (the moves: keyed, in knifemoves.js)
      const was = this.primed; this.primed = !!st.primed && this.throwT > 0.45;
      if (this.primed) { this.pinT = was ? this.pinT + dt : 0; this.inspT = -1; if (this.dk < 1 || this.drawT < 1) { this.cutDraw(); this.drawT = 1; } }
      const next = this.throwT >= 0.5 && this.throwT - dt < 0.5; if (next) this.beginDraw(true);   // just over: the next grenade of this kind comes up
      this.holder.visible = !next; if (ud.nade) ud.nade.visible = this.throwT >= 0.5;
    } else if (kind === 'grenade') {
      this.primed = !!st.primed && this.throwT > 0.5 && this.dk >= 1;
      if (ud.pin) ud.pin.visible = !this.primed;
      if (this.primed) { y += 0.035; z += 0.03; rx += 0.35; x += 0.02; }
      if (this.throwT >= 0.5 && this.throwT - dt < 0.5) { this.holder.visible = false; this.beginDraw(true); }   // just over: the next grenade comes up (and is tossed into the hand)
      else if (this.throwT < 0.5) {
        const f = sm(0, 0.12, this.throwT);
        y += 0.035 * (1 - f) + 0.05 * f; z += 0.03 - 0.3 * f; rx += 0.35 - 1.2 * f;
        if (this.throwT > 0.12) { this.holder.visible = false; }
      } else this.holder.visible = true;
    } else this.holder.visible = true;
    {
      const c = this.cPose, v = c.v, on = (this.rk >= 0 ? 1 : 0) + (st.planting ? 2 : 0) + (this.primed ? 4 : 0); v[0] = x; v[1] = y; v[2] = z; v[3] = rx; v[4] = ry; v[5] = rz; v[6] = this.camPitch; v[7] = this.camRoll;
      this.carryOver(c, on !== c.a || this.rk < c.b || (c.b >= 0 && this.rk - c.b > dt * this.sec * 1.5 + 0.02), dt); c.a = on; c.b = this.rk;
      this.holder.position.set(v[0], v[1], v[2]); this.holder.rotation.set(v[3], v[4], v[5]); this.camPitch = v[6]; this.camRoll = v[7];
    }
    if (armQ) this.holder.quaternion.premultiply(armQ);
    if (kind === 'knife' && this.view.swing) swingPose(this); else this.ks = null;
    if (this.view.moves) movePose(this, dt);
    spinPose(this, kind);
    liveArms(this, kind, dt);
    this.flash.update(dt); this.flash2.update(dt);
    this.muzzleLight.intensity *= Math.exp(-Math.min(dt, 0.04) * 40);
    // shells & mags fall out of view
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt; d.vy -= 9.8 * dt;
      d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
      d.m.rotation.x += d.spin * dt; d.m.rotation.y += d.spin * 0.3 * dt;
      if (d.life <= 0) { this.scene.remove(d.m); if (d.pool && this.pool.length < 40) this.pool.push(d.m); this.debris.splice(i, 1); }
    }
  }

  // R8: cylinder indexes one chamber (1/8 turn) per shot; the hammer either rests cocked and
  // re-cocks after each shot, or (once the game reports hammer pulls) cocks before the shot
  updateRevolver(ud, P, Q, dt) {
    const step = Math.PI / 4, s = this.shotT;
    let shown, ham;
    if (this.cockT < s) {
      const u = sm(0, this.cockDur, this.cockT);
      shown = this.cylIdx + u; ham = u;
    } else {
      const a = this.cockMode ? 0 : 0.06;
      shown = this.cylFrom + (this.cylIdx - this.cylFrom) * sm(a, a + 0.14, s);
      ham = this.cockMode ? 0 : sm(0.06, 0.26, s);
    }
    this.cylShown = shown;
    ud.cyl.rotation.z = shown * step + (P ? P.cylSpin : 0) + Q.cyl;   // (+ the draw's cylinder roll, whole chambers)
    if (ud.hammer) ud.hammer.rotation.x = 0.75 * ham + Q.ham;
    if (ud.crane) ud.crane.rotation.z = P ? 1.3 * P.crane : Math.max(0, ud.crane.rotation.z - dt * 11);
    if (ud.rounds) ud.rounds.visible = !P || this.rk < this.TE._d + 0.02 * this.sec || this.rk >= this.TE.i;   // gone from the dump until the speed loader is pushed in
  }

  // both Dual Berettas: per-gun recoil, slide cycling (locked back on an empty mag) and the reload choreography
  // (a reload that was cut: each gun goes back to its place)
  dualRest(i, dt) { const D = this.D[i], f = Math.exp(-dt * 14); for (let j = 0; j < 6; j++) D.p[j] *= f; D.magOut = 0; D.magVis = true; D.slide = 0; return D; }
  updateDual(Q, dt) {
    const guns = [this.gun, this.gun2], k = this.rk;
    for (let i = 0; i < 2; i++) {
      const g = guns[i], gu = g.userData, sT = i ? this.shotT2 : this.shotT, kk = i ? this.kick2 : this.kick1;
      const D = k >= 0 ? this.dualPose(k, i) : this.dualRest(i, dt), p = D.p, q = Q.two, j = i * 6;
      if (k >= 0) {
        const T = this.TE, off = i * 0.06 * this.sec;
        this.cross(k, T._o + off, 'magrelease'); this.cross(k, T.o - 0.03 * this.sec + off, 'magout'); this.cross(k, T.o + off, 'dropmag', g);
        this.cross(k, i ? T.s : T.m, 'magin'); this.cross(k, T.b1 + off * 0.5, 'sliderelease');
      }
      g.position.copy(this.gunHome[i]);
      g.position.x += p[0] + q[j]; g.position.y += kk * 0.01 + p[1] + q[j + 1]; g.position.z += kk * 0.05 + p[2] + q[j + 2];
      g.rotation.set(kk * 0.14 + p[3] + q[j + 3], (i ? -0.05 : 0.05) + p[4] + q[j + 4], (i ? 1 : -1) * kk * 0.04 + p[5] + q[j + 5]);
      if (gu.slide) { gu.slide.position.copy(gu.slide.userData.home); gu.slide.position.z += Math.max(0.035 * pulse(sT, 0.08), 0.03 * (k >= 0 ? 0 : this.lockK)) + D.slide; }
      if (gu.mag) { gu.mag.position.copy(gu.mag.userData.home).addScaledVector(DOWN, D.magOut); gu.mag.visible = D.magVis; }
    }
    if (k >= 0) this.lastRk = k;
  }
}
