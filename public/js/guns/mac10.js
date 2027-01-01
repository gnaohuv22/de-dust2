// MAC-10 (Ingram M10): drawn over the measured side view of the real one, receiver 0.226 m long. A folded sheet-steel box:
// the upper with its two pressed stiffening ribs, the wider lower wrapped round it with the slanted step at the back, the
// magazine housing with the hand-filling back strap, the wire stock folded over the top and the webbing hand strap that
// hangs from the front.
//
// userData contract: bolt = the round cocking knob on top (draw / empty reload pull it back along its slot, every shot
// cycles it), mag = the long stick magazine in the grip (straight down), fore = under the front of the receiver (support
// hand, behind the hand strap), grip = the magazine housing with the back strap (right hand), eject = the port on the right.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';
import { mat } from './materials.js';

// the inspect (CS2's): the support hand lets go, the gun swings right to show its right side, then over to the left to show the left one
const inspect = { dur: 4.95, up: 0.13, back: 0.3, left: [[0, 0], [0.13, 1], [4.42, 1], [4.74, 0]], hand: [
  [0, { at: [0.15, -0.16, -0.42], m: [-0.05, 0.2, -1], u: [0, 1, 0.2], e: [0.45, -0.65, 0.55] }],
  [0.08, { at: [0.215, -0.165, -0.44], m: [0.3, 0.42, -0.85], u: [-0.1, 0.9, 0.35], e: [0.3, -0.8, 0.55] }],
  [0.18, { at: [0.245, -0.155, -0.45], m: [0.6, 0.5, -0.62], u: [-0.35, 0.85, 0.35], e: [0.2, -0.85, 0.5] }],
  [0.4, { at: [0.25, -0.15, -0.45], m: [0.68, 0.62, -0.4], u: [-0.55, 0.7, 0.4], e: [0.15, -0.9, 0.45] }],
  [0.68, { at: [0.25, -0.15, -0.45], m: [0.6, 0.68, -0.42], u: [-0.6, 0.7, 0.4], e: [0.15, -0.9, 0.45] }],
  [0.95, { at: [0.25, -0.145, -0.45], m: [0.76, 0.57, -0.33], u: [-0.5, 0.75, 0.4], e: [0.15, -0.9, 0.45] }],
  [1.6, { at: [0.25, -0.145, -0.45], m: [0.76, 0.58, -0.33], u: [-0.5, 0.75, 0.4], e: [0.15, -0.9, 0.45] }],
  [1.7, { at: [0.245, -0.15, -0.45], m: [0.65, 0.55, -0.52], u: [-0.38, 0.8, 0.35], e: [0.2, -0.85, 0.5] }],
  [1.78, { at: [0.21, -0.16, -0.45], m: [0.3, 0.45, -0.86], u: [-0.05, 0.86, 0.5], e: [0.35, -0.75, 0.55] }],
  [1.88, { at: [0.15, -0.16, -0.45], m: [-0.62, 0.42, -0.62], u: [0.3, 0.92, 0.2], e: [0.45, -0.65, 0.55] }],
  [1.98, { at: [0.12, -0.15, -0.45], m: [-0.88, 0.4, -0.25], u: [0.4, 0.9, 0.1], e: [0.45, -0.65, 0.55] }],
  [2.2, { at: [0.115, -0.155, -0.45], m: [-0.92, 0.29, -0.25], u: [0.3, 0.95, 0.1], e: [0.45, -0.65, 0.55] }],
  [4.4, { at: [0.115, -0.158, -0.45], m: [-0.92, 0.26, -0.27], u: [0.28, 0.95, 0.1], e: [0.45, -0.65, 0.55] }],
  [4.5, { at: [0.12, -0.165, -0.45], m: [-0.87, 0.27, -0.38], u: [0.26, 0.95, 0.1], e: [0.45, -0.65, 0.55] }],
  [4.62, { at: [0.15, -0.165, -0.45], m: [-0.64, 0.27, -0.72], u: [0.15, 0.95, 0.2], e: [0.45, -0.65, 0.55] }],
  [4.72, { at: [0.155, -0.165, -0.44], m: [-0.4, 0.2, -0.9], u: [0.08, 0.95, 0.2], e: [0.45, -0.65, 0.55] }],
  [4.95, { at: [0.15, -0.16, -0.42], m: [-0.1, 0.1, -1], u: [0, 1, 0.1], e: [0.45, -0.65, 0.55] }],
] };
export const view = { pos: [0.165, -0.152, -0.5], inspect };
export const dims = { overall: 0.32, barrel: 0.146 };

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

// smooth sheet metal without the grain of the shared paint (first person); the cheap model takes the plain colour
const SMOOTH = new Map();
function smooth(hq, color, roughness, metalness) {
  if (!hq) return mat(color);
  const key = color + roughness + metalness;
  if (!SMOOTH.has(key)) SMOOTH.set(key, Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness }), { userData: { surf: roughness > 0.8 ? 'inset' : 'paint' } }));   // (surf: skins.js, which parts take a finish)
  return SMOOTH.get(key);
}
// a turned part along Z from [r, z] pairs (front to rear); the first radius may be the open bore
function turned(K, mat, pts, sides, x, y, z) {
  const key = 'tn' + sides + pts.join(';');
  const o = K.mesh(K.geo(key, () => boxUV(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), sides))), mat, x, y, z);
  o.rotation.x = Math.PI / 2;
  return o;
}
// a bent wire with rounded corners: points [x, y, z, corner radius]; the cheap model gets the straight pieces as thin prisms
function wire(K, mat, pts, r, closed = false) {
  const V = pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), n = V.length, path = new THREE.CurvePath(), ends = [];
  for (let i = 0; i < n; i++) {
    const R = K.hq ? pts[i][3] || 0 : 0;
    if (!R || (!closed && (i === 0 || i === n - 1))) { ends.push([V[i], V[i]]); continue; }
    const a = V[(i + n - 1) % n].clone().sub(V[i]), b = V[(i + 1) % n].clone().sub(V[i]), t = Math.min(R, a.length() * 0.48, b.length() * 0.48);
    ends.push([V[i].clone().addScaledVector(a.normalize(), t), V[i].clone().addScaledVector(b.normalize(), t)]);
  }
  const P = [];
  ends.forEach(([a, b], i) => { if (a === b) P.push(a); else for (let j = 0; j <= 5; j++) P.push(new THREE.QuadraticBezierCurve3(a, V[i], b).getPoint(j / 5)); });
  if (closed) P.push(P[0].clone());
  const sides = K.hq ? 9 : 3, pos = [], nor = [], idx = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), prev = new THREE.Vector3();
  P.forEach((p, i) => {
    const a = P[i ? i - 1 : closed ? P.length - 2 : 0], b = P[i < P.length - 1 ? i + 1 : closed ? 1 : i];
    T.subVectors(b, a).normalize();
    if (!i) N.set(Math.abs(T.x) > 0.8 ? 0 : 1, Math.abs(T.x) > 0.8 ? 1 : 0, 0); else N.copy(prev);
    N.addScaledVector(T, -N.dot(T)).normalize(); prev.copy(N); B.crossVectors(T, N);
    for (let j = 0; j <= sides; j++) {
      const w = j / sides * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), x = N.x * c + B.x * s, y = N.y * c + B.y * s, z = N.z * c + B.z * s;
      pos.push(p.x + x * r, p.y + y * r, p.z + z * r); nor.push(x, y, z);
      if (i && j) { const q = i * (sides + 1) + j, o = q - sides - 1; idx.push(o - 1, q - 1, o, o, q - 1, q); }
    }
  });
  const geo = K.geo('w' + r + closed + pts.join(';'), () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return boxUV(g);
  });
  return K.mesh(geo, mat);
}

// upper receiver, the ejection port in its right wall, the lower with its step, the floor
const UPPER = [[-0.1376, 0.049], [0.0882, 0.049], [0.0882, -0.0078], [-0.1376, -0.0078]];
const PORT = [[-0.032, 0.0428, 0.0032], [0.0111, 0.0428, 0.0032], [0.0111, 0.0131], [-0.032, 0.0131]];
const LOWER = [[-0.1369, 0.0186], [0.0213, 0.0186, 0.0028], [0.0548, 0.05, 0.0028], [0.0896, 0.05, 0.0037], [0.0896, -0.0092], [-0.1392, -0.0092], [-0.1392, 0.0015], [-0.1369, 0.0038]];
const TRAY = [[-0.1387, -0.0055], [-0.0812, -0.0055], [-0.0812, -0.0185, 0.0019], [-0.1387, -0.0185, 0.0019]];
const REAR_TRAY = [[0.0255, -0.0055], [0.0826, -0.0055], [0.0777, -0.0192, 0.0028], [0.0348, -0.0199, 0.0023], [0.0255, -0.0199]];
// magazine housing, its pressed lug, the back strap
const HOUSING = [[-0.029, -0.0078], [0.0181, -0.0078], [0.0181, -0.1034], [-0.029, -0.1034]];
const LUG = [[-0.0102, -0.0686, 0.0019], [0.0084, -0.0686, 0.0019], [0.0084, -0.1034], [-0.0102, -0.1034]];
const BACKSTRAP = [[0.0116, -0.0078], [0.0383, -0.0078], [0.0383, -0.0182, 0.007], [0.0283, -0.0264, 0.0139], [0.0251, -0.0391, 0.0162], [0.0292, -0.0561, 0.0186], [0.0355, -0.0709, 0.0139], [0.0374, -0.1062], [0.0116, -0.1062]];
const GUARD = [[-0.0819, -0.009], [-0.0819, -0.0475, 0.0181], [-0.0278, -0.0468], [-0.0278, -0.009]];
const GUARD_HOLE = [[-0.0775, -0.0129, 0.0009], [-0.0775, -0.0428, 0.0139], [-0.0325, -0.0424, 0.0051], [-0.0325, -0.0129, 0.0009]];
const TRIGGER = [[-0.0524, -0.0124], [-0.0399, -0.0124], [-0.0399, -0.0222, 0.0139], [-0.0436, -0.0324, 0.0093], [-0.0506, -0.0389, 0.0023], [-0.0534, -0.037, 0.0019], [-0.0487, -0.0301, 0.0093], [-0.0478, -0.0226, 0.007]];
const EAR = [[-0.1369, 0.0479], [-0.1369, 0.0567, 0.0056], [-0.1336, 0.0613, 0.0042], [-0.1262, 0.0613, 0.0042], [-0.1225, 0.0558, 0.0046], [-0.1165, 0.0511, 0.0046], [-0.1137, 0.0479]];
const EAR_HOLE = [[-0.1336, 0.0516, 0.0019], [-0.1336, 0.0567, 0.0028], [-0.1299, 0.0581, 0.0028], [-0.1262, 0.0562, 0.0028], [-0.1253, 0.0516, 0.0019]];
const BRACKET = [[0.09, 0.0015, 0.0023], [0.1067, 0.0029, 0.0023], [0.1179, -0.0092, 0.0056], [0.1211, -0.0222, 0.0046], [0.1202, -0.0338, 0.0042], [0.1072, -0.0375, 0.0019], [0.1039, -0.0435, 0.0023], [0.0863, -0.0449, 0.0019], [0.0819, -0.0182], [0.0819, -0.0078], [0.09, -0.0078]];

const circle = (z, y, r) => Array.from({ length: 20 }, (_, i) => [z + Math.cos(i * Math.PI / 10) * r, y + Math.sin(i * Math.PI / 10) * r]);

// stamped lettering on the left of the lower (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#b9bcb6';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('M10  CAL .45 AUTO', 4, 25);
    ctx.font = '16px monospace';
    ctx.fillText('SER. No. VM-0010', 4, 50);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.044, 0.011), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.4, depthWrite: false }), -0.02515, 0.0033, -0.0023);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), edge = smooth(hq, '#44464a', 0.42, 0.6), inset = smooth(hq, '#0e0f10', 0.85, 0);
  const body = smooth(hq, '#313335', 0.46, 0.45), lower = smooth(hq, '#36393b', 0.43, 0.5), poly = smooth(hq, '#25282b', 0.62, 0.1), dark = smooth(hq, '#3d3a36', 0.36, 0.8);
  const clip = smooth(hq, '#7b8083', 0.34, 0.75), web = P.M('#454939', 'cloth');
  const seg = hq ? 5 : 2, S = [-1, 1], BORE = 0.0189;
  // side profile from a corner polygon, its bevel cut out of the outline
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });

  // upper: the block and the right wall with the port, the bolt's flank behind it
  if (hq) {
    plate(K, body, UPPER, 0.04, -0.003, 0.0028);
    plate(K, body, UPPER, 0.013, 0.0165, 0.0028, [PORT]);
    K.box(edge, 0.004, 0.0204, 0.0325, 0.0165, 0.0312, -0.0151, 0.0012);
    K.box(inset, 0.0044, 0.0021, 0.0278, 0.0168, 0.027, -0.0162);
    K.box(inset, 0.0012, 0.026, 0.0441, 0.0172, 0.0305, -0.0104);
  } else { K.box(body, 0.046, 0.0568, 0.2257, 0, 0.0205, -0.0248); K.box(inset, 0.001, 0.0239, 0.0432, 0.0231, 0.0307, -0.0104); }
  plate(K, lower, LOWER, 0.05, 0, 0.0022);
  plate(K, lower, TRAY, 0.042, 0, 0.002);
  plate(K, lower, REAR_TRAY, 0.042, 0, 0.002);
  // pressed stiffening ribs
  for (const s of S) for (const py of [0, 1]) {
    const y0 = 128 + py * 42, z1 = s < 0 ? 716 - py * 6 : 486;
    const pts = [[165, y0, 13], [z1, y0, 13], [z1, y0 + 27, 13], [165, y0 + 27, 13]].map(([a, b, r]) => [(a - 650) * 0.000232, -0.06 - (b - 565) * 0.000232, r * 0.000232]);
    if (hq) K.profile(body, soft(pts, 0, 5), 0.0036, s * 0.0229, 0.0016, [], { exact: true });
    else if (s < 0) K.box(edge, 0.0012, 0.0046, 0.1264, s * 0.0233, pts[0][1] - 0.003, -0.0487);
  }

  // barrel: threaded nut, plain muzzle with the open bore
  const bz = -0.1376;
  if (hq) {
    turned(K, dark, [[0.0052, -0.022], [0.0058, -0.0655], [0.0075, -0.066], [0.0084, -0.0648], [0.0084, -0.026], [0.0084, 0.002]], 28, 0, BORE, bz);
    turned(K, inset, [[0, -0.0225], [0.0056, -0.0225], [0.0056, -0.064]], 20, 0, BORE, bz);
    const th = [[0.008, -0.0265], [0.0094, -0.026]];
    for (let i = 0; i < 7; i++) { const z = -0.0252 + i * 0.0025; th.push([0.0094, z], [0.0108, z + 0.0007], [0.0108, z + 0.0013], [0.0094, z + 0.002]); }
    th.push([0.0128, -0.0074], [0.0134, -0.0066], [0.0134, -0.0016], [0.0126, -0.0008], [0.0126, 0.002]);
    turned(K, edge, th, 28, 0, BORE, bz);
  } else {
    K.cylinder(dark, 0.0084, 0.0084, 0.042, 0, BORE, bz - 0.045);
    K.cylinder(edge, 0.0115, 0.0115, 0.026, 0, BORE, bz - 0.012);
  }

  // front sight: post between two looped ears; rear sight: the aperture plate between the stock rods
  for (const s of S) plate(K, body, EAR, 0.003, s * 0.0085, 0.0009, hq ? [EAR_HOLE] : []);
  K.box(edge, 0.0022, 0.0102, 0.003, 0, 0.0539, -0.1295, 0);
  K.fine(() => K.box(body, 0.019, 0.0019, 0.0172, 0, 0.0495, -0.1264, 0.0012));
  const sight = (h) => K.profile(body, h, 0.0032, 0, 0.0008);
  const rs = sight([[-0.008, 0.0479], [-0.008, 0.0558], [-0.0055, 0.059], [0.0055, 0.059], [0.008, 0.0558], [0.008, 0.0479]]);
  rs.rotation.y = Math.PI / 2; rs.position.z += 0.0777;
  K.fine(() => { for (const d of S) K.cylinder(inset, 0.0021, 0.0021, 0.0006, 0, 0.0544, 0.0777 + d * 0.0025, 'z', 14); });

  // cocking slot, knob (the animated bolt, origin at the knob)
  K.box(inset, 0.0085, 0.001, 0.0766, 0, 0.049 - 0.0002, -0.0522, 0);
  const B = K.group(0, 0.053, -0.0812);
  B.cylinder(edge, 0.0036, 0.0036, 0.008, 0, -0.003, 0, 'y', 12);
  if (hq) {
    const kn = turned(B, edge, [[0, 0.0062], [0.0078, 0.0062], [0.0094, 0.005], [0.0094, -0.0012], [0.0086, -0.0022], [0, -0.0022]].reverse(), 30, 0, 0, 0);
    kn.rotation.x = 0;
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; B.box(dark, 0.0012, 0.0052, 0.0014, Math.cos(a) * 0.0094, 0.0019, Math.sin(a) * 0.0094, 0).rotation.y = -a; }
    B.box(inset, 0.0036, 0.0012, 0.0175, 0, 0.0058, 0, 0);
  } else B.cylinder(edge, 0.0094, 0.0094, 0.0085, 0, 0.002, 0, 'y');

  // magazine housing, lug, back strap, bottom rim with the open well
  plate(K, body, HOUSING, 0.037, 0, 0.0035);
  for (const s of S) plate(K, body, LUG, 0.003, s * 0.0185, 0.0011);
  plate(K, poly, BACKSTRAP, 0.0345, 0, 0.0045);
  K.fine(() => {
    K.box(lower, 0.0385, 0.0037, 0.0473, 0, -0.1038, -0.0053, 0.0016);
    K.box(inset, 0.031, 0.0008, 0.0436, 0, -0.1058, -0.0053, 0);
    for (const s of S) for (let i = 0; i < 11; i++) K.box(inset, 0.0007, 0.0011, 0.006 + Math.min(i, 5) * 0.0007, s * 0.01735, -0.0588 - i * 0.0039, 0.0223 + Math.min(i, 5) * 0.0003, 0);   // back strap grooves
  });

  // trigger guard and trigger
  plate(K, lower, GUARD, 0.014, 0, 0.0009, [GUARD_HOLE]);
  plate(K, edge, TRIGGER, 0.0075, 0, 0.0016);
  K.fine(() => K.profile(edge, soft([[-0.077, -0.0097], [-0.0575, -0.0097], [-0.0603, -0.0152, 0.0023], [-0.0645, -0.018, 0.0019], [-0.0715, -0.018, 0.0019], [-0.0752, -0.0152, 0.0023]], 0, 4), 0.012, 0.004, 0.001));   // safety slide

  // wire stock folded over the receiver: two rods joined by the shoulder bar, hinged in the brackets at the rear
  for (const s of S) {
    plate(K, lower, BRACKET, 0.0032, s * 0.0185, 0.001, hq ? [circle(0.0956, -0.0222, 0.0062)] : []);
    if (!hq) wire(K, edge, [[s * 0.0185, 0.0534, 0.0128], [s * 0.0185, 0.0599, 0.0951], [s * 0.0185, 0.0479, 0.1072], [s * 0.0185, -0.0171, 0.116]], 0.0028);
  }
  if (hq) wire(K, dark, [[-0.0185, -0.0182, 0.1151], [-0.0185, 0.0131, 0.1114], [-0.0185, 0.0604, 0.1058, 0.014], [-0.0185, 0.0532, 0.0135, 0.006], [0.0185, 0.0532, 0.0135, 0.006],
    [0.0185, 0.0604, 0.1058, 0.014], [0.0185, 0.0131, 0.1114], [0.0185, -0.0182, 0.1151]], 0.0027);
  K.box(lower, 0.0345, 0.0348, 0.006, 0, -0.0264, 0.0868, 0.002);
  K.fine(() => {
    K.cylinder(edge, 0.0034, 0.0034, 0.043, 0, -0.0252, 0.1118, 'x', 16);                                   // hinge pin
    K.cylinder(dark, 0.0062, 0.0062, 0.034, 0, -0.0252, 0.1118, 'x', 18);
    K.box(lower, 0.034, 0.0418, 0.0028, 0, 0.0212, 0.0905, 0.0012);                                          // rear cap, catch button, screws
    K.cylinder(edge, 0.0062, 0.0062, 0.004, 0, 0.0189, 0.0928, 'z', 20);
    K.cylinder(inset, 0.0034, 0.0034, 0.0046, 0, 0.0189, 0.093, 'z', 14);
    for (const s of S) { K.cylinder(edge, 0.0022, 0.0022, 0.002, s * 0.0125, 0.0351, 0.0921, 'z', 12); K.cylinder(edge, 0.0022, 0.0022, 0.002, s * 0.0125, 0.005, 0.0921, 'z', 12); }
  });

  // pins, selector, sling-pin eyelet
  K.fine(() => {
    for (const s of S) {
      const pin = (z, y, x, r) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 16); K.cylinder(inset, r * 0.5, r * 0.5, 0.002, s * x, y, z, 'x', 6); };
      pin(-0.1281, 0.0328, 0.0231, 0.0021); pin(-0.0429, 0.007, 0.0251, 0.0026); pin(0.0638, 0.0089, 0.0251, 0.0024); pin(0.0592, -0.0148, 0.0212, 0.0028);
      const e = K.torus(clip, 0.0043, 0.0012, s * 0.0253, 0.005, -0.1267, 8, 24); e.rotation.y = Math.PI / 2;
      K.cylinder(inset, 0.0038, 0.0038, 0.0016, s * 0.0247, 0.005, -0.1267, 'x', 18);
      K.cylinder(edge, 0.0018, 0.0018, 0.0012, s * 0.0255, 0.005, -0.1267, 'x', 10);
      K.cylinder(edge, 0.0052, 0.0052, 0.0014, s * 0.0252, 0.007, -0.0851, 'x', 20);
    }
    const lv = K.box(clip, 0.0034, 0.0042, 0.0135, -0.0272, 0.0075, -0.0868, 0.0014); lv.rotation.x = 0.2;
    marking(K);
  });

  // hand strap: folded clip, wire ring, a loop of webbing with its stitching
  const fz = -0.1406;
  K.box(clip, 0.034, 0.0278, 0.0016, 0, -0.0166, fz + 0.0008, 0);
  K.box(clip, 0.036, 0.0144, 0.0032, 0, -0.0069, fz - 0.0008, 0.0014);
  if (hq) wire(K, clip, [[-0.0205, -0.038, fz, 0.004], [-0.0165, -0.0282, fz, 0.003], [0.0165, -0.0282, fz, 0.003], [0.0205, -0.038, fz, 0.004]], 0.0013, true);
  K.fine(() => { K.cylinder(clip, 0.0026, 0.0026, 0.034, 0, -0.0287, fz, 'x', 12); K.box(edge, 0.0362, 0.0012, 0.0036, 0, -0.0129, fz - 0.0008, 0); });
  const O = (d) => [[fz - 0.0025 + d, -0.0361], [fz - 0.0045 + d, -0.0774, 0.05], [fz - 0.007 + d, -0.1173, 0.006], [fz + 0.001, -0.1224 + d, 0.008], [fz + 0.0085 - d, -0.1164, 0.006], [fz + 0.0045 - d, -0.0774, 0.05], [fz + 0.0025 - d, -0.0361]];
  if (hq) {
    const fine = (o) => { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 2.6); return o; };   // webbing: a finer weave than a sleeve
    fine(K.profile(web, soft([...O(0), ...O(0.0018).reverse()], 0, 5), 0.031, 0, 0.0004));
    fine(K.cylinder(web, 0.0032, 0.0032, 0.031, 0, -0.0363, fz, 'x', 16));
    fine(K.box(web, 0.0312, 0.05, 0.0014, 0, -0.0588, fz - 0.0044, 0)).rotation.x = 0.045;
    for (const py of [500, 512, 648, 662]) K.box(poly, 0.0285, 0.0006, 0.0008, 0, 0.0711 - py * 0.000232, fz - 0.0052 - (py - 560) * 0.0000112, 0);
  } else K.box(web, 0.031, 0.0935, 0.009, 0, -0.076, fz);

  // magazine: straight stick, rounded front, pressed side flutes, floor plate
  const Mg = K.group(0, -0.0681, -0.0053);
  Mg.box(body, 0.0305, 0.163, 0.0435, 0, -0.0815, 0, 0.0045);
  Mg.box(edge, 0.0318, 0.004, 0.0452, 0, -0.1645, 0.0003, 0.0014);
  Mg.fine(() => {
    for (const s of S) {
      Mg.box(body, 0.0016, 0.11, 0.0085, s * 0.0153, -0.098, 0.0105, 0.0007);
      Mg.cylinder(inset, 0.0016, 0.0016, 0.0006, s * 0.0153, -0.15, -0.012, 'x', 10);
    }
    Mg.box(body, 0.013, 0.12, 0.0016, 0, -0.098, -0.0219, 0.0007);
    Mg.box(inset, 0.02, 0.0008, 0.03, 0, -0.1668, 0, 0);
    Mg.cylinder(edge, 0.0038, 0.0038, 0.0012, 0, -0.1672, 0, 'y', 16);
  });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, bz - 0.066], eject: [0.026, 0.0312, -0.0104], fore: [0, -0.0189, -0.1102],
    ud: { grip: { y: -0.0588, z: 0.0023, rx: 0, w: 0.037, h: 0.09, d: 0.052 }, magHand: [-0.004, -0.11, 0.004], magDir: [0, -1, 0] },
  };
}
