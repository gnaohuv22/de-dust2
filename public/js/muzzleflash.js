// Muzzle flashes, first person (viewmodel.js) and world (effects.js): the same picture for both. Measured on slowed CS2 footage: a ragged
// cloud of fire with a yellow-white core and orange-red tongues, about 45 ms (shotguns and the AWP 60 to 65), another shape every shot;
// a rounder, smaller ball on pistols, a wide pale puff on machine guns, next to nothing on a suppressor, and a thin curl of smoke after it.
// One mesh and one draw call per flash: flat quads (fire ball and core, jets along and around the barrel, sparks, smoke) which the vertex
// shader turns and places; the fragment shader draws a heat field that cools, so the fire shrinks and reddens instead of blinking off.
// Per shot and per frame only a few uniforms change.
import * as THREE from 'three';
import { WEAPONS } from '../shared/weapons.js';

// r: radius of the fire ball (metres in gun space), core: its white part, n / len / wid / tilt: side jets, their length, width (both in r) and
// angle from the barrel, roll: where the first one points (radians, 0 = right; none = anywhere), fwd: the jet along the barrel (in r),
// life: seconds, sparks: how many of 6, smoke: strength of the wisp, light: strength of the light it throws
const BASE = { r: 0.13, core: 0.52, n: 4, len: 1.25, wid: 0.3, tilt: 1.1, fwd: 2, life: 0.045, sparks: 3, smoke: 0.5, light: 1 };
const S = (o) => Object.assign({}, BASE, o);
const TYPES = {
  rifle: BASE,
  pistol: S({ r: 0.068, core: 0.62, n: 0, fwd: 1.7, life: 0.04, sparks: 3, smoke: 0.35, light: 0.8 }),
  smg: S({ r: 0.078, core: 0.55, n: 3, len: 1.1, fwd: 1.7, life: 0.038, sparks: 2, smoke: 0.35, light: 0.8 }),
  shotgun: S({ r: 0.19, core: 0.42, n: 3, len: 1.15, wid: 0.4, tilt: 0.7, fwd: 2.4, life: 0.062, sparks: 6, smoke: 0.9, light: 1.5 }),
  sniper: S({ r: 0.15, core: 0.45, n: 2, len: 1.6, wid: 0.34, tilt: 1.35, roll: 0, fwd: 2.2, life: 0.055, sparks: 4, smoke: 0.8, light: 1.3 }),
  mg: S({ r: 0.14, core: 0.55, n: 5, len: 1.35, wid: 0.22, life: 0.04, sparks: 4, smoke: 0.45, light: 0.9 }),
};
const QUIET = S({ r: 0.02, core: 0.15, n: 0, fwd: 1.2, life: 0.025, sparks: 1, smoke: 0.4, light: 0.25 });
const GUNS = {
  ak47: S({ n: 3, len: 1.35, roll: Math.PI / 2 }),                                  // the slant brake throws it upwards
  awp: S({ r: 0.21, core: 0.48, n: 2, len: 1.75, wid: 0.36, tilt: 1.4, roll: 0, fwd: 2.4, life: 0.065, sparks: 6, smoke: 1, light: 1.8 }),   // out of both sides of its brake
  deagle: S({ r: 0.115, core: 0.55, n: 0, fwd: 2, life: 0.048, sparks: 5, smoke: 0.6, light: 1.2 }),
  revolver: S({ r: 0.115, core: 0.5, n: 2, len: 1.1, tilt: 1.4, fwd: 2, life: 0.05, sparks: 5, smoke: 0.6, light: 1.2 }),
  sawedoff: S({ r: 0.18, core: 0.4, n: 4, len: 1.15, wid: 0.45, tilt: 0.8, fwd: 2.4, life: 0.065, sparks: 6, smoke: 1, light: 1.6 }),
};
export const flashStyle = (id) => { const W = WEAPONS[id]; return W?.silenced ? QUIET : GUNS[id] || TYPES[W?.type] || BASE; };

// soft noise that tiles, 0 to 1 (three octaves of a random lattice)
function noiseTex() {
  const N = 128, f = new Float32Array(N * N), d = new Uint8Array(N * N);
  let lo = 9, hi = -9;
  for (let c = 8, amp = 1; c <= 32; c *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: c * c }, Math.random), s = c / N;
    for (let y = 0; y < N; y++) {
      const v = y * s, y0 = v | 0, y1 = (y0 + 1) % c * c, ty = v - y0, wy = ty * ty * (3 - 2 * ty), r0 = y0 * c;
      for (let x = 0; x < N; x++) {
        const u = x * s, x0 = u | 0, x1 = (x0 + 1) % c, tx = u - x0, wx = tx * tx * (3 - 2 * tx);
        const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * wx, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * wx;
        f[y * N + x] += (a + (b - a) * wy) * amp;
      }
    }
  }
  for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < f.length; i++) d[i] = (f[i] - lo) / (hi - lo) * 255;
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const JETS = 6, SPARKS = 6;   // (jet 0 goes along the barrel)
// aQ: what the quad is (0 fire ball, 1 core, 2 jet, 3 spark, 4 smoke) and which one of them
function quads() {
  const list = [[0, 0]];
  for (let i = 0; i < JETS; i++) list.push([2, i]);
  list.push([1, 0]);
  for (let i = 0; i < SPARKS; i++) list.push([3, i]);
  list.push([4, 0], [4, 1]);
  const pos = [], q = [], idx = [];
  list.forEach(([k, i], n) => {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); q.push(k, i); }
    idx.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(idx);
  return g;
}

// uT: age / life, age in seconds, two random numbers of the shot; uBall: radius, core, roll of the picture, strength of the shot;
// uJet: side jets, length, angle from the barrel, roll; uMore: jet width, forward jet, sparks, smoke; uAim: 1 = keep clear of the crosshair
const VS = `
attribute vec2 aQ;
uniform vec4 uT, uBall, uJet, uMore;
varying vec2 vP, vN;
varying vec3 vK;
float rnd(float n) { return fract(sin(n * 12.9898 + uT.z * 78.233) * 43758.5453); }
void main() {
  float k = aQ.x, i = aQ.y, age = uT.x, r = uBall.x, fade = 1.0;
  vec2 c = position.xy;
  vec3 p = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float s = length(modelViewMatrix[0].xyz);
  bool on = age < 1.0;
  if (k < 1.5) {
    float a = uBall.z + k * 2.0, size = r * (k < 0.5 ? 1.25 + 0.3 * age : 0.95) * s;
    p += mat3(modelViewMatrix) * vec3(0.0, 0.0, -r * 0.35);
    p.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * c * size;
  } else if (k < 3.5) {
    vec3 d; float len, wid, from = 0.0;
    if (k < 2.5) {
      float a = uJet.w + (i - 1.0) * 6.2832 / max(uJet.x, 1.0) + (rnd(i) - 0.5) * 0.9, t = i < 0.5 ? 0.0 : uJet.z + (rnd(i + 9.0) - 0.5) * 0.4;
      d = vec3(cos(a) * sin(t), sin(a) * sin(t), -cos(t));
      len = r * (i < 0.5 ? uMore.y : uJet.y) * (0.65 + 0.7 * rnd(i + 5.0)) * (0.85 + 0.3 * age); wid = r * (i < 0.5 ? 0.45 : uMore.x);
      on = on && i <= uJet.x;
    } else {
      float a = rnd(i + 20.0) * 6.2832, t = 0.25 + rnd(i + 30.0) * 0.9;
      d = vec3(cos(a) * sin(t), sin(a) * sin(t), -cos(t));
      from = r * (0.5 + (1.2 + 1.8 * rnd(i + 40.0)) * age); len = r * (0.25 + 0.3 * rnd(i + 50.0)); wid = 0.0022 + r * 0.012;
      on = on && i < uMore.z;
    }
    d = mat3(modelViewMatrix) * d;
    vec3 side = cross(normalize(d), normalize(p)); float sl = length(side);
    if (k < 2.5) fade = smoothstep(0.08, 0.45, sl);   // (a jet seen from its end is only the ball)
    p += d * (from + len * (c.y * 0.5 + 0.5)) + side / max(sl, 0.001) * c.x * wid * s;
  } else {
    float t = uT.y - 0.03 - i * 0.03;
    on = t > 0.0 && t < 0.55 && uMore.w > 0.0; fade = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.1, 0.55, t));
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, right = vec3(1.0, 0.0, 0.0);
    float w = r * (0.25 + 1.0 * t), h = r * (0.35 + 2.6 * t);
    p += mat3(modelViewMatrix) * vec3((rnd(i + 60.0) - 0.5) * r * 0.4, 0.0, -r * 0.25 * i) + (up * (c.y * h + h * 0.8) + right * c.x * w) * s;
  }
  vP = c; vK = vec3(k, i, fade);
  vec4 q = projectionMatrix * vec4(p, 1.0);
  vN = q.xy / q.w * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
  gl_Position = on ? q : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `
uniform sampler2D uNoise;
uniform vec4 uT, uBall, uJet, uMore;
uniform float uAim;
varying vec2 vP, vN;
varying vec3 vK;
float n(vec2 p) { return texture2D(uNoise, p).r; }
void main() {
  float k = vK.x, age = uT.x, h;
  vec2 seed = uT.zw + vK.y * vec2(0.37, 0.61), p = vP;
  if (k > 3.5) {
    // smoke: a curl that sways more the higher it is
    float y = p.y * 0.5 + 0.5, x = p.x + (n(vec2(y * 0.22 - uT.y * 0.25, 0.0) + seed) - 0.5) * 1.7 * y;
    float a = smoothstep(0.55, 0.0, abs(x)) * smoothstep(0.0, 0.25, y) * smoothstep(1.0, 0.45, y);
    a *= smoothstep(0.25, 0.8, n(vec2(x * 0.18, y * 0.3 - uT.y * 0.3) + seed)) * vK.z * uMore.w * 0.5;
    gl_FragColor = vec4(vec3(0.74, 0.72, 0.69) * a, a);
    return;
  }
  float cool = age * age * 0.75 + (1.0 - uBall.w) * 0.3;
  if (k > 2.5) h = (1.0 - abs(p.x)) * (1.0 - p.y * p.y) * (1.3 - age * 0.9);
  else if (k > 1.5) {
    // jet: thin at its foot, pointed at the end, torn by the noise
    float u = p.y * 0.5 + 0.5, x = p.x + (n(vec2(u * 0.3, 0.0) + seed) - 0.5) * 1.1 * u;
    float w = (0.35 + 0.65 * smoothstep(0.0, 0.3, u)) * pow(1.0 - u, 0.65) + 0.001;
    h = (1.0 - abs(x) / w) * (1.15 - u * 0.75) + (n(vec2(p.x * 0.12, u * 0.45 - age * 0.12) + seed.yx) - 0.5) * 0.8 * (0.3 + u) + (n(vec2(p.x * 0.4, u * 1.1 - age * 0.3) + seed) - 0.5) * 0.45 * u;
    h = (h - cool) * vK.z * smoothstep(1.0, 0.85, abs(p.x)) * smoothstep(1.0, 0.8, u);
  } else {
    // ball: how far the fire reaches in each direction is noise around the circle, which makes lobes and tongues
    float r = length(p); vec2 d = p / max(r, 0.001);
    float reach = n(d * 0.13 + seed) * 0.6 + n(d * 0.31 + seed.yx) * 0.4, f = n(p * 0.2 - d * age * 0.08 + seed.yx) * 0.6 + n(p * 0.5 - d * age * 0.12 + seed) * 0.4, fine = n(p * 1.15 - d * age * 0.25 + seed) - 0.5;
    if (k < 0.5) h = 0.95 - r / (0.32 + 0.85 * smoothstep(0.25, 0.8, reach)) + (f - 0.5) * 1.5 * smoothstep(0.05, 0.6, r) + fine * 0.55 * smoothstep(0.15, 0.7, r) - cool;
    else h = uBall.y * 2.1 - r * (2.6 - reach * 1.5) + (f - 0.5) * 0.8 - cool * 1.5;
    h *= smoothstep(1.0, 0.75, r);
  }
  if (h <= 0.0) discard;
  // near the crosshair it stays thin: the target can be seen
  float clear = uAim > 0.5 ? mix(0.08, 1.0, smoothstep(0.05, 0.26, length(vN))) : 1.0;
  // heat to colour: red, orange, yellow, nearly white
  vec3 c = mix(vec3(0.78, 0.16, 0.03), vec3(1.0, 0.47, 0.1), smoothstep(0.0, 0.3, h));
  c = mix(c, vec3(1.0, 0.8, 0.34), smoothstep(0.22, 0.6, h)); c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.55, 1.0, h));
  float a = smoothstep(0.0, 0.5, h) * (k > 2.5 ? 1.0 : 0.92) * clear;
  // adds light, but also covers part of what is behind: fire that only adds is white on a sunlit wall
  gl_FragColor = vec4(c * a, a * 0.62);
}`;

let shared = null;   // quads, noise and the material every flash is a clone of (one shader program)
function parts() {
  if (!shared) {
    const v4 = () => ({ value: new THREE.Vector4() });
    shared = { geo: quads(), tex: noiseTex() };
    shared.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // premultiplied: fire and smoke in one draw
      uniforms: { uNoise: { value: null }, uT: v4(), uBall: v4(), uJet: v4(), uMore: v4(), uAim: { value: 0 } } });
  }
  return shared;
}

// the mesh sits at the muzzle with the barrel along -Z; scale 1 = metres of its parent
export class MuzzleFlash extends THREE.Mesh {
  constructor(aim = false) {
    const s = parts(), m = s.mat.clone();
    m.uniforms.uNoise.value = s.tex; m.uniforms.uAim.value = aim ? 1 : 0;
    super(s.geo, m);
    this.frustumCulled = false; this.visible = false; this.age = 9; this.life = 0.045; this.end = 0; this.hot = 0; this.fresh = false;
  }
  fire(st) {
    const u = this.material.uniforms, R = Math.random;
    // a barrel that has fired a few times smokes more
    this.hot = Math.min(1, this.age < 0.25 ? this.hot + 0.12 : Math.max(0, this.hot - this.age));
    const p = st.life < 0.05 && R() < 0.2 ? 0.45 + R() * 0.2 : 0.75 + R() * 0.25, size = st.r * (0.8 + 0.35 * R()) * (0.75 + 0.25 * p);   // (one shot in five is a weak one, but never a shotgun's or a sniper's)
    this.age = 0; this.life = st.life * (0.88 + 0.24 * R()); this.end = Math.max(this.life, 0.62); this.fresh = true; this.visible = true;
    u.uT.value.set(0, 0, R(), R());
    u.uBall.value.set(size, st.core * (0.8 + 0.4 * R()), R() * 6.2832, p);
    u.uJet.value.set(st.n > 1 && st.roll === undefined ? st.n - (R() < 0.4 ? 1 : 0) : st.n, st.len, st.tilt, st.roll === undefined ? R() * 6.2832 : st.roll);
    u.uMore.value.set(st.wid, st.fwd, st.sparks * (0.5 + 0.5 * R()), st.smoke * (0.55 + 0.45 * this.hot));
    return p;
  }
  update(dt) {
    if (!this.visible) return;
    if (this.fresh) this.fresh = false; else this.age += Math.min(dt, 0.04);   // (its first picture is the shot itself, at any frame rate)
    if (this.age >= this.end) { this.visible = false; return; }
    const t = this.material.uniforms.uT.value; t.x = this.age / this.life; t.y = this.age;
  }
  stop() { this.visible = false; this.age = 9; this.hot = 0; }
  dispose() {
    // frees the shared quads and noise on the graphics card whoever else holds them (the menu's pose solver never disposes its view model):
    // three.js uploads them again at the next draw
    this.material.dispose(); shared.geo.dispose(); shared.tex.dispose();
  }
}
