// Flip Knife: a folding knife. An upswept hawk of a blade (scalloped near the handle, a swedge along its hollow back, a stud at its root) between two steel liners
// with olive G10 scales. Built open; parts.blade turns about the pivot screw (0 open, -PI folded: it goes out past the front, edge first into the handle).
import * as THREE from 'three';
import { knife, done } from './kit.js';
import { material } from '../geom.js';
import { mat } from '../materials.js';

const PIN = [0.049, -0.001], Y0 = 0.057, LEN = 0.127, BIG = 1.28, LOW = -0.017;   // the pivot (y, z); where the blade leaves the handle, how far it goes on; all of it BIG times as large (as CS2's is next to the hand), the fist closer to its front
// the blade's outlines [y, z], off a side view (263.6 s): edge, grind line, the swedge's lower line, back
const EDGE = [[-0.1, -0.0115], [0, -0.0134], [0.1, -0.013], [0.26, -0.0127], [0.42, -0.0121], [0.565, -0.0098], [0.74, -0.0047], [0.87, 0.0026], [1, 0.0118]], GRIND = [[-0.1, 0], [0.09, 0.0007], [0.26, -0.0011], [0.42, -0.0017], [0.565, -0.0004], [0.74, 0.0033], [0.87, 0.0071], [1, 0.0118]],
  SWEDGE = [[0.2, 0.0103], [0.235, 0.0055], [0.3, 0.0029], [0.42, 0.002], [0.565, 0.0028], [0.74, 0.0053], [0.87, 0.0082], [1, 0.0118]], BACK = [[-0.1, 0.0109], [0, 0.0128], [0.05, 0.0144], [0.1, 0.014], [0.17, 0.0112], [0.26, 0.0099], [0.42, 0.009], [0.565, 0.0086], [0.74, 0.0092], [0.87, 0.0104], [1, 0.0118]];
const on = (L, u) => { let i = 0; while (i < L.length - 2 && u > L[i + 1][0]) i++; const [a, b] = [L[i], L[i + 1]], s = (j) => j < 0 || j > L.length - 2 ? null : (L[j + 1][1] - L[j][1]) / (L[j + 1][0] - L[j][0]), k = s(i), h = b[0] - a[0], v = Math.max(0, Math.min(1, (u - a[0]) / h)), m0 = ((s(i - 1) ?? k) + k) / 2, m1 = ((s(i + 1) ?? k) + k) / 2, v2 = v * v, v3 = v2 * v; return (2 * v3 - 3 * v2 + 1) * a[1] + (v3 - 2 * v2 + v) * h * m0 + (3 * v2 - 2 * v3) * b[1] + (v3 - v2) * h * m1; };
// strips along the blade, each side: edge bevel, flat, swedge; and the back. Normals: smooth along it, hard across it
function hawk(K, m, dim, hq) {
  const n = hq ? 64 : 9, T = 0.0019, R = [];
  for (let i = 0; i <= n; i++) {
    const u = -0.1 + 1.1 * i / n, back = on(BACK, u), sw = u < 0.2 ? back : Math.min(back, on(SWEDGE, u)), gr = Math.min(sw, on(GRIND, u)), end = Math.min(1, 0.08 + 3 * (1 - u)), q = (u - 0.05) / 0.065;
    const bite = hq && q > 0 && q < 5.5 ? 0.0014 * Math.sin(Math.PI * (q % 1)) * Math.min(1, 1.3 - q / 5.5) : 0;   // the scallops
    R.push({ y: Y0 + u * LEN, e: Math.min(gr, on(EDGE, u) + bite), gr, sw, back, t: T * end, tb: T * end * (u < 0.2 ? 1 : Math.max(0.2, 1 - (u - 0.2) * 14)) });
  }
  const strip = (f, s, mt = m) => {
    const P = [], U = [], I = []; for (const r of R) for (const [x, z] of f(r)) { P.push(x * s, r.y, z); U.push((r.y - Y0) / LEN, (z + 0.0134) / 0.0285); }
    for (let i = 0; i < n; i++) { const a = 2 * i, q = [a, a + 2, a + 1, a + 1, a + 2, a + 3]; I.push(...(s > 0 ? q : q.reverse())); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const o = new THREE.Mesh(g, mt); o.castShadow = !hq; K.obj.add(o);
  };
  for (const s of [1, -1]) { strip(r => [[0, r.e], [r.t, r.gr]], s); strip(r => [[r.t, r.gr], [r.t, r.sw]], s, dim); strip(r => [[r.t, r.sw], [r.tb, r.back]], s); }
  strip(r => [[r.tb, r.back], [-r.tb, r.back]], 1);
}
// the handle seen from its side [z, y]: a notch for the index finger, belly, flared end
const SIDE = [[-0.0073, 0.0565], [-0.0106, 0.0525], [-0.0112, 0.046], [-0.0089, 0.0385], [-0.0075, 0.031], [-0.008, 0.0235], [-0.0088, 0.014], [-0.0083, 0.0042], [-0.0075, -0.0058], [-0.0077, -0.0146], [-0.0094, -0.0225], [-0.0105, -0.0274], [-0.0091, -0.031], [-0.0046, -0.0326], [0.0046, -0.0323], [0.0091, -0.0303], [0.0097, -0.0244], [0.0083, -0.0146], [0.0083, -0.003], [0.0088, 0.014], [0.0091, 0.032], [0.0109, 0.044], [0.0105, 0.052], [0.0069, 0.0565]];
const oval = (z, y, a, b, n = 14) => Array.from({ length: n }, (_, i) => { const w = 2 * Math.PI * i / n; return [z + a * Math.cos(w), y + b * Math.sin(w)]; });
// tiger tooth: bright gold, thin amber stripes that start at the back and at the edge and run out to a point. The flat between the ground faces: a little darker
let gold, dim;
function paint(hq) {
  if (!hq) return [mat('#dba638'), mat('#b98425')]; if (gold) return [gold, dim];
  try {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 512, 40); let q = 11; const r = () => (q = q * 16807 % 2147483647) / 2147483647;
    for (const [a, col] of [[0, '#eab03a'], [0.35, '#f7cd55'], [0.6, '#eeb53c'], [1, '#fad868']]) g.addColorStop(a, col); c.fillStyle = g; c.fillRect(0, 0, 512, 128);
    for (let x = -10, i = 0; x < 520; x += 9 + 7 * r(), i++) {
      const up = i % 2, L = 60 + 62 * r(), y0 = up ? 128 : 0, y = (k) => up ? 128 - L * k : L * k, w = 2 + 3 * r(), d = 16 + 14 * r(), b = 7 * (r() - 0.5);
      c.fillStyle = r() > 0.3 ? 'rgba(176,92,12,.62)' : 'rgba(120,56,8,.6)'; c.beginPath(); c.moveTo(x - w, y0); c.bezierCurveTo(x + d * 0.2 - w, y(0.35), x + d * 0.7 + b, y(0.6), x + d, y(1)); c.bezierCurveTo(x + d * 0.7 + b + w, y(0.6), x + d * 0.2 + w, y(0.35), x + w, y0); c.fill();
    }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; gold = material('#ffffff', 0.26, 0.72, { map });
  } catch { gold = material('#e2b044', 0.26, 0.72); }
  dim = gold.clone(); dim.color.set('#d2b88e'); dim.roughness = 0.34; return [gold, dim];
}
export function build(g, hq) {
  const { B: ALL, P } = knife(g, hq), B = ALL.group(0, 0, 0), [tiger, flat] = paint(hq), G10 = P.M('#4d5633', 'polymer'), cut = P.M('#2e3420', 'polymer'), liner = P.M('#3a3e44', 'metal'), bolt = P.M('#a4a9af', 'steel');
  B.obj.scale.set(1, BIG, BIG); B.obj.position.y = LOW;
  // liners and scales, on both sides of the slot for the blade
  const grown = SIDE.map(([z, y]) => [z * 1.045, y + (y > 0 ? 0.0004 : -0.0012)]), slot = oval(0.0058, 0.0375, 0.0027, 0.0072), eye = oval(0, -0.0287, 0.0021, 0.0021, 10);
  for (const s of [-1, 1]) {
    B.profile(liner, grown, 0.0014, s * 0.0031, 0.0003, hq ? [slot, eye] : []);
    B.profile(G10, SIDE, 0.0040, s * 0.0055, 0.0024, hq ? [slot, eye] : [], { exact: true });
    B.cylinder(bolt, 0.0031, 0.0034, 0.0016, s * 0.0081, PIN[0], PIN[1], 'x', 18);
    B.fine(() => {
      B.cylinder(P.black, 0.0014, 0.0014, 0.0004, s * 0.0089, PIN[0], PIN[1], 'x', 6);
      B.cylinder(bolt, 0.0022, 0.0026, 0.0062, s * 0.0058, 0.0408, 0.0058, 'x', 16);   // the lock's stud, at the top of its slot
      B.cylinder(P.black, 0.0016, 0.0016, 0.0005, s * 0.0078, 0.0525, 0.0062, 'x', 10);
      for (let i = 0; i < 6; i++) { const y = 0.0245 - i * 0.0074 - (i > 3 ? 0.003 : 0), w = 0.0092 - 0.0003 * i, o = B.box(cut, 0.0007, 0.0022, w, s * 0.00775, y, 0.0004, 0); o.rotation.x = -0.32; for (const e of [-1, 1]) B.cylinder(cut, 0.0011, 0.0011, 0.0007, s * 0.00775, y - e * Math.sin(-0.32) * w / 2, 0.0004 + e * Math.cos(0.32) * w / 2, 'x', 10); }   // grooves
      for (const [y, z] of [[0.0025, 0.0072], [-0.0232, 0.0002]]) { B.cylinder(P.black, 0.0019, 0.0019, 0.0005, s * 0.0078, y, z, 'x', 12); B.cylinder(liner, 0.0012, 0.0012, 0.0006, s * 0.0079, y, z, 'x', 6); }
    });
  }
  B.box(liner, 0.0048, 0.058, 0.0034, 0, -0.0005, 0.0081);   // the back spacer
  B.fine(() => { for (let i = 0; i < 6; i++) B.box(P.steel, 0.0052, 0.0012, 0.0026, 0, 0.0265 - i * 0.0024, 0.0090); });
  // the blade, about the pivot
  const F = B.group(0, PIN[0], PIN[1], { abs: true }), at = new THREE.Vector3(0, PIN[0], PIN[1]);
  { const o = F.obj, K = { obj: new THREE.Group() }; hawk(K, tiger, flat, hq); for (const m of [...K.obj.children]) { m.position.copy(at).negate(); o.add(m); } }
  F.cylinder(tiger, 0.0085, 0.0085, 0.0038, 0, PIN[0], PIN[1], 'x', 20);
  F.cylinder(bolt, 0.0017, 0.0017, 0.0098, 0, 0.0635, 0.0096, 'x', 12);   // thumb stud
  F.fine(() => {
    for (const s of [-1, 1]) F.cylinder(bolt, 0.0024, 0.0021, 0.0014, s * 0.0046, 0.0635, 0.0096, 'x', 14);
    const ink = P.M('#e9e4d4', 'paint'); for (const [R, a, r] of [[0.0044, 4.4, 0.6], [0.0031, 4.6, -1.2], [0.0015, 6.3, 0]]) { const o = F.mesh(new THREE.TorusGeometry(R, 0.0004, 4, 24, a), ink, -0.00195, 0.0715, 0.0057); o.scale.z = 0.2; o.rotation.set(r, Math.PI / 2, 0, 'YXZ'); }
    for (let i = 0; i < 9; i++) if (i !== 4) F.box(ink, 0.0002, 0.0011, 0.0016, 0.00195, 0.0665 + i * 0.0016, 0.0060);
  });
  return done(ALL, [(Y0 + LEN) * BIG + LOW, 0.0118 * BIG], { d: 0.026, w: 0.0168 }, { pivot: [0, PIN[0] * BIG + LOW, PIN[1] * BIG], parts: { blade: F.obj, body: B.obj } });   // (body never moves by itself: listed so that models.js merges it)
}

// after CS2 (CgZXBBJnqkk: draw 250.3 to 251.05 s, inspect 261.87 to 271.3 s without its second round; one round only: d2PTSb3PBOQ, 285.45 to 291.1 s). Every key puts the
// blade's root and its point where they are in the video. The draw: closed between the thumb and the arched index finger, a flick throws the blade out over the front, the
// knife rolls over into the fist. The inspect: the side with the palm, over the blade's back to the other side, and back again. The attacks are the shared ones (checked: 253.3, 254.5, 258.05 s)
const REST = { at: [.183, -.085, -.358], b: [-.921, .373, -.11], c: [.299, .498, -.814], e: [.56, -.46, .69] };
export const view = { moves: {
  rest: REST, pivot: [0, 0.021, 0],
  fingers: {
    wrap: { index: [56, 72, 40], middle: [62, 74, 44], ring: [70, 64, 42], pinky: [79, 46, 30], thumb: [-16, 0, 6, 12, 14] },   // closed, the thumb up beside the back of the handle
    pinch: { index: [34, 52, 36], middle: [40, 72, 42], ring: [52, 76, 40], pinky: [60, 80, 42], thumb: [-14, 0, 10, 14, 16] },   // the draw: the handle between the thumb and the arched index finger
  },
  draw: { dur: 0.76, cues: [[0.2, 'knifeflip'], [0.31, 'knifecatch']],
    hand: [
      [0, { at: [.159, -.305, -.282], b: [-.919, -.2, -.34], c: [.174, .568, -.805], e: [.8, -.34, .5] }],
      [0.04, { at: [.145, -.209, -.282], b: [-.919, -.2, -.34], c: [.174, .568, -.805], e: [.8, -.34, .5] }],
      [0.08, { at: [.136, -.164, -.282], b: [-.923, -.181, -.341], c: [.184, .57, -.801], e: [.8, -.34, .5] }],
      [0.12, { at: [.132, -.121, -.281], b: [-.93, -.14, -.34], c: [.204, .574, -.793], e: [.8, -.34, .5] }],
      [0.165, { at: [.135, -.090, -.282], b: [-.952, -.05, -.301], c: [.219, .574, -.789], e: [.8, -.34, .5] }],
      [0.19, { at: [.140, -.060, -.281], b: [-.953, .04, -.301], c: [.269, .572, -.775], e: [.8, -.34, .5] }],
      [0.21, { at: [.152, -.034, -.284], b: [-.939, .162, -.303], c: [.343, .467, -.815], e: [.76, -.42, .5] }],
      [0.225, { at: [.167, -.025, -.285], b: [-.895, .325, -.305], c: [.419, .378, -.826], e: [.66, -.55, .51] }],
      [0.245, { at: [.186, -.025, -.285], b: [-.805, .523, -.282], c: [.493, .324, -.808], e: [.6, -.6, .51] }],
      [0.26, { at: [.186, -.028, -.281], b: [-.741, .611, -.28], c: [.557, .326, -.764], e: [.58, -.63, .51] }],
      [0.28, { at: [.185, -.033, -.278], b: [-.693, .663, -.281], c: [.613, .337, -.715], e: [.52, -.68, .52] }],
      [0.3, { at: [.185, -.041, -.278], b: [-.629, .731, -.264], c: [.643, .299, -.705], e: [.52, -.68, .52] }],
      [0.32, { at: [.180, -.051, -.261], b: [-.415, .769, -.485], c: [.81, .069, -.583], e: [.52, -.68, .52] }],
      [0.345, { at: [.170, -.035, -.250], b: [-.317, .7, -.639], c: [.891, -.011, -.455], e: [.52, -.68, .52] }],
      [0.37, { at: [.166, -.052, -.247], b: [-.265, .672, -.691], c: [.919, -.041, -.392], e: [.52, -.68, .52] }],
      [0.39, { at: [.174, -.047, -.256], b: [-.545, .612, -.573], c: [.779, .115, -.617], e: [.52, -.68, .52] }],
      [0.42, { at: [.177, -.025, -.266], b: [-.694, .439, -.571], c: [.685, .158, -.712], e: [.5, -.62, .6] }],
      [0.46, { at: [.175, -.046, -.277], b: [-.725, .388, -.569], c: [.672, .216, -.708], e: [.5, -.62, .6] }],
      [0.5, { at: [.175, -.065, -.287], b: [-.753, .4, -.522], c: [.65, .33, -.684], e: [.52, -.55, .65] }],
      [0.54, { at: [.173, -.071, -.305], b: [-.782, .37, -.502], c: [.622, .4, -.674], e: [.56, -.46, .69] }],
      [0.58, { at: [.190, -.084, -.331], b: [-.774, .483, -.41], c: [.609, .389, -.691], e: [.56, -.46, .69] }],
      [0.62, { at: [.180, -.082, -.352], b: [-.915, .321, -.246], c: [.383, .496, -.779], e: [.56, -.46, .69] }],
      [0.67, { at: [.176, -.090, -.356], b: [-.929, .354, -.104], c: [.296, .545, -.784], e: [.56, -.46, .69] }],
      [0.76, REST],
    ],
    parts: { blade: [[0, -3.14], [0.214, -3.14], [0.236, -2.35], [0.252, -1.7], [0.268, -1.25], [0.285, -0.62], [0.3, -0.12], [0.312, 0]] },
    roll: [[0, 0.295], [0.04, 0.295], [0.08, 0.295], [0.12, 0.298], [0.165, 0.3], [0.19, 0.305], [0.21, 0.3], [0.225, 0.3], [0.245, 0.302], [0.26, 0.3], [0.28, 0.305], [0.3, 0.262], [0.32, 0.244], [0.345, 0.242], [0.37, 0.235], [0.39, 0.216], [0.42, 0.191], [0.46, 0.16], [0.5, 0.116], [0.54, 0.039], [0.58, 0.016], [0.62, 0], [0.67, 0], [0.76, 0]],
    turn: [[0, 0], [0.37, 0], [0.39, -0.058], [0.42, -0.095], [0.46, -0.108], [0.5, -0.104], [0.54, -0.069], [0.58, 0], [0.76, 0]],
    shift: [[0, [0, 0.035, 0]], [0.37, [0, 0.035, 0]], [0.39, [0, 0.0326, 0]], [0.42, [0, 0.029, 0]], [0.46, [0, 0.0207, 0]], [0.5, [0, 0.0125, 0]], [0.54, [0, 0.0052, 0]], [0.58, [0, 0, 0]], [0.76, [0, 0, 0]]],
    fingers: [[0, 'pinch'], [0.36, 'pinch'], [0.56, 'fist']] },
  inspect: { dur: 5.95, stay: 1.33, fingers: [[0, 'fist'], [0.04, 'fist'], [0.36, 'wrap'], [5.3, 'wrap'], [5.62, 'fist']],
    shift: [[0, [0, 0, 0]], [0.08, [0, 0.002, 0]], [0.33, [0, 0.023, -0.005]], [5.35, [0, 0.023, -0.005]], [5.58, [0, 0.002, 0]], [5.7, [0, 0, 0]], [5.95, [0, 0, 0]]],
    hand: [
      [0, REST],
      [0.08, { at: [.192, -.090, -.357], b: [-.841, .522, -.145], c: [.391, .401, -.828], e: [.56, -.46, .69] }],
      [0.13, { at: [.204, -.095, -.359], b: [-.79, .594, -.154], c: [.396, .3, -.868], e: [.54, -.5, .67] }],
      [0.23, { at: [.206, -.114, -.348], b: [-.475, .858, -.195], c: [.326, -.035, -.945], e: [.48, -.62, .6] }],
      [0.33, { at: [.208, -.130, -.329], b: [-.067, .946, -.318], c: [.103, -.311, -.945], e: [.4, -.75, .52] }],
      [0.43, { at: [.191, -.132, -.331], b: [.16, .922, -.352], c: [-.294, -.296, -.909], e: [.4, -.82, .42] }],
      [0.53, { at: [.157, -.127, -.304], b: [.275, .78, -.563], c: [-.683, -.254, -.685], e: [.42, -.84, .34] }],
      [0.63, { at: [.132, -.121, -.301], b: [.323, .694, -.643], c: [-.858, -.073, -.509], e: [.42, -.84, .34] }],
      [0.73, { at: [.109, -.105, -.300], b: [.315, .662, -.681], c: [-.947, .165, -.277], e: [.42, -.84, .34] }],
      [0.93, { at: [.107, -.098, -.303], b: [.276, .706, -.653], c: [-.961, .207, -.182], e: [.42, -.84, .34] }],
      [1.33, { at: [.104, -.093, -.301], b: [.264, .691, -.673], c: [-.964, .207, -.165], e: [.42, -.84, .34] }],
      [1.6, { at: [.108, -.097, -.300], b: [.282, .68, -.677], c: [-.959, .169, -.229], e: [.42, -.84, .34] }],
      [1.82, { at: [.129, -.106, -.302], b: [.297, .718, -.629], c: [-.886, -.038, -.462], e: [.42, -.84, .34] }],
      [2, { at: [.148, -.107, -.300], b: [.272, .785, -.556], c: [-.689, -.245, -.682], e: [.42, -.84, .34] }],
      [2.13, { at: [.167, -.099, -.308], b: [.192, .887, -.419], c: [-.269, -.363, -.892], e: [.4, -.84, .38] }],
      [2.33, { at: [.178, -.080, -.296], b: [-.202, .969, -.14], c: [.375, -.055, -.925], e: [.34, -.82, .46] }],
      [2.53, { at: [.161, -.080, -.277], b: [-.282, .947, -.154], c: [.693, .09, -.715], e: [.3, -.82, .48] }],
      [2.8, { at: [.165, -.075, -.270], b: [-.361, .918, -.162], c: [.793, .211, -.571], e: [.26, -.84, .48] }],
      [3.3, { at: [.168, -.078, -.272], b: [-.353, .924, -.147], c: [.778, .203, -.595], e: [.26, -.84, .48] }],
      [3.5, { at: [.175, -.080, -.281], b: [-.272, .946, -.179], c: [.612, .026, -.79], e: [.3, -.82, .48] }],
      [3.7, { at: [.183, -.099, -.304], b: [0, .976, -.219], c: [.088, -.219, -.972], e: [.34, -.82, .46] }],
      [3.8, { at: [.183, -.102, -.317], b: [.114, .959, -.258], c: [-.217, -.23, -.949], e: [.38, -.84, .4] }],
      [3.93, { at: [.165, -.102, -.309], b: [.274, .887, -.373], c: [-.522, -.188, -.832], e: [.42, -.84, .34] }],
      [4.13, { at: [.145, -.102, -.310], b: [.298, .813, -.5], c: [-.79, -.083, -.607], e: [.42, -.84, .34] }],
      [4.33, { at: [.125, -.100, -.310], b: [.256, .785, -.564], c: [-.946, .084, -.312], e: [.42, -.84, .34] }],
      [4.55, { at: [.107, -.099, -.309], b: [.256, .763, -.594], c: [-.966, .182, -.183], e: [.42, -.84, .34] }],
      [4.9, { at: [.101, -.093, -.302], b: [.286, .691, -.664], c: [-.958, .223, -.18], e: [.42, -.84, .34] }],
      [5.05, { at: [.102, -.093, -.299], b: [.295, .663, -.688], c: [-.956, .202, -.215], e: [.42, -.84, .34] }],
      [5.15, { at: [.108, -.097, -.295], b: [.285, .624, -.728], c: [-.954, .112, -.278], e: [.42, -.84, .34] }],
      [5.25, { at: [.134, -.116, -.293], b: [.329, .617, -.715], c: [-.829, -.175, -.532], e: [.42, -.84, .34] }],
      [5.35, { at: [.178, -.137, -.316], b: [.249, .793, -.556], c: [-.469, -.403, -.786], e: [.42, -.78, .46] }],
      [5.43, { at: [.217, -.122, -.356], b: [-.154, .988, .031], c: [.014, .034, -.999], e: [.44, -.7, .56] }],
      [5.5, { at: [.189, -.112, -.348], b: [-.54, .835, -.106], c: [.362, .117, -.925], e: [.52, -.56, .64] }],
      [5.55, { at: [.176, -.097, -.348], b: [-.873, .479, -.085], c: [.327, .448, -.832], e: [.56, -.46, .69] }],
      [5.62, { at: [.157, -.097, -.359], b: [-.947, .318, -.04], c: [.217, .543, -.811], e: [.56, -.46, .69] }],
      [5.7, { at: [.167, -.085, -.359], b: [-.949, .307, -.067], c: [.23, .533, -.815], e: [.56, -.46, .69] }],
      [5.8, { at: [.178, -.078, -.359], b: [-.94, .328, -.095], c: [.262, .515, -.816], e: [.56, -.46, .69] }],
      [5.95, REST],
    ] },
} };
