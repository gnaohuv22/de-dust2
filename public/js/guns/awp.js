// AWP: the user's template (ref/OneDrive_1_11-6-2026/awp.js) in our conventions (see ak47.js for the scale and origin),
// with the barrel LENGTHENED: the template rifle was 1.05 m with a 0.48 m barrel at this scale, this one is 1.23 m
// overall with a 0.66 m barrel (breech to the muzzle brake's start), so the barrel sticks out 0.42 m past the stock's
// fore-end like the real rifle. The fore-end (FORE_EXT) and the barrel (BARREL_EXT) were stretched in the template's
// own units, the scope, stock and receiver are untouched.
//
// userData contract: bolt = the bolt body with its handle and knob (pivots about the bore: the view model lifts it by
// rotation.z and pulls it back along z, the hand rides the knob), mag = the 5-round magazine, fore = support-hand
// point under the fore-end, grip = right-hand block (thumbhole grip), muzzle = tip of the brake.
import { makeKit, palette } from './geom.js';

const SCALE = 0.225;
const GRIP = [0, -0.263, 0.452];
const ORIGIN = [0, GRIP[1] + 0.065 / SCALE, GRIP[2]];
const FORE_EXT = -0.40;      // template units the fore-end grows forward
const BARREL_EXT = -0.805;   // template units the barrel grows forward (muzzle -2.984 -> -3.789)

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 1.23, barrel: 0.66, scale: SCALE };

function scope(K, P) {
  const { graphite, steel, edge, inset } = P;
  const glass = P.lens('#205c5a', '#0d2828'), lensCoat = P.lens('#203b51', '#000000');
  const height = 0.433;
  K.box(graphite, 0.211, 0.061, 1.0, 0, 0.259, -0.173, 0.009);
  K.fine(() => { for (let i = 0; i < 10; i++) K.box(edge, 0.223, 0.024, 0.032, 0, 0.291, -0.62 + 0.098 * i, 0.004); });
  K.cylinder(graphite, 0.087, 0.087, 0.87, 0, height, -0.239, 'z', 32);
  K.cylinder(steel, 0.092, 0.119, 0.231, 0, height, -0.77, 'z', 32);
  K.cylinder(graphite, 0.123, 0.123, 0.239, 0, height, -0.998, 'z', 32);
  K.cylinder(edge, 0.128, 0.128, 0.044, 0, height, -1.101, 'z', 36);
  K.cylinder(inset, 0.114, 0.114, 0.013, 0, height, -1.122, 'z', 36);
  K.cylinder(glass, 0.091, 0.091, 0.004, 0, height, -1.13, 'z', 36);
  K.cylinder(steel, 0.112, 0.087, 0.171, 0, height, 0.27, 'z', 32);
  K.cylinder(graphite, 0.111, 0.113, 0.229, 0, height, 0.454, 'z', 32);
  K.cylinder(edge, 0.116, 0.116, 0.045, 0, height, 0.55, 'z', 36);
  K.cylinder(inset, 0.104, 0.104, 0.011, 0, height, 0.575, 'z', 36);
  K.cylinder(lensCoat, 0.078, 0.078, 0.005, 0, height, 0.582, 'z', 36);
  for (const z of [-0.559, 0.152]) {
    K.box(steel, 0.137, 0.115, 0.087, 0, 0.335, z, 0.009);
    K.cylinder(edge, 0.096, 0.096, 0.065, 0, height, z, 'z', 28);
    K.fine(() => { for (const side of [-1, 1]) K.cylinder(steel, 0.018, 0.018, 0.03, side * 0.097, height + 0.044, z, 'x', 12); });
  }
  K.cylinder(steel, 0.091, 0.091, 0.156, 0, 0.509, -0.178, 'y', 28);
  K.cylinder(graphite, 0.075, 0.079, 0.041, 0, 0.599, -0.178, 'y', 28);
  K.cylinder(graphite, 0.075, 0.075, 0.082, -0.09, height, -0.178, 'x', 28);
  K.fine(() => {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      K.box(edge, 0.014, 0.038, 0.015, Math.cos(a) * 0.091, 0.555, -0.178 + Math.sin(a) * 0.091, 0.002).rotation.y = -a;
      K.box(edge, 0.014, 0.014, 0.022, Math.cos(a) * 0.111, height + Math.sin(a) * 0.111, 0.482, 0.002).rotation.z = a;
    }
  });
}

function magazine(M, { graphite, edge }) {
  M.profile(graphite, [[-0.195, 0.094], [0.198, 0.094], [0.181, -0.36], [0.157, -0.431], [-0.204, -0.412]], 0.221, 0, 0.013);
  M.profile(edge, [[-0.211, -0.407], [0.166, -0.431], [0.168, -0.462], [-0.213, -0.445]], 0.236);
  M.fine(() => {
    for (const side of [-1, 1]) for (const z of [-0.128, -0.012, 0.107]) M.box(edge, 0.014, 0.307, 0.033, side * 0.107, -0.171, z, 0.006);
  });
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: SCALE, origin: ORIGIN });
  const P = palette(hq), { steel, graphite, edge, rubber, inset } = P;
  const olive = P.M('#505a3f', 'polymer'), darkOlive = P.M('#353c2f', 'polymer');
  const F = FORE_EXT;

  // stock (the fore-end is stretched forward by FORE_EXT), thumbhole cut-out, cheek riser, butt pad
  K.profile(olive, [[-1.55 + F, 0.081], [-1.49 + F, 0.13], [0.51, 0.121], [0.68, 0.15], [1.51, 0.122], [1.61, 0.045],
    [1.59, -0.358], [1.49, -0.406], [0.802, -0.368], [0.664, -0.467], [0.47, -0.469], [0.357, -0.398], [0.278, -0.235],
    [-0.24, -0.202], [-0.445, -0.237], [-1.36 + F, -0.167], [-1.515 + F, -0.105]], 0.256, 0, 0.018, [
    [[0.57, -0.081], [0.644, -0.026], [0.781, -0.035], [0.916, -0.1], [0.873, -0.173], [0.767, -0.252], [0.64, -0.263], [0.563, -0.219], [0.524, -0.135]],
  ]);
  K.profile(darkOlive, [[0.864, 0.1], [0.93, 0.183], [1.451, 0.163], [1.489, 0.075], [0.921, 0.058]], 0.236, 0, 0.012);
  K.profile(rubber, [[1.552, 0.128], [1.631, 0.115], [1.665, 0.053], [1.65, -0.339], [1.614, -0.416], [1.535, -0.406]], 0.281, 0, 0.011);
  // receiver
  K.profile(graphite, [[-0.754, 0.109], [-0.715, 0.212], [-0.666, 0.243], [0.495, 0.247], [0.566, 0.203], [0.582, 0.127]], 0.228, 0, 0.016);
  K.box(inset, 0.017, 0.088, 0.48, 0.115, 0.182, 0.008, 0.008);
  // bottom metal, trigger guard, trigger
  K.profile(darkOlive, [[-0.567, -0.148], [-0.225, -0.148], [-0.18, -0.232], [-0.493, -0.244]], 0.268);
  K.profile(graphite, [[-0.157, -0.204], [-0.076, -0.305], [0.033, -0.34], [0.24, -0.324], [0.31, -0.223],
    [0.335, -0.239], [0.264, -0.359], [0.033, -0.373], [-0.098, -0.338], [-0.181, -0.216]], 0.097, 0, 0.005);
  K.fine(() => K.tube(edge, [[0, -0.184, 0.163], [0, -0.229, 0.16], [0, -0.267, 0.11], [0, -0.272, 0.063]], 0.014));
  for (const side of [-1, 1]) {
    K.fine(() => {
      for (const [z, y] of [[-1.37 + F, -0.018], [-0.88, -0.095], [-0.439, -0.09], [0.39, -0.069], [0.99, -0.19], [1.38, -0.257]]) {
        K.cylinder(darkOlive, 0.032, 0.032, 0.016, side * 0.129, y, z, 'x', 16);
        K.cylinder(edge, 0.017, 0.017, 0.018, side * 0.135, y, z, 'x', 12);
      }
    });
    // finger stippling along the (longer) fore-end
    for (let i = 0; i < 9; i++) K.box(darkOlive, 0.011, 0.019, 0.07, side * 0.128, -0.079 + i * 0.006, -1.365 + F + i * 0.099, 0.004);
    K.box(graphite, 0.014, 0.055, 0.191, side * 0.131, -0.09, 1.271, 0.008);
  }
  // barrel: 2.93 units (0.66 m) from the receiver ring to the brake; brake and muzzle follow it
  const barrelFront = -2.80 + BARREL_EXT, barrelRear = -0.675;
  K.cylinder(steel, 0.061, 0.075, barrelRear - barrelFront, 0, 0.113, (barrelRear + barrelFront) / 2, 'z', 28);
  K.cylinder(graphite, 0.076, 0.078, 0.124, 0, 0.113, -0.768);
  K.cylinder(graphite, 0.079, 0.064, 0.147, 0, 0.113, -2.851 + BARREL_EXT, 'z', 28);
  K.cylinder(edge, 0.079, 0.079, 0.022, 0, 0.113, -2.931 + BARREL_EXT, 'z', 32);
  K.cylinder(inset, 0.042, 0.042, 0.004, 0, 0.113, -2.945 + BARREL_EXT, 'z', 24);
  // sling / bipod stud under the fore-end
  K.box(steel, 0.143, 0.058, 0.206, 0, -0.169, -1.396 + F, 0.008);
  K.box(graphite, 0.085, 0.056, 0.077, 0, -0.217, -1.434 + F, 0.008);
  scope(K, P);

  // bolt: pivots about the bore (rotation.z lifts the handle), slides back along z
  const B = K.group(0, 0.182, 0.274);
  B.cylinder(edge, 0.065, 0.065, 0.59, 0, 0, -0.178);
  B.rod(steel, [[0.087, 0, 0.024], [0.156, -0.018, 0.061], [0.208, -0.085, 0.085], [0.238, -0.118, 0.105]], 0.028);
  B.ellipsoid(graphite, [0.243, -0.123, 0.115], [0.055, 0.05, 0.065]);

  // magazine
  const Mg = K.group(0, -0.211, -0.37);
  magazine(Mg, P);

  const fore = K.pt(0, -0.04, -1.2); fore[1] -= 0.012;
  const gp = K.pt(...GRIP);
  return {
    mag: Mg.obj, bolt: B.obj,
    muzzle: K.pt(0, 0.113, -2.984 + BARREL_EXT), eject: K.pt(0.14, 0.225, 0.016), fore,
    ud: {
      grip: { y: gp[1], z: gp[2], rx: -0.35, w: 0.036, h: 0.084, d: 0.05 },
      magHand: [-0.01, -0.27 * SCALE, 0],
    },
  };
}
