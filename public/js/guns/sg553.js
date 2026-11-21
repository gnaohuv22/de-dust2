// SG 553 (SIG SG 550-series, 5.56): stamped steel receiver with the top rail, black polymer lower and handguard, the
// gas-piston tube running over the barrel, hooded front sight, A2-style flash hider, a compact scope on the rail, the
// side-folding skeleton stock and the translucent amber 30-round SIG magazine with its clip studs. ~0.89 m overall
// (butt z = +0.275, muzzle z = -0.62). Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the bolt carrier with its round charging knob on the right (origin at the knob: the draw
// and the empty reload pull it, every shot cycles it), mag = the curved polymer magazine, fore = support-hand point on
// the handguard, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine, scope, muzzleDevice } from './rifles_util.js';

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 0.9, barrel: 0.36 };

const BORE = 0.05;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black } = P;
  const rec = P.M('#2b2c2e', 'metal'), amber = P.M('#8c5a24', 'polymer');

  // stamped receiver with a rounded top, polymer lower / trigger housing, top rail
  K.profile(rec, [[0.075, 0.08], [0.075, 0.0], [0.06, -0.008], [-0.215, -0.008], [-0.225, 0.01], [-0.225, 0.08]], 0.05, 0, 0.003);
  K.profile(rec, [[0.072, 0.08], [0.06, 0.092], [-0.218, 0.092], [-0.225, 0.08]], 0.044, 0, 0.004);
  K.profile(graphite, [[0.068, 0.004], [0.072, -0.02], [0.03, -0.026], [-0.03, -0.024], [-0.1, -0.018], [-0.104, 0.004]], 0.048, 0, 0.004);
  rail(K, P, -0.2, 0.066, 0.096);
  K.box(inset, 0.002, 0.022, 0.07, 0.0252, 0.052, -0.075, 0);                                        // ejection port
  K.box(inset, 0.002, 0.008, 0.1, 0.0252, 0.07, -0.07, 0);                                           // knob slot
  K.fine(() => {
    for (const s of [-1, 1]) {
      for (const [z, y] of [[0.05, 0.03], [-0.19, 0.03], [-0.04, -0.012]]) K.cylinder(edge, 0.004, 0.004, 0.002, s * 0.0252, y, z, 'x', 10);
      K.box(black, 0.002, 0.004, 0.24, s * 0.0252, 0.012, -0.075, 0.0006);                          // stamping bead
    }
    K.profile(edge, [[0.04, -0.004], [0.048, 0.008], [0.0, 0.016], [-0.004, 0.008]], 0.003, -0.025, 0.001);   // selector (left)
  });

  // bolt carrier with the charging knob on the right: the animated `bolt` (origin at the knob)
  const B = K.group(0.04, 0.07, -0.105);
  B.box(edge, 0.006, 0.02, 0.07, -0.016, -0.016, 0.03, 0.0015);
  B.box(steel, 0.016, 0.01, 0.012, -0.008, 0, 0, 0.002);
  B.ellipsoid(graphite, [0.002, 0, 0], [0.0075, 0.0085, 0.0085]);

  // pistol grip, guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.3, h: 0.1, d: 0.04, w: 0.032, ribs: rubber });
  guard(K, graphite, { z0: -0.084, z1: -0.02, yTop: -0.008, yBot: -0.044 });
  trigger(K, edge, -0.05, -0.01, 0.024);

  // ribbed polymer handguard, the gas piston tube on top, gas block + hooded front sight, barrel, flash hider
  K.profile(graphite, [[-0.225, 0.072], [-0.225, 0.006], [-0.236, -0.01], [-0.414, -0.01], [-0.426, 0.004], [-0.426, 0.072]], 0.058, 0, 0.006);
  K.fine(() => {
    for (let i = 0; i < 6; i++) {
      const z = -0.258 - i * 0.028;
      for (const s of [-1, 1]) K.box(inset, 0.002, 0.03, 0.01, s * 0.0291, 0.036, z, 0.0008);
      K.box(rubber, 0.046, 0.004, 0.012, 0, -0.0105, z, 0.001);
    }
  });
  K.cylinder(rec, 0.0115, 0.0115, 0.24, 0, 0.08, -0.34, 'z', 18);
  K.box(rec, 0.028, 0.05, 0.04, 0, 0.068, -0.468, 0.004);
  K.profile(black, [[-0.486, 0.09], [-0.486, 0.122], [-0.476, 0.132], [-0.46, 0.132], [-0.45, 0.122], [-0.45, 0.09]], 0.024, 0, 0.002,
    [[[-0.48, 0.104], [-0.48, 0.124], [-0.456, 0.124], [-0.456, 0.104]]]);
  K.fine(() => K.box(edge, 0.003, 0.018, 0.004, 0, 0.112, -0.468, 0));
  K.cylinder(black, 0.0098, 0.0092, 0.36, 0, BORE, -0.4, 'z', 20);
  muzzleDevice(K, P, { y: BORE, z0: -0.57, len: 0.05, r: 0.0125, mat: black, kind: 'cage' });

  // compact scope on the rail
  scope(K, P, { y: 0.128, z: -0.055, L: 0.175, r: 0.0135, rObj: 0.02, rEye: 0.018, mounts: [-0.115, 0.005], base: 0.1, body: black });

  // side-folding skeleton stock with the hinge on the receiver, butt pad
  K.box(rec, 0.05, 0.07, 0.02, 0, 0.044, 0.083, 0.004);
  K.profile(graphite, [[0.09, 0.078], [0.258, 0.07], [0.27, 0.058], [0.27, -0.07], [0.258, -0.08], [0.2, -0.07], [0.09, 0.006]], 0.03, 0, 0.006,
    [[[0.112, 0.062], [0.246, 0.056], [0.25, -0.055], [0.2, -0.05], [0.112, 0.02]]]);
  K.box(rubber, 0.034, 0.152, 0.014, 0, -0.004, 0.272, 0.005);
  K.fine(() => { for (const s of [-1, 1]) K.cylinder(edge, 0.006, 0.006, 0.004, s * 0.026, 0.044, 0.083, 'x', 12); });

  // translucent amber 30-round magazine with the clip studs on the sides
  const Mg = K.group(0, -0.004, -0.152);
  magazine(Mg, { h: 0.18, w: 0.03, d: 0.058, dEnd: 0.06, a: 0.12, bend: -0.05, body: amber, plate: graphite });
  Mg.fine(() => {
    for (const s of [-1, 1]) for (const y of [-0.035, -0.09]) Mg.box(graphite, 0.004, 0.012, 0.012, s * 0.016, y, 0.012 + y * 0.12, 0.0015);
  });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.622], eject: [0.03, 0.055, -0.075], fore: [0, 0.012, -0.33],
    ud: { grip: gr, magHand: [-0.01, -0.05, -0.012] },
  };
}
