// The karambit's hold and its attacks, as poses of the knife in view: p / q = the gun group (the fist is on it) in camera
// space, a = the way the right forearm goes from the wrist, in gun space (so in every pose, and between two of them, it stays
// where a wrist can bend). Fitted to CS2's frames (where the ring, the fist, the blade tip and the forearm are on that screen)
// within a wrist's limits: bent at most 28 deg to the little finger's side and 26 deg back. The straight wrist is
// a = [-0.195, 0.14, 0.971]. A move is a list of [seconds, pose]; it starts from wherever the knife is when the button goes down.
import * as THREE from 'three';

const P = (p, q, a) => ({ p: new THREE.Vector3(...p), q: new THREE.Quaternion(...q).normalize(), a: new THREE.Vector3(...a) });
const REST = P([0.08, -0.111, -0.341], [-0.0132, -0.1245, 0.7187, 0.6839], [-0.208, -0.293, 0.933]);   // palm down, the ring to the left, the blade out to the right
// forehand, palm down, right to left
const R0 = P([0.145, -0.078, -0.342], [0.0881, -0.296, 0.7478, 0.5877], [-0.061, -0.341, 0.938]);
const R1 = P([-0.026, -0.071, -0.346], [0.4213, -0.1299, 0.693, 0.5704], [-0.006, -0.338, 0.941]);
const R2 = P([-0.231, -0.101, -0.315], [0.5218, 0.1309, 0.6176, 0.5737], [0.231, -0.138, 0.963]);
// backhand, palm up, left to right
const L0 = P([-0.156, -0.112, -0.331], [-0.0778, 0.344, -0.7115, 0.6078], [-0.207, -0.341, 0.917]);
const L1 = P([0.068, -0.034, -0.308], [0.3166, 0.1877, -0.6264, 0.6871], [-0.216, -0.341, 0.915]);
const L2 = P([0.245, -0.059, -0.285], [0.5761, -0.188, -0.3828, 0.6973], [-0.364, 0.124, 0.923]);
// heavy, fitted to CS:GO's own frames (karambit, right click): the fist drops out of view and waits there a moment, drives up, ring
// first, the blade hooking to the left, leaves the screen at the top right, hangs there, then sinks back turning palm down
const S1 = P([0.1339, -0.083, -0.2886], [0.0043, -0.1429, 0.0589, 0.988], [-0.0703, 0.2272, 0.9713]);      // the ring comes into view
const S2 = P([0.1167, 0.011, -0.259], [0.1274, -0.0021, -0.0508, 0.9905], [-0.3021, 0.0002, 0.9533]);      // the fist at the height of the crosshair
const S3 = P([0.1148, 0.1208, -0.2645], [0.3615, 0.1587, -0.024, 0.9185], [-0.3963, -0.1498, 0.9058]);
const S4 = P([0.1574, 0.1616, -0.2651], [0.5671, 0.1164, 0.0687, 0.8125], [-0.2928, 0.037, 0.9555]);
const S5 = P([0.1718, 0.1857, -0.2532], [0.646, 0.01, 0.1245, 0.7531], [-0.1891, 0.144, 0.9714]);          // the highest
const S6 = P([0.1667, 0.1491, -0.2455], [0.6133, 0.0107, 0.1128, 0.7817], [-0.2129, 0.1272, 0.9687]);
const S7 = P([0.1633, 0.1071, -0.2521], [0.4952, -0.0203, 0.0335, 0.8679], [-0.2137, 0.1246, 0.9689]);
const S8 = P([0.1531, 0.0692, -0.2307], [0.388, -0.1201, -0.007, 0.9138], [-0.1705, 0.1578, 0.9727]);
const S9 = P([0.1417, 0.0192, -0.2363], [0.2124, -0.2058, -0.0024, 0.9553], [-0.0655, 0.2288, 0.9713]);

// a pose moved across the screen (the way in and out of view)
const shift = (a, x, y) => { return { p: a.p.clone().add(new THREE.Vector3(x, y, 0)), q: a.q, a: a.a }; };
const LOW = shift(REST, 0, -0.2);   // below the screen, on the way back up
export const MOVES = {
  slashR: [[0.05, R0], [0.1, R1], [0.15, R2], [0.22, shift(R2, -0.17, -0.13)], [0.38, LOW], [0.62, REST]],
  slashL: [[0.035, shift(L0, 0, -0.17)], [0.075, L0], [0.12, L1], [0.165, L2], [0.23, shift(L2, 0.19, -0.08)], [0.38, LOW], [0.62, REST]],
  // (the wait at the bottom lasts until 0.19 s; the hit lands at WEAPONS.knife.heavy.windup, as the blade comes up)
  stab: [[0.12, shift(S1, -0.012, -0.095)], [0.19, shift(S1, -0.012, -0.105)], [0.222, S1], [0.257, S2], [0.285, S3], [0.315, S4], [0.375, S5], [0.55, S6], [0.65, S7], [0.74, S8], [0.83, S9], [1.08, REST]],
};

const pose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3() });
const copy = (to, a) => { to.p.copy(a.p); to.q.copy(a.q); to.a.copy(a.a); return to; };

// the move to hand viewmodel.js as this.melee
export function swing(vm, name) {
  const keys = [[0, copy(pose(), vm.ks?.cur || REST)], ...MOVES[name]];
  return { t: 0, dur: keys[keys.length - 1][0], name, keys };
}

// smooth through the keys without overshooting them (monotone cubic per component; a key held twice stands still)
function spline(keys, i, u, h, f, out) {
  const slope = (j, c) => (keys[j + 1][1][f][c] - keys[j][1][f][c]) / (keys[j + 1][0] - keys[j][0]);
  const tan = (j, c) => { if (j === 0 || j === keys.length - 1) return 0; const a = slope(j - 1, c), b = slope(j, c); return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b); };
  const u2 = u * u, u3 = u2 * u;
  for (const c of ['x', 'y', 'z']) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][1][f][c] + (u3 - 2 * u2 + u) * h * tan(i, c) + (3 * u2 - 2 * u3) * keys[i + 1][1][f][c] + (u3 - u2) * h * tan(i + 1, c);
}

const V = new THREE.Vector3(), Q = new THREE.Quaternion();
// once a frame, after the pose is built (holder = REST plus sway, bob, draw, landing ...): the difference between the move's
// pose and REST goes on top; arms.js aims the forearm (ks.cur.a)
export function swingPose(vm) {
  const ks = vm.ks ||= { cur: copy(pose(), REST) }, m = vm.melee, c = ks.cur, h = vm.holder;
  if (m && m.keys) {
    const K = m.keys, t = Math.min(m.t, m.dur); let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const len = K[i + 1][0] - K[i][0], u = Math.max(0, Math.min(1, (t - K[i][0]) / len));
    spline(K, i, u, len, 'p', c.p); spline(K, i, u, len, 'a', c.a);
    c.q.slerpQuaternions(K[i][1].q, K[i + 1][1].q, i === K.length - 2 ? u * u * (3 - 2 * u) : u);
  } else copy(c, REST);
  h.position.add(V.copy(c.p).sub(REST.p));
  h.quaternion.premultiply(Q.copy(REST.q).invert().premultiply(c.q));
}

// view settings of the resting pose (viewmodel.js adds HOLD.knife to view.pos)
export function restView(hold) {
  const r = new THREE.Euler().setFromQuaternion(REST.q, 'XYZ');
  return { pos: [REST.p.x - hold[0], REST.p.y - hold[1], REST.p.z - hold[2]], rot: [r.x, r.y, r.z] };
}
// the elbow the draw flourish turns the arm about (holder space, unscaled): down the forearm from the wrist
export const restElbow = (wrist) => wrist.clone().addScaledVector(REST.a, 0.24);
