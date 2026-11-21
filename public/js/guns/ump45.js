// UMP-45 (H&K UMP45): boxy polymer receiver with a top rail, wide straight .45 mag ahead of the grip, slotted flash
// hider, left-hand charging handle and the folding skeleton stock slid out. ~0.67 m (muzzle z = -0.372, butt z = +0.3).
//
// userData contract: bolt = the charging handle on the LEFT of the receiver (side draw, it cycles with every shot),
// mag = the straight .45 magazine (slides straight down), fore = support-hand point under the handguard, grip =
// right-hand block, muzzle = tip of the flash hider.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.5] };
export const dims = { overall: 0.67, barrel: 0.2 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const poly = P.M('#2c2d30', 'polymer');
  const BORE = 0.056;

  // polymer receiver (long boxy shell, deeper at the front) + magwell flare + hand stop
  K.profile(poly, [[-0.262, 0.07], [0.1, 0.07], [0.108, 0.04], [0.1, 0.006], [0.0, -0.022], [-0.262, -0.022]], 0.052, 0, 0.005);
  K.profile(graphite, [[-0.1, 0.02], [-0.03, 0.02], [-0.028, -0.046], [-0.102, -0.046]], 0.054, 0, 0.004);     // magwell
  K.profile(poly, [[-0.262, -0.02], [-0.225, -0.02], [-0.215, -0.04], [-0.262, -0.036]], 0.05, 0, 0.003);      // handguard hand stop
  rail(K, P, -0.255, 0.092, 0.0745, 0.021, 0.008);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) K.box(inset, 0.002, 0.012, 0.03, s * 0.0262, 0.05, -0.235 + i * 0.045, 0);   // cooling slots, both sides
      K.cylinder(edge, 0.0046, 0.0046, 0.0018, s * 0.0265, 0.016, 0.07, 'x', 12);
      K.cylinder(edge, 0.0046, 0.0046, 0.0018, s * 0.0265, 0.002, -0.2, 'x', 12);
    }
    K.box(inset, 0.002, 0.014, 0.04, 0.0262, 0.056, -0.04, 0);                                                  // ejection port
    K.box(edge, 0.003, 0.016, 0.012, 0.0268, 0.008, 0.044, 0.001);                                              // selector
  });
  // sights: rear block on the rail, hooded front on the barrel nut
  K.box(black, 0.02, 0.018, 0.014, 0, 0.0865, 0.05, 0.002);
  K.fine(() => K.cylinder(inset, 0.004, 0.004, 0.016, 0, 0.09, 0.05, 'z', 10));
  K.box(black, 0.02, 0.022, 0.02, 0, 0.08, -0.288, 0.003);
  K.fine(() => K.box(inset, 0.0036, 0.014, 0.022, 0, 0.087, -0.288, 0));

  // barrel + slotted flash hider with the bore
  K.cylinder(steel, 0.0102, 0.0102, 0.05, 0, BORE, -0.285, 'z', 18);
  K.cylinder(edge, 0.013, 0.013, 0.058, 0, BORE, -0.343, 'z', 20);
  K.fine(() => { for (const z of [-0.33, -0.345, -0.36]) { K.box(inset, 0.0301, 0.0044, 0.006, 0, BORE, z, 0); K.box(inset, 0.0044, 0.0301, 0.006, 0, BORE, z, 0); } });
  K.cylinder(inset, 0.0062, 0.0062, 0.0016, 0, BORE, -0.3718, 'z', 14);

  // grip, guard, trigger
  const gr = grip(K, poly, { z: 0.0, y: -0.066, a: 0.3, h: 0.1, d: 0.04, w: 0.035, heel: 0.004, ribs: graphite });
  guard(K, poly, { z0: -0.082, z1: -0.02, yTop: -0.022, yBot: -0.064 });
  trigger(K, edge, -0.045, -0.024, 0.028);

  // folding skeleton stock, extended: upper strut, lower strut, butt plate with the rubber pad
  K.box(poly, 0.03, 0.018, 0.2, 0, 0.056, 0.2, 0.003);
  K.profile(poly, [[0.1, 0.0], [0.285, -0.032], [0.292, -0.016], [0.108, 0.018]], 0.026, 0, 0.003);
  K.profile(poly, [[0.28, 0.075], [0.3, 0.07], [0.304, -0.05], [0.27, -0.05], [0.28, 0.0]], 0.036, 0, 0.004);
  K.box(rubber, 0.044, 0.118, 0.012, 0, 0.012, 0.3, 0.004);
  K.fine(() => { for (let i = 0; i < 5; i++) K.box(inset, 0.0415, 0.0026, 0.0016, 0, 0.05 - i * 0.02, 0.3065, 0); });

  // charging handle on the left (animated bolt): origin at the handle
  const B = K.group(-0.0345, 0.062, -0.16);
  B.box(steel, 0.016, 0.016, 0.024, 0, 0, 0, 0.003);
  B.fine(() => B.box(edge, 0.008, 0.02, 0.012, -0.006, 0, 0.002, 0.002));

  // wide straight .45 mag (just in front of the grip)
  const Mg = K.group(0, -0.02, -0.065);
  magazine(Mg, { h: 0.18, w: 0.03, d: 0.052, dEnd: 0.054, a: 0.04, body: black, plate: poly, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.3724], eject: [0.03, 0.06, -0.04], fore: [0, -0.03, -0.2],
    ud: { grip: gr, magHand: [-0.004, -0.1, 0.005] },
  };
}
