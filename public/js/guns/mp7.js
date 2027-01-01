// MP7 (HK MP7A1): drawn over the measured side view of the real one, 0.42 m long with the stock pushed in. The slab
// receiver with its stepped rear cover and sloping shoulders, the black toothed rail with both folding sights standing up,
// the ribbed side rails, the flat nose plate with its lip, the slotted flash hider, the fore grip folded down, the stubbled
// pistol grip with the long magazine through it and the slim butt close behind the receiver.
//
// userData contract: bolt = the T-handle on top of the rear end (the draw / empty reload pull it straight back, it cycles
// with every shot), mag = the stick mag (origin = its top centre; it slides out down the grip), fore = the front of the
// folded-down fore grip (support hand), grip = right-hand block, muzzle = tip of the flash hider, eject = right side.
// forePost = [y, z, rake] of the fore grip's upper end: the left hand goes round it (arms.js).
import * as THREE from 'three';
import { makeKit, boxUV } from './geom.js';
import { mat } from './materials.js';

// the inspect (CS2's): the support hand lets go, the gun turned to show its left side, then rolled over, muzzle up, to show the right one; the other hand takes hold again up there
const inspect = { dur: 6.35, up: 0.35, back: 0.3, left: [[0, 0], [0.26, 1], [5.1, 1], [5.48, 0]], hand: [
  [0, { at: [0.196, -0.205, -0.44], m: [0, 0.03, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [0.2, { at: [0.226, -0.192, -0.46], m: [-0.05, 0.05, -0.98], u: [0, 1, 0], e: [0.5, -0.6, 0.55] }],
  [0.36, { at: [0.262, -0.17, -0.48], m: [-0.16, 0.07, -0.97], u: [0.02, 1, 0], e: [0.5, -0.6, 0.55] }],
  [0.5, { at: [0.286, -0.145, -0.505], m: [-0.35, 0.12, -0.92], u: [0.09, 0.99, 0], e: [0.52, -0.58, 0.53] }],
  [0.62, { at: [0.292, -0.122, -0.53], m: [-0.54, 0.2, -0.81], u: [0.18, 0.97, 0], e: [0.55, -0.55, 0.5] }],
  [0.8, { at: [0.283, -0.103, -0.555], m: [-0.79, 0.28, -0.54], u: [0.27, 0.95, 0], e: [0.55, -0.55, 0.5] }],
  [0.95, { at: [0.278, -0.1, -0.56], m: [-0.89, 0.22, -0.38], u: [0.23, 0.96, 0], e: [0.58, -0.52, 0.5] }],
  [1.12, { at: [0.277, -0.104, -0.565], m: [-0.945, 0.15, -0.28], u: [0.18, 0.98, 0], e: [0.6, -0.5, 0.5] }],
  [1.5, { at: [0.278, -0.121, -0.56], m: [-0.96, 0.12, -0.24], u: [0.15, 1, 0], e: [0.6, -0.5, 0.5] }],
  [2.6, { at: [0.278, -0.121, -0.56], m: [-0.96, 0.12, -0.24], u: [0.15, 1, 0], e: [0.6, -0.5, 0.5] }],
  [3.5, { at: [0.264, -0.113, -0.56], m: [-0.97, 0.06, -0.24], u: [0.1, 1, 0], e: [0.6, -0.5, 0.5] }],
  [4.2, { at: [0.24, -0.126, -0.56], m: [-0.97, 0.03, -0.24], u: [0, 1, 0.1], e: [0.6, -0.5, 0.5] }],
  [4.35, { at: [0.254, -0.126, -0.56], m: [-0.88, 0.08, -0.44], u: [-0.05, 0.95, 0.3], e: [0.6, -0.5, 0.5] }],
  [4.48, { at: [0.278, -0.132, -0.56], m: [-0.72, 0.21, -0.66], u: [-0.15, 0.8, 0.6], e: [0.55, -0.55, 0.5] }],
  [4.58, { at: [0.297, -0.116, -0.56], m: [-0.54, 0.35, -0.77], u: [-0.35, 0.45, 0.8], e: [0.55, -0.55, 0.5] }],
  [4.68, { at: [0.301, -0.108, -0.55], m: [-0.42, 0.64, -0.64], u: [-0.75, 0, 0.65], e: [0.5, -0.55, 0.55] }],
  [4.78, { at: [0.305, -0.091, -0.54], m: [-0.14, 0.85, -0.5], u: [-0.92, -0.05, 0.4], e: [0.5, -0.55, 0.55] }],
  [4.88, { at: [0.305, -0.075, -0.54], m: [-0.07, 0.92, -0.36], u: [-0.97, -0.02, 0.22], e: [0.5, -0.6, 0.5] }],
  [5.1, { at: [0.305, -0.065, -0.54], m: [-0.05, 0.95, -0.28], u: [-0.98, -0.03, 0.18], e: [0.5, -0.6, 0.5] }],
  [5.33, { at: [0.313, -0.084, -0.53], m: [0, 0.88, -0.47], u: [-0.94, 0.12, 0.32], e: [0.5, -0.6, 0.5] }],
  [5.43, { at: [0.32, -0.112, -0.52], m: [0.1, 0.76, -0.64], u: [-0.8, 0.35, 0.5], e: [0.5, -0.6, 0.5] }],
  [5.53, { at: [0.317, -0.142, -0.5], m: [0.14, 0.64, -0.75], u: [-0.35, 0.68, 0.65], e: [0.5, -0.6, 0.55] }],
  [5.68, { at: [0.304, -0.182, -0.48], m: [0.32, 0.6, -0.75], u: [-0.08, 0.82, 0.57], e: [0.45, -0.65, 0.55] }],
  [5.78, { at: [0.296, -0.191, -0.48], m: [0.3, 0.56, -0.78], u: [-0.05, 0.83, 0.55], e: [0.45, -0.65, 0.55] }],
  [5.88, { at: [0.252, -0.197, -0.46], m: [0.14, 0.4, -0.9], u: [0, 0.9, 0.4], e: [0.45, -0.65, 0.55] }],
  [5.98, { at: [0.223, -0.222, -0.45], m: [0.02, 0.18, -0.98], u: [0, 0.95, 0.2], e: [0.45, -0.65, 0.55] }],
  [6.08, { at: [0.203, -0.232, -0.44], m: [-0.02, 0.06, -1], u: [0, 1, 0.05], e: [0.45, -0.65, 0.55] }],
  [6.2, { at: [0.2, -0.222, -0.44], m: [0, 0.04, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
  [6.35, { at: [0.196, -0.213, -0.44], m: [0, 0.03, -1], u: [0, 1, 0], e: [0.45, -0.65, 0.55] }],
] };
export const view = { pos: [0.19, -0.19, -0.53], inspect };
export const dims = { overall: 0.42, barrel: 0.18 };

const BORE = 12;   // everything below is in millimetres with the bore at y = 0; the grip's centre comes to the usual y = -0.065

// a corner polygon with rounded corners: [z, y, radius]. A convex corner tighter than the bevel stays sharp (the bevel rounds it)
function soft(pts, bevel = 0, seg = 4, hole = false) {
  const n = pts.length, out = []; let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = p[2] || 0;
    let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const convex = ((ay * bx - ax * by) * area > 0) !== hole, half = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))) / 2;
    if (!r || half > 1.5 || (convex && r <= bevel * 1.1)) { out.push([p[0], p[1]]); continue; }
    const t = Math.min(r / Math.tan(half), la * 0.48, lb * 0.48), R = t * Math.tan(half);
    const mx = ax + bx, my = ay + by, ml = Math.hypot(mx, my), d = R / Math.sin(half), cx = p[0] + mx / ml * d, cy = p[1] + my / ml * d;
    let a0 = Math.atan2(p[1] + ay * t - cy, p[0] + ax * t - cx), da = Math.atan2(p[1] + by * t - cy, p[0] + bx * t - cx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const m = Math.max(1, Math.round(seg * Math.min(1.5, Math.abs(da))));
    for (let j = 0; j <= m; j++) out.push([+(cx + Math.cos(a0 + da * j / m) * R).toFixed(2), +(cy + Math.sin(a0 + da * j / m) * R).toFixed(2)]);
  }
  return area < 0 ? out.reverse() : out;   // (counter-clockwise: the extrusion turns the holes the right way only then)
}

// smooth surfaces without the coarse grain of the shared paint (first person); the cheap model takes the plain colour
const SMOOTH = new Map();
function smooth(hq, color, roughness, metalness) {
  if (!hq) return mat(color);
  const key = color + roughness + metalness;
  if (!SMOOTH.has(key)) SMOOTH.set(key, Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness }), { userData: { surf: roughness > 0.8 ? 'inset' : 'paint' } }));   // (surf: skins.js, which parts take a finish)
  return SMOOTH.get(key);
}

// a bar along the gun: half = the right half of its cross-section, [x, y] from the top down (mirrored to the left), from
// z0 to z1; lean = how far the front end moves back per millimetre of height
function bar(K, mat, half, z0, z1, bevel = 1.2, lean = 0) {
  const bv = K.hq ? bevel : 0, pts = [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
  const geo = K.geo(`bar${half.join(';')}|${z0},${z1},${bv},${lean}`, () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: z1 - z0 - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: bv < 1 ? 1 : 2, steps: 1, curveSegments: 1 });
    g.translate(0, 0, z0 + bv);
    const p = g.attributes.position;
    if (lean) for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + lean * p.getY(i) * (z1 - p.getZ(i)) / (z1 - z0));
    g.computeVertexNormals();
    return boxUV(g.scale(K.k, K.k, K.k));
  });
  return K.add(new THREE.Mesh(geo, mat), ...K.p(0, 0, 0));
}

// cross-sections: the upper with its sloping shoulders, the rear cover one step wider, the lower, the handguard
const UPPER = [[12, 45.5], [17.8, 34], [19.4, 20], [19.4, 8]];
const COVER = [[13.4, 46.2], [20.2, 34.5], [22.4, 20.5], [22.4, 4]];
const LOWER = [[21.9, 22], [21.9, -21], [18, -27]];
const HANDGUARD = [[21.2, 21.4], [21.2, -9], [15.5, -19.5]];
const TOOTH = [[8.2, 51.8], [10.6, 49.4], [10.6, 47.6], [8.6, 45.6]];
// side outlines
const REAR = [[58, 45.8], [74, 45.8, 5], [87, 30, 7], [108, 24, 3], [108, 0], [58, 0]];
const LUG = [[79, 18], [79, 27, 3], [87, 41, 3], [96, 41, 3], [101, 30, 3], [101, 18]];
const NOSE = [[-201, 46], [-207, 45, 3], [-219, 40, 5], [-229, 20, 14], [-230, -12, 6], [-237.5, -34, 3], [-229, -37, 3], [-221, -20.5, 8], [-201, -20.5]];
const GRIP = [[24, -25], [19, -36, 7], [17.5, -54, 20], [22, -92, 30], [27, -124, 6.5], [-28, -128, 6.5], [-25.5, -96, 14], [-26, -66, 8], [-29, -56, 4], [-27, -46, 6], [-26, -25]];
const GUARD = [[-22, -17], [-25, -55, 7], [-68, -55, 6], [-80, -44, 6], [-88, -17]];
const GUARD_HOLE = [[-29, -20.5, 3], [-30.5, -50.5, 5], [-66.5, -50.5, 4], [-75.5, -42, 4], [-81.5, -20.5, 3]];
const TRIGGER = [[-43, -17], [-46, -30, 10], [-56, -43, 5], [-60, -44.5], [-61, -41.5], [-54, -30, 12], [-53, -17]];
const FOREGRIP = [[-191, -21, 3], [-190, -44], [-180.5, -134, 4], [-147.5, -130.5, 4], [-152, -97, 1], [-147, -93.5, 2], [-153, -21, 3]];
const BUTT = [[107, 28.5, 3], [120, 29, 8], [130, 22, 8], [133.5, -14, 40], [135, -82, 6], [125, -86.5, 7], [112, -78, 6], [108.5, -40, 6], [107, -20]];
const WEDGE = [[92, -24], [92, -29, 4], [111, -80, 4], [120, -78], [116, -24]];
const FRONT_BASE = [[-137, 46], [-137, 57, 2], [-151, 60, 2], [-156, 67, 2], [-181, 67, 3], [-192, 55, 2], [-191, 46]];
const REAR_BASE = [[82, 46], [82, 57, 2.5], [50, 59.5, 2], [42, 61, 2], [36.5, 55, 2], [36.5, 46]];
const MAG = [[15, -33], [16.5, -70], [21, -124], [17.5, -170, 70], [7, -221], [-35.5, -221], [-25.5, -170, 70], [-22, -124], [-23, -70], [-22, -33]];
const FLOOR = [[10, -218], [9, -226, 2], [-39, -226, 2], [-38.5, -218]];

// white and red selector pictograms and the lettering on the left side (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#a9aba6'; ctx.fillRect(36, 8, 28, 20);
    ctx.fillStyle = '#93322b'; ctx.fillRect(40, 40, 28, 12);
    for (let i = 0; i < 3; i++) ctx.fillRect(4 + i * 24, 62, 19, 12);
    ctx.fillStyle = '#b9bcb8'; ctx.font = '13px monospace';
    ctx.fillText('MP7', 176, 22); ctx.fillText('4.6x30', 168, 40);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.076, 0.038), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.45, depthWrite: false }), -22.7, -16.5, 28);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE, 0] });
  const shell = smooth(hq, '#313335', 0.6, 0.12), panel = smooth(hq, '#393b3d', 0.56, 0.15), black = smooth(hq, '#222426', 0.58, 0.2), metal = smooth(hq, '#2e3033', 0.42, 0.55);
  const edge = smooth(hq, '#484a4d', 0.42, 0.6), inset = smooth(hq, '#0e0f10', 0.85, 0), rubber = smooth(hq, '#1d1e20', 0.88, 0);
  const seg = hq ? 5 : 2, S = [-1, 1];
  // side profile from a corner polygon, its bevel cut out of the outline
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });
  const screw = (x, y, z, r) => { K.cylinder(edge, r, r, 1.8, x, y, z, 'x', 18); K.cylinder(inset, r * 0.52, r * 0.52, 2.2, x, y, z, 'x', 6); };

  // receiver: upper, stepped rear cover, lower, handguard, rear end with its two lugs, nose plate
  bar(K, shell, UPPER, -206, 70, 1.4);
  bar(K, shell, COVER, -40, 72, 1.6, 0.34);
  bar(K, shell, LOWER, -42, 108, 2.2);
  bar(K, shell, HANDGUARD, -206, -38, 2);
  plate(K, shell, REAR, 36, 0, 3);
  K.fine(() => { for (const s of S) plate(K, metal, LUG, 4, s * 17.5, 1.2); });
  plate(K, panel, NOSE, 40, 0, 4);

  // top rail with its teeth, folding sights standing up
  bar(K, black, [[6.4, 49], [6.4, 47], [9.6, 46.4], [9.6, 44]], -196, 80, 0.4);
  if (hq) for (let i = 0; i < 27; i++) bar(K, black, TOOTH, -194 + i * 10.1, -188.6 + i * 10.1, 0);
  else bar(K, black, TOOTH, -136, 36, 0);
  plate(K, metal, FRONT_BASE, 23, 0, 1.8);
  plate(K, metal, REAR_BASE, 23, 0, 1.8);
  for (const s of S) K.box(black, 3.4, 31, 7, s * 5.6, 79.5, -176, 1.2);
  K.box(black, 9, 10, 6, 0, 69, -176, 1);
  K.cylinder(edge, 1.1, 1.4, 16, 0, 80, -176, 'y', 10);
  K.box(black, 9, 17, 5, 0, 67, 58, 1.4);
  if (hq) K.torus(black, 6.2, 2, 0, 81.5, 58, 8, 26); else K.box(black, 15, 13, 4, 0, 81, 58);
  K.fine(() => {
    K.box(black, 5, 5, 4.4, 0, 74.5, 58, 1);
    K.torus(edge, 3.4, 1, 0, 81.5, 58.6, 6, 16);
    K.box(metal, 13, 8, 12, 0, 60, 58, 1.4); K.box(metal, 15, 5, 12, 0, 66, -176, 1.4);
    for (const s of S) {
      K.cylinder(edge, 4.2, 4.2, 3, s * 12.2, 60, -177, 'x', 18); K.cylinder(inset, 2, 2, 3.6, s * 12.2, 60, -177, 'x', 6);
      K.cylinder(edge, 4.2, 4.2, 3, s * 12.2, 53.5, 70, 'x', 18); K.cylinder(inset, 2, 2, 3.6, s * 12.2, 53.5, 70, 'x', 6);
      K.box(inset, 0.8, 1.2, 40, s * 11.6, 50.5, -164, 0); K.box(inset, 0.8, 1.2, 36, s * 11.6, 50, 58, 0);
    }
  });

  // side rails with seven ribs between two screwed end blocks
  for (const s of S) {
    K.box(black, 3, 17, 103, s * 22, 2, -145.5, 1);
    if (hq) {
      for (let i = 0; i < 7; i++) { const z = -173.5 + i * 10.2; K.profile(panel, [[z - 3.2, -9.7], [z + 3.2, -9.7], [z + 3.2, 13.7], [z - 3.2, 13.7]], 5.4, s * 24, 1.5, [], { exact: true }); }
      for (const z of [-189.5, -100]) { K.box(panel, 5.4, 23.5, 15, s * 24, 2, z, 2.2); screw(s * 26.9, 2.5, z, 5); }
    } else K.box(panel, 5, 23, 104, s * 23.4, 2, -145.5, 0);
  }

  // surface work on the receiver
  K.fine(() => {
    const tilt = Math.atan2(6.4, 11.5);
    for (const s of S) {
      for (const [z, l] of [[-139, 20], [-172, 16]]) K.box(inset, 1.4, 5.2, l, s * 15.2, 40, z, 0).rotation.z = s * tilt;   // cooling slots in the shoulder
      for (const [z, l] of [[-139, 24], [-172, 20]]) K.box(panel, 1, 7.6, l, s * 14.9, 40, z, 0.4).rotation.z = s * tilt;
      K.box(inset, 1.2, 2.6, 30, s * 19.2, 25.2, -158, 0);
      K.box(inset, 0.8, 1, 164, s * 21, 21.6, -122, 0);                                                    // seam between upper and handguard
      K.box(panel, 1.4, 2, 150, s * 18.3, 30.5, -120, 0.6);
      K.box(inset, 0.8, 1, 148, s * 22.1, -20, 33, 0);
      K.box(edge, 0.7, 25, 0.7, s * 22.2, 4, -40.6, 0);
      K.box(panel, 1.6, 5, 46, s * 21.4, 12.5, -66, 0.8); K.box(inset, 0.6, 0.9, 46, s * 21.9, 9, -66, 0);
      for (const [y, z, r] of [[-16, 96, 4.6], [16, 52, 2.6], [30, 91, 4.2], [-16, -31, 2.4], [-3, 36, 1.6]]) screw(s * (y === 30 ? 19.6 : 22), y, z, r);
      for (const z of [55, 12]) { K.cylinder(inset, 4, 4, 1, s * 22.2, 17, z, 'x', 14); K.box(shell, 1.4, 5, 9, s * 22.2, 14.6, z, 0.4); }   // the two half-moon recesses
      // selector: a disc with its lever
      K.cylinder(metal, 6, 6, 3.4, s * 23, -10, -25, 'x', 22); K.cylinder(edge, 2.4, 2.4, 4.2, s * 23, -10, -25, 'x', 10);
      const lv = K.box(metal, 3, 4.6, 17, s * 24.4, -7.2, -16.5, 1.3); lv.rotation.x = 0.32;
      K.box(metal, 3.4, 11, 7, s * 22.6, 2, 37, 1.3);                                                      // bolt catch
      K.box(inset, 0.8, 9, 52, s * 22.1, 3.6, 5, 0); K.box(panel, 1.2, 7, 49, s * 22, 3.6, 5, 0.4);
      K.box(metal, 2.4, 3, 15, s * 18.6, -13, -78, 0.8);
    }
    // ejection port with the bolt behind it (right), a brass deflector
    K.box(inset, 1.6, 13, 50, 18.6, 27.5, -68, 0); K.box(edge, 1.8, 7.5, 44, 18.8, 27, -67, 0.6); K.box(panel, 3, 15, 4, 20.4, 27, -41.5, 1);
    marking(K);
  });

  // nose: the hole over the barrel, barrel, collar and the slotted flash hider
  K.cylinder(black, 13, 13, 3, 0, 0, -230.5, 'z', 26);
  K.cylinder(metal, 8, 8, 24, 0, 0, -240, 'z', 20);
  K.cylinder(black, 10.8, 10.2, 41, 0, 0, -270, 'z', 26);
  K.cylinder(inset, 6, 6, 1.2, 0, 0, -290.4, 'z', 18);
  K.fine(() => {
    K.cylinder(inset, 4, 4, 2, 0, 26, -225.6, 'z', 14).rotation.x += 0.46; K.torus(edge, 4.4, 0.9, 0, 26, -225.9, 5, 16).rotation.x = 0.46;
    K.torus(metal, 8.3, 1.9, 0, 0, -290, 8, 24);
    K.cylinder(edge, 11.6, 11.6, 3, 0, 0, -249, 'z', 26); K.cylinder(edge, 11.3, 11.3, 1.6, 0, 0, -255, 'z', 26);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; K.box(inset, 2.4, 4.2, 25, Math.cos(a) * 9.6, Math.sin(a) * 9.6, -272, 0).rotation.z = a; }
  });

  // pistol grip with its stubble, trigger guard, trigger
  plate(K, shell, GRIP, 33, 0, 5);
  plate(K, shell, GUARD, 10, 0, 1.8, [GUARD_HOLE]);
  plate(K, metal, TRIGGER, 7, 0, 1.6);
  K.fine(() => {
    for (const s of S) {
      for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) {
        const y = -44 - r * 11.4 - (c % 2) * 3, z = -15 + c * 5.6 + (-y - 40) * 0.05;
        K.box(panel, 1.2, 9, 2.4, s * 16.6, y, z, 0).rotation.x = -0.05;
      }
      K.box(inset, 0.6, 1.1, 44, s * 16.5, -103.5, -1, 0);
      K.cylinder(panel, 8.5, 8.5, 1.2, s * 16.6, -116, -2, 'x', 24); K.cylinder(inset, 5.6, 5.6, 1.6, s * 16.6, -116, -2, 'x', 20); K.cylinder(shell, 4.4, 4.4, 2, s * 16.6, -116, -2, 'x', 18);
    }
    for (let i = 0; i < 8; i++) K.box(inset, 18, 1.4, 1.2, 0, -70 - i * 5.4, -25.4 - (i > 5 ? (i - 5) * 0.4 : 0), 0);   // ribs of the front strap
    for (let i = 0; i < 8; i++) K.box(inset, 18, 1.4, 1.2, 0, -62 - i * 5.4, 18.1 + i * (i > 5 ? 0.72 : 0.66), 0);
  });

  // fore grip, folded down: the round hinge, long grooves, ribs on the lower back
  plate(K, black, [[-196, -16], [-196, -24, 3], [-148, -24, 3], [-148, -16]], 24, 0, 1.5);
  plate(K, shell, FOREGRIP, 29, 0, 4.5);
  K.cylinder(black, 13.5, 13.5, 30.5, 0, -34, -171.5, 'x', 30);
  K.fine(() => {
    for (const s of S) {
      K.cylinder(shell, 10.5, 10.5, 1.4, s * 15.2, -34, -171.5, 'x', 28); K.cylinder(inset, 4.4, 4.4, 1.2, s * 15.8, -34, -171.5, 'x', 18); K.cylinder(edge, 3.4, 3.4, 1.8, s * 15.8, -34, -171.5, 'x', 6);
      for (const [dz, y, l] of [[-7, -88, 62], [0, -84, 54], [7, -76, 38]]) { const b = K.box(inset, 0.8, l, 1.8, s * 14.4, y, -169.5 + dz + (-y - 60) * 0.1, 0); b.rotation.x = -0.09; }
      screw(s * 14.5, -121, -156, 2.4);
    }
    for (let i = 0; i < 6; i++) K.box(black, 24, 2.6, 5, 0, -101 - i * 4.8, -150.2 + i * 0.65, 0.4);
  });

  // stock pushed in: rods, light inner wedge, slim butt with its curved rubber pad
  for (const s of S) K.box(metal, 6, 10, 24, s * 12, 12, 104, 1.5);
  plate(K, metal, WEDGE, 20, 0, 1.6);
  plate(K, shell, BUTT, 33, 0, 4.5);
  const PAD = [[128.5, 18, 4], [131, 18], [136.2, -14, 40], [137.6, -78, 2], [132, -80], [131.5, -14, 40]];
  if (hq) plate(K, rubber, PAD, 27, 0, 1.4);
  K.fine(() => {
    for (const s of S) {
      plate(K, metal, [[104, 6], [104, 25, 3], [112, 25, 3], [118, 12, 3], [112, 4, 3]], 2.4, s * 16.8, 0.8); screw(s * 18.2, 15, 110, 3.6);
      for (const y of [-64, -75]) { K.cylinder(edge, 4.2, 4.2, 1.2, s * 16.5, y, 121, 'x', 18); K.cylinder(inset, 2.8, 2.8, 1.8, s * 16.5, y, 121, 'x', 14); }
      K.box(inset, 0.6, 74, 1.1, s * 16.5, -17, 113, 0).rotation.x = -0.03;
      K.cylinder(edge, 3.6, 3.6, 1.6, s * 10.2, -44, 103, 'x', 16);
    }
    const back = soft(PAD, 1.4, seg).filter(p => p[0] > 130.5 && p[1] > -78 || p[1] === -78);                       // grooves on the pad's curved back
    const zAt = (y) => { let z = 0; for (let i = 1; i < back.length; i++) { const [a, b] = [back[i - 1], back[i]]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) z = Math.max(z, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } return z; };
    for (let i = 0; i < 12; i++) { const y = 12 - i * 7.4; K.box(inset, 23.4, 1.9, 0.6, 0, y, zAt(y) - 0.1, 0); }
  });

  // T-handle on top of the rear end (animated bolt; origin at the handle)
  const B = K.group(0, 38, 105);
  B.box(metal, 37, 8.5, 9, 0, 0, 0, 2.4);
  B.box(metal, 13, 13, 16, 0, -6, -8, 1.6);
  B.fine(() => { for (const s of S) for (let i = 0; i < 4; i++) B.box(inset, 1.2, 8.8, 7, s * (8 + i * 2.8), 0, 1.4, 0); });

  // magazine: through the grip, curving forward a little below it
  const Mg = K.group(0, -33, -3, { abs: true });
  plate(Mg, panel, MAG, 24, 0, 3);
  plate(Mg, black, FLOOR, 28, 0, 1.8);
  Mg.fine(() => {
    for (const s of S) {
      Mg.box(inset, 0.8, 16, 4, s * 12, -137, 4.5, 0);
      for (const [y, z] of [[-162, -4], [-190, -9]]) { Mg.cylinder(inset, 2.6, 2.6, 0.8, s * 12, y, z, 'x', 14); }
      Mg.box(shell, 1, 74, 3, s * 12, -172, -20, 0.4).rotation.x = 0.15;
      Mg.box(shell, 1, 74, 3, s * 12, -172, 10.5, 0.4).rotation.x = 0.15;
    }
    for (let i = 0; i < 3; i++) Mg.box(inset, 28.6, 1, 30, 0, -220.5 - i * 1.8, -14.5, 0);
  });

  const m = (v) => +((v + BORE) * 0.001).toFixed(5), md = Math.hypot(1, 0.05);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, m(0), -0.2915], eject: [0.024, m(27.5), -0.068], fore: [0, m(-70), -0.17],
    ud: { forePost: [m(-42), -0.17, -0.09], grip: { y: m(-77), z: 0, rx: -0.06, w: 0.034, h: 0.1, d: 0.046 }, magHand: [-0.002, -0.128, -0.002], magDir: [0, -1 / md, 0.05 / md] },
  };
}
