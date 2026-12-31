// Writes public/assets/<map>/nav.bin: the walkable grid of a map other than Dust2 (map-nav.js), so that no browser has to work it out.
// Run after tools/bake-map.py, or after a change to the body's size or to the grid's code:  MAP=mirage node tools/bake-nav.mjs
import fs from 'fs';
globalThis.__NO_NAV = true;
const root = new URL('../public/', import.meta.url).href;
const { MAP_ID, DUST2 } = await import(root + 'shared/map-id.js');
if (DUST2) throw new Error('Dust2 has no baked grid.');
const { NAV_STAMP } = await import(root + 'shared/map-mesh.js'), { allNodes } = await import(root + 'shared/map-nav.js');
const N = allNodes.filter(n => !n.gate);   // (the holes behind what breaks are added after loading)
for (const n of N) n.links = n.links.filter(l => !l.gate);
const columns = {
  y: ['f8', Float64Array.from(N, n => n.y)], x: ['f4', Float32Array.from(N, n => n.x)], z: ['f4', Float32Array.from(N, n => n.z)],
  link: ['u2', Uint16Array.from(N.flatMap(n => n.links.map(l => l.id)))], material: ['u1', Uint8Array.from(N, n => n.material)], ledge: ['u1', Uint8Array.from(N, n => n.ledge ? 1 : 0)], count: ['u1', Uint8Array.from(N, n => n.links.length)],
};
const arrays = {}, parts = []; let at = 0;
for (const [name, [type, a]] of Object.entries(columns)) { arrays[name] = [type, at, a.length]; parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); at += a.byteLength; }
let head = JSON.stringify({ stamp: NAV_STAMP, arrays }); while ((head.length + 4) % 8) head += ' ';
const long = Buffer.alloc(4); long.writeUInt32LE(head.length);
fs.writeFileSync(new URL(`assets/${MAP_ID}/nav.bin`, root), Buffer.concat([long, Buffer.from(head), ...parts]));
console.log(N.length, 'nodes,', at, 'bytes');
