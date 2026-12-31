// Inferno, on trial (map-id.js): the zones, names and tactics of the map, in metres (x to the right and z down on the radar), in the form of map-mirage.js.
import { MAP_INFO } from './map-mesh.js';
import { post, hold, cells } from './map-places.js';

const [A, B] = MAP_INFO.sites, [CT, T] = MAP_INFO.buy;
export const SITES = { A: { ...A, minY: 5, maxY: 7.6, floor: 5.73, mid: [109.5, 93.5] }, B: { ...B, minY: 5, maxY: 7.6, floor: 5.76, mid: [70, 31.5] } };   // (B's middle is the fountain)
export const BUYZONES = { T, CT };
export const SPAWNS = MAP_INFO.spawns;
export const SPAWN_LOOK = { T: [24.5, 103], CT: [108, 60] };
// [name, x, z, y?]: the nearest one names a place (y tells two floors apart)
export const CALLOUTS = [
  ['T Spawn', 20, 90], ['T Spawn', 20, 98], ['T Spawn', 21, 108], ['T Street', 32, 93], ['T Street', 28, 100], ['T Street', 29, 113], ['Lower Mid', 39, 106, 1.8], ['Lower Mid', 39, 115, 1.8], ['Lower Mid', 44, 91, 1.8],
  ['T Ramp', 48, 85], ['T Ramp', 56, 85], ['Second Mid', 50, 110, 2.5], ['Second Mid', 60, 110, 3], ['Second Mid', 72, 110, 4], ['Second Mid', 81, 101, 4.5], ['Underpass', 66.7, 93, 2.4], ['Underpass', 66.7, 102, 2.4],
  ['Mid', 65, 87, 4.5], ['Mid', 66, 93, 4.6], ['Mid', 78, 93, 4.7], ['Mid', 89, 93, 5], ['Top Mid', 96, 80], ['Top Mid', 96, 91], ['Top Mid', 96, 101],
  ['Upstairs', 48, 101, 6.7], ['Bridge', 50.5, 110, 6.9], ['Kitchen', 57, 99.5, 6.7], ['Deck', 62, 105, 7.3], ['T Apartments', 53, 120, 6.7], ['T Apartments', 64, 120, 6.5], ['Boiler', 75, 121], ['Boiler', 82, 121],
  ['Apartments', 88, 121], ['Apartments', 89, 112, 8.6], ['Apartments', 89, 102, 8.6], ['Apartments', 97, 114, 8.6], ['Apartments', 106, 114, 8.6], ['Balcony', 112, 112, 8.6],
  ['Pit', 118, 116, 4.9], ['Pit', 124.5, 110, 4.9], ['Graveyard', 122.5, 100], ['A Site', 110, 95], ['A Site', 118, 95], ['A Site', 110, 105], ['Short', 101, 97], ['Truck', 118, 83],
  ['Long', 101, 78.5], ['Long', 111, 78.5], ['Arch', 106, 71], ['Library', 123, 69], ['Library', 125.6, 75], ['CT Spawn', 121, 54], ['CT Spawn', 108, 60], ['CT Spawn', 106, 44], ['CT', 95, 34],
  ['Banana', 65, 76], ['Banana', 65, 66], ['Banana', 74, 55], ['Banana', 82, 53], ['B Site', 69, 37], ['B Site', 80, 40], ['Coffins', 66, 24], ['B Site', 77.5, 18.5], ['Ruins', 84, 24], ['Ruins', 90, 27], ['Ruins', 90, 38],
];
// the names too small for the radar
export const QUIET = ['T Street', 'Lower Mid', 'T Ramp', 'Underpass', 'Top Mid', 'Upstairs', 'Bridge', 'Kitchen', 'Deck', 'T Apartments', 'Balcony', 'Graveyard', 'Truck', 'Library', 'CT', 'Coffins', 'Ruins'];
// sun: where it stands, seen from the middle of the map (CS2's own: 63 degrees up); shaded: what the shadows have to reach
export const LOOK = { sun: [31, 78, 24], shaded: { min: [13, -1, 13], max: [131, 24, 129] } };
// behind the menu: from = where the camera stands, at = what it looks at
export const AREAS = [
  { id: 'banana', name: 'Banana', from: [65, 70], at: [74, 54], lore: 'The narrow way to B. Whoever owns it owns the round.' },
  { id: 'mid', name: 'Mid', from: [70, 92], at: [92, 93], lore: 'Short to the right, Long to the left, someone waiting on both.' },
  { id: 'a', name: 'A Site', from: [120, 104], at: [109, 94], lore: 'Out of the Balcony, over from Short, and never forget the Pit.' },
  { id: 'b', name: 'B Site', from: [81, 43], at: [68, 33], lore: 'Two ways in, one of them on fire.' },
  { id: 'tsp', name: 'T Spawn', from: [21, 103], at: [19, 88], lore: 'Buy fast, decide faster. The round starts here.' },
];

// what is watched: the ways in, at the places a player shows first
const SHORT = [104, 107], LONG = [118, 84], BALC = [111.5, 112], TOPMID = [96, 92.5], MIDL = [84, 93.5], ARCHL = [97, 78.5];
const BEND = [66.5, 64], HALF = [69, 59], LANE = [80, 47], EXIT = [79, 41], ROAD = [88, 37];

export const SPOTS = {
  A: { hold: cells([119, 114], [122, 101.5], [113, 92], [107.5, 99], [118, 90]), watchCT: [SHORT, LONG, BALC], watchT: [[120, 112], [106, 106], [118, 83], [122, 101]] },
  B: { hold: cells([64, 29], [78, 34], [63, 41], [71, 27], [73.5, 34]), watchCT: [EXIT, LANE, ROAD], watchT: [[87, 37.5], [80, 43], [70, 26], [84, 27]] },
  mid: { hold: cells([117, 77.5], [113, 79], [106, 73]), watchCT: [MIDL, TOPMID, ARCHL] },
};

export const TACTICS = {
  // (the names bot.js knows, given to the like places here: see its *_ZONES lists)
  zones: [
    ['btun', 76.5, 40, 83.7, 51, { B: 1 }],                 // the top of Banana, the way into the site
    ['bsite', 58, 15, 80, 46, { B: 1 }],
    ['ctmid', 80, 17, 98, 40, { B: 0.8 }],                  // Ruins and the road from the CTs
    ['upper', 67.5, 51, 88, 61, { B: 1 }],                  // the wide part of Banana: car and sandbags
    ['tunent', 55, 60, 72, 76, { B: 0.5 }],                 // the bend
    ['lower', 59, 76, 67, 85, { B: 0.4, mid: 0.2 }],        // the foot of Banana
    ['mid', 60, 85, 93, 97, { mid: 1 }],
    ['ldoors', 84.5, 97, 93, 121, { A: 1, mid: 0.2 }],      // the stairs of the Apartments, up from Boiler and down to Top Mid
    ['topmid', 92, 82, 99.5, 103, { mid: 0.7, A: 0.6 }],
    ['longA', 92, 75, 121.2, 82, { A: 0.9, mid: 0.3 }],     // Long
    ['longA', 115.5, 82, 124, 88, { A: 1 }],                // Truck
    ['short', 93, 103, 107, 110.2, { A: 1, mid: 0.3 }],     // Short
    ['ashort', 107, 103, 113.5, 110.2, { A: 1 }],
    ['ldoors', 93, 110.2, 113.2, 118, { A: 1 }],            // Apartments, Balcony
    ['asite', 105, 87.5, 127.5, 121, { A: 1 }],             // with the Pit and the Graveyard
    ['doors', 104.4, 66.2, 127, 80, { mid: 0.6, A: 0.6 }],  // Arch, Library
    ['longside', 66, 111, 93, 127, { A: 0.6 }],             // Boiler
    ['smid', 66, 95, 84.5, 111, { mid: 0.6, A: 0.3 }],     // Second Mid
    ['outT', 44, 82, 61, 90, { mid: 0.3, B: 0.3 }],         // T Ramp
    ['cttun', 98, 30, 127, 67, { A: 0.2, B: 0.2 }],
    ['ttun', 0, 0, 144, 144, {}],
  ],
  midRect: [66, 87, 99, 97],
  hideReg: { A: { x0: 93, z0: 74, x1: 128, z1: 121 }, B: { x0: 58, z0: 15, x1: 98, z1: 61 } },
  ways: { mainB: 'Banana', mid: 'Mid', pushA: 'Short', A: ['Short', 'Long', 'Apartments'], B: ['Banana', 'Top Banana'], midWays: ['Mid'], openA: ['Short', 'Long', 'Apartments'], own: { A: { truck: 2 }, B: { ct: 0 } } },
  holds: {
    A: [
      hold(119, 109, [[109, 105.5], BALC], { awp: true, p: 1.5 }),   // Pit
      hold(122, 101.5, [[108, 106]], { rot: true, p: 2.5 }),                 // Graveyard
      hold(113.5, 100.5, [[108, 105]], { rot: true, p: 1.5 }),            // the front of the site
      hold(107.5, 99, [[110, 106], BALC]),                           // behind the boxes
    ],
    B: [
      hold(78, 34, [EXIT, LANE], { rot: true }),                     // the pocket beside the way in
      hold(73, 38, [EXIT]),                                          // the fountain
      hold(66, 40.5, [EXIT], { rot: true }),                         // the far side of the site
      hold(88, 38.5, [EXIT], { awp: true }),                         // the road
    ],
    mid: [
      hold(118, 77.5, [ARCHL], { awp: true, p: 4 }),                 // the end of Long
      hold(106, 73, [[106, 78]]),                                    // Arch (midGap)
      hold(113, 79, [ARCHL]),                                        // Long, further in
    ],
  },
  laneHolds: {
    A: [{ ...hold(121, 109, [BALC]), lane: 'apps' }, { ...hold(119, 104, [SHORT]), lane: 'short' }, { ...hold(119, 95, [LONG]), lane: 'truck' }],
    B: [{ ...hold(78, 36, [LANE]), lane: 'banana' }, { ...hold(74.5, 39, [EXIT]), lane: 'banana' }],
  },
  peeks: [
    { name: 'Short', area: 'A', ...hold(113.5, 105, [SHORT, [100, 106]], { rifle: true }) },
    { name: 'Balcony', area: 'A', ...hold(108, 112, [[104, 115]], { rifle: true }) },
    { name: 'Mid', area: 'mid', ...hold(101, 78, [[96.5, 81]], { rifle: true }) },
    { name: 'Banana', area: 'B', ...hold(76, 55, [HALF], { rifle: true }) },
    { name: 'Banana AWP', area: 'B', ...hold(82, 53, [[70, 58]], { awp: true }) },
  ],
  entries: [
    { name: 'Banana', site: 'B', pt: [67, 62.5], feed: ['tunent', 'lower'], smoke: [67.5, 62], fire: [66.5, 63.5], from: [[70, 51, 84, 60]] },
    { name: 'Top Banana', site: 'B', pt: [80, 49], feed: ['upper', 'tunent'], smoke: [80, 48], fire: [80, 50], from: [[60, 30, 80, 45], [80, 36, 94, 40]] },
    { name: 'Short', site: 'A', pt: [97, 104], feed: ['topmid', 'mid'], smoke: [98, 105.5], fire: [97, 103.5], from: [[106, 88, 121, 112]] },
    { name: 'Long', site: 'A', pt: [97.5, 80], feed: ['topmid', 'mid'], smoke: [98, 79], fire: [97, 80], from: [[108, 75, 121, 87], [104.5, 66, 108, 77]] },
    { name: 'Apartments', site: 'A', pt: [107.5, 113], feed: ['ldoors', 'longside'], smoke: [111, 112], fire: [111, 112], from: [[106, 88, 121, 118]] },
    { name: 'Mid', site: 'mid', pt: [88, 93.5], feed: ['mid', 'outT'], smoke: [88, 93.5], fire: [89, 93.5], from: [[93, 82, 99, 104]] },
  ],
  earlyUtil: {
    A: { entry: 'Short', smoke: [98, 105], fire: [97, 103.5], from: [], rects: [[106, 88, 121, 112]] },
    B: { entry: 'Banana', smoke: [67.5, 62], fire: [66.5, 64], from: [], rects: [[70, 51, 84, 60]] },
  },
  staging: {
    A: { spots: cells([122, 71], [106, 71]), flash: [113, 98], fallback: cells([122, 71], [107, 69]), watch: [[118, 90], [106, 78]], zones: ['asite', 'ashort'] },
    B: { spots: cells([97, 35], [90, 27]), flash: [70, 32], fallback: cells([98, 35], [88, 26]), watch: [[82, 38]], zones: ['bsite', 'btun'] },
  },
  routes: {
    A: [{ name: 'short', via: cells([62, 90], [84, 93.5], [96, 97], [99, 107]), w: 0.36 }, { name: 'truck', via: cells([62, 90], [84, 93.5], [96.5, 82], [108, 78.5], [118, 82]), w: 0.24 },
      { name: 'apps', via: cells([60, 109], [82, 115], [88, 123], [91, 114], [104, 115], [110.5, 112]), w: 0.4 }],
    B: [{ name: 'banana', via: cells([60, 85.5], [63, 78], [66.5, 65], [74.5, 56.5], [80, 50]), w: 0.92 }, { name: 'ct', via: cells([62, 90], [84, 93.5], [96.5, 82], [106, 74], [110, 62], [114, 38], [92, 36]), w: 0.08 }],
  },
  // the Ts take Banana together: they wait at its foot, out of view of the car and the sandbags, until the top is smoked, the sandbags burn and a flash is out (SETUPS.T['mid:...'])
  midTake: { p: 0.85, any: true, over: [67.5, 46, 84, 61], wait: cells([64, 79.5], [64, 81], [63, 82.5], [62.5, 80], [62, 78]), watch: [[66, 70]], smokes: { default: ['top', 'sand', 'pop'] }, last: 'pop', by: {} },
  // the CTs hold it first (bot.js outpostGoal): front = the car and the sandbags, back = the top lane
  outpost: { site: 'B', p: 0.8, zones: ['btun', 'upper', 'tunent', 'lower'], door: 'btun',
    front: [hold(73.5, 54.5, [HALF, BEND]), hold(77.5, 54, [HALF]), hold(77, 56.5, [[71, 58]]), hold(81, 54.5, [[71, 58]]), hold(82.5, 53, [HALF], { awp: true }), hold(80.5, 52, [HALF], { awp: true })],
    back: [hold(80, 45, [[80, 53]]), hold(78.5, 42, [[80, 52]]), hold(78, 36, [LANE]), hold(81, 38, [LANE], { awp: true })] },
  lurk: { A: cells([64, 74], [74, 93]), B: cells([86, 93.5], [98, 115]) },
  lookouts: [
    { r: [108, 98, 127, 121], at: [111, 112] },
    { r: [115, 75, 124, 90], at: [98, 78.5] },
    { r: [68, 51, 84, 60], at: [66.5, 64] },
    { r: [80, 24, 98, 40], at: [80, 43] },
  ],
  ctPlan: {
    flanks: [
      { name: 'Apartments back-fire', area: 'A', zones: ['ldoors', 'longside', 'short'], via: cells([96.5, 82], [92.5, 98.5]), ...hold(91, 107, [[91, 114]]) },
      { name: 'Banana back-fire', area: 'B', zones: ['btun', 'upper', 'tunent'], via: cells([96.5, 82], [84, 93.5]), ...hold(63, 85, [[63, 76]]) },
    ],
    postPlant: { A: cells([119, 115], [122, 102], [111, 107], [118, 85], [107, 99], [101, 106]), B: cells([62, 41], [70, 27], [78, 34], [80, 46], [64, 29], [74, 19]) },
    midFall: hold(106, 71, [[106, 78]]),
    fireLanes: [
      { name: 'Banana', rects: [[61, 60, 72, 76]] }, { name: 'Top Banana', rects: [[68, 46, 84, 60]] }, { name: 'Short', rects: [[93, 102, 108, 110]] },
      { name: 'Long', rects: [[93, 75, 121.3, 82]] }, { name: 'Apartments', rects: [[104, 110.3, 113.2, 117]] }, { name: 'Mid', rects: [[66, 88, 94, 97]] },
    ],
    extraHolds: {
      A: [hold(118, 88, [LONG, [119, 80]]), hold(126, 109.3, [[114, 113]]), hold(114.5, 104.5, [SHORT, BALC]), hold(110, 92, [[118, 92]])],
      B: [hold(70.5, 24, [[72, 32]]), hold(62.5, 34, [[75, 39]]), hold(85, 27, [[90, 29]]), hold(81.5, 38, [LANE])],
      mid: [hold(106.5, 72, [[106, 78.5]]), hold(120, 78, [ARCHL], { awp: true })],
    },
    midForward: [hold(99, 78, [[96.5, 87]]), hold(102, 79, [[96.5, 81]]), hold(106.5, 77.5, [ARCHL]), hold(96.5, 82, [[96, 91]])],
  },
  // (no way or lane is called 'long' here: that name starts bot.js's Dust2 plays)
  lanes: {
    A: [
      { name: 'short', edge: [107, 106], pts: [[107, 106], [103, 106], [98, 106]], tIn: 1, ctIn: 0.1 },
      { name: 'truck', edge: [118, 87], pts: [[118, 87], [118, 83], [116, 79]], tIn: 0.7, ctIn: 0.9 },
      { name: 'apps', edge: [112, 112], pts: [[112, 112], [110, 112], [108, 113]], tIn: 0.9, ctIn: 0 },
      { name: 'library', edge: [119, 80], pts: [[119, 80], [122, 78.5], [125, 77]], tIn: 0, ctIn: 1 },
    ],
    B: [
      { name: 'banana', edge: [79, 42], pts: [[79, 42], [80, 46], [80, 51]], tIn: 1, ctIn: 0.1 },
      { name: 'road', way: 'ct', edge: [81, 38], pts: [[81, 38], [86, 38], [91, 37]], tIn: 0.1, ctIn: 1 },
      { name: 'ruins', edge: [77, 19], pts: [[77, 19], [81, 19.5], [84, 21]], tIn: 0, ctIn: 0.6 },
    ],
  },
  postPlantLoc: { A: { default: [109, 93.5], front: [107, 98.5], back: [113, 92] }, B: { default: [66, 32], front: [73.5, 36.5], back: [65, 41] } },
  postPlantT: {
    A: [
      { name: 'Pit', area: 'Pit', pos: post(119, 113.5), crouch: false, watch: ['truck', 'library'], cover: [-1, 0], role: 'far' },
      { name: 'Graveyard', area: 'Graveyard', pos: post(122, 101.5), crouch: true, watch: ['truck'], cover: [-1, 0], role: 'hold' },
      { name: 'Behind the boxes', area: 'Site', pos: post(107, 99.5), crouch: true, watch: ['truck'], cover: [1, 0], role: 'hold' },
      { name: 'Balcony', area: 'Apartments', pos: post(111, 111), crouch: true, watch: ['truck'], cover: [0, 1], role: 'far' },
      { name: 'Short', area: 'Short', pos: post(104, 105.5), crouch: false, watch: ['short'], cover: [0, 1], role: 'far' },
      { name: 'Site corner', area: 'Site', pos: post(114.5, 103), crouch: true, watch: ['truck'], cover: [0, 1], role: 'peek' },
      { name: 'Pit corner', area: 'Pit', pos: post(126, 109.3), crouch: false, watch: [], cover: [-1, 0], role: 'time', maxD: 34 },
      { name: 'Apartments', area: 'Apartments', pos: post(100, 115), crouch: false, watch: [], cover: [0, 1], role: 'time', maxD: 34 },
    ].map(s => ({ plantNear: ['default', 'front', 'back'], ...s })),
    B: [
      { name: 'Top Banana', area: 'Banana', pos: post(80, 47), crouch: false, watch: ['road'], cover: [0, 1], role: 'far' },
      { name: 'Fountain', area: 'Site', pos: post(66, 41.5), crouch: true, watch: ['road'], cover: [1, 0], role: 'hold' },
      { name: 'Coffins', area: 'Coffins', pos: post(70.5, 27), crouch: true, watch: ['ruins'], cover: [0, 1], role: 'hold' },
      { name: 'Pocket', area: 'Site', pos: post(77.5, 33), crouch: true, watch: ['road'], cover: [0, 1], role: 'peek' },
      { name: 'Back of the site', area: 'Site', pos: post(62, 36), crouch: true, watch: ['road', 'ruins'], cover: [1, 0], role: 'hold' },
      { name: 'Sandbags', area: 'Banana', pos: post(75, 54), crouch: false, watch: [], cover: [0, 1], role: 'time', maxD: 34 },
      { name: 'Car', area: 'Banana', pos: post(82, 57), crouch: false, watch: ['banana'], cover: [0, 1], role: 'far' },
    ].map(s => ({ plantNear: ['default', 'front', 'back'], ...s })),
  },
  plantUtil: {
    A: [{ lane: 'truck', smoke: [118, 87], cover: 0.9, fire: [118, 86], smokeFrom: [], fireFrom: [], rects: [[105, 88, 121, 110]] }, { lane: 'library', smoke: [119, 80.5], cover: 0.8, fire: [119, 81], smokeFrom: [], fireFrom: [], rects: [[105, 88, 121, 110]] }],
    B: [{ lane: 'road', smoke: [82.5, 38], cover: 0.9, fire: [83.5, 38], smokeFrom: [], fireFrom: [], rects: [[60, 30, 80, 46]] }, { lane: 'ruins', smoke: [80, 19.5], cover: 0.8, fire: [79, 19], smokeFrom: [], fireFrom: [], rects: [[60, 17, 80, 46]] }],
  },
  ppExits: { A: cells([99, 107], [100, 115], [91, 107], [96, 95], [122, 118]), B: cells([80, 53], [72, 58], [66, 66], [63, 78], [64, 74]) },
  rush: {
    CT: [
      { name: 'Mid fight', kind: 'push', area: 'mid', mem: 'mid', w: 2, spots: cells([98, 79], [96.5, 82], [101, 78], [104, 80]), watch: [TOPMID, [96.5, 84]] },
      { name: 'Banana push', kind: 'push', area: 'B', mem: 'B', w: 3, spots: cells([75.5, 55], [78, 54], [72, 58.5], [81, 55]), watch: [HALF, BEND] },
      { name: 'B close stack', kind: 'ambush', area: 'B', mem: 'B', w: 1.5, spots: cells([78, 34], [74, 39], [77.3, 43.5], [82, 38]), watch: [EXIT, LANE] },
      { name: 'A close stack', kind: 'ambush', area: 'A', mem: 'A', w: 1.5, spots: cells([114.5, 104], [119, 109], [108, 101], [122, 101.5]), watch: [SHORT, BALC] },
    ],
    T: [
      { name: 'Banana rush', kind: 'rush', site: 'B', w: 3, routes: [cells([60, 85.5], [63, 78], [66.5, 65], [74.5, 56.5], [80, 50])] },
      { name: 'Apartments rush', kind: 'rush', site: 'A', w: 2, routes: [cells([60, 109], [82, 115], [88, 123], [91, 114], [104, 115], [110.5, 112])] },
      { name: 'Short rush', kind: 'rush', site: 'A', w: 2, routes: [cells([62, 90], [84, 93.5], [96, 97], [99, 107])] },
      { name: 'Mid fight', kind: 'mid', site: null, w: 2, routes: [cells([62, 90], [84, 93.5], [96, 97], [99, 107]), cells([62, 90], [84, 93.5], [96.5, 82], [108, 78.5])], b: cells([62, 90], [84, 93.5], [63, 78], [66.5, 65], [74.5, 56.5], [80, 50]) },   // (b: the way of all when the plan is B)
    ],
  },
  pistolMid: {
    zones: ['mid', 'topmid', 'longA', 'short', 'smid'],
    T: { via: cells([62, 90]), hold: cells([76, 91], [80, 94], [83, 90.5], [78, 93], [81, 97]), push: cells([90, 93], [94, 95], [96, 90], [92, 94.5], [96, 98]), watch: [[96, 93], [97, 90]], goAfter: 16 },
    CT: { hold: cells([100, 78], [98, 84.5], [104, 80], [96, 82], [110, 78]), push: cells([97, 88], [98, 85], [96, 84], [97, 81], [99, 78]), watch: [TOPMID, [96, 98]], goAfter: 18 },
  },
  roam: {
    mid: { legs: [
      { pos: post(106, 77), alt: post(108, 77), watch: [ARCHL] }, { pos: post(101, 78), alt: post(102, 80), watch: [[96.5, 81]] }, { pos: post(99, 78.5), alt: post(98.5, 80), watch: [[96.5, 88]] }] },
    cat: { legs: [
      { pos: post(103, 106), alt: post(105, 106), watch: [[97, 104]] }, { pos: post(97, 100), alt: post(96, 103), watch: [TOPMID] }, { pos: post(97, 93.5), alt: post(96, 96), watch: [MIDL] }] },
    long: { legs: [
      { pos: post(118, 90), alt: post(119, 92), watch: [[116, 104]] }, { pos: post(114.5, 104.5), alt: post(119, 105), watch: [SHORT] }, { pos: post(108, 105), alt: post(110, 104), watch: [[100, 106]] }] },
    tun: { legs: [
      { pos: post(80, 47), alt: post(79, 45), watch: [[80, 54]] }, { pos: post(76, 55), alt: post(78, 54), watch: [HALF] }, { pos: post(70, 59.5), alt: post(72, 58), watch: [[65.5, 68]] }] },
    defend: {
      A: [{ tol: 0.5, pos: post(118, 80), alt: post(120, 78), watch: [[118, 92]] }, { tol: 0.5, pos: post(119, 90), alt: post(120, 87), watch: [[114, 103], [110, 94]] }],
      B: [{ tol: 0.5, pos: post(88, 38), alt: post(91, 36), watch: [[79, 40]] }, { tol: 0.5, pos: post(78.5, 36), alt: post(83, 38), watch: [[79, 43], [73, 38]] }],
    },
  },
  // the first posts of a slow opening: the edge of each area, still on the Ts' side
  defaultPosts: [
    { key: 'B', pos: post(74, 57), watch: [[80, 53], [76, 54]], safe: true }, { key: 'long', pos: post(84, 93), watch: [[96, 93]], safe: false }, { key: 'top', pos: post(78, 92), watch: [[92, 93.5]], safe: true },
    { key: 'mid', pos: post(91, 113), watch: [[100, 115]], safe: false }, { key: 'B2', pos: post(69.5, 58), watch: [[76, 55]], safe: true },
  ],
  // where a sniper stands: T.<place> on the way in, site.<area> = a closed-in spot with one line, CT.<area> = the opening duel
  snipers: {
    T: {
      mid: [hold(80, 93, [[97, 93]]), hold(76, 91.5, [[97, 93]])],
      long: [hold(97, 79, [[118, 78]]), hold(96.5, 77.5, [[118, 77.5]])],
      short: [hold(97, 107, [[112, 106]]), hold(99, 106, [[118, 106]])],
      ctside: [hold(65.8, 65.5, [HALF]), hold(110.5, 112, [[118, 104]])],
    },
    mid: { open: cells([112, 78], [114, 79]), deep: cells([118, 77.5], [120, 78]), watch: [MIDL, ARCHL] },
    site: {
      A: [['Short from Pit', 120, 109, [[109, 105.5]]], ['Short from Graveyard', 122, 101.5, [[108, 106]]], ['Truck', 118, 88, [LONG]], ['Site', 113, 92, [LONG]]],
      B: [['Road', 91, 38, [[80, 39]]], ['Far side', 63, 41, [[75, 40]]], ['Pocket', 78, 33, [LANE]]],
    },
    CT: { A: [hold(120, 109, [[109, 105.5]], { name: 'Pit AWP', awp: true, awpOnly: true })], mid: [hold(119, 78, [ARCHL], { name: 'Long AWP', awp: true, awpOnly: true })] },
  },
  // the ways a retake can go in, grp = the side it comes from
  retakeEntries: {
    A: [{ name: 'Library', grp: 'N', via: cells([122, 71], [120.5, 78.5]) }, { name: 'Short', grp: 'W', via: cells([106, 74], [96.5, 84], [97, 104]) }],
    B: [{ name: 'Road', grp: 'E', via: cells([96, 35]) }, { name: 'Ruins', grp: 'N', via: cells([91, 29], [84, 21]) }],
  },
  // where CTs wait for each other outside a site the Ts are on, hidden from it (bot.js joinEval): A the Library and Arch, B the road and Ruins
  joinAt: { A: cells([123.25, 78.75], [124.75, 79.25], [123.25, 75.25], [125.25, 76.25], [106.25, 73.75], [105.75, 72.25], [106.75, 72.25]), B: cells([89.25, 34.25], [92.25, 33.75], [90.25, 32.25], [82.75, 19.75], [84.75, 22.25], [84.75, 19.75], [82.75, 21.75]) },
  // the last guard of a quiet site: at its door towards the other one (bot.js shallowEval)
  shallow: { A: hold(107, 77, [ARCHL, [117, 79]]), B: hold(91, 37.5, [EXIT]) },
  // the look down Long from Arch: beside the lane, and the steps from there into view
  midGap: { deep: cells([118, 77.5], [120, 78]), hide: cells([106.8, 72.5], [105.5, 73.5], [106.5, 74]), look: cells([106, 77], [107, 76.8]), watch: [ARCHL, [96.5, 81]] },
};
for (const k of ['A', 'B']) TACTICS.snipers.site[k] = TACTICS.snipers.site[k].map(([name, x, z, w]) => hold(x, z, w, { name, awp: true, awpOnly: true, safe: w[0].join() }));
export { LINEUPS } from './lineups-inferno.js';
export { SETUPS } from './setups-inferno.js';
