// AK-47: the user's template (ref/OneDrive_1_11-6-2026/ak-47.js) in our conventions. The template is written in its
// own units (about 4.4 per metre), so the kit scales it by SCALE; the origin is the pistol grip, 6.5 cm below the
// bore line like the other guns (the hand goes there in third person). ~0.90 m overall, like the real rifle.
//
// userData contract (see GUN_STYLE.md): bolt = the bolt carrier with its right-hand charging handle (the draw and the
// empty reload pull it, every shot cycles it), mag = the curved 30-round magazine (rocks in from the front),
// fore = support-hand point on the handguard, grip = right-hand block, muzzle = tip of the slant brake.
import { glbParts, hasGlb } from './glb.js';
import { makeKit, palette } from './geom.js';

const SCALE = 0.225;                       // metres per template unit
const GRIP = [0, -0.297, 0.493];           // the template's grip point
const ORIGIN = [0, GRIP[1] + 0.065 / SCALE, GRIP[2]];

// view model: [x, y, z] replaces the rifle base pose of viewmodel.js, rot is added (radians); both optional
export const view = hasGlb('ak47') ? { pos: [0.185, -0.17, -0.44] } : { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };

function magazine(M, { graphite, edge }, hq) {
  M.profile(graphite, [[-0.19, 0.13], [0.185, 0.105], [0.152, -0.257], [0.051, -0.526], [-0.107, -0.735],
    [-0.283, -0.864], [-0.573, -0.631], [-0.411, -0.516], [-0.294, -0.358], [-0.211, -0.146]], 0.222, 0, 0.013);
  M.profile(edge, [[-0.576, -0.621], [-0.274, -0.857], [-0.297, -0.891], [-0.605, -0.648]], 0.239);
  M.fine(() => {
    for (const side of [-1, 1]) {
      for (const offset of [-0.085, 0.008, 0.101]) {
        M.profile(edge, [[offset - 0.032, -0.08], [offset + 0.004, -0.08], [offset - 0.031, -0.286],
          [offset - 0.119, -0.471], [offset - 0.267, -0.645], [offset - 0.381, -0.738], [offset - 0.410, -0.715],
          [offset - 0.294, -0.625], [offset - 0.151, -0.448], [offset - 0.067, -0.274]], 0.012, side * 0.108, 0.004);
      }
    }
  });
}

export function build(g, hq) {
  const m = glbParts(g, 'ak47', hq);
  if (m) return {
    mag: m.mag, bolt: m.bolt, muzzle: [0, 0.021, -0.65], eject: [0.03, 0.05, -0.17], fore: [0, 0.018, -0.33],
    ud: { grip: { y: -0.065, z: 0, rx: -0.3, w: 0.03, h: 0.095, d: 0.045 }, foreR: 0.026, magHand: [-0.01, -0.06, -0.02] },
  };
  const K = makeKit(g, { hq, k: SCALE, origin: ORIGIN });
  const P = palette(hq), { steel, graphite, edge, rubber, inset } = P;
  const wood = P.M('#774123', 'wood'), laminate = P.M('#4d271d', 'wood');

  // receiver, dust cover, pistol grip, trigger guard, mag well
  K.profile(steel, [[-0.64, 0.152], [0.637, 0.152], [0.66, -0.037], [0.535, -0.113], [-0.565, -0.156], [-0.645, -0.08]], 0.257, 0, 0.011);
  K.profile(graphite, [[-0.60, 0.141], [-0.52, 0.244], [-0.43, 0.286], [0.39, 0.285], [0.531, 0.251], [0.623, 0.155]], 0.242, 0, 0.025);
  K.profile(rubber, [[0.364, -0.121], [0.55, -0.108], [0.586, -0.199], [0.733, -0.512], [0.677, -0.572], [0.471, -0.511], [0.407, -0.346], [0.326, -0.194]], 0.174, 0, 0.014);
  K.fine(() => K.tube(edge, [[0, -0.142, 0.252], [0, -0.199, 0.246], [0, -0.238, 0.176], [0, -0.234, 0.115]], 0.014));
  K.profile(graphite, [[-0.115, -0.131], [-0.057, -0.261], [0.056, -0.305], [0.281, -0.296], [0.354, -0.177],
    [0.379, -0.189], [0.305, -0.326], [0.043, -0.339], [-0.085, -0.283], [-0.14, -0.153]], 0.105);
  K.box(graphite, 0.286, 0.049, 0.387, 0, -0.145, -0.371, 0.012);
  for (const side of [-1, 1]) {
    K.fine(() => {
      for (const [z, y, radius] of [[-0.565, 0.019, 0.028], [-0.444, -0.078, 0.023], [-0.201, -0.051, 0.013], [0.43, -0.023, 0.026], [0.53, 0.057, 0.02]]) {
        K.cylinder(edge, radius, radius, 0.015, side * 0.133, y, z, 'x', 14);
        K.cylinder(graphite, radius * 0.55, radius * 0.55, 0.018, side * 0.139, y, z, 'x', 12);
      }
      for (let i = 0; i < 6; i++) K.box(graphite, 0.012, 0.011, 0.128, side * 0.087, -0.232 - i * 0.041, 0.468 + i * 0.015, 0.003).rotation.x = 0.22;
    });
    K.box(graphite, 0.013, 0.054, 0.361, side * 0.13, 0.037, -0.345, 0.006).rotation.x = -0.025;
  }
  K.profile(edge, [[0.056, 0.007], [0.083, 0.046], [0.496, 0.085], [0.52, 0.051], [0.48, 0.026], [0.151, 0.01]], 0.025, 0.143);   // selector
  K.box(inset, 0.017, 0.083, 0.471, 0.123, 0.182, -0.091, 0.008);

  // bolt carrier + charging handle (right side): the animated `bolt`. Its group origin is the handle knob, so the
  // draw / reload hand lands on the handle and the carrier slides back with it (children keep template coordinates)
  const C = K.group(0.231, 0.191, 0.084, { abs: true });
  C.box(edge, 0.023, 0.058, 0.375, 0.131, 0.181, -0.119, 0.008);
  C.box(steel, 0.082, 0.047, 0.085, 0.169, 0.181, 0.073, 0.011);
  C.box(edge, 0.066, 0.047, 0.052, 0.231, 0.191, 0.084, 0.012);

  // wooden stock + butt plate, laminate inlays, handguard
  K.profile(wood, [[0.593, 0.143], [0.665, 0.182], [1.528, 0.073], [1.567, 0.021], [1.541, -0.35],
    [1.478, -0.39], [1.08, -0.241], [0.866, -0.143], [0.632, -0.104]], 0.246, 0, 0.023);
  K.profile(graphite, [[1.51, 0.077], [1.573, 0.073], [1.595, 0.035], [1.572, -0.339], [1.544, -0.399], [1.496, -0.391]], 0.269, 0, 0.009);
  for (const side of [-1, 1]) {
    K.profile(laminate, [[0.688, 0.04], [0.955, -0.015], [1.29, -0.073], [1.24, -0.10], [0.933, -0.056], [0.701, 0.005]], 0.011, side * 0.122, 0.004);
  }
  K.fine(() => K.cylinder(edge, 0.036, 0.036, 0.03, 0, -0.234, 1.368, 'y', 16));
  K.profile(wood, [[-1.379, 0.115], [-1.337, 0.158], [-0.676, 0.16], [-0.606, 0.101], [-0.629, -0.092],
    [-0.741, -0.146], [-1.229, -0.124], [-1.349, -0.078]], 0.259, 0, 0.026);
  K.profile(wood, [[-1.363, 0.216], [-1.31, 0.265], [-0.726, 0.26], [-0.663, 0.207], [-0.705, 0.148], [-1.324, 0.154]], 0.195, 0, 0.02);
  for (const side of [-1, 1]) {
    for (const y of [-0.016, 0.048]) K.box(laminate, 0.012, 0.023, 0.408, side * 0.129, y, -0.987, 0.009);
  }
  K.box(steel, 0.268, 0.267, 0.067, 0, 0.015, -1.362, 0.013);
  K.box(graphite, 0.182, 0.063, 0.187, 0, 0.26, -0.638, 0.012);
  K.box(edge, 0.135, 0.031, 0.153, 0, 0.306, -0.648, 0.006).rotation.x = 0.12;

  // barrel, gas tube, front sight, slant muzzle brake
  K.cylinder(steel, 0.044, 0.047, 0.962, 0, 0.064, -1.817);
  K.cylinder(graphite, 0.054, 0.055, 0.392, 0, 0.176, -1.51);
  K.profile(steel, [[-1.675, 0.053], [-1.616, 0.215], [-1.569, 0.223], [-1.525, 0.181], [-1.547, 0.052]], 0.133);
  K.cylinder(edge, 0.062, 0.063, 0.073, 0, 0.064, -1.661);
  K.profile(graphite, [[-2.137, 0.052], [-2.105, 0.107], [-2.079, 0.298], [-2.026, 0.299], [-1.998, 0.21], [-1.995, 0.052]], 0.107);
  for (const x of [-0.055, 0.055]) K.box(steel, 0.024, 0.09, 0.082, x, 0.323, -2.061, 0.009);
  K.fine(() => K.box(edge, 0.021, 0.042, 0.028, 0, 0.33, -2.063, 0.004));
  K.cylinder(graphite, 0.064, 0.065, 0.165, 0, 0.064, -2.318);
  K.cylinder(edge, 0.065, 0.061, 0.029, 0, 0.064, -2.406);
  K.cylinder(inset, 0.032, 0.032, 0.004, 0, 0.064, -2.423);

  // magazine: a group at the mag-well (it moves along magDir, rocks about its top, is cloned when dropped)
  const Mg = K.group(0, -0.177, -0.375);
  magazine(Mg, P, hq);
  const magHand = [-0.01, (-0.39 + 0.177) * SCALE, -0.01];   // on the front-left of the mag, a third of the way down

  const fore = K.pt(0, 0.06, -1.007); fore[1] -= 0.012;
  const gp = K.pt(...GRIP);
  return {
    mag: Mg.obj, bolt: C.obj,
    muzzle: K.pt(0, 0.064, -2.46), eject: K.pt(0.17, 0.189, -0.078), fore,
    ud: {
      grip: { y: gp[1], z: gp[2], rx: -0.38, w: 0.036, h: 0.084, d: 0.05 },
      magHand,   // support-hand point relative to the mag (arrays become Vector3 in buildGun)
    },
  };
}
