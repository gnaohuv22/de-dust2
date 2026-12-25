// Practice range (mode 'lab'): the player puts bots and dummies where they look and shoots them. Bots stand or walk to and fro at their
// spot, with any gun, and shoot back or not; dummies do nothing and keep the damage they take (the board the client draws beside them).
import { SIZE, raycast, standHeight, WALK } from './map.js';
import { WEAPONS } from './weapons.js';
import { PHYS, eyeHeight, dirFromAngles, wrapAngle, blockedAt, anglesFromDir } from './physics.js';
import { BODY } from './body.js';

export const LAB_MAX = 10;                              // bots and dummies together
export const LAB_DEFAULTS = { move: 'still', shoot: false, w: 'ak47', armor: true };
export const labGuns = () => Object.keys(WEAPONS).filter(id => WEAPONS[id].mag);
const SERIES = 3;                                       // s without a hit: the dummy is whole again and the next hit starts a new count

// a bot's or a dummy's mind: what the simulation asks of any bot's brain
export class LabBrain {
  constructor(sim, p) { this.sim = sim; this.p = p; this.dir = 1; this.turnAt = 0; this.seenAt = 0; this.burst = 0; this.restUntil = 0; this.err = [0, 0]; this.errAt = 0; }
  roundStart() {} damaged() {} hear() {} hearAt() {} shotNear() {} setSkill() {}
  think(dt) {
    const p = this.p, sim = this.sim, t = sim.time, L = p.lab, C = sim.labCfg, c = p.ctl, still = { x: 0, z: 0, speed: 0, jump: false };
    c.fire = c.alt = c.use = c.scoped = false; c.slot = p.slot; p.crouch = false;
    if (L.kind === 'dummy') {
      if (L.hit && !L.hit.down && p.hp < 100 && t - L.hit.last > SERIES) labWhole(p);
      return still;
    }
    const W = WEAPONS[sim.curWeaponId(p)], ws = p.inv[p.slot], eye = [p.pos.x, p.pos.y + eyeHeight(false), p.pos.z];
    let foe = null, near = Infinity;
    if (C.shoot) for (const q of sim.players.values()) {
      if (q === p || !q.alive || q.team === p.team) continue;
      const d = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
      if (d < near && sim.los(eye, [q.pos.x, q.pos.y + 1.1 * BODY, q.pos.z])) { foe = q; near = d; }
    }
    if (foe) {
      if (!this.seenAt) this.seenAt = t;
      if (t > this.errAt) { this.errAt = t + 0.4; this.err = [(Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03]; }
      const [yaw, pitch] = anglesFromDir(foe.pos.x - eye[0], foe.pos.y + 1.15 * BODY - eye[1], foe.pos.z - eye[2]), m = dt * 5;
      const dy = wrapAngle(yaw + this.err[0] - p.yaw), dp = pitch + this.err[1] - p.pitch;
      p.yaw = wrapAngle(p.yaw + Math.max(-m, Math.min(m, dy))); p.pitch += Math.max(-m, Math.min(m, dp));
      c.scoped = !!W.scope;
      if (ws && t - this.seenAt > 0.45 && Math.hypot(dy, dp) < 0.06 && t > this.restUntil) {
        if (ws.mag <= 0) { if (!p.reloadEnd) c.rs++; }
        else if (W.auto || W.revolver) {
          c.fire = true;
          if (!this.burst) this.burst = t + 0.55; else if (t > this.burst) { this.burst = 0; this.restUntil = t + 0.5; }
        } else if (t >= p.nextFire) { c.fs++; this.restUntil = t + 0.12; }
      }
    } else {
      this.seenAt = 0; this.burst = 0;
      const m = dt * 4, dy = wrapAngle(L.yaw - p.yaw); p.yaw = wrapAngle(p.yaw + Math.max(-m, Math.min(m, dy))); p.pitch *= Math.exp(-dt * 6);
      if (ws && ws.mag < W.mag && !p.reloadEnd) c.rs++;
    }
    // to and fro across the way it faced when it was put there (at most 3 m from the spot), or back to the spot
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw), ox = p.pos.x - L.x, oz = p.pos.z - L.z, off = Math.hypot(ox, oz);
    if (C.move !== 'move') return off > 0.25 ? { x: -ox / off, z: -oz / off, speed: Math.min(W.speed, off * 5), jump: false } : still;
    const along = ox * rx + oz * rz, slow = Math.hypot(p.vel.x, p.vel.z) < 0.4;
    if (Math.abs(along) > 3 && along * this.dir > 0 || t > this.turnAt || slow && t > this.stuckAt) { this.dir = Math.abs(along) > 3 ? -Math.sign(along) : -this.dir; this.turnAt = t + 0.6 + Math.random() * 1.2; this.stuckAt = t + 0.35; }
    if (!slow) this.stuckAt = t + 0.35;
    let x = rx * this.dir, z = rz * this.dir;
    const drift = ox * -rz + oz * rx; x += rz * drift; z -= rx * drift;   // (pushed off its line: back onto it)
    const n = Math.hypot(x, z) || 1;
    return { x: x / n, z: z / n, speed: W.speed, jump: false };
  }
}

export function labWhole(p) { p.hp = 100; const on = p.brain.sim.labCfg.armor; p.armor = on ? 100 : 0; p.helmet = on; }

// the gun, the armour and the place of a bot or a dummy (at every spawn, and when the settings change)
export function labEquip(sim, p, newWeapon) {
  const C = sim.labCfg; labWhole(p);
  if (p.lab.kind === 'dummy') { p.lab.hit = null; p.inv[1] = p.inv[2] = null; p.slot = p.ctl.slot = 3; return; }
  const s = WEAPONS[C.w].slot;
  p.inv[1] = p.inv[2] = null; p.inv[s] = newWeapon(C.w); p.slot = p.ctl.slot = s;
  p.reloadEnd = 0; p.burstLeft = 0; p.hammerAt = 0; p.nextFire = sim.time + (WEAPONS[C.w].deploy || 0.5);
}
export function labPlace(p) {
  const L = p.lab;
  p.pos = { x: L.x, y: L.y, z: L.z }; p.airTop = L.y; p.yaw = L.yaw; p.pitch = 0;
}

// where the player looks: the floor there, or in front of the wall (at most 60 m away); null: no room for a body
export function labSpot(sim, p) {
  const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], f = dirFromAngles(p.yaw, p.pitch), h = raycast(eye[0], eye[1], eye[2], f[0], f[1], f[2], 60);
  if (!h) return null;
  const flat = Math.hypot(f[0], f[2]) || 1, bx = -f[0] / flat, bz = -f[2] / flat;
  for (let back = h.ny > 0.6 ? 0 : 0.45; back < 3; back += 0.3) {
    const x = h.x + bx * back, z = h.z + bz * back, y = standHeight(x, z, h.y);
    if (x < 1 || z < 1 || x > SIZE - 1 || z > SIZE - 1 || WALK[Math.floor(z) * SIZE + Math.floor(x)] !== 1) continue;
    if (y > h.y + 0.6 || blockedAt(x, z, y, PHYS.stepH)) continue;
    let free = true;
    for (const q of sim.players.values()) if (q.alive && Math.hypot(q.pos.x - x, q.pos.z - z) < 0.9 && Math.abs(q.pos.y - y) < 1.8) free = false;
    if (free) return { x, y, z, yaw: Math.atan2(-(p.pos.x - x), -(p.pos.z - z)) };
  }
  return null;
}

// a hit on a dummy: noted for its board. Down: it is whole again at once
export function labHit(sim, v, a, d, part, dist) {
  const L = v.lab, t = sim.time;
  if (L.kind !== 'dummy') return false;
  let H = L.hit;
  if (!H || H.down || t - H.last > SERIES) H = L.hit = { n: 0, sum: 0, t0: t, last: t, d: 0, part: '', down: false, dist: 0 };
  H.n++; H.sum += d; H.d = d; H.part = part; H.last = t; H.dist = dist; L.total += d; L.hits++; H.hp = Math.max(0, v.hp);
  if (v.hp > 0) return false;
  H.down = true; L.downs++; labWhole(v);
  return true;
}
export function labSnap(p, r2) {
  const L = p.lab, H = L.hit;
  return { k: L.kind, tot: L.total, hits: L.hits, downs: L.downs, h: H ? { n: H.n, s: H.sum, d: H.d, p: H.part, hp: H.hp, dn: H.down ? 1 : 0, t: r2(H.last - H.t0), at: r2(H.last), m: r2(H.dist) } : null };
}
