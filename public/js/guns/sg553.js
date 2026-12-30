// SG 553: the railed SIG with the long polymer handguard. A stamped upper receiver with its slanted tail over a flat lower,
// a rail all along the top with the compact prism sight and its deep sunshade on a riser; the handguard as tall as the
// receiver, vent slots in its upper edges, rows of ribs on the sides, a rail underneath; gas block with the round steel
// regulator and the folded front sight, thin barrel, slotted flash hider; dark ribbed magazine in a collared well, ribbed
// grip, and the carbine stock with its slanted ribs. 0.88 m overall (butt z = +0.237, muzzle z = -0.64).
// Metric kit, origin at the pistol grip (see GUN_STYLE.md).
//
// userData contract: bolt = the bolt carrier with its charging handle on the right (origin at the knob: the draw and the
// empty reload pull it, every shot cycles it), mag = the curved magazine (origin: the top centre), fore = support-hand
// point under the handguard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): turned to show its left side, then rolled right over, the top to the eye, to show the bolt side; the support hand stays on. Keys: SPIN in twirl.js
const inspect = { dur: 4.35, up: 0.12, back: 0.25, hand: [
  [0, { at: [0.246, -0.19, -0.358], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.05, -0.14, 0.99] }],
  [0.18, { at: [0.164, -0.231, -0.383], m: [-0.46, -0.24, -0.86], u: [0.05, 0.95, -0.3], e: [0.46, 0.04, 0.88] }],
  [0.28, { at: [0.131, -0.22, -0.38], m: [-0.6, -0.31, -0.74], u: [-0.06, 0.94, -0.34], e: [0.61, 0.09, 0.79] }],
  [0.38, { at: [0.104, -0.211, -0.374], m: [-0.69, -0.32, -0.65], u: [-0.1, 0.93, -0.35], e: [0.72, 0.12, 0.69] }],
  [0.58, { at: [0.066, -0.184, -0.364], m: [-0.77, -0.34, -0.53], u: [-0.19, 0.93, -0.32], e: [0.82, 0.14, 0.56] }],
  [0.88, { at: [0.053, -0.179, -0.359], m: [-0.82, -0.34, -0.46], u: [-0.15, 0.9, -0.4], e: [0.85, 0.15, 0.5] }],
  [2.48, { at: [0.055, -0.178, -0.363], m: [-0.81, -0.35, -0.47], u: [-0.16, 0.91, -0.39], e: [0.85, 0.15, 0.51] }],
  [2.58, { at: [0.067, -0.161, -0.365], m: [-0.78, -0.37, -0.51], u: [-0.29, 0.93, -0.24], e: [0.81, 0.14, 0.57] }],
  [2.68, { at: [0.084, -0.136, -0.369], m: [-0.71, -0.37, -0.59], u: [-0.48, 0.87, 0.03], e: [0.78, 0.09, 0.62] }],
  [2.78, { at: [0.102, -0.12, -0.368], m: [-0.63, -0.28, -0.72], u: [-0.67, 0.67, 0.33], e: [0.75, 0, 0.66] }],
  [2.98, { at: [0.098, -0.105, -0.401], m: [-0.58, -0.06, -0.8], u: [-0.77, -0.24, 0.6], e: [0.86, -0.08, 0.51] }],
  [3.18, { at: [0.093, -0.106, -0.401], m: [-0.58, -0.07, -0.8], u: [-0.75, -0.28, 0.6], e: [0.86, -0.08, 0.5] }],
  [3.58, { at: [0.096, -0.11, -0.405], m: [-0.58, -0.07, -0.8], u: [-0.77, -0.23, 0.59], e: [0.85, -0.08, 0.52] }],
  [3.68, { at: [0.134, -0.117, -0.376], m: [-0.55, -0.12, -0.81], u: [-0.83, 0.01, 0.56], e: [0.8, -0.11, 0.59] }],
  [3.78, { at: [0.168, -0.117, -0.366], m: [-0.5, -0.25, -0.83], u: [-0.85, 0.33, 0.41], e: [0.69, -0.11, 0.72] }],
  [3.88, { at: [0.179, -0.151, -0.384], m: [-0.38, -0.27, -0.88], u: [-0.81, 0.56, 0.18], e: [0.52, -0.09, 0.85] }],
  [3.98, { at: [0.205, -0.187, -0.401], m: [-0.29, -0.21, -0.93], u: [-0.61, 0.79, 0.01], e: [0.37, -0.09, 0.92] }],
  [4.08, { at: [0.24, -0.221, -0.417], m: [-0.18, -0.09, -0.98], u: [-0.15, 0.99, -0.07], e: [0.26, -0.08, 0.96] }],
  [4.35, { at: [0.246, -0.19, -0.358], m: [-0.02, -0.06, -1], u: [0.01, 1, -0.06], e: [0.05, -0.14, 0.99] }],
] };
export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0], inspect };
export const dims = { overall: 0.88, barrel: 0.36 };

const BORE = 0.05, GAS = 0.079, SY = 0.137;   // heights of the bore, the gas tube and the sight's axis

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
function rail(K, mat, z0, z1, y, w = 0.021, h = 0.0108, solid = [0, 0]) {   // solid: no slots there (a mount covers them)
  if (!K.hq) return K.box(mat, w, h, z1 - z0, 0, y - h / 2, (z0 + z1) / 2);
  const n = Math.round((z1 - z0 + 0.0045) / 0.01), p = (z1 - z0 + 0.0045) / n, top = [];
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p - 0.0045; if (a > solid[0] && a < solid[1]) continue; top.push([a, y - 0.003], [a, y], [b, y], [b, y - 0.003]); }
  K.box(mat, w * 0.72, h - 0.004, z1 - z0, 0, y - h + (h - 0.004) / 2, (z0 + z1) / 2, 0);
  return K.profile(mat, [[z0, y - 0.0052], ...top, [z1, y - 0.0052]], w, 0, 0.0007, [], { exact: true });
}

// the same rail hanging under the handguard, its lower face at y
function underRail(K, mat, z0, z1, y, w = 0.022, h = 0.0112) {
  if (!K.hq) return K.box(mat, w, h, z1 - z0, 0, y + h / 2, (z0 + z1) / 2);
  const n = Math.round((z1 - z0 + 0.0045) / 0.0118), p = (z1 - z0 + 0.0045) / n, low = [];
  for (let i = 0; i < n; i++) { const a = z0 + i * p, b = a + p - 0.0045; low.push([a, y + 0.003], [a, y], [b, y], [b, y + 0.003]); }
  K.box(mat, w * 0.72, h - 0.004, z1 - z0, 0, y + h - (h - 0.004) / 2, (z0 + z1) / 2, 0);
  return K.profile(mat, [[z0, y + 0.0055], ...low, [z1, y + 0.0055]].reverse(), w, 0, 0, [], { exact: true });
}

// box lying on the side s of the gun, without the face nobody sees
function slab(K, mat, s, w, h, d, x, y, z) {
  const geo = K.geo(`slab${s},${w},${h},${d}`, () => {
    const b = new THREE.BoxGeometry(w, h, d), i = Array.from(b.index.array); i.splice(s > 0 ? 6 : 0, 6); b.setIndex(i);
    return boxUV(b);
  });
  return K.mesh(geo, mat, s * x, y, z);
}

// lower receiver; the raised panel on its sides; the magazine well and the collar round its mouth
const LOWER = [[-0.18, 0.0595], [-0.18, 0.016, 0.005], [-0.171, 0.0005, 0.012], [-0.16, -0.0055, 0.006], [-0.02, -0.0085], [0.018, -0.0085, 0.012], [0.0455, 0.011, 0.012], [0.0495, 0.026, 0.008], [0.0495, 0.0595]];
const PANEL = [[-0.1785, 0.0565], [0.044, 0.0565], [0.0465, 0.044, 0.004], [0.022, 0.035, 0.01], [-0.092, 0.035, 0.007], [-0.102, 0.0165, 0.007], [-0.1785, 0.0165, 0.004]];
const WELL = [[-0.1705, 0.002], [-0.1665, -0.0235], [-0.0955, -0.0235], [-0.0935, 0.002]];
const COLLAR = [[-0.171, -0.0205, 0.002], [-0.0905, -0.0205, 0.002], [-0.0905, -0.0265, 0.002], [-0.171, -0.0265, 0.002]];
const GUARD = [[-0.0985, -0.004], [-0.0985, -0.0255, 0.003], [-0.082, -0.0385, 0.008], [-0.028, -0.0425, 0.008], [-0.0175, -0.036, 0.004], [-0.0175, -0.004]];
const GUARD_HOLE = [[-0.0885, -0.0075, 0.002], [-0.0885, -0.0235, 0.004], [-0.08, -0.0333, 0.006], [-0.034, -0.0368, 0.006], [-0.0255, -0.029, 0.005], [-0.0255, -0.0075, 0.002]];
const TRIGGER = [[-0.0605, -0.004], [-0.0565, -0.0155, 0.008], [-0.0615, -0.0295, 0.002], [-0.0585, -0.031], [-0.05, -0.0165, 0.01], [-0.049, -0.004]];
// folded front sight: the upright head, its foot lying back over the handguard
const SIGHT = [[-0.4785, 0.0945], [-0.4785, 0.1125, 0.003], [-0.474, 0.1165, 0.002], [-0.4625, 0.1165, 0.003], [-0.4595, 0.1135, 0.003], [-0.44, 0.1115, 0.004], [-0.427, 0.1075, 0.003], [-0.427, 0.1005, 0.002], [-0.4495, 0.1005, 0.003], [-0.4515, 0.0945]];
// stock: butt pad, the frame under the body with its opening, the lever that lets it slide
const BUTT = [[0.2205, 0.079], [0.229, 0.0765, 0.007], [0.2355, 0.05, 0.03], [0.236, -0.02, 0.05], [0.2275, -0.072, 0.007], [0.2135, -0.077, 0.004], [0.2105, -0.07, 0.003], [0.2185, -0.03, 0.03], [0.2205, 0.02]];
const FRAME = [[0.122, 0.028], [0.222, 0.028], [0.2205, -0.03], [0.2135, -0.0735, 0.003], [0.203, -0.0695, 0.005], [0.1935, -0.0475, 0.012], [0.1845, -0.03, 0.005], [0.172, -0.0215, 0.005], [0.1525, -0.0055, 0.006], [0.122, 0.0035, 0.004]];
const OPEN = [[0.176, 0.0035, 0.003], [0.212, 0.0035, 0.003], [0.212, -0.03, 0.01], [0.2075, -0.0535, 0.003], [0.1995, -0.0385, 0.006], [0.1895, -0.0205, 0.005], [0.176, -0.0105, 0.004]];
const LEVER = [[0.0985, 0.0245], [0.0985, 0.0085, 0.003], [0.109, 0.0065, 0.003], [0.1125, -0.0035, 0.003], [0.1245, -0.0045, 0.003], [0.1275, 0.0035, 0.004], [0.144, 0.0045, 0.004], [0.144, 0.0245]];

// maker's marks on the left of the receiver (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('SG 553', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('KAL. 5.56 mm / 553-20418', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.05, 0.0125), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false }), -0.02325, 0.0465, -0.128);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { inset } = P, edge = P.M('#62656a', 'metal');
  const metal = P.M('#35373b', 'paint'), cover = P.M('#3d3f44', 'paint'), dark = P.M('#27292d', 'paint'), poly = P.M('#2a2c30', 'polymer'), stock = P.M('#323439', 'polymer');
  const disc = P.M('#7d858c', 'steel'), glass = P.lens('#21434a', '#08161a');
  const S = [-1, 1];
  const plate = (kit, mat, pts, w, x, bevel, holes = [], hs = 2) => kit.profile(mat, soft(pts, hq ? bevel : 0, hq ? bevel > 0.0015 ? 3 : 2 : 1), w, x, bevel, holes.map(h => soft(h, 0, hq ? hs : 1, true)), { exact: true });
  const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);
  const seg = hq ? 3 : 1;

  // ---- receiver: lower, raised panels, the rolled upper with its slanted tail
  plate(K, metal, LOWER, 0.042, 0, 0.003);
  for (const s of S) if (hq) plate(K, metal, PANEL, 0.0036, s * 0.0214, 0.0011);
  const roof = both([[0.0125, 0.0928, 0.004], [0.0188, 0.0863, 0.004], [0.0226, 0.058]], seg), arch = (top) => roof.map(([x, y]) => [x, 0.058 + (y - 0.058) * (top - 0.058) / 0.0348]);
  loft(K, cover, (hq ? [[-0.1805, 0.0915], [-0.179, 0.0928], [0.018, 0.0928], [0.022, 0.0905], [0.044, 0.069], [0.0465, 0.0655]] : [[-0.1805, 0.0928], [0.02, 0.0928], [0.0465, 0.066]]).map(([z, t]) => at(arch(t), z)), 0.5);
  if (hq) for (const s of S) K.box(edge, 0.0014, 0.0014, 0.224, s * 0.0226, 0.0583, -0.067, 0);                      // worn seam of the two halves
  rail(K, dark, -0.1775, 0.0165, 0.1035, undefined, undefined, [-0.163, -0.074]);
  // well, collar, trigger group
  plate(K, metal, WELL, 0.0345, 0, 0.003); if (hq) plate(K, metal, COLLAR, 0.0395, 0, 0.0014); else K.box(metal, 0.0395, 0.006, 0.0805, 0, -0.0235, -0.13075);
  if (hq) plate(K, metal, GUARD, 0.0145, 0, 0.0014, [GUARD_HOLE]); else { K.box(metal, 0.0145, 0.005, 0.066, 0, -0.039, -0.055).rotation.x = 0.07; }
  plate(K, edge, TRIGGER, 0.007, 0, 0.0014);

  // right: ejection port and the slot of the charging handle (the wall leans in by LEAN)
  const LEAN = 0.133, wall = (mat, s, h, y, z, d, t = 0.0012, out = 0) => { const m = K.box(mat, t, h, d, s * (0.0226 - (y - 0.058) * 0.1337 + out), y, z, 0); m.rotation.z = s * LEAN; return m; };
  wall(inset, 1, 0.0165, 0.0735, -0.1215, 0.076); wall(inset, 1, 0.0065, 0.0685, -0.044, 0.082);
  K.fine(() => {
    wall(edge, 1, 0.0014, 0.0826, -0.1215, 0.078, 0.0018, 0.0002); wall(edge, 1, 0.0014, 0.0646, -0.08, 0.158, 0.0018, 0.0002);
    for (const z of [-0.1345, -0.0735]) wall(inset, -1, 0.0225, 0.0735, z, 0.0062, 0.0012, 0.0001).rotation.x = 0.1;   // pressed slots on the left
    for (const z of [0.0, 0.0115]) wall(metal, 1, 0.012, 0.0755, z, 0.004, 0.0018, 0.0004);
    wall(edge, -1, 0.0055, 0.0745, 0.006, 0.0055, 0.002, 0.0004);
    for (const s of S) {
      const pin = (z, y, x, r = 0.0036) => { K.cylinder(edge, r, r, 0.0016, s * x, y, z, 'x', 10); K.box(inset, 0.002, r * 0.45, r * 1.5, s * x, y, z, 0); };
      K.torus(edge, 0.0056, 0.0012, s * 0.0232, 0.0265, -0.1655, 4, 12).rotation.y = Math.PI / 2; pin(-0.1655, 0.0265, 0.0233, 0.0042);   // front pin
      K.box(inset, 0.0012, 0.0052, 0.044, s * 0.0229, 0.0262, -0.1325, 0); K.box(edge, 0.0016, 0.0012, 0.044, s * 0.0231, 0.0293, -0.1325, 0);
      pin(-0.083, 0.012, 0.021); pin(-0.0345, 0.0035, 0.021, 0.003); pin(0.037, 0.0455, 0.0232, 0.0038);
      // selector: disc and lever
      K.cylinder(metal, 0.0085, 0.0085, 0.0034, s * 0.0218, 0.0215, -0.044, 'x', 20); K.cylinder(edge, 0.0042, 0.0042, 0.0014, s * 0.0238, 0.0215, -0.044, 'x', 14);
      plate(K, dark, [[-0.0405, 0.0165], [-0.0405, 0.0255, 0.002], [-0.0485, 0.0275, 0.002], [-0.0745, 0.0375, 0.003], [-0.0775, 0.0325, 0.002], [-0.0545, 0.019, 0.004]], 0.0032, s * 0.0244, 0.001);
      // stiffening ribs over the grip
      plate(K, metal, [[-0.018, 0.0305, 0.003], [0.0285, 0.0305, 0.006], [0.0345, 0.0165, 0.006], [0.021, 0.0035, 0.008], [-0.006, 0.0035, 0.004]], 0.0022, s * 0.0214, 0.0009);
      K.box(inset, 0.0012, 0.0014, 0.112, s * 0.0211, -0.0015, -0.045, 0);
      for (let i = 0; i < 4; i++) K.box(edge, 0.0012, 0.0012, 0.007, s * 0.0205, -0.0105 - i * 0.0026, -0.1, 0);
    }
    plate(K, edge, [[-0.0985, -0.0055, 0.002], [-0.0875, -0.0055, 0.003], [-0.0875, -0.0175, 0.004], [-0.0985, -0.0175, 0.002]], 0.0045, -0.0188, 0.001);   // magazine catch
    marking(K);
  });

  // bolt carrier + charging handle on the right: the animated `bolt` (origin = the knob)
  const B = K.group(0.0395, 0.0685, -0.1);
  B.box(edge, 0.0024, 0.0125, 0.066, -0.0182, 0.0045, -0.0225, 0).rotation.z = LEAN;
  B.cylinder(edge, 0.0044, 0.0044, 0.018, -0.0105, 0, 0, 'x', 14);
  B.cylinder(dark, 0.0075, 0.0062, 0.0115, 0, 0, 0, 'x', 20);
  B.fine(() => { B.cylinder(edge, 0.0058, 0.0074, 0.0022, 0.0068, 0, 0, 'x', 20).rotation.z = -Math.PI / 2; B.cylinder(edge, 0.0079, 0.0079, 0.0018, -0.0035, 0, 0, 'x', 20); });

  // ---- pistol grip: round section with ridges all the way down, flared foot
  const RK = 0.3, GY = -0.064, H = [[0.066, 0.0125, -0.02, 0.0285], [0.052, 0.0142, -0.0225, 0.026], [0.036, 0.0152, -0.0225, 0.0238], [-0.045, 0.0156, -0.0222, 0.0268], [-0.056, 0.0162, -0.0238, 0.029]];
  const sec = (u, w, f, b) => soft([[-w, f, w * 0.75], [w, f, w * 0.75], [w, b, w * 0.95], [-w, b, w * 0.95]], 0, hq ? 2 : 1, false, true).map(([x, v]) => [x, +(GY + u * Math.cos(RK) + v * Math.sin(RK) * 0.4).toFixed(5), +(0.002 - u * Math.sin(RK) + v).toFixed(5)]);
  const rows = hq ? H.slice(0, 3) : [H[0], H[2]];
  if (hq) for (let i = 0; i < 9; i++) {
    const u = 0.0285 - i * 0.0082, t = (0.036 - u) / 0.081, w = 0.0153 + 0.0003 * t, f = -0.0224, b = 0.0238 + 0.003 * t;
    rows.push([u + 0.0022, w - 0.0012, f + 0.0011, b - 0.0011], [u + 0.0012, w, f, b], [u - 0.0043, w, f, b]);
  }
  rows.push(H[3], H[4]);
  loft(K, poly, rows.map(r => sec(...r)), 0.5);
  if (hq) loft(K, stock, [[-0.0545, 0.0166, -0.0242, 0.0296], [-0.056, 0.0174, -0.025, 0.0304], [-0.0605, 0.0174, -0.025, 0.0304], [-0.062, 0.0164, -0.024, 0.0294]].map(r => sec(...r)), 0.5);

  // ---- handguard: the tall body, vented strips let into its upper edges, ribs on the sides, rail underneath
  const HG = hq ? [[0.0078, 0.0955, 0.002], [0.0252, 0.079], [0.0285, 0.0775, 0.002], [0.0285, 0.0525, 0.002], [0.0262, 0.0495], [0.0262, 0.026, 0.004], [0.0165, 0.0135, 0.003]]
    : [[0.0125, 0.0955], [0.0285, 0.0805], [0.0285, 0.026], [0.0165, 0.0135]];
  const hs = (kx, ky) => both(HG.map(([x, y, r]) => [x + kx, y > 0.05 ? y + ky : y - ky, r]), hq ? 2 : 1);
  loft(K, poly, (hq ? [[-0.4445, 0, 0], [-0.183, 0, 0]] : [[-0.4445, 0, 0], [-0.1785, 0, 0]]).map(([z, a, b]) => at(hs(a, b), z)), 0.5);
  if (hq) {
    loft(K, poly, [[-0.4475, 0, 0], [-0.446, 0.0014, 0.0014], [-0.435, 0.0014, 0.0014]].map(([z, a, b]) => at(hs(a, b), z)), 0.5);
    loft(K, poly, [[-0.1945, 0, 0], [-0.193, 0.001, 0.001], [-0.1785, 0.001, 0.001]].map(([z, a, b]) => at(hs(a, b), z)), 0.5);
  }
  // upper edge from (0.0125, 0.0962) to (0.0292, 0.0812): a strip with seven slots over a dark bed
  const AX = 0.0122, AY = 0.0965, BX = 0.0288, BY = 0.0803, EL = Math.hypot(BX - AX, AY - BY), EA = Math.atan2(BX - AX, AY - BY);
  const strip = (s, t, sink, make) => { const m = make(t); m.position.x = s * ((AX + BX) / 2 - Math.cos(EA) * (t / 2 + sink)); m.position.y = (AY + BY) / 2 - Math.sin(EA) * (t / 2 + sink); m.rotation.z = s > 0 ? EA : Math.PI - EA; return m; };
  for (const s of S) {
    if (hq) {
      const holes = []; for (let i = 0; i < 7; i++) { const z = -0.426 + i * 0.0218; holes.push([[z, -0.0052, 0.0016], [z, 0.0058, 0.0016], [z + 0.0152, 0.0058, 0.0016], [z + 0.0152, -0.0052, 0.0016]]); }
      strip(s, 0.0032, 0, (t) => plate(K, poly, [[-0.436, -EL / 2], [-0.436, EL / 2], [-0.1935, EL / 2], [-0.1935, -EL / 2]], t, 0, 0, holes, 0));
      strip(s, 0.001, 0.0026, (t) => K.box(inset, t, EL * 0.62, 0.151, 0, 0, -0.353, 0));
    } else for (let i = 0; i < 3; i++) strip(s, 0.001, -0.0004, (t) => K.box(inset, t, 0.011, 0.028, 0, 0, -0.408 + i * 0.044, 0));
    if (hq) {
      // short side rail in front, the row of tall ribs behind it, three rows of short ones below
      K.box(poly, 0.004, 0.0215, 0.092, s * 0.0296, 0.0655, -0.3845, 0.0012);
      for (let i = 0; i < 5; i++) slab(K, stock, s, 0.0028, 0.0205, 0.0062, 0.0324, 0.0655, -0.414 + i * 0.0104);
      slab(K, stock, s, 0.0028, 0.0205, 0.022, 0.0324, 0.0655, -0.3515);
      for (let i = 0; i < 14; i++) slab(K, stock, s, 0.0028, 0.021, 0.0053, 0.0292, 0.0655, -0.3315 + i * 0.0099);
      for (let i = 0; i < 21; i++) slab(K, stock, s, 0.0026, 0.0226, 0.0054, 0.0267, 0.0366, -0.3985 + i * 0.0099);
      for (const y of [0.0407, 0.0325]) K.box(inset, 0.0028, 0.002, 0.206, s * 0.0267, y, -0.2996, 0);
      K.box(inset, 0.0012, 0.0125, 0.014, s * 0.026, 0.0365, -0.4205, 0); K.box(stock, 0.0016, 0.009, 0.0105, s * 0.0264, 0.0365, -0.4205, 0);
      K.box(inset, 0.0012, 0.0014, 0.236, s * 0.0276, 0.0508, -0.313, 0);
    }
  }
  underRail(K, dark, -0.4445, -0.2285, 0.0035);
  plate(K, poly, [[-0.2275, 0.0145], [-0.2205, 0.0065, 0.004], [-0.187, 0.0065, 0.004], [-0.1795, 0.0145]], 0.03, 0, 0.0015);

  // ---- gas block, round regulator, folded front sight, sling ring
  if (hq) plate(K, dark, [[-0.4765, 0.036, 0.005], [-0.4765, 0.0955, 0.004], [-0.4405, 0.0955], [-0.4405, 0.036, 0.005]], 0.0265, 0, 0.004); else K.box(dark, 0.0265, 0.0595, 0.031, 0, 0.06575, -0.461);
  turn(K, disc, hq ? [[-0.4895, 0.0125], [-0.4895, 0.0165], [-0.488, 0.0178], [-0.4805, 0.0178], [-0.4795, 0.0165], [-0.4755, 0.0165]] : [[-0.4895, 0.0172], [-0.4755, 0.0172]], GAS, 24);
  plate(K, metal, SIGHT, 0.0215, 0, 0.0015);
  K.fine(() => {
    K.cylinder(dark, 0.0127, 0.0127, 0.002, 0, GAS, -0.4889, 'z', 20);
    K.cylinder(edge, 0.0052, 0.0052, 0.013, 0, GAS, -0.494, 'z', 14);
    for (let i = 0; i < 3; i++) K.box(disc, 0.0032, 0.0225, 0.005, 0, GAS, -0.492, 0).rotation.z = 0.4 + i * Math.PI / 3;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(dark, 0.0024, 0.0026, 0.0055, Math.cos(a) * 0.0174, GAS + Math.sin(a) * 0.0174, -0.4843, 0).rotation.z = a; }
    for (const s of S) {
      K.cylinder(edge, 0.0036, 0.0036, 0.0016, s * 0.0112, 0.1065, -0.4445, 'x', 14); K.box(inset, 0.0016, 0.0026, 0.012, s * 0.0106, 0.1055, -0.4675, 0);
      K.cylinder(edge, 0.0032, 0.0032, 0.0016, s * 0.0136, 0.0505, -0.4545, 'x', 12);
      plate(K, metal, [[-0.4735, 0.0585, 0.003], [-0.4735, 0.0895, 0.004], [-0.4495, 0.0895, 0.004], [-0.4495, 0.0675, 0.004], [-0.459, 0.0585, 0.003]], 0.003, s * 0.0136, 0.001);
    }
    K.box(metal, 0.0085, 0.013, 0.012, 0, 0.0325, -0.4665, 0.0015);
    K.torus(edge, 0.0072, 0.0018, 0, 0.021, -0.4665, 5, 14).rotation.y = Math.PI / 2;
    K.box(inset, 0.0035, 0.002, 0.008, 0, 0.1165, -0.4685, 0);
  });
  turn(K, dark, hq ? [[-0.571, 0.0082], [-0.5105, 0.0086], [-0.51, 0.0096], [-0.48, 0.0098], [-0.4795, 0.0112], [-0.47, 0.0112]] : [[-0.571, 0.0086], [-0.47, 0.0098]], BORE, 18);
  // flash hider: slotted cage, two collars behind it
  turn(K, metal, hq ? [[-0.6285, 0.0068], [-0.6395, 0.0072], [-0.64, 0.0078], [-0.64, 0.0104], [-0.6388, 0.0116], [-0.5985, 0.0116], [-0.598, 0.0098], [-0.5945, 0.0098], [-0.594, 0.0128], [-0.5885, 0.0128], [-0.588, 0.0104], [-0.5845, 0.0104], [-0.584, 0.0128], [-0.5785, 0.0128], [-0.578, 0.0112], [-0.5685, 0.0112], [-0.568, 0.0095]] : [[-0.64, 0.0116], [-0.569, 0.0116]], BORE, 16);
  K.cylinder(inset, 0.0069, 0.0069, 0.0015, 0, BORE, hq ? -0.6285 : -0.6404, 'z', 16);
  K.fine(() => { for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; K.box(inset, 0.0032, 0.0038, 0.0275, Math.cos(a) * 0.0102, BORE + Math.sin(a) * 0.0102, -0.6185, 0).rotation.z = a; } });

  // ---- prism sight: deep sunshade, bell, square body, eyepiece; riser on the rail
  turn(K, dark, hq ? [[-0.15, 0.0185], [-0.1835, 0.0202], [-0.1845, 0.0212], [-0.1845, 0.0228], [-0.183, 0.0238], [-0.1765, 0.0238], [-0.176, 0.0229], [-0.151, 0.0226], [-0.139, 0.0215], [-0.127, 0.0186], [-0.07, 0.0182], [-0.0665, 0.0192], [-0.054, 0.0192], [-0.0535, 0.0206], [-0.034, 0.0206], [-0.0325, 0.0196], [-0.0325, 0.0172], [-0.0335, 0.0162], [-0.0375, 0.0152]]
    : [[-0.1845, 0.0236], [-0.152, 0.0236], [-0.127, 0.0184], [-0.054, 0.0184], [-0.0535, 0.0204], [-0.0325, 0.0204]], SY, 22);
  K.cylinder(glass, 0.0186, 0.0186, 0.0012, 0, SY, hq ? -0.1508 : -0.185, 'z', 26);
  if (hq) { K.cylinder(inset, 0.0156, 0.0156, 0.0012, 0, SY, -0.0381, 'z', 16); turn(K, glass, [[-0.0385, 0.0128], [-0.0371, 0.0128]], SY, 24); }   // eyepiece: a dark ring round the glass
  else K.cylinder(glass, 0.0154, 0.0154, 0.0012, 0, SY, -0.032, 'z', 24);
  plate(K, dark, [[-0.1245, SY - 0.0175, 0.004], [-0.1245, SY + 0.0185, 0.004], [-0.0745, SY + 0.0185, 0.004], [-0.0745, SY - 0.0175, 0.004]], 0.0335, 0, 0.005);
  K.cylinder(metal, 0.0098, 0.0098, 0.0095, 0, SY + 0.0225, -0.1035, 'y', 22);
  plate(K, metal, [[-0.166, 0.1015], [-0.166, 0.1095, 0.002], [-0.158, 0.1125], [-0.147, 0.1125], [-0.141, 0.1205], [-0.066, 0.1205], [-0.062, 0.1125, 0.002], [-0.062, 0.1015]], 0.0185, 0, 0.0014);
  K.box(metal, 0.0305, 0.0085, 0.106, 0, 0.1005, -0.114, 0.0014);
  K.fine(() => {
    K.torus(edge, 0.0168, 0.0009, 0, SY, -0.0345, 4, 18);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(metal, 0.0014, 0.0034, 0.0135, Math.cos(a) * 0.0206, SY + Math.sin(a) * 0.0206, -0.0445, 0).rotation.z = a; }   // eyepiece grip
    K.cylinder(edge, 0.0102, 0.0102, 0.0016, 0, SY + 0.0268, -0.1035, 'y', 22); K.box(inset, 0.0022, 0.0008, 0.012, 0, SY + 0.0278, -0.1035, 0);
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; K.box(dark, 0.0012, 0.006, 0.0018, Math.cos(a) * 0.0098, SY + 0.0228, -0.1035 + Math.sin(a) * 0.0098, 0).rotation.y = -a; }
    K.cylinder(metal, 0.0088, 0.0088, 0.0075, 0.0195, SY + 0.0015, -0.1035, 'x', 20); K.cylinder(edge, 0.0091, 0.0091, 0.0015, 0.0226, SY + 0.0015, -0.1035, 'x', 20);
    K.cylinder(metal, 0.0062, 0.0062, 0.003, -0.0172, SY + 0.0015, -0.1035, 'x', 18);
    for (const s of S) for (const [z, y] of [[-0.119, 0.0125], [-0.08, 0.0125], [-0.119, -0.0115], [-0.08, -0.0115]]) K.cylinder(edge, 0.0016, 0.0016, 0.0012, s * 0.0168, SY + y, z, 'x', 8);
    // tab on the sunshade, small open sights on the eyepiece end, light pipe between them
    plate(K, dark, [[-0.1825, SY + 0.022], [-0.1815, SY + 0.0335, 0.002], [-0.1755, SY + 0.0335, 0.002], [-0.1725, SY + 0.022]], 0.0085, 0, 0.001);
    K.box(metal, 0.0085, 0.0032, 0.02, 0, SY + 0.0188, -0.1375, 0.0008).rotation.x = -0.19;
    K.box(metal, 0.012, 0.0045, 0.013, 0, SY + 0.0198, -0.061, 0.0012);
    for (const s of S) K.box(metal, 0.0026, 0.008, 0.0045, s * 0.0043, SY + 0.0252, -0.0575, 0);
    K.box(metal, 0.0014, 0.0065, 0.003, 0, SY + 0.0245, -0.064, 0);
    // clamp screws of the riser
    for (const z of [-0.153, -0.075]) { K.cylinder(edge, 0.0058, 0.0058, 0.005, -0.0172, 0.1015, z, 'x', 14); K.cylinder(inset, 0.0028, 0.0028, 0.0054, -0.0172, 0.1015, z, 'x', 6); K.cylinder(edge, 0.0038, 0.0038, 0.003, 0.0162, 0.1015, z, 'x', 12); }
    for (const s of S) K.box(inset, 0.0012, 0.0045, 0.05, s * 0.0092, 0.1145, -0.106, 0);
  });

  // ---- stock: hinge block, buffer tube, body with slanted ribs, frame, lever, butt pad
  plate(K, metal, [[0.046, 0.0205, 0.004], [0.046, 0.0665], [0.0565, 0.0715, 0.003], [0.0605, 0.069, 0.003], [0.0605, 0.0225, 0.004]], 0.037, 0, 0.0015);
  turn(K, dark, hq ? [[0.058, 0.0195], [0.0625, 0.0195], [0.063, 0.0205], [0.0675, 0.0205], [0.068, 0.0148], [0.09, 0.0148]] : [[0.058, 0.0195], [0.09, 0.0165]], 0.0495, 24);
  const body = (k, b = 0.0235) => both([[0.0115 - k * 0.3, 0.0765 - k, 0.008], [0.0198 - k, 0.0635, 0.009], [0.0198 - k, b + 0.0085, 0.003], [0.0135 - k * 0.5, b]], hq ? 3 : 1);
  loft(K, stock, (hq ? [[0.0725, 0.0022], [0.0745, 0], [0.217, 0], [0.2225, 0.0004]] : [[0.0725, 0], [0.2225, 0]]).map(([z, k]) => at(body(k), z)), 0.6);
  for (const s of S) if (hq) {
    K.box(inset, 0.001, 0.0265, 0.119, s * 0.0196, 0.048, 0.1465, 0);
    K.box(stock, 0.0022, 0.002, 0.131, s * 0.0197, 0.0622, 0.1465, 0); K.box(stock, 0.0022, 0.002, 0.131, s * 0.0197, 0.0338, 0.1465, 0);
    for (let i = 0; i < 11; i++) slab(K, stock, s, 0.0024, 0.0048, 0.0335, 0.0198, 0.048, 0.1005 + i * 0.0092).rotation.x = -0.93;
    K.box(stock, 0.0024, 0.029, 0.009, s * 0.0198, 0.048, 0.0885, 0); K.box(stock, 0.0024, 0.029, 0.009, s * 0.0198, 0.048, 0.2055, 0);
  } else for (let i = 0; i < 3; i++) K.box(inset, 0.0012, 0.005, 0.03, s * 0.0197, 0.048, 0.105 + i * 0.036, 0).rotation.x = -0.8;
  plate(K, stock, FRAME, 0.0235, 0, 0.0015, hq ? [OPEN] : []);
  if (hq) plate(K, poly, LEVER, 0.0305, 0, 0.0015);
  plate(K, poly, BUTT, 0.036, 0, 0.0028);
  K.fine(() => {
    K.cylinder(poly, 0.0148, 0.0148, 0.046, 0, 0.0075, 0.197, 'z', 18);   // round storage tube through the frame
    for (let i = 0; i < 4; i++) K.box(stock, 0.031, 0.0012, 0.0028, 0, 0.0043 - 0.0004 * i, 0.1315 + i * 0.0032, 0);
    for (const s of S) { K.cylinder(edge, 0.0034, 0.0034, 0.0018, s * 0.0152, 0.0155, 0.1165, 'x', 12); }
    K.torus(edge, 0.011, 0.0016, 0, 0.0235, 0.0775, 5, 14);   // sling loop
    for (let i = 0; i < 14; i++) {   // serrated butt
      const y = 0.063 - i * 0.0096, z = y > 0.05 ? 0.2355 - (y - 0.05) * 0.2 : y > -0.02 ? 0.23575 : 0.236 - (-0.02 - y) * 0.158; K.box(stock, 0.031, 0.0036, 0.0022, 0, y, z, 0);
    }
    for (const s of S) K.cylinder(edge, 0.0046, 0.0046, 0.002, s * 0.0186, 0.046, 0.0535, 'x', 16);
  });

  // ---- magazine: swept along its shallow curve, three broad pressed ribs on each side
  const Mg = K.group(0, -0.003, -0.131), W = 0.0122, D = 0.0315, SW = 0.2, A0 = 0.0, LEN = 0.171;
  const msec = (() => {
    if (!hq) return [[-W, -D], [W, -D], [W, D], [-W, D]];
    const side = [[W - 0.003, -D], [W, -D + 0.003]];
    for (const v of [-0.0175, 0.0005, 0.0185]) side.push([W, v - 0.0066], [W + 0.0017, v - 0.005], [W + 0.0017, v + 0.005], [W, v + 0.0066]);
    side.push([W, D - 0.004], [W - 0.004, D]);
    return [...side, ...side.map(([x, v]) => [-x, v]).reverse()];
  })();
  const ring = (t, k = 1) => {
    const a = A0 + SW * t, R = LEN / SW, zc = -(Math.cos(A0) - Math.cos(a)) * R, yc = -(Math.sin(a) - Math.sin(A0)) * R;
    return msec.map(([x, v]) => [+(x * k).toFixed(5), +(yc - v * k * Math.sin(a)).toFixed(5), +(zc + v * k * Math.cos(a)).toFixed(5)]);
  };
  const cut = hq ? 3 : 2;
  loft(Mg, metal, Array.from({ length: cut + 1 }, (_, i) => ring(i / cut)), 0.4);
  loft(Mg, dark, (hq ? [[0.98, 1.02], [0.985, 1.09], [1.025, 1.09], [1.035, 1.03]] : [[0.98, 1.08], [1.035, 1.08]]).map(([t, k]) => ring(t, k)), 0.4);

  // finer grain than the shared 5 cm tile: the big flat sides stay smooth close to the camera
  if (hq) g.traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv) return; const uv = o.geometry.attributes.uv.array; for (let i = 0; i < uv.length; i++) uv[i] *= 2.5; });

  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, BORE, -0.64], eject: [0.03, 0.074, -0.12], fore: [0, 0.024, -0.32],
    ud: { grip: { y: -0.065, z: 0.002, rx: -RK, w: 0.032, h: 0.1, d: 0.046 }, magHand: [-0.01, -0.07, -0.012] },
  };
}
