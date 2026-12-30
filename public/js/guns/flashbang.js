// Flashbang, M84 style: an aluminium cylinder (53 mm, 0.13 m with the fuze) with the two rings of vertical vent slots
// the stun charge goes off through, black end caps, a cream marking band, the fuze with its lever and pull pin.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze, ringOfBoxes } from './nades_util.js';
import { SCREEN } from '../knifehold.js';
import { FINGERS, PIN, THROW, LOB } from '../nadehold.js';

export const dims = { height: 0.13, diameter: 0.053 };

const R = 0.0265;

export function build(g, hq) {
  const m = glbNade(g, 'flashbang', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel, graphite, inset } = P;
  const alu = P.M('#a3aab1', 'metal'), cream = P.M('#e4e0cc', 'paint');

  N.cylinder(alu, R, R, 0.092, 0, -0.012, 0, 'y', 28);                         // body, y -0.058 .. 0.034
  N.cylinder(graphite, R + 0.0006, R + 0.0006, 0.0125, 0, -0.0518, 0, 'y', 28); // bottom end cap
  N.cylinder(graphite, 0.0255, R + 0.0006, 0.0085, 0, 0.0305, 0, 'y', 28);      // top cap
  N.cylinder(alu, 0.0225, 0.0255, 0.0095, 0, 0.0392, 0, 'y', 24);               // shoulder
  N.cylinder(alu, 0.0165, 0.0165, 0.0095, 0, 0.0487, 0, 'y', 20);               // neck
  N.cylinder(cream, R + 0.0004, R + 0.0004, 0.0042, 0, 0.0215, 0, 'y', 28);     // marking band
  fuze(N, P, 0.0535, { r: 0.0118, h: 0.0155, cap: 0.0138 });

  // vent slots: cheap model one ring of six, first person two rings of ten
  ringOfBoxes(N, inset, hq ? 10 : 6, R, hq ? -0.034 : -0.010, 0.0062, 0.0180, 0.0017);
  N.fine(() => ringOfBoxes(N, inset, 10, R, 0.0030, 0.0062, 0.0200, 0.0017, Math.PI / 10));
  N.fine(() => {
    N.cylinder(inset, 0.0105, 0.0105, 0.0014, 0, -0.0583, 0, 'y', 20);          // base recess
    N.cylinder(graphite, 0.0182, 0.0182, 0.0016, 0, -0.0585, 0, 'y', 20);
  });

  strip(N, steel, [[0.0128, 0.0745], [0.0150, 0.0620], [0.0190, 0.0505], [0.0272, 0.0392], [0.0292, 0.0300], [0.0292, -0.0360], [0.0262, -0.0505], [0.0212, -0.0575]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0765, 0, 0);

  const pn = pin(N, P, -0.0095, 0.0610);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}

// the flash stands taller than the HE and is thinner: the fist a little further round it
const REST = { at: SCREEN(0.735, 0.86, 0.325), b: [-0.08, 0.97, -0.22], c: [-0.55, 0.2, -0.82], e: [0.62, -0.6, 0.5] };
const HIGH = { at: SCREEN(0.76, 0.69, 0.34), b: [0.72, 0.62, 0.2], c: [-0.5, 0.8, -0.3], e: [0.5, -0.75, 0.43] };      // the open hand, palm to the eye, the flash across the fingers
const LOW = { at: SCREEN(0.665, 0.79, 0.33), b: [0.16, 0.96, 0.12], c: [-0.93, 0.2, -0.25], e: [0.7, -0.6, 0.4] };       // the same lower down, the flash upright
const DIP = { ...REST, at: SCREEN(0.737, 0.885, 0.325) };
// (inspect B, over the hand)
const SWAY = { at: SCREEN(0.746, 0.83, 0.327), b: [0.14, 0.97, -0.02], c: [-0.62, 0.28, -0.72], e: [0.62, -0.62, 0.48] };
const OPEN = { at: SCREEN(0.76, 0.765, 0.33), b: [0.55, 0.78, 0.25], c: [-0.72, 0.55, -0.4], e: [0.6, -0.66, 0.44] };
const POINT = { at: SCREEN(0.735, 0.82, 0.33), b: [0, 0.95, 0.3], c: [-0.95, 0.1, -0.3], e: [0.75, -0.5, 0.42] };
const LEVEL = { at: SCREEN(0.795, 0.815, 0.33), b: [0.2, 0.94, 0.25], c: [-0.8, 0.32, -0.42], e: [0.6, -0.66, 0.44] };
const SHUT = { at: SCREEN(0.755, 0.8, 0.33), b: [0.2, 0.96, 0.1], c: [-0.75, 0.3, -0.55], e: [0.61, -0.63, 0.47] };
const OUTER = [-0.01, 0.045, -0.021];   // (shift: out of the fist, over the index finger)
// as the HE's, but the ring sits on the side of the fuze that looks at the eye: the fist turns further round, the left index finger goes through the ring from behind.
// Torn out, the fist comes past the eye, the fuze first
const HOOK = { b: [-0.3, 0.9, 0.3], c: [-0.9, -0.2, -0.3], e: [0.78, -0.5, 0.38] }, HOOKL = { z: [-0.76, -0.52, 0.38], k: [-0.45, 0.82, 0.35], e: [-0.76, -0.5, 0.4] };
const PULL = { dur: 1.0, pinOut: 0.46, hand: [
      [0, REST],
      [0.06, { at: SCREEN(0.675, 0.75, 0.34), b: [-0.18, 0.96, 0.05], c: [-0.72, 0.02, -0.65], e: [0.72, -0.55, 0.42] }],
      [0.13, { ...HOOK, at: SCREEN(0.622, 0.735, 0.35) }],
      [0.26, { ...HOOK, at: SCREEN(0.6, 0.755, 0.35) }],
      [0.39, { ...HOOK, at: SCREEN(0.59, 0.825, 0.34) }],
      [0.46, { ...HOOK, at: SCREEN(0.588, 0.86, 0.33) }],
      [0.52, { at: SCREEN(0.7, 0.775, 0.265), b: [-0.35, 0.68, 0.64], c: [-0.85, -0.2, -0.4], e: [0.75, -0.5, 0.42] }],
      [0.57, { at: SCREEN(0.82, 0.71, 0.22), b: [-0.38, 0.5, 0.78], c: [-0.85, -0.2, -0.45], e: [0.7, -0.5, 0.5] }],
      [0.63, { at: SCREEN(1.15, 0.86, 0.22), b: [-0.38, 0.5, 0.78], c: [-0.85, -0.2, -0.45], e: [0.6, -0.5, 0.6] }],
      [0.7, { at: SCREEN(1.4, 1.2, 0.25), b: [-0.3, 0.92, 0.1], c: [-0.8, -0.2, -0.55], e: [0.6, -0.5, 0.6] }],
      [1.0, { at: SCREEN(1.4, 1.2, 0.27), b: [-0.3, 0.92, 0.1], c: [-0.8, -0.2, -0.55], e: [0.6, -0.5, 0.6] }]],
    left: { ...PIN.left, hand: [
        ...PIN.left.hand.slice(0, 3),
        [0.13, { ...HOOKL, at: SCREEN(0.575, 0.718, 0.349) }],
        [0.26, { ...HOOKL, at: SCREEN(0.553, 0.738, 0.349) }],
        [0.39, { ...HOOKL, at: SCREEN(0.542, 0.808, 0.339) }],
        [0.46, { ...HOOKL, at: SCREEN(0.538, 0.842, 0.329) }],
        [0.52, { at: SCREEN(0.4, 0.75, 0.32), z: [-0.74, -0.54, 0.4], k: [-0.35, 0.8, 0.45], e: [-0.73, -0.52, 0.45] }],
        [0.58, { at: SCREEN(0.29, 0.675, 0.33), z: [-0.68, -0.6, 0.42], k: [-0.15, 0.7, 0.68], e: [-0.68, -0.58, 0.45] }],
        [0.67, { at: SCREEN(0.19, 0.655, 0.34), z: [-0.55, -0.73, 0.4], k: [0.2, 0.4, 0.88], e: [-0.6, -0.68, 0.42] }],
        [0.77, { at: SCREEN(0.28, 0.72, 0.34), z: [-0.5, -0.78, 0.4], k: [0.4, 0.2, 0.88], e: [-0.54, -0.74, 0.42] }],
        [0.88, { at: SCREEN(0.3, 0.88, 0.34), z: [-0.48, -0.79, 0.4], k: [0.45, 0.17, 0.86], e: [-0.52, -0.75, 0.42] }],
        [1.0, { at: SCREEN(0.24, 1.3, 0.34), z: [-0.4, -0.82, 0.4], k: [0.6, 0.1, 0.8], e: [-0.46, -0.78, 0.42] }]] } };
// the fist comes up palm down, the fuze and the ring out of it on the left, and rolls upright on its way to the right
const OUT = { b: [-0.82, 0.28, 0.5], c: [-0.52, -0.05, -0.85], e: [0.78, -0.45, 0.43] };
const UP = { dur: 0.55, hand: [
  [0, { ...OUT, at: SCREEN(0.5, 1.3, 0.34) }],
  [0.05, { ...OUT, at: SCREEN(0.51, 0.98, 0.34) }],
  [0.1, { ...OUT, at: SCREEN(0.525, 0.87, 0.34) }],
  [0.15, { ...OUT, at: SCREEN(0.545, 0.805, 0.34), b: [-0.8, 0.34, 0.46] }],
  [0.2, { ...OUT, at: SCREEN(0.575, 0.77, 0.34), b: [-0.76, 0.46, 0.4], c: [-0.52, 0, -0.85] }],
  [0.25, { at: SCREEN(0.61, 0.755, 0.34), b: [-0.67, 0.64, 0.3], c: [-0.53, 0.05, -0.85], e: [0.74, -0.5, 0.45] }],
  [0.3, { at: SCREEN(0.65, 0.755, 0.335), b: [-0.5, 0.82, 0.16], c: [-0.54, 0.1, -0.84], e: [0.7, -0.54, 0.47] }],
  [0.35, { at: SCREEN(0.69, 0.77, 0.33), b: [-0.3, 0.94, 0], c: [-0.55, 0.14, -0.82], e: [0.66, -0.57, 0.48] }],
  [0.42, { at: SCREEN(0.724, 0.815, 0.328), b: [-0.12, 0.98, -0.14], c: [-0.55, 0.18, -0.82], e: [0.63, -0.6, 0.5] }],
  [0.55, REST]] };
// let go: the open hand comes down from the upper right, its back to the eye, the fingers spread upwards
const LET = { ...THROW, hand: [
  [0, { at: SCREEN(1.05, -0.1, 0.38), z: [0.7, -0.1, 0.65], k: [-0.55, 0.65, 0.5], e: [0.75, 0.1, 0.64] }],
  [0.03, { at: SCREEN(0.86, 0.15, 0.4), z: [0.66, -0.36, 0.62], k: [-0.7, 0.2, 0.65], e: [0.78, -0.1, 0.6] }],
  [0.065, { at: SCREEN(0.67, 0.48, 0.42), z: [0.5, -0.78, 0.36], k: [-0.84, -0.44, 0.3], e: [0.78, -0.4, 0.48] }],
  [0.095, { at: SCREEN(0.605, 0.62, 0.42), z: [0.5, -0.78, 0.36], k: [-0.84, -0.44, 0.3], e: [0.76, -0.45, 0.47] }],
  [0.135, { at: SCREEN(0.53, 0.93, 0.4), z: [0.66, -0.5, 0.54], k: [-0.7, -0.3, 0.6], e: [0.78, -0.42, 0.46] }],
  [0.18, { at: SCREEN(0.47, 1.45, 0.37), z: [0.74, -0.42, 0.5], k: [-0.4, 0.2, 0.8], e: [0.78, -0.46, 0.42] }],
  [0.5, { at: SCREEN(0.47, 1.6, 0.37), z: [0.74, -0.42, 0.5], k: [-0.4, 0.2, 0.8], e: [0.78, -0.46, 0.42] }]],
  fingers: [[0, 'flat']] };
// (inspects: the first at 282.8 s of "All GRENADE ANIMATIONS in CS2 4K" and 42.7 s of gzXUb2AggOw, the second at 37.4 s of gzXUb2AggOw; draw, pin and throw: 859.7, 863.5 and 864.7 s of the video the HE is from)
export const view = {
  hold: { knuckle: [0.07, 0.01, 0.002], thumb: { back: 0.028, n: [-0.3, 0, -1], start: [-20, -20, 0, 20, 30] } },   // (the body is thin: the fingers go right round it)
  moves: {
  rest: REST, draw: UP, pin: PULL, throw: LET, lob: LOB,
  fingers: { ...FINGERS,
    lie: { index: [20, 24, 14], middle: [22, 26, 16], ring: [26, 30, 18], pinky: [32, 36, 22], thumb: [15, -13, 0, 6, 10] },      // the flash lies on them
    tips: { index: [16, 12, 6], middle: [20, 16, 8], ring: [26, 22, 12], pinky: [32, 28, 16], thumb: [14, -24, 0, 8, 10] },   // it rolls over them (both well open: on the way from pose to pose the fingers close a little)
    perch: { index: [34, 50, 26], middle: [44, 56, 30], ring: [52, 60, 34], pinky: [58, 62, 36], thumb: [14, -14, 0, 10, 16] } },   // half closed below it
  inspect: [
    // shown in the open hand, high, then lower down and upright for as long as F is held
    { dur: 5.05, stay: 3.2, hand: [
      [0, REST],
      [0.14, { at: SCREEN(0.745, 0.83, 0.33), b: [0.1, 0.98, 0], c: [-0.65, 0.25, -0.7], e: [0.62, -0.61, 0.49] }],
      [0.33, { at: SCREEN(0.765, 0.75, 0.335), b: [0.5, 0.82, 0.2], c: [-0.7, 0.55, -0.4], e: [0.56, -0.68, 0.46] }],
      [0.55, { ...HIGH, at: SCREEN(0.765, 0.7, 0.34) }],
      [0.8, HIGH],
      [1.3, { ...HIGH, at: SCREEN(0.757, 0.695, 0.34), b: [0.7, 0.65, 0.2] }],
      [1.55, { at: SCREEN(0.745, 0.715, 0.34), b: [0.6, 0.76, 0.18], c: [-0.65, 0.65, -0.3], e: [0.56, -0.7, 0.42] }],
      [1.85, { at: SCREEN(0.7, 0.76, 0.335), b: [0.36, 0.92, 0.14], c: [-0.85, 0.38, -0.28], e: [0.65, -0.64, 0.41] }],
      [2.15, LOW],
      [2.7, { ...LOW, at: SCREEN(0.663, 0.797, 0.33) }],
      [3.2, LOW],
      [3.8, { ...LOW, at: SCREEN(0.667, 0.785, 0.33), b: [0.19, 0.96, 0.11] }],
      [4.3, LOW],
      [4.5, { at: SCREEN(0.69, 0.81, 0.33), b: [0.02, 0.98, 0], c: [-0.75, 0.2, -0.6], e: [0.65, -0.6, 0.45] }],
      [4.7, { at: SCREEN(0.725, 0.85, 0.325), b: [-0.08, 0.97, -0.18], c: [-0.6, 0.2, -0.78], e: REST.e }],
      [5.05, REST]],
      shift: [[0.3, [0, 0, 0]], [0.55, [0, 0.007, 0]], [1.3, [0, 0.007, 0]], [2.15, [0, 0, 0]]],
      fingers: [[0, 'fist'], [0.26, 'fist'], [0.46, 'lie'], [4.27, 'lie'], [4.47, 'fist']] },
    // rolled over the hand, end over end, half a turn: out of the open hand, held at its end with the fuze to the upper left, level on top of the fist, then upside down in it for a moment; and the other half
    { dur: 2.65, loop: [0.06, 2.3], pivot: [0, -0.003, 0], hand: [
      [0, REST],
      [0.06, DIP],
      [0.16, SWAY],
      [0.27, OPEN],
      [0.44, POINT],
      [0.65, LEVEL],
      [0.78, SHUT],
      [0.9, { ...REST, at: SCREEN(0.742, 0.815, 0.33), b: [-0.02, 0.99, -0.05] }],
      [1.1, { ...REST, at: SCREEN(0.735, 0.875, 0.325) }],
      [1.22, DIP],
      [1.36, SWAY],
      [1.5, OPEN],
      [1.71, POINT],
      [1.92, LEVEL],
      [2.05, SHUT],
      [2.16, { ...REST, at: SCREEN(0.742, 0.83, 0.328), b: [-0.04, 0.98, -0.1] }],
      [2.24, REST],   // (from here on as from 0 to 0.16: the loop has no seam)
      [2.3, DIP],
      [2.4, SWAY],
      [2.65, REST]],
      turn: [[0.25, 0], [0.44, -0.12], [0.65, -0.3], [0.78, -0.42], [0.9, -0.5], [1.49, -0.5], [1.71, -0.62], [1.92, -0.8], [2.05, -0.92], [2.17, -1]],
      roll: [[0.25, 0], [0.44, -0.15], [0.62, -0.25], [0.68, -0.25], [0.88, 0], [1.49, 0], [1.71, 0.15], [1.89, 0.25], [1.95, 0.25], [2.15, 0]],
      shift: [[0.22, [0, 0, 0]], [0.44, OUTER], [0.65, OUTER], [0.79, [-0.008, 0.018, -0.01]], [0.9, [0, 0.008, 0]], [1.47, [0, 0.008, 0]], [1.71, OUTER], [1.92, OUTER], [2.06, [-0.008, 0.018, -0.01]], [2.17, [0, 0, 0]]],
      fingers: [[0, 'fist'], [0.15, 'fist'], [0.28, 'tips'], [0.43, 'perch'], [0.66, 'perch'], [0.75, 'tips'], [0.9, 'fist'], [1.38, 'fist'], [1.52, 'tips'], [1.69, 'perch'], [1.93, 'perch'], [2.02, 'tips'], [2.17, 'fist']] },
  ],
} };
