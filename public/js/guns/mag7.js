// MAG-7 (Techno Arms, 12 gauge): drawn over the measured side view of the real one with the short barrel of the CS2 model,
// ~0.6 m long, no stock. The flat pressed-steel body with its embossed panels and ribs on both sides, the U-shaped rear sight
// bracket, the front sight hump, the vented jacket with the thick plain barrel, the big black pump under the front with
// its round lobe, the trigger ring and the slab-sided pistol grip that holds the 5-round magazine.
//
// userData contract: pump = the black forend (7 cm back when racked, the support hand rides it; its lobe then stands right
// in front of the trigger guard), mag = the magazine in the pistol grip (leaves along the grip: magDir), fore = the arch in
// front of the pump's lobe, grip = right-hand block, eject = the port on the right.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): held up to show its left side, rolled right over to show the ejection port, and back into the aim. Keys: SPIN in twirl.js
const inspect = { dur: 3.75, up: 0.1, back: 0.18, hand: [
  [0, { at: [0.251, -0.19, -0.369], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.06, -0.06, 1] }],
  [0.08, { at: [0.234, -0.238, -0.476], m: [-0.06, 0, -1], u: [0.06, 1, 0], e: [-0.01, -0.1, 0.99] }],
  [0.18, { at: [0.181, -0.241, -0.473], m: [-0.4, 0.02, -0.92], u: [0.17, 0.98, -0.05], e: [0.28, -0.13, 0.95] }],
  [0.28, { at: [0.13, -0.232, -0.488], m: [-0.77, 0.12, -0.63], u: [0.16, 0.99, 0], e: [0.58, -0.28, 0.76] }],
  [0.38, { at: [0.075, -0.187, -0.455], m: [-0.87, 0.16, -0.46], u: [0.14, 0.99, 0.08], e: [0.68, -0.35, 0.65] }],
  [0.48, { at: [0.065, -0.168, -0.443], m: [-0.87, 0.18, -0.46], u: [0.12, 0.98, 0.17], e: [0.66, -0.4, 0.64] }],
  [0.58, { at: [0.063, -0.166, -0.447], m: [-0.88, 0.2, -0.44], u: [0.14, 0.98, 0.17], e: [0.66, -0.41, 0.62] }],
  [0.78, { at: [0.062, -0.163, -0.447], m: [-0.88, 0.22, -0.43], u: [0.14, 0.97, 0.21], e: [0.66, -0.44, 0.61] }],
  [1.18, { at: [0.063, -0.165, -0.446], m: [-0.88, 0.22, -0.43], u: [0.14, 0.97, 0.2], e: [0.66, -0.43, 0.61] }],
  [1.78, { at: [0.062, -0.165, -0.442], m: [-0.87, 0.21, -0.44], u: [0.14, 0.97, 0.19], e: [0.66, -0.43, 0.62] }],
  [1.88, { at: [0.067, -0.162, -0.435], m: [-0.89, 0.18, -0.41], u: [0.08, 0.97, 0.25], e: [0.66, -0.43, 0.61] }],
  [1.98, { at: [0.071, -0.15, -0.424], m: [-0.9, 0.12, -0.43], u: [-0.02, 0.95, 0.31], e: [0.67, -0.4, 0.62] }],
  [2.08, { at: [0.076, -0.132, -0.432], m: [-0.88, 0.05, -0.47], u: [-0.22, 0.83, 0.51], e: [0.71, -0.41, 0.58] }],
  [2.13, { at: [0.079, -0.122, -0.45], m: [-0.87, 0.06, -0.49], u: [-0.3, 0.72, 0.62], e: [0.76, -0.4, 0.51] }],
  [2.18, { at: [0.082, -0.105, -0.432], m: [-0.81, 0.04, -0.59], u: [-0.47, 0.56, 0.68], e: [0.8, -0.3, 0.53] }],
  [2.23, { at: [0.086, -0.075, -0.449], m: [-0.81, 0.06, -0.59], u: [-0.57, 0.2, 0.8], e: [0.84, -0.2, 0.5] }],
  [2.28, { at: [0.085, -0.041, -0.454], m: [-0.79, 0.09, -0.6], u: [-0.59, -0.36, 0.73], e: [0.89, -0.15, 0.44] }],
  [2.33, { at: [0.088, -0.034, -0.445], m: [-0.77, 0.12, -0.63], u: [-0.58, -0.55, 0.61], e: [0.89, -0.16, 0.43] }],
  [2.38, { at: [0.081, -0.021, -0.422], m: [-0.72, 0.12, -0.68], u: [-0.58, -0.65, 0.5], e: [0.89, -0.16, 0.43] }],
  [2.48, { at: [0.08, -0.009, -0.404], m: [-0.67, 0.11, -0.73], u: [-0.59, -0.68, 0.44], e: [0.88, -0.17, 0.45] }],
  [2.63, { at: [0.081, -0.002, -0.395], m: [-0.65, 0.11, -0.76], u: [-0.61, -0.67, 0.43], e: [0.87, -0.19, 0.46] }],
  [2.78, { at: [0.083, -0.005, -0.399], m: [-0.65, 0.11, -0.75], u: [-0.61, -0.67, 0.42], e: [0.87, -0.19, 0.46] }],
  [2.88, { at: [0.082, -0.029, -0.427], m: [-0.68, 0.08, -0.73], u: [-0.62, -0.59, 0.51], e: [0.87, -0.18, 0.46] }],
  [2.93, { at: [0.089, -0.05, -0.442], m: [-0.68, 0.04, -0.73], u: [-0.7, -0.34, 0.63], e: [0.83, -0.2, 0.51] }],
  [2.98, { at: [0.086, -0.077, -0.468], m: [-0.69, 0.01, -0.72], u: [-0.72, -0.15, 0.68], e: [0.82, -0.22, 0.53] }],
  [3.08, { at: [0.089, -0.129, -0.49], m: [-0.67, -0.04, -0.74], u: [-0.67, 0.45, 0.58], e: [0.66, -0.34, 0.67] }],
  [3.18, { at: [0.099, -0.224, -0.475], m: [-0.62, -0.07, -0.78], u: [-0.18, 0.98, 0.05], e: [0.46, -0.16, 0.87] }],
  [3.28, { at: [0.134, -0.239, -0.466], m: [-0.55, -0.05, -0.83], u: [-0.01, 1, -0.06], e: [0.4, -0.11, 0.91] }],
  [3.38, { at: [0.173, -0.246, -0.469], m: [-0.41, -0.05, -0.91], u: [0.04, 1, -0.07], e: [0.27, -0.1, 0.96] }],
  [3.48, { at: [0.201, -0.249, -0.471], m: [-0.27, -0.05, -0.96], u: [0.08, 0.99, -0.07], e: [0.16, -0.07, 0.98] }],
  [3.58, { at: [0.225, -0.252, -0.473], m: [-0.13, -0.04, -0.99], u: [0.13, 0.99, -0.06], e: [0.06, -0.05, 1] }],
  [3.75, { at: [0.251, -0.19, -0.369], m: [-0.02, -0.06, -1], u: [0, 1, -0.06], e: [-0.06, -0.06, 1] }],
] };
export const view = { pos: [0.19, -0.2, -0.475], inspect };
export const dims = { overall: 0.6, barrel: 0.32 };

const BORE = 0.054, FRONT = -0.308, MUZZLE = -0.452, S = [-1, 1];

// a corner polygon with rounded corners: [z, y, radius]. A convex corner tighter than the bevel stays sharp (the bevel rounds it)
// (the smaller the radius, the fewer the steps; low: only big corners are cut, once)
function soft(pts, bevel = 0, low = false, hole = false) {
  const n = pts.length, out = []; let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = p[2] || 0;
    let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const convex = ((ay * bx - ax * by) * area > 0) !== hole, half = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))) / 2;
    if (!r || half > 1.5 || (low && r < 0.012) || (convex && r <= bevel * 1.1)) { out.push([p[0], p[1]]); continue; }
    const t = Math.min(r / Math.tan(half), la * 0.48, lb * 0.48), R = t * Math.tan(half);
    const mx = ax + bx, my = ay + by, ml = Math.hypot(mx, my), d = R / Math.sin(half), cx = p[0] + mx / ml * d, cy = p[1] + my / ml * d;
    let a0 = Math.atan2(p[1] + ay * t - cy, p[0] + ax * t - cx), da = Math.atan2(p[1] + by * t - cy, p[0] + bx * t - cx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const m = low ? 1 : Math.max(1, Math.round(Math.max(1.2, Math.min(4.5, r * 400)) * Math.min(1.5, Math.abs(da))));
    for (let j = 0; j <= m; j++) out.push([+(cx + Math.cos(a0 + da * j / m) * R).toFixed(5), +(cy + Math.sin(a0 + da * j / m) * R).toFixed(5)]);
  }
  return out;
}
// side profile from a corner polygon, its bevel cut out of the outline
const plate = (K, mat, pts, w, x, bevel, holes = []) => K.profile(mat, soft(pts, K.hq ? bevel : 0, !K.hq), w, x, bevel, holes.map(h => soft(h, 0, !K.hq, true)), { exact: true });
// a cross section [x, y] extruded along the gun from z0 (front) to z1
function section(K, mat, pts, z0, z1, bevel = 0) {
  const bv = K.hq ? bevel : 0, geo = K.geo(`sec${pts.join(';')}|${z0},${z1}`, () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth: z1 - z0 - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, z0 + bv);
    return boxUV(g);
  });
  return K.mesh(geo, mat);
}
// a turned part round the axis (0, y): the outline [radius, z] runs from the bore out to the front rim and back along the
// outside; every step of it keeps its own hard edge
function turned(K, mat, y, line, sides = 28, x = 0) {
  const n = K.hq ? sides : 7, geo = K.geo(`turn${y},${x},${line.join(';')}`, () => {
    const pos = [], nor = [], idx = [];
    for (let i = 0; i + 1 < line.length; i++) {
      const [r0, z0] = line[i], [r1, z1] = line[i + 1], l = Math.hypot(r1 - r0, z1 - z0), nr = (z1 - z0) / l, nz = (r0 - r1) / l, o = pos.length / 3;
      for (let j = 0; j <= n; j++) {
        const c = Math.cos(j / n * 2 * Math.PI), s = Math.sin(j / n * 2 * Math.PI);
        pos.push(x + r0 * c, y + r0 * s, z0, x + r1 * c, y + r1 * s, z1); nor.push(nr * c, nr * s, nz, nr * c, nr * s, nz);
        if (j < n) { const a = o + j * 2; if (r0) idx.push(a, a + 2, a + 1); if (r1) idx.push(a + 2, a + 3, a + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return boxUV(g);
  });
  return K.mesh(geo, mat);
}

// side outlines (z, y, radius)
const BODY = [[FRONT, 0.075], [FRONT, 0.0285, 0.003], [-0.222, 0.0175], [-0.092, 0.0015, 0.01], [0.05, -0.001, 0.012], [0.106, 0.0195, 0.02], [0.139, 0.0295], [0.139, 0.0685], [0.034, 0.0745, 0.03]];
const SHEET = [[-0.303, 0.0705, 0.002], [0.033, 0.0705, 0.002], [0.071, 0.033, 0.004], [0.071, 0.0115, 0.004], [0.047, 0.0035, 0.006], [-0.09, 0.006, 0.01], [-0.303, 0.0335, 0.002]];
const PANEL_A = [[-0.196, 0.0675, 0.003], [-0.1515, 0.0675, 0.005], [-0.1365, 0.0415, 0.003], [-0.196, 0.0415, 0.003]];
const PANEL_B = [[-0.1345, 0.0675, 0.004], [-0.078, 0.0675, 0.005], [-0.0625, 0.0415, 0.003], [-0.1195, 0.0415, 0.004]];
const PUMP = [[-0.308, 0.05, 0.005], [-0.308, 0.004, 0.006], [-0.262, 0.001, 0.03], [-0.236, -0.0085, 0.045], [-0.2165, -0.0385, 0.035], [-0.2, -0.0525, 0.022], [-0.1735, -0.0485, 0.024], [-0.1615, -0.02, 0.04], [-0.161, 0.028, 0.012], [-0.17, 0.0455, 0.004], [-0.252, 0.0525, 0.03]];
const BLOCK = [[-0.312, 0.0515, 0.004], [-0.312, 0.001, 0.005], [-0.272, 0.001, 0.005], [-0.259, 0.016, 0.004], [-0.266, 0.0515, 0.004]];
const GRIP = [[-0.0455, 0.001], [-0.0435, -0.022, 0.01], [-0.0225, -0.0985, 0.003], [0.0435, -0.1005, 0.004], [0.0225, -0.022, 0.022], [0.031, 0.001]];
const INLAY = [[-0.0265, -0.0095, 0.004], [0.0095, -0.0095, 0.004], [0.0315, -0.093, 0.003], [-0.0045, -0.092, 0.003]];
// the trigger ring: an oval, its upper part inside the mounting plate
const oval = (rz, ry, n) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [-0.0647 + Math.cos(a) * rz, -0.0165 + Math.sin(a) * ry]; });
const TRIGGER = [[-0.0575, 0.001], [-0.058, -0.0095, 0.01], [-0.0665, -0.0235, 0.003], [-0.0705, -0.0225, 0.002], [-0.0665, -0.0095, 0.01], [-0.0685, 0.001]];
const SIGHT = [[0.02, 0.0725], [0.044, 0.079, 0.012], [0.096, 0.096, 0.005], [0.1255, 0.096, 0.004], [0.1275, 0.07]];
const SIGHT_HOLE = [[0.079, 0.0795, 0.003], [0.1, 0.0895, 0.004], [0.1185, 0.0895, 0.003], [0.1185, 0.0795, 0.003]];
const TILT = 0.272, at = (v, u) => [-0.014 - u * Math.sin(TILT) + v, u * Math.cos(TILT) - 0.004 + 0.02 * v];   // along the grip: v back, u up

// lettering on the body (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8'; ctx.font = 'italic bold 34px sans-serif'; ctx.fillText('MAG-7', 4, 34);
    ctx.font = '14px monospace'; ctx.fillText('TECHNO ARMS  12 GA', 4, 56);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.056, 0.014), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false }), 0.0247, 0.0195, -0.03);
    label.rotation.y = Math.PI / 2; label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, edge, inset } = P;
  const sheet = P.M('#36393e', 'paint'), press = P.M('#42464c', 'paint'), poly = P.M('#27292b', 'polymer'), metal = P.M('#42454b', 'metal'), red = P.M('#983527', 'polymer');
  const pin = (z, y, x, r = 0.0042, s = 0) => { for (const q of s ? [s] : S) { K.cylinder(edge, r, r, 0.0024, q * x, y, z, 'x', 14); K.cylinder(inset, r * 0.45, r * 0.45, 0.0028, q * x, y, z, 'x', 6); } };
  // a pressed rib / panel standing out of the sheet on side s
  const boss = (s, pts, h = 0.0024) => plate(K, press, pts, 0.01, s * (0.0245 + h - 0.005), h * 0.95);
  const rib = (s, z0, z1, y0, y1, slant = 0) => { const r = (y1 - y0) * 0.46; boss(s, [[z0, y1, r], [z1 - slant, y1, r], [z1, y0, r], [z0, y0, r]]); };

  // ---- body: the box, the outer sheet on each side with its slanted rear edge, the top strip, the end cap
  plate(K, sheet, BODY, 0.046, 0, 0.0055);
  for (const s of S) plate(K, sheet, SHEET, 0.004, s * 0.0225, 0.0011);
  K.box(press, 0.027, 0.003, 0.29, 0, 0.0747, -0.142, 0.0012);
  plate(K, poly, [[0.1375, 0.0705, 0.004], [0.1465, 0.069, 0.004], [0.1465, 0.0305, 0.004], [0.1375, 0.0265, 0.003]], 0.0475, 0, 0.003);
  K.fine(() => {
    plate(K, metal, [[0.143, 0.0635], [0.1495, 0.062, 0.002], [0.1495, 0.0365, 0.002], [0.143, 0.035]], 0.026, 0, 0.0014);         // end plate with its latch and screws
    K.box(inset, 0.0125, 0.0045, 0.0012, 0, 0.0495, 0.1493, 0);
    for (const s of S) { K.cylinder(edge, 0.003, 0.003, 0.0012, s * 0.0095, 0.0425, 0.1497, 'z', 12); K.cylinder(edge, 0.003, 0.003, 0.0012, s * 0.0095, 0.0565, 0.1497, 'z', 12); K.box(inset, 0.0044, 0.0009, 0.0006, s * 0.0095, 0.0425, 0.1504, 0); K.box(inset, 0.0044, 0.0009, 0.0006, s * 0.0095, 0.0565, 0.1504, 0); }
  });

  // pressed panels and ribs
  for (const s of S) {
    if (s < 0) { boss(s, PANEL_A, 0.0032); boss(s, PANEL_B, 0.0032); } else boss(s, PANEL_A.map(([z, y, r]) => [z - 0.004, y, r]), 0.0032);
    rib(s, 0.0755, 0.1295, 0.0475, 0.0565, 0.002); rib(s, 0.086, 0.1295, 0.0335, 0.0425, 0.002);
  }
  rib(-1, -0.048, 0.013, 0.054, 0.0645, 0.007); rib(-1, -0.048, 0.031, 0.0385, 0.049, 0.007);
  rib(-1, -0.2, -0.1385, 0.0305, 0.0365, 0.002); rib(-1, -0.115, -0.0585, 0.0305, 0.0365, 0.002);
  rib(1, -0.013, 0.007, 0.0575, 0.0665, 0.004); rib(1, -0.013, 0.021, 0.0455, 0.0545, 0.004); rib(1, -0.013, 0.037, 0.0335, 0.0425, 0.004);
  // ejection port with the bolt in it (right)
  K.box(inset, 0.0016, 0.03, 0.074, 0.0241, 0.0515, -0.054, 0);
  K.box(edge, 0.0016, 0.0225, 0.0665, 0.0246, 0.0525, -0.0535, 0);
  K.fine(() => {
    K.box(metal, 0.0014, 0.0052, 0.0665, 0.025, 0.0402, -0.0535, 0); K.box(inset, 0.0018, 0.0012, 0.05, 0.0249, 0.0555, -0.0535, 0);
    K.box(press, 0.0032, 0.0022, 0.079, 0.0245, 0.0672, -0.054, 0); K.box(press, 0.0032, 0.0022, 0.079, 0.0245, 0.0358, -0.054, 0);
    // cocking slot with the spring in front (left), its handle and the frame above; plain slot on the right
    for (const s of S) { K.box(inset, 0.0012, 0.0068, 0.072, s * 0.0243, 0.0605, -0.2475, 0); K.box(press, 0.0024, 0.0016, 0.076, s * 0.0247, 0.0648, -0.2475, 0); K.box(press, 0.0024, 0.0016, 0.076, s * 0.0247, 0.0562, -0.2475, 0); }
    K.box(edge, 0.0016, 0.0036, 0.052, -0.0245, 0.0605, -0.2395, 0);
    for (let i = 0; i < 13; i++) K.box(inset, 0.0018, 0.004, 0.0014, -0.0246, 0.0605, -0.264 + i * 0.004, 0);
    pin(-0.0535, 0.0155, 0.0246, 0.0046); pin(0.0145, 0.0155, 0.0246, 0.0046); pin(0.0375, 0.019, 0.0246, 0.0046); pin(0.094, 0.0265, 0.0232, 0.0036);
    // safety lever with its marks, ribbed thumb rest (left)
    plate(K, metal, [[0.008, 0.0215, 0.003], [0.021, 0.0215, 0.003], [0.0195, 0.004, 0.003], [0.0125, 0.004, 0.003]], 0.0055, -0.0268, 0.0014);
    for (let i = 0; i < 4; i++) K.box(press, 0.0026, 0.0035, 0.021, -0.0246, 0.0285 - i * 0.0062, -0.0185 + i * 0.0025, 0);
    K.box(red, 0.0008, 0.0026, 0.0062, -0.0246, 0.0225, -0.0375, 0); K.box(steel, 0.0008, 0.0026, 0.0062, -0.0246, 0.028, -0.0375, 0);
    marking(K);
  });
  K.box(metal, 0.0085, 0.0085, 0.013, -0.0275, 0.0605, -0.2725, 0.002);

  // ---- front: plate, base ring, vented jacket (open ribs over a dark tube), thick plain barrel
  plate(K, metal, [[FRONT - 0.004, 0.0735, 0.003], [FRONT - 0.004, 0.0315, 0.003], [FRONT + 0.004, 0.0315], [FRONT + 0.004, 0.0735]], 0.041, 0, 0.0016);
  turned(K, metal, BORE, hq ? [[0.0195, FRONT - 0.017], [0.0205, FRONT - 0.0165], [0.0224, FRONT - 0.0145], [0.0224, FRONT - 0.008], [0.021, FRONT - 0.0065], [0.021, FRONT - 0.003]] : [[0.018, FRONT - 0.016], [0.0224, FRONT - 0.014], [0.0224, FRONT - 0.003]], 30);
  const J0 = FRONT - 0.078, J1 = FRONT - 0.016;
  turned(K, inset, BORE, [[0.0165, J0 + 0.002], [0.0165, J1]], 20);
  turned(K, metal, BORE, hq ? [[0.0158, J0 - 0.0025], [0.0172, J0 - 0.002], [0.0186, J0], [0.0186, J0 + 0.013], [0.016, J0 + 0.013]] : [[0.0158, J0 - 0.002], [0.0186, J0], [0.0186, J0 + 0.013], [0.016, J0 + 0.013]], 30);
  if (hq) turned(K, metal, BORE, [[0.016, J1 - 0.007], [0.0186, J1 - 0.007], [0.0186, J1]], 30);
  for (let i = 0, n = hq ? 9 : 5; i < n; i++) {
    const c = Math.PI / 2 + i * 2 * Math.PI / n, h = Math.PI / n * 0.56, m = hq ? 3 : 1, o = [], q = [];
    for (let j = 0; j <= m; j++) { const a = c - h + 2 * h * j / m, C = Math.cos(a), D = Math.sin(a); o.push([+(C * 0.0186).toFixed(5), +(BORE + D * 0.0186).toFixed(5)]); q.unshift([+(C * 0.0155).toFixed(5), +(BORE + D * 0.0155).toFixed(5)]); }
    section(K, metal, [...o, ...q], J0 + 0.0125, J1 - (hq ? 0.0065 : 0));
  }
  turned(K, metal, BORE, hq ? [[0.0104, MUZZLE + 0.0012], [0.0114, MUZZLE], [0.0142, MUZZLE], [0.0153, MUZZLE + 0.0012], [0.0153, MUZZLE + 0.0065], [0.0148, MUZZLE + 0.0072], [0.0148, J0]] : [[0.0104, MUZZLE], [0.0151, MUZZLE], [0.0151, J0]], 32);
  if (hq) turned(K, inset, BORE, [[0, MUZZLE + 0.03], [0.0104, MUZZLE + 0.03], [0.0104, MUZZLE + 0.0012]], 24);
  else K.cylinder(inset, 0.0105, 0.0105, 0.001, 0, BORE, MUZZLE, 'z');

  // ---- sights: hump with ears in front, the U-shaped bracket at the back
  plate(K, metal, [[FRONT + 0.001, 0.073], [FRONT + 0.001, 0.081, 0.002], [FRONT + 0.007, 0.0865, 0.003], [FRONT + 0.018, 0.0865, 0.003], [FRONT + 0.03, 0.074]], 0.0185, 0, 0.002);
  K.fine(() => { K.box(inset, 0.0085, 0.0016, 0.011, 0, 0.0862, FRONT + 0.0126, 0); K.box(edge, 0.0024, 0.005, 0.006, 0, 0.0882, FRONT + 0.0115, 0); });
  for (const s of S) plate(K, metal, SIGHT, 0.0036, s * 0.0105, 0.0011, [SIGHT_HOLE]);
  plate(K, metal, [[0.0885, 0.0915], [0.098, 0.0958, 0.003], [0.1245, 0.0958, 0.002], [0.1245, 0.0915]], 0.021, 0, 0.0012);
  K.fine(() => {
    K.box(metal, 0.021, 0.0025, 0.055, 0, 0.0738, 0.0955, 0);
    for (const s of S) K.box(metal, 0.0078, 0.0045, 0.0034, s * 0.0056, 0.0975, 0.1228, 0);                    // rear notch
    K.cylinder(edge, 0.0024, 0.0024, 0.027, 0, 0.0762, 0.0765, 'x', 10);
  });

  // ---- trigger ring, trigger, grip with its rubber inlays, the dark shaft under it
  K.box(metal, 0.022, 0.0052, 0.05, 0, -0.0005, -0.0645, 0.0014);
  plate(K, metal, oval(0.0252, 0.0185, hq ? 30 : 10), 0.0115, 0, 0.0014, [oval(0.0205, 0.0136, hq ? 26 : 8)]);
  plate(K, edge, TRIGGER.map(([z, y, q]) => [z + 0.002, y, q]), 0.0075, 0, 0.0016);
  plate(K, poly, GRIP, 0.037, 0, 0.0075);
  K.box(inset, 0.0305, 0.0016, 0.052, 0, -0.1, 0.0105, 0);
  for (const s of S) plate(K, sheet, INLAY, 0.0042, s * 0.0174, 0.0012);
  K.fine(() => {
    for (const s of S) {
      for (let i = 0; i < 9; i++) { const [z, y] = at(0.0005, -0.021 - i * 0.0072); K.box(inset, 0.0012, 0.0011, 0.0285, s * 0.0193, y, z, 0); }
      plate(K, metal, [[0.0105, -0.0815, 0.002], [0.0285, -0.0815, 0.002], [0.0315, -0.0955, 0.002], [0.0135, -0.0955, 0.002]], 0.0034, s * 0.0186, 0.001);
      K.cylinder(edge, 0.0052, 0.0052, 0.0014, s * 0.0195, -0.0145, -0.0085, 'x', 18);
    }
    for (let i = 0; i < 6; i++) { const [z, y] = at(0.0268, -0.045 - i * 0.0085); K.box(inset, 0.02, 0.0014, 0.0016, 0, y, z, 0); }
    K.box(metal, 0.0145, 0.009, 0.009, 0, -0.094, -0.0225, 0.0016);                                            // magazine catch in front of the grip
  });

  // ---- pump: the animated forend (it wraps the lower half of the body)
  const PY = 0.008, PZ = -0.25, Pm = K.group(0, PY, PZ, { abs: true });
  plate(Pm, poly, PUMP, 0.0575, 0, 0.0172);
  plate(Pm, poly, BLOCK, 0.0585, 0, 0.0035);
  Pm.fine(() => {
    for (const s of S) {
      plate(Pm, poly, [[-0.263, 0.0465, 0.003], [-0.18, 0.0395, 0.003], [-0.1735, 0.0255, 0.004], [-0.179, 0.0195, 0.004], [-0.256, 0.0185, 0.004]], 0.005, s * 0.0274, 0.0014);
      plate(Pm, sheet, [[-0.305, 0.036, 0.003], [-0.2875, 0.036, 0.003], [-0.2875, 0.0095, 0.003], [-0.305, 0.0095, 0.003]], 0.004, s * 0.0282, 0.0011);
      for (let i = 0; i < 3; i++) Pm.box(inset, 0.001, 0.0011, 0.062, s * 0.0298, 0.0375 - i * 0.0052, -0.222, 0).rotation.x = -0.075;
      Pm.cylinder(metal, 0.0036, 0.0036, 0.0016, s * 0.0297, 0.0245, -0.1835, 'x', 14); Pm.cylinder(inset, 0.0018, 0.0018, 0.002, s * 0.0297, 0.0245, -0.1835, 'x', 6);
    }
    for (let i = 0; i < 5; i++) Pm.box(inset, 0.034, 0.0012, 0.0022, 0, 0.0028 - i * 0.0004, -0.297 + i * 0.0085, 0);
  });

  // ---- magazine: the body inside the grip, the bright foot under it with its dark recess
  const Mg = K.group(0, -0.004, -0.014), m = (v, u) => { const [z, y] = at(v, u); return [z + 0.014, y + 0.004]; };
  const mp = (a, b, u0, u1, r = 0) => [[a, u1], [b, u1], [b, u0], [a, u0]].map(([v, u]) => [...m(v, u), r]);
  plate(Mg, metal, mp(-0.028, 0.0275, -0.122, -0.004), 0.0295, 0, 0.0026);
  plate(Mg, metal, mp(-0.0305, 0.0305, -0.1275, -0.122, 0.0025), 0.0335, 0, 0.0015);
  Mg.fine(() => {
    for (const s of S) { plate(Mg, inset, mp(-0.0055, 0.022, -0.1195, -0.099, 0.002), 0.002, s * 0.0141, 0); Mg.box(edge, 0.0016, 0.014, 0.0028, s * 0.0149, ...m(0.0082, -0.1125).reverse(), 0).rotation.x = -TILT; }
    Mg.cylinder(red, 0.0099, 0.0099, 0.046, 0, 0.0035, 0.002, 'z', 16); Mg.cylinder(steel, 0.0103, 0.0103, 0.008, 0, 0.0035, 0.027, 'z', 16);
  });

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    pump: Pm.obj, mag: Mg.obj,
    muzzle: [0, BORE, MUZZLE], eject: [0.03, 0.0525, -0.054], fore: [0, 0.0015, -0.268],
    ud: { grip: { y: -0.056, z: 0.002, rx: -TILT, w: 0.037, h: 0.095, d: 0.06 }, magHand: [-0.004, -0.112, 0.036], magDir: [0, -Math.cos(TILT), Math.sin(TILT)] },
  };
}
