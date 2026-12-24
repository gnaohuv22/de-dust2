// Shared geometry kit for the per-gun modules (guns/<id>.js). Ported from the user's three.js gun templates
// (ref/OneDrive_1_11-6-2026/geometry.js: box / cylinder / profile / tube / ellipsoid / material / grain) and adapted to
// this game: metres, -Z forward, origin at the grip, our `mat` / `pbr` materials, and a cheap low-poly path for the
// third-person (hq = false) model. See GUN_STYLE.md for the full guide.
//
//   const K = makeKit(g, { hq });                         // metric: 1 unit = 1 m (new guns)
//   const K = makeKit(g, { hq, k: 0.225, origin: [...] }); // template units: k metres per unit, `origin` (template
//                                                          //   coordinates) becomes the gun's local (0, 0, 0)
//   K.box(surface, w, h, d, x, y, z, radius)          rounded box (radius > 0: bevelled edges, first person only)
//   K.cylinder(surface, rTop, rBottom, length, x, y, z, axis = 'z', sides)   rTop is the REAR (+Z) end for axis 'z'
//   K.profile(surface, [[z, y], ...], width, x, bevel, holes)   side profile (polygon in the z / y plane) extruded across X
//   K.tube(surface, [[x, y, z], ...], radius)          Catmull-Rom tube (cables, bolt handles)
//   K.rod(surface, [[x, y, z], ...], radius)           tube in first person, ONE cached box in the cheap model (use this, not tube)
//   K.ellipsoid(surface, [x, y, z], [sx, sy, sz])      scaled sphere (bolt knobs)
//   K.torus(surface, R, r, x, y, z)                    ring (knife ring, sights)
//   K.group(x, y, z, { abs })                          sub-kit whose parent is a new Group at (x, y, z): an animated part
//   K.fine(fn)                                         run fn(K) for the first-person model only (rivets, serrations)
// No DOM is needed at import time (the textures are built lazily and are optional), so the node harness can load it.
import * as THREE from 'three';
import { mat, pbr } from './materials.js';

// ---- palette: one call gives the same named surfaces for both quality levels
export function palette(hq) {
  const M = (color, surf = 'polymer') => hq ? pbr(color, surf) : mat(color);
  return {
    M, hq,
    steel: M('#9aa0a6', 'steel'), graphite: M('#26282c', 'paint'), edge: M('#4a4e55', 'metal'), rubber: M('#18191b', 'rubber'),
    inset: M('#111214', 'metal'), brass: M('#c9a24a', 'brass'), black: M('#1d1e21', 'metal'), dgray: M('#34363b', 'metal'),
    // transparent / glowing lens: first person only needs the glass look, the cheap model uses a flat colour
    lens(color = '#205c5a', emissive = '#0d2828') {
      if (!hq) return mat(color);
      const key = 'lens' + color + emissive;
      if (!LENS.has(key)) LENS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.62, emissive, emissiveIntensity: 0.68 }));
      return LENS.get(key);
    },
  };
}
const LENS = new Map();

// ---- procedural grain texture of the template (a 128 px noise tile), optional: null without a DOM
let grainTex;
export function grain() {
  if (grainTex !== undefined) return grainTex;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(128, 128);
    let seed = 19;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const tone = 123 + (seed >>> 26);
      pixels.data.set([tone, tone, tone, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
    grainTex = new THREE.CanvasTexture(canvas);
    grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
    grainTex.repeat.set(2, 2);
  } catch { grainTex = null; }
  return grainTex;
}
// template `material()`: a plain standard material (first person only; the cheap model uses `mat`)
export function material(color, roughness = 0.7, metalness = 0, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...options });
}

// ---- rounded box (replaces three/addons RoundedBoxGeometry, which is not vendored): the unit box is cut into
// 2 * seg + 1 cells per side, then every vertex is pushed out to a sphere of radius r around the inner box.
// seg = 1: 108 triangles (a single diagonal bevel at each edge and corner), smooth normals
export function roundedBoxGeometry(w, h, d, r, seg = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1, geo = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const pos = geo.attributes.position, nor = geo.attributes.normal, half = 0.5 / n;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    let qx = px - Math.sign(px) * half, qy = py - Math.sign(py) * half, qz = pz - Math.sign(pz) * half;
    const l = Math.hypot(qx, qy, qz) || 1;
    qx /= l; qy /= l; qz /= l;
    pos.setXYZ(i, Math.sign(px) * hx + qx * r, Math.sign(py) * hy + qy * r, Math.sign(pz) * hz + qz * r);
    nor.setXYZ(i, qx, qy, qz);
  }
  return geo;
}

// metric box-projected UVs (1 unit = 1 m, U along the gun where possible): the detail normal maps and the wood grain
// of the pbr materials keep one scale on every part (same projection models.js uses for its own parts)
export function boxUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (az >= ax && az >= ay) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getY(i); }
    else if (ax >= ay) { uv[i * 2] = p.getZ(i); uv[i * 2 + 1] = p.getY(i); }
    else { uv[i * 2] = p.getZ(i); uv[i * 2 + 1] = p.getX(i); }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// cheap-model geometries are shared by every instance (bots, dropped guns); first-person ones are merged once
// per build (mergeStatic) so caching them would only hold memory
const GEO = new Map();
const MIN_ROUND = 0.0012;   // m: bevels thinner than this are not worth 108 triangles
const f5 = (v) => v.toFixed(5);

class Kit {
  constructor(parent, hq, k, org) { this.parent = parent; this.hq = hq; this.k = k; this.org = org; }
  geo(key, make) {
    if (this.hq) return make();
    let g = GEO.get(key);
    if (!g) { g = make(); GEO.set(key, g); }
    return g;
  }
  // template / local coordinates -> metres in the parent's frame
  p(x, y, z) { const o = this.org, k = this.k; return [(x - o[0]) * k, (y - o[1]) * k, (z - o[2]) * k]; }
  vec(x, y, z) { return new THREE.Vector3(...this.p(x, y, z)); }
  pt(x, y, z) { return this.p(x, y, z); }
  len(v) { return v * this.k; }
  // run a block only for the detailed model
  fine(fn) { if (this.hq) fn(this); return this; }
  add(m, x, y, z) { m.position.set(x, y, z); m.castShadow = !this.hq; this.parent.add(m); return m; }
  mesh(geometry, surface, x = 0, y = 0, z = 0) { return this.add(new THREE.Mesh(geometry, surface), ...this.p(x, y, z)); }

  box(surface, w, h, d, x, y, z, radius = 0) {
    const k = this.k, W = w * k, H = h * k, D = d * k;
    let R = Math.min(radius * k, Math.min(W, H, D) * 0.45);
    const round = this.hq && R >= MIN_ROUND;
    const geo = this.geo(`b${f5(W)},${f5(H)},${f5(D)},${round ? f5(R) : 0}`, () => boxUV(round ? roundedBoxGeometry(W, H, D, R, 1) : new THREE.BoxGeometry(W, H, D)));
    return this.mesh(geo, surface, x, y, z);
  }
  cylinder(surface, a, b, length, x, y, z, axis = 'z', sides = 24) {
    const k = this.k, rmax = Math.max(a, b) * k;
    const n = this.hq ? Math.min(sides, Math.max(10, Math.ceil(rmax * 1000))) : (rmax > 0.02 ? 8 : 6);
    const geo = this.geo(`c${f5(a * k)},${f5(b * k)},${f5(length * k)},${n}`, () => new THREE.CylinderGeometry(a * k, b * k, length * k, n));
    const o = this.mesh(geo, surface, x, y, z);
    if (axis === 'z') o.rotation.x = Math.PI / 2;
    if (axis === 'x') o.rotation.z = Math.PI / 2;
    return o;
  }
  // side profile: points are [z, y] in this kit's frame, extruded `width` across X and centred on x. opts.uv = 'native'
  // keeps the extrusion's own UVs (template units; for gradient / decal textures) instead of the metric box projection;
  // opts.exact: the bevel is cut out of the outline instead of added round it (big soft edges on a measured shape)
  profile(surface, points, width, x = 0, bevel = 0.008, holes = [], opts = {}) {
    const k = this.k, bv = this.hq ? Math.min(bevel, width * 0.3) : 0;
    const segs = this.hq && bv * k >= 0.0016 ? opts.exact && bv * k >= 0.004 ? 4 : 2 : 1;
    const key = `p${width},${bv},${segs},${opts.uv || ''}${opts.exact ? 'x' : ''},${k}:${points.join(';')}|${holes.map(h => h.join(';')).join('/')}`;
    const geo = this.geo(key, () => {
      const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
      shape.holes = holes.map(hole => new THREE.Path(hole.map(([z, y]) => new THREE.Vector2(z, y))));
      const depth = width - 2 * bv;
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: opts.exact ? -bv : 0, bevelSegments: segs, steps: 1, curveSegments: 1 });
      g.translate(0, 0, -depth / 2);
      g.rotateY(-Math.PI / 2);   // shape x -> +Z, shape y -> +Y, depth -> X
      g.scale(k, k, k);
      return opts.uv === 'native' ? g : boxUV(g);
    });
    const o = this.org;
    return this.add(new THREE.Mesh(geo, surface), (x - o[0]) * k, -o[1] * k, -o[2] * k);
  }
  tube(surface, points, radius) {
    const curve = new THREE.CatmullRomCurve3(points.map(q => this.vec(...q)));
    const geo = new THREE.TubeGeometry(curve, this.hq ? 16 : 6, radius * this.k, this.hq ? 8 : 5);
    return this.add(new THREE.Mesh(geo, surface), 0, 0, 0);   // (built per call: it follows its own curve)
  }
  // bent rod (stock rods, bolt handles): a Catmull-Rom tube in first person; the cheap model gets one cached box from the
  // first to the last point (a tube is built per call and nothing frees third-person guns, so it must not be used there)
  rod(surface, points, radius) {
    if (this.hq) return this.tube(surface, points, radius);
    const a = new THREE.Vector3(...points[0]), b = new THREE.Vector3(...points[points.length - 1]), d = b.clone().sub(a);
    const m = this.box(surface, radius * 2, radius * 2, d.length() + radius, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
    return m;
  }
  ellipsoid(surface, center, scale) {
    const geo = this.geo(this.hq ? 'sphH' : 'sphL', () => new THREE.SphereGeometry(1, this.hq ? 18 : 8, this.hq ? 12 : 6));
    const o = this.mesh(geo, surface, ...center);
    o.scale.set(scale[0] * this.k, scale[1] * this.k, scale[2] * this.k);
    return o;
  }
  torus(surface, R, r, x, y, z, radial = 12, tubular = 36) {
    const k = this.k, rad = this.hq ? radial : 5, tub = this.hq ? tubular : 10;
    const geo = this.geo(`t${f5(R * k)},${f5(r * k)},${rad},${tub}`, () => new THREE.TorusGeometry(R * k, r * k, rad, tub));
    return this.mesh(geo, surface, x, y, z);
  }
  // an animated part. abs = false: children use coordinates relative to the group (template mags);
  // abs = true: children keep this kit's coordinates (template carriers); either way the group sits at (x, y, z)
  group(x = 0, y = 0, z = 0, { abs = false } = {}) {
    const grp = new THREE.Group();
    grp.position.set(...this.p(x, y, z));
    this.parent.add(grp);
    const kit = new Kit(grp, this.hq, this.k, abs ? [x, y, z] : [0, 0, 0]);
    kit.obj = grp;
    return kit;
  }
}

export function makeKit(parent, { hq = false, k = 1, origin = [0, 0, 0] } = {}) {
  const kit = new Kit(parent, hq, k, origin);
  kit.obj = parent;
  return kit;
}
