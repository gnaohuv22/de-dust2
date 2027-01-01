// Skullbreaker: a crowd of cracked comic-ink skulls in bone white before a second crowd in blood red, with splashes and target rings.
// One scene, drawn twice: with the colours, and with the material values (metal, rough, glow) as its colours.
import { W, H, fill } from './tools.js';

const INK = { ink: '#0b0a0c', back: '#3d060b', blood: '#c20d18', wet: '#ef2a2c', dark: '#6d070e', bone: '#f1e7d0', shade: '#b39d7c', light: '#fffaf0', eye: '#ff3a22', grime: 'rgba(66,40,22,.5)' };
// the crowd behind: the same skulls in reds
const FAR = { ...INK, blood: '#2a0407', bone: '#8e0c15', shade: '#54070d', light: '#c01a22', eye: '#f1e7d0' };
const MAT = { ink: 'rgb(120,82,0)', back: 'rgb(190,80,0)', blood: 'rgb(150,56,0)', wet: 'rgb(110,40,0)', dark: 'rgb(190,70,0)', bone: 'rgb(0,125,0)', shade: 'rgb(0,165,0)', light: 'rgb(0,90,0)', eye: 'rgb(0,90,210)', grime: 'rgba(0,190,0,.5)' };
const FARMAT = { ...MAT, bone: 'rgb(190,75,0)', shade: 'rgb(190,85,0)', light: 'rgb(190,60,0)' };

// skull shapes, 110 wide; the eyes lie round y 0. [x, y] line, [6 numbers] curve
const HEAD = [[-30, 57], [-33, 39], [-46, 37, -54, 28, -50, 13], [-48, 5, -55, 0, -55, -18], [-57, -54, -30, -74, 0, -74], [30, -74, 57, -54, 55, -18], [55, 0, 48, 5, 50, 13], [54, 28, 46, 37, 33, 39], [30, 57], [15, 63, -15, 63, -30, 57]];
const JAW = [[-43, 32], [-46, 62, -34, 90, -15, 95], [-5, 98, 5, 98, 15, 95], [34, 90, 46, 62, 43, 32], [31, 62], [22, 72, -22, 72, -31, 62]];
const SHADE = [[16, -72], [46, -62, 57, -40, 55, -18], [55, 0, 48, 5, 50, 13], [54, 28, 46, 37, 33, 39], [30, 57], [20, 58], [26, 36, 44, 26, 42, 4], [46, -22, 42, -52, 16, -72]];
const EYE = [[-44, -9], [-35, -18, -18, -6, -8, 3], [-7, 13, -13, 23, -24, 23], [-39, 23, -48, 8, -44, -9]];
const BROW = [[-50, -16], [-34, -30, -16, -16, -3, -2], [-17, -8, -33, -19, -50, -16]];
const NOSE = [[0, 17], [-6, 21, -13, 33, -9, 38], [-5, 41, -2, 37, 0, 34], [2, 37, 5, 41, 9, 38], [13, 33, 6, 21, 0, 17]];
const CHEEK = [[-36, 36], [-22, 41], [-27, 47, -28, 54, -29, 60]];

function skull(g, r, C, x, y, s, lean, turn, o = {}) {
  const X = (v) => v * (1 - 0.1 * Math.abs(turn)) + turn * 17 * (1 - (v / 62) ** 2), m = (p, f) => p.map((q) => q.map((v, i) => (i % 2 ? v : X(v * f))));
  const go = (p, f = 1) => { g.beginPath(); m(p, f).forEach((q, i) => (i ? q.length > 2 ? g.bezierCurveTo(...q) : g.lineTo(...q) : g.moveTo(...q))); g.closePath(); };
  const flat = (c, p, f) => { go(p, f); g.fillStyle = c; g.fill(); }, line = (w, p, f) => { go(p, f); g.strokeStyle = C.ink; g.lineWidth = w; g.stroke(); };
  const spike = (c, x1, y1, x2, y2, w) => { const a = X(x1), b = X(x2), d = Math.hypot(b - a, y2 - y1) || 1, nx = -(y2 - y1) / d * w, ny = (b - a) / d * w; g.fillStyle = c; g.beginPath(); g.moveTo(a + nx, y1 + ny); g.lineTo(b, y2); g.lineTo(a - nx, y1 - ny); g.fill(); };
  g.save(); g.translate(x, y); g.rotate(lean); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
  const open = o.open ?? 5;
  g.save(); g.translate(0, open); line(13, JAW); flat(C.bone, JAW); g.restore();
  line(13, HEAD); g.fillStyle = C.ink; g.fillRect(X(-33), 40, X(33) - X(-33), 32 + open);
  // teeth, some knocked out
  for (const [ty, th, up] of [[45, 17, 1], [64 + open, 15, 0]]) for (let i = -4; i < 4; i++) {
    const gone = r() < 0.12, h = th * (0.85 + r() * 0.3), a = X(i * 7.2 + 0.7), b = X(i * 7.2 + 6.6); if (gone) continue;
    g.fillStyle = i > 1 ? C.shade : C.bone; g.beginPath(); g.moveTo(a, up ? ty - 3 : ty + th); g.lineTo(b, up ? ty - 3 : ty + th); g.lineTo(b - 0.6, up ? ty + h - 3 : ty + th - h + 3); g.quadraticCurveTo((a + b) / 2, up ? ty + h + 2 : ty + th - h - 2, a + 0.6, up ? ty + h - 3 : ty + th - h + 3); g.fill();
  }
  flat(C.bone, [[-30, 48], ...HEAD.slice(1, 8), [30, 48], [15, 52, -15, 52, -30, 48]]);
  g.save(); go(HEAD); g.clip(); flat(C.shade, SHADE); flat(C.light, [[-46, -24], [-46, -52, -24, -66, -4, -67], [-24, -58, -36, -44, -46, -24]]);
  for (let i = 0; i < 7; i++) { g.fillStyle = C.grime; g.beginPath(); g.ellipse(-50 + r() * 100, -65 + r() * 60, 1 + r() * 3, 0.6 + r() * 1.5, r() * 3, 0, 7); g.fill(); }
  g.restore();
  // hatching: along the dark side, over the brow, on the cheek and the jaw
  for (let i = 0; i < 17; i++) { const a = -1.25 + i * 0.105; spike(C.ink, Math.cos(a) * 56, -20 + Math.sin(a) * 54, Math.cos(a) * (30 + r() * 12), -22 + Math.sin(a) * 42, 1.5); }
  for (let i = 0; i < 8; i++) { spike(C.ink, -55, -32 + i * 5, -46 + r() * 9, -34 + i * 5.4, 1.3); spike(C.ink, 47 - i * 2.4, 22 + i * 2.2, 37 - i * 2.4 + r() * 4, 12 + i * 2.6, 1.2); spike(C.ink, 41 - i * 3, 50 + open + i * 5.4, 27 - i * 2 - r() * 5, 54 + open + i * 4, 1.3); }
  for (const f of [-1, 1]) {
    flat(C.ink, BROW, f); flat(C.ink, EYE, f); flat(C.ink, CHEEK, f);
    for (let i = 0; i < 5; i++) spike(C.ink, f * (-36 + i * 5), 21 + (i % 2), f * (-39 + i * 5.6), 28 + r() * 5, 1.5);
    for (let i = 0; i < 3; i++) spike(C.ink, f * (-6 - i * 4), -7 - i * 4, f * (-3 - i * 3.4), -19 - i * 4 - r() * 6, 1.5);
    if (o.eyes) { g.fillStyle = C.blood; g.beginPath(); g.ellipse(X(f * 25), 7, 9, 8, 0, 0, 7); g.fill(); g.fillStyle = C.eye; g.beginPath(); g.ellipse(X(f * 25), 7, 4.6, 4.2, 0, 0, 7); g.fill(); }
  }
  flat(C.ink, NOSE);
  // cracks: a jagged tapering ink line with side branches, a light edge below it
  for (let k = 0; k < (o.cracks || 2); k++) {
    let cx = -38 + r() * 70, cy = -70 + Math.abs(cx) * 0.35, a = Math.PI / 2 - cx * 0.011, w = 4.2; const n = 6 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) { const b = a + (i % 2 ? 0.75 : -0.75) * (0.5 + r() * 0.6), d = 7 + r() * 6, nx = cx + Math.cos(b) * d, ny = cy + Math.sin(b) * d; g.lineWidth = w; g.strokeStyle = C.ink; g.beginPath(); g.moveTo(X(cx), cy); g.lineTo(X(nx), ny); g.stroke(); if (i && r() < 0.7) spike(C.ink, nx, ny, nx + Math.cos(b * 1.9) * 15, ny + Math.sin(b) * 9, w * 0.4); cx = nx; cy = ny; w *= 0.8; }
  }
  if (o.ring) rings(g, C, X(o.ring * 25), 6, 30, 3);
  g.restore();
}
// a hand-stencilled target: broken rings and a cross of ticks
function rings(g, C, x, y, R, n) {
  g.strokeStyle = C.wet; g.lineCap = 'butt';
  for (let i = 0; i < n; i++) { g.lineWidth = R * 0.11; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x, y, R * (1 - i / n * 0.95), q * 1.571 + 0.1 + i * 0.3, q * 1.571 + 1.47 + i * 0.3); g.stroke(); } }
  g.lineWidth = R * 0.08; for (let q = 0; q < 4; q++) { const a = q * 1.571; g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.75, y + Math.sin(a) * R * 0.75); g.lineTo(x + Math.cos(a) * R * 1.35, y + Math.sin(a) * R * 1.35); g.stroke(); }
}
// a splash thrown along angle a: a body, fingers on thin necks with a drop at the end, loose drops, a wet edge
function splash(g, r, C, x, y, R, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = C.blood;
  const dot = (u, v, d) => { g.beginPath(); g.arc(u, v, d, 0, 7); g.fill(); };
  for (let i = 0; i < 7; i++) { const t = i * 0.9; dot(Math.cos(t) * R * 0.38, Math.sin(t) * R * 0.25, R * (0.3 + r() * 0.16)); }
  for (let i = 0; i < 15; i++) {
    const t = (i + r() * 0.7) / 15 * 6.283, d = R * (0.75 + r() * r() * 1.3) * (1 + 0.5 * Math.cos(t)), c = Math.cos(t), s = Math.sin(t) * 0.8, e = R * (0.05 + r() * 0.08), w = R * 0.17;
    g.beginPath(); g.moveTo(c * R * 0.4 - s * w, s * R * 0.4 + c * w); g.quadraticCurveTo(c * d * 0.6, s * d * 0.6, c * d - s * e * 0.5, s * d + c * e * 0.5); g.lineTo(c * d + s * e * 0.5, s * d - c * e * 0.5); g.quadraticCurveTo(c * d * 0.6, s * d * 0.6, c * R * 0.4 + s * w, s * R * 0.4 - c * w); g.fill();
    dot(c * d, s * d, e); if (r() < 0.6) dot(c * d * 1.25, s * d * 1.25, e * 0.55);
  }
  g.strokeStyle = C.wet; g.lineWidth = R * 0.08; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, R * (0.3 + 0.1 * i), 3.5 + i * 0.5, 3.9 + i * 0.55); g.stroke(); }
  g.restore();
}
// [x, y, size, lean, turn, extras]: faces small enough to fit whole on a receiver or a slide, at the heights where those lie on the guns
const CROWD = [
  [20, 235, 0.8, 0.2, 0.8], [272, 240, 0.78, 0.24, -0.8, { cracks: 3 }], [525, 262, 0.8, -0.22, 0.8], [772, 232, 0.8, 0.2, -0.9], [1004, 236, 0.82, -0.2, -0.7],
  [60, 405, 0.95, -0.15, 0.7], [205, 388, 0.9, 0.2, -0.7, { ring: 1 }], [320, 455, 0.8, -0.25, 0.9], [565, 400, 0.85, 0.2, -0.8], [690, 388, 0.95, -0.18, 0.7, { cracks: 3 }], [975, 400, 0.92, 0.16, -0.8],
  [130, 505, 0.8, 0.2, 0.6], [480, 500, 0.85, 0.15, 0.7], [640, 510, 0.8, -0.1, -0.8], [800, 492, 0.95, 0.14, -0.6, { eyes: 1 }], [900, 500, 0.8, -0.3, 0.8],
  [75, 92, 0.84, 0.16, -0.8, { eyes: 1 }], [328, 90, 0.8, 0.22, 0.8], [585, 92, 0.86, 0.14, 0.8, { ring: -1 }], [835, 82, 0.78, -0.24, 0.8, { cracks: 3 }], [1000, 90, 0.8, 0.2, -0.7],
  [395, 290, 0.95, -0.14, 0.7, { eyes: 1, cracks: 3 }], [148, 232, 0.85, -0.18, 0.7], [202, 98, 0.98, -0.16, -0.8, { cracks: 3 }], [452, 118, 1.06, -0.12, -0.7, { eyes: 1, open: 9, cracks: 3 }],
  [646, 226, 1, 0.1, -0.7, { eyes: 1, cracks: 3 }], [712, 96, 1, -0.16, 0.7, { open: 9, cracks: 3 }], [930, 130, 0.95, 0.14, -0.8, { ring: 1 }], [884, 290, 1.1, -0.12, -0.7, { eyes: 1, cracks: 4 }], [788, 362, 0.85, 0.2, 0.7]];
function scene(g, r, C, far) {
  fill(g, C.ink);
  // the ground: torn red brush strokes, print dots
  for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H, l = 60 + r() * 150, h = 5 + r() * 20; g.fillStyle = r() < 0.55 ? C.back : r() < 0.6 ? C.dark : C.blood; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.3); g.lineTo(x + l * 0.9, y - l * 0.3 + h * 0.6); g.lineTo(x + l * 1.05, y - l * 0.3 + h); g.lineTo(x + 6, y + h); g.fill(); }
  g.fillStyle = C.ink; g.beginPath(); for (let y = 0; y < H; y += 12) for (let x = (y / 12 % 2) * 6; x < W; x += 12) { const d = 1.2 + 2.6 * Math.abs(Math.sin(x * 0.011 + y * 0.017)); g.moveTo(x + d, y); g.arc(x, y, d, 0, 7); } g.fill();
  for (const [x, y, R] of [[60, 120, 62], [330, 250, 60], [652, 210, 66], [905, 300, 70], [480, 470, 60]]) rings(g, C, x, y, R, 4);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 10; i++) skull(g, r, far, (i + (j % 2) * 0.5 + r() * 0.3) * 108 - 10, j * 112 + 30 + r() * 24, 0.72 + r() * 0.25, (r() - 0.5) * 0.9, r() < 0.5 ? -0.8 : 0.8, { eyes: r() < 0.3 });
  for (const k of CROWD) skull(g, r, C, ...k);
  for (const [x, y, R, a] of [[262, 165, 24, -0.3], [520, 190, 26, 0.4], [652, 130, 20, -0.4], [985, 175, 26, 2.6], [835, 200, 26, -0.5], [335, 360, 28, 0.9], [930, 385, 26, 1.2], [620, 335, 26, 0.3], [20, 140, 24, 0], [130, 320, 28, 0.5], [735, 455, 26, 2.8], [390, 30, 18, 0.2]]) splash(g, r, C, x, y, R, a);
  // scratches over everything
  g.strokeStyle = C.ink; g.lineCap = 'round'; for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, l = 12 + r() * 40; g.lineWidth = 0.5 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.6) * l * 0.5); g.stroke(); }
}
export default { cover: true, metal: 1, rough: 1, glow: 1, res: 2, seed: 1987, draw: (g, r) => scene(g, r, INK, FAR), mask: (g, r) => scene(g, r, MAT, FARMAT) };
