// The finger-spin inspects of the Desert Eagle, the karambit and the Dual Berettas, after CS2's own, frame by frame. What is keyed is the HAND (where its
// knuckles are in view, which way it points and turns): the weapon goes with it, held in the fist or, with the index finger through the
// trigger guard / finger ring, swinging round that finger. So hand and wrist lead and the weapon follows, as in the video.
import * as THREE from 'three';
import { WEAPONS } from '../shared/weapons.js';
import { gunView } from './guns/index.js';

// Times in seconds. pivot: the middle of the guard (gun space; the knife: userData.pivot).
// hand: [t, { at: the knuckles, camera space; z: from the knuckles to the wrist, k: from the little finger to the index finger (or for a
//   hand closed round a pistol: m, u = the way its muzzle and its top point); e: the way the forearm goes on from the wrist }]
// grip: how far the hand is open, the weapon on the finger. turn: whole turns about the finger (+ = the muzzle comes up, over, back)
// left: how far the support hand is away. up / back: the way in from the aim and out to it. bob: the hand's own little circle in a spin
// loop: held key: [from, to] is gone through again (the hand stands still, the turns are even). stay: held key: time stops here
export const SPIN = {
  // raised to show its side; falls forward off the palm, twice round forwards, hangs a moment, then the fast spin backwards; caught
  // level, the other hand comes in, both raise it and settle into the aim
  deagle: { pivot: [0, -0.009, -0.068], dur: 4.35, up: 0.3, back: 0.42, bob: 0.005, loop: [2.3, 2.925],
    hand: [
      [0, { at: [0.15, -0.13, -0.42], m: [-0.3, 0.6, -0.75], u: [0.5, 0.75, 0.3], e: [0.4, -0.75, 0.55] }],
      [0.3, { at: [0.17, -0.1, -0.41], m: [-0.5, 0.72, -0.5], u: [0.75, 0.6, -0.1], e: [0.45, -0.75, 0.5] }],
      [0.62, { at: [0.18, -0.085, -0.38], m: [-0.42, 0.82, -0.4], u: [0.8, 0.5, 0], e: [0.45, -0.75, 0.5] }],
      [0.8, { at: [0.19, -0.1, -0.41], z: [0.62, -0.35, 0.7], k: [-0.05, 0.95, 0.1], e: [0.5, -0.65, 0.6] }],
      [0.98, { at: [0.19, -0.165, -0.43], z: [0.82, -0.2, 0.52], k: [0.05, 0.95, 0.15], e: [0.5, -0.65, 0.6] }],
      [1.22, { at: [0.185, -0.12, -0.42], z: [0.86, -0.12, 0.5], k: [0.05, 0.95, 0.2], e: [0.5, -0.65, 0.6] }],
      [1.5, { at: [0.18, -0.13, -0.42], z: [0.85, -0.18, 0.5], k: [0.1, 0.95, 0.15], e: [0.5, -0.65, 0.6] }],
      [1.78, { at: [0.15, -0.17, -0.42], z: [0.78, -0.35, 0.52], k: [0.3, 0.92, 0.1], e: [0.52, -0.62, 0.6] }],
      [2.02, { at: [0.175, -0.115, -0.41], z: [0.78, -0.28, 0.55], k: [0.32, 0.92, 0], e: [0.5, -0.65, 0.6] }],
      [2.3, { at: [0.175, -0.125, -0.41], z: [0.78, -0.28, 0.55], k: [0.3, 0.93, 0], e: [0.5, -0.65, 0.6] }],
      [2.925, { at: [0.175, -0.125, -0.41], z: [0.78, -0.28, 0.55], k: [0.3, 0.93, 0], e: [0.5, -0.65, 0.6] }],
      [3.4, { at: [0.17, -0.105, -0.41], z: [0.7, -0.3, 0.62], k: [0.12, 0.95, 0.1], e: [0.48, -0.68, 0.58] }],
      [3.56, { at: [0.155, -0.1, -0.41], m: [-0.7, 0.3, -0.62], u: [0.25, 0.95, 0.1], e: [0.45, -0.72, 0.5] }],
      [3.74, { at: [0.15, -0.075, -0.38], m: [-0.42, 0.8, -0.42], u: [0.75, 0.5, 0.2], e: [0.4, -0.78, 0.45] }],
      [3.96, { at: [0.15, -0.075, -0.37], m: [-0.15, 0.93, -0.35], u: [0.6, 0.4, 0.65], e: [0.4, -0.78, 0.45] }],
      [4.35, { at: [0.12, -0.12, -0.39], m: [-0.05, 0.4, -0.9], u: [0.2, 0.9, 0.4], e: [0.4, -0.7, 0.55] }],
    ],
    grip: [[0.7, 0], [0.84, 1], [3.44, 1], [3.6, 0]],
    turn: [[0.74, 0], [0.95, -0.27], [1.62, -2.2], [1.76, -2.3], [1.88, -2.26], [2.1, -1.64], [2.3, -1], [2.925, 1], [3.1, 1.56], [3.3, 2.22], [3.42, 2.72], [3.52, 2.94], [3.62, 3]],
    left: [[0, 0], [0.22, 1], [3.36, 1], [3.68, 0]] },
  // the fist turns thumb up and lets the knife swing once round the finger, catches it, holds it up blade out of the fist, palm to the
  // face; turned back over, the knife goes round once more on the way home
  knife: { dur: 4.55, up: 0.3, back: 0.3, bob: 0.003, stay: 2.6,
    hand: [
      [0, { at: [0.075, -0.13, -0.37], z: [0.75, -0.5, 0.5], k: [-0.85, 0.2, -0.3], e: [0.7, -0.5, 0.5] }],
      [0.18, { at: [0.085, -0.15, -0.38], z: [0.7, -0.5, 0.55], k: [-0.5, 0.75, -0.1], e: [0.65, -0.55, 0.55] }],
      [0.3, { at: [0.13, -0.075, -0.39], z: [0.6, -0.55, 0.6], k: [-0.2, 0.92, -0.2], e: [0.6, -0.6, 0.5] }],
      [0.42, { at: [0.165, -0.05, -0.39], z: [0.55, -0.5, 0.67], k: [0.15, 0.92, 0.2], e: [0.55, -0.65, 0.5] }],
      [0.55, { at: [0.16, -0.08, -0.39], z: [0.55, -0.45, 0.67], k: [0.2, 0.92, 0.25], e: [0.55, -0.65, 0.5] }],
      [0.7, { at: [0.145, -0.1, -0.385], z: [0.6, -0.4, 0.65], k: [0, 0.97, 0], e: [0.55, -0.65, 0.5] }],
      [1.0, { at: [0.13, -0.035, -0.365], z: [0.81, -0.14, 0.55], k: [-0.32, 0.93, 0.15], e: [0.64, -0.6, 0.48] }],
      [1.4, { at: [0.13, 0.005, -0.35], z: [0.84, -0.06, 0.53], k: [-0.38, 0.88, 0.27], e: [0.67, -0.57, 0.48] }],
      [2.6, { at: [0.133, 0, -0.35], z: [0.83, -0.05, 0.54], k: [-0.4, 0.88, 0.22], e: [0.67, -0.57, 0.48] }],
      [3.4, { at: [0.13, 0.004, -0.35], z: [0.84, -0.06, 0.53], k: [-0.37, 0.88, 0.27], e: [0.67, -0.57, 0.48] }],
      [3.7, { at: [0.17, -0.04, -0.385], z: [0.6, -0.55, 0.6], k: [-0.25, 0.93, 0], e: [0.6, -0.6, 0.5] }],
      [3.86, { at: [0.155, -0.015, -0.39], z: [0.65, -0.52, 0.55], k: [-0.5, 0.75, 0.05], e: [0.65, -0.55, 0.5] }],
      [4.05, { at: [0.165, -0.05, -0.39], z: [0.68, -0.5, 0.55], k: [-0.6, 0.7, 0], e: [0.65, -0.55, 0.5] }],
      [4.25, { at: [0.135, -0.075, -0.38], z: [0.72, -0.45, 0.52], k: [-0.85, 0.35, -0.2], e: [0.7, -0.5, 0.5] }],
      [4.55, { at: [0.08, -0.125, -0.37], z: [0.75, -0.45, 0.5], k: [-0.95, 0.05, -0.2], e: [0.7, -0.5, 0.5] }],
    ],
    grip: [[0.14, 0], [0.28, 1], [0.62, 1], [0.76, 0], [3.6, 0], [3.74, 1], [4.06, 1], [4.22, 0]],
    turn: [[0.16, 0], [0.3, -0.12], [0.42, -0.45], [0.55, -0.6], [0.64, -0.88], [0.74, -1], [3.68, -1], [3.8, -0.88], [3.92, -0.55], [4.02, -0.32], [4.1, -0.12], [4.22, 0]],
    left: [[0, 0]] },
  // <talon spin>
  // the Talon (CS2, dggdg8vnbGk 151.66 to 156.2 s): the open hand comes up, thumb up, and lets the knife swing once round the finger, behind the hand and back
  // over it into the fingers; held up in the open palm (slip, loose: see openHand), scales to the eye, the thumb off it; the hand rolls over, its back to the
  // eye, and the knife goes round once more (155.2 to 155.8 s). (grip 0.002, not 0: arms.js would open the fingers for a knife that is not straight in the fist). alt, the other
  // one (148.7 to 151.2 s): seven turns on the finger of the flat hand, which bobs with them
  // open, bend, thumb: see openHand
  knife_talon: { dur: 4.55, up: 0.16, back: 0.25, bob: 0, stay: 2.2,
    hand: [
      [0, { at: [0.079, -0.12, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
      [0.08, { at: [0.081, -0.146, -0.38], z: [0.4, -0.42, 0.8], k: [-0.88, 0.35, 0], e: [0.4, -0.48, 0.76] }],
      [0.17, { at: [0.074, -0.141, -0.345], z: [0.6, -0.45, 0.65], k: [-0.4, 0.88, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.25, { at: [0.085, -0.149, -0.345], z: [0.68, -0.48, 0.55], k: [0, 0.95, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.31, { at: [0.133, -0.095, -0.345], z: [0.72, -0.5, 0.48], k: [0.3, 0.9, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.37, { at: [0.17, -0.062, -0.345], z: [0.7, -0.54, 0.47], k: [0.42, 0.85, 0.15], e: [0.6, -0.62, 0.5] }],
      [0.43, { at: [0.181, -0.035, -0.345], z: [0.64, -0.6, 0.48], k: [0.55, 0.8, 0.18], e: [0.6, -0.62, 0.5] }],
      [0.51, { at: [0.192, -0.05, -0.345], z: [0.6, -0.62, 0.5], k: [0.62, 0.75, 0.2], e: [0.6, -0.62, 0.5] }],
      [0.57, { at: [0.185, -0.066, -0.345], z: [0.56, -0.62, 0.55], k: [0.6, 0.77, 0.2], e: [0.6, -0.62, 0.5] }],
      [0.63, { at: [0.181, -0.079, -0.345], z: [0.56, -0.62, 0.55], k: [0.45, 0.87, 0.2], e: [0.6, -0.62, 0.5] }],
      [0.7, { at: [0.16, -0.093, -0.345], z: [0.5, -0.72, 0.5], k: [0.42, 0.78, 0.45], e: [0.6, -0.62, 0.5] }],
      [0.8, { at: [0.136, -0.075, -0.345], z: [0.35, -0.82, 0.45], k: [0.5, 0.5, 0.7], e: [0.52, -0.7, 0.5] }],
      [0.92, { at: [0.134, -0.044, -0.345], z: [0.3, -0.86, 0.4], k: [0.78, 0.42, 0.45], e: [0.52, -0.7, 0.5] }],
      [1.08, { at: [0.127, -0.019, -0.345], z: [0.29, -0.87, 0.36], k: [0.9, 0.36, 0.2], e: [0.54, -0.7, 0.48] }],
      [1.3, { at: [0.125, -0.008, -0.345], z: [0.285, -0.88, 0.34], k: [0.93, 0.335, 0.12], e: [0.54, -0.7, 0.48] }],
      [2.2, { at: [0.126, -0.01, -0.345], z: [0.285, -0.88, 0.34], k: [0.93, 0.335, 0.12], e: [0.54, -0.7, 0.48] }],
      [3.38, { at: [0.125, -0.008, -0.345], z: [0.285, -0.88, 0.34], k: [0.93, 0.335, 0.12], e: [0.54, -0.7, 0.48] }],
      [3.5, { at: [0.122, -0.012, -0.345], z: [0.29, -0.87, 0.38], k: [0.84, 0.4, 0.36], e: [0.54, -0.68, 0.49] }],
      [3.56, { at: [0.125, -0.022, -0.345], z: [0.3, -0.86, 0.41], k: [0.52, 0.45, 0.72], e: [0.56, -0.66, 0.5] }],
      [3.62, { at: [0.145, -0.036, -0.345], z: [0.36, -0.85, 0.38], k: [0.2, 0.46, 0.87], e: [0.58, -0.64, 0.5] }],
      [3.7, { at: [0.195, -0.045, -0.345], z: [0.48, -0.8, 0.3], k: [0.12, 0.5, 0.86], e: [0.6, -0.62, 0.5] }],
      [3.79, { at: [0.226, -0.03, -0.345], z: [0.52, -0.78, 0.3], k: [0.08, 0.5, 0.86], e: [0.6, -0.62, 0.5] }],
      [3.88, { at: [0.2, -0.01, -0.345], z: [0.66, -0.62, 0.42], k: [-0.05, 0.2, 0.97], e: [0.6, -0.62, 0.5] }],
      [3.95, { at: [0.17, -0.005, -0.345], z: [0.76, -0.42, 0.49], k: [-0.5, -0.3, 0.8], e: [0.62, -0.58, 0.52] }],
      [4.02, { at: [0.19, -0.02, -0.345], z: [0.66, -0.58, 0.48], k: [-0.6, -0.15, 0.78], e: [0.6, -0.62, 0.5] }],
      [4.1, { at: [0.21, -0.035, -0.345], z: [0.55, -0.7, 0.46], k: [-0.4, 0.15, 0.9], e: [0.6, -0.62, 0.5] }],
      [4.18, { at: [0.19, -0.032, -0.345], z: [0.64, -0.55, 0.54], k: [-0.7, 0.3, 0.65], e: [0.58, -0.6, 0.55] }],
      [4.26, { at: [0.166, -0.054, -0.345], z: [0.5, -0.42, 0.76], k: [-0.88, 0.42, 0.2], e: [0.47, -0.5, 0.73] }],
      [4.36, { at: [0.122, -0.109, -0.38], z: [0.25, -0.36, 0.9], k: [-0.97, 0.02, 0.05], e: [0.25, -0.4, 0.88] }],
      [4.55, { at: [0.079, -0.12, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
    ],
    grip: [[0.1, 0], [0.22, 1], [0.66, 1], [0.78, 0.002], [3.6, 0.002], [3.7, 1], [4.16, 1], [4.27, 0]],
    turn: [[0.25, 0], [0.31, 0.07], [0.35, 0.16], [0.4, 0.27], [0.44, 0.37], [0.49, 0.42], [0.55, 0.49], [0.59, 0.59], [0.63, 0.74], [0.67, 0.83], [0.72, 0.82], [3.6, 0.82], [3.7, 0.77], [3.79, 0.79], [3.84, 0.88], [3.88, 1.01], [3.91, 1.08], [3.94, 1.19], [3.97, 1.28], [4, 1.37], [4.04, 1.5], [4.08, 1.66], [4.12, 1.82], [4.2, 1.95], [4.26, 2]],
    open: [[0.12, 0], [0.3, 1], [0.6, 1], [0.72, 0.4], [4.1, 0.35], [4.24, 0]], bend: [[0.2, 0], [0.32, 50], [0.62, 50], [0.8, 0], [3.6, 0], [3.7, 50], [4.12, 50], [4.24, 0]], thumb: [[0.05, 0], [0.18, 1], [4.12, 1], [4.27, 0]], loose: [[0.62, 0], [0.75, 0.4], [0.95, 0.4], [1.4, 1], [3.4, 1], [3.55, 0.45], [3.64, 0.45], [3.72, 0]], lift: [30, 20, 10, 28, 36, 18, 18, 28, 16, 10, 20, 14], slip: { at: [[0.6, 0], [0.75, 1], [3.6, 1], [3.7, 0]], by: [0.014, 0.045, 0.03] },
    left: [[0, 0]],
    alt: { dur: 2.5, up: 0.14, back: 0.2, bob: -0.016, loop: [0.89, 1.975],
    hand: [
      [0, { at: [0.079, -0.12, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
      [0.06, { at: [0.098, -0.146, -0.38], z: [0.4, -0.42, 0.8], k: [-0.88, 0.35, 0], e: [0.4, -0.48, 0.76] }],
      [0.13, { at: [0.1, -0.112, -0.345], z: [0.6, -0.45, 0.65], k: [-0.4, 0.88, 0.1], e: [0.72, -0.48, 0.5] }],
      [0.21, { at: [0.14, -0.054, -0.345], z: [0.75, -0.42, 0.5], k: [0, 0.95, 0.1], e: [0.72, -0.48, 0.5] }],
      [0.27, { at: [0.155, -0.037, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.15], e: [0.72, -0.48, 0.5] }],
      [0.39, { at: [0.126, -0.05, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.16], e: [0.72, -0.48, 0.5] }],
      [0.51, { at: [0.133, -0.066, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.16], e: [0.72, -0.48, 0.5] }],
      [0.89, { at: [0.118, -0.05, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.16], e: [0.72, -0.48, 0.5] }],
      [1.43, { at: [0.122, -0.043, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.16], e: [0.72, -0.48, 0.5] }],
      [1.975, { at: [0.126, -0.048, -0.345], z: [0.79, -0.43, 0.43], k: [0.04, 0.97, 0.16], e: [0.72, -0.48, 0.5] }],
      [2.04, { at: [0.14, -0.029, -0.345], z: [0.78, -0.4, 0.48], k: [0.12, 0.93, 0.15], e: [0.72, -0.48, 0.5] }],
      [2.12, { at: [0.155, 0.033, -0.345], z: [0.66, -0.52, 0.53], k: [0, 0.93, 0.1], e: [0.6, -0.62, 0.5] }],
      [2.18, { at: [0.14, 0.033, -0.345], z: [0.62, -0.5, 0.6], k: [-0.45, 0.85, 0.05], e: [0.6, -0.62, 0.5] }],
      [2.24, { at: [0.118, -0.041, -0.345], z: [0.5, -0.42, 0.75], k: [-0.88, 0.35, 0], e: [0.5, -0.5, 0.7] }],
      [2.31, { at: [0.098, -0.137, -0.38], z: [0.25, -0.36, 0.9], k: [-0.97, 0.02, 0.05], e: [0.25, -0.4, 0.88] }],
      [2.5, { at: [0.079, -0.12, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
    ],
    grip: [[0.08, 0], [0.18, 1], [2.16, 1], [2.26, 0]],
    turn: [[0.18, 0], [0.24, 0.1], [0.28, 0.28], [0.32, 0.42], [0.4, 0.51], [0.44, 0.6], [0.47, 0.75], [0.5, 0.9], [0.56, 1], [0.65, 1.17], [0.74, 1.4], [0.8, 1.53], [0.85, 1.72], [0.89, 2], [1.165, 3], [1.43, 4], [1.705, 5], [1.975, 6], [2.05, 6.25], [2.1, 6.48], [2.14, 6.75], [2.18, 6.86], [2.23, 7]],
    open: [[0.1, 0], [0.25, 1], [2.1, 1], [2.2, 0]], bend: [[0.12, 0], [0.24, 50], [2.08, 50], [2.2, 0]], thumb: [[0.05, 0], [0.15, 1], [2.2, 1], [2.32, 0]],
    left: [[0, 0]] } },
  // </talon spin>
  // a pistol in each hand (hand and h: as below): both stood up side by side, backs of the hands to the eye; turned over to show their
  // inner sides, the fingers loose; the muzzles tap together; both dip and are thrown once round the finger, the left one just
  // after the right one; caught, back into the aim. The left one's keys are those of a right hand (x mirrored).
  // m, u: the way the gun points and its top; h: the hand opened behind the gun, the index finger hooked through the guard;
  // open: how far the fingers are loose on the grip
  elite: { two: true, pivot: [0, -0.008, -0.066], dur: 4.6, up: 0.3, back: 0.4,
    R: { hand: [
      [0, { at: [0.15, -0.15, -0.42], m: [-0.12, 0.35, -0.93], u: [-0.1, 0.95, 0.3], e: [0.45, -0.6, 0.65] }],
      [0.25, { at: [0.135, -0.125, -0.41], m: [-0.02, 0.92, -0.38], u: [-0.5, 0.3, 0.8], e: [0.45, -0.68, 0.55] }],
      [0.45, { at: [0.135, -0.122, -0.41], m: [0.08, 0.94, -0.34], u: [-0.5, 0.3, 0.8], e: [0.45, -0.68, 0.55] }],
      [0.68, { at: [0.135, -0.125, -0.41], m: [0.04, 0.92, -0.38], u: [-0.5, 0.35, 0.8], e: [0.45, -0.68, 0.55] }],
      [0.88, { at: [0.15, -0.155, -0.4], m: [-0.45, 0.62, -0.62], u: [0.1, 0.8, 0.6], e: [0.48, -0.65, 0.55] }],
      [1.12, { at: [0.186, -0.115, -0.37], m: [-0.88, 0.26, -0.34], u: [0.2, 0.96, 0.05], e: [0.5, -0.65, 0.5] }],
      [1.3, { at: [0.19, -0.108, -0.365], m: [-0.9, 0.24, -0.32], u: [0.2, 0.97, 0.05], e: [0.5, -0.65, 0.5] }],
      [2.5, { at: [0.192, -0.112, -0.368], m: [-0.89, 0.26, -0.33], u: [0.2, 0.96, 0.05], e: [0.5, -0.65, 0.5] }],
      [2.82, { at: [0.205, -0.135, -0.4], m: [-0.76, 0.4, -0.5], u: [0.3, 0.9, 0.15], e: [0.5, -0.65, 0.5] }],
      [3.1, { at: [0.158, -0.165, -0.41], m: [-0.84, 0.24, -0.46], u: [0.2, 0.96, 0.1], e: [0.5, -0.65, 0.5] }],
      [3.32, { at: [0.182, -0.165, -0.41], m: [-0.74, 0.35, -0.56], u: [0.2, 0.93, 0.2], e: [0.5, -0.65, 0.5] }],
      [3.58, { at: [0.208, -0.215, -0.41], m: [-0.72, 0, -0.68], u: [0, 1, 0], e: [0.5, -0.6, 0.55] }],
      [3.7, { at: [0.215, -0.235, -0.41], m: [-0.76, -0.22, -0.6], u: [-0.2, 0.97, 0], e: [0.5, -0.6, 0.55] }],
      [3.82, { at: [0.2, -0.13, -0.41], m: [-0.84, 0.1, -0.5], u: [0.05, 1, 0], e: [0.5, -0.65, 0.5], h: 1 }],
      [3.92, { at: [0.2, -0.13, -0.41], m: [-0.84, 0.08, -0.5], u: [0.05, 1, 0], e: [0.5, -0.65, 0.5], h: 1 }],
      [4.02, { at: [0.195, -0.17, -0.42], m: [-0.75, 0.05, -0.66], u: [0, 1, 0], e: [0.5, -0.62, 0.55], h: 1 }],
      [4.12, { at: [0.185, -0.2, -0.42], m: [-0.62, 0.15, -0.76], u: [0.05, 0.98, 0.15], e: [0.48, -0.6, 0.6] }],
      [4.6, { at: [0.15, -0.15, -0.42], m: [-0.15, 0.3, -0.94], u: [-0.05, 0.95, 0.3], e: [0.45, -0.6, 0.65] }],
    ],
    grip: [[3.7, 0], [3.8, 1], [3.96, 1], [4.08, 0]], turn: [[3.7, 0], [3.77, 0.09], [3.82, 0.27], [3.87, 0.5], [3.92, 0.73], [3.97, 0.9], [4.05, 1]],
    open: [[0.95, 0], [1.2, 1], [2.52, 1], [2.75, 0]] },
    L: { hand: [
      [0, { at: [0.15, -0.15, -0.42], m: [-0.12, 0.35, -0.93], u: [-0.1, 0.95, 0.3], e: [0.45, -0.6, 0.65] }],
      [0.24, { at: [0.145, -0.128, -0.41], m: [-0.12, 0.93, -0.35], u: [-0.5, 0.25, 0.82], e: [0.5, -0.65, 0.55] }],
      [0.45, { at: [0.145, -0.125, -0.41], m: [-0.04, 0.95, -0.32], u: [-0.42, 0.25, 0.86], e: [0.5, -0.65, 0.55] }],
      [0.68, { at: [0.145, -0.128, -0.41], m: [-0.1, 0.93, -0.35], u: [-0.45, 0.3, 0.84], e: [0.5, -0.65, 0.55] }],
      [0.85, { at: [0.15, -0.155, -0.41], m: [-0.4, 0.72, -0.56], u: [0.05, 0.7, 0.7], e: [0.48, -0.65, 0.55] }],
      [1.1, { at: [0.184, -0.18, -0.39], m: [-0.8, 0.45, -0.38], u: [0.4, 0.9, 0.05], e: [0.5, -0.65, 0.5] }],
      [1.3, { at: [0.188, -0.178, -0.385], m: [-0.82, 0.43, -0.36], u: [0.4, 0.9, 0.05], e: [0.5, -0.65, 0.5] }],
      [2.5, { at: [0.19, -0.182, -0.388], m: [-0.81, 0.45, -0.37], u: [0.4, 0.9, 0.05], e: [0.5, -0.65, 0.5] }],
      [2.82, { at: [0.186, -0.185, -0.4], m: [-0.7, 0.58, -0.42], u: [0.5, 0.8, 0.2], e: [0.5, -0.65, 0.5] }],
      [3.1, { at: [0.137, -0.18, -0.41], m: [-0.75, 0.45, -0.48], u: [0.35, 0.88, 0.2], e: [0.5, -0.65, 0.5] }],
      [3.32, { at: [0.168, -0.175, -0.41], m: [-0.65, 0.5, -0.56], u: [0.3, 0.85, 0.3], e: [0.5, -0.65, 0.5] }],
      [3.6, { at: [0.185, -0.21, -0.41], m: [-0.7, 0.22, -0.66], u: [0.1, 0.97, 0.1], e: [0.5, -0.6, 0.55] }],
      [3.75, { at: [0.19, -0.24, -0.41], m: [-0.75, 0, -0.64], u: [0, 1, 0], e: [0.5, -0.6, 0.55] }],
      [3.87, { at: [0.18, -0.12, -0.41], m: [-0.8, 0.12, -0.55], u: [0.05, 1, 0], e: [0.5, -0.65, 0.5], h: 1 }],
      [3.98, { at: [0.175, -0.115, -0.41], m: [-0.78, 0.15, -0.56], u: [0.05, 1, 0], e: [0.5, -0.65, 0.5], h: 1 }],
      [4.07, { at: [0.155, -0.14, -0.41], m: [-0.65, 0.38, -0.65], u: [0.2, 0.92, 0.2], e: [0.48, -0.65, 0.55], h: 1 }],
      [4.18, { at: [0.15, -0.175, -0.42], m: [-0.58, 0.45, -0.68], u: [0.2, 0.88, 0.35], e: [0.48, -0.62, 0.6] }],
      [4.6, { at: [0.15, -0.15, -0.42], m: [-0.15, 0.3, -0.94], u: [-0.05, 0.95, 0.3], e: [0.45, -0.6, 0.65] }],
    ],
    grip: [[3.75, 0], [3.85, 1], [4.01, 1], [4.13, 0]], turn: [[3.75, 0], [3.82, 0.1], [3.87, 0.32], [3.92, 0.56], [3.97, 0.77], [4.02, 0.92], [4.1, 1]],
    open: [[0.95, 0], [1.2, 1], [2.52, 1], [2.75, 0]] } },
};
// The R8's draw: it comes up grip first, swung round the trigger finger into the fist, a look along its side, then spun once more, muzzle over the top, and caught level (CS:GO's own)
const DRAW = {
  revolver: { pivot: [0, -0.006, -0.028], dur: 0.9, up: 0.02, back: 0.2, bob: 0.004,
    hand: [
      [0, { at: [0.1, -0.36, -0.42], z: [0.75, -0.3, 0.55], k: [0.1, 0.95, 0.1], e: [0.5, -0.65, 0.6] }],
      [0.1, { at: [0.13, -0.19, -0.42], z: [0.78, -0.3, 0.55], k: [0.1, 0.95, 0.1], e: [0.5, -0.65, 0.6] }],
      [0.25, { at: [0.16, -0.105, -0.41], m: [-0.72, 0.42, -0.55], u: [0.45, 0.88, 0.05], e: [0.45, -0.72, 0.52] }],
      [0.44, { at: [0.175, -0.135, -0.41], m: [-0.6, 0.62, -0.5], u: [0.6, 0.76, 0.15], e: [0.45, -0.72, 0.52] }],
      [0.6, { at: [0.175, -0.125, -0.42], z: [0.7, -0.32, 0.64], k: [0.1, 0.95, 0.1], e: [0.48, -0.66, 0.6] }],
      [0.74, { at: [0.17, -0.145, -0.42], z: [0.5, -0.35, 0.8], k: [0, 0.95, 0.3], e: [0.45, -0.6, 0.65] }],
      [0.9, { at: [0.17, -0.15, -0.42], z: [0.4, -0.35, 0.85], k: [0, 0.95, 0.35], e: [0.42, -0.6, 0.68] }],
    ],
    grip: [[0, 1], [0.14, 1], [0.24, 0], [0.43, 0], [0.53, 1], [0.66, 1], [0.8, 0]],
    turn: [[0, -0.62], [0.1, -0.32], [0.22, 0], [0.45, 0], [0.56, 0.36], [0.66, 0.78], [0.76, 1]],
    left: [[0, 1], [0.56, 1], [0.82, 0]] },
  // the Desert Eagle's draw (CS2, boSwnyDyezU 111.0 to 111.73 s): it comes up on its side, the hand turns its palm to the eye and lets go; the pistol goes once
  // round the finger, muzzle up, over to the eye, down and away, and is caught as the hand turns back; the other hand comes in, both settle into the aim
  deagle: { pivot: [0, -0.009, -0.068], dur: 0.74, up: 0.01, back: 0.2, bob: 0,
    hand: [
      [0, { at: [0.1, -0.4, -0.46], m: [-0.7, -0.4, -0.58], u: [-0.25, 0.9, 0], e: [0.45, -0.72, 0.52] }],
      [0.07, { at: [0.115, -0.26, -0.46], m: [-0.7, -0.3, -0.62], u: [-0.2, 0.95, 0], e: [0.45, -0.72, 0.52] }],
      [0.1, { at: [0.125, -0.2, -0.46], m: [-0.72, -0.02, -0.68], u: [0, 1, 0.05], e: [0.45, -0.72, 0.52] }],
      [0.133, { at: [0.14, -0.175, -0.46], m: [-0.6, 0.42, -0.66], u: [0.4, 0.87, 0.2], e: [0.45, -0.74, 0.5] }],
      [0.167, { at: [0.155, -0.15, -0.46], z: [0.6, -0.42, 0.66], k: [0.05, 0.96, 0.25], e: [0.45, -0.74, 0.5] }],
      [0.2, { at: [0.175, -0.125, -0.46], z: [0.63, -0.42, 0.62], k: [0.08, 0.98, 0.15], e: [0.45, -0.74, 0.5] }],
      [0.233, { at: [0.195, -0.1, -0.46], z: [0.65, -0.5, 0.5], k: [0.32, 0.93, 0.12], e: [0.44, -0.76, 0.48] }],
      [0.27, { at: [0.215, -0.075, -0.45], z: [0.66, -0.56, 0.36], k: [0.58, 0.8, 0.1], e: [0.42, -0.78, 0.46] }],
      [0.33, { at: [0.24, -0.055, -0.45], z: [0.68, -0.54, 0.3], k: [0.55, 0.82, 0.1], e: [0.42, -0.78, 0.46] }],
      [0.37, { at: [0.25, -0.05, -0.45], z: [0.7, -0.5, 0.32], k: [0.5, 0.85, 0.1], e: [0.43, -0.77, 0.47] }],
      [0.41, { at: [0.255, -0.058, -0.45], z: [0.7, -0.46, 0.4], k: [0.4, 0.9, 0.1], e: [0.45, -0.74, 0.5] }],
      [0.467, { at: [0.255, -0.088, -0.45], m: [-0.78, 0.22, -0.58], u: [0.2, 0.97, 0.1], e: [0.52, -0.64, 0.57] }],
      [0.5, { at: [0.24, -0.11, -0.45], m: [-0.7, 0.34, -0.63], u: [0.3, 0.92, 0.18], e: [0.5, -0.66, 0.57] }],
      [0.533, { at: [0.22, -0.135, -0.46], m: [-0.55, 0.4, -0.73], u: [0.3, 0.9, 0.25], e: [0.47, -0.68, 0.57] }],
      [0.6, { at: [0.19, -0.16, -0.47], m: [-0.32, 0.32, -0.88], u: [0.18, 0.93, 0.3], e: [0.44, -0.7, 0.57] }],
      [0.74, { at: [0.17, -0.16, -0.47], m: [-0.1, 0.2, -0.97], u: [0.05, 0.97, 0.2], e: [0.42, -0.7, 0.57] }],
    ],
    grip: [[0.135, 0], [0.205, 1], [0.383, 1], [0.465, 0]],
    turn: [[0.12, 0], [0.167, 0.15], [0.2, 0.22], [0.233, 0.26], [0.267, 0.36], [0.3, 0.51], [0.333, 0.64], [0.367, 0.735], [0.4, 0.82], [0.433, 0.91], [0.467, 0.98], [0.5, 1]],
    left: [[0, 1], [0.36, 1], [0.56, 0]] },
  // the karambit's draw (CS2): the hand comes up index finger first, the knife hanging from it by the ring; it swings up behind the hand, over the top and
  // down in front, on round behind while the hand turns palm down, and is caught as it comes out to the right
  knife: { dur: 0.8, up: 0.01, back: 0.18, bob: 0.003, cues: [[0.2, 'knifeflip'], [0.54, 'knifecatch']],
    hand: [
      [0, { at: [0.25, -0.42, -0.4], z: [0.35, -0.85, 0.35], k: [-0.85, -0.3, 0.4], e: [0.4, -0.78, 0.5] }],
      [0.08, { at: [0.25, -0.18, -0.4], z: [0.4, -0.82, 0.35], k: [-0.85, -0.32, 0.4], e: [0.4, -0.78, 0.5] }],
      [0.14, { at: [0.25, -0.05, -0.4], z: [0.55, -0.62, 0.5], k: [-0.78, -0.3, 0.5], e: [0.44, -0.74, 0.5] }],
      [0.2, { at: [0.25, -0.01, -0.4], z: [0.6, -0.38, 0.7], k: [-0.77, -0.18, 0.6], e: [0.48, -0.66, 0.58] }],
      [0.28, { at: [0.235, -0.01, -0.4], z: [0.52, -0.2, 0.83], k: [-0.85, -0.1, 0.5], e: [0.5, -0.56, 0.66] }],
      [0.36, { at: [0.235, -0.03, -0.4], z: [0.5, -0.2, 0.84], k: [-0.86, -0.1, 0.5], e: [0.5, -0.55, 0.67] }],
      [0.44, { at: [0.23, -0.06, -0.39], z: [0.54, -0.28, 0.8], k: [-0.83, -0.12, 0.54], e: [0.52, -0.52, 0.68] }],
      [0.52, { at: [0.2, -0.09, -0.385], z: [0.6, -0.36, 0.7], k: [-0.78, -0.14, 0.58], e: [0.54, -0.5, 0.67] }],
      [0.62, { at: [0.135, -0.115, -0.375], z: [0.36, -0.36, 0.86], k: [-0.92, -0.08, 0.34], e: [0.36, -0.42, 0.83] }],
      [0.8, { at: [0.09, -0.115, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
    ],
    grip: [[0, 1], [0.44, 1], [0.56, 0]],
    turn: [[0, -1.4], [0.13, -1.33], [0.18, -1.2], [0.23, -0.98], [0.28, -0.76], [0.34, -0.56], [0.4, -0.38], [0.46, -0.2], [0.52, -0.05], [0.57, 0]],
    left: [[0, 0]] },
  // <talon draw>
  // the Talon's draw (CS2, dggdg8vnbGk 157.97 to 158.82 s, the same three times): the fist comes up thumb first and opens; the knife swings out of it on the ring,
  // to the left and up until it leans back over the hand, falls back the same way and is caught as the hand turns palm down
  knife_talon: { dur: 0.85, up: 0.01, back: 0.14, bob: 0, cues: [[0.23, 'knifeflip'], [0.66, 'knifecatch']],
    hand: [
      [0, { at: [0, -0.269, -0.345], z: [0.7, -0.55, 0.45], k: [0.1, 0.92, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.05, { at: [0.007, -0.186, -0.345], z: [0.7, -0.55, 0.45], k: [0.1, 0.92, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.13, { at: [0.015, -0.12, -0.345], z: [0.72, -0.52, 0.45], k: [0.15, 0.92, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.17, { at: [0.022, -0.108, -0.345], z: [0.82, -0.42, 0.38], k: [0.2, 0.92, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.21, { at: [0.022, -0.085, -0.345], z: [0.82, -0.42, 0.38], k: [0.3, 0.9, 0.15], e: [0.6, -0.62, 0.5] }],
      [0.25, { at: [0.026, -0.077, -0.345], z: [0.68, -0.4, 0.62], k: [0.35, 0.88, 0.25], e: [0.6, -0.62, 0.5] }],
      [0.29, { at: [0.059, -0.087, -0.345], z: [0.55, -0.36, 0.75], k: [0.36, 0.88, 0.25], e: [0.6, -0.62, 0.5] }],
      [0.33, { at: [0.063, -0.085, -0.345], z: [0.55, -0.38, 0.74], k: [0.38, 0.88, 0.2], e: [0.6, -0.62, 0.5] }],
      [0.37, { at: [0.066, -0.087, -0.345], z: [0.66, -0.42, 0.62], k: [0.36, 0.9, 0.15], e: [0.6, -0.62, 0.5] }],
      [0.41, { at: [0.07, -0.083, -0.345], z: [0.76, -0.46, 0.46], k: [0.26, 0.93, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.45, { at: [0.048, -0.062, -0.345], z: [0.78, -0.46, 0.42], k: [0.2, 0.94, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.49, { at: [0.026, -0.079, -0.345], z: [0.74, -0.45, 0.5], k: [0.15, 0.95, 0.1], e: [0.6, -0.62, 0.5] }],
      [0.53, { at: [0.015, -0.097, -0.345], z: [0.66, -0.42, 0.62], k: [0, 0.95, 0.15], e: [0.6, -0.62, 0.5] }],
      [0.57, { at: [0.011, -0.108, -0.345], z: [0.62, -0.4, 0.68], k: [-0.25, 0.9, 0.2], e: [0.6, -0.62, 0.5] }],
      [0.61, { at: [0.022, -0.112, -0.345], z: [0.64, -0.38, 0.67], k: [-0.7, 0.66, 0], e: [0.6, -0.62, 0.5] }],
      [0.65, { at: [0.037, -0.095, -0.345], z: [0.6, -0.38, 0.7], k: [-0.82, 0.56, -0.05], e: [0.55, -0.55, 0.62] }],
      [0.71, { at: [0.059, -0.083, -0.345], z: [0.45, -0.38, 0.8], k: [-0.9, 0.42, -0.05], e: [0.42, -0.48, 0.76] }],
      [0.85, { at: [0.079, -0.115, -0.37], z: [0.12, -0.32, 0.94], k: [-0.98, -0.03, 0.1], e: [0.15, -0.36, 0.92] }],
    ],
    grip: [[0, 1], [0.6, 1], [0.7, 0]],
    turn: [[0.17, 0], [0.21, -0.06], [0.23, -0.13], [0.25, -0.2], [0.27, -0.29], [0.29, -0.37], [0.31, -0.42], [0.33, -0.46], [0.37, -0.54], [0.39, -0.61], [0.41, -0.68], [0.45, -0.72], [0.47, -0.69], [0.49, -0.62], [0.51, -0.54], [0.53, -0.47], [0.55, -0.43], [0.57, -0.36], [0.59, -0.26], [0.62, -0.17], [0.65, -0.1], [0.69, 0]],
    open: [[0.05, 0], [0.18, 1], [0.54, 1], [0.64, 0]], bend: [[0, 0]], thumb: [[0, 1], [0.68, 1], [0.8, 0]],
    left: [[0, 0]] },
  // </talon draw>
};
// The inspects of all the other guns (after CS2's as well): view.inspect in guns/<id>.js, keyed as above (dur, up, back, hand; the grip hand's fist
// carries the gun). hold: it stays in the fist, no finger goes through the guard. left: how far the support hand is off the gun, out of view;
// mag: how far it is on the magazine instead of its usual place
for (const id in WEAPONS) { const I = gunView(id)?.inspect; if (I && !SPIN[id]) SPIN[id] = { hold: true, ...I }; }
export const spunDraw = (id) => !!DRAW[id];
export const drawSpin = (id) => DRAW[id].dur, drawCues = (id) => DRAW[id]?.cues, spinFor = (id) => SPIN[id] && !SPIN[id].hold ? SPIN[id] : DRAW[id];   // (spinFor: the one with an open finger)
export const spinTime = (id) => SPIN[id].dur;

const TAU = 2 * Math.PI, clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// a track of [t, value] through its keys without overshooting them (monotone cubic; flat at both ends)
function along(K, t) {
  if (!K) return 0;
  const n = K.length - 1; if (t <= K[0][0]) return K[0][1]; if (t >= K[n][0]) return K[n][1];
  let i = 0; while (t > K[i + 1][0]) i++;
  const s = (j) => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]), m = (j) => { if (j === 0 || j === n) return 0; const a = s(j - 1), b = s(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * K[i + 1][1] + (u3 - u2) * h * m(i + 1);
}

// once a frame, before the pose is built: vm.tw = { w: how far into the hand's own moves, g: how far open, l: the support hand away,
// a: the spin angle, t: the time in the tracks }. A cut-short spin (a shot, a reload) goes back fast, on round to the nearest whole turn
export function spinStep(vm, dt) {
  if (SPIN[vm.id]?.two) { twoStep(vm, SPIN[vm.id], dt); return vm.tw ||= { w: 0, g: 0, l: 0, a: 0, t: 0 }; }
  let S = SPIN[vm.id];
  if (S?.alt) {   // two of them: either as often (as in the videos), settled as it starts
    if (vm.spinFresh && vm.inspT >= 0) { vm.spinAlt = vm.forceVar !== undefined ? vm.forceVar % 2 === 1 : Math.random() < 0.5; if (vm.spinAlt) vm.inspDur = S.alt.dur; }
    if (vm.spinAlt) S = S.alt;
  }
  const D = vm.drawLive && DRAW[vm.id], tw = vm.tw ||= { w: 0, g: 0, l: 0, m: 0, a: 0, t: 0, r: 0, rw: 0, rg: 0, rl: 0 };
  if (D) {
    tw.S = D; const t = tw.t = vm.dk * D.dur; tw.w = ease(-0.01, D.up, t) * (1 - ease(D.dur - D.back, D.dur, t)); tw.g = along(D.grip, t); tw.l = along(D.left, t); tw.a = TAU * along(D.turn, t);
  } else if (S && vm.inspT >= 0) {
    tw.S = S; tw.m = along(S.mag, vm.inspT);
    if (vm.inspectHeld) {
      if (S.stay !== undefined && vm.inspT > S.stay && vm.inspT - dt <= S.stay + 1e-6) vm.inspT = S.stay;
      if (S.loop) { const [a, b] = S.loop; if (vm.inspT > b && vm.inspT - dt <= b + 1e-6) { const one = (b - a) / (along(S.turn, b) - along(S.turn, a)); while (vm.inspT - one > a) vm.inspT -= one; } }
    }
    const t = tw.t = vm.inspT, w = ease(0, S.up, t) * (1 - ease(S.dur - S.back, S.dur, t)), g = along(S.grip, t), l = along(S.left, t), a = TAU * along(S.turn, t);
    // started again while a cut-short one was still going back: on from where it is
    if (vm.spinFresh) { vm.spinFresh = false; tw.r = tw.a - TAU * Math.round(tw.a / TAU); tw.rw = tw.w; tw.rg = tw.g; tw.rl = tw.l; }
    const k = Math.exp(-dt * 22); tw.r *= k; tw.rw *= k; tw.rg *= k; tw.rl *= k;
    tw.w = Math.max(w, tw.rw); tw.g = Math.max(g, tw.rg); tw.l = Math.max(l, tw.rl); tw.a = a + tw.r;
  } else if (tw.w || tw.a || tw.g || tw.l) {
    const k = Math.exp(-dt * 22), whole = TAU * Math.round(tw.a / TAU);
    tw.w *= k; tw.g *= k; tw.l *= k; tw.m *= k; tw.a = whole + (tw.a - whole) * k;
    if (tw.w < 0.004 && tw.g < 0.004) tw.w = tw.g = tw.l = tw.m = tw.a = 0;
  }
  return tw;
}

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), M = new THREE.Matrix4(), P = new V3(), A = new V3(), Q = new Q4(), H = new Q4(), G = new Q4(), HP = new V3(), GP = new V3();
// a shot: the pistol is back in the aim at once (the flash and the tracer start at its muzzle before the next frame)
export function spinDrop(vm) {
  if (vm.tws) {
    if (!vm.tws.some(o => o.on)) return;
    const v = vm.cPose.v; vm.holder.position.set(v[0], v[1], v[2]); vm.holder.rotation.set(v[3], v[4], v[5]);
    vm.tws.forEach((o, i) => { twoRest(vm, o, i); const g = i ? vm.gun2 : vm.gun; g.position.copy(vm.gunHome[i]); g.rotation.set(0, i ? -0.05 : 0.05, 0); }); return;
  }
  const tw = vm.tw; if (!tw || !(tw.w || tw.a || tw.g || tw.l) || vm.kind(WEAPONS[vm.id]) === 'knife' || !vm.gun) return;
  tw.w = tw.g = tw.l = tw.m = tw.a = 0; const v = vm.cPose.v, h = vm.rhHome;
  vm.holder.position.set(v[0], v[1], v[2]); vm.holder.rotation.set(v[3], v[4], v[5]); vm.gun.position.set(0, 0, 0); vm.gun.quaternion.identity();
  if (h && vm.rh) { vm.rh.position.copy(h.pos); vm.rh.rotation.x = h.rx; }
  if (vm.lh) vm.lh.position.copy(vm.foreHome);
  for (const g of [vm.rh, vm.lh]) if (g?.userData.arm) g.userData.arm.aimed = false;   // (the forearms with it, not after it)
}

// a rotation that takes the directions a1, a2 (a2 only as far as it is square to a1) to b1, b2
const frame = (a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new V3().crossVectors(x, y))); };
const turnTo = (a1, a2, b1, b2) => frame(b1, b2).multiply(frame(a1, a2).invert());
// the keyed hand poses as rotations of this arm's hand, and its knuckles in the hand
function keysOf(vm, S, arm) {
  const h = vm.rhHome, fist = arm.poses[0], c = arm.knuckles(), z = new V3(0, 0, 1).applyQuaternion(arm.rest), on = new Q4().setFromAxisAngle(X, h.rx).multiply(fist.q), v = (a) => new V3(...a);
  const K = S.hand.map(([t, o]) => ({ t, at: v(o.at), e: v(o.e).normalize(), q: o.m ? turnTo(new V3(0, 0, -1), new V3(0, 1, 0), v(o.m), v(o.u)).multiply(on) : turnTo(z, c.k, v(o.z), v(o.k)) }));
  for (let i = 1; i < K.length; i++) if (K[i].q.dot(K[i - 1].q) < 0) K[i].q.set(-K[i].q.x, -K[i].q.y, -K[i].q.z, -K[i].q.w);
  return { arm, S, at: c.at, K };
}
// smooth through the keys (their neighbours give the speed at each)
function keyed(K, t, f, cs, out) {
  const n = K.length - 1; let i = 0; while (i < n - 1 && t > K[i + 1].t) i++;
  const h = K[i + 1].t - K[i].t, u = clamp01((t - K[i].t) / h), u2 = u * u, u3 = u2 * u, m = (j, c) => { const a = Math.max(0, j - 1), b = Math.min(n, j + 1); return (K[b][f][c] - K[a][f][c]) / (K[b].t - K[a].t); };
  for (const c of cs) out[c] = (2 * u3 - 3 * u2 + 1) * K[i][f][c] + (u3 - 2 * u2 + u) * h * m(i, c) + (3 * u2 - 2 * u3) * K[i + 1][f][c] + (u3 - u2) * h * m(i + 1, c);
  return out;
}
// (S.open) the hand with the knife on its finger: how far its other fingers are stretched instead of curled, and how far (S.bend, degrees) the index finger is
// bent to the palm, the ring staying where it is on it; S.thumb: how far the thumb stands off the closed fist.
// S.slip: how far the fist moves up to the ring, the index finger through it; S.loose: how far its other fingers let go (S.lift: degrees for each joint, from the index finger on). (poses' f: the thumb's joints, then the fingers', three each)
function openHand(arm, spin, S, tw) {
  const fist = arm.poses[0].f, on = arm.poses[spin], O = arm.ringHand ||= { p: on.p.clone(), q: on.q.clone(), f: on.f.map(q => q.clone()), thumb: fist.slice(0, 3).map(q => q.clone()), flat: arm.poses[arm.name.twirl]?.f || on.f, a: arm.b.find(b => b.name === 'index1').position, b: arm.b.find(b => b.name === 'index2').position, A: new THREE.Matrix4(), B: new THREE.Matrix4(), M: new THREE.Matrix4(), r: new Q4(), s: new V3() };
  const u = along(S.thumb, tw.t) * tw.w, o = along(S.open, tw.t), half = along(S.bend, tw.t) * Math.PI / 360;
  for (let i = 0; i < 3; i++) fist[i].slerpQuaternions(O.thumb[i], O.f[i], u);
  if (S.loose) {
    const l = along(S.loose, tw.t) * tw.w, slip = along(S.slip.at, tw.t) * tw.w, L = S.lift; O.fist ||= { p: arm.poses[0].p.clone(), f: fist.map(q => q.clone()) };
    for (let i = 3; i < 15; i++) fist[i].copy(O.fist.f[i]).multiply(O.r.setFromAxisAngle(X, -(i < 6 ? slip : l) * L[i - 3] * Math.PI / 180));
    arm.poses[0].p.copy(O.fist.p).addScaledVector(O.s.fromArray(S.slip.by), slip);
  }
  for (let i = 6; i < 15; i++) on.f[i].slerpQuaternions(O.f[i], O.flat[i], o);
  const finger = (out) => out.compose(O.a, on.f[3], ONE).multiply(O.M.compose(O.b, on.f[4], ONE));   // (the finger's second bone, in the hand)
  on.f[3].copy(O.f[3]); on.f[4].copy(O.f[4]); finger(O.A).premultiply(O.M.compose(O.p, O.q, ONE));
  on.f[3].multiply(O.r.setFromAxisAngle(X, half)); on.f[4].premultiply(O.r); finger(O.B); O.A.multiply(O.B.invert()).decompose(on.p, on.q, O.s);
}
const ONE = new V3(1, 1, 1), XYZ = ['x', 'y', 'z'], XYZW = ['x', 'y', 'z', 'w'], AWAY = new V3(-0.3, -0.5, -0.3), hq = new Q4();

// once a frame, after the pose is built and before the arms are aimed: the holder goes where the hand's own moves take it, the pistol
// turns about the guard (the knife's blade group is turned by viewmodel.js)
export function spinPose(vm, kind) {
  if (vm.tws) return twoPose(vm);
  const tw = vm.tw, S = tw.S, gun = vm.gun, arm = vm.rh?.userData.arm; if (!S || !gun) return;
  const knife = kind === 'knife', home = vm.rhHome, spin = arm?.name.spin;
  if (arm && home && (spin !== undefined || S.hold) && (tw.w || tw.g)) {
    const C = vm.spinKeys?.arm === arm && vm.spinKeys.S === S ? vm.spinKeys : vm.spinKeys = keysOf(vm, S, arm), o = vm.holder, s = o.scale.x, fist = arm.poses[0], q = Q.setFromAxisAngle(X, home.rx);
    // the hand as the pose built so far has it, closed round the weapon ...
    hq.copy(o.quaternion).multiply(q).multiply(fist.q);
    HP.copy(fist.p).applyQuaternion(q).add(home.pos).multiplyScalar(s).applyQuaternion(o.quaternion).add(o.position).add(P.copy(C.at).multiplyScalar(s).applyQuaternion(hq));
    // ... and as keyed
    keyed(C.K, tw.t, 'q', XYZW, H).normalize(); keyed(C.K, tw.t, 'at', XYZ, A);
    if (S.bob) { A.x += S.bob * tw.g * Math.sin(tw.a); A.y += S.bob * tw.g * Math.cos(tw.a); }
    hq.slerp(H, tw.w); HP.lerp(A, tw.w);
    tw.elbow = keyed(C.K, tw.t, 'e', XYZ, tw.elbow ||= new V3()).normalize();
    if (S.open && spin !== undefined) openHand(arm, spin, S, tw);
    // the weapon on it, held or on the finger
    if (spin !== undefined) arm.set(spin, tw.g);
    const hand = spin === undefined ? fist : { q: arm.hand.quaternion, p: arm.hand.position };
    G.copy(q).multiply(hand.q); GP.copy(hand.p).applyQuaternion(q).add(home.pos).add(P.copy(C.at).applyQuaternion(G));   // the knuckles, gun space
    o.quaternion.copy(hq).multiply(G.invert()); o.position.copy(HP).sub(GP.multiplyScalar(s).applyQuaternion(o.quaternion)); o.updateMatrix();
  }
  if (tw.l) (tw.away ||= new V3()).copy(AWAY).applyMatrix4(M.compose(vm.holder.position, vm.holder.quaternion, vm.holder.scale).invert());
  if (knife || spin === undefined) return;   // (the plain fallback hands have no open finger: the pistol stays in them)
  // the pistol: turned about the guard; the hand that is on it turns back by the same, so it does not move
  gun.quaternion.setFromAxisAngle(X, tw.a);
  gun.position.fromArray(S.pivot || spinFor(vm.id).pivot); gun.position.sub(P.copy(gun.position).applyQuaternion(gun.quaternion));
  if (home && vm.rh) { vm.rh.position.copy(home.pos).sub(gun.position).applyAxisAngle(X, -tw.a); vm.rh.rotation.x = home.rx - tw.a; }
}

// ---- a pistol in each hand (SPIN.elite). Everything is worked out for a right hand; the left one's gun and hand are mirrored (x) on the
// way in and out. vm.tws: per hand what vm.tw is for one, o: how far the fingers are loose, on: something of it still shows
const flip = (q, left) => { if (left) { q.y = -q.y; q.z = -q.z; } return q; }, flipX = (p, left) => { if (left) p.x = -p.x; return p; };
const twoArm = (vm, i) => (i ? vm.lh2 : vm.rh)?.userData.arm;
function twoStep(vm, S, dt) {
  const tws = vm.tws ||= [0, 1].map(() => ({ w: 0, g: 0, a: 0, o: 0, t: 0, r: 0, rw: 0, rg: 0, ro: 0, on: false })), live = vm.inspT >= 0, k = Math.exp(-dt * 22);
  tws.forEach((tw, i) => {
    if (live) {
      const D = i ? S.L : S.R, t = tw.t = vm.inspT, a = TAU * along(D.turn, t);
      if (vm.spinFresh) { tw.r = tw.a - TAU * Math.round(tw.a / TAU); tw.rw = tw.w; tw.rg = tw.g; tw.ro = tw.o; }   // (as in spinStep)
      tw.r *= k; tw.rw *= k; tw.rg *= k; tw.ro *= k;
      tw.w = Math.max(ease(0, S.up, t) * (1 - ease(S.dur - S.back, S.dur, t)), tw.rw); tw.g = Math.max(along(D.grip, t), tw.rg); tw.o = Math.max(along(D.open, t), tw.ro) * (1 - tw.g); tw.a = a + tw.r; tw.on = true;
    } else if (tw.on) {
      const whole = TAU * Math.round(tw.a / TAU);
      tw.w *= k; tw.g *= k; tw.o *= k; tw.a = whole + (tw.a - whole) * k;
      if (tw.w < 0.004 && tw.g < 0.004) twoRest(vm, tw, i);
    }
  });
  if (live) vm.spinFresh = false;
}
// this hand is closed round its gun again, where it belongs
function twoRest(vm, tw, i) {
  tw.w = tw.g = tw.o = tw.a = 0; tw.on = false; const g = i ? vm.lh2 : vm.rh, arm = twoArm(vm, i), h = vm.twoHome?.[i];
  if (g && h) { g.position.copy(h.pos); g.rotation.x = h.rx; }
  if (arm?.name.spin !== undefined) { arm.w.fill(0); arm.w[0] = 1; arm.apply(); arm.aimed = false; }
}
function twoPose(vm) {
  const S = SPIN[vm.id], o = vm.holder, s = o.scale.x;
  vm.tws.forEach((tw, i) => {
    const left = !!i, gun = left ? vm.gun2 : vm.gun, g = left ? vm.lh2 : vm.rh, arm = twoArm(vm, i); if (!tw.on || !gun || arm?.name.spin === undefined) return;
    const home = (vm.twoHome ||= [vm.rh, vm.lh2].map(h => ({ pos: h.position.clone(), rx: h.rotation.x })))[i], at0 = flipX(home.pos.clone(), left), tilt = new Q4().setFromAxisAngle(X, home.rx), [fist] = arm.poses, hook = arm.poses[arm.name.spin];
    let C = (vm.twoKeys ||= [])[i];
    if (C?.arm !== arm) {
      const kn = arm.knuckles(), v = (a) => new V3(...a), on = (p) => tilt.clone().multiply(flip(p.q.clone(), left));
      const K = (left ? S.L : S.R).hand.map(([t, h]) => ({ t, at: v(h.at), e: v(h.e).normalize(), q: turnTo(new V3(0, 0, -1), new V3(0, 1, 0), v(h.m), v(h.u)).multiply(on(h.h ? hook : fist)) }));
      for (let j = 1; j < K.length; j++) if (K[j].q.dot(K[j - 1].q) < 0) K[j].q.set(-K[j].q.x, -K[j].q.y, -K[j].q.z, -K[j].q.w);
      C = vm.twoKeys[i] = { arm, at: flipX(kn.at, left), K };
    }
    // the gun and the hand on it as the pose built so far has them (view space), the hand as keyed
    G.copy(o.quaternion).multiply(gun.quaternion); GP.copy(gun.position).multiplyScalar(s).applyQuaternion(o.quaternion).add(o.position); flip(G, left); flipX(GP, left);
    hq.copy(G).multiply(tilt).multiply(flip(Q.copy(fist.q), left));
    HP.copy(flipX(P.copy(fist.p), left)).applyQuaternion(tilt).add(at0).multiplyScalar(s).applyQuaternion(G).add(GP).add(P.copy(C.at).multiplyScalar(s).applyQuaternion(hq));
    keyed(C.K, tw.t, 'q', XYZW, H).normalize(); keyed(C.K, tw.t, 'at', XYZ, A); hq.slerp(H, tw.w); HP.lerp(A, tw.w);
    flipX(keyed(C.K, tw.t, 'e', XYZ, tw.elbow ||= new V3()).normalize(), left);
    // the gun in it, held or on the finger, turned about the guard; the hand on it turns back by the same
    arm.w.fill(0); arm.w[arm.name.spin] = tw.g; arm.w[arm.name.open] = tw.o; arm.w[0] = 1 - tw.g - tw.o; arm.apply();
    Q.copy(tilt).multiply(flip(H.copy(arm.hand.quaternion), left)); GP.copy(flipX(P.copy(arm.hand.position), left)).applyQuaternion(tilt).add(at0).add(P.copy(C.at).applyQuaternion(Q));
    G.copy(hq).multiply(Q.invert()); GP.multiplyScalar(-s).applyQuaternion(G).add(HP);
    Q.setFromAxisAngle(X, tw.a); A.fromArray(S.pivot).sub(P.fromArray(S.pivot).applyQuaternion(Q));   // (gun space)
    GP.add(P.copy(A).multiplyScalar(s).applyQuaternion(G)); G.multiply(Q);
    g.position.copy(flipX(P.copy(at0).sub(A).applyQuaternion(Q.invert()), left)); g.rotation.x = home.rx - tw.a;
    gun.quaternion.copy(o.quaternion).invert().multiply(flip(G, left)); gun.position.copy(flipX(GP, left)).sub(o.position).divideScalar(s).applyQuaternion(Q.copy(o.quaternion).invert());
  });
}
