// Molotov cocktail: a stout amber glass bottle (lathe silhouette: round base, straight body, shoulder, neck, lip) with the
// amber fuel visible through the glass in first person, a paper label with a red stripe and a rag stuffed into the neck,
// one end hanging over the lip and one standing up. No pin and no spoon.
//
// userData contract: nade = the whole bottle (tossed / caught on the draw), rag = the rag group (the view model never
// moves it, but it is a separate group for a flame later). Cheap model: one cached lathe, label, two straight rag boxes.
import { glbNade } from './glb.js';
import { makeKit, palette } from './geom.js';
import { lathe } from './nades_util.js';

export const dims = { height: 0.162, diameter: 0.061 };

// [radius, y] bottom -> top
const BOTTLE = [[0, -0.0765], [0.0235, -0.0765], [0.0285, -0.0715], [0.0305, -0.060], [0.0305, 0.004], [0.0295, 0.016], [0.0255, 0.030],
  [0.0185, 0.040], [0.0135, 0.050], [0.0125, 0.060], [0.0125, 0.074], [0.0143, 0.0770], [0.0143, 0.0840], [0.0118, 0.0855]];
const FUEL = [[0, -0.0735], [0.0221, -0.0735], [0.0270, -0.0690], [0.0287, -0.058], [0.0287, 0.002], [0.0278, 0.0120], [0.0246, 0.0235], [0.0, 0.0235]];

export function build(g, hq) {
  const m = glbNade(g, 'molotov', hq);
  if (m) return m;
  const K = makeKit(g, { hq });
  const N = K.group(0, 0, 0);
  const P = palette(hq);
  const glass = P.M('#7a5524', 'glass'), fuel = P.M('#d98a2a', 'paint'), paper = P.M('#cdc2a2', 'cloth'), red = P.M('#a52a1f', 'paint');
  const rag = P.M('#c9b88e', 'cloth');

  lathe(N, glass, 'molotov', BOTTLE);
  if (hq) lathe(N, fuel, 'molotov-fuel', FUEL);
  N.cylinder(paper, 0.0311, 0.0311, 0.044, 0, -0.030, 0, 'y', 28);            // label
  N.cylinder(red, 0.0313, 0.0313, 0.0075, 0, -0.0145, 0, 'y', 28);            // stripe at its top edge
  N.fine(() => {
    N.cylinder(red, 0.0313, 0.0313, 0.0040, 0, -0.0470, 0, 'y', 28);          // second stripe
    for (let i = 0; i < 3; i++) N.box(P.black, 0.0016, 0.0022, 0.0200 - i * 0.004, 0.0314, -0.0260 - i * 0.0075, 0, 0);   // lines of print
    N.cylinder(P.edge, 0.0148, 0.0148, 0.0030, 0, 0.0700, 0, 'y', 20);        // glass ring below the lip
  });

  // the rag: pushed into the neck, one tail standing, one over the lip
  const R = N.group(0, 0.0835, 0);
  R.rod(rag, [[0.0, -0.012, 0], [0.0015, 0.010, 0.001], [0.0080, 0.034, 0.003]], 0.0062);
  R.rod(rag, [[0.0, -0.008, 0], [-0.0120, 0.002, 0.003], [-0.0215, -0.026, 0.008]], 0.0058);
  R.fine(() => R.rod(rag, [[0.0, -0.008, 0], [0.0060, 0.016, -0.007], [0.0150, 0.026, -0.010]], 0.0035));   // loose thread
  if (hq) R.obj.traverse(o => { if (o.isMesh) o.geometry.userData.merged = true; });   // freed with the view model

  return {
    nade: N.obj, rag: R.obj,
    muzzle: [0, 0.08, 0], fore: [-0.04, 0, 0],
  };
}
