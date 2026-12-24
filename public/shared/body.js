// The character rig, shared by the drawn model (client/models.js) and the hitboxes (physics.js): both are built from the same
// joints, so what is seen is what can be hit. Metres, feet at the origin, facing -z, x to the right (three.js axes).
// The rig is a 1.83 m figure; the game draws and hits it BODY times as big (model, capsules, eyes, everything measured on a body),
// because at the map's real scale a life-size one is too small a target. RIG lengths are before that scale, HITBOX / HEAD_* after it.
// (1.5 is about the limit: at 1.6 the nav grid starts to lose the low passages)
export const BODY = 1.5;
// A crouched body is drawn and hit CROUCH_BODY times as big: with the low pose below, the cap stays under a 64-unit crate (1.63 m).
export const CROUCH_BODY = 1.35;
// Running speeds are this many times the CS figures: a body BODY times as big covers as many body lengths per second (and the
// ground passes by its higher eyes as fast) as in CS. Everything that is a speed goes by it: weapons.js, physics.js, the bots' timings.
export const MOVE = BODY;
export const RIG = {
  ANKLE: 0.07, LEG1: 0.43, LEG2: 0.38, HIP_X: 0.12, SPLAY: 0.07,   // ankle height, thigh / shin length, hip joints, legs apart (rad)
  SH_X: 0.28, SH_Y: 0.55, ARM1: 0.31, ARM2: 0.30, NECK: 0.66,     // shoulders and neck above the hips, upper arm / elbow to hand
  CROUCH_HIP: 0.28, CROUCH_LEAN: 0.5,                              // crouch: hip height, torso lean
  CROUCH_TH: 1.4, KNEEL: 0.33,                                    // crouch: thigh angle; kneeling: left thigh up, right one down by KNEEL
};
// how much thicker than a bare figure the geared-up body is (torso and limbs, sideways and in depth): model parts and capsules
export const BULK = 1.12;
export const STAND_HIP = RIG.ANKLE + RIG.LEG1 + RIG.LEG2;
// the knee bend that puts the ankle at its standing height under hips at height hip, for a thigh swung forward by th
export const kneeBend = (th, hip) => th + Math.acos(Math.max(-1, Math.min(1, (hip - RIG.ANKLE - RIG.LEG1 * Math.cos(th)) / RIG.LEG2)));
// the hips move back as the torso leans, which keeps the head over the feet (and over the eyes the camera and the bots use)
export const hipBack = (crouch) => RIG.NECK * Math.sin(RIG.CROUCH_LEAN) * crouch;

// two-bone arm: shoulder at (side * SH_X, SH_Y, 0), hand centre at (tx, ty, tz) in torso space (clamped to the arm's reach); the
// elbow points down, outwards and a bit back. out: elbow x, y, z then hand x, y, z, relative to the shoulder.
export function armJoints(side, tx, ty, tz, out) {
  const { ARM1, ARM2 } = RIG;
  let dx = tx - side * RIG.SH_X, dy = ty - RIG.SH_Y, dz = tz, d = Math.hypot(dx, dy, dz);
  const maxD = (ARM1 + ARM2) * 0.985, minD = 0.15;
  if (d < 1e-4) { dx = 0; dy = -minD; dz = 0; d = minD; }
  else if (d < minD) { const k = minD / d; dx *= k; dy *= k; dz *= k; d = minD; }
  else if (d > maxD) { const k = maxD / d; dx *= k; dy *= k; dz *= k; d = maxD; }
  const ux = dx / d, uy = dy / d, uz = dz / d;
  const a = (ARM1 * ARM1 - ARM2 * ARM2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ARM1 * ARM1 - a * a));
  let px = side * 0.6, py = -1, pz = 0.5;
  const dp = px * ux + py * uy + pz * uz;
  px -= dp * ux; py -= dp * uy; pz -= dp * uz;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-4) { px = side; py = 0; pz = 0; pl = 1; }
  px /= pl; py /= pl; pz /= pl;
  out[0] = ux * a + px * h; out[1] = uy * a + py * h; out[2] = uz * a + pz * h;
  out[3] = dx; out[4] = dy; out[5] = dz;
  return out;
}

// ---- hitboxes: capsules like CS:GO's (head, neck, chest, stomach, pelvis, arms, legs), one set standing, one on the run (the
// legs in mid-stride) and one crouched, all with a rifle at the shoulder. [part, ax, ay, az, bx, by, bz, radius]; arms and neck count as chest.
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const HEAD_R = 0.16 * BODY;
function capsules(cr, run = 0) {
  const lean = -RIG.CROUCH_LEAN * cr, hip = [0, cr ? RIG.CROUCH_HIP : STAND_HIP, hipBack(cr)], out = [], size = cr ? CROUCH_BODY : BODY;
  const add = (part, a, b, r) => out.push([part, ...[...a, ...b, r].map(v => v * size)]);
  const T = (x, y, z) => plus(hip, rotX([x, y, z], lean));   // torso space -> body space
  // (the head keeps 0.6 of the lean out of its own axis: it looks ahead, models.js turns it the same way)
  const H = (y) => plus(T(0, RIG.NECK, 0), rotX([0, y, 0], lean * 0.4));
  add('head', H(0.11), H(0.18), HEAD_R / BODY);
  add('chest', T(0, 0.58, 0), T(0, RIG.NECK + 0.02, 0), 0.08);          // neck
  add('chest', T(-0.13 * BULK, 0.49, 0), T(0.13 * BULK, 0.49, 0), 0.135 * BULK);
  add('chest', T(-0.1 * BULK, 0.35, 0), T(0.1 * BULK, 0.35, 0), 0.15 * BULK);
  add('stomach', T(-0.085 * BULK, 0.19, 0), T(0.085 * BULK, 0.19, 0), 0.145 * BULK);
  add('stomach', T(-0.08 * BULK, 0.02, 0), T(0.08 * BULK, 0.02, 0), 0.145 * BULK);            // pelvis
  const hand = { 1: [0.14, RIG.SH_Y - 0.12, -0.08], '-1': [0.11, RIG.SH_Y - 0.085, -0.38] };
  for (const s of [-1, 1]) {
    // (the aim group cancels the torso's lean, so the hands stay level with the eyes' direction)
    const h = plus([0, RIG.SH_Y, 0], rotX(plus(hand[s], [0, -RIG.SH_Y, 0]), -lean)), j = armJoints(s, ...h, []);
    const sh = [s * RIG.SH_X, RIG.SH_Y, 0], el = plus(sh, j.slice(0, 3)), ha = plus(sh, j.slice(3, 6));
    add('chest', T(...sh), T(...el), 0.068 * BULK);
    add('chest', T(...el), T(...ha), 0.055 * BULK);
    const th = cr * (RIG.CROUCH_TH - s * RIG.KNEEL) - run * s * 0.36, kn = cr ? kneeBend(th, hip[1]) : run * 0.3;
    const leg = v => plus(plus(hip, [s * RIG.HIP_X, 0, 0]), rotX(rotZ(v, s * RIG.SPLAY), th));
    const knee = [0, -RIG.LEG1, 0], shin = a => plus(knee, rotX(a, -kn));
    add('legs', leg([0, -0.06, 0]), leg(knee), 0.095 * BULK);
    add('legs', leg(knee), leg(shin([0, -RIG.LEG2, 0])), 0.08 * BULK);
    const ankle = leg(shin([0, -RIG.LEG2, 0]));
    add('legs', plus(ankle, [0, -0.015, 0.03]), plus(ankle, [0, -0.015, -0.15]), 0.055 * BULK);   // foot, flat on the floor
  }
  return out;
}
const STAND = capsules(0);
// (moving: the legs swing through the standing pose, so its leg capsules stay part of the set)
export const HITBOX = { stand: STAND, run: [...capsules(0, 1), ...STAND.filter(c => c[0] === 'legs')], crouch: capsules(1) };
export const RUN_SPEED = 2 * MOVE;   // m/s from which the running set is used
export const HEAD_Y = { stand: (HITBOX.stand[0][2] + HITBOX.stand[0][5]) / 2, crouch: (HITBOX.crouch[0][2] + HITBOX.crouch[0][5]) / 2 };

// ray (origin o, unit direction d) against a capsule; the distance to the entry point (0 inside), or -1
export function rayCapsule(ox, oy, oz, dx, dy, dz, c) {
  const bax = c[4] - c[1], bay = c[5] - c[2], baz = c[6] - c[3], r = c[7];
  const oax = ox - c[1], oay = oy - c[2], oaz = oz - c[3];
  const baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz, baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = dx * oax + dy * oay + dz * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
  const k = Math.max(0, Math.min(1, baoa / baba));   // starting inside?
  if (oaoa - 2 * k * baoa + k * k * baba <= r * r) return 0;
  const a = baba - bard * bard, b = baba * rdoa - baoa * bard, cc = baba * oaoa - baoa * baoa - r * r * baba;
  let h = b * b - a * cc, y = baoa;
  if (a > 1e-9) {
    if (h < 0) return -1;
    const t = (-b - Math.sqrt(h)) / a;
    y = baoa + t * bard;
    if (y > 0 && y < baba) return t > 0 ? t : -1;
  }
  const e = y <= 0, qx = e ? oax : ox - c[4], qy = e ? oay : oy - c[5], qz = e ? oaz : oz - c[6];
  const b2 = dx * qx + dy * qy + dz * qz, c2 = qx * qx + qy * qy + qz * qz - r * r;
  h = b2 * b2 - c2;
  if (h <= 0) return -1;
  const t = -b2 - Math.sqrt(h);
  return t > 0 ? t : -1;
}
