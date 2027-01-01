// Redline: fine 2x2 twill carbon fibre under clear lacquer, deep-red racing lines along the gun and wedges where the cloth itself is dyed red.
// The weave is a small tile used as a pattern; picture and mask go through the same paint(), so the sheen follows the fibres.
import { W, H, fill } from './tools.js';
const C = 3.6, K = 5;   // size of one crossing, pixels per unit in the tile
function weave(g, m) {
  const t = document.createElement('canvas'); t.width = t.height = C * 4 * K; const c = t.getContext('2d'); c.scale(K, K);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const up = (x + y) % 4 < 2, n = (x - y + 8) % 2, X = x * C, Y = y * C;   // up: the thread along the gun lies on top
    const q = up ? c.createLinearGradient(0, Y, 0, Y + C) : c.createLinearGradient(X, 0, X + C, 0);
    const s = m ? (up ? ['rgb(150,120,0)', 'rgb(200,66,0)', 'rgb(150,120,0)'] : ['rgb(90,140,0)', 'rgb(130,96,0)', 'rgb(90,140,0)']) : up ? ['#1f2530', n ? '#687386' : '#586276', '#1a1f2a'] : ['#0b0c10', n ? '#1f222a' : '#191c22', '#07080b'];
    s.forEach((v, i) => q.addColorStop(i / 2, v)); c.fillStyle = q; c.fillRect(X, Y, C, C);
    if (!m) { c.strokeStyle = up ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.4)'; c.lineWidth = 0.35; for (let i = 1; i < 4; i++) { c.beginPath(); if (up) { c.moveTo(X, Y + i * C / 4); c.lineTo(X + C, Y + i * C / 4); } else { c.moveTo(X + i * C / 4, Y); c.lineTo(X + i * C / 4, Y + C); } c.stroke(); } }
  }
  const p = g.createPattern(t, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / K)); return p;
}
const run = (g, p, dy = 0) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y + dy)); };
// the racing lines: slide of a pistol / top of a rifle, then the receiver and the stock
const TOP = [[-9, 92], [352, 92], [392, 52], [1040, 52]], MID = [[-9, 186], [236, 186], [276, 146], [690, 146], [738, 194], [1040, 194]];
// dyed cloth: each wedge leans on a racing line or crosses a magazine or a grip
const WEDGES = [[[640, 62], [800, 62], [750, 112], [590, 112]], [[830, 62], [856, 62], [806, 112], [780, 112]], [[300, 160], [470, 160], [410, 220], [240, 220]], [[500, 160], [524, 160], [464, 220], [440, 220]],
  [[840, 206], [1040, 206], [1040, 262], [784, 262]], [[754, 206], [810, 206], [754, 262], [718, 242]]];
function paint(g, r, m) {
  const c = (a, b) => m ? b : a, line = (p, dy, w, col) => { run(g, p, dy); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const seam = 'rgb(0,150,0)', lacquer = 'rgb(120,56,0)';
  g.fillStyle = weave(g, m); g.fillRect(0, 0, W, H); g.lineJoin = 'miter';
  if (!m) for (let i = -1; i < 7; i++) {   // broad slanted sheen and shade, so the cloth does not look printed
    const x = i * 170, q = g.createLinearGradient(x, 0, x + 170, 60); q.addColorStop(0, 'rgba(0,0,10,.5)'); q.addColorStop(0.5, 'rgba(150,170,205,.14)'); q.addColorStop(1, 'rgba(0,0,10,.5)');
    g.fillStyle = q; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 170, 0); g.lineTo(x - 10, H); g.lineTo(x - 180, H); g.fill();
  }
  const wedge = (p) => {
    run(g, p); g.closePath();
    if (!m) { g.fillStyle = 'rgba(150,0,14,.68)'; g.fill(); }
    g.lineWidth = 4; g.strokeStyle = c('#050507', seam); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = c('#e0303a', lacquer); g.stroke();
  };
  WEDGES.forEach(wedge);
  // one dyed band, one line and one pinstripe over every magazine and grip
  for (const x of [125, 365, 476, 612, 780, 925]) {
    wedge([[x - 2, 284], [x + 24, 284], [x - 52, 530], [x - 78, 530]]);
    const l = [[x + 36, 284], [x - 40, 530]], t = [[x + 46, 284], [x - 30, 530]];
    line(l, 0, 9, c('#050507', seam)); line(l, 0, 4.5, c('#c0121c', lacquer)); line(t, 0, 1.6, c('#b9bec8', 'rgb(200,70,0)'));
  }
  for (const [p, w] of [[TOP, 10], [MID, 12]]) {
    line(p, 0, w + 6, c('#050507', seam)); line(p, 0, w, c('#a80914', lacquer)); line(p, -w * 0.25, w * 0.24, c('#ef3640', lacquer));
    line(p, w + 4, 4, c('#050507', seam)); line(p, w + 4, 1.7, c('#c3c8d2', 'rgb(200,70,0)'));
  }
}
export default { cover: true, metal: 1, rough: 1, res: 2, seed: 1907, draw(g, r) { paint(g, r, false); }, mask(g, r) { paint(g, r, true); } };
