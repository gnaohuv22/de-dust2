// Incendiary grenade (CT), AN-M14 style: a short wide dark-grey canister (65 mm) with a red band round the top, a flared
// red shoulder with the ring of thermite vent holes (dull orange glow in first person), a dark base, the fuze with its
// lever and pull pin. Shorter and fatter than the smoke grenade, red where the smoke is green.
//
// userData contract (see nades_util.js): nade = the whole grenade (tossed on the draw), pin = pull pin + ring.
import { makeKit, palette } from './geom.js';
import { strip, pin, fuze, ringOfDiscs } from './nades_util.js';

export const dims = { height: 0.12, diameter: 0.066 };

const R = 0.033;

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq), { steel, graphite, inset } = P;
  const body = P.M('#4d5156', 'paint'), red = P.M('#b3301f', 'paint');
  const glow = P.lens('#b5521a', '#7a2a08');

  N.cylinder(body, R, R, 0.086, 0, -0.0145, 0, 'y', 28);                       // body, y -0.0575 .. 0.0285
  N.cylinder(graphite, R - 0.0008, R, 0.0075, 0, -0.0612, 0, 'y', 28);        // base plate
  N.cylinder(red, R + 0.0005, R + 0.0005, 0.0150, 0, 0.0205, 0, 'y', 28);     // red band
  N.cylinder(red, 0.0225, R + 0.0005, 0.0120, 0, 0.0360, 0, 'y', 28);         // flared shoulder
  N.cylinder(graphite, 0.0175, 0.0175, 0.0090, 0, 0.0465, 0, 'y', 20);        // neck
  fuze(N, P, 0.0510, { r: 0.0118, h: 0.0110, cap: 0.0140, capH: 0.006 });

  // thermite vents: a ring of dark holes under the band, glowing ports on the shoulder
  ringOfDiscs(N, inset, 8, R, -0.012, 0.0040, 0.0032);
  ringOfDiscs(N, glow, hq ? 6 : 4, 0.0262, 0.0385, 0.0030, 0.0030, Math.PI / 6);
  N.fine(() => {
    ringOfDiscs(N, inset, 8, R, -0.040, 0.0034, 0.0032, Math.PI / 8);
    N.cylinder(inset, 0.0125, 0.0125, 0.0014, 0, -0.0655, 0, 'y', 20);          // base recess
  });

  strip(N, steel, [[0.0128, 0.0665], [0.0150, 0.0570], [0.0188, 0.0505], [0.0270, 0.0405], [0.0350, 0.0300], [0.0350, -0.0510], [0.0312, -0.0620], [0.0240, -0.0672]], 0.0150, 0.0030);
  N.box(steel, 0.0070, 0.0030, 0.0150, 0.0100, 0.0690, 0, 0);

  const pn = pin(N, P, -0.0095, 0.0560);
  return {
    nade: N.obj, pin: pn,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}
