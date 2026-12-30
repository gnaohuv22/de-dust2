// Tec-9: Intratec TEC-DC9 (0.317 m long). Square stamped-steel upper receiver with the cocking knob on the LEFT,
// perforated barrel shroud and threaded muzzle, polymer lower with the pistol grip and trigger guard, and the long
// straight 32-round mag in a well AHEAD of the trigger guard. No slide: the bolt inside the upper is the moving part.
// Metric kit (pistols_util.js), origin at the grip, bore at y = 0.045.
//
// userData: bolt = the cocking knob + bolt (left side, pulled back by the draw and the empty reload: rel 'knob'),
// mag (straight down out of the well ahead of the guard), grip, muzzle, eject.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, grip, guard, trigger, controls } from './pistols_util.js';

// The inspect (CS2's; the other hand holds the magazine): rolled over to show the top and the right side, the magazine up; then back level to show the left side. Keys: SPIN in twirl.js
const inspect = { dur: 4.82, up: 0.14, back: 0.3, mag: [[0.02, 0], [0.3, 1], [4.35, 1], [4.7, 0]], hand: [
  [0, { at: [0.13, -0.13, -0.42], m: [-0.1, 0.05, -1], u: [0, 1, 0.05], e: [0.4, -0.7, 0.55] }],
  [0.12, { at: [0.228, -0.222, -0.475], m: [-0.11, 0.15, -0.98], u: [-0.07, 0.99, 0.16], e: [0.42, -0.65, 0.6] }],
  [0.17, { at: [0.22, -0.181, -0.46], m: [-0.09, 0.19, -0.98], u: [-0.6, 0.77, 0.2], e: [0.42, -0.65, 0.6] }],
  [0.22, { at: [0.195, -0.152, -0.436], m: [-0.14, 0.27, -0.95], u: [-0.84, 0.48, 0.26], e: [0.5, -0.55, 0.6] }],
  [0.27, { at: [0.168, -0.145, -0.41], m: [-0.21, 0.32, -0.92], u: [-0.9, 0.29, 0.31], e: [0.6, -0.45, 0.6] }],
  [0.37, { at: [0.14, -0.108, -0.379], m: [-0.35, 0.3, -0.89], u: [-0.93, 0, 0.36], e: [0.75, -0.32, 0.55] }],
  [0.47, { at: [0.122, -0.096, -0.357], m: [-0.44, 0.3, -0.85], u: [-0.89, -0.25, 0.37], e: [0.75, -0.32, 0.55] }],
  [0.6, { at: [0.114, -0.089, -0.346], m: [-0.58, 0.33, -0.74], u: [-0.8, -0.4, 0.45], e: [0.75, -0.32, 0.55] }],
  [0.82, { at: [0.108, -0.079, -0.344], m: [-0.64, 0.31, -0.7], u: [-0.74, -0.47, 0.47], e: [0.75, -0.32, 0.55] }],
  [1.24, { at: [0.111, -0.073, -0.345], m: [-0.68, 0.3, -0.67], u: [-0.71, -0.48, 0.52], e: [0.75, -0.32, 0.55] }],
  [1.32, { at: [0.115, -0.069, -0.353], m: [-0.68, 0.29, -0.68], u: [-0.73, -0.37, 0.57], e: [0.75, -0.32, 0.55] }],
  [1.42, { at: [0.139, -0.083, -0.391], m: [-0.71, 0.33, -0.63], u: [-0.67, -0.02, 0.74], e: [0.75, -0.32, 0.55] }],
  [1.52, { at: [0.154, -0.101, -0.444], m: [-0.77, 0.34, -0.55], u: [-0.43, 0.35, 0.83], e: [0.75, -0.32, 0.55] }],
  [1.62, { at: [0.163, -0.116, -0.504], m: [-0.92, 0.27, -0.29], u: [0.04, 0.79, 0.61], e: [0.6, -0.5, 0.58] }],
  [1.72, { at: [0.164, -0.13, -0.479], m: [-0.96, 0.19, -0.18], u: [0.16, 0.97, 0.17], e: [0.5, -0.6, 0.6] }],
  [1.87, { at: [0.18, -0.137, -0.447], m: [-0.98, 0.18, 0.05], u: [0.18, 0.98, -0.01], e: [0.5, -0.6, 0.6] }],
  [2.27, { at: [0.217, -0.143, -0.465], m: [-0.96, 0.22, -0.15], u: [0.22, 0.97, 0.03], e: [0.5, -0.6, 0.6] }],
  [3.27, { at: [0.225, -0.142, -0.47], m: [-0.93, 0.25, -0.26], u: [0.24, 0.97, 0.07], e: [0.5, -0.6, 0.6] }],
  [4.07, { at: [0.217, -0.139, -0.457], m: [-0.96, 0.27, -0.07], u: [0.27, 0.96, 0.02], e: [0.5, -0.6, 0.6] }],
  [4.27, { at: [0.217, -0.123, -0.453], m: [-0.95, 0.31, -0.07], u: [0.31, 0.95, 0.02], e: [0.5, -0.6, 0.6] }],
  [4.37, { at: [0.198, -0.143, -0.444], m: [-0.91, 0.42, -0.03], u: [0.42, 0.91, 0.01], e: [0.5, -0.6, 0.6] }],
  [4.47, { at: [0.226, -0.183, -0.489], m: [-0.73, 0.44, -0.52], u: [0.35, 0.9, 0.25], e: [0.5, -0.6, 0.6] }],
  [4.57, { at: [0.237, -0.213, -0.489], m: [-0.37, 0.37, -0.86], u: [0.14, 0.93, 0.34], e: [0.42, -0.65, 0.6] }],
  [4.82, { at: [0.13, -0.13, -0.42], m: [-0.05, 0.05, -1], u: [0, 1, 0.05], e: [0.4, -0.7, 0.55] }],
] };
export const view = hasGlb('tec9') ? { pos: [0.19, -0.19, -0.56], inspect } : { pos: [0.19, -0.2, -0.56], inspect };
export const dims = { overall: 0.317, barrel: 0.127, mag: 0.205 };

const A = 0.22, GZ = 0.034, GY = -0.036, GH = 0.105;

export function build(g, hq) {
  const m = glbParts(g, 'tec9', hq);
  if (m) return {   // (the bolt's origin is its knob)
    bolt: m.bolt, mag: m.mag, muzzle: [0, BORE, -0.247], eject: [0.018, 0.058, -0.076], fore: [-0.02, -0.06, 0.03],
    ud: { grip: { y: -0.038, z: 0.03, rx: -0.28, w: 0.03, h: 0.11, d: 0.054 }, magHand: [-0.008, -0.155, 0], magDir: [0, -1, 0] },
  };
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const body = P.M('#3a3a36', 'metal'), poly = P.M('#202123', 'polymer');

  // upper receiver: a square tube with rounded corners, end cap at the rear, the rear sight on top
  K.box(body, 0.033, 0.042, 0.19, 0, 0.047, -0.035, 0.004);
  K.box(P.edge, 0.035, 0.012, 0.006, 0, 0.05, 0.061, 0.002);                          // rear end cap
  K.box(P.black, 0.016, 0.01, 0.012, 0, 0.073, 0.048, 0.0015);                         // rear sight block
  K.fine(() => {
    K.box(P.inset, 0.004, 0.006, 0.0125, 0, 0.077, 0.048, 0);                           // its notch
    K.box(P.inset, 0.0012, 0.008, 0.052, 0.0166, 0.054, -0.03, 0);                       // ejection port (right)
    K.box(P.inset, 0.0012, 0.005, 0.11, -0.0166, 0.05, -0.05, 0);                        // cocking slot (left)
    for (const z of [0.03, -0.11]) K.cylinder(P.edge, 0.002, 0.002, 0.0344, 0, 0.032, z, 'x', 10);   // receiver pins
  });
  // barrel shroud with its holes, barrel, threaded muzzle, front sight
  K.box(body, 0.032, 0.012, 0.012, 0, 0.034, -0.133, 0.002);                           // shroud nut
  K.cylinder(P.black, 0.0165, 0.0165, 0.112, 0, BORE, -0.186, 'z', 24);
  K.fine(() => {
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      K.cylinder(P.inset, 0.0042, 0.0042, 0.0335, 0, BORE + 0.004, -0.148 - i * 0.025, 'x', 12);
      K.box(P.inset, 0.034, 0.005, 0.006, 0, BORE - 0.006, -0.155 - i * 0.025, 0);
    }
  });
  K.cylinder(P.edge, 0.0168, 0.0155, 0.008, 0, BORE, -0.245, 'z', 24);
  K.cylinder(P.steel, 0.0075, 0.0075, 0.032, 0, BORE, -0.264);
  K.fine(() => {
    for (let i = 0; i < 6; i++) K.cylinder(P.edge, 0.0079, 0.0079, 0.0012, 0, BORE, -0.252 - i * 0.004, 'z', 16);
    K.cylinder(P.inset, 0.0046, 0.0046, 0.002, 0, BORE, -0.2795, 'z', 14);
  });
  K.box(P.black, 0.004, 0.009, 0.01, 0, 0.066, -0.236, 0.001);                          // front post

  // polymer lower: frame under the upper, the mag well ahead of the guard, guard, grip
  K.profile(poly, [[0.064, 0.027], [-0.128, 0.027], [-0.13, 0.016], [-0.115, 0.012], [-0.112, -0.012], [-0.06, -0.012],
    [-0.052, 0.006], [-0.006, 0.004], [0.016, -0.003], [0.046, 0.003], [0.062, 0.014], [0.066, 0.022]], 0.03, 0, 0.0022);
  K.box(poly, 0.033, 0.048, 0.046, 0, -0.012, -0.086, 0.003);                            // mag well
  K.box(P.inset, 0.026, 0.004, 0.036, 0, -0.0345, -0.086, 0);                            // well mouth
  guard(K, poly, { zF: -0.058, zB: -0.008, yT: 0.006, yB: -0.02, t: 0.0045, w: 0.011, round: true });
  trigger(K, P.black, -0.03, 0.005, 0.019);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.046, w: 0.03, ribs: 9 });
  controls(K, P.black, [
    [0.004, 0.008, 0.008, -0.0165, -0.022, -0.06],                                        // mag release button behind the well
    [0.003, 0.004, 0.012, -0.0158, 0.02, 0.028],                                          // safety
  ]);

  // bolt with its cocking knob sticking out of the left side (the group origin is the knob, the hand lands there)
  const B = K.group(-0.024, 0.052, -0.022, { abs: true });
  B.cylinder(P.steel, 0.0045, 0.0045, 0.012, -0.0225, 0.052, -0.022, 'x', 14);
  B.ellipsoid(P.edge, [-0.03, 0.052, -0.022], [0.006, 0.0065, 0.0065]);
  B.box(P.edge, 0.003, 0.006, 0.07, -0.0148, 0.05, 0.0, 0.0008);                        // bolt flank seen in the slot

  // the long straight mag: origin at its top inside the well
  const Mg = K.group(0, 0.004, -0.086);
  Mg.box(P.dgray, 0.022, 0.205, 0.032, 0, -0.1, 0, 0.0018);
  Mg.box(P.black, 0.025, 0.01, 0.036, 0, -0.205, -0.001, 0.002);
  Mg.fine(() => {
    for (let i = 0; i < 6; i++) Mg.cylinder(P.inset, 0.0017, 0.0017, 0.0226, 0, -0.06 - i * 0.022, 0.009, 'x', 10);
    Mg.box(P.edge, 0.0226, 0.13, 0.004, 0, -0.11, -0.012, 0);                            // spine rib
    Mg.cylinder(P.brass, 0.0045, 0.0045, 0.02, 0, 0.004, 0.002, 'z', 12);                // top round
  });

  return {
    bolt: B.obj, mag: Mg.obj,
    muzzle: [0, BORE, -0.281], eject: [0.018, 0.058, -0.03], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand: [-0.008, -0.145, 0.0], magDir: [0, -1, 0] },
  };
}
