// M4A4: the M4 carbine of the user's M4A1-S template (ref/OneDrive_1_11-6-2026/m4a1-s.js, see guns/m4a1s.js) with the
// front end of the M4A4: a four-sided RIS handguard with picatinny rails, a longer bare barrel, the A-frame front sight
// on the gas block and an A2 birdcage flash hider instead of the suppressor. Same template units / origin as m4a1s.js,
// ~0.83 m overall (muzzle z = -0.615, butt z = +0.205) like the real 14.5" carbine with the stock out.
//
// userData contract: bolt = the charging handle on the rear of the upper (pulled by the draw and the empty reload, it
// does not cycle with the shots: boltFire = 0), carrier = the bolt slab in the ejection port (cycles on every shot),
// mag = the 30-round STANAG magazine, fore = support-hand point under the rail handguard, grip = right-hand block.
import * as THREE from 'three';
import { makeKit, palette } from './geom.js';

const SCALE = 0.225;
const GRIP = [0, -0.312, 0.487];
const ORIGIN = [0, GRIP[1] + 0.065 / SCALE, GRIP[2]];

export const view = { pos: [0.19, -0.2, -0.46], rot: [0, 0, 0] };
export const dims = { overall: 0.83, barrel: 0.37, scale: SCALE };

// "M4A4 / CAL. 5.56 / VM-04" engraving on the left of the receiver (first person; a transparent decal)
function marking(K) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 384; canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cad0ca';
    ctx.font = 'bold 32px monospace';
    ctx.fillText('M4A4', 5, 41);
    ctx.font = '17px monospace';
    ctx.fillText('CAL. 5.56  /  VM-04', 5, 72);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = K.mesh(new THREE.PlaneGeometry(0.335 * SCALE, 0.08375 * SCALE),
      new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.69, depthWrite: false }), -0.137, -0.025, 0.14);
    label.rotation.y = -Math.PI / 2;
    label.castShadow = false;
  } catch { /* no DOM */ }
}

// 30-round STANAG: the template magazine, a little longer than the M4A1-S one
function magazine(M, { graphite, steel }) {
  M.profile(graphite, [[-0.198, 0.11], [0.177, 0.11], [0.172, -0.31], [0.128, -0.53], [0.035, -0.75],
    [-0.318, -0.664], [-0.243, -0.46], [-0.206, -0.25]], 0.191, 0, 0.012);
  M.profile(steel, [[-0.326, -0.661], [0.043, -0.751], [0.03, -0.793], [-0.34, -0.701]], 0.218);
  M.fine(() => {
    for (const side of [-1, 1]) {
      for (const z of [-0.13, -0.034, 0.063]) {
        M.profile(steel, [[z, 0.033], [z + 0.033, 0.033], [z + 0.031, -0.32], [z - 0.015, -0.51],
          [z - 0.066, -0.64], [z - 0.097, -0.632], [z - 0.047, -0.495], [z, -0.307]], 0.014, side * 0.096, 0.004);
      }
    }
  });
}

export function build(g, hq) {
  const K = makeKit(g, { hq, k: SCALE, origin: ORIGIN });
  const P = palette(hq), { steel, graphite, edge, rubber, inset } = P;

  // upper / lower receiver, mag well (the template)
  K.profile(steel, [[-0.5, 0.022], [-0.5, 0.17], [-0.39, 0.219], [0.55, 0.219], [0.64, 0.13], [0.61, 0.019], [0.43, -0.039], [-0.405, -0.034]], 0.249);
  K.profile(graphite, [[-0.49, 0.033], [0.52, 0.036], [0.55, -0.088], [0.33, -0.153], [0.235, -0.125], [-0.041, -0.132],
    [-0.17, -0.259], [-0.486, -0.244], [-0.548, -0.141]], 0.261);
  K.profile(steel, [[-0.543, -0.124], [-0.142, -0.135], [-0.155, -0.265], [-0.505, -0.256]], 0.277);
  for (const side of [-1, 1]) {
    K.box(graphite, 0.012, 0.021, 0.868, side * 0.121, 0.036, 0.023, 0.004);
    K.box(edge, 0.013, 0.013, 0.848, side * 0.114, 0.172, 0.044, 0.004);
  }
  K.profile(graphite, [[-0.423, 0.052], [0.507, 0.052], [0.487, 0.083], [-0.39, 0.083]], 0.015, -0.125, 0.004);
  K.box(edge, 0.257, 0.031, 0.95, 0, 0.216, 0.037, 0.006);
  K.fine(() => { for (let i = 0; i < 13; i++) K.box(i % 3 === 0 ? edge : steel, 0.278, 0.04, 0.041, 0, 0.246, -0.407 + i * 0.073, 0.004); });

  // pistol grip, trigger guard
  K.profile(rubber, [[0.323, -0.126], [0.527, -0.136], [0.58, -0.242], [0.713, -0.547], [0.677, -0.6],
    [0.448, -0.563], [0.38, -0.388], [0.283, -0.193]], 0.175, 0, 0.013);
  K.fine(() => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) K.box(graphite, 0.011, 0.012, 0.152, side * 0.086, -0.219 - 0.04 * i, 0.425 + 0.017 * i, 0.003).rotation.x = 0.16;
    }
  });
  K.profile(edge, [[-0.118, -0.163], [-0.055, -0.268], [0.055, -0.303], [0.234, -0.3], [0.312, -0.216], [0.344, -0.224],
    [0.255, -0.337], [0.047, -0.342], [-0.088, -0.298], [-0.152, -0.184]], 0.102, 0, 0.004);
  K.fine(() => K.tube(edge, [[0, -0.125, 0.159], [0, -0.185, 0.148], [0, -0.227, 0.108], [0, -0.249, 0.059]], 0.013));

  // pins, markings, ejection port, forward assist, brass deflector
  K.fine(() => {
    for (const side of [-1, 1]) {
      for (const [z, y, radius] of [[-0.425, -0.044, 0.022], [0.406, -0.065, 0.021], [0.245, -0.036, 0.012], [0.07, -0.08, 0.012]]) {
        K.cylinder(edge, radius, radius, 0.016, side * 0.131, y, z, 'x', 16);
        K.cylinder(inset, radius * 0.43, radius * 0.43, 0.017, side * 0.137, y, z, 'x', 12);
      }
    }
    marking(K);
  });
  K.box(inset, 0.016, 0.095, 0.394, 0.128, 0.104, -0.105, 0.009);
  const Cr = K.group(0.138, 0.103, -0.095, { abs: true });
  Cr.box(edge, 0.017, 0.071, 0.336, 0.138, 0.103, -0.095, 0.008);
  K.box(steel, 0.029, 0.053, 0.235, 0.149, 0.041, -0.057, 0.007).rotation.z = -0.19;
  K.box(graphite, 0.047, 0.064, 0.123, -0.141, 0.002, -0.236, 0.007);
  K.fine(() => K.cylinder(edge, 0.042, 0.042, 0.029, -0.14, -0.023, 0.34, 'x'));
  K.box(steel, 0.041, 0.035, 0.136, -0.149, -0.017, 0.291, 0.008).rotation.x = -0.13;
  K.box(edge, 0.022, 0.087, 0.065, -0.143, 0.025, -0.306, 0.008);   // bolt release paddle (static)
  K.cylinder(graphite, 0.061, 0.053, 0.12, 0.106, 0.112, 0.423, 'x', 16);
  K.fine(() => K.cylinder(edge, 0.036, 0.036, 0.013, 0.171, 0.112, 0.423, 'x', 16));

  // charging handle: the animated `bolt`
  const Ch = K.group(0, 0.179, 0.551);
  Ch.box(steel, 0.33, 0.054, 0.074, 0, 0, 0, 0.007);
  Ch.box(edge, 0.047, 0.065, 0.095, -0.151, 0, 0.01, 0.008);

  // buffer tube, stock, cheek / side plates (the template)
  K.cylinder(steel, 0.088, 0.088, 0.512, 0, 0.054, 0.828);
  K.cylinder(edge, 0.101, 0.101, 0.061, 0, 0.054, 0.61);
  K.profile(graphite, [[0.755, 0.087], [0.79, 0.144], [1.325, 0.149], [1.352, 0.1], [1.349, -0.268],
    [1.305, -0.323], [1.156, -0.268], [0.843, -0.12], [0.765, -0.087]], 0.226, 0, 0.014);
  K.profile(rubber, [[1.31, 0.152], [1.376, 0.147], [1.4, 0.113], [1.375, -0.279], [1.336, -0.325], [1.298, -0.32]], 0.257, 0, 0.009);
  for (const side of [-1, 1]) {
    K.profile(rubber, [[0.861, -0.04], [1.272, -0.04], [1.271, -0.224], [1.206, -0.202]], 0.017, side * 0.112, 0.005);
    K.profile(steel, [[0.841, -0.024], [1.282, -0.024], [1.282, -0.065], [0.912, -0.065]], 0.028, side * 0.113, 0.006);
    K.fine(() => K.cylinder(edge, 0.023, 0.023, 0.027, side * 0.116, 0.031, 1.244, 'x', 16));
  }

  // delta ring, then the RIS: a square handguard with four picatinny rails (slots in first person)
  K.cylinder(edge, 0.141, 0.14, 0.084, 0, 0.062, -0.539, 'z', 32);
  const hz0 = -0.58, hz1 = -1.34, hc = (hz0 + hz1) / 2, hl = hz0 - hz1, hw = 0.25;
  K.box(graphite, hw, hw, hl, 0, 0.062, hc, 0.035);
  const railH = 0.034, railW = 0.094, off = hw / 2 + railH / 2 - 0.004;
  K.box(edge, railW, railH, hl, 0, 0.062 + off, hc, 0.004);
  K.box(edge, railW, railH, hl, 0, 0.062 - off, hc, 0.004);
  for (const side of [-1, 1]) K.box(edge, railH, railW, hl, side * off, 0.062, hc, 0.004);
  K.fine(() => {
    const n = 17;
    for (let i = 0; i < n; i++) {
      const z = hz0 - 0.03 - i * (hl - 0.06) / (n - 1);
      K.box(inset, railW + 0.004, 0.012, 0.022, 0, 0.062 + off + railH / 2 - 0.004, z, 0);
      K.box(inset, railW + 0.004, 0.012, 0.022, 0, 0.062 - off - railH / 2 + 0.004, z, 0);
      for (const side of [-1, 1]) K.box(inset, 0.012, railW + 0.004, 0.022, side * (off + railH / 2 - 0.004), 0.062, z, 0);
    }
    // the screws and the cap ring at the front of the RIS
    for (const side of [-1, 1]) K.cylinder(steel, 0.014, 0.014, 0.012, side * (hw / 2 + 0.002), 0.0, hz1 + 0.05, 'x', 12);
  });
  K.cylinder(edge, 0.11, 0.11, 0.04, 0, 0.062, hz1 - 0.02, 'z', 24);

  // barrel (to the gas block and on), gas block, A-frame front sight (the template), birdcage flash hider
  K.cylinder(steel, 0.038, 0.038, 0.68, 0, 0.06, -1.70);
  K.cylinder(edge, 0.063, 0.059, 0.103, 0, 0.06, -1.449);
  K.profile(steel, [[-1.48, 0.109], [-1.44, 0.115], [-1.45, 0.328], [-1.485, 0.342], [-1.503, 0.314], [-1.51, 0.153]], 0.119);
  K.profile(steel, [[-1.35, 0.136], [-1.443, 0.33], [-1.464, 0.313], [-1.416, 0.134]], 0.095);
  for (const side of [-1, 1]) {
    K.box(steel, 0.023, 0.071, 0.043, side * 0.04, 0.35, -1.468, 0.007);
    K.box(steel, 0.041, 0.073, 0.12, side * 0.08, 0.286, 0.435, 0.01);
  }
  K.fine(() => K.box(edge, 0.022, 0.043, 0.017, 0, 0.359, -1.465, 0.004));
  K.box(graphite, 0.191, 0.069, 0.168, 0, 0.262, 0.432, 0.009);
  K.torus(steel, 0.041, 0.011, 0, 0.321, 0.413, 8, 20).rotation.x = 0.04;
  // birdcage: a ring at the back, a closed bottom (no dust kicked up), slots in the top and sides
  K.cylinder(edge, 0.058, 0.058, 0.032, 0, 0.06, -2.056, 'z', 24);
  K.cylinder(graphite, 0.062, 0.062, 0.19, 0, 0.06, -2.15, 'z', 24);
  K.cylinder(inset, 0.033, 0.033, 0.004, 0, 0.06, -2.246, 'z', 16);
  K.fine(() => {
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.1 + i * 0.2);
      const s = K.box(inset, 0.022, 0.016, 0.12, Math.cos(a) * 0.056, 0.06 + Math.sin(a) * 0.056, -2.17, 0);
      s.rotation.z = a;
    }
  });

  // magazine (a group at the mag well)
  const Mg = K.group(0, -0.276, -0.344);
  magazine(Mg, P);
  const magHand = [-0.01, (-0.39 + 0.276) * SCALE, 0];

  const fore = K.pt(0, 0.06, -0.975); fore[1] -= 0.012;
  const gp = K.pt(...GRIP);
  return {
    mag: Mg.obj, bolt: Ch.obj,
    muzzle: K.pt(0, 0.06, -2.25), eject: K.pt(0.16, 0.13, -0.045), fore,
    ud: {
      grip: { y: gp[1], z: gp[2], rx: -0.41, w: 0.036, h: 0.084, d: 0.05 },
      magHand, carrier: Cr.obj, carrierTravel: 0.05, boltFire: 0,
    },
  };
}
