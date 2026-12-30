// SCAR-20 (FN SCAR 20S, 7.62): drawn over the measured side view of the real one with the stock, the deep fore-end and the
// scope of the CS2 model, ~1.03 m long. The tan monolithic upper (its cross section is extruded along the gun: flat
// flanks, slanted shoulders, the rail on top) with the open window behind the front post, the black rails on the fore-end,
// the tan lower with the flared magazine well, the skeleton precision stock with the raised cheek piece and the tall butt
// plate, the stepped barrel with a three-prong flash hider and the big scope in its one-piece mount.
//
// userData contract: bolt = the charging handle on the left of the upper (side draw; it rides the bolt carrier, so it
// cycles with the shots and stays back when the mag runs dry: boltrel + lock), semi = true, mag = the straight 20-round
// magazine, fore = under the bottom rail (support hand), grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, then stood up and rolled over to show the right one; the support hand stays on. Keys: SPIN in twirl.js
const inspect = { dur: 5.05, up: 0.12, back: 0.3, hand: [
  [0, { at: [0.258, -0.2, -0.401], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.05, -0.14, 0.99] }],
  [0.2, { at: [0.196, -0.231, -0.392], m: [-0.14, -0.04, -0.99], u: [0.27, 0.96, -0.07], e: [0.24, -0.09, 0.97] }],
  [0.3, { at: [0.187, -0.215, -0.415], m: [-0.27, -0.01, -0.96], u: [0.24, 0.97, -0.08], e: [0.36, -0.12, 0.93] }],
  [0.4, { at: [0.18, -0.2, -0.449], m: [-0.34, 0, -0.94], u: [0.22, 0.97, -0.07], e: [0.43, -0.13, 0.89] }],
  [0.6, { at: [0.179, -0.186, -0.493], m: [-0.47, 0, -0.88], u: [0.15, 0.99, -0.08], e: [0.56, -0.12, 0.82] }],
  [0.8, { at: [0.166, -0.18, -0.509], m: [-0.54, 0, -0.84], u: [0.17, 0.98, -0.11], e: [0.61, -0.13, 0.78] }],
  [1, { at: [0.164, -0.178, -0.51], m: [-0.55, 0, -0.83], u: [0.18, 0.98, -0.12], e: [0.62, -0.13, 0.77] }],
  [2.5, { at: [0.157, -0.175, -0.513], m: [-0.61, 0, -0.79], u: [0.19, 0.97, -0.15], e: [0.66, -0.14, 0.73] }],
  [3, { at: [0.182, -0.177, -0.516], m: [-0.57, -0.01, -0.82], u: [0.12, 0.99, -0.1], e: [0.63, -0.14, 0.77] }],
  [3.1, { at: [0.197, -0.174, -0.494], m: [-0.44, -0.01, -0.9], u: [0.08, 1, -0.05], e: [0.52, -0.12, 0.84] }],
  [3.2, { at: [0.195, -0.172, -0.461], m: [-0.33, 0, -0.94], u: [-0.07, 1, 0.03], e: [0.42, -0.14, 0.9] }],
  [3.3, { at: [0.19, -0.175, -0.422], m: [-0.21, 0.02, -0.98], u: [-0.31, 0.95, 0.09], e: [0.3, -0.21, 0.93] }],
  [3.4, { at: [0.182, -0.185, -0.381], m: [-0.09, 0.08, -0.99], u: [-0.66, 0.74, 0.12], e: [0.2, -0.35, 0.91] }],
  [3.5, { at: [0.167, -0.178, -0.341], m: [-0.03, 0.13, -0.99], u: [-0.92, 0.37, 0.08], e: [0.23, -0.48, 0.85] }],
  [3.6, { at: [0.154, -0.159, -0.306], m: [0.05, 0.15, -0.99], u: [-0.99, 0.17, -0.03], e: [0.22, -0.53, 0.82] }],
  [3.8, { at: [0.16, -0.148, -0.288], m: [0.08, 0.14, -0.99], u: [-0.99, 0.16, -0.06], e: [0.2, -0.52, 0.83] }],
  [4.1, { at: [0.158, -0.154, -0.3], m: [0.1, 0.17, -0.98], u: [-0.99, 0.12, -0.09], e: [0.2, -0.55, 0.81] }],
  [4.2, { at: [0.152, -0.175, -0.32], m: [0.11, 0.19, -0.98], u: [-0.97, 0.25, -0.07], e: [0.15, -0.54, 0.83] }],
  [4.3, { at: [0.168, -0.192, -0.338], m: [0.09, 0.15, -0.98], u: [-0.77, 0.64, 0.03], e: [0.05, -0.44, 0.89] }],
  [4.4, { at: [0.202, -0.2, -0.354], m: [-0.01, 0.11, -0.99], u: [-0.29, 0.95, 0.11], e: [0.1, -0.29, 0.95] }],
  [4.5, { at: [0.235, -0.204, -0.369], m: [-0.07, 0.09, -0.99], u: [0.07, 0.99, 0.09], e: [0.16, -0.23, 0.96] }],
  [4.6, { at: [0.262, -0.21, -0.384], m: [-0.1, 0.08, -0.99], u: [0.19, 0.98, 0.06], e: [0.17, -0.23, 0.96] }],
  [4.7, { at: [0.278, -0.22, -0.402], m: [-0.11, 0.04, -0.99], u: [0.08, 1, 0.03], e: [0.15, -0.22, 0.96] }],
  [4.8, { at: [0.289, -0.233, -0.423], m: [-0.07, 0.01, -1], u: [-0.06, 1, 0.01], e: [0.1, -0.22, 0.97] }],
  [5.05, { at: [0.258, -0.2, -0.401], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.05, -0.14, 0.99] }],
] };
export const view = { pos: [0.2, -0.215, -0.5], rot: [0, 0, 0], inspect };
export const dims = { overall: 1.03, barrel: 0.51 };

const BORE = 0.055, MUZZLE = -0.775, S = [-1, 1];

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

// cross sections (x, y)
const UPPER = [[-0.025, 0.043], [0.025, 0.043], [0.0255, 0.074], [0.0225, 0.0835], [0.0125, 0.0955], [-0.0125, 0.0955], [-0.0225, 0.0835], [-0.0255, 0.074]];
const DECK = [[-0.024, 0.04], [0.024, 0.04], [0.0255, 0.046], [0.0255, 0.0675], [0.0205, 0.0725], [-0.0205, 0.0725], [-0.0255, 0.0675], [-0.0255, 0.046]];
const BRIDGE = [[-0.0135, 0.0875], [0.0135, 0.0875], [0.0135, 0.093], [0.0115, 0.0955], [-0.0115, 0.0955], [-0.0135, 0.093]];
const FORE = [[-0.0165, 0.0195], [0.0165, 0.0195], [0.0235, 0.0265], [0.0235, 0.046], [-0.0235, 0.046], [-0.0235, 0.0265]];
// side outlines (z, y, radius)
const LOWER = [[0.044, 0.045], [0.044, 0.012, 0.004], [0.036, 0.0, 0.008], [-0.088, -0.002], [-0.1, -0.026, 0.004], [-0.212, -0.026, 0.003], [-0.2085, 0.006, 0.01], [-0.216, 0.018, 0.004], [-0.216, 0.045]];
const LIP = [[-0.0985, -0.0165, 0.002], [-0.0985, -0.029, 0.002], [-0.2145, -0.029, 0.002], [-0.2145, -0.0165, 0.002]];
const GUARD = [[-0.012, 0.002], [-0.012, -0.012], [-0.027, -0.034, 0.012], [-0.094, -0.0345, 0.01], [-0.1, -0.025], [-0.1, 0.002]];
const GUARD_HOLE = [[-0.024, -0.0055, 0.004], [-0.034, -0.0285, 0.007], [-0.088, -0.0285, 0.006], [-0.0915, -0.0055, 0.004]];
const FRAME = [[0.05, 0.079, 0.004], [0.078, 0.079, 0.006], [0.112, 0.036, 0.012], [0.198, 0.034, 0.004], [0.2, -0.05, 0.007], [0.186, -0.062, 0.006], [0.122, -0.06, 0.012], [0.106, -0.022, 0.03], [0.074, 0.003, 0.012], [0.05, 0.001, 0.003]];
const FRAME_HOLE = [[0.064, 0.0625, 0.004], [0.072, 0.0625, 0.004], [0.102, 0.024, 0.008], [0.1, 0.0, 0.008], [0.086, 0.0145, 0.008], [0.064, 0.0185, 0.006]];
const CHEEK = [[0.0605, 0.1085, 0.007], [0.167, 0.1125, 0.01], [0.1985, 0.069, 0.006], [0.186, 0.0625, 0.004], [0.096, 0.0655, 0.008], [0.0605, 0.0985, 0.003]];
const BUTT = [[0.2125, 0.072, 0.012], [0.2435, 0.072, 0.015], [0.2475, 0.01, 0.12], [0.251, -0.106, 0.016], [0.2175, -0.106, 0.014], [0.2125, -0.04, 0.05]];

const RAKE = 0.3, at = (v, u) => [-u * Math.sin(RAKE) + v * Math.cos(RAKE), -0.057 + u * Math.cos(RAKE) + v * Math.sin(RAKE)];
const GRIP = [[-0.021, 0.069], [0.022, 0.061], [0.0215, 0.038, 0.014], [0.0265, 0.02, 0.02], [0.0225, -0.02, 0.04], [0.031, -0.05, 0.012], [0.029, -0.057, 0.003], [-0.026, -0.057, 0.004], [-0.0285, -0.045, 0.006], [-0.0205, -0.034, 0.007],
  [-0.0275, -0.021, 0.0085], [-0.0195, -0.0095, 0.007], [-0.0265, 0.003, 0.0085], [-0.0185, 0.0145, 0.007], [-0.0245, 0.0255, 0.0085], [-0.0185, 0.04, 0.012]].map(([v, u, r]) => [...at(v, u), r]);

// lettering on the receiver's left side (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#d9d2c2'; ctx.fillRect(4, 8, 156, 44);
    ctx.fillStyle = '#26231e'; ctx.font = 'bold 22px monospace'; ctx.fillText('SCAR-20', 14, 30);
    ctx.font = '13px monospace'; ctx.fillText('7.62x51  H-20413', 14, 46);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.056, 0.014), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false }), -0.0258, 0.0575, 0.002);
    label.rotation.y = -Math.PI / 2; label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { edge, inset } = P;
  const tan = P.M('#7a6750', 'paint'), tan2 = P.M('#6d5c48', 'polymer'), poly = P.M('#2b2d30', 'polymer'), metal = P.M('#27292c', 'paint'), dark = P.M('#34373b', 'metal');
  const glass = P.lens('#1f3440', '#0a1518');
  const pin = (z, y, x, r = 0.0036, m = dark) => { for (const s of S) { K.cylinder(m, r, r, 0.0016, s * x, y, z, 'x', 14); K.cylinder(inset, r * 0.5, r * 0.5, 0.0022, s * x, y, z, 'x', 6); } };
  // cross teeth of a rail: up (y), down or on the side
  const teeth = (z0, z1, dx, dy, x, y, step = 0.01, mat = metal) => K.fine(() => { const n = Math.round((z1 - z0) / step); for (let i = 0; i < n; i++) K.box(mat, dx, dy, step * 0.54, x, y, z0 + (i + 0.5) * (z1 - z0) / n, 0); });

  // ---- upper: receiver, the open fore-end deck, the bridge over the window, the front post
  const FRONT = -0.52, WIN = -0.408;
  section(K, tan, UPPER, WIN, 0.044, 0.0012);
  section(K, tan, DECK, FRONT, WIN, 0.0012);
  section(K, tan, BRIDGE, FRONT + 0.004, WIN + 0.004);
  plate(K, tan, [[FRONT, 0.07], [FRONT, 0.095, 0.002], [FRONT + 0.023, 0.095], [FRONT + 0.023, 0.07]], 0.038, 0, 0.002);
  section(K, poly, FORE, FRONT + 0.004, -0.2165, 0.001);
  // top, side and bottom rails
  K.box(metal, 0.0155, 0.0045, 0.562, 0, 0.0975, -0.238, 0); K.box(metal, 0.021, hq ? 0.0022 : 0.0055, 0.562, 0, hq ? 0.1003 : 0.102, -0.238, 0);
  teeth(FRONT + 0.001, 0.043, 0.021, 0.0036, 0, 0.1031, 0.0125);
  for (const s of S) {
    K.box(metal, 0.004, 0.0215, 0.172, s * 0.0265, 0.0585, -0.425, 0.0012);
    teeth(-0.51, -0.34, 0.0036, 0.0215, s * 0.0302, 0.0585, 0.0131, dark);
  }
  K.box(metal, 0.0205, 0.005, 0.296, 0, 0.018, -0.369, 0);
  teeth(FRONT + 0.004, -0.222, 0.0205, 0.0036, 0, 0.0141, 0.0125);

  // ---- barrel: gas block in the window, step, flash hider with three prongs
  K.cylinder(inset, 0.0165, 0.0165, 0.0016, 0, BORE, FRONT - 0.0002, 'z', 28);
  K.fine(() => K.torus(tan, 0.0172, 0.0016, 0, BORE, FRONT, 6, 26));
  turned(K, metal, BORE, [[0.0105, FRONT - 0.118], [0.0112, FRONT - 0.1165], [0.0112, FRONT + 0.02]], 22);
  turned(K, metal, BORE, [[0.0092, MUZZLE + 0.112], [0.0092, FRONT - 0.118], [0.0105, FRONT - 0.118]], 20);
  turned(K, dark, BORE, hq ? [[0.0085, MUZZLE + 0.058], [0.0122, MUZZLE + 0.056], [0.0132, MUZZLE + 0.0585], [0.0132, MUZZLE + 0.066], [0.0118, MUZZLE + 0.067], [0.0118, MUZZLE + 0.073], [0.0132, MUZZLE + 0.074], [0.0132, MUZZLE + 0.08],
    [0.0112, MUZZLE + 0.082], [0.0112, MUZZLE + 0.097], [0.0128, MUZZLE + 0.0985], [0.0128, MUZZLE + 0.107], [0.0114, MUZZLE + 0.112], [0.0092, MUZZLE + 0.112]] : [[0.0128, MUZZLE + 0.056], [0.0128, MUZZLE + 0.11], [0.009, MUZZLE + 0.112]], 20);
  K.cylinder(inset, 0.0068, 0.0068, 0.001, 0, BORE, MUZZLE + 0.0565, 'z', 16);
  for (let i = 0; i < 3; i++) {
    const c = Math.PI / 2 + i * 2 * Math.PI / 3, h = 0.74, m = hq ? 4 : 1, o = [], n = [];
    for (let j = 0; j <= m; j++) { const a = c - h + 2 * h * j / m; o.push([+(Math.cos(a) * 0.0121).toFixed(5), +(BORE + Math.sin(a) * 0.0121).toFixed(5)]); n.unshift([+(Math.cos(a) * 0.0078).toFixed(5), +(BORE + Math.sin(a) * 0.0078).toFixed(5)]); }
    section(K, dark, [...o, ...n], MUZZLE, MUZZLE + 0.059, 0.0008);
  }
  K.box(metal, 0.024, 0.017, 0.034, 0, 0.0795, -0.424, 0.002);                        // gas block seen through the window
  K.cylinder(dark, 0.0058, 0.0058, 0.012, 0, 0.0795, -0.444, 'z', 14);

  // ---- lower: magazine well with its lip, trigger guard, trigger, grip
  plate(K, tan2, LOWER, 0.044, 0, 0.003);
  plate(K, tan2, LIP, 0.049, 0, 0.0022);
  K.fine(() => K.box(inset, 0.034, 0.001, 0.088, 0, -0.0289, -0.1545, 0));                 // the dark opening of the well
  plate(K, tan2, GUARD, 0.013, 0, 0.002, [GUARD_HOLE]);
  plate(K, dark, [[-0.05, 0.002], [-0.0475, -0.012, 0.012], [-0.0565, -0.0265, 0.002], [-0.0605, -0.025], [-0.0545, -0.012, 0.01], [-0.0605, 0.002]], 0.0075, 0, 0.0015);
  plate(K, poly, GRIP, 0.034, 0, 0.0062);
  K.fine(() => {
    for (let i = 0; i < 7; i++) { const [z, y] = at(0.0045, 0.026 - i * 0.0095); for (const s of S) K.box(inset, 0.0012, 0.0014, 0.03, s * 0.0168, y, z, 0).rotation.x = -RAKE; }
    const [bz, by] = at(0.002, -0.0575); K.box(metal, 0.029, 0.003, 0.05, 0, by, bz, 0.0012).rotation.x = -RAKE;
  });

  // ---- receiver details
  K.box(inset, 0.0012, 0.0075, 0.112, -0.0255, 0.0655, -0.1715, 0);                        // charging-handle slot, left
  K.box(inset, 0.0014, 0.017, 0.072, 0.0252, 0.0605, -0.075, 0);                          // ejection port, right
  K.fine(() => {
    K.box(dark, 0.0014, 0.0135, 0.066, 0.0256, 0.0605, -0.075, 0);
    K.box(inset, 0.0012, 0.0075, 0.1, 0.0255, 0.0655, -0.2, 0);
    plate(K, metal, [[-0.028, 0.049, 0.003], [-0.0145, 0.053, 0.004], [-0.0145, 0.069, 0.004], [-0.034, 0.069, 0.003]], 0.008, 0.0275, 0.0016);   // brass deflector
    for (const s of S) {
      K.box(inset, 0.0008, 0.0011, 0.252, s * 0.0255, 0.0452, -0.086, 0);                 // seam between the upper and the lower
      for (const z of [-0.385, -0.371]) K.cylinder(inset, 0.0034, 0.0034, 0.001, s * 0.0181, 0.0885, z, 'x', 14).rotation.z = Math.PI / 2 + s * 0.88;
      for (const z of [-0.33, 0.028]) { K.cylinder(dark, 0.003, 0.003, 0.0012, s * 0.0255, 0.0705, z, 'x', 12); K.cylinder(inset, 0.0014, 0.0014, 0.0018, s * 0.0255, 0.0705, z, 'x', 6); }
      // side rail bolts
      for (const z of [-0.497, -0.425, -0.353]) K.cylinder(edge, 0.0042, 0.0042, 0.0022, s * 0.0312, 0.0585, z, 'x', 10);
      // pressed panel on the magazine well, its rim
      plate(K, tan2, [[-0.112, 0.033, 0.004], [-0.119, -0.012, 0.004], [-0.198, -0.012, 0.004], [-0.198, 0.033, 0.004]], 0.004, s * 0.0212, 0.0012);
      // selector: disc and lever
      K.cylinder(dark, 0.0082, 0.0082, 0.0028, s * 0.0224, 0.0195, -0.012, 'x', 20);
      K.box(dark, 0.0042, 0.0062, 0.026, s * 0.0246, 0.0225, -0.0215, 0).rotation.x = 0.28;
      for (const [r, a] of [[0.0125, 0.5], [0.0125, 1.4]]) K.cylinder(inset, 0.0012, 0.0012, 0.0012, s * 0.0221, 0.0195 + Math.sin(a) * r, -0.012 + Math.cos(a) * r, 'x', 8);
      K.box(dark, 0.0036, 0.0125, 0.0165, s * 0.0232, 0.006, -0.0905, 0.0014);            // magazine release
      for (let i = 0; i < 4; i++) K.box(inset, 0.001, 0.0105, 0.0012, s * 0.0251, 0.006, -0.0965 + i * 0.004, 0);
    }
    pin(0.032, 0.0325, 0.0222); pin(-0.0725, 0.0325, 0.0222, 0.003); pin(-0.2035, 0.0335, 0.0222, 0.0034);
    plate(K, dark, [[-0.077, 0.029, 0.003], [-0.067, 0.029, 0.003], [-0.068, 0.0075, 0.003], [-0.078, 0.0055, 0.003]], 0.004, -0.0232, 0.0012);   // bolt catch, left
    marking(K);
  });

  // ---- scope in its one-piece mount
  const SY = 0.1435, R = 0.0165, Z = -0.392, OB = 0.0345, EY = 0.0228;
  turned(K, metal, SY, hq ? [[OB * 0.86, Z + 0.012], [OB * 0.88, Z], [OB * 0.97, Z], [OB, Z + 0.0015], [OB, Z + 0.012], [OB * 0.965, Z + 0.013], [OB * 0.965, Z + 0.016], [OB, Z + 0.017], [OB, Z + 0.05], [OB * 0.94, Z + 0.062],
    [R * 1.12, Z + 0.132], [R, Z + 0.142], [R, Z + 0.262], [EY * 0.94, Z + 0.276], [EY, Z + 0.28], [EY, Z + 0.297], [EY * 0.92, Z + 0.298], [EY * 0.92, Z + 0.303], [EY, Z + 0.304], [EY, Z + 0.352], [EY * 0.96, Z + 0.355], [EY * 0.86, Z + 0.355], [EY * 0.84, Z + 0.349]]
    : [[OB * 0.86, Z], [OB, Z], [OB, Z + 0.055], [R, Z + 0.138], [R, Z + 0.262], [EY, Z + 0.278], [EY, Z + 0.355], [EY * 0.86, Z + 0.355]], 22);
  K.cylinder(glass, OB * 0.86, OB * 0.86, 0.001, 0, SY, Z + (hq ? 0.011 : 0.0004), 'z', 24);
  K.cylinder(glass, EY * 0.85, EY * 0.85, 0.001, 0, SY, Z + (hq ? 0.351 : 0.3546), 'z', 24);
  // turret housing with its three caps (up, left, right)
  const TZ = Z + 0.196;
  K.box(metal, 0.036, 0.034, 0.034, 0, SY, TZ, 0.006);
  K.cylinder(metal, 0.0125, 0.0135, 0.012, 0, SY + 0.0205, TZ, 'y', 24); K.cylinder(dark, 0.0142, 0.0142, 0.0145, 0, SY + 0.0325, TZ, 'y', 26);
  for (const s of S) { K.cylinder(metal, 0.0115, 0.0115, 0.008, s * 0.0205, SY, TZ, 'x', 22); K.cylinder(dark, 0.0128, 0.0128, 0.0115, s * 0.0295, SY, TZ, 'x', 24); }
  K.fine(() => {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
      K.box(inset, 0.0011, 0.0105, 0.0014, c * 0.0141, SY + 0.033, TZ + s * 0.0141, 0).rotation.y = -a;
      if (i % 2 === 0) for (const q of S) K.box(inset, 0.0085, 0.0011, 0.0014, q * 0.03, SY + c * 0.0128, TZ + s * 0.0128, 0).rotation.x = Math.PI / 2 - a;
      K.box(inset, 0.0012, 0.0012, 0.0125, c * EY, SY + s * EY, Z + 0.288, 0).rotation.z = a;   // zoom ring
    }
    K.cylinder(edge, 0.0036, 0.0036, 0.0006, 0, SY + 0.0399, TZ, 'y', 12);
    K.box(dark, 0.005, 0.01, 0.007, -0.0045, SY + EY + 0.003, Z + 0.288, 0.0015);
  });
  // mount: base clamped on the rail, two split rings with their screws
  plate(K, metal, [[Z + 0.142, 0.1035], [Z + 0.142, 0.1115, 0.003], [Z + 0.152, 0.119, 0.004], [Z + 0.27, 0.119, 0.004], [Z + 0.28, 0.1115, 0.003], [Z + 0.28, 0.1035]], 0.028, 0, 0.0018, [[[Z + 0.18, 0.1145, 0.003], [Z + 0.215, 0.1145, 0.003], [Z + 0.215, 0.1075, 0.003], [Z + 0.18, 0.1075, 0.003]]]);
  for (const z of [Z + 0.16, Z + 0.246]) {
    K.fine(() => turned(K, dark, SY, [[R, z - 0.0085], [R + 0.004, z - 0.0085], [R + 0.0048, z - 0.0075], [R + 0.0048, z + 0.0075], [R + 0.004, z + 0.0085], [R, z + 0.0085]], 20));
    K.box(dark, 0.024, 0.02, 0.0165, 0, 0.1205, z, 0);
    if (hq) for (const s of S) {
      K.box(dark, 0.0075, 0.0145, 0.0165, s * (R + 0.0062), SY, z, 0);
      K.fine(() => { for (const d of S) K.cylinder(inset, 0.002, 0.002, 0.0008, s * (R + 0.0064), SY + 0.0073, z + d * 0.0045, 'y', 8); K.box(inset, 0.0078, 0.0007, 0.0168, s * (R + 0.0062), SY, z, 0); });
    }
  }
  K.fine(() => { for (const z of [Z + 0.166, Z + 0.252]) { K.cylinder(dark, 0.0058, 0.0058, 0.007, -0.0165, 0.1068, z, 'x', 6); K.cylinder(edge, 0.0028, 0.0028, 0.0076, -0.0165, 0.1068, z, 'x', 10); K.box(dark, 0.005, 0.0072, 0.016, 0.0155, 0.1068, z, 0); } });
  // folded iron sights on the rail
  for (const [z, l] of [[-0.488, 0.034], [0.006, 0.03]]) {
    if (hq) K.box(metal, 0.024, 0.0072, l, 0, 0.1085, z, 0.0016);
    K.fine(() => { K.box(dark, 0.0145, 0.004, l * 0.62, 0, 0.1132, z - 0.002, 0); for (const s of S) K.cylinder(dark, 0.0042, 0.0042, 0.004, s * 0.0125, 0.109, z + l * 0.3, 'x', 14); });
  }

  // ---- stock: hinge plate, skeleton frame, cheek piece on its post, butt plate on two rods
  plate(K, metal, [[0.042, 0.0945, 0.003], [0.053, 0.0945, 0.003], [0.053, 0.004, 0.003], [0.042, 0.004, 0.003]], 0.046, 0, 0.0018);
  plate(K, tan2, FRAME, 0.036, 0, 0.0039, [FRAME_HOLE]);
  plate(K, metal, [[0.054, 0.097, 0.002], [0.062, 0.097], [0.097, 0.0625], [0.19, 0.0585, 0.003], [0.19, 0.0525, 0.003], [0.09, 0.056, 0.006], [0.054, 0.088, 0.003]], 0.031, 0, 0.0014);
  plate(K, tan2, CHEEK, 0.04, 0, 0.0085);
  K.box(metal, 0.018, 0.034, 0.026, 0, 0.0475, 0.149, 0.002);
  for (const y of [0.018, -0.028]) K.cylinder(dark, 0.0062, 0.0062, 0.03, 0, y, 0.205, 'z', 16);
  K.cylinder(dark, 0.0115, 0.0115, 0.0085, 0, -0.005, 0.2065, 'z', 22); K.fine(() => K.cylinder(metal, 0.0045, 0.0045, 0.03, 0, -0.005, 0.205, 'z', 10));
  plate(K, tan2, BUTT, 0.036, 0, 0.0085);
  K.fine(() => {
    for (const s of S) {
      plate(K, tan2, [[0.135, 0.028, 0.003], [0.186, 0.028, 0.003], [0.186, -0.014, 0.003], [0.135, -0.014, 0.003]], 0.005, s * 0.0185, 0.0015);
      plate(K, tan2, [[0.135, -0.0215, 0.003], [0.186, -0.0215, 0.003], [0.182, -0.053, 0.003], [0.133, -0.053, 0.005]], 0.004, s * 0.018, 0.0012);
      K.box(inset, 0.0012, 0.003, 0.034, s * 0.0207, 0.007, 0.16, 0);
      K.cylinder(dark, 0.0065, 0.0065, 0.004, s * 0.0205, -0.037, 0.171, 'x', 18); K.cylinder(inset, 0.003, 0.003, 0.0046, s * 0.0205, -0.037, 0.171, 'x', 6);
      K.cylinder(dark, 0.0036, 0.0036, 0.002, s * 0.0202, -0.037, 0.144, 'x', 14);
      K.cylinder(dark, 0.0036, 0.0036, 0.002, s * 0.0182, 0.07, 0.0585, 'x', 14); K.cylinder(dark, 0.0036, 0.0036, 0.002, s * 0.0182, 0.0095, 0.0585, 'x', 14);
      for (const y of [0.022, 0.05, 0.078]) K.box(dark, 0.0022, 0.0125, 0.0055, s * 0.0232, y, 0.0475, 0.001);   // hinge knuckles
      K.box(inset, 0.0012, 0.0014, 0.075, s * 0.0201, 0.0905, 0.125, 0);
      K.box(inset, 0.0012, 0.01, 0.0045, s * 0.0181, -0.075, 0.231, 0);
    }
    for (let i = 0; i < 13; i++) { const y = 0.05 - i * 0.0115; K.box(inset, 0.023, 0.0016, 0.0014, 0, y, y > 0.01 ? 0.2472 - (y - 0.01) * 0.0645 : 0.2472 + (0.01 - y) * 0.0302, 0); }   // butt plate grooves
  });

  // ---- charging handle on the left: the animated `bolt` (origin = the knob)
  const B = K.group(-0.036, 0.0655, -0.17);
  B.box(dark, 0.0065, 0.0068, 0.02, 0.009, 0, 0.002, 0);
  plate(B, dark, [[-0.013, -0.0055, 0.004], [-0.013, 0.0065, 0.004], [0.012, 0.0065, 0.004], [0.036, 0.0035, 0.003], [0.036, -0.0035, 0.003], [0.012, -0.0055, 0.004]], 0.0055, 0.0045, 0.0016);
  B.cylinder(metal, 0.0068, 0.0076, 0.0135, -0.0055, 0, 0, 'x', 18);
  B.fine(() => { for (const x of [-0.006]) B.cylinder(inset, 0.0076, 0.0076, 0.0008, x, 0, 0, 'x', 14); B.cylinder(edge, 0.0058, 0.0066, 0.0012, -0.0128, 0, 0, 'x', 18); });

  // ---- 20-round magazine: pressed ribs, floor plate, the top round
  const Mg = K.group(0, -0.012, -0.1555);
  const TILT = 0.045, m = (v, u) => [-u * Math.sin(TILT) + v, u + v * Math.sin(TILT)];
  plate(Mg, tan2, [[-0.041, 0.012], [0.041, 0.012], [0.041, -0.108], [-0.041, -0.108]].map(([v, u]) => m(v, u)), 0.031, 0, 0.0035);
  plate(Mg, metal, [[-0.0435, -0.1075, 0.003], [0.0435, -0.1075, 0.003], [0.0435, -0.116, 0.003], [-0.0435, -0.116, 0.003]].map(([v, u, r]) => [...m(v, u), r]), 0.034, 0, 0.002);
  Mg.fine(() => {
    for (const s of S) {
      for (const [a, b] of [[-0.033, -0.018], [-0.011, 0.004], [0.011, 0.0265]]) plate(Mg, tan, [[a, -0.02, 0.004], [b, -0.02, 0.004], [b, -0.1, 0.004], [a, -0.1, 0.004]].map(([v, u, r]) => [...m(v, u), r]), 0.004, s * 0.0158, 0.0012);
      Mg.box(inset, 0.001, 0.0022, 0.006, s * 0.0172, -0.1115, 0.004, 0);
    }
    Mg.cylinder(P.brass, 0.0058, 0.0058, 0.05, 0, 0.0145, 0.01, 'z', 10);
  });

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, MUZZLE], eject: [0.03, 0.0605, -0.075], fore: [0, 0.0125, -0.3],
    ud: { grip: { y: -0.065, z: 0, rx: -RAKE, w: 0.034, h: 0.1, d: 0.046 }, magHand: [-0.01, -0.068, -0.004] }, semi: true,
  };
}
