// MAC-10 (Ingram M10 .45): boxy stamped receiver, the 30-round mag sits in the grip, cocking knob on top, short
// threaded barrel, wire stock slid half out. ~0.41 m overall (muzzle z = -0.226, stock end z = +0.285).
//
// userData contract: bolt = the round cocking knob on top (draw / empty reload pull it, every shot cycles it),
// mag = the straight stick magazine in the grip (down and a little back), fore = support-hand point under the front of
// the receiver, grip = right-hand block (the grip IS the magazine housing), muzzle = threaded barrel cap.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, magazine } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.54] };
export const dims = { overall: 0.41, barrel: 0.1 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, inset, black, dgray } = P;
  const BORE = 0.052;

  // stamped receiver: lower body + top cover with the cocking slot, front boss, rear sight
  K.profile(black, [[-0.148, 0.066], [0.052, 0.066], [0.056, 0.0], [0.05, -0.024], [-0.14, -0.026], [-0.15, -0.01]], 0.05, 0, 0.004);
  K.box(dgray, 0.046, 0.006, 0.196, 0, 0.0695, -0.048, 0.0025);
  K.box(black, 0.054, 0.052, 0.02, 0, 0.034, -0.153, 0.004);                // front end cap
  K.box(dgray, 0.052, 0.034, 0.02, 0, 0.028, 0.058, 0.004);                  // rear cap with the stock mount
  K.fine(() => {
    K.box(inset, 0.0105, 0.002, 0.082, 0, 0.0728, -0.07, 0);                 // cocking slot
    for (const s of [-1, 1]) {
      for (const [z, y] of [[-0.1, 0.0], [-0.02, 0.0], [0.03, 0.04]]) K.cylinder(edge, 0.0042, 0.0042, 0.0016, s * 0.0255, y + 0.02, z, 'x', 10);
      K.box(dgray, 0.002, 0.012, 0.09, s * 0.0258, 0.05, -0.045, 0.0006);     // pressed stiffener rib
    }
    K.box(inset, 0.002, 0.012, 0.03, 0.0255, 0.05, -0.055, 0);               // ejection port (right)
  });
  // rear sight: low block with the aperture, front sight ears at the barrel nut
  K.box(dgray, 0.02, 0.014, 0.012, 0, 0.0795, 0.044, 0.002);
  K.fine(() => K.cylinder(inset, 0.0036, 0.0036, 0.014, 0, 0.083, 0.044, 'z', 10));
  for (const s of [-1, 1]) K.box(black, 0.0028, 0.018, 0.005, s * 0.0058, 0.075, -0.222, 0.001);
  K.box(black, 0.0024, 0.02, 0.0045, 0, 0.0745, -0.2225, 0.0008);

  // barrel + threaded collar with the bore
  K.cylinder(steel, 0.0105, 0.0105, 0.062, 0, BORE, -0.185, 'z', 20);
  K.cylinder(edge, 0.0138, 0.0138, 0.022, 0, BORE, -0.215, 'z', 24);
  K.fine(() => { for (const z of [-0.208, -0.214, -0.22]) K.cylinder(black, 0.0141, 0.0141, 0.0016, 0, BORE, z, 'z', 24); });
  K.cylinder(inset, 0.0062, 0.0062, 0.0016, 0, BORE, -0.2264, 'z', 14);

  // grip / magazine housing, trigger guard, trigger, safety
  const gr = grip(K, black, { z: 0.0, y: -0.066, a: 0.12, h: 0.1, d: 0.047, w: 0.037, heel: 0.002 });
  guard(K, dgray, { z0: -0.098, z1: -0.022, yTop: -0.02, yBot: -0.066 });
  trigger(K, edge, -0.047, -0.022, 0.03);
  K.fine(() => K.box(edge, 0.003, 0.014, 0.012, 0.0258, 0.012, 0.03, 0.001).rotation.z = 0.3);   // safety lever

  // wire stock, half extended: two side rods and the butt frame
  for (const s of [-1, 1]) {
    K.rod(edge, [[s * 0.0215, 0.028, 0.058], [s * 0.0215, 0.028, 0.14], [s * 0.0215, 0.028, 0.262], [s * 0.0215, 0.027, 0.278], [s * 0.0215, 0.012, 0.286],
      [s * 0.0215, -0.03, 0.286], [s * 0.0215, -0.044, 0.28]], 0.0036);
  }
  K.box(edge, 0.047, 0.0075, 0.008, 0, -0.046, 0.282, 0.0025);
  K.box(black, 0.052, 0.007, 0.012, 0, 0.047, 0.052, 0.002);

  // cocking knob (the animated bolt): a ridged round knob on top, origin at the knob
  const B = K.group(0, 0.0735, -0.058);
  B.cylinder(steel, 0.0118, 0.0118, 0.011, 0, 0.0055, 0, 'y', 20);
  B.fine(() => { B.box(inset, 0.019, 0.0025, 0.0035, 0, 0.0115, 0, 0); B.cylinder(edge, 0.0124, 0.0124, 0.0018, 0, 0.0008, 0, 'y', 20); });

  // magazine: straight 30-round stick sliding out of the grip along its axis
  const Mg = K.group(0, -0.07, 0.0);
  magazine(Mg, { h: 0.155, w: 0.0285, d: 0.039, dEnd: 0.038, a: 0.12, body: graphite, plate: black, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.2272], eject: [0.03, 0.058, -0.05], fore: [0, -0.034, -0.115],
    ud: { grip: gr, magHand: [-0.004, -0.1, 0.008] },
  };
}
