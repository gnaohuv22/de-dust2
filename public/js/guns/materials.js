// Shared gun materials: cheap Lambert (`mat`, third person / bots) and physically based (`pbr`, first-person view
// model, lit by the environment map). Moved out of models.js so the per-gun modules (guns/*.js) can use them without
// importing models.js back (no import cycle). models.js re-exports both, so existing imports keep working.
// No DOM needed at import time: the detail textures are built lazily and fall back to none in node / tests.
import * as THREE from 'three';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}
// physically based variant for the first-person view model (lit by an environment map)
const pbrCache = new Map();
// [metalness, roughness, detail texture, normal strength]
const SURF = {
  metal: [0.85, 0.4, 'fine', 0.25], steel: [1, 0.24, 'brushed', 0.18], polymer: [0.05, 0.6, 'stipple', 0.22], wood: [0, 0.52, 'grain', 0.35],
  cloth: [0, 0.92, 'weave', 0.6], glass: [0.1, 0.08, null, 0], brass: [1, 0.3, 'fine', 0.1], paint: [0.3, 0.5, 'fine', 0.3],
  rubber: [0, 0.8, 'stipple', 0.4], blued: [0.9, 0.33, 'fine', 0.2], leather: [0, 0.7, 'weave', 0.35],
};
// small procedural detail textures (128 px, tiled ~every 5 cm): normal maps for stippled polymer,
// brushed / bead-blasted metal, fabric weave and wood grain, plus a grain colour map for wood
const texCache = new Map();
function detailTex(kind, color) {
  const key = kind + (color ? 'c' : 'n');
  if (texCache.has(key)) return texCache.get(key);
  let tex = null;
  try {
    const N = 128, h = new Float32Array(N * N);
    let seed = 1337 + kind.length * 97;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
    if (kind === 'grain') {
      // long streaks along U (boxUV maps U to the length of the part), gently wavy
      const row = new Float32Array(N);
      for (let y = 0; y < N; y++) row[y] = rnd();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const yy = y + Math.sin(x * Math.PI * 2 / N * 2 + y * 0.1) * 3;
        const w = Math.sin(yy * 0.45) * 0.5 + 0.5, k = ((Math.floor(yy) % N) + N) % N;
        h[y * N + x] = row[k] * 0.55 + w * 0.45;
      }
    } else if (kind === 'brushed') {
      const col = new Float32Array(N);
      for (let x = 0; x < N; x++) col[x] = rnd();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = col[x] * 0.7 + rnd() * 0.3;
    } else if (kind === 'weave') {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const a = Math.sin(x * Math.PI / 4) * (((y >> 3) & 1) ? 1 : -1), b = Math.sin(y * Math.PI / 4) * (((x >> 3) & 1) ? -1 : 1);
        h[y * N + x] = 0.5 + 0.25 * (a + b) + rnd() * 0.15;
      }
    } else {
      // stipple / fine: blurred white noise, coarser for stippled polymer & rubber
      for (let i = 0; i < N * N; i++) h[i] = rnd();
      const passes = kind === 'stipple' ? 2 : 1;
      for (let p = 0; p < passes; p++) {
        const c = h.slice();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          let s = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += c[((y + j + N) % N) * N + ((x + i + N) % N)];
          h[y * N + x] = s / 9;
        }
      }
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      if (color) {
        const v = 0.8 + 0.2 * h[y * N + x];
        img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(v * 255); img.data[i + 3] = 255;
      } else {
        const s = kind === 'stipple' ? 6 : kind === 'grain' ? 3 : 2.5;
        let nx = (at(x - 1, y) - at(x + 1, y)) * s, ny = (at(x, y - 1) - at(x, y + 1)) * s;
        const l = Math.hypot(nx, ny, 1);
        img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(kind === 'grain' ? 4 : 20, 20);
    if (color) tex.colorSpace = THREE.SRGBColorSpace;
  } catch { tex = null; }   // no DOM (tests / server)
  texCache.set(key, tex);
  return tex;
}
export function pbr(color, surf) {
  const key = color + surf;
  if (!pbrCache.has(key)) {
    const [metalness, roughness, detail, ns] = SURF[surf] || SURF.polymer;
    const o = { color, metalness, roughness };
    if (surf === 'glass') Object.assign(o, { transparent: true, opacity: 0.72 });
    const n = detail && detailTex(detail);
    if (n) { o.normalMap = n; o.normalScale = new THREE.Vector2(ns, ns); }
    if (surf === 'wood') { const c = detailTex('grain', true); if (c) o.map = c; }
    const m = new THREE.MeshStandardMaterial(o); m.userData.surf = SURF[surf] ? surf : 'polymer';   // (skins.js: which parts take a finish)
    pbrCache.set(key, m);
  }
  return pbrCache.get(key);
}
