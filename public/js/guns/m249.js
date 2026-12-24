// M249 (FN M249 SAW): the belt-fed squad automatic. Black receiver with the hinged feed cover (rail + rear sight), the
// heavy polymer handguard with a heat shield, long barrel with the carry handle, gas tube and folded bipod, flash hider,
// chunky fixed stock and the ammo box hanging under the tray. ~1.06 m (muzzle z = -0.72, butt z = +0.342).
//
// userData contract: cover = the feed cover (hinged at its front edge, flips up in the reload), belt = the linked
// rounds between box and tray (hidden while the belt is laid), mag = the ammo box (leaves down and a little left),
// bolt = the right-hand charging handle (side draw), fore = under the handguard, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, ammoBox, belt } from './smg_util.js';

export const view = { pos: [0.2, -0.24, -0.53] };
export const dims = { overall: 1.06, barrel: 0.47 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const poly = P.M('#26272a', 'polymer'), rec = P.M('#2c2d2f', 'metal'), box = P.M('#4a4a3a', 'cloth');
  const BORE = 0.05;

  // receiver, feed tray, trigger group
  K.profile(rec, [[-0.215, 0.062], [0.195, 0.066], [0.206, 0.03], [0.185, -0.03], [-0.215, -0.03]], 0.062, 0, 0.005);
  K.box(black, 0.052, 0.008, 0.29, 0, 0.0655, -0.05, 0.002);
  K.profile(poly, [[-0.07, -0.03], [0.08, -0.03], [0.08, -0.052], [-0.05, -0.052]], 0.05, 0, 0.004);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const [z, y] of [[-0.18, 0.0], [0.04, 0.0], [0.15, 0.03]]) K.cylinder(edge, 0.0048, 0.0048, 0.0018, s * 0.0315, y + 0.02, z, 'x', 12);
      K.box(inset, 0.002, 0.018, 0.09, s * 0.0315, 0.03, -0.1, 0);
    }
    K.box(inset, 0.002, 0.014, 0.05, 0.0315, 0.0, -0.06, 0);
  });

  // feed cover: hinged group, rail strip, rear sight leaf and the cover latch
  const Cv = K.group(0, 0.07, -0.2);
  Cv.profile(rec, [[0.0, 0.0], [0.0, 0.016], [0.03, 0.026], [0.28, 0.026], [0.31, 0.012], [0.31, 0.0]], 0.06, 0, 0.005);
  Cv.box(P.M('#3b3d41', 'metal'), 0.024, 0.008, 0.19, 0, 0.03, 0.12, 0.0008);
  Cv.box(black, 0.02, 0.026, 0.018, 0, 0.042, 0.272, 0.002);
  Cv.fine(() => {
    for (let i = 0; i < 15; i++) Cv.box(inset, 0.0246, 0.0016, 0.004, 0, 0.0342, 0.03 + i * 0.0122, 0);
    Cv.cylinder(inset, 0.004, 0.004, 0.02, 0, 0.05, 0.272, 'z', 10);
    Cv.box(edge, 0.03, 0.008, 0.01, 0, 0.002, 0.304, 0.002);
  });

  // handguard (wide polymer) with the heat shield, carry handle on the barrel, gas block / tube, bipod, front sight
  K.profile(poly, [[-0.215, 0.07], [-0.222, 0.08], [-0.4, 0.074], [-0.41, 0.05], [-0.41, 0.0], [-0.39, -0.008], [-0.22, -0.008]], 0.058, 0, 0.007);
  K.box(dgray, 0.036, 0.008, 0.2, 0, 0.0825, -0.31, 0.002);                               // heat shield
  K.fine(() => {
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.016, 0.045, s * 0.0292, 0.03, -0.26 - i * 0.034, 0);
    for (let i = 0; i < 12; i++) K.box(inset, 0.037, 0.0016, 0.004, 0, 0.0867, -0.226 - i * 0.0155, 0);
  });
  K.cylinder(steel, 0.0118, 0.0118, 0.3, 0, BORE, -0.55, 'z', 20);
  K.profile(black, [[-0.42, 0.06], [-0.43, 0.112], [-0.49, 0.122], [-0.5, 0.06]], 0.016, 0, 0.003,
    [[[-0.436, 0.07], [-0.442, 0.104], [-0.488, 0.112], [-0.492, 0.07]]]);
  K.box(black, 0.032, 0.04, 0.04, 0, 0.032, -0.53, 0.004);                                 // gas block
  K.cylinder(dgray, 0.0078, 0.0078, 0.2, 0, 0.0285, -0.44, 'z', 12);
  for (const s of [-1, 1]) K.box(black, 0.007, 0.007, 0.18, s * 0.0195, 0.014, -0.63, 0.002);   // folded bipod legs
  K.box(black, 0.046, 0.016, 0.024, 0, 0.022, -0.54, 0.003);
  K.profile(black, [[-0.64, 0.058], [-0.646, 0.096], [-0.662, 0.1], [-0.666, 0.058]], 0.012, 0, 0.002);
  for (const s of [-1, 1]) K.box(black, 0.0032, 0.028, 0.012, s * 0.0085, 0.108, -0.654, 0.001);
  K.cylinder(edge, 0.0152, 0.0152, 0.06, 0, BORE, -0.69, 'z', 20);
  K.fine(() => { for (const z of [-0.675, -0.688, -0.701]) { K.box(inset, 0.0307, 0.0042, 0.0046, 0, BORE, z, 0); K.box(inset, 0.0042, 0.0307, 0.0046, 0, BORE, z, 0); } });
  K.cylinder(inset, 0.0074, 0.0074, 0.0016, 0, BORE, -0.7208, 'z', 14);

  // grip + big guard + trigger
  const gr = grip(K, poly, { z: 0.0, y: -0.068, a: 0.3, h: 0.104, d: 0.042, w: 0.036, heel: 0.005, ribs: rubber });
  guard(K, poly, { z0: -0.095, z1: -0.02, yTop: -0.05, yBot: -0.088, w: 0.01 });
  trigger(K, edge, -0.045, -0.052, 0.03);

  // chunky fixed stock with cheek rise, rubber butt pad
  K.profile(poly, [[0.19, 0.068], [0.3, 0.07], [0.334, 0.058], [0.338, -0.056], [0.316, -0.072], [0.25, -0.044], [0.19, -0.024]], 0.048, 0, 0.007);
  K.box(rubber, 0.052, 0.138, 0.014, 0, 0.001, 0.342, 0.005);
  K.fine(() => {
    for (let i = 0; i < 7; i++) K.box(inset, 0.0495, 0.0024, 0.0016, 0, 0.056 - i * 0.0185, 0.3495, 0);
    for (const s of [-1, 1]) K.box(inset, 0.0016, 0.012, 0.05, s * 0.0242, 0.0, 0.23, 0);   // sling-stud pads
  });

  // charging handle on the right (animated bolt), origin at the knob
  const B = K.group(0.0395, 0.03, -0.14);
  B.box(steel, 0.016, 0.014, 0.024, 0, 0, 0, 0.003);
  B.fine(() => B.cylinder(edge, 0.0085, 0.0085, 0.008, 0.008, 0, 0, 'x', 14));

  // ammo box + belt
  const Mg = K.group(0, -0.03, -0.165);
  ammoBox(Mg, { body: box, trim: dgray, w: 0.076, h: 0.13, d: 0.118, x: -0.014, rib: edge });
  const Bt = belt(K, P, -0.04, -0.028, -0.2);

  const dl = Math.hypot(0.25, 1);
  return {
    mag: Mg.obj, bolt: B.obj, cover: Cv.obj, belt: Bt.obj,
    muzzle: [0, BORE, -0.7208], eject: [0.034, 0.0, -0.06], fore: [0, -0.02, -0.3],
    ud: { grip: gr, magDir: [-0.25 / dl, -1 / dl, 0], magHand: [-0.045, -0.085, 0.0] },
  };
}
