// Incendiary grenade (CT): the AN-M14 as a plain red tin with rolled rims, dark stencilled lettering and paint chipped to the
// bare metal; a black neck, the light cast fuze head with its hinge ears and sheet cover, the spoon lever that lies along the
// side down to the lower third, and the big round pull ring. 0.144 m tall, 57 mm thick (measured from the CS:GO model).
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';
import { strip } from './nades_util.js';
import { SCREEN } from '../knifehold.js';
import { FINGERS, DRAW, PIN, THROW, LOB } from '../nadehold.js';

export const dims = { height: 0.144, diameter: 0.057 };

const R = 0.0285, Y0 = -0.0685, Y1 = 0.0405;   // the tin: radius, bottom, top

// the tin's paint, once round the body (u = 0 at the lever, both halves carry the lettering), and how bare each spot is.
// One pair of textures, shared by both quality levels
let paint;
function tin(hq) {
  if (paint === undefined) {
    try {
      const W = 1024, H = 624, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
      const cv = make(), mv = make(), c = cv.getContext('2d'), m = mv.getContext('2d'); let s = 41;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      c.fillStyle = '#8a383b'; c.fillRect(0, 0, W, H); m.fillStyle = '#00a000'; m.fillRect(0, 0, W, H);   // (green: roughness, blue: metalness)
      for (let i = 0; i < 90; i++) {   // faded and grubby patches
        const x = rnd() * W, y = rnd() * H, q = 30 + rnd() * 90, col = rnd() < 0.5 ? '206,96,92' : '60,12,18', a = 0.03 + rnd() * 0.06;
        for (const o of [-W, 0, W]) { const g = c.createRadialGradient(x + o, y, 0, x + o, y, q); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x + o - q, y - q, q * 2, q * 2); }
      }
      c.fillStyle = 'rgba(28,14,18,0.84)'; c.textBaseline = 'middle';
      for (const half of [0, W / 2]) {
        const line = (text, y, px, x, w) => { c.save(); c.font = `bold ${px}px Arial, Helvetica, sans-serif`; c.translate(half + x, y * H); c.scale(w / c.measureText(text).width, 1); c.fillText(text, 0, 0); c.restore(); };
        line('AN-M 14', 0.2, 122, 58, 420);
        line('GRENADE, HAND', 0.337, 56, 92, 330);
        line('INCENDIARY', 0.447, 54, 92, 236);
        line('TH14-6', 0.553, 50, 92, 118);
        line('TAC-1-83', 0.868, 50, 92, 214);
      }
      const chip = (x, y, w, h) => {
        const n = 9 + (rnd() * 5 | 0), P = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, q = 0.55 + rnd() * 0.6; return [Math.cos(a) * w * q, Math.sin(a) * h * q]; });
        const draw = (g, k, fill, dx = 0, dy = 0) => { g.fillStyle = fill; g.beginPath(); for (const p of P) g.lineTo(x + dx + p[0] * k, y + dy + p[1] * k); g.closePath(); g.fill(); };
        draw(c, 1.16, 'rgba(178,84,82,0.9)'); draw(c, 1, '#8d9498'); draw(c, 0.86, '#ccd6db', 0.8, 1);   // lifted paint, the edge, bare metal
        draw(m, 1, '#005cb0');
      };
      for (const [x, y, w, h] of [[248, 0.60, 22, 44], [262, 0.66, 11, 22], [232, 0.105, 13, 17], [92, 0.075, 9, 8], [330, 0.3, 8, 10], [430, 0.86, 9, 13], [150, 0.955, 12, 7], [395, 0.47, 5, 7],
        [742, 0.5, 15, 30], [770, 0.41, 8, 12], [620, 0.72, 11, 16], [668, 0.09, 12, 14], [880, 0.24, 9, 9], [905, 0.64, 13, 22], [830, 0.93, 16, 9], [575, 0.4, 6, 9], [20, 0.8, 9, 14], [505, 0.12, 8, 10]]) chip(x, y * H, w, h);
      for (let i = 0; i < 70; i++) { const q = 1 + rnd() * rnd() * 4; chip(rnd() * W, rnd() * H, q, q * (0.7 + rnd() * 0.8)); }
      for (let i = 0; i < 46; i++) { const y = rnd() < 0.5 ? 4 + rnd() * 7 : H - 4 - rnd() * 8; chip(rnd() * W, y, 3 + rnd() * 9, 2 + rnd() * 3); }   // worn rims
      for (let i = 0; i < 30; i++) { const x = rnd() * W, y = rnd() * H; c.strokeStyle = `rgba(${rnd() < 0.5 ? '230,150,145' : '80,20,26'},${0.15 + rnd() * 0.25})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 60); c.stroke(); }
      const map = new THREE.CanvasTexture(cv), rough = new THREE.CanvasTexture(mv);
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = rough.wrapS = THREE.RepeatWrapping;
      paint = { hq: new THREE.MeshStandardMaterial({ map, roughnessMap: rough, metalnessMap: rough, roughness: 0.72, metalness: 1 }), low: new THREE.MeshLambertMaterial({ map, color: new THREE.Color().setScalar(1.35) }) };
    } catch { paint = null; }   // no DOM
  }
  return paint ? paint[hq ? 'hq' : 'low'] : null;
}

// bare metal of the fuze: smooth, with dull stains and bright rubbed spots (one small shared texture)
let stain; const metals = new Map();
export function metal(P, color, roughness, low = color) {
  if (!P.hq) return P.M(low);
  if (stain === undefined) {
    try {
      const Q = 256, cv = document.createElement('canvas'); cv.width = cv.height = Q;
      const c = cv.getContext('2d'); let s = 5;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      c.fillStyle = '#dadada'; c.fillRect(0, 0, Q, Q);
      for (let i = 0; i < 260; i++) {
        const x = rnd() * Q, y = rnd() * Q, q = 3 + rnd() * rnd() * 34, v = rnd() < 0.45 ? 255 : 70, a = 0.03 + rnd() * 0.08;
        for (const ox of [-Q, 0, Q]) for (const oy of [-Q, 0, Q]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x + ox - q, y + oy - q, q * 2, q * 2); }
      }
      stain = new THREE.CanvasTexture(cv);
      stain.wrapS = stain.wrapT = THREE.RepeatWrapping; stain.repeat.set(24, 24); stain.colorSpace = THREE.SRGBColorSpace;
    } catch { stain = null; }   // no DOM
  }
  if (!metals.has(color)) metals.set(color, new THREE.MeshStandardMaterial({ color, map: stain, roughness, metalness: 0.75 }));
  return metals.get(color);
}

// turned part along Y: [[radius, y], ...] from the bottom to the top; faces that meet at a sharp angle keep their edge.
// uv = 'wrap': u once round the body from the lever (+X), v along its height
export function turned(K, mat, key, pts, sides, wrap = false, x = 0, z = 0) {
  const n = K.hq ? sides : 10;
  const geo = K.geo(`incTurn:${key}:${n}`, () => {
    const pos = [], nor = [], uv = [], N = pts.slice(1).map((p, i) => { const dx = p[0] - pts[i][0], dy = p[1] - pts[i][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const at = (i, f) => { const o = [0, 0]; for (const k of [i - 1, i]) if (N[k] && N[k][0] * N[f][0] + N[k][1] * N[f][1] > 0.78) { o[0] += N[k][0]; o[1] += N[k][1]; } const l = Math.hypot(...o); return [o[0] / l, o[1] / l]; };
    const put = (i, f, j) => { const t = j / n * 2 * Math.PI, c = Math.cos(t), s = -Math.sin(t), [r, y] = pts[i], [a, b] = at(i, f); pos.push(c * r, y, s * r); nor.push(c * a, b, s * a); uv.push(j / n, (y - Y0) / (Y1 - Y0)); };
    for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < n; j++) {
      if (pts[i][0] > 1e-6) { put(i, i, j); put(i, i, j + 1); put(i + 1, i, j + 1); }
      if (pts[i + 1][0] > 1e-6) { put(i, i, j); put(i + 1, i, j + 1); put(i + 1, i, j); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (!wrap) return boxUV(g);
    for (let i = 0; i < nor.length; i += 3) if (Math.abs(nor[i + 1]) > 0.9) { g.attributes.uv.setXY(i / 3, 0.385 + pos[i] * 1.4, 0.3 + pos[i + 2] * 2.2); }   // lid and bottom: plain paint from between the lines
    return g;
  });
  return K.mesh(geo, mat, x, 0, z);
}

// flat plate in the X / Y plane with rounded edges, `d` deep along Z
export function plate(K, mat, pts, d, z, bevel = 0.0005) {
  const bv = K.hq ? bevel : 0;
  const geo = K.geo('incPlate' + d + pts.join(';'), () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, bv - d / 2);
    return boxUV(g);
  });
  return K.mesh(geo, mat, 0, 0, z);
}

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { inset } = P;
  const red = tin(hq) || P.M('#9c4042', 'paint'), black = P.M('#26282b', 'paint'), cast = metal(P, '#adb5b9', 0.46, '#8f9395'), sheet = metal(P, '#979ea2', 0.4, '#7f8386'), bright = metal(P, '#d2d5d7', 0.28, '#a4a8ab');

  // the tin: one skin from the dished bottom over the two rolled rims to the dished lid
  turned(N, red, 'tin', hq ? [[0, Y0 + 0.0022], [R - 0.0032, Y0 + 0.0022], [R - 0.0026, Y0 + 0.0006], [R - 0.0015, Y0], [R - 0.0003, Y0 + 0.0006], [R + 0.0002, Y0 + 0.0018], [R - 0.0002, Y0 + 0.0034], [R - 0.0005, Y0 + 0.004], [R - 0.0002, Y0 + 0.0046],
    [R - 0.0002, Y1 - 0.0064], [R - 0.0006, Y1 - 0.0057], [R - 0.0002, Y1 - 0.005], [R + 0.0002, Y1 - 0.0018], [R - 0.0003, Y1 - 0.0006], [R - 0.0015, Y1], [R - 0.0026, Y1 - 0.0006], [R - 0.0032, Y1 - 0.002], [0.0125, Y1 - 0.0012]]
    : [[0, Y0], [R, Y0], [R, Y1], [0.0125, Y1]], 44, true);

  // black flared neck, the bright washer under the head
  turned(N, black, 'neck', hq ? [[0.0162, Y1 - 0.002], [0.0158, Y1 - 0.0004], [0.0132, Y1 + 0.0014], [0.0112, Y1 + 0.0034], [0.0106, Y1 + 0.0056], [0.0106, Y1 + 0.0118]] : [[0.015, Y1], [0.0106, Y1 + 0.004], [0.0106, Y1 + 0.0118]], 26);
  N.fine(() => turned(N, bright, 'washer', [[0.0104, Y1 + 0.0098], [0.0119, Y1 + 0.0098], [0.0119, Y1 + 0.0112], [0.0104, Y1 + 0.0112]], 26));

  // cast head: round at the neck, growing into a box with rounded corners
  const HY = Y1 + 0.0116, TOP = 0.0705;
  const headGeo = N.geo('incHead', () => {
    const n = hq ? 28 : 8, rows = hq ? [[0, 0.0098, 0.0098, 2], [0.0007, 0.0108, 0.0106, 2.1], [0.004, 0.0111, 0.0106, 2.4], [0.009, 0.0117, 0.0107, 3.2], [0.0136, 0.0126, 0.0109, 4.5], [0.0168, 0.0133, 0.0111, 5.5], [0.0182, 0.0133, 0.0111, 5.5], [0.0186, 0.0129, 0.0107, 5]] : [[0, 0.0106, 0.0106, 2], [0.0186, 0.0132, 0.011, 5]];
    const pos = [], idx = [];
    for (const [y, a, b, e] of rows) for (let j = 0; j < n; j++) { const t = (j + 0.5) / n * 2 * Math.PI, c = Math.cos(t), s = -Math.sin(t), q = 2 / e; pos.push(Math.sign(c) * Math.abs(c) ** q * a - 0.0008 * y / 0.0186, HY + y, Math.sign(s) * Math.abs(s) ** q * b); }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); }
    const m = rows.length - 1; for (let j = 1; j + 1 < n; j++) idx.push(m * n, m * n + j, m * n + j + 1);
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
    return boxUV(G);
  });
  N.mesh(headGeo, cast);

  // the spoon: a sheet cover over the head with its side flanges, bent down over the shoulder and along the tin
  const W = 0.0135, LX = R + 0.0019, EDGE = [[-0.0135, TOP + 0.0004], [0.0135, TOP + 0.0004], [0.0185, TOP - 0.0022], [0.0232, TOP - 0.0098], [0.0282, TOP - 0.0205], [LX, Y1 - 0.001], [LX, -0.0285], [LX + 0.0008, -0.0335], [LX + 0.0032, -0.0368]];
  strip(N, sheet, hq ? EDGE : [EDGE[0], EDGE[2], EDGE[4], EDGE[5], EDGE[7]], W, 0.0011);
  N.fine(() => {
    N.box(sheet, 0.0265, 0.0011, 0.0232, -0.0004, TOP + 0.0004, 0, 0);
    for (const s of [-1, 1]) {
      // flange beside the head with its corner lug and two holes; the lever's own turned-down edges
      plate(N, sheet, [[-0.0142, TOP + 0.0009], [0.0148, TOP + 0.0009], [0.0172, TOP - 0.0016], [0.0166, TOP - 0.0062], [0.0128, TOP - 0.0072], [0.0098, TOP - 0.0034], [-0.0118, TOP - 0.0032], [-0.0142, TOP - 0.0044]], 0.0011, s * 0.0118);
      N.cylinder(inset, 0.0012, 0.0012, 0.0004, 0.0062, TOP - 0.0014, s * 0.01238, 'z', 10);
      N.cylinder(inset, 0.0012, 0.0012, 0.0004, -0.0085, TOP - 0.0014, s * 0.01238, 'z', 10);
      plate(N, sheet, [[0.0172, TOP - 0.0012], [0.0236, TOP - 0.0104], [0.0286, TOP - 0.0212], [LX + 0.0004, Y1 - 0.0012], [LX + 0.0004, -0.028], [LX - 0.0011, -0.0268], [LX - 0.0011, Y1 + 0.0012], [0.0268, TOP - 0.0212], [0.0218, TOP - 0.0112], [0.0158, TOP - 0.004]], 0.0009, s * (W / 2 - 0.0002), 0.0002);
    }
    N.box(sheet, 0.0009, 0.05, 0.0042, LX + 0.0006, 0.003, 0, 0);   // pressed stiffening rib
  });

  // hinge at the back of the head: two ears and the striker's axle with its rolled ends
  for (const s of hq ? [-1, 1] : [0]) plate(N, cast, [[-0.0105, TOP - 0.0062], [-0.0148, TOP - 0.0052], [-0.0192, TOP - 0.0054], [-0.0204, TOP - 0.0026], [-0.0188, TOP + 0.0002], [-0.0158, TOP + 0.0016], [-0.0105, TOP + 0.0012]], hq ? 0.0032 : 0.018, s * 0.0074);
  N.fine(() => {
    N.cylinder(bright, 0.0016, 0.0016, 0.0226, -0.0176, TOP - 0.0022, 0, 'z', 12);
    N.cylinder(sheet, 0.0027, 0.0027, 0.0106, -0.0176, TOP - 0.0022, 0, 'z', 14);
    for (const s of [-1, 1]) N.cylinder(sheet, 0.0024, 0.0024, 0.0012, -0.0176, TOP - 0.0022, s * 0.0109, 'z', 12);
  });

  // pull pin through the head (along Z), its loop and the big ring hanging in front on the lever's side
  const A = N.group(0.0125, TOP - 0.0075, 0);
  A.cylinder(bright, 0.0011, 0.0011, 0.0305, 0, 0, 0.0012, 'z', 8);
  A.fine(() => {
    A.torus(bright, 0.0023, 0.0009, 0.0004, -0.0016, 0.0158, 8, 14).rotation.y = Math.PI / 2 - 0.35;   // loop of the pin's end
    A.rod(bright, [[0, 0, -0.0135], [0.0008, 0.0012, -0.015], [0.0026, 0.0026, -0.0154]], 0.0007);
    A.rod(bright, [[0, 0, -0.0135], [-0.0006, -0.0014, -0.0152], [-0.002, -0.003, -0.0156]], 0.0007);
  });
  const ring = A.torus(bright, 0.0148, 0.00115, 0.0068, -0.0146, 0.0166, 8, 32); ring.rotation.set(0.1, -0.28, 0);
  if (hq) A.obj.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // first-person only: freed with the view model

  return {
    nade: N.obj, pin: A.obj,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}

// after CS2 (vzNhk6k3JS8: pin 819.44 s; zwgHbnEq2S8: inspects 191 and 200.6 s; throw and lob: nadehold.js)
const REST = { at: SCREEN(0.725, 0.835, 0.34), b: [-0.14, 0.97, -0.15], c: [-0.68, 0.03, -0.72], e: [0.62, -0.6, 0.5] };
const LID = { b: [-0.45, 0.42, 0.8], c: [-0.86, 0.2, -0.45], e: [0.78, -0.5, 0.38] }, HOOK = { z: [-0.86, -0.4, 0.3], k: [-0.1, 0.85, 0.5], e: [-0.8, -0.46, 0.38] };   // the pin: the lid to the eye; the left hand with its index finger through the ring
const TORN = { at: SCREEN(0.575, 0.72, 0.35), ...LID }, PULL = { at: SCREEN(0.525, 0.777, 0.347), ...HOOK };   // both hands the moment before the pin comes out (two keys of it, so that they move as one until then)
const PALM = { b: [-0.06, 0.87, -0.48], c: [-0.9, 0.12, -0.25], e: [0.72, -0.5, 0.48] };   // held up in the fingertips, the palm to the eye
const TOP = { b: [-0.08, 0.72, 0.68], c: [-0.92, 0.2, -0.3], e: [0.76, -0.45, 0.46] };   // the top to the eye, the back of the hand above it
const FLICK = { at: SCREEN(0.666, 0.676, 0.36), b: [-0.45, 0.4, 0.8], c: [-0.52, 0.61, -0.6], e: [0.6, -0.6, 0.52] };   // knocked over to the left: the lid looks at the eye
const SWING = { at: SCREEN(0.744, 0.741, 0.34), b: [0.57, 0.81, -0.08], c: [-0.49, 0.26, -0.83], e: [0.4, -0.75, 0.53] }, NOD = { at: SCREEN(0.709, 0.695, 0.35), b: [-0.26, 0.77, 0.58], c: [-0.37, 0.47, -0.8], e: [0.54, -0.63, 0.54] };   // ... and the two flicks after it
export const view = {
  hold: { knuckle: [0.07, 0.022, -0.012], dir: [0.15, 0.22, -1], idx: [0, 1, 0.22], thumb: { to: [-0.008, 0.028, 0.03], n: [-0.3, 0, -1], start: [-20, -20, 0, 20, 30] } },   // high up on the tin: the thumb under its upper rim
  moves: {
    rest: REST, throw: THROW, lob: LOB,
    fingers: { ...FINGERS, pinch: { index: [36, 44, 26], middle: [38, 46, 28], ring: [42, 50, 28], pinky: [48, 52, 30], thumb: [-4, -16, 0, 14, 24] } },
    draw: { dur: 0.55, hand: [
      ...DRAW.hand.slice(0, 4),
      [0.2, { at: SCREEN(0.62, 0.785, 0.34), b: [-0.3, 0.82, 0.48], c: [-0.92, -0.12, -0.38], e: [0.78, -0.5, 0.38] }],
      [0.25, { at: SCREEN(0.655, 0.765, 0.34), b: [-0.28, 0.9, 0.32], c: [-0.89, -0.12, -0.44], e: [0.74, -0.52, 0.42] }],
      [0.3, { at: SCREEN(0.69, 0.76, 0.34), b: [-0.26, 0.96, 0.12], c: [-0.85, -0.12, -0.5], e: [0.7, -0.55, 0.45] }],
      [0.35, { at: SCREEN(0.71, 0.77, 0.34), b: [-0.22, 0.97, -0.04], c: [-0.82, -0.08, -0.56], e: [0.66, -0.58, 0.48] }],
      [0.43, { at: SCREEN(0.722, 0.81, 0.34), b: [-0.16, 0.97, -0.13], c: [-0.73, 0.02, -0.68], e: [0.63, -0.6, 0.5] }],
      [0.55, REST]] },
    // the lid turns to the eye and the left hand, whose index finger goes through the ring; they sink together, then it is torn out
    pin: { dur: 1.08, pinOut: 0.52, hand: [
      [0, REST],
      [0.06, { at: SCREEN(0.67, 0.72, 0.35), b: [-0.2, 0.95, 0.12], c: [-0.82, 0, -0.58], e: [0.72, -0.55, 0.42] }],
      [0.13, { at: SCREEN(0.575, 0.67, 0.37), b: [-0.3, 0.82, 0.45], c: [-0.84, 0.02, -0.54], e: LID.e }],
      [0.24, { at: SCREEN(0.568, 0.67, 0.37), b: [-0.42, 0.62, 0.66], c: [-0.85, 0.1, -0.5], e: LID.e }],
      [0.36, { at: SCREEN(0.565, 0.695, 0.365), ...LID }],
      [0.46, { at: SCREEN(0.568, 0.73, 0.36), ...LID }],
      [0.51, TORN], [0.52, TORN],
      [0.57, { at: SCREEN(0.69, 0.77, 0.31), ...LID }],
      [0.62, { at: SCREEN(0.95, 0.95, 0.28), ...LID }],
      [0.7, { at: SCREEN(1.35, 1.2, 0.27), ...LID }],
      [1.08, { at: SCREEN(1.35, 1.2, 0.27), ...LID }]],
      left: { hand: [
        ...PIN.left.hand.slice(0, 3),
        [0.13, { at: SCREEN(0.529, 0.652, 0.359), ...HOOK }],
        [0.24, { at: SCREEN(0.521, 0.692, 0.361), ...HOOK }],
        [0.36, { at: SCREEN(0.517, 0.747, 0.362), ...HOOK }],
        [0.46, { at: SCREEN(0.52, 0.784, 0.357), ...HOOK }],
        [0.51, PULL], [0.52, PULL],
        [0.575, { at: SCREEN(0.38, 0.74, 0.33), z: [-0.72, -0.55, 0.42], k: [-0.2, 0.8, 0.55], e: [-0.72, -0.52, 0.46] }],
        [0.64, { at: SCREEN(0.215, 0.67, 0.33), z: [-0.55, -0.74, 0.4], k: [0.1, 0.5, 0.86], e: [-0.6, -0.68, 0.42] }],
        [0.74, { at: SCREEN(0.205, 0.67, 0.34), z: [-0.52, -0.76, 0.4], k: [0.4, 0.2, 0.88], e: [-0.58, -0.7, 0.42] }],
        [0.85, { at: SCREEN(0.285, 0.73, 0.34), z: [-0.5, -0.78, 0.4], k: [0.4, 0.2, 0.88], e: [-0.54, -0.74, 0.42] }],
        [0.95, { at: SCREEN(0.25, 0.91, 0.34), z: [-0.45, -0.8, 0.4], k: [0.5, 0.15, 0.85], e: [-0.5, -0.76, 0.42] }],
        [1.08, { at: SCREEN(0.21, 1.3, 0.34), z: [-0.4, -0.82, 0.4], k: [0.6, 0.1, 0.8], e: [-0.46, -0.78, 0.42] }]],
      fingers: [[0, 'flat'], [0.07, 'open'], [0.14, 'ring'], [0.56, 'ring'], [0.66, 'hook']] } },
    inspect: [
      // held up in the fingertips, then turned slowly: the ring, upright, the top, and back (F held: round and round)
      { dur: 5.6, loop: [0.95, 4.95], hand: [
        [0, REST],
        [0.12, { at: SCREEN(0.71, 0.825, 0.35), b: [-0.08, 0.98, -0.12], c: [-0.84, -0.02, -0.54], e: [0.66, -0.57, 0.49] }],
        [0.32, { at: SCREEN(0.645, 0.825, 0.38), ...PALM }],
        [0.5, { at: SCREEN(0.625, 0.82, 0.38), ...PALM }],
        [0.7, { at: SCREEN(0.617, 0.785, 0.38), ...PALM }],
        [0.95, { at: SCREEN(0.614, 0.768, 0.38), ...PALM }],
        [1.15, { at: SCREEN(0.613, 0.764, 0.38), ...PALM }],
        [1.35, { at: SCREEN(0.612, 0.762, 0.38), b: [-0.12, 0.92, -0.37], c: [-0.92, 0.08, -0.24], e: PALM.e }],
        [1.6, { at: SCREEN(0.608, 0.725, 0.38), b: [-0.12, 0.98, -0.12], c: [-0.95, 0, -0.18], e: PALM.e }],
        [1.9, { at: SCREEN(0.608, 0.69, 0.38), b: [-0.1, 0.99, 0.06], c: [-0.95, -0.05, -0.18], e: PALM.e }],
        [2.1, { at: SCREEN(0.63, 0.66, 0.38), b: [-0.16, 0.92, 0.36], c: [-0.94, 0, -0.24], e: TOP.e }],
        [2.3, { at: SCREEN(0.655, 0.63, 0.38), ...TOP }],
        [2.55, { at: SCREEN(0.672, 0.618, 0.38), ...TOP, b: [-0.06, 0.66, 0.75] }],
        [2.95, { at: SCREEN(0.68, 0.615, 0.38), ...TOP, b: [-0.05, 0.64, 0.77] }],
        [3.4, { at: SCREEN(0.668, 0.62, 0.38), ...TOP }],
        [3.65, { at: SCREEN(0.645, 0.64, 0.38), b: [-0.17, 0.87, 0.46], c: [-0.94, 0.05, -0.26], e: TOP.e }],
        [3.9, { at: SCREEN(0.624, 0.675, 0.38), b: [-0.15, 0.98, 0.1], c: [-0.95, -0.04, -0.2], e: PALM.e }],
        [4.1, { at: SCREEN(0.615, 0.725, 0.38), b: [-0.12, 0.97, -0.2], c: [-0.94, 0.04, -0.2], e: PALM.e }],
        [4.3, { at: SCREEN(0.615, 0.768, 0.38), ...PALM }],
        [4.6, { at: SCREEN(0.617, 0.778, 0.38), ...PALM }],
        [4.95, { at: SCREEN(0.614, 0.768, 0.38), ...PALM }],
        [5.12, { at: SCREEN(0.612, 0.755, 0.38), ...PALM }],
        [5.34, { at: SCREEN(0.71, 0.86, 0.35), b: [-0.06, 0.98, -0.18], c: [-0.82, 0.04, -0.52], e: [0.66, -0.57, 0.49] }],
        [5.6, REST]],
        roll: [[0.1, 0], [0.36, -0.2], [1.35, -0.2], [2.3, -0.32], [3.45, -0.32], [4.2, -0.2], [5.06, -0.2], [5.34, 0]],   // the lever stays in the palm, the ring in view
        shift: [[0.12, [0, 0, 0]], [0.34, [-0.01, 0.005, -0.015]], [1.2, [-0.01, 0.005, -0.015]], [1.75, [0, 0, 0]], [3.85, [0, 0, 0]], [4.25, [-0.01, 0.005, -0.015]], [5.06, [-0.01, 0.005, -0.015]], [5.3, [0, 0, 0]]],
        fingers: [[0, 'fist'], [0.1, 'fist'], [0.32, 'pinch'], [1.2, 'pinch'], [1.75, 'fist'], [3.85, 'fist'], [4.25, 'pinch'], [5.06, 'pinch'], [5.32, 'fist']] },
      // looked over, swung up to the right, then flicked over and back from the wrist, five times a second (F held: again and again)
      { dur: 2.8, loop: [1.3, 2.3], hand: [
        [0, REST],
        [0.1, { at: SCREEN(0.724, 0.802, 0.34), b: [-0.06, 0.99, -0.15], c: [-0.69, -0.15, -0.7], e: [0.6, -0.62, 0.5] }],
        [0.2, { at: SCREEN(0.727, 0.774, 0.33), b: [0.21, 0.97, -0.14], c: [-0.73, 0.06, -0.68], e: [0.54, -0.67, 0.48] }],
        [0.32, { at: SCREEN(0.726, 0.784, 0.33), b: [0.13, 0.98, -0.14], c: [-0.73, -0, -0.68], e: [0.56, -0.66, 0.49] }],
        [0.5, { at: SCREEN(0.7, 0.806, 0.335), b: [-0.02, 0.99, -0.15], c: [-0.7, -0.12, -0.7], e: [0.59, -0.62, 0.49] }],
        [0.7, { at: SCREEN(0.691, 0.824, 0.335), b: [-0.05, 0.99, -0.15], c: [-0.7, -0.14, -0.7], e: [0.6, -0.62, 0.5] }],
        [0.8, { at: SCREEN(0.698, 0.801, 0.32), b: [-0.05, 0.99, -0.15], c: [-0.7, -0.14, -0.7], e: [0.6, -0.62, 0.5] }],
        [0.9, { at: SCREEN(0.751, 0.713, 0.31), b: [0.21, 0.97, -0.14], c: [-0.73, 0.06, -0.68], e: [0.54, -0.67, 0.48] }],
        [1, { at: SCREEN(0.808, 0.614, 0.29), b: [0.5, 0.85, -0.15], c: [-0.71, 0.3, -0.64], e: [0.48, -0.74, 0.47] }],
        [1.1, { at: SCREEN(0.819, 0.648, 0.29), b: [0.6, 0.79, -0.15], c: [-0.67, 0.39, -0.63], e: [0.45, -0.76, 0.46] }],
        [1.2, FLICK],
        [1.3, SWING],
        [1.4, NOD],
        [1.5, { at: SCREEN(0.76, 0.736, 0.34), b: [0.31, 0.95, 0.02], c: [-0.35, 0.14, -0.92], e: [0.43, -0.7, 0.56] }],
        [1.6, { at: SCREEN(0.723, 0.684, 0.345), b: [-0.19, 0.84, 0.5], c: [-0.34, 0.42, -0.84], e: [0.52, -0.64, 0.55] }],
        [1.7, { at: SCREEN(0.759, 0.752, 0.34), b: [0.27, 0.96, 0.03], c: [-0.33, 0.13, -0.93], e: [0.43, -0.7, 0.57] }],
        [1.8, { at: SCREEN(0.733, 0.693, 0.345), b: [-0.19, 0.84, 0.5], c: [-0.34, 0.42, -0.84], e: [0.52, -0.64, 0.55] }],
        [1.9, { at: SCREEN(0.753, 0.75, 0.34), b: [0.24, 0.97, 0.04], c: [-0.31, 0.11, -0.94], e: [0.43, -0.69, 0.57] }],
        [2, { at: SCREEN(0.727, 0.699, 0.345), b: [-0.14, 0.89, 0.44], c: [-0.32, 0.38, -0.87], e: [0.51, -0.65, 0.55] }],
        [2.1, { at: SCREEN(0.757, 0.754, 0.34), b: [0.29, 0.96, 0.03], c: [-0.34, 0.13, -0.93], e: [0.43, -0.7, 0.56] }],
        [2.2, FLICK],
        [2.3, SWING],
        [2.4, NOD],
        [2.58, { at: SCREEN(0.728, 0.85, 0.34), b: [-0.1, 0.98, -0.12], c: REST.c, e: REST.e }],
        [2.8, REST]] },
    ],
  },
};
