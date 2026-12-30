// Negev (IWI Negev, the short-barrelled one): the belt-fed light machine gun. Drawn over the measured side view of the real
// one, in millimetres: 0.89 m long. Stepped metal receiver with its square end plate, the ribbed handguard round the gas tube,
// the tall two-eared front sight tower, the bipod claw without its legs, the barrel's carry handle on top and the loose side
// handle hanging to the left front, the feed cover with rail and rear sight, the skeleton folding stock and the soft
// camouflaged belt drum, which hangs across the gun under the feed.
//
// userData contract: cover = the feed cover (hinged at its front edge, flips up in the reload; the rear sight sits on it),
// belt = the linked rounds between drum and tray (hidden while the belt is laid), mag = the belt drum (leaves down and a
// little left), bolt = the right-hand charging handle (side draw), fore, sidePost = the side handle, held by the left hand; grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): swung up to show its left side, belt and box, rolled over to look along the right one, and home. Keys: SPIN in twirl.js
const inspect = { dur: 6.5, up: 0.1, back: 0.2, hand: [
  [0, { at: [0.258, -0.211, -0.454], m: [-0.02, -0.05, -1], u: [0, 1, -0.05], e: [-0.07, 0.01, 1] }],
  [0.08, { at: [0.229, -0.244, -0.447], m: [-0.06, -0.08, -1], u: [0.11, 0.99, -0.08], e: [-0.02, 0.06, 1] }],
  [0.18, { at: [0.199, -0.239, -0.446], m: [-0.25, -0.06, -0.97], u: [0.09, 0.99, -0.09], e: [0.14, 0.02, 0.99] }],
  [0.28, { at: [0.174, -0.207, -0.435], m: [-0.43, 0.07, -0.9], u: [0.14, 0.99, 0.01], e: [0.31, -0.12, 0.94] }],
  [0.38, { at: [0.167, -0.197, -0.448], m: [-0.57, 0.1, -0.82], u: [0.09, 0.99, 0.06], e: [0.43, -0.17, 0.89] }],
  [0.48, { at: [0.155, -0.199, -0.454], m: [-0.68, 0.07, -0.73], u: [0.07, 1, 0.03], e: [0.57, -0.14, 0.81] }],
  [0.58, { at: [0.134, -0.227, -0.477], m: [-0.76, 0.02, -0.65], u: [0.05, 1, -0.03], e: [0.63, -0.1, 0.77] }],
  [0.68, { at: [0.12, -0.257, -0.487], m: [-0.8, -0.04, -0.6], u: [0.03, 0.99, -0.11], e: [0.66, -0.03, 0.75] }],
  [0.78, { at: [0.108, -0.263, -0.486], m: [-0.82, -0.07, -0.57], u: [0.03, 0.99, -0.15], e: [0.69, 0, 0.73] }],
  [0.88, { at: [0.109, -0.261, -0.488], m: [-0.84, -0.07, -0.54], u: [0.02, 0.99, -0.15], e: [0.7, -0.01, 0.71] }],
  [1.08, { at: [0.113, -0.24, -0.482], m: [-0.82, -0.05, -0.57], u: [0.03, 0.99, -0.12], e: [0.69, -0.03, 0.73] }],
  [1.38, { at: [0.122, -0.222, -0.476], m: [-0.79, -0.02, -0.62], u: [0.05, 0.99, -0.1], e: [0.66, -0.05, 0.75] }],
  [2.18, { at: [0.124, -0.217, -0.472], m: [-0.77, -0.01, -0.64], u: [0.05, 1, -0.08], e: [0.64, -0.06, 0.77] }],
  [3.18, { at: [0.122, -0.218, -0.473], m: [-0.77, -0.01, -0.64], u: [0.05, 1, -0.08], e: [0.64, -0.06, 0.77] }],
  [3.88, { at: [0.124, -0.217, -0.476], m: [-0.77, 0, -0.64], u: [0.05, 1, -0.07], e: [0.64, -0.07, 0.77] }],
  [3.98, { at: [0.133, -0.226, -0.479], m: [-0.76, -0.04, -0.64], u: [0.04, 0.99, -0.11], e: [0.64, -0.03, 0.77] }],
  [4.08, { at: [0.148, -0.239, -0.478], m: [-0.67, -0.12, -0.73], u: [-0.13, 0.99, -0.04], e: [0.51, 0, 0.86] }],
  [4.18, { at: [0.181, -0.224, -0.462], m: [-0.53, -0.07, -0.85], u: [-0.41, 0.89, 0.18], e: [0.37, -0.15, 0.92] }],
  [4.28, { at: [0.215, -0.147, -0.461], m: [-0.42, 0.02, -0.91], u: [-0.84, 0.36, 0.4], e: [0.36, -0.42, 0.83] }],
  [4.38, { at: [0.184, -0.17, -0.443], m: [-0.26, 0.28, -0.92], u: [-0.96, -0.02, 0.27], e: [0.34, -0.61, 0.72] }],
  [4.48, { at: [0.193, -0.167, -0.456], m: [-0.24, 0.32, -0.92], u: [-0.97, -0.12, 0.21], e: [0.36, -0.64, 0.68] }],
  [4.58, { at: [0.202, -0.168, -0.461], m: [-0.23, 0.33, -0.91], u: [-0.97, -0.11, 0.21], e: [0.35, -0.65, 0.68] }],
  [4.68, { at: [0.211, -0.167, -0.464], m: [-0.23, 0.34, -0.91], u: [-0.97, -0.1, 0.2], e: [0.34, -0.65, 0.68] }],
  [4.88, { at: [0.214, -0.165, -0.465], m: [-0.22, 0.34, -0.91], u: [-0.97, -0.11, 0.19], e: [0.34, -0.66, 0.68] }],
  [5.08, { at: [0.219, -0.157, -0.46], m: [-0.22, 0.35, -0.91], u: [-0.97, -0.12, 0.19], e: [0.34, -0.66, 0.67] }],
  [5.28, { at: [0.218, -0.159, -0.458], m: [-0.22, 0.34, -0.91], u: [-0.97, -0.11, 0.19], e: [0.33, -0.65, 0.68] }],
  [5.48, { at: [0.207, -0.172, -0.463], m: [-0.23, 0.32, -0.92], u: [-0.97, -0.1, 0.21], e: [0.34, -0.64, 0.69] }],
  [5.58, { at: [0.205, -0.179, -0.463], m: [-0.24, 0.32, -0.92], u: [-0.97, -0.06, 0.24], e: [0.33, -0.64, 0.7] }],
  [5.68, { at: [0.202, -0.182, -0.462], m: [-0.25, 0.3, -0.92], u: [-0.96, 0.07, 0.28], e: [0.3, -0.61, 0.73] }],
  [5.78, { at: [0.233, -0.152, -0.46], m: [-0.35, 0.18, -0.92], u: [-0.85, 0.36, 0.4], e: [0.32, -0.49, 0.81] }],
  [5.88, { at: [0.222, -0.204, -0.46], m: [-0.39, 0.09, -0.92], u: [-0.63, 0.7, 0.33], e: [0.26, -0.36, 0.9] }],
  [5.98, { at: [0.211, -0.251, -0.452], m: [-0.44, 0.02, -0.9], u: [-0.27, 0.95, 0.15], e: [0.26, -0.19, 0.95] }],
  [6.08, { at: [0.215, -0.286, -0.455], m: [-0.34, -0.05, -0.94], u: [-0.11, 0.99, -0.01], e: [0.18, -0.06, 0.98] }],
  [6.18, { at: [0.238, -0.286, -0.456], m: [-0.13, -0.06, -0.99], u: [-0.04, 1, -0.06], e: [0.02, 0, 1] }],
  [6.5, { at: [0.258, -0.211, -0.454], m: [-0.02, -0.05, -1], u: [0, 1, -0.05], e: [-0.07, 0.01, 1] }],
] };
export const view = { pos: [0.2, -0.2, -0.53], inspect };
export const dims = { overall: 0.89, barrel: 0.36 };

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
const FRAME = [[-104.1, -47.6], [63.8, -47.6], [50, -64.3, 8], [20.4, -77.7, 16], [13.9, -94.8, 18], [31.5, -153.1, 6], [28.7, -166.1, 6], [-11.1, -167.5, 7], [-15.7, -160.5, 4], [-9.3, -144.8, 8], [-27.8, -104.1, 10], [-38.9, -93.9, 6], [-45.3, -70.8, 3], [-104.1, -68, 3]];
const HOUSING = [[-134.2, -46.7], [61.1, -46.7], [59.2, -57.8, 4], [46.3, -64.3, 5], [-50.9, -67.5, 3], [-104.1, -66.2, 3], [-110.1, -55, 3], [-134.2, -55]];
const GUARD = [[-95.3, -65.2], [-91.6, -90.2, 14], [-73.1, -102.7, 14], [-48.1, -102.7, 10], [-34.2, -93.9, 6], [-34.2, -65.2]];
const GUARD_HOLE = [[-90.7, -68.9], [-87, -88.8, 12], [-71.2, -98.5, 11], [-49, -98.5, 8], [-38.9, -91.1, 5], [-41.6, -68.9]];
const TRIGGER = [[-52.7, -65.2], [-47.2, -77.7, 8], [-48.1, -91.1, 7], [-51.8, -97.6, 2], [-45.3, -95.8, 4], [-41.6, -80, 8], [-42.6, -65.2]];
const LATCH = [[-290.5, -6.9], [-285.9, 10.6, 8], [-245.2, 14.8, 4], [-173, 19.9], [-173, -8.3]];
const TOWER = [[-392.7, -15.3], [-391.4, 14.8, 4], [-355.3, 21.7, 3], [-355.3, -15.3]];
const EAR = [[-390, 7.9], [-380.3, 48.6, 3], [-367.3, 49.5, 3], [-362.7, 25.4, 8], [-355.3, 19, 3], [-355.3, 7.9]];
const CLAW = [[-404, -40], [-430, -40, 9], [-441, -54, 11], [-440, -74, 4], [-432, -84, 2], [-428, -74, 2], [-430, -62, 6], [-422, -53, 6], [-404, -54]];
const BLOCK = [[-411.7, -39.3, 6], [-378.4, -33.8], [-376.6, -70.8, 10], [-385.8, -76.3, 5], [-404.3, -76.3, 6], [-411.7, -66.2, 6]];
const STOCK = [[114.7, -6, 3], [128.6, -4.2, 4], [310.9, -6, 9], [317.3, -15.3, 8], [306.2, -110.6, 10], [298.8, -118.4, 7], [280.3, -118.4, 13], [265.5, -105.9, 12], [198.9, -57.8, 30], [176.7, -47.6, 20], [114.7, -47.6, 3], [114.7, -32.8, 3], [137.9, -32.8, 3], [137.9, -24.5, 3], [114.7, -24.5, 3]];
const STOCK_HOLE = [[210, -25.9, 15], [280.3, -26.4, 5], [267.4, -94.8, 7], [212.8, -58.8, 17]];
const PAD = [[310.9, -6.5, 5], [322.9, -11.6, 8], [322.9, -19.9, 5], [308.1, -113.3, 6], [300.7, -118.9, 3], [294.2, -118.9]];
const SIGHT = [[165, 1], [165, 24, 3], [174, 31, 3], [222, 34, 5], [236, 43, 2], [247, 36, 4], [250, 1]];
const BAG = [[-84, 0, 66], [86, 0, 62], [88, -138, 34], [-88, -138, 26]];   // the drum seen from the front: [x, y, radius]

const rail = (z0, z1, y0, y1, n) => {   // side view of a picatinny rail
  const pts = [[z0, y0]], p = (z1 - z0) / (n - 0.45);
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p * 0.55; pts.push([a, y1], [b, y1]); if (i < n - 1) pts.push([b, y1 - 2.6], [a + p, y1 - 2.6]); }
  return [...pts, [z1, y0]];
};

// woodland camouflage of the drum (first person; one tile is about 19 cm)
let camoMat;
function camo() {
  if (camoMat) return camoMat;
  let map = null;
  try {
    const canvas = document.createElement('canvas'), N = canvas.width = canvas.height = 256, ctx = canvas.getContext('2d');
    ctx.fillStyle = '#49524a'; ctx.fillRect(0, 0, N, N);
    let seed = 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const [colour, count, size] of [['#46453b', 2, 62], ['#30342d', 3, 56], ['#4d564a', 3, 40]]) {
      ctx.fillStyle = colour;
      for (let i = 0; i < count; i++) {
        const cx = rnd() * N, cy = rnd() * N, lean = rnd() * 3.1, blob = [];
        for (let j = 0; j < 9; j++) { const a = j / 9 * 6.283, r = size * (0.55 + rnd() * 0.75), u = Math.cos(a) * r * 1.6, v = Math.sin(a) * r * 0.75; blob.push([u * Math.cos(lean) - v * Math.sin(lean), u * Math.sin(lean) + v * Math.cos(lean)]); }
        for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
          ctx.beginPath();
          blob.forEach((p, j) => { const q = blob[(j + 1) % 9], mx = cx + ox + (p[0] + q[0]) / 2, my = cy + oy + (p[1] + q[1]) / 2; if (!j) { const l = blob[8]; ctx.moveTo(cx + ox + (l[0] + p[0]) / 2, cy + oy + (l[1] + p[1]) / 2); } ctx.quadraticCurveTo(cx + ox + p[0], cy + oy + p[1], mx, my); });
          ctx.fill();
        }
      }
    }
    map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(5.2, 5.2); map.colorSpace = THREE.SRGBColorSpace;
  } catch { map = null; }
  const o = { color: map ? '#ffffff' : '#5d6a52', roughness: 0.93, metalness: 0 };
  if (map) o.map = map;
  return camoMat = new THREE.MeshStandardMaterial(o);
}

// the soft drum: its outline shrinks towards the front and back faces along a round shoulder, so the cloth bulges
function pillow(kit, surface, outline, cy, depth, z) {
  const ring = soft(outline, 0, kit.hq ? 5 : 1), n = ring.length, steps = kit.hq ? [0.6, 0.88, 0.97, 1] : [0.8, 1], pow = 4.2;
  const geo = kit.geo(`pillow${depth}:${outline.join(';')}`, () => {
    const pos = [], idx = [], rows = [];
    for (const s of steps) rows.push([s, -depth / 2 * Math.pow(1 - Math.pow(s * 0.985, pow), 1 / pow)]);
    for (const [s, d] of [...rows].reverse()) rows.push([s, -d]);
    pos.push(0, cy, -depth / 2);
    for (const [s, d] of rows) for (const [x, y] of ring) pos.push(x * s, cy + (y - cy) * s, d);
    pos.push(0, cy, depth / 2);
    const last = pos.length / 3 - 1;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      idx.push(0, 1 + j, 1 + k);
      for (let i = 0; i + 1 < rows.length; i++) { const a = 1 + i * n, b = a + n; idx.push(a + j, b + j, b + k, a + j, b + k, a + k); }
      idx.push(last, last - n + k, last - n + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.scale(kit.k, kit.k, kit.k); g.computeVertexNormals();
    return boxUV(g);
  });
  return kit.mesh(geo, surface, 0, 0, z);
}
// the outline again as a cord (piping) or drawn in towards the middle by s
const inset = (pts, cy, s) => pts.map(([x, y, r]) => [x * s, cy + (y - cy) * s, r * s]);
function cord(kit, surface, pts, z, r) {
  const curve = new THREE.CatmullRomCurve3(soft(pts, 0, 4).map(([x, y]) => new THREE.Vector3(x * kit.k, y * kit.k, z * kit.k)), true, 'centripetal');
  return kit.mesh(boxUV(new THREE.TubeGeometry(curve, 24, r * kit.k, 3, true)), surface);
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { edge, inset: dark, brass } = P, S = [-1, 1], M = (c, s, k) => hq ? finer(P.M(c, s), k) : P.M(c, s);
  const metal = M('#2c2e31', 'paint', 0.35), poly = M('#2a2c2f', 'polymer', 0.4), worn = M('#3b3e43', 'paint', 0.3);
  const cloth = hq ? camo() : P.M('#3b433a', 'cloth'), web = P.M('#3e483d', 'cloth');
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, 3) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, 2, true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  const pin = (z, y, x, r = 4.5) => { K.cylinder(edge, r, r, 2, x, y, z, 'x', 16); K.box(dark, 2.5, r * 0.45, r * 1.3, x, y, z).rotation.x = z + y; };

  // receiver: the core, two long ledges on each side, the square end plate
  K.box(metal, 54, 49, 248, 0, -24.5, -63, 3);
  for (const s of S) {
    if (hq) K.box(metal, 5.5, 7, 138, s * 24, 2.4, -10, 1.5);
    K.box(worn, 5, 10, 146, s * 27.5, -16, -12, 2);
    if (hq) K.box(metal, 6, 17, 146, s * 27.5, -36, -12, 2.4);
  }
  slab(K, metal, [[-31, 5, 6], [31, 5, 6], [31, -52, 8], [-31, -52, 8]], 31, 73, 3);
  plate(K, metal, HOUSING, 46, 0, 1.5);
  // feed box with the belt opening on the left, the well under it
  K.box(metal, 64, 22, 92, 0, -13, -128, 2.5);
  if (hq) plate(K, worn, [[-172, 1, 3], [-84, 1, 3], [-84, -27, 3], [-172, -27, 3]], 5, -34, 1.4, [[[-162, -5, 2], [-94, -5, 2], [-94, -20, 2], [-162, -20, 2]]]);
  if (hq) K.box(dark, 3, 17, 70, -31.6, -12.5, -128);
  K.box(metal, 58, 34, 67, 0, -62, -141, 3);
  K.profile(metal, [[-171, -28], [-98, -28], [-108, -52], [-162, -52]], 67, 0, 2);

  // barrel, flash hider
  turn(K, metal, [[9.6, -420], [9.6, -180]], 0, 0, 0, undefined, 18);
  turn(K, metal, [[8.4, -505], [8.4, -470], [9.6, -462], [9.6, -420]], 0, 0, 0, undefined, 18);
  turn(K, metal, hq ? [[4, -552], [8.6, -552], [9, -565], [12, -565], [13, -563.5], [13, -556], [11.2, -553], [11.2, -520], [13, -517], [13, -505], [11.5, -503], [8, -503]] : [[0, -565], [12.5, -565], [12.5, -503], [0, -503]], 0, 0, 0, undefined, 20);
  if (hq) K.cylinder(dark, 8.6, 8.6, 1, 0, 0, -552, 'z', 18);
  K.fine(() => {
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.1 + i * 0.4); K.box(dark, 4.6, 5, 28, Math.cos(a) * 9.3, Math.sin(a) * 9.3, -537, 0).rotation.z = a; }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(worn, 3, 11, 10, Math.cos(a) * 12, Math.sin(a) * 12, -511, 0).rotation.z = a; }
  });

  // front sight tower: base round the barrel, two ears with the post between them, the drum on its left
  plate(K, metal, TOWER, 38, 0, 1.5);
  for (const s of S) plate(K, metal, EAR, 8, s * 11.5, 1.4);
  if (hq) K.cylinder(edge, 1.6, 2.4, 26, 0, 30, -375, 'y', 10);
  K.fine(() => {
    K.box(metal, 16, 5, 20, 0, 17, -372);
    turn(K, edge, [[0, -5], [5.5, -5], [6.5, -4], [6.5, 1]], -15.5, 13, -371, [1, 0, 0], 16);
    for (const s of S) { K.box(dark, 1, 13, 3, s * 15.7, 30, -374, 0); pin(-383, -4, s * 19, 3); }
  });

  // front housing with the gas plug, handguard with its ribs
  slab(K, metal, [[-26, 4, 5], [26, 4, 5], [26, -46, 9], [-26, -46, 9]], 56, -353, 2);
  if (hq) slab(K, worn, [[-28.5, 5, 6], [28.5, 5, 6], [28.5, -49, 10], [-28.5, -49, 10]], 6, -327, 1.5);
  slab(K, poly, [[-30, 1, 6], [30, 1, 6], [31, -54, 12], [-31, -54, 12]], 140, -256, 3);
  if (hq) slab(K, poly, [[-32.5, -37, 3], [32.5, -37, 3], [31, -57, 15], [-31, -57, 15]], 128, -254, 4);
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 7; i++) K.box(dark, 1.2, 1.7, 112 - i, s * 30.4, -9 - i * 3.9, -252, 0);
      pin(-338, -12, s * 26, 3.6); pin(-196, -8, s * 30.2, 3.4);
      K.box(dark, 1.4, 5, 22, s * 26, -30, -352, 0);
    }
    for (let i = 0; i < 8; i++) K.box(dark, 34, 1, 4, 0, -57, -306 + i * 14.5, 0);
  });
  turn(K, worn, hq ? [[0, -424], [6, -424], [7.5, -422], [7.5, -412], [5, -410], [5, -396], [9.5, -394], [9.5, -380]] : [[0, -424], [7, -424], [7, -380]], 0, -32, 0, undefined, 18);
  K.fine(() => {   // regulator lever on the left
    turn(K, edge, [[0, 0], [3, 0], [3, 24], [0, 24]], -9, -30, -389, [-1, 0.02, 0.05], 10); turn(K, edge, [[0, -3], [3, -3], [3, 50], [0, 50]], -31.5, -29.5, -387, [-0.03, -0.24, 1], 10);
    K.cylinder(edge, 5, 5, 5, -31, -42, -338, 'x', 14);
  });

  // bipod mount: the block with its cross bolt and the open claw in front; the round lugs behind it
  plate(K, metal, BLOCK, 34, 0, 1.5);
  for (const s of hq ? S : [0]) plate(K, metal, CLAW, hq ? 8 : 30, s * 13, 1);
  if (hq) K.box(metal, 30, 12, 14, 0, -47, -414, 0);
  if (hq) K.cylinder(edge, 8, 8, 38, 0, -62, -396, 'x', 18);
  K.cylinder(metal, 7.5, 7.5, 44, 0, -56, -343, 'x', 16);
  K.fine(() => {
    K.cylinder(dark, 4, 4, 38.6, 0, -62, -396, 'x', 6);
    K.cylinder(edge, 4.5, 4.5, 45, 0, -56, -343, 'x', 12);
    K.box(metal, 20, 12, 26, -6, -52, -348);
    K.cylinder(worn, 6.5, 6.5, 36, 0, -58, -322, 'x', 10);
  });

  // the loose side handle: hangs from the front lug down to the left and back
  const hx = -60, hy = -84, hz = 58, hl = Math.hypot(hx, hy, hz), hd = [hx / hl, hy / hl, hz / hl], at = (t) => [-14 + hd[0] * t, -58 + hd[1] * t, -347 + hd[2] * t];
  turn(K, worn, hq ? [[0, -4], [9, -4], [9, 11], [17, 12], [18.4, 15], [18.4, 19], [14.6, 24], [13.4, 34], [15, 50], [17.6, 72], [17, 88], [14.6, 106], [15, 116], [19.4, 126], [19.4, 131], [18, 132.5], [12, 132.5], [11, 116], [0, 116]]
    : [[0, -4], [13, 12], [17, 72], [14, 108], [19, 132], [0, 132]], ...at(0), hd, 16);

  // barrel latch in front of the cover, the carry handle folded along the barrel
  plate(K, metal, LATCH, 48, 0, 3);
  if (hq) K.box(worn, 14, 18, 24, -20, 2, -212);
  const HANDLE = [[-52, 11, 5], [52, 11, 6], [54, -5, 4], [44, -8, 3], [34, -4, 4], [22, -8, 4], [10, -4, 4], [-2, -8, 4], [-14, -4, 4], [-26, -8, 4], [-38, -4, 4], [-50, -8, 4], [-56, -2, 3]];
  tilted(K, 13, 27, -286, [0.1, 0.1, -0.2], (T) => {
    plate(T, metal, hq ? HANDLE : [[-54, 8], [54, 8], [54, -6], [-54, -6]], 15, 0, 1.5);
    T.fine(() => { T.box(worn, 8, 1.6, 84, 0, 10.8, 0); });
  });
  K.rod(metal, [[13, 24, -248], [12, 20, -236], [6, 12, -228], [0, 6, -226]], 4.5);

  // trigger group and grip
  plate(K, poly, FRAME, 34, 0, 3.9);
  plate(K, metal, GUARD, 11, 0, 1.5, [GUARD_HOLE]);
  if (hq) plate(K, edge, TRIGGER, 7, 0, 1.5);
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 8; i++) K.box(dark, 1.2, 1.8, 27, s * 17, -103 - i * 6.6, -7 + i * 2.5, 0).rotation.x = -0.28;
      pin(-4, -88, s * 17.2, 3.4);
      for (const z of [-92, -20, 44]) pin(z, -60, s * 23.4, 3.6);
      pin(-46, -7, s * 27, 3.4); pin(66, -9, s * 31, 4); pin(80, -40, s * 31, 4);
      K.box(dark, 1.4, 2.2, 140, s * 29.6, -25.2, -12, 0);
    }
    K.cylinder(edge, 6, 6, 5, -24.5, -62, -56, 'x', 16);                                                     // selector on the left
    K.box(edge, 4, 5, 19, -27, -62, -49).rotation.x = 0.25;
    K.box(dark, 1.4, 9, 64, 27.4, -3, -52, 0);                                                               // charging slot, ejection port on the right
    K.box(dark, 1.6, 15, 58, 32.4, -14, -124, 0);
    for (let i = 0; i < 4; i++) K.box(dark, 40, 1.2, 1.4, 0, -10 - i * 8, 88.6, 0);
  });

  // folding stock: hinge knuckles, the two tubes and the butt in one frame, the rubber pad
  if (hq) { K.box(metal, 30, 19, 32, 0, -14, 102, 3); K.box(metal, 30, 16, 32, 0, -40, 102, 2); } else K.box(metal, 28, 42, 34, 0, -27, 102);
  if (hq) K.cylinder(edge, 5.5, 5.5, 48, -12, -26, 97, 'y', 12);
  if (hq) K.box(metal, 14, 50, 12, 16, -26, 94);
  plate(K, poly, STOCK, 21, 0, 3.9, [STOCK_HOLE]);
  plate(K, poly, [[277.6, -6.9, 8], [314.6, -6.9, 8], [316.4, -16.2, 8], [305.3, -110.6, 8], [298.8, -118, 8], [280.3, -118, 10], [268.3, -104.1, 8]], 31, 0, 3.9);
  if (hq) plate(K, metal, PAD, 35, 0, 1.5);
  K.fine(() => {
    for (let i = 0; i < 6; i++) { const y = -25 - i * 15; K.box(dark, 24, 3, 2, 0, y, 321.4 + (y + 20) * 0.158); }
    for (const s of S) { K.box(dark, 1.4, 3, 150, s * 10.6, -13, 200, 0); K.cylinder(edge, 4, 4, 2, s * 15.6, -100, 288, 'x', 14); K.cylinder(edge, 3.6, 3.6, 2, s * 15.4, -14, 104, 'x', 12); }
  });

  // feed tray under the cover: rounds slide across it
  K.fine(() => {
    K.box(edge, 56, 3, 84, 0, 0.4, -129); K.box(dark, 57, 3, 24, 0, 1, -146); K.box(dark, 57, 3, 13, 0, 1, -112); K.box(worn, 57, 3, 3, 0, 1.6, -124);
    K.box(dark, 19, 3, 126, 0, 0, -16); K.box(edge, 12, 5, 34, 0, 1, -56);                                      // bolt way behind it
  });

  // feed cover (origin = the hinge): the wide feed part with its rail, the low ridge, the rear sight base
  const Cv = K.group(0, 1, -180);
  plate(Cv, metal, [[0, 0], [2, 14, 5], [12, 21, 4], [90, 21, 4], [102, 11, 5], [102, 0]], 64, 0, 4);
  Cv.box(metal, 40, 11, 78, 0, 5.5, 134, 3);
  plate(Cv, metal, SIGHT, 26, 0, 1.5);
  if (hq) Cv.profile(worn, rail(10, 88, 20, 31, 8), 21, 0, 0); else Cv.box(worn, 21, 11, 78, 0, 26, 49);
  for (const s of S) Cv.cylinder(edge, 9, 9, 6, s * 17, 26, 240, 'x', 16);
  for (const s of hq ? S : []) Cv.box(metal, 5, 20, 20, s * 10.5, 38, 239, 2);
  Cv.fine(() => {
    turn(Cv, metal, [[3, -4], [8, -4], [8, 5], [3, 5], [3, -4]], 0, 42, 238, undefined, 16);         // peep
    for (const s of S) {
      Cv.cylinder(dark, 5.5, 5.5, 6.6, s * 17, 26, 240, 'x', 6);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; Cv.box(dark, 6.4, 1.4, 2, s * 17, 26 + Math.sin(a) * 8.2, 240 + Math.cos(a) * 8.2, 0).rotation.x = -a; }
      Cv.box(worn, 3, 8, 54, s * 32, 12, 52);
      Cv.cylinder(edge, 3.2, 3.2, 2, s * 13.4, 16, 178, 'x', 12); Cv.cylinder(edge, 3.2, 3.2, 2, s * 13.4, 14, 214, 'x', 12);
      Cv.box(dark, 1.2, 3, 34, s * 13.2, 25, 196, 0);
    }
    Cv.cylinder(edge, 4, 4, 58, 0, 5, 5, 'x', 14);                                                            // hinge pin
    for (let i = 0; i < 5; i++) Cv.box(dark, 21, 1.2, 1.6, 0, 31.4 + i * 0.38, 184 + i * 6);   // sight scale
    Cv.box(edge, 22, 7, 8, 0, 9, 252);                                                                     // latch
    Cv.box(worn, 42, 3, 82, 0, -0.6, 50); Cv.box(edge, 32, 3, 9, -2, -1.6, 32); Cv.box(edge, 32, 3, 9, -2, -1.6, 66);   // feed pawls and the cam rail underneath
    Cv.box(worn, 9, 3, 136, 4, -0.4, 170).rotation.y = 0.05; Cv.box(dark, 3, 3.4, 132, 4, -0.4, 170).rotation.y = 0.05;
  });

  // charging handle on the right (animated bolt), origin at the knob
  const B = K.group(40, -4, -76);
  B.cylinder(edge, 4, 4, 14, -7, 0, 0, 'x', 10);
  turn(B, worn, [[0, -8], [6, -8], [7.5, -6], [7, 2], [8, 7], [6.5, 9], [0, 9]], 0, 0, 0, [1, 0, 0], 14);

  // belt drum: a black throat, the soft bag across the gun, seams, a stitched pocket, the zip and the straps
  const Mg = K.group(0, -79, -141);
  Mg.box(poly, 50, 14, 58, 0, 0, 0, 3);
  tilted(Mg, 0, -4, 0, [0, 0, 0.02], (T) => {
    pillow(T, cloth, BAG, -70, 92, 0);
    if (hq) slab(T, web, inset(BAG, -70, 1.012), 14, 4, 1.5);
    T.fine(() => {
      for (const z of [-34, 34]) cord(T, web, inset(BAG, -70, 0.955), z, 1.7);
      slab(T, web, [[-70, -40, 12], [-22, -26, 6], [-14, -112, 8], [-66, -116, 14]], 5, -45, 2);              // pocket on the front
      for (const [x, y, w, a] of [[-18, -69, 78, 1.66], [-68, -78, 70, 1.52], [-41, -110, 40, 0.08]]) T.box(dark, w, 0.8, 0.8, x < -60 ? x + 5 : x - 4, y, -47.6, 0).rotation.z = a;   // stitches
      slab(T, web, [[-64, -34, 12], [58, -34, 12], [54, -84, 10], [-60, -84, 10]], 5, 45, 2);                 // flap on the back
      for (const x of [-34, 30]) { T.box(web, 15, 74, 3, x, -72, 47.8, 0); T.box(dark, 20, 13, 5, x, -90, 48.6); T.box(web, 13, 3, 6, x, -90, 49.4, 0); }
      T.box(web, 4, 15, 74, -88, -88, 0, 0); T.box(dark, 6, 20, 13, -89.5, -88, 20);                       // strap on the left end
    });
  });

  // linked rounds climbing from the drum's throat into the opening
  const Bt = K.group(-40, -34, -127);
  const copper = P.M('#a8683c', 'brass'), path = [[6, -28, 0.8], [2, -19, 1.1], [0, -9, 1.5], [0, 1, 1.57], [1, 11, 1.4], [5, 20, 0.7], [14, 23, 0.1]], step = hq ? 1 : 2;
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
    muzzle: [0, BORE, -0.5655], eject: [0.034, y(-14), -0.124], fore: [at(36)[0] / 1000, y(at(36)[1]), at(36)[2] / 1000],
    ud: { sidePost: [[at(36)[0] / 1000, y(at(36)[1]), at(36)[2] / 1000], hd], grip: { y: y(-116), z: 0, rx: -0.36, w: 0.034, h: 0.1, d: 0.044 }, magDir: [-0.25 / dl, -1 / dl, 0], magHand: [-0.082, -0.08, 0.0] },
  };
}
