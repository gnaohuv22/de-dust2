// PP-19 Bizon: AK-style stamped receiver with its dust cover, polymer handguard, the long helical-feed magazine slung
// under the handguard, folding skeleton stock slid out, small slotted muzzle device. ~0.7 m (muzzle z = -0.428,
// butt z = +0.292).
//
// userData contract: bolt = the AK-style charging handle on the right (side draw, cycles with every shot), mag = the
// helical tube magazine (leaves forward and down: magDir (0, -.96, -.29)), fore = the handguard / tube front
// (support hand), grip = right-hand block, muzzle = tip of the muzzle device.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.5] };
export const dims = { overall: 0.72, barrel: 0.26 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const cover = P.M('#44464b', 'metal'), hand = P.M('#2f2a26', 'polymer'), tube = P.M('#2a2b2d', 'metal');
  const BORE = 0.045;

  // stamped receiver + dust cover with its raised hinge line, front trunnion block
  K.profile(dgray, [[-0.225, 0.066], [0.09, 0.066], [0.095, 0.02], [0.07, -0.018], [-0.03, -0.026], [-0.225, -0.026]], 0.05, 0, 0.004);
  K.profile(cover, [[-0.222, 0.062], [-0.2, 0.078], [0.07, 0.086], [0.09, 0.066]], 0.046, 0, 0.004);
  K.box(black, 0.054, 0.05, 0.03, 0, 0.034, -0.235, 0.004);                         // trunnion
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const [z, y] of [[-0.2, 0.0], [-0.1, 0.0], [0.04, 0.0], [0.07, 0.04]]) K.cylinder(edge, 0.0036, 0.0036, 0.0016, s * 0.0255, y + 0.02, z, 'x', 10);   // rivets
      K.box(dgray, 0.0016, 0.016, 0.1, s * 0.0255, 0.02, -0.1, 0.0005);                                                                                          // magwell dimple
    }
    K.box(inset, 0.002, 0.016, 0.07, 0.0255, 0.06, -0.06, 0);                                                                                                   // right-hand slot
    K.box(edge, 0.003, 0.034, 0.006, 0.0258, 0.03, 0.01, 0.001).rotation.z = 0.0;                                                                               // selector
  });
  // tangent rear sight on the cover
  K.profile(black, [[-0.19, 0.082], [-0.1, 0.1], [-0.094, 0.1], [-0.17, 0.08]], 0.014, 0, 0.002);
  K.box(black, 0.022, 0.016, 0.03, 0, 0.088, -0.185, 0.002);

  // upper handguard (polymer) + barrel + front sight block + muzzle device
  K.profile(hand, [[-0.258, 0.072], [-0.248, 0.088], [-0.34, 0.086], [-0.352, 0.068], [-0.352, 0.01], [-0.34, -0.004], [-0.26, -0.004]], 0.046, 0, 0.005);
  K.fine(() => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.012, 0.028, s * 0.0232, 0.05, -0.274 - i * 0.012 * 2.2, 0); });
  K.cylinder(steel, 0.0075, 0.0075, 0.072, 0, BORE, -0.386, 'z', 16);
  K.profile(black, [[-0.352, 0.06], [-0.348, 0.094], [-0.368, 0.098], [-0.374, 0.06]], 0.022, 0, 0.003);
  for (const s of [-1, 1]) K.box(black, 0.0032, 0.03, 0.01, s * 0.0085, 0.108, -0.362, 0.001);   // sight ears
  K.box(black, 0.0026, 0.032, 0.0035, 0, 0.1095, -0.362, 0.0008);
  K.cylinder(edge, 0.0125, 0.0125, 0.044, 0, BORE, -0.4, 'z', 18);
  K.fine(() => { for (const z of [-0.39, -0.402, -0.414]) K.box(inset, 0.0261, 0.004, 0.0046, 0, BORE, z, 0); });
  K.cylinder(inset, 0.0058, 0.0058, 0.0016, 0, BORE, -0.4272, 'z', 14);

  // pistol grip, stamped guard, trigger
  const gr = grip(K, hand, { z: 0, y: -0.068, a: 0.34, h: 0.104, d: 0.04, w: 0.034, heel: 0.004, ribs: graphite });
  guard(K, black, { z0: -0.085, z1: -0.022, yTop: -0.026, yBot: -0.066, w: 0.008 });
  trigger(K, edge, -0.045, -0.028, 0.028);

  // folding skeleton stock, extended: top and bottom rods, the butt plate
  K.rod(edge, [[0, 0.05, 0.09], [0, 0.05, 0.18], [0, 0.048, 0.268]], 0.0048);
  K.rod(edge, [[0, -0.006, 0.07], [0, -0.016, 0.16], [0, -0.04, 0.27]], 0.0048);
  K.box(black, 0.03, 0.036, 0.04, 0, 0.032, 0.078, 0.004);                            // stock hinge
  K.profile(rubber, [[0.272, 0.066], [0.292, 0.058], [0.296, -0.046], [0.278, -0.058], [0.268, -0.04]], 0.04, 0, 0.004);

  // charging handle on the right (animated bolt): bar + knob, origin at the knob
  const B = K.group(0.0375, 0.052, -0.095);
  B.box(steel, 0.014, 0.012, 0.016, 0, 0, 0, 0.003);
  B.fine(() => B.cylinder(edge, 0.0105, 0.0105, 0.008, 0.007, 0, 0, 'x', 14));

  // helical magazine under the handguard: tube with spiral ribs, front cap, rear feed neck
  const Mg = K.group(0, -0.036, -0.2);
  Mg.cylinder(tube, 0.0305, 0.0305, 0.31, 0, 0, -0.03, 'z', 24);
  Mg.cylinder(black, 0.0325, 0.0325, 0.016, 0, 0, -0.19, 'z', 24);
  Mg.box(black, 0.034, 0.032, 0.05, 0, 0.018, 0.14, 0.004);
  Mg.fine(() => { for (let i = 0; i < 14; i++) Mg.torus(black, 0.0309, 0.0017, 0, 0, 0.1 - i * 0.021, 6, 22).rotation.x = 0.28; });

  const dl = Math.hypot(1, 0.3), mdx = -0.3 / dl, mdy = -1 / dl;
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.4281], eject: [0.03, 0.06, -0.06], fore: [0, -0.05, -0.27],
    ud: { grip: gr, magHand: [0, -0.04, -0.06], magDir: [0, mdy, mdx] },
  };
}
