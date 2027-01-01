// Blueprint Pearl: glossy pearl-white shells against satin black, holographic foil strips, and the tiny marks of a technical drawing
// (bar codes, crosses, dot grids, arrows, rules; no words). Picture and mask are the same paint() with two sets of colours.
import { W, H, fill } from './tools.js';
const WHITE = ['#e4ebff', 'rgb(40,45,0)'], SHADE = ['#aab4d0', 'rgb(50,70,0)'], BLACK = ['#070a16', 'rgb(70,120,0)'];
function paint(g, r, m) {
  const i = m ? 1 : 0, col = (c) => { g.fillStyle = g.strokeStyle = c[i]; }, poly = (c, ...p) => { col(c); g.beginPath(); p.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
  const foil = (...p) => {   // a strip of holographic foil
    if (m) { poly(['', 'rgb(90,45,60)'], ...p); return; }
    const x0 = Math.min(...p.map(a => a[0])), x1 = Math.max(...p.map(a => a[0])), q = g.createLinearGradient(x0, 0, x0 + 260, 90);
    ['#35d8ff', '#8f6bff', '#ff5cc4', '#ffc95c', '#4dffc0', '#4aa8ff', '#c46bff'].forEach((c, k) => q.addColorStop(k / 6, c)); poly([q], ...p);
  };
  // shells: white ground, a black sweep that changes height along the gun, black lower blocks
  g.fillStyle = WHITE[i]; g.fillRect(0, 0, W, H);
  if (!m) for (let k = -2; k < 9; k++) {   // mother of pearl: slanted washes of lilac, ice blue and rose, painted so that the white stays cool
    const x = k * 130, q = g.createLinearGradient(x, 0, x + 116, -41), a = ['190,160,255', '120,205,255', '255,165,225'][(k + 3) % 3];
    q.addColorStop(0, `rgba(${a},0)`); q.addColorStop(0.55, `rgba(${a},.36)`); q.addColorStop(0.62, 'rgba(255,255,255,.5)'); q.addColorStop(1, `rgba(${a},0)`);
    g.fillStyle = q; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 130, 0); g.lineTo(x + 311, H); g.lineTo(x + 181, H); g.fill();
  }
  poly(BLACK, [0, 0], [96, 0], [170, 74], [330, 74], [372, 32], [640, 32], [700, 92], [860, 92], [930, 22], [1024, 22], [1024, 0]);
  poly(BLACK, [-5, 112], [212, 112], [262, 162], [430, 162], [470, 122], [560, 122], [604, 166], [742, 166], [806, 230], [1030, 230], [1030, 262], [640, 262], [600, 222], [360, 222], [330, 192], [-5, 192]);
  poly(BLACK, [380, 300], [560, 300], [500, 400], [320, 400]); poly(BLACK, [640, 290], [740, 290], [690, 372], [770, 372], [720, 452], [600, 452]); poly(BLACK, [860, 300], [960, 300], [900, 420], [1030, 420], [1030, 512], [820, 512]);
  poly(SHADE, [0, 224], [300, 224], [330, 254], [0, 254]); poly(SHADE, [410, 420], [560, 420], [530, 512], [380, 512]); poly(SHADE, [760, 120], [900, 120], [930, 150], [790, 150]);
  foil([262, 162], [430, 162], [470, 122], [486, 122], [440, 170], [270, 170]); foil([742, 166], [806, 230], [1030, 230], [1030, 222], [812, 222], [756, 166]); foil([372, 32], [640, 32], [652, 44], [366, 44]);
  foil([560, 300], [574, 300], [512, 404], [318, 404], [320, 396], [504, 396]); foil([740, 290], [754, 290], [704, 372], [690, 372]); foil([0, 192], [200, 192], [194, 200], [0, 200]); foil([960, 300], [976, 300], [906, 420], [892, 420]);
}
export default { cover: true, metal: 1, rough: 1, glow: 1, pearl: 0.09, res: 2, seed: 3301, draw(g, r) { paint(g, r, false); marks(g, r, 0); }, mask(g, r) { paint(g, r, true); marks(g, r, 1); } };
// the large marks: target rings [x, y, radius] and triple chevrons
const RINGS = [[500, 205, 54], [905, 190, 34], [800, 350, 48]],
  CHEVRONS = [[430, 52], [640, 126], [350, 170], [860, 240], [60, 165], [560, 250], [930, 60], [900, 440], [560, 440]];
const taken = (x, y) => RINGS.some(([a, b, R]) => Math.hypot(x + 28 - a, y + 10 - b) < R + 24) || CHEVRONS.some(([a, b]) => Math.abs(x - a) < 66 && Math.abs(y + 10 - b - 15) < 26);
// the small marks sit in cells of a grid; each one is dark or light after the shell below it ('difference' in the picture)
function marks(g, r, m) {
  if (!m) g.globalCompositeOperation = 'difference';
  g.fillStyle = g.strokeStyle = m ? 'rgb(40,150,0)' : '#c4cae0'; g.lineWidth = 1.3;
  const box = (x, y, w, h) => g.fillRect(x, y, w, h), ln = (...p) => { g.beginPath(); for (let k = 0; k < p.length; k += 2) g[k ? 'lineTo' : 'moveTo'](p[k], p[k + 1]); g.stroke(); };
  const kinds = [
    (x, y) => { let d = 0; while (d < 52) { const w = 1 + Math.floor(r() * 4); box(x + d, y, w, 17); d += w + 1.2 + r() * 3; } box(x, y + 20, 30, 1.5); },
    (x, y) => { for (const k of [0, 22, 44]) { box(x + k, y + 7, 11, 1.8); box(x + k + 4.6, y + 2.4, 1.8, 11); } },
    (x, y) => { for (let a = 0; a < 9; a++) for (let b = 0; b < 4; b++) box(x + a * 6, y + b * 6, 2, 2); },
    (x, y) => { for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + k * 13, y); g.lineTo(x + k * 13 + 5, y); g.lineTo(x + k * 13 + 13, y + 9); g.lineTo(x + k * 13 + 5, y + 18); g.lineTo(x + k * 13, y + 18); g.lineTo(x + k * 13 + 8, y + 9); g.fill(); } },
    (x, y) => { g.beginPath(); g.arc(x + 12, y + 10, 9, 0, 7); g.stroke(); ln(x - 2, y + 10, x + 26, y + 10); ln(x + 12, y - 4, x + 12, y + 24); box(x + 32, y + 4, 24, 1.5); box(x + 32, y + 9, 16, 1.5); box(x + 32, y + 14, 20, 1.5); },
    (x, y) => { ln(x, y + 16, x + 56, y + 16); for (let k = 0; k <= 14; k++) box(x + k * 4, y + (k % 5 ? 11 : 5), 1, k % 5 ? 5 : 11); },
    (x, y) => { for (let k = 0; k < 7; k++) ln(x + k * 7, y + 16, x + k * 7 + 12, y + 2); },
  ];
  for (let y = 0; y < 11; y++) for (let x = 0; x < 12; x++) { const X = x * 86 + (y % 2) * 40 + r() * 10, Y = y * 47 + 8 + r() * 10; if (r() < 0.52 && !taken(X, Y)) kinds[Math.floor(r() * kinds.length)](X, Y); }
  for (const [x, y, x2, y2] of [[0, 206, 300, 206], [300, 206, 330, 236], [330, 236, 590, 236], [100, 20, 330, 20], [480, 110, 560, 110], [560, 110, 600, 150], [600, 150, 750, 150], [750, 106, 1024, 106], [0, 60, 90, 60]]) ln(x, y, x2, y2);
  // a few large ones: target rings, a big chevron, a stepped bar
  for (const [x, y, R] of RINGS) { for (const k of [1, 0.82]) { g.lineWidth = k < 1 ? 5 : 1.4; g.beginPath(); g.arc(x, y, R * k, k < 1 ? 0.5 : 0, k < 1 ? 2.2 : 7); g.stroke(); if (k < 1) { g.beginPath(); g.arc(x, y, R * k, 3.6, 4.9); g.stroke(); } } g.lineWidth = 1.3; ln(x - R * 1.3, y, x + R * 1.3, y); }
  for (const [x, y] of CHEVRONS) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + k * 20, y); g.lineTo(x + k * 20 + 9, y); g.lineTo(x + k * 20 + 23, y + 15); g.lineTo(x + k * 20 + 9, y + 30); g.lineTo(x + k * 20, y + 30); g.lineTo(x + k * 20 + 14, y + 15); g.fill(); }
  g.globalCompositeOperation = 'source-over';
}
