// SSG 08 (Steyr SSG 08, .308): the light bolt-action scout. Aluminium chassis with a vented fore-end the free-floating
// fluted barrel rides above, round steel action with a picatinny rail, a long scope on two rings, the 10-round box
// magazine, the skeleton folding stock with an adjustable cheek riser, and a two-port muzzle brake.
// ~1.13 m overall (butt z = +0.3, muzzle z = -0.84), barrel 0.6 m. Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the bolt with its swept-down handle and knob (pivots about the bore: the view model lifts
// it by rotation.z and pulls it back along z, the hand rides the knob), mag = the box magazine, fore = support-hand
// point under the fore-end, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, rail, magazine, scope, muzzleDevice, rod } from './rifles_util.js';

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 1.13, barrel: 0.6 };

const BORE = 0.05;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;

  // chassis: bedding block under the action and the long fore-end (the barrel floats above it)
  K.profile(graphite, [[0.07, 0.036], [0.07, -0.004], [0.046, -0.018], [-0.1, -0.02], [-0.13, -0.012], [-0.39, -0.012],
    [-0.402, -0.002], [-0.402, 0.03], [-0.39, 0.036]], 0.05, 0, 0.005);
  K.fine(() => {
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.box(inset, 0.002, 0.022, 0.022, s * 0.0251, 0.012, -0.16 - i * 0.033, 0.002);   // vents
    for (const s of [-1, 1]) K.box(dgray, 0.002, 0.003, 0.5, s * 0.0251, 0.03, -0.14, 0.0006);   // chamfer line
    K.box(edge, 0.016, 0.006, 0.02, 0, -0.016, -0.36, 0.002);                                  // sling stud
  });

  // round action, recoil lug ring, rail, ejection port, bolt shroud slot
  K.cylinder(dgray, 0.017, 0.017, 0.22, 0, BORE, -0.06, 'z', 28);
  K.cylinder(edge, 0.0185, 0.0185, 0.014, 0, BORE, -0.168, 'z', 28);
  rail(K, P, -0.165, 0.045, 0.068, 0.02, 0.008);
  K.box(inset, 0.003, 0.014, 0.05, 0.0162, BORE + 0.004, -0.02, 0);
  K.fine(() => { for (const z of [-0.14, 0.02]) for (const s of [-1, 1]) K.cylinder(edge, 0.003, 0.003, 0.003, s * 0.017, BORE - 0.005, z, 'x', 10); });

  // free-floating fluted barrel and the muzzle brake
  K.cylinder(black, 0.0108, 0.0085, 0.62, 0, BORE, -0.48, 'z', 22);
  K.fine(() => {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, r = 0.0094;
      const f = K.box(inset, 0.002, 0.0028, 0.34, Math.cos(a) * r, BORE + Math.sin(a) * r, -0.5, 0);
      f.rotation.z = a;
    }
  });
  muzzleDevice(K, P, { y: BORE, z0: -0.785, len: 0.055, r: 0.0135, mat: black, kind: 'brake', ports: 2 });

  // the scope
  scope(K, P, { y: 0.104, z: -0.07, L: 0.33, r: 0.0145, rObj: 0.025, rEye: 0.0195, mounts: [-0.135, 0.005], base: 0.072, body: black });

  // grip, guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.3, h: 0.1, d: 0.042, w: 0.032, ribs: rubber });
  guard(K, black, { z0: -0.076, z1: -0.014, yTop: -0.014, yBot: -0.046 });
  trigger(K, edge, -0.042, -0.014, 0.022);

  // skeleton stock with the adjustable cheek riser on two posts, butt pad
  K.profile(graphite, [[0.064, 0.036], [0.27, 0.036], [0.284, 0.026], [0.284, -0.086], [0.27, -0.096], [0.22, -0.092], [0.07, -0.012]], 0.034, 0, 0.005,
    [[[0.11, 0.018], [0.255, 0.018], [0.256, -0.072], [0.222, -0.074], [0.11, -0.006]]]);
  K.profile(graphite, [[0.118, 0.052], [0.13, 0.072], [0.25, 0.072], [0.262, 0.052]], 0.03, 0, 0.004);
  for (const z of [0.15, 0.23]) K.cylinder(edge, 0.0045, 0.0045, 0.018, 0, 0.044, z, 'y', 12);
  K.box(rubber, 0.038, 0.136, 0.016, 0, -0.03, 0.292, 0.005);
  K.fine(() => { for (let i = 0; i < 5; i++) K.box(inset, 0.04, 0.003, 0.004, 0, -0.08 + i * 0.026, 0.3, 0); });

  // bolt: pivots about the bore (rotation.z lifts the handle), slides back along z; origin on the bore at the shroud
  const B = K.group(0, BORE, 0.06);
  B.cylinder(edge, 0.0145, 0.0145, 0.07, 0, 0, -0.01, 'z', 24);
  B.cylinder(black, 0.012, 0.0145, 0.02, 0, 0, 0.034, 'z', 24);                                 // shroud
  rod(B, steel, [[0.012, 0, 0.012], [0.03, -0.004, 0.014], [0.044, -0.012, 0.017], [0.05, -0.02, 0.019]], 0.0034);
  B.ellipsoid(black, [0.052, -0.023, 0.02], [0.0095, 0.0095, 0.011]);

  // 10-round box magazine flush with the chassis
  const Mg = K.group(0, -0.014, -0.09);
  magazine(Mg, { h: 0.058, w: 0.03, d: 0.066, a: 0.0, body: black, plate: edge, plateH: 0.01 });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.841], eject: [0.03, 0.06, -0.02], fore: [0, 0.0, -0.3],
    ud: { grip: gr, magHand: [-0.01, -0.035, 0] },
  };
}
