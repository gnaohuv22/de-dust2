// XM1014 (Benelli M4 Super 90): the semi-auto 12-gauge. Black receiver with the ghost-ring rear sight and a top rail,
// the right-hand charging handle, fixed polymer fore-end around the magazine tube, a barrel clamp and ghost-ring
// front post, pistol grip and a collapsible stock (tube + butt) slid out. ~0.93 m (muzzle z = -0.62, butt z = +0.318).
//
// userData contract: bolt = the right-side charging handle (locked open on an empty reload, released at the end; it
// cycles with every shot), semi = ejects on every shot, no mag (tube loader through the gate under the receiver),
// fore = the fixed fore-end, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.46] };
export const dims = { overall: 0.94, barrel: 0.47 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const poly = P.M('#26282b', 'polymer'), alloy = P.M('#2f3034', 'metal');
  const BORE = 0.056;

  // receiver, top rail with the ghost ring, loading gate, ejection port
  K.profile(alloy, [[-0.14, 0.074], [0.09, 0.078], [0.098, 0.05], [0.09, 0.0], [0.06, -0.03], [-0.14, -0.03]], 0.054, 0, 0.005);
  rail(K, P, -0.13, 0.09, 0.0855, 0.02, 0.008);
  K.profile(poly, [[-0.04, -0.028], [0.06, -0.028], [0.06, -0.05], [0.0, -0.05]], 0.05, 0, 0.003);
  K.fine(() => {
    K.box(inset, 0.022, 0.002, 0.05, 0, -0.0305, -0.085, 0);
    K.box(inset, 0.002, 0.02, 0.06, 0.0275, 0.052, -0.04, 0);                           // ejection port
    for (const s of [-1, 1]) {
      K.cylinder(edge, 0.0044, 0.0044, 0.0016, s * 0.0275, 0.004, -0.12, 'x', 10);
      K.box(inset, 0.0016, 0.012, 0.03, s * 0.0275, 0.01, 0.05, 0);                    // finish panel lines
    }
    K.cylinder(edge, 0.0048, 0.0048, 0.056, 0, 0.01, 0.034, 'x', 12);                  // cross-bolt safety
  });
  // ghost-ring rear sight: aperture ring on a blade
  K.profile(black, [[0.04, 0.088], [0.06, 0.088], [0.058, 0.108], [0.044, 0.108]], 0.016, 0, 0.002);
  K.torus(black, 0.0075, 0.0023, 0, 0.113, 0.052, 8, 20);
  K.cylinder(edge, 0.0145, 0.0145, 0.02, 0, BORE, -0.152, 'z', 20);

  // barrel, magazine tube, barrel clamp, front ghost-ring post, muzzle
  K.cylinder(steel, 0.0125, 0.0125, 0.47, 0, BORE, -0.385, 'z', 20);
  K.cylinder(P.M('#1c1d20', 'blued'), 0.0108, 0.0108, 0.31, 0, 0.026, -0.32, 'z', 18);
  K.box(black, 0.034, 0.05, 0.02, 0, 0.04, -0.485, 0.004);                             // barrel clamp
  K.profile(black, [[-0.592, 0.066], [-0.6, 0.1], [-0.612, 0.1], [-0.612, 0.066]], 0.012, 0, 0.002);
  K.torus(black, 0.0075, 0.0021, 0, 0.1, -0.605, 8, 20).rotation.y = 0.0;
  K.cylinder(edge, 0.0132, 0.0132, 0.012, 0, BORE, -0.6, 'z', 20);
  K.cylinder(inset, 0.0092, 0.0092, 0.0016, 0, BORE, -0.6208, 'z', 16);

  // fixed fore-end (ribbed polymer round the magazine tube)
  K.profile(poly, [[-0.22, 0.04], [-0.24, 0.0], [-0.24, -0.018], [-0.36, -0.03], [-0.44, -0.012], [-0.45, 0.0], [-0.45, 0.04]], 0.06, 0, 0.008);
  K.fine(() => { for (let i = 0; i < 8; i++) K.box(inset, 0.0615, 0.0035, 0.0046, 0, -0.02, -0.265 - i * 0.021, 0); });

  // grip, guard, trigger
  const gr = grip(K, poly, { z: 0.0, y: -0.068, a: 0.3, h: 0.104, d: 0.041, w: 0.038, heel: 0.005, ribs: rubber });
  guard(K, poly, { z0: -0.075, z1: -0.02, yTop: -0.03, yBot: -0.066 });
  trigger(K, edge, -0.045, -0.032, 0.028);

  // collapsible stock: buffer-style tube, cheek riser, butt block with the pad
  K.cylinder(steel, 0.0175, 0.0175, 0.26, 0, 0.04, 0.2, 'z', 20);
  K.cylinder(edge, 0.0205, 0.0205, 0.03, 0, 0.04, 0.095, 'z', 20);
  K.profile(poly, [[0.18, 0.062], [0.22, 0.066], [0.312, 0.06], [0.318, 0.0], [0.314, -0.072], [0.29, -0.084], [0.2, -0.034], [0.16, 0.02]], 0.042, 0, 0.006);
  K.box(rubber, 0.046, 0.15, 0.014, 0, -0.006, 0.32, 0.005);
  K.fine(() => { for (let i = 0; i < 8; i++) K.box(inset, 0.0435, 0.0024, 0.0016, 0, 0.056 - i * 0.0176, 0.3275, 0); });

  // charging handle: right side, a bar and knob on the bolt; origin at the knob
  const B = K.group(0.036, 0.046, -0.045);
  B.box(steel, 0.016, 0.014, 0.028, 0, 0, 0, 0.003);
  B.fine(() => B.cylinder(edge, 0.0092, 0.0092, 0.008, 0.008, 0, 0, 'x', 14));

  return {
    bolt: B.obj, semi: true,
    muzzle: [0, BORE, -0.6212], eject: [0.03, 0.055, -0.04], fore: [0, -0.014, -0.335],
    ud: { grip: gr, port: [0, -0.035, -0.115] },
  };
}
