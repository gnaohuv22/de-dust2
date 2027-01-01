// Sawed-Off: the cut-down Remington 870. The smooth steel receiver with its domed top and rounded-off rear end, a short plain
// barrel over the magazine tube with its slotted end cap, the big ribbed walnut fore-end on two action bars, the trigger
// plate with its round guard, and the walnut stock sawn off to a curved pistol grip with a rounded end.
// 0.6 m overall (muzzle z = -0.52, stock end z = +0.085); measured from a side photo of the 870 (0.504 mm per pixel).
//
// userData contract: pump = the walnut fore-end with its action bars (origin: the magazine tube's axis at the middle of the
// fore-end; 7 cm back when racked, the support hand rides it), no mag (tube loader through the port under the receiver: ud.port),
// fore = the fore-end's underside, grip = right-hand block round the wrist of the stock, eject = the port on the right.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';

// the inspect (CS2's): held out to show its left side, then swung upright by the grip, out of the support hand, to show the right one; falls back into both hands. Keys: SPIN in twirl.js
const inspect = { dur: 5.3, up: 0.2, back: 0.25, left: [[0, 0], [3.33, 0], [3.73, 1], [4.75, 1], [5.1, 0]], hand: [
  [0, { at: [0.225, -0.155, -0.405], m: [-0.16, 0, -1], u: [0.05, 1, 0], e: [0.5, -0.6, 0.6] }],
  [0.15, { at: [0.17, -0.165, -0.4], m: [-0.43, 0, -0.9], u: [0.3, 0.93, -0.15], e: [0.55, -0.6, 0.55] }],
  [0.25, { at: [0.143, -0.147, -0.41], m: [-0.62, 0.02, -0.78], u: [0.25, 0.95, -0.15], e: [0.6, -0.55, 0.55] }],
  [0.4, { at: [0.115, -0.117, -0.42], m: [-0.74, 0.05, -0.67], u: [0.1, 0.99, -0.03], e: [0.65, -0.5, 0.5] }],
  [0.55, { at: [0.095, -0.107, -0.425], m: [-0.79, 0.07, -0.6], u: [0, 0.99, 0.05], e: [0.65, -0.5, 0.5] }],
  [0.95, { at: [0.075, -0.1, -0.422], m: [-0.82, 0.07, -0.575], u: [-0.02, 0.98, 0.12], e: [0.65, -0.5, 0.5] }],
  [1.75, { at: [0.075, -0.103, -0.422], m: [-0.83, 0.07, -0.56], u: [-0.05, 0.98, 0.18], e: [0.65, -0.5, 0.5] }],
  [2.8, { at: [0.074, -0.099, -0.418], m: [-0.825, 0.06, -0.56], u: [-0.04, 0.98, 0.17], e: [0.65, -0.5, 0.5] }],
  [2.95, { at: [0.08, -0.115, -0.427], m: [-0.83, 0.02, -0.56], u: [-0.05, 0.98, 0.12], e: [0.65, -0.5, 0.5] }],
  [3.05, { at: [0.083, -0.138, -0.44], m: [-0.82, 0.01, -0.57], u: [-0.09, 0.98, 0.17], e: [0.65, -0.5, 0.5] }],
  [3.15, { at: [0.093, -0.112, -0.44], m: [-0.82, 0.18, -0.55], u: [-0.06, 0.92, 0.38], e: [0.65, -0.5, 0.5] }],
  [3.25, { at: [0.115, -0.065, -0.425], m: [-0.74, 0.46, -0.48], u: [-0.05, 0.75, 0.65], e: [0.65, -0.5, 0.5] }],
  [3.35, { at: [0.152, -0.045, -0.41], m: [-0.57, 0.7, -0.42], u: [-0.35, 0.3, 0.88], e: [0.6, -0.6, 0.45] }],
  [3.45, { at: [0.174, -0.06, -0.4], m: [-0.4, 0.87, -0.29], u: [-0.7, -0.1, 0.7], e: [0.55, -0.7, 0.4] }],
  [3.55, { at: [0.182, -0.084, -0.39], m: [-0.28, 0.94, -0.2], u: [-0.87, -0.17, 0.45], e: [0.5, -0.75, 0.35] }],
  [3.7, { at: [0.222, -0.12, -0.392], m: [-0.21, 0.97, -0.13], u: [-0.92, -0.17, 0.35], e: [0.45, -0.8, 0.35] }],
  [3.9, { at: [0.24, -0.15, -0.395], m: [-0.15, 0.98, -0.1], u: [-0.97, -0.13, 0.18], e: [0.4, -0.85, 0.3] }],
  [4.15, { at: [0.246, -0.158, -0.395], m: [-0.13, 0.99, -0.08], u: [-0.98, -0.12, 0.17], e: [0.4, -0.85, 0.3] }],
  [4.4, { at: [0.25, -0.15, -0.385], m: [-0.13, 0.99, -0.06], u: [-0.94, -0.1, 0.33], e: [0.4, -0.85, 0.3] }],
  [4.55, { at: [0.245, -0.12, -0.375], m: [-0.15, 0.98, -0.04], u: [-0.55, -0.06, 0.83], e: [0.4, -0.85, 0.3] }],
  [4.65, { at: [0.226, -0.095, -0.37], m: [-0.18, 0.98, -0.03], u: [0.1, 0.05, 1], e: [0.4, -0.85, 0.3] }],
  [4.75, { at: [0.236, -0.082, -0.375], m: [-0.18, 0.98, -0.07], u: [0.2, 0.1, 0.97], e: [0.4, -0.8, 0.4] }],
  [4.85, { at: [0.25, -0.073, -0.38], m: [-0.18, 0.95, -0.25], u: [0.12, 0.28, 0.95], e: [0.45, -0.75, 0.45] }],
  [4.95, { at: [0.225, -0.095, -0.38], m: [-0.12, 0.62, -0.77], u: [0.12, 0.78, 0.6], e: [0.5, -0.65, 0.55] }],
  [5.07, { at: [0.24, -0.15, -0.4], m: [-0.09, 0.1, -0.99], u: [0.04, 1, 0.1], e: [0.5, -0.6, 0.6] }],
  [5.3, { at: [0.235, -0.16, -0.405], m: [-0.14, -0.02, -1], u: [0, 1, 0], e: [0.5, -0.6, 0.6] }],
] };
export const view = { pos: [0.185, -0.155, -0.4], inspect };
export const dims = { overall: 0.6, barrel: 0.26 };

// REAR: the receiver's rear end at the top, TUBE: the magazine tube's axis. The outlines below are measured from the bore at REAR
const REAR = -0.035, BORE = 0.022, TUBE = BORE - 0.031, FRONT = REAR - 0.2, MUZZLE = FRONT - 0.284;
const at = (pts) => pts.map(([z, y, r]) => [+(REAR + z).toFixed(5), +(BORE + y).toFixed(5), r]);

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
// than `crease` radians are shaded smooth. skip(i, j): leave out the face from ring i, point j on (a port in the wall; skip(-1, 0): no caps);
// turnUV: the wood grain runs at this angle in the side view
function loft(K, mat, rings, crease = 0.62, skip = null, turnUV = 0) {
  const geo = K.geo('loft' + crease + (skip ? skip.toString() : '') + turnUV + JSON.stringify(rings), () => {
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
      if (skip && skip(i, j)) continue;
      const k = (j + 1) % n, a = V[i][j], b = V[i][k], c = V[i + 1][k], d = V[i + 1][j], A = vn(i, j, i, j), B = vn(i, j + 1, i, j), C = vn(i + 1, j + 1, i, j), D = vn(i + 1, j, i, j);
      tri([a, b, c], [A, B, C]); tri([a, c, d], [A, C, D]);
    }
    for (const i of skip && skip(-1, 0) ? [] : [0, m - 1]) {
      const r = V[i], c = mid[i], w = new THREE.Vector3(); for (let j = 0; j < n; j++) w.add(e.crossVectors(f.subVectors(r[j], c), new THREE.Vector3().subVectors(r[(j + 1) % n], c)));
      const out = new THREE.Vector3().subVectors(c, mid[i ? m - 2 : 1]).normalize(), flip = w.dot(out) < 0, ax = Math.abs(out.y) > 0.75 ? 'y' : 'z';
      for (const t of THREE.ShapeUtils.triangulateShape(r.map(p => ax === 'y' ? new THREE.Vector2(p.x, p.z) : new THREE.Vector2(p.x, p.y)), [])) {
        const [A, B, C] = t.map(k => r[k]), g = new THREE.Vector3().crossVectors(e.subVectors(B, A), f.subVectors(C, A)), ok = g.dot(out) > 0;
        for (const p of ok ? [A, B, C] : [A, C, B]) { pos.push(p.x, p.y, p.z); nor.push(out.x, out.y, out.z); }
      }
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    boxUV(G);
    if (turnUV) {
      const uv = G.attributes.uv, c = Math.cos(turnUV), s = Math.sin(turnUV);
      for (let i = 0; i < uv.count; i++) { const z = pos[i * 3 + 2], y = pos[i * 3 + 1]; uv.setXY(i, z * c - y * s, z * s + y * c + pos[i * 3] * 0.35); }
    }
    return G;
  });
  return K.mesh(geo, mat);
}
// turned part along Z round (x, y): [[z, radius], ...] from the front to the back, sharp steps stay sharp
function turn(K, mat, pts, y, sides, x = 0) {
  const n = K.hq ? sides : 8;
  return loft(K, mat, pts.map(([z, r]) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * Math.PI; return [+(x + Math.cos(a) * r).toFixed(5), +(y + Math.sin(a) * r).toFixed(5), z]; })), 0.5);
}
const mirror = (half) => [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
const ring = (sec, z) => sec.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5), +(typeof z === 'function' ? z(y) : z).toFixed(5)]);

// oiled walnut for the first-person model: long soft streaks along the grain, a few dark pores (one shared texture)
let walnutMat, grooveMat;
function walnut(P) {
  if (!P.hq) return P.M('#5f3724');
  if (walnutMat) return walnutMat;
  let map = null;
  try {
    const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    c.fillStyle = '#543020'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 230; i++) {
      const y = rnd() * H, a = 1 + rnd() * 3, f = Math.PI * 2 / W * (1 + (rnd() * 2 | 0)), ph = rnd() * 6.28, dark = rnd() < 0.62;
      c.strokeStyle = dark ? `rgba(44,18,10,${0.03 + rnd() * 0.075})` : `rgba(140,80,48,${0.03 + rnd() * 0.08})`;
      c.lineWidth = 0.6 + rnd() * rnd() * 7; c.beginPath();
      for (let x = 0; x <= W; x += 16) c[x ? 'lineTo' : 'moveTo'](x, y + Math.sin(x * f + ph) * a);
      c.stroke();
    }
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(30,12,6,${0.1 + rnd() * 0.16})`; c.fillRect(rnd() * W, rnd() * H, 6 + rnd() * 26, 0.8); }
    map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(5, 10); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  } catch { map = null; }   // no DOM
  walnutMat = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#543020', map, roughness: 0.36, metalness: 0 });
  grooveMat = new THREE.MeshStandardMaterial({ color: map ? '#a48f84' : '#2c170e', map, roughness: 0.7, metalness: 0 });   // the bottoms of the fore-end's grooves
  walnutMat.userData.surf = grooveMat.userData.surf = 'wood';   // (skins.js: which parts take a finish)
  return walnutMat;
}

// worked steel for the first-person model: smooth, with faint blotches, handling marks and hairline scratches in its colour and
// gloss (one shared texture), instead of the grainy metal of the common palette
const steels = new Map(); let wear;
function gunSteel(P, color, metalness, roughness) {
  if (!P.hq) return P.M('#' + new THREE.Color(color).multiplyScalar(0.36).getHexString());   // (the plain material has no reflections to darken)
  const key = color + metalness;
  if (steels.has(key)) return steels.get(key);
  if (wear === undefined) {
    try {
      const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
      const c = cv.getContext('2d'); let s = 11;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      c.fillStyle = '#d2d2d2'; c.fillRect(0, 0, N, N);
      for (let i = 0; i < 150; i++) {
        const x = rnd() * N, y = rnd() * N, q = 14 + rnd() * 60, v = rnd() < 0.5 ? 255 : 120, a = 0.03 + rnd() * 0.07;
        for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
          const gr = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
          c.fillStyle = gr; c.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
        }
      }
      for (let i = 0; i < 110; i++) {
        const x = rnd() * N, y = rnd() * N, l = 5 + rnd() * 50, a = (rnd() - 0.5) * 0.7;
        c.strokeStyle = rnd() < 0.6 ? `rgba(255,255,255,${0.06 + rnd() * 0.16})` : `rgba(60,60,60,${0.08 + rnd() * 0.14})`; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
      }
      wear = new THREE.CanvasTexture(cv);
      wear.wrapS = wear.wrapT = THREE.RepeatWrapping; wear.repeat.set(7, 7); wear.colorSpace = THREE.SRGBColorSpace; wear.anisotropy = 4;
    } catch { wear = null; }   // no DOM
  }
  const m = new THREE.MeshStandardMaterial({ color, map: wear, roughness, metalness });
  m.userData.surf = 'metal'; steels.set(key, m);
  return m;
}

// receiver cross-section, right half, for a top at `t`: domed top, flat side (the ejection port lies between points 5 and 7), flat belly
// with the loading port between its last points
const BELLY = BORE - 0.048;
const section = (t, w = 0.0176) => mirror([[0.0028, t], [0.0072, t - 0.0009], [0.0111, t - 0.0029], [0.0143, t - 0.0062], [w - 0.0011, t - 0.0105], [w - 0.0002, t - 0.0152], [w, Math.min(t - 0.02, BORE - 0.006)], [w, Math.min(t - 0.025, BORE - 0.0215)],
  [w, BELLY + 0.0034], [w - 0.001, BELLY + 0.001], [w - 0.0034, BELLY], [0.0112, BELLY]]);
const PORT = [FRONT + 0.028, FRONT + 0.096], LOAD = [FRONT + 0.012, FRONT + 0.092];

// fore-end cross-section round the tube's axis, right half: the trough for the barrel, the upright lip, the hollow grip line, the ribbed belly
const FORE = [[0.0022, 0.0187], [0.0072, 0.0208], [0.0106, 0.0246], [0.0116, 0.0262], [0.0128, 0.027], [0.0172, 0.027], [0.0188, 0.0263], [0.0197, 0.0246], [0.0203, 0.0195], [0.0202, 0.014], [0.0204, 0.0095], [0.0217, 0.0064],
  [0.0238, 0.0036], [0.0247, -0.0004], [0.0249, -0.005], [0.0243, -0.0103], [0.0226, -0.0155], [0.0196, -0.0196], [0.0154, -0.0226], [0.0104, -0.0243], [0.0052, -0.0251], [0.0012, -0.0253]];
const RIBBED = 11, HALF = 0.088;   // the ribs start at this point; half the fore-end's length

// stock: pairs of points across it, back edge / front edge, from the receiver to the rounded end, then its width
const STOCK = [[-0.012, -0.0085, -0.02, -0.0465, 0.0315], [-0.0015, -0.0055, -0.014, -0.0476, 0.0332], [0.0125, -0.0104, -0.003, -0.0492, 0.0328], [0.028, -0.018, 0.0085, -0.0548, 0.0316], [0.0435, -0.0268, 0.019, -0.0655, 0.031], [0.0585, -0.035, 0.0285, -0.0795, 0.0314],
  [0.0725, -0.0402, 0.0362, -0.0945, 0.0328], [0.0855, -0.041, 0.043, -0.108, 0.0342], [0.0975, -0.0375, 0.0498, -0.1195, 0.035], [0.1085, -0.0375, 0.0575, -0.128, 0.0346], [0.1165, -0.0435, 0.0675, -0.1295, 0.0325], [0.1203, -0.054, 0.078, -0.1255, 0.028],
  [0.12, -0.0655, 0.0885, -0.1175, 0.021], [0.1165, -0.078, 0.099, -0.1065, 0.012], [0.1136, -0.0858, 0.1055, -0.0997, 0.0072], [0.111, -0.0912, 0.1088, -0.0955, 0.002]];
function stock(K, mat) {
  const N = K.hq ? 28 : 8, steps = K.hq ? 3 : 1, rings = [], P = (i, c) => STOCK[Math.max(0, Math.min(STOCK.length - 1, i))][c];
  const cr = (i, t, c) => { const a = P(i - 1, c), b = P(i, c), d = P(i + 1, c), e = P(i + 2, c); return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); };
  for (let i = 0; i < STOCK.length - 1; i++) for (let k = 0; k < steps; k++) {
    if (!K.hq && ![0, 1, 3, 5, 7, 9, 11].includes(i)) continue;
    rings.push([0, 1, 2, 3, 4].map(c => cr(i, k / steps, c)));
  }
  rings.push(STOCK[STOCK.length - 1]);
  return loft(K, mat, rings.map(([z0, y0, z1, y1, w], i) => {
    const sq = 2.4 * Math.max(0, Math.min(1, 1 - (i - (K.hq ? 3 : 1)) / rings.length * 4));   // squarish below at the receiver, oval further down
    return Array.from({ length: N }, (_, j) => {
      const a = (j + 0.5) / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), q = 2 / (2.35 + (c < 0 ? sq : 0)), u = Math.sign(c) * Math.abs(c) ** q * 0.5 + 0.5, x = Math.sign(s) * Math.abs(s) ** q * w / 2;
      return [+x.toFixed(5), +(BORE + y1 + (y0 - y1) * u).toFixed(5), +(REAR + z1 + (z0 - z1) * u).toFixed(5)];
    });
  }), 0.9, null, 0.62);
}

// trigger plate, guard, trigger (measured from the bore at the receiver's rear end)
const PLATE = [[-0.122, -0.045], [-0.119, -0.0495, 0.002], [-0.1, -0.0515, 0.004], [-0.0885, -0.057, 0.004], [-0.079, -0.0605, 0.004], [-0.0705, -0.0585, 0.003], [-0.0265, -0.0565, 0.003], [-0.0125, -0.0555, 0.002], [-0.0125, -0.045]];
const GUARD = [[-0.1, -0.0505], [-0.0905, -0.0578], [-0.0795, -0.0668], [-0.067, -0.0762], [-0.0555, -0.0818], [-0.0445, -0.083], [-0.0335, -0.0808], [-0.0242, -0.0748], [-0.0182, -0.066], [-0.0155, -0.0585], [-0.015, -0.0505]];
const BOW = [[-0.071, -0.055], [-0.0722, -0.0612], [-0.0688, -0.0682], [-0.0612, -0.0745], [-0.0525, -0.0778], [-0.0435, -0.0783], [-0.035, -0.076], [-0.0284, -0.0712], [-0.0244, -0.0645], [-0.0236, -0.0585], [-0.0248, -0.055]];
// smooth line through the points of an outline (its straight side joins the last point to the first)
const flow = (pts, n) => { const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], o = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; o.push([0, 1].map(e => +(b[e] + 0.5 * t * (c[e] - a[e] + t * (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e] + t * (3 * (b[e] - c[e]) + d[e] - a[e])))).toFixed(5))); } o.push(P(pts.length)); return o; };
const TRIGGER = [[-0.0465, -0.054], [-0.0445, -0.062, 0.006], [-0.0465, -0.069, 0.006], [-0.0515, -0.0755, 0.0014], [-0.0475, -0.0758, 0.0014], [-0.0412, -0.0695, 0.007], [-0.038, -0.062, 0.006], [-0.037, -0.054]];

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { inset } = P;
  const body = gunSteel(P, '#5a5a5c', 0.72, 0.42), barrel = gunSteel(P, '#4a4a4d', 0.8, 0.34), black = gunSteel(P, '#34363a', 0.35, 0.46), worn = gunSteel(P, '#85888d', 0.85, 0.36), wood = walnut(P);

  // receiver: domed, its rear end rounded down to the stock; real openings for the ejection and the loading port (first person)
  const T = BORE + 0.0118, lean = (z, k) => (y) => z - k * (T - 0.0172 - y) / 0.0426;
  if (hq) {
    const rows = [[FRONT, -0.0011, 0], [FRONT + 0.0011, 0, 0], [LOAD[0], 0, 0], [PORT[0], 0, 0], [LOAD[1], 0, 0], [PORT[1], 0, 0], [REAR - 0.062, 0, 0], [REAR - 0.05, 0.0005, 0.002], [REAR - 0.04, 0.0017, 0.004], [REAR - 0.03, 0.0039, 0.006], [REAR - 0.02, 0.0073, 0.0085],
      [REAR - 0.01, 0.0117, 0.0108], [REAR - 0.002, 0.0159, 0.0125], [REAR - 0.0005, 0.0172, 0.0125]];
    loft(K, body, rows.map(([z, d, k], i) => ring(section(T - Math.abs(d), i === 0 || i === 13 ? 0.0168 : 0.0176), k ? lean(z, k) : z)), 0.6, (i, j) => (i === 3 || i === 4) && (j === 5 || j === 6) || (i === 2 || i === 3) && j === 11);
  } else loft(K, body, [[FRONT, 0, 0], [REAR - 0.05, 0, 0], [REAR - 0.02, 0.0073, 0.0085], [REAR, 0.017, 0.0125]].map(([z, d, k]) => ring(mirror([[0.0072, T - d], [0.0165, T - d - 0.0085], [0.0176, BELLY]]), k ? lean(z, k) : z)));
  K.fine(() => {
    loft(K, worn, [ring(section(T - 0.001, 0.0168), FRONT - 0.0003), ring(section(T + 0.0001, 0.0177), FRONT + 0.0007), ring(section(T + 0.0001, 0.0177), FRONT + 0.0016), ring(section(T - 0.0004, 0.0172), FRONT + 0.0018)], 0.4);   // its worn front edge
    // ejection port: a dark pocket, the bolt with its extractor in it
    const pz = (PORT[0] + PORT[1]) / 2, pl = PORT[1] - PORT[0], y1 = T - 0.0152, y0 = BORE - 0.0215, ym = (y0 + y1) / 2, ph = y1 - y0;
    K.box(inset, 0.001, ph + 0.004, pl + 0.004, 0.007, ym, pz);
    for (const [y, s] of [[y1, 1], [y0, -1]]) K.box(inset, 0.0094, 0.001, pl + 0.002, 0.0124, y + s * 0.0005, pz);
    for (const [z, s] of [[PORT[0], -1], [PORT[1], 1]]) K.box(inset, 0.0094, ph + 0.002, 0.001, 0.0124, ym, z + s * 0.0005);
    K.box(worn, 0.007, ph - 0.0022, pl - 0.012, 0.0124, ym + 0.0002, pz + 0.005, 0.003);
    K.box(inset, 0.0006, 0.0052, 0.024, 0.016, ym + 0.003, PORT[0] + 0.024);
    K.box(body, 0.0012, 0.0036, 0.022, 0.0159, ym + 0.003, PORT[0] + 0.0235, 0);
    K.cylinder(worn, 0.0012, 0.0012, 0.0012, 0.016, ym - 0.0035, PORT[0] + 0.04, 'x', 10);
    // loading port: dark pocket, the shell lifter hanging in it with its two arms
    const lz = (LOAD[0] + LOAD[1]) / 2, ll = LOAD[1] - LOAD[0];
    K.box(inset, 0.0236, 0.001, ll + 0.002, 0, BELLY + 0.0135, lz);
    for (const s of [-1, 1]) {
      K.box(inset, 0.001, 0.014, ll + 0.002, s * 0.0117, BELLY + 0.007, lz);
      K.box(inset, 0.0236, 0.014, 0.001, 0, BELLY + 0.007, lz + s * (ll / 2 + 0.0005));
    }
    const lift = K.box(worn, 0.0185, 0.0024, 0.066, 0, BELLY + 0.0052, lz + 0.004, 0.0008); lift.rotation.x = 0.03;
    K.box(inset, 0.0062, 0.0008, 0.038, 0, BELLY + 0.0038, lz - 0.008).rotation.x = 0.03;   // its slot
    // pins of the trigger plate with their countersinks, the worn front edge
    for (const s of [-1, 1]) for (const [z, y] of [[-0.0765, -0.0415], [-0.027, -0.0405]]) {
      K.cylinder(inset, 0.0031, 0.0031, 0.0006, s * 0.01762, BORE + y, REAR + z, 'x', 14);
      K.cylinder(worn, 0.0023, 0.0023, 0.0012, s * 0.0176, BORE + y, REAR + z, 'x', 12);
    }
  });

  // barrel with a real bore, its ring at the receiver, the lug that the magazine cap holds
  turn(K, barrel, hq ? [[MUZZLE + 0.04, 0.0086], [MUZZLE + 0.001, 0.0086], [MUZZLE, 0.0093], [MUZZLE, 0.0106], [MUZZLE + 0.0008, 0.0113], [FRONT - 0.11, 0.0114], [FRONT - 0.03, 0.0121], [FRONT - 0.0075, 0.0123], [FRONT - 0.007, 0.0132], [FRONT - 0.0008, 0.0132], [FRONT + 0.002, 0.0128]]
    : [[MUZZLE, 0.0113], [FRONT, 0.0123]], BORE, 28);
  K.cylinder(inset, 0.0088, 0.0088, 0.001, 0, BORE, hq ? MUZZLE + 0.03 : MUZZLE - 0.0003, 'z', 20);

  // magazine tube, the collar where it enters the receiver, the cap with its coin slot
  const CAP = MUZZLE + 0.001;
  turn(K, barrel, hq ? [[CAP + 0.018, 0.0122], [FRONT - 0.0105, 0.0122], [FRONT - 0.01, 0.0142], [FRONT - 0.0095, 0.0146], [FRONT + 0.002, 0.0146]] : [[CAP + 0.018, 0.0122], [FRONT, 0.0122]], TUBE, 26);
  turn(K, body, hq ? [[CAP + 0.0022, 0.0125], [CAP + 0.0028, 0.0136], [CAP + 0.0042, 0.0146], [CAP + 0.006, 0.015], [CAP + 0.0128, 0.015], [CAP + 0.0132, 0.0138], [CAP + 0.0146, 0.0138]] : [[CAP, 0.0125], [CAP + 0.004, 0.015], [CAP + 0.022, 0.015]], TUBE, 32);
  K.fine(() => {
    // the cap's face: two half discs with the slot between them, a little turned
    for (const s of [0, Math.PI]) {
      const sh = [], R = 0.0123, h = 0.0012, a0 = Math.asin(h / R);
      for (let i = 0; i <= 14; i++) { const a = a0 + (Math.PI - 2 * a0) * i / 14; sh.push([Math.cos(a) * R, Math.sin(a) * R]); }
      const geo = boxUV(new THREE.ExtrudeGeometry(new THREE.Shape(sh.map(p => new THREE.Vector2(...p))), { depth: 0.0016, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0005, bevelOffset: -0.0005, bevelSegments: 1, curveSegments: 1 }));
      K.mesh(geo, body, 0, TUBE, CAP + 0.0006).rotation.z = s + 0.35;
    }
    // detent ring: fine teeth all the way round
    const teeth = (z) => Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 2 * Math.PI, r = i % 3 ? 0.0158 : 0.0149; return [+(Math.cos(a) * r).toFixed(5), +(TUBE + Math.sin(a) * r).toFixed(5), z]; });
    loft(K, worn, [teeth(CAP + 0.0146), teeth(CAP + 0.0184)], 0.3);
    turn(K, barrel, [[CAP + 0.0184, 0.0148], [CAP + 0.0192, 0.0155], [CAP + 0.0225, 0.0155], [CAP + 0.0232, 0.0148]], TUBE, 28);
    K.box(barrel, 0.0085, 0.0075, 0.0085, 0, BORE - 0.0145, CAP + 0.0184, 0.0014);
  });

  // trigger group
  K.profile(black, soft(at(PLATE), 0.001), 0.0235, 0, 0.0012, [], { exact: true });
  K.profile(black, flow(at(GUARD).map(p => p.slice(0, 2)), hq ? 3 : 1), 0.0125, 0, 0.0022, [flow(at(BOW).map(p => p.slice(0, 2)), hq ? 3 : 1)], { exact: true });
  K.profile(worn, soft(at(TRIGGER), 0.0006), 0.0072, 0, 0.0014, [], { exact: true });
  K.fine(() => {
    K.cylinder(worn, 0.0034, 0.0034, 0.0262, 0, BORE - 0.0512, REAR - 0.0275, 'x', 16);   // cross-bolt safety behind the trigger
    K.cylinder(inset, 0.0041, 0.0041, 0.0238, 0, BORE - 0.0512, REAR - 0.0275, 'x', 16);
    K.box(worn, 0.003, 0.0036, 0.011, -0.0122, BORE - 0.0522, REAR - 0.0905, 0.0012);       // action release in front of the guard
  });

  stock(K, wood);

  // fore-end on its action bars
  const Pm = K.group(0, TUBE, FRONT - 0.084 - HALF);
  if (hq) {
    const rows = [[-HALF, 0.0024, 0], [-HALF + 0.0005, 0.0012, 0], [-HALF + 0.0014, 0.0004, 0], [-HALF + 0.003, 0, 0]], R0 = -0.052, pitch = 0.0064, n = 17;
    for (let i = 0; i < n; i++) for (const [t, d] of [[0, 0], [0.24, 0], [0.5, 0.0018], [0.74, 0.0018]]) rows.push([R0 + (i + t) * pitch, 0, d]);
    rows.push([R0 + n * pitch, 0, 0], [HALF - 0.01, 0, 0], [HALF - 0.005, 0.0005, 0], [HALF - 0.0018, 0.0013, 0], [HALF - 0.0005, 0.0024, 0], [HALF, 0.0036, 0]);
    const end = rows.length - 6;
    const rings = rows.map(([z, inn, rib], r) => ring(mirror(FORE.map(([x, y], i) => {
      const l = Math.hypot(x, y), under = i >= RIBBED ? Math.min(1, (i - RIBBED + 1) / 3) : 0, d = i < 4 ? 0 : inn * (r > end && y < -0.012 ? 1.9 : 1) + rib * under;
      return [x - x / l * d, y - y / l * d];
    })), z));
    const groove = (i, j) => i >= 0 && rows[i][2] > 0 && rows[i + 1][2] > 0 && j >= RIBBED && j < rings[0].length - RIBBED - 1;
    loft(Pm, wood, rings, 1.05, groove);
    loft(Pm, grooveMat, rings, 1.05, (i, j) => !groove(i, j));
  } else loft(Pm, wood, [-HALF, HALF].map(z => ring(mirror([3, 5, 9, 13, 16, 19].map(i => FORE[i])), z)));
  for (const s of [-1, 1]) Pm.box(body, 0.0022, 0.0098, 0.1, s * 0.0137, 0.004, HALF + 0.045, 0);
  Pm.fine(() => turn(Pm, body, [[HALF - 0.002, 0.0152], [HALF + 0.002, 0.0152], [HALF + 0.0026, 0.0146], [HALF + 0.0026, 0.0126]], 0, 26));

  return {
    pump: Pm.obj,
    muzzle: [0, BORE, MUZZLE], eject: [0.022, BORE - 0.012, (PORT[0] + PORT[1]) / 2], fore: [0, TUBE - 0.026, FRONT - 0.084 - HALF],
    ud: { grip: { y: BORE - 0.051, z: 0, rx: -0.83, w: 0.032, h: 0.1, d: 0.042 }, port: [0, BELLY - 0.004, (LOAD[0] + LOAD[1]) / 2] },
  };
}
