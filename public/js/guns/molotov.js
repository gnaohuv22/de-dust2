// Molotov cocktail: a stout amber glass bottle (lathe silhouette: round base, straight body, shoulder, neck, lip) with the
// amber fuel visible through the glass in first person, a paper label with a red stripe and a rag stuffed into the neck,
// one end hanging over the lip and one standing up. No pin and no spoon.
//
// userData contract: nade = the whole bottle, rag = the rag group. The lighter in the left hand and the flames: below. Cheap model: one cached lathe, label, two straight rag boxes.
import * as THREE from 'three';
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { lathe } from './nades_util.js';
import { SCREEN } from '../knifehold.js';
import { FINGERS, LOB } from '../nadehold.js';

export const dims = { height: 0.162, diameter: 0.061 };

const RAG_TURN = 0.8;   // the hanging end of the rag comes out between the fingertips and the thumb, on the left of the picture

// [radius, y] bottom -> top
const BOTTLE = [[0, -0.0765], [0.0235, -0.0765], [0.0285, -0.0715], [0.0305, -0.060], [0.0305, 0.004], [0.0295, 0.016], [0.0255, 0.030],
  [0.0185, 0.040], [0.0135, 0.050], [0.0125, 0.060], [0.0125, 0.074], [0.0143, 0.0770], [0.0143, 0.0840], [0.0118, 0.0855]];
const FUEL = [[0, -0.0735], [0.0221, -0.0735], [0.0270, -0.0690], [0.0287, -0.058], [0.0287, 0.002], [0.0278, 0.0120], [0.0246, 0.0235], [0.0, 0.0235]];

export function build(g, hq) {
  const m = glbNade(g, 'molotov', hq);
  if (m) { m.nade.getObjectByName('body').rotation.y = RAG_TURN; return m; }
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq);
  const glass = P.M('#7a5524', 'glass'), fuel = P.M('#d98a2a', 'paint'), paper = P.M('#cdc2a2', 'cloth'), red = P.M('#a52a1f', 'paint');
  const rag = P.M('#c9b88e', 'cloth');

  lathe(N, glass, 'molotov', BOTTLE);
  if (hq) lathe(N, fuel, 'molotov-fuel', FUEL);
  N.cylinder(paper, 0.0311, 0.0311, 0.044, 0, -0.030, 0, 'y', 28);            // label
  N.cylinder(red, 0.0313, 0.0313, 0.0075, 0, -0.0145, 0, 'y', 28);            // stripe at its top edge
  N.fine(() => {
    N.cylinder(red, 0.0313, 0.0313, 0.0040, 0, -0.0470, 0, 'y', 28);          // second stripe
    for (let i = 0; i < 3; i++) N.box(P.black, 0.0016, 0.0022, 0.0200 - i * 0.004, 0.0314, -0.0260 - i * 0.0075, 0, 0);   // lines of print
    N.cylinder(P.edge, 0.0148, 0.0148, 0.0030, 0, 0.0700, 0, 'y', 20);        // glass ring below the lip
  });

  // the rag: pushed into the neck, one tail standing, one over the lip
  const R = N.group(0, 0.0835, 0);
  R.rod(rag, [[0.0, -0.012, 0], [0.0015, 0.010, 0.001], [0.0080, 0.034, 0.003]], 0.0062);
  R.rod(rag, [[0.0, -0.008, 0], [-0.0120, 0.002, 0.003], [-0.0215, -0.026, 0.008]], 0.0058);
  R.fine(() => R.rod(rag, [[0.0, -0.008, 0], [0.0060, 0.016, -0.007], [0.0150, 0.026, -0.010]], 0.0035));   // loose thread
  if (hq) R.obj.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // freed with the view model

  return {
    nade: N.obj, rag: R.obj,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}

// ---- the lighter in the left hand: blue, the lid on a hinge at the side of the fingertips, the wheel under the thumb
function lighter() {
  const g = new THREE.Group(), K = makeKit(g, { hq: true }), P = palette(true), blue = P.M('#3b6d9c', 'paint');
  K.box(blue, 0.026, 0.036, 0.011, 0, -0.018, 0, 0.0025);
  K.box(P.steel, 0.0175, 0.01, 0.008, 0.001, 0.005, 0, 0.0013);
  K.cylinder(P.graphite, 0.0036, 0.0036, 0.0055, -0.0075, 0.0085, 0, 'z', 14);
  const L = K.group(0.013, 0, 0);
  L.box(blue, 0.026, 0.017, 0.011, -0.013, 0.0088, 0, 0.0025);
  g.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // freed with the view model
  g.position.set(0.0015, 0.022, -0.004); g.rotation.y = 0.83; g.userData.lid = L.obj;   // (the hand's group: +Y = little finger -> index finger)
  return g;
}

// ---- the flames: soft additive sprites. Texture and materials are made once; the sprites belong to one view model (kept in its gun's userData)
const TONGUES = 8, RAG = [[-0.0287, 0.073, -0.0279], [-0.0143, 0.124, -0.0139]];   // the hanging end of the rag, and where it goes over the lip
const HOT = new THREE.Color('#ff9a2a'), COOL = new THREE.Color('#ff3a06'), UP = new THREE.Vector3(), W1 = new THREE.Vector3(), W2 = new THREE.Vector3(), QN = new THREE.Quaternion();
let looks = null;
const step = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
function flameLooks() {
  if (looks || typeof document === 'undefined') return looks;
  // a tongue: round at the bottom, pointed at the top
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), I = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 2 - 1, v = 1 - (j + 0.5) / N, w = v < 0.32 ? 0.85 * Math.sqrt(Math.max(0, 1 - ((0.32 - v) / 0.32) ** 2)) : 0.85 * (1 - ((v - 0.32) / 0.68) ** 1.5), a = w > 0.02 ? Math.max(0, 1 - Math.abs(u) / w) : 0;
    I.data.set([255, 255, 255, 255 * a ** 1.3 * Math.min(1, (1 - v) * 2.2)], (j * N + i) * 4);
  }
  x.putImageData(I, 0, 0); const map = new THREE.CanvasTexture(c);
  const m = (color, opacity) => new THREE.SpriteMaterial({ map, color, opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  return looks = { rag: Array.from({ length: TONGUES }, () => m('#ffb050', 0)), spark: [m('#ffc060', 0.9), m('#fff0c8', 0.9)] };
}
function flamesOf(vm) {
  const ud = vm.gun.userData; if (ud.flames) return ud.flames;
  const F = flameLooks(), prop = vm.lh?.userData.prop; if (!F) return null;
  const rag = new THREE.Group(), spark = new THREE.Group(); for (const m of F.rag) rag.add(new THREE.Sprite(m));
  for (const m of F.spark) { const s = new THREE.Sprite(m); s.center.set(0.5, 0.06); spark.add(s); }
  spark.position.set(0.003, 0.01, 0); prop?.add(spark); ud.nade.add(rag);
  return ud.flames = { rag, spark, t: 0, tail: new THREE.Vector3(), on: false };
}
const MOVED = ['L:flick', 'L:loose'], LIT = 0.12, OUT = 0.7, FIRE = 0.46;   // s into the pin move: the lighter burns, is out again, the rag catches fire
function frame(vm, { src, t, dt }) {
  const a = vm.lh?.userData.arm, i = a?.name['L:lighter'];
  if (i) {
    if (a.poses[0].f !== a.poses[i].f) { a.poses[0].f = a.poses[i].f; a.apply(); }   // (this left hand is never empty: its first pose, 'fist', holds the lighter)
    for (const n of MOVED) { const k = a.name[n], x = a.w[k]; if (x > 0 && x < 1) { a.w[k] = 0; a.fingers(k, x); } }   // (only the thumb moves: without this all fingers close on the way from pose to pose, through the lighter)
  }
  const pin = src === 'pin', lid = vm.lh?.userData.prop?.userData.lid; if (lid) lid.rotation.z = pin ? -1.9 * step(0.03, 0.1, t) * (1 - step(0.88, 0.98, t)) : 0;
  const F = pin ? flamesOf(vm) : vm.gun.userData.flames; if (!F) return;
  const spark = pin && t > LIT && t < OUT, fire = pin && t > FIRE; F.spark.visible = spark; F.rag.visible = fire; F.t += dt; const T = F.t;
  if (spark) {
    const k = step(LIT, LIT + 0.05, t) * (1 - step(OUT - 0.06, OUT, t)) * (0.93 + 0.07 * Math.sin(T * 31)), c = F.spark.children;
    c[0].scale.set(0.011 * k, 0.027 * k * (1 + 0.08 * Math.sin(T * 23)), 1); c[1].scale.set(0.006 * k, 0.016 * k, 1);
  }
  if (!fire) { F.on = false; return; }
  // the way up on the picture and the way the flames trail behind, both in the bottle's space
  const k = 0.25 + 0.75 * step(FIRE, FIRE + 0.26, t), n = vm.gun.userData.nade; F.rag.updateWorldMatrix(true, false); W1.fromArray(RAG[0]).applyMatrix4(F.rag.matrixWorld);
  if (!F.on) { F.on = true; F.tail.copy(W1); } else F.tail.lerp(W1, 1 - Math.exp(-dt * 9));
  n.getWorldQuaternion(QN).invert(); W2.copy(F.tail).sub(W1).clampLength(0, 0.05).applyQuaternion(QN); UP.set(0, 1, 0).applyQuaternion(QN);
  for (let i = 0; i < TONGUES; i++) {
    const s = F.rag.children[i], m = s.material, at = i * 0.618 % 1, age = (T * (1.7 + 0.5 * (i * 0.37 % 1)) + i * 0.283) % 1, low = at * step(FIRE, FIRE + 0.4, t);
    s.position.set(RAG[0][0], RAG[0][1] + (RAG[1][1] - RAG[0][1]) * low, RAG[0][2] + (RAG[1][2] - RAG[0][2]) * low).addScaledVector(UP, (0.004 + 0.07 * age) * k).addScaledVector(W2, age);
    s.position.x += 0.006 * Math.sin(T * 7 + i * 2.1) * age;
    const w = (0.045 + 0.034 * Math.sin(Math.PI * Math.min(1, age * 1.3))) * k; s.scale.set(w, w * 1.7, 1); m.rotation = 0.35 * Math.sin(T * 5 + i * 1.7);
    m.opacity = 0.42 * Math.sin(Math.PI * Math.pow(age, 0.7)); m.color.copy(HOT).lerp(COOL, age);
  }
}

// ---- after CS2 (vzNhk6k3JS8: the lighting 832.9, throw 834.3, draw 834.7 s; "All GRENADE ANIMATIONS in CS2 4K": the side shown 0-33 s; gzXUb2AggOw: the toss 20.25-24.9 s)
const REST = { at: SCREEN(0.74, 0.64, 0.37), b: [-0.22, 0.97, -0.05], c: [0.15, 0, -0.98], e: [0.36, -0.77, 0.53] };
const LEFT = { at: SCREEN(0.36, 0.72, 0.34), z: [-0.53, -0.5, 0.68], k: [0, 0.85, 0.5], e: [-0.3, -0.83, 0.45] };
const LOW = { at: SCREEN(0.33, 1.3, 0.34), z: [-0.45, -0.65, 0.6], k: [0.1, 0.8, 0.6], e: [-0.3, -0.83, 0.45] };
const HELD = { at: SCREEN(0.375, 0.765, 0.34), z: [-0.62, -0.62, 0.48], k: [-0.3, 0.75, 0.6], e: [-0.45, -0.75, 0.46] };
const grip = { index: [30, 64, 44], middle: [36, 68, 44], ring: [43, 72, 46], pinky: [50, 76, 48] };
const fingers = { ...FINGERS,
  lighter: { ...grip, thumb: [-10, -10, 0, 0, 0] },
  flick: { ...grip, thumb: [8, 10, -10, 20, 30] },   // the thumb on the wheel
  loose: { index: [28, 56, 34], middle: [34, 62, 36], ring: [42, 68, 38], pinky: [50, 72, 40], thumb: [-14, 14, 0, 0, 0] },
  neck: { index: [44, 66, 40], middle: [46, 70, 42], ring: [50, 74, 44], pinky: [54, 78, 46], thumb: [14, -20, 0, 30, 30] } };
const E1 = [0.72, -0.48, 0.5];
const DRAW = { dur: 0.55, hand: [
  [0, { at: SCREEN(0.6, 1.3, 0.36), b: [-0.97, 0.1, 0.2], c: [-0.1, -0.4, -0.9], e: E1 }],
  [0.05, { at: SCREEN(0.61, 0.96, 0.36), b: [-0.96, 0.15, 0.18], c: [-0.1, -0.4, -0.9], e: E1 }],
  [0.1, { at: SCREEN(0.64, 0.86, 0.36), b: [-0.95, 0.22, 0.15], c: [-0.12, -0.38, -0.9], e: E1 }],
  [0.15, { at: SCREEN(0.655, 0.78, 0.365), b: [-0.92, 0.34, 0.12], c: [-0.1, -0.32, -0.93], e: E1 }],
  [0.25, { at: SCREEN(0.675, 0.68, 0.37), b: [-0.76, 0.63, 0.05], c: [-0.06, -0.2, -0.97], e: [0.64, -0.56, 0.52] }],
  [0.35, { at: SCREEN(0.72, 0.645, 0.37), b: [-0.52, 0.85, 0], c: [0, -0.08, -0.99], e: [0.54, -0.64, 0.54] }],
  [0.45, { at: SCREEN(0.735, 0.635, 0.37), b: [-0.34, 0.94, -0.03], c: [0.1, -0.02, -0.99], e: [0.42, -0.73, 0.54] }],
  [0.55, REST]],
  left: { hand: [[0, LOW], [0.25, LOW], [0.35, { ...LEFT, at: SCREEN(0.385, 0.97, 0.34) }], [0.45, { ...LEFT, at: SCREEN(0.37, 0.755, 0.34) }], [0.55, LEFT]] } };
// the lid flips open, the thumb strikes, both hands meet, the rag burns, the left hand goes back; both stay in view as long as the button is held
const MEET = { b: [-0.54, 0.84, 0.05], c: [-0.05, -0.1, -0.99], e: [0.5, -0.68, 0.54] };
const PIN = { dur: 1.1, hand: [
  [0, REST], [0.1, REST],
  [0.17, { ...REST, at: SCREEN(0.735, 0.65, 0.37), b: [-0.27, 0.96, -0.03] }],
  [0.25, { at: SCREEN(0.712, 0.685, 0.37), b: [-0.42, 0.9, 0.02], c: [0, -0.05, -1], e: MEET.e }],
  [0.35, { at: SCREEN(0.695, 0.7, 0.37), ...MEET }],
  [0.62, { at: SCREEN(0.695, 0.702, 0.37), ...MEET }],
  [0.75, { at: SCREEN(0.7, 0.7, 0.37), b: [-0.52, 0.85, 0.05], c: MEET.c, e: MEET.e }],
  [0.85, { at: SCREEN(0.712, 0.685, 0.37), b: [-0.42, 0.9, 0.02], c: [0, -0.05, -1], e: MEET.e }],
  [0.95, { at: SCREEN(0.73, 0.66, 0.37), b: [-0.3, 0.95, 0], c: [0.1, 0, -0.99], e: REST.e }],
  [1.05, { ...REST, at: SCREEN(0.74, 0.645, 0.37) }],
  [1.1, { ...REST, at: SCREEN(0.74, 0.645, 0.37) }]],
  left: { hand: [
    [0, LEFT],
    [0.05, { at: SCREEN(0.368, 0.69, 0.34), z: [-0.5, -0.45, 0.74], k: [-0.1, 0.88, 0.46], e: LEFT.e }],
    [0.15, { at: SCREEN(0.395, 0.715, 0.34), z: [-0.62, -0.5, 0.6], k: [-0.1, 0.8, 0.6], e: [-0.4, -0.76, 0.46] }],
    [0.25, { at: SCREEN(0.464, 0.755, 0.345), z: [-0.76, -0.42, 0.5], k: [-0.3, 0.9, 0.3], e: [-0.56, -0.66, 0.46] }],
    [0.35, { at: SCREEN(0.512, 0.79, 0.35), z: [-0.8, -0.42, 0.42], k: [-0.35, 0.92, 0.2], e: [-0.66, -0.58, 0.46] }],
    [0.58, { at: SCREEN(0.512, 0.785, 0.35), z: [-0.8, -0.42, 0.42], k: [-0.35, 0.92, 0.2], e: [-0.66, -0.58, 0.46] }],
    [0.68, { at: SCREEN(0.462, 0.745, 0.345), z: [-0.76, -0.48, 0.45], k: [-0.35, 0.88, 0.3], e: [-0.62, -0.62, 0.46] }],
    [0.76, { at: SCREEN(0.43, 0.715, 0.34), z: [-0.7, -0.55, 0.46], k: [-0.35, 0.84, 0.4], e: [-0.55, -0.68, 0.46] }],
    [0.86, { at: SCREEN(0.41, 0.72, 0.34), z: [-0.65, -0.6, 0.47], k: [-0.32, 0.78, 0.55], e: [-0.5, -0.72, 0.46] }],
    [0.96, { ...HELD, at: SCREEN(0.385, 0.75, 0.34) }],
    [1.1, HELD]],
    fingers: [[0.06, 'fist'], [0.13, 'flick'], [0.75, 'flick'], [0.82, 'fist'], [0.91, 'loose']] } };
// the bottle raised, its side to the eye, the palm behind it; it leans over and straightens up again (F held: on and on)
const SHOW = { at: SCREEN(0.625, 0.68, 0.315), b: [0.13, 0.96, -0.22], c: [-0.97, 0.13, 0.05], e: [0.62, -0.58, 0.53] };
const LEAN = { at: SCREEN(0.645, 0.7, 0.312), b: [-0.2, 0.9, -0.39], c: [-0.95, -0.13, 0.25], e: [0.66, -0.55, 0.52] };
const UPW = { at: SCREEN(0.745, 0.52, 0.35), b: [-0.05, 0.98, -0.12], c: [-0.1, 0.06, -0.99], e: [0.32, -0.82, 0.47] };
const GONE = [[0, LEFT], [0.12, { ...LEFT, at: SCREEN(0.355, 0.8, 0.34) }], [0.3, LOW], [0.4, LOW]], back = (t) => [[t - 0.45, LOW], [t - 0.35, LOW], [t - 0.22, { ...LEFT, at: SCREEN(0.36, 0.95, 0.34) }], [t - 0.08, { ...LEFT, at: SCREEN(0.36, 0.745, 0.34) }], [t, LEFT]];
const SIDE = { dur: 4.2, loop: [0.9, 3.35], hand: [
  [0, REST], [0.16, UPW],
  [0.32, { at: SCREEN(0.7, 0.59, 0.325), b: [0, 0.98, -0.18], c: [-0.78, 0.03, -0.62], e: [0.44, -0.74, 0.51] }],
  [0.5, { ...SHOW, at: SCREEN(0.64, 0.655, 0.315) }],
  [0.78, SHOW], [0.9, SHOW], [1.02, SHOW],
  [1.9, LEAN], [2.3, LEAN],
  [3.23, SHOW], [3.35, SHOW], [3.47, SHOW],
  [3.68, { at: SCREEN(0.665, 0.7, 0.335), b: [0.03, 0.98, -0.15], c: [-0.85, 0.02, -0.5], e: [0.52, -0.68, 0.52] }],
  [3.88, { at: SCREEN(0.715, 0.69, 0.355), b: [-0.04, 0.99, -0.08], c: [-0.35, 0.06, -0.93], e: [0.44, -0.72, 0.54] }],
  [4.2, REST]],
  shift: [[0.2, [0, 0, 0]], [0.5, [0, 0.026, 0]], [3.47, [0, 0.026, 0]], [3.85, [0, 0, 0]]],
  left: { hand: [...GONE, ...back(4.15)] } };
// tossed up out of the open hand, half a turn over towards the eye each time: caught by the neck, then by the body again
const A = 0.78, PER = 0.74, UP1 = 0.18, IN1 = 0.52;   // the first low point; from one low point to the next; when it leaves the hand and is caught, after a low point
const CE = [0.74, -0.48, 0.47], DIP = { at: SCREEN(0.625, 0.96, 0.37), b: [-0.12, 0.5, -0.86], c: [-0.98, 0.05, 0.18], e: CE };
const NEAR = { ...DIP, at: SCREEN(0.63, 0.92, 0.37) }, RISE = { ...DIP, at: SCREEN(0.63, 0.93, 0.37), b: [-0.1, 0.64, -0.76] };
const hop = (t) => [[t, DIP], [t + 0.06, RISE],
  [t + 0.12, { at: SCREEN(0.655, 0.84, 0.375), b: [-0.07, 0.89, -0.45], c: [-0.99, -0.03, 0.08], e: CE }],
  [t + 0.19, { at: SCREEN(0.685, 0.75, 0.385), b: [-0.03, 0.98, -0.2], c: [-0.98, -0.05, -0.1], e: CE }],
  [t + 0.29, { at: SCREEN(0.695, 0.725, 0.39), b: [-0.04, 0.97, -0.24], c: [-0.98, -0.06, -0.1], e: CE }],
  [t + 0.4, { at: SCREEN(0.685, 0.735, 0.39), b: [-0.05, 0.92, -0.4], c: [-0.99, -0.05, 0], e: CE }],
  [t + 0.5, { at: SCREEN(0.655, 0.785, 0.38), b: [-0.1, 0.66, -0.75], c: [-0.98, 0.02, 0.15], e: CE }],
  [t + PER - 0.08, NEAR]];
const air = (t) => [[t + UP1, [0, 0, 0]], [t + UP1 + 0.04, [-0.002, 0.035, 0]], [t + UP1 + 0.1, [-0.006, 0.09, 0]], [t + UP1 + 0.17, [-0.01, 0.112, 0]], [t + UP1 + 0.24, [-0.006, 0.09, 0]], [t + UP1 + 0.3, [-0.002, 0.035, 0]], [t + IN1, [0, 0, 0]]];
const B = A + PER, C = B + PER;
const FLIP = { dur: 3.3, loop: [A, C], pivot: [0, 0.048, 0], cues: [[A + UP1, 'nadetoss'], [A + IN1, 'nadecatchglass'], [B + UP1, 'nadetoss'], [B + IN1, 'nadecatchglass']], hand: [
  [0, REST], [0.16, UPW],
  [0.28, { at: SCREEN(0.7, 0.6, 0.33), b: [0, 0.98, -0.18], c: [-0.78, 0.03, -0.62], e: [0.44, -0.74, 0.51] }],
  [0.4, { ...SHOW, at: SCREEN(0.635, 0.69, 0.33) }],
  [0.53, { at: SCREEN(0.63, 0.77, 0.34), b: [-0.1, 0.92, -0.38], c: [-0.98, -0.02, 0.2], e: [0.66, -0.56, 0.5] }],
  [A - 0.08, NEAR], ...hop(A), ...hop(B), [C, DIP], [C + 0.06, RISE],
  [C + 0.2, { at: SCREEN(0.645, 0.77, 0.35), b: [-0.2, 0.84, -0.5], c: [-0.94, -0.05, 0.3], e: [0.68, -0.54, 0.5] }],
  [C + 0.36, { ...SHOW, at: SCREEN(0.635, 0.68, 0.335) }],
  [C + 0.5, { ...SHOW, at: SCREEN(0.645, 0.67, 0.335), c: [-0.94, 0.04, -0.2] }],
  [C + 0.7, { at: SCREEN(0.715, 0.69, 0.355), b: [-0.04, 0.99, -0.08], c: [-0.35, 0.06, -0.93], e: [0.44, -0.72, 0.54] }],
  [3.3, REST]],
  tip: [[A + UP1, 0], [A + UP1 + 0.07, 0.08], [A + IN1 - 0.06, 0.43], [A + IN1 + 0.01, 0.5], [B + UP1, 0.5], [B + UP1 + 0.07, 0.58], [B + IN1 - 0.06, 0.93], [B + IN1 + 0.01, 1]],
  shift: [[A + 0.24, [0, 0, 0]], [A + 0.5, [0.016, 0, 0]], [B + UP1, [0.016, 0, 0]], [B + 0.46, [0, 0, 0]]],
  lift: [...air(A), ...air(B)],
  fingers: [[0, 'fist'], [A + 0.09, 'fist'], [A + 0.18, 'flat'], [A + 0.4, 'cup'], [A + 0.55, 'neck'], [B + 0.09, 'neck'], [B + 0.18, 'flat'], [B + 0.4, 'cup'], [B + 0.54, 'fist']],
  left: { hand: [...GONE, ...back(3.25)] } };

// the bottle is gone: the arm comes down from the upper right, its back to the eye, the thumb below
const DROP = { at: SCREEN(0.3, 4, 0.34), z: LOW.z, k: LOW.k, e: LOW.e }, DOWN = { hand: [[0, DROP], [0.5, DROP]] };   // the left hand (so far down that it is out of view in 0.05 s, in spite of the slow change from move to move)
const SWEEP = { dur: 0.5, tight: true, left: DOWN, hand: [
  [0, { at: SCREEN(1.0, 0.2, 0.37), z: [0.76, -0.4, 0.5], k: [-0.35, -0.85, -0.4], e: [0.62, -0.55, 0.56] }],
  [0.03, { at: SCREEN(0.92, 0.32, 0.37), z: [0.78, -0.38, 0.5], k: [-0.32, -0.86, -0.38], e: [0.64, -0.54, 0.55] }],
  [0.065, { at: SCREEN(0.81, 0.42, 0.38), z: [0.82, -0.3, 0.49], k: [-0.2, -0.93, -0.25], e: [0.68, -0.52, 0.52] }],
  [0.1, { at: SCREEN(0.7, 0.5, 0.385), z: [0.86, -0.18, 0.48], k: [-0.1, -0.97, -0.1], e: [0.72, -0.5, 0.48] }],
  [0.14, { at: SCREEN(0.64, 0.65, 0.39), z: [0.88, -0.1, 0.46], k: [-0.05, -0.9, 0.35], e: [0.76, -0.45, 0.46] }],
  [0.175, { at: SCREEN(0.61, 0.82, 0.385), z: [0.88, -0.08, 0.46], k: [-0.05, -0.7, 0.7], e: [0.8, -0.38, 0.45] }],
  [0.215, { at: SCREEN(0.58, 1.05, 0.37), z: [0.88, -0.08, 0.46], k: [-0.05, -0.6, 0.8], e: [0.8, -0.38, 0.45] }],
  [0.27, { at: SCREEN(0.55, 1.45, 0.36), z: [0.88, -0.08, 0.46], k: [-0.05, -0.6, 0.8], e: [0.8, -0.38, 0.45] }],
  [0.5, { at: SCREEN(0.55, 1.6, 0.36), z: [0.88, -0.08, 0.46], k: [-0.05, -0.6, 0.8], e: [0.8, -0.38, 0.45] }]],
  fingers: [[0, 'open']] };

export const view = { hold: { dir: [0.15, 0.65, -1], idx: [0, 1, 0.65], knuckle: [0.07, 0.02, -0.012] }, moves: {   // (the fist round the shoulder of the bottle)
  rest: REST, restLeft: LEFT, prop: lighter, fingers, draw: DRAW, pin: PIN, throw: SWEEP, lob: { ...LOB, left: DOWN }, frame,
  inspect: [SIDE, FLIP],
} };
