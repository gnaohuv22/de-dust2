// LAN server: serves the game (static files) and runs the authoritative simulation.
// Zero dependencies – includes a minimal WebSocket implementation (RFC 6455).
//   node server.js [--port 5858] [--quota 5] [--difficulty beginner|easy|normal|hard|expert|ultra] [--rounds 16] [--priority normal] [--stats]
//                  [--maxrewind 200] [--lagcomp-debug] [--map dust2|mirage]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Sim, LagComp } from './public/shared/sim.js';
import { diffSnap } from './public/shared/netcodec.js';
import { MAP_ID, MAPS } from './public/shared/map-id.js';

if (MAPS[MAP_ID].trial) { console.error(`${MAPS[MAP_ID].name} is on trial: only offline, from the menu of the game.`); process.exit(1); }
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, 'public');
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(s => s.trim().split(/\s+/)));
const PORT = +(args.port || process.env.PORT || 5858);
// lag compensation: how far back (ms) a human's shot may be judged against where it saw the others (0 = off);
// --lagcomp-debug prints the rewound vs current hitbox of every compensated hit (and sends it as a 'lagcomp' event)
const MAX_REWIND = args.maxrewind !== undefined && isFinite(+args.maxrewind) ? Math.max(0, Math.min(1000, +args.maxrewind)) : 200;
const LAG_DEBUG = 'lagcomp-debug' in args;
const newSim = (opts) => { const s = new Sim(opts); s.lagComp = new LagComp({ maxRewind: MAX_REWIND, debug: LAG_DEBUG }); return s; };
const SIM_OPTS = {
  quota: args.quota !== undefined ? +args.quota : 5,
  difficulty: args.difficulty || 'normal',
  maxRounds: +(args.rounds || 16),
  mode: args.mode === 'dm' || args.mode === 'deathmatch' ? 'dm' : 'classic',   // --mode dm: Deathmatch, free-for-all
  dmTime: 60 * (+args.dmtime || 10),                                            // --dmtime <minutes> (Deathmatch length)
};

// The host usually plays on the same PC: a browser rendering the game (or anything else busy) would otherwise take
// the CPU from the simulation and every client sees late, bursty snapshots. The server needs little CPU, so it asks
// for a higher scheduling priority (no admin rights needed on Windows; silently ignored where not allowed).
if (args.priority !== 'normal') {
  for (const p of ['PRIORITY_HIGH', 'PRIORITY_ABOVE_NORMAL']) { try { os.setPriority(0, os.constants.priority[p]); break; } catch { /* not permitted */ } }
}

// --stats (or NET_STATS=1): print one JSON line of loop / tick / traffic statistics every 5 s (off by default)
const STATS = 'stats' in args || process.env.NET_STATS === '1';
const st = { wake: [], work: [], step: [], late: [], bytes: 0, frames: 0, skipped: 0, dropped: 0, t0: performance.now() };
let gcMs = 0, gcN = 0, loopLag = null;
if (STATS) {
  const { PerformanceObserver, monitorEventLoopDelay } = await import('node:perf_hooks');
  new PerformanceObserver(l => { for (const e of l.getEntries()) { gcMs += e.duration; gcN++; } }).observe({ entryTypes: ['gc'] });
  loopLag = monitorEventLoopDelay({ resolution: 1 }); loopLag.enable();
  const pct = (a, q) => { if (!a.length) return 0; const b = Float64Array.from(a).sort(); return +b[Math.min(b.length - 1, Math.floor(q * b.length))].toFixed(2); };
  const dist = (a) => ({ p50: pct(a, 0.5), p99: pct(a, 0.99), max: pct(a, 1) });
  setInterval(() => {
    const secs = (performance.now() - st.t0) / 1000;
    console.log('STATS ' + JSON.stringify({ clients: clients.size, prio: os.getPriority(), wake: dist(st.wake), work: dist(st.work), step: dist(st.step), late: dist(st.late),
      kBps: +(st.bytes / 1024 / secs).toFixed(1), fps: +(st.frames / secs).toFixed(1), skipped: st.skipped, dropped: st.dropped,
      lag: { p99: +(loopLag.percentile(99) / 1e6).toFixed(2), max: +(loopLag.max / 1e6).toFixed(2) },
      gc: { n: gcN, ms: +gcMs.toFixed(1) }, rss: Math.round(process.memoryUsage().rss / 1048576) }));
    st.wake = []; st.work = []; st.step = []; st.late = []; st.bytes = 0; st.frames = 0; st.skipped = 0; st.dropped = 0;
    st.t0 = performance.now(); gcMs = 0; gcN = 0; loopLag.reset();
  }, 5000).unref();
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary', '.obj': 'text/plain; charset=utf-8', '.mtl': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' };
// Static files are kept in memory with an ETag (and a gzipped copy of the text formats), so a reload re-downloads nothing that
// did not change: the browser asks "If-None-Match" and gets an empty 304. The map, textures, models and three.js (assets/, vendor/)
// may also be reused for a day without asking at all; the code and the page are always revalidated, so an update shows at once.
const GZIP = new Set(['.html', '.js', '.css', '.json', '.obj', '.mtl', '.glb', '.svg', '.txt']);
const fileCache = new Map();   // path -> { mtimeMs, size, etag, data, gz }
function staticFile(file, cb) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { cb(err || new Error('not a file')); return; }
    const hit = fileCache.get(file);
    if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) { cb(null, hit); return; }
    fs.readFile(file, (err2, data) => {
      if (err2) { cb(err2); return; }
      const etag = '"' + crypto.createHash('sha1').update(data).digest('base64url').slice(0, 20) + '"';
      const entry = { mtimeMs: stat.mtimeMs, size: stat.size, etag, data, gz: null };
      if (GZIP.has(path.extname(file)) && data.length > 1024) entry.gz = zlib.gzipSync(data, { level: 6 });
      fileCache.set(file, entry);
      cb(null, entry);
    });
  });
}

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

// the path of a request; null for one that is no valid address (e.g. "/%" or "//"): answered with 400, it must not stop the server
function pathOf(req) {
  try { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); return p.includes('\0') ? null : p; } catch { return null; }
}

const server = http.createServer((req, res) => {
  let p = pathOf(req);
  if (p === null) { res.writeHead(400); res.end(); return; }
  if (p === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ server: true, ips: lanIPs(), port: PORT, players: clients.size, cfg: sim.cfg, map: MAP_ID }));
    return;
  }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  staticFile(file, (err, f) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const rel = path.relative(ROOT, file).split(path.sep)[0];
    const headers = {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': rel === 'assets' || rel === 'vendor' ? 'public, max-age=86400' : 'no-cache',
      ETag: f.etag, Vary: 'Accept-Encoding',
    };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, headers); res.end(); return; }
    const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gz) headers['Content-Encoding'] = 'gzip';
    const body = gz ? f.gz : f.data;
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
});

// ------------------------------------------------------------------ WebSocket
const MAX_MSG = 64 * 1024;          // client messages are small (inputs ~250 B, chat 120 chars)
// one complete server frame (header + payload) in a single buffer, built once and written to every client
function wsFrame(op, data) {
  const len = data.length, h = len < 126 ? 2 : len < 65536 ? 4 : 10;
  const b = Buffer.allocUnsafe(h + len);
  b[0] = 0x80 | op;
  if (h === 2) b[1] = len;
  else if (h === 4) { b[1] = 126; b.writeUInt16BE(len, 2); }
  else { b[1] = 127; b.writeBigUInt64BE(BigInt(len), 2); }
  data.copy(b, h);
  return b;
}
const textFrame = (str) => wsFrame(1, Buffer.from(str, 'utf8'));

class WsConn {
  constructor(socket) {
    this.s = socket; this.buf = Buffer.alloc(0); this.frag = null; this.fragLen = 0; this.open = true;
    this.delta = false; this.synced = false;   // gets delta snapshots / decoded the last snapshot broadcast
    this.ctMin = [Infinity, Infinity]; this.ctRot = 0;   // client clock -> server clock offset (two-block sliding minimum)
    this.onmessage = () => {}; this.onclose = () => {};
    socket.setNoDelay(true);
    socket.on('data', d => this.onData(d));
    socket.on('close', () => this.closed());
    socket.on('error', () => this.closed());
  }
  closed() { if (!this.open) return; this.open = false; this.onclose(); }
  fail() { this.s.destroy(); this.closed(); }
  onData(d) {
    if (!this.open) return;
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    for (;;) {
      if (!this.open) return;   // a handler (or a write over the backlog limit) closed the connection
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      // clients must mask; reserved opcodes, oversized or fragmented control frames are protocol errors
      if (!masked || len > MAX_MSG || (op > 2 && op < 8) || op > 10 || (op >= 8 && (len > 125 || !fin))) { this.fail(); return; }
      const maskOff = off;
      off += 4;
      if (b.length < off + len) return;
      let payload = Buffer.from(b.subarray(off, off + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= b[maskOff + (i & 3)];
      this.buf = b.subarray(off + len);
      if (op === 8) { this.write([wsFrame(8, Buffer.alloc(0))]); this.s.end(); this.closed(); return; }
      if (op === 9) { this.write([wsFrame(10, payload)]); continue; }
      if (op === 10) continue;
      if (op === 0) {
        if (!this.frag) { this.fail(); return; }
        this.frag.push(payload); this.fragLen += len;
        if (this.fragLen > MAX_MSG || this.frag.length > 64) { this.fail(); return; }
        if (!fin) continue;
        payload = Buffer.concat(this.frag); this.frag = null;
      } else if (this.frag) { this.fail(); return; }   // a new data frame inside a fragmented message
      else if (!fin) { this.frag = [payload]; this.fragLen = len; continue; }
      try { this.onmessage(payload.toString('utf8')); } catch (e) { console.error('message error', e); }
    }
  }
  // all frames for this client in one go (corked: one TCP send instead of one per frame)
  write(frames) {
    if (!this.open || !frames.length) return;
    if (frames.length > 1) this.s.cork();
    for (const f of frames) { this.s.write(f); if (STATS) { st.bytes += f.length; st.frames++; } }
    if (frames.length > 1) this.s.uncork();
    if (this.s.writableLength > KILL_BACKLOG) this.fail();   // stopped reading altogether (joined or not)
  }
  send(str) { this.write([textFrame(str)]); }
  get backlog() { return this.s.writableLength; }
}

// ------------------------------------------------------------------ game
const TICK = 1 / 60, TICK_MS = 1000 / 60;
const SNAP_EVERY = +args.snaprate === 60 ? 1 : 2;   // snapshots at 30 Hz (--snaprate 60: every tick)
const MAX_STEPS = 4;                 // catch-up limit per wake; a longer stall is dropped (the game slows down briefly)
const SNAP_BACKLOG = 16 * 1024;      // a client this far behind skips snapshots (it gets a fresh full one once it catches up)
const KILL_BACKLOG = 4 * 1024 * 1024;   // ... and is dropped if it stops reading altogether
let sim = newSim(SIM_OPTS);
const clients = new Map(); // ws -> player id
const sampledAt = new Map();  // player id -> server time (ms) at which the client sampled its last position

server.on('upgrade', (req, socket) => {
  if (pathOf(req) !== '/ws' || req.headers.upgrade?.toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const ws = new WsConn(socket);
  ws.onmessage = (txt) => {
    if (!ws.open) return;
    let m; try { m = JSON.parse(txt); } catch { return; }
    if (!m || typeof m !== 'object') return;
    // latency probe: answered at once with the current tick and server time (the client derives the tick rate)
    if (m.t === 'ping') { if (typeof m.c === 'number' && isFinite(m.c)) ws.send(JSON.stringify({ t: 'pong', c: m.c, tick, ms: Math.round(performance.now()) })); return; }
    if (m.t === 'join' && !clients.has(ws)) {
      if (!ws.open) return;
      if (clients.size === 0) { sim = newSim({ ...SIM_OPTS, quota: sim.cfg.quota, difficulty: sim.cfg.difficulty }); lastSnap = null; nextAt = performance.now(); sampledAt.clear(); }
      const p = sim.addPlayer({ name: m.name, team: m.team, kn: m.kn, sk: m.sk });
      clients.set(ws, p.id);
      ws.delta = m.v >= 2;   // the browser client understands delta snapshots; older / simple clients get full ones
      sim.fillBots();
      ws.send(JSON.stringify({ t: 'welcome', id: p.id, hz: 60, se: SNAP_EVERY, map: MAP_ID }));
      console.log(`+ ${p.name} joined (${p.team}) from ${socket.remoteAddress}`);
      if (timer && clients.size === 1) { clearTimeout(timer); timer = setTimeout(loop, 0); }
      return;
    }
    if (m.t === 'resync') { ws.synced = false; return; }   // the client lost track of the delta chain: next snapshot in full
    const id = clients.get(ws);
    if (!id) return;
    sim.handleMessage(id, m);
    // when the client sampled this position (its clock `ct`, mapped onto ours by the smallest recent offset), so
    // other clients can place it on the right moment instead of on whichever tick happened to pick it up
    if (m.t !== 'in') return;
    const now = performance.now();
    if (typeof m.ct === 'number' && isFinite(m.ct)) {
      const o = now - m.ct;
      if (now - ws.ctRot > 2000) { ws.ctMin = [ws.ctMin[1], Infinity]; ws.ctRot = now; }
      if (o < ws.ctMin[1]) ws.ctMin[1] = o;
      sampledAt.set(id, Math.min(now, m.ct + Math.min(ws.ctMin[0], ws.ctMin[1])));
    }
    // vt: the server time this client's interpolation buffer was showing when the input was captured (lag compensation).
    // Its lag behind the input's arrival here (which the client cannot forge, unlike ct) is held to the client's steady
    // value; clamped to --maxrewind when a shot is traced. Older clients send none: their shots are not rewound.
    sim.lagComp.setView(id, m.vt, now);
  };
  ws.onclose = () => {
    const id = clients.get(ws);
    clients.delete(ws);
    sampledAt.delete(id);
    if (id) {
      const p = sim.players.get(id);
      console.log(`- ${p ? p.name : id} left`);
      sim.removePlayer(id);
      sim.fillBots();
    }
  };
});

// Fixed 60 Hz simulation on a self-correcting schedule: every tick has a target time; a wake runs the ticks that are
// due (at most MAX_STEPS, so a hitch never turns into a burst of stale snapshots or a catch-up spiral), then sends
// each client one write: the tick(s)' events, plus the newest snapshot when a 30 Hz snapshot boundary was crossed.
// Windows wakes timers on its ~15.6 ms clock interrupt, so there the loop simply polls at that rate.
const POLL = process.platform === 'win32';
let tick = 0, nextAt = performance.now(), timer = null, lastWake = 0, lastSnap = null, simErrors = 0;
function loop() {
  const w0 = performance.now();
  if (STATS && lastWake && clients.size) st.wake.push(w0 - lastWake);
  lastWake = w0;
  if (clients.size === 0) { timer = setTimeout(loop, 50); return; }
  let steps = 0, snapDue = false;
  if (STATS && w0 >= nextAt) st.late.push(w0 - nextAt);
  while (w0 >= nextAt && steps < MAX_STEPS) {
    const s0 = STATS ? performance.now() : 0;
    sim.lagComp.now = nextAt;   // this tick's server time: shots are rewound from here
    try { sim.update(TICK); } catch (e) { simErrors++; if (simErrors <= 5 || simErrors % 600 === 0) console.error('sim.update threw (#' + simErrors + '):', e && e.stack || e); }   // (round3_fix: one bad tick must not take the room down)
    tick++; steps++;
    sim.lagComp.record(sim, nextAt, (id) => sampledAt.get(id));
    nextAt += TICK_MS;
    if (STATS) st.step.push(performance.now() - s0);
    if (tick % SNAP_EVERY === 0) snapDue = true;
  }
  if (w0 - nextAt > TICK_MS * MAX_STEPS) { nextAt = w0 + TICK_MS; if (STATS) st.dropped++; }
  if (steps) flush(snapDue);
  if (STATS) st.work.push(performance.now() - w0);
  const wait = nextAt - performance.now();
  timer = setTimeout(loop, POLL ? 1 : Math.max(0, wait));
}

function flush(snapDue) {
  const ev = sim.drainEvents();
  const evFrame = ev.length ? textFrame(JSON.stringify({ t: 'ev', list: ev })) : null;
  let snap = null, full = null, delta = null;
  if (snapDue) {
    snap = sim.snapshot(); snap.tk = tick;
    // st: the scheduled time of this tick (ms, server clock); pa: how old a human's position is at that time (ms)
    const t = nextAt - TICK_MS; snap.st = Math.round(t * 10) / 10;
    for (const p of snap.players) { const at = sampledAt.get(p.id); if (at !== undefined) p.pa = Math.round(t - at); }
  }
  for (const ws of clients.keys()) {
    const out = [];
    if (evFrame) out.push(evFrame);   // events are never dropped
    if (snap) {
      if (ws.backlog > SNAP_BACKLOG) { ws.synced = false; if (STATS) st.skipped++; }
      else if (ws.delta && ws.synced && lastSnap) out.push(delta ||= textFrame(JSON.stringify(diffSnap(lastSnap, snap))));
      else { out.push(full ||= textFrame(JSON.stringify(snap))); ws.synced = true; }
    }
    ws.write(out);
  }
  // the delta base: a deep copy (the sim hands out some live objects, e.g. the score)
  if (snap) lastSnap = structuredClone(snap);
}
timer = setTimeout(loop, 50);

server.listen(PORT, () => {
  console.log(`\n  CS ${MAPS[MAP_ID].name} server running`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const ip of lanIPs()) console.log(`  LAN:     http://${ip}:${PORT}`);
  console.log(`  Mode: ${SIM_OPTS.mode === 'dm' ? `Deathmatch (${SIM_OPTS.dmTime / 60} min)` : 'classic'}`);
  console.log(`  Bots per team: ${SIM_OPTS.quota}, difficulty: ${SIM_OPTS.difficulty}, rounds: ${SIM_OPTS.maxRounds}`);
  console.log(`  Lag compensation: ${MAX_REWIND ? 'up to ' + MAX_REWIND + ' ms' : 'off'}${LAG_DEBUG ? ' (debug)' : ''}\n`);
});
