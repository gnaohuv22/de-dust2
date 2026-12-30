// XM1014 (Benelli M4 Super 90): drawn over the measured side view of the real one (2.617 mm per pixel, 1.01 m with the stock out)
// with the stock pushed in like the CS2 model, ~0.95 m. Black receiver that slopes down at the back, a short rail and the
// two-eared ghost ring sight on top; the polymer fore-end that reaches up to the middle of the barrel, ribs round its lower half;
// the barrel over the stepped magazine tube with its rings, clamp, sling tab and knurled end cap, the hooded front sight;
// the ribbed pistol grip with its beak; the skeleton stock: a tube, a sleeve on it, the cheek piece and the curved butt.
//
// userData contract: bolt = the right-side charging handle with the bolt behind it (origin at the knob; locked open on an empty
// reload, released at the end; it cycles with every shot), semi = ejects on every shot, no mag (tube loader through the gate
// under the receiver: port), fore = the fixed fore-end, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): held up to show its left side, rolled over to show the right one, back up and home. Keys: SPIN in twirl.js
const inspect = { dur: 4.4, up: 0.18, back: 0.28, hand: [
  [0, { at: [0.246, -0.177, -0.353], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.07, 0.03, 1] }],
  [0.08, { at: [0.221, -0.252, -0.419], m: [-0.07, -0.01, -1], u: [0.01, 1, -0.01], e: [-0.02, -0.02, 1] }],
  [0.18, { at: [0.181, -0.226, -0.395], m: [-0.3, -0.08, -0.95], u: [0.08, 0.99, -0.1], e: [0.18, 0.04, 0.98] }],
  [0.28, { at: [0.129, -0.205, -0.415], m: [-0.61, -0.1, -0.79], u: [-0.04, 0.99, -0.1], e: [0.45, 0.02, 0.89] }],
  [0.38, { at: [0.096, -0.201, -0.439], m: [-0.82, -0.06, -0.57], u: [0.06, 0.98, -0.19], e: [0.69, 0.01, 0.72] }],
  [0.48, { at: [0.086, -0.198, -0.474], m: [-0.9, 0.04, -0.44], u: [0.08, 0.99, -0.08], e: [0.75, -0.12, 0.66] }],
  [0.58, { at: [0.075, -0.198, -0.44], m: [-0.88, 0.1, -0.47], u: [0.16, 0.98, -0.1], e: [0.74, -0.15, 0.66] }],
  [0.68, { at: [0.078, -0.192, -0.44], m: [-0.86, 0.14, -0.49], u: [0.18, 0.98, -0.04], e: [0.72, -0.2, 0.66] }],
  [0.98, { at: [0.08, -0.199, -0.454], m: [-0.88, 0.13, -0.47], u: [0.22, 0.96, -0.15], e: [0.75, -0.17, 0.64] }],
  [1.68, { at: [0.086, -0.196, -0.449], m: [-0.86, 0.13, -0.49], u: [0.2, 0.97, -0.1], e: [0.73, -0.18, 0.66] }],
  [2.18, { at: [0.086, -0.195, -0.444], m: [-0.86, 0.13, -0.49], u: [0.19, 0.98, -0.08], e: [0.73, -0.19, 0.66] }],
  [2.28, { at: [0.098, -0.187, -0.452], m: [-0.85, 0.14, -0.51], u: [0.15, 0.99, 0.04], e: [0.69, -0.23, 0.68] }],
  [2.38, { at: [0.12, -0.18, -0.42], m: [-0.79, 0.14, -0.6], u: [0.06, 0.99, 0.16], e: [0.63, -0.25, 0.74] }],
  [2.45, { at: [0.134, -0.186, -0.433], m: [-0.73, 0.14, -0.67], u: [-0.1, 0.95, 0.31], e: [0.55, -0.3, 0.78] }],
  [2.53, { at: [0.121, -0.213, -0.446], m: [-0.6, 0.25, -0.76], u: [-0.31, 0.81, 0.51], e: [0.48, -0.4, 0.78] }],
  [2.58, { at: [0.13, -0.186, -0.484], m: [-0.54, 0.36, -0.76], u: [-0.7, 0.29, 0.65], e: [0.51, -0.54, 0.67] }],
  [2.63, { at: [0.118, -0.159, -0.464], m: [-0.49, 0.44, -0.75], u: [-0.86, -0.11, 0.5], e: [0.53, -0.61, 0.59] }],
  [2.73, { at: [0.093, -0.134, -0.428], m: [-0.44, 0.46, -0.77], u: [-0.89, -0.36, 0.3], e: [0.56, -0.63, 0.54] }],
  [2.88, { at: [0.092, -0.124, -0.434], m: [-0.43, 0.42, -0.79], u: [-0.89, -0.31, 0.32], e: [0.55, -0.62, 0.56] }],
  [3.18, { at: [0.093, -0.125, -0.434], m: [-0.43, 0.43, -0.8], u: [-0.9, -0.3, 0.32], e: [0.54, -0.62, 0.57] }],
  [3.43, { at: [0.095, -0.12, -0.434], m: [-0.44, 0.42, -0.79], u: [-0.89, -0.31, 0.33], e: [0.55, -0.62, 0.56] }],
  [3.58, { at: [0.123, -0.144, -0.503], m: [-0.44, 0.38, -0.81], u: [-0.85, 0.12, 0.52], e: [0.45, -0.57, 0.69] }],
  [3.63, { at: [0.142, -0.166, -0.481], m: [-0.44, 0.3, -0.85], u: [-0.66, 0.54, 0.53], e: [0.39, -0.45, 0.8] }],
  [3.68, { at: [0.129, -0.203, -0.479], m: [-0.43, 0.22, -0.87], u: [-0.3, 0.88, 0.37], e: [0.36, -0.29, 0.89] }],
  [3.73, { at: [0.128, -0.206, -0.458], m: [-0.44, 0.16, -0.88], u: [-0.06, 0.98, 0.2], e: [0.37, -0.19, 0.91] }],
  [3.78, { at: [0.151, -0.185, -0.391], m: [-0.41, 0.08, -0.91], u: [-0.04, 0.99, 0.1], e: [0.32, -0.12, 0.94] }],
  [3.88, { at: [0.177, -0.198, -0.402], m: [-0.4, 0.06, -0.91], u: [0.11, 0.99, 0.02], e: [0.32, -0.08, 0.94] }],
  [3.98, { at: [0.201, -0.211, -0.405], m: [-0.29, 0.03, -0.96], u: [0.09, 1, 0], e: [0.2, -0.05, 0.98] }],
  [4.08, { at: [0.207, -0.234, -0.412], m: [-0.18, 0.01, -0.98], u: [0.06, 1, 0], e: [0.09, -0.04, 1] }],
  [4.18, { at: [0.211, -0.255, -0.411], m: [-0.09, 0, -1], u: [0.07, 1, 0], e: [0.01, -0.02, 1] }],
  [4.4, { at: [0.246, -0.177, -0.353], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.07, 0.03, 1] }],
] };
export const view = { pos: [0.19, -0.19, -0.46], inspect };
export const dims = { overall: 0.95, barrel: 0.46 };

const BORE = 0.056, TUBE = 0.0264, PX = 0.002617, S = [-1, 1];
// outlines are in pixels of the side view (muzzle left of the picture's right edge, y down): Z(x), Y(y) turn them into metres
const Z = (x) => +((122 - x) * PX).toFixed(5), Y = (y) => +(BORE + (456.3 - y) * PX).toFixed(5);
const IN = [-0.0578, 0.016];   // the stock slid in along its tube
const px = (pts, d = [0, 0]) => pts.map(([x, y, r]) => [Z(x) + d[0], Y(y) + d[1], r]);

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

const SIGHT = px([[141, 451.8], [141.8, 448, 0.004], [144, 443.6, 0.005], [147, 442, 0.005], [150, 443.6, 0.004], [153, 446.2, 0.006], [159.6, 446.8, 0.002], [160.4, 451.8]]);
const FRONT = px([[369.6, 452.6], [370.6, 447.6, 0.003], [371.2, 443.2, 0.003], [379.4, 443.2, 0.004], [382, 447, 0.003], [384, 452.6]]);
const FRONT_HOLE = px([[373, 450.4], [373.4, 448], [379.6, 448], [381, 450.4]]);
const GUARD = px([[139, 471], [139, 484, 0.002], [150, 485.2, 0.02], [158, 484, 0.012], [162.6, 479.4, 0.012], [168, 475.4, 0.012], [184, 473.6], [184, 471]]);
const GUARD_HOLE = px([[142.6, 474.4, 0.003], [142.6, 481.8, 0.003], [150, 483.2, 0.02], [156, 482, 0.01], [159.6, 477.6, 0.006], [159.6, 474.4, 0.003]]);
const TRIGGER = px([[147.6, 472], [146.8, 476, 0.006], [147.2, 481.6, 0.001], [145.4, 482, 0.001], [143.6, 477, 0.01], [143.4, 472]]);
// upper part of the grip: trigger housing in front, the beak over the web of the hand behind
const BLOCK = px([[141, 470.4], [141, 482.6, 0.006], [137.4, 484.6, 0.008], [134.4, 489], [131, 493], [117, 493], [115.6, 486.4, 0.016], [113, 481.8, 0.01], [106.6, 482.6, 0.003], [105, 480.2, 0.004], [106.8, 475, 0.006], [112, 470.4]]);
const TAB = px([[301.6, 468], [301.6, 474.5, 0.002], [302.6, 480.2, 0.002], [305.8, 480.2, 0.003], [304.6, 474.5, 0.003], [304.6, 468]]);
// stock: cheek piece with its latch, the frame of the butt, the gusset with its sling hole, the rubber butt
const CHEEK = px([[25.8, 468.2, 0.003], [60, 463.8, 0.2], [87.6, 460.7, 0.012], [90.6, 465, 0.012], [87, 471, 0.012], [76, 473.4, 0.02], [66, 477, 0.012], [57.6, 479.4, 0.003], [56.6, 484.8, 0.004], [44, 487.6, 0.04], [35, 486.4, 0.02], [28.6, 480, 0.02]], IN);
const INLAY = px([[30, 470.6, 0.004], [60, 466.8, 0.1], [79, 464.4, 0.004], [76, 468.8, 0.01], [62, 475, 0.01], [54.6, 477.6, 0.003], [53.6, 482.4, 0.003], [44, 484.4, 0.03], [36, 483.2, 0.016], [31.4, 478, 0.012]], IN);
const LATCH = px([[56, 474.4, 0.003], [63, 472.4, 0.003], [66.6, 478.4, 0.003], [57, 482.4, 0.003]], IN);
const PLATE = px([[14, 469.4], [26, 468.2, 0.004], [26, 473.4, 0.003], [21, 474.6, 0.004], [21, 512], [14, 514]], IN);
const GUSSET = px([[18, 488.6], [44, 488.6], [44, 492.2], [32.4, 495.8, 0.014], [27.4, 503, 0.02], [25.4, 509.8, 0.004], [18, 512.8]], IN);
const EYE = px([[21.6, 499.8, 0.002], [25.4, 499.8, 0.002], [25.4, 503.6, 0.002], [21.6, 503.6, 0.002]], IN);
const BUTT = px([[5.6, 472, 0.008], [9.4, 469.2, 0.006], [16.6, 469.2], [16.6, 487, 0.12], [18.8, 512.6], [8.8, 517.4, 0.005], [6.8, 512, 0.01], [6.6, 490, 0.16]], IN);

// maker's marks on the left of the receiver (first person; a transparent decal)
function marking(K, x) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('XM1014', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('CAL. 12 GA. / Y027114', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.052, 0.013), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false }), -x - 0.0003, 0.039, -0.165);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { inset, rubber } = P, edge = P.M('#5a5e64', 'metal');
  const metal = P.M('#36383c', 'paint'), barrel = P.M('#2c2e32', 'paint'), poly = P.M('#292a2d', 'polymer'), stock = P.M('#313337', 'polymer');
  const seg = hq ? 3 : 1, W = 0.0185;
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });
  const at = (pts, z) => pts.map(([x, y]) => [x, y, +z.toFixed(5)]);
  const pin = (x, y, z, r, s) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 14); K.cylinder(inset, r * 0.5, r * 0.5, 0.002, s * x, y, z, 'x', 6); };

  // ---- receiver: flat sides, round shoulders, the back slopes down to the stock tube
  const body = (w, t, b) => both([[w * 0.6, t, 0.007], [w, t - 0.0075, 0.006], [w, b + 0.004, 0.003], [w * 0.86, b]], hq ? 3 : 1);
  loft(K, metal, (hq ? [[215.4, W - 0.0008, 451.9, 474], [214.8, W, 451.6, 474.2], [142.5, W, 451.6, 471.4], [140.6, W, 452.2, 471.4], [121, W, 460.4, 471.4], [119.4, W - 0.0006, 462.2, 471.4], [117.4, W - 0.003, 466, 471.4]]
    : [[215, W, 451.6, 474], [141, W, 451.6, 471.4], [120, W, 460.4, 471.4]]).map(([x, w, t, b]) => at(body(w, Y(t), Y(b)), Z(x))));
  // trigger plate under it
  plate(K, metal, px([[139, 470.6], [139, 473.4], [186, 474.6, 0.003], [188, 471]]), 0.03, 0, 0.0014);

  // rail and the ghost ring sight behind it
  rail(K, metal, Z(214.4), Z(163), Y(447.4), 0.021, 0.0118);
  K.box(metal, 0.0225, 0.0085, 0.049, 0, Y(450.2), Z(150.7), 0.0016);
  for (const s of S) plate(K, metal, SIGHT, 0.0042, s * 0.0096, 0.0012);
  K.fine(() => {
    const z = Z(147), y = 0.0865;
    K.torus(edge, 0.0043, 0.0013, 0, y, z, 7, 20);
    K.box(edge, 0.0045, 0.0055, 0.0026, 0, y - 0.0078, z, 0.0006);
    K.box(metal, 0.0148, 0.0038, 0.011, 0, 0.0778, z, 0.001);
    K.cylinder(edge, 0.0044, 0.0044, 0.0036, 0.0132, 0.0835, z, 'x', 18); K.box(inset, 0.0012, 0.0014, 0.0066, 0.0147, 0.0835, z, 0);     // windage screw
    K.cylinder(inset, 0.0026, 0.0026, 0.0006, -0.0118, 0.0835, z, 'x', 14);
    for (const s of S) { K.cylinder(edge, 0.0022, 0.0022, 0.0012, s * 0.0119, 0.0752, -0.0915, 'x', 10); K.cylinder(edge, 0.0018, 0.0018, 0.0012, s * 0.0045, 0.0888, z + 0.0012, 'z', 8); }
  });

  // right: ejection port and the slot of the handle, bolt catch button; both sides: pins, the seam along the shoulder
  K.box(inset, 0.0012, 0.0128, 0.081, W + 0.0001, 0.0543, -0.1905, 0);
  K.box(inset, 0.0012, 0.0076, 0.058, W + 0.0001, 0.0517, -0.124, 0);
  K.fine(() => {
    for (const s of S) {
      pin(W + 0.0002, Y(466), Z(165), 0.0029, s); pin(W + 0.0002, Y(466.6), Z(136), 0.0026, s);
      K.box(inset, 0.0008, 0.001, s < 0 ? 0.187 : 0.086, s * (W + 0.0001), s < 0 ? 0.0566 : 0.0588, s < 0 ? -0.146 : -0.0995, 0);
      K.box(inset, 0.0008, 0.001, 0.243, s * (W + 0.0001), 0.0222, -0.118, 0);
      K.box(edge, 0.0008, 0.0008, 0.243, s * (W + 0.0001), 0.0213, -0.118, 0);
    }
    K.box(edge, 0.0016, 0.0012, 0.083, W + 0.0002, 0.0474, -0.1905, 0); K.box(edge, 0.0016, 0.014, 0.0012, W + 0.0002, 0.0543, -0.2318, 0);   // worn lips of the port
    K.cylinder(metal, 0.0062, 0.0062, 0.0022, W + 0.0008, 0.0335, Z(200), 'x', 20); K.cylinder(edge, 0.0042, 0.0042, 0.0034, W + 0.0012, 0.0335, Z(200), 'x', 18);
    // loading gate: the dark opening under the receiver with the lifter in it, the shell stop in front
    const floor = (mat, w, h, d, z, out) => { K.box(mat, w, h, d, 0, 0.0113 + (z + 0.2) * 0.0387 - out, z, 0).rotation.x = -0.0387; };   // follows the sloping underside
    floor(inset, 0.0225, 0.0012, 0.066, -0.2, 0); floor(edge, 0.0185, 0.0016, 0.05, -0.193, 0.0002); floor(inset, 0.0075, 0.0022, 0.0165, -0.2095, 0.0003);
    marking(K, W);
  });

  // bolt with its curved handle: the animated `bolt` (origin = the knob; the slot is as long as its way back)
  const B = K.group(0.0345, 0.0525, -0.2);
  B.box(edge, 0.0014, 0.0062, 0.05, -0.0155, -0.0008, 0.0, 0);
  B.fine(() => { B.box(edge, 0.0014, 0.0098, 0.027, -0.0155, 0.002, -0.0135, 0); B.cylinder(edge, 0.0046, 0.0052, 0.0032, -0.0135, 0, 0, 'x', 16); });
  B.cylinder(edge, 0.0036, 0.0036, 0.0175, -0.0075, 0, 0, 'x', 14);
  B.cylinder(edge, 0.0056, 0.0046, 0.0125, 0, 0, 0, 'x', 18);
  B.fine(() => { B.cylinder(edge, 0.0044, 0.0056, 0.0018, 0.0071, 0, 0, 'x', 18); for (const x of [-0.0025, 0.0005, 0.0035]) B.cylinder(inset, 0.0054, 0.0054, 0.0009, x, 0, 0, 'x', 18); });

  // ---- fore-end: up to the middle of the barrel, a lower half that swells and carries the ribs
  const R = 0.0232, low = hq ? [0, 22.5, 45, 67.5, 90] : [0, 45, 90];
  const fsec = (z, k = 0, d = 0) => {   // k: end taper, d: depth of the lower half under the full size
    const r = R - k - d, half = [[0.0135 - k, 0.0585 - k * 0.6], [0.0188 - k, 0.0556 - k * 0.6], [R - 0.0009 - k, 0.0375], [R - 0.0002 - k, 0.0325]];
    for (const a of low) half.push([Math.cos(a * Math.PI / 180) * r, TUBE - 0.0012 - Math.sin(a * Math.PI / 180) * r]);
    return at([...half, ...half.slice(0, -1).map(([x, y]) => [-x, y]).reverse()], z);
  };
  const f0 = Z(290), f1 = Z(215), fr = hq ? [fsec(f0, 0.0022), fsec(f0 + 0.0018, 0.0005), fsec(f0 + 0.004)] : [fsec(f0)];
  if (hq) {
    fr.push(fsec(f0 + 0.0345), fsec(f0 + 0.041, 0, 0.0012));
    for (let i = 0; i < 15; i++) { const z = f0 + 0.045 + i * 0.0069; fr.push(fsec(z, 0, 0.0014), fsec(z + 0.0009, 0, -0.0002), fsec(z + 0.0039, 0, -0.0002), fsec(z + 0.0048, 0, 0.0014)); }
    fr.push(fsec(f0 + 0.1535, 0, 0.0012), fsec(f0 + 0.164), fsec(f1 - 0.0015));
  }
  fr.push(fsec(f1, hq ? 0.0006 : 0));
  loft(K, poly, fr, 0.55);
  K.fine(() => { for (const s of S) { K.box(stock, 0.0016, 0.0022, 0.17, s * 0.0227, 0.0342, (f0 + f1) / 2, 0); K.cylinder(edge, 0.0026, 0.0026, 0.0012, s * 0.0213, 0.0435, f1 - 0.012, 'x', 12); } });

  // ---- barrel: a little thicker at the receiver, the dark hole in front
  const M0 = Z(391);
  turn(K, barrel, hq ? [[M0 + 0.019, 0.0093], [M0 + 0.0008, 0.0093], [M0, 0.0098], [M0, 0.0112], [M0 + 0.0008, 0.0119], [Z(300), 0.0117], [Z(280), 0.0122], [Z(250), 0.0128], [Z(215), 0.0132]] : [[M0, 0.0119], [Z(215), 0.0128]], BORE, 24);
  K.cylinder(inset, 0.0094, 0.0094, 0.0012, 0, BORE, hq ? M0 + 0.0182 : M0 - 0.0002, 'z', 20);   // (in front of the sight's band)
  turn(K, metal, hq ? [[Z(383.5), 0.0124], [Z(383), 0.0136], [Z(370), 0.0136], [Z(369.4), 0.0124]] : [[Z(383.5), 0.0136], [Z(369.4), 0.0136]], BORE, 24);
  // front sight: base, two ears that close over the blade
  K.box(metal, 0.019, 0.0052, 0.034, 0, BORE + 0.0139, Z(376.8), 0.0014);
  for (const s of S) plate(K, metal, FRONT, 0.0036, s * 0.0078, 0.0011, hq ? [FRONT_HOLE] : []);
  K.box(edge, 0.0024, 0.0165, 0.0065, 0, 0.0775, Z(376), 0.0006);
  K.fine(() => {
    K.cylinder(P.steel, 0.0009, 0.0009, 0.0004, 0, 0.0838, Z(376) + 0.0034, 'z', 8);
    for (const s of S) for (let i = 0; i < 3; i++) K.box(inset, 0.0006, 0.0009, 0.0135 + i * 0.0016, s * 0.0097, 0.0871 - i * 0.0022, Z(376), 0);
    K.cylinder(edge, 0.0022, 0.0022, 0.0205, 0, BORE + 0.0142, Z(372.5), 'x', 10);
  });

  // ---- magazine tube, from the front: knurled cap with its faceted nose, thin half, raised ring, thick half
  turn(K, metal, hq ? [[Z(390.6), 0.0066], [Z(389.6), 0.0084], [Z(385.8), 0.0148], [Z(385), 0.0152]] : [[Z(390.6), 0.0075], [Z(385), 0.0152]], TUBE, 8);
  if (hq) {
    turn(K, metal, [[Z(385.4), 0.0145], [Z(385), 0.0157], [Z(375.6), 0.0157], [Z(375), 0.0145]], TUBE, 28);
    for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; K.box(edge, 0.0014, 0.0022, 0.019, Math.cos(a) * 0.0156, TUBE + Math.sin(a) * 0.0156, Z(380.4), 0).rotation.z = a; }
  } else turn(K, metal, [[Z(385.4), 0.0163], [Z(374.5), 0.0163]], TUBE, 8);
  turn(K, barrel, hq ? [[Z(375.6), 0.0138], [Z(373), 0.0138], [Z(372.6), 0.0125], [Z(343.4), 0.0125], [Z(343), 0.0142], [Z(340.6), 0.0142], [Z(340.2), 0.0131], [Z(306), 0.0131], [Z(290), 0.0129]] : [[Z(375), 0.0125], [Z(290), 0.0129]], TUBE, 24);
  // link between cap and barrel, the clamp in front of the fore-end with its sling tab
  plate(K, metal, px([[381.6, 457], [383, 462.4], [383, 467], [374.6, 467], [374.6, 462.4], [371, 459.6, 0.004], [371, 457]]), 0.0138, 0, 0.0018);
  turn(K, metal, hq ? [[Z(302.2), 0.0142], [Z(301.8), 0.0158], [Z(298.6), 0.0158], [Z(298.2), 0.0172], [Z(292), 0.0172], [Z(291), 0.0184], [Z(289.6), 0.0184]] : [[Z(302), 0.016], [Z(289.6), 0.018]], TUBE, 26);
  plate(K, metal, px([[302, 456.8], [302, 466], [291, 466], [291, 456.8]]), 0.0185, 0, 0.0022);
  K.fine(() => {
    turn(K, edge, [[Z(305.2), 0.0135], [Z(305), 0.0153], [Z(302.6), 0.0153], [Z(302.4), 0.0135]], TUBE, 24);
    plate(K, edge, TAB, 0.0115, 0, 0.0012);
    K.cylinder(edge, 0.003, 0.003, 0.0215, 0, 0.0415, Z(296.5), 'x', 14); K.cylinder(inset, 0.0016, 0.0016, 0.022, 0, 0.0415, Z(296.5), 'x', 6);
    K.torus(edge, 0.0056, 0.0013, 0, Y(481.6), Z(303.6), 6, 16).rotation.y = Math.PI / 2;
  });

  // ---- trigger group and pistol grip
  if (hq) plate(K, metal, GUARD, 0.0125, 0, 0.0016, [GUARD_HOLE]); else { K.box(metal, 0.0125, 0.0045, 0.058, 0, Y(483.4), Z(151)); K.box(metal, 0.0125, 0.0045, 0.054, 0, Y(478), Z(171)).rotation.x = 0.5; }
  plate(K, edge, TRIGGER, 0.0075, 0, 0.0016);
  plate(K, poly, BLOCK, 0.0335, 0, 0.0085);
  const RK = 0.367, GY = -0.0544, GZ = 0.0058, base = [[0.036, 0.0142, -0.0245, 0.0185], [0.022, 0.0154, -0.0252, 0.0202], [0, 0.0163, -0.0252, 0.0232], [-0.02, 0.0166, -0.0254, 0.0262], [-0.036, 0.0166, -0.0262, 0.0268]];
  const mix = (u) => { let i = 0; while (i < base.length - 2 && u < base[i + 1][0]) i++; const a = base[i], b = base[i + 1], t = (u - a[0]) / (b[0] - a[0]); return a.map((v, j) => j ? v + (b[j] - v) * t : u); };
  const sec = ([u, w, f, b], d = 0) => soft([[-w + d, f + d, w * 0.75], [w - d, f + d, w * 0.75], [w - d, b - d, w * 0.95], [-w + d, b - d, w * 0.95]], 0, hq ? 3 : 1, false, true).map(([x, v]) => [x, +(GY + u * Math.cos(RK) + v * Math.sin(RK) * 0.4).toFixed(5), +(GZ - u * Math.sin(RK) + v).toFixed(5)]);
  const gr = [sec(mix(0.036), hq ? 0.0008 : 0)];
  if (hq) for (let i = 0; i < 12; i++) { const u = 0.0245 - i * 0.0046; gr.push(sec(mix(u + 0.0015), 0.001), sec(mix(u + 0.0009)), sec(mix(u - 0.0015)), sec(mix(u - 0.0021), 0.001)); }
  gr.push(sec(mix(-0.036)));
  loft(K, poly, gr, 0.6);
  // flared foot of the grip
  const foot = (u, w, f, b) => sec([u, w, f, b]);
  loft(K, stock, hq ? [foot(-0.0315, 0.0166, -0.0256, 0.0266), foot(-0.034, 0.0176, -0.029, 0.0276), foot(-0.0395, 0.0184, -0.0392, 0.0276), foot(-0.0415, 0.018, -0.0398, 0.0266), foot(-0.0428, 0.0165, -0.038, 0.0245)] : [foot(-0.034, 0.0176, -0.028, 0.0276), foot(-0.042, 0.018, -0.038, 0.026)], 0.6);
  K.fine(() => {
    for (const s of S) { pin(0.0166, Y(474.5), Z(131), 0.0032, s); K.cylinder(edge, 0.0036, 0.0036, 0.0016, s * 0.0153, Y(473), Z(137.4), 'x', 14); }
    K.cylinder(edge, 0.0042, 0.0042, 0.0375, 0, Y(476.6), Z(138.2), 'x', 16); K.cylinder(inset, 0.0024, 0.0024, 0.0379, 0, Y(476.6), Z(138.2), 'x', 12);   // cross-bolt safety
  });

  // ---- stock: tube on its collar, the sleeve that slides on it, cheek piece, butt
  const slope = Math.atan2(27.1, 98), mid = (x) => 468.4 + (118 - x) * 27.1 / 98;
  const pipe = (mat, r, a, b, d = [0, 0], n = 22) => { const za = Z(a) + d[0], zb = Z(b) + d[0], ya = Y(mid(a)) + d[1], yb = Y(mid(b)) + d[1], o = K.cylinder(mat, r, r, Math.hypot(zb - za, yb - ya), 0, (ya + yb) / 2, (za + zb) / 2, 'z', n); o.rotation.x += slope; return o; };
  pipe(barrel, 0.0084, 121, 62); pipe(metal, 0.0122, 120, 115.4);
  K.fine(() => { pipe(edge, 0.0128, 118.6, 117.6); for (let i = 0; i < 4; i++) { const x = 109 - i * 5.5, o = K.cylinder(inset, 0.002, 0.002, 0.0172, 0, Y(mid(x)), Z(x), 'x', 10); o.castShadow = false; } });
  pipe(metal, 0.0106, 78, 19, IN); pipe(metal, 0.0122, 79.4, 74, IN);
  K.fine(() => { pipe(edge, 0.0127, 75.4, 74.6, IN); pipe(edge, 0.0127, 78.8, 78, IN); });
  plate(K, stock, CHEEK, 0.0385, 0, 0.009);
  K.fine(() => {
    for (const s of S) {
      plate(K, poly, INLAY, 0.0016, s * 0.0191, 0.0006); plate(K, metal, LATCH, 0.004, s * 0.0195, 0.0013);
      const l = [Z(60.6) + IN[0], Y(477.2) + IN[1]]; pin(0.0218, l[1], l[0], 0.0036, s);
      K.cylinder(edge, 0.0024, 0.0024, 0.0012, s * 0.0201, Y(474) + IN[1], Z(36) + IN[0], 'x', 10);
    }
  });
  plate(K, metal, PLATE, 0.03, 0, 0.0022);
  plate(K, metal, GUSSET, 0.0165, 0, 0.0022, hq ? [EYE] : []);
  for (const s of S) K.box(metal, 0.0045, 0.042, 0.006, s * 0.0085, Y(480.6) + IN[1], Z(22.6) + IN[0], 0.0014);
  plate(K, rubber, BUTT, 0.0405, 0, 0.0065);
  K.fine(() => {
    for (let i = 0; i < 13; i++) { const v = 474 + i * 3.1, bow = 5.6 + 1.05 * Math.sin(Math.min(1, (v - 471) / 38) * Math.PI / 2); K.box(poly, 0.031, 0.0024, 0.0022, 0, Y(v) + IN[1], Z(bow) + IN[0] + 0.0001, 0.0005); }
  });

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    bolt: B.obj, semi: true,
    muzzle: [0, BORE, M0], eject: [0.026, 0.056, -0.195], fore: [0, 0.002, -0.335],
    ud: { grip: { y: -0.05, z: 0.004, rx: -RK, w: 0.033, h: 0.09, d: 0.046 }, port: [0, 0.004, -0.195] },
  };
}
