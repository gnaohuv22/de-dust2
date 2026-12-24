// Five-SeveN: FN 5.7x28 mm (0.208 m long, 0.137 m tall). Long angular slide with the flat top and the long sloped
// nose, OD polymer frame with a rail and the big squared trigger guard, long grip (the 5.7 mm round is 40 mm long, so
// the grip and mag run deep), concealed hammer. Metric kit (pistols_util.js).
//
// userData: slide, mag (magDir along the grip), grip, muzzle, eject.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, rail, controls } from './pistols_util.js';

export const view = hasGlb('fiveseven') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.208, slide: 0.2, height: 0.137 };

const A = 0.3, GZ = 0.028, GY = -0.031, GH = 0.104;

export function build(g, hq) {
  const m = glbParts(g, 'fiveseven', hq);
  if (m) return {
    slide: m.slide, mag: m.mag, muzzle: [0, BORE, -0.147], eject: [0.015, 0.056, -0.043], fore: [-0.02, -0.06, 0.03],
    ud: { grip: { y: -0.038, z: 0.03, rx: -0.23, w: 0.031, h: 0.112, d: 0.058 }, magHand: [-0.008, -0.136, 0.034], magDir: [0, -Math.cos(0.242), Math.sin(0.242)] },
  };
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#2b2c2e', 'metal'), poly = P.M('#5d5c50', 'polymer'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.054, front: -0.151, top: 0.06, bot: 0.027, w: 0.0285, nose: 0.034, cham: 0.0045, band: 0.84,
    serr: [7, 0], port: [-0.046, -0.006], hood: P.edge, fs: -0.111, rs: 0.046, dots });
  S.fine(() => S.box(P.edge, 0.0016, 0.004, 0.012, 0.0147, 0.052, -0.014, 0.0005));      // extractor

  K.profile(poly, [[0.058, 0.028], [-0.138, 0.028], [-0.142, 0.012], [-0.136, 0.006], [-0.088, 0.006], [-0.006, 0.003],
    [0.013, -0.003], [0.038, 0.001], [0.052, 0.011], [0.061, 0.02], [0.061, 0.026]], 0.03, 0, 0.0024);
  rail(K, P, poly, -0.092, -0.138, 0.0045, 0.021);
  guard(K, poly, { zF: -0.09, zB: -0.012, yT: 0.005, yB: -0.022, t: 0.0055, w: 0.013 });
  trigger(K, P.black, -0.046, 0.004, 0.021);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.056, w: 0.031, ribs: 10 });
  controls(K, P.black, [
    [0.0035, 0.005, 0.017, -0.0158, 0.023, -0.032],                                       // slide stop
    [0.008, 0.004, 0.006, 0, -0.019, -0.014],                                             // ambi safety above the trigger
    [0.0035, 0.008, 0.007, -0.0162, -0.001, -0.004],                                      // mag release
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.04,
    w: 0.02, body: P.dgray, base: poly, baseH: 0.008, baseF: 0.006, baseB: 0.008, baseW: 0.029 });

  return {
    slide: S.obj, mag: M.obj,
    muzzle: [0, BORE, -0.152], eject: [0.015, 0.06, -0.026], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
