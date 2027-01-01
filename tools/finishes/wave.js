// Wave: a bow to Hokusai's Great Wave as a woodblock print on gold leaf: clawed cream foam over Prussian blue and indigo water, a red sun behind.
// paint() draws everything with named colours: draw() gives it the real ones, mask() the same names as metal / rough.
import { W, H, fill, gradient } from './tools.js';

const INK = { line: '#081633', navy: '#0d2354', blue: '#1b4c94', pale: '#79a9c8', cream: '#fbf1da', shade: '#93b4c4', sun: '#c81c0c', sun2: '#8c0f08', leaf: '#8f6424', leaf2: '#f4d894' };
const MASK = { line: 'rgb(90,60,0)', navy: 'rgb(150,48,0)', blue: 'rgb(150,48,0)', pale: 'rgb(110,70,0)', cream: 'rgb(0,125,0)', shade: 'rgb(0,125,0)', sun: 'rgb(150,62,0)', sun2: 'rgb(150,62,0)', leaf: 'rgb(200,120,0)', leaf2: 'rgb(225,60,0)' };

// the back and the hollow of a wave whose tip is at (0, 0): a tall curl and a long low roller
const CURL = [[[760, 900], [520, 210], [400, 50], [270, -45], [130, -78], [30, -50], [-28, 24]], [[-420, 900], [-60, 330], [90, 220], [150, 110], [112, 34], [50, 4], [-28, 24]]];
const ROLL = [[[1100, 900], [700, 150], [520, 20], [350, -52], [170, -70], [40, -38], [-40, 34]], [[-620, 900], [-160, 260], [40, 190], [150, 128], [140, 60], [60, 14], [-40, 34]]];
function along(p, t) {   // Catmull-Rom, t 0..1
  const f = Math.min(0.9999, Math.max(0, t)) * (p.length - 1), i = Math.floor(f), u = f - i, A = p[Math.max(0, i - 1)], B = p[i], C = p[i + 1], D = p[Math.min(p.length - 1, i + 2)];
  return [0, 1].map((j) => 0.5 * (2 * B[j] + (C[j] - A[j]) * u + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * u * u + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * u * u * u));
}
// one finger of foam from (x, y) towards a, bending by b, with smaller claws on it (deep: how many times over)
function hook(g, x, y, a, L, b, deep) {
  const w = L * 0.2, e = a + b, px = x + Math.cos(a) * L * 0.55, py = y + Math.sin(a) * L * 0.55, ex = px + Math.cos(e) * L * 0.5, ey = py + Math.sin(e) * L * 0.5, c = Math.cos(a + Math.PI / 2) * w, s = Math.sin(a + Math.PI / 2) * w;
  g.moveTo(x + c, y + s); g.quadraticCurveTo(px + c, py + s, ex, ey); g.quadraticCurveTo(px - c * 0.8, py - s * 0.8, x - c, y - s); g.closePath();
  if (deep) for (const [k, q, l] of [[0.34, -0.9, 0.52], [0.3, 0.95, 0.5], [0.62, -0.7, 0.42]]) hook(g, x + Math.cos(a) * L * k, y + Math.sin(a) * L * k, a + q, L * l, b * 1.2, deep - 1);
}
function wave(g, r, c, kind, x, y, s) {
  const [OUT, IN] = kind, big = s > 0.7, at = (t, k) => { const a = along(OUT, t), b = along(IN, t); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const band = (a, b, e) => { g.beginPath(); for (let t = 0; t <= e; t += 0.03) g.lineTo(...at(t, a)); g.lineTo(...at(e, (a + b) / 2)); for (let t = e; t >= 0; t -= 0.03) g.lineTo(...at(t, b)); g.closePath(); };
  g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round';
  band(0, 1, 1); g.strokeStyle = c.line; g.lineWidth = 11; g.stroke(); g.fillStyle = c.navy; g.fill();
  for (const [a, b, k] of [[0.05, 0.1, 'pale'], [0.1, 0.22, 'blue'], [0.3, 0.345, 'cream'], [0.345, 0.42, 'blue'], [0.52, 0.56, 'pale'], [0.56, 0.66, 'blue'], [0.76, 0.795, 'cream'], [0.795, 0.87, 'blue'], [0.93, 1, 'pale']]) { band(a, b, 0.97); g.fillStyle = c[k]; g.fill(); }
  for (const [a, k] of [[0.155, 'pale'], [0.19, 'line'], [0.255, 'pale'], [0.385, 'line'], [0.455, 'pale'], [0.485, 'blue'], [0.6, 'line'], [0.63, 'pale'], [0.7, 'blue'], [0.73, 'pale'], [0.835, 'pale'], [0.9, 'blue'], [0.965, 'line']]) { g.beginPath(); for (let t = 0; t <= 0.95; t += 0.03) g.lineTo(...at(t, a)); g.strokeStyle = c[k]; g.lineWidth = 2.8; g.stroke(); }
  // foam: fingers over the hollow and along the crest, then the mass they grow from, thinning to a point down the back
  const thick = (t) => { const a = along(OUT, t), b = along(IN, t), u = Math.min(1, Math.max(0, (t - 0.28) / 0.45)); return Math.min(0.42, (big ? 58 : 64) * u * u * (3 - 2 * u) / Math.hypot(a[0] - b[0], a[1] - b[1])); };
  const finger = (p, a, L, b) => {
    g.beginPath(); hook(g, ...p, a, L, b, 1); g.strokeStyle = c.line; g.lineWidth = 8; g.stroke(); g.fillStyle = c.cream; g.fill();
    g.strokeStyle = c.shade; g.lineWidth = 4; const ca = Math.cos(a), sa = Math.sin(a); g.beginPath(); g.moveTo(...p); g.quadraticCurveTo(p[0] + ca * L * 0.5, p[1] + sa * L * 0.5, p[0] + ca * L * 0.5 + Math.cos(a + b) * L * 0.28, p[1] + sa * L * 0.5 + Math.sin(a + b) * L * 0.28); g.stroke();
  };
  const n = big ? 8 : 6;
  for (let i = 0; i < n; i++) { const t = 0.58 + i * 0.36 / n; finger(at(t, 0.06), 4.3 - i * 0.9 / n, (big ? 50 : 58) + r() * 20, -0.9); }
  for (let i = 0; i < n; i++) { const t = 0.5 + i * 0.48 / n; finger(at(t, thick(t) * 0.75), 1.6 + i * 1.3 / n + (r() - 0.5) * 0.3, (big ? 84 : 96) + r() * 34, 0.9 + r() * 0.4); }
  g.beginPath(); for (let t = 0.28; t <= 1; t += 0.01) { const p = at(t, 0), k = Math.min(1, (t - 0.28) * 4); g.lineTo(p[0] + 2, p[1] - 9 * k * Math.abs(Math.sin(t * 50))); }
  for (let t = 1; t >= 0.28; t -= 0.01) g.lineTo(...at(t, thick(t) * (0.9 + 0.2 * Math.abs(Math.sin(t * 42))))); g.closePath(); g.strokeStyle = c.line; g.lineWidth = 8; g.stroke(); g.fillStyle = c.shade; g.fill();
  g.beginPath(); for (let t = 0.28; t <= 1; t += 0.01) { const p = at(t, 0), k = Math.min(1, (t - 0.28) * 4); g.lineTo(p[0] + 2, p[1] - 9 * k * Math.abs(Math.sin(t * 50))); }
  for (let t = 1; t >= 0.28; t -= 0.01) g.lineTo(...at(t, thick(t) * (0.62 + 0.2 * Math.abs(Math.sin(t * 42 + 1))))); g.closePath(); g.fillStyle = c.cream; g.fill();   // the rest stays in shade
  g.lineWidth = 4; for (const [k, a, b, q] of [[0.24, 0.4, 0.97, 'shade'], [0.5, 0.36, 0.74, 'blue'], [0.26, 0.3, 0.52, 'blue'], [0.5, 0.78, 0.96, 'shade'], [0.76, 0.44, 0.97, 'shade']]) { g.strokeStyle = c[q]; g.beginPath(); for (let t = a; t <= b; t += 0.01) g.lineTo(...at(t, thick(t) * k)); g.stroke(); }
  for (let i = 0; i < 26; i++) { const a = 2.3 + r() * 2, d = 80 + r() * 110, R = 3 + r() * r() * 9; g.beginPath(); g.arc(50 + Math.cos(a) * d * 1.3, -10 + Math.sin(a) * d * 0.9, R, 0, 7); g.strokeStyle = c.line; g.lineWidth = 5; g.stroke(); g.fillStyle = c.cream; g.fill(); }
  g.restore();
}
function paint(g, r, c) {
  // the sky: gold leaf with the old pattern of wave scales pressed into it
  for (let j = 0; j < 14; j++) for (let i = 0; i < 20; i++) for (const [R, k] of [[27, 'leaf'], [19, 'leaf2'], [11, 'leaf']]) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * 54, j * 20 + 8, R, Math.PI * 1.17, Math.PI * 1.83); g.strokeStyle = c[k]; g.lineWidth = 2.4; g.stroke(); }
  g.fillStyle = c.sun; g.beginPath(); g.arc(405, 108, 104, 0, 7); g.fill(); g.strokeStyle = c.sun2; for (let i = 0; i < 11; i++) { const y = 92 + i * 11, q = Math.sqrt(Math.max(0, 104 * 104 - (y - 108) ** 2)); g.lineWidth = 1 + i * 0.5; g.beginPath(); g.moveTo(405 - q, y); g.lineTo(405 + q, y); g.stroke(); }
  for (const w of [[ROLL, 840, 62, 0.6], [CURL, 80, 62, 0.62], [CURL, 545, 72, 0.9], [ROLL, -60, 190, 0.5], [CURL, 265, 218, 0.6], [CURL, 800, 205, 0.62], [CURL, 545, 205, 0.74], [ROLL, 60, 330, 0.55], [CURL, 380, 375, 0.6], [ROLL, 760, 380, 0.5]]) wave(g, r, c, ...w);
}
export default {
  cover: true, metal: 1, rough: 1, res: 2, seed: 1831,
  draw(g, r) { gradient(g, ['#dcae58', '#e8bf70', '#d6a552'], W, H); paint(g, r, INK); },
  mask(g, r) { fill(g, 'rgb(165,85,0)'); paint(g, r, MASK); },
};
