// CZ75-Auto: CZ 75 Automatic, the select-fire CZ (0.206 m long). Low slide riding INSIDE the frame rails (the frame
// comes up the slide's flanks), steel frame in a two-tone finish, wood-tone grip panels, exposed spur hammer, and the
// spare magazine clipped upside down ahead of the trigger guard as a fore-grip. Metric kit (pistols_util.js).
//
// userData: slide, mag (magDir along the grip), pHammer, grip, muzzle, eject. The spare mag is static.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, hammer, controls } from './pistols_util.js';

export const view = hasGlb('cz75') ? { pos: [0.185, -0.186, -0.53] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.206, slide: 0.196, height: 0.138 };

const A = 0.32, GZ = 0.026, GY = -0.029, GH = 0.1;

export function build(g, hq) {
  const m = glbParts(g, 'cz75', hq);   // the spare magazine in front of the guard is part of the body
  if (m) {
    m.hammer.userData.rest = m.hammer.rotation.x = 0.2;
    return {
      slide: m.slide, mag: m.mag, pHammer: m.hammer, muzzle: [0, BORE, -0.186], eject: [0.014, 0.056, -0.028], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.034, z: 0.026, rx: -0.24, w: 0.036, h: 0.105, d: 0.058 }, magHand: [-0.008, -0.132, 0.024], magDir: [0, -Math.cos(0.33), Math.sin(0.33)] },
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#26272a', 'metal'), fr = P.M('#8c9197', 'steel'), wood = P.M('#3a2a20', 'wood'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.05, front: -0.144, top: 0.057, bot: 0.03, w: 0.0255, nose: 0.008, cham: 0.0045, band: 0.74,
    serr: [9, 0], port: [-0.045, -0.006], hood: P.steel, fs: -0.136, rs: 0.042, dots });
  S.fine(() => S.box(P.edge, 0.0016, 0.004, 0.013, 0.0129, 0.05, -0.014, 0.0005));       // extractor

  // steel frame: dust cover + the rails that run up the slide's flanks (the slide sits inside them)
  K.profile(fr, [[0.056, 0.04], [0.045, 0.041], [-0.115, 0.041], [-0.122, 0.036], [-0.124, 0.014], [-0.118, 0.008],
    [-0.08, 0.008], [-0.006, 0.005], [0.012, -0.001], [0.036, 0.003], [0.05, 0.012], [0.058, 0.022], [0.059, 0.034]], 0.0285, 0, 0.0022);
  guard(K, fr, { zF: -0.082, zB: -0.01, yT: 0.007, yB: -0.018, t: 0.0045, w: 0.011, round: true });
  trigger(K, P.black, -0.042, 0.006, 0.019);
  const gr = grip(K, P, fr, { gz: GZ, gy: GY, a: A, h: GH, d: 0.048, w: 0.027, panel: wood, ribs: 8, rib: P.black });
  const pHammer = hammer(K, P.black, { y: 0.041, z: 0.056, rest: -0.4, h: 0.019, spur: 0.007, w: 0.0075, ring: P.inset });
  controls(K, P.black, [
    [0.0035, 0.006, 0.02, -0.0155, 0.027, -0.03],                                         // slide stop
    [0.004, 0.008, 0.012, -0.0158, 0.031, 0.035],                                         // frame safety / fire selector
    [0.0035, 0.008, 0.007, -0.0155, 0.0, -0.004],                                         // mag release
  ]);

  // spare magazine, upside down in its clamp ahead of the trigger guard (the fore-grip)
  K.box(fr, 0.026, 0.008, 0.032, 0, 0.004, -0.104, 0.002);                              // clamp under the dust cover
  K.box(P.dgray, 0.022, 0.058, 0.03, 0, -0.03, -0.104, 0.0015);
  K.box(sl, 0.026, 0.008, 0.036, 0, -0.062, -0.104, 0.0022);                            // its base plate, down
  K.fine(() => { for (let i = 0; i < 3; i++) K.cylinder(P.inset, 0.0017, 0.0017, 0.0226, 0, -0.012 - i * 0.012, -0.093, 'x', 10); });

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.031,
    w: 0.021, body: P.dgray, base: sl, baseH: 0.008, baseF: 0.007, baseB: 0.009, baseW: 0.027 });

  return {
    slide: S.obj, mag: M.obj, pHammer,
    muzzle: [0, BORE, -0.146], eject: [0.014, 0.057, -0.025], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
