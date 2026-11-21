// SCAR-20 (FN SCAR 20S / SCAR-H PR, 7.62): the tan monolithic aluminium upper with the full-length top rail and the short
// side / bottom rails at the front, the black polymer lower with the flared mag well, the reciprocating charging handle
// on the left, the folding tan stock with the cheek riser, the long free-floated barrel with a two-port brake, the
// scope on the rail and the 20-round steel magazine. ~1.07 m overall (butt z = +0.303, muzzle z = -0.77).
// Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the charging handle on the left of the upper (side draw; it rides the bolt carrier, so it
// cycles with the shots and stays back when the mag runs dry: boltrel + lock), semi = true, mag = the straight
// magazine, fore = support-hand point under the front of the upper, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, sideRail, magazine, scope, muzzleDevice } from './rifles_util.js';

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 1.07, barrel: 0.51 };

const BORE = 0.055;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black } = P;
  const tan = P.M('#8b7d5c', 'paint'), tan2 = P.M('#6f6449', 'polymer');

  // monolithic upper: receiver at the back, the long rail fore-end in front, top rail along all of it
  K.profile(tan, [[0.085, 0.03], [0.085, 0.092], [0.072, 0.098], [-0.36, 0.098], [-0.372, 0.09], [-0.372, 0.012], [-0.36, 0.0],
    [-0.172, 0.0], [-0.162, 0.03]], 0.056, 0, 0.004);
  rail(K, P, -0.372, 0.085, 0.102, 0.021, 0.008);
  for (const s of [-1, 1]) sideRail(K, P, -0.36, -0.2, 0.05, s * 0.0315);
  K.box(edge, 0.021, 0.007, 0.14, 0, -0.003, -0.28, 0.0008);                                        // bottom rail
  K.box(inset, 0.002, 0.022, 0.06, 0.0282, 0.06, -0.06, 0);                                         // ejection port
  K.box(inset, 0.002, 0.008, 0.17, -0.0282, 0.075, -0.15, 0);                                       // charging-handle slot (left)
  K.fine(() => {
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.014, 0.022, s * 0.0281, 0.074, -0.23 - i * 0.03, 0.002);   // lightening cuts
    for (const s of [-1, 1]) K.cylinder(edge, 0.004, 0.004, 0.002, s * 0.0282, 0.04, 0.05, 'x', 10);
    // folding sights on the rail
    K.box(black, 0.018, 0.012, 0.014, 0, 0.112, -0.355, 0.002);
    K.box(black, 0.02, 0.012, 0.018, 0, 0.112, 0.07, 0.002);
  });

  // black polymer lower with the flared mag well
  K.profile(graphite, [[0.078, 0.032], [0.08, 0.0], [0.062, -0.012], [-0.02, -0.016], [-0.162, -0.016], [-0.168, -0.004], [-0.165, 0.032]], 0.052, 0, 0.004);
  K.fine(() => {
    for (const s of [-1, 1]) K.box(edge, 0.003, 0.012, 0.01, s * 0.0262, 0.012, 0.0, 0.001);       // ambi selector
    K.box(edge, 0.004, 0.012, 0.014, 0, -0.022, -0.09, 0.001);                                       // mag release
  });

  // grip, guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.3, h: 0.1, d: 0.042, w: 0.032, ribs: rubber });
  guard(K, graphite, { z0: -0.074, z1: -0.016, yTop: -0.014, yBot: -0.048 });
  trigger(K, edge, -0.042, -0.016, 0.024);

  // free-floated barrel and the two-port muzzle brake
  K.cylinder(black, 0.011, 0.0102, 0.36, 0, BORE, -0.545, 'z', 22);
  muzzleDevice(K, P, { y: BORE, z0: -0.715, len: 0.056, r: 0.0145, mat: black, kind: 'brake', ports: 2 });

  // scope on the top rail
  scope(K, P, { y: 0.142, z: -0.09, L: 0.32, r: 0.0145, rObj: 0.025, rEye: 0.019, mounts: [-0.15, -0.03], base: 0.106, body: black });

  // folding stock: hinge block, the tan stock with its cheek riser, butt pad
  K.box(graphite, 0.05, 0.08, 0.022, 0, 0.055, 0.094, 0.004);
  K.profile(tan2, [[0.1, 0.09], [0.272, 0.09], [0.286, 0.08], [0.29, -0.078], [0.278, -0.09], [0.236, -0.082], [0.16, -0.022], [0.1, 0.012]], 0.044, 0, 0.006,
    [[[0.168, 0.066], [0.248, 0.066], [0.252, -0.052], [0.214, -0.054], [0.168, -0.008]]]);
  K.profile(black, [[0.124, 0.09], [0.134, 0.11], [0.248, 0.11], [0.26, 0.09]], 0.034, 0, 0.004);
  K.box(rubber, 0.046, 0.168, 0.016, 0, 0.004, 0.296, 0.006);
  K.fine(() => {
    for (const s of [-1, 1]) K.cylinder(edge, 0.006, 0.006, 0.003, s * 0.026, 0.055, 0.094, 'x', 12);
    for (let i = 0; i < 6; i++) K.box(inset, 0.048, 0.003, 0.004, 0, -0.06 + i * 0.024, 0.304, 0);
  });

  // charging handle on the left: the animated `bolt`
  const B = K.group(-0.036, 0.075, -0.2);
  B.box(steel, 0.02, 0.012, 0.014, -0.004, 0, 0, 0.003);
  B.fine(() => B.box(edge, 0.006, 0.016, 0.018, -0.014, 0, 0, 0.002));

  // 20-round steel magazine
  const Mg = K.group(0, -0.012, -0.112);
  magazine(Mg, { h: 0.14, w: 0.03, d: 0.07, a: 0.04, body: black, plate: graphite, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.772], eject: [0.032, 0.062, -0.06], fore: [0, 0.018, -0.3],
    ud: { grip: gr, magHand: [-0.01, -0.045, -0.006] }, semi: true,
  };
}
