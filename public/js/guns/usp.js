// USP-S: H&K USP Tactical with the screw-on suppressor. Full-size 9 mm: 0.194 m pistol (0.186 m slide, wide flat-sided
// slide with a rounded top), polymer frame with the UTL grooves on the dust cover, rounded trigger guard, exposed
// hammer, ambidextrous control lever; 0.172 m suppressor, 0.33 m overall. Metric kit (pistols_util.js).
//
// userData: slide, mag (raked double stack, magDir along the grip), pHammer (cocked by the view model), suppressed
// (muzzle at the can's tip, z = -0.313), grip, eject.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, hammer, controls } from './pistols_util.js';

export const view = hasGlb('usp') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { pistol: 0.194, suppressor: 0.172, overall: 0.37 };

const A = 0.3, GZ = 0.026, GY = -0.029, GH = 0.1;

export function build(g, hq) {
  const m = glbParts(g, 'usp', hq);
  if (m) {
    m.hammer.userData.rest = 0;
    return {
      slide: m.slide, mag: m.mag, pHammer: m.hammer, muzzle: [0, BORE, -0.301], eject: [0.018, 0.053, -0.041], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.038, z: 0.027, rx: -0.28, w: 0.036, h: 0.11, d: 0.057 }, magHand: [-0.008, -0.132, 0.019], magDir: [0, -Math.cos(0.269), Math.sin(0.269)], suppressed: true },
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#2b2c2e', 'metal'), poly = P.M('#232427', 'polymer'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.052, front: -0.133, top: 0.059, bot: 0.028, w: 0.0305, nose: 0.008, cham: 0.006, band: 0.8,
    serr: [9, 0], port: [-0.043, -0.005], hood: P.edge, fs: -0.125, rs: 0.043, dots });
  S.fine(() => {
    S.box(P.edge, 0.0016, 0.004, 0.014, 0.0153, 0.052, -0.012, 0.0005);                 // extractor
    S.box(P.inset, 0.0006, 0.0025, 0.03, -0.0154, 0.044, -0.07, 0);                       // slide flank engraving line
  });

  // frame + dust cover (UTL grooves), beavertail
  K.profile(poly, [[0.056, 0.029], [-0.12, 0.029], [-0.124, 0.012], [-0.118, 0.007], [-0.078, 0.007], [-0.006, 0.005],
    [0.012, -0.001], [0.036, 0.003], [0.05, 0.012], [0.058, 0.02], [0.058, 0.026]], 0.029, 0, 0.0022);
  K.fine(() => { for (const s of [-1, 1]) K.box(P.inset, 0.0012, 0.0026, 0.04, s * 0.0145, 0.016, -0.1, 0); });
  guard(K, poly, { zF: -0.083, zB: -0.01, yT: 0.006, yB: -0.019, t: 0.005, w: 0.012, round: true });
  K.box(poly, 0.008, 0.004, 0.006, 0, -0.016, -0.088, 0.0012);                          // guard hook
  trigger(K, P.black, -0.043, 0.006, 0.019);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.05, w: 0.031, ribs: 10 });
  const pHammer = hammer(K, P.black, { y: 0.041, z: 0.056, rest: 0.25, h: 0.018, spur: 0.006, w: 0.008 });
  controls(K, P.black, [
    [0.004, 0.009, 0.018, -0.0158, 0.022, 0.034],                                         // control lever (safety / decocker)
    [0.0035, 0.005, 0.017, -0.0155, 0.024, -0.03],                                        // slide stop
    [0.013, 0.003, 0.008, 0, -0.018, -0.006],                                             // paddle mag release
  ]);

  // suppressor: threaded barrel stub, rear cap, can, front cap
  K.cylinder(P.edge, 0.006, 0.006, 0.012, 0, BORE, -0.138);
  K.cylinder(P.edge, 0.0168, 0.0168, 0.008, 0, BORE, -0.144, 'z', 32);
  K.cylinder(P.black, 0.0165, 0.0165, 0.156, 0, BORE, -0.225, 'z', 32);
  K.cylinder(P.edge, 0.0168, 0.0148, 0.01, 0, BORE, -0.308, 'z', 32);
  K.fine(() => {
    K.cylinder(P.inset, 0.0048, 0.0048, 0.002, 0, BORE, -0.3125, 'z', 16);
    for (const z of [-0.152, -0.296]) K.cylinder(P.edge, 0.0171, 0.0171, 0.003, 0, BORE, z, 'z', 32);
  });

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.031,
    w: 0.022, body: P.dgray, base: poly, baseH: 0.008, baseF: 0.008, baseB: 0.01, baseW: 0.03 });

  return {
    slide: S.obj, mag: M.obj, pHammer,
    muzzle: [0, BORE, -0.313], eject: [0.017, 0.059, -0.024], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir, suppressed: true },
  };
}
