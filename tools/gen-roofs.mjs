// Bakes public/shared/roofs.js: the roofs over everything on the map that is not open to the sky (the hollow building masses, the tunnels,
// the lintels of the gates) and over the plots around it. Run it again after a change to the map's walls: node tools/gen-roofs.mjs
// The roofs are a height field on the map's own 8-unit grid (0.203 m): the outermost cell along a street carries the wall's own top (a
// parapet, so nothing of the roof shows from below), the cells behind it the height of its building from PLOTS.
import fs from 'node:fs';
const report = process.argv.includes('--report');
globalThis.noRoofs = true;   // (map-mesh.js: the bare map)
const { SIZE, scaleMapPoint, triangles, meshRaycast } = await import('../public/shared/map-mesh.js');
const U = 8 * 0.0254;
// grid line i is at world X0 + i * U, on multiples of 8 source units
const [ox, oz] = scaleMapPoint(44 + 320 * 0.016, 44 + 1120 * 0.016);   // source (0, 0)
const X0 = ox - Math.floor(ox / U) * U, Z0 = oz - Math.floor(oz / U) * U;
const NX = Math.floor((SIZE - X0) / U), NZ = Math.floor((SIZE - Z0) / U);
const wx = i => X0 + i * U, wz = k => Z0 + k * U, at = (i, k) => k * NX + i;

// roof heights by area, the later ones on top: [x0, z0, x1, z1, y] in metres. Mostly 0.6 m under the walls around them.
export const PLOTS = JSON.parse(fs.readFileSync(new URL('./roof-plots.json', import.meta.url)));

// open: the highest thing here faces up. Otherwise (a ceiling, or nothing at all) there is a roof to build
const open = new Uint8Array(NX * NZ), floorY = new Float32Array(NX * NZ).fill(-Infinity);
for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
  const x = wx(i) + U / 2 + 0.003, z = wz(k) + U / 2 + 0.0017, any = meshRaycast(x, 60, z, 0, -1, 0, 90), up = meshRaycast(x, 60, z, 0, -1, 0, 90, 1);
  if (up && up.t < any.t + 1e-4) { open[at(i, k)] = 1; floorY[at(i, k)] = 60 - up.t; }
}
// the top of the upright faces along a grid edge: at its middle, within 2 cm of the line; on slanted walls within a cell of it
const V = Array.from({ length: SIZE * SIZE }, () => []);
for (const t of triangles) if (Math.abs(t.ny) < 0.2 && t.material < 40) for (let z = Math.max(0, Math.floor(t.z0 - 0.3)); z <= Math.min(SIZE - 1, t.z1 + 0.3); z++) for (let x = Math.max(0, Math.floor(t.x0 - 0.3)); x <= Math.min(SIZE - 1, t.x1 + 0.3); x++) V[z * SIZE + x].push(t);
const topAt = (t, x, z, slack = 0) => {   // the height of the triangle over (x, z) of its own line
  const ax = Math.abs(t.nz) > Math.abs(t.nx), v = ax ? x : z, s0_ = ax ? t.x0 : t.z0, s1_ = ax ? t.x1 : t.z1, s = v > s0_ - slack && v < s1_ + slack ? Math.max(s0_, Math.min(s1_, v)) : v, p = [t.a, t.b, t.c].map(v => [ax ? v[0] : v[2], v[1]]); let y = -Infinity;
  for (let i = 0; i < 3; i++) { const [s0, y0] = p[i], [s1, y1] = p[(i + 1) % 3]; if (s < Math.min(s0, s1) - 1e-6 || s > Math.max(s0, s1) + 1e-6) continue; y = Math.max(y, Math.abs(s1 - s0) < 1e-6 ? Math.max(y0, y1) : y0 + (y1 - y0) * (s - s0) / (s1 - s0)); }
  return y;
};
// (nx, nz): the way the wall faces. slanted: accept one that only passes by
function wallTop(x, z, nx, nz, slanted) {
  let y = -Infinity, slant = -Infinity, near = -Infinity;
  for (const t of V[Math.floor(z) * SIZE + Math.floor(x)] || []) {
    const d = Math.abs((x - t.a[0]) * t.nx + (z - t.a[2]) * t.nz), along = t.nx * nx + t.nz * nz;
    if (along > 0.98 && d < 0.03) y = Math.max(y, topAt(t, x, z)); else if (slanted && along > 0.05 && d < U * 0.8) slant = Math.max(slant, topAt(t, x, z, 0.25)); else if (slanted && along > -0.1 && along < 0.98 && d < U * 2) near = Math.max(near, topAt(t, x, z, 0.25));
  }
  return Math.max(y, slant) > -Infinity ? Math.max(y, slant) : near;
}
// the parts of low..high along an inner grid edge that no wall of the map covers
function gaps(x, z, nx, nz, low, high) {
  let parts = [[low, high]];
  for (const t of V[Math.floor(z) * SIZE + Math.floor(x)] || []) {
    if (t.nx * nx + t.nz * nz < 0.98 || Math.abs((x - t.a[0]) * t.nx + (z - t.a[2]) * t.nz) > 0.03) continue;
    const top = topAt(t, x, z), bottom = -topAt({ ...t, a: [t.a[0], -t.a[1], t.a[2]], b: [t.b[0], -t.b[1], t.b[2]], c: [t.c[0], -t.c[1], t.c[2]] }, x, z);
    if (top > -Infinity) parts = parts.flatMap(([a, b]) => [[a, Math.min(b, bottom)], [Math.max(a, top), b]].filter(([p, q]) => q - p > 0.02));
  }
  return parts;
}
const H = new Float32Array(NX * NZ).fill(-Infinity), T = new Float32Array(NX * NZ).fill(-Infinity), plot = new Int16Array(NX * NZ).fill(-1);
for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) if (!open[at(i, k)]) {
  const x = wx(i) + U / 2, z = wz(k) + U / 2;
  PLOTS.forEach(([x0, z0, x1, z1, y], n) => { if (x > x0 && x < x1 && z > z0 && z < z1) { H[at(i, k)] = y; plot[at(i, k)] = n; } });
}
// the height of the open ground, cornice or cliff right at the edge towards neighbour (a, b)
const rim = (i, k, a, b) => { const x = wx(i) + U / 2 + a * (U / 2 + 0.004) + 0.003, z = wz(k) + U / 2 + b * (U / 2 + 0.004) + 0.0017, h = meshRaycast(x, 60, z, 0, -1, 0, 90, 1); return h ? 60 - h.t : -Infinity; };
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], bare = [];
const isOpen = (i, k) => i >= 0 && k >= 0 && i < NX && k < NZ && open[at(i, k)];
const stats = PLOTS.map(() => ({}));
for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const c = at(i, k); if (open[c] || plot[c] < 0) continue;
  let y = -Infinity, touch = false; for (const [a, b] of D4) {
    const o = isOpen(i + a, k + b), w = wallTop(wx(i) + U * (1 + a) / 2, wz(k) + U * (1 + b) / 2, a, b, o); touch ||= o;
    if (o || w > H[c]) y = Math.max(y, w, o ? rim(i, k, a, b) : -Infinity);   // (a wall that ends under the roof, as in the tunnels, is no parapet)
  }
  if (!touch && y === -Infinity) continue;
  if (y < H[c] - 2.5) { bare.push([wx(i), wz(k), y]); y = H[c]; }   // (no wall at all: the building's own front)
  { T[c] = Math.min(y, H[c] + 1.45); const s = stats[plot[c]], q = T[c].toFixed(1); s[q] = (s[q] || 0) + 1; }
}
const out = new Float32Array(NX * NZ).fill(-Infinity);
for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const c = at(i, k); if (open[c] || plot[c] < 0) continue;
  let y = T[c];
  if (y === -Infinity) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (isOpen(i + a, k + b)) y = Math.max(y, Math.min(...[T[at(i + a, k)], T[at(i, k + b)]].map(v => v === -Infinity ? Infinity : v).concat(99)));
  out[c] = Math.round((y === -Infinity || y === 99 ? H[c] : y) * 1000) / 1000;
}
if (report) {
  PLOTS.forEach((p, n) => console.log(p.join(' '), ' wall tops', JSON.stringify(stats[n]).replace(/"/g, '')));
  console.log('low edges', bare.length, bare.slice(0, 40).map(v => v.map(q => q.toFixed(1)).join(' ')).join(' ; '));
  fs.writeFileSync(process.argv.at(-1), Buffer.from(out.buffer)); console.log(NX, NZ, X0, Z0);
}
// flat pieces: the largest rectangles of one height; risers between cells of different heights (and down to an open top beside them)
const flats = [], used = new Uint8Array(NX * NZ);
for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const c = at(i, k), y = out[c]; if (used[c] || y === -Infinity) continue;
  const same = (a, b) => !used[at(a, b)] && out[at(a, b)] === y; let w = 1; while (i + w < NX && same(i + w, k)) w++;
  let h = 1; grow: while (k + h < NZ) { for (let a = i; a < i + w; a++) if (!same(a, k + h)) break grow; h++; }
  let w2 = 1, h2 = 1; while (k + h2 < NZ && same(i, k + h2)) h2++; grow2: while (i + w2 < NX) { for (let b = k; b < k + h2; b++) if (!same(i + w2, b)) break grow2; w2++; }
  if (w2 * h2 > w * h) { w = w2; h = h2; }
  for (let b = k; b < k + h; b++) for (let a = i; a < i + w; a++) used[at(a, b)] = 1;
  flats.push([i, k, i + w, k + h, y]);
}
const risers = [];   // [axis (0: a wall on a line of x, 1: of z), line, from, to, low, high, side it faces]
const n3 = v => +v.toFixed(3);
const edge = (c, [a, b]) => Math.max(rim(c % NX + a, Math.floor(c / NX) + b, -a, -b), floorY[c]);   // (an open cell's height at its side towards (a, b))
const face = (c, d, axis, x, z) => {   // the wall between neighbours c (before the line) and d
  const a = out[c] > -Infinity ? out[c] : open[c] ? edge(c, axis ? [0, 1] : [1, 0]) : NaN, b = out[d] > -Infinity ? out[d] : open[d] ? edge(d, axis ? [0, -1] : [-1, 0]) : NaN;
  if (!(Math.abs(a - b) > 0.004) || (open[c] && open[d])) return null;
  // the map's own wall there already goes up to w
  const dir = a > b ? 1 : -1, nx = axis ? 0 : dir, nz = axis ? dir : 0, low = Math.min(a, b), high = Math.max(a, b);
  const parts = open[c] || open[d] ? [[Math.max(low, wallTop(x, z, nx, nz, true)), high]] : gaps(x, z, nx, nz, low, high);
  const list = parts.filter(([p, q]) => q - p >= 0.02).map(([p, q]) => [n3(p), n3(q), dir]);
  return list.length ? list : null;
};
for (const axis of [0, 1]) for (let line = 1; line < (axis ? NZ : NX); line++) { let run = null;
  for (let s = 0; s <= (axis ? NX : NZ); s++) {
    const f = s < (axis ? NX : NZ) ? axis ? face(at(s, line - 1), at(s, line), 1, wx(s) + U / 2, wz(line)) : face(at(line - 1, s), at(line, s), 0, wx(line), wz(s) + U / 2) : null;
    if (run && f && run.key === f.join()) { for (const r of run) r[3] = s + 1; continue; }
    if (run) risers.push(...run); run = f && f.map(p => [axis, line, s, s + 1, ...p]); if (run) run.key = f.join();
  } }
if (!report) fs.writeFileSync(new URL('../public/shared/roofs.js', import.meta.url), `// Generated by tools/gen-roofs.mjs: the roofs, as flat pieces and upright ones, on the grid lines x = GRID.x + i * GRID.u, z = GRID.z + k * GRID.u
export const GRID = { x: ${X0}, z: ${Z0}, u: ${U} };
// i0, k0, i1, k1, y
export const FLATS = ${JSON.stringify(flats.map(f => f.map(n3)))};
// axis (0: on a line of x, 1: of z), line, from, to, low, high, the way it faces
export const RISERS = ${JSON.stringify(risers.map(f => f.map(n3)))};
`);
if (report) { const L = risers.map(r => [r, r[5] - r[4]]).filter(([r]) => { const [ax, l, a] = r, c = ax ? at(a, l - 1) : at(l - 1, a), d = ax ? at(a, l) : at(l, a); return open[c] || open[d]; }); console.log('risers over a street', L.length, L.sort((a, b) => b[1] * (b[0][3] - b[0][2]) - a[1] * (a[0][3] - a[0][2])).slice(0, 25).map(([r]) => `${r[0] ? 'z' : 'x'}=${(r[0] ? wz(r[1]) : wx(r[1])).toFixed(1)} ${(r[0] ? wx(r[2]) : wz(r[2])).toFixed(1)}-${(r[0] ? wx(r[3]) : wz(r[3])).toFixed(1)} ${r[4]}>${r[5]}`).join(' ; ')); }
console.log('flats', flats.length, 'risers', risers.length);
