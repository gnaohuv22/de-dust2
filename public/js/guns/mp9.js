// MP9 (B&T MP9): slab-sided polymer receiver with a full-length top rail, Glock-style grip with the 30-round mag
// in it, a short vertical foregrip, threaded barrel stub and a telescopic stock slid out. ~0.5 m (muzzle z = -0.232,
// butt z = +0.298).
//
// userData contract: bolt = the cocking handle on the right of the receiver (draw / empty reload pull it, it cycles
// with every shot), mag = the straight mag sliding down the raked grip (magDir follows the rake), fore = the
// foregrip, grip = right-hand block, muzzle = barrel cap.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine, rake } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.52] };
export const dims = { overall: 0.53, barrel: 0.1 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const BORE = 0.046, A = 0.28;

  // receiver: one polymer slab (top flat, front face, deep rear), top rail, lower trigger-group swell
  K.profile(graphite, [[-0.19, 0.07], [0.072, 0.07], [0.078, 0.04], [0.07, 0.0], [0.02, -0.02], [-0.045, -0.022], [-0.08, 0.0], [-0.19, 0.0]], 0.043, 0, 0.004);
  K.profile(dgray, [[-0.188, 0.062], [-0.188, 0.01], [-0.05, 0.01], [-0.05, 0.062]], 0.0455, 0, 0.002);   // lighter front panel band
  rail(K, P, -0.183, 0.062, 0.0745, 0.021, 0.008);
  for (const s of [-1, 1]) K.box(black, 0.004, 0.026, 0.06, s * 0.0222, 0.03, 0.026, 0.0015);    // rear side plates
  K.fine(() => {
    for (const s of [-1, 1]) {
      K.box(inset, 0.002, 0.007, 0.05, s * 0.0219, 0.06, -0.12, 0);                                  // heat-shield style vents
      K.box(inset, 0.002, 0.007, 0.05, s * 0.0219, 0.047, -0.12, 0);
      K.cylinder(edge, 0.0036, 0.0036, 0.0016, s * 0.0222, 0.03, -0.02, 'x', 10);                    // takedown pin
    }
    K.box(inset, 0.002, 0.016, 0.042, 0.0219, 0.055, -0.01, 0);                                      // ejection port (right)
  });
  // flip-up style sights
  K.box(black, 0.016, 0.014, 0.012, 0, 0.0865, 0.047, 0.002);
  K.box(black, 0.0045, 0.02, 0.006, 0, 0.088, -0.168, 0.001);

  // barrel + thread protector with the bore
  K.cylinder(steel, 0.0095, 0.0095, 0.045, 0, BORE, -0.205, 'z', 18);
  K.cylinder(edge, 0.0125, 0.0125, 0.024, 0, BORE, -0.22, 'z', 20);
  K.fine(() => { for (const z of [-0.213, -0.22, -0.227]) K.cylinder(black, 0.0128, 0.0128, 0.0015, 0, BORE, z, 'z', 20); });
  K.cylinder(inset, 0.0058, 0.0058, 0.0016, 0, BORE, -0.2318, 'z', 14);

  // vertical foregrip (polymer, finger grooves)
  K.profile(graphite, [[-0.158, 0.004], [-0.11, 0.004], [-0.108, -0.04], [-0.114, -0.078], [-0.15, -0.082], [-0.16, -0.04]], 0.028, 0, 0.004);
  K.fine(() => { for (let i = 0; i < 4; i++) K.box(inset, 0.029, 0.0025, 0.046, 0, -0.016 - i * 0.017, -0.135, 0.0006); });

  // pistol grip with the magazine housing, trigger guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.068, a: A, h: 0.104, d: 0.04, w: 0.035, heel: 0.003, ribs: rubber });
  guard(K, graphite, { z0: -0.082, z1: -0.02, yTop: -0.02, yBot: -0.062 });
  trigger(K, black, -0.045, -0.022, 0.028);

  // telescopic stock: tube + support rod + butt plate
  K.box(dgray, 0.032, 0.018, 0.2, 0, 0.044, 0.172, 0.003);
  K.rod(edge, [[0, 0.0, 0.07], [0, -0.012, 0.15], [0, -0.03, 0.238], [0, -0.04, 0.268]], 0.0042);
  K.profile(graphite, [[0.252, 0.072], [0.298, 0.064], [0.304, -0.044], [0.27, -0.058], [0.256, -0.04]], 0.04, 0, 0.004);
  K.box(rubber, 0.044, 0.116, 0.014, 0, 0.008, 0.306, 0.004);
  K.fine(() => { for (let i = 0; i < 4; i++) K.box(inset, 0.0415, 0.003, 0.0016, 0, 0.032 - i * 0.02, 0.2985 - i * 0.0014, 0); });

  // cocking handle (animated bolt): right side, origin at the grip of the handle
  const B = K.group(0.0335, 0.056, 0.03);
  B.box(steel, 0.012, 0.012, 0.022, 0, 0, 0, 0.002);
  B.fine(() => B.box(edge, 0.014, 0.014, 0.004, 0.0004, 0, 0.012, 0.001));

  // magazine along the grip axis
  const mt = rake(0, -0.068, A, 0, 0.046);
  const Mg = K.group(0, mt[1], mt[0]);
  magazine(Mg, { h: 0.158, w: 0.0275, d: 0.037, dEnd: 0.037, a: A, body: graphite, plate: black, rib: edge });

  const sa = Math.sin(A), ca = Math.cos(A);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.2328], eject: [0.026, 0.06, -0.012], fore: [0, -0.04, -0.132],
    ud: { grip: gr, magHand: [-0.002, -0.1 * ca, 0.1 * sa], magDir: [0, -ca, sa] },
  };
}
