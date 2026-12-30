// M4A1-S: the carbine with the carry handle, drawn over the measured side view of a real one (receiver 197 mm long) with the
// CS2 weapon's front: the round ribbed handguard, the triangular front sight, the long barrel with the smooth suppressor on
// it; the handle with the rear sight in its back end, the curved aluminium magazine, the A2 grip and the short collapsible
// stock with its pressed waffle pattern. The receiver, magazine, grip and front sight are the ones of m4a4.js.
// 0.925 m overall (butt z = +0.229, muzzle z = -0.696 at the suppressor's tip); the bore is y = 0 in the outlines.
//
// userData contract: bolt = the charging handle at the back of the upper (the draw and the empty reload pull it, it does not
// cycle with the shots: boltFire = 0), carrier = the bolt carrier in the ejection port (cycles on every shot),
// mag = the 30-round magazine, fore = support-hand point on the handguard, grip = right-hand block, suppressed = true.
import { makeKit, palette } from './geom.js';
import { ar, both, finer, loft, turn, BORE } from './m4a4.js';

// the inspect (CS2's): the support hand lets go, the gun is held up on its left side in one hand; rolled over to show the right one, resting on the other hand, up and back over, and home. Keys: SPIN in twirl.js
const inspect = { dur: 5, up: 0.2, back: 0.25, left: [[0, 0], [0.08, 0.03], [0.2, 0.26], [0.36, 1], [3.1, 1], [3.23, 0.24], [3.38, 0.2], [3.48, 0], [3.82, 0], [4.02, 0.24], [4.4, 0.25], [4.5, 0.18], [4.64, 0]], hand: [
  [0, { at: [0.247, -0.176, -0.359], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.08, 0.07, 0.99] }],
  [0.1, { at: [0.266, -0.186, -0.418], m: [-0.21, -0.04, -0.98], u: [0.02, 1, -0.05], e: [0.09, 0.04, 1] }],
  [0.2, { at: [0.254, -0.178, -0.42], m: [-0.35, -0.05, -0.93], u: [-0.01, 1, -0.05], e: [0.2, 0.02, 0.98] }],
  [0.3, { at: [0.201, -0.165, -0.413], m: [-0.5, 0.06, -0.86], u: [0.24, 0.97, -0.08], e: [0.4, -0.04, 0.92] }],
  [0.4, { at: [0.179, -0.157, -0.421], m: [-0.55, 0.18, -0.81], u: [0.32, 0.95, -0.01], e: [0.45, -0.16, 0.88] }],
  [0.5, { at: [0.155, -0.151, -0.412], m: [-0.65, 0.21, -0.73], u: [0.38, 0.92, -0.07], e: [0.54, -0.18, 0.82] }],
  [0.6, { at: [0.135, -0.158, -0.411], m: [-0.69, 0.18, -0.7], u: [0.36, 0.93, -0.12], e: [0.57, -0.15, 0.8] }],
  [0.7, { at: [0.122, -0.166, -0.42], m: [-0.74, 0.15, -0.65], u: [0.31, 0.94, -0.13], e: [0.6, -0.14, 0.79] }],
  [0.9, { at: [0.106, -0.172, -0.43], m: [-0.78, 0.11, -0.61], u: [0.2, 0.97, -0.09], e: [0.61, -0.12, 0.79] }],
  [1.3, { at: [0.095, -0.172, -0.427], m: [-0.79, 0.12, -0.6], u: [0.25, 0.96, -0.14], e: [0.63, -0.11, 0.77] }],
  [1.8, { at: [0.094, -0.175, -0.427], m: [-0.81, 0.12, -0.58], u: [0.26, 0.95, -0.16], e: [0.65, -0.11, 0.76] }],
  [3, { at: [0.096, -0.175, -0.43], m: [-0.8, 0.13, -0.59], u: [0.26, 0.95, -0.15], e: [0.64, -0.12, 0.76] }],
  [3.1, { at: [0.099, -0.162, -0.426], m: [-0.81, 0.18, -0.56], u: [0.26, 0.96, -0.08], e: [0.63, -0.18, 0.75] }],
  [3.2, { at: [0.105, -0.135, -0.414], m: [-0.83, 0.25, -0.51], u: [0.24, 0.97, 0.09], e: [0.61, -0.3, 0.73] }],
  [3.3, { at: [0.114, -0.111, -0.402], m: [-0.83, 0.31, -0.46], u: [0.11, 0.91, 0.41], e: [0.55, -0.46, 0.7] }],
  [3.4, { at: [0.076, -0.106, -0.393], m: [-0.82, 0.3, -0.49], u: [-0.23, 0.61, 0.76], e: [0.47, -0.64, 0.6] }],
  [3.5, { at: [0.07, -0.09, -0.383], m: [-0.83, 0.28, -0.48], u: [-0.47, 0.09, 0.88], e: [0.47, -0.67, 0.57] }],
  [3.65, { at: [0.068, -0.092, -0.373], m: [-0.82, 0.27, -0.51], u: [-0.5, 0.11, 0.86], e: [0.47, -0.67, 0.57] }],
  [3.7, { at: [0.067, -0.093, -0.37], m: [-0.8, 0.31, -0.51], u: [-0.53, 0.02, 0.85], e: [0.47, -0.67, 0.57] }],
  [3.8, { at: [0.068, -0.086, -0.374], m: [-0.77, 0.36, -0.54], u: [-0.58, -0.04, 0.81], e: [0.47, -0.67, 0.57] }],
  [3.9, { at: [0.08, -0.075, -0.383], m: [-0.64, 0.52, -0.56], u: [-0.62, 0.09, 0.78], e: [0.47, -0.67, 0.57] }],
  [4.05, { at: [0.099, -0.082, -0.398], m: [-0.58, 0.49, -0.65], u: [-0.23, 0.67, 0.71], e: [0.42, -0.63, 0.66] }],
  [4.2, { at: [0.145, -0.095, -0.329], m: [-0.55, 0.45, -0.7], u: [0.08, 0.86, 0.5], e: [0.4, -0.51, 0.76] }],
  [4.3, { at: [0.163, -0.1, -0.348], m: [-0.58, 0.43, -0.69], u: [0.24, 0.9, 0.36], e: [0.44, -0.46, 0.77] }],
  [4.4, { at: [0.171, -0.117, -0.326], m: [-0.51, 0.34, -0.79], u: [0.2, 0.94, 0.27], e: [0.39, -0.35, 0.85] }],
  [4.5, { at: [0.207, -0.144, -0.372], m: [-0.47, 0.2, -0.86], u: [0.12, 0.98, 0.16], e: [0.34, -0.22, 0.92] }],
  [4.6, { at: [0.25, -0.199, -0.417], m: [-0.33, -0.01, -0.94], u: [0.01, 1, -0.02], e: [0.19, -0.01, 0.98] }],
  [4.8, { at: [0.277, -0.191, -0.42], m: [-0.15, 0.01, -0.99], u: [0, 1, 0.01], e: [0.04, -0.01, 1] }],
  [5, { at: [0.247, -0.176, -0.359], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.08, 0.07, 0.99] }],
] };
export const view = { pos: [0.19, -0.18, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.925, barrel: 0.37 };

const S = [-1, 1], HG = -0.373, TIP = -0.696;   // front of the handguard, tip of the suppressor
// carry handle with its long window, the solid back that holds the sight
const HANDLE = [[-0.2, 0.0195], [-0.2, 0.036], [-0.1975, 0.0545, 0.008], [-0.187, 0.0665, 0.009], [-0.0585, 0.0785, 0.012], [-0.0385, 0.0785, 0.006], [-0.0265, 0.0665, 0.005], [-0.0165, 0.0385, 0.01], [-0.0085, 0.0285, 0.004], [-0.0085, 0.0195]];
const WINDOW = [[-0.192, 0.0335, 0.008], [-0.1925, 0.0495, 0.007], [-0.1845, 0.0582, 0.006], [-0.0765, 0.0672, 0.006], [-0.0635, 0.0625, 0.006], [-0.0545, 0.0365, 0.005], [-0.0575, 0.0295, 0.005], [-0.1865, 0.0295, 0.006]];
// lower half of the stock: the web with its lever, the slanted strut to the toe
const WEB = [[0.112, -0.012], [0.2135, -0.012], [0.2215, -0.012], [0.2215, -0.094, 0.004], [0.2085, -0.0975, 0.005], [0.205, -0.0785, 0.008], [0.1885, -0.0605, 0.004], [0.181, -0.0665, 0.002], [0.158, -0.0455, 0.006], [0.137, -0.0425, 0.004], [0.133, -0.0365, 0.003], [0.112, -0.034, 0.004]];
const WEB_HOLE = [[0.1925, -0.0325, 0.003], [0.2145, -0.0325, 0.003], [0.2145, -0.0795, 0.003], [0.211, -0.0715, 0.005], [0.1925, -0.0525, 0.003]];

export function build(g, hq) {
  const K = makeKit(g, { hq, origin: [0, -BORE, 0] });
  const P = palette(hq), A = ar(K, P), { mat, plate, at } = A, { metal, upper, barrel, poly, edge, inset } = mat;
  const stock = finer(P.M(hq ? '#303236' : '#3c3f44', 'polymer'), 0.4);

  const carrier = A.receiver(0.0212);
  A.lower();
  K.fine(() => A.marking('M4A1-S', 'W 251906'));
  const grip = A.grip(), bolt = A.handle();

  // ---- carry handle: a web on the receiver's deck, the bar on top with its groove, the rear sight between two cheeks
  plate(K, upper, HANDLE, 0.0142, 0, 0.0028, [WINDOW]);
  if (hq) {
    const foot = (w) => both([[0.0062 * w, 0.0275, 0.002], [0.0112 * w, 0.0205, 0.003], [0.0118 * w, 0.0188]], 2);
    loft(K, upper, [at(foot(0.9), -0.2003), at(foot(1), -0.1985), at(foot(1), -0.011), at(foot(0.9), -0.0092)], 0.7);
    // the bar on top: two rails with the sighting groove between them
    for (const s of S) {
      plate(K, upper, [[-0.1875, 0.0615, 0.003], [-0.185, 0.0685, 0.004], [-0.06, 0.0807, 0.006], [-0.0385, 0.081, 0.005], [-0.0262, 0.0672, 0.005], [-0.0205, 0.0505, 0.004], [-0.0475, 0.0505, 0.004], [-0.0635, 0.0672, 0.006]], 0.0044, s * 0.0068, 0.0013);
      plate(K, upper, [[-0.0565, 0.0485, 0.005], [-0.0605, 0.066, 0.004], [-0.0395, 0.0768, 0.004], [-0.0285, 0.0665, 0.004], [-0.0215, 0.0485, 0.005]], 0.0034, s * 0.0098, 0.0012);
    }
    K.box(inset, 0.0092, 0.0012, 0.118, 0, 0.0727, -0.1215, 0).rotation.x = -0.095;
    // rear sight: aperture on its arm, the elevation wheel under the housing, the windage knob on the right
    K.box(inset, 0.0092, 0.0006, 0.0175, 0, 0.0789, -0.0475, 0);
    K.box(edge, 0.0078, 0.0085, 0.0035, 0, 0.0742, -0.0425, 0.0012); K.torus(edge, 0.0031, 0.0013, 0, 0.0792, -0.0425, 6, 14);
    K.cylinder(edge, 0.0082, 0.0082, 0.0052, 0, 0.0525, -0.0585, 'y', 20);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(inset, 0.0012, 0.0034, 0.0016, Math.cos(a) * 0.0082, 0.0525, -0.0585 + Math.sin(a) * 0.0082, 0).rotation.y = -a; }
    K.cylinder(edge, 0.0062, 0.0062, 0.0062, 0.0146, 0.0668, -0.0418, 'x', 18); K.cylinder(inset, 0.0034, 0.0034, 0.0066, 0.0146, 0.0668, -0.0418, 'x', 6);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(inset, 0.005, 0.0012, 0.001, 0.0148, 0.0668 + Math.cos(a) * 0.006, -0.0418 + Math.sin(a) * 0.006, 0).rotation.x = a; }
    A.pin(-1, 0.0116, 0.0668, -0.0418, 0.0036);
  }

  // ---- handguard: round, a little deeper than wide, ribs all the way round, a steel cap and the delta ring at its ends
  const tone = hq ? 20 : 8;
  const ring = (z, r, o = 0) => Array.from({ length: tone }, (_, i) => { const a = (i + 0.5) / tone * 2 * Math.PI; return [+(Math.cos(a) * (r - 0.0012 + o)).toFixed(5), +(Math.sin(a) * (r + 0.0008 + o) - 0.0006).toFixed(5), z]; });
  const zs = [], N = 12, z0 = HG + 0.0085, z1 = -0.2265, pitch = (z1 - z0) / N, rad = (z) => 0.0292 + (z - z0) / (z1 - z0) * 0.003;
  if (hq) { zs.push([z0, -0.0022], [z0 + 0.0014, 0]); for (let i = 1; i < N; i++) { const z = z0 + i * pitch; zs.push([z - 0.0024, 0], [z - 0.0004, -0.0026], [z + 0.002, 0]); } zs.push([z1 - 0.0012, 0], [z1, -0.0018]); } else zs.push([z0, 0], [z1, 0]);
  loft(K, poly, zs.map(([z, o]) => ring(z, rad(z), o)), 0.62);
  turn(K, metal, hq ? [[HG - 0.0005, 0.0125], [HG, 0.0268], [HG + 0.0012, 0.0292], [HG + 0.0075, 0.0292], [HG + 0.0088, 0.0275]] : [[HG, 0.0288], [HG + 0.009, 0.0288]], 0, 24);
  turn(K, metal, hq ? [[-0.2272, 0.0298], [-0.2262, 0.0312], [-0.2182, 0.0312], [-0.2172, 0.0288], [-0.2062, 0.0228], [-0.2, 0.0212]] : [[-0.227, 0.031], [-0.2, 0.0212]], 0, 24);
  K.fine(() => {
    for (const s of S) {
      K.box(inset, 0.0012, 0.0012, 0.134, s * 0.0296, -0.0006, -0.2955, 0).rotation.y = s * 0.021;                             // seam of the two halves
      for (let i = 1; i < N; i++) K.box(inset, 0.0062, 0.0016, 0.0032, s * 0.0205, 0.0205, z0 + i * pitch, 0).rotation.z = s * -0.78;            // cooling slots in the grooves
    }
  });

  // ---- barrel with its step, front sight, suppressor
  turn(K, barrel, hq ? [[TIP + 0.165, 0.0082], [HG - 0.1, 0.0082], [HG - 0.099, 0.0093], [HG - 0.0405, 0.0093], [HG + 0.004, 0.0096]] : [[TIP + 0.165, 0.0085], [HG + 0.004, 0.0095]], 0, 18);
  A.frontSight(HG);
  turn(K, finer(P.M(hq ? '#2f3134' : '#3b3e42', 'paint'), 0.3), hq ? [[TIP + 0.0012, 0.0042], [TIP + 0.0008, 0.0135], [TIP, 0.0142], [TIP, 0.0168], [TIP + 0.0028, 0.0194], [TIP + 0.0105, 0.0194], [TIP + 0.0109, 0.0189], [TIP + 0.0121, 0.0189], [TIP + 0.0125, 0.0194], [TIP + 0.1285, 0.0194], [TIP + 0.129, 0.0189], [TIP + 0.1305, 0.0189], [TIP + 0.131, 0.0194], [TIP + 0.1685, 0.0194], [TIP + 0.1712, 0.0172], [TIP + 0.1755, 0.0165], [TIP + 0.1765, 0.0086]] : [[TIP, 0.0178], [TIP + 0.0028, 0.0194], [TIP + 0.1765, 0.0194]], 0, 24);
  K.cylinder(inset, 0.0043, 0.0043, 0.0012, 0, 0, hq ? TIP + 0.001 : TIP - 0.0004, 'z', 14);
  K.fine(() => {
    turn(K, edge, [[TIP + 0.1768, 0.0092], [TIP + 0.1768, 0.0112], [TIP + 0.1835, 0.0112], [TIP + 0.1845, 0.0092]], 0, 16);
    plate(K, metal, [[TIP + 0.1535, -0.0165], [TIP + 0.1535, -0.0212, 0.002], [TIP + 0.1705, -0.0212, 0.002], [TIP + 0.1755, -0.0165, 0.002]], 0.0082, 0, 0.0014);         // the latch
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.5; K.box(inset, 0.0022, 0.0022, 0.001, Math.cos(a) * 0.0102, Math.sin(a) * 0.0102, TIP + 0.0009, 0); }
  });

  // ---- stock on its tube: the shell round the tube with the waffle fields, web, lever, the curved butt
  A.tube(0.12);
  const shell = (k, t = 0) => both([[0.0115 * k, 0.0205 * k - t, 0.007], [0.0185 * k, 0.0125 * k, 0.006], [0.0185 * k, -0.0125 * k, 0.005], [0.0125 * k, -0.0205 * k, 0.004]], hq ? 3 : 1);
  loft(K, stock, hq ? [at(shell(0.92), 0.0945), at(shell(1), 0.0962), at(shell(1), 0.1075), at(shell(0.95), 0.1082), at(shell(0.95), 0.216), at(shell(1), 0.2168), at(shell(1), 0.2235)] : [at(shell(1), 0.0945), at(shell(0.97), 0.2235)], 0.6);
  if (hq) plate(K, poly, WEB, 0.0165, 0, 0.0022, [WEB_HOLE]); else plate(K, poly, WEB, 0.0165, 0, 0);
  plate(K, stock, [[0.2185, 0.0245, 0.003], [0.2165, 0.0275, 0.002], [0.2215, 0.0305, 0.003], [0.2275, 0.0265, 0.007], [0.2295, 0.004, 0.03], [0.2285, -0.05, 0.05], [0.2235, -0.0985, 0.004], [0.2145, -0.1, 0.004], [0.2185, -0.07, 0.02], [0.2195, -0.02, 0.02]], 0.0335, 0, 0.0026);
  K.fine(() => {
    K.profile(stock, [[0.189, -0.029], [0.2165, -0.029], [0.2165, -0.083], [0.206, -0.072], [0.189, -0.056]], 0.0055, 0, 0);     // thin web in the opening
    for (const s of S) {
      // waffle: raised fields between the shell's two bands
      for (let i = 0; i < 4; i++) { K.box(stock, 0.0026, 0.0112, 0.0205, s * 0.0174, 0.0062, 0.1235 + i * 0.0256, 0.0012); K.box(stock, 0.0026, 0.0072, 0.0205, s * 0.0174, -0.0078, 0.1235 + i * 0.0256, 0); }
      K.box(inset, 0.0014, 0.0034, 0.0165, s * 0.0077, -0.0238, 0.202, 0);                                                     // sling slot
      for (let i = 0; i < 3; i++) K.box(stock, 0.0026, 0.0026, 0.034 - i * 0.003, s * 0.0082, -0.0205 - i * 0.0056, 0.156, 0);
      K.cylinder(edge, 0.0036, 0.0036, 0.0016, s * 0.0083, -0.0245, 0.1235, 'x', 14);
    }
    plate(K, poly, [[0.1165, -0.0315], [0.1165, -0.0405, 0.003], [0.1575, -0.0485, 0.003], [0.162, -0.0425, 0.003], [0.143, -0.034]], 0.0115, 0, 0.0016);       // release lever
    K.cylinder(edge, 0.0026, 0.0026, 0.019, 0, -0.0365, 0.1235, 'x', 12);
    K.torus(edge, 0.0062, 0.0014, 0, -0.092, 0.2085, 6, 14).rotation.y = Math.PI / 2;                                                                       // sling loop at the toe
    for (let i = 0; i < 7; i++) { const y = 0.009 - i * 0.0145; K.box(poly, 0.0275, 0.0024, 0.0016, 0, y, 0.2286 - Math.max(0, -y) * 0.018 - Math.max(0, -y - 0.05) * 0.075, 0); }   // ribs of the butt
  });

  return {
    mag: A.magazine(0.106), bolt,
    muzzle: [0, BORE, TIP], eject: [0.024, BORE + 0.003, -0.113], fore: [0, BORE - 0.013, -0.305],
    ud: { grip, magHand: [-0.01, -0.0256, 0], suppressed: true, carrier, carrierTravel: 0.05, boltFire: 0 },
  };
}
