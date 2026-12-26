// What stands on the roofs (roofs.js): towers, domes, stair huts, chimneys and water tanks. They show over the walls from the streets, as marks to
// line a grenade up with, and are solid: a grenade bounces off them. Nobody can get up there. map-mesh.js adds the faces, solid and drawn.
const FLAT = 43, WALL = 44, WOOD = 45;
// x, z in metres; y: the roof they stand on (tools/roof-plots.json)
export const ROOFTOPS = [
  { kind: 'tower', x: 57.5, z: 67.5, y: 10.8, h: 8.2 },          // between Mid and the tunnels: Mid, T Spawn, B
  { kind: 'tower', x: 105.6, z: 102.5, y: 10.8, h: 6.4 },        // behind Pit: Long, Outside Long
  { kind: 'dome', x: 77.4, z: 102.4, y: 10.8, r: 3.1 },          // the block in the middle of T side
  { kind: 'dome', x: 103.5, z: 59.6, y: 9.2, r: 2.7 },           // the block between Long and Short: A, Long
  { kind: 'dome', x: 38.6, z: 76.2, y: 10.8, r: 2.4 },           // over the way to the tunnels: Outside Tunnels, T Spawn
  { kind: 'hut', x: 82.4, z: 77.5, y: 10.8, w: 3.4, d: 2.6, h: 2.7 },      // east of Mid
  { kind: 'hut', x: 57.6, z: 53.4, y: 8.3, w: 3, d: 2.6, h: 3 },           // CT Mid, B Doors
  { kind: 'hut', x: 30.6, z: 57.6, y: 8.3, w: 2.8, d: 2.4, h: 2.8 },       // B site, south
  { kind: 'hut', x: 84.3, z: 45.8, y: 11.6, w: 2.4, d: 3.2, h: 2.4 },      // west of Short: A, CT Mid
  { kind: 'hut', x: 94.5, z: 25.6, y: 11.6, w: 3.6, d: 2.8, h: 2.8 },      // north of A
  { kind: 'hut', x: 125.6, z: 64.6, y: 11.6, w: 2.8, d: 3.6, h: 2.6 },     // east of Long
  { kind: 'hut', x: 19.8, z: 95.5, y: 13.2, w: 3, d: 3.6, h: 2.6 },        // Outside Tunnels, west
  { kind: 'hut', x: 67.5, z: 131.6, y: 10.8, w: 3.6, d: 2.6, h: 2.8 },     // T Spawn, south
  { kind: 'tank', x: 131, z: 48.2, y: 9.2, r: 1.25 },            // Goose, A Long
  { kind: 'tank', x: 96.4, z: 116.4, y: 10.8, r: 1.25 },         // Outside Long
  { kind: 'tank', x: 52.4, z: 88.6, y: 10.8, r: 1.25 },          // Outside Tunnels, east
  { kind: 'chimney', x: 47.6, z: 101.4, y: 10.8, h: 2.6 }, { kind: 'chimney', x: 49, z: 101.4, y: 10.8, h: 2 },
  { kind: 'chimney', x: 90.4, z: 71, y: 9.2, h: 3.4 }, { kind: 'chimney', x: 78, z: 51.6, y: 9.2, h: 2.8 },
  { kind: 'chimney', x: 131.4, z: 82.4, y: 9.2, h: 3 }, { kind: 'chimney', x: 131.4, z: 83.8, y: 9.2, h: 2.4 },
];

const ring = (n, r, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = (i + turn) * 2 * Math.PI / n; return [r * Math.cos(a), r * Math.sin(a)]; });
const box = (w, d) => [[w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
// All faces of one: [material, corners [x, y, z] counter-clockwise from outside, texture corners (wood only)]
export function rooftopFaces(o) {
  const faces = [], put = (mat, pts, uv) => faces.push([mat, pts.map(([x, y, z]) => [o.x + x, o.y + y, o.z + z]), uv]);
  // a storey: from outline a at y0 to outline b at y1 (clockwise on the map), with a lid; under: closed below too (it overhangs)
  const storey = (a, y0, y1, { b = a, mat = WALL, lid = FLAT, under = false } = {}) => {
    a.forEach(([x, z], i) => { const j = (i + 1) % a.length, u = i / a.length * 4 % 1, v = u + 4 / a.length;
      put(mat, [[x, y0, z], [b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], [a[j][0], y0, a[j][1]]], [[u, 0], [u, 1], [v, 1], [v, 0]]); });
    if (lid) put(lid, b.map(([x, z]) => [x, y1, z]).reverse(), b.map(([x, z]) => [x / 2, z / 2]).reverse());
    if (under) put(mat, a.map(([x, z]) => [x, y0, z]), a.map(([x, z]) => [x / 2, z / 2]));
  };
  const cupola = (r, y, n = 12) => {   // half a ball, a little pointed
    const R = [[1, 0], [0.93, 0.42], [0.72, 0.8], [0.4, 1.06]];
    for (let i = 0; i < 3; i++) storey(ring(n, r * R[i][0]), y + r * R[i][1], y + r * R[i + 1][1], { b: ring(n, r * R[i + 1][0]), lid: 0 });
    const a = ring(n, r * R[3][0]); a.forEach(([x, z], i) => { const [p, q] = a[(i + 1) % n]; put(WALL, [[x, y + r * R[3][1], z], [0, y + r * 1.2, 0], [p, y + r * R[3][1], q]]); });
  };
  if (o.kind === 'hut') { storey(box(o.w, o.d), 0, o.h); storey(box(o.w + 0.3, o.d + 0.3), o.h, o.h + 0.22, { under: true }); }
  else if (o.kind === 'chimney') { storey(box(0.8, 0.8), 0, o.h); storey(box(1.04, 1.04), o.h, o.h + 0.2, { under: true }); }
  else if (o.kind === 'dome') { storey(ring(12, o.r * 1.08), 0, 1.5); cupola(o.r, 1.5); }
  else if (o.kind === 'tank') { storey(box(2, 2), 0, 0.9); storey(ring(12, o.r), 0.9, 3.1, { mat: WOOD, lid: WOOD, under: true }); }
  else { storey(box(3, 3), 0, o.h); storey(box(3.7, 3.7), o.h, o.h + 0.35, { under: true }); storey(ring(8, 1.3), o.h + 0.35, o.h + 2.1); cupola(1.25, o.h + 2.1, 8); }
  return faces;
}
