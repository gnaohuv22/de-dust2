// Places of a map's tactics (map-mirage.js, map-inferno.js): a post is the walkable cell closest to a point that really sees what it has to watch.
import { meshRayBlocked } from './map-mesh.js';
import { navNodes, nearestNode } from './map-nav.js';

const EYE = 1.63;
export const clear = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1e-6; return !meshRayBlocked(...a, d[0] / l, d[1] / l, d[2] / l, l - 0.05); };
// the walkable cell closest to a point that sees every watch point standing (up to `reach` m away, else simply the closest)
export const BLIND = [];   // (posts without such a cell)
export function post(x, z, watch = [], reach = 3) {
  const near = nearestNode(x, z, 4), y = near ? near.y : 0;
  const aims = watch.map(([a, b]) => { const n = nearestNode(a, b, 3); return [a, (n ? n.y : y) + 1.35, b]; });
  const list = navNodes.filter(n => Math.abs(n.y - y) < 1.2 && Math.hypot(n.x - x, n.z - z) <= reach).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  const best = list.find(n => aims.every(q => clear([n.x, n.y + EYE, n.z], q)));
  if (!best && watch.length) BLIND.push([x, z, watch.filter((w, i) => !near || !clear([near.x, near.y + EYE, near.z], aims[i]))]);
  const n = best || near;
  return n ? [n.x, n.z] : [x, z];
}
export const hold = (x, z, watch, more = {}) => ({ pos: post(x, z, watch), watch, ...more });
export const cells = (...list) => list.map(([x, z]) => post(x, z));
