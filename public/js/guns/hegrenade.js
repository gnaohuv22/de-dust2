// HE grenade, M67 style: a smooth olive-drab sphere (64 mm), a yellow ring round the equator, the steel fuze on a neck
// with the curved safety lever (spoon) laid over the body and the pull pin with its ring on the other side.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed by the view model on the draw, rotates about
// its centre), pin = the pull pin + ring (hidden while the grenade is primed), muzzle / fore as the old inline model.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze } from './nades_util.js';

export const dims = { height: 0.102, diameter: 0.065 };

const R = 0.0325, C = -0.008, RY = R * 1.04;   // sphere radius, centre height, vertical radius

export function build(g, hq) {
  const m = glbNade(g, 'hegrenade', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel } = P;
  const od = P.M('#4b5320', 'paint'), od2 = P.M('#383f19', 'paint'), band = P.M('#c9a52a', 'paint');

  N.ellipsoid(od, [0, C, 0], [R, RY, R]);
  N.torus(band, R * 0.992, 0.0017, 0, C, 0, 6, 40).rotation.x = Math.PI / 2;                  // yellow equator ring
  N.cylinder(od2, 0.0135, 0.0135, 0.0045, 0, C - RY + 0.0005, 0, 'y', 20);                   // bottom plug
  N.cylinder(od2, 0.0150, 0.0165, 0.0105, 0, C + RY - 0.0015, 0, 'y', 20);                   // neck the fuze screws into
  N.fine(() => {
    N.torus(od2, R * 0.97, 0.0014, 0, C + 0.017, 0, 6, 40).rotation.x = Math.PI / 2;        // moulding seams
    N.torus(od2, R * 0.97, 0.0014, 0, C - 0.017, 0, 6, 40).rotation.x = Math.PI / 2;
  });
  fuze(N, P, 0.0295, { r: 0.0118, h: 0.0215, cap: 0.0138 });

  // safety lever: hooks over the fuze cap, follows the sphere down to the bottom and curls in under it
  strip(N, steel, [[0.0128, 0.0585], [0.0148, 0.0445], [0.0198, 0.0300], [0.0282, 0.0145], [0.0352, -0.0080], [0.0289, -0.0285], [0.0188, -0.0378]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0585, 0, 0);                                  // the lever's hook over the cap

  const pn = pin(N, P, -0.0095, 0.0415);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}
