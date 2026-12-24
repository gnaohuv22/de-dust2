// R8 Revolver: S&W M327 Performance Center R8, 8-shot .357 (0.267 m long with the 5-inch barrel). Large frame with
// the cylinder window, fluted 8-shot cylinder (43 mm across) on a swing-out crane, barrel in a full-length under-lug
// shroud with the accessory rail on top, exposed hammer, wrap-around rubber grip. Metric kit (pistols_util.js); the
// bore is at y = 0.055, the cylinder axis 16 mm below it.
//
// userData: crane (swings the cylinder out to the left, rotation.z), cyl (indexes one chamber = 1/8 turn per shot,
// rotation.z about the bore axis), rounds (in the cylinder, downloaded model only), hammer (cocks back, rotation.x),
// grip, muzzle, eject. No magazine.
import * as THREE from 'three';
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';
import { grip, guard, trigger, hammer, controls } from './pistols_util.js';

export const view = hasGlb('revolver') ? { pos: [0.185, -0.182, -0.53] } : { pos: [0.19, -0.2, -0.56] };
export const dims = { overall: 0.285, barrel: 0.127, cylinder: 0.043 };

const BORE = 0.055, CY = 0.039, CZ = -0.02, CR = 0.0215, CL = 0.044;
const A = 0.3, GZ = 0.05, GY = -0.045, GH = 0.11;

export function build(g, hq) {
  const m = glbParts(g, 'revolver', hq);
  if (m) {
    // the moving parts get groups of their own (bare meshes would be merged into the frame): the crane carries the cylinder
    const group = (part, parent) => { const o = new THREE.Group(); o.position.copy(part.position).sub(parent.position); part.position.set(0, 0, 0); o.add(part); parent.add(o); return o; };
    const crane = group(m.crane, g), cyl = group(m.cyl, crane), hammer = group(m.hammer, g), rounds = new THREE.Group(); hammer.userData.rest = 0;
    m.rounds.position.set(0, 0, 0); (hq ? rounds : cyl).add(m.rounds); if (hq) cyl.add(rounds);   // out of the cylinder for a while in a reload (first person only)
    return {
      crane, cyl, hammer, rounds, muzzle: [0, 0.06, -0.201], eject: [0, 0.0425, -0.004], fore: [-0.02, -0.06, 0.03],
      ud: { grip: { y: -0.049, z: 0.055, rx: -0.3, w: 0.034, h: 0.116, d: 0.056 }, chambers: 0.0176 },   // (chambers: their circle in the cylinder, for the speed loader)
    };
  }
  const K = makeKit(g, { hq });
  const P = palette(hq);
  const fr = P.M('#55595e', 'steel'), cyl = P.M('#9aa0a6', 'steel');

  // frame with the cylinder window (a hole through the side profile), top strap, recoil shield, beavertail
  K.profile(fr, [[0.05, 0.066], [0.03, 0.07], [-0.046, 0.07], [-0.049, 0.064], [-0.049, 0.022], [-0.051, 0.016], [-0.042, 0.01],
    [-0.012, 0.008], [0.014, 0.0], [0.04, 0.004], [0.056, 0.02], [0.059, 0.048]], 0.03, 0, 0.0022,
  [[[0.0035, 0.0625], [-0.0435, 0.0625], [-0.0435, 0.0165], [0.0035, 0.0165]]]);
  K.box(P.black, 0.016, 0.007, 0.012, 0, 0.0725, 0.012, 0.0012);                           // rear sight on the top strap
  K.fine(() => {
    K.box(P.inset, 0.004, 0.005, 0.0125, 0, 0.0745, 0.012, 0);
    K.box(P.edge, 0.004, 0.006, 0.012, -0.0162, 0.044, 0.012, 0.001);                      // cylinder release latch
    for (const [y, z] of [[0.012, -0.03], [0.03, 0.03], [0.058, 0.03]]) K.cylinder(P.edge, 0.002, 0.002, 0.0306, 0, y, z, 'x', 10);   // frame screws
  });
  // barrel in its under-lug shroud, accessory rail on top, front sight, crown
  K.cylinder(P.black, 0.0092, 0.0098, 0.18, 0, BORE, -0.136, 'z', 24);
  K.profile(fr, [[-0.046, 0.06], [-0.226, 0.06], [-0.226, 0.03], [-0.218, 0.025], [-0.12, 0.025], [-0.048, 0.02]], 0.019, 0, 0.002);
  K.box(P.black, 0.014, 0.006, 0.15, 0, 0.0675, -0.138, 0.0012);                           // top rail
  K.box(P.black, 0.004, 0.01, 0.008, 0, 0.074, -0.218, 0.001);                             // front sight
  K.fine(() => {
    for (let i = 0; i < 13; i++) K.box(P.inset, 0.0144, 0.0024, 0.0035, 0, 0.0698, -0.07 - i * 0.011, 0);
    for (const s of [-1, 1]) K.box(P.inset, 0.0012, 0.0035, 0.14, s * 0.0096, 0.04, -0.13, 0);
    K.cylinder(P.edge, 0.0096, 0.0096, 0.002, 0, BORE, -0.2265, 'z', 24);
  });
  K.cylinder(P.inset, 0.0046, 0.0046, 0.003, 0, BORE, -0.227, 'z', 16);

  // guard, trigger, grip
  guard(K, fr, { zF: -0.046, zB: 0.006, yT: 0.009, yB: -0.017, t: 0.0045, w: 0.011, round: true });
  trigger(K, P.black, -0.013, 0.008, 0.02, 0.007);
  const gr = grip(K, P, P.rubber, { gz: GZ, gy: GY, a: A, h: GH, d: 0.05, w: 0.033, grooves: true, ribs: 0 });

  // crane (pivots below-left of the cylinder) carrying the cylinder group (axis at (0, CY, CZ))
  const Cr = K.group(-0.013, CY - 0.022, CZ);
  Cr.box(fr, 0.006, 0.022, 0.008, 0.004, 0.011, -CL / 2 - 0.004, 0.0015);                 // crane yoke at the cylinder's front
  const Cy = Cr.group(0.013, 0.022, 0);
  Cy.cylinder(cyl, CR, CR, CL, 0, 0, 0, 'z', 32);
  Cy.cylinder(P.edge, 0.0065, 0.0065, 0.004, 0, 0, CL / 2 + 0.001, 'z', 16);               // ejector star (rear)
  Cy.cylinder(P.edge, 0.0035, 0.0035, 0.01, 0, 0, -CL / 2 - 0.004, 'z', 12);               // ejector rod tip (front)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2;
    Cy.box(P.dgray, 0.0055, 0.006, CL * 0.62, Math.cos(a) * (CR - 0.0012), Math.sin(a) * (CR - 0.0012), -0.002, 0).rotation.z = a;   // flutes
  }
  Cy.fine(() => {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 0.016, y = Math.sin(a) * 0.016;
      Cy.cylinder(P.inset, 0.0046, 0.0046, 0.001, x, y, -CL / 2 - 0.0002, 'z', 12);            // chamber mouths
      Cy.cylinder(P.brass, 0.0052, 0.0052, 0.001, x, y, CL / 2 + 0.0002, 'z', 12);             // case heads (loaded)
      Cy.cylinder(P.edge, 0.0016, 0.0016, 0.0012, x, y, CL / 2 + 0.0006, 'z', 8);              // primers
    }
  });

  // hammer: hinged inside the frame behind the recoil shield, spur above the top strap
  const Hm = hammer(K, P.black, { y: 0.05, z: 0.042, rest: 0, h: 0.024, spur: 0.009, w: 0.0085 });

  return {
    crane: Cr.obj, cyl: Cy.obj, hammer: Hm,
    muzzle: [0, BORE, -0.228], eject: [0, CY, CZ + 0.03], fore: [-0.02, -0.06, 0.03],
    ud: { grip: gr },
  };
}
