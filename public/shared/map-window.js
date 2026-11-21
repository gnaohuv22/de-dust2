// B Window is cut through the source wall between x = -1344 and x = -1280.
// These sections follow the jambs and leave room for a crouched player in the centre.
const sections = [2600, 2628, 2656, 2697, 2720];

function clip(polygon, edge, sign) {
  const result = [];
  let last = polygon.at(-1);
  for (const vertex of polygon) {
    const a = (last.point[1] - edge) * sign, b = (vertex.point[1] - edge) * sign;
    if (a * b < 0) {
      const t = a / (a - b);
      const interpolate = (from, to) => from.map((value, i) => value + (to[i] - value) * t);
      result.push({ point: interpolate(last.point, vertex.point), uv: interpolate(last.uv, vertex.uv) });
    }
    if (b >= 0) result.push(vertex);
    last = vertex;
  }
  return result;
}

function liftLintel({ point, uv }) {
  const [x, y, z] = point;
  if (x < -1344 || x > -1280 || y <= 2600 || y >= 2720 || z >= 256) return { point, uv };
  const oldEdge = y <= 2656 ? 192 + (y - 2600) * 32 / 56 : 192 + (2720 - y) * 32 / 64;
  if (z < oldEdge - 0.001) return { point, uv };
  const taper = Math.min(1, (y - 2600) / 28, (2720 - y) / 23);
  const edge = 192 + 56 * taper;
  const lift = Math.max(0, edge - oldEdge) * (256 - z) / (256 - oldEdge);
  return { point: [x, y, z + lift], uv };
}

export function bWindowFaces(group, corners) {
  if (group === 32 || group === 33) {
    // Keep the broken stone at both jambs with clear space between the pieces.
    const anchor = group === 32 ? 2578.1 : 2736;
    const scale = group === 32 ? 0.49 : 0.39;
    return [corners.map(({ point: [x, y, z], uv }) => ({ point: [x, anchor + (y - anchor) * scale, z], uv }))];
  }
  if (group !== 0 || !corners.some(({ point: [x, y, z] }) =>
    (x === -1344 || x === -1280) && y >= 2560 && y <= 2784 && z >= 192 && z <= 224)) return null;

  const span = corners.map(({ point }) => point[1]);
  if (Math.max(...span) < 2600 || Math.min(...span) > 2720) return null;
  const pieces = [];
  let remainder = corners;
  for (const edge of sections) {
    if (remainder.every(({ point }) => point[1] >= edge)) continue;
    const piece = clip(remainder, edge, -1);
    if (piece.length >= 3) pieces.push(piece.map(liftLintel));
    remainder = clip(remainder, edge, 1);
    if (remainder.length < 3) return pieces;
  }
  pieces.push(remainder.map(liftLintel));
  return pieces;
}
