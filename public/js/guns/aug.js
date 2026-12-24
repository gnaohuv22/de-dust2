// AUG (Steyr AUG A1, 5.56): the bullpup with the olive polymer stock shell, the aluminium receiver in front of it with the
// integrated 1.5x scope standing on two posts (the carry handle), the full-hand trigger guard, the folding vertical fore
// grip under the barrel, the smoke translucent 30-round magazine behind the grip and the cocking handle on the left.
// ~0.80 m overall (butt z = +0.338, muzzle z = -0.47), real rifle 0.79 m. Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the cocking handle on the left of the receiver (side draw, it rides the bolt carrier: it
// cycles with every shot), mag = the magazine behind the grip, fore = support-hand point at the top of the fore grip,
// grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, magazine, muzzleDevice } from './rifles_util.js';

export const view = { pos: [0.205, -0.225, -0.52], rot: [0, 0, 0] };
export const dims = { overall: 0.8, barrel: 0.508 };

const BORE = 0.042;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { edge, rubber, inset, black } = P;
  const olive = P.M('#56603f', 'polymer'), rec = P.M('#2a2c2e', 'metal'), smoke = P.M('#3d423b', 'polymer');
  const glass = P.lens('#205c5a', '#0d2828');   // (8 materials: olive, rec, smoke, glass, edge, rubber, inset, black)

  // the stock shell: from the receiver back over the mag well to the butt
  K.profile(olive, [[-0.082, 0.064], [-0.082, -0.008], [-0.07, -0.022], [0.062, -0.022], [0.076, -0.028], [0.19, -0.03],
    [0.214, -0.056], [0.316, -0.072], [0.33, -0.062], [0.33, 0.05], [0.316, 0.064]], 0.064, 0, 0.009);
  K.profile(rubber, [[0.326, 0.062], [0.338, 0.058], [0.338, -0.066], [0.326, -0.074]], 0.066, 0, 0.004);
  K.box(inset, 0.002, 0.018, 0.05, 0.0322, 0.032, 0.092, 0);                                       // ejection port (right)
  K.fine(() => {
    K.box(olive, 0.066, 0.006, 0.18, 0, 0.066, 0.2, 0.002);                                         // cheek ridge
    for (const s of [-1, 1]) {
      K.box(inset, 0.002, 0.003, 0.36, s * 0.0322, 0.01, 0.13, 0.0006);                           // shell seam
      K.cylinder(edge, 0.005, 0.005, 0.002, s * 0.0323, 0.03, 0.27, 'x', 10);
    }
    K.cylinder(edge, 0.0055, 0.0055, 0.068, 0, -0.008, -0.03, 'x', 12);                            // cross-bolt safety
    K.box(edge, 0.018, 0.006, 0.02, 0, -0.07, 0.3, 0.002);                                           // sling loop
  });

  // pistol grip inside the full-hand trigger guard
  const gr = grip(K, olive, { z: 0, y: -0.065, a: 0.2, h: 0.1, d: 0.04, w: 0.032 });
  K.profile(olive, [[-0.11, -0.012], [-0.118, -0.05], [-0.104, -0.118], [-0.088, -0.13], [0.024, -0.13], [0.03, -0.118],
    [0.016, -0.112], [-0.078, -0.112], [-0.094, -0.05], [-0.09, -0.012]], 0.03, 0, 0.004);
  const t = K.box(edge, 0.006, 0.03, 0.008, 0, -0.03, -0.05, 0.0015); t.rotation.x = 0.25;   // trigger

  // aluminium receiver in front of the stock, barrel collar, cocking-handle slot (left)
  K.profile(rec, [[-0.078, 0.086], [-0.078, 0.004], [-0.2, 0.004], [-0.214, 0.02], [-0.214, 0.072], [-0.2, 0.086]], 0.05, 0, 0.004);
  K.box(inset, 0.002, 0.008, 0.11, -0.0252, 0.06, -0.135, 0);
  K.cylinder(edge, 0.019, 0.019, 0.036, 0, BORE, -0.23, 'z', 24);
  K.fine(() => { for (let i = 0; i < 4; i++) K.box(inset, 0.052, 0.002, 0.004, 0, 0.004, -0.1 - i * 0.03, 0); });

  // integrated scope: two posts on the receiver (the carry handle), the tube, objective, rubber eyepiece
  const SY = 0.13;
  K.box(rec, 0.032, 0.034, 0.03, 0, 0.098, -0.17, 0.004);
  K.box(rec, 0.032, 0.034, 0.042, 0, 0.098, 0.03, 0.004);
  K.cylinder(rec, 0.019, 0.019, 0.2, 0, SY, -0.06, 'z', 28);
  K.cylinder(rec, 0.019, 0.026, 0.045, 0, SY, -0.182, 'z', 28);
  K.cylinder(rec, 0.026, 0.026, 0.024, 0, SY, -0.216, 'z', 28);
  K.cylinder(glass, 0.022, 0.022, 0.002, 0, SY, -0.2285, 'z', 28);
  K.cylinder(rubber, 0.023, 0.02, 0.04, 0, SY, 0.06, 'z', 28);
  K.fine(() => {
    K.cylinder(inset, 0.024, 0.024, 0.002, 0, SY, -0.228, 'z', 28);
    K.cylinder(glass, 0.016, 0.016, 0.002, 0, SY, 0.0805, 'z', 24);
    K.cylinder(edge, 0.008, 0.008, 0.012, 0, SY + 0.02, -0.05, 'y', 16);                            // adjustment caps
    K.cylinder(edge, 0.008, 0.008, 0.012, 0.02, SY, -0.05, 'x', 16);
    K.box(black, 0.004, 0.012, 0.004, 0, SY + 0.026, -0.01, 0);                                      // emergency sight
  });

  // barrel, gas cylinder, slotted flash hider
  K.cylinder(black, 0.0118, 0.0105, 0.22, 0, BORE, -0.32, 'z', 20);
  K.cylinder(rec, 0.008, 0.008, 0.05, 0, BORE + 0.018, -0.27, 'z', 14);
  muzzleDevice(K, P, { y: BORE, z0: -0.425, len: 0.045, r: 0.013, mat: black, kind: 'cage' });

  // folding vertical fore grip on its hinge under the barrel
  K.box(rec, 0.024, 0.02, 0.034, 0, 0.022, -0.26, 0.004);
  K.profile(olive, [[-0.276, 0.014], [-0.244, 0.014], [-0.234, -0.064], [-0.244, -0.076], [-0.28, -0.076], [-0.288, -0.064]], 0.028, 0, 0.005);
  K.fine(() => { for (let i = 0; i < 4; i++) K.box(rubber, 0.03, 0.004, 0.006, 0, -0.012 - i * 0.016, -0.248 + i * 0.002, 0.001); });

  // cocking handle on the left: the animated `bolt`
  const B = K.group(-0.032, 0.06, -0.15);
  B.box(edge, 0.016, 0.012, 0.022, -0.004, 0, 0, 0.003);
  B.fine(() => B.box(black, 0.004, 0.016, 0.008, -0.011, 0, 0.004, 0.001));

  // translucent smoke 30-round magazine behind the grip
  const Mg = K.group(0, -0.024, 0.114);
  magazine(Mg, { h: 0.148, w: 0.028, d: 0.058, a: 0.1, bend: -0.025, body: smoke, plate: black });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.471], eject: [0.034, 0.032, 0.092], fore: [0, 0.0, -0.256],
    ud: { grip: gr, magHand: [-0.01, -0.05, -0.004] },
  };
}
