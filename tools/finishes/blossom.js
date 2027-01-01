// A cherry tree in full bloom winding along the whole gun: lacquered branches, layered blossoms, a pale-gold moon, gold waves and clouds on
// a night sky. draw and mask run the same painter; ink(colour, mask) picks the colour of the picture or of the metal/rough/glow map.
import { W, H, wrap } from './tools.js';
const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
const hex = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(mix(v, b[i], t))) + ')';

const TRUNK = [[1080, 440], [930, 330], [810, 300], [700, 345], [590, 305], [480, 222], [370, 248], [250, 196], [130, 218], [-40, 178]];
const LIMBS = [   // points, thickness at the start and the end
  [[[820, 300], [760, 205], [650, 118], [520, 105], [400, 55], [290, 88], [170, 40], [60, 70]], 30, 8],
  [[[600, 308], [530, 375], [420, 398], [300, 355], [170, 418], [40, 375]], 28, 8],
  [[[930, 330], [940, 215], [880, 120], [975, 40]], 28, 8],
  [[[700, 345], [690, 425], [610, 470], [480, 490], [370, 470]], 26, 7],
  [[[860, 312], [850, 400], [780, 460], [800, 530]], 22, 8],
  [[[490, 228], [440, 178], [350, 160], [270, 172], [200, 140]], 18, 7],
  [TRUNK, 60, 17],
];
const TWIG = [[505, 240], [550, 222], [590, 232], [640, 205], [690, 212]];   // the bare one before the moon
// a smooth line through the points: [x, y, normal x, normal y]
function curve(p) {
  const o = [], at = (i) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 14; k++) {
    const t = k / 14, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    o.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  return o.map(([x, y], i) => { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x, y, (b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
}
function branch(g, r, ink, line, w0, w1) {
  const n = line.length, ph = r() * 9, w = line.map((_, i) => mix(w0, w1, Math.pow(i / n, 0.75)) * (1 + 0.16 * Math.sin(i * 0.9 + ph) + (r() - 0.5) * 0.3) / 2);
  const side = (k, a = 0, b = n) => { for (let i = a; i < b; i++) g.lineTo(line[i][0] + line[i][2] * w[i] * k, line[i][1] + line[i][3] * w[i] * k); };
  const body = (grow) => { g.beginPath(); side(grow); for (let i = n - 1; i >= 0; i--) g.lineTo(line[i][0] - line[i][2] * w[i] * grow, line[i][1] - line[i][3] * w[i] * grow); g.closePath(); g.fill(); };
  const up = line[n >> 1][3] < 0 ? 1 : -1;   // the side the light falls on
  g.fillStyle = ink('#07050c', 'rgb(60,90,0)'); body(1.16);
  g.fillStyle = ink('#371a24', 'rgb(70,60,0)'); body(0.95);
  for (let k = 0; k < 7; k++) {   // bark: shade below, light above
    const q = up * (-0.75 + k * 0.25);
    for (let i = Math.floor(r() * 5); i < n - 3;) {
      const b = Math.min(n, i + 4 + Math.floor(r() * 12));
      g.strokeStyle = ink(['#8a3f4c', '#160a14', '#2b131d', '#5e2d34', '#8f4a45', '#cf8062', '#ffd0a0'][k], k > 4 ? 'rgb(150,60,0)' : 'rgb(70,70,0)'); g.lineWidth = Math.max(0.7, w[i] * (k === 6 ? 0.13 : 0.2)); g.beginPath(); side(q + (r() - 0.5) * 0.12, i, b); g.stroke(); i = b + Math.floor(r() * 4);
    }
  }
}
const petal = (c) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-0.5, -0.2, -0.78, -0.86, -0.2, -1); c.quadraticCurveTo(-0.06, -0.96, 0, -0.84); c.quadraticCurveTo(0.06, -0.96, 0.2, -1); c.bezierCurveTo(0.78, -0.86, 0.5, -0.2, 0, 0); };
// one petal from (0, 0) upwards, 1 long; tone: [base, middle, rim, ink line]
function drawPetal(c, r, ink, tone) {
  const q = c.createLinearGradient(0, 0, 0, -1); tone.slice(0, 3).forEach((v, i) => q.addColorStop([0.08, 0.5, 0.95][i], v));
  petal(c); c.fillStyle = ink(q, 'rgb(25,125,70)'); c.fill();
  if (ink(0, 1)) return;
  c.save(); c.clip(); c.lineWidth = 0.34; c.strokeStyle = tone[0]; c.globalAlpha = 0.32; c.beginPath(); c.moveTo(0, 0.05); c.bezierCurveTo(0.6, -0.1, 0.95, -0.9, 0.3, -1.15); c.stroke();   // the shaded side
  c.globalAlpha = 0.5; c.lineWidth = 0.018; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 0.02, -0.15); c.quadraticCurveTo(i * 0.11, -0.45, i * 0.12, -0.74 - (i & 1) * 0.08); c.stroke(); }
  c.restore(); petal(c); c.lineWidth = 0.035; c.strokeStyle = tone[3]; c.stroke();
}
const TONES = [['#5d123f', '#8f2c62', '#b34b80', '#3a0a2c'], ['#a82560', '#e06a9b', '#f7a9c6', '#6d1644'], ['#c72a72', '#f58cb8', '#ffd3e4', '#861c50'], ['#d8457f', '#fbb9d4', '#fff1f6', '#982e62']];
const sprite = (f) => { const s = document.createElement('canvas'), c = s.getContext('2d'); s.width = s.height = 208; c.translate(104, 104); c.scale(92, 92); f(c); return s; };
function flower(c, r, ink, tone, double) {
  for (let L = double ? 0 : 1; L < 2; L++) for (let p = 0; p < 5; p++) {
    c.save(); c.rotate((p * 2 + L * 0.5) * TAU / 5 + (r() - 0.5) * 0.14); const s = (L && double ? 0.76 : 1) * (0.93 + r() * 0.1); c.scale(s * (0.94 + r() * 0.12), s); drawPetal(c, r, ink, tone); c.restore();
  }
  c.fillStyle = ink(tone[3], 'rgb(60,110,40)'); c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 10, d = i % 2 ? 0.1 : 0.25; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.fill();
  for (let i = 0; i < 15; i++) {   // stamens
    const a = (i + r() * 0.6) * TAU / 15, d = 0.26 + r() * 0.24, x = Math.cos(a) * d, y = Math.sin(a) * d;
    c.strokeStyle = ink('#fff0d2', 'rgb(200,80,60)'); c.lineWidth = 0.022; c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.stroke();
    c.fillStyle = ink('#ffc53d', 'rgb(255,70,90)'); c.beginPath(); c.arc(x, y, 0.042, 0, TAU); c.fill();
  }
}
function leaf(c, ink) {
  c.beginPath(); c.moveTo(0, 0.1); c.bezierCurveTo(-0.5, -0.2, -0.3, -0.7, 0, -1.05); c.bezierCurveTo(0.3, -0.7, 0.5, -0.2, 0, 0.1);
  const q = c.createLinearGradient(-0.35, 0, 0.35, 0); ['#a8683a', '#7c4a30', '#2f3a2c', '#56603a'].forEach((v, i) => q.addColorStop([0, 0.49, 0.5, 1][i], v));
  c.fillStyle = ink(q, 'rgb(90,90,0)'); c.fill(); c.strokeStyle = ink('#e0b070', 'rgb(220,70,0)'); c.lineWidth = 0.03; c.beginPath(); c.moveTo(0, 0.2); c.lineTo(0, -0.95); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { c.moveTo(0, -0.05 - i * 0.16); c.lineTo(s * 0.24, -0.25 - i * 0.16); } c.stroke();
}
function bud(c, ink) {
  c.strokeStyle = c.fillStyle = ink('#6b2434', 'rgb(70,90,0)'); c.lineWidth = 0.07; c.beginPath(); c.moveTo(0, 1); c.quadraticCurveTo(0.1, 0.4, 0, 0); c.stroke();
  const q = c.createLinearGradient(-0.3, 0, 0.3, 0); ['#ffc4d6', '#ec6f9d', '#a42558'].forEach((v, i) => q.addColorStop(i / 2, v));
  c.fillStyle = ink(q, 'rgb(25,120,70)'); c.beginPath(); c.moveTo(0, 0.1); c.bezierCurveTo(-0.5, -0.1, -0.3, -0.7, 0, -0.85); c.bezierCurveTo(0.3, -0.7, 0.5, -0.1, 0, 0.1); c.fill();
  c.fillStyle = ink('#6b2434', 'rgb(70,90,0)'); c.beginPath(); c.moveTo(-0.24, -0.18); c.lineTo(0, 0.25); c.lineTo(0.24, -0.18); c.lineTo(0.08, -0.06); c.lineTo(0, -0.3); c.lineTo(-0.08, -0.06); c.fill();
}
function sky(g, ink) {
  const R = 32;   // waves, far rows first; gold where the slow field is high
  for (let j = -2; j < 36; j++) for (let i = -1; i <= 17; i++) {
    const x = (i + (j & 1) / 2) * R * 2, y = j * R / 2, a = x / W * TAU, b = y / H * TAU, f = Math.sin(a * 2 + Math.sin(b) * 1.3 + 0.6) + Math.sin(b * 2 - a + 1.1), t = Math.max(0, Math.min(1, f * 0.9 - 0.1)), p = 0.5 + 0.5 * Math.sin(a + b + 2.4);
    g.fillStyle = ink(hex([14, 30, 88], [88, 20, 92], p), 'rgb(120,85,0)'); g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    for (let k = 0; k < 4; k++) { g.strokeStyle = ink(hex([52, 72, 150], [255, 204, 110], t), hex([130, 80, 0], [255, 75, 110], t)); g.lineWidth = k ? 1.1 : 1.9; g.beginPath(); g.arc(x, y, R * (0.97 - k * 0.24), Math.PI, TAU); g.stroke(); }
  }
}
function moon(g, r, ink, x, y, R) {
  if (!ink(0, 1)) { const q = g.createRadialGradient(x, y, R * 0.9, x, y, R * 2); q.addColorStop(0, 'rgba(255,206,130,.62)'); q.addColorStop(0.35, 'rgba(214,120,130,.25)'); q.addColorStop(1, 'rgba(120,60,140,0)'); g.fillStyle = q; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); }
  const q = g.createRadialGradient(x - R * 0.3, y - R * 0.35, R * 0.1, x, y, R); q.addColorStop(0, '#fffbe8'); q.addColorStop(0.7, '#fbe6b0'); q.addColorStop(1, '#ecbd6c');
  g.fillStyle = ink(q, 'rgb(95,75,130)'); g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.save(); g.clip();
  g.fillStyle = ink('rgba(186,118,70,.26)', 'rgba(120,120,40,.4)'); for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(x + (r() - 0.35) * R * 1.3, y + (r() - 0.5) * R * 1.4, R * (0.1 + r() * 0.25), R * (0.08 + r() * 0.14), r() * 3, 0, TAU); g.fill(); }
  g.restore();
}
// a cloud of stacked bars with round ends, lined with gold
function cloud(g, ink, x, y, s) {
  const bars = [[-70, 0, 150], [-20, -17, 90], [-110, 17, 130], [10, 17, 110], [-40, 34, 100]];
  wrap(g, x, y, (c) => { c.scale(s, s); c.lineCap = 'round'; for (const [w, col, m] of [[21, '#ffd684', 'rgb(255,70,110)'], [17.6, '#2a1c52', 'rgb(120,80,0)'], [9, '#e8ae5c', 'rgb(255,75,90)'], [7, '#3a2560', 'rgb(120,80,0)']]) { c.strokeStyle = ink(col, m); c.lineWidth = w; for (const [a, b, l] of bars) { c.beginPath(); c.moveTo(a, b); c.lineTo(a + l, b); c.stroke(); } } });
}
function paint(g, r, ink) {
  const ends = (v, size) => v < 60 ? [0, size] : v > size - 60 ? [0, -size] : [0];
  const put = (s, x, y, R, a, sx = 1) => {   // a sprite of radius R, again across the edges it may stick out of
    for (const dx of ends(x, W)) for (const dy of ends(y, H)) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.scale(R / 92 * sx, R / 92); g.drawImage(s, -104, -104); g.restore(); }
  };
  const F = TONES.map((t, i) => [0, 1, 2].map(k => sprite(c => flower(c, r, ink, t, k > 0)))), P = TONES.slice(1).map(t => sprite(c => { c.translate(0, 0.5); drawPetal(c, r, ink, t); })), LEAF = sprite(c => leaf(c, ink)), BUD = sprite(c => bud(c, ink));
  const shade = sprite(c => { if (ink(0, 1)) return; const q = c.createRadialGradient(0, 0, 0, 0, 0, 1.1); q.addColorStop(0, 'rgba(52,4,48,.8)'); q.addColorStop(0.55, 'rgba(52,4,48,.5)'); q.addColorStop(1, 'rgba(52,4,48,0)'); c.fillStyle = q; c.fillRect(-1.1, -1.1, 2.2, 2.2); });
  const any = (a) => a[Math.floor(r() * a.length)], lines = LIMBS.map(l => curve(l[0]));
  sky(g, ink); moon(g, r, ink, 612, 150, 112);
  for (const c of [[700, 215, 0.8], [385, 335, 0.8], [150, 300, 0.9], [890, 420, 0.9], [480, 440, 0.8], [60, 120, 0.7], [800, 60, 0.8]]) cloud(g, ink, ...c);
  const heads = [];   // where the blossoms sit: along every limb, both sides
  lines.forEach((l, i) => { for (let k = 10; k < l.length; k += (i === 6 ? 13 : 9) + Math.floor(r() * 9)) { const p = l[k], d = (r() < 0.5 ? -1 : 1) * (8 + r() * 16); heads.push([p[0] + p[2] * d, p[1] + p[3] * d, p]); } });
  for (const [x, y] of heads) for (let i = 0; i < 2; i++) put(any(F[0]), x + (r() - 0.5) * 80, y + (r() - 0.5) * 60, 20 + r() * 12, r() * 7, 0.8);
  lines.forEach((l, i) => branch(g, r, ink, l, LIMBS[i][1], LIMBS[i][2]));
  const twig = curve(TWIG); branch(g, r, ink, twig, 15, 5);
  for (let k = 8; k < twig.length; k += 7) { const a = (k & 1 ? 2.6 : 0.5) + r() * 0.5; put(k % 3 ? BUD : LEAF, twig[k][0] + Math.sin(a) * 17, twig[k][1] - Math.cos(a) * 17, 17, a); }
  for (const [k, R] of [[22, 21], [25, 15], [47, 17]]) put(any(F[2]), twig[k][0], twig[k][1] + 4, R, r() * 7);
  for (const [x, y, p] of heads) {
    const n = 5 + Math.floor(r() * 5), ux = -p[3], uy = p[2], spot = (along, off) => { const a = (r() - 0.5) * along * n, b = (r() - 0.5) * off; return [x + ux * a + p[2] * b, y + uy * a + p[3] * b]; };
    for (let i = 0; i < 3; i++) put(LEAF, ...spot(22, 80), 18 + r() * 10, r() * 7);
    for (let i = 0; i < 3; i++) { const a = r() * 7, [u, v] = spot(16, 20); put(BUD, u + Math.sin(a) * 38, v - Math.cos(a) * 38, 14 + r() * 4, a); }
    for (let i = 0; i < n; i++) {   // from the small dark ones at the back to the large pale ones in front
      const q = i / (n - 1), at = spot(17 - q * 6, 74 - q * 34), R = mix(15, 27, q) + r() * 8;
      put(shade, at[0] + 2, at[1] + 4, R * 1.4, 0); put(any(F[Math.min(3, Math.floor(0.5 + q * 2 + r() * 1.3))]), ...at, R, r() * 7, q > 0.7 ? 1 : 0.62 + r() * 0.38);
    }
  }
  for (let i = 0; i < 70; i++) put(any(P), r() * W, r() * H, 7 + r() * 8, r() * 7, 0.5 + r() * 0.5);
  for (let i = 0; i < 240; i++) { g.fillStyle = ink('#f6cf7c', 'rgb(255,55,40)'); const s = 1 + r() * r() * 3; g.fillRect(r() * W, r() * H, s, s); }
}
export default { cover: true, metal: 1, rough: 1, glow: 0.35, res: 2, seed: 2011, draw(g, r) { paint(g, r, (c) => c); }, mask(g, r) { paint(g, r, (c, m) => m); } };
