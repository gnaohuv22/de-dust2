// Desert Eagle .50 AE, Mark XIX with the 6-inch barrel (0.267 m long, 0.149 m tall, 0.032 m wide). The Deagle look:
// a big polygonal FIXED barrel with the top rail and the side flutes over the front half, a short heavy slide that
// wraps the barrel's rear (only it recoils), steel frame running under the barrel, squared hooked guard, wrap-around
// rubber grip, exposed hammer, ambidextrous slide safety. Metric kit (pistols_util.js); the bore is at y = 0.053.
//
// userData: slide (the rear slide only), mag (single stack, magDir along the grip), pHammer, grip, muzzle, eject.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { slide, grip, guard, trigger, magazine, hammer, controls } from './pistols_util.js';

export const view = hasGlb('deagle') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.27, barrel: 0.152, height: 0.149 };

const BORE = 0.053, A = 0.26, GZ = 0.032, GY = -0.035, GH = 0.108;

export function build(g, hq) {
  const m = glbParts(g, 'deagle', hq);
  if (m) {
    m.hammer.userData.rest = 0;
    return {
      slide: m.slide, mag: m.mag, pHammer: m.hammer, muzzle: [0, 0.045, -0.209], eject: [0.015, 0.059, -0.032], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.042, z: 0.034, rx: -0.2, w: 0.042, h: 0.115, d: 0.0625 }, magHand: [-0.008, -0.158, 0.021], magDir: [0, -Math.cos(0.17), Math.sin(0.17)] },
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const st = P.M('#a9aeb4', 'steel'), fr = P.M('#7d8389', 'steel');

  // the slide (rear half): wraps the barrel's rear, big rear serrations, rear sight, the safety levers
  const S = slide(K, P, st, { bore: BORE, rear: 0.068, front: -0.062, top: 0.071, bot: 0.03, w: 0.0325, nose: 0.006, cham: 0.007,
    band: 0.7, serr: [8, 0], port: [-0.053, -0.014], hood: P.steel, fs: false, rs: 0.058, noCrown: true });
  for (const s of [-1, 1]) S.box(P.black, 0.004, 0.007, 0.015, s * 0.0178, 0.059, 0.052, 0.0015);   // ambi safety

  // fixed barrel: base block, tapered middle, top rail, flutes, crown, front sight
  K.profile(st, [[-0.058, 0.03], [-0.058, 0.059], [-0.2, 0.059], [-0.2, 0.034], [-0.196, 0.03]], 0.0315, 0, 0.002);
  K.profile(st, [[-0.059, 0.058], [-0.059, 0.066], [-0.199, 0.066], [-0.199, 0.058]], 0.022, 0, 0.0018);
  K.box(fr, 0.014, 0.006, 0.138, 0, 0.069, -0.129, 0.0012);                               // top rail
  K.box(P.black, 0.004, 0.009, 0.008, 0, 0.0755, -0.193, 0.001);                           // front sight
  K.fine(() => {
    for (let i = 0; i < 12; i++) K.box(P.inset, 0.0144, 0.0024, 0.0035, 0, 0.0712, -0.07 - i * 0.0108, 0);   // rail slots
    for (const s of [-1, 1]) K.box(P.inset, 0.0012, 0.0045, 0.118, s * 0.0158, 0.047, -0.13, 0);           // side flutes
    K.cylinder(P.edge, 0.0092, 0.0092, 0.002, 0, BORE, -0.2005, 'z', 24);
  });
  K.cylinder(P.inset, 0.0068, 0.0068, 0.003, 0, BORE, -0.2008, 'z', 18);

  // steel frame running under the barrel, squared hooked guard, trigger
  K.profile(fr, [[0.07, 0.031], [-0.19, 0.031], [-0.195, 0.021], [-0.188, 0.012], [-0.09, 0.01], [-0.006, 0.006], [0.014, -0.002],
    [0.04, 0.002], [0.056, 0.012], [0.068, 0.022], [0.071, 0.028]], 0.031, 0, 0.0024);
  guard(K, fr, { zF: -0.09, zB: -0.012, yT: 0.008, yB: -0.023, t: 0.0058, w: 0.013 });
  K.box(fr, 0.009, 0.006, 0.008, 0, -0.02, -0.094, 0.0015);                               // guard hook
  trigger(K, P.black, -0.046, 0.008, 0.021, 0.006);
  const gr = grip(K, P, P.rubber, { gz: GZ, gy: GY, a: A, h: GH, d: 0.058, w: 0.035, grooves: true, ribs: 0 });
  const pHammer = hammer(K, P.black, { y: 0.049, z: 0.07, rest: -0.4, h: 0.02, spur: 0.008, w: 0.009, ring: P.inset });
  controls(K, P.black, [
    [0.004, 0.006, 0.02, -0.0172, 0.024, -0.035],                                         // slide stop
    [0.004, 0.009, 0.008, -0.0175, -0.001, -0.008],                                       // mag release
    [0.004, 0.006, 0.012, -0.0172, 0.02, -0.17],                                          // barrel latch
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.034,
    w: 0.019, body: P.dgray, base: P.black, baseH: 0.009, baseF: 0.01, baseB: 0.012, baseW: 0.033 });

  return {
    slide: S.obj, mag: M.obj, pHammer,
    muzzle: [0, BORE, -0.202], eject: [0.018, 0.068, -0.033], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
