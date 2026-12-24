// The imported karambit aligns to the existing hand and finger-ring anchors. The procedural model is a load fallback.
//
// A karambit is held like a pistol grip (the handle is vertical, the fist wraps it), not like a straight knife:
//   * userData.grip     = the handle block: viewmodel.js puts the right hand there and bends the fingers round it
//                         (in third person the hand is on the origin);
//   * userData.blade    = the whole knife: the draw flourish and the inspect spin turn it in the fist;
//   * userData.pivot    = the finger ring: the flips and the inspect spin turn the knife about the ring (about X),
//                         the signature karambit twirl, instead of about the handle;
//   * view.tracks       = the slash / stab / inspectKnife arm keyframes of a hooked blade (viewmodel.js TRACKS format).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/loaders/GLTFLoader.js';
import { makeKit, palette, material } from './geom.js';

const SCALE = 0.19;
const GRIP = [0, 0.043, 0.181];
const RING = [0, 0.214, 0.171];
const ringPivot = new THREE.Vector3(...RING).sub(new THREE.Vector3(...GRIP)).multiplyScalar(SCALE);

// KARAMBIT by AvnisT, CC BY 4.0. See public/licenses/karambit.txt.
const modelUrl = new URL('../../assets/weapons/karambit.glb', import.meta.url);
globalThis.boot?.add();
const karambit = typeof document === 'undefined' ? null : await new GLTFLoader().loadAsync(modelUrl.href).catch(error => {
  console.warn('Using the fallback karambit because the GLB could not load.', error);
  return null;
}).finally(() => globalThis.boot?.done('the knife'));
const assetGrip = new THREE.Vector3(0.287, 1.55, 5.29);
const assetRing = new THREE.Vector3(0.287, 0.55, 6.85);
const assetTip = new THREE.Vector3(0.287, -0.04, -3.52);
const gripToRing = assetRing.clone().sub(assetGrip);
const modelScale = 1.15 * ringPivot.length() / gripToRing.length();
function knifeBasis(normal, up) {
  return new THREE.Matrix4().makeBasis(normal, up, normal.clone().cross(up));
}
const sourceBasis = knifeBasis(new THREE.Vector3(-1, 0, 0), gripToRing.normalize());
const gripBasis = knifeBasis(new THREE.Vector3(1, 0, 0), ringPivot.clone().normalize());
const alignment = new THREE.Quaternion().setFromRotationMatrix(gripBasis.multiply(sourceBasis.transpose()));
// Enlarge around the finger ring so the GLB stays on the existing animation pivot.
const modelOffset = assetRing.clone().applyQuaternion(alignment).multiplyScalar(-modelScale).add(ringPivot);

function knifeParts(blade, tip) {
  return {
    blade, muzzle: tip, eject: [0.03, 0.03, 0], fore: [-0.02, -0.06, 0.03],
    ud: {
      grip: { y: 0, z: 0, rx: -0.1, w: 0.04, h: 0.084, d: 0.047 },
      pivot: ringPivot.toArray(),
    },
  };
}

const Z = [0, 0, 0, 0, 0, 0];
export const view = {
  // base pose (the straight knife uses [0.17, -0.165, -0.45]) and extra rotation instead of the knife's own (0.1, 0.22, -0.12)
  // (the forearm comes from the lower right, so that the blade shows beside a fist on a straight wrist)
  pos: [0.15, -0.095, -0.42], rot: [0.1, 0.22, 0.3],
  // horizontal hold (user request 2026-11-13): the fist + knife turned ~100 deg to the left about the forearm
  // (viewmodel.js wristRoll), so the handle lies across the screen instead of upright; wristBend: the fist brought into line
  // with the forearm (on its own a pistol grip leaves the wrist bent 53 deg to the little finger's side, a wrist does ~35)
  wristRoll: 1.75, wristBend: 0.42,
  // light slashes: the blade lies flat and leads with its edge, across the screen (the tracks slashR / slashL are drawn for this hold)
  slashHold: { rot: [0.1, 0.22, -0.12], wristRoll: Math.PI / 2, wristBend: 0 },
  // hand: forearm / grip tweaks merged into the right hand's makeArm options
  hand: { foreRx: 0.78, foreRy: -0.1 },
  tracks: {
    // forehand: the wrist cocks, the hooked blade sweeps across and the point drags through
    slashR: [[0, ...Z], [0.16, 0.02, 0.03, 0.02, 0.18, -0.2, -0.22], [0.42, -0.14, 0.05, -0.07, 0.34, 0.78, 0.95], [0.58, -0.15, 0.045, -0.07, 0.3, 0.84, 1.02], [1, ...Z]],
    // backhand (every 2nd light attack): from the left back across to the right, a plain swing, no wrist flip
    slashL: [[0, ...Z], [0.18, -0.13, 0.05, 0.0, 0.26, 0.58, 0.22], [0.44, -0.1, -0.01, -0.07, 0.22, -0.36, -0.24], [0.6, -0.1, -0.02, -0.06, 0.2, -0.42, -0.26], [1, ...Z]],
    // heavy: an uppercut hook (2026-11-13): the hand drops low and pulls back in the wind-up, then the hook is
    // driven up and forward through the target, held, recover (the forearm is turned over for the whole hook: meleeWrist)
    stab: [[0, ...Z], [0.2, 0.0, -0.06, 0.04, -0.15, 0.04, 0], [0.36, -0.07, 0.15, -0.16, 0.25, 0.1, 0.0], [0.56, -0.07, 0.152, -0.15, 0.26, 0.1, 0.0], [1, ...Z]],
    // inspect: show the blade side-on, hold it up, back to rest (the ring twirl itself is `inspectSpin`)
    inspectKnife: [[0, ...Z], [0.2, -0.05, 0.04, 0.02, 0.34, 0.3, 0.2], [0.56, -0.05, 0.045, 0.02, 0.36, 0.34, 0.22], [0.72, -0.02, 0.03, 0.01, 0.22, 0.1, -0.1], [0.86, -0.02, 0.03, 0.01, 0.22, 0.1, -0.1], [1, ...Z]],
  },
  // extra wrist roll about the forearm during a melee track, keys [u, rad] (+ = left, added to wristRoll):
  // heavy: in the wind-up the forearm turns over (palm towards the face, the thumb up), so that the blade points forward and to the
  // left past the fist, and stays so through the whole upward hook (the arm carries the point from below to above); only then does it
  // turn slowly back to the horizontal hold
  meleeWrist: { stab: [[0, 0], [0.18, -2.3], [0.58, -2.3], [0.95, 0], [1, 0]] },
  // light attacks alternate forehand / backhand (viewmodel.js knife())
  altSlash: true,
  // inspect: one full turn about the ring, then the knife is rolled over in the hand and back; (u, sm) -> [about X, about Z]
  inspectSpin: (u, sm) => [Math.PI * 2 * sm(0.28, 0.58, u), Math.PI * sm(0.64, 0.74, u) - Math.PI * sm(0.78, 0.88, u)],
};

// anodized blade: a diagonal spectrum gradient with fine lines (first person); a flat blue-violet without a DOM
let anodizedMat;
function anodized() {
  if (anodizedMat) return anodizedMat;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const spectrum = ctx.createLinearGradient(0, 0, 512, 64);
    spectrum.addColorStop(0, '#25c9cb'); spectrum.addColorStop(0.34, '#305be0'); spectrum.addColorStop(0.65, '#943ce1');
    spectrum.addColorStop(0.88, '#db5296'); spectrum.addColorStop(1, '#f39597');
    ctx.fillStyle = spectrum;
    ctx.fillRect(0, 0, 512, 64);
    for (let y = 1; y < 64; y += 2) {
      ctx.fillStyle = y % 4 === 1 ? '#ffffff0e' : '#080b251e';
      ctx.fillRect(0, y, 512, 1);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.offset.set(0.81, 0.61); map.repeat.set(0.83, 0.65);
    anodizedMat = material(0xece6ff, 0.29, 0.55, { map });
  } catch { anodizedMat = material('#6a5ee0', 0.29, 0.55); }
  return anodizedMat;
}

function buildFallback(g, hq) {
  const K = makeKit(g, { hq, k: SCALE, origin: GRIP });
  const P = palette(hq), { graphite, rubber, inset } = P;
  const steel = hq ? anodized() : P.M('#6a5ee0'), edge = P.M('#98e0e4', 'steel');
  const B = K.group(...GRIP, { abs: true });   // the whole knife (origin = the grip centre)

  // One continuous claw curve (2026-11-13, generated by a centreline whose bend grows from the ring to the point):
  // the handle runs down from the finger ring, the hawkbill blade bends forward and up from the guard, the concave
  // inside (finger grooves, the cutting edge) faces forward / up and the convex back / spine faces back / down
  B.profile(steel, [[0.255, -0.153], [0.247, -0.199], [0.238, -0.246], [0.227, -0.299], [0.213, -0.352], [0.192, -0.402],
    [0.163, -0.446], [0.129, -0.486], [0.091, -0.526], [0.052, -0.56], [0.01, -0.589], [-0.033, -0.616],
    [-0.077, -0.638], [-0.127, -0.659], [-0.174, -0.674], [-0.222, -0.685], [-0.27, -0.693], [-0.322, -0.697],
    [-0.37, -0.697], [-0.418, -0.693], [-0.464, -0.685], [-0.51, -0.674], [-0.558, -0.658], [-0.599, -0.637],
    [-0.635, -0.604], [-0.589, -0.602], [-0.546, -0.605], [-0.5, -0.607], [-0.458, -0.606], [-0.417, -0.603],
    [-0.376, -0.597], [-0.336, -0.589], [-0.294, -0.578], [-0.256, -0.565], [-0.219, -0.55], [-0.184, -0.532],
    [-0.147, -0.51], [-0.116, -0.488], [-0.086, -0.463], [-0.058, -0.437], [-0.033, -0.408], [-0.009, -0.376],
    [0.011, -0.345], [0.027, -0.312], [0.045, -0.281], [0.061, -0.249], [0.072, -0.209], [0.08, -0.169],
    [0.087, -0.129]], 0.057, 0, 0.012, [], { uv: 'native' });
  for (const side of [-1, 1]) {
    // ground edge bevel on both faces (the inner, concave edge), handle scales, pins, grip ridges
    B.profile(edge, [[0.045, -0.281], [0.027, -0.312], [0.011, -0.345], [-0.009, -0.376], [-0.033, -0.408], [-0.058, -0.437],
      [-0.086, -0.463], [-0.116, -0.488], [-0.147, -0.51], [-0.184, -0.532], [-0.219, -0.55], [-0.256, -0.565],
      [-0.294, -0.578], [-0.336, -0.589], [-0.376, -0.597], [-0.417, -0.603], [-0.458, -0.606], [-0.5, -0.607],
      [-0.546, -0.605], [-0.589, -0.602], [-0.635, -0.604], [-0.595, -0.623], [-0.553, -0.636], [-0.505, -0.641],
      [-0.461, -0.641], [-0.417, -0.638], [-0.374, -0.632], [-0.331, -0.624], [-0.287, -0.613], [-0.246, -0.599],
      [-0.207, -0.583], [-0.169, -0.564], [-0.131, -0.541], [-0.097, -0.517], [-0.065, -0.491], [-0.035, -0.463],
      [-0.008, -0.432], [0.019, -0.398], [0.04, -0.364], [0.058, -0.329], [0.078, -0.295]], 0.006, side * 0.029, 0.002);
    B.profile(graphite, [[0.273, 0.14], [0.273, 0.116], [0.273, 0.088], [0.272, 0.064], [0.272, 0.036], [0.271, 0.011],
      [0.27, -0.014], [0.268, -0.042], [0.266, -0.067], [0.263, -0.096], [0.26, -0.121], [0.257, -0.146],
      [0.253, -0.174], [0.249, -0.2], [0.243, -0.228], [0.238, -0.253], [0.231, -0.282], [0.223, -0.311],
      [0.042, -0.251], [0.012, -0.226], [0.011, -0.202], [0.047, -0.188], [0.069, -0.167], [0.086, -0.148],
      [0.083, -0.122], [0.072, -0.098], [0.082, -0.077], [0.098, -0.053], [0.092, -0.03], [0.08, -0.003],
      [0.09, 0.019], [0.104, 0.041], [0.095, 0.067], [0.083, 0.09], [0.083, 0.117], [0.083, 0.14]],
    0.053, side * 0.046, 0.012);
    B.fine(() => {
      for (const [z, y] of [[0.177, 0.059], [0.171, -0.059], [0.156, -0.179]]) {
        B.cylinder(steel, 0.023, 0.023, 0.018, side * 0.072, y, z, 'x', 16);
        B.cylinder(inset, 0.009, 0.009, 0.019, side * 0.081, y, z, 'x', 12);
      }
      for (const [z, y, r] of [[0.207, 0.038, -0.031], [0.205, 0.004, -0.048], [0.204, -0.031, -0.067], [0.201, -0.068, -0.09], [0.197, -0.103, -0.113], [0.193, -0.137, -0.138]]) B.box(rubber, 0.013, 0.017, 0.10, side * 0.073, y, z, 0.006).rotation.x = r - 0.3;
    });
  }
  B.torus(steel, 0.083, 0.026, ...RING, 12, 36).rotation.y = Math.PI / 2;

  return knifeParts(B.obj, K.pt(0, -0.604, -0.635));
}

export function build(g, hq) {
  if (!karambit) return buildFallback(g, hq);
  const blade = new THREE.Group();
  const model = karambit.scene.clone(true);
  model.name = 'Karambit GLB';
  model.quaternion.copy(alignment);
  model.scale.setScalar(modelScale);
  model.position.copy(modelOffset);
  if (!hq) model.traverse(mesh => {
    if (!mesh.isMesh) return;
    // World lighting has no viewmodel reflection map. Keep the textured blade readable there.
    mesh.material = mesh.material.clone();
    mesh.material.metalness = Math.min(mesh.material.metalness, 0.35);
    mesh.material.roughness = Math.max(mesh.material.roughness, 0.35);
  });
  blade.add(model);
  g.add(blade);
  const tip = assetTip.clone().applyQuaternion(alignment).multiplyScalar(modelScale).add(modelOffset);
  return knifeParts(blade, tip.toArray());
}
