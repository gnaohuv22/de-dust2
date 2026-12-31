// Regenerates public/shared/lineups.js: the grenade lineup cells the bots walk to (TACTICS.entries smokeFrom / fireFrom,
// TACTICS.earlyUtil[site].from, TACTICS.plantUtil[site][i].smokeFrom / fireFrom), in map coordinates, checked with the real
// grenade physics and the consumer's own acceptance test:
//   entries   -> planThrow (smoke within 4 m, fire 2.5 m, landing on the floor in sight of the target: landUseful)
//   earlyUtil -> strictThrow (within 1.5 m), BOTH the smoke and the molotov from the same cell
//   plantUtil -> planThrow + the landing within 1.5 m (bot.js exactSol)
// A cell is kept only if the throw also works from 0.25 m off it in at least 3 of the 4 directions (bots stop near, not on,
// the cell). Old cells that still pass are kept; new ones are searched for around the old ones (and in the entry's `from`
// rects), spaced >= 1.7 m apart.  Run after any map / grenade-physics change:  node tools/gen-lineups.mjs
import fs from 'fs';
import { fileURLToPath } from 'url';
const root = new URL('../public/shared/', import.meta.url).href;
globalThis.__NO_LINEUPS = true;   // (map.js: generate from the reference data, not from the previous output)
const { DUST2, MAP_ID } = await import(root + 'map-id.js');   // (MAP=mirage in the environment: the other map, written to lineups-mirage.js)
const M = await import(root + 'map.js');
const B = await import(root + 'bot.js');
const { eyeHeight } = await import(root + 'physics.js');
const { WEAPONS } = await import(root + 'weapons.js');
const { LEGACY_GROW: K } = await import(root + 'map-mesh.js');   // (search distances are map distances)
const { TACTICS, heightAt, WALK, SIZE } = M;
const walk = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE && WALK[Math.floor(z) * SIZE + Math.floor(x)] === 1;
const tgt = (pt) => ({ x: pt[0], y: heightAt(pt[0], pt[1]), z: pt[1] });

const exact = (id, x, ey, z, T) => {
  const s = B.planThrow(id, x, ey, z, T); if (!s) return false;
  const W = WEAPONS[id], n = B.simulateThrow(x, ey, z, s.yaw, s.pitch, W.nade === 'smoke' ? 5 : W.fuse, W.nade === 'fire', s.str);
  return Math.hypot(n.x - T.x, n.z - T.z) < 1.5;
};
const TESTS = {
  plan: (id, x, ey, z, T) => !!B.planThrow(id, x, ey, z, T),
  strict: (id, x, ey, z, T) => !!B.strictThrow(id, x, ey, z, T),
  exact,
};
const OFF = [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]];
// works from the cell and from >= 3 of the 4 offsets; jobs = [[id, target, test]] all must pass
function robust(c, jobs) {
  const at = (x, z) => jobs.every(([id, T, test]) => walk(x, z) && TESTS[test](id, x, heightAt(x, z) + eyeHeight(false), z, T));
  if (!at(c[0], c[1])) return false;
  let n = 0; for (const [dx, dz] of OFF) if (at(c[0] + dx, c[1] + dz)) n++;
  return n >= 3;
}
function search(old, rects, jobs, opt = {}) {
  const r = search1(old, rects, jobs, opt, 3 * K);
  return r.cells.length >= 6 || opt.add === false ? r : search1(old, rects, jobs, opt, 7 * K);   // (few cells: look further around)
}
function search1(old, rects, jobs, { add = true, max = 16, minD = 6, maxD = 30 * K } = {}, pad) {
  const T0 = jobs[0][1];
  const keep = old.filter(c => robust(c, jobs));
  const out = keep.slice();
  if (add) {
    const cand = [];
    const boxes = rects.map(x => x.slice());
    if (old.length) { const xs = old.map(c => c[0]), zs = old.map(c => c[1]); boxes.push([Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad]); }
    const seen = new Set();
    for (const r of boxes) for (let z = Math.floor(r[1]); z < r[3]; z++) for (let x = Math.floor(r[0]); x < r[2]; x++) {
      const c = [x + 0.5, z + 0.5], k = c.join(); if (seen.has(k)) continue; seen.add(k);
      const d = Math.hypot(c[0] - T0.x, c[1] - T0.z);
      if (d < minD || d > maxD || !walk(c[0], c[1])) continue;
      cand.push(c);
    }
    // nearest to the old cells first (they were placed where the bots come from)
    const ref = old.length ? old : [[T0.x, T0.z]];
    cand.sort((a, b) => Math.min(...ref.map(o => Math.hypot(a[0] - o[0], a[1] - o[1]))) - Math.min(...ref.map(o => Math.hypot(b[0] - o[0], b[1] - o[1]))));
    for (const c of cand) {
      if (out.length >= max) break;
      if (out.some(o => Math.hypot(o[0] - c[0], o[1] - c[1]) < 1.2 * K)) continue;
      if (robust(c, jobs)) out.push(c);
    }
  }
  return { cells: out, kept: keep.length, old: old.length };
}

const res = { entries: {}, earlyUtil: {}, plantUtil: {} }, log = [];
const note = (name, r) => log.push(`${name.padEnd(28)} old ${r.kept}/${r.old} valid -> ${r.cells.length}`);
for (const e of TACTICS.entries) {
  const o = {};
  if (e.smoke) { const r = search(e.smokeFrom || [], (e.from || []).map(x => x.slice()), [['smokegrenade', tgt(e.smoke), 'plan']]); o.smokeFrom = r.cells; note(e.name + ' smoke', r); }
  if (e.fire) { const r = search(e.fireFrom || [], (e.from || []).map(x => x.slice()), [['incgrenade', tgt(e.fire), 'plan']]); o.fireFrom = r.cells; note(e.name + ' fire', r); }
  res.entries[e.name] = o;
}
for (const [site, D] of Object.entries(TACTICS.earlyUtil)) {
  // (site A: the cells are hand-placed off the Pit and near the Long Doors hold: keep the valid ones, add none)
  const r = search(D.from, D.rects || [], [['smokegrenade', tgt(D.smoke), 'strict'], ['incgrenade', tgt(D.fire), 'strict']], { add: !DUST2 || site !== 'A', max: 18, minD: 4 });
  res.earlyUtil[site] = { from: r.cells }; note('early ' + site, r);
}
for (const [site, U] of Object.entries(TACTICS.plantUtil)) {
  res.plantUtil[site] = U.map(u => {
    const o = {};
    if (u.smoke && u.smokeFrom) { const r = search(u.smokeFrom, u.rects || [], [['smokegrenade', tgt(u.smoke), 'exact']], { minD: 4 }); o.smokeFrom = r.cells; note(`plant ${site} ${u.lane} smoke`, r); }
    if (u.fire && u.fireFrom) { const r = search(u.fireFrom, u.rects || [], [['molotov', tgt(u.fire), 'exact']], { minD: 4 }); o.fireFrom = r.cells; note(`plant ${site} ${u.lane} fire`, r); }
    return o;
  });
}
// T exec smoke (bot.js execSmokeWalk): per site, per SPOTS[site].watchT angle, cells 17-43 m from the site centre (where the
// exec smoke is decided) that land the smoke on it; a bot with no throw from where it stands walks <= 12 m to the nearest
res.execSmoke = {};
for (const site of ['A', 'B']) {
  const S = M.SITES[site], cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2;
  res.execSmoke[site] = M.SPOTS[site].watchT.map((w, i) => {
    const T = tgt([w[0] + 0.5, w[1] + 0.5]), out = [];
    for (let z = Math.floor(cz - 30 * K); z < cz + 30 * K; z++) for (let x = Math.floor(cx - 30 * K); x < cx + 30 * K; x++) {
      const c = [x + 0.5, z + 0.5], d = Math.hypot(c[0] - cx, c[1] - cz);
      if (d <= 12 * K || d >= 30 * K || !walk(c[0], c[1]) || Math.hypot(c[0] - T.x, c[1] - T.z) < 6) continue;
      if (out.some(o => Math.hypot(o[0] - c[0], o[1] - c[1]) < 1.5 * K)) continue;
      if (robust(c, [['smokegrenade', T, 'plan']])) out.push(c);
    }
    log.push(`exec ${site} smoke ${i} (${w})`.padEnd(28) + ` -> ${out.length}`);
    return out;
  });
}
console.log(log.join('\n'));
const r2 = (v) => Math.round(v * 100) / 100;
const fmt = (o) => JSON.stringify(o, (k, v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? '@' + r2(v[0]) + ',' + r2(v[1]) : v, 1)
  .replace(/"@([-\d.]+),([-\d.]+)"/g, '[$1, $2]').replace(/\[\s+\[/g, '[[').replace(/\],\s+\[/g, '], [').replace(/\]\s+\]/g, ']]');
const file = fileURLToPath(new URL('../public/shared/lineups' + (DUST2 ? '' : '-' + MAP_ID) + '.js', import.meta.url));
fs.writeFileSync(file, `// GENERATED by tools/gen-lineups.mjs - do not edit by hand. Grenade lineup cells in map coordinates (applied over the
// translated TACTICS in map.js), each checked with the real grenade physics and robust to 0.25 m off the cell.
export const LINEUPS = ${fmt(res)};\n`);
console.log('wrote', file);
