// MP5-SD (H&K MP5SD): stamped receiver, curved 30-round banana mag, polymer trigger group, the fat integral suppressor
// jacket in front, drum rear sight and the left-hand cocking handle, skeletal fixed stock. ~0.75 m (muzzle z = -0.46,
// butt z = +0.294). Suppressed: userData.suppressed is set and the muzzle sits at the end of the jacket.
//
// userData contract: bolt = the cocking handle on the left of the receiver front (hk draw: pulled back, flicked up,
// slapped; it does not cycle with the shots in the real gun but here it follows the draw / reload like the others),
// mag = the curved banana mag (slides straight down), fore = support-hand point under the suppressor jacket,
// grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, magazine } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.46] };
export const dims = { overall: 0.75, barrel: 0.33 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const supp = P.M('#202124', 'metal');
  const BORE = 0.052;

  // stamped receiver (flat sides, rounded top), trigger group, magwell
  K.profile(black, [[-0.145, 0.078], [0.116, 0.078], [0.12, 0.05], [0.116, 0.02], [-0.145, 0.016]], 0.05, 0, 0.005);
  K.box(black, 0.044, 0.008, 0.26, 0, 0.082, -0.015, 0.003);                      // rolled top ridge
  K.profile(graphite, [[-0.07, 0.022], [0.06, 0.022], [0.06, -0.02], [0.03, -0.034], [-0.04, -0.034], [-0.07, -0.01]], 0.044, 0, 0.004);
  K.profile(black, [[-0.118, 0.022], [-0.05, 0.022], [-0.05, -0.034], [-0.118, -0.034]], 0.046, 0, 0.003);   // magwell block
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const z of [-0.125, 0.09]) K.cylinder(edge, 0.0044, 0.0044, 0.0018, s * 0.0255, 0.05, z, 'x', 12);   // receiver pins
      K.box(dgray, 0.002, 0.012, 0.16, s * 0.0255, 0.065, -0.01, 0.0006);                                      // stiffening bead
    }
    K.box(inset, 0.002, 0.014, 0.036, 0.0255, 0.066, -0.02, 0);                                                // ejection port
    K.box(edge, 0.003, 0.016, 0.012, -0.0262, 0.026, 0.026, 0.001).rotation.z = 0.0;                          // selector
  });

  // integral suppressor jacket (handguard + silencer in one) with band rings and the end cap
  K.cylinder(supp, 0.0262, 0.0262, 0.31, 0, BORE, -0.295, 'z', 28);
  K.cylinder(edge, 0.0268, 0.0268, 0.02, 0, BORE, -0.148, 'z', 28);
  K.cylinder(steel, 0.0245, 0.0245, 0.014, 0, BORE, -0.4505, 'z', 28);
  K.cylinder(inset, 0.0078, 0.0078, 0.0016, 0, BORE, -0.4588, 'z', 16);
  K.fine(() => {
    for (const z of [-0.24, -0.33, -0.4]) K.cylinder(edge, 0.0275, 0.0275, 0.005, 0, BORE, z, 'z', 28);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.007, 0.03, s * 0.0262, BORE - 0.012, -0.19 - i * 0.045, 0).rotation.y = 0;   // vent slots in the sides
  });
  K.box(black, 0.016, 0.018, 0.022, 0, 0.0865, -0.2, 0.002);                       // hooded front sight on the jacket
  K.fine(() => { K.box(inset, 0.0036, 0.012, 0.006, 0, 0.095, -0.2, 0); });

  // drum rear sight
  K.cylinder(black, 0.0125, 0.0125, 0.024, 0, 0.0925, 0.082, 'x', 16);
  K.box(black, 0.02, 0.014, 0.022, 0, 0.0855, 0.082, 0.002);
  K.fine(() => K.cylinder(edge, 0.0075, 0.0075, 0.026, 0, 0.0925, 0.082, 'x', 12));

  // pistol grip, paddle trigger guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.066, a: 0.3, h: 0.102, d: 0.04, w: 0.034, heel: 0.004, ribs: rubber });
  guard(K, graphite, { z0: -0.07, z1: -0.02, yTop: -0.03, yBot: -0.066, w: 0.014 });
  trigger(K, edge, -0.04, -0.03, 0.028);

  // skeletal fixed stock: an open frame with the rubber butt pad
  K.profile(graphite, [[0.118, 0.066], [0.2, 0.07], [0.286, 0.062], [0.29, -0.034], [0.2, -0.02], [0.118, 0.002]], 0.038, 0, 0.004,
    [[[0.15, 0.05], [0.24, 0.046], [0.245, 0.0], [0.15, 0.004]]]);
  K.box(rubber, 0.046, 0.1, 0.014, 0, 0.014, 0.295, 0.004);

  // cocking handle (animated bolt), left side of the receiver front, origin at the grip of the handle
  const B = K.group(-0.0345, 0.074, -0.125);
  B.box(steel, 0.016, 0.012, 0.012, 0, 0, 0, 0.002).rotation.y = -0.4;
  B.fine(() => B.box(edge, 0.008, 0.016, 0.01, -0.004, 0.0, 0.0, 0.002).rotation.y = -0.4);

  // curved banana mag
  const Mg = K.group(0, -0.03, -0.084);
  magazine(Mg, { h: 0.17, w: 0.027, d: 0.04, dEnd: 0.042, a: 0.0, bend: -0.055, body: graphite, plate: black, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.4605], eject: [0.028, 0.066, -0.02], fore: [0, 0.012, -0.3],
    ud: { grip: gr, magHand: [-0.006, -0.1, -0.03], suppressed: true },
  };
}
