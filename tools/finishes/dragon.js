// Dragon: two burnished gold dragons winding along the gun over green-black lacquer, breathing flame through engraved clouds.
// paint() draws everything with named colours: draw() gives it the real ones, mask() the same names as metal / rough / glow.
import { W, H, fill, gradient } from './tools.js';

const INK = { line: '#07100c', cloud: '#2c7453', cloud2: '#a98a34', dim: 'rgba(44,14,0,.32)', g0: '#8a4508', g1: '#dd9218', g2: '#ffc540', g3: '#fff0a8', belly: '#ffdf92', bellyLine: '#7a4a12', red: '#7c0802', orange: '#b92c00', hot: '#f28a00', eye: '#ffd21a', mouth: '#4a0806', tooth: '#fff0c8' };
const gold = 'rgb(205,66,30)', MASK = { dim: 'rgba(0,0,0,0)', line: 'rgb(90,110,0)', cloud: 'rgb(190,80,0)', cloud2: 'rgb(235,70,0)', g0: gold, g1: gold, g2: gold, g3: gold, belly: gold, bellyLine: gold, red: 'rgb(200,105,15)', orange: 'rgb(200,105,45)', hot: 'rgb(170,105,60)', eye: 'rgb(0,60,255)', mouth: 'rgb(0,90,30)', tooth: 'rgb(90,70,0)' };

// a stroke along a cubic that starts w wide and ends in a point
function lick(g, x0, y0, x1, y1, x2, y2, x3, y3, w) {
  const a = Math.hypot(x1 - x0, y1 - y0) || 1, b = Math.hypot(x2 - x1, y2 - y1) || 1, nx = (y0 - y1) / a * w / 2, ny = (x1 - x0) / a * w / 2, mx = (y1 - y2) / b * w / 2.6, my = (x2 - x1) / b * w / 2.6;
  g.beginPath(); g.moveTo(x0 + nx, y0 + ny); g.bezierCurveTo(x1 + nx, y1 + ny, x2 + mx, y2 + my, x3, y3); g.bezierCurveTo(x2 - mx, y2 - my, x1 - nx, y1 - ny, x0 - nx, y0 - ny); g.closePath();
}
function inked(g, c, f, w = 7) { g.strokeStyle = c.line; g.lineWidth = w; g.stroke(); g.fillStyle = f; g.fill(); }
// Catmull-Rom through points given in parts of the picture, cut into steps of d
function track(p, d) {
  const o = [], q = p.map(([x, y]) => [x * W, y * H]); let rest = 0, l = null;
  for (let i = 0; i < q.length - 1; i++) for (let k = 0; k < 60; k++) {
    const t = k / 60, A = q[Math.max(0, i - 1)], B = q[i], C = q[i + 1], D = q[Math.min(q.length - 1, i + 2)];
    const at = (j) => 0.5 * (2 * B[j] + (C[j] - A[j]) * t + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * t * t + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * t * t * t), n = [at(0), at(1)];
    if (l) { rest += Math.hypot(n[0] - l[0], n[1] - l[1]); if (rest >= d) { rest -= d; o.push(n); } } l = n;
  }
  return o;
}
// the scaled body from the tail to the head: thick(t) half its width, side: which side the fins stand on
function body(g, c, path, thick, side) {
  const d = 11, P = track(path, d), n = P.length, ramp = [c.g0, c.g1, c.g2, c.g3, c.g2, c.g1];
  for (let i = 1; i < n - 1; i++) {
    const [x, y] = P[i], tx0 = P[i + 1][0] - P[i - 1][0], ty0 = P[i + 1][1] - P[i - 1][1], l = Math.hypot(tx0, ty0) || 1, tx = tx0 / l, ty = ty0 / l, nx = ty * side, ny = -tx * side, R = thick(i / n);
    const at = (u, v) => [x + tx * u + nx * v * R, y + ty * u + ny * v * R];
    if (i % 4 === 1) { const a = at(8, 0.7), b = at(0, 1.35), e = at(-18, 1.6), f = at(-44, 1.5 + R / 80); lick(g, ...a, ...b, ...e, ...f, 32); inked(g, c, i % 8 === 1 ? c.orange : c.red, 6); }
    g.strokeStyle = c.line; g.lineWidth = R * 2 + 12; g.beginPath(); g.moveTo(...at(-d * 0.8, 0)); g.lineTo(...at(d * 0.7, 0)); g.stroke();
    g.strokeStyle = c.belly; g.lineWidth = d * 0.8; g.beginPath(); g.moveTo(...at(0, -0.98)); g.quadraticCurveTo(...at(-7, -0.7), ...at(-3, -0.3)); g.stroke();
    g.strokeStyle = c.bellyLine; g.lineWidth = 2; g.stroke();
    g.strokeStyle = c.line; g.lineWidth = 2.4; const m = 5, a0 = Math.atan2(ty, tx);
    for (let k = 0; k < m; k++) {
      const v = -0.3 + (k + (i % 2) * 0.5) * 1.28 / m, s = R * 0.24;
      g.fillStyle = ramp[Math.min(5, Math.round(k * 1.1 + (i % 2) * 0.5))]; g.beginPath(); g.ellipse(...at(-2, v), s * 1.35, s * 0.95, a0, Math.PI / 2, Math.PI * 1.5); g.lineTo(...at(6, v - 0.2)); g.lineTo(...at(6, v + 0.2)); g.closePath(); g.fill(); g.stroke();
    }
  }
  g.strokeStyle = c.dim;   // rounds the body: its shadow along the belly, a thinner one under the fins
  for (const [v, w] of [[-0.72, 0.6], [-0.9, 0.3], [0.86, 0.3]]) for (let i = 2; i < n - 3; i += 4) {
    g.beginPath(); g.lineWidth = thick(i / n) * w;
    for (let k = i; k <= Math.min(n - 2, i + 4); k++) { const u = P[k + 1][0] - P[k - 1][0], q = P[k + 1][1] - P[k - 1][1], l = Math.hypot(u, q) || 1, R = thick(k / n) * v * side; g.lineTo(P[k][0] + q / l * R, P[k][1] - u / l * R); }
    g.stroke();
  }
}
function flame(g, c, r, x, y, len, high, n) {   // a tongue of fire going left from (x, y)
  for (const [col, k] of [[c.red, 1], [c.orange, 0.74], [c.hot, 0.44]]) for (let i = 0; i < n; i++) {
    const v = (i + 0.5) / n * 2 - 1, L = len * k * (0.6 + r() * 0.5) * (1 - v * v * 0.35), h = high * k, e = (r() - 0.5) * high * 0.7;
    lick(g, x + 14, y + v * h * 0.15, x - L * 0.3, y + v * h * 1.1, x - L * 0.6, y + v * h * 0.3 - e, x - L, y + v * h * 0.9 + e, h * 0.62); if (k === 1) inked(g, c, col, 6); else { g.fillStyle = col; g.fill(); }
  }
}
function embers(g, c, r, x, y, len, high) {   // bright tongues pointed at both ends, and sparks
  for (let i = 0; i < 11; i++) { const u = x - 20 - r() * len * 0.7, v = y + (r() - 0.5) * high * 0.9, l = 50 + r() * 70, b = (r() - 0.5) * 36, w = 5 + r() * 5; g.beginPath(); g.moveTo(u, v); g.bezierCurveTo(u - l * 0.3, v + b - w, u - l * 0.7, v - b - w, u - l, v + b * 0.5); g.bezierCurveTo(u - l * 0.7, v - b + w, u - l * 0.3, v + b + w, u, v); g.fillStyle = [c.hot, c.red, c.hot, c.g3][i % 4]; g.fill(); }
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(x - r() * len * 1.1, y + (r() - 0.5) * high * 2.4, 2 + r() * 3, 0, 7); g.fillStyle = c.hot; g.fill(); }
}
function foot(g, c, x, y, a, s) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  lick(g, 90, -70, 60, -60, 20, -50, -10, 6, 54); inked(g, c, c.g1);
  for (let i = 0; i < 4; i++) { const k = (i - 1.5) * 24; lick(g, 4, k * 0.3 - 4, -26, k * 1.5 - 20, -52, k * 1.5 - 8, -58, k * 1.5 + 24, 22); inked(g, c, c.g2); lick(g, -44, k * 1.5 - 8, -56, k * 1.5 - 2, -64, k * 1.5 + 12, -60, k * 1.5 + 36, 13); inked(g, c, c.tooth, 4); }
  g.restore();
}
// the head in profile, looking left: about 250 long and 170 high round (0, 0)
function head(g, c, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  for (const [i, k] of [[0, c.red], [1, c.orange], [2, c.red], [3, c.orange], [4, c.red], [5, c.orange], [6, c.red]]) { const q = i - 3; lick(g, 40, q * 14, 90, q * 26 - 14, 130, q * 30 + 20, 200 - Math.abs(q) * 14, q * 34 - 14, 34); inked(g, c, k); lick(g, 50, q * 14, 90, q * 26 - 12, 126, q * 29 + 16, 170 - Math.abs(q) * 12, q * 32 - 4, 9); g.fillStyle = c.hot; g.fill(); }
  for (const [u, v] of [[0, 0], [-26, 8]]) { lick(g, 28 + u, -40 + v, 60 + u, -84 + v, 120 + u, -58 + v, 176 + u, -94 + v, 22); inked(g, c, c.g3); lick(g, 84 + u, -68 + v, 100 + u, -84 + v, 104 + u, -92 + v, 122 + u, -108 + v, 12); inked(g, c, c.g3, 5); }
  g.beginPath(); g.moveTo(40, 20); g.lineTo(-104, 12); g.lineTo(-96, 62); g.lineTo(30, 62); g.closePath(); inked(g, c, c.mouth);
  lick(g, 20, 48, -30, 30, -70, 60, -128, 34, 20); inked(g, c, c.orange, 4);
  g.beginPath(); g.moveTo(44, 24); g.quadraticCurveTo(10, 52, -50, 52); g.quadraticCurveTo(-86, 54, -104, 36); g.quadraticCurveTo(-112, 66, -76, 78); g.quadraticCurveTo(-10, 94, 58, 56); g.closePath(); inked(g, c, c.g1);
  for (const q of [-88, -66, -46, -28, -12]) { g.beginPath(); g.moveTo(q - 8, 54); g.lineTo(q - 2, q < -80 ? 26 : 36); g.lineTo(q + 8, 54); g.closePath(); inked(g, c, c.tooth, 3); }
  for (let i = 0; i < 4; i++) { lick(g, -50 + i * 26, 78, -46 + i * 26, 100, -24 + i * 30, 104, -20 + i * 34, 130, 20); inked(g, c, i % 2 ? c.red : c.orange, 5); }
  g.beginPath(); g.moveTo(40, 30); g.quadraticCurveTo(0, 12, -44, 20); g.quadraticCurveTo(-90, 32, -122, 24); g.quadraticCurveTo(-142, 10, -134, -10); g.quadraticCurveTo(-130, -36, -102, -34); g.quadraticCurveTo(-78, -14, -58, -30); g.quadraticCurveTo(-36, -58, 8, -56); g.quadraticCurveTo(70, -52, 86, -4); g.quadraticCurveTo(90, 38, 62, 52); g.quadraticCurveTo(46, 50, 40, 30); g.closePath(); inked(g, c, c.g2, 8);
  for (const [q, t] of [[-118, 30], [-96, 20], [-74, 16], [-52, 14], [-30, 13]]) { g.beginPath(); g.moveTo(q - 7, 24); g.lineTo(q, 24 + t); g.lineTo(q + 8, 22); g.closePath(); inked(g, c, c.tooth, 3); }
  g.save(); g.clip(); g.fillStyle = c.dim; for (const k of [0, 14]) { g.beginPath(); g.moveTo(-140, 14 + k); g.quadraticCurveTo(-60, k - 2, -10, 10 + k); g.quadraticCurveTo(44, 26 + k, 56, -20); g.quadraticCurveTo(70, -40, 64, -60); g.lineTo(120, -60); g.lineTo(120, 70); g.lineTo(-140, 70); g.closePath(); g.fill(); } g.restore();
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(2 + (i % 3) * 15 + (i > 2 && i < 6 ? 7 : 0), -14 + Math.floor(i / 3) * 12, 8, -1.2, 1.2); g.strokeStyle = c.g0; g.lineWidth = 2.6; g.stroke(); }
  lick(g, 34, 22, -10, 4, -60, 14, -126, 8, 12); g.fillStyle = c.g0; g.fill(); lick(g, -60, -22, -30, -44, 10, -44, 50, -34, 12); g.fillStyle = c.g3; g.fill(); lick(g, -128, -12, -112, -26, -90, -14, -60, -12, 10); g.fill();
  g.strokeStyle = c.line; g.lineWidth = 3.5; for (const [q, w] of [[40, -18], [52, 6], [56, 28]]) { g.beginPath(); g.arc(q, w, 15, -1.5, 1.6); g.stroke(); }
  for (const q of [-92, -78, -64]) { g.beginPath(); g.arc(q, -2, 9, 2.6, 5); g.stroke(); }
  g.beginPath(); g.ellipse(-116, -14, 9, 6, -0.5, 0, 7); g.fillStyle = c.line; g.fill();
  g.beginPath(); g.moveTo(-54, -14); g.quadraticCurveTo(-30, -38, 6, -26); g.quadraticCurveTo(-14, -4, -54, -14); g.closePath(); inked(g, c, c.eye, 9); g.beginPath(); g.ellipse(-24, -19, 4, 9, 0.2, 0, 7); g.fillStyle = c.line; g.fill();
  lick(g, -58, -20, -34, -50, 0, -44, 46, -74, 20); inked(g, c, c.orange, 5);
  lick(g, -118, 2, -170, -40, -190, 60, -250, 6, 11); inked(g, c, c.g3, 5);
  g.restore();
}
function cloud(g, c, x, y, s, f) {   // an engraved scroll cloud
  g.save(); g.translate(x, y); g.scale(s * f, s); g.lineWidth = 2.6 / s;
  for (const [u, v, R, t] of [[0, 0, 24, 11], [38, 10, 17, 10], [-36, 12, 15, 9]]) { g.beginPath(); for (let q = 0; q < t; q += 0.3) { const d = R * (1 - q / 13); g.lineTo(u + Math.cos(q + 2.6) * d, v + Math.sin(q + 2.6) * d); } g.stroke(); }
  for (const k of [0, 7]) { g.beginPath(); g.moveTo(-62, 26 + k); g.quadraticCurveTo(0, 36 + k, 60, 24 + k); g.quadraticCurveTo(90, 16 + k, 118 - k * 3, 28 + k); g.stroke(); }
  g.restore();
}
function paint(g, r, c) {
  for (let i = 0; i < 70; i++) { g.strokeStyle = i % 4 ? c.cloud : c.cloud2; cloud(g, c, (i % 10 + r() * 0.7) * W / 9.5, (Math.floor(i / 10) + r() * 0.7) * H / 6.6, 0.6 + r() * 0.45, r() < 0.5 ? 1 : -1); }
  // the upper dragon: pistol slides show this band
  body(g, c, [[0.5, 0.0], [0.42, 0.07], [0.32, 0.17], [0.21, 0.08], [0.1, 0.16], [-0.06, 0.06]].reverse(), (t) => 32 * (1 - t) + 5, 1);
  body(g, c, [[1.06, 0.06], [0.95, 0.16], [0.84, 0.1], [0.76, 0.1], [0.66, 0.13]], () => 30, -1);
  foot(g, c, 176, 285, 0.1, 0.85); foot(g, c, 690, 410, -0.2, 0.7); foot(g, c, 790, 300, -0.2, 0.85);
  // the great dragon: rises from the left, runs under the gun, comes back along the stock to the head on the receiver
  body(g, c, [[-0.06, 0.4], [0.07, 0.34], [0.17, 0.44], [0.25, 0.66], [0.36, 0.84], [0.47, 0.72], [0.56, 0.57], [0.67, 0.64], [0.78, 0.84], [0.9, 0.76], [1.06, 0.72]], (t) => 22 + 18 * Math.min(1, t * 2), 1);
  body(g, c, [[1.06, 0.34], [0.96, 0.44], [0.86, 0.5], [0.76, 0.42], [0.69, 0.36], [0.62, 0.38]], () => 40, -1);
  flame(g, c, r, 505, 50, 250, 50, 5); embers(g, c, r, 490, 50, 230, 50); head(g, c, 624, 46, 0.7, -0.04);
  flame(g, c, r, 474, 200, 370, 76, 6); embers(g, c, r, 464, 200, 340, 80); head(g, c, 604, 183, 0.96, 0.03);
}
export default {
  cover: true, metal: 1, rough: 1, glow: 1, res: 2, seed: 88,
  draw(g, r) { gradient(g, ['#04120d', '#0c3325', '#061c14', '#0e3a2a', '#04120d']); paint(g, r, INK); },
  mask(g, r) { fill(g, 'rgb(130,62,0)'); paint(g, r, MASK); },
};
