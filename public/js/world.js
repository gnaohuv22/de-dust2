import * as THREE from 'three';
import { SIZE, materials, geometryGroups, bounds } from '../shared/map-mesh.js';
import { navNodes } from '../shared/map-nav.js';
import { PLANT_ZONES } from '../shared/map.js';

const imageLoader = new THREE.ImageLoader();
// every map texture is downloaded and decoded before the menu shows (decode(): Safari would otherwise decode each one on the
// main thread the first time it is drawn)
globalThis.boot?.add(geometryGroups.size);
const images = await Promise.all([...geometryGroups.keys()].map(async id => {
  const url = materials.get(`material_${id}`);
  const img = await imageLoader.loadAsync(url);
  try { await img.decode?.(); } catch { /* decoded on upload instead */ }
  globalThis.boot?.done('textures');
  return [id, img];
}));

function buildMesh(part, materialIndex, mapMaterials) {
  const geometry = new THREE.BufferGeometry();
  const positions = [], normals = [], uv = [];
  for (const [id, group] of geometryGroups) {
    const data = part === 'roof' ? group.roof : group;
    if (!data.positions.length) continue;
    geometry.addGroup(positions.length / 3, data.positions.length / 3, materialIndex.get(id));
    for (const value of data.positions) positions.push(value);
    for (const value of data.normals) normals.push(value);
    for (const value of data.uv) uv.push(value);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geometry, mapMaterials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld(scene, renderer) {
  const materialIndex = new Map(), mapMaterials = [];
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const [id, image] of images) {
    const map = new THREE.Texture(image);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
    map.needsUpdate = true;
    materialIndex.set(id, mapMaterials.length);
    mapMaterials.push(new THREE.MeshLambertMaterial({ map, shadowSide: THREE.DoubleSide }));
  }
  const surface = buildMesh('surface', materialIndex, mapMaterials);
  const roof = buildMesh('roof', materialIndex, mapMaterials);
  scene.add(surface, roof);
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
  const SUN_DIR = new THREE.Vector3(50, 72, 35).normalize();   // must match the sun light below

  // sky dome: clear desert blue, pale dusty horizon band, sun disc with a warm glow
  const skyGeo = new THREE.SphereGeometry(500, 32, 16);
  const sky = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color('#5089d2') }, mid: { value: new THREE.Color('#a2c4e8') }, hor: { value: new THREE.Color('#e9e5da') },
      sunCol: { value: new THREE.Color('#fff0d0') }, sunDir: { value: SUN_DIR },
    },
    vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, mid, hor, sunCol, sunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 c = mix(mid, top, smoothstep(0.0, 0.75, pow(y, 0.7)));
  c = mix(c, hor, exp(-y * 9.0));
  float s = max(dot(d, sunDir), 0.0);
  c += sunCol * (0.18 * pow(s, 6.0) + 0.5 * pow(s, 60.0)) + sunCol * 6.0 * smoothstep(0.9993, 0.9997, s);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  sky.position.set(SIZE / 2, 0, SIZE / 2);
  sky.renderOrder = 1;   // after the opaque pass: depth test culls sky pixels hidden behind geometry
  scene.add(sky);
  // light dusty haze: distant parts of the map (Long, B from Mid) lose a little contrast
  scene.fog = new THREE.Fog('#dcd3bf', 25, 320);
  // lights: warm ambient (sky + sun-bounce off the sand) keeps the shade golden-brown like Dust 2, not grey-blue
  scene.add(new THREE.HemisphereLight('#fff3dc', '#a89b81', 1.65));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.3);
  sun.position.set(SIZE / 2 + 50, 72, SIZE / 2 + 35);
  sun.target.position.set(SIZE / 2, 0, SIZE / 2);
  sun.castShadow = true;
  // Fit the shadow frustum to the imported map's bounds.
  {
    const sc = sun.shadow.camera, lc = new THREE.OrthographicCamera(), a = 6 * Math.PI / 180;
    sc.up.set(Math.cos(a), 0, Math.sin(a)); lc.up.copy(sc.up);   // (three aims the shadow camera with its own 'up', so both must match)
    lc.position.copy(sun.position); lc.lookAt(sun.target.position); lc.updateMatrixWorld(); lc.matrixWorldInverse.copy(lc.matrixWorld).invert();
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), v = new THREE.Vector3();
    for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) { v.set(x, y, z).applyMatrix4(lc.matrixWorldInverse); lo.min(v); hi.max(v); }
    const m = 0.5;
    sc.left = lo.x - m; sc.right = hi.x + m; sc.bottom = lo.y - m; sc.top = hi.y + m; sc.near = Math.max(0.1, -hi.z - m); sc.far = -lo.z + m;
    sc.updateProjectionMatrix();
  }
  sun.shadow.mapSize.set(2048, 2048);   // (game.js applyGraphics sets the preset's size)
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  return { sun, roof };
}

const radarCache = new Map();
export function makeRadarCanvas(px = 3) {
  if (radarCache.has(px)) return radarCache.get(px);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * px;
  const g = canvas.getContext('2d');
  const ordered = navNodes.slice().sort((a, b) => a.y - b.y);
  for (const node of ordered) {
    const lightness = 38 + Math.max(-1, Math.min(4, node.y)) * 7;
    g.fillStyle = `hsl(38, 18%, ${lightness}%)`;
    g.fillRect((node.x - 0.25) * px, (node.z - 0.25) * px, px / 2, px / 2);
  }
  g.font = `bold ${3 * px}px Arial`;
  g.fillStyle = 'rgba(255,90,70,0.9)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(255,90,70,0.65)';
  g.lineWidth = Math.max(1, px * 0.45);
  g.setLineDash([px * 0.8, px * 0.5]);
  for (const [name, { x, z, radius }] of Object.entries(PLANT_ZONES)) {
    g.beginPath();
    g.arc(x * px, z * px, radius * px, 0, 2 * Math.PI);
    g.stroke();
    g.fillText(name, x * px, z * px);
  }
  radarCache.set(px, canvas);
  return canvas;
}
