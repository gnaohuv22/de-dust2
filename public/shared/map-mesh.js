// The same transformed OBJ triangles feed Three.js and the dedicated server's collision queries.
import { bWindowFaces } from './map-window.js';

export const SIZE = 96;
export const MAP_SCALE = 1.1;
const SOURCE_UNIT = 0.016;
export const scaleMapPoint = (x, z) => [SIZE / 2 + (x - 44) * MAP_SCALE, SIZE / 2 + (z - 44) * MAP_SCALE];
export const PLAYER_RADIUS = 0.4;
export const STEP_HEIGHT = 0.55;
export const STAND_HEIGHT = 1.8;

const assetDir = new URL('../assets/dust2/', import.meta.url);
async function readAsset(name) {
  const url = new URL(name, assetDir);
  if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return readFile(url, 'utf8');
  }
  globalThis.boot?.add();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Map asset ${name}: HTTP ${response.status}`);
  const text = await response.text();
  globalThis.boot?.done('the map');
  return text;
}

const [obj, mtl] = await Promise.all([readAsset('de_dust2.obj'), readAsset('de_dust2.mtl')]);
export const materials = new Map();
let name;
for (const line of mtl.split(/\r?\n/)) {
  const [key, value] = line.trim().split(/\s+/);
  if (key === 'newmtl') name = value;
  if (key === 'map_Kd') materials.set(name, new URL('textures/' + value.replace(/\.tga$/i, '.png'), assetDir).href);
}

const wooden = new Set([2, 9, 12, 17, 20, 21, 31]);
const doors = new Set([26, 29]);
const collisionCells = Array.from({ length: SIZE * SIZE }, () => []);
const WALKABLE_NORMAL = 0.66;
const bWindowBank = [];
export const geometryGroups = new Map();
export const triangles = [];
export const aShortCrates = new Map();
export const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
const sourceVertices = [], vertices = [], texcoords = [];
function toWorld([x, y, z]) {
  const [worldX, worldZ] = scaleMapPoint(44 + (x + 320) * SOURCE_UNIT, 44 - (y - 1120) * SOURCE_UNIT);
  return [worldX, (z + 128) * SOURCE_UNIT * MAP_SCALE, worldZ];
}
const [bankX0, , bankZ0] = toWorld([-1280, 2784, 0]);
const [bankX1, , bankZ1] = toWorld([-768, 2520, 0]);
const [roofX0, roofFeet, roofZ0] = toWorld([-1344, 2840, 196]);
const [roofX1, , roofZ1] = toWorld([-1264, 2032, 196]);

let material, group, groupId = 0;
for (const line of obj.split(/\r?\n/)) {
  const [key, ...args] = line.trim().split(/\s+/);
  if (key === 'v') {
    const native = args.map(Number);
    sourceVertices.push(native);
    const point = toWorld(native);
    vertices.push(point);
    for (let axis = 0; axis < 3; axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis], point[axis]);
      bounds.max[axis] = Math.max(bounds.max[axis], point[axis]);
    }
  } else if (key === 'vt') {
    texcoords.push(args.map(Number));
  } else if (key === 'g') {
    groupId = Number(args[0].split('_').at(-1));
  } else if (key === 'usemtl') {
    material = Number(args[0].split('_').at(-1));
    if (!materials.has(args[0])) throw new Error(`Unknown map material ${args[0]}`);
    group = geometryGroups.get(material);
    if (!group) {
      group = { positions: [], normals: [], uv: [], roof: { positions: [], normals: [], uv: [] } };
      geometryGroups.set(material, group);
    }
  } else if (key === 'f') {
    const refs = args.map(ref => ref.split('/').map(Number));
    const source = refs.map(([v, vt]) => ({ point: sourceVertices[v - 1], uv: texcoords[vt - 1] }));
    const patch = bWindowFaces(groupId, source);
    if (patch) {
      for (const polygon of patch) addPolygon(polygon.map(({ point, uv }) => ({ point: toWorld(point), uv })), true);
    } else {
      addPolygon(refs.map(([v, vt]) => ({ point: vertices[v - 1], uv: texcoords[vt - 1] })), false);
    }
  }
}

// Close the open B wall above the doors and four hollow towers with matching trim on all sides.
const roofCaps = [
  [-1328, 2032, -1296, 2544, 256],
  [1200, 1968, 1296, 2064, 320],
  [1200, 1200, 1296, 1296, 320],
  [-624, 1424, -528, 1520, 384],
  [-624, -624, -528, -528, 384],
];
material = 10;
group = geometryGroups.get(material);
groupId = 0;
for (const [x0, y0, x1, y1, z] of roofCaps) {
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  addPolygon(corners.map(([x, y]) => ({ point: toWorld([x, y, z]), uv: [x / 1024, y / 768] })), true);
}

function addPolygon(corners, doubleSided) {
  for (let i = 2; i < corners.length; i++) {
    const refs = [corners[0], corners[i - 1], corners[i]];
    const [a, b, c] = refs.map(({ point }) => point);
    const e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
    const normal = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const length = Math.hypot(...normal);
    if (length < 1e-8) continue;
    const [nx, ny, nz] = normal.map(v => v / length);
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]);
    const z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]);
    const y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
    const density = doors.has(material) ? 0.35 : wooden.has(material) ? 0.85 : 1.2;
    const steepBank = groupId === 0 && material === 11 && ny > 0 && ny < WALKABLE_NORMAL &&
      x1 > bankX0 && x0 < bankX1 && z1 > bankZ0 && z0 < bankZ1;
    const face = { a, b, c, e, f, nx, ny, nz, x0, x1, y0, y1, z0, z1, material, density, steepBank };
    if (steepBank) bWindowBank.push(face);
    if (groupId >= 37 && groupId <= 39 && ny > 0.99) {
      const top = aShortCrates.get(groupId);
      aShortCrates.set(groupId, top ? {
        x0: Math.min(top.x0, x0), x1: Math.max(top.x1, x1),
        z0: Math.min(top.z0, z0), z1: Math.max(top.z1, z1), y: y1,
      } : { x0, x1, z0, z1, y: y1 });
    }
    // The tiny lamp submodels sit directly on walls. Keep them in the render mesh.
    if (groupId < 4 || groupId > 28) {
      const index = triangles.push(face) - 1;
      for (let z = Math.max(0, Math.floor(z0 - 1e-7)); z <= Math.min(SIZE - 1, Math.floor(z1)); z++) {
        for (let x = Math.max(0, Math.floor(x0 - 1e-7)); x <= Math.min(SIZE - 1, Math.floor(x1)); x++) {
          collisionCells[z * SIZE + x].push(index);
        }
      }
    }
    // Downward-facing ceilings can be hidden in the developer inspector.
    const render = ny < -0.65 ? group.roof : group;
    for (const { point, uv } of refs) {
      render.positions.push(...point);
      render.normals.push(nx, ny, nz);
      render.uv.push(...uv);
    }
    // The exported stone can be exposed from either side of the window.
    if (doubleSided) for (const { point, uv } of refs.reverse()) {
      render.positions.push(...point);
      render.normals.push(-nx, -ny, -nz);
      render.uv.push(...uv);
    }
  }
}
if (!triangles.length) throw new Error('The supplied map has no collision triangles.');

const EPS = 1e-5;
const visited = new Uint32Array(triangles.length);
let query = 0;
const cellAt = (x, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE ? collisionCells[z * SIZE + x] : null;

// Möller–Trumbore on both sides. The sign also distinguishes entering from exiting a solid.
function intersect(t, x, y, z, dx, dy, dz, min, max, side) {
  const { a, e, f } = t;
  const px = dy * f[2] - dz * f[1], py = dz * f[0] - dx * f[2], pz = dx * f[1] - dy * f[0];
  const det = e[0] * px + e[1] * py + e[2] * pz;
  if (Math.abs(det) < 1e-10 || side && det * side <= 0) return Infinity;
  const sx = x - a[0], sy = y - a[1], sz = z - a[2];
  const u = (sx * px + sy * py + sz * pz) / det;
  if (u < -EPS || u > 1 + EPS) return Infinity;
  const qx = sy * e[2] - sz * e[1], qy = sz * e[0] - sx * e[2], qz = sx * e[1] - sy * e[0];
  const v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < -EPS || u + v > 1 + EPS) return Infinity;
  const distance = (f[0] * qx + f[1] * qy + f[2] * qz) / det;
  return distance >= min && distance <= max ? distance : Infinity;
}

export function meshRaycast(x, y, z, dx, dy, dz, max, side = 0, min = EPS) {
  // Clip to the indexed map before traversing grid cells along the projected ray.
  let enter = 0, leave = max;
  for (const [p, d] of [[x, dx], [z, dz]]) {
    if (Math.abs(d) < 1e-12) {
      if (p < 0 || p >= SIZE) return null;
    } else {
      const a = -p / d, b = (SIZE - p) / d;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
  }
  if (enter > leave) return null;
  let cx = Math.floor(Math.max(0, Math.min(SIZE - EPS, x + dx * (enter + EPS))));
  let cz = Math.floor(Math.max(0, Math.min(SIZE - EPS, z + dz * (enter + EPS))));
  const sx = Math.sign(dx), sz = Math.sign(dz);
  const deltaX = sx ? Math.abs(1 / dx) : Infinity, deltaZ = sz ? Math.abs(1 / dz) : Infinity;
  let nextX = sx ? ((sx > 0 ? cx + 1 : cx) - x) / dx : Infinity;
  let nextZ = sz ? ((sz > 0 ? cz + 1 : cz) - z) / dz : Infinity;
  const mark = ++query;
  let hit = null, best = leave;
  for (let cell = cellAt(cx, cz); cell; cell = cellAt(cx, cz)) {
    for (const i of cell) {
      if (visited[i] === mark) continue;
      visited[i] = mark;
      const t = triangles[i];
      const distance = intersect(t, x, y, z, dx, dy, dz, min, best, side);
      if (distance === Infinity) continue;
      best = distance;
      hit = t;
    }
    if (Math.min(nextX, nextZ) > best || !sx && !sz) break;
    if (nextX < nextZ) { cx += sx; nextX += deltaX; }
    else { cz += sz; nextZ += deltaZ; }
  }
  if (!hit) return null;
  const flip = side === 0 && hit.nx * dx + hit.ny * dy + hit.nz * dz > 0 ? -1 : 1;
  return { t: best, x: x + dx * best, y: y + dy * best, z: z + dz * best,
    nx: flip * hit.nx, ny: flip * hit.ny, nz: flip * hit.nz, material: hit.material, density: hit.density };
}

// Clip a triangle to the player's XZ footprint, retaining its exact height interval.
const clipA = new Float64Array(24), clipB = new Float64Array(24);
let patchMin, patchMax;
function clipHeight(t, x0, x1, z0, z1) {
  clipA.set(t.a, 0); clipA.set(t.b, 3); clipA.set(t.c, 6);
  let count = 3, src = clipA, dst = clipB;
  for (let plane = 0; plane < 4; plane++) {
    const axis = plane < 2 ? 0 : 2, lower = !(plane & 1);
    const edge = plane === 0 ? x0 : plane === 1 ? x1 : plane === 2 ? z0 : z1;
    let out = 0, prev = (count - 1) * 3;
    let insidePrev = lower ? src[prev + axis] >= edge : src[prev + axis] <= edge;
    for (let i = 0; i < count * 3; i += 3) {
      const here = src[i + axis], inside = lower ? here >= edge : here <= edge;
      if (inside !== insidePrev) {
        const mix = (edge - src[prev + axis]) / (here - src[prev + axis]);
        for (let k = 0; k < 3; k++) dst[out++] = src[prev + k] + mix * (src[i + k] - src[prev + k]);
      }
      if (inside) for (let k = 0; k < 3; k++) dst[out++] = src[i + k];
      prev = i; insidePrev = inside;
    }
    if (!out) return false;
    count = out / 3;
    const previous = src;
    src = dst;
    dst = previous;
  }
  patchMin = Infinity; patchMax = -Infinity;
  for (let i = 1; i < count * 3; i += 3) {
    patchMin = Math.min(patchMin, src[i]);
    patchMax = Math.max(patchMax, src[i]);
  }
  return true;
}

const GROUND = 0, WALL = 1, CEILING = 2;
function footprint(mode, x, z, radius, bottom, top, feet = bottom) {
  const x0 = x - radius + EPS, x1 = x + radius - EPS;
  const z0 = z - radius + EPS, z1 = z + radius - EPS;
  const mark = ++query;
  let result = mode === GROUND ? -Infinity : Infinity;
  for (let cz = Math.floor(z0); cz <= Math.floor(z1); cz++) {
    for (let cx = Math.floor(x0); cx <= Math.floor(x1); cx++) {
      const cell = cellAt(cx, cz);
      if (!cell) continue;
      for (const i of cell) {
        if (visited[i] === mark) continue;
        visited[i] = mark;
        const t = triangles[i];
        if (x1 < t.x0 || x0 > t.x1 || z1 < t.z0 || z0 > t.z1) continue;
        if (mode === GROUND && (t.ny < WALKABLE_NORMAL || t.y0 > top + EPS || t.y1 <= result)) continue;
        if (mode === CEILING && (t.ny > -WALKABLE_NORMAL || t.y1 < bottom - EPS || t.y0 >= result)) continue;
        // The rock bank can be slid down, but must never count as a step up.
        const wallBottom = t.steepBank ? feet : bottom;
        if (mode === WALL && (t.y1 <= wallBottom + EPS || t.y0 >= top - EPS)) continue;
        if (!clipHeight(t, x0, x1, z0, z1)) continue;
        if (mode === GROUND && patchMax <= top + EPS) result = Math.max(result, patchMax);
        if (mode === CEILING && patchMax >= bottom - EPS) result = Math.min(result, Math.max(bottom, patchMin));
        if (mode === WALL && patchMax > wallBottom + EPS && patchMin < top - EPS) return true;
      }
    }
  }
  return mode === WALL ? false : result;
}

export const meshGround = (x, z, radius, maxY) => footprint(GROUND, x, z, radius, -Infinity, maxY);
export const meshCeiling = (x, z, radius, feet) => footprint(CEILING, x, z, radius, feet, Infinity);

// Keep player feet below the B wall trim while leaving the doors, window and sill usable.
export function bWallRoofLimit(x, z, radius) {
  return x + radius > roofX0 && x - radius < roofX1 && z + radius > roofZ0 && z - radius < roofZ1
    ? roofFeet : Infinity;
}

// The steep rock above the B Window ramp can catch a falling player and slide them back onto the path.
export function bWindowBankContact(x, z, radius, maxY) {
  if (x < bankX0 || x > bankX1 || z < bankZ0 || z > bankZ1) return null;
  const x0 = x - radius + EPS, x1 = x + radius - EPS;
  const z0 = z - radius + EPS, z1 = z + radius - EPS;
  let hit = null, height = -Infinity;
  for (const t of bWindowBank) {
    if (t.y0 > maxY || t.y1 <= height || x1 < t.x0 || x0 > t.x1 || z1 < t.z0 || z0 > t.z1) continue;
    if (clipHeight(t, x0, x1, z0, z1) && patchMax <= maxY + EPS && patchMax > height) {
      height = patchMax;
      hit = t;
    }
  }
  return hit ? { y: height, nx: hit.nx, ny: hit.ny, nz: hit.nz } : null;
}

export function meshBlocked(x, z, feet, step, radius, head) {
  if (x - radius < 0 || x + radius >= SIZE || z - radius < 0 || z + radius >= SIZE) return true;
  const support = meshGround(x, z, radius, feet + step);
  const nextFeet = Math.max(feet, support);
  if (nextFeet > bWallRoofLimit(x, z, radius)) return true;
  return footprint(WALL, x, z, radius, feet + step, nextFeet + head, feet);
}

// The upward faces at a point, lowest first, for the radar and the two navigation levels.
export function floorLevels(x, z) {
  const levels = [];
  for (const i of cellAt(Math.floor(x), Math.floor(z)) || []) {
    const t = triangles[i];
    if (t.ny < WALKABLE_NORMAL) continue;
    const distance = intersect(t, x, bounds.max[1] + 1, z, 0, -1, 0, 0, Infinity, 1);
    const y = bounds.max[1] + 1 - distance;
    if (Number.isFinite(y) && !levels.some(level => Math.abs(level.y - y) < EPS)) levels.push({ y, material: t.material });
  }
  return levels.sort((a, b) => a.y - b.y);
}
