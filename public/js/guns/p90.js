// P90 (FN P90): drawn over the measured side view of the real one, 0.5 m long and 0.2 m tall. The polymer shell with the
// fore grip, the trigger hole, the thumbhole and the straight stock; the metal sight housing on top with its slanted strap
// round the 50-round translucent magazine, which lies along the gun; the round cocking knobs in front, the selector disc
// under the trigger and the ejection chute that throws the cases straight down.
//
// userData contract: bolt = the left cocking knob (side draw; it cycles with every shot), mag = the flat top mag (it leaves
// backwards and up, out from under the strap: magDir), fore = the notch in front of the fore grip (support hand),
// grip = the block between the trigger hole and the thumbhole (right hand), eject = the chute behind the thumbhole.
// forePost = [y, z, rake] of the fore grip's upper end: the left hand goes round it (arms.js).
import * as THREE from 'three';
import { makeKit, palette } from './geom.js';

// the inspect (CS2's): swung round stock first, the support hand lets go; a long look at the left side, then rolled over to show the right one, and back into both hands. Keys: SPIN in twirl.js
const inspect = { dur: 5, up: 0.25, back: 0.35, left: [[0, 0], [0.53, 0], [0.95, 1], [4.18, 1], [4.6, 0]], hand: [
  [0, { at: [0.25, -0.15, -0.42], m: [-0.25, -0.05, -1], u: [-0.1, 1, 0], e: [0.45, -0.65, 0.6] }],
  [0.15, { at: [0.23, -0.155, -0.43], m: [-0.4, -0.1, -0.91], u: [-0.1, 0.98, -0.05], e: [0.45, -0.65, 0.6] }],
  [0.25, { at: [0.19, -0.163, -0.44], m: [-0.48, -0.2, -0.85], u: [-0.08, 0.97, -0.18], e: [0.45, -0.65, 0.6] }],
  [0.35, { at: [0.115, -0.157, -0.465], m: [-0.48, -0.34, -0.81], u: [0, 0.94, -0.35], e: [0.45, -0.65, 0.6] }],
  [0.55, { at: [0.058, -0.155, -0.475], m: [-0.64, -0.37, -0.67], u: [0.03, 0.87, -0.48], e: [0.45, -0.65, 0.6] }],
  [0.85, { at: [0.038, -0.135, -0.49], m: [-0.93, -0.11, -0.33], u: [0, 0.97, -0.25], e: [0.3, -0.8, 0.5] }],
  [1.25, { at: [0.033, -0.118, -0.49], m: [-0.97, 0.05, -0.24], u: [0.1, 0.98, -0.18], e: [0.3, -0.8, 0.5] }],
  [2.1, { at: [0.032, -0.118, -0.49], m: [-0.96, 0.07, -0.26], u: [0.12, 0.98, -0.16], e: [0.3, -0.8, 0.5] }],
  [2.9, { at: [0.038, -0.116, -0.49], m: [-0.96, 0.03, -0.27], u: [0.08, 0.98, -0.17], e: [0.3, -0.8, 0.5] }],
  [3.15, { at: [0.065, -0.104, -0.5], m: [-0.77, -0.07, -0.63], u: [0, 0.99, -0.1], e: [0.3, -0.8, 0.5] }],
  [3.25, { at: [0.077, -0.09, -0.51], m: [-0.63, 0, -0.77], u: [-0.08, 1, 0.02], e: [0.3, -0.8, 0.5] }],
  [3.35, { at: [0.08, -0.06, -0.515], m: [-0.43, 0.14, -0.9], u: [-0.47, 0.82, 0.3], e: [0.45, -0.7, 0.55] }],
  [3.45, { at: [0.07, -0.04, -0.515], m: [-0.32, 0.27, -0.9], u: [-0.75, 0.55, 0.38], e: [0.45, -0.7, 0.55] }],
  [3.55, { at: [0.076, -0.024, -0.505], m: [-0.18, 0.43, -0.88], u: [-0.96, 0.12, 0.24], e: [0.45, -0.7, 0.55] }],
  [3.75, { at: [0.08, -0.01, -0.49], m: [-0.14, 0.47, -0.87], u: [-0.99, 0.02, 0.15], e: [0.45, -0.7, 0.55] }],
  [4.1, { at: [0.076, -0.01, -0.49], m: [-0.1, 0.5, -0.85], u: [-0.99, 0.03, 0.14], e: [0.45, -0.7, 0.55] }],
  [4.25, { at: [0.076, -0.01, -0.495], m: [-0.06, 0.51, -0.85], u: [-0.98, 0.1, 0.13], e: [0.45, -0.7, 0.55] }],
  [4.35, { at: [0.095, -0.013, -0.495], m: [-0.03, 0.45, -0.89], u: [-0.86, 0.42, 0.23], e: [0.45, -0.7, 0.55] }],
  [4.45, { at: [0.138, -0.035, -0.49], m: [0, 0.28, -0.96], u: [-0.47, 0.85, 0.24], e: [0.45, -0.7, 0.55] }],
  [4.55, { at: [0.186, -0.074, -0.47], m: [-0.07, 0.11, -0.99], u: [-0.08, 0.99, 0.1], e: [0.45, -0.7, 0.55] }],
  [4.65, { at: [0.22, -0.098, -0.44], m: [-0.25, -0.02, -0.96], u: [-0.05, 1, 0.02], e: [0.45, -0.65, 0.6] }],
  [4.75, { at: [0.245, -0.12, -0.43], m: [-0.32, -0.08, -0.94], u: [-0.05, 0.98, -0.03], e: [0.45, -0.65, 0.6] }],
  [5, { at: [0.25, -0.15, -0.42], m: [-0.25, -0.05, -1], u: [-0.05, 1, 0], e: [0.45, -0.65, 0.6] }],
] };
export const view = { pos: [0.19, -0.15, -0.465], inspect };
export const dims = { overall: 0.5, barrel: 0.263 };

const RAISE = -0.024;   // the outlines below have the bore at y = 0; the grip's centre comes to the usual y = -0.065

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
    for (let j = 0; j <= m; j++) out.push([+(cx + Math.cos(a0 + da * j / m) * R).toFixed(5), +(cy + Math.sin(a0 + da * j / m) * R).toFixed(5)]);
  }
  return out;
}

// the shell: hand stop, notch, fore grip, main grip, belly, stock
const BODY = [[-0.1541, -0.0123], [-0.1541, -0.0362], [-0.1512, -0.063], [-0.1411, -0.063], [-0.1397, -0.0398, 0.0051], [-0.1107, -0.0398, 0.0116], [-0.1056, -0.0716, 0.0289],
  [-0.0912, -0.0984, 0.0246], [-0.0637, -0.102, 0.0217], [-0.0304, -0.1013], [-0.0282, -0.0941], [-0.0347, -0.0702, 0.0087], [-0.0282, -0.0637, 0.0043], [-0.0116, -0.0637, 0.0058],
  [0.0029, -0.0818, 0.0145], [0.0275, -0.0991, 0.0289], [0.0579, -0.1006, 0.0217], [0.0999, -0.0999], [0.1056, -0.0926], [0.1679, -0.0709], [0.1737, -0.0796], [0.2916, -0.0796],
  [0.2916, 0.036], [0.1491, 0.036], [0.1454, 0.0137], [0.0188, 0.0137], [0.0188, -0.0123]];
const TRIGGER_HOLE = [[-0.0796, -0.0195, 0.0195], [-0.0159, -0.0195, 0.0029], [-0.0159, -0.0514, 0.0022], [-0.0427, -0.0514, 0.0036], [-0.0463, -0.0608, 0.0058], [-0.0796, -0.0608, 0.0188]];
const THUMBHOLE = [[0.0311, -0.0188, 0.0145], [0.1013, -0.0188, 0.0195], [0.1013, -0.0579, 0.0159], [0.0854, -0.0666, 0.0116], [0.0666, -0.0658, 0.013], [0.0311, -0.0478, 0.0116]];
// the wider upper half of the stock with its round shoulders, and the raised panel at the back
const STOCK = [[0.0188, 0.0137], [0.1454, 0.0137], [0.1491, 0.0384], [0.2916, 0.0384], [0.2916, -0.0226], [0.1657, -0.0226], [0.156, -0.0175, 0.02], [0.1085, -0.0175], [0.0188, -0.0123]];
const PANEL = [[0.1679, -0.0205, 0.004], [0.2895, -0.0205, 0.002], [0.2895, -0.0785, 0.003], [0.1745, -0.0785, 0.003], [0.1679, -0.069, 0.004]];
// sight housing: front column with its window, the bridge over the magazine with its slot, the slanted strap
const COLUMN = [[-0.1541, 0.0109], [-0.1541, 0.0326, 0.0145], [-0.1512, 0.0543, 0.0145], [-0.1469, 0.0781, 0.0036], [-0.1245, 0.0781, 0.0029], [-0.1158, 0.0709, 0.0022], [-0.1158, 0.0109]];
const WINDOW = [[-0.151, 0.0315, 0.003], [-0.1235, 0.0315, 0.003], [-0.1235, 0.0145, 0.003], [-0.151, 0.0145, 0.003]];
const BRIDGE = [[-0.1288, 0.0724], [-0.0391, 0.0752, 0.0029], [-0.0051, 0.0762, 0.0058], [0.0014, 0.0601, 0.0029], [-0.0029, 0.0514, 0.0029], [-0.1288, 0.0507]];
const SLOT = [[-0.034, 0.0658, 0.0022], [-0.0087, 0.0658, 0.0022], [-0.0051, 0.0572, 0.0022], [-0.034, 0.0572, 0.0022]];
const STRAP = [[-0.0275, 0.0521], [0.0, 0.063, 0.0029], [0.0174, 0.0326, 0.0072], [0.0188, 0.0014, 0.0029], [-0.013, 0.0014, 0.0029], [-0.0159, 0.0217, 0.0072]];
const TRIGGER = [[-0.0391, -0.018], [-0.034, -0.0282, 0.0058], [-0.0326, -0.0384, 0.0072], [-0.0355, -0.0478, 0.0022], [-0.0166, -0.0478], [-0.0159, -0.018]];
const BUTT = [[0.2909, 0.0398], [0.3003, 0.0384], [0.2974, -0.0181, 0.0434], [0.301, -0.0803], [0.2909, -0.081]];

// white lettering on the stock's left side (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c9cdc8';
    ctx.font = 'bold 27px monospace';
    ctx.fillText('P90', 4, 27);
    ctx.font = '16px monospace';
    ctx.fillText('CAL. 5.7x28 / VM-90', 4, 53);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.06, 0.015), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false }), -0.02715, 0.004, 0.212);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

export function build(g, hq) {
  const K = makeKit(g, { hq, origin: [0, -RAISE, 0] });
  const P = palette(hq), { steel, edge, rubber, inset, brass, black } = P;
  const shell = P.M('#2a2b2e', 'polymer'), stock = P.M('#303236', 'polymer'), metal = P.M('#212326', 'paint'), bar = P.M('#5b564d', 'metal');
  const smoke = P.M('#463a2b', 'glass'), copper = P.M('#b4703f', 'brass'), follower = P.M('#8a7c5c', 'polymer');
  const seg = hq ? 5 : 2, S = [-1, 1];
  // side profile from a corner polygon, its bevel cut out of the outline
  const plate = (kit, mat, pts, w, x, bevel, holes = []) => kit.profile(mat, soft(pts, hq ? bevel : 0, seg), w, x, bevel, holes.map(h => soft(h, 0, seg, true)), { exact: true });

  // shell, stock, rear panels, butt pad
  plate(K, shell, BODY, 0.046, 0, 0.009, [TRIGGER_HOLE, THUMBHOLE]);
  plate(K, stock, STOCK, 0.054, 0, 0.01);
  for (const s of S) plate(K, stock, PANEL, 0.0052, s * 0.0238, 0.0018);
  plate(K, rubber, BUTT, 0.05, 0, 0.003);

  // receiver bar in front, barrel, flash hider
  K.box(metal, 0.044, 0.0275, 0.176, 0, 0.0005, -0.067, 0.004);
  K.cylinder(steel, 0.0068, 0.0068, 0.05, 0, 0, -0.163, 'z', 18);
  K.cylinder(black, 0.0105, 0.0098, 0.0253, 0, 0, -0.1863, 'z', 22);
  K.cylinder(inset, 0.0052, 0.0052, 0.0012, 0, 0, -0.1989, 'z', 16);
  K.cylinder(edge, 0.0125, 0.0125, 0.007, 0, 0, -0.156, 'z', 22);
  K.fine(() => {
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.box(inset, 0.0024, 0.0024, 0.013, Math.cos(a) * 0.0093, Math.sin(a) * 0.0093, -0.1875, 0).rotation.z = a; }
    K.cylinder(edge, 0.0107, 0.0107, 0.0022, 0, 0, -0.1748, 'z', 22);
  });

  // sight housing
  plate(K, metal, COLUMN, 0.04, 0, 0.003, [WINDOW]);
  plate(K, metal, BRIDGE, 0.034, 0, 0.0025, [SLOT]);
  for (const s of S) plate(K, metal, STRAP, 0.0045, s * 0.0262, 0.0014);
  K.profile(metal, [[-0.026, 0.0525], [-0.0005, 0.0632], [0.0168, 0.0345], [0.0128, 0.0405], [-0.004, 0.0425], [-0.0205, 0.0425]], 0.0565, 0, 0.0012, [], { exact: true });
  for (const s of S) {
    K.box(black, 0.0085, 0.0185, 0.077, s * 0.0195, 0.0618, -0.0768, 0.0012);                              // accessory rails on the sides
    K.fine(() => { for (let i = 0; i < 7; i++) K.box(inset, 0.0022, 0.019, 0.0042, s * 0.0232, 0.0618, -0.1085 + i * 0.0106, 0); });
  }
  // reflex sight: a square tunnel to look through, a lens at each end, iron sights beside it
  const SZ = -0.0846, SL = 0.0868;
  for (const s of S) K.box(black, 0.0032, 0.0235, SL, s * 0.0148, 0.0852, SZ, 0.0012);
  K.box(black, 0.0328, 0.0034, SL, 0, 0.0966, SZ, 0.0014); K.box(black, 0.0328, 0.0036, SL, 0, 0.0748, SZ, 0.0012);
  const lens = K.box(P.M('#4c6b6e', 'glass'), 0.0268, 0.0188, 0.0012, 0, 0.0858, SZ - SL / 2 + 0.006, 0); lens.renderOrder = 1;
  K.fine(() => {
    K.torus(black, 0.0098, 0.0021, 0, 0.0858, SZ + SL / 2 - 0.004, 8, 28);
    for (const s of S) { K.box(black, 0.0024, 0.0075, 0.005, s * 0.0148, 0.1008, SZ - SL / 2 + 0.007, 0); K.box(black, 0.0024, 0.0075, 0.005, s * 0.0148, 0.1008, SZ + SL / 2 - 0.007, 0); }
    K.cylinder(edge, 0.0042, 0.0042, 0.003, 0.0175, 0.0855, SZ + 0.02, 'x', 14);
  });

  // trigger, selector disc under it, cocking slot, ejection chute
  plate(K, edge, TRIGGER, 0.009, 0, 0.0018);
  K.cylinder(edge, 0.0118, 0.0118, 0.0085, 0, -0.0535, -0.0318, 'y', 22);
  for (const s of S) K.box(bar, 0.0024, 0.0112, 0.083, s * 0.0222, -0.0052, -0.0555, 0.001);
  K.profile(inset, [[0.1105, -0.085], [0.1605, -0.068], [0.1615, -0.0742], [0.1115, -0.0916]], 0.027);

  K.fine(() => {
    for (const s of S) {
      const pin = (z, y, x, r = 0.0043) => { K.cylinder(edge, r, r, 0.0018, s * x, y, z, 'x', 16); K.cylinder(inset, r * 0.5, r * 0.5, 0.0022, s * x, y, z, 'x', 6); };
      for (const [z, y] of [[-0.1475, -0.0275], [-0.102, -0.0275], [-0.0608, -0.081], [0.0123, -0.0275], [0.034, -0.0775], [0.0926, -0.083]]) pin(z, y, 0.0229);
      for (const [z, y] of [[0.1755, -0.0579], [0.2482, -0.0666]]) pin(z, y, 0.0264);
      for (const [z, y] of [[0.1744, 0.0159], [0.2807, 0.0109]]) pin(z, y, 0.0269);
      pin(-0.1072, 0.0618, 0.0238, 0.0036); pin(-0.0452, 0.0618, 0.0238, 0.0036);
      K.box(inset, 0.0012, 0.0034, 0.022, s * 0.0264, -0.0712, 0.2645, 0);                                  // sling slot
      for (let i = 0; i < 7; i++) K.box(inset, 0.0012, 0.0016, 0.03 + i * 0.0012, s * 0.0229, -0.0345 - i * 0.0052, 0.0075, 0).rotation.x = -0.1;   // grip ribs
      for (let i = 0; i < 6; i++) K.box(inset, 0.0012, 0.0016, 0.024, s * 0.0229, -0.0655 - i * 0.0052, -0.0905 + i * 0.003, 0).rotation.x = -0.1;   // fore grip ribs
      K.box(inset, 0.0012, 0.0012, 0.112, s * 0.0269, 0.0245, 0.2255, 0);                                 // seam along the shoulder
    }
    for (let i = 0; i < 9; i++) { const by = 0.028 - i * 0.012, d = by + 0.018; K.box(inset, 0.042, 0.002, 0.0012, 0, by, 0.2972 + (d > 0 ? d * 0.051 : -d * 0.058), 0); }   // butt pad grooves
    marking(K);
  });

  // magazine: smoked shell, two staggered rows of cartridges lying across the gun, the round turret at the back
  const Mg = K.group(0, 0.026, 0.016);
  Mg.box(smoke, 0.045, 0.0238, 0.232, 0, 0, -0.0155, 0.0035).renderOrder = 2;
  Mg.box(black, 0.0462, 0.0225, 0.0085, 0, 0, -0.1275, 0.0018);
  Mg.box(black, 0.0465, 0.0245, 0.0285, 0, 0, 0.1185, 0.0035);
  Mg.cylinder(black, 0.0205, 0.0205, 0.0035, 0, 0.0128, 0.112, 'y', 26);
  if (hq) {
    for (let i = 0; i < 23; i++) for (const r of [0, 1]) {
      const s = i % 2 ? 1 : -1, z = -0.1185 + i * 0.0093 + r * 0.0046, y = r ? 0.0047 : -0.0047;
      Mg.cylinder(brass, 0.0038, 0.0038, 0.027, s * 0.006, y, z, 'x', 10);
      Mg.cylinder(copper, s > 0 ? 0.0028 : 0.0008, s > 0 ? 0.0008 : 0.0028, 0.0105, -s * 0.0128, y, z, 'x', 10);
    }
    Mg.box(follower, 0.04, 0.018, 0.006, 0, 0, 0.0985, 0.001);
    for (const s of S) for (const z of [-0.075, -0.018, 0.039]) Mg.box(black, 0.0012, 0.0205, 0.0022, s * 0.0226, 0, z, 0);
  } else Mg.box(brass, 0.0455, 0.009, 0.19, 0, 0, -0.018);
  K.box(black, 0.044, 0.012, 0.02, 0, 0.019, 0.1445, 0.002);
  K.box(black, 0.034, 0.0075, 0.012, 0, 0.0398, 0.1555, 0.002);                                            // magazine catch on the stock

  // cocking knobs: the left one is the animated bolt (origin at the knob)
  const knob = (kit, x, y, z, s) => { kit.cylinder(steel, 0.0058, 0.0058, 0.008, x - s * 0.005, y, z, 'x', 14); kit.cylinder(edge, 0.0092, 0.0092, 0.0078, x, y, z, 'x', 20); };
  const B = K.group(-0.0315, -0.0052, -0.1107);
  knob(B, 0, 0, 0, -1); knob(K, 0.0315, -0.0052, -0.1107, 1);
  B.fine(() => B.cylinder(inset, 0.005, 0.005, 0.0082, 0, 0, 0, 'x', 16));

  const y = (v) => v + RAISE, md = Math.hypot(0.55, 0.835);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: [0, y(0), -0.2], eject: [0, y(-0.09), 0.136], fore: [0, y(-0.066), -0.094],
    ud: { forePost: [y(-0.042), -0.094, 0.1], grip: { y: y(-0.041), z: 0.008, rx: -0.1, w: 0.044, h: 0.07, d: 0.046 }, magHand: [-0.02, 0.014, 0.03], magDir: [0, 0.55 / md, 0.835 / md] },
  };
}
