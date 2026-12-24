// FAMAS (F1, 5.56): the French bullpup. One-piece polymer body from the short handguard back to the butt, the long
// carry handle on top with the sights at both ends and the cocking lever underneath it, the big full-hand trigger guard,
// the 25-round magazine BEHIND the grip, the bipod folded along the barrel and the grenade-launcher ring at the muzzle.
// ~0.78 m overall (butt z = +0.318, muzzle z = -0.462), real rifle 0.757 m. Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the cocking lever under the carry handle (top draw: pulled back and let go; it rides the
// bolt, so it cycles with every shot), mag = the straight magazine behind the grip, fore = support-hand point under the
// handguard in front of the trigger guard, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, trigger, magazine } from './rifles_util.js';

export const view = { pos: [0.205, -0.225, -0.52], rot: [0, 0, 0] };
export const dims = { overall: 0.78, barrel: 0.49 };

const BORE = 0.045;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const body = P.M('#30332f', 'polymer');

  // the body shell: handguard in front, receiver over the grip, mag well and the butt behind
  K.profile(body, [[-0.248, 0.072], [-0.248, 0.004], [-0.236, -0.014], [-0.104, -0.016], [-0.096, -0.004], [0.062, -0.004],
    [0.074, -0.03], [0.182, -0.03], [0.205, -0.058], [0.296, -0.086], [0.31, -0.078], [0.31, 0.06], [0.296, 0.072]], 0.056, 0, 0.007);
  K.profile(rubber, [[0.306, 0.07], [0.318, 0.066], [0.32, -0.08], [0.306, -0.088]], 0.058, 0, 0.004);   // butt pad
  K.box(body, 0.012, 0.03, 0.12, -0.03, 0.074, 0.2, 0.005);                                             // cheek rest (left)
  K.fine(() => {
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.03, 0.007, s * 0.0281, 0.03, -0.12 - i * 0.017, 0.0008);   // handguard vents
    for (const s of [-1, 1]) {
      K.box(dgray, 0.002, 0.004, 0.44, s * 0.0281, 0.056, 0.03, 0.0006);                                // shell seam
      K.cylinder(edge, 0.0045, 0.0045, 0.002, s * 0.0282, 0.0, 0.25, 'x', 10);                          // take-down pins
      K.cylinder(edge, 0.0045, 0.0045, 0.002, s * 0.0282, 0.044, -0.2, 'x', 10);
    }
    K.box(edge, 0.016, 0.006, 0.02, 0, -0.048, 0.24, 0.002);                                             // sling loop
  });
  // ejection port (right; the F1 can be set up for either side), selector in front of the mag well
  K.box(inset, 0.002, 0.02, 0.06, 0.0282, 0.036, 0.085, 0);
  K.fine(() => K.cylinder(edge, 0.006, 0.006, 0.004, 0, -0.031, 0.073, 'y', 12));

  // carry handle with a long see-through slot, rear aperture and front post on top of it
  K.profile(black, [[-0.218, 0.07], [-0.204, 0.124], [-0.19, 0.136], [0.156, 0.136], [0.172, 0.124], [0.19, 0.07]], 0.026, 0, 0.004,
    [[[-0.172, 0.076], [-0.162, 0.114], [0.132, 0.114], [0.146, 0.076]]]);
  K.box(black, 0.02, 0.02, 0.02, 0, 0.144, -0.19, 0.003);
  K.box(black, 0.026, 0.018, 0.026, 0, 0.143, 0.158, 0.003);
  K.fine(() => {
    for (const s of [-1, 1]) {
      K.box(black, 0.004, 0.016, 0.014, s * 0.008, 0.158, -0.19, 0.001);                                // front sight ears
      K.box(black, 0.004, 0.014, 0.018, s * 0.01, 0.156, 0.158, 0.001);                                 // rear aperture ears
    }
    K.box(edge, 0.003, 0.014, 0.004, 0, 0.156, -0.19, 0);
    K.box(inset, 0.006, 0.002, 0.2, 0, 0.0722, -0.06, 0);                                                 // cocking slot
  });

  // cocking lever under the carry handle: the animated `bolt`
  const B = K.group(0, 0.084, -0.11);
  B.box(steel, 0.022, 0.014, 0.018, 0, 0, 0, 0.003);
  B.box(edge, 0.008, 0.012, 0.03, 0, -0.008, 0.012, 0.002);

  // pistol grip and the full-hand trigger guard sweeping from the handguard down to the bottom of the grip
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.26, h: 0.1, d: 0.04, w: 0.032, ribs: rubber });
  K.profile(body, [[-0.098, -0.004], [-0.1, -0.03], [-0.07, -0.112], [-0.052, -0.126], [0.0, -0.122], [0.004, -0.11],
    [-0.046, -0.11], [-0.06, -0.1], [-0.084, -0.03], [-0.084, -0.004]], 0.014, 0, 0.003);
  trigger(K, edge, -0.044, -0.006, 0.026);

  // barrel with its sleeve, grenade-launcher ring / flash hider, folded bipod along the sides
  K.cylinder(edge, 0.016, 0.016, 0.03, 0, BORE, -0.262, 'z', 20);
  K.cylinder(black, 0.0095, 0.0095, 0.18, 0, BORE, -0.36, 'z', 18);
  K.cylinder(dgray, 0.0118, 0.0118, 0.045, 0, BORE, -0.44, 'z', 20);
  K.cylinder(edge, 0.0136, 0.0136, 0.01, 0, BORE, -0.425, 'z', 20);
  K.cylinder(inset, 0.006, 0.006, 0.002, 0, BORE, -0.4626, 'z', 14);
  K.fine(() => { for (let i = 0; i < 3; i++) for (const s of [-1, 1]) K.box(inset, 0.0024, 0.012, 0.008, s * 0.0112, BORE, -0.437 - i * 0.009, 0); });
  K.box(black, 0.056, 0.016, 0.022, 0, 0.026, -0.246, 0.003);                                             // bipod hinge
  for (const s of [-1, 1]) {
    K.cylinder(edge, 0.0042, 0.0042, 0.19, s * 0.022, 0.03, -0.345, 'z', 10);
    K.box(black, 0.008, 0.012, 0.014, s * 0.022, 0.03, -0.44, 0.002);                                     // feet
  }

  // 25-round magazine behind the grip
  const Mg = K.group(0, -0.026, 0.122);
  magazine(Mg, { h: 0.13, w: 0.026, d: 0.054, a: 0.06, body: dgray, plate: black, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.463], eject: [0.03, 0.04, 0.085], fore: [0, 0.012, -0.17],
    ud: { grip: gr, magHand: [-0.01, -0.05, -0.004] },
  };
}
