// Glock-18: polymer-frame striker pistol (G17 size: 0.186 m slide, 0.029 m tall, 0.0255 m wide), squared trigger guard,
// finger-groove grip at the Glock's steep ~21 degree rake, accessory rail, Glock-18 selector switch on the slide.
// Metric kit (see pistols_util.js): origin at the grip, bore at y = 0.045, muzzle at z = -0.137.
//
// userData: slide (cycles every shot, locks back empty, the draw racks it), mag (raked double-stack, leaves along the
// grip axis: magDir), grip, muzzle, eject. Striker fired: no hammer.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, slide, grip, guard, trigger, magazine, rail, controls } from './pistols_util.js';

export const view = hasGlb('glock') ? { pos: [0.19, -0.19, -0.56] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.188, slide: 0.186, height: 0.139 };

const A = 0.37, GZ = 0.026, GY = -0.028, GH = 0.1;

export function build(g, hq) {
  const m = glbParts(g, 'glock', hq);
  if (m) return {
    slide: m.slide, mag: m.mag, muzzle: [0, BORE, -0.152], eject: [0.015, 0.053, -0.044], fore: [-0.02, -0.06, 0.03],
    ud: { grip: { y: -0.034, z: 0.0265, rx: -0.3, w: 0.034, h: 0.11, d: 0.056 }, magHand: [-0.008, -0.165, 0.038], magDir: [0, -Math.cos(0.315), Math.sin(0.315)] },
  };
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#3a3934', 'metal'), poly = P.M('#262628', 'polymer'), dots = P.M('#d9d6c8', 'paint');

  const S = slide(K, P, sl, { rear: 0.05, front: -0.136, top: 0.058, bot: 0.03, w: 0.0255, nose: 0.012, cham: 0.0045,
    serr: [8, 0], port: [-0.043, -0.006], hood: P.edge, fs: -0.128, rs: 0.041, dots });
  S.fine(() => {
    S.box(P.edge, 0.0016, 0.004, 0.012, 0.0132, 0.051, -0.012, 0.0005);                 // extractor (right)
    S.box(P.edge, 0.004, 0.006, 0.009, -0.0135, 0.046, 0.04, 0.0012);                    // G18 selector (left, rear)
  });

  // frame: dust cover, receiver, beavertail
  K.profile(poly, [[0.056, 0.031], [-0.123, 0.031], [-0.126, 0.014], [-0.121, 0.0095], [-0.08, 0.0095], [-0.006, 0.006],
    [0.012, 0.0], [0.036, 0.004], [0.05, 0.012], [0.06, 0.02], [0.061, 0.027]], 0.0265, 0, 0.0022);
  rail(K, P, poly, -0.084, -0.121, 0.0072);
  guard(K, poly, { zF: -0.081, zB: -0.01, yT: 0.009, yB: -0.017, t: 0.0048, w: 0.011 });
  trigger(K, P.black, -0.041, 0.009, 0.019);
  const gr = grip(K, P, poly, { gz: GZ, gy: GY, a: A, h: GH, d: 0.049, w: 0.03, grooves: true, ribs: 8 });
  controls(K, P.black, [
    [0.004, 0.005, 0.016, -0.0145, 0.026, -0.03],                                        // slide stop lever
    [0.0035, 0.007, 0.006, -0.0148, 0.0, -0.004],                                         // mag release
    [0.0025, 0.003, 0.006, -0.0142, 0.018, -0.066],                                       // takedown tab
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.031,
    w: 0.022, body: P.dgray, base: poly, baseH: 0.008, baseF: 0.008, baseB: 0.01, baseW: 0.029 });

  return {
    slide: S.obj, mag: M.obj,
    muzzle: [0, BORE, -0.138], eject: [0.016, 0.058, -0.024], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
