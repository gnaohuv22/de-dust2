// Galil AR (IMI Galil ARM / AR, 5.56): a Kalashnikov-pattern milled receiver with the rolled dust cover and the flip
// rear sight at its back, black ribbed polymer handguard over the gas tube, tall front sight tower on the gas block,
// slotted flash hider, the Galil's charging handle bent UP on the right of the carrier, the folding tubular skeleton
// stock and the curved 35-round steel magazine. ~0.96 m overall (butt z = +0.28, muzzle z = -0.69), like the real rifle
// with the stock out (0.98 m). Metric kit, origin at the pistol grip (see GUN_STYLE.md).
//
// userData contract: bolt = the bolt carrier with its upturned charging handle (origin at the knob: the draw and the
// empty reload pull it, every shot cycles it), mag = the curved magazine, fore = support-hand point on the handguard,
// grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, magazine, muzzleDevice, rod } from './rifles_util.js';

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 0.97, barrel: 0.39 };

const BORE = 0.05;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const rec = P.M('#2e3033', 'metal');

  // milled receiver, rolled dust cover, rear trunnion, flip rear sight
  K.profile(rec, [[0.075, 0.078], [0.075, 0.012], [0.05, 0.0], [-0.02, -0.008], [-0.235, -0.008], [-0.26, 0.004], [-0.272, 0.03], [-0.272, 0.078]], 0.05, 0, 0.003);
  K.profile(dgray, [[0.072, 0.078], [0.068, 0.088], [0.055, 0.095], [-0.232, 0.095], [-0.248, 0.087], [-0.25, 0.078]], 0.046, 0, 0.0045);
  K.box(black, 0.026, 0.016, 0.026, 0, 0.1, 0.058, 0.003);
  K.fine(() => {
    for (const s of [-1, 1]) K.box(black, 0.004, 0.012, 0.016, s * 0.009, 0.112, 0.058, 0.001);   // sight ears
    K.box(edge, 0.006, 0.01, 0.012, 0, 0.11, 0.058, 0.001);
    for (const s of [-1, 1]) {
      for (const [z, y] of [[-0.215, 0.02], [-0.19, 0.003], [0.035, 0.01], [0.06, 0.04]]) K.cylinder(edge, 0.0035, 0.0035, 0.002, s * 0.0252, y, z, 'x', 10);   // rivets
      K.box(dgray, 0.002, 0.018, 0.03, s * 0.0252, 0.012, -0.16, 0.0006);       // mag-well dimples
    }
    K.box(edge, 0.003, 0.016, 0.004, 0, 0.086, 0.078, 0.001);                       // dust cover latch
  });
  // ejection port (right) and the selector lever riding along the right of the receiver
  K.box(inset, 0.002, 0.024, 0.085, 0.0252, 0.058, -0.105, 0);
  K.profile(edge, [[0.058, 0.028], [0.066, 0.04], [-0.06, 0.056], [-0.07, 0.05], [-0.06, 0.046]], 0.003, 0.0265, 0.001);

  // bolt carrier + the upturned charging handle on the right: the animated `bolt` (origin = the knob)
  const B = K.group(0.04, 0.09, -0.1);                                            // (over the front of the mag well, like the AK)
  B.box(edge, 0.006, 0.026, 0.1, -0.016, -0.032, -0.005, 0.0015);                 // carrier face in the port
  rod(B, steel, [[-0.016, -0.03, 0.0], [-0.006, -0.03, 0.0], [0.0, -0.022, 0.0], [0.0, -0.006, 0.0]], 0.0034);
  B.ellipsoid(graphite, [0.0, 0.0, 0.0], [0.0062, 0.009, 0.0062]);

  // pistol grip, trigger guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.3, h: 0.1, d: 0.04, w: 0.032, ribs: rubber });
  guard(K, rec, { z0: -0.085, z1: -0.018, yTop: -0.006, yBot: -0.042 });
  trigger(K, edge, -0.05, -0.008, 0.024);

  // ribbed black handguard (lower) and the gas-tube cover (upper), retaining band
  K.profile(graphite, [[-0.272, 0.062], [-0.272, 0.004], [-0.284, -0.012], [-0.478, -0.012], [-0.49, 0.0], [-0.49, 0.062]], 0.058, 0, 0.006);
  K.profile(graphite, [[-0.278, 0.062], [-0.282, 0.08], [-0.292, 0.09], [-0.468, 0.09], [-0.478, 0.08], [-0.478, 0.062]], 0.042, 0, 0.005);
  K.fine(() => {
    for (let i = 0; i < 7; i++) {
      const z = -0.302 - i * 0.025;
      for (const s of [-1, 1]) K.box(inset, 0.002, 0.034, 0.008, s * 0.0291, 0.028, z, 0.0008);   // vent slots
      K.box(rubber, 0.044, 0.004, 0.012, 0, -0.0125, z - 0.004, 0.001);                          // finger ribs underneath
    }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.008, 0.016, s * 0.0212, 0.078, -0.31 - i * 0.034, 0.0006);
  });
  K.box(rec, 0.062, 0.104, 0.012, 0, 0.038, -0.494, 0.003);

  // gas tube, gas block, front sight tower (hooded post), barrel, slotted flash hider
  K.cylinder(rec, 0.0075, 0.0075, 0.05, 0, 0.078, -0.52, 'z', 14);
  K.box(rec, 0.026, 0.05, 0.042, 0, 0.066, -0.545, 0.004);
  K.profile(black, [[-0.566, 0.084], [-0.566, 0.122], [-0.556, 0.134], [-0.536, 0.134], [-0.526, 0.122], [-0.526, 0.084]], 0.024, 0, 0.002,
    [[[-0.56, 0.104], [-0.56, 0.126], [-0.532, 0.126], [-0.532, 0.104]]]);
  K.fine(() => K.box(edge, 0.003, 0.02, 0.004, 0, 0.112, -0.546, 0));
  K.cylinder(black, 0.0098, 0.0092, 0.38, 0, BORE, -0.455, 'z', 20);
  muzzleDevice(K, P, { y: BORE, z0: -0.64, len: 0.05, r: 0.0125, mat: black, kind: 'cage' });

  // folding tubular skeleton stock (hinge block on the receiver), rubber butt pad
  K.box(rec, 0.048, 0.072, 0.02, 0, 0.04, 0.084, 0.004);
  K.profile(graphite, [[0.09, 0.074], [0.26, 0.067], [0.272, 0.058], [0.272, -0.07], [0.26, -0.08], [0.09, 0.006]], 0.022, 0, 0.006,
    [[[0.112, 0.06], [0.252, 0.054], [0.254, -0.056], [0.112, 0.022]]]);
  K.box(rubber, 0.042, 0.156, 0.018, 0, -0.006, 0.278, 0.006);
  K.fine(() => {
    for (const s of [-1, 1]) K.cylinder(edge, 0.006, 0.006, 0.004, s * 0.025, 0.04, 0.084, 'x', 12);   // hinge pin heads
    for (let i = 0; i < 6; i++) K.box(inset, 0.044, 0.003, 0.004, 0, -0.06 + i * 0.022, 0.288, 0);       // butt pad ribs
  });

  // curved 35-round steel magazine
  const Mg = K.group(0, 0.0, -0.15);
  magazine(Mg, { h: 0.2, w: 0.028, d: 0.058, dEnd: 0.06, a: 0.14, bend: -0.06, body: dgray, plate: black, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.692], eject: [0.03, 0.06, -0.1], fore: [0, 0.01, -0.39],
    ud: { grip: gr, magHand: [-0.01, -0.05, -0.012] },
  };
}
