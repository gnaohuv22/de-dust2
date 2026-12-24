// Draws the props of shared/props.js (barrels, covered cars, sandbag walls) and the palms behind the walls.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { PROPS, PALMS, BAG, propFaces } from '../shared/props.js';

globalThis.boot?.add();
const gltf = await new GLTFLoader().loadAsync(new URL('../assets/env/props.glb', import.meta.url).href)
  .catch(error => { console.warn('Props:', error); return null; }).finally(() => globalThis.boot?.done('props'));
const models = {};
gltf?.scene.traverse(o => { if (o.isMesh && o.material.map) models[o.material.name] = { geometry: o.geometry, map: o.material.map, normalMap: o.material.normalMap, normalScale: o.material.normalScale }; });

// Without its model a solid is still drawn, as the plain shape players and bullets collide with
function buildSolids(kinds) {
  const position = []; for (const p of PROPS) if (kinds.has(p.kind)) for (const f of propFaces(p)) for (let i = 2; i < f.length; i++) position.push(...f[0], ...f[i - 1], ...f[i]);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: '#8f8266' })); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

const rand = seed => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
// returns the meshes, for world.js to dispose of
export function buildProps(scene, renderer) {
  const meshes = [], missing = new Set();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()), place = { barrel: [], car: [], sandbag: [], palm: [] };
  const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  const put = (kind, x, y, z, yaw, scale = 1, tint = 1, tilt = 0) => { o.position.set(x, y, z); o.rotation.set(0, yaw, tilt); if (scale.length) o.scale.set(...scale); else o.scale.setScalar(scale); o.updateMatrix(); place[kind].push([o.matrix.clone(), tint]); };
  PROPS.forEach((p, n) => {
    if (p.kind !== 'sandbag') { put(p.kind, p.x, p.y, p.z, p.yaw, 1, p.kind === 'barrel' ? 0.85 + 0.3 * rand(n) : n ? 0.86 : 1); return; }
    BAG.rows.forEach((count, row) => { for (let i = 0; i < count; i++) {   // (the bag's long side is its z axis)
      const k = n * 20 + row * 5 + i, along = (i - (count - 1) / 2) * BAG.long * 0.96 + (rand(k) - 0.5) * 0.03, off = (rand(k + 0.5) - 0.5) * 0.04, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      put('sandbag', p.x + along * c + off * s, p.y + row * BAG.high - 0.01, p.z - along * s + off * c, p.yaw + Math.PI / 2 + (rand(k + 0.2) > 0.5 ? Math.PI : 0) + (rand(k + 0.7) - 0.5) * 0.09, [BAG.deep / 0.32, BAG.high * 1.12 / 0.1856, BAG.long / 0.62], 0.88 + 0.24 * rand(k + 0.3));
    } });
  });
  PALMS.forEach(([x, y, z, scale], n) => put('palm', x, y, z, rand(n + 3) * 6.28, scale, 0.9 + 0.2 * rand(n), (rand(n + 9) - 0.5) * 0.08));
  for (const [kind, list] of Object.entries(place)) {
    if (!list.length) continue;
    if (!models[kind]) { missing.add(kind); continue; }
    const { geometry, map, normalMap, normalScale } = models[kind]; map.anisotropy = anisotropy; if (normalMap) normalMap.anisotropy = anisotropy;
    const material = new THREE.MeshLambertMaterial({ map, normalMap, shadowSide: THREE.DoubleSide }); material.normalScale.copy(normalScale);   // (GLTFLoader flips its y: glTF images start at the top)
    if (kind === 'palm') { material.alphaTest = 0.45; material.side = THREE.DoubleSide; }
    const mesh = new THREE.InstancedMesh(geometry, material, list.length), c = new THREE.Color();
    list.forEach(([matrix, tint], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, c.setScalar(tint)); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'prop ' + kind;
    scene.add(mesh); meshes.push(mesh);
  }
  if (missing.size) { const mesh = buildSolids(missing); scene.add(mesh); meshes.push(mesh); }
  return meshes;
}
