// Which map this page, worker or server plays. It is chosen once, when the code loads: every module that belongs to a map reads it.
// Browser and worker: ?map=mirage in the address, else the map picked last. Node: --map mirage, or the variable MAP.
export const MAPS = { dust2: { name: 'Dust II', file: 'de_dust2' }, mirage: { name: 'Mirage', file: 'de_mirage' },
  inferno: { name: 'Inferno', file: 'de_inferno', trial: true, floor: true } };   // (trial: only offline, no LAN server; floor: has a floor.bin, see map-mesh.js)
const node = typeof process !== 'undefined' && !!process.versions?.node && typeof document === 'undefined';
function pick() {
  if (globalThis.MAP_ID) return globalThis.MAP_ID;
  if (node) { const i = process.argv.indexOf('--map'); return i > 0 ? process.argv[i + 1] : process.env.MAP; }
  const asked = new URLSearchParams(globalThis.location?.search || '').get('map');
  if (asked) return asked;
  try { return globalThis.localStorage?.getItem('csd2map'); } catch { return null; }   // (storage off, or a worker)
}
const picked = pick();
export const MAP_ID = Object.hasOwn(MAPS, picked || '') ? picked : 'dust2';
if (node && picked && MAP_ID !== picked) throw new Error(`Unknown map "${picked}". Maps: ${Object.keys(MAPS).join(', ')}`);
export const DUST2 = MAP_ID === 'dust2';
