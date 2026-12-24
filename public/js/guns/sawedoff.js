// Sawed-Off: the cut-down pump shotgun. Short steel receiver, a barrel hacked off just past the tube, a stubby wooden
// pump grooved for the hand, a raked wooden pistol grip with the stock sawn off flush behind it. ~0.48 m (muzzle
// z = -0.352, butt stub z = +0.128).
//
// userData contract: pump = the wooden forend (7 cm back when racked, the hand rides it), no mag (tube loader through
// the gate under the receiver), fore = the pump, grip = right-hand block, eject = the port on the right.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.46] };
export const dims = { overall: 0.48, barrel: 0.24 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, edge, inset, brass, black, dgray } = P;
  const wood = P.M('#6b3b1d', 'wood'), wood2 = P.M('#542c14', 'wood'), alloy = P.M('#3d3e42', 'metal');
  const BORE = 0.056;

  // receiver: steel body with the ejection port and loading gate
  K.profile(alloy, [[-0.12, 0.072], [0.07, 0.076], [0.086, 0.05], [0.084, 0.0], [0.06, -0.03], [-0.12, -0.03]], 0.05, 0, 0.005);
  K.profile(black, [[-0.04, -0.028], [0.06, -0.028], [0.06, -0.048], [0.0, -0.048]], 0.044, 0, 0.003);
  K.fine(() => {
    K.box(inset, 0.022, 0.002, 0.05, 0, -0.0305, -0.065, 0);
    K.box(inset, 0.002, 0.018, 0.058, 0.0255, 0.05, -0.03, 0);
    K.box(steel, 0.0016, 0.008, 0.044, 0.0258, 0.05, -0.03, 0);
    for (const s of [-1, 1]) K.cylinder(edge, 0.0042, 0.0042, 0.0016, s * 0.0255, 0.0, -0.1, 'x', 10);
    K.cylinder(edge, 0.0048, 0.0048, 0.05, 0, 0.012, 0.034, 'x', 12);
  });
  K.cylinder(edge, 0.0148, 0.0148, 0.02, 0, BORE, -0.132, 'z', 20);

  // hacked barrel, short tube with its cap, bead
  K.cylinder(steel, 0.0128, 0.0128, 0.23, 0, BORE, -0.237, 'z', 20);
  K.cylinder(P.M('#1c1d20', 'blued'), 0.0108, 0.0108, 0.14, 0, 0.026, -0.2, 'z', 18);
  K.cylinder(edge, 0.0138, 0.0138, 0.012, 0, 0.026, -0.275, 'z', 18);
  K.cylinder(edge, 0.0152, 0.0152, 0.012, 0, 0.0405, -0.275, 'z', 18);
  K.cylinder(brass, 0.0026, 0.0026, 0.006, 0, BORE + 0.0185, -0.345, 'y', 10);
  K.cylinder(inset, 0.0094, 0.0094, 0.0016, 0, BORE, -0.3528, 'z', 16);
  K.fine(() => K.cylinder(black, 0.0132, 0.0132, 0.003, 0, BORE, -0.3495, 'z', 20));   // saw-cut face

  // wooden grip + the sawn-off stock stub, steel cap, guard, trigger
  const gr = grip(K, wood, { z: 0.02, y: -0.066, a: 0.42, h: 0.096, d: 0.044, w: 0.04, heel: 0.006 });
  K.profile(wood2, [[0.07, 0.07], [0.13, 0.054], [0.134, 0.0], [0.122, -0.04], [0.088, -0.03], [0.07, -0.02]], 0.04, 0, 0.005);
  K.box(black, 0.044, 0.094, 0.008, 0, 0.01, 0.132, 0.003);
  K.fine(() => { for (let i = 0; i < 5; i++) K.box(inset, 0.0415, 0.0022, 0.0016, 0, 0.04 - i * 0.017, 0.137, 0); });
  guard(K, black, { z0: -0.06, z1: -0.0, yTop: -0.03, yBot: -0.064 });
  trigger(K, edge, -0.028, -0.032, 0.028);

  // wooden pump with grooves
  const Pm = K.group(0, 0.026, -0.215);
  Pm.profile(wood, [[0.068, 0.022], [0.062, -0.028], [0.05, -0.032], [-0.05, -0.032], [-0.066, -0.026], [-0.07, 0.022], [-0.055, 0.026], [0.055, 0.026]], 0.054, 0, 0.007);
  Pm.box(wood, 0.052, 0.016, 0.14, 0, -0.026, 0, 0.005);
  Pm.fine(() => { for (let i = 0; i < 6; i++) Pm.box(wood2, 0.0562, 0.0042, 0.0042, 0, -0.006, -0.05 + i * 0.02, 0.0004); });

  return {
    pump: Pm.obj,
    muzzle: [0, BORE, -0.3532], eject: [0.028, 0.055, -0.03], fore: [0, -0.012, -0.215],
    ud: { grip: gr, port: [0, -0.035, -0.095] },
  };
}
