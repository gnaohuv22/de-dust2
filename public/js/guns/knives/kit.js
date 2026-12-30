// What the knives a player can choose have in common (guns/knives/<id>.js): the ground blade, the finishes and the anchors.
//
// Gun space of these knives: the handle stands along Y with the middle of the fist at the origin, the blade goes up (+Y), its edge faces -Z,
// its back +Z; metres. (The karambit and the talon are held the other way round: see knife.js.)
import * as THREE from 'three';
import { makeKit, palette, material } from '../geom.js';
import { mat } from '../materials.js';

// ---- finishes, after the game's well-known ones: a picture for the blade (u: guard to point, v: edge to back). [average colour, roughness, metalness, painter]
const rnd = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const grad = (c, w, h, stops, x1 = w, y1 = h * 0.5) => { const g = c.createLinearGradient(0, 0, x1, y1); stops.forEach(([a, col]) => g.addColorStop(a, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const blobs = (c, w, h, r, n, cols, size, alpha = 0.5) => { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s = size * (0.5 + r()), g = c.createRadialGradient(x, y, 0, x, y, s), col = cols[i % cols.length]; g.addColorStop(0, col); g.addColorStop(1, col + '00'); c.globalAlpha = alpha; c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s); } c.globalAlpha = 1; };
const brush = (c, w, h, r, a = 0.05) => { for (let y = 0; y < h; y++) { c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`; c.fillRect(0, y, w, 1); } };
const FINISH = {
  steel: ['#a9aeb3', 0.3, 0.92, (c, w, h, r) => { c.fillStyle = '#b4b9be'; c.fillRect(0, 0, w, h); brush(c, w, h, r, 0.12); }],
  fade: ['#d0709a', 0.24, 0.72, (c, w, h, r) => { grad(c, w, h, [[0, '#a99fc4'], [0.12, '#7b4fd0'], [0.36, '#d33c9d'], [0.62, '#f0705a'], [0.86, '#f5b83c'], [1, '#f7d36a']]); brush(c, w, h, r); }],
  doppler: ['#5b2f8e', 0.22, 0.7, (c, w, h, r) => { c.fillStyle = '#241042'; c.fillRect(0, 0, w, h); blobs(c, w, h, r, 26, ['#7a35d8', '#e0408f', '#2c49d8', '#0d0818'], 90, 0.7); brush(c, w, h, r); }],
  marble: ['#b23a3a', 0.24, 0.7, (c, w, h, r) => { grad(c, w, h, [[0, '#d6242c'], [0.4, '#f0b429'], [0.62, '#d8362c'], [1, '#2440c8']]); blobs(c, w, h, r, 20, ['#f4c43a', '#d21f2a', '#2a3fd0'], 60, 0.75); brush(c, w, h, r); }],
  tiger: ['#d39a2e', 0.26, 0.75, (c, w, h, r) => { grad(c, w, h, [[0, '#e8b53e'], [0.5, '#c98422'], [1, '#f0c650']]); for (let x = -20; x < w; x += 16) { c.strokeStyle = r() > 0.4 ? 'rgba(70,34,6,.6)' : 'rgba(255,232,150,.5)'; c.lineWidth = 2 + 6 * r(); c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 30 * r(), h * 0.35, x - 24 * r(), h * 0.65, x + 18, h); c.stroke(); } }],
  hardened: ['#5a7fae', 0.26, 0.78, (c, w, h, r) => { c.fillStyle = '#5478a8'; c.fillRect(0, 0, w, h); blobs(c, w, h, r, 46, ['#3b6fd0', '#c8a04c', '#7fb0dc', '#6d4b8e', '#b98a3a'], 46, 0.8); brush(c, w, h, r); }],
  damascus: ['#878d94', 0.36, 0.8, (c, w, h, r) => { c.fillStyle = '#8d939a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { c.strokeStyle = i % 2 ? 'rgba(34,38,44,.75)' : 'rgba(225,230,235,.6)'; c.lineWidth = 1.2 + 1.6 * r(); c.beginPath(); const y0 = i * h / 40 - 8; for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 + 7 * Math.sin(x * 0.03 + i * 0.35) + 5 * Math.sin(x * 0.085 - i * 0.2)); c.stroke(); } }],
  crimson: ['#8e1b22', 0.3, 0.6, (c, w, h, r) => { c.fillStyle = '#9c1c24'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(16,6,8,.85)'; for (let k = 0; k < 4; k++) { const x0 = w * (0.12 + 0.27 * k), y0 = h * (0.25 + 0.5 * r()); for (let i = 0; i < 11; i++) { const a = i * Math.PI * 2 / 11 + r() * 0.2; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(a) * 110, y0 + Math.sin(a) * 110); c.stroke(); } for (let q = 12; q < 100; q += 13) { c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i <= 11; i++) { const a = i * Math.PI * 2 / 11; c.lineTo(x0 + Math.cos(a) * q, y0 + Math.sin(a) * q); } c.stroke(); } } }],
  black: ['#2a2c30', 0.42, 0.6, (c, w, h, r) => { c.fillStyle = '#2d3034'; c.fillRect(0, 0, w, h); brush(c, w, h, r, 0.1); }],
};
const made = new Map();
export function finish(name, hq) {
  const [avg, rough, metal, paint] = FINISH[name]; if (!hq) return mat(avg);
  let m = made.get(name); if (m) return m;
  try {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'); paint(c, 512, 128, rnd(7 + name.length));
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; m = material('#ffffff', rough, metal, { map });
  } catch { m = material(avg, rough, metal); }
  made.set(name, m); return m;
}

// ---- a ground blade: stations from the guard to the point, [y, back z, grind z, edge z, half thickness]. Between back and grind line it is flat, from there it
// thins out to the edge. flat / ground / back: surfaces; false: no back edge either (double-edged: the back is ground too, from `top` of the width)
export function blade(kit, flat, ground, S, { x = 0, double = 0 } = {}) {
  const y0 = S[0][0], y1 = S[S.length - 1][0], z0 = Math.min(...S.map(q => q[3])), z1 = Math.max(...S.map(q => q[1]));
  const uv = (p) => [(p[1] - y0) / (y1 - y0), (p[2] - z0) / (z1 - z0)];
  const strip = (at) => { const P = [], U = []; for (let i = 0; i + 1 < S.length; i++) for (const s of [1, -1]) { const [a, b] = at(S[i], s), [d, c] = at(S[i + 1], s), T = s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]; for (const p of T) { P.push(p[0] + x, p[1], p[2]); U.push(...uv(p)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return smooth(g); };
  const mid = (q) => q[1] - (q[1] - q[2]) * double;
  kit.obj.add(...[
    [flat, (q, s) => [[s * q[4], q[0], mid(q)], [s * q[4], q[0], q[2]]]],
    [ground, (q, s) => [[s * q[4], q[0], q[2]], [0, q[0], q[3]]]],
    [double ? ground : flat, (q, s) => [[0, q[0], q[1]], [s * q[4], q[0], mid(q)]]],
  ].map(([m, f]) => { const o = new THREE.Mesh(strip(f), m); o.castShadow = !kit.hq; return o; }));
}
// normals: smooth along the blade, hard across it (vertices at the same place within one strip and side share theirs)
function smooth(g) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, sum = new Map(), k = (i) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)},${n.getX(i) >= 0}`;
  for (let i = 0; i < p.count; i++) { const a = sum.get(k(i)) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); sum.set(k(i), a); }
  const N = []; for (let i = 0; i < p.count; i++) { const a = sum.get(k(i)), l = Math.hypot(...a) || 1; N.push(a[0] / l, a[1] / l, a[2] / l); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
// stations along smooth outlines: back / grind / edge as [y, z] points; n of them between y0 and y1, meeting in the point
export function stations(back, grind, edge, thick, y0, y1, n = 22) {
  const at = (L, y) => { let i = 0; while (i < L.length - 2 && y > L[i + 1][0]) i++; const [a, b] = [L[i], L[i + 1]], u = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), sl = (j) => j < 0 || j > L.length - 2 ? null : (L[j + 1][1] - L[j][1]) / (L[j + 1][0] - L[j][0]), s = sl(i), p = sl(i - 1), q = sl(i + 1), h = b[0] - a[0], m0 = p === null ? s : (p + s) / 2, m1 = q === null ? s : (q + s) / 2, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * m1; };
  const out = []; for (let i = 0; i <= n; i++) { const u = i / n, y = y0 + (y1 - y0) * (1 - Math.pow(1 - u, 1.5)), b = at(back, y), e = at(edge, y), last = i === n; out.push([y, b, last ? b : Math.max(e, Math.min(b, at(grind, y))), last ? b : Math.min(b, e), last ? 0.0001 : thick * Math.min(1, 0.25 + 3 * (y1 - y) / (y1 - y0))]); }
  return out;
}

// ---- the whole knife: B.obj is what turns in the hand. tip: [y, z] of the point; grip: the handle block the fist closes round
export function knife(g, hq) { const K = makeKit(g, { hq }), B = K.group(0, 0, 0); return { K, B, P: palette(hq) }; }
export const done = (B, tip, grip = {}, more = {}) => ({ blade: B.obj, muzzle: [0, tip[0], tip[1]], eject: [0.03, 0.03, 0], fore: [-0.02, -0.06, 0.03], ud: { grip: { y: 0, z: 0, rx: 0, w: 0.026, h: 0.084, d: 0.032, ...grip }, ...more } });
