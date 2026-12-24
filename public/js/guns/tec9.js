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

export const view = hasGlb('tec9') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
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
