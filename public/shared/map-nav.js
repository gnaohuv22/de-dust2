import { SIZE, PLAYER_RADIUS, STEP_HEIGHT, STAND_HEIGHT, floorLevels, meshGround, meshBlocked, scaleMapPoint, fromLegacy, LEGACY_GROW, MAP_INFO, KINDS, NAV_BAKED, BREAKS, isBroken, setBroken } from './map-mesh.js';
import { DUST2, MAP_ID } from './map-id.js';

const CELL = 0.5;
const STRIDE = SIZE / CELL;
const cells = Array.from({ length: STRIDE ** 2 }, () => []);
const nodes = [];
const coordinate = i => (i + 0.5) * CELL;
const cellIndex = (x, z) => z * STRIDE + x;
const FLOOR_MATERIALS = DUST2 ? new Set([0, 1, 5, 6, 10, 11, 15, 22, 25]) : { has: m => m !== KINDS.indexOf('roof') };
const TOP = DUST2 ? Infinity : 12;   // (no street or room lies higher)

// Tops a body can walk along but no path may use, [x0, z0, x1, z1, from which height]. Mirage: the kerb and the railing between T Ramp and the way to Palace, hardly wider than a body:
// bots slid off it down to T Ramp and had to go all the way round again.
// And the two spots at the foot of the north wall by the van at B, which the wall nobody sees there keeps bodies out of (CLIPS in map-mesh.js).
const KEEP_OFF = { mirage: [[115.5, 58.8, 116.8, 70.2, 5.12], [29.5, 26.5, 30.5, 27, 6.2]] }[MAP_ID] || [];
const keptOff = (x, z, y) => KEEP_OFF.some(r => x > r[0] && z > r[1] && x < r[2] && z < r[3] && y > r[4]);

let flat = false;   // the last walkSegment stayed at its start height the whole way
// Try the same-sized standing body at intervals short enough to cross a stair or doorway.
function walkSegment(x, y, z, tx, tz, targetY = null, clearance = 0) {
  const radius = PLAYER_RADIUS + clearance;
  const count = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / (clearance ? 0.05 : 0.23)));
  flat = true;
  for (let i = 1; i <= count; i++) {
    const px = x + (tx - x) * i / count, pz = z + (tz - z) * i / count;
    const floor = meshGround(px, pz, radius, y + STEP_HEIGHT);
    if (floor < y - STEP_HEIGHT || meshBlocked(px, pz, y, STEP_HEIGHT, radius, STAND_HEIGHT, floor)) return false;
    if (KEEP_OFF.length && keptOff(px, pz, floor)) return false;
    if (floor !== y) flat = false;
    y = floor;
  }
  return targetY === null || Math.abs(y - targetY) <= STEP_HEIGHT;
}

if (NAV_BAKED) {
  const { x, y, z, material, ledge, count, link } = NAV_BAKED;
  for (let i = 0; i < x.length; i++) {
    const node = { id: i, x: x[i], z: z[i], y: y[i], material: material[i], links: [], reachable: false };
    if (ledge[i]) node.ledge = true;
    nodes.push(node); cells[cellIndex(Math.floor(node.x / CELL), Math.floor(node.z / CELL))].push(node);
  }
  for (let i = 0, k = 0; i < x.length; i++) for (let n = count[i]; n > 0; n--) nodes[i].links.push(nodes[link[k++]]);
  if (KEEP_OFF.length) for (const n of nodes) if (n.links.some(l => keptOff(l.x, l.z, l.y))) n.links = n.links.filter(l => !keptOff(l.x, l.z, l.y));
}
for (let z = NAV_BAKED ? STRIDE : 1; z < STRIDE - 1; z++) {
  for (let x = 1; x < STRIDE - 1; x++) {
    const px = coordinate(x), pz = coordinate(z);
    for (const floor of floorLevels(px, pz)) {
      if (!FLOOR_MATERIALS.has(floor.material) || floor.y > TOP) continue;
      const y = meshGround(px, pz, PLAYER_RADIUS, floor.y + STEP_HEIGHT);
      if (!Number.isFinite(y) || meshBlocked(px, pz, y, 0.02, PLAYER_RADIUS, STAND_HEIGHT)) continue;
      const at = cells[cellIndex(x, z)];
      if (at.some(node => Math.abs(node.y - y) < 0.1)) continue;
      const node = { id: nodes.length, x: px, z: pz, y, material: floor.material, links: [], reachable: false };
      nodes.push(node);
      at.push(node);
    }
  }
}

const both = new Set();   // links already walked on level ground from the other end
if (!NAV_BAKED) for (const node of nodes) {
  const x = Math.floor(node.x / CELL), z = Math.floor(node.z / CELL);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      for (const next of cells[cellIndex(x + dx, z + dz)]) {
        if (Math.abs(next.y - node.y) > 0.75) continue;
        if (both.has(next.id * 65536 + node.id)) node.links.push(next);
        else if (walkSegment(node.x, node.y, node.z, next.x, next.z, next.y)) {
          node.links.push(next);
          if (flat && next.id > node.id && next.y === node.y) both.add(node.id * 65536 + next.id);
        }
      }
    }
  }
}

// Ledges to drop from, one way (Dust2's routes do without): walk off level with the edge, then a clear fall of at most DROP metres.
const DROP = 4.4;
function dropLinks() {
  const all = nodes.length, found = [];
  for (let i = 0; i < all; i++) {
    const a = nodes[i], cx = Math.floor(a.x / CELL), cz = Math.floor(a.z / CELL);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz || a.links.some(n => Math.sign(n.x - a.x) === dx && Math.sign(n.z - a.z) === dz)) continue;
      for (let k = 1; k <= 4; k++) {
        const x = coordinate(cx + dx * k), z = coordinate(cz + dz * k);
        if (meshBlocked(x, z, a.y, 0.05, PLAYER_RADIUS, STAND_HEIGHT)) break;
        const g = meshGround(x, z, PLAYER_RADIUS, a.y + 0.05);
        if (g > a.y - STEP_HEIGHT) continue;   // (still over the edge)
        const b = a.y - g <= DROP && cells[cellIndex(cx + dx * k, cz + dz * k)]?.find(n => Math.abs(n.y - g) < 0.05);
        if (b) found.push([a, b]);
        break;
      }
    }
  }
  for (const [a, b] of found) if (!a.links.includes(b)) { a.links.push(b); a.ledge = true; }
  return found;
}
export const DROPS = DUST2 || NAV_BAKED ? [] : dropLinks();
export const allNodes = nodes;

function closest(x, z, maxR, y, reachableOnly) {
  let best = null, cost = Infinity;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  const radius = Math.ceil(maxR / CELL);
  for (let r = 0; r <= radius && Math.max(0, (r - 1) * CELL) ** 2 <= cost; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const gx = cx + dx, gz = cz + dz;
        if (gx < 0 || gx >= STRIDE || gz < 0 || gz >= STRIDE) continue;
        for (const node of cells[cellIndex(gx, gz)]) {
          if (reachableOnly && !node.reachable) continue;
          const horizontal = (node.x - x) ** 2 + (node.z - z) ** 2;
          if (horizontal > maxR ** 2) continue;
          const d = horizontal + (y === undefined ? 0 : (node.y - y) ** 2 * 4);
          if (d < cost) { best = node; cost = d; }
        }
      }
    }
  }
  return best;
}

// The regular grid can miss a diagonal gap between partially open doors.
// (floor / points: legacy-scale map coordinates; the two ends snap to the closest grid node on that floor)
const linkNarrowDoorway = (legacyFloor, legacyPoints, clearance) => linkDoorway(legacyFloor * LEGACY_GROW, legacyPoints.map(([x, z]) => fromLegacy(x, z)), clearance);
function linkDoorway(floor, points, clearance) {
  const cellAtPoint = (x, z) => cells[cellIndex(Math.floor(x / CELL), Math.floor(z / CELL))];
  const end = ([x, z]) => {
    const node = closest(x, z, 1, floor, false);
    return node && Math.abs(node.y - floor) < 0.02 ? node : null;
  };
  const inside = end(points[0]), outside = end(points.at(-1));
  if (!inside || !outside) return;
  points[0] = [inside.x, inside.z]; points[points.length - 1] = [outside.x, outside.z];
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], [tx, tz] = points[i];
    if (!walkSegment(x, floor, z, tx, tz, floor, clearance) ||
        !walkSegment(tx, floor, tz, x, z, floor, clearance)) return;
  }
  const route = [inside];
  for (const [x, z] of points.slice(1, -1)) {
    const node = { id: nodes.length, x, z, y: floor, material: inside.material, links: [], reachable: false, tight: true };
    nodes.push(node);
    cellAtPoint(x, z).push(node);
    route.push(node);
  }
  route.push(outside);
  for (let i = 1; i < route.length; i++) {
    route[i].links.push(route[i - 1]);
    route[i - 1].links.push(route[i]);
  }
}

if (DUST2) {
linkNarrowDoorway(2.2528, [[28.25, 28.75], [29.35, 29.75], [30.4, 29.75], [30.8, 28.95], [33.25, 29.25]], 0.055); // B Doors
linkNarrowDoorway(0, [[46.75, 37.75], [46.6, 37.75], [46.4, 38.65], [47.2, 39.2], [47.25, 40.25]], 0.04); // Mid Doors
linkNarrowDoorway(2.2528, [[64.25, 63.25], [64.6, 62.8], [65.25, 62.45], [65.25, 62.25]], 0.06); // Long Doors
}

// The holes behind what breaks (map-mesh.js BREAKS): a crouched body fits through. Two extra nodes, one on each side, are linked across the
// hole all the time; search() makes the link dearer while the thing is whole (it has to be shot first).
export const GATES = [];   // { part, a, b: the two points [x, z], y: the floor, x, z: the middle of the hole, aims: points to shoot at (the sheets leave gaps) }
const HOLE_HEAD = 1.42, GATE_COST = { whole: 14, open: 2 };   // (metres of walking; HOLE_HEAD = PHYS.headCrouch)
if (BREAKS.length) {
  setBroken(2 ** BREAKS.length - 1);
  BREAKS.forEach((b, i) => {
    const alongX = b.x1 - b.x0 < b.z1 - b.z0, mid = alongX ? (b.x0 + b.x1) / 2 : (b.z0 + b.z1) / 2, at = (d, s) => alongX ? [mid + d, s] : [s, mid + d];
    const y = meshGround(...at(0.95, alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2), PLAYER_RADIUS, b.y0 + STEP_HEIGHT), clear = [];
    for (let s = alongX ? b.z0 : b.x0; s < (alongX ? b.z1 : b.x1); s += 0.05) {
      let ok = true;
      for (let d = -0.95; d <= 0.95 && ok; d += 0.05) ok = !meshBlocked(...at(d, s), y, 0.05, PLAYER_RADIUS, HOLE_HEAD);
      if (ok) clear.push(s);
    }
    if (!clear.length) return;
    const s = (clear[0] + clear.at(-1)) / 2, made = [-0.95, 0.95].map(d => {
      const [x, z] = at(d, s), node = { id: 0, x, z, y, material: 3, links: [], reachable: false, tight: true, gate: i + 1 }, next = closest(...at(d * 1.4, s), 1, y, false);
      return next && Math.abs(next.y - y) < 0.1 && walkSegment(x, y, z, next.x, next.z, next.y) ? [node, next] : null;
    });
    if (made.includes(null)) return;
    for (const [node, next] of made) { node.id = nodes.length; nodes.push(node); cells[cellIndex(Math.floor(node.x / CELL), Math.floor(node.z / CELL))].push(node); node.links.push(next); next.links.push(node); }
    const [[a], [c]] = made; a.links.push(c); c.links.push(a);
    const [x, z] = at(0, s); GATES.push({ part: i + 1, a: [a.x, a.z], b: [c.x, c.z], y, x, z, aims: [6, 5, 7, 4, 3].flatMap(h => [0, 0.2, -0.2, 0.4, -0.4].map(e => { const q = at(0, s + e); return [q[0], b.y0 + (b.y1 - b.y0) * h / 8.5, q[1]]; })) });
  });
  setBroken(0);
}

// Ways a bot takes by a move of its own (bot.js hopMove): a ladder up, a jump over a sill, a drop through a low hole, a crawl under a low ceiling. One way each, from node to node.
// { kind, from, to: [x, z, y], dir: into the ladder / over the sill, top: the ladder's upper end, run: metres from `from` to the take-off, part: what has to be shot first, cost: metres of walking }
export const HOPS = [];
const hopFrom = new Map();   // node id -> [[the node it leads to, the hop's index]]
let hopsShut = false;
export const shutHops = (v) => { hopsShut = v; };   // (a bot that failed at one goes round for a while)
if (!globalThis.__NO_NAV) for (const h of MAP_INFO?.hops || []) {
  const a = closest(h.from[0], h.from[1], 1, h.from[2], false), b = closest(h.to[0], h.to[1], 1, h.to[2], false);
  if (!a || !b || Math.abs(a.y - h.from[2]) > 0.3 || Math.abs(b.y - h.to[2]) > 0.3) continue;
  (hopFrom.get(a.id) || hopFrom.set(a.id, []).get(a.id)).push([b, HOPS.length]);
  const q = h.part && BREAKS[h.part - 1], mid = (u, v, k) => u + (v - u) * k;
  HOPS.push({ ...h, aims: q ? [0.5, 0.35, 0.65].flatMap(u => [0.5, 0.3, 0.7].flatMap(v => [[mid(q.x0, q.x1, q.x1 - q.x0 > q.z1 - q.z0 ? v : 0.5), mid(q.y0, q.y1, u), mid(q.z0, q.z1, q.x1 - q.x0 > q.z1 - q.z0 ? 0.5 : v)]])) : null });
}

const home = DUST2 ? closest(...scaleMapPoint(39.25, 74.25), 4, 2.2 * LEGACY_GROW, false) : closest(MAP_INFO.spawns.T[0][0], MAP_INFO.spawns.T[0][2], 4, MAP_INFO.spawns.T[0][1] - 1, false);
if (!home) throw new Error('No playable floor near T Spawn.');
const queue = [home];
home.reachable = true;
for (let i = 0; i < queue.length; i++) {
  for (const node of queue[i].links) {
    if (node.reachable) continue;
    node.reachable = true;
    queue.push(node);
  }
  for (const [node] of hopFrom.get(queue[i].id) || []) if (!node.reachable) { node.reachable = true; queue.push(node); }
}
export const navNodes = queue;
export const nearestNode = (x, z, radius = 8, y) => closest(x, z, radius, y, true);
export const nearestAny = (x, z, radius, y) => closest(x, z, radius, y, false);   // (also where no path leads)

// Minimal priority queue shared by the A* paths and the spawn distance fields.
class Frontier {
  entries = [];

  push(node, cost) {
    let i = this.entries.length;
    const entry = { node, cost };
    this.entries.push(entry);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.entries[parent].cost <= cost) break;
      this.entries[i] = this.entries[parent];
      i = parent;
    }
    this.entries[i] = entry;
  }

  pop() {
    const first = this.entries[0], last = this.entries.pop();
    if (!this.entries.length) return first;
    let i = 0;
    while (2 * i + 1 < this.entries.length) {
      let child = 2 * i + 1;
      if (child + 1 < this.entries.length && this.entries[child + 1].cost < this.entries[child].cost) child++;
      if (last.cost <= this.entries[child].cost) break;
      this.entries[i] = this.entries[child];
      i = child;
    }
    this.entries[i] = last;
    return first;
  }
}

const length = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Distance on the 8-way grid: the real cost on open ground (up to 8% over it inside a doorway link), much tighter than the straight line.
const octile = (a, b) => { const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z); return Math.max(dx, dz) + 0.41421 * Math.min(dx, dz); };
const costTo = new Float64Array(nodes.length);
const previous = new Int32Array(nodes.length);
function search(sources, target, kind, k) {
  const frontier = new Frontier();
  costTo.fill(Infinity);
  for (const node of sources) {
    costTo[node.id] = 0;
    previous[node.id] = -1;
    frontier.push(node, target ? octile(node, target) : 0);
  }
  while (frontier.entries.length) {
    const { node, cost } = frontier.pop();
    if (cost > costTo[node.id] + (target ? octile(node, target) : 0)) continue;
    if (node === target) return true;
    for (const next of node.links) {
      const distance = costTo[node.id] + length(node, next) * (kind ? k[kind[next.id]] : 1) + (node.gate && next.gate ? isBroken(node.gate) ? GATE_COST.open : GATE_COST.whole : 0);
      if (distance >= costTo[next.id]) continue;
      costTo[next.id] = distance;
      previous[next.id] = node.id;
      frontier.push(next, distance + (target ? octile(next, target) : 0));
    }
    if (hopFrom.size && !hopsShut) for (const [next, i] of hopFrom.get(node.id) || []) {
      const h = HOPS[i], distance = costTo[node.id] + length(node, next) + h.cost + (h.part && !isBroken(h.part) ? GATE_COST.whole : 0);
      if (distance >= costTo[next.id]) continue;
      costTo[next.id] = distance;
      previous[next.id] = node.id;
      frontier.push(next, distance + (target ? octile(next, target) : 0));
    }
  }
  return false;
}

// does the straight line from route[i] to route[j] run over marked nodes where the route itself goes round them?
function cutsIn(route, i, j, cell) {
  const at = (x, z) => cell[Math.floor(z) * SIZE + Math.floor(x)] ? 1 : 0;
  let own = 1, cut = 0;
  for (let k = i; k <= j; k++) own += at(route[k].x, route[k].z);
  const a = route[i], b = route[j], n = Math.max(1, Math.ceil(length(a, b)));
  for (let k = 0; k <= n; k++) if (at(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n) && ++cut > own) return true;
  return false;
}

// avoid = { cost: the kind of each node (by id; 0 = plain ground), k: per kind, how many times longer a metre over it counts (k[0] = 1, none below 1), cell: the marked cells of the map }
export function findPath(sx, sz, tx, tz, sy, gy, avoid) {
  const cost = avoid && avoid.cost;
  const start = nearestNode(sx, sz, 8, sy), goal = nearestNode(tx, tz, 8, gy);
  if (!start || !goal || !search([start], goal, cost, avoid && avoid.k)) return null;
  const route = [];
  for (let id = goal.id; id >= 0; id = previous[id]) route.push(nodes[id]);
  route.reverse();
  // An ordinary grid node at the lip is part of the tight route only when the path uses the gap.
  const tight = i => route[i].tight || route[i - 1]?.tight || route[i + 1]?.tight;
  const hopAt = i => hopFrom.size && i >= 0 && i < route.length - 1 && !route[i].links.includes(route[i + 1]) ? hopFrom.get(route[i].id)?.find(h => h[0] === route[i + 1]) : null;   // (from route[i] to the next one)
  const waypoints = [];
  // Retain the first point so a bot starting near a door gets back to the sampled path.
  for (let i = 0; i < route.length;) {
    const p = route[i], hop = hopAt(i - 1);
    waypoints.push(hop ? [p.x, p.z, 'hop', hop[1]] : p.gate ? [p.x, p.z, 'tight', p.gate] : tight(i) ? [p.x, p.z, 'tight'] : [p.x, p.z]);
    if (i === route.length - 1) break;
    let j = Math.min(i + 24, route.length - 1);
    // Leave the narrow waypoints intact so steering follows the bends.
    for (let k = i + 1; k <= j; k++) {
      if (tight(k) || hopFrom.has(route[k].id) && hopAt(k) || hopAt(k - 1)) { j = k; break; }
    }
    while (j > i + 1) {
      const q = route[j];
      if (walkSegment(p.x, p.y, p.z, q.x, q.z, q.y) && !(cost && cutsIn(route, i, j, avoid.cell))) break;
      j -= j - i > 8 ? 4 : 1;
    }
    i = j;
  }
  return waypoints;
}

export function distField(sources) {
  search(sources.map(([x, z]) => nearestNode(x, z)).filter(Boolean), null);
  const field = new Float32Array(SIZE * SIZE).fill(Infinity);
  for (const node of navNodes) {
    const k = Math.floor(node.z) * SIZE + Math.floor(node.x);
    field[k] = Math.min(field[k], costTo[node.id]);
  }
  return field;
}

export function lineWalkable(ax, az, bx, bz) {
  const a = nearestNode(ax, az, 0.75), b = nearestNode(bx, bz, 0.75, a?.y);
  return !!a && !!b && walkSegment(ax, a.y, az, bx, bz, b.y);
}
