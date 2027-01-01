// Lightning: branching white-lilac arcs over a dark metallic violet storm, fainter ones deep inside it, a plasma haze round them. Only the arcs glow.
import { W, H, fill, gradient } from './tools.js';

// a bolt broken again and again at its middle; its branches come from the joints
function bolt(r, a, b, w, out, depth = 0, last = 2) {
  let p = [a, b], d = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.17;
  while (d > 1.6) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [x, y] = p[i - 1], [u, v] = p[i], l = Math.hypot(u - x, v - y) || 1, k = (r() - 0.5) * 2 * d; q.push([(x + u) / 2 - (v - y) / l * k, (y + v) / 2 + (u - x) / l * k], p[i]); } p = q; d *= 0.52; }
  out.push({ p, w, depth });
  if (depth >= last) return;
  const n = [7, 3, 2][depth], dir = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i < n; i++) { const s = p[Math.floor((0.06 + (i + r() * 0.8) / n * 0.86) * p.length)], t = dir + (i % 2 ? 1 : -1) * (0.45 + r() * 0.65), l = L * [0.2, 0.42, 0.45][depth] * (0.6 + r() * 0.7); bolt(r, s, [s[0] + Math.cos(t) * l, s[1] + Math.sin(t) * l], w * 0.46, out, depth + 1, last); }
}
function storm(r) {   // the main bolts run where the barrels, receivers, slides, magazines and grips of the guns lie
  const B = [], go = (list, last) => { for (const [x, y, u, v, w] of list) bolt(r, [x, y], [u, v], w, B, 0, last); };
  go([[-20, 105, 560, 125, 5.5], [1040, 75, 500, 120, 6], [-20, 245, 620, 215, 5], [1040, 235, 600, 255, 6]], 3);
  go([[440, 150, 520, 530, 5.5], [800, 250, 930, 530, 5.5], [300, 240, 395, 530, 4.5], [730, 200, 800, 400, 4.5], [100, 240, 150, 530, 4.5], [610, 250, 590, 410, 4], [830, 165, 1040, 262, 4.5], [-20, 20, 1040, 15, 4], [1040, 400, 560, 430, 4]], 2);
  return B;
}
function deep(r) { const B = []; for (let i = 0; i < 16; i++) { const x = r() * W, y = r() * H, a = r() * 6.3; bolt(r, [x, y], [x + Math.cos(a) * 330, y + Math.sin(a) * 230], 3.4, B, 0, 2); } return B; }
const trace = (g, b, w, step = 1) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i < b.p.length; i += step) g.lineTo(...b.p[i]); g.lineTo(...b.p[b.p.length - 1]); g.stroke(); };
export default {
  cover: true, metal: 1, rough: 1, glow: 1.1, res: 2, seed: 8086,
  draw(g, r) {
    const B = storm(r), D = deep(r);
    gradient(g, ['#2a0d62', '#1b0845', '#3a1280', '#180640', '#2c0d66'], W, H);
    for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H, R = 40 + r() * 110, c = ['18,4,46', '120,40,210', '12,3,34', '70,40,200'][i % 4], q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${c},.42)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); }
    g.lineJoin = g.lineCap = 'round';
    for (const [k, c] of [[5, 'rgba(110,40,220,.16)'], [2.4, 'rgba(130,60,240,.3)'], [0.9, '#9a5cf6']]) { g.strokeStyle = c; for (const b of D) trace(g, b, Math.max(0.8, b.w * k)); }
    for (let i = 0; i < 20; i++) { const t = i / 19, k = 15 * (1 - t) ** 1.5 + 1.7; g.strokeStyle = `rgba(${125 + 75 * t | 0},${50 + 95 * t | 0},${238 + 17 * t | 0},${0.025 + 0.13 * t * t})`; for (const b of B) if (b.depth < 3) trace(g, b, b.w * k, k > 5 ? 4 : 2); }
    g.strokeStyle = '#d9b8ff'; for (const b of B) trace(g, b, Math.max(1.1, b.w * 1.35));
    g.strokeStyle = '#ffffff'; for (const b of B) trace(g, b, Math.max(0.6, b.w * 0.7));
  },
  mask(g, r) {
    const B = storm(r); fill(g, 'rgb(225,78,0)'); g.lineJoin = g.lineCap = 'round';
    for (const [k, c] of [[7, 'rgb(205,79,10)'], [5, 'rgb(180,80,24)'], [3.6, 'rgb(150,80,44)'], [2.5, 'rgb(110,80,80)'], [1.5, 'rgb(20,80,255)']]) { g.strokeStyle = c; for (const b of B) trace(g, b, Math.max(1.2, b.w * k), k > 5 ? 2 : 1); }
  },
};
