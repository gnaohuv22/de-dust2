// Flashbang, M84 style: an aluminium cylinder (53 mm, 0.13 m with the fuze) with the two rings of vertical vent slots
// the stun charge goes off through, black end caps, a cream marking band, the fuze with its lever and pull pin.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze, ringOfBoxes } from './nades_util.js';

export const dims = { height: 0.13, diameter: 0.053 };

const R = 0.0265;

export function build(g, hq) {
  const m = glbNade(g, 'flashbang', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel, graphite, inset } = P;
  const alu = P.M('#a3aab1', 'metal'), cream = P.M('#e4e0cc', 'paint');

  N.cylinder(alu, R, R, 0.092, 0, -0.012, 0, 'y', 28);                         // body, y -0.058 .. 0.034
  N.cylinder(graphite, R + 0.0006, R + 0.0006, 0.0125, 0, -0.0518, 0, 'y', 28); // bottom end cap
  N.cylinder(graphite, 0.0255, R + 0.0006, 0.0085, 0, 0.0305, 0, 'y', 28);      // top cap
  N.cylinder(alu, 0.0225, 0.0255, 0.0095, 0, 0.0392, 0, 'y', 24);               // shoulder
  N.cylinder(alu, 0.0165, 0.0165, 0.0095, 0, 0.0487, 0, 'y', 20);               // neck
  N.cylinder(cream, R + 0.0004, R + 0.0004, 0.0042, 0, 0.0215, 0, 'y', 28);     // marking band
  fuze(N, P, 0.0535, { r: 0.0118, h: 0.0155, cap: 0.0138 });

  // vent slots: cheap model one ring of six, first person two rings of ten
  ringOfBoxes(N, inset, hq ? 10 : 6, R, hq ? -0.034 : -0.010, 0.0062, 0.0180, 0.0017);
  N.fine(() => ringOfBoxes(N, inset, 10, R, 0.0030, 0.0062, 0.0200, 0.0017, Math.PI / 10));
  N.fine(() => {
    N.cylinder(inset, 0.0105, 0.0105, 0.0014, 0, -0.0583, 0, 'y', 20);          // base recess
    N.cylinder(graphite, 0.0182, 0.0182, 0.0016, 0, -0.0585, 0, 'y', 20);
  });

  strip(N, steel, [[0.0128, 0.0745], [0.0150, 0.0620], [0.0190, 0.0505], [0.0272, 0.0392], [0.0292, 0.0300], [0.0292, -0.0360], [0.0262, -0.0505], [0.0212, -0.0575]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0765, 0, 0);

  const pn = pin(N, P, -0.0095, 0.0610);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}
