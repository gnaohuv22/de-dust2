// Visual effects: tracers, bullet holes, particles (dust/blood/sparks), muzzle lights,
// explosions, grenade smoke clouds and molotov fires, dropped magazines.
import * as THREE from 'three';
import { FLASH_TEX } from './viewmodel.js';
import { standHeight } from '../shared/map.js';
import { SMOKE, smokeCeil, smokeDepthAt, smokeSolid, smokeDrop } from '../shared/physics.js';
import { NADE } from '../shared/weapons.js';

function dotTex(soft = true) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(soft ? 0.4 : 0.8, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
// bullet hole in stone: ragged chipped crater (pale freshly-broken stone), dark scorched pit, a few
// radial cracks and a faint dust halo
function holeTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2;
  const halo = g.createRadialGradient(C, C, 0, C, C, C);
  halo.addColorStop(0, 'rgba(60,45,30,0.35)'); halo.addColorStop(0.5, 'rgba(70,55,38,0.12)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo; g.fillRect(0, 0, S, S);
  const blob = (r, jit, fill) => {
    g.beginPath();
    for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.2832, q = r * (1 - jit / 2 + Math.random() * jit); k ? g.lineTo(C + Math.cos(a) * q, C + Math.sin(a) * q) : g.moveTo(C + Math.cos(a) * q, C + Math.sin(a) * q); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  g.strokeStyle = 'rgba(35,25,15,0.55)'; g.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    let x = C, y = C, a = Math.random() * 6.2832; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 4; s++) { a += (Math.random() - 0.5) * 0.9; x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); }
    g.stroke();
  }
  blob(26, 0.5, 'rgba(225,205,170,0.85)');      // freshly chipped stone
  blob(17, 0.4, 'rgba(120,95,65,0.95)');
  const pit = g.createRadialGradient(C, C, 0, C, C, 12);
  pit.addColorStop(0, 'rgba(8,6,4,1)'); pit.addColorStop(0.7, 'rgba(25,18,10,1)'); pit.addColorStop(1, 'rgba(50,38,25,0.9)');
  blob(12, 0.3, pit);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// cross-section of a tracer streak (v runs across the width): near-white core, orange glow and a dark
// rim so it still reads against the bright sand walls
function tracerTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 32);
  grd.addColorStop(0, 'rgba(70,25,0,0)'); grd.addColorStop(0.18, 'rgba(90,35,0,0.55)');
  grd.addColorStop(0.32, 'rgba(255,140,20,0.95)'); grd.addColorStop(0.5, 'rgba(255,248,210,1)');
  grd.addColorStop(0.68, 'rgba(255,140,20,0.95)'); grd.addColorStop(0.82, 'rgba(90,35,0,0.55)'); grd.addColorStop(1, 'rgba(70,25,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// impact marker: hot core, orange ring, dark halo
function markTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,230,1)'); grd.addColorStop(0.25, 'rgba(255,200,60,1)');
  grd.addColorStop(0.5, 'rgba(255,110,10,0.9)'); grd.addColorStop(0.72, 'rgba(60,20,0,0.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const HOLE_MAX = 160;       // bullet holes kept on the walls (Effects.setHoleCap lowers it on the Low preset)
const TRACER_SPEED = 280;   // m/s: fast, but slow enough to follow with the eye
const TRACER_MAX = 64;
const TRAIL_FADE = 0.4;     // s the trail of your own shot stays after the bullet lands
// puffs per smoke cloud: an even ring along the floor at the rim, a few on the floor inside, an even ring at
// waist-to-head height at the rim, the rest filling the walls and the dome. The rims sit at the edge of the shared
// sight-blocking volume so a player standing just inside it still has puffs between him and you. The low preset
// keeps the rings (a little wider spaced, the puffs overlap a lot) and thins the dome fill.
const SMOKE_LAYOUT = {
  full: { ring: 14, floor: 4, mid: 12, total: 46 },
  low: { ring: 12, floor: 3, mid: 10, total: 34 },
};
const SMOKE_MAX = SMOKE_LAYOUT.full.total;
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
  constructor(scene, { lights = true } = {}) {
    this.scene = scene;
    this.dust = new Particles(scene, 600, 0.18);
    this.blood = new Particles(scene, 300, 0.12);
    this.sparks = new Particles(scene, 200, 0.06, true);
    // soft dust clouds kicked up by bullet impacts (bigger, translucent, drift and rise a little)
    this.smokeTex = smokeTex();
    this.smoke = new Particles(scene, 300, 1.5, false, { map: this.smokeTex, opacity: 0.65 });
    this.puffs = new Particles(scene, 120, 0.55, false, { map: this.smokeTex, opacity: 0.55 });
    // tracers: camera-facing ribbons in one buffer (one draw call). Each tracer has a streak that flies
    // from the muzzle to the impact and, optionally, a thin trail along the whole path that fades out.
    this.tracers = [];
    for (let i = 0; i < TRACER_MAX; i++) this.tracers.push({ from: new THREE.Vector3(), to: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, age: 0, end: 0, trail: false, live: false });
    this.ti = 0;
    const nq = TRACER_MAX * 2, tg = new THREE.BufferGeometry();
    this.trPos = new Float32Array(nq * 12); this.trCol = new Float32Array(nq * 16);
    const uv = new Float32Array(nq * 8), idx = [];
    for (let q = 0; q < nq; q++) {
      uv.set([0, 0, 0, 1, 1, 1, 1, 0], q * 8);
      const k = q * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    tg.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(this.trCol, 4));
    tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    tg.setIndex(idx);
    this.trGeo = tg;
    this.trMesh = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ map: tracerTex(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.trMesh.frustumCulled = false; this.trMesh.renderOrder = -1;   // before the smoke sprites, so tracers vanish behind smoke
    this.trMesh.visible = false; this.trActive = false;   // drawn only while a tracer is in flight (tracer() wakes it)
    scene.add(this.trMesh);
    this.tv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // impact markers: a short glowing dot where your own bullets land
    this.marks = [];
    const mt = markTex();
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, fog: false }));
      s.visible = false; scene.add(s); this.marks.push({ s, life: 0 });
    }
    this.mki = 0;
    // bullet holes: one instanced mesh (one draw call for all of them), a ring of HOLE_MAX slots, the oldest reused first.
    // Drawn first among the transparent effects (they are decals on opaque walls, under any smoke / tracer / flash)
    // lit (Lambert), so holes in shade or in a tunnel are not brighter than the wall around them
    const hm = new THREE.MeshLambertMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.holeMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.14), hm, HOLE_MAX);
    this.holeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.holeMesh.count = 0; this.holeMesh.visible = false; this.holeMesh.frustumCulled = false; this.holeMesh.receiveShadow = true; this.holeMesh.renderOrder = -2;
    scene.add(this.holeMesh);
    this.holeObj = new THREE.Object3D(); this.holeCap = HOLE_MAX; this.hi = 0; this.holeN = 0;
    // dynamic muzzle light
    this.light = new THREE.PointLight('#ffc070', 0, 9, 1.5);
    this.lightT = 0;
    // world muzzle flashes
    this.flashes = [];
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      // warm glow halo around each flash: fakes the muzzle light on quality levels without point lights
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = dotTex()), color: '#ffaa55', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35 }));
      glow.visible = false; scene.add(glow);
      s.visible = false; s.scale.set(0.5, 0.5, 1); scene.add(s); this.flashes.push({ s, glow, life: 0 });
    }
    this.fi = 0;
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
  }
  setLights(on) {
    this.lightsOn = on;
    for (const l of this.pointLights) { if (on) this.scene.add(l); else { this.scene.remove(l); l.intensity = 0; } }
  }
  // trail: also draw the whole bullet path as a thin line that fades out (your own shots)
  tracer(from, to, trail = false) {
    const len = from.distanceTo(to);
    if (len < 1.5) return;
    const t = this.tracers[this.ti++ % this.tracers.length];
    t.from.copy(from); t.to.copy(to); t.dir.subVectors(to, from).divideScalar(len); t.len = len;
    t.streak = Math.min(len * 0.5, 2.5 + len * 0.06);
    t.age = 0; t.end = (len + t.streak) / TRACER_SPEED; t.trail = trail;
    if (trail) t.end = Math.max(t.end, len / TRACER_SPEED + TRAIL_FADE);
    t.live = true;
    this.trActive = true; this.trMesh.visible = true;
  }
  // impact marker for your own hits on walls / floors
  mark(p, n) {
    const m = this.marks[this.mki++ % this.marks.length];
    m.s.position.set(p.x + n.x * 0.04, p.y + n.y * 0.04, p.z + n.z * 0.04);
    m.life = 0.45; m.s.visible = true; m.s.material.opacity = 1;
  }
  // writes camera-facing ribbon q from a to b; widths are in screen pixels (pxK = metres per pixel at 1 m)
  ribbon(q, a, b, wa, wb, ca, cb, cam, pxK) {
    const [d, s, ta, tb] = this.tv;
    d.subVectors(b, a);
    const half = (p, w, out) => {
      s.subVectors(cam.position, p);
      out.crossVectors(d, s).normalize().multiplyScalar(Math.max(0.004, s.length() * pxK * w) / 2);
    };
    half(a, wa, ta); half(b, wb, tb);
    const P = this.trPos, o = q * 12;
    P[o] = a.x - ta.x; P[o + 1] = a.y - ta.y; P[o + 2] = a.z - ta.z;
    P[o + 3] = a.x + ta.x; P[o + 4] = a.y + ta.y; P[o + 5] = a.z + ta.z;
    P[o + 6] = b.x + tb.x; P[o + 7] = b.y + tb.y; P[o + 8] = b.z + tb.z;
    P[o + 9] = b.x - tb.x; P[o + 10] = b.y - tb.y; P[o + 11] = b.z - tb.z;
    this.trCol.set(ca, q * 16); this.trCol.set(ca, q * 16 + 4); this.trCol.set(cb, q * 16 + 8); this.trCol.set(cb, q * 16 + 12);
  }
  hideRibbon(q) { this.trPos.fill(0, q * 12, q * 12 + 12); this.trCol.fill(0, q * 16, q * 16 + 16); }
  updateTracers(dt, cam) {
    // metres per screen pixel at 1 m from the camera, so ribbons keep a fixed on-screen width
    const pxK = 2 * Math.tan(cam.fov / 2 * Math.PI / 180) / Math.max(1, innerHeight);
    const a = this.tA || (this.tA = new THREE.Vector3()), b = this.tB || (this.tB = new THREE.Vector3());
    const start = 0.5;   // skip the first half metre so the ribbon does not cover the gun
    // (no tracer in flight: nothing to write or upload, and the ribbon mesh is not drawn)
    const busy = this.trActive;
    let live = 0;
    for (let i = 0; busy && i < this.tracers.length; i++) {
      const t = this.tracers[i], qs = i * 2, qt = i * 2 + 1;
      if (!t.live) { this.hideRibbon(qs); this.hideRibbon(qt); continue; }
      t.age += t.age ? dt : Math.min(dt, 0.04);
      if (t.age >= t.end) { t.live = false; this.hideRibbon(qs); this.hideRibbon(qt); continue; }
      live++;
      const run = start + t.age * TRACER_SPEED, head = Math.min(t.len, run), tail = Math.max(start, run - t.streak);
      if (tail < t.len - 0.05) {
        a.copy(t.from).addScaledVector(t.dir, tail); b.copy(t.from).addScaledVector(t.dir, head);
        this.ribbon(qs, a, b, 2, 5, [1, 0.8, 0.5, 0.1], [1, 1, 1, 1], cam, pxK);
      } else this.hideRibbon(qs);
      if (t.trail) {
        const arrive = t.len / TRACER_SPEED, fade = t.age < arrive ? 1 : Math.max(0, 1 - (t.age - arrive) / TRAIL_FADE);
        a.copy(t.from).addScaledVector(t.dir, start); b.copy(t.from).addScaledVector(t.dir, head);
        this.ribbon(qt, a, b, 3, 3, [1, 0.9, 0.7, 0.5 * fade], [1, 0.9, 0.7, 0.95 * fade], cam, pxK);
      } else this.hideRibbon(qt);
    }
    if (busy) {
      this.trGeo.attributes.position.needsUpdate = true;
      this.trGeo.attributes.color.needsUpdate = true;
      if (!live) { this.trActive = false; this.trMesh.visible = false; }
    }
    for (const m of this.marks) {
      if (m.life <= 0) continue;
      m.life -= dt;
      if (m.life <= 0) { m.s.visible = false; continue; }
      const sz = Math.max(0.03, m.s.position.distanceTo(cam.position) * pxK * 16);
      m.s.scale.set(sz, sz, 1);
      m.s.material.opacity = Math.min(1, m.life / 0.2);
    }
  }
  muzzle(pos) {
    const f = this.flashes[this.fi++ % this.flashes.length];
    f.s.position.copy(pos); f.life = 0.05; f.s.visible = true; f.s.material.rotation = Math.random() * 6;
    const sc = 0.4 + Math.random() * 0.25; f.s.scale.set(sc, sc, 1);
    f.glow.position.copy(pos); f.glow.visible = true; f.glow.scale.set(1.3, 1.3, 1); f.glow.material.opacity = 0.35;
    this.light.position.copy(pos); this.light.intensity = 6; this.lightT = 0.05;
  }
  impact(p, n, kind, marked = false) {
    if (kind === 1) {
      for (let i = 0; i < 10; i++) this.blood.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.55, 0.03, 0.03, 0.5 + Math.random() * 0.3);
      return;
    }
    if (kind !== 0) return;
    if (marked) this.mark(p, n);
    const h = this.holeObj, slot = this.hi++ % this.holeCap;
    h.position.set(p.x + n.x * 0.01, p.y + n.y * 0.01, p.z + n.z * 0.01);
    h.lookAt(p.x + n.x, p.y + n.y, p.z + n.z);
    h.rotation.z = Math.random() * 6;
    h.updateMatrix();
    const hm = this.holeMesh;
    hm.setMatrixAt(slot, h.matrix);
    this.holeN = Math.min(this.holeCap, this.holeN + 1); hm.count = this.holeN; hm.visible = true;
    hm.instanceMatrix.clearUpdateRanges(); hm.instanceMatrix.addUpdateRange(slot * 16, 16); hm.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) {
      this.dust.spawn(p.x, p.y, p.z, n.x * 1.5 + (Math.random() - 0.5) * 1.5, n.y * 1.5 + Math.random() * 1.2, n.z * 1.5 + (Math.random() - 0.5) * 1.5, 0.78, 0.66, 0.48, 0.6 + Math.random() * 0.5, 3);
    }
    for (let i = 0; i < 3; i++) this.sparks.spawn(p.x, p.y, p.z, n.x * 3 + (Math.random() - 0.5) * 4, n.y * 3 + Math.random() * 3, n.z * 3 + (Math.random() - 0.5) * 4, 1, 0.8, 0.4, 0.15);
    for (let i = 0; i < 2; i++) {
      const s = 0.4 + Math.random() * 0.5, k = 0.85 + Math.random() * 0.15;
      this.puffs.spawn(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1, n.x * s + (Math.random() - 0.5) * 0.4, n.y * s + 0.15 + Math.random() * 0.3, n.z * s + (Math.random() - 0.5) * 0.4,
        0.46 * k, 0.36 * k, 0.24 * k, 0.7 + Math.random() * 0.5, -0.15);
    }
  }
  explosion(p) {
    this.blast(p, 'c4');
  }
  blast(p, kind) {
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
    this.burstLight(p, '#ffffff', 120, 30, 0.15);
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

  // smoke clouds follow the snapshot: grow in over ~1.2 s, dense for the duration, thin out at the end.
  // The cloud fills the shared smoke volume (physics.js SMOKE: a blanket from the floor up to a dome) so what you see
  // is what blocks sight: a ground skirt of puffs laid on the actual floor under them (heightAt, so it follows steps
  // and ramps) keeps feet and legs hidden, the rest fill the walls and the dome.
  syncSmokes(list, dt) {
    const seen = this.smokeSeen || (this.smokeSeen = new Set());
    seen.clear();
    for (const s of list) {
      seen.add(s.id);
      let c = this.clouds.get(s.id);
      if (!c) {
        const lay = this.smokeLow ? SMOKE_LAYOUT.low : SMOKE_LAYOUT.full, n = lay.total;
        const RING = lay.ring, FLR = RING + lay.floor, MID = FLR + lay.mid;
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
          const ring = i < RING, flr = !ring && i < FLR, mid = !ring && !flr && i < MID;
          const skirt = ring || flr;
          let off = null;
          for (let tries = 0; tries < 4 && !off; tries++) {
            // the rings are evenly spaced (jittered) so there is no gap at the rim; the rest are spread over the disc
            const u = ring ? a0 + (i + Math.random() * 0.5) * Math.PI * 2 / RING
              : mid ? a0 + (i - FLR + 0.5 + Math.random() * 0.5) * Math.PI * 2 / lay.mid : Math.random() * Math.PI * 2;
            const d = (ring ? 0.8 + Math.random() * 0.15 : flr ? Math.sqrt(Math.random()) * 0.55 : mid ? 0.72 + Math.random() * 0.16 : Math.sqrt(Math.random()) * 0.72) * R * (1 - tries * 0.2);
            const x = Math.cos(u) * d, z = Math.sin(u) * d;
            // the floor under the puff, relative to the pop point (a step down is filled, down to SMOKE.drop)
            const g = Math.max(-smokeDrop(s), standHeight(s.x + x, s.z + z, s.y) - s.y), ceil = smokeCeil(c.s, d) - s.y;
            if (g > ceil - 0.6) continue;   // a wall or a high box here: pull the puff in
            const room = Math.max(0, ceil - 0.5 - g);   // height of free column above that floor, under the cloud's top
            // over a step down the column is taller: lift the waist ring with it (puffs there also get bigger, below)
            const h = skirt ? 0.45 + Math.random() * 0.35 : mid ? Math.min(room, 1.3 + Math.random() * 0.5 + Math.max(0, -g) * 0.5) : Math.min(room, 0.9 + Math.random() * Math.max(0, room - 0.9));
            off = { x, z, g, h };
          }
          if (!off) off = { x: 0, z: 0, g: 0, h: skirt ? 0.6 : 1.2 + Math.random() * 2 };
          // sunlit top of the cloud is brighter than its base (linear rgb, as the shader works in linear)
          const L = (0.62 + Math.random() * 0.14) * (0.84 + 0.22 * Math.min(1, (off.g + off.h) / SMOKE.top));
          const col = new THREE.Color().setHSL(0.1, 0.05, L);
          const big = 1 + Math.max(0, -off.g) * 0.3;
          c.puffs.push({ off, r: col.r, g: col.g, b: col.b, x: 0, y: 0, z: 0, sz: 0, a: 0, rot: Math.random() * 6, op: i < MID ? 1 : 0.9,
            size: big * (ring ? 2.9 + Math.random() * 0.6 : flr ? 2.5 + Math.random() * 0.9 : mid ? 2.8 + Math.random() * 0.8 : 2.6 + Math.random() * 1.8), spin: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6 });
        }
        group.position.set(s.x, s.y, s.z);
        this.scene.add(group); this.clouds.set(s.id, c);
        this.smokePop(new THREE.Vector3(s.x, s.y, s.z));
      }
      const grow = Math.min(1, s.age / 1.2), fade = Math.min(1, s.left / 3), spread = 0.3 + 0.7 * grow;
      c.k = Math.min(1, grow * 1.5) * fade;   // 0..1 how dense the puffs are now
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
        p.a = p.op * c.k;   // the rims and the floor layer fully opaque, the fill a little less
      }
    }
    for (const [id, c] of this.clouds) if (!seen.has(id)) { this.scene.remove(c.group); for (const sl of c.slices) sl.geo.dispose(); this.clouds.delete(id); }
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
    this.updateTracers(dt, cam);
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
      f.life -= Math.min(dt, 0.04); f.glow.material.opacity = 0.35 * Math.max(0, f.life / 0.05);
      if (f.life <= 0) { f.s.visible = false; f.glow.visible = false; }
    }
    if (this.lightT > 0) { this.lightT -= Math.min(dt, 0.04); if (this.lightT <= 0) { this.light.intensity = 0; this.light.distance = 9; } else if (this.light.intensity > 10) this.light.intensity *= Math.exp(-dt * 4); }
    this.shake.age += dt;
  }
  clearHoles() { this.holeN = 0; this.hi = 0; this.holeMesh.count = 0; this.holeMesh.visible = false; }
  // how many holes stay on the walls (the Low preset keeps fewer); takes effect from the next round's holes
  setHoleCap(n) {
    n = Math.max(1, Math.min(HOLE_MAX, n | 0));
    if (n === this.holeCap) return;
    this.holeCap = n; this.clearHoles();
  }
  dispose() {
    this.syncFires([], 0);
    for (const texture of this.flameFrames) texture.dispose();
    this.fireGlowPlane.dispose();
    this.waveMap.dispose();
    this.waveGeometry.dispose();
    for (const p of this.blastPuffs) p.sprite.material.dispose();
    for (const w of this.blastWaves) w.mesh.material.dispose();
  }
}
