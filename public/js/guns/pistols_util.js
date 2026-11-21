// Family-local helpers for the pistol modules (guns/glock.js ... guns/revolver.js), owned by the pistols worker.
// Metric kit (makeKit(g, { hq })): 1 unit = 1 m, -Z forward, origin = the pistol grip, bore line at y = BORE.
// Every helper builds in the template style (extruded side profiles with bevels, rounded boxes, cylinders) and keeps the
// small details in K.fine so the third-person model stays a handful of meshes.
//
// Grip-local coordinates: v runs front (-) to back (+) across the grip, u runs up the grip axis; a grip raked by `a`
// radians (top leaning forward, like every pistol) maps them to the gun's [z, y] with gl() - the same rotation as
// box.rotation.x = -a, which is what userData.grip.rx describes to the view model.
export const BORE = 0.045;

export function gl(gz, gy, a, v, u) {
  const c = Math.cos(a), s = Math.sin(a);
  return [gz - u * s + v * c, gy + u * c + v * s];
}

// a few extra named surfaces on top of the kit palette (one material each, so <= 8 per gun)
export function tone(P, color, surf = 'polymer') { return P.M(color, surf); }

// ---- slide: a group (absolute gun coordinates) that slides back along +Z.
// o: { rear, front, top, bot, w, cham (narrower top band height), nose (front top slope), serr: [rear, front] counts,
//      port: [z0, z1] (right side, top), fs / rs (front / rear sight z), dots: material for the sight dots }
export function slide(K, P, mat, o) {
  const { rear: r, front: f, top: t, bot: b, w } = o, n = o.nose ?? 0.01, ch = o.cham ?? 0.004, bore = o.bore ?? BORE;
  const S = K.group(0, bore, (r + f) / 2, { abs: true });
  // main body + a narrower top band (the chamfered top edges of a real slide)
  S.profile(mat, [[r, b], [r, t - ch], [f + n * 0.4, t - ch], [f, t - ch - n * 0.5], [f, b + 0.002], [f + 0.002, b]], w, 0, 0.0016);
  S.profile(mat, [[r - 0.001, t - ch - 0.001], [r - 0.002, t], [f + n, t], [f + n * 0.4, t - ch - 0.001]], w * (o.band ?? 0.72), 0, 0.0012);
  // muzzle face: crown + bore
  if (!o.noCrown) {
    S.cylinder(P.edge, 0.0058, 0.0058, 0.003, 0, bore, f + 0.0006, 'z', 20);
    S.cylinder(P.inset, 0.0043, 0.0043, 0.0032, 0, bore, f + 0.0003, 'z', 16);
  }
  // ejection port (right side, cut into the top) with the barrel hood showing in it
  if (o.port) {
    const [z0, z1] = o.port, pl = z1 - z0;
    S.box(P.inset, w * 0.5, 0.0095, pl, w * 0.26, t - 0.0045, (z0 + z1) / 2, 0.0008);
    S.box(o.hood || P.steel, w * 0.46, 0.0092, pl * 0.62, w * 0.24, t - 0.0042, z0 + pl * 0.31 - 0.0005, 0.0008);
  }
  // sights: front blade, rear notch block
  const fs = o.fs ?? f + 0.008, rs = o.rs ?? r - 0.008;
  if (o.fs !== false) S.box(P.black, 0.0032, 0.0055, 0.0065, 0, t + 0.0026, fs, 0.0008);   // (fs: false = front sight elsewhere)
  S.box(P.black, o.rw ?? 0.017, 0.0062, 0.0075, 0, t + 0.0029, rs, 0.0012);
  S.fine(() => {
    S.box(P.inset, 0.0034, 0.004, 0.0078, 0, t + 0.0042, rs, 0);                    // rear notch
    if (o.dots) {
      if (o.fs !== false) S.cylinder(o.dots, 0.0011, 0.0011, 0.0006, 0, t + 0.0042, fs + 0.0033, 'z', 10);
      for (const s of [-1, 1]) S.cylinder(o.dots, 0.001, 0.001, 0.0006, s * 0.0055, t + 0.0038, rs + 0.0038, 'z', 10);
    }
    // grasping grooves: dark ribs a hair proud of both flanks
    const [nr, nf] = o.serr || [7, 0], h = (t - b) * 0.62, yc = b + (t - b) * 0.42;
    for (let i = 0; i < nr; i++) S.box(P.inset, w + 0.0009, h, 0.0013, 0, yc, r - 0.006 - i * 0.0036, 0);
    for (let i = 0; i < nf; i++) S.box(P.inset, w + 0.0009, h, 0.0013, 0, yc, f + 0.012 + i * 0.0036, 0);
  });
  return S;
}

// ---- grip: raked side profile (round edges), optional texture ribs / side panels. Returns the userData.grip block.
// o: { gz, gy, a, h, d, w, grooves (finger bumps on the front strap), heel (extra back-strap swell), panel: material }
export function grip(K, P, mat, o) {
  const { gz, gy, a, h, d, w } = o, hh = h / 2, fv = -d / 2, bv = d / 2;
  const loc = [[fv + 0.002, hh + 0.012], [fv, hh * 0.55]];
  if (o.grooves) for (const u of [0.18, -0.12, -0.42]) loc.push([fv - 0.0035, u * h], [fv - 0.0005, (u - 0.15) * h]);
  else loc.push([fv - 0.0025, 0], [fv - 0.001, -hh * 0.6]);
  loc.push([fv + 0.003, -hh], [bv - 0.006, -hh], [bv + 0.001, -hh + 0.006], [bv + (o.heel ?? 0.003), -hh * 0.2],
    [bv + 0.002, hh * 0.5], [bv - 0.003, hh + 0.008]);
  K.profile(mat, loc.map(([v, u]) => gl(gz, gy, a, v, u)), w, 0, 0.0035);
  if (o.panel) {
    // separate grip panels (wood / rubber) a touch proud of the frame
    const pl = [[fv + 0.006, hh - 0.006], [fv + 0.004, -hh + 0.008], [bv - 0.008, -hh + 0.007], [bv - 0.004, hh - 0.01]];
    K.profile(o.panel, pl.map(([v, u]) => gl(gz, gy, a, v, u)), w + 0.0032, 0, 0.0014);
  }
  K.fine(() => {
    // texture: fine horizontal ribs (stippling read at view distance) on both flanks
    const ribs = o.ribs ?? 9, ww = w + (o.panel ? 0.0042 : 0.0010);
    for (let i = 0; i < ribs; i++) {
      const u = hh - 0.014 - i * (h - 0.026) / Math.max(1, ribs - 1), [z, y] = gl(gz, gy, a, 0.001, u);
      K.box(o.rib || P.black, ww, 0.0011, d * 0.58, 0, y, z, 0).rotation.x = -a;
    }
  });
  return { y: gy, z: gz, rx: -a, w, h, d };
}

// ---- trigger guard loop: outer outline with the finger opening as a hole. o: { zF, zB, yT, yB, t, w, round }
export function guard(K, mat, o) {
  const { zF, zB, yT, yB, t } = o, r = o.round ? 0.01 : 0.004;
  const outer = [[zB, yT], [zF, yT], [zF, yB + r], [zF + r, yB], [zB, yB + 0.005]];
  const hole = [[zB - 0.003, yT - 0.0035], [zF + t, yT - 0.0035], [zF + t, yB + t + r * 0.7], [zF + t + r * 0.7, yB + t], [zB - 0.003, yB + t + 0.004]];
  K.profile(mat, outer, o.w, 0, 0.0016, [hole]);
}

// curved trigger blade at z (front face), hanging from y
export function trigger(K, mat, z, y, len = 0.019, w = 0.0055) {
  K.profile(mat, [[z + 0.002, y], [z - 0.002, y], [z - 0.0045, y - len * 0.55], [z - 0.002, y - len], [z + 0.0015, y - len],
    [z - 0.0005, y - len * 0.55]], w, 0, 0.0012);
}

// ---- magazine group seated in the grip. Its origin is the top of the mag; the rake is baked into the profiles (the
// view model sets mag.rotation.x itself). o: { gz, gy, a, top, bot (u of the top / the bottom of the body), d, w,
// body, base (materials), baseH, baseX (extra width / length of the base plate) }. Returns { M, magHand, magDir }.
export function magazine(K, P, o) {
  const { gz, gy, a, top, bot, d, w } = o;
  const [oz, oy] = gl(gz, gy, a, 0, top);
  const rel = (v, u) => { const [z, y] = gl(gz, gy, a, v, u); return [z - oz, y - oy]; };
  const M = K.group(0, oy, oz);
  const fv = -d / 2, bv = d / 2;
  M.profile(o.body || P.dgray, [[fv, top], [bv, top], [bv, bot], [fv, bot]].map(([v, u]) => rel(v, u)), w, 0, 0.0012);
  // base plate: baseF / baseB = how far it reaches past the body to the front / back, baseW = its width
  const bh = o.baseH ?? 0.008, f2 = fv - (o.baseF ?? 0.002), b2 = bv + (o.baseB ?? 0.003);
  M.profile(o.base || P.graphite, [[f2 + 0.001, bot + 0.003], [b2, bot + 0.003], [b2 + 0.0015, bot - bh + 0.002],
    [b2 - 0.001, bot - bh], [f2 + 0.002, bot - bh], [f2, bot - bh + 0.003]].map(([v, u]) => rel(v, u)), o.baseW ?? w + 0.004, 0, 0.0018);
  // the top round (brass) peeking out of the feed lips, and the witness holes on the flank
  M.fine(() => {
    const [z, y] = rel(0.002, top + 0.002);
    M.cylinder(P.brass, 0.0045, 0.0045, d * 0.62, 0, y, z, 'z', 12).rotation.x = Math.PI / 2 + a * 0.6;
    for (let i = 0; i < 4; i++) { const [hz, hy] = rel(bv - 0.007, top - 0.025 - i * 0.012); M.cylinder(P.inset, 0.0017, 0.0017, w + 0.0006, 0, hy, hz, 'x', 10); }
  });
  const [hz, hy] = rel(0.002, bot - bh - 0.011);
  return { M, magHand: [-0.008, hy, hz], magDir: [0, -Math.cos(a), Math.sin(a)] };
}

// ---- exposed hammer: a group hinged at its base (x, y, z) at rest angle `rest` (the view model cocks it back, +X rotation).
// o: { y, z, rest, h, w, spur (rearward spur length), ring (bobbed / ring hammer) }. Returns the group (userData.rest set).
export function hammer(K, mat, o) {
  const H = K.group(0, o.y, o.z), h = o.h ?? 0.017, sp = o.spur ?? 0.006, w = o.w ?? 0.0075;
  H.profile(mat, [[0.004, -0.002], [-0.004, -0.002], [-0.0035, h * 0.7], [-0.002, h], [0.003 + sp, h + 0.001], [0.004 + sp, h - 0.004], [0.004, h * 0.55]], w, 0, 0.0012);
  // o.ring: material of the hole through a ring / bobbed hammer (drawn as a dark plug through the spur)
  if (o.ring) H.fine(() => H.box(o.ring, w + 0.0006, 0.004, 0.005, 0, h * 0.62, 0.0, 0));
  H.fine(() => { for (let i = 0; i < 3; i++) H.box(mat, w + 0.0008, 0.0009, 0.004, 0, h - 0.0005 - i * 0.0019 + 0.001, 0.003 + sp * 0.5, 0); });
  H.obj.rotation.x = o.rest; H.obj.userData.rest = o.rest;
  return H.obj;
}

// ---- accessory rail under the dust cover (z0 rear .. z1 front at height y): body + cross slots
export function rail(K, P, mat, z0, z1, y, w = 0.021) {
  K.box(mat, w, 0.006, z0 - z1, 0, y, (z0 + z1) / 2, 0.0014);
  K.fine(() => { for (let z = z1 + 0.006; z < z0 - 0.004; z += 0.01) K.box(P.inset, w + 0.0008, 0.0036, 0.0035, 0, y - 0.0014, z, 0); });
}

// ---- small left-side controls (slide stop, mag release, takedown): first person only, they are thumb-sized
export function controls(K, mat, list) {
  K.fine(() => { for (const [w, h, d, x, y, z, r] of list) K.box(mat, w, h, d, x, y, z, r ?? 0.0008); });
}
