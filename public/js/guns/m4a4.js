// M4A4: a carbine with the short barrel, drawn over the measured side view of a real one (receiver 197 mm long) with the front
// end of the CS2 weapon: the four-rail handguard with ribbed panels on its sides, the triangular front sight on the gas
// block, the birdcage flash hider right in front of it; flat-top receiver with a small folding rear sight, curved aluminium
// magazine, A2 grip and the wide sloped stock on its tube. 0.735 m overall (butt z = +0.229, muzzle z = -0.507).
// Metric kit; the outlines below have the bore at y = 0, z = 0 is the middle of the pistol grip.
//
// userData contract: bolt = the charging handle at the back of the upper (pulled by the draw and the empty reload, it does
// not cycle with the shots: boltFire = 0), carrier = the bolt carrier in the ejection port (cycles on every shot),
// mag = the 30-round magazine (origin: the mouth of the well), fore = support-hand point under the handguard,
// grip = right-hand block.
//
// ar(K, P) at the end of the first half holds what the two carbines have in common (m4a1s.js builds on it).
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS:GO's): the support hand lets go, the gun is held up on its left side in one hand; rolled over to show the right one, resting on the other hand, up and back over, and home. Keys: SPIN in twirl.js
const inspect = { dur: 5, up: 0.2, back: 0.25, left: [[0, 0], [0.08, 0.03], [0.2, 0.26], [0.36, 1], [3.1, 1], [3.23, 0.24], [3.32, 0.2], [3.42, 0], [3.82, 0], [4.02, 0.24], [4.4, 0.25], [4.5, 0.18], [4.64, 0]], hand: [
  [0, { at: [0.248, -0.175, -0.359], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.08, 0.07, 0.99] }],
  [0.1, { at: [0.275, -0.206, -0.419], m: [-0.23, -0.1, -0.97], u: [-0.01, 0.99, -0.1], e: [0.09, 0.08, 0.99] }],
  [0.2, { at: [0.249, -0.192, -0.411], m: [-0.4, -0.07, -0.91], u: [-0.06, 1, -0.06], e: [0.23, 0.03, 0.97] }],
  [0.3, { at: [0.209, -0.172, -0.387], m: [-0.49, 0.06, -0.87], u: [0.19, 0.98, -0.04], e: [0.37, -0.05, 0.93] }],
  [0.4, { at: [0.18, -0.156, -0.385], m: [-0.54, 0.18, -0.82], u: [0.31, 0.95, 0.01], e: [0.44, -0.16, 0.88] }],
  [0.5, { at: [0.158, -0.151, -0.387], m: [-0.61, 0.21, -0.77], u: [0.33, 0.94, -0.01], e: [0.5, -0.19, 0.85] }],
  [0.6, { at: [0.14, -0.156, -0.39], m: [-0.67, 0.18, -0.71], u: [0.32, 0.95, -0.06], e: [0.54, -0.17, 0.82] }],
  [0.7, { at: [0.122, -0.16, -0.395], m: [-0.73, 0.13, -0.67], u: [0.25, 0.96, -0.09], e: [0.58, -0.13, 0.81] }],
  [0.9, { at: [0.099, -0.173, -0.4], m: [-0.78, 0.07, -0.62], u: [0.18, 0.98, -0.1], e: [0.6, -0.09, 0.8] }],
  [1.4, { at: [0.094, -0.174, -0.397], m: [-0.8, 0.1, -0.59], u: [0.19, 0.98, -0.09], e: [0.62, -0.12, 0.78] }],
  [2, { at: [0.093, -0.173, -0.397], m: [-0.8, 0.09, -0.59], u: [0.17, 0.98, -0.08], e: [0.61, -0.11, 0.78] }],
  [3, { at: [0.093, -0.174, -0.399], m: [-0.8, 0.11, -0.59], u: [0.2, 0.98, -0.08], e: [0.61, -0.13, 0.78] }],
  [3.1, { at: [0.096, -0.155, -0.382], m: [-0.81, 0.18, -0.56], u: [0.21, 0.98, 0.02], e: [0.61, -0.21, 0.76] }],
  [3.2, { at: [0.102, -0.128, -0.368], m: [-0.82, 0.27, -0.51], u: [0.21, 0.96, 0.17], e: [0.59, -0.34, 0.73] }],
  [3.3, { at: [0.093, -0.107, -0.342], m: [-0.8, 0.28, -0.52], u: [0, 0.88, 0.47], e: [0.52, -0.47, 0.72] }],
  [3.4, { at: [0.056, -0.13, -0.389], m: [-0.83, 0.33, -0.45], u: [-0.44, 0.06, 0.9], e: [0.47, -0.67, 0.57] }],
  [3.55, { at: [0.04, -0.138, -0.379], m: [-0.83, 0.33, -0.46], u: [-0.48, -0.06, 0.87], e: [0.47, -0.67, 0.57] }],
  [3.7, { at: [0.036, -0.137, -0.381], m: [-0.81, 0.35, -0.49], u: [-0.52, -0.06, 0.85], e: [0.47, -0.67, 0.57] }],
  [3.8, { at: [0.04, -0.115, -0.369], m: [-0.75, 0.42, -0.53], u: [-0.59, -0.02, 0.81], e: [0.47, -0.67, 0.57] }],
  [3.9, { at: [0.082, -0.08, -0.383], m: [-0.65, 0.54, -0.52], u: [-0.55, 0.13, 0.82], e: [0.47, -0.67, 0.57] }],
  [4.05, { at: [0.124, -0.073, -0.31], m: [-0.57, 0.5, -0.65], u: [-0.21, 0.68, 0.7], e: [0.41, -0.63, 0.66] }],
  [4.2, { at: [0.14, -0.091, -0.311], m: [-0.54, 0.47, -0.7], u: [0.13, 0.87, 0.48], e: [0.41, -0.51, 0.76] }],
  [4.3, { at: [0.163, -0.102, -0.318], m: [-0.56, 0.42, -0.72], u: [0.21, 0.91, 0.37], e: [0.42, -0.45, 0.79] }],
  [4.4, { at: [0.179, -0.125, -0.312], m: [-0.47, 0.3, -0.83], u: [0.16, 0.95, 0.26], e: [0.35, -0.31, 0.88] }],
  [4.5, { at: [0.225, -0.165, -0.379], m: [-0.44, 0.15, -0.89], u: [0.1, 0.99, 0.12], e: [0.31, -0.17, 0.94] }],
  [4.6, { at: [0.269, -0.226, -0.42], m: [-0.25, -0.04, -0.97], u: [-0.01, 1, -0.04], e: [0.12, 0.02, 0.99] }],
  [4.8, { at: [0.284, -0.212, -0.42], m: [-0.1, 0.02, -0.99], u: [0, 1, 0.02], e: [0, -0.01, 1] }],
  [5, { at: [0.248, -0.175, -0.359], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.08, 0.07, 0.99] }],
] };
export const view = { pos: [0.19, -0.18, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.735, barrel: 0.262 };

export const BORE = 0.033;

// a corner polygon with rounded corners: [z, y, radius] (or [x, y, radius] for a cross-section). A convex corner tighter than
// the bevel stays sharp (the bevel rounds it). fix: every rounded corner gives the same number of points (sections to loft)
export function soft(pts, bevel = 0, seg = 4, hole = false, fix = false) {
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
// skin over a row of closed rings (each the same number of [x, y, z] points), flat caps at both ends. Faces that meet at less
// than `crease` radians are shaded smooth, so one call gives round shoulders and sharp pressed ribs alike
export function loft(K, mat, rings, crease = 0.62) {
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
export function turn(K, mat, pts, y, sides, x = 0) {
  const n = K.hq ? sides : 8;
  return loft(K, mat, pts.map(([z, r]) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * Math.PI; return [+(x + Math.cos(a) * r).toFixed(5), +(y + Math.sin(a) * r).toFixed(5), z]; })), 0.5);
}
// cross-section given by its right half ([x, y, radius], top to bottom), mirrored
export const both = (half, seg) => soft([...half, ...half.map(([x, y, r]) => [-x, y, r]).reverse()], 0, seg, false, true);
// picatinny rail with real teeth, its top at y (dir = -1: hanging under y)
export function rail(K, mat, z0, z1, y, w = 0.0212, h = 0.0108, dir = 1) {
  if (!K.hq) return K.box(mat, w, h, z1 - z0, 0, y - dir * h / 2, (z0 + z1) / 2);
  const n = Math.round((z1 - z0 + 0.0045) / 0.01), p = (z1 - z0 + 0.0045) / n, top = [];
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p - 0.0045; top.push([a, y - dir * 0.003], [a, y], [b, y], [b, y - dir * 0.003]); }
  K.box(mat, w * 0.72, h - 0.004, z1 - z0, 0, y - dir * (h - (h - 0.004) / 2), (z0 + z1) / 2, 0);
  return K.profile(mat, [[z0, y - dir * 0.0052], ...top, [z1, y - dir * 0.0052]], w, 0, dir > 0 ? 0.0007 : 0, [], { exact: true });
}

const S = [-1, 1];
// ---- outlines of the parts both carbines share: [z, y, corner radius]
const LOWER = [[-0.1965, -0.0115], [-0.1965, -0.0205, 0.005], [-0.187, -0.026, 0.004], [-0.182, -0.031, 0.004], [-0.183, -0.0655], [-0.1065, -0.0725], [-0.1045, -0.0535, 0.003], [-0.0085, -0.0535, 0.003],
  [-0.0035, -0.0425, 0.014], [0.0105, -0.0305, 0.014], [0.0175, -0.0245, 0.004], [0.0175, -0.0115]];
const WELL = [[-0.1815, -0.0155, 0.002], [-0.182, -0.032], [-0.1835, -0.0668], [-0.1105, -0.0733], [-0.108, -0.05], [-0.108, -0.0155, 0.002]];
const LIP = [[-0.1845, -0.0632, 0.0015], [-0.1851, -0.0686, 0.0015], [-0.1065, -0.0755, 0.0015], [-0.1055, -0.0705, 0.0015]];
const GUARD = [[-0.1085, -0.071], [-0.1085, -0.0752, 0.002], [-0.1, -0.0768, 0.004], [-0.0455, -0.0768, 0.003], [-0.0415, -0.073, 0.002], [-0.0415, -0.0515], [-0.0485, -0.0515], [-0.0495, -0.0672, 0.003], [-0.052, -0.0732, 0.003], [-0.1, -0.0732, 0.003]];
const TRIGGER = [[-0.0715, -0.0515], [-0.0668, -0.0598, 0.009], [-0.0725, -0.0705, 0.0015], [-0.0692, -0.0722, 0.001], [-0.0608, -0.0605, 0.01], [-0.0605, -0.0515]];
const FENCE = [[-0.117, -0.0195, 0.002], [-0.117, -0.0425, 0.005], [-0.107, -0.0455, 0.003], [-0.1025, -0.0385, 0.003], [-0.1035, -0.0195, 0.002]];
// front sight, z = 0 at the front of the handguard: the triangle, one ear at its top
const SIGHT = [[-0.0545, 0.004], [-0.0545, 0.012], [-0.0515, 0.0605], [-0.036, 0.0605], [-0.0015, 0.0205, 0.003], [-0.0015, 0.0125], [-0.015, 0.0125, 0.002], [-0.0405, 0.0125], [-0.0425, 0.004]];
const SIGHT_HOLE = [[-0.0418, 0.0182, 0.002], [-0.0405, 0.0522, 0.002], [-0.0365, 0.0528, 0.002], [-0.0115, 0.0232, 0.003], [-0.0125, 0.0182, 0.002]];
const EAR = [[-0.0518, 0.0565], [-0.0508, 0.0708, 0.0035], [-0.0442, 0.0708, 0.0035], [-0.0392, 0.0642, 0.004], [-0.0326, 0.0565]];

// the shared surface with a finer grain: at this distance the full normal map reads as leather, not as parkerised metal
const FINE = new Map();
export function finer(m, k) {
  if (!m.normalMap) return m;
  if (!FINE.has(m)) { const c = m.clone(); c.normalScale.multiplyScalar(k); FINE.set(m, c); }
  return FINE.get(m);
}

export function ar(K, P) {
  const hq = K.hq, { inset } = P, c = hq ? 2 : 1;
  const mat = {   // (the flat colours of the third-person model are lighter: it has no reflections)
    metal: finer(P.M(hq ? '#34363a' : '#3f4247', 'paint'), 0.35), upper: finer(P.M(hq ? '#3b3d41' : '#484b50', 'paint'), 0.35), barrel: finer(P.M(hq ? '#2c2e31' : '#383b3f', 'paint'), 0.3), poly: finer(P.M(hq ? '#28292c' : '#34363a', 'polymer'), 0.45),
    edge: P.M('#5d6066', 'metal'), mag: finer(P.M('#595b5e', 'paint'), 0.3), inset,
  };
  const { metal, upper, barrel, poly, edge, mag } = mat;
  // side profile / plate across the gun / plate lying flat, all with their bevel cut out of the outline
  const plate = (kit, m, pts, w, x, bevel, holes = []) => kit.profile(m, soft(pts, hq ? bevel : 0, c), w, x, bevel, holes.map(h => soft(h, 0, c, true)), { exact: true });
  const face = (kit, m, pts, d, z, bevel = 0, holes = []) => { const o = plate(kit, m, pts, d, 0, bevel, holes); o.rotation.y = Math.PI / 2; o.position.z += z; return o; };   // [x, y]
  const flat = (kit, m, pts, h, y, bevel = 0) => { const o = plate(kit, m, pts.map(([z, x, r]) => [z, -x, r]), h, 0, bevel); o.rotation.z = Math.PI / 2; o.position.y += y; return o; };     // [z, x]
  const at = (pts, z) => pts.map(([x, y]) => [x, y, typeof z === 'function' ? z(x, y) : z]);
  const pin = (s, x, y, z, r = 0.0032) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 10); K.box(inset, 0.0019, r * 0.4, r * 1.3, s * x, y, z, 0); };

  // ---- upper receiver: a round-shouldered bar with a flat deck; on the right a plate with the ejection port in it, the
  // carrier runs behind it. deck: height of its flat top
  function receiver(deck = 0.0215) {
    const sec = (k, d = deck) => soft([[-0.0095, d, 0.002], [0.0095, d, 0.002], [hq ? 0.0148 : 0.0165, 0.0158, 0.003], [hq ? 0.0158 : 0.0185, 0.004, 0.004], [hq ? 0.0158 : 0.0185, -0.0125], [-0.017, -0.0125, 0.002], [-0.0187, -0.005, 0.008], [-0.0187, 0.0055, 0.009], [-0.0158, 0.0168, 0.007]], 0, hq ? 3 : 1, false, true).map(([x, y]) => [x * k, y * k]);
    loft(K, upper, (hq ? [[-0.201, 0.96], [-0.1998, 1], [-0.0075, 1], [-0.0055, 0.965]] : [[-0.201, 1], [-0.0055, 1]]).map(([z, k]) => at(sec(k), z)), 0.6);
    if (hq) {
      plate(K, upper, [[-0.2005, -0.0125], [-0.2005, 0.0125, 0.003], [-0.195, 0.0158, 0.003], [-0.012, 0.0158, 0.003], [-0.006, 0.011, 0.003], [-0.006, -0.0125]], 0.0036, 0.0167, 0.0014, [[[-0.1445, 0.0118, 0.003], [-0.0815, 0.0118, 0.003], [-0.0815, -0.0072, 0.003], [-0.1445, -0.0072, 0.003]]]);
      K.box(inset, 0.0006, 0.0205, 0.066, 0.0159, 0.0023, -0.113, 0);
    } else K.box(inset, 0.0006, 0.019, 0.063, 0.0187, 0.0023, -0.113);
    const Cr = K.group(0.0166, 0.0023, -0.113), cx = hq ? 0 : 0.0023;
    Cr.box(edge, 0.001, 0.0178, 0.06, cx, 0, 0, 0);
    Cr.fine(() => { Cr.box(inset, 0.0013, 0.0178, 0.0012, 0, 0, -0.012, 0); Cr.box(metal, 0.0014, 0.0062, 0.034, 0, 0.0035, 0.0125, 0); Cr.box(inset, 0.0013, 0.005, 0.006, 0, -0.004, -0.0215, 0); });
    // brass deflector behind the port, forward assist, the open dust cover under the port
    loft(K, upper, [at([[0.0165, 0.013], [0.0184, 0.013], [0.0184, -0.009], [0.0165, -0.009]], -0.0792), at([[0.0165, 0.0142], [0.0255, 0.0085], [0.0255, -0.0055], [0.0165, -0.0095]], -0.0672), at([[0.0165, 0.0142], [0.025, 0.0085], [0.025, -0.0055], [0.0165, -0.0095]], -0.0645), at([[0.0165, 0.0125], [0.0182, 0.009], [0.0182, -0.0055], [0.0165, -0.0085]], -0.0585)], 0.3);
    const tilt = (o) => { o.rotation.order = 'YXZ'; o.rotation.y = 0.5; return o; };
    tilt(K.cylinder(upper, 0.0082, 0.0076, 0.028, 0.0168, 0.003, -0.0375, 'z', 20));
    K.fine(() => { tilt(K.cylinder(edge, 0.0062, 0.0062, 0.0075, 0.0249, 0.003, -0.0227, 'z', 18)); tilt(K.cylinder(edge, 0.0056, 0.0062, 0.0014, 0.027, 0.003, -0.0188, 'z', 18)); });
    K.fine(() => {
      const d = K.box(poly, 0.0014, 0.0185, 0.0635, 0.0217, -0.0185, -0.113, 0); d.rotation.z = 0.2;
      K.cylinder(edge, 0.0016, 0.0016, 0.074, 0.0192, -0.0092, -0.113, 'z', 10);
      K.box(poly, 0.0024, 0.005, 0.012, 0.0236, -0.0225, -0.113, 0.0006).rotation.z = 0.2;
      // left: the boss for the cam pin, the ring at the back, the rib along the lower edge
      plate(K, upper, [[-0.1775, 0.0045], [-0.1735, 0.0165, 0.004], [-0.1525, 0.0165, 0.004], [-0.1485, 0.0045]], 0.0042, -0.018, 0.0014);
      K.box(upper, 0.0026, 0.0022, 0.186, -0.0178, -0.0112, -0.1035, 0.0008);
    });
    return Cr.obj;
  }

  // ---- lower receiver, magazine well with its flared lip, trigger group, the controls on the left, pins
  function lower() {
    plate(K, metal, LOWER, 0.0236, 0, 0.0022);
    plate(K, metal, WELL, 0.0312, 0, 0.0024);
    if (hq) plate(K, metal, LIP, 0.0342, 0, 0.0014);
    turn(K, metal, hq ? [[-0.006, 0.0165], [-0.0045, 0.0198], [0.0, 0.0202], [0.0155, 0.0202], [0.0175, 0.0188]] : [[-0.006, 0.0202], [0.0175, 0.0202]], 0, 22);      // the ring the buffer tube screws into
    if (hq) plate(K, metal, GUARD, 0.0118, 0, 0.0012); else { K.box(metal, 0.0118, 0.0036, 0.066, 0, -0.075, -0.075); K.box(metal, 0.0118, 0.024, 0.006, 0, -0.064, -0.045); }
    plate(K, edge, TRIGGER, 0.0068, 0, 0.0014);
    K.fine(() => {
      // line under the upper, bolt catch: round paddle above, long tail below
      K.box(inset, 0.0012, 0.0012, 0.05, -0.0119, -0.0165, -0.066, 0);
      plate(K, edge, [[-0.1035, -0.0145, 0.004], [-0.1035, -0.0295, 0.003], [-0.1005, -0.0325], [-0.1012, -0.0425, 0.002], [-0.0958, -0.0425, 0.002], [-0.0948, -0.0325], [-0.0925, -0.0295, 0.003], [-0.0925, -0.0145, 0.004]], 0.0042, -0.0143, 0.0012);
      K.cylinder(edge, 0.0052, 0.0052, 0.0034, -0.0172, -0.0195, -0.098, 'x', 18); K.cylinder(metal, 0.0036, 0.0036, 0.0008, -0.0191, -0.0195, -0.098, 'x', 16);
      for (let i = 0; i < 3; i++) K.box(inset, 0.0006, 0.0008, 0.006, -0.01945, -0.0176 - i * 0.0019, -0.098, 0);
      K.box(metal, 0.004, 0.0052, 0.014, -0.0128, -0.0335, -0.098, 0.0012);
      // magazine catch: its end on the left, button in its fence on the right
      plate(K, metal, FENCE, 0.0036, 0.0158, 0.0012); K.cylinder(edge, 0.0052, 0.0052, 0.0042, 0.0168, -0.031, -0.1095, 'x', 18);
      for (let i = 0; i < 3; i++) K.box(inset, 0.0005, 0.0008, 0.008, 0.019, -0.0283 - i * 0.0018, -0.1095, 0);
      K.box(inset, 0.0009, 0.0078, 0.0148, -0.0154, -0.031, -0.1215, 0); K.box(metal, 0.0014, 0.0064, 0.0134, -0.0154, -0.031, -0.1215, 0);
      // safety: disc and lever on the left, the stub on the right
      K.cylinder(edge, 0.0052, 0.0052, 0.0032, -0.0128, -0.0305, -0.0335, 'x', 20);
      plate(K, edge, [[-0.036, -0.0272, 0.002], [-0.036, -0.0338, 0.002], [-0.0175, -0.0322, 0.002], [-0.0155, -0.0285, 0.002], [-0.0185, -0.026, 0.002]], 0.0032, -0.0154, 0.001);
      K.cylinder(edge, 0.0046, 0.0046, 0.0028, 0.0126, -0.0305, -0.0335, 'x', 18); K.box(inset, 0.0008, 0.0015, 0.0066, 0.0139, -0.0305, -0.0335, 0);
      for (const s of S) {
        pin(s, 0.0122, -0.0205, -0.1905, 0.0036); pin(s, 0.0122, -0.0195, -0.006, 0.0036); pin(s, 0.0121, -0.038, -0.0565, 0.0024); pin(s, 0.0121, -0.041, -0.0795, 0.0024);
        K.box(metal, 0.0012, 0.0275, 0.0016, s * 0.0157, -0.0435, -0.1165, 0);                       // step at the back of the well
        K.box(metal, 0.0012, 0.0016, 0.058, s * 0.0157, -0.0535, -0.146, 0);
      }
    });
  }
  // engraving on the left of the well (first person; a transparent decal)
  function marking(name, line) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#c9cdc8';
      ctx.font = 'bold 30px monospace'; ctx.fillText(name, 4, 30);
      ctx.font = '19px monospace'; ctx.fillText('CAL. 5.56 MM', 4, 58); ctx.fillText(line, 4, 82);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const label = K.mesh(new THREE.PlaneGeometry(0.036, 0.0135), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.45, depthWrite: false }), -0.01575, -0.0435, -0.151);
      label.rotation.y = -Math.PI / 2;
      label.castShadow = false;
    } catch { /* no DOM */ }
  }

  // ---- A2 grip: straight back, one finger bump in front, flared foot. The ud.grip block for the right hand comes with it
  const RK = 0.41, GY = -0.103, GZ = 0.005;
  function grip() {
    const sec = (u, w, f, b) => soft([[-w * 0.8, f, w * 0.7], [w * 0.8, f, w * 0.7], [w, (f + b) * 0.5, 0.012], [w * 0.86, b, w * 0.8], [-w * 0.86, b, w * 0.8], [-w, (f + b) * 0.5, 0.012]], 0, hq ? 3 : 1, false, true)
      .map(([x, v]) => [x, +(GY + u * Math.cos(RK) + v * Math.sin(RK) * 0.75).toFixed(5), +(GZ - u * Math.sin(RK) + v * Math.cos(RK) * 1.02).toFixed(5)]);
    const rows = [[0.062, 0.0118, -0.019, 0.0215], [0.046, 0.0125, -0.0205, 0.0205], [0.03, 0.0135, -0.021, 0.0212], [0.02, 0.014, -0.0208, 0.022], [0.014, 0.0142, -0.0225, 0.0222], [0.0095, 0.0143, -0.0262, 0.0224], [0.0045, 0.0144, -0.0255, 0.0226],
      [-0.0005, 0.0145, -0.0212, 0.023], [-0.018, 0.0148, -0.0208, 0.0238], [-0.036, 0.0152, -0.0218, 0.0246], [-0.0455, 0.0154, -0.0225, 0.025], [-0.048, 0.0142, -0.0212, 0.0238]];
    loft(K, poly, (hq ? rows : [rows[0], rows[7], rows[11]]).map(r => sec(...r)), 0.7);
    K.fine(() => {
      for (let i = 0; i < 11; i++) { const [, y, z] = sec(0.026 - i * 0.006, 0.014, 0, 0.0226 + Math.max(0, i - 4) * 0.0004).reduce((a, p) => p[2] > a[2] ? p : a, [0, 0, -9]); K.box(poly, 0.0165, 0.0026, 0.0022, 0, y, z - 0.0015, 0).rotation.x = -RK; }   // serrated back
      for (const s of S) for (let i = 0; i < 8; i++) { const u = 0.0215 - i * 0.0068, v = 0.002; K.box(poly, 0.0012, 0.0032, 0.024, s * (0.0143 + i * 0.00012), GY + u * Math.cos(RK) + v * Math.sin(RK), GZ - u * Math.sin(RK) + v, 0.0004).rotation.x = -RK; }  // checkered sides
      K.cylinder(inset, 0.004, 0.004, 0.001, 0, GY - 0.0481 * Math.cos(RK), GZ + 0.0481 * Math.sin(RK), 'y', 12).rotation.x = -RK;
    });
    return { y: BORE + GY, z: GZ, rx: -RK, w: 0.029, h: 0.1, d: 0.046 };
  }

  // ---- charging handle: the T at the back with its latch on the left; the animated `bolt`
  function handle() {
    const Ch = K.group(0, 0.0172, 0.001);
    if (!hq) { Ch.box(edge, 0.044, 0.0072, 0.011, 0, 0, 0.0015); return Ch.obj; }
    flat(Ch, metal, [[-0.03, -0.0055], [-0.03, 0.0055], [-0.0055, 0.0062, 0.002], [-0.0035, 0.0225, 0.003], [0.0062, 0.0208, 0.003], [0.0092, 0.0085, 0.003], [0.0092, -0.0085, 0.003], [0.0062, -0.0208, 0.003], [-0.0035, -0.0225, 0.003], [-0.0055, -0.0062, 0.002]], 0.0074, 0, 0.0014);
    flat(Ch, edge, [[-0.0105, -0.0195, 0.002], [-0.0105, -0.0245, 0.002], [-0.003, -0.0272, 0.002], [0.0052, -0.0262, 0.002], [0.0058, -0.014, 0.002], [-0.002, -0.0165, 0.002]], 0.0086, 0, 0.0012);
    for (let i = 0; i < 4; i++) Ch.box(inset, 0.0012, 0.0088, 0.001, -0.0264 + Math.abs(i - 1.5) * 0.0002, 0, -0.0038 + i * 0.0022, 0);
    for (let i = 0; i < 4; i++) for (const s of S) Ch.box(edge, 0.0065, 0.0009, 0.0012, s * 0.0135, 0.0036, -0.001 + i * 0.0021, 0);
    return Ch.obj;
  }

  // ---- magazine: swept along its curve, three flat fields with two grooves on each side, steel floor plate
  function magazine(len) {
    const Mg = K.group(0, -0.0695, -0.1455), W = 0.0115, D = 0.0302, A0 = 0.095, SW = 0.2, up = 0.034;
    let half = [[W, -D], [W, D]];
    if (hq) {
      half = [[W - 0.0035, -D], [W, -D + 0.0035]];
      for (const v of [-0.0015, 0.0135]) half.push([W, v - 0.0028], [W - 0.0026, v - 0.0016], [W - 0.0026, v + 0.0016], [W, v + 0.0028]);
      half.push([W, D - 0.003], [W - 0.003, D]);
    }
    const msec = [...half, ...half.map(([x, v]) => [-x, v]).reverse()];
    // straight inside the well (t < 0), then an arc whose angle grows from A0 to A0 + SW
    const ring = (t, k = 1, pts = msec) => {
      const s = Math.max(0, t), a = A0 + SW * s, R = len / SW, l = Math.min(0, t) * up;
      const zc = -(Math.cos(A0) - Math.cos(a)) * R - l * Math.sin(A0), yc = -(Math.sin(a) - Math.sin(A0)) * R - l * Math.cos(A0);
      return pts.map(([x, v]) => [+(x * k).toFixed(5), +(yc - v * k * Math.sin(a)).toFixed(5), +(zc + v * k * Math.cos(a)).toFixed(5)]);
    };
    loft(Mg, mag, (hq ? [-1, 0, 0.16, 0.32, 0.48, 0.64, 0.82, 0.985] : [-0.3, 0.5, 0.985]).map(t => ring(t)), 0.4);
    loft(Mg, metal, (hq ? [[0.978, 1.0], [0.982, 1.05], [1.012, 1.05], [1.018, 1.0]] : [[0.98, 1.04], [1.018, 1.04]]).map(([t, k]) => ring(t, k)), 0.4);
    Mg.fine(() => {
      Mg.box(edge, 0.0135, 0.002, 0.046, 0, up + 0.0005, 0.002, 0);
      for (const s of S) for (const v of [-0.0015, 0.0135]) loft(Mg, metal, [-0.15, 0.2, 0.46, 0.72, 0.97].map(t => ring(t, 1, [[s * 0.008, v - 0.0015], [s * 0.0096, v - 0.0015], [s * 0.0096, v + 0.0015], [s * 0.008, v + 0.0015]])), 0.6);     // the dark ground of the grooves
    });
    return Mg.obj;
  }

  // ---- gas block with the triangular front sight, bayonet lug and sling loop; hg = front of the handguard
  function frontSight(hg) {
    const z = (pts) => pts.map(([a, b, r]) => [a + hg, b, r]);
    plate(K, metal, z(SIGHT), 0.0122, 0, 0.0022, [z(SIGHT_HOLE)]);
    turn(K, metal, hq ? [[hg - 0.0562, 0.0114], [hg - 0.0552, 0.0126], [hg - 0.0415, 0.0126], [hg - 0.0405, 0.0114]] : [[hg - 0.056, 0.0126], [hg - 0.041, 0.0126]], 0, 16);
    if (hq) turn(K, metal, [[hg - 0.0162, 0.0114], [hg - 0.0152, 0.0126], [hg - 0.0042, 0.0126], [hg - 0.0032, 0.0114]], 0, 16);
    K.cylinder(barrel, 0.0034, 0.0034, 0.05, 0, 0.0152, hg - 0.018, 'z', 12);                       // gas tube
    if (!hq) { K.box(metal, 0.014, 0.012, 0.015, 0, 0.0645, hg - 0.0425); return; }
    for (const s of S) plate(K, metal, z(EAR), 0.0034, s * 0.0045, 0.0011);
    K.cylinder(edge, 0.0011, 0.0013, 0.011, 0, 0.0645, hg - 0.0425, 'y', 10); K.cylinder(edge, 0.0036, 0.0036, 0.0016, 0, 0.0606, hg - 0.0425, 'y', 14);
    plate(K, metal, z([[-0.053, -0.008], [-0.053, -0.0165, 0.002], [-0.0572, -0.0185, 0.001], [-0.0572, -0.0235, 0.002], [-0.0395, -0.0235, 0.002], [-0.0395, -0.0195, 0.001], [-0.0425, -0.0165, 0.002], [-0.0425, -0.008]]), 0.0125, 0, 0.0014);
    K.cylinder(metal, 0.0032, 0.0032, 0.0165, 0, -0.0205, hg - 0.048, 'x', 12);
    for (const dz of [-0.049, -0.0098]) { K.cylinder(edge, 0.0018, 0.0018, 0.0262, 0, -0.0085, hg + dz, 'x', 10); K.box(metal, 0.0234, 0.0075, 0.0072, 0, -0.0088, hg + dz, 0.0016); }
    // sling loop
    plate(K, metal, z([[-0.0172, -0.009], [-0.0172, -0.0185, 0.003], [-0.0052, -0.0185, 0.003], [-0.0052, -0.009]]), 0.0085, 0, 0.0014);
    plate(K, edge, z([[-0.0262, -0.0165, 0.003], [-0.0302, -0.0352, 0.004], [0.0012, -0.0352, 0.004], [0.0002, -0.0165, 0.003]]), 0.0033, 0, 0.0009, [z([[-0.0232, -0.0197, 0.002], [-0.0262, -0.0322, 0.002], [-0.002, -0.0322, 0.002], [-0.003, -0.0197, 0.002]])]);
  }

  // ---- buffer tube with its positions, castle nut and end plate; z1 = where the stock covers it
  function tube(z1) {
    turn(K, barrel, hq ? [[0.012, 0.0147], [0.0245, 0.0147], [0.0248, 0.0142], [z1, 0.0142]] : [[0.012, 0.0145], [z1, 0.0145]], 0, 20);
    K.fine(() => {
      face(K, metal, [[-0.0162, 0.0125, 0.008], [0.0162, 0.0125, 0.008], [0.0185, -0.004, 0.008], [0.011, -0.0285, 0.006], [-0.011, -0.0285, 0.006], [-0.0185, -0.004, 0.008]], 0.0036, 0.0195, 0.001);
      turn(K, metal, [[0.0212, 0.0168], [0.0218, 0.0178], [0.0288, 0.0178], [0.0296, 0.0165]], 0, 20);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; K.box(inset, 0.0022, 0.0036, 0.0032, Math.cos(a) * 0.0174, Math.sin(a) * 0.0174, 0.0278, 0).rotation.z = a; }
      K.box(barrel, 0.0085, 0.0052, z1 - 0.031, 0, -0.0152, (z1 + 0.031) / 2, 0.0012);
      for (let z = 0.042; z < z1; z += 0.0165) K.box(inset, 0.0036, 0.0006, 0.0036, 0, -0.0178, z, 0);
    });
  }
  return { mat, plate, face, flat, at, pin, receiver, lower, marking, grip, handle, magazine, frontSight, tube };
}

// ---------------------------------------------------------------------------------------------------------------- M4A4
const HG = -0.371;   // front of the handguard
const WEB = [[0.074, -0.014], [0.2235, -0.014], [0.2235, -0.1, 0.004], [0.2115, -0.102, 0.004], [0.1995, -0.0865, 0.006], [0.1685, -0.052, 0.008], [0.1505, -0.0465, 0.006], [0.147, -0.0385, 0.003], [0.1, -0.0355, 0.004], [0.092, -0.0415, 0.003], [0.078, -0.041, 0.004]];
const WEB_HOLE = [[0.1745, -0.0385, 0.004], [0.2125, -0.0385, 0.004], [0.2125, -0.0855, 0.004], [0.2045, -0.0815, 0.004], [0.177, -0.0505, 0.006]];

export function build(g, hq) {
  const K = makeKit(g, { hq, origin: [0, -BORE, 0] });
  const P = palette(hq), A = ar(K, P), { mat, plate, face, at } = A, { metal, upper, barrel, poly, edge, inset } = mat;
  const stock = finer(P.M(hq ? '#36383b' : '#424549', 'polymer'), 0.4), rubber = P.rubber;

  const carrier = A.receiver();
  rail(K, upper, -0.2005, -0.0095, 0.0308);
  A.lower();
  K.fine(() => A.marking('M4A4', 'W 308417'));
  const grip = A.grip(), bolt = A.handle();

  // ---- rear sight on the rail: clamp with its knob, two round wings, the aperture between them
  K.box(metal, 0.0265, 0.0088, 0.0315, 0, 0.0305, -0.03, 0.002);
  if (hq) {
    K.cylinder(edge, 0.0044, 0.0044, 0.005, -0.0152, 0.0318, -0.0375, 'x', 16); K.cylinder(edge, 0.0036, 0.0036, 0.004, 0.0145, 0.0305, -0.0375, 'x', 6);
    plate(K, metal, [[-0.0425, 0.0335], [-0.0425, 0.0405, 0.003], [-0.037, 0.0435, 0.003], [-0.019, 0.0435, 0.003], [-0.0155, 0.0395, 0.003], [-0.0155, 0.0335]], 0.0195, 0, 0.0018);
    const WING = [[-0.0345, 0.0415], [-0.0375, 0.0525, 0.006], [-0.0385, 0.0625, 0.007], [-0.0335, 0.0722, 0.006], [-0.0225, 0.0735, 0.006], [-0.0155, 0.0665, 0.007], [-0.0155, 0.0565, 0.006], [-0.0205, 0.0485, 0.005], [-0.0205, 0.0415]];
    for (const s of S) { plate(K, metal, WING, 0.0042, s * 0.0098, 0.0013); K.cylinder(edge, 0.0052, 0.0052, 0.0032, s * 0.0127, 0.0605, -0.0268, 'x', 14); K.cylinder(inset, 0.0022, 0.0022, 0.0036, s * 0.0128, 0.0605, -0.0268, 'x', 6); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(edge, 0.003, 0.0016, 0.0016, -0.0127, 0.0605 + Math.cos(a) * 0.0052, -0.0268 + Math.sin(a) * 0.0052, 0).rotation.x = a; }
    // aperture: a ring on a stem, a drum under it
    face(K, metal, [[-0.0042, 0.044], [-0.0042, 0.0605], [0.0042, 0.0605], [0.0042, 0.044]], 0.0032, -0.0268, 0.0008);
    K.torus(edge, 0.0052, 0.0017, 0, 0.0652, -0.0268, 6, 18);
    K.cylinder(edge, 0.0046, 0.0046, 0.0125, 0, 0.0498, -0.0262, 'x', 20);
  } else { K.box(metal, 0.022, 0.04, 0.02, 0, 0.0535, -0.027); }

  // ---- delta ring, handguard: eight-sided core with cooling slots, rails above and below, ribbed panels on the sides
  turn(K, metal, hq ? [[-0.2265, 0.0262], [-0.2255, 0.0272], [-0.2165, 0.0272], [-0.2155, 0.0262], [-0.2045, 0.0218], [-0.2, 0.0212]] : [[-0.226, 0.0272], [-0.2, 0.0212]], 0, 24);
  const core = [[0.0092, 0.0238, 0], [0.0165, 0.0215, 0], [0.0252, 0.0125, 0], [0.0252, -0.0125, 0], [0.0165, -0.0225, 0], [0.0092, -0.0248, 0]];
  const oct = (k) => both(core.map(([x, y]) => [x * k, y * k, 0]), 1);
  loft(K, metal, (hq ? [[HG, 0.95], [HG + 0.0012, 1.03], [HG + 0.0075, 1.03], [HG + 0.0078, 0.98], [-0.2425, 0.98], [-0.242, 1.03], [-0.224, 1.03], [-0.2225, 0.97]] : [[HG, 1], [-0.2235, 1]]).map(([z, k]) => at(oct(k), z)), 0.4);
  rail(K, metal, HG + 0.0015, -0.2035, 0.0318);
  rail(K, metal, HG + 0.0015, -0.2235, -0.0325, 0.0212, 0.0108, -1);
  // one side panel: slats with fine dark grooves
  const psec = (o) => soft([[0.0225, 0.0192], [0.0282 + o * 0.6, 0.0192 + o * 0.2, 0.003], [0.0352 + o, 0.0102, 0.007], [0.0352 + o, -0.0102, 0.007], [0.0282 + o * 0.6, -0.0192 - o * 0.2, 0.003], [0.0225, -0.0192]], 0, 1, false, true);
  const zs = [], N = 9, z0 = HG + 0.0095, z1 = -0.244, pitch = (z1 - z0) / N;
  if (hq) { zs.push([z0, -0.0016], [z0 + 0.0012, 0]); for (let i = 1; i < N; i++) { const z = z0 + i * pitch; zs.push([z - 0.0019, 0], [z - 0.0007, -0.0036], [z + 0.0019, 0]); } zs.push([z1 - 0.0012, 0], [z1, -0.0016]); } else zs.push([z0, 0], [z1, 0]);
  for (const s of S) loft(K, stock, zs.map(([z, o]) => at(psec(o).map(([x, y]) => [s * x, y]), z)), 0.8);
  K.fine(() => {
    for (const s of S) {
      loft(K, rubber, [z0 + 0.004, z1 - 0.004].map(z => at(psec(-0.0013).map(([x, y]) => [s * x, y]), z)), 0.6);                    // the dark ground of the grooves
      for (let i = 0; i < 7; i++) K.box(inset, 0.0058, 0.0012, 0.0105, s * 0.0196, 0.0191, HG + 0.0175 + i * 0.0158, 0).rotation.z = s * -0.8;                 // cooling slots
      for (let i = 0; i < 2; i++) K.box(metal, 0.0036, 0.0212, 0.0052, s * 0.0275, 0, -0.238 + i * 0.0098, 0.0008);          // the bare end of the side rail
      K.box(poly, 0.0022, 0.009, 0.0042, s * 0.0345, 0, z1 + 0.0022, 0.0008);                                                  // the panel's catch
      K.cylinder(edge, 0.0024, 0.0024, 0.0014, s * 0.0168, 0.0225, -0.2285, 'y', 10);
    }
    turn(K, barrel, [[HG - 0.0022, 0.0118], [HG - 0.0018, 0.0182], [HG + 0.002, 0.0182]], 0, 22);                          // cap in front
  });

  // ---- barrel, gas block, birdcage: slots all round but for the bottom, its collar and washer
  turn(K, barrel, hq ? [[-0.468, 0.0076], [-0.453, 0.0076], [-0.4525, 0.0092], [-0.4185, 0.0092], [-0.418, 0.0096], [HG + 0.004, 0.0096]] : [[-0.468, 0.009], [HG + 0.004, 0.0096]], 0, 16);
  A.frontSight(HG);
  turn(K, metal, hq ? [[-0.4945, 0.0062], [-0.5065, 0.0066], [-0.507, 0.0074], [-0.507, 0.0102], [-0.5062, 0.0111], [-0.474, 0.0111], [-0.473, 0.0103], [-0.4695, 0.0103], [-0.469, 0.0109], [-0.4655, 0.0109], [-0.465, 0.0098], [-0.4635, 0.0098], [-0.463, 0.0112], [-0.4605, 0.0112], [-0.46, 0.0092]] : [[-0.507, 0.0111], [-0.46, 0.0108]], 0, 18);
  K.cylinder(inset, 0.0064, 0.0064, 0.0012, 0, 0, hq ? -0.4945 : -0.5074, 'z', 16);
  K.fine(() => { for (let i = 0; i < 6; i++) { const a = Math.PI * (-0.02 + i * 0.208); K.box(inset, 0.0034, 0.0034, 0.0235, Math.cos(a) * 0.0097, Math.sin(a) * 0.0097, -0.4885, 0).rotation.z = a; } });

  // ---- stock: the wide sloped body on the tube, web and lever under it, butt pad
  A.tube(0.09);
  const body = (w, t, b = 0) => both([[0.0118 * w, t, 0.007], [0.0285 * w, -0.0075 + b, 0.007], [0.0278 * w, -0.0165 + b, 0.004], [0.0165 * w, -0.0212 + b, 0.002]], hq ? 4 : 1);
  const slant = (z) => (x, y) => +(z + (0.0235 - y) * 0.3).toFixed(5);
  loft(K, stock, hq ? [at(body(0.86, 0.0208, 0.0025), slant(0.05)), at(body(0.95, 0.0232, 0.0008), slant(0.0508)), at(body(1, 0.0242), slant(0.0532)), at(body(1, 0.0242), 0.2), at(body(1, 0.0236), 0.216), at(body(0.985, 0.021), 0.2225)] : [at(body(1, 0.0242), slant(0.05)), at(body(1, 0.0235), 0.2225)], 0.6);
  if (hq) plate(K, poly, WEB, 0.0195, 0, 0.0022, [WEB_HOLE]); else plate(K, poly, WEB, 0.0195, 0, 0);
  plate(K, rubber, [[0.2215, 0.0215, 0.004], [0.2275, 0.0195, 0.006], [0.2295, 0.0, 0.03], [0.228, -0.06, 0.05], [0.222, -0.104, 0.004], [0.213, -0.1055, 0.004], [0.2175, -0.09, 0.01], [0.2215, -0.06, 0.01]], 0.041, 0, 0.003);
  K.fine(() => {
    K.profile(stock, [[0.168, -0.035], [0.215, -0.035], [0.215, -0.09], [0.2, -0.082], [0.172, -0.051]], 0.006, 0, 0);                     // thin web inside the opening
    plate(K, poly, [[0.081, -0.0375], [0.081, -0.0455, 0.003], [0.139, -0.0488, 0.003], [0.1455, -0.0465, 0.003], [0.1455, -0.0405, 0.002], [0.1, -0.0395, 0.002], [0.095, -0.036]], 0.0125, 0, 0.0016);     // release lever
    K.cylinder(edge, 0.0034, 0.0034, 0.0225, 0, -0.035, 0.0835, 'x', 14);
    for (const s of S) {
      K.box(stock, 0.0025, 0.0024, 0.142, s * 0.0277, -0.0052, 0.1405, 0.0008);                                               // seam of the side tubes
      K.box(inset, 0.0012, 0.0062, 0.0165, s * 0.0096, -0.0262, 0.186, 0); K.box(edge, 0.001, 0.0092, 0.0195, s * 0.0095, -0.0262, 0.186, 0);         // sling slot
      K.cylinder(edge, 0.0055, 0.0055, 0.0016, s * 0.0098, -0.027, 0.112, 'x', 16); K.cylinder(inset, 0.0036, 0.0036, 0.002, s * 0.0098, -0.027, 0.112, 'x', 14);
    }
    K.torus(edge, 0.0098, 0.0011, -0.0205, -0.0185, 0.0655, 5, 16).rotation.set(0.2, 1.25, 0);                              // the wire sling loop at its front
    for (let i = 0; i < 8; i++) { const y = 0.006 - i * 0.0135; K.box(poly, 0.0345, 0.0024, 0.0016, 0, y, 0.2286 - Math.max(0, -y) * 0.022 - Math.max(0, -y - 0.06) * 0.1, 0); }     // ribs of the pad
  });

  return {
    mag: A.magazine(0.106), bolt,
    muzzle: [0, BORE, -0.507], eject: [0.024, BORE + 0.003, -0.113], fore: [0, BORE - 0.015, -0.302],
    ud: { grip, magHand: [-0.01, -0.0256, 0], carrier, carrierTravel: 0.05, boltFire: 0 },
  };
}
