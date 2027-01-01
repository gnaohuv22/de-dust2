// Player movement against the imported map mesh. Used by the client for the
// local player and by the sim for bots, so both move identically.
import { raycast, standHeight } from './map.js';
import { meshBlocked, meshGround, meshFloor, meshCeiling, meshRaycast, meshRayBlocked, PLAYER_RADIUS, STEP_HEIGHT, STAND_HEIGHT,
  aShortCrates, steepContact, bWallRoofLimit, MAP_INFO } from './map-mesh.js';
import { NADE } from './weapons.js';
import { BODY, CROUCH_BODY, MOVE, HITBOX, HEAD_Y, HEAD_R, RUN_SPEED, rayCapsule } from './body.js';

export const PHYS = {
  // CS units * 0.0254: gravity 800, jump 302 (57 units high), eyes at 64 / 46, crouched hull 54. In the air the feet of a
  // crouched body are pulled up (airStepCrouch), so a crouch-jump clears 66 units: 64-unit crates need one, as in CS.
  gravity: 20.32, jumpV: 7.67, radius: PLAYER_RADIUS, stepH: STEP_HEIGHT, airStepH: 0.05, airStepCrouch: 0.23,
  accel: 5.5, airAccel: 12, airCap: 0.8 * MOVE, friction: 5.2, stopSpeed: 2.0 * MOVE,   // (accel, friction per second: starting and stopping take as long as in CS)
  eyeStand: 1.625 * BODY, eyeCrouch: HEAD_Y.crouch - 0.07 * CROUCH_BODY, walkMul: 0.52, crouchMul: 0.34,   // shares of the gun's speed, as in CS: 130 / 85 of 250 units (in the air a crouched body steers like a walking one); holding both = crouching
  headStand: STAND_HEIGHT, headCrouch: 1.42,   // top of the head above the feet (ceiling collision with the roof slabs)
  // landing stamina (CS-like): for `stamT` seconds after touching down the run speed and the next jump are
  // reduced by up to `stamSlow` / `stamJump`, so chained jumps are slow and low instead of free bunny-hops
  stamT: 0.3, stamSlow: 0.45, stamJump: 0.25,
  duckT: 0.15,   // crouched this long on the ground = ducked: a jump out of it keeps the low view (tucked, below)
};

// Tagging: a bullet hit slows the victim for TAG.time seconds (speed cap TAG.min of normal, recovering
// linearly) and cuts the current velocity by TAG.cut. Shared by the sim (bots) and the client (local player).
export const TAG = { time: 0.5, min: 0.5, cut: 0.5 };
export function tagMul(left) { return left > 0 ? 1 - (1 - TAG.min) * Math.min(1, left / TAG.time) : 1; }

export function groundAt(x, z, radius = PHYS.radius, feetY = Infinity) {
  return meshGround(x, z, radius, feetY + PHYS.stepH);
}

export function blockedAt(x, z, feetY, step, radius = PHYS.radius, head = PHYS.headStand) {
  return meshBlocked(x, z, feetY, step, radius, head);
}

const blockedOnFoot = (x, z, feetY, step, head) => meshBlocked(x, z, feetY, step, PHYS.radius, head);
// the same for a body in the air: a steep face above its feet is a wall, however low
const blockedInAir = (x, z, feetY, step, head) => meshBlocked(x, z, feetY, step, PHYS.radius, head, undefined, true);

export function ceilingAt(x, z, feetY, radius = PHYS.radius) {
  return meshCeiling(x, z, radius, feetY);
}

// Room for the whole height? On the ground what one walks over is no obstacle (the foot of a leaning wall kept a crouched player down)
export function canStand(x, z, feetY, ground = false) {
  return !blockedAt(x, z, feetY, ground ? PHYS.stepH : 0.035);
}

function accelerate(b, wx, wz, wishSpeed, accel, dt, cap = Infinity) {
  const cur = b.vx * wx + b.vz * wz;
  const add = Math.min(wishSpeed, cap) - cur;
  if (add <= 0) return;
  const a = Math.min(accel * wishSpeed * dt, add);
  b.vx += a * wx; b.vz += a * wz;
}

// Corner slide: a move along one axis that is blocked only by the corner of a wall the body overlaps by at most
// CORNER m sideways (a door jamb, the edge of a crate) eases the body sideways around it instead of stopping it dead, so a
// walk into a narrow doorway (the 1 m Mid Doors gap) a little off its centre line slides in. axis 0 = moving along x (shift
// in z), 1 = along z (shift in x); to = the blocked coordinate; budget = how far it may shift this substep. Returns true
// when it handled the move (the velocity along the axis is kept). (wx, wz): where the player wants to go. A shift against it must win more
// way than it costs: along a diagonal wall it never does, and the body walked backwards along the wall, as if S were held.
const CORNER = 0.4;   // = PHYS.radius: hit with less than half the body
function cornerSlide(b, axis, to, step, budget, wx, wz) {
  let best = 0;
  const from = axis ? b.z : b.x, dir = Math.sign(to - from), wo = axis ? wx : wz, wa = (axis ? wz : wx) * dir;
  const hd = b.crouch ? PHYS.headCrouch : PHYS.headStand;
  for (let d = 0.02; d <= CORNER + 1e-6 && !best; d += 0.02) for (const sg of [1, -1]) {
    const cost = -sg * wo * d;   // (way lost)
    if (cost > 1e-9 && Math.abs(wo) > 0.5 * wa) continue;   // (pushing along the wall as well: the other axis would take it back each step, a dead stop)
    const px = axis ? b.x + sg * d : b.x, pz = axis ? b.z : b.z + sg * d;
    if (blockedAt(px, pz, b.y, step, PHYS.radius, hd) || blockedAt(axis ? px : to, axis ? to : pz, b.y, step, PHYS.radius, hd)) continue;
    if (cost > 1e-9) { const far = from + dir * Math.max(Math.abs(to - from), 1.1 * cost / wa); if (blockedAt(axis ? px : far, axis ? far : pz, b.y, step, PHYS.radius, hd)) continue; }
    best = sg * d; break;
  }
  if (!best) return false;
  const sh = Math.sign(best) * Math.min(Math.abs(best), budget);
  if (axis) b.x += sh; else b.z += sh;
  if (Math.abs(sh) >= Math.abs(best) - 1e-9) { if (axis) b.z = to; else b.x = to; }
  return true;
}

// Stopped by a diagonal wall (or a groove of two): along it instead, the way nearest to the wish, and with the speed that is left in that
// direction. The wall's line is felt PROBE m ahead: over the millimetres of one step it would come out different each time, and every turn costs
// speed. (x, z), (vx, vz): before the walls took their share; won: the way towards the wish made already. Never away from the wish.
const PROBE = 0.05;
function wallSlide(b, x, z, vx, vz, step, head, wx, wz, dt, won) {
  const free = (a, l) => !blockedOnFoot(x + l * (wx * Math.cos(a) - wz * Math.sin(a)), z + l * (wz * Math.cos(a) + wx * Math.sin(a)), b.y, step, head);
  for (let a = 0.18; a < 1.45; a += 0.18) for (const sg of [1, -1]) {
    if (!free(sg * a, PROBE)) continue;
    let lo = a - 0.18, hi = a;
    for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; if (free(sg * m, PROBE)) hi = m; else lo = m; }
    const c = Math.cos(hi), s = sg * Math.sin(hi), ux = wx * c - wz * s, uz = wz * c + wx * s, v = vx * ux + vz * uz;
    if (v <= 0 || v * c * dt <= 0.8 * won || !free(sg * hi, v * dt)) continue;
    b.x = x + ux * v * dt; b.z = z + uz * v * dt; b.vx = ux * v; b.vz = uz * v; return;
  }
}

// Brought to a stand by a small ledge in the wall (both ways on are blocked, yet a step of at most CORNER m to the side leads past it): that step,
// at walking pace, and on. Only if the way won behind it is more than the way lost. b.dodge: the step under way { axis, sg, left, x, z (the wish) }
function findDodge(b, wx, wz, step, head) {
  for (let d = 0.02; d <= CORNER + 1e-6; d += 0.02) for (const axis of Math.abs(wz) > Math.abs(wx) ? [1, 0] : [0, 1]) for (const sg of [1, -1]) {
    const w = axis ? wz : wx, wa = Math.abs(w);
    if (wa < 0.3) continue;
    const far = Math.sign(w) * Math.max(0.15, 1.2 * Math.max(0, -sg * (axis ? wx : wz)) * d / wa), px = axis ? b.x + sg * d : b.x, pz = axis ? b.z : b.z + sg * d;
    if (!blockedOnFoot(px, pz, b.y, step, head) && !blockedOnFoot(axis ? px : b.x + far, axis ? b.z + far : pz, b.y, step, head) &&
      !blockedOnFoot(axis ? px : b.x + far / 2, axis ? b.z + far / 2 : pz, b.y, step, head)) return { axis, sg, left: d, x: wx, z: wz };
  }
  return null;
}
function dodge(b, wish, step, head, dt) {
  const o = b.dodge, go = Math.min(o.left, 2 * dt), on = 1.5 * dt * Math.sign(o.axis ? wish.z : wish.x);
  const nx = o.axis ? b.x + o.sg * go : b.x, nz = o.axis ? b.z : b.z + o.sg * go;
  if (wish.x * o.x + wish.z * o.z < 0.97 || blockedOnFoot(nx, nz, b.y, step, head)) { b.dodge = null; return false; }
  b.x = nx; b.z = nz; b.vx = b.vz = 0; o.left -= go;
  if (o.left > 1e-6) return true;
  b.dodge = null;
  if (!blockedOnFoot(o.axis ? b.x : b.x + on, o.axis ? b.z + on : b.z, b.y, step, head)) { if (o.axis) { b.z += on; b.vz = on / dt; } else { b.x += on; b.vx = on / dt; } }
  return true;
}

const airStep = (b) => b.crouch ? PHYS.airStepCrouch : PHYS.airStepH;

// Preserve a full crouch-jump from the adjacent lower crates even immediately after landing.
function aShortClimb(b, wish) {
  if (!b.crouch || wish.speed <= 0) return false;
  const top = aShortCrates.get(37);
  if (!top || top.y - b.y < 1.55 || top.y - b.y > 1.7) return false;   // (one 64-unit crate up)
  const radius = PHYS.radius;
  const onLowerCrate = [aShortCrates.get(38), aShortCrates.get(39)].some(crate =>
    crate && Math.abs(b.y - crate.y) < 0.03 &&
    b.x > crate.x0 - radius && b.x < crate.x1 + radius && b.z > crate.z0 - radius && b.z < crate.z1 + radius);
  if (!onLowerCrate) return false;
  const dx = Math.max(top.x0, Math.min(top.x1, b.x)) - b.x;
  const dz = Math.max(top.z0, Math.min(top.z1, b.z)) - b.z;
  return Math.hypot(dx, dz) <= 0.9 && dx * wish.x + dz * wish.z > 0;
}

function unstick(b, step, head) {
  for (let r = 0.05; r <= 0.6; r += 0.05) for (let i = 0; i < 8; i++) {
    const x = b.x + r * Math.cos(i * Math.PI / 4), z = b.z + r * Math.sin(i * Math.PI / 4);
    if (blockedOnFoot(x, z, b.y, step, head) || meshRayBlocked(b.x, b.y + 1, b.z, (x - b.x) / r, 0, (z - b.z) / r, r, 1)) continue;   // (never through to the other side of a wall)
    const k = Math.min(1, 0.05 / r);   // (a little every step: the view does not jump)
    b.x += (x - b.x) * k; b.z += (z - b.z) * k; return;
  }
}

// A body wedged on a steep face (against a wall, in a groove) hangs in the air: no floor to walk on or jump from. After HANG seconds it
// slips off by itself, with a push just strong enough towards the nearest place where it drops lower than it is now (never a way up).
// Each push that did not free it is followed by a stronger one.
const HANG = 0.3;
function slipOff(b, head) {
  const n = b.slips = (b.slips || 0) + 1, step = airStep(b);
  for (let up = Math.min(4, n - 1) * 0.25; up <= 1.01; up += 0.25) for (let r = 0.2; r <= 1.61; r += 0.2) for (let i = 0; i < 16; i++) {
    const cx = Math.cos(i * Math.PI / 8), cz = Math.sin(i * Math.PI / 8), x = b.x + r * cx, z = b.z + r * cz, y = b.y + up;
    if (blockedInAir(x, z, y, step, head) || meshRayBlocked(b.x, y + 1, b.z, cx, 0, cz, r, 1)) continue;
    const s = steepContact(x, z, PHYS.radius, y);
    if (Math.max(meshGround(x, z, PHYS.radius, y), s ? s.y : -Infinity) > b.y - 0.15) continue;
    b.vy = up ? Math.sqrt(2 * PHYS.gravity * (up + 0.1)) : 0;
    const v = Math.max(1.5, r / (0.15 + b.vy / PHYS.gravity));
    b.vx = cx * v; b.vz = cz * v; return;
  }
}

// Ladders (Dust2 has none): walking into one climbs it, moving away from it climbs down, standing still holds on, a jump lets go.
const LADDERS = MAP_INFO?.ladders || [], CLIMB = 3.6;
function climb(b, wish, dt, head) {
  const reach = PHYS.radius + 0.08;
  if (b.off > 0) { b.off -= dt; return false; }
  const l = LADDERS.find(l => b.x > l.x0 - reach && b.x < l.x1 + reach && b.z > l.z0 - reach && b.z < l.z1 + reach && b.y > l.y0 - 0.5 && b.y < l.y1 + 0.1);
  if (!l) return false;
  const thinX = l.x1 - l.x0 < l.z1 - l.z0, side = Math.sign(thinX ? (l.x0 + l.x1) / 2 - b.x : (l.z0 + l.z1) / 2 - b.z) || 1;
  const into = wish.speed > 0 ? side * (thinX ? wish.x : wish.z) : 0;
  if (b.onGround && (into < 0.3 || b.y > l.y1 - 0.3)) return false;   // (walking past its foot or its top)
  if (wish.jump) { b.off = 0.4; b.vx = thinX ? -side * 2.5 : 0; b.vz = thinX ? 0 : -side * 2.5; b.vy = 0; return false; }
  const slow = b.crouch ? 0.5 : 1, up = into > 0.3 ? CLIMB * slow : into < -0.3 ? -CLIMB * slow : 0;
  b.onGround = false; b.hang = 0; b.vy = 0;
  const y = Math.min(b.y + up * dt, Math.max(b.y, ceilingAt(b.x, b.z, b.y) - head)), g = meshGround(b.x, b.z, PHYS.radius, b.y + 0.05);
  if (y <= g) { b.y = g; b.onGround = true; b.vx = b.vz = 0; return true; }
  b.y = y;
  // sideways along it, and off its top end onto the floor there
  const k = Math.min(wish.speed, 1.6) * dt, nx = b.x + wish.x * k, nz = b.z + wish.z * k, step = b.y > l.y1 - 0.5 ? PHYS.stepH : 0.05;
  if (wish.speed > 0) { if (!blockedInAir(nx, b.z, b.y, step, head)) b.x = nx; if (!blockedInAir(b.x, nz, b.y, step, head)) b.z = nz; }
  b.vx = wish.speed > 0 ? wish.x * k / dt : 0; b.vz = wish.speed > 0 ? wish.z * k / dt : 0;
  const floor = meshGround(b.x, b.z, PHYS.radius, b.y + step);
  if (floor > b.y - 0.02 && floor <= b.y + step) { b.y = floor; b.onGround = true; }
  return true;
}

// b: {x,y,z,vx,vy,vz,onGround, crouch?; hang, slips, stuck, wall, jam, dodge, last: kept here from step to step}; wish: {x,z (normalised or 0), speed, jump}
// Roof slabs are ceilings: the head (headStand, or headCrouch when b.crouch) never rises through a slab's underside (a jump
// that touches it loses its upward speed: b.bonk = true for that step) and the body cannot move sideways into a slab.
export function moveBody(b, wish, dt) {
  const P = PHYS;
  b.landed = 0; b.bonk = false;
  if (!b.crouch) b.duck = 0;
  const head = b.crouch ? P.headCrouch : P.headStand;
  if (LADDERS.length && climb(b, wish, dt, head)) return;
  const stam = b.stam > 0 ? (b.stam = Math.max(0, b.stam - dt)) / P.stamT : 0;   // 1 right after landing -> 0
  if (b.onGround) {
    const sp = Math.hypot(b.vx, b.vz);
    const ws = wish.speed > 0 ? wish.speed * (1 - P.stamSlow * stam) : 0;   // the speed the player is asking for (after the landing slow)
    if (sp > 0) {
      // Friction never drops below stopSpeed * friction, so a stop is quick. While the player is asking to move SLOWLY (walking or
      // crouching with a slow weapon, a scope, a tag slow: wish below ~2.7 * MOVE m/s) that floor beat the acceleration (accel * wish) and
      // the body hardly started to move at all (wish 1.77 m/s: 0.08 m/s reached). So the floor follows the wish speed there, keeping
      // at least 30% of the acceleration as net push; at 2.7 * MOVE and above (running, walking with a normal weapon) it is unchanged.
      // along: how much of the push goes the way the body moves. Along a wall it is only a part, and the full floor beat it: crouched with the
      // key more than 46 degrees into the wall (Ctrl + A beside one) nothing moved at all.
      const along = b.wall ? (b.vx * wish.x + b.vz * wish.z) / sp : 1;
      const floor = ws > 0 ? Math.min(P.stopSpeed, 0.7 * P.accel / P.friction * ws * (along > 0 ? along : 1)) : P.stopSpeed;
      const drop = Math.max(sp, floor) * P.friction * dt;
      const k = Math.max(sp - drop, 0) / sp; b.vx *= k; b.vz *= k;
    }
    if (ws > 0) accelerate(b, wish.x, wish.z, ws, P.accel, dt);
    if (wish.jump) {
      const fatigue = stam && aShortClimb(b, wish) ? 0 : P.stamJump * stam;
      b.vy = P.jumpV * (1 - fatigue);
      b.onGround = false;
    } else if (b.crouch) b.duck = (b.duck || 0) + dt;
  } else {
    if (b.hang > HANG) { b.hang = 0; slipOff(b, head); }
    if (wish.speed > 0) accelerate(b, wish.x, wish.z, wish.speed, P.airAccel, dt, P.airCap);
    b.vy -= P.gravity * dt;
  }
  const step = b.onGround ? P.stepH : airStep(b);
  const n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vz) * dt / 0.2));
  const sdt = dt / n, blocked = b.onGround ? blockedOnFoot : blockedInAir, x0 = b.x, z0 = b.z;
  const v = Math.hypot(b.vx, b.vz) || 1, wx = wish.speed > 0 ? wish.x : b.vx / v, wz = wish.speed > 0 ? wish.z : b.vz / v;
  b.wall = false;   // (pushing against one, or another player, since the last step)
  if (b.dodge && !(b.onGround && wish.speed > 0)) b.dodge = null;
  const dodged = b.dodge && dodge(b, wish, step, head, dt);
  for (let s = dodged ? n : 0; s < n; s++) {
    const px = b.x, pz = b.z, ux = b.vx, uz = b.vz;
    let hit = false, eased = false;
    const nx = b.x + b.vx * sdt;
    if (!blocked(nx, b.z, b.y, step, head)) b.x = nx; else if (b.onGround && cornerSlide(b, 0, nx, step, Math.abs(b.vx) * sdt, wx, wz)) eased = true; else { b.vx = 0; hit = true; }
    const nz = b.z + b.vz * sdt;
    if (!blocked(b.x, nz, b.y, step, head)) b.z = nz; else if (b.onGround && cornerSlide(b, 1, nz, step, Math.abs(b.vz) * sdt, wx, wz)) eased = true; else { b.vz = 0; hit = true; }
    if (hit) b.wall = true;
    if (hit && !eased && b.onGround && wish.speed > 0) wallSlide(b, px, pz, ux, uz, step, head, wx, wz, sdt, (b.x - px) * wx + (b.z - pz) * wz);
  }
  if (!dodged) {
    if (b.wall && b.onGround && wish.speed > 0 && (b.x - x0) * wx + (b.z - z0) * wz < 0.02 * wish.speed * dt) { if ((b.jam = (b.jam || 0) + dt) > 0.05) {
      b.jam = 0;
      // (once at a place: a step aside that won nothing is not tried again with the same keys, the body would only shake)
      const l = b.last, at = b.x * wx + b.z * wz;
      if ((!l || l.x * wx + l.z * wz < 0.97 || Math.hypot(b.x - l.px, b.z - l.pz) > 1 || at > l.px * wx + l.pz * wz + 0.1) && (b.dodge = findDodge(b, wx, wz, step, head))) b.last = { x: wx, z: wz, px: b.x, pz: b.z };
    } }
    else b.jam = 0;
  }
  // caught inside a wall after all, for a moment already (not just rising past a step): out to the nearest free spot
  if (wish.speed > 0 && b.vy <= 0 && b.x === x0 && b.z === z0 && blockedOnFoot(b.x, b.z, b.y, P.stepH, head)) { if ((b.stuck = (b.stuck || 0) + dt) > 0.1) unstick(b, P.stepH, head); }
  else b.stuck = 0;
  const g = meshGround(b.x, b.z, P.radius, b.y + step);
  if (b.onGround) {
    if (b.y - g > P.stepH) b.onGround = false;
    else { b.hang = b.slips = 0; b.y = g; b.vy = 0; }
  }
  if (!b.onGround) {
    const maxY = Math.min(ceilingAt(b.x, b.z, b.y) - head, bWallRoofLimit(b.x, b.z, P.radius));
    const beforeY = b.y;
    b.y += b.vy * dt;
    if (b.y > maxY) { b.y = Math.max(g, maxY); if (b.vy > 0) b.vy = 0; b.bonk = true; }
    // the head under a sloped face (the arch of a door) stops there: no ceiling, but going on would put the eyes inside it
    else if (b.vy > 0 && blockedInAir(b.x, b.z, b.y, step, head) && !blockedInAir(b.x, b.z, beforeY, step, head)) { b.y = beforeY; b.vy = 0; b.bonk = true; }
    if (b.vy < 0) {
      const bank = steepContact(b.x, b.z, P.radius, beforeY);
      if (bank && bank.y > g && b.y <= bank.y) {
        b.y = bank.y;
        const into = Math.min(0, b.vx * bank.nx + b.vy * bank.ny + b.vz * bank.nz);
        b.vx -= into * bank.nx;
        b.vy = Math.min(0, b.vy - into * bank.ny);
        b.vz -= into * bank.nz;
        b.hang = bank.y >= beforeY - 1e-3 && Math.hypot(b.x - x0, b.z - z0) < 0.05 * dt ? (b.hang || 0) + dt : 0;   // it does not slide: wedged
        return;
      }
    }
    if (b.y <= g) { b.landed = -b.vy; b.y = g; b.vy = 0; b.onGround = true; if (b.landed > 4) b.stam = P.stamT; }   // a jump or a real drop (> 0.4 m), not a step down
  }
}

// Crouch begun in (or just before) a jump: CS pulls the feet up and the view stays where it was. The collision body is
// crouched (moveBody), but eye, hitbox and model stay standing while there is headroom for them.
export const tucked = (b) => !!b.crouch && !b.onGround && (b.duck || 0) < PHYS.duckT && !blockedAt(b.x, b.z, b.y, PHYS.airStepCrouch);

export const eyeHeight = (crouch) => crouch ? PHYS.eyeCrouch : PHYS.eyeStand;

// Fall damage (CS-like, from the landing speed): free up to FALL.safe m/s, FALL.fatal m/s is 100 damage, linear in
// between. Landing speed = sqrt(2 g drop) where drop is the height lost since the feet left the ground (the apex of a
// jump counts), so a flat jump lands at 7.7 m/s and a free drop starts to hurt at 5.3 m (3.9 m when jumped off).
// CS: 580 and 1024 units/s.
export const FALL = { safe: 14.73, fatal: 26 };
export const fallSpeed = (drop) => Math.sqrt(2 * PHYS.gravity * Math.max(0, drop));
export function fallDamage(speed) {
  if (!(speed > FALL.safe)) return 0;
  return Math.min(100, Math.max(1, Math.round((speed - FALL.safe) / (FALL.fatal - FALL.safe) * 100)));
}

// Smoke cloud volume, shared by the sim's sight checks (bots), the client's spotting check and the renderer, so what
// players see matches what bots see. Like a CS smoke it is a blanket that fills from the floor up rather than a ball
// in the air: a vertical cylinder of radius SMOKE.r around the pop point from SMOKE.drop below it (so it also covers
// floor that falls away: stairs, ramps, a step down; it does not pour off a ledge higher than that) up to SMOKE.wall,
// capped by a dome that reaches SMOKE.top above the pop point at the centre. Anything under the terrain is hidden by
// the terrain anyway, so the floor of the volume does not need to follow it; the renderer lays its bottom puffs on
// the actual floor (heightAt, no lower than SMOKE.drop). A deeper drop (2.5 m, filling down ledges) cost the CT bots
// ~8 points of win rate in simtest, so keep it at step / ramp depth.
// s: {x, y, z} with y the floor height where it popped.
// A smoke near the CT passage's deck gets s.dr = SMOKE.deckDrop instead (sim.js smokeDropAt): its floor stays above the passage's 2.3 m roof, so
// a cloud on the deck does not blind the standing eyes in the passage under it. s.dr is in the snapshot, so the client uses the same floor.
export const SMOKE = { r: NADE.smokeRadius * 0.85, wall: 1.5, top: 4.2, drop: 1.4, deckDrop: 0.4 };
export const smokeDrop = (s) => s.dr ?? SMOKE.drop;
export function smokeCeil(s, d) {
  const k = d / SMOKE.r;
  return s.y + SMOKE.wall + (SMOKE.top - SMOKE.wall) * Math.sqrt(Math.max(0, 1 - k * k));
}
// how far (m) the point is inside the volume (> 0 inside, <= 0 outside)
export function smokeDepthAt(s, x, y, z) {
  const d = Math.hypot(x - s.x, z - s.z);
  let k = Math.min(SMOKE.r - d, y - (s.y - smokeDrop(s)), smokeCeil(s, d) - y);
  if (s.holes) for (const h of s.holes) k = Math.min(k, Math.hypot(x - h[0], y - h[1], z - h[2]) - h[3]);
  return k;
}
// An HE blows a hole into a cloud it goes off in or next to, for everyone's eyes (like CS2): open at once, the smoke flows back in from 1.6 s on.
// r: an HE anywhere inside the cloud clears all of it (SMOKE.r to each side of its middle); one up to `reach` m outside clears the side it is on.
// s.holes: [x, y, z, radius now], kept by the sim and sent with the snapshot
export const SMOKE_HOLE = { r: 6.5, reach: 2.5, hold: 1.6, time: 3.2 };
export const smokeHoleRadius = (age) => {
  const H = SMOKE_HOLE, k = Math.max(0, Math.min(1, (H.time - age) / (H.time - H.hold)));
  return H.r * Math.min(1, 0.4 + age / 0.12) * k * k * (3 - 2 * k);
};
// does the segment a -> b pass through the volume (endpoints inside count)?
export function smokeSegBlocks(a, b, s) {
  if (!smokeSegHits(a, b, s)) return false;
  if (!s.holes || !s.holes.length) return true;
  // with a hole in it: is there still a hand's breadth of smoke on the way? Only the part of the way near the cloud counts
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-6, m = ((s.x - a[0]) * dx + (s.y + 1.4 - a[1]) * dy + (s.z - a[2]) * dz) / L;
  const from = Math.max(0, m - 5), to = Math.min(L, m + 5);
  if (to - from < 0.15) return smokeDepthAt(s, a[0] + dx * from / L, a[1] + dy * from / L, a[2] + dz * from / L) > 0;
  for (let d = from + 0.075, n = 0; d < to; d += 0.15) { const k = d / L; if (smokeDepthAt(s, a[0] + dx * k, a[1] + dy * k, a[2] + dz * k) > 0 && ++n > 1) return true; }
  return false;
}
function smokeSegHits(a, b, s) {
  const { r, wall, top } = SMOKE, drop = smokeDrop(s);
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], fx = a[0] - s.x, fz = a[2] - s.z;
  // 1) clip to the infinite vertical cylinder
  const A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - r * r;
  let lo = 0, hi = 1;
  if (A < 1e-9) { if (C > 0) return false; }
  else {
    const disc = B * B - 4 * A * C;
    if (disc < 0) return false;
    const q = Math.sqrt(disc);
    lo = Math.max(0, (-B - q) / (2 * A)); hi = Math.min(1, (-B + q) / (2 * A));
    if (lo > hi) return false;
  }
  // 2) the straight-walled part: floor (pop height - drop) .. pop height + wall
  const y0 = s.y - drop, y1 = s.y + wall;
  if (Math.abs(dy) < 1e-9) { if (a[1] >= y0 && a[1] <= y1) return true; }
  else {
    let ta = (y0 - a[1]) / dy, tb = (y1 - a[1]) / dy;
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    if (Math.max(lo, ta) <= Math.min(hi, tb)) return true;
  }
  // 3) the dome: an ellipsoid (radius r, half-height top - wall) centred at pop height + wall; its lower half lies
  // inside the straight-walled part, so testing the whole ellipsoid is exact. Scale y to make it a sphere.
  const k = r / (top - wall), fy = (a[1] - y1) * k, sy = dy * k;
  const L = A + sy * sy || 1e-9;
  const t = Math.max(0, Math.min(1, -(fx * dx + fy * sy + fz * dz) / L));
  const px = fx + dx * t, py = fy + sy * t, pz = fz + dz * t;
  return px * px + py * py + pz * pz <= r * r;
}
// smokes block sight once they have bloomed and until they start to break up (the renderer's fade-in / fade-out
// brackets these): age = seconds since the pop, left = seconds until it is gone
export const smokeSolid = (age, left) => age >= 0.8 && left >= 1.5;

// The floor of a grenade at height y: never the roof over a ceiling it touches from below, nor the top of a railing or grille it flies through
const floorUnder = (x, z, refY) => { const y = meshFloor(x, z, refY + STEP_HEIGHT); return Number.isFinite(y) ? y : standHeight(x, z, refY); };
export function nadeFloor(x, y, z) {
  const g = floorUnder(x, z, y - NADE.radius + 0.025);
  return g > y && meshRayBlocked(x, y, z, 0, 1, 0, g - y + 0.01, 1) ? floorUnder(x, z, y - STEP_HEIGHT) : g;
}

// Grenade projectile step: gravity, bounces off the map mesh, comes to rest on floors.
// n: {x,y,z,vx,vy,vz,rest}. Returns the strongest impact this step ({spd, ny}) or null.
export function stepNade(n, dt) {
  if (n.rest) return null;
  const R = NADE.radius;
  let impact = null, t = dt;
  const x0 = n.x, y0 = n.y, z0 = n.z;
  n.vy -= NADE.gravity * dt;
  for (let k = 0; k < 4 && t > 1e-5; k++) {
    const s = Math.hypot(n.vx, n.vy, n.vz);
    if (s < 1e-4) break;
    const dist = s * t, dx = n.vx / s, dy = n.vy / s, dz = n.vz / s;
    const h = raycast(n.x, n.y, n.z, dx, dy, dz, dist + R);
    if (!h) { n.x += n.vx * t; n.y += n.vy * t; n.z += n.vz * t; break; }
    const go = Math.max(0, Math.min(dist, h.t - R));
    n.x += dx * go; n.y += dy * go; n.z += dz * go;
    t -= go / s;
    const vn = n.vx * h.nx + n.vy * h.ny + n.vz * h.nz;
    if (vn >= 0) continue;
    // reflect: normal part loses energy (bounce), tangential part loses some to friction
    const tx = n.vx - vn * h.nx, ty = n.vy - vn * h.ny, tz = n.vz - vn * h.nz;
    const nb = -vn * NADE.bounce, fr = NADE.friction;
    n.vx = tx * fr + nb * h.nx; n.vy = ty * fr + nb * h.ny; n.vz = tz * fr + nb * h.nz;
    if (!impact || -vn > impact.spd) impact = { spd: -vn, ny: h.ny };
    if (h.ny > 0.7 && Math.hypot(n.vx, n.vy, n.vz) < 1.0) { n.vx = n.vy = n.vz = 0; n.rest = true; break; }
  }
  // never sink into the floor (skip if we somehow ended up inside a wall column)
  const g = nadeFloor(n.x, n.y, n.z);
  if (n.y < g + R + 0.01 && g - n.y < 0.6 && n.vy <= 0.5) {
    // touching down through this clamp (the ray missed a grazing floor) is still a floor impact, however shallow,
    // and wins over a wall hit in the same step: molotovs burst on it
    if (n.air) { n.air = false; impact = { spd: Math.max(-n.vy, impact ? impact.spd : 0), ny: 1 }; }
    n.y = Math.max(n.y, g + R); if (n.vy < 0) n.vy = 0;
    // rolling along the floor: friction until it stops
    const sp = Math.hypot(n.vx, n.vz);
    if (sp < 0.3) { n.vx = n.vy = n.vz = 0; n.rest = true; }
    else { const k = Math.max(0, sp - (4 + 3 * sp) * dt) / sp; n.vx *= k; n.vz *= k; }   // rolling drag grows with speed: a landed grenade skids ~2 m, not 10+
  } else if (n.y > g + R + 0.01) n.air = true;   // airborne: the next floor touch counts as an impact
  // wedged between two faces, no floor under it: it lies there
  n.still = Math.hypot(n.x - x0, n.y - y0, n.z - z0) < 0.05 * dt ? (n.still || 0) + dt : 0;
  if (n.still > 0.3) { n.vx = n.vy = n.vz = 0; n.rest = true; }
  return impact;
}

export function dirFromAngles(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
export function anglesFromDir(dx, dy, dz) {
  return [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Hitboxes: the capsules of body.js, turned with the player (q: { pos, yaw, crouch, vel or run (is it running?) }).
// hitboxes(q) = the points the bots aim at and hide: the head's centre (straight over the feet, standing or crouched) and radius,
// the shoulder line and the half-width of the torso.
export function hitboxes(q) {
  const cr = q.crouch;
  return { headY: q.pos.y + (cr ? HEAD_Y.crouch : HEAD_Y.stand), headR: cr ? HEAD_R * CROUCH_BODY / BODY : HEAD_R, top: q.pos.y + (cr ? 0.84 * CROUCH_BODY : 1.5 * BODY), half: 0.33 * BODY };
}
// The nearest hitbox the ray enters within maxT: { t, part: 'head' | 'chest' | 'stomach' | 'legs' }, or null.
export function hitPlayer(q, o, d, maxT) {
  const x = o[0] - q.pos.x, y = o[1] - q.pos.y, z = o[2] - q.pos.z;
  // the whole body fits a sphere of radius R around its middle
  const R = 1.1 * BODY, my = y - 0.93 * BODY, m = -(x * d[0] + my * d[1] + z * d[2]);
  if (m < -R || m - R > maxT || x * x + my * my + z * z - m * m > R * R) return null;
  const s = Math.sin(q.yaw || 0), c = Math.cos(q.yaw || 0);
  const lx = x * c - z * s, lz = x * s + z * c, dx = d[0] * c - d[2] * s, dz = d[0] * s + d[2] * c;
  const run = q.run ?? (q.vel ? Math.hypot(q.vel.x, q.vel.z) > RUN_SPEED : false);
  let best = null;
  for (const cap of q.crouch ? HITBOX.crouch : run ? HITBOX.run : HITBOX.stand) {
    const t = rayCapsule(lx, y, lz, dx, d[1], dz, cap);
    if (t >= 0 && t < (best ? best.t : maxT)) best = { t, part: cap[0] };
  }
  return best;
}

// Find the exit face of the hit surface within the weapon's penetration budget.
export function penetrate(hit, dir, budget) {
  if (!hit.density || hit.ny < -0.7 || !(budget > 0)) return null;
  const [dx, dy, dz] = dir;
  const limit = budget / hit.density;
  const exit = meshRaycast(hit.x, hit.y, hit.z, dx, dy, dz, limit, -1, 0.001);
  if (!exit) return null;
  const obstruction = meshRaycast(hit.x, hit.y, hit.z, dx, dy, dz, exit.t - 0.001, 1, 0.001);
  if (obstruction) return null;
  return { ...exit, len: exit.t, cost: hit.density * exit.t };
}

// Player-vs-player collision: bodies are upright cylinders (PHYS.radius, stand / crouch height). After a move,
// pushOutOfBodies moves b out of every other body it overlaps (horizontally, where their heights overlap) and drops
// the velocity heading into it, so nobody walks through another player's model. A push the world would block is
// skipped (no shoving a player into a wall). others: [{x, y, z, crouch}] (b itself must not be in the list).
export function pushOutOfBodies(b, others) {
  const P = PHYS, min = P.radius * 2;
  const hb = b.crouch ? P.headCrouch : P.headStand;
  for (const o of others) {
    const ho = o.crouch ? P.headCrouch : P.headStand;
    if (b.y >= o.y + ho - 0.05 || o.y >= b.y + hb - 0.05) continue;   // one is above the other
    let dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz);
    if (d >= min) continue;
    const push = min - d;
    if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }   // exactly stacked: any direction
    const nx = b.x + dx * push, nz = b.z + dz * push;
    const step = b.onGround ? P.stepH : airStep(b);
    if (!blockedAt(nx, nz, b.y, step, P.radius, hb)) { b.x = nx; b.z = nz; }
    const into = b.vx * dx + b.vz * dz;
    if (into < 0) { b.vx -= into * dx; b.vz -= into * dz; b.wall = true; }
  }
}
