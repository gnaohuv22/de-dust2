// MP5-SD (H&K MP5SD with the retracted stock): drawn over the measured side view of the real one, 0.67 m long. The long
// smooth suppressor, the thicker ribbed handguard with the cocking tube on it, the ring front sight, the narrow stamped
// receiver with the stock rails along its sides, the diopter drum, the polymer trigger group with the finger-groove grip,
// the curved 30-round magazine and the curved butt pushed up against the receiver's end.
//
// userData contract: bolt = the cocking handle, up on the left of the tube over the handguard (hk draw: pulled back, flicked
// up, slapped; origin at its knob), mag = the curved magazine (slides straight down), fore = the support-hand point under
// the ribbed handguard, grip = right-hand block, suppressed = quiet shots, muzzle at the end cap.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): the gun dips and comes up muzzle first to show its left side, drops out of view, comes up rolled over to show the right one, drops again and is thrown up into the hands
const inspect = { dur: 7.5, up: 0.25, back: 0.35, left: [[0.07, 0], [0.32, 1], [6.6, 1], [6.98, 0]], hand: [
  [0, { at: [0.258, -0.221, -0.44], m: [0, 0.05, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [0.15, { at: [0.265, -0.275, -0.44], m: [-0.312, 0.019, -0.95], u: [0, 1, 0.1], e: [0.5, -0.6, 0.55] }],
  [0.25, { at: [0.3, -0.307, -0.45], m: [-0.594, 0.084, -0.8], u: [-0.001, 0.995, 0.104], e: [0.5, -0.6, 0.55] }],
  [0.35, { at: [0.266, -0.379, -0.43], m: [-0.717, 0.319, -0.62], u: [0.356, 0.932, 0.068], e: [0.55, -0.55, 0.5] }],
  [0.55, { at: [0.215, -0.338, -0.42], m: [-0.757, 0.473, -0.45], u: [0.53, 0.848, 0], e: [0.55, -0.55, 0.5] }],
  [0.75, { at: [0.241, -0.256, -0.43], m: [-0.819, 0.454, -0.35], u: [0.485, 0.875, 0], e: [0.55, -0.55, 0.5] }],
  [0.95, { at: [0.271, -0.204, -0.48], m: [-0.891, 0.342, -0.3], u: [0.358, 0.934, 0], e: [0.65, -0.45, 0.45] }],
  [1.15, { at: [0.293, -0.166, -0.53], m: [-0.956, 0.169, -0.24], u: [0.174, 0.985, 0], e: [0.65, -0.45, 0.45] }],
  [1.45, { at: [0.276, -0.172, -0.56], m: [-0.969, 0.085, -0.23], u: [0.087, 0.996, 0], e: [0.65, -0.45, 0.45] }],
  [1.75, { at: [0.263, -0.19, -0.56], m: [-0.974, 0.03, -0.23], u: [0.031, 1, 0], e: [0.65, -0.45, 0.45] }],
  [2.05, { at: [0.254, -0.176, -0.56], m: [-0.975, -0.025, -0.22], u: [-0.026, 1, 0], e: [0.65, -0.45, 0.45] }],
  [2.73, { at: [0.234, -0.167, -0.56], m: [-0.975, 0, -0.22], u: [0, 1, 0], e: [0.65, -0.45, 0.45] }],
  [3.4, { at: [0.228, -0.164, -0.56], m: [-0.975, 0, -0.22], u: [0, 1, 0], e: [0.65, -0.45, 0.45] }],
  [4.1, { at: [0.224, -0.179, -0.56], m: [-0.975, -0.03, -0.22], u: [-0.031, 1, 0], e: [0.65, -0.45, 0.45] }],
  [4.45, { at: [0.223, -0.183, -0.56], m: [-0.975, -0.035, -0.22], u: [-0.036, 1, 0], e: [0.65, -0.45, 0.45] }],
  [4.65, { at: [0.241, -0.23, -0.56], m: [-0.97, -0.034, -0.24], u: [-0.035, 0.999, 0], e: [0.65, -0.45, 0.45] }],
  [4.85, { at: [0.216, -0.301, -0.53], m: [-0.961, -0.093, -0.26], u: [-0.139, 0.976, 0.168], e: [0.65, -0.45, 0.45] }],
  [4.95, { at: [0.188, -0.268, -0.49], m: [-0.929, -0.122, -0.35], u: [-0.287, 0.836, 0.468], e: [0.65, -0.45, 0.45] }],
  [5.05, { at: [0.194, -0.249, -0.47], m: [-0.916, -0.024, -0.4], u: [-0.365, 0.46, 0.809], e: [0.55, -0.55, 0.5] }],
  [5.15, { at: [0.189, -0.261, -0.48], m: [-0.904, 0.151, -0.4], u: [-0.426, -0.242, 0.872], e: [0.55, -0.55, 0.5] }],
  [5.25, { at: [0.171, -0.312, -0.51], m: [-0.862, 0.357, -0.36], u: [-0.494, -0.751, 0.438], e: [0.55, -0.55, 0.5] }],
  [5.35, { at: [0.176, -0.331, -0.53], m: [-0.772, 0.531, -0.35], u: [-0.601, -0.789, 0.13], e: [0.55, -0.55, 0.5] }],
  [5.55, { at: [0.19, -0.268, -0.55], m: [-0.595, 0.697, -0.4], u: [-0.78, -0.62, 0.08], e: [0.55, -0.5, 0.55] }],
  [5.75, { at: [0.233, -0.172, -0.57], m: [-0.452, 0.738, -0.5], u: [-0.872, -0.483, 0.075], e: [0.55, -0.5, 0.55] }],
  [6.25, { at: [0.292, -0.129, -0.56], m: [-0.06, 0.766, -0.64], u: [-0.994, 0.011, 0.107], e: [0.5, -0.6, 0.5] }],
  [6.55, { at: [0.348, -0.181, -0.55], m: [0.174, 0.65, -0.74], u: [-0.95, 0.308, 0.047], e: [0.5, -0.6, 0.5] }],
  [6.65, { at: [0.406, -0.222, -0.53], m: [0.21, 0.533, -0.82], u: [-0.894, 0.444, 0.06], e: [0.5, -0.6, 0.5] }],
  [6.7, { at: [0.439, -0.279, -0.51], m: [0.219, 0.421, -0.88], u: [-0.752, 0.648, 0.123], e: [0.5, -0.6, 0.5] }],
  [6.75, { at: [0.504, -0.383, -0.49], m: [0.105, 0.378, -0.92], u: [-0.58, 0.775, 0.252], e: [0.5, -0.6, 0.5] }],
  [6.8, { at: [0.567, -0.492, -0.47], m: [-0.114, 0.291, -0.95], u: [-0.348, 0.884, 0.312], e: [0.5, -0.6, 0.55] }],
  [6.85, { at: [0.589, -0.493, -0.46], m: [-0.249, 0.127, -0.96], u: [-0.35, 0.9, 0.3], e: [0.5, -0.6, 0.55] }],
  [6.95, { at: [0.459, -0.414, -0.45], m: [-0.31, -0.038, -0.95], u: [0, 1, 0.1], e: [0.45, -0.65, 0.55] }],
  [7.05, { at: [0.348, -0.274, -0.45], m: [-0.33, 0.088, -0.94], u: [0, 1, 0.1], e: [0.45, -0.65, 0.55] }],
  [7.15, { at: [0.266, -0.198, -0.44], m: [-0.257, 0.177, -0.95], u: [0, 1, 0.1], e: [0.45, -0.65, 0.55] }],
  [7.3, { at: [0.222, -0.195, -0.44], m: [-0.06, 0.09, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [7.5, { at: [0.258, -0.221, -0.44], m: [0, 0.05, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
] };
export const view = { pos: [0.19, -0.17, -0.46], inspect };
export const dims = { overall: 0.67, barrel: 0.37 };

const BORE = 0.022;   // the outlines below have the bore at y = 0; the grip's centre comes to the usual height

// a corner polygon with rounded corners: [z, y, radius]. A convex corner tighter than the bevel stays sharp (the bevel rounds it)
function soft(pts, bevel = 0, seg = 4, hole = false) {
  const n = pts.length, out = []; let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = p[2] || 0;
    let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const convex = ((ay * bx - ax * by) * area > 0) !== hole, half = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))) / 2;
    if (!r || half > 1.5 || (convex && r <= bevel * 1.1)) { out.push([p[0], p[1]]); continue; }
    const t = Math.min(r / Math.tan(half), la * 0.48, lb * 0.48), R = t * Math.tan(half);
    const mx = ax + bx, my = ay + by, ml = Math.hypot(mx, my), d = R / Math.sin(half), cx = p[0] + mx / ml * d, cy = p[1] + my / ml * d;
    let a0 = Math.atan2(p[1] + ay * t - cy, p[0] + ax * t - cx), da = Math.atan2(p[1] + by * t - cy, p[0] + bx * t - cx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const m = Math.max(1, Math.round(seg * Math.min(1.5, Math.abs(da))));
    for (let j = 0; j <= m; j++) out.push([+(cx + Math.cos(a0 + da * j / m) * R).toFixed(5), +(cy + Math.sin(a0 + da * j / m) * R).toFixed(5)]);
  }
  return out;
}

// smooth shading across the shallow edges of an extruded part (its rounded bevels), sharp ones stay sharp
function smooth(mesh, crease = 0.72) {
  const geo = mesh.geometry, p = geo.attributes.position, nor = geo.attributes.normal, n = p.count, F = [], at = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    const f = new THREE.Vector3().crossVectors(b, c), u = f.clone().normalize(); F.push([f, u]);
  }
  const key = (i) => `${Math.round(p.getX(i) * 2e5)},${Math.round(p.getY(i) * 2e5)},${Math.round(p.getZ(i) * 2e5)}`;
  for (let i = 0; i < n; i++) { const k = key(i); if (!at.has(k)) at.set(k, []); at.get(k).push(i / 3 | 0); }
  for (let i = 0; i < n; i++) {
    const own = F[i / 3 | 0][1]; a.set(0, 0, 0);
    for (const f of at.get(key(i))) if (F[f][1].dot(own) > crease) a.add(F[f][0]);
    a.normalize(); nor.setXYZ(i, a.x, a.y, a.z);
  }
  return mesh;
}

// the pbr surfaces with a finer grain: smooth stamped steel and moulded polymer seen from close by
const FINE = new Map();
function finer(m, k) {
  if (!m.normalMap) return m;
  if (!FINE.has(m)) { const c = m.clone(); c.normalScale.multiplyScalar(k); FINE.set(m, c); }
  return FINE.get(m);
}
// polymer trigger group, grip with three finger grooves, trigger guard, trigger
const HOUSING = [[0.009, 0.0033], [-0.1369, 0.0033], [-0.1369, -0.0286, 0.0047], [-0.1309, -0.036, 0.0033], [-0.0483, -0.036], [-0.035, -0.0466], [-0.003, -0.0466, 0.0067], [0.0023, -0.0353, 0.0047], [0.009, -0.0213, 0.0033]];
const GRIP = [[-0.001, -0.0226], [-0.05, -0.0226], [-0.0486, -0.04, 0.0047], [-0.0396, -0.0519, 0.0027], [-0.031, -0.0613, 0.0073], [-0.0303, -0.0733, 0.0027], [-0.0216, -0.0823, 0.008], [-0.021, -0.0942, 0.0027], [-0.0127, -0.1026, 0.0073], [-0.0117, -0.1132, 0.0027],
  [-0.0053, -0.1195, 0.0027], [0.0403, -0.0999, 0.0033], [0.039, -0.0932, 0.0047], [0.0097, -0.0559, 0.03], [0.0023, -0.0376, 0.01]];
const GUARD = [[-0.031, -0.046], [-0.0509, -0.0693, 0.008], [-0.0656, -0.0749, 0.008], [-0.0982, -0.0749, 0.0073], [-0.1096, -0.0653, 0.006], [-0.1182, -0.034], [-0.1126, -0.034], [-0.1042, -0.0619, 0.0047], [-0.0962, -0.0699, 0.0053], [-0.0676, -0.0699, 0.006], [-0.0549, -0.0646, 0.0067], [-0.0396, -0.038]];
const TRIGGER = [[-0.0696, -0.0346], [-0.0663, -0.0466, 0.0067], [-0.0696, -0.0586, 0.0053], [-0.0776, -0.0666, 0.001], [-0.0796, -0.0646, 0.0007], [-0.0743, -0.0566, 0.0047], [-0.0723, -0.0466, 0.0053], [-0.0796, -0.0346]];
// steel: magazine well, catch behind the magazine, back plate with the stock latch, the slope at the end of the top channel
const WELL = [[-0.1375, 0.0027], [-0.1828, 0.0027], [-0.1828, -0.03, 0.0027], [-0.1802, -0.034, 0.0013], [-0.1389, -0.034]];
const CATCH = [[-0.1229, -0.0346], [-0.1409, -0.0346], [-0.1409, -0.0466, 0.002], [-0.1329, -0.05, 0.002], [-0.1289, -0.0566, 0.0017], [-0.1242, -0.0566, 0.0013], [-0.1255, -0.0473, 0.0027], [-0.1215, -0.042]];
const PLATE = [[0.0443, 0.024], [0.0576, 0.024, 0.0027], [0.0623, 0.0186, 0.002], [0.0623, -0.03, 0.0027], [0.0556, -0.036, 0.0027], [0.0063, -0.0346], [0.0063, 0.002], [0.0443, 0.002]];
const SLOPE = [[0.0283, 0.037], [0.0356, 0.037, 0.0067], [0.0503, 0.0226, 0.0027], [0.0503, 0.014], [0.0283, 0.014]];
const BUTT = [[0.0889, 0.022, 0.0053], [0.0816, 0.025, 0.0047], [0.0576, 0.025, 0.0027], [0.0563, 0.012, 0.004], [0.0656, -0.0053, 0.02], [0.0743, -0.0326, 0.0266], [0.0889, -0.0626, 0.0093], [0.1076, -0.0719, 0.0093], [0.1122, -0.0546, 0.0167], [0.0989, -0.01, 0.03]];
// rear sight: the ears beside the drum
const EAR = [[-0.003, 0.0326], [-0.0043, 0.0426, 0.0027], [-0.0117, 0.0493, 0.0047], [-0.0223, 0.0493, 0.0047], [-0.035, 0.04, 0.004], [-0.0423, 0.0373], [-0.0423, 0.0326]];

// solid extruded along the gun from the right half of its cross section [[x, y], ...] (bottom to top)
function section(K, surface, half, z0, z1) {
  const pts = [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
  const geo = K.geo(`sec${z0},${z1}:${half.join(';')}`, () => {
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false, steps: 1 });
    e.translate(0, 0, z0);
    return boxUV(e);
  });
  const m = K.mesh(geo, surface);
  return K.hq ? smooth(m) : m;
}
// body of revolution round a line along the gun: [[radius, z], ...], z ascending along the outer side
function lathe(K, surface, pts, x, y, z, sides) {
  const geo = K.geo(`lat${sides}:${pts.join(';')}`, () => {
    const l = new THREE.LatheGeometry(pts.map(([r, v]) => new THREE.Vector2(r, v)), sides);
    l.rotateX(Math.PI / 2);
    return l;
  });
  return K.mesh(geo, surface, x, y, z);
}

// white lettering (first person; transparent decals on the left side)
function marking(K, lines, w, h, x, y, z) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = Math.round(256 * h / w);
    const ctx = canvas.getContext('2d');
    for (const [text, font, color, px, py] of lines) { ctx.font = font; ctx.fillStyle = color; ctx.fillText(text, px, py); }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.62, depthWrite: false }), x, y, z);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, origin: [0, -BORE, 0] });
  const P = palette(hq), { inset } = P, M = (c, s, k) => hq ? finer(P.M(c, s), k) : P.M(c, s);
  const metal = M('#35383d', 'paint', 0.35), poly = M('#26272a', 'polymer', 0.35), supp = M('#3a3d42', 'paint', 0.2), edge = M('#4a4d53', 'paint', 0.3), black = M('#1f2023', 'polymer', 0.2);
  const seg = hq ? 5 : 2, S = [-1, 1];
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });
    return hq && bevel >= 0.0016 ? smooth(m) : m;
  };

  // suppressor: one smooth tube with a chamfered end cap, the seam ring half way
  const Z = { hand: -0.1865, front: -0.3745, end: -0.557 };
  if (hq) {
    lathe(K, supp, [[0.0178, 0], [0.0202, 0.0024], [0.0206, 0.004], [0.0206, 0.192]], 0, 0, Z.end, 40);
    lathe(K, edge, [[0.0046, 0.004], [0.0046, 0.0006], [0.0058, 0], [0.0178, 0]], 0, 0, Z.end, 40);
    K.cylinder(inset, 0.0048, 0.0048, 0.001, 0, 0, Z.end + 0.003, 'z', 20);
    for (const z of [0.0125, 0.098]) lathe(K, poly, [[0.0206, z], [0.02068, z + 0.0002], [0.02068, z + 0.0008], [0.0206, z + 0.001]], 0, 0, Z.end, 40);
  } else {
    K.cylinder(supp, 0.0206, 0.0206, Z.front - Z.end, 0, 0, (Z.front + Z.end) / 2, 'z');
    K.cylinder(edge, 0.0188, 0.0188, 0.002, 0, 0, Z.end + 0.0008, 'z');
    K.cylinder(inset, 0.0052, 0.0052, 0.001, 0, 0, Z.end - 0.0003, 'z');
  }

  // handguard: ribs all along it over a dark core, a smooth collar at each end
  const hc = (Z.hand + Z.front) / 2, hl = Z.hand - Z.front;
  if (hq) {
    const n = 38, z0 = 0.0085, p = (hl - 0.0165) / n, pts = [[0.0212, 0.0012], [0.0282, 0.0002], [0.0294, 0.0014], [0.0294, z0 - 0.0014]];
    for (let i = 0; i < n; i++) { const z = z0 + i * p; pts.push([0.0274, z], [0.0294, z + p * 0.3], [0.0294, z + p * 0.74]); }
    pts.push([0.0276, z0 + n * p], [0.0294, z0 + n * p + 0.0015], [0.0294, hl - 0.0012], [0.0282, hl], [0.015, hl]);
    lathe(K, poly, pts, 0, 0, Z.front, 22);
    K.cylinder(inset, 0.0279, 0.0279, hl - 0.014, 0, 0, hc, 'z', 22);
  } else K.cylinder(poly, 0.0294, 0.0294, hl, 0, 0, hc, 'z');

  // cocking tube on the handguard, with the slot of the handle and its rest notch
  K.cylinder(metal, 0.0088, 0.0088, hl + 0.004, 0, 0.0262, hc, 'z', 20);
  K.fine(() => {
    K.box(inset, 0.0046, 0.0032, 0.118, -0.0076, 0.0303, -0.256, 0).rotation.z = 0.95;
    K.box(inset, 0.0046, 0.0085, 0.0062, -0.0064, 0.0325, -0.202, 0).rotation.z = 0.7;
    K.cylinder(edge, 0.0092, 0.0092, 0.0025, 0, 0.0262, -0.1895, 'z', 20);
  });

  // front sight: clamp round the tube's end, the round cap, post and ring
  K.cylinder(metal, 0.0104, 0.0104, 0.0175, 0, 0.0262, -0.3672, 'z', 24);
  K.cylinder(edge, 0.0078, 0.0088, 0.0022, 0, 0.0262, -0.3768, 'z', 24);
  plate(K, metal, [[-0.3762, 0.031], [-0.3742, 0.0385, 0.004], [-0.3728, 0.043], [-0.3624, 0.043], [-0.3612, 0.0385, 0.004], [-0.3585, 0.031]], 0.0105, 0, 0.0015);
  if (hq) {
    lathe(K, metal, [[0.0114, 0.0008], [0.0114, 0.0102], [0.0106, 0.011], [0.0094, 0.011], [0.0086, 0.0102], [0.0086, 0.0008], [0.0094, 0], [0.0106, 0], [0.0114, 0.0008]], 0, 0.047, -0.3732, 28);
    K.box(edge, 0.0019, 0.0088, 0.0032, 0, 0.0426, -0.3676, 0);
    for (const s of S) K.cylinder(edge, 0.0026, 0.0026, 0.002, s * 0.0054, 0.0352, -0.3675, 'x', 12);
    K.cylinder(inset, 0.0042, 0.0042, 0.0006, 0, 0.0262, -0.3781, 'z', 16);
  } else K.torus(metal, 0.01, 0.0018, 0, 0.047, -0.3676);

  // receiver: rounded body, the narrow channel on top of it, the sloped end
  const body = hq ? [[0.0178, -0.002], [0.0196, 0.0002], [0.0202, 0.0024], [0.0202, 0.0135], [0.0196, 0.0165], [0.018, 0.0192], [0.0156, 0.0213], [0.012, 0.0226]]
    : [[0.0202, 0], [0.0202, 0.0145], [0.012, 0.0226]];
  const channel = hq ? [[0.0112, 0.018], [0.0112, 0.0292], [0.0106, 0.032], [0.009, 0.0342], [0.0066, 0.0356], [0.0034, 0.0362]] : [[0.0112, 0.018], [0.0112, 0.0325], [0.006, 0.036]];
  section(K, metal, body, -0.1868, 0.05);
  section(K, metal, channel, -0.1868, 0.0292);
  plate(K, metal, SLOPE, 0.0224, 0, 0.0026);
  K.cylinder(metal, 0.0232, 0.0232, 0.0035, 0, 0.0012, -0.1852, 'z', 28);                                 // collar against the handguard
  plate(K, metal, PLATE, 0.0385, 0, 0.0025);

  // stock rails along the receiver, the curved butt they carry
  for (const s of S) {
    K.box(edge, 0.0036, 0.0092, 0.222, s * 0.0212, 0.0106, -0.0305, 0.0013);
    K.fine(() => {
      K.box(inset, 0.0012, 0.0014, 0.196, s * 0.0205, 0.0171, -0.043, 0);
      K.box(metal, 0.0044, 0.0125, 0.012, s * 0.0214, 0.0106, 0.0525, 0.0014);
      K.box(black, 0.0012, 0.0018, 0.19, s * 0.0227, 0.0106, -0.034, 0);
    });
  }
  plate(K, poly, BUTT, 0.0395, 0, 0.0068);
  plate(K, metal, [[0.0816, 0.024, 0.0027], [0.0529, 0.024], [0.0529, 0.006], [0.0683, -0.002, 0.01], [0.0756, -0.002, 0.01]], 0.0418, 0, 0.0025);

  // magazine well, catch, polymer trigger group, grip, guard, trigger
  plate(K, metal, WELL, 0.0335, 0, 0.0025);
  plate(K, edge, CATCH, 0.012, 0, 0.0016);
  plate(K, poly, HOUSING, 0.037, 0, 0.0038);
  plate(K, poly, GRIP, 0.0318, 0, 0.0092);
  plate(K, poly, GUARD, 0.0125, 0, 0.0016);
  plate(K, edge, TRIGGER, 0.0075, 0, 0.0018);

  // diopter rear sight: base, ears, the tilted drum
  K.box(metal, 0.0215, 0.0062, 0.041, 0, 0.0375, -0.0238, 0.0016);
  for (const s of S) plate(K, metal, EAR, 0.0032, s * 0.0118, 0.001);
  const drum = K.group(0, 0.0412, -0.0162);
  drum.obj.rotation.x = 0.42;
  drum.cylinder(black, 0.0098, 0.0098, 0.0125, 0, 0.0035, 0, 'y', 26);
  drum.fine(() => {
    drum.cylinder(edge, 0.0074, 0.0088, 0.0016, 0, 0.0105, 0, 'y', 26);
    drum.cylinder(inset, 0.003, 0.003, 0.0006, 0, 0.0115, 0, 'y', 14);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a);
      drum.cylinder(edge, 0.0036, 0.0036, 0.001, sx * 0.0096, 0.0045, cz * 0.0096, i % 2 ? 'x' : 'z', 14);
      drum.cylinder(inset, 0.0014 + i * 0.0002, 0.0014 + i * 0.0002, 0.0012, sx * 0.0098, 0.0045, cz * 0.0098, i % 2 ? 'x' : 'z', 10);
    }
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) * Math.PI / 6; drum.box(inset, 0.0011, 0.0022, 0.0011, Math.sin(a) * 0.0096, 0.0088, Math.cos(a) * 0.0096, 0); }
  });

  K.fine(() => {
    for (const s of S) {
      const pin = (z, y, x, r = 0.0036) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 14); K.cylinder(inset, r * 0.45, r * 0.45, 0.002, s * x, y, z, 'x', 6); };
      for (const [z, y] of [[-0.1309, -0.0153], [-0.1322, -0.0286], [0.001, -0.01]]) pin(z, y, 0.0187);
      for (const [z, y] of [[-0.1732, -0.0047], [-0.1465, -0.0047]]) pin(z, y, 0.0169, 0.003);
      pin(0.0555, -0.022, 0.0194, 0.0044); pin(0.0265, -0.0165, 0.0194, 0.003);
      pin(-0.0327, 0.0392, 0.0134, 0.0032);
      // stampings: ribs of the magazine well, the panel and the diagonal rib of the trigger group
      for (let i = 0; i < 3; i++) K.box(edge, 0.0016, 0.0014, 0.032, s * 0.0168, -0.0125 - i * 0.0062, -0.161, 0.0004);
      K.box(poly, 0.002, 0.0026, 0.064, s * 0.0186, -0.0148, -0.0875, 0.0006).rotation.x = -0.32;
      K.box(poly, 0.0018, 0.0022, 0.106, s * 0.0186, -0.0308, -0.071, 0.0006);
      K.box(inset, 0.0012, 0.0012, 0.142, s * 0.0186, 0.0008, -0.0635, 0);
      K.box(inset, 0.0011, 0.017, 0.0011, s * 0.0186, -0.0072, -0.0238, 0);
      K.box(inset, 0.0011, 0.0011, 0.029, s * 0.0186, -0.0152, -0.0095, 0);
      // stock latch: the bright bars behind the trigger group
      K.box(edge, 0.0016, 0.0042, 0.03, s * 0.0194, -0.0072, 0.0425, 0.0006);
      K.box(inset, 0.0012, 0.0022, 0.046, s * 0.0193, -0.0274, 0.034, 0);
      // claw-mount lugs on the top channel
      for (const z of [-0.155, -0.104]) K.box(metal, 0.0032, 0.0042, 0.0135, s * 0.0112, 0.0327, z, 0.001);
    }
    // butt plate: ridges across its back
    for (let i = 0; i < 9; i++) { const t = i / 8, z = 0.0966 + t * 0.0136, y = -0.003 - t * 0.046; K.box(black, 0.026, 0.0016, 0.0016, 0, y, z, 0).rotation.x = 0.3; }
    K.box(edge, 0.0072, 0.0025, 0.0165, 0, 0.0366, -0.098, 0.0008);                                          // clip on the channel
    for (const z of [-0.165, -0.131, -0.072]) K.box(inset, 0.0075, 0.0012, 0.011, 0, 0.0357, z, 0);
    // ejection port on the right with the bolt in it
    K.box(inset, 0.0022, 0.0118, 0.054, 0.0181, 0.0192, -0.112, 0).rotation.z = 0.72;
    K.box(edge, 0.0022, 0.0078, 0.042, 0.0186, 0.0196, -0.115, 0.0007).rotation.z = 0.72;
    // selector: disc and lever on the left, its stub on the right
    const [sz, sy] = [-0.0509, -0.0167];
    K.cylinder(edge, 0.0062, 0.0062, 0.0022, -0.0192, sy, sz, 'x', 20);
    K.cylinder(edge, 0.0044, 0.0044, 0.0022, 0.0192, sy, sz, 'x', 16);
    const lever = K.box(edge, 0.0024, 0.0052, 0.0195, -0.0208, sy - 0.0022, sz - 0.0078, 0.0011); lever.rotation.x = -0.28;
    marking(K, [['S', 'bold 60px monospace', '#d8dcd8', 20, 60], ['E', 'bold 60px monospace', '#c8453a', 105, 100], ['F', 'bold 60px monospace', '#c8453a', 195, 150]], 0.0145, 0.0095, -0.01875, sy + 0.0105, sz - 0.004);
    marking(K, [['MP5 SD', 'bold 50px monospace', '#c9cdc8', 6, 44], ['Kal. 9 mm x 19', '25px monospace', '#c9cdc8', 6, 78]], 0.034, 0.0115, -0.01157, 0.0285, -0.062);
  });

  // cocking handle: the animated bolt, origin at the knob
  const B = K.group(-0.0185, 0.0372, -0.268);
  const stem = B.cylinder(edge, 0.0034, 0.0034, 0.015, 0.0062, -0.0048, 0, 'y', 14); stem.rotation.z = 0.95;
  if (hq) { const k = B.cylinder(black, 0.0056, 0.0045, 0.0125, -0.0012, 0.001, 0, 'y', 20); k.rotation.z = 0.95; B.ellipsoid(black, [-0.0062, 0.0046, 0], [0.0056, 0.0056, 0.0056]); }
  else B.box(black, 0.013, 0.011, 0.011, -0.002, 0.001, 0);

  // curved magazine: it follows an arc forward, raised bands on its sides, floor plate square to its end
  const top = [-0.1618, -0.0226], H = 0.14, BEND = -0.049;
  const Mg = K.group(0, top[1], top[0]);
  const at = (t, v) => { const dz = 1.8 * BEND * Math.pow(t, 0.8), l = Math.hypot(H, dz), ny = dz / l, nz = H / l; return [BEND * Math.pow(t, 1.8) + v * nz, -H * t + v * ny]; };
  const T = hq ? [0, 0.14, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 1] : [0, 0.35, 0.7, 1];
  const strip = (a, b, t0 = 0, t1 = 1) => { const k = T.map(t => t0 + (t1 - t0) * t); return [...k.map(t => at(t, a)), ...k.reverse().map(t => at(t, b))]; };
  plate(Mg, supp, strip(-0.0158, 0.0158), 0.0262, 0, 0.0036);
  const end = at(1, 0), tilt = Math.atan2(1.8 * BEND, H);
  Mg.box(supp, 0.0276, 0.0072, 0.0333, 0, end[1] + 0.001, end[0], 0.0018).rotation.x = -tilt;
  Mg.fine(() => {
    for (const s of S) {
      Mg.profile(supp, strip(-0.0062, 0.0062, 0.24, 0.93), 0.0022, s * 0.0131, 0.0008, [], { exact: true });
      for (const [a, b] of [[-0.0067, -0.0062], [0.0062, 0.0067]]) Mg.profile(inset, strip(a, b, 0.24, 0.93), 0.0008, s * 0.0131, 0);
    }
    Mg.box(inset, 0.0268, 0.0009, 0.0322, 0, at(0.967, 0)[1], at(0.967, 0)[0], 0).rotation.x = -tilt;
  });

  const y = (v) => v + BORE, [gz, gy] = [0, -0.0766];
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, y(0), Z.end], eject: [0.024, y(0.02), -0.112], fore: [0, y(-0.0294), -0.278],
    ud: { grip: { y: y(gy), z: gz, rx: -0.44, w: 0.032, h: 0.084, d: 0.042 }, magHand: [-0.004, -0.082, -0.018], suppressed: true },
  };
}
