// M249 (FN M249 SAW): the belt-fed squad automatic. Drawn over the measured side view of the real one, in millimetres:
// 1.06 m long. The long barrel with its slotted flash hider, the front sight ring on its arm, the gas regulator under it, the
// ribbed polymer handguard below the perforated heat shield, the folded bipod legs, the carry handle swung to the right, the
// feed cover with rail and rear sight, the solid stock that dips behind the receiver, and the olive plastic ammunition box,
// which hangs across the gun under the feed.
//
// userData contract: cover = the feed cover (hinged at its front edge, flips up in the reload; the rear sight sits on it),
// belt = the linked rounds between box and tray (hidden while the belt is laid), mag = the ammunition box (leaves down and a
// little left), bolt = the right-hand charging handle (side draw), fore = under the handguard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): swung up to show its left side, belt and box, then pointed away and rolled over to look along the top and right side, and home. Keys: SPIN in twirl.js
const inspect = { dur: 6.65, up: 0.1, back: 0.2, mag: [[0.35, 0], [0.62, 1], [6.15, 1], [6.5, 0]], hand: [
  [0, { at: [0.259, -0.228, -0.451], m: [-0.02, -0.05, -1], u: [0, 1, -0.05], e: [-0.07, -0.01, 1] }],
  [0.08, { at: [0.26, -0.225, -0.455], m: [-0.01, -0.08, -1], u: [-0.01, 1, -0.08], e: [-0.08, 0.02, 1] }],
  [0.18, { at: [0.236, -0.245, -0.461], m: [-0.11, -0.13, -0.99], u: [0.01, 0.99, -0.13], e: [0, 0.06, 1] }],
  [0.28, { at: [0.18, -0.225, -0.46], m: [-0.33, -0.06, -0.94], u: [0.02, 1, -0.07], e: [0.19, -0.02, 0.98] }],
  [0.38, { at: [0.151, -0.203, -0.475], m: [-0.54, 0.03, -0.84], u: [0.07, 1, -0.01], e: [0.4, -0.11, 0.91] }],
  [0.48, { at: [0.13, -0.203, -0.484], m: [-0.64, 0.05, -0.77], u: [0.15, 0.99, -0.06], e: [0.55, -0.1, 0.83] }],
  [0.58, { at: [0.104, -0.222, -0.491], m: [-0.74, -0.02, -0.67], u: [0.09, 0.99, -0.13], e: [0.63, -0.05, 0.77] }],
  [0.68, { at: [0.085, -0.26, -0.487], m: [-0.79, -0.12, -0.61], u: [0, 0.98, -0.19], e: [0.66, 0.03, 0.75] }],
  [0.78, { at: [0.077, -0.272, -0.486], m: [-0.8, -0.15, -0.59], u: [-0.02, 0.98, -0.22], e: [0.67, 0.06, 0.74] }],
  [0.88, { at: [0.08, -0.269, -0.484], m: [-0.79, -0.15, -0.59], u: [-0.03, 0.98, -0.21], e: [0.66, 0.06, 0.75] }],
  [1.15, { at: [0.086, -0.245, -0.487], m: [-0.77, -0.1, -0.63], u: [0.02, 0.98, -0.18], e: [0.65, 0.01, 0.76] }],
  [1.38, { at: [0.091, -0.226, -0.488], m: [-0.75, -0.04, -0.66], u: [0.07, 0.99, -0.13], e: [0.63, -0.04, 0.77] }],
  [1.58, { at: [0.095, -0.221, -0.487], m: [-0.74, -0.03, -0.68], u: [0.07, 0.99, -0.12], e: [0.62, -0.04, 0.78] }],
  [2.01, { at: [0.097, -0.224, -0.487], m: [-0.73, -0.05, -0.68], u: [0.06, 0.99, -0.13], e: [0.62, -0.03, 0.79] }],
  [2.88, { at: [0.093, -0.228, -0.485], m: [-0.74, -0.05, -0.67], u: [0.05, 0.99, -0.13], e: [0.62, -0.03, 0.79] }],
  [3.93, { at: [0.096, -0.223, -0.487], m: [-0.73, -0.05, -0.68], u: [0.06, 0.99, -0.14], e: [0.61, -0.02, 0.79] }],
  [4.08, { at: [0.103, -0.225, -0.485], m: [-0.69, -0.06, -0.72], u: [0.03, 0.99, -0.12], e: [0.57, -0.02, 0.82] }],
  [4.18, { at: [0.119, -0.229, -0.478], m: [-0.6, -0.1, -0.79], u: [-0.01, 0.99, -0.12], e: [0.49, 0.02, 0.87] }],
  [4.28, { at: [0.145, -0.233, -0.473], m: [-0.49, -0.12, -0.87], u: [-0.1, 0.99, -0.08], e: [0.35, 0.01, 0.94] }],
  [4.38, { at: [0.16, -0.234, -0.471], m: [-0.33, -0.09, -0.94], u: [-0.11, 0.99, -0.05], e: [0.2, -0.02, 0.98] }],
  [4.48, { at: [0.199, -0.223, -0.453], m: [-0.18, -0.04, -0.98], u: [-0.26, 0.96, 0.01], e: [0.05, -0.1, 0.99] }],
  [4.58, { at: [0.237, -0.207, -0.457], m: [-0.02, 0, -1], u: [-0.4, 0.91, 0.01], e: [-0.1, -0.18, 0.98] }],
  [4.68, { at: [0.27, -0.176, -0.457], m: [0.15, 0.05, -0.99], u: [-0.61, 0.79, -0.05], e: [-0.24, -0.29, 0.93] }],
  [4.78, { at: [0.285, -0.164, -0.431], m: [0.28, 0.11, -0.95], u: [-0.7, 0.71, -0.12], e: [-0.34, -0.38, 0.86] }],
  [4.88, { at: [0.293, -0.158, -0.421], m: [0.36, 0.14, -0.92], u: [-0.73, 0.66, -0.18], e: [-0.4, -0.42, 0.82] }],
  [4.98, { at: [0.3, -0.154, -0.423], m: [0.41, 0.15, -0.9], u: [-0.77, 0.59, -0.25], e: [-0.43, -0.46, 0.77] }],
  [5.13, { at: [0.3, -0.154, -0.423], m: [0.45, 0.16, -0.88], u: [-0.78, 0.55, -0.3], e: [-0.45, -0.49, 0.75] }],
  [5.48, { at: [0.302, -0.157, -0.421], m: [0.5, 0.18, -0.85], u: [-0.77, 0.54, -0.34], e: [-0.49, -0.52, 0.7] }],
  [5.73, { at: [0.302, -0.16, -0.421], m: [0.5, 0.18, -0.85], u: [-0.77, 0.55, -0.33], e: [-0.49, -0.51, 0.7] }],
  [5.88, { at: [0.302, -0.169, -0.431], m: [0.47, 0.14, -0.87], u: [-0.76, 0.56, -0.33], e: [-0.48, -0.48, 0.74] }],
  [5.98, { at: [0.301, -0.175, -0.433], m: [0.43, 0.12, -0.9], u: [-0.77, 0.57, -0.29], e: [-0.44, -0.45, 0.77] }],
  [6.08, { at: [0.288, -0.166, -0.425], m: [0.33, 0.13, -0.94], u: [-0.66, 0.74, -0.13], e: [-0.39, -0.37, 0.84] }],
  [6.18, { at: [0.257, -0.191, -0.452], m: [0.19, 0.1, -0.98], u: [-0.31, 0.95, 0.04], e: [-0.27, -0.21, 0.94] }],
  [6.28, { at: [0.253, -0.235, -0.457], m: [0.11, -0.03, -0.99], u: [-0.01, 1, -0.03], e: [-0.18, -0.01, 0.98] }],
  [6.38, { at: [0.275, -0.245, -0.46], m: [0.12, -0.09, -0.99], u: [0.03, 1, -0.08], e: [-0.19, 0.04, 0.98] }],
  [6.65, { at: [0.259, -0.228, -0.451], m: [-0.02, -0.05, -1], u: [0, 1, -0.05], e: [-0.07, -0.01, 1] }],
] };
export const view = { pos: [0.2, -0.21, -0.53], inspect };
export const dims = { overall: 1.06, barrel: 0.47 };

const BORE = 0.06;   // m; everything below is in mm from the bore line (y) and the grip (z)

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

// parts drawn upright round (0, 0, 0) and then tilted together: rot = [x, y, z] turns, put down at (x, y, z)
function tilted(kit, x, y, z, rot, fn) {
  const T = kit.group(x, y, z); T.obj.rotation.set(...rot); fn(T); T.obj.updateMatrix();
  for (const m of [...T.obj.children]) { m.applyMatrix4(T.obj.matrix); kit.parent.add(m); }
  kit.parent.remove(T.obj);
}

// outlines [z, y, radius]
const RECEIVER = [[-191.2, -8.6], [83.2, -8.6], [83.2, -74.2], [65.2, -74.2], [-91.4, -73.4], [-94, -66.2, 4], [-191.2, -65.2]];
const END = [[63.5, -1.4, 4], [105.8, -0.5, 6], [107.5, -28.4, 4], [88.7, -90.5, 5], [62.6, -90.5, 4]];
const FRONT = [[-444.2, -19.4, 6], [-435.2, -8.6, 3], [-188.6, -8.6], [-188.6, -50.9], [-401.9, -50.9], [-409.9, -57.1, 6], [-436.1, -57.1, 8], [-444.2, -47.2, 5]];
const FRAME = [[-77.9, -70.7], [75.2, -70.7], [73.4, -90.5, 5], [35.6, -92.7, 12], [15.8, -102.2, 12], [14, -113, 14], [46.4, -184.1, 8], [43.6, -190.3, 6], [-12.2, -196.7, 7], [-18.4, -190.3, 6], [-14, -177.8, 10], [-36.5, -113, 12], [-41, -93.2, 4], [-74.2, -87.8, 4]];
const GUARD = [[-96.8, -68.9, 3], [-74.2, -68.9], [-74.2, -88.7], [-35.6, -88.7], [-35.6, -120.2, 5], [-40.1, -128.7, 8], [-86.9, -125.1, 10], [-96.8, -113.9, 11]];
const GUARD_HOLE = [[-92.7, -92.2, 3], [-39.1, -92.2], [-39.1, -117.9, 4], [-42.8, -124.7, 6], [-84.2, -121.5, 8], [-92.7, -112, 9]];
const TRIGGER = [[-53.6, -86], [-56.2, -104.9, 10], [-64.4, -118.4, 3], [-59.9, -122, 2], [-50, -111.2, 9], [-43.6, -86]];
const GASBLOCK = [[-501.8, 10.3, 4], [-473.9, 11.2, 3], [-472.9, -14.8, 3], [-475.7, -43.6, 5], [-500.9, -43.6, 5]];
const POST = [[-500.9, 6.8], [-499.1, 51.8, 3], [-488.2, 51.8, 3], [-487.8, 41, 5], [-480.2, 28.4, 7], [-478.4, 6.8]];
const COVER = [[-186.8, -8.6], [-184.5, 18.4, 8], [-159.8, 24.3, 5], [19.4, 22.9, 6], [47.2, 14.8, 8], [86.9, 8.6, 7], [89.5, -8.6]];
const WING = [[14, 22.1], [15.8, 28.8, 6], [25.7, 35.1, 9], [47.2, 40.1, 14], [66.2, 40.1, 16], [81.5, 23.9, 18], [87.8, 7.7, 4], [47.2, 14]];
const WING_HOLE = [[41, 30.2, 5], [60.8, 31.5, 8], [61.6, 19.4, 6], [43.6, 17.6, 5]];
const STOCK = [[96, -4, 3], [122, -9, 14], [150, -35, 24], [194, -39, 22], [222, -17, 16], [323, -13, 5], [331, -24, 4], [336, -128, 6], [324, -146, 9], [290, -144, 9], [262, -130, 9], [240, -124, 7], [230, -104, 12], [194, -89, 30], [140, -80, 34], [92, -88, 4]];
const PAD = [[322, -11, 4], [331, -14, 4], [336, -24, 5], [343, -128, 9], [331, -149, 7], [318, -149]];
// outlines [x, y, radius], seen from the front
const SHELL = [[-28, -4, 5], [28, -4, 5], [32.5, -20, 7], [32.5, -58, 15], [20, -73, 9], [-20, -73, 9], [-32.5, -58, 15], [-32.5, -20, 7]];
const SHIELD = [[-20, 24, 11], [20, 24, 11], [26, -9], [-26, -9]];
const BOX = [[-86, 0, 7], [32, 0, 9], [74, -40, 12], [74, -138, 12], [-86, -138, 9]];

const rail = (z0, z1, y0, y1, n) => {   // side view of a picatinny rail
  const pts = [[z0, y0]], p = (z1 - z0) / (n - 0.45);
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p * 0.55; pts.push([a, y1], [b, y1]); if (i < n - 1) pts.push([b, y1 - 2.6], [a + p, y1 - 2.6]); }
  return [...pts, [z1, y0]];
};

// yellow stencil on the back of the ammunition box (first person; a transparent decal)
function marking(kit) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c8b560';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('200 CTG', 6, 34);
    ctx.font = 'bold 22px monospace';
    ctx.fillText('5.56 MM LINKED', 6, 68);
    ctx.fillText('LOT VM-49', 6, 98);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = kit.mesh(new THREE.PlaneGeometry(0.078, 0.039), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.55, depthWrite: false }), -22, -100, 43.6);
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { edge, inset: dark, brass } = P, S = [-1, 1], M = (c, s, k) => hq ? finer(P.M(c, s), k) : P.M(c, s);
  const metal = M('#2b2d30', 'paint', 0.35), poly = M('#27292c', 'polymer', 0.4), worn = M('#3b3e43', 'paint', 0.3);
  const olive = M('#2d3830', 'polymer', 0.45), oliveDark = M('#242c26', 'polymer', 0.45);
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, 3) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, 2, true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  const pin = (z, y, x, r = 4.5) => { K.cylinder(edge, r, r, 2, x, y, z, 'x', 16); K.box(dark, 2.5, r * 0.45, r * 1.3, x, y, z).rotation.x = z + y; };

  // barrel, flash hider with its slots and the two rings behind it
  turn(K, metal, [[8, -668], [8, -640], [9.4, -628], [9.4, -520], [11, -505], [11, -200]], 0, 0, 0, undefined, 18);
  turn(K, metal, hq ? [[4.5, -708], [8.4, -708], [8.8, -725], [11.2, -725], [12, -723.5], [12, -684], [9.6, -682], [9.6, -679], [12.4, -678], [12.4, -673], [10.4, -671], [12.4, -669], [12.4, -664], [8, -662]] : [[0, -725], [12, -725], [12, -664], [0, -664]], 0, 0, 0, undefined, 20);
  K.fine(() => {
    K.cylinder(dark, 8.6, 8.6, 1, 0, 0, -708, 'z', 16);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(dark, 5, 4.4, 26, Math.cos(a) * 9.9, Math.sin(a) * 9.9, -703, 0).rotation.z = a; }
  });

  // gas block on the barrel, the front sight ring on its arm, the regulator
  plate(K, metal, GASBLOCK, 27, 0, 1.5);
  plate(K, metal, POST, 14, 0, 1.5);
  turn(K, metal, hq ? [[7.4, -500], [9.6, -500], [10.8, -499], [10.8, -487], [9.6, -486], [7.4, -486], [7.4, -500]] : [[0, -500], [10.8, -500], [10.8, -486], [0, -486]], 0, 59, 0, undefined, 20);
  turn(K, metal, hq ? [[0, -531], [13.5, -531], [14.5, -530], [14.5, -523], [8.5, -521], [8.5, -502], [13.5, -501], [13.5, -478], [16.5, -477], [16.5, -470], [14.5, -468], [14.5, -464], [16.5, -462], [16.5, -444]] : [[0, -531], [13, -531], [13, -444]], 0, -34, 0, undefined, 16);
  K.fine(() => {
    K.cylinder(edge, 1.3, 1.9, 13, 0, 56, -493, 'y', 8);
    K.box(worn, 17, 3, 11, 0, 36, -492);
    K.cylinder(edge, 3.5, 3.5, 15, 0, 26, -486, 'x', 12);
    K.box(dark, 24, 5, 1, 0, -34, -530.8, 0);
    for (const s of S) { pin(-484, -8, s * 13.5, 3.6); K.box(dark, 1, 6, 16, s * 13.4, -20, -487); }
  });

  // front of the receiver, perforated heat shield, the ribbed handguard
  plate(K, metal, FRONT, 44, 0, 1.5);
  slab(K, metal, SHIELD, 196, -305, 2);
  slab(K, poly, SHELL, 176, -279, 5);
  for (const s of S) for (let i = 0; i < 4; i++) K.box(poly, 7, 8.4, i ? 158 : 176, s * 32.6, -19 - i * 11.4, i ? -277 : -285, 2.6);
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 7; i++) K.cylinder(dark, 4.2, 4.2, 1.6, s * 22.2, 12, -388 + i * 26, 'x', 12).rotation.z += s * -0.19;
      for (let i = 0; i < 3; i++) K.box(dark, 1.4, 2, 146, s * 32, -24.7 - i * 11.4, -277);
      pin(-420, -14, s * 22, 4); pin(-404, -33, s * 22, 4);
    }
    for (let i = 0; i < 9; i++) K.box(worn, 30, 1.8, 7, 0, 24, -392 + i * 21.5);
    for (const z of [-398, -212]) K.box(worn, 45, 3, 5, 0, 21, z);
  });
  // sling bush, barrel latch in front of the cover
  turn(K, worn, hq ? [[7, -26], [11, -26], [13, -24], [13, 24], [11, 26], [7, 26]] : [[0, -24], [13, -24], [13, 24], [0, 24]], 0, -62, -381, [1, 0, 0], 18);
  if (hq) K.cylinder(dark, 7.4, 7.4, 50, 0, -62, -381, 'x', 12);
  K.box(metal, 40, 20, 34, 0, 10, -203, 3);
  K.fine(() => { K.box(worn, 8, 14, 26, -24, 12, -203); K.cylinder(edge, 5, 5, 6, -28, 8, -196, 'x', 14); });

  // folded bipod: the yoke under the regulator, the legs along the handguard, their feet
  K.box(metal, 34, 36, 24, 0, -58, -452, 3);
  for (const s of S) {
    K.box(metal, 11, 9, 226, s * 11, -78, -334);
    K.fine(() => { K.box(worn, 13, 11, 28, s * 11, -78, -436); K.box(dark, 5, 1, 120, s * 11, -82.8, -330); K.box(worn, 15, 8, 20, s * 12, -81, -220); });
  }
  K.fine(() => K.cylinder(edge, 5, 5, 38, 0, -64, -452, 'x', 14));

  // carry handle on the barrel, swung over to the right
  tilted(K, 4, 18, -252, [0, 0, -1.02], (T) => {
    if (hq) T.box(metal, 9, 16, 24, 0, 8, 0);
    T.rod(metal, [[0, 10, 0], [0, 32, -3], [0, 46, -8], [0, 50, -22]], 4);
    turn(T, poly, hq ? [[0, -112], [8, -112], [10, -110], [10.4, -104], [8.8, -96], [10.2, -86], [8.8, -76], [10.2, -66], [8.8, -56], [10.2, -46], [8.8, -36], [10, -28], [9, -20], [0, -20]] : [[0, -112], [10, -112], [10, -18], [0, -18]], 0, 50, 0, undefined, 12);
  });

  // receiver: the body with its two ledges, the square end plate, trigger group and grip
  plate(K, metal, RECEIVER, 54, 0, 1.5);
  plate(K, metal, END, 62, 0, 2.5);
  for (const s of S) {
    K.box(worn, 6, 8, 250, s * 28, -20, -62, 2);
    if (hq) { K.box(metal, 7, 13, 150, s * 27.6, -34, -14, 0); K.box(metal, 5, 16, 226, s * 27.4, -55, -52, 0); }
  }
  plate(K, poly, FRAME, 35, 0, 3.9);
  plate(K, metal, GUARD, 12, 0, 1.4, [GUARD_HOLE]);
  if (hq) plate(K, edge, TRIGGER, 7, 0, 1.4);
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 11; i++) K.box(dark, 1.2, 1.6, 31 + i * 1.4, s * 17.5, -119 - i * 6, -10 + i * 2.7).rotation.x = -0.1;
      for (const [z, y] of [[-70, -36], [44, -55], [76, -14], [66, -80]]) pin(z, y, s * 31, 4);
      pin(-32, -79, s * 17.6, 3.4); pin(58, -79, s * 17.6, 3.4);
      K.box(dark, 1.2, 2.4, 240, s * 27.2, -26.2, -62);
    }
    K.cylinder(edge, 5, 5, 42, 0, -84, -20, 'x', 14);                                                       // cross-bolt safety
    K.cylinder(edge, 6, 6, 14, 0, -81, -88, 'x', 14); K.cylinder(dark, 3, 3, 14.6, 0, -81, -88, 'x', 10);
    K.box(dark, 1.4, 6, 92, 27.2, -13, -34); K.box(dark, 1.6, 15, 54, 27.4, -45, -112);                         // charging slot, ejection port on the right
    K.torus(edge, 6, 1.6, 0, -6, 112, 6, 14).rotation.y = Math.PI / 2;                                         // sling loop
  });

  // stock: solid, dips behind the receiver and hooks down to the toe; rubber pad
  plate(K, poly, STOCK, 36, 0, hq ? 6 : 0);
  if (hq) plate(K, metal, PAD, 41, 0, 1.5);
  K.fine(() => {
    for (const s of S) {
      plate(K, poly, [[238, -34, 8], [312, -31, 6], [315, -112, 8], [262, -108, 10], [240, -84, 14]], 3, s * 17.6, 1.2);
      pin(112, -44, s * 18, 4.4); pin(300, -44, s * 19.2, 3.6);
      K.box(dark, 1, 3, 26, s * 19.2, -98, 292);
    }
    for (let i = 0; i < 8; i++) { const y = -32 - i * 13; K.box(worn, 32, 2.4, 1.6, 0, y, 335.8 + (-24 - y) * 0.066); }
    K.box(worn, 23, 3, 60, 0, -14.6, 272).rotation.x = -0.04;                                                                    // folded shoulder rest
  });

  // feed tray under the cover, lip and rounds' way on the left, the well for the box
  K.fine(() => {
    K.box(edge, 50, 3, 88, 0, -8.4, -138); K.box(dark, 51, 3, 26, 0, -7.6, -152); K.box(dark, 51, 3, 13, 0, -7.6, -116); K.box(worn, 51, 3, 3, 0, -7.2, -128);
    K.box(dark, 19, 3, 146, 0, -8.6, -14); K.box(edge, 12, 5, 34, 0, -8, -60);
  });
  K.box(worn, 16, 4, 76, -34, -13, -139).rotation.z = 0.3;
  K.box(metal, 52, 16, 62, 0, -69, -139);

  // feed cover (origin = the hinge at its front edge): the stamped lid, rail, rear sight between two wings, latch
  const Cv = K.group(0, -8, -187, { abs: true });
  plate(Cv, metal, COVER, 54, 0, 3);
  Cv.box(metal, 26, 5, 150, 0, 26, -78);
  if (hq) Cv.profile(worn, rail(-154, -6, 26, 37, 14), 21, 0, 0); else Cv.box(worn, 21, 10, 146, 0, 32, -80);
  if (hq) for (const s of S) plate(Cv, metal, WING, 4, s * 14, 1, [WING_HOLE]); else plate(Cv, metal, WING, 30, 0, 0);
  for (const s of S) Cv.cylinder(edge, 8, 8, 7, s * 20, 25, 62, 'x', 16);
  Cv.fine(() => {
    Cv.box(metal, 25, 9, 52, 0, 19, 50, 0).rotation.x = 0.12;
    Cv.box(worn, 17, 17, 6, 0, 29, 54);
    turn(Cv, metal, [[2.6, -5], [7, -5], [7, 5], [2.6, 5], [2.6, -5]], 0, 35, 54, undefined, 16);              // peep
    Cv.cylinder(edge, 4.5, 4.5, 58, 0, -3, -181, 'x', 12);                                                    // hinge pin
    for (const s of S) {
      Cv.cylinder(dark, 4.6, 4.6, 7.6, s * 20, 25, 62, 'x', 6);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; Cv.box(dark, 7.4, 1.4, 1.8, s * 20, 25 + Math.sin(a) * 7.4, 62 + Math.cos(a) * 7.4).rotation.x = -a; }
      plate(Cv, worn, [[-150, 4, 3], [-96, 8, 3], [6, 8, 3], [16, 0, 3], [-60, -3, 3], [-150, -3, 3]], 3, s * 26.8, 1);   // stamped rib
      Cv.box(dark, 1.4, 4, 40, s * 27.8, 1.5, -116);
      Cv.cylinder(edge, 4, 4, 2, s * 27.2, 3, 30, 'x', 12); Cv.cylinder(edge, 3.4, 3.4, 2, s * 27.2, 15, -140, 'x', 12);
      Cv.box(worn, 8, 10, 14, s * 28, -6, 78, 1.5);                                                               // latch buttons
      Cv.box(worn, 2.6, 2, 60, s * 17, 21, 14).rotation.x = 0.03;
    }
    Cv.box(worn, 40, 3, 74, 0, -7.4, -126); Cv.box(edge, 30, 3, 9, -2, -8.4, -146); Cv.box(edge, 30, 3, 9, -2, -8.4, -112);   // feed pawls and the cam rail underneath
    Cv.box(worn, 9, 3, 128, 6, -7.6, -18).rotation.y = 0.05; Cv.box(dark, 3, 3.4, 124, 6, -7.6, -18).rotation.y = 0.05;
  });

  // charging handle on the right (animated bolt), origin at the knob
  const B = K.group(42, -12, -66);
  B.box(edge, 18, 7, 12, -8, 0, 0);
  turn(B, worn, [[0, -9], [6, -9], [8, -7], [7, 1], [8.4, 7], [7, 9], [0, 9]], 1, -5, 0, [0.25, -1, 0], 14);

  // ammunition box (origin = its top centre): body, lid seam, raised panels, latch, stencil
  const Mg = K.group(0, -75, -139);
  slab(Mg, olive, BOX, 82, 0, 5);
  Mg.box(oliveDark, 46, 12, 56, 0, 1, 0);
  Mg.fine(() => {
    slab(Mg, oliveDark, [[-87, -13, 2], [47, -13], [51, -17], [-87, -17, 2]], 83, 0, 1);                          // lid seam
    slab(Mg, oliveDark, [[-86.8, -128], [74.8, -128], [74.8, -138.6, 11], [-86.8, -138.6, 8]], 83.4, 0, 1.5);       // foot rim
    slab(Mg, olive, [[-76, -26, 9], [40, -26, 9], [62, -48, 9], [62, -118, 9], [-76, -118, 9]], 85.4, 0, 1.4);      // raised panels front and back
    for (let i = 0; i < 3; i++) Mg.box(oliveDark, 1.6, 84, 5, -86, -72, -18 + i * 18);                            // ribs on the left end
    Mg.box(oliveDark, 10, 11, 5, -70, -12, 42); Mg.box(dark, 6, 2, 6, -70, -14, 42.4);                        // lid latch
    Mg.box(oliveDark, 26, 5, 5, -10, -12, 42);
    Mg.box(dark, 34, 2, 60, -44, 0.2, 0);                                                                     // the belt's slot
    for (const x of [-66, 52]) for (const y of [-34 - (x > 0 ? 14 : 0), -110]) Mg.cylinder(oliveDark, 3, 3, 87, x, y, 0, 'z', 10);
    marking(Mg);
  });

  // linked rounds climbing out of the box and over the lip
  const Bt = K.group(-44, -42, -139);
  const copper = P.M('#a8683c', 'brass'), path = [[-2, -30, 1.4], [-3, -20, 1.6], [-3, -10, 1.65], [-3, 0, 1.6], [-2, 10, 1.5], [0, 20, 1.2], [4, 29, 0.8], [12, 34, 0.35]], step = hq ? 1 : 3;
  for (let i = 0; i < path.length; i += step) {
    const [x, y, a] = path[i];
    if (hq) {
      turn(Bt, brass, [[0, -24], [4.6, -24], [4.6, -22], [4, -21], [4.7, -20], [4.7, 14], [3, 19], [3, 21]], x, y, 0, [0, 0, -1], 8);
      turn(Bt, copper, [[0.4, -34], [1.9, -29], [2.8, -24], [2.8, -19]], x, y, 0, undefined, 8);
    } else Bt.box(brass, 9, 9, 50, x, y, -2);
    Bt.box(worn, 11.5, 10.6, 13, x, y, 2).rotation.z = a;
  }

  const y = (v) => BORE + v / 1000, dl = Math.hypot(0.25, 1);
  return {
    mag: Mg.obj, bolt: B.obj, cover: Cv.obj, belt: Bt.obj,
    muzzle: [0, BORE, -0.7255], eject: [0.034, y(-45), -0.112], fore: [0, y(-84), -0.285],
    ud: { grip: { y: y(-137), z: 0.004, rx: -0.34, w: 0.035, h: 0.1, d: 0.052 }, magDir: [-0.25 / dl, -1 / dl, 0], magHand: [-0.08, -0.075, 0.0] },
  };
}
