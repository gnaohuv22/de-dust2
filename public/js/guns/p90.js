// P90 (FN P90): the bullpup body with its thumbhole, the 50-round translucent mag lying on top (it slides up and back),
// the ring sight on the top rail, ambidextrous cocking handles in front and the rear-facing bottom ejection.
// ~0.5 m (muzzle z = -0.293, butt z = +0.215).
//
// userData contract: bolt = the left-hand cocking handle (side draw; it cycles with every shot), mag = the flat top
// mag (leaves up and back: magDir (0, .94, .33)), fore = the front of the thumbhole (support hand), grip = the
// right-hand block (the thumbhole grip), eject = under the body behind the grip.
import { makeKit, palette } from './geom.js';
import { trigger } from './smg_util.js';

export const view = { pos: [0.2, -0.215, -0.54] };
export const dims = { overall: 0.51, barrel: 0.1 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, brass, black, dgray } = P;
  const body = P.M('#2b2c2e', 'polymer'), body2 = P.M('#3a3b3d', 'polymer');
  const amber = P.M('#6f6a52', 'glass');
  const BORE = 0.042;

  // main body: one teardrop slab with the thumbhole cut out of it
  K.profile(body, [[-0.2, 0.07], [0.0, 0.074], [0.14, 0.078], [0.2, 0.062], [0.216, 0.0], [0.208, -0.06], [0.18, -0.074], [0.1, -0.048],
    [0.052, -0.042], [0.046, -0.108], [0.0, -0.118], [-0.024, -0.108], [-0.14, -0.104], [-0.2, -0.052], [-0.246, 0.012], [-0.252, 0.046]], 0.052, 0, 0.006,
  [[[-0.126, -0.05], [-0.05, -0.05], [-0.034, -0.066], [-0.04, -0.09], [-0.112, -0.09], [-0.128, -0.07]]]);
  // lighter rim round the thumbhole (both sides), rubber butt pad
  for (const s of [-1, 1]) K.profile(body2, [[-0.134, -0.0475], [-0.05, -0.0475], [-0.03, -0.066], [-0.037, -0.094], [-0.116, -0.094], [-0.134, -0.07]], 0.0016, s * 0.0262, 0.0004,
    [[[-0.126, -0.052], [-0.052, -0.052], [-0.036, -0.066], [-0.042, -0.088], [-0.112, -0.088], [-0.128, -0.07]]]);
  K.profile(rubber, [[0.205, 0.066], [0.222, 0.0], [0.214, -0.07], [0.2, -0.084], [0.19, -0.07], [0.201, 0.0], [0.194, 0.06]], 0.056, 0, 0.004);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) K.box(inset, 0.0016, 0.0035, 0.034, s * 0.0262, -0.062 - i * 0.0085, 0.02 + i * 0.002, 0).rotation.x = -0.1;   // grip stippling lines
      K.cylinder(edge, 0.0046, 0.0046, 0.0016, s * 0.0262, 0.03, 0.17, 'x', 12);
      K.cylinder(edge, 0.0046, 0.0046, 0.0016, s * 0.0262, 0.03, -0.12, 'x', 12);
    }
  });

  // front housing, barrel, muzzle ring
  K.cylinder(steel, 0.0078, 0.0078, 0.05, 0, BORE, -0.265, 'z', 16);
  K.cylinder(edge, 0.0112, 0.0112, 0.024, 0, BORE, -0.28, 'z', 20);
  K.fine(() => { for (const z of [-0.275, -0.283, -0.29]) K.cylinder(black, 0.0116, 0.0116, 0.0014, 0, BORE, z, 'z', 20); });
  K.cylinder(inset, 0.0056, 0.0056, 0.0016, 0, BORE, -0.2924, 'z', 14);
  K.box(black, 0.004, 0.014, 0.006, 0, 0.0775, -0.215, 0.001);                     // front sight blade on the top line

  // top rail + collimator ring sight
  K.box(dgray, 0.034, 0.008, 0.18, 0, 0.0795, 0.02, 0.0015);
  K.box(black, 0.03, 0.02, 0.05, 0, 0.0935, 0.0, 0.003);                            // sight base
  K.torus(black, 0.0155, 0.0048, 0, 0.1105, 0.0, 10, 28);
  K.fine(() => { K.cylinder(P.lens('#5a7a5a', '#142014'), 0.0125, 0.0125, 0.0016, 0, 0.1105, 0.0, 'z', 20); K.box(inset, 0.0035, 0.007, 0.01, 0, 0.0905, 0.026, 0); });

  // trigger inside the thumbhole + small fire-selector
  trigger(K, edge, -0.046, -0.05, 0.026);
  K.fine(() => K.box(edge, 0.003, 0.012, 0.016, 0.0263, -0.036, 0.02, 0.001));

  // mag on top: translucent body with the rounds showing + latch end (the animated mag)
  const Mg = K.group(0, 0.074, 0.0);
  Mg.box(amber, 0.044, 0.02, 0.27, 0, 0.01, -0.02, 0.004);
  Mg.box(black, 0.046, 0.02, 0.014, 0, 0.01, 0.12, 0.003);
  Mg.box(black, 0.046, 0.016, 0.012, 0, 0.008, -0.158, 0.002);
  Mg.fine(() => { for (let i = 0; i < 17; i++) Mg.cylinder(brass, 0.0042, 0.0042, 0.032, 0, 0.011, -0.138 + i * 0.0145, 'x', 8); });

  // cocking handle on the left (animated bolt): origin at the handle
  const B = K.group(-0.0345, 0.046, -0.12);
  B.box(steel, 0.016, 0.012, 0.016, 0, 0, 0, 0.003);
  B.fine(() => B.box(edge, 0.008, 0.016, 0.01, -0.006, 0, 0, 0.002));
  K.box(steel, 0.012, 0.012, 0.014, 0.0335, 0.046, -0.12, 0.002);                    // the right-hand twin (fixed)

  const gr = { y: -0.075, z: 0.012, rx: -0.12, w: 0.036, h: 0.084, d: 0.042 };
  const ca = 0.944, sa = 0.33;
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.2931], eject: [0.0, -0.05, 0.075], fore: [0, -0.06, -0.095],
    ud: { grip: gr, magHand: [-0.02, 0.026, 0.02], magDir: [0, ca, sa] },
  };
}
