// Helpers shared by the grenade modules (guns/hegrenade.js ... incgrenade.js). Metric kit (makeKit(g, { hq }), 1 unit = 1 m),
// the whole grenade lives in ONE sub-group `N = K.group(0, 0, 0)` (userData.nade: the view model tosses it on the draw),
// its centre is the rotation centre of that toss, the body stands along +Y. Every helper only uses cached shapes in the
// cheap model (third person, thrown grenades, dropped ones), see GUN_STYLE.md section 8.
import * as THREE from 'three';

// flat strip bent through the points [x, y] (in the X / Y plane); w across Z, t thick: the safety lever (spoon) hugging
// the body. One box per segment.
export function strip(K, surface, pts, w, t) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    const m = K.box(surface, t, len + t * 0.7, w, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0);
    m.rotation.z = Math.atan2(-dx, dy);
  }
}

// the pull pin through the fuze (pointing out to -X) with its ring: its own group, so the view model can hide it
// (userData.pin) when the grenade is primed. (x, y) = where the pin enters the fuze.
export function pin(K, P, x, y, { len = 0.03, ring = 0.011 } = {}) {
  const A = K.group(x, y, 0);
  A.cylinder(P.steel, 0.0017, 0.0017, len, -len / 2 + 0.008, 0, 0, 'x', 8);
  A.torus(P.steel, ring, 0.0016, -len + 0.008 - ring + 0.002, 0, 0, 8, 18);
  if (K.hq) A.obj.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // first-person only: freed with the view model
  return A.obj;
}

// fuze: a steel body with a darker cap, from y0 up
export function fuze(K, P, y0, { r = 0.0118, h = 0.026, cap = 0.0135, capH = 0.006 } = {}) {
  K.cylinder(P.steel, r, r, h, 0, y0 + h / 2, 0, 'y', 20);
  K.cylinder(P.edge, cap, cap, capH, 0, y0 + h + capH / 2, 0, 'y', 20);
  K.fine(() => {
    for (const dy of [0.28, 0.52]) K.cylinder(P.edge, r * 1.08, r * 1.08, 0.0018, 0, y0 + h * dy, 0, 'y', 20);   // knurled collar rings
  });
}

// a ring of `n` radial marks on a cylinder of radius r at height y (slots / vents): w tangential, h tall, depth radial
export function ringOfBoxes(K, surface, n, r, y, w, h, depth = 0.0016, phase = 0) {
  for (let i = 0; i < n; i++) {
    const a = phase + i / n * Math.PI * 2;
    K.box(surface, depth, h, w, Math.cos(a) * (r + depth * 0.2), y, Math.sin(a) * (r + depth * 0.2), 0).rotation.y = -a;
  }
}
export function ringOfDiscs(K, surface, n, r, y, rd, depth = 0.003, phase = 0) {
  for (let i = 0; i < n; i++) {
    const a = phase + i / n * Math.PI * 2;
    K.cylinder(surface, rd, rd, depth, Math.cos(a) * (r + depth * 0.25), y, Math.sin(a) * (r + depth * 0.25), 'x', 10).rotation.y = -a;
  }
}

// lathe (surface of revolution) from [radius, y] points: a bottle. One cached geometry in the cheap model; the
// first-person copy is flagged `merged` so the view model frees it with the others.
export function lathe(K, surface, key, pts, x = 0, y = 0, z = 0) {
  const seg = K.hq ? 28 : 8;
  const geo = K.geo(`lathe:${key}:${seg}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    if (K.hq) g.userData.merged = true;
    return g;
  });
  return K.mesh(geo, surface, x, y, z);
}
