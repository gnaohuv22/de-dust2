// Family-local helpers for the rifle / sniper modules (guns/galil.js ... guns/scar20.js), owned by the rifles worker.
// Metric kit (makeKit(g, { hq })): 1 unit = 1 m, -Z forward, origin = the pistol grip (grip centre at y = -0.065,
// z = 0), bore line at y ~ +0.05. Parts are extruded side profiles, rounded boxes and cylinders; the small details sit
// in K.fine so the third-person model stays a few dozen meshes. (m4a4.js and galil.js use the template units of the
// phase-A modules instead, see there.)

import * as THREE from 'three';

// bent rod (bolt / charging handle stems): a Catmull-Rom tube in first person; in the cheap model one shared box from
// the first to the last point (a tube is built per call, the third-person model must only use cached geometry)
export function rod(K, mat, pts, r) {
  if (K.hq) return K.tube(mat, pts, r);
  const a = new THREE.Vector3(...pts[0]), b = new THREE.Vector3(...pts[pts.length - 1]), d = b.clone().sub(a);
  const m = K.box(mat, r * 2, r * 2, d.length() + r, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return m;
}

// grip-local (v back, u up the grip axis) -> gun [z, y]; a = rake in rad (top leans forward, like box.rotation.x = -a)
export function rake(gz, gy, a, v, u) {
  const c = Math.cos(a), s = Math.sin(a);
  return [gz - u * s + v * c, gy + u * c + v * s];
}

// raked pistol grip (side profile with a heel swell and finger bumps in front). Returns the userData.grip block.
// o: { z, y, a, h, d, w, heel, ribs: material for the fine side ribs }
export function grip(K, mat, o = {}) {
  const { z = 0, y = -0.065, a = 0.32, h = 0.1, d = 0.042, w = 0.034, heel = 0.005 } = o;
  const f = d / 2, c = (v, u) => rake(z, y, a, v, u);
  K.profile(mat, [c(-f * 0.92, h / 2), c(f * 0.9, h / 2), c(f + 0.001, h * 0.1), c(f + heel, -h / 2 + 0.014), c(f + heel - 0.004, -h / 2),
    c(-f * 1.04, -h / 2), c(-f - 0.003, -h * 0.22), c(-f + 0.002, -h * 0.04), c(-f - 0.003, h * 0.14)], w, 0, 0.004);
  if (o.ribs) {
    K.fine(() => {
      for (let i = 0; i < 6; i++) {
        const [pz, py] = c(f * 0.1, h * 0.34 - i * h * 0.12);
        for (const s of [-1, 1]) K.box(o.ribs, 0.0016, 0.0042, d * 0.8, s * w / 2, py, pz, 0.0006).rotation.x = -a;
      }
    });
  }
  return { y, z, rx: -a, w, h, d };
}

// trigger guard: a ring in side view (the top bar disappears into the receiver)
export function guard(K, mat, { z0, z1, yTop, yBot, t = 0.0055, w = 0.0085 }) {
  const outer = [[z0, yTop], [z0, yBot + 0.012], [z0 + 0.012, yBot], [z1 - 0.012, yBot], [z1, yBot + 0.012], [z1, yTop]];
  const hole = [[z0 + t, yTop - t], [z0 + t, yBot + t + 0.006], [z0 + t + 0.006, yBot + t], [z1 - t - 0.006, yBot + t], [z1 - t, yBot + t + 0.006], [z1 - t, yTop - t]];
  return K.profile(mat, outer, w, 0, 0.0016, [hole]);
}

export function trigger(K, mat, z, yTop, h = 0.026) {
  const t = K.box(mat, 0.0055, h, 0.0065, 0, yTop - h / 2, z, 0.0014);
  t.rotation.x = 0.4;
  return t;
}

// picatinny rail: a solid bar always, the cross slots only in first person
export function rail(K, P, z0, z1, y, w = 0.021, h = 0.008, x = 0) {
  const len = z1 - z0;
  K.box(P.edge, w, h, len, x, y, (z0 + z1) / 2, 0.0008);
  K.fine(() => {
    const n = Math.floor(len / 0.01);
    for (let i = 0; i < n; i++) K.box(P.inset, w + 0.0006, 0.0018, 0.0045, x, y + h / 2 - 0.0002, z0 + 0.006 + i * (len - 0.012) / Math.max(1, n - 1), 0);
  });
}
// side rail (on the left / right of a handguard): same, turned on its side
export function sideRail(K, P, z0, z1, y, x, w = 0.021, h = 0.007) {
  const len = z1 - z0, s = Math.sign(x);
  K.box(P.edge, h, w, len, x, y, (z0 + z1) / 2, 0.0008);
  K.fine(() => {
    const n = Math.floor(len / 0.01);
    for (let i = 0; i < n; i++) K.box(P.inset, 0.0018, w + 0.0006, 0.0045, x + s * (h / 2 - 0.0002), y, z0 + 0.006 + i * (len - 0.012) / Math.max(1, n - 1), 0);
  });
}

// a box magazine in its own group (coordinates relative to the group = the top centre of the mag).
// o: { h (length), w (across), d (front-back at the top), dEnd (at the bottom), a (rake, bottom goes back),
//      bend (bottom shifts by this along z: negative = forward / banana), body, plate, rib, plateH }
export function magazine(M, o) {
  const { h, w, d, dEnd = d, a = 0.1, bend = 0, body, plate, rib } = o;
  const ca = Math.cos(a), sa = Math.sin(a);
  const at = (s, v) => {
    const t = s / h, dd = d + (dEnd - d) * t;
    return [s * sa + bend * t * t + v * dd / 2 * ca, -s * ca + v * dd / 2 * sa];
  };
  const S = bend ? [0, 0.25, 0.5, 0.75, 1] : [0, 1];
  const front = S.map(t => at(t * h, -1)), rear = S.map(t => at(t * h, 1)).reverse();
  M.profile(body, [...front, ...rear], w, 0, 0.0024);
  // the floor plate follows the slope of the bottom
  const pf = at(h, -1), pr = at(h, 1), ang = Math.atan2(pr[1] - pf[1], pr[0] - pf[0]);
  const pb = at(h, 0), pd = dEnd + 0.008, ph = o.plateH ?? 0.008;
  const pl = M.box(plate, w + 0.004, ph, pd, 0, pb[1] - ph * 0.4 * Math.cos(ang), pb[0] + ph * 0.4 * Math.sin(ang), 0.0016);
  pl.rotation.x = -ang;
  if (rib) {
    M.fine(() => {
      for (const s of [-1, 1]) {
        const pts = [0.08, 0.3, 0.55, 0.8].map(t => at(t * h, -0.35));
        const back = [0.8, 0.55, 0.3, 0.08].map(t => at(t * h, 0.25));
        M.profile(rib, [...pts, ...back], 0.0018, s * (w / 2 + 0.0006), 0.0006);
      }
    });
  }
  return { at };
}

// telescopic sight lying along the bore at height y, centred at z, overall length L. o: { r (tube), rObj (objective
// housing), rEye (eyepiece), mounts: [z, ...] (ring centres), base: y of the rail / receiver top the mounts stand on,
// body, ring, glass, coat, turret (true = elevation + windage caps) }
export function scope(K, P, o) {
  const { y, z, L, r, rObj, rEye, mounts = [], base, turret = true } = o;
  const body = o.body || P.graphite, ring = o.ring || P.edge;
  const glass = o.glass || P.lens('#205c5a', '#0d2828'), coat = o.coat || glass;
  const z0 = z - L / 2, at = (t) => z0 + t * L, mid = (a, b) => (at(a) + at(b)) / 2, len = (a, b) => (b - a) * L;
  K.cylinder(body, rObj, rObj, len(0, 0.13), 0, y, mid(0, 0.13), 'z', 32);             // objective housing
  K.cylinder(body, r, rObj, len(0.13, 0.3), 0, y, mid(0.13, 0.3), 'z', 32);            // bell (rear end = r)
  K.cylinder(body, r, r, len(0.3, 0.78), 0, y, mid(0.3, 0.78), 'z', 28);               // main tube
  K.cylinder(body, rEye, r, len(0.78, 0.86), 0, y, mid(0.78, 0.86), 'z', 28);          // eyepiece taper
  K.cylinder(body, rEye, rEye, len(0.86, 1), 0, y, mid(0.86, 1), 'z', 32);             // eyepiece
  K.cylinder(ring, rObj * 1.04, rObj * 1.04, 0.006, 0, y, z0 + 0.003, 'z', 32);        // objective rim
  K.cylinder(P.inset, rObj * 0.9, rObj * 0.9, 0.003, 0, y, z0 - 0.0005, 'z', 32);
  K.cylinder(glass, rObj * 0.78, rObj * 0.78, 0.002, 0, y, z0 - 0.0015, 'z', 32);
  K.cylinder(ring, rEye * 1.04, rEye * 1.04, 0.006, 0, y, at(1) - 0.003, 'z', 32);     // eyepiece rim
  K.fine(() => {
    K.cylinder(P.inset, rEye * 0.88, rEye * 0.88, 0.003, 0, y, at(1) + 0.0005, 'z', 32);
    K.cylinder(coat, rEye * 0.74, rEye * 0.74, 0.002, 0, y, at(1) + 0.0015, 'z', 32);
    for (const t of [0.9, 0.95]) K.cylinder(ring, rEye * 1.03, rEye * 1.03, 0.003, 0, y, at(t), 'z', 32);   // diopter ring grip
  });
  if (turret) {
    const tz = at(0.55), th = r * 0.85;
    K.cylinder(body, r * 0.95, r * 0.95, r * 0.8, 0, y + r * 0.55, tz, 'y', 24);         // turret saddle
    K.cylinder(ring, r * 0.62, r * 0.62, th, 0, y + r + th / 2, tz, 'y', 24);            // elevation cap
    K.cylinder(ring, r * 0.62, r * 0.62, th, r + th / 2, y, tz, 'x', 24);                // windage cap
    K.fine(() => {
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        K.box(P.inset, 0.0012, th * 0.8, 0.0016, Math.cos(a) * r * 0.62, y + r + th / 2, tz + Math.sin(a) * r * 0.62, 0).rotation.y = -a;
      }
      K.cylinder(P.inset, r * 0.2, r * 0.2, 0.0015, 0, y + r + th + 0.0004, tz, 'y', 12);
    });
  }
  for (const mz of mounts) {
    K.cylinder(ring, r * 1.18, r * 1.18, 0.014, 0, y, mz, 'z', 28);                     // ring
    const h = y - r - base;
    if (h > 0.002) K.box(ring, r * 1.4, h + 0.004, 0.014, 0, base + h / 2, mz, 0.0015);   // ring base on the rail
    K.fine(() => { for (const s of [-1, 1]) K.cylinder(P.inset, 0.0022, 0.0022, 0.004, s * r * 0.75, y - r * 0.85, mz, 'x', 10); });
  }
}

// muzzle brake / flash hider: a cylinder with slots. kind: 'brake' (side ports) or 'cage' (birdcage prongs)
export function muzzleDevice(K, P, { y, z0, len, r, mat, kind = 'brake', ports = 2 }) {
  const m = mat || P.black;
  K.cylinder(m, r, r, len, 0, y, z0 - len / 2, 'z', 24);
  K.cylinder(P.inset, r * 0.45, r * 0.45, 0.002, 0, y, z0 - len - 0.0006, 'z', 16);
  K.fine(() => {
    if (kind === 'brake') {
      for (let i = 0; i < ports; i++) for (const s of [-1, 1]) K.box(P.inset, 0.003, r * 1.1, len / (ports * 2 + 1), s * r * 0.9, y, z0 - len * (2 * i + 1.5) / (ports * 2 + 1), 0);
    } else {
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.3 + i * 0.35);
        K.box(P.inset, 0.003, 0.003, len * 0.55, Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, z0 - len * 0.62, 0).rotation.z = a;
      }
    }
  });
}
