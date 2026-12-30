// G3SG/1 (7.62): the marksman G3, drawn over the measured side view of the real rifle. The stamped receiver with its two
// pressed channels along the sides, the cocking tube over the barrel, the wide olive handguard with a finger groove along
// each side, the ring front sight on the end cap of the cocking tube, the open-pronged flash hider, the olive fixed stock
// and grip, the claw mount with the short black scope and the straight 20-round steel magazine.
// 1.035 m overall (butt z = +0.322, muzzle z = -0.713). Metric kit, origin at the pistol grip.
//
// userData contract: bolt = the cocking handle on the left of the cocking tube (hk draw / reload: locked up, slapped
// down; origin at the handle), semi = true (ejects on every shot), mag = the straight magazine (origin: the top centre),
// fore = support-hand point under the handguard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, then tipped half over, the top to the eye; the support hand stays on. Keys: SPIN in twirl.js
const inspect = { dur: 4.35, up: 0.1, back: 0.25, hand: [
  [0, { at: [0.255, -0.19, -0.393], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.03, -0.04, 1] }],
  [0.18, { at: [0.131, -0.212, -0.373], m: [-0.43, -0.17, -0.89], u: [0.13, 0.96, -0.25], e: [0.48, 0.11, 0.87] }],
  [0.28, { at: [0.097, -0.21, -0.375], m: [-0.64, -0.27, -0.72], u: [0.05, 0.92, -0.38], e: [0.68, 0.2, 0.71] }],
  [0.38, { at: [0.079, -0.208, -0.384], m: [-0.74, -0.31, -0.6], u: [-0.04, 0.91, -0.42], e: [0.78, 0.24, 0.58] }],
  [0.48, { at: [0.069, -0.205, -0.399], m: [-0.77, -0.33, -0.54], u: [-0.14, 0.93, -0.35], e: [0.82, 0.27, 0.5] }],
  [0.68, { at: [0.06, -0.206, -0.417], m: [-0.79, -0.33, -0.51], u: [-0.22, 0.94, -0.27], e: [0.83, 0.26, 0.49] }],
  [0.88, { at: [0.065, -0.204, -0.436], m: [-0.8, -0.33, -0.49], u: [-0.27, 0.94, -0.21], e: [0.84, 0.24, 0.49] }],
  [2.38, { at: [0.064, -0.202, -0.447], m: [-0.81, -0.33, -0.49], u: [-0.27, 0.94, -0.18], e: [0.84, 0.23, 0.5] }],
  [2.58, { at: [0.06, -0.19, -0.481], m: [-0.8, -0.32, -0.51], u: [-0.35, 0.94, -0.04], e: [0.83, 0.19, 0.53] }],
  [2.68, { at: [0.056, -0.173, -0.48], m: [-0.78, -0.25, -0.57], u: [-0.36, 0.93, 0.1], e: [0.82, 0.14, 0.56] }],
  [2.78, { at: [0.065, -0.175, -0.487], m: [-0.8, -0.22, -0.56], u: [-0.39, 0.9, 0.21], e: [0.83, 0.11, 0.54] }],
  [2.88, { at: [0.073, -0.175, -0.482], m: [-0.8, -0.15, -0.58], u: [-0.41, 0.84, 0.35], e: [0.84, 0.07, 0.53] }],
  [2.98, { at: [0.086, -0.176, -0.472], m: [-0.8, -0.15, -0.57], u: [-0.45, 0.78, 0.43], e: [0.85, 0.08, 0.52] }],
  [3.18, { at: [0.1, -0.157, -0.454], m: [-0.79, -0.15, -0.6], u: [-0.53, 0.66, 0.53], e: [0.84, 0.08, 0.53] }],
  [3.38, { at: [0.104, -0.17, -0.468], m: [-0.79, -0.16, -0.6], u: [-0.53, 0.68, 0.51], e: [0.84, 0.09, 0.54] }],
  [3.58, { at: [0.109, -0.173, -0.493], m: [-0.75, -0.18, -0.64], u: [-0.57, 0.66, 0.48], e: [0.8, 0.1, 0.59] }],
  [3.68, { at: [0.117, -0.175, -0.488], m: [-0.67, -0.18, -0.72], u: [-0.61, 0.69, 0.39], e: [0.73, 0.06, 0.69] }],
  [3.78, { at: [0.128, -0.184, -0.479], m: [-0.54, -0.16, -0.82], u: [-0.56, 0.8, 0.22], e: [0.59, 0.03, 0.81] }],
  [3.88, { at: [0.141, -0.204, -0.466], m: [-0.38, -0.11, -0.92], u: [-0.39, 0.92, 0.05], e: [0.43, 0.02, 0.9] }],
  [3.98, { at: [0.151, -0.222, -0.453], m: [-0.22, -0.07, -0.97], u: [-0.12, 0.99, -0.04], e: [0.29, 0.03, 0.96] }],
  [4.08, { at: [0.156, -0.227, -0.44], m: [-0.13, -0.04, -0.99], u: [0.05, 1, -0.05], e: [0.2, -0.01, 0.98] }],
  [4.35, { at: [0.255, -0.19, -0.393], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.03, -0.04, 1] }],
] };
export const view = { pos: [0.2, -0.21, -0.49], rot: [0, 0, 0], inspect };
export const dims = { overall: 1.035, barrel: 0.65 };

const BORE = 0.05, TUBE = 0.0785, EYE = 0.135;   // heights of the bore, the cocking tube and the scope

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

// trigger group, the slanted magazine well with its pressed outline, trigger guard, trigger, magazine catch
const LOWER = [[0.0725, 0.036], [0.0725, 0.0145, 0.003], [0.012, 0.0145, 0.006], [-0.0005, 0.008, 0.01], [-0.012, -0.0085, 0.012], [-0.031, -0.0165, 0.006], [-0.046, -0.0165, 0.004], [-0.052, -0.0105, 0.005], [-0.1375, -0.0105, 0.003], [-0.133, 0.036]];
const WELL = [[-0.1305, 0.036], [-0.1345, -0.009, 0.003], [-0.152, -0.009, 0.004], [-0.2085, 0.0115, 0.003], [-0.2085, 0.036]];
const PRESS = [[-0.1365, 0.03, 0.002], [-0.1395, -0.002, 0.004], [-0.151, -0.002, 0.004], [-0.182, 0.0105, 0.003], [-0.182, 0.03, 0.002]];
const PRESS_IN = [[-0.1395, 0.0275, 0.0015], [-0.142, 0.0005, 0.003], [-0.1505, 0.0005, 0.003], [-0.1795, 0.0122, 0.002], [-0.1795, 0.0275, 0.0015]];
const GUARD = [[-0.04, -0.01], [-0.0405, -0.0385, 0.004], [-0.061, -0.0485, 0.01], [-0.094, -0.0485, 0.009], [-0.108, -0.034, 0.008], [-0.114, -0.0085]];
const GUARD_HOLE = [[-0.0445, -0.013, 0.002], [-0.0445, -0.0355, 0.003], [-0.062, -0.0442, 0.008], [-0.092, -0.0442, 0.007], [-0.1035, -0.032, 0.007], [-0.1085, -0.013, 0.002]];
const TRIGGER = [[-0.0645, -0.008], [-0.0655, -0.0205, 0.012], [-0.0755, -0.0385, 0.002], [-0.0725, -0.0405], [-0.0595, -0.026, 0.012], [-0.0535, -0.008]];
const CATCH = [[-0.1195, -0.0085], [-0.1195, -0.0225, 0.003], [-0.1235, -0.0335, 0.002], [-0.129, -0.0335, 0.002], [-0.1285, -0.0085]];
const BUTT = [[0.3115, 0.0575], [0.3215, 0.0565, 0.004], [0.3175, 0.025, 0.03], [0.3175, -0.028, 0.03], [0.3205, -0.0555, 0.004], [0.3115, -0.057]];

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { inset } = P, edge = P.M('#5a5e64', 'metal');
  const metal = P.M('#303237', 'paint'), dark = P.M('#25272b', 'paint'), lower = P.M('#383a3f', 'paint'), olive = P.M('#484a37', 'polymer'), olive2 = P.M('#2b2d23', 'polymer');
  const S = [-1, 1];
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, hq ? 3 : 1), w, x, bevel, holes.map(h => soft(h, 0, hq ? 3 : 1, true)), { exact: true });
  const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);

  // ---- receiver: one pressed sheet, narrow on top, two channels along each side; the smooth trunnion in front
  const rec = (k) => {   // k = depth of the channels
    const o = [[0.0085, 0.0868], [0.0135, 0.0842], [0.0155, 0.0795], [0.0155, 0.0725], [0.0155 - k * 0.0012, 0.0698], [0.0165, 0.0665], [0.0212, 0.0638], [0.0225, 0.0612], [0.0225, 0.0545], [0.0225 - k * 0.0022, 0.0532], [0.0225 - k * 0.0022, 0.0458], [0.0225, 0.0445], [0.0225, 0.0365], [0.0195, 0.033]];
    return [...o, ...o.map(([x, y]) => [-x, y]).reverse()];
  };
  if (hq) {
    loft(K, metal, [[0.0735, 1], [0.0445, 1], [-0.196, 1], [-0.1985, 0], [-0.216, 0]].map(([z, k]) => at(rec(k), z)), 0.5);
    for (const s of S) { K.box(dark, 0.0012, 0.0042, 0.226, s * 0.0207, 0.0496, -0.075, 0); K.box(edge, 0.0012, 0.0014, 0.2, s * 0.0159, 0.0745, -0.088, 0); }
  } else loft(K, metal, [0.0735, -0.21].map(z => at([[0.013, 0.0868], [0.0155, 0.07], [0.0225, 0.0625], [0.0225, 0.033], [-0.0225, 0.033], [-0.0225, 0.0625], [-0.0155, 0.07], [-0.013, 0.0868]], z)));
  K.fine(() => { const lip = (z, k) => at(both([[0.0095, 0.0868 + k, 0.004], [0.0165 + k, 0.081, 0.004], [0.0172 + k, 0.067, 0.003], [0.0232 + k, 0.061, 0.004], [0.0232 + k, 0.0325, 0.003]], 2), z); loft(K, dark, [lip(0.0645, 0), lip(0.0652, 0.0008), lip(0.0715, 0.0008), lip(0.0722, 0)], 0.6); });   // steel lip in front of the stock
  K.box(inset, 0.0016, 0.0135, 0.071, 0.0218, 0.0585, -0.158, 0);                                           // ejection port, the bolt in it
  K.fine(() => { K.box(edge, 0.0016, 0.0095, 0.052, 0.0221, 0.0587, -0.1505, 0); K.box(dark, 0.0018, 0.0012, 0.052, 0.0221, 0.0565, -0.1505, 0); });

  // trigger group, magazine well, trigger
  plate(K, lower, LOWER, 0.0405, 0, 0.0022);
  plate(K, metal, WELL, 0.0385, 0, 0.0022);
  if (hq) plate(K, lower, GUARD, 0.0135, 0, 0.0014, [GUARD_HOLE]); else { K.box(lower, 0.0135, 0.005, 0.064, 0, -0.0445, -0.071); K.box(lower, 0.0135, 0.038, 0.005, 0, -0.027, -0.1065).rotation.x = -0.25; }
  plate(K, edge, TRIGGER, 0.0075, 0, 0.0014);
  if (hq) plate(K, lower, CATCH, 0.012, 0, 0.0014);
  K.fine(() => {
    for (const s of S) {
      plate(K, lower, PRESS, 0.0016, s * 0.0193, 0.0005, [PRESS_IN]);
      for (const [z, y, r] of [[0.0475, 0.0235, 0.0062], [0.0225, 0.0235, 0.0062], [-0.0585, 0.0225, 0.0036], [-0.108, 0.0225, 0.0036]]) { K.cylinder(edge, r, r, 0.0022, s * 0.0205, y, z, 'x', 16); K.cylinder(inset, r * 0.5, r * 0.5, 0.0026, s * 0.0205, y, z, 'x', 6); }
      K.cylinder(edge, 0.0055, 0.0055, 0.004, s * 0.021, 0.0075, -0.026, 'x', 16);
      plate(K, edge, [[-0.0225, 0.0045], [-0.0225, 0.0105], [-0.047, 0.0125, 0.002], [-0.047, 0.0075, 0.002]], 0.0028, s * 0.0231, 0.0008);   // selector wings
      for (const [y, c] of [[0.002, edge], [-0.0045, inset]]) K.box(c, 0.0008, 0.0024, 0.0024, s * 0.0204, y, -0.047, 0);
      K.box(inset, 0.001, 0.0014, 0.196, s * 0.0202, 0.0325, -0.03, 0);
    }
  });

  // ---- cocking tube with its slot, end cap, ring front sight
  turn(K, metal, hq ? [[-0.5445, 0.0112], [-0.2, 0.0112]] : [[-0.5445, 0.0112], [-0.2, 0.0112]], TUBE, 20);
  K.box(inset, 0.0016, 0.0058, 0.12, -0.0108, 0.081, -0.343, 0);
  turn(K, metal, hq ? [[-0.5695, 0.0112], [-0.5685, 0.0132], [-0.5665, 0.0142], [-0.5445, 0.0142], [-0.5435, 0.0132], [-0.532, 0.0132], [-0.531, 0.0118]] : [[-0.5695, 0.0138], [-0.532, 0.0136]], 0.0768, 24);
  plate(K, metal, [[-0.5605, 0.032, 0.004], [-0.5605, 0.078], [-0.5325, 0.078], [-0.5245, 0.066], [-0.5245, 0.032, 0.004]], 0.0205, 0, 0.003);
  K.box(metal, 0.0105, 0.011, 0.0155, 0, 0.0945, -0.5545, 0.0018);
  K.torus(metal, 0.013, 0.0025, 0, 0.1125, -0.5545, 6, 24).scale.z = 4;                                     // ring, post
  K.box(edge, 0.0024, 0.015, 0.0035, 0, 0.1055, -0.5545, 0);
  K.fine(() => {
    K.cylinder(dark, 0.0098, 0.0098, 0.001, 0, 0.0768, -0.5698, 'z', 20);
    K.cylinder(edge, 0.0028, 0.0028, 0.0125, 0, 0.0955, -0.5545, 'x', 12);
    K.cylinder(edge, 0.0032, 0.0032, 0.0222, 0, 0.0635, -0.5385, 'x', 12);
    for (const s of S) { K.cylinder(edge, 0.0036, 0.0036, 0.007, s * 0.0118, 0.0385, -0.54, 'x', 12); }
    const loop = K.torus(edge, 0.0085, 0.0015, -0.0165, 0.0335, -0.538, 5, 14); loop.rotation.y = 1.2;    // sling loop
  });
  // barrel, its collar, flash hider with open prongs
  turn(K, dark, hq ? [[-0.655, 0.0086], [-0.5965, 0.0086], [-0.5955, 0.0108], [-0.587, 0.0108], [-0.586, 0.0096], [-0.578, 0.0096], [-0.577, 0.0114], [-0.52, 0.0114]] : [[-0.655, 0.009], [-0.52, 0.0106]], BORE, 18);
  turn(K, dark, hq ? [[-0.688, 0.0098], [-0.7118, 0.0106], [-0.713, 0.0114], [-0.7125, 0.0136], [-0.708, 0.0144], [-0.672, 0.0134], [-0.671, 0.0118], [-0.665, 0.0118], [-0.664, 0.0129], [-0.654, 0.0129], [-0.6525, 0.0106]] : [[-0.713, 0.0142], [-0.654, 0.0129]], BORE, 24);
  K.cylinder(inset, 0.0099, 0.0099, 0.0015, 0, BORE, hq ? -0.688 : -0.7134, 'z', 18);
  K.fine(() => { for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; K.box(inset, 0.005, 0.0048, 0.034, Math.cos(a) * 0.0124, BORE + Math.sin(a) * 0.0124, -0.6959, 0).rotation.z = a;  } });

  // ---- handguard: high flat sides, the lower edge cut away; it gets slimmer to the front. A finger groove along each side
  const hg = (z, w, b, k, i = 0) => {   // w = half width, b = bottom, k = depth of the groove, i = inset (the rounded ends)
    const h = [[w * 0.42, 0.0735 - i], [w * 0.86, 0.0725 - i], [w - i, 0.0675 - i], [w - i, 0.0335], [w - 0.0012 - i, 0.0305], [w - 0.0045 - k - i, 0.0265 + k * 0.35], [w - 0.0085 - k - i, 0.0115 - k * 0.1], [w - 0.0085 - i, 0.0065], [w * 0.62, b + 0.0015 + i], [w * 0.5, b + i]];
    return at([...h, ...h.map(([x, y]) => [-x, y]).reverse()], z);
  };
  const HZ0 = -0.5275, HZ1 = -0.1965, hw = (z) => 0.0232 + (z - HZ0) / (HZ1 - HZ0) * 0.0068, hb = (z) => 0.0035 - (z - HZ0) / (HZ1 - HZ0) * 0.0085, H = (z, k, i) => hg(z, hw(z), hb(z), k, i);
  loft(K, olive, hq ? [H(HZ0, 0, 0.0016), H(HZ0 + 0.0016, 0, 0), H(-0.478, 0, 0), H(-0.434, 0.005, 0), H(-0.252, 0.005, 0), H(-0.242, 0, 0), H(HZ1 - 0.0016, 0, 0), H(HZ1, 0, 0.0016)] : [H(HZ0, 0, 0), H(HZ1, 0, 0)].map(r => r.filter((_, j) => [0, 2, 3, 7, 9, 10, 12, 16, 17, 19].includes(j))), 0.34);
  K.fine(() => {
    for (const s of S) loft(K, olive2, [[-0.4735, 0.0005], [-0.434, 0.005], [-0.252, 0.005], [-0.243, 0.0005]].map(([z, k]) => { const w = hw(z) - 0.0045 - k, t = 0.0265 + k * 0.35; return at([[w + 0.0006, t], [w - 0.0034, 0.0116], [w - 0.006, 0.0116], [w - 0.0022, t]].map(([x, y]) => [s * x, y]), z); }));   // dark floor of the grooves, it runs out with them
    for (const s of S) {
      K.cylinder(inset, 0.0032, 0.0032, 0.002, s * (hw(-0.51) - 0.0004), 0.05, -0.51, 'x', 14); K.cylinder(edge, 0.0022, 0.0022, 0.0024, s * (hw(-0.51) - 0.0004), 0.05, -0.51, 'x', 10);
      plate(K, olive2, [[-0.2275, 0.0455, 0.001], [-0.2275, 0.0605, 0.001], [-0.2145, 0.0605, 0.001], [-0.2145, 0.0455, 0.001]], 0.0008, s * (hw(-0.221) - 0.0002), 0, [[[-0.2262, 0.0468], [-0.2262, 0.0592], [-0.2158, 0.0592], [-0.2158, 0.0468]]]);   // small stamp
      K.box(olive2, 0.0008, 0.0075, 0.0014, s * (hw(-0.221) - 0.0002), 0.053, -0.2232, 0); K.box(olive2, 0.0008, 0.0075, 0.0014, s * (hw(-0.221) - 0.0002), 0.053, -0.2188, 0); K.box(olive2, 0.0008, 0.0014, 0.0044, s * (hw(-0.221) - 0.0002), 0.053, -0.221, 0);
    }
    for (let i = 0; i < 6; i++) K.box(inset, 0.014, 0.0012, 0.017, 0, hb(-0.48 + i * 0.045) + 0.0005, -0.48 + i * 0.045, 0);   // vents underneath
  });
  K.box(metal, 0.034, 0.04, 0.004, 0, 0.0475, HZ0 - 0.001, 0.0012);

  // ---- grip: raked, waisted under the frame, finger swells in front
  const RK = 0.42, GY = -0.058, cr = Math.cos(RK), sr = Math.sin(RK);
  const gr = [[0.036, 0.0148, -0.0195, 0.0205], [0.026, 0.0152, -0.0205, 0.0195], [0.016, 0.0158, -0.0222, 0.0205], [0.004, 0.0165, -0.0208, 0.0232], [-0.008, 0.017, -0.0224, 0.0258], [-0.019, 0.017, -0.0208, 0.0272], [-0.03, 0.0168, -0.0216, 0.0272], [-0.039, 0.0165, -0.0205, 0.0262], [-0.0435, 0.0152, -0.019, 0.0245], [-0.0455, 0.0125, -0.0165, 0.0215]];
  const sec = (u, w, f, b) => soft([[-w, f, w * 0.8], [w, f, w * 0.8], [w, b, w * 0.95], [-w, b, w * 0.95]], 0, hq ? 5 : 1, false, true).map(([x, v]) => [x, +(GY + u * cr + v * sr).toFixed(5), +(0.001 - u * sr + v * cr).toFixed(5)]);
  const neck = [[0.078, 0.0152, -0.016, 0.034], [0.06, 0.0152, -0.0175, 0.029], [0.046, 0.0154, -0.0206, 0.0236], [0.035, 0.0156, -0.0206, 0.0216], [0.0335, 0.0148, -0.0198, 0.0208]];   // the frame it is screwed to
  loft(K, lower, (hq ? neck : [neck[0], neck[3]]).map(r => sec(...r)), 0.8);
  loft(K, olive, (hq ? gr : [gr[0], gr[4], gr[9]]).map(r => sec(...r)), 0.8);
  K.fine(() => { for (const s of S) { const p = [GY + 0.006 * cr, 0.001 - 0.006 * sr]; K.cylinder(edge, 0.0046, 0.0046, 0.0016, s * 0.0166, p[0], p[1], 'x', 16); K.cylinder(inset, 0.0026, 0.0026, 0.002, s * 0.0166, p[0], p[1], 'x', 6); } });

  // ---- stock: climbs over the back of the receiver, narrow neck with its steel band, straight comb, butt plate
  const st = (z, w, t, b) => at(both([[w * 0.45, t, 0.012], [w, t - 0.016, 0.014], [w, b + 0.012, 0.01], [w * 0.55, b, 0.008]], hq ? 3 : 1), z);
  const SK = [[0.0705, 0.0232, 0.0885, 0.0142], [0.074, 0.0244, 0.0897, 0.0132], [0.08, 0.0245, 0.0893, 0.0131], [0.087, 0.0242, 0.0871, 0.0131], [0.094, 0.0235, 0.0832, 0.0128], [0.101, 0.0225, 0.0782, 0.0122], [0.108, 0.0213, 0.0732, 0.0112], [0.116, 0.0202, 0.0684, 0.0095], [0.126, 0.0191, 0.0637, 0.0069], [0.138, 0.0185, 0.0602, 0.0036], [0.155, 0.0184, 0.0583, -0.0014], [0.19, 0.0188, 0.0575, -0.0125], [0.312, 0.0208, 0.0575, -0.0555]];
  loft(K, olive, (hq ? SK : [SK[1], SK[3], SK[8], SK[12]]).map(r => st(...r)), 0.7);
  K.fine(() => loft(K, dark, [[0.1275, 0.0191, 0.063, 0.0065], [0.1285, 0.0199, 0.0638, 0.0055], [0.138, 0.0193, 0.0612, 0.0028], [0.1465, 0.0193, 0.06, 0.0002], [0.1475, 0.0185, 0.0592, 0.0008]].map(r => st(...r)), 0.6));
  plate(K, dark, BUTT, 0.043, 0, 0.0025);
  K.fine(() => {
    for (const s of S) for (const y of [0.0205, -0.0065]) { K.cylinder(edge, 0.0056, 0.0056, 0.0016, s * 0.0203, y, 0.287, 'x', 16); K.cylinder(inset, 0.0036, 0.0036, 0.002, s * 0.0203, y, 0.287, 'x', 12); }
    for (let i = 0; i < 9; i++) K.box(inset, 0.037, 0.0018, 0.0016, 0, 0.036 - i * 0.0095, 0.3176, 0);
  });

  // ---- low drum behind the mount, claw mount, scope
  K.box(metal, 0.02, 0.0075, 0.03, 0, 0.0895, 0.0465, 0.0016);
  K.cylinder(dark, 0.0118, 0.0118, 0.0125, 0, 0.0985, 0.0465, 'y', 20);
  K.fine(() => { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(edge, 0.0016, 0.004, 0.0016, Math.cos(a) * 0.0117, 0.1015, 0.0465 + Math.sin(a) * 0.0117, 0).rotation.y = -a; } K.cylinder(inset, 0.0026, 0.0026, 0.0245, 0, 0.0995, 0.0465, 'z', 10); });
  const M0 = -0.1235, M1 = -0.0525;
  K.box(metal, 0.0235, 0.0075, M1 - M0 + 0.022, 0, 0.0955, (M0 + M1) / 2, 0.0016);
  for (const z of [M0, M1]) {
    for (const s of S) {   // claws gripping the receiver, the split legs up to the ring
      const claw = K.box(metal, 0.0045, 0.0285, 0.0165, s * 0.0168, 0.0845, z, 0.0014); claw.rotation.z = s * -0.06;
      K.box(metal, 0.0065, 0.031, 0.0125, s * 0.0108, 0.109, z, 0.0016).rotation.z = s * -0.12;
      K.fine(() => { K.box(edge, 0.0028, 0.0055, 0.0115, s * 0.0195, 0.0735, z, 0.0008); K.cylinder(edge, 0.0036, 0.0036, 0.0045, s * 0.0195, 0.0885, z, 'x', 12); });
    }
    turn(K, metal, hq ? [[z - 0.0068, 0.0136], [z - 0.0062, 0.0166], [z + 0.0062, 0.0166], [z + 0.0068, 0.0136]] : [[z - 0.0065, 0.0166], [z + 0.0065, 0.0166]], EYE, 24);
    K.fine(() => { for (const s of S) { K.box(metal, 0.0062, 0.0072, 0.0115, s * 0.0175, EYE, z, 0.0012); K.cylinder(edge, 0.0022, 0.0022, 0.0078, s * 0.018, EYE, z, 'y', 10); } });
  }
  K.fine(() => {   // locking levers of the claws on the left
    for (const z of [M0, M1]) { K.cylinder(edge, 0.0052, 0.0052, 0.0035, -0.0205, 0.0955, z + 0.012, 'x', 14); K.box(edge, 0.0024, 0.0052, 0.021, -0.0218, 0.0935, z + 0.0225, 0.001).rotation.x = 0.16; }
  });
  const ZS = -0.0955, tube = hq
    ? [[-0.1, 0.0262], [-0.123, 0.0262], [-0.1245, 0.0272], [-0.1245, 0.0287], [-0.1235, 0.0295], [-0.117, 0.0295], [-0.1165, 0.0285], [-0.078, 0.0285], [-0.077, 0.0274], [-0.047, 0.0142], [-0.0435, 0.0131], [0.0545, 0.0131], [0.057, 0.0138], [0.073, 0.0214], [0.0755, 0.0222], [0.094, 0.0222], [0.0945, 0.0231], [0.0975, 0.0231], [0.098, 0.0222], [0.1025, 0.0222], [0.103, 0.0231], [0.106, 0.0231], [0.1065, 0.0222], [0.111, 0.0222], [0.1115, 0.0234], [0.1235, 0.0234], [0.1255, 0.0222], [0.1255, 0.0197], [0.116, 0.0187]]
    : [[-0.1245, 0.0292], [-0.077, 0.028], [-0.045, 0.0135], [0.056, 0.0135], [0.075, 0.0222], [0.1255, 0.0228]];
  turn(K, dark, tube.map(([z, r]) => [ZS + z, r]), EYE, 24);
  const glass = P.lens('#17302f', '#081515');
  K.cylinder(glass, hq ? 0.0263 : 0.0235, hq ? 0.0263 : 0.0235, 0.0012, 0, EYE, ZS + (hq ? -0.1005 : -0.1248), 'z', 24);
  K.cylinder(glass, 0.0188, 0.0188, 0.0012, 0, EYE, ZS + (hq ? 0.1165 : 0.1258), 'z', 24);
  // turrets with their caps
  K.cylinder(dark, 0.0162, 0.0162, 0.024, 0, EYE, ZS + 0.008, 'z', 24);
  K.cylinder(metal, 0.0088, 0.0098, 0.0165, 0, EYE + 0.0205, ZS + 0.008, 'y', 22); K.cylinder(metal, 0.0098, 0.0088, 0.0155, 0.0205, EYE, ZS + 0.008, 'x', 22);
  K.fine(() => {
    K.cylinder(edge, 0.0092, 0.0092, 0.0022, 0, EYE + 0.0275, ZS + 0.008, 'y', 22); K.cylinder(edge, 0.0092, 0.0092, 0.0022, 0.0268, EYE, ZS + 0.008, 'x', 22);
    K.cylinder(inset, 0.0038, 0.0038, 0.0008, 0, EYE + 0.0289, ZS + 0.008, 'y', 14);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(inset, 0.001, 0.0055, 0.0012, Math.cos(a) * 0.0092, EYE + 0.021, ZS + 0.008 + Math.sin(a) * 0.0092, 0).rotation.y = -a; }
  });

  // ---- cocking handle on the left of the tube: the animated `bolt` (origin = the handle)
  const B = K.group(-0.0215, 0.0835, -0.392);
  B.box(edge, 0.015, 0.0052, 0.013, 0.0085, -0.0022, 0.004, 0.0012);
  B.fine(() => plate(B, metal, [[-0.004, -0.0035], [-0.004, 0.0035], [0.026, 0.0012], [0.026, -0.0035]], 0.0045, 0.0062, 0.0008));
  B.box(dark, 0.0155, 0.0155, 0.032, -0.0015, 0.0015, -0.0085, 0.0042);
  B.fine(() => { for (let i = 0; i < 4; i++) B.box(metal, 0.0162, 0.0085, 0.0016, -0.0015, 0.0015, -0.0165 + i * 0.0052, 0); });

  // ---- 20-round steel magazine, leaning forward a little; pressed panels and ribs
  const Mg = K.group(0, -0.003, -0.174), W = 0.0133, D = 0.0335, lean = 0.05;
  const mp = (() => {
    if (!hq) return [[-W, -D], [W, -D], [W, D], [-W, D]];
    const side = [[W - 0.0028, -D], [W, -D + 0.0028]];
    for (const v of [-0.0185, 0.0005, 0.0195]) side.push([W, v - 0.0042], [W + 0.0015, v - 0.0028], [W + 0.0015, v + 0.0028], [W, v + 0.0042]);
    side.push([W, D - 0.004], [W - 0.004, D]);
    return [...side, ...side.map(([x, v]) => [-x, v]).reverse()];
  })();
  const mr = (y, k = 1) => mp.map(([x, v]) => [+(x * k).toFixed(5), y + v * k * lean, +(v * k + (y - 0.02) * lean).toFixed(5)]);
  loft(Mg, metal, (hq ? [0.021, -0.045, -0.115] : [0.012, -0.115]).map(y => mr(y)), 0.4);
  loft(Mg, dark, hq ? [mr(-0.112, 1.01), mr(-0.113, 1.07), mr(-0.1185, 1.07), mr(-0.12, 1.02)] : [mr(-0.112, 1.07), mr(-0.12, 1.07)], 0.4);
  Mg.fine(() => { for (const s of S) for (const v of [-0.009, 0.01]) for (const y of [-0.036, -0.066, -0.096]) Mg.box(metal, 0.0012, 0.0016, 0.0098, s * W, y, v + (y - 0.02) * lean, 0); });

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.713], eject: [0.03, 0.06, -0.158], fore: [0, 0.014, -0.34],
    ud: { grip: { y: -0.062, z: 0.004, rx: -RK, w: 0.034, h: 0.095, d: 0.046 }, magHand: [-0.01, -0.06, -0.004] }, semi: true,
  };
}
