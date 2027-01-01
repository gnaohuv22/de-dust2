// UMP-45 (HK UMP45): drawn over the measured side view of the real one, 0.69 m long with the stock unfolded. The angular
// receiver built up in steps (cocking tunnel, upper with the toothed rail, wide body, trigger housing), the ring front sight
// on its curved tower, the wedge-shaped rear sight housing, ribbed side rails, the ringed vertical fore grip, the raked well
// with the long straight .45 magazine and the skeleton stock with one round and one triangular opening.
//
// userData contract: bolt = the charging handle on the LEFT of the cocking tunnel (side draw, it cycles with every shot),
// mag = the straight .45 magazine (origin = its top centre; it slides out along its rake, down and forward), fore = the
// front of the vertical fore grip, grip = right-hand block, muzzle = front of the barrel, eject = the port on the right.
// forePost = [y, z, rake] of the fore grip's upper end: the left hand goes round it (arms.js).
import * as THREE from 'three';
import { makeKit, boxUV } from './geom.js';
import { mat } from './materials.js';

// the inspect (CS2's): turned to show its left side, a long look, swung over to show the right one, then up from below into the aim. Keys: SPIN in twirl.js
const inspect = { dur: 6.2, up: 0.3, back: 0.3, hand: [
  [0, { at: [0.19, -0.2, -0.43], m: [-0.2, 0, -1], u: [0.2, 1, 0], e: [0.45, -0.6, 0.65] }],
  [0.25, { at: [0.19, -0.23, -0.44], m: [-0.33, 0, -0.95], u: [0.35, 0.93, -0.05], e: [0.5, -0.6, 0.6] }],
  [0.45, { at: [0.18, -0.195, -0.46], m: [-0.6, 0.12, -0.8], u: [0.39, 0.91, -0.15], e: [0.65, -0.5, 0.55] }],
  [0.65, { at: [0.148, -0.17, -0.475], m: [-0.88, 0.18, -0.44], u: [0.37, 0.87, -0.35], e: [0.75, -0.4, 0.5] }],
  [0.95, { at: [0.128, -0.185, -0.475], m: [-0.95, 0.13, -0.28], u: [0.27, 0.83, -0.5], e: [0.8, -0.35, 0.5] }],
  [1.85, { at: [0.122, -0.193, -0.475], m: [-0.96, 0.09, -0.26], u: [0.25, 0.83, -0.5], e: [0.8, -0.35, 0.5] }],
  [2.95, { at: [0.115, -0.197, -0.47], m: [-0.955, 0.09, -0.28], u: [0.25, 0.83, -0.48], e: [0.8, -0.35, 0.5] }],
  [3.15, { at: [0.105, -0.22, -0.47], m: [-0.89, 0.08, -0.43], u: [0.22, 0.93, -0.3], e: [0.7, -0.45, 0.5] }],
  [3.3, { at: [0.08, -0.26, -0.46], m: [-0.75, -0.05, -0.68], u: [0.15, 0.95, -0.3], e: [0.6, -0.55, 0.5] }],
  [3.45, { at: [0.06, -0.25, -0.45], m: [-0.42, -0.15, -0.9], u: [-0.08, 0.97, -0.15], e: [0.5, -0.6, 0.6] }],
  [3.6, { at: [0.072, -0.205, -0.445], m: [-0.1, -0.14, -0.98], u: [-0.34, 0.93, -0.14], e: [0.55, -0.6, 0.5] }],
  [3.8, { at: [0.08, -0.115, -0.43], m: [0.1, 0.07, -0.99], u: [-0.74, 0.65, -0.04], e: [0.65, -0.6, 0.45] }],
  [4, { at: [0.066, -0.13, -0.417], m: [0.17, 0.08, -0.98], u: [-0.66, 0.74, -0.03], e: [0.65, -0.6, 0.45] }],
  [4.35, { at: [0.068, -0.15, -0.42], m: [0.21, 0.04, -0.98], u: [-0.6, 0.79, -0.08], e: [0.65, -0.6, 0.45] }],
  [4.95, { at: [0.072, -0.148, -0.418], m: [0.23, 0.05, -0.97], u: [-0.6, 0.79, -0.09], e: [0.65, -0.6, 0.45] }],
  [5.15, { at: [0.09, -0.138, -0.42], m: [0.22, 0.05, -0.97], u: [-0.65, 0.75, -0.1], e: [0.65, -0.6, 0.45] }],
  [5.35, { at: [0.097, -0.21, -0.413], m: [0.09, -0.14, -0.98], u: [-0.28, 0.94, -0.16], e: [0.55, -0.6, 0.5] }],
  [5.5, { at: [0.14, -0.272, -0.395], m: [0.05, -0.37, -0.92], u: [0, 0.92, -0.38], e: [0.45, -0.6, 0.65] }],
  [5.65, { at: [0.183, -0.285, -0.395], m: [0.03, -0.42, -0.91], u: [0.03, 0.9, -0.42], e: [0.45, -0.6, 0.65] }],
  [5.85, { at: [0.225, -0.22, -0.405], m: [-0.03, -0.28, -0.96], u: [0, 0.95, -0.3], e: [0.45, -0.6, 0.65] }],
  [6.2, { at: [0.2, -0.18, -0.42], m: [-0.12, -0.02, -1], u: [0.05, 1, 0], e: [0.45, -0.6, 0.65] }],
] };
export const view = { pos: [0.19, -0.2, -0.5], inspect };
export const dims = { overall: 0.69, barrel: 0.2 };

const BORE = 22;   // everything below is in millimetres with the bore at y = 0; the grip's centre comes to the usual y = -0.065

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

// a turned part round the axis 'y' (from the top down) or 'z' (from the back forward): [radius, position] pairs
function turned(K, mat, pts, axis, x, y, z, sides) {
  const geo = K.geo(`trn${pts.join(';')}|${axis}${sides}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([r, p]) => new THREE.Vector2(r, p)).reverse(), sides);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return boxUV(g.scale(K.k, K.k, K.k));
  });
  return K.mesh(geo, mat, x, y, z);
}

// cross-sections: the cocking tunnel in front, the upper, the wide body, the handguard's lower half
const TUNNEL = [[8, 41], [13.6, 36.5], [15.4, 17]];
const UPPER = [[12.5, 45], [18.6, 38.5], [20.4, 17]];
const BODY = [[19.6, 20], [23, 16.6], [23, -11.5], [20.5, -14.5]];
const HANDGUARD = [[22.4, 4], [22.4, -9], [16, -21.5]];
const TOOTH = [[8.2, 52.4], [10.6, 50], [10.6, 48.2], [8.6, 46.2]];
// side outlines
const TOWER = [[-335, 15], [-335.5, 40, 12], [-329, 56, 8], [-328, 62], [-308, 62], [-303, 51, 16], [-283, 41.5, 14], [-262, 40.4], [-262, 15]];
const CAP = [[-338, 21], [-339.5, -10, 10], [-333, -31, 10], [-332, -43, 2], [-318, -43, 2], [-317, -24], [-312, -18], [-312, 21]];
const HOUSE = [[-11, 18], [-11, 62, 3], [11, 66.5, 6], [31, 54, 12], [47, 42, 12], [57, 40, 4], [57, 18]];
const HOUSE_MID = [[-10, 18], [-10, 56, 2], [12, 57, 6], [32, 48, 10], [46, 39.5, 10], [58, 37.5, 4], [58, 18]];
const KNUCKLE = [[-216, -8], [-216, -21], [-198, -27, 6], [-181, -29.5, 6], [-172, -20], [-172, -8]];
const LOWER = [[-136, -8], [-136, -66, 3], [-105, -68.5, 4], [-99, -48, 4], [-32, -46], [5, -47], [10, -33, 14], [30, -21, 14], [62, -18, 3], [62, -8]];
const WELL = [[-171.5, -9], [-178.5, -60, 2.5], [-131, -67, 2.5], [-124.5, -42, 3], [-124.5, -9]];
const WELL_LIP = [[-177, -49], [-179.6, -60.5, 2], [-130.6, -68, 2], [-128.5, -57]];
const GUARD = [[-107, -42], [-105.5, -63, 6], [-92.5, -81, 6], [-45, -81, 7], [-22, -64], [-22, -42]];
const GUARD_HOLE = [[-99, -48.5, 3], [-99.5, -61.5, 6], [-90, -76.5, 5], [-47, -76.5, 6], [-31, -64, 5], [-33.5, -48.5, 3]];
const TRIGGER = [[-46, -44], [-44, -60, 14], [-51, -77, 5], [-56.5, -78.5], [-57.5, -75], [-52.5, -62, 12], [-55, -44]];
const GRIP = [[-35, -43], [-26.5, -70, 30], [-3.5, -132, 5], [2, -138.5, 5], [39, -119.5, 6], [39, -112, 6], [11.5, -66, 24], [6, -50], [6, -43]];
const STOCK = [[54, 40, 4], [68, 35, 14], [84, 24, 18], [108, 17.5, 20], [270, 17.5, 5], [276, 14, 4], [274.5, -76, 5], [270, -80.5, 5], [243, -80, 8], [137, -41], [86, -20, 14], [54, -20, 4]];
const ROUND_HOLE = [[131, 4, 7], [153, 4, 9], [159, -9, 14], [158, -25, 10], [147, -31, 10], [133, -25, 9]];
const TRI_HOLE = [[171, 5, 5], [250, 5, 5], [252, 0, 5], [251, -55, 6], [235, -62, 6], [182, -42, 8], [174, -16, 20]];
const BUTT = [[262, 19.5, 3], [277, 18.5, 5], [280.5, 12, 6], [279, -77, 5], [274, -83, 5], [262, -83.5, 3]];
const MAG = [[-167.7, -20], [-207.6, -233], [-171.6, -239], [-127, -20]];
const FLOOR = [[-207.5, -229], [-212.5, -234, 2], [-213, -240.5, 2.2], [-172, -247.5, 2.2], [-169.5, -238, 2], [-171, -234]];

// white and red selector pictograms and the lettering on the left of the trigger housing (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 384; canvas.height = 108;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#a9aba6'; ctx.fillRect(334, 6, 22, 16);
    ctx.fillStyle = '#b1372f'; ctx.fillRect(330, 52, 22, 11);
    for (let i = 0; i < 3; i++) ctx.fillRect(286 + i * 20, 72, 16, 11);
    ctx.fillStyle = '#b9bcb8'; ctx.font = 'bold 19px monospace';
    ctx.fillText('UMP45', 78, 28); ctx.font = '13px monospace'; ctx.fillText('CAL. .45', 78, 46);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.1, 0.028), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.45, depthWrite: false }), -20.3, -29.5, -48);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: 0.001, origin: [0, -BORE, 0] });
  const shell = smooth(hq, '#2f3133', 0.6, 0.12), panel = smooth(hq, '#383a3c', 0.56, 0.15), black = smooth(hq, '#222426', 0.58, 0.2), metal = smooth(hq, '#2e3033', 0.42, 0.55);
  const edge = smooth(hq, '#484a4d', 0.42, 0.6), inset = smooth(hq, '#0e0f10', 0.85, 0), rubber = smooth(hq, '#1d1e20', 0.88, 0);
  const seg = hq ? 4 : 1, S = [-1, 1];
  // side profile from a corner polygon, its bevel cut out of the outline
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, hq ? h === ROUND_HOLE ? 4 : 2 : 1, true)), { exact: true });
  const screw = (x, y, z, r) => { K.cylinder(edge, r, r, 1.8, x, y, z, 'x', 18); K.cylinder(inset, r * 0.52, r * 0.52, 2.2, x, y, z, 'x', 6); };

  // receiver: cocking tunnel, upper, wide body, handguard, trigger housing with the magazine well
  bar(K, shell, TUNNEL, -330, -190, 1.6);
  bar(K, shell, UPPER, -201, 56, 1.8);
  bar(K, shell, BODY, -334, 62, 2);
  bar(K, shell, HANDGUARD, -330, -204, 2);
  if (hq) plate(K, shell, KNUCKLE, 34, 0, 3);
  plate(K, shell, LOWER, 40, 0, 2.5);
  plate(K, shell, WELL, 44, 0, 2.5);
  plate(K, shell, WELL_LIP, 45.6, 0, 1.6);

  // front plate and the sight tower with its ring
  plate(K, panel, CAP, 42, 0, 4);
  plate(K, panel, TOWER, 20, 0, 3.6);
  if (hq) {
    turned(K, panel, [[6.4, 11], [8.8, 11], [9.8, 10], [9.8, -10], [8.8, -11], [6.4, -11], [6.4, 11]], 'z', 0, 68.5, -318, 30);
    K.box(black, 1.8, 8, 3, 0, 65.5, -318, 0); K.cylinder(inset, 2.2, 2.2, 1, 0, 40, -335.4, 'z', 14);
  } else K.box(panel, 18, 15, 20, 0, 68, -318);
  K.cylinder(metal, 15.5, 15.5, 6, 0, 0, -340, 'z', 28);
  // the stepped base, the slim barrel with its catch lugs and the ring at the tip
  if (hq) {
    turned(K, black, [[11.8, -340], [11.8, -352], [9.4, -359], [7.6, -360], [7.6, -366], [9.6, -366.6], [9.6, -371.6], [7.4, -372.6], [7.2, -390], [8.6, -391], [8.6, -396.6], [7.6, -398], [5, -398], [4.6, -388]], 'z', 0, 0, 0, 20);
    K.cylinder(inset, 4.8, 4.8, 1, 0, 0, -389.5, 'z', 18);
    for (const s of S) K.box(metal, 6, 5, 9, s * 12, -39, -325, 1.4);
    K.torus(edge, 13, 1.1, 0, 0, -343, 5, 20);
  } else { K.cylinder(black, 11.6, 11.6, 17, 0, 0, -350, 'z'); K.cylinder(black, 8, 8, 40, 0, 0, -378, 'z'); }

  // top rail with its teeth
  bar(K, black, [[6.4, 49.6], [6.4, 47.4], [9.8, 46.6], [9.8, 43]], -200, -8, 0.4);
  if (hq) for (let i = 0; i < 18; i++) bar(K, black, TOOTH, -198.5 + i * 10.4, -192.7 + i * 10.4, 0);
  else bar(K, black, TOOTH, -198, -14, 0);

  // rear sight housing: two cheeks, the sloping floor between them, the aperture
  for (const s of S) plate(K, panel, HOUSE, 7.2, s * 12.4, 2);
  if (hq) plate(K, black, HOUSE_MID, 20, 0, 1); else K.box(black, 18, 30, 36, 0, 32, 12);
  if (hq) { K.torus(metal, 4.6, 1.7, 0, 63.5, 2, 7, 20); K.box(metal, 9, 6, 6, 0, 57, 2, 1.4); } else K.box(metal, 11, 10, 4, 0, 58, 4);

  // side rails with slim ribs between two screwed end blocks
  for (const s of S) {
    K.box(black, 4, 11, 104, s * 24, 4, -265, 1);
    if (hq) {
      for (let i = 0; i < 9; i++) { const z = -299 + i * 8.5; K.profile(metal, [[z - 2.4, -4.5], [z + 2.4, -4.5], [z + 2.4, 12.5], [z - 2.4, 12.5]], 6, s * 25.6, 1.3, [], { exact: true }); }
      for (const z of [-310.5, -221]) { K.box(metal, 6, 17, 13, s * 25.6, 4, z, 2.2); screw(s * 28.7, 4, z, 4.4); }
    } else K.box(metal, 6, 17, 103, s * 25.6, 4, -265.5, 0);
  }

  // surface work on the receiver
  K.fine(() => {
    for (const s of S) {
      K.box(inset, 1.6, 1.8, 250, s * 20.2, 20.4, -70, 0);                                                    // step between the upper and the body
      K.box(panel, 1.6, 2.2, 176, s * 22.7, 13.6, -118, 0.7);
      K.box(inset, 1, 1.1, 180, s * 22.8, -11.6, -30, 0);
      K.box(panel, 1, 9.5, 27, s * 22.7, 3.5, -192.5, 0.5); K.box(inset, 1, 6, 17, s * 23, 3.5, -192.5, 0);          // the open slot behind the rail
      for (const z of [-201, -184]) K.cylinder(inset, 3, 3, 1, s * 23, 3.5, z, 'x', 14);
      K.box(inset, 0.8, 24, 1.1, s * 19.4, 31, -8.8, 0).rotation.z = s * 0.084;
      K.box(inset, 1, 17, 31, s * 19.2, 28.5, 12, 0).rotation.z = s * 0.084; K.box(panel, 1.4, 14.6, 28.6, s * 19.2, 28.5, 12, 0.5).rotation.z = s * 0.084;   // panel under the sight housing
      screw(s * 16.1, 44, 30, 2.4);
      screw(s * 17.2, -20, -182, 4.4); screw(s * 23.2, -4, 32, 4.4); screw(s * 23.2, 8, 48, 3.2);
      for (const [z, y] of [[-88, -30], [-60, -24], [-120, -56]]) K.cylinder(edge, 1.7, 1.7, 1, s * 20, y, z, 'x', 12);
      // magazine well: raised frame, worn front corner; the release lever and its paddle
      K.box(inset, 0.8, 34, 1.1, s * 22.2, -31, -128.5, 0).rotation.x = 0.08;
      K.box(panel, 1.2, 34, 34, s * 21.9, -29, -149, 0.6).rotation.x = 0.13;
      K.box(edge, 1, 37, 1.4, s * 21.4, -29, -172.6, 0).rotation.x = 0.135;
      K.cylinder(metal, 5, 5, 4, s * 22, -8, -117, 'x', 20); K.cylinder(edge, 2.2, 2.2, 5, s * 22, -8, -117, 'x', 10);
      K.box(metal, 3, 19, 5, s * 21.4, -20, -117, 1.3); K.box(metal, 4.4, 8, 8, s * 21.6, -31, -116.5, 1.4); K.box(inset, 5, 1, 6, s * 21.6, -31, -116.5, 0);
      // selector: a disc with its lever
      K.cylinder(metal, 7.6, 7.6, 3, s * 21, -21.5, -31, 'x', 26); K.cylinder(edge, 2.6, 2.6, 4.4, s * 21, -21.5, -31, 'x', 10);
      K.box(metal, 3.6, 5, 17, s * 22.8, -19.6, -23, 1.4).rotation.x = 0.22;
    }
    K.box(metal, 8, 14, 3, 0, -73, -129.5, 1); K.box(inset, 26, 38, 1, 0, -33, -174.6, 0).rotation.x = 0.135;
    // slot of the charging handle (left), ejection port with the bolt behind it (right)
    K.box(inset, 1, 5.4, 100, -14.3, 31, -252, 0).rotation.z = -0.09; K.box(panel, 1, 1.4, 104, -14.5, 35, -252, 0.4);
    K.box(panel, 1, 11, 100, 14.6, 27, -252, 0.6);
    K.box(inset, 1.4, 13.5, 50, 19.1, 29, -150, 0).rotation.z = 0.084; K.box(edge, 1.6, 8, 45, 19.3, 28.4, -149, 0.6).rotation.z = 0.084;
    K.box(panel, 3, 15, 4, 19.4, 29, -122.5, 1);
    marking(K);
  });

  // guard, trigger, pistol grip with its worn back
  plate(K, shell, GUARD, 9, 0, 1.8, [GUARD_HOLE]);
  plate(K, metal, TRIGGER, 7, 0, 1.6);
  plate(K, shell, GRIP, 34, 0, 5);
  plate(K, black, [[-5, -129], [1.5, -141, 3], [41, -121, 3], [37, -110]], 31, 0, 3);
  K.fine(() => {
    for (const s of S) {
      const c = K.profile(panel, soft([[-20, -66, 4], [1, -122, 5], [30, -109, 5], [8, -66, 8]], 0.6, 3), 1.2, s * 17, 0.5, [], { exact: true }); c.castShadow = false;
    }
    for (let i = 0; i < 8; i++) K.box(panel, 19, 1.8, 1.6, 0, -73 - i * 4.8, 15.4 + i * 2.88, 0);
  });

  // bottom rail and the ringed vertical fore grip
  bar(K, black, [[8, -20], [8, -24], [10.5, -25], [10.5, -28], [8.5, -30]], -312, -213, 0.4);
  K.fine(() => { for (let i = 0; i < 9; i++) if (i < 2 || i > 5) K.box(inset, 21.6, 3.2, 4, 0, -28.8, -306 + i * 10.6, 0); });
  plate(K, black, [[-293, -22, 2], [-293, -31, 3], [-283, -38, 4], [-255, -38, 4], [-245, -31, 3], [-245, -22, 2]], 29, 0, 2);
  if (hq) {
    turned(K, black, [[0, -34], [15, -34], [14.2, -41], [12.8, -44], [12.8, -52], [13.6, -52.8], [13.6, -62], [12.6, -62.8], [12.6, -64.4], [13.6, -65.2], [13.8, -76], [12.7, -76.8], [12.7, -78.4], [13.8, -79.2],
      [14, -90], [12.8, -90.8], [12.8, -92.4], [14, -93.2], [14.1, -104], [12.8, -104.8], [12.8, -106.4], [14.1, -107.2], [14.1, -115], [12.6, -116], [12.6, -118], [13.6, -119], [13.6, -132], [12, -134], [0, -134]], 'y', 0, 0, -269, 18);
    for (const s of S) { screw(s * 14.8, -29, -280, 3); screw(s * 14.8, -29, -258, 3); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(inset, 4, 11, 4, Math.cos(a) * 12.4, -130, -269 + Math.sin(a) * 12.4, 0).rotation.y = -a; }
  } else K.cylinder(black, 14, 13.4, 98, 0, -85, -269, 'y');

  // skeleton stock with its hinge
  plate(K, shell, STOCK, 25, 0, 3.4, [ROUND_HOLE, TRI_HOLE]);
  if (hq) plate(K, rubber, BUTT, 34, 0, 3); else K.box(rubber, 34, 102, 17, 0, -32, 270);
  plate(K, metal, [[56, 34, 3], [66, 31, 5], [72, 18, 4], [72, -12, 4], [66, -17, 4], [56, -17]], 35, 0, 2.5);
  K.fine(() => {
    for (const s of S) {
      K.cylinder(metal, 4.4, 4.4, 34, s * 17, 8, 71, 'y', 18); K.cylinder(edge, 4.8, 4.8, 3, s * 17, 25.5, 71, 'y', 18); K.cylinder(edge, 4.8, 4.8, 3, s * 17, -9.5, 71, 'y', 18);
      const l = K.box(metal, 3, 22, 7, s * 14, 3, 84, 1.4); l.rotation.x = 0.35; screw(s * 13.8, 9, 83, 2.8);
      K.box(inset, 0.8, 9, 5, s * 17.6, 5, 62, 0);
      K.box(panel, 1, 3, 130, s * 12.5, 11.5, 185, 0.4);
      K.box(panel, 1, 3, 116, s * 12.5, -52, 181, 0.4).rotation.x = 0.355;
      for (const [z, y] of [[112, -8], [248, -70], [124, -4]]) screw(s * 12.6, y, z, 3);
      K.box(inset, 0.8, 88, 1.1, s * 17, -32, 267, 0);
    }
    K.box(panel, 13, 1.4, 138, 0, 17.4, 188, 0.5); K.box(inset, 25.4, 0.8, 1.2, 0, 17.3, 250, 0);
    for (let i = 0; i < 12; i++) K.box(inset, 28, 1.8, 1.4, 0, 8 - i * 7.2, 279.6 - i * 0.11, 0);
  });

  // charging handle on the left of the cocking tunnel (animated bolt; origin at the handle)
  const B = K.group(-20, 31, -293);
  B.box(metal, 9, 8, 13, 2.4, 0, 0, 2);
  B.box(metal, 6.5, 11, 20, -3.4, 0, -2, 2.4);
  B.fine(() => { for (let i = 0; i < 4; i++) B.box(inset, 1, 9, 1.4, -6.6, 0, -8 + i * 4, 0); B.cylinder(edge, 2, 2, 12, 1.5, 0, 0, 'y', 12); });

  // long straight magazine, raked forward
  const Mg = K.group(0, -20, -147.4, { abs: true }), at = (y) => -147.4 + (y + 20) * 0.1875;
  plate(Mg, shell, MAG, 29, 0, 2.6);
  plate(Mg, black, FLOOR, 33.5, 0, 2);
  Mg.fine(() => {
    const along = (mat, w, len, d, x, y, off) => { Mg.box(mat, w, len, d, x, y, at(y) + off, 0).rotation.x = 0.1853; };
    for (const s of S) {
      along(inset, 0.8, 108, 1.8, s * 14.4, -122, 5);
      along(panel, 1.4, 156, 7, s * 14.2, -148, 13); along(panel, 1.4, 156, 9, s * 14.2, -148, -10);
      along(edge, 0.8, 150, 0.9, s * 14.4, -146, -16.8);
      for (let i = 0; i < 4; i++) { Mg.cylinder(inset, 1.7, 1.7, 0.8, s * 14.9, -190 - i * 9, at(-190 - i * 9) + 13, 'x', 10); }
    }
    for (let i = 0; i < 2; i++) Mg.box(inset, 34, 1, 36, 0, -240 - i * 2.4, -192, 0).rotation.x = 0.168;
  });

  const m = (v) => +((v + BORE) * 0.001).toFixed(5);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, m(0), -0.398], eject: [0.024, m(29), -0.15], fore: [0, m(-75), -0.269],
    ud: { forePost: [m(-44), -0.269, 0], grip: { y: m(-88), z: 0.003, rx: -0.4, w: 0.034, h: 0.09, d: 0.038 }, magHand: [-0.004, -0.13, -0.0245], magDir: [0, -Math.cos(0.1853), -Math.sin(0.1853)] },
  };
}
