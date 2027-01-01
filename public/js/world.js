import * as THREE from 'three';
import { SIZE, LEGACY_GROW as MK, geometryGroups, bounds } from '../shared/map-mesh.js';
import { navNodes } from '../shared/map-nav.js';
import { PLANT_ZONES, HERE } from '../shared/map.js';
import { DUST2 } from '../shared/map-id.js';
// (each map loads only its own textures)
const [{ mapMaterials, skyImage: dustSky }, { buildProps }, baked] = DUST2 ? await Promise.all([import('./mapmaterials.js'), import('./props.js'), null]) : [{}, {}, await import('./mapbaked.js')];
const skyImage = DUST2 ? dustSky : baked.skyImage;
const SUN = DUST2 ? [50, 72, 35] : HERE.LOOK.sun;   // where the sun stands, seen from the middle of the map
// what the shadows have to reach: all of Dust2, elsewhere the part with streets (the far houses need none)
const SHADED = DUST2 ? bounds : HERE.LOOK.shaded;

// The height of the ground in front of every wall corner: the plaster stops short of it (mapmaterials.js). The nearest walkable cell on the
// side the wall faces, not above the corner; without one (outside the playable area) the wall's own foot.
const columns = new Map();
for (const n of navNodes) { const k = Math.floor(n.x) * SIZE + Math.floor(n.z); if (columns.has(k)) columns.get(k).push(n); else columns.set(k, [n]); }
function groundBefore(x, y, z, nx, nz, foot) {
  let best = null, cost = Infinity;
  for (let r = 0; r <= 5 && r * r <= cost; r++) for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) {
    if (Math.max(Math.abs(i), Math.abs(k)) !== r) continue;
    for (const n of columns.get((Math.floor(x) + i) * SIZE + Math.floor(z) + k) || []) {
      const dx = n.x - x, dz = n.z - z, d = dx * dx + dz * dz;
      if (d < cost && dx * nx + dz * nz > 0.15 && n.y < y + 0.5) { cost = d; best = n; }
    }
  }
  return best ? Math.min(best.y, y) : foot;
}

function buildMesh(part, materialFor) {
  const geometry = new THREE.BufferGeometry(), used = [];
  const positions = [], normals = [], uv = [], uv1 = [], height = [];
  for (const [id, group] of geometryGroups) {
    if (!!group.top !== (part === 'top')) continue;   // (the roofs: a mesh of their own, the inspector hides it)
    const data = part === 'roof' ? group.roof : group;
    if (!data.positions.length) continue;
    geometry.addGroup(positions.length / 3, data.positions.length / 3, used.length);
    used.push(materialFor(id, part));
    for (const value of data.positions) positions.push(value);
    for (const value of data.normals) normals.push(value);
    for (const value of data.uv) uv1.push(value);
    for (let i = 0; i < data.positions.length; i += 9) {
      const p = data.positions.slice(i, i + 9), nx = data.normals[i], ny = data.normals[i + 1], nz = data.normals[i + 2], L = Math.hypot(nx, nz);
      const flat = Math.abs(ny) > 0.6 || L < 1e-6, foot = Math.min(p[1], p[4], p[7]);
      for (let k = 0; k < 9; k += 3) {   // metres along the face: x / z on the ground, to the viewer's right / up on a wall
        const x = p[k], y = p[k + 1], z = p[k + 2];
        if (flat) { uv.push(x, -z); height.push(0); } else { uv.push((x * nz - z * nx) / L, y); height.push(part === 'top' ? 6 : y - groundBefore(x, y, z, nx / L, nz / L, foot)); }
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  geometry.setAttribute('aH', new THREE.Float32BufferAttribute(height, 1));
  const mesh = new THREE.Mesh(geometry, used);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function toneMapping(renderer) {
  // tone mapping + grade: exactly linear below 0.8 (shade and mid-tones keep their colour, unlike the
  // built-in curves that crush and saturate darks), a soft hue-preserving shoulder above that turns
  // sun-blasted highlights creamy instead of clipping them to flat yellow/white
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float peak = max( max( color.r, color.g ), color.b );
  if ( peak > 0.8 ) {
    float k = 0.8 + 0.2 * ( 1.0 - exp( - ( peak - 0.8 ) / 0.2 ) );
    color = mix( color * ( k / peak ), vec3( k ), clamp( ( peak - 0.8 ) * 0.35, 0.0, 0.5 ) );
  }
  return color;
}`);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1.0;
}

export function buildWorld(scene, renderer) {
  const look = DUST2 ? mapMaterials(renderer) : baked.buildMap(scene, renderer);
  const surface = DUST2 && buildMesh('surface', look.of), roof = DUST2 && buildMesh('roof', look.of), top = DUST2 && buildMesh('top', look.of);
  if (DUST2) scene.add(surface, roof, top);
  const props = DUST2 ? buildProps(scene, renderer) : [];
  toneMapping(renderer);
  const SUN_DIR = new THREE.Vector3(...SUN).normalize();   // must match the sun light below

  // sky dome: a photographed desert noon (square-root coded, down to 3 degrees under the horizon), turned so that its sun stands where
  // the light comes from, a little richer in blue, with the pale dust of the fog over the horizon and a sharp sun disc. (photo 0: a plain
  // gradient of top / mid / hor, for the menu's other times of day)
  // The photo's sun stands 49.9 degrees up; where a map's stands higher, the sky around it is pulled up too (lift), or there are two.
  const skyMap = new THREE.Texture(skyImage()); skyMap.wrapS = THREE.RepeatWrapping; skyMap.generateMipmaps = false; skyMap.minFilter = THREE.LinearFilter; skyMap.needsUpdate = true;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { map: { value: skyMap }, turn: { value: 0.5996 - Math.atan2(SUN_DIR.z, SUN_DIR.x) / (2 * Math.PI) }, photo: { value: 1 }, lift: { value: Math.asin(SUN_DIR.y) - 49.9 * Math.PI / 180 },
      top: { value: new THREE.Color('#5089d2') }, mid: { value: new THREE.Color('#a2c4e8') }, hor: { value: new THREE.Color('#e9e0cd') }, sunCol: { value: new THREE.Color('#fff0d0') }, sunDir: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map;
uniform vec3 top, mid, hor, sunCol, sunDir;
uniform float turn, photo, lift;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  float s = max(dot(d, sunDir), 0.0);
  vec3 k = normalize(vec3(-sunDir.z, 0.0, sunDir.x));
  float a = -lift * smoothstep(0.7, 0.96, s);
  vec3 p = d * cos(a) + cross(k, d) * sin(a) + k * dot(k, d) * (1.0 - cos(a));   // where in the photo this direction looks
  vec3 c = texture2D(map, vec2(atan(p.z, p.x) / 6.2831853 + turn, 1.0 - (0.5 - asin(clamp(p.y, -0.04, 1.0)) / 3.14159265) * 512.0 / 272.0)).rgb;
  c *= c * 1.5 * 2.6;
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.22), 0.0);
  c = mix(mix(mid, top, smoothstep(0.0, 0.75, pow(y, 0.7))) + sunCol * (0.18 * pow(s, 6.0) + 0.5 * pow(s, 60.0)), c, photo);
  c = mix(c, hor, 0.85 * exp(-y * 9.0));
  c += sunCol * 6.0 * smoothstep(0.9993, 0.9997, s);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  sky.position.set(SIZE / 2, 0, SIZE / 2);
  sky.renderOrder = 1;   // after the opaque pass: depth test culls sky pixels hidden behind geometry
  scene.add(sky);
  // light dusty haze: distant parts of the map (Long, B from Mid) lose a little contrast
  scene.fog = new THREE.Fog('#dcd3bf', 25 * MK, 320 * MK);
  // lights: warm ambient (sky + sun-bounce off the sand) keeps the shade golden-brown like Dust 2, not grey-blue
  scene.add(new THREE.HemisphereLight('#fff3dc', '#a89b81', 1.65));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.3);
  sun.position.set(SIZE / 2 + SUN[0], SUN[1], SIZE / 2 + SUN[2]);
  sun.target.position.set(SIZE / 2, 0, SIZE / 2);
  sun.castShadow = true;
  // Fit the shadow frustum to the imported map's bounds.
  {
    const sc = sun.shadow.camera, lc = new THREE.OrthographicCamera(), a = 6 * Math.PI / 180;
    sc.up.set(Math.cos(a), 0, Math.sin(a)); lc.up.copy(sc.up);   // (three aims the shadow camera with its own 'up', so both must match)
    lc.position.copy(sun.position); lc.lookAt(sun.target.position); lc.updateMatrixWorld(); lc.matrixWorldInverse.copy(lc.matrixWorld).invert();
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), v = new THREE.Vector3();
    for (const x of [SHADED.min[0], SHADED.max[0]]) for (const y of [SHADED.min[1], SHADED.max[1]]) for (const z of [SHADED.min[2], SHADED.max[2]]) { v.set(x, y, z).applyMatrix4(lc.matrixWorldInverse); lo.min(v); hi.max(v); }
    const m = 0.5;
    sc.left = lo.x - m; sc.right = hi.x + m; sc.bottom = lo.y - m; sc.top = hi.y + m; sc.near = Math.max(0.1, -hi.z - m); sc.far = -lo.z + m;
    sc.updateProjectionMatrix();
  }
  sun.shadow.mapSize.set(2048, 2048);   // (game.js applyGraphics sets the preset's size)
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // Free the GPU memory (about 170 MB of textures): the match's canvas keeps its context, so nothing else would. Before renderer.dispose().
  const dispose = () => {
    look.dispose(); skyMap.dispose(); sky.material.dispose(); sun.dispose();
    for (const mesh of [surface, roof, top, sky, ...props]) if (mesh) mesh.geometry.dispose();
    for (const mesh of props) { mesh.material.map?.dispose(); mesh.material.userData.normalMap?.dispose(); mesh.material.normalMap?.dispose(); mesh.material.dispose(); mesh.dispose?.(); }
  };
  return { sun, roof: roof || look.roof || null, top: top || null, setBroken: look.setBroken || null, update: look.update || null, dispose };
}

const radarCache = new Map();
export function makeRadarCanvas(px = 3) {
  if (radarCache.has(px)) return radarCache.get(px);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * px;
  const g = canvas.getContext('2d');
  const ordered = navNodes.slice().sort((a, b) => a.y - b.y);
  for (const node of ordered) {
    const lightness = 38 + Math.max(-1, Math.min(4, node.y / MK)) * 7;
    g.fillStyle = `hsl(38, 18%, ${lightness}%)`;
    g.fillRect((node.x - 0.25) * px, (node.z - 0.25) * px, px / 2, px / 2);
  }
  g.font = `bold ${3 * MK * px}px Arial`;
  g.fillStyle = 'rgba(255,90,70,0.9)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(255,90,70,0.65)';
  g.lineWidth = Math.max(1, px * 0.45 * MK);
  g.setLineDash([px * 0.8 * MK, px * 0.5 * MK]);
  for (const [name, { x, z, radius, hx, hz }] of Object.entries(PLANT_ZONES)) {
    g.beginPath();
    if (hx) g.rect((x - hx) * px, (z - hz) * px, 2 * hx * px, 2 * hz * px); else g.arc(x * px, z * px, radius * px, 0, 2 * Math.PI);
    g.stroke();
    g.fillText(name, x * px, z * px);
  }
  radarCache.set(px, canvas);
  return canvas;
}
