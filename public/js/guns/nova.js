// Nova (Benelli Nova): the pump-action 12-gauge. Black receiver with the loading gate underneath, long barrel with the
// magazine tube beneath it and a ribbed polymer pump around the tube, one-piece polymer stock with a raked grip section and
// a rubber pad, brass bead sight. ~1.0 m (muzzle z = -0.66, butt z = +0.35).
//
// userData contract: pump = the forend (racked 7 cm back after an empty reload / on every shot; the support hand rides it),
// no mag (tube loader: shells go in through the gate under the receiver at z ~ -0.08), fore = the pump, grip =
// right-hand block, eject = the port on the right of the receiver.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger } from './smg_util.js';

// the inspect (CS2's): turned over, top down, to show its right side, then rolled back up to show the left one, and home. Keys: SPIN in twirl.js
const inspect = { dur: 5.7, up: 0.12, back: 0.2, hand: [
  [0, { at: [0.244, -0.125, -0.33], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.07, -0.02, 1] }],
  [0.15, { at: [0.169, -0.227, -0.422], m: [-0.24, 0.01, -0.97], u: [-0.02, 1, 0.02], e: [0.22, -0.03, 0.97] }],
  [0.25, { at: [0.143, -0.16, -0.426], m: [-0.52, -0.09, -0.85], u: [-0.85, -0.04, 0.53], e: [0.65, -0.18, 0.74] }],
  [0.35, { at: [0.155, -0.165, -0.433], m: [-0.63, -0.05, -0.77], u: [-0.74, -0.26, 0.62], e: [0.78, -0.16, 0.61] }],
  [0.45, { at: [0.16, -0.169, -0.457], m: [-0.73, 0.03, -0.69], u: [-0.57, -0.58, 0.58], e: [0.86, -0.12, 0.49] }],
  [0.55, { at: [0.165, -0.128, -0.402], m: [-0.72, 0.06, -0.69], u: [-0.61, -0.53, 0.59], e: [0.85, -0.15, 0.5] }],
  [0.75, { at: [0.153, -0.116, -0.391], m: [-0.73, 0.06, -0.68], u: [-0.52, -0.7, 0.49], e: [0.88, -0.11, 0.47] }],
  [1.25, { at: [0.152, -0.111, -0.379], m: [-0.71, 0.07, -0.7], u: [-0.56, -0.66, 0.5], e: [0.86, -0.14, 0.49] }],
  [1.45, { at: [0.17, -0.115, -0.403], m: [-0.7, 0.04, -0.71], u: [-0.6, -0.58, 0.56], e: [0.85, -0.14, 0.5] }],
  [1.55, { at: [0.19, -0.129, -0.449], m: [-0.68, -0.06, -0.74], u: [-0.69, -0.32, 0.66], e: [0.82, -0.13, 0.56] }],
  [1.65, { at: [0.171, -0.114, -0.425], m: [-0.64, -0.14, -0.76], u: [-0.73, -0.18, 0.65], e: [0.79, -0.12, 0.61] }],
  [1.75, { at: [0.178, -0.101, -0.432], m: [-0.68, -0.1, -0.73], u: [-0.73, 0.2, 0.65], e: [0.74, -0.1, 0.66] }],
  [1.85, { at: [0.192, -0.104, -0.369], m: [-0.63, -0.1, -0.77], u: [-0.43, 0.87, 0.24], e: [0.63, 0.06, 0.78] }],
  [1.95, { at: [0.197, -0.093, -0.337], m: [-0.62, -0.11, -0.78], u: [-0.27, 0.96, 0.08], e: [0.59, 0.04, 0.81] }],
  [2.05, { at: [0.201, -0.109, -0.369], m: [-0.63, -0.14, -0.76], u: [-0.14, 0.99, -0.06], e: [0.61, 0.1, 0.79] }],
  [2.15, { at: [0.21, -0.121, -0.389], m: [-0.66, -0.15, -0.73], u: [-0.1, 0.99, -0.12], e: [0.64, 0.12, 0.76] }],
  [2.25, { at: [0.215, -0.133, -0.399], m: [-0.68, -0.18, -0.72], u: [-0.07, 0.98, -0.17], e: [0.65, 0.14, 0.74] }],
  [2.45, { at: [0.216, -0.172, -0.408], m: [-0.68, -0.27, -0.68], u: [0.01, 0.93, -0.37], e: [0.66, 0.26, 0.7] }],
  [2.75, { at: [0.218, -0.171, -0.405], m: [-0.71, -0.31, -0.64], u: [0.02, 0.89, -0.45], e: [0.69, 0.29, 0.66] }],
  [4.65, { at: [0.217, -0.168, -0.403], m: [-0.71, -0.31, -0.64], u: [0.03, 0.89, -0.46], e: [0.69, 0.3, 0.66] }],
  [4.85, { at: [0.207, -0.175, -0.402], m: [-0.7, -0.3, -0.64], u: [-0.02, 0.91, -0.41], e: [0.68, 0.28, 0.68] }],
  [4.95, { at: [0.193, -0.19, -0.402], m: [-0.68, -0.3, -0.67], u: [-0.02, 0.92, -0.39], e: [0.66, 0.28, 0.7] }],
  [5.05, { at: [0.186, -0.207, -0.399], m: [-0.66, -0.3, -0.69], u: [0.01, 0.91, -0.41], e: [0.65, 0.29, 0.7] }],
  [5.15, { at: [0.192, -0.215, -0.4], m: [-0.51, -0.31, -0.8], u: [0.01, 0.93, -0.36], e: [0.47, 0.28, 0.84] }],
  [5.25, { at: [0.211, -0.2, -0.398], m: [-0.3, -0.23, -0.93], u: [0, 0.97, -0.24], e: [0.23, 0.16, 0.96] }],
  [5.35, { at: [0.24, -0.198, -0.424], m: [-0.1, -0.06, -0.99], u: [-0.02, 1, -0.06], e: [0.02, -0.01, 1] }],
  [5.7, { at: [0.244, -0.125, -0.33], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.07, -0.02, 1] }],
] };
export const view = hasGlb('nova') ? { pos: [0.185, -0.15, -0.42], inspect } : { pos: [0.19, -0.2, -0.42], inspect };
export const dims = { overall: 1.01, barrel: 0.5 };

export function build(g, hq) {
  const m = glbParts(g, 'nova', hq);
  if (m) return {
    pump: m.pump, muzzle: [0, 0.021, -0.8], eject: [0.03, 0.012, -0.21], fore: [0, -0.032, -0.48],
    ud: { grip: { y: -0.042, z: 0, rx: -0.93, w: 0.038, h: 0.09, d: 0.05 }, foreR: 0.032, port: [0, -0.043, -0.2] },
  };
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, brass, black, dgray } = P;
  const poly = P.M('#26272a', 'polymer');
  const BORE = 0.056;

  // receiver (black alloy) + top rib, trigger group, loading gate, ejection port
  K.profile(black, [[-0.155, 0.072], [0.07, 0.076], [0.088, 0.05], [0.085, 0.0], [0.06, -0.03], [-0.155, -0.03]], 0.05, 0, 0.005);
  K.box(dgray, 0.028, 0.006, 0.22, 0, 0.0795, -0.04, 0.0015);                         // top rib
  K.profile(poly, [[-0.04, -0.028], [0.06, -0.028], [0.06, -0.05], [-0.0, -0.05]], 0.048, 0, 0.003);   // trigger housing
  K.fine(() => {
    K.box(inset, 0.022, 0.002, 0.05, 0, -0.0305, -0.09, 0);                           // loading gate recess
    K.box(steel, 0.02, 0.0016, 0.036, 0, -0.0312, -0.092, 0);
    K.box(inset, 0.002, 0.018, 0.058, 0.0255, 0.05, -0.04, 0);                        // ejection port (right)
    K.box(steel, 0.0016, 0.008, 0.044, 0.0258, 0.05, -0.04, 0);                       // bolt visible in it
    K.cylinder(edge, 0.0048, 0.0048, 0.052, 0, 0.01, 0.034, 'x', 12);                 // cross-bolt safety
    for (const s of [-1, 1]) K.cylinder(edge, 0.004, 0.004, 0.0016, s * 0.0255, 0.0, -0.13, 'x', 10);
  });
  K.cylinder(edge, 0.0145, 0.0145, 0.02, 0, BORE, -0.162, 'z', 20);                   // barrel / tube collar

  // barrel (with the vent rib), brass bead, magazine tube + cap, barrel band
  K.cylinder(steel, 0.0125, 0.0125, 0.51, 0, BORE, -0.405, 'z', 20);
  K.box(dgray, 0.006, 0.004, 0.45, 0, BORE + 0.0137, -0.4, 0.001);
  K.cylinder(P.M('#1c1d20', 'blued'), 0.0105, 0.0105, 0.34, 0, 0.026, -0.335, 'z', 18);
  K.cylinder(edge, 0.0135, 0.0135, 0.012, 0, 0.026, -0.512, 'z', 18);
  K.cylinder(edge, 0.0148, 0.0148, 0.014, 0, 0.0405, -0.512, 'z', 18);
  K.cylinder(brass, 0.0026, 0.0026, 0.006, 0, BORE + 0.018, -0.655, 'y', 10);
  K.cylinder(inset, 0.0092, 0.0092, 0.0016, 0, BORE, -0.6608, 'z', 16);
  K.cylinder(edge, 0.0132, 0.0132, 0.008, 0, BORE, -0.655, 'z', 20);                  // muzzle ring

  // grip + one-piece polymer stock + rubber pad
  const gr = grip(K, poly, { z: 0.0, y: -0.068, a: 0.3, h: 0.104, d: 0.041, w: 0.04, heel: 0.005, ribs: rubber });
  guard(K, poly, { z0: -0.075, z1: -0.02, yTop: -0.03, yBot: -0.066 });
  trigger(K, edge, -0.045, -0.032, 0.028);
  K.profile(poly, [[0.07, 0.07], [0.2, 0.066], [0.342, 0.056], [0.348, 0.0], [0.344, -0.068], [0.32, -0.082], [0.22, -0.034], [0.1, -0.026], [0.07, -0.03]], 0.044, 0, 0.006);
  K.box(rubber, 0.048, 0.152, 0.014, 0, -0.008, 0.352, 0.005);
  K.fine(() => {
    for (let i = 0; i < 8; i++) K.box(inset, 0.0455, 0.0024, 0.0016, 0, 0.056 - i * 0.0182, 0.3595, 0);
    for (let i = 0; i < 6; i++) K.box(inset, 0.0442, 0.002, 0.0016, 0, 0.05 - i * 0.012, 0.2 + i * 0.002, 0).rotation.x = 0.0;   // stock checkering rows
    K.box(rubber, 0.0016, 0.02, 0.07, 0.0222, -0.008, 0.2, 0.001);                    // sling-stud pad
  });

  // pump: a group on the magazine tube (origin = its centre, so the support hand rides it)
  const Pm = K.group(0, 0.026, -0.335);
  Pm.profile(poly, [[0.1, 0.022], [0.092, -0.028], [0.075, -0.032], [-0.075, -0.032], [-0.096, -0.026], [-0.1, 0.022], [-0.08, 0.026], [0.08, 0.026]], 0.054, 0, 0.007);
  Pm.box(poly, 0.052, 0.016, 0.2, 0, -0.026, 0, 0.005);
  Pm.fine(() => { for (let i = 0; i < 9; i++) Pm.box(inset, 0.0562, 0.0042, 0.0042, 0, -0.01, -0.08 + i * 0.02, 0.0004); });
  Pm.cylinder(edge, 0.0142, 0.0142, 0.012, 0, 0.0, 0.102, 'z', 18);

  return {
    pump: Pm.obj,
    muzzle: [0, BORE, -0.6611], eject: [0.028, 0.055, -0.04], fore: [0, -0.012, -0.335],
    ud: { grip: gr, port: [0, -0.035, -0.115] },
  };
}
