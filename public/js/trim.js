// Wall trim for the building masses: a cornice (frieze + coping), a dark base course, one storey band, corner quoins and a flush frieze on the
// named low parapets, generated at load from the heightfield and the building table, merged into ONE mesh (world.js addTrim).
// VISUAL ONLY. Nothing here is read by collision, nav, bullets, grenades or the sight checks: the geometry lives only in the arrays this function
// returns, every piece stands on a wall face (<= 0.2 m proud) or 0.04 m over a wall top, and none is written back to H / M / ROOFS.
// Pure JS (no three.js): runs in node too, so tools can count triangles and scan for coplanar faces. genTrim(map) takes the map.js namespace.
//
// Layout rules (see the build note):
//  - cornice: every exposed face of a plain wall / stone mass whose top stands >= 1 m over what is in front of it (the street floor, or a lower roof
//    of the next building); one run per (building, top) along a straight stretch, cut where an arch / door / decal / the goose is;
//  - base course: the same faces on a flat street floor (not ramps), >= 3.5 m tall; band: one storey band at floor + 5.0 on faces >= 6.9 m tall;
//  - quoins: textured corner strips on every convex corner of a tall wall, from the base course to the cornice;
//  - faces under a roof slab, a vault or the CT deck get nothing (nobody sees them); props in front of a wall (crates) do not break the courses;
//  - corners: the run along x owns the corner square at a convex corner (it runs on by its own depth), the run along z stops flush; at a concave
//    corner the run along z stops a depth short, so no two boxes of one course overlap and no face is coplanar with another.
export const ROWS = { plinth: [0.0, 0.16], band: [0.19, 0.32], cornice: [0.35, 0.61], cap: [0.64, 0.72], quoin: [0.77, 1.0] };   // atlas rows (v, 0 = bottom); the quoin strip runs its u along the height
export const QUOIN = { w: 0.45, proud: 0.04, course: 0.5 };
const NORMS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// per-building colour: sandstone variation (value, hue) as a multiplier
export function bldTint(b) {
  const [dv, dh] = b && b.tint ? b.tint : [0, 0];
  return [1 + dv + dh * 0.9, 1 + dv, 1 + dv - dh * 0.9];
}

export function genTrim(map, o = {}) {
  const opt = { cornice: true, plinth: true, band: true, quoin: true, parapet: true, region: null, ...o };
  const { SIZE, H, M, MAT, RAMPID, BLD, BUILDING_BY_ID, ROOFS, ARCHES, DOORS, DECK, REGIONS, GOOSE, windowQuads, heightAt, isSolid, massBuilding } = map;
  const N2 = SIZE * SIZE;
  const FLOOR = new Set([MAT.SAND, MAT.TILE, MAT.DARK, MAT.PLAT]);
  // ---- cell classes
  const WALLT = new Float32Array(N2), MASST = new Float32Array(N2), MASSY = new Float32Array(N2), MASSB = new Uint8Array(N2), ROOFED = new Uint8Array(N2);
  for (let i = 0; i < N2; i++) if (BLD[i] && M[i] === MAT.WALL && RAMPID[i] < 0 && H[i] >= 7 && !BUILDING_BY_ID[BLD[i]].mass) WALLT[i] = H[i];
  for (const r of ROOFS) {
    const isMass = r.mat === 'wall' && !r.vault && !r.deck;
    const bid = isMass ? (BLD[r.z0 * SIZE + r.x0] || massBuilding(r)) : 0;
    for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) {
      const i = z * SIZE + x;
      if (isMass) { if (r.top > MASST[i]) { MASST[i] = r.top; MASSY[i] = r.y; MASSB[i] = bid; } } else ROOFED[i] = 1;   // slabs, vault masses, the deck: not faces anyone sees
    }
  }
  const solTop = (x, z) => {
    if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) return 99;
    const i = z * SIZE + x; let s = MASST[i];
    if (isSolid(M[i]) && RAMPID[i] < 0) s = Math.max(s, H[i]);
    else if (M[i] === MAT.DOOR) s = Math.max(s, H[i]);
    return s;
  };
  const floorAt = (x, z) => RAMPID[z * SIZE + x] >= 0 ? heightAt(x + 0.5, z + 0.5) : H[z * SIZE + x];
  // face of cell (cx, cz) towards (nx, nz), or null
  function face(cx, cz, nx, nz) {
    if (cx < 1 || cz < 1 || cx >= SIZE - 1 || cz >= SIZE - 1) return null;
    const i = cz * SIZE + cx, T = Math.max(WALLT[i], MASST[i]);
    if (!(T > 0)) return null;
    const fx = cx + nx, fz = cz + nz;
    if (fx < 1 || fz < 1 || fx >= SIZE - 1 || fz >= SIZE - 1) return null;
    const j = fz * SIZE + fx;
    if (ROOFED[j]) return null;
    const sn = solTop(fx, fz);
    if (sn >= T - 0.05) return null;
    const open = sn === 0;
    let base = open ? floorAt(fx, fz) : sn;
    const mass = !(WALLT[i] > 0);
    if (mass) base = Math.max(base, MASSY[i]);
    return { cx, cz, nx, nz, T, base, rel: T - base, open, mass, floorFlat: open && RAMPID[j] < 0 && FLOOR.has(M[j]), prop: open && RAMPID[j] < 0 && !FLOOR.has(M[j]), bid: BLD[i] || MASSB[i] };
  }
  // ---- obstacles a trim piece must not cut through: arch frames, door leaves, window / door decals, the goose
  const obst = [];
  for (const a of ARCHES) {
    const floor = a.floor ?? heightAt(a.x, a.z), top = a.top || floor + 5.2, W = a.w / 2 + 0.03 + (a.jamb ?? 1.2), T = 0.35;
    obst.push(a.axis === 'z' ? [a.x - W, floor, a.z - T, a.x + W, top, a.z + T] : [a.x - T, floor, a.z - W, a.x + T, top, a.z + W]);
  }
  for (const d of DOORS) {
    let floor = Infinity; for (const [ox, oz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) floor = Math.min(floor, heightAt(d.x + ox, d.z + oz));
    const ex = d.x + d.w * Math.cos(d.yaw), ez = d.z - d.w * Math.sin(d.yaw);
    obst.push([Math.min(d.x, ex) - 0.06, floor, Math.min(d.z, ez) - 0.06, Math.max(d.x, ex) + 0.06, floor + d.h, Math.max(d.z, ez) + 0.06]);
  }
  for (const q of windowQuads()) { const hx = Math.abs(q.nz) * q.w / 2, hz = Math.abs(q.nx) * q.w / 2; obst.push([q.x - hx - 0.03, q.y - q.h / 2, q.z - hz - 0.03, q.x + hx + 0.03, q.y + q.h / 2, q.z + hz + 0.03]); }
  if (GOOSE) obst.push([GOOSE.x - GOOSE.w / 2, GOOSE.y - GOOSE.h / 2, GOOSE.z - 0.05, GOOSE.x + GOOSE.w / 2, GOOSE.y + GOOSE.h / 2, GOOSE.z + 0.05]);

  // ---- geometry sinks
  const P = [], Nn = [], U = [], C = [], I = [], boxes = [];
  const stats = { cornice: 0, plinth: 0, band: 0, quoin: 0, parapet: 0, quads: 0 };
  let col = [1, 1, 1], kindNow = 'cornice';
  const tri = (a, b, c, n) => {
    const e1 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]], e2 = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    const d = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
    if (d < 0) I.push(a, c, b); else I.push(a, b, c);
  };
  const quad = (p, n, uv) => { const k = P.length / 3; for (let j = 0; j < 4; j++) { P.push(...p[j]); Nn.push(...n); U.push(...uv[j]); C.push(...col); } tri(k, k + 1, k + 2, n); tri(k, k + 2, k + 3, n); stats.quads++; stats[kindNow] += 2; };
  // a box on a face: f = {nx, nz, plane}; tangent a0..a1, depth d0 (into the wall) .. d1 (out), height y0..y1
  const box = (f, a0, a1, d0, d1, y0, y1, vr, fl = {}) => {
    const { nx, nz, plane } = f;
    const W = (a, d, y) => nx ? [plane + nx * d, y, a] : [a, y, plane + nz * d];
    const nF = [nx, 0, nz], tx = nx ? 0 : 1, tz = nx ? 1 : 0, uA = (a) => a / 2, vm = (vr[0] + vr[1]) / 2;
    quad([W(a0, d1, y0), W(a1, d1, y0), W(a1, d1, y1), W(a0, d1, y1)], nF, [[uA(a0), vr[0]], [uA(a1), vr[0]], [uA(a1), vr[1]], [uA(a0), vr[1]]]);
    if (fl.top !== false) quad([W(a0, d0, y1), W(a1, d0, y1), W(a1, d1, y1), W(a0, d1, y1)], [0, 1, 0], [[uA(a0), vm], [uA(a1), vm], [uA(a1), vm], [uA(a0), vm]]);
    if (fl.bottom !== false) quad([W(a0, d0, y0), W(a1, d0, y0), W(a1, d1, y0), W(a0, d1, y0)], [0, -1, 0], [[uA(a0), vr[0]], [uA(a1), vr[0]], [uA(a1), vr[0]], [uA(a0), vr[0]]]);
    if (fl.back) quad([W(a0, d0, y0), W(a1, d0, y0), W(a1, d0, y1), W(a0, d0, y1)], [-nx, 0, -nz], [[uA(a0), vm], [uA(a1), vm], [uA(a1), vm], [uA(a0), vm]]);
    if (fl.lo !== false) quad([W(a0, d0, y0), W(a0, d1, y0), W(a0, d1, y1), W(a0, d0, y1)], [-tx, 0, -tz], [[uA(a0), vm], [uA(a0), vm], [uA(a0), vm], [uA(a0), vm]]);
    if (fl.hi !== false) quad([W(a1, d0, y0), W(a1, d1, y0), W(a1, d1, y1), W(a1, d0, y1)], [tx, 0, tz], [[uA(a1), vm], [uA(a1), vm], [uA(a1), vm], [uA(a1), vm]]);
    const c0 = W(a0, d0, y0), c1 = W(a1, d1, y1), tAx = nx ? 2 : 0, nAx = nx ? 0 : 2, no = [];   // (the faces this box does NOT draw, for the z-fight scan)
    if (fl.top === false) no.push([1, 1]);
    if (fl.bottom === false) no.push([1, -1]);
    if (!fl.back) no.push([nAx, -(nx || nz)]);
    if (fl.lo === false) no.push([tAx, -1]);
    if (fl.hi === false) no.push([tAx, 1]);
    boxes.push({ kind: kindNow, x0: Math.min(c0[0], c1[0]), y0, z0: Math.min(c0[2], c1[2]), x1: Math.max(c0[0], c1[0]), y1, z1: Math.max(c0[2], c1[2]), no });
  };
  // ---- cut a piece [a0, a1] (tangent) on face f (depth <= dMax, height y0..y1) by the obstacles; returns [[s0, s1, loKept, hiKept], ...]
  const hitMargin = 0.1;
  const cut = (f, a0, a1, dMax, y0, y1) => {
    const nAxis = f.nx ? 0 : 2, tAxis = f.nx ? 2 : 0, lo = Math.min(f.plane, f.plane + (f.nx || f.nz) * (dMax + 0.05)) - 0.05, hi = Math.max(f.plane, f.plane + (f.nx || f.nz) * (dMax + 0.05)) + 0.05;
    let segs = [[a0, a1, true, true]];
    for (const ob of obst) {
      if (ob[nAxis] > hi || ob[nAxis + 3] < lo || ob[1] > y1 + 0.05 || ob[4] < y0 - 0.05) continue;
      const c0 = ob[tAxis] - hitMargin, c1 = ob[tAxis + 3] + hitMargin, next = [];
      for (const s of segs) {
        if (c1 <= s[0] || c0 >= s[1]) { next.push(s); continue; }
        if (c0 > s[0]) next.push([s[0], c0, s[2], false]);
        if (c1 < s[1]) next.push([c1, s[1], false, s[3]]);
      }
      segs = next;
    }
    return segs.filter(s => s[1] - s[0] > 0.04);
  };
  const tanOf = (f, cx, cz) => f.nx ? cz : cx;
  const planeOf = (nx, nz, cx, cz) => nx ? cx + (nx > 0 ? 1 : 0) : cz + (nz > 0 ? 1 : 0);
  // what lies beyond the end of a run: convex corner / concave corner / the wall simply goes on
  const endKind = (run, side) => {
    const c = side > 0 ? run.last : run.first, tx = run.nx ? 0 : 1, tz = run.nx ? 1 : 0;
    const ex = c[0] + tx * side, ez = c[1] + tz * side, T = run.T;
    if (ex < 0 || ez < 0 || ex >= SIZE || ez >= SIZE) return 'straight';
    if (solTop(ex, ez) < T - 0.85) return 'convex';
    return solTop(ex + run.nx, ez + run.nz) >= T - 0.85 ? 'concave' : 'straight';
  };
  const inRegion = (x, z) => !opt.region || (x >= opt.region[0] && x < opt.region[2] && z >= opt.region[1] && z < opt.region[3]);
  // one storey band per building, one height: 5.0 m over the HIGHEST street floor of any face that can carry a window (>= 5.4 m tall: map.js REL_MIN), so it
  // stays level where the floor steps (the B site platform / floor) and every window (3.6 m over its own, never higher, floor) sits under it; a building whose
  // highest street floor leaves under 6.9 m to the top (the T Spawn walls) gets no band
  const bandRef = new Map();
  for (let cz = 1; cz < SIZE - 1; cz++) for (let cx = 1; cx < SIZE - 1; cx++) for (const [nx, nz] of NORMS) {
    const fr = face(cx, cz, nx, nz);
    if (fr && !fr.mass && fr.open && fr.floorFlat && fr.rel >= 5.4 && inRegion(cx, cz)) bandRef.set(fr.bid, Math.max(bandRef.get(fr.bid) ?? -1, fr.base));
  }
  // ---- runs of faces per kind
  const ACCEPT = {
    cornice: (fr) => fr.rel >= 1.0,
    plinth: (fr) => !fr.mass && fr.open && fr.rel >= 3.5 && fr.floorFlat,
    band: (fr) => !fr.mass && fr.open && !fr.prop && fr.base <= (bandRef.get(fr.bid) ?? -1e9) + 0.01 && fr.T - (bandRef.get(fr.bid) ?? 1e9) >= 6.9,   // (over a slope too: the band is level, only the base course needs a flat floor)
  };
  const keyOf = { cornice: (fr) => fr.bid + '|' + fr.T.toFixed(2), plinth: (fr) => fr.bid + '|' + fr.base.toFixed(2), band: (fr) => fr.bid + '|' + bandRef.get(fr.bid).toFixed(2) };
  function runsFor(kind) {
    const out = [];
    for (const [nx, nz] of NORMS) for (let line = 1; line < SIZE - 1; line++) {
      let cur = null, bridged = 0;
      const flush = () => { if (cur) { if (bridged) { cur.cells.length -= bridged; } if (cur.cells.length) out.push(cur); } cur = null; bridged = 0; };
      for (let a = 1; a < SIZE - 1; a++) {
        const cx = nx ? line : a, cz = nx ? a : line;
        const fr = inRegion(cx, cz) ? face(cx, cz, nx, nz) : null;
        const acc = fr && ACCEPT[kind](fr);
        const bridge = !acc && fr && kind !== 'cornice' && !fr.mass && fr.prop && cur && fr.bid === cur.bid && fr.T - cur.base >= (kind === 'band' ? 6.9 : 3.5);
        if (acc) {
          const key = keyOf[kind](fr);
          if (cur && cur.key === key && cur.cells[cur.cells.length - 1][nx ? 1 : 0] === a - 1 - bridged * 0 + 0 - 0 + 0 && true) { /* continue below */ }
          if (cur && cur.key === key && cur.nextA === a) { cur.cells.push([cx, cz]); cur.nextA = a + 1; bridged = 0; }
          else { flush(); cur = { kind, nx, nz, key, bid: fr.bid, T: fr.T, base: kind === 'band' ? bandRef.get(fr.bid) : fr.base, plane: planeOf(nx, nz, cx, cz), cells: [[cx, cz]], nextA: a + 1 }; bridged = 0; }
        } else if (bridge && cur.nextA === a) { cur.cells.push([cx, cz]); cur.nextA = a + 1; bridged++; }
        else flush();
      }
      flush();
    }
    for (const r of out) { r.first = r.cells[0]; r.last = r.cells[r.cells.length - 1]; r.t0 = tanOf(r, r.first[0], r.first[1]); r.t1 = tanOf(r, r.last[0], r.last[1]) + 1; }
    return out;
  }
  const MINLEN = { cornice: 0.3, plinth: 0.7, band: 1.0 };
  const bldCol = (bid) => { const t = bldTint(BUILDING_BY_ID[bid]); return [t[0] * 0.98, t[1] * 0.98, t[2] * 0.98]; };
  // the layers of every course, as boxes on a face: depth range (0 = the wall plane, out is positive), height range from the run's top / base, atlas row
  const PROFILES = {
    cornice: [
      { d0: 0, d1: 0.08, y0: (r) => r.T - 0.78, y1: (r) => r.T - 0.14, vr: ROWS.cornice, fl: { top: false } },    // frieze with its fillets
      { d0: 0, d1: 0.20, y0: (r) => r.T - 0.14, y1: (r) => r.T + 0.04, vr: ROWS.cap, fl: { back: true } },       // coping
    ],
    plinth: [{ d0: 0, d1: 0.09, y0: (r) => r.base, y1: (r) => r.base + 0.6, vr: ROWS.plinth, fl: { bottom: false } }],
    band: [{ d0: 0, d1: 0.07, y0: (r) => r.base + 5.0, y1: (r) => r.base + 5.6, vr: ROWS.band, fl: {} }],
  };
  // how far a run stops short of a concave corner: the run along x owns the corner square, so the run along z gives way by the depth of every layer
  // (of any course) of the x-run that shares its heights (the wall beyond the end may be a little taller or lower: its layers sit at its own top; its band at
  // its own building's band height)
  const shortFor = (p, run, side) => {
    const c = side > 0 ? run.last : run.first, tx = run.nx ? 0 : 1, tz = run.nx ? 1 : 0, ox = c[0] + tx * side + run.nx, oz = c[1] + tz * side + run.nz;
    const ob = BLD[oz * SIZE + ox] || MASSB[oz * SIZE + ox], T = solTop(ox, oz), mine = [p.y0(run), p.y1(run)];
    let sh = 0;
    for (const kind of ['cornice', 'plinth', 'band']) {
      const other = { T, base: kind === 'band' ? (bandRef.get(ob) ?? run.base) : run.base };
      for (const q of PROFILES[kind]) { const y0 = q.y0(other), y1 = q.y1(other); if (y0 < mine[1] - 1e-6 && mine[0] < y1 - 1e-6) sh = Math.max(sh, q.d1); }
    }
    return sh;
  };
  function emitRuns(kind, profile) {
    kindNow = kind;
    for (const run of runsFor(kind)) {
      col = bldCol(run.bid);
      const f = { nx: run.nx, nz: run.nz, plane: run.plane };
      const dMax = Math.max(...profile.map(p => p.d1)), y0 = Math.min(...profile.map(p => p.y0(run))), y1 = Math.max(...profile.map(p => p.y1(run)));
      const eLo = endKind(run, -1), eHi = endKind(run, 1);
      for (const [s0, s1, loKept, hiKept] of cut(f, run.t0, run.t1, dMax, y0, y1)) {
        if (s1 - s0 < MINLEN[kind] && !(loKept && hiKept)) continue;   // no stubs left between a decal and a corner
        for (const p of profile) {
          let a0 = s0, a1 = s1;
          if (run.nx === 0) { if (loKept && eLo === 'convex') a0 -= p.d1; if (hiKept && eHi === 'convex') a1 += p.d1; }
          else { if (loKept && eLo === 'concave') a0 += shortFor(p, run, -1); if (hiKept && eHi === 'concave') a1 -= shortFor(p, run, 1); }
          if (a1 - a0 > 0.03) box(f, a0, a1, p.d0, p.d1, p.y0(run), p.y1(run), p.vr, p.fl);
        }
        stats[kind] += 0;
      }
    }
  }
  if (opt.cornice) emitRuns('cornice', PROFILES.cornice);
  if (opt.plinth) emitRuns('plinth', PROFILES.plinth);
  if (opt.band) emitRuns('band', PROFILES.band);

  // ---- quoins: a strip along each of the two faces at every convex corner of a tall wall (the strip on the x-face runs on over the corner)
  if (opt.quoin) {
    kindNow = 'quoin';
    const { w: QW, proud: QP } = QUOIN;
    // a strip: face plane / normal, tangent range, height range; u runs along the height (2 m per repeat = 4 courses), v across the strip width
    const strip = (f, a0, a1, y0, y1, phase, fromCorner) => {
      const { nx, nz, plane } = f;
      const W = (a, d, y) => nx ? [plane + nx * d, y, a] : [a, y, plane + nz * d];
      const nF = [nx, 0, nz], tx = nx ? 0 : 1, tz = nx ? 1 : 0, [v0, v1] = ROWS.quoin;
      const vAt = (a) => { const w = Math.abs(a - fromCorner) / QW; return v0 + Math.max(0, Math.min(1, w)) * (v1 - v0); };
      const uY = (y) => y / 2 + phase;
      quad([W(a0, QP, y0), W(a1, QP, y0), W(a1, QP, y1), W(a0, QP, y1)], nF, [[uY(y0), vAt(a0)], [uY(y0), vAt(a1)], [uY(y1), vAt(a1)], [uY(y1), vAt(a0)]]);
      const vm = (v0 + v1) / 2, um = uY((y0 + y1) / 2);
      quad([W(a0, 0, y1), W(a1, 0, y1), W(a1, QP, y1), W(a0, QP, y1)], [0, 1, 0], [[um, vm], [um, vm], [um, vm], [um, vm]]);
      quad([W(a0, 0, y0), W(a0, QP, y0), W(a0, QP, y1), W(a0, 0, y1)], [-tx, 0, -tz], [[um, vm], [um, vm], [um, vm], [um, vm]]);
      quad([W(a1, 0, y0), W(a1, QP, y0), W(a1, QP, y1), W(a1, 0, y1)], [tx, 0, tz], [[um, vm], [um, vm], [um, vm], [um, vm]]);
      const c0 = W(a0, 0, y0), c1 = W(a1, QP, y1);
      boxes.push({ kind: 'quoin', x0: Math.min(c0[0], c1[0]), y0, z0: Math.min(c0[2], c1[2]), x1: Math.max(c0[0], c1[0]), y1, z1: Math.max(c0[2], c1[2]), no: [[1, -1], [nx ? 0 : 2, -(nx || nz)]] });
    };
    const blocked = (b) => obst.some(ob => b[0] < ob[3] + 0.1 && ob[0] < b[3] + 0.1 && b[1] < ob[4] && ob[1] < b[4] && b[2] < ob[5] + 0.1 && ob[2] < b[5] + 0.1);
    for (let cz = 1; cz < SIZE - 1; cz++) for (let cx = 1; cx < SIZE - 1; cx++) {
      if (!(WALLT[cz * SIZE + cx] > 0) || !inRegion(cx, cz)) continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const f1 = face(cx, cz, sx, 0), f2 = face(cx, cz, 0, sz);
        if (!f1 || !f2 || !f1.open || !f2.open || f1.rel < 3.5 || f2.rel < 3.5) continue;
        if (solTop(cx + sx, cz + sz) !== 0 || ROOFED[(cz + sz) * SIZE + cx + sx]) continue;
        const px = cx + (sx > 0 ? 1 : 0), pz = cz + (sz > 0 ? 1 : 0);
        const y0 = Math.max(f1.base, f2.base) + 0.6, y1 = f1.T - 0.82;
        if (y1 - y0 < 1.0) continue;
        // face x (normal sx) runs along z away from the corner; face z (normal sz) along x, and runs on over the corner by its own depth
        const sA = sz > 0 ? [pz - QW, pz] : [pz, pz + QW], sB = sx > 0 ? [px - QW - QP, px + QP] : [px - QP, px + QW + QP];
        const bA = [px - 0.02 * sx * 0 + Math.min(0, sx * QP) - 0.02, y0, sA[0], px + Math.max(0, sx * QP) + 0.02, y1, sA[1]], bB = [sB[0], y0, pz + Math.min(0, sz * QP) - 0.02, sB[1], y1, pz + Math.max(0, sz * QP) + 0.02];
        if (blocked(bA) || blocked(bB)) continue;
        col = bldCol(f1.bid);
        strip({ nx: sx, nz: 0, plane: px }, sA[0], sA[1], y0, y1, 0, pz);
        strip({ nx: 0, nz: sz, plane: pz }, sB[0], sB[1], y0, y1, QUOIN.course / 2, sx > 0 ? px : px);
      }
    }
  }

  // ---- flush frieze on the named low parapets (the reference shows one on the site-edge walls): a band and a coping line 1 cm proud, nothing over the top
  if (opt.parapet) {
    kindNow = 'parapet';
    const cells = new Set();
    for (const r of REGIONS) if (r.kind === 'wall' && /parapet/i.test(r.name) && typeof r.h === 'number' && r.h < 7) for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) cells.add(z * SIZE + x);
    for (const [nx, nz] of NORMS) {
      const lines = new Map();
      for (const i of cells) {
        const cx = i % SIZE, cz = (i / SIZE) | 0;
        if (M[i] !== MAT.WALL || BLD[i] || RAMPID[i] >= 0) continue;
        const fx = cx + nx, fz = cz + nz, j = fz * SIZE + fx;
        if (fx < 1 || fz < 1 || fx >= SIZE - 1 || fz >= SIZE - 1 || ROOFED[j] || solTop(fx, fz) !== 0 || RAMPID[j] >= 0 || !FLOOR.has(M[j])) continue;
        const rel = H[i] - H[j];
        if (rel < 0.4 || rel > 3) continue;
        const key = (nx ? cx : cz) + '|' + H[i].toFixed(2) + '|' + H[j].toFixed(2);
        if (!lines.has(key)) lines.set(key, []);
        lines.get(key).push({ a: nx ? cz : cx, cx, cz, T: H[i] });
      }
      for (const cs of lines.values()) {
        cs.sort((p, q) => p.a - q.a);
        let s = 0;
        while (s < cs.length) {
          let e = s; while (e + 1 < cs.length && cs[e + 1].a === cs[e].a + 1) e++;
          const f = { nx, nz, plane: planeOf(nx, nz, cs[s].cx, cs[s].cz) }, T = cs[s].T;
          col = [0.98, 0.98, 0.98];
          for (const [s0, s1] of cut(f, cs[s].a, cs[e].a + 1, 0.02, T - 0.4, T)) {
            box(f, s0, s1, 0.0, 0.02, T - 0.4, T - 0.08, ROWS.cornice, { top: false, bottom: false, lo: false, hi: false });
            box(f, s0, s1, 0.0, 0.02, T - 0.08, T, ROWS.cap, { top: false, bottom: false, lo: false, hi: false });
          }
          s = e + 1;
        }
      }
    }
  }
  return { P, N: Nn, U, C, I, boxes, stats: { ...stats, tris: I.length / 3, verts: P.length / 3 } };
}
