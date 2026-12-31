// First-person arms: the downloaded hand + sleeve (assets/weapons/arms.glb, built by tools/bake-arms.py) as live skinned meshes that
// really close round what they hold. viewmodel.js makeArm() asks here first and keeps its procedural capsule hand as the load fallback.
//
// How a hand is posed (once per weapon and hold, then cached):
//   1. measure: the gun's own triangles are cut by planes across the held part (grip, handguard, magazine ...): convex outlines
//   2. the palm comes in along its normal until it touches that outline, in the direction the hold's recipe gives (HOLDS)
//   3. every finger closes joint by joint until its pads touch (a joint stops once the bone past it rests on the object); the thumb is
//      placed by a small search (reach the spot the recipe names, pad on the surface, joints within their limits)
// Per frame only bones move: the support hand blends between its holds as it travels (handguard -> magazine -> charging handle), and
// the forearms turn at the wrist towards an elbow that stays put in the view, so nothing drags a stiff arm across the screen.
//
// Spaces: everything is solved for a RIGHT hand; the left one is the same in a mirrored gun (x negated). Hand space: wrist at the
// origin, fingers -Z, index side +Y, back of the hand +X. Bones: Z back along the bone, +X rotation closes the finger, +Y palm side.
import * as THREE from 'three';
import { spinFor } from './twirl.js';
import { fingerPoses } from './knifemoves.js';
import { gunView } from './guns/index.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { WEAPONS } from '../shared/weapons.js';
import { KNIFE_MODELS } from '../shared/knives.js';
import { runIdleWarm } from './idlewarm.js';
import { interpreted } from './jit.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const DEG = Math.PI / 180;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const X = new V3(1, 0, 0), Z = new V3(0, 0, 1);

// "First Person arms" by DJMaesen, CC BY 4.0. See public/licenses/first-person-arms.txt.
const modelUrl = new URL('../assets/weapons/arms.glb', import.meta.url);
globalThis.boot?.add();
const RIG = typeof document === 'undefined' ? null : await new GLTFLoader().loadAsync(modelUrl.href).then(readRig).catch(error => {
  console.warn('Using the simple hands because the arms GLB could not load.', error);
  return null;
}).finally(() => globalThis.boot?.done('the arms'));

async function readRig(gltf) {
  let mesh = null; gltf.scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
  const at = async (i) => { const m = await gltf.parser.getDependency('material', i); m.normalScale.set(1, 1); return m; };
  const mats = { T: await at(0), CT: await at(1) };
  if (!mesh || !mats.T.map || !mats.CT.map) throw new Error('arms.glb has no ' + (mesh ? 'pictures' : 'skin'));   // (the loader only drops a picture it cannot read: white hands)
  for (const m of [mats.T, mats.CT]) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
  const sk = mesh.skeleton, index = new Map(sk.bones.map((b, i) => [b.name, i]));
  const bones = sk.bones.map(b => ({ name: b.name, parent: index.has(b.parent?.name) ? index.get(b.parent.name) : -1, pos: b.position.clone(), quat: b.quaternion.clone(), ...b.userData }));
  // the left arm: the same mesh mirrored (its triangles turned round), sharing every other attribute
  const geoR = mesh.geometry, geoL = new THREE.BufferGeometry(), flip = (a) => { const c = a.clone(); for (let i = 0; i < c.count; i++) c.setX(i, -c.getX(i)); return c; };
  for (const k in geoR.attributes) geoL.setAttribute(k, k === 'position' || k === 'normal' ? flip(geoR.attributes[k]) : geoR.attributes[k]);
  const ix = geoR.index.clone(); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } geoL.setIndex(ix);
  for (const g of [geoR, geoL]) { g.boundingSphere = new THREE.Sphere(new V3(), 1); g.userData.cached = true; }
  const S = new M4().makeScale(-1, 1, 1), inv = [sk.boneInverses.map(m => m.clone()), sk.boneInverses.map(m => S.clone().multiply(m).multiply(S))];
  // some points of the skin of every finger's bones and of the palm (bone space), to keep them out of the gun
  const skin = {}, si = geoR.attributes.skinIndex, sw = geoR.attributes.skinWeight, pal = [];
  for (let i = 0; i < si.count; i++) {
    let b = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, b)) b = k;
    const n = bones[si.getComponent(i, b)].name, v = new V3().fromBufferAttribute(geoR.attributes.position, i);
    if (/\d$/.test(n)) (skin[n] ||= []).push(v.applyMatrix4(sk.boneInverses[index.get(n)])); else if (n === 'hand' && v.z < 0.01) pal.push(v);
  }
  const some = (a, n) => a.filter((_, i) => i % Math.ceil(a.length / n) === 0), palmSkin = some(pal, 70), skinOf = (f) => [1, 2, 3].map(k => some(skin[f + k], f === 'thumb' ? 26 : 14));
  // finger joints: the rest rotation split into its flexion about X and the rest, so that angle 0 is a straight finger
  const fingers = {}, fingerSkin = Object.fromEntries(['thumb', ...FINGERS].map(f => [f, skinOf(f)]));
  for (const f of ['thumb', ...FINGERS]) fingers[f] = [1, 2, 3].map(k => {
    const b = bones[index.get(f + k)], q = b.quat.clone();
    let a;
    if (k === 1 && f !== 'thumb') { const v = new V3(0, 0, -1).applyQuaternion(q.clone().invert()); a = -Math.atan2(v.y, -v.z); q.multiply(new Q4().setFromAxisAngle(X, -a)); return { i: index.get(f + k), pos: b.pos, base: q, rest: a, len: b.len, pads: b.pads, first: true }; }
    a = 2 * Math.atan2(q.x, q.w); q.premultiply(new Q4().setFromAxisAngle(X, -a));
    if (k === 1) { q.copy(b.quat); a = 0; }
    return { i: index.get(f + k), pos: b.pos, base: q, rest: a, len: b.len, pads: b.pads, first: k === 1 };
  });
  return { mats, geo: [geoR, geoL], inv, bones, index, fingers, fingerSkin, palmSkin, palm: bones[index.get('hand')].palm, foreRest: bones[index.get('fore')].quat, elbow: bones[index.get('arm')].pos, armRest: bones[index.get('arm')].quat };
}
export const armsReady = !!RIG;

// ------------------------------------------------------------------ measuring the held object
// setWeapon brings a gun's matrices up to date before it hangs the gun into the scene and reads its own grab points from them afterwards
// (world space = gun space until the first frame), so they are only computed here for a gun that has no parent yet
const fresh = (gun) => { if (!gun.parent) gun.updateMatrixWorld(true); };
// Outlines of the gun cut by planes across an axis. frame: { o (origin), u, v, a } unit vectors in (mirrored) gun space; at: heights along
// a; win: [u0, u1, v0, v1], the part of the plane that counts. Returns { at0, step, polys: [Float32Array of nu, nv, d ...] }
function measure(gun, left, frame, at0, step, n, win, skip, more) {
  fresh(gun);
  const inv = new M4().copy(gun.matrixWorld).invert(), pts = Array.from({ length: n }, () => []), m = new M4(), v = new V3();
  const B = new M4().makeBasis(frame.u, frame.v, frame.a).setPosition(frame.o).invert(); if (left) B.multiply(new M4().makeScale(-1, 1, 1));
  const clip = (P, a, b) => {
    let t0 = 0, t1 = 1; const du = b[0] - a[0], dv = b[1] - a[1];
    for (const [p, q] of [[-du, a[0] - win[0]], [du, win[1] - a[0]], [-dv, a[1] - win[2]], [dv, win[3] - a[1]]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) return; continue; }
      const r = q / p; if (p < 0) { if (r > t1) return; if (r > t0) t0 = r; } else { if (r < t0) return; if (r < t1) t1 = r; }
    }
    P.push([a[0] + du * t0, a[1] + dv * t0], [a[0] + du * t1, a[1] + dv * t1]);
  };
  const visit = (o) => {
    if (skip.has(o) || o.isSprite) return;
    if (o.isMesh && !o.isSkinnedMesh) {
      const p = o.geometry.attributes.position, ix = o.geometry.index, N = p.count, w = new Float32Array(N * 3);
      m.multiplyMatrices(B, m.multiplyMatrices(inv, o.matrixWorld));
      for (let i = 0; i < N; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
      const cnt = ix ? ix.count : N, hi = at0 + step * (n - 1);
      for (let i = 0; i < cnt; i += 3) {
        const a = (ix ? ix.getX(i) : i) * 3, b = (ix ? ix.getX(i + 1) : i + 1) * 3, c = (ix ? ix.getX(i + 2) : i + 2) * 3, za = w[a + 2], zb = w[b + 2], zc = w[c + 2];
        const lo = Math.min(za, zb, zc), up = Math.max(za, zb, zc); if (up < at0 || lo > hi || up === lo) continue;
        for (let k = Math.max(0, Math.ceil((lo - at0) / step)); k < n; k++) {
          const h = at0 + step * k; if (h > up) break;
          const e = []; for (const [p0, p1, z0, z1] of [[a, b, za, zb], [b, c, zb, zc], [c, a, zc, za]]) if ((z0 <= h) !== (z1 <= h)) { const t = (h - z0) / (z1 - z0); e.push([w[p0] + (w[p1] - w[p0]) * t, w[p0 + 1] + (w[p1 + 1] - w[p0 + 1]) * t]); }
          if (e.length === 2) clip(pts[k], e[0], e[1]);
        }
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(gun); if (more) more(pts);
  return { at0, step, polys: pts.map(hull) };
}
// convex hull -> half planes [nu, nv, d, ...] (null: nothing there) with its box kept as .box
function hull(P) {
  if (P.length < 3) return null;
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const H = [...half(P), ...half(P.slice().reverse())]; if (H.length < 3) return null;
  return planes(H);
}
function planes(H) {
  const out = []; let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv);
    u0 = Math.min(u0, a[0]); u1 = Math.max(u1, a[0]); v0 = Math.min(v0, a[1]); v1 = Math.max(v1, a[1]);
    if (L > 1e-5) out.push(dv / L, -du / L, (dv * a[0] - du * a[1]) / L);
  }
  const r = new Float32Array(out); r.box = [u0, u1, v0, v1]; return r;
}
// a round / oval outline (grenades, the fallback): half sizes ru, rv about (cu, cv)
const oval = (ru, rv, cu = 0, cv = 0) => planes(Array.from({ length: 16 }, (_, i) => { const t = i / 16 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = Math.pow(Math.abs(c) ** 3 + Math.abs(s) ** 3, -1 / 3); return [cu + ru * c * k, cv + rv * s * k]; }));
const same = (poly, at0, step, n) => ({ at0, step, polys: Array.from({ length: n }, () => poly) });

class Shape {
  // frame as in measure(); cut: its result
  constructor(frame, cut) {
    this.f = frame; this.at0 = cut.at0; this.step = cut.step; this.polys = cut.polys.slice(); this.t = new V3();
    const n = this.polys.length;   // planes that met nothing take their neighbour's outline
    for (let k = 1; k < n; k++) for (let i = 0; i < n; i++) if (!this.polys[i]) this.polys[i] = cut.polys[i + k] || cut.polys[i - k] || null;
  }
  poly(a) { return this.polys[Math.max(0, Math.min(this.polys.length - 1, Math.round((a - this.at0) / this.step)))]; }
  // about how far p (gun space) is outside the outline, metres (negative inside)
  dist(p) {
    const t = this.t.copy(p).sub(this.f.o), P = this.poly(t.dot(this.f.a)); if (!P) return 9;
    const u = t.dot(this.f.u), v = t.dot(this.f.v); let d = -9; for (let i = 0; i < P.length; i += 3) d = Math.max(d, P[i] * u + P[i + 1] * v - P[i + 2]);
    return d;
  }
}

// The gun as a solid seen from its side, round `o` (mirrored gun space): for every cell of the (z, y) plane how far it reaches across, and
// how deep inside the silhouette the cell lies. The outlines above are right for what the hand closes round; this one knows the rest of the
// gun, where a thumb or a palm must not go in
const CELL = 0.003, NZ = 72, NY = 72;
class Solid {
  constructor(gun, left, o, skip) {
    fresh(gun); this.o = o; const lo = this.lo = new Float32Array(NZ * NY).fill(9), hi = this.hi = new Float32Array(NZ * NY).fill(-9), D = this.D = new Float32Array(NZ * NY);
    const inv = new M4().makeTranslation(-o.x, -o.y, -o.z); if (left) inv.multiply(new M4().makeScale(-1, 1, 1)); inv.multiply(new M4().copy(gun.matrixWorld).invert());
    const m = new M4(), v = new V3(), z0 = -NZ / 2 + 0.5, y0 = -NY / 2 + 0.5;
    const visit = (q) => {
      if (skip.has(q) || q.isSprite) return;
      if (q.isMesh && !q.isSkinnedMesh) {
        const p = q.geometry.attributes.position, ix = q.geometry.index, w = new Float32Array(p.count * 3), n = ix ? ix.count : p.count; m.multiplyMatrices(inv, q.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); w[i * 3] = v.x; w[i * 3 + 1] = v.y / CELL - y0; w[i * 3 + 2] = v.z / CELL - z0; }
        for (let i = 0; i < n; i += 3) {
          const a = (ix ? ix.getX(i) : i) * 3, b = (ix ? ix.getX(i + 1) : i + 1) * 3, c = (ix ? ix.getX(i + 2) : i + 2) * 3, ay = w[a + 1], az = w[a + 2], by = w[b + 1] - ay, bz = w[b + 2] - az, cy = w[c + 1] - ay, cz = w[c + 2] - az, det = bz * cy - by * cz; if (Math.abs(det) < 1e-9) continue;
          const j0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy))), j1 = Math.min(NY - 1, Math.floor(ay + Math.max(0, by, cy))), i0 = Math.max(0, Math.ceil(az + Math.min(0, bz, cz))), i1 = Math.min(NZ - 1, Math.floor(az + Math.max(0, bz, cz)));
          for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const dz = k - az, dy = j - ay, s = (dz * cy - dy * cz) / det, t = (bz * dy - by * dz) / det; if (s < -1e-3 || t < -1e-3 || s + t > 1.001) continue; const x = w[a] + (w[b] - w[a]) * s + (w[c] - w[a]) * t, e = j * NZ + k; if (x < lo[e]) lo[e] = x; if (x > hi[e]) hi[e] = x; }
        }
      }
      for (const c of q.children) visit(c);
    };
    visit(gun);
    for (let e = 0; e < D.length; e++) D[e] = hi[e] > lo[e] ? 9 : 0;   // distance to the nearest free cell, two sweeps
    const at = (j, k, r) => j < 0 || k < 0 || j >= NY || k >= NZ ? 9 : D[j * NZ + k] + r;
    for (const s of [1, -1]) for (let j = s > 0 ? 0 : NY - 1; j >= 0 && j < NY; j += s) for (let k = s > 0 ? 0 : NZ - 1; k >= 0 && k < NZ; k += s) { const e = j * NZ + k; if (D[e]) D[e] = Math.min(D[e], at(j - s, k, CELL), at(j, k - s, CELL), at(j - s, k - s, CELL * 1.41), at(j - s, k + s, CELL * 1.41)); }
  }
  // how deep p (mirrored gun space) is inside, metres (0: outside)
  depth(p) {
    const j = Math.round((p.y - this.o.y) / CELL + NY / 2 - 0.5), k = Math.round((p.z - this.o.z) / CELL + NZ / 2 - 0.5); if (j < 0 || k < 0 || j >= NY || k >= NZ) return 0;
    const e = j * NZ + k, x = p.x - this.o.x; return this.D[e] ? Math.max(0, Math.min(x - this.lo[e], this.hi[e] - x, this.D[e])) : 0;
  }
}

// ------------------------------------------------------------------ posing
// A hold: dir = where the fingers point, idx = the index side (roughly), in the hold's own frame [right, up along the object, back];
// knuckle = the middle knuckle in that frame before the palm is brought in along its normal; press = how far the skin gives in;
// f: per finger { spread, lo, hi } in degrees (it closes from lo to hi until it touches) or { fixed } angles, with `to` = the spot its
// last pad goes to; thumb: the spot `to` (or `back`: behind the object at that height), n = where its pad faces, start = first angles.
const F0 = { spread: 0, lo: [4, 8, 4], hi: [82, 100, 70] };
export const HOLDS = {
  // pistol grip, shooting hand: three fingers round the grip, the index finger along the trigger, the thumb over the far side
  gun: {
    dir: [0.4, 0.2, -1], idx: [0, 1, 0.1], knuckle: [0.06, 0, -0.01], press: 0.004,
    f: { index: { fixed: [40, 30, 18] }, middle: {}, ring: {}, pinky: { spread: -2 } },
    thumb: { to: [-0.026, 0.02, -0.015], n: [1, 0, 0], start: [-10, -44, -4, 20, 50] },
  },
  // the other hand round a pistol's grip and the first hand's fingers
  support: {
    dir: [-0.4, 0.45, -1], idx: [0, 1, 0.4], knuckle: [0.07, 0.009, -0.03], press: 0.003,
    f: { index: {}, middle: {}, ring: {}, pinky: { spread: -11 } },   // (the little finger close to the others: on its own it peeks out under a short grip)
    thumb: { to: [0.022, 0.044, -0.045], n: [-1, 0, 0], start: [-10, 38, -11, 25, 25] },
  },
  // under a handguard: the palm carries it, the fingers come up the far side, the thumb up the near side
  fore: {
    dir: [-0.8, 0.1, -0.6], idx: [-0.6, 0, -0.8], knuckle: [0.012, -0.06, 0.0], press: 0.004,
    f: { index: { spread: 3 }, middle: {}, ring: {}, pinky: { spread: -3 } },
    thumb: { to: [0.028, 0.012, -0.03], n: [-1, 0, 0], start: [32, -16, 10, 5, 0] },
  },
  // the same on a gun with a stock (LONG), held at arm's length: the hand lies more along the gun and a little on its near side, in line with a
  // forearm that comes from the left shoulder (ELBOW.long)
  long: {
    dir: [-0.63, 0.14, -0.76], idx: [0.71, 0.29, -0.54], knuckle: [0.029, -0.058, 0.0], press: 0.004,
    f: { index: { spread: 3, lo: [-20, 8, 4] }, middle: { lo: [-10, 8, 4] }, ring: {}, pinky: { spread: -3 } },
    thumb: { to: [0.028, 0.012, -0.03], n: [-1, 0, 0], start: [32, -16, 10, 5, 0] },
  },
  // upright fore grip: the whole hand round it, the wrist in line with a forearm that comes from the lower left
  upright: {
    dir: [-0.35, 0.32, -0.93], idx: [0, 1, 0.3], knuckle: [0.047, -0.034, -0.042], press: 0.004,
    f: { index: { spread: 2 }, middle: {}, ring: {}, pinky: { spread: -2 } },
    thumb: { to: [-0.022, -0.016, 0.0], n: [1, 0, 0], start: [-10, -44, -4, 20, 50] },
  },
  // magazine: the same with the back of the hand to the left
  post: {
    dir: [0.25, 0.1, -1], idx: [0, 1, 0.1], knuckle: [0.06, -0.034, -0.008], press: 0.004,
    f: { index: { spread: 2 }, middle: {}, ring: {}, pinky: { spread: -2 } },
    thumb: { to: [-0.022, -0.016, 0.0], n: [1, 0, 0], start: [-10, -44, -4, 20, 50] },
  },
  // a straight knife (guns/knives/): the handle slants through the palm, from its heel to the crook of the index finger, so that the blade goes on almost in line
  // with the forearm; the edge on the side of the fingers, the thumb round the near side. rev: turned over, the blade out at the little finger
  blade: {
    dir: [0.25, 0.6, -0.78], idx: [0, 0.78, 0.6], knuckle: [0.06, 0.004, -0.012], press: 0.004,
    f: { index: { spread: 2 }, middle: {}, ring: {}, pinky: { spread: -2 } },
    thumb: { to: [-0.02, 0.026, -0.006], n: [1, 0, 0], start: [-10, -44, -4, 20, 50] },
  },
  rev: {
    dir: [0.25, -0.42, -0.9], idx: [0, 0.9, -0.42], knuckle: [0.06, -0.012, -0.012], press: 0.004,
    f: { index: { spread: 2 }, middle: {}, ring: {}, pinky: { spread: -2 } },
    thumb: { to: [-0.018, 0.02, -0.012], n: [1, 0, 0], start: [-10, -44, -4, 20, 50] },
  },
  // round the body of a grenade, the thumb up its back
  grenade: {
    dir: [0.15, 0.3, -1], idx: [0, 1, 0.3], knuckle: [0.07, 0.0, -0.012], press: 0.003,
    f: { index: { spread: 4 }, middle: {}, ring: {}, pinky: { spread: -4 } },
    thumb: { back: 0.018, n: [-0.3, 0, -1], start: [-20, -20, 0, 20, 30] },
  },
  // an empty hand, half open: next to a grenade, its index finger bent for the pin's ring
  relax: {
    dir: [-0.6, 0.35, -0.75], idx: [0.3, 0.9, 0.2], knuckle: [0.03, 0, -0.02],
    f: { index: { fixed: [30, 48, 28] }, middle: { fixed: [44, 52, 30] }, ring: { fixed: [52, 56, 32] }, pinky: { fixed: [56, 58, 32] } },
    thumb: { fixed: [14, -4, 0, 14, 18] },
  },
  // on its way round the gun, from the fore-end or the magazine to something on top of it: a loose fist beside it, thumb up
  way: {
    dir: [-0.35, 0.3, -0.9], idx: [0.2, 1, 0.25], knuckle: [0.1, -0.01, -0.02],
    f: { index: { fixed: [44, 54, 30] }, middle: { fixed: [50, 58, 32] }, ring: { fixed: [56, 60, 34] }, pinky: { fixed: [60, 62, 34] } },
    thumb: { fixed: [14, -4, 0, 14, 18] },
  },
  // the C4 carried like a tray: the palm and fingers under it, the thumb up its side
  c4: {
    dir: [-0.62, 0.06, -0.78], idx: [0.78, 0.0, -0.62], knuckle: [0.05, -0.07, 0.0], press: 0.003,
    f: { index: { spread: 4 }, middle: {}, ring: {}, pinky: { spread: -4 } },
    thumb: { to: [0.087, 0.018, -0.015], n: [-1, 0, 0], start: [32, -16, 10, 5, 0] },
  },
  // ---- the support hand away from its place (reload, draw); frame: gun space (right hand: the gun mirrored), at = the point it goes to
  // round a magazine from the side, the fingers over its front
  mag: {
    dir: [0.2, 0.35, -1], idx: [0, 1, 0.35], knuckle: [0.07, -0.05, -0.012], press: 0.004,
    f: { index: { spread: 3 }, middle: {}, ring: {}, pinky: { spread: -3 } },
    thumb: { back: -0.03, n: [-0.3, 0, -1], start: [-20, -20, 0, 20, 30] },
  },
  // pistol magazine: held low, its base in the palm
  magUp: {
    dir: [-0.2, 0.55, -0.8], idx: [0.25, 0.6, 0.4], knuckle: [0.035, -0.015, -0.005], press: 0.003,
    f: { index: { spread: 4 }, middle: {}, ring: {}, pinky: { spread: -3 } },
    thumb: { to: [0.016, 0.03, 0.012], n: [-1, 0, 0], start: [20, 0, 0, 10, 10] },
  },
  // a magazine lying on top (P90): the palm comes down on it
  magTop: {
    dir: [-0.75, -0.1, -0.65], idx: [-0.65, 0, 0.75], knuckle: [0.0, 0.06, 0.0], press: 0.004, elbow: new V3(-0.5, -0.45, -0.12),
    f: { index: {}, middle: {}, ring: {}, pinky: {} },
    thumb: { to: [0.028, -0.004, 0.03], n: [-1, 0, 0], start: [20, 0, 0, 10, 10] },
  },
  // charging handle on the far side: over the receiver, two fingers hooked in front of it
  hookFar: {
    dir: [-0.85, -0.3, -0.25], idx: [-0.35, 0.3, 0.88], knuckle: [0.045, 0.058, -0.03], press: -0.001, palmTop: 0.02,
    f: { index: { fixed: [30, 40, 25], to: [-0.002, 0.006, -0.011] }, middle: { fixed: [30, 45, 25], to: [0.0, -0.01, -0.011] }, ring: { fixed: [10, 12, 8] }, pinky: { fixed: [2, 6, 6] } },   // (these two lie along the far side: bent, they come out through the near one)
    thumb: { fixed: [-2, -20, 0, 10, 10] },
  },
  // charging handle on the near side: straight at it, hooked by the bent fingers
  hookNear: {
    dir: [-0.5, 0.34, -0.8], idx: [-0.1, 1, 0.45], knuckle: [0.046, -0.016, 0.022], elbow: new V3(-0.36, -0.5, -0.06),
    f: { index: { fixed: [42, 66, 40], to: [-0.006, 0.006, -0.011] }, middle: { fixed: [48, 72, 42], to: [-0.006, -0.012, -0.011] }, ring: { fixed: [58, 80, 45] }, pinky: { fixed: [64, 84, 45] } },
    thumb: { fixed: [22, 6, 0, 25, 30] },
  },
  // the T-handle at the rear of the receiver: from the side, the fingers bent over its near wing
  hookRear: {
    dir: [-0.64, 0.44, -0.63], idx: [-0.7, 0, 0.71], knuckle: [0.038, 0.036, 0.016], elbow: new V3(-0.3, -0.52, 0),
    f: { index: { fixed: [24, 48, 30] }, middle: { fixed: [26, 52, 32] }, ring: { fixed: [40, 60, 40] }, pinky: { fixed: [48, 64, 42] } },
    thumb: { fixed: [20, 6, 0, 20, 25] },
  },
  // handle on top: palm down, pulled by the bent index and middle fingers
  hookTop: {
    dir: [-0.68, 0.3, -0.67], idx: [-0.68, 0, 0.73], knuckle: [0.036, 0.03, 0.02], elbow: new V3(-0.3, -0.52, 0),
    f: { index: { fixed: [30, 60, 35] }, middle: { fixed: [36, 64, 38] }, ring: { fixed: [48, 74, 45] }, pinky: { fixed: [55, 78, 45] } },
    thumb: { fixed: [25, 0, 0, 25, 30] },
  },
  // a pistol's slide from above: the palm over the top, fingers down the far side, the thumb down the near one
  slide: {
    dir: [-0.7, -0.18, -0.65], idx: [-0.65, 0.1, 0.7], knuckle: [0.0, 0.045, -0.03], press: 0.003,
    f: { index: {}, middle: {}, ring: {}, pinky: {} },
    thumb: { to: [0.018, -0.012, 0.0], n: [-1, 0, 0], start: [25, 0, 0, 10, 10] },
  },
  // a machine gun's feed cover: its left edge, the fingers flat over the top, the thumb against the side; it turns with the cover
  cover: {
    dir: [-0.8, -0.16, -0.58], idx: [-0.58, 0.1, 0.8], knuckle: [0.03, 0.03, 0.0], elbow: new V3(-0.36, -0.5, -0.02),
    f: { index: { fixed: [10, 12, 8] }, middle: { fixed: [10, 12, 8] }, ring: { fixed: [12, 14, 10] }, pinky: { fixed: [16, 18, 12] } },
    thumb: { fixed: [30, -6, 0, 12, 16] },
  },
  // laying the belt in: palm down over the tray, the links between thumb and bent fingers
  belt: {
    dir: [-0.66, -0.34, -0.66], idx: [-0.66, 0.2, 0.66], knuckle: [0.05, 0.05, 0.0], elbow: new V3(-0.3, -0.5, 0.05),
    f: { index: { fixed: [38, 48, 26] }, middle: { fixed: [44, 52, 30] }, ring: { fixed: [54, 62, 38] }, pinky: { fixed: [60, 66, 42] } },
    thumb: { fixed: [26, -4, 0, 18, 22] },
  },
  // a shell on its way into the tube: palm up, the round between thumb and two fingers
  shell: {
    dir: [-0.35, 0.5, -0.8], idx: [0.45, 0.6, -0.4], knuckle: [0.02, -0.055, 0.045],
    f: { index: { fixed: [48, 42, 22] }, middle: { fixed: [54, 46, 24] }, ring: { fixed: [66, 60, 35] }, pinky: { fixed: [72, 66, 40] } },
    thumb: { fixed: [30, -8, 5, 15, 20] },
  },
  // the bolt of a bolt-action rifle, shooting hand: the knob between the thumb and the bent index finger
  bolt: {
    dir: [-0.45, 0.35, -0.85], idx: [0.35, 0.95, 0.2], knuckle: [0.024, -0.03, 0.03],
    f: { index: { fixed: [48, 62, 32] }, middle: { fixed: [56, 68, 36] }, ring: { fixed: [66, 76, 42] }, pinky: { fixed: [72, 80, 45] } },
    thumb: { fixed: [22, -6, 0, 18, 25] },
  },
};
// a revolver's speed loader (its axis is z): from the near side, thumb and index finger on the knob behind its body
HOLDS.loader = {
  dir: [-0.9, 0.45, -0.3], idx: [-0.2, 0.5, -0.8], knuckle: [0.02, -0.055, 0.045],
  f: { index: { fixed: [52, 42, 22] }, middle: { fixed: [84, 80, 40] }, ring: { fixed: [90, 86, 45] }, pinky: { fixed: [90, 88, 48] } },   // (these out of the way of the other hand's thumb)
  thumb: { fixed: [30, -8, 5, 15, 20] },
};
// a revolver's cylinder, swung out (the hand carries it): from below, the thumb up its near side
HOLDS.cyl = { ...HOLDS.fore, thumb: { to: [0.022, 0.006, 0.0], n: [-1, 0, 0], start: [32, -16, 10, 10, 10] } };
// a knife turned about its finger ring (draw, inspect): the hand stays, the fingers let the handle go, the index finger is through the ring
HOLDS.twirl = {
  dir: [0, 0, -1], idx: [0, 1, 0], knuckle: [0, 0, 0],
  f: { index: { fixed: [40, 60, 30] }, middle: { fixed: [14, 20, 10] }, ring: { fixed: [20, 26, 14] }, pinky: { fixed: [26, 32, 16] } },
  thumb: { fixed: [14, -4, 0, 14, 18] },
};
// spinning on the index finger (twirl.js): the hand on its side, the index straight through the guard / ring along the spin axis, the
// thumb up, the others loosely curled below
HOLDS.spin = {
  dir: [-1, 0, 0], idx: [0, 1, 0], knuckle: [0, 0, 0],
  f: { index: { fixed: [2, 14, 22] }, middle: { fixed: [66, 86, 52] }, ring: { fixed: [76, 90, 55] }, pinky: { fixed: [82, 92, 55] } },
  thumb: { fixed: [-8, -22, 0, 8, 10] },
};
// one pistol per hand: further round the back of the grip, so that the fingertips come out on the far side and the thumb, which no other hand covers, lies along the frame
HOLDS.lone = { ...HOLDS.gun, knuckle: [0.06, 0, 0.015], thumb: { ...HOLDS.gun.thumb, to: [-0.026, 0.028, -0.028] } };

// a pistol of a pair (SPIN.elite in twirl.js) thrown round the index finger: the hand open behind it on its right, pointing up and forward, palm to the
// gun, the index bent through the guard, the others and the thumb clear of it; and loose on the grip, showing the gun
HOLDS.hook = {
  dir: [-0.1, 0.68, -0.72], idx: [0, 0.72, 0.68], knuckle: [0, 0, 0],
  f: { index: { fixed: [72, 14, 8] }, middle: { fixed: [14, 22, 14] }, ring: { fixed: [18, 26, 16] }, pinky: { fixed: [22, 28, 18] } },
  thumb: { fixed: [-34, -36, 0, 0, 4] },
};
HOLDS.loose = {
  dir: [0, 0, -1], idx: [0, 1, 0], knuckle: [0, 0, 0],
  f: { index: { fixed: [34, 34, 18] }, middle: { fixed: [42, 48, 26] }, ring: { fixed: [44, 46, 24] }, pinky: { fixed: [40, 40, 22] } },
  thumb: { fixed: [14, -4, 0, 14, 18] },
};

const _v2 = new V3(), _m = new M4(), _m2 = new M4(), _v = new V3(), _q = new Q4(), _q2 = new Q4(), _p = new V3();
// joint rotations of one finger: spread about Y (first joint), flexion about X
function joint(j, a, spread, out) { out.copy(j.base); if (j.first && spread) out.multiply(_q2.setFromAxisAngle(_v.set(0, 1, 0), spread)); return j.first ? out.multiply(_q2.setFromAxisAngle(X, a)) : out.premultiply(_q2.setFromAxisAngle(X, a)); }
// smallest distance of a bone's pads to the shape (M = the bone in gun space)
function touch(M, pads, shape, from = 0) { let d = 9; for (let k = from; k < pads.length; k++) d = Math.min(d, shape.dist(_p.set(0, pads[k][1], pads[k][0]).applyMatrix4(M))); return d; }

// pattern search: every parameter up and down with a shrinking step
function search(p, cost, step = 24 * DEG, to = 0.6 * DEG) {
  let best = cost(p);
  while (step > to) {
    let hit = false;
    for (let i = 0; i < p.length; i++) for (const s of [step, -step]) { p[i] += s; const c = cost(p); if (c < best - 1e-7) { best = c; hit = true; } else p[i] -= s; }
    if (!hit) step *= 0.5;
  }
  return best;
}
function solve(H, shape, origin, basis, solid = null) {
  const toGun = (a) => new V3(...a).applyMatrix4(basis), dir = toGun(H.dir).normalize(), idx = toGun(H.idx);
  const z = dir.clone().negate(), x = new V3().crossVectors(idx, z).normalize(), y = new V3().crossVectors(z, x);
  const wq = new Q4().setFromRotationMatrix(new M4().makeBasis(x, y, z)), k0 = RIG.fingers.middle[0].pos;
  const wp = toGun(H.knuckle).add(origin).sub(k0.clone().applyQuaternion(wq));
  // the palm comes in along its normal until it touches
  const W = new M4(), one = new V3(1, 1, 1), palmAt = () => { W.compose(wp, wq, one); let d = 9; for (const p of RIG.palm) if (p[1] < (H.palmTop ?? 0.01) && p[2] < -0.045) d = Math.min(d, shape.dist(_p.set(...p).applyMatrix4(W))); return d; };
  if (H.at) { wp.copy(H.at.wp); wq.copy(H.at.wq); }   // (the hand stays where another hold has it: only the fingers change)
  const w0 = wp.clone();
  if (H.press !== undefined) for (let i = 0; i < 40; i++) { const d = palmAt() + H.press; if (Math.abs(d) < 2e-4 || d > 1) break; wp.addScaledVector(x, -Math.max(-0.01, Math.min(0.01, d * 0.8))); if (wp.distanceTo(w0) > 0.07) { wp.copy(w0); break; } }
  W.compose(wp, wq, one);
  // how much of the skin pts of bone M is inside the gun (`give` metres of it do not count), all along the way the hold rides (H.ride)
  const sunk = (M, pts, give, gain = 220) => { let c = 0; for (const z of H.ride || [0]) for (const a of pts) { _p.copy(a).applyMatrix4(M); _p.z += z; const d = solid.depth(_p) - give; if (d > 0) c += (d * gain) ** 2; } return c; };
  if (H.ride) {   // fingers hooked in front of a handle (at origin): the whole hand moves along the gun and a little down, so that they do touch it (a handle deep on a tall receiver)
    const d = new V3(), q = new Q4(); for (const f of ['index', 'middle']) { const M = W.clone(), J = RIG.fingers[f]; J.forEach((j, k) => { joint(j, H.f[f].fixed[k] * DEG, 0, q); M.multiply(_m.compose(j.pos, q, one)); }); d.addScaledVector(_p.set(0, J[2].pads[2][1], J[2].pads[2][0]).applyMatrix4(M).sub(origin), 0.5); }
    wp.z -= Math.max(-0.03, Math.min(0.03, d.z + 0.011)); wp.y -= Math.max(0, Math.min(0.014, d.y - 0.008)); W.compose(wp, wq, one);
  }
  if (H.ride && solid) for (let i = 0; i < 16 && sunk(W, RIG.palmSkin, 0.003) > 0.5; i++) { wp.y += 0.005; W.compose(wp, wq, one); }   // over a scope: the hand goes up, the fingers reach down past it
  if (H.thread) {   // the middle of the index finger's second bone goes to this spot
    const q = new Q4(), M = W.clone(); RIG.fingers.index.forEach((j, k) => { if (k < 2) { joint(j, H.f.index.fixed[k] * DEG, 0, q); M.multiply(_m.compose(j.pos, q, one)); } });
    wp.add(H.thread).sub(_p.set(0, 0, -RIG.fingers.index[1].len * 0.6).applyMatrix4(M)); W.compose(wp, wq, one);
  }
  const quats = {}, soft = 0.0015;
  for (const f of H.probe ? [] : FINGERS) {
    const J = RIG.fingers[f], s = { ...F0, ...H.f[f] }, sp = s.spread * DEG, ang = (s.fixed || s.lo).map(a => a * DEG), hi = s.hi.map(a => a * DEG), lo = ang.slice(), M = [new M4(), new M4(), new M4()], q = [new Q4(), new Q4(), new Q4()];
    const fk = () => { let P = W; for (let k = 0; k < 3; k++) { joint(J[k], ang[k], sp, q[k]); M[k].multiplyMatrices(P, _m.compose(J[k].pos, q[k], one)); P = M[k]; } };
    fk();
    if (!s.fixed) {
      let free = 0; const n = 90;
      for (let c = 1; c <= n && free < 3; c++) {
        for (let k = free; k < 3; k++) ang[k] = lo[k] + (hi[k] - lo[k]) * c / n;
        fk();
        for (let k = 2; k >= free; k--) if (touch(M[k], J[k].pads, shape) < -soft) { free = k + 1; break; }
      }
    } else if (s.to || H.ride && solid) {
      // the trigger finger: its last pad goes to a spot (hold frame); a hand on a handle: no finger in the gun
      const to = s.to && toGun(s.to).add(origin), skin = H.ride && solid && RIG.fingerSkin[f], p = [sp, ...ang], p0 = p.slice(), set = () => { ang[0] = p[1]; ang[1] = p[2]; ang[2] = p[3]; }, pd = J[2].pads[2];
      const at = () => { let P = W; for (let k = 0; k < 3; k++) { joint(J[k], ang[k], p[0], q[k]); M[k].multiplyMatrices(P, _m.compose(J[k].pos, q[k], one)); P = M[k]; } };
      search(p, () => { set(); at(); let c = to ? _p.set(0, pd[1], pd[0]).applyMatrix4(M[2]).distanceToSquared(to) * 20000 : 0; if (skin) { for (let k = 0; k < 3; k++) c += sunk(M[k], skin[k], 0.0025); if (f === 'index' || f === 'middle') c += Math.max(0, _p.set(0, pd[1], pd[0]).applyMatrix4(M[2]).y - origin.y - 0.008) ** 2 * 4000; } const lim = [[-22, 22], [5, 85], [5, 95], [5, 60]]; for (let i = 0; i < 4; i++) { const a = p[i] / DEG; c += ((p[i] - p0[i]) * 0.5) ** 2 + (Math.max(0, lim[i][0] - a, a - lim[i][1]) / 6) ** 2; } return c; }, 12 * DEG);
      set(); at();
    }
    quats[f] = q;
  }
  const pack = (cost) => ({ wp, wq, q: ['thumb', ...FINGERS].flatMap(f => quats[f].map(a => a.clone())), cost, deg: par.map(a => +(a / DEG).toFixed(0)) });
  // thumb: base (flex, spread, twist) and two hinges, searched for "pad on the spot, nothing inside"
  const J = RIG.fingers.thumb, T = H.thumb, tq = [new Q4(), new Q4(), new Q4()], TM = [new M4(), new M4(), new M4()], tip = new V3(), pn = new V3();
  if (T.back !== undefined) { const b = shape.poly(T.back)?.box; T.to = b ? [(b[0] + b[1]) / 2 + 0.006, T.back, b[3]] : [0, T.back, 0.03]; }
  const start = T.fixed || T.start || [0, 0, 0, 15, 20], lim = [[-45, 55], [-45, 45], [-35, 35], [-5, 60], [-10, 75]], par = start.map(a => a * DEG);
  const fkT = (p) => {
    tq[0].copy(J[0].base).multiply(_q2.setFromAxisAngle(_v.set(0, 1, 0), p[1])).multiply(_q2.setFromAxisAngle(X, p[0])).multiply(_q2.setFromAxisAngle(Z, p[2]));
    joint(J[1], p[3], 0, tq[1]); joint(J[2], p[4], 0, tq[2]);
    let P = W; for (let k = 0; k < 3; k++) { TM[k].multiplyMatrices(P, _m.compose(J[k].pos, tq[k], one)); P = TM[k]; }
  };
  const inside = () => { let c = 0; for (let k = 0; k < 3; k++) c += sunk(TM[k], RIG.fingerSkin.thumb[k], 0.0025); return c; };
  const bounds = (p, soft) => { let c = 0; for (let i = 0; i < 5; i++) { const a = p[i] / DEG; c += (Math.max(0, lim[i][0] - a, a - lim[i][1]) / 8) ** 2 + ((a - start[i]) / soft) ** 2; } return c; };
  if (T.fixed) { if (H.ride && solid) search(par, (p) => { fkT(p); return bounds(p, 30) + inside(); }); fkT(par); quats.thumb = tq; return pack(0); }
  const to = toGun(T.to).add(origin), nn = toGun(T.n).normalize(), cost = (p) => {
    let c = bounds(p, 90);
    fkT(p); const pd = J[2].pads[2]; tip.set(0, pd[1], pd[0]).applyMatrix4(TM[2]); c += tip.distanceToSquared(to) * 9000;
    pn.set(0, 1, 0).transformDirection(TM[2]); c += (1 - pn.dot(nn)) * 0.6;
    for (let k = 0; k < 3; k++) for (const q of J[k].pads) { const d = shape.dist(_p.set(0, q[1], q[0]).applyMatrix4(TM[k])); if (d < -0.002) c += ((d + 0.002) * 400) ** 2; }
    const d = shape.dist(tip); if (d > 0) c += Math.min(1, (d * 150) ** 2);
    return solid ? c + inside() : c;
  };
  const best = search(par, cost, 24 * DEG, (H.probe ? 2 : 0.6) * DEG) + (solid ? sunk(W, RIG.palmSkin, 0.006, 150) : 0);
  if (H.probe) return best;
  fkT(par); quats.thumb = tq;
  return pack(best);
}

// ------------------------------------------------------------------ the live arm
const SPHERE = new THREE.Sphere(new V3(), 1);
const JOINTS = RIG ? ['thumb', ...FINGERS].flatMap(f => RIG.fingers[f].map(j => j.i)) : [];
const cache = new Map();   // `${gun id}|${hold}` -> pose in (mirrored) gun space

class Arm {
  constructor(team, left) {
    this.left = left; const g = this.g = new THREE.Group(), hand = new THREE.Group(), fore = new THREE.Group();
    g.add(hand, fore); g.userData.hand = hand; g.userData.fore = fore; g.userData.arm = this; this.fore = fore;
    const sx = left ? -1 : 1, B = this.b = RIG.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(b.pos.x * sx, b.pos.y, b.pos.z); this.q(b.quat, o.quaternion); return o; });
    RIG.bones.forEach((b, i) => { if (b.parent >= 0) B[b.parent].add(B[i]); });
    const [h, mid, f, up] = B; this.hand = h; this.mid = mid; this.up = up;
    hand.add(h); fore.add(f); f.quaternion.identity(); f.position.set(0, 0, 0); g.add(mid);
    this.rest = this.q(RIG.foreRest, new Q4());   // the forearm relative to the hand in the model's own pose
    // the wrist's middle bone follows the hand and the forearm half way (after both, wherever they were moved)
    const base = Object.getPrototypeOf(mid).updateMatrixWorld;
    mid.updateMatrixWorld = function (force) { this.quaternion.copy(h.quaternion).slerp(fore.quaternion, 0.5); this.position.copy(fore.position); base.call(this, force); };
    const mesh = this.mesh = new THREE.SkinnedMesh(RIG.geo[left ? 1 : 0], RIG.mats[team] || RIG.mats.CT);
    mesh.frustumCulled = false; mesh.name = 'arm'; g.add(mesh);
    mesh.bind(this.skeleton = new THREE.Skeleton(B, RIG.inv[left ? 1 : 0]), new M4());
    this.poses = []; this.w = []; this.n = []; this.name = {}; this.shift = new V3(); this.aimed = false; this.goal = new Q4(); this.t = [new V3(), new V3(), new V3(), new Q4(), new Q4(), new M4()];
    this.raw = new V3(); this.off = new V3(); this.offT = 9; this.seen = null; this.turn = 0; this.elbow = new V3();   // (the support hand's way: liveArms)
    mesh.boundingSphere = SPHERE;   // (three would skin every vertex on the CPU for it once per weapon switch; culling is off)
  }
  q(a, out) { return this.left ? out.set(a.x, -a.y, -a.z, a.w) : out.copy(a); }   // mirrored rotation
  // a solved pose (mirrored gun space) in this arm's group space (pos / rx: where the group sits on the gun)
  local(P, pos, rx) {
    const s = this.left ? -1 : 1, p = new V3(P.wp.x * s, P.wp.y, P.wp.z), q = this.q(P.wq, new Q4()), r = new Q4().setFromAxisAngle(X, -rx);
    p.sub(pos).applyQuaternion(r); q.premultiply(r); return { p, q, f: P.q.map(a => this.q(a, new Q4())) };
  }
  // one more hold; elbow: its own (view space). Without a pose (P) it looks like the first hold until it is solved (solveNext)
  addPose(name, P, pos, rx = 0, elbow = null) {
    const first = !this.poses.length; this.name[name] = this.poses.length;
    this.poses.push({ ...(P ? this.local(P, pos, rx) : this.poses[0]), elbow }); this.w.push(first ? 1 : 0); this.n.push(first ? 1 : 0);
    if (first) this.apply();
  }
  // go over to hold k: its weight rises by at most `step` in one frame, whatever the hand was doing, so it turns over on its way
  to(k, step, turn) {
    const w = this.w, n = this.n; let sum = 0, moved = false;
    for (let i = 0; i < n.length; i++) { const d = (i === k ? 1 : 0) - n[i]; if (d) { n[i] += Math.max(-step, Math.min(step, d)); moved = true; } sum += w[i] = n[i] * n[i] * (3 - 2 * n[i]); }
    if (moved) { for (let i = 0; i < w.length; i++) w[i] /= sum; this.apply(false); }
    this.hand.quaternion.rotateTowards(this.goal, turn);
  }
  // hold k by the amount x (two holds), at once
  set(k, x) { this.w[k] = x; this.w[0] = 1 - x; this.apply(); }
  // bones := the weighted mix of the poses (snap: the hand's turn at once, else to() brings it there)
  apply(snap = true) {
    const P = this.poses, w = this.w, h = this.hand; h.position.set(0, 0, 0);
    for (let k = 0; k < P.length; k++) h.position.addScaledVector(P[k].p, w[k]);
    this.mix(this.goal, -1); if (snap) h.quaternion.copy(this.goal); let c = 0; for (let k = 1; k < P.length; k++) c = Math.max(c, w[k] * (1 - w[k]));   // on the way from one hold to the next the fingers close a little
    const y = this.name.way, wy = w[y] || 0, f = wy > 1e-3 && wy < 0.999 ? (1 - Math.pow(1 - wy, 3)) / wy : 1, o = f === 1 ? 1 : (1 - wy * f) / (1 - wy);   // (round the gun the hand closes early and opens late)
    if (f !== 1) for (let k = 0; k < P.length; k++) w[k] *= k === y ? f : o;
    for (let i = 0; i < JOINTS.length; i++) { const q = this.b[JOINTS[i]].quaternion; this.mix(q, i); if (c > 1e-3 && i > 2) q.multiply(_q2.setFromAxisAngle(X, c * 1.5)); }
    if (f !== 1) for (let k = 0; k < P.length; k++) w[k] /= k === y ? f : o;
    h.position.add(this.shift); this.fore.position.copy(h.position);
  }
  mix(out, i) {
    const P = this.poses, w = this.w; let m = 0; for (let k = 1; k < P.length; k++) if (w[k] > w[m]) m = k; const a = i < 0 ? P[m].q : P[m].f[i]; let x = 0, y = 0, z = 0, W = 0;
    for (let k = 0; k < P.length; k++) { if (w[k] === 0) continue; const b = i < 0 ? P[k].q : P[k].f[i], t = a.dot(b) < 0 ? -w[k] : w[k]; x += b.x * t; y += b.y * t; z += b.z * t; W += b.w * t; }
    out.set(x, y, z, W).normalize();
  }
  // the fingers alone x of the way to hold k (the hand and the forearm stay as they are)
  fingers(k, x) { const w = this.w; if (w[k] === x) return; w[k] = x; w[0] = 1 - x; for (let i = 0; i < JOINTS.length; i++) this.mix(this.b[JOINTS[i]].quaternion, i); }
  // in the hand: the middle finger's knuckle, and the way from the little finger's to the index finger's
  knuckles() { const s = this.left ? -1 : 1, p = (f) => { const v = RIG.fingers[f][0].pos.clone(); v.x *= s; return v; }; return { at: p('middle'), k: p('index').sub(p('pinky')).normalize() }; }
  // turn the forearm from the wrist towards `elbow` and the upper arm towards `shoulder` (view space); at most `max` rad off the hand,
  // and (after the first time) at most `step` rad on from where it was
  aim(elbow, shoulder, step, max = 1.25) {
    const [d, z, s, q, r, inv] = this.t, g = this.g, h = this.hand;
    g.updateWorldMatrix(true, false); inv.copy(g.matrixWorld).invert();
    d.copy(elbow);
    d.applyMatrix4(inv).sub(h.position).normalize();
    q.copy(h.quaternion).multiply(this.rest); z.set(0, 0, 1).applyQuaternion(q);   // the straight wrist
    const a = z.angleTo(d); if (a > max) { r.setFromUnitVectors(z, d); d.copy(z).applyQuaternion(q.identity().slerp(r, max / a)); q.copy(h.quaternion).multiply(this.rest); }
    r.setFromUnitVectors(z, d).multiply(q);
    if (this.aimed) this.fore.quaternion.rotateTowards(r, step); else this.fore.quaternion.copy(r);
    this.aimed = true;
    this.reach(shoulder, inv, s);
  }
  reach(shoulder, inv, s) {   // the upper arm (bone space: child of the forearm)
    const f = this.fore, q = this.t[3], z = this.t[1];
    s.copy(shoulder).applyMatrix4(inv).sub(f.position).applyQuaternion(q.copy(f.quaternion).invert()).sub(this.up.position).normalize();
    this.q(RIG.armRest, this.up.quaternion); z.set(0, 0, 1).applyQuaternion(this.up.quaternion);
    this.up.quaternion.premultiply(q.setFromUnitVectors(z, s));
  }
  dispose() { this.skeleton.dispose(); }
}
// makeArm's options (viewmodel.js) + { hold, gun, id, pos, rx }: hold = a key of HOLDS, gun = the gun group being held, pos = where the
// caller puts this arm on it. Returns null without the model (then the procedural hand is built).
export function buildArm(team, o) {
  if (!RIG || !o.gun) return null;
  const arm = new Arm(team, !!o.left), ud = o.gun.userData, pos = o.pos || new V3();
  for (const h of holdsOf(o, ud)) {
    const key = `${o.id}|${h.key}`; let P = cache.get(key);
    if (!P) { P = h.solve(); cache.set(key, P); }
    arm.addPose(h.key, P, pos, o.rx || 0, P.elbow);
  }
  arm.fore.quaternion.copy(arm.hand.quaternion).multiply(arm.rest);
  return arm.g;
}
const LONG = new Set(['rifle', 'sniper', 'shotgun', 'mg', 'smg']), isLong = (id) => LONG.has(WEAPONS[id]?.type);
const mirror = (v, left) => { const p = v.clone(); if (left) p.x = -p.x; return p; };
const MOVING = (ud) => new Set([ud.muzzle, ud.eject].filter(Boolean));
function holdsOf(o, ud) {
  const left = !!o.left, pos = mirror(o.pos || new V3(), left);
  const upright = (rx) => ({ u: new V3(1, 0, 0), a: new V3(0, Math.cos(rx), Math.sin(rx)), v: new V3(0, -Math.sin(rx), Math.cos(rx)) });
  if (o.hold === 'fore') {
    return [{ key: 'fore', solve: () => {
      const X_ = new V3(1, 0, 0), skip = MOVING(ud), up = { o: pos, u: X_, a: new V3(0, 1, 0), v: new V3(0, 0, 1) }, f = { o: pos, u: X_, v: new V3(0, 1, 0), a: new V3(0, 0, 1) };
      // a tube magazine under the hand (Bizon) is what the hand holds; any other magazine is only in the way
      if (ud.mag) { const no = new Set(o.gun.children.filter(c => c !== ud.mag)); if (!measure(o.gun, left, f, -0.02, 0.02, 3, [-0.05, 0.05, -0.06, 0.05], no).polys.every(Boolean)) skip.add(ud.mag); }
      // an upright fore grip: a column under the hand, shorter than a hand is wide, 4 cm or taller
      const n = 14, col = measure(o.gun, left, up, -0.085, 0.01, n, [-0.04, 0.04, -0.05, 0.036], skip).polys, post = (p) => p && p.box[1] - p.box[0] < 0.055 && p.box[1] - p.box[0] > 0.016 && p.box[3] - p.box[2] < 0.068 && Math.abs(p.box[2] + p.box[3]) < 0.06;
      if (ud.forePost) { const [y, z, rx] = ud.forePost, c = new V3(0, y, z), fr = { o: c, ...upright(rx) }; return { ...solve(HOLDS.upright, new Shape(fr, measure(o.gun, left, fr, -0.1, 0.008, 12, [-0.035, 0.035, -0.04, 0.04], skip)), c, new M4().makeBasis(fr.u, fr.a, fr.v)), elbow: ELBOW.gun[1] }; }
      if (ud.sidePost) {   // a handle hanging to one side (Negev): [its upper end], [the way it hangs]
        const c = mirror(new V3(...ud.sidePost[0]), left), a = mirror(new V3(...ud.sidePost[1]), left).normalize().negate(), v = Z.clone().addScaledVector(a, -a.z).normalize(), fr = { o: c, a, v, u: new V3().crossVectors(a, v) };
        return { ...solve({ ...HOLDS.upright, dir: [-0.35, 0.75, -0.55] }, new Shape(fr, measure(o.gun, left, fr, -0.1, 0.008, 12, [-0.03, 0.03, -0.03, 0.03], skip)), c, new M4().makeBasis(fr.u, fr.a, fr.v)), elbow: new V3(-0.35, -0.46, 0.15) };
      }
      const k0 = col.findIndex(post); let k1 = k0; while (k1 >= 0 && k1 < n && post(col[k1])) k1++;
      if (k0 >= 0 && k1 < n && k1 - k0 >= 4 && col[k1]) {
        const z = (k) => (col[k].box[2] + col[k].box[3]) / 2, c = pos.clone().add(new V3(0, -0.085 + 0.01 * k1, z(k1 - 2))), rx = Math.atan2(z(k0) - z(k1 - 1), 0.01 * (k1 - 1 - k0)), fr = { o: c, ...upright(-rx) };
        const cut = measure(o.gun, left, fr, -0.1, 0.008, 12, [-0.035, 0.035, -0.04, 0.04], skip);
        return { ...solve(HOLDS.upright, new Shape(fr, cut), c, new M4().makeBasis(fr.u, fr.a, fr.v)), elbow: ELBOW.gun[1] };   // (behind it: the wrist stays straighter)
      }
      // a deep grip hanging under a wider block (MAG-7 pump): only the grip counts, the thumb lies along its side, not on the block's
      const wide = (p) => p ? p.box[1] - p.box[0] : 0; let H = HOLDS.long, top = 0.05, b = col.findIndex(Boolean); const w0 = b < 0 ? 0 : wide(col[b]), b0 = b; while (b > 0 && b < n && wide(col[b]) < w0 * 1.3) b++;
      if (b > 0 && b < n && w0 < 0.045 && b - b0 >= 4 && wide(col[b]) > w0 * 1.5) { top = -0.085 + 0.01 * b - 0.006; H = { ...H, thumb: { ...H.thumb, to: [w0 / 2, top - 0.012, -0.03] } }; }
      const cut = measure(o.gun, left, f, -0.06, 0.01, 13, [-0.05, 0.05, -0.08, top], skip);
      if (!cut.polys[6]) cut.polys.fill(oval(0.025, 0.025));
      return solve(H, new Shape(f, cut), pos, new M4());
    } }];
  }
  const I = new M4(), X_ = new V3(1, 0, 0), Y_ = new V3(0, 1, 0), Z_ = new V3(0, 0, 1);
  // more finger poses of the same hand (knifemoves.js)
  const more = (home, pre = '') => Object.entries(fingerPoses(o.id) || {}).map(([n, f]) => ({ key: pre + n, solve: () => { const fx = (a) => ({ fixed: a }); return solve({ ...HOLDS.twirl, at: cache.get(`${o.id}|${home}`), f: { index: fx(f.index), middle: fx(f.middle), ring: fx(f.ring), pinky: fx(f.pinky) }, thumb: fx(f.thumb) }, null, new V3(), I); } }));
  if (left && (o.hold === 'grenade' || o.hold === 'knife')) return [{ key: 'relax', solve: () => solve(HOLDS.relax, null, pos, I) }, ...(o.hold === 'grenade' ? more('relax', 'L:') : [])];
  if (o.hold === 'grenade') return [{ key: 'body', solve: () => {
    // the body: the slices almost as wide as the widest; the hand sits round its middle, on a tall one (bottle) lower down
    const f = { o: new V3(), u: X_, v: Z_, a: Y_ }, cut = measure(o.gun, false, f, -0.12, 0.008, 28, [-0.05, 0.05, -0.05, 0.05], MOVING(ud)), deep = (p) => p ? p.box[3] - p.box[2] : 0, most = Math.max(...cut.polys.map(deep)), wide = (p) => deep(p) > most * 0.75;
    const a = cut.polys.findIndex(wide), b = cut.polys.findLastIndex(wide);
    const lo = -0.12 + 0.008 * a, hi = -0.12 + 0.008 * b; f.o.y = Math.min((lo + hi) / 2 + 0.004, lo + 0.055); cut.at0 -= f.o.y;
    return solve({ ...HOLDS.grenade, ...gunView(o.id)?.hold }, new Shape(f, cut), f.o, new M4().makeBasis(X_, Y_, Z_));
  } }, ...more('body')];
  if (o.hold === 'c4') return [{ key: o.hold + (left ? 'L' : 'R'), solve: () => { const f = { o: new V3(0, 0, 0.03), u: X_, v: Y_, a: Z_ }; return solve(HOLDS.c4, new Shape(f, measure(o.gun, left, f, -0.1, 0.02, 10, [-0.095, 0.095, -0.06, 0.05], MOVING(ud))), f.o, I); } }];
  const rx = o.tilt || 0, fr = { o: pos, ...upright(rx) }, basis = new M4().makeBasis(fr.u, fr.a, fr.v);
  const gr = ud.grip;
  const spin = spinFor(o.id)?.two ? [{ key: 'spin', solve: () => solve({ ...HOLDS.hook, thread: new V3(...spinFor(o.id).pivot) }, null, new V3(), I) },
    { key: 'open', solve: () => solve({ ...HOLDS.loose, at: cache.get(`${o.id}|gun${left ? 'L' : 'R'}`) }, null, new V3(), I) }] : !left && spinFor(o.id) && (o.hold === 'gun' || o.hold === 'knife') ? [{ key: 'spin', solve: () => ({ ...solve({ ...HOLDS.spin, thread: o.hold === 'knife' ? ud.pivot : new V3(...spinFor(o.id).pivot) }, null, new V3(), I) }) }] : [];
  return [{ key: o.hold + (left ? 'L' : 'R'), solve: () => {
    let H = HOLDS[o.hold === 'gun' && ud.dual ? 'lone' : o.hold === 'knife' && gunView(o.id)?.moves ? 'blade' : o.hold] || HOLDS.post, cut;
    if (gr) {
      const d = Math.max(gr.w, gr.d) / 2 + 0.008, skip = MOVING(ud), first = o.hold === 'support' && cache.get(`${o.id}|gunR`);
      cut = measure(o.gun, left, fr, -0.06, 0.008, 14, [-0.03, 0.03, -d, d], skip, first ? (pts) => fingersInto(first, fr, -0.06, 0.008, pts) : null);
      // the middle finger sits right under the trigger guard (its lowest point: the front window), the others below it
      if (ud.mag) skip.add(ud.mag);
      const g = measure(o.gun, left, fr, -0.03, 0.004, 19, [-0.012, 0.012, -d - 0.035, -d], skip).polys, low = g.findIndex(Boolean), y = low < 0 ? 0.008 : -0.03 + 0.004 * low - 0.0105;
      const mid = Math.max(-0.006, Math.min(0.022, y)), by = o.hold === 'gun' && gr.hand || [0, 0]; H = { ...H, knuckle: [H.knuckle[0], H.knuckle[1] + mid + by[0], H.knuckle[2] + by[1]] };   // (grip.hand: the shooting hand up and back from there, so that a long tang lies on it, not in it)
      // a grip that is hardly one (the wrist of a stock, raked 50 degrees): the hand does not follow it all the way
      const over = o.hold === 'gun' ? Math.max(0, -rx - 0.42) * 1.2 : 0; if (over) H = { ...H, dir: new V3(...H.dir).applyAxisAngle(X, over).toArray(), idx: new V3(...H.idx).applyAxisAngle(X, over).toArray() };
      if (H.f.index.fixed) {
        // the trigger: what stands in front of the grip at the index finger's height
        const at = (low < 0 ? mid : Math.max(-0.03, Math.min(0.03, y))) + 0.021, f0 = -gr.d / 2, vs = []; measure(o.gun, left, fr, at, 0.004, 2, [-0.009, 0.009, f0 - 0.05, f0 + 0.01], skip, (pts) => { for (const q of pts) for (const p of q) vs.push(p[1]); });
        vs.sort((a, b) => b - a); let v = f0 - 0.026; for (let i = 1; i < vs.length; i++) if (vs[i - 1] - vs[i] > 0.006 && vs[i] < f0 - 0.01 && vs[i] > f0 - 0.042) { v = vs[i]; break; }   // (the first gap: behind the trigger)
        H.f = { ...H.f, index: { ...H.f.index, to: [0.004, at + 0.002, v - 0.014] } };
      }
    } else cut = same(oval(o.r, o.r), -0.05, 0.05, 3);
    // the shooting hand: a little lower where the receiver is in the way of the thumb and the ball of the hand
    if (o.hold === 'gun' && gr) { const solid = new Solid(o.gun, left, pos, MOVING(ud)); const shape = new Shape(fr, cut), at = (y, probe) => solve({ ...H, probe, knuckle: [H.knuckle[0], H.knuckle[1] + y, H.knuckle[2]] }, shape, pos, basis, solid);
      let low = 0; if (WEAPONS[o.id]?.type !== 'pistol') { let best = 1e9; for (const y of [0, -0.007, -0.014, -0.021]) { const c = at(y, true) + (y * 80) ** 2; if (c < best - 0.05) { best = c; low = y; } } }
      return at(low); }
    return solve(H, new Shape(fr, cut), pos, basis);
  } }, ...(o.hold === 'knife' && !left && fingerPoses(o.id) ? [{ key: 'rev', solve: () => { const d = Math.max(gr.w, gr.d) / 2 + 0.008; return solve(HOLDS.rev, new Shape(fr, measure(o.gun, left, fr, -0.06, 0.008, 14, [-0.03, 0.03, -d, d], MOVING(ud))), pos, basis); } }] : []), ...(o.hold === 'knife' && !left ? Object.entries(fingerPoses(o.id) || {}).map(([n, f]) => ({ key: n, solve: () => {   // (knifemoves.js: the hand where the fist has it, only the fingers differ)
    const fx = (a) => ({ fixed: a }); return solve({ ...HOLDS.twirl, at: cache.get(`${o.id}|knifeR`), f: { index: fx(f.index), middle: fx(f.middle), ring: fx(f.ring), pinky: fx(f.pinky) }, thumb: fx(f.thumb) }, null, new V3(), I);
  } })) : []), ...(o.hold === 'knife' && ud.pivot && !fingerPoses(o.id) ? [{ key: 'twirl', solve: () => {
    const p = ud.pivot, T = HOLDS.twirl; return solve({ ...T, at: cache.get(`${o.id}|knifeR`), f: { ...T.f, index: { ...T.f.index, to: [p.x - 0.01, p.y, p.z] } } }, null, new V3(), I);
  } }] : []), ...spin];
}
// the other hand's fingers as part of the held object (pistols: the support hand closes over them); P: that hand's pose, unmirrored
function fingersInto(P, fr, at0, step, pts) {
  const W = new M4().compose(P.wp, P.wq, new V3(1, 1, 1)), c = new V3(), R = 0.0095;
  FINGERS.forEach((f, i) => { if (!i) return; let M = W; RIG.fingers[f].forEach((j, k) => {
    M = M.clone().multiply(new M4().compose(j.pos, P.q[(i + 1) * 3 + k], new V3(1, 1, 1)));
    for (let t = 0; t <= 1; t += 0.25) { c.set(0, 0, -t * j.len).applyMatrix4(M); c.x = -c.x; c.sub(fr.o); const u = c.dot(fr.u), v = c.dot(fr.v), a = c.dot(fr.a);
      pts.forEach((q, n) => { const h = at0 + step * n - a; if (Math.abs(h) >= R) return; const r = Math.sqrt(R * R - h * h); for (let e = 0; e < 8; e++) q.push([u + r * Math.cos(e * Math.PI / 4), v + r * Math.sin(e * Math.PI / 4)]); }); }
  }); });
}
// middle of the outermost bit of a part (its handle): the points within 12 mm of the extreme along `dir` (gun space)
function handleOf(gun, part, dir) {
  fresh(gun); const inv = new M4().copy(gun.matrixWorld).invert(), m = new M4(), v = new V3(), pts = []; let top = -9;
  part.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); const d = v.dot(dir); top = Math.max(top, d); pts.push(v.x, v.y, v.z, d); } });
  const lo = new V3(9, 9, 9), hi = new V3(-9, -9, -9); for (let i = 0; i < pts.length; i += 4) if (pts[i + 3] > top - 0.012) { v.set(pts[i], pts[i + 1], pts[i + 2]); lo.min(v); hi.max(v); }
  return lo.add(hi).multiplyScalar(0.5);
}
// the pad of a finger's last joint in a pose (mirrored gun space)
function padOf(P, f) {
  const M = new M4().compose(P.wp, P.wq, new V3(1, 1, 1)), i = f === 'thumb' ? 0 : FINGERS.indexOf(f) + 1; let q;
  RIG.fingers[f].forEach((j, k) => { M.multiply(new M4().compose(j.pos, P.q[i * 3 + k], new V3(1, 1, 1))); q = j.pads[2]; });
  return new V3(0, q[1], q[0]).applyMatrix4(M);
}
// where thumb and index finger of a pose meet, moved so that it is at `to` (mirrored gun space)
function pinch(P, to) { const mid = padOf(P, 'thumb').add(padOf(P, 'index')).multiplyScalar(0.5); P.wp.add(to).sub(mid); return P; }
// The other holds of this weapon (viewmodel.js setWeapon, once its grab points are known): the support hand on the magazine, the charging
// handle / slide, a machine gun's cover and belt, with a shell, at a revolver's cylinder; the shooting hand on the bolt of a bolt-action rifle
export function armHolds(vm, k) {
  const l = vm.lh?.userData.arm, r = vm.rh?.userData.arm, gun = vm.gun, ud = gun.userData, id = vm.id;
  vm.boltHand = null; vm.armJobs = []; vm.armMoves = null;
  if (!l || k === 'knife' || k === 'grenade' || k === 'c4') return;
  const only = (part) => new Set(gun.children.filter(c => c !== part)), I = new M4(), X_ = new V3(1, 0, 0), Y_ = new V3(0, 1, 0), Z_ = new V3(0, 0, 1);
  const put = (arm, name, at, rx, elbow, solve) => { const key = `${id}|${name}`, P = cache.get(key), i = arm.poses.length; at = at.clone(); arm.addPose(name, P, at, rx, elbow); if (!P) vm.armJobs.push({ name, key, solve, done: (P) => Object.assign(arm.poses[i], arm.local(P, at, rx)) }); };
  const add = (name, at, H, solveIt) => put(l, name, at, 0, H.elbow, () => solveIt(H));
  if (ud.mag) {
    const at = vm.hold(-0.03, new V3()), o = mirror(at, true), d = mirror(vm.magDirV, true).normalize(), rest = only(ud.mag), along = { o, u: X_, v: Y_, a: Z_ };
    add('mag', at, d.y > 0.3 ? HOLDS.magTop : k === 'pistol' ? HOLDS.magUp : HOLDS.mag, (H) => {
      if (d.y > 0.3) return solve(H, new Shape(along, measure(gun, true, along, -0.06, 0.01, 13, [-0.05, 0.05, -0.05, 0.06], rest)), o, I);
      const tube = measure(gun, true, along, -0.06, 0.03, 5, [-0.06, 0.06, -0.08, 0.08], rest);
      if (tube.polys.every(Boolean)) return solve(HOLDS.fore, new Shape(along, measure(gun, true, along, -0.06, 0.01, 13, [-0.05, 0.05, -0.08, 0.06], rest)), o, I);
      const a = d.negate(), v = Z_.clone().addScaledVector(a, -a.z).normalize(), fr = { o, a, v, u: new V3().crossVectors(a, v) };
      return solve(H, new Shape(fr, measure(gun, true, fr, -0.09, 0.01, 16, [-0.06, 0.06, -0.06, 0.06], rest)), o, new M4().makeBasis(fr.u, fr.a, fr.v));
    });
  }
  add('way', new V3(), HOLDS.way, (H) => solve(H, null, new V3(), I));
  if (ud.cover) for (const name of ['cover', 'belt']) add(name, new V3(), HOLDS[name], (H) => solve(H, null, new V3(), I));
  if (ud.crane) {
    add('cyl', new V3(), HOLDS.cyl, (H) => solve(H, new Shape({ o: new V3(), u: X_, v: Y_, a: Z_ }, same(oval(0.021, 0.021), -0.05, 0.05, 3)), new V3(), I));
    add('shell', new V3(), HOLDS.loader, (H) => pinch(solve(H, null, new V3(), I), new V3(0, 0, 0.021)));
  }
  else if (k === 'shotgun' && !ud.mag) add('shell', new V3(), HOLDS.shell, (H) => pinch(solve(H, null, new V3(), I), new V3()));
  const ds = vm.drawStyle, G = vm.dGrab.clone(), bolt = ud.bolt;
  if (ds === 'slide') add('rack', G, HOLDS.slide, (H) => { const o = mirror(G, true), f = { o, u: X_, v: Y_, a: Z_ }, skip = MOVING(ud); if (ud.mag) skip.add(ud.mag); return solve(H, new Shape(f, measure(gun, true, f, -0.06, 0.01, 10, [-0.04, 0.04, -0.06, 0.03], skip)), o, I); });
  else if (bolt && (k === 'mg' || ['side', 'top', 'rear', 'hk', 'knob'].includes(ds))) {
    const right = bolt.userData.home.x > 0.01, top = ds === 'top' || ds === 'rear';
    add('rack', G, ds === 'rear' ? HOLDS.hookRear : top ? HOLDS.hookTop : right ? HOLDS.hookFar : HOLDS.hookNear, (H) => {
      const h = mirror(handleOf(gun, bolt, ds === 'rear' ? Z_ : top ? Y_ : right ? X_ : X_.clone().negate()), true); if (top || !right) return solve(H, null, h, I);
      const f = { o: h, u: X_, v: Y_, a: Z_ }, skip = MOVING(ud); skip.add(bolt); if (ud.mag) skip.add(ud.mag);   // the palm rests on the receiver (or a scope over it)
      return solve({ ...H, ride: [0, vm.dTravel] }, new Shape(f, measure(gun, true, f, -0.08, 0.02, 9, [-0.05, 0.08, -0.06, 0.06], skip)), h, I, new Solid(gun, true, h, skip));
    });
  } else if (bolt && ds === 'bolt' && r) {
    const h = handleOf(gun, bolt, X_);
    vm.boltHand = { h: h.clone().sub(bolt.userData.home), at: h, now: new V3(), k: r.poses.length, w: 0 };
    put(r, 'bolt', vm.rh.position, vm.rh.rotation.x, null, () => pinch(solve(HOLDS.bolt, null, h, I), h));
  }
  vm.armMoves = movesOf(vm, k);
  if (vm.armJobs.length) { const rest = vm.armRest = [], note = (o) => { if (o.isBone) return; rest.push([o, o.position.clone(), o.quaternion.clone()]); o.children.forEach(note); }; gun.children.forEach(note); }
}
// A weapon's first switch only solves how it is held; its other holds follow one per frame, before the hand needs them (`now`: the hold it
// needs in this frame). The gun is measured as it was then: magazine, bolt and cover at home. false: nothing left to solve
function solveNext(vm, now) {
  const J = vm.armJobs; if (!J.length) return false;
  const j = J.splice(Math.max(0, J.findIndex(q => q.name === now)), 1)[0]; let P = cache.get(j.key);
  if (!P) {
    const swap = () => { for (const r of vm.armRest) { _p.copy(r[0].position); r[0].position.copy(r[1]); r[1].copy(_p); _q2.copy(r[0].quaternion); r[0].quaternion.copy(r[2]); r[2].copy(_q2); } };
    swap(); vm.gun.updateMatrixWorld(true); cache.set(j.key, P = j.solve()); swap(); vm.gun.updateMatrixWorld(true);
  }
  j.done(P); if (!J.length) vm.armRest = null;
  return true;
}
// Where the elbows and shoulders are (view space: camera at the origin, x right, y up, -z ahead): [right, left] per kind of weapon; a hold
// may have its own (HOLDS.x.elbow)
export const ELBOW = {
  gun: [new V3(0.27, -0.42, 0.12), new V3(-0.13, -0.46, 0.0)],
  long: [new V3(0.27, -0.3, 0.15), new V3(-0.42, -0.42, -0.08)],   // (right: behind the grip and only a little lower, under the stock: from further down the wrist was bent up to 57 degrees sideways, on the Nova 71)
  pistol: [new V3(0.27, -0.24, 0.15), new V3(-0.28, -0.32, 0.12)],   // (both forearms almost level behind the gun, a triangle: from lower down either wrist was bent 57 degrees)
  dual: [new V3(0.27, -0.24, 0.15), new V3(-0.27, -0.24, 0.15)],   // a pistol in each hand
  knife: [new V3(0.3, -0.4, 0.1), new V3(-0.2, -0.5, 0.1)],
};
const WRIST = 0.61;   // the most the shooting wrist bends on a gun with a stock, and the other one on a pistol (35 deg; at rest at most 32 of them sideways): past it the forearm follows the hand, in every animation
const SHOULDER = [new V3(0.24, -0.34, 0.4), new V3(-0.24, -0.34, 0.4)];
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// The support hand's way through the reload (E: empty, T: rounds were left, the action is pulled back by hand) and the draw (D): [move, the hold it goes to] in the order of the
// timelines (RELOAD_TPL in shared/reload.js, DRAW_TPL in models.js: _x starts move x, x ends it); it starts on the fore-end
function movesOf(vm, kind) {
  const ud = vm.gun.userData, rel = vm.R.rel, home = ['e', 'fore']; let E, T;
  if (kind === 'mg') E = T = [['c0', 'cover'], ['out0', 'mag'], ['belt', 'belt'], ['s0', 'cover'], ['b0', 'rack'], home];
  else if (ud.crane) E = T = [['l', 'cyl'], ['p', 'shell'], ['c1', 'cyl'], home];
  else if (kind === 'shotgun' && !ud.mag) E = T = [['a', 'shell'], ['b0', ud.pump ? 'fore' : 'rack'], home];
  else {
    const b0 = rel === 'rack' || rel === 'hk' ? [['b0', 'rack']] : rel === 'pump' || rel === 'bolt' ? [['b0', 'fore']] : [];
    E = T = [...(rel === 'hk' && ud.bolt ? [['l0', 'rack']] : []), ['g', 'mag'], ...b0, home];
  }
  const up = vm.racks && !vm.spun || vm.drawStyle === 'hk';   // (these come up with the hand on the handle)
  return { E, T, up: up ? 'rack' : 'fore', D: up ? [home] : vm.DT._b0 !== undefined && !vm.boltHand ? [['b0', 'rack'], home] : [] };
}
// The hold it is in or on its way to. From one side of the gun to the other it goes round it: half closed, out on the near side ('way')
export const WAY = { lead: 0.05, till: 0.45, rate: 14, turn: 22, up: 0.03, down: 0.02 };
const OVER = { rack: 1, cover: 1, belt: 1 }, onTop = (vm, h) => !!OVER[h] || h === 'mag' && vm.magDirV.y > 0.3;
function holdNow(vm) {
  const k = vm.rk, S = vm.armMoves; let L, T, u; if (!S) return 'fore';   // (no support hand that moves: a pair of pistols, a knife ...)
  if (k >= 0) { L = vm.rkEmpty ? S.E : S.T; T = vm.TE; u = k; }
  else if (vm.dk < 1 && vm.drawLive && vm.DS.lhOn) { L = S.D; T = vm.DT; u = vm.dk; } else return 'fore';
  const soon = WAY.lead * (k >= 0 ? vm.sec : 1 / vm.drawDur); let at = k >= 0 ? 'fore' : S.up;
  for (const [x, to] of L) {
    const a = T['_' + x], d = T[x] - a, round = onTop(vm, at) !== onTop(vm, to);
    if (u < (round ? a - soon : a + d * 0.25)) break;
    if (round && u < a + d * WAY.till) return 'way';
    at = to;
  }
  return at;
}
// once a frame, after the view model has moved everything (viewmodel.js update)
export function liveArms(vm, kind, dt) {
  if (!RIG) return;
  const E = ELBOW[vm.dual ? 'dual' : isLong(vm.id) ? 'long' : kind] || ELBOW.gun, r = vm.rh?.userData.arm, l = (vm.lh || vm.lh2)?.userData.arm, k = vm.rk, ud = vm.gun?.userData;
  const tk = vm.tw?.w || 0, tg = vm.tw?.g || 0;   // the finger spin (twirl.js): tk = in its moves, tg = the right hand open for it
  if (r && !vm.tws && !vm.km && r.name.spin !== undefined && (tg || r.w[r.name.spin])) r.set(r.name.spin, tg);
  let el = E[1]; const at = tk && vm.tw.l > 0.25 ? 'way' : tk && vm.tw.m > 0.25 && k < 0 ? 'mag' : holdNow(vm);   // (off the gun in an inspect: no fingers round thin air)
  if (vm.armJobs.length && (vm.armJobs.late || vm.armJobs.some(j => j.name === at))) solveNext(vm, at); vm.armJobs.late = true;   // (not in the frame of the switch itself)
  if (l && vm.lh && l.poses.length > 1 && !vm.km) {
    const g = vm.lh, raw = l.t[0], B = vm.boltHand, now = l.name[at] ?? 0;
    // where the view model wants the hand
    if (k >= 0 && vm.P.lh) raw.copy(vm.P.lh); else { raw.copy(vm.foreHome); if (ud.pump) raw.z += ud.pump.position.z - ud.pump.userData.home.z; }
    if (k < 0 && vm.drawLive && vm.DS.lhOn) raw.copy(vm.DS.lh);
    if (B) boltHand(vm, B, r, raw, dt);
    { const w = l.w, y = w[l.name.way]; if (y > 0) { let up = 0; for (const n in l.name) if (n !== 'way') up += (onTop(vm, n) ? WAY.up : -WAY.down) * w[l.name[n]]; raw.x *= 1 - y; raw.y += 4 * y * up; } }   // round the gun: up off what is on top of it, down off the fore-end, then beside it
    if (k >= 0 && ud.mag) {   // the fresh magazine comes up in the hand
      const T = vm.TE, mg = kind === 'mg', a = mg ? (T._new0 + T.new0) / 2 : T._n, b = mg ? T.new0 : T.n;
      if (k > a && k < b) {
        if (kind === 'pistol') { const h = vm.hold(-0.03, _v), v = _p.copy(raw).sub(h), s = v.dot(vm.magDirV); raw.addScaledVector(v.addScaledVector(vm.magDirV, -s), ease(0.12, 0.2, s) - 1); }   // in line with the grip before its top reaches it
        ud.mag.visible = true; ud.mag.position.copy(raw).sub(vm.magHand); if (!mg) ud.mag.position.addScaledVector(vm.magDirV, 0.03); }
    }
    // something cut in (a reload, a shot, a switch; a reload that jumped): the hand goes on from where it was, its way there fades out
    const was = l.seen, cut = was && ((k >= 0) !== (was.k >= 0) || k < was.k || k - was.k > dt * vm.sec * 1.5 + 0.02 || vm.dk - was.dk > dt / vm.drawDur * 1.5 + 0.02);
    const fade = (t) => (1 + t * 20) * Math.exp(-t * 20);
    if (cut) { l.off.multiplyScalar(fade(l.offT)).add(l.raw).sub(raw); l.offT = 0; } else l.offT += dt;
    (l.seen ||= { k: 0, dk: 0 }).k = k; l.seen.dk = vm.dk; l.raw.copy(raw);
    g.position.copy(raw); if (l.offT < 0.6) g.position.addScaledVector(l.off, fade(l.offT));
    // a magazine that rocks in (a machine gun's cover) takes the hand along
    const N = l.name, turn = ud.cover ? ud.cover.rotation.x * l.w[N.cover] : ud.mag && N.mag !== undefined ? ud.mag.rotation.x * l.w[N.mag] : 0, m = dt * (ud.cover && k >= 0 ? 16 : 9);
    l.turn += Math.max(-m, Math.min(m, turn - l.turn)); g.rotation.x = l.turn;
    if (l.turn && !ud.cover) g.position.sub(ud.mag.position).applyAxisAngle(X, l.turn).add(ud.mag.position);
    { const y = l.name.way, r = now === y || l.w[y] > 0; if (now && k < 0 && vm.drawLive && vm.drawT < 0.3) { l.n.fill(0); l.to(now, 1, 9); } l.to(now, dt * (r ? WAY.rate : 9), dt * (r ? WAY.turn : 20)); }
    if (vm.tw?.m && ud.mag) g.position.lerp(vm.hold(-0.03, _v), vm.tw.m);
    if (vm.tw?.l) g.position.lerp(vm.tw.away, vm.tw.l);   // (a finger spin: out of view)
    if (vm.tw?.a && !vm.dual) { g.position.sub(vm.gun.position).applyAxisAngle(X, -vm.tw.a); g.rotation.x = l.turn - vm.tw.a; }   // (the pistol turns, the hand does not)
    el = l.elbow.set(0, 0, 0); for (let i = 0; i < l.w.length; i++) el.addScaledVector(l.poses[i].elbow || E[1], l.w[i]);
  }
  if (r && ud?.blade && r.name.twirl && !tg && !vm.km) {   // the knife out of the fist: the fingers open for it and close on it again
    const b = ud.blade.rotation, a = Math.abs(b.x - Math.round(b.x / (2 * Math.PI)) * 2 * Math.PI); r.fingers(r.name.twirl, Math.max(ease(0.1, 0.7, a), ease(0.15, 0.8, Math.abs(Math.sin(b.z)))));
  }
  if (vm.tws?.some(o => o.on)) {   // a pair of pistols on the fingers: either forearm goes on from its hand
    [r, l].forEach((a, i) => { const o = vm.tws[i], g = i ? vm.lh2 : vm.rh; if (!a) return; g.updateWorldMatrix(true, false); a.aim(o.elbow ? g.localToWorld(_v2.copy(a.hand.position)).addScaledVector(o.elbow, 0.3).lerp(E[i], 1 - o.w) : E[i], SHOULDER[i], dt * 18, WRIST); });
    return;
  }
  if (r) {
    if (tk) vm.rh.updateWorldMatrix(true, false);
    const far = tk && vm.tw.elbow ? vm.rh.localToWorld(_v2.copy(r.hand.position)).addScaledVector(vm.tw.elbow, 0.3) : null;   // the elbow of a finger spin
    if (tk && vm.spun && vm.drawLive) r.aimed = false;   // (a draw round the finger is too quick for a forearm that follows late)
    if (vm.km) { vm.rh.updateWorldMatrix(true, false); r.aimed = false; r.aim(vm.rh.localToWorld(_v.copy(r.hand.position)).addScaledVector(vm.km.e, 0.25), SHOULDER[0], 0, 0.61); }   // (knifemoves.js: keyed with the hand)
    else if (kind !== 'knife') r.aim(far ? far.lerp(E[0], 1 - tk) : E[0], SHOULDER[0], dt * 18, isLong(vm.id) || tk || vm.dual || k >= 0 && ud?.crane ? WRIST : undefined);
    else if (vm.ks) {   // the way the forearm goes is part of the pose, in gun space (no lag: a slash is over in a tenth of a second)
      const a = _p.copy(vm.ks.cur.a);
      vm.rh.updateWorldMatrix(true, false); a.transformDirection(vm.gun.matrixWorld); if (tk) a.lerp(vm.tw.elbow, tk).normalize();
      r.aimed = false; r.aim(vm.rh.localToWorld(_v.copy(r.hand.position)).addScaledVector(a, 0.2), SHOULDER[0], 0, 0.61);   // (0.61: a wrist's limit, 35 deg)
    }
  }
  if (l && l.g.visible && vm.km?.L) { vm.lh.updateWorldMatrix(true, false); l.aimed = false; l.aim(vm.lh.localToWorld(_v.copy(l.hand.position)).addScaledVector(vm.km.L.e, 0.25), SHOULDER[1], 0, 0.61); }
  else if (l && l.g.visible) l.aim(el, SHOULDER[1], dt * 18, kind === 'pistol' ? WRIST : (k >= 0 || vm.drawLive) && !vm.dual ? k >= 0 && vm.magDirV.y > 0.3 || vm.rackHigh && !(k <= vm.TE._b0 && k >= 0) ? 0.95 : 0.7 : vm.inspT >= 0 && !vm.dual ? 0.6 : undefined);   // (0.7: 40 deg, with a magazine in it too; more over a magazine on top, or the arm fills the screen)
}
// bolt action: the shooting hand works it (after a shot, on the draw, at the end of a reload), the support hand (p) stays on
function boltHand(vm, B, r, p, dt) {
  const k = vm.rk, s = vm.shotT, T = vm.TE, D = vm.DT, b = vm.gun.userData.bolt; let w = 0;
  if (k >= 0) { if (vm.R.rel === 'bolt' && k >= T._b0) { w = ease(T._b0, T.b0, k) * (1 - ease(T._e, T.e, k)); vm.hold(-0.03, p).lerp(vm.foreHome, ease(T._b0, T.b0, k)); } }
  else { p.copy(vm.foreHome); if (vm.dk < 1) w = ease(D._b0, D.b0, vm.dk) * (1 - ease(D._e, D.e, vm.dk)); }
  if (vm.shotStamp && s < 1.2) w = Math.max(w, ease(0.1, 0.27, s) * (1 - ease(0.88, 1.08, s)));   // (a reload may start before the bolt is home: this hand still closes it)
  B.w += Math.max(-dt * 9, Math.min(dt * 9, w - B.w));
  if (B.w > 0 || r.w[B.k] > 0) { const to = r.t[0].copy(B.h).applyAxisAngle(Z, b.rotation.z).add(b.position).sub(B.at), d = to.distanceTo(B.now), m = dt * 2.8; B.now.lerp(to, d > m ? m / d : 1); r.shift.copy(B.now).multiplyScalar(B.w); r.set(B.k, B.w); }
}
// a hidden arm of each side and team until the first weapon is taken: the loading screen's warm-up draw (game.js warmDraw) then compiles
// their shader and uploads their textures, not the first frame of play
export function warmArms(vm) {
  if (!RIG) return;
  const g = vm.armWarm = new THREE.Group(); g.visible = false;
  g.add(new Arm('T', false).g, new Arm('CT', true).g); vm.scene.add(g);
}
// Solving a weapon's poses costs a few ms the first time it is taken: done ahead for all of them, from the menu on, by a view model of its
// own that is never drawn, in slots of the game's idle queue (idlewarm.js: never forced in live play), after the gun models themselves
// (main.js, game.js warmUp; a gun without its model yet comes in a later round). One slot: about a weapon, several while the loading screen
// is up, in live play one hold only. In a browser that only interprets JavaScript a weapon takes 150 to 200 ms: nothing is done during a match
async function solveAhead() {
  const [{ ViewModel }, { hasGunTemplate }] = await Promise.all([import('./viewmodel.js'), import('./models.js')]), game = () => globalThis.__game?.running ? globalThis.__game : null, live = () => game()?.snap?.phase === 'live';
  const most = () => game()?.frameN && interpreted() ? -1 : live() ? 0 : game() && !game().frameN ? 100 : 8;   // (ms per slot)
  let vm = null, ids = [...new Set(['glock', 'usp', 'p2000', 'knife', 'c4', 'ak47', 'm4a4', 'm4a1s', 'awp', 'deagle', ...Object.keys(WEAPONS), ...KNIFE_MODELS])], waited = 0;
  const work = () => {   // the next hold, or the next weapon with the way it is held; false: done
    try {
      if (vm?.armJobs?.length) return solveNext(vm);
      const id = ids.find(q => waited > 30 || hasGunTemplate(q, true)); if (!id) return false;
      ids.splice(ids.indexOf(id), 1); vm ||= new ViewModel(null); vm.setWeapon(id, 'T', true);
    } catch (e) { console.warn('arms', e); vm = null; }
    return true;
  };
  const round = () => {
    let more = true; const at = most(); if (at < 0) { setTimeout(round, 1000); return; }   // (a new round when that changes: the queue goes by the average of its steps so far)
    runIdleWarm({
      queue: Array((ids.length + 1) * 9).fill(0),
      build: () => { const t = performance.now(); do more = work(); while (more && performance.now() - t < at); if (!more) wait(); return true; },
      isLive: live, frameNo: () => game()?.frameN || 0, alive: () => { if (more && most() !== at) { more = false; setTimeout(round); } return more; },
    });
  };
  const wait = () => { if (!ids.length) { vm = null; return; } if (++waited > 30 || ids.some(q => hasGunTemplate(q, true))) round(); else setTimeout(wait, 300); };
  wait();
}
if (RIG) setTimeout(() => solveAhead().catch(e => console.warn('arms', e)), 1000);
// free what belongs to one build of the arms (the bone textures; meshes and materials are shared)
export function dropArms(vm) {
  const free = (o) => o.userData.arm?.dispose();
  vm.holder.traverse(free); if (vm.armWarm) { vm.armWarm.traverse(free); vm.armWarm.removeFromParent(); vm.armWarm = null; }
}
// frees the GPU memory of the shared arms (viewmodel.js dispose, before its renderer goes): each match has a renderer of its own, and a
// renderer does not free the textures it uploaded
export function freeArms(vm) {
  dropArms(vm); if (!RIG) return;
  for (const g of RIG.geo) g.dispose();
  for (const m of [RIG.mats.T, RIG.mats.CT]) { for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) t?.dispose(); m.dispose(); }
}
export const armCache = cache;   // (development: clear it to solve the poses again)
