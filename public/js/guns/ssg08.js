// SSG 08 (Steyr SSG 08): the light bolt-action scout, drawn in millimetres after the side view of the real one: 1.13 m long.
// The dark grey aluminium chassis with its slotted fore-end, the ribbed section and the rail that bridges the barrel, the deep
// magazine well, the fluted barrel with the ported muzzle brake, the scope in a one-piece mount, the ribbed pistol grip, the
// folding skeleton stock with its cheek riser, layered butt pad and monopod knob, and the bipod folded forward.
//
// userData contract: bolt = the bolt with its handle and knob (origin on the bore: the view model lifts it by rotation.z and
// pulls it back along z, the hand rides the knob), mag = the box magazine (origin: the top centre), fore = support-hand point
// under the fore-end, grip = right-hand block, muzzle = tip of the brake.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, then stood up and rolled over to show the bolt side; the support hand stays on. Keys: SPIN in twirl.js
const inspect = { dur: 5.0, up: 0.12, back: 0.3, hand: [
  [0, { at: [0.247, -0.18, -0.353], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.08, -0.25, 0.97] }],
  [0.15, { at: [0.202, -0.193, -0.385], m: [-0.08, -0.1, -0.99], u: [0.1, 0.99, -0.11], e: [0.15, -0.17, 0.97] }],
  [0.25, { at: [0.174, -0.193, -0.404], m: [-0.11, -0.21, -0.97], u: [0.2, 0.95, -0.23], e: [0.19, -0.04, 0.98] }],
  [0.35, { at: [0.152, -0.188, -0.414], m: [-0.19, -0.24, -0.95], u: [0.25, 0.93, -0.28], e: [0.28, 0.01, 0.96] }],
  [0.55, { at: [0.132, -0.175, -0.429], m: [-0.29, -0.26, -0.92], u: [0.17, 0.93, -0.32], e: [0.4, 0.04, 0.92] }],
  [0.75, { at: [0.111, -0.16, -0.443], m: [-0.48, -0.26, -0.84], u: [-0.02, 0.96, -0.29], e: [0.54, -0.02, 0.84] }],
  [0.95, { at: [0.104, -0.152, -0.45], m: [-0.54, -0.25, -0.8], u: [-0.12, 0.97, -0.22], e: [0.59, -0.07, 0.81] }],
  [1.15, { at: [0.1, -0.151, -0.451], m: [-0.56, -0.25, -0.79], u: [-0.12, 0.97, -0.22], e: [0.6, -0.08, 0.8] }],
  [2.85, { at: [0.101, -0.153, -0.449], m: [-0.56, -0.25, -0.79], u: [-0.1, 0.97, -0.24], e: [0.6, -0.07, 0.8] }],
  [2.95, { at: [0.11, -0.158, -0.449], m: [-0.52, -0.26, -0.81], u: [-0.06, 0.96, -0.26], e: [0.57, -0.05, 0.82] }],
  [3.05, { at: [0.133, -0.161, -0.445], m: [-0.41, -0.24, -0.88], u: [-0.05, 0.97, -0.24], e: [0.48, -0.04, 0.87] }],
  [3.15, { at: [0.154, -0.147, -0.427], m: [-0.3, -0.18, -0.94], u: [-0.17, 0.98, -0.13], e: [0.39, -0.11, 0.91] }],
  [3.25, { at: [0.163, -0.12, -0.399], m: [-0.25, -0.08, -0.96], u: [-0.47, 0.88, 0.05], e: [0.38, -0.27, 0.89] }],
  [3.35, { at: [0.16, -0.109, -0.369], m: [-0.16, -0.01, -0.99], u: [-0.72, 0.69, 0.1], e: [0.35, -0.37, 0.86] }],
  [3.45, { at: [0.153, -0.107, -0.338], m: [-0.14, 0.09, -0.99], u: [-0.9, 0.42, 0.16], e: [0.41, -0.47, 0.78] }],
  [3.55, { at: [0.147, -0.108, -0.319], m: [-0.11, 0.16, -0.98], u: [-0.95, 0.26, 0.15], e: [0.45, -0.5, 0.74] }],
  [3.75, { at: [0.137, -0.104, -0.312], m: [-0.11, 0.19, -0.97], u: [-0.98, 0.16, 0.14], e: [0.47, -0.52, 0.71] }],
  [4.05, { at: [0.138, -0.104, -0.31], m: [-0.11, 0.2, -0.97], u: [-0.97, 0.21, 0.15], e: [0.46, -0.52, 0.72] }],
  [4.15, { at: [0.143, -0.103, -0.307], m: [-0.11, 0.17, -0.98], u: [-0.95, 0.27, 0.15], e: [0.44, -0.5, 0.74] }],
  [4.25, { at: [0.159, -0.106, -0.308], m: [-0.11, 0.12, -0.99], u: [-0.8, 0.57, 0.16], e: [0.35, -0.47, 0.81] }],
  [4.35, { at: [0.184, -0.117, -0.313], m: [-0.11, 0.07, -0.99], u: [-0.49, 0.87, 0.11], e: [0.26, -0.39, 0.88] }],
  [4.45, { at: [0.199, -0.131, -0.317], m: [-0.13, 0.03, -0.99], u: [-0.18, 0.98, 0.05], e: [0.22, -0.33, 0.92] }],
  [4.55, { at: [0.208, -0.142, -0.321], m: [-0.12, 0.02, -0.99], u: [0, 1, 0.02], e: [0.18, -0.31, 0.93] }],
  [4.65, { at: [0.215, -0.15, -0.328], m: [-0.1, 0, -1], u: [-0.04, 1, 0], e: [0.15, -0.31, 0.94] }],
  [4.75, { at: [0.227, -0.161, -0.337], m: [-0.05, -0.04, -1], u: [-0.15, 0.99, -0.03], e: [0.11, -0.31, 0.95] }],
  [5, { at: [0.247, -0.18, -0.353], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.08, -0.25, 0.97] }],
] };
export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 1.13, barrel: 0.6 };

const BORE = 0.05;   // m; everything below is in mm from the bore line (y) and the grip (z)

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
  const n = kit.hq ? sides : 8, geo = kit.geo(`turn${n}:${pts.join(';')}`, () => {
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

// a plate seen from behind / in front: outline [x, y, radius] extruded along z, its bevel cut out of the outline
function slab(kit, surface, pts, depth, z, bevel = 0, holes = []) {
  const bv = kit.hq ? Math.min(bevel, depth * 0.45) : 0, sg = 3;
  const geo = kit.geo(`slab${depth}:${pts.join(';')}|${holes.join('/')}`, () => {
    const V = (q) => q.map(([a, b]) => new THREE.Vector2(a, b)), sh = new THREE.Shape(V(kit.hq ? soft(pts, bv, sg) : rough(pts)));
    sh.holes = holes.map(h => new THREE.Path(V(soft(h, 0, sg, true))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: bv > 3 ? 3 : 1, steps: 1, curveSegments: 1 });
    g.translate(0, 0, bv - depth / 2); g.scale(kit.k, kit.k, kit.k);
    return boxUV(g);
  });
  const m = kit.mesh(geo, surface, 0, 0, z);
  return bv >= 1.5 ? smooth(m) : m;
}

// the pistol grip: one rounded body leaning back, its skin five shallow ribs, each overlapping the next one below. y runs down
// it; the edges of the ribs are bowed up a little in the middle of the sides
const GRIP = [[-47, -19, 21, 14.6], [-70, -17.5, 25, 15], [-93, -14.5, 30.5, 15.6], [-116, -11.5, 35.5, 16], [-139, -8, 39.5, 16.2], [-162, -5.5, 41.5, 16]];   // [y, front, back, half width]
function gripBody(kit, surface) {
  const n = 18, pos = [], idx = [];
  const ring = (y, out) => {
    const i = Math.min(GRIP.length - 2, Math.max(0, Math.floor((-47 - y) / 23))), a = GRIP[i], b = GRIP[i + 1], t = (y - a[0]) / (b[0] - a[0]);
    const [f, r, w] = [1, 2, 3].map(q => a[q] + (b[q] - a[q]) * t), h = (r - f) / 2, e = (v) => Math.sign(v) * Math.abs(v) ** 0.72;
    for (let j = 0; j < n; j++) { const q = j / n * 2 * Math.PI, u = e(Math.cos(q)); pos.push(e(Math.sin(q)) * (w + out), y > -160 && y < -50 ? y + 2.6 - 4 * u * u : y, (f + r) / 2 + u * (h + out)); }
  };
  for (let i = 0; i < 5; i++) {
    const t = GRIP[i][0], b = GRIP[i + 1][0], o = pos.length / 3, last = i === 4;
    for (const [y, out] of [[t, -1.4], [t - 5, -0.4], [b + 2.2, 0.9], [b, last ? -1.2 : 0.2], [b, -2.2]].slice(0, last ? 4 : 5)) ring(y, out);
    const rows = last ? 3 : 4;
    for (let k = 0; k < rows; k++) for (let j = 0; j < n; j++) { const a = o + k * n + j, c = o + k * n + (j + 1) % n; idx.push(a, a + n, c, c, a + n, c + n); }
    if (last) { const c = pos.length / 3, l = o + 3 * n; pos.push(0, b, 18); for (let j = 0; j < n; j++) idx.push(l + j, c, l + (j + 1) % n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.scale(kit.k, kit.k, kit.k); g.computeVertexNormals();
  return kit.mesh(boxUV(g), surface);
}

const UPWARD = [0, 1, 0];

// outlines [z, y, radius]
const CHASSIS = [[-174, -6], [-174, -38, 3], [-168, -40, 6], [-147, -76, 7], [-72, -78, 4], [-69, -50, 6], [34, -50, 8], [62, -47, 14], [84, -52], [84, -25, 3], [70, -24, 10], [42, -13, 10], [30, -10]];
const WELL = [[-160, -12, 6], [-160, -36, 8], [-140, -66, 7], [-84, -68, 5], [-80, -40, 6], [-20, -38, 6], [6, -14, 6], [-20, -11, 5]];
// one side of the fore-end with its two slots, the wall that carries the rail over the barrel
const SIDE = [[-416, 5, 7], [-424, -28, 6], [-414, -36, 5], [-172, -36], [-172, 5]];
const SLOT = (z) => [[z, -16, 4], [z + 42, -16, 4], [z + 42, -27, 4], [z, -27, 4]];
const BRIDGE = [[-306, 3], [-296, 19, 3], [-170, 19], [-170, 3]];
const OVAL = (z) => [[z, 15, 4], [z + 24, 15, 4], [z + 24, 7, 4], [z, 7, 4]];
const GUARD = [[-72, -48], [-72, -78, 4], [-64, -86, 9], [-24, -86, 10], [-12, -74, 6], [-12, -48]];
const GUARD_HOLE = [[-67, -51, 2], [-67, -76, 4], [-62, -82, 6], [-26, -82, 7], [-17, -72, 5], [-17, -51, 2]];
const TRIGGER = [[-48, -48], [-43, -60, 9], [-46, -72, 8], [-51, -79, 2], [-45, -79, 3], [-37, -63, 10], [-36, -48]];
// folding stock: beam, slanted strut and the triangle between them; cheek riser with its hooked nose; butt pad
const STOCK = [[104, -27, 3], [240, -27, 3], [240, -145, 5], [222, -145, 6], [214, -132, 8], [122, -62, 14], [104, -58, 3]];
const STOCK_HOLE = [[146, -51, 4], [218, -51, 4], [218, -109, 4]];
const RISER = [[144, -6, 4], [147, 8, 9], [160, 16, 18], [230, 16, 7], [235, 11, 4], [234, 4, 3], [172, 4, 10], [161, -4, 9], [155, -9, 4], [147, -10, 3]];
const PAD = [[257, -14, 3], [276, -12, 9], [290, -25, 14], [285, -82, 90], [291, -138, 18], [281, -153, 9], [257, -151, 3]];

// maker's marks on the left of the magazine well (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c4c8c4';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('SSG 08', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('CAL. .308 WIN / 08-1437', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.052, 0.013), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.42, depthWrite: false }), -25.7, -28, -118);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { inset: dark, brass } = P, S = [-1, 1], M = (c, s, k, far) => hq ? finer(P.M(c, s), k) : P.M(far, s);   // far: the flat third-person colour
  const body = M('#3a3b3c', 'paint', 0.22, '#4a4b4e'), metal = M('#28292c', 'paint', 0.3, '#33353a'), poly = M('#2e3032', 'polymer', 0.45, '#393b3f'), edge = P.M('#5a5c60', 'metal');
  const rubber = M('#1b1c1e', 'rubber', 0.45, '#26272a'), glass = P.lens('#22323a', '#070c0f');
  const plate = (kit, mat, pts, w, x, bevel, holes = [], seg = 2) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, seg) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, Math.min(seg, 1.5), true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  // socket screw in a side wall, s = the side
  const screw = (kit, s, x, y, z, r = 4.5) => { turn(kit, edge, [[r, -1], [r * 0.86, 1.4], [0, 1.4]], s * x, y, z, [s, 0, 0], 8); turn(kit, dark, [[r * 0.52, 1.6], [0, 1.6]], s * x, y, z, [s, 0, 0], 6); };
  // chamfered block: the light catches its long edges
  const block = (kit, mat, w, h, d, x, y, z, bv = 1.4) => {
    if (!hq) return kit.box(mat, w, h, d, x, y, z);
    const a = z - d / 2, b = z + d / 2, c = y - h / 2, e = y + h / 2, v = Math.min(bv, 1.5);
    return kit.profile(mat, bv < 1.9 ? [[a, c], [b, c], [b, e], [a, e]] : [[a, c + bv], [a + bv, c], [b - bv, c], [b, c + bv], [b, e - bv], [b - bv, e], [a + bv, e], [a, e - bv]], w, x, Math.min(v, w * 0.3), [], { exact: true });
  };
  // ribs round a turned knob: n ribs at radius r, along the axis ('x', 'y' or 'z')
  const knurl = (kit, mat, r, len, x, y, z, axis, n, w = 2) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, c = Math.cos(a) * r, q = Math.sin(a) * r;
      if (axis === 'y') kit.box(mat, 1.6, len, w, x + c, y, z + q, 0).rotation.y = -a;
      else if (axis === 'x') kit.box(mat, len, 1.6, w, x, y + c, z + q, 0).rotation.x = a;
      else kit.box(mat, 1.6, w, len, x + c, y + q, z, 0).rotation.z = a;
    }
  };

  // ---- chassis: the deep magazine well with its raised side panels, sloping down to the stock's hinge
  plate(K, body, CHASSIS, 46, 0, 2.6);
  if (hq) for (const s of S) plate(K, body, WELL, 5, s * 23, 1.4, [], 1.3);
  // action: angular top, the port on the right is open and shows the bolt; rail over its whole length
  const TOP = [[-13, 18, 3], [13, 18, 3], [20.5, 5, 4], [20.5, -14], [-20.5, -14], [-20.5, 5, 4]];
  if (hq) {
    slab(K, body, TOP, 46, -151); slab(K, body, TOP, 74, -3);
    slab(K, body, [[-13, 18, 3], [4, 18], [4, -3], [20.5, -3, 1], [20.5, -14], [-20.5, -14], [-20.5, 5, 4]], 90, -84, 0);
    K.box(dark, 1, 13, 87, 4.4, 11, -84, 0); K.box(dark, 14, 0.6, 87, 12, -2.8, -84, 0);
  } else { slab(K, body, TOP, 206, -71); K.box(dark, 3, 13, 80, 17, 9, -84); }
  const rail = (z0, z1, n) => {
    if (!hq) return K.box(metal, 21, 9, z1 - z0, 0, 23, (z0 + z1) / 2);
    const pts = [[z0, 18]], p = (z1 - z0) / (n - 0.48);
    for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p * 0.52; if (i) pts.push([a, 23.6]); pts.push([a, 27], [b, 27]); if (i < n - 1) pts.push([b, 23.6]); }
    return K.profile(metal, [...pts, [z1, 18]], 21.5, 0, 0.6, [], { exact: true });
  };
  rail(-166, 30, 13);
  K.fine(() => {
    marking(K);
    for (const s of S) {
      for (const [z, y] of [[-150, -4], [-20, -4], [24, -4]]) screw(K, s, 20.6, y, z, 3.2);
      for (const [z, y] of [[-126, -52], [-28, -26]]) screw(K, s, 25.5, y, z, 4);
      K.box(edge, 0.7, 0.8, 74, s * 20.6, 4.4, -3, 0);                                                      // worn edge along the action
      K.box(dark, 1, 1.2, 60, s * 23.1, -73, -110, 0);
    }
    turn(K, edge, [[6, 0], [6, 2.4], [4.8, 3.4], [0, 3.4]], -22.8, -40, -52, [-1, 0, 0], 14); block(K, edge, 3, 3.4, 13, -27, -40, -46, 1);   // safety
    block(K, metal, 4, 7, 20, -21.6, 2, 12, 1.2);                                                          // bolt release
  });

  // ---- fore-end: a narrower dark core between two slotted side walls, chamfered floor
  slab(K, metal, [[-17, 3], [17, 3], [17, -30, 2], [11, -38, 3], [-11, -38, 3], [-17, -30, 2]], 242, -293, 1.4);
  for (const s of S) plate(K, body, SIDE, 5.5, s * 19.5, 1.5, hq ? [SLOT(-402), SLOT(-350)] : []);
  if (!hq) for (const s of S) K.box(dark, 1, 10, 92, s * 22.2, -21, -354);
  plate(K, body, [[-424, -28, 4], [-416, 5, 3], [-408, 5], [-408, -36], [-420, -36, 4]], 38, 0, 1.5);
  if (hq) for (const s of S) plate(K, body, BRIDGE, 4, s * 15.5, 1.2, [OVAL(-282), OVAL(-244), OVAL(-206)], 1); else K.box(body, 34, 16, 130, 0, 11, -238);
  rail(-300, -172, 8);
  K.fine(() => {
    for (const s of S) {
      for (const z of [-398, -354, -312]) screw(K, s, 22.2, -5, z, 3.4);
      for (let i = 0; i < 9; i++) for (const y of [-6.5, -22]) K.box(metal, 5, 11, 7, s * 22.6, y, -287 + i * 13, 0);   // two ribbed grip strips
      K.box(body, 3.4, 2.6, 118, s * 22.4, -14.2, -235, 0); K.box(dark, 1, 12, 96, s * 17.1, -21.5, -355, 0);
    }
    for (let i = 0; i < 4; i++) K.box(dark, 13, 1, 34, 0, -38.2, -380 + i * 52, 0);                            // slots in the floor
  });

  // ---- barrel: fluted in front of the fore-end; brake with three open chambers on each side
  turn(K, metal, [[11, -432], [12.4, -300], [13, -170]], 0, 0, 0, undefined, 16);
  if (hq) {
    const ring = [];
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3, at = (r, d) => ring.push([+(Math.cos(a + d) * r).toFixed(3), +(Math.sin(a + d) * r).toFixed(3)]); at(11, -0.52); at(11, -0.27); at(8.7, -0.13); at(8.7, 0.13); at(11, 0.27); }
    smooth(slab(K, metal, ring, 262, -575), 0.75);
    turn(K, metal, [[9, -450], [11, -443], [11, -430]], 0, 0, 0, undefined, 18); turn(K, metal, [[11, -760], [11, -707], [9, -700]], 0, 0, 0, undefined, 18);
  } else turn(K, metal, [[10.6, -760], [10.8, -430]], 0, 0, 0);
  const fins = [[5, -831], [5, -838], [13.6, -838], [15.5, -836], [15.5, -829]];
  for (const z of [-820, -805, -790]) fins.push([9.4, z - 9], [9.4, z], [15.5, z], [15.5, z === -790 ? -777 : z + 6]);
  turn(K, metal, hq ? [...fins, [13, -775], [13, -768], [14.6, -767], [14.6, -757], [10, -756]] : [[0, -838], [15.5, -838], [15.5, -758], [0, -758]], 0, 0, 0, undefined, 16);
  K.fine(() => {
    turn(K, dark, [[0, -831], [5, -831]], 0, 0, 0, undefined, 12);
    for (const s of S) { block(K, metal, 15, 5.4, 54, 0, s * 11.7, -807, 1.2); for (const z of [-824.5, -809.5, -794.5]) K.box(dark, 1, 9, 5, s * 9.3, 0, z, 0); }
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; K.box(dark, 1, 5, 5, Math.cos(a) * 14.4, Math.sin(a) * 14.4, -762.5, 0).rotation.z = a; }
  });

  // ---- bipod folded forward: the clamp under the fore-end's tip, cross bolt with round nuts, two legs with ball feet
  plate(K, metal, [[-448, -12, 5], [-448, -40, 6], [-436, -48, 5], [-412, -48, 4], [-406, -38], [-416, -8, 3]], 25, 0, 1.5);
  if (hq) for (const s of S) turn(K, body, [[8, 0], [8.6, 1], [8.6, 7], [7, 9], [0, 9]], s * 12, -23, -433, [s, 0, 0], 16);
  turn(K, edge, [[4.4, -25], [4.4, 25]], 0, -42, -434, [1, 0, 0], 10);
  for (const s of S) {
    const L = [s * 19, -43, -434], d = [s * 0.055, -0.045, -1];
    turn(K, metal, hq ? [[0, -14], [7, -14], [8.6, -11], [8.6, 12], [7, 15], [7, 84], [8.4, 87], [8.4, 106], [6.6, 109], [0, 109]] : [[0, -14], [8, -14], [8, 108], [0, 108]], ...L, d, 10);
    turn(K, edge, [[4.6, 106], [4.6, 176]], ...L, d, 8);
    turn(K, poly, hq ? [[5, 166], [7, 168], [7, 175], [11, 180], [13, 187], [13, 194], [10.4, 201], [0, 204]] : [[0, 168], [11, 178], [11, 198], [0, 204]], ...L, d, 10);
    K.fine(() => {
      for (let i = 0; i < 3; i++) { const t = 122 + i * 14; turn(K, dark, [[4.6, t], [5.1, t + 1.2], [4.6, t + 2.4]], ...L, d, 9); }
      block(K, edge, 5, 4, 15, s * 32, -45, -532, 1); screw(K, s, 27.4, -42.6, -434, 6);
    });
  }

  // ---- trigger group, the grip of overlapping ribs
  if (hq) { plate(K, metal, GUARD, 13, 0, 1.4, [GUARD_HOLE], 1.5); plate(K, edge, TRIGGER, 8, 0, 1.5); } else K.box(metal, 13, 4, 60, 0, -84, -42);
  if (hq) plate(K, metal, [[-77, -76], [-79, -92, 3], [-74, -95, 2], [-69, -88, 3], [-68, -76]], 15, 0, 1.2);
  if (hq) gripBody(K, poly); else plate(K, poly, [[-19, -47], [-3.5, -162], [42, -162], [21, -47]], 30.5, 0, 0);
  K.fine(() => {
    plate(K, body, [[-18, -44], [-18, -53, 4], [30, -53, 5], [38, -44]], 34, 0, 1.5);
    K.box(dark, 17, 1, 24, 0, -162.6, 19, 0);
  });

  // ---- folding stock: hinge with its pin and button, beam and strut, butt plate, layered pad, monopod knob
  block(K, metal, 38, 34, 24, 0, -41, 94, 3);
  plate(K, body, STOCK, 25, 0, 1.5, [STOCK_HOLE]);
  if (hq) plate(K, metal, [[236, -20, 4], [259, -18], [259, -149], [236, -147, 4]], 33, 0, 1.5); else K.box(metal, 33, 129, 22, 0, -84, 247);
  plate(K, rubber, PAD, 40, 0, 3.9, [], 1);
  K.fine(() => {
    turn(K, edge, [[5, -20], [5, 20], [3.8, 21.4], [0, 21.4]], -15, -41, 95, UPWARD, 12); turn(K, edge, [[7, 0], [7, 2.6], [5.6, 3.6], [0, 3.6]], -18.4, -40, 88, [-1, 0, 0], 14);
    for (const y of [-34, -48]) K.box(dark, 38.6, 1.2, 24.6, 0, y, 94, 0);
    plate(K, body, [[140, -48], [156, -48], [205, -108], [196, -103]], 10, 0, 0); plate(K, body, [[186, -48], [194, -48], [186, -90], [179, -84]], 10, 0, 0);   // web in the triangle
    for (const s of S) {
      K.box(dark, 1, 5, 62, s * 12.4, -38, 150, 0); K.box(edge, 1.2, 0.8, 116, s * 12.4, -29.6, 172, 0);
      for (const [z, y] of [[128, -46], [226, -128], [228, -40]]) screw(K, s, 12.6, y, z, 3.4);
      for (const y of [-50, -118]) screw(K, s, 16.6, y, 249, 3.4);
      turn(K, metal, [[6.5, -1], [6.5, 4], [5, 5.4], [0, 5.4]], s * 12.4, -36, 212, [s, 0, 0], 12);                       // riser clamp
    }
    for (const [z, w] of [[263, 40.8], [270, 40.8]]) plate(K, metal, [[z, -13.4], [z + 1.6, -13.2], [z + 1.6, -152.6], [z, -152.4]], w, 0, 0);   // seams between the pad's layers
    for (let i = 0; i < 8; i++) { const y = -31 - i * 14.6; K.box(dark, 31, 2, 2, 0, y, 288.4 - 4.4 * Math.sin(Math.min(1, Math.max(0, (-25 - y) / 113)) * Math.PI), 0); }
  });
  turn(K, edge, [[4.6, -172], [4.6, -140]], 0, 0, 247, UPWARD, 12);
  turn(K, metal, hq ? [[0, -184], [9.6, -184], [11, -182.4], [11, -170], [9.4, -168], [6.4, -168], [6.4, -163], [0, -163]] : [[0, -184], [11, -184], [11, -168], [0, -168]], 0, 0, 247, UPWARD, 16);
  if (hq) knurl(K, metal, 11, 10, 0, -176, 247, 'y', 12, 2.6);
  // cheek riser on its bracket
  plate(K, poly, RISER, 32, 0, 3.9, [], 2);
  block(K, metal, 17, 12, 46, 0, -1, 196, 2);
  for (const z of [184, 208]) turn(K, edge, [[4.4, -30], [4.4, -5]], 0, 0, z, UPWARD, 10);

  // ---- magazine: straight steel box with pressed ribs, polymer floor plate, a round between the lips
  const Mg = K.group(0, -64, -109);
  plate(Mg, metal, [[-36, 2], [36, 2], [36, -36, 2], [-36, -36, 2]], 33, 0, 1.5);
  plate(Mg, poly, [[-36, -33, 3], [38, -33, 3], [38, -44, 4], [-30, -44, 5]], 37, 0, 1.5);
  Mg.fine(() => {
    for (const s of S) { for (const z of [-18, 0, 18]) block(Mg, metal, 2, 30, 8, s * 16.6, -16, z, 1); block(Mg, metal, 5, 6, 62, s * 11, 3, 0, 1.4); }
    turn(Mg, brass, [[0, -30], [5.9, -30], [5.9, -28.4], [5, -27.4], [5.9, -26.4], [5.8, 8], [4, 12], [4, 17]], 0, 5, 0, [0, 0, -1], 12);
    turn(Mg, brass, [[3.8, 17], [2.6, 25], [0.4, 32]], 0, 5, 0, [0, 0, -1], 10);
    Mg.box(dark, 37.5, 1.2, 54, 0, -35.6, 3, 0);
  });

  // ---- scope: long bell, low wide turrets, zoom ring with its lever, in a one-piece mount
  const Y = 60, TZ = -62;
  turn(K, metal, hq ? [[23.6, -246], [24.4, -262], [27, -262], [28, -260.4], [28, -250], [27.2, -249], [27.2, -247], [28, -246], [28, -208], [26.6, -198], [18, -146], [16.4, -138], [16.4, -4], [18.6, 2], [20.4, 9], [20.4, 34], [22.2, 36], [23, 40], [23, 50], [21.6, 53], [19, 53], [18, 45]]
    : [[0, -262], [28, -262], [28, -206], [16.4, -140], [16.4, -4], [22.4, 12], [22.4, 53], [0, 53]], 0, Y, 0, undefined, 22);
  turn(K, glass, hq ? [[0, -249], [13, -248.2], [23.8, -246]] : [[0, -262.6], [24, -262.6]], 0, Y, 0, undefined, 20);
  turn(K, glass, hq ? [[18.2, 46], [12, 47.6], [5, 48.4], [0, 48.5]] : [[18.8, 53.6], [0, 53.6]], 0, Y, 0, undefined, 20);
  if (hq) {
    plate(K, body, [[-128, 26.5, 2], [-126, 40, 4], [-112, 46], [-90, 46], [-86, 38, 6], [-34, 38, 6], [-30, 46], [-8, 46], [4, 40, 4], [6, 26.5, 2]], 27, 0, 1.5);
    for (const z of [-101, -19]) {
      turn(K, body, [[16.4, z - 11], [20, z - 11], [21, z - 10], [21, z + 10], [20, z + 11], [16.4, z + 11]], 0, Y, 0, undefined, 22);
      for (const s of S) {
        block(K, body, 7, 10, 19, s * 21, Y, z, 1.4); K.box(dark, 7.4, 1, 19.4, s * 21.1, Y, z, 0);
        for (const e of [-5, 5]) { turn(K, edge, [[2.2, 0], [2.2, 1.3], [0, 1.3]], s * 21.6, Y + 4.7, z + e, UPWARD, 9); }
      }
      turn(K, edge, [[5, 0], [5, 5], [4, 6], [0, 6]], -13.4, 32, z, [-1, 0, 0], 14); turn(K, dark, [[2.6, 6.2], [0, 6.2]], -13.4, 32, z, [-1, 0, 0], 6);
    }
  } else { K.box(body, 25, 12, 130, 0, 32, -61); for (const z of [-101, -19]) K.box(body, 25, 20, 21, 0, 45, z); }
  if (hq) block(K, metal, 35, 33, 34, 0, Y, TZ, 6);
  turn(K, metal, hq ? [[10.6, 14], [10.6, 21], [13, 22], [15, 24], [15, 33.6], [13.6, 35], [0, 35]] : [[14.5, 14], [14.5, 35], [0, 35]], 0, Y, TZ, UPWARD, 18);
  turn(K, metal, hq ? [[11, 15], [11, 20], [14, 21], [14, 29], [11.4, 30], [11.4, 35], [10, 36.4], [0, 36.4]] : [[12, 0], [12, 35], [0, 35]], 0, Y, TZ, [-1, 0, 0], 18);
  turn(K, metal, hq ? [[10.6, 15], [10.6, 20], [12.6, 21], [12.6, 31.6], [11.2, 33], [0, 33]] : [[12, 0], [12, 32], [0, 32]], 0, Y, TZ, [1, 0, 0], 16);
  K.fine(() => {
    knurl(K, metal, 15, 7.4, 0, Y + 28.6, TZ, 'y', 14, 2.8);
    knurl(K, metal, 14, 5.6, -25, Y, TZ, 'x', 12, 2.6); knurl(K, metal, 12.6, 8, 26.4, Y, TZ, 'x', 12, 2.4);
    knurl(K, metal, 20.5, 14, 0, Y, 24, 'z', 16, 3.4);
    turn(K, metal, [[4, 18], [3.6, 30], [2.6, 31], [0, 31]], 0, Y, 24, [-0.8, 0.6, 0], 10);                              // zoom lever
    turn(K, edge, [[20.5, 13], [20.9, 14], [20.5, 15]], 0, Y, 0, undefined, 22); 
  });

  // ---- bolt: turns about the bore, slides back along z; swept handle with its long knob, shroud with the cocking indicator
  const B = K.group(0, 0, 28);
  turn(B, edge, hq ? [[0, -158], [8, -158], [9.4, -156], [9.4, 8]] : [[9.4, -20], [9.4, 8]], 0, 0, 0, undefined, 18);
  turn(B, metal, hq ? [[10, 7], [13, 8], [13, 27], [11.6, 31], [10.6, 38], [8.4, 41], [4.6, 41], [4.6, 37], [0, 37]] : [[12, 7], [11, 40], [0, 40]], 0, 0, 0, undefined, 18);
  B.rod(edge, [[9, -1, 17], [21, -4, 17.5], [34, -10, 19], [43, -16, 20], [47, -19, 20.5]], 3.8);
  turn(B, poly, hq ? [[4.4, -8], [6.4, -6], [8.6, 0], [9.6, 6], [9, 11], [6, 14.6], [0, 16]] : [[0, -8], [9.4, 4], [0, 15]], 50, -21, 21, [0.86, -0.5, 0.06], 14);
  B.fine(() => {
    block(B, edge, 12, 11, 12, 11, -0.5, 17, 2);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * Math.PI; B.box(dark, 1.2, 2.4, 13, Math.cos(a) * 12.8, Math.sin(a) * 12.8, 18, 0).rotation.z = a; }
    B.cylinder(edge, 3, 3, 5, 0, 0, 39, 'z', 12);
  });

  const y = (v) => BORE + v / 1000;
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.838], eject: [0.03, y(10), -0.084], fore: [0, y(-38), -0.325],
    ud: { grip: { y: y(-112), z: 0.007, rx: -0.17, w: 0.032, h: 0.1, d: 0.046 }, magHand: [-0.01, -0.035, 0] },
  };
}
