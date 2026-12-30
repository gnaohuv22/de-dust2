// Galil AR: the short 5.56 Galil with the polymer furniture. An AK-type receiver with its rolled dust cover, a rail on the
// back of it and the two-eared rear sight behind the rail; the thick round handguard with ribs all the way round and a rail
// over the gas tube; the front sight tower with its two A-shaped ears on the gas block; a stepped barrel with the short
// slotted flash hider; a carbine stock on its tube and the long curved magazine with three pressed ribs.
// 0.9 m overall (butt z = +0.252, muzzle z = -0.65). Metric kit, origin at the pistol grip (see GUN_STYLE.md).
//
// userData contract: bolt = the bolt carrier with its upturned charging handle on the right (origin at the knob: the draw and
// the empty reload pull it, every shot cycles it), mag = the curved magazine (origin: the top centre), fore = support-hand
// point under the handguard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, rolled over to show the right one, and home. Keys: SPIN in twirl.js
const inspect = { dur: 4.35, up: 0.2, back: 0.25, hand: [
  [0, { at: [0.249, -0.194, -0.356], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.06, -0.09, 0.99] }],
  [0.1, { at: [0.215, -0.232, -0.403], m: [-0.08, -0.07, -0.99], u: [0.07, 0.99, -0.07], e: [0.01, -0.07, 1] }],
  [0.2, { at: [0.173, -0.225, -0.412], m: [-0.38, -0.13, -0.92], u: [-0.06, 0.99, -0.11], e: [0.23, -0.07, 0.97] }],
  [0.3, { at: [0.113, -0.213, -0.416], m: [-0.68, -0.15, -0.72], u: [-0.06, 0.99, -0.14], e: [0.48, -0.07, 0.87] }],
  [0.4, { at: [0.087, -0.211, -0.419], m: [-0.78, -0.07, -0.62], u: [0.04, 0.99, -0.16], e: [0.58, -0.12, 0.81] }],
  [0.5, { at: [0.073, -0.208, -0.423], m: [-0.81, 0.01, -0.58], u: [0.1, 0.99, -0.13], e: [0.6, -0.19, 0.77] }],
  [0.6, { at: [0.076, -0.203, -0.42], m: [-0.81, 0.06, -0.58], u: [0.13, 0.99, -0.08], e: [0.6, -0.25, 0.76] }],
  [0.8, { at: [0.075, -0.202, -0.422], m: [-0.8, 0.09, -0.6], u: [0.17, 0.98, -0.07], e: [0.58, -0.27, 0.76] }],
  [2.1, { at: [0.078, -0.201, -0.422], m: [-0.79, 0.09, -0.6], u: [0.14, 0.99, -0.04], e: [0.58, -0.28, 0.77] }],
  [2.2, { at: [0.081, -0.197, -0.42], m: [-0.79, 0.08, -0.61], u: [0.14, 0.99, -0.04], e: [0.57, -0.27, 0.77] }],
  [2.3, { at: [0.103, -0.181, -0.412], m: [-0.77, 0.11, -0.63], u: [0.11, 0.99, 0.04], e: [0.54, -0.32, 0.78] }],
  [2.4, { at: [0.131, -0.172, -0.41], m: [-0.72, 0.12, -0.69], u: [-0.01, 0.98, 0.18], e: [0.49, -0.37, 0.79] }],
  [2.5, { at: [0.152, -0.146, -0.403], m: [-0.64, 0.13, -0.75], u: [-0.38, 0.8, 0.46], e: [0.43, -0.52, 0.74] }],
  [2.7, { at: [0.133, -0.086, -0.344], m: [-0.55, 0.2, -0.81], u: [-0.8, 0.16, 0.58], e: [0.47, -0.67, 0.57] }],
  [2.8, { at: [0.125, -0.085, -0.344], m: [-0.55, 0.19, -0.82], u: [-0.81, 0.13, 0.57], e: [0.47, -0.67, 0.57] }],
  [2.95, { at: [0.124, -0.082, -0.342], m: [-0.55, 0.2, -0.81], u: [-0.81, 0.13, 0.58], e: [0.47, -0.67, 0.57] }],
  [3.3, { at: [0.128, -0.08, -0.344], m: [-0.55, 0.21, -0.81], u: [-0.8, 0.14, 0.58], e: [0.47, -0.67, 0.57] }],
  [3.4, { at: [0.126, -0.084, -0.345], m: [-0.55, 0.2, -0.81], u: [-0.8, 0.16, 0.58], e: [0.47, -0.67, 0.57] }],
  [3.5, { at: [0.135, -0.087, -0.326], m: [-0.51, 0.16, -0.85], u: [-0.77, 0.35, 0.53], e: [0.43, -0.63, 0.65] }],
  [3.6, { at: [0.148, -0.123, -0.386], m: [-0.46, 0.13, -0.88], u: [-0.62, 0.66, 0.42], e: [0.34, -0.53, 0.78] }],
  [3.7, { at: [0.154, -0.165, -0.397], m: [-0.42, 0.06, -0.91], u: [-0.21, 0.96, 0.16], e: [0.27, -0.32, 0.91] }],
  [3.8, { at: [0.195, -0.169, -0.397], m: [-0.36, 0.02, -0.93], u: [-0.12, 0.99, 0.07], e: [0.23, -0.24, 0.94] }],
  [3.9, { at: [0.207, -0.188, -0.4], m: [-0.27, 0.01, -0.96], u: [0.05, 1, -0.01], e: [0.17, -0.16, 0.97] }],
  [4.1, { at: [0.231, -0.231, -0.397], m: [-0.09, -0.01, -1], u: [0.04, 1, -0.01], e: [0.01, -0.13, 0.99] }],
  [4.35, { at: [0.249, -0.194, -0.356], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.06, -0.09, 0.99] }],
] };
export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.9, barrel: 0.39 };

const BORE = 0.05, GAS = 0.079, HG = 0.054;   // heights of the bore, the gas tube and the middle of the handguard

// a corner polygon with rounded corners: [z, y, radius] (or [x, y, radius] for a cross-section). A convex corner tighter than
// the bevel stays sharp (the bevel rounds it). fix: every rounded corner gives the same number of points (sections to loft)
function soft(pts, bevel = 0, seg = 4, hole = false, fix = false) {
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
    const m = fix ? seg : Math.max(1, Math.round(seg * Math.min(1.5, Math.abs(da))));
    for (let j = 0; j <= m; j++) out.push([+(cx + Math.cos(a0 + da * j / m) * R).toFixed(5), +(cy + Math.sin(a0 + da * j / m) * R).toFixed(5)]);
  }
  return out;
}

// skin over a row of closed rings (each the same number of [x, y, z] points), flat caps at both ends. Faces that meet at less
// than `crease` radians are shaded smooth, so one call gives round shoulders and sharp pressed ribs alike
function loft(K, mat, rings, crease = 0.62) {
  const geo = K.geo('loft' + crease + JSON.stringify(rings), () => {
    const V = rings.map(r => r.map(p => new THREE.Vector3(...p))), n = V[0].length, m = V.length, lim = Math.cos(crease), pos = [], nor = [];
    const N = [], e = new THREE.Vector3(), f = new THREE.Vector3(); let vol = 0;
    for (let i = 0; i < m - 1; i++) { N.push([]); for (let j = 0; j < n; j++) {
      const a = V[i][j], b = V[i][(j + 1) % n], c = V[i + 1][(j + 1) % n], d = V[i + 1][j], q = new THREE.Vector3().crossVectors(e.subVectors(c, a), f.subVectors(d, b));
      vol += e.crossVectors(a, b).dot(c) + e.crossVectors(a, c).dot(d); N[i].push(q.normalize());
    } }
    const mid = V.map(r => r.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / n));
    for (let j = 0, k = 1; j < n; j++, k = (j + 1) % n) vol += e.crossVectors(mid[0], V[0][k]).dot(V[0][j]) + e.crossVectors(mid[m - 1], V[m - 1][j]).dot(V[m - 1][k]);   // the caps count too
    const s = vol < 0 ? -1 : 1;
    const vn = (i, j, fi, fj) => {
      const o = new THREE.Vector3(), me = N[fi][fj];
      for (const di of [i - 1, i]) for (const dj of [(j + n - 1) % n, j % n]) if (di >= 0 && di < m - 1 && N[di][dj].dot(me) > lim) o.add(N[di][dj]);
      return (o.lengthSq() ? o.normalize() : o.copy(me)).multiplyScalar(s);
    };
    const tri = (p, q) => { for (const k of s > 0 ? [0, 1, 2] : [0, 2, 1]) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(q[k].x, q[k].y, q[k].z); } };
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, a = V[i][j], b = V[i][k], c = V[i + 1][k], d = V[i + 1][j], A = vn(i, j, i, j), B = vn(i, j + 1, i, j), C = vn(i + 1, j + 1, i, j), D = vn(i + 1, j, i, j);
      tri([a, b, c], [A, B, C]); tri([a, c, d], [A, C, D]);
    }
    for (const i of [0, m - 1]) {
      const r = V[i], c = mid[i], w = new THREE.Vector3(); for (let j = 0; j < n; j++) w.add(e.crossVectors(f.subVectors(r[j], c), new THREE.Vector3().subVectors(r[(j + 1) % n], c)));
      const out = new THREE.Vector3().subVectors(c, mid[i ? m - 2 : 1]).normalize(), flip = w.dot(out) < 0, ax = Math.abs(out.y) > 0.75 ? 'y' : 'z';
      for (const t of THREE.ShapeUtils.triangulateShape(r.map(p => ax === 'y' ? new THREE.Vector2(p.x, p.z) : new THREE.Vector2(p.x, p.y)), [])) {
        const [A, B, C] = t.map(k => r[k]), g = new THREE.Vector3().crossVectors(e.subVectors(B, A), f.subVectors(C, A)), ok = g.dot(out) > 0;
        for (const p of ok ? [A, B, C] : [A, C, B]) { pos.push(p.x, p.y, p.z); nor.push(out.x, out.y, out.z); }
      }
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return boxUV(G);
  });
  return K.mesh(geo, mat);
}
// turned part along Z round (x, y): [[z, radius], ...] from the front to the back, sharp steps stay sharp
function turn(K, mat, pts, y, sides, x = 0) {
  const n = K.hq ? sides : 8;
  return loft(K, mat, pts.map(([z, r]) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * Math.PI; return [+(x + Math.cos(a) * r).toFixed(5), +(y + Math.sin(a) * r).toFixed(5), z]; })), 0.5);
}
// cross-section given by its right half ([x, y, radius], top to bottom), mirrored
const both = (half, seg) => soft([...half, ...half.map(([x, y, r]) => [-x, y, r]).reverse()], 0, seg, false, true);
// picatinny rail with real teeth, its top at y
function rail(K, mat, z0, z1, y, w = 0.021, h = 0.0108) {
  if (!K.hq) return K.box(mat, w, h, z1 - z0, 0, y - h / 2, (z0 + z1) / 2);
  const n = Math.round((z1 - z0 + 0.0045) / 0.01), p = (z1 - z0 + 0.0045) / n, top = [];
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p - 0.0045; top.push([a, y - 0.003], [a, y], [b, y], [b, y - 0.003]); }
  K.box(mat, w * 0.72, h - 0.004, z1 - z0, 0, y - h + (h - 0.004) / 2, (z0 + z1) / 2, 0);
  return K.profile(mat, [[z0, y - 0.0052], ...top, [z1, y - 0.0052]], w, 0, 0.0007, [], { exact: true });
}

// receiver: the front of the magazine well rises to the handguard, the tail drops to the stock block
const REC = [[-0.2, 0.072], [-0.2, 0.024, 0.004], [-0.19, 0.013, 0.006], [-0.12, -0.0085, 0.006], [-0.02, -0.0085], [0.03, -0.0065, 0.01], [0.0535, 0.006, 0.008], [0.0565, 0.03], [0.0565, 0.066, 0.006], [0.05, 0.072]];
// the thicker rear part of the sides, and the angular magazine well in front of it
const SIDE = [[-0.113, 0.0665], [-0.104, 0.02], [-0.094, -0.0055, 0.003], [0.026, -0.0045, 0.008], [0.0475, 0.0075, 0.007], [0.0515, 0.03], [0.0515, 0.0665]];
const WELL = [[-0.194, 0.042, 0.002], [-0.182, 0.0415], [-0.15, 0.023, 0.006], [-0.108, 0.015], [-0.1, -0.012, 0.003], [-0.122, -0.012, 0.004], [-0.194, 0.0105, 0.004]];
const GUARD = [[-0.082, -0.004], [-0.082, -0.0345, 0.005], [-0.077, -0.0395, 0.004], [-0.022, -0.0395, 0.006], [-0.013, -0.032], [-0.013, -0.004]];
const GUARD_HOLE = [[-0.0775, -0.0075, 0.002], [-0.0775, -0.0345, 0.004], [-0.0265, -0.0345, 0.006], [-0.02, -0.027, 0.004], [-0.02, -0.0075, 0.002]];
const TRIGGER = [[-0.057, -0.004], [-0.0535, -0.0155, 0.008], [-0.0585, -0.029, 0.002], [-0.0555, -0.0305], [-0.047, -0.0165, 0.01], [-0.046, -0.004]];
const PADDLE = [[-0.098, -0.008], [-0.0965, -0.03, 0.004], [-0.0985, -0.043, 0.002], [-0.0915, -0.0445, 0.002], [-0.0875, -0.03, 0.006], [-0.086, -0.008]];
// one ear of the front sight, one of the rear sight
const EAR = [[-0.5145, 0.087], [-0.5145, 0.094], [-0.502, 0.1275, 0.005], [-0.4965, 0.1315, 0.004], [-0.4815, 0.1315, 0.004], [-0.476, 0.1275, 0.005], [-0.4625, 0.094], [-0.4625, 0.087]];
const EAR_HOLE = [[-0.507, 0.096, 0.002], [-0.4965, 0.1262, 0.003], [-0.4815, 0.1262, 0.003], [-0.47, 0.096, 0.002]];
const REAR_EAR = [[0.0035, 0.096], [0.005, 0.108, 0.006], [0.0125, 0.113, 0.004], [0.0165, 0.1205, 0.005], [0.029, 0.1205, 0.006], [0.0315, 0.108], [0.0315, 0.096]];
// lower half of the stock: the frame with its opening (a thin web fills it), the lever that lets it slide
const FRAME = [[0.084, 0.04], [0.241, 0.04], [0.241, -0.0835, 0.004], [0.219, -0.0785, 0.003], [0.2125, -0.071, 0.004], [0.198, -0.071, 0.005], [0.133, -0.0085, 0.01], [0.103, 0.0105, 0.012], [0.084, 0.0195, 0.004]];
const OPEN = [[0.128, 0.0165, 0.004], [0.228, 0.0165, 0.004], [0.228, -0.0685, 0.004], [0.2175, -0.064, 0.004], [0.2005, -0.06, 0.006], [0.1385, -0.0005, 0.008]];
const LEVER = [[0.1185, 0.0145, 0.003], [0.172, 0.0145, 0.004], [0.172, 0.0055, 0.004], [0.151, 0.0025, 0.006], [0.1475, -0.0045, 0.003], [0.1365, -0.0045, 0.004], [0.1185, 0.0055, 0.003]];

// maker's marks on the left of the receiver (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('GALIL AR', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('CAL. 5.56 mm / 3108724', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.052, 0.013), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.55, depthWrite: false }), -0.02335, 0.049, -0.066);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { inset } = P, edge = P.M('#5a5e64', 'metal');
  const metal = P.M('#33353a', 'paint'), cover = P.M('#3b3d42', 'paint'), barrel = P.M('#2b2d31', 'paint'), poly = P.M('#2a2b2e', 'polymer'), stock = P.M('#313337', 'polymer');
  const magm = P.M('#3f4246', 'paint'), comb = P.M('#383a3e', 'polymer');
  const S = [-1, 1];
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, hq ? 3 : 1), w, x, bevel, holes.map(h => soft(h, 0, hq ? 3 : 1, true)), { exact: true });
  const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);

  // ---- receiver, its thicker rear sides, magazine well
  plate(K, metal, REC, 0.04, 0, 0.003);
  for (const s of S) { plate(K, metal, SIDE, 0.0045, s * 0.021, 0.0014); plate(K, metal, WELL, 0.0052, s * 0.0202, 0.0015); }
  // dust cover: rolled section, the back end curls down
  const arch = (w, top, y0 = 0.068) => both([[w * 0.42, top, 0.006], [w * 0.9, top - 0.009, 0.007], [w, y0]], hq ? 3 : 1);
  loft(K, cover, (hq ? [[-0.2, 0.0185, 0.094], [-0.198, 0.02, 0.0955], [0.034, 0.02, 0.0955], [0.042, 0.0196, 0.0938], [0.0495, 0.0188, 0.0892], [0.0555, 0.0178, 0.083], [0.0585, 0.0168, 0.0775]] : [[-0.2, 0.02, 0.0955], [0.04, 0.02, 0.0955], [0.0585, 0.0168, 0.0775]]).map(([z, w, t]) => at(arch(w, t), z)));
  if (hq) for (const s of S) K.box(edge, 0.0022, 0.003, 0.236, s * 0.0207, 0.0695, -0.071, 0);                       // the lip the cover sits on
  // rear trunnion with the round recoil-spring button
  K.box(metal, 0.022, 0.0125, 0.0075, 0, 0.0755, 0.0575, 0.002);
  // rail on the cover, the front one over the gas tube
  rail(K, metal, -0.1185, 0.0, 0.1055);
  // rear sight: two round ears on a block, the aperture between them
  K.box(metal, 0.0225, 0.0075, 0.031, 0, 0.0985, 0.0178, 0.0015);
  for (const s of S) plate(K, metal, REAR_EAR, 0.004, s * 0.0092, 0.0012);
  K.fine(() => {
    plate(K, edge, [[0.0165, 0.1], [0.0165, 0.1155, 0.002], [0.0205, 0.1155, 0.002], [0.0205, 0.1035], [0.029, 0.1035], [0.029, 0.1]], 0.0075, 0, 0.0008);
    K.torus(edge, 0.0033, 0.0011, 0, 0.1135, 0.0185, 5, 12);
    for (const s of S) { K.cylinder(edge, 0.0042, 0.0042, 0.003, s * 0.0117, 0.1125, 0.023, 'x', 16); K.cylinder(inset, 0.0024, 0.0024, 0.0034, s * 0.0118, 0.1125, 0.023, 'x', 10); }
    K.cylinder(edge, 0.0042, 0.0046, 0.003, 0, 0.0755, 0.062, 'z', 16);
  });

  // right: ejection port with the carrier in it, the long selector lever; left: thumb selector, pins, marks
  K.box(inset, 0.0016, 0.0195, 0.093, 0.0204, 0.0775, -0.13, 0);
  plate(K, edge, [[0.031, 0.0285, 0.004], [0.031, 0.0385, 0.004], [-0.082, 0.058, 0.003], [-0.0855, 0.051, 0.002], [0.012, 0.03]], 0.0028, 0.0243, 0.0008);
  K.fine(() => {
    K.cylinder(edge, 0.0058, 0.0058, 0.004, 0.0247, 0.0335, 0.023, 'x', 18);
    K.box(edge, 0.006, 0.0032, 0.013, 0.027, 0.0535, -0.0805, 0.001);
    K.cylinder(edge, 0.006, 0.006, 0.004, -0.0242, 0.006, -0.003, 'x', 18);
    plate(K, edge, [[-0.0065, 0.003], [-0.0065, 0.009], [-0.026, 0.0115, 0.002], [-0.026, 0.007, 0.002]], 0.003, -0.0262, 0.0008);
    for (const s of S) {
      for (const [z, y, r] of [[-0.088, 0.0305, 0.0034], [-0.035, 0.019, 0.0034], [0.0395, 0.0555, 0.0028], [-0.0755, 0.002, 0.0026], [-0.175, 0.0305, 0.0034], [-0.185, 0.0585, 0.0028]]) {
        const x = s * (z < -0.12 ? (y > 0.045 ? 0.0202 : 0.0229) : 0.0233); K.cylinder(edge, r, r, 0.0016, x, y, z, 'x', 10); K.box(inset, 0.002, r * 0.4, r * 1.4, x, y, z, 0);
      }
      K.box(inset, 0.001, 0.0014, 0.128, s * 0.0232, 0.0125, -0.032, 0);                                     // seam of the lower
      K.box(edge, 0.001, 0.0012, 0.128, s * 0.0232, 0.0113, -0.032, 0);
      K.box(metal, 0.0018, 0.0085, 0.05, s * 0.0206, 0.0545, -0.151, 0.0008);                               // stiffening rib over the well
    }
    marking(K);
  });

  // bolt carrier + the upturned charging handle on the right: the animated `bolt` (origin = the knob)
  const B = K.group(0.035, 0.1015, -0.1);
  B.box(edge, 0.0024, 0.0145, 0.07, -0.0142, -0.024, -0.02, 0);
  B.fine(() => B.box(edge, 0.008, 0.01, 0.016, -0.0095, -0.0245, 0, 0.0015));
  B.rod(edge, [[-0.0125, -0.0245, 0], [-0.005, -0.0245, 0], [-0.0008, -0.021, 0], [0, -0.013, 0], [0, -0.004, 0]], 0.0036);
  B.cylinder(edge, 0.0058, 0.0048, 0.014, 0, 0, 0, 'y', 18);
  B.fine(() => { B.cylinder(edge, 0.0046, 0.0058, 0.0018, 0, 0.0079, 0, 'y', 18); B.cylinder(inset, 0.006, 0.006, 0.0012, 0, 0.0035, 0, 'y', 18); });

  // ---- pistol grip: round section, straight neck, swelling back, flared foot; trigger group
  const gr = [[0.066, 0.0125, -0.019, 0.0285], [0.053, 0.0135, -0.0225, 0.027], [0.037, 0.0145, -0.0235, 0.0245], [0.02, 0.0155, -0.0222, 0.024], [0.0, 0.0162, -0.021, 0.0262], [-0.02, 0.0164, -0.0205, 0.0288], [-0.04, 0.016, -0.0215, 0.0288], [-0.053, 0.0163, -0.0235, 0.0282], [-0.06, 0.0158, -0.025, 0.0275], [-0.0615, 0.015, -0.024, 0.0262]], RK = 0.24, GY = -0.062;
  const sec = (u, w, f, b) => { f *= 1.08; b *= 1.08; return soft([[-w, f, w * 0.75], [w, f, w * 0.75], [w, b, w * 0.95], [-w, b, w * 0.95]], 0, hq ? 4 : 1, false, true).map(([x, v]) => [x, +(GY + u * Math.cos(RK) + v * Math.sin(RK) * 0.35).toFixed(5), +(0.004 - u * Math.sin(RK) + v).toFixed(5)]); };
  loft(K, poly, (hq ? gr : [gr[0], gr[4], gr[9]]).map(r => sec(...r)), 0.7);
  K.fine(() => {
    const band = (u, h, w, f, b) => loft(K, stock, [sec(u + h, w - 0.0005, f + 0.0004, b - 0.0004), sec(u + h * 0.5, w, f, b), sec(u - h * 0.5, w, f, b), sec(u - h, w - 0.0005, f + 0.0004, b - 0.0004)], 0.5);
    band(0.015, 0.002, 0.0163, -0.0226, 0.0252); band(-0.0555, 0.0022, 0.0167, -0.0247, 0.0288);
    for (let i = 0; i < 6; i++) for (const s of S) K.box(stock, 0.0014, 0.0026, 0.026, s * 0.0164, GY + 0.0055 - i * 0.0088, 0.0075 + (i * 0.0088 - 0.0055) * RK, 0.0004).rotation.x = -0.12;   // side ribs
  });
  if (hq) plate(K, metal, GUARD, 0.0145, 0, 0.0014, [GUARD_HOLE]); else { K.box(metal, 0.0145, 0.005, 0.069, 0, -0.037, -0.0475); K.box(metal, 0.0145, 0.03, 0.005, 0, -0.022, -0.0795); }
  plate(K, edge, TRIGGER, 0.007, 0, 0.0014);
  if (hq) plate(K, metal, PADDLE, 0.013, 0, 0.0014);
  K.box(metal, 0.034, 0.006, 0.054, 0, -0.0085, 0.006, 0.0016);

  // ---- handguard: ribs all the way round, steel cap in front, two steel rings behind; barrel support inside
  const rib = [[-0.3985, 0.0385], [-0.397, 0.0402]];
  if (hq) for (let i = 0; i < 10; i++) { const z = -0.3825 + i * 0.016; rib.push([z - 0.0023, 0.0402], [z, 0.0378], [z + 0.0023, 0.0402]); }
  rib.push([-0.224, 0.0402]);
  turn(K, poly, rib, HG, 26);
  turn(K, metal, hq ? [[-0.3995, 0.032], [-0.407, 0.032], [-0.4075, 0.039], [-0.4065, 0.0408], [-0.399, 0.0408], [-0.3975, 0.038]] : [[-0.4075, 0.0405], [-0.398, 0.0405]], HG, 26);
  K.cylinder(inset, 0.0321, 0.0321, 0.002, 0, HG, hq ? -0.4 : -0.4078, 'z', 24);
  turn(K, metal, hq ? [[-0.2245, 0.039], [-0.224, 0.0418], [-0.219, 0.0418], [-0.2185, 0.0388], [-0.2125, 0.0388], [-0.212, 0.0412], [-0.207, 0.0412], [-0.2065, 0.038], [-0.1985, 0.0355]] : [[-0.2245, 0.0412], [-0.199, 0.036]], HG, 26);
  K.fine(() => {
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; K.cylinder(inset, 0.0021, 0.0021, 0.001, Math.cos(a) * 0.0358, HG + Math.sin(a) * 0.0358, -0.4076, 'z', 8); }
  });
  // rail over the gas tube on its saddle
  K.box(metal, 0.018, 0.012, 0.158, 0, 0.0955, -0.3045, 0.002);
  rail(K, metal, -0.3785, -0.2305, 0.1085);

  // ---- gas tube and block, front sight tower, bayonet lug with the sling loop
  turn(K, barrel, hq ? [[-0.527, 0.0088], [-0.5255, 0.0104], [-0.51, 0.0104], [-0.395, 0.0104]] : [[-0.526, 0.0104], [-0.38, 0.0104]], GAS, 20);
  plate(K, metal, [[-0.5145, 0.072, 0.005], [-0.5145, 0.0925], [-0.4625, 0.0925], [-0.4585, 0.084, 0.003], [-0.4585, 0.074, 0.004], [-0.4685, 0.067, 0.004], [-0.501, 0.067, 0.004]], 0.0244, 0, 0.003);
  plate(K, metal, [[-0.4985, 0.0375, 0.003], [-0.503, 0.071], [-0.466, 0.071], [-0.4725, 0.0375, 0.003]], 0.0215, 0, 0.0035);
  for (const s of S) if (hq) plate(K, metal, EAR, 0.0046, s * 0.0099, 0.0013, [EAR_HOLE]); else K.profile(metal, [[-0.5145, 0.09], [-0.497, 0.1315], [-0.481, 0.1315], [-0.4625, 0.09], [-0.473, 0.096], [-0.489, 0.124], [-0.504, 0.096]], 0.0046, s * 0.0099, 0);
  K.cylinder(edge, 0.0021, 0.0026, 0.032, 0, 0.1075, -0.49, 'y', 10);
  K.fine(() => {
    K.cylinder(metal, 0.0055, 0.0055, 0.006, 0, 0.0945, -0.49, 'y', 16);
    K.cylinder(edge, 0.0026, 0.0026, 0.0226, 0, 0.0625, -0.4925, 'x', 10); K.cylinder(edge, 0.0026, 0.0026, 0.0226, 0, 0.0625, -0.477, 'x', 10);
    K.torus(edge, 0.0072, 0.0016, 0, 0.0225, -0.462, 5, 14).rotation.y = Math.PI / 2;
    K.cylinder(inset, 0.0052, 0.0052, 0.001, 0, GAS, -0.5272, 'z', 14);
  });
  plate(K, metal, [[-0.478, 0.044], [-0.478, 0.032, 0.002], [-0.471, 0.029, 0.002], [-0.451, 0.029, 0.002], [-0.448, 0.044]], 0.0125, 0, 0.0014);
  // stepped barrel, flash hider with its collar
  turn(K, barrel, hq ? [[-0.602, 0.0078], [-0.5605, 0.0078], [-0.56, 0.0105], [-0.558, 0.0112], [-0.5535, 0.0112], [-0.553, 0.0098], [-0.449, 0.0098], [-0.4485, 0.0112], [-0.441, 0.0112], [-0.4405, 0.0092], [-0.395, 0.0092]] : [[-0.602, 0.0085], [-0.39, 0.0098]], BORE, 18);
  turn(K, metal, hq ? [[-0.6385, 0.0066], [-0.6495, 0.0066], [-0.65, 0.0074], [-0.65, 0.0104], [-0.649, 0.0113], [-0.613, 0.0113], [-0.6125, 0.0098], [-0.6105, 0.0098], [-0.61, 0.0125], [-0.605, 0.0125], [-0.6045, 0.0106], [-0.603, 0.0106], [-0.6025, 0.0125], [-0.5975, 0.0125], [-0.5965, 0.0105]] : [[-0.65, 0.0113], [-0.598, 0.0115]], BORE, 18);
  K.cylinder(inset, 0.0066, 0.0066, 0.0015, 0, BORE, hq ? -0.6385 : -0.6504, 'z', 16);
  K.fine(() => { for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; K.box(inset, 0.0032, 0.0036, 0.0255, Math.cos(a) * 0.0099, BORE + Math.sin(a) * 0.0099, -0.6285, 0).rotation.z = a; } });

  // ---- stock: block, tube, body with its round comb, frame below, butt pad
  K.box(metal, 0.036, 0.05, 0.013, 0, 0.0405, 0.062, 0.003);
  K.cylinder(barrel, 0.0165, 0.0165, 0.03, 0, 0.0455, 0.078, 'z', 24);
  const body = (w, t, b) => both([[w * 0.62, t, 0.011], [w, t - 0.013, 0.011], [w, b + 0.006, 0.004], [w * 0.84, b]], hq ? 4 : 1);
  loft(K, comb, (hq ? [[0.0795, 0.0165, 0.0655, 0.0245], [0.0815, 0.0185, 0.0685, 0.0215], [0.112, 0.0185, 0.0685, 0.0215], [0.1135, 0.0195, 0.0695, 0.0205], [0.236, 0.0195, 0.0695, 0.0205], [0.241, 0.0185, 0.0685, 0.0215]] : [[0.0795, 0.0185, 0.0685, 0.0215], [0.241, 0.0195, 0.0695, 0.0205]]).map(([z, w, t, b]) => at(body(w, t, b), z)));
  plate(K, stock, FRAME, 0.0265, 0, 0.0015, hq ? [OPEN] : []);
  K.fine(() => {
    K.profile(poly, [[0.12, 0.022], [0.234, 0.022], [0.234, -0.073], [0.198, -0.064], [0.13, 0.0]], 0.0125, 0, 0, [soft([[0.209, 0.0065, 0.005], [0.223, 0.0065, 0.005], [0.223, -0.0055, 0.005], [0.209, -0.0055, 0.005]], 0, 3, true)]);   // web in the opening, its sling slot
    for (const s of S) {
      K.box(stock, 0.0055, 0.0032, 0.03, s * 0.0085, -0.026, 0.2155, 0.0012); K.box(stock, 0.0055, 0.0032, 0.028, s * 0.0085, -0.046, 0.2165, 0.0012);
      K.box(stock, 0.0055, 0.0838, 0.0032, s * 0.0085, -0.0245, 0.2035, 0.0012);
      K.box(poly, 0.001, 0.0032, 0.106, s * 0.0193, 0.0425, 0.1725, 0); K.box(comb, 0.0026, 0.0024, 0.106, s * 0.0189, 0.0398, 0.1725, 0.0006);   // pressed line along the body
      K.cylinder(edge, 0.003, 0.003, 0.0016, s * 0.0193, 0.0425, 0.2305, 'x', 10);
    }
    K.cylinder(edge, 0.0034, 0.0034, 0.031, 0, 0.0095, 0.1255, 'x', 14);
  });
  if (hq) plate(K, poly, LEVER, 0.0305, 0, 0.0014);
  plate(K, poly, [[0.24, 0.0695], [0.2505, 0.0665, 0.006], [0.2535, 0.04, 0.03], [0.253, -0.04, 0.03], [0.2485, -0.0835, 0.005], [0.24, -0.086]], 0.037, 0, 0.0025);
  K.fine(() => {
    for (let i = 0; i < 12; i++) { const y = 0.058 - i * 0.0118; K.box(inset, 0.0335, 0.0022, 0.0016, 0, y, 0.2526 - Math.max(0, y - 0.035) * 0.1 - Math.max(0, -0.035 - y) * 0.085, 0); }
    for (const s of S) K.cylinder(edge, 0.0048, 0.0048, 0.002, s * 0.0182, 0.0405, 0.062, 'x', 16);
  });

  // ---- magazine: swept back to front along its curve, three pressed ribs on each side
  const Mg = K.group(0, -0.002, -0.1525), W = 0.0128, D = 0.0325, SW = 0.31;
  const msec = (() => {
    if (!hq) return [[-W, -D], [W, -D], [W, D], [-W, D]];
    const side = [[W - 0.003, -D], [W, -D + 0.003]];
    for (const v of [-0.0175, -0.0015, 0.0145]) side.push([W, v - 0.0042], [W + 0.0016, v - 0.0028], [W + 0.0016, v + 0.0028], [W, v + 0.0042]);
    side.push([W, D - 0.004], [W - 0.004, D]);
    return [...side, ...side.map(([x, v]) => [-x, v]).reverse()];
  })();
  // the arc: angle 0.1 rad at the top to SW + 0.1 at the lips of the floor plate
  const LEN = 0.211, ring = (t, k = 1) => {
    const a0 = 0.06, a = a0 + SW * t, R = LEN / SW, zc = -(Math.cos(a0) - Math.cos(a)) * R, yc = -(Math.sin(a) - Math.sin(a0)) * R;
    return msec.map(([x, v]) => [+(x * k).toFixed(5), +(yc - v * k * Math.sin(a)).toFixed(5), +(zc + v * k * Math.cos(a)).toFixed(5)]);
  };
  const cut = hq ? 9 : 2;
  loft(Mg, magm, Array.from({ length: cut + 1 }, (_, i) => ring(-0.08 + 1.08 * i / cut)), 0.4);
  loft(Mg, metal, (hq ? [[0.985, 1.02], [0.99, 1.09], [1.02, 1.09], [1.03, 1.03]] : [[0.985, 1.08], [1.03, 1.08]]).map(([t, k]) => ring(t, k)), 0.4);

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.65], eject: [0.03, 0.078, -0.12], fore: [0, 0.034, -0.315],
    ud: { grip: { y: -0.065, z: 0.003, rx: -RK, w: 0.033, h: 0.1, d: 0.044 }, magHand: [-0.01, -0.075, -0.014] },
  };
}
