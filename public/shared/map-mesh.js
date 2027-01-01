// The same transformed OBJ triangles feed Three.js and the dedicated server's collision queries.
import { BODY } from './body.js';
import { DUST2, MAP_ID, MAPS } from './map-id.js';
import { bWindowFaces } from './map-window.js';
import { PROPS, PROP_MATERIAL, propFaces } from './props.js';
import { GRID, FLATS, RISERS } from './roofs.js';
import { ROOFTOPS, rooftopFaces } from './rooftops.js';

// The map is drawn at the real Dust 2 scale: 1 source unit = 1 inch = 0.0254 m, the scale the weapon speeds, ranges and
// grenades in weapons.js already use (64 units are 1.63 m, 250 units/s is 6.35 m/s). The players are life-size too (BODY in body.js).
export const SIZE = 144;
const SOURCE_UNIT = 0.016;                       // the layout metre of the tactic tables (map.js): 62.5 units
export const MAP_SCALE = 0.0254 / SOURCE_UNIT;   // = 1.5875
export const scaleMapPoint = (x, z) => [SIZE / 2 + (x - 44) * MAP_SCALE, SIZE / 2 + (z - 44) * MAP_SCALE];
// Points measured on the loaded map while it was drawn at MAP_SCALE 1.1 on a 96 m grid (door gaps, crossfire posts, plant marks)
export const LEGACY_GROW = MAP_SCALE / 1.1;
export const fromLegacy = (x, z) => [SIZE / 2 + (x - 48) * LEGACY_GROW, SIZE / 2 + (z - 48) * LEGACY_GROW];
// CS hull: 32 units wide, climbs 18-unit steps; 72 units tall (BODY in body.js)
export const PLAYER_RADIUS = 0.4;
export const STEP_HEIGHT = 0.46;
export const STAND_HEIGHT = 1.83 * BODY;

const assetDir = new URL(`../assets/${MAP_ID}/`, import.meta.url);
async function readAsset(name, binary = false) {
  const url = new URL(name, assetDir);
  if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    if (!binary) return readFile(url, 'utf8');
    const b = await readFile(url); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  }
  globalThis.boot?.add();
  const response = await fetch(url, { cache: DUST2 ? 'default' : 'no-cache' });   // (another map may have been packed anew)
  // (this copy of the game does not have the map picked last: back to Dust II instead of a page that never loads)
  if (response.status === 404 && !DUST2 && name !== 'nav.bin' && name !== 'floor.bin' && typeof document !== 'undefined') { try { localStorage.removeItem('csd2map'); } catch { /* storage off */ } location.search = '?map=dust2'; }
  if (!response.ok) throw new Error(`Map asset ${name}: HTTP ${response.status}`);
  const text = await (binary ? response.arrayBuffer() : response.text());
  globalThis.boot?.done('the map');
  return text;
}

const [obj, mtl] = DUST2 ? await Promise.all([readAsset('de_dust2.obj'), readAsset('de_dust2.mtl')]) : ['', ''];
// Another map: triangles in metres with their kind of surface, and its spawns, zones and ladders (tools/bake-map.py)
// nav.bin: its walkable grid, worked out beforehand (tools/bake-nav.mjs); without it, or made for other triangles, map-nav.js works it out itself (13 s in a browser without JIT)
const [raw, places, grid] = DUST2 ? [null, null, null] : await Promise.all([readAsset('solid.bin', true), readAsset('map.json').then(JSON.parse), globalThis.__NO_NAV ? null : readAsset('nav.bin', true).then(unpack).catch(() => null)]);
const solid = raw && unpack(raw);
function stamp() { const w = new Uint32Array(raw, 0, raw.byteLength >> 2); let s = raw.byteLength; for (let i = 0; i < w.length; i += 7) s = (Math.imul(s, 31) + w[i]) >>> 0; return [s, PLAYER_RADIUS, STEP_HEIGHT, STAND_HEIGHT].join(); }
export const NAV_STAMP = raw && stamp();
export const NAV_BAKED = grid && grid.stamp === NAV_STAMP ? grid : null;
export const MAP_INFO = places;
// floor.bin: what the floors sound like, by their pictures (tools/bake-floor.mjs). One number per FLOOR_CELL of floor, sorted: the cell, the height
// (2 cm steps from FLOOR_LOW) and the kind. Without it the kinds of the collision triangles count.
export const FLOOR_CELL = 0.25;
const FLOOR_LOW = -3, FLOOR_COLS = SIZE / FLOOR_CELL;
export const packFloor = (col, row, y, kind) => (row * FLOOR_COLS + col) * 8192 + Math.max(0, Math.min(1023, Math.round((y - FLOOR_LOW) * 50))) * 8 + kind;
const FLOOR = MAPS[MAP_ID].floor ? await readAsset('floor.bin', true).then(b => unpack(b).floor).catch(() => null) : null;
// the kind (KINDS) of the floor closest to height y at (x, z), or -1
export function floorKindAt(x, z, y, reach = 0.8) {
  if (!FLOOR) return -1;
  const col = Math.floor(x / FLOOR_CELL), row = Math.floor(z / FLOOR_CELL); let kind = -1, best = Infinity;
  for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) {
    if (r < 0 || c < 0 || r >= FLOOR_COLS || c >= FLOOR_COLS) continue;
    const key = (r * FLOOR_COLS + c) * 8192, aside = r === row && c === col ? 0 : 0.3 + Math.hypot(r - row, c - col) * 0.1;   // (a neighbour only where the cell itself has no floor at this height)
    let lo = 0, hi = FLOOR.length; while (lo < hi) { const m = (lo + hi) >> 1; if (FLOOR[m] < key) lo = m + 1; else hi = m; }
    for (; lo < FLOOR.length && FLOOR[lo] < key + 8192; lo++) {
      const d = Math.abs((FLOOR[lo] % 8192 >> 3) / 50 + FLOOR_LOW - y); if (d < reach && d + aside < best) { best = d + aside; kind = FLOOR[lo] & 7; }
    }
  }
  return kind;
}
// a file of arrays: the length of its header, the header (JSON: name -> [type, place, count]), the arrays
export function unpack(buffer) {
  const long = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long)));
  const types = { f8: Float64Array, f4: Float32Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array };
  for (const [name, [type, at, count]] of Object.entries(head.arrays)) head[name] = new types[type](buffer, 4 + long + at, count);
  return head;
}
export const materials = new Map();
let name;
for (const line of mtl.split(/\r?\n/)) {
  const [key, value] = line.trim().split(/\s+/);
  if (key === 'newmtl') name = value;
  if (key === 'map_Kd') materials.set(name, new URL('textures/' + value.replace(/\.tga$/i, '.png'), assetDir).href);
}

const ROOF = 43;   // the roofs' material ids: 43 flat, 44 upright, 45 wood
const wooden = new Set([2, 9, 12, 17, 20, 21, 31, 45]);
const doors = new Set([26, 29]);
const propDensity = { barrel: 0.85, car: 1.2, sandbag: 1.6 };
const collisionCells = Array.from({ length: SIZE * SIZE }, () => []);
const WALKABLE_NORMAL = 0.66, STEEP_MIN = 0.03;   // (below STEEP_MIN: an upright wall)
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
if (DUST2) for (const [x0, y0, x1, y1, z] of roofCaps) {
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  addPolygon(corners.map(([x, y]) => ({ point: toWorld([x, y, z]), uv: [x / 1024, y / 768] })), true);
}

// One more crate, 40 units, on top of the 64-unit one of the jump boxes at the CT passage's mouth, against the wall to its west:
// the step from those boxes (4.27 m) over the A site's parapet (6.50 m). Solid and drawn with the map's own crate textures.
if (DUST2) {
  groupId = -1;
  const [x0, y0, z0] = toWorld([544, 2400, 40]), [x1, y1, z1] = toWorld([584, 2360, 80]);
  const side = [[0, -1], [1, -1], [1, 0], [0, 0]], lid = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const face = (id, uv, corners) => {
    material = id; group = geometryGroups.get(id);
    addPolygon(corners.map((point, i) => ({ point, uv: uv[i] })), false);
  };
  face(2, side, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
  face(2, side, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
  face(2, side, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
  face(2, side, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
  face(9, lid, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]);
  // most of it stands clear of the crate below: on a wall bracket (only drawn)
  face(9, lid, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  material = 9; group = geometryGroups.get(material); groupId = 4;
  for (const z of [z0 + 0.12, z1 - 0.12]) {
    beam([x0, y0 - 0.04, z], [x0 + 0.8, y0 - 0.04, z], 0.08, 0.08, [0, 0, 1], 0);
    beam([x0 + 0.04, y0 - 0.08, z], [x0 + 0.04, y0 - 0.8, z], 0.08, 0.08, [0, 0, 1], 1);
    beam([x0 + 0.06, y0 - 0.7, z], [x0 + 0.66, y0 - 0.07, z], 0.07, 0.07, [0, 0, 1], 0);
  }
}

// The step in Mid: a panel of three thick boards, one above the other, against the south side of the big crate, just deep enough to stand on.
// 52 units up: one jump from the street onto it, one onto the crate (96 units), a crouch-jump from there over the parapet of Catwalk (160)
if (DUST2) {
  const X0 = 71.21, X1 = 73.61, Z = 65.5, HIGH = 1.32, DEEP = 0.22, GAP = 0.025, board = HIGH / 3;
  material = 9; group = geometryGroups.get(material); groupId = 4;   // (the boards are only drawn)
  for (let i = 0; i < 3; i++) {
    const y = board * (i + 0.5), z = Z + 0.005 + DEEP / 2;
    beam([X0 + [0, 0.03, 0.01][i], y, z], [X1 - [0.02, 0, 0.04][i], y, z], board - (i < 2 ? 0.01 : 0), DEEP, [0, 1, 0], [2, 0, 1][i]);
  }
  // solid: one block, clear of the crate by more than the 2 cm a bullet goes on past a hole (sim.js trace), or it would start again inside the crate
  groupId = -1; const z = Z + (GAP + 0.005 + DEEP) / 2; beam([X0, HIGH / 2, z], [X1, HIGH / 2, z], HIGH, DEEP + 0.005 - GAP, [0, 1, 0], 0, 0.85);
}

// The props' solids: collision only, props.js draws the models
groupId = -1;
if (DUST2) for (const prop of PROPS) {
  material = PROP_MATERIAL[prop.kind];
  for (const face of propFaces(prop)) addPolygon(face.map(point => ({ point })), false, propDensity[prop.kind]);
}

// The roofs (tools/gen-roofs.mjs): a grenade that clears a wall lands on the building behind it. Solid and drawn, nobody walks there.
if (DUST2 && !globalThis.noRoofs) {
  for (const id of [ROOF, ROOF + 1, ROOF + 2]) geometryGroups.set(id, { positions: [], normals: [], uv: [], roof: { positions: [], normals: [], uv: [] }, top: true });
  const X = i => GRID.x + i * GRID.u, Z = k => GRID.z + k * GRID.u, put = corners => addPolygon(corners.map(point => ({ point, uv: [0, 0] })), false);
  material = ROOF; group = geometryGroups.get(material);
  for (const [i, k, i1, k1, y] of FLATS) put([[X(i), y, Z(k)], [X(i), y, Z(k1)], [X(i1), y, Z(k1)], [X(i1), y, Z(k)]]);
  material = ROOF + 1; group = geometryGroups.get(material);
  for (const [axis, line, from, to, low, high, side] of RISERS) {
    const at = (s, y) => axis ? [X(s), y, Z(line)] : [X(line), y, Z(s)], [a, b] = (side > 0) === !axis ? [to, from] : [from, to];
    put([at(a, low), at(b, low), at(b, high), at(a, high)]);
  }
  for (const top of ROOFTOPS) for (const [id, corners, uv] of rooftopFaces(top)) {
    material = id; group = geometryGroups.get(id);
    for (const [, y] of corners) bounds.max[1] = Math.max(bounds.max[1], y);
    addPolygon(corners.map((point, i) => ({ point, uv: uv?.[i] ?? [0, 0] })), false);
  }
}

// A wooden beam or board from a to b (its two ends, [x, y, z]), w across and h thick; across: the direction of w; board: which one of the
// plank texture (0 to 2), its grain along the beam
function beam(a, b, w, h, across, board, solid = 0) {
  const [u0, u1] = [[0.07, 0.18], [0.295, 0.385], [0.497, 0.617]][board], v0 = 0.02, v1 = 0.49;
  const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), n = d.map(v => v / l);
  const up = [n[1] * across[2] - n[2] * across[1], n[2] * across[0] - n[0] * across[2], n[0] * across[1] - n[1] * across[0]];
  const at = (e, i, j) => e.map((v, k) => v + across[k] * i * w / 2 + up[k] * j * h / 2), end = v0 + (v1 - v0) * Math.min(1, l / 1.7), thin = u0 + (u1 - u0) * Math.min(1, h / w);
  const face = (corners, u, v = end) => addPolygon(corners.map((point, i) => ({ point, uv: [[u0, v], [u, v], [u, v0], [u0, v0]][i] })), false, solid);
  for (const [i, j, k, m, u] of [[-1, 1, 1, 1, u1], [1, -1, -1, -1, u1], [1, 1, 1, -1, thin], [-1, -1, -1, 1, thin]]) face([at(b, i, j), at(b, k, m), at(a, k, m), at(a, i, j)], u);
  for (const [e, s] of [[a, 1], [b, -1]]) face([at(e, -s, 1), at(e, s, 1), at(e, s, -1), at(e, -s, -1)], u1, v0 + 0.02);
}

function addPolygon(corners, doubleSided, solid = 0) {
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
    const density = (solid || (doors.has(material) ? 0.35 : wooden.has(material) ? 0.85 : 1.2)) / LEGACY_GROW;   // (the wallPen budgets were tuned on the smaller map)
    const steepBank = groupId === 0 && material === 11 && ny > 0 && ny < WALKABLE_NORMAL &&
      x1 > bankX0 && x0 < bankX1 && z1 > bankZ0 && z0 < bankZ1;
    const face = { a, b, c, e, f, nx, ny, nz, x0, x1, y0, y1, z0, z1, material, density, steepBank };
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
    if (solid) continue;
    // Downward-facing ceilings can be hidden in the developer inspector.
    const render = ny < -0.65 && !group.top ? group.roof : group;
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
// The other maps' triangles. material: the kind of surface (KINDS), through: it stops bodies only (a grille, a wall nobody sees)
export const KINDS = ['stone', 'tile', 'wood', 'metal', 'sand', 'glass', 'cloth', 'roof'];
const DENSITY = [1.2, 1.2, 0.85, 1, 1.2, 0.1, 0.1, 1.2];
// Walls nobody sees, added to a baked map where a jump leads out of it: [x0, z0, x1, z1, y0, y1], upright, stopping bodies only.
// Mirage: north and west of the van at B, from its roof one got over the walls into the yard behind.
const CLIPS = { mirage: [[23.3, 26.65, 31.2, 26.65, 6.5, 20], [23.3, 26.65, 23.3, 33.6, 6.5, 20]] }[MAP_ID] || [];
if (solid) {
  const clips = CLIPS.flatMap(([x0, z0, x1, z1, y0, y1]) => [x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0]), baked = solid.tri.length / 9;
  const V = clips.length ? [...solid.tri, ...clips] : solid.tri;
  for (let i = 0; i < V.length; i += 9) {
    const a = [V[i], V[i + 1], V[i + 2]], b = [V[i + 3], V[i + 4], V[i + 5]], c = [V[i + 6], V[i + 7], V[i + 8]];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0];
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]);
    if (x1 < 0 || x0 > SIZE || z1 < 0 || z0 > SIZE) continue;
    const kind = i / 9 < baked ? solid.kind[i / 9] : KINDS.indexOf('roof') | 128, material = kind & 127;
    const at = triangles.push({ a, b, c, e, f, nx, ny, nz, x0, x1, y0, y1, z0, z1, material, density: DENSITY[material] / LEGACY_GROW, steepBank: false, through: kind > 127, part: solid.part && i / 9 < baked ? solid.part[i / 9] : 0 }) - 1;
    for (let z = Math.max(0, Math.floor(z0 - 1e-7)); z <= Math.min(SIZE - 1, Math.floor(z1)); z++) for (let x = Math.max(0, Math.floor(x0 - 1e-7)); x <= Math.min(SIZE - 1, Math.floor(x1)); x++) collisionCells[z * SIZE + x].push(at);
    for (let k = 0; k < 3; k++) { const p = [a, b, c][k]; for (let q = 0; q < 3; q++) { bounds.min[q] = Math.min(bounds.min[q], p[q]); bounds.max[q] = Math.max(bounds.max[q], p[q]); } }
  }
}
if (!triangles.length) throw new Error('The supplied map has no collision triangles.');

const EPS = 1e-5;
const visited = new Uint32Array(triangles.length);
let query = 0;
const cellAt = (x, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE ? collisionCells[z * SIZE + x] : null;

// The same triangles and cells once more as flat arrays, for the ray loops below (the bots cast tens of thousands of rays per second).
// TRI: 15 numbers per triangle (corner a, edges e and f, bounds x0 x1 y0 y1 z0 z1). Cell c holds the triangles
// CELL_TRI[CELL_AT[c]] .. CELL_TRI[CELL_AT[c + 1] - 1].
const TRI = new Float64Array(triangles.length * 15);
triangles.forEach((t, i) => TRI.set([...t.a, ...t.e, ...t.f, t.x0, t.x1, t.y0, t.y1, t.z0, t.z1], i * 15));
// What breaks (map.json 'breaks', numbered from 1 as in the triangles' part): a broken thing's triangles are moved out of every ray's and body's reach
export const BREAKS = MAP_INFO?.breaks || [];
let gone = 0;   // bit k - 1: thing k is broken
export const isBroken = (part) => (gone >> (part - 1) & 1) === 1;
export function setBroken(mask) {
  if (mask === gone) return;
  const was = gone; gone = mask;
  triangles.forEach((t, i) => {
    if (!t.part || !((was ^ mask) >> (t.part - 1) & 1)) return;
    if (isBroken(t.part)) { t.at = t.x0; t.x0 = TRI[i * 15 + 9] = Infinity; } else t.x0 = TRI[i * 15 + 9] = t.at;
  });
}
const CELL_AT = new Int32Array(SIZE * SIZE + 1);
collisionCells.forEach((cell, i) => { CELL_AT[i + 1] = CELL_AT[i] + cell.length; });
const CELL_TRI = new Int32Array(CELL_AT[SIZE * SIZE]);
collisionCells.forEach((cell, i) => CELL_TRI.set(cell, CELL_AT[i]));
// what a ray meets: everything on Dust2, without the see-through triangles elsewhere
let RAY_AT = CELL_AT, RAY_TRI = CELL_TRI;
if (solid) {
  RAY_AT = new Int32Array(SIZE * SIZE + 1); const list = [];
  for (let c = 0; c < SIZE * SIZE; c++) { for (const i of collisionCells[c]) if (!triangles[i].through) list.push(i); RAY_AT[c + 1] = list.length; }
  RAY_TRI = Int32Array.from(list);
}
const SLACK = 0.01;   // for the bounds test: a hit may lie EPS of an edge outside its triangle (under a millimetre on this map)

// Möller–Trumbore on both sides. The sign also distinguishes entering from exiting a solid. o: the triangle's place in TRI
function intersect(o, x, y, z, dx, dy, dz, min, max, side) {
  const T = TRI, e0 = T[o + 3], e1 = T[o + 4], e2 = T[o + 5], f0 = T[o + 6], f1 = T[o + 7], f2 = T[o + 8];
  const px = dy * f2 - dz * f1, py = dz * f0 - dx * f2, pz = dx * f1 - dy * f0;
  const det = e0 * px + e1 * py + e2 * pz;
  if (det < 1e-10 && det > -1e-10 || side && det * side <= 0) return Infinity;
  const sx = x - T[o], sy = y - T[o + 1], sz = z - T[o + 2];
  const u = (sx * px + sy * py + sz * pz) / det;
  if (u < -EPS || u > 1 + EPS) return Infinity;
  const qx = sy * e2 - sz * e1, qy = sz * e0 - sx * e2, qz = sx * e1 - sy * e0;
  const v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < -EPS || u + v > 1 + EPS) return Infinity;
  const distance = (f0 * qx + f1 * qy + f2 * qz) / det;
  return distance >= min && distance <= max ? distance : Infinity;
}

// Does triangle i, which stopped an earlier ray, stop this one too? Rays come in bundles (a body's silhouette seen from one eye), so
// it mostly does. Only a clear yes counts (the hit well inside a grid cell of the triangle), so the answer is what the walk would give.
function stops(i, x, y, z, dx, dy, dz, min, max, side) {
  const o = i * 15, t = intersect(o, x, y, z, dx, dy, dz, min, max, side);
  if (t === Infinity) return false;
  const T = TRI, hx = x + dx * t, hz = z + dz * t, fx = hx - Math.floor(hx), fz = hz - Math.floor(hz);
  return fx > 1e-6 && fx < 1 - 1e-6 && fz > 1e-6 && fz < 1 - 1e-6 && hx > 0 && hx < SIZE && hz > 0 && hz < SIZE &&
    hx > T[o + 9] - 1e-9 && hx < T[o + 10] + 1e-9 && hz > T[o + 13] - 1e-9 && hz < T[o + 14] + 1e-9;
}
let stop0 = 0, stop1 = 0;   // the last two triangles that stopped a ray

// Walks the grid cells under the ray. any: the first triangle found in the way will do. -> its index or -1, its distance in rayT
let rayT = 0;
function castRay(x, y, z, dx, dy, dz, max, side, min, any) {
  // Clip to the indexed map before traversing grid cells along the projected ray.
  let enter = 0, leave = max;
  if (dx < 1e-12 && dx > -1e-12) { if (x < 0 || x >= SIZE) return -1; }
  else { const a = -x / dx, b = (SIZE - x) / dx; enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b)); }
  if (dz < 1e-12 && dz > -1e-12) { if (z < 0 || z >= SIZE) return -1; }
  else { const a = -z / dz, b = (SIZE - z) / dz; enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b)); }
  if (enter > leave) return -1;
  if (any && enter === 0) {
    if (stops(stop0, x, y, z, dx, dy, dz, min, leave, side)) return stop0;
    if (stops(stop1, x, y, z, dx, dy, dz, min, leave, side)) { const i = stop1; stop1 = stop0; return (stop0 = i); }
  }
  let cx = Math.floor(Math.max(0, Math.min(SIZE - EPS, x + dx * (enter + EPS))));
  let cz = Math.floor(Math.max(0, Math.min(SIZE - EPS, z + dz * (enter + EPS))));
  const sx = Math.sign(dx), sz = Math.sign(dz);
  const deltaX = sx ? Math.abs(1 / dx) : Infinity, deltaZ = sz ? Math.abs(1 / dz) : Infinity;
  let nextX = sx ? ((sx > 0 ? cx + 1 : cx) - x) / dx : Infinity;
  let nextZ = sz ? ((sz > 0 ? cz + 1 : cz) - z) / dz : Infinity;
  const mark = ++query, T = TRI;
  let hit = -1, best = leave;
  // the box the rest of the ray can touch: most of a cell's triangles (the floor under a level ray, say) are ruled out by it alone
  let ex = x + dx * best, ey = y + dy * best, ez = z + dz * best;
  const lx = (ex < x ? ex : x) - SLACK, hx = (ex > x ? ex : x) + SLACK, lz = (ez < z ? ez : z) - SLACK, hz = (ez > z ? ez : z) + SLACK;
  let ly = (ey < y ? ey : y) - SLACK, hy = (ey > y ? ey : y) + SLACK;
  while (cx >= 0 && cx < SIZE && cz >= 0 && cz < SIZE) {
    const c = cz * SIZE + cx;
    for (let k = RAY_AT[c], end = RAY_AT[c + 1]; k < end; k++) {
      const i = RAY_TRI[k];
      if (visited[i] === mark) continue;
      visited[i] = mark;
      const o = i * 15;
      if (T[o + 11] > hy || T[o + 12] < ly || T[o + 9] > hx || T[o + 10] < lx || T[o + 13] > hz || T[o + 14] < lz) continue;
      const distance = intersect(o, x, y, z, dx, dy, dz, min, best, side);
      if (distance === Infinity) continue;
      if (any) { stop1 = stop0; stop0 = i; return i; }
      best = distance;
      hit = i;
      ey = y + dy * best; ly = (ey < y ? ey : y) - SLACK; hy = (ey > y ? ey : y) + SLACK;
    }
    if ((nextX < nextZ ? nextX : nextZ) > best || !sx && !sz) break;
    if (nextX < nextZ) { cx += sx; nextX += deltaX; }
    else { cz += sz; nextZ += deltaZ; }
  }
  rayT = best;
  return hit;
}

export function meshRaycast(x, y, z, dx, dy, dz, max, side = 0, min = EPS) {
  const i = castRay(x, y, z, dx, dy, dz, max, side, min, false);
  if (i < 0) return null;
  const hit = triangles[i], best = rayT;
  const flip = side === 0 && hit.nx * dx + hit.ny * dy + hit.nz * dz > 0 ? -1 : 1;
  return { t: best, x: x + dx * best, y: y + dy * best, z: z + dz * best,
    nx: flip * hit.nx, ny: flip * hit.ny, nz: flip * hit.nz, material: hit.material, density: hit.density, ...(hit.part ? { part: hit.part } : null) };
}
// Is anything in the way: meshRaycast(...) !== null, without looking for the nearest
export const meshRayBlocked = (x, y, z, dx, dy, dz, max, side = 0, min = EPS) => castRay(x, y, z, dx, dy, dz, max, side, min, true) >= 0;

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
// strict (WALL, a body in the air): no steep face counts as a step up, a jump at a sloped ledge must not end inside it; (GROUND): without the see-through triangles, the floor of what rays meet
function footprint(mode, x, z, radius, bottom, top, feet = bottom, strict = false) {
  const x0 = x - radius + EPS, x1 = x + radius - EPS;
  const z0 = z - radius + EPS, z1 = z + radius - EPS;
  const mark = ++query, T = TRI;
  let result = mode === GROUND ? -Infinity : Infinity;
  for (let cz = Math.floor(z0); cz <= Math.floor(z1); cz++) {
    for (let cx = Math.floor(x0); cx <= Math.floor(x1); cx++) {
      if (cx < 0 || cx >= SIZE || cz < 0 || cz >= SIZE) continue;
      const c = cz * SIZE + cx;
      for (let k = CELL_AT[c], end = CELL_AT[c + 1]; k < end; k++) {
        const i = CELL_TRI[k];
        if (visited[i] === mark) continue;
        visited[i] = mark;
        const o = i * 15;
        if (x1 < T[o + 9] || x0 > T[o + 10] || z1 < T[o + 13] || z0 > T[o + 14]) continue;
        const t = triangles[i];
        if (mode === GROUND && (strict && t.through || t.ny < WALKABLE_NORMAL || t.y0 > top + EPS || t.y1 <= result)) continue;
        if (mode === CEILING && (t.ny > -WALKABLE_NORMAL || t.y1 < bottom - EPS || t.y0 >= result)) continue;
        // The rock bank can be slid down, but must never count as a step up.
        const wallBottom = t.steepBank || strict && t.ny > STEEP_MIN && t.ny < WALKABLE_NORMAL ? feet : bottom;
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
export const meshFloor = (x, z, maxY) => footprint(GROUND, x, z, 0.001, -Infinity, maxY, -Infinity, true);
export const meshCeiling = (x, z, radius, feet) => footprint(CEILING, x, z, radius, feet, Infinity);

// Keep player feet below the B wall trim while leaving the doors, window and sill usable.
export function bWallRoofLimit(x, z, radius) {
  return DUST2 && x + radius > roofX0 && x - radius < roofX1 && z + radius > roofZ0 && z - radius < roofZ1
    ? roofFeet : Infinity;
}

// The highest steep face under a body (the bevels over doors and along walls, the rock above the B Window ramp): it is no ground to stand
// on, but it catches a falling player, who slides off it instead of sinking in.
const steepHit = { y: 0, nx: 0, ny: 0, nz: 0 };
export function steepContact(x, z, radius, maxY) {
  const x0 = x - radius + EPS, x1 = x + radius - EPS;
  const z0 = z - radius + EPS, z1 = z + radius - EPS;
  const mark = ++query;
  let hit = null, height = -Infinity;
  for (let cz = Math.max(0, Math.floor(z0)); cz <= Math.min(SIZE - 1, Math.floor(z1)); cz++) {
    for (let cx = Math.max(0, Math.floor(x0)); cx <= Math.min(SIZE - 1, Math.floor(x1)); cx++) {
      const c = cz * SIZE + cx;
      for (let k = CELL_AT[c], end = CELL_AT[c + 1]; k < end; k++) {
        const i = CELL_TRI[k];
        if (visited[i] === mark) continue;
        visited[i] = mark;
        const t = triangles[i];
        if (t.ny <= STEEP_MIN || t.ny >= WALKABLE_NORMAL || t.y0 > maxY || t.y1 <= height || x1 < t.x0 || x0 > t.x1 || z1 < t.z0 || z0 > t.z1) continue;
        if (clipHeight(t, x0, x1, z0, z1) && patchMax <= maxY + EPS && patchMax > height) { height = patchMax; hit = t; }
      }
    }
  }
  if (!hit) return null;
  steepHit.y = height; steepHit.nx = hit.nx; steepHit.ny = hit.ny; steepHit.nz = hit.nz;
  return steepHit;
}

export function meshBlocked(x, z, feet, step, radius, head, support = meshGround(x, z, radius, feet + step), strict = false) {
  if (x - radius < 0 || x + radius >= SIZE || z - radius < 0 || z + radius >= SIZE) return true;
  const nextFeet = Math.max(feet, support);
  if (nextFeet > bWallRoofLimit(x, z, radius)) return true;
  return footprint(WALL, x, z, radius, feet + step, nextFeet + head, feet, strict);
}

// The upward faces at a point, lowest first, for the radar and the two navigation levels.
export function floorLevels(x, z) {
  const levels = [];
  for (const i of cellAt(Math.floor(x), Math.floor(z)) || []) {
    const t = triangles[i];
    if (t.ny < WALKABLE_NORMAL) continue;
    const distance = intersect(i * 15, x, bounds.max[1] + 1, z, 0, -1, 0, 0, Infinity, 1);
    const y = bounds.max[1] + 1 - distance;
    if (Number.isFinite(y) && !levels.some(level => Math.abs(level.y - y) < EPS)) levels.push({ y, material: t.material });
  }
  return levels.sort((a, b) => a.y - b.y);
}
