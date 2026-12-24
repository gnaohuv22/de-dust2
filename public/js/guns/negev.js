// Negev (IWI Negev): the belt-fed light machine gun. Dark receiver with the hinged feed-tray cover and its top rail,
// vented polymer handguard, carry handle over the barrel, slotted flash hider, folded bipod, a skeletal stock and the
// ammo box with its belt hanging under the tray. ~1.02 m (muzzle z = -0.66, butt z = +0.362).
//
// userData contract: cover = the feed cover (hinged at its front edge, flips up in the reload), belt = the linked
// rounds between box and tray (hidden while the belt is laid), mag = the ammo box (leaves down and a little left),
// bolt = the right-hand charging handle (side draw), fore = under the handguard, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, ammoBox, belt } from './smg_util.js';

export const view = { pos: [0.2, -0.215, -0.53] };
export const dims = { overall: 1.02, barrel: 0.4 };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const poly = P.M('#26282a', 'polymer'), rec = P.M('#3a3d40', 'metal'), olive = P.M('#3b3f33', 'paint');
  const BORE = 0.05;

  // receiver, feed tray, trigger group
  K.profile(rec, [[-0.225, 0.062], [0.2, 0.066], [0.212, 0.03], [0.19, -0.03], [-0.225, -0.03]], 0.06, 0, 0.005);
  K.box(black, 0.05, 0.008, 0.3, 0, 0.0655, -0.05, 0.002);                                // feed tray plate
  K.profile(poly, [[-0.07, -0.03], [0.08, -0.03], [0.08, -0.052], [-0.05, -0.052]], 0.05, 0, 0.004);
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const [z, y] of [[-0.19, 0.0], [0.04, 0.0], [0.16, 0.03]]) K.cylinder(edge, 0.0048, 0.0048, 0.0018, s * 0.0305, y + 0.02, z, 'x', 12);
      K.box(inset, 0.002, 0.02, 0.1, s * 0.0305, 0.03, -0.1, 0);                         // feed-slot / vent recess
    }
    K.box(inset, 0.002, 0.014, 0.05, 0.0305, 0.0, -0.06, 0);                              // ejection port (right, low)
  });

  // feed cover: a hinged group (origin = the hinge at its front edge), rail on top, sight and latch at the rear
  const Cv = K.group(0, 0.07, -0.2);
  Cv.profile(rec, [[0.0, 0.0], [0.0, 0.018], [0.03, 0.028], [0.3, 0.028], [0.318, 0.014], [0.318, 0.0]], 0.058, 0, 0.005);
  Cv.box(edge, 0.022, 0.008, 0.2, 0, 0.032, 0.16, 0.0008);
  Cv.box(black, 0.02, 0.02, 0.016, 0, 0.04, 0.286, 0.002);
  Cv.fine(() => {
    for (let i = 0; i < 16; i++) Cv.box(inset, 0.0226, 0.0016, 0.004, 0, 0.0362, 0.07 + i * 0.0122, 0);
    Cv.cylinder(inset, 0.004, 0.004, 0.018, 0, 0.044, 0.286, 'z', 10);
    Cv.box(edge, 0.03, 0.008, 0.01, 0, 0.002, 0.312, 0.002);
  });

  // handguard with vents, carry handle, barrel, gas tube, bipod, front sight, flash hider
  K.profile(poly, [[-0.225, 0.074], [-0.232, 0.084], [-0.44, 0.078], [-0.452, 0.056], [-0.452, 0.0], [-0.434, -0.008], [-0.23, -0.008]], 0.054, 0, 0.006);
  K.fine(() => { for (let i = 0; i < 6; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.034, 0.016, s * 0.0272, 0.036, -0.27 - i * 0.026, 0); });
  K.profile(black, [[-0.298, 0.08], [-0.308, 0.112], [-0.36, 0.122], [-0.412, 0.112], [-0.42, 0.08]], 0.014, 0, 0.003,
    [[[-0.318, 0.088], [-0.325, 0.106], [-0.36, 0.112], [-0.395, 0.106], [-0.402, 0.088]]]);
  K.box(dgray, 0.06, 0.014, 0.1, 0, 0.0845, -0.34, 0.003);                                // handle mounts / heat shield
  K.cylinder(steel, 0.0108, 0.0108, 0.18, 0, BORE, -0.54, 'z', 18);
  K.box(black, 0.03, 0.036, 0.034, 0, 0.032, -0.48, 0.004);                               // gas block
  K.cylinder(dgray, 0.0072, 0.0072, 0.16, 0, 0.0285, -0.54, 'z', 12);
  for (const s of [-1, 1]) K.box(black, 0.0068, 0.0068, 0.17, s * 0.0185, 0.016, -0.57, 0.002);   // folded bipod legs
  K.box(black, 0.044, 0.014, 0.022, 0, 0.022, -0.492, 0.003);                              // bipod hinge
  K.profile(black, [[-0.592, 0.058], [-0.598, 0.094], [-0.614, 0.098], [-0.618, 0.058]], 0.012, 0, 0.002);
  for (const s of [-1, 1]) K.box(black, 0.0032, 0.028, 0.012, s * 0.0085, 0.106, -0.606, 0.001);
  K.cylinder(edge, 0.0148, 0.0148, 0.044, 0, BORE, -0.64, 'z', 20);
  K.fine(() => { for (const z of [-0.63, -0.641, -0.652]) { K.box(inset, 0.0301, 0.0042, 0.0046, 0, BORE, z, 0); K.box(inset, 0.0042, 0.0301, 0.0046, 0, BORE, z, 0); } });
  K.cylinder(inset, 0.0072, 0.0072, 0.0016, 0, BORE, -0.6628, 'z', 14);

  // grip + big guard + trigger
  const gr = grip(K, poly, { z: 0.0, y: -0.068, a: 0.3, h: 0.104, d: 0.042, w: 0.036, heel: 0.005, ribs: rubber });
  guard(K, poly, { z0: -0.095, z1: -0.02, yTop: -0.05, yBot: -0.088, w: 0.01 });
  trigger(K, edge, -0.045, -0.052, 0.03);

  // skeletal stock with its rubber pad
  K.profile(poly, [[0.2, 0.062], [0.342, 0.06], [0.356, 0.04], [0.358, -0.07], [0.338, -0.082], [0.28, -0.05], [0.2, -0.02]], 0.04, 0, 0.005,
    [[[0.232, 0.042], [0.32, 0.04], [0.33, -0.004], [0.318, -0.052], [0.282, -0.03], [0.232, -0.0]]]);
  K.box(rubber, 0.046, 0.15, 0.012, 0, -0.005, 0.362, 0.004);
  K.fine(() => { for (let i = 0; i < 7; i++) K.box(inset, 0.0435, 0.0024, 0.0016, 0, 0.056 - i * 0.0185, 0.3685, 0); });

  // charging handle on the right (animated bolt), origin at the knob
  const B = K.group(0.0385, 0.03, -0.15);
  B.box(steel, 0.016, 0.014, 0.024, 0, 0, 0, 0.003);
  B.fine(() => B.cylinder(edge, 0.0085, 0.0085, 0.008, 0.008, 0, 0, 'x', 14));

  // ammo box + belt: the box hangs under the tray in front of the guard, the belt climbs up its left side
  const Mg = K.group(0, -0.03, -0.165);
  ammoBox(Mg, { body: olive, trim: dgray, w: 0.074, h: 0.13, d: 0.115, x: -0.014, rib: edge });
  const Bt = belt(K, P, -0.04, -0.028, -0.2);

  const dl = Math.hypot(0.25, 1);
  return {
    mag: Mg.obj, bolt: B.obj, cover: Cv.obj, belt: Bt.obj,
    muzzle: [0, BORE, -0.6632], eject: [0.034, 0.0, -0.06], fore: [0, -0.02, -0.33],
    ud: { grip: gr, magDir: [-0.25 / dl, -1 / dl, 0], magHand: [-0.045, -0.085, 0.0] },
  };
}
