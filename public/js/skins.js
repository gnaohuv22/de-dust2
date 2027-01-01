// Gun finishes (shared/skins.js) painted over the gun models. A finish is a picture, drawn by tools/finishes and saved by tools/bake-skins.mjs
// (finishes.js lists them), laid on the gun from its side in gun space (the shader needs no UVs: the hand-made and the downloaded models have
// quite different ones), so every finish fits every gun. Only the coated parts take it: bare steel, brass, rubber, glass and cloth of the
// hand-made guns keep their material.
import * as THREE from 'three';
import { FINISH } from './finishes.js';

const TILE = 0.44;   // a repeating picture is TILE metres long (and half as high)
const PAINTED = new Set(['metal', 'polymer', 'paint', 'wood', 'blued']);   // guns/materials.js surfaces

const textures = new Map(), paints = new Map(), coming = new Map();   // finish -> [picture, mask] (null: could not be loaded), 'geometry|material|finish' -> material, finish -> promise
const PLAIN = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); PLAIN.needsUpdate = true;
async function picture(f, part) {   // (decoded off the main thread, already upside down as WebGL wants it)
  const res = await fetch(new URL(`../assets/skins/${f}${part}.webp?v=${FINISH[f].v}`, import.meta.url)); if (!res.ok) throw new Error(f + part + ': ' + res.status);
  const t = new THREE.Texture(await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const skinReady = (f) => !f || !FINISH[f] || textures.has(f);
// loads a finish; resolves when guns can wear it (or never will)
export function loadSkin(f) {
  if (skinReady(f)) return Promise.resolve();
  if (!coming.has(f)) coming.set(f, Promise.all([picture(f, ''), FINISH[f].mask ? picture(f, '.m') : PLAIN])
    .then((t) => { t[0].colorSpace = THREE.SRGBColorSpace; textures.set(f, t); }, (e) => { console.warn('skin', f, e); textures.set(f, null); }).then(() => { coming.delete(f); }));
  return coming.get(f);
}
// where the picture lies on a gun: its start and 1 / its size along the gun, then the same upwards. box: the gun's [front z, length, bottom y, height]
function laid(F, [z, len, y, high]) {
  if (F.whole) return new THREE.Vector4(z, 1 / len, y, 1 / high);
  if (!F.cover) return new THREE.Vector4(z, 1 / TILE, y, 2 / TILE);
  const L = Math.max(len, high * 2);
  return new THREE.Vector4(z + (len - L) / 2, 1 / L, y + (high - L / 2) / 2, 2 / L);
}
const takesPaint = (m) => !m.transparent && (m.isMeshStandardMaterial ? PAINTED.has(m.userData.surf) || !!m.metalnessMap : !!m.isMeshLambertMaterial);

// box: as in laid(); at: the mesh's place in the gun
function painted(mesh, base, f, box, at) {
  const key = mesh.geometry.uuid + '|' + base.uuid + '|' + f;
  let m = paints.get(key);
  if (m) return m;
  const F = FINISH[f], ud = base.userData; base.userData = {}; m = base.clone(); base.userData = ud;   // (clone() would write the textures in userData out as JSON)
  const [pic, mask] = textures.get(f), u = { skT: { value: pic }, skN: { value: mask }, skM: { value: at }, skB: { value: laid(F, box) }, skP: { value: new THREE.Vector4(F.metal, F.rough, F.glow || 0, F.pearl || 0) } };
  m.customProgramCacheKey = () => 'gun-skin';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform mat4 skM; varying vec3 vSk;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSk = (skM * vec4(position, 1.0)).xyz;');
    // the sides show the picture as it is, the top, the bottom and the ends go on with it across the width; the gun's own dark and light stays visible through it
    s.fragmentShader = 'uniform sampler2D skT, skN; uniform vec4 skB, skP; varying vec3 vSk;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 skU = vec2((vSk.z + vSk.x * 0.35 - skB.x) * skB.y, (vSk.y + vSk.x * 0.7 - skB.z) * skB.w);
  vec3 skC = texture2D(skT, skU).rgb, skK = texture2D(skN, skU).rgb;
  diffuseColor.rgb = skC * mix(0.5, 1.0, smoothstep(0.0, 0.09, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(skP.y * skK.g + (roughnessFactor - 0.5) * 0.25, 0.12, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = skP.x * skK.r;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (skP.w > 0.0) {
    float skA = 1.0 - abs(dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb *= mix(vec3(1.0), 0.62 + 0.75 * cos(6.2832 * (skA * 1.1 + skU.x * 0.9 + skU.y * 0.5 + vec3(0.0, 0.33, 0.67))), skP.w);
  }
  totalEmissiveRadiance += skC * skC * skP.z * skK.b;`);
  };
  paints.set(key, m);
  return m;
}

// where every mesh of a gun sits while nothing moves, by its (shared) geometry: noted when the gun's template is built (models.js)
export function noteGunSpace(t) {
  const b = new THREE.Box3().setFromObject(t), box = [b.min.z, Math.max(0.05, b.max.z - b.min.z), b.min.y, Math.max(0.05, b.max.y - b.min.y)];
  t.traverse(o => { if (o.isMesh) { o.geometry.userData.skin = { box, at: o.matrixWorld.clone() }; } });
}
const bare = new WeakMap(), wants = new WeakMap();   // mesh -> its own material, gun -> the finish it waits for
// paints a gun of gunInstance() with a finish (at once if it is loaded, else as soon as it is), or takes the paint off (f: '' or nothing). Its materials only: everything else stays as it is
export function paintGun(gun, f) {
  let on = f && FINISH[f]; wants.set(gun, f);
  if (on && !skinReady(f)) { loadSkin(f).then(() => { if (wants.get(gun) === f) paintGun(gun, f); }); on = null; }   // (its own look until the picture is in)
  if (on && !textures.get(f)) on = null;
  gun.traverse((o) => {
    const S = o.isMesh && o.geometry.userData.skin;
    if (!S) return;
    const own = bare.get(o) || o.material;
    if (!on) { o.material = own; return; }
    if (Array.isArray(own) || !takesPaint(own)) return;
    bare.set(o, own); o.material = painted(o, own, f, S.box, S.at);
  });
  return gun;
}
// frees the GPU side (the renderer of a match is gone); the pictures stay and go up again when they are used
export function disposeSkins() { for (const m of paints.values()) m.dispose(); for (const t of textures.values()) for (const x of t || []) x.dispose(); paints.clear(); }
// forgets one finish again (textures and materials): for the small pictures of the menu and the model viewer, which go through all of them.
// (The materials are left to the garbage collector: dispose() would drop the shader program, and the next finish would compile it again.)
export function freeSkin(f) {
  for (const t of textures.get(f) || []) if (t !== PLAIN) t.dispose();
  textures.delete(f);
  for (const k of paints.keys()) if (k.endsWith('|' + f)) paints.delete(k);
}
