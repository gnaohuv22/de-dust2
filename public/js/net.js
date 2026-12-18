// Connections share one interface: send(msg), poll(dt) -> incoming messages, myId.
import { Sim } from '../shared/sim.js';
import { applyDelta } from '../shared/netcodec.js';

// Offline: the simulation runs in this tab at a fixed 60 Hz step.
export class LocalConnection {
  constructor({ name, team, quota, difficulty, maxRounds, mode, dmTime }) {
    this.sim = new Sim({ quota, difficulty, maxRounds, mode, dmTime });
    const me = this.sim.addPlayer({ name, team });
    this.myId = me.id;
    this.sim.fillBots();
    this.acc = 0;
    this.local = true;
    this.steps = 0; this.tickT = performance.now(); this.tickRate = null;
  }
  // simulation steps per second actually run in this tab (no network, so no ping)
  stats() {
    const now = performance.now();
    if (now - this.tickT > 1000) { this.tickRate = this.steps * 1000 / (now - this.tickT); this.steps = 0; this.tickT = now; }
    return { local: true, ping: 0, tick: this.tickRate };
  }
  // (a frame with no sim step and no message but the per-frame input since the last snapshot gets no new snapshot: the game
  // keeps the previous one, which is what a new one would hold, apart from the local player's own input-driven position)
  send(m) { this.sim.handleMessage(this.myId, m); if (m && m.t !== 'in') this.dirty = true; }
  poll(dt) {
    const out = [];
    this.acc += Math.min(dt, 0.1);
    const step = 1 / 60;
    let ev = [], n = 0;
    while (this.acc >= step) { this.sim.update(step); this.acc -= step; this.steps++; n++; ev = ev.concat(this.sim.drainEvents()); }
    if (ev.length) out.push({ t: 'ev', list: ev });
    if (n || this.dirty || !this.snapped) { out.push(this.sim.snapshot()); this.dirty = false; this.snapped = true; }
    return out;
  }
  close() {}
}

const median = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };

// Remote players are drawn from a small jitter buffer. Every snapshot is stamped with the server time of its tick (st);
// a human's position also carries its age (pa: the client sampled it pa ms before st), so each player keeps a short
// history of (sample time, pose). The view runs a little in the past (snapshot interval + recent arrival jitter +
// sample age) and interpolates each player's history at that moment; a late snapshot is bridged by a short
// extrapolation along the velocity instead of a stop-and-jump.
class RemoteView {
  constructor() {
    this.hist = new Map();    // id -> [[time s, x, y, z, yaw, pitch, vx, vz, ss, alive, crouch], ...] (oldest first)
    this.arr = [];            // [local arrival (s), arrival - server time, delay that would have been needed] (last 4 s)
    this.off = 0; this.delay = 0.07; this.rt = null; this.at = null; this.newest = -Infinity; this.oldestNew = null;
    this.hz = 60; this.snapDt = 2 / 60;
    this.lateN = 0; this.starvedN = 0;   // counters for the stats readout
  }
  push(s, nowMs) {
    const t = typeof s.st === 'number' ? s.st / 1000 : s.tk / this.hz, now = nowMs / 1000, o = now - t;
    this.srv = typeof s.st === 'number';   // render time is on the server clock (lag compensation needs that)
    if (t <= this.newest) { if (t < this.newest - 1) { this.hist.clear(); this.arr = []; this.rt = null; this.newest = -Infinity; } else return; }   // repeated / restarted clock
    this.newest = t;
    // how far behind the render clock had to be so far for no living player to run out of samples before this snapshot
    // arrived: (server time now) - (the oldest "newest sample" of the previous snapshot)
    const need = this.oldestNew == null ? null : Math.min(0.25, now - this.off - this.oldestNew);
    let oldestNew = t;
    const seen = new Set();
    for (const p of s.players) {
      const pa = typeof p.pa === 'number' && isFinite(p.pa) ? p.pa : 0;
      const pt = t - Math.max(-50, pa) / 1000;
      // a slow or stalled sender may hold everyone's view back by at most 50 ms of sample age; beyond that it is extrapolated
      if (p.alive && Math.max(pt, t - 0.05) < oldestNew) oldestNew = Math.max(pt, t - 0.05);
      seen.add(p.id);
      let h = this.hist.get(p.id);
      if (!h) this.hist.set(p.id, h = []);
      h.seen = t;   // newest snapshot that reported this player (newer than its last sample = the sender has gone quiet)
      const last = h[h.length - 1];
      if (last && pt <= last[0]) { if (last[8] === p.ss && last[9] === p.alive) continue; h.length = 0; }   // no newer sample (a respawn restarts the history)
      h.push([pt, p.x, p.y, p.z, p.yaw, p.pitch, p.vx || 0, p.vz || 0, p.ss, p.alive, !!p.crouch]);
      while (h.length > 2 && t - h[0][0] > 1) h.shift();
    }
    for (const id of this.hist.keys()) if (!seen.has(id)) this.hist.delete(id);
    this.oldestNew = oldestNew;
    const a = this.arr;
    a.push([now, o, need]);
    while (a.length > 2 && now - a[0][0] > 4) a.shift();
    let off = Infinity;
    for (const x of a) if (x[1] < off) off = x[1];
    this.off = off;   // the fastest recent arrival = network + clock offset with no queueing
    if (o - off > this.snapDt * 1.5) this.lateN++;
    // delay = 95th percentile of the needed delay + a small margin (rare later stalls are bridged by extrapolation)
    const nd = [];
    for (const x of a) if (x[2] != null) nd.push(x[2]);
    if (nd.length < 5) return;
    nd.sort((x, y) => x - y);
    const target = Math.min(0.25, Math.max(this.snapDt, nd[Math.floor(nd.length * 0.95)] + 0.004));
    this.delay = target > this.delay ? target : this.delay + (target - this.delay) * 0.02;   // grow at once, shrink slowly
  }
  // once per rendered frame: advance the render clock towards (server now - delay) without ever going backwards
  frame(nowMs) {
    if (this.newest === -Infinity) return;
    const now = nowMs / 1000, target = now - this.off - this.delay;
    if (this.rt == null || Math.abs(target - this.rt) > 0.25) this.rt = target;
    else { const dt = Math.max(0, now - this.at); this.rt += dt + (target - this.rt) * Math.min(1, dt * 3); }
    this.at = now;
    if (this.rt > this.newest) this.starvedN++;
  }
  // crouch state of a player's sample at or before render time + ahead (s), or null
  crouchAt(id, ahead) {
    const h = this.hist.get(id), t = this.rt + ahead;
    if (!h || !h.length || this.rt == null) return null;
    let i = h.length - 1;
    while (i > 0 && h[i][0] > t) i--;
    return h[i][10];
  }
  // interpolated { x, y, z, yaw, pitch, crouch } of a player at the render time, or null (not in the buffer); crouch is
  // the state of the sample at or before it, like the server's lag-compensated hitbox (sim.js LagComp.stateAt)
  sample(id) {
    const h = this.hist.get(id), rt = this.rt;
    if (!h || !h.length || rt == null) return null;
    let i = h.length - 1;
    while (i > 0 && h[i][0] > rt) i--;
    const A = h[i], B = h[i + 1];
    if (!B || rt <= A[0]) {
      // past the newest sample: snapshots are late, so extrapolate a little along the velocity — unless newer
      // snapshots already showed this player without a newer sample (its sender stopped: hold, do not drift);
      // before the oldest sample: hold it
      const ex = B || h.seen - A[0] > 0.05 ? 0 : Math.max(0, Math.min(0.1, rt - A[0]));
      return { x: A[1] + A[6] * ex, y: A[2], z: A[3] + A[7] * ex, yaw: A[4], pitch: A[5], crouch: A[10] };
    }
    if (A[8] !== B[8] || !A[9] || Math.abs(B[1] - A[1]) + Math.abs(B[3] - A[3]) > 6) return { x: B[1], y: B[2], z: B[3], yaw: B[4], pitch: B[5], crouch: B[10] };
    const k = (rt - A[0]) / (B[0] - A[0]);
    let dy = B[4] - A[4];
    dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
    return { x: A[1] + (B[1] - A[1]) * k, y: A[2] + (B[2] - A[2]) * k, z: A[3] + (B[3] - A[3]) * k, yaw: A[4] + dy * k, pitch: A[5] + (B[5] - A[5]) * k, crouch: A[10] };
  }
}

// LAN: talks to server.js over WebSocket.
export class WsConnection {
  constructor(url, { name, team }) {
    this.queue = [];
    this.myId = 0;
    this.ping = null; this.jitter = null; this.rtts = []; this.tickRate = null; this.lastTick = null;
    this.base = null;            // last decoded snapshot: the base the next delta applies to
    this.view = new RemoteView();
    this.rateT = performance.now(); this.rates = { late: 0, starved: 0 };
    this.ready = new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, team, v: 2 }));
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'welcome') {
          this.myId = m.id;
          if (m.hz > 0) this.view.hz = m.hz;
          if (m.se > 0) this.view.snapDt = m.se / this.view.hz;
          resolve(); this.startPing();
        } else if (m.t === 'pong') this.onPong(m);
        else if (m.t === 'sd') {
          // delta snapshot; without a base (should not happen over TCP) ask for a full one
          if (!this.base) { this.resync(); return; }
          let s;
          try { s = applyDelta(this.base, m); } catch { this.base = null; this.resync(); return; }
          this.onSnap(s);
        } else if (m.t === 'snap') this.onSnap(m);
        else this.queue.push(m);
      };
      ws.onerror = () => reject(new Error('Could not connect to ' + url));
      ws.onclose = () => { this.closed = true; this.queue.push({ t: 'disconnected' }); reject(new Error('Connection closed')); };
    });
  }
  // ask for a full snapshot once (the deltas still in flight are skipped until it arrives)
  resync() { const now = performance.now(); if (!(now - this.resyncAt < 500)) { this.resyncAt = now; this.send({ t: 'resync' }); } }
  onSnap(s) {
    this.base = s;
    if (typeof s.tk === 'number') this.view.push(s, performance.now());
    this.queue.push(s);
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  // the server time (ms) remote players are drawn at this frame, sent with every input: the server judges this
  // client's shots against where it saw the others (lag compensation); undefined before the first snapshot
  renderTime() { const v = this.view; return v.srv && v.rt != null ? Math.round(v.rt * 10000) / 10 : undefined; }
  // round-trip ping twice a second; the server answers with its tick counter, which gives the tick rate
  startPing() {
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 500);
    this.send({ t: 'ping', c: performance.now() });
  }
  onPong(m) {
    const now = performance.now(), rtt = now - m.c;
    if (!(rtt >= 0)) return;
    // shown ping = median of the last 9 samples (one slow frame does not make it jump); jitter = mean change between samples
    const r = this.rtts;
    if (r.length) { const d = Math.abs(rtt - r[r.length - 1]); this.jitter = this.jitter == null ? d : this.jitter * 0.85 + d * 0.15; }
    r.push(rtt); if (r.length > 9) r.shift();
    this.ping = median(r);
    // ticks per second of server time (older servers: of local time, which a slow frame skews)
    const at = typeof m.ms === 'number' ? m.ms : now;
    if (this.lastTick) {
      const dt = (at - this.lastTick.at) / 1000;
      if (dt > 1.9) this.tickRate = (m.tick - this.lastTick.tick) / dt;
    }
    if (!this.lastTick || at - this.lastTick.at > 1900) this.lastTick = { tick: m.tick, at };
  }
  stats() {
    const now = performance.now(), v = this.view;
    if (now - this.rateT > 2000) {
      const s = (now - this.rateT) / 1000;
      this.rates = { late: v.lateN / s, starved: v.starvedN / s };
      v.lateN = 0; v.starvedN = 0; this.rateT = now;
    }
    return { local: false, ping: this.ping, jitter: this.jitter, tick: this.tickRate, late: this.rates.late, starved: this.rates.starved, interp: v.delay * 1000 };
  }
  poll() {
    const q = this.queue; this.queue = [];
    this.view.frame(performance.now());
    // only the latest snapshot matters; keep all event batches in order
    let lastSnap = -1;
    for (let i = 0; i < q.length; i++) if (q[i].t === 'snap') lastSnap = i;
    return lastSnap < 0 || q.length === 1 ? q : q.filter((m, i) => m.t !== 'snap' || i === lastSnap);
  }
  close() { clearInterval(this.pingTimer); try { this.ws.close(); } catch { /* ignore */ } }
}
