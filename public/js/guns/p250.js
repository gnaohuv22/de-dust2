// P250: SIG Sauer modular 9 mm, full size (0.198 m long, 0.14 m tall). The SIG look: a tall slide with the steep
// bevelled nose and the high rounded top, a polymer grip module with the rounded guard, short rail, bobbed hammer.
// Grey slide on a dark frame. Metric kit (pistols_util.js).
//
// userData: slide, mag (magDir along the grip), pHammer, grip, muzzle, eject.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, hammer, rail, controls } from './pistols_util.js';

export const view = hasGlb('p250') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.198, slide: 0.19, height: 0.14 };

const A = 0.31, GZ = 0.026, GY = -0.03, GH = 0.1;

export function build(g, hq) {
  const m = glbParts(g, 'p250', hq);
  if (m) {
    m.hammer.userData.rest = 0;
    return {
      slide: m.slide, mag: m.mag, pHammer: m.hammer, muzzle: [0, BORE, -0.137], eject: [0.015, 0.057, -0.045], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.038, z: 0.032, rx: -0.21, w: 0.038, h: 0.11, d: 0.06, hand: [-0.005, 0.008] }, magHand: [-0.008, -0.131, 0.033], magDir: [0, -Math.cos(0.245), Math.sin(0.245)] },
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#6b6f74', 'metal'), poly = P.M('#26231f', 'polymer'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.052, front: -0.138, top: 0.061, bot: 0.027, w: 0.0275, nose: 0.02, cham: 0.007, band: 0.7,
    serr: [8, 0], port: [-0.045, -0.006], hood: P.steel, fs: -0.126, rs: 0.044, dots });
  S.fine(() => S.box(P.edge, 0.0016, 0.004, 0.013, 0.0139, 0.053, -0.013, 0.0005));      // extractor

  K.profile(poly, [[0.057, 0.028], [-0.122, 0.028], [-0.126, 0.012], [-0.12, 0.007], [-0.08, 0.007], [-0.006, 0.004],
    [0.012, -0.002], [0.036, 0.002], [0.05, 0.011], [0.059, 0.02], [0.059, 0.026]], 0.0285, 0, 0.0024);
  rail(K, P, poly, -0.085, -0.123, 0.0052, 0.02);
  guard(K, poly, { zF: -0.085, zB: -0.01, yT: 0.006, yB: -0.02, t: 0.0052, w: 0.012, round: true });
  trigger(K, P.black, -0.043, 0.005, 0.02);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.05, w: 0.031, ribs: 9 });
  const pHammer = hammer(K, P.black, { y: 0.04, z: 0.057, rest: 0, h: 0.015, spur: 0.003, w: 0.0085, ring: P.inset });
  controls(K, P.black, [
    [0.0035, 0.005, 0.018, -0.015, 0.023, -0.03],                                         // slide catch
    [0.003, 0.004, 0.008, -0.0148, 0.022, -0.066],                                        // takedown lever
    [0.0035, 0.008, 0.007, -0.0155, 0.0, -0.004],                                         // mag release
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.031,
    w: 0.022, body: P.dgray, base: poly, baseH: 0.008, baseF: 0.008, baseB: 0.01, baseW: 0.029 });

  return {
    slide: S.obj, mag: M.obj, pHammer,
    muzzle: [0, BORE, -0.14], eject: [0.015, 0.061, -0.025], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
