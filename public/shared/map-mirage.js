// Mirage: the zones, names and tactics of the map, in metres (x to the right and z down on the radar). map-mesh.js loads its triangles;
// map.js hands these tables to the game in the place of Dust2's, whose fields are explained there.
import { MAP_INFO } from './map-mesh.js';
import { post, hold, cells } from './map-places.js';

const [A, B] = MAP_INFO.sites, [CT, T] = MAP_INFO.buy;
export const SITES = { A: { ...A, minY: 4.4, maxY: 6.6 }, B: { ...B, minY: 4.9, maxY: 7 } };
export const BUYZONES = { T, CT };
export const SPAWNS = MAP_INFO.spawns;
export const SPAWN_LOOK = { T: [112, 60], CT: [48, 106] };
// [name, x, z, y?]: the nearest one names a place (y tells two floors apart)
export const CALLOUTS = [
  ['T Spawn', 116, 52], ['T Ramp', 111, 76], ['A Ramp', 91, 87], ['A Ramp', 100, 84],
  ['Palace', 98, 104], ['Palace', 108, 98], ['Palace Alley', 113, 84], ['Palace Alley', 118, 72], ['Balcony', 85, 99], ['Under Palace', 81, 106],
  ['A Site', 73, 102], ['Firebox', 66, 109], ['Stairs', 73, 88], ['Tetris', 79, 90], ['Jungle', 59, 83], ['Connector', 67.5, 73],
  ['Ticket Booth', 58, 109], ['CT', 48, 105], ['CT Spawn', 40, 96],
  ['Top Mid', 93, 60], ['Mid', 78, 65], ['Mid', 64, 65], ['Window', 54, 64], ['Window', 53, 75], ['Ladder Room', 48.5, 74],
  ['Catwalk', 82, 58], ['Catwalk', 67, 57], ['Short', 63, 50], ['Short', 55, 43], ['Underpass', 58.5, 53, 1], ['Underpass', 62, 37, 1], ['Underpass', 72, 37],
  ['B Site', 32, 41], ['Van', 20, 41], ['Bench', 24, 50], ['Market', 32, 62], ['Market Door', 25, 57], ['Side Alley', 43, 80],
  ['Apartments', 33, 29], ['Apartments', 42, 28.5], ['Apartments', 53, 30], ['Apartments', 66, 33.5], ['House', 77, 33], ['Back Alley', 90, 27], ['T Alley', 100, 35], ['T Alley', 91, 42],
];

// the names too small for the radar
export const QUIET = ['Stairs', 'T Ramp', 'Top Mid', 'Palace Alley', 'Balcony', 'Under Palace', 'Firebox', 'Tetris', 'Ticket Booth', 'CT', 'Window', 'Ladder Room', 'Underpass', 'Van', 'Bench', 'Market Door', 'Side Alley', 'House', 'Back Alley', 'T Alley', 'A Ramp'];
// sun: where it stands, seen from the middle of the map; shaded: what the shadows have to reach, the part with streets (the far houses need none)
export const LOOK = { sun: [-32, 78, -34], shaded: { min: [12, -1, 18], max: [126, 24, 121] } };
// behind the menu: from = where the camera stands, at = what it looks at
export const AREAS = [
  { id: 'mid', name: 'Mid', from: [87.8, 65.8], at: [66, 64], lore: 'Window, Connector, Catwalk. Win it and both sites are open.' },
  { id: 'a', name: 'A Site', from: [84.8, 92.8], at: [70, 99], lore: 'Ramp, Palace, Connector: three smokes and a prayer.' },
  { id: 'b', name: 'B Site', from: [44.8, 53], at: [30, 42], lore: 'Out of the Apartments, over the Van, past the Bench.' },
  { id: 'short', name: 'Catwalk', from: [84.3, 60], at: [63, 56], lore: 'The short way to B, if nobody watches the Window.' },
  { id: 'tsp', name: 'T Spawn', from: [117.5, 66], at: [113, 53], lore: 'Buy fast, decide faster. The round starts here.' },
];

// what is watched: the ways in, at the places a player shows first
const RAMP = [86, 88], PAL = [84, 99], CON = [67.5, 82], APPS = [33, 32.5], STEPS = [29, 32], ARCH = [49, 43], MID = [84, 65], TOP = [91, 58], CAT = [66, 57], CATW = [80, 58];

export const SPOTS = {
  A: { hold: cells([73, 105], [65, 101], [60, 106], [66, 86], [80, 105]), watchCT: [RAMP, PAL, CON], watchT: [[62, 107], [67, 86], [66, 91], [78, 105]] },
  B: { hold: cells([24, 49], [20, 41], [40, 50], [44, 37], [32, 41]), watchCT: [STEPS, ARCH, APPS], watchT: [[25.5, 53], [48, 43], [19, 39], [41, 50]] },
  mid: { hold: cells([54.5, 66.2], [67.5, 77], [62, 47]), watchCT: [MID, TOP, CATW] },
};

export const TACTICS = {
  // (the names bot.js knows, given to the like places here: see its *_ZONES lists; 'bshort' = Short and Catwalk, the way from Mid to B)
  zones: [
    ['btun', 25, 26, 35.5, 32, { B: 1 }],                  // the end of the Apartments and the steps down
    ['bsite', 16, 32, 45, 54.5, { B: 1 }],
    ['upper', 35.5, 26, 58, 35, { B: 1 }],                  // Apartments
    ['tunent', 58, 24, 81, 35.2, { B: 0.8 }],               // the hall of the Apartments and the House
    ['lower', 57.4, 35.2, 81, 39.7, { mid: 0.6, B: 0.4 }],  // Underpass
    ['bshort', 45, 34, 65.5, 49.4, { B: 1, mid: 0.3 }],     // Short, up to the arch
    ['lower', 57, 49.4, 60.6, 61, { mid: 0.8, B: 0.3 }],
    ['bshort', 60.6, 49.4, 87.5, 61, { B: 0.7, mid: 0.5 }], // Catwalk
    ['ctmid', 24, 54.5, 44.5, 66, { B: 0.8 }],              // Market
    ['doors', 51, 59, 56.9, 80, { mid: 0.8, A: 0.4 }],      // Window
    ['mid', 56.9, 61, 87.5, 68.3, { mid: 1 }],
    ['topmid', 75, 49, 98, 72, { mid: 0.6, B: 0.3, A: 0.2 }],
    ['short', 63.5, 68.3, 71.5, 80, { A: 1, mid: 0.6 }],    // Connector
    ['ashort', 51, 80, 72, 89, { A: 1 }],                   // Jungle
    ['longA', 82.5, 84, 96.5, 93, { A: 1 }],                // A Ramp
    ['ldoors', 82.9, 94, 112, 109, { A: 1 }],               // Palace
    ['asite', 62.5, 85.5, 83, 113, { A: 1 }],
    ['ctroad', 48, 102, 62.5, 115, { A: 0.7 }],             // Ticket Booth
    ['longside', 96.5, 73.5, 112, 92, { A: 0.8 }],          // the foot of the Ramp
    ['outlong', 104, 59, 121, 94, { A: 0.5 }],              // T Ramp, Palace Alley
    ['outT', 75, 24, 113.5, 49, { mid: 0.3, B: 0.4 }],      // T Alley, Back Alley
    ['ttun', 87, 37, 124, 72, {}],
    ['cttun', 26, 60, 63, 115, { A: 0.2, B: 0.2 }],
    ['ttun', 0, 0, 144, 144, {}],
  ],
  midRect: [57, 56, 93, 69],
  hideReg: { A: { x0: 48, z0: 78, x1: 106, z1: 118 }, B: { x0: 14, z0: 25, x1: 68, z1: 68 } },
  ways: { mainB: 'Apartments', mid: 'Top Mid', pushA: 'A Ramp', A: ['A Ramp', 'Palace', 'Connector'], B: ['Apartments', 'Short'], midWays: ['Top Mid', 'Catwalk'], openA: ['A Ramp', 'A Ramp', 'Palace'], own: { A: { connector: 1 }, B: { catwalk: 1 } } },
  holds: {
    A: [
      hold(63.5, 109, [RAMP, PAL], { awp: true }),                  // the Ticket Booth's corner
      hold(65, 91, [RAMP, PAL, CON], { rot: true }),                // Jungle
      hold(76, 103.5, [PAL, CON]),                                  // behind the boxes
      hold(72, 88, [RAMP, PAL, CON], { rot: true }),                // Stairs
    ],
    B: [
      hold(18, 37.5, [STEPS, APPS, ARCH], { awp: true, rot: true }), // behind the Van
      hold(30.5, 50.5, [ARCH, APPS], { rot: true }),                // Bench
      hold(50.5, 36, [STEPS, APPS, ARCH]),                          // Short, the corner
      hold(42.5, 40, [ARCH, APPS]),
    ],
    mid: [
      // Window, most rounds: from the corner beside its door. In the middle of the frame all of Mid, Top Mid and Catwalk see him, and the way to the other corner leads past it
      hold(54.5, 66.2, [CATW, TOP], { awp: true, p: 10 }), hold(52.75, 62, [[90, 64], MID], { awp: true }),
      hold(67.5, 77.5, [[67.5, 70]]),                               // Connector
    ],
  },
  laneHolds: {
    A: [{ ...hold(80, 106, [PAL, [82, 97]]), lane: 'palace' }, { ...hold(72, 102.5, [RAMP, [82, 89]]), lane: 'ramp' }, { ...hold(64.8, 87.5, [CON]), lane: 'short' }],
    B: [{ ...hold(19, 43.5, [STEPS]), lane: 'tunnel' }, { ...hold(41, 45.5, [ARCH]), lane: 'arch' }],
  },
  peeks: [
    { name: 'A Ramp', area: 'A', ...hold(84, 90, [[93, 88], [90, 87]], { rifle: true }) },
    { name: 'Ramp AWP', area: 'A', ...hold(57, 111, [[90, 87]], { awp: true }) },
    { name: 'Catwalk', area: 'mid', ...hold(63, 57, [CATW, TOP], { rifle: true }) },
    { name: 'Top Mid', area: 'mid', ...hold(54.5, 66.2, [CATW, TOP], { rifle: true, awp: true }) },    // (from the Window)
    { name: 'Apartments', area: 'B', ...hold(33, 34.5, [[33, 30]], { rifle: true }) },
  ],
  entries: [
    { name: 'Apartments', site: 'B', pt: [33, 31], feed: ['upper', 'tunent', 'btun'], smoke: [32, 32.8], fire: [32.5, 32.5], from: [[17, 33, 44, 54]] },
    { name: 'Short', site: 'B', pt: [51, 43], feed: ['bshort', 'mid'], smoke: [51.5, 43], fire: [51, 43], from: [[17, 33, 44, 54]] },
    { name: 'A Ramp', site: 'A', pt: [86, 88], feed: ['longA', 'longside', 'outlong'], smoke: [88, 87], fire: [87, 87.5], from: [[62, 86, 82, 109]] },
    { name: 'Palace', site: 'A', pt: [84, 99], feed: ['ldoors', 'outlong'], smoke: [82, 99], fire: [85, 99], from: [[62, 86, 82, 109]] },
    { name: 'Connector', site: 'A', pt: [67.5, 79], feed: ['short', 'mid', 'topmid'], smoke: [67.5, 76], fire: [67.5, 78], from: [[52, 80, 71, 96]] },
    { name: 'Catwalk', site: 'mid', pt: [66, 57], feed: ['bshort', 'topmid', 'mid'], smoke: [68, 58], fire: [68, 58], from: [[61, 41, 66, 54], [52, 60, 56.5, 67]] },
    { name: 'Top Mid', site: 'mid', pt: [87, 65], feed: ['mid', 'topmid'], smoke: [84, 65], fire: [80, 65], from: [[52, 60, 56.5, 67], [66, 68, 69, 79]] },
  ],
  earlyUtil: {
    A: { entry: 'A Ramp', smoke: [91, 87], fire: [92, 87], from: [], rects: [[62, 86, 80, 108]] },
    B: { entry: 'Apartments', smoke: [32, 32.8], fire: [33, 29.5], from: [], rects: [[18, 36, 45, 53]] },
  },
  staging: {
    A: { spots: cells([56, 108], [60, 83]), flash: [73, 100], fallback: cells([52, 107], [56, 83]), watch: [[63, 107], [66, 87]], zones: ['asite', 'ashort'] },
    B: { spots: cells([28, 62], [59, 44]), flash: [32, 44], fallback: cells([33, 62], [41, 64]), watch: [[25.5, 57]], zones: ['bsite', 'btun'] },
  },
  routes: {
    A: [{ name: 'ramp', via: cells([112, 74], [101, 84], [92, 88]), w: 0.5 }, { name: 'palace', via: cells([118, 76], [108, 90], [97, 105], [86.5, 105]), w: 0.32 }, { name: 'connector', via: cells([94, 62], [76, 65], [67.5, 72], [67.5, 82]), w: 0.18 }],
    B: [{ name: 'apps', via: cells([99, 34], [90, 27], [66, 33.5], [50, 29], [38, 29]), w: 0.5 }, { name: 'catwalk', via: cells([92, 50], [82, 58], [64, 54], [54, 43]), w: 0.32 },
      { name: 'underpass', via: cells([92, 50], [80, 64], [58.8, 56], [68, 38.6], [50, 29], [38, 29]), w: 0.18 }],
  },
  // the Ts take Mid behind smokes on the Window and Connector (SETUPS.T['mid:...']): they wait at `wait`, out of view of both, and cross (over) together; then down the Underpass or on to Short
  midTake: { p: 0.85, over: [58, 49.4, 88, 68.3], wait: cells([89, 51], [90, 50], [91, 51], [89, 49], [92, 49]), watch: [[82, 58], [84, 63]], smokes: { connector: ['window'], default: ['window', 'con'] }, by: { connector: [63.5, 68.3, 71.5, 84] } },   // (by: a way through this rect is of that kind)
  lurk: { A: cells([80, 58], [54, 30]), B: cells([100, 85], [100, 104]) },
  lookouts: [
    { r: [62, 86, 72, 98], at: [85, 88] },
    { r: [60, 41, 66, 56], at: [72, 58] },
    { r: [38, 48, 45, 55], at: [51, 43] },
    { r: [24, 54, 27, 61], at: [29, 32] },
  ],
  ctPlan: {
    flanks: [
      { name: 'Ramp back-fire', area: 'A', zones: ['longA', 'ldoors', 'longside', 'outlong'], via: cells([67.5, 72], [94, 62]), ...hold(111, 76, [[103, 76], [101, 80]]) },
      { name: 'Apartments back-fire', area: 'B', zones: ['btun', 'upper', 'tunent'], via: cells([64, 52], [92, 46]), ...hold(74, 32.5, [[62, 33.5], [66, 33.5]]) },
    ],
    postPlant: { A: cells([80, 105], [66, 109], [76, 104], [82, 90], [85, 99]), B: cells([24, 50], [20, 37], [44, 37], [32, 34], [41, 51], [26, 42]) },
    midKeep: { s: 40, at: [51, 59, 56.9, 72] },   // (bot.js midKeeper)
    midFall: hold(66, 82.5, [[67.5, 77]]),
    fireLanes: [
      { name: 'A Ramp', rects: [[82, 84, 104, 93]] }, { name: 'Palace', rects: [[80, 94, 112, 110]] }, { name: 'Connector', rects: [[63, 66, 72, 84]] },
      { name: 'Short', rects: [[45, 34, 66, 50]] }, { name: 'Catwalk', rects: [[60.6, 50, 88, 61]] }, { name: 'Top Mid', rects: [[69, 61, 98, 68.3]] }, { name: 'Apartments', rects: [[25, 25, 45, 34]] },
    ],
    extraHolds: {
      A: [hold(66.5, 109.5, [RAMP, PAL]), hold(67, 93, [RAMP, PAL, CON]), hold(80.5, 107, [PAL]), hold(74.5, 96.5, [RAMP, PAL])],
      B: [hold(31.5, 39, [STEPS, APPS, ARCH]), hold(38, 35, [STEPS, APPS]), hold(29.5, 52, [ARCH, APPS])],
      mid: [hold(62.5, 57, [CATW, TOP])],
    },
    midForward: [hold(54.5, 66.2, [CATW, TOP]), hold(67.5, 74, [[67.5, 68]]), hold(62.5, 55, [CATW]), hold(65, 58, [CATW, TOP])],
  },
  lanes: {
    A: [
      { name: 'ramp', edge: [84, 89], pts: [[84, 89], [88, 88], [93, 88]], tIn: 1, ctIn: 0.35 },
      { name: 'palace', edge: [83.5, 99], pts: [[83.5, 99], [85.5, 101], [85.5, 105]], tIn: 0.8, ctIn: 0.15 },
      { name: 'short', way: 'connector', edge: [66.5, 88], pts: [[66.5, 88], [67, 84], [67.5, 80]], tIn: 0.6, ctIn: 1 },
      { name: 'ticket', edge: [62.5, 107], pts: [[62.5, 107], [59, 107], [56, 107]], tIn: 0, ctIn: 1 },
    ],
    B: [
      { name: 'tunnel', way: 'apps', edge: [32.5, 31], pts: [[32.5, 31], [33, 29.5], [38, 29]], tIn: 1, ctIn: 0.25 },
      { name: 'arch', way: 'catwalk', edge: [46, 43], pts: [[46, 43], [51, 43], [57, 43]], tIn: 0.8, ctIn: 0.7 },
      { name: 'market', edge: [25.5, 53.5], pts: [[25.5, 53.5], [25.2, 57], [27, 61]], tIn: 0, ctIn: 1 },
    ],
  },
  postPlantLoc: { A: { default: [73, 102], front: [71, 98], back: [76, 105] }, B: { default: [32, 41], front: [32, 45], back: [31, 37.5] } },
  postPlantT: {
    A: [
      { name: 'Behind the boxes', area: 'Site', pos: post(76, 104.5), crouch: true, watch: ['ticket'], cover: [-0.9, 0.4], role: 'hold' },
      { name: 'Under Palace', area: 'Palace', pos: post(80.5, 107), crouch: false, watch: ['ticket'], cover: [-1, 0], role: 'hold' },
      { name: 'Tetris', area: 'Ramp', pos: post(77, 88), crouch: true, watch: ['short'], cover: [-1, 0], role: 'hold' },
      { name: 'Firebox', area: 'Firebox', pos: post(65.5, 101.5), crouch: true, watch: ['short'], cover: [-0.6, 0.8], role: 'peek' },
      { name: 'Balcony', area: 'Palace', pos: post(85, 99.5), crouch: true, watch: ['ticket', 'short'], cover: [-1, 0], role: 'far' },
      { name: 'A Ramp', area: 'Ramp', pos: post(87, 88), crouch: false, watch: ['short'], cover: [-1, 0], role: 'far' },
      { name: 'Ramp foot', area: 'Ramp', pos: post(97, 89), crouch: false, watch: [], cover: [-1, 0], role: 'time', maxD: 34 },
      { name: 'Palace', area: 'Palace', pos: post(98, 105.5), crouch: false, watch: [], cover: [-1, 0], role: 'time', maxD: 34 },
    ].map(s => ({ plantNear: ['default', 'front', 'back'], ...s })),
    B: [
      { name: 'Van', area: 'Van', pos: post(19.5, 40), crouch: true, watch: ['market'], cover: [0.4, 0.9], role: 'hold' },
      { name: 'Bench', area: 'Bench', pos: post(28.5, 52), crouch: true, watch: ['market'], cover: [-0.9, 0.4], role: 'peek' },
      { name: 'Site corner', area: 'Site', pos: post(31.5, 38), crouch: true, watch: ['arch'], cover: [0.9, 0.2], role: 'hold' },
      { name: 'Behind the pillar', area: 'Site', pos: post(32, 48.5), crouch: false, watch: ['market'], cover: [-0.5, 0.8], role: 'hold' },
      { name: 'Short corner', area: 'Short', pos: post(48, 36.5), crouch: false, watch: ['arch'], cover: [1, 0.2], role: 'far' },
      { name: 'Apartments', area: 'Apartments', pos: post(33, 30.5), crouch: false, watch: ['arch', 'market'], cover: [0, 1], role: 'far' },
      { name: 'Apartments hall', area: 'Apartments', pos: post(50, 29), crouch: false, watch: [], cover: [0, 1], role: 'time', maxD: 34 },
    ].map(s => ({ plantNear: ['default', 'front', 'back'], ...s })),
  },
  plantUtil: {
    A: [{ lane: 'ticket', smoke: [61, 107], cover: 0.9, fire: [61.5, 107], smokeFrom: [], fireFrom: [], rects: [[64, 90, 82, 108]] }, { lane: 'short', smoke: [66.5, 86], cover: 0.9, fire: [66.5, 86], smokeFrom: [], fireFrom: [], rects: [[64, 90, 82, 108]] }],
    B: [{ lane: 'market', smoke: [25.5, 54], cover: 0.8, fire: [25.5, 54.5], smokeFrom: [], fireFrom: [], rects: [[20, 34, 44, 51]] }, { lane: 'arch', smoke: [47.5, 43], cover: 0.9, fire: [47.5, 43], smokeFrom: [], fireFrom: [], rects: [[20, 34, 44, 51]] }],
  },
  ppExits: { A: cells([101, 82], [106, 76], [100, 106], [108, 96], [113, 72]), B: cells([50, 29], [60, 33.5], [68, 33.5], [66, 57], [76, 58]) },
  rush: {
    CT: [
      { name: 'Mid fight', kind: 'push', area: 'mid', mem: 'mid', w: 3, spots: cells([54.5, 66.2], [67.5, 71], [64, 57], [67.5, 74]), watch: [MID, CATW, TOP] },
      { name: 'Ramp push', kind: 'push', area: 'A', mem: 'A', w: 2.5, spots: cells([84, 87], [87, 88], [83, 91], [89, 86]), watch: [[98, 88], [101, 82]] },
      { name: 'B close stack', kind: 'ambush', area: 'B', mem: 'B', w: 1.5, spots: cells([26, 42], [40, 34], [31, 45], [22, 45]), watch: [STEPS, APPS] },
      { name: 'A close stack', kind: 'ambush', area: 'A', mem: 'A', w: 1.5, spots: cells([80, 106], [66, 100], [76, 88], [75, 105]), watch: [RAMP, PAL] },
    ],
    T: [
      { name: 'B rush', kind: 'rush', site: 'B', w: 3, routes: [cells([99, 34], [90, 27], [66, 33.5], [50, 29], [38, 29])] },
      { name: 'Ramp rush', kind: 'rush', site: 'A', w: 2.4, routes: [cells([112, 74], [101, 84], [92, 88])] },
      { name: 'Palace rush', kind: 'rush', site: 'A', w: 1.6, routes: [cells([118, 76], [108, 90], [97, 105], [86.5, 105])] },
      { name: 'Mid fight', kind: 'mid', site: null, w: 2.5, routes: [cells([94, 62], [76, 65], [67.5, 72], [67.5, 82]), cells([92, 60], [80, 58], [64, 54], [54, 43])] },
    ],
  },
  pistolMid: {
    zones: ['mid', 'topmid', 'bshort', 'doors', 'lower'],
    T: { via: cells([93, 52]), hold: cells([94, 62], [92, 57], [89, 60], [95, 66], [90, 69]), push: cells([84, 64], [78, 66], [80, 58], [84, 57], [74, 63]), watch: [[58, 64], [66, 58]], goAfter: 16 },
    CT: { hold: cells([53.5, 61.75], [67.5, 76], [63, 50], [67.5, 78], [54.5, 66.2]), push: cells([55, 62], [67.5, 73], [63, 54], [67.5, 75], [55, 65]), watch: [MID, CATW], goAfter: 18 },
  },
  roam: {
    mid: { legs: [
      { pos: post(67.5, 74), alt: post(66.5, 75), watch: [[67.5, 66], [66, 64]] }, { pos: post(67.5, 69), alt: post(66.5, 70), watch: [[80, 65], [72, 63]] },
      { pos: post(72, 65), alt: post(73, 63), watch: [[88, 65], [92, 62]] }] },
    cat: { legs: [
      { pos: post(63, 50), alt: post(62, 49), watch: [CAT, [70, 58]] }, { pos: post(66, 57), alt: post(64.5, 56), watch: [CATW, [84, 58]] }, { pos: post(75, 58), alt: post(74, 57), watch: [[90, 58], [93, 54]] }] },
    long: { legs: [
      { pos: post(80, 90), alt: post(79, 92), watch: [[88, 88]] }, { pos: post(87, 88), alt: post(85, 87), watch: [[99, 88]] }, { pos: post(94, 88), alt: post(92, 87), watch: [[101, 82]] }] },
    tun: { legs: [
      { pos: post(30, 34), alt: post(32, 34), watch: [[29.5, 30], [32.5, 31]] }, { pos: post(41, 35), alt: post(42, 37), watch: [ARCH] }] },
    defend: {
      A: [{ tol: 0.5, pos: post(57, 108), alt: post(56, 106), watch: [[66, 105], [80, 100]] }, { tol: 0.5, pos: post(63, 85), alt: post(60, 84), watch: [[67, 88], [67.5, 80]] }],
      B: [{ tol: 0.5, pos: post(25.5, 58), alt: post(28, 61), watch: [[25.5, 50]] }, { tol: 0.5, pos: post(41, 52), alt: post(38, 52), watch: [ARCH, APPS] }],
    },
  },
  // the first posts of a slow opening: the edge of each area, still on the Ts' side
  defaultPosts: [
    { key: 'B', pos: post(90, 27), watch: [[78, 27]], safe: true }, { key: 'long', pos: post(101, 84), watch: [[93, 88]], safe: false }, { key: 'top', pos: post(94, 62), watch: [[84, 64], [80, 58]], safe: true },
    { key: 'mid', pos: post(84, 56), watch: [[70, 58]], safe: false }, { key: 'B2', pos: post(92, 28), watch: [[78, 27]], safe: true },
  ],
  // where a sniper stands: T.<place> on the way in, site.<area> = a closed-in spot with one line, CT.<area> = the opening duel
  snipers: {
    T: {
      mid: [hold(91, 63.5, [[56, 64], [66, 64]]), hold(84, 63.5, [[56, 64], [66, 64]])],
      long: [hold(92, 87.5, [[80, 90], [72, 88.5]]), hold(88, 87, [[78, 90], [66, 92]])],
      short: [hold(84, 58, [[66, 57], [63, 57]]), hold(76, 58, [[64, 57]])],
      ctside: [hold(85, 100, [[66, 92], [73, 98]]), hold(83.5, 90, [[66, 92], [66, 97]])],
    },
    mid: { open: cells([54.5, 66.2], [54.25, 66]), deep: cells([54.25, 66.25], [54.75, 66.3]), watch: [MID, TOP, CATW] },
    site: {
      A: [['Ticket', 57, 111, [[90, 87]]], ['Short stairs', 72, 87.5, [CON]], ['Jungle', 65, 91.5, [RAMP]], ['Palace line', 80, 106.5, [PAL]]],
      B: [['Van', 18, 37.5, [STEPS, APPS]], ['Market', 27, 51, [ARCH]], ['Short corner', 50.5, 36, [APPS, STEPS]]],
    },
    CT: { A: [hold(57, 111, [[90, 87]], { name: 'Ticket AWP', awp: true, awpOnly: true })], mid: [hold(54.25, 66.2, [TOP, CATW], { name: 'Window AWP', awp: true, awpOnly: true })] },
  },
  // the ways a retake can go in, grp = the side it comes from
  retakeEntries: {
    A: [{ name: 'Ticket', grp: 'S', via: cells([56, 107]) }, { name: 'Jungle', grp: 'N', via: cells([58, 83]) }],
    B: [{ name: 'Market', grp: 'S', via: cells([28, 62]) }, { name: 'Short', grp: 'E', via: cells([67.5, 72], [64, 54], [55, 43]) }],
  },
  // where CTs wait for each other outside a site the Ts are on, hidden from it (bot.js joinEval): A the Ticket Booth and Jungle, B the Market
  joinAt: { A: cells([58.25, 105.25], [54.75, 104.75], [59.25, 86.25], [56.75, 84.75], [54.75, 84.75], [52.75, 104.75], [52.75, 83.75]), B: cells([27.75, 60.75], [29.75, 60.75], [27.75, 62.25], [31.75, 60.75], [33.25, 63.75], [36.25, 63.25]) },
  // the last guard of a quiet site: at its door towards the other one (bot.js shallowEval)
  shallow: { A: hold(62, 84, [[67.5, 82], [66.5, 88]]), B: hold(26, 60, [[25.4, 54]]) },
  // in and out of the lane at the Window: far back in line with it, beside it, and the steps from there into view
  midGap: { deep: cells([54.25, 66.25], [54.75, 66.3]), hide: cells([53, 67.5], [53, 69]), look: cells([54.5, 66.2], [54.25, 66]), watch: [MID, TOP] },
};
for (const k of ['A', 'B']) TACTICS.snipers.site[k] = TACTICS.snipers.site[k].map(([name, x, z, w]) => hold(x, z, w, { name, awp: true, awpOnly: true, safe: w[0].join() }));
export { LINEUPS } from './lineups-mirage.js';
export { SETUPS } from './setups-mirage.js';
