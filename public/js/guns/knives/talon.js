// Talon Knife: a hooked, saw-backed blade with three holes, full tang with the finger ring, bone scales on wooden liners, brass pins.
// Held like the karambit (blade out at the little finger, index finger through the ring), so gun space, hold and attacks are the
// karambit's (guns/knife.js, knifeswing.js): the ring above the fist, the blade down and forward (-Z). Draw and inspects: twirl.js.
import * as THREE from 'three';
import { knife } from './kit.js';
import { material } from '../geom.js';

// Outlines traced from CS2 (dggdg8vnbGk, 153.6 s, the left side square to the eye), in picture points: S metres each, C the middle of the
// ring, D the way "down" the handle. at() takes them to gun space [z, y]
const RING = [0, 0.0325, -0.007], S = 0.000432, C = [282, 110], D = [-0.19, 0.982];
const at = ([x, y]) => { const a = x - C[0], b = y - C[1]; return [RING[2] + S * (a * D[1] - b * D[0]), RING[1] - S * (a * D[0] + b * D[1])]; };
// a smooth line through points (n steps between two)
const soft = (L, n = 4) => { const out = [], g = (i) => L[Math.max(0, Math.min(L.length - 1, i))]; for (let i = 0; i + 1 < L.length; i++) for (let k = 0; k < n; k++) { const u = k / n, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; out.push([0, 1].map(j => b[j] + u * (c[j] - a[j]) / 2 + u * u * (a[j] - 2.5 * b[j] + 2 * c[j] - d[j] / 2) + u * u * u * (1.5 * (b[j] - c[j]) + (d[j] - a[j]) / 2))); } return [...out, L[L.length - 1]]; };
const BACK = [[327, 146], [331, 180], [328, 212], [319.5, 244], [303.5, 270], [285.5, 298], [275.5, 324], [273, 346]];   // the back of the handle, ring to guard (all: soft() below)
const EDGE = [[201, 338], [182, 356], [150, 385], [112, 414], [70, 440], [28, 462], [-16, 484], [-57, 506]];   // the cutting edge (inside of the hook)
const GRIND = [[206, 352], [190, 373], [161, 402], [122, 430], [79, 456], [36, 475], [-10, 491], [-57, 506]];
const SPINE = [[195, 429], [152, 459], [106, 484], [60, 501], [14, 510], [-24, 511], [-57, 506]];
const TEETH = [[272, 352], [264, 364], [256, 362], [252, 379], [243, 374], [238, 391], [229, 386], [223, 403], [214, 399], [208, 415], [200, 412], [195, 429]];
const SCALE = [[256, 127], [266, 132], [281, 127.5], [303, 113], [319.5, 106], ...soft(BACK, 2), ...soft([[262, 346], [235, 330], [213.5, 300], [193, 270]], 3), ...soft([[220, 260], [236, 249], [243.5, 236], [247, 216], [247, 194], [253.5, 182], [262.5, 166], [264.5, 154], [258.5, 140]], 2)];
const HOLES = [[213, 380, 9.5], [192, 396, 7.6], [173, 409, 6]], PINS = [[279, 146], [311.5, 138.5], [291, 180], [270, 234], [212.5, 277.5], [247, 275.5], [250, 311.5]], MOSAIC = [280, 205.7];

const circle = ([x, y, r], n = 16) => Array.from({ length: n }, (_, i) => at([x + r * Math.cos(i * 2 * Math.PI / n), y + r * Math.sin(i * 2 * Math.PI / n)]));
// a closed outline pulled in by d picture points (the scales stand a little inside the liners)
const inset = (L, d) => L.map((p, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] - y / l * d, p[1] + x / l * d]; });

// marble fade: red at the guard, gold running into it, blue at the point; painted small (a warped colour ramp) and drawn up smooth
const RAMP = [[0, 168, 12, 22], [0.32, 214, 32, 38], [0.42, 238, 132, 32], [0.5, 246, 196, 58], [0.58, 238, 122, 34], [0.66, 212, 36, 38], [0.75, 126, 30, 120], [0.85, 36, 54, 204], [1.01, 24, 36, 150]];
let marbleMat;
function marble(P) {
  if (!P.hq) return P.M('#c25a30');
  if (marbleMat) return marbleMat;
  try {
    const W = 256, H = 64, h = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }, f = (t) => t * t * (3 - 2 * t);
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
    const small = document.createElement('canvas'); small.width = W; small.height = H; const c = small.getContext('2d'), img = c.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = noise(x / 34 + 3, y / 20), t = Math.max(0, Math.min(1, 0.06 + x / W * 0.86 + (noise(x / 26 + 4 * a, y / 11 + 2 * a + 9) - 0.5) * 0.95 * Math.min(1, x / 60 + 0.25) * Math.min(1, (W - x) / 70 + 0.2)));
      let i = 0; while (t > RAMP[i + 1][0]) i++; const A = RAMP[i], B = RAMP[i + 1], u = (t - A[0]) / (B[0] - A[0]), o = (y * W + x) * 4;
      for (let k = 1; k < 4; k++) img.data[o + k - 1] = A[k] + (B[k] - A[k]) * u; img.data[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, 512, 128);
    for (let y = 0; y < 128; y++) { g.fillStyle = h(y, 5) > 0.5 ? `rgba(255,255,255,${0.05 * h(y, 1)})` : `rgba(0,0,0,${0.06 * h(y, 2)})`; g.fillRect(0, y, 512, 1); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; marbleMat = material('#ffffff', 0.24, 0.7, { map });
  } catch { marbleMat = material('#b23a3a', 0.24, 0.7); }
  return marbleMat;
}

// bone: warm grey, darker towards the ends, faint grain and specks
let boneMat;
function bone(P) {
  if (boneMat) return boneMat;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    c.fillStyle = '#b6ac93'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) { const x = r() * 256, y = r() * 256, q = 14 + 40 * r(), g = c.createRadialGradient(x, y, 0, x, y, q), k = i % 3 ? '120,104,78' : '236,228,208'; g.addColorStop(0, `rgba(${k},.2)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }
    for (let i = 0; i < 420; i++) { c.fillStyle = r() > 0.4 ? 'rgba(92,76,52,.22)' : 'rgba(250,244,226,.25)'; c.fillRect(r() * 256, r() * 256, 1, 4 + 16 * r()); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(12, 12); map.anisotropy = 4;
    boneMat = material('#ffffff', 0.5, 0, { map });
  } catch { boneMat = P.M('#c2b89d', 'polymer'); }
  return boneMat;
}

// the finish runs along the blade: u from the guard to the point, v across it
const A0 = at([240, 350]), A1 = at([-57, 506]), LEN = Math.hypot(A1[0] - A0[0], A1[1] - A0[1]), AX = [(A1[0] - A0[0]) / LEN, (A1[1] - A0[1]) / LEN];
const paintUV = (g) => { const p = g.attributes.position, uv = []; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) - A0[0], y = p.getY(i) - A0[1]; uv.push(Math.max(0.01, Math.min(0.99, (z * AX[0] + y * AX[1]) / LEN)), Math.max(0.02, Math.min(0.98, 0.5 + (z * AX[1] - y * AX[0]) / 0.06))); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; };
// the ground side of the blade: from the grind line (as thick as the flat, x0) to the edge; both faces
function bevel(x0) {
  const P = [], G = soft(GRIND, 3).map(at), E = soft(EDGE, 3).map(at), n = G.length - 1;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const g = (j) => [s * (j === n ? 0.0001 : x0), G[j][1], G[j][0]], e = (j) => [0, E[j][1], E[j][0]], q = s > 0 ? [g(i), g(i + 1), e(i + 1), g(i), e(i + 1), e(i)] : [g(i), e(i + 1), g(i + 1), g(i), e(i), e(i + 1)];
    for (const v of q) P.push(...v);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  const N = g.attributes.normal; for (const f of [0, 6 * n]) for (let i = 0; i + 1 < n; i++) {   // smooth along the blade
    const a = f + 6 * i, b = a + 6, x = (N.getX(a) + N.getX(b)) / 2, y = (N.getY(a) + N.getY(b)) / 2, z = (N.getZ(a) + N.getZ(b)) / 2, ends = f ? [a + 1, a + 2, a + 5] : [a + 1, a + 2, a + 4], starts = f ? [b, b + 3, b + 4] : [b, b + 3, b + 5];
    const end = ends.filter(k => sameZ(g, k, i + 1)), st = starts.filter(k => sameZ(g, k, i + 1)); for (const k of [...end, ...st]) N.setXYZ(k, x, y, z);
  }
  return paintUV(g);
  function sameZ(q, k, j) { const z = q.attributes.position.getZ(k); return Math.abs(z - G[j][0]) < 1e-6 || Math.abs(z - E[j][0]) < 1e-6; }
}
let bevelGeo;

export function build(g, hq) {
  const { B, P } = knife(g, hq), paint = marble(P), steel = P.M('#8b9096', 'steel'), wood = P.M('#7c5a38', 'wood'), brass = P.M('#d9b878', 'brass'), dark = P.M('#4a3820', 'polymer');
  const line = (L) => hq ? soft(L, 3) : L, T = 0.0042;   // the steel, spine and tang
  // blade: the flat with its holes and saw teeth, the ground edge
  const flat = B.profile(paint, [[190, 268], [183, 300], [184, 332], [201, 338], ...line(GRIND), ...line(SPINE).slice(0, -1).reverse(), ...TEETH.slice(0, -1).reverse(), [262, 300]].map(at), T, 0, 0.0004, hq ? HOLES.map(q => circle(q)) : []);
  if (hq) paintUV(flat.geometry);
  const ground = new THREE.Mesh(bevelGeo ||= bevel(T / 2 - 0.0002), paint); ground.castShadow = !hq; B.obj.add(ground);
  B.fine(() => { for (const [x, y, r] of HOLES) for (const s of [-1, 1]) { const [z, h] = at([x, y]); B.torus(steel, r * S, 0.0004, s * T / 2, h, z, 5, 18).rotation.y = Math.PI / 2; } });
  // tang and ring in one piece of steel: it shows all along the back of the handle
  const out = Array.from({ length: hq ? 30 : 12 }, (_, i, n = hq ? 30 : 12) => { const a = (0.62 + 1.4 * i / (n - 1)) * Math.PI; return [C[0] + 39 * Math.cos(a), C[1] + 39 * Math.sin(a)]; });
  const tang = [...inset(soft(BACK, 2), -3.5), [250, 340], [215, 300], [230, 262], [252, 236], [256, 196], [272, 160], ...out];
  B.profile(steel, tang.map(at), T, 0, 0.0005, [circle([...C, 26], hq ? 28 : 10)]);
  // liners and scales
  for (const s of [-1, 1]) {
    B.profile(wood, SCALE.map(at), 0.0028, s * (T / 2 + 0.0014), 0.0004);
    B.profile(hq ? bone(P) : P.M('#bdb399'), inset(SCALE, -1.2).map(at), 0.0036, s * (T / 2 + 0.0042), 0.0013, [], { exact: true });
  }
  B.fine(() => { for (const s of [-1, 1]) {
    const X = s * (T / 2 + 0.006), pin = (p, r, m, h = 0) => { const [z, y] = at(p); return B.cylinder(m, r, r, 0.0007, X + s * h, y, z, 'x', 18); };
    for (const p of PINS) { pin(p, 0.0022, dark, -0.0001); pin(p, 0.0018, brass); }
    // the big mosaic pin
    pin(MOSAIC, 0.0054, dark, -0.0001); pin(MOSAIC, 0.0049, brass, 0); pin(MOSAIC, 0.0041, dark, 0.0001);
    for (let i = 0; i < 6; i++) pin([MOSAIC[0] + 5.6 * Math.cos(i * Math.PI / 3), MOSAIC[1] + 5.6 * Math.sin(i * Math.PI / 3)], 0.0009, brass, 0.0002); pin(MOSAIC, 0.0011, brass, 0.0002);
    // the two cuts across the scales
    for (const [a, b] of [[[260, 169.5], [324, 173]], [[235, 249], [285, 266]]]) { const p = at(a), q = at(b), m = B.box(dark, 0.0006, 0.0008, Math.hypot(q[0] - p[0], q[1] - p[1]), X + s * 0.0001, (p[1] + q[1]) / 2, (p[0] + q[0]) / 2); m.rotation.x = -Math.atan2(q[1] - p[1], q[0] - p[0]); }
  } });
  const tip = at([-57, 506]);
  return { blade: B.obj, muzzle: [0, tip[1], tip[0]], eject: [0.03, 0.03, 0], fore: [-0.02, -0.06, 0.03], ud: { grip: { y: 0, z: 0, rx: -0.1, w: 0.034, h: 0.084, d: 0.04 }, pivot: RING } };
}

// the resting hold and the attacks are the karambit's (CS2 gives both knives the same ones)
export const view = { swing: true, altSlash: true };
