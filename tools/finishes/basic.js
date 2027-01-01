// The plainer finishes, one entry each; the illustrated ones have a file each.
// whole: one picture stretched over the whole gun (muzzle at the left); cover: one picture over the whole gun in its own proportions, what sticks
// out is cut off (a rifle shows the middle 60% of its height, a pistol the middle 70% of its length); else repeated every TILE metres.
// metal, rough, glow: 0..1 for the whole finish, or times what mask(g, r) draws (red: metal, green: rough, blue: glow).
// pearl: how far the colours shift with the angle of view; res 2: drawn at twice the size (still in W x H units)
import { W, H, wrap, fill, gradient, blob, camo } from './tools.js';

export default {
  fade: { seed: 4711, whole: true, metal: 0.75, rough: 0.27, draw(g) { gradient(g, ['#5b2fc4', '#a92bb4', '#e0418a', '#f08a3a', '#f2c84a'], W, H * 0.4); } },
  vector: { seed: 5688, whole: true, metal: 0.1, rough: 0.42, draw(g) {
    fill(g, '#e6e6e2');
    const shape = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.fill(); };
    shape('#17181b', [0, 0.72], [0.3, 0.55], [0.46, 0.55], [0.56, 1], [0, 1]);
    shape('#17181b', [0.62, 0], [0.72, 0], [0.64, 0.42], [0.54, 0.42]);
    shape('#f06a14', [0.18, 0], [0.34, 0], [0.5, 0.5], [0.37, 0.5]);
    shape('#f06a14', [0.74, 0], [0.79, 0], [0.66, 0.62], [0.61, 0.62]);
    shape('#f06a14', [0.72, 1], [0.82, 0.45], [0.94, 0.45], [0.86, 1]);
    shape('#17181b', [0.88, 1], [0.96, 0.45], [1, 0.45], [1, 1]);
    g.strokeStyle = '#8d9094'; g.lineWidth = 3;
    for (const [x, y, x2, y2] of [[0, 0.3, 0.2, 0.3], [0.2, 0.3, 0.26, 0.5], [0.5, 0.2, 0.58, 0.2], [0.78, 0.3, 1, 0.3]]) { g.beginPath(); g.moveTo(x * W, y * H); g.lineTo(x2 * W, y2 * H); g.stroke(); }
  } },
  web: { seed: 6665, metal: 0.35, rough: 0.34, draw(g, r) {
    fill(g, '#8e0f16');
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,0,6,${0.1 + r() * 0.16})`; wrap(g, r() * W, r() * H, blob(g, r, 60)); }
    g.strokeStyle = '#0c0607'; g.lineCap = 'round';
    for (const [cx, cy] of [[200, 130], [690, 370]]) {
      const n = 13, A = [...Array(n)].map((_, i) => (i + r() * 0.5) / n * Math.PI * 2), at = (i, d) => [Math.cos(A[i % n]) * d, Math.sin(A[i % n]) * d];
      wrap(g, cx, cy, (c) => {
        c.lineWidth = 4; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(...at(i, 270)); c.stroke(); }
        c.lineWidth = 3; for (const d of [26, 58, 98, 146, 202, 262]) { c.beginPath(); for (let i = 0; i <= n; i++) { const a = at(i, d), b = at(i + n - 1, d); if (!i) c.moveTo(...a); else c.quadraticCurveTo((a[0] + b[0]) * 0.42, (a[1] + b[1]) * 0.42, ...a); } c.stroke(); }
      });
    }
  } },
  nebula: { seed: 7642, metal: 0.7, rough: 0.26, draw(g, r) {
    fill(g, '#120a30');
    for (const c of ['46,40,190', '150,30,170', '20,120,210', '220,50,140', '60,20,120']) for (let i = 0; i < 7; i++) {
      const R = 70 + r() * 130, a = 0.35 + r() * 0.3;
      wrap(g, r() * W, r() * H, (k) => { const q = k.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); k.scale(1.7, 0.8); k.fillStyle = q; k.fillRect(-R, -R, R * 2, R * 2); });
    }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 1.5, 0, 7); g.fill(); }
  } },
  tiger: { seed: 8619, metal: 0.45, rough: 0.33, draw(g, r) {
    gradient(g, ['#e88a1c', '#f0a42c', '#d97412', '#f0a42c', '#e88a1c']);
    g.fillStyle = '#15100c';
    for (let i = 0; i < 18; i++) {
      const w = 13 + r() * 13, h = 120 + r() * 110, k = (r() - 0.5) * 70;
      wrap(g, (i + r() * 0.4) / 18 * W, i % 2 ? H : H / 2, (c) => { c.beginPath(); c.moveTo(0, -h); c.bezierCurveTo(k + w, -h * 0.4, -k + w, h * 0.3, k * 0.6, h); c.bezierCurveTo(-k - w, h * 0.3, k - w, -h * 0.4, 0, -h); c.fill(); });
    }
  } },
  gold: { seed: 9596, metal: 1, rough: 0.24, draw(g, r) {
    fill(g, '#dba53a'); g.strokeStyle = 'rgba(112,68,10,.62)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 30; i++) { const s = r() < 0.5 ? -1 : 1, R = 20 + r() * 26, a = r() * 7; wrap(g, r() * W, r() * H, (c) => { c.rotate(a); c.beginPath(); for (let t = 0; t <= 11; t += 0.25) { const d = R * (1 - t / 12); c.lineTo(Math.cos(t * s) * d, Math.sin(t * s) * d); } c.stroke(); c.beginPath(); c.moveTo(R, 0); c.quadraticCurveTo(R * 1.1, R * s * -1, R * 2.2, R * s * -1.2); c.stroke(); }); }
  } },
  circuit: { seed: 10573, metal: 0.3, rough: 0.45, glow: 0.9, draw(g, r) {
    fill(g, '#0d1116'); g.lineWidth = 4; g.lineJoin = 'round';
    for (let i = 0; i < 34; i++) {
      const c = r() < 0.75 ? '#19d3e6' : '#e6318f', pts = [[0, 0]]; let x = 0, y = 0;
      for (let k = 0; k < 3; k++) { const d = 24 + r() * 70, v = r() < 0.5 ? -1 : 1; if (k % 2) { x += d * 0.5; y += d * 0.5 * v; } else x += d; pts.push([x, y]); }
      wrap(g, Math.round(r() * 32) * 32, Math.round(r() * 16) * 32, (q) => { q.strokeStyle = q.fillStyle = c; q.beginPath(); pts.forEach((p) => q.lineTo(...p)); q.stroke(); for (const p of [pts[0], pts[3]]) { q.beginPath(); q.arc(...p, 7, 0, 7); q.fill(); } });
    }
  } },
  digital: { seed: 11550, metal: 0.2, rough: 0.5, draw(g, r) {
    fill(g, '#33506f'); const S = 16;
    for (const c of ['#1b2b42', '#6f8fae', '#b9c8d4', '#22384f']) { g.fillStyle = c; for (let i = 0; i < 24; i++) { let x = Math.floor(r() * W / S), y = Math.floor(r() * H / S); for (let k = 0; k < 20; k++) { g.fillRect(((x * S) % W + W) % W, ((y * S) % H + H) % H, S, S); if (r() < 0.62) x += r() < 0.5 ? -1 : 1; else y += r() < 0.5 ? -1 : 1; } } }
  } },
  dune: { seed: 12527, metal: 0.15, rough: 0.58, draw(g, r) { camo(g, r, '#b99a66', ['#8a6a3f', '#d8c194', '#5d4a30'], 11, 52); } },
};
