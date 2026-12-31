// Fewer triangles for the same shape, for maps with far more detail than the game can hold (tools/cs2/*). Points are only merged into their
// neighbours, never moved, so whatever a corner carries (texture place, light, normal) stays right.
//   simplify(pos, uv, index, { tol, uvScale, light, lightScale }) -> index
// pos: 3 numbers per corner, uv: 2 per corner or null, tol: metres a surface may be off, uvScale: metres of error per texture unit
// light: 2 per corner, the place in the light map, lightScale: metres of error per unit of it
// (corners at one place with the same texture place and light count as one; normals are for the caller to work out again)
export function simplify(pos, uv, index, { tol, uvScale = 0, passes = 40, light = null, lightScale = 0 }) {
  const L0 = uv ? 5 : 3, N = L0 + (light && lightScale ? 2 : 0), NA = N * (N + 1) / 2, NQ = NA + N + 2, nv = pos.length / 3, tol2 = tol * tol;   // quadric: A (upper half), b, c, weight
  // corners at the same place are one point
  const pid = new Int32Array(nv), cell = 1e-4, size = 1 << Math.ceil(Math.log2(nv * 2 + 16)), head = new Int32Array(size).fill(-1), next = new Int32Array(nv).fill(-1);
  const K = new Int32Array(nv * 3); for (let i = 0; i < nv * 3; i++) K[i] = Math.round(pos[i] / cell);
  let np = 0; const first = new Int32Array(nv);
  for (let i = 0; i < nv; i++) {
    const h = (Math.imul(K[i * 3], 73856093) ^ Math.imul(K[i * 3 + 1], 19349663) ^ Math.imul(K[i * 3 + 2], 83492791)) & (size - 1); let j = head[h];
    while (j >= 0 && (K[j * 3] !== K[i * 3] || K[j * 3 + 1] !== K[i * 3 + 1] || K[j * 3 + 2] !== K[i * 3 + 2])) j = next[j];
    if (j >= 0) pid[i] = pid[j]; else { pid[i] = np; first[np++] = i; next[i] = head[h]; head[h] = i; }
  }
  const one = new Int32Array(nv), chain = new Int32Array(nv).fill(-1), same = (a, b) => (!uv || Math.abs(uv[a * 2] - uv[b * 2]) < 1e-4 && Math.abs(uv[a * 2 + 1] - uv[b * 2 + 1]) < 1e-4) && (!light || Math.abs(light[a * 2] - light[b * 2]) < 2e-5 && Math.abs(light[a * 2 + 1] - light[b * 2 + 1]) < 2e-5);
  for (let i = 0; i < nv; i++) { let j = first[pid[i]]; while (j !== i && !same(i, j) && chain[j] >= 0) j = chain[j]; if (j === i || same(i, j)) one[i] = j; else { chain[j] = i; one[i] = i; } }
  let T = new Int32Array(index.length), nt = 0;
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [one[index[i]], one[index[i + 1]], one[index[i + 2]]]; if (pid[a] !== pid[b] && pid[b] !== pid[c] && pid[a] !== pid[c]) { T[nt * 3] = a; T[nt * 3 + 1] = b; T[nt * 3 + 2] = c; nt++; } }
  const p = (v, k) => k < 3 ? pos[v * 3 + k] : k < L0 ? uv[v * 2 + k - 3] * uvScale : light[v * 2 + k - L0] * lightScale;
  const Q = new Float64Array(nv * NQ), e1 = new Float64Array(N), e2 = new Float64Array(N), P0 = new Float64Array(N), n3 = new Float64Array(3);
  const cross = (a, b, c) => {
    const x1 = pos[b * 3] - pos[a * 3], y1 = pos[b * 3 + 1] - pos[a * 3 + 1], z1 = pos[b * 3 + 2] - pos[a * 3 + 2], x2 = pos[c * 3] - pos[a * 3], y2 = pos[c * 3 + 1] - pos[a * 3 + 1], z2 = pos[c * 3 + 2] - pos[a * 3 + 2];
    n3[0] = y1 * z2 - z1 * y2; n3[1] = z1 * x2 - x1 * z2; n3[2] = x1 * y2 - y1 * x2; const l = Math.hypot(n3[0], n3[1], n3[2]); if (l > 0) { n3[0] /= l; n3[1] /= l; n3[2] /= l; } return l;
  };
  { let n = 0; for (let t = 0; t < nt; t++) if (cross(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]) > 1e-9) { T.copyWithin(n * 3, t * 3, t * 3 + 3); n++; } nt = n; }   // (triangles without any area only carry strange texture places)
  const M = new Float64Array(NA), B = new Float64Array(N);
  for (let t = 0; t < nt; t++) {   // distance to the triangle's own plane, in space and texture together (Garland and Heckbert 1998)
    const v = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], area = cross(v[0], v[1], v[2]) / 2; if (area < 1e-12) continue;
    let l = 0; for (let k = 0; k < N; k++) { P0[k] = p(v[0], k); e1[k] = p(v[1], k) - P0[k]; l += e1[k] ** 2; } l = Math.sqrt(l); for (let k = 0; k < N; k++) e1[k] /= l;
    let d = 0; for (let k = 0; k < N; k++) { e2[k] = p(v[2], k) - P0[k]; d += e2[k] * e1[k]; } l = 0; for (let k = 0; k < N; k++) { e2[k] -= d * e1[k]; l += e2[k] ** 2; } l = Math.sqrt(l); if (l < 1e-9) continue; for (let k = 0; k < N; k++) e2[k] /= l;
    let d1 = 0, d2 = 0, pp = 0; for (let k = 0; k < N; k++) { d1 += P0[k] * e1[k]; d2 += P0[k] * e2[k]; pp += P0[k] ** 2; }
    let o = 0; for (let i = 0; i < N; i++) { for (let j = i; j < N; j++) M[o++] = (i === j ? 1 : 0) - e1[i] * e1[j] - e2[i] * e2[j]; B[i] = d1 * e1[i] + d2 * e2[i] - P0[i]; }
    const c = pp - d1 * d1 - d2 * d2;
    for (const w of v) { const q = w * NQ; for (let i = 0; i < NA; i++) Q[q + i] += M[i] * area; for (let i = 0; i < N; i++) Q[q + NA + i] += B[i] * area; Q[q + NA + N] += c * area; Q[q + NA + N + 1] += area; }
  }
  const val = (q, v) => {
    let e = Q[q + NA + N], o = q;
    for (let i = 0; i < N; i++) { const x = p(v, i); e += 2 * Q[q + NA + i] * x + Q[o++] * x * x; for (let j = i + 1; j < N; j++) e += 2 * Q[o++] * x * p(v, j); }
    return Math.max(0, e);
  };
  const at = new Int32Array(np + 1), flag = new Uint8Array(np), mark = new Int32Array(np).fill(-1), uses = new Int32Array(np), stamp = new Int32Array(np); let list, clock = 0, first1 = true;
  const link = () => { at.fill(0); for (let i = 0; i < nt * 3; i++) at[pid[T[i]] + 1]++; for (let i = 0; i < np; i++) at[i + 1] += at[i]; list = new Int32Array(nt * 3); const put = at.slice(0, np); for (let i = 0; i < nt * 3; i++) list[put[pid[T[i]]]++] = Math.floor(i / 3); };
  const around = [], target = new Map();
  // the neighbours of point u with the number of triangles on each edge
  const ring = u => { clock++; around.length = 0; for (let k = at[u]; k < at[u + 1]; k++) { const t = list[k]; for (let i = 0; i < 3; i++) { const q = pid[T[t * 3 + i]]; if (q === u) continue; if (stamp[q] !== clock) { stamp[q] = clock; uses[q] = 0; around.push(q); } uses[q]++; } } };
  const cost = (u, v) => {   // Infinity: not possible without a tear
    target.clear();
    for (let k = at[u]; k < at[u + 1]; k++) { const t = list[k]; let w = -1, x = -1; for (let i = 0; i < 3; i++) { const c = T[t * 3 + i]; if (pid[c] === u) w = c; else if (pid[c] === v) x = c; } const had = target.get(w); if (had === undefined) target.set(w, x); else if (x >= 0) { if (had >= 0 && had !== x) return Infinity; target.set(w, x); } }
    let e = 0, a = 0; for (const [w, x] of target) { if (x < 0) return Infinity; e += val(w * NQ, x); a += Q[w * NQ + NA + N + 1]; } return a > 0 ? e / a : 0;
  };
  const allowed = (u, v) => {   // no triangle turns over, no other surface ends up far from where it was
    for (let k = at[u]; k < at[u + 1]; k++) {
      const t = list[k], c = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]; const i = pid[c[0]] === u ? 0 : pid[c[1]] === u ? 1 : 2; const old = cross(c[0], c[1], c[2]), x = n3[0], y = n3[1], z = n3[2], V = first[v] * 3, U = c[i] * 3;
      if (old > 1e-9 && Math.abs((pos[V] - pos[U]) * x + (pos[V + 1] - pos[U + 1]) * y + (pos[V + 2] - pos[U + 2]) * z) > tol * 2.5) return false;
      if (pid[c[(i + 1) % 3]] === v || pid[c[(i + 2) % 3]] === v) continue;
      c[i] = first[v]; const now = cross(c[0], c[1], c[2]); if (now < 1e-9) return false; if (old > 1e-9 && n3[0] * x + n3[1] * y + n3[2] * z < 0.35) return false;
    }
    return true;
  };
  const beside = (u, a, b) => {   // how far point u lies from the line between a and b
    const x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], X = pos[u] - pos[a], Y = pos[u + 1] - pos[a + 1], Z = pos[u + 2] - pos[a + 2], k = Math.max(0, Math.min(1, (x * X + y * Y + z * Z) / (x * x + y * y + z * z || 1)));
    return Math.hypot(X - k * x, Y - k * y, Z - k * z);
  };
  // the neighbours of point u across whose edge the light map jumps: such a line must stay where it is, or a surface takes light from outside its own patch
  const apart = (a, b) => a !== b && (Math.abs(light[a * 2] - light[b * 2]) >= 2e-5 || Math.abs(light[a * 2 + 1] - light[b * 2 + 1]) >= 2e-5), pairs = new Map();
  const seams = u => {
    const S = []; if (!light) return S; pairs.clear();
    for (let k = at[u]; k < at[u + 1]; k++) { const t = list[k] * 3; let w = 0; while (pid[T[t + w]] !== u) w++; for (const i of [1, 2]) { const c = T[t + (w + i) % 3], q = pid[c], h = pairs.get(q); if (!h) pairs.set(q, [T[t + w], c]); else if (apart(h[0], T[t + w]) || apart(h[1], c)) { if (!S.includes(q)) S.push(q); } } }
    return S;
  };
  const kinds = { locked: 0, border: 0 };
  for (let pass = 0; pass < passes; pass++) {
    link();
    if (first1) {   // free edges hold their line
      first1 = false;
      for (let t = 0; t < nt; t++) for (let i = 0; i < 3; i++) {
        const a = T[t * 3 + i], b = T[t * 3 + (i + 1) % 3], c = T[t * 3 + (i + 2) % 3], A = pid[a], O = pid[b]; let n = 0;
        for (let k = at[A]; k < at[A + 1]; k++) { const s = list[k] * 3; if (pid[T[s]] === O || pid[T[s + 1]] === O || pid[T[s + 2]] === O) n++; } if (n !== 1) continue;
        cross(a, b, c); const ex = pos[b * 3] - pos[a * 3], ey = pos[b * 3 + 1] - pos[a * 3 + 1], ez = pos[b * 3 + 2] - pos[a * 3 + 2], len = Math.hypot(ex, ey, ez); if (len < 1e-7) continue;
        let x = ey * n3[2] - ez * n3[1], y = ez * n3[0] - ex * n3[2], z = ex * n3[1] - ey * n3[0]; const l = Math.hypot(x, y, z); if (l < 1e-9) continue; x /= l; y /= l; z /= l;
        const d = -(x * pos[a * 3] + y * pos[a * 3 + 1] + z * pos[a * 3 + 2]), m = [x, y, z], W = len * len * 2;
        for (const w of [a, b]) { const q = w * NQ; let o = 0; for (let r = 0; r < N; r++) for (let s = r; s < N; s++, o++) if (s < 3) Q[q + o] += m[r] * m[s] * W; for (let r = 0; r < 3; r++) Q[q + NA + r] += m[r] * d * W; Q[q + NA + N] += d * d * W; }
      }
    }
    const best = []; flag.fill(0);
    for (let u = 0; u < np; u++) {
      if (at[u] === at[u + 1]) continue; ring(u); let free = 0, bad = false; for (const q of around) { if (uses[q] === 1) free++; else if (uses[q] > 2) bad = true; }
      if (bad || free && free !== 2) { if (!pass) kinds.locked++; continue; } if (free && !pass) kinds.border++;
      const seam = seams(u); if (seam.length && (free || seam.length !== 2 || beside(first[u] * 3, first[seam[0]] * 3, first[seam[1]] * 3) > tol)) continue;
      let c = [], ends = free ? around.filter(q => uses[q] === 1) : null;
      if (free && beside(first[u] * 3, first[ends[0]] * 3, first[ends[1]] * 3) > tol) continue;   // (the free edge runs straight from one neighbour to the other afterwards)
      for (const q of around) { if (free && uses[q] !== 1 || seam.length && !seam.includes(q)) continue; const e = cost(u, q); if (e < tol2) c.push([e, q]); }
      if (c.length > 1) c.sort((a, b) => a[0] - b[0]);
      for (const [e, q] of c) if (allowed(u, q)) { best.push([e, u, q, free]); break; }
    }
    best.sort((a, b) => a[0] - b[0]); let done = 0;
    for (const [, u, v, free] of best) {
      if (flag[u] || flag[v]) continue;
      // both ends may share only the two points across the edge
      ring(u); const near = clock; let common = 0; const seen = new Set(); for (let k = at[v]; k < at[v + 1]; k++) for (let i = 0; i < 3; i++) { const q = pid[T[list[k] * 3 + i]]; if (q !== u && q !== v && stamp[q] === near && !seen.has(q)) { seen.add(q); common++; } } if (common > (free ? 1 : 2)) continue;
      cost(u, v); for (const [w, x] of target) { const a = w * NQ, b = x * NQ; for (let i = 0; i < NQ; i++) Q[b + i] += Q[a + i]; }
      for (let k = at[u]; k < at[u + 1]; k++) { const t = list[k]; for (let i = 0; i < 3; i++) { const c = T[t * 3 + i], q = pid[c]; flag[q] = 1; if (q === u) T[t * 3 + i] = target.get(c); } }
      flag[v] = 1; done++;
    }
    let n = 0; for (let t = 0; t < nt; t++) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (pid[a] !== pid[b] && pid[b] !== pid[c] && pid[a] !== pid[c]) { T[n * 3] = a; T[n * 3 + 1] = b; T[n * 3 + 2] = c; n++; } } nt = n;
    if (done < 1 + nt * 0.002) break;
  }
  simplify.kinds = kinds; return Uint32Array.from(T.subarray(0, nt * 3));
}
