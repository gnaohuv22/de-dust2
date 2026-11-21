// G3SG/1 (H&K G3SG/1, 7.62): the roller-delayed marksman G3. Stamped steel receiver with its rolled top, the cocking
// tube over the barrel with the cocking handle at its front-left, the wide ventilated polymer handguard, the hooded
// front sight, slotted flash hider, the H&K claw mount and scope over the receiver, the drum rear sight, the polymer
// trigger group, the stock with the adjustable cheek piece and the 20-round steel magazine.
// ~1.03 m overall (butt z = +0.288, muzzle z = -0.75). Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the cocking handle on the left of the cocking tube (hk draw / reload: locked up, slapped
// down), semi = true (ejects on every shot), mag = the straight magazine, fore = support-hand point under the
// handguard, grip = right-hand block.
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, magazine, scope, muzzleDevice } from './rifles_util.js';

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 1.03, barrel: 0.65 };

const BORE = 0.05;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, rubber, inset, black, dgray } = P;
  const rec = P.M('#232427', 'metal');

  // stamped receiver with the rolled top, magwell block, polymer trigger group
  K.profile(rec, [[0.08, 0.085], [0.08, 0.005], [0.06, -0.006], [-0.222, -0.006], [-0.232, 0.01], [-0.232, 0.085]], 0.05, 0, 0.003);
  K.profile(rec, [[0.078, 0.085], [0.068, 0.096], [-0.222, 0.096], [-0.23, 0.085]], 0.04, 0, 0.004);
  K.profile(rec, [[-0.088, 0.004], [-0.09, -0.026], [-0.184, -0.026], [-0.19, 0.004]], 0.048, 0, 0.003);
  K.profile(graphite, [[0.07, 0.006], [0.074, -0.02], [0.04, -0.03], [-0.03, -0.03], [-0.082, -0.014], [-0.086, 0.006]], 0.046, 0, 0.004);
  K.box(inset, 0.002, 0.022, 0.06, 0.0252, 0.058, -0.08, 0);                                        // ejection port
  K.fine(() => {
    for (const s of [-1, 1]) {
      K.box(dgray, 0.002, 0.012, 0.25, s * 0.0252, 0.068, -0.08, 0.0006);                          // stiffening bead
      for (const z of [-0.07, 0.04]) K.cylinder(edge, 0.0042, 0.0042, 0.002, s * 0.0242, 0.0, z, 'x', 10);   // push pins
    }
    K.box(edge, 0.003, 0.012, 0.01, -0.0242, 0.0, -0.01, 0.001);                                     // selector
    K.box(edge, 0.004, 0.01, 0.016, 0, -0.03, -0.098, 0.001);                                        // paddle mag release
  });

  // drum rear sight on the receiver top
  K.cylinder(rec, 0.012, 0.012, 0.024, 0, 0.11, 0.058, 'x', 18);
  K.box(rec, 0.02, 0.014, 0.022, 0, 0.1, 0.058, 0.002);
  K.fine(() => K.cylinder(edge, 0.0075, 0.0075, 0.026, 0, 0.11, 0.058, 'x', 12));

  // cocking tube over the barrel, its slot and the hooded front sight at the end of it
  K.cylinder(rec, 0.0125, 0.0125, 0.27, 0, 0.078, -0.36, 'z', 20);
  K.box(inset, 0.002, 0.008, 0.11, -0.0126, 0.078, -0.3, 0);
  K.box(rec, 0.026, 0.044, 0.03, 0, 0.068, -0.49, 0.004);
  K.profile(black, [[-0.506, 0.084], [-0.506, 0.118], [-0.497, 0.128], [-0.483, 0.128], [-0.474, 0.118], [-0.474, 0.084]], 0.024, 0, 0.002,
    [[[-0.5, 0.1], [-0.5, 0.12], [-0.48, 0.12], [-0.48, 0.1]]]);
  K.fine(() => K.box(edge, 0.003, 0.016, 0.004, 0, 0.108, -0.49, 0));

  // the wide ventilated handguard
  K.profile(graphite, [[-0.232, 0.068], [-0.232, 0.002], [-0.244, -0.016], [-0.436, -0.016], [-0.448, 0.0], [-0.448, 0.068]], 0.06, 0, 0.007);
  K.fine(() => {
    for (let i = 0; i < 7; i++) {
      const z = -0.262 - i * 0.026;
      for (const s of [-1, 1]) K.box(inset, 0.002, 0.026, 0.012, s * 0.0301, 0.03, z, 0.002);
      K.box(inset, 0.012, 0.002, 0.014, 0, -0.0161, z, 0.001);
    }
  });

  // barrel and slotted flash hider
  K.cylinder(black, 0.0105, 0.0095, 0.48, 0, BORE, -0.46, 'z', 20);
  muzzleDevice(K, P, { y: BORE, z0: -0.7, len: 0.05, r: 0.0128, mat: black, kind: 'brake', ports: 2 });

  // claw mount and scope
  K.box(rec, 0.034, 0.02, 0.15, 0, 0.104, -0.08, 0.003);
  K.fine(() => { for (const z of [-0.145, -0.015]) K.box(edge, 0.04, 0.008, 0.014, 0, 0.098, z, 0.001); });
  scope(K, P, { y: 0.142, z: -0.085, L: 0.31, r: 0.0145, rObj: 0.025, rEye: 0.019, mounts: [-0.135, -0.025], base: 0.114, body: black });

  // grip, guard, trigger
  const gr = grip(K, graphite, { z: 0, y: -0.065, a: 0.3, h: 0.1, d: 0.042, w: 0.034, ribs: rubber });
  guard(K, graphite, { z0: -0.07, z1: -0.016, yTop: -0.02, yBot: -0.05 });
  trigger(K, edge, -0.04, -0.022, 0.024);

  // stock with the adjustable cheek piece on two posts, butt pad
  K.profile(graphite, [[0.078, 0.082], [0.1, 0.084], [0.268, 0.062], [0.28, 0.05], [0.278, -0.086], [0.264, -0.096], [0.23, -0.086],
    [0.1, -0.02], [0.078, -0.004]], 0.044, 0, 0.006);
  K.profile(graphite, [[0.12, 0.092], [0.13, 0.112], [0.24, 0.104], [0.25, 0.08]], 0.034, 0, 0.004);
  for (const z of [0.15, 0.22]) K.cylinder(edge, 0.004, 0.004, 0.02, 0, 0.088, z, 'y', 12);
  K.box(rubber, 0.046, 0.15, 0.016, 0, -0.016, 0.286, 0.006);
  K.fine(() => {
    for (const s of [-1, 1]) K.cylinder(edge, 0.006, 0.006, 0.003, s * 0.0222, 0.02, 0.2, 'x', 12);
    K.cylinder(steel, 0.006, 0.006, 0.05, 0.026, -0.03, 0.27, 'y', 10);                           // butt adjuster
  });

  // cocking handle on the front-left of the tube: the animated `bolt`
  const B = K.group(-0.026, 0.078, -0.27);
  B.box(steel, 0.02, 0.01, 0.01, 0.006, 0, 0, 0.002).rotation.y = -0.35;
  B.fine(() => B.box(edge, 0.006, 0.012, 0.012, -0.004, 0, -0.003, 0.002));

  // 20-round steel magazine
  const Mg = K.group(0, -0.018, -0.137);
  magazine(Mg, { h: 0.14, w: 0.028, d: 0.064, a: 0.05, bend: -0.014, body: dgray, plate: black, rib: edge });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.751], eject: [0.03, 0.06, -0.08], fore: [0, 0.012, -0.34],
    ud: { grip: gr, magHand: [-0.01, -0.045, -0.006] }, semi: true,
  };
}
