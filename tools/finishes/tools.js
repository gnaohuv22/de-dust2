// Drawing helpers of the gun finishes (js/skins.js). Every picture is drawn in a W x H space and its left edge meets its right, its top its bottom.
export const W = 1024, H = 512;
export function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
// draws f at (x, y) and again across the edges it may stick out of (the picture repeats)
export function wrap(g, x, y, f) { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { g.save(); g.translate(x + dx, y + dy); f(g); g.restore(); } }
export const fill = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
export function gradient(g, stops, x1 = W, y1 = 0) { const q = g.createLinearGradient(0, 0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); g.fillStyle = q; g.fillRect(0, 0, W, H); }
export function blob(g, r, R, n = 9) {   // a soft-edged irregular patch round (0, 0)
  const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, d = R * (0.55 + r() * 0.6); p.push([Math.cos(a) * d * 1.5, Math.sin(a) * d]); }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return (c) => { c.beginPath(); c.moveTo(...mid(p[n - 1], p[0])); for (let i = 0; i < n; i++) c.quadraticCurveTo(...p[i], ...mid(p[i], p[(i + 1) % n])); c.closePath(); c.fill(); };
}
export function camo(g, r, base, cols, n, R) { fill(g, base); for (const c of cols) { g.fillStyle = c; for (let i = 0; i < n; i++) { const b = blob(g, r, R * (0.5 + r())); wrap(g, r() * W, r() * H, b); } } }
