// P2000: H&K compact 9 mm (0.173 m long, 0.13 m tall). Flat-sided slide with the H&K angled nose, polymer frame with a
// short rail, rounded trigger guard, interchangeable back strap, bobbed hammer, decocking button behind the slide stop.
// Metric kit (pistols_util.js): origin at the grip, bore at y = 0.045.
//
// userData: slide, mag (magDir along the grip), pHammer, grip, muzzle, eject.
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, hammer, rail, controls } from './pistols_util.js';

export const view = { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.176, slide: 0.17, height: 0.13 };

const A = 0.3, GZ = 0.025, GY = -0.027, GH = 0.094;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#26272a', 'metal'), poly = P.M('#232427', 'polymer'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.05, front: -0.122, top: 0.059, bot: 0.028, w: 0.0295, nose: 0.016, cham: 0.0055, band: 0.76,
    serr: [8, 0], port: [-0.04, -0.004], hood: P.edge, fs: -0.113, rs: 0.042, dots });
  S.fine(() => S.box(P.edge, 0.0016, 0.004, 0.012, 0.0148, 0.052, -0.012, 0.0005));      // extractor

  K.profile(poly, [[0.055, 0.029], [-0.11, 0.029], [-0.113, 0.013], [-0.107, 0.008], [-0.077, 0.008], [-0.006, 0.005],
    [0.012, -0.001], [0.035, 0.003], [0.049, 0.012], [0.057, 0.021], [0.057, 0.027]], 0.028, 0, 0.0022);
  rail(K, P, poly, -0.081, -0.11, 0.0058, 0.02);
  guard(K, poly, { zF: -0.081, zB: -0.01, yT: 0.007, yB: -0.018, t: 0.005, w: 0.012, round: true });
  trigger(K, P.black, -0.042, 0.006, 0.019);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.049, w: 0.031, ribs: 8, heel: 0.005 });
  // back-strap insert (a separate part on the real gun): a slim darker band down the rear of the grip
  K.fine(() => {
    const c = Math.cos(A), s = Math.sin(A);
    K.box(P.black, 0.026, GH * 0.8, 0.004, 0, GY + 0.026 * s - 0.004 * c, GZ + 0.026 * c + 0.004 * s, 0.0015).rotation.x = -A;
  });
  const pHammer = hammer(K, P.black, { y: 0.041, z: 0.055, rest: 0.4, h: 0.014, spur: 0.002, w: 0.0085, ring: P.inset });
  controls(K, P.black, [
    [0.0035, 0.005, 0.017, -0.015, 0.024, -0.028],                                        // slide stop
    [0.0035, 0.005, 0.005, -0.015, 0.024, 0.03],                                          // decocking button
    [0.012, 0.003, 0.008, 0, -0.017, -0.006],                                             // paddle mag release
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.031,
    w: 0.022, body: P.dgray, base: poly, baseH: 0.007, baseF: 0.008, baseB: 0.01, baseW: 0.029 });

  return {
    slide: S.obj, mag: M.obj, pHammer,
    muzzle: [0, BORE, -0.124], eject: [0.016, 0.059, -0.022], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
