// Procedural low-poly models: weapons (first & third person), grenades, characters, C4.
import * as THREE from 'three';
import { WEAPONS } from '../shared/weapons.js';

// cheap Lambert (`mat`) and PBR (`pbr`) materials live in guns/materials.js (shared with the per-gun modules)
import { mat, pbr } from './guns/materials.js';
import { GUN_MODULES } from './guns/index.js';
import { BODY, CROUCH_BODY, MOVE, RIG, STAND_HIP, BULK, kneeBend, hipBack, armJoints } from '../shared/body.js';
export { mat, pbr };

// shared geometries: every gun / player model is built from the same few hundred boxes & cylinders
const geoCache = new Map();
function cachedGeo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
// metric box-projected UVs (1 unit = 1 m) with U running along the gun (Z) wherever possible, so wood
// grain and brushing follow the length of every part and the detail textures keep one scale
function boxUV(geo) {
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
// box with chamfered edges (view model): the bevels catch the light like machined / moulded edges
function chamferBox(w, h, d) {
  const b = Math.min(0.0022, Math.min(w, h, d) * 0.2);
  if (b < 0.0005) return new THREE.BoxGeometry(w, h, d);
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 });
  geo.translate(0, 0, -(d - 2 * b) / 2);
  return boxUV(geo);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, parent, bevel = false) {
  const m = new THREE.Mesh(cachedGeo(`b${w},${h},${d}${bevel ? 'v' : ''}`, () => {
    const geo = bevel ? chamferBox(w, h, d) : new THREE.BoxGeometry(w, h, d);
    geo.userData.dims = [w, h, d];
    return geo;
  }), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
// side profile (polygon in the gun's z / y plane, [[z, y], ...]) extruded to thickness t across X
function profile(pts, t, color, x, y, z, parent, bevel = 0.0015) {
  const key = 'p' + t + ':' + bevel + ':' + pts.join(';');
  const m = new THREE.Mesh(cachedGeo(key, () => {
    const s = new THREE.Shape();
    pts.forEach(([u, v], i) => i ? s.lineTo(u, v) : s.moveTo(u, v));
    s.closePath();
    const bv = Math.min(bevel, t * 0.3);
    const geo = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bv, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelSegments: 1, curveSegments: 1 });
    geo.translate(0, 0, -(t - 2 * bv) / 2);
    geo.rotateY(-Math.PI / 2);   // shape x -> +Z, shape y -> +Y, depth -> X
    return boxUV(geo);
  }), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// view model: merge the static parts of a gun into one mesh per material (animated parts live in
// sub-groups and are left alone); cuts a 60-120 part gun down to a handful of draw calls
export function mergeStatic(g) {
  const groups = new Map(), drop = [];
  for (const m of g.children) {
    if (!m.isMesh || m.material.transparent || m.renderOrder) continue;
    m.updateMatrix();
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(geo); drop.push(m);
  }
  for (const m of drop) g.remove(m);
  for (const [material, geos] of groups) {
    let n = 0;
    for (const q of geos) n += q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const q of geos) {
      pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); uv.set(q.attributes.uv.array, o * 2);
      o += q.attributes.position.count; q.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    geo.userData.merged = true;
    const mesh = new THREE.Mesh(geo, material);
    g.add(mesh);
  }
}
// Third-person (cheap) guns: their parts are plain coloured Lambert (guns/materials.js mat), so the static ones are merged
// into ONE mesh whatever their colours: each part's material colour (linear, as three keeps it) is baked into a vertex
// colour and drawn with one shared white vertex-coloured Lambert, which shades exactly like the separate materials did
// (diffuse = material colour x vertex colour). Anything else (Phong knife blade, transparent / textured parts) is merged per
// material as mergeStatic does. One draw call for a gun's static body instead of one per colour.
const LQ_VC = new THREE.MeshLambertMaterial({ vertexColors: true });
const plainLambert = (m) => m.isMeshLambertMaterial && !m.vertexColors && !m.map && !m.alphaMap && !m.emissiveMap && !m.lightMap && !m.aoMap && !m.specularMap && !m.envMap
  && !m.transparent && m.opacity === 1 && !m.alphaTest && m.side === THREE.FrontSide && !m.wireframe && !m.flatShading && m.fog && m.visible && m.emissive.r + m.emissive.g + m.emissive.b === 0;
function mergeStaticLQ(g) {
  const groups = new Map(), drop = [];
  for (const m of g.children) {
    if (!m.isMesh || m.material.transparent || m.renderOrder) continue;
    m.updateMatrix();
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    const key = plainLambert(m.material) ? LQ_VC : m.material;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([geo, m.material.color]);
    drop.push(m);
  }
  for (const m of drop) g.remove(m);
  for (const [material, geos] of groups) {
    const vc = material === LQ_VC;
    let n = 0;
    for (const [q] of geos) n += q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = vc ? new Float32Array(n * 3) : null;
    let o = 0;
    for (const [q, c] of geos) {
      const k = q.attributes.position.count;
      pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3);
      if (q.attributes.uv) uv.set(q.attributes.uv.array, o * 2);
      if (vc) for (let i = 0; i < k; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
      o += k; q.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (vc) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    geo.userData.merged = true;
    g.add(new THREE.Mesh(geo, material));
  }
}
// cylinder along Z; r2 (optional) is the radius of the front (-Z) end for tapered parts
function cyl(r, len, color, x, y, z, parent, seg = 10, r2 = r) {
  const m = new THREE.Mesh(cachedGeo(`c${r},${r2},${len},${seg}`, () => new THREE.CylinderGeometry(r, r2, len, seg)), typeof color === 'string' ? mat(color) : color);
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// weapon class of every model built here, used when WEAPONS[id] is missing (or not loaded yet)
const MODEL_TYPE = {
  glock: 'pistol', usp: 'pistol', deagle: 'pistol', p2000: 'pistol', p250: 'pistol', fiveseven: 'pistol', tec9: 'pistol', cz75: 'pistol', elite: 'pistol', revolver: 'pistol',
  mac10: 'smg', mp9: 'smg', mp7: 'smg', mp5sd: 'smg', ump45: 'smg', p90: 'smg', bizon: 'smg',
  nova: 'shotgun', xm1014: 'shotgun', mag7: 'shotgun', sawedoff: 'shotgun', negev: 'mg', m249: 'mg',
  galil: 'rifle', famas: 'rifle', ak47: 'rifle', m4a4: 'rifle', m4a1s: 'rifle', sg553: 'rifle', aug: 'rifle',
  ssg08: 'sniper', awp: 'sniper', g3sg1: 'sniper', scar20: 'sniper', knife: 'knife', c4: 'c4',
  hegrenade: 'grenade', flashbang: 'grenade', smokegrenade: 'grenade', molotov: 'grenade', incgrenade: 'grenade',
};
export function gunType(id) { return (WEAPONS[id] && WEAPONS[id].type) || MODEL_TYPE[id] || null; }
export function isDual(id) { return !!(WEAPONS[id] && WEAPONS[id].dual) || id === 'elite'; }
// stand-in model for ids without a dedicated model (e.g. a weapon added to the table later)
const FALLBACK = { pistol: 'p2000', smg: 'mp9', rifle: 'm4a4', sniper: 'ssg08', shotgun: 'nova', mg: 'm249', knife: 'knife', grenade: 'hegrenade', c4: 'c4' };

// Weapon models point down -Z; origin roughly at the grip. userData marks animated parts:
// muzzle (barrel tip), eject (ejection port), mag, bolt / slide / pump, fore (support hand).
// Optional: magDir / magHand (mag removal direction & support-hand grip point relative to the mag),
// cover (MG feed cover, hinged at its front), belt (MG ammo belt), crane / cyl / hammer (revolver),
// semi (self-loading sniper / shotgun: ejects on every shot), suppressed, dual, nade (grenade body: tossed on the draw).
// merge (default: hq): merge the static parts into one mesh per material, as the view model always did; the third-person
// models use merged cheap guns too (gunInstance below), which cuts a 15-58 part gun to a handful of draw calls.
export function buildGun(id, hq = false, merge = hq) {
  const g = new THREE.Group();
  const M = (color, surf = 'polymer') => hq ? pbr(color, surf) : mat(color);
  const B = (w, h, d, c, x, y, z, parent = g) => box(w, h, d, c, x, y, z, parent, hq);
  const S = (pts, t, c, x = 0, y = 0, z = 0, parent = g, bev = 0.0015) => profile(pts, t, c, x, y, z, parent, hq ? bev : 0);
  // pistol grip: also tells the view model where the right hand goes (centre, rake, size)
  const G = (w, h, d, c, x, y, z, ang, parent = g) => {
    const m = B(w, h, d, c, x, y, z, parent); m.rotation.x = ang;
    ud.grip = { y, z, rx: ang, w, h, d };
    return m;
  };
  const C = (r, len, c, x, y, z, parent = g, seg = 12) => cyl(r, len, c, x, y, z, parent, seg);
  const part = (x, y, z, parent = g) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  const muzzle = new THREE.Object3D(), eject = new THREE.Object3D();
  let mag = null, bolt = null, slide = null, pump = null;
  const fore = new THREE.Vector3(0, -0.01, -0.36);
  const ud = g.userData;
  const BLACK = M('#1d1e21', 'metal'), DGRAY = M('#34363b', 'metal'), POLY = M('#232427'), STEEL = M('#9aa0a6', 'steel');
  const WOOD = M('#6b3b1d', 'wood'), WOOD2 = M('#542c14', 'wood');
  const BRASS = M('#c9a24a', 'brass');
  // --- shared building blocks for the newer models
  const rail = (len, y, z, ribs = 0, parent = g, x = 0) => {
    B(0.026, 0.008, len, DGRAY, x, y, z, parent);
    for (let i = 0; i < ribs; i++) B(0.03, 0.005, 0.01, BLACK, x, y + 0.006, z - len / 2 + (i + 0.5) * len / ribs, parent);
  };
  // telescopic sight centred at (y, z): tube radius r, objective bell radius rb
  const scope = (y, z, len, r, rb, col = '#141516') => {
    const sc = M(col, 'metal');
    C(r, len, sc, 0, y, z, g, 16);
    C(r * 1.05, len * 0.18, sc, 0, y, z - len / 2 - len * 0.09, g, 16, rb);          // bell (tapered)
    C(rb, len * 0.08, sc, 0, y, z - len / 2 - len * 0.22, g, 16);
    C(r * 1.3, len * 0.2, sc, 0, y, z + len / 2 + len * 0.06, g, 16);               // eyepiece
    const lens = C(rb * 0.86, 0.004, M('#2a4a7a', 'glass'), 0, y, z - len / 2 - len * 0.265, g, 16); lens.renderOrder = 1;
    C(r * 0.6, r * 1.6, sc, 0, y + r * 1.3, z - len * 0.05, g, 10).rotation.x = 0;     // elevation turret
    C(r * 0.6, r * 1.6, sc, r * 1.3, y, z - len * 0.05, g, 10).rotation.set(0, 0, Math.PI / 2);   // windage turret
    for (const dz of [-0.3, 0.3]) B(0.016, r * 2.2, 0.02, BLACK, 0, y - r * 1.4, z + len * dz);    // rings / mounts
  };
  // exposed pistol hammer (w, h, d) hinged at its base (x, y, z), resting angle ang: the view model cocks it
  const hammerPart = (w, h, d, x, y, z, ang) => {
    const hp = part(x, y, z); B(w, h, d, BLACK, 0, h / 2 - 0.002, 0, hp);
    hp.rotation.x = ang; hp.userData.rest = ang; ud.pHammer = hp;
    return hp;
  };
  // slide-action pistol: slide length L / height H / width W, rear of the slide stays at z = +0.045
  const pistolCore = (L, H, W, sMat, fMat, gMat, o = {}) => {
    const zc = 0.045 - L / 2;
    slide = part(0, 0.045, zc);
    B(W, H, L, sMat, 0, 0, 0, slide);
    for (let i = 0; i < 4; i++) B(W + 0.002, H * 0.72, 0.004, BLACK, 0, -0.002, L / 2 - 0.028 + i * 0.006, slide);   // serrations
    B(0.006, 0.008, 0.008, BLACK, 0, H / 2 + 0.003, -L / 2 + 0.01, slide);               // front sight
    B(0.016, 0.008, 0.008, BLACK, 0, H / 2 + 0.003, L / 2 - 0.01, slide);                // rear sight
    B(W - 0.003, 0.022, L * 0.82, fMat, 0, 0.016, zc + L * 0.07);                       // frame / dust cover
    B(0.032, o.gripH || 0.12, 0.05, gMat, 0, -0.03, 0.025).rotation.x = o.gripAng ?? -0.25;
    B(0.007, 0.026, o.guardL || 0.055, fMat, 0, -0.008, -0.02);                          // trigger guard
    mag = part(0, -0.015, 0.03);
    B(0.024, 0.11, 0.04, DGRAY, 0, -0.03, 0, mag).rotation.x = -0.25;
    B(0.027, 0.012, 0.046, BLACK, 0, -0.085, 0.014, mag).rotation.x = -0.25;              // base plate
    eject.position.set(0.02, 0.055, zc + 0.02);
    muzzle.position.set(0, 0.045, zc - L / 2 - 0.004);
    fore.set(-0.02, -0.06, 0.03);
    return zc;
  };
  // MG belt: a few linked rounds running from the box up into the left side of the receiver
  const belt = (x, y0, z, n = 5) => {
    const b = part(x, y0, z);
    for (let i = 0; i < n; i++) {
      C(0.0055, 0.034, BRASS, -0.003 * i, i * 0.013, 0, b, 6);
      B(0.004, 0.006, 0.02, BLACK, -0.003 * i + 0.006, i * 0.013, 0.012, b);
    }
    b.rotation.z = -0.25;
    return b;
  };

  // per-gun modules (guns/<id>.js, registered in guns/index.js) take precedence over the inline builders below:
  // build(g, hq) fills g and returns { mag, bolt, slide, pump, muzzle: [x, y, z], eject, fore, ud: { grip, magDir, ... } }
  const reg = GUN_MODULES[id];
  if (reg) {
    const r = reg.build(g, hq);
    mag = r.mag || null; bolt = r.bolt || null; slide = r.slide || null; pump = r.pump || null;
    muzzle.position.fromArray(r.muzzle || [0, 0, -0.3]); eject.position.fromArray(r.eject || [0.03, 0.06, -0.05]);
    fore.fromArray(r.fore || [0, 0, -0.3]);
    const extra = Object.assign({}, r.ud);
    for (const key of Object.keys(r)) if (!['mag', 'bolt', 'slide', 'pump', 'muzzle', 'eject', 'fore', 'ud'].includes(key)) extra[key] = r[key];   // blade, cover, belt, crane, ...
    for (const key of ['magHand', 'magDir', 'pivot']) if (Array.isArray(extra[key])) extra[key] = new THREE.Vector3(...extra[key]);
    Object.assign(ud, extra);
  } else switch (id) {
    // ---------------------------------------------------------------- detailed first-person favourites
    case 'ak47': {
      const BLU = M('#2a2b2e', 'blued'), BLU2 = M('#383a3e', 'blued'), STK = WOOD, MAGC = M('#3d3530', 'metal');
      B(0.05, 0.065, 0.34, BLU, 0, 0.03, -0.11);                                         // stamped receiver
      S([[0.06, 0.06], [0.06, 0.072], [0.035, 0.086], [-0.24, 0.086], [-0.24, 0.06]], 0.046, BLU2, 0, 0, 0, g, 0.005);   // dust cover
      B(0.003, 0.03, 0.05, BLACK, 0.0255, 0.024, -0.16); B(0.003, 0.03, 0.05, BLACK, -0.0255, 0.024, -0.16);              // mag-well dimples
      for (const zz of [-0.215, -0.235, 0.02]) for (const s of [-1, 1]) { const rv = C(0.0035, 0.003, STEEL, s * 0.0255, 0.012, zz); rv.rotation.set(0, 0, Math.PI / 2); }   // rivets
      B(0.034, 0.024, 0.05, BLACK, 0, 0.074, -0.29);                                     // rear sight block
      B(0.022, 0.006, 0.06, BLACK, 0, 0.088, -0.29).rotation.x = -0.06;                  // sight leaf
      B(0.04, 0.03, 0.15, STK, 0, 0.078, -0.39);                                         // upper handguard
      C(0.0105, 0.09, BLU, 0, 0.078, -0.505);                                            // gas tube
      B(0.026, 0.045, 0.03, BLACK, 0, 0.062, -0.55);                                     // gas block
      S([[-0.3, 0.055], [-0.48, 0.055], [-0.48, 0.0], [-0.46, -0.014], [-0.32, -0.014], [-0.3, 0.0]], 0.058, STK, 0, 0, 0, g, 0.005);   // lower handguard
      for (const yy of [0.012, 0.03]) for (const s of [-1, 1]) B(0.003, 0.005, 0.13, WOOD2, s * 0.029, yy, -0.39);       // finger grooves
      B(0.062, 0.074, 0.012, BLU, 0, 0.026, -0.296); B(0.06, 0.07, 0.012, BLU, 0, 0.034, -0.484);                         // retainer bands
      C(0.0105, 0.32, BLACK, 0, 0.045, -0.66);                                           // barrel
      C(0.0035, 0.3, STEEL, 0, 0.022, -0.64);                                            // cleaning rod
      B(0.022, 0.05, 0.04, BLACK, 0, 0.058, -0.78);                                      // front sight block
      for (const s of [-1, 1]) B(0.004, 0.034, 0.012, BLACK, s * 0.011, 0.094, -0.78);  // sight ears
      B(0.003, 0.022, 0.004, BLACK, 0, 0.092, -0.78);                                    // front post
      C(0.0145, 0.05, BLACK, 0, 0.045, -0.845);                                          // slant brake
      B(0.024, 0.01, 0.03, BLU, 0, 0.058, -0.85).rotation.x = 0.35;
      G(0.032, 0.11, 0.046, M('#4a2814', 'wood'), 0, -0.065, 0.0, -0.3);                // pistol grip
      B(0.008, 0.004, 0.075, BLU, 0, -0.036, -0.055); B(0.008, 0.03, 0.006, BLU, 0, -0.022, -0.092);                       // trigger guard
      B(0.004, 0.022, 0.006, BLACK, 0, -0.02, -0.04);                                    // trigger
      B(0.004, 0.014, 0.11, BLU2, 0.0265, 0.046, -0.06).rotation.x = 0.06;               // safety lever
      S([[0.055, 0.06], [0.07, 0.062], [0.35, 0.035], [0.36, 0.03], [0.36, -0.065], [0.35, -0.07], [0.2, -0.03], [0.07, 0.005], [0.055, 0.0]], 0.044, STK, 0, 0, 0, g, 0.005);   // stock
      B(0.046, 0.1, 0.01, BLU, 0, -0.018, 0.362);                                        // butt plate
      mag = part(0, -0.005, -0.2);                                                       // curved 30-round mag
      S([[0.036, 0.01], [0.034, -0.05], [0.026, -0.1], [0.01, -0.15], [-0.012, -0.19], [-0.07, -0.17], [-0.052, -0.13], [-0.04, -0.085], [-0.034, -0.04], [-0.033, 0.01]], 0.032, MAGC, 0, 0, 0, mag, 0.003);
      for (const s of [-1, 1]) S([[0.02, -0.03], [0.016, -0.09], [0.0, -0.14], [-0.006, -0.135], [0.01, -0.09], [0.013, -0.03]], 0.003, BLACK, s * 0.016, 0, 0, mag, 0);   // stamped rib
      B(0.035, 0.012, 0.062, BLACK, 0, -0.18, -0.042, mag).rotation.x = 0.36;            // floor plate
      bolt = B(0.03, 0.016, 0.022, STEEL, 0.038, 0.05, -0.15);                          // charging handle
      eject.position.set(0.03, 0.06, -0.1);
      muzzle.position.set(0, 0.045, -0.87);
      fore.set(0, 0.0, -0.4);
      break;
    }
    case 'm4a4': case 'm4a1s': {
      const s1 = id === 'm4a1s', AN = M('#2a2b2e', 'paint'), AN2 = M('#232427', 'paint');
      // lower receiver with flared mag well, upper with forward assist, port cover and deflector
      S([[0.075, 0.035], [0.075, 0.0], [0.06, -0.022], [0.02, -0.03], [-0.085, -0.03], [-0.09, -0.062], [-0.175, -0.062], [-0.18, -0.03], [-0.185, 0.035]], 0.05, AN, 0, 0, 0, g, 0.003);
      B(0.052, 0.058, 0.27, AN2, 0, 0.064, -0.1);                                        // upper
      C(0.008, 0.03, AN, 0.026, 0.076, 0.012);                   // forward assist
      B(0.003, 0.022, 0.06, BLACK, 0.0275, 0.06, -0.06);                                 // port cover
      B(0.012, 0.02, 0.02, AN2, 0.029, 0.078, 0.012);                                    // brass deflector
      C(0.006, 0.006, STEEL, 0.026, 0.0, -0.09).rotation.set(0, 0, Math.PI / 2);         // mag release
      C(0.008, 0.004, BLACK, -0.026, 0.0, 0.02).rotation.set(0, 0, Math.PI / 2);         // selector
      rail(0.27, 0.097, -0.1, 10);
      C(0.016, 0.2, BLACK, 0, 0.055, 0.15);                                              // buffer tube
      S([[0.17, 0.082], [0.33, 0.082], [0.345, 0.075], [0.345, -0.035], [0.33, -0.042], [0.27, 0.0], [0.2, 0.032], [0.17, 0.035]], 0.044, POLY, 0, 0, 0, g, 0.004);   // collapsible stock
      B(0.046, 0.12, 0.012, M('#151617', 'rubber'), 0, 0.02, 0.348);                     // butt pad
      G(0.032, 0.1, 0.042, POLY, 0, -0.07, 0.03, -0.3);                                  // pistol grip
      B(0.008, 0.004, 0.07, AN, 0, -0.038, -0.04); B(0.008, 0.03, 0.006, AN, 0, -0.022, -0.075);   // trigger guard
      B(0.004, 0.02, 0.006, BLACK, 0, -0.022, -0.03);                                    // trigger
      if (!s1) {
        B(0.064, 0.064, 0.24, DGRAY, 0, 0.052, -0.36);                                   // quad-rail handguard
        for (let i = 0; i < 10; i++) {
          const zz = -0.255 - i * 0.022;
          for (const s of [-1, 1]) B(0.006, 0.03, 0.012, BLACK, s * 0.034, 0.052, zz);
          B(0.03, 0.006, 0.012, BLACK, 0, 0.018, zz); B(0.03, 0.006, 0.012, BLACK, 0, 0.087, zz);
        }
        S([[-0.475, 0.06], [-0.53, 0.06], [-0.506, 0.13], [-0.494, 0.13]], 0.016, BLACK);  // A-frame front sight
        B(0.004, 0.02, 0.004, BLACK, 0, 0.138, -0.5);
        C(0.0105, 0.22, BLACK, 0, 0.055, -0.58);                                         // barrel
        C(0.0145, 0.055, DGRAY, 0, 0.055, -0.705);                                       // birdcage
        for (const s of [-1, 1]) B(0.004, 0.006, 0.03, BLACK, s * 0.013, 0.055, -0.71);
        B(0.006, 0.004, 0.03, BLACK, 0, 0.069, -0.71);
      } else {
        C(0.027, 0.24, DGRAY, 0, 0.055, -0.345, g, 16);                                  // slim round handguard
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) B(0.004, 0.012, 0.03, BLACK, s * 0.026, 0.055, -0.27 - i * 0.04);   // vents
        C(0.029, 0.012, AN, 0, 0.055, -0.225, g, 16);                                    // delta ring
        C(0.0105, 0.05, BLACK, 0, 0.055, -0.485);
        B(0.016, 0.055, 0.022, BLACK, 0, 0.088, -0.47);                                  // front sight post
        C(0.019, 0.28, M('#1a1b1d', 'metal'), 0, 0.055, -0.635, g, 16);                  // suppressor
        for (const zz of [-0.505, -0.765]) C(0.0205, 0.014, DGRAY, 0, 0.055, zz, g, 16);
        C(0.0185, 0.004, BLACK, 0, 0.055, -0.776, g, 16);
        ud.suppressed = true;
      }
      mag = part(0, -0.03, -0.14);                                                       // STANAG mag (shorter on the M4A1-S)
      const ml = s1 ? 0.8 : 1;
      S([[0.032, 0.02], [0.032, -0.1 * ml], [0.026, -0.16 * ml], [0.018, -0.19 * ml], [-0.05, -0.19 * ml], [-0.045, -0.16 * ml], [-0.038, -0.1 * ml], [-0.036, 0.02]], 0.028, DGRAY, 0, 0, 0, mag, 0.003);
      for (const s of [-1, 1]) B(0.002, 0.08 * ml, 0.004, BLACK, s * 0.0145, -0.07 * ml, 0.0, mag);   // side ribs
      B(0.032, 0.012, 0.074, BLACK, 0, -0.193 * ml, -0.016, mag);                         // floor plate
      bolt = B(0.045, 0.012, 0.02, BLACK, 0, 0.088, 0.04);                               // charging handle
      eject.position.set(0.03, 0.06, -0.08);
      muzzle.position.set(0, 0.055, s1 ? -0.785 : -0.735);
      fore.set(0, 0.015, s1 ? -0.34 : -0.36);
      break;
    }
    case 'awp': {
      const GRN = M('#3e5a37', 'paint'), BLU = M('#26272a', 'blued'), RUB = M('#151617', 'rubber');
      S([[-0.44, 0.03], [-0.44, -0.024], [-0.42, -0.036], [-0.1, -0.036], [-0.06, -0.022], [-0.06, 0.03]], 0.064, GRN, 0, 0, 0, g, 0.006);   // fore-end
      B(0.066, 0.064, 0.18, GRN, 0, 0.004, 0.02);                                        // centre chassis
      S([[0.11, 0.05], [0.11, 0.0], [0.17, 0.0], [0.2, -0.02], [0.21, -0.1], [0.4, -0.1], [0.42, -0.09], [0.42, 0.075], [0.4, 0.085], [0.2, 0.08], [0.15, 0.058]], 0.06, GRN, 0, 0, 0, g, 0.006);   // thumbhole stock
      B(0.036, 0.022, 0.12, GRN, 0, -0.112, 0.155).rotation.x = 0.25;                     // thumbhole frame
      B(0.05, 0.028, 0.14, GRN, 0, 0.098, 0.29);                                         // cheek rest
      B(0.066, 0.19, 0.024, RUB, 0, -0.008, 0.432);                                      // recoil pad
      for (const s of [-1, 1]) B(0.002, 0.03, 0.12, M('#33492e', 'paint'), s * 0.033, -0.005, -0.25);   // stippled panel edge
      C(0.024, 0.32, BLU, 0, 0.05, -0.08, g, 16);                                        // round action
      C(0.02, 0.05, BLU, 0, 0.05, 0.1, g, 14);                                           // bolt shroud
      C(0.015, 0.56, BLACK, 0, 0.045, -0.6, g, 14);                                      // barrel
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; B(0.004, 0.004, 0.3, DGRAY, Math.cos(a) * 0.0145, 0.045 + Math.sin(a) * 0.0145, -0.62); }   // flutes
      C(0.02, 0.075, BLACK, 0, 0.045, -0.915, g, 14);                                    // muzzle brake
      for (const zz of [-0.9, -0.925]) B(0.042, 0.008, 0.01, DGRAY, 0, 0.045, zz);
      scope(0.128, -0.07, 0.3, 0.021, 0.033);
      G(0.034, 0.1, 0.05, GRN, 0, -0.07, 0.07, -0.35);                                   // grip (thumbhole)
      B(0.008, 0.004, 0.08, BLACK, 0, -0.05, -0.01); B(0.008, 0.03, 0.006, BLACK, 0, -0.036, -0.05);   // trigger guard
      B(0.004, 0.022, 0.006, BLACK, 0, -0.03, 0.0);
      mag = part(0, -0.045, -0.08);
      B(0.04, 0.06, 0.09, BLACK, 0, -0.03, 0, mag); B(0.044, 0.01, 0.094, DGRAY, 0, -0.062, 0, mag);
      bolt = part(0.03, 0.055, 0.05);                                                    // bolt handle pivots around the bore
      B(0.05, 0.012, 0.012, STEEL, 0.025, 0, 0, bolt);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), BLACK); knob.position.set(0.052, -0.005, 0); bolt.add(knob);
      eject.position.set(0.035, 0.06, -0.05);
      muzzle.position.set(0, 0.045, -0.955);
      fore.set(0, -0.02, -0.3);
      break;
    }
    case 'deagle': {
      const ST = M('#a9aeb4', 'steel'), FR = M('#7d8389', 'steel');
      slide = part(0, 0.05, -0.08);
      S([[0.13, 0.022], [0.13, -0.022], [-0.13, -0.022], [-0.13, 0.012], [-0.122, 0.022]], 0.04, ST, 0, 0, 0, slide, 0.003);
      S([[0.03, 0.036], [-0.128, 0.036], [-0.13, 0.03], [-0.13, 0.02], [0.03, 0.02]], 0.026, M('#c3c8cd', 'steel'), 0, 0, 0, slide, 0.003);   // barrel top
      for (const s of [-1, 1]) B(0.002, 0.008, 0.15, M('#80868c', 'steel'), s * 0.013, 0.03, -0.055, slide);   // flutes
      C(0.006, 0.004, BLACK, 0, 0.0, -0.131, slide);                                     // bore
      for (let i = 0; i < 7; i++) B(0.042, 0.03, 0.003, FR, 0, -0.002, 0.09 + i * 0.006, slide);   // serrations
      B(0.004, 0.01, 0.008, BLACK, 0, 0.042, -0.12, slide); B(0.018, 0.01, 0.01, BLACK, 0, 0.042, 0.12, slide);   // sights
      B(0.036, 0.026, 0.2, FR, 0, 0.017, -0.06);                                         // frame
      G(0.036, 0.13, 0.06, M('#202020', 'rubber'), 0, -0.035, 0.03, -0.25);              // grip
      B(0.008, 0.005, 0.06, FR, 0, -0.024, -0.035); B(0.008, 0.035, 0.007, FR, 0, -0.008, -0.066);   // squared guard
      B(0.004, 0.022, 0.006, BLACK, 0, -0.006, -0.022);
      hammerPart(0.012, 0.018, 0.012, 0, 0.065, 0.055, -0.4);                            // hammer
      B(0.006, 0.012, 0.02, BLACK, -0.02, 0.03, 0.02);                                   // safety
      mag = part(0, -0.08, 0.035);
      B(0.026, 0.12, 0.045, DGRAY, 0, -0.03, 0, mag).rotation.x = -0.25;
      B(0.03, 0.012, 0.05, BLACK, 0, -0.088, 0.016, mag).rotation.x = -0.25;
      eject.position.set(0.024, 0.06, -0.05);
      muzzle.position.set(0, 0.055, -0.22);
      fore.set(-0.02, -0.06, 0.03);
      break;
    }
    case 'glock': case 'usp': {
      const usp = id === 'usp', SL = usp ? M('#2b2c2e', 'metal') : M('#3c3a35', 'metal'), FP = usp ? M('#262729') : POLY;
      slide = part(0, 0.045, -0.05);
      if (usp) S([[0.095, 0.017], [0.095, -0.017], [-0.095, -0.017], [-0.095, 0.01], [-0.088, 0.017]], 0.033, SL, 0, 0, 0, slide, 0.004);
      else S([[0.095, 0.017], [0.095, -0.017], [-0.088, -0.017], [-0.095, -0.004], [-0.095, 0.01], [-0.088, 0.017]], 0.032, SL, 0, 0, 0, slide, 0.0025);
      for (let i = 0; i < 6; i++) B(0.035, 0.024, 0.003, BLACK, 0, -0.001, 0.06 + i * 0.006, slide);   // serrations
      B(0.002, 0.012, 0.04, BLACK, 0.0165, 0.006, -0.015, slide);                       // ejection port
      B(0.005, 0.008, 0.008, BLACK, 0, 0.021, -0.085, slide); B(0.016, 0.008, 0.008, BLACK, 0, 0.021, 0.085, slide);   // sights
      if (usp) { C(0.006, 0.004, BLACK, 0, 0, -0.096, slide); }
      B(0.03, 0.022, 0.15, FP, 0, 0.016, -0.04);                                         // frame / dust cover
      B(0.022, 0.006, 0.05, FP, 0, 0.003, -0.085);                                       // accessory rail
      G(0.032, 0.12, 0.05, FP, 0, -0.03, 0.025, -0.25);                                  // grip
      B(0.03, 0.01, 0.022, FP, 0, 0.024, 0.052);                                          // beavertail
      B(0.008, 0.005, 0.055, FP, 0, -0.021, -0.03); B(0.008, 0.028, 0.007, FP, 0, -0.008, -0.058);   // trigger guard
      B(0.004, 0.02, 0.006, BLACK, 0, -0.006, -0.02);                                    // trigger
      if (usp) {
        hammerPart(0.01, 0.016, 0.012, 0, 0.058, 0.052, 0.3);                            // hammer
        C(0.016, 0.16, M('#1b1c1e', 'metal'), 0, 0.045, -0.225, g, 16);                 // silencer
        for (const zz of [-0.15, -0.3]) C(0.0168, 0.01, DGRAY, 0, 0.045, zz, g, 16);
        C(0.015, 0.003, BLACK, 0, 0.045, -0.306, g, 16);
        ud.suppressed = true;
      }
      mag = part(0, -0.075, 0.03);
      B(0.024, 0.11, 0.04, DGRAY, 0, -0.03, 0, mag).rotation.x = -0.25;
      B(0.028, 0.012, 0.046, FP, 0, -0.085, 0.014, mag).rotation.x = -0.25;             // base plate
      eject.position.set(0.02, 0.055, -0.03);
      muzzle.position.set(0, 0.045, usp ? -0.31 : -0.15);
      fore.set(-0.02, -0.06, 0.03);
      break;
    }
    case 'galil': {
      const ak = id === 'ak47';
      const body = ak ? DGRAY : M('#4a4537', 'paint'), furn = ak ? WOOD : M('#2a2b2d');
      B(0.055, 0.075, 0.38, body, 0, 0.03, -0.12);                       // receiver
      B(0.05, 0.022, 0.34, ak ? M('#44464b', 'metal') : body, 0, 0.078, -0.1);   // dust cover
      B(0.02, 0.012, 0.32, BLACK, 0.0, 0.09, -0.1);                      // top ridge
      const st = B(0.048, 0.07, 0.26, furn, 0, 0.0, 0.22); st.rotation.x = 0.12;   // stock
      B(0.05, 0.085, 0.02, BLACK, 0, -0.01, 0.35);                       // butt plate
      B(0.035, 0.11, 0.05, ak ? WOOD2 : POLY, 0, -0.065, 0.0).rotation.x = -0.3;  // pistol grip
      B(0.008, 0.03, 0.07, BLACK, 0, -0.025, -0.06);                     // trigger guard
      B(0.062, 0.055, 0.21, furn, 0, 0.02, -0.42);                       // lower handguard
      B(0.044, 0.036, 0.17, furn, 0, 0.07, -0.42);                       // upper handguard / gas tube
      C(0.011, 0.34, BLACK, 0, 0.045, -0.64);                            // barrel
      C(0.009, 0.24, DGRAY, 0, 0.078, -0.6);                             // gas tube
      B(0.022, 0.05, 0.03, BLACK, 0, 0.07, -0.72);                       // front sight block
      B(0.004, 0.025, 0.004, BLACK, 0, 0.105, -0.72);                    // front sight post
      B(0.03, 0.02, 0.05, BLACK, 0, 0.1, -0.29);                         // rear sight
      C(0.016, 0.05, BLACK, 0, 0.045, -0.82);                            // muzzle brake
      mag = part(0, -0.005, -0.2);
      const m1 = B(0.034, 0.1, 0.075, ak ? M('#3a2a1e', 'metal') : DGRAY, 0, -0.05, 0, mag); m1.rotation.x = 0.18;
      const m2 = B(0.033, 0.1, 0.07, ak ? M('#3a2a1e', 'metal') : DGRAY, 0, -0.135, -0.03, mag); m2.rotation.x = 0.5;
      B(0.036, 0.02, 0.06, BLACK, 0, -0.18, -0.055, mag).rotation.x = 0.55;
      bolt = B(0.03, 0.016, 0.022, STEEL, 0.038, 0.05, -0.15);
      eject.position.set(0.03, 0.06, -0.1);
      muzzle.position.set(0, 0.045, -0.85);
      fore.set(0, 0.0, -0.42);
      break;
    }
    case 'famas': {
      const OD = M('#2f3a2e', 'paint');
      B(0.06, 0.1, 0.56, OD, 0, 0.03, -0.12);                            // bullpup body
      B(0.024, 0.026, 0.34, BLACK, 0, 0.13, -0.16);                      // carry handle
      B(0.02, 0.05, 0.02, BLACK, 0, 0.1, -0.31); B(0.02, 0.05, 0.02, BLACK, 0, 0.1, 0.0);
      B(0.064, 0.06, 0.14, POLY, 0, 0.0, 0.1);                           // butt
      C(0.0105, 0.2, BLACK, 0, 0.04, -0.5);                              // barrel
      C(0.015, 0.05, BLACK, 0, 0.04, -0.62);
      B(0.034, 0.1, 0.045, POLY, 0, -0.07, 0.0).rotation.x = -0.25;      // grip
      B(0.01, 0.03, 0.1, BLACK, 0, -0.025, -0.06);                       // trigger guard
      mag = part(0, -0.02, 0.1);
      B(0.03, 0.15, 0.06, DGRAY, 0, -0.07, 0, mag).rotation.x = 0.05;
      bolt = B(0.02, 0.022, 0.02, STEEL, 0, 0.12, -0.27);                // cocking handle under carry handle
      eject.position.set(0.033, 0.05, 0.06);
      muzzle.position.set(0, 0.04, -0.66);
      fore.set(0, 0.0, -0.3);
      break;
    }
    case 'ssg08': {
      const awp = id === 'awp';
      const body = awp ? M('#3d5a38', 'paint') : M('#2c2e33', 'paint');
      const L = awp ? 1 : 0.9;
      B(0.065, 0.085, 0.36, body, 0, 0.0, -0.08);                        // chassis
      B(0.05, 0.05, 0.3, DGRAY, 0, 0.055, -0.08);                        // action
      B(0.06, 0.12, 0.26, body, 0, -0.01, 0.28);                         // stock
      B(0.055, 0.04, 0.12, body, 0, 0.06, 0.24);                         // cheek rest
      B(0.064, 0.13, 0.02, BLACK, 0, -0.01, 0.41);                       // recoil pad
      B(0.06, 0.06, 0.2, body, 0, -0.005, -0.34);                        // fore stock
      C(0.014, 0.5 * L, BLACK, 0, 0.04, -0.5 * L - 0.1);                 // barrel
      C(0.019, 0.07, BLACK, 0, 0.04, -0.93 * L);                         // muzzle brake
      const sc = M('#141516', 'metal');
      C(0.022, 0.28, sc, 0, 0.12, -0.08, g, 16);                         // scope tube
      C(0.031, 0.06, sc, 0, 0.12, -0.25, g, 16);                         // objective bell
      C(0.028, 0.06, sc, 0, 0.12, 0.08, g, 16);                          // eyepiece
      const lens = C(0.027, 0.005, M('#2a4a7a', 'glass'), 0, 0.12, -0.28, g, 16); lens.renderOrder = 1;
      C(0.012, 0.05, sc, 0, 0.155, -0.08).rotation.set(0, 0, 0);         // turret
      B(0.015, 0.035, 0.02, sc, 0, 0.085, -0.17); B(0.015, 0.035, 0.02, sc, 0, 0.085, 0.0);
      B(0.034, 0.1, 0.05, POLY, 0, -0.08, 0.06).rotation.x = -0.35;      // grip
      B(0.008, 0.028, 0.07, BLACK, 0, -0.045, -0.01);
      mag = part(0, -0.045, -0.08);
      B(0.04, 0.06, 0.09, BLACK, 0, -0.03, 0, mag);
      // bolt handle pivots around the bore axis on the right side
      bolt = part(0.03, 0.055, 0.05);
      const arm = B(0.05, 0.012, 0.012, STEEL, 0.025, 0, 0, bolt);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), BLACK); knob.position.set(0.052, -0.005, 0); bolt.add(knob);
      void arm;
      eject.position.set(0.035, 0.06, -0.05);
      muzzle.position.set(0, 0.04, -0.98 * L);
      fore.set(0, -0.02, -0.32);
      break;
    }
    case 'mac10': case 'mp9': {
      const mac = id === 'mac10';
      if (mac) {
        B(0.06, 0.1, 0.22, BLACK, 0, 0.035, -0.08);                      // boxy receiver
        B(0.02, 0.02, 0.04, BLACK, 0, 0.095, 0.0);                       // rear sight
        C(0.012, 0.08, DGRAY, 0, 0.05, -0.23);
        B(0.008, 0.01, 0.2, BLACK, 0.035, 0.0, 0.05);                    // wire stock
      } else {
        B(0.055, 0.09, 0.26, POLY, 0, 0.035, -0.09);
        B(0.028, 0.01, 0.2, DGRAY, 0, 0.085, -0.09);                     // rail
        C(0.012, 0.08, DGRAY, 0, 0.05, -0.27);
        B(0.03, 0.03, 0.18, POLY, 0, 0.0, 0.14);                         // folded stock
        B(0.03, 0.07, 0.035, POLY, 0, -0.03, -0.2).rotation.x = 0.15;    // vertical fore grip
      }
      B(0.034, 0.12, 0.045, POLY, 0, -0.06, 0.0).rotation.x = -0.12;     // grip (mag well)
      B(0.008, 0.026, 0.06, BLACK, 0, -0.01, -0.05);
      mag = part(0, -0.11, 0.0);
      B(0.028, 0.16, 0.035, DGRAY, 0, -0.06, 0.006, mag).rotation.x = -0.12;
      bolt = B(0.022, 0.018, 0.022, STEEL, 0, 0.095, -0.07);
      eject.position.set(0.032, 0.06, -0.06);
      muzzle.position.set(0, 0.05, mac ? -0.28 : -0.32);
      fore.set(0, -0.03, mac ? -0.15 : -0.2);
      break;
    }
    case 'nova': {
      B(0.058, 0.085, 0.3, DGRAY, 0, 0.02, -0.03);                       // receiver
      C(0.016, 0.5, BLACK, 0, 0.05, -0.42);                              // barrel
      C(0.014, 0.38, BLACK, 0, 0.016, -0.36);                            // mag tube
      pump = part(0, 0.0, -0.33);
      B(0.064, 0.058, 0.15, M('#2b2b2b'), 0, 0.0, 0, pump);              // pump
      for (let i = 0; i < 5; i++) B(0.066, 0.006, 0.008, BLACK, 0, 0.0, -0.06 + i * 0.03, pump);
      B(0.05, 0.1, 0.25, POLY, 0, -0.02, 0.27).rotation.x = 0.15;        // stock
      B(0.034, 0.1, 0.045, POLY, 0, -0.065, 0.04).rotation.x = -0.3;
      B(0.01, 0.006, 0.02, STEEL, 0, 0.065, -0.65);                      // bead
      eject.position.set(0.032, 0.035, -0.04);
      muzzle.position.set(0, 0.05, -0.68);
      fore.set(0, -0.015, -0.33);
      break;
    }
    // ---------------------------------------------------------------- pistols
    case 'p2000': {
      pistolCore(0.18, 0.034, 0.032, M('#26272a', 'metal'), POLY, POLY);
      hammerPart(0.01, 0.016, 0.01, 0, 0.05, 0.05, 0.4);                // bobbed hammer
      B(0.022, 0.008, 0.04, POLY, 0, 0.0, -0.09);                       // accessory rail
      break;
    }
    case 'p250': {
      const zc = pistolCore(0.17, 0.036, 0.031, M('#6b6f74', 'metal'), M('#26231f'), M('#26231f'));
      B(0.031, 0.012, 0.03, M('#6b6f74', 'metal'), 0, 0.059, zc - 0.07).rotation.x = 0.5;   // bevelled nose
      hammerPart(0.008, 0.012, 0.01, 0, 0.054, 0.05, 0);                // hammer spur
      break;
    }
    case 'fiveseven': {
      const zc = pistolCore(0.205, 0.04, 0.03, M('#2b2c2e', 'metal'), M('#5d5c50'), M('#5d5c50'), { gripH: 0.135, guardL: 0.065 });
      B(0.031, 0.014, 0.05, M('#2b2c2e', 'metal'), 0, 0.028, zc - 0.08).rotation.x = -0.35;  // angular slide front
      B(0.022, 0.01, 0.06, M('#5d5c50'), 0, -0.002, -0.1);              // rail
      break;
    }
    case 'tec9': {
      const body = M('#3a3a36', 'metal');
      B(0.034, 0.05, 0.2, body, 0, 0.04, -0.06);                         // receiver
      B(0.02, 0.01, 0.18, BLACK, 0, 0.07, -0.06);                        // top rib
      C(0.017, 0.11, BLACK, 0, 0.045, -0.2);                             // perforated barrel shroud
      for (let i = 0; i < 4; i++) C(0.0185, 0.006, DGRAY, 0, 0.045, -0.155 - i * 0.026);
      C(0.008, 0.04, STEEL, 0, 0.045, -0.27);                            // barrel / thread
      B(0.014, 0.012, 0.012, BLACK, 0, 0.072, 0.03);                     // rear sight
      B(0.03, 0.11, 0.045, POLY, 0, -0.035, 0.035).rotation.x = -0.2;   // grip
      B(0.007, 0.03, 0.05, POLY, 0, -0.002, -0.02);                      // trigger guard
      B(0.032, 0.03, 0.042, body, 0, 0.004, -0.085);                     // mag well ahead of the trigger
      mag = part(0, 0.0, -0.085);
      B(0.022, 0.2, 0.034, DGRAY, 0, -0.1, 0, mag).rotation.x = 0.05;   // long, slim mag
      B(0.025, 0.012, 0.038, BLACK, 0, -0.2, -0.005, mag);
      bolt = part(-0.022, 0.05, -0.02);
      B(0.016, 0.012, 0.012, STEEL, -0.006, 0, 0, bolt);                 // cocking knob (left)
      eject.position.set(0.02, 0.06, -0.04);
      muzzle.position.set(0, 0.045, -0.29);
      fore.set(-0.02, -0.06, 0.03);
      break;
    }
    case 'cz75': {
      const zc = pistolCore(0.19, 0.03, 0.03, M('#26272a', 'metal'), M('#8c9197', 'steel'), M('#2b2420', 'wood'));
      B(0.032, 0.012, 0.15, M('#8c9197', 'steel'), 0, 0.03, zc + 0.02);  // slide rides inside the frame rails
      hammerPart(0.008, 0.018, 0.012, 0, 0.051, 0.052, -0.4);           // spur hammer
      B(0.024, 0.075, 0.034, DGRAY, 0, -0.025, -0.115);                  // spare mag (inverted, front)
      B(0.027, 0.012, 0.038, BLACK, 0, -0.066, -0.115);
      break;
    }
    case 'elite': {
      // Beretta 92: open-top slide with the barrel showing, polished steel slide, black frame
      const S = M('#b9bec4', 'steel');
      slide = part(0, 0.045, -0.055);
      B(0.033, 0.034, 0.08, S, 0, 0, 0.06, slide);                       // rear (closed) part
      for (const s of [-1, 1]) B(0.006, 0.03, 0.12, S, s * 0.0135, -0.002, -0.04, slide);   // open-top side walls
      B(0.033, 0.024, 0.02, S, 0, -0.008, -0.09, slide);                 // nose
      for (let i = 0; i < 4; i++) B(0.035, 0.024, 0.004, BLACK, 0, -0.002, 0.075 + i * 0.006, slide);
      B(0.006, 0.008, 0.008, BLACK, 0, 0.012, -0.095, slide); B(0.016, 0.008, 0.008, BLACK, 0, 0.02, 0.09, slide);
      C(0.0095, 0.13, STEEL, 0, 0.05, -0.1);                             // barrel
      B(0.03, 0.022, 0.16, BLACK, 0, 0.016, -0.05);                      // frame
      B(0.033, 0.125, 0.052, BLACK, 0, -0.03, 0.025).rotation.x = -0.22;
      B(0.035, 0.08, 0.035, M('#2c2c2e', 'polymer'), 0, -0.035, 0.03).rotation.x = -0.22;  // grip panels
      B(0.007, 0.03, 0.065, BLACK, 0, -0.01, -0.025);                    // round trigger guard
      mag = part(0, -0.015, 0.03);
      B(0.024, 0.11, 0.04, DGRAY, 0, -0.03, 0, mag).rotation.x = -0.22;
      B(0.027, 0.012, 0.046, BLACK, 0, -0.086, 0.012, mag).rotation.x = -0.22;
      eject.position.set(0.02, 0.055, -0.04);
      muzzle.position.set(0, 0.05, -0.17);
      fore.set(-0.02, -0.06, 0.03);
      ud.dual = true;
      break;
    }
    case 'revolver': {
      // R8: swing-out 8-shot cylinder on a crane, exposed hammer, long barrel with a top rail
      const F = M('#55595e', 'steel'), cy = 0.04, cz = -0.02;
      B(0.03, 0.02, 0.13, F, 0, 0.008, -0.015);                          // frame: below the cylinder window
      B(0.032, 0.056, 0.036, F, 0, 0.038, 0.032);                        // recoil shield behind the cylinder
      B(0.028, 0.045, 0.016, F, 0, 0.04, -0.062);                        // front of the window
      B(0.026, 0.01, 0.14, F, 0, 0.071, -0.03);                          // top strap
      C(0.012, 0.16, BLACK, 0, 0.055, -0.16);                            // barrel
      B(0.02, 0.022, 0.15, F, 0, 0.035, -0.155);                         // under-lug
      B(0.014, 0.008, 0.16, BLACK, 0, 0.07, -0.16);                      // top rail
      B(0.004, 0.012, 0.006, BLACK, 0, 0.078, -0.235);                   // front sight
      ud.crane = part(-0.013, cy - 0.022, cz);
      ud.cyl = part(0.013, 0.022, 0, ud.crane);
      C(0.024, 0.066, M('#9aa0a6', 'steel'), 0, 0, 0, ud.cyl, 16);
      for (let i = 0; i < 8; i++) {                                     // flutes make the rotation readable
        const a = i / 8 * Math.PI * 2;
        B(0.006, 0.006, 0.056, BLACK, Math.cos(a) * 0.023, Math.sin(a) * 0.023, 0, ud.cyl).rotation.z = a;
      }
      B(0.006, 0.02, 0.01, F, 0.004, 0.011, -0.04, ud.crane);           // crane arm
      ud.hammer = part(0, 0.058, 0.04);
      B(0.008, 0.026, 0.012, BLACK, 0, 0.011, 0.004, ud.hammer);
      B(0.012, 0.006, 0.014, BLACK, 0, 0.024, 0.01, ud.hammer);          // spur
      B(0.033, 0.11, 0.05, M('#1f1d1b'), 0, -0.045, 0.05).rotation.x = -0.3;   // rubber grip
      B(0.007, 0.028, 0.05, F, 0, -0.006, 0.0);                          // trigger guard
      eject.position.set(0, cy, cz + 0.03);
      muzzle.position.set(0, 0.055, -0.245);
      fore.set(-0.02, -0.06, 0.03);
      break;
    }
    // ---------------------------------------------------------------- SMGs
    case 'mp7': {
      const P = M('#2a2b2e');
      B(0.05, 0.055, 0.24, P, 0, 0.05, -0.08);                           // upper receiver
      B(0.044, 0.04, 0.18, P, 0, 0.012, -0.05);                          // lower
      rail(0.26, 0.082, -0.08, 6);
      B(0.024, 0.022, 0.016, BLACK, 0, 0.098, 0.03);                     // flip-up sights
      B(0.012, 0.024, 0.012, BLACK, 0, 0.098, -0.19);
      C(0.011, 0.07, BLACK, 0, 0.05, -0.235);
      C(0.014, 0.025, BLACK, 0, 0.05, -0.275);
      B(0.026, 0.07, 0.03, P, 0, -0.03, -0.17).rotation.x = 0.25;       // folding fore grip
      B(0.034, 0.12, 0.045, P, 0, -0.06, 0.0).rotation.x = -0.12;       // grip / mag well
      B(0.008, 0.026, 0.06, BLACK, 0, -0.01, -0.05);
      for (const s of [-1, 1]) B(0.006, 0.006, 0.16, STEEL, s * 0.018, 0.04, 0.12);   // retracted stock rods
      B(0.05, 0.06, 0.012, P, 0, 0.035, 0.2);
      mag = part(0, -0.11, 0.0);
      B(0.026, 0.13, 0.034, DGRAY, 0, -0.06, 0.006, mag).rotation.x = -0.12;
      B(0.029, 0.012, 0.038, BLACK, 0, -0.125, 0.014, mag).rotation.x = -0.12;
      bolt = B(0.04, 0.01, 0.014, BLACK, 0, 0.072, 0.045);              // T charging handle
      eject.position.set(0.03, 0.06, -0.06);
      muzzle.position.set(0, 0.05, -0.29);
      fore.set(0, -0.03, -0.17);
      break;
    }
    case 'mp5sd': {
      B(0.048, 0.06, 0.24, BLACK, 0, 0.05, -0.08);                       // receiver
      B(0.03, 0.012, 0.22, DGRAY, 0, 0.085, -0.08);                      // top ridge
      B(0.042, 0.035, 0.12, POLY, 0, 0.005, 0.01);                       // trigger group
      B(0.034, 0.1, 0.045, POLY, 0, -0.055, 0.04).rotation.x = -0.3;    // grip
      B(0.008, 0.03, 0.07, POLY, 0, -0.025, -0.005);                     // paddle trigger guard
      B(0.036, 0.03, 0.045, BLACK, 0, 0.01, -0.09);                      // mag well
      C(0.024, 0.3, M('#202124', 'metal'), 0, 0.05, -0.36, g, 14);       // integral suppressor
      C(0.025, 0.012, DGRAY, 0, 0.05, -0.51, g, 14);
      C(0.025, 0.012, DGRAY, 0, 0.05, -0.215, g, 14);
      C(0.009, 0.1, BLACK, 0, 0.088, -0.25);                             // cocking tube
      B(0.03, 0.02, 0.02, BLACK, 0, 0.1, 0.02);                          // drum rear sight
      B(0.02, 0.03, 0.02, BLACK, 0, 0.1, -0.2);                          // front sight hood
      const st = B(0.04, 0.07, 0.2, POLY, 0, 0.03, 0.17); st.rotation.x = 0.08;   // fixed stock
      B(0.044, 0.085, 0.015, BLACK, 0, 0.02, 0.275);
      mag = part(0, -0.005, -0.09);
      B(0.026, 0.09, 0.04, DGRAY, 0, -0.045, 0, mag).rotation.x = 0.15;  // curved mag
      B(0.025, 0.08, 0.038, DGRAY, 0, -0.12, -0.022, mag).rotation.x = 0.42;
      bolt = part(-0.026, 0.088, -0.19);
      B(0.02, 0.01, 0.01, STEEL, -0.008, 0, 0, bolt).rotation.y = -0.4; // cocking handle (left, front)
      eject.position.set(0.03, 0.06, -0.06);
      muzzle.position.set(0, 0.05, -0.52);
      fore.set(0, 0.0, -0.3);
      ud.suppressed = true;
      break;
    }
    case 'ump45': {
      const P = M('#2c2d30');
      B(0.056, 0.085, 0.3, P, 0, 0.04, -0.1);                            // boxy receiver
      rail(0.26, 0.087, -0.1, 5);
      B(0.022, 0.03, 0.02, BLACK, 0, 0.1, 0.03);
      B(0.026, 0.035, 0.02, P, 0, 0.1, -0.23);                           // front sight hood
      C(0.012, 0.06, BLACK, 0, 0.055, -0.28);
      B(0.034, 0.1, 0.045, P, 0, -0.06, 0.04).rotation.x = -0.25;       // grip
      B(0.01, 0.03, 0.08, P, 0, -0.02, -0.01);                           // trigger guard
      B(0.03, 0.02, 0.2, P, 0, 0.06, 0.15);                              // skeleton stock
      B(0.03, 0.02, 0.17, P, 0, 0.0, 0.17).rotation.x = -0.25;
      B(0.035, 0.11, 0.03, P, 0, 0.02, 0.26);
      mag = part(0, -0.005, -0.1);
      B(0.03, 0.17, 0.05, DGRAY, 0, -0.085, -0.01, mag).rotation.x = 0.08;   // wide straight .45 mag
      B(0.033, 0.014, 0.054, BLACK, 0, -0.17, -0.018, mag).rotation.x = 0.08;
      bolt = B(0.03, 0.012, 0.012, STEEL, -0.035, 0.065, -0.18);        // charging handle (left)
      eject.position.set(0.03, 0.06, -0.04);
      muzzle.position.set(0, 0.055, -0.31);
      fore.set(0, -0.005, -0.2);
      break;
    }
    case 'p90': {
      const P = M('#2b2c2e'), P2 = M('#3a3b3d');
      B(0.06, 0.07, 0.36, P, 0, 0.03, -0.02);                            // main body
      B(0.058, 0.13, 0.08, P, 0, 0.0, 0.17);                             // butt
      B(0.05, 0.03, 0.14, P2, 0, -0.06, -0.08);                          // thumb-hole floor
      B(0.05, 0.075, 0.035, P2, 0, -0.03, -0.17);                        // front of the support loop
      B(0.034, 0.09, 0.04, P2, 0, -0.04, 0.06).rotation.x = -0.1;       // grip
      B(0.04, 0.045, 0.08, P, 0, 0.032, -0.24);                          // barrel housing
      C(0.011, 0.06, BLACK, 0, 0.035, -0.3);
      C(0.014, 0.03, BLACK, 0, 0.035, -0.335);
      B(0.03, 0.035, 0.06, BLACK, 0, 0.11, 0.07);                        // ring sight
      const lens = C(0.011, 0.004, M('#5a7a5a', 'glass'), 0, 0.115, 0.039, g, 10); lens.renderOrder = 1;
      mag = part(0, 0.077, -0.04);                                       // translucent top mag
      B(0.03, 0.012, 0.28, BRASS, 0, -0.001, 0, mag);
      const mm = B(0.05, 0.022, 0.3, M('#6f6a52', 'glass'), 0, 0.0, 0, mag); mm.renderOrder = 2;
      B(0.052, 0.012, 0.03, BLACK, 0, 0.0, 0.15, mag);                   // mag latch end
      bolt = B(0.012, 0.012, 0.02, STEEL, -0.034, 0.03, -0.17);         // cocking handle
      eject.position.set(0.0, -0.04, 0.04);
      muzzle.position.set(0, 0.035, -0.35);
      fore.set(0, -0.04, -0.14);
      ud.magDir = new THREE.Vector3(0, 1, 0.35).normalize();
      ud.magHand = new THREE.Vector3(-0.01, 0.06, 0.05);
      break;
    }
    case 'bizon': {
      B(0.05, 0.07, 0.28, DGRAY, 0, 0.035, -0.06);                       // AK-type receiver
      B(0.046, 0.02, 0.24, M('#44464b', 'metal'), 0, 0.078, -0.05);      // dust cover
      B(0.03, 0.02, 0.04, BLACK, 0, 0.095, -0.17);                       // rear sight
      B(0.044, 0.03, 0.12, POLY, 0, 0.06, -0.26);                        // upper handguard
      C(0.011, 0.2, BLACK, 0, 0.045, -0.3);
      B(0.022, 0.045, 0.03, BLACK, 0, 0.065, -0.38);                     // front sight block
      C(0.015, 0.04, BLACK, 0, 0.045, -0.42);
      B(0.035, 0.11, 0.05, POLY, 0, -0.065, 0.03).rotation.x = -0.3;    // grip
      B(0.008, 0.03, 0.07, BLACK, 0, -0.025, -0.03);
      B(0.012, 0.012, 0.22, DGRAY, 0, 0.05, 0.2);                        // folding stock
      B(0.012, 0.012, 0.23, DGRAY, 0, 0.0, 0.2).rotation.x = -0.2;
      B(0.04, 0.09, 0.015, DGRAY, 0, 0.025, 0.31);
      mag = part(0, -0.022, -0.2);                                       // helical tube mag under the barrel
      C(0.03, 0.3, M('#2a2b2d'), 0, 0, -0.06, mag, 14);
      for (let i = 0; i < 5; i++) C(0.032, 0.01, BLACK, 0, 0, 0.06 - i * 0.055, mag, 14);
      C(0.024, 0.02, DGRAY, 0, 0, -0.22, mag, 14);
      bolt = B(0.03, 0.016, 0.022, STEEL, 0.035, 0.05, -0.1);
      eject.position.set(0.03, 0.06, -0.06);
      muzzle.position.set(0, 0.045, -0.44);
      fore.set(0, -0.03, -0.27);
      ud.magDir = new THREE.Vector3(0, -1, -0.3).normalize();
      ud.magHand = new THREE.Vector3(0, -0.04, -0.06);
      break;
    }
    // ---------------------------------------------------------------- shotguns
    case 'xm1014': {
      B(0.056, 0.08, 0.26, M('#2f3034', 'metal'), 0, 0.025, -0.04);       // receiver
      B(0.03, 0.035, 0.02, BLACK, 0, 0.08, 0.06);                        // ghost-ring rear sight
      C(0.015, 0.48, BLACK, 0, 0.05, -0.41);                             // barrel
      C(0.015, 0.4, BLACK, 0, 0.012, -0.37);                             // mag tube
      B(0.04, 0.06, 0.02, BLACK, 0, 0.03, -0.57);                        // barrel clamp
      B(0.016, 0.03, 0.016, BLACK, 0, 0.075, -0.62);                     // front sight
      B(0.06, 0.05, 0.2, POLY, 0, 0.005, -0.27);                         // fixed fore-end
      for (let i = 0; i < 4; i++) B(0.062, 0.006, 0.01, BLACK, 0, 0.005, -0.33 + i * 0.04);
      B(0.034, 0.1, 0.045, POLY, 0, -0.065, 0.06).rotation.x = -0.3;    // pistol grip
      B(0.008, 0.03, 0.07, BLACK, 0, -0.02, 0.0);
      C(0.015, 0.16, BLACK, 0, 0.03, 0.17);                              // stock tube
      B(0.042, 0.085, 0.14, POLY, 0, 0.012, 0.27);                       // collapsible stock
      B(0.046, 0.1, 0.015, BLACK, 0, 0.005, 0.345);
      bolt = B(0.02, 0.014, 0.03, STEEL, 0.034, 0.03, -0.05);           // charging handle
      eject.position.set(0.032, 0.035, -0.04);
      muzzle.position.set(0, 0.05, -0.66);
      fore.set(0, -0.015, -0.28);
      ud.semi = true;
      break;
    }
    case 'mag7': {
      B(0.06, 0.09, 0.22, M('#3a3b3e', 'metal'), 0, 0.03, -0.06);        // receiver
      B(0.03, 0.014, 0.18, BLACK, 0, 0.08, -0.06);                       // top rib
      C(0.016, 0.24, BLACK, 0, 0.05, -0.29);                             // barrel
      C(0.019, 0.02, BLACK, 0, 0.05, -0.42);
      B(0.04, 0.12, 0.055, POLY, 0, -0.065, 0.0).rotation.x = -0.12;    // grip = mag well
      B(0.008, 0.03, 0.06, BLACK, 0, -0.02, -0.06);
      for (const s of [-1, 1]) B(0.01, 0.018, 0.2, DGRAY, s * 0.022, 0.05, 0.14);   // stock arms
      B(0.05, 0.1, 0.02, POLY, 0, 0.03, 0.245);                          // butt plate
      pump = part(0, 0.005, -0.27);
      B(0.064, 0.062, 0.14, POLY, 0, 0, 0, pump);
      B(0.032, 0.05, 0.03, POLY, 0, -0.05, -0.03, pump).rotation.x = 0.2; // pump fore grip
      for (let i = 0; i < 4; i++) B(0.066, 0.006, 0.008, BLACK, 0, 0.012, -0.05 + i * 0.03, pump);
      mag = part(0, -0.11, 0.0);
      B(0.034, 0.14, 0.05, DGRAY, 0, -0.06, 0.006, mag).rotation.x = -0.12;   // box mag in the grip
      B(0.037, 0.014, 0.054, BLACK, 0, -0.13, 0.014, mag).rotation.x = -0.12;
      eject.position.set(0.032, 0.04, -0.06);
      muzzle.position.set(0, 0.05, -0.43);
      fore.set(0, -0.015, -0.27);
      break;
    }
    case 'sawedoff': {
      B(0.056, 0.08, 0.22, M('#3d3e42', 'metal'), 0, 0.03, -0.03);       // receiver
      C(0.017, 0.22, BLACK, 0, 0.05, -0.25);                             // cut-down barrel
      C(0.02, 0.012, DGRAY, 0, 0.05, -0.36);
      C(0.014, 0.2, BLACK, 0, 0.015, -0.23);                             // mag tube
      pump = part(0, 0.005, -0.22);
      B(0.064, 0.055, 0.13, WOOD, 0, 0, 0, pump);                        // wooden pump
      for (let i = 0; i < 4; i++) B(0.066, 0.005, 0.008, WOOD2, 0, 0.0, -0.045 + i * 0.03, pump);
      B(0.04, 0.11, 0.05, WOOD, 0, -0.06, 0.05).rotation.x = -0.45;     // pistol grip stub
      B(0.046, 0.065, 0.08, WOOD2, 0, 0.0, 0.1);
      B(0.042, 0.016, 0.055, BLACK, 0, -0.112, 0.075).rotation.x = -0.45;
      B(0.008, 0.03, 0.06, BLACK, 0, -0.02, -0.01);
      B(0.01, 0.006, 0.02, STEEL, 0, 0.07, -0.34);                       // bead
      eject.position.set(0.032, 0.035, -0.05);
      muzzle.position.set(0, 0.05, -0.37);
      fore.set(0, -0.015, -0.22);
      break;
    }
    // ---------------------------------------------------------------- machine guns
    case 'negev': case 'm249': {
      const neg = id === 'negev';
      const body = neg ? DGRAY : M('#2c2d2f', 'metal');
      B(0.062, 0.085, neg ? 0.34 : 0.3, body, 0, 0.04, -0.06);           // receiver
      ud.cover = part(0, 0.083, -0.2);                                    // feed cover, hinged at the front
      B(0.058, 0.022, 0.22, M('#3b3d41', 'metal'), 0, 0.011, 0.11, ud.cover);
      rail(0.18, 0.026, 0.11, 4, ud.cover);
      B(0.02, 0.03, 0.02, BLACK, 0, 0.04, 0.2, ud.cover);                // rear sight
      if (neg) {
        B(0.066, 0.06, 0.2, POLY, 0, 0.03, -0.33);                       // handguard
        for (let i = 0; i < 4; i++) B(0.068, 0.012, 0.03, BLACK, 0, 0.035, -0.4 + i * 0.045);
        C(0.013, 0.3, BLACK, 0, 0.05, -0.56);
        C(0.018, 0.06, BLACK, 0, 0.05, -0.73);
        C(0.01, 0.18, DGRAY, 0, 0.018, -0.5);                            // gas tube
        B(0.014, 0.04, 0.012, BLACK, 0, 0.09, -0.33);                    // carry handle
        B(0.016, 0.016, 0.1, POLY, 0, 0.115, -0.33);
        B(0.012, 0.04, 0.012, BLACK, 0, 0.08, -0.68);                    // front sight
        for (const s of [-1, 1]) B(0.01, 0.01, 0.22, BLACK, s * 0.013, 0.0, -0.55);   // folded bipod
        B(0.04, 0.03, 0.2, POLY, 0, 0.06, 0.2);                          // skeleton stock
        B(0.04, 0.02, 0.18, POLY, 0, 0.0, 0.22).rotation.x = -0.25;
        B(0.045, 0.11, 0.03, POLY, 0, 0.03, 0.31);
      } else {
        B(0.068, 0.05, 0.16, POLY, 0, 0.02, -0.28);                      // handguard
        for (let i = 0; i < 4; i++) B(0.07, 0.006, 0.012, BLACK, 0, 0.02, -0.34 + i * 0.04);
        B(0.03, 0.01, 0.2, DGRAY, 0, 0.075, -0.42);                      // heat shield
        C(0.014, 0.42, BLACK, 0, 0.05, -0.55);
        C(0.017, 0.05, BLACK, 0, 0.05, -0.78);
        B(0.03, 0.05, 0.04, BLACK, 0, 0.025, -0.52);                     // gas block
        C(0.011, 0.18, DGRAY, 0, 0.015, -0.44);
        B(0.016, 0.016, 0.13, BLACK, 0, 0.11, -0.42);                    // carry handle
        for (const dz of [-0.37, -0.47]) B(0.012, 0.03, 0.012, BLACK, 0, 0.09, dz);
        B(0.012, 0.04, 0.012, BLACK, 0, 0.08, -0.72);
        B(0.03, 0.02, 0.03, BLACK, 0, 0.022, -0.54);                     // bipod hinge
        for (const s of [-1, 1]) B(0.01, 0.01, 0.24, BLACK, s * 0.012, 0.012, -0.67);
        const st = B(0.05, 0.1, 0.25, POLY, 0, 0.02, 0.22); st.rotation.x = 0.08;
        B(0.054, 0.12, 0.02, BLACK, 0, 0.0, 0.345);
      }
      B(0.035, 0.11, 0.05, POLY, 0, -0.065, 0.04).rotation.x = -0.3;    // grip
      B(0.008, 0.03, 0.07, BLACK, 0, -0.025, -0.02);
      mag = part(-0.005, -0.004, -0.13);                                  // ammo box on the left/below
      B(0.075, 0.13, 0.12, neg ? M('#3b3f33', 'paint') : M('#4a4a3a', 'cloth'), -0.02, -0.07, 0, mag);
      B(0.079, 0.014, 0.124, DGRAY, -0.02, -0.005, 0, mag);
      B(0.012, 0.02, 0.05, BLACK, -0.06, -0.06, 0, mag);                 // box handle
      ud.belt = belt(-0.035, -0.012, -0.13);
      bolt = B(0.02, 0.016, 0.03, STEEL, 0.036, 0.04, -0.15);           // charging handle (right)
      eject.position.set(0.034, 0.02, -0.05);
      muzzle.position.set(0, 0.05, neg ? -0.76 : -0.81);
      fore.set(0, -0.005, neg ? -0.33 : -0.28);
      ud.magDir = new THREE.Vector3(-0.25, -1, 0).normalize();
      ud.magHand = new THREE.Vector3(-0.03, -0.11, 0.0);
      break;
    }
    // ---------------------------------------------------------------- rifles
    case 'sg553': {
      const R = M('#2b2c2e', 'metal');
      B(0.054, 0.08, 0.3, R, 0, 0.03, -0.1);                             // receiver
      B(0.06, 0.06, 0.18, POLY, 0, 0.035, -0.34);                        // handguard
      for (let i = 0; i < 3; i++) B(0.062, 0.01, 0.03, BLACK, 0, 0.04, -0.4 + i * 0.05);
      C(0.01, 0.16, DGRAY, 0, 0.072, -0.4);                              // gas piston tube
      C(0.011, 0.24, BLACK, 0, 0.04, -0.5);
      C(0.014, 0.05, BLACK, 0, 0.04, -0.64);
      B(0.02, 0.04, 0.02, BLACK, 0, 0.07, -0.5);                         // front sight
      rail(0.2, 0.074, -0.1, 0);
      scope(0.115, -0.08, 0.15, 0.016, 0.023);                           // compact scope
      B(0.034, 0.1, 0.045, POLY, 0, -0.07, 0.03).rotation.x = -0.3;
      B(0.008, 0.028, 0.07, BLACK, 0, -0.03, -0.04);
      B(0.03, 0.03, 0.22, POLY, 0, 0.04, 0.17);                          // side-folding skeleton stock
      B(0.03, 0.02, 0.2, POLY, 0, -0.01, 0.18).rotation.x = -0.18;
      B(0.04, 0.1, 0.03, POLY, 0, 0.02, 0.28);
      mag = part(0, -0.01, -0.15);
      const amber = M('#6b5536');
      B(0.03, 0.1, 0.065, amber, 0, -0.05, 0, mag).rotation.x = 0.15;   // curved polymer mag
      B(0.029, 0.09, 0.06, amber, 0, -0.13, -0.025, mag).rotation.x = 0.42;
      bolt = B(0.03, 0.014, 0.02, STEEL, 0.035, 0.05, -0.12);
      eject.position.set(0.03, 0.06, -0.1);
      muzzle.position.set(0, 0.04, -0.67);
      fore.set(0, 0.005, -0.34);
      break;
    }
    case 'aug': {
      const GR = M('#55603f', 'polymer');
      B(0.064, 0.09, 0.3, GR, 0, 0.0, 0.08);                             // bullpup stock shell
      B(0.06, 0.08, 0.04, GR, 0, 0.0, 0.245);
      B(0.07, 0.1, 0.012, BLACK, 0, 0.0, 0.27);                          // butt pad
      B(0.058, 0.06, 0.13, GR, 0, 0.02, -0.12);                          // front body
      B(0.034, 0.1, 0.045, GR, 0, -0.065, 0.0).rotation.x = -0.2;       // grip
      B(0.03, 0.1, 0.03, GR, 0, -0.07, -0.085);                          // full-hand trigger guard
      B(0.03, 0.02, 0.12, GR, 0, -0.12, -0.03);
      C(0.013, 0.32, BLACK, 0, 0.03, -0.34);                             // barrel
      C(0.016, 0.05, BLACK, 0, 0.03, -0.52);
      B(0.026, 0.08, 0.03, GR, 0, -0.025, -0.24).rotation.x = 0.3;      // folding fore grip
      B(0.036, 0.03, 0.22, BLACK, 0, 0.065, -0.04);                      // optic housing
      C(0.02, 0.17, BLACK, 0, 0.1, -0.04, g, 14);                        // integrated scope
      C(0.021, 0.04, BLACK, 0, 0.1, -0.145, g, 14, 0.027);
      C(0.023, 0.03, BLACK, 0, 0.1, 0.06, g, 14);
      const lens = C(0.023, 0.004, M('#2a4a7a', 'glass'), 0, 0.1, -0.166, g, 14); lens.renderOrder = 1;
      mag = part(0, -0.02, 0.1);
      const mm = B(0.03, 0.15, 0.06, M('#3a3d38', 'glass'), 0, -0.075, 0, mag); mm.rotation.x = 0.08; mm.renderOrder = 2;
      B(0.033, 0.014, 0.064, BLACK, 0, -0.152, -0.006, mag).rotation.x = 0.08;
      bolt = B(0.012, 0.014, 0.03, STEEL, -0.034, 0.05, -0.1);          // cocking handle (left)
      eject.position.set(0.035, 0.03, 0.07);
      muzzle.position.set(0, 0.03, -0.55);
      fore.set(0, -0.03, -0.24);
      break;
    }
    // ---------------------------------------------------------------- semi-auto snipers
    case 'g3sg1': {
      B(0.054, 0.075, 0.36, M('#2a2b2d', 'metal'), 0, 0.035, -0.12);     // receiver
      B(0.026, 0.012, 0.34, DGRAY, 0, 0.078, -0.12);                     // top ridge
      B(0.06, 0.055, 0.22, POLY, 0, 0.03, -0.41);                        // handguard
      C(0.012, 0.3, DGRAY, 0, 0.068, -0.45);                             // cocking tube
      C(0.013, 0.36, BLACK, 0, 0.04, -0.66);
      C(0.016, 0.05, BLACK, 0, 0.04, -0.86);
      scope(0.128, -0.12, 0.28, 0.023, 0.034);
      B(0.034, 0.1, 0.045, POLY, 0, -0.07, 0.03).rotation.x = -0.3;
      B(0.008, 0.028, 0.07, BLACK, 0, -0.03, -0.04);
      B(0.052, 0.09, 0.26, POLY, 0, 0.005, 0.22);                         // stock
      B(0.042, 0.03, 0.12, POLY, 0, 0.062, 0.2);                         // cheek riser
      B(0.06, 0.13, 0.02, BLACK, 0, 0.01, 0.36);
      mag = part(0, -0.005, -0.15);
      B(0.03, 0.12, 0.07, DGRAY, 0, -0.06, 0, mag).rotation.x = 0.1;
      B(0.033, 0.014, 0.075, BLACK, 0, -0.12, -0.006, mag).rotation.x = 0.1;
      bolt = part(-0.02, 0.068, -0.36);
      B(0.03, 0.01, 0.012, STEEL, -0.012, 0, 0, bolt).rotation.y = -0.3;
      eject.position.set(0.03, 0.06, -0.1);
      muzzle.position.set(0, 0.04, -0.89);
      fore.set(0, 0.0, -0.41);
      ud.semi = true;
      break;
    }
    case 'scar20': {
      const TAN = M('#8b7d5c', 'paint');
      B(0.056, 0.06, 0.4, TAN, 0, 0.06, -0.16);                          // upper receiver
      rail(0.46, 0.094, -0.18, 8);
      for (const s of [-1, 1]) B(0.006, 0.03, 0.16, BLACK, s * 0.031, 0.05, -0.28);   // side rails
      B(0.05, 0.05, 0.18, BLACK, 0, 0.005, -0.05);                       // lower receiver
      C(0.014, 0.36, BLACK, 0, 0.055, -0.54);
      C(0.019, 0.06, BLACK, 0, 0.055, -0.75);                            // muzzle brake
      scope(0.155, -0.13, 0.3, 0.024, 0.035);
      B(0.034, 0.1, 0.045, BLACK, 0, -0.07, 0.04).rotation.x = -0.3;
      B(0.008, 0.028, 0.07, BLACK, 0, -0.03, -0.03);
      B(0.05, 0.08, 0.22, TAN, 0, 0.04, 0.17);                           // folding stock
      B(0.04, 0.03, 0.12, BLACK, 0, 0.095, 0.18);                        // cheek piece
      B(0.055, 0.12, 0.02, BLACK, 0, 0.02, 0.29);
      mag = part(0, -0.02, -0.12);
      B(0.032, 0.13, 0.07, BLACK, 0, -0.065, 0, mag).rotation.x = 0.06;
      B(0.035, 0.014, 0.074, DGRAY, 0, -0.13, -0.004, mag).rotation.x = 0.06;
      bolt = B(0.03, 0.014, 0.016, STEEL, -0.035, 0.07, -0.27);         // charging handle (left)
      eject.position.set(0.03, 0.07, -0.08);
      muzzle.position.set(0, 0.055, -0.78);
      fore.set(0, 0.02, -0.28);
      ud.semi = true;
      break;
    }
    case 'knife': {
      // everything lives in one group so the view model can spin the knife in the hand (draw / inspect)
      // without spinning the hand: the long (Z) axis through the handle is the spin axis
      const k = ud.blade = part(0, 0, 0);
      const RUB = M('#1e1f21', 'rubber'), BL = M('#c9ced4', 'steel'), EDGE = M('#eef1f4', 'steel'), DARK = M('#55595f', 'metal');
      // rubber handle with finger grooves (side profile)
      const hp = [[-0.022, 0.0125], [0.0, 0.0135], [0.012, 0.011], [0.024, 0.0135], [0.036, 0.0112], [0.048, 0.0135], [0.06, 0.0115], [0.072, 0.0135], [0.086, 0.0145], [0.092, 0.01],
        [0.092, -0.012], [0.086, -0.0155], [0.072, -0.0145], [0.06, -0.0125], [0.048, -0.0145], [0.036, -0.0122], [0.024, -0.0145], [0.012, -0.012], [0.0, -0.0145], [-0.022, -0.0135]];
      S(hp, 0.024, RUB, 0, 0, 0, k, 0.004);
      C(0.0115, 0.006, DARK, 0, 0, 0.095, k, 12);                          // pommel cap
      B(0.012, 0.036, 0.01, DARK, 0, -0.002, -0.026, k);                    // guard
      // blade: straight spine, clip point, curved belly; ground edge as a second, thinner layer
      const bp = [[-0.03, 0.013], [-0.17, 0.013], [-0.2, 0.009], [-0.225, -0.002], [-0.205, -0.011], [-0.17, -0.016], [-0.06, -0.016], [-0.03, -0.012]];
      const blade = S(bp, 0.0055, BL, 0, 0.002, 0, k, 0.0012);
      const ep = [[-0.045, -0.009], [-0.17, -0.009], [-0.204, -0.004], [-0.224, -0.002], [-0.205, -0.0125], [-0.17, -0.0175], [-0.06, -0.0175], [-0.045, -0.014]];
      S(ep, 0.0032, EDGE, 0, 0.002, 0, k, 0.0008);
      B(0.0062, 0.004, 0.09, DARK, 0, 0.009, -0.1, k);                       // fuller groove
      if (!hq) blade.material = new THREE.MeshPhongMaterial({ color: '#c8ccd2', shininess: 80, specular: '#ffffff' });
      muzzle.position.set(0, 0, -0.24);
      fore.set(-0.02, -0.06, 0.03);
      break;
    }
    case 'c4': {
      B(0.16, 0.08, 0.22, M('#6b6a3f', 'paint'), 0, 0, 0);
      B(0.08, 0.01, 0.06, M('#1b2b1b', 'glass'), 0.02, 0.045, -0.04);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) B(0.014, 0.008, 0.012, M('#c7c7b5'), -0.05 + c * 0.02, 0.044, 0.03 + r * 0.02);
      B(0.05, 0.012, 0.04, M('#cc2222'), -0.04, 0.045, 0.1);
      for (let i = 0; i < 3; i++) C(0.012, 0.22, ['#c33', '#33c', '#cc3'][i], -0.06 + i * 0.06, 0.042, 0, g, 6);
      muzzle.position.set(0, 0, -0.12);
      fore.set(-0.06, -0.03, 0.02);
      break;
    }
    case 'hegrenade': case 'flashbang': case 'smokegrenade': case 'molotov': case 'incgrenade': {
      buildNade(id, g, M, B, C);
      muzzle.position.set(0, 0.08, 0);
      fore.set(-0.04, 0.0, 0.0);
      break;
    }
    default: {
      // unknown id: borrow a model of the same class, or a plain block
      const fb = FALLBACK[WEAPONS[id] && WEAPONS[id].type];
      if (fb && fb !== id) return buildGun(fb, hq, merge);
      B(0.05, 0.08, 0.4, BLACK, 0, 0, -0.1); muzzle.position.set(0, 0, -0.32);
    }
  }
  g.add(muzzle); g.add(eject);
  Object.assign(g.userData, { muzzle, eject, mag, bolt, slide, pump, fore });
  if (mag) mag.userData.home = mag.position.clone();
  if (bolt) bolt.userData.home = bolt.position.clone();
  if (slide) slide.userData.home = slide.position.clone();
  if (ud.carrier) ud.carrier.userData.home = ud.carrier.position.clone();
  if (pump) pump.userData.home = pump.position.clone();
  if (!ud.grip) {
    // older models: the pistol grip is the raked, upright block under the receiver
    for (const m of g.children) {
      const dm = m.isMesh && m.geometry.userData.dims;
      if (!dm || m === bolt || dm[1] < 0.08 || dm[1] > 0.14 || dm[1] < dm[2] * 1.6 || m.position.y > -0.02) continue;
      if (m.rotation.x > -0.05 || m.rotation.x < -0.5) continue;
      ud.grip = { y: m.position.y, z: m.position.z, rx: m.rotation.x, w: dm[0], h: dm[1], d: dm[2] };
      break;
    }
  }
  if (merge) {
    const keep = new Set([bolt, slide, pump, mag, ud.carrier, ud.rag, ud.pin, ud.cover, ud.belt, ud.blade, ud.pHammer, ud.nade].filter(Boolean));
    const moving = [...g.children].filter(o => keep.has(o));
    const merger = hq ? mergeStatic : mergeStaticLQ;
    for (const o of moving) g.remove(o);
    merger(g);
    for (const o of moving) g.add(o);
    // the moving assemblies are rigid inside: merge their parts too (mag, slide, pump, MG cover / belt, knife, revolver, hammer, grenade body)
    for (const o of [mag, slide, pump, bolt, ud.carrier, ud.cover, ud.belt, ud.blade, ud.crane, ud.cyl, ud.hammer, ud.pHammer, ud.nade]) if (o && !o.isMesh) merger(o);
    // third person: the gun's shadow comes from its biggest merged piece only (the receiver / barrel / stock block), the small
    // parts and the moving ones cast none (High preset: player shadows are a simplified outline)
    if (!hq) {
      let best = null, br = -1, any = null, ar = -1;   // (a direct child first; a knife / grenade has all its parts in a sub-group)
      g.traverse(o => { if (!o.isMesh) return; o.castShadow = false; const s = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); if (o.parent === g && s.radius > br) { br = s.radius; best = o; } if (s.radius > ar) { ar = s.radius; any = o; } });
      if (best || any) (best || any).castShadow = true;
    }
  }
  return g;
}

// ---- gun templates: every gun is built once per (id, quality) and cloned per use. A clone shares the template's geometry
// and materials (no new GPU buffers, no rebuild on every weapon switch); its own transforms and userData (moving parts,
// muzzle / eject points, home positions) are fresh copies, so animating one never touches another.
const gunTemplates = new Map();
function cloneNode(src, map) {
  const ud = src.userData; src.userData = {};   // (Object3D.copy would JSON-copy it: userData holds Object3D references)
  let c;
  if (src.isMesh && src.constructor === THREE.Mesh) { c = new THREE.Mesh(src.geometry, src.material); c.copy(src, false); }
  else c = src.clone(false);
  src.userData = ud;
  map.set(src, c);
  for (const ch of src.children) c.add(cloneNode(ch, map));
  return c;
}
function remapUD(v, map) {
  if (v === null || typeof v !== 'object') return v;
  if (v.isObject3D) return map.get(v) || v;
  if (v.isVector3 || v.isVector2 || v.isEuler || v.isQuaternion || v.isColor || v.isMatrix4) return v.clone();
  if (Array.isArray(v)) return v.map(x => remapUD(x, map));
  if (v.constructor === Object) { const o = {}; for (const k in v) o[k] = remapUD(v[k], map); return o; }
  return v;   // geometry / material / texture references stay shared
}
export function cloneGun(t) {
  const map = new Map(), g = cloneNode(t, map);
  for (const [s, c] of map) c.userData = remapUD(s.userData, map);
  return g;
}
function gunTemplate(id, hq) {
  const key = (hq ? 'h:' : 'l:') + id;
  let t = gunTemplates.get(key);
  if (!t) {
    t = buildGun(id, hq, true);
    t.updateMatrixWorld(true);
    t.traverse(o => { if (o.isMesh) o.geometry.userData.cached = true; });   // shared by every clone: never disposed by a user
    gunTemplates.set(key, t);
  }
  return t;
}
// a ready gun: hq = the first-person view-model build (PBR), else the cheap third-person / dropped / thrown model
export function gunInstance(id, hq = false) { return cloneGun(gunTemplate(id, hq)); }
export function hasGunTemplate(id, hq = false) { return gunTemplates.has((hq ? 'h:' : 'l:') + id); }
// build the template now (warm-up), without making a clone
export function warmGun(id, hq = false) { return gunTemplate(id, hq); }

// the whole grenade lives in one sub-group (userData.nade) so the view model can toss it in the hand on the draw
function buildNade(id, g, M, B, C) {
  const n = new THREE.Group(); g.add(n); g.userData.nade = n;
  const fuse = () => {
    const f = new THREE.Group(); f.position.y = 0.05; n.add(f);
    C(0.011, 0.025, M('#8e9297', 'steel'), 0, 0.0, 0, f).rotation.x = 0;
    const spoon = B(0.012, 0.075, 0.006, M('#9da2a7', 'steel'), 0.016, -0.03, 0, f); spoon.rotation.z = -0.12;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0025, 6, 14), M('#c0c4c8', 'steel'));
    ring.position.set(-0.018, 0.005, 0); ring.rotation.y = Math.PI / 2; f.add(ring);
    g.userData.pin = ring;
  };
  if (id === 'hegrenade') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), M('#4b5320', 'paint'));
    b.scale.y = 1.15; n.add(b);
    for (let i = 0; i < 3; i++) C(0.0345 * Math.cos((i - 1) * 0.6), 0.004, M('#3c4219', 'paint'), 0, (i - 1) * 0.02, 0, n).rotation.x = 0;
    fuse();
  } else if (id === 'molotov') {
    const glass = M('#6d5a2a', 'glass');
    C(0.03, 0.1, glass, 0, 0, 0, n, 14).rotation.x = 0;
    C(0.012, 0.05, glass, 0, 0.07, 0, n, 10).rotation.x = 0;
    C(0.026, 0.06, M('#b56a1c', 'glass'), 0, -0.015, 0, n, 12).rotation.x = 0;   // fuel
    const rag = B(0.02, 0.05, 0.02, M('#cbb68b', 'cloth'), 0, 0.105, 0, n); rag.rotation.z = 0.3;
    g.userData.rag = rag;
  } else {
    const col = id === 'flashbang' ? '#6f7f8c' : id === 'smokegrenade' ? '#7a7f73' : '#5f5f5f';
    const band = id === 'flashbang' ? '#e8e8e0' : id === 'smokegrenade' ? '#9fb36a' : '#c0392b';
    C(0.027, 0.1, M(col, 'paint'), 0, 0, 0, n, 14).rotation.x = 0;
    C(0.0275, 0.018, M(band, 'paint'), 0, 0.02, 0, n, 14).rotation.x = 0;
    if (id === 'smokegrenade') for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      B(0.008, 0.008, 0.004, M('#222'), Math.cos(a) * 0.027, -0.03, Math.sin(a) * 0.027, n).rotation.y = -a;
    }
    fuse();
  }
}

// ------------------------------------------------------------------ characters
// Both teams are darker and more saturated than the sand and plaster they stand against: Ts rust and black, CTs blue.
const LOOK = {
  T: { shirt: '#6a3020', vest: '#26211d', pants: '#3a342e', head: '#211d1b', skin: '#c08a60', accent: '#a8321f', boot: '#1c1815', pack: '#3a3127', scarf: '#8e2a1c', glove: '#1d1a18' },
  CT: { shirt: '#24508c', vest: '#16202f', pants: '#26374f', head: '#c69c74', skin: '#c69c74', accent: '#8fb4dd', boot: '#14161a', pack: '#18263a', scarf: '#22344d', glove: '#111418' },
};

// Every rigid part of a character (torso, head, thigh, shin, upper arm, forearm) is ONE mesh: its boxes are
// baked into a single vertex-coloured geometry that is built once per team and shared by all instances,
// so a player costs ~10 draw calls and a few hundred triangles, and creates no geometry of its own.
// The material separates characters from the map whatever is behind them (playerContrast, a graphics setting): a team-coloured rim,
// strongest where the body stands in shade, a little fill light in the darks, and half the distance haze of the map.
const bodyBoost = { value: 1 };
export function setPlayerContrast(on) { bodyBoost.value = on ? 1 : 0; }
function bodyMaterial(rim) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBoost = bodyBoost; sh.uniforms.uRim = { value: new THREE.Color(rim) };
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uBoost;\nuniform vec3 uRim;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
  float rimF = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 2.6 );
  float sunLit = clamp( dot( reflectedLight.directDiffuse, vec3( 2.2 ) ), 0.0, 1.0 );
  outgoingLight += uBoost * ( uRim * rimF * mix( 0.42, 0.12, sunLit ) + diffuseColor.rgb * 0.12 );
#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix(', 'fogFactor *= 1.0 - 0.5 * uBoost;\n\tgl_FragColor.rgb = mix('));
  };
  return m;
}
const bodyMats = { T: bodyMaterial('#ffb066'), CT: bodyMaterial('#8fc4ff') };
// the same, glowing: a player under spawn protection (emissive is only a uniform, no second shader to compile)
const safeMats = { T: bodyMaterial('#ffb066'), CT: bodyMaterial('#8fc4ff') };
for (const k in safeMats) safeMats[k].emissive.set('#5f8f9c');
const partCache = new Map();
const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pe = new THREE.Euler(), _pp = new THREE.Vector3(), _p1 = new THREE.Vector3(1, 1, 1), _pc = new THREE.Color();
// a closed, smooth-shaded skin over horizontal rings [y, half-width, half-depth, z of the centre = 0], bottom to top;
// pow 2 = ellipses, higher = squarer
function loft(rings, seg = 14, pow = 2.5) {
  const pos = [], idx = [], n = rings.length, e = 2 / pow;
  const ring = ([y, w, d, cz = 0]) => { for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c) * Math.abs(c) ** e * w, y, Math.sign(s) * Math.abs(s) ** e * d + cz); } };
  for (const r of rings) ring(r);
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) {
    const a = k * seg + i, b = k * seg + (i + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  for (const [k, up] of [[0, false], [n - 1, true]]) {   // caps, with their own vertices: a crisp edge
    const o = pos.length / 3; ring(rings[k]);
    const m = pos.length / 3; pos.push(0, rings[k][0], rings[k][3] || 0);
    for (let i = 0; i < seg; i++) { const a = o + i, b = o + (i + 1) % seg; if (up) idx.push(m, b, a); else idx.push(m, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function bakedPart(key, fn, sx = BULK, sy = 1) {
  let geo = partCache.get(key);
  if (geo) return geo;
  const pos = [], nor = [], col = [];
  const add = (g0, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = g0.toNonIndexed();
    g.applyMatrix4(_pm.compose(_pp.set(x, y, z), _pq.setFromEuler(_pe.set(rx, ry, rz)), _p1));
    _pc.set(color);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(_pc.r, _pc.g, _pc.b); }
    g.dispose(); g0.dispose();
  };
  const B = (w, h, d, c, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  const C = (rt, rb, h, c, x, y, z, rx, ry, rz, seg = 10) => add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz);
  const L = (c, rings, x = 0, y = 0, z = 0, o = {}) => add(loft(rings, o.seg, o.pow), c, x, y, z, o.rx, o.ry, o.rz);
  // a box with rounded edges (r)
  const R = (w, h, d, c, x, y, z, rx, ry, rz, r = Math.min(w, h, d) * 0.3) => add(loft([[-h / 2, w / 2 - r, d / 2 - r], [-h / 2 + r, w / 2, d / 2], [h / 2 - r, w / 2, d / 2], [h / 2, w / 2 - r, d / 2 - r]], 16, 6), c, x, y, z, rx, ry, rz);
  fn(B, C, L, R);
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.scale(sx, sy, sx);
  geo.computeBoundingSphere();
  partCache.set(key, geo);
  return geo;
}
// part geometry (local origin = joint, limbs hang along -Y; torso origin = hips, head origin = neck), sized to the hitbox
// capsules of shared/body.js
function torsoGeo(team) {
  const K = LOOK[team], ct = team === 'CT';
  return bakedPart(team + 'torso', (B, C, L, R) => {
    L(K.pants, [[-0.13, 0.1, 0.1], [-0.08, 0.165, 0.125], [0.0, 0.178, 0.13], [0.06, 0.17, 0.125]]);                                  // pelvis
    L(K.shirt, [[0.04, 0.165, 0.12], [0.16, 0.165, 0.12], [0.3, 0.195, 0.135], [0.45, 0.235, 0.14], [0.54, 0.235, 0.125], [0.6, 0.165, 0.095], [0.635, 0.085, 0.075]]);   // trunk
    L(ct ? '#0e1218' : '#17130f', [[0.02, 0.18, 0.136], [0.065, 0.18, 0.136]]);                                                       // belt
    R(0.05, 0.036, 0.014, '#a89a6a', 0, 0.042, -0.139);                                                                               // buckle
    L(K.vest, [[0.1, 0.175, 0.135], [0.13, 0.182, 0.146], [0.3, 0.202, 0.16], [0.47, 0.2, 0.162], [0.53, 0.175, 0.145], [0.555, 0.15, 0.125]], 0, 0, 0, { pow: 3.4 });   // vest
    for (const s of [-1, 1]) L(K.vest, [[0.5, 0.04, 0.145], [0.59, 0.038, 0.115], [0.618, 0.034, 0.08]], s * 0.115, 0, 0, { seg: 10, pow: 4 });    // shoulder straps
    L(ct ? K.vest : K.scarf, [[0.585, 0.105, 0.1], [0.625, 0.1, 0.098], [0.665, 0.082, 0.085], [0.69, 0.07, 0.075]]);                 // collar / scarf
    if (ct) {
      for (const x of [-0.115, 0, 0.115]) { R(0.1, 0.13, 0.05, '#1f2f47', x, 0.27, -0.172); R(0.1, 0.028, 0.056, '#2c4467', x, 0.335, -0.173); }   // mag pouches + flaps
      R(0.05, 0.1, 0.04, '#0b0d11', -0.145, 0.46, -0.17); B(0.012, 0.13, 0.012, '#0b0d11', -0.16, 0.57, -0.165);                      // radio + antenna
      R(0.13, 0.042, 0.014, '#e8ecf0', 0.06, 0.455, -0.166);                                                                          // name tape
      R(0.07, 0.17, 0.1, '#0c0f13', 0.2, -0.09, -0.01);                                                                               // holster
      R(0.28, 0.3, 0.09, K.pack, 0, 0.36, 0.185); R(0.2, 0.12, 0.05, '#101a29', 0, 0.28, 0.235);                                      // assault pack
      R(0.2, 0.05, 0.012, '#e8ecf0', 0, 0.44, 0.231);                                                                                 // back patch
    } else {
      for (let i = 0; i < 4; i++) R(0.075, 0.14, 0.05, '#4a3a28', -0.129 + i * 0.086, 0.26, -0.17, 0.05);                             // chest rig: AK mags
      R(0.36, 0.03, 0.05, K.accent, 0, 0.345, -0.158);
      R(0.07, 0.11, 0.08, '#2e261d', 0.195, -0.04, 0.03); C(0.036, 0.036, 0.14, '#4d5640', -0.2, -0.05, 0.03);                        // hip pouch, canteen
      R(0.3, 0.32, 0.12, K.pack, 0, 0.33, 0.195); R(0.22, 0.13, 0.05, '#2c251d', 0, 0.26, 0.26);                                      // rucksack
      C(0.055, 0.055, 0.32, '#5b4a33', 0, 0.525, 0.185, 0, 0, Math.PI / 2, 12);                                                       // bedroll
    }
  });
}
function headGeo(team) {
  const K = LOOK[team], ct = team === 'CT';
  return bakedPart(team + 'head', (B, C, L, R) => {
    L(ct ? K.skin : K.head, [[-0.03, 0.062, 0.068, 0.01], [0.03, 0.07, 0.082, 0], [0.06, 0.088, 0.108, -0.008], [0.12, 0.104, 0.12], [0.18, 0.108, 0.124], [0.24, 0.1, 0.116], [0.285, 0.066, 0.08], [0.3, 0.02, 0.025]]);
    if (ct) {
      L('#1a2436', [[0.02, 0.074, 0.086, 0], [0.055, 0.093, 0.114, -0.008], [0.105, 0.108, 0.126, -0.002], [0.12, 0.106, 0.122]]);    // face mask up to the nose
      L(K.scarf, [[0.165, 0.128, 0.142, 0.012], [0.18, 0.138, 0.154, 0.01], [0.235, 0.138, 0.154, 0.008], [0.285, 0.114, 0.128, 0.005], [0.315, 0.07, 0.08, 0.004], [0.328, 0.02, 0.022, 0.004]]);   // helmet
      for (const s of [-1, 1]) { R(0.035, 0.09, 0.075, '#131c2a', s * 0.118, 0.125, 0.015); R(0.02, 0.035, 0.11, '#0d1016', s * 0.138, 0.225, 0.005); }   // ear cups, rails
      R(0.17, 0.062, 0.05, '#0d1016', 0, 0.158, -0.112); R(0.15, 0.042, 0.02, '#7fc4e8', 0, 0.158, -0.133);                           // goggles
      R(0.05, 0.05, 0.03, '#0d1016', 0, 0.25, -0.148);                                                                                // NVG mount
    } else {
      R(0.15, 0.042, 0.03, K.skin, 0, 0.158, -0.108);                                                                                 // eye slit
      for (const s of [-1, 1]) { R(0.03, 0.016, 0.012, '#0f0c0a', s * 0.036, 0.157, -0.12); R(0.05, 0.012, 0.012, '#2a1d14', s * 0.038, 0.174, -0.121, 0, 0, s * -0.12); }   // eyes, brows
      L(K.accent, [[0.196, 0.111, 0.127], [0.205, 0.113, 0.13], [0.232, 0.109, 0.126], [0.24, 0.104, 0.121]]);                        // headband
      R(0.03, 0.1, 0.02, K.accent, 0.03, 0.165, 0.128, 0.2, 0, 0.25); R(0.03, 0.085, 0.02, K.accent, -0.01, 0.17, 0.13, 0.25, 0, -0.2);   // its knot
    }
  }, 1.12, 1.05);
}
function thighGeo(team, s) {
  const K = LOOK[team];
  return bakedPart(team + 'thigh' + s, (B, C, L, R) => {
    L(K.pants, [[-0.45, 0.066, 0.075], [-0.38, 0.076, 0.084], [-0.2, 0.092, 0.1], [-0.05, 0.1, 0.108], [0.03, 0.085, 0.095]]);
    R(0.035, 0.14, 0.13, team === 'T' ? '#2f2a25' : '#1e2d43', s * 0.088, -0.23, 0);   // cargo pocket
  });
}
function shinGeo(team) {
  const K = LOOK[team], ct = team === 'CT';
  return bakedPart(team + 'shin', (B, C, L, R) => {
    L(K.pants, [[-0.26, 0.062, 0.07], [-0.16, 0.072, 0.082, 0.008], [-0.06, 0.074, 0.082, 0.004], [0.03, 0.066, 0.074]]);
    L(K.boot, [[-0.4, 0.054, 0.062, 0.004], [-0.3, 0.06, 0.068], [-0.21, 0.07, 0.078, 0.004]]);   // boot shaft
    if (ct) R(0.12, 0.13, 0.05, '#0d1118', 0, -0.01, -0.076);                                     // knee pad
    else L('#241f1a', [[-0.225, 0.072, 0.08, 0.004], [-0.195, 0.074, 0.084, 0.006]]);             // boot top
  });
}
function footGeo(team) {   // (origin = the ankle)
  const K = LOOK[team];
  return bakedPart(team + 'foot', (B, C, L, R) => {
    R(0.108, 0.08, 0.19, K.boot, 0, -0.018, -0.03, 0, 0, 0, 0.03); R(0.106, 0.062, 0.13, K.boot, 0, -0.026, -0.13, 0, 0, 0, 0.026);
    R(0.114, 0.024, 0.28, '#0c0c0c', 0, -0.057, -0.06, 0, 0, 0, 0.007);                           // sole
  });
}
function upperArmGeo(team) {
  const K = LOOK[team], ct = team === 'CT';
  return bakedPart(team + 'uarm', (B, C, L) => {
    L(K.shirt, [[-0.33, 0.05, 0.052], [-0.2, 0.06, 0.063], [-0.06, 0.07, 0.074], [0.025, 0.062, 0.068], [0.06, 0.035, 0.04]]);
    if (ct) L(K.vest, [[-0.11, 0.074, 0.08], [-0.02, 0.079, 0.084], [0.045, 0.064, 0.07], [0.068, 0.034, 0.038]]);   // shoulder armour
    else L(K.accent, [[-0.17, 0.066, 0.069], [-0.125, 0.069, 0.072]]);                                               // arm band
  });
}
function foreArmGeo(team) {
  const K = LOOK[team], ct = team === 'CT';
  return bakedPart(team + 'farm', (B, C, L, R) => {
    L(ct ? K.shirt : K.skin, [[-0.25, 0.036, 0.038], [-0.12, 0.046, 0.048], [0.02, 0.05, 0.052]]);
    if (!ct) L(K.shirt, [[-0.09, 0.057, 0.06], [-0.05, 0.06, 0.063], [0.03, 0.054, 0.057]]);                         // rolled sleeve
    else L(K.vest, [[-0.115, 0.051, 0.054], [-0.02, 0.056, 0.058]]);                                                 // elbow pad
    L(K.glove, [[-0.255, 0.04, 0.042], [-0.225, 0.042, 0.044]]);                                                     // cuff
    R(0.075, 0.11, 0.085, K.glove, 0, -0.3, -0.005); R(0.028, 0.055, 0.035, K.glove, -0.045, -0.285, -0.03);         // glove, thumb
  });
}

// per weapon class: where the shooting hand holds the gun (arm-group space) and its yaw
const HOLD = {
  pistol: [0.13, -0.03, -0.44, 0], dual: [0.12, -0.04, -0.4, 0],
  rifle: [0.14, -0.07, -0.11, 0.1], smg: [0.14, -0.07, -0.13, 0.1], sniper: [0.14, -0.07, -0.11, 0.1], shotgun: [0.14, -0.07, -0.12, 0.1],
  mg: [0.12, -0.12, -0.17, 0.12], knife: [0.14, -0.05, -0.38, 0], grenade: [0.13, -0.05, -0.36, 0], c4: [0.06, -0.14, -0.34, 0],
};
const TWO_HAND = new Set(['rifle', 'smg', 'sniper', 'shotgun', 'mg', 'c4']);
const { LEG1, LEG2, HIP_X, SPLAY, ARM1, SH_X, SH_Y, NECK, CROUCH_TH, CROUCH_HIP, CROUCH_LEAN, KNEEL } = RIG;
const CROUCH_KN = kneeBend(CROUCH_TH, CROUCH_HIP);
const DOWN = new THREE.Vector3(0, -1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
const smooth = (x) => x * x * (3 - 2 * x);
// eased phase helpers (see viewmodel.js): smoothstep, ease-out (reach), ease-in (pull)
const sm = (a, b, x) => smooth(clamp01((x - a) / (b - a)));
const eo = (a, b, x) => { const t = 1 - clamp01((x - a) / (b - a)); return 1 - t * t * t; };
const ei = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t; };
// Reload timing templates shared by the first- and third-person animations: [key, action seconds, hold weight].
// Every action keeps its real-world duration whatever the weapon's reload time (a mag yank is ~0.17 s on an
// MP9 and on an AUG alike); the slack of a long reload is spread over the holds after the keys (weighted), so
// the motion has CS:GO timing — quick decisive moves with real pauses between them — while the whole thing
// still spans W.reload (the sim's reload time is untouched). scheduleReload() turns a template into a table
// of fractions: T[key] = the moment the action ends, T['_' + key] = the moment it starts (end of the hold).
// keys: g grab (catch pressed), o mag out, a hand at the pouch, n fresh mag at the well, s seated, b0 hand on
// the release / handle, u bolt lifted, b1 pulled / pressed, f bolt pushed home, b2 locked / closed, e hand back
// on the fore-end; HK: l0 hand on the handle, l1 handle locked up; MG: feed cover c0..c1, box out0..out1, new
// box new0, seat, belt laid, cover shut s0..s1; tube shotguns: a at the port, b shells done; R8: l lift, c crane
// out, u muzzle up, d dump, p pouch, r loader at the cylinder, i loaded, c1 hand to the side, x snapped shut.
export const RELOAD_TPL = {
  mag: [['g', 0.16, 0.4], ['o', 0.17, 0], ['a', 0.22, 2], ['n', 0.22, 0], ['s', 0.07, 2], ['b0', 0.22, 0.4], ['b1', 0.1, 0.3], ['b2', 0.06, 1], ['e', 0.25, 1.5]],
  magTac: [['g', 0.16, 0.4], ['o', 0.17, 0], ['a', 0.22, 2.5], ['n', 0.22, 0], ['s', 0.07, 2], ['e', 0.2, 2]],
  pistol: [['g', 0.1, 0.2], ['o', 0.12, 0], ['a', 0.2, 1.5], ['n', 0.2, 0], ['s', 0.06, 1], ['b0', 0.16, 0.5], ['b1', 0.06, 0.3], ['b2', 0.05, 0.6], ['e', 0.2, 2]],
  pistolTac: [['g', 0.1, 0.2], ['o', 0.12, 0], ['a', 0.2, 2], ['n', 0.2, 0], ['s', 0.06, 1.5], ['e', 0.18, 2]],
  sniper: [['g', 0.18, 0.4], ['o', 0.2, 0], ['a', 0.25, 2], ['n', 0.25, 0], ['s', 0.08, 1.5], ['b0', 0.25, 0.4], ['u', 0.1, 0.2], ['b1', 0.12, 0.3], ['f', 0.12, 0.2], ['b2', 0.1, 0.8], ['e', 0.3, 2]],
  sniperTac: [['g', 0.18, 0.4], ['o', 0.2, 0], ['a', 0.25, 2.5], ['n', 0.25, 0], ['s', 0.08, 2], ['e', 0.25, 2]],
  hk: [['l0', 0.2, 0], ['l1', 0.1, 0.5], ['g', 0.15, 0.3], ['o', 0.17, 0], ['a', 0.22, 2], ['n', 0.22, 0], ['s', 0.07, 1.5], ['b0', 0.2, 0.4], ['b1', 0.08, 0], ['b2', 0.04, 1], ['e', 0.25, 1.5]],
  mg: [['c0', 0.25, 0], ['c1', 0.15, 0.5], ['out0', 0.25, 0], ['out1', 0.2, 0.3], ['new0', 0.45, 1], ['seat', 0.12, 1], ['belt', 0.3, 0.5], ['s0', 0.2, 0], ['s1', 0.1, 0.5], ['b0', 0.25, 0], ['b1', 0.12, 0.2], ['b2', 0.08, 1], ['e', 0.3, 1.5]],
  tube: [['a', 0.2, 0.3], ['b', 1.68, 0.8], ['b0', 0.2, 0.3], ['b1', 0.12, 0.1], ['b2', 0.1, 1], ['e', 0.25, 1.5]],
  tubeTac: [['a', 0.2, 0.3], ['b', 1.68, 1.5], ['e', 0.25, 2]],
  r8: [['l', 0.15, 0.3], ['c', 0.12, 0.3], ['u', 0.14, 0.2], ['d', 0.1, 0.8], ['p', 0.22, 1.5], ['r', 0.22, 0], ['i', 0.1, 1], ['c1', 0.18, 0.2], ['x', 0.08, 1], ['e', 0.25, 2]],
  // (dual: the holds sit where the guns are in view - the tilt while the empties fall, the fresh mags seated - not in the dip)
  dual: [['g', 0.15, 0.9], ['o', 0.12, 0.2], ['a', 0.3, 1.1], ['n', 0.3, 0.3], ['s', 0.07, 1.2], ['b1', 0.06, 0.6], ['e', 0.25, 1]],
  dualTac: [['g', 0.15, 0.9], ['o', 0.12, 0.2], ['a', 0.3, 1.1], ['n', 0.3, 0.3], ['s', 0.07, 1.4], ['e', 0.25, 1.3]],
};
// the template for a weapon's family (empty reload) and the tactical one (rounds still chambered: no closing step)
export const RELOAD_TAC = { mag: 'magTac', pistol: 'pistolTac', sniper: 'sniperTac', hk: 'magTac', tube: 'tubeTac', dual: 'dualTac' };
// First-person draw (deploy) templates, same format and scheduler as RELOAD_TPL (the view model spreads them over
// the weapon's deploy time, so the sim's switch timing is untouched): r weapon raised; b0 support hand on the
// handle / slide / bolt; u bolt lifted; b1 handle / slide / bolt / pump pulled back (R8: cylinder rolled); f bolt
// pushed home; b2 released / locked / shoved forward (R8: hammer touched); e hand back home. Dual Berettas:
// b1 the twirl. Grenades: t tossed up, c caught. Knife: f the flourish (flip / twirl / reverse-grip turn).
export const DRAW_TPL = {
  rack: [['r', 0.28, 0.5], ['b0', 0.16, 0.2], ['b1', 0.085, 0.5], ['b2', 0.05, 0.7], ['e', 0.2, 1]],
  rear: [['r', 0.26, 0.4], ['b0', 0.23, 0.2], ['b1', 0.085, 0.5], ['b2', 0.05, 0.7], ['e', 0.24, 1]],   // AR T-handle: a longer reach back over the receiver
  hk: [['r', 0.28, 0.5], ['b0', 0.15, 0.1], ['b1', 0.09, 0.8], ['b2', 0.05, 0.6], ['e', 0.2, 1]],
  pistol: [['r', 0.19, 0.4], ['b0', 0.11, 0.1], ['b1', 0.065, 0.3], ['b2', 0.045, 0.6], ['e', 0.15, 1]],
  r8: [['r', 0.2, 0.3], ['b0', 0.12, 0.1], ['b1', 0.22, 0.2], ['b2', 0.08, 0.4], ['e', 0.15, 1]],
  dual: [['r', 0.24, 0.3], ['b1', 0.2, 0.3], ['e', 0.14, 1]],
  bolt: [['r', 0.27, 0.4], ['b0', 0.22, 0.1], ['u', 0.07, 0.1], ['b1', 0.1, 0.25], ['f', 0.09, 0.1], ['b2', 0.07, 0.4], ['e', 0.24, 1]],
  pump: [['r', 0.28, 0.6], ['b1', 0.1, 0.3], ['b2', 0.09, 0.6], ['e', 0.12, 1]],
  nade: [['r', 0.18, 0.2], ['t', 0.13, 0], ['c', 0.11, 0.3], ['e', 0.11, 1]],
  knife: [['r', 0.12, 0.1], ['f', 0.2, 0.2], ['e', 0.07, 1]],
  c4: [['r', 0.32, 1]],
};
export function scheduleReload(tpl, dur, out) {
  let act = 0, wsum = 0;
  for (const s of tpl) { act += s[1]; wsum += s[2]; }
  const span = dur * 0.97, scale = act > span ? span / act : 1, slack = Math.max(0, span - act) / (wsum || 1);
  let t = 0;
  for (const s of tpl) { out['_' + s[0]] = t / dur; t += s[1] * scale; out[s[0]] = t / dur; t += slack * s[2]; }
  return out;
}
const eio = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const jolt = (a, d, x) => { if (x < a || x > a + d) return 0; const u = (x - a) / d; return Math.exp(-u * 4) * Math.sin(u * Math.PI * 2.5); };

// two-bone arm IK in torso space (shared/body.js armJoints): writes the upper arm / forearm (relative) quaternions, no allocation
const _arm = [0, 0, 0, 0, 0, 0];
function solveArm(upper, fore, side, tx, ty, tz) {
  const [ex, ey, ez, hx, hy, hz] = armJoints(side, tx, ty, tz, _arm);
  upper.quaternion.setFromUnitVectors(DOWN, _a.set(ex, ey, ez).normalize());
  _qa.setFromUnitVectors(DOWN, _b.set(hx - ex, hy - ey, hz - ez).normalize());
  fore.quaternion.copy(_qa).premultiply(_qb.copy(upper.quaternion).invert());
}

export class PlayerModel {
  constructor(team, name, showName) {
    this.root = new THREE.Group();
    this.team = team;
    this.build(team);
    this.phase = 0; this.dead = false; this.deadT = 0; this.weapon = null; this.atk = null;
    this.cr = 0; this.dcr = 0; this.hand = [0.31, 0.02, -0.04, -0.31, 0.02, -0.04]; this.t = Math.random() * 10; this.flinch = 0; this.hp = 100; this.push = null; this.pushHs = false;
    this.drawT = 1; this.deploy = 0.5; this.shotT = 9; this.rl = -1; this.rlEmpty = true; this.rel = 'none'; this.lh = new THREE.Vector3(-0.31, 0.02, -0.04);
    this.RLE = scheduleReload(RELOAD_TPL.mag, 2.5, {}); this.RLT = scheduleReload(RELOAD_TPL.magTac, 2.5, {}); this.sec = 0.4;   // reload phase tables (empty / tactical), fractions per second
    this.name = name;
    if (showName) this.setInfo('', 100);
  }
  build(team) {
    this.skin = []; this.safe = false;
    const part = (geo, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, bodyMats[team]); this.skin.push(m);
      m.position.set(x, y, z); m.castShadow = true; parent.add(m);
      return m;
    };
    const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const r = this.root;
    this.body = grp(r); this.body.scale.setScalar(BODY);   // death stagger moves this, the root stays on the sim position
    this.hips = grp(this.body, 0, STAND_HIP, 0);
    this.legL = grp(this.hips, -HIP_X, 0, 0); this.legR = grp(this.hips, HIP_X, 0, 0);
    this.shinL = grp(this.legL, 0, -LEG1, 0); this.shinR = grp(this.legR, 0, -LEG1, 0);
    part(thighGeo(team, -1), this.legL); part(thighGeo(team, 1), this.legR);
    part(shinGeo(team), this.shinL); part(shinGeo(team), this.shinR);
    this.footL = grp(this.shinL, 0, -LEG2, 0); this.footR = grp(this.shinR, 0, -LEG2, 0);
    part(footGeo(team), this.footL); part(footGeo(team), this.footR);
    this.torso = grp(this.body, 0, STAND_HIP, 0);
    this.chest = part(torsoGeo(team), this.torso);
    this.head = grp(this.torso, 0, NECK, 0);
    part(headGeo(team), this.head);
    // arms: shoulders are joints on the torso, solved by IK onto the hand targets; `arms` (aim group, pivot at
    // the shoulder line) carries the weapon and is pitched with the view
    this.upL = grp(this.torso, -SH_X, SH_Y, 0); this.upR = grp(this.torso, SH_X, SH_Y, 0);
    this.foL = grp(this.upL, 0, -ARM1, 0); this.foR = grp(this.upR, 0, -ARM1, 0);
    part(upperArmGeo(team), this.upL); part(upperArmGeo(team), this.upR);
    part(foreArmGeo(team), this.foL); part(foreArmGeo(team), this.foR);
    this.arms = grp(this.torso, 0, SH_Y, 0);
    this.gunMount = grp(this.arms, 0.14, -0.07, -0.13);
    this.c4back = null;   // the C4 on the back: built the first time this player carries it (c4Back)
    this.hold = HOLD.rifle; this.twoHand = true; this.gripY = -0.05; this.gripZ = 0.03; this.fore = null; this.magP = null;
  }
  c4Back(show) {
    if (show && !this.c4back) {
      const c = this.c4back = gunInstance('c4');
      c.position.set(0, 0.32, 0.3 * BULK); c.rotation.x = Math.PI / 2;
      c.traverse(o => { o.castShadow = false; });
      this.torso.add(c);
    }
    if (this.c4back) this.c4back.visible = show;
  }
  setSafe(on) {   // spawn protection
    if (on === this.safe) return;
    this.safe = on;
    for (const m of this.skin) m.material = (on ? safeMats : bodyMats)[this.team];
  }
  // teammate label: name, what they bought (gun / armour / kit) and a health bar
  setInfo(gear, hp) {
    const key = gear + '|' + hp;
    if (this.labelKey === key) return;
    this.labelKey = key;
    if (!this.label) {
      this.labelCanvas = document.createElement('canvas'); this.labelCanvas.width = 256; this.labelCanvas.height = 80;
      const tex = new THREE.CanvasTexture(this.labelCanvas); tex.colorSpace = THREE.SRGBColorSpace;
      this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      this.label.scale.set(1.8, 0.56, 1); this.label.position.y = 2.36 * BODY; this.label.renderOrder = 10;
      this.root.add(this.label);
    }
    const c = this.labelCanvas, g = c.getContext('2d'), col = this.team === 'T' ? '#ffcf6b' : '#8cc7ff';
    g.clearRect(0, 0, c.width, c.height);
    g.textAlign = 'center';
    g.font = 'bold 26px Arial';
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(this.name, 129, 27);
    g.fillStyle = col; g.fillText(this.name, 128, 26);
    if (gear) {
      let fs = 19;
      g.font = `bold ${fs}px Arial`;
      while (g.measureText(gear).width > 246 && fs > 11) g.font = `bold ${--fs}px Arial`;
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(gear, 129, 51);
      g.fillStyle = '#f1ead8'; g.fillText(gear, 128, 50);
    }
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(68, 62, 120, 9);
    g.fillStyle = hp > 50 ? '#7be07a' : hp > 25 ? '#f0c35a' : '#ff5a4a'; g.fillRect(70, 64, 116 * Math.max(0, hp) / 100, 5);
    this.label.material.map.needsUpdate = true;
  }
  // free what is per instance (the body geometry is shared and stays)
  dispose() {
    if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); this.label = null; }
  }
  attack(heavy) { this.atk = { t: 0, heavy, dur: heavy ? 0.7 : 0.35, dir: (this.atkDir = -(this.atkDir || 1)) }; }
  // the killing shot came from direction (dx, dz) (killer -> victim, world XZ): the body falls that way
  deathInfo(dx, dz, headshot) {
    const l = Math.hypot(dx, dz);
    if (l > 1e-3) this.push = { x: dx / l, z: dz / l };
    this.pushHs = !!headshot;
  }
  setWeapon(id) {
    if (this.weapon === id) return;
    const first = this.weapon === null;
    this.weapon = id;
    if (this.gun) this.gunMount.remove(this.gun);
    if (this.gun2) { this.gunMount.remove(this.gun2); this.gun2 = null; }
    this.gun = gunInstance(id);
    this.gunMount.add(this.gun);
    this.wtype = gunType(id);
    // Dual Berettas: a second pistol in the left hand
    if (isDual(id)) {
      this.gun2 = gunInstance(id);
      this.gun2.position.set(-0.27, 0, 0.1);
      this.gun2.rotation.y = -0.12;
      this.gunMount.add(this.gun2);
    }
    const ud = this.gun.userData;
    this.hold = HOLD[this.gun2 ? 'dual' : this.wtype] || HOLD.rifle;
    this.twoHand = !this.gun2 && TWO_HAND.has(this.wtype);
    this.gripY = ud.grip ? ud.grip.y : -0.05; this.gripZ = ud.grip ? ud.grip.z : 0.03;
    this.fore = ud.fore || null; this.magP = ud.mag ? ud.mag.position : null;
    // animated parts and how an empty reload closes the action: slide release, bolt-action cycle, pump, charging handle
    this.mag = ud.mag || null; this.magDir = ud.magDir || DOWN; this.bolt = ud.bolt || null; this.slide = ud.slide || null; this.pump = ud.pump || null;
    this.boltAction = this.wtype === 'sniper' && !ud.semi && !!this.bolt;
    this.rel = this.gun2 ? 'none' : this.slide ? 'slide' : this.boltAction ? 'bolt' : this.pump ? 'pump' : this.bolt ? 'rack' : 'none';
    this.tube = this.wtype === 'shotgun' && !this.mag;   // shell-by-shell loader
    // reload phase tables for this weapon's reload time (same templates as the first-person view: same rhythm)
    const W = WEAPONS[id], dur = (W && W.reload) || 2.5;
    const tp = this.tube ? 'tube' : this.wtype === 'pistol' ? 'pistol' : this.rel === 'bolt' ? 'sniper' : 'mag';
    this.RLE = scheduleReload(RELOAD_TPL[tp], dur, {}); this.RLT = scheduleReload(RELOAD_TPL[RELOAD_TAC[tp]], dur, {}); this.sec = 1 / dur;
    // draw: the gun comes up over the weapon's deploy time (not on the first sighting of a player)
    this.drawT = first ? 1 : 0; this.deploy = (W && W.deploy) || 0.5;
    this.shotT = 9; this.rl = -1;
  }
  // a shot was fired (sim 'shot' event): drives the bolt / pump / slide cycle
  shot() { this.shotT = 0; }
  muzzleWorld(v, left) {
    const g = left && this.gun2 ? this.gun2 : this.gun;
    return g ? g.userData.muzzle.getWorldPosition(v) : this.root.getWorldPosition(v).add(new THREE.Vector3(0, 1.4 * BODY, 0));
  }
  // gun-mount space point -> torso space
  mountPt(x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.gunMount.matrix).applyMatrix4(this.arms.matrix); }

  update(dt, st) {
    // st: {speed, crouch, pitch, alive, c4, reload (0..1 or -1), primed, hp, y}
    if (!st.alive) { this.updateDead(dt, st); return; }
    if (this.dead) this.revive();
    this.t += dt;
    const sp = Math.min(1, st.speed / (5.5 * MOVE));
    this.phase += dt * (st.speed * 1.9 / BODY * (1 + 0.5 * this.cr) + 0.01);   // (shorter, quicker steps in a crouch)
    const ph = this.phase, sph = Math.sin(ph), cph = Math.cos(ph);
    this.cr += ((st.crouch ? 1 : 0) - this.cr) * Math.min(1, dt * 12);
    const cr = this.cr;
    this.body.scale.setScalar(BODY + (CROUCH_BODY - BODY) * cr);
    // hit flinch: a drop in health
    if (st.hp !== undefined) { if (st.hp < this.hp - 0.5) this.flinch = 1; this.hp = st.hp; }
    this.flinch = Math.max(0, this.flinch - dt * 3.5);
    const fl = this.flinch * this.flinch;
    const br = Math.sin(this.t * 1.7) * (1 - sp);   // breathing, idle only

    // legs: thigh swing + knee that lifts on the forward swing, deep knee bend when crouched
    const gait = Math.min(1, st.speed / (5.5 * MOVE * (1 - 0.48 * cr)));   // (1 = the top speed of the stance: a crouch-walk strides too)
    const sw = sph * 0.55 * gait * (1 - 0.25 * cr);
    const raise = 0.25 * gait * cr;   // (on the move the thighs are carried higher, so the knees clear the floor)
    // (standing still in a crouch the left knee is up and the right one near the floor; on the move the legs even out)
    const kneel = KNEEL * cr * Math.max(0, 1 - sp * 2.5), lift = sp * (1 - cr) + 0.5 * gait * cr;
    const hipY = STAND_HIP + (CROUCH_HIP - STAND_HIP) * cr, thL = CROUCH_TH * cr + raise + kneel, thR = CROUCH_TH * cr + raise - kneel;
    const knL = kneeBend(thL + sw * cr, hipY) + lift * (0.15 + 0.95 * Math.max(0, cph)), knR = kneeBend(thR - sw * cr, hipY) + lift * (0.15 + 0.95 * Math.max(0, -cph));
    this.legL.rotation.set(thL + sw, 0, -SPLAY); this.legR.rotation.set(thR - sw, 0, SPLAY);
    this.shinL.rotation.x = -knL; this.shinR.rotation.x = -knR;
    // the feet stay level under a bent leg and roll with the step on the run
    const heel = 1 - 0.45 * sp * (1 - cr);   // (a crouch-walk keeps them flat: rolled, the deep knee drove the toes into the floor)
    this.footL.rotation.x = (knL - thL - sw) * heel; this.footR.rotation.x = (knR - thR + sw) * heel;
    this.hips.position.y = this.torso.position.y = hipY - 0.04 * sp * (1 - cr) * Math.abs(sph);
    this.hips.position.z = this.torso.position.z = hipBack(cr);
    this.hips.rotation.y = -0.1 * sph * sp;

    // torso: counter-rotation to the hips while running, forward lean when crouched, flinch
    const ty = 0.12 * sph * sp, tx = -CROUCH_LEAN * cr - 0.06 * sp * (1 - cr) + fl * 0.16, tz = 0.03 * cph * sp + fl * 0.07;
    this.torso.rotation.set(tx, ty, tz);
    this.chest.scale.y = 1 + br * 0.008;
    this.head.rotation.set(Math.max(-0.9, Math.min(0.9, st.pitch * 0.6)) - tx * 0.6 + fl * 0.25, -ty * 0.5, 0);

    // reload (k = progress): the gun tips down and rolls toward the support hand while it works; whether
    // the mag ran dry is sampled when the reload starts (a tactical reload skips closing the action)
    const k = st.reload >= 0 ? Math.min(1, st.reload) : -1;
    if (k >= 0 && (this.rl < 0 || k < this.rl - 0.12)) this.rlEmpty = st.empty !== false;   // new (or restarted) reload
    this.rl = k;
    const empty = this.rlEmpty, closing = empty && this.rel !== 'none', RL = closing ? this.RLE : this.RLT, sec = this.sec;
    const rk = k < 0 ? 0 : eo(0, RL.g || RL.a, k) * (1 - sm(RL.e - 0.08 * sec, RL.e + 0.14 * sec, k)) * (1 - sm(0.96, 1, k));
    // a right-side charging handle / bolt: the gun rolls the other way while the hand works it
    const flip = closing && (this.rel === 'bolt' || (this.rel === 'rack' && this.bolt.userData.home.x >= 0)) ? eio(RL._b0, RL.b0, k) * (1 - eio(RL._e, RL.e, k)) : 0;
    // the mag slam / handle snap jolts the gun a touch
    const jl = k < 0 || this.tube ? 0 : jolt(RL.s, 0.14 * sec, k) + (closing ? 0.8 * jolt(RL.b2, 0.12 * sec, k) : 0);
    const roll = 0.5 * rk * (1 - flip) - 0.6 * flip;
    this.shotT += dt;
    this.drawT = Math.min(1, this.drawT + dt / Math.max(0.2, this.deploy * 0.8));
    const draw = 1 - Math.pow(1 - this.drawT, 3);
    // knife: sideways slash or a wind-up + forward stab with the whole arm
    let ay = 0, ax = 0;
    if (this.atk) {
      const a = this.atk; a.t += dt;
      const u = Math.min(1, a.t / a.dur);
      if (a.heavy) ax = u < 0.3 ? -0.6 * (u / 0.3) : u < 0.5 ? -0.6 + 1.3 * ((u - 0.3) / 0.2) : 0.7 * (1 - (u - 0.5) / 0.5);
      else ay = a.dir * (u < 0.25 ? 0.6 * (u / 0.25) : 0.6 - 1.4 * Math.min(1, (u - 0.25) / 0.35)) * (1 - Math.max(0, u - 0.6) / 0.4);
      if (u >= 1) this.atk = null;
    }
    const arms = this.arms, gm = this.gunMount, h = this.hold, mg = this.wtype === 'mg';
    arms.position.y = SH_Y + br * 0.002 + 0.012 * sp * Math.abs(cph);
    // the aim group undoes the torso sway so the weapon keeps pointing where the player looks
    arms.rotation.set(st.pitch - tx - ax * 0.6, ay - ty, -tz + 0.02 * sph * sp);
    // the post-shot cycle (bolt-action lift / pull, pump stroke, slide pulse) and the empty-reload closing step
    const s = this.shotT;
    let boltZ = 0, boltRot = 0, pumpZ = 0, slideZ = 0, magOut = 0, magVis = true, lock = 0;
    if (this.boltAction) { const c0 = 0.28; boltRot = sm(c0, c0 + 0.1, s) - sm(c0 + 0.5, c0 + 0.6, s); boltZ = 0.08 * (sm(c0 + 0.12, c0 + 0.25, s) - sm(c0 + 0.32, c0 + 0.45, s)); }
    if (this.pump) pumpZ = 0.08 * (sm(0.25, 0.38, s) - sm(0.42, 0.58, s));
    if (this.slide) slideZ = 0.035 * (s < 0.08 ? Math.sin(s / 0.08 * Math.PI) : 0);
    if (k >= 0 && !this.tube) {
      // a short grasp, a yank, gone; the fresh mag comes up fast and slams home (same keys as the view model)
      if (k < RL.o) magOut = 0.16 * ei(RL._o, RL.o, k);
      else if (k < RL._n) { magOut = 0.16; magVis = false; }
      else if (k < RL._s) magOut = 0.2 - 0.175 * eo(RL._n, RL.n, k);
      else magOut = 0.025 * (1 - ei(RL._s, RL.s, k));
      if (closing) {
        if (this.rel === 'slide') lock = 1 - eo(RL.b1, RL.b1 + 0.04 * sec, k);
        else if (this.rel === 'rack') boltZ = 0.06 * (ei(RL._b1, RL.b1, k) - ei(RL._b2, RL.b2, k));
        else if (this.rel === 'pump') pumpZ = 0.07 * (ei(RL._b1, RL.b1, k) - ei(RL._b2, RL.b2, k));
        else if (this.rel === 'bolt') { boltRot = Math.max(boltRot, ei(RL._u, RL.u, k) - ei(RL._b2, RL.b2, k)); boltZ += 0.08 * (ei(RL._b1, RL.b1, k) - ei(RL._f, RL.f, k)); }   // lift, pull, push, lock
      }
    } else if (k >= 0 && this.tube && closing && this.pump) pumpZ = Math.max(pumpZ, 0.07 * (ei(RL._b1, RL.b1, k) - ei(RL._b2, RL.b2, k)));
    else if (this.rel === 'slide' && st.empty && s > 0.1) lock = 1;   // slide locked back on an empty mag
    if (this.mag) { this.mag.position.copy(this.mag.userData.home).addScaledVector(this.magDir, magOut); this.mag.visible = magVis; }
    if (this.bolt) { this.bolt.position.copy(this.bolt.userData.home); this.bolt.position.z += boltZ; if (this.boltAction) this.bolt.rotation.z = 1.1 * boltRot; }
    if (this.pump) { this.pump.position.copy(this.pump.userData.home); this.pump.position.z += pumpZ; }
    if (this.slide) { this.slide.position.copy(this.slide.userData.home); this.slide.position.z += Math.max(slideZ, 0.03 * lock); }
    // draw: the gun swings up from the hip over the deploy time
    const dr = 1 - draw;
    if (st.primed) { arms.rotation.x = st.pitch + 1.2; gm.position.set(0.18, 0.15, -0.2); gm.rotation.set(0, 0, 0); }
    else {
      gm.position.set(h[0], h[1] - 0.06 * rk - 0.12 * dr - 0.004 * jl, h[2] + 0.04 * dr + 0.012 * jl);
      gm.rotation.set(-0.6 * rk - (mg ? 0.06 : 0) - 1.0 * dr + 0.05 * jl, h[3], roll + 0.3 * dr);
    }
    arms.updateMatrix(); gm.updateMatrix();

    // hands: right on the grip; left on the fore-end / second pistol, else swinging. Reload: the left hand
    // grabs the mag, pulls it, reaches to the belt pouch, brings the fresh one up and seats it, then (empty)
    // racks the handle / releases the slide / cycles the bolt / pumps; shotguns feed shells through the port
    const rt = this.mountPt(0, this.gripY, this.gripZ, _a);
    const rx = rt.x, ry = rt.y, rz = rt.z;
    const home = _c.set(-0.31, 0.03 + 0.03 * Math.abs(sph) * sp, -0.06 + 0.22 * sph * sp);   // free-swinging arm
    const L = _d;
    if (this.gun2) {
      const g2 = this.gun2.position;
      this.mountPt(g2.x, this.gripY, g2.z + this.gripZ, L);
    } else if (this.gun) {
      const f = this.fore;
      if (this.twoHand && f) this.mountPt(f.x, f.y, f.z + (this.pump ? pumpZ : 0), home);   // on the fore-end (rides the pump)
      L.copy(home);
      if (k >= 0 && this.tube) {
        // shells through the loading port under the receiver: a quick dip to the belt, a push, a beat, per shell;
        // then (empty) the pump is racked with the hand on it
        const port = this.mountPt(0, -0.05, -0.08, _b), a = RL.a, b = RL.b, seg = (b - a) / 4;
        if (k < a) L.copy(home).lerp(port, eo(0, a, k));
        else if (k < b) { const f2 = (k - a) / seg - Math.floor((k - a) / seg); const dip = f2 < 0.38 ? eo(0, 0.38, f2) : f2 < 0.48 ? 1 : 1 - ei(0.48, 0.8, f2); L.copy(port); L.y -= 0.12 * dip; L.x -= 0.05 * dip; }
        else if (closing && this.pump) { if (k < RL.b0) L.copy(port).lerp(home, eio(RL._b0, RL.b0, k)); else L.copy(home); }   // home rides the pump
        else L.copy(port).lerp(home, eio(RL._e, RL.e, k));
      } else if (k >= 0 && this.magP) {
        const mp = this.magP, mw = this.mountPt(mp.x, mp.y - 0.07, mp.z, _b);          // hand on the mag (follows it out / in)
        const pouch = _a.set(-0.2, -0.1, 0.06);                                          // belt pouch, left hip
        if (k < RL.g) L.copy(home).lerp(mw, eo(0, RL.g, k));
        else if (k < RL.o) L.copy(mw);
        else if (k < RL.a) L.copy(mw).lerp(pouch, eio(RL._a, RL.a, k));
        else if (k < RL.n) L.copy(pouch).lerp(mw, eo(RL._n, RL.n, k));
        else if (k < RL.s) L.copy(mw);
        else if (!closing) L.copy(mw).lerp(home, eio(RL._e, RL.e, k));
        else {
          let R;
          if (this.rel === 'slide') { const sl = this.slide.userData.home; R = this.mountPt(sl.x - 0.025, sl.y - 0.01, sl.z + 0.06, _a); }
          else if (this.rel === 'pump') { R = this.mountPt(f ? f.x : 0, f ? f.y : 0, (f ? f.z : -0.3) + pumpZ, _a); }
          else { const bh = this.bolt.userData.home; R = this.mountPt(bh.x + (this.rel === 'bolt' ? 0.06 : bh.x < 0 ? -0.02 : 0.02), bh.y + 0.03 * boltRot, bh.z + 0.02 + boltZ, _a); }
          if (k < RL.b0) L.copy(mw).lerp(R, eio(RL._b0, RL.b0, k));
          else if (k < RL.b2) L.copy(R);
          else L.copy(R).lerp(home, eio(RL._e, RL.e, k));
        }
      } else if (this.boltAction && s < 0.95 && f) {
        // bolt cycle after a shot: the support hand works the bolt handle, then returns to the fore-end
        const bh = this.bolt.userData.home, B = this.mountPt(bh.x + 0.06, bh.y + 0.03 * boltRot, bh.z + 0.02 + boltZ, _b);
        const w = eo(0.1, 0.28, s) * (1 - eo(0.78, 0.95, s));
        L.copy(home).lerp(B, w);
      }
    }
    // smooth the support hand a little so phase changes and reload cancels do not snap
    this.lh.lerp(L, Math.min(1, dt * 22));
    const lx = this.lh.x, ly = this.lh.y, lz = this.lh.z;
    solveArm(this.upR, this.foR, 1, rx, ry, rz);
    solveArm(this.upL, this.foL, -1, lx, ly, lz);
    this.hand[0] = rx; this.hand[1] = ry; this.hand[2] = rz; this.hand[3] = lx; this.hand[4] = ly; this.hand[5] = lz;   // where the collapse starts from
    this.dcr = cr;
    this.c4Back(!!st.c4 && this.weapon !== 'c4');
  }
  revive() {
    this.dead = false;
    this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0);
    this.legL.rotation.set(0, 0, 0); this.legR.rotation.set(0, 0, 0); this.hips.rotation.set(0, 0, 0);
    this.gunMount.visible = true;
    this.flinch = 0; this.cr = 0; this.push = null;
    if (this.label) this.label.visible = true;
  }
  // collapse: the knees buckle and the body staggers away from the shot, then falls forward or backwards
  // (the way the bullet pushed it, random without that information), limbs splayed, ends flat on the floor
  updateDead(dt, st) {
    if (!this.dead) {
      this.dead = true; this.deadT = 0;
      let pf, ps;
      if (this.push) {
        const y = this.root.rotation.y;
        pf = this.push.x * -Math.sin(y) + this.push.z * -Math.cos(y);   // along the facing direction
        ps = this.push.x * Math.cos(y) + this.push.z * -Math.sin(y);    // to the right
        if (Math.abs(pf) < 0.2) pf = pf < 0 || (pf === 0 && Math.random() < 0.5) ? -0.2 : 0.2;
      } else { pf = Math.random() < 0.5 ? 0.7 : -0.7; ps = (Math.random() - 0.5) * 0.6; }
      this.push = null;
      this.fd = pf >= 0 ? 1 : -1; this.dpf = pf; this.dps = ps; this.dseed = Math.random();
      this.gunMount.visible = false; if (this.c4back) this.c4back.visible = false;
      if (this.label) this.label.visible = false;
      this.atk = null;
    }
    this.deadT = Math.min(1, this.deadT + dt / (this.pushHs ? 1.0 : 1.3));
    const u = this.deadT, fd = this.fd, sd = this.dseed;
    const e1 = smooth(clamp01(u / 0.4)), x2 = clamp01((u - 0.15) / 0.85), e2 = 1 - Math.pow(1 - x2, 3);
    const c = (this.dcr + (1 - this.dcr) * e1) * (1 - 0.8 * e2);   // starts from the crouch pose the player died in
    const thc = CROUCH_TH * c, knc = CROUCH_KN * c;
    // legs flop up / back (never into the floor: that is the forward-swing side when lying face down)
    this.legL.rotation.set(thc - fd * 0.4 * e2 * sd, 0, -0.16 * e2 * (0.5 + sd));
    this.legR.rotation.set(thc - fd * 0.4 * e2 * (1 - sd), 0, 0.22 * e2 * (1.5 - sd));
    this.shinL.rotation.x = -knc * (0.8 + 0.4 * sd); this.shinR.rotation.x = -knc * (1.2 - 0.4 * sd);
    this.footL.rotation.x = this.footR.rotation.x = -0.5 * e2 + (knc - thc) * (1 - e2);   // (limp, toes stretched)
    this.hips.rotation.set(0, 0, 0);
    this.hips.position.y = this.torso.position.y = RIG.ANKLE + LEG1 * Math.cos(thc) + LEG2 * Math.cos(thc - knc);
    this.hips.position.z = this.torso.position.z = hipBack(this.dcr) * (1 - e1);
    this.body.scale.setScalar(BODY + (CROUCH_BODY - BODY) * this.dcr * (1 - e1));
    this.body.position.set(this.dps * 0.3 * e1, 0, -this.dpf * 0.3 * e1).multiplyScalar(BODY);   // (y: see the lift below)
    this.torso.rotation.set(-fd * 0.45 * e1 * (1 - e2) - CROUCH_LEAN * this.dcr * (1 - e1), 0.3 * (sd - 0.5) * e2, this.dps * 0.4 * e2);
    this.head.rotation.set((this.pushHs ? 0.7 * e1 : -fd * 0.3 * e1) * (1 - 0.6 * e2), 0.3 * (0.5 - sd) * e2, 0);
    this.chest.scale.y = 1;
    this.arms.rotation.set(0, 0, 0); this.arms.position.y = SH_Y;
    // arms flop out from the hanging pose
    const k = smooth(clamp01(u / 0.2)), hd = this.hand;   // hands drop from where they were, then flop out
    const rX = hd[0] + (0.31 - hd[0]) * k + (0.25 + 0.1 * sd) * e1, rY = hd[1] + (0.02 - hd[1]) * k + (0.2 - 0.1 * sd) * e1, rZ = hd[2] + (-0.04 - hd[2]) * k - 0.1 * e1;
    const lX = hd[3] + (-0.31 - hd[3]) * k - (0.25 + 0.1 * (1 - sd)) * e1, lY = hd[4] + (0.02 - hd[4]) * k + (0.1 + 0.1 * sd) * e1, lZ = hd[5] + (-0.04 - hd[5]) * k - 0.1 * e1;
    solveArm(this.upR, this.foR, 1, rX, rY, rZ);
    solveArm(this.upL, this.foL, -1, lX, lY, lZ);
    // the fall tips `body` about its feet (root.rotation.x would turn about the world X axis, not the facing)
    this.body.rotation.x = -fd * Math.PI / 2 * 0.985 * e2;
    // lie on the back / chest: lift by how far the rucksack / vest sticks out so nothing sinks into the floor
    this.body.position.y = BODY * e2 * (fd > 0 ? 0.25 : this.team === 'T' ? 0.31 : 0.28);
    this.root.position.y = st.y;
  }
}
