// HE grenade, after CS2's M67: a smooth, dark olive steel ball (64 mm) with one painted yellow band round its middle, a short black collar, the dark
// cast fuze head with its hinge, the thin spoon lever that hugs the ball down to below the band, and the big pull ring beside the head.
//
// userData contract (see nades_util.js): nade = the whole grenade, pin = pull pin + ring.
import * as THREE from 'three';
import { makeKit, palette, boxUV } from './geom.js';
import { strip } from './nades_util.js';
import { metal, plate, turned } from './incgrenade.js';
import { SCREEN } from '../knifehold.js';
import { REST, PALM, FINGERS, DRAW, PIN, THROW, LOB } from '../nadehold.js';

const R = 0.0322, C = -0.0085, TOP = 0.0505;   // the ball: radius, height of its centre; the top of the fuze head
export const dims = { height: TOP + 0.002 - (C - R), diameter: R * 2 };

// the ball's paint, once round it (v: from the bottom to the top), and how bare each spot is. One pair of textures, shared by both quality levels
let paint;
function ball(hq) {
  if (paint === undefined) {
    try {
      const W = 1024, H = 512, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
      const cv = make(), mv = make(), c = cv.getContext('2d'), m = mv.getContext('2d'); let s = 77;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      c.fillStyle = '#45452a'; c.fillRect(0, 0, W, H); m.fillStyle = '#007800'; m.fillRect(0, 0, W, H);   // (green: roughness, blue: metalness)
      const spot = (g, x, y, q, col, a) => { for (const o of [-W, 0, W]) { const G = g.createRadialGradient(x + o, y, 0, x + o, y, q); G.addColorStop(0, `rgba(${col},${a})`); G.addColorStop(1, `rgba(${col},0)`); g.fillStyle = G; g.fillRect(x + o - q, y - q, q * 2, q * 2); } };
      for (let i = 0; i < 150; i++) spot(c, rnd() * W, rnd() * H, 24 + rnd() * 110, rnd() < 0.5 ? '112,108,58' : '26,28,12', 0.04 + rnd() * 0.08);   // faded and grubby patches
      for (let i = 0; i < 90; i++) spot(m, rnd() * W, rnd() * H, 20 + rnd() * 70, rnd() < 0.5 ? '0,180,0' : '0,70,0', 0.1 + rnd() * 0.2);   // rubbed shiny, dusty
      // the yellow band, its edges a little uneven, worn through in places
      const mid = H / 2, half = 19, wob = Array.from({ length: 5 }, () => [rnd() * 6.28, rnd() * 6.28]), edge = (x, k) => wob.reduce((q, p, i) => q + Math.sin(x / W * 6.2832 * (3 + i * 5) + p[k]) * 0.55, 0);
      c.fillStyle = '#c09c24'; c.beginPath(); for (let x = 0; x <= W; x += 4) c.lineTo(x, mid - half + edge(x, 0)); for (let x = W; x >= 0; x -= 4) c.lineTo(x, mid + half + edge(x, 1)); c.closePath(); c.fill();
      for (let i = 0; i < 60; i++) spot(c, rnd() * W, mid + (rnd() - 0.5) * half * 1.6, 8 + rnd() * 26, rnd() < 0.6 ? '110,84,20' : '232,200,80', 0.1 + rnd() * 0.2);
      const chip = (x, y, w, h, bare) => {
        const n = 7 + (rnd() * 6 | 0), P = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, q = 0.5 + rnd() * 0.65; return [Math.cos(a) * w * q, Math.sin(a) * h * q]; });
        const draw = (g, k, fill) => { g.fillStyle = fill; g.beginPath(); for (const p of P) g.lineTo(x + p[0] * k, y + p[1] * k); g.closePath(); g.fill(); };
        if (bare) { draw(c, 1.2, 'rgba(30,30,16,0.8)'); draw(c, 1, '#8f918c'); draw(m, 1, '#0060b0'); } else draw(c, 1, 'rgba(66,64,32,0.92)');
      };
      for (let i = 0; i < 26; i++) chip(rnd() * W, mid + (rnd() < 0.5 ? -1 : 1) * (half - rnd() * 5), 2 + rnd() * 6, 1 + rnd() * 2.6, false);   // the band's edges
      for (let i = 0; i < 12; i++) chip(rnd() * W, mid + (rnd() - 0.5) * half * 1.6, 2 + rnd() * 6, 1 + rnd() * 3, false);
      for (let i = 0; i < 46; i++) { const q = 0.8 + rnd() * rnd() * 3.4; chip(rnd() * W, H * (0.12 + rnd() * 0.76), q * 1.2, q * (0.7 + rnd() * 0.6), true); }
      for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * H; c.strokeStyle = `rgba(${rnd() < 0.55 ? '134,130,84' : '24,24,12'},${0.12 + rnd() * 0.22})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 80, y + (rnd() - 0.5) * 50); c.stroke(); }
      const map = new THREE.CanvasTexture(cv), rough = new THREE.CanvasTexture(mv);
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = rough.wrapS = THREE.RepeatWrapping;
      paint = { hq: new THREE.MeshStandardMaterial({ map, roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1 }), low: new THREE.MeshLambertMaterial({ map, color: new THREE.Color().setScalar(1.35) }) };
    } catch { paint = null; }   // no DOM
  }
  return paint ? paint[hq ? 'hq' : 'low'] : null;
}

// a bent strip of sheet metal: smooth through the points [x, y], w wide along Z, t thick (first person; the cheap model: boxes)
function spoon(K, surface, pts, w, t, n = 40) {
  if (!K.hq) return strip(K, surface, pts, w, t);
  const P = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p, 0)), false, 'centripetal').getSpacedPoints(n), pos = [], nor = [], idx = [], c = t * 0.35;
  // its section: the four faces with their edges broken: [across, out, normal across, normal out]
  const S = [[-w / 2 + c, t / 2, 0, 1], [w / 2 - c, t / 2, 0, 1], [w / 2, t / 2 - c, 1, 0], [w / 2, -t / 2 + c, 1, 0], [w / 2 - c, -t / 2, 0, -1], [-w / 2 + c, -t / 2, 0, -1], [-w / 2, -t / 2 + c, -1, 0], [-w / 2, t / 2 - c, -1, 0]], m = S.length;
  P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y), ox = (b.y - a.y) / -d, oy = (b.x - a.x) / d; for (const [z, o, nz, no] of S) { pos.push(p.x + ox * o, p.y + oy * o, z); nor.push(ox * no, oy * no, nz); } });
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; idx.push(a, b, a + m, b, b + m, a + m); }
  for (const e of [0, n]) for (let j = 1; j + 1 < m; j++) idx.push(...(e ? [e * m, e * m + j, e * m + j + 1] : [0, j + 1, j]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return K.mesh(boxUV(g), surface);
}

export function build(g, hq) {
  const K = makeKit(g, { hq }), N = K.group(0, 0, 0), P = palette(hq), { inset } = P;
  const olive = ball(hq), black = P.M('#1f2022', 'paint'), cast = metal(P, '#4d5053', 0.5, '#43464a'), sheet = metal(P, '#5b5f62', 0.42, '#4e5256'), bright = metal(P, '#b4b8ba', 0.3, '#94989b');

  // the ball, with the seam of its two halves standing out a hair under the band
  const [cols, rows] = hq ? [56, 36] : [12, 8];
  const geo = N.geo('heBall' + cols, () => {
    const o = new THREE.SphereGeometry(R, cols, rows), p = o.attributes.position;
    if (hq) for (let i = 0; i < p.count; i++) { const y = p.getY(i) / R, k = 1 + 0.012 * Math.exp(-((y / 0.09) ** 4)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    return o;
  });
  N.mesh(geo, olive || P.M('#4a4a26', 'paint'), 0, C, 0);
  if (!olive) N.torus(P.M('#c6a11f', 'paint'), R * 0.985, 0.0024, 0, C, 0, 6, 40).rotation.x = Math.PI / 2;

  // collar and neck
  const Y = C + R;   // the ball's top
  turned(N, black, 'heNeck', hq ? [[0.0135, Y - 0.0032], [0.0135, Y - 0.0002], [0.0128, Y + 0.0006], [0.0106, Y + 0.0008], [0.0102, Y + 0.0014], [0.0102, Y + 0.0046], [0.0094, Y + 0.0054], [0.0094, Y + 0.0072]] : [[0.0135, Y - 0.0032], [0.0135, Y + 0.0004], [0.0096, Y + 0.0072]], 28);
  N.fine(() => { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; N.box(black, 0.0012, 0.003, 0.0014, Math.cos(a) * 0.0102, Y + 0.003, Math.sin(a) * 0.0102, 0).rotation.y = -a; } });

  // the fuze head: a cast block, wider at the top, its front corner cut away under the lever
  const H0 = Y + 0.0066, W = 0.0214;
  plate(N, cast, [[-0.0082, H0], [0.0076, H0], [0.0092, H0 + 0.0042], [0.0118, H0 + 0.0092], [0.0122, TOP - 0.0044], [0.0096, TOP - 0.0006], [-0.0106, TOP - 0.0006], [-0.0118, TOP - 0.0034], [-0.0112, H0 + 0.0084], [-0.0088, H0 + 0.0052]], W, 0, 0.0012);
  N.fine(() => {
    for (const s of [-1, 1]) {
      N.box(inset, 0.0092, 0.0014, 0.0006, -0.0006, H0 + 0.0046, s * W / 2, 0);   // the casting's groove, a boss round the pin's hole
      N.cylinder(cast, 0.0034, 0.0038, 0.0012, 0.0036, TOP - 0.0072, s * (W / 2 + 0.0004), 'z', 16);
    }
    N.cylinder(inset, 0.002, 0.002, 0.0006, -0.0062, TOP - 0.0074, W / 2 + 0.0001, 'z', 10);
  });
  // the hinge at the back: two ears, the striker's axle and its spring
  for (const s of hq ? [-1, 1] : [0]) plate(N, cast, [[-0.0102, TOP - 0.0072], [-0.0142, TOP - 0.0062], [-0.0164, TOP - 0.0034], [-0.0156, TOP - 0.0006], [-0.0128, TOP + 0.0006], [-0.0102, TOP + 0.0002]], hq ? 0.0028 : 0.015, s * 0.0066);
  N.fine(() => {
    N.cylinder(bright, 0.0013, 0.0013, 0.0186, -0.0136, TOP - 0.0028, 0, 'z', 12);
    N.cylinder(sheet, 0.0023, 0.0023, 0.0098, -0.0136, TOP - 0.0028, 0, 'z', 14);
    for (let i = 0; i < 5; i++) N.torus(sheet, 0.0024, 0.0005, -0.0136, TOP - 0.0028, -0.0036 + i * 0.0018, 6, 14);
  });

  // the spoon: a sheet cap over the head, over its shoulder and down round the ball, ending a little proud of it below the band
  const L = 0.0118, on = (deg, d) => { const a = deg * Math.PI / 180; return [Math.cos(a) * (R + d), C + Math.sin(a) * (R + d)]; };
  const line = [[-0.0112, TOP + 0.0004], [0.0098, TOP + 0.0004], [0.0132, TOP - 0.0008], [0.0168, TOP - 0.0046], [0.0208, TOP - 0.0122], [0.0252, TOP - 0.0204], on(38, 0.0034), on(24, 0.0024), on(8, 0.0022), on(-8, 0.0022), on(-22, 0.0025), on(-32, 0.0038), on(-38, 0.006)];
  spoon(N, sheet, hq ? line : [line[0], line[2], line[5], line[7], line[10], line[12]], L, 0.0009);
  N.fine(() => {
    N.box(sheet, 0.0218, 0.0009, 0.0232, -0.0004, TOP + 0.0004, 0, 0);
    for (const s of [-1, 1]) plate(N, sheet, [[-0.0114, TOP + 0.0008], [0.0114, TOP + 0.0008], [0.0134, TOP - 0.0012], [0.0124, TOP - 0.005], [0.0092, TOP - 0.0032], [-0.0088, TOP - 0.0026], [-0.0114, TOP - 0.0034]], 0.0009, s * 0.0116);
    spoon(N, sheet, line.slice(4, 11).map(([x, y], k, A) => { const [u, v] = A[Math.min(k + 1, A.length - 1)], [p, q] = A[Math.max(0, k - 1)], d = Math.hypot(u - p, v - q); return [x - (v - q) / d * 0.0005, y + (u - p) / d * 0.0005]; }), 0.0032, 0.0009, 26);   // pressed stiffening rib
  });

  // the pull pin through the head (along Z), its loop, its bent ends, and the big ring of double wire beside the head
  const A = N.group(0.0036, TOP - 0.0072, 0);
  A.cylinder(bright, 0.0011, 0.0011, 0.028, 0, 0, 0.0008, 'z', 8);
  A.fine(() => {
    A.torus(bright, 0.0023, 0.0009, 0.0004, -0.0012, 0.015, 8, 14).rotation.y = Math.PI / 2 - 0.35;
    A.rod(bright, [[0, 0, -0.0126], [0.0008, 0.0012, -0.014], [0.0026, 0.0026, -0.0144]], 0.0007);
    A.rod(bright, [[0, 0, -0.0126], [-0.0006, -0.0014, -0.0142], [-0.002, -0.003, -0.0146]], 0.0007);
  });
  const RING = 0.0152;
  for (const d of hq ? [-0.0008, 0.0008] : [0]) { const r = A.torus(bright, RING, hq ? 0.00095 : 0.0016, 0.0118, 0.0052 + d * 0.4, 0.016 + d, 8, 36); r.rotation.set(0.06, -0.3, 0); }
  if (hq) A.obj.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // first-person only: freed with the view model

  return { nade: N.obj, pin: A.obj, muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0] };
}

// after CS2 (zwgHbnEq2S8: inspects 223.4 and 230.42 s; the other moves: nadehold.js)
const DIP = { at: SCREEN(0.73, 1.0, 0.34), b: [0.12, 0.96, -0.2], c: [-0.3, 0.3, -0.9], e: [0.6, -0.64, 0.48] };
export const view = { moves: {
  rest: REST, fingers: FINGERS, draw: DRAW, pin: PIN, throw: THROW, lob: LOB,
  inspect: [
    // tossed up out of the open hand, one turn over, caught (F held: again and again)
    { dur: 1.12, loop: [0.17, 0.84], cues: [[0.3, 'nadetoss'], [0.63, 'nadecatch']], hand: [
      [0, REST],
      [0.09, { ...DIP, at: SCREEN(0.74, 0.95, 0.335), b: [0, 0.97, -0.2] }],
      [0.17, DIP],
      [0.25, { at: SCREEN(0.725, 0.9, 0.35), b: [0.45, 0.88, 0.05], c: [-0.42, 0.55, -0.72], e: PALM.e }],
      [0.32, { at: SCREEN(0.715, 0.7, 0.37), ...PALM }],
      [0.38, { at: SCREEN(0.72, 0.65, 0.38), ...PALM }],
      [0.46, { at: SCREEN(0.725, 0.66, 0.38), ...PALM }],
      [0.54, { at: SCREEN(0.735, 0.7, 0.37), b: [0.6, 0.72, 0.2], c: [-0.45, 0.6, -0.66], e: PALM.e }],
      [0.62, { at: SCREEN(0.74, 0.78, 0.36), b: [0.2, 0.96, -0.05], c: [-0.4, 0.35, -0.85], e: [0.58, -0.66, 0.48] }],
      [0.7, { at: SCREEN(0.735, 0.9, 0.345), b: [0.05, 0.97, -0.15], c: [-0.32, 0.25, -0.9], e: [0.6, -0.63, 0.49] }],
      [0.84, DIP],
      [0.96, { at: SCREEN(0.74, 0.9, 0.335), b: [-0.05, 0.97, -0.2], c: [-0.27, 0.23, -0.93], e: REST.e }],
      [1.12, REST]],
      turn: [[0.3, 0], [0.36, 0.1], [0.56, 0.9], [0.63, 1]],
      lift: [[0.29, [0, 0, 0]], [0.32, [-0.004, 0.012, 0]], [0.36, [-0.012, 0.07, 0]], [0.41, [-0.014, 0.122, 0]], [0.46, [-0.012, 0.14, 0]], [0.51, [-0.008, 0.122, 0]], [0.56, [-0.004, 0.07, 0]], [0.61, [0, 0.012, 0]], [0.63, [0, 0, 0]]],
      fingers: [[0, 'fist'], [0.27, 'fist'], [0.34, 'cup'], [0.55, 'cup'], [0.65, 'fist']] },
    // the fist turned over, so that the fuze looks at the eye, a small sway, and back
    { dur: 2.25, stay: 1.2, hand: [
      [0, REST],
      [0.12, { at: SCREEN(0.735, 0.85, 0.33), b: [-0.1, 0.97, 0], c: [-0.4, 0.05, -0.9], e: REST.e }],
      [0.24, { at: SCREEN(0.725, 0.81, 0.33), b: [-0.14, 0.8, 0.55], c: [-0.7, 0.2, -0.65], e: [0.68, -0.54, 0.5] }],
      [0.36, { at: SCREEN(0.72, 0.775, 0.33), b: [-0.24, 0.5, 0.82], c: [-0.86, 0.3, -0.42], e: [0.72, -0.5, 0.48] }],
      [0.6, { at: SCREEN(0.72, 0.765, 0.33), b: [-0.26, 0.38, 0.88], c: [-0.88, 0.32, -0.36], e: [0.74, -0.5, 0.46] }],
      [1.2, { at: SCREEN(0.715, 0.76, 0.33), b: [-0.3, 0.42, 0.85], c: [-0.86, 0.3, -0.42], e: [0.74, -0.5, 0.46] }],
      [1.48, { at: SCREEN(0.72, 0.775, 0.33), b: [-0.24, 0.5, 0.82], c: [-0.86, 0.3, -0.42], e: [0.72, -0.5, 0.48] }],
      [1.66, { at: SCREEN(0.73, 0.83, 0.33), b: [-0.16, 0.82, 0.5], c: [-0.66, 0.2, -0.7], e: [0.68, -0.54, 0.5] }],
      [1.82, { at: SCREEN(0.745, 0.85, 0.325), b: [-0.02, 0.99, -0.02], c: [-0.3, 0.1, -0.94], e: REST.e }],
      [1.98, { at: SCREEN(0.75, 0.865, 0.325), b: [-0.02, 0.96, -0.26], c: [-0.12, 0.25, -0.96], e: REST.e }],
      [2.25, REST]] },
  ],
} };
