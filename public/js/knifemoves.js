// Every knife but the karambit and the talon (those: knifeswing.js, twirl.js), and the grenades: the hold, draws, inspects, attacks and throws are keyed after
// CS2's, frame by frame. What is keyed is the HAND, in view space; the knife or grenade is in the fist, and tracks of its own turn it in the open hand or move its parts.
//
// guns/knives/<id>.js: view.moves = {
//   rest: key,                         the hold; every move ends in it
//   draw: move | [moves], inspect: move | [moves]    (several: one at random, not the same twice running)
//   slash: [first, second], stab: move
//   fingers: { name: { index: [3 angles], middle, ring, pinky: [..], thumb: [5 angles] } }     more finger poses (deg; missing ones: as in 'open')
//   pivot: [x, y, z]                   what `turn` turns about (gun space); a move may have its own }
// key: { at: the knuckle of the middle finger; b: the way the blade points, c: the way its edge faces (of a knife held in the closed fist;
//        left out: as the straightest wrist has it, given e);
//        or instead of b, c:  z: from the knuckles to the wrist, k: from the little finger to the index finger;  e: the way the forearm goes on from the wrist }
//        camera space: x right, y up, -z ahead, metres. SCREEN(fx, fy, depth) (knifehold.js) gives `at` from a place on the picture
// move: { dur, hand: [[t, key], ...], and any of
//   turn:   [[t, turns], ...]          the knife about X through the pivot (+: the point goes back, towards the eye side of the hand, over the top)
//   roll:   [[t, turns], ...]          the knife about its handle
//   shift:  [[t, [x, y, z]], ...]      the knife out of the hand (gun space)
//   parts:  { name: [[t, angle], ...] }   userData.parts[name] about X (radians; 0 = as built)
//   fingers: [[t, name], ...]          'fist' (closed), 'open', or one of moves.fingers; from key to key they change over
//   cues:   [[t, sound], ...]          only sounds the game has: knifeflip, knifecatch, knifedraw
//   lift:   [[t, [x, y, z]], ...]      the same in camera space (tossed up: y)      tip: [[t, turns], ...]   about Z
//   loop:   [a, b]                     (inspect) goes round from b to a again while its key is held: the pose at b must be the one at a
//   rev: true                         the knife the other way round in the fist (the blade out at the little finger) all through the move; b: still the way the blade points
//   back: t                            (attacks) after the last key it is out of view; from t on it comes up into the hold again
//   stay: t                            the inspect waits here while its key is held }
//
// guns/<grenade>.js: view.moves as above, without slash and stab; b, c in its keys: the way the grenade's top (+Y) and its -Z side point (nade = the whole grenade). And
//   pin: move      LMB or RMB goes down; its last key is held until the button is let go. pinOut: t: from then on the pin is in the left hand
//   throw, lob     the button is let go (LMB, RMB): the grenade is gone already, only the hands are seen. At THROWN s the next weapon comes up
//   a move's left: { hand: [[t, key], ...], fingers: [[t, name], ...] }      the left hand, keys with z, k and e; without it that hand is out of view (AWAY).
//                  its finger poses: 'fist' = half open, the others as for the right hand (moves.fingers)
//   restLeft: key  the left hand while the grenade is just held (left out: out of view)
//   prop: () => Object3D       what the left hand carries (in the left hand's group: see leftFrame)
//   frame(vm, { S, src, t, dt, held })     called once a frame after everything stands
import * as THREE from 'three';
import { gunView } from './guns/index.js';
import { SLASH, STAB, low } from './knifehold.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// ---- finger poses (arms.js solves them with the hand where the fist has it); 'open' is there for every knife
const OPEN = { index: [22, 28, 14], middle: [26, 34, 18], ring: [32, 40, 22], pinky: [36, 44, 24], thumb: [4, -18, 0, 6, 8] };
export const THROWN = 0.28;   // s after the release until the next weapon may come up: the arm has swept through the picture
export function fingerPoses(id) {
  const M = gunView(id)?.moves; if (!M) return null;
  const out = {}; for (const [n, f] of Object.entries({ open: {}, ...M.fingers })) out[n] = { ...OPEN, ...f };
  return out;
}

// ---- keys -> the frame of a knife held in the fist, and its knuckle in that frame (n0)
const frame = (a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new V3().crossVectors(x, y))); };
const turnTo = (a1, a2, b1, b2) => frame(b1, b2).multiply(frame(a1, a2).invert());
function setup(vm) {
  const arm = vm.rh?.userData.arm || null, h = vm.rhHome, tilt = new Q4().setFromAxisAngle(X, h.rx), M = vm.view.moves;
  const km = { arm, M, n0: h.pos.clone(), on: tilt.clone(), z: Z.clone(), k: Y.clone(), keys: new Map(), S: null, src: null, last: -1, ft: 9, lastT: -1 };
  if (arm) { const f = arm.poses[0], c = arm.knuckles(); km.on.multiply(f.q); km.z.applyQuaternion(arm.rest); km.k = c.k; km.n0 = f.p.clone().add(c.at.clone().applyQuaternion(f.q)).applyQuaternion(tilt).add(h.pos); }
  km.off = km.on.clone().invert(); km.n1 = km.n0;
  if (arm?.name.rev !== undefined) { const f = arm.poses[arm.name.rev]; km.n1 = f.p.clone().add(arm.knuckles().at.applyQuaternion(f.q)).applyQuaternion(tilt).add(h.pos); }
  km.names = arm ? arm.poses.map((_, i) => Object.keys(arm.name).find(n => arm.name[n] === i)) : ['fist']; km.names[0] = 'fist';
  km.partNames = Object.keys(vm.gun.userData.parts || {});
  if (vm.gun.userData.nade) leftSetup(vm, km);
  km.e = new V3(0, 0, 1); km.cur = state(km); km.from = state(km); km.rest = key(km, 0, M.rest); return km;
}
const state = (km) => ({ at: new V3(), q: new Q4(), e: new V3(0, 0, 1), shift: new V3(), lift: new V3(), turn: 0, roll: 0, tip: 0, parts: Object.fromEntries(km.partNames.map(n => [n, 0])), w: km.names.map((_, i) => i ? 0 : 1), pivot: new V3(), n: km.n0.clone() });
// without c: the edge goes where the wrist stays straightest (HOLDS.blade: the edge on the side of the fingers)
const edge = (b, e) => { b.normalize(); const x = e.clone().negate(); x.addScaledVector(b, -x.dot(b)).normalize(); return x; };
function key(km, t, o, rev) {
  const v = (a) => new V3(...a), sg = rev ? -1 : 1;
  return { t, at: v(o.at), e: v(o.e || km.M.rest.e).normalize(), q: o.b ? turnTo(Y, Z.clone().negate(), v(o.b).multiplyScalar(sg), o.c ? v(o.c).multiplyScalar(sg) : edge(v(o.b), v(o.e))) : turnTo(km.z, km.k, v(o.z), v(o.k)).multiply(km.off) };
}
function keysOf(km, S) {
  let K = km.keys.get(S); if (K) return K;
  K = S.hand.map(([t, o]) => key(km, t, o, S.rev));
  for (let i = 0; i < K.length; i++) if (K[i].q.dot(i ? K[i - 1].q : km.rest.q) < 0) { const q = K[i].q; q.set(-q.x, -q.y, -q.z, -q.w); }
  km.keys.set(S, K); return K;
}
// after an attack that left the screen: up from below into the hold
const backOf = (km, S) => { let B = km.keys.get('back' + S.back); if (!B) km.keys.set('back' + S.back, B = { dur: S.dur, hand: [[S.back, low(km.M.rest, 0, -0.26)], [S.back + 0.28, km.M.rest], [S.dur + 0.01, km.M.rest]] }); return B; };
// smooth through the keys; `tight` (attacks): never past them
function curve(K, t, f, cs, out, tight) {
  const n = K.length - 1; if (n < 1) return out.copy(K[0][f]); let i = 0; while (i < n - 1 && t > K[i + 1].t) i++;
  const h = K[i + 1].t - K[i].t || 1e-6, u = clamp01((t - K[i].t) / h), u2 = u * u, u3 = u2 * u, sl = (j, c) => (K[j + 1][f][c] - K[j][f][c]) / (K[j + 1].t - K[j].t || 1e-6);
  const m = tight ? (j, c) => { if (!j || j === n) return 0; const a = sl(j - 1, c), b = sl(j, c); return a * b <= 0 ? 0 : 2 * a * b / (a + b); } : (j, c) => { const a = Math.max(0, j - 1), b = Math.min(n, j + 1); return (K[b][f][c] - K[a][f][c]) / (K[b].t - K[a].t); };
  for (const c of cs) out[c] = (2 * u3 - 3 * u2 + 1) * K[i][f][c] + (u3 - 2 * u2 + u) * h * m(i, c) + (3 * u2 - 2 * u3) * K[i + 1][f][c] + (u3 - u2) * h * m(i + 1, c);
  return out;
}
// a track of [t, number] (monotone cubic, flat at both ends)
function along(K, t, at = (v) => v) {
  if (!K) return 0; const n = K.length - 1; if (t <= K[0][0]) return at(K[0][1]); if (t >= K[n][0]) return at(K[n][1]);
  let i = 0; while (t > K[i + 1][0]) i++;
  const s = (j) => (at(K[j + 1][1]) - at(K[j][1])) / (K[j + 1][0] - K[j][0]), m = (j) => { if (j === 0 || j === n) return 0; const a = s(j - 1), b = s(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * at(K[i][1]) + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * at(K[i + 1][1]) + (u3 - u2) * h * m(i + 1);
}
// ---- the left hand (grenades): its own keys, out of view unless a move wants it
const AWAY = { at: [-0.24, -0.46, -0.36], z: [-0.45, -0.6, 0.66], k: [0.5, 0.45, 0.74], e: [-0.45, -0.62, 0.64] };
function leftSetup(vm, km) {
  const arm = vm.lh?.userData.arm || null, L = km.L = { arm, z: Z.clone(), k: Y.clone(), n: new V3(), inv: new Q4(), names: ['fist'], keys: new Map(), src: null, ft: 9 };
  if (arm) {
    const f = arm.poses[0], c = arm.knuckles(); L.z.applyQuaternion(arm.rest); L.k = c.k; L.inv.copy(f.q).invert(); L.n.copy(c.at).applyQuaternion(f.q).add(f.p);
    L.names = arm.poses.map((_, i) => Object.keys(arm.name).find(n => arm.name[n] === i).replace('L:', '')); L.names[0] = 'fist';
  }
  const st = () => ({ at: new V3(), q: new Q4(), e: new V3(0, 0, 1), w: L.names.map((_, i) => i ? 0 : 1) }); L.cur = st(); L.from = st(); L.e = new V3(0, 0, 1);
  L.away = leftKey(L, 0, AWAY); L.rest = km.M.restLeft ? leftKey(L, 0, km.M.restLeft) : L.away; L.gone = L.away.at;
  const pin = vm.gun.userData.pin; if (pin) L.pin = { o: pin, by: pin.parent, p: pin.position.clone(), q: pin.quaternion.clone(), out: false };
  if (km.M.prop && vm.lh && !vm.lh.userData.prop) vm.lh.add(vm.lh.userData.prop = km.M.prop());
}
function leftKey(L, t, o) { const v = (a) => new V3(...a); return { t, at: v(o.at), e: v(o.e || o.z).normalize(), q: turnTo(L.z, L.k, v(o.z), v(o.k)) }; }
// the pull pin goes over into the left hand, and back into the grenade
function pinTo(vm, P, out) {
  if (P.out === out) return; P.out = out; const o = P.o;
  if (!out) { P.by.add(o); o.position.copy(P.p); o.quaternion.copy(P.q); return; }
  vm.lh.updateWorldMatrix(true, false); o.updateWorldMatrix(true, false); const m = new THREE.Matrix4().copy(vm.lh.matrixWorld).invert().multiply(o.matrixWorld);
  vm.lh.add(o); m.decompose(o.position, o.quaternion, o.scale);
}
function leftPose(vm, km, S, src, t, dt, fresh, o, oq) {
  const L = km.L, c = L.cur, T = S?.left, g = vm.lh, h = vm.holder; if (!g) return;
  if (fresh) { const f = L.from; f.at.copy(c.at); f.q.copy(c.q); f.e.copy(c.e); f.w.splice(0, 99, ...c.w); L.ft = L.seen && src !== 'draw' ? 0 : 9; L.in = Math.max(0.05, src === 'rest' || src === 'throw' ? 0.22 : km.in); } else L.ft += dt;
  L.seen = true; c.w.fill(0);
  if (T) {
    let K = L.keys.get(T); if (!K) { K = T.hand.map(([t, q]) => leftKey(L, t, q)); for (let i = 1; i < K.length; i++) if (K[i].q.dot(K[i - 1].q) < 0) { const q = K[i].q; q.set(-q.x, -q.y, -q.z, -q.w); } L.keys.set(T, K); }
    curve(K, t, 'at', XYZ, c.at, S.tight); curve(K, t, 'q', XYZW, c.q, S.tight).normalize(); curve(K, t, 'e', XYZ, c.e, S.tight).normalize(); mixNames(L.names, T.fingers, t, c.w);
  } else { const k = src === 'throw' ? L.away : L.rest; c.at.copy(k.at); c.q.copy(k.q); c.e.copy(k.e); c.w[0] = 1; }
  if (L.ft < L.in) { const u = ease(0, L.in, L.ft), v = 1 - u, f = L.from; c.at.lerp(f.at, v); c.q.slerp(f.q, v); c.e.lerp(f.e, v).normalize(); for (let i = 0; i < c.w.length; i++) c.w[i] += (f.w[i] - c.w[i]) * v; }
  g.visible = c.at.distanceToSquared(L.gone) > 1e-6;
  // in the gun's frame (it stands still in the holder)
  Q.copy(h.quaternion).invert(); g.quaternion.copy(Q).multiply(oq).multiply(c.q).multiply(L.inv); V.copy(c.at).sub(km.rest.at).applyQuaternion(oq).add(o).sub(h.position).applyQuaternion(Q).divideScalar(h.scale.x);
  g.position.copy(L.n).applyQuaternion(g.quaternion).negate().add(V);
  L.e.copy(c.e).applyQuaternion(oq);
  if (L.arm) { const w = L.arm.w; let d = 0; for (let i = 0; i < w.length; i++) { d += Math.abs(w[i] - c.w[i]); w[i] = c.w[i]; } if (d > 1e-5) L.arm.apply(); }
}
// the finger poses at t: from key to key they change over
function mixNames(names, F, t, w) {
  if (!F) { w[0] = 1; return; }
  let i = 0; while (i < F.length - 1 && t >= F[i + 1][0]) i++; const a = Math.max(0, names.indexOf(F[i][1])), b = i < F.length - 1 ? Math.max(0, names.indexOf(F[i + 1][1])) : a, u = a === b ? 0 : ease(F[i][0], F[i + 1][0], t); w[a] += 1 - u; w[b] += u;
}
const XYZ = ['x', 'y', 'z'], XYZW = ['x', 'y', 'z', 'w'], pick = [(v) => v[0], (v) => v[1], (v) => v[2]];

// ---- what viewmodel.js asks for
const one = (vm, name, S) => { if (!Array.isArray(S)) return S; const L = vm.moveVar ||= {}, n = S.length; let i = L[name] === undefined ? Math.floor(Math.random() * n) : (L[name] + 1 + Math.floor(Math.random() * (n - 1))) % n; if (vm.forceVar !== undefined) i = vm.forceVar % n; L[name] = i; return S[i]; };
export const pickMove = (vm, name) => one(vm, name, vm.view.moves[name]);
export function attack(vm, name) { const M = vm.view.moves, S = name === 'stab' ? M.stab || STAB : (M.slash || SLASH)[name === 'slashL' ? 1 : 0]; return { t: 0, dur: S.dur, name, S }; }

const V = new V3(), Q = new Q4(), QT = new Q4(), IN = { melee: 0.02, back: 0, draw: 0.05, inspect: 0.12, rest: 0.2, pin: 0.07, throw: 0.02 }, wrap = (a) => a - Math.round(a);
// once a frame, after the pose is built (the holder = the resting place plus sway, bob, landing ...) and before the arms are aimed
export function movePose(vm, dt) {
  const km = vm.km?.arm === (vm.rh?.userData.arm || null) && vm.km.M === vm.view.moves ? vm.km : vm.km = setup(vm), M = km.M, c = km.cur, h = vm.holder, s = h.scale.x;
  // which move, and where in it
  let S = null, t = 0, src = 'rest', tag = null;
  if (vm.throwT < 0.5 && M.throw) { S = vm.throwLow && M.lob || M.throw; t = vm.throwT; src = 'throw'; tag = S; }
  else if (vm.primed && M.pin) { S = M.pin; t = Math.min(vm.pinT, S.dur); src = 'pin'; tag = S; }
  else if (vm.melee?.S) { S = vm.melee.S; t = vm.melee.t; src = 'melee'; tag = vm.melee; if (S.back && t > S.hand[S.hand.length - 1][0]) { S = tag = backOf(km, S); src = 'back'; } }
  else if (vm.drawLive && vm.drawFull) { S = vm.drawMove; t = vm.dk * S.dur; src = 'draw'; tag = S; }
  else if (vm.inspT >= 0 && vm.inspMove) {
    S = vm.inspMove; src = 'inspect'; tag = S;
    if (vm.inspectHeld && S.stay !== undefined && vm.inspT > S.stay && vm.inspT - dt <= S.stay + 1e-6) vm.inspT = S.stay;
    if (vm.inspectHeld && S.loop && vm.inspT >= S.loop[1]) { const d = S.loop[1] - S.loop[0]; vm.inspT -= d; km.lastT -= d; }
    t = vm.inspT;
    if (S.cues && t > km.lastT) for (const [at, n] of S.cues) if (km.lastT < at && t >= at && t - km.lastT < 0.2) vm.sound(n);
  }
  // another one, or the same from its start again: on from the pose it has now
  const fresh = tag !== km.tag || t < km.lastT - 1e-4 && src !== 'rest';
  if (fresh) {
    const f = km.from; f.at.copy(c.at); f.q.copy(c.q); f.e.copy(c.e); f.shift.copy(c.shift); f.lift.copy(c.lift); f.tip = wrap(c.tip); f.turn = wrap(c.turn); f.roll = wrap(c.roll); f.pivot.copy(c.pivot); f.n.copy(c.n); Object.assign(f.parts, c.parts); for (let i = 0; i < c.w.length; i++) f.w[i] = c.w[i];
    km.ft = km.seen && src !== 'draw' ? 0 : 9; km.tag = tag; km.src = src; km.in = src === 'rest' && km.done ? 0.05 : IN[src];
    if (src === 'throw' && km.L && c.at.y > -0.3 && c.at.y < 0.2) km.in = 0.075;   // (let go before the arm was back: one flick from where the hand is)
  } else km.ft += dt;
  km.seen = true; km.lastT = S ? t : -1; km.done = !!S && t > S.dur - 0.05;
  c.n.copy(S?.rev ? km.n1 : km.n0);
  c.pivot.fromArray(S?.pivot || !S?.rev && M.pivot || [0, 0, 0]);
  if (S) {
    const K = keysOf(km, S), tight = src === 'melee' || src === 'back' || S.tight;
    curve(K, t, 'at', XYZ, c.at, tight); curve(K, t, 'q', XYZW, c.q, tight).normalize(); curve(K, t, 'e', XYZ, c.e, tight).normalize();
    c.turn = along(S.turn, t) + (S.rev ? 0.5 : 0); c.roll = along(S.roll, t); if (S.shift) XYZ.forEach((a, i) => { c.shift[a] = along(S.shift, t, pick[i]); }); else c.shift.set(0, 0, 0);
    c.tip = along(S.tip, t); if (S.lift) XYZ.forEach((a, i) => { c.lift[a] = along(S.lift, t, pick[i]); }); else c.lift.set(0, 0, 0);
    for (const n of km.partNames) c.parts[n] = along(S.parts?.[n], t);
    c.w.fill(0); const F = S.fingers;
    if (!F && S.rev) c.w[km.names.indexOf('rev')] = 1; else mixNames(km.names, F, t, c.w);
  } else {
    c.at.copy(km.rest.at); c.q.copy(km.rest.q); c.e.copy(km.rest.e); c.turn = c.roll = c.tip = 0; c.shift.set(0, 0, 0); c.lift.set(0, 0, 0); for (const n of km.partNames) c.parts[n] = 0; c.w.fill(0); c.w[0] = 1;
  }
  if (km.ft < km.in) {
    const f = km.from, u = ease(0, km.in, km.ft), v = 1 - u;
    c.at.lerp(f.at, v); c.q.slerp(f.q, v); c.e.lerp(f.e, v).normalize(); c.shift.lerp(f.shift, v); c.lift.lerp(f.lift, v); c.tip += (wrap(f.tip - c.tip)) * v; c.n.lerp(f.n, v); c.turn += (wrap(f.turn - c.turn)) * v; c.roll += (wrap(f.roll - c.roll)) * v;
    if (Math.abs(f.turn) > 1e-3) c.pivot.lerp(f.pivot, v);
    for (const n of km.partNames) { const d = f.parts[n] - c.parts[n]; c.parts[n] += (d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * v; } for (let i = 0; i < c.w.length; i++) c.w[i] += (f.w[i] - c.w[i]) * v;
  }
  // the holder: the hand's place, moved along with the resting place (sway, bob ...)
  const o = (km.o ||= new V3()).copy(h.position), oq = QT.copy(h.quaternion);
  h.position.copy(c.at).sub(km.rest.at).applyQuaternion(oq).add(o); h.quaternion.copy(oq).multiply(c.q);
  h.position.sub(V.copy(c.n).multiplyScalar(s).applyQuaternion(h.quaternion));
  km.e.copy(c.e).applyQuaternion(oq);
  // the knife in the hand, and its parts
  const ud = vm.gun.userData, B = ud.blade || ud.nade;
  if (B) {
    B.quaternion.setFromAxisAngle(X, 2 * Math.PI * c.turn); if (c.tip) B.quaternion.multiply(Q.setFromAxisAngle(Z, 2 * Math.PI * c.tip)); B.position.copy(c.pivot).sub(V.copy(c.pivot).applyQuaternion(B.quaternion)).add(c.shift);
    if (c.roll) B.quaternion.multiply(Q.setFromAxisAngle(Y, 2 * Math.PI * c.roll));
    if (c.lift.lengthSq() > 0) B.position.add(V.copy(c.lift).applyQuaternion(oq).applyQuaternion(Q.copy(h.quaternion).invert()).divideScalar(s));
    for (const n of km.partNames) ud.parts[n].rotation.x = c.parts[n];
  }
  if (km.arm) { const w = km.arm.w; let d = 0; for (let i = 0; i < w.length; i++) { d += Math.abs(w[i] - c.w[i]); w[i] = c.w[i]; } if (d > 1e-5) km.arm.apply(); }
  if (km.L) {
    leftPose(vm, km, S, src, t, dt, fresh, o, oq);
    if (km.L.pin) { const P = km.L.pin; if (src === 'pin') pinTo(vm, P, t >= (S.pinOut ?? 9)); else if (src !== 'throw') pinTo(vm, P, false); }
    M.frame?.(vm, { S, src, t, dt, held: src === 'pin' && vm.pinT >= S.dur });
  }
}
// view settings of the resting place (viewmodel.js adds HOLD.knife, HOLD.grenade to view.pos)
export const restAt = (M, hold) => ({ pos: M.rest.at.map((v, i) => v - hold[i]), rot: [0, 0, 0] });
