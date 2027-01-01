// Writes public/shared/setups.js: the bots' learned grenade lineups (bot.js "setups"): far throws, bank shots off walls and throws over
// the roofs, found by trying throws with the real grenade physics from every cell of an area and scoring what each one does:
//   smoke = the share of sight lines it cuts between the enemies' usual spots and the way in, flash = who it blinds (the enemies'
//   spots, never the mates waiting for it), fire / he = the enemy spots it reaches.
// A lineup is kept only if it also works 15 cm off the cell and 0.7 degrees off the aim.
// Run after any map / grenade-physics / hold-spot change (2-3 minutes, 5 threads):  node tools/gen-setups.mjs   (another map: MAP=mirage or MAP=inferno in the environment; writes setups-<map>.js)
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Worker, isMainThread, workerData, parentPort } from 'worker_threads';
const root = new URL('../public/shared/', import.meta.url).href;
const { DUST2, MAP_ID } = await import(root + 'map-id.js');
const M = await import(root + 'map.js'), B = await import(root + 'bot.js'), P = await import(root + 'physics.js');
const { WEAPONS, NADE, throwVelocity } = await import(root + 'weapons.js');
const { findPath } = await import(root + 'map-nav.js');
const { heightAt, WALK, SIZE, TACTICS, SPOTS, SITES, SPAWNS, raycast } = M, { HOLDS } = B.BOT_DEBUG;
const EYE = P.eyeHeight(false), D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const walk = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE && WALK[Math.floor(z) * SIZE + Math.floor(x)] === 1;
const at = (p, dy = 0) => [p[0], heightAt(p[0], p[1]) + dy, p[1]];
const clear = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], d = Math.hypot(x, y, z); return d < 0.05 || !raycast(a[0], a[1], a[2], x / d, y / d, z / d, d - 0.02); };
const facing = (p, w) => Math.atan2(-(w[0] - p[0]), -(w[1] - p[1]));
const pathOf = (a, b) => { const p = findPath(a[0], a[1], b[0], b[1]); return p && p.length ? [a, ...p.map(q => Array.isArray(q) ? q : [q.x, q.z])] : null; };
const lenOf = (p) => p.reduce((s, q, i) => i ? s + D2(p[i - 1], q) : 0, 0);
const along = (p, step) => { const out = []; let left = 0; for (let i = 1; i < p.length; i++) { const d = D2(p[i - 1], p[i]); for (let s = left; s < d; s += step) out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * s / d, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * s / d]); left = (left - d) % step; if (left < 0) left += step; } out.push(p[p.length - 1]); return out; };

// a doorway to close: the clear sight lines through it, between where the enemies stand behind it (a) and where we cross (b) [x0, z0, x1, z1]
const gate = (a, b) => {
  const cells = ([x0, z0, x1, z1], dy) => { const o = []; for (let z = z0; z < z1; z += 2) for (let x = x0; x < x1; x += 2) if (walk(x + 0.5, z + 0.5)) o.push(at([x + 0.5, z + 0.5], dy)); return o; };
  const A = cells(a, 1.6), Bb = cells(b, 1.4), L = []; for (const p of A) for (const q of Bb) if (clear(p, q)) L.push([p, q, 1]);
  return L;
};
const SHUT = 0.9;   // (a door smoke cuts at least this share of them, or it is not learned)
// ---- the jobs: who throws from where, which enemies matter (foe: [spot, looks at, weight]), whom a flash must spare (mates: [spot, looks at])
const viaOf = (site, name) => TACTICS.routes[site].find(r => r.name === name).via;
const holdsOf = (site) => [...(HOLDS[site] || []).map(h => [h.pos, h.watch[0], 1]), ...SPOTS[site].hold.map(h => [h, SPOTS[site].watchCT[0], 0.7])];
const jobs = [];
// the lane of TACTICS.lanes that is the route itself
const INFERNO = MAP_ID === 'inferno';
const SELF = DUST2 ? { short: 'short', mid: 'doors' } : INFERNO ? { short: 'short', truck: 'truck', apps: 'apps', banana: 'banana' } : { ramp: 'ramp', connector: 'short', apps: 'tunnel', catwalk: 'arch' };
// (Mirage's Palace has no setup on purpose: a group that gathers before the Balcony drops down one by one and wins about 12 points less than one that runs straight in)
for (const [site, lane, reach, D] of INFERNO ? [['A', 'short', 38, [104, 87, 128, 121]], ['A', 'truck', 36, [104, 87, 128, 121]], ['A', 'apps', 36, [104, 87, 128, 121]], ['B', 'banana', 42, [58, 17, 94, 46]]]
  : !DUST2 ? [['A', 'ramp', 40, [62, 85, 84, 113]], ['A', 'connector', 36, [62, 85, 84, 113]], ['B', 'apps', 40, [16, 32, 53, 54]], ['B', 'catwalk', 36, [16, 32, 53, 54]]]
  : [['A', 'long', 44, [95, 16, 126, 62]], ['A', 'short', 34, [84, 14, 126, 44]], ['B', 'tunnels', 50, [20, 18, 50, 56]], ['B', 'mid', 30, [20, 18, 43, 52]]]) {
  const via = viaOf(site, lane), last = via[via.length - 1], S = SITES[site], c = S.mid || [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2], foe = holdsOf(site);
  // the stage: up to five hidden cells before the exposed stretch, nearest to the last point of the route
  const prev = via[via.length - 2] || SPAWNS.T[0], back = lenOf(pathOf(last, c)), stage = [], hid = (p) => foe.every(f => !clear(at(f[0], EYE), at(p, 1.2)));
  // from how many cells of the site's side a body there is in view (a CT may stand anywhere, not only on the usual spots); stop at max
  const eyes = []; for (let z = D[1]; z < D[3]; z++) for (let x = D[0]; x < D[2]; x++) if (walk(x + 0.5, z + 0.5)) eyes.push(at([x + 0.5, z + 0.5], EYE));
  const seen = (p, max = Infinity) => { let n = 0; const b = at(p, 1.2); for (const e of eyes) if (clear(e, b) && ++n > max) break; return n; };
  const open = (p) => { let n = 0; for (const [x, z] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) if (walk(p[0] + x, p[1] + z)) n += seen([p[0] + x, p[1] + z]); return n; };   // (bots stop up to 0.8 m off)
  const near = [];
  for (let z = last[1] - 14; z <= last[1] + 14; z += 0.75) for (let x = last[0] - 14; x <= last[0] + 14; x += 0.75) {
    if (!walk(x, z) || Math.abs(heightAt(x, z) - heightAt(...last)) > (lane === 'apps' && INFERNO ? 1 : 3)) continue;   // (the Apartments of Inferno lie over Short)
    if (!walk(x + 0.5, z) || !walk(x - 0.5, z) || !walk(x, z + 0.5) || !walk(x, z - 0.5) || !hid([x, z])) continue;
    const p = pathOf([x, z], c), l = p ? lenOf(p) : Infinity;
    if (l < back + 14 && l > 9) near.push([l, [x, z]]);
  }
  near.sort((a, b) => a[0] - b[0]);
  for (const [, p] of near) if (stage.length < 5 && stage.every((q, i) => D2(p, q) > 1.4 && (i || D2(p, q) < 6)) && open(p) === 0) stage.push(p);
  if (stage.length < 3) for (const [, p] of near.map(n => [n[0] + open(n[1]) * 0.1, n[1]]).sort((a, b) => a[0] - b[0])) if (stage.length < 5 && stage.every((q, i) => D2(p, q) > 1.4 && (i || D2(p, q) < 6))) stage.push(p);   // (none quite hidden: the least seen)
  if (!stage.length) stage.push(last);
  const way = along(pathOf(stage[0], c), 1.5).slice(2);
  // the ways the other defenders come from count as spots too (the smoke that holds the rotation)
  const rot = TACTICS.lanes[site].filter(l => l.ctIn >= 0.5 && l.name !== SELF[lane]).flatMap(l => l.pts.slice(0, 2).map(p => [p, c, 0.6]));
  jobs.push({ team: 'T', key: site + ':' + lane, site, lane, foe, rot, spots: TACTICS.lanes[site].filter(l => l.ctIn >= 0.5 && l.name !== lane && l.name !== SELF[lane]).map(l => l.edge).concat(lane === 'tunnels' ? [[45.3, 44.8]] : []),
    ok: lane === 'tunnels' ? (p) => p[0] < 45 && p[1] > 57 : lane === 'mid' ? (p) => p[1] < 58 : () => true, way, approach: way.filter(p => p[0] < S.x0 || p[0] > S.x1 || p[1] < S.z0 || p[1] > S.z1), stage, seen, mates: stage.map(p => [p, way[Math.min(4, way.length - 1)]]), hid,
    from: lane === 'tunnels' ? [[stage[0], 22]] : [stage[0], lane === 'long' ? 27 : 20], far: lane === 'tunnels' ? 50 : 32, aim: lane === 'tunnels' ? [40, 42] : c, reach, kinds: ['smoke', 'flash', 'fire', 'he'], keep: { smoke: 7, flash: 6, fire: 5, he: 4 } });
}
// from outside the tunnels, over their roof, down to the B Doors: a long way off, so tried in finer steps
if (DUST2) {
  const J = jobs.find(j => j.key === 'B:tunnels');
  jobs.push({ ...J, key: 'B:far', into: J.key, from: [[[39, 91], 9]], aim: [44, 45], fine: true, door: [46.2, 44.4], gate: gate([48, 34, 72, 48], [27, 28, 46, 54]), kinds: ['smoke'], keep: { smoke: 8 } });
  // and a second one into the site, thrown by the next man through there (bot.js setupWay)
  jobs.push({ ...J, key: 'B:in', into: J.key, inside: true, spots: [], apart: [46.2, 44.4], from: [[[38, 89], 9]], aim: [37, 40], fine: true, high: true, kinds: ['smoke'], keep: { smoke: 6 } });
}
// the CTs: what stops a push before it reaches a site, thrown from the site, the CT Spawn or the roads between them
const ctSpawn = SPAWNS.CT.reduce((a, p) => [a[0] + p[0] / SPAWNS.CT.length, a[1] + p[1] / SPAWNS.CT.length], [0, 0]);
const E = Object.fromEntries(TACTICS.entries.map(e => [e.name, e]));
const push = (key, site, way, look, places, guard, spots) => {
  const pts = along(way, 2.2);
  jobs.push({ team: 'CT', key, site, lane: key, foe: pts.map((p, i) => [p, i + 1 < pts.length ? pts[i + 1] : look, 1]), rot: [], way: guard || holdsOf(site).slice(0, 8).map(h => h[0]), spots, ok: () => true, stage: [], mates: [], hid: () => true,
    from: places, aim: pts[pts.length >> 1], reach: 37, kinds: ['smoke', 'flash', 'fire', 'he'], keep: { smoke: 6, flash: 6, fire: 6, he: 5 }, choke: key });
};
const eyesOf = ([x0, z0, x1, z1]) => { const o = []; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (walk(x + 0.5, z + 0.5)) o.push(at([x + 0.5, z + 0.5], EYE)); return o; };
if (INFERNO) {
  const guard = (area) => TACTICS.holds[area].map(h => h.pos), front = TACTICS.outpost.front.map(h => h.pos);
  push('Banana', 'B', [[63, 80], [64.5, 72], [66.5, 64.5], [69, 59.5]], [78, 54], [[[76, 55], 8], [[80, 47], 7], [[78, 38], 6]], front, [E.Banana.smoke]);
  push('Top Banana', 'B', [[69, 58.5], [74, 56], [79, 53], [80, 48]], [76, 38], [[[66, 40], 9], [[74, 33], 9], [[88, 37], 9]], null, [E['Top Banana'].smoke]);
  push('Short', 'A', [[90, 93.5], [96, 96], [97, 103], [103, 106]], [112, 95], [[[114, 95], 9], [[119, 107], 9], [[118, 84], 7]], null, [E.Short.smoke]);
  push('Long', 'A', [[96, 91], [97, 83], [99, 78.5], [108, 78.5]], [118, 80], [[[118, 82], 9], [[106, 71], 7], [[112, 93], 8]], null, [E.Long.smoke]);
  push('Apartments', 'A', [[98, 115], [104, 115], [107.5, 113], [111, 112]], [112, 98], [[[112, 98], 9], [[119, 108], 10], [[118, 88], 7]], null, [E.Apartments.smoke]);
  push('Mid', 'mid', [[70, 93], [78, 93], [85, 93.5], [92, 94]], [97, 92], [[[97, 84], 9], [[97, 103], 8], [[108, 78], 8]], guard('mid').concat([[97, 93]]), [E.Mid.smoke]);
  // the Ts take Banana (bot.js midTake): its top closed against more CTs, the sandbags and the car burnt out, and a flash over both; thrown from its foot, out of their view
  const eyes = front.map(p => at(p, EYE)), hid = (p) => eyes.every(e => !clear(e, at(p, 1.3))), foe = TACTICS.outpost.front.map(h => [h.pos, h.watch[0], h.awp ? 0.6 : 1]);
  const J = { team: 'T', site: 'mid', foe, rot: [], way: along([[66.5, 65], [69, 59.5], [74, 56], [79, 52]], 2), ok: hid, stage: [], hid: () => true, seen: () => 0, from: [[[63.5, 78], 8], [[57, 85.5], 5]], reach: 40, low: true };
  jobs.push({ ...J, key: 'mid:top', lane: 'top', spots: [[80, 48]], mates: [], aim: [80, 48], fine: true, dense: true, shut: 0.65, loose: 3, door: [80, 48], gate: gate([78, 38, 82, 47], [68, 51, 84, 60]), kinds: ['smoke'], keep: { smoke: 10 }, choke: 'top' });
  jobs.push({ ...J, key: 'mid:sand', lane: 'sand', spots: [], mates: [], way: [], aim: [74, 55], kinds: ['fire'], keep: { fire: 10 }, choke: 'sand' });
  jobs.push({ ...J, key: 'mid:pop', lane: 'pop', spots: [], mates: TACTICS.midTake.wait.map(p => [p, [66, 68]]), aim: [74, 55], kinds: ['flash'], keep: { flash: 12 }, choke: 'pop' });
} else if (!DUST2) {
  const guard = (area) => TACTICS.holds[area].map(h => h.pos);
  push('A Ramp', 'A', [[103, 79], [101, 84], [95, 88], [86, 88]], [74, 95], [[[66, 90], 9], [[72, 104], 9], [[60, 107], 8]], null, [E['A Ramp'].smoke, [84, 89]]);
  push('Palace', 'A', [[108, 98], [99, 104], [91, 105], [85, 101]], [74, 101], [[[66, 90], 8], [[72, 104], 9], [[60, 107], 8]], null, [E.Palace.smoke]);
  push('Connector', 'A', [[72, 65], [67.5, 68], [67.5, 74], [67.5, 82]], [68, 92], [[[66, 90], 9], [[60, 83], 8], [[73, 88], 6]], null, [E.Connector.smoke]);
  push('Apartments', 'B', [[52, 29], [43, 28.5], [35, 29], [32.5, 31]], [32, 41], [[[26, 48], 10], [[41, 44], 9], [[34, 61], 8]], null, [E.Apartments.smoke]);
  push('Short', 'B', [[66, 56], [63, 49], [57, 43], [50, 43]], [38, 42], [[[24, 46], 10], [[40, 48], 8], [[34, 61], 8]], null, [E.Short.smoke]);
  push('Catwalk', 'mid', [[86, 58], [78, 58], [70, 57]], [64, 53], [[[61, 45], 7], [[54, 66], 7], [[55, 82], 8]], guard('mid').concat([[62, 53]]), [E.Catwalk.smoke]);
  push('Top Mid', 'mid', [[94, 62], [87, 65], [78, 65], [70, 65]], [56, 64], [[[53, 70], 8], [[60, 83], 9], [[67, 78], 6]], guard('mid'), [E['Top Mid'].smoke, [77, 65]]);
  // the Ts take Mid: the Window and Connector shut from T Spawn or Top Mid, thrown out of their view (bot.js setupWay, midTake)
  const WIN = [52, 61, 56, 67], CONN = [65, 69, 70, 78], ct = eyesOf(WIN).concat(eyesOf(CONN)), hid = (p) => ct.every(e => !clear(e, at(p, EYE)));
  for (const [key, from, door] of [['window', WIN, [56.5, 63.5]], ['con', CONN, [67.5, 68.5]]])
    jobs.push({ team: 'T', key: 'mid:' + key, site: 'mid', lane: key, foe: [[door, [90, 62], 1]], rot: [], way: along([[92, 60], [84, 64], [72, 64], [62, 64]], 2), spots: [door], ok: hid, stage: [], mates: [], hid: () => true, seen: () => 0,
      from: [[[113, 50], 9], [[103, 50], 7], [[96, 50], 8], [[93, 58], 8]], aim: door, reach: 58, fine: true, low: true, dense: key === 'window', shut: key === 'window' ? 0.75 : 0, loose: key === 'window' ? 3 : 0, door, gate: gate(from, [60, 56, 94, 68]), kinds: ['smoke'], keep: { smoke: 10 }, choke: key });
}
if (DUST2) {
push('Long Doors', 'A', [E['Long Doors'].pt, [103, 77], [111.8, 79.3]], [118.8, 62], [[ctSpawn, 11], [[108, 50], 9], [[112, 31], 9]], TACTICS.ctPlan.long.holds.concat(TACTICS.ctPlan.long.fall).map(h => h.pos), [E['Long Doors'].smoke, [111.8, 79.3]]);
push('A Ramp', 'A', [[118.8, 66], [120.3, 58], [120.3, 46.3]], [110, 30], [[ctSpawn, 11], [[106, 30], 9]], null, [[118.8, 60.3]]);
push('B Tunnel', 'B', [[33.8, 67.3], [32.8, 62], E['B Tunnel'].pt], [35, 33], [[[56, 42], 11], [[36, 33], 10], [[66, 42], 8]], null, [E['B Tunnel'].smoke, E['Upper Tunnels'].smoke]);
push('Short', 'A', [[76.3, 70], [79.8, 62.3], [91.8, 60]], [92, 50], [[ctSpawn, 11], [[106, 28], 9]], null, [E.Short.smoke, E.Catwalk.smoke]);
push('Mid Doors', 'mid', [[72.3, 84.8], [71.3, 72], E['Mid Doors'].pt], [70, 50], [[ctSpawn, 11], [[62, 40], 10]], [[66.3, 39.8], [70.3, 55.8], [62, 42], [58, 42]], [E['Mid Doors'].smoke]);
// the Ts' opening: Mid Doors closed from the T side, so nobody is picked on the way over Top Mid
{
  const foe = [...TACTICS.holds.mid.map(h => [h.pos, h.watch[0], 1]), ...TACTICS.peeks.filter(p => p.area === 'mid').map(p => [p.pos, p.watch[0], 1])];
  jobs.push({ team: 'T', key: 'mid:open', site: 'mid', lane: 'open', foe, rot: [], way: along([[70, 96], [71.5, 86], [71.3, 74]], 2), spots: [E['Mid Doors'].smoke], ok: () => true, stage: [], mates: [], hid: () => true, seen: () => 0,
    from: [[[74, 114], 14], [[78, 90], 10], [[69, 100], 8]], aim: [70.5, 60], reach: 58, fine: true, low: true, door: [70.5, 60], gate: gate([56, 34, 73, 58], [58, 61, 84, 98]), kinds: ['smoke'], keep: { smoke: 10 }, choke: 'open' });
}
// the Ts through the Mid Doors to the CT side: the CT Tunnel on the right shut off, a flash over the corridor behind the doors; thrown from Mid, waiting beside the gap out of sight
{
  const ct = []; for (let z = 34; z < 57; z++) for (let x = 54; x < 97; x++) if (walk(x + 0.5, z + 0.5)) ct.push(at([x + 0.5, z + 0.5], EYE));
  const c = [70, 58.7], hid = (p) => ct.every(e => !clear(e, at(p, EYE)) && !clear(e, at(p, 1))), all = [], stage = [];
  for (let z = 59.5; z < 72; z += 0.5) for (let x = 66.5; x < 76; x += 0.5) {
    const p = [x, z]; if (!walk(x, z) || !walk(x + 0.45, z) || !walk(x - 0.45, z) || !walk(x, z + 0.45) || !walk(x, z - 0.45) || !hid(p)) continue;
    const w = pathOf(p, [70, 55]), l = w ? lenOf(w) : 99; if (l < 20) all.push([l, p]);
  }
  for (const [, p] of all.sort((a, b) => a[0] - b[0])) if (stage.length < 5 && stage.every(q => D2(p, q) > 1.3)) stage.push(p);
  const look = [69.5, 52];
  jobs.push({ team: 'T', key: 'mid:doors', site: 'mid', lane: 'doors', foe: [[[86, 44], look, 1], [[90, 42.5], look, 1], [[90, 38], look, 0.7], [[80, 44.5], look, 1], [[95, 44], look, 0.7], [[60, 42], look, 0.8], [[52, 44], look, 0.6], [[66, 43.5], look, 0.6]], rot: [],
    way: [[69.5, 56], [69.5, 53], [69.5, 50], [68, 47], [63, 45.5]], spots: [[77.5, 45]], ok: (p) => p[1] > 59.3 && p[0] > 66.5 && p[0] < 72.8, stage: [], gather: stage, mates: stage.map(p => [p, [70, 56]]), hid: () => true, seen: () => 0,
    from: [[[70, 66], 8]], aim: [73, 48], reach: 30, zone: [73.5, 40.5, 82, 49], kinds: ['smoke', 'flash'], keep: { smoke: 8, flash: 8 } });
}
}

// the retake (team R): thrown from cover beside the place where the CTs gather, onto the common post-plant spots
{
  const { rtWay, RETAKE_ENTRIES } = B.BOT_DEBUG;
  for (const site of ['A', 'B']) for (const N of RETAKE_ENTRIES[site]) {
    const S = SITES[site], list = TACTICS.postPlantT[site].filter(s => s.role !== 'time'), pts = [];
    let way = null, best = -1;
    for (let z = S.z0 + 1; z < S.z1; z += 3) for (let x = S.x0 + 1; x < S.x1; x += 3) {
      if (!walk(x + 0.5, z + 0.5)) continue;
      const bomb = { x: x + 0.5, y: heightAt(x + 0.5, z + 0.5), z: z + 0.5, site };
      const W = rtWay({ pos: { x: ctSpawn[0], y: heightAt(...ctSpawn), z: ctSpawn[1] } }, N.via, bomb, list);
      if (!W) continue;
      let o = pts.find(q => D2(q.p, W.pt) < 4); if (!o) pts.push(o = { p: W.pt, n: 0, b: [bomb.x, bomb.z] });
      o.n++;
      if (o.n > best) { best = o.n; const w = pathOf(o.p, o.b); if (w) way = along(w, 1.5); }
    }
    const sum = pts.reduce((a, o) => a + o.n, 0), at0 = pts.filter(o => o.n > sum * 0.12).map(o => o.p);
    if (!at0.length || !way) continue;
    const near = list.filter(s => D2(s.pos, way[way.length - 1]) < 40), foe = near.map(s => [s.pos, way[Math.min(4, way.length - 1)], s.role === 'far' ? 0.6 : 1]);
    const eyes = near.map(s => at(s.pos, s.crouch ? 1.2 : 1.6)), hid = (p) => eyes.every(e => !clear(e, at(p, EYE)) && !clear(e, at(p, 1)));
    jobs.push({ team: 'R', key: site + ':' + N.name, site, lane: N.name, foe, rot: [], way, spots: [], stage: [], mates: at0.map(p => [p, way[Math.min(6, way.length - 1)]]), hid,
      ok: (p) => hid(p) && at0.some(q => { const w = pathOf(p, q); return w && lenOf(w) < 15; }), from: at0.map(p => [p, 11]), aim: way[way.length - 1], reach: 46, kinds: ['smoke', 'flash', 'fire', 'he'], keep: { smoke: 10, flash: 8, fire: 10, he: 8 } });
  }
}

// ---- what a throw does. One flight gives all four: where it is at the fuse (flash, HE), its first floor hit (fire), where it lies (smoke)
const DT = 1 / 60, fz = (id) => Math.ceil(WEAPONS[id].fuse / DT - 1e-6);
const FUSE = { flash: fz('flashbang'), he: fz('hegrenade'), fire: fz('molotov') };
function flight(x, y, z, yaw, pitch, str, want) {
  const f = P.dirFromAngles(yaw, pitch), v = throwVelocity(yaw, pitch, str, { x: 0, y: 0, z: 0 }), out = {};
  const wall = raycast(x, y, z, f[0], f[1], f[2], 0.6); if (wall) return out;   // (never with the hand in a wall)
  const n = { x: x + f[0] * 0.45, y: y + f[1] * 0.45 - 0.05, z: z + f[2] * 0.45, vx: v[0], vy: v[1], vz: v[2], rest: false };
  for (let k = 1; k <= 360 && !(n.rest && k > FUSE.flash); k++) {
    const h = P.stepNade(n, DT);
    if (h && h.ny > 0.7 && !out.fire && k <= FUSE.fire) out.fire = [n.x, n.y, n.z, k * DT];
    if (k === FUSE.flash) out.flash = [n.x, n.y, n.z, k * DT];
    if (k === FUSE.he) out.he = [n.x, n.y, n.z, k * DT];
    if (n.rest && !out.smoke) out.smoke = [n.x, n.y, n.z, Math.max(k * DT, WEAPONS.smokegrenade.fuse)];
    if (k === 360 && !out.smoke) out.smoke = [n.x, n.y, n.z, 6];   // (sim.js: it pops after 6 s, lying still or not)
    if (!want.smoke && k >= FUSE.fire) break;
  }
  return out;
}
const blind = (p, look, g) => {
  const e = at(p, EYE), dx = g[0] - e[0], dy = g[1] - e[1], dz = g[2] - e[2], d = Math.hypot(dx, dy, dz);
  if (d > 45 || (d > 0.3 && raycast(e[0], e[1], e[2], dx / d, dy / d, dz / d, d - 0.1))) return 0;
  const f = P.dirFromAngles(facing(p, look), 0), dot = (f[0] * dx + f[1] * dy + f[2] * dz) / d;
  return 4.8 * (dot > 0.55 ? 1 : dot > -0.3 ? 0.45 : 0.12) * Math.max(0.25, Math.min(1, 1 - (d - 4) / 40));
};
function scorer(J) {
  const cache = new Map(), lines = [];
  for (const [s, l, w] of J.foe.concat(J.rot)) for (const q of J.way) { const a = at(s, EYE), b = at(q, 1.3); if (D2(s, q) > 3 && clear(a, b)) lines.push([a, b, w]); }
  const total = lines.reduce((a, l) => a + l[2], 0) || 1, sumW = J.foe.reduce((a, f) => a + f[2], 0);
  const cuts = (g) => { const s = { x: g[0], y: g[1] - NADE.radius, z: g[2], born: -99 }; return lines.map(l => P.smokeSegBlocks(l[0], l[1], s) ? l[2] : 0); };
  const shut = (g) => { const s = { x: g[0], y: g[1] - NADE.radius, z: g[2], born: -99 }; let n = 0; for (const l of J.gate) if (P.smokeSegBlocks(l[0], l[1], s)) n++; return n / J.gate.length * (J.door && D2([g[0], g[2]], J.door) > 3.6 ? 0.5 : 1); };   // (and it stands in the doorway, not somewhere behind it)
  const S = {
    smoke(g) {
      if (!landed(g)) return 0;
      if (J.zone && !(g[0] > J.zone[0] && g[2] > J.zone[1] && g[0] < J.zone[2] && g[2] < J.zone[3])) return 0;
      if (J.gate) return shut(g);
      if (J.apart && D2([g[0], g[2]], J.apart) < 5) return 0;
      if (J.approach && J.approach.some(q => Math.hypot(q[0] - g[0], q[1] - g[2]) < 3) || J.stage.some(q => D2(q, [g[0], g[2]]) < 3.7)) return 0;   // (not onto our own way to the site, nor on those who wait for it)
      const c = cuts(g), sc = c.reduce((a, v) => a + v, 0) / total;
      const own = J.team === 'T' ? J.way.filter((q, i) => i < 5 && Math.hypot(q[0] - g[0], q[1] - g[2]) < 3.4).length : 0;   // (not onto our own first steps)
      const sp = Math.max(0, ...(J.spots || []).map(p => Math.abs(heightAt(...p) - g[1]) < 1.6 ? 0.45 * Math.min(1, 1.5 - Math.hypot(p[0] - g[0], p[1] - g[2]) / 2.4) : 0));   // (a way in closed)
      return Math.max(sc, sp) - own * 0.06;
    },
    flash(g) {
      if (J.mates.some(m => blind(m[0], m[1], g) > 0.7)) return 0;
      let s = 0; for (const f of J.foe) { const d = blind(f[0], f[1], g); if (d > 1.1) s += f[2] * Math.min(1, d / 3); }
      return s / sumW;
    },
    fire(g) {
      if (!landed(g)) return 0;
      let s = 0; for (const f of J.foe) if (Math.hypot(f[0][0] - g[0], f[0][1] - g[2]) < NADE.fireRadius - 0.6 && Math.abs(heightAt(...f[0]) - g[1]) < 0.8 && clear([g[0], g[1] + 0.5, g[2]], at(f[0], 0.6))) s += f[2];
      if (J.team === 'T' && J.way.some((q, i) => i < 8 && Math.hypot(q[0] - g[0], q[1] - g[2]) < NADE.fireRadius + 0.5)) return 0;   // (not on our way in)
      return s / sumW * 3;
    },
    he(g) {
      let s = 0; for (const f of J.foe) { const d = Math.hypot(f[0][0] - g[0], heightAt(...f[0]) + 1 - g[1], f[0][1] - g[2]); if (d < 6 && clear([g[0], g[1] + 0.15, g[2]], at(f[0], 1))) s += f[2] * Math.pow(1 - d / WEAPONS.hegrenade.radius, 1.5); }
      return s / sumW * 3;
    },
  };
  const landed = (g) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (walk(g[0] + dx, g[2] + dz) && Math.abs(g[1] - heightAt(g[0] + dx, g[2] + dz)) < 0.9) return true; return false; };
  return { cuts, total, score(kind, g) { const k = kind + Math.round(g[0] * 2) + ',' + Math.round(g[1] * 2) + ',' + Math.round(g[2] * 2); let v = cache.get(k); if (v === undefined) cache.set(k, v = S[kind](g)); return v; }, raw: (kind, g) => S[kind](g) };
}
const MIN = { T: { smoke: 0.28, flash: 0.22, fire: 0.3, he: 0.2 }, CT: { smoke: 0.08, flash: 0.3, fire: 0.25, he: 0.3 }, R: { smoke: 0.12, flash: 0.2, fire: 0.15, he: 0.15 } };
// (throwing cells have next to no view of the site; Short has no covered ones near enough for its molotov)
function cellsOf(J) {
  const zones = Array.isArray(J.from[0][0]) ? J.from : [J.from], out = [], step = J.dense ? 1 : J.low ? 1.5 : J.high ? 1.25 : J.fine ? 0.75 : J.team === 'T' ? 1.25 : 1.75;
  for (const [c, r] of zones) for (let z = c[1] - r; z <= c[1] + r; z += step) for (let x = c[0] - r; x <= c[0] + r; x += step) {
    const p = [Math.round(x * 4) / 4, Math.round(z * 4) / 4];
    if (D2(p, c) > r || D2(p, J.aim) < 7 || D2(p, J.aim) > J.reach + 6 || !walk(...p) || !walk(p[0] + 0.4, p[1]) || !walk(p[0] - 0.4, p[1]) || !walk(p[0], p[1] + 0.4) || !walk(p[0], p[1] - 0.4)) continue;
    if (!J.ok(p)) continue;
    if (J.stage.length) { const max = J.lane === 'short' ? (INFERNO ? 25 : 70) : INFERNO ? 12 : J.lane === 'mid' || J.lane === 'connector' || J.lane === 'catwalk' ? 25 : 4; if (J.seen(p, max) > max) continue; const w = pathOf(p, J.stage[0]); if (!w || lenOf(w) > J.far) continue; }
    if (!out.some(q => D2(p, q) < 1.2)) out.push(p);
  }
  return out;
}
function search(J, cells) {
  const Q = scorer(J), res = [], want = { smoke: true };
  for (const c of cells) {
    const y = heightAt(...c) + EYE, yaw0 = facing(c, J.aim), best = {};
    for (const str of J.fine ? [1] : [1, 0.62, 0.3]) for (let py = J.high ? 0 : J.fine && !J.low ? 0.6 : -0.1; py < (J.fine && !J.low ? 1.1 : 1.36); py += J.dense ? 0.0125 : J.fine ? 0.025 : 0.075) for (let dy = J.fine ? -0.2 : -0.96; dy <= (J.fine ? 0.2 : 0.97); dy += J.dense ? 0.015 : J.low || J.high ? 0.02 : J.fine ? 0.01 : 0.06) {
      const o = flight(c[0], y, c[1], yaw0 + dy, py, str, want);
      for (const k of J.kinds) if (o[k]) { const s = Q.score(k, o[k]); if (s > (J.gate ? J.shut || SHUT : MIN[J.team][k])) (best[k] ||= []).push([s, yaw0 + dy, py, str, o[k]]); }
    }
    for (const k in best) {
      let n = 0; const got = [];
      for (const b of best[k].sort((a, b) => b[0] - a[0]).slice(0, 60)) {
        if (n >= 3) break;
        if (got.some(g => Math.hypot(g[0] - b[4][0], g[2] - b[4][2]) < 2.5)) continue;
        // still good a little off the cell and the aim?
        let worst = Infinity, bad = 0;
        for (const [ox, oz, oy, op] of [[0.15, 0, 0, 0], [-0.15, 0, 0, 0], [0, 0.15, 0, 0], [0, -0.15, 0, 0], [0, 0, 0.012, 0], [0, 0, -0.012, 0], [0, 0, 0, 0.012], [0, 0, 0, -0.012]]) {
          const o = flight(c[0] + ox, y, c[1] + oz, b[1] + oy, b[2] + op, b[3], want)[k], s = o && Math.hypot(o[0] - b[4][0], o[1] - b[4][1], o[2] - b[4][2]) < (k === 'smoke' ? 2 : 1.6) ? Q.raw(k, o) : 0;
          if (s < (J.gate ? (J.shut || SHUT) - 0.02 : b[0] * 0.55)) bad++; else worst = Math.min(worst, s);
          if (bad > (J.loose || (k === 'smoke' ? 0 : 1))) break;
        }
        if (bad > (J.loose || (k === 'smoke' ? 0 : 1))) continue;
        n++; got.push(b[4]);
        res.push({ kind: k, s: (b[0] + worst) / 2 - bad * 0.04, from: c, yaw: P.wrapAngle(b[1]), pitch: b[2], str: b[3], end: b[4], walk: J.stage.length ? lenOf(pathOf(c, J.stage[0])) : 0 });
      }
    }
  }
  return res;
}
// the best few per kind, each doing something the others do not (or the same from elsewhere)
function choose(J, list) {
  const Q = scorer(J), out = [];
  for (const kind of J.kinds) {
    const L = list.filter(l => l.kind === kind), got = [];
    if (kind === 'smoke') for (const l of L) l.c = Q.cuts(l.end);
    while (got.length < J.keep[kind] && L.length) {
      let bi = -1, bs = 0.02;
      L.forEach((l, i) => {
        let s = l.s - (l.walk || 0) * 0.002;
        for (const g of got) { const same = Math.hypot(g.end[0] - l.end[0], g.end[2] - l.end[2]) < 4, close = D2(g.from, l.from) < 3; s *= same ? (close ? 0 : 0.55) : close ? 0.8 : 1; }
        if (s > bs) { bs = s; bi = i; }
      });
      if (bi < 0) break;
      got.push(L.splice(bi, 1)[0]);
    }
    out.push(...got);
  }
  return out;
}
if (process.argv[2] === 'stages') { for (const J of jobs) if (J.stage.length) { const c = [], z = J.stage[0]; for (let r = 0; r < 21; r += 3) { let a = 0, b = 0, d = 0; for (let k = 0; k < 40; k++) { const p = [z[0] + Math.cos(k) * r, z[1] + Math.sin(k) * r]; if (walk(...p)) { a++; if (J.seen(p) === 0) b++; if (J.seen(p) <= 1) d++; } } c.push([r, a, b, d].join('/')); } console.log(J.key, 'foes', J.foe.length, 'stage', JSON.stringify(J.stage), 'way', J.way.length, 'm', JSON.stringify(J.way.slice(0, 3).map(p => p.map(v => +v.toFixed(1)))), 'cells', cellsOf(J).length, 'r/walk/hidden/<=1', c.join(' ')); } process.exit(0); }
// (try one job without writing the file: node tools/gen-setups.mjs only B:far)
const only = isMainThread ? process.argv[2] === 'only' && process.argv[3] : workerData.only;
if (isMainThread && process.argv[2] === 'only' && !jobs.some(j => j.key === only)) { console.log('no such job; one of:', jobs.map(j => j.key).join(', ')); process.exit(1); }
if (only) jobs.splice(0, jobs.length, ...jobs.filter(j => j.key === only).map(j => ({ ...j, into: null })));
if (!isMainThread) {
  const { part, parts } = workerData, res = jobs.map(J => search(J, cellsOf(J).filter((_, i) => i % parts === part)));
  parentPort.postMessage(res); process.exit(0);
} else {
  const t0 = Date.now(), parts = 5; console.log('cells', jobs.map(J => J.key + ' ' + cellsOf(J).length).join(', '));
  const all = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, parts, only } }); w.on('message', ok); w.on('error', no); })));
  const r = (v, n = 2) => +v.toFixed(n), out = {};
  const rows = (got) => got.map(l => ({ k: l.kind, from: l.from, yaw: r(l.yaw, 4), pitch: r(l.pitch, 4), str: l.str, end: l.end.slice(0, 3).map(v => r(v)), air: r(l.end[3]), s: r(l.s), ...(l.far || l.walk > 24 ? { far: 1 } : null), ...(l.door ? { door: 1 } : null), ...(l.inside ? { in: 1 } : null) }));
  jobs.forEach((J, j) => {
    const list = all.flatMap(a => a[j]), got = choose(J, list); if (J.into) for (const l of got) { l.far = true; if (J.inside) l.inside = true; } if (J.gate) for (const l of got) l.door = true;
    if (J.into) { out[J.team][J.into].list.push(...rows(got)); console.log(J.team, J.key, 'found', list.length, 'kept', got.length); return; }
    (out[J.team] ||= {})[J.key] = { site: J.site, ...(J.gather ? { stage: J.gather } : null), ...(J.stage.length ? { stage: J.stage.map(p => p.map(v => r(v))), first: J.way[2].map(v => r(v)) } : null), list: rows(got) };
    console.log(J.team, J.key.padEnd(12), 'found', list.length, 'kept', J.kinds.map(k => k + ' ' + got.filter(g => g.kind === k).length + ' (best ' + r(Math.max(0, ...got.filter(g => g.kind === k).map(g => g.s))) + ')').join(', '));
  });
  if (only) { for (const t of Object.values(out)) for (const o of Object.values(t)) if (o.stage) console.log('stage', JSON.stringify(o.stage)); for (const t of Object.values(out)) for (const o of Object.values(t)) for (const l of o.list) console.log(JSON.stringify(l)); process.exit(0); }
  const txt = JSON.stringify(out, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, ' ') + ']').replace(/\{\s+"k"([^}]*?)\s+\}/g, (m, a) => '{ "k"' + a.replace(/\s+/g, ' ') + ' }');
  fs.writeFileSync(fileURLToPath(new URL('../public/shared/setups' + (DUST2 ? '' : '-' + MAP_ID) + '.js', import.meta.url)), `// GENERATED by tools/gen-setups.mjs - do not edit by hand. Grenade lineups the bots know by heart (map coordinates): where to stand,\n// the aim and strength, where it pops (end) and after how long (air); T: per site and way in, with the hidden cells the group waits on (stage); CT: per way they block; R: the retake, per site and way in.\nexport const SETUPS = ${txt};\n`);
  console.log('seconds', ((Date.now() - t0) / 1000) | 0);
}
