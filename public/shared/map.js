// Shared gameplay metadata for the supplied OBJ. Physics uses the source triangles;
// the metre grid is a view of the walkable surfaces for radar and bot queries.
import { KINDS, SIZE, STEP_HEIGHT, MAP_SCALE, LEGACY_GROW, fromLegacy, scaleMapPoint, floorLevels, floorKindAt, meshGround, meshRayBlocked, meshRaycast } from './map-mesh.js';
import { MOVE } from './body.js';
import { navNodes, nearestNode } from './map-nav.js';
import { LINEUPS as DUST2_LINEUPS } from './lineups.js';
import { DUST2, MAP_ID } from './map-id.js';
export { SIZE } from './map-mesh.js';
export { findPath, distField, lineWalkable } from './map-nav.js';

const OTHER = DUST2 ? null : await import(`./map-${MAP_ID}.js`);   // the same tables for another map
export const HERE = OTHER;   // (its look and its menu views: LOOK, QUIET, AREAS)
export const LINEUPS = DUST2 ? DUST2_LINEUPS : OTHER.LINEUPS;
export const SETUPS = OTHER ? OTHER.SETUPS : null;   // (null: Dust2's own, setups.js)

export const MAT = { WALL: 0, SAND: 1, TILE: 2, CRATE: 3 };
export const H = new Float32Array(SIZE * SIZE);
export const M = new Uint8Array(SIZE * SIZE);
export const WALK = new Uint8Array(SIZE * SIZE);
export const DECK = new Map();
export const JUMPS = [];

const floorPalette = new Map(DUST2 ? [[5, MAT.TILE], [15, MAT.TILE], [25, MAT.TILE]] : [[KINDS.indexOf('stone'), MAT.TILE], [KINDS.indexOf('tile'), MAT.TILE]]);
const index = (x, z) => Math.floor(z) * SIZE + Math.floor(x);
const inBounds = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
const samples = Array.from({ length: SIZE * SIZE }, () => []);
for (const node of navNodes) samples[index(node.x, node.z)].push(node);
for (let i = 0; i < samples.length; i++) {
  const nodes = samples[i];
  if (!nodes.length) continue;
  nodes.sort((a, b) => a.y - b.y);
  const low = nodes[0], high = nodes.at(-1);
  H[i] = low.y;
  M[i] = floorPalette.get(low.material) || MAT.SAND;
  WALK[i] = 1;
  if (high.y - low.y >= 1.75 * LEGACY_GROW) DECK.set(i, high.y);
}

export const isSolid = material => material === MAT.WALL;
export const inRect = (r, x, z) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;

export function heightAt(x, z) {
  if (!inBounds(x, z)) return 0;
  const cell = index(x, z);
  const levels = floorLevels(x, z).filter(level => DUST2 ? level.material < 43 : level.y < 12 && level.material !== KINDS.indexOf('roof'));   // (streets and floors, not the roofs over them)
  if (!WALK[cell]) return levels[0]?.y ?? 0;
  const ref = H[cell];
  let height = ref, best = Infinity;
  for (const level of levels) {
    const delta = Math.abs(level.y - ref);
    if (delta < best) { best = delta; height = level.y; }
  }
  return height;
}

export function standHeight(x, z, refY) {
  const y = meshGround(x, z, 0.001, refY + STEP_HEIGHT);
  return Number.isFinite(y) ? y : heightAt(x, z);
}

// Footstep surface under (x, z) at about height y: the walkable face closest to y, by its texture
// ('tile' = the paved floors, 'wood' = crates / planks / doors, 'metal' = the army crates, barrels and cars, else 'sand').
const WOOD_MATS = new Set(DUST2 ? [2, 7, 9, 12, 17, 23, 26, 28, 29, 30] : [KINDS.indexOf('wood')]), METAL_MATS = new Set(DUST2 ? [20, 21, 31, 40, 41] : [KINDS.indexOf('metal')]);   // (40, 41: barrels and cars, props.js)
const SAND_MATS = new Set(DUST2 ? [6, 22, 42] : [KINDS.indexOf('sand')]);
// what a wall face sounds like when something hits it
export const wallSurface = (material) => METAL_MATS.has(material) ? 'metal' : WOOD_MATS.has(material) ? 'wood' : SAND_MATS.has(material) ? 'sand' : 'stone';
export function floorSurfaceAt(x, z, y) {
  if (!inBounds(x, z)) return 'sand';
  const drawn = floorKindAt(x, z, y);
  if (drawn >= 0) return KINDS[drawn] === 'stone' ? 'tile' : KINDS[drawn];
  let best = null, gap = 0.8;
  for (const level of floorLevels(x, z)) { const d = Math.abs(level.y - y); if (d < gap) { gap = d; best = level; } }
  if (!best) return 'sand';
  return floorPalette.has(best.material) ? 'tile' : METAL_MATS.has(best.material) ? 'metal' : WOOD_MATS.has(best.material) ? 'wood' : 'sand';
}

export const raycast = meshRaycast;
export const rayBlocked = meshRayBlocked;

export function nearestWalkable(x, z, radius = 8) {
  const node = nearestNode(x, z, radius);
  return node ? index(node.x, node.z) : -1;
}

export function randomWalkableIn(rect) {
  const nodes = navNodes.filter(n => inRect(rect, n.x, n.z) && (rect.minY === undefined || n.y >= rect.minY && n.y <= rect.maxY));
  const node = nodes[Math.floor(Math.random() * nodes.length)] ||
    nearestNode((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, SIZE);
  return [node.x, node.z];
}

export function scaleMapRect(x0, z0, x1, z1) {
  const [left, north] = scaleMapPoint(x0, z0), [right, south] = scaleMapPoint(x1, z1);
  return { x0: left, z0: north, x1: right, z1: south };
}

export const SITES = OTHER ? OTHER.SITES : {
  A: { ...scaleMapRect(65.4, 12.8, 73.2, 23.25), minY: 3.35 * MAP_SCALE, maxY: 4.25 * MAP_SCALE },
  B: { ...scaleMapRect(15.45, 12.55, 25.95, 26.9), minY: 2 * MAP_SCALE, maxY: 3.2 * MAP_SCALE },
};

// Centres of the painted X marks on the imported floor materials (15 and 25).
export const PLANT_HEIGHT_TOLERANCE = 0.22;
const PLANT_RADIUS = 1.8 * LEGACY_GROW;
const plantZone = (x, y, z) => { const [px, pz] = fromLegacy(x, z); return { x: px, y: y * LEGACY_GROW, z: pz, radius: PLANT_RADIUS }; };
// (Dust2: circles round the marks; elsewhere boxes, half sides hx and hz)
const plantBox = (s) => { const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, hx = (s.x1 - s.x0) / 2, hz = (s.z1 - s.z0) / 2; return { x, y: s.floor ?? meshGround(x, z, 0.1, s.y1 + 0.5), z, hx, hz, radius: Math.min(hx, hz) }; };
export const PLANT_ZONES = OTHER ? { A: plantBox(SITES.A), B: plantBox(SITES.B) } : { A: plantZone(73.9072, 3.9424, 25.2608), B: plantZone(25.2256, 2.2528, 20.3) };
const plantZones = Object.entries(PLANT_ZONES);
const withinPlantZone = (zone, x, y, z, margin = 0) =>
  Math.abs(y - zone.y) <= PLANT_HEIGHT_TOLERANCE &&
  (zone.hx ? Math.abs(x - zone.x) <= zone.hx - margin && Math.abs(z - zone.z) <= zone.hz - margin : (x - zone.x) ** 2 + (z - zone.z) ** 2 <= (zone.radius - margin) ** 2);

export const SITE_LABEL = Object.fromEntries(plantZones.map(([site, { x, z }]) => [site, [x, z]]));
export const siteAt = (x, y, z) => plantZones.find(([, zone]) => withinPlantZone(zone, x, y, z))?.[0] ?? null;

// Bot targets leave room for the movement tolerance around their destination.
export const PLANT_SPOTS = Object.fromEntries(plantZones.map(([site, zone]) =>
  [site, navNodes.filter(({ x, y, z }) => withinPlantZone(zone, x, y, z, 0.45))]));

export const BUYZONES = OTHER ? OTHER.BUYZONES : {
  T: scaleMapRect(34, 72.25, 54, 77.6),
  CT: [scaleMapRect(45.8, 22, 56.6, 28.7)],
};
export const inBuyZone = (team, x, z) => [].concat(BUYZONES[team] || []).some(rect => inRect(rect, x, z));
export const SPAWN_LOOK = OTHER ? OTHER.SPAWN_LOOK : { T: scaleMapPoint(37, 74.1), CT: scaleMapPoint(43, 27.35) };
const spawnSeeds = {
  T: [[42.25, 74.25], [44.25, 74.25], [46.25, 74.25], [48.25, 74.25], [50.25, 74.25],
    [41.25, 76.25], [43.25, 76.25], [45.25, 76.25], [47.25, 76.25], [49.25, 76.25]],
  CT: [[46.75, 26.75], [48.75, 26.75], [50.75, 26.75], [52.75, 26.75], [54.75, 26.75],
    [47.75, 27.75], [49.75, 27.75], [51.75, 27.75], [53.75, 27.75], [55.75, 27.75]],
};
export const SPAWNS = OTHER ? Object.fromEntries(Object.entries(OTHER.SPAWNS).map(([team, points]) => [team, points.map(([x, y, z]) => { const n = nearestNode(x, z, 2, y - 1); return [n.x, n.z]; })])) : Object.fromEntries(Object.entries(spawnSeeds).map(([team, points]) => [
  team, points.map(([x, z]) => {
    const node = nearestNode(...scaleMapPoint(x, z), 2, team === 'CT' ? 0 : undefined);
    if (!node) throw new Error(`Invalid ${team} spawn at ${x}, ${z}`);
    return [node.x, node.z];
  }),
]));

// Each landmark pairs a coordinate in the procedural layout with its location in the supplied model.
const landmarks = [
  ['T Spawn', 49, 75, 44, 74.7], ['T Ramp', 34, 74, 30.7, 74.4],
  ['Outside Tunnels', 22, 76, 21.7, 73], ['Outside Tunnels', 16, 58, 21.7, 56],
  ['Tunnels', 21, 47, 22.1, 47.5], ['Upper Tunnels', 17, 39, 19.3, 40.5],
  ['Lower Tunnels', 38, 36, 36, 38.4], ['B Tunnel', 16, 31, 17.7, 32.9],
  ['B Plat', 15, 12, 16, 14.4], ['B Site', 22, 17, 21.4, 18.6],
  ['Back Site', 25, 9, 19.7, 16.3], ['B Doors', 29, 19, 28.1, 26.5],
  ['B Window', 29, 15, 28.3, 19.4], ['B Approach', 18, 25, 21.4, 27],
  ['CT Mid', 38, 20, 35, 24.5], ['Mid Doors', 44, 28, 43.35, 35.6],
  ['Mid', 44, 38, 43.4, 41], ['Top Mid', 48, 55, 46.4, 54.5],
  ['Suicide', 43, 62, 43, 60.3], ['T Exit', 43, 67, 43, 68.5],
  ['Catwalk', 49, 41, 47.2, 41.5], ['Short', 53, 33, 49.3, 37.5],
  ['Stairs', 59, 28, 56.5, 33.3], ['A Short', 59.5, 23, 56.5, 29.6],
  ['CT Tunnel', 53, 22, 52.5, 26.5], ['CT Road', 70, 26.5, 66, 26.9],
  ['A Site', 66, 17, 66.5, 19.2], ['A Default', 73, 14, 69.5, 17.9],
  ['Goose', 73, 7, 69.4, 13.6], ['A Ramp', 81, 21, 74.3, 25.8],
  ['Long A', 81, 31, 73.5, 35.6], ['Long Corner', 70, 42, 68.8, 47.2],
  ['Pit', 82, 51, 73.8, 59.4], ['Long Doors', 63, 49, 59.5, 50.7],
  ['Outside Long', 61, 57, 56.6, 58.4], ['Outside Long', 57, 67, 53.7, 66.4],
];

function translate(x, z) {
  const closest = landmarks.map(([, ox, oz, nx, nz]) => [(x - ox) ** 2 + (z - oz) ** 2, nx - ox, nz - oz])
    .sort((a, b) => a[0] - b[0]).slice(0, 4);
  let dx = 0, dz = 0, total = 0;
  for (const [distance, sx, sz] of closest) {
    const weight = 1 / (0.75 + distance);
    dx += sx * weight; dz += sz * weight; total += weight;
  }
  return scaleMapPoint(x + dx / total, z + dz / total);
}

export function mapTacticPoint(x, z) {
  const [tx, tz] = translate(x, z);
  const node = nearestNode(tx, tz, 5 * LEGACY_GROW);
  return node ? [node.x, node.z] : [tx, tz];
}

function translateRect(x0, z0, x1, z1) {
  const corners = [translate(x0, z0), translate(x1, z1), translate(x1, z0), translate(x0, z1)];
  return [Math.min(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1])),
    Math.max(...corners.map(p => p[0])), Math.max(...corners.map(p => p[1]))];
}

function translateTactics(value, key) {
  if (Array.isArray(value)) {
    if (value.length && value.every(Number.isFinite)) {
      if (value.length === 4) return translateRect(...value);
      if (value.length === 2 && key !== 'cover') return mapTacticPoint(...value);
      return value;
    }
    return value.map(item => translateTactics(item, key));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, translateTactics(item, name)]));
  }
  return value;
}

const calloutLocations = OTHER ? OTHER.CALLOUTS : landmarks.map(([name, , , x, z]) => [name, ...scaleMapPoint(x, z)]);
export const CALLOUTS = calloutLocations.filter(([name], i, all) => all.findIndex(row => row[0] === name) === i);
const [shortX, shortZ] = scaleMapPoint(53, 33);
export function calloutAt(x, z, y) {
  const deck = DUST2 ? DECK.get(index(x, z)) : undefined;
  if (deck !== undefined && Math.abs(deck - y) < 0.55 && x >= shortX && z <= shortZ) return 'A Short';
  let label = '', best = Infinity;
  for (const [name, cx, cz, cy] of calloutLocations) {
    const distance = (x - cx) ** 2 + (z - cz) ** 2 + (cy !== undefined && Math.abs(cy - y) > 2 ? 900 : 0);
    if (distance < best) { label = name; best = distance; }
  }
  return label;
}

const referenceSpots = {
  A: {
    hold: [[64, 15], [73, 7], [67, 21], [78, 19], [62, 19]],
    watchCT: [[81, 32], [59, 29], [78.5, 9.5]],
    watchT: [[79, 25], [59, 29], [60, 22]],   // (the A Ramp where the CT road comes out, the Stairs, A Short)
  },
  B: {
    hold: [[15, 13], [23, 10], [26, 20], [16, 24], [24, 17]],
    watchCT: [[16, 31], [29, 19], [22, 26]],
    watchT: [[29, 19], [16, 31], [25, 9]],
  },
  mid: { hold: [[44, 21], [36, 20], [44, 26]], watchCT: [[44, 30], [44, 40], [49.5, 40]] },
};
// Bot tactics from the previous layout, projected onto the imported map below.
//  zones:   [name, x0, z0, x1, z1, {site weights}]; first match wins. Enemy contacts in a zone add
//           "pressure" to the sites / mid it leads to.
//  holds:   CT positions per area with the points they cover; rot = good spot for a rotator (CT side).
//  peeks:   aggressive early-round angles (fall back to `area` afterwards).
//  entries: chokes CTs smoke / burn; feed = zones Ts come through; from = rects to throw from.
//  staging: CT retake gathering spots per site (out of sight of the site); flash = pop-flash target;
//           fallback/watch = where outnumbered defenders regroup before the plant; zones = the site itself.
//  routes:  T approach routes (via points) per site; lurk = lurker spot when the plan is the other site.
//  lookouts: rects where moving CTs should watch a danger point instead of their path.
const referenceTactics = {
  zones: [
    ['btun', 14, 28, 18, 36, { B: 1 }],
    ['bsite', 13, 7, 28, 28, { B: 1 }],
    ['upper', 12, 34, 33, 43, { B: 1 }],
    ['tunent', 19, 43, 24, 50, { B: 0.8 }],
    ['outT', 12, 50, 32, 70, { B: 0.5 }],
    ['lower', 33, 34, 41, 39, { mid: 0.8, B: 0.3 }],
    ['doors', 41, 25, 47, 31, { mid: 1, B: 0.3 }],
    ['ctmid', 30, 14, 46, 25, { B: 0.8, mid: 0.4 }],
    ['cttun', 47, 17, 57, 28, { A: 0.5, mid: 0.5 }],   // the CT Tunnel (spawn room) and its forecourt
    ['ctroad', 62, 24, 77, 29, { A: 0.5 }],            // the CT road along A site's south edge
    ['mid', 41, 31, 47, 50, { mid: 1 }],
    ['cat', 47, 35, 50, 50, { A: 0.7, mid: 0.4 }],
    ['short', 47, 32, 61, 35, { A: 1 }],
    ['stairs', 58, 25, 61, 32, { A: 1 }],
    ['ashort', 58, 17, 62, 25, { A: 1 }],
    ['topmid', 41, 50, 54, 57, { mid: 0.6, A: 0.3 }],
    ['suicide', 41, 57, 46, 73, { mid: 0.3 }],
    ['ttun', 41, 67, 57, 76, { mid: 0.3 }],
    ['asite', 61, 4, 80, 24, { A: 1 }],
    ['longA', 77, 17, 85, 38, { A: 1 }],
    ['ldoors', 60, 46, 67, 54, { A: 0.8 }],   // the Long Doors tunnel, mouth to doors
    ['longside', 60, 38, 85, 55, { A: 1 }],
    ['outlong', 50, 51, 70, 73, { A: 0.5 }],
  ],
  holds: {
    A: [
      { pos: [75.5, 8.5], watch: [[81, 23], [81, 32], [60, 22]], awp: true },
      { pos: [64.5, 11.5], watch: [[60, 22], [59.5, 28]], rot: true },
      { pos: [67.5, 19.5], watch: [[81, 23], [60, 22]] },
      { pos: [62.5, 18.5], watch: [[81, 23], [60, 22], [59.5, 28]], rot: true },
    ],
    B: [
      { pos: [25.5, 11.5], watch: [[16, 29], [16, 24]], awp: true, rot: true },
      { pos: [22.5, 17.5], watch: [[16, 29], [29, 19]], rot: true },
      { pos: [26.5, 22.5], watch: [[16, 29]] },
      { pos: [20.5, 24.5], watch: [[16, 29], [20, 20]] },
    ],
    mid: [
      { pos: [42.5, 18.5], watch: [[44.5, 45], [46, 52]], awp: true, awpOnly: true },
      { pos: [48.5, 25.5], watch: [[43.5, 26.5], [44, 24]] },   // (the forecourt, in line with the Mid Doors foyer)
    ],
  },
  peeks: [
    { name: 'Long Doors', area: 'A', pos: [61.5, 40.5], watch: [[63.5, 46.5], [63.5, 47.5]], rifle: true },   // the 1 m gap and just behind it (the leaves hide the tunnel)
    { name: 'Long AWP', area: 'A', pos: [81.5, 24.5], watch: [[81, 41], [81, 32]], awp: true },
    { name: 'Short', area: 'A', pos: [48.5, 33.5], watch: [[46, 52], [49.5, 42]], rifle: true },
    { name: 'Mid Doors', area: 'mid', pos: [43.5, 26.5], watch: [[44.5, 45], [46, 52]], rifle: true, awp: true },
    { name: 'B Tunnel', area: 'B', pos: [15.5, 31.5], watch: [[17, 40], [21.5, 46]], rifle: true },
  ],
  entries: [
    { name: 'B Tunnel', site: 'B', pt: [16, 30.5], feed: ['upper', 'tunent', 'btun'], smoke: [16, 32], fire: [16, 30.5], from: [[13, 10, 28, 27]],
      smokeFrom: [[14.5, 15.5], [23.5, 15.5], [21.5, 17.5], [14.5, 18.5], [18.5, 20.5], [15.5, 21.5], [16.5, 22.5], [20.5, 22.5], [17.5, 23.5], [18.5, 24.5]], fireFrom: [[24.5, 10.5], [24.5, 12.5], [15.5, 15.5], [20.5, 16.5], [19.5, 17.5], [16.5, 18.5], [17.5, 19.5], [16.5, 20.5], [19.5, 21.5], [19.5, 23.5]] },
    { name: 'Upper Tunnels', site: 'B', pt: [17, 39], feed: ['upper', 'tunent', 'outT'], smoke: [18, 40], fire: [17, 39], from: [[14, 26, 19, 34]],
      smokeFrom: [[16.5, 26.5], [15.5, 27.5], [16.5, 28.5], [15.5, 29.5], [16.5, 30.5], [15.5, 31.5], [16.5, 32.5], [15.5, 33.5]], fireFrom: [[16.5, 26.5], [15.5, 27.5], [16.5, 28.5], [15.5, 29.5], [16.5, 30.5], [15.5, 31.5], [16.5, 32.5]] },
    { name: 'B Doors', site: 'B', pt: [29.5, 19.5], feed: ['ctmid', 'doors'], smoke: [30.5, 20], fire: [30, 19.5], from: [[13, 10, 28, 27]],
      smokeFrom: [[24.5, 10.5], [26.5, 12.5], [21.5, 15.5], [22.5, 16.5], [21.5, 17.5], [22.5, 18.5], [19.5, 19.5], [18.5, 20.5], [18.5, 22.5], [18.5, 24.5]], fireFrom: [[15.5, 11.5], [15.5, 15.5], [20.5, 16.5], [19.5, 17.5], [20.5, 18.5], [21.5, 19.5], [18.5, 20.5], [16.5, 22.5], [16.5, 24.5], [19.5, 25.5]] },
    { name: 'A Ramp', site: 'A', pt: [81, 22], feed: ['longA', 'longside', 'ldoors'], smoke: [81, 23], fire: [81, 22], from: [[61, 4, 80, 24]],
      smokeFrom: [[78.5, 12.5], [71.5, 13.5], [62.5, 14.5], [65.5, 15.5], [66.5, 16.5], [67.5, 17.5], [67.5, 18.5], [67.5, 19.5], [67.5, 21.5]], fireFrom: [[71.5, 5.5], [71.5, 7.5], [76.5, 8.5], [72.5, 10.5], [72.5, 12.5], [67.5, 15.5], [68.5, 16.5], [62.5, 18.5], [67.5, 19.5], [61.5, 21.5]] },
    // the smoke covers the Long side of the nearly closed doors (a cloud inside the tunnel is out of reach through the 1 m gap); the
    // molotov lands at the gap
    { name: 'Long Doors', site: 'A', pt: [63.5, 47.5], feed: ['ldoors', 'outlong'], smoke: [63.5, 44.5], fire: [63.5, 47], from: [[60, 38, 80, 46]],
      smokeFrom: [[78.5, 38.5], [73.5, 39.5], [68.5, 40.5], [74.5, 40.5], [71.5, 41.5], [77.5, 41.5], [74.5, 42.5], [73.5, 43.5], [74.5, 44.5], [79.5, 45.5]], fireFrom: [[78.5, 38.5], [73.5, 39.5], [79.5, 39.5], [72.5, 40.5], [78.5, 40.5], [73.5, 41.5], [79.5, 41.5], [72.5, 42.5], [71.5, 43.5], [70.5, 44.5]] },
    { name: 'Short', site: 'A', pt: [59.5, 28], feed: ['short', 'cat', 'stairs'], smoke: [59.5, 29], fire: [59.5, 29.5], from: [[61, 4, 77, 22], [58, 17, 62, 23]],
      smokeFrom: [[68.5, 10.5], [63.5, 14.5], [67.5, 15.5], [68.5, 16.5], [65.5, 17.5], [62.5, 18.5], [67.5, 18.5], [60.5, 20.5], [61.5, 21.5], [73.5, 21.5]], fireFrom: [[62.5, 10.5], [63.5, 10.5], [63.5, 11.5], [63.5, 12.5], [62.5, 13.5], [62.5, 16.5], [59.5, 18.5], [62.5, 18.5], [61.5, 20.5], [59.5, 22.5]] },
    { name: 'Catwalk', site: 'mid', pt: [49.5, 41], feed: ['cat', 'mid', 'topmid'], smoke: [49.5, 40], fire: [49.5, 40], from: [[47, 32, 58, 35], [38, 14, 47, 28]],
      smokeFrom: [[44.5, 19.5], [40.5, 22.5], [42.5, 26.5], [47.5, 33.5], [49.5, 33.5], [55.5, 33.5], [57.5, 33.5]], fireFrom: [[39.5, 21.5], [40.5, 22.5], [42.5, 26.5], [47.5, 33.5], [48.5, 33.5], [49.5, 33.5], [50.5, 33.5], [47.5, 34.5], [48.5, 34.5], [49.5, 34.5]] },
    { name: 'Mid Doors', site: 'mid', pt: [44, 29], feed: ['mid', 'topmid', 'doors'], smoke: [44, 30], fire: [44, 30], from: [[36, 14, 47, 25]],
      smokeFrom: [[42.5, 15.5], [40.5, 16.5], [40.5, 18.5], [43.5, 18.5], [37.5, 20.5], [42.5, 20.5], [40.5, 21.5], [43.5, 21.5], [42.5, 22.5], [45.5, 24.5]], fireFrom: [[39.5, 15.5], [38.5, 16.5], [42.5, 16.5], [39.5, 17.5], [40.5, 18.5], [42.5, 18.5], [39.5, 19.5], [43.5, 21.5], [42.5, 22.5], [41.5, 23.5]] },
  ],
  // Early CT utility (bot rework run 2, ctUtilEarly): "take space" throws before contact, Normal / Hard only. smoke / fire = the targets
  // (Long Doors: the smoke on the Long side of the nearly closed doors, the molotov a step inside the gap; the B tunnel mouth); from =
  // standing cells where BOTH grenades land within 1.5 m of their target with the real grenade physics (bot.js strictThrow, checked by
  // maprework/bots/lineups3.mjs; every cell has >= 2 strict 4-neighbours), nearest to the CT spawn first. The bot re-checks the throw
  // from where it really stands before pulling the pin. A: Long A just short of the doors (the molotov only reaches the gap from there);
  // B: the B site's CT-side half.
  earlyUtil: {
    //  A.from (Long Doors hold, bot.js ctLongDoors / noPitFire): re-generated outside the Pit region (the old cells at x 81.5-83.5 stood on the Pit slope): every cell lands BOTH grenades
    //  within 1.5 m of the target from the centre, from the +-0.25 x / +-0.2 z offsets AND on the r 0.15 / 0.25 circles (16 angles) (maprework/bots/longdoors/bake.mjs); the molotov pool (the
    //  sim's fireCells) holds no Pit cell; nearest to the hold spots first (x 74.5-79.5 is reached before the Ts: CT path 43-48 m, the T path to the same cell 52-57 m).
    //  A.fromOld = the previous list, used when noPitFire is off.
    A: { entry: 'Long Doors', smoke: [63.5, 44.5], fire: [63.5, 46], from: [[78.5, 38.5], [79.5, 38.5], [78.5, 39.5], [79.5, 39.5], [77.5, 39.5], [78.5, 40.5], [79.5, 40.5], [77.5, 40.5], [76.5, 39.5], [78.5, 41.5], [79.5, 41.5], [76.5, 40.5], [77.5, 41.5], [76.5, 41.5], [75.5, 39.5], [75.5, 40.5], [75.5, 41.5], [74.5, 40.5]],
      fromOld: [[79.5, 38.5], [81.5, 39.5], [77.5, 39.5], [83.5, 39.5], [78.5, 41.5], [81.5, 41.5], [76.5, 40.5], [75.5, 39.5], [82.5, 40.5]] },
    B: { entry: 'B Tunnel', smoke: [16, 32], fire: [16, 30.5], from: [[22.5, 17.5], [21.5, 19.5], [21.5, 16.5], [20.5, 17.5], [19.5, 19.5], [21.5, 15.5], [20.5, 20.5], [19.5, 16.5]] },
  },
  staging: {
    A: { spots: [[52.5, 18.5], [53.5, 33.5]], flash: [68, 14], fallback: [[52.5, 18.5], [51.5, 20.5]], watch: [[56.5, 26.5], [51.5, 27.5]], zones: ['asite', 'ashort'] },   // (the room side of the door gap)
    B: { spots: [[31.5, 23.5], [39.5, 15.5]], flash: [21, 17], fallback: [[31.5, 23.5], [39.5, 15.5]], watch: [[29, 19.5]], zones: ['bsite', 'btun'] },
  },
  routes: {
    A: [{ name: 'short', via: [[45.5, 52.5], [49.5, 44.5], [52.5, 33.5]], w: 0.5 }, { name: 'long', via: [[63.5, 53.5], [70.5, 43.5], [81.5, 34.5]], w: 0.5 }],
    B: [{ name: 'tunnels', via: [[21.5, 47.5], [17.5, 39.5]], w: 0.85 }, { name: 'mid', via: [[44.5, 40.5], [43.5, 26.5], [36.5, 20.5]], w: 0.15 }],
  },
  lurk: { A: [[17.5, 40.5], [20.5, 52.5]], B: [[63.5, 53.5], [44.5, 42.5]] },
  lookouts: [
    { r: [36, 14, 48, 25], at: [44, 33] },
    { r: [47, 30, 61, 35], at: [49.5, 45] },
    { r: [77, 26, 85, 38], at: [74, 43] },
  ],
  // CT plan data (bot.js): the long-doors blocker, back-fire flank routes, retake fire targets
  //  block:     the long blocker holds pos (watching watch), burns fire (from pos, else walking to alt first), then falls back
  //  flanks:    when Ts are committed through zones, one CT goes round via points to pos and shoots them in the back
  //  postPlant: likely T hideouts on each site that a retaking CT burns before entering
  //  midFall:   where a pushed Mid player falls back to (watching watch)
  ctPlan: {
    //  block.fire (the old 12-18 s blocker: Easy, pistol / eco / half rounds): the Long road in front of Blue, from the hold pos or alt (planThrow: both land at it); fireOld = the previous
    //  target (81.5, 37.5), the top of the Pit slope: its pool burns 9 Pit cells and 22 cells of the Long A corridor (used when noPitFire is off)
    block: { pos: [81.5, 24.5], watch: [[81, 41], [81, 32]], fire: [76.5, 41.5], fireOld: [81.5, 37.5], alt: [80.5, 28.5] },
    //  long:      Long control (bot.js ctLong; Normal / Hard, full-buy and force rounds): a CT holds Long from the start (no timer) after the
    //             early Long Doors utility. holds = hold spots (w = weight for the first holder, w2 = for a second one) with the points they
    //             watch; every spot is walkable and has line of sight (standing) to every watch point (maprework/bots/longctl/holdprobe.mjs check).
    //             zones = the Long approaches: contacts there are "Ts on Long". loop = reinforcement routes round through Catwalk and outside into
    //             the Long Doors tunnel (mid = from Mid, short = from A Short), end = where the looper holds, behind the Ts on Long; direct = the via points of the Mid player's "straight down" reinforcement (CT spawn, then the CT road by the A Ramp: keeps it out of the Long Doors tunnel, which the plain path to Pit lip / Long road uses).
    long: {
      zones: ['longA', 'longside', 'ldoors', 'outlong'],
      //  holds (Long Doors hold, bot.js ctLongDoors): the first-step spots NEAR the doors / Blue (the user: the Long holders stand where the Ts show up as they come out of the doors); each sees
      //  the doors exit and the forecourt row south of Blue standing, none is exposed to the tunnel lane (the T lane through the 1 m gap), and the CT path from the spawn is 4-10 m shorter than
      //  the T path to the same cell (the CT is there first); maprework/bots/longdoors/probe4.mjs check. (The Side Pit pocket and the east side of Blue are reached by the Ts first: not used.)
      //  fall = the deep spots: the first FALL-BACK step (doors -> deep Long -> site), bot.js longStepBack. old = the previous deep-first list (used when ctLongDoors is off).
      //  noFire = where a CT molotov may not burn (bot.js noPitFire): pit = the Pit slope + Pit + Side Pit (always), path = the Long A corridor + A Ramp, the holders' way back to the site
      //  (while a Long holder is out); doorsRoom = the Long Doors room (counters only).
      holds: [
        { name: 'Doors lane', pos: [78.5, 40.5], watch: [[63.5, 45.5], [64.5, 44.5], [66.5, 44.5], [70.5, 43.5]], w: 0.35, w2: 0.1 },
        { name: 'Long road', pos: [75.5, 41.5], watch: [[63.5, 45.5], [64.5, 44.5], [66.5, 43.5], [69.5, 42.5]], w: 0.3, w2: 0.3 },
        { name: 'Crate east', pos: [79.5, 43.5], watch: [[63.5, 45.5], [66.5, 44.5], [70.5, 43.5], [74.5, 44.5]], w: 0.2, w2: 0.35 },
        { name: 'Road north', pos: [76.5, 39.5], watch: [[63.5, 45.5], [64.5, 44.5], [66.5, 43.5], [69.5, 42.5]], w: 0.15, w2: 0.25 },
      ],
      fall: [
        { name: 'Long corner', pos: [83.5, 35.5], watch: [[73.5, 41.5], [69.5, 42.5], [78.5, 41.5], [63.5, 45.5]], w: 0.45, w2: 0.45 },
        { name: 'Long hall', pos: [79.5, 31.5], watch: [[76.5, 41.5], [78.5, 41.5], [79.5, 38.5], [80.5, 33.5]], w: 0.35, w2: 0.35 },
        { name: 'Pit lip', pos: [82.5, 41.5], watch: [[63.5, 45.5], [69.5, 42.5], [73.5, 41.5], [76.5, 41.5]], w: 0.2, w2: 0.2 },
      ],
      old: [
        { name: 'Long corner', pos: [83.5, 35.5], watch: [[73.5, 41.5], [69.5, 42.5], [78.5, 41.5], [63.5, 45.5]], w: 0.35, w2: 0.1 },
        { name: 'Pit lip', pos: [82.5, 41.5], watch: [[63.5, 45.5], [69.5, 42.5], [73.5, 41.5], [76.5, 41.5]], w: 0.2, w2: 0.4 },
        { name: 'Long hall', pos: [79.5, 31.5], watch: [[76.5, 41.5], [78.5, 41.5], [79.5, 38.5], [80.5, 33.5]], w: 0.2, w2: 0.15 },
        { name: 'Long road', pos: [75.5, 41.5], watch: [[63.5, 45.5], [64.5, 44.5], [66.5, 43.5], [69.5, 42.5]], w: 0.25, w2: 0.35 },
      ],
      noFire: { pit: [[80, 38, 85, 52], [70, 46, 80, 55]], path: [[77, 17, 85, 38]] },
      doorsRoom: [60, 38, 80, 47],
      loop: { direct: [[52.5, 22.5], [70.5, 27]], mid: [[45.5, 49.5], [56.5, 55.5], [63.5, 55.5]], short: [[52.5, 33.5], [49.5, 47.5], [57.5, 55.5], [63.5, 55.5]], end: { pos: [72.5, 41.5], watch: [[79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [81.5, 36.5]] } },
    },
    flanks: [
      { name: 'Long back-fire', area: 'A', zones: ['ldoors', 'longside', 'longA', 'outlong'], via: [[56.5, 56.5]], pos: [63.5, 53.5], watch: [[63.5, 49.5], [63.5, 46.5]] },
      { name: 'Tunnels back-fire', area: 'B', zones: ['btun', 'upper', 'tunent'], via: [[44.5, 40.5], [38.5, 36.5]], pos: [27.5, 38.5], watch: [[21.5, 46], [20, 40]] },
    ],
    postPlant: {
      A: [[76.5, 21.5], [71.5, 6.5], [67.5, 19.5], [72.5, 20.5], [78.5, 8.5]],
      B: [[21.5, 15.5], [19.5, 22.5], [15.5, 12.5], [24.5, 9.5], [14.5, 21.5], [23.5, 19.5]],
    },
    midFall: { pos: [39.5, 15.5], watch: [[44, 28], [43.5, 26.5]] },
    //  fireLanes (bot.js fireDedupe, misc 3): the ways in a CT molotov / smoke denies. A fire (or smoke) whose pool centre lies in a lane's rects already denies that way in for the
    //  enemy, so a second CT fire / smoke whose pool centre lies in the SAME lane is not thrown (the human's included), whatever the exact spot: Long Doors = the tunnel, the 1 m gap, the
    //  forecourt and the Long road to Blue; A Ramp = the Long A corridor / ramp; Short = A Short + Stairs; Catwalk; Mid Doors = the Mid Doors foyer and the lower Mid street; B Tunnel =
    //  the tunnel mouth and the Upper Tunnels (one lane: the Ts pass both); B Doors. Pool overlap (>= 35% of the new pool, or centres within a pool radius) counts anywhere on the map.
    fireLanes: [
      { name: 'Long Doors', rects: [[58, 38, 80, 56]] },
      { name: 'A Ramp', rects: [[76, 17, 86, 38]] },
      { name: 'Short', rects: [[46, 30, 62, 36], [57, 24, 62, 32]] },
      { name: 'Catwalk', rects: [[46, 36, 51, 52]] },
      { name: 'Mid Doors', rects: [[40, 25, 47, 40]] },
      { name: 'B Tunnel', rects: [[13, 27, 23, 47]] },
      { name: 'B Doors', rects: [[27, 14, 38, 25]] },
    ],
    //  midCross:  the CT Mid gap in view from Suicide / Mid through the 1 m Mid Doors gap (strip = x0,z0,x1,z1): early in the round
    //             a CT crossing it waits out of sight (wait.E / wait.W: hidden from every cell of Mid, Top Mid, Suicide and the T Tunnel
    //             exit, standing or crouched) for a Mid Doors smoke; from those spots a smoke thrown at waitTarget (per side) pops
    //             within ~1.2 s and hides every sight line from `from` into the strip (checked with the real throw simulation and the
    //             sim's smoke volume)
    midCross: { strip: [36, 15, 47, 24.5], wait: { E: [[47.5, 25.5], [48.5, 25.5]], W: [[35.5, 22.5], [35.5, 23.5]] }, waitTarget: { E: [43, 28], W: [42, 25.5] }, target: [43.5, 27.5], smoke: [43.5, 28.5], watch: [[43.5, 27.5]], zones: ['mid', 'topmid', 'suicide', 'ttun', 'doors'],
      // T-side Mid viewpoints (T Passage / Suicide / Top Mid / Mid / just outside Mid Doors): a smoke counts only if it hides every cell of
      // the strip they see (bot.js crossHidden)
      from: [[44.5, 52.5], [43.5, 56.5], [44.5, 60.5], [43.5, 64.5], [44.5, 47.5], [45.5, 42.5], [43.5, 38.5], [44.5, 34.5], [42.5, 34.5], [43.5, 31.5], [45.5, 31.5], [43.5, 29.5], [44.5, 30.5], [42.5, 30.5], [43.5, 69.5], [41.5, 68.5], [45.5, 68.5]] },
    //  extraHolds: more CT hold angles per area (merged with referenceTactics.holds by bot.js, picked at random each round)
    //  midForward: where an active Mid player takes space (Mid Doors front / Mid / Catwalk side), watching the T approaches
    //  surprise:   low-probability plays (B Window peek spot)
    extraHolds: {
      // off-angle variants 2-3 m from the classic holds, with the same watch points in view
      A: [{ pos: [78.5, 8.5], watch: [[81, 23], [81, 32], [60, 22]] }, { pos: [62.5, 13.5], watch: [[60, 22], [59.5, 28]] }, { pos: [62.5, 19.5], watch: [[81, 23], [60, 22]] }, { pos: [60.5, 19.5], watch: [[81, 23], [60, 22], [59.5, 28]] }],
      B: [{ pos: [24.5, 14.5], watch: [[16, 29], [16, 24]] }, { pos: [24.5, 16.5], watch: [[16, 29], [29, 19]] }, { pos: [18.5, 24.5], watch: [[16, 29], [20, 20]] }],
      mid: [{ pos: [45.5, 21.5], watch: [[43.5, 26.5], [44, 24]] }],
    },
    midForward: [
      { pos: [43.5, 27.5], watch: [[44.5, 45], [46, 52]] },
      { pos: [42.5, 32.5], watch: [[44.5, 45], [46, 52]] },
      { pos: [47.5, 33.5], watch: [[44.5, 45], [46, 52]] },
      { pos: [45.5, 37.5], watch: [[44.5, 45], [46, 52]] },
    ],
    surprise: { bwindow: { pos: [24.5, 15.5], watch: [[31, 15]] } },   // the road-side window crates (the B Boxes sit lower than B now)
  },
};
// Lanes into each bombsite (bot.js: CT angle holding and T post-plant positions). edge = where a player entering
// first shows (pre-aimed at head height), pts = positions along the lane the exposure raycasts are cast from.
// tIn / ctIn = how much the lane matters as a T entry (CT holds) / as a CT retake entry (T post-plant).
referenceTactics.lanes = {
  A: [
    { name: 'long', edge: [80.5, 23.5], pts: [[80.5, 23.5], [81.5, 27.5], [81.5, 32.5]], tIn: 1, ctIn: 0.35 },
    { name: 'short', edge: [60.5, 23.5], pts: [[60.5, 23.5], [59.5, 28.5], [59.5, 30.5]], tIn: 1, ctIn: 1 },
    { name: 'road', edge: [78.5, 24.5], pts: [[78.5, 24.5], [75.5, 26.5], [70.5, 27.5]], tIn: 0, ctIn: 1 },   // CTs from the spawn come out of the CT road by the A Ramp (the road is under the site's parapet: it shows little of the site until its east end, apart from the south-west corner seen through the 2 m jump-box gap at x65-66)
  ],
  B: [
    { name: 'tunnel', edge: [16.5, 27.5], pts: [[16.5, 27.5], [16.5, 30.5], [15.5, 33.5]], tIn: 1, ctIn: 0.3 },
    { name: 'doors', edge: [30.5, 19.5], pts: [[30.5, 19.5], [31.5, 20.5], [33.5, 19.5], [31.5, 18.5]], tIn: 0.7, ctIn: 1 },   // (in line with the 1 m gap, z 19-20)
    { name: 'window', edge: [31.5, 15.5], pts: [[31.5, 15.5], [33.5, 16.5], [35.5, 17.5]], tIn: 0.25, ctIn: 0.6 },
  ],
};
// Bot rework run 3 (ppDiverse, Normal / Hard): the A post-plant spots were re-surveyed against the current A side (CT road + jump boxes, Short deck, A Ramp,
// Long hollow, Pit / Side Pit, A Default platform; maprework/bots/ppa/survey.md). area = where it plays, role = hold | peek (exposed, only for bots that jiggle) | far
// (outside the site, covers an approach from the side; only while another T holds a spot near the bomb) | time (a safe late position outside the blast), plantNear =
// the plant locations it suits, maxD = its bomb-distance limit (default 26), targets = approach cells with real-raycast line of sight, div = new or moved in run 3 (Normal / Hard only: Easy
// keeps the three unchanged old spots; the stale Short corner / A Ramp are gone, Ramp side moved). postPlantLoc = the plant locations a bomb is classed by (nearest).
referenceTactics.postPlantLoc = { A: {default: [70.5, 12.5], box: [72.5, 12.5], goose: [73.5, 7.5], car: [73.5, 9.5]} };
// T post-plant spots per site (checked with raycasts from the lane pts: body hidden from the lanes not listed in
// watch, head / upper body only or a crossfire angle on the watched ones, bomb area in view). crouch = the cover
// only works crouched; cover = unit vector towards the cover / the hidden lanes.
referenceTactics.postPlantT = {
  A: [
    { name: 'Goose', area: 'Goose', pos: [71.5, 5.5], crouch: false, watch: [], cover: [0.1, 0.99], plantNear: ["default", "box", "goose", "car"] },   // NE pocket corner (the old table calls it Goose; the painted goose is the parapet south face at 74.8,19). Hidden from all three lanes; pure bomb guard. Only the jump-box tops (not a lane) see it.
    { name: 'Car', area: 'Car', pos: [72.5, 7.5], crouch: false, watch: ["short"], cover: [0.39, 0.92], plantNear: ["default", "box", "goose", "car"], targets: [[60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5], [65.5, 24.5], [65.5, 25.5]] },   // North pocket by the car. Short lane edge sees the whole body (fair duel at 20 m). Optional low variant: crouch at 73.5,8.5 (edge sees 0.54 of the body).
    { name: 'Default steps', area: 'Default', pos: [72.5, 10.5], crouch: true, watch: ["short"], cover: [0.46, 0.89], plantNear: ["default", "box", "goose", "car"], targets: [[60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5], [65.5, 24.5]] },   // Crouched behind the Default stairs and platform edge: the short lane edge sees 0.36 of the body (head and shoulders). Best classic hold.
    { name: 'Default box', area: 'Default', pos: [71.5, 14.5], crouch: true, watch: ["short"], cover: [0.64, 0.77], role: 'hold', plantNear: ["default", "box", "goose", "car"], targets: [[60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5], [65.5, 24.5], [65.5, 25.5]], div: true },   // A Default platform (3.9 m, +0.9 m over the site) beside the 5.0 m box: high ground over A Short top and the jump-box tops. Body fully visible from the short edge (duel from height).
    { name: 'Stair side', area: 'Default', pos: [67.5, 15.5], crouch: true, watch: ["short"], cover: [0.81, 0.58], role: 'hold', plantNear: ["default", "box", "goose"], targets: [[65.5, 24.5], [65.5, 25.5], [60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5]], div: true },   // Foot of the Default stairs, crouched: short edge sees 0.67 of the body, sees the jump-box tops and A Short top.
    { name: 'Short window', area: 'Short', pos: [62.5, 12.5], crouch: true, watch: ["short"], cover: [0.83, 0.56], role: 'hold', plantNear: ["default", "box", "goose", "car"], targets: [[60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5], [59.5, 27.5], [59.5, 29.5], [59.5, 31.5]], div: true },   // West edge of the site: looks down A Short and the whole Stairs column (59.5, 29-31) from 16 m, hidden from long and road. Replaces the stale Short corner at 60.5,18.5.
    { name: 'Gap peek', area: 'CTroad', pos: [67.5, 21.5], crouch: false, watch: ["short", "long", "road"], cover: [0.96, -0.27], role: 'peek', plantNear: ["default", "box", "goose", "car"], targets: [[62.5, 26.5], [65.5, 26.5], [74.5, 26.5], [77.5, 26.5], [65.5, 24.5], [65.5, 25.5], [78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [59.5, 24.5]], div: true },   // Jump-box landing corridor (x67): sees the west CT road (4 of 6 cells) and the jump-box tops through the 2 m parapet gap (x65-66), plus the whole ramp. Exposed to all three lanes: jiggle spot, not a hold.
    { name: 'Goose south', area: 'Goose', pos: [74.5, 20.5], crouch: true, watch: ["short", "long", "road"], cover: [0.98, -0.21], role: 'peek', plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [78.5, 20.5], [60.5, 19.5], [60.5, 22.5], [60.5, 21.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5]], div: true },   // Under the painted goose (Default parapet south face): sees the ramp, A Short top and up Long A at once. Exposed to everything, cannot see the bomb: peek only.
    { name: 'Ramp side', area: 'Ramp', pos: [78.5, 10.5], crouch: true, watch: ["long", "road"], cover: [-0.81, 0.59], role: 'hold', plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [82.5, 42.5], [82.5, 46.5], [82.5, 49.5]], div: true },   // East lane (x77-78): 30 m sight line straight down the ramp, Long A and into the Pit. Sees the bomb for every plant. Hidden from short; long and road edges line up on it.
    { name: 'Ramp lane', area: 'Ramp', pos: [77.5, 15.5], crouch: false, watch: ["long", "road"], cover: [-0.9, 0.43], role: 'peek', plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [82.5, 42.5], [82.5, 46.5], [82.5, 49.5]], div: true },   // Same east lane 5 m further south; closer to the ramp (6 m), takes the first CT off the ramp.
    { name: 'Ramp top', area: 'Ramp', pos: [78.5, 17.5], crouch: true, watch: ["long", "road"], cover: [-0.94, 0.34], role: 'peek', plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5]], div: true },   // Top of the A Ramp, on the site side. Replaces the old A Ramp spot at 82.5,24.5 (in the open on the ramp floor).
    { name: 'Long hall', area: 'Long', pos: [79.5, 31.5], crouch: true, watch: ["long", "road"], cover: [-0.92, -0.39], role: 'far', plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5]], div: true },   // Inside the narrow part of the Long hollow (Long A, x78-81): up the ramp from 8 m, down Long to the junction.
    { name: 'Long corner', area: 'Long', pos: [83.5, 35.5], crouch: true, watch: ["long", "road"], cover: [-0.89, -0.46], role: 'far', maxD: 31, plantNear: ["default", "box", "goose", "car"], targets: [[80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [73.5, 41.5], [69.5, 42.5], [76.5, 41.5], [71.5, 44.5], [63.5, 45.5]], div: true },   // East wall of the wide part of Long A: sees the whole Long road (Blue) and, diagonally, the Long Doors exit (1 of 2 cells), plus the Pit and Side Pit.
    { name: 'Pit lip', area: 'Pit', pos: [82.5, 41.5], crouch: true, watch: ["long", "road"], cover: [-0.77, -0.63], role: 'far', maxD: 37, plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [73.5, 41.5], [69.5, 42.5], [76.5, 41.5]], div: true },   // Top of the Pit slope (floor 0.7 m, 1.3 m under Long): the long and road edges see only 0.36 of the body; not exposed to the ramp or the road groups.
    { name: 'Pit', area: 'Pit', pos: [82.5, 46.5], crouch: true, watch: ["long", "road"], cover: [-0.69, -0.72], role: 'time', maxD: 41, plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [82.5, 42.5], [82.5, 46.5], [82.5, 49.5]], div: true },   // Trench floor (0.5 m): a 25 m AWP-style line up Long A to the ramp; only that line sees it. 36+ m from every plant (outside the lethal blast radius): a safe late-round spot that is also an existing ppExits cell (82.5,44.5).
    { name: 'Side Pit', area: 'SidePit', pos: [74.5, 49.5], crouch: true, watch: ["long"], cover: [-0.17, -0.99], role: 'time', maxD: 43, plantNear: ["default", "box", "goose", "car"], targets: [[80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [73.5, 41.5], [69.5, 42.5], [76.5, 41.5], [71.5, 44.5], [73.5, 47.5], [76.5, 49.5], [72.5, 52.5]], div: true },   // Side Pit floor (x71-78, z46-53): covers the Long road and, diagonally over the 1.1 m box, Long A. Long edge sees only head and shoulders (h).
    { name: 'Side Pit line', area: 'SidePit', pos: [77.5, 49.5], crouch: true, watch: ["long", "road"], cover: [-0.55, -0.84], role: 'time', maxD: 44, plantNear: ["default", "box", "goose", "car"], targets: [[78.5, 23.5], [80.5, 22.5], [82.5, 24.5], [79.5, 26.5], [78.5, 20.5], [80.5, 29.5], [80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [73.5, 41.5], [69.5, 42.5], [76.5, 41.5], [71.5, 44.5]], div: true },   // East column of the Side Pit: the x77-78 line runs 33 m north up the whole of Long A to the A Ramp.
    { name: 'Long road', area: 'LongDoors', pos: [75.5, 41.5], crouch: true, watch: ["long"], cover: [-0.26, -0.97], role: 'peek', maxD: 36, plantNear: ["default", "box", "goose", "car"], targets: [[80.5, 33.5], [81.5, 36.5], [79.5, 38.5], [78.5, 41.5], [82.5, 38.5], [73.5, 41.5], [69.5, 42.5], [76.5, 41.5], [71.5, 44.5], [63.5, 45.5]], div: true },   // On the Long road: the only way to see Blue and (diagonally) the Doors exit. Mutual: no cell sees Blue without being body-exposed to it. Fair duel / peek vs CTs coming through the doors.
  ],
  B: [
    { name: 'Back site', pos: [23.5, 9.5], crouch: true, watch: [], cover: [0.41, 0.91] },
    { name: 'Window crates', pos: [25.5, 17.5], crouch: true, watch: ['doors'], cover: [0.55, 0.84] },
    { name: 'Back wall', pos: [19.5, 8.5], crouch: false, watch: ['tunnel'], cover: [0.6, 0.8] },
    { name: 'Big box', pos: [22.5, 24.5], crouch: true, watch: ['tunnel'], cover: [0.76, -0.66] },
    { name: 'B default', pos: [24.5, 13.5], crouch: false, watch: ['window', 'tunnel'], cover: [0.77, 0.64] },
    { name: 'B car', pos: [16.5, 24.5], crouch: true, watch: ['tunnel', 'doors'], cover: [0.99, -0.16] },
  ],
};
// Easy (and a bot with ppDiverse off) keeps the pre-run-3 A list, verbatim (bot.js ppList): the diverse list above is Normal / Hard only.
referenceTactics.postPlantEasy = {
  A: [
    { name: 'Goose', pos: [71.5, 5.5], crouch: false, watch: [], cover: [-0.40, 0.91] },
    { name: 'Car', pos: [72.5, 7.5], crouch: false, watch: ['short'], cover: [-0.39, 0.92] },
    { name: 'Default steps', pos: [72.5, 10.5], crouch: true, watch: ['short'], cover: [0.52, 0.85] },
    { name: 'Short corner', pos: [60.5, 18.5], crouch: true, watch: ['short'], cover: [0.74, -0.67] },
    { name: 'Ramp side', pos: [78.5, 12.5], crouch: false, watch: ['long'], cover: [-0.97, 0.25] },
    { name: 'A Ramp', pos: [82.5, 24.5], crouch: false, watch: ['long'], cover: [-0.96, -0.28] },
  ],
};
// Plant setup (bot.js plantUtil): per CT retake lane into a site (referenceTactics.lanes, ctIn >= 0.5) the smoke that cuts the lane's
// view of the site floor (cover = share of the wall-clear sight lines from the lane points to a crouched planter anywhere on
// the site that the cloud (physics.js SMOKE volume) blocks) and the molotov on the lane's entry edge, with cells in / around the site that land
// them within 1.5 m (generated and checked with the real grenade physics: planThrow + stepNade; scratchpad plantlineup.mjs; site A re-generated in run 4:
// every cell lands within 1.5 m from the centre AND from +-0.25 / 0.2 m offsets, the road smoke target moved to the ramp foot (78.5, 16.5), cover 0.57: no cell of the old one was robust).
// Fix round 4: site B re-generated the same way (same targets; scratchpad ppa/robustB.mjs), the A road smoke cell (62.5, 14.5) dropped (missed at +0.2 m z).
referenceTactics.plantUtil = {
  A: [
    { lane: 'short', smoke: [59.5, 21.5], cover: 1, fire: [60.5, 23.5],
      smokeFrom: [[78.5, 17.5], [77.5, 19.5], [72.5, 20.5], [74.5, 20.5], [76.5, 20.5], [78.5, 20.5], [67.5, 21.5], [73.5, 21.5], [75.5, 21.5], [77.5, 21.5], [78.5, 22.5], [78.5, 24.5]],
      fireFrom: [[73.5, 5.5], [71.5, 8.5], [74.5, 8.5], [77.5, 8.5], [62.5, 10.5], [65.5, 10.5], [68.5, 10.5], [77.5, 11.5], [71.5, 12.5], [62.5, 13.5], [65.5, 13.5], [68.5, 13.5], [62.5, 16.5], [65.5, 16.5], [68.5, 16.5], [77.5, 17.5]] },
    { lane: 'road', smoke: [78.5, 16.5], cover: 0.57, fire: [78.5, 24.5],
      smokeFrom: [[62.5, 12.5], [64.5, 12.5], [63.5, 13.5], [65.5, 13.5], [67.5, 13.5], [64.5, 14.5], [66.5, 14.5], [68.5, 14.5], [70.5, 14.5], [63.5, 15.5], [65.5, 15.5], [67.5, 15.5], [69.5, 15.5], [62.5, 16.5], [64.5, 16.5]],
      fireFrom: [[74.5, 5.5], [72.5, 8.5], [75.5, 8.5], [78.5, 8.5], [66.5, 11.5], [77.5, 11.5], [69.5, 14.5], [77.5, 14.5], [77.5, 17.5]] },
  ],
  B: [
    { lane: 'doors', smoke: [27.5, 19.5], cover: 1, fire: [30.5, 19.5],
      smokeFrom: [[22.5, 8.5], [19.5, 16.5], [20.5, 16.5], [19.5, 22.5], [16.5, 23.5], [18.5, 23.5], [19.5, 23.5]],
      fireFrom: [[14.5, 14.5], [14.5, 16.5], [19.5, 16.5], [16.5, 17.5], [21.5, 17.5], [23.5, 17.5], [14.5, 18.5], [19.5, 18.5], [16.5, 19.5], [21.5, 19.5], [23.5, 19.5], [14.5, 20.5], [18.5, 20.5], [16.5, 21.5], [18.5, 22.5], [16.5, 23.5]] },
    { lane: 'window', smoke: [27.5, 19.5], cover: 0.65, fire: [31.5, 15.5],
      smokeFrom: [[22.5, 8.5], [19.5, 16.5], [20.5, 16.5], [19.5, 22.5], [16.5, 23.5], [18.5, 23.5], [19.5, 23.5]],
      fireFrom: [[15.5, 11.5], [15.5, 12.5], [15.5, 13.5], [15.5, 14.5], [23.5, 14.5], [15.5, 15.5], [23.5, 15.5], [15.5, 16.5], [15.5, 17.5]] },
  ],
};
// T exits out of the C4 blast per site, towards the T side (bot.js retreat: the path to one of them sets the way out, the
// bot holds where it leaves the blast radius): A long, A short -> catwalk; B tunnels -> upper tunnels. None of their
// paths from the site runs through CT Mid / the CT Tunnel.
// 30-45 m from the middle of the site: the near ones beyond the lethal radius of a T at full HP (~28 m without armour),
// the far ones for a hurt T (the radius grows as the HP drops).
referenceTactics.ppExits = {
  A: [[82.5, 44.5], [82.5, 49.5], [72.5, 53.5], [64.5, 55.5], [52.5, 33.5], [49.5, 40.5], [49.5, 45.5], [47.5, 47.5]],
  B: [[16.5, 33.5], [25.5, 40.5], [20.5, 45.5], [21.5, 50.5], [16.5, 55.5]],
};
// Eco / pistol-round plays (bot.js): the whole group (or most of it) does one thing together.
//  CT: push = take a fight forward (Mid, Long, Upper Tunnels) and fall back afterwards; ambush = stack a site on close
//      angles. area = where they come from / defend, mem = the opponent-memory area that makes the play likelier,
//      spots = where the stack stands (walkable), watch = what it aims at.
//  T:  rush = everyone down one route to the site; mid = take Mid together, then split to both sites (pincer).
referenceTactics.rush = {
  CT: [
    { name: 'Mid fight', kind: 'push', area: 'mid', mem: 'mid', w: 3, spots: [[43.5, 27.5], [42.5, 32.5], [45.5, 37.5], [47.5, 33.5]], watch: [[44.5, 45], [46, 52], [44.5, 47.5]] },
    { name: 'Long stack', kind: 'push', area: 'A', mem: 'A', w: 2.5, spots: [[61.5, 40.5], [62.5, 43.5], [68.5, 40.5], [69.5, 42.5]], watch: [[63.5, 46.5], [64.2, 45.5], [63.5, 45.5]] },   // the gap and the doorway in front of it, at eye height
    { name: 'Tunnel rush', kind: 'push', area: 'B', mem: 'B', w: 2, spots: [[17.5, 39.5], [16.5, 38.5], [19.5, 40.5], [18.5, 41.5]], watch: [[21.5, 46], [20, 44], [17, 45]] },
    { name: 'B close stack', kind: 'ambush', area: 'B', mem: 'B', w: 1.5, spots: [[16.5, 24.5], [18.5, 24.5], [20.5, 24.5], [23.5, 9.5]], watch: [[16.5, 27.5], [16, 29]] },
    { name: 'A close stack', kind: 'ambush', area: 'A', mem: 'A', w: 1.5, spots: [[72.5, 7.5], [71.5, 5.5], [62.5, 18.5], [64.5, 11.5]], watch: [[60.5, 23.5], [59.5, 28.5], [80.5, 23.5]] },
  ],
  T: [
    { name: 'B rush', kind: 'rush', site: 'B', w: 3, routes: [[[21.5, 47.5], [17.5, 39.5]]] },
    { name: 'Long rush', kind: 'rush', site: 'A', w: 3, routes: [[[63.5, 53.5], [70.5, 43.5], [81.5, 34.5]]] },
    { name: 'Short rush', kind: 'rush', site: 'A', w: 1.2, routes: [[[45.5, 52.5], [49.5, 44.5], [52.5, 33.5]]] },
    { name: 'Mid fight', kind: 'mid', site: null, w: 2.5, routes: [[[45.5, 52.5], [44.5, 40.5], [49.5, 44.5], [52.5, 33.5]], [[45.5, 52.5], [44.5, 40.5], [43.5, 26.5], [36.5, 20.5]]] },
  ],
};
// Both teams contest Mid in pistol rounds. These are the T positions at Top Mid;
// the CT positions use the actual door geometry and are defined below.
referenceTactics.pistolMid = {
  zones: ['mid', 'topmid', 'doors', 'cat', 'suicide', 'lower'],
  T: { via: [[45.5, 52.5]], hold: [[49.5, 52.5], [50.5, 53.5], [48.5, 51.5], [51.5, 52.5], [52.5, 53.5]], push: [[44.5, 44.5], [43.5, 42.5], [45.5, 40.5], [49.5, 44.5], [44.5, 38.5]], watch: [[44, 36], [43.5, 29]], goAfter: 16 },
};
// CT roam (bot rework run 3, ctRoam; Normal / Hard): sweeps of legs a group of CTs walks, ping-pong, with a short check (watch points) at each leg;
// pos / alt = two walkable cells so the second bot of a pair does not stand on the first one's cell.
referenceTactics.roam = {
  mid: { legs: [
    { pos: [43.5, 27.5], alt: [43.5, 29.5], watch: [[44.5, 45], [46, 52]] }, { pos: [42.5, 32.5], alt: [44.5, 32.5], watch: [[44.5, 45], [46, 52]] },
    { pos: [43.5, 37.5], alt: [45.5, 37.5], watch: [[44.5, 47.5], [46, 52]] }, { pos: [44.5, 43.5], alt: [42.5, 43.5], watch: [[44.5, 52], [46, 52]] },
    { pos: [44.5, 49.5], alt: [46.5, 49.5], watch: [[44, 58], [49.5, 52]] }] },
  cat: { legs: [
    { pos: [47.5, 33.5], alt: [50.5, 33.5], watch: [[49.5, 42], [46, 52]] }, { pos: [49.5, 38.5], alt: [49.5, 40.5], watch: [[49.5, 46], [48.5, 50]] },
    { pos: [49.5, 44.5], alt: [49.5, 42.5], watch: [[47.5, 50.5], [44.5, 49]] }, { pos: [48.5, 50.5], alt: [46.5, 50.5], watch: [[44, 56], [45, 53]] }] },
  long: { legs: [
    { pos: [81.5, 27.5], alt: [79.5, 27.5], watch: [[81, 36], [81, 41]] }, { pos: [81.5, 34.5], alt: [79.5, 34.5], watch: [[78.5, 40], [74, 42]] },
    { pos: [78.5, 38.5], alt: [80.5, 37.5], watch: [[73.5, 41], [64, 45]] }, { pos: [73.5, 40.5], alt: [71.5, 41.5], watch: [[64.5, 45], [69, 42]] },
    { pos: [66.5, 42.5], alt: [68.5, 42.5], watch: [[63.5, 46.5], [63.5, 50]] }] },
  tun: { legs: [
    { pos: [17.5, 25.5], alt: [19.5, 25.5], watch: [[16.5, 31], [16, 36]] }, { pos: [16.5, 30.5], alt: [15.5, 31.5], watch: [[15.5, 37], [17, 40]] },
    { pos: [15.5, 35.5], alt: [16.5, 34.5], watch: [[17, 40], [21.5, 46]] }, { pos: [17.5, 39.5], alt: [19.5, 40.5], watch: [[21.5, 46], [20, 44]] },
    { pos: [21.5, 44.5], alt: [20.5, 42.5], watch: [[21.5, 52], [21.5, 56]] }] },
};
// CT one-lane holds (exposed to a single T entry, hidden from the others): merged into the hold pool by bot.js
referenceTactics.laneHolds = {
  A: [
    { pos: [72.5, 7.5], watch: [[60.5, 23.5], [60.5, 21.5]], lane: 'short' },
    { pos: [78.5, 13.5], watch: [[80.5, 23.5], [81.5, 27.5]], lane: 'long' },
  ],
  B: [
    { pos: [23.5, 9.5], watch: [[16.5, 27.5], [16, 29]], lane: 'tunnel' },
    { pos: [21.5, 18.5], watch: [[16.5, 27.5], [30.5, 19.5]], lane: 'doors' },
  ],
};

export const SPOTS = OTHER ? OTHER.SPOTS : translateTactics(referenceSpots);
export const TACTICS = OTHER ? OTHER.TACTICS : translateTactics(referenceTactics);
// regenerated grenade lineup cells (tools/gen-lineups.mjs, map coordinates: not translated) replace the baked ones
if (!globalThis.__NO_LINEUPS) {
  for (const e of TACTICS.entries) Object.assign(e, LINEUPS.entries[e.name] || {});
  for (const [site, o] of Object.entries(LINEUPS.earlyUtil)) if (TACTICS.earlyUtil[site]) Object.assign(TACTICS.earlyUtil[site], o);
  for (const [site, L] of Object.entries(LINEUPS.plantUtil)) L.forEach((o, i) => { if (TACTICS.plantUtil[site]?.[i]) Object.assign(TACTICS.plantUtil[site][i], o); });
}
// Points below were measured on the loaded map (legacy scale, map-mesh.js): post = a place to stand (the closest nav node),
// fromLegacy = a point to look at.
if (DUST2) {
const post = (x, z) => {
  const p = fromLegacy(x, z), node = nearestNode(...p, 1.5);
  return node ? [node.x, node.z] : p;
};
// The Long Doors flash and the two players in the tunnel.
TACTICS.longOpening = {
  flashFrom: post(63.25, 60.25),
  flashTarget: post(67.25, 51.25),
  entry: post(65.25, 58.25),
  trade: post(65.25, 59.75),
  wait: post(64.25, 61.25),
  waitOut: [post(63.25, 64.25), post(64.75, 64.75), post(62.25, 65.25)],   // the rest of the group before the pop: in the open just outside the 2-cell neck (z 62), off the thrower's way to flashFrom (player collision)
  exit: post(66.25, 53.25),
  // longPop (bot.js): two pop-flashes from flashFrom (standing eye), found by searching throws with the real grenade physics and
  // scoring the pop with the sim's blind rule: CT eyes at TACTICS.ctPlan.long.holds / fall watching the doors blinded, no T in the
  // tunnel (entry at `cover`, trade, thrower) blinded. flash1 = best on the doors-side holds, flash2 = best on the deep spots, 4 m+ apart.
  // With two flashes the second follows right after the first and the entry swings on the second pop (both pop before anyone is out).
  flash1: { yaw: -0.3805, pitch: 0.07, str: 1, pop: [102.40, 3.56, 76.02] },   // (over +-0.25 m stance / +-0.02 rad aim: 3 s on the holds always, a T blinded in 6%)
  flash2: { yaw: -0.3805, pitch: 0.07, str: 1, pop: [102.40, 3.56, 76.02] },   // (no other throw is that robust: the same pop again re-blinds ~1 s later)
  cover: fromLegacy(65.9, 55.0),     // the entry's last covered spot: the pop is not visible from it (0.5 m north of it Long sees the entry: z 55 keeps a margin)
  minPop: 13.5 / MOVE,             // the first pop is not before this (s of the round) unless a CT is known at Long: the CTs are in place by then
};
// Set a crossfire from the CT side. Even the forward positions keep the
// squad on this side of the narrow gap between the Mid door leaves.
TACTICS.pistolMid.CT = {
  hold: [post(45.75, 36.25), post(46.75, 37.25), post(48.25, 35.75), post(46.25, 33.75), post(47.75, 33.75)],
  push: [post(45.75, 37.75), post(46.75, 37.25), post(48.25, 36.75), post(46.25, 34.75), post(48.25, 33.75)],
  watch: [fromLegacy(46.6, 38.65), fromLegacy(47.2, 39.2)],
  // a rifle's hold on the gap: sees Mid through it but not Top Mid, where a rifle picks off whoever stands in line with the gap
  offLane: post(44.4, 31.5),
  goAfter: 18,
};
// Mid Doors from the CT side: right behind the leaves a player is in view from Catwalk and sees nothing but the first metres of Mid. deep = far back in line with the gap (Mid and Top Mid
// through it, a thin view the other way); hide = beside the lane, out of every T view; look = steps from there into the lane, each with another slice of Mid / Top Mid.
TACTICS.midGap = {
  deep: [[68.25, 41.25], [67.25, 38.75], [69.25, 39.75]],
  hide: [[73.75, 44.75], [74.25, 46.25]],
  look: [[70.75, 45.25], [70.25, 42.75], [69.25, 42.25], [69.25, 45.25], [71.75, 43.75]],
  watch: TACTICS.pistolMid.CT.watch,
};
TACTICS.holds.mid[1] = { pos: TACTICS.midGap.deep[0], watch: TACTICS.midGap.watch };   // (the forecourt spot before it saw no part of Mid)
// Rally on the CT side of Mid Doors before the group crosses the gap.
TACTICS.roam.mid.legs[0] = { pos: post(46.75, 36.25), alt: post(45.75, 35.75), watch: [fromLegacy(46.6, 38.65), fromLegacy(47.2, 39.2)] };
// Nearby posts for squads responding to a confirmed attack on a site.
TACTICS.roam.defend = {
  A: [
    { tol: 0.5, pos: post(64.11, 24.61), alt: post(71.39, 24.61), watch: [fromLegacy(63.75, 31.25), fromLegacy(80.75, 30.25)] },
    { tol: 0.5, pos: post(67.23, 24.61), alt: post(74.16, 23.92), watch: [fromLegacy(63.75, 31.25), fromLegacy(80.75, 30.25)] },
  ],
  B: [
    { tol: 0.5, pos: post(20.80, 22.19), alt: post(25.75, 26.25), watch: [fromLegacy(20.75, 31.75), fromLegacy(19.75, 35.25)] },
    { tol: 0.5, pos: post(24.96, 20.46), alt: post(24.75, 26.75), watch: [fromLegacy(20.75, 31.75), fromLegacy(19.75, 35.25)] },
  ],
};
// Posts that lost their view behind the full-size cover, moved to the nearest cell that sees the watch points again.
TACTICS.ctPlan.midForward[0].pos = TACTICS.rush.CT[0].spots[0] = post(46.75, 37.75);
TACTICS.peeks.find(p => p.name === 'Mid Doors').pos = post(46.75, 36.75);
TACTICS.staging.B.spots = [post(32.75, 30.25), post(41.24, 22.88)];
TACTICS.staging.B.fallback = TACTICS.staging.B.spots.slice();
TACTICS.holds.A[2].pos = post(73.8, 23.9);
TACTICS.holds.A[3].pos = post(67.5, 24.6);
TACTICS.pistolMid.T.hold[0] = post(48.87, 57.18);
TACTICS.pistolMid.T.hold[2] = post(48.52, 55.8);
TACTICS.zones = referenceTactics.zones.map(([name, x0, z0, x1, z1, weights]) =>
  [name, ...translateRect(x0, z0, x1, z1), weights]);
}
export const REGIONS = TACTICS.zones.map(([name, x0, z0, x1, z1]) => ({ kind: 'floor', name, x0, z0, x1, z1 }));
export const regionsAt = (x, z) => REGIONS.filter(rect => inRect(rect, x, z));
