// The look of a map made by tools/bake-map.py (every map but Dust2): two meshes, one for the map and one for the models placed in it, each
// with all of its textures in one layered texture. The shade comes from the map's own baked light; the sun and its shadows are the
// game's, so that players and walls are lit alike. Without shadows (Low) the baked light gives the sun as well.
import * as THREE from 'three';
import { MAP_ID } from '../shared/map-id.js';
import { HERE } from '../shared/map.js';
import { MAP_INFO, BREAKS, meshGround, unpack } from '../shared/map-mesh.js';

const file = name => new URL(`../assets/${MAP_ID}/${name}`, import.meta.url).href;
const PICTURES = ['tiles', 'tiles_a', 'props', 'props_a', 'light'];
globalThis.boot?.add(PICTURES.length + 2);
const done = what => globalThis.boot?.done(what);
// (no-cache: ask whether the kept copy is still the map's; the browser and the server must have the same one)
const get = async (url, what, kind) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${what}: ${r.status}`); const v = await r[kind](); done(what); return v; };
// (not premultiplied, no colour conversion: the numbers of the file)
const bitmap = async (url, what) => createImageBitmap(await get(url, what, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const pictures = {};
const [view, sky] = await Promise.all([get(file('view.bin'), 'map', 'arrayBuffer').then(unpack),
  createImageBitmap(await get(new URL('../assets/env/tex/sky.webp', import.meta.url).href, 'sky', 'blob'), { imageOrientation: 'flipY' }), ...PICTURES.map(async n => { pictures[n] = await bitmap(file(n + '.webp'), 'textures'); })]);
export const skyImage = () => sky;

// One picture of cells -> one layer per cell. three.js has no such upload, so the texture is made here and handed to it.
function layered(renderer, sheet, picture, format) {
  const { cell, cols, names } = MAP_INFO.sheets[sheet], gl = renderer.getContext(), T = gl.TEXTURE_2D_ARRAY, texture = new THREE.DataArrayTexture(null, cell, cell, names.length);
  const own = gl.createTexture(), [inside, outside] = format === 'colour' ? [gl.SRGB8_ALPHA8, gl.RGBA] : [gl.R8, gl.RED];
  renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(T, own);
  gl.texStorage3D(T, Math.log2(cell) + 1, inside, cell, cell, names.length);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, picture.width);
  for (let i = 0; i < names.length; i++) {
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, i % cols * cell); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, Math.floor(i / cols) * cell);
    gl.texSubImage3D(T, 0, 0, 0, i, cell, cell, 1, outside, gl.UNSIGNED_BYTE, picture);
  }
  for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(k, 0);
  gl.generateMipmap(T);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const more = gl.getExtension('EXT_texture_filter_anisotropic');
  if (more) gl.texParameterf(T, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const p = renderer.properties.get(texture); p.__webglTexture = own; p.__webglInit = true;
  return { texture, dispose() { gl.deleteTexture(own); renderer.properties.remove(texture); } };
}

// the indices of what breaks, as they are while it is whole
const whole = Object.fromEntries(['tiles', 'props'].map(s => [s, new Map((view[s].breaks ||= []).map(([, from, n]) => [from, view[s + '_idx'].slice(from, from + n)]))]));
// The faces `runs` of a breakable thing in box b, torn into up to nine pieces (by where the middle of each triangle lies)
function shards(g, runs, b, material) {
  const alongX = b.x1 - b.x0 < b.z1 - b.z0, P = view.tiles_pos === g.attributes.position.array ? view.tiles_pos : view.props_pos, sheet = P === view.tiles_pos ? 'tiles' : 'props', cells = new Map();
  for (const [, from] of runs) {
    const I = whole[sheet].get(from);
    for (let k = 0; k < I.length; k += 3) {
      const m = j => (P[I[k] * 3 + j] + P[I[k + 1] * 3 + j] + P[I[k + 2] * 3 + j]) / 3, s = alongX ? (m(2) - b.z0) / (b.z1 - b.z0) : (m(0) - b.x0) / (b.x1 - b.x0), u = (m(1) - b.y0) / (b.y1 - b.y0);
      const key = Math.min(2, Math.floor(s * 3)) + 3 * Math.min(2, Math.floor(u * 3)); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(I[k], I[k + 1], I[k + 2]);
    }
  }
  return [...cells.values()].map(I => {
    const at = new THREE.Vector3(); for (const i of I) at.add(new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); at.divideScalar(I.length);
    const out = new THREE.BufferGeometry(), pos = new Float32Array(I.length * 3); I.forEach((i, k) => { pos[k * 3] = P[i * 3] - at.x; pos[k * 3 + 1] = P[i * 3 + 1] - at.y; pos[k * 3 + 2] = P[i * 3 + 2] - at.z; });
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (const [name, n, normal] of [['aNL', 4, false], ['aUV', 2, false], ['aLM', 2, true]]) { const from = g.attributes[name].array, a = new from.constructor(I.length * n); I.forEach((i, k) => a.set(from.subarray(i * n, i * n + n), k * n)); out.setAttribute(name, new THREE.BufferAttribute(a, n, normal)); }
    out.addGroup(0, I.length, 0); const mesh = new THREE.Mesh(out, material); mesh.receiveShadow = true; return { mesh, at };
  });
}

const SHADE = 1.75;       // the open sky's light on a wall in the shade
export function buildMap(scene, renderer) {
  let roof = null; const owned = [], meshes = [], things = BREAKS.map(() => []);   // things: the pieces each breakable thing is torn into
  const light = new THREE.Texture(pictures.light); light.colorSpace = THREE.SRGBColorSpace; light.flipY = false; light.generateMipmaps = false; light.minFilter = THREE.LinearFilter; light.needsUpdate = true; owned.push(light);
  for (const sheet of ['tiles', 'props']) {
    const tiles = layered(renderer, sheet, pictures[sheet], 'colour'), holes = layered(renderer, sheet, pictures[sheet + '_a'], 'holes'); owned.push(tiles, holes);
    const tinted = !!view[sheet + '_tint'];   // (a map from CS2: every corner has a colour, and walls may wear two pictures)
    const make = cut => {
      const m = new THREE.MeshLambertMaterial({ shadowSide: THREE.DoubleSide, side: cut ? THREE.DoubleSide : THREE.FrontSide });
      m.defines = { ...(cut && { CUT: 1 }), ...(sheet === 'tiles' && { BAKED: 1 }), ...(tinted && { TINTED: 1 }) };
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { uTiles: { value: tiles.texture }, uHoles: { value: holes.texture }, uLight: { value: light } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aNL;\nattribute vec2 aUV;\nattribute vec2 aLM;\nvarying vec2 vT;\nvarying vec2 vLM;\nflat varying float vLayer;\n#ifdef TINTED\nattribute vec4 aTint;\nattribute vec4 aPaint;\nvarying vec4 vTint;\nvarying vec3 vPaint;\nflat varying float vLayer2;\n#endif')
          .replace('#include <beginnormal_vertex>', `#ifdef TINTED   // (its direction in two numbers, the share of the second picture, the picture; the colour, the second picture)
  vec2 nq = aNL.xy / 127.5 - 1.0; vec3 objectNormal = vec3( nq.x, 1.0 - abs( nq.x ) - abs( nq.y ), nq.y ); float nd = max( - objectNormal.y, 0.0 );
  objectNormal.xz -= vec2( nq.x >= 0.0 ? nd : - nd, nq.y >= 0.0 ? nd : - nd ); objectNormal = normalize( objectNormal ); vTint = vec4( aTint.rgb / 255.0, aNL.z / 255.0 ); vTint.rgb *= vTint.rgb; vLayer2 = aTint.w + 256.0 * floor( aPaint.w / 2.0 ); vPaint = aPaint.rgb / 255.0;
#else
  vec3 objectNormal = ( aNL.xyz - 128.0 ) / 127.0;
#endif
` + 'vT = vec2( aUV.x, - aUV.y ); vLM = aLM; vLayer = aNL.w;\n#ifdef TINTED\n  vLayer += 256.0 * mod( aPaint.w, 2.0 );\n#endif');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uTiles, uHoles; uniform sampler2D uLight;
varying vec2 vT; varying vec2 vLM; flat varying float vLayer;
#ifdef TINTED
varying vec4 vTint; varying vec3 vPaint; flat varying float vLayer2;
vec3 painted( float layer ) {   // the colour of a thing takes the hue of the parts its picture marks, at the brightness of the picture
  vec3 c = texture( uTiles, vec3( vT, layer ) ).rgb;
  #ifndef CUT
    float share = ( 1.0 - min( vTint.r, min( vTint.g, vTint.b ) ) ) * texture( uHoles, vec3( vT, layer ) ).r;
    vec3 hue = normalize( max( vTint.rgb, vec3( 0.001 ) ) ), w = vec3( 0.2126, 0.7152, 0.0722 ); float l = dot( c, w );
    c = clamp( mix( c, hue * min( l / dot( hue, w ), 3.0 * l * max( vTint.r, max( vTint.g, vTint.b ) ) ), share ), 0.0, 1.0 );
  #endif
  return c;
}
#endif`)
          .replace('#include <map_fragment>', `#ifdef CUT
  if ( texture( uHoles, vec3( vT, vLayer ) ).r < 0.5 ) discard;
#endif
#ifdef TINTED
  float other = smoothstep( 0.25, 0.75, vTint.a ); vec3 wall = painted( vLayer );
  if ( vLayer2 != vLayer ) wall = mix( wall, painted( vLayer2 ), other );
  wall *= vPaint;
#else
  vec3 wall = texture( uTiles, vec3( vT, vLayer ) ).rgb;
#endif
  diffuseColor.rgb *= wall;`)
          .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#ifdef BAKED
  vec3 baked = texture2D( uLight, vLM ).rgb * 7.5 + 0.22;
  #ifdef USE_SHADOWMAP
    float bright = max( baked.r, max( baked.g, baked.b ) );   // (brighter than the open sky: the baked sun, which the sun below replaces)
    irradiance = baked * min( 1.0, ${SHADE.toFixed(2)} / bright );
  #else
    irradiance = baked; reflectedLight.directDiffuse = vec3( 0.0 );
  #endif
#endif`);
      };
      m.customProgramCacheKey = () => 'baked' + sheet + cut + tinted; owned.push(m); return m;
    };
    const g = new THREE.BufferGeometry(), a = view;
    g.setAttribute('position', new THREE.BufferAttribute(a[sheet + '_pos'], 3)); g.setAttribute('aNL', new THREE.BufferAttribute(a[sheet + '_nl'], 4));
    g.setAttribute('aUV', new THREE.BufferAttribute(a[sheet + '_uv'], 2)); g.setAttribute('aLM', new THREE.BufferAttribute(a[sheet + '_lm'], 2, true));
    if (tinted) { g.setAttribute('aTint', new THREE.BufferAttribute(a[sheet + '_tint'], 4)); g.setAttribute('aPaint', new THREE.BufferAttribute(a[sheet + '_paint'], 4)); }
    g.setIndex(new THREE.BufferAttribute(a[sheet + '_idx'], 1));
    const { solid, count } = a[sheet]; g.addGroup(0, solid, 0); g.addGroup(solid, count - solid, 1); owned.push(g);
    const mesh = new THREE.Mesh(g, [make(false), make(true)]); mesh.name = 'map ' + sheet; mesh.castShadow = mesh.receiveShadow = true;
    if (a[sheet + '_idx'].length > count) {   // the roofs: no shadow of their own (the houses' walls and ceilings throw it)
      const r = new THREE.BufferGeometry(); for (const k in g.attributes) r.setAttribute(k, g.attributes[k]); r.setIndex(new THREE.BufferAttribute(a[sheet + '_idx'].subarray(count), 1)); owned.push(r);
      roof = new THREE.Mesh(r, mesh.material[0]); roof.name = 'map roof'; roof.receiveShadow = true; scene.add(roof);
    }
    // the shadow pass needs the holes too (a fence, the leaves of a palm)
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = sh => {
      sh.uniforms.uHoles = { value: holes.texture };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aNL;\n#ifdef TINTED\nattribute vec4 aPaint;\n#endif\nattribute vec2 aUV;\nvarying vec2 vT;\nflat varying float vLayer;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = vec2( aUV.x, - aUV.y ); vLayer = aNL.w;\n#ifdef TINTED\n  vLayer += 256.0 * mod( aPaint.w, 2.0 );\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uHoles; varying vec2 vT; flat varying float vLayer;').replace('#include <map_fragment>', 'if ( texture( uHoles, vec3( vT, vLayer ) ).r < 0.5 ) discard;');
    };
    if (tinted) depth.defines = { ...depth.defines, TINTED: 1 }; depth.customProgramCacheKey = () => 'bakedDepth' + tinted; mesh.customDepthMaterial = depth; owned.push(depth);
    // a large map comes in squares: what is behind the player is not drawn
    if (a[sheet].chunks) for (const [from, n, x, y, z, r, cut] of a[sheet].chunks) {
      const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
      c.setIndex(new THREE.BufferAttribute(a[sheet + '_idx'].subarray(from, from + n), 1)); c.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); owned.push(c);
      const part = new THREE.Mesh(c, mesh.material[cut]); part.name = mesh.name; part.castShadow = part.receiveShadow = true; if (cut) part.customDepthMaterial = depth; part.matrixAutoUpdate = false; scene.add(part);
    } else scene.add(mesh);
    if (tinted && sheet === 'tiles') {   // (dark ground below it all, or a crack between two pieces shows the bright sky)
      const [x0, , z0] = HERE.LOOK.shaded.min, [x1, , z1] = HERE.LOOK.shaded.max, floor = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), dark = new THREE.MeshBasicMaterial({ color: 0x2b2723 }); owned.push(floor, dark);
      const m = new THREE.Mesh(floor, dark); m.position.set((x0 + x1) / 2, -2.5, (z0 + z1) / 2); m.name = 'map ground'; scene.add(m);
    }
    meshes.push(mesh);
    BREAKS.forEach((b, i) => { for (const s of shards(g, a[sheet].breaks.filter(r => r[0] === i + 1), b, mesh.material)) { owned.push(s.mesh.geometry); things[i].push(s); } });
  }
  // The breakable things that are gone (bit k - 1 = thing k). burst: the one breaking right now, dir: where the shot went; its pieces fly
  let gone = 0; const flying = [];
  const drop = f => { for (const s of f.set) scene.remove(s.mesh); };
  const setBroken = (mask, burst = 0, dir = null) => {
    if (mask === gone) return false;
    for (const [i, sheet] of ['tiles', 'props'].entries()) {
      const idx = meshes[i].geometry.index;
      for (const [k, from, n] of view[sheet].breaks) if ((mask ^ gone) >> (k - 1) & 1) { if (mask >> (k - 1) & 1) idx.array.fill(0, from, from + n); else idx.array.set(whole[sheet].get(from), from); idx.addUpdateRange(from, n); idx.needsUpdate = true; }
    }
    gone = mask;
    if (!mask) for (const f of flying.splice(0)) drop(f);
    if (burst) {
      const b = BREAKS[burst - 1], alongX = b.x1 - b.x0 < b.z1 - b.z0, side = Math.sign((alongX ? dir?.[0] : dir?.[2]) || 1), up = new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1);
      for (const s of things[burst - 1]) {
        s.v = new THREE.Vector3(up.x * side * (0.5 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.7, 0.6 + Math.random() * 1.2, up.z * side * (0.5 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.7);
        const land = meshGround(s.at.x + s.v.x * 0.6, s.at.z + s.v.z * 0.6, 0.05, s.at.y), floor = (Number.isFinite(land) ? land : b.y0 - 0.08) + 0.01 + Math.random() * 0.03, h = s.at.y - floor; s.fall = (s.v.y + Math.sqrt(s.v.y ** 2 + 2 * 9.8 * h)) / 9.8;
        s.axis = new THREE.Vector3(-up.z, 0, up.x); s.turn = (Math.random() < 0.8 ? side : -side) * Math.PI / 2 * (alongX ? -1 : 1); s.yaw = (Math.random() - 0.5) * 2;
        s.mesh.scale.setScalar(1); scene.add(s.mesh);
      }
      flying.push({ set: things[burst - 1], t: 0 }); update(0);
    }
    return true;
  };
  const Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), LIE = 12;   // (the pieces lie there for LIE seconds)
  const update = dt => {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt;
      if (f.t > LIE) { drop(f); flying.splice(i, 1); continue; }
      if (f.t - dt > 2 && f.t < LIE - 0.6) continue;
      for (const s of f.set) {
        const t = Math.min(f.t, s.fall), k = t / s.fall;
        s.mesh.position.set(s.at.x + s.v.x * t, s.at.y + s.v.y * t - 4.9 * t * t, s.at.z + s.v.z * t);
        s.mesh.quaternion.setFromAxisAngle(UP, s.yaw * k).multiply(Q.setFromAxisAngle(s.axis, s.turn * k));
        s.mesh.scale.setScalar(Math.max(0.001, Math.min(1, (LIE - f.t) / 0.6)));
      }
    }
  };
  return { meshes, roof, setBroken, update, dispose: () => { for (const o of owned) o.dispose(); } };
}
