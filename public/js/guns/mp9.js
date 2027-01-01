// MP9 (B&T MP9): drawn over the measured side view of the real one, 0.525 m long with the stock out. The polymer shell in
// two halves with its fine horizontal ribs in front, the round fore grip with its rings growing out of the lower half, the
// rail on top, the ribbed cocking handle behind the rear sight, and the thin side-folding stock.
//
// userData contract: bolt = the cocking handle at the rear of the top (draw / empty reload pull it back, it cycles with
// every shot), mag = the straight magazine in the grip (straight down), fore = the fore grip, grip = the pistol grip
// (right hand), eject = the port on the right. forePost = [y, z, rake] of the fore grip's upper end: the left hand goes
// round it (arms.js).
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';
import { mat } from './materials.js';

// the inspect (CS2's): the support hand lets go, the gun turned to show its left side, then rolled over, muzzle up, to show the right one; dips on the way home
const inspect = { dur: 6.35, up: 0.35, back: 0.3, left: [[0, 0], [0.24, 1], [5.25, 1], [5.6, 0]], hand: [
  [0, { at: [0.15, -0.16, -0.44], m: [-0.1, 0.1, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [0.2, { at: [0.17, -0.155, -0.45], m: [-0.25, 0.08, -0.97], u: [0, 1, 0], e: [0.5, -0.6, 0.55] }],
  [0.37, { at: [0.2, -0.13, -0.46], m: [-0.6, 0.06, -0.8], u: [0.05, 1, 0], e: [0.55, -0.55, 0.55] }],
  [0.52, { at: [0.21, -0.105, -0.46], m: [-0.84, 0.05, -0.54], u: [0.08, 1, 0], e: [0.6, -0.5, 0.5] }],
  [0.75, { at: [0.21, -0.08, -0.46], m: [-0.95, 0.2, -0.24], u: [0.25, 0.95, 0], e: [0.6, -0.5, 0.5] }],
  [1.1, { at: [0.21, -0.098, -0.46], m: [-0.96, 0.17, -0.22], u: [0.25, 0.95, 0], e: [0.6, -0.5, 0.5] }],
  [3.3, { at: [0.208, -0.1, -0.46], m: [-0.96, 0.17, -0.22], u: [0.25, 0.95, 0], e: [0.6, -0.5, 0.5] }],
  [4.02, { at: [0.198, -0.09, -0.46], m: [-0.97, 0.04, -0.22], u: [0.02, 1, 0.1], e: [0.6, -0.5, 0.5] }],
  [4.32, { at: [0.202, -0.08, -0.46], m: [-0.93, 0.06, -0.32], u: [-0.05, 0.95, 0.3], e: [0.6, -0.5, 0.5] }],
  [4.42, { at: [0.208, -0.075, -0.46], m: [-0.88, 0.2, -0.4], u: [-0.18, 0.8, 0.65], e: [0.6, -0.5, 0.5] }],
  [4.52, { at: [0.218, -0.07, -0.46], m: [-0.75, 0.35, -0.55], u: [-0.2, 0.6, 0.8], e: [0.55, -0.5, 0.55] }],
  [4.62, { at: [0.226, -0.045, -0.46], m: [-0.6, 0.62, -0.5], u: [-0.63, 0.05, 0.72], e: [0.55, -0.5, 0.55] }],
  [4.72, { at: [0.238, -0.022, -0.45], m: [-0.4, 0.83, -0.36], u: [-0.87, -0.25, 0.35], e: [0.5, -0.55, 0.55] }],
  [4.9, { at: [0.238, -0.012, -0.45], m: [-0.27, 0.92, -0.27], u: [-0.92, -0.32, 0.17], e: [0.5, -0.55, 0.55] }],
  [5.2, { at: [0.238, -0.015, -0.45], m: [-0.29, 0.91, -0.29], u: [-0.92, -0.32, 0.22], e: [0.5, -0.55, 0.55] }],
  [5.42, { at: [0.252, -0.04, -0.46], m: [-0.5, 0.6, -0.62], u: [-0.58, 0.15, 0.75], e: [0.5, -0.5, 0.6] }],
  [5.52, { at: [0.255, -0.1, -0.45], m: [-0.3, 0.36, -0.88], u: [-0.35, 0.65, 0.55], e: [0.5, -0.55, 0.55] }],
  [5.62, { at: [0.262, -0.185, -0.44], m: [-0.16, 0.15, -0.97], u: [-0.1, 0.9, 0.3], e: [0.45, -0.6, 0.6] }],
  [5.74, { at: [0.252, -0.25, -0.44], m: [-0.12, 0.02, -1], u: [0, 1, 0], e: [0.45, -0.6, 0.6] }],
  [5.9, { at: [0.24, -0.235, -0.44], m: [-0.12, 0.04, -1], u: [0, 1, 0], e: [0.45, -0.6, 0.6] }],
  [6.12, { at: [0.222, -0.155, -0.44], m: [-0.12, 0.08, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [6.35, { at: [0.215, -0.16, -0.44], m: [-0.1, 0.08, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
] };
export const view = { pos: [0.17, -0.16, -0.5], inspect };
export const dims = { overall: 0.527, barrel: 0.13 };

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
// an upright grip: rounded rectangular sections [y, zFront, zRear, width] from the top down, joined smoothly, with a cap at
// the bottom. e = 1 round .. 0 square; ribs { y0, pitch, n, h, side } = raised rings, side = 0..1 keeps the flanks smooth
function loft(K, mat, secs, { sides = 28, e = 0.6, ribs = null } = {}) {
  const make = () => {
    const at = (y) => {
      let i = 0; while (i < secs.length - 2 && y < secs[i + 1][0]) i++;
      const p1 = secs[i], p2 = secs[i + 1], p0 = secs[i - 1] || p1, p3 = secs[i + 2] || p2, t = (y - p1[0]) / (p2[0] - p1[0]);
      return [1, 2, 3].map(k => p1[k] + 0.5 * t * (p2[k] - p0[k] + t * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k] + t * (3 * (p1[k] - p2[k]) + p3[k] - p0[k]))));
    };
    const rows = [];
    if (K.hq) for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < 2; j++) rows.push([secs[i][0] + (secs[i + 1][0] - secs[i][0]) * j / 2, 0]);
    else for (let i = 0; i < secs.length - 1; i++) rows.push([secs[i][0], 0]);
    rows.push([secs[secs.length - 1][0], 0]);
    if (ribs && K.hq) {
      const end = ribs.y0 - ribs.pitch * ribs.n;
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i][0] <= ribs.y0 + 1e-4 && rows[i][0] >= end - 1e-4) rows.splice(i, 1);
      for (let i = 0; i < ribs.n; i++) for (const [t, h] of [[0, 0], [0.2, 1], [0.62, 1], [0.82, 0]]) rows.push([ribs.y0 - ribs.pitch * (i + t), h * ribs.h]);
      rows.sort((a, b) => b[0] - a[0]);
    }
    const n = K.hq ? sides : 8, pos = [], idx = [], last = rows.length - 1;
    rows.forEach(([y, h], r) => {
      const [a, b, w] = at(y), c = (a + b) / 2, d = (b - a) / 2;
      for (let j = 0; j < n; j++) {
        const q = j / n * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q), pw = (v) => Math.sign(v) * Math.abs(v) ** e;
        const k = h * (ribs?.side && Math.abs(sn) < ribs.side ? 0 : 1);
        pos.push(pw(cs) * (w / 2 + k), y, c + pw(sn) * (d + k));
        if (r) { const u = (r - 1) * n + j, u1 = (r - 1) * n + (j + 1) % n; idx.push(u, u1, u + n, u1, u1 + n, u + n); }
      }
    });
    const s = last * n, m = pos.length / 3; let [a, b, w] = at(rows[last][0]);
    for (let j = 0; j < n; j++) pos.push(pos[(s + j) * 3], pos[(s + j) * 3 + 1], pos[(s + j) * 3 + 2]);
    pos.push(0, rows[last][0], (a + b) / 2);
    for (let j = 0; j < n; j++) idx.push(m + j, m + (j + 1) % n, m + n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return boxUV(g);
  };
  return K.mesh(K.geo('lf' + e + secs.join(';'), make), mat);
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

// the shell: upper and lower half, the ejection port in the right wall, the trigger guard, the lip under the muzzle
const UPPER = [[-0.1493, 0.0356, 0.0043], [0.0587, 0.0351, 0.0053], [0.074, 0.0249, 0.0053], [0.0996, 0.0249, 0.0021], [0.0996, 0.0054], [-0.1621, 0.0054]];
const PORT = [[-0.0558, 0.0313, 0.0021], [-0.0115, 0.0313, 0.0021], [-0.0115, 0.0126, 0.0021], [-0.0558, 0.0126, 0.0021]];
const LOWER = [[-0.161, 0.0084], [0.1087, 0.0084, 0.0013], [0.1087, -0.02, 0.0037], [0.0734, -0.02, 0.016], [0.0307, -0.0232, 0.0107], [-0.0294, -0.0242], [-0.0382, -0.0143, 0.0053], [-0.0729, -0.0143, 0.0053], [-0.0852, -0.0248, 0.008], [-0.1161, -0.0232, 0.0214], [-0.1423, -0.0194, 0.016], [-0.1701, -0.0114, 0.0021]];
const GUARD = [[-0.0996, -0.0125], [-0.0996, -0.02], [-0.0852, -0.0242, 0.0107], [-0.0692, -0.0442, 0.0096], [-0.043, -0.0448, 0.0107], [-0.0259, -0.0386], [-0.0259, -0.0125]];
const GUARD_HOLE = [[-0.0793, -0.0216, 0.0053], [-0.0724, -0.0149, 0.0053], [-0.0392, -0.0149, 0.0053], [-0.0334, -0.0269, 0.0107], [-0.0355, -0.0354, 0.0069], [-0.0462, -0.04, 0.008], [-0.067, -0.0392, 0.0069]];
const TRIGGER = [[-0.0569, -0.0133], [-0.0467, -0.0133], [-0.0457, -0.0242, 0.0107], [-0.0483, -0.0333, 0.0064], [-0.0542, -0.0368, 0.0016], [-0.0566, -0.0349, 0.0016], [-0.0531, -0.029, 0.0064], [-0.0526, -0.0216, 0.008]];
const LIP = [[-0.1701, -0.0071], [-0.1562, -0.0071], [-0.1562, -0.0157], [-0.1717, -0.0167, 0.0043], [-0.1781, -0.0258, 0.0021], [-0.1813, -0.0242, 0.0016], [-0.1781, -0.0135, 0.0053]];
const LEVER = [[-0.0328, -0.0114, 0.0032], [-0.02, -0.0103, 0.0053], [-0.004, -0.0178, 0.0032], [-0.0056, -0.0237, 0.0032], [-0.0174, -0.0189, 0.008], [-0.0296, -0.0189, 0.0037]];
const FRONT_EAR = [[-0.1525, 0.0334], [-0.1471, 0.0425, 0.0027], [-0.1407, 0.0452, 0.0021], [-0.137, 0.0444, 0.0021], [-0.1263, 0.0367, 0.0053], [-0.1242, 0.0334]];
const REAR_EAR = [[0.0419, 0.0334], [0.0446, 0.0383, 0.0021], [0.0585, 0.0532, 0.0021], [0.063, 0.0532, 0.0016], [0.0643, 0.0334]];
// the stock's end: the gusset at the end of the arm and the leg hanging from it
const GUSSET = [[0.2528, 0.0078, 0.0016], [0.2763, 0.0116, 0.008], [0.3239, 0.0116, 0.0032], [0.3255, -0.028], [0.3105, -0.028], [0.3009, -0.0157, 0.0107], [0.2817, -0.0087, 0.0107], [0.2528, -0.0082, 0.0016]];
const LEG = [[0.31, -0.02, 0.0027], [0.3233, 0.0089, 0.0021], [0.3271, 0.0089], [0.3271, -0.0766, 0.0021], [0.3196, -0.0776, 0.0027], [0.3132, -0.0712, 0.0027]];

// white lettering on the left of the upper half (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('MP9', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('CAL. 9x19 / VM-0009', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.044, 0.011), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false }), -0.02095, 0.0201, -0.02);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), edge = smooth(hq, '#44464a', 0.42, 0.6), inset = smooth(hq, '#0e0f10', 0.85, 0), rubber = smooth(hq, '#1b1c1e', 0.9, 0);
  const shell = smooth(hq, '#303336', 0.6, 0.12), low = smooth(hq, '#2a2d30', 0.62, 0.1), metal = smooth(hq, '#33363a', 0.42, 0.55), dark = smooth(hq, '#222427', 0.55, 0.2);
  const seg = hq ? 5 : 2, S = [-1, 1], BORE = 0.0121;
  // side profile from a corner polygon, its bevel cut out of the outline
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });
  // a bar with the cross section [[x, y], ...] lying along the gun
  const across = (kit, mat, pts, d, z, bevel = 0) => { const o = kit.profile(mat, pts.map(([x, y]) => [-x, y]), d, 0, bevel); o.rotation.y = Math.PI / 2; o.position.z += z; return o; };

  // upper half: the block, the right wall with the port and the bolt behind it
  if (hq) {
    plate(K, shell, UPPER, 0.0355, -0.00275, 0.0035);
    plate(K, shell, UPPER, 0.013, 0.014, 0.0035, [PORT]);
    K.box(inset, 0.0012, 0.0203, 0.0459, 0.0152, 0.022, -0.0336);
    K.box(metal, 0.0035, 0.015, 0.0342, 0.0152, 0.0228, -0.0392, 0.0012);
    K.box(edge, 0.0012, 0.0032, 0.016, 0.0168, 0.0201, -0.0307, 0);
  } else {
    plate(K, shell, UPPER, 0.041, 0, 0);
    K.box(inset, 0.001, 0.0187, 0.0443, 0.0207, 0.022, -0.0336);
  }
  plate(K, shell, LOWER, 0.0435, 0, 0.003);
  K.box(inset, 0.0418, 0.0011, 0.1749, 0, 0.0085, 0.0109, 0);                                              // the seam
  plate(K, shell, GUARD, 0.0155, 0, 0.0018, [GUARD_HOLE]);
  plate(K, metal, TRIGGER, 0.0075, 0, 0.0015);
  plate(K, low, LIP, 0.027, 0, 0.0014);

  // the fine ribs round the front end: they follow the slanted face and get longer downwards
  K.fine(() => {
    const ridge = (x, y, z0, z1, h) => {
      const geo = new THREE.BoxGeometry(0.0034, h, z1 - z0), p = geo.attributes.position, s = Math.sign(x);
      for (let i = 0; i < p.count; i++) if (p.getX(i) * s > 0) { p.setY(i, p.getY(i) * 0.55); p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * 0.0006); }
      geo.computeVertexNormals();
      K.mesh(boxUV(geo), shell, x, y, (z0 + z1) / 2);
    };
    for (let i = 0; i < 13; i++) {
      const py = 246 + i * 14.6, front = i === 12 ? 188 : 206 - (py - 232) * 0.443 + 9, rear = i < 6 ? 330 + i * 32 : i < 11 ? 520 + (i - 6) * 9 : i === 11 ? 470 : 436;
      const y = 0.0975 - py * 0.000267, zz = (v) => (v - 765) * 0.000267;
      for (const s of S) {
        const x = s * (i < 6 ? 0.0205 : 0.0216);
        if (i < 6 || i > 12) ridge(x, y, zz(front), zz(rear), 0.0026);
        else { ridge(x, y, zz(front), zz(286), 0.0026); ridge(x, y, zz(338), zz(rear), 0.0026); }
      }
    }
    // the takedown slot between the ribs
    for (const s of S) {
      K.box(low, 0.0022, 0.0299, 0.0133, s * 0.0222, -0.0055, -0.121, 0.001);
      K.box(inset, 0.0008, 0.024, 0.0069, s * 0.0232, -0.0055, -0.1204, 0);
      K.box(metal, 0.0022, 0.0107, 0.0043, s * 0.0229, -0.0087, -0.1204, 0.0008);
    }
  });
  if (!hq) for (const s of S) for (let i = 0; i < 4; i++) K.box(dark, 0.001, 0.0035, 0.0667 + i * 0.006, s * 0.0216, 0.0276 - i * 0.0104, -0.1215 + i * 0.0015);

  // muzzle: the open thread collar round the barrel, the nut in front of the shell
  const mz = -0.1949, wide = 1.15;
  if (hq) {
    const collar = turned(K, metal, [[0.0082, 0.011], [0.0088, 0.0008], [0.0096, 0], [0.0116, 0.0004], [0.012, 0.0014], [0.012, 0.0155], [0.0113, 0.0162], [0.0113, 0.0176], [0.012, 0.0183], [0.012, 0.0236], [0.0108, 0.0244], [0.0092, 0.0246], [0.0092, 0.027], [0.0126, 0.0272], [0.013, 0.028], [0.013, 0.036]], 26, 0, BORE, mz);
    collar.scale.set(wide, 1, wide);
    turned(K, edge, [[0.0042, 0.02], [0.0046, 0.0036], [0.0052, 0.003], [0.0064, 0.0032], [0.0066, 0.004], [0.0066, 0.02]], 24, 0, BORE, mz);
    turned(K, inset, [[0, 0.0105], [0.0101, 0.0105]], 24, 0, BORE, mz);
    turned(K, inset, [[0, 0.009], [0.0045, 0.009]], 16, 0, BORE, mz);
    for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2; K.box(low, 0.0036, 0.0016, 0.0062, Math.cos(a) * 0.0136, BORE + Math.sin(a) * 0.0136, mz + 0.0095, 0).rotation.z = a + Math.PI / 2; }
  } else { K.cylinder(metal, 0.0138, 0.0138, 0.024, 0, BORE, mz + 0.012); K.cylinder(edge, 0.0095, 0.0095, 0.02, 0, BORE, mz + 0.032); K.cylinder(inset, 0.0078, 0.0078, 0.001, 0, BORE, mz - 0.0002); }

  // fore grip and pistol grip
  loft(K, low, [[-0.0173, -0.1471, -0.0953, 0.04], [-0.0232, -0.1418, -0.1033, 0.036], [-0.0317, -0.1391, -0.1097, 0.031], [-0.052, -0.1423, -0.1105, 0.0318], [-0.0733, -0.145, -0.1108, 0.033], [-0.0894, -0.1466, -0.1119, 0.0332],
    [-0.1049, -0.1479, -0.1137, 0.0325], [-0.1086, -0.1463, -0.1153, 0.029]], { sides: 18, e: 0.72, ribs: { y0: -0.0547, pitch: 0.0045, n: 7, h: 0.0011 } });
  loft(K, shell, [[-0.02, -0.0318, 0.0286, 0.034], [-0.0333, -0.0264, 0.0254, 0.0335], [-0.052, -0.024, 0.0232, 0.0335], [-0.0707, -0.0246, 0.0248, 0.0338], [-0.092, -0.0259, 0.0267, 0.034], [-0.1123, -0.0264, 0.0272, 0.034]],
    { sides: 22, e: 0.42, ribs: { y0: -0.0536, pitch: 0.004, n: 13, h: 0.0011, side: 0.3 } });
  K.fine(() => {
    K.cylinder(inset, 0.0105, 0.0105, 0.001, 0, -0.1086 - 0.0003, -0.1316, 'y', 20);                         // battery cap under the fore grip
    K.box(inset, 0.0285, 0.0008, 0.0358, 0, -0.1123 - 0.0002, -0.0061, 0);
    const half = Array.from({ length: 13 }, (_, i) => [-0.0061 + Math.cos(i * Math.PI / 12) * 0.0105, -0.1126 + Math.sin(i * Math.PI / 12) * 0.0095]);
    K.profile(inset, half, 0.0345, 0, 0);                                                                  // finger notches at the magazine
    for (const s of S) { K.cylinder(edge, 0.002, 0.002, 0.0012, s * 0.0168, -0.0413, -0.008, 'x', 12); K.cylinder(edge, 0.0018, 0.0018, 0.0012, s * 0.0152, -0.0987, -0.1316, 'x', 12); }
  });

  // side controls: the raised block, the selector window with its button, the magazine release, pins
  for (const s of S) {
    K.box(dark, 0.0045, 0.0155, 0.0315, s * 0.0228, 0.0019, -0.0307, 0.0014);
    K.fine(() => {
      K.box(inset, 0.0012, 0.0166, 0.0075, s * 0.0217, 0.0019, -0.0115, 0);
      K.box(inset, 0.0012, 0.016, 0.0123, s * 0.0217, 0.0078, 0.0003, 0);
      K.box(metal, 0.0034, 0.0059, 0.0096, s * 0.0222, 0.0051, 0.0003, 0.0012);
      K.box(P.M('#83877f', 'polymer'), 0.0008, 0.0011, 0.0043, s * 0.0222, 0.0121, 0.0003, 0);
      plate(K, dark, LEVER, 0.0046, s * 0.0222, 0.0014);
      const pin = (z, y, x, r) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 12); K.cylinder(inset, r * 0.5, r * 0.5, 0.002, s * x, y, z, 'x', 6); };
      pin(0.0614, -0.0039, 0.0216, 0.003); pin(0.0222, -0.0087, 0.0216, 0.0022); pin(-0.0868, -0.0189, 0.0215, 0.002); pin(0.0854, 0.0158, 0.0204, 0.0022);
      K.box(low, 0.0012, 0.0144, 0.0561, s * 0.0216, -0.0103, 0.0708, 0.0005);                                 // shallow rear panel
    });
  }

  K.fine(() => marking(K));

  // rail, front sight between its ears, rear sight
  const tooth = [[-0.0092, 0.0022], [-0.0105, 0.0009], [-0.0105, -0.0002], [-0.0078, -0.003], [0.0078, -0.003], [0.0105, -0.0002], [0.0105, 0.0009], [0.0092, 0.0022]].map(([x, y]) => [x, y + 0.0428]);
  K.box(dark, 0.0135, 0.0085, 0.1655, 0, 0.0383, -0.0387, 0);
  if (hq) for (let i = 0; i < 17; i++) across(K, dark, tooth, 0.0058, -0.1167 + i * 0.0097);
  else K.box(dark, 0.0205, 0.0043, 0.1655, 0, 0.0425, -0.0387);
  for (const s of S) plate(K, dark, FRONT_EAR, 0.0032, s * 0.0078, 0.0009);
  K.fine(() => { K.box(dark, 0.0165, 0.0032, 0.0256, 0, 0.0359, -0.1383, 0.001); K.cylinder(metal, 0.0013, 0.0019, 0.0091, 0, 0.0399, -0.1402, 'y', 10); });
  for (const s of S) plate(K, dark, REAR_EAR, 0.0036, s * 0.0092, 0.001);
  K.box(dark, 0.017, 0.0069, 0.0208, 0, 0.0375, 0.0537, 0.0012);
  if (hq) {
    const hole = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * 0.0018, 0.0479 + Math.sin(i * Math.PI / 8) * 0.0018]);
    const ap = K.profile(metal, [[-0.0056, 0.0372], [-0.0056, 0.0484], [-0.0034, 0.0516], [0.0034, 0.0516], [0.0056, 0.0484], [0.0056, 0.0372]], 0.0026, 0, 0.0005, [hole]);
    ap.rotation.y = Math.PI / 2; ap.position.z += 0.0595;
    K.cylinder(metal, 0.0042, 0.0042, 0.0045, 0.0125, 0.042, 0.0561, 'x', 16);                              // windage screw
    K.box(inset, 0.0048, 0.0009, 0.0068, 0.0125, 0.042, 0.0561, 0);
  }

  // cocking handle: the ribbed block behind the rear sight (animated bolt, origin at the block)
  const B = K.group(0, 0.0338, 0.0862);
  B.box(dark, 0.0265, 0.0187, 0.0224, 0, 0, 0, 0.0028);
  B.box(metal, 0.011, 0.0069, 0.0219, 0, -0.0006, -0.0206, 0);
  B.fine(() => {
    for (let i = 0; i < 6; i++) for (const s of S) B.box(low, 0.002, 0.0144, 0.0018, s * 0.0131, 0, -0.0086 + i * 0.0034, 0);
    for (let i = 0; i < 6; i++) B.box(low, 0.022, 0.0018, 0.0018, 0, 0.0091, -0.0086 + i * 0.0034, 0.0004);
    B.box(inset, 0.012, 0.0045, 0.0008, 0, 0, 0.0112, 0);
  });

  // rear end: end plate, hinge of the stock with its catch, sling loop
  K.box(low, 0.0365, 0.0139, 0.0043, 0, 0.0164, 0.1001, 0.0014);
  K.box(dark, 0.034, 0.0272, 0.0091, 0, -0.0055, 0.1113, 0.0022);
  K.box(metal, 0.0155, 0.0224, 0.0107, 0, -0.0002, 0.1177, 0.0018);
  K.fine(() => {
    K.box(metal, 0.02, 0.0059, 0.0112, 0, 0.0116, 0.1124, 0.0016);                                          // catch
    for (let i = 0; i < 3; i++) K.box(inset, 0.0204, 0.0008, 0.0012, 0, 0.0148, 0.1103 + i * 0.0028, 0);
    K.cylinder(edge, 0.0034, 0.0034, 0.0299, 0.0115, -0.005, 0.1167, 'y', 16);                              // hinge pin
    for (const s of S) for (const py of [0, 1]) { K.cylinder(edge, 0.0018, 0.0018, 0.0012, s * 0.0135, 0.0035 - py * 0.0176, 0.1159, 'z', 12); }
    wire(K, edge, [[-0.0145, 0.0014, 0.114], [-0.0145, 0.0041, 0.1236, 0.004], [-0.0145, -0.0159, 0.1284, 0.007], [-0.0145, -0.0141, 0.114]], 0.0011);
  });

  // the stock: two thin bars with a web between them, the gusset, the leg with its pad
  for (const py of [0, 1]) K.box(metal, 0.0072, 0.0053, 0.1362, 0, 0.0051 - py * 0.0107, 0.1882, 0.0022);
  K.box(low, 0.0026, 0.0091, 0.1335, 0, -0.0002, 0.1882, 0);
  plate(K, low, GUSSET, 0.0105, 0, 0.0022);
  plate(K, shell, LEG, 0.0225, 0, 0.0035);
  K.box(rubber, 0.0245, 0.0881, 0.0053, 0, -0.0333, 0.3287, 0.0024);
  K.fine(() => {
    for (let i = 0; i < 15; i++) K.box(inset, 0.0205, 0.0011, 0.0008, 0, 0.0054 - i * 0.0055, 0.3313, 0);
    for (const s of S) {
      K.cylinder(edge, 0.0026, 0.0026, 0.0016, s * 0.0052, 0.0009, 0.2609, 'x', 14); K.cylinder(edge, 0.0026, 0.0026, 0.0016, s * 0.0052, 0.0035, 0.3111, 'x', 14);
      plate(K, dark, [[0.2737, 0.0062, 0.0016], [0.3052, 0.0062, 0.0016], [0.3052, -0.0125, 0.0027], [0.2977, -0.0087, 0.0053], [0.2817, -0.0039, 0.0053], [0.2737, -0.0034, 0.0016]], 0.0016, s * 0.0054, 0.0005);
    }
    K.box(metal, 0.0095, 0.015, 0.0032, 0, -0.0002, 0.1842, 0.001);                                            // tie between the bars
  });

  // magazine: straight box with the ladder of witness windows, floor plate
  const Mg = K.group(0, -0.0733, -0.0064);
  const mh = 0.1188;
  Mg.box(low, 0.0258, mh, 0.0331, 0, -mh / 2, 0, 0.0035);
  Mg.box(dark, 0.0275, 0.005, 0.0352, 0, -mh - 0.0008, 0, 0.0016);
  Mg.fine(() => {
    for (const s of S) {
      const x = s * 0.0129, z = 0.001;
      Mg.box(dark, 0.0006, 0.052, 0.0074, x, -0.078, z, 0);
      for (const d of S) Mg.box(low, 0.0016, 0.056, 0.0016, x, -0.078, z + d * 0.0045, 0.0005);
      for (let i = 0; i < 5; i++) Mg.box(low, 0.0016, 0.0022, 0.0105, x, -0.0515 - i * 0.0133, z, 0.0006);
      Mg.cylinder(edge, 0.0019, 0.0019, 0.0008, x, -mh + 0.013, -0.0115, 'x', 12);
    }
    Mg.box(low, 0.011, mh - 0.02, 0.0016, 0, -mh / 2, -0.0166, 0.0006);
    Mg.box(inset, 0.012, 0.0008, 0.008, 0, -mh - 0.0036, 0, 0);
  });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, mz], eject: [0.022, 0.022, -0.0336], fore: [0, -0.0627, -0.1271],
    ud: { forePost: [-0.0258, -0.1242, 0.1], grip: { y: -0.0587, z: 0, rx: 0, w: 0.034, h: 0.09, d: 0.049 }, magHand: [-0.002, -0.1, 0.002], magDir: [0, -1, 0] },
  };
}
