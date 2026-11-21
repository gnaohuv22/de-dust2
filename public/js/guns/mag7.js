// MAG-7: the compact pump shotgun with the removable 5-round box magazine ahead of the trigger. Tall matte receiver with a
// top rail, short heavy barrel in a shroud, the short vertical pump grip, pistol grip and a skeletal stock.
// ~0.68 m (muzzle z = -0.43, butt z = +0.265).
//
// userData contract: pump = the pump grip (7 cm back when racked, the support hand rides it), mag = the box magazine
// (slides straight down out of the housing in front of the guard), fore = the pump grip, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.5] };
export const dims = { overall: 0.7, barrel: 0.3 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const poly = P.M('#232427', 'polymer'), alloy = P.M('#3a3b3e', 'metal');
  const BORE = 0.056;

  // tall receiver, top rail with sights, magazine housing ahead of the guard
  K.profile(alloy, [[-0.15, 0.078], [0.1, 0.082], [0.112, 0.05], [0.106, 0.0], [0.09, -0.03], [-0.15, -0.03]], 0.058, 0, 0.006);
  rail(K, P, -0.14, 0.09, 0.0895, 0.02, 0.008);
  K.profile(poly, [[-0.158, -0.026], [-0.09, -0.026], [-0.088, -0.05], [-0.158, -0.05]], 0.05, 0, 0.004);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const z of [-0.12, 0.07]) K.cylinder(edge, 0.0046, 0.0046, 0.0016, s * 0.0295, 0.02, z, 'x', 12);
      K.box(dgray, 0.0016, 0.022, 0.07, s * 0.0296, 0.05, -0.02, 0.0005);
    }
    K.box(inset, 0.002, 0.016, 0.05, 0.0296, 0.054, -0.01, 0);                            // ejection port
    K.cylinder(edge, 0.0048, 0.0048, 0.06, 0, 0.0, 0.06, 'x', 12);                         // safety
  });
  K.box(black, 0.022, 0.018, 0.014, 0, 0.1, 0.06, 0.002);                                 // rear sight
  K.fine(() => K.cylinder(inset, 0.0038, 0.0038, 0.016, 0, 0.1, 0.06, 'z', 10));

  // short barrel in a heavy shroud, front sight, muzzle ring
  K.cylinder(edge, 0.0215, 0.0215, 0.02, 0, BORE, -0.16, 'z', 22);
  K.cylinder(steel, 0.0185, 0.0185, 0.2, 0, BORE, -0.27, 'z', 22);
  K.cylinder(dgray, 0.0172, 0.0172, 0.07, 0, BORE, -0.395, 'z', 22);
  K.fine(() => { for (let i = 0; i < 5; i++) K.cylinder(inset, 0.0188, 0.0188, 0.0036, 0, BORE, -0.19 - i * 0.032, 'z', 22); });
  K.cylinder(edge, 0.021, 0.021, 0.014, 0, BORE, -0.4225, 'z', 22);
  K.cylinder(inset, 0.0108, 0.0108, 0.0016, 0, BORE, -0.4306, 'z', 16);
  K.profile(black, [[-0.385, 0.072], [-0.39, 0.1], [-0.402, 0.1], [-0.404, 0.072]], 0.008, 0, 0.0015);

  // pistol grip, guard (between the grip and the mag housing), trigger
  const gr = grip(K, poly, { z: 0.0, y: -0.068, a: 0.3, h: 0.104, d: 0.041, w: 0.04, heel: 0.005, ribs: rubber });
  guard(K, poly, { z0: -0.088, z1: -0.02, yTop: -0.03, yBot: -0.064 });
  trigger(K, edge, -0.05, -0.032, 0.028);

  // skeletal stock: two struts, cross brace, butt plate
  for (const s of [-1, 1]) K.profile(poly, [[0.1, 0.07], [0.248, 0.062], [0.254, 0.034], [0.1, 0.034]], 0.012, s * 0.023, 0.003);
  K.profile(poly, [[0.236, 0.062], [0.256, 0.058], [0.262, -0.052], [0.244, -0.058], [0.236, -0.0]], 0.05, 0, 0.004);
  K.box(rubber, 0.05, 0.126, 0.014, 0, 0.004, 0.266, 0.005);
  K.fine(() => { for (let i = 0; i < 5; i++) K.box(inset, 0.0475, 0.0026, 0.0016, 0, 0.048 - i * 0.02, 0.2735, 0); });

  // pump grip: the animated forend (a rounded block with a hand-sized grip hanging under it)
  const Pm = K.group(0, 0.008, -0.27);
  Pm.box(poly, 0.064, 0.064, 0.12, 0, 0, 0, 0.01);
  Pm.profile(poly, [[0.03, -0.02], [-0.03, -0.02], [-0.045, -0.058], [-0.036, -0.08], [0.018, -0.08], [0.028, -0.05]], 0.032, 0, 0.005);
  Pm.fine(() => { for (let i = 0; i < 5; i++) Pm.box(inset, 0.0662, 0.0036, 0.0046, 0, 0.012, -0.044 + i * 0.022, 0.0004); for (let i = 0; i < 3; i++) Pm.box(inset, 0.0335, 0.0026, 0.05, 0, -0.04 - i * 0.012, -0.007, 0); });

  // box magazine in the housing: short, slightly curved
  const Mg = K.group(0, -0.04, -0.124);
  magazine(Mg, { h: 0.1, w: 0.036, d: 0.05, dEnd: 0.052, a: 0.0, body: graphite, plate: black, rib: edge });

  return {
    pump: Pm.obj, mag: Mg.obj,
    muzzle: [0, BORE, -0.4309], eject: [0.032, 0.056, -0.01], fore: [0, -0.04, -0.27],
    ud: { grip: gr, magHand: [-0.01, -0.07, 0.0] },
  };
}
