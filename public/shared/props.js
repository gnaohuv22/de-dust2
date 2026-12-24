// The objects that stand on the map: barrels, covered cars and sandbag walls (solid, shared by the server and the client) and palms
// (only seen above the roofs, never in reach of a player or a grenade: no collision). All in corners where no route, post or lineup is.
// The models are public/assets/env/props.glb (tools/bake-map-props.py), drawn by public/js/props.js. map-mesh.js adds the solids below
// to the collision triangles under the material ids 40-42; bots do not walk on them (map-nav.js FLOOR_MATERIALS).
export const PROP_MATERIAL = { barrel: 40, car: 41, sandbag: 42 };
const LOW = 3.251;   // the street level most of them stand on
const quarter = Math.PI / 2;

// x, z in metres, y = the floor, yaw about the vertical axis
export const PROPS = [
  { kind: 'car', x: 98.15, z: 103.4, y: LOW, yaw: 0 },             // Outside Long, along the right wall
  { kind: 'car', x: 29.35, z: 95.6, y: LOW, yaw: Math.PI },        // Outside Tunnels, along the left wall
  ...barrels(88.9, 122.75, LOW, [[0, 0], [-0.72, 0.06], [-0.3, -0.62]]),        // T Spawn, the corner behind the spawns
  ...barrels(77.1, 92.3, LOW, [[0, 0], [-0.7, 0.05]]),                          // Top Mid, under the south wall
  ...barrels(105.15, 82.4, LOW, [[0, 0], [0.05, 0.72], [0.66, 0.3]]),           // the yard behind Long Doors
  ...barrels(28.65, 90.6, LOW, [[0, 0], [0.06, -0.73]]),                        // Outside Tunnels, past the car
  ...barrels(93.62, 78.6, LOW, [[0, 0], [0.04, -0.7]]),                         // inside Long Doors
  { kind: 'sandbag', x: 98.95, z: 98.4, y: LOW, yaw: quarter },    // Outside Long
  { kind: 'sandbag', x: 107.6, z: 70.1, y: LOW, yaw: 0 },          // Long Corner, under the north wall
  { kind: 'sandbag', x: 28.55, z: 102.3, y: LOW, yaw: quarter },   // Outside Tunnels
];
function barrels(x, z, y, offsets) { return offsets.map(([dx, dz], i) => ({ kind: 'barrel', x: x + dx, z: z + dz, y, yaw: (x * 7 + z * 3 + i * 2.1) % 6.28 })); }

export const BAG = { long: 0.78, deep: 0.42, high: 0.205, rows: [4, 3, 4, 3] };   // one bag, and the bags per layer of a wall
const wallLength = BAG.long * 0.96 * 4;

// Solids as convex faces [[x, y, z], ...], counter-clockwise from outside; no bottoms (they stand on the floor)
function prism(outline, y0, y1) {   // outline: [x, z] seen from above, clockwise on the map (x right, z down)
  const faces = [outline.map(([x, z]) => [x, y1, z]).reverse()];
  outline.forEach(([x, z], i) => { const [u, w] = outline[(i + 1) % outline.length]; faces.push([[x, y0, z], [x, y1, z], [u, y1, w], [u, y0, w]]); });
  return faces;
}
// the car: its cover measured from above, tail (-z) to nose (+z). Upright sides: a body cannot stand on a steep slope and would sink into it
const CAR_Z = [-2.13, -1.62, -1.07, -0.52, 0.02, 0.57, 1.12, 1.67, 2.18], CAR_Y = [0.92, 1.17, 1.39, 1.41, 1.4, 1.21, 0.96, 0.88, 0.62];
function car() {
  const X = [-0.72, 0.8], at = (i, k) => [X[i], CAR_Y[k] * 0.985, CAR_Z[k]], low = (i, k) => [X[i], 0, CAR_Z[k]], faces = [], n = CAR_Z.length - 1;
  for (let k = 0; k < n; k++) faces.push([at(0, k), at(0, k + 1), at(1, k + 1), at(1, k)], [low(0, k), low(0, k + 1), at(0, k + 1), at(0, k)], [low(1, k + 1), low(1, k), at(1, k), at(1, k + 1)]);
  faces.push([low(1, 0), low(0, 0), at(0, 0), at(1, 0)], [low(0, n), low(1, n), at(1, n), at(0, n)]);
  return faces;
}
// the sandbags: one closed stepped shape (the shorter top layer leaves a ledge at both ends). A face between the layers would stop bullets inside
function bags() {
  const w = wallLength / 2, v = w - BAG.long / 2, d = BAG.deep / 2, a = BAG.high * 3, b = BAG.high * 4, faces = [[[-v, b, -d], [-v, b, d], [v, b, d], [v, b, -d]]];
  for (const s of [-1, 1]) {
    faces.push(...[[[s * w, 0, d], [s * w, 0, -d], [s * w, a, -d], [s * w, a, d]], [[s * v, a, d], [s * v, a, -d], [s * v, b, -d], [s * v, b, d]], [[s * v, a, d], [s * w, a, d], [s * w, a, -d], [s * v, a, -d]],
      [[-w, 0, d], [w, 0, d], [w, a, d], [-w, a, d]].map(([x, y, z]) => [x * s, y, z * s]), [[-v, a, d], [v, a, d], [v, b, d], [-v, b, d]].map(([x, y, z]) => [x * s, y, z * s])].map((f, i) => s < 0 && i < 3 ? f.reverse() : f));
  }
  return faces;
}
const ring = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [0.33 * Math.cos(a), 0.33 * Math.sin(a)]; });
const SOLIDS = {
  barrel: prism(ring, 0, 0.93),
  car: car(),
  sandbag: bags(),
};
export function propFaces(p) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return SOLIDS[p.kind].map(face => face.map(([x, y, z]) => [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c]));
}

// Palms behind the walls: x, y of the foot, z, size (1 = 8.8 m)
export const PALMS = [
  [44, 6.5, 102, 1.15], [34, 6.99, 128, 1.2], [64, 7.24, 128, 1.1],       // T side
  [34, 3.25, 56, 1.3], [26, 4.06, 28, 1.2],                               // B
  [94, 5.69, 50, 1.2], [84, 5.69, 32, 1.25],                              // Short, CT
  [104, 6.5, 28, 1.05], [114, 6.5, 20, 1.2], [128, 4.75, 46, 1.3], [128, 4.88, 78, 1.2],   // A, Long
];
