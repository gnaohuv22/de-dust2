// The weapons drawn with downloaded models: public/assets/weapons/<id>.glb, written by tools/bake-weapons.py in gun space (metres, muzzle to -Z,
// 1 node per moving part, its origin = the part's pivot). Credits and licence: public/licenses/weapons.txt and pistols.txt.
// A gun module asks glbParts() first and builds its own procedural model when the file did not load (or there is no page, as in the tests).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/loaders/GLTFLoader.js';

const models = {};
if (typeof document !== 'undefined') {
  const loader = new GLTFLoader();
  await Promise.all(['ak47', 'nova', 'glock', 'usp', 'p2000', 'p250', 'fiveseven', 'tec9', 'cz75', 'elite', 'deagle', 'revolver', 'hegrenade', 'flashbang', 'smokegrenade', 'molotov'].map(async id => {
    globalThis.boot?.add();
    try { models[id] = (await loader.loadAsync(new URL(`../../assets/weapons/${id}.glb`, import.meta.url).href)).scene; }
    catch (error) { console.warn(`Using the built-in ${id} because its model could not load.`, error); }
    finally { globalThis.boot?.done('weapons'); }
  }));
}

// world guns have no reflections and are lit like the players: a plain textured material
const worldMat = new Map();
function lambert(m) {
  if (!worldMat.has(m)) worldMat.set(m, new THREE.MeshLambertMaterial({ map: m.map, transparent: m.transparent, opacity: m.opacity, side: m.side }));
  return worldMat.get(m);
}

export const hasGlb = (id) => !!models[id];
// adds the model's parts to `parent`; returns them by name (body: an array, the others: a mesh whose position is its pivot), or null
export function glbParts(parent, id, hq) {
  if (!models[id]) return null;
  const parts = { body: [] };
  for (const node of models[id].children) {
    const mesh = new THREE.Mesh(node.geometry, hq ? node.material : lambert(node.material));
    mesh.position.copy(node.position); mesh.name = node.name; parent.add(mesh);
    if (node.name.startsWith('body')) parts.body.push(mesh); else parts[node.name] = mesh;
  }
  return parts;
}

// a grenade: everything in one group (userData.nade, tossed on the draw), the pin in its own (hidden once it is pulled)
export function glbNade(g, id, hq, extra) {
  const nade = new THREE.Group(), parts = glbParts(nade, id, hq);
  if (!parts) return null;
  g.add(nade);
  const out = { nade, muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0], ...extra };
  if (parts.pin) { out.pin = new THREE.Group(); nade.add(out.pin); out.pin.add(parts.pin); }
  return out;
}
