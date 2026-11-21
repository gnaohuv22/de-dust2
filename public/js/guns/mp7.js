// MP7 (H&K MP7A1): compact black monolithic upper with a full top rail, folding foregrip (open), 40-round stick mag in the
// grip, two-rod telescopic stock slid out, short barrel with a ported flash hider. ~0.55 m (muzzle z = -0.296,
// butt z = +0.262).
//
// userData contract: bolt = the folding T-handle on the rear top (the draw / empty reload pull it straight back, it
// cycles with every shot), mag = the stick mag (slides down along the raked grip), fore = the open foregrip, grip =
// right-hand block, muzzle = tip of the flash hider.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine, rake } from './smg_util.js';

export const view = { pos: [0.19, -0.2, -0.5] };
export const dims = { overall: 0.56, barrel: 0.18 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const BORE = 0.05, A = 0.22;

  // upper receiver (slab sides, sloped nose), lower trigger housing, top rail
  K.profile(black, [[-0.17, 0.066], [-0.1, 0.07], [0.09, 0.07], [0.098, 0.04], [0.09, 0.012], [-0.17, 0.012]], 0.046, 0, 0.004);
  K.profile(graphite, [[-0.098, 0.016], [0.088, 0.016], [0.082, -0.02], [0.02, -0.024], [-0.055, -0.024], [-0.098, -0.004]], 0.044, 0, 0.004);
  rail(K, P, -0.165, 0.08, 0.0745, 0.021, 0.008);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) K.box(inset, 0.002, 0.026, 0.004, s * 0.0233, 0.042, -0.125 + i * 0.012, 0);   // grip serrations on the front
      K.cylinder(edge, 0.0042, 0.0042, 0.0016, s * 0.0235, 0.016, 0.07, 'x', 12);                               // pins
      K.cylinder(edge, 0.0042, 0.0042, 0.0016, s * 0.0235, 0.012, -0.055, 'x', 12);
    }
    K.box(inset, 0.002, 0.012, 0.04, 0.0233, 0.056, 0.005, 0);                                                   // ejection port
  });
  // flip-up sights: rear drum + front blade on the barrel nut
  K.box(black, 0.022, 0.016, 0.014, 0, 0.0875, 0.062, 0.002);
  K.fine(() => K.cylinder(inset, 0.004, 0.004, 0.016, 0, 0.0905, 0.062, 'z', 10));
  K.box(black, 0.004, 0.024, 0.006, 0, 0.082, -0.19, 0.001);

  // barrel nut, barrel, ported flash hider
  K.cylinder(dgray, 0.0145, 0.0145, 0.03, 0, BORE, -0.185, 'z', 20);
  K.cylinder(steel, 0.0072, 0.0072, 0.09, 0, BORE, -0.245, 'z', 14);
  K.cylinder(edge, 0.0118, 0.0118, 0.044, 0, BORE, -0.274, 'z', 20);
  K.fine(() => { for (const z of [-0.262, -0.272, -0.282]) K.box(inset, 0.025, 0.0042, 0.0046, 0, BORE, z, 0); for (const z of [-0.262, -0.272, -0.282]) K.box(inset, 0.0042, 0.025, 0.0046, 0, BORE, z, 0); });
  K.cylinder(inset, 0.0058, 0.0058, 0.0016, 0, BORE, -0.2955, 'z', 14);

  // folding foregrip (down)
  K.profile(graphite, [[-0.168, 0.006], [-0.118, 0.006], [-0.112, -0.05], [-0.115, -0.088], [-0.155, -0.09], [-0.166, -0.05]], 0.024, 0, 0.004);
  K.fine(() => { for (let i = 0; i < 4; i++) K.box(inset, 0.025, 0.0024, 0.04, 0, -0.03 - i * 0.015, -0.14, 0.0006); });

  // pistol grip, guard, trigger
  const gr = grip(K, black, { z: 0, y: -0.068, a: A, h: 0.102, d: 0.04, w: 0.035, heel: 0.002, ribs: graphite });
  guard(K, black, { z0: -0.082, z1: -0.02, yTop: -0.022, yBot: -0.064 });
  trigger(K, edge, -0.046, -0.024, 0.028);

  // telescopic stock: two rods out of the receiver, butt block with the rubber pad
  for (const s of [-1, 1]) {
    K.cylinder(steel, 0.0052, 0.0052, 0.17, s * 0.0165, 0.036, 0.168, 'z', 12);
    K.cylinder(edge, 0.0072, 0.0072, 0.014, s * 0.0165, 0.036, 0.094, 'z', 12);
  }
  K.profile(black, [[0.244, 0.066], [0.258, 0.064], [0.262, -0.036], [0.246, -0.04]], 0.04, 0, 0.003);
  K.box(rubber, 0.046, 0.108, 0.01, 0, 0.014, 0.264, 0.004);

  // T-handle (animated bolt) at the rear of the top rail: origin at the grip of the handle
  const B = K.group(0, 0.083, 0.068);
  B.box(steel, 0.038, 0.012, 0.016, 0, 0, 0, 0.003);
  B.fine(() => { B.box(edge, 0.01, 0.01, 0.01, 0, -0.01, 0.002, 0.002); for (const s of [-1, 1]) B.box(inset, 0.0016, 0.012, 0.012, s * 0.012, 0.0006, 0, 0); });

  const mt = rake(0, -0.068, A, 0, 0.05);
  const Mg = K.group(0, mt[1], mt[0]);
  magazine(Mg, { h: 0.17, w: 0.0265, d: 0.034, dEnd: 0.036, a: A, bend: -0.006, body: graphite, plate: black, rib: edge });

  const sa = Math.sin(A), ca = Math.cos(A);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.2972], eject: [0.027, 0.056, 0.005], fore: [0, -0.045, -0.137],
    ud: { grip: gr, magHand: [-0.002, -0.105 * ca, 0.105 * sa], magDir: [0, -ca, sa] },
  };
}
