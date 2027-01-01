// What the floors of a converted map sound like: node tools/bake-floor.mjs --map inferno   (after bakeview / solid / bake-nav)
// CS2's collision mesh is no help there: the ramps laid over its stairs are 'metalrailing' and everything else is 'concrete'. So the sound
// follows the picture a player sees under the feet. Writes floor.bin: one number per quarter metre of floor (packFloor in map-mesh.js).
import fs from 'node:fs';
const { MAP_ID } = await import('../public/shared/map-id.js');
const { MAP_INFO, KINDS, FLOOR_CELL, packFloor, floorLevels, unpack, SIZE } = await import('../public/shared/map-mesh.js');
const { navNodes } = await import('../public/shared/map-nav.js');
const dir = new URL(`../public/assets/${MAP_ID}/`, import.meta.url);

// by the name of the picture, the first rule that fits; anything else is stone
const RULES = [
  [null, /plant|grass|leaf|leaves|willow|cypress|ivy|foliage|flower|vine|branch|rug_|tarp|debris|spindle|trash|cable|wire|paper|bottle|cloth|curtain/],   // lies on the floor: what is under it counts
  ['sand', /soil|gravel|concrete_bag|straw/],
  ['metal', /metal|rollup|trike|garbage_bin|mailbox|rust_trim|missile|ladder|wheelbarrow|manhole|drain|gutter|van|vespa|car_|truck|apc|bicycle|toolbox|accesspanel|antenna|vent|canister|railing|scaffold/],
  ['wood', /wood|food_box|door|barrel|crate|pallet|table|chair|stool|bench_(?!stone)|shelf|cabinet|furniture|bed_|dresser|shutter|wine|basket|cart/],
];
const kindOf = (name) => { const n = name.toLowerCase().replace(/tintable/, ''); for (const [kind, words] of RULES) if (words.test(n)) return kind; return 'tile'; };

// the drawn triangles that lie flat enough to stand on, by square metre
const file = fs.readFileSync(new URL('view.bin', dir)), view = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const cells = new Map(), flat = [];
for (const sheet of ['tiles', 'props']) {
  const P = view[sheet + '_pos'], X = view[sheet + '_idx'];
  for (let i = 0; i < X.length; i += 3) {
    const a = X[i] * 3, b = X[i + 1] * 3, c = X[i + 2] * 3;
    const e = [0, 1, 2].map(k => P[b + k] - P[a + k]), f = [0, 1, 2].map(k => P[c + k] - P[a + k]);
    const ny = e[2] * f[0] - e[0] * f[2], l = Math.hypot(e[1] * f[2] - e[2] * f[1], ny, e[0] * f[1] - e[1] * f[0]);
    if (Math.abs(ny) < 0.5 * l || l < 1e-9) continue;
    const at = flat.push([sheet, a, b, c]) - 1;
    for (let x = Math.floor(Math.min(P[a], P[b], P[c])); x <= Math.max(P[a], P[b], P[c]); x++) for (let z = Math.floor(Math.min(P[a + 2], P[b + 2], P[c + 2])); z <= Math.max(P[a + 2], P[b + 2], P[c + 2]); z++) {
      const k = z * 1000 + x; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(at);
    }
  }
}
// the picture drawn at (x, z) closest under a foot at y (stairs lie up to a step below the ramp a body walks on)
function pictureAt(x, z, y) {
  let best = null, top = y - 0.6;
  for (const at of cells.get(Math.floor(z) * 1000 + Math.floor(x)) || []) {
    const [sheet, a, b, c] = flat[at], P = view[sheet + '_pos'];
    const d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]);
    const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d, w = 1 - u - v;
    if (!(u > -1e-4 && v > -1e-4 && w > -1e-4)) continue;
    const h = u * P[a + 1] + v * P[b + 1] + w * P[c + 1];
    if (h > y + 0.3 || h <= top) continue;
    const nl = view[sheet + '_nl'], tint = view[sheet + '_tint'], paint = view[sheet + '_paint'], i = a / 3, mix = (u * nl[i * 4 + 2] + v * nl[b / 3 * 4 + 2] + w * nl[c / 3 * 4 + 2]) / 255;
    const layer = mix > 0.5 ? tint[i * 4 + 3] + 256 * (paint[i * 4 + 3] >> 1 & 1) : nl[i * 4 + 3] + 256 * (paint[i * 4 + 3] & 1);
    const name = MAP_INFO.sheets[sheet].names[layer]; if (!kindOf(name)) continue;
    top = h; best = name;
  }
  return best;
}

// every floor a body can reach: near a walkable cell, and the crates and ledges beside it
const near = new Map(); for (const n of navNodes) { const k = Math.floor(n.z) * 1000 + Math.floor(n.x); if (!near.has(k)) near.set(k, []); near.get(k).push(n.y); }
const reach = (x, z, y) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const h of near.get((Math.floor(z) + j) * 1000 + Math.floor(x) + i) || []) if (y > h - 1 && y < h + 2.6) return true; return false; };
const out = [], count = {}, seen = new Map(); let none = 0;
for (let row = 0; row < SIZE / FLOOR_CELL; row++) for (let col = 0; col < SIZE / FLOOR_CELL; col++) {
  const x = (col + 0.5) * FLOOR_CELL, z = (row + 0.5) * FLOOR_CELL; let last = -9;
  for (const { y } of floorLevels(x, z)) {
    if (y - last < 0.1 || !reach(x, z, y)) continue;
    const name = pictureAt(x, z, y); if (!name) { none++; continue; }
    const kind = kindOf(name); last = y; out.push(packFloor(col, row, y, KINDS.indexOf(kind))); count[kind] = (count[kind] || 0) + 1;
    const k = kind + ' ' + name; seen.set(k, (seen.get(k) || 0) + 1);
  }
}
const list = Uint32Array.from(out).sort(), head = Buffer.from(JSON.stringify({ arrays: { floor: ['u4', 0, list.length] } })), pad = Buffer.alloc((4 - head.length % 4) % 4, ' '), size = Buffer.alloc(4);
size.writeUInt32LE(head.length + pad.length);
fs.writeFileSync(new URL('floor.bin', dir), Buffer.concat([size, head, pad, Buffer.from(list.buffer)]));
console.log('floor.bin', list.length, 'points', count, 'no picture', none);
if (process.argv.includes('names')) for (const [k, n] of [...seen].sort((a, b) => b[1] - a[1])) console.log(n, k);
