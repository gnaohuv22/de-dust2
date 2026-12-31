// Visual effects: tracers, bullet holes, particles (dust/blood/sparks), muzzle lights,
// explosions, grenade smoke clouds and molotov fires, dropped magazines.
import * as THREE from 'three';
import { MuzzleFlash, flashStyle } from './muzzleflash.js';
import { raycast, standHeight, wallSurface } from '../shared/map.js';
import { SMOKE, smokeCeil, smokeDepthAt, smokeSolid, smokeDrop } from '../shared/physics.js';
import { NADE } from '../shared/weapons.js';
import { Bits, behindSmoke, smokeBloom, smokeLeft } from './volumetrics.js';

const FLASH_WORLD = 1.7, BARREL = new THREE.Vector3(0, 0, -1);   // other players' muzzle flashes are drawn a bit larger than your own: they are seen from afar

function dotTex(soft = true) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(soft ? 0.4 : 0.8, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
// Marks on the walls, one atlas (4 x 4 cells of 128 px): row 0 = bullet holes in stone, row 1 = two in wood and two in metal,
// row 2 = two knife slashes (each two cells wide), row 3 = two gashes of the heavy hook. Drawn as if lit from above (the upper lip of a pit is in
// shade, the lower one catches the light), so a decal is only turned a little when it is placed.
const DECAL_CELLS = { stone: [0, 1, 2, 3], wood: [4, 5], metal: [6, 7], slash: [8, 10], stab: [12, 14] };
const CHIPS = { stone: [0.42, 0.27, 0.13], sand: [0.45, 0.29, 0.13], wood: [0.26, 0.15, 0.07], metal: [0.17, 0.17, 0.14] };   // (linear rgb of the bits knocked off)
const CUT_TINT = { stone: '#ffffff', sand: '#ffffff', wood: '#c9a27a', metal: '#8f968f' };   // the knife cuts are drawn in stone: their colour on the rest
function decalTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 4;
  const g = c.getContext('2d'), rnd = (a, b) => a + Math.random() * (b - a);
  // (a trace of grey everywhere: fully clear pixels count as black in the smaller mip levels and would rim every mark)
  g.fillStyle = 'rgba(128,128,128,0.008)'; g.fillRect(0, 0, S * 4, S * 4);
  const cell = (i, w, draw) => { g.save(); g.beginPath(); g.rect(i % 4 * S, (i >> 2) * S, w * S, S); g.clip(); g.translate((i % 4 + w / 2) * S, ((i >> 2) + 0.5) * S); draw(); g.restore(); };
  // ragged polygon around (x, y), radii rx / ry with jitter
  const chip = (x, y, rx, ry, jit, fill, n = 13) => {
    g.beginPath();
    for (let k = 0; k < n; k++) { const a = (k + rnd(-0.3, 0.3)) / n * 6.2832, q = 1 - jit / 2 + Math.random() * jit; g.lineTo(x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  const halo = (r, col, a) => {
    const h = g.createRadialGradient(0, 0, 0, 0, 0, r);
    h.addColorStop(0, `rgba(${col},${a})`); h.addColorStop(0.45, `rgba(${col},${a * 0.45})`); h.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = h; g.fillRect(-S, -S, S * 2, S * 2);
  };
  // shade at the top, light at the bottom of a dent of radius r
  const dent = (r, dark, light) => { const d = g.createLinearGradient(0, -r, 0, r); d.addColorStop(0, dark); d.addColorStop(1, light); return d; };
  const pit = (r, jit) => {
    const p = g.createRadialGradient(0, -r * 0.15, 0, 0, 0, r * 1.15);
    p.addColorStop(0, 'rgba(10,8,6,1)'); p.addColorStop(0.65, 'rgba(22,16,11,0.98)'); p.addColorStop(1, 'rgba(52,40,28,0.85)');
    chip(0, 0, r, r * rnd(0.88, 1.05), jit, p);
  };
  for (const i of DECAL_CELLS.stone) cell(i, 1, () => {
    halo(56, '58,46,33', 0.36);
    const r = rnd(20, 25);
    // the plaster around the hole broke away: pale and uneven, with a few loose flakes beside it
    chip(rnd(-3, 3), rnd(0, 3), r * rnd(1.05, 1.3), r * rnd(0.95, 1.15), 0.55, 'rgba(218,200,168,0.8)');
    for (let k = 0; k < 5; k++) { const a = rnd(0, 6.28), d = r * rnd(1.15, 1.7); chip(Math.cos(a) * d, Math.sin(a) * d, rnd(2, 4.5), rnd(1.5, 3), 0.6, 'rgba(212,194,162,0.6)', 6); }
    chip(0, -0.5, r * 0.78, r * 0.72, 0.4, dent(r * 0.75, 'rgba(70,54,38,0.97)', 'rgba(158,134,102,0.95)'));
    g.strokeStyle = 'rgba(48,36,25,0.6)'; g.lineWidth = 1.3; g.lineJoin = 'round';
    for (let k = 0, n = 2 + (Math.random() * 3 | 0); k < n; k++) {
      let a = rnd(0, 6.28), x = Math.cos(a) * r * 0.6, y = Math.sin(a) * r * 0.6; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 3; s++) { a += rnd(-0.45, 0.45); const l = rnd(5, 10); x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); }
      g.stroke();
    }
    pit(r * 0.52, 0.35);
  });
  for (const i of DECAL_CELLS.wood) cell(i, 1, () => {
    halo(44, '40,26,14', 0.36);
    // splinters torn up along the grain
    for (let k = 0; k < 12; k++) {
      const x = rnd(-13, 13), up = k % 2 ? 1 : -1, l = rnd(16, 40) * (1 - Math.abs(x) / 26), w = rnd(1.6, 3.4);
      g.fillStyle = k % 3 ? 'rgba(206,166,112,0.85)' : 'rgba(62,38,20,0.7)';
      g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x + w, 0); g.lineTo(x + rnd(-2, 2), up * l); g.closePath(); g.fill();
    }
    chip(0, 0, 15, 17, 0.35, dent(16, 'rgba(58,36,20,0.95)', 'rgba(150,108,66,0.92)'));
    pit(11, 0.25);
  });
  for (const i of DECAL_CELLS.metal) cell(i, 1, () => {
    halo(40, '30,30,30', 0.34);
    chip(0, 0, 18, 18, 0.16, dent(18, 'rgba(66,66,66,0.8)', 'rgba(176,174,166,0.9)'), 18);   // bare metal pushed in, no paint left
    pit(12, 0.14);
  });
  // a cut from (-l, 0) to (l, 0) that sags by bow: thickest at `at`, a needle at both ends; (dy, ragged) for the chipped edge under it
  const cut = (l, w, bow, at, dy, ragged, fill) => {
    const N = 26, y = (u) => bow * (1 - (2 * u - 1) ** 2) - bow * 0.5 + dy, t = (u) => w / 2 * Math.pow(u < at ? u / at : (1 - u) / (1 - at), 0.7) * (1 - ragged * Math.random());
    g.beginPath(); g.moveTo(-l, y(0));
    for (let k = 1; k <= N; k++) g.lineTo((2 * k / N - 1) * l, y(k / N) - t(k / N));
    for (let k = N - 1; k > 0; k--) g.lineTo((2 * k / N - 1) * l, y(k / N) + t(k / N));
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  for (const i of DECAL_CELLS.slash) cell(i, 2, () => {
    const bow = rnd(5, 10), at = rnd(0.32, 0.45);
    cut(118, 32, bow, at, 1, 0.3, 'rgba(70,54,38,0.16)');
    cut(114, 21, bow, at, 3.5, 0.55, 'rgba(236,222,194,0.9)');
    cut(112, 7.5, bow, at, 0, 0.2, 'rgba(30,22,15,0.96)');
    cut(rnd(50, 70), 2.6, bow * 0.4, 0.5, -rnd(11, 15), 0.3, 'rgba(60,46,32,0.5)');   // a hair-thin second scratch beside it
    for (let k = 0; k < 7; k++) { const x = rnd(-80, 70); chip(x, bow * (0.5 - (x / 112) ** 2) + rnd(5, 11), rnd(2, 5), rnd(1.2, 2.6), 0.6, 'rgba(218,200,168,0.65)', 6); }
  });
  for (const i of DECAL_CELLS.stab) cell(i, 2, () => {
    g.save(); g.scale(1.7, 0.9); halo(54, '58,46,33', 0.34); g.restore();
    const at = rnd(0.42, 0.55);
    cut(96, 62, 0, at, 4, 0.5, 'rgba(234,219,190,0.9)');
    cut(88, 31, 0, at, 0, 0.25, dent(15, 'rgba(62,47,33,0.97)', 'rgba(150,126,95,0.95)'));
    cut(82, 19, 0, at, -1, 0.15, 'rgba(12,9,7,1)');
    for (let k = 0; k < 6; k++) { const a = rnd(0, 6.28); chip(Math.cos(a) * rnd(40, 80), Math.sin(a) * rnd(24, 34), rnd(2, 5), rnd(1.5, 3), 0.6, 'rgba(214,196,164,0.6)', 6); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// a splash of blood: an uneven wet patch with drops and short streaks thrown around it
function bloodTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2;
  const blob = (x, y, r, jit) => {
    g.beginPath();
    for (let k = 0; k <= 16; k++) { const a = k / 16 * 6.2832, q = r * (1 - jit / 2 + Math.random() * jit); k ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill();
  };
  g.fillStyle = 'rgba(122,8,6,0.9)'; blob(C, C, 24, 0.7);
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * 6.2832, d = 18 + Math.random() * Math.random() * 40, r = Math.max(1, (1 - d / 64) * 7 * Math.random() + 1);
    g.fillStyle = `rgba(${105 + Math.random() * 35 | 0},6,5,${0.75 + Math.random() * 0.2})`;
    blob(C + Math.cos(a) * d, C + Math.sin(a) * d, r, 0.4);
    if (i % 4 === 0) { g.strokeStyle = g.fillStyle; g.lineWidth = r * 0.8; g.beginPath(); g.moveTo(C + Math.cos(a) * 14, C + Math.sin(a) * 14); g.lineTo(C + Math.cos(a) * d, C + Math.sin(a) * d); g.stroke(); }
  }
  g.fillStyle = 'rgba(70,2,2,0.75)'; blob(C - 3, C + 2, 13, 0.6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BLOOD_MAX = 220, BLOOD_FADE = 3;   // blood stains kept in the world (a ring), and how long one takes to fade out at the end
const HOLE_MAX = 160;       // bullet holes and knife cuts kept on the walls (Effects.setHoleCap lowers it on the Low preset)
const TRACER_SPEED = 280;   // m/s: fast, but slow enough to follow with the eye
const TRACER_MAX = 64;
const TRACER_START = 0.12;  // m: the first bit is left out so that the line does not touch the gun (seen first-person half of the line is the first metre)
const TRACER_PX = 3.1;      // half the width of the line in pixels at 720p, soft edge included
// Tracers: one screen-facing quad per bullet, all in one instanced draw call and worked out on the GPU (uploaded once per shot,
// nothing is written while they fly). ia = muzzle, ib = impact, ip = (start time, strength, seconds the path stays).
// Every pixel knows when the bullet passed it: bright just behind the bullet, then a faint line that dies away from the muzzle on.
// A path seen nearly end-on (your own shots, or somebody shooting at you) squeezes most of its length into a few pixels at its
// far end, so it thins out and fades there: many of them on one spot never add up to a glowing dot.
const TRACER_VS = `
attribute vec3 ia; attribute vec3 ib; attribute vec3 ip;
uniform float uTime; uniform float uPx; uniform float uHalf;
varying float vS; varying vec3 vW; varying vec3 vK; varying vec4 vP;
void main() {
  float age = uTime - ip.x, L = distance(ia, ib), run = START + age * SPEED, streak = (3.0 + L * 0.08) * (ip.z > 0.0 ? 1.0 : 2.0);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vS = 0.0; vW = vec3(0.0, 0.0, 1.0); vK = vec3(0.0); vP = vec4(run, streak, ip.yz);
  if (ip.y <= 0.0 || run > L + max(streak * 4.0, ip.z * SPEED)) return;
  float s0 = START, s1 = min(L, run);
  vec3 d = (ib - ia) / L;
  vec4 a = viewMatrix * vec4(ia + d * s0, 1.0), b = viewMatrix * vec4(ia + d * s1, 1.0);
  // leave out the part behind the camera
  const float N = -0.15;
  if (a.z > N && b.z > N) return;
  float k = (N - a.z) / (b.z - a.z);
  if (a.z > N) { a = mix(a, b, k); s0 = mix(s0, s1, k); }
  else if (b.z > N) { b = mix(a, b, k); s1 = mix(s0, s1, k); }
  vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
  vec2 asp = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
  vec2 e = (cb.xy / cb.w - ca.xy / ca.w) * asp;
  float px = length(e) / uPx;
  e = px > 0.01 ? normalize(e) : vec2(1.0, 0.0);
  // how squeezed each end is: 0 for a path across the view, 1 for an end far away while the other one is close
  float sa = smoothstep(1.5, 9.0, ca.w / cb.w), sb = smoothstep(1.5, 9.0, cb.w / ca.w), u = position.x;
  vec4 p = u < 0.5 ? ca : cb;
  p.xy += vec2(-e.y, e.x) / asp * position.y * uHalf * (1.0 - 0.5 * (u < 0.5 ? sa : sb)) * p.w;
  gl_Position = p;
  vS = mix(s0, s1, u);
  vW = vec3(position.y, u, 1.0) * p.w;   // (even across the screen, not in perspective)
  vK = vec3(sa, sb, smoothstep(6.0, 60.0, px));
}`;
const TRACER_FS = `
varying float vS; varying vec3 vW; varying vec3 vK; varying vec4 vP;
#include <common>
void main() {
  float r = abs(vW.x / vW.z), u = vW.y / vW.z, back = vP.x - vS;   // back: metres the bullet has flown since it was here
  float stay = vP.w > 0.0 ? clamp(1.0 - back / (vP.w * SPEED), 0.0, 1.0) : 0.0;
  float a = 0.95 * sqrt(stay) + (vP.w > 0.0 ? 0.45 : 0.9) * exp(-back / vP.y);
  a *= vP.z * vK.z * smoothstep(START, START + 0.3, vS);
  a *= (1.0 - 0.8 * vK.x * (1.0 - smoothstep(0.0, 0.4, u))) * (1.0 - 0.8 * vK.y * smoothstep(0.6, 1.0, u));
  float core = 1.0 - smoothstep(0.05, 0.6, r), rim = 1.0 - smoothstep(0.35, 1.0, r);
  a *= max(core, rim * 0.5);   // a thin brownish edge, so that the pale line still shows on a bright wall
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.20, 0.12, 0.05), vec3(1.0, 0.86, 0.58), core), min(a, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// puffs per smoke cloud: an even ring along the floor at the rim, a few on the floor inside, an even ring at
// waist-to-head height at the rim, the rest filling the walls and the dome. The rims sit at the edge of the shared
// sight-blocking volume so a player standing just inside it still has puffs between him and you. The crown
// carries the top of the dome: the outline is the one of the 3D cloud on High (volumetrics.js).
const SMOKE_LAYOUT = { ring: 13, floor: 4, mid: 12, crown: 10, total: 47 };   // the same on every preset: a thinner cloud would show what the others hide
const SMOKE_MAX = SMOKE_LAYOUT.total;
// camera this deep inside a formed cloud (Effects.smokeDepth): the game makes the screen overlay fully opaque and
// sets Effects.overlayFull, and the puffs are not drawn
export const SMOKE_FULL = 0.999;
// depth slices per cloud (draw calls per cloud), see drawSmokes
const SMOKE_SLICES = 4;

// Smoke puffs are drawn as a few instanced meshes per cloud (SMOKE_SLICES draw calls instead of one per sprite) with a shared
// unlit material: camera-facing octagons (the texture's corners are fully transparent, the octagon skips ~1/4 of
// the quad's fill) sorted back to front each frame, fog / tone mapping / colour space like a SpriteMaterial.
// Per instance: a = (centre relative to the cloud, size), b = (linear rgb, opacity), r = rotation.
const PUFF_VS = `
attribute vec4 ia; attribute vec4 ib; attribute float ir;
varying vec2 vUv; varying vec4 vCol;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = position.xy + 0.5; vCol = ib;
  vec4 mvPosition = modelViewMatrix * vec4(ia.xyz, 1.0);
  float c = cos(ir), s = sin(ir);
  vec2 p = position.xy * ia.w;
  mvPosition.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PUFF_FS = `
uniform sampler2D map;
varying vec2 vUv; varying vec4 vCol;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * t.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
// octagon around the puff texture's disc (inscribed radius 0.48 of the quad: the texture's alpha is ~0 beyond)
function puffOctagon() {
  const R = 0.48 / Math.cos(Math.PI / 8), pos = [0, 0, 0], idx = [];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; pos.push(Math.cos(a) * R, Math.sin(a) * R, 0); idx.push(0, 1 + i, 1 + (i + 1) % 8); }
  return { pos: new Float32Array(pos), idx };
}

function smokeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  // billowy puff: many soft lobes (big ones first, small detail on top). Direction-neutral shading only,
  // because sprites rotate; the sunlit-top / dark-base grading is done per puff via its colour
  for (let i = 0; i < 46; i++) {
    const big = i < 14, x = 64 + (Math.random() - 0.5) * (big ? 46 : 70), y = 64 + (Math.random() - 0.5) * (big ? 46 : 70);
    const r = big ? 20 + Math.random() * 22 : 6 + Math.random() * 12;
    const grd = g.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
    const a = big ? 0.32 : 0.22;
    grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(0.55, `rgba(222,222,222,${a * 0.75})`); grd.addColorStop(1, 'rgba(190,190,190,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  // fade the edges so sprites never show a square border
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function flameFrames() {
  return Array.from({ length: 10 }, (_, frame) => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 144;
    const g = c.getContext('2d'), phase = frame / 10 * Math.PI * 2;
    for (let i = 0; i < 7; i++) {
      const a = phase + i * 2.38, x = 48 + Math.sin(i * 4.6) * 23;
      const top = 8 + i * 8 + 12 * (1 + Math.sin(a));
      const bend = Math.cos(a) * 15, w = i < 3 ? 19 : 11;
      const grad = g.createLinearGradient(0, 139, 0, top);
      grad.addColorStop(0, 'rgba(255,158,16,0)');
      grad.addColorStop(0.12, i < 3 ? 'rgba(255,192,52,0.92)' : 'rgba(255,240,147,0.95)');
      grad.addColorStop(0.42, 'rgba(255,118,18,0.82)');
      grad.addColorStop(0.75, 'rgba(219,57,5,0.5)');
      grad.addColorStop(1, 'rgba(183,33,0,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(x - w, 134);
      g.bezierCurveTo(x - w * 1.2, 109, x + bend - w, top + 27, x + bend, top);
      g.bezierCurveTo(x + bend - w * 0.3, top + 25, x + w * 1.4, 94, x + w, 132);
      g.quadraticCurveTo(x, 146, x - w, 134); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

function waveTex() {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d'), grd = g.createRadialGradient(48, 48, 3, 48, 48, 48);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0)');
  grd.addColorStop(0.79, 'rgba(255,255,255,0.74)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 96, 96);
  return new THREE.CanvasTexture(c);
}

// burnt ground: dark in the middle, thin rays outwards
const SCORCH_MAX = 96;
function scorchTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  grd.addColorStop(0, 'rgba(18,13,9,0.62)'); grd.addColorStop(0.45, 'rgba(26,19,13,0.42)'); grd.addColorStop(1, 'rgba(30,22,15,0)'); g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * 6.283, r0 = 8 + Math.random() * 18, r1 = r0 + 10 + Math.random() * 28, w = 0.03 + Math.random() * 0.06;
    g.fillStyle = `rgba(16,11,8,${0.05 + Math.random() * 0.14})`; g.beginPath(); g.moveTo(64 + Math.cos(a - w) * r0, 64 + Math.sin(a - w) * r0); g.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); g.lineTo(64 + Math.cos(a + w) * r0, 64 + Math.sin(a + w) * r0); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// the sparks and clods of a blast in the volumetric look: how many, how fast, how thick
const BLAST_BITS = { fire: { sparks: 46, speed: 5.5, clods: 0, w: 0.011 }, he: { sparks: 80, speed: 14, clods: 26, w: 0.014 }, c4: { sparks: 240, speed: 24, clods: 110, w: 0.03 } };

const BLAST_LOOK = {
  fire: { hot: 12, smoke: 8, sparks: 34, size: 1.3, height: 2.0, speed: 2.8, haze: 2.0, ring: 3.2, wave: 0.5,
    light: [44, 12, 0.55], dust: '#d3923c' },
  he: { hot: 14, smoke: 14, sparks: 52, size: 2.1, height: 3.1, speed: 4.5, haze: 3.0, ring: 5.3, wave: 0.72,
    light: [72, 21, 0.48], dust: '#ba8b5c' },
  c4: { hot: 26, smoke: 31, sparks: 138, size: 5.3, height: 5.9, speed: 9, haze: 6.0, ring: 18, wave: 1.45,
    light: [210, 54, 1.25], dust: '#c0996e' },
};

class Particles {
  constructor(scene, max, size, additive = false, { map = null, opacity = 1 } = {}) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.geo = g;
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size, map: map || dotTex(), vertexColors: true, transparent: true, depthWrite: false, opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    // nothing alive: the points are not drawn and their buffers not re-uploaded (spawn wakes them up)
    this.points.visible = false; this.active = false;
    scene.add(this.points);
    this.next = 0;
  }
  spawn(x, y, z, vx, vy, vz, r, g, b, life, grav = 9) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    const p = this.pos, v = this.vel, c = this.col, k = i * 3, q = i * 4;
    p[k] = x; p[k + 1] = y; p[k + 2] = z; v[k] = vx; v[k + 1] = vy; v[k + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b; c[q] = r; c[q + 1] = g; c[q + 2] = b; c[q + 3] = 1;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav;
    this.active = true; this.points.visible = true;
  }
  update(dt) {
    if (!this.active) return;
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      alive++;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= this.grav[i] * dt;
      const drag = Math.exp(-dt * 2.5);
      this.vel[k] *= drag; this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.col[i * 4 + 3] = Math.max(0, this.life[i] / this.maxLife[i]);
    }
    if (!alive) { this.active = false; this.points.visible = false; return; }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

export class Effects {
  constructor(world, { lights = true } = {}) {
    // everything but the lights hangs in one group, which volumetrics.js hides while it draws the depth of the scene
    this.world = world; const scene = this.scene = new THREE.Group(); world.add(scene); this.vol = null;
    this.dust = new Particles(scene, 600, 0.18);
    this.blood = new Particles(scene, 300, 0.12);
    this.sparks = new Particles(scene, 200, 0.06, true);
    // soft dust clouds kicked up by bullet impacts (bigger, translucent, drift and rise a little)
    this.smokeTex = smokeTex();
    this.smoke = new Particles(scene, 300, 1.5, false, { map: this.smokeTex, opacity: 0.65 });
    this.puffs = new Particles(scene, 120, 0.55, false, { map: this.smokeTex, opacity: 0.55 });
    // tracers (TRACER_VS): a ring of TRACER_MAX instances, drawn only while one is in flight or fading
    const tg = new THREE.InstancedBufferGeometry(), slots = (n) => new THREE.InstancedBufferAttribute(new Float32Array(TRACER_MAX * n), n).setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]);
    tg.setAttribute('ia', this.trFrom = slots(3)); tg.setAttribute('ib', this.trTo = slots(3)); tg.setAttribute('ip', this.trInfo = slots(3));
    tg.instanceCount = TRACER_MAX;
    this.trMesh = new THREE.Mesh(tg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPx: { value: 0 }, uHalf: { value: 0 } }, vertexShader: TRACER_VS, fragmentShader: TRACER_FS,
      defines: { SPEED: TRACER_SPEED.toFixed(1), START: TRACER_START.toFixed(2) }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.trMesh.frustumCulled = false; this.trMesh.renderOrder = -1;   // before the smoke sprites, so tracers vanish behind smoke
    this.trMesh.visible = false;
    this.ti = 0; this.trClock = 0; this.trEnd = 0;   // trEnd: when the last one is gone
    scene.add(this.trMesh);
    // bullet holes and knife cuts: one instanced mesh (one draw call for all of them), a ring of HOLE_MAX slots, the oldest reused first;
    // aCell picks the drawing in the atlas. Drawn first among the transparent effects (they are decals on opaque walls, under any
    // smoke / tracer / flash). Lit (Lambert), so marks in shade or in a tunnel are not brighter than the wall around them
    const hg = new THREE.PlaneGeometry(1, 1), hm = new THREE.MeshLambertMaterial({ map: decalTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.holeCell = new THREE.InstancedBufferAttribute(new Float32Array(HOLE_MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    hg.setAttribute('aCell', this.holeCell);
    hm.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec4 aCell;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCell.xy + uv * aCell.zw;'); };
    hm.customProgramCacheKey = () => 'wallMark';
    this.holeMesh = new THREE.InstancedMesh(hg, hm, HOLE_MAX);
    this.holeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.holeMesh.count = 0; this.holeMesh.visible = false; this.holeMesh.frustumCulled = false; this.holeMesh.receiveShadow = true; this.holeMesh.renderOrder = -2;
    this.cutTint = new THREE.Color(); for (let i = 0; i < HOLE_MAX; i++) this.holeMesh.setColorAt(i, this.cutTint);   // (from the start: the shader depends on it)
    this.holeMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.holeMesh);
    this.holeObj = new THREE.Object3D(); this.holeV = new THREE.Vector3(); this.holeCap = HOLE_MAX; this.hi = 0; this.holeN = 0;
    // blood stains: decals like the holes (one draw call, a ring), each with its own end time; aAlpha fades it out
    const bg = new THREE.PlaneGeometry(1, 1);
    this.bloodAlpha = new THREE.InstancedBufferAttribute(new Float32Array(BLOOD_MAX), 1);
    bg.setAttribute('aAlpha', this.bloodAlpha);
    const bm = new THREE.MeshLambertMaterial({ map: bloodTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    bm.onBeforeCompile = (s) => {
      s.vertexShader = 'attribute float aAlpha;\nvarying float vFade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aAlpha;');
      s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;');
    };
    bm.customProgramCacheKey = () => 'bloodFade';
    this.bloodMesh = new THREE.InstancedMesh(bg, bm, BLOOD_MAX);
    this.bloodMesh.count = 0; this.bloodMesh.visible = false; this.bloodMesh.frustumCulled = false; this.bloodMesh.receiveShadow = true; this.bloodMesh.renderOrder = -3;
    scene.add(this.bloodMesh);
    this.bloodObj = new THREE.Object3D(); this.bloodEnd = new Float64Array(BLOOD_MAX); this.bi = 0; this.bloodN = 0; this.clock = 0;
    // dynamic muzzle light
    this.light = new THREE.PointLight('#ffc070', 0, 9, 1.5);
    this.lightT = 0;
    // world muzzle flashes
    this.flashes = [];
    for (let i = 0; i < 12; i++) {
      const s = new MuzzleFlash(); s.scale.setScalar(FLASH_WORLD); scene.add(s);
      // warm glow halo around each flash: fakes the muzzle light on quality levels without point lights
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = dotTex()), color: '#ffaa55', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35 }));
      glow.visible = false; scene.add(glow);
      this.flashes.push({ s, glow, life: 0, glow0: 0 });
    }
    this.fi = 0; this.flashV = new THREE.Vector3();
    this.shake = { age: 0, time: 0, power: 0, heavy: false };
    this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.flameFrames = flameFrames();
    this.blastPuffs = Array.from({ length: 105 }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false }));
      sprite.visible = false; scene.add(sprite);
      return { sprite, age: 0, life: 0, velocity: new THREE.Vector3() };
    });
    this.waveMap = waveTex(); this.waveGeometry = new THREE.PlaneGeometry(2, 2);
    this.blastWaves = Array.from({ length: 6 }, () => {
      const mesh = new THREE.Mesh(this.waveGeometry, new THREE.MeshBasicMaterial({
        map: this.waveMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false; scene.add(mesh);
      return { mesh, age: 0, life: 0 };
    });
    this.blastIndex = 0; this.waveIndex = 0;
    this.fireGlowPlane = new THREE.PlaneGeometry(1.65, 1.65);
    this.fireGlowPlane.rotateX(-Math.PI / 2);
    this.fireGlowPose = new THREE.Object3D();
    this.clouds = new Map(); this.fires = new Map(); this.fireCells = new Map();
    // smoke clouds: shared material and octagon, one instanced mesh per cloud (see PUFF_VS)
    const pu = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    pu.map = { value: this.smokeTex };   // not through merge, which would clone (and re-upload) the texture
    this.puffMat = new THREE.ShaderMaterial({ uniforms: pu, vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false, fog: true });
    this.puffShape = puffOctagon();
    this.smokeLow = false;   // fewer puffs per cloud (low preset); applies to clouds that pop after it is set
    this.puffOrder = []; this.puffD = new Float32Array(SMOKE_MAX); this.camLocal = new THREE.Vector3(); this.camDir = new THREE.Vector3();
    this.overlayFull = false;   // the game shows the opaque smoke overlay this frame (see drawSmokes)
    this.flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.flashSprite.visible = false; scene.add(this.flashSprite); this.flashT = 0;
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight('#ffb060', 0, 20, 1.5); this.lights.push({ l, t: 0, max: 1, i0: 0 }); }
    this.li = 0;
    // fires borrow from a fixed pool: adding a light later would recompile every material (a hitch)
    this.fireLights = [0, 1].map(() => new THREE.PointLight('#ff7a2a', 0, 9, 1.6));
    // every point light is lit per pixel on all surfaces, so lower quality settings leave them out
    this.pointLights = [this.light, ...this.lights.map(L => L.l), ...this.fireLights];
    this.setLights(lights);
    // dropped magazines from other players' reloads
    this.mags = [];
    const mg = new THREE.BoxGeometry(0.035, 0.16, 0.07), mm = new THREE.MeshLambertMaterial({ color: '#2c2c2e' });
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(mg, mm); m.visible = false; scene.add(m); this.mags.push({ m, vy: 0, life: 0, floor: 0 }); }
    this.mi = 0;
    // scorch marks: flat on the ground, an instanced ring like the bullet holes
    this.scorchMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: scorchTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), SCORCH_MAX);
    this.scorchMesh.count = 0; this.scorchMesh.visible = false; this.scorchMesh.frustumCulled = false; this.scorchMesh.receiveShadow = true; this.scorchMesh.renderOrder = -2.5; this.si = 0; this.scorchN = 0;
    scene.add(this.scorchMesh);
    this.bits = new Bits(scene);
    for (const o of [this.dust, this.blood, this.sparks, this.smoke, this.puffs]) behindSmoke(o.points.material);
    for (const f of this.flashes) { behindSmoke(f.s.material, true); behindSmoke(f.glow.material); }
    behindSmoke(this.trMesh.material); behindSmoke(this.flashSprite.material);
  }
  // the volumetric look of smoke, blasts and fire (volumetrics.js), or null: the sprites below. Clouds and fires are built again
  setVolumetrics(vol) {
    if (this.vol === vol) return;
    for (const c of this.clouds.values()) if (c.group) { this.scene.remove(c.group); for (const sl of c.slices) sl.geo.dispose(); }
    this.clouds.clear(); const on = this.lightsOn; this.syncFires([], 0); this.vol?.dispose(); this.setLights(false); this.vol = vol; this.setLights(on);
  }
  // burnt ground: as large as the floor there is flat
  scorch(x, y, z, size) {
    const flat = (r) => { for (let i = 0; i < 8; i++) if (Math.abs(standHeight(x + Math.cos(i * 0.7854) * r, z + Math.sin(i * 0.7854) * r, y + 0.2) - y) > 0.07) return false; return true; };
    while (size > 0.7 && !flat(size * 0.42)) size *= 0.75;
    if (size <= 0.7) return;
    const m = this.scorchMesh, i = this.si++ % SCORCH_MAX, o = this.holeObj;
    o.position.set(x, y + 0.012 + (i % 7) * 0.001, z); o.rotation.set(0, Math.random() * 6.28, 0); o.scale.set(size, 1, size); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true;
    this.scorchN = Math.min(SCORCH_MAX, this.scorchN + 1); m.count = this.scorchN; m.visible = true;
  }
  setLights(on) {
    this.lightsOn = on;
    // (volumetrics.js lights the scene around fires and blasts itself, with shadows: then only the muzzle light is left here)
    for (const l of this.pointLights) { if (on && (!this.vol || l === this.light)) this.world.add(l); else { this.world.remove(l); l.intensity = 0; } }
  }
  // strength: 1 = your own rifle; stay: seconds the path can still be seen behind the bullet (0: only the short streak that flies along)
  tracer(from, to, strength = 1, stay = 0) {
    const len = from.distanceTo(to);
    if (len < 1.5) return;
    const i = this.ti++ % TRACER_MAX;
    this.trFrom.setXYZ(i, from.x, from.y, from.z); this.trTo.setXYZ(i, to.x, to.y, to.z); this.trInfo.setXYZ(i, this.trClock, strength, stay);
    this.trFrom.needsUpdate = this.trTo.needsUpdate = this.trInfo.needsUpdate = true;
    this.trEnd = Math.max(this.trEnd, this.trClock + Math.max(stay, (24 + len * 0.64) / TRACER_SPEED) + len / TRACER_SPEED);
    this.trMesh.visible = true;
  }
  updateTracers(dt) {
    if (!this.trMesh.visible) return;
    this.trClock += Math.min(dt, 0.04);
    if (this.trClock > this.trEnd) { this.trMesh.visible = false; this.trClock = this.trEnd = 0; this.trInfo.array.fill(0); return; }   // (the clock starts over: 32-bit floats in the shader)
    const u = this.trMesh.material.uniforms, H = Math.max(1, innerHeight);
    u.uTime.value = this.trClock; u.uPx.value = 2 / H; u.uHalf.value = 2 / H * TRACER_PX * Math.max(1, H / 720);
  }
  // end: where the bullet went ([x, y, z]), which turns the flash along the barrel; id: the weapon
  muzzle(pos, end, id) {
    const f = this.flashes[this.fi++ % this.flashes.length], st = flashStyle(id), v = this.flashV;
    f.s.position.copy(pos);
    if (end && v.fromArray(end).sub(pos).lengthSq() > 1e-4) f.s.quaternion.setFromUnitVectors(BARREL, v.normalize());
    f.s.hot = 0; const p = f.s.fire(st); f.life = 0.05; f.glow0 = 0.22 * p * Math.min(1, st.light);
    f.glow.position.copy(pos); f.glow.visible = true; f.glow.scale.setScalar(0.35 + 0.95 * st.light); f.glow.material.opacity = f.glow0;
    this.light.position.copy(pos); this.light.intensity = 6 * st.light * p; this.lightT = 0.05;
  }
  impact(p, n, kind) {
    if (kind === 1) {
      for (let i = 0; i < 10; i++) this.blood.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.55, 0.03, 0.03, 0.5 + Math.random() * 0.3);
      return;
    }
    if (kind !== 0) return;
    const wall = raycast(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1, -n.x, -n.y, -n.z, 0.3), surf = wall ? wallSurface(wall.material) : 'stone';
    const size = (surf === 'wood' ? 0.15 : surf === 'metal' ? 0.13 : 0.17) * (0.8 + Math.random() * 0.45);
    // (on a floor any turn will do; on a wall only a little, the drawing is lit from above)
    this.wallMark(p, n, surf === 'sand' ? 'stone' : surf, size, size, Math.abs(n.y) > 0.7 ? Math.random() * 6.2832 : (Math.random() - 0.5) * (surf === 'wood' ? 0.2 : 1.2));
    // chips and dust in the colour of what was hit (not lighter: a pale clump would stand out as a dot from far away), a little apart
    const [cr, cg, cb] = CHIPS[surf];
    for (let i = 0; i < 6; i++) {
      const x = n.x * 1.5 + (Math.random() - 0.5) * 1.5, y = n.y * 1.5 + Math.random() * 1.2, z = n.z * 1.5 + (Math.random() - 0.5) * 1.5, d = i * 0.02, k = 0.8 + Math.random() * 0.4;
      this.dust.spawn(p.x + x * d, p.y + y * d, p.z + z * d, x, y, z, cr * k, cg * k, cb * k, 0.4 + Math.random() * 0.4, 3);
    }
    // (sparks start a little apart: they add up, and all of them on one point is a glowing dot at the end of the bullet's path)
    for (let i = surf === 'metal' ? 3 : surf === 'wood' ? 0 : 2; i > 0; i--) {
      const x = n.x * 3 + (Math.random() - 0.5) * 4, y = n.y * 3 + Math.random() * 3, z = n.z * 3 + (Math.random() - 0.5) * 4, d = 0.01 + i * 0.015;
      this.sparks.spawn(p.x + x * d, p.y + y * d, p.z + z * d, x, y, z, 0.8, 0.5, 0.22, 0.15);
    }
    for (let i = 0; i < 2; i++) {
      const s = 0.4 + Math.random() * 0.5, k = 0.85 + Math.random() * 0.15;
      this.puffs.spawn(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1, n.x * s + (Math.random() - 0.5) * 0.4, n.y * s + 0.15 + Math.random() * 0.3, n.z * s + (Math.random() - 0.5) * 0.4,
        cr * k, cg * k, cb * k, 0.7 + Math.random() * 0.5, -0.15);
    }
  }
  // a thing of the map in box b breaks (map-mesh.js BREAKS): the bullet marks on it go with it, dust and sparks fly along d
  breakUp(b, d) {
    const m = this.holeMesh, o = this.holeObj, near = 0.06;
    for (let i = 0; i < this.holeN; i++) {
      m.getMatrixAt(i, o.matrix); const e = o.matrix.elements;
      if (e[12] < b.x0 - near || e[12] > b.x1 + near || e[13] < b.y0 - near || e[13] > b.y1 + near || e[14] < b.z0 - near || e[14] > b.z1 + near) continue;
      m.setMatrixAt(i, o.matrix.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < 36; i++) {
      const x = b.x0 + Math.random() * (b.x1 - b.x0), y = b.y0 + Math.random() * (b.y1 - b.y0), z = b.z0 + Math.random() * (b.z1 - b.z0), s = 0.4 + Math.random() * 1.6, metal = b.kind === 'metal', c = 0.36 + Math.random() * 0.14, j = () => (Math.random() - 0.5) * 1.4;
      if (i < 12 && metal) this.sparks.spawn(x, y, z, d[0] * 3 + j() * 2, 1 + Math.random() * 2, d[2] * 3 + j() * 2, 0.8, 0.5, 0.22, 0.25);
      if (i < 14) this.puffs.spawn(x, y, z, d[0] * s * 0.5 + j() * 0.3, 0.1 + Math.random() * 0.3, d[2] * s * 0.5 + j() * 0.3, c, c * 0.95, c * 0.88, 0.8 + Math.random() * 0.6, -0.1);
      this.dust.spawn(x, y, z, d[0] * s * 1.6 + j(), Math.random() * 1.5, d[2] * s * 1.6 + j(), c * 0.8, c * 0.74, c * 0.68, 0.6 + Math.random() * 0.5, 3);
    }
  }
  // puts one drawing of the atlas on a surface at p with the normal n, w x h metres; turn: radians in the surface, counted from
  // `along` (a direction the drawing's long side follows) or, without it, from level
  wallMark(p, n, kind, w, h, turn, along = null, tint = '#ffffff') {
    const o = this.holeObj, v = this.holeV, slot = this.hi++ % this.holeCap, off = 0.007 + Math.random() * 0.005;
    o.position.set(p.x + n.x * off, p.y + n.y * off, p.z + n.z * off);
    o.lookAt(o.position.x + n.x, o.position.y + n.y, o.position.z + n.z);
    if (along) { const x = v.set(1, 0, 0).applyQuaternion(o.quaternion).dot(along), y = v.set(0, 1, 0).applyQuaternion(o.quaternion).dot(along); turn += Math.atan2(y, x); }
    o.rotateZ(turn); o.scale.set(w, h, 1); o.updateMatrix();
    const list = DECAL_CELLS[kind], c = list[Math.random() * list.length | 0], wide = kind === 'slash' || kind === 'stab' ? 0.5 : 0.25, m = this.holeMesh;
    const u = c % 4 / 4, flip = Math.random() < 0.5;   // (mirrored half of the time: twice as many different ones)
    m.setMatrixAt(slot, o.matrix); m.setColorAt(slot, this.cutTint.set(tint)); m.instanceColor.needsUpdate = true;
    this.holeCell.setXYZW(slot, flip ? u + wide : u, 0.75 - (c >> 2) / 4, flip ? -wide : wide, 0.25);
    this.holeN = Math.min(this.holeCap, this.holeN + 1); m.count = this.holeN; m.visible = true;
    m.instanceMatrix.needsUpdate = true; this.holeCell.needsUpdate = true;
  }
  // a knife on a wall or a floor. right: which way is right for the one who holds it. A light slash leaves a long thin cut, about
  // level; the heavy hook a shorter one, steep, from below up to the left. Only a little scraped-off dust, no sparks
  knifeMark(p, n, right, heavy) {
    const t = right.addScaledVector(n, -right.dot(n));
    if (t.lengthSq() < 0.01) t.set(-n.z, 0, n.x);   // (hit edge-on: any direction in the surface)
    if (t.lengthSq() < 0.01) t.set(1, 0, 0);
    t.normalize();
    const turn = heavy ? 1.7 + Math.random() * 0.4 : (Math.random() - 0.5) * 0.6, c = Math.cos(turn), s = Math.sin(turn);
    let w = heavy ? 0.3 + Math.random() * 0.06 : 0.38 + Math.random() * 0.1;
    // the ends must not hang in the air past an edge: the cut gets shorter there. (n x t is the other direction in the surface)
    const dx = t.x * c + (n.y * t.z - n.z * t.y) * s, dy = t.y * c + (n.z * t.x - n.x * t.z) * s, dz = t.z * c + (n.x * t.y - n.y * t.x) * s;
    const on = (d) => raycast(p.x + n.x * 0.05 + dx * d, p.y + n.y * 0.05 + dy * d, p.z + n.z * 0.05 + dz * d, -n.x, -n.y, -n.z, 0.1);
    for (let k = 0; k < 2 && !(on(w * 0.45) && on(-w * 0.45)); k++) w *= 0.6;
    const wall = on(0), surf = wall ? wallSurface(wall.material) : 'stone', [cr, cg, cb] = CHIPS[surf];
    this.wallMark(p, n, heavy ? 'stab' : 'slash', w, w * 0.5, turn, t, CUT_TINT[surf]);
    for (let i = 0; i < 3; i++) { const d = (Math.random() - 0.5) * w * 0.8; this.dust.spawn(p.x + dx * d + n.x * 0.02, p.y + dy * d + n.y * 0.02, p.z + dz * d + n.z * 0.02, n.x * 0.5 + (Math.random() - 0.5) * 0.4, n.y * 0.5 + Math.random() * 0.3, n.z * 0.5 + (Math.random() - 0.5) * 0.4, cr, cg, cb, 0.2 + Math.random() * 0.15, 4); }
  }
  // blood thrown out of a hit at (x, y, z) along the unit vector (dx, dy, dz): a stain on whatever stands behind (a few metres at
  // most) and drops on the floor under the victim; big: the killing hit. life: seconds the stains stay (Infinity: the whole round)
  bloodSplat(x, y, z, dx, dy, dz, big = false, life = Infinity) {
    const jit = () => (Math.random() - 0.5) * 0.3, size = (s) => s * (0.7 + Math.random() * 0.6);
    let vx = dx + jit(), vy = dy + jit() - 0.08, vz = dz + jit();
    const l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l;
    const wall = raycast(x, y, z, vx, vy, vz, big ? 4 : 3);
    if (wall) this.bloodDecal(wall, size(big ? 0.8 : 0.45), life);
    const h = Math.hypot(dx, dz), ux = h > 1e-3 ? dx / h : 0, uz = h > 1e-3 ? dz / h : 0;
    let r = 0.2 + Math.random() * (big ? 0.6 : 1);
    const stop = raycast(x, y, z, ux, 0, uz, r + 0.15);
    if (stop) r = Math.max(0, stop.t - 0.2);
    const floor = raycast(x + ux * r, y, z + uz * r, 0, -1, 0, 3);
    if (floor && floor.ny > 0.5) this.bloodDecal(floor, size(big ? 0.75 : 0.32), life);
    for (let i = 0; i < 6; i++) this.blood.spawn(x, y, z, dx * 2.5 + (Math.random() - 0.5), dy * 2 + Math.random(), dz * 2.5 + (Math.random() - 0.5), 0.5, 0.02, 0.02, 0.35 + Math.random() * 0.25);
  }
  bloodDecal(hit, size, life) {
    const { nx, ny, nz } = hit;
    // two directions in the surface: a stain must not hang in the air over an edge, so it shrinks once, or is left out
    let ax = Math.abs(ny) < 0.9 ? -nz : 0, ay = Math.abs(ny) < 0.9 ? 0 : nz, az = Math.abs(ny) < 0.9 ? nx : -ny;
    const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
    const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
    const on = (a, b) => raycast(hit.x + nx * 0.05 + ax * a + bx * b, hit.y + ny * 0.05 + ay * a + by * b, hit.z + nz * 0.05 + az * a + bz * b, -nx, -ny, -nz, 0.1);
    const fits = (r) => on(r, 0) && on(-r, 0) && on(0, r) && on(0, -r);
    if (!fits(size * 0.4)) { size *= 0.5; if (!fits(size * 0.4)) return; }
    const o = this.bloodObj, slot = this.bi++ % BLOOD_MAX, off = 0.006 + Math.random() * 0.004;
    o.position.set(hit.x + nx * off, hit.y + ny * off, hit.z + nz * off);
    o.lookAt(o.position.x + nx, o.position.y + ny, o.position.z + nz);
    o.rotation.z = Math.random() * 6.2832;
    o.scale.set(size, size, 1); o.updateMatrix();
    const m = this.bloodMesh;
    m.setMatrixAt(slot, o.matrix);
    this.bloodEnd[slot] = this.clock + life; this.bloodAlpha.array[slot] = 1;
    this.bloodN = Math.min(BLOOD_MAX, this.bloodN + 1); m.count = this.bloodN; m.visible = true;
    m.instanceMatrix.needsUpdate = true; this.bloodAlpha.needsUpdate = true;
  }
  fadeBlood() {
    const A = this.bloodAlpha.array;
    for (let i = 0; i < this.bloodN; i++) {
      const left = this.bloodEnd[i] - this.clock;
      if (left >= BLOOD_FADE) continue;
      const a = Math.fround(Math.max(0, left / BLOOD_FADE));
      if (A[i] !== a) { A[i] = a; this.bloodAlpha.needsUpdate = true; }
    }
  }
  explosion(p) {
    this.blast(p, 'c4');
  }
  blast(p, kind) {
    const ground = standHeight(p.x, p.z, p.y);
    if (p.y - ground < 1.2 && p.y > -100 && kind !== 'fire') this.scorch(p.x, ground, p.z, kind === 'c4' ? 6 : 2.6);
    if (this.vol) {
      const K = BLAST_BITS[kind], rnd = Math.random, less = this.vol.scale < 0.45 ? 0.6 : 1; this.vol.blast(p, kind);
      for (let i = 0; i < K.sparks * less; i++) {
        const a = rnd() * 6.283, u = rnd() * 1.15 - 0.15, q = Math.sqrt(Math.max(0, 1 - u * u)), v = K.speed * (0.35 + rnd() * 0.9), h = rnd();
        this.bits.add(p.x, p.y + 0.15, p.z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, [3.4, 1.5 + h, 0.35 + h * 0.6], (kind === 'c4' ? 0.8 : 0.35) + rnd() * (kind === 'c4' ? 1.6 : 0.75), { floor: ground, w: K.w * (0.6 + rnd() * 0.8), drag: 1.8 });
      }
      for (let i = 0; i < K.clods * less; i++) {
        const a = rnd() * 6.283, v = K.speed * (0.12 + rnd() * 0.32), up = K.speed * (0.2 + rnd() * 0.4), c = 0.10 + rnd() * 0.16;
        this.bits.add(p.x, ground + 0.1, p.z, Math.cos(a) * v, up, Math.sin(a) * v, [c, c * 0.8, c * 0.58], 0.9 + rnd() * 1.1, { hot: false, floor: ground, w: (0.012 + rnd() * 0.03) * (kind === 'c4' ? 2.2 : 1), drag: 0.5 });
      }
      return;
    }
    const look = BLAST_LOOK[kind], density = this.smokeLow ? 0.62 : 1;
    this.burstLight(p, kind === 'fire' ? '#ff8838' : '#ffb866', ...look.light);
    const floor = standHeight(p.x, p.z, p.y);
    if (p.y - floor < 2.6) {
      const wave = this.blastWaves[this.waveIndex++ % this.blastWaves.length];
      wave.age = 0; wave.life = look.wave; wave.radius = look.ring;
      wave.mesh.position.set(p.x, floor + 0.07, p.z);
      wave.mesh.scale.setScalar(0.12);
      wave.mesh.material.opacity = 0.51;
      wave.mesh.material.color.set(look.dust);
      wave.mesh.visible = true;
    }
    const hot = Math.ceil(look.hot * density), count = hot + Math.ceil(look.smoke * density);
    for (let i = 0; i < count; i++) {
      const puff = this.blastPuffs[this.blastIndex++ % this.blastPuffs.length];
      const a = Math.random() * Math.PI * 2, v = look.speed * (0.07 + Math.random() * 0.46);
      puff.hot = i < hot;
      puff.age = 0; puff.delay = puff.hot ? Math.random() * 0.085 : 0.08 + Math.random() * 0.27;
      puff.life = puff.hot ? (kind === 'c4' ? 0.54 : 0.31) + Math.random() * (kind === 'c4' ? 0.9 : 0.45) :
        look.haze * (0.63 + Math.random() * 0.4);
      puff.size = look.size * (0.55 + Math.random() * 0.85);
      puff.spin = (Math.random() - 0.5) * 0.75;
      puff.velocity.set(Math.cos(a) * v, look.height * (0.25 + Math.random() * 0.85), Math.sin(a) * v);
      puff.sprite.position.set(p.x + Math.cos(a) * 0.22, p.y + 0.13 + Math.random() * look.size * 0.18, p.z + Math.sin(a) * 0.22);
      const mat = puff.sprite.material;
      mat.rotation = a; mat.opacity = 0;
      mat.blending = puff.hot ? THREE.AdditiveBlending : THREE.NormalBlending;
      mat.color.set(puff.hot ? '#ff9e31' : look.dust).multiplyScalar(puff.hot ? 1 : 0.48 + Math.random() * 0.22);
      puff.sprite.visible = false;
    }
    for (let i = 0; i < look.sparks * density; i++) {
      const a = Math.random() * Math.PI * 2, speed = look.speed * (0.45 + Math.random() * 1.25);
      this.sparks.spawn(p.x, p.y + 0.22, p.z, Math.cos(a) * speed, look.height * (0.5 + Math.random() * 1.8),
        Math.sin(a) * speed, 1, 0.42 + Math.random() * 0.45, 0.12, 0.35 + Math.random() * (kind === 'c4' ? 1.7 : 0.7), 9);
    }
  }
  startShake(dist, heavy) {
    if (this.reduceMotion) return;
    const power = Math.max(0, 1 - dist / (heavy ? 74 : 18)) ** 1.4;
    if (power <= 0) return;
    const current = this.shake;
    const strength = power * (heavy ? 1.9 : 0.68);
    if (current.age < current.time && current.power * (1 - current.age / current.time) > strength) return;
    this.shake = { age: 0, time: heavy ? 3.3 : 0.95, power: strength, heavy };
  }
  shakeCamera(cam) {
    const s = this.shake;
    if (s.age >= s.time) return;
    const a = s.age, strength = s.power * Math.min(1, a * 32) * (1 - a / s.time) ** 2;
    const w = s.heavy ? 34 : 52;
    cam.position.x += Math.sin(a * w) * 0.105 * strength;
    cam.position.y += (Math.sin(a * w * 1.37) + Math.sin(a * w * 0.58) * 0.34) * 0.08 * strength;
    cam.rotation.z += Math.sin(a * w * 0.79) * 0.012 * strength;
  }
  // short-lived point light (explosions, flashes, molotov bursts)
  burstLight(p, color, intensity, dist, dur) {
    const L = this.lights[this.li++ % this.lights.length];
    L.l.color.set(color); L.l.position.set(p.x, p.y + 0.5, p.z); L.l.distance = dist;
    L.l.intensity = intensity; L.i0 = intensity; L.t = dur; L.max = dur;
  }
  heExplosion(p) {
    this.blast(p, 'he');
  }
  flashBurst(p) {
    this.flashSprite.position.copy(p); this.flashSprite.visible = true; this.flashT = 0.12;
    if (this.vol) this.vol.flash(p, [1, 0.97, 0.9], 130, 32, 0.22); else this.burstLight(p, '#ffffff', 120, 30, 0.15);
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
      this.sparks.spawn(p.x, p.y, p.z, Math.cos(a) * s, Math.random() * 5 - 1, Math.sin(a) * s, 1, 1, 0.9, 0.25, 6);
    }
  }
  smokePop(p) {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2;
      this.dust.spawn(p.x, p.y + 0.1, p.z, Math.cos(a) * s, Math.random() * 2, Math.sin(a) * s, 0.8, 0.8, 0.78, 0.6, 2);
    }
  }
  fireBreak(p, fizzle) {
    if (!fizzle) { this.blast(p, 'fire'); return; }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4;
      this.smoke.spawn(p.x, p.y + 0.2, p.z, Math.cos(a) * s * 0.4, 1 + Math.random(), Math.sin(a) * s * 0.4, 0.5, 0.5, 0.5, 1.2, -0.4);
    }
  }
  fireTrail(p) {
    this.sparks.spawn(p.x, p.y + 0.15, p.z, (Math.random() - 0.5) * 0.6, 0.82, (Math.random() - 0.5) * 0.6, 1, 0.63, 0.24, 0.29, -0.8);
  }
  dropMag(p) {
    const g = this.mags[this.mi++ % this.mags.length];
    g.m.position.set(p.x, p.y, p.z); g.m.rotation.set(0, Math.random() * 6, 0.3);
    g.vy = 0; g.life = 5; g.floor = standHeight(p.x, p.z, p.y) + 0.035; g.m.visible = true;
  }

  // smoke clouds follow the snapshot: full in 0.8 s, dense for the duration, thin out at the end.
  // The cloud fills the shared smoke volume (physics.js SMOKE: a blanket from the floor up to a dome) so what you see
  // is what blocks sight: a ground skirt of puffs laid on the actual floor under them (heightAt, so it follows steps
  // and ramps) keeps feet and legs hidden, the rest fill the walls and the dome.
  syncSmokes(list, dt) {
    const seen = this.smokeSeen || (this.smokeSeen = new Set());
    seen.clear();
    for (let s of list) {
      seen.add(s.id);
      let c = this.clouds.get(s.id);
      // the holes move with the snapshots (20 to 30 a second): their size eases in between
      if (s.holes) { const was = c?.s.holes; s = { ...s, holes: s.holes.map((h, i) => [h[0], h[1], h[2], was?.[i] && was[i][0] === h[0] ? was[i][3] + (h[3] - was[i][3]) * Math.min(1, dt * 18) : h[3]]) }; }
      if (this.vol) {
        if (!c) { this.clouds.set(s.id, c = { s: null }); this.smokePop(new THREE.Vector3(s.x, s.y, s.z)); }
        c.s = s; c.k = smokeBloom(s.age) * smokeLeft(s.left) ** 3.5; c.solid = smokeSolid(s.age, s.left); this.vol.smoke(s);
        continue;
      }
      if (!c) {
        const lay = SMOKE_LAYOUT, n = lay.total;
        const RING = lay.ring, FLR = RING + lay.floor, MID = FLR + lay.mid, CRN = MID + lay.crown;
        // a few instanced meshes per cloud, each a depth slice of its puffs (see drawSmokes)
        const group = new THREE.Group(), slices = [];
        for (let k = 0; k < SMOKE_SLICES; k++) {
          const geo = new THREE.InstancedBufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(this.puffShape.pos, 3));
          geo.setIndex(this.puffShape.idx);
          const ia = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), ib = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), ir = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
          for (const a of [ia, ib, ir]) a.setUsage(THREE.DynamicDrawUsage);
          geo.setAttribute('ia', ia); geo.setAttribute('ib', ib); geo.setAttribute('ir', ir);
          geo.instanceCount = 0;
          // three culls by this sphere and sorts transparent objects by its centre: drawSmokes moves the centre to the
          // slice's nearest puff; the radius covers the whole cloud wherever the centre is inside it
          geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2 * (SMOKE.r + SMOKE.top) + 3);
          const mesh = new THREE.Mesh(geo, this.puffMat);
          group.add(mesh); slices.push({ mesh, geo });
        }
        c = { group, slices, puffs: [], s: { x: s.x, y: s.y, z: s.z, dr: s.dr } };
        const R = SMOKE.r;
        const a0 = Math.random() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          const ring = i < RING, flr = !ring && i < FLR, mid = !ring && !flr && i < MID, crown = i >= MID && i < CRN;
          const skirt = ring || flr;
          let off = null;
          for (let tries = 0; tries < 4 && !off; tries++) {
            // the rings are evenly spaced (jittered) so there is no gap at the rim; the rest are spread over the disc
            const u = ring ? a0 + (i + Math.random() * 0.5) * Math.PI * 2 / RING
              : mid ? a0 + (i - FLR + 0.5 + Math.random() * 0.5) * Math.PI * 2 / lay.mid : crown ? a0 + (i - MID + Math.random() * 0.5) * Math.PI * 2 / (lay.crown - 2) : Math.random() * Math.PI * 2;
            const d = (crown ? (i < CRN - 2 ? 0.5 + Math.random() * 0.1 : 0.12) : ring ? 0.8 + Math.random() * 0.15 : flr ? Math.sqrt(Math.random()) * 0.55 : mid ? 0.72 + Math.random() * 0.16 : Math.sqrt(Math.random()) * 0.72) * R * (1 - tries * 0.2);
            const x = Math.cos(u) * d, z = Math.sin(u) * d;
            // the floor under the puff, relative to the pop point (a step down is filled, down to SMOKE.drop)
            const g = Math.max(-smokeDrop(s), standHeight(s.x + x, s.z + z, s.y) - s.y), ceil = smokeCeil(c.s, d) - s.y;
            if (g > ceil - 0.6) continue;   // a wall or a high box here: pull the puff in
            const room = Math.max(0, ceil - 0.5 - g);   // height of free column above that floor, under the cloud's top
            // over a step down the column is taller: lift the waist ring with it (puffs there also get bigger, below)
            const h = skirt ? 0.45 + Math.random() * 0.35 : mid ? Math.min(room, 1.6 + Math.random() * 0.6 + Math.max(0, -g) * 0.5) : crown ? Math.max(0.6, room - 0.15) : Math.min(room, 0.9 + Math.random() * Math.max(0, room - 0.9));
            off = { x, z, g, h };
          }
          if (!off) off = { x: 0, z: 0, g: 0, h: skirt ? 0.6 : 1.2 + Math.random() * 2 };
          // sunlit top of the cloud is brighter than its base (linear rgb, as the shader works in linear)
          const L = (0.62 + Math.random() * 0.14) * (0.84 + 0.22 * Math.min(1, (off.g + off.h) / SMOKE.top));
          const col = new THREE.Color().setHSL(0.1, 0.13, L * 0.93);
          const big = 1 + Math.max(0, -off.g) * 0.3;
          c.puffs.push({ off, r: col.r, g: col.g, b: col.b, x: 0, y: 0, z: 0, sz: 0, a: 0, rot: Math.random() * 6, op: i < CRN ? 1 : 0.9,
            size: big * (ring ? 2.9 + Math.random() * 0.6 : flr ? 2.5 + Math.random() * 0.9 : mid ? 2.8 + Math.random() * 0.8 : 2.6 + Math.random() * 1.8), spin: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6 });
        }
        group.position.set(s.x, s.y, s.z);
        this.scene.add(group); this.clouds.set(s.id, c);
        this.smokePop(new THREE.Vector3(s.x, s.y, s.z));
      }
      const grow = smokeBloom(s.age), fade = smokeLeft(s.left), spread = 0.16 + 0.84 * grow;
      c.k = Math.min(1, s.age * 6) * fade ** 3.5;   // 0..1 how dense the puffs are now
      c.s.holes = s.holes;
      c.solid = smokeSolid(s.age, s.left);    // blocks sight in the sim right now (the overlay is full inside it then)
      for (const p of c.puffs) {
        p.ph += dt * 0.3;
        // blooms outwards and upwards from the canister. While it spreads each puff sits on the floor where it is now
        // (a step down on the way out), never higher than its final floor or the pop floor (so not on top of a wall)
        const px = p.off.x * spread, pz = p.off.z * spread;
        const g = grow < 1 ? Math.min(Math.max(-smokeDrop(c.s), standHeight(c.s.x + px, c.s.z + pz, c.s.y) - c.s.y), Math.max(p.off.g, 0)) : p.off.g;
        p.x = px + Math.sin(p.ph) * 0.15; p.y = g + p.off.h * (0.35 + 0.65 * grow); p.z = pz + Math.cos(p.ph) * 0.15;
        p.sz = p.size * (0.4 + 0.6 * grow) * (1 + (1 - fade) * 0.4);
        p.rot += p.spin * dt;
        p.a = p.op * c.k; if (s.holes) for (const h of s.holes) p.a *= Math.max(0, Math.min(1, (Math.hypot(s.x + p.x - h[0], s.y + p.y - h[1], s.z + p.z - h[2]) - h[3]) / 0.8));   // the rims and the floor layer fully opaque, the fill a little less
      }
    }
    for (const [id, c] of this.clouds) if (!seen.has(id)) { if (c.group) { this.scene.remove(c.group); for (const sl of c.slices) sl.geo.dispose(); } this.clouds.delete(id); }
  }
  // per frame, after the camera moved: write each cloud's puffs into its instance buffers, back to front by depth
  // along the view axis (the puffs face the camera plane, like sprites). Each cloud is drawn in SMOKE_SLICES depth
  // slices, each sorted by three.js among the other transparent effects at its nearest puff: a muzzle flash or a
  // flame inside or behind the near side of a cloud is drawn before the puffs in front of it and stays hidden, as
  // it was with one sprite per puff.
  // When the game shows the fully opaque screen overlay (camera deep inside a formed cloud, overlayFull set by the
  // game each frame) the puffs around the camera would each fill the screen many times over for nothing: no smoke
  // is drawn then.
  drawSmokes(cam) {
    const full = this.overlayFull && this.clouds.size > 0;
    if (this.vol) return;
    const order = this.puffOrder, D = this.puffD, cl = this.camLocal, fw = cam.getWorldDirection(this.camDir);
    for (const c of this.clouds.values()) {
      c.group.visible = !full;
      if (full) continue;
      cl.set(cam.position.x - c.s.x, cam.position.y - c.s.y, cam.position.z - c.s.z);
      order.length = 0;
      for (let i = 0; i < c.puffs.length; i++) {
        const p = c.puffs[i];
        if (p.a <= 0.002) continue;
        D[i] = (p.x - cl.x) * fw.x + (p.y - cl.y) * fw.y + (p.z - cl.z) * fw.z;
        // a billboard's view depth is its centre's: one at or behind the near plane draws nothing, and as a slice's
        // nearest puff it would sort the whole slice behind everything
        if (D[i] > cam.near) order.push(i);
      }
      order.sort((i, j) => D[j] - D[i]);
      const per = Math.ceil(order.length / SMOKE_SLICES);
      for (let k = 0; k < SMOKE_SLICES; k++) {
        const { mesh, geo } = c.slices[k], i0 = k * per, n = Math.max(0, Math.min(per, order.length - i0));
        const A = geo.attributes.ia.array, B = geo.attributes.ib.array, Rr = geo.attributes.ir.array;
        for (let j = 0; j < n; j++) {
          const p = c.puffs[order[i0 + j]];
          A[j * 4] = p.x; A[j * 4 + 1] = p.y; A[j * 4 + 2] = p.z; A[j * 4 + 3] = p.sz;
          B[j * 4] = p.r; B[j * 4 + 1] = p.g; B[j * 4 + 2] = p.b; B[j * 4 + 3] = p.a;
          Rr[j] = p.rot;
        }
        geo.instanceCount = n;
        mesh.visible = n > 0;
        if (!n) continue;
        geo.boundingSphere.center.set(A[(n - 1) * 4], A[(n - 1) * 4 + 1], A[(n - 1) * 4 + 2]);   // nearest puff of the slice
        for (const key of ['ia', 'ib', 'ir']) { const at = geo.attributes[key]; at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
      }
    }
  }
  // how deep the camera is inside a smoke cloud (0..1) for the screen overlay: it closes in over the last 0.6 m
  // before the edge of the shared volume and is full inside it, where the sim blocks sight both ways (the puffs are
  // billboards, so from inside the rim there may be none between you and someone outside)
  smokeDepth(cam) {
    let best = 0;
    for (const c of this.clouds.values()) {
      best = Math.max(best, (c.solid ? 1 : c.k || 0) * Math.min(1, Math.max(0, (smokeDepthAt(c.s, cam.x, cam.y, cam.z) + 0.6) / 0.6)));
    }
    return best;
  }

  setFireCells(id, cells) { this.fireCells.set(id, cells); }
  syncFires(list, dt) {
    const seen = new Set(), t = performance.now() / 1000;
    if (this.vol) {
      for (const f of list) {
        const cells = f.cells || this.fireCells.get(f.id) || [[Math.floor(f.x), Math.floor(f.z)]], rnd = Math.random;
        if (!this.vol.fires.has(f.id)) for (const [cx, cz] of cells) { const y = standHeight(cx + 0.5, cz + 0.5, f.y); if (Math.abs(y - f.y) < 0.66) this.scorch(cx + 0.5, y, cz + 0.5, 1.9); }
        this.vol.fire(f, cells);
        if (rnd() < dt * 26 * Math.min(1, f.left)) {
          const c = cells[Math.floor(rnd() * cells.length)];
          this.bits.add(c[0] + rnd(), f.y + 0.3 + rnd() * 0.5, c[1] + rnd(), (rnd() - 0.5) * 1.2, 1.6 + rnd() * 1.8, (rnd() - 0.5) * 1.2, [2.6, 1.1, 0.25], 0.7 + rnd() * 0.9, { w: 0.006 + rnd() * 0.005, g: -0.6, drag: 0.8 });
        }
      }
      this.vol.sweep(); return;
    }
    for (const f of list) {
      seen.add(f.id);
      let F = this.fires.get(f.id);
      if (!F) {
        F = { group: new THREE.Group(), flames: [], light: this.fireLights.find(l => !l.userData.busy) || null };
        if (F.light) F.light.userData.busy = true;
        const cells = f.cells || this.fireCells.get(f.id) || [[Math.floor(f.x), Math.floor(f.z)]];
        F.glow = new THREE.InstancedMesh(this.fireGlowPlane, new THREE.MeshBasicMaterial({
          map: this.glowTex, color: '#e96d16', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
          blending: THREE.AdditiveBlending, opacity: 0,
        }), cells.length);
        F.glow.frustumCulled = false;
        const pose = this.fireGlowPose;
        for (const [i, [cx, cz]] of cells.entries()) {
          const floor = standHeight(cx + 0.5, cz + 0.5, f.y);
          const y = Math.abs(floor - f.y) < 0.66 ? floor : f.y;
          pose.position.set(cx + 0.5, y + 0.035, cz + 0.5);
          pose.updateMatrix();
          F.glow.setMatrixAt(i, pose.matrix);
          const count = !this.smokeLow && Math.random() < 0.52 ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const x = cx + 0.2 + Math.random() * 0.6, z = cz + 0.2 + Math.random() * 0.6;
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flameFrames[0], transparent: true, depthWrite: false }));
            sp.center.set(0.5, 0);
            sp.position.set(x, y, z);
            F.group.add(sp);
            F.flames.push({ sp, ph: Math.random() * 10, h: 0.65 + Math.random() * 0.78,
              delay: Math.hypot(x - f.x, z - f.z) * 0.1, x, z });
          }
        }
        F.glow.instanceMatrix.needsUpdate = true;
        F.group.add(F.glow);
        if (F.light) F.light.position.set(f.x, f.y + 1, f.z);
        this.scene.add(F.group); this.fires.set(f.id, F);
      }
      const k = Math.max(0, Math.min(1, f.left / 1.65));
      const age = Math.max(0, NADE.fireTime - f.left);
      F.glow.material.opacity = 0.45 * k * Math.min(1, age * 2.7) * (0.88 + Math.sin(t * 12) * 0.12);
      for (const fl of F.flames) {
        const grow = Math.min(1, Math.max(0, age - fl.delay) * 4.5);
        const flutter = 0.82 + 0.18 * Math.sin(t * 12 + fl.ph) * Math.sin(t * 8.1 + fl.ph * 2);
        const h = fl.h * flutter * grow * (0.35 + 0.65 * k);
        fl.sp.scale.set(h * 0.66, h, 1);
        fl.sp.position.x = fl.x + Math.sin(t * 4.1 + fl.ph) * 0.047;
        fl.sp.position.z = fl.z + Math.sin(t * 3.1 + fl.ph) * 0.063;
        fl.sp.material.map = this.flameFrames[Math.floor(t * 21 + fl.ph) % this.flameFrames.length];
        fl.sp.material.opacity = 0.93 * grow * k;
      }
      if (F.light && this.lightsOn) F.light.intensity = (17 + Math.sin(t * 17) * 4) * k;
      if (F.flames.length && Math.random() < dt * 26 * k) {
        const fl = F.flames[Math.floor(Math.random() * F.flames.length)];
        const p = fl.sp.position;
        this.smoke.spawn(p.x, p.y + 0.8, p.z, (Math.random() - 0.5) * 0.6, 1.1 + Math.random(), (Math.random() - 0.5) * 0.6, 0.21, 0.16, 0.12, 1.85, -0.34);
        this.sparks.spawn(p.x, p.y + 0.35, p.z, (Math.random() - 0.5), 1.8 + Math.random() * 2, (Math.random() - 0.5), 1, 0.55, 0.15, 0.5 + Math.random() * 0.65, 2);
      }
    }
    for (const [id, F] of this.fires) if (!seen.has(id)) {
      if (F.light) { F.light.userData.busy = false; F.light.intensity = 0; }
      this.scene.remove(F.group); F.glow.dispose(); F.group.traverse(o => o.material && o.material.dispose()); this.fires.delete(id); this.fireCells.delete(id); }
  }

  // viewCam: the camera the scene is rendered with, if not cam (the inspector's top view)
  update(dt, cam, viewCam = cam) {
    this.updateTracers(dt); this.vol?.update(dt); this.bits.update(dt, cam);
    this.drawSmokes(viewCam);
    this.dust.update(dt); this.blood.update(dt); this.sparks.update(dt); this.smoke.update(dt); this.puffs.update(dt);
    for (const p of this.blastPuffs) {
      if (p.age >= p.life + p.delay || p.life === 0) continue;
      p.age += dt;
      const elapsed = p.age - p.delay;
      if (elapsed < 0) continue;
      const k = elapsed / p.life, sprite = p.sprite;
      if (k >= 1) { sprite.visible = false; continue; }
      sprite.visible = true;
      p.velocity.multiplyScalar(Math.exp(-dt * (p.hot ? 2.9 : 0.86)));
      sprite.position.addScaledVector(p.velocity, dt);
      const scale = p.size * (0.3 + (1 - (1 - k) ** 2) * 1.4);
      sprite.scale.set(scale, scale * (p.hot ? 0.86 : 0.96), 1);
      sprite.material.rotation += p.spin * dt;
      sprite.material.opacity = Math.min(1, elapsed * (p.hot ? 31 : 4.1)) * (1 - k) ** (p.hot ? 1.6 : 1.7) * (p.hot ? 0.9 : 0.52);
      if (p.hot) sprite.material.color.setHSL(0.105 - k * 0.085, 0.93, 0.76 - k * 0.45);
    }
    for (const w of this.blastWaves) {
      if (!w.mesh.visible) continue;
      w.age += dt;
      const k = Math.min(1, w.age / w.life);
      w.mesh.scale.setScalar(w.radius * (0.05 + 0.95 * (1 - (1 - k) ** 2)));
      w.mesh.material.opacity = 0.48 * (1 - k) ** 1.75;
      if (k >= 1) w.mesh.visible = false;
    }
    if (this.flashT > 0) { this.flashT -= Math.min(dt, 0.04); const s = 6 * (1 - this.flashT / 0.12) + 1; this.flashSprite.scale.set(s, s, 1); if (this.flashT <= 0) this.flashSprite.visible = false; }
    for (const L of this.lights) if (L.t > 0) { L.t -= Math.min(dt, 0.1); L.l.intensity = L.t > 0 ? L.i0 * (L.t / L.max) : 0; }
    for (const g of this.mags) {
      if (g.life <= 0) continue;
      g.life -= dt;
      if (g.m.position.y > g.floor) {
        g.vy -= 9.8 * dt;
        g.m.position.y = Math.max(g.floor, g.m.position.y + g.vy * dt);
        if (g.m.position.y === g.floor) g.m.rotation.set(Math.PI / 2, g.m.rotation.y, 0);
      }
      if (g.life <= 0) g.m.visible = false;
    }
    for (const f of this.flashes) if (f.life > 0) {
      f.life -= Math.min(dt, 0.04); f.glow.material.opacity = f.glow0 * Math.max(0, f.life / 0.05);
      if (f.life <= 0) f.glow.visible = false;
    }
    for (const f of this.flashes) f.s.update(dt);   // (its smoke outlives the light)
    if (this.lightT > 0) { this.lightT -= Math.min(dt, 0.04); if (this.lightT <= 0) { this.light.intensity = 0; this.light.distance = 9; } else if (this.light.intensity > 10) this.light.intensity *= Math.exp(-dt * 4); }
    this.shake.age += dt;
    this.clock += dt;
    this.fadeBlood();
  }
  // the marks left on the map: bullet holes, knife cuts and blood (a new round)
  clearHoles() {
    this.holeN = 0; this.hi = 0; this.holeMesh.count = 0; this.holeMesh.visible = false;
    this.bloodN = 0; this.bi = 0; this.bloodMesh.count = 0; this.bloodMesh.visible = false;
    this.scorchN = 0; this.si = 0; this.scorchMesh.count = 0; this.scorchMesh.visible = false;
  }
  // how many holes stay on the walls (the Low preset keeps fewer); takes effect from the next round's holes
  setHoleCap(n) {
    n = Math.max(1, Math.min(HOLE_MAX, n | 0));
    if (n === this.holeCap) return;
    this.holeCap = n; this.clearHoles();
  }
  dispose() {
    this.syncFires([], 0); this.vol?.dispose(); this.vol = null; this.bits.dispose(); this.scorchMesh.geometry.dispose(); this.scorchMesh.material.map.dispose(); this.scorchMesh.material.dispose();
    for (const f of this.flashes) f.s.dispose();
    for (const texture of this.flameFrames) texture.dispose();
    this.fireGlowPlane.dispose();
    this.waveMap.dispose();
    this.waveGeometry.dispose();
    for (const p of this.blastPuffs) p.sprite.material.dispose();
    for (const w of this.blastWaves) w.mesh.material.dispose();
  }
}
