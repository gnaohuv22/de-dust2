// The hold and the attacks CS2 gives to most of its straight knives, measured on the M9 and the bayonet (keys and moves: see knifemoves.js; `back`: out of view after the last key, up into the hold again from then on).
// (A file of its own: the knives in guns/knives/ need it before knifemoves.js can look at them.)
export const SCREEN = (fx, fy, d = 0.4) => [(fx - 0.5) * 2.14 * d, (0.5 - fy) * 1.2 * d, -d];

// ---- the hold and the attacks CS2 gives to most of its straight knives (measured on the M9 and the bayonet)
const R = { at: [0.16, -0.118, -0.355], b: [-0.83, 0.42, -0.36], c: [0.2, 0.52, -0.8], e: [0.56, -0.46, 0.69] };
export const REST = R;
// a key moved across the picture (the way in and out of view)
export const low = (k, x, y) => ({ ...k, at: [k.at[0] + x, k.at[1] + y, k.at[2]] });
export const SLASH = [
  // backhand, palm down, left to right: the blade trails
  { dur: 0.86, back: 0.56, hand: [
    [0.01, { at: SCREEN(0.24, 0.8, 0.34), b: [-0.72, 0.5, -0.5], c: [-0.15, 0.62, -0.75], e: [0.8, -0.35, 0.48] }],
    [0.05, { at: SCREEN(0.44, 0.75, 0.37), b: [-0.72, 0.42, -0.55], c: [-0.15, 0.62, -0.75], e: [0.7, -0.45, 0.56] }],
    [0.095, { at: SCREEN(0.63, 0.68, 0.38), b: [-0.74, 0.36, -0.56], c: [-0.15, 0.62, -0.75], e: [0.58, -0.52, 0.63] }],
    [0.13, { at: SCREEN(0.78, 0.73, 0.37), b: [-0.74, 0.36, -0.56], c: [-0.15, 0.62, -0.75], e: [0.5, -0.56, 0.66] }],
    [0.17, { at: SCREEN(0.95, 0.88, 0.35), b: [-0.72, 0.45, -0.52], c: [-0.15, 0.62, -0.75], e: [0.5, -0.5, 0.7] }],
    [0.24, { at: SCREEN(1.08, 1.2, 0.35), b: [-0.7, 0.5, -0.5], c: [-0.15, 0.62, -0.75], e: [0.5, -0.5, 0.7] }]] },
  // forehand, right to left, the blade up and ahead
  { dur: 0.86, back: 0.56, hand: [
    [0.01, { at: SCREEN(0.98, 0.58, 0.34), b: [0.3, 0.72, -0.62], e: [0.42, -0.74, 0.52] }],
    [0.05, { at: SCREEN(0.7, 0.64, 0.37), b: [0.26, 0.72, -0.64], e: [0.48, -0.66, 0.58] }],
    [0.1, { at: SCREEN(0.47, 0.7, 0.38), b: [0.15, 0.74, -0.66], e: [0.6, -0.54, 0.58] }],
    [0.14, { at: SCREEN(0.32, 0.82, 0.37), b: [0.15, 0.76, -0.63], e: [0.6, -0.5, 0.62] }],
    [0.18, { at: SCREEN(0.1, 1.0, 0.36), b: [0.25, 0.76, -0.6], e: [0.62, -0.5, 0.6] }],
    [0.25, { at: SCREEN(-0.1, 1.3, 0.36), b: [0.25, 0.76, -0.6], e: [0.62, -0.5, 0.6] }]] },
];
// heavy: the fist comes up from below, its back to the eye, the knife turned over in it, drives in to the left with the blade coming round ahead, stands there for a moment, drops out of view
export const STAB = { dur: 1.04, back: 0.72, rev: true, hand: [
  [0, { at: SCREEN(0.88, 1.12, 0.34), b: [0.75, -0.35, -0.55], e: [0.2, -0.88, 0.42] }],
  [0.02, { at: SCREEN(0.84, 1.0, 0.34), b: [0.78, -0.35, -0.52], e: [0.2, -0.88, 0.42] }],
  [0.055, { at: SCREEN(0.63, 0.7, 0.36), b: [0.84, -0.3, -0.45], e: [0.22, -0.86, 0.46] }],
  [0.085, { at: SCREEN(0.5, 0.64, 0.37), b: [0.86, -0.1, -0.5], e: [0.28, -0.82, 0.5] }],
  [0.12, { at: SCREEN(0.4, 0.62, 0.38), b: [0.62, 0.34, -0.7], e: [0.42, -0.72, 0.55] }],
  [0.17, { at: SCREEN(0.37, 0.65, 0.38), b: [0.54, 0.42, -0.73], e: [0.48, -0.68, 0.55] }],
  [0.34, { at: SCREEN(0.34, 0.69, 0.38), b: [0.48, 0.5, -0.72], e: [0.54, -0.62, 0.57] }],
  [0.38, { at: SCREEN(0.31, 0.85, 0.37), b: [0.36, 0.66, -0.66], e: [0.6, -0.54, 0.6] }],
  [0.45, { at: SCREEN(0.33, 1.25, 0.36), b: [0.25, 0.78, -0.58], e: [0.62, -0.48, 0.62] }]] };
