// C4 / the bomb: a pack of three tan charge bricks held by two olive webbing straps, the control unit on top with a slightly
// raked deck (red 7-segment display "00:40", a 4 x 3 keypad, red arming button and indicator LEDs), and coloured wires
// running from the unit's front face to the detonators pushed into the bricks. 0.17 x 0.09 x 0.22 m, centred on the origin
// (the view model holds it from below with the right hand and at the left side with the support hand).
// The same model is the carried C4 on a player's back, a dropped C4 and the planted bomb in the world.
//
// userData: led = [x, y, z] of the red indicator LED (game.js puts its blinking sphere there), ledR = its radius.
import { makeKit, palette } from './geom.js';

// first-person pose: the base is the old C4 pose raised 1.8 cm, the new control unit makes the pack taller than the old block
export const view = { pos: [0.1, -0.222, -0.5] };
export const dims ={ width: 0.17, height: 0.09, depth: 0.22 };

const TH = Math.atan2(0.016, 0.15);               // deck rake: the front edge is 16 mm higher than the rear one over 15 cm
const SIN = Math.sin(TH), COS = Math.cos(TH);
const DECK = { y: 0.041, z: 0.045 };              // deck centre
// deck coordinates (x across, s along the deck towards the player, h above the deck) -> gun space [x, y, z]
const D = (x, s, h = 0) => [x, DECK.y - s * SIN + h * COS, DECK.z + s * COS + h * SIN];

// 7-segment digits: segments a (top) b c d e f g, on a cell of w x h
const SEG = { 0: 'abcdef', 4: 'bcfg' };
const SEG_POS = { a: [0, 1, 1], b: [1, 0.5, 0], c: [1, -0.5, 0], d: [0, -1, 1], e: [-1, -0.5, 0], f: [-1, 0.5, 0], g: [0, 0, 1] };

export function build(g, hq) {
  const K = makeKit(g, { hq });
  const P = palette(hq), { steel, graphite, edge, inset } = P;
  const tan = P.M('#b8ad84', 'polymer'), strap = P.M('#4a5034', 'cloth'), casing = P.M('#2a2d2a', 'paint');
  const cream = P.M('#cfcdbd', 'polymer'), red = P.M('#b3261e', 'paint'), blue = P.M('#2a4fbf', 'polymer'), yellow = P.M('#d8b81c', 'polymer');
  const glass = P.M('#16261a', 'glass'), digit = P.lens('#ff3b2a', '#ff2410');
  const ledMat = P.lens('#ff2a1a', '#ff1005');

  // the charges: three bricks across, two webbing straps round them
  const BX = [-0.056, 0, 0.056];
  for (const x of BX) K.box(tan, 0.054, 0.048, 0.22, x, -0.018, 0, 0.004);
  for (const z of [-0.075, 0.075]) K.box(strap, 0.172, 0.054, 0.016, 0, -0.018, z, 0.002);
  K.fine(() => {
    for (const z of [-0.075, 0.075]) for (const x of [-0.028, 0.028]) K.box(P.black, 0.016, 0.0016, 0.012, x, 0.0095, z, 0.0006);   // buckle tabs on the straps
  });

  // control unit: a wedge with a raked top (side profile extruded across x)
  K.profile(casing, [[0.12, 0.009], [0.12, 0.033], [-0.03, 0.049], [-0.03, 0.009]], 0.15, 0, 0.004);
  for (const sx of [-1, 1]) K.box(graphite, 0.005, 0.022, 0.024, sx * 0.0775, 0.022, 0.075, 0.0015);   // side latches

  // display: bezel, dark glass, red digits
  const bz = D(0, -0.040, 0.0012);
  K.box(inset, 0.110, 0.0024, 0.044, bz[0], bz[1], bz[2], 0.0008).rotation.x = TH;
  const gl = D(0, -0.040, 0.0030);
  const glassMesh = K.box(glass, 0.100, 0.0016, 0.034, gl[0], gl[1], gl[2], 0); glassMesh.rotation.x = TH;
  if (hq) glassMesh.geometry.userData.merged = true;   // transparent, so mergeStatic skips it: flag it so the view model disposes it
  if (!hq) { const p = D(0, -0.040, 0.0030); K.box(digit, 0.072, 0.0016, 0.012, p[0], p[1], p[2], 0).rotation.x = TH; }   // a lit bar stands for the digits
  K.fine(() => {
    // digits "00:40" along the display (the top of a digit points forward)
    const place = (cx, ch) => {
      for (const seg of SEG[ch]) {
        const [u, v, horiz] = SEG_POS[seg];
        const w = horiz ? 0.0075 : 0.0022, d = horiz ? 0.0022 : 0.0092;
        const p = D(cx + u * 0.0046, -0.040 - v * 0.0098, 0.0044);
        K.box(digit, w, 0.0014, d, p[0], p[1], p[2], 0).rotation.x = TH;
      }
    };
    place(-0.0365, 0); place(-0.0155, 0); place(0.0155, 4); place(0.0365, 0);
    for (const sv of [-0.5, 0.5]) { const p = D(0, -0.040 - sv * 0.012, 0.0044); K.box(digit, 0.0024, 0.0014, 0.0024, p[0], p[1], p[2], 0).rotation.x = TH; }
  });

  // keypad: a plate in the cheap model, twelve keys in first person
  const kp = D(-0.032, 0.0335, 0.0010);
  K.box(inset, 0.056, 0.002, 0.074, kp[0], kp[1], kp[2], 0.0008).rotation.x = TH;
  K.fine(() => {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const p = D(-0.0505 + c * 0.0185, 0.0075 + r * 0.0165, 0.0030);
      K.box(cream, 0.0140, 0.0034, 0.0125, p[0], p[1], p[2], 0.0012).rotation.x = TH;
    }
  });
  // arming button (red) and the indicator LEDs
  const bt = D(0.043, 0.020, 0.0035);
  K.cylinder(red, 0.0115, 0.0125, 0.0070, bt[0], bt[1], bt[2], 'y', 20).rotation.x = TH;
  const led = D(0.026, 0.0615, 0.0030), led2 = D(0.043, 0.0615, 0.0030), led3 = D(0.060, 0.0615, 0.0030);
  K.cylinder(ledMat, 0.0042, 0.0042, 0.0034, led[0], led[1], led[2], 'y', 10).rotation.x = TH;
  K.fine(() => {
    for (const p of [led2, led3]) K.cylinder(cream, 0.0042, 0.0042, 0.0034, p[0], p[1], p[2], 'y', 10).rotation.x = TH;
    const sw = D(0.060, 0.020, 0.0050);                                                   // safety switch
    K.box(edge, 0.010, 0.006, 0.014, sw[0], sw[1], sw[2], 0.0012).rotation.x = TH;
  });

  // detonators in the bricks and the wires from the unit's front face (cheap model: straight rods)
  const det = [[-0.056, -0.093], [0, -0.093], [0.056, -0.093]];
  for (const [x, z] of det) K.cylinder(steel, 0.0042, 0.0042, 0.017, x, 0.0105, z, 'y', 10);
  // slack loops: they arc above the deck's height so they show from behind as well
  K.rod(red, [[-0.045, 0.030, -0.030], [-0.052, 0.062, -0.052], [-0.055, 0.030, -0.082], [-0.056, 0.012, -0.093]], 0.0022);
  K.rod(blue, [[0.0, 0.034, -0.030], [0.001, 0.068, -0.056], [0.0, 0.032, -0.084], [0.0, 0.014, -0.093]], 0.0022);
  K.rod(yellow, [[0.045, 0.030, -0.030], [0.052, 0.062, -0.052], [0.055, 0.030, -0.082], [0.056, 0.012, -0.093]], 0.0022);

  return {
    muzzle: [0, 0.05, -0.12], fore: [-0.1, -0.015, 0.03],
    led: [led[0], led[1] + 0.003, led[2]], ledR: 0.0075,
  };
}
