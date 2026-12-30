// AWP (Accuracy International Arctic Warfare Magnum): drawn over the measured side view of the real one, in millimetres:
// 1.22 m long. The olive thumbhole stock with its bolted side panels and the groove along the fore-end, the dark cheek piece
// and butt pad, the flat-sided receiver with an open ejection port, the long heavy barrel with the double-chamber muzzle
// brake, the big scope with its knurled turrets on two rings, the short 5-round magazine and the bipod folded forward.
//
// userData contract: bolt = the bolt body with its handle and knob (origin on the bore: the view model lifts it by
// rotation.z and pulls it back along z, the hand rides the knob), mag = the 5-round magazine (origin: the top centre),
// fore = support-hand point under the fore-end, grip = right-hand block (in front of the thumbhole), muzzle = tip of the brake.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, then stood up and rolled over to show the bolt side; the support hand stays on. Keys: SPIN in twirl.js
const inspect = { dur: 4.8, up: 0.12, back: 0.3, hand: [
  [0, { at: [0.252, -0.219, -0.349], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.07, -0.22, 0.97] }],
  [0.18, { at: [0.204, -0.222, -0.378], m: [-0.14, -0.16, -0.98], u: [0.15, 0.97, -0.18], e: [0.2, -0.09, 0.98] }],
  [0.28, { at: [0.191, -0.219, -0.423], m: [-0.31, -0.25, -0.92], u: [0.11, 0.95, -0.3], e: [0.34, -0.02, 0.94] }],
  [0.38, { at: [0.187, -0.208, -0.462], m: [-0.43, -0.27, -0.86], u: [-0.02, 0.96, -0.29], e: [0.45, -0.03, 0.89] }],
  [0.48, { at: [0.183, -0.195, -0.495], m: [-0.5, -0.29, -0.82], u: [-0.16, 0.96, -0.24], e: [0.52, -0.04, 0.85] }],
  [0.68, { at: [0.148, -0.19, -0.487], m: [-0.61, -0.27, -0.74], u: [-0.06, 0.95, -0.29], e: [0.64, -0.02, 0.77] }],
  [0.88, { at: [0.139, -0.192, -0.484], m: [-0.63, -0.26, -0.73], u: [-0.02, 0.95, -0.32], e: [0.66, -0.02, 0.75] }],
  [2.88, { at: [0.144, -0.191, -0.486], m: [-0.63, -0.26, -0.73], u: [-0.04, 0.95, -0.31], e: [0.65, -0.03, 0.76] }],
  [2.98, { at: [0.154, -0.188, -0.487], m: [-0.57, -0.26, -0.78], u: [-0.05, 0.96, -0.28], e: [0.6, -0.03, 0.8] }],
  [3.08, { at: [0.159, -0.19, -0.472], m: [-0.44, -0.24, -0.87], u: [-0.01, 0.97, -0.26], e: [0.51, -0.02, 0.86] }],
  [3.18, { at: [0.167, -0.184, -0.463], m: [-0.34, -0.2, -0.92], u: [-0.15, 0.98, -0.15], e: [0.42, -0.08, 0.9] }],
  [3.28, { at: [0.175, -0.184, -0.449], m: [-0.26, -0.09, -0.96], u: [-0.37, 0.93, 0.02], e: [0.37, -0.22, 0.9] }],
  [3.38, { at: [0.179, -0.18, -0.427], m: [-0.21, 0.04, -0.98], u: [-0.7, 0.69, 0.18], e: [0.38, -0.39, 0.84] }],
  [3.48, { at: [0.173, -0.184, -0.394], m: [-0.17, 0.19, -0.97], u: [-0.9, 0.37, 0.23], e: [0.44, -0.5, 0.75] }],
  [3.58, { at: [0.165, -0.186, -0.372], m: [-0.16, 0.26, -0.95], u: [-0.95, 0.21, 0.22], e: [0.48, -0.53, 0.7] }],
  [3.78, { at: [0.156, -0.18, -0.36], m: [-0.15, 0.27, -0.95], u: [-0.97, 0.16, 0.2], e: [0.48, -0.54, 0.69] }],
  [3.88, { at: [0.154, -0.183, -0.361], m: [-0.13, 0.25, -0.96], u: [-0.94, 0.28, 0.2], e: [0.44, -0.53, 0.73] }],
  [3.98, { at: [0.171, -0.185, -0.365], m: [-0.14, 0.24, -0.96], u: [-0.82, 0.51, 0.25], e: [0.38, -0.5, 0.77] }],
  [4.08, { at: [0.192, -0.191, -0.373], m: [-0.17, 0.17, -0.97], u: [-0.44, 0.87, 0.23], e: [0.32, -0.41, 0.85] }],
  [4.18, { at: [0.211, -0.198, -0.381], m: [-0.22, 0.14, -0.96], u: [-0.04, 0.99, 0.15], e: [0.33, -0.34, 0.88] }],
  [4.28, { at: [0.232, -0.202, -0.388], m: [-0.24, 0.1, -0.96], u: [0.16, 0.99, 0.07], e: [0.32, -0.32, 0.89] }],
  [4.38, { at: [0.242, -0.206, -0.397], m: [-0.22, 0.06, -0.97], u: [0.1, 0.99, 0.04], e: [0.25, -0.33, 0.91] }],
  [4.48, { at: [0.249, -0.213, -0.406], m: [-0.17, 0, -0.99], u: [0, 1, 0], e: [0.19, -0.3, 0.94] }],
  [4.8, { at: [0.252, -0.219, -0.349], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.07, -0.22, 0.97] }],
] };
export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 1.22, barrel: 0.68 };

const BORE = 0.0196;   // m; everything below is in mm from the bore line (y) and the grip (z)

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

const UPWARD = [0, 1, 0];

// outlines [z, y, radius]
const STOCK = [[-470, -1, 2], [-470, -42, 9], [-460, -52, 12], [-300, -54, 40], [-194, -90, 16], [-106, -91, 5], [-101, -60, 6], [-24, -58, 13], [-16, -104, 60], [-10, -150, 9], [30, -151, 14], [64, -130, 30], [108, -99, 30],
  [194, -97, 7], [197, -136, 9], [246, -138], [246, -16], [44, -19, 30], [-10, -17, 14], [-26, -1, 6]];
const HOLE = [[22, -64, 24], [40, -42, 22], [64, -42, 24], [80, -64, 24], [74, -92, 26], [52, -110, 24], [27, -98, 26]];
// the bolted side panel: low along the fore-end (the groove runs above it), full height beside the receiver
const PANEL = [[-463, -19, 3], [-463, -43, 7], [-300, -47, 40], [-196, -83, 14], [-113, -84, 5], [-107, -53, 8], [-38, -51, 10], [-30, -9, 6], [-240, -8, 6], [-262, -19, 8]];
const CHEEK = [[104, -21], [118, -8, 10], [150, -3, 40], [234, -3, 7], [241, -21]];
const PAD = [[252, -5, 6], [280, -6, 10], [291, -20, 14], [286, -78, 90], [292, -130, 20], [287, -145, 6], [252, -142, 3]];
const GUARD = [[-103, -57], [-103, -80, 6], [-92, -94, 12], [-36, -95, 14], [-19, -80, 6], [-19, -57]];
const GUARD_HOLE = [[-98, -60, 3], [-98, -79, 6], [-90, -90, 9], [-38, -91, 11], [-24, -78, 6], [-24, -60, 3]];
const TRIGGER = [[-62, -56], [-57, -70, 9], [-60, -84, 8], [-65, -90, 2], [-59, -90, 3], [-51, -74, 10], [-50, -56]];

// the maker's plate engraved on the left of the receiver (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c4c8c4';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('ARCTIC WARFARE  .338 LM', 4, 21);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.08, 0.01), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.42, depthWrite: false }), -17.7, 6.5, -140);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE * 1000, 0] });
  const P = palette(hq), { inset: dark, brass } = P, S = [-1, 1], M = (c, s, k, far) => hq ? finer(P.M(c, s), k) : P.M(far, s);   // far: the flat third-person colour
  const olive = M('#434231', 'polymer', 0.28, '#575840'), metal = M('#2f3033', 'paint', 0.35, '#3b3d41'), black = M('#26282b', 'paint', 0.3, '#33353a'), poly = M('#2d2f31', 'polymer', 0.45, '#383a3e'), edge = P.M('#5a5c60', 'metal');
  const rubber = M('#1b1c1e', 'rubber', 0.45, '#26272a'), glass = P.lens('#22323a', '#070c0f');
  const plate = (kit, mat, pts, w, x, bevel, holes = [], seg = 3) => {
    const m = kit.profile(mat, hq ? soft(pts, bevel, seg) : rough(pts), w, x, bevel, holes.map(h => hq ? soft(h, 0, 3, true) : rough(h)), { exact: true });
    return hq && bevel >= 1.4 ? smooth(m) : m;
  };
  // socket screw in a side wall, s = the side
  const screw = (kit, s, x, y, z, r = 4.5) => { turn(kit, edge, [[r, -1], [r * 0.86, 1.4], [0, 1.4]], s * x, y, z, [s, 0, 0], 10); turn(kit, dark, [[r * 0.52, 1.6], [0, 1.6]], s * x, y, z, [s, 0, 0], 6); };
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

  // ---- stock: core with the thumbhole, side panels, cheek piece, spacers and butt pad
  plate(K, olive, STOCK, 44, 0, 8, [HOLE], 1.5);
  if (hq) for (const s of S) { plate(K, olive, PANEL, 6, s * 22, 1.5); block(K, olive, 5, 7.5, 214, s * 21.5, -5.5, -356, 1.6); }
  plate(K, poly, CHEEK, 40, 0, 7);
  plate(K, black, [[245, -9, 3], [253, -8], [253, -140], [245, -139, 3]], 40, 0, 1.2);
  plate(K, rubber, PAD, 46, 0, 3.9, [], 1);
  K.fine(() => {
    for (const s of S) {
      for (const [z, y] of [[-446, -31], [-352, -31], [-232, -31], [-176, -66], [-118, -28], [-50, -31]]) screw(K, s, 25, y, z);
      for (const [z, y] of [[8, -34], [100, -34], [152, -82]]) screw(K, s, 22, y, z, 4);
      K.box(dark, 1.2, 1.4, 128, s * 19.4, -20.6, 174, 0);                                                    // seam under the cheek piece
      for (let i = 0; i < 5; i++) block(K, olive, 2, 2.6, 23, s * 21.6, -112 - i * 7, 5 + i * 1.6, 0.8).rotation.x = -0.1;   // ribs on the grip
      turn(K, metal, [[5.5, -2], [7.5, 1.6], [5.4, 1.6], [5, -1], [0, -1]], s * 22, -62, 214, [s, 0, 0], 16);              // sling loop in the butt
      screw(K, s, 16, -13, 224, 3.4);
      for (const y of [-34, -110]) screw(K, s, 20, y, 249, 2.6);
    }
    for (let i = 0; i < 9; i++) { const y = -24 - i * 13; K.box(dark, 37, 2, 2, 0, y, 289.6 - 4.6 * Math.sin(Math.min(1, Math.max(0, (-20 - y) / 112)) * Math.PI) + (y < -115 ? 1 : 0), 0); }
  });

  // ---- receiver: flat sides, the port on the right is open and shows the bolt; the scope rail on top
  if (hq) {
    block(K, metal, 23, 25, 224, -6, 8, -138, 2.4);
    block(K, metal, 15, 25, 62, 10, 8, -219, 2.4); block(K, metal, 15, 25, 62, 10, 8, -57, 2.4);
    block(K, metal, 14, 4, 110, 10.4, -2.5, -138, 1.4); K.box(metal, 14, 3, 110, 5, 19, -138, 0);
    K.box(dark, 1, 9, 104, 6, 13, -138, 0); K.box(dark, 11, 0.6, 104, 11, -0.3, -138, 0);
  } else { K.box(metal, 35, 25, 224, 0, 8, -138); K.box(dark, 2, 12, 92, 17, 11, -138); }
  plate(K, black, [[-268, 18], [-262, 23.5, 2], [-52, 23.5, 2], [-46, 18]], 29, 0, 1.4);
  if (hq) {
    const top = [[-256, 23]], n = 15, p = 196 / n;
    for (let i = 0; i < n; i++) { const a = -254 + i * p; top.push([a, 26], [a, 29.5], [a + p * 0.52, 29.5], [a + p * 0.52, 26]); }
    K.profile(black, [...top, [-56, 23]], 21.5, 0, 0.6, [], { exact: true });
  } else K.box(black, 21, 7, 196, 0, 26, -156);
  K.fine(() => {
    marking(K);
    for (const s of S) for (const z of [-240, -196, -36]) screw(K, s, s > 0 && z === -196 ? 16.8 : 17, 9, z, 3);
    K.box(edge, 0.8, 0.8, 214, -17.4, 19, -138, 0);                                                        // worn upper edge
    for (const z of [-248, -66]) turn(K, edge, [[3, 0], [3, 1.4], [0, 1.4]], 0, 23.4, z, UPWARD, 10);
    // safety on the right behind the port, the bolt release on the left
    block(K, edge, 4, 5, 15, 18.5, 14, -42, 1.3); plate(K, black, [[-66, 2, 2], [-42, 2, 2], [-42, 10, 3], [-66, 8, 3]], 5, -18.5, 1.4);
  });
  // tang behind the receiver: the bolt rides over it
  block(K, metal, 26, 10, 40, 0, -13, -20, 2.4);

  // ---- barrel, heavy at the breech, and the muzzle brake: front chamber, neck, the wide clamped chamber
  turn(K, metal, hq ? [[10.6, -872], [10.8, -500], [13.6, -300], [15, -270], [16, -268], [16, -248]] : [[10.6, -872], [14, -248]], 0, 0, 0, undefined, 18);
  turn(K, black, hq ? [[5.4, -921], [5.4, -930], [12.5, -930], [14.5, -928], [14.5, -909], [13, -907], [9.5, -907], [9.5, -897], [14, -897], [14, -872], [14, -858], [11, -856]] : [[0, -930], [14.5, -930], [14.5, -856], [0, -856]], 0, 0, 0, undefined, 18);
  if (hq) {
    K.cylinder(dark, 5.4, 5.4, 1, 0, 0, -921, 'z', 14);
    slab(K, black, [[-18, 11, 4], [-9, 17.5, 4], [9, 17.5, 4], [18, 11, 4], [18, -11, 4], [9, -17.5, 4], [-9, -17.5, 4], [-18, -11, 4]], 25, -883.5, 2);
    turn(K, edge, [[14, -866], [15.4, -865], [15.4, -860], [14, -859]], 0, 0, 0, undefined, 18);
    for (const s of S) {
      K.box(dark, 2, 13, 13, s * 17.3, 0, -885, 0); K.box(black, 3, 1.8, 13, s * 17.4, 0, -885, 0);          // side vents
      K.box(dark, 2.4, 11, 11, s * 13.4, 0, -918, 0);
    }
    block(K, black, 11, 9, 15, 0, -19.5, -881, 2); K.cylinder(edge, 3, 3, 15, 0, -20.5, -881, 'x', 12); K.cylinder(dark, 1.6, 1.6, 15.4, 0, -20.5, -881, 'x', 6);   // clamp screw
    K.box(dark, 2, 3, 24, 0, -17.6, -884, 0);
  } else K.box(black, 35, 34, 25, 0, 0, -883);

  // ---- fore-end cap: a steel bracket with its round socket, the bipod under it with the legs folded forward
  if (hq) slab(K, metal, [[-19, -14, 4], [19, -14, 4], [19, -53, 6], [-19, -53, 6]], 18, -478, 1.8); else K.box(metal, 38, 38, 18, 0, -33, -478);
  K.fine(() => {
    turn(K, dark, [[0, 0], [8.5, 0]], 0, -32, -487.8, [0, 0, 1], 18); turn(K, edge, [[8.5, 0], [10.5, 0], [10.5, 3]], 0, -32, -488.6, [0, 0, 1], 18);
    for (const s of S) { screw(K, s, 18.6, -24, -478, 3); screw(K, s, 18.6, -44, -478, 3); }
  });
  plate(K, metal, [[-494, -52, 3], [-494, -64, 5], [-476, -70, 5], [-448, -70, 6], [-440, -52, 3]], 26, 0, 1.5);
  turn(K, edge, [[4.6, -26], [4.6, 26]], 0, -62, -484, [1, 0, 0], 12);
  for (const s of S) {
    const L = [s * 21, -64, -484], d = [s * 0.045, -0.025, -1];
    turn(K, black, hq ? [[0, -14], [6, -14], [8, -11], [8, 14], [6.6, 17], [6.6, 96], [7.8, 98], [7.8, 112], [6.4, 114], [0, 114]] : [[0, -14], [7.5, -14], [7.5, 114], [0, 114]], ...L, d, 10);
    turn(K, edge, [[4.2, 112], [4.2, 176]], ...L, d, 8);
    turn(K, rubber, hq ? [[4, 172], [6.4, 173], [7, 182], [11, 189], [11.6, 194], [10, 199], [0, 200]] : [[0, 172], [9.5, 182], [9.5, 198], [0, 200]], ...L, d, 10);
    K.fine(() => {
      for (let i = 0; i < 3; i++) { const t = 128 + i * 14; turn(K, dark, [[4.2, t], [4.6, t + 1], [4.2, t + 2]], ...L, d, 8); }                       // height notches
      turn(K, edge, [[0, 0], [2.2, 0], [2.2, 58], [0, 58]], s * 12, -66, -478, [s * 0.09, -0.02, -1], 8);                                         // the folding spring
      block(K, edge, 5, 4, 13, s * 27.5, -72, -588, 1.2); K.cylinder(edge, 3, 3, 5, s * 31, -66.5, -580, 'x', 10);                                   // leg latch
      screw(K, s, 26, -62, -484, 5.4);
    });
  }

  // ---- bottom metal, trigger guard, trigger, magazine catch
  if (hq) { plate(K, metal, GUARD, 13, 0, 1.5, [GUARD_HOLE]); plate(K, edge, TRIGGER, 8, 0, 1.5); } else { K.box(metal, 13, 4, 78, 0, -93, -62); K.box(metal, 13, 34, 4, 0, -76, -101); }
  block(K, metal, 24, 5, 84, 0, -58.5, -62, 1.4);
  K.fine(() => { plate(K, metal, [[-104, -78], [-104, -96, 3], [-110, -103, 2], [-105, -105, 2], [-98, -96, 3], [-98, -78]], 14, 0, 1.4); });

  // ---- magazine: a short steel box with pressed ribs and a thick floor plate, a round between the lips
  const Mg = K.group(0, -66, -143);
  plate(Mg, metal, [[-34, 2], [34, 2], [34, -52, 2], [-27, -52, 2], [-34, -44, 2]], 33, 0, 1.5);
  plate(Mg, poly, [[-30, -49, 3], [37, -49, 3], [37, -61, 4], [-22, -61, 5]], 37, 0, 1.5);
  Mg.fine(() => {
    for (const s of S) { for (const z of [-15, 3, 21]) block(Mg, metal, 2, 44, 7, s * 16.6, -24, z, 0.9); block(Mg, metal, 5, 6, 60, s * 11, 3, 0, 1.6); }
    turn(Mg, brass, [[0, -28], [6.6, -28], [6.6, -26], [5.6, -25], [6.6, -24], [6.6, 10], [4.4, 15], [4.4, 19]], 0, 5, 0, [0, 0, -1], 12);
    turn(Mg, brass, [[0.4, 32], [2.6, 27], [4, 19]].reverse(), 0, 5, 0, [0, 0, -1], 10);
    Mg.box(dark, 37.6, 1.2, 52, 0, -51.5, 5, 0);
  });

  // ---- scope: 56 mm objective, knurled turrets, zoom ring, on two rings with their screws
  const Y = 66, X = Y - 29;
  turn(K, black, hq ? [[25.6, -322], [26.4, -338], [29, -338], [30.6, -336], [30.6, -326], [29.6, -325], [29.6, -323], [30.4, -322], [30.4, -290], [29, -282], [19, -232], [17, -226], [17, -72], [19.5, -66], [21.5, -58], [21.5, -53], [20.6, -52], [20.6, -28], [22.6, -26], [23.4, -22], [23.4, -4], [22.4, -1], [20, -1], [18.6, -9]]
    : [[0, -338], [30.6, -338], [30.6, -290], [17, -228], [17, -72], [22.5, -58], [22.5, -1], [0, -1]], 0, Y, 0, undefined, 22);
  turn(K, glass, hq ? [[0, -325], [14, -324.2], [25.8, -322]] : [[0, -338.6], [25.8, -338.6]], 0, Y, 0, undefined, 20);
  turn(K, glass, hq ? [[18.8, -8], [12, -6.2], [5, -5.3], [0, -5.2]] : [[18.8, -0.4], [0, -0.4]], 0, Y, 0, undefined, 20);
  for (const z of [-206, -100]) {
    if (hq) {
      turn(K, metal, [[17, z - 9], [20.6, z - 9], [21.4, z - 8], [21.4, z + 8], [20.6, z + 9], [17, z + 9]], 0, Y, 0, undefined, 26);
      slab(K, metal, [[-17, 34], [17, 34], [14, Y - 13, 4], [-14, Y - 13, 4]], 17, z, 1.4); block(K, metal, 30, 9.5, 19, 0, 30.5, z, 2);
      for (const s of S) {
        block(K, metal, 7, 11, 15, s * 21.5, Y, z, 1.4); K.box(dark, 7.6, 1, 15.6, s * 21.6, Y, z, 0);
        for (const d of [-4, 4]) { turn(K, edge, [[2.2, 0], [2.2, 1.3], [0, 1.3]], s * 22, Y + 5.2, z + d, UPWARD, 9); turn(K, dark, [[1.2, 1.5], [0, 1.5]], s * 22, Y + 5.2, z + d, UPWARD, 6); }
      }
      turn(K, edge, [[4.6, 0], [4.6, 5.4], [3.8, 6.4], [0, 6.4]], -14.6, 30, z, [-1, 0, 0], 14); turn(K, dark, [[2.4, 6.6], [0, 6.6]], -14.6, 30, z, [-1, 0, 0], 6); turn(K, edge, [[3.8, 0], [3.8, 3.4], [0, 3.4]], 14.6, 30, z, [1, 0, 0], 6);
    } else K.box(metal, 26, 36, 17, 0, 46, z);
  }
  // turrets: elevation on top, windage on the right, focus on the left
  const TZ = -154;
  if (hq) K.box(black, 37, 35, 42, 0, Y, TZ, 7);
  turn(K, black, hq ? [[0, 47], [12.5, 47], [14, 45.5], [14, 30], [13, 29], [13, 27.5], [15.6, 26.5], [15.6, 22], [13, 21], [13, 14]].reverse() : [[14, 14], [14, 46], [0, 46]], 0, Y, TZ, UPWARD, 18);
  for (const s of S) turn(K, black, hq ? [[0, 37], [11, 37], [12.6, 35.5], [12.6, 25], [11.6, 24], [11.6, 16]].reverse() : [[12, 0], [12, 36], [0, 36]], 0, Y, TZ, [s, 0, 0], 16);
  K.fine(() => {
    knurl(K, black, 14, 12.5, 0, Y + 38, TZ, 'y', 16, 2.4);
    for (const s of S) knurl(K, black, 12.6, 8.5, s * 30.4, Y, TZ, 'x', 14, 2.2);
    knurl(K, black, 20.8, 16, 0, Y, -40, 'z', 18, 3.2);
    knurl(K, black, 23.4, 6, 0, Y, -8, 'z', 14, 4);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI; K.box(edge, 0.6, i % 3 ? 1.6 : 3, 0.6, Math.cos(a) * 15.5, Y + 24.2, TZ + Math.sin(a) * 15.5, 0); }   // scale under the turret
    K.box(edge, 1, 1, 4, 0, Y + 20.8, -45, 0); K.cylinder(edge, 1.6, 1.6, 0.8, 0, Y + 47.2, TZ, 'y', 8);
    turn(K, edge, [[23.5, -20], [23.9, -19], [23.5, -18]], 0, Y, 0, undefined, 26);
  });

  // ---- bolt: turns about the bore, slides back along z; swept handle with its round knob, shroud and cocking piece
  const B = K.group(0, 0, -40);
  turn(B, edge, hq ? [[0, -156], [8, -156], [9.6, -154], [9.6, 14]] : [[9.6, -20], [9.6, 14]], 0, 0, 0, undefined, 18);
  turn(B, black, hq ? [[10, 13], [12, 14], [12, 33], [10.4, 37], [10.4, 49], [8.6, 52], [5.4, 52], [5.4, 47], [0, 47]] : [[11, 13], [11, 50], [0, 50]], 0, 0, 0, undefined, 20);
  B.rod(edge, [[8, 0, 21], [20, -2.5, 21], [33, -8, 21.5], [44, -14, 22], [50, -17.5, 22]], 4);
  turn(B, black, hq ? [[4.6, -8.4], [7.6, -6], [9.4, -2.4], [9.6, 1], [8.4, 5], [5.4, 8], [0, 9.6]] : [[0, -9], [9.6, 0], [0, 9]], 54, -19.5, 22, [1, -0.5, 0], 16);
  B.fine(() => {
    block(B, edge, 12, 11, 12, 10, 0, 21, 2.4);
    turn(B, edge, [[0, -3], [6.4, -3], [6.4, 1], [4, 3]], 47.4, -16.4, 22, [1, -0.5, 0], 14);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; B.box(dark, 1.4, 2.4, 10, Math.cos(a) * 11.8, Math.sin(a) * 11.8, 23, 0).rotation.z = a; }
    B.cylinder(edge, 3.4, 3.4, 5, 0, 0, 49.6, 'z', 12);
  });

  const y = (v) => BORE + v / 1000;
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.93], eject: [0.03, y(12), -0.138], fore: [0, y(-54), -0.372],
    ud: { grip: { y: y(-86), z: 0, rx: -0.2, w: 0.044, h: 0.09, d: 0.044 }, magHand: [-0.01, -0.05, 0] },
  };
}
