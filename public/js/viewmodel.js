// First-person weapon view model: rendered in its own scene on top of the world.
// PBR-lit guns with animated parts: multi-phase reloads with CS:GO timing — the actions are real-time moves
// (grab / yank / drop the mag, reach for the fresh one, slam it in with a jolt, then — only when the mag ran
// dry — release the slide / bolt, flick the charging handle, HK-slap, cycle the bolt or pump) and the holds
// between them take up the weapon's reload time (RELOAD_TPL in models.js), bolt & pump cycling,
// ejected shells, muzzle light, holster and per-weapon draws (raise, then rack the handle / slide, cycle the bolt,
// pump, toss the grenade, knife flourish: DRAW_TPL in models.js), spring-damper recoil, landing dip, breathing sway and
// grenade pin / throw animations.
// Special cases: Dual Berettas (a pistol in each hand, alternating shots), the R8 revolver
// (cylinder indexing, hammer, swing-out reload) and belt-fed machine guns (feed cover + box reload).
import * as THREE from 'three';
import { gunInstance, gunType, hasGunTemplate, isDual, pbr, mergeStatic, warmGun, RELOAD_TPL, RELOAD_TAC, DRAW_TPL, scheduleReload } from './models.js';
import { WEAPONS } from '../shared/weapons.js';
import { MOVE } from '../shared/body.js';
import { gunView } from './guns/index.js';
import { armHolds, buildArm, dropArms, freeArms, liveArms, warmArms } from './arms.js';

// Per-gun view-model settings live in the gun's own module (guns/<id>.js, `export const view = {...}`); every field is
// optional and the values below are the fallbacks. See GUN_STYLE.md.
//   pos: [x, y, z]       base pose of the gun in the view (replaces the per-class base in update())
//   rot: [rx, ry, rz]    extra rotation added to the pose (for knives it replaces the built-in (0.1, 0.22, -0.12))
//   hand: {...}          options merged into the right hand's makeArm options (foreRx, foreRy, wrist, roll, r, len)
//   tracks: { slashR, slashL, stab, inspectKnife }   knife arm keyframes (TRACKS format) replacing the defaults
//   slashHold: { rot, wristRoll, wristBend }   how the knife is held during a light slash, where that differs from the rest pose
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
// value of [[u, v], ...] keys at u (smoothstep between keys)
const keyAt = (k, u) => { for (let i = 1; i < k.length; i++) if (u <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * sm(k[i - 1][0], k[i][0], u); return k[k.length - 1][1]; };
const eo = (a, b, x) => { const t = 1 - clamp01((x - a) / (b - a)); return 1 - t * t * t; };
const ei = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t; };
const soft = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) * 0.55 + (1 - (1 - t) ** 3) * 0.45; };   // eo with a softer start: a hand that lets go of something first
const sq = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t; };
const eio = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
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

// Reload choreography per weapon: how the action is closed after an EMPTY reload (rel), whether the mag
// rocks in from the front (AK pattern) and whether the action stays locked open on an empty mag (lock).
//   slide: pistol slide released by the thumb      knob: TEC-9 bolt knob pushed forward
//   rack: charging handle pulled and let go         hk: handle locked up first, slapped down at the end
//   boltrel: AR bolt-release paddle                 bolt: bolt-action cycle      pump: pump racked
// A tactical reload (rounds still in the mag) skips the closing step like CS:GO's chambered-round logic.
const RELOAD = {
  ak47: { rel: 'rack', rock: 1 }, galil: { rel: 'rack', rock: 1 }, sg553: { rel: 'rack', rock: 1 }, famas: { rel: 'rack' }, aug: { rel: 'rack' },
  m4a4: { rel: 'boltrel' }, m4a1s: { rel: 'boltrel' }, scar20: { rel: 'boltrel', lock: 1 },
  mp5sd: { rel: 'hk' }, g3sg1: { rel: 'hk' },
  awp: { rel: 'bolt' }, ssg08: { rel: 'bolt' },
  tec9: { rel: 'knob', lock: 1 }, xm1014: { rel: 'rack', lock: 1 }, mag7: { rel: 'pump' },
};
// Phase times come from the RELOAD_TPL templates in models.js (actions in real seconds, the holds absorb the
// slack of the weapon's reload time): setWeapon() schedules an "empty" and a "tactical" table per weapon, and
// this.sec (fractions per second) sizes the jolts and snaps in real time too.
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
//   r8: cylinder rolled a few clicks, hammer touched   pump: pump racked   dual: Dual Berettas twirled inward
//   nade: grenade tossed up and caught (pin stays in)   knife: flip / twirl / reverse-grip turn   c4: raise only
// Pistols (slide, knob, r8, dual) are drawn without a sound.
// The action clock (dk) spans the weapon's deploy time less the holster, so it ends when the gun may fire; a shot,
// reload, switch, melee, pin pull or plant cuts it short and the pose blends out over DRAW_CUT.
const DRAW_TPL_OF = { side: 'rack', top: 'rack', rear: 'rear', hk: 'hk', bolt: 'bolt', slide: 'pistol', knob: 'pistol', r8: 'r8', pump: 'pump', dual: 'dual', nade: 'nade', knife: 'knife', c4: 'c4', none: 'c4' };
// gun lean while the hand works the action: [x, y, z, rx, ry, rz] (holder space; the side with the handle turns up)
const DRAW_LEAN = {
  sideR: [-0.01, -0.03, 0, 0.0, 0.04, 0.5], sideL: [-0.04, 0.03, 0, 0.06, 0.1, -0.35], top: [-0.04, 0.025, 0.01, 0.12, 0.08, 0.2],
  rear: [-0.05, 0.02, 0.03, 0.2, 0.12, 0.15], hk: [-0.04, 0.03, 0, 0.08, 0.1, -0.3], bolt: [-0.05, 0.03, 0.01, 0.06, 0.08, 0.35],
  slide: [-0.05, 0.06, 0, 0.1, 0.16, 0.3], knob: [-0.05, 0.06, 0, 0.1, 0.16, -0.2], r8: [-0.05, 0.065, 0, 0.12, 0.18, -0.35], pump: [0, 0.015, 0, 0.06, 0.04, 0.12],
};
// s from the start of a handling sound to its main hit (a slide, then the stop): the cue starts that much before the part gets there
const CUE_LEAD = { boltback: 0.057, chback: 0.055, boltpull: 0.07, boltpush: 0.068, pumpback: 0.057, pumpfwd: 0.052, magin: 0.044, shell: 0.049, hkslap: 0.014 };
// working the action after a shot: [s after it, sound]
const BOLT_CYCLE = [[0.35, 'boltlift'], [0.44, 'boltpull'], [0.65, 'boltpush'], [0.86, 'boltlock']], PUMP_CYCLE = [[0.31, 'pumpback'], [0.51, 'pumpfwd']];
const DRAW_CUT = 0.13;   // s (long enough for the hand to let go of a rear handle ~0.4 m from its home)
const TAU = Math.PI * 2;
const DKEYS = ['bolt', 'boltRot', 'slide', 'pump', 'cyl', 'ham', 'jolt', 'dual', 'nadeY', 'nadeRx', 'nadeRy', 'nadeRz', 'flipX', 'spinZ', 'bladeY', 'lhRot'];
const zeroDraw = (o) => { for (let n = 0; n < DKEYS.length; n++) o[DKEYS[n]] = 0; for (let i = 0; i < 6; i++) o.pos[i] = o.arm[i] = 0; o.lhOn = false; o.pz = 0; };
// the draw's offset of a part on top of its lock-open / shot offset: the locked-open rest is not added to the rack's travel
const drawOff = (q, rest) => q < 0 ? q : Math.max(0, q - rest);
const drawState =() => { const o = { pos: [0, 0, 0, 0, 0, 0], arm: [0, 0, 0, 0, 0, 0], lh: new THREE.Vector3(), lhOn: false, pz: 0 }; for (const k of DKEYS) o[k] = 0; return o; };
const wrapA = (a, p) => a - p * Math.round(a / p);   // a symmetric part turned by a looks the same as turned by wrapA(a, period)
const _box = new THREE.Box3(), _box2 = new THREE.Box3();

// keyframed pose offsets: [u, x, y, z, rx, ry, rz], smoothly interpolated
const Z = [0, 0, 0, 0, 0, 0];
const TRACKS = {
  // knife tracks rotate the arm about the elbow in view space (rx raises the hand, ry swings it left,
  // rz rolls the arm counter-clockwise); x/y/z are extra offsets
  // forehand: cock to the right, sweep across to the left and down, follow through
  slashR: [[0, ...Z], [0.16, 0.02, 0.03, 0.02, 0.12, -0.15, -0.12], [0.42, -0.13, 0.065, -0.06, 0.4, 0.7, 0.58], [0.58, -0.14, 0.06, -0.06, 0.36, 0.75, 0.62], [1, ...Z]],
  // backhand (combo): from the left back across to the right
  slashL: [[0, ...Z], [0.18, -0.13, 0.06, 0.0, 0.35, 0.55, 0.5], [0.44, -0.1, -0.02, -0.06, 0.3, -0.3, -0.5], [0.6, -0.1, -0.03, -0.05, 0.26, -0.34, -0.52], [1, ...Z]],
  // heavy: pull back and raise the blade during the wind-up, thrust forward, hold, recover
  stab: [[0, ...Z], [0.24, -0.06, 0.03, 0.06, 0.35, 0.15, -0.05], [0.34, -0.06, 0.03, -0.2, 0.15, 0.2, 0.0], [0.5, -0.06, 0.025, -0.19, 0.14, 0.2, 0.0], [1, ...Z]],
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

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,230,1)'); grd.addColorStop(0.25, 'rgba(255,210,90,0.9)'); grd.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = grd;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, r = i % 2 ? 22 : 64;
    g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const FLASH_TEX = (() => { try { return flashTexture(); } catch { return null; } })();

// soft warm "desert sky" environment so metal parts get believable reflections
function makeEnv(renderer) {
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
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.visible = false; this.flash.scale.set(0.22, 0.22, 1);
    this.flashT = 0;
    this.debris = []; this.pool = [];   // ejected shells & dropped mags; spent shell meshes are reused
    this.shellGeo = { rifle: new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), pistol: new THREE.CylinderGeometry(0.0048, 0.0048, 0.018, 8), shell: new THREE.CylinderGeometry(0.009, 0.009, 0.04, 8) };
    this.brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 1, roughness: 0.3 });
    this.hull = new THREE.MeshStandardMaterial({ color: '#b02a22', metalness: 0.2, roughness: 0.5 });
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.eul = new THREE.Euler();
    // reload pose scratch (no per-frame allocation): hand target, hold point, two spares, part offsets
    this.tL = new THREE.Vector3(); this.tH = new THREE.Vector3(); this.tA = new THREE.Vector3(); this.tB = new THREE.Vector3();
    this.P = { tilt: 0, roll: 0, drop: 0, magOut: 0, magRock: 0, magVis: true, lh: null, lhRot: 0, bolt: 0, boltRot: 0, slide: 0, pump: 0, lock: 0, jolt: 0, pos: false, posA: [0, 0, 0, 0, 0, 0], cover: 0, beltVis: true, crane: 0, cylSpin: 0 };
    this.foreHome = new THREE.Vector3(); this.R = { rel: 'none', rock: false, lock: false };
    this.TE = scheduleReload(RELOAD_TPL.mag, 2.5, {}); this.TT = scheduleReload(RELOAD_TPL.magTac, 2.5, {}); this.sec = 0.4;   // reload phase tables (empty / tactical), fractions per second
    this.D = [{ x: 0, y: 0, rx: 0, rz: 0, magOut: 0, magVis: true, slide: 0 }, { x: 0, y: 0, rx: 0, rz: 0, magOut: 0, magVis: true, slide: 0 }];   // dual reload pose per gun
    // draw: action clock dk (0..1 over drawDur), phase table DT (DRAW_TPL), live pose DS, the pose frozen when the
    // draw was cut short DC (fades over DRAW_CUT from cutT = 0), their mix DQ (read by update)
    this.dk = 1; this.lastDk = 1; this.drawDur = 0.5; this.raiseSec = 0.3; this.DT = scheduleReload(DRAW_TPL.c4, 0.5, {});
    this.drawStyle = 'none'; this.drawLean = 'none'; this.dTravel = 0.06; this.dGrab = new THREE.Vector3();
    this.cutT = 9; this.drawW = 0; this.drawLive = false; this.drawFull = false;
    this.knifeVar = 0; this.drawJit = 1; this.drawSign = 1;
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
    freeArms(this); this.envTarget?.dispose(); for (const g of Object.values(LOADS)) g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    for (const id in WEAPONS) for (const hq of [true, false]) if (hasGunTemplate(id, hq)) warmGun(id, hq).traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { for (const n in m) if (m[n] && m[n].isTexture) m[n].dispose(); m.dispose(); } } });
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
  setWeapon(id, team, pickup = false) {
    if (!pickup && this.id === id && this.team === team) {
      // switched back before the holster finished: come back up from where the gun got to
      // (the sim restarts the deploy, so the action is worked again from where the raise got to)
      if (this.pending) {
        this.drawT = Math.min(this.drawT, 1 - eo(0, HOLSTER, this.holsterT)); this.pending = null; this.holsterT = -1;
        if (this.drawFull) this.dk = this.lastDk = this.DT.r * this.drawT;
      }
      return;
    }
    if (!pickup && this.gun && this.id && this.holsterT < 0) { this.pending = { id, team }; this.holsterT = 0; return; }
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
    this.view = gunView(id) || {}; this.tracks = this.view.tracks ? Object.assign({}, TRACKS, this.view.tracks) : TRACKS;
    this.gun = gun; this.fireGun = gun;
    gun.updateMatrixWorld(true);   // not parented yet: world space is gun space (draw grab points below)
    this.holder.add(gun);
    this.dual = k === 'pistol' && isDual(id);
    this.gun2 = null; this.lh2 = null;
    // right hand: wrapped around the pistol grip / knife handle
    const rp = this.rightHand(k, gun.userData);
    this.rh = makeArm(team, Object.assign(rp.o, { hold: k === 'knife' || k === 'grenade' || k === 'c4' ? k : 'gun', gun, id, pos: rp.pos, rx: rp.rx }));
    this.rh.position.copy(rp.pos); this.rh.rotation.x = rp.rx || 0;
    gun.add(this.rh);
    this.foreHome.copy(gun.userData.fore);
    // knife: slashes / stabs / inspect turn the arm about the elbow, so the forearm stays planted at
    // the screen edge while the hand and blade move (the pivot is a point down the forearm)
    if (k === 'knife') {
      const f = this.rh.userData.fore;
      this.elbow = new THREE.Vector3(0, 0, 0.3).applyEuler(f.rotation).add(f.position).add(this.rh.position);
      // view.wristRoll (rad, + = to the left): turn the fist and knife about the forearm's own axis (pronation),
      // so the forearm stays where it is and the elbow pivot above is unchanged
      this.wristAx = this.wristPv = null;
      if (this.view.wristRoll || this.view.meleeWrist || this.view.meleeFlex) {
        this.wristAx = new THREE.Vector3(0, 0, 1).applyEuler(f.rotation).normalize(); this.wristPv = f.position.clone().add(this.rh.position);
        this.foreP0 = f.position.clone(); this.foreQ0 = f.quaternion.clone();
        this.setWrist(0, 0);
      }
    } else this.wristAx = null;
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
    gun.add(this.flash);
    this.flash.position.copy(gun.userData.muzzle.position);
    const ud = gun.userData, type = (W && W.type) || k;
    this.magHome = ud.mag ? ud.mag.userData.home : this.foreHome; this.magHand = ud.magHand || MAG_HAND; this.magDirV = ud.magDir || DOWN;
    const R = this.view.reload || RELOAD[id] || (k === 'pistol' && ud.slide ? { rel: 'slide', lock: 1 } : k === 'mag' || (k === 'sniper' && ud.semi) ? { rel: 'rack' } : k === 'sniper' ? { rel: 'bolt' } : { rel: 'none' });
    this.R = { rel: R.rel, rock: !!R.rock, lock: !!R.lock };
    // the reload rhythm: real-time actions, the holds take up the weapon's reload time (see RELOAD_TPL)
    const dur = (W && W.reload) || 2.5;
    const tp = R.rel === 'hk' ? 'hk' : k === 'mg' ? 'mg' : ud.crane ? 'r8' : this.dual ? 'dual' : k === 'shotgun' && !ud.mag ? 'tube' : k === 'pistol' ? 'pistol' : R.rel === 'bolt' ? 'sniper' : 'mag';
    this.TE = scheduleReload(RELOAD_TPL[tp], dur, {}); this.TT = scheduleReload(RELOAD_TPL[RELOAD_TAC[tp] || tp], dur, {}); this.sec = 1 / dur;
    if (this.TE._b2 !== undefined && !this.dual && k !== 'pistol' && k !== 'sniper') this.TE._e = this.TE.b2;   // the action is closed: the hand goes straight back
    this.feel = Object.assign({}, FEEL[type] || FEEL.rifle, FEEL_ID[id]);
    this.drawSetup(k, ud, R, W, type);
    armHolds(this, k);
    this.shotT = 9; this.shotT2 = 9; this.kick1 = 0; this.kick2 = 0; this.nextLeft = false; this.ejectAt = -1;
    this.rk = -1; this.lastRk = -1; this.throwT = 9; this.primed = false; this.melee = null; this.inspT = -1;
    this.hamWas = false; this.cockMode = false; this.hamCocked = false; this.lockK = 0;
    this.kick = 0; this.kickV = 0; this.kickRoll = 0; this.flashT = 0; this.flash.visible = false; this.muzzleLight.intensity = 0;   // no recoil / flash left over from the previous gun
    this.cylIdx = 0; this.cylFrom = 0; this.cylShown = 0; this.cockT = 9;
    this.deploy = (W && W.deploy) || 0.5;
    this.beginDraw(pickup || !fresh);
    this.drawPickup = pickup;
  }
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
    this.drawLean = ds === 'side' ? (bh.x > 0 ? 'sideR' : 'sideL') : ds;
    this.dTravel = ds === 'slide' ? (this.id === 'deagle' ? 0.036 : 0.032) : ds === 'knob' || ds === 'hk' ? 0.04 : k === 'mg' ? 0.07 : type === 'smg' ? 0.045 : 0.06;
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
    else if (ds === 'r8') { G.setFromMatrixPosition(ud.cyl.matrixWorld); G.x -= 0.042; G.y -= 0.004; G.z += 0.012; }
    else G.copy(this.foreHome);
    this.coverE = (this.coverE || new THREE.Vector3()).set(-0.03, 0.022, 0.14);
    if (ud.cover) { _box.makeEmpty(); ud.cover.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); _box.union(_box2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }); this.coverE.x = _box.min.x; this.coverE.z = (_box.max.z - ud.cover.position.z) * 0.38; }
    // the action runs over the deploy time less the holster (the draw starts that much after the sim's switch);
    // the knife's flourish may run past its short deploy (a slash cuts it)
    this.drawDur = Math.max(ds === 'knife' ? 0.5 : 0.25, ((W && W.deploy) || 0.5) - HOLSTER);
    this.DT = scheduleReload(DRAW_TPL[DRAW_TPL_OF[ds]], this.drawDur, {});
    this.raiseSec = Math.max(0.09, this.DT.r * this.drawDur);
  }
  // start a draw: the raise always, the action (dk) only on a real switch
  beginDraw(full) {
    this.drawT = 0; this.dk = this.lastDk = full ? 0 : 1; this.drawFull = !!full; this.justBuilt = true;
    this.drawPickup = false;
    this.cutT = 9; this.drawLive = false;
    zeroDraw(this.DS);   // (a cut before the first drawPose must not freeze the previous draw's leftover pose)
    this.drawJit = 0.85 + Math.random() * 0.3; this.drawSign = Math.random() < 0.5 ? -1 : 1;
    if (this.drawStyle === 'knife') this.knifeVar = (this.knifeVar + 1 + Math.floor(Math.random() * 2)) % 3;   // never the same flourish twice running
  }
  // cut the draw short: freeze its current pose (DS) into DC, folded in with a cut still fading, and blend it out
  cutDraw() {
    if (this.dk >= 1) return;
    const S = this.DS, C = this.DC, w = this.cutT < DRAW_CUT ? 1 - sm(0, DRAW_CUT, this.cutT) : 0;
    for (let n = 0; n < DKEYS.length; n++) { const key = DKEYS[n]; C[key] = S[key] + C[key] * w; }
    for (let i = 0; i < 6; i++) { C.pos[i] = S.pos[i] + C.pos[i] * w; C.arm[i] = S.arm[i] + C.arm[i] * w; }
    // spun parts fade back the short way (a full turn looks the same as none)
    C.flipX = wrapA(C.flipX, TAU); C.spinZ = wrapA(C.spinZ, TAU); C.nadeRy = wrapA(C.nadeRy, TAU); C.cyl = wrapA(C.cyl, Math.PI / 4);
    C.pz = S.pz;
    if (S.lhOn) { if (C.lhOn && w > 0) { this.tA.copy(C.lh); C.lh.copy(S.lh).lerp(this.tA, w); } else C.lh.copy(S.lh); C.lhOn = true; }
    else if (!(C.lhOn && w > 0)) C.lhOn = false;
    this.cutT = 0; this.dk = 1;
  }
  dcross(at, name) { at -= (0.01 + (CUE_LEAD[name] || 0)) / this.drawDur; if (this.lastDk < at && this.dk >= at) this.sound(name); }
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
    const D = this.DS, T = this.DT, sec = 1 / this.drawDur, ds = this.drawStyle, B = this.dGrab, J = this.drawJit;
    zeroDraw(D);
    const lean = DRAW_LEAN[this.drawLean];
    if (lean) {
      const inAt = T.b0 !== undefined ? T.b0 : T._b1, w = sm(T.r * 0.6, inAt, k) * (1 - sm(T._e, T.e, k));
      for (let i = 0; i < 6; i++) D.pos[i] = lean[i] * w;
    }
    if (ds === 'side' || ds === 'top' || ds === 'rear' || ds === 'hk') {
      // charging handle: a hard yank back, the hand lets go at the rear and the handle slams home on its own;
      // HK: back and flicked up into the notch, a beat, then slapped down so it flies forward
      const tr = this.dTravel, pull = ei(T._b1, T.b1, k);
      let hy = 0;
      if (ds === 'hk') {
        const slap = eo(T._b2, T.b2, k);
        D.bolt = tr * (pull - slap); hy = 0.02 * pull - 0.03 * slap;
        D.jolt = 0.3 * jolt(T.b1, 0.1 * sec, k) + 0.9 * jolt(T.b2, 0.12 * sec, k);
      } else {
        D.bolt = tr * (pull - ei(T._b2, T.b2, k));
        D.jolt = 0.35 * jolt(T.b1, 0.1 * sec, k) + 0.8 * jolt(T.b2, 0.12 * sec, k);
      }
      this.handPath(k, B, tr * pull, hy, 0, ds === 'side' && B.x < 0 ? -0.03 : 0, 0.03);
      this.dcross(T.b0, 'grab'); this.dcross(T.b1, 'chback'); this.dcross(T.b2, ds === 'hk' ? 'hkslap' : 'chfwd');
    } else if (ds === 'slide' || ds === 'knob') {
      // over the top, pinch the rear of the slide (TEC-9: the knob), rack it while the gun punches forward, let go
      const pull = ei(T._b1, T.b1, k), z = this.dTravel * (pull - ei(T._b2, T.b2, k));
      if (ds === 'slide') D.slide = z; else D.bolt = z;
      D.pos[2] -= 0.02 * pull * (1 - sm(T._e, T.e, k));
      D.jolt = 0.3 * jolt(T.b1, 0.1 * sec, k) + 0.7 * jolt(T.b2, 0.12 * sec, k);
      this.handPath(k, B, this.dTravel * pull, 0, 0, -0.045, ds === 'slide' ? 0.03 : 0.0);
      D.lhRot = (ds === 'slide' ? 0.6 : 0.2) * sm(T._b0, T.b0, k) * (1 - sm(T._e, T.e, k));
    } else if (ds === 'bolt') {
      // bolt action: lift, pull back, shove home, lock down, the hand riding the handle
      const lift = ei(T._u, T.u, k) - ei(T._b2, T.b2, k), back = ei(T._b1, T.b1, k) - ei(T._f, T.f, k);
      D.boltRot = lift; D.bolt = 0.08 * back;
      D.jolt = 0.3 * jolt(T.u, 0.1 * sec, k) + 0.5 * jolt(T.b1, 0.12 * sec, k) + 0.6 * jolt(T.f, 0.12 * sec, k) + 0.5 * jolt(T.b2, 0.12 * sec, k);
      this.handPath(k, B, D.bolt, 0.035 * lift, -0.02 * lift, 0.02, 0.04);
      this.dcross(T.b0, 'grab'); this.dcross(T.u, 'boltlift'); this.dcross(T.b1, 'boltpull');
      this.dcross(T.f, 'boltpush'); this.dcross(T.b2, 'boltlock');
    } else if (ds === 'r8') {
      // R8: the thumb rolls the cylinder three clicks, then touches the hammer back
      const n = 3, u = clamp01((k - T._b1) / (T.b1 - T._b1)), i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i;
      D.cyl = (k >= T.b1 ? n : k < T._b1 ? 0 : i + sm(0, 0.55, f)) * Math.PI / 4;
      D.ham = 0.3 * pulse(k - T._b2, T.b2 - T._b2 + 0.06 * sec);
      this.handPath(k, B, 0, 0, 0, -0.02, 0.0);
      if (k >= T._b1 && k < T.b1) D.lh.y -= 0.008 * Math.sin(f * Math.PI);   // thumb strokes
    } else if (ds === 'pump') {
      // pump racked hard, the support hand riding it; the gun rocks back with the pull
      D.pump = 0.07 * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k));
      D.jolt = 0.5 * jolt(T.b1, 0.1 * sec, k) + 0.7 * jolt(T.b2, 0.12 * sec, k);
      D.pos[2] += 0.17 * D.pump; D.pos[3] += 0.6 * D.pump;
      D.lhOn = true; D.lh.copy(this.foreHome); D.lh.z += D.pump;
      this.dcross(T.b1, 'pumpback'); this.dcross(T.b2, 'pumpfwd');
    } else if (ds === 'dual') {
      // both pistols tilt inward to a look at the slides and back
      const mid = (T._b1 + T.b1) / 2;
      D.dual = sm(T._b1, mid, k) - sm(mid, T.b1 + 0.06 * sec, k);
      D.jolt = 0.4 * jolt(T.b1, 0.12 * sec, k);
    } else if (ds === 'nade') {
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
    } else if (ds === 'knife') {
      const u = clamp01((k - T._f) / (T.f - T._f)), e = sm(0, 1, u), s = Math.sin(Math.PI * u), A = D.arm, v = this.knifeVar;
      if (v === 0) {
        // tossed end over end out of the fist, caught by the handle
        D.flipX = TAU * e; D.pz = -0.05; D.bladeY = 0.045 * J * s; A[3] = 0.14 * J * s; A[1] = 0.01 * s;
        D.jolt = 0.6 * jolt(T.f, 0.14 * sec, k);
        this.dcross(T._f, 'knifeflip'); this.dcross(T.f, 'knifecatch');
      } else if (v === 1) {
        // twirled about the handle while the wrist turns over and back
        D.spinZ = -TAU * e * this.drawSign; A[5] = 0.55 * J * s * this.drawSign; A[4] = -0.22 * s; A[3] = 0.08 * s;
        D.jolt = 0.3 * jolt(T.f, 0.12 * sec, k);
        this.dcross(T._f + 0.02 * sec, 'knifeflip'); this.dcross(T.f, 'knifecatch');
      } else {
        // out of the sheath low on the left in a reverse grip; the wrist turns it over into a forward grip
        const rev = 1 - e, low = 1 - eo(0, T.r, k);
        D.flipX = Math.PI * rev; D.pz = 0.035; A[5] = -0.5 * J * rev; A[3] = 0.2 * s; A[0] = -0.05 * low; A[1] = -0.04 * low;
        D.jolt = 0.5 * jolt(T.f, 0.12 * sec, k);
        this.dcross(0.02, 'knifedraw'); this.dcross(T._f + 0.1 * (T.f - T._f), 'knifeflip'); this.dcross(T.f, 'knifecatch');
      }
    }
  }
  // mix of the live draw pose and a cut one still fading (DQ; this.drawW = weight of the cut pose)
  mixDraw() {
    const Q = this.DQ, S = this.DS, C = this.DC, a = this.drawLive ? 1 : 0, b = this.cutT < DRAW_CUT ? 1 - sm(0, DRAW_CUT, this.cutT) : 0;
    this.drawW = C.lhOn ? b : 0;
    for (let n = 0; n < DKEYS.length; n++) { const key = DKEYS[n]; Q[key] = S[key] * a + C[key] * b; }
    for (let i = 0; i < 6; i++) { Q.pos[i] = S.pos[i] * a + C.pos[i] * b; Q.arm[i] = S.arm[i] * a + C.arm[i] * b; }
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
      gun.add(this.flash); this.flash.position.copy(gun.userData.muzzle.position);
      if (left) { this.shotT2 = 0; this.kick2 = 1; } else { this.shotT = 0; this.kick1 = 1; }
    } else this.shotT = 0;
    if (!gun) return;
    this.fireGun = gun;
    const ud = gun.userData;
    // recoil impulse into the spring (fanning the R8 and burst shots hit a bit softer, snipers hardest)
    this.kickV += this.feel.i * (e && e.m === 'fan' ? 0.7 : 1) * this.feel.w * 1.6;   // peak displacement ~0.8 * i
    this.kickRoll = (Math.random() - 0.5) * 2;
    this.shotStamp++; this.inspT = -1;   // per-shot effects (sniper/pump ejection) fire once per stamp
    this.flashT = 0.045;
    this.flash.visible = true;
    this.flash.material.rotation = Math.random() * Math.PI;
    const s = (0.16 + Math.random() * 0.1) * (ud.suppressed ? 0.45 : 1); this.flash.scale.set(s, s, 1);
    this.flash.getWorldPosition(this.muzzleLight.position);
    this.muzzleLight.intensity = ud.suppressed ? 0.5 : 1.6;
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

  throw() { this.throwT = 0; this.primed = false; }
  // the knife's fist turned about the forearm by view.wristRoll + extra (rad, + = left); the elbow pivot is on that axis.
  // flex (rad, - = the blade side down): the fist and knife bent at the wrist in the screen plane (about view Z
  // through the wrist); view.wristBend (rad, + = the thumb side towards the forearm): the same for good, in the hand's own plane.
  // The forearm is held where it was (its local transform is compensated), so only the hand bends.
  // hold (0..1): how far the fist has gone over to the way view.slashHold holds the knife
  setWrist(extra, flex = 0, hold = 0) {
    if (!this.wristAx || !this.gun) return;
    const g = this.gun, pv = this.wristPv, f = this.rh.userData.fore;
    const qr = (this.wqr ||= new THREE.Quaternion()).setFromAxisAngle(this.wristAx, (this.view.wristRoll || 0) + extra), bend = this.view.wristBend || 0, P = this.view.slashHold;
    g.quaternion.copy(qr); if (bend) g.quaternion.multiply((this.wqb ||= new THREE.Quaternion()).setFromAxisAngle(this.xAx ||= new THREE.Vector3(1, 0, 0), bend));
    if (hold && P) {   // (qr: the forearm's turn; the fist is bent from it by wristBend)
      const q = (this.wqh ||= new THREE.Quaternion()).setFromAxisAngle(this.wristAx, P.wristRoll);
      g.quaternion.slerp(q, hold);
      qr.slerp(q.multiply((this.wqb ||= new THREE.Quaternion()).setFromAxisAngle(this.xAx ||= new THREE.Vector3(1, 0, 0), -P.wristBend)), hold);
    }
    if (flex) g.quaternion.premultiply((this.wqf ||= new THREE.Quaternion()).setFromAxisAngle(this.zAx ||= new THREE.Vector3(0, 0, 1), flex));
    g.position.copy(pv).sub(this.v.copy(pv).applyQuaternion(g.quaternion));
    f.position.copy(this.foreP0); f.quaternion.copy(this.foreQ0);
    if (flex || bend) {
      // fore' = (G_flex * RH)^-1 * G_noflex * RH * fore0
      const M = this.wm ||= [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
      this.rh.updateMatrix(); f.updateMatrix();
      M[3].copy(pv).sub(this.v.copy(pv).applyQuaternion(qr));
      M[0].compose(M[3], qr, M[4]).multiply(this.rh.matrix).multiply(f.matrix);          // G_noflex * RH * fore0
      M[1].compose(g.position, g.quaternion, M[4]).multiply(this.rh.matrix).invert();   // (G_flex * RH)^-1
      M[2].multiplyMatrices(M[1], M[0]).decompose(f.position, f.quaternion, this.s);
    }
  }
  knife(heavy, combo) {
    if ((this.pending ? this.pending.id : this.id) !== 'knife') return;   // (late, see fire)
    this.flushSwitch();
    this.inspT = -1; this.cutDraw();
    // light attacks alternate forehand (right to left) / backhand (left to right) for a karambit (view.altSlash);
    // the chain restarts with the forehand after a pause. Other knives keep the sim's combo flag.
    let back = combo;
    if (this.view.altSlash && !heavy) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      back = now - (this.lastSlashAt ?? -9) < 1.2 ? !this.lastBack : false;
      this.lastSlashAt = now; this.lastBack = back;
    }
    const name = heavy ? 'stab' : back ? 'slashL' : 'slashR';
    this.melee = { t: 0, dur: heavy ? 1.0 : 0.42, track: this.tracks[name], name };
  }
  knifeImpact() { this.kickV += 0.6 * this.feel.w * 1.6; this.kickRoll = (Math.random() - 0.5); }
  inspect() {
    if (this.drawT < 1 || this.dk < 1 || this.rk >= 0 || this.melee) return;
    this.inspT = 0; this.inspDur = this.id === 'knife' ? 2.6 : 2.2;
  }

  muzzleWorld(cam, out) {
    // approximate: project the view-model muzzle into world space using the main camera
    const gun = this.fireGun || this.gun;
    if (!gun) return out.copy(cam.position);
    const p = gun.userData.muzzle.getWorldPosition(this.v);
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
  // Timing: T[key] = the moment an action ends, T['_' + key] = its start (see RELOAD_TPL in models.js); every
  // action is a real-time move — ease-out reaches, ease-in yanks / slams, a jolt on the hit — and the holds
  // between them are real pauses, so nothing drifts along slowly.
  reloadPose(kind, k, ud) {
    const P = this.P, sec = this.sec;
    P.tilt = P.roll = P.drop = P.magOut = P.magRock = P.lhRot = P.bolt = P.boltRot = P.slide = P.pump = P.lock = P.jolt = P.cover = P.crane = P.cylSpin = 0;
    P.magVis = true; P.beltVis = true; P.pos = false; P.lh = null; P.shell = false;
    const L = this.tL, A = this.tA, B = this.tB, H = this.tH, fh = this.foreHome;
    if (kind === 'pistol' && ud.crane) {
      // R8: flick the cylinder out, muzzle up to dump the empties, speed-loader from the pouch, snap it shut
      const T = this.TE;
      const lift = eo(0, T.l, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
      P.tilt = lift * 0.7; P.roll = -lift * 0.5;
      const up = eio(T._u, T.u, k) - eio(T._p, T.p, k);                  // muzzle up to drop the shells
      P.pos = true; const o = P.posA; o[0] = 0; o[1] = 0.02 * up; o[2] = 0; o[3] = 0.45 * up; o[4] = 0; o[5] = 0;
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
      // tube loader: shells go in one by one through the port (dip to the belt, push, a beat), then (empty)
      // the pump is racked / the XM1014's bolt is dropped
      const closing = this.rkEmpty, T = closing ? this.TE : this.TT;
      P.roll = eo(0, T.a, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k)); P.tilt = P.roll * 0.5;
      if (closing && !ud.pump) P.lock = 1;   // XM1014: bolt held open until it is released at the end
      const port = ud.port ? A.fromArray(ud.port) : A.set(0, -0.05, -0.08);
      const n = 4, a = T.a, b = T.b, seg = (b - a) / n;
      const belt = B.set(port.x - 0.05, port.y - 0.17, port.z + 0.05);
      if (k < a) L.copy(fh).lerp(belt, eio(0, a, k));
      else if (k < b) {
        // each shell: a quick dip to the belt (ease-out), a fast push up into the port (ease-in), a settle beat
        const i = Math.floor((k - a) / seg), f = (k - a) / seg - i;
        const dip = f < 0.4 ? i ? eio(0, 0.4, f) : 1 : 1 - eio(0.4, 0.74, f), push = f < 0.74 ? 0 : eo(0.74, 0.84, f) * (1 - eio(0.9, 1, f));
        L.copy(port).lerp(belt, dip); L.y += 0.012 * push - 0.012; L.z -= 0.022 * push; P.shell = f > 0.36 && f < 0.82;
        P.jolt += 0.4 * jolt(a + seg * (i + 0.8), 0.1 * sec, k);
        this.cross(k, a + seg * (i + 0.84), 'shell');
      }
      P.lhRot = 0.4 * sm(a - 0.08 * sec, a, k) * (1 - sm(b, b + 0.1 * sec, k));
      if (!closing) { if (k >= b) L.copy(port).lerp(fh, eio(T._e, T.e, k)); }
      else if (ud.pump) {
        // back on the pump, then rack it with the hand riding along: a hard pull, a hard shove
        P.pump = 0.07 * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k)); P.jolt += 0.5 * jolt(T.b1, 0.1 * sec, k) + 0.6 * jolt(T.b2, 0.12 * sec, k); this.cross(k, T.b1, 'pumpback'); this.cross(k, T.b2, 'pumpfwd');
        if (k >= b) { L.copy(port).lerp(fh, eio(T._b0, T.b0, k)); L.z += P.pump; }
      } else {
        // XM1014: the bolt is locked open; up to the charging handle, slap it, back to the fore-end
        P.lock = 1 - eo(T.b1, T.b1 + 0.04 * sec, k); P.jolt += 0.8 * jolt(T.b1 + 0.02 * sec, 0.12 * sec, k); this.cross(k, T.b1, 'boltrelease');
        if (k >= b) {
          if (ud.bolt) { H.copy(this.dGrab); H.z += 0.05 * P.lock; const flip = eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)); P.roll = P.roll * (1 - flip) - 0.9 * flip; P.tilt = P.tilt * (1 - flip) - 0.7 * flip; } else H.copy(fh);
          if (k < T.b0) L.copy(port).lerp(H, eio(T._b0, T.b0, k)); else if (k < T._e) L.copy(H); else L.copy(H).lerp(fh, eio(T._e, T.e, k));
        }
      }
      P.lh = L;
    } else if (kind === 'mg') {
      // belt-fed: flip the feed cover open, swap the box, lay the belt, slam the cover, charge
      const T = this.TE;
      const lift = eo(0, T.c0, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
      P.pos = true; const o = P.posA; const boxUp = eio(T._out0, T.out0, k) - eio(T._belt, T.belt, k); o[0] = 0.045 * lift; o[1] = -0.085 * lift + 0.105 * boxUp; o[2] = 0.02 * lift; o[3] = 0.1 * lift; o[4] = 0.3 * lift; o[5] = 0.32 * lift;   // roll the top toward the camera
      const flip = eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)); o[1] -= 0.02 * flip; o[4] -= 0.12 * flip; o[5] += 0.18 * flip;   // the handle on the right: up towards the hand, below the crosshair
      P.cover = ei(T._c1, T.c1, k) - ei(T._s1, T.s1, k);
      P.beltVis = k < T._out1 + 0.03 * sec || k > T.belt;
      P.jolt = jolt(T.seat, 0.14 * sec, k) + 0.5 * jolt(T.c1, 0.1 * sec, k) + 0.7 * jolt(T.s1, 0.12 * sec, k) + 0.4 * jolt(T.b1, 0.1 * sec, k) + 0.6 * jolt(T.b2, 0.12 * sec, k);
      P.drop = jolt(T.out1, 0.22 * sec, k);
      P.bolt = 0.07 * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k));   // charging handle: pulled, shoved home (the hand rides it below)
      let handOut;
      if (k < T.out1) handOut = P.magOut = 0.18 * ei(T._out1, T.out1, k);
      else if (k < T.new0) { P.magVis = false; handOut = 0.18 + 0.04 * sm(T.out1, T.new0, k); }
      else handOut = P.magOut = 0.22 * (1 - ei(T._seat, T.seat, k));
      const box = this.hold(handOut, H), hc = sq(T._c1, T.c1, k) - sq(T._s1, T.s1 + 0.04 * sec, k);   // (the hand on the cover: not as abrupt at the end as the cover itself)
      const cv = ud.cover || ud.mag, ce = this.coverE;
      if (k < T.c0) L.copy(fh).lerp(coverAt(cv, ce, 0, A), eo(0, T.c0, k));
      else if (k < T._out0) coverAt(cv, ce, hc, L);
      else if (k < T.out0) L.copy(coverAt(cv, ce, 1, A)).lerp(box, eio(T._out0, T.out0, k));
      else if (k < T.out1) L.copy(box);
      else if (k < T.new0) {
        // down to the pouch with the empty box, back up with the fresh one
        this.hold(0, A); A.x -= 0.05; A.y -= 0.3; A.z += 0.05;
        const mid = (T._new0 + T.new0) / 2;
        L.copy(box).lerp(A, eio(T._new0, mid, k) - eo(mid, T.new0, k));
      }
      else if (k < T._belt) L.copy(box);
      else if (k < T.belt) L.copy(box).lerp(A.set(-0.05, 0.05, -0.13), eio(T._belt, T.belt, k));
      else if (k < T.s0) L.copy(A.set(-0.05, 0.05, -0.13)).lerp(coverAt(cv, ce, 1, B), eio(T._s0, T.s0, k));
      else if (k < T._b0) coverAt(cv, ce, hc, L);
      else {
        B.copy(ud.bolt ? this.dGrab : fh);
        if (k < T.b0) L.copy(coverAt(cv, ce, 0, A)).lerp(B, eio(T._b0, T.b0, k));
        else if (k < T._e) { L.copy(B); L.z += P.bolt; }
        else L.copy(B).lerp(fh, eio(T._e, T.e, k));
      }
      P.lh = L;
      this.cross(k, T.c1, 'boltback'); this.cross(k, T._out1 + 0.05 * sec, 'magout'); this.cross(k, T.out1, 'dropmag');
      this.cross(k, T.seat, 'magin'); this.cross(k, T.belt, 'shell'); this.cross(k, T.s1, 'boltfwd');
      this.cross(k, T.b1, 'boltback'); this.cross(k, T.b2, 'boltfwd');
    }
    return P;
  }
  // Box-magazine reload (pistols, rifles, SMGs, snipers, MAG-7): grab the mag (the gun tilts and rolls toward
  // the hand), a short grasp, yank it out (the gun bobs as the weight leaves) and drop it, hand to the pouch,
  // the fresh mag comes up fast and slams home (jolt), then — only when the gun ran dry — close the action.
  // support-hand point on the magazine, d along the removal direction from the seated position
  hold(d, out) { return out.copy(this.magHome).add(this.magHand).addScaledVector(this.magDirV, d); }
  magFlow(kind, k, ud) {
    const P = this.P, R = this.R, sec = this.sec, L = this.tL, A = this.tA, B = this.tB, H = this.tH, fh = this.foreHome;
    const empty = this.rkEmpty, rel = empty ? R.rel : 'none', T = rel === 'none' ? this.TT : this.TE, pis = kind === 'pistol', hk = rel === 'hk' && !!ud.bolt;
    const lift = eo(0, T.g + 0.08 * sec, k) * (1 - sm(T.e - 0.08 * sec, T.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
    P.tilt = lift; P.roll = lift;
    if (this.magDirV.y > 0.3) { P.tilt = -0.9 * lift; P.roll = 0.5 * lift; }   // a magazine on top: the gun sinks, the hand above it stays below the crosshair
    if (empty && R.lock) P.lock = 1;   // the action stayed open on the last shot; released below
    // HK pattern: before touching the mag the handle is yanked up / back and locked (it stays there)
    let lockedUp = 0;
    if (hk) {
      lockedUp = ei(T._l1, T.l1, k);
      if (k < T.b1) P.bolt = 0.045 * lockedUp;
    }
    // --- the magazine
    const magOut = 0.16;
    if (k < T.o) { P.magOut = magOut * ei(T._o, T.o, k); P.magRock = R.rock ? 0.3 * sm(T._o, T._o + (T.o - T._o) * 0.5, k) : 0; }
    else if (k < T._n) { P.magVis = false; P.magOut = magOut; }
    else if (k < T._s) { P.magOut = 0.2 - 0.175 * eo(T._n, T.n, k); P.magRock = R.rock ? 0.3 : 0; }
    else { const seat = ei(T._s, T.s, k); P.magOut = 0.025 * (1 - seat); P.magRock = R.rock ? 0.3 * (1 - seat) : 0; }
    P.drop = jolt(T.o, 0.22 * sec, k);                            // the weight leaves: the gun bobs up and rolls
    P.jolt = (pis ? 0.7 : 1) * jolt(T.s, 0.14 * sec, k);          // the slam: it snaps back down
    // --- the support hand
    this.hold(P.magOut - 0.03, H);                               // riding the mag
    const pouch = this.hold(0, A); pouch.x -= this.magDirV.y > 0.3 ? 0.16 : 0.04; pouch.y -= 0.3; pouch.z += 0.03;   // belt pouch: below, off the screen
    if (hk && k < T.g) {
      // to the handle, yank it up and lock it, then down to the mag
      B.copy(ud.bolt ? ud.bolt.userData.home : fh); B.x -= 0.02; B.z += 0.02;
      if (k < T.l0) L.copy(fh).lerp(B, soft(0, T.l0, k));
      else if (k < T._g) { L.copy(B); L.z += P.bolt; L.y += 0.02 * lockedUp; }
      else { B.z += P.bolt; B.y += 0.02; L.copy(B).lerp(H, eio(T._g, T.g, k)); }
    } else if (k < T.g) L.copy(fh).lerp(H, soft(0, T.g, k));
    else if (k < T.o) L.copy(H);
    else if (k < T.a) L.copy(H).lerp(pouch, eio(T._a, T.a, k));
    else if (k < T.n) L.copy(pouch).lerp(H, eo(T._n, T.n, k));
    else if (k < T.s) L.copy(H);
    else if (rel === 'none') {
      // tactical: a pat on the base plate, back to the fore-end
      L.copy(H); L.y -= 0.012 * jolt(T.s + 0.1 * sec, 0.16 * sec, k);
      L.lerp(fh, eio(T._e, T.e, k));
    } else if (rel === 'slide' || rel === 'knob' || rel === 'boltrel') {
      // thumb on the release: slide stop (left side of the slide), TEC-9 bolt knob, AR bolt catch — a quick
      // press and the slide / bolt flies home
      if (rel === 'slide' && ud.slide) { B.copy(ud.slide.userData.home); B.x -= 0.025; B.y -= 0.01; B.z += 0.06; }
      else if (rel === 'knob' && ud.bolt) { B.copy(ud.bolt.userData.home); B.x -= 0.015; B.z += 0.03; }
      else { B.copy(ud.mag ? ud.mag.userData.home : fh); B.x -= 0.04; B.y += 0.05; B.z += 0.03; }
      const press = ei(T._b1, T.b1, k) * (1 - eo(T._b2, T.b2, k)); if (rel === 'knob') P.tilt = lift * (1 - eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)));   // (the hand reaches over: below the crosshair)
      if (rel !== 'boltrel' || R.lock) P.lock = 1 - eo(T.b1, T.b1 + 0.04 * sec, k);   // (an AR handle does not move on lock-back)
      B.z += (rel === 'boltrel' ? 0 : 0.03) * P.lock;   // the thumb rides the locked-back slide / knob
      P.jolt += 0.9 * jolt(T.b1 + 0.02 * sec, 0.12 * sec, k);
      if (k < T.b0) L.copy(H).lerp(B, eio(T._b0, T.b0, k));
      else if (k < T._e) { L.copy(B); L.x -= 0.012 * press; L.y -= 0.004 * press; }
      else L.copy(B).lerp(fh, eio(T._e, T.e, k));
      this.cross(k, T.b1, rel === 'boltrel' ? 'boltrelease' : 'sliderelease');
    } else if (rel === 'rack' || rel === 'hk') {
      // charging handle: a hard flick back (the hand lets go at the rear), the handle slams forward on its
      // own — or, locked open, one slap sends it
      const bh = ud.bolt ? ud.bolt.userData.home : fh, side = bh.x < 0 ? -1 : 1;
      B.copy(ud.bolt ? this.dGrab : fh);   // where the draw takes hold of it
      // a handle on the right side: the gun rolls the other way and sinks, so the hand reaches over the top below the crosshair
      if (side > 0) { const flip = eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)); P.roll = lift * (1 - flip) - 0.9 * flip; P.tilt = lift * (1 - 1.7 * flip); } else P.tilt *= (1 - 0.7 * eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)));
      const travel = R.lock || hk ? 0.05 : pis ? 0.04 : 0.06;
      let z, hz;
      if (R.lock || hk) {
        // locked open: one release; the HK handle is driven through P.bolt only (it is not a lock-back part)
        const rl = 1 - eo(T.b1, T.b1 + 0.04 * sec, k);
        if (hk) { z = P.bolt = 0.045 * rl; } else { P.lock = rl; z = 0.05 * rl; }
        hz = z; P.jolt += 0.9 * jolt(T.b1 + 0.02 * sec, 0.12 * sec, k);
      } else {
        const pull = ei(T._b1, T.b1, k);
        z = P.bolt = travel * (pull - ei(T._b2, T.b2, k)); hz = travel * pull;
        P.jolt += 0.4 * jolt(T.b1, 0.1 * sec, k) + 0.7 * jolt(T.b2, 0.12 * sec, k);
      }
      B.z += hz; if (hk) B.y += 0.45 * z;   // the hand point rides the handle (locked back / pulled)
      if (k < T.b0) L.copy(H).lerp(B, eio(T._b0, T.b0, k));
      else if (k < T._e) L.copy(B);
      else L.copy(B).lerp(fh, eio(T._e, T.e, k));
      if (R.lock || hk) this.cross(k, T.b1, 'boltrelease');
      else { this.cross(k, T.b1, 'boltback'); this.cross(k, T.b2, 'boltfwd'); }
    } else if (rel === 'bolt') {
      // bolt action: lift the handle, pull the bolt back, shove it home, lock it down — four snaps with a
      // beat between them; the hand rides the handle
      const lift2 = ei(T._u, T.u, k) - ei(T._b2, T.b2, k);
      const back = ei(T._b1, T.b1, k) - ei(T._f, T.f, k);
      P.boltRot = lift2; P.bolt = 0.08 * back;
      P.jolt += 0.4 * jolt(T.u, 0.1 * sec, k) + 0.6 * jolt(T.b1, 0.12 * sec, k) + 0.6 * jolt(T.f, 0.12 * sec, k) + 0.5 * jolt(T.b2, 0.12 * sec, k);
      B.copy(ud.bolt ? ud.bolt.userData.home : fh); B.x += 0.06; B.z += 0.02;
      const flip = eio(T._b0, T.b0, k) * (1 - eio(T._e, T.e, k)); P.roll = lift * (1 - flip) - 0.6 * flip;   // right side up for the bolt
      if (k < T.b0) L.copy(H).lerp(B, eio(T._b0, T.b0, k));
      else if (k < T._e) { L.copy(B); L.z += P.bolt; L.y += 0.035 * lift2; L.x -= 0.02 * lift2; }
      else L.copy(B).lerp(fh, eio(T._e, T.e, k));
      this.cross(k, T.b1, 'boltback'); this.cross(k, T.f, 'boltfwd');
    } else if (rel === 'pump') {
      // MAG-7: back on the pump, rack it hard
      P.pump = 0.07 * (ei(T._b1, T.b1, k) - ei(T._b2, T.b2, k)); P.jolt += 0.5 * jolt(T.b1, 0.1 * sec, k) + 0.6 * jolt(T.b2, 0.12 * sec, k);
      if (k < T.b0) L.copy(H).lerp(fh, eio(T._b0, T.b0, k)); else { L.copy(fh); L.z += P.pump; }
      this.cross(k, T.b1, 'pumpback'); this.cross(k, T.b2, 'pumpfwd');
    }
    P.lh = L;
    // the mag hand turns to present the fresh mag to the well (a wrist twist on the rock-in mags)
    P.lhRot = 0.25 * sm(T._n, T.n, k) * (1 - sm(T._s, T.s, k)) + (R.rock ? 1.2 * P.magRock : 0);
    if (hk) this.cross(k, T.l1, 'boltback');
    this.cross(k, T.g, 'magrelease'); this.cross(k, T.o - 0.05 * sec, 'magout'); this.cross(k, T.o, 'dropmag');
    this.cross(k, T.s, 'magin'); if (rel === 'none') this.cross(k, T.s + 0.1 * sec, 'magtap');
  }
  // Dual Berettas reload, per gun (i = 0 right, 1 left, which lags a little), kept on screen: both roll inward and
  // the empties slide out and fall (held long enough to see them go), the guns dip to the belt for the fresh mags
  // (shallow: the slides stay in view, muzzles down and spread a little), come back up with the new mags sliding
  // home (a seat jolt), then the slides snap forward on an empty reload and the guns settle with a small kick-up.
  dualPose(k, i) {
    const T = this.rkEmpty ? this.TE : this.TT, sec = this.sec, u = k - i * 0.12 * sec, s = i ? -1 : 1;
    const tilt = eo(0, T.g, u) * (1 - eio(T._a, T.a, u)), down = eio(T._a, T.a, u) * (1 - eio(T._n, T.n, u));
    const seat = jolt(T.s - 0.02 * sec, 0.2 * sec, u), snap = this.rkEmpty ? jolt(T.b1, 0.22 * sec, u) : 0;
    const settle = eo(T._e, T.e, u) * (1 - eio(T.e, T.e + 0.08 * sec, u));   // a brief roll-out as the guns come back to the hold
    let magOut = 0, magVis = true;
    if (u < T.o) magOut = 0.12 * ei(T._o, T.o, u);
    else if (u < T._n) magVis = false;
    else magOut = 0.1 * (1 - eo(T._n, T.n, u)) * (1 - ei(T._s, T.s, u));
    const rel = this.rkEmpty ? 1 - eo(T.b1, T.b1 + 0.04 * sec, u) : 0;   // slides locked back until the release
    const D = this.D[i];
    D.x = s * 0.035 * down;
    D.y = 0.03 * tilt - 0.13 * down + 0.012 * seat + 0.01 * snap;
    D.rx = 0.3 * tilt - 0.55 * down + 0.06 * seat + 0.07 * snap + 0.02 * jolt(T.o, 0.2 * sec, u) + 0.05 * settle;
    D.rz = s * (0.65 * tilt + 0.25 * down - 0.12 * settle);
    D.magOut = magOut; D.magVis = magVis; D.slide = 0.03 * rel;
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
    const draw = 1 - Math.pow(1 - this.drawT, 4), drawRoll = Math.sin(Math.min(1, this.drawT) * Math.PI) * 0.3 + (1 - draw) * 0.3, drawSettle = jolt(0.6, 0.38, this.drawT);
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
    if (kind === 'mg') { rz -= 0.14; ry += 0.04; y -= mv * 0.012; }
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
    let wristX = 0, flexX = 0, cut = 0;
    if (this.melee) {
      this.melee.t += dt;
      const mu = Math.min(1, this.melee.t / this.melee.dur), o = track(this.melee.track, mu);
      for (let i = 0; i < 6; i++) dlt[i] += o[i];
      // knife module extras: wrist roll about the forearm (view.meleeWrist), wrist bend in the screen plane (view.meleeFlex)
      const mw = this.view.meleeWrist && this.view.meleeWrist[this.melee.name], mx = this.view.meleeFlex && this.view.meleeFlex[this.melee.name];
      if (mw) wristX = keyAt(mw, mu);
      if (mx) flexX = keyAt(mx, mu);
      if (this.view.slashHold && this.melee.name !== 'stab') cut = 1 - sm(0.6, 1, mu);
      if (this.melee.t >= this.melee.dur) this.melee = null;
    }
    // a light slash holds the knife its own way (view.slashHold): taken in 0.06 s, given back as the slash runs out
    { const k = this.holdK || 0, m = dt / 0.06; cut = this.holdK = kind === 'knife' ? k + Math.max(-m, Math.min(m, cut - k)) : 0; }
    if (cut) { const a = this.view.slashHold?.rot, r = this.view.rot; if (a) { rx += (a[0] - r[0]) * cut; ry += (a[1] - r[1]) * cut; rz += (a[2] - r[2]) * cut; } }
    if (this.wristAx) this.setWrist(wristX, flexX, cut);
    if (this.inspT >= 0) {
      if (st.reload >= 0) this.inspT = -1;
      else {
        this.inspT += dt;
        const u = Math.min(1, this.inspT / this.inspDur);
        const o = track(kind === 'knife' ? this.tracks.inspectKnife : this.dual ? TRACKS.inspectDual : kind === 'pistol' ? TRACKS.inspectPistol : this.gun.userData.grip?.rx < -0.7 ? TRACKS.inspectStock : TRACKS.inspect, u);
        for (let i = 0; i < 6; i++) dlt[i] += o[i];
        if (kind === 'knife') {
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
    // mag ran dry is sampled when the reload starts (a tactical reload skips closing the action).
    if (st.reload < 0 || !W.reload) this.rk = -1;
    else if (this.rk < 0 || Math.abs(this.rk - st.reload) > 0.12) {
      // a new reload (or one restarted between two snapshots): sample the empty flag, replay the stages
      if (this.rk < 0 || st.reload < this.rk - 0.12) { this.rkEmpty = st.empty !== false; this.lastRk = -1; }
      this.rk = st.reload;
    }
    else this.rk = Math.min(1, this.rk + dt / W.reload);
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
      this.camPitch += 0.012 * P.tilt + 0.006 * P.jolt - 0.003 * P.drop; this.camRoll += -0.01 * P.roll * tk + 0.004 * P.jolt - 0.003 * P.drop;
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
          ud.bolt.position.z += 0.08 * pull + (P ? P.bolt : 0) + Q.bolt;
        } else {
          const lz = this.R.rel === 'knob' ? 0.035 : 0.05;
          const rest = lz * lock;
          ud.bolt.position.z += Math.max(ud.boltFire === 0 ? 0 : 0.05 * pulse(s, 0.07), rest) + (P ? P.bolt : 0) + drawOff(Q.bolt, rest);
        }
      }
      if (ud.carrier) { const tr = ud.carrierTravel || 0.05; ud.carrier.position.copy(ud.carrier.userData.home); ud.carrier.position.z += Math.max(tr * pulse(s, 0.07), tr * lock); }   // the bolt slab of an AR / carrier cycling with the shots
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
    if (kind === 'grenade') {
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
    liveArms(this, kind, dt);
    if (this.flashT > 0) { this.flashT -= Math.min(dt, 0.04); if (this.flashT <= 0) this.flash.visible = false; }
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
  dualRest(i, dt) { const D = this.D[i], f = Math.exp(-dt * 14); D.x *= f; D.y *= f; D.rx *= f; D.rz *= f; D.magOut = 0; D.magVis = true; D.slide = 0; return D; }
  updateDual(Q, dt) {
    const guns = [this.gun, this.gun2], k = this.rk, tw = Q.dual;   // tw: the draw's inward twirl
    for (let i = 0; i < 2; i++) {
      const g = guns[i], gu = g.userData, sT = i ? this.shotT2 : this.shotT, kk = i ? this.kick2 : this.kick1;
      const D = k >= 0 ? this.dualPose(k, i) : this.dualRest(i, dt);
      if (k >= 0) {
        const T = this.rkEmpty ? this.TE : this.TT, sec = this.sec, off = i * 0.12 * sec;
        this.cross(k, T.g + off, 'magrelease'); this.cross(k, T.o - 0.05 * sec + off, 'magout'); this.cross(k, T.o + off, 'dropmag', g);
        this.cross(k, T.s + off, 'magin'); if (this.rkEmpty) this.cross(k, T.b1 + off, 'sliderelease');
      }
      g.position.copy(this.gunHome[i]);
      g.position.z += kk * 0.05; g.position.y += kk * 0.01 + D.y + 0.02 * tw; g.position.x += D.x;
      g.rotation.set(kk * 0.14 + D.rx + 0.25 * tw, i ? -0.05 : 0.05, (i ? 1 : -1) * kk * 0.04 + D.rz + (i ? -0.7 : 0.7) * tw);
      if (gu.slide) { gu.slide.position.copy(gu.slide.userData.home); gu.slide.position.z += Math.max(0.035 * pulse(sT, 0.08), 0.03 * (k >= 0 ? 0 : this.lockK)) + D.slide; }
      if (gu.mag) { gu.mag.position.copy(gu.mag.userData.home).addScaledVector(DOWN, D.magOut); gu.mag.visible = D.magVis; }
    }
    if (k >= 0) this.lastRk = k;
  }
}
