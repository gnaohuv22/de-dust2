// The look of the map: which surface every material of de_dust2.mtl gets (public/assets/env/tex, built by tools/bake-map-textures.py from
// CC0 scans, see licenses/environment.txt). Walls and ground are world-projected tiles blended in the shader (stone blocks under worn
// plaster, sand over paving), so no texture stretches and neighbouring faces line up; gates, windows and graffiti lie on top of the wall
// in the map's own texture coordinates. Crates, cornices and the cliff use those coordinates directly.
import * as THREE from 'three';
import { materials } from '../shared/map-mesh.js';

const env = name => new URL(`../assets/env/tex/${name}.webp`, import.meta.url).href;
const GATES = [7, 23, 26, 28, 29, 30], MARKS = [8, 13, 14, 16, 27];
const OBJECTS = { 0: 'trim', 2: 'crate2', 9: 'plank', 11: 'rock', 12: 'crate', 17: 'ply', 20: 'mil', 21: 'miltop', 31: 'miltape' };
const BLOCK_M = 3.05, PLASTER_M = 2.4, SAND_M = 2.6;   // metres per repeat
const kind = id => id === 1 || id === 4 || GATES.includes(id) || MARKS.includes(id) ? 'wall' : [5, 6, 10, 15, 22, 25].includes(id) ? 'ground' : OBJECTS[id] ? 'object' : 'plain';

const names = new Map();   // texture name -> url
for (const n of ['block', 'plaster', 'sand', 'pave']) { names.set(n + '_d', env(n + '_d')); names.set(n + '_n', env(n + '_n')); }
for (const n of Object.values(OBJECTS)) { names.set(n + '_d', env(n + '_d')); names.set(n + '_n', env(n + '_n')); }
for (const id of GATES) names.set(`gate${id}_d`, env(`gate${id}_d`));
for (const id of [...MARKS, 15, 25]) names.set(`mark${id}_d`, env(`mark${id}_d`));
for (const n of ['gate_n', 'window4_d', 'window4_n', 'path', 'sky']) names.set(n, env(n));
for (const id of [3, 18, 19, 24, 32, 33]) names.set(`old${id}`, materials.get(`material_${id}`));   // lamps, signs, hinges: as they were

// Every texture is downloaded and decoded before the menu shows (decode(): Safari would otherwise decode each one on the main thread
// the first time it is drawn)
const imageLoader = new THREE.ImageLoader(), images = new Map();
globalThis.boot?.add(names.size);
await Promise.all([...names].map(async ([name, url]) => {
  const img = await imageLoader.loadAsync(url);
  try { await img.decode?.(); } catch { /* decoded on upload instead */ }
  globalThis.boot?.done('textures');
  images.set(name, img);
}));

const NOISE = `
float mapHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float mapNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mapHash( i ), mapHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( mapHash( i + vec2( 0.0, 1.0 ) ), mapHash( i + 1.0 ), f.x ), f.y );
}`;
const VARY = 'varying float vH;\nvarying vec2 vO;\nvarying vec3 vW;\n';
// aH = height over the ground in front of a wall, uv = metres along the face, uv1 = the map's own texture coordinates
const vertex = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aH;\nattribute vec2 uv1;\n${VARY}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvH = aH; vO = uv1; vW = position;');
};
const WALL_COLOR = `
  vec2 wm = vMapUv * ${BLOCK_M.toFixed(2)};
  vec3 mapCol = texture2D( map, vMapUv ).rgb;
  float n1 = mapNoise( wm * 0.9 ), n2 = mapNoise( wm * 4.3 ), n0 = mapNoise( vW.xz * 0.085 + 3.7 );
  // the plaster has come off near the ground (how far up differs from house to house), along the joints of the stones
  float plEdge = vH - ( 0.35 + 2.3 * n0 * n0 ) + ( n1 - 0.5 ) * 1.1 + ( n2 - 0.5 ) * 0.3 - ( mapCol.g - 0.32 ) * 0.9;
  float plK = smoothstep( -0.015, 0.03, plEdge );
  vec3 plCol = texture2D( uB, wm / ${PLASTER_M.toFixed(2)} ).rgb * ( 0.84 + 0.3 * mapNoise( wm * 0.21 + 11.0 ) );
  plCol *= mix( vec3( 1.13, 1.12, 1.12 ), vec3( 1.2, 1.24, 1.36 ), smoothstep( 0.3, 0.7, mapNoise( vW.xz * 0.045 + 21.0 ) ) );
  mapCol = mix( mapCol * ( 0.95 + 0.2 * n1 ), plCol, plK );
  mapCol *= 1.0 - 0.38 * exp( - plEdge * plEdge * 700.0 );
  mapCol *= mix( 0.7, 1.0, smoothstep( 0.0, 0.6, vH + n2 * 0.18 ) );
  #ifdef OVERLAY
    vec4 ovl = texture2D( uO, vO );
    mapCol = mix( mapCol, ovl.rgb, ovl.a );
  #endif
  diffuseColor.rgb *= mapCol;`;
const GROUND_COLOR = `
  vec2 wm = vMapUv * ${SAND_M.toFixed(2)};
  float n1 = mapNoise( wm * 0.8 ), n2 = mapNoise( wm * 0.13 + 5.0 );
  vec3 mapCol = texture2D( map, vMapUv ).rgb * ( 0.8 + 0.26 * n2 + 0.14 * n1 );
  float plK = 0.0;
  #ifdef PAVE
    vec3 pvCol = texture2D( uB, wm * PAVE ).rgb;
    #ifdef PATH
      float cover = texture2D( uM, vO ).g;
    #else
      float cover = 0.98 - 0.5 * smoothstep( 0.55, 0.95, mapNoise( wm * 0.34 + 2.0 ) );
      pvCol *= 1.22;
    #endif
    plK = smoothstep( 0.34, 0.6, cover + ( pvCol.g - 0.33 ) * 1.1 - ( n1 - 0.4 ) * 0.4 );
    mapCol = mix( mapCol, pvCol * ( 0.88 + 0.24 * n2 ), plK );
  #endif
  #ifdef OVERLAY
    vec4 ovl = texture2D( uO, vO );
    mapCol = mix( mapCol, ovl.rgb, ovl.a );
  #endif
  diffuseColor.rgb *= mapCol;`;
const blendNormal = (scale, overlay) => `
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  ${scale ? `mapN = mix( mapN, texture2D( uBn, ${scale} ).xyz * 2.0 - 1.0, plK );` : ''}
  ${overlay ? 'mapN = mix( mapN, texture2D( uOn, vO ).xyz * 2.0 - 1.0, ovl.a );' : ''}
  mapN.xy *= normalScale;
  normal = normalize( tbn * mapN );
#endif`;

export function mapMaterials(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()), cache = new Map(), made = new Map();
  const tex = (name, metres = 0) => {   // metres: a world-projected tile (uv in metres); 0: the map's own coordinates
    const key = name + metres; if (cache.has(key)) return cache.get(key);
    const t = new THREE.Texture(images.get(name));
    if (/_d$|^old/.test(name)) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy; t.needsUpdate = true;
    if (metres) t.repeat.set(1 / metres, 1 / metres); else t.channel = 1;
    cache.set(key, t); return t;
  };
  const shaded = (map, normalMap, defines, uniforms, color, normal) => {
    const m = new THREE.MeshLambertMaterial({ map, normalMap, shadowSide: THREE.DoubleSide }); m.defines = defines;
    m.onBeforeCompile = sh => {
      for (const [k, v] of Object.entries(uniforms)) sh.uniforms[k] = { value: v };
      vertex(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}${Object.keys(uniforms).map(k => `uniform sampler2D ${k};`).join('\n')}${NOISE}`)
        .replace('#include <map_fragment>', color).replace('#include <normal_fragment_maps>', normal);
    };
    m.customProgramCacheKey = () => color.length + normal + JSON.stringify(defines);
    return m;
  };
  const wall = (over, overN) => shaded(tex('block_d', BLOCK_M), tex('block_n', BLOCK_M), over ? { OVERLAY: 1 } : {},
    { uB: tex('plaster_d', PLASTER_M), uBn: tex('plaster_n', PLASTER_M), ...(over && { uO: tex(over) }), ...(overN && { uOn: tex(overN) }) }, WALL_COLOR, blendNormal(`wm / ${PLASTER_M.toFixed(2)}`, !!overN));
  const ground = (pave, path, over) => shaded(tex('sand_d', SAND_M), tex('sand_n', SAND_M), { ...(pave && { PAVE: (1 / pave).toFixed(4) }), ...(path && { PATH: 1 }), ...(over && { OVERLAY: 1 }) },
    { ...(pave && { uB: tex('pave_d', 1), uBn: tex('pave_n', 1) }), ...(path && { uM: tex('path') }), ...(over && { uO: tex(over) }) }, GROUND_COLOR, blendNormal(pave ? 'wm * PAVE' : '', false));
  const make = (id, part) => {
    const k = kind(id);
    if (id === 43) return ground(3.4, false);   // the roofs, flat and upright (map-mesh.js)
    if (id === 44) return wall();
    if (id === 45) return new THREE.MeshLambertMaterial({ map: tex('plank_d'), normalMap: tex('plank_n'), shadowSide: THREE.DoubleSide });
    if (k === 'wall') return id === 1 ? wall() : id === 4 ? wall('window4_d', 'window4_n') : GATES.includes(id) ? wall(`gate${id}_d`, 'gate_n') : wall(`mark${id}_d`);
    if (id === 10 && part === 'roof') return new THREE.MeshLambertMaterial({ map: tex('plaster_d', PLASTER_M), normalMap: tex('plaster_n', PLASTER_M), shadowSide: THREE.DoubleSide });   // ceilings
    if (k === 'ground') return id === 5 || id === 25 ? ground(1.9, true, id === 25 && 'mark25_d') : id === 10 || id === 15 ? ground(3.4, false, id === 15 && 'mark15_d') : ground();
    if (k === 'object') return new THREE.MeshLambertMaterial({ map: tex(OBJECTS[id] + '_d'), normalMap: tex(OBJECTS[id] + '_n'), shadowSide: THREE.DoubleSide });
    return new THREE.MeshLambertMaterial({ map: tex(`old${id}`), shadowSide: THREE.DoubleSide });
  };
  // the textures of the walls and the ground hang on uniforms, out of reach of a walk over the scene's materials
  const dispose = () => { for (const t of cache.values()) t.dispose(); for (const m of made.values()) m.dispose(); };
  const of = (id, part) => { const key = id === 10 ? id + part : id; if (!made.has(key)) made.set(key, make(id, part)); return made.get(key); };
  return { of, dispose };
}
export const skyImage = () => images.get('sky');
