// Beast: a horde of neon monsters in thick comic ink, staring eyes, teeth and fur from the muzzle to the stock.
// paint() draws everything with named colours: draw() gives it the real ones, mask() the same names as metal / rough / glow.
import { W, H, fill, gradient } from './tools.js';

const INK = { line: '#08050f', teal: '#12d6c0', teal2: '#0a7f8e', teal3: '#9dffe6', mag: '#f0249a', mag2: '#8a1478', mag3: '#ff9ade', org: '#ee6000', org2: '#a02806', org3: '#ffd23c', acid: '#c8f51e', white: '#fff8e0', vein: '#e84a5a', bone: '#e0b06a', gum: '#b00e64', dark: '#1c0630', purple: '#4a1c8c' };
const MASK = { line: 'rgb(0,110,0)', teal: 'rgb(120,55,50)', teal2: 'rgb(140,60,25)', teal3: 'rgb(30,70,150)', mag: 'rgb(120,55,70)', mag2: 'rgb(140,60,25)', mag3: 'rgb(30,70,130)', org: 'rgb(120,55,45)', org2: 'rgb(140,60,25)', org3: 'rgb(30,70,150)', acid: 'rgb(0,50,230)', white: 'rgb(0,50,40)', vein: 'rgb(0,50,40)', bone: 'rgb(0,60,20)', gum: 'rgb(0,60,50)', dark: 'rgb(0,80,0)', purple: 'rgb(60,90,30)' };

// a stroke along a cubic that starts w wide and ends in a point
function lick(g, x0, y0, x1, y1, x2, y2, x3, y3, w) {
  const a = Math.hypot(x1 - x0, y1 - y0) || 1, b = Math.hypot(x2 - x1, y2 - y1) || 1, nx = (y0 - y1) / a * w / 2, ny = (x1 - x0) / a * w / 2, mx = (y1 - y2) / b * w / 2.6, my = (x2 - x1) / b * w / 2.6;
  g.beginPath(); g.moveTo(x0 + nx, y0 + ny); g.bezierCurveTo(x1 + nx, y1 + ny, x2 + mx, y2 + my, x3, y3); g.bezierCurveTo(x2 - mx, y2 - my, x1 - nx, y1 - ny, x0 - nx, y0 - ny); g.closePath();
}
function inked(g, c, f, w = 7) { g.strokeStyle = c.line; g.lineWidth = w; g.stroke(); g.fillStyle = f; g.fill(); }
// fur over an ellipse: rings of curved tufts from the outside in, k = [dark, body, light]
function fur(g, c, r, x, y, rx, ry, k, L) {
  for (let ring = 0; ring < 4; ring++) {
    const s = 1 - ring * 0.24, n = Math.round((rx + ry) * s / 11);
    for (let i = 0; i < n; i++) {
      const a = (i + r() * 0.5) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), l = L * (0.7 + r() * 0.6), b = (r() < 0.5 ? -1 : 1) * l * 0.3, px = x + ca * rx * s * 0.8, py = y + sa * ry * s * 0.8;
      lick(g, px, py, px + ca * l * 0.4 - sa * b, py + sa * l * 0.4 + ca * b, px + ca * l * 0.8 - sa * b, py + sa * l * 0.8 + ca * b, px + ca * l, py + sa * l + l * 0.25, 26); inked(g, c, k[ring === 0 ? 0 : r() < 0.25 ? 0 : 1], 5);
      if (r() < 0.55) { lick(g, px, py, px + ca * l * 0.4 - sa * b, py + sa * l * 0.4 + ca * b, px + ca * l * 0.6 - sa * b, py + sa * l * 0.6 + ca * b, px + ca * l * 0.8, py + sa * l * 0.8, 6); g.fillStyle = k[2]; g.fill(); }
    }
  }
}
// a staring eye, looking along (dx, dy), lid: how far the angry lid comes down, its slant a
function eye(g, c, r, x, y, R, iris, lid, a, dx, dy, skin) {
  g.beginPath(); g.ellipse(x, y, R * 1.05, R, 0, 0, 7); inked(g, c, c.white, 15);
  g.strokeStyle = c.vein; g.lineWidth = 2.2; for (let i = 0; i < 11; i++) { const q = i / 11 * 6.28 + r() * 0.4, s = R * 0.97, e = R * (0.6 + r() * 0.12), b = q + (r() - 0.5) * 0.4; g.beginPath(); g.moveTo(x + Math.cos(q) * s, y + Math.sin(q) * s); g.lineTo(x + Math.cos(q + 0.1) * (s + e) / 2, y + Math.sin(q + 0.1) * (s + e) / 2); g.lineTo(x + Math.cos(b) * e, y + Math.sin(b) * e); g.stroke(); }
  const ix = x + dx * R * 0.3, iy = y + dy * R * 0.3;
  g.beginPath(); g.arc(ix, iy, R * 0.58, 0, 7); inked(g, c, iris[0], 6);
  g.strokeStyle = iris[1]; g.lineWidth = R * 0.07; for (let i = 0; i < 16; i++) { const q = i / 16 * 6.28; g.beginPath(); g.moveTo(ix + Math.cos(q) * R * 0.28, iy + Math.sin(q) * R * 0.28); g.lineTo(ix + Math.cos(q) * R * 0.5, iy + Math.sin(q) * R * 0.5); g.stroke(); }
  g.beginPath(); g.ellipse(ix, iy, R * 0.15, R * 0.42, 0, 0, 7); g.fillStyle = c.line; g.fill();
  g.beginPath(); g.ellipse(ix - R * 0.22, iy - R * 0.24, R * 0.13, R * 0.1, -0.6, 0, 7); g.fillStyle = c.white; g.fill();
  if (lid) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, R * 1.14, R * 1.1, 0, Math.PI + lid, -lid); g.closePath(); inked(g, c, skin[1], 8); g.save(); g.clip();
    for (let i = 0; i < 26; i++) { const q = i / 25, v = -R * (0.52 + (i % 3) * 0.2); g.beginPath(); g.ellipse((q * 2 - 1) * R, v, R * 0.055 * (1.6 - i % 3 * 0.35), R * 0.05 * (1.6 - i % 3 * 0.35), 0, 0, 7); g.fillStyle = skin[0]; g.fill(); } g.restore(); lick(g, -R * 0.8, -R * 0.75 * Math.cos(lid), -R * 0.2, -R * 0.98, R * 0.2, -R * 0.98, R * 0.7, -R * 0.7, R * 0.14); g.fillStyle = skin[2]; g.fill(); g.restore(); }
}
// a mouth between x0 and x1 along y, bent by sag, open by h, with n teeth above and below
function mouth(g, c, r, x0, x1, y, sag, h, n) {
  const top = (t) => y + sag * 4 * t * (1 - t) - h * 0.5 * Math.pow(4 * t * (1 - t), 0.4), low = (t) => y + sag * 4 * t * (1 - t) + h * 0.5 * Math.pow(4 * t * (1 - t), 0.4), X = (t) => x0 + (x1 - x0) * t;
  g.beginPath(); for (let t = 0; t <= 1.001; t += 0.04) g.lineTo(X(t), top(Math.min(1, t))); for (let t = 1; t >= -0.001; t -= 0.04) g.lineTo(X(t), low(Math.max(0, t))); g.closePath(); g.lineJoin = 'round';
  g.strokeStyle = c.line; g.lineWidth = 26; g.stroke(); g.strokeStyle = c.gum; g.lineWidth = 14; g.stroke(); g.fillStyle = c.dark; g.fill();
  for (const [f, s, k, o] of [[low, -1, 0.5, 0.5], [top, 1, 0.62, 0]]) for (let i = 0; i < n; i++) {
    const t = (i + 0.5 + o * 0.6) / (n + o), w = 0.56 / n, l = h * k * (0.75 + r() * 0.5) * Math.pow(4 * t * (1 - t), 0.35), a = X(t - w), b = X(t + w), m = X(t + (r() - 0.5) * w);
    g.beginPath(); g.moveTo(a, f(t - w) - s * 3); g.quadraticCurveTo(a + (m - a) * 0.3, f(t) + s * l * 0.7, m, f(t) + s * l); g.quadraticCurveTo(b + (m - b) * 0.3, f(t) + s * l * 0.7, b, f(t + w) - s * 3); g.closePath(); inked(g, c, c.white, 6);
    g.beginPath(); g.moveTo(b - 2, f(t) - s * 2); g.quadraticCurveTo(b + (m - b) * 0.3, f(t) + s * l * 0.7, m, f(t) + s * l * 0.96); g.quadraticCurveTo(a + (b - a) * 0.66, f(t) + s * l * 0.5, a + (b - a) * 0.62, f(t) - s * 2); g.closePath(); g.fillStyle = c.bone; g.fill();
    g.beginPath(); g.ellipse((a + b) / 2, f(t) - s * 3, (b - a) * 0.5, 9, 0, 0, 7); inked(g, c, c.gum, 4);
  }
}
// a tentacle with suckers through four points, k = [dark, body, light]
function arm(g, c, x0, y0, x1, y1, x2, y2, x3, y3, w, k) {
  lick(g, x0, y0, x1, y1, x2, y2, x3, y3, w); inked(g, c, k[1], 13);
  lick(g, x0, y0 + w * 0.26, x1, y1 + w * 0.26, x2, y2 + w * 0.2, x3, y3, w * 0.42); g.fillStyle = k[0]; g.fill();
  for (let i = 1; i < 15; i++) {
    const t = i / 16, u = 1 - t, x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3, R = w * 0.17 * (1 - t * 0.75);
    for (const q of [0.1, 0.27, 0.4]) { g.beginPath(); g.ellipse(x + q * w * 0.5, y - q * w * (1 - t * 0.9), R * (0.62 - q), R * (0.5 - q * 0.7), 0.4, 0, 7); g.fillStyle = q < 0.2 ? k[2] : k[0]; g.fill(); }   // spotted back
    g.beginPath(); g.ellipse(x, y + w * 0.2 * u, R * 1.1, R, 0, 0, 7); inked(g, c, k[2], 4); g.beginPath(); g.arc(x, y + w * 0.2 * u, R * 0.45, 0, 7); g.fillStyle = c.line; g.fill();
  }
}
function paint(g, r, c) {
  const T = [c.teal2, c.teal, c.teal3], M = [c.mag2, c.mag, c.mag3], O = [c.org2, c.org, c.org3], A = [c.acid, c.teal2], B = [c.org3, c.org2], D = [c.mag, c.org3];
  for (let i = 0; i < 190; i++) { const x = r() * W, y = r() * H, a = r() * 6.3, l = 50 + r() * 50; lick(g, x, y, x + Math.cos(a) * l * 0.4, y + Math.sin(a) * l * 0.4, x + Math.cos(a + 0.5) * l * 0.8, y + Math.sin(a + 0.5) * l * 0.8, x + Math.cos(a + 1) * l, y + Math.sin(a + 1) * l, 17); inked(g, c, [c.purple, c.mag2, c.purple, c.teal2][i % 4], 4); }
  // front of the gun: arms reaching for the muzzle
  arm(g, c, -60, 340, 120, 470, 250, 230, 400, 400, 120, O); arm(g, c, -60, 150, 120, 270, 210, 110, 380, 270, 110, T); arm(g, c, -60, 70, 60, 50, 190, 200, 350, 110, 74, M);
  arm(g, c, 300, 580, 330, 430, 430, 470, 400, 330, 110, M); arm(g, c, 120, 580, 180, 430, 260, 470, 230, 370, 90, T); arm(g, c, 680, 580, 690, 430, 600, 420, 660, 290, 100, O);
  // the one on the stock and the grip (orange)
  fur(g, c, r, 890, 250, 150, 160, O, 62); mouth(g, c, r, 745, 1010, 335, 26, 84, 8); eye(g, c, r, 905, 205, 60, A, 0.35, 0.18, -0.7, 0.1, O); eye(g, c, r, 800, 245, 30, D, 0.3, -0.2, -0.5, 0.3, O);
  arm(g, c, 1070, 390, 900, 400, 860, 500, 700, 440, 74, M); arm(g, c, 1040, 470, 940, 440, 900, 540, 780, 520, 60, T);
  // a small one between them: the grip of a pistol
  fur(g, c, r, 690, 420, 55, 70, M, 46); eye(g, c, r, 694, 400, 36, B, 0.3, -0.15, -0.6, 0.2, M);
  // the big one on the receiver (teal), its tongue down the magazine
  fur(g, c, r, 530, 190, 235, 105, T, 64); mouth(g, c, r, 318, 742, 215, 16, 98, 12);
  g.beginPath(); g.moveTo(455, 245); g.bezierCurveTo(450, 330, 405, 390, 425, 450); g.bezierCurveTo(450, 510, 560, 470, 590, 410); g.bezierCurveTo(615, 350, 590, 300, 600, 245); g.closePath(); inked(g, c, c.mag, 13);
  lick(g, 530, 255, 535, 330, 500, 380, 480, 440, 18); g.fillStyle = c.mag2; g.fill(); lick(g, 475, 265, 470, 330, 440, 390, 440, 430, 12); g.fillStyle = c.mag3; g.fill();
  for (let y = 0; y < 15; y++) for (let x = 0; x < 8; x++) { const u = x / 7, k = y / 14; g.beginPath(); g.arc(590 - u * 75 - k * 38, 262 + y * 12 + (x % 2) * 6, 4.6 * (1 - u) + 0.6, 0, 7); g.fillStyle = c.gum; g.fill(); }   // printed dots
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(458 + r() * 50, 290 + r() * 130, 5, 7, 0.3, 0, 7); inked(g, c, c.mag3, 4); }
  eye(g, c, r, 425, 128, 42, B, 0.35, 0.25, -0.6, 0.2, T); eye(g, c, r, 560, 122, 52, A, 0.3, -0.12, -0.7, 0.2, T); eye(g, c, r, 680, 142, 34, D, 0.4, -0.3, -0.5, 0.2, T);
  fur(g, c, r, 975, 40, 70, 44, T, 44);
  // the one along the top (magenta): pistol slides show this band
  fur(g, c, r, 480, 28, 440, 52, M, 42); mouth(g, c, r, 200, 560, 50, 6, 74, 11); eye(g, c, r, 640, 48, 42, A, 0.35, 0.2, -0.7, 0.2, M); eye(g, c, r, 745, 46, 34, B, 0.35, -0.2, -0.7, 0.2, M); eye(g, c, r, 850, 42, 38, D, 0.4, 0.1, -0.7, 0.2, M); eye(g, c, r, 120, 58, 34, A, 0.4, 0.1, -0.7, 0.2, M); eye(g, c, r, 965, 58, 40, B, 0.35, -0.15, -0.7, 0.2, T);
}
export default {
  cover: true, metal: 1, rough: 1, glow: 1, res: 2, seed: 311,
  draw(g, r) { gradient(g, ['#0c0618', '#1a0a34', '#0a0614']); paint(g, r, INK); },
  mask(g, r) { fill(g, 'rgb(60,90,0)'); paint(g, r, MASK); },
};
