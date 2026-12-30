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

// The inspect (CS2's): dipped, thrown once round the trigger finger muzzle over the top, caught low; held up to show its left side, over to show the right one, back, then once
// round the finger the other way and home. Keys: SPIN in twirl.js
const inspect = { dur: 5.75, up: 0.12, back: 0.18, bob: 0.004, grip: [[0.12, 0], [0.22, 1], [0.46, 1], [0.56, 0], [5.15, 0], [5.24, 1], [5.54, 1], [5.64, 0]],
  turn: [[0.13, 0], [0.2, 0.18], [0.25, 0.3], [0.3, 0.42], [0.35, 0.65], [0.4, 0.73], [0.45, 0.8], [0.5, 0.92], [0.56, 1], [5.2, 1], [5.25, 0.96], [5.3, 0.9], [5.35, 0.81], [5.4, 0.66], [5.45, 0.48], [5.5, 0.39], [5.55, 0.34], [5.6, 0.25], [5.65, 0.08], [5.7, 0]],
  left: [[0, 0], [0.25, 1], [5.4, 1], [5.72, 0]], hand: [
  [0, { at: [0.12, -0.12, -0.42], m: [-0.1, 0.05, -1], u: [0, 1, 0.05], e: [0.4, -0.7, 0.55] }],
  [0.12, { at: [0.194, -0.159, -0.382], m: [-0.17, -0.15, -0.97], u: [-0.03, 0.99, -0.15], e: [0.4, -0.7, 0.55] }],
  [0.2, { at: [0.110, -0.140, -0.434], z: [0.94, -0.06, -0.35], k: [-0.11, 0.99, 0.04], e: [0.8, -0.45, 0.1] }],
  [0.27, { at: [0.112, -0.124, -0.438], z: [0.88, -0.08, -0.47], k: [-0.09, 1, 0.04], e: [0.8, -0.45, 0.1] }],
  [0.35, { at: [0.117, -0.070, -0.440], z: [0.85, -0.08, -0.53], k: [-0.08, 1, 0.05], e: [0.8, -0.45, 0.1] }],
  [0.42, { at: [0.135, -0.032, -0.441], z: [0.83, -0.06, -0.55], k: [-0.1, 0.99, 0.06], e: [0.8, -0.45, 0.1] }],
  [0.49, { at: [0.118, -0.043, -0.443], z: [0.82, 0.02, -0.58], k: [-0.17, 0.98, 0.11], e: [0.8, -0.45, 0.1] }],
  [0.56, { at: [0.174, -0.09, -0.405], m: [-0.57, 0, -0.82], u: [0, 1, 0], e: [0.62, -0.6, 0.4] }],
  [0.65, { at: [0.174, -0.168, -0.417], m: [-0.67, -0.11, -0.73], u: [-0.07, 0.99, -0.08], e: [0.4, -0.7, 0.55] }],
  [0.76, { at: [0.171, -0.21, -0.401], m: [-0.49, -0.23, -0.84], u: [-0.11, 0.97, -0.2], e: [0.4, -0.7, 0.55] }],
  [0.9, { at: [0.159, -0.176, -0.399], m: [-0.38, -0.13, -0.91], u: [-0.05, 0.99, -0.12], e: [0.4, -0.7, 0.55] }],
  [1.05, { at: [0.175, -0.133, -0.425], m: [-0.46, 0.1, -0.88], u: [0.04, 1, 0.09], e: [0.3, -0.8, 0.5] }],
  [1.15, { at: [0.171, -0.098, -0.44], m: [-0.7, 0.18, -0.7], u: [0.13, 0.98, 0.13], e: [0.3, -0.8, 0.5] }],
  [1.25, { at: [0.152, -0.096, -0.437], m: [-0.88, 0.38, -0.28], u: [0.36, 0.93, 0.11], e: [0.3, -0.8, 0.5] }],
  [1.35, { at: [0.15, -0.091, -0.431], m: [-0.84, 0.48, -0.25], u: [0.46, 0.88, 0.14], e: [0.3, -0.8, 0.5] }],
  [1.6, { at: [0.15, -0.083, -0.433], m: [-0.82, 0.54, -0.21], u: [0.52, 0.84, 0.13], e: [0.3, -0.8, 0.5] }],
  [2.85, { at: [0.173, -0.1, -0.443], m: [-0.74, 0.53, -0.42], u: [0.46, 0.85, 0.26], e: [0.3, -0.8, 0.5] }],
  [3.2, { at: [0.165, -0.101, -0.448], m: [-0.78, 0.58, -0.24], u: [0.55, 0.81, 0.2], e: [0.3, -0.8, 0.5] }],
  [3.6, { at: [0.196, -0.091, -0.455], m: [-0.53, 0.68, -0.5], u: [0.45, 0.73, 0.52], e: [0.3, -0.8, 0.5] }],
  [3.95, { at: [0.195, -0.094, -0.457], m: [-0.54, 0.7, -0.47], u: [0.48, 0.71, 0.51], e: [0.3, -0.8, 0.5] }],
  [4.02, { at: [0.198, -0.084, -0.458], m: [-0.4, 0.73, -0.55], u: [0.28, 0.67, 0.69], e: [0.3, -0.8, 0.5] }],
  [4.08, { at: [0.208, -0.071, -0.44], m: [-0.24, 0.71, -0.66], u: [-0.03, 0.67, 0.74], e: [0.3, -0.8, 0.5] }],
  [4.15, { at: [0.211, -0.084, -0.41], m: [0.01, 0.94, -0.35], u: [-0.6, 0.28, 0.74], e: [0.75, -0.5, 0.4] }],
  [4.25, { at: [0.212, -0.075, -0.366], m: [0.09, 0.96, -0.27], u: [-0.87, 0.2, 0.44], e: [0.75, -0.5, 0.4] }],
  [4.6, { at: [0.207, -0.072, -0.338], m: [0.12, 0.97, -0.21], u: [-0.96, 0.17, 0.21], e: [0.75, -0.5, 0.4] }],
  [4.72, { at: [0.211, -0.073, -0.367], m: [0.09, 0.96, -0.25], u: [-0.87, 0.2, 0.45], e: [0.75, -0.5, 0.4] }],
  [4.8, { at: [0.176, -0.063, -0.45], m: [-0.22, 0.8, -0.56], u: [-0.02, 0.58, 0.82], e: [0.75, -0.5, 0.4] }],
  [4.87, { at: [0.147, -0.068, -0.456], m: [-0.78, 0.62, -0.1], u: [0.58, 0.78, 0.24], e: [0.3, -0.8, 0.5] }],
  [4.95, { at: [0.142, -0.086, -0.428], m: [-0.87, 0.49, 0.01], u: [0.49, 0.87, -0.01], e: [0.3, -0.8, 0.5] }],
  [5.05, { at: [0.189, -0.115, -0.439], m: [-0.75, 0.47, -0.46], u: [0.4, 0.88, 0.25], e: [0.3, -0.8, 0.5] }],
  [5.15, { at: [0.254, -0.152, -0.435], m: [-0.52, 0.35, -0.78], u: [0.19, 0.94, 0.29], e: [0.55, -0.65, 0.4] }],
  [5.25, { at: [0.161, -0.112, -0.435], z: [0.78, 0.02, -0.62], k: [-0.16, 0.98, 0.12], e: [0.8, -0.45, 0.1] }],
  [5.35, { at: [0.146, -0.085, -0.421], z: [0.83, -0.06, -0.55], k: [-0.1, 0.99, 0.06], e: [0.8, -0.45, 0.1] }],
  [5.45, { at: [0.147, -0.086, -0.419], z: [0.86, -0.08, -0.5], k: [-0.08, 1, 0.04], e: [0.8, -0.45, 0.1] }],
  [5.55, { at: [0.175, -0.092, -0.427], z: [0.9, -0.06, -0.43], k: [-0.11, 0.99, 0.05], e: [0.8, -0.45, 0.1] }],
  [5.63, { at: [0.175, -0.130, -0.432], z: [0.95, 0.02, -0.3], k: [-0.19, 0.98, 0.05], e: [0.8, -0.45, 0.1] }],
  [5.75, { at: [0.12, -0.12, -0.42], m: [-0.05, 0.05, -1], u: [0, 1, 0.05], e: [0.4, -0.7, 0.55] }],
] };
export const view = hasGlb('revolver') ? { pos: [0.185, -0.182, -0.53], inspect } : { pos: [0.19, -0.2, -0.56], inspect };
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
