// Neon City: a rainy synthwave night. A striped sun in hot haze, four terraces of towers, each a dark skyline against the lit haze of the one
// behind, tube signs (pictures, no script) and a wet street. Only signs, roof edges and some windows glow: paint() draws picture and mask alike.
import { W, H, fill, gradient } from './tools.js';
const PINK = '#ff2f9e', CYAN = '#27e6ff', HOT = '#ffb13c', STREET = 296;
// terraces, far to near: tower width, highest and lowest roof, wall at the roof, haze at the foot, roof edge, its glow, windows
const ROWS = [[40, 6, 74, '#4a1a7e', '#d83c92', '#ff8ac8', 0, 0], [58, 52, 134, '#2a1060', '#a02c90', '#ff6cc0', 90, 0.1], [84, 112, 196, '#120830', '#5c2084', '#27e6ff', 200, 0.2], [112, 190, 262, '#070618', '#150c34', '#ff2f9e', 230, 0.26]];
// signs: x, y, size, colour, picture, board (0 square, 1 round, 2 bare tubes on the wall, 3 a tall blade with three pictures)
const SIGNS = [[40, 78, 64, CYAN, 0, 2], [190, 40, 34, PINK, 1, 3], [322, 128, 54, CYAN, 2, 0], [448, 30, 36, CYAN, 3, 3], [512, 150, 66, PINK, 4, 1], [642, 124, 74, CYAN, 0, 2], [736, 40, 56, PINK, 1, 1], [806, 172, 66, PINK, 2, 2], [896, 50, 36, HOT, 4, 3], [934, 176, 62, CYAN, 1, 1], [128, 186, 60, PINK, 4, 1], [262, 212, 58, HOT, 3, 0], [412, 214, 62, CYAN, 1, 2], [700, 214, 60, PINK, 3, 0]];
const PICTURES = [   // in a box of -1..1
  (g) => { g.moveTo(-0.8, -0.7); g.lineTo(0.8, -0.7); g.lineTo(0, 0.15); g.closePath(); g.moveTo(0, 0.15); g.lineTo(0, 0.8); g.moveTo(-0.45, 0.8); g.lineTo(0.45, 0.8); g.moveTo(0.2, -0.3); g.lineTo(0.75, -1); },   // a cocktail
  (g) => { g.moveTo(0.3, -1); g.lineTo(-0.55, 0.15); g.lineTo(0, 0.15); g.lineTo(-0.3, 1); g.lineTo(0.55, -0.2); g.lineTo(0, -0.2); g.closePath(); },   // a bolt
  (g) => { g.moveTo(-0.95, 0); g.quadraticCurveTo(0, -1.05, 0.95, 0); g.quadraticCurveTo(0, 1.05, -0.95, 0); g.moveTo(0.3, 0); g.arc(0, 0, 0.3, 0, 6.3); },   // an eye
  (g) => { for (const y of [-0.8, -0.1, 0.6]) { g.moveTo(-0.7, y); g.lineTo(0, y + 0.4); g.lineTo(0.7, y); } },   // arrows down
  (g) => { g.moveTo(0.3, -0.95); g.arc(-0.05, 0, 1, -1.2, 1.9, false); g.quadraticCurveTo(0.95, 0.5, 0.3, -0.95); },   // a moon
];
function paint(g, r, m) {
  const c = (a, b) => m ? b : a, off = 'rgb(50,80,0)', lit = (v) => `rgb(0,70,${v})`;
  if (m) fill(g, off); else gradient(g, ['#1b0a48', '#8e1c8a', '#ff4f86', '#a02890', '#2a0d55', '#0a0820', '#060514'], 0, H);
  // sun
  const sx = 590, sy = 104, R = 92;
  g.save(); g.beginPath(); g.arc(sx, sy, R, 0, 7); g.clip();
  if (m) g.fillStyle = 'rgb(40,80,70)'; else { const q = g.createLinearGradient(0, sy - R, 0, sy + R); q.addColorStop(0, '#ffd23a'); q.addColorStop(0.45, '#ff7a1e'); q.addColorStop(1, '#f0247a'); g.fillStyle = q; }
  g.fillRect(sx - R, sy - R, R * 2, R * 2); g.fillStyle = c('#8a1f86', off); for (let i = 0; i < 11; i++) g.fillRect(sx - R, sy - 70 + i * 15, R * 2, 2 + i * 0.85);
  g.restore();
  ROWS.forEach(([step, hi, lo, wall, haze, edge, glow, chance], k) => {
    for (let x = -10 - r() * 20; x < W;) {
      const w = step * (0.55 + r() * 0.75), open = k < 2 && x + w > sx - R * 0.8 && x < sx + R * 0.8, t = open ? sy + 20 + r() * 40 : hi + r() * (lo - hi), kind = r(), s = 4 + k * 1.5, win = r() < 0.5 ? '#ffc27a' : k > 2 ? '#4fe4ff' : '#ff8ad0';
      if (m) g.fillStyle = off; else { const q = g.createLinearGradient(0, t, 0, Math.min(STREET, t + 130)); q.addColorStop(0, wall); q.addColorStop(1, haze); g.fillStyle = q; }
      // roofs: flat, stepped, slanted or with a mast
      g.beginPath(); g.moveTo(x, STREET);
      const roof = kind < 0.25 ? [[0, 10], [0.25, 10], [0.25, 0], [0.75, 0], [0.75, 10], [1, 10]] : kind < 0.5 ? [[0, 16], [1, 0]] : [[0, 0], [1, 0]];
      for (const [a, b] of roof) g.lineTo(x + a * w, t + b); g.lineTo(x + w, STREET); g.fill();
      if (kind > 0.7) g.fillRect(x + w * 0.45, t - 22, 2.5, 24);
      g.strokeStyle = c(edge, lit(glow)); g.lineWidth = k > 1 ? 2.2 : 1.3; g.beginPath(); for (const [a, b] of roof) g.lineTo(x + a * w, t + b); g.stroke();
      // windows in a few whole columns, so walls stay calm
      if (chance) for (let u = x + 7; u + s < x + w - 5; u += s * 2) { const on = r() < chance * 2; for (let y = t + 22; y + s < STREET - 4; y += s * 2.1) { const v = r(); if (on && v < 0.72) { g.fillStyle = c(win, lit(k > 2 ? 130 : 70)); g.fillRect(u, y, s, s * 1.1); } } }
      x += w + (k ? r() * 14 : 0);
    }
  });
  // a tube of light: wide halo, colour, white core
  const tube = (col, w, path) => { const s = (l, a, b) => { g.lineWidth = l; g.strokeStyle = c(a, b); g.stroke(); }; g.lineCap = g.lineJoin = 'round'; g.beginPath(); path(); if (!m) { g.globalAlpha = 0.25; s(w * 3.4, col); g.globalAlpha = 1; } s(w, col, lit(255)); s(w * 0.35, '#fff', lit(255)); };
  for (const [x, y, z, col, n, board] of SIGNS) {
    const X = x + z / 2, Y = y + z / 2, other = col === CYAN ? PINK : col === PINK ? CYAN : PINK, tall = board === 3 ? z * 2.9 : z;
    const pic = (c2, w, dy, k, size) => tube(c2, w, () => { g.save(); g.translate(X, Y + dy); g.scale(size, size); PICTURES[k](g); g.restore(); });
    if (board === 2) {   // on a soft patch of shade
      if (!m) { const q = g.createRadialGradient(X, Y, z * 0.3, X, Y, z * 0.85); q.addColorStop(0, 'rgba(8,4,28,.85)'); q.addColorStop(1, 'rgba(8,4,28,0)'); g.fillStyle = q; g.fillRect(x - z * 0.4, y - z * 0.4, z * 1.8, z * 1.8); }
      pic(col, 4, 0, n, z * 0.44); continue;
    }
    g.fillStyle = c('#090519', off); g.beginPath(); if (board === 1) g.arc(X, Y, z / 2, 0, 7); else g.rect(x, y, z, tall); g.fill();
    tube(col, 3, () => board === 1 ? g.arc(X, Y, z / 2, 0, 7) : g.rect(x, y, z, tall));
    if (board === 3) for (let i = 0; i < 3; i++) pic(i === 1 ? col : other, 2.6, i * z * 0.95, i === 1 ? 3 : n, z * 0.3); else pic(other, 3.2, 0, n, z * 0.31);
  }
  // wet street: every light falls down it as a column of thinning lens-shaped ripples
  for (let i = 0; i < 17; i++) {
    const x = (i + 0.2 + r() * 0.6) / 17 * W, col = [PINK, CYAN, PINK, HOT, CYAN][i % 5], w = 22 + r() * 30;
    for (let y = STREET + 8; y < H; y += 6 + r() * 6) { const f = 1 - (y - STREET) / 250, k = w * (0.25 + r() * r() * 1.5); g.globalAlpha = c(0.3 + f * 0.7, 1); g.fillStyle = c(col, lit(Math.round(30 + f * 110))); g.beginPath(); g.ellipse(x + (r() - 0.5) * 12, y, k / 2, 1.3 + r() * 1.4, 0, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1; tube(CYAN, 3, () => { g.moveTo(-9, STREET); g.lineTo(W + 9, STREET); });
  // rain
  g.lineCap = 'butt'; for (let i = 0; i < 380; i++) { const x = r() * W, y = r() * H, l = 12 + r() * 34, a = 0.12 + r() * 0.28; g.strokeStyle = m ? 'rgba(160,40,0,.5)' : `rgba(215,225,255,${a})`; g.lineWidth = 0.7 + r() * 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.22, y + l); g.stroke(); }
}
export default { cover: true, metal: 1, rough: 1, glow: 1, pearl: 0, res: 2, seed: 8086, draw(g, r) { paint(g, r, false); }, mask(g, r) { paint(g, r, true); } };
