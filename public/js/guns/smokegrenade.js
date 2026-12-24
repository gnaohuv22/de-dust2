// Smoke grenade, M18 style: the tall olive-grey cylinder (0.145 m with the fuze), a green marking band under the
// shoulder, rings of round vent holes the smoke pours out of, a dark base, the fuze with its straight lever and pull pin.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze, ringOfDiscs } from './nades_util.js';

export const dims = { height: 0.145, diameter: 0.061 };

const R = 0.0305;

export function build(g, hq) {
  const m = glbNade(g, 'smokegrenade', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel, graphite, inset } = P;
  const body = P.M('#69705d', 'paint'), green = P.M('#8a9b4f', 'paint');

  N.cylinder(body, R, R, 0.112, 0, -0.016, 0, 'y', 28);                        // body, y -0.072 .. 0.040
  N.cylinder(graphite, R - 0.0006, R, 0.0065, 0, -0.0745, 0, 'y', 28);        // base plate
  N.cylinder(green, R + 0.0004, R + 0.0004, 0.0125, 0, 0.0330, 0, 'y', 28);   // green band
  N.cylinder(body, 0.0205, R, 0.0125, 0, 0.0458, 0, 'y', 28);                  // tapered shoulder
  N.cylinder(graphite, 0.0165, 0.0165, 0.0075, 0, 0.0556, 0, 'y', 20);        // neck
  fuze(N, P, 0.0595, { r: 0.0118, h: 0.0090, cap: 0.0140, capH: 0.006 });

  // vent holes: six round ones on the upper body, a ring of smaller ones low down (first person)
  ringOfDiscs(N, inset, 6, R, 0.0120, 0.0042, 0.0032);
  N.fine(() => ringOfDiscs(N, inset, 6, R, -0.0480, 0.0034, 0.0032, Math.PI / 6));
  N.fine(() => {
    ringOfDiscs(N, inset, 4, 0.0277, 0.0430, 0.0030, 0.0030, Math.PI / 4);      // vent holes on the shoulder
    N.cylinder(inset, 0.0110, 0.0110, 0.0014, 0, -0.0780, 0, 'y', 20);          // base recess
  });

  // the lever runs straight down the side, curls under the base
  strip(N, steel, [[0.0128, 0.0735], [0.0150, 0.0625], [0.0185, 0.0545], [0.0262, 0.0462], [0.0333, 0.0400], [0.0333, -0.0640], [0.0300, -0.0715], [0.0235, -0.0760]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0760, 0, 0);

  const pn = pin(N, P, -0.0095, 0.0640);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}
