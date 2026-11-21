// LAN snapshot delta codec (server.js encodes, net.js decodes; offline play never uses it).
// A key frame is the plain sim.snapshot() object ({ t: 'snap', ... }). A delta ({ t: 'sd' }) carries only what changed
// since the previous snapshot sent on the same connection: changed top-level fields, `pl` = per player only the changed
// fields (+ id; a new player in full), `ids` = the player order when it changed (a missing id = player gone).
// WebSocket runs over TCP (in order, no loss), so "the previous snapshot sent" is always the one the client decoded last.

// structural equality for snapshot values (numbers, strings, booleans, null, small arrays / objects)
export function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  let n = 0;
  for (const k in a) { if (!same(a[k], b[k])) return false; n++; }
  for (const k in b) n--;
  return n === 0;
}

export function diffSnap(prev, cur) {
  const d = { t: 'sd' };
  for (const k in cur) if (k !== 't' && k !== 'players' && !same(prev[k], cur[k])) d[k] = cur[k];
  const old = new Map();
  for (const p of prev.players) old.set(p.id, p);
  const pl = [];
  for (const p of cur.players) {
    const q = old.get(p.id);
    if (!q) { pl.push(p); continue; }
    let o = null;
    for (const k in p) if (!same(q[k], p[k])) (o ||= { id: p.id })[k] = p[k];
    if (o) pl.push(o);
  }
  if (pl.length) d.pl = pl;
  const a = prev.players, b = cur.players;
  if (a.length !== b.length || b.some((p, i) => a[i].id !== p.id)) d.ids = b.map(p => p.id);
  return d;
}

// base = the last decoded snapshot; returns a new full snapshot object (fresh player objects, base is not modified)
export function applyDelta(base, d) {
  const s = { ...base, t: 'snap' };
  for (const k in d) if (k !== 't' && k !== 'pl' && k !== 'ids') s[k] = d[k];
  const by = new Map();
  for (const p of base.players) by.set(p.id, p);
  if (Array.isArray(d.pl)) for (const p of d.pl) { if (p && p.id != null) by.set(p.id, { ...by.get(p.id), ...p }); }
  const ids = Array.isArray(d.ids) ? d.ids : base.players.map(p => p.id);
  s.players = [];
  for (const id of ids) { const p = by.get(id); if (p) s.players.push({ ...p }); }
  return s;
}
