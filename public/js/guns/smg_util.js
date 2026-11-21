// Family-local helpers for the SMG / shotgun / MG modules (guns/mac10.js ... guns/m249.js), owned by the smg worker.
// Metric kit (makeKit(g, { hq })): 1 unit = 1 m, -Z forward, origin = the pistol grip (grip centre at y = -0.065, z = 0),
// bore line at y ~ +0.05. Everything is built from extruded side profiles, rounded boxes and cylinders; the small
// details sit in K.fine so the third-person model stays a handful of meshes.

// grip-local (v back, u up the grip axis) -> gun [z, y]; a = rake in rad (top leans forward, like box.rotation.x = -a)
export function rake(gz, gy, a, v, u) {
  const c = Math.cos(a), s = Math.sin(a);
  return [gz - u * s + v * c, gy + u * c + v * s];
}

// raked pistol grip (side profile with a heel swell). Returns the userData.grip block for the view model.
// o: { z, y, a, h, d, w, heel, ribs: material (fine side ribs) }
export function grip(K, mat, o = {}) {
  const { z = 0, y = -0.065, a = 0.3, h = 0.1, d = 0.04, w = 0.034, heel = 0.004 } = o;
  const f = d / 2, c = (v, u) => rake(z, y, a, v, u);
  K.profile(mat, [c(-f * 0.92, h / 2), c(f * 0.9, h / 2), c(f + 0.001, h * 0.1), c(f + heel, -h / 2 + 0.014), c(f + heel - 0.004, -h / 2),
    c(-f * 1.04, -h / 2), c(-f - 0.002, -h * 0.2), c(-f * 0.8, h * 0.14)], w, 0, 0.003);
  if (o.ribs) {
    K.fine(() => {
      for (let i = 0; i < 6; i++) {
        const [pz, py] = c(f * 0.1, h * 0.36 - i * h * 0.12);
        for (const s of [-1, 1]) K.box(o.ribs, 0.0016, 0.0042, d * 0.82, s * w / 2, py, pz, 0.0006).rotation.x = -a;
      }
    });
  }
  return { y, z, rx: -a, w, h, d };
}

// trigger guard: a ring in side view (the top bar disappears into the receiver)
export function guard(K, mat, { z0, z1, yTop, yBot, t = 0.0055, w = 0.0075 }) {
  const outer = [[z0, yTop], [z0, yBot + 0.012], [z0 + 0.012, yBot], [z1 - 0.012, yBot], [z1, yBot + 0.012], [z1, yTop]];
  const hole = [[z0 + t, yTop - t], [z0 + t, yBot + t + 0.006], [z0 + t + 0.006, yBot + t], [z1 - t - 0.006, yBot + t], [z1 - t, yBot + t + 0.006], [z1 - t, yTop - t]];
  return K.profile(mat, outer, w, 0, 0.0014, [hole]);
}

export function trigger(K, mat, z, yTop, h = 0.026) {
  const t = K.box(mat, 0.0055, h, 0.0065, 0, yTop - h / 2, z, 0.0014);
  t.rotation.x = 0.4;
  return t;
}

// picatinny rail: a solid bar always, the cross slots only in first person
export function rail(K, P, z0, z1, y, w = 0.021, h = 0.008) {
  const len = z1 - z0;
  K.box(P.edge, w, h, len, 0, y, (z0 + z1) / 2, 0.0008);
  K.fine(() => {
    const n = Math.floor(len / 0.0115);
    for (let i = 0; i < n; i++) K.box(P.inset, w + 0.0006, 0.0016, 0.0042, 0, y + h / 2 - 0.0002, z0 + 0.007 + i * (len - 0.014) / Math.max(1, n - 1), 0);
  });
}

// a box magazine in its own group (coordinates relative to the group = the top centre of the mag).
// o: { h (length), w (across), d (front-back at the top), dEnd (at the bottom), a (rake, bottom goes back), bend (bottom
//      shifts by this along z: negative = forward / banana), body, plate (floor plate), rib (fine stampings) }
export function magazine(M, o) {
  const { h, w, d, dEnd = d, a = 0.1, bend = 0, body, plate, rib } = o;
  const ca = Math.cos(a), sa = Math.sin(a);
  const at = (s, v) => {
    const t = s / h, dd = d + (dEnd - d) * t;
    return [s * sa + bend * t * t + v * dd / 2 * ca, -s * ca + v * dd / 2 * sa];
  };
  const S = [0, 0.5, 1], front = S.map(t => at(t * h, -1)), rear = S.map(t => at(t * h, 1)).reverse();
  M.profile(body, [...front, ...rear], w, 0, 0.0022);
  const pb = at(h, 0), pd = dEnd + 0.007, ph = o.plateH ?? 0.008;
  const pl = M.box(plate, w + 0.004, ph, pd, 0, pb[1] - ph * 0.45, pb[0] + ph * 0.45 * sa, 0.0014);
  pl.rotation.x = -a;
  if (rib) {
    M.fine(() => {
      for (const s of [-1, 1]) {
        const c0 = at(h * 0.45, 0), r = M.box(rib, 0.0018, h * 0.78, Math.max(0.006, d * 0.3), s * (w / 2 + 0.0004), c0[1], c0[0], 0.0006);
        r.rotation.x = -a;
      }
    });
  }
}

// machine-gun ammo box, built inside the mag group (coordinates relative to the group = the top of the box at the receiver):
// a rounded tin with rims, a carry handle on the outside and stamped side ribs. o: { body, trim, w, h, d, x }
export function ammoBox(M, { body, trim, w = 0.075, h = 0.13, d = 0.12, x = -0.02, rib }) {
  M.box(body, w, h, d, x, -h / 2, 0, 0.006);
  M.box(trim, w + 0.004, 0.012, d + 0.004, x, -0.006, 0, 0.003);
  M.box(trim, w + 0.004, 0.012, d + 0.004, x, -h + 0.006, 0, 0.003);
  M.box(trim, 0.01, 0.018, 0.05, x - w / 2 - 0.004, -h * 0.35, 0, 0.004);
  M.fine(() => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) M.box(rib || trim, 0.002, h * 0.62, 0.005, x + s * (w / 2 + 0.0004), -h / 2, -d * 0.3 + i * d * 0.3, 0.0006);
    M.box(trim, 0.03, 0.01, 0.006, x, -h * 0.2, d / 2 + 0.002, 0.002);       // latch
  });
}

// linked rounds climbing from the box to the feed tray (group `belt`, hidden while the belt is being laid in a reload)
export function belt(K, P, x, y, z, n = 6) {
  const B = K.group(x, y, z), cnt = K.hq ? n : 4;
  for (let i = 0; i < cnt; i++) {
    B.cylinder(P.brass, 0.0058, 0.0058, 0.034, 0.004 * i, i * 0.0145, 0, 'x', 8);
    B.box(P.black, 0.036, 0.006, 0.012, 0.004 * i + 0.004, i * 0.0145 - 0.0085, 0.0, 0.001);
    B.fine(() => B.cylinder(P.edge, 0.0042, 0.0042, 0.012, 0.004 * i + 0.022, i * 0.0145, 0, 'x', 8));
  }
  B.obj.rotation.z = -0.25;
  return B;
}
