// Dual Berettas: one Beretta 92FS (0.217 m long, 0.137 m tall); the view model builds two and holds one per hand
// (userData.dual, see viewmodel.js setWeapon / updateDual), so this module builds a single pistol. The 92 look:
// the open-top slide (the barrel shows from the port to the nose ring), polished steel slide with the slide-mounted
// safety / decocker, black alloy frame, big round trigger guard, ring hammer, grip panels. Metric kit (pistols_util.js).
//
// userData: slide (the view model cycles both guns' slides), mag (magDir along the grip), grip, muzzle, eject, dual.
import * as THREE from 'three';
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { BORE, grip, guard, trigger, magazine, hammer, controls } from './pistols_util.js';

export const view = hasGlb('elite') ? { pos: [0, -0.19, -0.56] } : { pos: [0, -0.2, -0.56] };    // the dual base pose (each gun is offset sideways by the view model)
export const dims = { overall: 0.217, barrel: 0.125, height: 0.137 };

const A = 0.27, GZ = 0.027, GY = -0.031, GH = 0.104;

export function build(g, hq) {
  const m = glbParts(g, 'elite', hq);
  if (m) {
    // both views slide this gun's magazine straight down: a frame raked like the grip makes that its way out of the well (so no magDir here)
    const well = new THREE.Group(), a = 0.273; well.rotation.x = -a; g.add(well); well.add(m.mag);
    m.mag.position.applyAxisAngle(new THREE.Vector3(1, 0, 0), a); m.mag.rotation.x = a;
    return {
      slide: m.slide, mag: m.mag, dual: true, muzzle: [0, BORE, -0.177], eject: [0.012, 0.058, -0.02], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.043, z: 0.031, rx: -0.27, w: 0.039, h: 0.113, d: 0.064 } },
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const sl = P.M('#b9bec4', 'steel'), fr = P.M('#1d1e21', 'metal'), pan = P.M('#2c2c2e', 'polymer');

  // the open-top slide: closed at the rear, low side walls forward of the port (barrel visible), nose ring at the front
  const r = 0.054, f = -0.15, t = 0.059, b = 0.029, w = 0.0305, zo = -0.022, zn = -0.128;
  const S = K.group(0, BORE, (r + f) / 2, { abs: true });
  S.profile(sl, [[r, b], [r, t - 0.004], [r - 0.003, t], [zo, t], [zo - 0.008, BORE + 0.003], [zn + 0.004, BORE + 0.003],
    [zn, BORE + 0.009], [f + 0.006, BORE + 0.009], [f, BORE + 0.004], [f, b + 0.002], [f + 0.002, b]], w, 0, 0.0016);
  S.profile(sl, [[r - 0.001, t - 0.005], [r - 0.003, t + 0.0005], [zo + 0.002, t + 0.0005], [zo + 0.002, t - 0.005]], w * 0.74, 0, 0.0012);
  S.box(P.black, 0.0032, 0.006, 0.007, 0, BORE + 0.0115, f + 0.008, 0.0008);             // front sight on the nose ring
  S.box(P.black, 0.017, 0.0062, 0.0075, 0, t + 0.0029, r - 0.01, 0.0012);                 // rear sight
  // slide-mounted safety / decocker levers (both sides)
  for (const s of [-1, 1]) S.box(P.black, 0.0045, 0.006, 0.014, s * 0.0163, 0.05, 0.04, 0.0014);
  S.fine(() => {
    S.box(P.inset, 0.0034, 0.004, 0.0078, 0, t + 0.0042, r - 0.01, 0);
    for (let i = 0; i < 7; i++) S.box(P.inset, w + 0.0009, 0.016, 0.0013, 0, 0.041, r - 0.006 - i * 0.0036, 0);
    S.cylinder(P.inset, 0.0043, 0.0043, 0.0032, 0, BORE, f + 0.0003, 'z', 16);
  });
  // barrel (static): seen through the open top, locking block below
  K.cylinder(P.steel, 0.0072, 0.0072, 0.12, 0, BORE, -0.087, 'z', 20);
  K.box(P.edge, 0.016, 0.012, 0.02, 0, 0.051, -0.015, 0.002);                            // chamber hood in the port

  // black frame: dust cover with the rounded front, receiver, beavertail
  K.profile(fr, [[0.058, 0.03], [-0.122, 0.03], [-0.128, 0.022], [-0.128, 0.014], [-0.12, 0.008], [-0.088, 0.007],
    [-0.006, 0.004], [0.012, -0.002], [0.036, 0.002], [0.05, 0.011], [0.06, 0.02], [0.061, 0.027]], 0.029, 0, 0.0022);
  guard(K, fr, { zF: -0.092, zB: -0.01, yT: 0.006, yB: -0.022, t: 0.0055, w: 0.012, round: true });
  K.box(fr, 0.008, 0.005, 0.008, 0, -0.019, -0.095, 0.0014);                            // guard hook
  trigger(K, P.black, -0.046, 0.005, 0.021);
  const gr = grip(K, P, fr, { gz: GZ, gy: GY, a: A, h: GH, d: 0.051, w: 0.028, panel: pan, ribs: 9 });
  // ring hammer (static: the dual view model does not animate a hammer)
  hammer(K, P.black, { y: 0.04, z: 0.058, rest: 0.1, h: 0.018, spur: 0.005, w: 0.0085, ring: P.inset });
  controls(K, P.edge, [
    [0.0035, 0.005, 0.02, -0.0158, 0.024, -0.03],                                         // slide stop
    [0.0035, 0.004, 0.009, -0.0156, 0.02, -0.08],                                         // disassembly latch
    [0.0035, 0.008, 0.007, -0.0158, -0.001, -0.006],                                      // mag release
  ]);

  const { M, magHand, magDir } = magazine(K, P, { gz: GZ, gy: GY, a: A, top: GH / 2 - 0.004, bot: -GH / 2 + 0.003, d: 0.032,
    w: 0.022, body: P.dgray, base: fr, baseH: 0.008, baseF: 0.008, baseB: 0.01, baseW: 0.03 });

  return {
    slide: S.obj, mag: M.obj, dual: true,
    muzzle: [0, BORE, -0.151], eject: [0.016, 0.058, -0.012], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr, magHand, magDir },
  };
}
