// PP-19 Bizon: drawn over the measured side views of the real one, 0.69 m long with the stock unfolded. The AK receiver
// with its smooth dust cover, the handguard with three oblong holes and the step in its underside, the front sight tower
// close behind the flared flash hider, the notch sight on the rear block, the 64-round helical magazine (a plain cylinder
// with a wider front cap) slung under the barrel, the triangular side-folding stock of two pressed arms and the AK grip.
//
// userData contract: bolt = the charging handle on the right (side draw, cycles with every shot, origin at the knob),
// mag = the helical magazine (hinges off forward and down: magDir), fore = under the magazine tube (support hand),
// grip = right-hand block, muzzle = tip of the flash hider, eject = the port in the cover.
import * as THREE from 'three';
import { makeKit, palette } from './geom.js';

// the inspect (CS2's): turned to show its left side, muzzle down; then rolled right over to show the ejection port side, muzzle up, and back. Keys: SPIN in twirl.js
const inspect = { dur: 4.4, up: 0.25, back: 0.3, hand: [
  [0, { at: [0.19, -0.17, -0.36], m: [-0.15, -0.02, -1], u: [0.1, 1, 0], e: [0.45, -0.65, 0.6] }],
  [0.2, { at: [0.178, -0.177, -0.35], m: [-0.35, -0.16, -0.92], u: [0.03, 0.98, -0.2], e: [0.5, -0.6, 0.6] }],
  [0.35, { at: [0.143, -0.167, -0.35], m: [-0.65, -0.36, -0.67], u: [-0.12, 0.92, -0.35], e: [0.65, -0.45, 0.55] }],
  [0.5, { at: [0.122, -0.145, -0.34], m: [-0.74, -0.42, -0.53], u: [-0.2, 0.9, -0.4], e: [0.72, -0.42, 0.55] }],
  [0.7, { at: [0.108, -0.13, -0.338], m: [-0.79, -0.41, -0.45], u: [-0.2, 0.9, -0.42], e: [0.72, -0.45, 0.5] }],
  [0.95, { at: [0.102, -0.122, -0.337], m: [-0.805, -0.4, -0.435], u: [-0.2, 0.9, -0.42], e: [0.72, -0.45, 0.5] }],
  [2.1, { at: [0.101, -0.124, -0.337], m: [-0.8, -0.41, -0.435], u: [-0.2, 0.89, -0.43], e: [0.72, -0.45, 0.5] }],
  [2.55, { at: [0.1, -0.12, -0.335], m: [-0.805, -0.39, -0.44], u: [-0.2, 0.9, -0.42], e: [0.72, -0.45, 0.5] }],
  [2.7, { at: [0.104, -0.11, -0.328], m: [-0.795, -0.35, -0.49], u: [-0.22, 0.92, -0.33], e: [0.75, -0.4, 0.5] }],
  [2.8, { at: [0.111, -0.09, -0.312], m: [-0.77, -0.28, -0.57], u: [-0.35, 0.94, 0], e: [0.8, -0.25, 0.5] }],
  [2.9, { at: [0.115, -0.062, -0.3], m: [-0.73, -0.17, -0.66], u: [-0.57, 0.66, 0.46], e: [0.8, -0.25, 0.5] }],
  [3, { at: [0.13, -0.06, -0.29], m: [-0.79, -0.02, -0.6], u: [-0.57, 0.3, 0.77], e: [0.8, -0.25, 0.5] }],
  [3.12, { at: [0.127, -0.058, -0.28], m: [-0.8, 0.02, -0.6], u: [-0.6, -0.02, 0.8], e: [0.8, -0.2, 0.5] }],
  [3.3, { at: [0.12, -0.054, -0.275], m: [-0.8, 0.035, -0.6], u: [-0.61, -0.19, 0.77], e: [0.8, -0.2, 0.5] }],
  [3.62, { at: [0.119, -0.052, -0.275], m: [-0.8, 0.035, -0.59], u: [-0.61, -0.21, 0.77], e: [0.8, -0.2, 0.5] }],
  [3.75, { at: [0.136, -0.068, -0.29], m: [-0.79, 0.03, -0.61], u: [-0.6, 0.1, 0.78], e: [0.8, -0.2, 0.5] }],
  [3.9, { at: [0.158, -0.09, -0.32], m: [-0.68, -0.05, -0.73], u: [-0.68, 0.38, 0.6], e: [0.7, -0.35, 0.55] }],
  [4, { at: [0.168, -0.145, -0.345], m: [-0.58, -0.08, -0.8], u: [-0.4, 0.86, 0.25], e: [0.6, -0.5, 0.55] }],
  [4.1, { at: [0.168, -0.182, -0.35], m: [-0.41, -0.09, -0.91], u: [0, 0.99, -0.1], e: [0.5, -0.6, 0.6] }],
  [4.4, { at: [0.19, -0.175, -0.355], m: [-0.15, -0.01, -1], u: [0.15, 1, 0], e: [0.45, -0.65, 0.6] }],
] };
export const view = { pos: [0.19, -0.19, -0.5], inspect };
export const dims = { overall: 0.69, barrel: 0.23 };

const BORE = 0.03;   // the outlines below have the bore at y = 0; the grip's centre comes to the usual height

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
const RECEIVER = [[0.035, 0.0095], [-0.1962, 0.0108], [-0.1962, -0.0083, 0.002], [-0.1242, -0.0097], [-0.1242, -0.0272, 0.001], [0.0193, -0.0278], [0.035, -0.0267, 0.0015]];
const COVER = [[0.0297, 0.0077], [0.0287, 0.0143, 0.0075], [0.0168, 0.0227, 0.01], [-0.1812, 0.0232], [-0.1812, 0.0077]];                       // the wider foot of the dust cover
const RIDGE = [[0.0188, 0.0182], [0.0075, 0.0293, 0.0125], [-0.005, 0.0343, 0.0125], [-0.1812, 0.035], [-0.1812, 0.0182]];                     // and its rounded back
const BLOCK = [[-0.1802, 0.0348, 0.0015], [-0.1972, 0.0358, 0.0015], [-0.1972, -0.0088, 0.0015], [-0.1812, -0.0092, 0.0015]];                               // rear sight block
const SIGHT = [[-0.1762, 0.0338], [-0.1762, 0.0403, 0.002], [-0.1842, 0.0423, 0.0025], [-0.2142, 0.0438, 0.002], [-0.2242, 0.0423, 0.0025], [-0.2252, 0.0338]];
const TOP_GUARD = [[-0.1962, 0.0267], [-0.1962, 0.035, 0.0013], [-0.3612, 0.036, 0.0013], [-0.3612, 0.0267]];
const GUARD_SIDE = [[-0.1962, 0.0283], [-0.3612, 0.0288], [-0.3578, 0.0108, 0.001], [-0.3493, 0.0092, 0.0015], [-0.3402, -0.0027, 0.0035], [-0.2212, -0.0033, 0.01], [-0.2012, -0.0092, 0.0015], [-0.1962, -0.0092]];
const STEP = [[-0.1962, 0.0253], [-0.2502, 0.0253, 0.002], [-0.2442, -0.0023], [-0.2212, -0.003, 0.01], [-0.2012, -0.0088], [-0.1962, -0.0088]];       // the thicker rear part of the handguard
const HOLES = [[[-0.2547, 0.0228, 0.0047], [-0.2787, 0.0228, 0.0047], [-0.2787, 0.0128, 0.0047], [-0.2547, 0.0128, 0.0047]], [[-0.2905, 0.0228, 0.0047], [-0.3145, 0.0228, 0.0047], [-0.3145, 0.0128, 0.0047], [-0.2905, 0.0128, 0.0047]], [[-0.3255, 0.0228, 0.0047], [-0.3495, 0.0228, 0.0047], [-0.3495, 0.0128, 0.0047], [-0.3255, 0.0128, 0.0047]]];
const TOWER = [[-0.3598, 0.0092], [-0.3612, 0.0288, 0.0025], [-0.3652, 0.0348], [-0.3757, 0.0348], [-0.3772, 0.0283, 0.005], [-0.3817, 0.0097, 0.0015], [-0.3832, 0.0053, 0.0015], [-0.3832, -0.0103, 0.002], [-0.3717, -0.0103, 0.002], [-0.3697, -0.0047, 0.002], [-0.3392, -0.0037, 0.001], [-0.3392, 0.0057, 0.002], [-0.3488, 0.0092]];
const TOWER_HOLE = [[-0.3648, 0.0262, 0.002], [-0.3737, 0.0262, 0.002], [-0.3752, 0.0198, 0.002], [-0.3642, 0.0198, 0.002]];
const EAR = [[-0.3622, 0.0318], [-0.3632, 0.0438, 0.0025], [-0.3657, 0.0493, 0.002], [-0.3747, 0.0493, 0.0025], [-0.3767, 0.0438, 0.002], [-0.3762, 0.0318]];
const CATCH = [[-0.0912, -0.0272], [-0.1117, -0.0272], [-0.1117, -0.0493, 0.0025], [-0.1067, -0.0548, 0.0015], [-0.0927, -0.0548, 0.002]];
const PADDLE = [[-0.1082, -0.0532], [-0.1052, -0.0598, 0.0025], [-0.1028, -0.0703, 0.0008], [-0.1052, -0.0708, 0.0008], [-0.1092, -0.0607, 0.0025], [-0.1122, -0.0522]];
const GUARD = [[-0.0343, -0.0272], [-0.0358, -0.0558, 0.0065], [-0.0467, -0.0683, 0.006], [-0.0687, -0.0668, 0.005], [-0.0927, -0.0578, 0.002], [-0.0927, -0.0532], [-0.0677, -0.0628, 0.005], [-0.0487, -0.0643, 0.005], [-0.0395, -0.0542, 0.005], [-0.0383, -0.0272]];
const TRIGGER = [[-0.0477, -0.0267], [-0.0467, -0.0393, 0.0075], [-0.0522, -0.0503, 0.005], [-0.0632, -0.0563, 0.0008], [-0.0642, -0.0542, 0.0008], [-0.0562, -0.0478, 0.004], [-0.0522, -0.0382, 0.0075], [-0.0562, -0.0267]];
const GRIP = [[0.0193, -0.0267], [-0.0368, -0.0267], [-0.0363, -0.0493, 0.006], [-0.0242, -0.0622, 0.0125], [-0.0007, -0.1237, 0.0125], [0.0038, -0.1413, 0.0085], [0.0458, -0.1273, 0.008], [0.0208, -0.0628, 0.02], [0.0148, -0.0493, 0.01], [0.0198, -0.0382, 0.005]];
const PANEL = [[0.0068, -0.0522, 0.0015], [-0.0127, -0.0522, 0.0015], [0.0028, -0.1247, 0.0015], [0.0368, -0.1143, 0.0015]];
// stock (unfolded): the two pressed arms and the butt plate, metres from the bore
const ARM_TOP = [[0.041, 0.0005], [0.258, 0.0035], [0.258, -0.0095], [0.041, -0.0125]];
const ARM_LOW = [[0.041, -0.0125], [0.058, -0.0145, 0.01], [0.262, -0.0885], [0.262, -0.1025], [0.062, -0.0295, 0.01], [0.041, -0.0275]];
const BUTT = [[0.2495, 0.0072, 0.005], [0.267, 0.0085, 0.007], [0.2718, -0.004, 0.02], [0.2692, -0.047, 0.15], [0.2755, -0.093, 0.02], [0.2745, -0.1055, 0.007], [0.2575, -0.1045, 0.006], [0.2535, -0.092, 0.02], [0.2535, -0.047, 0.15], [0.2505, -0.006, 0.02]];

// body of revolution round a line along the gun: [[radius, z], ...], z ascending along the outer side
function lathe(K, surface, pts, x, y, z, sides) {
  const geo = K.geo(`lat${sides}:${pts.join(';')}`, () => {
    const l = new THREE.LatheGeometry(pts.map(([r, v]) => new THREE.Vector2(r, v)), sides);
    l.rotateX(Math.PI / 2);
    return l;
  });
  return K.mesh(geo, surface, x, y, z);
}

// white round counts on the magazine tube (first person; a transparent decal)
function count(K, text, x, y, z, tilt) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#d2d6d0'; ctx.font = 'bold 28px monospace'; ctx.fillText('\u2022' + text, 2, 26);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.012, 0.006), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.7, depthWrite: false }), x, y, z);
    label.rotation.set(0, Math.sign(x) * Math.PI / 2, 0); label.rotateX(-tilt);
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, origin: [0, -BORE, 0] });
  const P = palette(hq), { inset } = P, M = (c, s, k) => hq ? finer(P.M(c, s), k) : P.M(c, s);
  const metal = M('#303338', 'paint', 0.35), cover = M('#3b3e43', 'paint', 0.2), poly = M('#26272a', 'polymer', 0.4), tube = M('#3a3b3d', 'paint', 0.2);
  const edge = M('#4c4f55', 'paint', 0.3), black = M('#1f2023', 'polymer', 0.2);
  const seg = hq ? 5 : 1, S = [-1, 1];
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });
    return hq && bevel >= 0.0016 ? smooth(m) : m;
  };

  // receiver, dust cover, rear sight block
  plate(K, metal, RECEIVER, 0.0345, 0, 0.0018);
  plate(K, cover, COVER, 0.0325, 0, 0.0045);
  plate(K, cover, RIDGE, 0.0262, 0, 0.0076);
  plate(K, metal, BLOCK, 0.0372, 0, 0.0022);

  // handguard: polymer sides with three holes, the gas tube seen through them, the upper cover
  plate(K, poly, GUARD_SIDE, 0.0385, 0, 0.003, hq ? HOLES : []);
  plate(K, poly, TOP_GUARD, 0.0325, 0, 0.0045);
  if (hq) { plate(K, poly, STEP, 0.0415, 0, 0.0024); K.cylinder(inset, 0.0068, 0.0068, 0.112, 0, 0.0172, -0.299, 'z', 16); K.cylinder(edge, 0.0065, 0.0065, 0.2, 0, 0, -0.305, 'z', 16); }
  else for (const h of HOLES) K.box(inset, 0.0392, 0.0095, 0.022, 0, 0.0177, (h[0][0] + h[1][0]) / 2);

  // front sight tower with its ears and post, barrel, flared flash hider with a real mouth
  plate(K, metal, TOWER, 0.0172, 0, 0.0018, hq ? [TOWER_HOLE] : []);
  for (const s of S) plate(K, metal, EAR, 0.0034, s * 0.0076, 0.001);
  K.cylinder(edge, 0.0013, 0.0019, 0.0105, 0, 0.0412, -0.3628, 'y', 10);
  K.cylinder(metal, 0.0112, 0.0112, 0.021, 0, 0, -0.3735, 'z', 24);
  K.cylinder(edge, 0.0064, 0.0064, 0.03, 0, 0, -0.39, 'z', 18);
  if (hq) {
    lathe(K, metal, [[0.0002, 0.016], [0.0058, 0.016], [0.0062, 0.001], [0.0086, 0], [0.0104, 0.0004], [0.0108, 0.0016], [0.0106, 0.0062], [0.0092, 0.014], [0.0078, 0.024], [0.0076, 0.029], [0.0086, 0.031], [0.0086, 0.036], [0.0064, 0.0375]], 0, 0, -0.425, 28);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3, b = K.box(inset, 0.003, 0.0031, 0.0155, Math.cos(a) * 0.0075, Math.sin(a) * 0.0075, -0.4075, 0); b.rotation.order = 'ZYX'; b.rotation.z = a; b.rotation.y = -0.14; }
  } else { K.cylinder(metal, 0.0074, 0.0106, 0.036, 0, 0, -0.407, 'z'); K.cylinder(inset, 0.006, 0.006, 0.001, 0, 0, -0.4249, 'z'); }

  // rear sight: base on the block, leaf with its slider, the notch plate, round ears at both ends
  plate(K, metal, SIGHT, 0.0205, 0, 0.0018);
  K.box(edge, 0.0112, 0.0024, 0.046, 0, 0.0448, -0.1955, 0.0008).rotation.x = -0.05;
  for (const s of S) K.box(metal, 0.0052, 0.0135, 0.0026, s * 0.0044, 0.0462, -0.1725, 0.0006);
  K.box(metal, 0.014, 0.0072, 0.0026, 0, 0.0428, -0.1725, 0);
  K.fine(() => {
    K.cylinder(edge, 0.0042, 0.0042, 0.0235, 0, 0.0428, -0.2125, 'x', 18);
    K.cylinder(edge, 0.0036, 0.0036, 0.0225, 0, 0.0462, -0.1782, 'x', 18);
    K.box(edge, 0.0165, 0.0046, 0.0068, 0, 0.0455, -0.1935, 0.0014);
    for (let i = 0; i < 5; i++) K.box(inset, 0.0072, 0.0006, 0.0008, 0, 0.0463 - i * 0.0001, -0.201 - i * 0.0032, 0);
  });

  // AK grip with its chequered panels, trigger, guard, magazine catch
  plate(K, poly, GRIP, 0.0318, 0, 0.007);
  plate(K, metal, GUARD, 0.0145, 0, 0.0012);
  plate(K, edge, TRIGGER, 0.0072, 0, 0.0016);
  plate(K, metal, CATCH, 0.0215, 0, 0.0018);
  plate(K, edge, PADDLE, 0.0135, 0, 0.0012);

  // stock: hinge block, arms with the pressed channel in their sides, butt plate
  K.box(metal, 0.031, 0.0345, 0.0125, 0, -0.0105, 0.0395, 0.002);
  plate(K, metal, ARM_TOP, 0.0145, 0, 0.0024);
  plate(K, metal, ARM_LOW, 0.0145, 0, 0.0024);
  plate(K, black, BUTT, 0.0262, 0, 0.0028);

  K.fine(() => {
    const rivet = (s, x, z, y, r = 0.0031, m = edge) => K.cylinder(m, r, r * 0.8, 0.0014, s * x, y, z, 'x', 14).rotation.z = s * Math.PI / 2;
    for (const s of S) {
      for (const [z, y] of [[-0.185, 0.0077], [-0.1702, 0.0077], [0.0188, 0.0063], [0.0153, -0.0192], [-0.0125, -0.0063]]) rivet(s, 0.0177, z, y);
      for (const [z, y] of [[-0.1852, -0.0018], [-0.1562, -0.0018], [-0.1362, -0.0018], [-0.05, -0.0192], [-0.1062, -0.0152]]) rivet(s, 0.0177, z, y, 0.0025);
      K.box(inset, 0.0009, 0.0012, 0.212, s * 0.0175, 0.0088, -0.076, 0);                                   // seam under the dust cover
      K.box(cover, 0.0016, 0.0022, 0.178, s * 0.0159, 0.0208, -0.09, 0.0006);                               // pressed line along the cover
      K.box(inset, 0.0009, 0.0011, 0.158, s * 0.0162, 0.0266, -0.278, 0);                                   // seam of the upper handguard
      // side panels of the grip: a recess with raised chequering
      plate(K, black, PANEL, 0.0012, s * 0.0157, 0);
      for (let i = 0; i < 9; i++) { const t = i / 8, a = [[0.0038, -0.0548], [0.0333, -0.1133]], b = [[-0.0102, -0.0548], [0.0053, -0.1222]]; const p = [0, 1].map(j => [a[j][0] + (b[j][0] - a[j][0]) * t, a[j][1] + (b[j][1] - a[j][1]) * t]);
        const dz = p[1][0] - p[0][0], dy = p[1][1] - p[0][1]; K.box(poly, 0.0009, 0.0011, Math.hypot(dz, dy), s * 0.0161, (p[0][1] + p[1][1]) / 2, (p[0][0] + p[1][0]) / 2, 0).rotation.x = -Math.atan2(dy, dz); }
      // channels pressed in the stock arms, the pivots of the butt plate and of the hinge
      K.box(black, 0.0009, 0.0038, 0.17, s * 0.0075, -0.0047, 0.152, 0).rotation.x = -0.0138;
      K.box(black, 0.0009, 0.0038, 0.165, s * 0.0075, -0.0575, 0.16, 0).rotation.x = 0.348;
      K.cylinder(edge, 0.0036, 0.0036, 0.0014, s * 0.0131, -0.0035, 0.2585, 'x', 16); K.cylinder(edge, 0.0036, 0.0036, 0.0014, s * 0.0131, -0.0945, 0.261, 'x', 16);
      K.cylinder(edge, 0.0042, 0.0042, 0.0012, s * 0.0157, -0.0065, 0.0395, 'x', 18); K.cylinder(inset, 0.0018, 0.0018, 0.0016, s * 0.0157, -0.0065, 0.0395, 'x', 6);
      K.cylinder(edge, 0.0024, 0.0024, 0.0184, 0, 0.0286, -0.3628, 'x', 12);
    }
    // left side: the rail plate for a scope mount with its bright rivets
    plate(K, edge, [[-0.1262, -0.0143, 0.0015], [-0.0087, -0.0178, 0.001], [-0.0087, -0.0227, 0.001], [-0.0862, -0.0243], [-0.0938, -0.0272, 0.0015], [-0.1202, -0.0272, 0.0015], [-0.1262, -0.0227, 0.0015]], 0.0036, -0.0182, 0.001);
    for (const [z, y] of [[-0.1112, -0.0208], [-0.0978, -0.0208], [-0.0562, -0.0208], [-0.0212, -0.0205]]) rivet(-1, 0.0202, z, y, 0.0024);
    // sling loop on the block, latch of the handguard, knob of the cover at the back, lug of the magazine under the barrel
    K.tube(edge, [[-0.0182, 0.004, -0.189], [-0.0225, 0.001, -0.188], [-0.0225, -0.012, -0.184], [-0.0182, -0.0145, -0.1825]], 0.0013);
    K.box(edge, 0.0145, 0.0036, 0.0235, 0, 0.0368, -0.331, 0.0012);
    K.cylinder(edge, 0.0024, 0.0024, 0.0165, 0, 0.0382, -0.3225, 'x', 12);
    K.box(edge, 0.0092, 0.0092, 0.0066, 0, 0.0142, 0.029, 0.0014);
    K.box(metal, 0.0112, 0.0135, 0.0125, 0, -0.0085, -0.343, 0.0016);
    // right side: the port with the bolt in it, the long safety lever
    K.box(inset, 0.0015, 0.0125, 0.071, 0.0161, 0.0162, -0.125, 0.0006);
    K.box(edge, 0.0018, 0.0082, 0.046, 0.0163, 0.0162, -0.1345, 0.0007);
    plate(K, edge, [[-0.0182, 0.0013, 0.0025], [-0.0262, 0.0092, 0.0035], [-0.0562, 0.0128, 0.0025], [-0.1112, 0.0187], [-0.1182, 0.0163, 0.0008], [-0.1182, 0.0103, 0.0008], [-0.0338, -0.0057, 0.0025], [-0.0237, -0.0073, 0.003]], 0.0022, 0.0186, 0.0008);
    K.cylinder(metal, 0.0066, 0.0066, 0.0016, 0.0202, 0, -0.0268, 'x', 20);
    K.box(edge, 0.0052, 0.0072, 0.0032, 0.0212, 0.0136, -0.1163, 0.0008);
  });
  // (the low model keeps the port as one dark strip)
  if (!hq) K.box(inset, 0.0336, 0.011, 0.07, 0.0006, 0.0162, -0.125);

  // charging handle: the animated bolt, stem out of the port and the swept-back knob
  const B = K.group(0.0335, 0.0172, -0.1255);
  B.box(edge, 0.0145, 0.0068, 0.0098, -0.0092, 0, 0.001, 0.0016);
  if (hq) { B.cylinder(edge, 0.0052, 0.0042, 0.0115, 0.0008, 0.0003, 0, 'x', 18); B.ellipsoid(edge, [0.0062, 0.0004, 0], [0.0044, 0.0058, 0.0058]); }
  else B.box(edge, 0.012, 0.0095, 0.0095, 0.001, 0, 0);

  // helical magazine: smooth tube, wider front cap with a recessed winding knob, collar and neck at the back
  const my = -0.0398, z0 = -0.3712, z1 = -0.1235, Mg = K.group(0, my, -0.215), rel = (z) => z + 0.215;
  if (hq) {
    lathe(Mg, tube, [[0.0238, 0], [0.0262, 0.0006], [0.0272, 0.0022], [0.0272, 0.0192], [0.0264, 0.0204], [0.0256, 0.0206], [0.0256, 0.2365], [0.0264, 0.2372], [0.0266, 0.2384], [0.0266, 0.2462], [0.0254, 0.2477], [0.0002, 0.2477]], 0, 0, rel(z0), 44);
    lathe(Mg, black, [[0.0002, 0.0062], [0.0228, 0.0062], [0.0232, 0.0008], [0.024, 0]], 0, 0, rel(z0), 44);
    lathe(Mg, edge, [[0.0002, 0.0012], [0.0082, 0.0012], [0.0095, 0.0026], [0.0095, 0.0062]], 0, 0, rel(z0), 24);
    const bar = Mg.box(edge, 0.0375, 0.0072, 0.0036, 0, 0, rel(z0) + 0.0032, 0.0014); bar.rotation.z = 0.6;
    Mg.cylinder(inset, 0.0021, 0.0021, 0.001, 0, 0, rel(z0) + 0.001, 'z', 12);
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + 0.31; Mg.box(inset, 0.0018, 0.0014, 0.0022, Math.cos(a) * 0.026, Math.sin(a) * 0.026, rel(z0) + 0.0201, 0).rotation.z = a; }   // tabs of the cap
    for (const s of S) {
      Mg.cylinder(edge, 0.0022, 0.0022, 0.0014, s * 0.0238, 0.0102, rel(z0) + 0.027, 'x', 12).rotation.z = s * (Math.PI / 2 + 0.4);
      for (const [i, text] of ['64', '44', '24', '4'].entries()) count(Mg, text, s * 0.0242, 0.0096, rel(z0) + 0.036 + i * 0.058, 0.38);
    }
    Mg.box(metal, 0.0105, 0.0075, 0.0165, 0, 0.0262, rel(z0) + 0.0118, 0.0014);                              // hook that hangs in the lug under the barrel
    Mg.box(metal, 0.0105, 0.0052, 0.0098, 0, -0.0268, rel(z1) - 0.0085, 0.0014);
  } else {
    Mg.cylinder(tube, 0.0258, 0.0258, z1 - z0, 0, 0, rel((z0 + z1) / 2), 'z');
    Mg.cylinder(tube, 0.0275, 0.0275, 0.021, 0, 0, rel(z0) + 0.0095, 'z');
    Mg.cylinder(black, 0.0232, 0.0232, 0.001, 0, 0, rel(z0) - 0.0013, 'z');
  }
  Mg.cylinder(metal, 0.0205, 0.0225, 0.0135, 0, 0.0005, rel(z1) + 0.0062, 'z', 30);
  Mg.box(metal, 0.0225, 0.0225, 0.0165, 0, 0.0125, rel(z1) + 0.0075, 0.002);

  const y = (v) => v + BORE, dl = Math.hypot(1, 0.3), [gz, gy] = [0.0018, -0.0793];
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, y(0), -0.4252], eject: [0.024, y(0.018), -0.125], fore: [0, y(my - 0.0258), -0.268],
    ud: { grip: { y: y(gy), z: gz, rx: -0.39, w: 0.032, h: 0.092, d: 0.043 }, magHand: [0, -0.03, -0.03], magDir: [0, -1 / dl, -0.3 / dl] },
  };
}
