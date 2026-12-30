// Smoke grenade, M18 style: the tall olive-grey cylinder (0.145 m with the fuze), a green marking band under the
// shoulder, rings of round vent holes the smoke pours out of, a dark base, the fuze with its straight lever and pull pin.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze, ringOfDiscs } from './nades_util.js';
import { SCREEN } from '../knifehold.js';
import { FINGERS, PIN, THROW, LOB } from '../nadehold.js';

export const dims = { height: 0.145, diameter: 0.061 };

const R = 0.0305;

export function build(g, hq) {
  const m = glbNade(g, 'smokegrenade', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel, graphite, inset } = P;
  const body = P.M('#69705d', 'paint'), green = P.M('#8a9b4f', 'paint');

  N.cylinder(body, R, R, 0.112, 0, -0.016, 0, 'y', 28);                        // body, y -0.072 .. 0.040
  N.cylinder(graphite, R - 0.0006, R, 0.0065, 0, -0.0745, 0, 'y', 28);        // base plate
  N.cylinder(green, R + 0.0004, R + 0.0004, 0.0125, 0, 0.0330, 0, 'y', 28);   // green band
  N.cylinder(body, 0.0205, R, 0.0125, 0, 0.0458, 0, 'y', 28);                  // tapered shoulder
  N.cylinder(graphite, 0.0165, 0.0165, 0.0075, 0, 0.0556, 0, 'y', 20);        // neck
  fuze(N, P, 0.0595, { r: 0.0118, h: 0.0090, cap: 0.0140, capH: 0.006 });

  // vent holes: six round ones on the upper body, a ring of smaller ones low down (first person)
  ringOfDiscs(N, inset, 6, R, 0.0120, 0.0042, 0.0032);
  N.fine(() => ringOfDiscs(N, inset, 6, R, -0.0480, 0.0034, 0.0032, Math.PI / 6));
  N.fine(() => {
    ringOfDiscs(N, inset, 4, 0.0277, 0.0430, 0.0030, 0.0030, Math.PI / 4);      // vent holes on the shoulder
    N.cylinder(inset, 0.0110, 0.0110, 0.0014, 0, -0.0780, 0, 'y', 20);          // base recess
  });

  // the lever runs straight down the side, curls under the base
  strip(N, steel, [[0.0128, 0.0735], [0.0150, 0.0625], [0.0185, 0.0545], [0.0262, 0.0462], [0.0333, 0.0400], [0.0333, -0.0640], [0.0300, -0.0715], [0.0235, -0.0760]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0760, 0, 0);

  const pn = pin(N, P, -0.0095, 0.0640);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}

// ---- first person (keys and moves: see knifemoves.js), measured on CS2's smoke grenade
// the thumb goes across the near side of the tall body, just under the shoulder: fuze and ring stay in view
const HOLD = { knuckle: [0.07, 0.018, 0], thumb: { to: [-0.018, 0.05, 0.03], n: [0.3, 0, -1], start: [-10, -44, -4, 20, 50] } };
const REST = { at: SCREEN(0.73, 0.865, 0.33), b: [-0.1, 0.98, 0.02], c: [-0.65, 0.02, -0.76], e: [0.58, -0.52, 0.62] };
const POSES = { ...FINGERS,
  look: { index: [34, 43, 29], middle: [37, 47, 32], ring: [34, 44, 30], pinky: [28, 36, 24], thumb: [-10, -26, 0, 0, 30] },   // as the fist, the thumb up along the body
  ring: { ...FINGERS.ring, thumb: [50, 10, 0, 40, 50] },   // the left thumb in its palm, clear of the fuze
  hook: { ...FINGERS.hook, index: FINGERS.ring.index } };

// as nadehold.js, to this grenade's own hold
const DRAW = { dur: 0.55, hand: [
  [0, { at: SCREEN(0.5, 1.32, 0.34), b: [-0.3, 0.62, 0.72], c: [-0.95, -0.15, -0.27], e: [0.85, -0.42, 0.3] }],
  [0.05, { at: SCREEN(0.51, 0.99, 0.34), b: [-0.3, 0.62, 0.72], c: [-0.95, -0.15, -0.27], e: [0.85, -0.42, 0.3] }],
  [0.1, { at: SCREEN(0.53, 0.88, 0.34), b: [-0.3, 0.66, 0.68], c: [-0.95, -0.1, -0.3], e: [0.84, -0.44, 0.32] }],
  [0.15, { at: SCREEN(0.56, 0.825, 0.34), b: [-0.3, 0.74, 0.6], c: [-0.93, -0.1, -0.35], e: [0.81, -0.46, 0.36] }],
  [0.2, { at: SCREEN(0.6, 0.795, 0.34), b: [-0.28, 0.82, 0.5], c: [-0.9, -0.08, -0.42], e: [0.76, -0.49, 0.42] }],
  [0.25, { at: SCREEN(0.64, 0.785, 0.34), b: [-0.24, 0.9, 0.36], c: [-0.85, -0.06, -0.51], e: [0.7, -0.51, 0.49] }],
  [0.3, { at: SCREEN(0.673, 0.79, 0.335), b: [-0.2, 0.95, 0.22], c: [-0.79, -0.04, -0.6], e: [0.65, -0.52, 0.55] }],
  [0.36, { at: SCREEN(0.705, 0.812, 0.33), b: [-0.15, 0.98, 0.1], c: [-0.71, -0.01, -0.69], e: [0.61, -0.52, 0.59] }],
  [0.45, { at: SCREEN(0.729, 0.859, 0.33), b: [-0.11, 0.98, 0.04], c: [-0.66, 0.01, -0.74], e: [0.59, -0.52, 0.61] }],
  [0.55, REST]] };
// the left hand comes in palm down over the fuze, its index finger goes down through the ring on the fuze's right
const HOOK = { z: [-0.8, -0.3, 0.5], k: [0.4, 0.3, 0.85], e: [-0.74, -0.52, 0.42] };
const OUT = { b: [-0.3, 0.92, 0.1], c: [-0.8, -0.2, -0.55] };   // the arm on its way back
const PIN_ = { dur: 1.0, pinOut: 0.46, hand: [
  [0, REST],
  [0.06, { at: SCREEN(0.68, 0.82, 0.34), b: [-0.08, 0.98, 0.05], c: [-0.65, 0.01, -0.76], e: [0.66, -0.52, 0.53] }],
  [0.13, { at: SCREEN(0.605, 0.82, 0.35), b: [-0.04, 0.98, 0.1], c: [-0.65, 0, -0.76], e: [0.74, -0.52, 0.42] }],
  [0.26, { at: SCREEN(0.6, 0.845, 0.35), b: [-0.02, 0.97, 0.16], c: [-0.68, 0, -0.73], e: [0.74, -0.52, 0.42] }],
  [0.39, { at: SCREEN(0.595, 0.9, 0.34), b: [0.04, 0.96, 0.22], c: [-0.7, 0, -0.71], e: [0.74, -0.52, 0.42] }],
  [0.46, { at: SCREEN(0.595, 0.925, 0.33), b: [0.06, 0.96, 0.24], c: [-0.7, 0, -0.71], e: [0.74, -0.52, 0.42] }],
  [0.52, { at: SCREEN(0.7, 0.92, 0.3), ...OUT, e: [0.75, -0.5, 0.42] }],
  [0.58, { at: SCREEN(0.95, 1.05, 0.28), ...OUT, e: [0.7, -0.5, 0.5] }],
  [0.66, { at: SCREEN(1.3, 1.2, 0.27), ...OUT, e: [0.6, -0.5, 0.6] }],
  [1.0, { at: SCREEN(1.35, 1.2, 0.27), ...OUT, e: [0.6, -0.5, 0.6] }]],
  left: { hand: [
    ...PIN.left.hand.slice(0, 2),
    [0.07, { at: SCREEN(0.42, 0.73, 0.33), z: [-0.68, -0.5, 0.54], k: [0.45, 0.35, 0.82], e: [-0.7, -0.55, 0.44] }],
    [0.1, { at: SCREEN(0.48, 0.575, 0.325), ...HOOK }],
    [0.13, { at: SCREEN(0.526, 0.629, 0.32), ...HOOK }],
    [0.26, { at: SCREEN(0.525, 0.665, 0.317), ...HOOK }],
    [0.39, { at: SCREEN(0.524, 0.728, 0.303), ...HOOK }],
    [0.46, { at: SCREEN(0.523, 0.753, 0.292), ...HOOK }],
    ...PIN.left.hand.slice(7)],
    fingers: PIN.left.fingers } };

// one toss (its time counts from the open hand on): off the fingers, laid over in the air, caught lower down; lift, turn and tip: the flight, worked out so that it leaves and meets the hand at the hand's speed
const TOSS = [
  [-0.08, { at: SCREEN(0.672, 0.8, 0.448), b: [0.27, 0.94, -0.22], c: [-0.7, 0.4, -0.5], e: [0.58, -0.66, 0.48] }],
  [0, { at: SCREEN(0.673, 0.603, 0.462), b: [0.45, 0.88, -0.15], c: [-0.62, 0.56, -0.4], e: [0.55, -0.68, 0.48] }],
  [0.09, { at: SCREEN(0.77, 0.518, 0.39), b: [0.78, 0.5, 0.15], c: [-0.4, 0.86, -0.3], e: [0.55, -0.68, 0.48] }],
  [0.16, { at: SCREEN(0.777, 0.52, 0.39), b: [0.78, 0.5, 0.15], c: [-0.4, 0.86, -0.3], e: [0.55, -0.68, 0.48] }],
  [0.24, { at: SCREEN(0.755, 0.58, 0.4), b: [0.78, 0.54, -0.05], c: [-0.48, 0.78, -0.34], e: [0.55, -0.68, 0.48] }],
  [0.32, { at: SCREEN(0.645, 0.652, 0.456), b: [0.75, 0.58, -0.32], c: [-0.62, 0.58, -0.4], e: [0.55, -0.68, 0.48] }],
  [0.4, { at: SCREEN(0.631, 0.772, 0.438), b: [0.66, 0.66, -0.35], c: [-0.68, 0.44, -0.46], e: [0.6, -0.65, 0.45] }]];
const UP = {
  turn: [[0.045, 0], [0.067, 0.002], [0.098, 0.005], [0.136, 0.011], [0.177, 0.02], [0.219, 0.02], [0.257, 0.011], [0.288, 0.003], [0.31, 0]],
  tip: [[0.045, 0], [0.067, -0.003], [0.098, -0.019], [0.136, -0.046], [0.177, -0.054], [0.219, -0.031], [0.257, -0.009], [0.288, -0.001], [0.31, 0]],
  lift: [[0.045, [0, 0, 0]], [0.067, [-0.01, 0.004, -0.013]], [0.098, [-0.026, 0.016, -0.026]], [0.136, [-0.037, 0.034, -0.024]], [0.177, [-0.047, 0.044, -0.019]], [0.219, [-0.054, 0.038, -0.019]], [0.257, [-0.041, 0.02, -0.01]], [0.288, [-0.015, 0.004, 0.002]], [0.31, [0, 0, 0]]],
  fingers: [[-0.1, 'look'], [0.02, 'cup'], [0.1, 'flat'], [0.23, 'flat'], [0.31, 'cup'], [0.38, 'look']] };
const at = (t0, K) => K.map(([t, v]) => [t0 + t, v]), twice = (K) => [...at(0.5, K), ...at(1.2, K)];

export const view = { hold: HOLD, moves: {
  rest: REST, fingers: POSES, draw: DRAW, pin: PIN_, throw: THROW, lob: LOB,
  inspect: [   // (shift: in both the body goes up in the fist, which then sits round its lower half)
    // the open side of the fist turned to the eye and held up, slowly turning; then turned over for a moment (F held: on and on)
    { dur: 6.4, loop: [1.1, 5.05], hand: [
      [0, REST],
      [0.12, { at: SCREEN(0.728, 0.865, 0.34), b: [0, 0.98, -0.05], c: [-0.65, 0.08, -0.74], e: [0.58, -0.53, 0.61] }],
      [0.28, { at: SCREEN(0.715, 0.974, 0.368), b: [0.46, 0.87, -0.2], c: [-0.66, 0.2, -0.7], e: [0.6, -0.57, 0.55] }],
      [0.45, { at: SCREEN(0.685, 0.941, 0.376), b: [0.55, 0.79, -0.27], c: [-0.68, 0.3, -0.58], e: [0.62, -0.62, 0.48] }],
      [0.61, { at: SCREEN(0.676, 0.875, 0.375), b: [0.61, 0.73, -0.3], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [0.78, { at: SCREEN(0.668, 0.796, 0.374), b: [0.71, 0.64, -0.3], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [0.94, { at: SCREEN(0.674, 0.775, 0.373), b: [0.76, 0.59, -0.28], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [1.1, { at: SCREEN(0.675, 0.782, 0.373), b: [0.73, 0.61, -0.3], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [1.6, { at: SCREEN(0.681, 0.791, 0.373), b: [0.69, 0.65, -0.32], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [2.2, { at: SCREEN(0.677, 0.806, 0.374), b: [0.65, 0.69, -0.32], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [2.65, { at: SCREEN(0.666, 0.818, 0.375), b: [0.56, 0.77, -0.3], c: [-0.68, 0.3, -0.58], e: [0.62, -0.62, 0.48] }],
      [3.35, { at: SCREEN(0.663, 0.806, 0.377), b: [0.47, 0.84, -0.27], c: [-0.68, 0.3, -0.58], e: [0.62, -0.62, 0.48] }],
      [3.6, { at: SCREEN(0.669, 0.791, 0.379), b: [0.44, 0.87, -0.2], c: [-0.68, 0.3, -0.58], e: [0.62, -0.62, 0.48] }],
      [3.76, { at: SCREEN(0.684, 0.769, 0.373), b: [0.37, 0.91, 0.2], c: [-0.62, 0.1, -0.75], e: [0.61, -0.6, 0.52] }],
      [3.92, { at: SCREEN(0.708, 0.782, 0.358), b: [0.3, 0.86, 0.42], c: [-0.42, -0.1, -0.9], e: [0.56, -0.57, 0.6] }],
      [4.15, { at: SCREEN(0.711, 0.782, 0.359), b: [0.31, 0.84, 0.45], c: [-0.42, -0.1, -0.9], e: [0.56, -0.57, 0.6] }],
      [4.4, { at: SCREEN(0.709, 0.78, 0.358), b: [0.3, 0.86, 0.42], c: [-0.42, -0.1, -0.9], e: [0.56, -0.57, 0.6] }],
      [4.55, { at: SCREEN(0.692, 0.781, 0.372), b: [0.44, 0.89, 0.12], c: [-0.62, 0.12, -0.75], e: [0.61, -0.6, 0.52] }],
      [4.7, { at: SCREEN(0.672, 0.796, 0.377), b: [0.56, 0.8, -0.22], c: [-0.68, 0.3, -0.58], e: [0.62, -0.62, 0.48] }],
      [4.89, { at: SCREEN(0.674, 0.775, 0.373), b: [0.76, 0.59, -0.28], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [5.05, { at: SCREEN(0.675, 0.782, 0.373), b: [0.73, 0.61, -0.3], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [5.55, { at: SCREEN(0.681, 0.791, 0.373), b: [0.69, 0.65, -0.32], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [5.8, { at: SCREEN(0.678, 0.799, 0.375), b: [0.66, 0.69, -0.3], c: [-0.66, 0.36, -0.58], e: [0.62, -0.62, 0.48] }],
      [5.95, { at: SCREEN(0.705, 0.846, 0.363), b: [0.43, 0.88, -0.2], c: [-0.66, 0.2, -0.7], e: [0.6, -0.57, 0.55] }],
      [6.1, { at: SCREEN(0.727, 0.845, 0.332), b: [-0.02, 0.98, -0.04], c: [-0.65, 0.08, -0.74], e: [0.58, -0.53, 0.61] }],
      [6.28, REST],
      [6.4, REST]],
      shift: [[0.1, [0, 0, 0]], [0.45, [0, 0.026, 0]], [5.85, [0, 0.026, 0]], [6.15, [0, 0, 0]]],
      fingers: [[0.08, 'fist'], [0.4, 'look'], [5.85, 'look'], [6.15, 'fist']] },
    // tossed up off the open hand, twice (F held: again and again)
    { dur: 2.15, loop: [0.66, 1.36], cues: [[0.55, 'nadetoss'], [0.81, 'nadecatch'], [1.25, 'nadetoss'], [1.51, 'nadecatch']], hand: [
      [0, REST],
      [0.12, { at: SCREEN(0.73, 0.885, 0.335), b: [-0.06, 0.98, -0.02], c: [-0.65, 0.08, -0.74], e: [0.58, -0.52, 0.62] }],
      [0.22, { at: SCREEN(0.731, 0.98, 0.371), b: [0.02, 1, -0.08], c: [-0.66, 0.2, -0.7], e: [0.6, -0.57, 0.55] }],
      [0.33, { at: SCREEN(0.721, 1.053, 0.4), b: [0.1, 0.98, -0.15], c: [-0.66, 0.2, -0.7], e: [0.6, -0.57, 0.55] }],
      ...at(0.5, TOSS),
      [1, { at: SCREEN(0.655, 0.892, 0.414), b: [0.24, 0.95, -0.2], c: [-0.7, 0.3, -0.6], e: [0.6, -0.62, 0.5] }],
      ...at(1.2, TOSS),
      [1.7, { at: SCREEN(0.661, 0.876, 0.414), b: [0.27, 0.94, -0.2], c: [-0.7, 0.3, -0.6], e: [0.6, -0.62, 0.5] }],
      [1.84, { at: SCREEN(0.71, 0.926, 0.36), b: [0.05, 1, -0.08], c: [-0.66, 0.12, -0.72], e: [0.58, -0.52, 0.62] }],
      [2.05, REST],
      [2.15, REST]],
      turn: twice(UP.turn), tip: twice(UP.tip), lift: twice(UP.lift),
      shift: [[0.08, [0, 0, 0]], [0.3, [0, 0.026, 0]], [1.67, [0, 0.026, 0]], [2, [0, 0, 0]]],
      fingers: [[0.08, 'fist'], [0.3, 'look'], ...twice(UP.fingers), [1.7, 'look'], [2, 'fist']] },
  ],
} };
