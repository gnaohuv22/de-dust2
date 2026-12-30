// FAMAS (F1): the French bullpup, drawn over the measured side view of the real one, in millimetres: 0.78 m long. The long
// carry handle bridges the whole front half and hides the sights in the channel on its top; under it the cocking lever stands
// in its slot, the folded bipod legs lie along both sides; the handguard has the scalloped lower edge, the wide trigger guard
// runs down to the foot of the finger-grooved grip; behind it the arch into the magazine well, the straight ribbed magazine
// and the stepped butt with its hump. Thin barrel with a slotted flash hider.
//
// userData contract: bolt = the cocking lever under the carry handle (origin at the hook; top draw: pulled back and let go,
// it cycles with every shot), mag = the magazine behind the grip (origin: the top centre), fore = support-hand point under the
// handguard in front of the trigger guard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, rolled over to show the right one, and home. Keys: SPIN in twirl.js
const inspect = { dur: 4.3, up: 0.2, back: 0.25, hand: [
  [0, { at: [0.258, -0.21, -0.456], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.05, -0.12, 0.99] }],
  [0.1, { at: [0.18, -0.216, -0.385], m: [-0.14, -0.01, -0.99], u: [0.11, 0.99, -0.02], e: [0.07, -0.15, 0.99] }],
  [0.2, { at: [0.142, -0.195, -0.417], m: [-0.54, -0.1, -0.83], u: [-0.05, 0.99, -0.09], e: [0.38, -0.15, 0.92] }],
  [0.3, { at: [0.101, -0.209, -0.427], m: [-0.74, -0.19, -0.65], u: [-0.06, 0.97, -0.21], e: [0.54, -0.05, 0.84] }],
  [0.4, { at: [0.082, -0.21, -0.433], m: [-0.8, -0.21, -0.56], u: [-0.09, 0.97, -0.24], e: [0.61, -0.03, 0.79] }],
  [0.5, { at: [0.072, -0.21, -0.436], m: [-0.83, -0.22, -0.52], u: [-0.09, 0.96, -0.27], e: [0.63, -0.01, 0.78] }],
  [0.7, { at: [0.064, -0.207, -0.436], m: [-0.84, -0.22, -0.49], u: [-0.11, 0.96, -0.24], e: [0.65, -0.02, 0.76] }],
  [2.1, { at: [0.066, -0.207, -0.436], m: [-0.84, -0.23, -0.5], u: [-0.12, 0.96, -0.24], e: [0.64, -0.01, 0.77] }],
  [2.4, { at: [0.062, -0.204, -0.436], m: [-0.85, -0.21, -0.49], u: [-0.1, 0.97, -0.23], e: [0.65, -0.03, 0.76] }],
  [2.5, { at: [0.071, -0.183, -0.424], m: [-0.81, -0.18, -0.56], u: [-0.15, 0.98, -0.09], e: [0.59, -0.11, 0.8] }],
  [2.6, { at: [0.089, -0.153, -0.394], m: [-0.76, -0.11, -0.64], u: [-0.29, 0.94, 0.17], e: [0.52, -0.27, 0.81] }],
  [2.7, { at: [0.104, -0.114, -0.402], m: [-0.75, 0.01, -0.66], u: [-0.45, 0.72, 0.53], e: [0.49, -0.52, 0.7] }],
  [2.8, { at: [0.132, -0.093, -0.349], m: [-0.76, 0.15, -0.63], u: [-0.58, 0.28, 0.77], e: [0.47, -0.67, 0.57] }],
  [2.9, { at: [0.1, -0.089, -0.365], m: [-0.71, 0.22, -0.67], u: [-0.7, -0.08, 0.71], e: [0.47, -0.67, 0.57] }],
  [3, { at: [0.103, -0.087, -0.365], m: [-0.72, 0.24, -0.65], u: [-0.69, -0.13, 0.71], e: [0.47, -0.67, 0.57] }],
  [3.2, { at: [0.107, -0.089, -0.365], m: [-0.73, 0.25, -0.64], u: [-0.67, -0.06, 0.74], e: [0.47, -0.67, 0.57] }],
  [3.4, { at: [0.105, -0.088, -0.366], m: [-0.74, 0.26, -0.63], u: [-0.67, -0.1, 0.74], e: [0.47, -0.67, 0.57] }],
  [3.5, { at: [0.104, -0.097, -0.368], m: [-0.71, 0.21, -0.67], u: [-0.68, 0.03, 0.73], e: [0.47, -0.67, 0.57] }],
  [3.6, { at: [0.139, -0.093, -0.35], m: [-0.72, 0.1, -0.68], u: [-0.67, 0.15, 0.73], e: [0.47, -0.67, 0.57] }],
  [3.7, { at: [0.149, -0.164, -0.378], m: [-0.66, 0.04, -0.75], u: [-0.58, 0.62, 0.53], e: [0.46, -0.55, 0.7] }],
  [3.8, { at: [0.18, -0.171, -0.405], m: [-0.6, 0, -0.8], u: [-0.51, 0.77, 0.39], e: [0.42, -0.46, 0.79] }],
  [3.9, { at: [0.181, -0.2, -0.429], m: [-0.44, -0.06, -0.9], u: [-0.23, 0.97, 0.05], e: [0.29, -0.25, 0.92] }],
  [4, { at: [0.223, -0.2, -0.439], m: [-0.34, -0.05, -0.94], u: [-0.19, 0.98, 0.02], e: [0.21, -0.23, 0.95] }],
  [4.1, { at: [0.245, -0.206, -0.438], m: [-0.22, -0.05, -0.97], u: [-0.11, 0.99, -0.02], e: [0.12, -0.19, 0.98] }],
  [4.3, { at: [0.258, -0.21, -0.456], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.05, -0.12, 0.99] }],
] };
export const view = { pos: [0.2, -0.215, -0.56], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.78, barrel: 0.49 };

const BORE = 0.036;   // m; everything below is in mm from the bore line (y) and the grip (z)

// a corner polygon with rounded corners: [z, y, radius] ([x, y, radius] for a cross-section). A convex corner tighter than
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

// third person: only the big round corners stay (as one cut), the rest is sharp
const rough = (pts) => soft(pts.map(([a, b, r]) => [a, b, r >= 14 ? r : 0]), 0, 1);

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

// a body turned round an axis: pts = [radius, distance along it], from the front end to the back (a hollow end: go back
// inwards). Hard edges stay hard, gentle bends are shaded smooth. dir = the axis
const UP = new THREE.Vector3(0, 0, 1);
function turn(kit, surface, pts, x, y, z, dir = [0, 0, 1], sides = 24) {
  const n = kit.hq ? sides : 6, geo = kit.geo(`turn${n}:${pts.join(';')}`, () => {
    const pos = [], nor = [], idx = [], N = [];
    for (let i = 0; i + 1 < pts.length; i++) { const r = pts[i + 1][0] - pts[i][0], t = pts[i + 1][1] - pts[i][1], l = Math.hypot(r, t) || 1; N.push([t / l, -r / l]); }
    const mix = (a, b) => b && a[0] * b[0] + a[1] * b[1] > 0.82 ? [a[0] + b[0], a[1] + b[1]] : a;
    for (let i = 0; i < N.length; i++) {
      const o = pos.length / 3;
      for (const [p, m] of [[pts[i], mix(N[i], N[i - 1])], [pts[i + 1], mix(N[i], N[i + 1])]]) {
        const l = Math.hypot(...m);
        for (let j = 0; j <= n; j++) { const a = j / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); pos.push(p[0] * c, p[0] * s, p[1]); nor.push(m[0] * c / l, m[0] * s / l, m[1] / l); }
      }
      for (let j = 0; j < n; j++) { const a = o + j, b = a + n + 1; if (pts[i][0] > 0) idx.push(a, a + 1, b + 1); if (pts[i + 1][0] > 0) idx.push(a, b + 1, b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    g.scale(kit.k, kit.k, kit.k);
    return boxUV(g);
  });
  const m = kit.mesh(geo, surface, x, y, z);
  m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize());
  return m;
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
    G.scale(K.k, K.k, K.k);
    return boxUV(G);
  });
  return K.mesh(geo, mat);
}

// ---- outlines [z, y, radius]
// handguard and lower receiver with the scallops along the bottom edge
const LOWER = [[-268, 13], [-268, -24, 6], [-256, -40, 6], [-236, -42, 6], [-229, -38, 4], [-222, -38, 4], [-215, -43, 6], [-203, -43, 6], [-196, -38, 4], [-189, -38, 4], [-182, -43, 6], [-170, -43, 6], [-163, -38, 4], [-156, -38, 4], [-149, -43, 6], [-137, -43, 6], [-130, -38, 4], [-123, -38, 4], [-116, -42, 6], [-60, -40], [20, -34], [70, -34], [70, 13]];
// the skin on each side of it with the oval holes above the scallops
const SKIN = [[-263, 11, 2], [-263, -20, 6], [-250, -31, 8], [-116, -34, 6], [60, -27, 6], [66, 11, 3]];
const OVALS = [0, 1, 2, 3].map(i => -225.5 + i * 33).map(z => [[z - 1, -8, 6], [z + 8, -8, 6], [z + 4, -29, 6], [z - 6, -29, 6]]);
const HANDLE = [[-262, 2], [-262, 74, 12], [-253, 88, 10], [-226, 90, 20], [66, 93, 8], [80, 82, 10], [84, 18], [84, 0]];
const OPENING = [[-236, 28, 5], [-236, 48, 18], [-218, 65, 18], [32, 68, 12], [43, 56, 14], [43, 28, 5]];
const LIP = [[-249, 84], [-249, 91, 3], [-226, 93, 6], [66, 96, 6], [77, 87, 6], [77, 80]];
// the rear body: the arch behind the grip, the magazine well, the cut-away belly, the hump
const REAR = [[44, 24], [252, 24, 8], [270, 41, 8], [362, 41, 5], [366, 20], [352, -98, 9], [322, -99, 10], [296, -84, 8], [258, -58, 10], [232, -48, 12], [184, -48], [176, -58, 5], [106, -80, 5], [84, -80, 4], [84, -62, 30], [50, -31, 30], [30, -30]];
const BELLY = [[180, -40], [180, -56, 4], [206, -62, 5], [238, -74, 5], [262, -88, 5], [290, -93, 5], [312, -93], [312, -40]];
const BUTT = [[350, 38], [364, 42, 6], [374, 34, 9], [378, 4, 30], [371, -60, 40], [361, -98, 8], [347, -101, 4]];
const GUARD = [[-122, -34], [-116, -44, 8], [-68, -128, 10], [-42, -149, 12], [-2, -155, 5], [2, -140], [-38, -139, 10], [-57, -123, 10], [-101, -44, 6], [-98, -34]];
const TRIGGER = [[-66, -32], [-63, -46, 8], [-64, -58, 8], [-71, -69, 3], [-67, -72, 3], [-57, -60, 9], [-53, -46, 10], [-53, -32]];
const SELECT = [[-84, -32], [-82, -47, 3], [-85, -57, 3], [-78, -58, 3], [-74, -46, 3], [-73, -32]];
const HOOK = [[-28, -13], [-28, -8.5, 2], [-9, -8.5, 7], [-4, -1, 9], [-7, 6, 7], [-15, 13.5, 2], [-13, 15.5, 2], [1, 10, 10], [6, -2, 12], [8, -13]];
const WELL = [[88, -60], [88, -84, 3], [98, -87, 3], [160, -69, 3], [172, -60, 3], [172, -52]];
const CATCH = [[70, -70, 3], [66, -84, 3], [72, -93, 3], [80, -91, 3], [79, -84, 2], [88, -80], [88, -66]];

// maker's marks on the left of the magazine well (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('FA MAS 5.56 F1', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('MAS  F 384172', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.056, 0.014), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false }), -26.2, 0, 152);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { inset: dark } = P, S = [-1, 1], M = (c, s, k, far = c) => hq ? finer(P.M(c, s), k) : P.M(far, s);   // far: the flat third-person colour
  const body = M('#313133', 'polymer', 0.45, '#3f3f42'), black = M('#26272a', 'polymer', 0.4, '#323438'), metal = M('#2d2f33', 'paint', 0.35, '#393b40'), worn = M('#5b5a57', 'metal', 0.6);
  const barrel = M('#4a4743', 'metal', 0.6), magm = M('#5e6165', 'paint', 0.3), rubber = M('#1e1f21', 'rubber', 0.6);
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, 3) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, h.length > 4 ? 4 : 2, true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  const pin = (z, y, x, r = 4) => { K.cylinder(worn, r, r, 2, x, y, z, 'x', 16); K.box(dark, 2.6, r * 0.4, r * 1.3, x, y, z).rotation.x = z + y; };
  const ring = (z, y, x, r) => { K.cylinder(metal, r, r, 3, x, y, z, 'x', 18); K.cylinder(dark, r * 0.68, r * 0.68, 3.4, x, y, z, 'x', 14); K.cylinder(worn, r * 0.45, r * 0.45, 4, x, y, z, 'x', 10); };

  // ---- lower shell, rear body, belly, butt pad
  plate(K, body, LOWER, 51, 0, 8);
  for (const s of S) plate(K, body, SKIN, 5.5, s * 26.4, 1.5, hq ? OVALS : []);
  plate(K, body, REAR, 52, 0, 7);
  plate(K, black, BELLY, 34, 0, 3);
  plate(K, rubber, BUTT, 46, 0, 5);
  // cover over the bolt: the cheek rest in front of the hump
  plate(K, black, [[92, 18], [95, 29, 5], [104, 31.5, 6], [226, 30, 6], [236, 23, 4], [236, 18]], 39, 0, 4.5);

  // ---- carry handle; two lips make the sight channel on its top
  plate(K, body, HANDLE, 32, 0, 6, [OPENING]);
  if (hq) {
    for (const s of S) plate(K, body, LIP, 7, s * 11, 1.5);
    K.box(black, 15.5, 1.5, 296, 0, 91, -88).rotation.x = -0.012;
  }
  // wider foot of the front pillar, dark core of the receiver between handle and handguard, the tray with the slot
  plate(K, body, [[-265, 6], [-265, 24, 3], [-256, 36, 4], [-238, 34, 5], [-226, 12], [-226, 6]], 46, 0, 5);
  K.box(black, 41, 24, 290, 0, 18, -92, 3);
  plate(K, body, [[34, 5], [40, 30, 4], [84, 30, 5], [94, 18, 6], [94, 5]], 46, 0, 5);
  plate(K, black, [[-236, 30], [-236, 42, 3], [-176, 42, 3], [-170, 38, 3], [-170, 30]], 22, 0, 2);
  K.box(metal, 20, 3, 200, 0, 31, -66, 1);
  K.fine(() => { K.box(dark, 7, 3.4, 150, 0, 31.2, -72); for (const s of S) K.box(worn, 1.4, 1.2, 150, s * 4.4, 32.6, -72); });

  // ---- sights in the channel
  K.fine(() => {
    K.box(metal, 14, 8, 12, 0, 92, -236, 2); K.cylinder(worn, 1.2, 1.7, 8, 0, 95, -236, 'y', 10);
    for (const s of S) plate(K, metal, [[-247, 87], [-245, 97, 3], [-235, 98, 4], [-224, 89]], 3, s * 6.6, 0.9);
    K.box(metal, 14, 7, 20, 0, 93, 52, 2); K.torus(worn, 3.4, 1.2, 0, 97.6, 52, 6, 16);
    for (const s of S) { plate(K, metal, [[38, 91], [43, 100, 4], [58, 100, 4], [68, 91]], 3, s * 7, 0.9); K.cylinder(worn, 3, 3, 2, s * 16.6, 82, 52, 'x', 14); }
  });
  // steel front plate of the pillar with its slot
  K.box(metal, 20, 74, 6, 0, 45, -264, 2);
  K.fine(() => {
    K.box(dark, 8, 34, 1.4, 0, 52, -267); K.box(worn, 10, 4, 3, 0, 30, -267, 1); K.box(worn, 3, 26, 2, 0, 54, -267.4, 0.8);
    for (const s of S) { ring(-247, 70, s * 15.6, 5); K.box(dark, 1.2, 1.4, 250, s * 15.8, 77, -98).rotation.x = -0.01; }
  });

  // ---- cocking lever: the animated `bolt`
  const B = K.group(0, 44, -110);
  plate(B, metal, HOOK, 10, 0, 2);
  B.fine(() => { B.box(worn, 8, 1.4, 14, 0, -8.4, -19, 0.4); for (let i = 0; i < 3; i++) B.box(dark, 10.4, 1, 1.2, 0, 1 + i * 3, 3.6 - i * 1.1); });

  // ---- bipod folded along both sides: hinge, leg, foot in its clip
  for (const s of S) {
    const x = s * 25;
    K.cylinder(worn, 8.5, 8.5, 6, x, 27, -226, 'x', 22);
    plate(K, worn, [[-227, 19], [-227, 35], [-206, 33, 8], [-184, 27, 4], [-150, 25], [-150, 18], [-190, 18, 6], [-206, 20, 8]], 4.5, x, 1.2);
    K.box(metal, 5, 6.5, 200, x, 20.6, -58, 1.4).rotation.x = 0.012;
    plate(K, metal, [[28, 10, 2], [28, 27, 3], [36, 31, 3], [46, 31, 3], [52, 24, 4], [52, 10, 3]], 9, x, 2);
    K.fine(() => {
      K.cylinder(dark, 4.6, 4.6, 6.6, x, 27, -226, 'x', 16); K.cylinder(worn, 3, 3, 8, x, 27, -226, 'x', 12);
      K.box(metal, 7, 9, 10, x, 24, -186, 2); K.cylinder(worn, 2.6, 2.6, 9, x, 24, -186, 'x', 12);
      for (const z of [-170, -161, -152]) K.cylinder(dark, 1.5, 1.5, 5, x, 21.5, z, 'x', 8);
      K.box(worn, 5.4, 1, 180, x, 24, -50).rotation.x = 0.012;
      ring(64, 26, s * 23.6, 6.5);
      for (let i = 0; i < 4; i++) K.box(dark, 9.4, 1.2, 1.4, x, 14 + i * 4, 51.6);
    });
  }

  // ---- grip with finger grooves [y, front z, back z, half width]
  const wave = (y) => y > -52 || y < -140 ? 0 : 2.4 * Math.cos((y + 63) / 21.5 * 2 * Math.PI);
  const G = [[-30, -40, 14, 14], [-42, -38, 11, 14], [-56, -36, 9, 14.6], [-70, -35, 14, 15.6], [-84, -33, 24, 16.4], [-98, -30, 31, 16.8], [-112, -26, 34, 16.8], [-126, -22, 33.5, 16.4], [-138, -18, 30, 15.8], [-147, -14.5, 25, 15], [-153, -12, 19, 13], [-155.5, -8, 14, 10]];
  const lerp = (y) => { let i = 0; while (i < G.length - 2 && G[i + 1][0] > y) i++; const a = G[i], b = G[i + 1], t = (a[0] - y) / (a[0] - b[0]); return a.map((v, j) => v + (b[j] - v) * t); };
  const sec = ([y, f, b, w]) => soft([[-w, f, w * 0.7], [w, f, w * 0.7], [w, b, w * 0.95], [-w, b, w * 0.95]], 0, hq ? 4 : 1, false, true).map(([x, z]) => [x, y, z]);
  const ys = hq ? [...Array.from({ length: 25 }, (_, i) => -30 - i * 4.8), -149, -151.5, -153, -155.5] : [-30, -60, -100, -140, -155];
  loft(K, body, ys.map(y => { const r = lerp(y); r[1] -= hq ? wave(y) : 0; return sec(r); }), 0.9);
  plate(K, body, GUARD, 24, 0, 3.5);
  plate(K, metal, TRIGGER, 8, 0, 2);
  plate(K, metal, SELECT, 6, 0, 1.5);
  K.box(metal, 26, 4, 60, 0, -41, -74, 1.5);

  // ---- magazine well rim, catch
  plate(K, black, WELL, 40, 0, 2);
  plate(K, metal, CATCH, 14, 0, 2);

  // ---- barrel, collar, flash hider
  turn(K, barrel, [[7.4, -372], [7.4, -262]], 0, 0, 0, undefined, 18);
  turn(K, worn, hq ? [[7.4, -290], [10, -290], [11.4, -288.5], [11.4, -284], [9.6, -283], [9.6, -280], [14, -279], [14.6, -277.5], [14.6, -273], [13, -272], [13, -262]] : [[0, -288], [13, -288], [13, -264], [0, -264]], 0, 0, 0, undefined, 22);
  turn(K, barrel, hq ? [[5, -398], [8, -398], [9, -412], [10.4, -412], [11.3, -410.5], [11.3, -374], [10.4, -372.5], [10.4, -371], [12.6, -370], [12.6, -365], [10.4, -364], [10.4, -362], [12.2, -361], [12.2, -357], [10.8, -355.5], [7.4, -355]] : [[0, -412], [11.3, -412], [11.3, -357], [0, -357]], 0, 0, 0, undefined, 20);
  K.fine(() => {
    K.cylinder(dark, 8, 8, 1, 0, 0, -398, 'z', 18);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(dark, 3, 5, 22, Math.cos(a) * 10.1, Math.sin(a) * 10.1, -391, 0).rotation.z = a; }
  });

  // ---- small detail on the sides
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 4; i++) K.box(dark, 1, 24, 18, s * 25.4, -18, -224.5 + i * 33);
      K.box(dark, 1, 1.2, 150, s * 28.9, -18, -18).rotation.x = -0.03;
      ring(100, -26, s * 25.6, 8);
      K.box(metal, 3, 5, 34, s * 25.6, -30, 126, 1.2).rotation.x = 0.16; K.cylinder(worn, 2.4, 2.4, 4, s * 25.8, -32.5, 140, 'x', 10);
      pin(306, 33, s * 22.6, 3.4); pin(280, 31, s * 24, 2.6); pin(212, -36, s * 25.8, 3.4); pin(262, -76, s * 17.2, 4.5);
      K.box(metal, 2.4, 40, 11, s * 25.4, -20, 339, 1.2).rotation.x = -0.12; K.box(dark, 2.8, 31, 5, s * 25.6, -20, 339, 1).rotation.x = -0.12;
      K.box(dark, 1, 1.2, 60, s * 25.9, 17, 292);
      K.box(body, 2.4, 60, 3, s * 25.6, -6, 74, 1).rotation.x = 0.28;
      plate(K, metal, [[196, -52], [250, -62, 3], [276, -80, 3], [270, -84, 3], [244, -70, 3], [196, -58]], 3, s * 17.6, 1);
    }
    for (let i = 0; i < 10; i++) { const y = 28 - i * 12.4; K.box(dark, 38, 2, 1.8, 0, y, y > 4 ? 376.3 - (y - 4) * 0.12 : y > -60 ? 376.7 + (y - 4) * 0.095 : 370 + (y + 60) * 0.26); }
    marking(K);
    // ejection port on the right with the bolt in it
    K.box(dark, 1.4, 17, 92, 25.7, 5, 146); K.box(worn, 1.6, 10, 56, 25.9, 3, 154, 0.5); K.box(metal, 2.4, 2.4, 96, 26, 14.5, 146, 0.8); K.box(metal, 2.4, 2.4, 96, 26, -4.5, 146, 0.8);
  });

  // ---- magazine: pressed steel, three ribs on each side
  const Mg = K.group(0, -56, 125), W = 11.5, D = 29;
  const side = [[W - 3, -D], [W, -D + 3]];
  if (hq) { for (const v of [-15, 0, 15]) side.push([W, v - 5], [W + 3, v - 3], [W + 3, v + 3], [W, v + 5]); }
  side.push([W, D - 3], [W - 3, D]);
  const msec = hq ? [...side, ...side.map(([x, v]) => [-x, v]).reverse()] : [[W + 1, -D], [W + 1, D], [-W - 1, D], [-W - 1, -D]];
  const mr = (y, k = 1) => msec.map(([x, v]) => [x * k, y - v * k * (0.05 + y * -0.0005), v * k - Math.max(0, -y - 20) ** 2 * 0.00042]);
  loft(Mg, magm, (hq ? [6, -20, -50, -80, -105, -128] : [6, -128]).map(y => mr(y)), 0.4);
  // dark grooves between the ribs
  if (hq) for (const s of S) for (const v of [-22.5, -7.5, 7.5, 22.5]) loft(Mg, metal, [4, -30, -60, -95, -126].map(y => [[W - 1, v - 1.7], [W + 0.7, v - 1.3], [W + 0.7, v + 1.3], [W - 1, v + 1.7]].map(([x, q]) => [s * x, y - q * (0.05 + y * -0.0005), q - Math.max(0, -y - 20) ** 2 * 0.00042])), 0.4);
  loft(Mg, metal, (hq ? [[-126, 1.02], [-127, 1.1], [-133, 1.1], [-134.5, 1.04]] : [[-126, 1.08], [-134, 1.08]]).map(([y, k]) => mr(y, k)), 0.4);

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.412], eject: [0.028, BORE + 0.005, 0.146], fore: [0, BORE - 0.041, -0.185],
    ud: { grip: { y: -0.057, z: 0.001, rx: -0.2, w: 0.033, h: 0.11, d: 0.054 }, magHand: [-0.01, -0.06, -0.004] },
  };
}
