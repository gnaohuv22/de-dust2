// AUG A3: the Steyr bullpup, drawn over the measured side view of the real one, in millimetres: 0.79 m long. The olive shell
// with its round shoulders, the full-hand trigger guard moulded in one piece with the grip, the hooked butt; the dark receiver
// lying in its front half with the long rail on top, the short black optic with its honeycomb sun-shade standing on a riser,
// the olive cocking handle on the left; thin barrel with gas cylinder and slotted flash hider, the upright olive fore grip
// under it, the tan waffle-patterned magazine with its dark floor plate behind the grip.
//
// userData contract: bolt = the cocking handle on the left of the receiver (origin at the handle; side draw, it cycles with
// every shot), mag = the magazine behind the grip (origin: the top centre), fore = support-hand point at the fore grip,
// grip = right-hand block. forePost = [y, z, rake] of the fore grip's upper end: the left hand goes round it (arms.js).
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): out of the support hand, turned to show its left side, then rolled over, the top to the eye, to show the right one. Keys: SPIN in twirl.js
const inspect = { dur: 4.35, up: 0.15, back: 0.3, left: [[0.05, 0], [0.3, 1], [3.74, 1], [4.02, 0]], hand: [
  [0, { at: [0.258, -0.196, -0.441], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.07, -0.22, 0.97] }],
  [0.28, { at: [0.11, -0.18, -0.362], m: [-0.39, -0.1, -0.92], u: [0, 0.99, -0.11], e: [0.51, -0.08, 0.86] }],
  [0.48, { at: [0.057, -0.185, -0.393], m: [-0.65, -0.2, -0.73], u: [-0.01, 0.97, -0.25], e: [0.79, 0.09, 0.61] }],
  [0.68, { at: [0.027, -0.184, -0.409], m: [-0.77, -0.25, -0.59], u: [-0.04, 0.94, -0.34], e: [0.87, 0.1, 0.48] }],
  [0.88, { at: [0.013, -0.184, -0.41], m: [-0.79, -0.26, -0.56], u: [-0.04, 0.93, -0.37], e: [0.89, 0.1, 0.45] }],
  [2.48, { at: [0.011, -0.184, -0.41], m: [-0.81, -0.25, -0.53], u: [-0.04, 0.92, -0.39], e: [0.9, 0.09, 0.43] }],
  [2.68, { at: [0.026, -0.17, -0.432], m: [-0.75, -0.25, -0.61], u: [-0.17, 0.97, -0.18], e: [0.86, 0.08, 0.51] }],
  [2.78, { at: [0.038, -0.138, -0.444], m: [-0.69, -0.22, -0.69], u: [-0.42, 0.9, 0.12], e: [0.82, 0.02, 0.58] }],
  [2.88, { at: [0.053, -0.104, -0.454], m: [-0.66, -0.14, -0.74], u: [-0.63, 0.63, 0.45], e: [0.83, -0.07, 0.55] }],
  [2.98, { at: [0.064, -0.078, -0.459], m: [-0.68, -0.02, -0.73], u: [-0.71, 0.29, 0.65], e: [0.88, -0.11, 0.47] }],
  [3.08, { at: [0.067, -0.046, -0.453], m: [-0.74, 0.04, -0.67], u: [-0.67, -0.12, 0.73], e: [0.93, -0.05, 0.35] }],
  [3.18, { at: [0.056, -0.03, -0.432], m: [-0.77, 0.03, -0.64], u: [-0.62, -0.31, 0.72], e: [0.95, 0, 0.3] }],
  [3.68, { at: [0.059, -0.033, -0.428], m: [-0.77, 0.02, -0.64], u: [-0.62, -0.27, 0.74], e: [0.95, 0, 0.3] }],
  [3.78, { at: [0.075, -0.053, -0.426], m: [-0.68, 0.01, -0.73], u: [-0.73, 0, 0.68], e: [0.9, -0.11, 0.41] }],
  [3.88, { at: [0.098, -0.082, -0.428], m: [-0.51, -0.09, -0.86], u: [-0.83, 0.32, 0.46], e: [0.75, -0.21, 0.63] }],
  [3.98, { at: [0.118, -0.115, -0.406], m: [-0.37, -0.12, -0.92], u: [-0.74, 0.64, 0.21], e: [0.56, -0.23, 0.8] }],
  [4.08, { at: [0.138, -0.147, -0.366], m: [-0.23, -0.13, -0.96], u: [-0.49, 0.87, 0], e: [0.35, -0.2, 0.91] }],
  [4.35, { at: [0.258, -0.196, -0.441], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.07, -0.22, 0.97] }],
] };
export const view = { pos: [0.2, -0.2, -0.54], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.79, barrel: 0.508 };

const BORE = 0.038;   // m; everything below is in mm from the bore line (y) and the grip (z)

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

// cross-section given by its right half ([x, y, radius], top to bottom), mirrored
const both = (half, seg) => soft([...half, ...half.map(([x, y, r]) => [-x, y, r]).reverse()], 0, seg, false, true);
// parts drawn upright round (0, 0, 0) and then tilted together: rot = [x, y, z] turns, put down at (x, y, z)
function tilted(kit, x, y, z, rot, fn) {
  const T = kit.group(x, y, z); T.obj.rotation.set(...rot); fn(T); T.obj.updateMatrix();
  for (const m of [...T.obj.children]) { m.applyMatrix4(T.obj.matrix); kit.parent.add(m); }
  kit.parent.remove(T.obj);
}
// picatinny rail with real teeth, its top at y
function rail(K, mat, z0, z1, y, w = 21, h = 10) {
  if (!K.hq) return K.box(mat, w, h, z1 - z0, 0, y - h / 2, (z0 + z1) / 2);
  const n = Math.round((z1 - z0 + 4.5) / 10), p = (z1 - z0 + 4.5) / n, top = [];
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p - 4.5; top.push([a, y - 3], [a, y], [b, y], [b, y - 3]); }
  K.box(mat, w * 0.72, h - 4, z1 - z0, 0, y - h + (h - 4) / 2, (z0 + z1) / 2, 0);
  return K.profile(mat, [[z0, y - 5.2], ...top, [z1, y - 5.2]], w, 0, 0.7, [], { exact: true });
}

// ---- outlines [z, y, radius]
// grip and trigger guard in one piece, the opening for the whole hand
const FRAME = [[-168, -24], [-150, -33, 20], [-128, -46, 24], [-110, -68, 24], [-62, -132, 12], [-46, -144, 12], [18, -144, 5], [23, -136, 8], [23, -110, 24], [6, -72, 24], [-1, -52, 14], [14, -34, 16], [30, -24]];
const OPENING = [[-96, -42, 8], [-91, -62, 14], [-50, -126, 10], [-38, -133, 8], [-22, -130, 7], [-18, -112, 14], [-34, -72, 14], [-38, -42, 5]];
const TRIGGER = [[-60, -34], [-58, -46, 6], [-63, -62, 5], [-60, -66, 3], [-46, -66, 4], [-40, -52, 5], [-40, -34]];
const RECEIVER = [[-196, 26, 4], [-196, -12, 4], [-184, -16, 4], [-22, -16], [2, -12], [2, 20], [-22, 32, 5], [-190, 32, 4]];
const HUB = [[-196, 14, 5], [-196, -22, 5], [-186, -30, 6], [-164, -30, 8], [-154, -20, 8], [-154, 4, 8], [-164, 16, 6]];

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { inset: dark } = P, S = [-1, 1], M = (c, s, k) => hq ? finer(P.M(c, s), k) : P.M(c, s);
  const olive = M('#464b3e', 'polymer', 0.4), metal = M('#2d2f33', 'paint', 0.35), black = M('#25272a', 'polymer', 0.4), worn = M('#55585c', 'metal', 0.6);
  const tan = M('#8d826e', 'polymer', 0.4), core = M('#6f6552', 'polymer', 0.4), glass = P.lens('#23484c', '#0a1c20');
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, 3) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, 3, true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  const pin = (z, y, x, r = 4) => { K.cylinder(worn, r, r, 2, x, y, z, 'x', 16); K.box(dark, 2.6, r * 0.4, r * 1.3, x, y, z).rotation.x = z + y; };

  // ---- shell: [z, top, bottom, half width, half width at the bottom, slant of the end, rounding]
  const shell = ([z, t, b, w, wb, k = 0, c = 0]) => both([[w * 0.5 - c, t - c, 16], [w - c, t - 15, 15], [w - c, (b + 6) * 0.55, 8], [wb - c, b + c, 9]], hq ? 4 : 1).map(([x, y]) => [x, y, z + k * Math.max(0, 2 - y) * 0.25]);
  const cuts = [[-24, 19, -37, 25.5, 18.5], [-20, 20, -37, 26, 18.7], [10, 20.5, -37, 27.5, 19.5], [44, 20.5, -41, 29, 21], [66, 20.5, -46, 29, 21], [73, 20.5, -58, 29, 21], [80, 20.5, -68, 29, 21], [90, 20.5, -71, 29, 21], [152, 20.5, -75, 29, 21], [166, 20.5, -80, 28.5, 20], [190, 20.5, -91, 28, 19], [214, 20.5, -102, 28, 18], [231, 20.5, -113, 28, 17.5], [238, 20.5, -128, 28, 17, -0.1], [246, 20.5, -139, 28, 17, -0.3], [262, 20.5, -142, 28, 17, -0.6], [290, 20.5, -141, 28, 17, -0.85], [316, 19, -141, 27.5, 17, -1], [326, 15, -140, 26.5, 16.5, -1], [331.5, 9.5, -137, 25, 15, -1], [334, 4, -132, 21.5, 12, -1]];
  loft(K, olive, (hq ? cuts : [0, 4, 6, 8, 11, 12, 14, 17, 19].map(i => cuts[i])).map(shell), 0.7);

  // ---- the shell's lower half running on forward under the receiver, trigger guard and grip
  const wing = ([z, b, w, wb]) => both([[w * 0.5, -4, 1], [w, -5, 1], [w, (b + 6) * 0.55, 8], [wb, b, 9]], hq ? 4 : 1).map(([x, y]) => [x, y, z]);
  loft(K, olive, (hq ? [[-188, -19, 20, 13], [-186, -22, 22, 14], [-172, -29, 23, 15], [-150, -34, 24, 16.5], [-112, -38, 24.6, 17.5], [-60, -38, 25, 18], [-24, -37, 25.5, 18.5], [-16, -37, 25.5, 18.5]] : [[-188, -20, 22, 14], [-150, -34, 24, 16.5], [-20, -37, 25.5, 18.5]]).map(wing), 0.7);
  plate(K, olive, FRAME, 33, 0, 8.5, [OPENING]);
  if (hq) plate(K, olive, [[-40, -34], [-38, -60, 10], [-26, -88, 20], [-14, -116, 20], [-8, -134, 8], [10, -134, 8], [15, -110, 20], [0, -76, 20], [-8, -52, 10], [6, -34]], 37, 0, 9);
  plate(K, black, TRIGGER, 15, 0, 3);

  // ---- receiver: core, hub with the pins, guide tubes, cocking slot
  plate(K, metal, RECEIVER, 43, 0, 4);
  plate(K, metal, HUB, 51, 0, 5);
  for (const s of S) {
    K.cylinder(worn, 5.5, 5.5, 132, s * 20.5, -5.5, -88, 'z', 14);
    K.fine(() => {
      K.box(dark, 1.4, 6, 118, s * 21.4, 14, -88); K.box(worn, 1.8, 1.4, 124, s * 21.4, 18, -88, 0.5); K.box(metal, 3, 4, 126, s * 21.4, 5, -88, 1.2);
      pin(-176, 4, s * 25.6, 4.5); pin(-172, -18, s * 25.6, 4.5); pin(-30, 14, s * 21.6, 3);
    });
  }

  // ---- rail on its bridge, riser
  rail(K, metal, -244, -112, 47); rail(K, metal, 26, 60, 47);
  plate(K, metal, [[-246, 38], [-238, 34], [-204, 32, 6], [-196, 24], [-16, 24], [-10, 16], [50, 16, 5], [62, 34, 4], [62, 38]], 17, 0, 2);
  K.box(metal, 27, 5.5, 160, 0, 35, -118, 1.6);
  K.fine(() => {
    for (const s of S) for (let i = 0; i < 5; i++) K.box(dark, 1.4, 3, 15, s * 13.4, 35, -176 + i * 28);
    plate(K, metal, [[-256, 38], [-250, 46, 3], [-244, 47], [-244, 34], [-254, 34, 3]], 21, 0, 1.4);
  });
  plate(K, metal, [[-112, 36], [-108, 61, 4], [18, 61, 4], [26, 36]], 31, 0, 2.5);
  K.fine(() => {
    for (const s of S) { K.box(dark, 1.2, 2, 112, s * 15.4, 48, -44); for (const z of [-90, 2]) pin(z, 54, s * 15.6, 4); }
    K.box(metal, 23, 4, 92, 0, 62.5, -40, 1.2);
  });

  // ---- optic: objective with the honeycomb sun-shade, prism body with its caps, rubber eyepiece
  const OY = 89;
  turn(K, black, hq ? [[17, -132], [21, -132], [22.5, -130.5], [22.5, -112], [21, -110.5], [21, -108], [22.5, -106.5], [22.5, -88], [20.5, -84], [18.5, -72], [18.5, -8], [20.5, 0], [20.5, 14], [19, 16], [20.5, 18], [20.5, 36], [19, 38.5], [15.5, 38.5], [13.5, 30]] : [[0, -132], [22.5, -132], [22.5, -88], [18.5, -72], [18.5, -4], [20.5, 4], [20.5, 38], [0, 38]], 0, OY, 0, undefined, 24);
  K.cylinder(dark, 17.4, 17.4, 1, 0, OY, hq ? -129 : -132.2, 'z', 24);
  K.cylinder(glass, 14, 14, 1, 0, OY, hq ? 31.5 : 38, 'z', 24);
  plate(K, black, [[-78, 62], [-74, 80], [-4, 80], [2, 62]], 25, 0, 2.5);
  plate(K, black, [[-68, 88], [-62, 109, 6], [-14, 109, 6], [-6, 88]], 20, 0, 4);
  turn(K, black, hq ? [[0, 0], [9.5, 0], [9.5, 4], [8.2, 5], [8.2, 13], [7, 14.5], [0, 14.5]] : [[0, 0], [8.5, 0], [8.5, 14], [0, 14]], 0, 106, -36, [0, 1, 0], 18);
  turn(K, black, [[0, 0], [9.5, 0], [9.5, 4], [8.2, 5], [8.2, 11], [7, 12.5], [0, 12.5]], 16, OY, -36, [1, 0, 0], 18);
  K.fine(() => {
    // honeycomb: three sets of thin bars across the opening
    for (let q = 0; q < 3; q++) for (let i = -2; i <= 2; i++) { const a = q * Math.PI / 3, o = i * 6.2, L = 2 * Math.sqrt(17 * 17 - o * o); const b = K.box(worn, L, 1, 2, -Math.sin(a) * o, OY + Math.cos(a) * o, -130.4 - q * 0.05); b.rotation.z = a; }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(dark, 1.2, 1, 7, Math.cos(a) * 8.2, 115.4, -36 + Math.sin(a) * 8.2).rotation.set(Math.PI / 2, 0, a); }
    for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; K.box(metal, 3, 1.6, 14, Math.cos(a) * 20.4, OY + Math.sin(a) * 20.4, 27, 0).rotation.z = a; }
    K.torus(metal, 17.2, 1.6, 0, OY, 38.4, 6, 28); K.cylinder(dark, 15.4, 15.4, 1, 0, OY, 29.8, 'z', 24);
    // flip-up cover hinge over the objective, the lamp strip on top
    K.box(black, 12, 7, 12, 0, OY + 23.5, -122, 2); K.cylinder(worn, 2, 2, 14, 0, OY + 25, -118, 'x', 10);
    for (const s of S) { K.cylinder(worn, 4, 4, 3, s * 14, 71, -64, 'x', 14); K.cylinder(worn, 4, 4, 3, s * 14, 71, -14, 'x', 14); K.box(dark, 1, 1.4, 48, s * 10.2, 98, -38); }
  });

  // ---- cocking handle on the left: the animated `bolt`
  const B = K.group(-38, 26, -142);
  B.box(metal, 14, 8, 20, 12, -10, 2, 2);
  if (hq) loft(B, olive, [[14, -12, 4, 5, 7], [8, -11, 3, 6, 8], [1, -7, 1, 6.5, 9], [-4, 0, -1, 6.5, 10], [-6, 8, -3, 6, 10.5], [-6.5, 16, -4, 5, 9.5], [-6.5, 20, -4, 3, 6]].map(([x, y, z, w, d], i) => { const a = Math.min(1, i / 4) * Math.PI / 2; return Array.from({ length: 14 }, (_, j) => { const t = j / 14 * 2 * Math.PI, u = Math.cos(t) * w; return [x + Math.sin(a) * u, y + Math.cos(a) * u, z + Math.sin(t) * d]; }); }), 1.2);
  else B.box(olive, 13, 30, 19, -4, 2, 0);

  // ---- barrel, gas cylinder, flash hider
  turn(K, metal, hq ? [[8.4, -402], [8.4, -262], [12.5, -262], [13.4, -260.5], [13.4, -196], [16, -195], [16, -180]] : [[0, -402], [8.4, -402], [8.4, -262], [13.4, -260], [13.4, -180], [0, -180]], 0, 0, 0, undefined, 18);
  turn(K, metal, hq ? [[6.5, -442], [8.6, -442], [9.4, -457], [11.3, -457], [12.2, -455.5], [12.2, -444], [11, -442.5], [11, -426], [12.4, -425], [12.4, -421], [11, -420], [11, -406], [12.8, -405], [12.8, -399], [11, -398], [11, -393], [12.2, -392], [12.2, -387], [8.4, -386]] : [[0, -457], [12, -457], [12, -387], [0, -387]], 0, 0, 0, undefined, 22);
  K.fine(() => {
    K.cylinder(dark, 8.6, 8.6, 1, 0, 0, -442, 'z', 18);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(dark, 3, 5, 12, Math.cos(a) * 9.8, Math.sin(a) * 9.8, -434, 0).rotation.z = a; K.box(dark, 3, 5, 10, Math.cos(a) * 9.8, Math.sin(a) * 9.8, -413, 0).rotation.z = a; }
    turn(K, worn, [[8.4, -272], [10.4, -271], [10.4, -266], [8.4, -265]], 0, 0, 0, undefined, 18);
  });
  turn(K, metal, hq ? [[0, -246], [4, -246], [5, -245], [5, -240], [7.8, -239], [7.8, -232], [6.4, -231], [6.4, -190]] : [[0, -246], [7, -246], [7, -190], [0, -190]], -9, -14, 0, undefined, 16);

  // ---- fore grip on its hinge
  K.box(metal, 20, 30, 34, 0, -20, -205, 3);
  K.fine(() => { K.cylinder(worn, 3.4, 3.4, 23, 0, -24, -212, 'x', 14); K.box(dark, 21, 2, 26, 0, -14, -206); });
  const post = [[-32, 13, 15], [-34, 14.5, 17], [-40, 14.5, 17], [-56, 13.6, 15.4], [-74, 13.8, 15.2], [-92, 14.4, 15.8], [-112, 15, 16.8], [-124, 15.6, 18.4], [-129, 15, 18], [-131, 13, 16]];
  loft(K, olive, (hq ? post : [post[0], post[4], post[9]]).map(([y, w, d]) => soft([[-w, -d, w * 0.9], [w, -d, w * 0.9], [w, d, w * 0.9], [-w, d, w * 0.9]], 0, hq ? 5 : 1, false, true).map(([x, z]) => [x, y, -206 + z + (y + 32) * -0.05])), 0.8);

  // ---- shell details: port cover on the shoulder, panel catch, sling stud, seams, magazine well rim
  plate(K, black, [[80, -56], [80, -74, 3], [92, -78, 3], [152, -81, 3], [160, -76, 3], [160, -56]], 38, 0, 2);
  K.fine(() => {
    for (const s of S) {
      const lid = K.box(olive, 2.6, 13.5, 62, s * 21.9, 13.3, 116, 1.2); lid.rotation.z = s * 0.8;
      const gap = K.box(dark, 1.6, 15.7, 64.4, s * 21.7, 13.1, 116); gap.rotation.z = s * 0.8;
      K.box(black, 3, 44, 5, s * 27.4, -36, 188, 1.4); K.box(metal, 4.4, 9, 9, s * 27.8, -12, 188, 1.6);
      pin(206, -78, s * 22.4, 3.4); pin(56, -14, s * 28.6, 3.6);
      K.cylinder(dark, 7.5, 7.5, 2, s * 28, -40, 300, 'x', 18); K.cylinder(worn, 4, 4, 5, s * 28, -40, 300, 'x', 14);
      K.box(black, 3, 9, 16, s * 28.4, -20, 60, 1.4);
    }
    K.cylinder(black, 5.6, 5.6, 53, 0, -18, -14, 'x', 18); K.cylinder(worn, 3.6, 3.6, 54.4, 0, -18, -14, 'x', 14);     // cross-bolt safety
    K.box(black, 16, 12, 22, 0, -84, 170, 2.5).rotation.x = -0.45;                                                          // magazine catch
  });

  plate(K, olive, [[80, 18], [92, 23, 6], [296, 22, 6], [308, 17]], 24, 0, 2);

  // ---- waffle magazine: a shaded tan core behind raised ribs, dark floor plate
  const Mg = K.group(0, -62, 121);
  tilted(Mg, 0, 0, 0, [0.13, 0, 0], (T) => {
    const L = 166, D = 31;
    T.box(hq ? core : tan, hq ? 21 : 24, L, D * 2 - (hq ? 4 : 1), 0, 6 - L / 2, 0, 2);
    if (hq) {
      for (const s of S) for (let i = 0; i < 5; i++) T.box(tan, 3.4, L, 5.6, s * 11, 6 - L / 2, -D + 3 + i * (2 * D - 6) / 4);
      for (let i = 0; i < 11; i++) T.box(tan, 25.4, 6, D * 2 - 0.6, 0, -8 - i * 14.6, 0, 1.3);
      for (const e of S) for (const x of [-9.5, 0, 9.5]) T.box(tan, 5, L, 3, x, 6 - L / 2, e * (D - 1.4));
    } else for (let i = 0; i < 4; i++) T.box(core, 24.6, 7, D * 2 - 0.4, 0, -20 - i * 36, 0);
    T.box(black, 29, 11, D * 2 + 6, 0, -164, 0, 3);
    T.fine(() => { T.box(black, 31, 3.5, D * 2 + 9, 0, -168, 0, 1.5); for (const s of S) T.box(dark, 1, 2, 44, s * 14.6, -161.5, 0); });
  });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.457], eject: [0.03, BORE + 0.004, 0.116], fore: [0, BORE - 0.06, -0.206],
    ud: { forePost: [BORE - 0.036, -0.206, 0.05], grip: { y: -0.052, z: -0.008, rx: -0.2, w: 0.035, h: 0.1, d: 0.044 }, magHand: [-0.01, -0.06, -0.008] },
  };
}
