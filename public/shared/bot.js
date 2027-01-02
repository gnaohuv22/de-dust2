// Bot AI: buying, team tactics (shared intel, rotations, early picks, utility, retakes, T plans),
// vision, aiming with human-like error, recoil control and burst firing. Drives a player via p.ctl + wish.
import { findPath, distField, JUMPS, SITES, SPOTS, TACTICS, SPAWNS, BUYZONES, randomWalkableIn, nearestWalkable,
  lineWalkable, heightAt, standHeight, raycast, rayBlocked, WALK, SIZE, mapTacticPoint, SITE_LABEL, inRect,
  scaleMapRect, PLANT_ZONES, PLANT_SPOTS, PLANT_HEIGHT_TOLERANCE, calloutAt, LINEUPS, SETUPS as MAP_SETUPS } from './map.js';
import { heDamage, WEAPONS, EQUIPMENT, NADE, HIT_PUNCH_BOT, damageAt, moveSpeed, throwVelocity, wallPen, penDamageMul, PEN_MAX_SURFACES, BOT_WALLBANG_DAMAGE } from './weapons.js';
import { SETUPS as DUST2_SETUPS } from './setups.js';
import { navNodes, GATES, HOPS, shutHops } from './map-nav.js';
import { LEGACY_GROW as MK, isBroken } from './map-mesh.js';
import { DUST2, MAP_ID } from './map-id.js';
import { BODY, CROUCH_BODY, BULK, HEAD_R, HEAD_Y, RIG, MOVE } from './body.js';
import { eyeHeight, anglesFromDir, wrapAngle, dirFromAngles, hitboxes, stepNade, penetrate, blockedAt, PHYS, SMOKE, smokeSegBlocks } from './physics.js';
// Heights on a body (eyes, chest ...) are written for the 1.83 m rig: x BK standing, x CK crouched (body.js BODY; the crouch is a lower one)
const BK = BODY, CK = HEAD_Y.crouch / 1.24;
// Moments and locks that are mostly a run: the ways are MK times as long as on the first map and are run MOVE times as fast (body.js)
const TK = MK / MOVE;

const DEG = Math.PI / 180;
const CT_FORCE_BUDGET = WEAPONS.mp9.price + EQUIPMENT.kevlar.price;
const CT_BUDGET_PRIMARIES = ['m4a1s', 'mp9', 'ump45', 'nova'];
const HELMET_UPGRADE_COST = EQUIPMENT.helmet.price - EQUIPMENT.kevlar.price;
// head: chance to go for the head in an engagement; body: body aim height (m above the feet, standing)
// periph: extra reaction (s per rad) for targets away from the crosshair; lag: aim trails a moving target (s)
// tac: share of bots that use coordinated plays (utility, jobs, ally support), also the team-level tactical depth;
// hear: footstep hearing quality. pfire: chance to act on a suspected position (smoke spray / wallbang / pre-fire);
// pconf: confidence it needs; pspread: aim error on those blind bursts (x err)
// flick: how fast a flash is dodged / the angle re-taken (rad/s); flead: safety margin before the pop (s);
// fjit: random error on that timing (s, easy bots sometimes turn too late); blindFire: chance to spray the last known
// enemy spot while fully flashed; rmargin: seconds kept in hand when running out of the C4 blast; rhold: seconds to spare
// at which a T leaves its post-plant spot in the last RETREAT_T s (easy goes earlier, hard holds longer); rstand: seconds
// to spare before a retreating T stands still to shoot (else it backs out shooting on stops); ppk: post-plant pick chance
// (comments below that say "Easy" mean the lowest level without the coordinated plays, now Beginner; "Normal / Hard" = every level with tac 1: Easy and up)
// Pace / mobility (bot rework run 1; Easy = the old constants, so Easy plays exactly as before):
// go: max freeze-end start delay of a T (s), goCT: the CT's share of it; pass / passMid: passivity watchdog window (s) of a
// site holder / the Mid player; micro: lane micro-step interval (s); repoMin: gap before a CT re-takes a new angle after a
// fight (s); fb: defender fall-back delay on a lost site (s); smokeHold / smokeWait: chance to wait at an enemy smoke and
// how long (s); peekRate: multiplier on the jiggle / passive-peek frequency; jumpPeek: share of peeks done as a jump-peek.
// Deagle head priority (Normal / Hard only, absent = off): dgGate = how tightly the cone must close before a head tap (x the head's angular radius; Hard is the more
// patient / disciplined shooter), see combat() and the BOT_TUNING.deagleHead flag.
// Weapon switch (misc 3, Normal / Hard only, absent = off): wsw = [pad, minLeg] metres: the gun is out (its draw time x its speed + pad) before the first place the bot can be seen; a
// run needs minLeg metres of item-time to be worth drawing it (Hard is the more eager: smaller pad and minimum leg).
// Smoke play (Easy 0 = off): probe: chance per eligible check to pre-fire a lane behind a smoke without intel; probeCd: the
// pause between two such checks (s); sret: chance to react to being shot through a smoke (always under 60 HP); srelo:
// chance the reaction ends with a new hold (else the old one is re-taken once the line is quiet).
const PACE_BASE = { go: 3, goCT: 0.3, pass: [7, 13], passMid: [10, 20], micro: [4, 7], repoMin: 9, fb: [1.2, 3], smokeHold: 0.5, smokeWait: [3, 6], peekRate: 1, jumpPeek: 0 };
const SMOKE_OFF = { probe: 0, probeCd: [8, 14], sret: 0, srelo: 0, rail: 0 };   // (rail: chance per bot and round to use the T Spawn railing jump; Easy 0 = never, no random draw)
// Five levels, about 1 / 3 / 5 / 7 / 9 out of 10 for a good player. Aim and tactics go up together; from Hard on the danger is reaction, trading and utility rather than headshots: head stays low (most kills are body
// bursts) and turn / maxTurn stay at what a hand does, so no snap flicks across the screen.
// coop: team play of the top level (two mates swing for one being shot, an anchor trades close by, holds taken in pairs that see each other, the mates of a flash go on the blinded enemy, an enemy a mate has just seen is expected: 30% quicker and closer on him)
// trk: how much of the motion of a target crossing his view a bot standing on an angle keeps up with (holdTrack)
// edge: a further factor on ctEdge (the better the aim, the more a group attack gains); aware: share of the enemy grenades noticed in time to dodge / look away; rash: share of the fires it runs through instead of waiting; lineup: share of the rounds a team throws its prepared grenades (none: 1); sway: the aim wanders by about this angle (rad) without the bot noticing, scopeT: s to settle in the scope; post: after the plant the Ts watch where the CTs show (without it the old table lanes, with holds that look at the C4 or a wall); gap: s between two looks through the Mid Doors gap (none: holds it from afar); tDef: share of the T rounds opened with a default (tDefault); sharp: stance and recoil play of a practised shooter, CT force buys (was: Hard only)
const NORMAL_PACE = { go: 1.6, goCT: 0.3125, pass: [5, 9], passMid: [7, 14], micro: [3, 5.5], repoMin: 6, fb: [0.9, 2], smokeHold: 0.3, smokeWait: [2, 4], peekRate: 1.4, jumpPeek: 0 };
const HARD_PACE = { go: 0.7, goCT: 0.357, pass: [3.5, 6.5], passMid: [5, 10], micro: [2.2, 4], repoMin: 4, fb: [0.6, 1.4], smokeHold: 0.3, smokeWait: [1.5, 3], peekRate: 2, jumpPeek: 0.25 };
const SKILLS = {
  beginner: { tDef: 0, sharp: false, react: 0.58, turn: 5.5, maxTurn: 4.5, err: 0.1, errDecay: 0.9, comp: 0.25, sway: 0.038, scopeT: 0.9, head: 0, body: 0.9, fov: 1.05, burst: [4, 9], strafe: 0.05, periph: 0.3, lag: 0.12, tac: 0.35, hear: 0.35, pfire: 0.05, pconf: 0.65, pspread: 2, flick: 4, flead: 0, fjit: 0.3, aware: 0.1, rash: 0.6, blindFire: 0.1, rmargin: 2.2, rstand: 2.5, rhold: 6, ppk: 0.12, ...PACE_BASE, ...SMOKE_OFF },
  easy: { basic: true, tDef: 0, sharp: false, react: 0.56, turn: 7, maxTurn: 6, err: 0.09, errDecay: 0.7, comp: 0.45, sway: 0.028, scopeT: 0.75, lineup: 0.35, head: 0.02, body: 0.97, fov: 1.2, burst: [4, 8], strafe: 0.25, periph: 0.2, lag: 0.08, tac: 1, hear: 0.75, pfire: 0.25, pconf: 0.5, pspread: 1.6, flick: 5.5, flead: 0.02, fjit: 0.22, aware: 0.25, rash: 0.4, blindFire: 0.3, rmargin: 1.4, rstand: 1.2, rhold: 5, ppk: 0.3,
    ...NORMAL_PACE, probe: 0.22, probeCd: [8, 14], sret: 0.6, srelo: 0.6, rail: 0.7, dgGate: 2.8, wsw: [8 * MOVE, 10 * MOVE] },
  normal: { trk: 0.5, disc: 0.3, tDef: 0.3, sharp: false, react: 0.42, turn: 8, maxTurn: 6.8, err: 0.072, errDecay: 0.55, comp: 0.62, sway: 0.015, scopeT: 0.45, lineup: 0.75, head: 0.08, body: 1.03, fov: 1.25, burst: [3, 7], strafe: 0.65, periph: 0.17, lag: 0.055, tac: 1, hear: 0.88, pfire: 0.65, pconf: 0.43, pspread: 1.2, flick: 8, flead: 0.04, fjit: 0.12, aware: 0.5, rash: 0.2, blindFire: 0.65, rmargin: 1.25, rstand: 1, rhold: 4.5, ppk: 0.38,
    ...NORMAL_PACE, post: true, gap: [3.5, 6], go: 1.1, pass: [4.2, 7.8], peekRate: 1.7, jumpPeek: 0.1, probe: 0.33, probeCd: [6, 11], sret: 0.75, srelo: 0.65, rail: 0.8, dgGate: 2.4, wsw: [6.5 * MOVE, 8.5 * MOVE] },
  hard: { trk: 0.65, disc: 0.55, readRot: 5, scoutHead: 0.35, edge: 0.92, tDef: 0.5, sharp: true, react: 0.25, turn: 9.5, maxTurn: 7.5, err: 0.049, errDecay: 0.4, comp: 0.85, head: 0.2, body: 1.1, fov: 1.3, burst: [4, 9], strafe: 0.8, periph: 0.14, lag: 0.035, tac: 1, hear: 1, pfire: 0.85, pconf: 0.35, pspread: 1, flick: 12, flead: 0.05, fjit: 0.06, aware: 0.75, rash: 0.05, blindFire: 0.8, rmargin: 1.1, rstand: 0.8, rhold: 4, ppk: 0.45,
    ...HARD_PACE, post: true, gap: [2.5, 4.5], probe: 0.45, probeCd: [5, 9], sret: 0.9, srelo: 0.7, rail: 0.9, dgGate: 2.0, wsw: [5 * MOVE, 7 * MOVE] },
  expert: { trk: 0.8, disc: 0.8, readRot: 3.5, scoutHead: 0.6, coop: true, edge: 0.82, tDef: 0.6, sharp: true, react: 0.19, turn: 12, maxTurn: 10, err: 0.038, errDecay: 0.3, comp: 0.93, head: 0.4, body: 1.13, fov: 1.35, burst: [5, 10], strafe: 0.9, periph: 0.09, lag: 0.025, tac: 1, hear: 1, pfire: 0.95, pconf: 0.3, pspread: 0.85, flick: 16, flead: 0.05, fjit: 0.03, aware: 0.9, rash: 0, blindFire: 0.9, rmargin: 1, rstand: 0.7, rhold: 3.7, ppk: 0.55,
    ...HARD_PACE, post: true, gap: [2, 4], go: 0.5, peekRate: 2.2, jumpPeek: 0.3, probe: 0.55, probeCd: [4, 8], sret: 1, srelo: 0.75, rail: 0.95, dgGate: 1.8, wsw: [4.5 * MOVE, 6.5 * MOVE] },
};
const coopOn = (sk, part) => sk.coop === true || (!!sk.coop && sk.coop.includes(part));
// Ultra Instinct: Expert that also shoots sooner (freshFight and stopFirst below; both are off in Deathmatch, where it plays like Expert)
SKILLS.ultra = { ...SKILLS.expert, freshFight: true, stopFirst: true };
export const DIFFICULTIES = Object.keys(SKILLS);
const SETUPS = MAP_SETUPS || DUST2_SETUPS;
const NADE_OF = { smoke: 'smokegrenade', fire: 'molotov', flash: 'flashbang', he: 'hegrenade' };   // (what a T throws for a lineup's kind)
// The entries the plans name: mainB = the closed way into B, mid = the main Mid lane, pushA = where a CT peeks out of A, A / B / midWays = the ways in an area looks after, openA = what an A player opens on,
// own = the CT angle (index in SPOTS[site].watchT) each T route walks through itself
const WAYS = TACTICS.ways || { mainB: 'B Tunnel', mid: 'Mid Doors', pushA: 'Long Doors', A: ['Long Doors', 'A Ramp', 'Short'], B: ['B Tunnel'], midWays: ['Mid Doors', 'Short'], openA: ['Long Doors', 'Long Doors', 'Short'], own: { A: { long: 0, short: 2 }, B: { mid: 0 } } };
const LONG_ZONES = new Set(['longA', 'longside', 'ldoors']);   // (longPop: a CT known here times the first pop)
const SOUND_ZONES = { A: ['longA', 'longside', 'ldoors', 'short', 'stairs', 'ashort'], B: ['upper', 'tunent', 'btun', 'bshort'] };   // (fix 4, soundRot: the TACTICS.zones a site is approached through)
const SHORT_ZONES = new Set(['cat', 'short', 'stairs', 'ashort']);
const B_TUNNEL = TACTICS.entries.find(entry => entry.name === WAYS.mainB);
const MID_HOLD_TIME = 35 * TK;
const DEFSOUND_RANGE = 18;
const LONG_AREAS = [scaleMapRect(61, 43, 78, 60), scaleMapRect(70, 26, 78, 43)];
const inLongArea = (x, z) => LONG_AREAS.some(area => inRect(area, x, z));
const LONG_ENTRY = TACTICS.routes.A.find(route => route.name === 'long')?.via[0] ?? [NaN, NaN];   // (no such route on the other maps)
const isLongEntry = point => point?.[0] === LONG_ENTRY[0] && point[1] === LONG_ENTRY[1];
const TUNNEL_MOUTH = scaleMapRect(41, 56, 56, 71);
const TUNNEL_PICK ={ pos: mapTacticPoint(43.5, 67.5), watch: [mapTacticPoint(44, 29), mapTacticPoint(43.5, 50)], wait: [mapTacticPoint(45.5, 69.5), mapTacticPoint(47.5, 69.5), mapTacticPoint(49.5, 69.5)], waitWatch: [mapTacticPoint(43.5, 62)], zones: ['doors', 'mid', 'topmid', 'suicide'] };   // (tunnelPick: the lane's first cell, the flat way behind it)
const RAIL_OPTS = { jumps: true };                  // findPath option: take the T Spawn railing jump link (map.js JUMPS)
const BLAST_SAFE = 36;                               // c4 damage at 36 m is ~20 (sim: 500 * exp(-d^2 / 420)), lethal inside ~26 m
const C4_STALL = 10, C4_BAN = 20;                   // a dropped-C4 fetch with no progress for C4_STALL s is dropped as a goal for that bot for C4_BAN s
const PP_ROLE_BONUS = { hold: 0, peek: 0.5, far: 1.0, time: 1.5 };   // run 3 (ppDiverse): the post-plant pick bonus per spot role
const RETREAT_T = 12;                                // Ts start backing out of the blast this long before it goes off (fighting on the way)
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
// a walkable cell within r of (cx, cz), at least rmin away, whose eye sees the target (head height); null when none of the tries does
function losSpot(sim, cx, cz, r, target, rmin = 0, tries = 14) {
  for (let i = 0; i < tries; i++) {
    const c = randomWalkableIn({ x0: cx - r, z0: cz - r, x1: cx + r, z1: cz + r }), d = dist2(c[0], c[1], cx, cz);
    if (d > r * 1.3 || d < rmin) continue;
    if (sim.los([c[0], heightAt(c[0], c[1]) + 1.62 * BK, c[1]], [target[0], heightAt(target[0], target[1]) + 1.5 * BK, target[1]])) return c;
  }
  return null;
}
const inR = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const FIRE_NADE = { T: 'molotov', CT: 'incgrenade' };
// suspected positions (TeamBrain.suspects): [confidence when fresh, base vagueness in m] per contact kind, decay time
const SUSPECT = { see: [1, 0.4], hit: [1, 0.6], shot: [0.85, 1], step: [0.6, 3], c4: [0.75, 1.5] };
const SUSPECT_TAU = 3;
const MEM_SRC = { see: { base: 0.9, tau: 16 }, hit: { base: 0.8, tau: 14 }, shot: { base: 0.5, tau: 8 } };   // (misc 3, tMemory: confidence at the report and its decay time constant, s)
const CROUCH_HEAD = eyeHeight(true) + 0.1 * CROUCH_BODY;           // smoke cover: the top of a crouched head
const LEG_FEET = 0.12 * BODY, LEG_TOP = 0.7 * BODY;                // legAim: the feet aim height above the floor; an aim point lower than this above the feet is "the legs" (two of them, with a gap: combat() aims at one)
const LEG_BURST = 6, LEG_MISS = 9, LEG_MUTE = 1.4;   // legAim: rifle burst at the legs (5 leg hits kill a full-hp target with an M4, 4 with an AK), rounds without damage before the bot goes quiet, how long (s)

// Counters for headless balance tests (never read by the game itself)
export const BOT_STATS = { util: {}, rotations: 0, rerotations: 0, peeks: 0, peekContacts: 0, retakeGo: 0, retakeWait: 0, tPlans: {}, pf: {}, beh: {} };
// bot rework counters: BOT_STATS.beh['group.key'] (flat keys, existing counters untouched)
const bump = (k, n = 1) => { BOT_STATS.beh[k] = (BOT_STATS.beh[k] || 0) + n; };
// Tuning knobs (headless balance tests flip these; the game uses the defaults)
// (reposition: a CT holder takes a new angle after a contact; flashPlay: fight until the last moment before an enemy flash
// pops and pop-flash own flashes; ppSpots: T post-plant spots from TACTICS.postPlantT; laneHold: CT lane coverage /
// head-level pre-aim / angle checks; dropRefund: refund a purchase for a better gun on the floor during buy time;
// retreatFight: Ts keep fighting while they back out of the C4 blast (off: the old run-only flee); ppPicks: post-plant picks;
// conceal: whole-silhouette hiding at hold / post-plant spots + the runtime leak checks; fair: concealed spots also keep the
// watched lanes two-sided; dense: concealment checks from the whole lane corridor (off: the table points); plantSetup: the
// plant spot / plant cover / plant utility / finishing a plant under pressure; hearPlant: CTs hear a plant in progress nearby)
export const BOT_TUNING = { kitPlan: true, kitFetch: true, rushPlays: true, fallback: 'smart', peeks: true, footstep: 21, reposition: true, flashPlay: true, ppSpots: true, laneHold: true, dropRefund: true, humanIntel: true, ctPlan: true, ctBlock: true, ctFlank: true, ctSupport: true, ctSwing: true, ctRetake: true, ctRetakeFire: true, ctDeny: true, fireFuse: true, ctVariety: true, ctPassive: true, ctMidJob: true, ctStyles: true, allyFire: true, footsteps: true, commit: true, gather: true, ecoSave: true, extraHolds: true, extraP: 0.5, midCross: true, predFire: true, preFire: true, wallbang: true, retreatFight: true, ppPicks: true, conceal: true, plantSetup: true, fair: true, dense: true, hearPlant: true,
  // bot rework (one flag per feature; off = the old behaviour). Run 1: speedNH (Normal/Hard pace), smokeProbe, smokeRetreat.
  // (runs 2-4 read the others: pistolMid, ecoGroup, ctRoam, ctUtilEarly, midNoSmoke, railJump, tBait)
  speedNH: true, smokeProbe: true, smokeRetreat: true, pistolMid: true, ecoGroup: true, ctRoam: true, ctUtilEarly: true, midNoSmoke: true, railJump: true, tBait: true,
  // run 3: ppDiverse = the A post-plant holds from many positions (Long, Pit, ...), see ppPick
  ppDiverse: true,
  // run 4: tBait (the T bait plan, above), tradeDisc = trade-kill discipline, soundRot = sound-based CT rotates, retakeUtil = better retake utility,
  // econ = half-buy rounds, late gun gifts, anti-eco play (bot side only; Normal / Hard)
  tradeDisc: true, soundRot: true, retakeUtil: true, econ: true,
  // Long control (CT, Normal / Hard, full-buy and force rounds): a first-class plan, a Long holder in (almost) every such round (setupCT / longEval)
  ctLong: true,
  // Long Doors hold (ctLongDoors): the Long holders stand NEAR the doors / Blue first (TACTICS.ctPlan.long.holds), the deep Long spots are the first fall-back step (doors -> deep Long -> site);
  // noPitFire: no CT molotov (any source) burns the Pit / Side Pit, and none the Long A / A Ramp fall-back path while a Long holder is out there (any difficulty); the early Long Doors lineup
  // cells and the legacy blocker's fire target are the Pit-free ones (off = the old cells / target / hold list)
  ctLongDoors: true, noPitFire: true,
  // overtime commitment: in an overtime round (sim.ot > 0) bots never eco / half-buy / save a gun (otCommit); Deagle head priority: a bot whose
  // primary-equivalent is a Desert Eagle (eco / force round, or an overtime buy without a primary) aims at the head (Normal / Hard only)
  otCommit: true, deagleHead: true,
  // misc 3: fireDedupe = a CT molotov / smoke is not thrown where a teammate's (the human's included) already burns / smokes, or in the same lane (TACTICS.ctPlan.fireLanes);
  // weaponSwitch = Normal / Hard bots draw the knife / pistol / a grenade for a long safe run and the main gun back before the contact zone;
  // tMemory = T bots keep (and share) where a CT was last seen, longer than the old 3 s, and pick their angle against it (tAngle)
  fireDedupe: true, weaponSwitch: true, tMemory: true, tAngle: true,
  // idle T (bug hunt, "a T stands still at home"): idleT = the stall watchdog (BOT_STATS.beh idleT.*) and its safety net (a live T idle at its spawn for 8+ s with no
  // recorded reason drops its plan and takes the default route; any wait at 14+ s is released), plus the fail-safe waits: no eco-group wait on the spawn patch, a stale /
  // busy tunnel-pick holder releases its waiters, a blocked railing run-up aborts at once, a bait team whose baiters are all dead commits (off = the old waits)
  idleT: true,
  // defuse lock + smart save: defuseLock = (shared sim, EVERY player, human and bot) while the defuse is held no fire / throw / new reload (sim.js updateWeapon);
  // saveSmart = Normal / Hard bots that save a gun (or run off the C4) hide in a quiet nook off the CT routes, move silently when enemies could hear, ambush only when sure,
  // and clear corners on the way (see Bot.saveHide / saveGoal)
  defuseLock: true, saveSmart: true,
  // plant posture + fire guard (shared sim, humans): plantCrouch = a planter is crouched for the whole plant (the input can not stand it up; the stance follows the input again once
  // the plant ends / is cancelled); plantFireGuard = the fire button that was held through a plant (or a defuse lock) is consumed: nothing fires / swings / throws after it ends or
  // is cancelled until the button is released and pressed again (off = the old behaviour: a held automatic weapon opens fire the tick the plant completes)
  plantCrouch: true, plantFireGuard: true,
  // round1_fix (review of the first bot round, Normal / Hard only, one flag per fix; off = the reviewed behaviour): pmNoPick = no tunnel pick in the pistol Mid 5v5;
  // pmCarrier = the pistol Mid bomb carrier walks with the group; tradeLimit = a T trade swing only for the nearest mates, a close shooter and a cell on the way; peekNoC4 = the
  // covering partner of a T peek is never the carrier; saveLate = no pre-plant gun save before 40 s; ctLongStep = footsteps at the T spawn exit are no Long contact;
  // earlyBusyLong = the early Long smoke survives the holder's own rotation;
  // retakeFireEntry = no retake molotov in the doorway the team uses; watchdogPath = the execute watchdog measures progress along the path
  pmNoPick: true, pmCarrier: true, tradeLimit: true, peekNoC4: true, saveLate: true, ctLongStep: true, earlyBusyLong: true, retakeFireEntry: true, watchdogPath: true,
  // nookWarm = the smart-save tables are built during the freeze time of the first round, not at the first save of a match (a one-off 60 ms stall)
  nookWarm: true,
  // balance pass (2026-11-10, Normal / Hard; the pistol Mid plan only exists there): pmStep = footsteps on the T spawn forecourts (outlong / outT) do not rotate the pistol-round Mid 5v5 CTs to a site
  pmStep: true, pmFight: true,   // pmFight = contacts in the Mid fight zones (TACTICS.pistolMid.zones) do not count as pressure on A / B while the plan lasts
  // round2_fix (review of round 2, Normal / Hard only, one flag per fix; off = the reviewed behaviour): ctSaveLate = a CT pair / lone CT does not give the gun up before 40 s either;
  // earlyFireSmoked = the early molotov is not thrown into a target a smoke already covers (it fizzles); longReinfRush = no Long reinforcement from Mid / A while two or more Ts are
  // already up the corridor; stallNear = the T "take is stalling" rotation counts only deaths within 20 m of the site centre (Long / tunnel deaths are no stall)
  ctSaveLate: true, earlyFireSmoked: true, longReinfRush: true, stallNear: true,
  // round3_fix (review of round 3, Normal / Hard only, one flag per fix; off = the reviewed behaviour; the CT layout crash for 6+ bots is fixed outright): aimVisible = a bot
  // aims at a body part its line of sight actually reaches (head-only over a wall: no 100 shots into the wall); carrierNoLurk = the C4 carrier is never the split lurker;
  // baitDropped = an open bait plan goes real at once when the C4 lies on the floor or nobody committed is left, and the nearest T fetches it;
  // giftReserve (shared sim.js, humans and Normal / Hard bots) = a gun bought for a teammate is his alone for 4 s;
  // retakeNoTrade = a CT does not hold a "trade" for a dead mate while the bomb is planted; bombSmokeLate = no "smoke the bomb" throw that eats the defuse
  // time; defuseMargin = the CT "too late to defuse" / urgency margins use the path to the bomb; hopelessHp = hopelessRetake counts the enemies' HP, not their heads
  aimVisible: true, carrierNoLurk: true, baitDropped: true, giftReserve: true, retakeNoTrade: true, bombSmokeLate: true, defuseMargin: true, hopelessHp: true,
  // ideas round (2026-11-10; Normal / Hard only, all default on): flashMate = a flash that would blind a team-mate for 0.9 s+ is not thrown (checked at the pin); flashAway = the thrower looks away from its own
  // flash while the pop is in its view; flashValue = the "lost sight of an enemy" flash only within 2.2 s of the sighting; awpShift = after a bolt-action shot with nobody in view the shooter goes
  // to cover from its line of fire (the smoke-retreat machinery, needs smokeRetreat on) and often re-holds from another angle. Counters BOT_STATS.beh flash.* / awpShift.*
  flashMate: true, flashAway: true, flashValue: false, awpShift: true, awpDuck: true,   // (flashValue measured: no gain in blinded enemies, left off)
  // legs + smoke-on-fire (2026-11-11; Normal / Hard only, all default on): legAim = (needs aimVisible) an enemy whose head / chest are hidden but whose legs or feet are visible is seen and fought:
  // the feet count as a sighting, the aim sticks to the visible leg point (a torso that flickers back for < 0.15 s does not move it), an AWP / Scout takes the leg shot at once when it kills or after 0.3 s,
  // a rifle fires 6-round bursts and goes quiet for 1.4 s after 9 rounds without damage; smokeFireCT = a T smoke puts out a CT molotov: the CTs that heard / saw it hold the cloud for 1.5-2 s, then burst into it
  // on evidence (a footstep / shot / sighting in it) or ask a mate for a trade position / a rotate; smokeFireT = after such a smoke the T team rolls: flash + rush, switch site, or leave one T at the site to fake
  // (noise: a burst into the smoke and running footsteps) while the rest switch. Counters BOT_STATS.beh leg.* / smokeFire.*, the events in BOT_STATS.sfLog
  legAim: true, smokeFireCT: true, smokeFireT: true,
  // batch B (2026-11-11; Normal / Hard only, tac >= 1, all default on): supportRotate = a CT mate killed / hit by a T on a site's approaches, few CTs left: the nearest free CT of another area goes there
  // at once (and the Mid player leaves Mid when a site is under fire and few CTs remain); ctLurk = one seeded, time-boxed lurk / flank round the T side per round (full-buy rounds, with numbers, never eco);
  // midPushReason = a Mid push (the Mid "take" job, the passive "Mid push" peek) only with a reason (numbers, a trade partner, our utility, fresh mid info); smokeMidHold = with a smoke up in Mid
  // (ours or the Ts') a CT neither stands in forward Mid nor goes / runs into it: it holds beside the Mid Doors gap; smokeMidRot = ...and the Mid player rotates on ONE heard step / shot / utility report
  // on a site's approaches; awpNoLead = a T AWPer never leads a group move (riflers first); awpGiveC4 = a T AWPer drops the C4 for a rifler near it (freeze / first seconds); awpHoldT = a T AWPer holds
  // a lane (Mid, Short, or an attack position on Long) for 30-45 s before joining; awpHoldCT = a CT AWPer may hold Long A / the Mid Doors lane (not while Mid is smoked). Counters BOT_STATS.beh supRot.* ctLurk.*
  // midPush.* smokeMid.* awpNoLead.* awpGive.* awpHoldT.* awpHoldCT.*
  supportRotate: true, ctLurk: true, midPushReason: true, smokeMidHold: true, smokeMidRot: true, awpNoLead: true, awpGiveC4: true, awpHoldT: true, awpHoldCT: true,
  // batch C (2026-11-11; Normal / Hard only, tac >= 1, all default on): ctHoldSites = a site is written off only when its defenders are outnumbered by 2+ (and 3+ Ts there) and a retake group of 3+ CTs
  // exists (else the defenders stay and fight), a CT never walks off the last body of a site pre-plant, with 4+ CTs alive a rotation never takes the other site's last body; ctAntiBait = a support /
  // sound rotator goes home at once when its home site gets a sighting / hit while the site it went to stayed quiet; retakeSplit = a retake of 2+ CTs picks two entries (the direct one and a second
  // one: Short / Long for A, the Tunnels for B), each CT starts at the time that makes both groups arrive together (path length / run speed), the second group half a second after the first; the
  // flash / smoke timing follows each CT's own start; ctPostFight = the anchor still alive on the site at the plant keeps its angle (no outside hide) and the CTs that were holding Long / Mid retake
  // from where they are instead of walking back to the spawn staging; tPostFocus = post-plant T marks live twice as long and the hold lanes are ordered towards the nearest mark / the last CT
  // entry; clutchCT / clutchT = the last bot of a team (1vN, N >= 2): sound-driven walk / stop, no rush into a group, pre-plant it plays the angle (no peeks / jobs), post-plant the T holds a
  // plant-holding angle and the CT starts a defuse only when it is safe. Counters BOT_STATS.beh hold.* bait.* rkSplit.* ppFight.* tpf.* clutch.*
  // (ctHoldSites off since 2026-12-26: with the Ts' lineups the men who stayed died one by one; giving a site up and retaking it together: T rounds 71% -> 64% of ~1250)
  // tunables: holdMargin = the Ts on a site must outnumber its defenders by this many to write it off; rkSync = the arrival-sync start delays; rkAlt = x the chance of a second entry; rkFast = start the retake 1.5 s after the plant instead of gathering at the spawn staging (off: measured worse, the arrival spread doubled); rkMaxExtra = the most a second entry may cost the splitting half, in metres
  ctHoldSites: false, ctAntiBait: true, retakeSplit: true, ctPostFight: true, tPostFocus: true, clutchCT: true, clutchT: true, holdMargin: 2, rkSync: true, rkAlt: 1, rkFast: false, rkMaxExtra: 40 * MK,
  // batch D (explosive play; Normal / Hard only, tac >= 1; every item bot-only and seeded through Math.random like the rest): tPlantMemory = a T death (the killer's position and its heading; the death cell is stored but not scored) and any later
  // sighting / hit / shot of a CT stay a "threat" for thrLife s (until the CT is seen again, killed, or the time is up); the post-plant spot pick scores the view of the CT's way from there to the C4 (and of the
  // C4) and never takes a spot with its back to it, and the hold lanes start with the lane that way is entered by; tPlantHide = with the Ts outnumbered (or equal and hurt) the post-plant spot is a CLOSED cell
  // (sees the C4, only a narrow fan of approach points sees it), crouched; with 1-2 Ts left the cell may be well outside the site; tPlantSpread = with the Ts ahead, or level and healthy, one T takes a forward (peek) spot and the
  // post-plant Ts throw a molotov / HE onto the defuse area when a CT comes close; ctStopPlant = a CT that hears the plant swings to within 3.5 m of the heard plant spot, crosshair on it (the planter is locked and crouched) and
  // throws utility at the plant spot; ctSiteHide = a CT outnumbered on a site (or a written-off site's defenders) holds a CLOSED cell inside it with one line onto the plant cells instead of walking to the spawn
  // staging; ctNoWait = the retake starts at the plant (no staging wait), the arrival is synchronised by walking speed (rkSpeed) instead of standing still
  // explosive play (item 5): paceUp = shorter start delay / passivity windows / peek timers (see pace()); tradeFast = the trade swing for a mate's death reaches further (38 m, three nearest Ts, a CT 22 m);
  // execFast = a T exec group waits 1.3 s (not 2.5) for its strung-out mates and a "remembered CT ahead" gate waits 1.8 s (not 3)
  tPlantMemory: true, thrLife: 15, tPlantHide: true, tPlantSpread: true, ctStopPlant: true, ctSiteHide: true, ctNoWait: true, rkSpeed: true, paceUp: true, tradeFast: true, execFast: true,
  // economy (user: bots ate too many eco rounds - a team that won stayed on eco next round, a team that lost pistol saved two rounds in a row): ecoLess = Normal / Hard count the primary guns the bots still HOLD (survivors) as buying power, a lower
  // full-buy bar (the old bar was met by a few dollars), 'force' instead of 'eco' from ~2300 effective dollars, and never two plain eco rounds in a row while the team can afford SMG + armour; ecoFullT / ecoFullCT = the full-buy bar (money + held guns, per bot average), ecoForce = the force bar
  // plantFirst: the T with the C4 plants before the round can end without the bomb down: when the clock leaves just enough to reach the nearer site and plant,
  // when one CT is left (or two against three or more), and in the round-end delay (the planter's award) when a site is in reach
  plantFirst: true,
  ecoLess: true, ecoFullT: 3300, ecoFullCT: 3500, ecoForce: 2300,
  // saving (Normal / Hard): saveJudge = both teams judge together, from the head counts, the bomb clock and the enemy guns they have seen, whether the round can still be won (TeamBrain.saveCall), and the bots
  // with a gun worth keeping save it (off = preSave's 1v4 / 2v5 table and hopelessRetake); saveActive = a saver leaves the area on a way round the known enemies and keeps moving between quiet off-angle corners
  // ahead of their sweep, takes a good floor gun on the way and fights from the corner when found (off = one nook / standing still; Bot.saveGo); huntSave = the side that has the round won sends pairs
  // after the last savers so their guns do not reach the next round (TeamBrain.huntEval, Bot.huntGoal). Counters save2.* / hunt.*
  saveJudge: true, saveActive: true, huntSave: true, saveRich: 4500,   // (saveRich: a saver whose money + loss bonus pays its gun and this much more plays on)
  // callouts = bots tell a human teammate in team chat (and voice) where they see enemies and what killed them;
  // tSiteMemory = Normal / Hard T bots pick the site from what this half taught them (wins per site, CTs seen early per site, not the same site again and again)
  callouts: true, tSiteMemory: true,
  // longPop = the T Long opening uses the baked pop-flashes (TACTICS.longOpening.flash1 / flash2, the second one ~1 s later when the thrower has two),
  // times the first pop to the CTs being at Long, and swings the entry from its covered spot as the flash pops (off = the old planned throw and walk-out)
  longPop: true,
  // longFast = the Ts reach the Long Doors before the CT holders are set (T cover ~6.5 s, CT holds 5-9 s): the pop goes up as soon as the entry is on its cover and the thrower on
  // its lineup (no wait for minPop / the CTs to be in place), and the group goes without the flash when the thrower is late (the entry waited longFastWait s on its cover,
  // or the round is longFastCap s old). Off = the old timing: the Ts sat in the doors until ~10-15 s and exited at 15-23 s, after the CTs had set up.
  longFast: true, longFastWait: 1.2, longFastCap: 8.5,
  // duel play (Normal / Hard): cStrafe = counter-strafe (input against the motion) to stop for a rifle shot; swingReact = a target crossing our view fast
  // (a wide swing) takes longer to react to (peeker's advantage); offAngle = a holder that got a kill steps off that angle for a moment instead of re-peeking it
  cStrafe: true, swingReact: true, offAngle: true,
  // loot (Normal / Hard; counters loot.* / eco2.*): lootNeed = the floor gun goes to the bot that gains most from it, a poorly armed one walks further for it (known guns only, no third AWP); lootSafe = a gun in view of a
  // known enemy is taken from the covered side, with a mate on the angle or after a short wait; lootRetake = a CT with a bad gun picks one up on the way into a retake; lootPost = the survivors of a round take the
  // best gun they can reach in the 5 s after it; lootTrade = a poorly armed bot on its way to trade a fallen mate takes his gun off the floor first; gunTrade = on an eco / force / half round two poorly armed bots peek a known enemy together, close, one right behind the other
  lootNeed: true, lootSafe: true, lootRetake: true, lootTrade: true, lootPost: true, gunTrade: true,
  // ctRoamP / pistolMidP = how often the CT budget squads (ctRoam, eco / force) and the pistol-round Mid fight (pistolMid) are played at all; else the normal layout. Played every time, the squads walked
  // into the Mid Doors gap in view of rifles at Top Mid: a third of the first deaths. Without them CT eco / force rounds 24% of 255 against 18% of 266, pistols no worse (5v5 bench)
  ctRoamP: 0.25, pistolMidP: 0.35,
  // buying (Normal / Hard): buyPistol = a team plan for the pistol round (what each role carries: PISTOL_KITS; TeamBrain.pistolPlan), the front slots of the
  // pistol Mid go to the front roles; pistolFlash / pistolHE = the bought flashes and HEs are used in the Mid fight (Bot.pistolNades), pistolOpen = and on pistol rounds without the Mid fight at fresh contacts; pistolSpam = the Dualies / Tec-9 are fired at their real rate, on the move and closing in
  buyPistol: true, pistolFlash: true, pistolHE: true, pistolOpen: true, pistolSpam: true, pistolClose: true, buySmart: true,
  ffAware: true, fireBack: true, bodyAvoid: true, goalSpread: true, throwLand: true, throwRecheck: true, execSmokeWalk: true,   // throwLand: landUseful; throwRecheck: throwCheck (nade audit: off = 16 of 347 T exec smokes off the map again; on cost ~2.6 pp of head-to-head round wins, ~2 sigma)
    // goalSpread: a hold spot a teammate already stands on / is nearer to is taken: hold a free cell beside it (spreadGoal)
    // bodyAvoid: player collision - pass a teammate's body on its free side, a standing teammate steps aside (bodySteer)
    // grenade friendly fire (sim.cfg.nadeFriendlyFire): teammates' HE / fire count as hazards, and no HE / molotov onto a teammate (ffVeto)
  // T default 2 (Hard): defPlay = each default post is a varied spot near the post that still sees its lane, with info jiggles out of it; defStage = the committed
  // default regroups at the last stretch before the scouted site and goes in together; siteSweep = Ts reaching a quiet site split up (clear the corners / hold a
  // CT rotation exit off-angle for a pick / cover) instead of all walking to one spot
  // (defJiggle: the info jiggles out of the post; off: a lone T jiggling with no trade gave the CTs free opening picks, T rounds 62% -> 50% in the bench)
  // post-plant and retake (Normal / Hard only). T: ppClock = a mate's death after the plant is traded with one step out of the spot, not with a walk to the body (ppTradeStep); ppDeny = leftover
  // molotovs / HEs go into the entry CTs are heard coming to (ppDeny). CT: rtTogether = the retake gathers at the last covered point of its ways in and goes at one moment (rtPlan / rtEval / rtGoal);
  // rtFlash = the group's flash goes first, the others swing on the pop (off: 7 of 10 orders found no throwing line from cover, no gain measured); rtClear = the common post-plant spots are pre-aimed and cleared on the way in (rtLook); rtDefuse = a defuse the clock
  // has no second try for, or a mate covers, is held through a fight (rtStick). Counters BOT_STATS.beh pp2.* / rt2.*
  ppClock: true, ppDeny: true, rtTogether: true, rtFlash: false, rtClear: true, rtDefuse: true,
  // rtUtil: the CTs throw what they carry onto the site before they go in, from learned lineups behind cover (SETUPS.R); no grenade is started in view of a common post-plant spot
  rtUtil: true,
  // doorGate: Ts about to go out through the Mid Doors to the CT side stop beside the gap first (Normal and up): a smoke shuts off the CT Tunnel, a flash goes in after it, then everybody there goes together;
  // with no grenade they wait for each other for a moment and go out on Shift, looking at the CT Tunnel (SETUPS.T['mid:doors'])
  doorGate: true,
  // midLane: the Mid lane is what a sniper at / behind the Mid Doors sees (LANE). Normal and up, before the plant: the Ts' ways keep to its hidden edges, their posts are out of it, and once a CT sniper is known
  // there (a shot, a sighting, a kill; or he played there in one of the last two rounds) nobody steps into it alone: a smoke in the doors first, then together; without one the group waits for company,
  // takes another way (the B tunnels instead of Mid), and no one runs in after a dead mate (TeamBrain.laneSniper, Bot.laneGate)
  midLane: true,
  // wallBotMin: what another bot's wall rounds (0.4 of the damage) must take within 1.5 s before the place is left; answering every one of them cost 2 points of round wins between bots, a human's always count
  wallEvade: true, wallBotMin: 30, wallSafeHold: true,   // shot at through a wall: step out of the line / duck, then to cover it does not get through (wallSignal); wallSafeHold: a hold seen or used for a kill behind thin cover moves a little
  defPlay: true, defJiggle: false, defStage: true, siteSweep: true, sweepClear: false,
  // tDefault = Ts (Normal and up, sk.tDef; full / force buys, ~half the rounds that are no rush / bait / Long play) open with a default: spread to safe info posts (Long, Top Mid, B tunnels, Mid),
  // read the CTs, and commit together to the site that showed fewer of them - at 28-38 s, or 2 s after an opening pick, or at once after losing two (planDefault / defaultEval)
  tDefault: true,
  // setups = the learned lineups (setups.js: far throws, bank shots, over the roofs). T: the group stops at a hidden stage before the site, throws smokes / a molotov / an HE from the lineups, then flashes, and goes in
  // on the pop (TeamBrain.hitEval, Bot.setupGoal); on the way a smoke on Mid Doors or, from outside the tunnels, on the B Doors. CT (setupsCT): the same kind of throws at the ways in, from the spawn at the start and
  // on contacts later. Counters setup.*
  setups: true, setupsCT: true,
  // ctEdge = CT bots react and settle their aim this much faster than T bots of the same level (1 = off; not in Deathmatch): the Ts arrive as a group with smokes and flashes, and with equal aim they won about 70% of the rounds, with this and ctHoldSites off 58%
  ctEdge: 0.85,
  // Normal and up: ctGuard = with 3+ CTs alive a rotation always leaves (or sends back) one on the other site; readRot (Hard / Expert, sk.readRot = seconds) = a site attack that has gone quiet is taken for a rotation:
  // the rotators go home, one may go round behind the Ts, a sign at the other site sends more; sniper = one bot per team is its sniper (AWP, else a Scout, on force and some eco rounds too); noFamas = CTs buy an MP9, armour and grenades instead
  ctGuard: true, readRot: true, sniper: true, sniperPlay: true, lastAwp: true, ppSwing: true, ppProbe: true, ppView: true, awpMid: true, ppRim: true, duelDisc: true, shop: true, noFamas: true,
  // ctTradeR: before the plant a CT (Normal and up) leaves his place for a fallen / fighting mate only within this many metres; further off he keeps the angle and lets the Ts come (a third of the CTs died on that walk)
  ctTradeR: 22,
  // gunplay (both teams; holdTrack from Normal up, the other two only on Ultra Instinct, sk.freshFight / sk.stopFirst): freshFight = a fight never opens with the burst pause of shots that are not its own: the first look at an enemy each round took the last shot of the round before for a new
  //   one and held the fire back for 0.2-0.65 s, which cost whoever was ready first, the one holding the angle (duel lab, a holder against one T coming in: 41% -> 46% won on Hard, 31% -> 46% on Expert)
  // stopFirst = with a rifle the first shot of a fight comes from a stand, the strafing starts after it; holdTrack = who stands still on an angle follows a target crossing his view (sk.trk: the share of its
  //   motion he keeps up with; the aim used to trail a runner by half a metre, while a man on an angle is an easy target)
  // (why only there: with both, Hard kills a player who stands still 0.78 s after seeing him instead of 1.07 s, Expert 0.57 s instead of 0.97 s)
  freshFight: true, stopFirst: true, holdTrack: true,
  // CT team defence (Normal and up; bots-only rules unless noted). Each flag was measured on its own: 5v5 bench matches with every flag switched on or off at random, the effect on the T win rate in brackets
  // ctJoin = before the plant nobody walks alone into a site the team knows two or more Ts on (half of the CTs that died before the plant did just that): who is outside waits at a covered cell
  //   (JOIN_AT), throws what he has at the Ts known there, and they go in together behind a flash (TeamBrain.joinEval, Bot.joinGoal)
  // ctKeep = the last incendiary and the last smoke of a site are not spent on an empty way in (69 of 100 were thrown more than 25 s before the plant): early / single-contact throws only from a second one,
  //   the last one goes when a group comes: two Ts known on that way in, or one and their grenades on the site (TeamBrain.hitTell)
  // ctBombSeen = the C4 seen near a site, on a T's back or on the floor (the CT radar shows it to a human too): in the bench it went down there every time but one; everybody goes there, no guard stays on the
  //   other site
  // ctExec = the grenades of a T hit are read: every pop within 22 m of a CT, or in his sight, counts for the site it is at (seven of ten were missed: flashes pop too high, half of them in no zone); two of
  //   them and a T known there, or one and two Ts, is a commit: the whole rotation goes (TeamBrain.execRead)
  // ctNoLurk = no lone CT goes round behind the Ts before the plant (41 starts in 159 rounds: 3 kills, 12 deaths, and he is the one who would reach either site first)
  // ctShallow = the one CT left on the quiet site stands where he still covers it but is 20-50 m nearer to the other one
  // ctQuickNade = while a site is being hit its CTs throw their next grenade after half a second, not after 3-6 s
  // ctRoamHit = roaming squads (ctRoam) stop roaming at the first real sign of a hit on a site - two Ts known there or on its approaches, one and a mate killed there or two T grenades - and rotate like
  //   everybody else (they used to wait for two Ts SEEN on the site floor, and walked round the other half of the map while the bomb went down)
  // ctKeepGoing = a CT on his way to a place does not stop in the open for 3-5 s to cover a mate who shoots somewhere (respondAlly): he looks that way and walks on
  // ctSolo = the last CT with the bomb down runs to the last covered point of the shortest way in, waits there for the Ts to come looking, and goes behind a flash when the clock says so (1v1: 22% -> 39%)
  // ctSvPost = the chance below which the CTs give a retake up and keep their guns (0.055 before: one CT against two Ts never tried; he wins about one in eight)
  // ctHoldUp = a CT on the move who knows of a T coming his way (seen or heard in the last 1.5 s, 6-24 m, not in view) stops where he is and aims at the corner the T has to come round, for 3 s at most
  // ctLongSmoke = the early grenades for Long. They were thrown from (116-120, 71-77), in the open 20 m in front of the doors: the CT got there after 8.5-9.5 s, the first T is out of the doors after 8.1-9.3 s
  // and shot him with the pin in his hand (28 CTs dead for 15 Ts in the first 16 s; the Ts won 73 % of those rounds, 51 % of the others). Now the A player (or Long holder) nearest to it smokes the way out
  // of the doors from below the Short bridge (LONG_SMOKES: 15-22 m from the CT spawn, out of view of Long; the arcs come from the real grenade physics): thrown after 4-5 s, it stands from about the 9th to
  // the 27th second. The Long holder keeps his incendiary, no running into the open with it
  // tFlashSafe = the flash that covers a plant is not thrown when it would blind a T within 15 m for half a second (the Ts blinded each other for 0.86 s a round, 0.63 s with this)
  // ctTrueAim = a CT on an angle aims at the first place where a T who walks that way in comes into view: head height on the real walk (nav path from the T spawn over the route points, tWay). The points of
  // TACTICS.lanes are off on this map: the one for A Short lies on the CT road under the deck the Ts walk on, so every CT watching Short aimed 9-25 degrees too low, Long corner was 8-13 degrees to the
  // side, the B Doors 9-17. On the move a bot looks at the height an enemy was reported at (preAim took the lowest floor there: under Short that is the road)
  // ctSmokeMan = the Long smoke is thrown by an A player who is not the Long holder when he is hardly further away: the holder runs on and is at his angle first
  // tPairRoute = the last two Ts meet at the last corner of the way in that is nearest to both, not at the first point of the first route (which is outside the T spawn: they walked back to it)
  // tDropClock = with the C4 on the floor the Ts change the site only when there is time to fetch it and carry it there (the check looked at a carrier only)
  // CT money (the Ts won 47 % of the rounds against five CT rifles, 60 % against three or four, 74 % against one or two, 85 % against none; every third CT round was a forced one with MP9s):
  // ctEco = a team that cannot buy rifles now but can after one more loss (on average cash + the next loss bonus >= 4000) saves once instead of forcing MP9s; never twice in a row, not at the end of a half, not with a human on the team
  // ctSniperRifle = the team's sniper takes an M4 when the AWP is out of reach but the M4 and Kevlar are not (a CT with a Scout: 0.39 kills and 0.76 deaths a round, with a rifle 0.62 and
  // 0.59, with the AWP 0.70 and 0.66), and he does not sit a round out to save for it
  // ctShare = a CT drops a rifle for a mate as soon as his own rifle and Kevlar are paid for (700 kept back, not 1400)
  // nadeNoPos = an HE, a molotov or an incendiary that hurts or kills somebody does not tell his team where the thrower is now, nor the thrower's team where the man it hit stands (it did,
  // through walls, again with every tick of a fire; both teams)
  ctJoin: true, ctKeep: true, ctBombSeen: true, ctExec: true, ctNoLurk: true, ctShallow: true, ctQuickNade: true, ctRoamHit: true, ctKeepGoing: true, ctSolo: true, ctSvPost: 0.03, ctHoldUp: true, ctLongSmoke: true, tFlashSafe: true, ctTrueAim: true, ctSmokeMan: true, tPairRoute: true, tDropClock: true, ctEco: true, ctSniperRifle: true, ctShare: true, nadeNoPos: true };
// buyPistol data: the team compositions of a pistol round (weight, the five roles), how far forward each role plays, and its kits ($800)
const KIT_MAX = 2;   // kitPlan: defuse kits a CT team carries (saved ones and the human's included)
const PISTOL_FRONT = { tank: 0, entry: 1, trade: 2, hold: 3, support: 4 };
const PISTOL_PLANS = {
  T: [{ name: 'rush', w: 1, roles: ['entry', 'entry', 'trade', 'trade', 'support'] }, { name: 'mixed', w: 1, roles: ['tank', 'entry', 'entry', 'trade', 'support'] }],
  CT: [{ name: 'hold', w: 1, roles: ['tank', 'entry', 'trade', 'hold', 'support'] }, { name: 'duel', w: 1, roles: ['entry', 'entry', 'trade', 'trade', 'support'] }],
};
// plays built on Dust2's Long, its Mid Doors and its railing
if (!DUST2) Object.assign(BOT_TUNING, { ctLong: false, ctLongDoors: false, ctLongSmoke: false, ctSmokeMan: false, ctBlock: false, midLane: false, doorGate: false, railJump: false, tunnelPick: false, smokeMidHold: false, smokeMidRot: false });
// T: the default Glock or a P250 with grenades, Dual Berettas / Tec-9 for some entries only. CT: Kevlar, or the USP-S with grenades and a kit; the Dual Berettas are for one man who anchors B
// (pistolAnchor), where a rush comes in close - not on Inferno, where he takes Kevlar. The user's choice: on Expert CT wins 72% of the pistol rounds with both lists, 59% with the old ones
// (CT list alone 62%, T list alone 63%; 600 rounds each)
const PISTOL_KITS = {
  T: {
    tank: [['kevlar']],
    entry: [['elite', 'hegrenade', 'flashbang'], ['tec9', 'flashbang'], ['smokegrenade', 'flashbang', 'flashbang']],
    trade: [['p250', 'hegrenade', 'flashbang'], ['hegrenade', 'smokegrenade', 'flashbang']],
    support: [['smokegrenade', 'flashbang', 'flashbang'], ['p250', 'smokegrenade', 'flashbang']],
  },
  CT: {
    tank: [['kevlar']],
    entry: [['kevlar'], ['hegrenade', 'flashbang', 'flashbang']],
    trade: [['kevlar']],
    hold: MAP_ID === 'inferno' ? [['kevlar']] : [['elite', 'hegrenade', 'flashbang'], ['kevlar']],
    support: [['defuser', 'flashbang', 'flashbang'], ['defuser', 'smokegrenade']],
  },
};
// pistolHE data (loaded-map coordinates, found by trying every cell with the real throw physics): from = standing cells that land an HE on the enemies' way into Mid without being seen from
// there, at = where those enemies are in the first seconds (the Ts coming round Top Mid, the CTs behind the Mid Doors)
const PISTOL_HE = !DUST2 ? { CT: { from: [], at: TACTICS.pistolMid.T.hold }, T: { from: [], at: TACTICS.pistolMid.CT.hold } } : {
  CT: { from: [[46.25, 37.75], [46.25, 37], [47.75, 39.25]].map(q => q.map(v => SIZE / 2 + (v - 48) * MK)), at: [[49, 58], [50.5, 57], [51, 59], [53, 60], [48, 56]].map(q => q.map(v => SIZE / 2 + (v - 48) * MK)) },
  T: { from: [[51.25, 58.75], [51.75, 60.25], [51.25, 61.5]].map(q => q.map(v => SIZE / 2 + (v - 48) * MK)), at: [[46.25, 34], [46.75, 37.25], [48.25, 36], [47.5, 34], [49, 32.5]].map(q => q.map(v => SIZE / 2 + (v - 48) * MK)) },
};
// A cell is used only if a throw from it reaches one of the points (and the forward-Mid rule lets a CT stand there); once per cell.
const heOk = new Map();
function heCellOk(team, c) {
  const key = team + c;
  if (!heOk.has(key)) {
    const ey = heightAt(c[0], c[1]) + eyeHeight(false);
    heOk.set(key, !(team === 'CT' && fwdMid(c[0], c[1])) && PISTOL_HE[team].at.some(h => planThrow('hegrenade', c[0], ey, c[1], { x: h[0], y: heightAt(h[0], h[1]) + 0.3, z: h[1] }, null)));
  }
  return heOk.get(key);
}
// buySmart data: [gun, chance] by job, tried in order (Kevlar money is kept back); rifle = against rifles / SMGs, anti = against a probable eco while our own money is short (below `rich`)
const SMART_GUNS = {
  T: {
    rich: 4600,
    rifle: { lane: [['sg553', 0.2], ['ak47', 1], ['galil', 1]], any: [['ak47', 1], ['galil', 1], ['mac10', 1]] },
    anti: { any: [['mac10', 0.4], ['ump45', 0.5], ['mp7', 1], ['mac10', 1]], lane: [['ak47', 0.5], ['galil', 1], ['mac10', 1]], trade: [['galil', 0.6], ['ump45', 1], ['mac10', 1]] },
  },
  CT: {
    rich: 4800,
    rifle: { any: [['m4a1s', 1], ['mp9', 1]] },   // (no FAMAS: the MP9, armour and grenades are the better buy)
    anti: { any: [['mp9', 0.4], ['ump45', 0.5], ['mp7', 1], ['mp9', 1]], lane: [['mp9', 0.8], ['ump45', 1], ['mp9', 1]] },
  },
};
const SMART_CT_EASY = { ...SMART_GUNS.CT, rifle: { any: [['m4a1s', 1], ['famas', 1], ['mp9', 1]] } };
const SMART_UTIL = {
  T: {
    entry: [['flashbang', 1], ['molotov', 0.6], ['flashbang', 0.6], ['smokegrenade', 0.5], ['hegrenade', 0.5]],
    trade: [['flashbang', 1], ['smokegrenade', 0.8], ['molotov', 0.7], ['hegrenade', 0.5], ['flashbang', 0.4]],
    lane: [['smokegrenade', 0.8], ['flashbang', 0.9], ['hegrenade', 0.7], ['molotov', 0.6]],
    support: [['smokegrenade', 1], ['flashbang', 1], ['molotov', 1], ['flashbang', 0.6], ['hegrenade', 1]],
  },
  CT: {
    lane: [['smokegrenade', 0.9], ['incgrenade', 0.8], ['flashbang', 0.9], ['hegrenade', 0.6], ['flashbang', 0.3]],
    close: [['incgrenade', 1], ['flashbang', 1], ['smokegrenade', 0.7], ['hegrenade', 0.7]],
    support: [['smokegrenade', 1], ['flashbang', 1], ['incgrenade', 1], ['flashbang', 0.6], ['hegrenade', 1]],
  },
};
// batch B data: where a T AWPer holds a lane (all walkable, LOS to every watch point standing: maprework/bots/rotate/awpprobe.mjs), where a CT AWPer may hold, the Mid rectangle a smoke counts in
const T_AWP = {
  mid: [{ pos: mapTacticPoint(44.5, 52.5), watch: [mapTacticPoint(43.5, 28.5), mapTacticPoint(44, 31), mapTacticPoint(44.5, 36)] }, { pos: mapTacticPoint(43.5, 56.5), watch: [mapTacticPoint(43.5, 28.5), mapTacticPoint(44, 31), mapTacticPoint(44.5, 36)] }],   // Top Mid / the T passage: the whole Mid lane to the Doors gap
  short: [{ pos: mapTacticPoint(49.5, 47.5), watch: [mapTacticPoint(49.5, 34.5), mapTacticPoint(49.5, 40)] }, { pos: mapTacticPoint(49.5, 41.5), watch: [mapTacticPoint(49.5, 34.5)] }],                                   // Catwalk: the lane down to the Short mouth
  ctside: [{ pos: mapTacticPoint(83.5, 35.5), watch: [mapTacticPoint(81, 24), mapTacticPoint(81, 28), mapTacticPoint(78, 22)] }, { pos: mapTacticPoint(79.5, 31.5), watch: [mapTacticPoint(81, 24), mapTacticPoint(81, 28), mapTacticPoint(78, 22)] }],              // an attack position: Long corner / hall, the A ramp lane (CT side)
};
// sniperPlay: the T sniper outside the Long Doors (sees all of Long, open to little else), behind the group; the CT sniper opens at the Mid Doors, then waits deep behind the gap between the doors
T_AWP.long = [[71.5, 49.5], [70.5, 46.5], [73.5, 47.5]].map(q => ({ pos: mapTacticPoint(...q), watch: [mapTacticPoint(81, 28), mapTacticPoint(81.5, 24.5), mapTacticPoint(79.5, 31.5)] }));
const SN_MID = { open: [[43.5, 28.5], [43.5, 26.5]].map(q => mapTacticPoint(...q)), deep: [[43.5, 17.5], [42.5, 18.5], [44.5, 17.5]].map(q => mapTacticPoint(...q)), watch: [mapTacticPoint(44.5, 45), mapTacticPoint(46, 52), mapTacticPoint(44.5, 40)] };
// where a sniper on a site sits: far from its entry, open to that entry and little else (Goose for Long, the back of the site for Short; the back of B for the tunnel, the side for the doors)
const SN_SITE = {
  A: [['Goose', 71.5, 5.5, [[81, 32], [81, 28], [81, 23]]], ['Goose wall', 75.5, 5.5, [[81, 32], [81, 28], [81, 23]]], ['Short back', 71.5, 17.5, [[60.5, 19], [61.5, 18.5]]], ['Short side', 64.5, 12.5, [[60.5, 19], [61.5, 18.5]]]],
  B: [['B back', 19.5, 7.5, [[16, 29], [16, 24]]], ['B back wall', 16.5, 7.5, [[16, 29], [16, 24]]], ['B side', 13.5, 12.5, [[27.5, 20], [26.5, 21]]]],
};
for (const k in SN_SITE) SN_SITE[k] = SN_SITE[k].map(([name, x, z, w]) => ({ name, pos: mapTacticPoint(x, z), watch: w.map(q => mapTacticPoint(...q)), awp: true, awpOnly: true, safe: w[0].join() }));
const CT_AWP = {
  A: [{ name: 'Long AWP', pos: mapTacticPoint(81.5, 24.5), watch: [mapTacticPoint(81, 41), mapTacticPoint(81, 32), mapTacticPoint(80, 36)], awp: true, awpOnly: true }],
  mid: [{ name: 'Mid Doors AWP', pos: TACTICS.peeks.find(k => k.name === 'Mid Doors')?.pos, watch: [mapTacticPoint(44.5, 45), mapTacticPoint(46, 52), mapTacticPoint(44.5, 40), mapTacticPoint(44, 33)], awp: true, awpOnly: true }],
};
if (!DUST2) for (const [to, from] of [[T_AWP, TACTICS.snipers.T], [SN_MID, TACTICS.snipers.mid], [SN_SITE, TACTICS.snipers.site], [CT_AWP, TACTICS.snipers.CT]]) Object.assign(to, from);
const MID_ALT = mapTacticPoint(52.5, 22.5);   // smokeMidHold: the CT Tunnel forecourt, the way from the CT side to both sites that does not touch Mid
const MID_RECT = DUST2 ? [42, 33, 52, 55].map(v => SIZE / 2 + (v - 48) * MK) : TACTICS.midRect;   // Loaded-map coordinates, from the Mid Doors foyer to the foot of Catwalk.
const inMidRect = (x, z) => x >= MID_RECT[0] && x <= MID_RECT[2] && z >= MID_RECT[1] && z <= MID_RECT[3];
const fwdMid = (x, z) => DUST2 && x >= SIZE / 2 + (43 - 48) * MK && x <= SIZE / 2 + (53 - 48) * MK && z >= SIZE / 2 + (38.5 - 48) * MK && z <= SIZE / 2 + (62.75 - 48) * MK;
// midLane: the cells of Mid in view of the CT sniper's spots at the doors, by cell and by nav node (built once)
let LANE = null;
function lane() {
  if (LANE) return LANE;
  const cell = new Uint8Array(SIZE * SIZE), cost = new Uint8Array(navNodes.reduce((a, n) => Math.max(a, n.id), 0) + 1);
  const eyes = SN_MID.open.concat(SN_MID.deep, [[65.5, 36.5], [61.5, 35.5], [69.5, 45.5], [71, 48.5]]).map(q => [q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]]);
  for (let z = 59; z < 103; z++) for (let x = 60; x < 80; x++) {
    const y = heightAt(x + 0.5, z + 0.5);
    if (WALK[z * SIZE + x] && eyes.some(e => !wallBlocked(e, [x + 0.5, y + 1.4 * BK, z + 0.5]))) cell[z * SIZE + x] = 1;
  }
  for (const n of navNodes) if (cell[Math.floor(n.z) * SIZE + Math.floor(n.x)]) cost[n.id] = 1;
  for (const n of navNodes) if (n.y < 3 && n.x > 64 && n.x < 76 && n.z > 44 && n.z < 60) cost[n.id] = 2;   // (2: the way out behind the doors)
  const lines = [];   // his views of the crossings and of the way down
  for (const [x, z] of [[74, 84], [75.5, 80], [72, 78], [70, 88], [71, 70], [69.5, 76]]) for (const e of eyes) { const g = [x, heightAt(x, z) + 1.4 * BK, z]; if (!wallBlocked(e, g)) lines.push([e, g]); }
  const all = cell.slice();
  for (const n of navNodes) if (cost[n.id]) all[Math.floor(n.z) * SIZE + Math.floor(n.x)] = 1;
  const way = (a, b) => ({ cost, cell: all, k: [1, a, b] });
  return LANE = { cell, lines, open: way(1.6, 1.6), weak: way(4, 30), known: way(8, 30), shut: way(1.2, 30) };
}
const inLane = (x, z) => lane().cell[Math.floor(z) * SIZE + Math.floor(x)] === 1;
// the nearest cell out of the lane beside (x, z), at the same height, not through a wall
const LANE_OUT = new Map();
function laneOut(x, z, r = 8) {
  const key = Math.floor(x) + ',' + Math.floor(z);
  if (LANE_OUT.has(key)) return LANE_OUT.get(key);
  const c = [], y = heightAt(x, z);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const X = Math.floor(x) + dx + 0.5, Z = Math.floor(z) + dz + 0.5, d = Math.hypot(X - x, Z - z);
    if (d > r || Z < 60 || !WALK[Math.floor(Z) * SIZE + Math.floor(X)] || inLane(X, Z) || Math.abs(heightAt(X, Z) - y) > 2.2) continue;
    c.push([d, [X, Z]]);
  }
  c.sort((a, b) => a[0] - b[0]);
  let best = null;
  const deep = ([, q]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => !inLane(q[0] + a, q[1] + b));   // (a whole body out of his sight, where there is room for it)
  for (const [d, q] of c.filter(deep).slice(0, 16).concat(c.slice(0, 16))) if (pathLenVia([x, z], [], q) < d + 3) { best = q; break; }
  LANE_OUT.set(key, best);
  return best;
}
const DOOR_LOOK = [84, 44.5];   // doorGate: the mouth of the CT Tunnel, seen on the way out of the Mid Doors
const adv = (sk) => sk.tac >= 1 && !sk.basic;   // Normal and up
const sniperOf = (q) => { const W = q.inv && q.inv[1] && WEAPONS[q.inv[1].id]; return !!(W && W.type === 'sniper'); };
const otOn =(sim) => BOT_TUNING.otCommit && sim.ot > 0;   // overtime and the flag on: every save / eco rule below is off
// (batch D, paceUp: Normal / Hard act sooner - the freeze-end start delay of the Ts halved (a T stood 0.8 s on average at the spawn: 3 bot-seconds a round on Normal), the passivity windows x 0.75, the
// micro-step / re-position timers x 0.8, the jiggle / passive-peek rate x 1.25; flag off = the table as it was)
const PACE_UP = new Map();
const pace = (sk) => {   // the pace fields in use (flag off: everyone plays at the old pace)
  const b = BOT_TUNING.speedNH ? sk : PACE_BASE;
  if (!BOT_TUNING.paceUp || !(sk.tac >= 1)) return b;
  let u = PACE_UP.get(b);
  if (!u) { u = Object.assign({}, b, { go: b.go * 0.5, pass: [b.pass[0] * 0.75, b.pass[1] * 0.75], passMid: [b.passMid[0] * 0.75, b.passMid[1] * 0.75], micro: [b.micro[0] * 0.8, b.micro[1] * 0.8], repoMin: b.repoMin * 0.8, peekRate: b.peekRate * 1.25 }); PACE_UP.set(b, u); }
  return u;
};
const stat = (k, n = 1) => { BOT_STATS.util[k] = (BOT_STATS.util[k] || 0) + n; };
const footstepRange = () => BOT_TUNING.footstep + 7;   // 28 m: as far as a player hears them (STEP_REACH in audio.js)

// ---------------------------------------------------------------- map helpers
const ZONES = TACTICS.zones.map(([name, x0, z0, x1, z1, w]) => ({ name, r: [x0, z0, x1, z1], w }));
export function zoneOf(x, z) {
  for (const zn of ZONES) if (inR(zn.r, x, z)) return zn;
  return null;
}
const walkable = (x, z) => WALK[Math.floor(z) * SIZE + Math.floor(x)] === 1;
const center = (r) => r.mid || [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];   // (mid: where the middle itself is no floor)
const FAR_A = DUST2 ? [106.75, 30.25] : center(SITES.A), FAR_B = DUST2 ? [34.75, 32.25] : center(SITES.B);
const COVER_INTEL_TIME = 5;
const COVER_ASSIGN_TIME = 12 * TK;

function coverSiteAt(x, z) {
  const zone = zoneOf(x, z);
  const site = zone?.w.A >= 0.7 || zone?.name === 'ctroad' ? 'A' : zone?.w.B >= 0.7 ? 'B' : null;
  if (!site) return null;
  const p = PLANT_ZONES[site];
  return dist2(x, z, p.x, p.z) < (zone.name === 'ctmid' ? 15 : 25) * MK ? site : null;
}

// Bot-side wallbang prediction: the sim's bullet march (sim.js trace, with the shared physics.js penetrate) over the
// map only, no players, so it can be asked "would a bullet from here reach that spot through the cover, and with what
// damage share" without touching anyone's real position.
// Does a bullet from (ox,oy,oz) along unit (dx,dy,dz) get `dist` metres through the map with weapon W?
// Returns { through: surfaces penetrated, mul: damage share left } or null when it is stopped first.
export function penetrateTrace(ox, oy, oz, dx, dy, dz, W, dist) {
  const budget = wallPen(W);
  let o = [ox, oy, oz], left = dist, mul = 1, used = 0;
  for (let s = 0; ; s++) {
    const wall = raycast(o[0], o[1], o[2], dx, dy, dz, left);
    if (!wall) return { through: s, mul };
    if (s >= PEN_MAX_SURFACES || used >= budget) return null;
    const ex = penetrate(wall, [dx, dy, dz], budget - used);
    if (!ex) return null;
    used += ex.cost; mul *= penDamageMul(used, budget);
    left -= wall.t + ex.len + 0.02;
    if (left <= 0) return null;   // the target sits inside the obstacle
    o = [ex.x + dx * 0.02, ex.y + dy * 0.02, ex.z + dz * 0.02];
  }
}

// Walkable cell centres in a rect (clipped to the map)
function cellsIn(r) {
  const out = [];
  const x0 = Math.max(1, Math.ceil(r.x0)), z0 = Math.max(1, Math.ceil(r.z0));
  const x1 = Math.min(SIZE - 1, Math.floor(r.x1)), z1 = Math.min(SIZE - 1, Math.floor(r.z1));
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (WALK[z * SIZE + x]) out.push([x + 0.5, z + 0.5]);
  return out;
}
function plantSpotIn(site) {
  const { x, z } = pick(PLANT_SPOTS[site]) ?? PLANT_ZONES[site];
  return [x, z];
}

// How much a bot wants a gun (pickups, drops for teammates): AWP > rifles > auto-snipers / scout >
// MGs > SMGs > shotguns > pistols; a gun without ammo is worthless.
const TYPE_VAL = { pistol: 1, shotgun: 2, smg: 2.3, mg: 2.5, sniper: 3.4, rifle: 4 };
// Share of the magazine below which a gun is topped up in a quiet moment: a reload throws the rest of the magazine away, so the
// last spare one is kept for a nearly empty gun (shell-fed shotguns lose nothing)
const calmReload = (ws) => { const W = WEAPONS[ws.id]; return W.shells || ws.reserve > W.mag ? 0.5 : 0.25; };
export function gunValue(ws) {
  if (!ws) return 0;
  const W = WEAPONS[ws.id];
  if (!W || !(W.type in TYPE_VAL)) return 0;
  const ammo = (ws.mag || 0) + (ws.reserve || 0);
  if (ammo <= 0) return 0.05;
  const v = ws.id === 'awp' ? 5 : TYPE_VAL[W.type] + (W.price || 200) / 5000;
  return ammo < W.mag ? v * 0.75 : v;
}

// Angles worth pre-aiming while moving, per team: Ts check the CT positions, CTs the T entries.
const ANGLES = (() => {
  const t = [], ct = [], seen = new Set();
  const add = (list, q) => { if (!q || q.length < 2) return; const k = list === t ? 't' : 'c'; const key = k + q[0] + ',' + q[1]; if (!seen.has(key)) { seen.add(key); list.push([q[0], q[1]]); } };
  for (const k in SPOTS) { for (const h of SPOTS[k].hold || []) add(t, [h[0] + 0.5, h[1] + 0.5]); for (const w of SPOTS[k].watchCT || []) add(ct, w); }
  for (const k in TACTICS.holds || {}) for (const h of TACTICS.holds[k].concat(((TACTICS.ctPlan.extraHolds || {})[k]) || [])) { add(t, h.pos); for (const w of h.watch || []) add(ct, w); }
  for (const pk of TACTICS.peeks || []) { add(t, pk.pos); for (const w of pk.watch || []) add(ct, w); }
  return { T: t, CT: ct };
})();
// Smoke probe targets: the same public angles a bot pre-aims (Ts: the CT holds / peeks; CTs: the T-side watch points and the entries)
const PROBE_PTS = { T: ANGLES.T, CT: ANGLES.CT.concat(TACTICS.entries.map(e => e.pt)) };
// What a lurker watches: the CT-side angles (CT holds / peeks) closest to the lurk spot that are in
// view from it, else the nearest T route point
function lurkWatch(spot) {
  const eye = [spot[0], heightAt(spot[0], spot[1]) + 1.6 * BK, spot[1]];
  const near = ANGLES.CT.concat(ANGLES.T).map(a => [dist2(a[0], a[1], spot[0], spot[1]), a]).filter(x => x[0] > 4 && x[0] < 30 * MK).sort((u, v) => u[0] - v[0]);
  const out = [];
  for (const [, a] of near) {
    if (out.length >= 2) break;
    const dx = a[0] - eye[0], dy = heightAt(a[0], a[1]) + 1.4 * BK - eye[1], dz = a[1] - eye[2], L = Math.hypot(dx, dy, dz);
    if (!rayBlocked(eye[0], eye[1], eye[2], dx / L, dy / L, dz / L, L - 0.05)) out.push(a);
  }
  if (out.length) return out;
  let best = null, bd = Infinity;
  for (const s of ['A', 'B']) for (const r of TACTICS.routes[s] || []) for (const v of r.via) { const d = dist2(v[0], v[1], spot[0], spot[1]); if (d > 3 && d < bd) { bd = d; best = v; } }
  return best ? [best] : null;
}
// Places to hide in when saving (far from any bomb): spawns and every hold position
const SAVE_SPOTS = (() => {
  const out = [];
  for (const k of ['T', 'CT']) for (const s of SPAWNS[k] || []) out.push(s);
  for (const k in TACTICS.holds || {}) for (const h of TACTICS.holds[k]) out.push(h.pos);
  return out.filter(q => walkable(q[0], q[1]));
})();

// Along polyline P from point (x,z) on segment i: the running distance to where it first gets r from the bomb (and that
// point, snapped to the walkable cell centre when it is walkable), or the whole length when it never does (pt null)
function polyOut(P, i, x, z, b, r) {
  let len = 0, ax = x, az = z;
  if (dist2(ax, az, b.x, b.z) >= r) return { len: 0, pt: [ax, az] };
  for (; i + 1 < P.length; i++) {
    const c = P[i + 1], seg = dist2(ax, az, c[0], c[1]);
    if (dist2(c[0], c[1], b.x, b.z) >= r) {
      let lo = 0, hi = 1;
      for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (dist2(ax + (c[0] - ax) * m, az + (c[1] - az) * m, b.x, b.z) >= r) hi = m; else lo = m; }
      const px = ax + (c[0] - ax) * hi, pz = az + (c[1] - az) * hi, cx = Math.floor(px) + 0.5, cz = Math.floor(pz) + 0.5;
      return { len: len + seg * hi, pt: walkable(cx, cz) && dist2(cx, cz, b.x, b.z) >= r - 0.5 ? [cx, cz] : [px, pz] };
    }
    len += seg; ax = c[0]; az = c[1];
  }
  return { len, pt: null };
}
// Throw aim (low or high arc) from an eye position for a throw strength (1 = LMB, 0.62 = both, 0.3 = RMB);
// inverts the sim's up-tilt.
function aimFrom(ex, ey, ez, tg, high, str = 1) {
  const dx = tg.x - ex, dz = tg.z - ez, d = Math.max(0.5, Math.hypot(dx, dz)), dh = tg.y - ey;
  const v = NADE.speed * (0.3 + 0.7 * str), g = NADE.gravity;
  const disc = v ** 4 - g * (g * d * d + 2 * dh * v * v);
  let a = disc > 0 ? Math.atan((v * v + (high ? 1 : -1) * Math.sqrt(disc)) / (g * d)) : Math.PI / 4;
  a = a / DEG;
  const pitch = (a >= 10 ? (a - 10) * 9 / 8 : (a - 10) * 0.9) * DEG;
  return [Math.atan2(-dx, -dz), Math.max(-1.3, Math.min(1.3, pitch))];
}
// Where a throw from this eye position comes to rest (or bursts, for molotovs)
export function simulateThrow(ex, ey, ez, yaw, pitch, maxT, burstOnFloor, str = 1, vel = ZERO_VEL) {
  const f = dirFromAngles(yaw, pitch);
  const v = throwVelocity(yaw, pitch, str, vel);
  const n = { x: ex + f[0] * 0.45, y: ey + f[1] * 0.45 - 0.05, z: ez + f[2] * 0.45, vx: v[0], vy: v[1], vz: v[2], rest: false };
  for (let k = 0; k < maxT * 60 && !n.rest; k++) {
    const hit = stepNade(n, 1 / 60);
    if (burstOnFloor && hit && hit.ny > 0.7) { n.burst = true; break; }
  }
  return n;
}
// A validated throw {yaw, pitch, str} from eye (ex,ey,ez) landing near target, or null: flat then lobbed,
// full strength first, then the softer throws (which roll less). losFn checks flash pops.
const STRENGTHS = [1, 0.62, 0.3], ZERO_VEL = { x: 0, y: 0, z: 0 };
// throwLand (nade audit): a smoke / molotov / HE that ends within the tolerance can still be useless: on a cell nobody
// walks (outside the playable map, on a roof or a wall top) or behind a wall from the target. It must come to rest on or
// next to (1 m) a walkable cell at floor level there, with a clear line to the target.
export function landUseful(end, target) {
  if (!BOT_TUNING.throwLand) return true;
  let floor = false;
  for (let dz = -1; dz <= 1 && !floor; dz++) for (let dx = -1; dx <= 1; dx++) {
    const x = end.x + dx, z = end.z + dz;
    if (walkable(x, z) && Math.abs(end.y - heightAt(x, z)) < 0.9) { floor = true; break; }
  }
  return floor && !wallBlocked([end.x, end.y + 0.5, end.z], [target.x, target.y + 0.5, target.z]);
}
export function planThrow(id, ex, ey, ez, target, losFn) {
  const W = WEAPONS[id];
  const tol = W.nade === 'smoke' ? 4 : W.nade === 'flash' ? 9 : W.nade === 'fire' ? 2.5 : 4;
  const d = Math.hypot(target.x - ex, target.z - ez);
  for (const str of STRENGTHS) {
    const v = NADE.speed * (0.3 + 0.7 * str);
    if (str < 1 && d > v * v / NADE.gravity * 0.95) break;   // out of range for softer throws
    for (const high of [false, true]) {
      const [yaw, pitch] = aimFrom(ex, ey, ez, target, high, str);
      const end = simulateThrow(ex, ey, ez, yaw, pitch, W.nade === 'smoke' || (W.nade === 'fire' && !BOT_TUNING.fireFuse) ? 5 : W.fuse, W.nade === 'fire', str);
      const miss = Math.hypot(end.x - target.x, end.z - target.z);
      const ok = W.nade === 'flash' ? miss < tol && (!losFn || losFn([end.x, end.y, end.z], [target.x, target.y, target.z]))
        : miss < tol && Math.abs(end.y - target.y) < 1.6 && (W.nade !== 'fire' || end.burst || end.rest) && landUseful(end, target);   // a molotov still in the air at the fuse fizzles
      if (ok) return { yaw, pitch, str };
    }
  }
  return null;
}
// STRICT version for the early CT utility (run 2): the same arcs as planThrow, but each aim is corrected up to 3 times by the miss
// it produced, and a throw counts only when the grenade really ends within 1.5 m of the target (planThrow accepts a smoke up to 4 m
// away and a molotov 2.5 m). Returns {yaw, pitch, str, miss} or null. Pure, no RNG.
export function strictThrow(id, ex, ey, ez, target) {
  const W = WEAPONS[id], fire = W.nade === 'fire', maxT = W.nade === 'smoke' ? 5 : W.fuse;
  const d = Math.hypot(target.x - ex, target.z - ez);
  for (const str of STRENGTHS) {
    const v = NADE.speed * (0.3 + 0.7 * str);
    if (str < 1 && d > v * v / NADE.gravity * 0.95) break;
    for (const high of [false, true]) {
      const tg = { x: target.x, y: target.y, z: target.z };
      for (let it = 0; it < 4; it++) {
        const [yaw, pitch] = aimFrom(ex, ey, ez, tg, high, str);
        const end = simulateThrow(ex, ey, ez, yaw, pitch, maxT, fire, str);
        const mx = target.x - end.x, mz = target.z - end.z, miss = Math.hypot(mx, mz);
        if (miss < 1.5 && Math.abs(end.y - target.y) < 1.6 && (!fire || end.burst || end.rest) && landUseful(end, target)) return { yaw, pitch, str, miss };
        if (miss > 14) break;
        tg.x += mx * 0.8; tg.z += mz * 0.8;
      }
    }
  }
  return null;
}
// Cells inside the given rects from which a smoke/molotov reaches the target. Too slow for the game
// loop (~1 s per entry): the results are baked into TACTICS.entries (smokeFrom / fireFrom); this is
// exported for the tooling that regenerates them after map changes.
const spotCache = new Map();
export function throwSpots(kind, tgt, rects) {
  const key = kind + ':' + tgt.join(',') + ':' + rects.flat().join(',');
  let list = spotCache.get(key);
  if (list) return list;
  list = [];
  const id = kind === 'fire' ? 'incgrenade' : 'smokegrenade';
  const target = { x: tgt[0], y: heightAt(tgt[0], tgt[1]), z: tgt[1] };
  for (const r of rects) for (let z = r[1]; z < r[3]; z++) for (let x = r[0]; x < r[2]; x++) {
    if (!walkable(x + 0.5, z + 0.5)) continue;
    const d = dist2(x + 0.5, z + 0.5, tgt[0], tgt[1]);
    if (d < 6 || d > 30 || (x + z) % 2) continue;   // checkerboard keeps the search cheap
    if (planThrow(id, x + 0.5, heightAt(x + 0.5, z + 0.5) + eyeHeight(false), z + 0.5, target)) list.push([x + 0.5, z + 0.5]);
  }
  spotCache.set(key, list);
  return list;
}

// Hold angles per area: the original ones, the one-lane holds (exposed to a single entry) and the extra ctPlan angles
// (picked at random each round)
const HOLDS = (() => {
  const o = {};
  for (const k in TACTICS.holds) o[k] = TACTICS.holds[k].concat(((TACTICS.laneHolds || {})[k] || []).map(h => ({ ...h })), ((TACTICS.ctPlan.extraHolds || {})[k] || []).map(h => ({ ...h, extra: true })));
  return o;
})();
// two holds that cover each other: 4-16 m apart and in view of one another
const HPAIR = new Map();
function holdPair(a, b) {
  const k = a.pos + '|' + b.pos;
  let v = HPAIR.get(k);
  if (v === undefined) {
    const d = dist2(a.pos[0], a.pos[1], b.pos[0], b.pos[1]), h = (p) => [p[0], heightAt(p[0], p[1]) + 1.5 * BK, p[1]];
    HPAIR.set(k, v = d >= 4 && d <= 16 * MK && !wallBlocked(h(a.pos), h(b.pos)));
  }
  return v;
}
// ---------------------------------------------------------------- lanes (site entries)
// TACTICS.lanes: per site the entries players come through (edge = where they first show, pts = along the lane).
// exposure(): for a player standing (or crouched) at x,z, per lane whether the body is hidden from it ('H'), only the
// head / a sliver shows ('h') or the body is in the open ('B'), and whether the spot sees the lane at all. A few dozen
// raycasts, cached per spot (spots come from fixed tables).
const LANES = TACTICS.lanes || {};
const EXPO = new Map();
function exposure(site, x, z, crouch) {
  const key = site + ':' + x + ',' + z + (crouch ? 'c' : 's');
  let e = EXPO.get(key);
  if (e) return e;
  e = {};
  const y = heightAt(x, z), eyeH = crouch ? 1.2 * CK : 1.62 * BK, body = crouch ? [0.4 * CK, 0.8 * CK] : [0.5 * BK, BK, 1.35 * BK], head = crouch ? 1.2 * CK : 1.65 * BK;
  for (const L of LANES[site] || []) {
    let b = 0, h = 0, see = false;
    for (const q of L.pts) {
      const ey = [q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]];
      for (const by of body) for (const off of [-0.25, 0, 0.25]) if (!wallBlocked(ey, [x + off, y + by, z + off * 0.7])) b++;
      if (!wallBlocked(ey, [x, y + head, z])) h++;
      if (!see && !wallBlocked([x, y + eyeH, z], [q[0], heightAt(q[0], q[1]) + 1.6 * BK, q[1]])) see = true;
    }
    e[L.name] = { L, cls: b === 0 && h === 0 ? 'H' : b <= 1 ? 'h' : 'B', see };
  }
  if (EXPO.size > 4000) EXPO.clear();
  EXPO.set(key, e);
  return e;
}
const laneBy = (site, name) => (LANES[site] || []).find(l => l.name === name);
// head-height aim point on a lane's edge
// Where an enemy coming through lane L first shows from a spot: walking the lane from its far end in, the first point
// (0.5 m steps) whose head height is in view from the spot's eye; aimed at head height. Cached per spot and lane.
const AIMS = new Map();
function laneAim(L, x, z, crouch) {
  const key = L.name + ':' + x + ',' + z + (crouch ? 'c' : '');
  let a = AIMS.get(key);
  if (a) return a;
  const eye = [x, heightAt(x, z) + (crouch ? 1.2 * CK : 1.62 * BK), z], P = L.pts.slice().reverse();
  for (let i = 0; i + 1 < P.length && !a; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.max(1, Math.ceil(dist2(ax, az, bx, bz) / 0.5));
    for (let k = 0; k <= n && !a; k++) {
      const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n, h = [px, heightAt(px, pz) + 1.62 * BK, pz];
      if (!wallBlocked(eye, h)) a = { x: h[0], y: h[1], z: h[2] };
    }
  }
  if (!a) a = { x: L.edge[0], y: heightAt(L.edge[0], L.edge[1]) + 1.62 * BK, z: L.edge[1] };
  if (AIMS.size > 4000) AIMS.clear();
  AIMS.set(key, a);
  return a;
}
// ctTrueAim: the walk of the Ts into a site by lane (long / short / tunnel / doors): [x, y, z] every ~0.7 m, the far end first
const TWAYS = new Map();
function tWay(site, L) {
  const name = L.way || { tunnel: 'tunnels', doors: 'mid' }[L.name] || L.name, key = site + ':' + name;   // (way: the route of the Ts this lane looks down, on the other maps)
  if (TWAYS.has(key)) return TWAYS.get(key);
  const R = (TACTICS.routes[site] || []).find(r => r.name === name), X = PLANT_ZONES[site], out = [];
  if (R && X) {
    const S = SPAWNS.T[0], via = [[S[0], S[1]], ...R.via, [X.x, X.z]];
    let y = heightAt(S[0], S[1]);
    for (let i = 1; i < via.length; i++) for (const w of findPath(via[i - 1][0], via[i - 1][1], via[i][0], via[i][1], y) || []) {
      const a = out.at(-1) || [S[0], y, S[1]], n = Math.max(1, Math.ceil(dist2(a[0], a[2], w[0], w[1]) / 0.7));
      for (let k = 1; k <= n; k++) { const x = a[0] + (w[0] - a[0]) * k / n, z = a[2] + (w[1] - a[2]) * k / n; y = standHeight(x, z, y + 0.4); out.push([x, y, z]); }
    }
  }
  TWAYS.set(key, out);
  return out;
}
// where a T on that way first comes into view from a spot and stays in view for 2 m (null: never)
const WAIMS = new Map();
function wayAim(site, L, x, z, crouch) {
  const key = site + L.name + ':' + x + ',' + z + (crouch ? 'c' : '');
  let a = WAIMS.get(key);
  if (a !== undefined) return a;
  const eye = [x, heightAt(x, z) + (crouch ? 1.2 * CK : 1.62 * BK), z], W = tWay(site, L);
  let run = 0; a = null;
  for (let i = 0; i < W.length && run < 2; i++) {
    const w = W[i];
    if (dist2(w[0], w[2], x, z) >= 75 || wallBlocked(eye, [w[0], w[1] + 1.62 * BK, w[2]])) { a = null; run = 0; } else if (!a) a = { x: w[0], y: w[1] + 1.62 * BK, z: w[2] }; else run += dist2(w[0], w[2], W[i - 1][0], W[i - 1][2]);
  }
  if (run < 2) a = null;
  if (WAIMS.size > 4000) WAIMS.clear();
  WAIMS.set(key, a);
  return a;
}
// the T entries a CT hold is exposed to (most important first)
function holdLanes(area, h) {
  if (!h || !LANES[area]) return [];
  if (!h.lanes) {
    const e = exposure(area, h.pos[0], h.pos[1], false);
    h.lanes = Object.values(e).filter(x => x.cls !== 'H' && x.L.tIn > 0).sort((a, b) => b.L.tIn - a.L.tIn || (b.cls === 'B') - (a.cls === 'B'));
  }
  return h.lanes;
}
// micro-adjust cells around a hold: within ~2 m on the same level, reachable in a straight line, still seeing the lane
// the holder is assigned (default: the hold's main lane) and not exposed to any lane the hold itself is hidden from
function holdAlts(area, h, lane) {
  const ls = holdLanes(area, h), main = lane || (ls[0] && ls[0].L);
  if (!main) return [];
  const by = h.alts || (h.alts = {});
  if (by[main.name]) return by[main.name];
  const own = new Set(ls.map(x => x.L.name)), y0 = heightAt(h.pos[0], h.pos[1]), out = by[main.name] = [];
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = h.pos[0] + dx, z = h.pos[1] + dz, r = Math.hypot(dx, dz);
    if (r < 0.9 || r > 2.3 || !walkable(x, z) || Math.abs(heightAt(x, z) - y0) > 0.3 || !lineWalkable(h.pos[0], h.pos[1], x, z)) continue;
    const e = exposure(area, x, z, false);
    if (!e[main.name] || !e[main.name].see) continue;
    if (Object.values(e).some(o => o.cls !== 'H' && o.L.tIn > 0 && !own.has(o.L.name))) continue;
    out.push([x, z]);
  }
  return out;
}
// ---------------------------------------------------------------- body silhouette (concealment)
// "Hidden" means the whole visible body, not the centre line the older checks cast to: the rig of body.js, which both the
// hitboxes and the drawn model use (shoulders at +-0.265 with the upper arms outside, hips / knees / feet at +-0.11-0.16, the gun and the
// support hand reaching forward from the right shoulder along the facing: gunMount 0.13 + the barrel, ~0.95 m for a
// rifle). Seen from a viewer the lateral samples sit across the line of sight (the silhouette's width from there).
// 17 rig points + 24 hitbox-box corner points + 2 gun points when the facing is known.
const SIL_H = { s: { head: HEAD_Y.stand, sh: 1.43 * BK, ch: 1.2 * BK, hip: 0.88 * BK, kn: 0.45 * BK, gun: 1.36 * BK }, c: { head: HEAD_Y.crouch, sh: 0.76 * CROUCH_BODY, ch: 0.58 * CROUCH_BODY, hip: 0.31 * CROUCH_BODY, kn: 0.3 * CROUCH_BODY, gun: 0.72 * CROUCH_BODY } };
const SIL_W = [['head', HEAD_R], ['sh', 0.33 * BULK * BK], ['ch', 0.27 * BULK * BK], ['hip', 0.22 * BULK * BK], ['kn', 0.2 * BULK * BK]];
const GUN_REACH = { pistol: 0.7, smg: 0.75, rifle: 0.95, sniper: 1.1, shotgun: 0.9, mg: 1.0, c4: 0.45, grenade: 0.5, melee: 0.55 };
for (const k in GUN_REACH) GUN_REACH[k] *= BK;
const REACH_DEF = GUN_REACH.rifle;
const BOX_C = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const BOX_HALF = hitboxes({ crouch: false, pos: { y: 0 } }).half, BOX_TOP = { s: hitboxes({ crouch: false, pos: { y: 0 } }).top, c: hitboxes({ crouch: true, pos: { y: 0 } }).top };
export function silhouettePts(x, y, z, crouch, ex, ez, face = null, reach = REACH_DEF) {
  const H = SIL_H[crouch ? 'c' : 's'];
  const vx = x - ex, vz = z - ez, L = Math.hypot(vx, vz) || 1, lx = -vz / L, lz = vx / L;
  const pts = [[x, y + H.head, z], [x, y + H.head + (crouch ? HEAD_R * CROUCH_BODY / BODY : HEAD_R), z], [x, y + H.ch, z]];   // (head centre, crown)
  for (const [k, o] of SIL_W) pts.push([x + lx * o, y + H[k], z + lz * o], [x - lx * o, y + H[k], z - lz * o]);
  pts.push([x + lx * 0.15 * BK, y + 0.12 * BK, z + lz * 0.15 * BK], [x - lx * 0.15 * BK, y + 0.12 * BK, z - lz * 0.15 * BK]);   // feet
  // a box around the trunk and legs (half-width BOX_HALF, feet to the shoulder line, whatever the facing): its four
  // vertical edges, exactly on them, at the top, chest, hips and just above the floor; plus the top and hip corners 1 cm
  // outside the box as a margin (a wall can hide one and not the other: both are checked)
  const top = BOX_TOP[crouch ? 'c' : 's'];
  for (const h of [top, H.ch, H.hip, 0.06]) for (const [cx, cz] of BOX_C) pts.push([x + cx * BOX_HALF, y + h, z + cz * BOX_HALF]);
  for (const h of [top + 0.01, H.hip]) for (const [cx, cz] of BOX_C) pts.push([x + cx * (BOX_HALF + 0.01), y + h, z + cz * (BOX_HALF + 0.01)]);
  if (face !== null) {
    const fx = -Math.sin(face), fz = -Math.cos(face);   // forward; right = (-fz, fx)
    pts.push([x + fx * reach - fz * 0.14 * BK, y + H.gun, z + fz * reach + fx * 0.14 * BK], [x + fx * reach * 0.55, y + H.gun - 0.04, z + fz * reach * 0.55]);
  }
  return pts;
}
const reachOf = (W) => !W ? REACH_DEF : W.melee ? GUN_REACH.melee : W.nade ? GUN_REACH.grenade : GUN_REACH[W.type] || REACH_DEF;
// any silhouette sample in view of eye through the map (walls only; smoke is the caller's business)
function silSeen(eye, x, y, z, crouch, face, reach) {
  for (const s of silhouettePts(x, y, z, crouch, eye[0], eye[2], face, reach)) if (!wallBlocked(eye, s)) return true;
  return false;
}
// the first lane of `hide` that sees a part of a body at x, y, z (concealHold), or undefined
function concealSeen(hide, x, y, z, cr, face, reach) {
  return hide.find(L => lanePts(L, true).some(q => silSeen([q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]], x, y, z, cr, face, reach)));
}
export const _concealTest = { concealSeen, confSig: () => confSig() };   // (equality test of the remembered answers: perf/eqtest.mjs)
// a lane's viewpoints for the concealment checks: its points plus the polyline between them every ~1.5 m and the
// walkable cells 0.8 m to either side (people don't walk the centre line); dense = false: the table points only
const DENSE = new Map();
function lanePts(L, dense) {
  if (!dense || !BOT_TUNING.dense) return L.pts;
  let o = DENSE.get(L);
  if (o) return o;
  o = [];
  for (let i = 0; i < L.pts.length; i++) {
    const a = L.pts[i], b = L.pts[i + 1] || a, d = dist2(a[0], a[1], b[0], b[1]), n = Math.max(1, Math.ceil(d / 1.5)), ux = d ? (b[0] - a[0]) / d : 0, uz = d ? (b[1] - a[1]) / d : 0;
    for (let k = 0; k < (i + 1 < L.pts.length ? n : 1); k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
      o.push([x, z]);
      if (d) for (const sd of [-0.8, 0.8]) { const lx = x - uz * sd, lz = z + ux * sd; if (walkable(lx, lz)) o.push([lx, lz]); }
    }
  }
  DENSE.set(L, o);
  return o;
}
// is a body at x,z (facing `face`, null = gun ignored) fully hidden from every viewpoint of lane L? cached
const LHID = new Map();
const faceQ = (face) => face === null ? 'n' : Math.round(wrapAngle(face) / (Math.PI / 16));
// the tuning the concealment results depend on (part of every cache key: same-process A/B runs never share results)
const confSig = () => (BOT_TUNING.conceal ? 'c' : '') + (BOT_TUNING.fair ? 'f' : '') + (BOT_TUNING.dense ? 'd' : '');
function laneHid(L, x, z, crouch, face = null, dense = false) {
  const fq = faceQ(face), key = L.name + ':' + x + ',' + z + (crouch ? 'c' : 's') + fq + (dense && BOT_TUNING.dense ? 'd' : '');   // (exact coordinates: the answer is for this very point)
  let v = LHID.get(key);
  if (v !== undefined) return v;
  const y = heightAt(x, z), fa = face === null ? null : fq * Math.PI / 16;
  v = !lanePts(L, dense).some(q => silSeen([q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]], x, y, z, crouch, fa, REACH_DEF));
  if (LHID.size > 20000) LHID.clear();
  LHID.set(key, v);
  return v;
}
// a watched lane is held "fair" from x,z when no viewpoint of it sees a part of the body (a shoulder, the muzzle round
// the corner) without the holder's eye seeing that viewpoint's head: exposed on purpose, never leaking one-sidedly
const LFAIR = new Map();
function laneFair(L, x, z, crouch, face) {
  const fq = faceQ(face), key = L.name + ':' + x + ',' + z + (crouch ? 'c' : 's') + fq + (BOT_TUNING.dense ? 'd' : '');
  let v = LFAIR.get(key);
  if (v !== undefined) return v;
  const y = heightAt(x, z), fa = face === null ? null : fq * Math.PI / 16, eye = [x, y + eyeHeight(crouch), z];
  v = !lanePts(L, true).some(q => { const e = [q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]]; return wallBlocked(eye, e) && silSeen(e, x, y, z, crouch, fa, REACH_DEF); });
  if (LFAIR.size > 20000) LFAIR.clear();
  LFAIR.set(key, v);
  return v;
}
// does an eye at x,z see lane L at all (any lane point at head height)
const laneSeen = (L, x, z, crouch) => { const e = [x, heightAt(x, z) + eyeHeight(crouch), z]; return L.pts.some(q => !wallBlocked(e, [q[0], heightAt(q[0], q[1]) + 1.6 * BK, q[1]])); };
// Where to stand at a hold spot so the whole body (and the gun pointed at `face(x,z)`) is hidden from the lanes in
// `hide`: the spot itself or the nearest sub-cell offset within 0.8 m (same level, the body radius clear of walls,
// reachable in a straight line) for which `keep(x,z)` still holds (it still sees what it is there to watch). Cached per
// spot / lane set. -> { pos, ok } (ok false: nothing nearby hides it; pos is then the original spot)
const CONCEAL = new Map();
const JIT0 = [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]];   // the point and 0.15 m off it
const OFFS = (() => { const o = []; for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const r = Math.hypot(dx, dz) * 0.2; if (r <= 0.81) o.push([dx * 0.2, dz * 0.2, r]); } return o.sort((a, b) => a[2] - b[2]); })();
// (a generator: yields after each candidate, so the warm-up can spread the work over frames; conceal() runs it through)
function conceal(...a) { const g = concealGen(...a); let s; while (!(s = g.next()).done); return s.value; }
function* concealGen(site, pos, crouch, hide, keep, face, tag = '', fair = []) {
  if (!BOT_TUNING.fair) fair = [];
  const key = site + ':' + pos[0] + ',' + pos[1] + (crouch ? 'c' : 's') + ':' + hide.map(L => L.name).join('+') + ':' + fair.map(L => L.name).join('+') + ':' + tag + ':' + confSig();
  let r = CONCEAL.get(key);
  if (r) return r;
  r = { pos, ok: !hide.length && !fair.length };
  if (!r.ok) {
    const y0 = heightAt(pos[0], pos[1]);
    // hidden from `hide` with a margin (still hidden 0.15 m off the point, where a body really stops) and fair on `fair`;
    // failing that hidden with the margin; failing that hidden on the point (the runtime check covers the rest)
    for (const [strict, jit] of fair.length ? [[true, true], [false, true], [false, false]] : [[false, true], [false, false]]) {
      if (!strict && !hide.length) break;
      for (const [dx, dz] of OFFS) {
        const x = pos[0] + dx, z = pos[1] + dz;
        if (dx || dz) {
          if (!walkable(x, z) || Math.abs(heightAt(x, z) - y0) > 0.3 || blockedAt(x, z, y0, 0.3) || !lineWalkable(pos[0], pos[1], x, z)) continue;
        }
        const f = face ? face(x, z) : null;
        // (one lane check per step: each is a few hundred raycasts)
        let ok = true;
        for (const L of hide) {
          for (const [jx, jz] of jit ? JIT0 : [[0, 0]]) { ok = laneHid(L, x + jx, z + jz, crouch, f, true); yield; if (!ok) break; }
          if (!ok) break;
        }
        if (ok && keep) ok = keep(x, z);
        if (ok && strict) for (const L of fair) { ok = laneFair(L, x, z, crouch, f); yield; if (!ok) break; }
        if (ok) { r = { pos: dx || dz ? [x, z] : pos, ok: true, moved: !!(dx || dz), fair: strict, margin: jit }; break; }
        yield;
      }
      if (r.ok) break;
    }
  }
  if (CONCEAL.size > 4000) CONCEAL.clear();
  CONCEAL.set(key, r);
  return r;
}
const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
// Plant cells per site (lazy, once): every walkable cell of the bombsite with the CT retake lanes (ctIn > 0) it is fully
// hidden from when crouched over the C4 -> [{ x, z, hid: Set(lane names), expo: sum of ctIn of the lanes that see a part }]
const PLANTC = {};
function* plantCellsGen(site) {
  const lanes = (LANES[site] || []).filter(L => L.ctIn > 0), out = [];
  for (const { x, y, z } of PLANT_SPOTS[site]) {
    if (blockedAt(x, z, y, 0.3)) continue;
    const hid = new Set();
    let expo = 0;
    for (const L of lanes) { if (laneHid(L, x, z, true, null)) hid.add(L.name); else expo += L.ctIn; }
    out.push({ x, y, z, hid, expo });
    yield;
  }
  PLANTC[site] = out;
}
// Concealment searches (plant cells, post-plant spots, CT holds) are pure functions of the map, cached for the process,
// and too slow to run inside one tick. A bot asks for one with request(): the answer is usable `delay` s of sim time
// after this Sim first asked for it (null before: the caller falls back to the plain spot), whatever the cache holds -
// a warm cache from an earlier Sim never changes a decision. Meanwhile pumpBots() works through the pending searches a
// small time budget per tick (only how soon the work is done depends on the machine, never what is decided); one still
// unfinished when it falls due is finished on the spot.
const RES = new Map(), PEND = new Map(), ASK = new WeakMap();
const READY = 2;
const doneVal = (v) => v === undefined ? true : v;
function request(sim, key, mk, delay = READY) {
  if (!RES.has(key) && !PEND.has(key)) PEND.set(key, mk());
  let A = ASK.get(sim);
  if (!A) ASK.set(sim, A = new Map());
  let due = A.get(key);
  if (due === undefined) A.set(key, due = sim.time + delay);
  if (sim.time < due) return null;
  if (!RES.has(key)) {
    const g = PEND.get(key); PEND.delete(key);
    let q; while (!(q = g.next()).done);
    RES.set(key, doneVal(q.value)); stat('conceal_sync');
  }
  return RES.get(key);
}
function pumpBots(ms) {
  const t0 = performance.now();
  for (const [key, g] of PEND) for (;;) {
    if (performance.now() - t0 > ms) return;
    const q = g.next();
    if (q.done) { PEND.delete(key); RES.set(key, doneVal(q.value)); break; }
  }
}
function plantCells(sim, site) {
  return request(sim, 'plant:' + site, () => plantCellsGen(site)) ? PLANTC[site] : null;
}
// Where exactly a post-plant (or plant-cover) spot s of a site is taken: the whole body hidden from the lanes the spot does
// not watch, gun pointed at the first watched lane's edge (or at the middle of the site), still seeing what the table spot
// sees (its watched lanes, the middle of the site), and "fair" on the watched lanes where possible (nothing showing to a
// lane point the eye doesn't see). All unwatched lanes if possible, else the ones the spot was meant to hide from.
// Independent of where the bomb is (computed once per spot). -> { pos, hide: [lanes kept hidden], hid: Set(names) }
// run 3 (ppDiverse): the plant location class of a bomb (TACTICS.postPlantLoc: anchor points per site) -> 'default' | 'box' | 'goose' | 'car'
function ppLoc(bomb) {
  const L = (TACTICS.postPlantLoc || {})[bomb.site];
  if (!L) return null;
  let best = null, bd = Infinity;
  for (const k in L) { const d = dist2(bomb.x, bomb.z, L[k][0], L[k][1]); if (d < bd) { bd = d; best = k; } }
  return best;
}
// Where the retaking CTs show for a T on a post-plant spot (sk.post, Normal and up): the CT ways into the site (each lane from its far end over its edge to the middle of the site, Long from its corner),
// and per way the first point whose head is in view from the spot's eye. -> { pos, list: [{ name, w, pt, yaw }], back: [{ name, w, yaw }] } (back = the ways that pass within 9 m of the spot)
const CTWAYS = {};
function ctWays(site) {
  if (CTWAYS[site]) return CTWAYS[site];
  const S = SITES[site], mid = center(S);
  return (CTWAYS[site] = (LANES[site] || []).map(L => {
    let via = L.pts.slice().reverse();
    if (site === 'A' && L.name === 'long') via = (findPath(...TACTICS.ctPlan.long.holds[0].pos, ...via[0]) || []).concat(via);
    const pts = [], iE = via.length - 1; let e = 0;
    via = via.concat(findPath(...L.edge, ...mid) || []);
    for (let i = 1; i < via.length; i++) {
      if (i === iE + 1) e = pts.length;
      const [ax, az] = via[i - 1], [bx, bz] = via[i], n = Math.max(1, Math.ceil(dist2(ax, az, bx, bz)));
      for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; pts.push([x, heightAt(x, z) + 1.45 * BK, z]); }
    }
    return { name: L.name, w: L.ctIn, pts, e: e || pts.length };
  }));
}
function* ppAimsGen(s, site) {
  const pos = s.hc ? s.pos : (yield* ppConcealGen(s, site)).pos, eye = [pos[0], heightAt(pos[0], pos[1]) + eyeHeight(!!s.crouch), pos[1]], list = [], back = [];
  for (const W of ctWays(site)) {
    let run = 0, pt = null, near = null, nd = 9, seen = 0, all = 0;
    if (BOT_TUNING.ppView) for (let i = 0; i < W.e; i += 3) { all++; if (!wallBlocked(eye, W.pts[i])) seen++; }   // (the part outside the site: where a CT is seen before he is in it)
    for (const q of W.pts) {
      const d = dist2(q[0], q[2], pos[0], pos[1]);
      if (d < nd) { nd = d; near = q; }
      if (pt || d < 3) continue;
      if (wallBlocked(eye, q)) run = 0; else if (++run === 2) pt = [q[0], q[2]];   // (two metres in a row: not a sliver between two walls)
    }
    yield;
    // (only a head over a wall close by, not the way itself: a last choice, or he stands with his face to that wall)
    const rim = BOT_TUNING.ppRim && pt && dist2(pt[0], pt[1], pos[0], pos[1]) < 5 * MK && heightAt(pt[0], pt[1]) > heightAt(pos[0], pos[1]) + 0.8;
    if (pt) list.push({ name: W.name, w: W.w * (rim ? 0.2 : 1), pt, view: all ? Math.min(1, seen / Math.min(all, 5)) : 0, yaw: yawTo(pos[0], pos[1], pt[0], pt[1]) });
    if (near) back.push({ name: W.name, w: W.w, yaw: yawTo(pos[0], pos[1], near[0], near[2]) });
  }
  return { pos, list, back };
}
// the points round a post-plant spot (straight walk, 2-8 m) that see more of a CT way in, outside the site, than the spot does; best first. -> [{ pos, y, pt, name }]
function* ppProbeGen(s, site) {
  const P = s.hc ? s.pos : (yield* ppConcealGen(s, site)).pos, y0 = heightAt(P[0], P[1]), out = [], ways = ctWays(site).map(W => { const l = []; for (let i = 0; i < W.e; i += 3) l.push(W.pts[i]); return { name: W.name, w: W.w, l }; });
  const see = (x, y, z, W, h) => { let n = 0, pt = null; const eye = [x, y + h, z]; for (const q of W.l) if (dist2(q[0], q[2], x, z) > 5 && !wallBlocked(eye, q)) { n++; pt = q; } return [n, pt]; };   // (pt: the visible point nearest to the site)
  const own = ways.map(W => see(P[0], y0, P[1], W, eyeHeight(!!s.crouch))[0]);
  for (const r of s.crouch ? [0, 2, 3.5, 5.5, 8] : [2, 3.5, 5.5, 8]) for (let i = 0; i < (r ? 12 : 1); i++) {   // (0: he stands up)
    yield;
    const a = i * Math.PI / 6 + r, x = P[0] + Math.cos(a) * r, z = P[1] + Math.sin(a) * r;
    if (!walkable(x, z) || Math.abs(heightAt(x, z) - y0) > 1.5 || (r && !lineWalkable(P[0], P[1], x, z))) continue;
    const y = heightAt(x, z);
    let best = null, bs = 0;
    ways.forEach((W, k) => { const [n, pt] = see(x, y, z, W, eyeHeight(false)), g = Math.min(n, 6) - Math.min(own[k], 6); if (g >= 1 && n >= 2 && g * W.w > bs) { bs = g * W.w; best = { pos: [x, z], y, pt: [pt[0], pt[2]], name: W.name }; } });
    if (best) { best.sc = bs - r * 0.06; out.push(best); }
  }
  return out.sort((a, b) => b.sc - a.sc).slice(0, 6);
}
const aimKey = (s, site) => 'aim:' + ppKey(s, site);
const ppKey = (s, site) => 'pp:' + site + ':' + s.name + ':' + s.pos[0] + ',' + s.pos[1] + ':' + (s.crouch ? 1 : 0) + ':' + confSig();
function ppConcealOf(sim, s, site) {
  const r = request(sim, ppKey(s, site), () => ppConcealGen(s, site));
  if (r) return r;
  // (still being worked out: the table spot as it is, hidden from what the old centre-line check says)
  const e = exposure(site, s.pos[0], s.pos[1], !!s.crouch);
  return { pos: s.pos, hide: [], hid: new Set((LANES[site] || []).filter(L => !s.watch.includes(L.name) && e[L.name] && e[L.name].cls === 'H').map(L => L.name)), pending: true };
}
function* ppConcealGen(s, site) {
  const key = confSig();
  if (s._cc && s._cc.key === key) return s._cc.r;
  const lanes = LANES[site] || [], watched = s.watch.map(w => laneBy(site, w)).filter(Boolean), cr = !!s.crouch;
  const S = SITES[site], mid = center(S), my = heightAt(mid[0], mid[1]) + 0.5, main = watched[0];
  const face = (x, z) => { const a = main ? laneAim(main, x, z, cr) : { x: mid[0], z: mid[1] }; return yawTo(x, z, a.x, a.z); };
  const eyeY = eyeHeight(cr), mv = (x, z) => !wallBlocked([x, heightAt(x, z) + eyeY, z], [mid[0], my, mid[1]]);
  const mv0 = mv(s.pos[0], s.pos[1]), see0 = watched.filter(L => laneSeen(L, s.pos[0], s.pos[1], cr));
  const keep = (x, z) => (!mv0 || mv(x, z)) && see0.every(L => laneSeen(L, x, z, cr));
  const all = lanes.filter(L => !s.watch.includes(L.name)), e = exposure(site, s.pos[0], s.pos[1], cr);
  let r;
  if (!BOT_TUNING.conceal) r = { pos: s.pos, hide: [], hid: new Set(all.filter(L => e[L.name] && e[L.name].cls === 'H').map(L => L.name)) };   // (the old centre-line check)
  else {
    let hide = all, C = yield* concealGen(site, s.pos, cr, all, keep, face, 'pp', watched);
    if (!C.ok) { hide = all.filter(L => e[L.name] && e[L.name].cls === 'H'); C = yield* concealGen(site, s.pos, cr, hide, keep, face, 'pp', watched); }
    if (!C.ok) hide = [];
    r = { pos: C.ok ? C.pos : s.pos, hide, hid: new Set(hide.map(L => L.name)) };
  }
  s._cc = { key, r };
  return r;
}
// A CT hold at pos (area) watching `lanes` (main first): hidden from the area's other T entries, fair on its own lanes,
// gun on the main lane's first-show point. -> conceal() result
const ctKey = (area, pos, lanes) => 'ct:' + area + ':' + pos[0] + ',' + pos[1] + ':' + lanes.map(L => L.name).join('+') + ':' + confSig();
function ctConceal(sim, area, pos, lanes) {
  return request(sim, ctKey(area, pos, lanes), () => ctConcealGen(area, pos, lanes)) || { ok: false, pos, hideL: [] };
}
function* ctConcealGen(area, pos, lanes) {
  const main = lanes[0], hideL = LANES[area].filter(L => L.tIn > 0 && !lanes.includes(L));
  const C = yield* concealGen(area, pos, false, hideL, (x, z) => laneSeen(main, x, z, false), (x, z) => { const a = laneAim(main, x, z, false); return yawTo(x, z, a.x, a.z); }, 'ct' + main.name, lanes);
  C.hideL = hideL;
  return C;
}
// What every match will ask for (plant cells, post-plant spots, CT holds with each own lane as the main one): asked for
// by each Sim at its first tick, due WARM_DUE s later (before the first round goes live), computed meanwhile by pumpBots
// (more steps per tick while frozen, when nothing else runs).
const WARM_DUE = 6;
let WARM_KEYS = null, WARM_SIG = null;
function warmKeys() {
  if (WARM_KEYS && WARM_SIG === confSig()) return WARM_KEYS;
  WARM_SIG = confSig();
  const out = [];
  for (const site of ['A', 'B']) if (LANES[site]) out.push(['plant:' + site, () => plantCellsGen(site)]);
  for (const site in TACTICS.postPlantT || {}) if (LANES[site]) for (const sp of TACTICS.postPlantT[site].concat((TACTICS.postPlantEasy || {})[site] || [])) out.push([ppKey(sp, site), () => ppConcealGen(sp, site)], [aimKey(sp, site), () => ppAimsGen(sp, site)]);
  if (BOT_TUNING.tPlantHide || BOT_TUNING.ctSiteHide) for (const site of ['A', 'B']) if (LANES[site] && HIDE_REG[site]) out.push(['hide:' + site, () => hideCellsGen(site)]);   // (batch D: the closed-cell tables)
  for (const area in HOLDS) {
    if (!LANES[area]) continue;
    for (const h of HOLDS[area]) {
      const own = holdLanes(area, h).map(x => x.L);
      for (const main of own) { const lanes = [main].concat(own.filter(l => l !== main)); out.push([ctKey(area, h.pos, lanes), () => ctConcealGen(area, h.pos, lanes)]); }
    }
  }
  return (WARM_KEYS = out);
}
const WARMED = new WeakSet();
// (round1_fix, nookWarm) the smart-save tables are pure functions of the map (no randomness), built lazily at the first save: 52-56 ms cold + 11 ms for the spawn fields = a visible one-off stutter 33 s into
// a live round. Built here instead, one piece per tick while the round is still frozen (the first ticks of a Sim), the same values as before.
const NOOK_WARM = new WeakMap();
function warmNooks(sim) {
  if (!BOT_TUNING.nookWarm || !BOT_TUNING.saveSmart || sim.phase === 'live') return;
  const k = NOOK_WARM.get(sim) || 0;
  if (k >= (BOT_TUNING.fireBack ? 6 : 4)) return;
  NOOK_WARM.set(sim, k + 1);
  if (k === 0) spawnDist('T'); else if (k === 1) spawnDist('CT'); else if (k === 2) saveNooks(); else if (k === 3) coarse(); else siteDist(k === 4 ? 'A' : 'B');
}
function warmBots(sim, frozen) {
  warmNooks(sim);
  if (!BOT_TUNING.conceal) return;
  if (!WARMED.has(sim)) { WARMED.add(sim); for (const [k, mk] of warmKeys()) request(sim, k, mk, WARM_DUE); }
  if (PEND.size) pumpBots(frozen ? 4 : 1);
}
// What the Ts have been doing over the last rounds (contacts, deaths, plants per area, decayed): CT stacks and utility lean
// towards it, with plenty of randomness so it is not exploitable
const MEMS = new WeakMap();
export function memOf(sim) {
  let m = MEMS.get(sim);
  if (!m) { m = { hist: { A: 0, B: 0, mid: 0 }, cur: { A: 0, B: 0, mid: 0 }, styles: {}, round: 0, t: null }; MEMS.set(sim, m); }
  return m;
}
function memAdd(sim, zone, w) {
  if (!zone) return;
  const c = memOf(sim).cur;
  for (const a of ['A', 'B', 'mid']) c[a] += w * (zone.w[a] || 0);
}
// ---------------------------------------------------------------- team brain
// One per sim and team: pools what the team's bots see and hear, assigns CT roles, decides rotations,
// retakes, economy and the T plan for the round.
const BRAINS = new WeakMap();
export function teamBrain(sim, team) {
  let m = BRAINS.get(sim);
  if (!m) { m = {}; BRAINS.set(sim, m); }
  return m[team] || (m[team] = new TeamBrain(sim, team));
}

// Intel from a human teammate (bots report their own): being shot, hearing nearby gunfire. Feeds the
// same team picture the bots use, so CT rotations also react to fights the player is in.
// nadeNoPos: damage (the sim's kind) or a kill (the weapon) by an HE or a fire
const nadeOnly = (k) => BOT_TUNING.nadeNoPos && (k === 'he' || k === 'fire' || (!!WEAPONS[k] && !!WEAPONS[k].nade));
export function teamIntel(sim, p, kind, src, w, damageKind) {
  if (p.brain || !BOT_TUNING.humanIntel) return;
  const tb = teamBrain(sim, p.team), far = nadeOnly(damageKind) && adv(tb.skill());
  if (!far) tb.report(kind, src.pos.x, src.pos.z, src.id, w, 0, 0, src.pos.y);
  if (kind === 'hit' && p.team === 'CT' && sim.phase === 'live') { if (!far) tb.mateEngaged(p, src); if (p.hp > 0) tb.supportEvent(p, src, 'att', damageKind); }   // the nearest bots swing to trade for the player
}

// Called by the sim on every kill: the victim's team learns where the killer is, nearby teammates
// go for the trade, and the team remembers where it is losing players (T plan switches).
// buySmart: the public record of a round (kill feed): who of a team died, and the gun each of its players was last seen killing with. Read by the other team's foeBuy at the next buy
const FEED = new WeakMap();
function feedOf(sim, team) {
  let F = FEED.get(sim);
  if (!F) { F = {}; FEED.set(sim, F); }
  const R = F[team] || (F[team] = { round: 0, dead: new Set(), guns: new Map() });
  return R;
}
function noteKill(sim, v, a, weapon) {
  for (const q of [v, a]) if (q) { const R = feedOf(sim, q.team); if (R.round !== sim.roundNum) { R.round = sim.roundNum; R.dead = new Set(); R.guns = new Map(); } }
  feedOf(sim, v.team).dead.add(v.id);
  if (a && a !== v && WEAPONS[weapon] && WEAPONS[weapon].slot === 1) feedOf(sim, a.team).guns.set(a.id, weapon);
}
// coop (T): our flash has just left the hand and will pop at `end`: up to three mates run now to just short of where they see the known enemy nearest to the pop, and step out as it pops
function flashPush(sim, by, end) {
  if (sim.phase !== 'live' || sim.dm() || sim.bomb || by.team !== 'T') return;
  const tb = teamBrain(sim, by.team);
  if (!coopOn(tb.skill(), 'flash')) return;
  const t = sim.time, fuse = WEAPONS.flashbang.fuse, pop = t + fuse;
  let best = null, bd = 28;
  for (const [id, c] of tb.known) {
    const v = sim.players.get(id);
    if (!v || !v.alive || t - c.t > 5) continue;
    const h = [c.x, standHeight(c.x, c.z, c.y) + 1.45 * BK, c.z], d = Math.hypot(end[0] - h[0], end[1] - h[1], end[2] - h[2]);
    if (d >= bd || wallBlocked(end, h)) continue;
    bd = d; best = { c, h, id };
  }
  if (!best) return;
  const { c, h, id } = best, cand = [];
  for (const q of tb.members()) {
    const b = q.brain, r = tb.roles.get(q.id), d = dist2(q.pos.x, q.pos.z, c.x, c.z);
    if (!b || d > 34 * MK || q.hp <= 40 || q.c4 || q.planting || q.defusing || q.reloadEnd || b.saving || b.blind() || b.throwing || (b.enemy && b.visible) || (r && (r.lurk || r.bait))) continue;
    cand.push([d, q]);
  }
  cand.sort((x, y) => x[0] - y[0]);
  const reach = (fuse + 1.3) * 5 * MOVE;
  let n = 0;
  for (const [, q] of cand.slice(0, 4)) {
    if (n >= 3) break;
    const path = findPath(q.pos.x, q.pos.z, c.x, c.z, q.pos.y);
    if (!path) continue;
    let len = 0, a = [q.pos.x, q.pos.z], pt = null;
    const back = [[a[0], a[1], 0]];
    for (const w of path) {
      const L = dist2(a[0], a[1], w[0], w[1]), k = Math.max(1, Math.ceil(L));
      for (let i = 1; i <= k && !pt; i++) {
        const x = a[0] + (w[0] - a[0]) * i / k, z = a[1] + (w[1] - a[1]) * i / k, l = len + L * i / k;
        if (l > reach) break;
        if (!wallBlocked([x, standHeight(x, z, q.pos.y) + 1.62 * BK, z], h)) pt = [x, z, l]; else back.push([x, z, l]);
      }
      len += L; a = w;
      if (pt || len > reach) break;
    }
    if (!pt) continue;
    const hold = back.filter(b => b[2] <= pt[2] - 1.2).at(-1) || back[0];
    q.brain.swing = { pt: [pt[0], pt[1]], hold: [hold[0], hold[1]], pop, look: [c.x, c.z], until: pop + 2.6, id, human: false, blind: true };
    q.brain.popPeek = null; n++; bump('coop.releasePush');   // (swingAt stays as it is: the push must not block a trade)
  }
}
// coop: an enemy of `by` was just blinded for dur s: the two nearest mates (the thrower too, once the grenade is away) step to where they see him and shoot. Only an enemy the team knows about.
export function botFlashHook(sim, v, by, dur) {
  if (sim.phase !== 'live' || sim.dm() || dur < 1.2 || !by || by.team === v.team) return;
  const tb = teamBrain(sim, by.team), t = sim.time, c = coopOn(tb.skill(), 'flash') ? tb.known.get(v.id) : null;
  if (!c || t - c.t > 5) return;
  const cand = [];
  for (const q of tb.members()) {
    const b = q.brain, r = tb.roles.get(q.id), d = dist2(q.pos.x, q.pos.z, c.x, c.z);
    if (!b || d > 24 * MK || q.hp <= 40 || q.c4 || q.planting || q.defusing || q.reloadEnd || b.saving || b.blind() || b.throwing || (b.enemy && b.visible) || (b.swing && b.swing.blind) || (r && (r.lurk || r.bait))) continue;
    if (sim.bomb) continue;   // (post-plant and retake have their own flash plays)
    cand.push([d, q]);
  }
  cand.sort((x, y) => x[0] - y[0]);
  for (const [, q] of cand.slice(0, 2)) {
    const path = findPath(q.pos.x, q.pos.z, c.x, c.z, q.pos.y);
    if (!path) continue;
    // the first point of the way there that sees him; too far to be there while he is blind: no
    let len = 0, a = [q.pos.x, q.pos.z], pt = null;
    const K = [c.x, standHeight(c.x, c.z, c.y) + 1.45 * BK, c.z], reach = (dur - 0.5) * 5 * MOVE;
    for (const w of path) {
      const L = dist2(a[0], a[1], w[0], w[1]), n = Math.max(1, Math.ceil(L));
      for (let i = 1; i <= n && !pt; i++) { const x = a[0] + (w[0] - a[0]) * i / n, z = a[1] + (w[1] - a[1]) * i / n; if (len + L * i / n > reach) break; if (!wallBlocked([x, standHeight(x, z, q.pos.y) + 1.62 * BK, z], K)) pt = [x, z]; }
      len += L; a = w;
      if (pt || len > reach) break;
    }
    if (!pt) continue;
    q.brain.swing = { pt, look: [c.x, c.z], until: t + Math.min(dur, 3), id: v.id, human: false, blind: true };
    q.brain.swingAt = t; q.brain.popPeek = null; bump('coop.flashPush');
  }
}
export function botKillHook(sim, v, a, weapon, hs) {
  if (sim.phase !== 'live') return;
  noteKill(sim, v, a, weapon);
  if (weapon === 'deagle' && a && a !== v && a.team !== v.team && a.brain && BOT_STATS.beh && a.brain.dgEq('deagle')) {   // (counters: kills with a Deagle as the primary, head priority on or off)
    bump('deagle.eq.kills'); if (hs) bump('deagle.eq.hsKills');
    if (a.brain.sk.dgGate && BOT_TUNING.deagleHead) { bump('deagle.pri.kills'); if (hs) bump('deagle.pri.hsKills'); }
  }
  const tb = teamBrain(sim, v.team);
  tb.tick();
  const enemyKill = a && a !== v && a.team !== v.team;
  if (v.brain && v.brain.saving) { v.brain.savedDead = true; if (enemyKill) bump('save.found.killed.' + (v.brain.saveKind || 'none')); }   // (a bot that was saving died: found and killed)
  if (enemyKill && a.brain && a.brain.saving && a.brain.sh) bump('save.ambushKill');   // (a saving bot killed an enemy: the ambush / the fight it was found in)
  tb.deaths.push({ x: v.pos.x, z: v.pos.z, t: sim.time, by: enemyKill ? a.id : 0 });
  if (v.team === 'CT' && enemyKill) {
    const zn = zoneOf(v.pos.x, v.pos.z);
    memAdd(sim, zn, 2);
    if (zn && BOT_TUNING.commit && tb.tac() >= 1) for (const a of ['A', 'B']) if ((zn.w[a] || 0) >= 0.8) tb.call(a, 1.6, 1);   // a dead teammate is a loud ping for that site
  }
  if (enemyKill && tb.lng && v.team === 'CT') { const lr = tb.roles.get(v.id); if (lr && lr.block && lr.block.long && !lr.block.done) tb.longDied(v, a); }   // (ctLong: a Long holder died: traded or not, judged 4.5 s later)
  if (enemyKill && BOT_TUNING.ctLongDoors && BOT_STATS.beh) {   // (ctLongDoors counters: a kill in the Long Doors room while a holder is still at the doors tier: for = a T died, against = a CT died)
    const ctb = v.team === 'CT' ? tb : teamBrain(sim, 'CT'), DR = TACTICS.ctPlan.long.doorsRoom;
    if (ctb.lng && inR(DR, v.pos.x, v.pos.z) && ctb.members().some(q => { const r = ctb.roles.get(q.id); return r && r.block && r.block.long && r.block.door && !r.block.done; })) bump('long.doors.kills.' + (v.team === 'T' ? 'for' : 'against'));
  }
  if (enemyKill && v.team === 'CT') {   // (batch B counters + supportRotate: a CT mate was killed by a T)
    tb.supportEvent(v, a, 'kill');
    const lr = tb.roles.get(v.id); if (lr && lr.flank && lr.flank.lurk) bump('ctLurk.died' + (lr.flank.arrived ? '.arrived' : '.enroute'));
  }
  if (enemyKill && a.team === 'CT' && a.brain) { const lk = teamBrain(sim, 'CT').roles.get(a.id); if (lk && lk.flank && lk.flank.lurk) bump('ctLurk.kill'); }
  if (enemyKill) {
    BOT_STATS.allyDeaths = (BOT_STATS.allyDeaths || 0) + 1;
    tb.lastKiller = { id: a.id, t: sim.time };
    if (v.brain && v.brain.ally && sim.time < v.brain.ally.until && !tb.members(false).some(q => q !== v && dist2(q.pos.x, q.pos.z, v.pos.x, v.pos.z) < 10)) BOT_STATS.allySolo = (BOT_STATS.allySolo || 0) + 1;   // supporter died running in alone
  }
  if (a && a !== v && a.team !== v.team) {   // did we just kill the player who killed one of ours? (a trade)
    const ob = teamBrain(sim, a.team);
    if (ob.lng && ob.lng.dead && !ob.lng.dead.traded && ob.lng.dead.by === v.id && sim.time - ob.lng.dead.t < 5) ob.lng.dead.traded = true;   // (ctLong: the Long holder's killer went down: a trade)
    if (ob.lastKiller && ob.lastKiller.id === v.id && sim.time - ob.lastKiller.t < 5) { BOT_STATS.tradeKills = (BOT_STATS.tradeKills || 0) + 1; ob.lastKiller = null; }
  }
  if (BOT_STATS.beh) {   // run 3 counters: a kill in the Mid zones of a pistol round / a CT roamer that died (alone = no group mate within 15 m)
    const zk = zoneOf(v.pos.x, v.pos.z);
    if (sim.pistolRound() && zk && TACTICS.pistolMid.zones.includes(zk.name)) bump('pistolMid.kills.' + v.team);
    const rl = v.team === 'CT' && tb.roam && !tb.roam.ended ? tb.roles.get(v.id) : null;
    if (rl && rl.roam) { bump('ctRoam.died'); if (!tb.members().some(q => q !== v && dist2(q.pos.x, q.pos.z, v.pos.x, v.pos.z) < 15)) bump('ctRoam.diedAlone'); }
  }
  if (!enemyKill) return;
  { const sj = (b) => b && b.sweep && b.sweep.round === sim.liveStart && b.sweep.job0;   // (siteSweep counters: kills / deaths of the bots on a sweep job this round)
    const ka = sj(a.brain), kv = sj(v.brain);
    if (ka) bump('sweep.kill.' + ka); if (kv) bump('sweep.death.' + kv); }
  const far = nadeOnly(weapon) && adv(tb.skill());   // (nobody knows where it was thrown from, nor the thrower whom it hit where)
  if (!far && BOT_TUNING.offAngle && a.brain && a.brain.sk.tac >= 1 && (a.brain.holding || (a.team === 'T' && sim.bomb)) && !a.brain.urgent() && WEAPONS[weapon] && !WEAPONS[weapon].melee) {
    // a holder that just got a kill: the trade is coming at this exact spot, so off the angle for a moment and take the swing from somewhere else
    const B = a.brain;
    B.offAngle = { until: sim.time + rnd(1.3, 2.4), x: v.pos.x, z: v.pos.z };
    B.retreat = null; bump('duel.offAngle');
  }
  { const h = tb.hunt, ab = teamBrain(sim, a.team); if (h && h.pairs.some(P => P.ids.includes(v.id))) { tb.huntLost++; bump('hunt.died'); } if (ab.hunt && ab.hunt.pairs.some(P => P.ids.includes(a.id))) { ab.huntLost = 0; bump('hunt.kill'); } }   // (huntSave)
  if (!far) { tb.deathCall(v, a, weapon); tb.report('hit', a.pos.x, a.pos.z, a.id, 1, a.vel.x, a.vel.z, a.pos.y); }
  if (!far && v.team === 'T' && BOT_TUNING.tPlantMemory && tb.tac() >= 1) tb.thrNote('hit', a.pos.x, a.pos.z, a.id, a.vel.x, a.vel.z, a.pos.y, [v.pos.x, v.pos.z]);   // (batch D: the place the mate fell and the killer's heading stay news for thrLife s)
  if (v.team === 'T' && sim.bomb && a.team !== v.team) { const tb = teamBrain(sim, 'T'); tb.ppKiller = { id: a.id, t: sim.time }; if (!tb.ppSw || tb.ppSw.id === a.id) { tb.ppSw = null; tb.ppSwNext = 0; } }   // (a new pair at once)
  if (!far) for (const q of sim.players.values()) if (q.alive && q.brain && q.team === v.team) q.brain.mateDied(v, a);
  if (a.brain) { a.brain.nextPickEval = 0; if (sim.bomb) a.brain.ppKill = sim.time; }   // (a post-plant kill: the spot is known now)
  if (a.brain && a.brain.ppk) stat('ppk_kill');
  if (a.brain && a.brain.tpHold) bump('tunnelPick.kill');
  if (v.brain && v.brain.ppk) stat('ppk_died');
}

class TeamBrain {
  constructor(sim, team) { this.sim = sim; this.team = team; this.reset(); }
  reset() {
    if (this.team === 'T') this.tRoundEnd();
    this.round = this.sim.roundNum; this.live = null;
    if (this.team === 'T' && (this.round === 1 || this.round === this.sim.swapRound || this.round === this.sim.periodStart() + 1)) this.lastLongOpening = 0;
    this.claims = new Map(); this.deaths = [];
    this.svReset();   // (saveJudge / huntSave)
    this.gunSeen = new Set(); this.plAt = -1; this.plMap = null;   // loot: the floor guns the team knows of, the after-the-round plan (gunKnown / postPlan)
    this.calm = null; this.moreAt = -99;
    this.contacts = []; this.known = new Map(); this.seenBy = new Map();   // (seenBy: who saw each enemy last, sk.coop)
    this.roles = new Map(); this.rotation = null; this.nextEval = 0;
    this.util = {}; this.ownNades = []; this.lost = {}; this.retake = null; this.plan = null; this.buyInfo = null; this.msKnown = new Set(); this.msAt = -1;
    this.defuseHeard = null; this.shortCallAt = -Infinity; this.longBurn = null;
    this.defaultSmoke = Math.random() < 0.55;
    if (this.team === 'CT') {
      const m = memOf(this.sim), rn = this.sim.roundNum;
      // forget the opponent after a side swap (halftime) or when a new match starts on this sim
      if (rn < m.round || (rn !== m.round && rn === this.sim.swapRound)) { m.hist = { A: 0, B: 0, mid: 0 }; m.cur = { A: 0, B: 0, mid: 0 }; m.styles = {}; }
      m.round = rn;
      for (const a of ['A', 'B', 'mid']) { m.hist[a] = m.hist[a] * 0.75 + m.cur[a]; m.cur[a] = 0; }
    }
    this.style = 'default';
    this.suspAt = -1; this.suspList = [];
    this.fireSeen = new Map(); this.fireEvAt = new Map(); this.stepAt = new Map(); this.gather = null; this.gatherOk = Math.random() < this.tac();
    this.ppClaims = new Map(); this.ppMain = null; this.ppOk = null; this.rush = null;   // post-plant spots taken by our bots, spot checks for the planted bomb
    this.ppSw = null; this.ppSwNext = 0; this.ppKiller = null;   // the pair of Ts going for a known CT after the plant (ppSwingGoal), the last CT to kill a T
    this.ppPicker = 0;   // the T out making a post-plant pick (one at a time)
    this.thr = null; this.thrCache = null; this.thrB = null; this.thrRev = 0; this.hideOk = null;   // (batch D: the remembered CT threats, their routes, the spot scores against them, the closed cells that see the C4)
    this.pc = null; this.pcCur = null; this.pcAt = -1;   // plant setup context (plantCtx)
    this.calls = []; this.flankN = 0; this.flankRoll = {}; this.humanAt = null; this.humanSupportAt = -99; this.rallyAt = new Map();
    this.mpAt = -1; this.mpVal = false;   // midPlay() cache
    this.tp = null;   // T: the tunnel pick in progress (tunnelPick)
    this.pm = null; this.roam = null;   // run 3: the pistol-round Mid 5v5 (both teams), the CT roam
    this.soundAt = {}; this.rflashN = 0; this.rflashAt = -9; this.rsN = 0;   // run 4: sound rotates per site, the retake flashes / spot smokes thrown
    this.lng = null;   // Long control state of the round (setupCT; null = no Long plan this round)
    this.tmem = null; this.marksAt = -1; this.marksAll = []; this.memRev = 0;   // T memory marks (memNote); memRev counts the changes (a bot re-picks its angle on news)
    this.supN = 0; this.supAt = {}; this.lurkAt = -1; this.lurkDone = false; this.msAt = -9; this.msList = []; this.awpT = null; this.c4Pass = null;   // batch B: support rotates, the lurk roll, mid smokes, the T AWP plan, the C4 pass
    this.coverIntel = { A: [], B: [] }; this.coverUntil = 0;
    this.sfLast = -99; this.sfDone = false; this.sfSupT = -99; this.sfT = null;   // smoke-on-fire: the last event (CT), the T team's one roll per round, the last support request, the T branch in progress
    this.c4See = null; this.c4Go = null; this.bsAt = -1; this.bsV = null;   // ctBombSeen: the C4 carrier as last seen, the site the team has gone to for him, bombSite() of this tick
    this.tNades = { A: [], B: [] }; this.execAt = { A: -99, B: -99 };   // ctExec: the T grenades known per site, the last commit read
    this.jn = { A: null, B: null }; this.jnGo = { A: -1, B: -1 };   // ctJoin: the group gathering outside a site, until when it is going in
    this.hk = {}; this.rkPlan = null; this.rt = null; this.rtPts = null; this.rtu = null; this.ctbAt = {}; this.rotLog = [];   // batch C: ctHoldSites bump gate, the split retake plan, the anti-bait return gate, the rotation log
    this.coSaid = new Map(); this.coNext = 0; this.hsOn = false;   // callouts: what was called per place (time, count), the next allowed call
    this.earlyCT = { A: new Set(), B: new Set() }; this.tStart = null; this.plantedSite = null;   // tSiteMemory: CTs seen per site early in the round, the score at the start, the site the bomb went down on
    if (this.team === 'T') this.chooseSiteT();
  }
  // ---- tSiteMemory: the T side's memory of this half. Per site: rounds hit and won (decayed 0.8 a round), how many CTs
  // showed up there in the first 35 s (smoothed), and the last sites hit. Read by chooseSiteT at the next freeze.
  tMem() {
    const m = memOf(this.sim), rn = this.sim.roundNum;
    if (!m.t || rn < m.t.round || (rn !== m.t.round && (rn === this.sim.swapRound || rn === 1))) m.t = { A: { n: 0, w: 0 }, B: { n: 0, w: 0 }, stack: { A: 0, B: 0 }, last: [], round: rn };
    return m.t;
  }
  tRoundEnd() {
    const P = this.plan, S = this.tStart;
    if (!P || !S || P.rush === 'Pistol Mid' || this.sim.roundNum === this.sim.swapRound) return;   // (a round played by the other half's Ts teaches this half nothing)
    const M = this.tMem(), site = this.plantedSite || P.cur, win = this.sim.score.T > S.score;
    for (const k of ['A', 'B']) { M[k].n *= 0.8; M[k].w *= 0.8; M.stack[k] = M.stack[k] * 0.6 + this.earlyCT[k].size * 0.4; }
    M[site].n += 1; if (win) M[site].w += 1;
    M.last.push(site); if (M.last.length > 3) M.last.shift();
    bump('tSite.' + site + (win ? '.win' : '.loss'));
  }
  chooseSiteT() {
    const sim = this.sim;
    if (!BOT_TUNING.tSiteMemory || this.tac() < 1 || !sim.plan) return;
    const M = this.tMem(), L = M.last, sc = {};
    for (const s of ['A', 'B']) {
      const rate = (M[s].w + 0.5) / (M[s].n + 1);   // smoothed win rate (no rounds = 0.5)
      const rep = L.length >= 2 && L[L.length - 1] === s && L[L.length - 2] === s ? 0.45 : L[L.length - 1] === s ? 0.12 : 0;   // a team that hits the same site every round is read
      sc[s] = rate - 0.12 * M.stack[s] - rep;
    }
    const pA = Math.min(0.8, Math.max(0.2, 1 / (1 + Math.exp(-3 * (sc.A - sc.B)))));
    sim.plan.site = Math.random() < pA ? 'A' : 'B';
    bump('tSite.pick.' + sim.plan.site);
  }
  // ---- callouts: a bot tells its human teammates where enemies are (team chat; the client may speak it). One call at a
  // time, at most every 2 s; a place is called again only after 8 s or when more enemies show up there.
  callouts() {
    if (!BOT_TUNING.callouts || !this.hasHuman()) return;
    const sim = this.sim, t = sim.time;
    if (t < this.coNext) return;
    const groups = new Map();
    for (const c of this.contacts) {
      if (t - c.t > 1.2 || c.h || !c.id || (c.kind !== 'see' && c.kind !== 'hit')) continue;
      const q = sim.players.get(c.id);
      if (!q || !q.alive || q.team === this.team) continue;
      const name = calloutAt(c.x, c.z, c.y ?? heightAt(c.x, c.z));
      if (!name) continue;
      let g = groups.get(name);
      if (!g) { g = { ids: new Set(), x: c.x, z: c.z }; groups.set(name, g); }
      g.ids.add(c.id);
    }
    for (const [name, g] of groups) {
      const prev = this.coSaid.get(name), n = g.ids.size;
      if (prev && t - prev.t < 8 && n <= prev.n) continue;
      let sp = null, bd = Infinity;
      for (const q of this.members()) { const d = dist2(q.pos.x, q.pos.z, g.x, g.z); if (d < bd) { bd = d; sp = q; } }
      if (!sp) return;
      const awp = [...g.ids].some(id => sniperOf(sim.players.get(id)));
      const text = `${n > 1 ? n : 'One'} ${name}${awp ? ', AWP' : ''}`;
      sim.emit({ type: 'chat', id: sp.id, name: sp.name, team: this.team, text, tm: 1, co: 1 });
      this.coSaid.set(name, { t, n }); this.coNext = t + 2;
      bump('callout.see');
      return;
    }
  }
  // a bot just died to an enemy: what killed it and where, and how hurt the killer is (the dead player saw the fight)
  deathCall(v, a, weapon) {
    if (!BOT_TUNING.callouts || !this.hasHuman() || !v.brain) return;
    const W = WEAPONS[weapon], where = calloutAt(a.pos.x, a.pos.z, a.pos.y);
    const text = `${W ? W.name : 'Killed'} ${where}${a.hp < 100 ? `, ${a.hp} HP` : ''}`;
    this.sim.emit({ type: 'chat', id: v.id, name: v.name, team: this.team, text, tm: 1, co: 1 });
    const prev = this.coSaid.get(where);
    this.coSaid.set(where, { t: this.sim.time, n: Math.max(1, prev && this.sim.time - prev.t < 8 ? prev.n : 0) });   // (no "One <place>" right after it)
    bump('callout.death');
  }
  // run 4 (econ, Normal / Hard): the enemy has lost two rounds in a row, so it is probably on pistols / SMGs: a full-buy team plays it safe (CT: off-angle holds, no early
  // peeks / jobs / pushes; T: one group, one route, regroup waits) - judged from the score only, never from the enemy's buy
  antiEco() {
    if (!BOT_TUNING.econ || this.tac() < 1 || this.roundKind() !== 'full' || otOn(this.sim) || this.sim.eco.id === 'quick') return false;   // (overtime: nobody is on an eco, whatever the score)
    return (this.sim.lossStreak[this.team === 'CT' ? 'T' : 'CT'] || 0) >= 2;
  }
  // A CT already holding the forward side can cover a teammate's crossing.
  midPlay() {
    if (!BOT_TUNING.midNoSmoke || this.team !== 'CT' || this.tac() < 1) return false;
    const t = this.sim.time;
    if (this.mpAt === t) return this.mpVal;
    this.mpAt = t; this.mpVal = false;
    for (const q of this.members()) {
      const r = this.roles.get(q.id);
      if (!r || r.fall || r.rotated || r.flank || r.support || !fwdMid(q.pos.x, q.pos.z)) continue;
      if (!q.reloadEnd && !q.brain.blind() && q.inv[q.slot]?.mag > 0) { this.mpVal = true; break; }
    }
    return this.mpVal;
  }
  // CT early utility plan (ctUtilEarly, Normal / Hard): per site one bot takes space before contact - smoke + molotov into the Long
  // Doors (A), into the B tunnel (B) - from strict lineup cells (TACTICS.earlyUtil). Chosen once per round at setup.
  planEarlyUtil(bots, style) {
    this.early = null;
    const E = TACTICS.earlyUtil;
    if (!BOT_TUNING.ctUtilEarly || !E || this.tac() < 1 || style === 'ecoSave' || style === 'allMid' || this.style === 'rush' || this.style === 'roam' || this.roundKind() === 'pistol') return;
    const awp = (q) => q.inv[1] && WEAPONS[q.inv[1].id] && WEAPONS[q.inv[1].id].type === 'sniper';
    const out = {};
    for (const site of ['A', 'B']) {
      const D = E[site];
      if (site === 'A' && BOT_TUNING.ctLongSmoke && adv(this.skill())) {
        const d = (q) => dist2(q.pos.x, q.pos.z, ...LONG_SMOKES[0].from); let q = bots.filter(q => { const r = this.roles.get(q.id); return r && r.home === 'A' && q.nades.smokegrenade > 0 && !r.rush && !r.fake && !r.job && !awp(q); }).sort((a, b) => d(a) - d(b))[0];
        if (q && BOT_TUNING.ctSmokeMan && this.roles.get(q.id).block) q = bots.filter(o => { const r = this.roles.get(o.id); return r && r.home === 'A' && !r.block && o.nades.smokegrenade > 0 && !r.rush && !r.fake && !r.job && !awp(o) && d(o) <= d(q) + 4; }).sort((a, b) => d(a) - d(b))[0] || q;
        if (q) { this.roles.get(q.id).ls = true; bump('longSmoke.plan'); }
        continue;
      }
      const lcA = site === 'A' && !!this.lng;   // Long control: the Long holders (always, no roll) throw the Long Doors molotov + smoke, then hold Long
      if (site === 'A' && !lcA && Math.random() >= 0.85) continue;
      if (site === 'A' && !lcA && bots.some(q => (this.roles.get(q.id) || {}).block)) continue;   // the long blocker already burns that corner
      const cand = bots.filter(q => { const r = this.roles.get(q.id); return lcA ? (r && r.block && r.block.long && !awp(q)) : r && r.home === site && r.area === site && !r.block && !r.rush && (site === 'B' || !r.peek) && !r.fake && !r.job && !awp(q); });
      if (cand.length < 1 || (!lcA && bots.filter(q => (this.roles.get(q.id) || {}).home === site).length < 2)) continue;   // never strip a lone holder
      const has = (q, id) => q.nades[id] > 0, score = (q) => (has(q, 'smokegrenade') ? 2 : 0) + (has(q, 'incgrenade') ? 2 : 0) + Math.random();
      const sm = cand.filter(q => has(q, 'smokegrenade')), fi = cand.filter(q => has(q, 'incgrenade'));
      if (!sm.length && !fi.length) continue;
      const best = cand.slice().sort((a, b) => score(b) - score(a))[0];
      const fire = site === 'B' && !this.spend('incgrenade', 'B', null) ? null : has(best, 'incgrenade') ? best : fi[0];
      // Burn the choke when possible. Smoke is the fallback at B and at the Long Doors hold.
      const smoker = (lcA || site === 'B') && fire ? null : site === 'B' && !this.spend('smokegrenade', 'B', null) ? null : has(best, 'smokegrenade') ? best : sm[0];
      if (!fire && !smoker) continue;
      const ctr = site === 'A' ? 'long' : 'b';
      // the molotov first, the smoke 1.5-3 s behind it, on both sites: a molotov that bursts inside a cloud (3.7 m) fizzles (and the fire denies the early push while the smoke is on its way).
      // NOTE (round1_fix): a cloud that lands within 5.6 m of burning flames DOES put them out (sim.js, smoke case of the grenade landing: smokeRadius + 0.6 x fireRadius); the two targets are only
      // 1.5 m apart on both sites, so the molotov burns for the gap (about 3-5 of its 7 s). Kept (round1_fix, not changed): the lineup cells are baked for these two targets (a 5.7 m split needs new baked cells), and waiting for the fire to end only moves the smoke 3 s later.
      const firstKind = 'fire';
      const mk = (kind, q) => ({ kind, id: kind === 'smoke' ? 'smokegrenade' : 'incgrenade', entry: D.entry, site, key: D.entry + ':' + kind, ctr: ctr + (kind === 'smoke' ? 'Smoke' : 'Fire'), done: false, doneAt: 0, readyAt: 0, until: 20, tries: 0, gap: kind === firstKind ? 0 : rnd(1.5, 3), prev: null, after: kind === firstKind || !fire || q === smoker && q === fire ? null : D.entry + ':' + firstKind });
      for (const q of new Set([smoker, fire])) {
        if (!q) continue;
        const l = [];
        if (q === smoker) l.push(mk('smoke', q));
        if (q === fire) l.push(mk('fire', q));
        if (l.length === 2 && l[0].kind !== firstKind) l.reverse();
        if (l.length === 2) l[1].prev = l[0];
        const role = this.roles.get(q.id);
        role.eu = l;
        if (site === 'B') role.peek = null;
        (out[site] = out[site] || []).push(q.id);
      }
    }
    if (Object.keys(out).length) { this.early = out; bump('ctUtil.plans'); }
  }

  noteLongBurn(fire, enemy) {
    if (this.tac() < 1 || this.fireLane(fire.x, fire.z) !== 'Long Doors' || this.usedUtil('longHE:' + fire.id, 10)) return;
    let burn = this.longBurn;
    if (!burn || burn.fireId !== fire.id) burn = this.longBurn = { fireId: fire.id, used: false };
    if (burn.used) return;
    const at = BOT_TUNING.nadeNoPos && adv(this.skill()) ? fire : enemy.pos;   // (somebody burns there: known; the place he stands on is not)
    burn.contact = {
      id: enemy.id, spawnSeq: enemy.spawnSeq, x: at.x, y: at.y, z: at.z
    };
    burn.at = this.sim.time;
  }
  aggrOf(r) {
    let a = r && r.aggr !== undefined ? r.aggr : 0.5;
    const sim = this.sim;
    if (sim.time - sim.liveStart > 85) a *= 0.6;   // late in the round the CTs win by waiting
    const mine = this.members(false).length, en = this.aliveEnemies();
    return Math.min(1, mine < en ? a * 0.8 : mine > en + 1 ? a * 1.2 : a);
  }
  // T: the bomb about to go down (plant setup) -> { site, x, y, z, id, planting, exposed: Set(CT lanes that see a part of
  // the crouched planter there) } while the carrier (a bot done with its route) is within 14 m of its plant spot, or anyone
  // is planting; the same object while the spot stays the same (post-plant spot checks are cached on it), else null
  plantCtx() {
    const sim = this.sim, t = sim.time;
    if (this.pcAt === t) return this.pcCur;
    this.pcAt = t; this.pcCur = null;
    if (this.team !== 'T' || sim.bomb || sim.phase !== 'live') return null;
    for (const q of this.members(false)) {
      if (!q.c4) continue;
      const B = q.brain, r = this.roles.get(q.id), onRoute = !!(r && r.route && r.route.length);
      const spot = q.planting ? [q.pos.x, q.pos.z] : B && B.plantSpot && !onRoute ? B.plantSpot : null;
      const site = q.planting ? sim.inSite(q) : B && B.siteFor;
      if (!spot || !site || (!q.planting && dist2(q.pos.x, q.pos.z, spot[0], spot[1]) > 14 * MK)) break;
      const key = site + ':' + spot[0].toFixed(1) + ',' + spot[1].toFixed(1);
      if (!this.pc || this.pc.key !== key) {
        const exposed = new Set();
        for (const L of LANES[site] || []) if (L.ctIn > 0 && !laneHid(L, spot[0], spot[1], true, null)) exposed.add(L.name);
        this.pc = { key, site, x: spot[0], z: spot[1], y: heightAt(spot[0], spot[1]), id: q.id, exposed };
      }
      this.pc.planting = !!q.planting;
      this.pcCur = this.pc;
      break;
    }
    return this.pcCur;
  }
  // a bot asks for help for a site (long blocker under pressure, a peek that found Ts): feeds the pressure
  call(site, w, n) {
    const t = this.sim.time, l = this.calls[this.calls.length - 1];
    if (l && l.site === site && t - l.t < 1.5) return;
    this.calls.push({ site, w, n, t });
    if (this.calls.length > 20) this.calls.shift();
    BOT_STATS.calls = (BOT_STATS.calls || 0) + 1;
  }
  kitCount() { let n = 0; for (const q of this.sim.players.values()) if (q.alive && q.team === this.team && q.defuser) n++; return n; }
  // kitPlan: two bot kit holders never start in the same area. Swaps bots between layout slots, never a slot in `fixed` (Long holders, blocker, AWPer)
  splitKits(bots, layout, fixed) {
    if (!BOT_TUNING.kitPlan) return;
    const h = bots.map((q, i) => q.defuser ? i : -1).filter(i => i >= 0);
    if (h.length !== 2 || layout[h[0]] !== layout[h[1]]) return;
    const area = layout[h[0]], rank = (k) => (layout[k] === 'mid' ? 1 : 0) + Math.random() * 0.5;
    const to = bots.map((_, k) => k).filter(k => !bots[k].defuser && !fixed.has(k) && layout[k] !== area).sort((a, b) => rank(a) - rank(b))[0];
    const from = !fixed.has(h[1]) ? h[1] : !fixed.has(h[0]) ? h[0] : -1;
    if (to === undefined || from < 0) { bump('kit.split.fail'); return; }
    [bots[from], bots[to]] = [bots[to], bots[from]];
    bump('kit.split');
  }
  members(botsOnly = true) {
    const out = [];
    for (const q of this.sim.players.values()) if (q.alive && q.team === this.team && (!botsOnly || q.brain)) out.push(q);
    return out;
  }
  aliveEnemies() { let n = 0; for (const q of this.sim.players.values()) if (q.alive && q.team !== this.team) n++; return n; }
  // ---- saveJudge / huntSave: round state (reset) and the team's judgement
  svReset() {
    const sim = this.sim, o = this.team === 'T' ? 'CT' : 'T', sc = sim.score || { T: 0, CT: 0 }, rn = sim.roundNum;
    if (this.svRound !== rn) {   // (how many rounds in a row the enemy has won: public, and what its wallet looks like)
      this.enRun = rn <= 1 || rn === sim.swapRound || !this.s0 ? 0 : sc[o] > this.s0[o] ? (this.enRun || 0) + 1 : 0;
      this.svRound = rn;
    }
    this.s0 = { T: sc.T, CT: sc.CT };
    this.sc = null; this.scAt = -1; this.hunt = null; this.huntAt = 0; this.huntLost = 0; this.sg = new Map();   // sg: the best gun each enemy was seen with this round
  }
  svSeen(id) {
    const q = this.sim.players.get(id), w = q && q.team !== this.team && this.sim.curWeaponId(q), W = w && WEAPONS[w];
    if (W && (W.slot === 1 || (W.slot === 2 && !this.sg.has(id)))) this.sg.set(id, w);
  }
  roundWon() { return this.sim.phase === 'post' && !!this.s0 && this.sim.score[this.team] > this.s0[this.team]; }
  // saveJudge: can this round still be won? The chance is a logistic fit of 646 5v5 bench rounds (3900 states before the plant, 1000 after it) on ln(T / CT) and T - CT alive; our own hurt or pistol-only
  // players and enemies seen with nothing but a pistol count for less. Roughly: a T gives up from 1v4 (1v3 is still won 9%), a CT from 1v3 / 2v5 before the plant (6% / 3%) and 1v2 / 2v4 after it (4% / 1%).
  // It has to be that bad for 1.2 s; a kill or two that brings it back over 8% and the team plays again. One answer for everybody, so savers decide together. Never with a human alive, on the last round of a
  // half, at match point or in overtime.
  saveCall() {
    const sim = this.sim, t = sim.time, S = this.sc || (this.sc = { on: false, p: 1, low: -1, at: -1 });
    if (t < this.scAt) return S;
    this.scAt = t + 0.4;
    const mem = this.members(false), n = mem.length, m = this.aliveEnemies(), b = sim.bomb && !sim.bomb.done ? sim.bomb : null, T = this.team === 'T';
    if (!n || !m || sim.phase !== 'live' || mem.some(q => !q.brain) || otOn(sim) || sim.lastRoundOfHalf() || sim.matchPoint('T') || sim.matchPoint('CT')) { S.on = false; S.low = -1; S.p = 1; return S; }
    let own = 0, en = m;
    for (const q of mem) own += (0.75 + 0.25 * Math.min(1, q.hp / 100)) * (q.inv[1] ? 1 : 0.85);
    own = Math.min(n, own / 0.95);
    for (const [id, w] of this.sg) if (sim.players.get(id)?.alive && WEAPONS[w].slot !== 1) en -= 0.2;
    const nt = T ? own : en, nc = T ? en : own, r = Math.log(nt / nc), d = (nt - nc) / 5;
    const z = b ? 1.26 + 2.57 * r + 2.04 * d : 0.59 + 1.9 * r + 2.42 * d, pT = 1 / (1 + Math.exp(-z));
    S.p = T ? pT : 1 - pT;
    if (!T && !b && sim.phaseEnd - t < 25) S.p = Math.max(S.p, 0.25);   // (no plant yet and the clock nearly out: staying alive on the angle wins)
    const svC = !T && b && adv(this.skill()) && BOT_TUNING.ctSvPost, svB = svC || 0.055;
    if (S.on) { if (S.p > (svC ? Math.min(0.08, svC * 1.45) : 0.08)) { S.on = false; S.low = -1; bump('save2.back.' + this.team); } }
    else if (S.p < (T ? 0.035 : b ? svB : 0.045)) {
      if (S.low < 0) S.low = t;
      if (t - S.low > 1.2) { S.on = true; S.at = t; bump('save2.call.' + this.team + (b ? '.post' : '.pre')); }
    } else S.low = -1;
    return S;
  }
  // huntSave: the round is won in practice: who goes after the last savers, and where. Re-judged twice a second; { pairs: [{ ids: [leader, second], tgt, path, i }], B: enemy id -> where it may be }.
  // Worth it only when the guns they were seen with matter to them (not on a win streak = rich) and, for CTs, when a dead T (who then gets the loss money a living one is denied at time-out) still loses more
  // than that. The bomb (T) / the sites (CT) stay guarded, the team's only AWP and hurt bots stay out of it, two hunters lost without a kill end it.
  huntEval() {
    const sim = this.sim, t = sim.time;
    if (t < this.huntAt) return this.hunt;
    this.huntAt = t + 0.5 / MOVE;
    const end = (why) => { if (this.hunt) { bump('hunt.end.' + why); this.hunt = null; } return null; };
    if (sim.phase !== 'live' || this.huntLost >= 2) return end(this.huntLost >= 2 ? 'risk' : 'phase');
    const T = this.team === 'T', mem = this.members(false), n = mem.length, m = this.aliveEnemies(), b = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    if (!m) return end('done');
    if (m > 3 || n < m + 2 || n < 2 * m) return end('numbers');
    const foes = [...sim.players.values()].filter(q => q.alive && q.team !== this.team).map(q => q.id);   // (alive or dead is on the scoreboard; nothing else of them is read)
    const G = coarse(), left = (b ? b.explodeAt : sim.phaseEnd) - t;
    let val = 0;
    for (const id of foes) { const w = this.sg.get(id), pr = w ? (WEAPONS[w].slot === 1 ? WEAPONS[w].price || 0 : 0) : 1500; val = Math.max(val, pr); }
    let need;
    if (T) {
      if (!b) return end('noplant');
      if (left < 3 || left > sim.cfg.bombTime - 10) return end('clock');
      if (this.enRun >= 3 ? val < 4000 : val < 1200) return end('worth');
      if (left > 7) { const D = G.dist(G.at(b.x, b.z, b.y)); for (const c of this.recentEnemies(5)) { const i = G.at(c.x, c.z, c.y), out = c.vx * (c.x - b.x) + c.vz * (c.z - b.z) > 0; if (i >= 0 && D[i] < (out || this.hunt ? 18 : 42) * MK) return end('contest'); } }   // (they are coming to the bomb, no need to look for them: the guards have the angles)
      need = m === 1 && n < 5 ? 1 : Math.max(2, m);   // (who stays with the bomb: 3v1 one, 4v1 one, 4v2 / 5v1 / 5v2 two)
    } else {
      if (b || left < 5) return end(b ? 'retake' : 'clock');
      if (val < sim.lossPay('T') + 700 || m > 2) return end('worth');
      if (left > 6) for (const z of [PLANT_ZONES.A, PLANT_ZONES.B]) { const D = G.dist(G.at(z.x, z.z, z.y)); for (const c of this.recentEnemies(8)) { const i = G.at(c.x, c.z, c.y); if (i >= 0 && D[i] < (this.hunt ? 20 : 45) * MK) return end('contest'); } }   // (they are still playing for the plant: the angles on the sites win that)
      need = Math.min(4, Math.ceil(n / 2));
    }
    G.rays = 400;
    let H = this.hunt;
    if (!H) H = { t0: t, pairs: [], B: new Map(), at: 0 };
    // --- where each of them may be: the last contact spreads along the ways at ~5 m/s and thins out, what a teammate looks at is cleared
    for (const id of H.B.keys()) if (!foes.includes(id)) H.B.delete(id);
    for (const id of foes) {
      const c = this.known.get(id);
      let v = H.B.get(id);
      if (!v || (c && c.t > v.t)) {
        const i = c ? G.at(c.x, c.z, c.y) : -1;
        v = { t: c ? c.t : 0, v: new Float32Array(G.N) };
        if (i >= 0) { const D = G.dist(i), R = 2.5 + 4.5 * MOVE * Math.max(0, t - c.t); for (let j = 0; j < G.N; j++) if (D[j] <= R) v.v[j] = R > 60 * MK ? 0.5 : 1 - 0.5 * D[j] / R; }
        else v.v.fill(0.4);
        H.B.set(id, v);
      } else {
        const a = v.v, o = a.slice();
        for (let j = 0; j < G.N; j++) for (const [k] of G.C[j].links) if (o[k] * 0.9 > a[j]) a[j] = o[k] * 0.9;
      }
    }
    for (const q of mem) {
      const i = G.at(q.pos.x, q.pos.z, q.pos.y), f = dirFromAngles(q.yaw, 0);
      if (i < 0) continue;
      for (let j = 0; j < G.N; j++) {
        const dx = G.C[j].x - q.pos.x, dz = G.C[j].z - q.pos.z, d = Math.hypot(dx, dz);
        if (d > 24 * MK || (d > 3 && (dx * f[0] + dz * f[2]) / d < 0.4) || !G.vis(i, j)) continue;
        for (const [id, v] of H.B) { const c = this.known.get(id); if (!c || t - c.t > 1) v.v[j] *= 0.15; }
      }
    }
    // --- the hunters: pairs of healthy riflemen; a pair that lost a member is dissolved
    const ok = (q) => q && q.alive && q.brain && q.hp >= 45 && !q.c4 && !q.planting && !q.defusing && q.inv[1] && gunValue(q.inv[1]) >= 2 && !sniperOf(q) && !q.brain.sa;
    H.pairs = H.pairs.filter(P => P.ids.every(id => ok(sim.players.get(id))));
    const used = new Set(H.pairs.flatMap(P => P.ids));
    const stay = mem.filter(q => !used.has(q.id) && (!T || dist2(q.pos.x, q.pos.z, b.x, b.z) < 22 * MK)).length;
    if (H.pairs.length && stay < Math.min(need, 2)) return end('guard');
    if (H.pairs.length < (m > 1 || n >= need + 4 ? 2 : 1) && stay >= need) {
      let free = mem.filter(q => !used.has(q.id) && ok(q));
      const peak = this.huntPeak(H, G, null, b, left, []);
      if (peak >= 0) {
        const D = G.dist(peak), dq = (q) => { const i = G.at(q.pos.x, q.pos.z, q.pos.y); return i < 0 ? 999 : D[i]; };
        free.sort((x, y) => dq(x) - dq(y));
        const lead = free[0], sec = lead && free.slice(1).filter(q => dist2(q.pos.x, q.pos.z, lead.pos.x, lead.pos.z) < 25 * MK)[0];
        const near = (q) => !T || dist2(q.pos.x, q.pos.z, b.x, b.z) < 22 * MK ? 1 : 0;
        if (lead && sec && stay - near(lead) - near(sec) >= need) {
          H.pairs.push({ ids: lead.hp >= sec.hp ? [lead.id, sec.id] : [sec.id, lead.id], tgt: -1, path: null, i: 0, at: -9, t0: t });
          bump('hunt.pair.' + this.team);
        }
      }
    }
    if (!H.pairs.length) { if (this.hunt) return end('nobody'); return null; }
    if (!this.hunt) { this.hunt = H; bump('hunt.start.' + this.team); bump('hunt.start.v' + m); }
    for (const P of H.pairs) {
      const L = sim.players.get(P.ids[0]), i = G.at(L.pos.x, L.pos.z, L.pos.y);
      if (i < 0) continue;
      let v = 0, fresh = false;
      if (P.tgt >= 0) for (const [id, x] of H.B) { v = Math.max(v, x.v[P.tgt]); const c = this.known.get(id); if (c && c.t > P.at && t - c.t < 2) fresh = true; }
      if (P.tgt >= 0 && v > 0.2 && G.dist(P.tgt)[i] > 2.5 && !(fresh && t - P.at > 1) && t - P.at < 14) continue;
      const tgt = this.huntPeak(H, G, i, b, left, H.pairs.filter(q => q !== P && q.tgt >= 0).map(q => q.tgt));
      if (tgt < 0) { P.tgt = -1; P.path = null; continue; }
      let pen = null;
      if (b) { const D = G.dist(G.at(b.x, b.z, b.y)), me = D[i]; pen = new Float32Array(G.N).fill(1); if (left < 18) for (let j = 0; j < G.N; j++) if (D[j] < Math.min(BLAST_SAFE, me - 2)) pen[j] = 5; }
      const prev = new Int32Array(G.N); G.flood(i, pen, prev);
      P.tgt = tgt; P.path = G.way(prev, tgt); P.i = 0; P.at = t; bump('hunt.sweep');
    }
    return this.hunt;
  }
  // the cell most worth looking at: likely to hold one of them x how good a hiding place it is, over the way there (from = the leader's cell, null = from anywhere)
  huntPeak(H, G, from, b, left, others) {
    const D = from === null ? null : G.dist(from), eq = G.q[this.team === 'T' ? 'CT' : 'T'], DB = b ? G.dist(G.at(b.x, b.z, b.y)) : null;
    let best = -1, bs = 0;
    for (let j = 0; j < G.N; j++) {
      let v = 0;
      for (const x of H.B.values()) v = Math.max(v, x.v[j]);
      if (v < 0.15 || (D && (!(D[j] < 70 * MK) || D[j] < 3))) continue;
      if (b && (dist2(G.C[j].x, G.C[j].z, b.x, b.z) < 26 * MK || (left < 14 && DB[j] < BLAST_SAFE + 4) || (D && D[j] / (4.5 * MOVE) > left + 2))) continue;   // (by the bomb the guards look; no errand that ends in the blast)
      let s = v * (0.3 + Math.exp(-(eq[j] === Infinity ? 40 : eq[j]) / 14)) / (D ? 12 * MK + D[j] : 1);
      if (others.some(o => G.dist(o)[j] < 14 * MK)) s *= 0.4;
      if (s > bs) { bs = s; best = j; }
    }
    return best;
  }
  tick() {
    const sim = this.sim, t = sim.time;
    if (sim.roundNum !== this.round || (sim.phase === 'freeze' && this.live !== null)) this.reset();
    if (this.tickAt === t) return;
    this.tickAt = t;
    warmBots(sim, sim.phase !== 'live');
    if (sim.phase !== 'live') return;
    if (BOT_TUNING.fireDedupe && this.team === 'CT') this.noteNades();
    if (this.live !== sim.liveStart) { this.live = sim.liveStart; this.team === 'CT' ? this.setupCT() : this.setupT(); }
    if (t >= this.nextEval) { this.nextEval = t + 0.25 + (1 - this.tac()) * 0.5; /* easy bots digest intel slowly */ if (BOT_TUNING.allyFire) this.scanAllyFire(); if (BOT_TUNING.footsteps) this.scanFootsteps(); this.humanSightMarked(); this.callouts(); if (this.team === 'CT') { this.evaluateCT(); this.joinEval(); } else this.evaluateT(); }
  }
  // enemies a human teammate can see are "spotted" for the team (like the CS radar)
  humanSight() {
    const sim = this.sim, cosFov = Math.cos(1.0);
    if (!BOT_TUNING.humanIntel) return;
    for (const h of this.members(false)) {
      if (h.brain || (h.flashUntil - sim.time > 0.5 && adv(this.skill()))) continue;   // (flashed: he sees nothing to report)
      const eye = [h.pos.x, h.pos.y + eyeHeight(h.crouch), h.pos.z], fwd = dirFromAngles(h.yaw, 0);
      let fight = null;
      for (const q of sim.players.values()) {
        if (!q.alive || q.team === this.team) continue;
        const dx = q.pos.x - eye[0], dz = q.pos.z - eye[2], dist = Math.hypot(dx, dz);
        if (dist > 110 * MK || (dist > 4 && (dx * fwd[0] + dz * fwd[2]) / dist < cosFov)) continue;
        const hb = hitboxes(q);
        if ([hb.headY, q.pos.y + (q.crouch ? 0.85 : 1.1)].some(y => sim.los(eye, [q.pos.x, y, q.pos.z]))) {
          this.report('see', q.pos.x, q.pos.z, q.id, 1, q.vel.x, q.vel.z, q.pos.y);
          // the player has an enemy in view and is probably fighting: nearby bots back them up
          if (this.team === 'CT' && dist < 45 * MK && (!fight || dist < fight[1])) fight = [q, dist];
        }
      }
      if (fight) this.mateEngaged(h, fight[0]);   // after every visible enemy is reported (the swing check sees the whole group)
    }
  }
  // (callouts: the reports of humanSight are what the human already sees, no call for them)
  humanSightMarked() { this.hsOn = true; try { this.humanSight(); } finally { this.hsOn = false; } }

  // --- intel
  // vx/vz: the enemy's heading when it was seen / shot at us (0 when unknown): the suspects extrapolate along it
  report(kind, x, z, id, w, vx = 0, vz = 0, y, heardZone = null) {
    const t = this.sim.time;
    if (this.team === 'T' && id && (kind === 'see' || kind === 'hit' || kind === 'shot')) this.sniperNote(x, z, id);
    if (kind === 'nade' && this.ownNades.some(n => t - n.t < 5 && dist2(n.x, n.z, x, z) < 7)) return;
    const zone = heardZone || zoneOf(x, z);
    const last = id ? this.known.get(id) : null;
    if (last && last.kind === kind && t - last.t < 0.4 && (this.tac() < 1 || last.zone === zone)) { last.x = x; last.z = z; last.vx = vx; last.vz = vz; if (y !== undefined) last.y = y; return; }
    const c = { kind, x, z, id, w, t, zone, vx, vz, y, h: this.hsOn };
    if (this.team === 'T' && id && (kind === 'see' || kind === 'hit') && zone && t - this.sim.liveStart < 35) for (const s of ['A', 'B']) if ((zone.w[s] || 0) >= 0.7) this.earlyCT[s].add(id);
    if (this.team === 'CT' && id && (kind === 'see' || kind === 'hit') && !(last && last.kind === kind && t - last.t < 3)) memAdd(this.sim, zone, 0.4);
    this.contacts.push(c);
    if (id) this.known.set(id, c);
    if (kind === 'see' && id) this.svSeen(id);   // (huntSave / saveJudge: the gun in the hands of an enemy in view)
    if (kind === 'see' && id && this.team === 'CT' && BOT_TUNING.ctBombSeen) { const q = this.sim.players.get(id); if (q && q.c4) this.c4See = { t, x, z }; }
    if (this.contacts.length > 200) this.contacts.splice(0, 50);
    if (id && this.team === 'T' && BOT_TUNING.tMemory && this.tac() >= 1 && (kind === 'see' || kind === 'hit' || kind === 'shot')) this.memNote(kind, x, z, id, vx, vz, y);
    if (id && this.team === 'T' && BOT_TUNING.tPlantMemory && this.tac() >= 1 && (kind === 'see' || kind === 'hit' || kind === 'shot')) this.thrNote(kind, x, z, id, vx, vz, y, null);
  }
  // ---- batch D, tPlantMemory (T team, Normal / Hard): a CT the team has any fresh news of (a sighting, a hit on us, a shot, the kill of a mate: the killer's position and heading) stays a "threat"
  // for BOT_TUNING.thrLife s after the LAST news - a mover as much as a holder, unlike the marks (memNote), which a moving CT never leaves. Seen again = the entry moves to where it was seen; killed = gone.
  // Only what the team legitimately learns (report() sources and the kill feed). The post-plant pick reads it through thrCtx / Bot.thrBonusAt.
  thrNote(kind, x, z, id, vx, vz, y, duel) {
    const sim = this.sim, t = sim.time, who = sim.players.get(id);
    if (!who || who.team === this.team || !who.alive) return;
    const M = this.thr || (this.thr = new Map()), o = M.get(id);
    this.thrRev++;
    if (o) {
      o.x = x; o.z = z; if (y !== undefined) o.y = y; o.vx = vx; o.vz = vz; o.t = t; o.src = duel ? 'duel' : kind;
      if (duel) { o.dx = duel[0]; o.dz = duel[1]; o.dAt = t; bump('tpm.duel'); }
      return;
    }
    M.set(id, { id, x, z, y: y === undefined ? heightAt(x, z) : y, vx, vz, t, t0: t, src: duel ? 'duel' : kind, dx: duel ? duel[0] : null, dz: duel ? duel[1] : null, dAt: duel ? t : -1 });
    bump('tpm.new.' + (duel ? 'duel' : kind));
    if (duel) bump('tpm.duel');
  }
  thrs() {
    const M = this.thr; if (!M || !M.size) return [];
    const sim = this.sim, t = sim.time, life = BOT_TUNING.thrLife, out = [];
    for (const [id, o] of M) {
      const q = sim.players.get(id);
      if (!q || !q.alive) { M.delete(id); bump('tpm.end.dead'); continue; }
      if (t - o.t > life) { M.delete(id); bump('tpm.end.expired'); continue; }
      out.push(o);
    }
    return out;
  }
  // the freshest threat and the nav way from where it was to the C4 (cached per place / bomb): { k, R: { pts, K, len, entry }, key, rev } or null (no threat, or one further than 70 m of way from the C4)
  thrCtx(bomb) {
    if (!BOT_TUNING.tPlantMemory || this.tac() < 1 || this.team !== 'T') return null;
    const list = this.thrs(); if (!list.length) return null;
    let k = null; for (const o of list) if (!k || o.t > k.t) k = o;
    const key = k.id + ':' + Math.round(k.x / 2) + ',' + Math.round(k.z / 2) + ':' + Math.round(bomb.x) + ',' + Math.round(bomb.z);
    const C = this.thrCache || (this.thrCache = new Map());
    let R = C.get(key);
    if (!R) { R = thrRoute(k, bomb); C.set(key, R); if (C.size > 12) C.delete(C.keys().next().value); }
    if (!R.pts.length || R.len > 70 * MK) return null;
    return { k, R, key, rev: this.thrRev };
  }
  // the numbers decide the post-plant stance (tPlantHide / tPlantSpread): 'few' = the last T, or outnumbered with <= 2 left (hide completely, may leave the site), 'tight' = outnumbered (a closed cell),
  // 'spread' = ahead, or level and healthy (the old spread holds + a forward spot + utility)
  ppStance() {
    const mem = this.members(false), nT = mem.length, nCT = this.aliveEnemies();
    if (nT <= 1) return 'few';
    if (nT > nCT) return 'spread';
    let hp = 0; for (const q of mem) hp += q.hp;
    if (nT === nCT) return hp / nT >= 60 ? 'spread' : 'tight';
    return nT <= 2 ? 'few' : 'tight';
  }
  recent(maxAge) { const t = this.sim.time; return this.contacts.filter(c => t - c.t < maxAge); }

  recentEnemies(win) {
    const t = this.sim.time, latest = new Map();
    for (let i = this.contacts.length - 1; i >= 0; i--) {
      const c = this.contacts[i];
      if (t - c.t >= win) break;
      if (c.id && this.sim.players.get(c.id)?.alive && !latest.has(c.id)) latest.set(c.id, c);
    }
    return latest.values();
  }

  enemyInFootstepRange(pos) {
    const range = footstepRange();
    const t = this.sim.time;
    // Use the team's last reports and the same range as footstep hearing, including through walls.
    for (const c of this.known.values()) {
      if (t - c.t >= 5 || dist2(c.x, c.z, pos.x, pos.z) > range) continue;
      if (this.sim.players.get(c.id)?.alive) return true;
    }
    return false;
  }

  bTunnelContact() {
    for (const c of this.recentEnemies(3)) {
      if (!B_TUNNEL.feed.includes(c.zone?.name) || dist2(c.x, c.z, ...B_TUNNEL.pt) > 23 * MK) continue;
      if (c.kind === 'see' || c.kind === 'hit' || c.kind === 'shot') return c;
      if (c.kind === 'step' && (B_TUNNEL.pt[0] - c.x) * c.vx + (B_TUNNEL.pt[1] - c.z) * c.vz > 0) return c;
    }
    return null;
  }

  hearDefuse(bomb) {
    if (this.tac() < 1) return;
    const at = [bomb.x, bomb.y + 0.6, bomb.z];
    for (const q of this.members(false)) {
      const d = Math.hypot(q.pos.x - bomb.x, q.pos.y - bomb.y, q.pos.z - bomb.z);
      if (d > DEFSOUND_RANGE) continue;
      const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z];
      if (d > DEFSOUND_RANGE / 2 && wallBlocked(eye, at)) continue;
      this.defuseHeard = { bomb, at: this.sim.time };
      return;
    }
  }
  // decayed pressure and distinct enemies on the approaches to a site / mid
  pressure(area, win = 8, skipStep = null, skipZones = null) {
    const t = this.sim.time, ids = new Set();
    let p = 0;
    const liveIntel = this.tac() >= 1;
    const contacts = liveIntel
      ? [...this.recentEnemies(win), ...this.recent(win).filter(c => !c.id)]
      : this.contacts;
    for (const c of contacts) {
      const age = t - c.t;
      if (age > win || !c.zone) continue;
      if (skipStep && c.kind === 'step' && skipStep.includes(c.zone.name)) continue;
      if (skipZones && skipZones.includes(c.zone.name)) continue;   // (pmStep: the Mid fight itself is not an attack on a site)
      const w = c.zone.w[area] || 0;
      if (!w) continue;
      p += c.w * w * Math.exp(-age / 6);
      if (c.id && w >= 0.5) ids.add(c.id);
    }
    let n = ids.size;
    let callPressure = 0;
    for (const c of this.calls) {
      const age = t - c.t;
      if (c.site !== area || age > win) continue;
      if (liveIntel) {
        callPressure = Math.max(callPressure, c.w * Math.exp(-age / 6));
        continue;
      }
      p += c.w * Math.exp(-age / 6);
      if (c.n > n) n = c.n;
    }
    return { p: p + Math.min(1.4, callPressure), n };
  }
  // contact activity near a point
  heat(x, z, r, win) {
    const t = this.sim.time;
    let h = 0;
    for (const c of this.contacts) { const age = t - c.t; if (age < win && dist2(c.x, c.z, x, z) < r) h += c.w * Math.exp(-age / 4); }
    return h;
  }
  // --- suspected enemy positions: where each enemy probably is right now, from the last thing the team legitimately
  // learnt about it (a sighting, being hit by it, its gunfire or footsteps, the bomb plant), carried on along its
  // heading for a moment (onto walkable ground on the same level) and fading over 2-4 s. r = how vague the guess
  // is (m). No wallhack: an enemy the team has no contact for is not in the list, and nothing here reads one.
  // Cached per tick; bots read it every 0.3 s for smoke sprays, wallbangs and pre-fires.
  suspects() {
    const sim = this.sim, t = sim.time;
    if (this.suspAt === t) return this.suspList;
    this.suspAt = t;
    const out = this.suspList = [];
    const push = (id, c, kind, age) => {
      const k = SUSPECT[kind];
      const conf = k[0] * Math.exp(-age / SUSPECT_TAU);
      if (conf < 0.1) return;
      const spd = Math.hypot(c.vx || 0, c.vz || 0);
      let x = c.x, z = c.z;
      if (spd > 0.5) {
        const run = Math.min(age, 1.2);   // after a second or so they have probably stopped or turned
        for (const f of [1, 0.5, 0.25]) {
          const nx = c.x + c.vx * run * f, nz = c.z + c.vz * run * f;
          if (walkable(nx, nz) && Math.abs(heightAt(nx, nz) - heightAt(c.x, c.z)) < 1.5) { x = nx; z = nz; break; }
        }
      }
      out.push({ id, x, z, y: standHeight(x, z, c.y) + 1.1 * BK, conf, r: k[1] + spd * age * 0.4, kind, t: c.t });
    };
    for (const [id, c] of this.known) {
      const q = sim.players.get(id);
      if (!q || !q.alive || !SUSPECT[c.kind]) continue;   // (kills are public: a dead enemy is no suspect)
      push(id, c, c.kind, t - c.t);
    }
    // the plant is heard by everyone: the planter was standing at the bomb a moment ago
    const b = sim.bomb;
    if (b && !b.done && b.planter && this.team === 'CT') {
      const age = t - (b.explodeAt - sim.cfg.bombTime), q = sim.players.get(b.planter), kn = this.known.get(b.planter);
      if (q && q.alive && age >= 0 && age < 6 && !(kn && t - kn.t < age)) push(b.planter, { x: b.x, z: b.z, vx: 0, vz: 0, t: t - age }, 'c4', age);
    }
    return out;
  }
  usedUtil(key, within) { const u = this.util[key]; return u !== undefined && this.sim.time - u < within; }
  markUtil(key) { this.util[key] = this.sim.time; }

  // ---- smokeFireCT / smokeFireT: a T smoke bloomed on a CT molotov and put it out (smokeOnFire above found it) ----
  // CT: every CT bot that could hear the pop (<= 32 m; the pool's thrower <= 45 m), has a wall-free line to the cloud (it can hold the angle) and is not busy goes into the reaction (Bot.smokeFireAct):
  // stand and aim at the cloud, wait 1.5-2.0 s (the execute comes through it after the pop), then burst into it on evidence or ask for help. One reaction per 6 s.
  smokedFireCT(ev) {
    const sim = this.sim, t = sim.time;
    if (this.tac() < 1 || sim.phase !== 'live' || (sim.bomb && !sim.bomb.done) || t - this.sfLast < 6) return;
    this.sfLast = t;
    bump('smokeFire.ct.event');
    const S1 = [ev.x, ev.y + 1.2 * BK, ev.z], S2 = [ev.x, ev.y + 0.6, ev.z];
    let n = 0, heard = 0;
    for (const q of this.members()) {
      const b = q.brain, d = dist2(q.pos.x, q.pos.z, ev.x, ev.z);
      if (b.sk.tac < 1 || d > (q.id === ev.fireOwner ? 45 : 32)) continue;
      heard++;
      const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z];
      if (d < 5 || Math.abs(q.pos.y - ev.y) > 4 * MK || (wallBlocked(eye, S1) && wallBlocked(eye, S2))) { bump('smokeFire.ct.noLine'); continue; }
      if ((b.enemy && b.visible) || q.planting || q.defusing || b.throwing || b.saving || b.sret || q.hp <= 25 || b.blind() || (!b.holding && Math.hypot(q.vel.x, q.vel.z) > 1.5)) { bump('smokeFire.ct.busy'); continue; }
      b.sfr = { t0: t, ev, pt: { x: S1[0], y: S1[1], z: S1[2] }, aimPt: null, waitUntil: t + rnd(1.5, 2), holdUntil: 0, until: t + 7, phase: 'wait', bursts: 0, dmg0: q.dmgRound, supported: false, tg: null };
      b.sfr.holdUntil = b.sfr.waitUntil + 2.5;
      n++;
    }
    bump('smokeFire.ct.heard', heard); bump('smokeFire.ct.react', n);
    if (!n) bump('smokeFire.ct.nobody');
    sfLog(sim, 'ct.event', { at: [+ev.x.toFixed(1), +ev.z.toFixed(1)], heard, react: n });
  }
  // T: after the smoke the team rolls once per round (seeded random, weights by the numbers alive, the plan and the flashes in hand): rush (an extra flash from a T 6-32 m off the site, then everybody in;
  // the flash's pop-peek pulls the mates near it in), switch (the whole team takes the other site), or fake-stay (one T stays and makes noise at the site, the rest switch). Not in a bait plan or
  // the first half of a fake plan (their own switch decides), not with the bomb down or under 30 s on the clock; the switch / stay branches need 45 s and 3+ players.
  smokedFireT(ev) {
    const sim = this.sim, t = sim.time, P = this.plan;
    if (this.tac() < 1 || !P || sim.phase !== 'live' || sim.bomb || this.sfDone) return;
    if (P.bait && !P.bait.decided) { bump('smokeFire.t.skipBait'); return; }
    if (P.switchAt !== Infinity) { bump('smokeFire.t.skipFake'); return; }
    const mem = this.members();
    if (mem.length < 2 || sim.phaseEnd - t < 30) { bump('smokeFire.t.skipTime'); return; }
    if (!mem.some(q => q.id === ev.by || dist2(q.pos.x, q.pos.z, ev.x, ev.z) < 34)) { bump('smokeFire.t.noWitness'); return; }   // (the thrower knows where its smoke went; a mate within 34 m hears it bloom)
    this.sfDone = true;
    bump('smokeFire.t.event');
    const n = mem.length, other = P.cur === 'A' ? 'B' : 'A', sc = center(SITES[P.cur]), late = sim.phaseEnd - t < 45;
    const fl = mem.filter(q => q.nades.flashbang > 0 && !q.c4 && q.hp > 40 && !q.brain.throwing && !(q.brain.enemy && q.brain.visible) && dist2(q.pos.x, q.pos.z, sc[0], sc[1]) > 6 && dist2(q.pos.x, q.pos.z, sc[0], sc[1]) < 32)
      .sort((a, b) => dist2(a.pos.x, a.pos.z, ev.x, ev.z) - dist2(b.pos.x, b.pos.z, ev.x, ev.z));
    const stayer = (late || n < 3) ? null : mem.filter(q => { const r = this.roles.get(q.id); return !q.c4 && q.hp > 40 && r && !r.lurk && !r.noise && dist2(q.pos.x, q.pos.z, ev.x, ev.z) < 26 * MK; })
      .sort((a, b) => dist2(a.pos.x, a.pos.z, ev.x, ev.z) - dist2(b.pos.x, b.pos.z, ev.x, ev.z))[0];
    const w = { rush: fl.length ? 0.5 : 0.3, switch: late || n < 3 ? 0 : 0.25, stay: stayer ? (n >= 4 ? 0.25 : 0.12) : 0 };
    let r = Math.random() * (w.rush + w.switch + w.stay), branch = 'rush';
    if (r >= w.rush) { r -= w.rush; branch = r < w.switch ? 'switch' : 'stay'; }
    const info = { branch, n, fl: fl.length, plan: P.style };
    if (branch === 'rush') {
      this.sfT = { mode: 'rush', t0: t };
      if (fl.length) { fl[0].brain.sfFlash = { until: t + 6, site: P.cur }; bump('smokeFire.t.rushFlash'); }
      else bump('smokeFire.t.rush');
      for (const q of mem) { const rl = this.roles.get(q.id); if (!rl || rl.lurk) continue; q.brain.noWait = true; if (dist2(q.pos.x, q.pos.z, sc[0], sc[1]) < 38 * MK) rl.route = []; }
    } else if (branch === 'switch') {
      P.cur = other; P.rotated = true;
      for (const rl of this.roles.values()) { rl.route = []; rl.lurk = null; }
      this.sfT = { mode: 'switch', t0: t };
      bump('smokeFire.t.switch');
    } else {
      const rl = this.roles.get(stayer.id), site = P.cur;
      rl.noise = { site, pt: [stayer.pos.x, stayer.pos.z], t0: t, until: t + 11, ev: { x: ev.x, y: ev.y, z: ev.z }, shot: false, ran: false, pts: null };
      P.cur = other; P.rotated = true;
      for (const q of this.roles.values()) { q.route = []; if (q !== rl) q.lurk = null; }
      this.sfT = { mode: 'stay', t0: t, id: stayer.id };
      bump('smokeFire.t.fakeStay');
      info.stay = stayer.id;
    }
    sfLog(sim, 't.' + branch, info);
  }

  // prepared grenades this round? one roll per team and round (sk.lineup)
  lineups() {
    const n = this.sim.liveStart;
    if (this.luAt !== n) { this.luAt = n; this.luOn = Math.random() < (this.skill().lineup ?? 1); }
    return this.luOn;
  }
  skill() { return SKILLS[this.sim.cfg.difficulty] || SKILLS.normal; }
  tac() { return this.skill().tac; }
  // --- footsteps: running (not walking / crouching) enemies are heard within a radius, less through walls and with distance,
  // better by bot skill; the guess is fuzzed (no exact positions) and feeds the zone pressure without counting as a sighting
  scanFootsteps() {
    const sim = this.sim, t = sim.time, R = footstepRange();
    let ears = null;
    for (const q of sim.players.values()) {
      // the C4 keypad of a plant in progress carries like footsteps (players hear it too): where the planter is
      if (BOT_TUNING.hearPlant && q.alive && q.team !== this.team && q.planting && t - (this.stepAt.get(q.id) || -9) >= 0.8) {
        if (!ears) ears = this.members(false);
        const kn = this.known.get(q.id);
        if (!(kn && (kn.kind === 'see' || kn.kind === 'hit') && t - kn.t < 1) && ears.some(m => dist2(m.pos.x, m.pos.z, q.pos.x, q.pos.z) < R)) { this.stepAt.set(q.id, t); this.report('c4', q.pos.x + rnd(-1, 1), q.pos.z + rnd(-1, 1), q.id, 0.7, 0, 0, q.pos.y); stat('heardPlant'); if (BOT_TUNING.ctStopPlant && this.team === 'CT' && this.tac() >= 1 && !sim.bomb) this.stopPlantEval(); }   // (batch D: the swing starts on the keypad sound itself, not at the next evaluation)
        continue;
      }
      if (!q.alive || q.team === this.team || q.walk || q.crouch || !q.onGround || Math.hypot(q.vel.x, q.vel.z) < 3.4 * MOVE) continue;
      if (t - (this.stepAt.get(q.id) || -9) < 1.0) continue;
      if (!ears) ears = this.members(false);
      const sourceZone = this.team === 'CT' && this.tac() >= 1 ? zoneOf(q.pos.x, q.pos.z) : null;
      const tunnel = B_TUNNEL.feed.includes(sourceZone?.name) &&
        Math.abs(q.pos.y - heightAt(q.pos.x, q.pos.z)) < 1.3;
      let best = 0, heardZone = null;
      for (const m of ears) {
        const d = dist2(m.pos.x, m.pos.z, q.pos.x, q.pos.z);
        if (d > R) continue;
        let pr = (1 - 0.55 * d / R) * (m.brain ? m.brain.sk.hear : 0.8);
        const atB = tunnel && d < 25 * MK && coverSiteAt(m.pos.x, m.pos.z) === 'B';
        if (pr > best && wallBlocked([m.pos.x, m.pos.y + 1.5 * BK, m.pos.z], [q.pos.x, q.pos.y + 1 * BK, q.pos.z])) pr *= atB ? 0.75 : 0.5;
        if (pr > best) { best = pr; heardZone = atB ? sourceZone : null; }
      }
      if (Math.random() >= best) continue;
      this.stepAt.set(q.id, t);
      const kn = this.known.get(q.id);
      if (kn && (kn.kind === 'see' || kn.kind === 'hit') && t - kn.t < 2) continue;   // a fresh sighting beats a guess
      const j = 1.5 + 3 * (1 - best);   // vaguer when far / faint (never the exact spot)
      const vk = rnd(0.5, 1.3), va = rnd(-0.6, 0.6), cs = Math.cos(va), sn = Math.sin(va);   // the direction of travel, roughly
      this.report('step', q.pos.x + rnd(-j, j), q.pos.z + rnd(-j, j), q.id, 0.5, (q.vel.x * cs - q.vel.z * sn) * vk, (q.vel.x * sn + q.vel.z * cs) * vk, q.pos.y, heardZone);
      BOT_STATS.stepHeard = (BOT_STATS.stepHeard || 0) + 1;
    }
  }
  // --- ally fire: a teammate (bot or the human) shooting tells us where the fight is
  scanAllyFire() {
    const sim = this.sim, t = sim.time;
    for (const q of this.members(false)) {
      const last = this.fireSeen.get(q.id);
      this.fireSeen.set(q.id, q.lastShot);
      if (last === undefined || q.lastShot <= last || t - q.lastShot > 0.6) continue;
      const W = WEAPONS[sim.curWeaponId(q)];
      if (!W || W.type === 'grenade' || W.melee) continue;
      this.onAllyFire(q, W);
    }
  }
  onAllyFire(q, W) {
    const sim = this.sim, t = sim.time;
    if (t - (this.fireEvAt.get(q.id) || -9) < 1.2) return;   // one event per shooter per 1.2 s
    const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z], b = q.brain;
    let tx, ty, tz, known = false;
    if (b && b.enemy && b.visible && b.enemy.alive) { tx = b.enemy.pos.x; ty = b.enemy.pos.y + 1.2 * BK; tz = b.enemy.pos.z; known = true; }
    else {
      const d = dirFromAngles(q.yaw, q.pitch), h = raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], 45 * MK);
      const L = h ? h.t : 45 * MK;
      tx = eye[0] + d[0] * L; ty = eye[1] + d[1] * L; tz = eye[2] + d[2] * L;
    }
    // not a threat worth reacting to: a bot shooting at nothing it sees (smoke spray), into a smoke, at its own feet, or a long way off
    if (b && !known) return;
    if (sim.smokeBlocks(eye, [tx, ty, tz])) return;
    const dist = dist2(q.pos.x, q.pos.z, tx, tz);
    if (dist < 2.5 || (known && dist > 70 * MK)) return;
    this.fireEvAt.set(q.id, t);
    const ev = { id: q.id, x: q.pos.x, z: q.pos.z, yaw: q.yaw, tx, ty, tz, t, loud: W.silenced ? 0.4 : W.type === 'sniper' ? 1 : 0.8, human: !b, known };
    BOT_STATS.allyEvents = (BOT_STATS.allyEvents || 0) + 1;
    if (ev.human && known) this.report('ally', tx, tz, 0, 0.5);   // the player's fight counts as contact in that zone
    this.respondAlly(ev, q);
  }
  // pick 1-2 supporters (more for the human): one joins, the others cover the angle; everyone else nearby just looks that way
  respondAlly(ev, shooter) {
    const sim = this.sim, t = sim.time, enemies = this.aliveEnemies(), alive = this.members(false).length;
    const cands = [];
    for (const q of this.members()) {
      if (q === shooter) continue;
      const b = q.brain;
      const r = this.roles.get(q.id);
      if (sim.bomb || (r && (r.flank || r.lurk || (r.route && r.route.length)))) continue;   // bomb planted / flanking / lurking / T on an approach route (keeps its timing): those plans own the bot
      if (q.planting || q.defusing || q.c4 || b.throwing || q.hp <= 35) continue;
      // the human outranks a bot's call: it may override a bot-triggered order and ignores the cooldown
      if (!ev.human && ((b.ally && t < b.ally.until) || t - b.allyAt < 4)) continue;
      if (ev.human && b.ally && b.ally.human && t < b.ally.until) continue;
      const d = dist2(q.pos.x, q.pos.z, ev.x, ev.z);
      if (d > (ev.human ? 46 : 36) * MK || Math.abs(q.pos.y - shooter.pos.y) > 4.5 * MK) continue;
      if (b.enemy && b.visible) continue;
      if (BOT_TUNING.ctKeepGoing && this.team === 'CT' && !ev.human && !sim.dm() && adv(this.skill()) && r && !b.holding && (r.rotated || r.fall || this.lost[r.area]) && !(r.hold && dist2(q.pos.x, q.pos.z, r.hold.pos[0], r.hold.pos[1]) < 7)) {
        b.alert = { x: ev.tx, y: ev.ty, z: ev.tz }; b.alertUntil = Math.max(b.alertUntil, t + 0.8);
        continue;
      }
      cands.push([d / MK + (q.hp < 60 ? 10 : 0) + (r && r.anchor && this.team === 'CT' ? 8 : 0) + (r && r.block && !r.block.done ? 20 : 0), q, d]);
    }
    if (!cands.length) return;
    cands.sort((a, c) => a[0] - c[0]);
    const n = (ev.human ? 2 : 1) + (shooter.hp < 50 ? 1 : 0);
    let k = 0;
    for (const [, q, d] of cands) {
      if (k >= n) break;
      const b = q.brain, joinOk = d > 7 && (ev.human || alive >= enemies - 1);
      const rr = this.roles.get(q.id);
      const holdSite = this.team === 'CT' && rr && BOT_TUNING.commit && this.tac() >= 1 && this.pressure(rr.area, 6).p > 1.2 && dist2(q.pos.x, q.pos.z, center(SITES[rr.area] || SITES.A)[0], center(SITES[rr.area] || SITES.A)[1]) < 24 * MK;   // defenders of an attacked site stay on it
      const kind = k === 0 && joinOk && !holdSite && !(rr && rr.anchor && this.team === 'CT') ? 'join' : 'cover';
      let pt = [q.pos.x, q.pos.z];
      if (kind === 'join') {
        const dx = ev.x - ev.tx, dz = ev.z - ev.tz, L = Math.hypot(dx, dz) || 1, c = nearestWalkable(ev.x + dx / L * 4, ev.z + dz / L * 4, 4);
        if (c >= 0) pt = [(c % SIZE) + 0.5, Math.floor(c / SIZE) + 0.5];
      }
      const delay = b.sk.react * rnd(0.5, 0.9) * (ev.human ? 0.5 : 1);
      b.ally = { pt, look: [ev.tx, ev.tz], start: t + delay, until: t + delay + rnd(3, 5), id: ev.id, kind, human: ev.human };
      b.allyAt = t; k++;
      BOT_STATS.allySupport = (BOT_STATS.allySupport || 0) + 1; BOT_STATS.allyDelay = (BOT_STATS.allyDelay || 0) + delay;
      if (kind === 'join') BOT_STATS.allyJoin = (BOT_STATS.allyJoin || 0) + 1;
    }
    if (k) BOT_STATS.allyResponded = (BOT_STATS.allyResponded || 0) + 1;
    // the rest within earshot: pre-aim along the fire direction while idle
    for (const [, q, d] of cands) {
      const b = q.brain;
      if (d < 30 * MK && !b.visible && !(b.ally && t < b.ally.until)) { b.alert = { x: ev.tx, y: ev.ty, z: ev.tz }; b.alertUntil = Math.max(b.alertUntil, t + 1.2); }
    }
  }

  // --- CT roles
  setupCT() {
    const sim = this.sim, t = sim.time;
    const bots = shuffle(this.members());
    const n = bots.length;
    const kind = this.roundKind();
    const groupBuy = BOT_TUNING.ctRoam && this.tac() >= 1 && n >= 2 && (kind === 'eco' || kind === 'force') && Math.random() < BOT_TUNING.ctRoamP;
    let layout = n >= 5 ? ['A', 'A', 'B', 'B', 'mid'] : n === 4 ? (Math.random() < 0.5 ? ['A', 'A', 'B', 'mid'] : ['A', 'B', 'B', 'mid'])
      : n === 3 ? ['A', 'B', 'mid'] : n === 2 ? ['A', 'B'] : ['mid'];
    if (n >= 5 && Math.random() < 0.15) layout = Math.random() < 0.5 ? ['A', 'A', 'A', 'B', 'mid'] : ['A', 'B', 'B', 'B', 'mid'];
    // the round's strategy, drawn from a weighted pool shaped by the economy and by what the Ts have been doing lately
    const style = BOT_TUNING.ctVariety && BOT_TUNING.ctStyles && this.tac() >= 1 ? this.pickStyle(n) : (this.tac() < 1 && this.buyInfo && this.buyInfo.mode === 'eco' ? 'ecoSave' : 'default');
    this.style = style; this.gather = null;
    { const m = memOf(sim); m.styles[style] = (m.styles[style] || 0) + 1; }
    if (n >= 4) {
      if (style === 'stackA') layout = n >= 5 ? ['A', 'A', 'A', 'B', 'mid'] : ['A', 'A', 'A', 'B'];
      else if (style === 'stackB') layout = n >= 5 ? ['A', 'B', 'B', 'B', 'mid'] : ['A', 'B', 'B', 'B'];
      else if (style === 'midAggro') layout = n >= 5 ? ['A', 'A', 'B', 'mid', 'mid'] : ['A', 'B', 'mid', 'mid'];
      else if (style === 'allMid') layout = n >= 5 ? ['mid', 'mid', 'mid', 'A', 'B'] : ['mid', 'mid', 'A', 'B'];
    }
    for (let i = layout.length; i < bots.length; i++) layout.push(pick(['A', 'B']));   // (round3_fix: was `i = n`, which never ran: a 6th CT bot got no area and freeHold threw)
    // AWPers take the long angles (A or mid) first
    const awp = (q) => q.inv[1] && WEAPONS[q.inv[1].id] && WEAPONS[q.inv[1].id].type === 'sniper';
    bots.sort((a, b) => awp(b) - awp(a));
    if (BOT_TUNING.sniper) bots.sort((a, b) => (awp(b) && b.id === this.sniperId) - (awp(a) && a.id === this.sniperId));   // (the team's sniper picks first)
    if (BOT_TUNING.awpMid && n === 4 && adv(this.skill()) && awp(bots[0]) && bots[0].id === this.sniperId && !layout.includes('mid')) { layout = layout.slice(); layout[layout.lastIndexOf(style === 'stackB' ? 'B' : 'A')] = 'mid'; }   // (four of us, a stacked site: he still has Mid)
    if (BOT_TUNING.sniper && this.tac() >= 1 && bots.length && awp(bots[0]) && layout[0] !== 'mid' && Math.random() < (BOT_TUNING.sniperPlay ? 0.8 : 0.5)) { const m = layout.indexOf('mid'); if (m > 0) { layout = layout.slice(); layout[m] = layout[0]; layout[0] = 'mid'; } }   // (the sniper: Mid or Long, the wide lanes)
    if (BOT_TUNING.buySmart && this.tac() >= 1) this.buyAreas(bots, layout, awp);
    if (kind === 'pistol' && BOT_TUNING.buyPistol && this.tac() >= 1) {   // (pistolAnchor: the man with the Dual Berettas is the first one on B, its anchor)
      const i = bots.findIndex(q => q.inv[2] && q.inv[2].id === 'elite'), j = layout.indexOf('B');
      if (i >= 0 && j >= 0) { [bots[i], bots[j]] = [bots[j], bots[i]]; bump('buy2.anchorB'); }
    }
    // the long blocker (chosen with the buy: it carries the incendiary) takes an A slot; needs a second A player
    const bi = this.buyInfo, B = TACTICS.ctPlan.block;
    let blockId = 0;
    const lcn = groupBuy ? null : this.pickLong(bots, layout, style, awp, bi);   // null also keeps the legacy blocker out of a group buy
    if (lcn !== undefined) { /* the Long holders (or none: a poor / passive round) replace the old 12-18 s blocker */ } else if (style === 'ecoSave' || style === 'allMid' || style === 'stackB') { /* no long blocker */ } else if (BOT_TUNING.ctPlan && BOT_TUNING.ctBlock && n >= 3 && layout.filter(a => a === 'A').length >= 2) {
      blockId = bi && bi.blocker && bots.some(q => q.id === bi.blocker && !awp(q)) ? bi.blocker : 0;
      // (when the buy already ran it chose, or declined, a blocker: only roll here without a buy plan / in pistol rounds)
      if (!blockId && (style === 'longPush' || (!(bi && bi.mode !== 'pistol') && Math.random() < (n >= 4 ? 0.2 : 0.1)))) { const c = bots.filter(q => !awp(q)); if (c.length) blockId = pick(c).id; }
      const bx = bots.findIndex(q => q.id === blockId);
      if (bx >= 0 && layout[bx] !== 'A') {
        const j = layout.findIndex((a, k) => a === 'A' && !(k === 0 && awp(bots[0])));
        if (j >= 0) [layout[bx], layout[j]] = [layout[j], layout[bx]]; else blockId = 0;
      }
    }
    // per-bot aggression (0 = holds, 1 = pushes / flanks): varies every round, shifted by the economy
    const mode = bi ? bi.mode : 'full', shift = (mode === 'eco' ? -0.25 : mode === 'force' ? 0.05 : mode === 'half' ? -0.05 : 0.1) + (style === 'ecoSave' ? -0.3 : style === 'midAggro' || style === 'allMid' || style === 'longPush' ? 0.2 : 0);
    const used = new Set(), lcDone = [];
    if (bots.length && awp(bots[0])) { const want = Math.random() < (BOT_TUNING.awpMid && adv(this.skill()) && bots[0].id === this.sniperId ? 0.1 : 0.6) ? 'A' : 'mid', j = lcn ? layout.findIndex((a, k) => a === want && !lcn.idx.has(k)) : layout.indexOf(want); if (j >= 0) [layout[0], layout[j]] = [layout[j], layout[0]]; }
    { const fixed = new Set(lcn ? lcn.idx : []);
      bots.forEach((q, i) => { if (q.id === blockId || (i === 0 && awp(q))) fixed.add(i); });
      this.splitKits(bots, layout, fixed); }
    bots.forEach((q, i) => {
      const area = layout[i];
      const isBlk = q.id === blockId && area === 'A';
      const lcSpot = lcn && lcn.spots.get(q.id), isLong = !!lcSpot && area === 'A';
      const anchor = !isBlk && !isLong && !bots.slice(0, i).some(o => { const r = this.roles.get(o.id); return r.home === area && r.anchor; });
      const role = { area, home: area, anchor, hold: null, peek: null, peekUntil: 0, aggr: Math.max(0, Math.min(1, Math.random() + shift)) };
      if (isBlk) role.block = { pos: B.pos, watch: B.watch, until: t + rnd(12, 18) * TK, thrown: false, done: false, tries: 0 };
      if (isLong) { role.block = { long: true, second: q.id !== lcn.main, name: lcSpot.name, pos: lcSpot.pos, watch: lcSpot.watch, via: null, until: Infinity, thrown: true, done: false, tries: 0, arrived: 0, hits: 0, door: !!BOT_TUNING.ctLongDoors }; lcDone.push(q.id); }
      role.hold = this.freeHold(area, used, awp(q), false);
      this.roles.set(q.id, role);
    });
    if (lcDone.length) {
      this.lng = { t0: t, ids: new Set(lcDone), gave: null, gaveN: 0, dead: null, contact: 0, lastContact: -99, callAt: -99, nextRot: t + 6, rotN: 0, retakeN: 0, util: new Map() };
      bump('long.assigned'); bump('long.assigned.' + this.roundKind()); if (lcDone.length > 1) bump('long.second');
      if (BOT_TUNING.ctLongDoors) { bump('long.doors.assigned', lcDone.length); for (const id of lcDone) bump('long.doors.spot.' + this.roles.get(id).block.name); }
    } else if (lcn) bump('long.noPlan.slot');
    if (BOT_TUNING.awpHoldCT && this.tac() >= 1) {   // (batch B: the CT AWPer may hold Long A / the Mid Doors lane; the Mid one steps back while Mid is smoked, see objectiveCT)
      for (const q of bots) {
        if (!awp(q)) continue;
        const r = this.roles.get(q.id), opts = CT_AWP[r.area];
        if (!opts || r.block) continue;
        if (Math.random() < (BOT_TUNING.sniper ? 0.85 : r.area === 'A' ? 0.35 : 0.5)) { r.hold = pick(opts); bump('awpHoldCT.pick.' + r.hold.name); }
      }
    }
    this.assignJobs(bots, style, awp);
    // early picks: 0-2 players take an aggressive angle for the first 15-25 s (more when the team is feeling bold)
    const meanAg = bots.reduce((s, q) => s + this.roles.get(q.id).aggr, 0) / Math.max(1, bots.length);
    const th0 = 0.55 - 0.3 * meanAg;
    const r = Math.random(), k = !BOT_TUNING.peeks || style === 'ecoSave' || this.antiEco() ? 0 : r < th0 ? 0 : r < th0 + 0.45 ? 1 : 2;
    const cand = shuffle(bots.slice());
    let given = 0;
    const takenPk = new Set(), takenArea = {};
    for (const q of cand) {
      if (given >= k) break;
      const role = this.roles.get(q.id);
      if (role.block || role.peek || (role.job && role.job.kind !== 'hold')) continue;
      const isAwp = awp(q);
      const opts = TACTICS.peeks.filter(pk => pk.area === role.area && !takenPk.has(pk.name) && (isAwp ? pk.awp : pk.rifle));
      if (!opts.length || (takenArea[role.area] || 0) >= 1) continue;
      // never send a lone site player off the site
      // (the long blocker is already off the site: it does not count as a defender)
      if (role.area !== 'mid' && bots.filter(o => { const r = this.roles.get(o.id); return r.home === role.area && !r.block; }).length < 2) continue;
      const pk = pick(opts);
      takenPk.add(pk.name); takenArea[role.area] = 1;
      role.peek = pk; role.peekUntil = t + rnd(12, 20) * TK;
      given++; BOT_STATS.peeks++;
    }
    const nh = this.tac() >= 1 && !this.hasHuman();
    if (nh && BOT_TUNING.pistolMid && kind === 'pistol' && this.setupPistolMid(this.pmOrder(bots))) { /* the whole team plays the Mid 5v5 */ }
    else if (groupBuy) this.setupRoam(bots, kind);
    else if (BOT_TUNING.rushPlays) this.rushCT(bots, awp);
    if (TACTICS.outpost) this.planOutpost(bots, style, kind, awp);
    this.planEarlyUtil(bots, style);
  }
  // what the team could afford this round (pistol / eco / force / full)
  // a human on the team: the bots back the human up instead of running a team plan of their own
  hasHuman() { return BOT_TUNING.humanIntel && this.members(false).some(q => !q.brain); }
  roundKind() { const bi = this.buyInfo; return bi ? bi.mode : this.sim.pistolRound() ? 'pistol' : 'full'; }
  weighted(pool, w) { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; } return pool[pool.length - 1]; }
  // Eco / pistol rounds (nothing to lose): instead of the default split, most of the team does one aggressive group play
  // (TACTICS.rush.CT) chosen from a pool weighted by where the Ts went lately: a Mid / Long / tunnels push for a
  // close fight (and the guns that drop), or a stack on one site's close angles. Pistol rounds send 2-3 to contest.
  rushCT(bots, awp) {
    const kind = this.roundKind(), n = bots.length, t = this.sim.time, plays = (TACTICS.rush || {}).CT;
    const pr = (kind === 'eco' ? 0.75 : kind === 'pistol' ? 0.3 : 0) * (this.tac() >= 1 ? 1 : 0.5);
    if (!plays || n < 2 || Math.random() >= pr) return;
    if (BOT_TUNING.humanIntel && this.members(false).some(q => !q.brain)) return;   // a human CT on the team: the bots back the human up instead
    const m = memOf(this.sim), tot = m.hist.A + m.hist.B + m.hist.mid + 1e-6;
    // pistols against rifles win up close: an eco mostly stacks close angles; a pistol round contests Mid / Long early
    const pool = plays.filter(pl => kind !== 'pistol' || (pl.kind === 'push' && pl.area !== 'B'));
    const play = this.weighted(pool, pool.map(pl => pl.w * (0.6 + 1.2 * (m.hist[pl.mem] || 0) / tot) * (kind === 'eco' ? (pl.kind === 'ambush' ? 1.6 : pl.area === 'mid' ? 1 : 0.4) : 1)));
    let k = kind === 'pistol' ? Math.min(n, Math.random() < 0.6 ? 2 : 3) : n <= 4 || Math.random() < 0.6 ? n : Math.max(3, n - 2);
    if (n - k === 1) k = n;   // never leave one player on his own
    const grp = bots.slice().sort((a, b) => awp(a) - awp(b)).slice(0, k);
    grp.forEach((q, i) => {
      const r = this.roles.get(q.id);
      r.rush = { name: play.name, kind: play.kind, area: play.area, pos: play.spots[i % play.spots.length], watch: play.watch, t0: t, until: t + (play.kind === 'push' ? rnd(28, 38) : 1e9) };
      r.peek = null; r.job = null; r.fake = null; r.block = null;
      if (play.kind === 'ambush') { r.area = play.area; r.anchor = false; }
    });
    // the ones left behind stay together too
    const rest = bots.filter(q => !grp.includes(q)), ra = rest.length >= 2 ? this.roles.get(rest[0].id).area : null, used = new Set();
    if (ra) for (const q of rest) { const r = this.roles.get(q.id); if (r.area !== ra) { r.area = r.home = ra; r.hold = this.freeHold(ra, used, awp(q), false); } }
    this.rush = { play, ids: new Set(grp.map(q => q.id)) };
    this.style = 'rush';
    BOT_STATS.rush = BOT_STATS.rush || {}; BOT_STATS.rush['CT ' + kind + ' ' + play.name] = (BOT_STATS.rush['CT ' + kind + ' ' + play.name] || 0) + 1;
  }
  // T eco / pistol (and some force buys): a grouped rush down one route, or Mid control first then a split to both sites
  rushT(bots) {
    const kind = this.roundKind(), plays = (TACTICS.rush || {}).T;
    const nh = this.tac() >= 1;
    if (nh && BOT_TUNING.pistolMid && kind === 'pistol' && bots.length >= 2 && this.setupPistolMid(this.pmOrder(bots))) return;   // (run 3: the whole team to Mid)
    const eco = nh && BOT_TUNING.ecoGroup && kind === 'eco';   // (run 3: always, one route / one site, no lurker / fake / split)
    const pr = eco ? 1 : (kind === 'eco' ? 0.8 : kind === 'pistol' ? 0.5 : kind === 'force' ? 0.45 : 0) * (nh ? 1 : 0.5);
    if (!plays || bots.length < 2 || Math.random() >= pr) return;
    const pool = eco ? plays.filter(pl => pl.routes.length === 1) : plays;
    const play = this.weighted(pool, pool.map(pl => pl.w));
    this.assignRushT(bots, play, kind);
  }
  assignRushT(bots, play, kind) {
    const P = this.plan;
    const eco = this.tac() >= 1 && BOT_TUNING.ecoGroup && kind === 'eco';
    P.site = P.cur = play.site || pick(['A', 'B']); P.style = 'rush'; P.switchAt = Infinity; P.rush = play.name;
    const c4 = bots.find(q => q.c4), split = play.routes.length > 1;
    let k = 0;
    for (const q of bots) {
      const r = this.roles.get(q.id);
      const gi = !split ? 0 : q === c4 ? (P.site === 'A' ? 0 : 1) : k++ % 2;   // (the bomb goes with the group heading for the plant)
      r.route = ((P.site === 'B' && play.b) || play.routes[gi]).slice(); r.lurk = null; r.rush = true; r.grp = gi;
      if (eco) r.eco = true;
      q.brain.startDelay = rnd(0, 0.4);
    }
    if (eco) { P.rotated = true; bump('ecoGroup.rounds'); }
    BOT_STATS.tPlans['rush ' + kind + ' ' + play.name] = (BOT_STATS.tPlans['rush ' + kind + ' ' + play.name] || 0) + 1;
  }
  // T bait (run 4, tBait; Normal / Hard, full-buy rounds only, about 25% of them): one T (two with five alive; never the C4 carrier or an AWPer) plays the other
  // site as bait - walks to its entry, spends utility on the usual CT spots, takes a fight - while the real group waits at its last via-point. At 20-26 s the
  // team reads the CT reaction (BT.holdAt): CTs on the bait site -> the group commits, the baiter(s) rejoin; the CTs ignored it and stack the real site ->
  // the whole team rotates to the bait site (only with 45+ s left); no information -> the real site at 28 s.
  planBait(bots, style) {
    const P = this.plan;
    if (P.rush || style === 'fake' || this.roundKind() !== 'full' || bots.length < 4 || this.members(false).length !== bots.length) return;
    if (Math.random() >= (BOT_TUNING.baitP !== undefined ? BOT_TUNING.baitP : 0.25)) return;
    const real = P.cur, other = real === 'A' ? 'B' : 'A', routes = TACTICS.routes[other];
    const awp = (q) => (q.inv[1] && WEAPONS[q.inv[1].id] && WEAPONS[q.inv[1].id].type === 'sniper');
    const cand = bots.filter(q => !q.c4 && !awp(q) && !(this.roles.get(q.id) || {}).lurk);
    const n = bots.length >= 5 ? 2 : 1;
    if (cand.length < n) return;
    const sc = (q) => (q.nades.smokegrenade > 0 ? 1 : 0) + (q.nades.molotov > 0 ? 1 : 0) + (q.nades.flashbang > 0 ? 0.5 : 0) + Math.random() * 0.7;
    const baiters = cand.sort((a, b) => sc(b) - sc(a)).slice(0, n);
    const route = this.weighted(routes, routes.map(x => x.w));
    P.bait = { site: other, ids: new Set(baiters.map(q => q.id)), holdAt: rnd(20, 26), decided: false, out: null, dead: new Set(), counted: false };
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (P.bait.ids.has(q.id)) { r.route = route.via.slice(); r.lurk = null; r.bait = { site: other, pos: route.via[route.via.length - 1], util: 0, nextUtil: 0, fails: 0, fought: 0, leaveAt: 0 }; }
      else if (r.route && r.route.length) r.bw = r.route[r.route.length - 1];
    }
    bump('bait.start'); bump('bait.baiters', n);
  }
  // the read at 20-26 s (called from evaluateT every 0.25 s until it has decided)
  baitRead(BT) {
    const P = this.plan, sim = this.sim, t = sim.time, el = t - sim.liveStart, real = P.cur;
    for (const id of BT.ids) {
      const q = sim.players.get(id);
      if (q && !q.alive && !BT.dead.has(id)) {
        BT.dead.add(id); bump('bait.died');
        if (!this.members().some(m => !BT.ids.has(m.id) && dist2(m.pos.x, m.pos.z, q.pos.x, q.pos.z) < 25)) bump('bait.diedAlone');
      }
    }
    if (sim.bomb) { BT.decided = true; BT.out = BT.out || 'planted'; return; }
    // (idleT: every baiter is dead - there is nobody left to read the CTs from, the group waits for nothing: it commits to the real site now)
    const allDead = BOT_TUNING.idleT && BT.ids.size > 0 && BT.dead.size >= BT.ids.size;
    // (round3_fix, baitDropped: the C4 lies on the floor (the carrier died) or nobody but the baiters / the lurker is left of the committed group - nothing left to wait for)
    let lost = false;
    if (BOT_TUNING.baitDropped && this.tac() >= 1 && el < BT.holdAt) {
      lost = sim.drops.some(d => d.kind === 'c4') || !this.members(false).some(m => !BT.ids.has(m.id) && !(this.roles.get(m.id) || {}).lurk);
    }
    if (el < BT.holdAt && !allDead && !lost) return;
    const pb = this.pressure(BT.site, 12), pr = this.pressure(real, 12);
    let out = null;
    if (allDead && el < BT.holdAt) { out = 'real'; bump('bait.allDead'); }
    else if (lost) { out = 'real'; bump('bait.lost'); }
    else if (pb.n >= 2 || pb.p >= 2.2) out = 'real';   // the CTs came to the bait (or the baiter met several of them)
    else if (pr.n >= 2 && pb.p < 1 && sim.phaseEnd - t > 45) out = 'rotate';   // the CTs ignored it and stack the real site
    else if (el >= 28) out = 'real';
    if (!out) return;
    BT.decided = true; BT.out = out;
    const via = (TACTICS.routes[real][0] || {}).via;
    if (out === 'real') {
      for (const id of BT.ids) { const q = sim.players.get(id), r = this.roles.get(id); if (q && q.alive && r && r.bait) { r.bait = null; r.route = via ? via.slice() : []; bump('bait.rejoin'); } }
      bump('bait.read.real');
    } else {
      P.cur = BT.site; P.rotated = true;
      for (const r of this.roles.values()) { r.route = []; r.lurk = null; r.bw = null; r.bait = null; }
      bump('bait.read.rotate'); BOT_STATS.tRotates = (BOT_STATS.tRotates || 0) + 1;
    }
  }
  // ---- bot rework run 3 (Normal / Hard; Easy plays none of these team plans) -----------------------------------------------------
  // Pistol rounds (pistolMid): BOTH teams send all five to Mid for a 5v5 to take picks. Stage 1 = hold spots (T around the Top Mid corner, CT at
  // Mid Doors / CT Mid), stage 2 = push spots once the group is in place (or after goAfter s). The fight ends (pmEnd) when it has settled
  // (8 s quiet after the first contact), 25 s after the first contact / 40 s into the round, when we are 2+ players down (fall-back) or on the
  // plant; then the winners play on: the Ts split / continue to the site (pmRouteT), the CTs go back to both sites (pmRelayout).
  setupPistolMid(bots) {
    const sim = this.sim, t = sim.time, D = (TACTICS.pistolMid || {})[this.team];
    if (!D || bots.length < 2 || Math.random() >= BOT_TUNING.pistolMidP) return false;
    this.pm = { t0: t, stage: 1, fought: 0, lastC: 0, done: false, arrived: 0 };
    if (this.team === 'CT') {
      bots.forEach((q, i) => {
        const r = this.roles.get(q.id);
        r.rush = { name: 'Pistol Mid', kind: 'pm', area: 'mid', slot: i, t0: t, until: 1e9 };
        r.peek = null; r.job = null; r.fake = null; r.block = null; r.roam = null;
      });
      this.rush = { play: { name: 'Pistol Mid' }, ids: new Set(bots.map(q => q.id)) };
      this.style = 'rush';
      BOT_STATS.rush = BOT_STATS.rush || {}; BOT_STATS.rush['CT pistol Pistol Mid'] = (BOT_STATS.rush['CT pistol Pistol Mid'] || 0) + 1;
    } else {
      const P = this.plan;
      P.site = P.cur = sim.plan.site; P.style = 'rush'; P.switchAt = Infinity; P.rush = 'Pistol Mid'; P.rotated = true;
      bots.forEach((q, i) => {
        const r = this.roles.get(q.id);
        r.route = D.via.slice(); r.lurk = null; r.rush = true; r.grp = 0; r.pm = { slot: i };
        q.brain.startDelay = rnd(0, 0.4);
      });
      BOT_STATS.tPlans['rush pistol Pistol Mid'] = (BOT_STATS.tPlans['rush pistol Pistol Mid'] || 0) + 1;
    }
    bump('pistolMid.' + this.team);
    return true;
  }
  // the spot a pistol-Mid bot of this slot stands on right now (null once the fight is over)
  pmSpot(slot) {
    const PM = this.pm, D = (TACTICS.pistolMid || {})[this.team];
    if (!PM || PM.done || !D) return null;
    const l = PM.stage === 1 ? D.hold : D.push;
    return l[slot % l.length];
  }
  pmEval() {
    const PM = this.pm;
    if (!PM || PM.done) return;
    const sim = this.sim, t = sim.time, el = t - sim.liveStart, D = TACTICS.pistolMid, S = D[this.team];
    if (sim.bomb) return this.pmEnd('bomb');
    const ms = this.members(false), mine = ms.length, en = this.aliveEnemies();
    if (!mine || !en) return;
    let lastC = 0;
    for (const c of this.contacts) if (c.id && c.kind !== 'step' && c.zone && D.zones.includes(c.zone.name) && c.t > lastC) lastC = c.t;
    if (lastC) { if (!PM.fought) { PM.fought = lastC; bump('pistolMid.contact'); } PM.lastC = lastC; }
    if (PM.stage === 1) {
      let near = 0;
      for (const q of ms) if (S.hold.some(h => dist2(q.pos.x, q.pos.z, h[0], h[1]) < 6)) near++;
      if (near && !PM.arrived) PM.arrived = t;
      if (t - PM.t0 > S.goAfter || (this.team === 'T' && near >= mine && t - PM.arrived > 2)) { PM.stage = 2; PM.stageAt = t; bump('pistolMid.push.' + this.team); }
    }
    if (PM.fought) {
      if (mine + 2 <= en) return this.pmEnd('outnumbered');
      if (t - PM.fought > 25) return this.pmEnd('time');
      if (t - PM.lastC > 8 && t - PM.fought > 8) return this.pmEnd('settled');
    } else if (el > 40) return this.pmEnd('time');
  }
  pmEnd(reason) {
    const PM = this.pm;
    if (!PM || PM.done) return;
    PM.done = true; bump('pistolMid.end.' + reason);
    if (reason === 'outnumbered') bump('pistolMid.fallback');
    const bots = this.members();
    for (const q of bots) { const r = this.roles.get(q.id); if (!r) continue; if (r.rush && r.rush.kind === 'pm') r.rush = null; r.pm = null; }
    if (reason === 'bomb') return;
    if (this.team === 'CT') this.pmRelayout(bots); else this.pmRouteT(bots, reason);
  }
  // CT after the Mid fight: survivors take the sites again, nearest first (2 + 2 (+ the Mid player), 3: A / Mid / B, 2: A / B)
  pmRelayout(bots) {
    const n = bots.length;
    if (!n) return;
    const nA = n >= 4 ? 2 : n >= 2 ? 1 : 0, nB = nA, cA = center(SITES.A), cB = center(SITES.B);
    const key = (q) => dist2(q.pos.x, q.pos.z, cA[0], cA[1]) - dist2(q.pos.x, q.pos.z, cB[0], cB[1]);
    const by = bots.slice().sort((a, b) => key(a) - key(b));
    const used = { A: new Set(), B: new Set(), mid: new Set() }, seen = {};
    by.forEach((q, i) => {
      const r = this.roles.get(q.id), area = i < nA ? 'A' : i >= n - nB ? 'B' : 'mid';
      r.area = r.home = area; r.rotated = false; r.support = null; r.fall = null; r.peek = null; r.job = null; r.fake = null; r.flank = null; r.humanFor = null;
      r.anchor = !seen[area]; seen[area] = 1;
      r.hold = this.freeHold(area, used[area], false, false);
    });
    bump('pistolMid.relayout');
  }
  // T after the Mid fight: the Mid-fight pincer (A via the Catwalk / Short, B via the Mid Doors), the bomb carrier with the group that heads for
  // the plant; one group towards the real site when we are outnumbered
  pmRouteT(bots, reason) {
    const P = this.plan, play = ((TACTICS.rush || {}).T || []).find(pl => pl.name === 'Mid fight');
    if (!P || !play || !bots.length) return;
    const split = reason !== 'outnumbered' && bots.length >= 3, c4 = bots.find(q => q.c4);
    let k = 0;
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (!r) continue;
      const gi = !split ? (P.site === 'A' ? 0 : 1) : q === c4 ? (P.site === 'A' ? 0 : 1) : k++ % 2;
      r.route = ((P.site === 'B' && play.b) || play.routes[gi]).slice(2); r.grp = gi;   // (the first two via points are the way into Mid: passed)
    }
    bump('pistolMid.routeT' + (split ? 'Split' : 'One'));
  }
  // CT budget rounds open in squads. The side squad stays closer to its site on a force buy.
  setupRoam(bots, kind) {
    const sim = this.sim, D = TACTICS.roam;
    const m = memOf(sim);
    const wA = m.hist.A + 1, wB = m.hist.B + 1, flank = Math.random() < wA / (wA + wB) ? 'long' : 'tun';
    const fromSide = bots.slice().sort((a, b) => flank === 'long' ? b.pos.x - a.pos.x : a.pos.x - b.pos.x);
    const sideCount = bots.length >= 4 ? Math.floor(bots.length / 2) : 0;
    const groups = [{ legs: D.mid.legs, i: 0, dir: 1, at: 0, dwell: 2, ids: fromSide.slice(sideCount).map(q => q.id) }];
    if (sideCount) {
      const legs = kind === 'force' ? D[flank].legs.slice(0, 2) : D[flank].legs;
      groups.push({ legs, i: 0, dir: 1, at: 0, dwell: 2, ids: fromSide.slice(0, sideCount).map(q => q.id) });
    }
    for (const g of groups) g.ids.forEach((id, slot) => {
      const r = this.roles.get(id);
      r.roam = { g, slot, gv: -1 };
      r.peek = null; r.job = null; r.fake = null; r.block = null; r.rush = null;
    });
    this.roam = { ended: false, groups, site: null };
    this.style = 'roam';
    { const mm = memOf(sim); mm.styles.roam = (mm.styles.roam || 0) + 1; }
    bump('ctRoam.rounds'); bump('ctRoam.' + kind); bump('ctRoam.groups', groups.length);
  }
  roamEval() {
    const R = this.roam;
    if (!R || R.ended) return;
    const sim = this.sim, t = sim.time, el = t - sim.liveStart;
    if (sim.bomb) return this.roamEnd('plant');
    if (el > 70) return this.roamEnd('time');
    for (const g of R.groups) {
      g.ids = g.ids.filter(id => sim.players.get(id)?.alive && this.roles.get(id)?.roam?.g === g);
      if (g.cover && t >= g.cover.until) { g.cover = null; g.at = 0; }
    }
    R.groups = R.groups.filter(g => g.ids.length);
    if (R.groups.reduce((count, g) => count + g.ids.length, 0) < 2) return this.roamEnd('alive');
    // A survivor joins the other squad after losing their partner.
    const alone = R.groups.find(g => g.ids.length === 1);
    if (alone && R.groups.length > 1) {
      const g = R.groups.find(other => other !== alone), id = alone.ids[0];
      this.roles.get(id).roam.g = g;
      g.ids.push(id);
      g.ids.forEach((mate, slot) => { this.roles.get(mate).roam.slot = slot; });
      R.groups = R.groups.filter(other => other !== alone);
    }
    if (el < 4 || R.site) return;
    if (BOT_TUNING.ctRoamHit && adv(this.skill())) for (const s of ['A', 'B']) {
      const c = center(SITES[s]), n = this.joinFoes(s, 5), near = (x, z) => dist2(x, z, c[0], c[1]) < 24 * MK;
      const died = this.deaths.some(d => d.by && t - d.t < 5 && near(d.x, d.z)), nades = this.coverIntel[s].filter(k => k.nade !== undefined && t - k.t < 5).length;
      if (!(n >= 2 || (n >= 1 && (died || nades >= 2)))) continue;
      this.roamEnd('hit'); bump('ctRoam.hit.' + s);
      this.rotate(s, n, false);
      return;
    }
    // Respond to enemies seen on a site by moving the squads together.
    for (const s of ['A', 'B']) {
      const zones = TACTICS.staging[s].zones;
      const seen = [...this.recentEnemies(5)].filter(c => (c.kind === 'see' || c.kind === 'hit') && zones.includes(c.zone?.name));
      if (seen.length < 2) continue;
      R.site = s;
      R.groups.forEach((g, i) => { g.legs = [TACTICS.roam.defend[s][i]]; g.i = 0; g.at = 0; g.cover = null; });
      bump('ctRoam.respond.' + s);
      break;
    }
  }
  roamEnd(reason) {
    const R = this.roam;
    if (!R || R.ended) return;
    R.ended = true;
    let n = 0;
    for (const q of this.members()) { const r = this.roles.get(q.id); if (r && r.roam) { r.roam = null; n++; } }
    bump('ctRoam.end.' + reason, Math.max(1, n));
  }

  // weighted strategy pool; poor economy -> mostly the passive save-and-retake style; the opponent memory tilts the stacks
  pickStyle(n) {
    const m = memOf(this.sim), tot = m.hist.A + m.hist.B + 1e-6, fa = m.hist.A / tot, fb = m.hist.B / tot;
    const mode = this.buyInfo ? this.buyInfo.mode : 'full', eco = mode === 'eco', big = n >= 5;
    const w = {
      default: 40, stackA: big || n === 4 ? 5 + 14 * fa : 0, stackB: big || n === 4 ? 5 + 14 * fb : 0,
      midAggro: eco || n < 4 ? 0 : 12, longPush: eco || n < 4 ? 0 : 8, tunnels: eco || n < 4 ? 0 : 7, fake: n < 3 ? 0 : 6,
      ecoSave: eco ? 70 : mode === 'force' ? 6 : 0,
      allMid: eco || n < 4 ? 0 : 2.5, doubleLong: eco || !big ? 0 : 2.5, bwindow: eco || n < 4 ? 0 : 2,
    };
    if (eco) w.default = 20;
    if (this.antiEco()) { w.midAggro = w.longPush = w.tunnels = w.allMid = w.bwindow = w.fake = w.doubleLong = 0; bump('econ.antiEcoCT'); }   // (run 4: no pushes against a probable eco)
    let s = 0; for (const k in w) s += w[k];
    let r = Math.random() * s;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'default';
  }
  // style-specific tasks + the Mid player's job (so Mid is something to do, not a corner to stand in)
  assignJobs(bots, style, awp) {
    const t = this.sim.time, F = TACTICS.ctPlan.midForward;
    const usedF = new Set();
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (r.home !== 'mid' || !BOT_TUNING.ctVariety || !BOT_TUNING.ctMidJob || this.tac() < 1) continue;
      let kind;
      if (style === 'ecoSave' || this.antiEco()) kind = 'hold';
      else if (style === 'midAggro' || style === 'allMid') kind = 'take';
      else { const x = Math.random(); kind = x < 0.35 ? 'take' : x < 0.65 ? 'jiggle' : x < 0.8 ? 'hold' : 'info'; }
      if (awp(q) && kind === 'take') kind = 'jiggle';   // AWPers don't run into Mid
      const free = F.filter(f => !usedF.has(f)); const f = pick(free.length ? free : F); usedF.add(f);
      r.job = { kind, pos: f.pos, watch: f.watch, until: 0, next: 0, arrivedAt: 0 };
      if (kind === 'info') { const pk = TACTICS.peeks.find(p => p.name === WAYS.mid); if (pk) { r.peek = pk; r.peekUntil = t + rnd(12, 20) * TK; } }
    }
    const pkOf = (name) => TACTICS.peeks.find(p => p.name === name);
    const siteBots = (a) => bots.filter(q => { const r = this.roles.get(q.id); return r.home === a && !r.block; });
    if (style === 'longPush' || style === 'doubleLong') {
      const A = siteBots('A'), pk = pkOf(WAYS.pushA), n = style === 'doubleLong' ? 2 : 1;
      if (pk && A.length >= 2) for (const q of A.filter(q => !awp(q)).slice(-n)) { const r = this.roles.get(q.id); r.peek = pk; r.peekUntil = t + rnd(10, 16) * TK; }
    } else if (style === 'tunnels') {
      const B = siteBots('B'), pk = pkOf(WAYS.mainB);
      if (pk && B.length >= 2) { const q = B.filter(q => !awp(q))[B.length - 1]; if (q) { const r = this.roles.get(q.id); r.peek = pk; r.peekUntil = t + rnd(12, 20) * TK; } }
    } else if (style === 'bwindow') {
      const B = siteBots('B'), S = TACTICS.ctPlan.surprise?.bwindow;
      if (S && B.length >= 2) { const q = B[B.length - 1], r = this.roles.get(q.id); r.peek = { name: 'B Window', area: 'B', pos: S.pos, watch: S.watch, rifle: true }; r.peekUntil = t + rnd(8, 14) * TK; }
    } else if (style === 'fake') {
      const q = pick(bots), r = this.roles.get(q.id);
      if (r.home !== 'mid' && siteBots(r.home).length < 2) { /* would empty its site */ }
      else if (!r.block && !r.job) { const other = r.home === 'A' ? 'B' : r.home === 'B' ? 'A' : pick(['A', 'B']); r.fake = { at: t + rnd(16, 30) * TK, until: t + rnd(26, 40) * TK, hold: this.freeHold(other, new Set(), false, true) }; }
      else if (r.job && r.job.kind !== 'take') { const other = pick(['A', 'B']); r.fake = { at: t + rnd(16, 30) * TK, until: t + rnd(26, 40) * TK, hold: this.freeHold(other, new Set(), false, true) }; }
    }
  }
  freeHold(area, used, awp, rot) {
    // the extra angles are a minority pick (they are weaker than the classic holds)
    const useExtra = BOT_TUNING.extraHolds && Math.random() < BOT_TUNING.extraP;
    const list = useExtra ? HOLDS[area] : HOLDS[area].filter(h => !h.extra);
    let opts = list.filter(h => !used.has(h) && (awp || !h.awpOnly));
    if (!opts.length) opts = list;
    let pref = opts.filter(h => (!awp || h.awp) && (!rot || h.rot));
    if (!pref.length && rot) pref = opts.filter(h => h.rot);
    let h;
    const list2 = pref.length ? pref : opts;
    if (BOT_TUNING.laneHold && LANES[area] && list2.length > 1) {
      // prefer spots exposed to fewer entries (a sliver, not the open site) and a lane no teammate's spot faces yet
      const taken = new Set();
      for (const u of used) { const l = holdLanes(area, u)[0]; if (l) taken.add(l.L.name); }
      const mates = coopOn(this.skill(), 'pair') ? [...used].filter(u => HOLDS[area].includes(u)) : [], pair = mates.length > 0;   // (coop: next to a mate's hold, in view of it)
      const w = list2.map(c => { const ls = holdLanes(area, c); return (ls.length > 1 ? 1 / (1 + 0.7 * (ls.length - 1)) : 1) * (ls[0] && !taken.has(ls[0].L.name) ? 1.6 : 1) * (pair ? (mates.some(u => holdPair(u, c)) ? 2.5 : 0.7) : 1); });
      list2.forEach((c, i) => { if (c.p) w[i] *= c.p; });   // (a place that is held more often than the others)
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      h = list2[list2.length - 1];
      for (let i = 0; i < list2.length; i++) { r -= w[i]; if (r <= 0) { h = list2[i]; break; } }
    } else h = pick(list2);
    used.add(h);
    return h;
  }
  roleOf(p, idx) {
    let r = this.roles.get(p.id);
    if (!r) {
      const area = ['A', 'B', 'A', 'B', 'mid'][idx % 5];
      r = { area, home: area, anchor: false, hold: pick(HOLDS[area]), peek: null, peekUntil: 0, aggr: Math.random() };
      this.roles.set(p.id, r);
    }
    return r;
  }

  evaluateCT() {
    const sim = this.sim, t = sim.time;
    const bomb = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    this.pmEval(); this.roamEval(); this.scanFires();
    if (this.op) this.outpostEval(bomb);
    if (bomb) return this.evaluateRetake(bomb);
    this.coverEval();
    if (this.tac() >= 1) this.evalShort();
    if (this.roam && !this.roam.ended) return;
    if (BOT_TUNING.ctStopPlant && this.tac() >= 1) this.stopPlantEval();
    // a site being taken by several Ts: its defenders (and anyone rotating in) regroup out of sight
    // and play the retake together instead of dying one by one
    for (const s of ['A', 'B']) {
      const S = TACTICS.staging[s], ids = new Set();
      const contacts = this.tac() >= 1 ? this.recentEnemies(6) : this.recent(6);
      for (const c of contacts) if (c.id && c.zone && S.zones.includes(c.zone.name)) ids.add(c.id);
      const site = SITES[s], [cx, cz] = center(site);
      const defenders = this.members().filter(q => this.roles.get(q.id)?.area === s && dist2(q.pos.x, q.pos.z, cx, cz) < 22 * MK).length;
      // a human teammate still fighting on the site: rotators come in to help instead of waiting for the plant
      const human = BOT_TUNING.humanIntel && this.members(false).some(q => !q.brain && dist2(q.pos.x, q.pos.z, cx, cz) < 22 * MK);
      if (human) { delete this.lost[s]; continue; }   // the player is fighting on the site: not written off
      if (t < this.jnGo[s]) { delete this.lost[s]; continue; }   // (ctJoin: the group is going in)
      if (this.lost[s]) {
        // the attack there is over (no T seen on the site for a while): the site is ours to hold again
        const recent = this.tac() >= 1 ? [...this.recentEnemies(10)] : this.recent(10);
        if (BOT_TUNING.fallback === 'smart' && t - this.lost[s] > 10 && !recent.some(c => c.id && c.zone && S.zones.includes(c.zone.name))) delete this.lost[s];
        continue;
      }
      const oldRule = ids.size >= 3 || (ids.size >= 2 && defenders <= 1);
      if (oldRule && BOT_TUNING.ctHoldSites && this.tac() >= 1) {
        // (batch C, ctHoldSites) the site is given up only when its defenders are outnumbered by two or more (and 3+ Ts are on it) and a retake group of 3+ CTs exists; otherwise the defenders stay and fight
        // (3 defenders vs 3 Ts, a lone defender vs 2, or a pair with nobody left to retake used to walk out to the spawn staging and hand the Ts a free plant)
        if (ids.size >= 3 && ids.size >= defenders + BOT_TUNING.holdMargin && this.members().length >= 3) { this.lost[s] = t; BOT_STATS.fallbacks = (BOT_STATS.fallbacks || 0) + 1; bump('hold.writeOff.' + s); }
        else { const hk = this.hk || (this.hk = {}); if (!(t - (hk[s] || -99) < 8)) bump('hold.kept.' + s); hk[s] = t; }
      } else if (oldRule) { this.lost[s] = t; BOT_STATS.fallbacks = (BOT_STATS.fallbacks || 0) + 1; }
    }
    if (this.lng) this.longEval();   // (ctLong: before the rotation logic: its calls / give-ups feed this tick's pressure)
    if (BOT_TUNING.laneHold) this.assignLanes();
    // rotations before the plant
    // (balance pass, pmStep: during the pistol-round Mid 5v5 the Ts' route passes the T spawn forecourts; two footsteps there (outlong) were a "Long rush" at 3.7 s, rotate('A') pulled four of the five Mid CTs
    //  off their spots and through Mid into the Ts' guns (CT pistol share 0.20 vs 0.37 without the plan); a sighting / shot there still counts)
    const pmSkip = BOT_TUNING.pmStep && this.pm && !this.pm.done ? ['outlong', 'outT'] : null;
    const pmZ = pmSkip && BOT_TUNING.pmFight ? TACTICS.pistolMid.zones : null;
    const sc = { A: this.pressure('A', this.pressWin('A'), pmSkip, pmZ), B: this.pressure('B', this.pressWin('B'), pmSkip, pmZ) };
    if (BOT_TUNING.ctPlan) {
      sc.mid = this.pressure('mid', 8, pmSkip);
      this.evalMid(sc);
      if (BOT_TUNING.ctSupport) { this.evalSupport(sc); this.evalHuman(); }
      if (BOT_TUNING.ctFlank && this.tac() >= 1) this.evalFlank(sc);
      if (BOT_TUNING.gather) this.evalGather(sc);
    }
    this.soundRot(); this.shallowEval();
    this.supportIdle(sc); this.lurkEval(sc);   // (batch B: the Mid player leaves Mid when a site is under fire and few CTs remain; the seeded lurk)
    if (BOT_TUNING.ctAntiBait && this.tac() >= 1) this.antiBait(sc);
    { const s = this.bombSite();
      if (!s) { this.c4Go = null; this.guardEval(sc); }
      else if (this.c4Go !== s) { this.c4Go = s; bump('bombSeen.' + s); this.rotate(s, Math.max(3, this.aliveEnemies()), !!(this.rotation && this.rotation.site === s)); return; } }
    if (this.calm && this.calm.t === t) sc[this.calm.site] = { p: 0, n: 0 };   // (just called quiet: the old contacts there do not start the rotation again)
    if (BOT_TUNING.ctExec && adv(this.skill())) { this.execRead('A', sc.A); this.execRead('B', sc.B); }
    let hot = null;
    const bs = this.bombSite();
    for (const s of ['A', 'B']) {
      if (bs && s !== bs) continue;   // (ctBombSeen: nothing on the other site calls them away from the C4)
      const v = sc[s];
      if (v.n >= 2 || v.p >= (BOT_TUNING.commit ? 2.8 + (1 - this.tac()) * 2 : 3.5)) if (!hot || v.n > sc[hot].n || (v.n === sc[hot].n && v.p > sc[hot].p)) hot = s;
    }
    if (!hot) return;
    const cur = this.rotation;
    if (cur && cur.site === hot) {
      // upgrade: 3+ Ts seen there, or every living T confirmed there (the other site's anchor comes too)
      const all = sc[hot].n >= this.aliveEnemies() && this.aliveEnemies() > 1;
      if ((sc[hot].n >= 3 && !cur.full) || (all && cur.anchor && !this.keepsAnchor())) this.rotate(hot, sc[hot].n, true);
      return;
    }
    // switching an existing rotation needs clearly more evidence on the new site (fakes)
    if (cur) {
      const next = sc[hot], old = sc[cur.site];
      const stronger = next.n > old.n || (this.tac() >= 1 && next.n >= 2 && next.n === old.n && next.p > old.p + 0.6);
      if (t - cur.t < 3 || !stronger) return;
    }
    this.rotate(hot, sc[hot].n, false);
  }

  // ---- ctJoin (before the plant): who is outside a site with two or more Ts on it waits at a covered cell (JOIN_AT). They go in together, behind a flash when one of them has a lineup for it:
  // once they are as many as the Ts known there (the men still on the site count), when a mate on B is fighting and it is about even, or at the keypad of a plant (the planter cannot shoot).
  // Outnumbered, they stay out: with the bomb down it is a retake with everybody alive. Known = the last thing seen / heard of each T, 6 s old at most (14 s once a group stands there: nobody watches the site).
  // Ts known on the approaches of site s (its zones, 45 m around the plant circle)
  // the grenades of a kind the CTs of an area still carry (a human: the site he is on)
  stock(id, area) { let n = 0; for (const q of this.members(false)) if (q.brain ? (this.roles.get(q.id) || {}).area === area : ((zoneOf(q.pos.x, q.pos.z) || { w: {} }).w[area] || 0) >= 0.7) n += q.nades[id] || 0; return n; }
  // a group is coming in through entry e: two or more Ts known on its approach in the last 5 s, or one of them and a T grenade that went off at the site in the last 4 s
  hitTell(e) {
    const t = this.sim.time;
    let n = 0;
    for (const c of this.recentEnemies(5)) if (c.zone && (e.feed.includes(c.zone.name) || dist2(c.x, c.z, e.pt[0], e.pt[1]) < 10 * MK) && dist2(c.x, c.z, e.pt[0], e.pt[1]) < 28 * MK) n++;
    return n >= 2 || (n > 0 && (e.site === 'A' || e.site === 'B') && this.coverIntel[e.site].some(c => c.nade !== undefined && t - c.t < 4));
  }
  // may this grenade go now? (kinds other than fire and smoke: always)
  spend(id, area, e) {
    if (!BOT_TUNING.ctKeep || !adv(this.skill()) || (id !== 'incgrenade' && id !== 'smokegrenade') || (area !== 'A' && area !== 'B')) return true;
    if (this.stock(id, area) >= 2 || (e && this.hitTell(e))) return true;
    bump('keep.' + id); return false;
  }
  joinFoes(s, win) {
    const X = PLANT_ZONES[s];
    let n = 0;
    for (const k of this.recentEnemies(win)) if (k.zone && (k.zone.w[s] || 0) >= 0.7 && dist2(k.x, k.z, X.x, X.z) < 45) n++;
    return n;
  }
  // ...and on the site itself (while they are still on the way in a rotator goes in and takes an angle)
  siteFoes(s, win) {
    const X = PLANT_ZONES[s];
    let n = 0;
    for (const k of this.recentEnemies(win)) if (dist2(k.x, k.z, X.x, X.z) < 20 && Math.abs((k.y ?? X.y) - X.y) < 2.5 && inSite(k.x, k.z, s)) n++;
    return n;
  }
  // the waiting cell of site s for the next man: the nearest one to the site that nobody of group G has and no T known in the last 5 s sees (all in view: the furthest one)
  // (the other maps' sites have two ways in, far apart: there the cells come in the order of his own way through them)
  joinCell(s, G, q) {
    const X = PLANT_ZONES[s], free = JOIN_AT[s].filter(c => ![...G.values()].some(g => g.pt === c));
    const at = DUST2 ? free : free.map(c => [pathLenVia([q.pos.x, q.pos.z, q.pos.y], [c], [X.x, X.z, X.y]), c]).filter(c => c[0] < Infinity).sort((a, b) => a[0] - b[0]).map(c => c[1]), eyes = [...this.recentEnemies(5)].map(c => [c.x, standHeight(c.x, c.z, c.y) + 1.6 * BK, c.z]);
    return at.find(c => !eyes.some(e => !wallBlocked(e, [c[0], heightAt(c[0], c[1]) + 1.5 * BK, c[1]]))) || (DUST2 ? at[at.length - 1] : at[0]) || null;
  }
  // ctExec: two T grenades at a site in 6 s (a smoke on B counts twice: thrown from outside the tunnels it was followed by a hit there every time) and a T known there, or one and two Ts: they are coming
  execRead(s, v) {
    const t = this.sim.time, win = this.pressWin(s), L = this.tNades[s].filter(c => t - c.t < Math.min(6, win)), n = this.joinFoes(s, win), w = L.length + (DUST2 && s === 'B' && L.some(c => c.k === 'smoke') ? 1 : 0);
    if (!((w >= 2 && n >= 1) || (w >= 1 && n >= 2))) return;
    if (t - this.execAt[s] > 6) bump('exec.read.' + s);
    this.execAt[s] = t; v.n = Math.max(v.n, 3); v.p = Math.max(v.p, 3);
  }
  // site s is being hit right now: three or more Ts known on its approaches, or two and their grenades on it
  underHit(s) {
    if (s !== 'A' && s !== 'B') return false;
    const n = this.joinFoes(s, 4);
    return n >= 3 || (n >= 2 && this.coverIntel[s].some(c => c.nade !== undefined && this.sim.time - c.t < 5));
  }
  joinHeld(q) { const r = this.roles.get(q.id), J = r && this.jn[r.area]; return !!(J && !J.go && J.G.has(q.id)); }
  joinEval() {
    const sim = this.sim, t = sim.time, JN = this.jn;
    const off = !BOT_TUNING.ctJoin || !adv(this.skill()) || sim.phase !== 'live' || sim.bomb || sim.dm() || (this.pm && !this.pm.done) || (this.roam && !this.roam.ended);
    for (const s of ['A', 'B']) {
      let J = JN[s];
      if (off) { JN[s] = null; continue; }
      let foes = this.siteFoes(s, J ? 14 : 6);
      if (J && (foes < 2 || (J.go && t - J.go > 8))) { if (!J.go) bump('join.quiet'); J = JN[s] = null; foes = this.siteFoes(s, 6); }
      if (foes < 2 || (J && J.go)) continue;
      const X = PLANT_ZONES[s], inM = [], out = [];
      for (const q of this.members(false)) {
        const b = q.brain, r = b && this.roles.get(q.id);
        if (b && b.saving) continue;
        if (onSite(q, s)) inM.push(q);
        else if (r && r.area === s && !r.op && !r.flank && !r.rush && !r.fall && !(r.block && !r.block.done) && !b.shide && (r.rotated || !b.holding || (J && J.G.has(q.id)))) out.push(q);   // (who stands on his angle outside the site keeps it)
      }
      if (inM.some(q => !q.brain)) { JN[s] = null; continue; }   // (a human fights on the site: everybody comes at once)
      if (!J) {
        if (!out.length || (inM.length + 1 >= foes && !this.lost[s])) continue;   // (with him they are as many: straight in)
        J = JN[s] = { site: s, go: 0, first: 0, G: new Map() };
        bump('join.start'); bump('join.start.' + s);
      }
      for (const id of [...J.G.keys()]) if (!out.some(q => q.id === id)) J.G.delete(id);
      for (const q of out) if (!J.G.has(q.id)) { const pt = this.joinCell(s, J.G, q); if (pt) J.G.set(q.id, { pt, at: 0, w: [joinLook(s, pt), [X.x, X.z]] }); }
      let ready = 0, fl = null;
      for (const [id, g] of J.G) {
        const q = sim.players.get(id);
        const d = dist2(q.pos.x, q.pos.z, g.pt[0], g.pt[1]);
        if (!g.at && d < 3) { g.at = t; if (!J.first) J.first = t; } else if (g.at && d > 7 && !(J.fl && J.fl.b === q.brain)) g.at = 0;   // (drawn off again: not there)
        if (g.at) ready++;
      }
      if (!ready) continue;
      const have = ready + inM.length, ph = this.plantHeardNow(), coming = [...J.G].some(([id, g]) => { const q = sim.players.get(id); return !g.at && dist2(q.pos.x, q.pos.z, g.pt[0], g.pt[1]) < 45; });
      const fight = inM.some(q => (q.brain.enemy && q.brain.visible) || t - q.brain.lastDamaged < 1);
      const why = ph && dist2(ph.x, ph.z, X.x, X.z) < 6 && have + 1 >= foes ? 'plant' : s === 'B' && fight && have + 1 >= foes ? 'help' : have >= foes && (ready >= 2 || !coming) ? 'even' : null;
      if (!why) continue;
      if (why === 'even' && BOT_TUNING.rtUtil) {   // (the flash first; the rest wait for it, 3.5 s at most)
        if (J.fl === undefined) {
          J.fl = null;
          for (const [id, g] of J.G) { const q = sim.players.get(id), k = g.at && q.brain.rtuFlash({ site: s }); if (k && (!fl || k.s > fl[0].s)) fl = [k, q.brain]; }
          if (fl) { J.fl = { b: fl[1], J: fl[1].rtuStart(fl[0].l, 'flashbang', fl[0].d, { go: true, why: 'CT join flash' }) }; J.flAt = t; bump('join.flash'); }
        }
        if (J.fl) {
          if (J.fl.J.done === 'thrown') J.out ??= t;
          if (J.out ? t - J.out < 0.7 : t - J.flAt < 3.5 && J.fl.b.p.alive && J.fl.b.rtuBusy()) continue;
        }
      }
      J.go = t; this.jnGo[s] = t + 8; delete this.lost[s];
      bump('join.go.' + why); bump('join.goN', ready); bump('join.goFoes', foes);
    }
  }
  // the window for the pressure on a site: after a quiet attack (readRot) only what is newer than that counts
  pressWin(s) { return this.calm && this.calm.site === s ? Math.min(8, this.sim.time - this.calm.t) : 8; }
  // ctBombSeen: the site the C4 is coming to: its carrier seen in the last 14 s within 26 m of a site, or within 40 m of it with three or more Ts known around there
  bombSite() {
    if (this.bsAt !== this.sim.time) { this.bsAt = this.sim.time; this.bsV = this.bombSite0(); }
    return this.bsV;
  }
  bombSite0() {
    const sim = this.sim, t = sim.time;
    if (!BOT_TUNING.ctBombSeen || this.team !== 'CT' || sim.bomb || !adv(this.skill())) return null;
    const D = sim.drops.find(d => d.kind === 'c4');
    if (D && this.members(false).some(q => dist2(q.pos.x, q.pos.z, D.x, D.z) < 36 && this.eyesOn(q, D.x, D.y + 0.3, D.z))) this.c4See = { t, x: D.x, z: D.z };   // (on the floor, in view)
    const c = this.c4See;
    if (!c || t - c.t > 14) return null;
    for (const s of ['A', 'B']) {
      const z = PLANT_ZONES[s], d = dist2(c.x, c.z, z.x, z.z);
      if (d < 26 || (d < 40 && [...this.recentEnemies(8)].filter(e => dist2(e.x, e.z, z.x, z.z) < 40).length >= 3)) return s;
    }
    return null;
  }
  // does player q really have this point in view: in his field of view, not flashed, no wall or smoke between
  eyesOn(q, x, y, z) {
    const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z];
    return q.flashUntil - this.sim.time <= 0.5 && Math.abs(wrapAngle(anglesFromDir(x - eye[0], y - eye[1], z - eye[2])[0] - q.yaw)) < (q.brain && q.brain.viewFov ? q.brain.viewFov() : 0.9) && this.sim.los(eye, [x, y, z]);
  }
  // a rotation leaves one CT on the other site
  keepsAnchor() { return !this.bombSite() && this.tac() >= 1 && ((BOT_TUNING.ctHoldSites && this.members().length >= 4) || (BOT_TUNING.ctGuard && adv(this.skill()) && this.members(false).length >= 3)); }
  // when the team last learnt of a T (or of his grenade) at a site or on its approaches
  lastSign(s, w = 0.5) {
    let at = -99;
    for (const c of this.contacts) if (c.t > at && c.zone && ((c.zone.w[s] || 0) >= w || SOUND_ZONES[s].includes(c.zone.name))) at = c.t;
    for (const c of this.coverIntel[s]) if (c.t > at) at = c.t;
    return at;
  }
  // ctShallow: the only CT with the quiet site: near its CT-side door while the team is committed to the other one and nothing is heard here; at the first sign back to a hold on the site
  shallowEval() {
    const R = this.rotation, t = this.sim.time;
    if (!BOT_TUNING.ctShallow || !adv(this.skill())) return;
    for (const O of ['A', 'B']) {
      const X = O === 'A' ? 'B' : 'A', on = this.members().filter(q => { const r = this.roles.get(q.id); return r && r.area === O && !r.flank && !r.rush && !r.roam && !(r.block && !r.block.done); });
      const quiet = t - this.lastSign(O, 0.7) > 5, go = R && R.site === X && (R.full || this.lost[X] || this.bombSite() === X) && quiet;
      for (const q of on) {
        const r = this.roles.get(q.id);
        if (go && on.length === 1 && this.members(false).length >= 2 && !sniperOf(q)) { if (r.hold !== SHALLOW[O]) { r.hold = SHALLOW[O]; r.lane = null; r.peek = null; r.op = null; bump('shallow.' + O); } }
        else if (r.hold === SHALLOW[O]) r.hold = this.freeHold(O, new Set(), sniperOf(q), false);
      }
    }
  }
  // ctGuard / readRot (before the plant, 3+ CTs alive): see BOT_TUNING. Uses only what the team saw and heard.
  guardEval(sc) {
    const sim = this.sim, t = sim.time, all = this.members(false);
    if (!BOT_TUNING.ctGuard || !adv(this.skill()) || all.length < 3 || t - sim.liveStart < 8 || (this.pm && !this.pm.done) || (this.roam && !this.roam.ended) || this.gather) return;
    const bots = this.members(), role = (q) => this.roles.get(q.id);
    const free = (q) => { const r = role(q), b = q.brain; return r && !this.midSniper(q) && !this.midKeeper(q) && !r.flank && !r.roam && !r.rush && !(r.block && !r.block.done) && !(b.enemy && b.visible) && !b.saving && !b.throwing && t - b.lastDamaged > 2; };
    const on = (s) => all.filter(q => q.brain ? (role(q) || {}).area === s && !role(q).flank : ((zoneOf(q.pos.x, q.pos.z) || { w: {} }).w[s] || 0) >= 0.7).length;
    const send = (q, s, lock) => {
      const r = role(q), used = new Set(bots.filter(o => o !== q && (role(o) || {}).area === s).map(o => role(o).hold));
      r.area = s; r.rotated = s !== r.home; r.support = null; r.humanFor = null; r.peek = null; r.fall = null; r.fake = null; r.hold = this.freeHold(s, used, sniperOf(q), r.rotated); r.lockUntil = t + lock;
    };
    const near = (s, list) => { const c = center(SITES[s]); return list.sort((a, b) => ((role(b).home === s) - (role(a).home === s)) || dist2(a.pos.x, a.pos.z, c[0], c[1]) - dist2(b.pos.x, b.pos.z, c[0], c[1])); };
    const q0 = BOT_TUNING.readRot ? this.skill().readRot : 0, R = this.rotation;
    for (const X of ['A', 'B']) {
      const O = X === 'A' ? 'B' : 'A', quiet = t - this.lastSign(X);
      // the attack on X went quiet: home, with one more look behind the Ts when the numbers allow it
      if (q0 && R && R.site === X && t - R.t > 4 && quiet > q0 && !this.lost[X] && sim.phaseEnd - t > 8) {
        this.rotation = null; this.calm = { site: X, t };
        const stay = bots.filter(q => (role(q) || {}).area === X && role(q).home === X && !role(q).flank).length;
        let keep = Math.max(0, 2 - stay);
        for (const q of near(O, bots.filter(q => role(q) && role(q).area === X && role(q).home !== X)).reverse()) {
          if (keep > 0 && on(O) > 0) { keep--; continue; }
          if (!free(q)) { const r = role(q); if (!r.flank && !r.roam && !r.rush && !(r.block && !r.block.done)) { r.support = X; r.lockUntil = t + 3; } continue; }   // (busy: evalSupport sends him home once it stays quiet)
          send(q, role(q).home === 'mid' ? 'mid' : O, 3); bump('readRot.home');
        }
        bump('readRot.quiet.' + X);
        if (!(BOT_TUNING.ctNoLurk && adv(this.skill())) && all.length > this.aliveEnemies() && this.flankN < 1 && !this.hasHuman()) {
          const fl = TACTICS.ctPlan.flanks.find(f => f.area === X), q = bots.filter(q => free(q) && !sniperOf(q) && q.hp >= 60 && !role(q).anchor && (role(q).area === 'mid' || on(role(q).area) >= 2))
            .sort((a, b) => ((role(b).area === 'mid') - (role(a).area === 'mid')) || dist2(a.pos.x, a.pos.z, fl.via[0][0], fl.via[0][1]) - dist2(b.pos.x, b.pos.z, fl.via[0][0], fl.via[0][1]))[0];
          if (q) { const r = role(q); r.flank = { fl, via: fl.via.slice(), until: t + 24 * TK, arrived: 0, lurk: true }; r.lockUntil = t + 24 * TK; this.flankN++; bump('readRot.flank'); }
        }
        return;
      }
      if (sc[X].n >= this.aliveEnemies() && quiet < 3) continue;   // (every living T is there right now)
      // nobody on O: the nearest free man of X (or Mid) goes; a sign at O while X is quiet: one more
      const n = on(O), K = this.calm, after = K && K.site === X && t - K.t < 15 && t - this.lastSign(O, 0.7) < 3;   // (X just went quiet and something is heard at O)
      const two = q0 && n > 0 && [...this.recentEnemies(4)].filter(c => c.zone && ((c.zone.w[O] || 0) >= 0.7 || SOUND_ZONES[O].includes(c.zone.name))).length >= 2;
      const more = q0 && n > 0 && n < 3 && (after || two) && quiet > 2 && t - (this.moreAt || -99) > 3;
      if (n > 0 && !more) continue;
      const c = near(O, bots.filter(q => free(q) && (n === 0 || !(role(q).lockUntil > t)) && role(q).area !== O && (role(q).area === 'mid' || on(role(q).area) >= 2)))[0];
      if (c) { send(c, O, 6); if (n && role(c).home !== O) role(c).support = O; this.moreAt = t; bump(n ? 'guard.more' : 'guard.back'); }
    }
  }
  evalShort() {
    const sim = this.sim, t = sim.time;
    if (t - sim.liveStart > MID_HOLD_TIME || t - this.shortCallAt < 8) return;
    const short = [...this.recentEnemies(5)].filter(c => SHORT_ZONES.has(c.zone?.name) &&
      (c.kind === 'see' || c.kind === 'hit' || c.kind === 'shot' || c.kind === 'step'));
    if (short.length < 2 || !short.some(c => c.kind === 'see' || c.kind === 'hit')) return;
    this.shortCallAt = t;
    this.call('A', 1.4, short.length);
    const bots = this.members(), target = LANES.A.find(l => l.name === 'short');
    const bDefenders = this.members(false).filter(q => this.roles.get(q.id)?.area === 'B' || (!q.brain && coverSiteAt(q.pos.x, q.pos.z) === 'B')).length;
    const idle = bots.filter(q => {
      const r = this.roles.get(q.id);
      if (!r || r.area === 'A' || r.fall || r.rotated || r.flank ||
          (r.block && !r.block.done) || (q.brain.enemy && q.brain.visible)) return false;
      return r.area === 'mid' || (r.area === 'B' && bDefenders >= 2 && this.pressure('B', 5).n === 0);
    });
    const [x, z] = target.edge;
    idle.sort((a, b) => dist2(a.pos.x, a.pos.z, x, z) - dist2(b.pos.x, b.pos.z, x, z));
    const q = idle.find(o => this.roles.get(o.id).area === 'mid') || idle[0];
    if (!q) return;
    if (this.roam && !this.roam.ended) this.roamEnd('short');
    if (this.supportTo(q, 'A', 'shortSupport')) {
      const r = this.roles.get(q.id), used = new Set(bots.filter(o => o !== q).map(o => this.roles.get(o.id)?.hold));
      const hold = HOLDS.A.find(h => !h.awpOnly && !used.has(h) && holdLanes('A', h).some(k => k.L === target));
      if (hold) { r.hold = hold; r.lane = target; }
    }
  }
  // ---- batch D, ctStopPlant (CT team, Normal / Hard, before the plant): the C4 keypad of a plant in progress is heard (hearPlant: report 'c4', the planter's place +-1 m) -> the planter is locked and
  // crouched for 3.2 s: the nearest free CTs within 26 m (one, two when 3+ CTs are alive) swing at once to where it is (the trade-swing machinery: hold within 3.5 m of the spot, crosshair on it) and, from
  // 7-30 m, throw a molotov / HE (a flash for the swinger) onto the plant spot (Bot.stopPlantUtil). Not when the CTs are outnumbered by two or more ("unless it is losing": those hide, siteHideGoal).
  // One decision per plant. Information: the keypad sound only.
  plantHeardNow() {
    const t = this.sim.time; let best = null;
    for (let i = this.contacts.length - 1; i >= 0; i--) { const c = this.contacts[i]; if (t - c.t > 1.5) break; if (c.kind === 'c4' && (!best || c.t > best.t)) best = c; }
    return best;
  }
  stopPlantEval() {
    const sim = this.sim, t = sim.time, ph = this.plantHeardNow();
    if (!ph || sim.phase !== 'live') return;
    if (this.spFor === ph.id && t - this.spT < 5) return;
    this.spFor = ph.id; this.spT = t;
    const pl = sim.players.get(ph.id);
    if (!pl || !pl.alive) return;
    bump('stopPlant.heard');
    const nCT = this.members(false).length, nT = this.aliveEnemies();
    if (nCT + 1 < nT) { bump('stopPlant.skip.outnumbered'); return; }
    const out = [];
    for (const q of this.members()) {
      const b = q.brain, r = this.roles.get(q.id), d = dist2(q.pos.x, q.pos.z, ph.x, ph.z);
      if (!r || d > 26 * MOVE || d < 4 || q.hp < 45 || q.planting || q.defusing || b.saving || b.throwing || (b.swing && t < b.swing.until) || (b.enemy && b.visible) || r.flank || r.roam || (r.block && !r.block.done && r.block.long)) continue;
      out.push([d, q]);
    }
    out.sort((a, b) => a[0] - b[0]);
    const n = Math.min(out.length, nCT >= 3 ? 2 : 1);
    for (let i = 0; i < n; i++) { const b = out[i][1].brain; b.swing = { pt: [ph.x, ph.z], look: [ph.x, ph.z], id: ph.id, until: t + 3.6, sp: true }; b.swingAt = t; bump('stopPlant.swing'); }
    if (!n) bump('stopPlant.skip.nobody');
  }
  // batch C (ctAntiBait): a CT that left its home site on a support / sound call goes home AT ONCE when the home site gets a sighting / hit (pressure >= 1.6) while the site it went to stayed quiet
  // (< 0.8): the call was a bait (one step, a utility report, a fake). Not for the team-level rotation (it switches by its own rule), the Mid player (no home site), flankers / roamers / rushers,
  // the first 5 s; once per CT per 6 s. Information: the same pressure the rotation decision used.
  antiBait(sc) {
    const t = this.sim.time;
    if (t - this.sim.liveStart < 5 || this.gather) return;
    for (const q of this.members()) {
      const r = this.roles.get(q.id);
      if (!r || !(r.support || r.rotated) || r.flank || r.roam || r.rush || (r.block && !r.block.done)) continue;
      const H = r.home, X = r.area;
      if ((H !== 'A' && H !== 'B') || X === H || (this.rotation && this.rotation.site === X) || t - (this.ctbAt[q.id] || -99) < 6) continue;
      if (sc[H].p >= 1.6 && sc[X].p < 0.8 && !(sc[H].n < this.aliveEnemies() && this.lastGuard(q, r))) {
        r.area = H; r.rotated = false; r.support = null; r.humanFor = null; r.hold = this.freeHold(H, new Set(), false, false); r.lockUntil = t + 6 * TK;
        this.ctbAt[q.id] = t; bump('bait.home'); bump('bait.home.' + H);
      }
    }
  }
  // run 4 (soundRot, Normal / Hard): two distinct Ts heard (footsteps / shots) on a site's approach zones (SOUND_ZONES) within 4 s, before anything was seen: the Mid player (else the
  // nearest idle holder of the other site, never stripping a site below 2) rotates now, instead of waiting for the pressure thresholds (1.5-3 s later)
  soundRot() {
    const sim = this.sim, t = sim.time, el = t - sim.liveStart;
    if (!BOT_TUNING.soundRot || this.tac() < 1 || el < 6 || el > 75 * TK || sim.phaseEnd - t < 20 * TK || this.hasHuman()) return;
    for (const s of ['A', 'B']) {
      if (t < (this.soundAt[s] || 0) || (this.rotation && this.rotation.site === s)) continue;
      const Z = SOUND_ZONES[s], ids = new Set();   // (fix 4: the approaches, not the site floor)
      let seen = false;
      for (const c of this.recentEnemies(4)) {
        if (!c.zone || !Z.includes(c.zone.name)) continue;
        if (c.kind === 'step' || c.kind === 'shot') ids.add(c.id); else if (c.kind === 'see' || c.kind === 'hit') seen = true;
      }
      // (batch B, smokeMidRot: Mid is smoked - the Ts can only come through the sites - so ONE heard step / shot, or a grenade report on the approaches, is enough, and the Mid player is the one who goes)
      const sm = BOT_TUNING.smokeMidRot && this.midSmokes().length > 0;
      if (sm && ids.size < 2) for (const c of this.contacts) if (c.kind === 'nade' && t - c.t < 4 && c.zone && Z.includes(c.zone.name)) { ids.add('n' + c.t); break; }
      if (ids.size < (sm ? 1 : 2) || seen) continue;   // (a sighting is the pressure logic's job)
      bump('soundRot.heard.' + s); if (sm) bump('smokeMid.rot.heard.' + s);
      const bots = this.members(), cs = center(SITES[s]);
      let best = null, bs = Infinity;
      for (const q of bots) {
        const r = this.roles.get(q.id);
        if (!r || r.flank || r.support || r.rotated || r.fall || r.roam || r.rush || (r.block && !r.block.done) || (r.lockUntil && t < r.lockUntil) || r.area === s) continue;
        if (this.midSniper(q) && (s === 'B' || ![...this.recentEnemies(4)].some(c => c.zone && SHORT_ZONES.has(c.zone.name)))) continue;   // (steps on Long are not his: he keeps Mid)
        if (r.home !== 'mid' && bots.filter(o => (this.roles.get(o.id) || {}).area === r.area).length < 3) continue;
        if (sm && ids.size < 2 && r.home !== 'mid') continue;   // (the single-sound rotate is the Mid player's)
        const sc = dist2(q.pos.x, q.pos.z, cs[0], cs[1]) - (r.home === 'mid' ? 20 * MK : 0);
        if (sc < bs) { bs = sc; best = q; }
      }
      if (!best) { bump('soundRot.noBot'); if (!sm) this.soundAt[s] = t + 12 * TK; else this.soundAt[s] = t + 2; continue; }
      this.soundAt[s] = t + 12 * TK;
      if (best && this.supportTo(best, s, 'soundRot')) { bump('soundRot.' + s + (this.roles.get(best.id).home === 'mid' ? '.mid' : '.site')); if (sm) bump('smokeMid.rot.go.' + s); }
    }
  }
  // ---- batch B: supportRotate / ctLurk / the mid smokes ----
  // the smokes up in Mid right now (ours or the Ts'; formed, more than 2.5 s left; cached per tick)
  // midLane: a CT sniper seen, heard or felt at the Mid Doors; the same man elsewhere ends it
  sniperNote(x, z, id) {
    const sim = this.sim, q = sim.players.get(id), W = q && WEAPONS[sim.curWeaponId(q)], E = this.awpEv;
    if (!q || sim.phase !== 'live') return;
    const there = x > 58 && x < 84 && z > 34 && z < 78;
    if (there && W && W.type === 'sniper') { if (!E || E.live !== sim.liveStart) bump('midLane.known'); this.awpEv = { live: sim.liveStart, id, t: sim.time }; this.awpLast = { id, round: sim.roundNum }; }
    else if (!there) { if (E && E.id === id) this.awpEv = null; this.awpGone = { live: sim.liveStart, id }; }
  }
  // 'known': he is there this round; 'weak': he was in one of the last two rounds, it is early and the CTs can pay for his gun again; null
  laneSniper() {
    const sim = this.sim, t = sim.time, E = this.awpEv, L = this.awpLast;
    if (!BOT_TUNING.midLane || this.team !== 'T' || !adv(this.skill()) || sim.bomb || sim.phase !== 'live' || sim.dm()) return null;
    const up = (id) => { const q = sim.players.get(id); return q && q.alive && q.team === 'CT'; };
    if (E && E.live === sim.liveStart && t - E.t < 30 && up(E.id)) return 'known';
    if (L && L.round < sim.roundNum && L.round >= sim.roundNum - 2 && t - sim.liveStart < 45 && up(L.id) && !(this.awpGone && this.awpGone.live === sim.liveStart && this.awpGone.id === L.id) &&
        !sim.pistolRound() && this.foeBuy().kind !== 'eco') return 'weak';
    return null;
  }
  // a mate fell in the doors / just behind them in the last 12 s, or the sniper is known there: nobody follows him out without a smoke
  doorHot() { return BOT_TUNING.midLane && adv(this.skill()) && (this.laneSniper() === 'known' || this.sim.time - this.doorDeath() < 12); }
  doorDeath() { let t = -99; for (const d of this.deaths) if (d.by && d.t > t && d.x > 60 && d.x < 84 && d.z > 40 && d.z < 63) t = d.t; return t; }
  // who throws the smoke into the doors for the group beside the lane, and from where (first = the one who asks); null: nobody can
  laneThrower(first, not) {
    const t = this.sim.time;
    let best = null, bs = 0;
    for (const q of this.members()) {
      const b = q.brain, r = this.roles.get(q.id);
      if (!(q.nades.smokegrenade > 0) || !b || q.id === not || b.throwing || b.noWait || b.saving || (b.enemy && b.visible) || (b.utilGoal && b.utilGoal.setup) || t < (b.lgo || 0) ||
          (b.lgN >= 3 && b.lgL === this.sim.liveStart) || (r && (r.awpT || r.pm))) continue;
      for (const l of SETUPS.T['mid:open'].list) {
        if (inLane(l.from[0], l.from[1]) || Math.abs(q.pos.y - heightAt(l.from[0], l.from[1])) > 3.5) continue;
        const d = dist2(q.pos.x, q.pos.z, l.from[0], l.from[1]);
        if (d > 18) continue;
        const v = l.s * (1 - d / 24) * (q === first ? 1.3 : 1) * (0.8 + 0.4 * Math.random());
        if (v > bs && pathLenVia([q.pos.x, q.pos.z, q.pos.y], [], l.from) < d * 1.4 + 3) { bs = v; best = { q, l, d }; }
      }
    }
    return best && { id: best.q.id, id2: 'smokegrenade', l: best.l, tries: 0, done: null, at: 0, until: t + 5 + best.d / 4, lg: true, key: 'lane', why: 'T lane smoke' };
  }
  // a smoke stands in the Mid Doors for s more seconds
  laneShut(s = 4) {
    const t = this.sim.time, S = this.sim.smokes.filter(q => q.x > 60 && q.x < 80 && q.z > 34 && q.z < 78 && t - q.born > 1 && q.until - t > s);
    if (!S.length) return false;
    const key = S.map(q => q.id).join(','), C = this.lsC && t >= this.lsC.at && t - this.lsC.at < 0.2 ? this.lsC : (this.lsC = { at: t, m: new Map() });   // (an HE can tear a hole in it)
    if (!C.m.has(key)) { const L = lane().lines; C.m.set(key, L.filter(l => !S.some(q => smokeSegBlocks(l[0], l[1], q))).length <= L.length * 0.08); }
    return C.m.get(key);
  }
  midSmokes() {
    const sim = this.sim, t = sim.time;
    if (this.msAt === t) return this.msList;
    this.msAt = t; this.msList = [];
    for (const s of sim.smokes) if (t - s.born >= 0.6 && s.until - t > 2.5 && inMidRect(s.x, s.z) && s.y < 7 && this.smokeKnown(s)) this.msList.push(s);
    return this.msList;
  }
  // (rotate_fix1) a Mid smoke counts only once the team knows it: our own grenade, a mate within the pop's hearing range (30 m, the sim's grenade range) or a mate with a clear line to the cloud; known stays known
  smokeKnown(s) {
    if (!this.msKnown) this.msKnown = new Set();
    if (this.msKnown.has(s.id)) return true;
    let ok = this.ownNades.some(n => n.t <= s.born && dist2(n.x, n.z, s.x, s.z) < 7);
    if (!ok) for (const q of this.members(false)) {
      const d = dist2(q.pos.x, q.pos.z, s.x, s.z);
      if (d <= 30 || (d <= 80 * MK && !wallBlocked([q.pos.x, q.pos.y + 1.6 * BK, q.pos.z], [s.x, s.y + 1.8 * BK, s.z]))) { ok = true; break; }
    }
    if (ok) { this.msKnown.add(s.id); bump('smokeMid.known'); }
    return ok;
  }
  // (rotate_fix1) another CT still on site `area` besides q (and the attacked mate v): a bot by its role, a human by where it stands
  // the one CT left on a site (ctGuard): the older rules do not pull him off
  lastGuard(q, r) { return BOT_TUNING.ctGuard && this.keepsAnchor() && !r.flank && (r.area === 'A' || r.area === 'B') && !this.otherOnSite(r.area, q, null); }
  otherOnSite(area, q, v) {
    for (const o of this.members(false)) {
      if (o === q || o === v) continue;
      if (o.brain) { if ((this.roles.get(o.id) || {}).area === area) return true; }
      else { const z = zoneOf(o.pos.x, o.pos.z); if (z && (z.w[area] || 0) >= 0.7) return true; }
    }
    return false;
  }
  // Reports come from a teammate near the site. A single detonation counts once even if several CTs notice it.
  noteSiteUtility(g, y) {
    if (this.tac() < 1) return;
    const ex = BOT_TUNING.ctExec && !this.sim.lab() && adv(this.skill());
    let site = coverSiteAt(g.x, g.z);
    if (!site && ex) for (const s of ['A', 'B']) if (dist2(g.x, g.z, PLANT_ZONES[s].x, PLANT_ZONES[s].z) < 32) site = s;
    if (!site) return;
    const ct = this.members(!BOT_TUNING.humanIntel).find(q => {
      if (ex) { const d = dist2(q.pos.x, q.pos.z, g.x, g.z); return d < 22 || (d < 45 && this.eyesOn(q, g.x, g.kind === 'smoke' || g.kind === 'fire' ? y + 0.8 : g.y, g.z)); }   // (heard, or seen go off)
      if (coverSiteAt(q.pos.x, q.pos.z) !== site || Math.abs(q.pos.y - y) > 5 * MK || dist2(q.pos.x, q.pos.z, g.x, g.z) > 18 * MK) return false;
      const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z];
      const effect = [g.x, y + (g.kind === 'smoke' || g.kind === 'fire' ? 0.8 : 0.15), g.z];
      return !wallBlocked(eye, effect);
    });
    if (ct) { this.noteCoverIntel(site, { t: this.sim.time, id: ct.id, nade: g.id }); if (ex && hitNade(g, site)) this.tNades[site].push({ t: this.sim.time, k: g.kind }); }
  }
  noteCoverIntel(site, signal) {
    const list = this.coverIntel[site];
    while (list.length && signal.t - list[0].t >= COVER_INTEL_TIME) list.shift();
    if (list.some(c => signal.nade !== undefined ? c.nade === signal.nade :
      c.attacker === signal.attacker && c.id === signal.id && signal.t - c.t < 0.35 && (!signal.urgent || c.urgent))) return;
    list.push(signal);
  }
  coverEval() {
    const sim = this.sim, t = sim.time;
    if (!BOT_TUNING.supportRotate || this.tac() < 1 || t < this.coverUntil || t - sim.liveStart < 1.5 || this.rotation) return;
    const bots = this.members();
    if (bots.length < 2 || this.pm && !this.pm.done) return;
    const roam = this.roam && !this.roam.ended ? this.roam : null;
    if (roam?.site) return;
    const busy = q => q.brain.visible || q.brain.saving || q.brain.throwing || q.defusing || t - q.brain.lastDamaged < 2;
    const calls = [];
    for (const site of ['A', 'B']) {
      if (this.lost[site] || bots.some(q => this.roles.get(q.id)?.support === site)) continue;
      const fresh = this.coverIntel[site].filter(c => t - c.t < COVER_INTEL_TIME);
      if (fresh.length < 2 && !fresh.some(c => c.urgent)) continue;
      const caller = fresh.findLast(c => {
        const q = sim.players.get(c.id);
        return q?.alive && coverSiteAt(q.pos.x, q.pos.z) === site;
      });
      if (caller) calls.push({ site, caller, score: fresh.reduce((n, c) => n + (c.urgent ? 3 : c.attacker ? 2 : 1), 0) });
    }
    calls.sort((a, b) => b.score - a.score || b.caller.t - a.caller.t);
    for (const { site, caller } of calls) {
      const mate = sim.players.get(caller.id), m = mate.pos;
      if (roam) {
        let nearest = null, best = Infinity;
        for (const g of roam.groups) {
          const squad = g.ids.map(id => sim.players.get(id));
          if (squad.some(q => busy(q) || coverSiteAt(q.pos.x, q.pos.z) === site)) continue;
          const d = squad.reduce((sum, q) => sum + dist2(q.pos.x, q.pos.z, m.x, m.z), 0) / squad.length;
          if (d < best) { nearest = g; best = d; }
        }
        if (!nearest) continue;
        nearest.cover = { leg: TACTICS.roam.defend[site][0], until: t + COVER_ASSIGN_TIME };
      } else {
        let nearest = null, best = Infinity;
        const other = site === 'A' ? 'B' : 'A';
        const contested = this.pressure(other, 4).n > 0 || this.coverIntel[other].some(c => c.attacker && t - c.t < COVER_INTEL_TIME);
        for (const q of bots) {
          const r = this.roles.get(q.id);
          if (site === 'B' && this.sniperOffB(q)) continue;
          if (!r || q === mate || r.area === site || r.rotated || r.support || r.flank || r.fall || r.rush || r.roam || r.lockUntil > t || (r.block && !r.block.done) || busy(q)) continue;
          // Take a free Mid player first or a quiet site's spare defender, while keeping its anchor.
          if (r.area === other && (contested || r.anchor || !this.otherOnSite(other, q, mate))) continue;
          const d = dist2(q.pos.x, q.pos.z, m.x, m.z) - (r.area === 'mid' ? 12 * MK : 0);
          if (d < best) { nearest = q; best = d; }
        }
        if (!nearest || !this.supportTo(nearest, site, 'coverRotate')) continue;
        this.roles.get(nearest.id).lockUntil = t + COVER_ASSIGN_TIME;
        if (nearest.brain.utilGoal?.eu) nearest.brain.utilGoal = null;
        this.supAt[site] = t;
      }
      this.coverUntil = t + COVER_ASSIGN_TIME;
      bump('coverRotate.' + (roam ? 'squad.' : 'bot.') + site);
      return;
    }
  }
  // supportRotate: a CT mate (bot or human) was killed (kill feed / radar) or hit (the damage call) by a T on a site's approaches before the plant, and few CTs are left (3 or fewer, or two behind the Ts):
  // the nearest free bot of another area goes to that site NOW (called from the kill / damage hook, not the next 0.25-0.75 s evaluation); the Mid player is preferred (it has nothing to hold).
  // Information used: the victim's own position (kill feed / the teammate's damage event) and who is alive, nothing else.
  supportEvent(v, a, kind, damageKind) {
    const sim = this.sim, t = sim.time;
    if (!BOT_TUNING.supportRotate || this.team !== 'CT' || this.tac() < 1 || sim.phase !== 'live' || sim.bomb || t - sim.liveStart < 1.5 || this.supN >= 4) return;
    if (kind === 'att' && damageKind !== 'he' && damageKind !== 'fire') {
      const site = coverSiteAt(v.pos.x, v.pos.z);
      if (site) this.noteCoverIntel(site, { t, id: v.id, attacker: a.id, urgent: v.hp <= 50 });
    }
    const zn = zoneOf(v.pos.x, v.pos.z), S = zn ? (zn.w.A >= 0.7 ? 'A' : zn.w.B >= 0.7 ? 'B' : null) : null;
    if (!S || t - (this.supAt[S] || -99) < 3) return;
    const left = this.members(false).length, aliveT = this.aliveEnemies();   // (an attacked mate is still alive and counts)
    if (!(left <= 3 || left + 1 < aliveT)) return;
    const cs = center(SITES[S]);
    let best = null, bs = Infinity;
    for (const q of this.members()) {
      if (q === v) continue;
      const r = this.roles.get(q.id);
      if (!r) continue;
      if (S === 'B' && this.sniperOffB(q)) continue;
      if (r.flank || r.roam) { bump('supRot.rej.flankRoam'); continue; }
      if (r.support === S || (r.area === S && r.rotated) || (r.lockUntil && t < r.lockUntil && r.support)) { bump('supRot.rej.already'); continue; }
      if (r.block && !r.block.done && S === 'A') { bump('supRot.rej.long'); continue; }   // (the Long holder is already at A)
      const d = dist2(q.pos.x, q.pos.z, cs[0], cs[1]);
      if (d < 26 * MK) { bump('supRot.rej.near'); continue; }   // (already there)
      if (q.planting || q.defusing || (q.brain.enemy && q.brain.visible)) { bump('supRot.rej.busy'); continue; }
      if (left > 2 && (r.area === 'A' || r.area === 'B') && !this.otherOnSite(r.area, q, v)) { bump('supRot.rej.lastOfSite'); continue; }   // (rotate_fix1: the supportIdle rule - a site's last CT stays unless 2 or fewer CTs are left)
      const sc = d - (r.home === 'mid' ? 12 * MK : 0);
      if (sc < bs) { bs = sc; best = q; }
    }
    this.supAt[S] = t;
    bump('supRot.' + kind + (left <= 3 ? '.few' : '.behind'));
    if (!best) { bump('supRot.' + kind + '.none'); return; }
    if (this.supportTo(best, S, 'supRot')) { this.supN++; this.roles.get(best.id).lockUntil = t + 14 * TK; bump('supRot.go.' + kind + '.' + S + (this.roles.get(best.id).home === 'mid' ? '.mid' : '.site')); }
  }
  // the Mid player (home mid, nothing to do at Mid) leaves when a site is under fire (a T seen / heard there) and few CTs are left: no standing at Mid waiting for the plant
  supportIdle(sc) {
    const sim = this.sim, t = sim.time;
    if (!BOT_TUNING.supportRotate || this.tac() < 1 || sim.bomb || t - sim.liveStart < 6 || this.supN >= 4) return;
    const left = this.members(false).length, aliveT = this.aliveEnemies();
    if (!(left <= 3 || left + 1 < aliveT) || this.hasHuman()) return;
    for (const s of ['A', 'B']) {
      const v = sc[s];
      if (v.n < 1 || v.p < 1.4 || t - (this.supAt[s] || -99) < 5 || (sc.mid && sc.mid.p > 1.2)) continue;
      for (const q of this.members()) {
        const r = this.roles.get(q.id);
        if (!r || r.home !== 'mid' || r.area !== 'mid' || r.rotated || r.flank || r.roam || r.rush || (r.lockUntil && t < r.lockUntil) || (q.brain.enemy && q.brain.visible) || sniperOf(q)) continue;
        if (this.supportTo(q, s, 'supRot')) { this.supN++; this.supAt[s] = t; r.lockUntil = t + 14 * TK; bump('supRot.idleMid.' + s); return; }
      }
      // no Mid player to send: the nearest free holder of the OTHER site, when that site is quiet and it is not its site's last body (unless only two CTs are left)
      let best = null, bs = Infinity;
      const cs = center(SITES[s]);
      for (const q of this.members()) {
        const r = this.roles.get(q.id);
        if (!r || r.area === s || r.rotated || r.support || r.flank || r.roam || r.rush || (r.block && !r.block.done) || (r.lockUntil && t < r.lockUntil) || (q.brain.enemy && q.brain.visible) || q.planting || sniperOf(q)) continue;
        if (sc[r.area] && (sc[r.area].n >= 1 || sc[r.area].p >= 0.8)) continue;
        if (left > 2 && !this.members().some(o => o !== q && (this.roles.get(o.id) || {}).area === r.area)) continue;
        const d = dist2(q.pos.x, q.pos.z, cs[0], cs[1]);
        if (d < 26 * MK) continue;
        if (d < bs) { bs = d; best = q; }
      }
      if (best && this.supportTo(best, s, 'supRot')) { this.supN++; this.supAt[s] = t; this.roles.get(best.id).lockUntil = t + 14 * TK; bump('supRot.idleSite.' + s); return; }
    }
  }
  // ctLurk: once per round (a seeded roll, 8-14 s in), full-buy / force rounds, with numbers (4+ CTs, not fewer than the Ts), when a T was seen / heard on a flank's approach zone in the last 10 s and
  // not at Mid: one bold bot (the Mid player first) takes the back-fire route round behind them (the evalFlank machinery: via points, hold, 26 s box). Never two flankers, never when a site would be empty,
  // aborted when the other site comes under attack / the CTs are outnumbered / the bomb goes down.
  lurkEval(sc) {
    const sim = this.sim, t = sim.time, el = t - sim.liveStart;
    if (!BOT_TUNING.ctLurk || this.tac() < 1) return;
    const bots = this.members(), left = this.members(false).length, aliveT = this.aliveEnemies();
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (!r || !r.flank || !r.flank.lurk) continue;
      const F = r.flank, other = F.fl.area === 'A' ? 'B' : 'A';
      const why = sim.bomb ? 'bomb' : left < 3 || left + 1 < aliveT ? 'outnumbered' : (sc[other].n >= 2 || sc[other].p >= 2.8) ? 'otherSite' : null;
      if (why) { r.flank = null; r.lockUntil = 0; bump('ctLurk.abort.' + why); }
    }
    if (this.lurkDone || sim.bomb || this.hasHuman() || (BOT_TUNING.ctNoLurk && adv(this.skill()))) return;
    if (this.lurkAt < 0) this.lurkAt = sim.liveStart + rnd(8, 14) * TK;
    if (t < this.lurkAt) return;
    this.lurkDone = true;
    const kind = this.roundKind();
    if ((kind !== 'full' && kind !== 'force') || this.style === 'roam' || this.style === 'rush' || this.style === 'ecoSave' || this.antiEco() || this.flankN >= 1) { bump('ctLurk.skip.round'); return; }
    if (bots.length < 4 || left < aliveT || el > 40 || sim.phaseEnd - t < 40) { bump('ctLurk.skip.numbers'); return; }
    const midC = this.contacts.some(c => c.id && (c.kind === 'see' || c.kind === 'hit') && t - c.t < 6 && c.zone && ['mid', 'topmid', 'doors'].includes(c.zone.name));   // (Ts SEEN at Mid just now: nobody leaves it; footsteps on the Mid route are everyday)
    let fl = null;
    for (const f of TACTICS.ctPlan.flanks) {
      const ids = new Set();
      for (const c of this.contacts) if (c.id && t - c.t < 10 && c.zone && f.zones.includes(c.zone.name)) ids.add(c.id);
      if (ids.size >= 1 && (!fl || ids.size > fl.n)) fl = { f, n: ids.size };
    }
    if (midC) { bump('ctLurk.skip.midInfo'); return; }   // (the Ts are at Mid: nobody leaves it)
    if (!fl) {   // no T seen / heard on a flank's approach: a blind lurk behind where the Ts have been going lately (the round memory), at half the chance
      const m = memOf(sim), wa = m.hist.A + 1, wb = m.hist.B + 1;
      fl = { f: TACTICS.ctPlan.flanks[Math.random() < wa / (wa + wb) ? 0 : 1], n: 0 };
    }
    if (Math.random() >= (fl.n ? 0.6 : 0.35)) { bump('ctLurk.skip.roll'); return; }
    let best = null, bs = Infinity;
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (!r || r.flank || r.roam || r.rush || r.rotated || r.support || r.fall || (r.block && !r.block.done) || (r.lockUntil && t < r.lockUntil) || q.hp < 80 || sniperOf(q) || q.planting) continue;
      if (r.home !== 'mid' && r.aggr < 0.6) continue;
      const rest = bots.filter(o => o !== q && !(this.roles.get(o.id) || {}).flank);   // (both sites keep a body)
      if (!rest.some(o => (this.roles.get(o.id) || {}).area === 'A') || !rest.some(o => (this.roles.get(o.id) || {}).area === 'B')) continue;
      const sco = (r.home === 'mid' ? 0 : 30) * MK + dist2(q.pos.x, q.pos.z, fl.f.via[0][0], fl.f.via[0][1]) - 10 * MK * r.aggr;
      if (sco < bs) { bs = sco; best = q; }
    }
    if (!best) { bump('ctLurk.skip.noBot'); return; }
    const r = this.roles.get(best.id);
    r.flank = { fl: fl.f, via: fl.f.via.slice(), until: t + 26 * TK, arrived: 0, lurk: true };
    r.fall = null; r.support = null; r.humanFor = null; r.lockUntil = t + 26 * TK; this.flankN++;
    bump('ctLurk.start'); bump('ctLurk.start.' + fl.f.name); bump('ctLurk.at', Math.round(el));
  }
  // Lane coverage per site: every entry a holder's body is exposed to gets a holder that watches it (the most
  // dangerous / hottest entries first, a holder exposed to it preferred: it is that holder's fight anyway); nobody
  // doubles a lane while another one is left unwatched. role.lane = the lane the holder pre-aims.
  assignLanes() {
    for (const s of ['A', 'B']) {
      const lanes = (LANES[s] || []).filter(l => l.tIn > 0);
      if (!lanes.length) continue;
      const hs = [];
      for (const q of this.members()) {
        const r = this.roles.get(q.id);
        if (!r || r.area !== s || !r.hold || (r.block && !r.block.done) || r.flank || r.rush) continue;
        if (r.peek && !q.brain.peekDone) { r.lane = null; continue; }
        hs.push([q, r, holdLanes(s, r.hold)]);
      }
      if (!hs.length) continue;
      const tunnel = s === 'B' && this.tac() >= 1 && this.bTunnelContact();
      const pri = lanes.map(l => [l.tIn + this.heat(l.edge[0], l.edge[1], 12 * MK, 8) +
        (tunnel && l.name === 'tunnel' ? 2 : 0), l]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
      const got = new Map();
      for (const l of pri) {
        let best = null, bs = 0;
        for (const [q, , ls] of hs) {
          if (got.has(q.id)) continue;
          const e = ls.find(x => x.L === l);
          const sc = e ? (e.cls === 'B' ? 2 : 1.5) + (ls.length === 1 ? 1 : 0) : 0;
          if (sc > bs) { bs = sc; best = q; }
        }
        if (best) got.set(best.id, l);
      }
      for (const [q, r, ls] of hs) r.lane = got.get(q.id) || (ls[0] ? ls[0].L : null);
    }
  }
  // the long blocker is called away from A: forget the block and any half-started throw detour
  dropBlock(q, r, why = 'rot') {
    if (!r.block || r.block.done) return;
    r.block.done = true;
    if (r.block.long) { r.block.gave = why; r.eu = null; bump('long.gaveUp.' + why); }   // (a Long holder sent to B / pulled into a 2vN gather)
    if (q.brain && q.brain.utilGoal && (q.brain.utilGoal.key === 'Long Corner:fire' || (r.block.long && q.brain.utilGoal.eu))) q.brain.utilGoal = null;
  }

  longHolder(q) { const r = this.lng && this.roles.get(q.id); return r && r.block && r.block.long && !r.block.done ? 1 : 0; }
  // the first-step hold spots: near the Long Doors (ctLongDoors), else the previous deep-first list
  longSpots() { const LC = TACTICS.ctPlan.long; return BOT_TUNING.ctLongDoors ? LC.holds : (LC.old || LC.holds); }
  // noPitFire: where a CT molotov may not burn. `cells` = the pool cells [ix, iz]. 'pit' = any Pit / Pit slope / Side Pit cell (always), 'path' = a Long A / A Ramp cell while a Long holder is still out on Long
  // (it is his way back to the site); null = fine
  fireVeto(cells) {
    const NF = (TACTICS.ctPlan.long || {}).noFire;
    if (!BOT_TUNING.noPitFire || this.team !== 'CT' || !NF) return null;
    const path = this.lng && this.members().some(q => { const r = this.roles.get(q.id); return r && r.block && r.block.long && !r.block.done; });
    for (const c of cells) {
      for (const r of NF.pit) if (c[0] >= r[0] && c[0] < r[2] && c[1] >= r[1] && c[1] < r[3]) return 'pit';
      if (path) for (const r of NF.path) if (c[0] >= r[0] && c[0] < r[2] && c[1] >= r[1] && c[1] < r[3]) return 'path';
    }
    return null;
  }
  // fireBack: the mate (the human included, not the thrower) whose way back a fire on these cells would shut: to our spawn or, for a CT, to the nearer site. Not with the C4 down or grenade friendly fire off, nor when an enemy
  // known in the last 3 s is already level with him or past him, at that very spot (his way back is lost anyway, and the fire burns that one). null = nobody
  backCut(cells, selfId) {
    if (!BOT_TUNING.fireBack || !nadeFF(this.sim) || this.sim.bomb || !cells || !cells.length) return null;
    const [cx, cz] = cells[0];
    let set = null;
    for (const q of this.members(false)) {
      if (q.id === selfId || dist2(q.pos.x, q.pos.z, cx, cz) > 22 || Math.abs(q.pos.y - heightAt(cx + 0.5, cz + 0.5)) > 4) continue;
      const { x, z } = q.pos, k = Math.floor(z) * SIZE + Math.floor(x), H = spawnDist(this.team);
      if ([...this.recentEnemies(3)].some(c => dist2(c.x, c.z, cx, cz) < 5 && H[Math.floor(c.z) * SIZE + Math.floor(c.x)] < H[k] + 2)) continue;
      if (!set) set = new Set(cells.map(c => c[1] * SIZE + c[0]));
      if (fireCuts(H, x, z, set) || (this.team === 'CT' && fireCuts(siteDist('A')[k] < siteDist('B')[k] ? siteDist('A') : siteDist('B'), x, z, set))) return q;
    }
    return null;
  }
  // counters: every CT molotov that really burns (sim.fires, once each) - fire.ct, and fire.pit / fire.path when its pool reached the vetoed cells (must stay 0 with noPitFire)
  scanFires() {
    const sim = this.sim, NF = (TACTICS.ctPlan.long || {}).noFire;
    for (const f of sim.fires) {
      if (f.id <= (this.fireScan || 0)) continue;
      this.fireScan = Math.max(this.fireScan || 0, f.id);
      const o = sim.players.get(f.owner);
      if (!o || o.team !== 'CT') continue;
      bump('fire.ct'); bump('fire.ct.by.' + (o.brain ? 'bot' : 'human'));
      {   // (measure, flag or not: a CT fire that lands where another one of the team still burns - by spot or lane; with fireDedupe only a throw already in the air can do it)
        const lane = this.fireLane(f.x, f.z);
        for (const g of sim.fires) {
          if (g === f || g.id > f.id || g.until - sim.time < 2.5) continue;
          const go = sim.players.get(g.owner);
          if (!go || go.team !== 'CT') continue;
          if (Math.hypot(g.x - f.x, g.z - f.z) <= NADE.fireRadius + 0.4) { bump('fire.burnDup.spot'); break; }
          if (lane && this.fireLane(g.x, g.z) === lane) { bump('fire.burnDup.lane'); break; }
        }
      }
      if (NF && f.cells.some(c => NF.pit.some(r => c[0] >= r[0] && c[0] < r[2] && c[1] >= r[1] && c[1] < r[3]))) bump('fire.pit');
      if (NF && this.lng && f.cells.some(c => NF.path.some(r => c[0] >= r[0] && c[0] < r[2] && c[1] >= r[1] && c[1] < r[3])) && this.members().some(q => { const r = this.roles.get(q.id); return r && r.block && r.block.long && !r.block.done; })) bump('fire.path');
    }
  }
  // ---- tMemory (misc 3; T team, Normal / Hard): where a CT that was standing still when it was seen / shot at us / fired was last, kept for longer than the old 3-5 s and shared by
  // every T. A "mark" = { id, x, y, z, t (last info), t0, src, base, tau, conf }; conf = base x exp(-age / tau): a seen holder 0.9 / 16 s, a hit-us shooter 0.8 / 14 s, a heard shot 0.5 /
  // 8 s, so a CT that was seen holding is still believed to be there ~26 s later unless something says otherwise. A mover is no mark (its spot is stale in seconds: suspects()
  // covers it, and its old mark is dropped). Ends: the CT died, it was seen elsewhere ('moved', > 5 m), a T with a clear view of the spot saw nobody there for 0.5 s ('cleared',
  // Bot.memLook), or the confidence ran out ('expired'). The only sources are what the team legitimately learns: sightings, hits, shots (report()); no wallhack.
  memNote(kind, x, z, id, vx, vz, y) {
    const sim = this.sim, t = sim.time, M = this.tmem || (this.tmem = new Map());
    const who = sim.players.get(id);
    if (!who || who.team === this.team) return;   // (an enemy only)
    // (batch C, tPostFocus) with the C4 down the marks live twice as long, and a CT seen MOVING (the one retaking) leaves a short-lived mark where it was seen (the entry it uses): the post-plant Ts used to
    // lose every retaker the moment it moved
    const pp = BOT_TUNING.tPostFocus && sim.bomb && !sim.bomb.done;
    const still = kind === 'shot' || Math.hypot(vx, vz) < 1.6 * MOVE, old = M.get(id), S = MEM_SRC[kind];
    if (!still) {
      if (old) { this.memEnd(old, 'moved'); M.delete(id); this.memRev++; }
      if (pp) { const b = S.base * 0.75; M.set(id, { id, x, z, y: y === undefined ? heightAt(x, z) : y, t, t0: t, src: kind, base: b, tau: 4, conf: b, watch: null }); this.memRev++; bump('tpf.moverMark'); }
      return;
    }
    const tauK = pp ? 2 : 1;
    if (old && Math.hypot(old.x - x, old.z - z) > 5) { this.memEnd(old, 'moved'); M.delete(id); }
    const cur = M.get(id);
    if (cur) { cur.conf = cur.base * Math.exp(-(t - cur.t) / cur.tau); cur.x = x; cur.z = z; cur.y = y === undefined ? cur.y : y; cur.t = t; if (S.base >= cur.conf) { cur.base = S.base; cur.tau = S.tau * tauK; } else { cur.base = cur.conf; } cur.src = kind; cur.watch = null; return; }
    M.set(id, { id, x, z, y: y === undefined ? heightAt(x, z) : y, t, t0: t, src: kind, base: S.base, tau: S.tau * tauK, conf: S.base, watch: null });
    this.memRev++; bump('tmem.new.' + kind);
  }
  memEnd(m, cause) { bump('tmem.end.' + cause); bump('tmem.heldS.' + cause, this.sim.time - m.t); bump('tmem.lifeS.' + cause, this.sim.time - m.t0); }
  marks(min = 0.3) {   // the live marks with conf >= min (cached per tick)
    const sim = this.sim, t = sim.time, M = this.tmem;
    if (!M || !M.size) return [];
    if (this.marksAt !== t) {
      this.marksAt = t; const all = this.marksAll = [];
      for (const [id, m] of M) {
        const q = sim.players.get(id);
        if (!q || !q.alive) { this.memEnd(m, 'dead'); M.delete(id); continue; }
        m.conf = m.base * Math.exp(-(t - m.t) / m.tau);
        if (m.conf < 0.18 || t - m.t > 40) { this.memEnd(m, 'expired'); M.delete(id); continue; }
        all.push(m);
      }
    }
    return this.marksAll.filter(m => m.conf >= min);
  }
  memClear(m) { const M = this.tmem; if (M && M.get(m.id) === m) { this.memEnd(m, 'cleared'); M.delete(m.id); this.marksAt = -1; this.memRev++; } }
  // fireDedupe (misc 3; CT, any difficulty): one molotov / smoke per way in. The pools and clouds that already deny a way in are sim.fires / sim.smokes (up now) and this
  // team's grenades in flight (their landing is predicted with the real grenade physics, flightEnd). dupVeto(kind, x, z, cells, selfId): would a new throw of `kind` ('fire' | 'smoke')
  // whose pool centre is (x, z) (cells = the pool's flood-filled cells, fire only) only repeat one of them? 'spot' = the same ground (fire: the pools overlap >= 35% of the new
  // one or the centres are within a pool radius; smoke: the spots are within a cloud radius), 'lane' = a fire / smoke of this team (the human's included) already denies the
  // same lane (TACTICS.ctPlan.fireLanes, by pool centre), 'smoke' (fire only) = the spot is inside a smoke that is up (the molotov would fizzle). A pool needs >= 2.5 s of
  // burn (smoke 5 s) left to count. Returns { why, by } (by = human | bot | own) or null.
  noteNades() {   // (a cloud on the map has no owner: remember who threw each grenade while it flies)
    const M = this.nadeInfo || (this.nadeInfo = new Map());
    for (const g of this.sim.nades) if (!M.has(g.id)) { M.set(g.id, { owner: g.owner, team: g.team }); if (M.size > 60) M.delete(M.keys().next().value); }
  }
  fireLane(x, z) {
    for (const L of (TACTICS.ctPlan.fireLanes || [])) for (const r of L.rects) if (inR(r, x, z)) return L.name;
    return null;
  }

  entranceHasFriendlyFire(lane) {
    const sim = this.sim;
    if (sim.fires.some(f => f.until > sim.time && sim.players.get(f.owner)?.team === this.team &&
        this.fireLane(f.x, f.z) === lane)) return true;
    return sim.nades.some(g => {
      if (g.team !== this.team || g.kind !== 'fire') return false;
      const end = this.flightEnd(g);
      return !!end.cells.length && this.fireLane(end.x, end.z) === lane;
    });
  }
  flightEnd(g) {   // where a nade of the team in flight comes down: { x, y, z, cells (fire pool, [] = fizzles) }
    const M = this.flight || (this.flight = new Map());
    let m = M.get(g.id);
    if (!m) {
      const n = { x: g.x, y: g.y, z: g.z, vx: g.vx, vy: g.vy, vz: g.vz, rest: g.rest, air: g.air };
      let tt = this.sim.time;
      for (let k = 0; k < 600 && !n.rest; k++) {
        const hit = stepNade(n, 1 / 60); tt += 1 / 60;
        if (g.kind === 'fire' ? ((hit && hit.ny > 0.7) || tt >= g.at) : tt - g.born > 6) break;
      }
      m = { x: n.x, y: n.y, z: n.z, cells: null };
      if (g.kind === 'fire') { const gy = standHeight(n.x, n.z, n.y - NADE.radius); m.cells = n.y - gy > 1.5 ? [] : this.sim.fireCells(n.x, gy, n.z); }
      M.set(g.id, m); if (M.size > 30) M.delete(M.keys().next().value);
    }
    return m;
  }
  dupVeto(kind, x, z, cells, selfId) {
    if (!BOT_TUNING.fireDedupe || this.team !== 'CT') return null;
    const sim = this.sim, t = sim.time, isFire = kind === 'fire', lane = this.fireLane(x, z), R = NADE.fireRadius;
    const set = isFire && cells && cells.length ? new Set(cells.map(c => c[1] * SIZE + c[0])) : null;
    const who = (id) => { const o = sim.players.get(id); return id === selfId ? 'own' : o && !o.brain ? 'human' : 'bot'; };
    const info = this.nadeInfo;
    const pool = (px, pz, pset, left, owner) => {   // one fire pool of this team against a new fire
      if (!isFire || left < 2.5) return null;
      let ov = 0;
      if (set && pset) { for (const k of set) if (pset.has(k)) ov++; }
      if (Math.hypot(px - x, pz - z) <= R + 0.4 || (set && ov / set.size >= 0.35)) return { why: 'spot', by: who(owner) };
      if (lane && this.fireLane(px, pz) === lane) return { why: 'lane', by: who(owner) };
      return null;
    };
    const cloud = (sx, sy, sz, left, owner, mineTeam) => {   // one smoke cloud: against a new fire (it fizzles inside) or a new smoke
      if (isFire) return left > 1.5 && Math.hypot(sx - x, sz - z) < NADE.smokeRadius && Math.abs(sy - heightAt(x, z)) < 3 ? { why: 'smoke', by: who(owner) } : null;
      if (left < 5) return null;
      if (Math.hypot(sx - x, sz - z) <= NADE.smokeRadius) return { why: 'spot', by: who(owner) };
      if (mineTeam && lane && this.fireLane(sx, sz) === lane) return { why: 'lane', by: who(owner) };
      return null;
    };
    for (const f of sim.fires) {
      const o = sim.players.get(f.owner);
      if (!o || o.team !== this.team) continue;
      const v = pool(f.x, f.z, f.set, f.until - t, f.owner);
      if (v) return v;
    }
    for (const s of sim.smokes) {
      const m = info && info.get(s.id);
      const v = cloud(s.x, s.y, s.z, s.until - t, m ? m.owner : 0, !!m && m.team === this.team);
      if (v) return v;
    }
    for (const g of sim.nades) {
      if (g.team !== this.team || g.owner === selfId || (g.kind !== 'fire' && g.kind !== 'smoke')) continue;
      const e = this.flightEnd(g);
      const v = g.kind === 'fire' ? (e.cells.length ? pool(e.x, e.z, new Set(e.cells.map(c => c[1] * SIZE + c[0])), NADE.fireTime, g.owner) : null) : cloud(e.x, e.y, e.z, NADE.smokeTime, g.owner, true);
      if (v) return v;
    }
    return null;
  }
  // ---- Long control (ctLong; Normal / Hard CT, full-buy and force rounds)
  // Setup (called by setupCT): undefined = not this kind of round (the old blocker rules apply), null = no Long holder (counted: long.noPlan.*), else
  // { main, spots: id -> hold spot, idx: bot indexes holding an A slot }. The holder is the non-AWP bot with the most smoke / incendiary (the buy plan's blocker
  // bonus), taking an A slot (a second one from a third A slot, 60% of the rounds that have one); a poor round (nobody holds a smoke or an incendiary) gives Long up before it starts.
  pickLong(bots, layout, style, awp, bi) {
    if (!BOT_TUNING.ctLong || !BOT_TUNING.ctPlan || this.tac() < 1 || this.hasHuman()) return undefined;
    const kind = this.roundKind();
    if (kind !== 'full' && kind !== 'force') return undefined;
    const n = bots.length, no = (why) => { bump('long.noPlan.' + why); return null; };
    if (n < 3) return no('bots');
    if (style === 'ecoSave' || style === 'allMid') return no('style');
    const has = (q, id) => q.nades[id] > 0;
    const cand = bots.filter(q => !awp(q) && (has(q, 'incgrenade') || has(q, 'smokegrenade')));
    if (!cand.length) { bump('long.gaveUp.poor'); return no('poor'); }
    const sc = new Map(cand.map(q => [q, (has(q, 'incgrenade') ? 2 : 0) + (has(q, 'smokegrenade') ? 2 : 0) + (has(q, 'flashbang') ? 0.3 : 0) + (bi && bi.blocker === q.id ? 1.2 : 0) + Math.random() * 0.6]));
    cand.sort((a, b) => sc.get(b) - sc.get(a));
    const main = cand[0], idx = new Set(), bx = bots.indexOf(main);
    if (layout[bx] !== 'A') {
      let j = layout.findIndex((a, k) => a === 'A' && !(k === 0 && awp(bots[0])));
      if (j < 0) j = layout.indexOf('A');   // (the lone A slot is the AWPer's: it swaps places with the holder)
      if (j < 0) return no('layout');
      [layout[bx], layout[j]] = [layout[j], layout[bx]];
    }
    idx.add(bx);
    let second = null;
    if (n >= 5 && layout.filter(a => a === 'A').length >= 3 && Math.random() < (BOT_TUNING.ctLongDoors ? 0.85 : 0.6)) {   // (ctLongDoors: the crossfire holder is the usual call when the layout has the A slot for it)
      const c2 = bots.filter((q, k) => q !== main && layout[k] === 'A' && !awp(q));
      if (c2.length) { second = c2.map(q => [q, (has(q, 'incgrenade') ? 1 : 0) + (has(q, 'smokegrenade') ? 1 : 0) + Math.random()]).sort((a, b) => b[1] - a[1])[0][0]; idx.add(bots.indexOf(second)); }
    }
    const taken = new Set(), spots = new Map(), all = this.longSpots();
    for (const q of [main, second]) {
      if (!q) continue;
      const list = all.filter(h => !taken.has(h)), h = this.weighted(list, list.map(x => q === main ? x.w : x.w2));
      taken.add(h); spots.set(q.id, h);
    }
    return { main: main.id, spots, idx };
  }
  // Every 0.25 s while the round's Long plan is on (before the rotation logic). Ts on Long = distinct living Ts seen / heard on the Long approaches
  // (TACTICS.ctPlan.long.zones) in the last 6 s. Triggers that give Long up: a rush (3+ Ts; 2+ with T utility on Long or the holder hurt; 2+ T grenades into Long; the
  // holder nearly dead under fire) or the holder dead with no trade within 4.5 s, or the A site attacked / B written off (3+ Ts on Short / Stairs / the site). Fewer Ts: the holder keeps holding, calls the team (call('A')), and one CT loops round
  // to Long (Mid or A Short -> Catwalk -> outside -> Long Doors, behind the Ts up the corridor) or comes straight down from the site (longReinforce). Long lost + 12 s of
  // quiet: up to two CTs retake it (longRetake).
  longEval() {
    const L = this.lng, sim = this.sim, t = sim.time, el = t - sim.liveStart;
    if (!L) return;
    const LC = TACTICS.ctPlan.long, hs = [];
    for (const q of this.members()) { const r = this.roles.get(q.id); if (r && r.block && r.block.long && !r.block.done) hs.push([q, r]); }
    const ids = new Set(), through = new Set(); let hot = false;
    for (const c of this.contacts) {
      if (!c.id || t - c.t >= 6 || !c.zone || !LC.zones.includes(c.zone.name)) continue;
      if (BOT_TUNING.ctLongStep && c.kind === 'step' && c.zone.name === 'outlong') continue;   // (round1_fix: footsteps on the T spawn forecourt are every T route's first leg, not "Ts on Long": they gave Long up at 4.5-7.5 s before the holders were in place and rotated the Mid player; a sighting / shot / hit there still counts)
      const e = sim.players.get(c.id);
      if (!e || !e.alive) continue;
      ids.add(c.id);
      if (c.zone.name === 'longA' || c.zone.name === 'longside') { hot = true; through.add(c.id); }   // already up the corridor: the Long Doors are behind them
    }
    const n = ids.size;
    if (n) {
      L.lastContact = t;
      if (!L.contact) {
        L.contact = t; bump('long.contact');
        if (hs.length) { bump('long.heldUntilContact'); bump('long.contactAtSum', Math.round(el)); }
        for (const [, r] of hs) if (r.block.door) bump(r.block.arrived ? 'long.doors.inPlaceAtContact' : 'long.doors.notInPlaceAtContact');   // (ctLongDoors: was the holder at his doors spot when the first T showed up)
      }
    }
    if (hs.length) for (const g of sim.nades) {   // T utility into Long (a flash / smoke / molotov / HE in the corridor, within earshot of a holder)
      if (g.team !== 'T' || L.util.has(g.id) || !inLongArea(g.x, g.z)) continue;
      if (hs.some(([q]) => dist2(q.pos.x, q.pos.z, g.x, g.z) < 45 * MK)) L.util.set(g.id, t);
    }
    let util = 0;
    for (const [gid, gt] of L.util) { if (t - gt < 12) util++; else L.util.delete(gid); }
    const D = L.dead;
    if (D && !D.done && t - D.t >= 4.5) { D.done = true; if (D.traded) bump('long.holderTraded'); else { this.longGiveUp('dead', n); if (adv(this.skill())) return; } }   // (hs below still lists the men who were just called back)
    if (!hs.length) {   // Long lost: once it has been quiet for a while the group takes it back
      if (L.gave && !(t < (L.nextRetake || 0)) && L.retakeN < 1 && L.gaveN < 3 && t - L.gave.t > 14 && t - L.lastContact > 12 && el < 80 && sim.phaseEnd - t > 25 && !(this.rotation && this.rotation.site === 'B') && !this.lost.A && !this.lost.B && this.pressure('A', 8).p < 0.6 && this.pressure('B', 8).p < 0.6) this.longRetake();
      return;
    }
    const hurt = hs.some(([q]) => t - q.brain.lastDamaged < 3), bad = hs.some(([q]) => q.hp < 45 && t - q.brain.lastDamaged < 2.5);
    let why = n >= 3 ? 'n' : util >= 2 ? 'util' : n >= 2 && (util >= 1 || hurt) ? 'mix' : n >= 1 && bad ? 'hurt' : null;
    // ctLongDoors: a stepwise fall-back, doors -> deep Long -> site. 3+ Ts is the rush that gives Long up at once; the weaker rush reads (T utility, 2 Ts with utility / a hit holder, a nearly dead
    // holder) and the plain 2-Ts-through-the-doors / one-T-plus-utility cases first move the doors-tier holders back to a deep Long spot (Long corner / hollow / Pit lip); the same reads from
    // there (or from a holder that was never at the doors) are the old give-up. A hurt holder who has just stepped back is not given up on the same read for 5 s.
    const door = BOT_TUNING.ctLongDoors ? hs.filter(([, r]) => r.block.door) : [];
    if (why && why !== 'n' && door.length) { this.longStepBack(door, why, n); why = null; }
    else if (why && why !== 'n' && L.stepAt && t - L.stepAt < 5 * TK) why = null;   // (the read that moved the holders back must not give Long up on the next tick: 5 s at the deep spot first)
    else if (!why && door.length && (through.size >= 2 || (through.size >= 1 && util >= 1))) this.longStepBack(door, through.size >= 2 ? 'two' : 'util1', n);
    if (why) { bump('long.rush.' + why); this.longGiveUp('rush', n); return; }
    // the Ts hit the A site itself (Short / Stairs / the site floor: 3+ seen, or the site written off) while Long is quiet: the holders come back, the team plays the site together
    const sids = new Set();
    for (const c of this.contacts) if (c.id && t - c.t < 6 && c.zone && (c.zone.name === 'short' || c.zone.name === 'stairs' || c.zone.name === 'ashort' || c.zone.name === 'asite') && (sim.players.get(c.id) || {}).alive) sids.add(c.id);
    if (sids.size >= 3 || this.lost.A || this.lost.B) { this.longGiveUp('site', sids.size); return; }   // (B written off: the whole team plays the retake together)
    if (n >= 1) {
      if (t - L.callAt > 4) { L.callAt = t; this.call('A', 0.9 + 0.4 * n, n); bump('long.call'); }
      if (t >= L.nextRot && L.rotN < 2 && hs.length < 2 && el >= 4) {
        if (BOT_TUNING.longReinfRush && through.size >= 2) { if (!L.reinSkip) { L.reinSkip = true; bump('long.reinforce.skipRush'); } }   // (round2_fix: two Ts already up the corridor: that is the rush, the Mid / A player would walk the 8 s loop into the give-up)
        else this.longReinforce(hs, hot);
      }
    }
  }
  longGiveUp(why, n = 0) {
    const L = this.lng, t = this.sim.time;
    if (!L || L.gaveN >= 3) return;
    for (const q of this.members()) {
      const r = this.roles.get(q.id);
      if (!r || !r.block || !r.block.long || r.block.done) continue;
      r.block.done = true; r.block.gave = why; r.eu = null;   // (back to its A hold; no more early utility to walk back for)
      if (q.brain && q.brain.utilGoal && q.brain.utilGoal.eu) q.brain.utilGoal = null;
      if (r.block.stepAt) { bump('long.fall2'); bump('long.fall2.' + why); }   // (ctLongDoors: the holder had already stepped back to deep Long: the second step, to the site)
    }
    L.gave = { t, why }; L.gaveN++;
    if (why !== 'site') this.lost.long = t;   // (a site attack is not a Long loss: the team just needs everybody on the site)
    bump('long.gaveUp.' + why);
    if (why === 'rush') this.call('A', 2.2, Math.max(2, n));   // the whole team hears it: the usual A rotation logic takes over
  }
  // first fall-back step (ctLongDoors): the doors-tier holders walk back to a deep Long spot (TACTICS.ctPlan.long.fall) and keep holding there (the old rules decide the second step, to the site);
  // the team hears the call. The rest of the early utility is dropped (a thrower under pressure does not walk back to a lineup cell).
  longStepBack(door, why, n = 0) {
    const L = this.lng, t = this.sim.time, LC = TACTICS.ctPlan.long, taken = new Set();
    for (const [q, r] of door) {
      const list = LC.fall.filter(h => !taken.has(h.name)), h = this.weighted(list.length ? list : LC.fall, (list.length ? list : LC.fall).map(x => x.w));
      taken.add(h.name);
      r.block.door = false; r.block.stepAt = t; r.block.name = h.name; r.block.pos = h.pos; r.block.watch = h.watch; r.block.via = null; r.block.arrived = 0;
      r.eu = null;
      if (q.brain && q.brain.utilGoal && q.brain.utilGoal.eu) q.brain.utilGoal = null;
    }
    L.stepAt = t; bump('long.fall1'); bump('long.fall1.' + why);
    if (t - L.callAt > 2) { L.callAt = t; this.call('A', 1.2 + 0.4 * Math.max(1, n), Math.max(1, n)); bump('long.call'); }
  }
  // a Long holder died (botKillHook): if nobody kills the killer within 4.5 s, Long is given up (longEval)
  longDied(v, a) {
    const L = this.lng;
    if (!L || (L.dead && !L.dead.done)) return;
    L.dead = { id: v.id, t: this.sim.time, by: a.id, traded: false, done: false };
  }
  // a T was seen / heard on Long but it is no rush: one more CT goes to Long. Mid player first (loops Mid -> Catwalk -> outside -> Long Doors when the Ts are already up
  // the corridor, else comes straight down the ramp), else a CT of an A site that keeps two others (loops from A Short the same way).
  longReinforce(hs, hot) {
    const L = this.lng, t = this.sim.time, LC = TACTICS.ctPlan.long, all0 = this.members(), bots = all0.filter(q => !(BOT_TUNING.sniperPlay && q.id === this.sniperId && sniperOf(q)));   // (the sniper keeps Mid)
    L.nextRot = t + 8;
    if (all0.length < 3 || (this.rotation && this.rotation.site === 'B') || this.lost.A || this.lost.B) return;
    const free = (r) => r && !r.block && !r.flank && !r.fall && !r.support && !r.rush && !r.roam && !r.fake && !(r.lockUntil && t < r.lockUntil);
    let cand = null, how = null;
    if (this.pressure('mid', 6).p < 1) for (const q of bots) { const r = this.roles.get(q.id); if (r && r.home === 'mid' && !r.rotated && free(r)) { cand = q; how = hot ? 'mid' : 'direct'; break; } }
    if (!cand) {
      const aSite = bots.filter(q => { const r = this.roles.get(q.id); return r && r.home === 'A' && r.area === 'A' && !r.block; });
      if (aSite.length >= 3) { cand = aSite.find(q => { const r = this.roles.get(q.id); return free(r) && !r.anchor; }) || null; how = hot ? 'short' : 'direct'; }
    }
    if (!cand) return;
    const r = this.roles.get(cand.id), used = new Set();
    for (const o of bots) { const ro = this.roles.get(o.id); if (ro && ro.area === 'A' && o !== cand) used.add(ro.hold); }
    let spot, via = null;
    if (how === 'mid' || how === 'short') { via = LC.loop[how].map(v => v.slice()); spot = { name: 'Long loop', pos: LC.loop.end.pos, watch: LC.loop.end.watch }; }
    else {
      const taken = new Set(hs.map(([, hr]) => hr.block.name)), all = BOT_TUNING.ctLongDoors && L.stepAt ? LC.fall : this.longSpots(), list = all.filter(h => !taken.has(h.name));   // (ctLongDoors: once the first holder has stepped back the reinforcement joins him at deep Long, not at the doors)
      spot = this.weighted(list, list.map(x => x.w2));
      if (r.home === 'mid') via = LC.loop.direct.map(v => v.slice());   // (fix: from Mid the plain path to Pit lip / Long road runs through the Long Doors tunnel into the Ts: take the CT spawn / ramp route)
    }
    r.block = { long: true, second: true, rein: how, name: spot.name, pos: spot.pos, watch: spot.watch, via, until: Infinity, thrown: true, done: false, tries: 0, arrived: 0, hits: 0, door: !!BOT_TUNING.ctLongDoors && how !== 'mid' && how !== 'short' && !L.stepAt };
    if (r.home === 'mid') { r.area = 'A'; r.rotated = true; }
    r.peek = null; r.hold = this.freeHold('A', used, false, true); r.lockUntil = t + 10 * TK;
    L.ids.add(cand.id); L.rotN++; L.nextRot = t + 20 * TK;
    bump('long.rot.' + how); bump('long.second.rot');
  }
  longRetake() {
    const L = this.lng, t = this.sim.time, LC = TACTICS.ctPlan.long, bots = this.members();
    if (bots.length < 3) { L.nextRetake = t + 1; return; }   // (round2_fix: an empty pool is asked again in a second, not every 0.25 s tick)
    const free = (r) => r && !r.block && !r.flank && !r.fall && !r.support && !r.rush && !r.roam && !r.fake && !(r.lockUntil && t < r.lockUntil);
    const surv = bots.filter(q => L.ids.has(q.id)), rest = bots.filter(q => !L.ids.has(q.id) && (this.roles.get(q.id) || {}).area === 'A');
    const pool = surv.concat(rest).filter(q => { const r = this.roles.get(q.id); return free(r) || (r && r.block && r.block.long && r.block.done); });
    const pick = pool.slice(0, bots.length >= 4 ? 2 : 1);
    while (pick.length && bots.length - pick.length < 2) pick.pop();
    if (!pick.length) { L.nextRetake = t + 1; return; }
    const taken = new Set();
    pick.forEach((q, i) => {
      const r = this.roles.get(q.id), list = this.longSpots().filter(h => !taken.has(h.name)), h = this.weighted(list, list.map(x => i ? x.w2 : x.w));
      taken.add(h.name);
      r.block = { long: true, second: i > 0, retake: true, name: h.name, pos: h.pos, watch: h.watch, via: null, until: Infinity, thrown: true, done: false, tries: 0, arrived: 0, hits: 0, door: !!BOT_TUNING.ctLongDoors };
      r.eu = null; r.lockUntil = t + 10 * TK; L.ids.add(q.id);
    });
    L.gave = null; L.stepAt = 0; L.retakeN++; delete this.lost.long; L.util.clear();
    bump('long.retake'); bump('long.retake.bots', pick.length);
  }
  // the team's sniper on his Mid post with 3+ CTs alive: he is the last one sent to B (Mid and Short are his lanes; to A he goes, onto a spot over Short)
  midSniper(q) { const r = this.roles.get(q.id); return !!(BOT_TUNING.awpMid && r && r.area === 'mid' && q.id === this.sniperId && adv(this.skill()) && sniperOf(q) && this.members(false).length >= 3); }
  // the same for B once he has helped A from Mid: Short and Mid stay his
  sniperOffB(q) { const r = this.roles.get(q.id); return !!(BOT_TUNING.awpMid && r && r.home === 'mid' && r.area !== 'B' && q.id === this.sniperId && adv(this.skill()) && sniperOf(q) && this.members(false).length >= 3); }
  // TACTICS.ctPlan.midKeep: the one whose post is in rect `at` (the Window) stays there for s seconds, whatever is only heard elsewhere; a hit with 3+ Ts seen (rotate, full) moves him
  midKeeper(q) {
    const K = TACTICS.ctPlan.midKeep, r = K && this.roles.get(q.id), h = r && r.hold && r.hold.pos;
    return !!h && r.area === 'mid' && h[0] > K.at[0] && h[1] > K.at[1] && h[0] < K.at[2] && h[1] < K.at[3] && this.sim.time - this.sim.liveStart < K.s && !this.sim.bomb && this.members(false).length >= 4 && this.tac() >= 1;
  }
  // ---- outpost (a map with TACTICS.outpost; Inferno: Banana): two CTs of a site hold the ground before it from the start. Too many Ts, a man down, a bad wound or a smoke on them:
  // back to the second line; quiet again: up once more; Ts at the site's door: the normal holds
  planOutpost(bots, style, kind, awp) {
    const D = TACTICS.outpost; this.op = null;
    if (this.tac() < 1 || kind === 'eco' || style === 'ecoSave' || style === 'allMid' || (this.roam && !this.roam.ended) || (this.pm && !this.pm.done)) return;
    const free = bots.filter(q => { const r = this.roles.get(q.id); return r && r.home === D.site && r.area === D.site && !r.rush && !r.roam && !r.fake && !r.block && !r.job; });
    if (free.length < 2 || Math.random() >= D.p) return;
    const two = free.sort((a, b) => awp(b) - awp(a)).slice(0, 2);
    for (const q of two) { const r = this.roles.get(q.id); r.op = { h: null, st: '', shift: 0, awp: awp(q) }; r.peek = null; }
    this.op = { live: this.sim.liveStart, state: 'front', at: this.sim.time, n: 2, backs: 0 };
    bump('outpost.plan');
  }
  outpostEval(bomb) {
    const O = this.op, D = TACTICS.outpost, sim = this.sim, t = sim.time;
    const men = this.members().filter(q => { const r = this.roles.get(q.id); if (!r || !r.op) return false; if (r.area !== D.site || r.rotated || r.flank || r.rush || r.roam) { r.op = null; return false; } return true; });
    const end = (why) => { for (const r of this.roles.values()) r.op = null; this.op = null; bump('outpost.end.' + why); };
    if (bomb) return end('plant');
    if (!men.length) return end('none');
    let n = 0, door = 0; for (const c of this.recentEnemies(4)) if (c.zone && D.zones.includes(c.zone.name)) { n++; if (c.zone.name === D.door) door++; }
    const smoke = sim.smokes.some(s => s.until - t > 2 && D.front.some(h => dist2(s.x, s.z, h.pos[0], h.pos[1]) < 4));
    if (O.state === 'front') {
      const why = men.length < O.n ? 'dead' : n > men.length ? 'many' : men.some(q => q.hp < 50 && t - q.brain.lastDamaged < 2) ? 'hurt' : smoke ? 'smoke' : null;
      if (!why) return;
      O.state = 'back'; O.at = t; O.n = men.length; O.backs++; bump('outpost.back.' + why);
      if (why !== 'smoke') this.call(D.site, 1, Math.max(1, n));
    } else if (door || (n >= 3 && t - O.at > 3)) end('lost');
    else if (men.length >= 2 && !smoke && !n && t - O.at > 7 && O.backs < 3 && men.every(q => q.hp > 40) && ![...this.recentEnemies(7)].some(c => c.zone && D.zones.includes(c.zone.name))) { O.state = 'front'; O.at = t; bump('outpost.again'); }
    else if (men.length < 2 && t - O.at > 12) end('alone');
  }
  // send a bot to a site as support (not a full rotation); locked in for a while so it can't flip-flop
  supportTo(q, site, why) {
    const t = this.sim.time, r = this.roles.get(q.id);
    if (!r || (r.area === site && r.rotated)) return false;
    if (this.bombSite() && this.bombSite() !== site) return false;   // (ctBombSeen: nobody is sent away from the C4)
    if (site === 'B' && this.sniperOffB(q) || this.midKeeper(q)) return false;
    const used = new Set();
    for (const o of this.members()) { const ro = this.roles.get(o.id); if (ro && ro.area === site && o !== q) used.add(ro.hold); }
    r.area = site; r.rotated = true; r.peek = null; r.fall = null; r.fake = null; r.rush = null; r.roam = null;
    if (site !== 'A') this.dropBlock(q, r);
    r.hold = this.freeHold(site, used, false, true);
    r.lockUntil = t + 10 * TK; r.support = site; r.humanFor = why === 'humanSupport' ? site : null;
    BOT_STATS.ctRot = (BOT_STATS.ctRot || 0) + 1;
    if (why) BOT_STATS[why] = (BOT_STATS[why] || 0) + 1;
    return true;
  }
  // two of us left against 2+: stay together on one site (the one with the action), crossfire holds close to each other, and use utility
  evalGather(sc) {
    const sim = this.sim, t = sim.time, bots = this.members(), en = this.aliveEnemies();
    // (not with a human on the team; easy bots only sometimes manage it)
    if (bots.length !== 2 || this.members(false).length !== 2 || en < 2 || t - sim.liveStart < 8 || (this.tac() < 1 && !(this.gather || this.gatherOk))) { this.gather = null; return; }
    if (this.gather) {
      const g = this.gather, o = g.site === 'A' ? 'B' : 'A';
      if (t - g.t < 8 * TK || sc[o].p < sc[g.site].p * 2 + 1.5) {
        for (const q of bots) { const r = this.roles.get(q.id); if (r && r.area === g.site) r.lockUntil = Math.max(r.lockUntil || 0, t + 10); }   // keep the holds (and the pair) for as long as the gather lasts
        return;
      }
      this.gather = null;   // the action moved to the other site
    }
    let site = sc.A.p === 0 && sc.B.p === 0 ? null : sc.A.p >= sc.B.p ? 'A' : 'B';
    if (!site) {
      const d = this.deaths[this.deaths.length - 1], cA = center(SITES.A), cB = center(SITES.B);
      site = d ? (dist2(d.x, d.z, cA[0], cA[1]) <= dist2(d.x, d.z, cB[0], cB[1]) ? 'A' : 'B') : ((this.roles.get(bots[0].id) || {}).area === 'B' ? 'B' : 'A');
    }
    const list = HOLDS[site].filter(h => !h.awpOnly);
    let pair = null, bd = Infinity;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const d = dist2(list[i].pos[0], list[i].pos[1], list[j].pos[0], list[j].pos[1]);
      if (d >= 3 * MK && d < bd) { bd = d; pair = [list[i], list[j]]; }
    }
    if (!pair) return;
    bots.forEach((q, i) => {
      const r = this.roles.get(q.id); if (!r) return;
      this.dropBlock(q, r, 'gather');
      r.area = site; r.rotated = true; r.peek = null; r.fall = null; r.fake = null; r.flank = null; r.support = null; r.job = null; r.anchor = false; r.rush = null; r.roam = null;
      r.hold = pair[i]; r.lockUntil = t + 20 * TK;
      q.brain.gatherN = 3;   // grenades to spend covering the site
    });
    this.gather = { site, t };
    BOT_STATS.gather = (BOT_STATS.gather || 0) + 1;
  }
  // the Mid player: pushed hard in Mid -> fall back to CT Mid (and stay there a while)
  evalMid(sc) {
    const t = this.sim.time;
    for (const q of this.members()) {
      const r = this.roles.get(q.id);
      if (!r || r.home !== 'mid' || r.rotated || r.flank) continue;
      if (r.fall && t > r.fall.until) r.fall = null;
      if (!r.fall && sc.mid.n >= 2 && sc.mid.p >= 3 && Math.random() < 0.7) { r.fall = { until: t + rnd(9, 14) }; BOT_STATS.midFall = (BOT_STATS.midFall || 0) + 1; }
    }
  }
  // the Mid player (and anyone idle) backs up the site the contacts point at, before the plant, early on
  // confidence and goes sooner when it is far or bold
  evalSupport(sc) {
    const t = this.sim.time;
    const bots = this.members();
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (!r) continue;
      if (r.support && t > r.lockUntil && sc[r.support].p < 0.3 && !(this.rotation && this.rotation.site === r.support) && !r.flank && !(r.humanFor && this.humanAt && this.humanAt.site === r.humanFor)) {
        // false alarm: back to the post
        const used = new Set();
        r.area = r.home; r.rotated = false; r.support = null; r.humanFor = null; r.hold = this.freeHold(r.home, used, false, false);
        r.noSupportUntil = t + 45;   // no idle "help a site" for a while after a false alarm
        BOT_STATS.ctRotBack = (BOT_STATS.ctRotBack || 0) + 1;
        continue;
      }
      if (r.home !== 'mid' || r.flank || (r.lockUntil && t < r.lockUntil) || r.fall) continue;
      if (r.humanFor && this.humanAt && this.humanAt.site === r.humanFor) continue;   // staying with the human
      const ag = this.aggrOf(r), far = dist2(q.pos.x, q.pos.z, ...FAR_A) > 40 * MK && dist2(q.pos.x, q.pos.z, ...FAR_B) > 40 * MK ? 0.75 : 1;
      const need = (1.35 - 0.5 * ag) * far;
      let site = null, bp = need;
      for (const s of ['A', 'B']) { const v = sc[s]; if (this.rotation && this.rotation.site !== s) continue; if (v.n < 2 && v.p < 2.2) continue; if (v.p >= bp && v.p > sc.mid.p * 1.2 - 0.2) { bp = v.p; site = s; } }
      if (site && r.area !== site && sc[site].n < this.aliveEnemies() && this.lastGuard(q, r)) continue;
      if (site && !(r.rotated && r.area === site)) this.supportTo(q, site, 'ctSupport');
    }
  }
  // the human CT holds / is at a site with too few bots around: the Mid player or a rotator stacks it
  evalHuman() {
    if (!BOT_TUNING.humanIntel) return;
    const sim = this.sim, t = sim.time;
    const hs = this.members(false).filter(q => !q.brain);
    if (!hs.length) { this.humanAt = null; return; }
    if (t - this.humanSupportAt < 12) return;
    for (const h of hs) {
      let site = null;
      for (const s of ['A', 'B']) { const S = SITES[s], c = center(S); if (dist2(h.pos.x, h.pos.z, c[0], c[1]) < 22 * MK) site = s; }
      if (this.humanAt && this.humanAt.id !== h.id && hs.some(o => o.id === this.humanAt.id)) continue;   // one tracked human at a time
      if (!site) { this.humanAt = null; continue; }
      if (!this.humanAt || this.humanAt.id !== h.id || this.humanAt.site !== site) this.humanAt = { id: h.id, site, since: t };
      if (t - this.humanAt.since < 3 || (this.rotation && this.rotation.site !== site)) continue;   // not against a confirmed rotation
      const c = center(SITES[site]);
      const bots = this.members();
      const here = bots.filter(q => dist2(q.pos.x, q.pos.z, c[0], c[1]) < 20 * MK || (this.roles.get(q.id) || {}).area === site).length;
      if (here >= 2) continue;
      let best = null, bd = Infinity;
      for (const q of bots) {
        const r = this.roles.get(q.id);
        if (site === 'B' && this.sniperOffB(q)) continue;
        if (!r || r.area === site || r.flank || (r.lockUntil && t < r.lockUntil) || (r.anchor && r.home !== 'mid')) continue;
        if (r.home !== 'mid' && bots.filter(o => (this.roles.get(o.id) || {}).area === r.area).length < 3) continue;   // don't strip a site
        const d = dist2(q.pos.x, q.pos.z, c[0], c[1]) - (r.home === 'mid' ? 15 * MK : 0);
        if (d < bd) { bd = d; best = q; }
      }
      if (best && this.supportTo(best, site, 'humanSupport')) { this.humanSupportAt = t; return; }
    }
  }
  // back-fire: the Ts are committed through a flank-able zone -> one bold CT (usually Mid) goes round behind them
  evalFlank(sc) {
    const sim = this.sim, t = sim.time, el = t - sim.liveStart;
    if (this.flankN >= 1 || el < 10 || el > 70 || sim.phaseEnd - t < 30) return;
    const bots = this.members();
    if (bots.length < 4 || bots.length < this.aliveEnemies()) return;   // only with numbers: a teammate always stays on site
    for (const fl of TACTICS.ctPlan.flanks) {
      if (this.flankRoll[fl.name] === false || (this.rotation && this.rotation.site !== fl.area)) continue;
      const ids = new Set();
      for (const c of this.contacts) if (c.id && t - c.t < 7 && c.zone && fl.zones.includes(c.zone.name)) ids.add(c.id);
      if (ids.size < (fl.area === 'A' ? 3 : 2) || sc[fl.area].p < 2.5) continue;
      let best = null, bs = Infinity;
      for (const q of bots) {
        const r = this.roles.get(q.id);
        if (!r || r.flank || (r.block && !r.block.done) || (r.anchor && r.home !== 'mid') || (r.lockUntil && t < r.lockUntil)) continue;
        if (r.humanFor && this.humanAt && this.humanAt.site === r.humanFor) continue;
        if (!bots.some(o => o !== q && (this.roles.get(o.id) || {}).area === fl.area && !(this.roles.get(o.id) || {}).flank)) continue;   // a teammate stays on the site
        if (r.home !== 'mid' && bots.filter(o => (this.roles.get(o.id) || {}).area === r.area).length < 2) continue;
        if (r.home !== 'mid' && r.aggr < 0.8) continue;   // normally the Mid player; a very bold rotator may too
        const d = dist2(q.pos.x, q.pos.z, fl.pos[0], fl.pos[1]);
        if (d > 75 * MK) continue;
        const sco = (r.home === 'mid' ? 0 : 25) * MK + d - this.aggrOf(r) * 25 * MK;
        if (sco < bs) { bs = sco; best = q; }
      }
      if (!best) continue;
      const r = this.roles.get(best.id), ag = this.aggrOf(r);
      this.flankRoll[fl.name] = Math.random() < 0.02 + 0.15 * ag;   // decided once per round and flank
      if (!this.flankRoll[fl.name]) continue;
      r.flank = { fl, via: fl.via.slice(), until: t + 24 * TK, arrived: 0 };
      r.fall = null; r.support = null; r.humanFor = null; r.lockUntil = t + 24 * TK; this.flankN++;
      BOT_STATS.flank = (BOT_STATS.flank || 0) + 1;
      return;
    }
  }
  // loot: a human teammate within 9 m of this gun who gains clearly more from it than the bot has first call on it
  humanWants(d, bot) {
    const gain = Math.max(0.5, gunValue(d.ws) - gunValue(bot.inv[1]));
    for (const h of this.sim.players.values()) if (h.alive && !h.bot && h.team === this.team && dist2(h.pos.x, h.pos.z, d.x, d.z) < 9 && gunValue(d.ws) - gunValue(h.inv[1]) > gain - 0.2 && !(d.noPick === h.id)) return true;
    return false;
  }
  // loot: does the team know of this floor gun? A mate died / dropped it there, the kill that dropped it was ours, or one of us has it in view (asked 2-3 times a second, for guns close to a bot)
  gunKnown(d) {
    if (d.forId || this.gunSeen.has(d.id)) return true;
    const sim = this.sim, o = sim.players.get(d.noPick);
    let k = !!o && (o.team === this.team || (!o.alive && dist2(o.pos.x, o.pos.z, d.x, d.z) < 5));
    if (!k) for (const q of this.members(false)) {
      const dx = d.x - q.pos.x, dz = d.z - q.pos.z, D = Math.hypot(dx, dz);
      if (D > 30) continue;
      const f = dirFromAngles(q.yaw, 0);
      if (D > 2 && (dx * f[0] + dz * f[2]) / D < 0.3) continue;
      if (sim.los([q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z], [d.x, d.y + 0.3, d.z])) { k = true; break; }
    }
    if (k) this.gunSeen.add(d.id);
    return k;
  }
  // lootPost: who takes which floor gun in the seconds after the round (id -> drop), the biggest gain first, only what can be reached in the time left; redone twice a second
  postPlan() {
    const sim = this.sim, t = sim.time, left = sim.phaseEnd - t;
    if (this.plMap && t - this.plAt < 0.5) return this.plMap;
    const old = this.plMap || new Map(), M = this.plMap = new Map(), L = [];
    this.plAt = t;
    const w = Math.max(this.sim.periodWins('T'), this.sim.periodWins('CT'));
    if (sim.lastRoundOfHalf() || w > sim.halfLen()) return M;   // (sides swap / the match is over: guns are not carried over)
    const bots = this.members().filter(q => q.brain.sk.tac >= 1);
    for (const d of sim.drops) {
      if (d.kind !== 'gun' || d.forId || !d.ws || WEAPONS[d.w].slot !== 1) continue;
      for (const q of bots) {
        const dd = dist2(q.pos.x, q.pos.z, d.x, d.z);
        if (dd > left * 5.2 * MOVE || q.brain.badDrops.has(d.id) || q.planting || q.defusing) continue;
        const gain = q.brain.lootGain(d);
        if (gain > 0.3 && this.gunKnown(d) && !this.humanWants(d, q)) L.push({ q, d, dd, s: gain * 10 - dd * 0.15 + (old.get(q.id) === d ? 2 : 0) });
      }
    }
    L.sort((a, b) => b.s - a.s);
    const used = new Set();
    let n = 0;
    for (const x of L) {
      if (M.has(x.q.id) || used.has(x.d.id)) continue;
      if (old.get(x.q.id) !== x.d) {   // (the walk really fits; a few path searches per round of planning at most)
        if (x.dd > 2 && ++n > 8) continue;
        const len = x.dd > 2 ? pathLenVia([x.q.pos.x, x.q.pos.z, x.q.pos.y], [], [x.d.x, x.d.z]) : x.dd;
        if (!(len - 1.5 < left * 4.6 * MOVE)) continue;
      }
      M.set(x.q.id, x.d); used.add(x.d.id);
    }
    return M;
  }
  // a teammate (bot or the human) is being shot: the nearest CTs swing to trade (the human gets more help)
  mateEngaged(v, a) {
    const sim = this.sim, t = sim.time, td = BOT_TUNING.tradeDisc && this.tac() >= 1;   // (run 4, tradeDisc: both teams trade, sooner and more often)
    if ((this.team !== 'CT' && !td) || sim.phase !== 'live' || !BOT_TUNING.ctPlan || !BOT_TUNING.ctSwing || sim.bomb) return;
    const last = this.rallyAt.get(v.id);
    if (last !== undefined && t - last < (td ? 0.8 : 1.5)) return;
    this.rallyAt.set(v.id, t);
    const hum = !v.brain, cand = [];
    // never swing into several Ts
    const near = new Set([a.id]);
    for (const c of this.recent(4)) if (c.id && dist2(c.x, c.z, a.pos.x, a.pos.z) < 10) near.add(c.id);   // known contacts only
    const co = coopOn(this.skill(), 'trade');
    if (near.size >= (co ? 3 : 2)) return;
    for (const q of this.members()) {
      if (q === v) continue;
      const b = q.brain, d = dist2(q.pos.x, q.pos.z, v.pos.x, v.pos.z);
      if (d > (hum ? 36 : this.team === 'CT' && td ? Math.min(26, BOT_TUNING.ctTradeR + 4) : td ? 26 : 22) * MK || q.planting || q.defusing || q.hp <= 40 || (b.swing && t < b.swing.until && !(co && b.swing.hold)) || t - b.swingAt < (td ? 3.5 : 6) || (b.enemy && b.visible)) continue;
      const r = this.roles.get(q.id);
      if (this.team === 'T' && (q.c4 || (r && (r.lurk || r.bait)))) continue;
      let pr = hum ? 0.85 : td ? 0.5 + 0.35 * this.aggrOf(r) : 0.1 + 0.35 * this.aggrOf(r);
      if (!hum && r && r.anchor) pr *= td ? 0.7 : 0.5;
      if (r && r.flank) continue;
      if (co || Math.random() < pr) cand.push([d, b]);
    }
    cand.sort((x, y) => x[0] - y[0]);
    const n = hum ? (v.hp < 60 ? 3 : 2) : co ? 2 : 1;
    // stand just behind the victim (away from the shooter), not in the open where they are being hit
    let sx = v.pos.x, sz = v.pos.z;
    { const dx = v.pos.x - a.pos.x, dz = v.pos.z - a.pos.z, L = Math.hypot(dx, dz) || 1, c = nearestWalkable(sx + dx / L * 4, sz + dz / L * 4, 4); if (c >= 0) { sx = (c % SIZE) + 0.5; sz = Math.floor(c / SIZE) + 0.5; } }
    for (let i = 0; i < n && i < cand.length; i++) {
      const b = cand[i][1];
      b.swing = { pt: [sx, sz], look: [a.pos.x, a.pos.z], until: t + (hum ? 4.5 : 2.8) * TK, id: a.id, human: hum };
      b.swingAt = t;
      BOT_STATS[hum ? 'humanAssist' : 'swings'] = (BOT_STATS[hum ? 'humanAssist' : 'swings'] || 0) + 1;
      if (td) bump('trade.swing.' + this.team);
    }
  }
  rotate(site, seen, upgrade) {
    const t = this.sim.time;
    if (!upgrade) {
      if (this.rotation) BOT_STATS.rerotations++;
      else { BOT_STATS.rotations++; BOT_STATS.rotateAt = (BOT_STATS.rotateAt || 0) + t - this.sim.liveStart; BOT_STATS.rotateRight = (BOT_STATS.rotateRight || 0) + (this.sim.plan.site === site ? 1 : 0); }
    }
    const aliveT = this.aliveEnemies();
    const full = seen >= 3 || seen >= aliveT;
    // (batch C, ctHoldSites: with 4+ CTs alive the other site keeps its anchor even when every living T is confirmed here - a late lurker / bait is the one thing that is not counted)
    const keepHold = BOT_TUNING.ctHoldSites && this.tac() >= 1 && this.members().length >= 4;
    const allSeen = seen >= aliveT && aliveT > 1, keepAnchor = this.bombSite() !== site && (!allSeen || this.keepsAnchor());
    if (keepHold && allSeen) bump('hold.anchorKept');
    this.rotation = { site, t: upgrade ? this.rotation.t : t, full, anchor: keepAnchor };
    const bots = this.members();
    const used = new Set();
    for (const q of bots) { const r = this.roles.get(q.id); if (r && r.area === site && !r.rotated) used.add(r.hold); }
    // players from the other site: send one (or all but the anchor on a confirmed hit, everyone
    // if every living T has been seen here); mid always goes
    const others = bots.filter(q => { const r = this.roles.get(q.id); return r && r.home !== site && r.home !== 'mid'; })
      .sort((a, b) => (this.longHolder(a) - this.longHolder(b)) || (this.roles.get(a.id).anchor - this.roles.get(b.id).anchor));   // (a Long holder is the last one sent: he is holding the corridor)
    // commit: send as many as the site is short of (confirmed Ts there minus the defenders already on it)
    const sc0 = center(SITES[site]);
    const defNow = bots.filter(q => { const r = this.roles.get(q.id); return r && r.area === site && dist2(q.pos.x, q.pos.z, sc0[0], sc0[1]) < 24 * MK; }).length;
    const shortBy = BOT_TUNING.commit && this.tac() >= 1 ? Math.max(1, seen - defNow) : 1;
    const sendN = Math.max(0, full ? others.length - (keepAnchor ? 1 : 0) : Math.min(shortBy, others.length - 1));
    const send = new Set(others.slice(0, sendN).map(q => q.id));
    for (const q of bots) {
      const r = this.roles.get(q.id);
      if (!r) continue;
      if (r.flank && r.flank.fl.area !== site) r.flank = null;   // a confirmed hit on the other site ends a flank
      if (r.home === site) { if (r.rotated || (r.rush && r.rush.area !== site)) { r.area = site; r.rotated = false; r.support = null; r.rush = null; r.roam = null; r.hold = this.freeHold(site, used, false, false); } continue; }   // (a stack on the other site comes home)
      const go = (r.home === 'mid' && !(!full && (site === 'B' && this.sniperOffB(q) || this.midKeeper(q)))) || send.has(q.id);
      if (go && !(r.area === site && r.rotated)) {
        r.area = site; r.rotated = true; r.peek = null; r.fall = null; r.support = null; r.humanFor = null; r.fake = null; r.rush = null; r.roam = null;
        if (site !== 'A') this.dropBlock(q, r);   // a blocker sent to B drops the long
        r.hold = this.freeHold(site, used, false, true);
      } else if (!go && r.rotated) {
        r.area = r.home; r.rotated = false; r.support = null; r.humanFor = null; r.hold = this.freeHold(r.home, used, false, false);
      }
    }
  }

  evaluateRetake(bomb) {
    const sim = this.sim, t = sim.time;
    const bots = this.members();
    let R = this.retake;
    if (!R) {
      if (this.team === 'CT') memOf(sim).cur[bomb.site] += 6;
      R = this.retake = { site: bomb.site, t0: t, go: false, firstReady: 0, stage: new Map() };
      const S = TACTICS.staging[bomb.site];
      for (const q of bots) {
        let best = S.spots[0], bd = Infinity;
        for (const s of S.spots) { const d = dist2(q.pos.x, q.pos.z, s[0], s[1]); if (d < bd) { bd = d; best = s; } }
        R.stage.set(q.id, best);
      }
    }
    if (!bots.length) return;
    if (R.go) {
      if (this.rt) this.rtEval(bomb);
      if (this.tac() >= 1) this.refreshRetake(bomb, R, bots);
      return;
    }
    const aliveT = this.aliveEnemies();
    let ready = 0, kit = false;
    for (const q of bots) {
      if (q.defuser) kit = true;
      const s = R.stage.get(q.id);
      if (dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) < 14 * MK || (s && dist2(q.pos.x, q.pos.z, s[0], s[1]) < 3)) ready++;
    }
    if (ready && !R.firstReady) R.firstReady = t;
    const left = bomb.explodeAt - t, need = (kit ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + 5;
    // a human CT still far from the site: give them a few seconds to join the group-up
    const humanFar = BOT_TUNING.humanIntel && this.members(false).some(h => !h.brain && dist2(h.pos.x, h.pos.z, bomb.x, bomb.z) > 28 * MK && !R.stage.has(h.id) && TACTICS.staging[bomb.site].spots.every(s => dist2(h.pos.x, h.pos.z, s[0], s[1]) > 8 * MK));
    const holdForHuman = humanFar && R.firstReady && t - R.firstReady < 9 && left > need + 10;
    // (batch C, ctPostFight + retakeSplit: no gathering at the spawn staging - the CTs that held Long / Mid retake from where they are; the plan's start delays make everyone arrive together. 1.5 s after the plant, 2+ bots)
    const fast = BOT_TUNING.ctPostFight && BOT_TUNING.retakeSplit && BOT_TUNING.rkFast && this.tac() >= 1 && bots.length >= 2 && t - R.t0 >= 1.5 && !holdForHuman && !this.hasHuman();
    // (batch D, ctNoWait) no waiting for anything: the retake starts 0.3 s after the plant for every CT, wherever it is (a lone CT included), bots-only teams, Normal / Hard; the plan's walking speeds make them arrive together
    const nw = BOT_TUNING.ctNoWait && this.tac() >= 1 && !this.hasHuman() && t - R.t0 >= 0.3;
    if (aliveT === 0 || left < need + 3 || fast || nw || (!holdForHuman && (ready >= bots.length || (ready >= 2 && t - R.firstReady > (BOT_TUNING.ctVariety ? 4 : 6)) || (ready >= 2 && ready > aliveT)))) {
      R.go = true; R.goAt = t; BOT_STATS.retakeGo++;
      if (ready < bots.length) BOT_STATS.retakeWait++;
      if (nw && !(aliveT === 0 || left < need + 3 || fast)) bump('noWait.go');
      if (BOT_TUNING.retakeSplit && this.tac() >= 1 && aliveT > 0) this.planRetake(bomb, kit);
      if (this.tac() >= 1) this.assignRetake(bomb, R, bots);
    }
  }

  assignRetake(bomb, R, bots, skipped = null) {
    const t = this.sim.time, target = [bomb.x, bomb.z, bomb.y];
    const left = bomb.explodeAt - t;
    R.defuser = 0;
    let best = Infinity;
    for (const q of bots) {
      if (q === skipped) continue;
      const planned = this.rkPlan?.assign.get(q.id);
      const travel = planned ? planned.delay + planned.travel
        : pathLenVia([q.pos.x, q.pos.z, q.pos.y], [], target) / (5.2 * MOVE);
      const duration = q.defuser ? this.sim.cfg.defuseKitTime : this.sim.cfg.defuseTime;
      if (travel + duration + 0.25 < left && travel + duration < best) {
        best = travel + duration;
        R.defuser = q.id;
      }
    }
    if (!R.defuser && this.rkPlan) {
      this.rkPlan = null;
      return this.assignRetake(bomb, R, bots, skipped);
    }
    if (!R.defuser && skipped) return this.assignRetake(bomb, R, bots);
    R.positions = new Map(bots.map(q => [q.id, { x: q.pos.x, z: q.pos.z, at: t }]));
    R.nextCheck = t + 1;
    R.cover = new Map();
    const used = new Set();
    for (const q of bots) {
      const holds = HOLDS[bomb.site].filter(h => !h.awpOnly && !used.has(h) && dist2(...h.pos, bomb.x, bomb.z) >= 3);
      const hold = holds.sort((a, b) => {
        const cost = h => dist2(...h.pos, q.pos.x, q.pos.z) + 0.65 * dist2(...h.pos, bomb.x, bomb.z);
        return cost(a) - cost(b);
      })[0];
      if (hold) { used.add(hold); R.cover.set(q.id, hold); }
    }
  }

  refreshRetake(bomb, R, bots) {
    const t = this.sim.time;
    if (!R.positions || bots.some(q => !R.positions.has(q.id)) || bots.length !== R.positions.size) {
      this.rkPlan = null;
      this.assignRetake(bomb, R, bots);
      return;
    }
    if (t < R.nextCheck || bomb.defuser) return;
    R.nextCheck = t + 1;
    for (const q of bots) {
      const old = R.positions.get(q.id), move = dist2(q.pos.x, q.pos.z, old.x, old.z);
      if (move >= 2) { R.positions.set(q.id, { x: q.pos.x, z: q.pos.z, at: t }); continue; }
      const planned = this.rkPlan?.assign.get(q.id);
      const waiting = (planned && t < R.goAt + planned.delay + 3.5) || (this.rt && (!this.rt.go || t - this.rt.go < 3.5));
      if (t - old.at > 3.5 && !waiting && (q.id === R.defuser || (planned && q.brain.rkVia?.length))) {
        this.rkPlan = null;
        // A stalled defuser yields the job when a teammate can still finish it.
        this.assignRetake(bomb, R, bots, q.id === R.defuser ? q : null);
        return;
      }
    }
  }
  // batch C (retakeSplit): who retakes through which entry, and when each one starts. Entries RETAKE_ENTRIES[site] (a via-point list from the CT side; `grp` = the side the way in comes from).
  // Each CT's path length through each entry is measured with the nav graph (findPath); the main entry is the one with the shortest total, the second the cheapest one from another side
  // (a different `grp`); the bots that lose the least on the second entry (bots 14 m or more from the bomb only: an anchor on the site stays) take it, floor(n / 2) of them (2 retakers: one
  // each, 75 % of the time; 3+: 90 %). Arrival sync: every CT starts after `delay` s so that all arrive together: the main group at T = the longest ETA, the second group 0.8 s later
  // (ETA = path length / 6.5 m/s). No second entry when the clock does not allow it (the longest ETA + 6 s defuse margin must fit) or a delay would be above 9 s. Bots only (a human on the
  // team keeps the old go); Normal / Hard.
  planRetake(bomb, kit) {
    const sim = this.sim, t = sim.time, E = RETAKE_ENTRIES[bomb.site];
    this.rkPlan = null;
    if (!E || this.hasHuman()) return;
    const left = bomb.explodeAt - t, need = (kit ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + 6, V = 5.2 * MOVE;
    const bots = this.members().filter(q => dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) >= 14 * MK && !q.defusing && !q.planting);
    if (bots.length < 2) { bump('rkSplit.skip.few'); return; }
    const B = [bomb.x, bomb.z, bomb.y];
    const len = bots.map(q => E.map(e => pathLenVia([q.pos.x, q.pos.z, q.pos.y], e.via, B)));
    const tot = E.map((e, i) => len.reduce((s, l) => s + l[i], 0));
    let m = 0; for (let i = 1; i < E.length; i++) if (tot[i] < tot[m]) m = i;
    if (!isFinite(tot[m])) { bump('rkSplit.skip.nopath'); return; }
    // the second entry: another side, the smallest mean loss over the half of the bots that lose least
    const k = Math.floor(bots.length / 2);
    let alt = -1, altCost = Infinity, altOrder = null;
    for (let i = 0; i < E.length; i++) {
      if (i === m || E[i].grp === E[m].grp) continue;
      const ord = bots.map((q, j) => j).filter(j => isFinite(len[j][i])).sort((a, b) => (len[a][i] - len[a][m]) - (len[b][i] - len[b][m]));
      if (ord.length < k) continue;
      const cost = ord.slice(0, k).reduce((s, j) => s + (len[j][i] - len[j][m]), 0) / k;
      if (cost < altCost && cost <= BOT_TUNING.rkMaxExtra) { altCost = cost; alt = i; altOrder = ord.slice(0, k); }   // (a second entry that costs the splitting half more than rkMaxExtra m is not worth the clock)
    }
    const want = Math.random() < (bots.length === 2 ? 0.75 : 0.9) * BOT_TUNING.rkAlt;
    const assign = new Map(), grp = bots.map(() => m);
    if (alt >= 0 && want) for (const j of altOrder) grp[j] = alt;
    const eta = bots.map((q, j) => len[j][grp[j]] / V);
    let T = Math.max(...eta);
    let two = grp.some(g => g !== m);
    const A = bots.map((q, j) => T + (grp[j] === m ? 0 : 0.8));
    if (two && (T + 0.8 + need + 6 > left || Math.max(...A.map((a, j) => a - eta[j])) > 9)) { two = false; for (let j = 0; j < bots.length; j++) grp[j] = m; bump('rkSplit.skip.time'); }
    if (!two) { T = Math.max(...bots.map((q, j) => len[j][m] / V)); }
    // (passive_fix1: the sync delay must not eat the defuse clock - when the group arrival + the FIRST arriver's own defuse + 2 s does not fit, nobody waits: the closest CT goes as it would without the plan)
    let noSync = false;
    { let f = 0; for (let j = 1; j < bots.length; j++) if (len[j][grp[j]] < len[f][grp[f]]) f = j;
      const dtF = bots[f].defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime;
      if (t + T + (two ? 0.8 : 0) + dtF + 2 > bomb.explodeAt) { noSync = true; bump('rkSplit.skip.syncclock'); } }
    bots.forEach((q, j) => {
      const e = E[grp[j]], et = len[j][grp[j]] / V, a = T + (two && grp[j] !== m ? 0.8 : 0), delay = noSync ? 0 : Math.max(0, Math.min(9, a - et));
      let dl = BOT_TUNING.rkSync ? delay : 0, spd = 1;
      // (batch D, ctNoWait + rkSpeed) synchronise by walking speed, not by standing: the closer CT walks the legs at et / a of the run speed (>= 0.55), and only what that cannot absorb is waited (<= 2.5 s)
      if (BOT_TUNING.ctNoWait && BOT_TUNING.rkSpeed && this.tac() >= 1 && dl > 0.2) { spd = Math.min(1, Math.max(0.55, et / a)); dl = Math.min(2.5, Math.max(0, a - et / spd)); bump('rkSpeed.slow'); }
      const lastLeg = pathLenVia(e.via.at(-1), [], B) / V;
      const travel = (et - lastLeg) / spd + lastLeg;
      assign.set(q.id, { e: grp[j], name: e.name, via: e.via.map(v => v.slice()), delay: dl, travel, spd });
    });
    let arrAt = Infinity; for (const [, P] of assign) arrAt = Math.min(arrAt, t + P.delay + P.travel);
    this.rkPlan = { t0: t, site: bomb.site, assign, two, main: E[m].name, alt: two ? E[alt].name : null, arrAt };
    if (BOT_TUNING.rtTogether && this.tac() >= 1) this.rtPlan(bomb);
    bump('rkSplit.plan'); bump(two ? 'rkSplit.two' : 'rkSplit.one'); bump('rkSplit.main.' + E[m].name); if (two) bump('rkSplit.alt.' + E[alt].name);
  }

  // rtTogether (Normal / Hard): the retake goes in as a group. Every CT of the plan runs to the last covered point of its entry's way (the last point before the stretch of the way the
  // common post-plant spots can see), the group waits there only as long as the clock allows, and all go at the same moment: utility first, then the walk in (rtEval / Bot.rtGoal).
  rtPlan(bomb) {
    const sim = this.sim, t = sim.time, RP = this.rkPlan, E = RETAKE_ENTRIES[bomb.site];
    this.rt = null;
    if (!RP) return;
    const G = new Map();
    for (const [id, P] of RP.assign) {
      const q = sim.players.get(id), W = rtWay(q, E[P.e].via, bomb, q.brain.ppList(bomb.site));
      if (W) G.set(id, { ...W, at: 0 });
    }
    if (G.size < 2) return;
    let after = 0; for (const g of G.values()) after = Math.max(after, g.rest / (5 * MOVE));
    let dt = sim.cfg.defuseTime; for (const id of G.keys()) if (sim.players.get(id).defuser) dt = sim.cfg.defuseKitTime;
    this.rt = { t0: t, G, go: 0, first: 0, after, dl: bomb.explodeAt - dt - after - 7 };
    RP.arrAt = this.rt.dl + after;   // (the anchor on the site waits for the group: set for good when it goes)
    bump('rt2.plan');
  }
  rtEval(bomb) {
    const S = this.rt, sim = this.sim, t = sim.time;
    if (S && BOT_TUNING.ctSolo && adv(this.skill()) && this.members(false).length === 1) { this.rt = null; return; }   // (the last one of the group: he plays it alone, soloRetake)
    if (!S || S.go) return;
    let n = 0, ready = 0;
    for (const [id, g] of S.G) {
      const q = sim.players.get(id);
      if (!q || !q.alive || !q.brain || q.brain.saving) { S.G.delete(id); continue; }
      n++;
      if (!g.at && dist2(q.pos.x, q.pos.z, g.pt[0], g.pt[1]) < 3.5) { g.at = t; if (!S.first) S.first = t; }
      if (g.at) ready++;
      if (q.brain.rtuBusy()) S.busyAt = t;
    }
    if (BOT_TUNING.rtUtil && this.tac() >= 1) {
      // the grenades first: the team goes when they are out, behind a flash (two when they have them)
      if (S.fl) {
        const F = S.fl, on = (J) => J.done === 'thrown' || F.some(f => f.J === J && f.b.p.alive && f.b.rtuBusy());
        for (const f of F) if (f.J.done === 'thrown') S.out ??= t;
        if (n && t < S.dl + 3 && this.aliveEnemies() > 0 && t - S.flAt < 5 && (S.out ? t - S.out < 0.8 : F.some(f => on(f.J)))) return;
        bump(S.out ? 'rtu.flash.pop' : 'rtu.flash.none');
      } else if (n && this.aliveEnemies() > 0 && t < S.dl && S.first && t - S.first < 7 && ready && t - (S.busyAt ?? S.first) < 0.7) return;
    }
    const why = !n ? 'none' : ready >= n ? 'ready' : t >= S.dl ? 'clock' : S.first && t - S.first > 7 && ready >= 2 ? 'wait' : this.aliveEnemies() === 0 ? 'clear' : null;
    if (!why) return;
    if (BOT_TUNING.rtUtil && !S.fl && why !== 'none' && why !== 'clear' && t < S.dl + 1) {
      const F = [];
      for (const [id, g] of S.G) { const q = sim.players.get(id), f = g.at && adv(q.brain.sk) && q.brain.rtuFlash(bomb); if (f) F.push([f, q.brain]); }
      F.sort((a, b) => b[0].s - a[0].s);
      if (F.length) {
        S.flAt = t; const [f, b] = F[0]; S.fl = [{ b, J: b.rtuStart(f.l, 'flashbang', f.d, { go: true }) }];
        for (const [, c] of F.slice(1)) { const f2 = c.rtuFlash(bomb, f.l); if (f2) { S.fl.push({ b: c, J: c.rtuStart(f2.l, 'flashbang', f2.d, { go: true }) }); break; } }
        bump('rtu.flash.order' + S.fl.length);
        return;
      }
    }
    // the flash goes first: the holder of one nearest to the site throws it from cover, the rest wait for the pop (2.6 s at most) and swing out behind it
    if (BOT_TUNING.rtFlash && why !== 'clear' && S.th === undefined && t < S.dl + 3) {
      S.th = 0; let bd = Infinity;
      for (const [id, g] of S.G) { const q = sim.players.get(id); if (g.at && q.nades.flashbang > 0 && !q.brain.retakeFlash && !(q.brain.enemy && q.brain.visible)) { const d = dist2(q.pos.x, q.pos.z, bomb.x, bomb.z); if (d < bd) { bd = d; S.th = id; } } }
      if (S.th) { S.pre = t; S.why = why; bump('rt2.flash.order'); }
    }
    if (S.th && t - S.pre < 2.6) {
      const q = sim.players.get(S.th), B = q && q.alive && q.brain, air = sim.nades.some(n => n.owner === S.th && n.w === 'flashbang');
      if (air) S.air = true;
      if (B && !(S.air && !air) && (t - S.pre < 0.6 || B.throwing || air)) return;
      bump(S.air ? 'rt2.flash.pop' : 'rt2.flash.noThrow');
    }
    S.go = t; bump('rt2.go.' + why); bump('rt2.goReady', ready); bump('rt2.goN', n); bump('rt2.goAt', t - S.t0);
    if (this.rkPlan) this.rkPlan.arrAt = t + S.after;
    this.rflashN = 0; this.rflashAt = -9;
  }

  // --- T plan
  setupT() {
    const sim = this.sim, t = sim.time;
    this.tStart = { score: sim.score.T };
    const real = sim.plan.site, other = real === 'A' ? 'B' : 'A';
    const r = Math.random();
    const antiT = this.antiEco() && !this.hasHuman() && Math.random() < 0.6;
    const style = antiT || r < 0.62 ? 'exec' : r < 0.87 ? 'split' : 'fake';
    BOT_STATS.tPlans[style] = (BOT_STATS.tPlans[style] || 0) + 1;
    this.plan = { site: real, cur: style === 'fake' ? other : real, style, switchAt: style === 'fake' ? t + rnd(13, 19) : Infinity };
    const bots = shuffle(this.members());
    const routes = TACTICS.routes[this.plan.cur];
    // one route for most of the team, sometimes a pair takes the other one
    const main = routes.length > 2 ? this.weighted(routes, routes.map(r => r.w)) : Math.random() < routes[0].w ? routes[0] : routes[1];
    const alt = routes.length > 2 ? pick(routes.filter(x => x !== main)) : routes.find(x => x !== main);
    const nAlt = Math.random() < 0.35 ? (Math.random() < 0.5 ? 1 : 2) : 0;
    // (round3_fix, carrierNoLurk: the lurker is the last bot that does not carry the C4 - the carrier-lurker walked to the plant alone; same RNG draws)
    let lurkI = bots.length - 1;
    if (BOT_TUNING.carrierNoLurk && this.tac() >= 1) while (lurkI > 0 && bots[lurkI].c4) lurkI--;
    bots.forEach((q, i) => {
      const role = { route: (i < nAlt ? alt : main).via.slice(), lurk: null };
      if (style === 'split' && i === lurkI && bots.length >= 3) { role.lurk = pick(TACTICS.lurk[real]); role.route = []; }
      this.roles.set(q.id, role);
    });
    if (BOT_TUNING.rushPlays) {
      // Mix in a Long opening on full buys. Leave budget rounds to their own playbook.
      const longDue = this.roundKind() === 'full' && !antiT &&
        (!this.lastLongOpening || sim.roundNum - this.lastLongOpening >= 3) && Math.random() < 0.35;
      const longPlay = TACTICS.rush.T.find(play => play.name === 'Long rush');
      if (bots.length >= 2 && this.tac() >= 1 && longDue && longPlay) {
        const kind = this.roundKind();
        const short = TACTICS.routes.A.find(route => route.name === 'short');
        const play = bots.length >= 4 && kind === 'full' ? { ...longPlay, routes: [longPlay.routes[0], short.via] } : longPlay;
        this.assignRushT(bots, play, kind);
      } else this.rushT(bots);
    }
    const P0 = this.plan;
    if (antiT && !P0.rush) { for (const q of bots) { const rl = this.roles.get(q.id); rl.eco = true; rl.grp = 0; rl.route = main.via.slice(); rl.lurk = null; } bump('econ.antiEcoT'); }   // (run 4: play together, regroup at every via-point; fix 4: one route for all, nAlt ignored, no RNG change)
    else if (BOT_TUNING.tBait && this.tac() >= 1) this.planBait(bots, style);
    const longGroup = bots.filter(q => {
      const r = this.roles.get(q.id);
      return isLongEntry(r.route[0]) && !r.bait && !r.lurk;
    });
    if (longGroup.length >= 2 || P0.rush === 'Long rush') this.lastLongOpening = sim.roundNum;
    if (this.tac() >= 1 && P0.cur === 'A' && !P0.bait && P0.switchAt === Infinity && longGroup.length >= 2) {
      const ready = longGroup.filter(q => !sniperOf(q));
      // (longPop: the thrower is the rear of the group - the furthest from the Long entry - and one with two flashes first; the others swing and trade)
      const rear = BOT_TUNING.longPop ? ready.slice().sort((a, b) => (b.nades.flashbang >= 2) - (a.nades.flashbang >= 2) || dist2(b.pos.x, b.pos.z, ...LONG_ENTRY) - dist2(a.pos.x, a.pos.z, ...LONG_ENTRY)) : ready;
      const thrower = rear.find(q => q.nades.flashbang > 0 && ready.some(o => o !== q && !o.c4));
      const entry = ready.filter(q => !q.c4 && q !== thrower).sort((a, b) => b.pos.x - a.pos.x)[0];
      if (thrower && entry) {
        const trade = ready.find(q => q !== entry && q !== thrower && !q.c4) || thrower;
        P0.longExec = { ids: new Set(longGroup.map(q => q.id)), thrower: thrower.id, entry: entry.id,
          trade: trade.id, until: t + 17, popAt: 0, nextTry: t, tries: 0 };
      }
    }
    const kind = this.roundKind();
    if (BOT_TUNING.tDefault && this.skill().tDef > 0 && (kind === 'full' || kind === 'force') && !antiT && !P0.rush && !P0.bait && !P0.longExec &&
        style !== 'fake' && bots.length >= 3 && Math.random() < this.skill().tDef) this.planDefault(bots);
  }
  // ---- tDefault: the info-first opening (Hard). Posts are the first via points of the routes (the edge of each area, still on
  // the T side) - Long (covered spot in the doors), Top Mid, the B tunnels entrance, Mid - filled in that order of value, nearest bot
  // first; the C4 carrier takes the B or Top Mid post (never alone on Long / Mid). No lurk, no route until the commit.
  planDefault(bots) {
    const P = this.plan, R = TACTICS.routes, D = TACTICS.longOpening;
    const viaOf = (site, name) => (R[site].find(r => r.name === name) || {}).via;
    const posts = TACTICS.defaultPosts || [
      { key: 'B', pos: viaOf('B', 'tunnels')[0], watch: [viaOf('B', 'tunnels')[1]], safe: true },
      { key: 'long', pos: D.cover, watch: [D.exit], safe: false },
      { key: 'top', pos: viaOf('A', 'short')[0], watch: [viaOf('A', 'short')[1], viaOf('B', 'mid')[0]], safe: true },
      { key: 'mid', pos: viaOf('B', 'mid')[0], watch: [viaOf('B', 'mid')[1]], safe: false },
      { key: 'B2', pos: viaOf('B', 'tunnels')[0], watch: [viaOf('B', 'tunnels')[1]], safe: true },
    ];
    const free = bots.slice(), out = new Map();
    const carrier = free.find(q => q.c4);
    for (const post of posts) {
      if (!free.length) break;
      let pickQ = null, bd = Infinity;
      for (const q of free) {
        if (q === carrier && !post.safe) continue;
        const d = dist2(q.pos.x, q.pos.z, post.pos[0], post.pos[1]);
        if (d < bd) { bd = d; pickQ = q; }
      }
      if (!pickQ) continue;
      free.splice(free.indexOf(pickQ), 1);
      out.set(pickQ.id, post);
    }
    for (const q of bots) {
      const r = this.roles.get(q.id), post = out.get(q.id);
      if (!r) continue;
      r.def = post ? { pos: post.pos, watch: post.watch, key: post.key } : { pos: posts[0].pos, watch: posts[0].watch, key: 'B' };
      const hid = BOT_TUNING.midLane && adv(this.skill()) && inLane(r.def.pos[0], r.def.pos[1]) ? laneOut(...(r.def.key === 'mid' ? [77.5, 90.5] : r.def.pos)) : null;
      if (hid) { r.def.pos = r.def.home = hid; r.def.watch = [[70.5, 63], ...r.def.watch]; r.def.still = true; }   // (Top Mid / Mid: beside the lane, not in it)
      else if (BOT_TUNING.defPlay) { const v = losSpot(this.sim, r.def.pos[0], r.def.pos[1], 2.5, r.def.watch[0]); r.def.home = r.def.pos; if (v) { r.def.pos = v; bump('tDefault.vary'); } }   // (not the same cell every round)
      r.lurk = null;
    }
    P.style = 'default'; P.switchAt = Infinity;
    P.def = { commitAt: this.sim.liveStart + (BOT_TUNING.defStage ? rnd(30, 40) : rnd(28, 38)), done: false, pickAt: 0, ctDead0: teamBrain(this.sim, 'CT').deaths.length };
    BOT_STATS.tPlans.default = (BOT_STATS.tPlans.default || 0) + 1;
  }
  // the CTs the default found per site: unique CTs seen / heard (zone weights), our deaths there (x1.5), CTs we killed there (-1)
  defaultRead() {
    const sim = this.sim, t = sim.time, E = { A: 0, B: 0 };
    for (const c of this.recentEnemies(20)) for (const s of ['A', 'B']) E[s] += (c.zone?.w[s] || 0) * (c.kind === 'see' || c.kind === 'hit' ? 1 : 0.6);
    for (const d of this.deaths) if (t - d.t < 30) { const z = zoneOf(d.x, d.z); for (const s of ['A', 'B']) E[s] += 1.5 * (z?.w[s] || 0); }
    for (const d of teamBrain(sim, 'CT').deaths) if (t - d.t < 30) { const z = zoneOf(d.x, d.z); for (const s of ['A', 'B']) E[s] -= (z?.w[s] || 0); }
    return E;
  }
  defaultEval() {
    const P = this.plan, D = P.def, sim = this.sim, t = sim.time;
    const ctDead = teamBrain(sim, 'CT').deaths.length - D.ctDead0, lost = this.deaths.length;
    if (ctDead > 0 && !D.pickAt) D.pickAt = t;   // an opening pick: go while they are a player down
    const why = t >= D.commitAt ? 'time' : D.pickAt && t >= D.pickAt + 2 ? 'pick' : lost >= 2 ? 'lost' : sim.phaseEnd - t < 70 ? 'late' : null;
    if (!why) return;
    const E = this.defaultRead(), site = Math.abs(E.A - E.B) < 0.4 ? sim.plan.site : E.A < E.B ? 'A' : 'B';
    D.done = true; D.why = why; P.site = P.cur = site; P.rotated = true;   // (a committed default does not rotate again on the usual stall rule)
    for (const q of this.members()) {
      const r = this.roles.get(q.id);
      if (!r) continue;
      // the route of the site whose first via point is nearest to where the bot stands (the Long post goes Long, the B post goes tunnels...)
      let best = null, bd = Infinity;
      for (const R of TACTICS.routes[site]) { const d = pathLenVia([q.pos.x, q.pos.z], [], R.via[R.via.length - 1]); if (d < bd) { bd = d; best = R; } }
      r.def = null; r.route = best ? best.via.slice() : []; r.lurk = null;
      while (r.route.length > 1 && dist2(q.pos.x, q.pos.z, r.route[0][0], r.route[0][1]) < 3) r.route.shift();
      // defStage: the last via before the site is where this bot waits for the rest (a route already that close has no stage)
      r.goAt = 0; r.stage = BOT_TUNING.defStage && why === 'time' && r.route.length >= 2 ? this.coverStage(r.route, site) : null;
    }
    if (BOT_TUNING.setups && this.tac() >= 1 && this.lineups()) for (const r of this.roles.values()) r.stage = null;   // (setups: the group gathers at the hidden stage of its way in instead)
    else if (BOT_TUNING.defStage && why === 'time') { D.stageBy = t + 6; D.go = 0; }   // (a timed commit regroups before the hit; after a pick / two losses the team goes at once - waiting there cost default rounds 53% -> 39%)
    bump('tDefault.commit.' + why); bump('tDefault.site.' + site);
  }
  // defStage: where a committed bot waits - the latest via before the site that no CT hold / peek spot of that site sees (eye to chest), else a hidden cell
  // within 4 m of it; the via itself as a last resort. The stage is inserted into the route (it may be a new cell next to a via).
  coverStage(route, site) {
    const sim = this.sim, eyes = (HOLDS[site] || []).map(h => h.pos).concat(TACTICS.peeks.filter(k => k.area === site).map(k => k.pos), SPOTS[site].hold);
    const hidden = (c) => eyes.every(e => !sim.los([e[0], heightAt(e[0], e[1]) + 1.62 * BK, e[1]], [c[0], heightAt(c[0], c[1]) + 1.1 * BK, c[1]]));
    for (let i = route.length - 2; i >= 0; i--) {
      if (hidden(route[i])) return route[i];
      for (let k = 0; k < 14; k++) {
        const c = randomWalkableIn({ x0: route[i][0] - 4 * MK, z0: route[i][1] - 4 * MK, x1: route[i][0] + 4 * MK, z1: route[i][1] + 4 * MK });
        if (dist2(c[0], c[1], route[i][0], route[i][1]) <= 4.5 * MK && hidden(c) && isFinite(pathLenVia(c, [], route[i]))) { route.splice(i + 1, 0, c); bump('tDefault.stageCover'); return c; }
      }
    }
    bump('tDefault.stageOpen');
    return route[route.length - 2];
  }
  // ---- setups: the hit on a site. The Ts of a way in (lane: long / short / tunnels / mid) gather at its stage - cells no CT hold sees - while those with grenades walk to a lineup and throw; then the
  // flashes; everybody goes on the pop. A fight, a loss or the clock ends the waiting at once.
  laneOf(q) {
    const r = this.roles.get(q.id), site = this.siteT();
    if (!r || r.lurk || r.bait || r.awpT || r.noise || r.def || r.pm) return null;
    if (r.route.length) {
      const l = r.route[r.route.length - 1], R = (TACTICS.routes[site] || []).find(x => { const v = x.via[x.via.length - 1]; return v[0] === l[0] && v[1] === l[1]; });
      if (R) { r.lane = R.name; r.laneSite = site; }
    }
    return r.lane && r.laneSite === site && SETUPS.T[site + ':' + r.lane] ? r.lane : null;
  }
  // a doorway (pt) with a smoke in it, or one on its way there
  doorSmoked(pt) {
    const t = this.sim.time, near = (x, z) => dist2(x, z, pt[0], pt[2]) < 6;
    return this.sim.smokes.some(s => s.until - t > 6 && near(s.x, s.z)) || this.members().some(q => { const b = q.brain, T = b && b.throwing, u = b && b.utilGoal; return (T && T.id === 'smokegrenade' && T.target && near(T.target.x, T.target.z)) || (u && u.id === 'smokegrenade' && u.target && near(u.target.x, u.target.z)); });
  }
  // no lone exec grenades while the group can still gather for its hit
  hitPending(q) {
    const H = this.hit;
    if (!BOT_TUNING.setups || this.tac() < 1 || !this.lineups() || this.sim.bomb) return false;
    if (H && H.live === this.sim.liveStart && H.site === this.siteT()) return !H.go && H.ids.has(q.id);
    const P = this.plan, t = this.sim.time;   // (the conditions of hitEval)
    return !!P && P.switchAt === Infinity && !(P.bait && !P.bait.decided) && this.sim.phaseEnd - t >= 32 && !!this.laneOf(q) && this.members().some(o => o !== q && this.laneOf(o));
  }
  hitEval() {
    const P = this.plan, sim = this.sim, t = sim.time, site = P.cur;
    if (!BOT_TUNING.setups || this.tac() < 1 || !this.lineups() || sim.bomb || (this.pm && !this.pm.done)) return;
    let H = this.hit && this.hit.live === sim.liveStart ? this.hit : null;
    if (H && H.site !== site) { if (!H.go) this.hitGo(H, 'switch'); H = null; }
    if (!H) {
      if (t < (this.hitNext || 0)) return;
      if ((P.bait && !P.bait.decided) || P.switchAt !== Infinity || sim.phaseEnd - t < 32) return;
      const on = [];
      for (const q of this.members()) { const l = this.laneOf(q); if (l) { const s = SETUPS.T[site + ':' + l].stage[0]; on.push({ q, l, s, d: dist2(q.pos.x, q.pos.z, s[0], s[1]) }); } }
      const first = on.find(o => o.d < 9 && Math.abs(o.q.pos.y - heightAt(o.s[0], o.s[1])) < 3);
      if (!first) return;
      const rush = !!(this.roles.get(first.q.id) || {}).rush, lim = rush ? 26 : 40;
      if (on.filter(o => o.d < lim).length < 2) return;
      const mem = on.filter(o => o.d < 9 || (o.d < lim && pathLenVia([o.q.pos.x, o.q.pos.z, o.q.pos.y], [], o.s) < lim));
      if (mem.length < 2) { this.hitNext = t + 0.75; return; }   // (path searches: not every time)
      H = this.hit = { live: sim.liveStart, site, t0: t, ids: new Map(mem.map((o, i) => [o.q.id, { l: o.l, k: mem.slice(0, i).filter(x => x.l === o.l).length }])), jobs: [], fl: 0, go: 0, by: t + (rush ? 6 : 9), n: mem.length };
      this.hitJobs(H, mem.map(o => o.q));
      bump('setup.hit'); bump('setup.hit.' + site + '.' + first.l); bump('setup.hitJobs', H.jobs.length);
      return;
    }
    if (H.go) return;
    const mem = this.members().filter(q => H.ids.has(q.id)), B = (q) => q.brain;
    const S = (q) => { const m = H.ids.get(q.id); return SETUPS.T[H.site + ':' + m.l].stage; };
    if (mem.some(q => B(q).enemy && B(q).visible || t - B(q).lastDamaged < 0.6) || mem.length < H.n) return this.hitGo(H, 'fight');
    for (const J of H.jobs) {
      if (J.done) continue;
      const q = sim.players.get(J.id), b = q && q.brain;
      if (!q || !q.alive || !b || J.tries >= 3 || t > J.until || !(q.nades[J.id2] > 0)) { J.done = 'lost'; bump('setup.lost.' + J.l.k); continue; }
      const busy = (b.utilGoal && b.utilGoal.setup) || (b.throwing && b.throwing.setup);
      if (J.l.k === 'flash' && H.jobs.some(o => o !== J && o.id === J.id && !o.done && o.l.k !== 'flash')) continue;   // (its smoke / HE first: the flashes wait for all of those)
      if (!busy && !b.throwing) b.setupGo(J);
    }
    const open = H.jobs.filter(J => !J.done), late = t >= H.by;
    if (!H.fl) {
      const there = mem.filter(q => H.jobs.some(J => J.id === q.id && !J.done) || S(q).some(s => dist2(q.pos.x, q.pos.z, s[0], s[1]) < 4)).length;
      if (late || (!open.some(J => J.l.k !== 'flash') && there === mem.length)) {
        H.fl = t;
        for (const J of open) if (J.l.k !== 'flash') J.done = 'late';
        // (go in as the smokes stand, not while they still fly)
        H.land = Math.max(t, ...H.jobs.filter(J => J.done === 'thrown' && J.l.k !== 'flash').map(J => J.at + J.l.air + (J.l.k === 'smoke' ? 0.2 : -0.4)));
      }
    }
    if (H.fl) {
      const F = H.jobs.filter(J => J.l.k === 'flash'), out = F.filter(J => J.done === 'thrown');
      if (F.some(J => !J.done) && t < H.fl + 3 + Math.max(0, H.land - H.fl)) return;
      if (out.length) { if (t >= Math.min(...out.map(J => J.at)) + WEAPONS.flashbang.fuse - 0.3) this.hitGo(H, 'flash'); }
      else if (t >= H.land - 0.3) this.hitGo(H, H.jobs.some(J => J.done === 'thrown') ? 'smoke' : 'dry');
    }
  }
  hitGo(H, why) {
    H.go = this.sim.time; bump('setup.go.' + why); bump('setup.wait', H.go - H.t0); bump('setup.thrown', H.jobs.filter(J => J.done === 'thrown').length);
    for (const J of H.jobs) if (!J.done) J.done = 'go';
    for (const q of this.members()) {
      const b = q.brain, r = this.roles.get(q.id);
      if (!H.ids.has(q.id) || !r) continue;
      if (b.utilGoal && b.utilGoal.setup) b.utilGoal = null;
      if (b.throwing && b.throwing.setup && !b.throwing.primed) b.throwing = null;
      if (why !== 'switch') r.route = [];
    }
  }
  // who throws what: two smokes, a molotov, an HE, two flashes at most, each from the lineup nearest to a bot that has the grenade; not two of them to the same place
  hitJobs(H, bots) {
    const have = new Map(bots.map(q => [q.id, { ...q.nades }])), n = new Map(), t = this.sim.time, lanes = new Set([...H.ids.values()].map(m => m.l));
    const near = (l) => H.jobs.some(J => J.l.k === l.k && dist2(J.l.end[0], J.l.end[2], l.end[0], l.end[2]) < 5) || (l.k === 'smoke' && this.sim.smokes.some(s => dist2(s.x, s.z, l.end[0], l.end[2]) < 4 && s.until - t > 8));
    for (const k of ['smoke', 'fire', 'flash', 'smoke', 'he', 'flash']) {
      let best = null, bs = 0;
      const id = k === 'smoke' ? 'smokegrenade' : k === 'fire' ? 'molotov' : k === 'he' ? 'hegrenade' : 'flashbang';
      for (const q of bots) {
        if (!(have.get(q.id)[id] > 0)) continue;
        const mine = n.get(q.id) || [];
        if (k !== 'flash' ? mine.some(x => x !== 'flash') : mine.includes('flash')) continue;   // (one throw before the flashes, one flash)
        for (const lane of lanes) for (const l of SETUPS.T[H.site + ':' + lane].list) {
          if (l.k !== k || l.far) continue;
          const d = dist2(q.pos.x, q.pos.z, l.from[0], l.from[1]);
          if (d > 15 || Math.abs(q.pos.y - heightAt(l.from[0], l.from[1])) > 3 || near(l)) continue;
          if (H.jobs.some(J => J.id !== q.id && dist2(J.l.from[0], J.l.from[1], l.from[0], l.from[1]) < 0.9)) continue;
          const s = l.s * (0.6 + 0.8 * Math.random()) * (1 - d / 30) * (q.c4 ? 0.7 : 1);
          if (s > bs) { bs = s; best = { q, l }; }
        }
      }
      if (!best) continue;
      have.get(best.q.id)[id]--; n.set(best.q.id, (n.get(best.q.id) || []).concat(k));
      H.jobs.push({ H, id: best.q.id, id2: id, l: best.l, tries: 0, done: null, at: 0, until: H.by + 5 });
    }
  }
  evaluateT() {
    const P = this.plan, sim = this.sim, t = sim.time;
    if (!P) return;
    if (sim.bomb && !this.plantedSite) this.plantedSite = sim.bomb.site;
    if (P.def && !P.def.done) { this.defaultEval(); return; }
    if (P.def && P.def.stageBy && !P.def.go) {   // defStage: everyone at its stage (or out of time / already fighting at the site): go together
      const D = P.def, mem = this.members();
      const ready = mem.every(q => { const r = this.roles.get(q.id); return !r || !r.stage || !r.route.includes(r.stage) || dist2(q.pos.x, q.pos.z, r.stage[0], r.stage[1]) < 3.5; });
      const sc = center(SITES[P.cur]), fight = mem.some(q => q.brain && q.brain.enemy && q.brain.visible && dist2(q.pos.x, q.pos.z, sc[0], sc[1]) < 28 * MK);   // (a fight at the site itself; a duel elsewhere on the map is no reason to go early)
      if (ready || fight || t >= D.stageBy || sim.phaseEnd - t < 35) {
        D.go = t; bump('tDefault.go.' + (ready ? 'ready' : fight ? 'fight' : 'time'));
        // one hit, not a trickle: a bot with a shorter way left waits that much longer at its stage (<= 6 s), so the group reaches the site together
        if (!fight) {
          const sc = center(SITES[P.cur]), rem = new Map();
          for (const q of mem) { const r = this.roles.get(q.id); if (r && r.stage && r.route.includes(r.stage) && dist2(q.pos.x, q.pos.z, r.stage[0], r.stage[1]) < 3.5) { const L = pathLenVia([q.pos.x, q.pos.z], r.route.slice(r.route.indexOf(r.stage) + 1), sc); if (isFinite(L)) rem.set(q.id, L); } }
          const mx = Math.max(0, ...rem.values());
          for (const [id, L] of rem) { const r = this.roles.get(id); r.goAt = t + Math.min(3, (mx - L) / (5 * MOVE)); }
        }
      }
    }
    this.pmEval();
    this.hitEval();
    if (P.bait) { if (!P.bait.decided) this.baitRead(P.bait); else if (P.bait.out === 'rotate' && !P.bait.counted && sim.bomb) { P.bait.counted = true; if (sim.bomb.site === P.bait.site) bump('bait.rotateDone'); } }
    if (t >= P.switchAt) {
      P.cur = P.site; P.switchAt = Infinity;
      for (const r of this.roles.values()) r.route = [];
    }
    // two of us left: stay together, same route, no lurking (utility + trades come from the usual exec / ally logic)
    if (BOT_TUNING.gather && !P.grouped && !sim.bomb && this.members().length === 2 && this.members(false).length === 2 && this.aliveEnemies() >= 2 && t - sim.liveStart > 8 && (this.tac() >= 1 || this.gatherOk)) {
      let via = (TACTICS.routes[P.cur][0] || {}).via;
      if (BOT_TUNING.tPairRoute && adv(this.skill())) {
        let b = Infinity;
        for (const R of TACTICS.routes[P.cur]) { const l = Math.max(...this.members().map(q => pathLenVia([q.pos.x, q.pos.z, q.pos.y], R.via.slice(-1), center(SITES[P.cur])))); if (l < b) { b = l; via = R.via.slice(-1); } }
      }
      if (via) { for (const q of this.members()) { const r = this.roles.get(q.id); if (r) { r.route = via.slice(); r.lurk = null; } } P.grouped = true; BOT_STATS.tGroup = (BOT_STATS.tGroup || 0) + 1; }
    }
    // Consider one site switch when recent evidence points to a stack and the
    // carrier still has time to reach the other plant.
    if (sim.bomb || P.rotated || P.switchAt !== Infinity || (P.bait && !P.bait.decided) || sim.phaseEnd - t < 35) return;
    const S = SITES[P.cur], [cx, cz] = center(S);
    const stallR = BOT_TUNING.stallNear && this.tac() >= 1 ? 20 * MK : 30 * MK;   // (round2_fix, stallNear: deaths on Long / in the tunnel (25 m out) are no "stall at the site")
    const lost = this.deaths.filter(d => t - d.t < 15 && dist2(d.x, d.z, cx, cz) < stallR).length;
    const alive = this.members(false).length;
    if (alive < 2) return;
    const here = this.pressure(P.cur, 12), other = P.cur === 'A' ? 'B' : 'A', there = this.pressure(other, 12);
    if (this.tac() >= 1) {
      const seen = [...this.recentEnemies(7)].filter(c => (c.kind === 'see' || c.kind === 'hit') && (c.zone?.w[P.cur] || 0) >= 0.7);
      const pinned = seen.length >= 3 || (seen.length >= 2 && lost >= 1);
      if ((!pinned && !(lost >= 2 && here.n >= 2)) || here.n <= there.n) return;
      const origin = this.members(false).find(q => q.c4);
      const target = center(SITES[other]);
      if (!origin && BOT_TUNING.tDropClock && adv(this.skill())) {
        const D = sim.drops.find(d => d.kind === 'c4');
        if (D && (Math.min(...this.members(false).map(q => dist2(q.pos.x, q.pos.z, D.x, D.z) * 1.3)) + pathLenVia([D.x, D.z, D.y], [], target)) / (4.5 * MOVE) + sim.cfg.plantTime + 8 >= sim.phaseEnd - t) return;
      }
      if (origin && (origin.planting || pathLenVia([origin.pos.x, origin.pos.z], [], target) / (4.5 * MOVE) + sim.cfg.plantTime + 8 >= sim.phaseEnd - t)) return;
      P.cur = other; P.rotated = true;
      for (const r of this.roles.values()) {
        r.route = []; r.lurk = null; r.bait = null; r.bw = null; r.noise = null; r.awpT = null;
      }
      BOT_STATS.tRotates = (BOT_STATS.tRotates || 0) + 1;
      return;
    }
    if (lost < 2 || sim.phaseEnd - t < 45) return;
    if (here.n >= 2 && here.n > there.n && Math.random() < 0.7) {
      P.cur = other; P.rotated = true;
      for (const r of this.roles.values()) { r.route = []; r.lurk = null; }
      BOT_STATS.tRotates = (BOT_STATS.tRotates || 0) + 1;
    } else P.rotated = true;   // decided to keep going
  }
  siteT() { return this.plan ? this.plan.cur : this.sim.plan.site; }

  // --- economy: one decision per team per round
  buyPlan() {
    const sim = this.sim;
    if (this.buyInfo && this.buyInfo.round === sim.roundNum) return this.buyInfo;
    if (BOT_TUNING.buySmart && this.tac() >= 1) this.foeBuy();
    const T = this.team === 'T';
    // Hard CTs force when they can afford the MP9 and Kevlar together.
    const ctHardBuy = !T && this.skill().sharp;
    const forceBudget = ctHardBuy ? CT_FORCE_BUDGET : BOT_TUNING.ecoForce;
    const mem = [...sim.players.values()].filter(q => q.team === this.team);
    const avg = mem.reduce((s, q) => s + q.money, 0) / Math.max(1, mem.length);
    const full = T ? 3600 : 3900;
    let mode, save = false;
    if (sim.pistolRound()) mode = 'pistol';   // round 1 and the first round after halftime (overtime halves start with $10,000)
    else if (otOn(sim)) { mode = 'full'; bump('ot.buyPlan.' + (avg >= full ? 'rich' : 'poor')); }   // overtime: always the full plan (buy() degrades to the best affordable gear; never an eco / half / force-save round)
    else if (BOT_TUNING.ecoLess && this.tac() >= 1 && !sim.lastRoundOfHalf() && !sim.matchPoint(this.team) && !sim.matchPoint(T ? 'CT' : 'T')) {
      // ecoLess: buying power = cash + (most of) the value of the primary a survivor still holds; a rifle already in hand is not bought again
      const held = mem.reduce((a, q) => a + (q.alive && q.inv[1] && WEAPONS[q.inv[1].id] ? (WEAPONS[q.inv[1].id].price || 0) : 0), 0);
      const eff = avg + 0.85 * held / Math.max(1, mem.length), prev = this.buyInfo ? this.buyInfo.mode : '';
      if (eff >= (T ? BOT_TUNING.ecoFullT : BOT_TUNING.ecoFullCT)) { mode = 'full'; if (avg < full) bump('econ.lessFull'); }
      else if (BOT_TUNING.ctEco && !T && adv(this.skill()) && !this.hasHuman() && !(this.lastBuy && this.lastBuy.rn === sim.roundNum - 1 && this.lastBuy.mode === 'eco') && eff < 3000 && avg + sim.lossPay('CT') >= 4000) { mode = 'eco'; save = true; bump('econ.ctSave'); }
      else if (eff >= forceBudget) { mode = 'force'; bump('econ.lessForce'); }
      else if (prev === 'eco' && avg >= 1900) { mode = 'half'; bump('econ.lessHalf'); }
      else mode = 'eco';
    } else if (avg >= full) mode = 'full';
    else {
      const other = T ? 'CT' : 'T';
      const last = sim.lastRoundOfHalf() || sim.matchPoint(this.team) || sim.matchPoint(other);   // last round of a half / match point: nothing to save for
      const next = avg + sim.lossPay(this.team);
      if ((last && avg >= 1500) || (ctHardBuy && avg >= forceBudget)) mode = 'force';
      else if (avg >= 2400 && next < full + 300) mode = 'force';   // saving wouldn't buy a full round anyway
      else mode = 'eco';
      if (mode === 'eco' && BOT_TUNING.econ && this.tac() >= 1 && next >= full && next < full + 800 && mem.filter(q => q.brain && q.money >= 1900).length >= 2) { mode = 'half'; bump('econ.half'); }   // (run 4: saving would barely reach a full buy next round (income < full + 800) and two or more can afford an SMG + armour: a mixed round, the rest save)
    }
    if ((mode === 'eco' || mode === 'half') && sim.eco.id === 'quick') mode = 'force';   // (halves of 3-4 rounds: nothing to save for)
    let awper = 0, sniperEco = 0, awpFrom = 0, awpPass = 0, awpTo = 0;
    const rich = mem.filter(q => q.brain && q.money >= 6200 && !q.inv[1]).sort((a, b) => b.money - a.money);
    if (mode === 'full' && rich.length && Math.random() < (T ? 0.3 : 0.55)) awper = rich[0].id;
    // the team's sniper: the same bot all match (another one when he has left); AWP when he can pay for it with Kevlar, else a Scout (see scoutBuy)
    if (BOT_TUNING.sniper && adv(this.skill())) {
      let q = mem.find(x => x.brain && x.id === this.sniperId) || mem.find(x => x.brain && x.brain.isSniper);   // (isSniper: also after the sides swap)
      if (!q) q = pick(mem.filter(x => x.brain));
      this.sniperId = q ? q.id : 0;
      for (const x of mem) if (x.brain) x.brain.isSniper = x === q;
      const has = q && q.inv[1] && q.inv[1].id, can = q && mode !== 'pistol' && has !== 'awp' && q.money >= WEAPONS.awp.price + (has && WEAPONS[has].price >= 2700 ? EQUIPMENT.helmet.price : 0);
      if (can && (mode !== 'eco' || q.money >= 5600)) awper = q.id;   // (armour comes after the AWP; a rifle he still holds goes to a mate)
      else if (awper === (q && q.id)) awper = 0;
      // he cannot pay for it: a mate who came out of the last round with an AWP hands it over and buys a rifle, or a rich one (rifle and armour of his own paid for) buys it for him; no AWP for anybody else then
      if (q && !can && has !== 'awp' && mode !== 'pistol') {
        const rf = WEAPONS[T ? 'ak47' : 'm4a4'].price, L = mem.filter(x => x.brain && x.alive && x !== q).sort((a, b) => b.money - a.money);
        const h = L.find(x => x.inv[1] && x.inv[1].id === 'awp' && x.money >= rf + EQUIPMENT.helmet.price), d = h || mode === 'eco' || mode === 'half' ? null : L.find(x => x.money - (x.inv[1] ? 0 : rf) - EQUIPMENT.helmet.price >= WEAPONS.awp.price);
        awper = 0;
        if (h || d) { awpFrom = (h || d).id; awpPass = h ? h.id : 0; awpTo = q.id; }
      }
      sniperEco = q && !awper && !awpTo && !has && !(BOT_TUNING.ctSniperRifle && !T && adv(this.skill())) && mode !== 'pistol' && mode !== 'eco' && !otOn(sim) && !sim.lastRoundOfHalf() && !sim.matchPoint('T') && !sim.matchPoint('CT')
        && q.money - WEAPONS.flashbang.price + sim.lossPay(this.team) >= WEAPONS.awp.price && Math.random() < 0.3 ? q.id : 0;
    }
    // rich bots buy a rifle for a teammate (bot or human) who can't afford one
    const gifts = new Map(), recv = new Set();
    if (awpTo) { gifts.set(awpFrom, awpTo); recv.add(awpTo); }
    if (mode === 'full' || mode === 'force') {   // (not on an eco: that money is the next full buy)
      const rifle = WEAPONS[T ? 'ak47' : 'm4a4'].price;
      const need = (q) => (q.id === awper ? WEAPONS.awp.price : q.inv[1] ? 0 : rifle) + (BOT_TUNING.ctShare && !T && adv(this.skill()) ? 700 : 1400);
      const donors = mem.filter(q => q.brain && q.alive && q.id !== awpFrom && q.money - need(q) >= rifle).sort((a, b) => b.money - a.money);
      const poor = mem.filter(q => q.alive && q.id !== awpTo && !q.inv[1] && q.money < rifle + 650).sort((a, b) => a.money - b.money);
      for (const d of donors) {
        const q = poor.shift();
        if (!q) break;
        gifts.set(d.id, q.id); recv.add(q.id);
      }
    }
    let blocker = 0;
    if (!T && mode !== 'pistol' && BOT_TUNING.ctPlan && BOT_TUNING.ctBlock) {
      const c = mem.filter(q => q.brain && q.alive && q.id !== awper && !recv.has(q.id) && !(BOT_TUNING.sniper && this.tac() >= 1 && q.id === this.sniperId && (!q.inv[1] || sniperOf(q))));
      // (Long control: a full-buy / force round always names its Long holder here, so he buys the incendiary first; setupCT re-checks the real inventory)
      if (BOT_TUNING.ctLong && this.tac() >= 1 && (mode === 'full' || mode === 'force') && !this.hasHuman()) { if (c.length >= 3) blocker = pick(c).id; }
      else if (c.length >= 3 && Math.random() < (c.length >= 4 ? 0.2 : 0.1)) blocker = pick(c).id;
    }
    // one upgraded pistol at most on an eco (the richest bot, if it still affords the next full buy after a loss); on a
    // pistol round a rare Deagle
    let deagleBy = 0;
    if (mode === 'eco') {
      const bonus = sim.lossPay(this.team), q = mem.filter(x => x.brain).sort((a, b) => b.money - a.money)[0];
      if (q && q.money - 700 + bonus >= (T ? 5000 : 5400)) deagleBy = q.id;   // (still a full buy next round: rifle, armour, utility)
    } else if (mode === 'pistol' && Math.random() < 0.15) { const c = mem.filter(x => x.brain); if (c.length) deagleBy = pick(c).id; }
    this.lastBuy = { rn: sim.roundNum, mode };   // (buyInfo is gone at the next round)
    this.buyInfo = { round: sim.roundNum, mode, save, awper, sniperEco, awpPass, awpTo, gifts, recv, blocker, deagleBy };
    if (mode === 'pistol' && BOT_TUNING.buyPistol && this.tac() >= 1) this.buyInfo.pp = this.pistolPlan(mem);
    if (mode !== 'pistol' && BOT_TUNING.buySmart && this.tac() >= 1) this.buyInfo.sp = this.smartPlan(mem, this.buyInfo);
    BOT_STATS.buys = BOT_STATS.buys || {}; BOT_STATS.buys[this.team + ' ' + mode] = (BOT_STATS.buys[this.team + ' ' + mode] || 0) + 1;
    return this.buyInfo;
  }
  // buyPistol: who carries what on a pistol round ($800 each). One weighted team composition per round (PISTOL_PLANS), dealt front role first; the bomb carrier takes the last (support) role.
  // Returns player id -> { role, rank, list } (rank 0 = the front man; setupPistolMid hands out the Mid slots by it)
  pistolPlan(mem) {
    const bots = shuffle(mem.filter(q => q.brain)), out = new Map(), P = this.weighted(PISTOL_PLANS[this.team], PISTOL_PLANS[this.team].map(x => x.w));
    if (!bots.length) return out;
    bots.sort((a, b) => (a.c4 ? 1 : 0) - (b.c4 ? 1 : 0));
    const n = bots.length, roles = [];
    for (let i = 0; i < n; i++) roles.push(P.roles[i % P.roles.length]);
    // (more or fewer bots than the five roles: the order front -> support is kept)
    roles.sort((a, b) => PISTOL_FRONT[a] - PISTOL_FRONT[b]);
    bots.forEach((q, i) => out.set(q.id, { role: roles[i], rank: i, list: pick(PISTOL_KITS[this.team][roles[i]]) }));
    bump('buy2.pistol.' + this.team + '.' + P.name);
    return out;
  }
  // buySmart: what the enemy has most likely bought this round, from public facts only: the score (who won), his loss streak, how many of his players were alive at the end of the last round
  // and the guns they killed with (kill feed). A running estimate of his cash per player: { kind: 'pistol' | 'eco' | 'force' | 'full', cash, held }
  foeBuy() {
    const sim = this.sim, foe = this.team === 'T' ? 'CT' : 'T', rn = sim.roundNum, E = this.foeM;
    if (E && E.round === rn) return E;
    const n = Math.max(1, [...sim.players.values()].filter(q => q.team === foe).length), R = feedOf(sim, foe);
    let cash = 800, held = 0, kind;
    if (sim.ot > 0) { cash = 10000; kind = 'full'; }
    else if (sim.pistolRound() || !E || rn !== E.round + 1) kind = sim.pistolRound() ? 'pistol' : 'full';   // (joined in the middle: assume the worst)
    else {
      const won = sim.score[foe] > E.score, gone = R.round === rn - 1 ? R.dead.size : 0, up = Math.max(0, n - gone);
      cash = E.left + (won ? sim.eco.win + 350 : sim.lastLoss[foe] + 100);
      let known = 0;
      if (R.round === rn - 1) for (const [id, w] of R.guns) if (!R.dead.has(id)) { held += WEAPONS[w].price || 0; known++; }
      held = (held + Math.max(0, up - known) * (E.kind === 'full' ? 2700 : E.kind === 'force' ? 1300 : 0)) / n;
      const eff = cash + 0.85 * held;
      kind = eff >= (foe === 'T' ? 3300 : 3400) ? 'full' : eff >= 2000 ? 'force' : 'eco';
    }
    const left = kind === 'pistol' ? 100 : Math.max(0, cash - (kind === 'full' ? Math.max(1200, 4300 - held) : kind === 'force' ? Math.max(700, 2500 - held) : 150));
    this.foeM = { round: rn, score: sim.score[foe], kind, cash, held, left };
    bump('buy2.foe.' + kind);
    return this.foeM;
  }
  // buySmart: the job each bot buys for, the enemy's likely gear, and whether the money is worth nothing after this round. The C4 carrier is support; the CT roles say which lanes the gun
  // is for (setupCT hands the areas out by it: buyAreas)
  smartPlan(mem, bi) {
    const T = this.team === 'T', sim = this.sim, bots = shuffle(mem.filter(q => q.brain && q.alive)), out = new Map();
    const last = sim.ot > 0 || sim.lastRoundOfHalf() || sim.matchPoint('T') || sim.matchPoint('CT');
    bots.sort((a, b) => (a.c4 ? 1 : 0) - (b.c4 ? 1 : 0));
    const roles = T ? ['entry', 'entry', 'trade', 'lane', 'support'] : ['lane', 'lane', 'close', 'close', 'support'];
    bots.forEach((q, i) => out.set(q.id, q.id === bi.awper ? 'awp' : q.id === bi.blocker ? 'lane' : roles[i % 5]));
    return { foe: this.foeBuy(), last, roles: out };
  }
  // buySmart: a CT with an SMG / shotgun / pistol holds the close site (B: the Tunnels mouth, the doors), the rifles get Long A and Mid (bots[i] plays layout[i]; the AWPer keeps his place)
  buyAreas(bots, layout, awp) {
    const gun = (q) => { const W = q.inv[1] && WEAPONS[q.inv[1].id]; return W && (W.type === 'rifle' || W.type === 'mg' || W.type === 'sniper') ? 0 : 1; };
    const idx = bots.map((_, i) => i).filter(i => !awp(bots[i])), by = idx.map(i => bots[i]).sort((a, b) => gun(b) - gun(a));
    if (!by.length || gun(by[0]) === gun(by[by.length - 1])) return;
    idx.sort((a, b) => (layout[a] === 'B' ? 0 : 1) - (layout[b] === 'B' ? 0 : 1) || a - b).forEach((k, i) => { bots[k] = by[i]; });
    bump('buy2.areas');
  }
  // the pistol Mid slots by role: the front men get the spots nearest the enemy (index of the result = slot)
  pmOrder(bots) {
    const pp = BOT_TUNING.buyPistol && this.buyInfo && this.buyInfo.round === this.sim.roundNum && this.buyInfo.pp;
    if (!pp) return bots;
    const front = this.team === 'T' ? [3, 2, 1, 4, 0] : [0, 1, 2, 3, 4];   // (how far forward each slot's push spot is, TACTICS.pistolMid)
    const rk = (q) => { const r = pp.get(q.id); return r ? r.rank : 99; };
    const slots = bots.map((_, i) => i).sort((a, b) => front[a % 5] - front[b % 5] || a - b), out = [];
    bots.slice().sort((a, b) => rk(a) - rk(b)).forEach((q, i) => { out[slots[i]] = q; });
    // an HE needs a slot it can be thrown from: T 0 / 2 (round the Top Mid corner), CT 1 (the door gap)
    const he = (q) => q.nades.hegrenade > 0, at = this.team === 'T' ? [2, 0] : [1];
    for (const k of at) if (out[k] && !he(out[k])) { const j = out.findIndex((q, i) => he(q) && !at.includes(i % 5)); if (j >= 0) [out[k], out[j]] = [out[j], out[k]]; }
    return out;
  }
}

// ---------------------------------------------------------------- hazard awareness
// One shared, cheap snapshot of the grenade situation per sim (rebuilt every ~0.1 s, however many bots
// ask): where live HE / flash / molotov grenades will end up and when, which smokes belong to whom, and
// short-lived danger zones (fresh HE blast, burnt-out fire) that bots re-check before walking in.
const FIRE_CLEAR = NADE.fireRadius + 2.5;            // post-plant fire targets stay this far from the bomb (flames + landing error)
const FIRE_DPS = WEAPONS.molotov.damage;            // the sim ticks damage*0.2 every 0.2 s
const HE_AVOID = WEAPONS.hegrenade.radius + 1;
// do a teammate's HE / molotov hurt us (sim.cfg.nadeFriendlyFire: grenades hurt the own team even with bullet friendly fire off)
const nadeFF = (sim) => !!(sim.cfg.friendlyFire || sim.cfg.nadeFriendlyFire);
const HZ = new WeakMap();
const WALL_SPOTS = new Map();   // wallSafeHold: hold spot -> the place beside it with thicker cover (null = it is fine as it is)
const wallBlocked = (a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz);
  return d > 1e-3 && rayBlocked(a[0], a[1], a[2], dx / d, dy / d, dz / d, d - 0.05);   // (= !!raycast, no result object)
};
// the sim's flash formula (sim.detonate) for a body at (x, y, z) facing (yaw, pitch) and a pop at g = [x, y, z]: seconds blind (0 = not in view of the pop)
const blindDur = (x, y, z, crouch, yaw, pitch, g) => {
  const ey = y + eyeHeight(crouch), dx = g[0] - x, dy = g[1] - ey, dz = g[2] - z, d = Math.hypot(dx, dy, dz);
  if (d > 45) return 0;
  if (d > 0.3 && rayBlocked(x, ey, z, dx / d, dy / d, dz / d, d - 0.1)) return 0;
  const f = dirFromAngles(yaw, pitch), dot = d > 0.3 ? (f[0] * dx + f[1] * dy + f[2] * dz) / d : 1;
  return 4.8 * (dot > 0.55 ? 1 : dot > -0.3 ? 0.45 : 0.12) * Math.max(0.25, Math.min(1, 1 - (d - 4) / 40));
};
let XLINES = null;   // midCross: the static sight lines from the T side of Mid into the CT Mid gap (crossHidden)
function hazards(sim) {
  const t = sim.time;
  let H = HZ.get(sim);
  if (!H) { H = { t: -9, thr: [], zones: [], info: new Map(), fireInfo: new Map(), smokeTeam: new Map(), smokeBy: new Map(), nextZone: 1 }; HZ.set(sim, H); }
  if (t >= H.t && t - H.t < 0.09) return H;
  H.t = t;
  if (sim.phase !== 'live') { H.thr.length = 0; H.zones.length = 0; H.info.clear(); H.fireInfo.clear(); H.smokeTeam.clear(); H.smokeBy.clear(); return H; }
  const addZone = (x, z, r, life, kind, team, ry) => H.zones.push({ id: H.nextZone++, x, y: standHeight(x, z, ry), z, r, until: t + life, kind, team });
  H.thr.length = 0;
  const seen = new Set();
  for (const g of sim.nades) {
    seen.add(g.id);
    if (g.kind === 'smoke') { H.smokeTeam.set(g.id, g.team); H.smokeBy.set(g.id, g.owner); continue; }
    let n = H.info.get(g.id);
    if (!n) { n = { id: g.id, kind: g.kind, owner: g.owner, team: g.team, x: g.x, y: g.y, z: g.z, cx: g.x, cy: g.y, cz: g.z, at: g.at, upd: -9 }; H.info.set(g.id, n); }
    n.cx = g.x; n.cy = g.y; n.cz = g.z;
    if (g.rest) { n.x = g.x; n.y = g.y; n.z = g.z; n.at = g.at; }
    else if (t - n.upd > 0.4) {
      // predicted resting / burst place and time (a few dozen raycasts, once per grenade per 0.4 s)
      n.upd = t;
      const s = { x: g.x, y: g.y, z: g.z, vx: g.vx, vy: g.vy, vz: g.vz, rest: false }, rem = Math.max(0, g.at - t);
      let k = 0;
      for (; k * (1 / 30) < rem && k < 90 && !s.rest; k++) {
        const hit = stepNade(s, 1 / 30);
        if (g.kind === 'fire' && hit && hit.ny > 0.7) { k++; break; }
      }
      n.x = s.x; n.y = s.y; n.z = s.z; n.at = g.kind === 'fire' ? Math.min(g.at, t + k / 30) : g.at;
    }
    H.thr.push(n);
  }
  for (const [id, n] of H.info) {
    if (seen.has(id)) continue;
    H.info.delete(id);
    if (n.kind === 'he') addZone(n.x, n.z, 6, 3, 'he', n.team, n.y - NADE.radius);
  }
  const seenF = new Set();
  for (const f of sim.fires) {
    seenF.add(f.id);
    if (!H.fireInfo.has(f.id)) { const o = sim.players.get(f.owner); H.fireInfo.set(f.id, { x: f.x, y: f.y, z: f.z, team: o ? o.team : null, owner: f.owner, u0: f.until }); }
  }
  for (const [id, f] of H.fireInfo) {
    if (seenF.has(id)) continue;
    H.fireInfo.delete(id);
    addZone(f.x, f.z, 6, 6, 'fire', f.team, f.y);       // burnt out: whoever it was meant for peeks the spot carefully
    if (t < f.u0 - 0.5 && (BOT_TUNING.smokeFireCT || BOT_TUNING.smokeFireT)) smokeOnFire(sim, H, f);   // (a pool that ends this much early was put out: only a smoke blooming on it does that)
  }
  for (const id of H.smokeTeam.keys()) if (!sim.smokes.some(s => s.id === id) && !seen.has(id)) { H.smokeTeam.delete(id); H.smokeBy.delete(id); }
  for (let i = H.zones.length - 1; i >= 0; i--) if (t >= H.zones[i].until) H.zones.splice(i, 1);
  return H;
}
// ---------------------------------------------------------------- smoke on a molotov (smokeFireCT / smokeFireT)
// A pool that ended long before its time was put out by a smoke bloom (sim.detonate sets until = now on every pool within smokeRadius + 0.6 fireRadius of it). Found in hazards() the
// poll after it happened (<= 0.2 s): the smoke is the cloud born within 0.6 s next to the pool, its team the thrower's (known while it was in flight: a thrown smoke is seen / heard / called
// like any grenade). An enemy smoke on a CT pool goes to the CT team's reaction (smokedFireCT) and, when the smoke was a T's, to the T team's roll (smokedFireT); own smoke on own pool is nothing.
const sfLog = (sim, k, o) => { const L = BOT_STATS.sfLog || (BOT_STATS.sfLog = []); if (L.length < 600) L.push({ r: sim.roundNum, t: +(sim.time - (sim.liveStart || 0)).toFixed(1), k, ...o }); };
function smokeOnFire(sim, H, f) {
  const t = sim.time;
  let sm = null, bd = 99;
  for (const s of sim.smokes) {
    if (t - s.born > 0.6) continue;
    const d = Math.hypot(s.x - f.x, s.z - f.z);
    if (d < NADE.smokeRadius + NADE.fireRadius * 0.6 + 0.3 && d < bd && Math.abs(s.y - f.y) < 3) { bd = d; sm = s; }
  }
  if (!sm) { bump('smokeFire.noSmoke'); return; }
  const st = H.smokeTeam.get(sm.id);
  if (!st || !f.team) { bump('smokeFire.noTeam'); return; }
  bump('smokeFire.' + st + 'on' + f.team);
  if (st === f.team) return;
  const ev = { t, x: sm.x, y: sm.y, z: sm.z, fx: f.x, fz: f.z, fy: f.y, by: H.smokeBy.get(sm.id), fireOwner: f.owner, id: sm.id };
  if (f.team === 'CT' && BOT_TUNING.smokeFireCT) teamBrain(sim, 'CT').smokedFireCT(ev);
  if (f.team === 'CT' && st === 'T' && BOT_TUNING.smokeFireT) teamBrain(sim, 'T').smokedFireT(ev);
}

// ---------------------------------------------------------------- weapon switch for speed (misc 3, weaponSwitch; Normal / Hard)
// Movement speed is the speed of the weapon in hand (weapons.js: knife 6.35, pistols / grenades 6.1, rifles 5.3-5.8, AWP 5.08), a draw only delays the first shot
// (deploy: knife 0.4 s, pistol 0.6, grenade 0.55, rifle 1.0, AWP 1.1). So a bot on a long run with no contact expected carries the knife (or the grenade it is about to throw) and
// has the gun back out one draw time + a margin before the first place where it can be seen (Bot.fastItem). "Where can it be seen" comes from legitimate sources only: the
// round clock and the path metres from the enemy spawn (WSW: the enemy could have run that far by now and sees R_SEE m), the team's contacts, the planted bomb.
const WSW = { rSee: 30 * MK, vE: 6.35 * MOVE, rk: 30 * MK, rBomb: 26 * MK, win: 55, minGain: 0.06 };
const SPAWN_D = {};
function spawnDist(team) {   // path metres from a team's spawn over the nav graph (map.js distField: ground + deck layers, the same rules as findPath), built once per team
  return SPAWN_D[team] || (SPAWN_D[team] = distField(SPAWNS[team] || []));
}
const SITE_D = {};
const siteDist = (s) => SITE_D[s] || (SITE_D[s] = distField([center(SITES[s])]));   // the same from the middle of a site
// fireBack: do these flames (set = cell keys) shut the way home of somebody at (x, z)? D = the path metres from home (distField). He is cut off when they lie nearer to home than he does
// (by 22 m of way at most: later they are out) and a flood over the floor cells round them, a cell clear of the flames, finds no way past within a few metres of detour
function fireCuts(D, x, z, set) {
  const ix = Math.floor(x), iz = Math.floor(z), s = iz * SIZE + ix;
  let d0 = Infinity, goal = Infinity;
  for (const o of [0, 1, -1, SIZE, -SIZE]) d0 = Math.min(d0, D[s + o]);
  for (const k of set) goal = Math.min(goal, D[k]);
  if (!(d0 < Infinity) || !(goal < Infinity) || d0 - goal < 1 || d0 - goal > 22) return false;
  const lim = (d0 - goal) * 1.3 + 7, best = new Map([[s, 0]]), hot = (k) => set.has(k) || set.has(k + 1) || set.has(k - 1) || set.has(k + SIZE) || set.has(k - SIZE);
  for (let L = [s]; L.length;) {
    const N = [];
    for (const k of L) {
      if (D[k] <= goal - 1) return false;
      for (const o of [1, -1, SIZE, -SIZE, SIZE + 1, SIZE - 1, 1 - SIZE, -1 - SIZE]) {
        const n = k + o, c = best.get(k) + (o * o === 1 || o * o === SIZE * SIZE ? 1 : 1.41);
        if (c > lim || !(D[n] < Infinity) || hot(n) || (D[k] < Infinity && Math.abs(D[n] - D[k]) > 2.2) || (best.get(n) ?? Infinity) <= c) continue;
        best.set(n, c); N.push(n);
      }
    }
    L = N;
  }
  return true;
}
const legCache = new Map();
function legPts(a, b) {   // the nav path between two route goals (static map data, cached): [[x, z, metres from a]]
  const key = a[0] + ',' + a[1] + '>' + b[0] + ',' + b[1];
  let L = legCache.get(key);
  if (!L) {
    L = [];
    const P = findPath(a[0], a[1], b[0], b[1], heightAt(a[0], a[1]));
    if (P) { let s = 0, px = a[0], pz = a[1]; for (const q of P) { s += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; L.push([px, pz, s]); } }
    legCache.set(key, L);
  }
  return L;
}

// batch C (retakeSplit): the ways a CT retake can enter a planted site (via points from the CT side; every leg is walkable: maprework\bots\...\entries.mjs). grp = the side it arrives from: a split takes
// two entries of different sides. A: Ramp = the CT road to the A ramp (the direct way from the CT spawn, 54 m), Short = Mid -> Catwalk -> A Short -> Stairs (85 m), Long = round through Long A (from a CT
// that holds Long). B: Door = the B Doors (32 m from the spawn), Tunnels = Mid -> Lower -> Upper Tunnels -> the B tunnel mouth (69 m, the Ts' own way in, behind the defenders).
const RETAKE_ENTRIES = TACTICS.retakeEntries || {
  A: [{ name: 'Ramp', grp: 'E', via: [mapTacticPoint(70, 26.5)] }, { name: 'Short', grp: 'W', via: [mapTacticPoint(52.5, 33.5), mapTacticPoint(59.5, 28)] }, { name: 'Long', grp: 'E', via: [mapTacticPoint(81.5, 34.5)] }],   // (Long and the CT road meet at the A ramp: the same side; Long is only the natural way of a CT already out on Long)
  B: [{ name: 'Door', grp: 'E', via: [mapTacticPoint(29.5, 19.5)] }, { name: 'Tunnels', grp: 'S', via: [mapTacticPoint(43.5, 26.5), mapTacticPoint(38, 36.5), mapTacticPoint(17, 39), mapTacticPoint(16, 31.5)] }],
};
// the way of a retaking CT through its entry (via) to the bomb and the last point of it that no common post-plant spot can see (rtTogether): { pt, k (the via points before it), rest (m from there to the bomb) }
function rtWay(q, via, bomb, spots) {
  const L = [], B = [bomb.x, bomb.z, bomb.y]; let p = [q.pos.x, q.pos.z, q.pos.y], k = 0;
  for (const v of via.concat([B])) {
    const P = findPath(p[0], p[1], v[0], v[1], p[2] ?? heightAt(p[0], p[1]), v[2]); if (!P) return null;
    let px = p[0], pz = p[1];
    for (const w of P.concat([[v[0], v[1]]])) {   // (a point per ~1.5 m)
      const d = Math.hypot(w[0] - px, w[1] - pz), n = Math.max(1, Math.round(d / 1.5));
      for (let i = 1; i <= n; i++) L.push([px + (w[0] - px) * i / n, pz + (w[1] - pz) * i / n, k]);
      px = w[0]; pz = w[1];
    }
    p = v; k++;
  }
  const T = spots.filter(s => s.role !== 'time' && s.role !== 'far').map(s => [s.pos[0], heightAt(s.pos[0], s.pos[1]) + (s.crouch ? 1.2 : 1.6), s.pos[1]]);
  T.push([bomb.x, bomb.y + 1.2, bomb.z]);
  let rest = 0, i = L.length - 1, clear = 0;
  for (; i > 0; i--) {
    const a = L[i], e = [a[0], heightAt(a[0], a[1]) + 1.6 * BK, a[1]];
    const seen = dist2(a[0], a[1], bomb.x, bomb.z) < 9 * MK || T.some(s => !wallBlocked(s, e));
    if (!seen && walkable(a[0], a[1])) { if (++clear >= 2) break; } else clear = 0;
    rest += dist2(a[0], a[1], L[i - 1][0], L[i - 1][1]);
  }
  if (i <= 0) return { pt: [q.pos.x, q.pos.z], k: 0, rest };   // (already in view of the site: it waits where it stands)
  return { pt: [L[i][0], L[i][1]], k: L[i][2], rest };
}
// a T grenade that says 'they are coming to this site': on the other maps not those for the ground before it (Mirage: the smokes on the Window and Connector; Inferno: the fight for Banana)
function hitNade(g, s) {
  if (DUST2) return true;
  const X = PLANT_ZONES[s], z = zoneOf(g.x, g.z), D = TACTICS.outpost;
  return dist2(g.x, g.z, X.x, X.z) < 24 && !(z && (z.w[s] || 0) < 0.7) && !(D && D.site === s && z && D.zones.includes(z.name));
}
const LONG_SMOKES = [[105.75, 41.5, 3.0635, 0.7], [104.5, 40.5, 3.0737, 0.74]].map(([x, z, yaw, pitch]) => ({ k: 'smoke', from: [x, z], yaw, pitch, str: 1, end: [102, 3.31, 78.2], fast: true }));   // (ctLongSmoke)
// ctJoin: outside each site on the CT side, where a CT waits for the others (nearest to the site first): A the CT road under the parapet and under A Short, B behind the B Window; hidden from the plant circle
// and the usual spots
const JOIN_AT = TACTICS.joinAt || {
  A: [[106.5, 47.5], [110.5, 46.5], [96.5, 45.5], [93.5, 47.5], [91.5, 47.5], [83.8, 39.8], [82.8, 42.8]],
  B: [[55.5, 35.5], [53.5, 35.5], [56.5, 34.5], [57.5, 34.5], [48.8, 44.8], [62.3, 35.8]],
};
// ...and the corner he watches there: where his way on leaves his view
const JLOOK = new Map();
function joinLook(s, pt) {
  if (DUST2) return s === 'A' ? (pt[0] > 100 ? [118.5, 46] : [105, 46.5]) : [47.8, 44.8];
  let w = JLOOK.get(pt);
  if (w) return w;
  const X = PLANT_ZONES[s], eye = [pt[0], heightAt(pt[0], pt[1]) + 1.62 * BK, pt[1]]; w = [X.x, X.z];
  let a = pt, y = heightAt(pt[0], pt[1]), out = false;
  for (const b of findPath(pt[0], pt[1], X.x, X.z, y, X.y) || []) {
    const n = Math.max(1, Math.ceil(dist2(a[0], a[1], b[0], b[1])));
    for (let k = 1; k <= n && !out; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; y = standHeight(x, z, y + 0.4);
      if (wallBlocked(eye, [x, y + 1.5 * BK, z])) out = true; else w = [x, z];
    }
    a = b;
  }
  JLOOK.set(pt, w);
  return w;
}
// ctShallow: where the last guard of a quiet site stands: A the mouth of the CT Tunnel (hears Short, sees the foot of the ramp), B outside the B Doors (hears the tunnel mouth)
const SHALLOW = TACTICS.shallow || { A: { pos: [88, 45], watch: [[119, 48], [91, 49]] }, B: { pos: [49.75, 46.25], watch: [[43.8, 46.3], [30.8, 51.3]] } };
// the part of a site's surroundings that belongs to it (Dust2: not what lies behind the B Window)
const inSite = (x, z, s) => DUST2 ? !(s === 'B' && x > 47.5) : zoneOf(x, z)?.name === (s === 'A' ? 'asite' : 'bsite');
// on the site itself: around the plant circle, on its level (the CT road runs under site A, the zone rectangles cover both)
const onSite = (q, s) => { const X = PLANT_ZONES[s]; return dist2(q.pos.x, q.pos.z, X.x, X.z) < 22 && Math.abs(q.pos.y - X.y) < 2 && inSite(q.pos.x, q.pos.z, s); };
// the spots a retaking CT expects a T at (rtClear): the post-plant table and the dozen best closed corners that see this bomb, 3 m apart
function rtSpots(list, bomb) {
  const out = [], add = (x, z) => { if (!out.some(o => dist2(o.x, o.z, x, z) < 2.2 * MK)) out.push({ x, y: heightAt(x, z), z, clr: 0, seen: 0 }); };
  for (const s of list) if (s.role !== 'time' && dist2(s.pos[0], s.pos[1], bomb.x, bomb.z) < 34 * MK) add(s.pos[0], s.pos[1]);
  const C = (HIDEC[bomb.site] || []).map(c => [c, dist2(c.x, c.z, bomb.x, bomb.z)]).filter(([c, d]) => d > 2.5 && d < 24 * MK && c.n < 0.6 * c.N && !wallBlocked([c.x, c.y + 1.2 * BK, c.z], [bomb.x, bomb.y + 0.9, bomb.z]))
    .map(([c, d]) => [3.4 * (1 - Math.min(1, c.spread / 110)) + 2.2 * (1 - c.n / Math.max(1, c.N)) - Math.abs(d - 9 * MK) / (7 * MK), c]).sort((a, b) => b[0] - a[0]);
  const n0 = out.length; for (const [, c] of C) { if (out.length >= n0 + 12) break; add(c.x, c.z); }
  return out;
}
function pathLenVia(a, via, b) {   // the nav path length a -> via... -> b (Infinity when a leg has no path)
  let s = 0, p = a;
  for (const q of via.concat([b])) {
    const P = findPath(p[0], p[1], q[0], q[1], p[2] ?? heightAt(p[0], p[1]), q[2]);
    if (!P) return Infinity;
    let px = p[0], pz = p[1];
    for (const w of P) { s += Math.hypot(w[0] - px, w[1] - pz); px = w[0]; pz = w[1]; }
    p = q;
  }
  return s;
}

// ---------------------------------------------------------------- batch D: closed cells (tPlantHide, ctSiteHide) and the way of a remembered CT (tPlantMemory)
// Closed cells per site, once per process (a pure function of the map, built by the warm-up like the concealment tables): every walkable cell of the site and the ground around it (the Pit, the Long
// hollow, the jump boxes, the Short top, the B tunnel mouth ...) from which a crouched body sees the site floor (>= 2 of ~12 floor samples), with the number n of the N approach points (the lane points, every
// retake entry and the way from it to the site centre, a point per ~3 m) that can see a crouched head or chest there, and the angular spread of those points as seen from the cell (360 - the largest gap
// between them, degrees): a small spread / few points = a closed corner (one or two lines of sight onto it). The pick (Bot.hidePick) adds the C4 and the numbers.
const HIDE_REG = TACTICS.hideReg || { A: { x0: 78, z0: 2, x1: 130, z1: 80 }, B: { x0: 14, z0: 2, x1: 64, z1: 61 } };
const HIDEC = {};
const HIDESP = new Map();   // the spot objects the post-plant claims / holds use, one per cell (stable identity)
const APPR = {};
function apprPts(site) {
  if (APPR[site]) return APPR[site];
  const out = APPR[site] = [], seen = new Set(), add = (x, z) => { const k = Math.round(x / 1.5) + ',' + Math.round(z / 1.5); if (!seen.has(k) && walkable(x, z)) { seen.add(k); out.push([x, z]); } };
  for (const L of LANES[site] || []) if (L.ctIn > 0) for (const q of lanePts(L, true)) add(q[0], q[1]);
  const ctr = center(SITES[site]);
  for (const e of RETAKE_ENTRIES[site] || []) {
    const a = e.via[e.via.length - 1]; add(a[0], a[1]);
    let next = 3; for (const q of legPts(a, ctr)) if (q[2] >= next) { add(q[0], q[1]); next += 3; }
  }
  return out;
}
function spreadOf(angs) {
  if (angs.length < 2) return 0;
  angs.sort((a, b) => a - b);
  let gap = angs[0] + 360 - angs[angs.length - 1];
  for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
  return 360 - gap;
}
// the same n / N / spread as the table, for any standing / crouched point (scene and test tools: the exposure fan of a post-plant spot)
function fanAt(site, x, z, crouch) {
  const ap = apprPts(site), y = heightAt(x, z), angs = [];
  for (const q of ap) { const e = [q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]]; if (!wallBlocked(e, [x, y + (crouch ? 1.2 * CK : 1.65 * BK), z]) || !wallBlocked(e, [x, y + (crouch ? 0.7 * CK : 1.1 * BK), z])) angs.push(Math.atan2(q[1] - z, q[0] - x) * 57.29578); }
  return { n: angs.length, N: ap.length, spread: spreadOf(angs) };
}
function* hideCellsGen(site) {
  const S = SITES[site], R = HIDE_REG[site], ap = apprPts(site), out = [], samp = [];
  for (let x = S.x0 + 2; x < S.x1; x += 4 * MK) for (let z = S.z0 + 2; z < S.z1; z += 4 * MK) if (walkable(x, z)) samp.push([x + 0.5, z + 0.5]);
  const apE = ap.map(q => [q[0], heightAt(q[0], q[1]) + 1.62 * BK, q[1]]);
  for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) {
    if (!walkable(x, z)) continue;
    const cx = x + 0.5, cz = z + 0.5, y = heightAt(cx, cz);
    if (blockedAt(cx, cz, y, 0.3)) continue;
    const eye = [cx, y + 1.2 * BK, cz];
    let sees = 0;
    for (const s of samp) if (!wallBlocked(eye, [s[0], heightAt(s[0], s[1]) + 0.5, s[1]]) && ++sees >= 2) break;
    if (sees < 2) { yield; continue; }
    const angs = [];
    for (let i = 0; i < ap.length; i++) if (!wallBlocked(apE[i], [cx, y + 1.2 * BK, cz]) || !wallBlocked(apE[i], [cx, y + 0.7, cz])) angs.push(Math.atan2(ap[i][1] - cz, ap[i][0] - cx) * 57.29578);
    const n = angs.length, spread = spreadOf(angs);
    out.push({ x: cx, z: cz, y, n, N: ap.length, spread });
    yield;
  }
  HIDEC[site] = out;
}
const hideSpot = (site, c, kind) => {
  const key = kind + ':' + site + ':' + c.x + ',' + c.z;
  let S = HIDESP.get(key);
  if (!S) HIDESP.set(key, S = { name: 'Hide ' + c.x + ',' + c.z, area: 'Hide', pos: [c.x, c.z], crouch: true, watch: [], role: 'hide', hc: c });
  return S;
};
// the nav way of a remembered CT (k = { x, z, y }) to the C4, points every 2.5 m from the C4 outwards up to 32 m, K = where it was; entry = the lane of the site that way is entered by
function thrRoute(k, bomb) {
  const P = findPath(k.x, k.z, bomb.x, bomb.z, k.y), L = [[k.x, k.z]];
  if (P) for (const q of P) L.push([q[0], q[1]]);
  L.push([bomb.x, bomb.z]);
  const pts = []; let len = 0, acc = 0, next = 2.5;
  for (let i = L.length - 1; i > 0; i--) {
    const a = L[i], b = L[i - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < d; s += 0.5) { const q = acc + s; if (q >= next && q <= 32 * MK) { const f = s / d; pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); next += 2.5; } }
    acc += d;
  }
  len = acc;
  let entry = null, bd = 12 * MK;
  for (const Ln of LANES[bomb.site] || []) for (const q of pts) { const d = dist2(q[0], q[1], Ln.edge[0], Ln.edge[1]); if (d < bd) { bd = d; entry = Ln.name; } }
  return { pts, K: [k.x, k.z], len, entry };
}

// ---------------------------------------------------------------- smart save: hiding places (saveSmart)
// A static table of quiet corners, built once (lazily, every 2nd walk cell) from the map and public priors only (where CTs usually hold, where the Ts usually walk): per cell the nav distance from
// both spawns (distField), how many of the enemy's usual positions see it (CT HOLDS for a T saver, the T route via points for a CT saver), how open it is (16 rays: a nook has walls on most sides),
// and how far it is from the route lines (the legs of every T route from the T spawn: the lines both teams run along). q = badness (lower is better). Not at a spawn, not on a site,
// reachable from both spawns. The dynamic pick (Bot.nookSpot) adds what this round's intel says.
const NOOK = { top: 90, minSpawn: 9 * MK, site: 3 * MK, ray: 12 * MK };
let NOOKS = null;
const segD = (x, z, s) => {   // distance from (x, z) to segment s = [x0, z0, x1, z1]
  const vx = s[2] - s[0], vz = s[3] - s[1], L2 = vx * vx + vz * vz || 1, k = Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / L2));
  return Math.hypot(x - (s[0] + vx * k), z - (s[1] + vz * k));
};
function saveNooks() {
  if (NOOKS) return NOOKS;
  const dT = spawnDist('T'), dC = spawnDist('CT');
  const holds = [], via = [], segs = [];
  for (const k in HOLDS) for (const h of HOLDS[k]) holds.push([h.pos[0], heightAt(h.pos[0], h.pos[1]) + 1.62 * BK, h.pos[1]]);
  const T0 = SPAWNS.T[0];
  for (const s of ['A', 'B']) for (const r of TACTICS.routes[s] || []) {
    let prev = [T0[0], T0[1]];
    for (const v of r.via) {
      via.push([v[0], heightAt(v[0], v[1]) + 1.62 * BK, v[1]]);
      let a = prev; for (const q of legPts(prev, v)) { if (Math.hypot(q[0] - a[0], q[1] - a[1]) > 0.5) segs.push([a[0], a[1], q[0], q[1]]); a = q; }
      prev = v;
    }
  }
  // where a sweep ends: a team's own spawn points + a 5 m grid of its buy zone (the enemy walks in there to hunt a saver): a nook seen from a lot of them is no hiding place
  const region = (team) => {
    const out = SPAWNS[team].map(s => [s[0], heightAt(s[0], s[1]) + 1.62 * BK, s[1]]);
    for (const r of [].concat(BUYZONES[team] || [])) for (let x = r.x0 + 1; x < r.x1; x += 5) for (let z = r.z0 + 1; z < r.z1; z += 5) if (WALK[Math.floor(z) * SIZE + Math.floor(x)]) out.push([x, heightAt(x, z) + 1.62 * BK, z]);
    return out;
  };
  const regT = region('T'), regC = region('CT');
  // eyes along the route lines every 4 m: whoever sweeps / rotates walks past these points, so a nook they see from far down a lane is a nook that gets found
  const lineEyes = [];
  for (const s of segs) { const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.round(L / (4 * MK))); for (let k = 0; k <= n; k++) { const x = s[0] + (s[2] - s[0]) * k / n, z = s[1] + (s[3] - s[1]) * k / n; if (!lineEyes.some(e => Math.abs(e[0] - x) < 2 * MK && Math.abs(e[2] - z) < 2 * MK)) lineEyes.push([x, heightAt(x, z) + 1.62 * BK, z]); } }
  const spawnsT = SPAWNS.T, spawnsC = SPAWNS.CT, all = [];
  for (let cz = 2; cz < SIZE - 2; cz += 2) for (let cx = 2; cx < SIZE - 2; cx += 2) {
    const i = cz * SIZE + cx;
    if (!WALK[i]) continue;
    const a = dT[i], b = dC[i];
    if (!(a < Infinity && b < Infinity)) continue;
    const x = cx + 0.5, z = cz + 0.5, y = heightAt(x, z);
    if (spawnsT.some(s => Math.hypot(s[0] - x, s[1] - z) < NOOK.minSpawn) || spawnsC.some(s => Math.hypot(s[0] - x, s[1] - z) < NOOK.minSpawn)) continue;
    if (['A', 'B'].some(k => x > SITES[k].x0 - NOOK.site && x < SITES[k].x1 + NOOK.site && z > SITES[k].z0 - NOOK.site && z < SITES[k].z1 + NOOK.site)) continue;
    let nb = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && WALK[(cz + dz) * SIZE + cx + dx]) nb++;
    if (nb < 4) continue;   // (a ledge / a one-cell sliver)
    const e = [x, y + 1.0 * BK, z];
    let wide = 0;
    for (let k = 0; k < 16; k++) { const an = k * Math.PI / 8; if (!rayBlocked(e[0], e[1], e[2], Math.cos(an), 0, Math.sin(an), NOOK.ray)) wide++; }
    const seenH = holds.filter(h => !wallBlocked([h[0], h[1], h[2]], e)).length, seenV = via.filter(h => !wallBlocked([h[0], h[1], h[2]], e)).length;
    let routeD = 99; for (const s of segs) { const d = segD(x, z, s); if (d < routeD) routeD = d; }
    const seenT = regT.filter(h => !wallBlocked(h, e)).length / regT.length, seenC = regC.filter(h => !wallBlocked(h, e)).length / regC.length;
    let seenR = 0; for (const h of lineEyes) if (Math.hypot(h[0] - x, h[2] - z) < 45 * MK && !wallBlocked(h, e)) seenR++;
    all.push({ x, z, y, dT: a, dC: b, wide, seenH, seenV, seenT, seenC, seenR, routeD });
  }
  // q for each saver team: the enemy's priors seeing it (x2.2), openness, closeness to a route line, and the side (a T wants its own half, a CT its own)
  NOOKS = { all, T: [], CT: [] };
  for (const team of ['T', 'CT']) {
    const list = all.map(n => {
      const own = team === 'T' ? n.dT : n.dC, oth = team === 'T' ? n.dC : n.dT, seen = team === 'T' ? n.seenH : n.seenV;
      return { ...n, own, q: 2.2 * seen + 8 * (team === 'T' ? n.seenT : n.seenC) + 1.2 * n.seenR + 0.45 * n.wide + 0.8 / MK * Math.max(0, 6 * MK - n.routeD) + 0.1 / MK * Math.max(0, 90 * MK - oth) + (own > oth + 8 * MK ? 6 : 0), ap: {} };   // (0.1 x the metres short of 90 from the enemy spawn: hard to find = far from where they start / sweep)
    }).sort((u, v) => u.q - v.q);
    NOOKS[team] = list.slice(0, NOOK.top);
  }
  return NOOKS;
}
// where the enemy must come round to find the nook: the last path waypoints from an enemy start (the other spawn, or the site) with a line of sight to the nook 3-14 m away (cached per nook and start)
function nookApproach(n, key, from) {
  let r = n.ap[key];
  if (r !== undefined) return r;
  r = null;
  const P = findPath(from[0], from[1], n.x, n.z, heightAt(from[0], from[1]));
  if (P && P.length) {
    const e = [n.x, n.y + 1.1 * BK, n.z];
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i], d = Math.hypot(q[0] - n.x, q[1] - n.z);
      if (d < 3 || d > 14 * MK) continue;
      if (!wallBlocked(e, [q[0], heightAt(q[0], q[1]) + 1.55 * BK, q[1]])) { r = [q[0], q[1]]; break; }
    }
  }
  return (n.ap[key] = r);
}

// ---------------------------------------------------------------- saving and hunting: a coarse copy of the nav graph (saveActive, huntSave)
// The nav graph (0.5 m nodes) merged into 2 m cells, once per process: a whole distance field over it costs ~0.2 ms instead of ~15 ms, so a saver can weigh the ways to every corner and a hunter can
// keep track of where an enemy may have gone. dist(src) = path metres from a cell (cached), flood(src, pen) = the same with a price per cell (and prev = the way back), vis(i, j) = standing eye to a body
// there (static walls only, cached per pair), q[team][i] = how bad the cell is as a hiding place for that team (the saveNooks formula; Infinity = no place to stay), exits(i) = the ways out of it.
let COARSE = null;
function coarse() {
  if (COARSE) return COARSE;
  const keys = new Map(), acc = [], of = new Map();
  for (const n of navNodes) {
    const k = Math.floor(n.x / 2) + ',' + Math.floor(n.z / 2) + ',' + Math.floor((n.y + 20) / 2.2);
    let i = keys.get(k);
    if (i === undefined) { i = acc.length; keys.set(k, i); acc.push([]); }
    acc[i].push(n); of.set(n, i);
  }
  const C = acc.map((l) => {   // (the node nearest to the middle of its cell: a place a body can stand)
    const mx = l.reduce((a, n) => a + n.x, 0) / l.length, mz = l.reduce((a, n) => a + n.z, 0) / l.length;
    const n = l.reduce((a, b) => (b.x - mx) ** 2 + (b.z - mz) ** 2 < (a.x - mx) ** 2 + (a.z - mz) ** 2 ? b : a);
    return { x: n.x, z: n.z, y: n.y, links: [] };
  });
  acc.forEach((l, i) => { const s = new Set(); for (const n of l) for (const m of n.links) { const j = of.get(m); if (j !== undefined && j !== i) s.add(j); } for (const j of s) C[i].links.push([j, Math.max(0.5, Math.hypot(C[i].x - C[j].x, C[i].z - C[j].z))]); });
  const N = C.length, grid = new Map(), V = new Uint8Array(N * N), dc = new Map();
  C.forEach((c, i) => { const k = Math.floor(c.x / 2) * 64 + Math.floor(c.z / 2); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const G = COARSE = { C, N, q: {}, ex: new Int8Array(N).fill(-1) };
  G.at = (x, z, y) => {
    let best = -1, bd = Infinity;
    const gx = Math.floor(x / 2), gz = Math.floor(z / 2);
    for (let r = 1; r <= 4 && best < 0; r += 1) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) for (const i of grid.get((gx + dx) * 64 + gz + dz) || []) {
      const c = C[i], d = Math.hypot(c.x - x, c.z - z) + (y === undefined ? 0 : Math.abs(c.y - y) * 3);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  G.flood = (src, pen = null, prev = null) => {
    const D = new Float32Array(N).fill(Infinity), hn = [src], hc = [0];
    D[src] = 0; if (prev) prev.fill(-1);
    while (hn.length) {
      const n = hn[0], c = hc[0], ln = hn.pop(), lc = hc.pop();
      if (hn.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= hn.length) break; if (k + 1 < hn.length && hc[k + 1] < hc[k]) k++; if (lc <= hc[k]) break; hn[i] = hn[k]; hc[i] = hc[k]; i = k; } hn[i] = ln; hc[i] = lc; }
      if (c > D[n] + 1e-3) continue;   // (32-bit field)
      for (const [m, L] of C[n].links) {
        const d = c + L * (pen ? pen[m] : 1);
        if (d >= D[m]) continue;
        D[m] = d; if (prev) prev[m] = n;
        let i = hn.length; hn.push(m); hc.push(d);
        while (i > 0) { const k = (i - 1) >> 1; if (hc[k] <= d) break; hn[i] = hn[k]; hc[i] = hc[k]; i = k; }
        hn[i] = m; hc[i] = d;
      }
    }
    return D;
  };
  G.dist = (i) => { let D = dc.get(i); if (!D) { D = G.flood(i); dc.set(i, D); if (dc.size > 160) dc.delete(dc.keys().next().value); } return D; };
  G.rays = 1e9;   // (how many new sight lines the running plan may still trace: saveThink / huntEval set it; a pair over the cap counts as hidden and is traced by a later pass)
  G.vis = (i, j) => { const k = i * N + j; if (!V[k]) { if (--G.rays < 0) return false; const a = C[i], b = C[j]; V[k] = wallBlocked([a.x, a.y + 1.62 * BK, a.z], [b.x, b.y + 1.1 * BK, b.z]) ? 2 : 1; } return V[k] === 1; };
  G.way = (prev, to) => { const out = []; for (let i = to; i >= 0; i = prev[i]) out.push(i); return out.reverse(); };
  G.exits = (i) => {   // the separate ways that lead 11 m and more away from the cell without coming back within 5 m of it
    if (G.ex[i] >= 0) return G.ex[i];
    const D = G.dist(i), seen = new Set(); let n = 0;
    for (let a = 0; a < N; a++) {
      if (D[a] < 5 * MK || D[a] > 13 * MK || seen.has(a)) continue;
      const st = [a]; seen.add(a); let far = false;
      while (st.length) { const u = st.pop(); if (D[u] > 11 * MK) far = true; for (const [v] of C[u].links) if (!seen.has(v) && D[v] >= 5 * MK && D[v] <= 13 * MK) { seen.add(v); st.push(v); } }
      if (far) n++;
    }
    return (G.ex[i] = Math.min(9, n));
  };
  for (const team of ['T', 'CT']) {
    const q = G.q[team] = new Float32Array(N).fill(Infinity);
    for (const n of saveNooks().all) {   // (the saveNooks badness, for every cell of its table and not only the 90 best)
      const i = G.at(n.x, n.z, n.y), T = team === 'T', own = T ? n.dT : n.dC, oth = T ? n.dC : n.dT;
      if (i >= 0) q[i] = Math.min(q[i], 2.2 * (T ? n.seenH : n.seenV) + 8 * (T ? n.seenT : n.seenC) + 1.2 * n.seenR + 0.45 * n.wide + 0.8 / MK * Math.max(0, 6 * MK - n.routeD) + 0.1 / MK * Math.max(0, 90 * MK - oth) + (own > oth + 8 * MK ? 6 : 0));
    }
  }
  return G;
}

// ---------------------------------------------------------------- the bot
export class Bot {
  constructor(sim, p, diff) {
    this.sim = sim; this.p = p;
    this.setSkill(diff);
    this.roundStart(0);
  }
  setSkill(d) {
    const S = SKILLS[d] || SKILLS.normal, k = BOT_TUNING.ctEdge * (S.edge || 1);
    this.skD = d;
    this.sk = this.p.team === 'CT' && k < 1 && !this.sim.dm() ? { ...S, react: S.react * k, err: S.err * k } : S;
  }

  roundStart(role) {
    this.gapS = null; this.solo = null; this.hu = null; this.huAt = 0; this.foAt = new Map();
    this.setSkill(this.skD);   // (the sides change at halftime: ctEdge)
    if (this.saving && this.saveKind && !this.savedDead) bump('save.alive.' + this.saveKind);   // (the last round: a save that was under way and the bot alive at its end)
    this.role = role;
    this.path = null; this.pi = 0; this.pathGoal = null; this.repathAt = 0;
    this.enemy = null; this.visible = false; this.lastSeen = -9; this.seenAt = 0; this.lastSeenPos = null;
    this.alert = null; this.alertUntil = 0; this.nextScan = 0;
    this.burstLeft = 0; this.burstPauseUntil = 0; this.nextTap = 0; this.lastShotSeen = -9;
    this.watch = null; this.nextWatch = 0; this.progT = 0; this.progPos = null;
    this.bought = false; this.strafeDir = 1; this.strafeUntil = 0;
    this.plantSpot = null; this.guardSpot = null; this.siteSpot = null; this.siteFor = null;
    this.rkFor = null; this.rkVia = null; this.ppWait = false; this.holdLast = false; this.cl = null;   // batch C: the retake plan follower, the anchor wait, the last-body hold, the clutch state
    const PC = pace(this.sk);
    this.startDelay = Math.random() * PC.go;
    bump('speed.sdN'); bump('speed.sdSum', this.startDelay * (this.p.team === 'CT' ? PC.goCT : 1));   // (effective delay)
    this.planting = false; this.scopeAt = 0;
    this.throwing = null; this.nadeCd = 0; this.execNade = false;
    this.scOpen = false; this.scName = null; this.scAt = 0; this.swAt = 0;
    this.peekDone = false; this.utilGoal = null; this.retakeFlash = false; this.midSuppressed = false;
    this.lastDamaged = -9; this.defuseNade = false; this.nextUtil = 0; this.fallSpot = null; this.holding = false; this.repoAt = -99;
    this.disc = null; this.snM = null; this.snLast = null; this.lastA = null;
    this.trail = []; this.trailT = 0; this.retreat = null; this.stuckN = 0; this.unstick = null; this.noPathN = 0; this.noPathAt = 0; this.plantArrive = 0;
    this.wantDrop = 0; this.pickUntil = 0; this.nextPickEval = 0; this.badDrops = new Set();
    this.kitFor = 0; this.kitAt = 0; this.kitBomb = null;
    this.lootS = null; this.lootHid = null; this.lootLeft = new Map(); this.duo = null; this.duoNext = 0; this.duoN = 0; this.diveFor = 0; this.diveNext = 0;   // loot: the approach to the wanted gun, guns left to a needier mate, the pair peek (gunTrade)
    this.ally = null; this.allyAt = -99; this.gatherN = 0; this.tacRoll = Math.random() < this.sk.tac; this.savingHop = false;
    // T Spawn railing jump (railJump): this bot's roll for the round (Easy: rail 0, no draw), the live maneuver, the ban / fail ledger
    this.rj = null; this.rjBan = 0; this.rjFails = 0; this.railIntentV = null; this.tpHold = false; this.tpWait = false;
    // idle-at-spawn watchdog (idleT): where this T stood when the round went live, the still stretch, the reason the objective gave for standing, the release flags
    this.homePos = null; this.idleA = null; this.idleT0 = 0; this.idleOn = false; this.idleCause = null; this.idleNext = 0; this.idleWhy = null; this.idleWhyAt = -9; this.noWait = false; this.tpSkip = false; this.tpWaitAt = 0; this.ecoSt = null;
    this.railOk = this.sk.rail > 0 && BOT_TUNING.railJump && this.p.team === 'T' && Math.random() < this.sk.rail;
    this.railShort = this.railOk && Math.random() < 0.5;   // (a Short exec uses the jump in half of the rounds; Mid / tunnel intent always)
    this.actPos = null; this.actAt = 0; this.passN = rnd(PC.passMid[0], PC.passMid[1]);
    this.swing = null; this.swingAt = -99; this.ppDone = false; this.ppIdx = 0; this.ppTry = 0;
    this.trade = null; this.lookPt = null; this.nextLook = 0; this.pistolSwap = 0; this.reactT = this.sk.react; this.saving = false;
    // hazard awareness
    this.nadeKnown = new Map(); this.nextHz = 0; this.dodge = null; this.lookAway = null; this.fireExit = null;
    this.fireCrossUntil = 0; this.wdPos = null; this.wdLast = -9; this.hazWait = -9; this.recheck = null; this.checked = new Set(); this.smokeDec = new Map(); this.riskAt = -99;
    // predictive fire (smoke spray / wallbang / pre-fire): the burst in progress, rate limits, per-suspect and per-angle memory
    this.pf = null; this.nextPred = 0; this.nextPre = 0; this.pfTried = new Map(); this.preAt = new Map(); this.preMiss = new Set(); this.pfWatch = null;
    this.movedAt = -9; this.lookNow = null; this.dmgBy = 0; this.bold = Math.random();
    // lane holding (CT micro-adjusts / angle checks) and post-plant spots (T)
    this.nextRefund = 0; this.refundFor = null; this.gearGun = null; this.wayO = null;   // buy-time refunds for a better gun on the floor
    this.leakFix = null; this.leakAt = 0; this.thrAt = 0; this.nudges = new Map(); this.ppFor = null; this.plantBad = null; this.plantChk = false; this.plantRepicks = 0; this.plantGateAt = 0; this.chk = null; this.nextChk = 0; this.micro = null; this.microAt = 0; this.ppSpot = null; this.ppAt = 0; this.ppRepo = 0; this.ppFarBan = 0; this.ppBan = new Set(); this.crouchHold = false; this.ppMoves = 0; this.ppKill = -9; this.ppSpray = null; this.ppContest = 0;
    this.rushFlash = false; this.grpWait = null; this.grpWaitAt = 0; this.ecoKey = null; this.ecoAt = 0; this.ecoDone = null;   // eco / pistol group plays
    this.xw = null; this.fbDelay = rnd(PC.fb[0], PC.fb[1]);   // CT: the Mid crossing decision (midCross); how long a defender stays on a lost site
    this.saveDec = null; this.saveKind = null; this.saveSpot = null; this.saveSpotAt = 0; this.sh = null; this.saveNook = null; this.savedDead = false; this.clearKey = null;   // gun saving
    this.sa = null; this.saTick = -1; this.ht = null;   // saveActive / huntSave
    this.bs = null; this.bsAt = -1; this.esc = null; this.blastRun = null; this.defCont = false; this.defOff = null; this.retreatOn = null; this.rtStop = 0; this.rtNext = 0; this.rtStand = false; this.ppk = null; this.ppkNext = 0;   // C4 retreat (blastState), post-plant picks
    this.ppStyle = null; this.ppPref = null; this.ppPeek = null; this.ppPeekAt = 0; this.ppPb = null; this.ppPbAt = 0; this.ppPbLast = null; this.ppPbMoves = 0; this.ppQuiet = 0; this.ppLate = false;   // run 3: this bot's post-plant style (hold / peek / time), area preferences
    this.ppStn = null; this.tpsSet = false; this.tpuDone = false; this.tpuAt = 0; this.thrSeenRev = -1; this.shide = null; this.shideFail = 0;   // batch D: post-plant stance, forward-spot / utility flags, the threat news seen, the site-hide cell
    // flashes: the one being played around, the pop-flash peek after our own / a teammate's flash, the blind plan
    this.flash = null; this.popPeek = null; this.blindPlan = null;
    // bot rework: jump-peek (Hard), the smoke probe and the shot-through-smoke reaction (smokeRetreat)
    this.peekJump = null; this.jumpedFor = null;
    this.wev = null; this.wallG = null; this.wm = { cd: 0, last: -9, thud: [], bad: new Map(), outs: 0, hp: 100, hits: 0, hurt: 0, near: [], hitT: -9, hk: null, hw: null, ht: -99, safeAt: 0, safeCd: 0, safeK: null, kills: 0 };   // wallbang evasion: the reaction, the shifted hold, the round's memory
    this.nextProbe = 0; this.sfx = { near: [], snd: [], lines: new Map(), ban: new Map(), cdUntil: 0, badCells: new Set() }; this.sret = null;
    this.fAway = null; this.fvN = 0; this.fvBan = 0; this.awpSeen = 0; this.awpAt = 0; this.awpDir = null; this.duck = null; this.duckN = 0; this.duckCd = 0;   // ideas round: look-away from our own flash, flash vetoes, AWP shift
    // weapon switch for speed (weaponSwitch): the item in hand for the run (null = the main gun), its lock / next evaluation / decision, the goal mode of the last tick
    this.fsItem = null; this.fsLock = 0; this.fsNext = 0; this.fsDec = null; this.fsOffT = -9; this.fsPrev = 0; this.fsT0 = 0; this.fsFirst = false; this.exMode = 'hold';
    // T memory (tMemory / tAngle): the clearing look, the pre-aim mark, the push gate, the site angle pick
    this.memAt = 0; this.memSee = new Map(); this.memLk = 0; this.gate = null; this.gates = new Map(); this.gateN = 0; this.gateLook = null; this.siteAt = 0; this.siteRev = 0;
    // legs + smoke-on-fire: the leg engagement (legAim), the CT reaction to a T smoke on our molotov (sfr), the T flash order / the noise act after such a smoke (sfFlash)
    this.leg = null; this.legBack = 0; this.sfr = null; this.sfFlash = null;
    this.c4p = null; this.c4pDone = false; this.c4pNext = 0; this.awpW = null; this.msg = null;   // batch B: the C4 pass, the AWP trail wait, the Mid smoke hold
  }
  // Hard: a share of peeks is a jump-peek (Easy / Normal: never, and no random draw)
  jumpPeekRoll() {
    const j = pace(this.sk).jumpPeek;
    return j > 0 && Math.random() < j;
  }

  // -------------------------------------------------------------- smoke play (bot rework run 1; Normal / Hard only)
  // Being shot through a smoke: three legitimate signals (a hit whose round came through a cloud; rounds passing within 1 m
  // through a cloud; a burst sprayed roughly our way through one) -> after a reaction delay the bot looks for solid cover
  // against the LINE the rounds came along (the bullet direction from where it stood, never the shooter's position), walks
  // there with the crosshair on the cloud, holds, then re-takes a hold (CT: often a different one) or calls a rotate when
  // a second teammate on the same site got sprayed. Bounded: a 6 s cooldown, max 2 retreats per line per round, <= 48 rays.
  smokeOn() { return this.sk.sret > 0 && BOT_TUNING.smokeRetreat && this.sim.phase === 'live' && this.p.alive; }
  smokeDmg(a, dir, kind) {
    if (!dir || (kind && kind !== 'wb') || !this.smokeOn()) return;
    const p = this.p, sim = this.sim;
    if (this.visible && this.enemy === a) return;   // a duel in the open
    const me = [p.pos.x, p.pos.y + 1.1 * BK, p.pos.z], ae = [a.pos.x, a.pos.y + eyeHeight(a.crouch), a.pos.z];
    if (!(sim.smokes.length && sim.smokeBlocks(ae, me))) return;   // (the round came out of a cloud: the only fact used here)
    this.smokeSignal(kind === 'wb' ? 'wb' : 'dmg', dir);
  }
  // sim.shoot: an enemy's rounds (eye -> ends) passing close to us through a smoke (no RNG: deterministic)
  shotNear(s, eye, ends) {
    const p = this.p, sim = this.sim;
    this.wallNear(eye, ends, s);
    if (!sim.smokes.length || !this.smokeOn()) return;
    const cx = p.pos.x, cy = p.pos.y + 1.1 * BK, cz = p.pos.z;
    if ((cx - eye[0]) ** 2 + (cz - eye[2]) ** 2 > (35 * MK) ** 2 || (this.visible && this.enemy === s)) return;
    let best = 9, bd = null;
    for (const e of ends) {
      const vx = e[0] - eye[0], vy = e[1] - eye[1], vz = e[2] - eye[2], L2 = vx * vx + vy * vy + vz * vz;
      if (L2 < 1e-4) continue;
      const u = Math.min(1, ((cx - eye[0]) * vx + (cy - eye[1]) * vy + (cz - eye[2]) * vz) / L2);
      if (u <= 0) continue;
      const d = Math.hypot(eye[0] + vx * u - cx, eye[1] + vy * u - cy, eye[2] + vz * u - cz);
      if (d < best) { best = d; const L = Math.sqrt(L2); bd = [vx / L, vy / L, vz / L]; }
    }
    if (best >= 2 || best < 0.25) return;   // (< 0.25: it hit us, damaged() has it)
    const me = [cx, cy, cz];
    if (!sim.smokeBlocks(eye, me) || wallBlocked(eye, me)) return;
    const t = sim.time, S = this.sfx;
    if (best < 1) { S.lastNear = t; this.smokeSignal('near', bd); return; }
    S.snd.push(t); while (S.snd.length && t - S.snd[0] > 1.2) S.snd.shift();
    if (S.snd.length >= 4) { S.snd.length = 0; this.smokeSignal('sound', bd); }
  }
  smokeSignal(kind, dir) {
    const p = this.p, sim = this.sim, t = sim.time, S = this.sfx, sk = this.sk, team = this.team;
    bump('smoke.detect'); bump('smoke.detect_' + kind);
    if (kind !== 'sound') S.lastNear = t;
    const R = this.sret;
    if (R) {   // hit again right where the retreat ended: that spot is no cover, ban it and look again
      if (R.phase === 'hold' && kind === 'dmg' && t - R.arrived < 1 && R.tgt) { S.badCells.add(Math.floor(R.tgt[0]) + ',' + Math.floor(R.tgt[1])); R.phase = 'react'; R.at = t; R.pts = null; R.checked = false; R.from = [p.pos.x, p.pos.z, p.pos.y]; bump('smoke.badCover'); }
      return;
    }
    if (t < S.cdUntil || !team) return;
    const bl = Math.hypot(dir[0], dir[2]);
    if (bl < 0.2) return;
    const back = [-dir[0] / bl, -dir[2] / bl];
    const key = Math.round(Math.atan2(back[1], back[0]) / 0.25) + ':' + Math.floor(p.pos.x / 2) + ',' + Math.floor(p.pos.z / 2);
    const ban = S.ban.get(key), n = S.lines.get(key) || 0;
    if ((ban && t < ban) || n >= 2) { if (n >= 2 && !ban) S.ban.set(key, t + 20); bump('smoke.antiLoop'); S.cdUntil = t + 2; return; }
    if (this.urgent() || p.planting || p.defusing || this.throwing || this.fleeBlast()) return;
    // the last defender of a site under pressure: cover within the site only (7 m), a short hold, then the same angle again
    // (never a new hold / rotate call: the exec would walk into an empty site)
    const role = p.team === 'CT' ? team.roles.get(p.id) : null;
    const lastDef = !!role && (role.area === 'A' || role.area === 'B') && team.pressure(role.area).p > 1.5 && !team.members(false).some(q => q !== p && (team.roles.get(q.id) || {}).area === role.area);
    if (p.hp >= 60 && Math.random() >= sk.sret) { S.cdUntil = t + 3; bump('smoke.ignore'); return; }
    if (lastDef) bump('smoke.lastDef');
    S.lines.set(key, n + 1);
    S.cdUntil = t + 6;
    this.sret = { phase: 'react', t0: t, at: t + sk.react * rnd(0.4, 0.7), back, from: [p.pos.x, p.pos.z, p.pos.y], key, kind, tgt: null, pts: null, area: role ? role.area : null, lastDef };
    if (role) { const H = team.smokeHits || (team.smokeHits = []); H.push({ t, id: p.id, area: role.area }); if (H.length > 8) H.shift(); }
  }
  // sample points of the line of fire (where the shooter may stand): along the bullet's way back from where we were hit,
  // from the smoke the rounds came through (the cloud the bot sees on that line; else 4 m) to 30 m, cut short at the first
  // wall on that way (the rounds came through open air and the smoke, so the shooter is in front of it; a wallbang's line
  // is not cut), plus points to either side growing with the distance (the direction is known to ~6 degrees)
  smokeLine(R) {
    if (R.pts) return R.pts;
    const [fx, fz, fy] = R.from, ey = fy + 1.6 * BK, [bx, bz] = R.back;
    let maxD = 30 * MK, near = Infinity;
    if (R.kind !== 'wb') { const w = raycast(fx, ey, fz, bx, 0, bz, 30 * MK); if (w) maxD = Math.max(2, w.t - 0.4); }
    for (const s of this.sim.smokes) {
      const u = (s.x - fx) * bx + (s.z - fz) * bz, off = Math.abs((s.z - fz) * bx - (s.x - fx) * bz);
      if (u > 0 && u < 30 * MK && off < NADE.smokeRadius + 1) near = Math.min(near, u);
    }
    const dS = near === Infinity ? 4 : Math.max(4, near - NADE.smokeRadius * 0.5);   // (the shooter is in or behind the cloud)
    const pts = [], seen = new Set();
    const add = (d, lat) => { const dd = Math.min(d, maxD); if (lat && d > maxD + 1e-6) return; const k = dd.toFixed(1) + ':' + lat.toFixed(1); if (seen.has(k)) return; seen.add(k); pts.push([fx + bx * dd - bz * lat, ey, fz + bz * dd + bx * lat]); };
    const d1 = dS + 5, d2 = dS + 12;
    add(d1, 0); add(dS, 0); add(d2, 0); add(30 * MK, 0); add(d1, d1 * 0.1); add(d1, -d1 * 0.1); add(d2, d2 * 0.1); add(d2, -d2 * 0.1);
    return (R.pts = pts);
  }
  // every line point is walled off from these body points of a body standing at (x, y, z)
  smokeCovered(pts, x, y, z, hs, budget) {
    for (const h of hs) for (const s of pts) {
      if (budget.n-- <= 0) return false;
      if (!wallBlocked(s, [x, y + h, z])) return false;
    }
    return true;
  }
  smokeCover(R) {
    const p = this.p, sim = this.sim, pts = this.smokeLine(R), y0 = p.pos.y, budget = { n: 48 };
    const S = this.sfx, cands = [], hasFire = sim.fires.length > 0;
    const px = p.pos.x, pz = p.pos.z;
    for (let dz = -Math.round(7 * MK); dz <= 7 * MK; dz++) for (let dx = -Math.round(7 * MK); dx <= 7 * MK; dx++) {
      const x = Math.floor(px) + dx + 0.5, z = Math.floor(pz) + dz + 0.5, d = Math.hypot(x - px, z - pz);
      if (d > 7 * MK || d < 0.8 || !walkable(x, z) || S.badCells.has(Math.floor(x) + ',' + Math.floor(z))) continue;
      const y = standHeight(x, z, y0);
      if (Math.abs(y - y0) > 0.6 || (hasFire && !this.fireFree(x, z, y))) continue;   // (never into a flame: navigate would stop at its edge)
      cands.push([d, x, z, y]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    // then the breadcrumbs (the way we came, up to 14 m back, newest first): a known way out of the line.
    // Never for the last defender of a site (it stays within 7 m of where it stood: it must not leave the site)
    for (let i = this.trail.length - 1; i >= 0 && !R.lastDef; i--) {
      const [x, z] = this.trail[i], d = Math.hypot(x - px, z - pz);
      if (d <= 7 * MK || d > 14 * MK || S.badCells.has(Math.floor(x) + ',' + Math.floor(z))) continue;
      const y = standHeight(x, z, y0);
      if (Math.abs(y - y0) <= 1.5 * MK && !(hasFire && !this.fireFree(x, z, y))) cands.push([d, x, z, y, true]);
    }
    const susp = this.team.suspects().filter(s => s.conf >= 0.5 && dist2(s.x, s.z, px, pz) < 40 * MK).slice(0, 2).map(s => [s.x, s.y + 0.5, s.z]);
    const rifle = WEAPONS.ak47;
    let paths = 0, quick = Math.round(140 * MK * MK);   // (one quick ray per cell, nearest first, then <= 48 rays for the full checks)
    for (const [d, x, z, y, crumb] of cands) {
      if (budget.n <= 0) break;
      if (!crumb && quick-- <= 0) continue;   // (the <= 12 breadcrumbs always get their quick ray)
      if (!wallBlocked(pts[0], [x, y + 1.1 * BK, z])) continue;   // (quick reject: the main line point sees the chest)
      bump('smoke.cQuick');
      // standing: chest, head, knee hidden from the whole line; else crouched behind it (a box that covers the crouched head)
      let crouch = false;
      if (!this.smokeCovered(pts, x, y, z, [1.1, 1.65, 0.45], budget)) {
        if (!this.smokeCovered(pts, x, y, z, [CROUCH_HEAD, 0.75, 0.4], budget)) continue;
        crouch = true;
      }
      bump('smoke.cFull');
      // through the cover with real damage (a rifle from the main line point): not cover
      const ch = crouch ? 0.75 : 1.1, s0 = pts[0], tx = x - s0[0], ty = y + ch - s0[1], tz = z - s0[2], L = Math.hypot(tx, ty, tz) || 1;
      const pen = sim.cfg.penetration === false ? null : penetrateTrace(s0[0], s0[1], s0[2], tx / L, ty / L, tz / L, rifle, L - 0.05);
      if (pen && rifle.damage * pen.mul >= 8) continue;
      if (susp.some(e => { budget.n--; return !wallBlocked(e, [x, y + ch, z]); })) continue;   // (in view of a known enemy: no)
      // reachable: a straight walk, else a short path (<= 9 m); a breadcrumb was walked already
      if (!crumb && !lineWalkable(px, pz, x, z)) {
        if (paths++ >= 6) continue;
        const P = findPath(px, pz, x, z, y0);
        if (!P) continue;
        let len = 0, lx = px, lz = pz;
        for (const w of P) { len += Math.hypot(w[0] - lx, w[1] - lz); lx = w[0]; lz = w[1]; }
        if (len > 9 * MK) continue;
      }
      if (crumb) bump('smoke.crumbCover');
      return this.coverDone([x, z, crouch], quick, budget);
    }
    return this.coverDone(null, quick, budget);
  }
  coverDone(r, quick, budget) { bump('smoke.searchN'); bump('smoke.searchRays', (Math.round(140 * MK * MK) - Math.max(0, quick)) + (48 - Math.max(0, budget.n))); return r; }
  // no cover found: one step of 1.2-2 m across the line of fire, out of the cloud's cone
  smokeSide(R) {
    const p = this.p, [bx, bz] = R.back;
    for (const r of [1.6, 1.2, 2]) for (const sg of [1, -1]) {
      const x = p.pos.x - bz * r * sg, z = p.pos.z + bx * r * sg;
      if (walkable(x, z) && Math.abs(standHeight(x, z, p.pos.y) - p.pos.y) < 0.6 && lineWalkable(p.pos.x, p.pos.z, x, z) && this.fireFree(x, z, p.pos.y)) return [x, z];
    }
    return null;
  }
  // the reaction itself: true while it owns the bot this tick
  smokeRetreatAct(dt) {
    const R = this.sret, p = this.p, sim = this.sim, t = sim.time;
    if (!R) return false;
    const end = (outcome) => { if (outcome) this.smokeOutcome(R); this.sret = null; this.crouchHold = false; return false; };
    const bk = (k) => bump((R.kind === 'awp' ? 'awpShift.' : 'smoke.') + k);   // (the AWP shift shares the machinery, its own counters)
    if (!this.smokeOn() || this.urgent() || p.planting || p.defusing || this.throwing || (this.enemy && this.visible) || this.fleeBlast() || (sim.bomb && !sim.bomb.done && p.team === 'CT')) return end(false);
    if (t - R.t0 > 12) return end(true);
    if (R.phase === 'react') {
      if (t < R.at) return false;
      R.tgt = this.smokeCover(R); R.side = false;
      if (!R.redo) bk(R.kind === 'awp' ? 'go' : 'retreat');
      R.redo = true;
      if (!R.tgt && R.kind === 'awp') { bk('noCover'); return end(false); }   // (a sidestep does nothing against a long lane: the AWPer stays)
      if (!R.tgt) { R.tgt = this.smokeSide(R); R.side = true; bk(R.tgt ? 'sidestep' : 'noCover'); }
      if (!R.tgt) return end(false);
      if (R.tgt[2]) bk('crouchCover');
      R.phase = 'go'; R.goUntil = t + 2.5 + dist2(p.pos.x, p.pos.z, R.tgt[0], R.tgt[1]) / (4 * MOVE);
    }
    const pts = this.smokeLine(R), aim = pts[0];
    const look = { x: aim[0], y: aim[1] - 0.1, z: aim[2] };
    const W = WEAPONS[sim.curWeaponId(p)];
    if (R.phase === 'go') {
      const d = dist2(p.pos.x, p.pos.z, R.tgt[0], R.tgt[1]);
      if (d > 0.3 && t < R.goUntil) {
        this.navigate(R.tgt, W);
        if (d < 2.5 && this.wish.speed > 0) this.wish.speed = this.arriveSpeed(R.tgt, d, 0.25);
        if (R.tgt[2] && d < 1.2) { p.crouch = true; this.crouchHold = true; }   // (ducking in behind the box)
        this.movedAt = t;
        this.lookAt(look, dt, 6);
        return true;
      }
      R.phase = 'hold'; R.arrived = t; R.holdUntil = t + (R.lastDef ? rnd(1.2, 2) : rnd(2.5, 4));
    }
    // hold behind the cover, crosshair on the line, until it has been quiet for 1.5 s
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    if (R.tgt[2]) { p.crouch = true; this.crouchHold = true; }
    this.lookAt(look, dt, 6);
    if (!R.checked) {   // the last centimetres onto the exact cover point (the cells were tested at their centres), then verify
      const d = dist2(p.pos.x, p.pos.z, R.tgt[0], R.tgt[1]);
      if (!R.side && this.nudgeTo(R.tgt, 'sr' + R.tgt[0] + ',' + R.tgt[1], d)) return true;
      if (Math.hypot(p.vel.x, p.vel.z) > 0.1 && t - R.arrived < 1) return true;   // (still coasting)
      R.checked = true;
      if (!R.side) bk(this.smokeCovered(pts, p.pos.x, p.pos.y, p.pos.z, [eyeHeight(p.crouch)], { n: 12 }) ? 'cover' : 'coverMiss');
    }
    if (t < R.holdUntil || t - this.lastDamaged < 1.5 || t - (this.sfx.lastNear || -9) < 1.5) return true;
    return end(true);
  }
  smokeOutcome(R) {
    if (R.kind === 'awp') return this.awpOutcome(R);
    const p = this.p, team = this.team, t = this.sim.time;
    const role = p.team === 'CT' && team ? team.roles.get(p.id) : null;
    if (!role || !R.area) { bump('smoke.resume'); return; }
    if (R.lastDef) { bump('smoke.rehold'); return; }
    // a second teammate on the same site sprayed through a smoke within 8 s: they are coming through it -> call it
    const H = team.smokeHits || [];
    if ((R.area === 'A' || R.area === 'B') && H.some(h => h.id !== p.id && h.area === R.area && t - h.t < 8 + (t - R.t0))) { team.call(R.area, 1.6, 2); bump('smoke.rotate'); }
    if (HOLDS[role.area] && Math.random() < this.sk.srelo) {
      const used = new Set(); for (const q of team.members()) { const r = team.roles.get(q.id); if (r && r.area === role.area && q.id !== p.id) used.add(r.hold); }
      const isAwp = !!(p.inv[1] && WEAPONS[p.inv[1].id] && WEAPONS[p.inv[1].id].type === 'sniper');
      const h = team.freeHold(role.area, used, isAwp, !!role.rotated);
      if (h && h !== role.hold) { role.hold = h; this.micro = null; bump('smoke.relocate'); return; }
    }
    bump('smoke.rehold');
  }
  // -------------------------------------------------------------- wallbang evasion (wallEvade / wallSafeHold; Normal / Hard only)
  // Shot at through the cover: a hit by a round that came through a wall, a round coming out of the wall within 1.5 m of the body, or a third impact within 1.5 s on the far side
  // of a cover that such rounds get through. Known from that: the LINE of the bullet past the body (its holes), never the shooter's position: wallSrc walks back along it and keeps
  // the spots a shooter could have fired from. After the reaction time: a step across the line (or a duck under a head-high one), then a place nearby that no point of the line
  // reaches through its cover (wallSearch: a slice of the rays per tick), held with the old goal's watch points (wallGoal shifts the hold goal there) while the old cell is out of
  // bounds. A near miss or a light hit (under 15 HP) gets the step only; the move to cover needs a heavy or a second hit. A fight in view (or one of the last second) goes on as it was; wallStick decides for a planter / defuser.
  wallOn() { return BOT_TUNING.wallEvade && this.sk.tac >= 1 && this.sim.phase === 'live' && this.p.alive && this.p.hp > 0; }
  // sim.shoot: where the rounds of one shot came through / into the cover next to us
  wallNear(eye, ends, s) {
    if (!this.wallOn()) return;
    const p = this.p, t = this.sim.time, x = p.pos.x, y = p.pos.y, z = p.pos.z;
    this.wm.hp = p.hp;
    if (s && s.bot && !this.wev) return;
    if ((x - eye[0]) ** 2 + (z - eye[2]) ** 2 > (45 * MK) ** 2) return;
    for (const e of ends) {
      const vx = e[0] - eye[0], vy = e[1] - eye[1], vz = e[2] - eye[2], L2 = vx * vx + vz * vz;
      if (L2 < 1) continue;
      const u0 = ((x - eye[0]) * vx + (z - eye[2]) * vz) / L2, u = Math.min(1, u0);
      if (u <= 0) continue;
      const q = [eye[0] + vx * u, eye[1] + vy * u, eye[2] + vz * u], d = Math.hypot(q[0] - x, q[2] - z);
      if (d > 1.5 || q[1] < y - 0.4 || q[1] > y + 2.4) continue;
      const L = Math.hypot(vx, vy, vz), dir = [vx / L, vy / L, vz / L], H = e[7], me = [x, y + (p.crouch ? 0.8 : 1.1), z];
      if (H && H.length > 1 && (q[0] - H[1][0]) * dir[0] + (q[2] - H[1][2]) * dir[2] > -0.05 && (d < 0.3 || !wallBlocked(q, me))) {   // (past its first exit hole, on our side)
        if (e[6] === 1 && d < 0.5) { const E = this.wev; if (E && E.hitAt === t) { E.pt = q; E.src = null; } }   // (the hit damaged() just told us about: how high it came)
        else this.wallSignal('near', dir, q);
        return;
      }
      if (e[6] === 0 && u > 0.97 && wallBlocked([e[0] - dir[0] * 0.1, e[1] - dir[1] * 0.1, e[2] - dir[2] * 0.1], me)) {
        const S = this.wm.thud;
        S.push(t); while (S.length && t - S[0] > 1.5) S.shift();
        if (S.length < 3) continue;
        S.length = 0;
        const h = Math.hypot(dir[0], dir[2]), T = { dir, back: [-dir[0] / h, -dir[2] / h], pt: [eye[0] + vx * u0, eye[1] + vy * u0, eye[2] + vz * u0], src: null };
        this.wallSrc(T);   // (the line carried on to the body: does this cover stop it?)
        if (T.none) bump('wb2.thudSolid'); else this.wallSignal('thud', dir, T.pt);
        return;
      }
    }
  }
  wallSignal(kind, dir, pt, by = null) {
    const p = this.p, t = this.sim.time, M = this.wm, sk = this.sk, E = this.wev, h = Math.hypot(dir[0], dir[2]), hurt = kind === 'hit' ? Math.max(1, M.hp - p.hp) : 0;
    M.hp = p.hp;
    if (h < 0.3) return;
    if (kind === 'hit') { if (t - M.hitT > 1.5) M.hits = M.hurt = 0; M.hits++; M.hurt += hurt; M.hitT = t; }
    else { M.near.push(t); while (t - M.near[0] > 1.5) M.near.shift(); }
    if (!pt) pt = [p.pos.x, p.pos.y + (p.crouch ? 0.8 : 1.15), p.pos.z];
    M.last = t;
    if (E) {
      E.hurt += hurt;
      if (kind === 'hit') { E.hitAt = t; if (E.phase !== 'react') bump('wb2.hitAgain.' + E.phase); }
      const back = E.phase === 'stay' && t - E.arr > 0.1 && E.redo < 3 && (kind === 'hit' || !E.solid || dist2(pt[0], pt[2], p.pos.x, p.pos.z) < 0.6);
      if (back) { this.wallBan(p.pos.x, p.pos.z); E.redo++; E.phase = 'react'; E.sig = t; E.at = t + sk.react * rnd(0.4, 0.7); E.prep = false; bump('wb2.again'); }   // (this place is in a line as well: on to the next)
      if (back || (E.phase === 'react' && kind === 'hit')) { E.kind = kind; E.dir = dir; E.back = [-dir[0] / h, -dir[2] / h]; E.pt = pt; E.src = null; }
      if (E.light && (E.hurt >= 15 || (kind === 'hit' && M.hits > 1))) { E.light = false; if (E.phase === 'go' && !E.S && !E.quick) this.wallPrep(E); }   // (it goes on: a real place after all)
      return;
    }
    if ((this.enemy && this.visible) || this.sret || this.throwing || (kind !== 'hit' && t < M.cd)) return;
    if (Math.abs(p.vel.x * dir[2] - p.vel.z * dir[0]) / h > 2) { bump('wb2.moving'); return; }   // (running across the line already)
    // a duel a moment ago (he is about to come out again, or we are): the gun stays on him, unless the rounds keep hitting while he is out of sight
    const ago = t - this.lastSeen, pl = p.planting || p.defusing;
    if (ago < 1 && !(ago > 0.4 && M.hits > 1)) { bump('wb2.duel'); return; }
    const going = this.exMode !== 'hold' && !pl && Math.hypot(p.vel.x, p.vel.z) > 1.5;
    if (going && kind !== 'hit') { bump('wb2.onMove'); return; }   // (on its way: gone from there anyway)
    // worth leaving the angle for? 12 HP lost through the wall within 1.5 s, or five rounds of a spray past us (a planter / defuser can not shoot back: any hit). A stray or a spent round is not
    if (kind === 'hit' ? by && by.bot ? M.hurt < BOT_TUNING.wallBotMin : M.hurt < 12 && !pl : M.near.length < 5) { bump('wb2.light'); return; }
    if (kind !== 'hit' && Math.random() >= sk.sret) { M.cd = t + 0.8; bump('wb2.ignore'); return; }
    bump('wb2.signal.' + kind);
    this.wev = { phase: 'react', t0: t, sig: t, at: t + sk.react * rnd(0.7, 1.05), kind, dir, back: [-dir[0] / h, -dir[2] / h], pt, hitAt: kind === 'hit' ? t : -9, redo: 0, hurt, going, light: hurt < 15 && M.hits < 2 && !pl, src: null, wp: null, tgt: null, S: null, arr: 0, until: 0 };
  }
  wallBan(x, z) { this.wm.bad.set(Math.floor(x) + ',' + Math.floor(z), this.sim.time + rnd(18, 28)); }
  wallBanned(x, z) { const b = this.wm.bad.get(Math.floor(x) + ',' + Math.floor(z)); return b !== undefined && this.sim.time < b; }
  // where the round can have been fired from: points back along its line at a shooter's eye height over walkable floor with the wall in between, at most 5, plus one to each side of the likeliest one
  wallSrc(E) {
    if (E.src) return E.src;
    const [bx, bz] = E.back, q = E.pt, sl = -E.dir[1] / (Math.hypot(E.dir[0], E.dir[2]) || 1), all = [];
    for (let d = 2; d <= 35 * MK; d += 1.5) {
      const x = q[0] + bx * d, z = q[2] + bz * d, y = q[1] + sl * d;
      if (x < 1 || z < 1 || x >= SIZE - 1 || z >= SIZE - 1 || !walkable(x, z)) continue;
      const f = y - standHeight(x, z, y - 1.5);
      if (f > 0.9 && f < 2 && wallBlocked([x, y, z], q) && this.wallDmgAt([x, y, z], q) > 0) all.push([x, y, z]);
    }
    E.none = !all.length;
    if (!all.length) for (const d of [5, 10, 18]) all.push([q[0] + bx * d, q[1] + sl * d, q[2] + bz * d]);
    // the likeliest one first (the quick reject): how far the team's contacts of this moment (the gunshots themselves, mostly) are along the line, heard to +-20 %; else the near third
    let i0 = Math.floor(all.length / 3), bd = Infinity;
    for (const s of this.team ? this.team.suspects() : []) {
      const dx = s.x - q[0], dz = s.z - q[2], al = dx * bx + dz * bz, off = Math.abs(dx * bz - dz * bx);
      if (s.conf < 0.4 || al < 2 || off > 1 + al * 0.25) continue;
      const D = al * rnd(0.8, 1.2);
      all.forEach((a, i) => { const k = Math.abs(dist2(a[0], a[2], q[0], q[2]) - D); if (k < bd) { bd = k; i0 = i; } });
    }
    const n = all.length, m = all[i0], out = [m];
    for (const i of [i0 + 1, i0 - 1, 0, n - 1]) if (all[i] && !out.includes(all[i])) out.push(all[i]);
    for (const s of [1, -1]) { const x = m[0] - bz * s, z = m[2] + bx * s; if (walkable(x, z)) out.push([x, m[1], z]); }
    return (E.src = out);
  }
  // damage of a rifle round from a to b: 99 = in plain view, 0 = stopped
  wallDmgAt(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1, W = WEAPONS.ak47;
    if (this.sim.cfg.penetration === false) return wallBlocked(a, b) ? 0 : 99;
    const r = penetrateTrace(a[0], a[1], a[2], dx / L, dy / L, dz / L, W, L - 0.05);
    return !r ? 0 : r.through ? damageAt(W, L) * r.mul : 99;
  }
  // the worst of it for a body standing / crouching at (x, y, z), given up once it is over lim
  wallExposed(src, x, y, z, crouch, lim, B) {
    let w = 0;
    for (const h of crouch ? [0.75, 1.15] : [1.15, 1.6, 0.5]) for (const s of src) {
      if (B) B.n -= 3;
      const d = this.wallDmgAt(s, [x, y + h, z]);
      if (d > w) { w = d; if (w > lim) return w; }
    }
    return w;
  }
  // a cell to stand on: free floor on our level, no fire, no teammate, not one we were shot out of
  wallCell(x, z) {
    const p = this.p, y = standHeight(x, z, p.pos.y);
    if (!walkable(x, z) || Math.abs(y - p.pos.y) > 0.6 || this.wallBanned(x, z) || (this.sim.fires.length && !this.fireFree(x, z, y))) return null;
    if (p.team === 'CT' && !this.sim.bomb && fwdMid(x, z) && !fwdMid(p.pos.x, p.pos.z)) return null;   // (navigate() does not let a CT walk into forward Mid)
    for (const q of this.sim.players.values()) if (q !== p && q.alive && q.team === p.team && dist2(q.pos.x, q.pos.z, x, z) < 0.9) return null;
    return y;
  }
  // fresh known enemies (team contacts of the last 4 s) as eye points: nothing here steps into their view
  wallEyes() {
    const out = [], t = this.sim.time;
    for (const [id, c] of this.team.known) { const q = this.sim.players.get(id); if (q && q.alive && q.team !== this.p.team && t - c.t < 4 && out.length < 3) out.push([c.x, standHeight(c.x, c.z, c.y) + 1.6 * BK, c.z]); }
    return out;
  }
  // what a body at (x, z) on our floor shows to the likely shooter spots and the known enemies: 0 = nothing, else the worse the likelier the spot and the more of the body
  wallView(src, eyes, x, z, B) {
    const y = this.p.pos.y, n = Math.min(3, src.length), hi = [x, y + 1.6 * BK, z], lo = [x, y + 0.8 * BK, z];
    let w = 0;
    if (B) B.n -= n + 1 + eyes.length;
    if (!wallBlocked(src[0], lo)) w = 3; else if (!wallBlocked(src[0], hi)) w = 2;
    for (let j = 1; j < n && !w; j++) if (!wallBlocked(src[j], hi)) w = 1;
    for (const e of eyes) if (!wallBlocked(e, hi)) return 3;
    return w;
  }
  // a walk along P looked at every 0.7 m: [the steps still shot at through the cover, the view it gives on the way (wallView summed)]
  wallWay(src, eyes, x, z, P, B) {
    const y = this.p.pos.y + 1 * BK;
    let ex = 0, v = 0;
    for (const q of P) {
      const k = Math.ceil(dist2(q[0], q[1], x, z) / 0.7);
      for (let i = 1; i <= k && v < 9; i++) {
        const bx = x + (q[0] - x) * i / k, bz = z + (q[1] - z) * i / k;
        v += this.wallView(src, eyes, bx, bz, B);
        if (B) B.n -= 3;
        if (this.wallDmgAt(src[0], [bx, y, bz]) > 8) ex++;
      }
      x = q[0]; z = q[1];
    }
    return [ex, v];
  }
  // one step of 1.2-2.1 m across the line: to the side the round passed less of the body on (or the cover we are going to lies on), out of view, the less penetrable the better, with some dice in it
  wallDodge(E, src, eyes) {
    const p = this.p, [bx, bz] = E.back, nx = -bz, nz = bx, o = (E.pt[0] - p.pos.x) * nx + (E.pt[2] - p.pos.z) * nz;
    const g = E.tgt ? (E.tgt[0] - p.pos.x) * nx + (E.tgt[1] - p.pos.z) * nz : 0;
    const s0 = Math.abs(g) > 0.6 ? Math.sign(g) : Math.abs(o) < 0.08 ? (Math.random() < 0.5 ? 1 : -1) : o > 0 ? -1 : 1;
    let best = null, bs = 80;
    for (const sg of [s0, -s0]) for (const r of [rnd(1.2, 1.5), rnd(1.6, 2.1)]) for (const a of [0, 0.5, -0.5]) {
      const x = p.pos.x + (nx * sg * Math.cos(a) - bx * Math.sin(a)) * r, z = p.pos.z + (nz * sg * Math.cos(a) - bz * Math.sin(a)) * r, y = this.wallCell(x, z);
      if (y === null || !lineWalkable(p.pos.x, p.pos.z, x, z)) continue;
      const ex = Math.max(this.wallDmgAt(src[0], [x, y + 1.15 * BK, z]), src[1] ? this.wallDmgAt(src[1], [x, y + 1.15 * BK, z]) : 0);
      const sc = Math.min(36, ex) + this.wallView(src, eyes, x, z) * 20 + (sg === s0 ? 0 : 5) + r * 2 + Math.random() * 8;
      if (sc < bs) { bs = sc; best = [x, z]; }
    }
    return best;
  }
  // the cover search for this line, begun while the reaction is still pending (the bot moves on it only when that is over)
  wallPrep(E) {
    const p = this.p, px = p.pos.x, pz = p.pos.z, c = [], w = this.wm.hw && this.wm.hw[0];
    for (let dz = -Math.round(7 * MK); dz <= 7 * MK; dz++) for (let dx = -Math.round(7 * MK); dx <= 7 * MK; dx++) {
      const x = Math.floor(px) + dx + 0.5, z = Math.floor(pz) + dz + 0.5, d = Math.hypot(x - px, z - pz);
      if (d <= 7 * MK && d > 0.9 && walkable(x, z)) c.push([d + Math.random() * 1.2, x, z]);
    }
    c.sort((a, b) => a[0] - b[0]);
    E.tgt = null; E.see = E.solid = false;
    E.S = { c, i: 0, ok: [], alt: null, as: Infinity, eyes: this.wallEyes(), paths: 0, w: w && typeof w[0] === 'number' ? [w[0], heightAt(w[0], w[1]) + 1.5 * BK, w[1]] : null };
  }
  // a slice of it (about 50 rays a tick): up to 3 places within 7 m that the line does not get through to, reached out of view; the best one is the nearest that still sees the old watch point
  wallSearch(E) {
    const S = E.S, p = this.p, src = this.wallSrc(E), core = src.slice(0, 3), rest = src.slice(3), B = { n: 50 }, px = p.pos.x, pz = p.pos.z;
    for (; S.i < S.c.length && B.n > 0 && S.ok.length < 3; S.i++) {
      const [c, x, z] = S.c[S.i];
      if (S.ok.length && c > S.ok[0].c + 3) { S.i = S.c.length; break; }
      const y = this.wallCell(x, z);
      if (y === null) continue;
      let cr = false, ex = this.wallExposed(core, x, y, z, false, 8, B), off = false;
      if (ex > 8) {
        if (this.wallExposed(core, x, y, z, true, 8, B) <= 8) { cr = true; ex = 0; }
        else if (c < 5 && ex < 40 && Math.abs((x - E.pt[0]) * E.back[1] - (z - E.pt[2]) * E.back[0]) > 1.2) off = true;   // (no cover, but out of the line at least)
        else continue;
      }
      let P = null;
      if (!lineWalkable(px, pz, x, z)) {
        if (off || S.paths++ >= 12) continue;
        B.n -= 20;
        if (!(P = findPath(px, pz, x, z, p.pos.y))) continue;
        let len = 0, lx = px, lz = pz;
        for (const w of P) { len += Math.hypot(w[0] - lx, w[1] - lz); lx = w[0]; lz = w[1]; }
        if (len > 10 * MK) continue;
      }
      const [we, wv] = this.wallWay(src, S.eyes, px, pz, P || [[x, z]], B), see = !!S.w && !wallBlocked([x, y + (cr ? 1.15 : 1.6), z], S.w);
      const sc = c + we * 0.7 - (see ? 3 : 0) + (cr ? 1 : 0) + (off ? 0 : Math.min(36, this.wallExposed(rest, x, y, z, cr, 30, B)) * 0.08);   // (the unlikelier spots on the line only count against it)
      if (!off && !wv) S.ok.push({ c, sc, t: [x, z, cr], see });
      else { const a = sc + wv * 3 + (off ? 4 + ex * 0.2 : 0); if (wv < 9 && a < S.as) { S.as = a; S.alt = { t: [x, z, cr], see, off, wv }; } }   // (second choice: through a bit of view, or just off the line)
    }
    if (S.i < S.c.length && S.ok.length < 3) return;
    S.ok.sort((a, b) => a.sc - b.sc);
    const T = S.ok[0] || S.alt;
    E.S = null; E.solid = !!T && !T.off; E.tgt = T ? T.t : null; E.see = !!(T && T.see);
    bump(S.ok.length ? 'wb2.cover' : !T ? 'wb2.noCover' : T.wv ? 'wb2.viewWay' : 'wb2.offLine');
  }
  // the reaction is due: what to do about this line
  wallPlan(E) {
    const p = this.p, t = this.sim.time, src = this.wallSrc(E), [bx, bz] = E.back, hy = E.pt[1] - p.pos.y, T = E.tgt;
    bump('wb2.evade'); bump('wb2.evadeSecs', t - E.sig);
    this.wallBan(p.pos.x, p.pos.z); this.wallBan(E.pt[0], E.pt[2]);
    E.wp = null; E.low = false; E.quick = !p.planting && !p.defusing && (E.going || this.urgent());
    E.phase = 'go'; E.until = t + 4.5;
    if (!p.crouch && hy > 0.9 && this.wallExposed(src, p.pos.x, p.pos.y, p.pos.z, true, 8) <= 8) {   // the lower half of this cover stops them: down behind it
      E.low = true; E.S = null; E.tgt = [p.pos.x, p.pos.z, true]; E.arr = t; E.phase = 'stay'; E.until = t + rnd(0.8, 1.5); bump('wb2.crouchCover'); return;
    }
    if (E.quick) { E.S = null; E.tgt = null; }
    const dT = T ? dist2(T[0], T[1], p.pos.x, p.pos.z) : 0;
    if (!E.quick && T && lineWalkable(p.pos.x, p.pos.z, T[0], T[1]) && Math.abs((T[0] - p.pos.x) * -bz + (T[1] - p.pos.z) * bx) / dT > 0.7) bump('wb2.straight');   // (the cover lies across the line: straight there)
    else { E.wp = this.wallDodge(E, src, this.wallEyes()); bump(E.wp ? 'wb2.dodge' : 'wb2.noDodge'); }
    if (!p.crouch && hy > 1.45 && Math.random() < (E.wp || T ? 0.25 : 1)) { E.low = true; E.duck = t + rnd(0.4, 0.8); bump('wb2.duck'); }   // (a head-high line: under it first)
  }
  // true while it owns the bot this tick
  wallEvadeAct(dt) {
    const E = this.wev, p = this.p, sim = this.sim, t = sim.time;
    if (!this.wallOn() || this.throwing || this.fleeBlast() || t - E.t0 > 12) return this.wallEnd('off');
    if (E.phase === 'react') {
      if (!E.prep && !E.light) { E.prep = true; this.wallPrep(E); }
      if (E.S) this.wallSearch(E);
      if (t < E.at) return false;   // (a human's delay: what it was doing goes on)
      if ((p.planting || p.defusing) && this.wallStick(E)) return this.wallEnd('stick');
      this.wallPlan(E);
    }
    else if (E.S) this.wallSearch(E);
    const W = WEAPONS[sim.curWeaponId(p)], quiet = this.saving && t - this.lastDamaged > 1;
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    if (E.phase === 'go') {
      const duck = E.low && t < E.duck;
      if (E.wp) {
        const dx = E.wp[0] - p.pos.x, dz = E.wp[1] - p.pos.z, d = Math.hypot(dx, dz);
        const on = E.tgt && !duck && d < 1.4 && ((E.tgt[0] - p.pos.x) * dx + (E.tgt[1] - p.pos.z) * dz) / (d * dist2(E.tgt[0], E.tgt[1], p.pos.x, p.pos.z) || 1) > 0.4;   // (the way to the cover leads on from here: no corner)
        if (d < 0.35 || on || t - E.at > 1.6) E.wp = null;
        else this.wish = { x: dx / d, z: dz / d, speed: moveSpeed(W, duck), jump: false };
      }
      if (!E.wp && !duck) {
        const d = E.tgt ? dist2(p.pos.x, p.pos.z, E.tgt[0], E.tgt[1]) : 0;
        if (E.tgt && d > 0.3 && t < E.until) {
          this.navigate([E.tgt[0], E.tgt[1]], W);
          if (d < 0.9 * MOVE && this.wish.speed > 0) this.wish.speed = this.arriveSpeed(E.tgt, d, 0.25);
        } else if (!E.S) { E.phase = 'stay'; E.arr = t; E.until = t + (E.quick ? 0.15 : rnd(0.4, 1)); }
      }
      if (quiet && this.wish.speed > 0) this.wish.speed = Math.min(this.wish.speed, moveSpeed(W, false) * PHYS.walkMul);
      p.crouch = this.crouchHold = duck || !!(E.tgt && E.tgt[2] && !E.wp && dist2(p.pos.x, p.pos.z, E.tgt[0], E.tgt[1]) < 0.9);
      this.movedAt = t;
    } else {
      p.crouch = this.crouchHold = !!(E.tgt && E.tgt[2]);
      if (t > E.until && t - this.wm.last > 0.35) return this.wallEnd('done');
    }
    if (this.alert && t < this.alertUntil) this.lookAt(this.alert, dt, 6);
    else this.lookAt({ x: E.pt[0] + E.back[0] * 8, y: p.pos.y + 1.5 * BK, z: E.pt[2] + E.back[1] * 8 }, dt, 6);
    return true;
  }
  // over: the hold that was shot at goes on from the new place for a while (wallGoal)
  wallEnd(why) {
    const E = this.wev, p = this.p, t = this.sim.time, M = this.wm;
    this.wev = null; this.crouchHold = false;
    bump('wb2.end.' + why);
    M.cd = t + (why === 'stick' ? 1.5 : 0.4);
    if (why === 'done' && M.hk && !E.quick && t - M.ht < 12) this.wallG = { g: M.hk, pt: E.tgt && dist2(E.tgt[0], E.tgt[1], p.pos.x, p.pos.z) < 1 ? [E.tgt[0], E.tgt[1]] : [p.pos.x, p.pos.z], crouch: !!(E.tgt && E.tgt[2]), until: t + (E.see ? rnd(14, 24) : rnd(6, 10)) };
    return false;
  }
  // planting / defusing under wall fire: go through with it when it is nearly done, when the clock allows no second try, when nobody is left to shoot, or on the third time; else step out (and come back)
  wallStick(E) {
    const p = this.p, sim = this.sim, t = sim.time, b = sim.bomb, M = this.wm, pl = !!p.planting;
    const need = pl ? sim.cfg.plantTime : p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime;
    const left = this.objLeft(), clock = (pl ? sim.phaseEnd : b ? b.explodeAt : t) - t, safe = E.kind === 'hit' ? (p.hp > 70 ? 1.2 : 0.8) : 2;
    const stick = left < safe || clock < need + (pl ? 8 : 3) || M.outs >= 2 || !this.team.aliveEnemies();
    bump((pl ? 'wb2.plant' : 'wb2.defuse') + (stick ? 'Stay' : 'Out'));
    if (!stick) { M.outs++; if (pl && (this.plantBad || (this.plantBad = new Set())).size < 3 && this.plantSpot) { this.plantBad.add(this.plantSpot[0] + ',' + this.plantSpot[1]); this.plantSpot = null; } }
    return stick;
  }
  // execute(): the hold goal while it is moved out of a line (null = as it is)
  wallGoal(o) {
    const M = this.wm, t = this.sim.time, G = this.wallG;
    if ((o.tol || 0.9) > 5) return null;
    M.hk = o.goal; M.hw = o.watch || null; M.ht = t;
    if (G && (t > G.until || dist2(G.g[0], G.g[1], o.goal[0], o.goal[1]) > 2)) this.wallG = null;   // (2 m: a nudged goal is still the same hold)
    if (!this.wallG && BOT_TUNING.wallSafeHold && !o.hide && !this.sa) this.wallG = this.wallSafe(o);
    return this.wallG;
  }
  // ---- wallSafeHold: the hold spot itself. How much of what stands around a point e (within 4.5 m, behind a wall from here) shoots through the cover of a body at (x, z): the share of those cells with a worthwhile
  // round; a cell that looks at us counts 0.6 of one
  wallCells(pts, x, y, z) {
    let out = []; const me = [x, y + 1.1 * BK, z];
    for (const e of pts) for (const r of [1.5, 3, 4.5]) for (let i = 0; i < 6; i++) {
      const a = (i + r) / 6 * Math.PI * 2, cx = Math.floor(e[0] + Math.cos(a) * r) + 0.5, cz = Math.floor(e[1] + Math.sin(a) * r) + 0.5;
      if (!walkable(cx, cz) || dist2(cx, cz, x, z) < 3 || out.some(c => c[0] === cx && c[2] === cz)) continue;
      const c = [cx, heightAt(cx, cz) + 1.6 * BK, cz];
      if (wallBlocked(c, me)) out.push(c);
    }
    if (out.length > 12) { const k = out.length / 12; out = Array.from({ length: 12 }, (_, i) => out[Math.floor(i * k)]); }   // (12 will do: ~3 rays each per place asked)
    return out;
  }
  wallThin(cells, x, y, z, crouch, lim = 1) {   // (lim: given up above this share)
    let n = 0;
    for (const c of cells) {
      if (n > lim * cells.length) return 1;
      const d = this.wallDmgAt(c, [x, y + (crouch ? 0.75 * CK : 1.15 * BK), z]);
      n += d === 99 ? 0.6 : d >= 10 ? 1 : 0;
    }
    return cells.length ? n / cells.length : 0;
  }
  // the free cell 1-2.8 m beside the hold goal with the same main view and clearly thicker cover against those cells, or null
  wallBeside(g, w, cells, thin, crouch, avoid) {
    const gh = heightAt(g[0], g[1]), W = w ? [w[0], heightAt(w[0], w[1]) + 1.5 * BK, w[1]] : null, eh = crouch ? 1.15 * CK : 1.6 * BK, need = W && !wallBlocked([g[0], gh + eh, g[1]], W);
    let best = null, bs = Math.min(thin - 0.25, thin * 0.6);
    for (const r of [1.2, 2.3]) for (let i = 0; i < 8; i++) {
      const a = (i + r) / 8 * Math.PI * 2, x = g[0] + Math.cos(a) * r, z = g[1] + Math.sin(a) * r, y = heightAt(x, z);
      if (!walkable(x, z) || Math.abs(y - gh) > 0.5 || !lineWalkable(g[0], g[1], x, z)) continue;
      if (need && wallBlocked([x, y + eh, z], W)) continue;
      if (avoid && !wallBlocked(avoid, [x, y + 1.2 * BK, z])) continue;
      const sc = this.wallThin(cells, x, y, z, crouch, bs) + r * 0.03;
      if (sc < bs) { bs = sc; best = [x, z]; }
    }
    return best;
  }
  wallSafe(o) {
    const k = o.goal[0] + ',' + o.goal[1], p = this.p, t = this.sim.time, M = this.wm, w = M.hw && typeof M.hw[0]?.[0] === 'number' ? M.hw : null;
    if (t < M.safeAt || !this.holding || (this.enemy && this.visible) || this.pf || this.urgent() || this.saving || p.reloadEnd) return null;
    M.safeAt = t + rnd(0.4, 0.6);
    if (!o.precise && w) {   // the spot as such, against the sides of the angles it watches: worked out once per spot (the map does not change), a fixed shift or none
      const key = k + '|' + w[0] + (o.crouch ? 'c' : '');
      let S = WALL_SPOTS.get(key);
      if (S === undefined) {
        const gh = heightAt(o.goal[0], o.goal[1]), cells = this.wallCells(w.slice(0, 2), o.goal[0], gh, o.goal[1]), thin = this.wallThin(cells, o.goal[0], gh, o.goal[1], !!o.crouch);
        if (WALL_SPOTS.size > 5000) WALL_SPOTS.clear();
        WALL_SPOTS.set(key, S = cells.length >= 4 && thin >= 0.4 ? this.wallBeside(o.goal, w[0], cells, thin, !!o.crouch, null) : null);
        bump('wb2.safe.spots'); if (S) bump('wb2.safe.spotsThin');
      }
      if (S && M.safeK !== k) { M.safeK = k; if (this.wallCell(S[0], S[1]) !== null) { bump('wb2.safe.pick'); return { g: o.goal, pt: S, crouch: !!o.crouch, until: t + rnd(20, 35) }; } }
    }
    // known here: a kill from this spot, or seen by an enemy that got away; with cover it can shoot through from where it went, on to the place beside it
    const kill = p.killsRound > M.kills, seen = t - this.lastSeen < 4 && t - this.lastSeen > 0.7 && this.lastSeenPos;
    if ((!kill && !seen) || t < M.safeCd) return null;
    M.kills = p.killsRound; M.safeCd = t + 2.5;
    const e = this.lastSeenPos;
    if (!e || t - this.lastSeen > 6) return null;
    const cells = this.wallCells([[e.x, e.z]], p.pos.x, p.pos.y, p.pos.z), thin = this.wallThin(cells, p.pos.x, p.pos.y, p.pos.z, p.crouch);
    if (cells.length < 4 || thin < 0.35) { bump('wb2.safe.solid'); return null; }
    const pt = this.wallBeside(o.goal, w && w[0], cells, thin, !!o.crouch, [e.x, e.y + 0.2, e.z]);
    if (!pt || this.wallCell(pt[0], pt[1]) === null) { bump('wb2.safe.none'); return null; }
    bump('wb2.safe.move'); bump(kill ? 'wb2.safe.kill' : 'wb2.safe.seen');
    M.safeCd = t + 12; this.wallBan(p.pos.x, p.pos.z);
    return { g: o.goal, pt, crouch: !!o.crouch, until: t + rnd(9, 16) };
  }
  // Smoke probe: now and then pre-fire a lane / entry behind a smoke with no intel on it (a check), 3-5 rounds,
  // counter-strafed; at most once per probeCd per bot and once per angle per 25 s; only with a 3+ s old smoke that stays
  // 4+ s. With intel the existing smoke spray (predFire) is the answer.
  probeCheck() {
    const p = this.p, sim = this.sim, t = sim.time, sk = this.sk;
    if (sk.probe <= 0 || !BOT_TUNING.smokeProbe || !sim.smokes.length || t < this.nextProbe || this.pf) return false;
    this.nextProbe = t + 0.5;
    if (sim.phase !== 'live' || this.visible || t - this.lastSeen < 2 || p.planting || p.defusing || this.throwing || this.saving || this.sret || this.urgent() || this.fleeBlast() || p.reloadEnd) return false;
    const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id];
    if (!this.pfGun(W, ws) || ws.mag < 10) return false;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    let tg = null, key = null, checks = 0;
    for (const sm of sim.smokes) {
      if (t - sm.born < 3 || sm.until - t < 4 || Math.abs(sm.y - p.pos.y) > 4) continue;
      const dsm = dist2(sm.x, sm.z, eye[0], eye[2]);
      if (dsm < 4 || dsm > 30 * MK) continue;
      for (const a of PROBE_PTS[p.team]) {
        if (checks >= 4) break;
        if (dist2(a[0], a[1], sm.x, sm.z) > NADE.smokeRadius + 6 * MK) continue;
        const da = dist2(a[0], a[1], eye[0], eye[2]);
        if (da < dsm - 1 || da > 32 * MK) continue;   // the angle is at / behind the cloud
        const k = 'p' + Math.round(a[0] / 2) + ',' + Math.round(a[1] / 2), last = this.preAt.get(k);
        if (last !== undefined && t - last < 25) continue;
        if (Math.abs(wrapAngle(anglesFromDir(a[0] - eye[0], 0, a[1] - eye[2])[0] - p.yaw)) > 1.0) continue;   // (the lane it faces)
        const g = [a[0], heightAt(a[0], a[1]) + 1.2 * BK, a[1]];
        checks++;
        if (!sim.smokeBlocks(eye, g) || wallBlocked(eye, g)) continue;
        if (this.team.suspects().some(s => dist2(s.x, s.z, a[0], a[1]) < 6 * MK)) continue;
        tg = g; key = k; break;
      }
      if (tg || checks >= 4) break;
    }
    if (!tg) return false;
    this.preAt.set(key, t);
    const cd = sk.probeCd;
    if (Math.random() >= sk.probe || !this.lineClear(eye, tg, 1.4)) { this.nextProbe = t + rnd(cd[0], cd[1]) * 0.5; return false; }
    const n = Math.min(Math.round(rnd(3, 5)), ws.mag - 5);
    if (n < 3) return false;
    this.pfStart('probe', 0, tg, 0.5, n, W); this.pf.key = key;
    this.nextProbe = t + rnd(cd[0], cd[1]);
    bump('probe.start');
    return true;
  }

  // a teammate died close by: look where the killer is and go for the trade
  mateDied(v, a) {
    const p = this.p, t = this.sim.time;
    const tf = BOT_TUNING.tradeFast && this.sk.tac >= 1;
    if (v === p || dist2(p.pos.x, p.pos.z, v.pos.x, v.pos.z) > (tf ? 38 * MK : 30 * MK)) return;
    if (tf && dist2(p.pos.x, p.pos.z, v.pos.x, v.pos.z) > 30 * MK) bump('tradeFast.far');
    if (!this.visible) {
      this.alert = { x: a.pos.x, y: a.pos.y + 1.4 * BK, z: a.pos.z };
      this.alertUntil = t + 3; this.nextScan = 0;
    }
    // (round1_fix, tradeLimit; T, before the plant: the trade swing is for the two nearest mates, only when the killer is close to the victim (an AWP / a long-range pick is no trade),
    // and not when the fall cell lies behind the way this T was going (the whole group turned back to a tunnel mouth, 8-12 s lost, while the carrier walked on alone); a pistol Mid
    // player and a rusher keep their plan)
    if (BOT_TUNING.tradeLimit && this.sk.tac >= 1 && p.team === 'T' && this.team && !this.sim.bomb) {
      const dv = dist2(p.pos.x, p.pos.z, v.pos.x, v.pos.z), role = this.team.roles.get(p.id);
      if (dist2(a.pos.x, a.pos.z, v.pos.x, v.pos.z) > 25 * MK || (role && (role.pm || role.rush === true))) { bump('trade.limit.far'); return; }
      const via = role && role.route && role.route[0];
      if (via && dist2(v.pos.x, v.pos.z, via[0], via[1]) > dist2(p.pos.x, p.pos.z, via[0], via[1]) + 5 * MK) { bump('trade.limit.behind'); return; }
      let nearer = 0;
      for (const q of this.team.members()) if (q !== p && q !== v && dist2(q.pos.x, q.pos.z, v.pos.x, v.pos.z) < dv) nearer++;
      if (nearer >= (tf ? 3 : 2)) { bump('trade.limit.crowd'); return; }
    }
    this.trade = { at: [v.pos.x, v.pos.z], y: v.pos.y, look: [a.pos.x, a.pos.z], id: a.id, until: t + rnd(4, 6) };
  }

  hear(shooter) {
    const p = this.p;
    if (Math.hypot(shooter.pos.x - p.pos.x, shooter.pos.z - p.pos.z) > 45 * MK) return;
    if (this.team) this.team.report('shot', shooter.pos.x, shooter.pos.z, shooter.id, 0.6, 0, 0, shooter.pos.y);
    if (this.visible) return;
    this.alert = { x: shooter.pos.x, y: shooter.pos.y + 1.4 * BK, z: shooter.pos.z };
    this.alertUntil = this.sim.time + 2.5;
  }
  damaged(a, dir, kind) {
    if (!this.sim.foe(this.p, a)) return;   // friendly fire: no threat to turn to (and no intel); in a Deathmatch anyone is a threat
    this.smokeDmg(a, dir, kind);   // (Normal / Hard: shot through a smoke -> smokeRetreatAct)
    if (kind === 'wb' && dir && this.wallOn()) this.wallSignal('hit', dir, null, a);   // (shot through a wall -> wallEvadeAct)
    const far = nadeOnly(kind) && adv(this.sk);
    if (this.team) { if (!far) { this.team.report('hit', a.pos.x, a.pos.z, a.id, 1, a.vel.x, a.vel.z, a.pos.y); this.team.mateEngaged(this.p, a); } if (this.p.team === 'CT' && this.p.hp > 0) this.team.supportEvent(this.p, a, 'att', kind); }
    this.lastDamaged = this.sim.time; this.dmgBy = a.id;
    if (BOT_TUNING.weaponSwitch && this.sk.wsw) {   // (weaponSwitch counters: hit with the item still in hand, or the gun still deploying after a switch back)
      const p = this.p, t = this.sim.time, off = this.fsItem || (t - this.fsOffT < 1.2 ? 'deploy' : null);
      bump('wsw.dmgEv'); if (off) bump('wsw.caught.' + off + '.' + (p.slot === 3 ? 'knife' : p.slot === 4 ? 'nade' : 'gun'));
      if (!this.fsFirst) { this.fsFirst = true; bump('wsw.firstDmg'); if (off) bump('wsw.firstDmg.' + off); }
    }
    { const r = this.team && this.p.team === 'CT' && this.team.roles.get(this.p.id);   // a blocker under fire falls back and calls
      if (r && r.block && !r.block.done) { if (r.block.long) r.block.hits++; else { r.block.done = true; this.team.call('A', 2.2, 1); } } }   // (a Long holder fights on: TeamBrain.longEval reads the pressure)
    if (!far) { this.alert = { x: a.pos.x, y: a.pos.y + 1.4 * BK, z: a.pos.z }; this.alertUntil = this.sim.time + 2; }
    this.nextScan = 0;
  }
  hearAt(pt, range) {
    if (Math.hypot(pt.x - this.p.pos.x, pt.z - this.p.pos.z) > range) return;
    if (this.team && !(pt.team && this.p.team === 'CT' && this.team.tac() >= 1 && BOT_TUNING.supportRotate)) this.team.report('nade', pt.x, pt.z, 0, 0.5);
    if (this.visible) return;
    this.alert = { x: pt.x, y: pt.y + 0.5, z: pt.z };
    this.alertUntil = this.sim.time + 1.5;
  }
  blind() { return this.p.flashUntil - this.sim.time > 0.5; }

  // -------------------------------------------------------------- main
  think(dt) {
    const p = this.p, sim = this.sim, was = p.crouch, wish = this.thinkFrame(dt);
    // a crouch held for a spot does not travel with the bot: once another move has carried it 1.5 m off, it stands up
    if (!this.crouchHold) this.crouchFrom = null;
    else if (!this.crouchFrom) this.crouchFrom = [p.pos.x, p.pos.z];
    else if (dist2(p.pos.x, p.pos.z, this.crouchFrom[0], this.crouchFrom[1]) > 1.5) { this.crouchHold = false; this.crouchFrom = null; p.crouch = false; }
    // Brake before the door even when combat movement, a flash peek, or
    // momentum would carry the bot past a blocked navigation waypoint.
    if (DUST2 && p.team === 'CT' && this.sk.tac >= 1 && sim.phase === 'live' && !sim.bomb && !this.saving &&
        p.pos.x >= SIZE / 2 + (45 - 48) * MK && p.pos.x <= SIZE / 2 + (48.5 - 48) * MK && p.pos.z >= SIZE / 2 + (37.7 - 48) * MK && p.pos.z < SIZE / 2 + (39.2 - 48) * MK &&
        (wish.z > 0.1 || p.vel.z > 0.3) && !this.midReason()) {
      return { x: 0, z: -1, speed: 2.6 * MOVE, jump: false };
    }
    if (HOPS.length && was && !p.crouch && p.onGround && blockedAt(p.pos.x, p.pos.z, p.pos.y, 0.035, PHYS.radius - 0.01)) p.crouch = true;   // (no room to stand up)
    if (this.hop) return this.hopStep(wish, dt);
    return GATES.length ? this.gateStep(wish, dt) : wish;
  }

  // The hole behind a sheet that breaks (map-nav.js GATES): shoot the sheet on the way there, then through it crouched
  gateStep(wish, dt) {
    const p = this.p, G = GATES.find(g => Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 3.2 && Math.abs(p.pos.y - g.y) < 1);
    if (!G) return wish;
    const wp = this.path?.[this.pi], through = wp?.[2] === 'tight' && wp[3] === G.part, d = Math.hypot(p.pos.x - G.x, p.pos.z - G.z), ux = (G.b[0] - G.a[0]) / 1.9, uz = (G.b[1] - G.a[1]) / 1.9;
    const off = Math.abs((p.pos.x - G.x) * ux + (p.pos.z - G.z) * uz), side = Math.abs((p.pos.x - G.x) * uz - (p.pos.z - G.z) * ux);
    if (off < 0.97 && side < 0.8 && isBroken(G.part)) p.crouch = true;   // (in the hole, or at its edge)
    if (!through || isBroken(G.part) || this.enemy && this.visible || this.throwing || this.planting) return wish;
    if (!this.shootOpen(G.part, G.aims, d + 1.5, dt)) return wish;
    this.progPos = null; this.hazWait = this.sim.time;
    return d < 1.05 ? { x: 0, z: 0, speed: 0, jump: false } : wish;
  }

  // ---- hops (map-nav.js HOPS): a ladder, a jump over a sill, a drop through a low hole, a crawl under a low ceiling. navigate() starts one at its waypoint (this.hop, phase 'go'); hopMove gives the wish
  // each tick; from 'over' on (on the ladder, in the air) nothing else steers. A failure shuts all hops for this bot for a while.
  hopMove(W) {
    const p = this.p, t = this.sim.time, R = this.hop, H = HOPS[R.k], ws = moveSpeed(W, false), [dx, dz] = H.dir;
    const to = (x, z, v, jump = false) => { const a = x - p.pos.x, b = z - p.pos.z, d = Math.hypot(a, b) || 1; return { x: a / d, z: b / d, speed: v, jump }; };
    const along = (p.pos.x - H.from[0]) * dx + (p.pos.z - H.from[1]) * dz, aside = (p.pos.x - H.from[0]) * dz - (p.pos.z - H.from[1]) * dx, ladder = H.kind === 'ladder';
    this.progPos = null; this.hazWait = t; R.at = t;
    if (R.phase === 'go') {
      const d = Math.hypot(p.pos.x - H.from[0], p.pos.z - H.from[1]);
      if ((d < 0.18 && (H.kind !== 'crawl' || Math.abs(p.pos.y - H.from[2]) < 0.4)) || (ladder && Math.abs(aside) < 0.18 && along > 0 && along < 0.6)) { if (!H.part || isBroken(H.part)) { R.phase = 'run'; R.t0 = t; } else R.shoot = t; }
      return d < 0.12 && R.shoot === t ? { x: 0, z: 0, speed: 0, jump: false } : to(H.from[0], H.from[1], Math.min(ws, d < 1 ? 1.2 + d * 2 : ws));
    }
    if (R.phase === 'run') {
      const ahead = 1.5, x = H.from[0] + dx * (along + ahead), z = H.from[1] + dz * (along + ahead);
      if (H.kind === 'crawl') return to(x, z, ws);
      if (ladder || H.kind === 'drop') { if (!p.onGround) { R.phase = 'over'; R.t0 = t; } return to(x, z, ws); }
      if (along >= H.run && p.onGround) { R.phase = 'over'; R.t0 = t; return to(x, z, ws, true); }
      return to(x, z, ws);
    }
    if (ladder && p.pos.y < H.top - 0.06) return { x: dx, z: dz, speed: ws, jump: false };
    return to(H.to[0], H.to[1], ws);
  }
  hopStep(wish, dt) {
    const p = this.p, t = this.sim.time, R = this.hop, H = HOPS[R.k];
    const end = (ok) => { bump('hop.' + H.kind + (ok ? '.ok' : '.fail')); this.hop = null; this.path = null; this.pathGoal = null; this.repathAt = 0; if (!ok) this.hopBan = t + 20; };
    if (R.phase === 'over' && R.t0 === t) return wish;   // (the take-off itself)
    if (R.phase !== 'over') {
      if (R.at !== t) { this.hop = null; return wish; }   // (something else moves him now)
      const crawl = H.kind === 'crawl' && R.phase === 'run', far = crawl ? Math.hypot(H.to[0] - H.from[0], H.to[1] - H.from[1]) : 0;   // (crawl: a low passage, crouched from end to end)
      if (crawl) { p.crouch = true; if ((p.pos.x - H.from[0]) * H.dir[0] + (p.pos.z - H.from[1]) * H.dir[1] > far - 0.2) { end(true); return wish; } }
      if (t - R.t0 > 4 + (H.part ? 5 : 0) + far) { end(false); return wish; }
      if (R.shoot === t) this.shootOpen(H.part, H.aims, 4, dt);
      if (H.kind === 'drop' && R.phase === 'run') p.crouch = true;
      return wish;
    }
    const W = WEAPONS[this.sim.curWeaponId(p)];
    if (p.onGround && t - R.t0 > 0.15) {
      if (Math.abs(p.pos.y - H.to[2]) < 0.4 && Math.hypot(p.pos.x - H.to[0], p.pos.z - H.to[1]) < 1.3) { end(true); return wish; }
      if (t - R.t0 > 0.5 && Math.abs(p.pos.y - H.from[2]) < 0.3 && (p.pos.x - H.to[0]) * H.dir[0] + (p.pos.z - H.to[1]) * H.dir[1] < -1.5) { end(false); return wish; }
    }
    if (t - R.t0 > 5) { end(false); return wish; }
    const w = this.hopMove(W);
    p.crouch = H.kind !== 'ladder' && !p.onGround;
    return w;
  }
  // aim and fire at what blocks the way (a breakable of the map): true while there is something to hit
  shootOpen(part, aims, reach, dt) {
    const p = this.p, eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], f = dirFromAngles(p.yaw, p.pitch);
    const aim = aims.find(a => { const v = [a[0] - eye[0], a[1] - eye[1], a[2] - eye[2]], n = Math.hypot(...v); return raycast(eye[0], eye[1], eye[2], v[0] / n, v[1] / n, v[2] / n, n + 0.3)?.part === part; });
    if (!aim) return false;
    this.lookAt({ x: aim[0], y: aim[1], z: aim[2] }, dt, 9);
    if ((p.slot !== 3 || reach < 1.7) && raycast(eye[0], eye[1], eye[2], f[0], f[1], f[2], reach)?.part === part) { p.ctl.fire = true; if (this.sim.time >= p.nextFire) p.ctl.fs++; }
    return true;
  }

  thinkFrame(dt) {
    const p = this.p, sim = this.sim, t = sim.time, c = p.ctl;
    c.fire = false; c.alt = false; c.use = false;
    if (this.throwing && this.throwing.crouch !== undefined) p.crouch = this.throwing.crouch;   // (a throw keeps the stance it was planned in)
    else if (!(this.enemy && this.visible) && !this.crouchHold) p.crouch = false;
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    this.team = teamBrain(sim, p.team);
    this.team.tick();
    if (sim.phase === 'freeze') {
      this.p.ctl.scoped = false;
      if (!this.bought && t > sim.phaseEnd - sim.cfg.freezeTime + 1 + Math.random()) {
        // a teammate is buying us a rifle: let them go first (until shortly before the round starts)
        const plan = this.team.buyPlan();
        let wait = false;
        if (plan.recv.has(p.id) && !p.inv[1] && t < sim.phaseEnd - 3) {
          for (const [d, r] of plan.gifts) if (r === p.id) { const q = sim.players.get(d); wait = !!(q && q.brain && !q.brain.bought && q.alive); }
          // the gift is on the floor but not picked up yet (pickups run after think): wait a tick
          if (sim.drops.some(d => d.forId === p.id)) wait = true;
        }
        if (!wait) { this.bought = true; if (sim.dm()) this.dmBuy(); else this.buy(); this.gearGun = p.inv[1]; }
      }
      if (this.bought && BOT_TUNING.dropRefund) this.refundCheck();
      if (this.bought) this.regearCheck();
      this.kitRefund();
      this.pickWeapon();
      return this.wish;
    }
    if (sim.dm() && !this.bought && sim.canBuy(p)) { this.bought = true; this.dmBuy(); this.pickWeapon(); }   // (Deathmatch: buy after every spawn)
    if (BOT_TUNING.idleT && p.team === 'T' && !sim.dm()) this.idleWatch();
    if (BOT_TUNING.awpShift && this.sk.tac >= 1) this.awpWatch();
    if (BOT_TUNING.dropRefund && sim.phase === 'live' && t < sim.liveStart + sim.cfg.buyTime + 0.5) this.refundCheck();
    if (sim.phase === 'live' && t < sim.liveStart + sim.cfg.buyTime) this.regearCheck();
    if (sim.phase === 'live' && t < sim.liveStart + sim.cfg.buyTime) this.kitRefund();
    if (BOT_TUNING.econ && this.sk.tac >= 1 && sim.phase === 'live' && t < sim.liveStart + sim.cfg.buyTime && t >= (this.nextLateGift || 0)) this.lateGift();
    if (this.saveKind === 'pre' && this.saveDec && this.saveDec.key.split(':')[0] !== this.team.members(false).length + 'v' + this.team.aliveEnemies()) { this.saving = false; this.saveKind = null; this.saveDec = null; this.sh = null; }   // a kill changed the numbers: re-decide
    if (t - this.trailT > 0.8) {
      // breadcrumbs: recent positions are the safest way back out of a fight
      this.trailT = t;
      const l = this.trail[this.trail.length - 1];
      if (!l || dist2(l[0], l[1], p.pos.x, p.pos.z) > 1.5) { this.trail.push([p.pos.x, p.pos.z]); if (this.trail.length > 12) this.trail.shift(); }
    }
    if (t >= this.nextScan) { this.nextScan = t + 0.1 + Math.random() * 0.06; this.scan(); }
    if (this.enemy && (!this.enemy.alive || t - this.lastSeen > 3)) this.enemy = null;
    // nearly done defusing: finish it no matter what
    const b = sim.bomb;
    if (b && !b.done && b.defuser === p.id && b.defuseEnd - t < 1.3) { c.use = true; return this.wish; }
    if (BOT_TUNING.rtDefuse && b && !b.done && b.defuser === p.id && this.rtStick(b)) { c.use = true; return this.wish; }
    // standing in fire: get out before anything else
    const fire = this.hurtFire(p.pos.x, p.pos.y, p.pos.z);
    if (fire && !(this.throwing && this.throwing.primed)) {
      // planting / defusing with HP to spare: the bomb matters more than the burn; an approved
      // crossing (urgent, HP to spare) is carried through instead of turning back at the first flame
      const left = this.objLeft() || (t < this.fireCrossUntil ? 1 : 0);
      if (!(left > 0 && p.hp > 25 + FIRE_DPS * left)) {
        const ex = this.fireEscape(fire);
        const dx = ex[0] - p.pos.x, dz = ex[1] - p.pos.z, d = Math.hypot(dx, dz) || 1;
        this.wish = { x: dx / d, z: dz / d, speed: moveSpeed(WEAPONS[sim.curWeaponId(p)], false), jump: false };
        this.throwing = null; this.pfEnd();
        return this.wish;
      }
    }
    if (this.hazardReact(dt)) { this.pfEnd(); return this.wish; }
    if (this.planting && p.c4) {
      if (this.plantOn()) { this.pfEnd(); this.throwing = null; return this.wish; }   // (finishing the plant: buttons held in plantOn)
      if (this.enemy && this.visible) this.planting = false;   // breaking the plant off to fight: with the gun, not the C4 in hand
    }
    if (this.blind()) {
      this.visible = false; c.scoped = false; this.pfEnd();
      if (this.throwing && this.throwing.primed) { this.updateThrow(dt); return this.wish; }
      // flashed on the way out of the blast with little time in hand: keep running
      const BS = this.blastState();
      if (BS && BS.retreat && BS.slack < 3) { const S = this.escPlan(BS.b, BS.rs); if (S) { this.navigate(S, WEAPONS[sim.curWeaponId(p)]); return this.wish; } }
      if (this.wev && this.wallEvadeAct(dt)) return this.wish;
      if (BOT_TUNING.flashPlay) { this.blindAct(dt); return this.wish; }
      // flashed: can't see, back off a little and wait it out
      const f = dirFromAngles(p.yaw, 0);
      this.wish = { x: -f[0], z: -f[2], speed: 2 * MOVE, jump: false };
      return this.wish;
    }
    this.blindPlan = null;
    if (this.throwing) { this.pfEnd(); this.updateThrow(dt); return this.wish; }
    if (this.fAway && this.flashAwayAct(dt)) { this.pfEnd(); return this.wish; }
    this.pickWeapon();
    if (this.c4Pending() && !(this.enemy && this.visible) && this.c4PassAct(dt)) { this.pfEnd(); return this.wish; }   // (batch B awpGiveC4)
    if (!(this.enemy && this.visible) && !this.pf && !this.wev) this.considerNade();
    if (this.throwing) { this.pfEnd(); this.updateThrow(dt); return this.wish; }
    if (this.popPeek && this.popPeekAct(dt)) { this.pfEnd(); return this.wish; }
    this.lookNow = null;
    if (this.disc && !this.fleeBlast() && this.discAct(dt)) { this.pfEnd(); return this.wish; }
    if (this.enemy && this.visible && !this.crossing() && !this.fleeBlast() && !this.hiding()) {
      if (this.wev) this.wallEnd('fight');
      if (this.sret) { this.sret = null; this.crouchHold = false; bump('smoke.fightEnd'); }   // (a real target: the smoke retreat is over)
      if (this.sfr) { bump('smokeFire.ct.contact'); bump('smokeFire.ct.contact.' + this.sfr.phase); sfLog(sim, 'ct.contact', { id: p.id, phase: this.sfr.phase }); this.sfr = null; }   // (a real target: the smoke reaction is over - an enemy came out of / past the cloud while it was held)
      // a real target ends a blind burst; a pre-fire at the angle this enemy appeared on counts as the reaction (no wait)
      if (this.pf) {
        const F = this.pf, e = this.enemy, atAngle = F.kind === 'pre' && t < F.until && dist2(e.pos.x, e.pos.z, F.x, F.z) < 5;
        if (atAngle) this.seenAt = Math.min(this.seenAt, t - this.reactT);
        this.pfEnd(atAngle);
      }
      if (BOT_TUNING.awpDuck && this.sk.tac >= 1 && this.awpDuckAct(dt)) return this.wish;
      this.combat(dt);
      if (BOT_TUNING.lootSafe && this.sk.tac >= 1) this.lootDive();
    } else {
      this.holdScope(c);
      // swapped to the pistol in a fight: back to the primary (and reload it) once things calm down
      if (this.pistolSwap && t - this.lastSeen > 1.5 && t - this.pistolSwap > 1.5) { this.pistolSwap = 0; this.pickWeapon(); }   // (a smoke spray keeps re-asking)
      if (this.duck && this.awpDuckAct(dt)) { this.pfEnd(); return this.wish; }   // (awpDuck: hidden from the enemy now, waiting for the bolt)
      if (this.wev && this.wallEvadeAct(dt)) { this.pfEnd(); return this.wish; }   // shot through a wall: out of the line first
      if (this.sret && this.smokeRetreatAct(dt)) { this.pfEnd(); return this.wish; }   // shot through a smoke: into cover first
      if (this.sfr && this.smokeFireAct(dt)) { this.pfEnd(); return this.wish; }   // a T smoke put out our molotov: hold the cloud, then burst / ask for help (smokeFireCT)
      if (BOT_TUNING.tMemory && p.team === 'T' && this.sk.tac >= 1) this.memLook();
      if (this.offAngle && this.offAngleAct(dt)) { this.pfEnd(); return this.wish; }
      if (this.predFire(dt)) return this.wish;
      const ws = p.inv[p.slot];
      const danger = t - this.lastSeen < 5 || (this.alert && t < this.alertUntil);
      // reloading with an enemy close: get out of sight instead of walking on with an empty gun
      if (p.reloadEnd && danger && !this.urgent() && !(this.blastState() || {}).retreat && this.backOff()) {
        this.pfEnd();
        if (this.lastSeenPos) this.lookAt(this.lastSeenPos, dt, 6);
      } else {
        this.objective(dt);
        if (this.yieldReq && t < this.yieldReq.until && BOT_TUNING.bodyAvoid && !p.planting && !p.defusing && !this.throwing) {
          if (walkable(p.pos.x + this.yieldReq.x * 0.8, p.pos.z + this.yieldReq.z * 0.8)) this.wish = { x: this.yieldReq.x, z: this.yieldReq.z, speed: 2.5 * MOVE, jump: false };   // (bodyAvoid: a teammate is pushing into us: a step aside)
          else if (BOT_TUNING.goalSpread) this.yieldAway(this.yieldReq);   // (no room to the side - a door gap, a 1-cell corridor: hold somewhere off its way instead)
        }
        const YM = this.yieldMove;   // (the walk to the yieldAway cell: also for holds 'where I stand' - ecoWait / grpWait - that have no fixed spot to move)
        if (YM && (t > YM.until || this.exMode !== 'hold' || p.planting || p.defusing || this.throwing || (this.enemy && this.visible))) this.yieldMove = null;
        else if (YM) { const dx = YM.pt[0] - p.pos.x, dz = YM.pt[1] - p.pos.z, d = Math.hypot(dx, dz); if (d > 0.3) this.wish = { x: dx / d, z: dz / d, speed: Math.min(4 * MOVE, 1 + d * 2), jump: false }; else if (this.wish && this.exMode === 'hold') this.wish = { ...this.wish, speed: 0 }; }
        if (this.ppSpray) this.sprayAt(this.ppSpray, dt);
        this.preFire(dt);
        if (this.pf) { /* the burst owns the aim */ }
        else if (this.enemy) this.lookAt(this.lastSeenPos, dt, 6);
        else if (this.alert && t < this.alertUntil) this.lookAt(this.alert, dt, 6);
        // a hazard just ended ahead: walk it carefully, eyes on the spot, before committing
        if (!this.pf && this.recheck && t < this.recheck.until && !this.urgent()) {
          const z = this.recheck.z;
          this.wish.speed = Math.min(this.wish.speed, 2.2 * MOVE);
          this.lookAt({ x: z.x, y: z.y + 1.5 * BK, z: z.z }, dt, 8);
        }
      }
      if (ws && p.slot <= 2 && !p.reloadEnd && ws.reserve > 0 && t - this.lastSeen > 1.5 && !this.pf && !(BOT_TUNING.defuseLock && p.defusing)) {   // (a defuse holds the reload back: topped up afterwards)
        // top up when it is calm; in a tense spot only when the mag is nearly empty
        const frac = ws.mag / WEAPONS[ws.id].mag;
        if (frac < (danger ? (BOT_TUNING.pistolSpam && WEAPONS[ws.id].dual ? 0.1 : 0.25) : calmReload(ws))) c.rs++;   // (the Dualies' 3.8 s reload waits for a quiet moment)
      }
    }
    return this.wish;
  }

  // ---- batch B: Bot-side helpers ----
  // Forward Mid is a paired move after the opening hold.
  midReason() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (t - sim.liveStart < MID_HOLD_TIME || team.midSmokes().length) return null;
    const role = team.roles.get(p.id);
    const mate = team.members().some(q => {
      if (q === p || q.reloadEnd || q.brain.blind() || !(q.inv[q.slot]?.mag > 0) ||
          Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y, q.pos.z - p.pos.z) > 8 * MK) return false;
      const r = team.roles.get(q.id);
      if (!r || r.rotated || r.fall || r.support || r.flank || (r.area !== 'mid' &&
          !(role?.roam && r.roam?.g === role.roam.g) && !(role?.rush?.area === 'mid' && r.rush?.area === 'mid'))) return false;
      return sim.los([q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z], [p.pos.x, p.pos.y + 1.25 * BK, p.pos.z]);
    });
    if (!mate) return null;
    const reports = [...team.recentEnemies(5)].filter(c => (c.zone?.w.mid || 0) >= 0.6);
    if (reports.length >= 2) return null;
    if (team.members(false).length > team.aliveEnemies()) return 'numbers';
    if (team.ownNades.some(n => t - n.t < 5 && inMidRect(n.x, n.z))) return 'util';
    return reports.length ? 'info' : null;
  }

  midDoorHold() {
    const door = TACTICS.pistolMid.CT;
    const role = this.team.roles.get(this.p.id);
    const secondary = role?.area === 'mid' && !role.anchor && this.team.members().some(q => {
      const r = this.team.roles.get(q.id);
      return q !== this.p && r?.area === 'mid' && r.anchor;
    });
    return secondary ? { goal: door.hold[0], mode: 'hold', watch: door.watch, tol: 0.45 } : this.midGap();
  }
  // The CT sniper in Mid: the early duel at the Mid Doors; after a shot, a hit, news of Ts there, a smoke or 14-22 s he goes back to a spot deep behind the doors (open to the gap only) and waits for
  // somebody to cross it; once it has been quiet for a while he may take the doors again. A rotation of the team ends it (role.area / rotated).
  sniperMid(role) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!BOT_TUNING.sniperPlay || !adv(this.sk) || team.sniperId !== p.id || !sniperOf(p) || role.area !== 'mid' || role.rotated || role.fall || role.roam || role.rush || role.flank || role.block || this.cl
      || team.members(false).length < 2) { this.snM = null; return null; }
    if (this.utilGoal && this.utilGoal.setup) return null;   // (his early smoke first)
    role.job = null;   // (no info jiggle: that is his duel)
    let S = this.snM;
    if (!S || S.round !== sim.roundNum) S = this.snM = { round: sim.roundNum, open: t - sim.liveStart < 18, t0: t, until: t + rnd(14, 22) * TK, spot: null };
    const news = team.pressure('mid', 4).n > 0 || team.midSmokes().length > 0;
    if (S.open && (p.lastShot > S.t0 || this.lastDamaged > S.t0 || news || t > S.until || p.hp < 50)) { S.open = false; S.t0 = t; S.until = t + rnd(12, 20) * TK; S.spot = null; bump('sniper.mid.deep'); }
    else if (!S.open && t > S.until) {
      S.t0 = t; S.spot = null;
      S.open = p.hp >= 50 && !news && t - this.lastSeen > 6 && Math.random() < 0.4;
      S.until = t + (S.open ? rnd(8, 14) : rnd(12, 20)) * TK; if (S.open) bump('sniper.mid.again');
    }
    if (!S.spot) S.spot = pick(S.open ? SN_MID.open : SN_MID.deep);
    return { goal: S.spot, mode: 'hold', watch: SN_MID.watch, tol: 0.35, precise: true, gap: true };
  }
  // The first Mid man. Easy: one of the deep spots in line with the gap. Normal and up (sk.gap = seconds between two looks): waits beside the lane, steps into it for about a second
  // from a changing spot, reports what it sees and goes back; it stays back while Mid is smoked and for a while after contact.
  midGap() {
    const G = TACTICS.midGap, t = this.sim.time, sk = this.sk;
    if (!this.gapS) this.gapS = { deep: pick(G.deep), hide: pick(G.hide), next: 0, look: null, end: 0 };
    const S = this.gapS, hold = (goal) => ({ goal, mode: 'hold', watch: G.watch, tol: 0.35, precise: true, gap: true });
    if (!sk.gap) return hold(S.deep);
    const p = this.p, at = (s) => dist2(p.pos.x, p.pos.z, s[0], s[1]) < 0.7;
    if (S.look) {
      if (!S.end && at(S.look)) { S.end = t + rnd(0.9, 1.6); bump('midGap.look'); }
      const seen = this.lastSeen > S.t0;
      if (seen || t - this.lastDamaged < 0.5 || (S.end && t > S.end) || t - S.t0 > 5) {
        if (seen) bump('midGap.info');
        S.look = null; S.hide = pick(G.hide); S.next = t + rnd(sk.gap[0], sk.gap[1]) * (seen ? 1.6 : 1);
      }
    } else if (at(S.hide)) {
      if (!S.next) S.next = t + rnd(0.5, 1.5);
      if (t > S.next && !p.reloadEnd && p.hp > 25 && !this.team.midSmokes().length) { S.look = pick(G.look.filter(l => l !== S.last)); S.last = S.look; S.t0 = t; S.end = 0; }
    }
    return hold(S.look || S.hide);
  }

  guardMidGoal(o) {
    if (!o || this.p.team !== 'CT' || this.sk.tac < 1 || this.sim.bomb || this.saving) return o;
    if (fwdMid(...o.goal) && !this.midReason()) return this.midDoorHold();
    return o;
  }
  // smokeMidHold: Mid is smoked (ours or the Ts'): a CT that wants to stand in forward Mid (goal there) or whose path is about to run into it holds beside the Mid Doors gap, out of the lane
  // (TACTICS.ctPlan.midCross wait spots), watching the gap, until the smoke is nearly gone. No peeking over it, no running through it into Mid. Not with a planted bomb, not in the pistol-round Mid plan.
  midSmokeGate(o) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!o || !BOT_TUNING.smokeMidHold || this.sk.tac < 1) return o;
    const ms = sim.smokes.length ? team.midSmokes() : null;   // (rotate_fix1: the state is cleared whenever no Mid smoke is up, also when there is no smoke at all)
    if (!ms || !ms.length) { this.msg = null; return o; }
    if (sim.bomb || this.saving || o.mode === 'defuse') return o;
    if (team.pm && !team.pm.done) return o;
    // (rotate_fix1) the state belongs to the smoke(s) and, for the detour, the goal it was made for: a new smoke or a goal moved > 6 m starts over
    const sk = ms.map(s => s.id).join(',');
    if (this.msg && (this.msg.sk !== sk || (this.msg.kind === 'path' && dist2(o.goal[0], o.goal[1], this.msg.g[0], this.msg.g[1]) > 6))) this.msg = null;
    let pathDone = false;
    if (this.msg && this.msg.kind === 'path') {   // (the detour through the CT Tunnel forecourt is decided once per smoke and goal: no flip-flopping between two goals)
      if (this.msg.done || t - this.msg.t0 > 12 || dist2(p.pos.x, p.pos.z, MID_ALT[0], MID_ALT[1]) <= 3.5) { this.msg.done = true; pathDone = true; }
      else return { goal: MID_ALT, mode: 'move', tol: 2.5 };
    }
    const inF = fwdMid(p.pos.x, p.pos.z), gF = fwdMid(o.goal[0], o.goal[1]);
    let into = gF, kind = 'goal';
    if (!into && !inF && !pathDone && this.path && this.pathGoal && this.pathGoal[0] === o.goal[0] && this.pathGoal[1] === o.goal[1]) {
      for (let k = this.pi; k < Math.min(this.path.length, this.pi + 7); k++) { const w = this.path[k]; if (w && fwdMid(w[0], w[1])) { into = true; kind = 'path'; break; } }
    }
    if (!into) return o;
    if (inF && gF) kind = 'inMid';
    if (kind === 'path') {   // (a rotation whose nav path runs up Mid and over Catwalk: the way round through the CT Tunnel forecourt instead of through the smoke)
      if (dist2(p.pos.x, p.pos.z, MID_ALT[0], MID_ALT[1]) <= 3.5) return o;
      this.msg = { t0: t, kind, done: false, sk, g: [o.goal[0], o.goal[1]] }; bump('smokeMid.hold.path'); bump('smokeMid.alt');
      return { goal: MID_ALT, mode: 'move', tol: 2.5 };
    }
    const C = TACTICS.ctPlan.midCross, spots = C.wait[p.pos.x > SIZE / 2 + (43.5 - 48) * MK ? 'E' : 'W'];
    let sp = spots[0], sd = Infinity;
    for (const q of spots) { const d = dist2(p.pos.x, p.pos.z, q[0], q[1]); if (d < sd) { sd = d; sp = q; } }
    if (!this.msg || this.msg.kind === 'path') { this.msg = { t0: t, kind, sk }; bump('smokeMid.hold.' + kind); const r = team.roles.get(p.id); bump('smokeMid.holdBy.' + (r ? (r.rush ? 'rush' : r.roam ? 'roam' : r.flank ? 'flank' : r.rotated || r.support ? 'rot' : r.job && r.job.kind !== 'hold' ? 'job' : 'other') : '?')); }
    return { goal: sp, mode: 'hold', watch: C.watch, tol: 0.4 };
  }
  laneAvoid() {
    if (!BOT_TUNING.midLane || this.p.team !== 'T' || !adv(this.sk) || this.sim.bomb || this.sim.dm()) return undefined;
    const w = this.team.laneSniper(), L = lane(), ban = w || this.team.doorHot() || this.sim.time < (this.doorBan || 0);
    return !ban ? L.open : this.team.laneShut() ? L.shut : w === 'known' ? L.known : L.weak;
  }
  // midLane: no running into the lane after a dead mate / to a fight while the sniper has it
  laneBan(o) {
    const p = this.p;
    if (!o || p.team !== 'T' || !BOT_TUNING.midLane || this.sim.bomb || !adv(this.sk) || this.urgent() || dist2(o.goal[0], o.goal[1], p.pos.x, p.pos.z) < 4) return o;
    const [x, z] = o.goal, team = this.team, door = p.pos.z > 59 && z < 60 && z > 34 && x > 60 && x < 92 && heightAt(x, z) < 3;   // (out through the doors)
    if (door ? !team.doorHot() : team.laneSniper() !== 'known' || team.laneShut(2)) return o;
    if (!door && !inLane(x, z)) {   // (or beyond it)
      const L = dist2(x, z, p.pos.x, p.pos.z), m = Math.ceil(L * 2);
      let n = 0;
      for (let i = 1; i <= m; i++) if (inLane(p.pos.x + (x - p.pos.x) * i / m, p.pos.z + (z - p.pos.z) * i / m)) n++;
      if (n * L / m < 1.5) return o;
    }
    bump('midLane.ban');
    return null;
  }
  // the route's points and posts in the lane move to its hidden edge
  laneVia(v) { return v && BOT_TUNING.midLane && adv(this.sk) && inLane(v[0], v[1]) ? laneOut(v[0], v[1]) || v : v; }
  // laneGate (see BOT_TUNING.midLane). team.lg = the gate open now; this.lgo = this bot is let through until then
  laneGate(next) {
    if (!BOT_TUNING.midLane || !adv(this.sk)) return next();
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const own = this.utilGoal && this.utilGoal.setup && this.utilGoal.setup.lg ? this.utilGoal : null;
    if (own) this.utilGoal = null;
    const o = next();
    if (own && !this.utilGoal && !this.throwing) this.utilGoal = own;
    const G0 = team.lg && team.lg.live === sim.liveStart ? team.lg : null, mine = G0 && !G0.go && G0.ids.has(p.id);
    const out = () => { if (mine) { G0.ids.delete(p.id); if (G0.job && G0.job.id === p.id && !G0.job.done) G0.job.done = 'left'; } if (own && this.utilGoal === own) this.utilGoal = null; return o; };
    const why = o && team.laneSniper(), role = team.roles.get(p.id);
    // B through Mid with him behind the doors (or a mate just shot there): the tunnels instead
    if (o && !sim.bomb && role && role.route.length && p.pos.z > 59 && (why || team.doorHot())) {
      const M = TACTICS.routes.B.find(r => r.name === 'mid').via, l = role.route[role.route.length - 1], e = M[M.length - 1];
      if (l[0] === e[0] && l[1] === e[1]) {
        role.route = TACTICS.routes.B.find(r => r.name === 'tunnels').via.slice(); role.lane = null; bump('midLane.reroute');
        const h = team.hit && team.hit.live === sim.liveStart && !team.hit.go && team.hit.ids.get(p.id); if (h && h.l === 'mid') { team.hit.ids.delete(p.id); team.hit.n--; }
        return out();
      }
    }
    if (!why || this.urgent() || this.noWait || sim.phaseEnd - t < 32 || (role && (role.awpT || role.pm))) return out();
    if (this.enemy && this.visible) return out();
    if (team.dg && !team.dg.go && team.dg.live === sim.liveStart && team.dg.jobs.some(J => J.id === p.id && !J.done)) return out();   // (busy with the grenade for the doors)
    const here = inLane(p.pos.x, p.pos.z);
    if (this.lgo && this.lgs && !here && !team.laneShut(1)) this.lgo = 0;   // (let through behind a smoke that is gone)
    if (this.lgo && t < this.lgo) return out();
    const pass = (w) => { this.lgo = t + 8; this.lgs = w === 'smoke'; bump('midLane.pass.' + w); return out(); };
    if (team.laneShut()) return mine || here ? pass('smoke') : out();
    if ((this.lgN || 0) >= 3 && this.lgL === sim.liveStart) return out();
    if (!mine) {
      if (here) { if (why !== 'known') return out(); }   // (caught in it: out first)
      else {
        // does the way lead into it within the next metres, and for more than a step?
        if (!this.path || !this.pathGoal || this.pathGoal[0] !== o.goal[0] || this.pathGoal[1] !== o.goal[1]) return out();
        let x = p.pos.x, z = p.pos.z, len = 0, n = 0;
        for (let k = this.pi; k < this.path.length && len < 14; k++) {
          const w = this.path[k], L = Math.hypot(w[0] - x, w[1] - z), m = Math.max(1, Math.ceil(L / 0.5));
          for (let i = 1; i <= m && len < 14; i++) { len += L / m; if (inLane(x + (w[0] - x) * i / m, z + (w[1] - z) * i / m)) { n += L / m; } else if (!n && len > 4) len = 99; }
          x = w[0]; z = w[1];
        }
        if (n < 2) return out();
      }
    }
    let G = G0;
    if (!G || (G.go ? t > G.go + 1.5 : t > G.by + 11)) {
      G = team.lg = { live: sim.liveStart, t0: t, go: 0, ids: new Set(), job: null, spot: new Map() };
      if (team.doorSmoked([70.5, 0, 60])) G.air = true;
      else G.job = team.laneThrower(p, 0);
      if (G.job) G.ids.add(G.job.id);
      G.by = t + (G.job || G.air ? 8 : why === 'known' ? 5 : 2.5);
      bump('midLane.open.' + why + (G.job ? '.smoke' : G.air ? '.air' : '.dry'));
    }
    if (!G.go && G.job && !G.again && G.job.done && G.job.done !== 'thrown') {   // (he could not: somebody else, once)
      G.again = true;
      const N = team.laneThrower(p, G.job.id);
      if (N) { G.job = N; G.ids.add(N.id); G.by = t + 8; } else G.by = Math.min(G.by, t + 3);
    }
    const J = G.job;
    if (!G.go) {
      if (!G.spot.has(p.id)) { G.spot.set(p.id, null); G.ids.add(p.id); if (this.lgL !== sim.liveStart) { this.lgL = sim.liveStart; this.lgN = 0; } this.lgN++; }
      if (J && !J.done) { const q = sim.players.get(J.id); if (!q || !q.alive || J.tries >= 3 || t > J.until || !(q.nades.smokegrenade > 0)) { J.done = 'lost'; bump('midLane.lost'); } }
      const up = J && J.done === 'thrown' ? J.at + J.l.air + 0.6 : 0, n = [...G.ids].filter(id => { const q = sim.players.get(id); return q && q.alive; }).length;
      if (J && !J.done) { /* the smoke first */ }
      else if (up ? t >= up : G.air ? t >= G.by : n >= 3 ? t > G.t0 + 1.2 : t >= G.by + (n < 2 && why === 'known' && team.members(false).length > 1 && sim.phaseEnd - t > 45 ? 6 : 0)) {   // (alone he waits longer for somebody)
        G.go = t; bump('midLane.go.' + (up ? 'smoke' : n >= 2 ? 'group' : 'alone')); }
    }
    if (G.go) return pass(J && J.done === 'thrown' ? 'smoke' : 'dry');
    if (J && J.id === p.id && !J.done) {
      if (!this.utilGoal || this.utilGoal.setup !== J) this.setupGo(J);
      const g = this.setupGoal(); if (g) return g;
    }
    this.idleWhy = 'grpWait'; this.idleWhyAt = t;
    if (here) G.spot.set(p.id, laneOut(p.pos.x, p.pos.z));
    const c = G.spot.get(p.id);   // (all the way to the spot, not just over the edge)
    if (here && !c) return pass('nocover');
    return c ? { goal: c, mode: 'hold', watch: [[70.5, 62]], tol: 0.5, run: true } : { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[70.5, 66]], tol: 50 };
  }
  // doorGate (see BOT_TUNING). team.dg = the gate now open: its grenades (jobs), when it lets go; this.dgo = this bot is through it for now
  doorGate(next) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, S = SETUPS.T['mid:doors'];
    const own = this.utilGoal && this.utilGoal.setup && this.utilGoal.setup.dg ? this.utilGoal : null;
    if (own) this.utilGoal = null;   // (where would it go without the gate's own throw?)
    const o = next();
    if (own && !this.utilGoal && !this.throwing) this.utilGoal = own;
    if (!o || !BOT_TUNING.doorGate || !S || !adv(this.sk) || sim.phase !== 'live') return o;
    const pre = p.pos.z > 59 && p.pos.z < 74 && p.pos.x > 66 && p.pos.x < 73 && p.pos.y < 2;   // (lower Mid, in front of the doors)
    const hot = team.doorHot();
    if (team.dg && team.dg.go && team.dg.go < team.doorDeath() && team.dg.why !== 'util' && team.dg.why !== 'late') team.dg = null;   // (that gate cost a man: a new one)
    if (this.dgo && t < this.dgo && pre && hot && this.dgw !== 'util' && this.dgw !== 'smoked' && this.dgw !== 'late') this.dgo = 0;   // (let through, but the one in front was shot: stop)
    if (this.dgo && t < this.dgo) return !pre && p.pos.z > 47 && p.pos.z <= 59 && p.pos.x > 66 && p.pos.x < 73 && !o.look && o.mode !== 'plant' ? { ...o, look: DOOR_LOOK, quiet: this.dgq || o.quiet } : o;
    const G0 = team.dg && team.dg.live === sim.liveStart ? team.dg : null, mine = G0 && !G0.go && G0.ids.has(p.id);
    const out = () => { if (mine) { G0.ids.delete(p.id); for (const J of G0.jobs) if (J.id === p.id && !J.done) J.done = 'left'; if (this.utilGoal && this.utilGoal.setup && this.utilGoal.setup.dg) this.utilGoal = null; } return o; };
    if (o.goal[1] > 57.5 || !pre || this.urgent() || this.noWait || sim.phaseEnd - t < 28 && !sim.bomb) return out();
    if (!mine) {   // about to go through? (the path it is on, 9 m ahead)
      if (!this.path || !this.pathGoal || this.pathGoal[0] !== o.goal[0] || this.pathGoal[1] !== o.goal[1]) return o;
      let x = p.pos.x, z = p.pos.z, len = 0, thr = false;
      for (let k = this.pi; k < this.path.length && len < 9 && !thr; k++) { const w = this.path[k], f = w[1] < 59 && z > 59 ? (z - 59) / (z - w[1]) : 0, X = x + (w[0] - x) * f; thr = f > 0 && X > 66 && X < 74 && len + Math.hypot(X - x, z - 59) < 9; len += Math.hypot(w[0] - x, w[1] - z); x = w[0]; z = w[1]; }
      if (!thr) return o;
    }
    const live = team.members(), over = (q) => q.pos.z < 55 && q.pos.z > 34 && q.pos.x > 52 && q.pos.x < 92 && q.pos.y < 3;
    const smoked = sim.smokes.some(s => s.x > 72.5 && s.x < 84 && s.z > 40 && s.z < 56 && t - s.born > 0.6 && s.until - t > 4);
    const pass = (why, quiet) => { this.dgo = t + 9; this.dgq = !!quiet; this.dgw = why; bump('doorGate.pass.' + why); return out(); };
    let G = G0;
    if (!G || (G.go ? t > G.go + 6 : t > G.by + 5)) {
      if (smoked) return pass('smoked');
      if (!hot && live.some(q => q !== p && over(q) && q.brain && !q.brain.visible && t - q.brain.lastSeen > 3)) return pass('mate');   // (a mate is out there and it is quiet)
      const near = live.filter(q => q === p || (q.brain && !q.brain.visible && !q.brain.throwing && q.pos.y < 2 && q.pos.x > 64 && q.pos.x < 74 && q.pos.z > 59.5 && q.pos.z < 82));
      G = team.dg = { live: sim.liveStart, t0: t, go: 0, ids: new Set(), jobs: [], why: '' };
      for (const k of ['smoke', 'flash']) {
        let best = null, bs = 0;
        const id = k === 'smoke' ? 'smokegrenade' : 'flashbang';
        for (const q of near) for (const l of S.list) {
          if (l.k !== k || !(q.nades[id] > 0)) continue;
          const d = dist2(q.pos.x, q.pos.z, l.from[0], l.from[1]);
          if (d > 12 || Math.abs(q.pos.y - heightAt(l.from[0], l.from[1])) > 1.2 || G.jobs.some(J => J.id !== q.id && dist2(J.l.from[0], J.l.from[1], l.from[0], l.from[1]) < 0.9)) continue;
          const v = l.s * (0.7 + 0.6 * Math.random()) * (1 - d / 16) * (q === p ? 1.3 : 1) * (q.c4 ? 0.8 : 1);
          if (v > bs) { bs = v; best = { q, l }; }
        }
        if (best) G.jobs.push({ id: best.q.id, id2: id, l: best.l, tries: 0, done: null, at: 0, until: t + 7, dg: true, key: 'doors', why: 'T doors ' + k });
      }
      G.by = t + (G.jobs.length ? 8.5 : sim.bomb ? 1.5 : hot ? 7 : near.length > 1 ? 2.5 : 3.5);
      bump('doorGate.open.' + (G.jobs.map(J => J.l.k).join('+') || 'dry'));
    }
    if (!G.go) {
      G.ids.add(p.id);
      const [J0, J1] = [G.jobs.find(J => J.l.k === 'smoke'), G.jobs.find(J => J.l.k === 'flash')];
      for (const J of G.jobs) { const q = sim.players.get(J.id); if (!J.done && (!q || !q.alive || J.tries >= 3 || t > J.until || !(q.nades[J.id2] > 0))) J.done = 'lost'; }
      const land = J0 && J0.done === 'thrown' ? J0.at + J0.l.air + 0.3 : 0;   // the smoke stands
      if (J1 && !J1.done) J1.hot = J0 ? (J0.done === 'thrown' ? t > land - 2.2 : !!J0.done) : true;
      const fl = J1 && J1.done === 'thrown' ? J1.at + WEAPONS.flashbang.fuse - 0.2 : 0;
      if (this.enemy && this.visible || t - this.lastDamaged < 0.6) { G.go = t; G.why = 'fight'; }
      else if (G.jobs.length ? G.jobs.every(J => J.done) && t >= land && t >= fl : t >= G.by) { G.go = t; G.why = G.jobs.some(J => J.done === 'thrown') ? 'util' : 'dry'; }
      else if (t >= Math.max(G.by, Math.min(land, G.by + 4))) { G.go = t; G.why = 'late'; }   // (a smoke already in the air is waited for)
      if (G.go) bump('doorGate.go.' + G.why);
    }
    if (G.go && G.why === 'dry' && hot && !sim.bomb && !(this.doorBan > t - 30)) {   // (no smoke, and he shoots whoever comes out: another way)
      this.doorBan = t + 25; this.path = null; this.pathGoal = null; bump('doorGate.turn'); return out();
    }
    if (G.go) return pass(G.why, G.why === 'dry' && !sim.bomb);
    const J = G.jobs.find(j => j.id === p.id && !j.done && (j.l.k !== 'flash' || j.hot || !G.jobs.some(x => x.id === p.id && !x.done && x !== j)));
    if (J && (J.l.k !== 'flash' || J.hot)) {
      if (!this.utilGoal || this.utilGoal.setup !== J) this.setupGo(J);
      const g = this.setupGoal(); if (g) return g;
    }
    this.idleWhy = 'grpWait'; this.idleWhyAt = t;
    const st = S.stage.filter(q => !inLane(q[0], q[1])), at = J ? J.l.from : (st.length ? st : S.stage)[[...G.ids].indexOf(p.id) % (st.length || S.stage.length)];
    return { goal: at, mode: 'hold', watch: [[70.5, 57]], tol: 0.6 };
  }
  // awpGiveC4: a T AWPer carrying the C4 in the first seconds of the round, with a rifler (a non-sniper with a primary, not a lurker / baiter) within 16 m: it faces the mate, switches to the C4 and
  // drops it (G); the drop is reserved for that mate (giftReserve, 6 s) and the mate fetches it (c4PassGoal). 8 s box; if it fails the AWPer keeps the bomb (and then never leads: awpNoLead).
  c4Pending() { return BOT_TUNING.awpGiveC4 && !this.c4pDone && this.sk.tac >= 1 && (this.c4p || (this.p.c4 && sniperOf(this.p))); }
  c4PassAct(dt) {
    const p = this.p, sim = this.sim, t = sim.time, c = p.ctl, team = this.team, el = t - sim.liveStart;
    if (sim.phase !== 'live' || sim.bomb || !sniperOf(p) || el > 8) { if (!this.c4p && p.c4 && !this.c4pDone) bump('awpGive.noMate'); if (this.c4p) { this.c4p = null; } if (el > 8 || sim.bomb) this.c4pDone = true; return false; }
    let S = this.c4p;
    if (!S) {
      if (t < this.c4pNext) return false;
      this.c4pNext = t + 0.4;
      let best = null, bs = -Infinity;
      for (const q of sim.players.values()) {
        if (!q.alive || q.team !== 'T' || q === p || !q.brain || q.c4 || !q.inv[1] || sniperOf(q) || dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) > 16 * MK) continue;
        const rr = team.roles.get(q.id);
        if (!rr) { bump('awpGive.rej.noRole'); continue; }
        const LX = team.plan && team.plan.longExec;
        if (rr.lurk || rr.bait || rr.pm || rr.awpT || (rr.def && (rr.def.key === 'long' || rr.def.key === 'mid')) || (LX && LX.entry === q.id)) { bump('awpGive.rej.role'); continue; }
        const sc = gunValue(q.inv[1]) - 0.1 * dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) + (q.hp >= 100 ? 0.2 : 0);
        if (sc > bs) { bs = sc; best = q; }
      }
      if (!best) return false;
      this.c4p = S = { to: best.id, t0: t, dropped: 0 };
      bump('awpGive.start');
    }
    const q = sim.players.get(S.to);
    if (!q || !q.alive || t - S.t0 > 6) { bump('awpGive.fail'); this.c4p = null; this.c4pDone = true; return false; }
    if (S.dropped) {   // the bomb is on the floor: reserve it for the mate
      if (q.c4) { bump('awpGive.ok'); bump('awpGive.okSecs', t - S.t0); this.c4p = null; this.c4pDone = true; return false; }   // (the mate stood next to the drop: it has the bomb already)
      const d = sim.drops.find(x => x.kind === 'c4' && x.noPick === p.id && t - S.dropped < 1.5);
      if (d) { d.forId = q.id; d.forUntil = t + 6; team.c4Pass = { from: p.id, to: q.id, until: t + 12, t0: t }; bump('awpGive.dropped'); this.c4p = null; this.c4pDone = true; return false; }
      if (t - S.dropped > 0.6) { bump('awpGive.fail'); this.c4p = null; this.c4pDone = true; return false; }
      return true;
    }
    c.slot = 5; this.wish = { x: 0, z: 0, speed: 0, jump: false };
    this.lookAt({ x: q.pos.x, y: q.pos.y + 1.0 * BK, z: q.pos.z }, dt, 14, 10);
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z;
    const err = Math.abs(wrapAngle(anglesFromDir(dx, 0, dz)[0] - p.yaw));
    if (p.slot === 5 && err < 0.25 && t - S.t0 > 0.3 && t - sim.liveStart > 0.2) { p.passTo = q.id; c.ds++; S.dropped = t; }   // (sim.dropItem reserves the drop for p.passTo)
    return true;
  }
  c4PassGoal() {
    const P = this.team.c4Pass, p = this.p, sim = this.sim, t = sim.time;
    if (!P || P.to !== p.id) return null;
    if (p.c4) { this.team.c4Pass = null; bump('awpGive.ok'); bump('awpGive.okSecs', t - P.t0); return null; }
    const d = sim.drops.find(x => x.kind === 'c4');
    if (!d || t > P.until) { if (this.team.c4Pass === P) { this.team.c4Pass = null; bump('awpGive.lost'); } return null; }
    return { goal: [d.x, d.z], gy: d.y, mode: 'move', tol: 0.4 };
  }
  // awpHoldT (once per AWPer and round, planned lazily at the first objective once the C4 is not in its hands): the T AWPer holds a lane for 30-48 s (Mid 45-70 %, Short, or - against A - an attack
  // position on Long) before it joins; ends on time, with fewer than 3 Ts, a plant (the post-plant logic takes over), or when it gets the C4.
  planAwpT(role) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    role.awpT = null;
    const LX = team.plan && team.plan.longExec;
    if (role.longDone || (LX && LX.ids.has(p.id)) || (BOT_TUNING.sniperPlay && team.sniperId && team.sniperId !== p.id)) return;   // (in the Long take: stays with it; a second sniper follows the group)
    if (!BOT_TUNING.awpHoldT || this.sk.tac < 1 || sim.bomb || !sniperOf(p) || role.lurk || role.pm || role.rush || role.bait) return;   // (role.eco, the group move against a poor team: he still takes his own lane)
    const kind = team.roundKind(), P = team.plan;
    if (kind === 'pistol' || !P || team.members().length < 3 || t - sim.liveStart > 20) return;
    const x = Math.random(), A = P.cur === 'A';
    const k = BOT_TUNING.sniperPlay ? ((A && x < 0.8) || team.laneSniper() ? 'long' : 'mid') : x < (A ? 0.5 : 0.65) ? 'mid' : x < 0.95 ? 'ctside' : 'short';   // (the wide lanes: Mid and Long)
    role.awpT = { kind: k, spot: pick(T_AWP[k]), until: t + (k === 'ctside' || k === 'long' ? rnd(38, 48) : rnd(30, 42)), arrived: 0 };
    role.route = []; role.eco = false;
    bump('awpHoldT.assign.' + k);
  }
  awpTGoal(role) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, A = role.awpT;
    const end = (why) => { role.awpT = null; role.route = []; bump('awpHoldT.end.' + why); return null; };
    if (sim.bomb) return end('plant');
    if (p.c4) return end('c4');
    if (t > A.until) return end('time');
    if (A.kind === 'mid' && !A.arrived && team.laneSniper() === 'known' && !inLane(p.pos.x, p.pos.z)) return end('lane');   // (he is waiting for him: no walk into his scope)
    if (team.members(false).length < 3) return end('few');
    if (sim.phaseEnd - t < 40) return end('late');
    if (!A.arrived && dist2(p.pos.x, p.pos.z, A.spot.pos[0], A.spot.pos[1]) < 1.5) { A.arrived = t; bump('awpHoldT.arrive'); }
    const d4 = sim.drops.find(x => x.kind === 'c4');
    if (d4 && !(d4.forId && d4.forId !== p.id && t < d4.forUntil) && this.nearestTo(d4)) return end('bomb');   // (the loose bomb is his to fetch)
    if (A.kind === 'long' && !A.arrived) { const w = this.awpTrail(A.spot.pos); if (w) return w; }   // (Long: behind the mates who go through the doors first)
    return { goal: A.spot.pos, mode: 'hold', watch: A.spot.watch, tol: 0.8 };
  }
  // awpNoLead: a T AWPer in a group move never goes first: when no rifler (non-sniper, not a lurker) within 26 m is at least 2 m closer to the next goal, it waits (<= 3.5 s per goal) for one to pass
  awpTrail(goal) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const own = BOT_TUNING.sniper && team.sniperId === p.id, back = own ? 6 : 2;   // (the team's sniper stays further behind, also on the round he saves: he trades, or takes the gun that drops)
    if (!BOT_TUNING.awpNoLead || this.sk.tac < 1 || !(sniperOf(p) || (own && this.sniperEco)) || sim.bomb || t - sim.liveStart > 70 || this.noWait || this.urgent()) return null;
    const dMe = dist2(p.pos.x, p.pos.z, goal[0], goal[1]);
    if (dMe < 4) return null;
    let n = 0, ahead = false;
    for (const q of team.members()) {
      if (q === p || sniperOf(q) || dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) > 26 * MK) continue;
      const rr = team.roles.get(q.id); if (rr && (rr.lurk || rr.awpT)) continue;
      n++; if (dist2(q.pos.x, q.pos.z, goal[0], goal[1]) < dMe - back) { ahead = true; break; }
    }
    if (!n) return null;
    const key = goal[0] + ',' + goal[1];
    if (!this.awpW || this.awpW.key !== key) this.awpW = { key, t0: t, st: ahead ? 'follow' : 'wait' };
    if (ahead) { if (this.awpW.st === 'wait') { this.awpW.st = 'passed'; bump('awpNoLead.passed'); } else if (this.awpW.st === 'follow') { this.awpW.st = 'followed'; bump('awpNoLead.follow'); } return null; }
    if (t - this.awpW.t0 > (own ? 5 : 3.5)) { if (this.awpW.st !== 'late') { this.awpW.st = 'late'; bump('awpNoLead.timeout'); } return null; }
    if (this.awpW.st === 'wait') { this.awpW.st = 'waiting'; bump('awpNoLead.wait'); }
    this.idleWhy = 'grpWait'; this.idleWhyAt = t;
    return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [goal], tol: 50 };
  }

  // ---- idle-at-spawn watchdog (idleT) -------------------------------------------------------------------------------------------------
  // A live T that stays within 6 m of where it stood when the round went live and moves less than 1 m for 4+ s is a stall: counted once per stretch by cause in
  // BOT_STATS.beh (idleT.start.<cause>, idleT.secs.<cause> = seconds beyond the first 4). The cause is the wait the objective recorded (idleWhy: ecoWait, tpWait,
  // tpHold, baitWait, baiter, lurk, pm, grpWait, gate, util, cover), else what the bot is busy with (save, startDelay, trade, ally, swing, throw, blind, hazWait,
  // enemy), else 'none'. Safety net: 'none' for 8+ s, or any wait for 14+ s (every designed wait is shorter), with no enemy known, no bomb down, no save and no
  // late clock, releases the bot (idleRelease): the plan is dropped and it takes the default route.
  idleWatch() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (!p.alive || sim.phase !== 'live' || t < this.idleNext) return;
    this.idleNext = t + 0.25;
    if (!this.homePos) { this.homePos = [p.pos.x, p.pos.z]; this.idleA = [p.pos.x, p.pos.z]; this.idleT0 = t; return; }
    if (dist2(p.pos.x, p.pos.z, this.idleA[0], this.idleA[1]) > 1 || dist2(p.pos.x, p.pos.z, this.homePos[0], this.homePos[1]) > 6 * MK) { this.idleA = [p.pos.x, p.pos.z]; this.idleT0 = t; this.idleOn = false; this.idleCause = null; return; }
    const dur = t - this.idleT0;
    if (dur < 4) return;
    let cause = t - this.idleWhyAt < 0.35 ? this.idleWhy : null;
    if (!cause) {
      if (this.saving) cause = 'save';
      else if (t - sim.liveStart < this.startDelay + 0.3) cause = 'startDelay';
      else if (this.trade && t < this.trade.until) cause = 'trade';
      else if (this.ally && t < this.ally.until + 0.5) cause = 'ally';
      else if (this.swing && t < this.swing.until + 0.5) cause = 'swing';
      else if (this.throwing || this.popPeek) cause = 'throw';
      else if (this.blind()) cause = 'blind';
      else if (t - this.hazWait < 1) cause = 'hazWait';
      else if ((this.enemy && this.visible) || t - this.lastSeen < 5) cause = 'enemy';
      else cause = 'none';
    }
    if (!this.idleOn) { this.idleOn = true; bump('idleT.start'); bump('idleT.start.' + cause); }
    this.idleCause = cause;
    bump('idleT.secs.' + cause, 0.25);
    const team = this.team, role = team && team.roles.get(p.id);
    const exempt = (sim.bomb && !sim.bomb.done) || this.saving || p.planting || p.defusing || sim.phaseEnd - t < 8 || (team && team.recent(5).length > 0) || (t - this.lastSeen < 5)
      || (role && role.lurk && dist2(p.pos.x, p.pos.z, role.lurk[0], role.lurk[1]) < 3 && t - sim.liveStart < 45) || (role && role.def) || ((this.idleWhy === 'defStage' || this.idleWhy === 'sweep') && t - this.idleWhyAt < 1);
    if (!exempt && dur >= (cause === 'none' ? 8 : 14)) this.idleRelease(cause);
  }
  idleRelease(cause) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, role = team.roles.get(p.id);
    bump('idleT.release.' + cause);
    this.noWait = true; this.idleOn = false; this.idleCause = null; this.idleT0 = t; this.idleA = [p.pos.x, p.pos.z];
    this.swing = null; this.trade = null; this.ally = null; this.gate = null; this.utilGoal = null; this.tpHold = false; this.tpWait = false;
    if (this.rj) { this.rj = null; this.rjBan = t + 30; }
    if (team.tp && team.tp.id === p.id && !team.tp.done) team.tp.done = true;
    this.path = null; this.pathGoal = null; this.repathAt = 0; this.stuckN = 0; this.unstick = null; this.noPathN = 0; this.noPathAt = 0;
    if (role) {
      const R = (TACTICS.routes[team.siteT()] || [])[0];
      role.lurk = null; role.bw = null; role.bait = null; role.pm = null; role.eco = false; role.rush = false;
      role.route = R ? R.via.slice() : [];
    }
  }

  // Fully flashed: no freezing. An enemy seen a moment ago: keep the crosshair where it was and (by skill) spray it;
  // holding an angle: keep the crosshair on it; otherwise feel the way back to cover (the breadcrumbs).
  blindAct(dt) {
    const p = this.p, sim = this.sim, t = sim.time, c = p.ctl, sk = this.sk;
    let B = this.blindPlan;
    if (!B) {
      const tgt = this.lastSeenPos && t - this.lastSeen < 2.5 ? this.lastSeenPos : null;
      B = this.blindPlan = { t0: t, tgt, spray: !!tgt && Math.random() < sk.blindFire, hold: !tgt && this.holding ? { yaw: p.yaw, pitch: p.pitch } : null, nextTap: 0 };
      stat(B.spray ? 'fl_blindSpray' : B.tgt ? 'fl_blindAim' : B.hold ? 'fl_blindHold' : 'fl_blindBack');
    }
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    if (B.hold) { this.turnTo(B.hold.yaw, B.hold.pitch, dt, 10, sk.maxTurn); return; }
    if (B.tgt) {
      this.lookAt(B.tgt, dt, sk.turn, sk.maxTurn);
      const ws = p.inv[p.slot], W = WEAPONS[sim.curWeaponId(p)];
      const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
      if (B.spray && W && !W.melee && W.type !== 'grenade' && W.type !== 'sniper' && ws && ws.mag > 0 && !p.reloadEnd && t - B.t0 > 0.15 && this.lineClear(eye, [B.tgt.x, B.tgt.y, B.tgt.z])) {
        if (W.auto) c.fire = (t - B.t0) % 0.7 < 0.35;   // short bursts
        else if (t >= B.nextTap && t >= p.nextFire) { c.fs++; B.nextTap = t + rnd(0.2, 0.35); }
        return;
      }
    }
    if (this.urgent() || !this.backOff()) { const f = dirFromAngles(p.yaw, 0); this.wish = { x: -f[0], z: -f[2], speed: 2 * MOVE, jump: false }; }
    else this.wish.speed = Math.min(this.wish.speed, 2.5 * MOVE);
    if (B.tgt) this.lookAt(B.tgt, dt, sk.turn, sk.maxTurn);   // (backing off with the crosshair still on the spot)
  }
  // Pop-flash peek: after our own flash (or a teammate's we were told about) the bot waits out of sight, then swings
  // at the flashed spot right after the pop, pre-aimed at head height, while the enemies there are still blind.
  popPeekAct(dt) {
    const P = this.popPeek, p = this.p, sim = this.sim, t = sim.time;
    if (t > P.until || p.hp <= 30 || p.planting || p.defusing || this.urgent() || (this.blastState() || {}).retreat || (this.enemy && this.visible) || (P.own === false && t - this.lastDamaged < 0.5)) { this.popPeek = null; return false; }
    if (t < P.at - 1.9) return false;
    const aim = { x: P.x, y: heightAt(P.x, P.z) + 1.6 * BK, z: P.z };
    if (t < P.at + P.lag) {   // until just after the pop: stay behind the corner
      this.wish = { x: 0, z: 0, speed: 0, jump: false };
      this.lookAt(aim, dt, 8);
      return true;
    }
    if (!P.go) { P.go = true; stat('fl_popPeek'); }
    const W = WEAPONS[sim.curWeaponId(p)];
    if (dist2(p.pos.x, p.pos.z, P.from[0], P.from[1]) < 6 * MK && dist2(p.pos.x, p.pos.z, P.x, P.z) > 3) this.navigate([P.x, P.z], W);
    else this.wish = { x: 0, z: 0, speed: 0, jump: false };
    this.movedAt = t;
    this.lookAt(aim, dt, this.sk.flick, this.sk.flick);
    return true;
  }
  // Mid-plant: keep the buttons down (crouched, C4 out, still) instead of letting a flash, a fight or a grenade break it off,
  // when the plant is nearly done (< 1.1 s), we are blind anyway, or the enemy in view is far, not shooting at us and not
  // aiming our way. Otherwise the plant is given up for the fight (think draws the gun).
  plantOn() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (!p.planting || !BOT_TUNING.plantSetup) return false;
    const left = sim.cfg.plantTime - (t - p.planting), e = this.enemy && this.visible ? this.enemy : null;
    let keep = left < 1.1 || this.blind();
    if (!keep && e) {
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1, f = dirFromAngles(e.yaw, 0);
      keep = d > 16 && t - this.lastDamaged > 1.5 && (f[0] * dx + f[2] * dz) / d < 0.8;
    }
    if (!keep) return false;
    const c = p.ctl;
    c.slot = 5; c.fire = p.slot === 5; p.crouch = true; this.crouchHold = true;
    stat('plant_keep');
    return true;
  }
  // saving the gun before the plant: don't start a fight with someone who hasn't found us
  hiding() {
    if (this.smartSave()) return this.smartHiding();   // (saveSmart, Normal / Hard: hidden unless found or sure)
    if (this.saveKind !== 'pre' || !this.saving) return false;
    const p = this.p, e = this.enemy, t = this.sim.time, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
    const f = dirFromAngles(e.yaw, 0), looks = (f[0] * dx + f[2] * dz) / d > 0.85;
    return d > 14 && t - this.lastDamaged > 2 && !looks;
  }
  // bursts into a spot we can't see into (a defuse in a smoke): aim there, fire once lined up, keep rounds in the mag
  sprayAt(pt, dt) {
    const p = this.p, t = this.sim.time, c = p.ctl, ws = p.inv[p.slot], W = WEAPONS[this.sim.curWeaponId(p)];
    if (!W || W.melee || W.type === 'grenade' || !ws || p.reloadEnd) return;
    if (ws.mag < 3) {   // nearly dry: reload, or the pistol when there is nothing to reload
      if (ws.reserve > 0) c.rs++;
      else if (p.slot === 1 && p.inv[2] && p.inv[2].mag > 0) { this.pistolSwap = t; c.slot = 2; }
      if (ws.mag === 0) return;
    }
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    if (!this.lineClear(eye, [pt.x, pt.y, pt.z])) return;
    const [y, pi] = anglesFromDir(pt.x - eye[0], pt.y - eye[1], pt.z - eye[2]);
    this.turnTo(y + p.punchY * DEG * this.sk.comp, pi - p.punchP * DEG * this.sk.comp, dt, this.sk.turn, this.sk.maxTurn);
    if (Math.abs(wrapAngle(y - p.yaw)) > 0.12) return;
    if (W.auto) c.fire = t % 0.8 < 0.45;
    else if (t >= p.nextFire) c.fs++;
    stat('pp_smokeSpray');
  }
  // things that can't wait: planting / defusing / a retake on the clock / post-plant bomb timer
  urgent() {
    const p = this.p, sim = this.sim, b = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    if (p.planting || p.defusing) return true;
    if (b) {
      if (p.team !== 'CT') return this.knowsDefuse(b);
      let lim = p.defuser ? 12 : 17;
      // (round3_fix, defuseMargin: a far CT needs the walk too - defuse time + the path (about 1.3x the straight line at 6.9 m/s) + 3 s)
      if (BOT_TUNING.defuseMargin && this.sk.tac >= 1) lim = Math.max(lim, (p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + dist2(p.pos.x, p.pos.z, b.x, b.z) * 1.3 / (5.5 * MOVE) + 3);
      return b.explodeAt - sim.time < lim;
    }
    return sim.phaseEnd - sim.time < 20;
  }

  // the most recent breadcrumb the threat can't see (or the oldest one) to fall back to
  // offAngle: after a kill from a held angle, step back out of the line from where the victim fell (the trader's swing comes from there) and wait with the
  // aim on that line; the hold resumes after ~2 s. Ends at once on a planted / defused bomb that needs us, low time, or nowhere to step to.
  offAngleAct(dt) {
    const O = this.offAngle, p = this.p, t = this.sim.time;
    if (t > O.until || this.urgent()) { this.offAngle = null; return false; }
    const pt = O.pt || (O.pt = this.retreatPoint());   // (one step back, not a walk down the whole trail)
    if (!pt) { this.offAngle = null; return false; }
    const W = WEAPONS[this.sim.curWeaponId(p)];
    if (dist2(p.pos.x, p.pos.z, pt[0], pt[1]) > 0.6) this.navigate(pt, W);
    else this.wish = { x: 0, z: 0, speed: 0, jump: false };
    this.lookAt({ x: O.x, y: heightAt(O.x, O.z) + 1.5 * BK, z: O.z }, dt, 8);
    return true;
  }
  retreatPoint() {
    const p = this.p, t = this.sim.time;
    if (this.retreat && t < this.retreat.until) return this.retreat.pt;
    const thr = this.lastSeenPos || (this.alert && t < this.alertUntil ? this.alert : null);
    let pt = null, checks = 0;
    if (thr) {
      for (let i = this.trail.length - 1; i >= 0 && checks < 5; i--) {
        const q = this.trail[i];
        if (dist2(q[0], q[1], p.pos.x, p.pos.z) < 2.5) continue;
        checks++;
        if (!this.sim.los([thr.x, thr.y, thr.z], [q[0], heightAt(q[0], q[1]) + 1.5 * BK, q[1]])) { pt = q; break; }
      }
    }
    if (!pt && this.trail.length && dist2(this.trail[0][0], this.trail[0][1], p.pos.x, p.pos.z) > 2.5) pt = this.trail[0];
    this.retreat = { pt, until: t + 0.7 };
    return pt;
  }
  backOff() {
    const pt = this.retreatPoint();
    if (!pt) return false;
    this.navigate(pt, WEAPONS[this.sim.curWeaponId(this.p)]);
    return true;
  }

  // -------------------------------------------------------------- hazards
  // seconds left on a plant / defuse in progress (0 if neither)
  objLeft() {
    const p = this.p, sim = this.sim, t = sim.time, b = sim.bomb;
    return p.defusing && b && !b.done ? Math.max(0, b.defuseEnd - t) : p.planting ? Math.max(0, sim.cfg.plantTime - (t - p.planting)) : 0;
  }
  // flames that would hurt us on this spot (a teammate's fire is harmless without friendly fire)
  hurtFire(x, y, z) {
    const sim = this.sim, p = this.p, k = Math.floor(z) * SIZE + Math.floor(x);
    for (const f of sim.fires) {
      if (Math.abs(y - f.y) >= 1.2 || !f.set.has(k)) continue;
      const o = sim.players.get(f.owner);
      if (o && o !== p && o.team === p.team && !nadeFF(sim)) continue;
      return f;
    }
    return null;
  }
  // no (harmful) flames on or right around this spot
  fireFree(x, z, y) {
    return !this.hurtFire(x, y, z) && !this.hurtFire(x + 0.8, y, z) && !this.hurtFire(x - 0.8, y, z) && !this.hurtFire(x, y, z + 0.8) && !this.hurtFire(x, y, z - 0.8);
  }
  // nearest walkable spot out of the flames (shortest way out), kept for a short while so the bot commits
  fireEscape(fire) {
    const p = this.p, t = this.sim.time;
    if (this.fireExit && t < this.fireExit.until && this.fireFree(this.fireExit.pt[0], this.fireExit.pt[1], p.pos.y)) return this.fireExit.pt;
    let best = null, bd = -1;
    for (let r = 1; r <= 7 && !best; r++) {
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
        if (!walkable(x, z) || Math.abs(standHeight(x, z, p.pos.y) - p.pos.y) > 0.6 || !this.fireFree(x, z, p.pos.y) || !lineWalkable(p.pos.x, p.pos.z, x, z)) continue;
        const d = Math.hypot(x - fire.x, z - fire.z);
        if (d > bd) { bd = d; best = [x, z]; }
      }
    }
    if (!best) best = [p.pos.x + (p.pos.x - fire.x), p.pos.z + (p.pos.z - fire.z)];
    this.fireExit = { pt: best, until: t + 0.6 };
    return best;
  }
  // metres of flames on the next `maxLen` metres of the planned path (0 = clear) and how far away they start
  fireAhead(wp, maxLen) {
    const p = this.p;
    let len = 0, first = Infinity, run = 0, x = p.pos.x, z = p.pos.z, idx = this.pi;
    let nx = wp[0], nz = wp[1];
    while (run < maxLen) {
      const sd = Math.hypot(nx - x, nz - z), steps = Math.max(1, Math.ceil(sd / 0.5));
      for (let i = 1; i <= steps; i++) {
        const sx = x + (nx - x) * i / steps, sz = z + (nz - z) * i / steps;
        if (run + sd * i / steps > maxLen) { run = maxLen; break; }
        if (this.hurtFire(sx, standHeight(sx, sz, p.pos.y), sz)) { len += 0.5; if (first === Infinity) first = run + sd * i / steps; }
      }
      run += sd; x = nx; z = nz;
      const nxt = this.path && this.path[++idx];
      if (!nxt) break;
      nx = nxt[0]; nz = nxt[1];
    }
    return { len, first };
  }
  // is a burn of `len` metres worth it (only with the clock running and HP to spare)
  fireWorth(len) {
    const p = this.p;
    const BS = this.blastState();   // (backing out of the C4 blast with little time to spare counts as urgent)
    return (this.urgent() || !!(BS && BS.retreat && BS.slack < 3)) && p.hp - FIRE_DPS * (len / (4 * MOVE) + 0.3) > 25;
  }
  // sk.rash: chance per fire that the bot runs through the flames instead of waiting at the edge until they are out (the lower levels), with HP to spare and a short way through
  fireRash(len) {
    const p = this.p, dec = this.fireDec || (this.fireDec = new WeakMap());
    if (!this.sk.rash || p.hp - FIRE_DPS * (len / (4 * MOVE) + 0.3) < 15) return false;
    let f = null, bd = Infinity;
    for (const q of this.sim.fires) { const d = dist2(q.x, q.z, p.pos.x, p.pos.z); if (d < bd) { bd = d; f = q; } }
    if (!dec.has(f)) dec.set(f, Math.random() < this.sk.rash);
    return dec.get(f);
  }
  // enemy smoke that the next stretch of the path runs into (null if none / already inside / nearly gone)
  smokeAhead(wp) {
    const p = this.p, sim = this.sim, H = hazards(sim);
    const dx = wp[0] - p.pos.x, dz = wp[1] - p.pos.z, d = Math.hypot(dx, dz) || 1;
    const a = [p.pos.x, p.pos.y + 1.2 * BK, p.pos.z], b = [p.pos.x + dx / d * 6, p.pos.y + 1.2 * BK, p.pos.z + dz / d * 6];
    for (const s of sim.smokes) {
      const tm = H.smokeTeam.get(s.id);
      if (!tm || tm === p.team || s.until - sim.time < 4 || sim.time - s.born < 0.8) continue;
      if (Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < SMOKE.r + 0.3) continue;
      if (smokeSegBlocks(a, b, s)) return s;   // (the shared smoke volume: what players and the sim's sight test use)
    }
    return null;
  }

  // Incoming grenades: work out what is about to hurt / blind us, and run or look away. Returns true when
  // the bot is busy dodging (wish is set).
  hazardReact(dt) {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.dodge && t >= this.dodge.until) this.dodge = null;
    if (this.lookAway && t >= this.lookAway.until) this.lookAway = null;
    if (t >= this.nextHz) { this.nextHz = t + 0.1; this.evalThreats(hazards(sim)); }
    if (this.throwing && this.throwing.primed) return false;   // pin pulled: finish the planned throw
    if (this.dodge) {
      const D = this.dodge, dx = D.pt[0] - p.pos.x, dz = D.pt[1] - p.pos.z, d = Math.hypot(dx, dz);
      this.wish = d > 0.4 ? { x: dx / d, z: dz / d, speed: moveSpeed(WEAPONS[sim.curWeaponId(p)], false), jump: false } : { x: 0, z: 0, speed: 0, jump: false };
      this.throwing = null; p.ctl.scoped = false;   // (a primed throw returned above)
      return true;
    }
    if (this.lookAway && !this.blind()) {
      this.turnTo(this.lookAway.yaw, 0, dt, 14, 12);
      this.wish = { x: 0, z: 0, speed: 0, jump: false };
      this.throwing = null;
      return true;
    }
    return BOT_TUNING.flashPlay && this.flashReact(dt);
  }
  // A flash in the air that would pop in view (the sim blinds by the angle between the view and the pop: in front full,
  // to the side 45 %, behind (dot < -0.3) 12 %). With a fight on (an enemy in view, fresh contact, an alert, the angle
  // being held, our own / a teammate's flash to peek after) the bot keeps fighting and only flicks its view away at the
  // last moment it can still make the turn, then flicks straight back to the angle after the pop. Without a target it
  // turns away early and steps behind cover instead of standing in the open. Timing / turn speed by difficulty.
  flashReact(dt) {
    const F = this.flash, p = this.p, sim = this.sim, t = sim.time, sk = this.sk;
    if (!F) return false;
    if (t > F.at + 0.6 || (t >= F.at && this.blind())) { this.flash = null; return false; }
    if (p.planting || p.defusing || (this.throwing && this.throwing.primed)) return false;
    const halt = () => { this.wish = { x: 0, z: 0, speed: 0, jump: false }; p.ctl.fire = false; p.ctl.scoped = false; this.pfEnd(); };
    if (t < F.at) {
      const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
      const dx = F.x - eye[0], dy = F.y - eye[1], dz = F.z - eye[2], d = Math.hypot(dx, dy, dz) || 1;
      const f = dirFromAngles(p.yaw, p.pitch), dot = (f[0] * dx + f[1] * dy + f[2] * dz) / d;
      const need = Math.max(0, 2.1 - Math.acos(Math.max(-1, Math.min(1, dot))));   // turn until the pop is ~120 deg off the view
      if (F.lead === undefined) F.lead = sk.flead + rnd(-0.5, 1) * sk.fjit;          // (planned once per flash)
      const left = F.at - t, turn = need / sk.flick + 0.035;
      const fight = !F.heard && (F.peek || (this.enemy && this.visible) || t - this.lastSeen < 2.5 || (this.alert && t < this.alertUntil) || this.holding);
      if (!F.turning) {
        if (need <= 0 || left > turn + F.lead + (fight ? 0 : 0.7)) return false;   // still time: keep doing what we do
        F.turning = true; F.back = fight ? { yaw: p.yaw, pitch: p.pitch } : null;
        stat(fight ? 'fl_lateFlick' : 'fl_turnCover');
      }
      const away = anglesFromDir(-dx, 0, -dz)[0];
      this.turnTo(away, 0, dt, 60, sk.flick);
      halt();
      if (!F.back && !this.urgent()) {
        // no fight: get out of the pop's sight (a breadcrumb or a nearby cell it can't see), moving with the back to it
        const pt = this.flashCover(F);
        if (pt) { const mx = pt[0] - p.pos.x, mz = pt[1] - p.pos.z, md = Math.hypot(mx, mz); if (md > 0.4) this.wish = { x: mx / md, z: mz / md, speed: moveSpeed(WEAPONS[sim.curWeaponId(p)], false), jump: false }; }
      }
      return true;
    }
    // popped and we are not (fully) blind: flick back to the angle and carry on
    if (!F.done) {
      F.done = true;
      if (!F.mate) { this.alert = { x: F.x, y: heightAt(F.x, F.z) + 1.4 * BK, z: F.z }; this.alertUntil = t + 2.5; }   // an entry follows an enemy flash
    }
    if (F.back && !F.backDone) {
      const err = Math.hypot(wrapAngle(F.back.yaw - p.yaw), F.back.pitch - p.pitch);
      if (err < 0.07 || t > F.at + 0.45 || (this.enemy && this.visible && err < 0.5)) { F.backDone = true; stat('fl_flickBack'); return false; }
      this.turnTo(F.back.yaw, F.back.pitch, dt, 60, sk.flick);
      halt();
      return true;
    }
    return false;
  }
  // a nearby spot the flash can't see: a recent breadcrumb, else a cell within 4 m (kept for the flash)
  flashCover(F) {
    if (F.cover !== undefined) return F.cover;
    const p = this.p, pop = [F.x, F.y, F.z];
    const hid = (x, z) => wallBlocked(pop, [x, heightAt(x, z) + 1.6 * BK, z]);
    let pt = null;
    for (let i = this.trail.length - 1; i >= 0 && !pt; i--) { const q = this.trail[i]; if (dist2(q[0], q[1], p.pos.x, p.pos.z) < 7 && hid(q[0], q[1])) pt = q; }
    for (let r = 1.5; r <= 4 && !pt; r += 1.25) for (let k = 0; k < 8 && !pt; k++) {
      const a = k * Math.PI / 4, x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
      if (walkable(x, z) && Math.abs(standHeight(x, z, p.pos.y) - p.pos.y) < 0.6 && lineWalkable(p.pos.x, p.pos.z, x, z) && hid(x, z)) pt = [x, z];
    }
    F.cover = pt;
    return pt;
  }
  evalThreats(H) {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.nadeKnown.size) { const live = new Set(H.thr.map(n => n.id)); for (const id of this.nadeKnown.keys()) if (!live.has(id)) this.nadeKnown.delete(id); }
    if (!H.thr.length) return;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const busy = p.planting || p.defusing;
    for (const g of H.thr) {
      const ttb = g.at - t, d2 = Math.hypot(g.x - p.pos.x, g.z - p.pos.z);
      if (ttb < -0.1 || d2 > 45) continue;
      const dNow = Math.hypot(g.cx - p.pos.x, g.cz - p.pos.z);
      // perception: heard it fly / bounce nearby, or have line of sight to where it is going
      let known = this.nadeKnown.get(g.id);
      if (known === undefined) {
        // (a flash is heard only when it lands close by; otherwise it has to be seen flying, or a teammate calls it)
        const seen = this.nadeSeen(eye, g, dNow);
        if (!(seen || dNow < (g.kind === 'flash' && !(g.team === p.team) ? 10 : 22))) continue;
        known = g.team !== p.team && Math.random() > this.sk.aware ? Infinity : t;   // (sk.aware: this one is not noticed in time - no dodge, no look away)
        this.nadeKnown.set(g.id, known);
      }
      if (t - known < this.sk.react * (g.team === p.team ? 0.4 : this.sk.sharp ? 0.6 : 1) && !(g.kind === 'flash' && g.team === p.team)) continue;   // (a teammate's flash is called out)
      const friendly = g.team === p.team && g.owner !== p.id && !nadeFF(sim);
      if (g.kind === 'he') {
        if (friendly || ttb > 2.5) continue;
        const d3 = Math.hypot(g.x - p.pos.x, g.y - (p.pos.y + 1 * BK), g.z - p.pos.z);
        if (d3 > HE_AVOID) continue;
        const o = [g.x, g.y + 0.15, g.z];
        if (![p.pos.y + 0.3, p.pos.y + 1 * BK, p.pos.y + 1.6 * BK].some(y => !wallBlocked(o, [p.pos.x, y, p.pos.z]))) continue;
        if (busy && p.hp > heDamage(d3) + 15) continue;
        if (!this.dodge || (this.dodge.id !== g.id && g.at < this.dodge.at - 0.05) || (this.dodge.id === g.id && Math.hypot(this.dodge.gx - g.x, this.dodge.gz - g.z) > 1.5)) { const pt = this.fleePoint(g, HE_AVOID, true); if (pt) { this.dodge = { pt, until: Math.max(t + 0.5, g.at + 0.1), id: g.id, at: g.at, gx: g.x, gz: g.z }; stat('hz_dodgeHE'); } }
      } else if (g.kind === 'fire') {
        if (friendly || ttb > 2.5 || d2 > NADE.fireRadius + 1.8 || Math.abs(g.y - p.pos.y) > 1.5 || wallBlocked([g.x, g.y + 0.3, g.z], [p.pos.x, p.pos.y + 0.5, p.pos.z])) continue;
        if (busy) { const left = this.objLeft(); if (left < ttb + 0.2 || p.hp > FIRE_DPS * Math.min(3, left) + 25) continue; }
        if (!this.dodge || (this.dodge.id !== g.id && g.at < this.dodge.at - 0.05) || (this.dodge.id === g.id && Math.hypot(this.dodge.gx - g.x, this.dodge.gz - g.z) > 1.5)) { const pt = this.fleePoint(g, NADE.fireRadius + 2, false); if (pt) { this.dodge = { pt, until: Math.max(t + 0.5, g.at + 0.3), id: g.id, at: g.at, gx: g.x, gz: g.z }; stat('hz_dodgeFire'); } }
      } else if (g.kind === 'flash' && BOT_TUNING.flashPlay) {
        // the flash that pops first and in view is the one to play around (flashReact)
        if (busy || d2 > 44 || ttb < 0 || wallBlocked(eye, [g.x, g.y, g.z])) { if (this.flash && this.flash.id === g.id && !this.flash.turning) this.flash = null; continue; }
        // only heard (not seen flying, not called): no exact timing to play with, so it is dodged early, not at the last moment
        const heard = g.team !== p.team && !this.nadeSeen(eye, g, Math.hypot(g.cx - p.pos.x, g.cz - p.pos.z));
        const F = this.flash;
        if (F && F.id === g.id) { F.x = g.x; F.y = g.y; F.z = g.z; F.at = g.at; if (!heard) F.heard = false; }
        else if (!F || F.at < t - 0.1 || g.at < F.at) this.flash = { id: g.id, x: g.x, y: g.y, z: g.z, at: g.at, heard, mate: g.team === p.team, peek: !!(this.popPeek && this.popPeek.at > t - 0.2 && Math.abs(this.popPeek.at - g.at) < 0.4) };
      } else if (g.kind === 'flash') {
        if (busy || ttb > 1.3 || this.lookAway || d2 > 40 || (this.enemy && this.visible && Math.hypot(this.enemy.pos.x - p.pos.x, this.enemy.pos.z - p.pos.z) < 12)) continue;
        if (wallBlocked(eye, [g.x, g.y, g.z])) continue;
        const ay = anglesFromDir(p.pos.x - g.x, 0, p.pos.z - g.z)[0];   // look the other way
        this.lookAway = { yaw: ay, until: Math.max(g.at, t) + 0.3 };
        stat('hz_lookAway');
      }
    }
  }
  // a grenade in flight is seen: in front (the bot's field of view), in the open, not behind smoke, not while blind
  nadeSeen(eye, g, d) {
    if (d > 45 || this.blind() || wallBlocked(eye, [g.cx, g.cy, g.cz]) || this.sim.smokeBlocks(eye, [g.cx, g.cy, g.cz])) return false;
    if (d < 3) return true;
    const f = dirFromAngles(this.p.yaw, 0);
    return ((g.cx - eye[0]) * f[0] + (g.cz - eye[2]) * f[2]) / d > Math.cos(this.sk.fov);
  }
  // nearest spot (away from the blast / flames, out of the HE's line of sight if possible) to run to
  fleePoint(g, rad, hide) {
    const p = this.p, t = this.sim.time, d0 = Math.hypot(p.pos.x - g.x, p.pos.z - g.z);
    const reach = moveSpeed(WEAPONS[this.sim.curWeaponId(p)], false) * Math.max(0.2, g.at - t);   // how far we get before it goes off
    const others = hazards(this.sim).thr.filter(n => n !== g && (n.kind === 'he' || n.kind === 'fire') && n.at - t > -0.1);
    let best = null, bs = Infinity;
    for (let r = 3; r <= 11; r += 2) {
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a), x = p.pos.x + ca * r, z = p.pos.z + sa * r;
        if (!walkable(x, z) || Math.abs(standHeight(x, z, p.pos.y) - p.pos.y) > 0.7) continue;
        if (Math.hypot(x - g.x, z - g.z) < d0 + 0.5 || !lineWalkable(p.pos.x, p.pos.z, x, z)) continue;
        // the route must not run toward the grenade or through flames
        let bad = false;
        for (let m = 1; m <= r && !bad; m++) {
          const rx = p.pos.x + ca * m, rz = p.pos.z + sa * m;
          bad = Math.hypot(rx - g.x, rz - g.z) < d0 - 0.3 || (this.sim.fires.length > 0 && !this.fireFree(rx, rz, p.pos.y));
        }
        if (bad) continue;
        // ...and must not end up inside another grenade's blast / flames
        if (others.some(n => Math.hypot(x - n.x, z - n.z) < (n.kind === 'he' ? HE_AVOID : NADE.fireRadius + 2))) continue;
        // where we will actually be when it goes off
        const m = Math.min(r, reach), bx = p.pos.x + ca * m, bz = p.pos.z + sa * m, dgB = Math.hypot(bx - g.x, bz - g.z);
        const safe = dgB > rad || (hide && wallBlocked([g.x, g.y + 0.15, g.z], [bx, p.pos.y + 1 * BK, bz]));
        const score = r * 0.3 + (safe ? 0 : 20 - dgB);
        if (score < bs) { bs = score; best = [x, z]; }
      }
    }
    return best;
  }
  // after a hazard: pick the spots we are about to walk into and give them a careful look first
  noteZones(wp) {
    const p = this.p, t = this.sim.time, H = hazards(this.sim);
    if (!H.zones.length) return;
    const dx = wp[0] - p.pos.x, dz = wp[1] - p.pos.z, d = Math.hypot(dx, dz) || 1;
    for (const z of H.zones) {
      if (z.team === p.team || this.checked.has(z.id)) continue;
      const zd = Math.hypot(z.x - p.pos.x, z.z - p.pos.z);
      if (zd > 11 || zd < 1.5 || ((z.x - p.pos.x) * dx + (z.z - p.pos.z) * dz) / (zd * d) < 0.2) continue;
      if (this.checked.size > 40) this.checked.clear();
      this.checked.add(z.id);
      this.recheck = { z, until: t + rnd(1.2, 2) };
      stat('hz_recheck');
      return;
    }
  }
  // -------------------------------------------------------------- predictive fire
  // Shooting at where an enemy probably is without seeing it, from the team's suspected positions (no wallhack):
  //  - smoke spray: the suspect is in (or just behind) a smoke within range -> a controlled 6-12 round burst that
  //    sweeps a little across the guess, recoil-compensated like a normal spray, then stop and re-evaluate;
  //  - wallbang: the suspect is behind cover this gun gets through (penetrateTrace) for worthwhile damage -> 4-8 rounds;
  //  - pre-fire (preFire): an angle the bot is about to swing with intel on it (or a classic hold when the team knows
  //    nothing and the bot is bold) -> 3-5 rounds the moment it opens up, once per approach, never twice at an empty corner.
  // Gates: difficulty (pfire chance, pconf confidence, pspread error), an automatic rifle / SMG / MG with rounds to
  // spare, nothing urgent (plant / defuse / clock), no teammate near the line, cooldowns per bot, suspect and angle;
  // a real target or being hit from elsewhere ends a burst at once. Decisions every 0.3 s with a couple of raycasts.
  predFire(dt) {
    const p = this.p, sim = this.sim, t = sim.time, sk = this.sk, F = this.pf;
    if (F && (F.kind === 'pre' || F.kind === 'probe')) return false;   // a pre-fire / smoke-probe burst runs in preFire() (the bot keeps moving)
    const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id];
    if (F) {
      if (t > F.until || F.shots >= F.n || !this.pfGun(W, ws) || ws.mag <= 0 || p.reloadEnd || this.pfStop(F)) { this.pfEnd(); return false; }
      this.pfAim(F, W, dt);
      this.wish = { x: 0, z: 0, speed: 0, jump: false };
      return true;
    }
    if (t < this.nextPred) return false;
    this.nextPred = t + 0.3;
    // (this.visible: an enemy in view but not fought, e.g. a CT crossing a danger strip, is no time for blind bursts)
    if (!BOT_TUNING.predFire || sim.phase !== 'live' || this.visible || p.planting || p.defusing || this.throwing || this.saving || this.urgent() || this.fleeBlast() || p.reloadEnd) return false;
    if (!this.pfGun(W, ws)) return false;
    const keep = this.team.aliveEnemies() > 1 ? 10 : 5;   // rounds kept for whoever else turns up
    if (ws.mag < keep + 4) return false;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const maxR = W.type === 'smg' ? 25 : 35 * MK;
    let best = null;
    for (const s of this.team.suspects()) {
      if (s.conf < sk.pconf) continue;
      const d = dist2(s.x, s.z, eye[0], eye[2]);
      if (d < 4 || d > maxR) continue;
      const tr = this.pfTried.get(s.id);
      if (tr !== undefined && t - tr < 4 && s.t < tr) continue;   // looked at lately and nothing new since
      if (!best || s.conf > best.conf) best = s;
    }
    if (!best) return false;
    const s = best, tg = [s.x, s.y, s.z];
    this.pfTried.set(s.id, t);
    let kind = null;
    if (sim.smokeBlocks(eye, tg)) {
      // in the cloud or just behind it (not somewhere far past a smoke near us), and no wall in between
      const near = sim.smokes.some(sm => dist2(sm.x, sm.z, tg[0], tg[2]) < NADE.smokeRadius + 4 && Math.abs(sm.y - tg[1]) < 4);
      if (near && s.r <= 5 && !wallBlocked(eye, tg)) kind = 'smoke';
    }
    else if (BOT_TUNING.wallbang && sim.cfg.penetration !== false && s.r <= 2.5 && wallBlocked(eye, tg)) {
      const dx = tg[0] - eye[0], dy = tg[1] - eye[1], dz = tg[2] - eye[2], L = Math.hypot(dx, dy, dz);
      const pen = penetrateTrace(eye[0], eye[1], eye[2], dx / L, dy / L, dz / L, W, L - 0.05);   // (up to the guess, not into the wall it may stand against)
      // worthwhile: ~10 damage a bullet before armour (a rifle through one crate cell; doors and corner clips do more)
      if (pen && pen.through > 0 && damageAt(W, L) * pen.mul * BOT_WALLBANG_DAMAGE >= 10) kind = 'wall';
    }
    // (a clear line with nobody in sight means the guess is wrong: nothing to shoot at)
    const sweep = kind === 'smoke' ? Math.max(0.6, s.r * 0.6) : Math.min(0.5, s.r * 0.4);
    if (!kind || !this.lineClear(eye, tg, 1.1 + sweep) || Math.random() >= sk.pfire) return false;
    const n = Math.min(Math.round(kind === 'smoke' ? rnd(6, 12) : rnd(4, 8)), ws.mag - keep);
    if (n < 3) return false;
    this.pfStart(kind, s.id, tg, sweep, n, W);
    if (kind === 'smoke') stat('hz_smokeSpray');
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    return true;
  }
  // Pre-fire: the bot is moving and watching an angle (lookNow); the moment that angle comes into view, with intel on
  // it (or a classic hold spot when the team knows nothing and the bot is bold), it fires a short burst at it.
  preFire(dt) {
    const p = this.p, sim = this.sim, t = sim.time, sk = this.sk, F = this.pf;
    const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id];
    if (F) {
      if (F.kind !== 'pre' && F.kind !== 'probe') return;
      if (t > F.until || F.shots >= F.n || !this.pfGun(W, ws) || ws.mag <= 0 || p.reloadEnd || this.pfStop(F)) { this.pfEnd(); return; }
      this.pfAim(F, W, dt);
      this.wish.speed = Math.min(this.wish.speed, 1.5);   // check the stride while the burst goes (counter-strafe)
      return;
    }
    if (this.probeCheck()) return;   // (Normal / Hard: a lane behind a smoke, now and then)
    if (t < this.nextPre || t - this.movedAt > 0.2 || this.holding) return;
    this.nextPre = t + 0.12;   // (one raycast per period, only while moving: a corner at a run opens up in a few tenths)
    const pt = this.lookNow;
    if (!pt) return;   // (no look point for a moment, e.g. just arrived: the last sample stays valid within its 0.8 s window)
    if (!BOT_TUNING.preFire || sim.phase !== 'live' || this.visible || p.planting || p.defusing || this.throwing || this.saving || this.urgent() || this.fleeBlast() || p.reloadEnd || !this.pfGun(W, ws) || ws.mag < 10) { this.pfWatch = null; return; }
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const d = dist2(pt[0], pt[1], eye[0], eye[2]);
    const key = Math.round(pt[0] / 2) + ',' + Math.round(pt[1] / 2), last = this.preAt.get(key);
    if (d < 3 || d > 30 * MK || (last !== undefined && t - last < 25)) { this.pfWatch = null; return; }   // (an angle done lately costs no raycast)
    const tg = [pt[0], heightAt(pt[0], pt[1]) + 1.2 * BK, pt[1]];
    const wb = wallBlocked(eye, tg), sb = !wb && sim.smokeBlocks(eye, tg), los = !wb && !sb;
    const Wt = this.pfWatch;
    this.pfWatch = { key, los, wb, t };
    // crossing into a smoke (Normal / Hard): the angle comes out from behind a wall straight into a cloud and the team has
    // a fresh suspect within 6 m of it -> the burst goes into the smoke
    if (sb && sk.probe > 0 && BOT_TUNING.smokeProbe && Wt && Wt.key === key && Wt.wb && t - Wt.t < 0.8) {
      const s = this.team.suspects().find(q => q.conf >= 0.35 && dist2(q.x, q.z, pt[0], pt[1]) < 6 * MK);
      if (!s) return;
      this.preAt.set(key, t);
      if (Math.random() >= sk.pfire || !this.lineClear(eye, tg)) return;
      const n = Math.min(Math.round(rnd(3, 5)), ws.mag - 5);
      if (n < 3) return;
      this.pfStart('pre', s.id, tg, 0.5, n, W); this.pf.key = key;
      bump('probe.cross');
      return;
    }
    if (!(Wt && Wt.key === key && !Wt.los && los && t - Wt.t < 0.8)) return;   // only the moment the angle opens up
    // intel on the angle: a contact within 6 m in the last 8 s; without any, a bold bot sometimes pre-fires the classic hold, once
    let intel = null;
    for (const c of this.team.contacts) if (c.id && t - c.t < 8 && dist2(c.x, c.z, pt[0], pt[1]) < 6 * MK && (!intel || c.t > intel.t)) intel = c;
    if (!intel) { if (this.preMiss.has(key) || this.bold < 0.6 || this.team.recent(15).length) return; }
    else if (this.preMiss.has(key) && t - intel.t > 3) return;   // that corner was empty last time: only fresh intel sends another burst
    this.preAt.set(key, t);
    if (Math.random() >= sk.pfire * (intel ? 1 : 0.4) || !this.lineClear(eye, tg)) return;
    const n = Math.min(Math.round(rnd(3, 5)), ws.mag - 5);
    if (n < 3) return;
    this.pfStart('pre', intel ? intel.id : 0, tg, 0.3, n, W);
    this.pf.key = key;
  }
  // an automatic rifle / SMG / MG in hand (blind bursts are not for pistols, shotguns or snipers)
  pfGun(W, ws) { return !!(W && ws && (this.p.slot === 1 || this.p.slot === 2) && W.auto && (W.type === 'rifle' || W.type === 'smg' || W.type === 'mg')); }
  // no teammate (bot or the human) ahead of us within r m of the line of fire, up to well past the target (bullets carry
  // on); one beside or behind us is fine. r widens by the burst's sweep.
  lineClear(eye, tg, r = 1.1) {
    if (this.sim.dm()) return true;   // (Deathmatch: nobody to spare in the line)
    const p = this.p, dx = tg[0] - eye[0], dy = tg[1] - eye[1], dz = tg[2] - eye[2], L = Math.hypot(dx, dy, dz) || 1;
    for (const q of this.sim.players.values()) {
      if (q === p || !q.alive || q.team !== p.team) continue;
      const cx = q.pos.x - eye[0], cy = q.pos.y + 1 * BK - eye[1], cz = q.pos.z - eye[2];
      const along = (cx * dx + cy * dy + cz * dz) / L;
      if (along < 0.3 || along > L + 8) continue;
      const px = cx - dx / L * along, py = cy - dy / L * along, pz = cz - dz / L * along;
      if (px * px + py * py + pz * pz < r * r) return false;
    }
    return true;
  }
  pfStart(kind, id, tg, r, n, W) {
    const p = this.p, t = this.sim.time, sk = this.sk, a = Math.random() * Math.PI * 2, mag = sk.err * sk.pspread * rnd(0.6, 1.4);
    this.pf = { kind, id, x: tg[0], y: tg[1], z: tg[2], r, n, shots: 0, t0: t, until: t + n * (W.rof || 0.1) + 1.2, dmg0: p.dmgRound,
      errY: Math.cos(a) * mag, errP: Math.sin(a) * mag * 0.6, ph: Math.random() * Math.PI * 2, lastShot: p.lastShot, aimed: false, key: null };
    const S = BOT_STATS.pf; S[kind] = (S[kind] || 0) + 1;
  }
  // the burst owns the aim: the guess plus a slow sweep across its vagueness, the bot's own error (decaying as usual),
  // recoil compensated like a normal spray; fires once lined up
  pfAim(F, W, dt) {
    const p = this.p, sk = this.sk, t = this.sim.time, c = p.ctl;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const dx0 = F.x - eye[0], dz0 = F.z - eye[2], L = Math.hypot(dx0, dz0) || 1;
    const sw = Math.sin((t - F.t0) * 4 + F.ph) * F.r;   // across the line of fire
    const tx = F.x - dz0 / L * sw, tz = F.z + dx0 / L * sw;
    F.ax = tx; F.az = tz;   // where the burst is actually pointed right now (the friendly-line recheck uses it)
    const [ty, tp] = anglesFromDir(tx - eye[0], F.y - eye[1], tz - eye[2]);
    const k = Math.exp(-dt / sk.errDecay);
    F.errY *= k; F.errP *= k;
    const yaw = ty + F.errY + p.punchY * DEG * sk.comp, pitch = tp + F.errP - p.punchP * DEG * sk.comp;
    this.turnTo(yaw, pitch, dt, sk.turn, sk.maxTurn);
    const err = Math.hypot(wrapAngle(p.yaw - yaw), p.pitch - pitch);
    if (err < 0.06) F.aimed = true;
    if (F.aimed && err < 0.25) { if (W.auto) c.fire = true; else if (t >= p.nextFire) c.fs++; }
    if (p.lastShot !== F.lastShot) { F.lastShot = p.lastShot; F.shots++; }
  }
  // reasons to break off a burst at once: the bomb, a throw, being hit from somewhere else, a teammate stepping into the line
  pfStop(F) {
    const p = this.p, t = this.sim.time;
    if (p.planting || p.defusing || this.throwing || this.fleeBlast() || this.urgent()) return true;
    if (t - this.lastDamaged < 0.3 && this.dmgBy !== F.id) return true;
    // the line the rounds actually leave on (the aim carries the bot's error and recoil), out to the target's distance
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], L = Math.hypot(F.x - eye[0], F.y - eye[1], F.z - eye[2]);
    const d = dirFromAngles(p.yaw - (p.punchY + p.hitY) * DEG, p.pitch + (p.punchP + p.hitP) * DEG);
    return !this.lineClear(eye, [eye[0] + d[0] * L, eye[1] + d[1] * L, eye[2] + d[2] * L]);
  }
  // found: an enemy turned up at the pre-fired angle (counts as a hit for the empty-corner memory)
  pfEnd(found = false) {
    const F = this.pf, p = this.p, t = this.sim.time;
    if (!F) return;
    this.pf = null;
    this.lastShotSeen = p.lastShot; this.burstPauseUntil = 0;   // the burst's rounds are not combat()'s: no burst pause carried into a fight
    const hit = found || p.dmgRound > F.dmg0, S = BOT_STATS.pf;
    if (hit) S[F.kind + 'Hit'] = (S[F.kind + 'Hit'] || 0) + 1;
    S.shots = (S.shots || 0) + F.shots;
    if (F.kind === 'pre') { if (!hit) this.preMiss.add(F.key); this.nextPre = t + rnd(4, 8); }
    else if (F.kind === 'probe') { if (hit) bump('probe.hit'); }   // (nextProbe was set when it started)
    else this.nextPred = t + rnd(2.5, 5);
  }

  // -------------------------------------------------------------- grenades
  has(id) { return this.p.nades[id] > 0; }

  isLiveContact(contact) {
    const q = this.sim.players.get(contact.id);
    return !!q?.alive && q.team !== this.p.team && q.spawnSeq === contact.spawnSeq;
  }

  longOpening() {
    const p = this.p, team = this.team, sim = this.sim, plan = team.plan, play = plan?.longExec;
    const role = team.roles.get(p.id);
    if (!play?.ids.has(p.id) || plan.cur !== 'A' || !role?.route.length || role.longDone) return null;
    if (play.popAt) return sim.time < play.popAt + 5 ? play : null;
    if (sim.time >= play.until || play.tries >= 2 || !sim.players.get(play.entry)?.alive) return null;
    const thrower = sim.players.get(play.thrower);
    if (BOT_TUNING.longFast && BOT_TUNING.longPop && this.sk.tac >= 1 && this.longFastGo(play, thrower)) return play;
    return thrower?.alive && thrower.nades.flashbang > 0 ? play : null;
  }
  // longFast: the group is early and the flash is not ready (the thrower still on its way / blocked in the neck): the entry waits at most longFastWait s on its
  // cover, the group at most until longFastCap s of the round, then they swing without it (the CTs are still running in). A CT molotov on the exit still holds them.
  longFastGo(play, thrower) {
    const sim = this.sim, t = sim.time, D = TACTICS.longOpening, entry = sim.players.get(play.entry);
    if (thrower?.brain?.throwing?.longExec === play) return false;   // (the pop is on its way)
    if (entry && dist2(entry.pos.x, entry.pos.z, ...D.cover) < 1.4) { if (!play.coverAt) play.coverAt = t; } else play.coverAt = 0;
    const late = play.coverAt ? t - play.coverAt >= BOT_TUNING.longFastWait : false;
    if (!late && t - sim.liveStart < BOT_TUNING.longFastCap && thrower?.alive && thrower.nades.flashbang > 0) return false;
    if (sim.fires.some(f => sim.players.get(f.owner)?.team === 'CT' && f.until > t + 0.5 && dist2(f.x, f.z, ...D.exit) < NADE.fireRadius + 1)) return false;
    play.popAt = t; play.goAt = t; play.why = 'noflash';
    bump('longOpening.noflash.' + (late ? 'wait' : 'cap'));
    return true;
  }

  longFlash(play) {
    if (BOT_TUNING.longPop && this.sk.tac >= 1) { this.longPopFlash(play); return; }
    const p = this.p, sim = this.sim, t = sim.time, D = TACTICS.longOpening;
    if (play.thrower !== p.id || play.popAt || t < play.nextTry ||
        dist2(p.pos.x, p.pos.z, ...D.flashFrom) > 0.32 || Math.hypot(p.vel.x, p.vel.z) > 0.25) return;
    const entry = sim.players.get(play.entry), trade = sim.players.get(play.trade);
    if (dist2(entry.pos.x, entry.pos.z, ...D.entry) > 1.1 ||
        (trade?.alive && trade !== p && dist2(trade.pos.x, trade.pos.z, ...D.trade) > 2)) return;
    // Let the flash pop as the incendiary clears the exit, while the entry is still in cover.
    const fire = sim.fires.find(f => sim.players.get(f.owner)?.team === 'CT' && dist2(f.x, f.z, ...D.exit) < NADE.fireRadius + 1);
    if (fire && fire.until > t + WEAPONS.flashbang.fuse + 0.6) {
      play.until = Math.max(play.until, Math.min(sim.liveStart + 23, fire.until + 1));
      return;
    }
    const [x, z] = D.flashTarget;
    play.nextTry = t + 0.8;
    if (this.startThrow('flashbang', { x, y: heightAt(x, z) + 2.2, z }, 'T Long opening flash')) this.throwing.longExec = play;
    else play.tries++;
  }

  // longPop: the thrower (the rear of the Long group) pops the baked flash over the doors once the entry waits at its covered spot,
  // as soon as a CT is known at Long or at minPop; with a second flash it pops flash2 on the deep spots ~1 s after the first.
  longPopFlash(play) {
    const p = this.p, sim = this.sim, t = sim.time, D = TACTICS.longOpening;
    if (play.thrower !== p.id || this.throwing || t < play.nextTry || !(p.nades.flashbang > 0)) return;
    if (dist2(p.pos.x, p.pos.z, ...D.flashFrom) > 0.3 || Math.hypot(p.vel.x, p.vel.z) > 0.4) return;   // (the baked throw holds within 0.25 m)
    let sol;
    if (!play.popAt) {
      const entry = sim.players.get(play.entry);
      if (!entry || dist2(entry.pos.x, entry.pos.z, ...D.cover) > 1.4) return;
      const fire = sim.fires.find(f => sim.players.get(f.owner)?.team === 'CT' && dist2(f.x, f.z, ...D.exit) < NADE.fireRadius + 1);
      if (fire && fire.until > t + WEAPONS.flashbang.fuse + 0.6) { play.until = Math.max(play.until, Math.min(sim.liveStart + 23, fire.until + 1)); return; }
      const known = this.team.recent(5).some(c => c.zone && LONG_ZONES.has(c.zone.name) && (c.kind === 'see' || c.kind === 'hit' || c.kind === 'step' || c.kind === 'shot'));
      if (!known && !BOT_TUNING.longFast && t + WEAPONS.flashbang.fuse + 0.7 < sim.liveStart + D.minPop) return;   // (~0.7 s from here to the release; longFast: no wait for the CTs to set up)
      sol = D.flash1; play.why = known ? 'known' : 'timed'; play.dbl = p.nades.flashbang >= 2;
    } else if (!play.f2 && play.dbl) { play.f2 = true; sol = D.flash2; }
    else return;
    play.nextTry = t + 0.8;
    const [x, y, z] = sol.pop;
    this.throwing = { id: 'flashbang', target: { x, y, z }, yaw: sol.yaw, pitch: sol.pitch, t0: t, primed: 0, why: 'T Long pop flash', str: sol.str, crouch: false, longExec: play, longPop: true };
  }

  longFollowUp(role) {
    const p = this.p, sim = this.sim, team = this.team, burn = team.longBurn;
    if (this.sk.tac < 1 || role.area !== 'A' || !burn || burn.used || !this.has('hegrenade') ||
        sim.time - burn.at > 1.6 || !this.isLiveContact(burn.contact)) return false;
    if (sim.players.get(burn.thrower)?.brain?.throwing?.longBurn === burn) return false;
    const target = burn.contact, d = dist2(p.pos.x, p.pos.z, target.x, target.z);
    if (d < 8 || d > 28 || team.members(false).some(q => dist2(q.pos.x, q.pos.z, target.x, target.z) < 6)) return false;
    if (!this.startThrow('hegrenade', target, 'CT Long follow-up HE')) return false;
    this.throwing.contact = target;
    this.throwing.longBurn = burn;
    burn.thrower = p.id;
    return true;
  }

  reserveLongHE(role) {
    if (this.sk.tac < 1 || !role?.block?.long || role.block.done) return false;
    const t = this.sim.time;
    return !!role.eu?.some(u => u.kind === 'fire' &&
      (!u.done || (u.doneAt > 0 && t - u.doneAt < WEAPONS.incgrenade.fuse + NADE.fireTime)));
  }

  defendBTunnel(role) {
    const p = this.p, sim = this.sim, team = this.team, e = B_TUNNEL;
    if (this.sk.tac < 1 || this.utilGoal || (role.area !== 'B' && coverSiteAt(p.pos.x, p.pos.z) !== 'B') ||
        dist2(p.pos.x, p.pos.z, ...e.pt) > 24 * MK || !team.bTunnelContact() ||
        team.entranceHasFriendlyFire(e.name)) return false;
    if (this.has('incgrenade') && !team.usedUtil(e.name + ':fire', 5) && team.spend('incgrenade', 'B', e)) {
      if (this.useEntryUtil('incgrenade', e, e.fire, 6 * MK, 'CT B Tunnel fire')) return true;
    }
    if (!this.has('smokegrenade') || team.usedUtil(e.name + ':smoke', 12) || team.usedUtil(e.name + ':fire', 2.5)) return false;
    const fireSupport = team.members().some(q => q !== p && q.nades.incgrenade > 0 &&
      team.roles.get(q.id)?.area === 'B' && dist2(q.pos.x, q.pos.z, ...e.pt) < 22 * MK &&
      !q.brain.visible && !q.brain.blind() && q.brain.nadeCd < sim.time + 0.5);
    return !fireSupport && team.spend('smokegrenade', 'B', e) && this.useEntryUtil('smokegrenade', e, e.smoke, 6 * MK, 'CT B Tunnel smoke');
  }

  considerNade() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.utilGoal && this.utilGoal.setup) {   // on its way to a lineup; a goal nobody follows any more (the bomb is down, saving) ends here
      const u = this.utilGoal;
      if (u.setup.done || t > u.until || (sim.bomb && !u.setup.rt)) this.utilGoal = null; else return;
    }
    if (t < this.nadeCd || !Object.keys(p.nades).length || t - sim.liveStart < 2) return;
    if (p.team === 'T' && this.team.hit && this.team.hit.live === sim.liveStart && this.team.hitPending(p) && this.team.hit.ids?.has(p.id) && !this.team.hit.go) return;   // (the hit is being set up: the grenades are for that)
    const holdHE = p.team === 'CT' && this.reserveLongHE(this.team.roles.get(p.id));
    const has = (id) => p.nades[id] > 0 && !(holdHE && id === 'hegrenade');
    const bomb = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    { const BS = this.blastState(); if (BS && (BS.retreat || (BS.dB < BS.rs && BS.slack < 3))) return; }   // (no time for a throw near the blast)
    if (p.team === 'CT' && t >= this.nextUtil && this.tacRoll) {
      this.nextUtil = t + 0.2;
      if (this.ctUtility(bomb)) return;
    }
    const long = !bomb && p.team === 'T' && this.longOpening();
    if (long && !long.popAt) { this.longFlash(long); return; }
    if (long && BOT_TUNING.longPop && this.sk.tac >= 1 && long.dbl && !long.f2 && long.thrower === p.id) { this.longFlash(long); if (this.throwing) return; }
    if (p.team === 'T' && bomb && this.knowsDefuse(bomb) && !this.defuseNade) {
      // the defuse can be heard: burn / frag the bomb
      const d = dist2(p.pos.x, p.pos.z, bomb.x, bomb.z);
      const id = has('molotov') ? 'molotov' : has('hegrenade') ? 'hegrenade' : null;
      if (id && d > 4 && d < 30 && this.startThrow(id, { x: bomb.x, y: bomb.y, z: bomb.z }, 'T defuse ' + id)) { this.defuseNade = true; return; }
    }
    if (p.team === 'T' && bomb && BOT_TUNING.ppDeny && this.sk.tac >= 1 && t >= (this.ppdAt || 0) && this.ppDeny(bomb)) return;
    // (batch D, tPlantSpread) the Ts are ahead and a CT is seen / heard coming in to the C4 (not yet on the kit): one molotov / HE onto the C4 from where this T stands, once per T, only with no mate within 4 m of it
    if (p.team === 'T' && bomb && !this.knowsDefuse(bomb) && BOT_TUNING.tPlantSpread && this.sk.tac >= 1 && !this.tpuDone && this.ppStn === 'spread' && t >= this.tpuAt && bomb.explodeAt - t > 10) {
      this.tpuAt = t + 0.5;
      const team = this.team, c = team.recent(2.5).find(c => c.id && c.kind !== 'c4' && dist2(c.x, c.z, bomb.x, bomb.z) < 15 * MK && dist2(c.x, c.z, bomb.x, bomb.z) > 3.5 && dist2(c.x, c.z, p.pos.x, p.pos.z) > 7);
      if (c && team.members(false).length >= 2 && !team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) < 4)) {
        const id = has('molotov') ? 'molotov' : has('hegrenade') ? 'hegrenade' : null;
        if (id) { this.tpuDone = true; if (this.startThrow(id, { x: bomb.x, y: bomb.y, z: bomb.z }, 'T post ' + id)) { bump('tps.util.' + id); return; } else bump('tps.util.noLine'); }
      }
    }
    // group play: flash the spot the group is about to fight for (fresh contact there), then swing it together (popPeek)
    const rr = this.team.roles.get(p.id);
    if (rr && rr.rush && !this.rushFlash && has('flashbang') && !bomb) {
      const tg = p.team === 'CT' ? rr.rush.watch && rr.rush.watch[0] : rr.route && rr.route[0];
      const d = tg ? dist2(p.pos.x, p.pos.z, tg[0], tg[1]) : 0;
      if (tg && d > 7 && d < 22 && this.team.recent(3).some(c => c.id && dist2(c.x, c.z, tg[0], tg[1]) < 12 * MK)) {
        this.rushFlash = true;
        if (this.startThrow('flashbang', { x: tg[0], y: heightAt(tg[0], tg[1]) + 2.2, z: tg[1] }, p.team + ' rush flash')) return;
      }
    }
    if ((BOT_TUNING.pistolFlash || BOT_TUNING.pistolHE) && this.sk.tac >= 1 && !bomb && this.pistolNades(rr)) return;
    // lost sight of an enemy recently: HE / molotov / flash where they were
    const seen = this.lastSeenPos;
    if (seen && t - this.lastSeen > 0.7 && t - this.lastSeen < 4 && this.isLiveContact(seen)) {
      const d = Math.hypot(seen.x - p.pos.x, seen.z - p.pos.z);
      if (d > 6 && d < 32) {
        const fireId = FIRE_NADE[p.team];
        const fv = BOT_TUNING.flashValue && this.sk.tac >= 1 && t - this.lastSeen >= 2.2;   // (flashValue: after 2.2 s the enemy is gone from that spot: the flash would pop on nothing)
        if (fv && !has('hegrenade') && !(has(fireId) && p.team === 'T') && has('flashbang') && d < 20) bump('flash.valueSkip');
        const id = has('hegrenade') ? 'hegrenade' : has(fireId) && p.team === 'T' ? fireId : has('flashbang') && d < 20 && !fv ? 'flashbang' : null;
        if (id && Math.random() < 0.6) {
          const tgt = { x: seen.x, y: seen.y - 1.4 * BK, z: seen.z };
          if (id === 'flashbang') { tgt.y += 1.8; }
          if (this.startThrow(id, tgt, p.team + ' lost ' + id)) {
            this.throwing.contact = seen;
            return;
          }
        }
        this.nadeCd = t + 2;
      }
    }
    // feeling at risk: heard fire / a grenade close by but never saw anyone. Frag (or, as T, burn) the
    // suspected spot, or cover the angle with a smoke when hurt. Once in a while only.
    if (this.alert && t < this.alertUntil && t - this.riskAt > 14 && !(this.lastSeenPos && t - this.lastSeen < 4)) {
      const a = this.alert, d = Math.hypot(a.x - p.pos.x, a.z - p.pos.z);
      if (d > 9 && d < 30 && Math.random() < 0.04) {
        this.riskAt = t;
        const id = has('hegrenade') ? 'hegrenade' : has('molotov') && p.team === 'T' ? 'molotov' : null;
        if (id && this.startThrow(id, { x: a.x, y: a.y - 1.4 * BK, z: a.z }, p.team + ' risk ' + id)) return;
        if (has('smokegrenade') && p.hp < 70 && t - this.lastDamaged < 3 && !sim.smokes.some(s => dist2(s.x, s.z, a.x, a.z) < 6)) {
          const k = Math.min(6, d * 0.5) / d;
          const sx = p.pos.x + (a.x - p.pos.x) * k, sz = p.pos.z + (a.z - p.pos.z) * k;
          if (this.startThrow('smokegrenade', { x: sx, y: heightAt(sx, sz), z: sz }, p.team + ' risk smoke')) return;
        }
      }
    }
    if (p.team === 'T' && !bomb && BOT_TUNING.plantSetup && this.tacRoll && this.plantUtil()) return;
    if (p.team === 'T' && !bomb && rr && rr.bait && BOT_TUNING.tBait && this.baitUtil(rr.bait)) return;
    if (p.team === 'T' && !bomb && this.sfFlash && this.sfThrow()) return;   // (smokeFireT: the extra flash of the rush branch)
    // Terrorists executing a site: smoke a CT angle, then flash into the site
    if (p.team === 'T' && !bomb && !this.execNade && this.tacRoll && !this.team.hitPending(p)) {
      const site = this.team.siteT();
      const S = SITES[site];
      const [cx, cz] = center(S);
      const d = Math.hypot(cx - p.pos.x, cz - p.pos.z);
      if (d < 30 * MK && d > 12 * MK) {
        this.execNade = d < 30 || has('smokegrenade');
        if (has('smokegrenade')) {
          // any CT angle that this position can reach (lineups depend on where we stand)
          for (const w of shuffle(SPOTS[site].watchT.filter((_, i) => this.execAngle(site, i)))) {
            if (this.startThrow('smokegrenade', { x: w[0] + 0.5, y: heightAt(w[0] + 0.5, w[1] + 0.5), z: w[1] + 0.5 }, 'T exec smoke')) return;
          }
          if (BOT_TUNING.execSmokeWalk && this.execSmokeWalk(site)) return;
        }
        if (has('flashbang')) this.startThrow('flashbang', { x: cx, y: p.pos.y + 3, z: cz }, 'T exec flash');
      }
    }
  }

  // pistolHE: a bot with an HE opens the pistol Mid from a cell that reaches the enemies' way in over the cover and is not seen from it (PISTOL_HE), until it is thrown or 13 s into the round
  heCell() {
    const p = this.p, sim = this.sim;
    if (!BOT_TUNING.pistolHE || this.sk.tac < 1 || !this.has('hegrenade') || sim.time - sim.liveStart > 13) return null;
    const L = PISTOL_HE[p.team].from, mates = this.team.members().filter(q => q.nades.hegrenade > 0).sort((a, b) => a.id - b.id), k = mates.indexOf(p);
    const c = k >= 0 && k < L.length ? L[k] : null;
    return c && heCellOk(p.team, c) ? c : null;
  }
  // pistolFlash / pistolHE: the pistol Mid plan has no rush route to flash, so its grenades used to stay in the pocket. With the group going in (stage 2) or a fresh contact in Mid: an HE into
  // where the enemies are known (or, as the group goes in, usually stand: his TACTICS.pistolMid spots), and one flash at a time (1.3 s apart, team-wide) that blinds those spots longest and no
  // mate; flashPeek then swings the thrower and the mates near it in behind the pop. A few aim points are tried with the real throw physics, twice a second at most
  pistolNades(rr) {
    const p = this.p, t = this.sim.time, team = this.team, PM = team.pm;
    const open = !PM && BOT_TUNING.pistolOpen && this.sim.pistolRound();   // (no Mid fight this round: fresh contacts anywhere, no usual spots)
    if (!(open || (PM && !PM.done && rr)) || t < (this.pmfAt || 0)) return false;
    const fl = BOT_TUNING.pistolFlash && this.has('flashbang') && t - (team.pmFlashAt ?? -9) > 1.3, he = BOT_TUNING.pistolHE && this.has('hegrenade') && t - (team.pmHeAt ?? -9) > 0.5;
    if (!fl && !he) return false;
    this.pmfAt = t + 0.35 + Math.random() * 0.2;
    const D = TACTICS.pistolMid, foe = D[p.team === 'T' ? 'CT' : 'T'], con = [...team.recentEnemies(3)].filter(c => dist2(c.x, c.z, p.pos.x, p.pos.z) < 32 && (open || (c.zone && D.zones.includes(c.zone.name)) || PISTOL_HE[p.team].at.some(h => dist2(c.x, c.z, h[0], h[1]) < 13 * MK)));
    if (!con.length && !(PM && PM.stage === 2 && t - PM.stageAt < 5)) return false;
    const spots = con.map(c => [c.x, c.z]), usual = open ? [] : PISTOL_HE[p.team].at, near = con.length ? usual.filter(h => con.some(c => dist2(c.x, c.z, h[0], h[1]) < 13 * MK)) : [];   // (near: where those we heard / saw are going, and their mates beside them)
    if (!spots.length) spots.push(...(p.team === 'T' ? foe.push : foe.hold));
    const cx = spots.reduce((a, s) => a + s[0], 0) / spots.length, cz = spots.reduce((a, s) => a + s[1], 0) / spots.length, d = dist2(p.pos.x, p.pos.z, cx, cz);
    if (d < 7 || d > 32) return false;
    const ux = (cx - p.pos.x) / d, uz = (cz - p.pos.z) / d, ey = p.pos.y + eyeHeight(p.crouch), mates = team.members(false).filter(q => q !== p);
    const sim = this.sim, W = WEAPONS.hegrenade;
    const tryAt = (id, x, z, dy) => {
      if (x < 1 || z < 1 || x > SIZE - 1 || z > SIZE - 1) return null;
      const tg = { x, y: heightAt(x, z) + dy, z }, sol = planThrow(id, p.pos.x, ey, p.pos.z, tg, null);
      if (!sol) return null;
      const e = simulateThrow(p.pos.x, ey, p.pos.z, sol.yaw, sol.pitch, WEAPONS[id].fuse, false, sol.str);
      return { tg, sol, g: [e.x, e.y, e.z] };
    };
    let best = null, bs = 0;
    if (he) {
      const al = team.aliveEnemies();
      bs = al >= 3 ? 70 : 40;   // (expected damage, all targets together: a lone step is no reason)
      for (const [x, z] of spots.slice(0, 4).concat([[cx, cz]], near.slice(0, 3))) {
        const T = tryAt('hegrenade', x, z, 0.3);
        if (!T) continue;
        const dmg = (qx, qy, qz) => { const r = Math.hypot(qx - T.g[0], qy + 1 - T.g[1], qz - T.g[2]); return r < W.radius && !wallBlocked([T.g[0], T.g[1] + 0.15, T.g[2]], [qx, qy + 1, qz]) ? heDamage(r) : 0; };
        let sc = 0;
        if (con.length) for (const c of con) sc += (c.kind === 'see' || c.kind === 'hit' ? 0.7 : c.kind === 'shot' ? 0.6 : 0.2) * dmg(c.x, heightAt(c.x, c.z), c.z);   // (the pop is 2 s away: a heard step is somewhere else by then)
        else for (const q of spots) sc += dmg(q[0], heightAt(q[0], q[1]), q[1]);
        if (!con.length) sc *= 0.5;   // (a guess: half of them are somewhere else)
        for (const q of near) sc += 0.5 * Math.min(1, al / usual.length) * dmg(q[0], heightAt(q[0], q[1]), q[1]);
        for (const q of mates.concat([p])) sc -= 2 * dmg(q.pos.x, q.pos.y, q.pos.z);
        if (sc > bs) { bs = sc; best = T; best.id = 'hegrenade'; }
      }
    }
    if (!best && fl) {
      bs = 0.8;
      for (const [f, s] of [[-2, 0], [-5, 0], [-3, 3], [-3, -3], [1, 0], [-8, 0]]) {
        if (d + f < 5) continue;
        const T = tryAt('flashbang', cx + ux * f - uz * s, cz + uz * f + ux * s, 2.4);
        if (!T) continue;
        let sc = 0;
        for (const q of spots) sc += blindDur(q[0], heightAt(q[0], q[1]), q[1], false, Math.atan2(q[0] - p.pos.x, q[1] - p.pos.z), 0, T.g);
        sc /= spots.length;
        for (const q of mates) sc -= 0.5 * blindDur(q.pos.x, q.pos.y, q.pos.z, q.crouch, q.yaw, q.pitch, T.g);
        if (sc > bs) { bs = sc; best = T; best.id = 'flashbang'; }
      }
    }
    if (!best) { bump('buy2.nade.noLine'); return false; }
    this.throwing = { id: best.id, target: best.tg, yaw: best.sol.yaw, pitch: best.sol.pitch, t0: t, primed: 0, why: p.team + ' pistol ' + best.id, str: best.sol.str, crouch: p.crouch };
    if (best.id === 'flashbang') team.pmFlashAt = t; else team.pmHeAt = t;
    bump('buy2.nade.' + best.id + '.' + p.team + (con.length ? '.contact' : '.push'));
    return true;
  }
  // T bait utility: at the bait position (within 5 m of the entry hold), 8-26 s into the round: a molotov on a classic CT hold of that site, then a smoke on
  // its watch points, then a flash, so the bait looks like the real take; every throw is validated by startThrow's grenade physics
  baitUtil(rb) {
    const p = this.p, sim = this.sim, t = sim.time, el = t - sim.liveStart, has = (id) => p.nades[id] > 0;
    if (el < 8 || el > 27 || t < rb.nextUtil || rb.util >= 3 || rb.fails >= 4 || dist2(p.pos.x, p.pos.z, rb.pos[0], rb.pos[1]) > 5) return false;
    const S = SPOTS[rb.site], d = (q) => dist2(p.pos.x, p.pos.z, q[0], q[1]);
    const tgt = (q, dy) => ({ x: q[0], y: heightAt(q[0], q[1]) + dy, z: q[1] });
    let list = [];
    if (has('molotov') && !rb.did_m) list = list.concat(shuffle(S.hold.slice()).map(q => ['molotov', q, 0]));
    if (has('smokegrenade') && !rb.did_s) list = list.concat(shuffle(S.watchT.filter((_, i) => i !== 1)).map(q => ['smokegrenade', [q[0] + 0.5, q[1] + 0.5], 0]));
    if (has('flashbang') && !rb.did_f) list = list.concat(shuffle(S.watchCT.slice()).map(q => ['flashbang', q, 2.2]));
    for (const [id, q, dy] of list) {
      if (d(q) < 6 || d(q) > 34) continue;
      if (this.startThrow(id, tgt(q, dy), 'T bait ' + id)) {
        rb.util++; rb.nextUtil = t + rnd(1.5, 3); rb['did_' + id[0]] = true; bump('bait.util'); bump('bait.util.' + id);
        return true;
      }
    }
    rb.nextUtil = t + 1.5; rb.fails++;
    return false;
  }
  // CT utility: burn entries being pushed, smoke approaches, HE groups, default smokes, retake flashes/smokes
  ctUtility(bomb) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const role = team.roleOf(p, this.role);
    const fireId = 'incgrenade';
    const near = (pt, r) => dist2(p.pos.x, p.pos.z, pt[0], pt[1]) < r;
    const tgtOf = (pt, dy = 0) => ({ x: pt[0], y: heightAt(pt[0], pt[1]) + dy, z: pt[1] });
    const smoked = (pt) => sim.smokes.some(s => dist2(s.x, s.z, pt[0], pt[1]) < 4);
    if (bomb) {
      const R = team.retake;
      if (!R) return false;
      const dB = dist2(p.pos.x, p.pos.z, bomb.x, bomb.z);
      const RPl = R.go && team.rkPlan && team.rkPlan.assign.get(p.id), gA = R.go ? team.rt && team.rt.G.has(p.id) ? team.rt.go || team.rt.pre || 1e9 : R.goAt + (RPl ? RPl.delay : 0) : 0;   // (batch C, retakeSplit: the flash / fire timing follows this CT's own start)
      // burn the likely T hideouts before entering (while staging or as the retake starts)
      if (BOT_TUNING.ctPlan && BOT_TUNING.ctRetake && BOT_TUNING.ctRetakeFire && this.has(fireId) && !this.ppDone && !bomb.defuser && team.aliveEnemies() > 0 && bomb.explodeAt - t > (p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + 14 && t >= R.t0 + 1 && (!R.go || t - gA < 8) && dB > 7 && dB < 34 && !team.usedUtil('ppfire', 3) && this.retakeFire(bomb)) return true;
      if (!R.go || (team.rt && !team.rt.go && !(team.rt.pre && team.rt.th === p.id))) return false;   // (rtTogether: the utility goes with the group)
      // pop-flash the site when the retake starts
      if (!this.retakeFlash && this.has('flashbang') && t - gA < 6 && t >= gA - 0.3 && dB > 6 && dB < 32) {
        const two = BOT_TUNING.retakeUtil && this.sk.tac >= 1, k = two ? team.rflashN : 0;
        if (!two || (k < 2 && t - team.rflashAt > 0.6)) {   // (run 4: two flashes from two sides, 0.6+ s apart)
          this.retakeFlash = true;
          const f = TACTICS.staging[bomb.site].flash;
          let fx = (f[0] + bomb.x) / 2, fz = (f[1] + bomb.z) / 2;
          if (k === 1) { const o = this.flashOtherSide(bomb, f); if (o) { fx = o[0]; fz = o[1]; } }
          if (this.startThrow('flashbang', { x: fx, y: bomb.y + 2.6, z: fz }, 'CT retake flash')) { if (two) { team.rflashN = k + 1; team.rflashAt = t; bump('retakeUtil.flash' + (k + 1)); } return true; }
        }
      }
      // smoke the bomb so the defuser is covered
      // (round3_fix, bombSmokeLate: not when the throw would eat the defuse - a lone CT stopped at 9.6 s left and then had to save)
      if (this.has('smokegrenade') && dB > 5 && dB < 24 && !smoked([bomb.x, bomb.z]) && !team.usedUtil('bombsmoke', 12)
        && !(BOT_TUNING.bombSmokeLate && this.sk.tac >= 1 && bomb.explodeAt - t < (p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + dB * 1.3 / (5.5 * MOVE) + 5)) {
        if (this.startThrow('smokegrenade', { x: bomb.x, y: bomb.y, z: bomb.z }, 'CT bomb smoke')) { team.markUtil('bombsmoke'); return true; }
      }
      // run 4 (retakeUtil): after the bomb smoke, a second smoke on the T hold that sees the defuse lanes most (one or two per retake, in order)
      if (BOT_TUNING.retakeUtil && this.sk.tac >= 1 && this.has('smokegrenade') && team.rsN < 2 && team.usedUtil('bombsmoke', 12) && !bomb.defuser && dB > 8 && dB < 30 && bomb.explodeAt - t > 14 && t >= (this.rsAt || 0)) {
        this.rsAt = t + 1.2;
        const spots = this.ppList(bomb.site).filter(s => s.role !== 'time' && dist2(s.pos[0], s.pos[1], bomb.x, bomb.z) > 4 && dist2(s.pos[0], s.pos[1], p.pos.x, p.pos.z) > 7 && dist2(s.pos[0], s.pos[1], p.pos.x, p.pos.z) < 30 && !smoked(s.pos)
          && !team.usedUtil('rs:' + Math.round(s.pos[0] / 3) + ',' + Math.round(s.pos[1] / 3), 20))
          .map(s => [s.watch.reduce((a, w) => a + ((laneBy(bomb.site, w) || {}).ctIn || 0), 0) + Math.random() * 0.3, s]).sort((a, c) => c[0] - a[0]);
        for (const [, s] of spots.slice(0, 3)) {
          if (this.startThrow('smokegrenade', { x: s.pos[0], y: heightAt(s.pos[0], s.pos[1]), z: s.pos[1] }, 'CT retake spot smoke')) { team.markUtil('rs:' + Math.round(s.pos[0] / 3) + ',' + Math.round(s.pos[1] / 3)); team.rsN++; bump('retakeUtil.spotSmoke'); return true; }
        }
      }
      // burn Ts guarding the bomb
      if (this.has(fireId)) {
        const tc = !bomb.defuser && team.aliveEnemies() > 0 && bomb.explodeAt - t > (p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + 14
          && team.recent(3).find(c => c.id && dist2(c.x, c.z, bomb.x, bomb.z) < 9 * MK && dist2(c.x, c.z, bomb.x, bomb.z) >= FIRE_CLEAR && near([c.x, c.z], 28) && !near([c.x, c.z], 6) && !this.onRetakeWay([c.x, c.z], bomb));
        if (tc && this.startThrow(fireId, tgtOf([tc.x, tc.z]), 'CT retake fire')) return true;
      }
      return false;
    }
    if (team.joinHeld(p) && !team.plantHeardNow()) return this.joinUtil(role.area);
    if (BOT_TUNING.ctStopPlant && this.sk.tac >= 1) { const ph = team.plantHeardNow(); if (ph && this.stopPlantUtil(ph)) return true; }   // (batch D: a plant is heard: fire / HE / flash onto the plant spot)
    if (this.longFollowUp(role)) return true;
    if (this.defendBTunnel(role)) return true;
    const fresh = team.recent(5);
    if (role.eu && this.earlyUtil(role, fresh)) return true;
    if (BOT_TUNING.setupsCT && this.sk.tac >= 1 && this.team.lineups() && !this.utilGoal && !role.eu && this.setupsCT(role, fresh)) return true;
    // long blocker: burn (or smoke) Long Doors from the corner first, then fall back to the site
    const blk = role.block;
    if (BOT_TUNING.ctPlan && blk && !blk.long && !blk.thrown && !blk.done && near(blk.pos, 4)) {
      const B = TACTICS.ctPlan.block, bf = !BOT_TUNING.noPitFire && B.fireOld ? B.fireOld : B.fire, tg = { x: bf[0], y: heightAt(bf[0], bf[1]), z: bf[1] };   // (noPitFire: the Long road, not the top of the Pit slope)
      if (!this.has(fireId) || team.usedUtil('Long Corner:fire', 8)) blk.thrown = true;
      else if (this.startThrow(fireId, tg, 'CT long molly')) { blk.thrown = true; blk.until = Math.min(blk.until, t + 3); team.markUtil('Long Corner:fire'); BOT_STATS.blockThrow = (BOT_STATS.blockThrow || 0) + 1; return true; }
      else if (!this.utilGoal && blk.tries++ < 2) this.utilGoal = { pos: B.alt, id: fireId, target: tg, key: 'Long Corner:fire', why: 'CT long molly', until: t + 7 };
      else if (blk.tries > 3) blk.thrown = true;
    }
    // HE into a group of Ts
    if (this.has('hegrenade') && !this.reserveLongHE(role)) {
      const cs = fresh.filter(c => c.id && t - c.t < 1.5);
      for (const a of cs) {
        const grp = new Set(cs.filter(b => dist2(a.x, a.z, b.x, b.z) < 5).map(b => b.id));
        const d = dist2(p.pos.x, p.pos.z, a.x, a.z);
        if (grp.size >= 2 && d > 8 && d < 30) { if (this.startThrow('hegrenade', tgtOf([a.x, a.z]), 'CT HE group')) return true; break; }
      }
    }
    for (const e of TACTICS.entries) {
      const mine = e.site === role.area || near(e.pt, 26 * MK);
      if (!mine || !near(e.pt, 34 * MK)) continue;
      // Ts at the entry: burn it
      if (this.has(fireId) && !team.usedUtil(e.name + ':fire', 8)) {
        const at = fresh.find(c => c.id && t - c.t < 2.5 && dist2(c.x, c.z, e.pt[0], e.pt[1]) < 10 * MK);
        if (at && !smoked(e.fire) && team.spend(fireId, role.area, e) && this.useEntryUtil(fireId, e, e.fire, 3 * MK, 'CT entry fire')) return true;
      }
      // Ts coming through the feed zones (B Doors, tunnel exit, ...): burn the entry to delay the push
      if (BOT_TUNING.ctPlan && BOT_TUNING.ctDeny && this.has(fireId) && !team.usedUtil(e.name + ':fire', 20) && !smoked(e.fire)) {
        const dn = fresh.find(c => c.id && t - c.t < 3.5 && c.zone && e.feed.includes(c.zone.name) && dist2(c.x, c.z, e.pt[0], e.pt[1]) < 26 * MK && dist2(c.x, c.z, e.pt[0], e.pt[1]) > 3);
        if (dn && team.spend(fireId, role.area, e) && this.useEntryUtil(fireId, e, e.fire, 3 * MK, 'CT deny fire')) return true;
      }
      // Ts approaching through the entry's feed zones: smoke it off
      if (this.has('smokegrenade') && !team.usedUtil(e.name + ':smoke', 16) && !smoked(e.smoke)) {
        const app = fresh.find(c => c.zone && e.feed.includes(c.zone.name) && dist2(c.x, c.z, e.pt[0], e.pt[1]) > 5 && dist2(c.x, c.z, e.pt[0], e.pt[1]) < 26 * MK);
        if (app && team.spend('smokegrenade', role.area, e) && this.useEntryUtil('smokegrenade', e, e.smoke, 10 * MK, 'CT entry smoke')) return true;
      }
    }
    // default: mid player smokes Mid Doors early so the B players can cross CT Mid
    const el = t - sim.liveStart;
    if (role.home === 'mid' && team.defaultSmoke && !role.peek && el < 14 && this.has('smokegrenade') && !team.usedUtil(WAYS.mid + ':smoke', 30)) {
      if (team.midPlay()) { if (!this.midSuppressed) { this.midSuppressed = true; bump('midNoSmoke.suppressed'); } }   // (a Mid player forward is the cover)
      else {
        const e = TACTICS.entries.find(x => x.name === WAYS.mid);
        if (this.useEntryUtil('smokegrenade', e, e.smoke, 14 * MK, 'CT default smoke')) return true;
      }
    }
    // flash for a peek: an enemy is heard close by but not visible
    if (this.has('flashbang') && (!role.anchor || (role.peek && !this.peekDone))) {
      const c = fresh.find(x => x.id && t - x.t < 1.5 && near([x.x, x.z], 16 * MK) && !near([x.x, x.z], 5));
      if (c && Math.random() < 0.35) {
        if (this.startThrow('flashbang', tgtOf([c.x, c.z], 2.2), 'CT peek flash')) return true;   // (the peek itself: popPeek at the release)
      }
    }
    return false;
  }
  // setups (CT): from the spawn at the start (Long, Short, Mid, the tunnels: one per way in and team), and on 2+ Ts known at a way in a flash / HE onto them for the mates who hold it
  setupsCT(role, fresh) {
    const p = this.p, team = this.team, t = this.sim.time, el = t - this.sim.liveStart;
    if (t < (this.scAt || 0)) return false;
    this.scAt = t + 0.4;
    const of = role.area === 'A' ? WAYS.A : role.area === 'B' ? WAYS.B : WAYS.midWays;
    if (el < 7 && !role.rush && !role.roam && !this.scOpen) {
      if (!this.scName) { this.scName = role.area === 'A' ? pick(WAYS.openA) : of[0]; if (Math.random() > 0.6) this.scOpen = true; }
      if (!this.scOpen) {
        const name = this.scName, kinds = role.area === 'mid' && team.midPlay() ? ['flash'] : ['smoke', 'fire'].filter(k => team.spend(k === 'smoke' ? 'smokegrenade' : 'incgrenade', role.area, null));
        if (kinds.length && !team.usedUtil('open:' + name, 30) && this.setupCT(name, kinds, 11, 'open')) { this.scOpen = true; team.markUtil('open:' + name); return true; }
      }
    }
    for (const name of of) {
      const e = TACTICS.entries.find(x => x.name === name), hot = fresh.filter(c => c.id && t - c.t < 2 && dist2(c.x, c.z, e.pt[0], e.pt[1]) < 13);
      if (hot.length >= 2 || (hot.length && team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, e.pt[0], e.pt[1]) < 22 && t - (q.brain?.lastDamaged ?? -9) < 2)))
        if (this.setupCT(name, team.spend('incgrenade', role.area, e) ? ['flash', 'he', 'fire'] : ['flash', 'he'], 5, 'contact')) return true;
    }
    return false;
  }
  // batch D (ctStopPlant): the planter is locked for 3.2 s - a molotov (then HE) onto the heard plant spot from 7-30 m, a flash for a CT that is swinging at it (< 20 m); each once per 3 m cell and 4-6 s
  stopPlantUtil(ph) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, d = dist2(p.pos.x, p.pos.z, ph.x, ph.z);
    if (d < 7 || d > 30 || t - ph.t > 1.2) return false;
    const key = 'sp:' + Math.round(ph.x / 3) + ',' + Math.round(ph.z / 3), tg = { x: ph.x, y: heightAt(ph.x, ph.z), z: ph.z };
    if (this.has('incgrenade') && !team.usedUtil(key + ':fire', 6) && this.startThrow('incgrenade', tg, 'CT stop-plant fire')) { team.markUtil(key + ':fire'); bump('stopPlant.util.fire'); return true; }
    if (this.has('hegrenade') && !team.usedUtil(key + ':he', 5) && this.startThrow('hegrenade', tg, 'CT stop-plant HE')) { team.markUtil(key + ':he'); bump('stopPlant.util.he'); return true; }
    if (this.swing && this.swing.sp && d < 20 && this.has('flashbang') && !team.usedUtil(key + ':fl', 4) && this.startThrow('flashbang', { x: ph.x, y: tg.y + 2.4, z: ph.z }, 'CT stop-plant flash')) { team.markUtil(key + ':fl'); bump('stopPlant.util.flash'); return true; }
    return false;
  }
  // run 4: the point for the second retake flash: over the T spot / lane on the other side of the bomb from the first flash (> 100 degrees apart), 8-30 m from this bot
  flashOtherSide(bomb, f) {
    const p = this.p, a0 = Math.atan2(f[1] - bomb.z, f[0] - bomb.x);
    let best = null, bs = -Infinity;
    for (const s of this.ppList(bomb.site)) {
      const d = dist2(s.pos[0], s.pos[1], p.pos.x, p.pos.z);
      if (d < 8 || d > 30 || dist2(s.pos[0], s.pos[1], bomb.x, bomb.z) < 4) continue;
      let da = Math.abs(Math.atan2(s.pos[1] - bomb.z, s.pos[0] - bomb.x) - a0); if (da > Math.PI) da = 2 * Math.PI - da;
      if (da < 1.75) continue;
      if (da - d * 0.01 > bs) { bs = da - d * 0.01; best = [(s.pos[0] + bomb.x) / 2, (s.pos[1] + bomb.z) / 2]; }
    }
    return best;
  }
  // post-plant: burn a hideout (a fresh contact near the bomb first, else the usual spots) that is in reach from here
  // run 4: the post-plant spot list of this bot's tier: Normal / Hard (ppDiverse on) the diverse list, Easy the legacy one
  ppDivOn(site) { return !!(BOT_TUNING.ppDiverse && this.sk.tac >= 1 && (TACTICS.postPlantLoc || {})[site]); }
  ppList(site) { return this.ppDivOn(site) ? (TACTICS.postPlantT || {})[site] || [] : ((TACTICS.postPlantEasy || {})[site] || (TACTICS.postPlantT || {})[site] || []); }
  // (round1_fix, retakeFireEntry) a retake molotov may not burn the way the retakers themselves must walk: within 3.5 m of this CT's straight way to the bomb, or of a staging cell of the
  // site (a flame in the B Doors threshold, 26 s left, kept the thrower waiting at 72 HP until the bomb went off with a CT alive)
  onRetakeWay(pt, bomb) {
    if (!BOT_TUNING.retakeFireEntry || this.sk.tac < 1) return false;   // (Normal / Hard only: Easy keeps its throws)
    const p = this.p, ax = p.pos.x, az = p.pos.z, bx = bomb.x - ax, bz = bomb.z - az, l2 = bx * bx + bz * bz || 1;
    const u = Math.max(0, Math.min(1, ((pt[0] - ax) * bx + (pt[1] - az) * bz) / l2));
    if (dist2(pt[0], pt[1], ax + bx * u, az + bz * u) < 3.5) return true;
    const S = TACTICS.staging[bomb.site];
    return !!S && S.spots.concat(S.fallback || []).some(s => dist2(pt[0], pt[1], s[0], s[1]) < 3.5);
  }
  retakeFire(bomb) {
    const p = this.p, team = this.team;
    const list = [];
    for (const c of team.recent(4)) if (c.id && dist2(c.x, c.z, bomb.x, bomb.z) < 14 * MK) list.push([c.x, c.z]);
    for (const q of TACTICS.ctPlan.postPlant[bomb.site]) list.push(q);
    for (const s of this.ppList(bomb.site)) list.push(s.pos);   // (the common post-plant spots are no secret; this bot's tier list)
    const ok = list.filter(q => dist2(q[0], q[1], bomb.x, bomb.z) >= FIRE_CLEAR && dist2(q[0], q[1], p.pos.x, p.pos.z) > 7 && dist2(q[0], q[1], p.pos.x, p.pos.z) < 32 && !this.fireTargetVeto(q, true) && !this.onRetakeWay(q, bomb));   // (noPitFire: the Pit / Side Pit spots and the Long corner are never burnt)
    const keyOf = (q) => 'pp:' + Math.round(q[0] / 3) + ',' + Math.round(q[1] / 3), seen = new Set();
    const free = ok.filter(q => { const k = keyOf(q); if (seen.has(k) || team.usedUtil(k, 14)) return false; seen.add(k); return true; });   // distinct, not already covered
    if (!free.length) return false;
    if (++this.ppTry > 14) { this.ppDone = true; return false; }
    const q = free[this.ppIdx++ % free.length], key = keyOf(q);
    if (!this.startThrow('incgrenade', { x: q[0], y: heightAt(q[0], q[1]), z: q[1] }, 'CT postplant fire')) return false;
    team.markUtil(key); team.markUtil('ppfire'); this.ppDone = true;
    BOT_STATS.ppFire = (BOT_STATS.ppFire || 0) + 1;
    return true;
  }
  // an exec smoke goes on an angle the CTs hold or come from, not on a way in this bot or a mate uses (SPOTS[site].watchT[i]; the stairs and the tunnel mouth are always ours)
  execAngle(site, i) {
    const p = this.p, own = WAYS.own[site];
    if (i === 1 || this.team.members().some(q => own[this.team.laneOf(q)] === i)) return false;
    if (this.team.laneOf(p)) return true;
    const w = SPOTS[site].watchT[i], S = SITES[site], c = center(S), a = [p.pos.x, p.pos.z, p.pos.y];   // (no known way, e.g. after a switch: is it on the path from here?)
    return pathLenVia(a, [w], c) > pathLenVia(a, [], c) + 3;
  }
  // execSmokeWalk: no exec smoke from where we stand: walk (<= 8 m) to the nearest lineup cell (LINEUPS.execSmoke, generated) of a
  // CT angle no teammate has smoked / claimed, and throw it there
  execSmokeWalk(site) {
    const p = this.p, t = this.sim.time, team = this.team, L = (LINEUPS.execSmoke || {})[site];
    if (!L || this.utilGoal) return false;
    let best = null, bd = 8 * MK;
    SPOTS[site].watchT.forEach((w, i) => {
      if (!this.execAngle(site, i)) return;
      const key = 'exec:' + site + ':' + i;
      if (team.usedUtil(key, 12) || this.sim.smokes.some(s => dist2(s.x, s.z, w[0] + 0.5, w[1] + 0.5) < NADE.smokeRadius + 1)) return;
      for (const c of L[i] || []) { const d = dist2(p.pos.x, p.pos.z, c[0], c[1]); if (d < bd && Math.abs(heightAt(c[0], c[1]) - p.pos.y) < 2 * MK) { bd = d; best = { c, w, key }; } }
    });
    if (!best) { bump('execSmoke.noCell'); return false; }
    const tx = best.w[0] + 0.5, tz = best.w[1] + 0.5;
    this.utilGoal = { pos: best.c, id: 'smokegrenade', target: { x: tx, y: heightAt(tx, tz), z: tz }, key: best.key, why: 'T exec smoke', until: t + bd / (4 * MOVE) + 2, loose: true };
    team.markUtil(best.key); bump('execSmoke.walk');
    return true;
  }
  // ---- setups: walk to a learned lineup (setups.js) and throw it. J = { l: the lineup, id2: the grenade, H: the T hit it belongs to, ... }
  setupGo(J) {
    const l = J.l, d = dist2(this.p.pos.x, this.p.pos.z, l.from[0], l.from[1]);
    this.utilGoal = { setup: J, pos: l.from, id: J.id2, target: { x: l.end[0], y: l.end[1] - 0.06, z: l.end[2] }, key: J.key || 'setup', why: J.why || 'T setup ' + l.k, until: J.until ?? this.sim.time + d / (3.5 * MOVE) + 3 };
  }
  // the goal while on it; null = done with it
  setupGoal() {
    const u = this.utilGoal, J = u && u.setup, p = this.p, t = this.sim.time;
    if (!J) return null;
    if (J.done || t > u.until || !(p.nades[u.id] > 0)) { this.utilGoal = null; return null; }
    const l = J.l, d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]), look = [u.target.x, u.target.z];
    this.idleWhy = 'util'; this.idleWhyAt = t;
    if (l.fast && d < 8 && !(this.enemy && this.visible)) { p.ctl.slot = 4; p.ctl.nt = u.id; }   // (in his hand when he gets there)
    if (d > 0.3 || Math.hypot(p.vel.x, p.vel.z) > 0.3) return { goal: u.pos, mode: 'move', tol: 0.15, precise: true, look: d < 6 ? look : undefined };
    if (J.H && l.k === 'flash' && !(J.H.fl && t >= Math.min(J.H.fl + 4, J.H.land - 1.2))) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [look], tol: 50 };   // (the flashes go last)
    const s = this.setupSol(l, u.id);
    J.tries++;
    if (!s) { bump('setup.miss.' + l.k); if (J.tries >= 2) { J.done = 'miss'; this.utilGoal = null; this.nadeCd = t + 1; return null; } return { goal: u.pos, mode: 'move', tol: 0.05, precise: true, look }; }
    this.utilGoal = null;
    this.throwing = { id: u.id, target: u.target, yaw: s[0], pitch: s[1], t0: t, primed: 0, why: u.why, str: l.str, crouch: false, exact: true, settled: true, setup: J, pos: [p.pos.x, p.pos.z], ...(J.rt || J.dg || J.lg ? { peek: false } : null) };
    return { goal: [p.pos.x, p.pos.z], mode: 'move', tol: 50 };
  }
  // the lineup's aim, or a touch beside it, that ends where it should from where the body really stands (at most 5 flights)
  setupSol(l, id) {
    const p = this.p, W = WEAPONS[id], ey = p.pos.y + eyeHeight(false), tol = l.door ? 1.2 : l.k === 'smoke' ? 2.2 : l.k === 'fire' ? 1.7 : 2.5;
    for (const [a, b] of [[0, 0], [0, 0.02], [0, -0.02], [0.02, 0], [-0.02, 0]]) {
      const e = simulateThrow(p.pos.x, ey, p.pos.z, l.yaw + a, l.pitch + b, l.k === 'smoke' ? 6 : W.fuse, l.k === 'fire', l.str);
      if (Math.hypot(e.x - l.end[0], e.y - l.end[1], e.z - l.end[2]) < tol && (l.k !== 'fire' || e.burst)) return [l.yaw + a, l.pitch + b];
    }
    return null;
  }
  // on the way (T): the opening smoke on Mid Doors before Top Mid is crossed, the B Doors smoke from outside the tunnels; each once per team and round
  setupWay(role) {
    const p = this.p, team = this.team, t = this.sim.time, el = t - this.sim.liveStart;
    if (!BOT_TUNING.setups || this.sk.tac < 1 || !this.team.lineups() || this.utilGoal || this.throwing || t < (this.swAt || 0) || !(this.has('smokegrenade') || (TACTICS.midTake?.any && (this.has('molotov') || this.has('flashbang')))) || this.sim.bomb || t - this.lastSeen < 4) return false;
    this.swAt = t + 0.3;
    if (TACTICS.midTake) return this.midTakeSmoke();
    const lane = team.laneOf(p), W = team.wayRoll && team.wayRoll.live === this.sim.liveStart ? team.wayRoll : (team.wayRoll = { live: this.sim.liveStart, mid: Math.random() < 0.6, far: Math.random() < 0.9, jobs: {} });
    if (!lane) return false;
    // a smoke that never left the hand (bumped off the spot, killed, a fight) gives its place back, once
    for (const k in W.jobs) { const o = W.jobs[k], b = o.b; if (o.J.done !== 'thrown' && !o.back && !(b.p.alive && ((b.utilGoal && b.utilGoal.setup === o.J) || (b.throwing && b.throwing.setup === o.J)))) { o.back = true; delete team.util[k]; bump('setup.way.back'); } }
    const mid = lane === 'short' || lane === 'mid', first = mid || !team.usedUtil('way:' + lane, 90), key = mid ? 'way:mid' : first ? 'way:' + lane : 'way:' + lane + ':in';   // (tunnels: the first man shuts the B Doors, the next one smokes the site)
    if ((mid ? !W.mid || el > 16 : !W.far) || team.usedUtil(key, 90)) return false;
    const L = mid ? SETUPS.T['mid:open'].list : SETUPS.T[team.siteT() + ':' + lane].list.filter(l => l.k === 'smoke' && (first ? l.door : l.in));
    if (!L.length || (first && team.doorSmoked(L[0].end))) return false;   // (the door is shut already, or a mate's smoke is on its way there)
    if (!mid && !team.members().some(q => q !== p && team.laneOf(q) === lane && dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 25)) return false;
    let best = null, bs = 0;
    for (const l of L) { const d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]), s = l.s * (1 - d / 14) * (0.6 + 0.8 * Math.random()); if (d < 9 && s > bs && Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) < 2) { bs = s; best = l; } }
    if (!best) return false;
    team.markUtil(key); bump('setup.' + key);
    const J = { l: best, id2: 'smokegrenade', tries: 0, done: null, at: 0, until: t + 6, why: 'T setup way' };
    W.jobs[key] = { J, b: this, back: !!(W.jobs[key] && W.jobs[key].back) };
    this.setupGo(J);
    return true;
  }
  // ---- midTake (a map with TACTICS.midTake): the Ts whose way leads over Mid wait out of sight until the smokes on the Window and Connector stand
  midTakeLane(q) {
    const r = this.team.roles.get(q.id), o = TACTICS.midTake.over;
    if (!r || r.midGo || r.lurk || !(r.def ? (TACTICS.midTake.any ? [r.def.pos] : []) : r.route).some(v => v[0] > o[0] && v[1] > o[1] && v[0] < o[2] && v[1] < o[3])) return null;
    for (const [kind, b] of Object.entries(TACTICS.midTake.by)) if (r.route.some(v => v[0] > b[0] && v[1] > b[1] && v[0] < b[2] && v[1] < b[3])) return kind;
    return 'default';
  }
  midTakeState() {
    const team = this.team, live = this.sim.liveStart;
    return team.mt && team.mt.live === live ? team.mt : (team.mt = { live, on: Math.random() < TACTICS.midTake.p, first: 0, go: 0, jobs: {} });
  }
  // a smoke still to be thrown for the group: go to one of its lineups. Anybody near one throws, also somebody bound elsewhere
  midTakeSmoke() {
    const p = this.p, team = this.team, t = this.sim.time, M = this.midTakeState();
    if (!M.on || M.go) return false;
    const lead = team.members().find(q => this.midTakeLane(q));
    if (!lead) return false;
    for (const k of TACTICS.midTake.smokes[this.midTakeLane(lead)]) {
      const o = M.jobs[k];
      if (o) {   // (a smoke that never left the hand gives its place back, once)
        const b = o.b;
        if (o.J.done === 'thrown' || o.back || (b.p.alive && ((b.utilGoal && b.utilGoal.setup === o.J) || (b.throwing && b.throwing.setup === o.J)))) continue;
      }
      let best = null, bs = 0;
      if (k === TACTICS.midTake.last && TACTICS.midTake.smokes[this.midTakeLane(lead)].some(j => {   // (the flash goes last: not before one still on its way, nor for 3 s while a mate can yet throw another)
        if (j === k) return false;
        const o = M.jobs[j], id = NADE_OF[SETUPS.T['mid:' + j]?.list[0]?.k];
        return o ? o.J.done !== 'thrown' && t < o.J.until : (!M.first || t - M.first < 3) && team.members().some(q => q.nades[id] > 0 && dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 30);
      })) continue;
      const all = (SETUPS.T['mid:' + k] || { list: [] }).list;
      if (all.length && !this.has(NADE_OF[all[0].k])) continue;
      for (const l of all) { const d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]), s = l.s * (1 - d / 22) * (0.6 + 0.8 * Math.random()); if (d < 16 && s > bs && Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) < 2.5) { bs = s; best = l; } }
      if (!best) continue;
      const J = { l: best, id2: NADE_OF[best.k], tries: 0, done: null, at: 0, until: t + 9, why: 'T mid take' };
      M.jobs[k] = { J, b: this, back: !!o }; bump('midTake.smoke.' + k);
      this.setupGo(J);
      return true;
    }
    return false;
  }
  // hold at the edge of Mid until the smokes stand; null = go
  midTakeWait(role) {
    const T = TACTICS.midTake, p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!T || !role || !BOT_TUNING.setups || this.sk.tac < 1 || !this.midTakeLane(p) || dist2(p.pos.x, p.pos.z, ...T.wait[0]) > 9) return null;
    const M = this.midTakeState(), jobs = Object.values(M.jobs).map(o => o.J);
    if (!M.on || (team.plan && team.plan.rush) || this.urgent() || this.noWait || sim.phaseEnd - t < 40 || (this.enemy && this.visible)) { role.midGo = true; return null; }
    if (!M.first) M.first = t;
    if (!M.go) {
      const want = T.smokes[this.midTakeLane(p)], open = want.filter(k => !M.jobs[k]), ids = T.any ? open.map(k => NADE_OF[SETUPS.T['mid:' + k]?.list[0]?.k]) : ['smokegrenade'], left = team.members().some(q => ids.some(id => q.nades[id] > 0) && dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 30);
      const busy = jobs.some(J => J.done !== 'thrown' && !J.done && t < J.until), up = Math.max(0, ...jobs.filter(J => J.done === 'thrown').map(J => J.at + J.l.air + 0.6));
      if (!busy && t >= up && (!open.length || !left || t - M.first > 5) || t - M.first > 16) { M.go = t; bump('midTake.go.' + jobs.filter(J => J.done === 'thrown').length + (open.length && left ? '.left' : '')); }
    }
    if (M.go) { role.midGo = true; return null; }
    this.idleWhy = 'grpWait'; this.idleWhyAt = t;
    return { goal: T.wait[p.id % T.wait.length], mode: 'hold', watch: T.watch, tol: 0.7, run: true };
  }
  // CT: a lineup onto the way in called name (kinds: which grenades), at most maxWalk away
  setupCT(name, kinds, maxWalk, why) {
    const S = BOT_TUNING.setupsCT && this.sk.tac >= 1 && this.team.lineups() && SETUPS.CT[name], p = this.p, team = this.team, t = this.sim.time;
    if (!S || this.utilGoal || this.throwing) return false;
    const L = [];
    for (const l of S.list) {
      const id = l.k === 'smoke' ? 'smokegrenade' : l.k === 'fire' ? 'incgrenade' : l.k === 'he' ? 'hegrenade' : 'flashbang', d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]);
      if (!kinds.includes(l.k) || !this.has(id) || d > maxWalk || Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) > 2) continue;
      if (team.usedUtil(name + ':' + l.k, l.k === 'smoke' ? 14 : 7)) continue;
      L.push([l.s * (1 - d / (maxWalk + 8)) * (0.6 + 0.8 * Math.random()), l, id]);
    }
    for (const [, l, id] of L.sort((a, b) => b[0] - a[0]).slice(0, 3)) {
      const pt = [l.end[0], l.end[2]];
      if ((l.k === 'fire' && this.fireTargetVeto(pt, true)) || (l.k === 'smoke' && this.smokeTargetVeto(pt))) continue;
      if (l.k !== 'flash' && team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, pt[0], pt[1]) < 4.5)) continue;
      team.markUtil(name + ':' + l.k); bump('setup.ct.' + l.k); bump('setup.ct.' + name + '.' + why);
      this.setupGo({ l, id2: id, tries: 0, done: null, at: 0, key: name + ':' + l.k, why: 'CT setup ' + l.k });
      return true;
    }
    return false;
  }
  // throw from here if it works, otherwise walk to a nearby validated spot first
  useEntryUtil(id, e, pt, maxWalk, why) {
    const p = this.p, team = this.team;
    const kind = WEAPONS[id].nade;
    const key = e.name + ':' + kind;
    const target = { x: pt[0], y: heightAt(pt[0], pt[1]), z: pt[1] };
    if (kind === 'fire' && BOT_TUNING.fireBack && p.team === 'CT' && !this.sim.bomb && team.backCut(this.sim.fireCells(pt[0], target.y, pt[1]), p.id)) {   // (burn the known Ts in front of the mate instead)
      for (const c of team.recentEnemies(3)) if (dist2(c.x, c.z, p.pos.x, p.pos.z) > 7 && !team.members(false).some(q => dist2(q.pos.x, q.pos.z, c.x, c.z) < 5)
        && this.startThrow(id, { x: c.x, y: heightAt(c.x, c.z), z: c.z }, 'CT support fire')) { team.markUtil(key); bump('fire.back.ahead'); return true; }
      this.nadeCd = this.sim.time + 1; bump('fire.back.entry'); return false;
    }
    if (kind === 'fire' && this.fireTargetVeto(pt)) { this.nadeCd = this.sim.time + 4; return false; }   // (noPitFire: that entry's pool would burn the Pit / the holders' way back: no walk to a lineup either; fireDedupe: a teammate's fire already denies it)
    if (kind === 'smoke' && this.smokeTargetVeto(pt)) { this.nadeCd = this.sim.time + 4; return false; }   // (fireDedupe: that way in is already smoked)
    if (this.startThrow(id, target, why)) { team.markUtil(key); return true; }
    this.nadeCd = 0;
    if (this.utilGoal) return false;
    if (this.setupCT(e.name, [kind], Math.max(5, maxWalk), 'entry')) return true;   // (a learned lineup: over the roofs / off a wall)
    const spots = (kind === 'fire' ? e.fireFrom : e.smokeFrom) || [];
    // nearest lineup spot that still works with the current grenade physics (baked lists can go stale)
    let best = null, bd = maxWalk;
    for (const s of spots.map(s => [dist2(p.pos.x, p.pos.z, s[0], s[1]), s]).filter(x => x[0] < maxWalk).sort((a, b) => a[0] - b[0])) {
      if (planThrow(id, s[1][0], heightAt(s[1][0], s[1][1]) + eyeHeight(false), s[1][1], target)) { bd = s[0]; best = s[1]; break; }
    }
    if (!best) { this.nadeCd = this.sim.time + 1.5; return false; }
    this.utilGoal = { pos: best, id, target, key, why, until: this.sim.time + bd / (4 * MOVE) + 2 };
    team.markUtil(key);   // claim it so teammates don't double up
    return true;
  }

  // Early "take space" throw (planEarlyUtil; Normal / Hard CT): one step of role.eu at a time - walk to a strict lineup cell of
  // TACTICS.earlyUtil and throw from there (the throw is solved again from where the body stands, strictThrow: <= 1.5 m).
  // Aborts: late (el 20 s), a contact within 14 m, the team needs us elsewhere, a teammate in the cloud / fire, the target is
  // already smoked / burning or another bot threw that entry. Returns true when it started a walk or a throw.
  earlyUtil(role, fresh) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, el = t - sim.liveStart;
    if (this.utilGoal || this.throwing || !this.tacRoll) return false;
    const u = role.eu.find(s => !s.done);
    if (!u) { role.eu = null; return false; }
    const D = TACTICS.earlyUtil[u.site], tg = D[u.kind];
    const endAll = (why) => { for (const s of role.eu) s.done = true; bump('ctUtil.abort'); bump('ctUtil.abort.' + why); return false; };
    const endOne = (why) => { u.done = true; bump('ctUtil.skip.' + why); return false; };
    if (el > u.until) return endAll('late');
    if (role.rotated || role.support || role.flank || role.fall || this.saving || team.lost[role.area] || (team.rotation && team.rotation.site === u.site && !(BOT_TUNING.earlyBusyLong && role.block && role.block.long))) return endAll('busy');   // (round1_fix, earlyBusyLong: the rotation to A is made by the Long holder's own early footsteps / calls: it must not end his smoke; `lost` and `danger` still do)
    if (fresh.some(c => c.id && t - c.t < 3 && dist2(c.x, c.z, p.pos.x, p.pos.z) < 14)) return endAll('danger');
    if (!this.has(u.id)) return endOne('noNade');
    if (u.prev && !u.prev.done) return false;   // our own earlier step first
    if (u.prev || u.after) {   // a step behind another waits for it (own: its release; teammate's: its marked throw), then the gap
      let ref = -1;
      if (u.prev) ref = u.prev.doneAt;
      else { const ft = D[u.after.split(':')[1]]; for (const n of team.ownNades) if (dist2(n.x, n.z, ft[0], ft[1]) < 3) ref = Math.max(ref, n.t); }   // (the teammate's release)
      if (ref >= 0) { if (t - ref < u.gap) return false; }
      else if (u.after) { if (!u.waitAt) u.waitAt = t; if (t - u.waitAt < 6) return false; }
    }
    if (!u.claimed && team.usedUtil(u.key, 14)) return endOne('used');   // (another bot threw this entry: reactive smoke / molotov)
    const atTg = (pt, r) => dist2(pt[0], pt[1], tg[0], tg[1]) < r;
    if (u.kind === 'smoke' ? sim.smokes.some(s => atTg([s.x, s.z], 4) && s.until - t > 4) : sim.fires.some(f => atTg([f.x, f.z], 5))) return endOne('already');
    if (BOT_TUNING.earlyFireSmoked && u.kind === 'fire' && sim.smokes.some(s => atTg([s.x, s.z], 4) && s.until - t > 0)) return endOne('smoked');   // (round2_fix: a molotov that bursts inside a cloud fizzles: 6 of 105 early targets)
    if (BOT_TUNING.fireDedupe) {   // (misc 3: a teammate's - the human's included - fire / smoke already denies this way in, or is on its way: this step is not thrown)
      const d = team.dupVeto(u.kind, tg[0], tg[1], u.kind === 'fire' ? sim.fireCells(tg[0], heightAt(tg[0], tg[1]), tg[1]) : null, p.id);
      if (d) { this.dupBump(d, u.kind, 'early'); return endOne('dup'); }
    }
    if (team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, tg[0], tg[1]) < 4)) return endOne('friend');
    if (u.kind === 'fire' && team.backCut(sim.fireCells(tg[0], heightAt(tg[0], tg[1]), tg[1]), p.id)) return endOne('back');
    if (!u.cell) {
      if (u.prev && u.prev.cell) u.cell = u.prev.cell;
      else {
        // (noPitFire off: the old cell list, two thirds of it on / beside the Pit slope; ctLongDoors: the cells nearest to the holder's hold spot, so the throw is made where he then stands)
        const from = u.site === 'A' && !BOT_TUNING.noPitFire && D.fromOld ? D.fromOld : D.from, ref = BOT_TUNING.ctLongDoors && role.block && role.block.long && role.block.door ? role.block.pos : [p.pos.x, p.pos.z];
        const L = from.filter(c => this.fireFree(c[0], c[1], heightAt(c[0], c[1])) && !team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, c[0], c[1]) < 1.2))
          .map(c => [dist2(ref[0], ref[1], c[0], c[1]), c]).sort((a, b) => a[0] - b[0]).slice(0, 3);
        if (!L.length) return endOne('noCell');
        u.cell = L[Math.floor(Math.random() * L.length)][1];
      }
    }
    const d = dist2(p.pos.x, p.pos.z, u.cell[0], u.cell[1]);
    if (d > 75 * MK) return endOne('far');
    u.target = { x: tg[0], y: heightAt(tg[0], tg[1]), z: tg[1] };
    if (d < 0.35 && Math.hypot(p.vel.x, p.vel.z) < 0.5) {
      this.nadeCd = 0;
      if (this.strictNow(u.id, u.target, 'CT early ' + u.ctr, u)) return true;
      this.nadeCd = t + 1;
      if (++u.tries >= 2) return endOne('noThrow');
      return false;
    }
    this.utilGoal = { pos: u.cell, id: u.id, target: u.target, key: u.key, why: 'CT early ' + u.ctr, until: t + d / (4 * MOVE) + 3, strict: true, eu: u };
    if (!u.claimed) { u.claimed = true; team.markUtil(u.key); bump('ctUtil.walk'); }   // (claimed so the reactive entry utility does not double up)
    return true;
  }
  strictSol(id, target) {
    const p = this.p, ey = p.pos.y + eyeHeight(p.crouch), sol = strictThrow(id, p.pos.x, ey, p.pos.z, target);
    return sol && this.fireVetoSol(id, sol, ey) ? null : sol;
  }
  // noPitFire (CT, molotovs; any difficulty): the pool a throw really makes (the real grenade physics from here + the sim's own flood fill) may not reach the Pit (never) nor the Long A / A Ramp
  // fall-back path (while a Long holder is out). fireTargetVeto = the same test on the pool around a target (entry fire, post-plant / retake spots), before any walk or throw.
  fireVetoSol(id, sol, ey) {
    const W = WEAPONS[id];
    const fire = W.nade === 'fire', dd = BOT_TUNING.fireDedupe && (fire || W.nade === 'smoke');
    if (this.p.team !== 'CT' || !((BOT_TUNING.noPitFire && fire) || dd)) return false;
    const p = this.p, end = simulateThrow(p.pos.x, ey, p.pos.z, sol.yaw, sol.pitch, fire ? W.fuse : 5, fire, sol.str);
    if (!this.sim.bomb && this.sk.tac >= 1) {
      const lane = this.team.fireLane(end.x, end.z);
      if ((lane === B_TUNNEL.name || (W.nade === 'smoke' && lane === 'Long Doors')) &&
          this.team.entranceHasFriendlyFire(lane)) return true;
    }
    let cells = null;
    if (fire) {
      if (!(end.burst || end.rest)) return false;   // (still in the air at the fuse: it fizzles)
      cells = this.sim.fireCells(end.x, standHeight(end.x, end.z, end.y - NADE.radius), end.z);
      if (BOT_TUNING.noPitFire) { const v = this.team.fireVeto(cells); if (v) { bump('fire.veto.' + v); return true; } }
      if (this.team.backCut(cells, p.id)) { bump('fire.back.throw'); return true; }
    }
    if (dd) { const d = this.team.dupVeto(W.nade, end.x, end.z, cells, p.id); if (d) { this.dupBump(d, W.nade, 'throw'); return true; } }
    return false;
  }
  fireTargetVeto(pt, quiet) {
    if (this.p.team !== 'CT' || !(BOT_TUNING.noPitFire || BOT_TUNING.fireDedupe)) return false;
    const cells = this.sim.fireCells(pt[0], heightAt(pt[0], pt[1]), pt[1]);
    if (BOT_TUNING.noPitFire) { const v = this.team.fireVeto(cells); if (v) { if (!quiet) bump('fire.veto.target.' + v); return true; } }
    if (this.team.backCut(cells, this.p.id)) { if (!quiet) bump('fire.back.target'); return true; }
    if (BOT_TUNING.fireDedupe) { const d = this.team.dupVeto('fire', pt[0], pt[1], cells, this.p.id); if (d) { if (!quiet) this.dupBump(d, 'fire', 'target'); return true; } }
    return false;
  }
  // fireDedupe: a smoke spot a teammate's cloud (the human's included) already covers, or whose lane is already smoked
  smokeTargetVeto(pt) {
    if (this.p.team !== 'CT' || !BOT_TUNING.fireDedupe) return false;
    const d = this.team.dupVeto('smoke', pt[0], pt[1], null, this.p.id);
    if (d) this.dupBump(d, 'smoke', 'target');
    return !!d;
  }
  // counters: fire.dup / smoke.dup = throws (attempts: a bot asks again after its pause) refused as repeats, by stage (throw = the solved throw, target = before any walk,
  // early = the early plan step, late = just before the pin), by reason (spot / lane / smoke) and by whose pool it repeats (human / bot / own)
  dupBump(d, kind, stage) {
    const k = (kind === 'fire' ? 'fire' : 'smoke') + '.dup';
    bump(k); bump(k + '.' + stage + '.' + d.why); bump(k + '.by.' + d.by);
  }
  strictNow(id, target, why, eu) {
    const p = this.p, sol = this.strictSol(id, target);
    if (!sol) return false;
    this.throwing = { id, target, yaw: sol.yaw, pitch: sol.pitch, t0: this.sim.time, primed: 0, why, str: sol.str, crouch: p.crouch, exact: true, strict: true, eu };
    return true;
  }

  // throwRecheck: does the planned aim, thrown from where the body is now (with its velocity: the sim adds it), still land where
  // planThrow would accept it? 'ok' / 'wait' (not from here at this speed: slow down first) / 'reaim' (solved again from here:
  // T's aim updated, turn first) / 'lost' (no throw from here). Only a throw that would miss makes the bot wait.
  throwCheck(T) {
    const p = this.p, W = WEAPONS[T.id], ey = p.pos.y + eyeHeight(p.crouch);
    if (W.nade === 'flash') {
      if (!T.pos) T.pos = [p.pos.x, p.pos.z];
      if (Math.hypot(p.pos.x - T.pos[0], p.pos.z - T.pos[1]) < 0.4) return 'ok';
    } else {
      if (T.okAt && Math.hypot(p.pos.x - T.okAt[0], p.pos.z - T.okAt[1]) < 0.05 && Math.hypot(p.vel.x, p.vel.z) < 0.1) return 'ok';   // (checked here already)
      T.okAt = null;
      const e = simulateThrow(p.pos.x, ey, p.pos.z, T.yaw, T.pitch, W.nade === 'smoke' || (W.nade === 'fire' && !BOT_TUNING.fireFuse) ? 5 : W.fuse, W.nade === 'fire', T.str, p.vel);
      const tol = W.nade === 'fire' ? 2.5 : 4;
      if (Math.hypot(e.x - T.target.x, e.z - T.target.z) < tol && Math.abs(e.y - T.target.y) < 1.6 && (W.nade !== 'fire' || e.burst || e.rest) && landUseful(e, T.target)) { T.okAt = [p.pos.x, p.pos.z]; return 'ok'; }
    }
    if (Math.hypot(p.vel.x, p.vel.z) > 0.3) return 'wait';   // (moving: the aim is solved for a standing throw)
    const sol = planThrow(T.id, p.pos.x, ey, p.pos.z, T.target, (a, b) => this.sim.los(a, b));
    if (!sol) return 'lost';
    T.yaw = sol.yaw; T.pitch = sol.pitch; T.pos = [p.pos.x, p.pos.z];
    if (!T.primed) T.str = sol.str;
    else if (sol.str !== T.str) return 'lost';   // (the pin is out with the buttons of the old strength)
    return 'reaim';
  }

  // Only throw if the real grenade physics says it will end up near the target: try a flat
  // throw first, then a high lob over whatever is in the way.
  startThrow(id, target, why) {
    const p = this.p, t = this.sim.time;
    if (p.team === 'CT' && this.sim.bomb && !this.sim.bomb.done && !(why === 'CT bomb smoke' && dist2(p.pos.x, p.pos.z, target.x, target.z) < 11 * MK && !this.team.recent(2).some(c => c.id)) && this.rtuSeen(this.sim.bomb)) { this.nadeCd = t + 0.5; bump('rtu.exposed'); return false; }
    const sol = planThrow(id, p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z, target, (a, b) => this.sim.los(a, b));
    if (sol && this.fireVetoSol(id, sol, p.pos.y + eyeHeight(p.crouch))) { this.nadeCd = t + 1.5; return false; }
    if (sol) {
      this.throwing = { id, target, yaw: sol.yaw, pitch: sol.pitch, t0: t, primed: 0, why, str: sol.str, crouch: p.crouch };   // (the stance it was validated in: kept until the release)
      return true;
    }
    this.nadeCd = t + 1.5;
    return false;
  }

  updateThrow(dt) {
    const T = this.throwing, p = this.p, c = p.ctl, sim = this.sim, t = sim.time;
    if (!T.primed && T.contact && !this.isLiveContact(T.contact)) { this.throwing = null; return; }
    if (!T.primed && T.longExec && !sim.players.get(T.longExec.entry)?.alive) { this.throwing = null; return; }
    if (!T.primed && T.setup && T.setup.rt && this.enemy && this.visible) { this.throwing = null; return; }
    c.slot = 4; c.nt = T.id; c.scoped = false;
    if (!(p.nades[T.id] > 0) && !T.primed) { this.throwing = null; return; }
    const yaw = T.yaw, pitch = T.pitch;
    this.turnTo(yaw, pitch, dt, 12, 9);
    if (p.slot !== 4 || sim.curWeaponId(p) !== T.id) { if (t - T.t0 > 2.5) this.throwing = null; return; }
    const near = T.setup ? 0.006 : 0.04, aimed = Math.abs(wrapAngle(yaw - p.yaw)) < near && Math.abs(pitch - p.pitch) < near;
    if (T.setup && !T.primed && (T.setup.done || dist2(p.pos.x, p.pos.z, T.pos[0], T.pos[1]) > 0.15)) { this.throwing = null; return; }   // (called off, or pushed off the lineup)
    if (!T.primed) {
      // an exact throw (exactThrow: must land within 1.5 m) is re-planned from where the body has come to rest, before the
      // pin is pulled; no landing that close from here -> no throw
      if (T.exact) {
        if (Math.hypot(p.vel.x, p.vel.z) > 0.05) { if (t - T.t0 > 2.5) this.throwing = null; return; }
        if (!T.settled) {
          T.settled = true;
          const S = T.strict ? this.strictSol(T.id, T.target) : this.exactSol(T.id, T.target);
          if (!S) { this.throwing = null; stat('exactThrowLost'); if (T.eu && ++T.eu.tries >= 2) T.eu.done = true; return; }
          T.yaw = S.yaw; T.pitch = S.pitch; T.str = S.str;
          return;
        }
      }
      if (!T.exact && BOT_TUNING.throwRecheck) {   // (the throw was solved where the walk / a push left us: still good from here, at this speed? else wait to slow down / re-aim)
        const r = this.throwCheck(T);
        if (r === 'wait') { if (t - T.t0 > 2.5) { this.throwing = null; this.nadeCd = t + 1.5; bump('throw.lostMoving'); } return; }
        if (r === 'lost') { this.throwing = null; this.nadeCd = t + 1.5; bump('throw.lost'); return; }
        if (r === 'reaim') return;
      }
      if (t >= p.nextFire) {
        if (this.dupLate(T)) return;
        if (this.ffVeto(T)) return;
        if (this.flashVeto(T)) return;
        this.holdPin(T); T.primed = t;
      }
      return;
    }
    const holdMax = 1.2;
    if ((!aimed || Math.hypot(p.vel.x, p.vel.z) > 0.6) && t - T.primed < holdMax) { this.holdPin(T); return; }
    // the last look before the release (a push while the pin was out moves the throw): re-aim from here if it no longer lands
    if (BOT_TUNING.throwRecheck && !T.exact && t - T.primed < holdMax) {
      const r = this.throwCheck(T);
      if (r !== 'ok') { this.holdPin(T); if (r === 'lost') T.lostAt ??= t; bump('throw.holdPrimed.' + r); return; }
    }
    if (T.lostAt) bump('throw.lostPrimed');
    // release: the sim throws on the tick fire goes up
    c.fire = false;
    this.throwing = null;
    this.nadeCd = t + (BOT_TUNING.ctQuickNade && p.team === 'CT' && !sim.bomb && adv(this.sk) && this.team.underHit((this.team.roles.get(p.id) || {}).area) ? rnd(0.5, 1) : rnd(3, 6));
    if (T.id === 'flashbang') this.flashAwayStart(T);
    if (T.longExec && T.longExec.popAt && T.longPop) { T.longExec.goAt = t + WEAPONS.flashbang.fuse; bump('longOpening.flash2'); }
    else if (T.longExec) {
      T.longExec.popAt = t + WEAPONS.flashbang.fuse;
      bump('longOpening.flash');
      if (T.longPop) { T.longExec.goAt = T.longExec.dbl ? Infinity : T.longExec.popAt; bump('longOpening.pop.' + (T.longExec.why || '?')); }
    } else if (T.id === 'flashbang' && BOT_TUNING.flashPlay) { if (T.end) flashPush(sim, p, T.end); this.flashPeek(T); }
    if (T.longBurn) {
      T.longBurn.used = true;
      this.team.markUtil('longHE:' + T.longBurn.fireId);
    }
    this.team.ownNades.push({ x: T.target.x, z: T.target.z, t });
    if (T.id === 'smokegrenade' && p.team === 'CT' && this.team.midPlay() && dist2(T.target.x, T.target.z, ...mapTacticPoint(44, 30)) < 6 * MK) bump(T.why === 'CT entry smoke' ? 'midNoSmoke.reactive' : 'midNoSmoke.leak');   // (a Mid Doors smoke with a Mid player forward: 'leak' must stay 0)
    if (T.eu) {   // an early "take space" throw left the hand: the next step of that plan (1.5-3 s) is not held back by the usual 3-6 s pause
      T.eu.done = true; T.eu.doneAt = t; this.team.markUtil(T.eu.key); bump('ctUtil.' + T.eu.ctr); this.nadeCd = t + 0.8;
    }
    if (T.setup) { T.setup.done = 'thrown'; T.setup.at = t; bump((T.setup.rt ? 'rtu.' : 'setup.') + 'thrown.' + p.team + '.' + T.setup.l.k); this.nadeCd = t + (T.setup.rt ? 0.2 : 1); }
    if (T.why) stat(T.why);
  }

  // flashMate (Normal / Hard): the last look before the pin comes out - where the flash will pop (the real throw physics), who of the team would be blind for 0.9 s+ (the sim's own formula,
  // a walking mate also at the place it will have reached). True = the throw is dropped (the flash stays in the inventory; after 3 vetoes in a round: 8 s without a flash)
  flashVeto(T) {
    if (T.id !== 'flashbang' || this.sk.tac < 1 || !(BOT_TUNING.flashMate || BOT_TUNING.flashAway)) return false;
    const p = this.p, sim = this.sim, t = sim.time, ey = p.pos.y + eyeHeight(p.crouch);
    const e = simulateThrow(p.pos.x, ey, p.pos.z, T.yaw, T.pitch, WEAPONS.flashbang.fuse, false, T.str);
    T.end = [e.x, e.y, e.z];
    if (!BOT_TUNING.flashMate) return false;
    // a mate who would be blind for 0.9 s+: a BOT mate that is free (nobody in view, not planting / defusing, not itself in a flash) is called to look away at the release (flashAwayStart);
    // a human mate, or a bot that cannot look away, vetoes the throw
    let veto = false; const warn = [];
    for (const q of sim.players.values()) {
      if (q === p || !q.alive || q.team !== p.team) continue;
      let d = blindDur(q.pos.x, q.pos.y, q.pos.z, q.crouch, q.yaw, q.pitch, T.end);
      if (Math.hypot(q.vel.x, q.vel.z) > 1) d = Math.max(d, blindDur(q.pos.x + q.vel.x * 0.8, q.pos.y, q.pos.z + q.vel.z * 0.8, q.crouch, q.yaw, q.pitch, T.end));
      if (d < 0.9) continue;
      const b = q.brain;
      if (b && BOT_TUNING.flashAway && b.sk.tac >= 1 && !(b.enemy && b.visible) && !q.planting && !q.defusing && !b.blind() && !b.throwing && t - b.lastDamaged > 1) warn.push(b); else veto = true;
    }
    bump('flash.checked');
    if (!veto) { T.warn = warn; return false; }
    bump('flash.mateVeto'); bump('flash.mateVeto.' + String(T.why || '?').replace(/^(T|CT) /, ''));
    if (T.longExec) T.longExec.tries++;
    this.throwing = null; this.nadeCd = t + (++this.fvN >= 3 ? 8 : 1.6);
    return true;
  }
  // flashAway: our own flash left the hand and its pop is in our view (it would blind us for 1 s+): look away from it (180 degrees off), standing, until just after the pop
  flashAwayStart(T) {
    if (!BOT_TUNING.flashAway || this.sk.tac < 1 || this.sim.phase !== 'live') return;
    const p = this.p, t = this.sim.time, W = WEAPONS.flashbang;
    const end = T.end || (() => { const e = simulateThrow(p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z, T.yaw, T.pitch, W.fuse, false, T.str); return [e.x, e.y, e.z]; })();
    bump('flash.thrown'); bump('flash.thrown.' + String(T.why || '?').replace(/^(T|CT) /, ''));
    for (const q of this.sim.players.values()) {   // (the flash call: every free bot mate who would be blind for 0.9 s+ looks away, judged from where it is now)
      const b = q.brain;
      if (q === p || !q.alive || q.team !== p.team || !b || b.fAway || b.sk.tac < 1 || (b.enemy && b.visible) || q.planting || q.defusing || b.blind() || b.throwing || t - b.lastDamaged <= 1) continue;
      let d = blindDur(q.pos.x, q.pos.y, q.pos.z, q.crouch, q.yaw, q.pitch, end);
      if (Math.hypot(q.vel.x, q.vel.z) > 1) d = Math.max(d, blindDur(q.pos.x + q.vel.x * 0.8, q.pos.y, q.pos.z + q.vel.z * 0.8, q.crouch, q.yaw, q.pitch, end));
      if (d >= 0.9) { b.fAway = { from: end, until: t + W.fuse + 0.1 }; bump('flash.mateWarn'); }
    }
    if (blindDur(p.pos.x, p.pos.y, p.pos.z, p.crouch, T.yaw, T.pitch, end) < 1) return;
    this.fAway = { from: end, until: t + W.fuse + 0.1 };
    bump('flash.away');
  }
  flashAwayAct(dt) {
    const A = this.fAway, p = this.p, t = this.sim.time;
    if (t > A.until || (this.enemy && this.visible) || p.planting || p.defusing || this.urgent() || this.blind() || this.fleeBlast()) { this.fAway = null; return false; }
    if (this.swing && this.swing.hold && t < this.swing.until && t < A.until - 0.6) return false;   // (a coop push keeps running, turns away just before the pop)
    const dx = A.from[0] - p.pos.x, dz = A.from[2] - p.pos.z, d = Math.hypot(dx, dz);
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    if (d > 0.3) this.lookAt({ x: p.pos.x - dx / d * 8, y: p.pos.y + 1.4 * BK, z: p.pos.z - dz / d * 8 }, dt, 9);
    this.movedAt = t;
    return true;
  }
  // awpShift (Normal / Hard, needs the smoke-retreat machinery): a bolt-action shot fired, 0.3-0.5 s later nobody in view (the target died / left): the shooter's line of fire is
  // the line of the shot, the retreat is the smoke retreat (cover from that line, crouched behind it if need be, 2.5-4 s, then often another hold)
  awpWatch() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (p.lastShot !== this.awpSeen) {
      this.awpSeen = p.lastShot;
      const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id];
      if (W && W.type === 'sniper' && W.rof > 0.9 && sim.phase === 'live' && t - p.lastShot < 0.15 && !this.sret && this.smokeOn()) {
        const f = dirFromAngles(p.yaw, p.pitch), L = Math.hypot(f[0], f[2]);
        if (L > 0.2) { this.awpAt = t + rnd(0.15, 0.3); this.awpDir = [f[0] / L, f[2] / L]; bump('awpShift.shot'); }
      }
    }
    if (this.awpAt && t >= this.awpAt) { this.awpAt = 0; this.awpSignal(this.awpDir); }
  }
  awpSignal(back) {
    const p = this.p, sim = this.sim, t = sim.time, S = this.sfx, team = this.team;
    if (!team || this.sret || !this.smokeOn()) return;
    if (this.enemy && this.visible) { bump('awpShift.fight'); return; }
    if (t < S.cdUntil) { bump('awpShift.cooldown'); return; }
    if (this.urgent() || p.planting || p.defusing || this.throwing || this.fleeBlast() || this.saving || (sim.bomb && !sim.bomb.done && p.team === 'CT')) return;
    const key = 'A' + Math.round(Math.atan2(back[1], back[0]) / 0.25) + ':' + Math.floor(p.pos.x / 2) + ',' + Math.floor(p.pos.z / 2);
    const ban = S.ban.get(key), n = S.lines.get(key) || 0;
    if ((ban && t < ban) || n >= 2) { if (n >= 2 && !ban) S.ban.set(key, t + 20); bump('awpShift.antiLoop'); return; }
    if (Math.random() >= this.sk.sret) { S.cdUntil = t + 3; bump('awpShift.skip'); return; }
    const role = p.team === 'CT' ? team.roles.get(p.id) : null;
    const lastDef = !!role && (role.area === 'A' || role.area === 'B') && team.pressure(role.area).p > 1.5 && !team.members(false).some(q => q !== p && (team.roles.get(q.id) || {}).area === role.area);
    S.lines.set(key, n + 1); S.cdUntil = t + 6;
    this.sret = { phase: 'react', t0: t, at: t, back, from: [p.pos.x, p.pos.z, p.pos.y], key, kind: 'awp', tgt: null, pts: null, area: role ? role.area : null, lastDef };
    bump('awpShift.start');
  }
  // awpDuck (Normal / Hard): the bolt of an AWP / Scout is cycling (0.5-2 s to the next round) while an enemy is in view 7+ m away - the usual way an AWPer dies (93 % of its deaths are duels):
  // step to a cell within 4 m that is hidden from that enemy's eye (head, chest, knees), face it, and be back when the bolt is ready. At most 3 times a round, 5 s apart.
  awpDuckAct(dt) {
    const p = this.p, sim = this.sim, t = sim.time;
    let D = this.duck;
    if (D) {
      const e = this.enemy;
      if (t > D.until || !p.alive || this.urgent() || p.planting || p.defusing || this.fleeBlast() || this.throwing || !e || t - this.lastDamaged < 0.15 && p.hp < 40) { this.duck = null; this.duckCd = t + 5; return false; }
      const d = dist2(p.pos.x, p.pos.z, D.tgt[0], D.tgt[1]), W = WEAPONS[sim.curWeaponId(p)];
      if (d > 0.35 && t < D.goUntil) { this.navigate(D.tgt, W); if (d < 2) this.wish.speed = this.arriveSpeed(D.tgt, d, 0.25); }
      else this.wish = { x: 0, z: 0, speed: 0, jump: false };
      this.movedAt = t;
      // face where it was last SEEN (hidden now: no tracking it through the wall)
      this.lookAt(this.visible || !this.lastSeenPos ? { x: e.pos.x, y: e.pos.y + 1.4 * BK, z: e.pos.z } : this.lastSeenPos, dt, 6);
      return true;
    }
    if (t < this.duckCd || this.duckN >= 3 || sim.phase !== 'live') return false;
    const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id], e = this.enemy;
    if (!W || W.type !== 'sniper' || !(W.rof > 0.9) || !(ws.mag > 0) || !e || !e.alive) return false;
    const left = p.nextFire - t;
    if (left < 0.5 || left > 2 || t - p.lastShot > 2.2) return false;
    if (this.urgent() || p.planting || p.defusing || this.throwing || this.fleeBlast() || (this.saving && this.saveKind === 'pre')) return false;
    if (dist2(p.pos.x, p.pos.z, e.pos.x, e.pos.z) < 7) return false;
    const E = [e.pos.x, e.pos.y + eyeHeight(e.crouch), e.pos.z], y0 = p.pos.y, px = p.pos.x, pz = p.pos.z;
    let best = null;
    for (const r of [1.3, 2.2, 3.2, 4]) for (let k = 0; k < 12 && !best; k++) {
      const a = k * Math.PI / 6, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (!walkable(x, z) || !lineWalkable(px, pz, x, z)) continue;
      const y = standHeight(x, z, y0);
      if (Math.abs(y - y0) > 0.6 || (sim.fires.length > 0 && !this.fireFree(x, z, y))) continue;
      if (!wallBlocked(E, [x, y + 1.1 * BK, z]) || !wallBlocked(E, [x, y + 1.65 * BK, z]) || !wallBlocked(E, [x, y + 0.45, z])) continue;
      best = [x, z];
    }
    this.duckCd = t + 1;
    if (!best) { bump('awpDuck.noCover'); return false; }
    this.duck = { tgt: best, until: Math.min(t + 2.2, p.nextFire + 0.25), goUntil: t + 1.6 };
    this.duckN++; bump('awpDuck.start');
    return this.awpDuckAct(dt);
  }
  awpOutcome(R) {
    const p = this.p, team = this.team, role = p.team === 'CT' && team ? team.roles.get(p.id) : null;
    if (!role || !R.area) { bump('awpShift.resume'); return; }
    if (R.lastDef) { bump('awpShift.rehold'); return; }
    if (HOLDS[role.area] && Math.random() < this.sk.srelo) {
      const used = new Set(); for (const q of team.members()) { const r = team.roles.get(q.id); if (r && r.area === role.area && q.id !== p.id) used.add(r.hold); }
      const h = team.freeHold(role.area, used, true, !!role.rotated);
      if (h && h !== role.hold) { role.hold = h; this.micro = null; bump('awpShift.relocate'); return; }
    }
    bump('awpShift.rehold');
  }
  // ---- smokeFireCT (see TeamBrain.smokedFireCT): the reaction of a CT that heard / saw a T smoke put out the molotov it was denying. Stand and aim at the cloud (no pre-fire, no wandering off) for
  // the wait of 1.5-2 s; then, on evidence from after the pop (a footstep / shot / sighting within 7 m of the cloud: the team's suspects), burst into the cloud (6-12 rounds, an automatic gun with
  // rounds to spare, no mate in the line, no wall in between), and keep spraying (twice at most, 30 rounds in all) while the rounds land (a damage dealt = the hit marker); without evidence: ask for help
  // once (sfSupport) and hold the angle. 4.5 s of holding after the wait at most; any fight, a plant, a throw, the clock ends it.
  sfEvidence(R) {
    const ev = R.ev, rr = NADE.smokeRadius + 3.5;
    let best = null;
    for (const s of this.team.suspects()) {
      if (s.t < R.t0 + 0.15 || s.conf < 0.3 || dist2(s.x, s.z, ev.x, ev.z) > rr) continue;
      if (!best || s.conf > best.conf) best = s;
    }
    return best;
  }
  sfBurst(R, s, W, ws) {
    const p = this.p, sim = this.sim, eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], keep = this.team.aliveEnemies() > 1 ? 10 : 5;
    if (!this.pfGun(W, ws) || p.reloadEnd || ws.mag - keep < 4) { bump('smokeFire.ct.noGun'); return false; }
    const tg = s ? [s.x, s.y, s.z] : [R.pt.x, R.pt.y - 0.1, R.pt.z], sweep = s ? Math.max(0.8, s.r * 0.5) : 1.2;
    if (wallBlocked(eye, tg) || !this.lineClear(eye, tg, 1.1 + sweep)) { bump('smokeFire.ct.noLane'); return false; }
    const n = Math.min(Math.round(rnd(6, 12)), ws.mag - keep);
    if (n < 3) return false;
    this.pfStart('smoke', s ? s.id : 0, tg, sweep, n, W);
    R.phase = 'burst'; R.bursts++; R.dmg0 = p.dmgRound; R.tg = tg; R.sw = sweep;
    bump('smokeFire.ct.burst'); if (!s) bump('smokeFire.ct.burstBlind');
    sfLog(sim, 'ct.burst', { id: p.id, n, evid: !!s, nth: R.bursts });
    return true;
  }
  smokeFireAct(dt) {
    const R = this.sfr, p = this.p, sim = this.sim, t = sim.time;
    const end = (why) => { bump('smokeFire.ct.end.' + why); this.sfr = null; return false; };
    if (!BOT_TUNING.smokeFireCT || !p.alive || sim.phase !== 'live') return end('off');
    if (t > R.until) return end('time');
    if (this.urgent() || p.planting || p.defusing || this.throwing || this.fleeBlast() || this.saving || this.sret || p.hp <= 25 || (sim.bomb && !sim.bomb.done)) return end('busy');
    const ws = p.inv[p.slot], W = ws && WEAPONS[ws.id];
    if (!W || W.melee || W.type === 'grenade') return end('gun');
    if (R.phase === 'burst') {
      if (this.pf) return false;   // (predFire runs the burst)
      const hit = p.dmgRound > R.dmg0, keep = this.team.aliveEnemies() > 1 ? 10 : 5;
      if (hit) bump('smokeFire.ct.hit'); else bump('smokeFire.ct.burstMiss');
      if (hit && R.bursts < 3 && ws.mag - keep >= 4 && this.pfGun(W, ws)) {   // the rounds landed: keep spraying him out
        const eyeB = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
        if (!wallBlocked(eyeB, R.tg) && this.lineClear(eyeB, R.tg, 1.1 + R.sw)) {
          const n = Math.min(Math.round(rnd(6, 10)), ws.mag - keep);
          if (n >= 3) { this.pfStart('smoke', 0, R.tg, R.sw, n, W); R.bursts++; R.dmg0 = p.dmgRound; bump('smokeFire.ct.sprayExt'); return false; }
        }
      }
      R.phase = 'hold';
      if (R.holdUntil < t + 1) R.holdUntil = t + 1;
    }
    this.wish = { x: 0, z: 0, speed: 0, jump: false };
    this.movedAt = t;
    this.lookAt(R.aimPt || R.pt, dt, 9);
    if (R.phase === 'wait') {
      if (t < R.waitUntil) return true;
      const s = this.sfEvidence(R);
      if (s) { bump('smokeFire.ct.evidence'); R.aimPt = { x: s.x, y: s.y, z: s.z }; if (this.sfBurst(R, s, W, ws)) return false; }
      else if (!R.supported) { R.supported = true; this.sfSupport(R); }
      R.phase = 'hold';
      bump('smokeFire.ct.hold');
    }
    if (R.phase === 'hold') {
      if (!R.bursts && t >= (R.nextTry || 0)) {   // (evidence that turns up while holding: one burst, as above; a lane that is not clear is looked at again 0.5 s later)
        const s = this.sfEvidence(R);
        if (s) {
          if (!R.lateSeen) { R.lateSeen = true; bump('smokeFire.ct.evidenceLate'); }
          R.aimPt = { x: s.x, y: s.y, z: s.z };
          if (this.sfBurst(R, s, W, ws)) return false;
          R.nextTry = t + 0.5;
        }
      }
      if (t < R.holdUntil) return true;
      return end('done');
    }
    return true;
  }
  // help for the holder that had no evidence: the nearest free CT within 18 m takes a trade position next to it with the cloud in view (4.5 s); else, when someone free is on the other site and that site is quiet
  // (no pressure there), a call for this site (the usual rotate machinery decides)
  sfSupport(R) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, role = team.roles.get(p.id);
    const area = role && (role.area === 'A' || role.area === 'B') ? role.area : null;
    if (!area || t - team.sfSupT < 4) { bump('smokeFire.ct.supportNone'); return false; }
    const other = area === 'A' ? 'B' : 'A';
    const free = (q) => { const b = q.brain, r = team.roles.get(q.id); return q !== p && b && q.hp > 40 && !q.planting && !q.defusing && !b.throwing && !(b.enemy && b.visible) && !(b.swing && t < b.swing.until) && !b.sfr && r && !r.flank && !(r.block && !r.block.done) && !r.roam && !r.rush; };
    let best = null, bd = 18 * MK;
    for (const q of team.members()) { if (!free(q) || (team.roles.get(q.id) || {}).area !== area) continue; const d = dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z); if (d < bd) { bd = d; best = q; } }
    const killer = [...sim.players.values()].find(q => q.alive && q.team !== p.team);
    if (best && killer) {
      const ev = R.ev, dx = p.pos.x - ev.x, dz = p.pos.z - ev.z, L = Math.hypot(dx, dz) || 1, c = nearestWalkable(p.pos.x + dx / L * 2.5, p.pos.z + dz / L * 2.5, 3);
      const pt = c >= 0 ? [(c % SIZE) + 0.5, Math.floor(c / SIZE) + 0.5] : [p.pos.x, p.pos.z];
      best.brain.swing = { pt, look: [ev.x, ev.z], until: t + 4.5, id: killer.id, human: false }; best.brain.swingAt = t;
      team.sfSupT = t; bump('smokeFire.ct.trade'); sfLog(sim, 'ct.trade', { id: p.id, mate: best.id });
      return true;
    }
    if (team.pressure(other, 8).p < 0.5 && team.members().some(q => free(q) && (team.roles.get(q.id) || {}).home === other)) {
      team.call(area, 1.2, 1); team.sfSupT = t; bump('smokeFire.ct.call'); sfLog(sim, 'ct.call', { id: p.id, area });
      return true;
    }
    bump('smokeFire.ct.supportDeny');
    return false;
  }
  // smokeFireT, rush branch: the chosen T throws one more flash at a CT angle of the site (the pop-peek pulls the mates near it in); retried every 1.5 s for 6 s
  sfThrow() {
    const F = this.sfFlash, p = this.p, t = this.sim.time;
    if (t > F.until || !this.has('flashbang') || p.c4) { this.sfFlash = null; bump('smokeFire.t.flashLost'); return false; }
    const S = SPOTS[F.site], sc = center(SITES[F.site]);
    const list = shuffle(S.watchCT.slice()).map(q => ({ x: q[0], y: heightAt(q[0], q[1]) + 2.2, z: q[1] }));
    list.push({ x: sc[0], y: p.pos.y + 3, z: sc[1] });
    for (const tg of list) {
      const d = dist2(p.pos.x, p.pos.z, tg.x, tg.z);
      if (d < 6 || d > 34) continue;
      if (this.startThrow('flashbang', tg, 'T smokefire flash')) { this.sfFlash = null; sfLog(this.sim, 't.flash', { id: p.id }); return true; }
    }
    return false;
  }
  // smokeFireT, fake-stay branch (role.noise): the T that stays shows itself at the site for 11 s - holds its spot, bursts into the cloud 0.8 s in (5-8 rounds), runs between its spot and a point 5 m
  // towards the cloud from 2.2 s to 8.5 s (running footsteps; a walk would be silent), then goes to the new site with the others
  noiseGoal(role) {
    const N = role.noise, p = this.p, sim = this.sim, t = sim.time, el = t - N.t0;
    if (t > N.until || p.hp <= 30 || p.c4 || this.urgent() || (sim.bomb && !sim.bomb.done)) { role.noise = null; role.route = []; bump('smokeFire.t.noiseEnd'); return null; }
    const W = WEAPONS[sim.curWeaponId(p)], ws = p.inv[p.slot];
    if (!N.shot && el > 0.8) {
      N.shot = true;
      const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], tg = [N.ev.x, N.ev.y + 1.1 * BK, N.ev.z], d = dist2(p.pos.x, p.pos.z, tg[0], tg[2]);
      if (this.pfGun(W, ws) && ws.mag >= 14 && d > 5 && d < 34 * MK && !this.pf && !wallBlocked(eye, tg) && this.lineClear(eye, tg, 1.6)) {
        const n = Math.min(Math.round(rnd(5, 8)), ws.mag - 10);
        if (n >= 3) { this.pfStart('smoke', 0, tg, 1.2, n, W); bump('smokeFire.t.noiseShots'); sfLog(sim, 't.noiseShots', { id: p.id, n }); }
      } else bump('smokeFire.t.noiseNoShot');
    }
    if (el > 2.2 && el < 8.5) {
      if (!N.pts) {
        const dx = N.ev.x - N.pt[0], dz = N.ev.z - N.pt[1], L = Math.hypot(dx, dz) || 1, c = nearestWalkable(N.pt[0] + dx / L * 5, N.pt[1] + dz / L * 5, 3);
        N.pts = c >= 0 && lineWalkable(N.pt[0], N.pt[1], (c % SIZE) + 0.5, Math.floor(c / SIZE) + 0.5) ? [N.pt, [(c % SIZE) + 0.5, Math.floor(c / SIZE) + 0.5]] : [N.pt, N.pt];
      }
      if (!N.ran) { N.ran = true; bump('smokeFire.t.noiseRun'); sfLog(sim, 't.noiseRun', { id: p.id }); }
      return { goal: N.pts[Math.floor((el - 2.2) * MOVE / 1.4) % 2], mode: 'move', tol: 0.8 };
    }
    return { goal: N.pt, mode: 'hold', watch: [[N.ev.x, N.ev.z]], tol: 1 };
  }
  // fireDedupe: the last look before the pin comes out - a teammate (the human) may have thrown at this way in while we walked / aimed. True = the throw is dropped (the grenade stays in the inventory)
  // ffAware: with grenade friendly fire on, the last look before the pin comes out: an HE bursting within 70% of its radius of a teammate, or a molotov
  // whose pool (the sim's own flood fill) reaches a teammate or ourselves, is not thrown (the grenade stays; another try in 2 s)
  // bodyAvoid (player collision, sim pushOutOfBodies): a teammate's body right ahead on the way (< 1.6 m, within 0.75 m of the line) is passed on its free
  // side instead of pushed against; a standing bot teammate is asked to step aside (yieldReq) when we are already pressing into it
  bodySteer() {
    const p = this.p, sim = this.sim, w = this.wish, t = sim.time;
    for (const q of sim.players.values()) {
      if (q === p || !q.alive || q.team !== p.team || Math.abs(q.pos.y - p.pos.y) > 1.2) continue;
      const rx = q.pos.x - p.pos.x, rz = q.pos.z - p.pos.z, ahead = rx * w.x + rz * w.z;
      if (ahead <= 0 || ahead > 1.6 * MOVE) continue;
      const lat = rx * -w.z + rz * w.x;   // (+: the body is to the left of the way)
      if (Math.abs(lat) > 0.75) continue;
      const side = lat > 0 ? -1 : 1, k = (0.75 - Math.abs(lat)) / 0.75 * 1.2;
      let sx = w.x + -w.z * side * k, sz = w.z + w.x * side * k;
      const L = Math.hypot(sx, sz) || 1; sx /= L; sz /= L;
      if (walkable(p.pos.x + sx * 0.8, p.pos.z + sz * 0.8)) { w.x = sx; w.z = sz; bump('body.steer'); }
      if (ahead < 0.9 && q.brain && Math.hypot(q.vel.x, q.vel.z) < 0.5 && !q.planting && !q.defusing && !(q.brain.enemy && q.brain.visible)) {
        if (!q.brain.yieldReq || t > q.brain.yieldReq.until) bump('body.yield');
        q.brain.yieldReq = { x: -this.wish.z * -side, z: this.wish.x * -side, until: t + 0.5, from: [p.pos.x, p.pos.z], dir: [this.wish.x, this.wish.z] };   // (the other way from where we pass)
      }
      break;
    }
  }
  // goalSpread (player collision): two bots sent to one hold spot press into each other. The spot belongs to the teammate standing on it
  // or nearer to it; the other holds the best free cell 1-1.8 m beside it (walkable, same floor, sees the spot, sees the watch if it can).
  spreadGoal(goal, watch) {
    const p = this.p, sim = this.sim, t = sim.time, k = goal[0] + ',' + goal[1], S = this.spread;
    if (S && S.k === k && t < S.until) return S.pt;
    const dMe = dist2(p.pos.x, p.pos.z, goal[0], goal[1]), mates = [];
    let taken = false;
    for (const q of sim.players.values()) {
      if (q === p || !q.alive || q.team !== p.team || Math.abs(q.pos.y - p.pos.y) > 2) continue;
      mates.push(q);
      const dq = dist2(q.pos.x, q.pos.z, goal[0], goal[1]), g = q.brain && q.brain.pathGoal;
      if ((dq < 0.7 && Math.hypot(q.vel.x, q.vel.z) < 1) || (g && dist2(g[0], g[1], goal[0], goal[1]) < 0.6 && dq < dMe)) taken = true;
    }
    if (!taken) { this.spread = { k, pt: null, until: t + 0.5 }; return null; }
    const gh = heightAt(goal[0], goal[1]), w = watch && watch[0];
    let best = null, bs = -Infinity;
    for (const r of [1.0, 1.4, 1.8]) for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = goal[0] + Math.cos(a) * r, z = goal[1] + Math.sin(a) * r;
      if (!walkable(x, z) || Math.abs(heightAt(x, z) - gh) > 0.5) continue;
      if (mates.some(q => dist2(q.pos.x, q.pos.z, x, z) < 0.9 || (q.brain && q.brain.pathGoal && dist2(q.brain.pathGoal[0], q.brain.pathGoal[1], x, z) < 0.9))) continue;
      if (!sim.los([goal[0], gh + 1.5 * BK, goal[1]], [x, gh + 1.5 * BK, z])) continue;
      const sees = w ? sim.los([x, gh + 1.62 * BK, z], [w[0], heightAt(w[0], w[1]) + 1.5 * BK, w[1]]) : false;
      const sc = (sees ? 3 : 0) - r - dist2(p.pos.x, p.pos.z, x, z) * 0.15;
      if (sc > bs) { bs = sc; best = [x, z]; }
    }
    bump(best ? 'body.spread' : 'body.spreadNone');
    this.spread = { k, pt: best, until: t + (best ? 3 : 1) };
    return best;
  }
  // goalSpread: a standing holder a teammate presses into with no room to step aside (a door gap) holds the nearest free cell off the passer's way
  // (5 m along its walk, >= 1.1 m from it, not back through the passer) for 4 s, through the same spread slot the hold goal reads
  yieldAway(Y) {
    const p = this.p, sim = this.sim, t = sim.time;
    if (!Y.from || this.exMode !== 'hold' || (this.yieldMove && t < this.yieldMove.until)) return;
    const [fx, fz] = Y.from, [dx, dz] = Y.dir, h = heightAt(p.pos.x, p.pos.z), g = this.pathGoal || [p.pos.x, p.pos.z];
    let best = null, bs = Infinity;
    for (const r of [1.2, 1.8, 2.4, 3.0]) for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
      if (!walkable(x, z) || Math.abs(heightAt(x, z) - h) > 0.5) continue;
      if ((x - p.pos.x) * dx + (z - p.pos.z) * dz < -0.3) continue;
      const rx = x - fx, rz = z - fz, al = Math.max(0, Math.min(5, rx * dx + rz * dz));
      if (Math.hypot(rx - dx * al, rz - dz * al) < 1.1) continue;
      if (!sim.los([p.pos.x, h + 1.5 * BK, p.pos.z], [x, h + 1.5 * BK, z])) continue;
      const sc = r + dist2(x, z, g[0], g[1]) * 0.3;
      if (sc < bs) { bs = sc; best = [x, z]; }
    }
    bump(best ? 'body.yieldAway' : 'body.yieldNone');
    if (!best) return;
    this.yieldMove = { pt: best, until: t + 3 };
    if (this.holdKey) this.spread = { k: this.holdKey, pt: best, until: t + 4, yield: true };
  }
  ffVeto(T) {
    const W = WEAPONS[T.id], p = this.p, sim = this.sim;
    if (!BOT_TUNING.ffAware || !nadeFF(sim) || (W.nade !== 'fire' && W.nade !== 'he')) return false;
    const fire = W.nade === 'fire', end = simulateThrow(p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z, T.yaw, T.pitch, W.fuse, fire, T.str);
    if (fire && !(end.burst || end.rest)) return false;
    let hit = null;
    if (fire) {
      const cells = sim.fireCells(end.x, standHeight(end.x, end.z, end.y - NADE.radius), end.z), set = new Set(cells.map ? cells.map(c => c.length ? Math.floor(c[1]) * SIZE + Math.floor(c[0]) : c) : cells);
      for (const q of sim.players.values()) {
        if (!q.alive || q.team !== p.team) continue;
        for (const [ox, oz] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (set.has(Math.floor(q.pos.z + oz) * SIZE + Math.floor(q.pos.x + ox))) { hit = q; break; }
        if (hit) break;
      }
      if (!hit && (hit = this.team.backCut(cells, p.id))) bump('fire.back.pin');
    } else {
      for (const q of sim.players.values()) if (q.alive && q.team === p.team && q !== p && Math.hypot(q.pos.x - end.x, q.pos.y + 1 * BK - end.y, q.pos.z - end.z) < W.radius * 0.7) { hit = q; break; }
    }
    if (!hit) return false;
    bump('ff.veto.' + W.nade + (hit === p ? '.self' : ''));
    this.throwing = null; this.nadeCd = sim.time + 2;
    return true;
  }
  dupLate(T) {
    const W = WEAPONS[T.id], p = this.p;
    if (!BOT_TUNING.fireDedupe || p.team !== 'CT' || (W.nade !== 'fire' && W.nade !== 'smoke')) return false;
    const fire = W.nade === 'fire', end = simulateThrow(p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z, T.yaw, T.pitch, fire ? W.fuse : 5, fire, T.str);
    if (fire && !(end.burst || end.rest)) return false;
    const lane = this.team.fireLane(end.x, end.z);
    const covered = !this.sim.bomb && this.sk.tac >= 1 &&
      (lane === B_TUNNEL.name || (!fire && lane === 'Long Doors')) && this.team.entranceHasFriendlyFire(lane);
    const d = (covered && { why: 'lane', by: 'team' }) ||
      this.team.dupVeto(W.nade, end.x, end.z, fire ? this.sim.fireCells(end.x, standHeight(end.x, end.z, end.y - NADE.radius), end.z) : null, p.id);
    if (!d) return false;
    this.dupBump(d, W.nade, 'late');
    this.throwing = null; this.nadeCd = this.sim.time + 3;
    if (T.eu) { T.eu.done = true; bump('ctUtil.skip.dup'); }
    return true;
  }
  // a flash just left the hand: we (and the teammates close by who know the call) swing the flashed spot after the pop
  flashPeek(T) {
    const p = this.p, sim = this.sim, t = sim.time, at = t + WEAPONS.flashbang.fuse, tg = T.target;
    if (sim.phase !== 'live' || dist2(p.pos.x, p.pos.z, tg.x, tg.z) > 24 * MK) return;
    const mk = (b, own) => ({ x: tg.x, z: tg.z, at, until: at + 2, own, from: [b.p.pos.x, b.p.pos.z], lag: own ? 0.03 : rnd(0.06, 0.2) });
    const push = (b) => !!(b.swing && b.swing.hold && t < b.swing.until);
    if (T.peek !== false && !push(this)) this.popPeek = mk(this, true);
    for (const q of this.team.members()) {
      const b = q.brain;
      if (q === p || b.popPeek || push(b) || (b.enemy && b.visible) || q.planting || q.defusing || q.hp <= 40 || b.throwing || !b.tacRoll) continue;
      const d = dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z);
      if (d > 14 * MK || dist2(q.pos.x, q.pos.z, tg.x, tg.z) > 24 * MK || Math.abs(q.pos.y - p.pos.y) > 2.5) continue;
      b.popPeek = mk(b, false);
      stat('fl_mateKnows');
    }
  }
  // hold the buttons that give the planned throw strength: LMB = full, RMB = lob, both = medium
  holdPin(T) {
    const c = this.p.ctl;
    c.fire = T.str !== 0.3;
    c.alt = T.str !== 1;
  }

  pickWeapon() {
    const p = this.p, c = p.ctl;
    if (this.planting && p.c4) { if (this.fsItem) this.fsOff('busy'); c.slot = 5; return; }
    const ok = (w) => w && (w.mag > 0 || w.reserve > 0);
    if (this.pistolSwap && p.inv[2] && p.inv[2].mag > 0) { if (this.fsItem) this.fsOff('busy'); c.slot = 2; return; }
    c.slot = ok(p.inv[1]) ? 1 : ok(p.inv[2]) ? 2 : 3;
    if (BOT_TUNING.weaponSwitch && this.sk.wsw) this.fastItem(c.slot);   // (may swap c.slot for the knife / a grenade for the run)
  }

  // ---- weaponSwitch (misc 3; Normal / Hard): the knife - or the grenade it is about to throw - in hand for a long run with no contact expected, the main gun back before the
  // first place the bot can be seen (a draw time + pad earlier) and at once on any contact / sound / hit / reload. See the WSW block above; counters wsw.*.
  fastItem(main) {
    const p = this.p, sim = this.sim, t = sim.time, c = p.ctl;
    if (sim.phase !== 'live') { if (this.fsItem) this.fsOff('phase'); return; }
    const why = this.fsTrigger();
    if (why) { if (this.fsItem) this.fsOff(why); this.fsLock = Math.max(this.fsLock, t + 3); return; }
    if (t < this.fsLock) return;
    if (t >= this.fsNext) { this.fsNext = t + 0.3; this.fsDec = this.fsEval(main); }
    const D = this.fsDec;
    if (!D) { if (this.fsItem) this.fsOff('margin'); return; }
    c.slot = D.slot; if (D.slot === 4) c.nt = D.nt;
    if (this.fsItem !== D.item) { this.fsItem = D.item; this.fsT0 = t; bump('wsw.draw.' + D.item); bump('wsw.draw.' + p.team); }
    const dt = Math.min(0.1, t - (this.fsPrev || t)); this.fsPrev = t;
    if ((p.slot === 3 || p.slot === 4) && dt > 0) {   // (run time / metres / seconds gained over the main gun while the item really is in the hand)
      const sp = Math.hypot(p.vel.x, p.vel.z), vi = WEAPONS[sim.curWeaponId(p)].speed, vm = p.inv[main] ? WEAPONS[p.inv[main].id].speed : vi;
      bump('wsw.sec.' + D.item, dt); bump('wsw.m.' + D.item, sp * dt);
      bump('wsw.run.' + (this.utilGoal ? 'util' : sim.bomb && !sim.bomb.done ? (p.team === 'CT' ? 'retake' : 'post') : t - sim.liveStart < WSW.win ? 'open' : 'mid'), dt);   // (which journey: util walk, retake approach, post-plant, the opening run, later rotations / pickups)
      if (vm > 0 && vi > vm) bump('wsw.savedMs', sp * dt * (1 / vm - 1 / vi) * 1000);
    }
  }
  fsOff(reason) {
    const t = this.sim.time;
    bump('wsw.back.' + reason); this.fsItem = null; this.fsOffT = t; this.fsDec = null;
    this.fsLock = t + (reason === 'margin' ? 10 : 6);
  }
  // anything that means the main gun is needed now (every tick)
  fsTrigger() {
    const p = this.p, t = this.sim.time;
    if (this.enemy && this.visible) return 'contact';
    if (t - this.lastSeen < 6) return 'seen';
    if (this.alert && t < this.alertUntil) return 'alert';
    if (t - this.lastDamaged < 8) return 'dmg';
    if (this.throwing || this.planting || p.planting || p.defusing || this.popPeek || this.pf || this.sret || this.blind() || p.reloadEnd) return 'busy';
    if ((this.ally && t < this.ally.until + 1) || (this.trade && t < this.trade.until)) return 'ally';
    return null;
  }
  // the goals the role already knows after the current one (T approach via points, a CT block's via points, then the hold / site spot at the end)
  fsLegs(g) {
    const p = this.p, team = this.team, r = team.roles.get(p.id), at = (v) => v && v[0] === g[0] && v[1] === g[1];
    if (!r) return [];
    if (p.team === 'T' && r.route && at(r.route[0])) {
      const fin = this.plantSpot || this.siteSpot || center(SITES[team.siteT()]);
      return r.route.slice(1).concat([fin]);
    }
    if (r.block && r.block.via && at(r.block.via[0])) return r.block.via.slice(1).concat([r.block.pos]);
    return [];
  }
  // the route ahead as [x, z, metres from here] (~2 m apart, to ~110 m) + total (metres to the end of the known route) + cont (a known leg follows the current goal)
  fsPts() {
    const p = this.p, P = this.path, g = this.pathGoal;
    if (!P || !g) return null;
    const pts = [[p.pos.x, p.pos.z, 0]]; let px = p.pos.x, pz = p.pos.z, s = 0;
    const run = (x, z) => {
      const d = Math.hypot(x - px, z - pz);
      if (d > 0.01 && s < 110 * MK) { const n = Math.ceil(d / 2); for (let i = 1; i <= n; i++) { const f = i / n; pts.push([px + (x - px) * f, pz + (z - pz) * f, s + d * f]); } }
      s += d; px = x; pz = z;
    };
    for (let i = this.pi; i < P.length; i++) run(P[i][0], P[i][1]);
    run(g[0], g[1]);
    const legs = this.fsLegs(g);
    let prev = g;
    for (const q of legs) { for (const n of legPts(prev, q)) run(n[0], n[1]); run(q[0], q[1]); prev = q; }
    return { pts, total: s, cont: legs.length > 0 };
  }
  fsEval(main) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, sk = this.sk, el = t - sim.liveStart;
    const ws = p.inv[main], mw = ws ? WEAPONS[ws.id] : null;
    if (!mw || mw.melee || !p.inv[3]) return null;
    if (WEAPONS.knife.speed / mw.speed - 1 < WSW.minGain) return null;   // (a pistol / SMG main: nothing to gain)
    if (ws.reserve > 0 && ws.mag / mw.mag < calmReload(ws)) return null;            // (top the mag up first: a reload does not run with another slot out)
    const spd = Math.hypot(p.vel.x, p.vel.z);
    if (!this.path || !this.pathGoal || sim.time - this.movedAt > 0.4 || spd < (this.fsItem ? 1.5 : 3.2 * MOVE)) return null;   // (not on a run: standing, walking or arriving)
    const U = this.utilGoal;
    if (U && !this.throwing && p.nades[U.id] > 0 && Math.hypot(p.pos.x - U.pos[0], p.pos.z - U.pos[1]) >= 2.5) return { slot: 4, item: 'nade', nt: U.id };   // the grenade it is about to throw (6.1, and no draw at the lineup)
    const F = this.fsPts();
    if (!F) return null;
    const enemy = p.team === 'CT' ? 'T' : 'CT', D = el < WSW.win ? spawnDist(enemy) : null;
    const cs = team.recent(25), bomb = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    if (!D && !cs.length && !(bomb && p.team === 'CT')) return null;   // (no source to place the enemy by: the gun stays out)
    const dm = mw.speed * (mw.deploy || 1) + sk.wsw[0];                 // the gun is out this far before the first place it can be seen
    const dAt = (x, z) => { const cx = Math.floor(x), cz = Math.floor(z); let m = Infinity; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const k = (cz + dz) * SIZE + cx + dx; if (k >= 0 && k < D.length && D[k] < m) m = D[k]; } return m; };
    let sDanger = Infinity;
    for (const q of F.pts) {
      let bad = false;
      if (D) { const dE = dAt(q[0], q[1]); bad = !(dE < Infinity) || Math.max(0, dE - WSW.rSee) / WSW.vE <= el + q[2] / mw.speed; }   // (the enemy could already be in sight of this point when the bot gets there)
      if (!bad) for (const cc of cs) if (Math.hypot(q[0] - cc.x, q[1] - cc.z) < WSW.rk + 2.5 * MOVE * Math.min(t - cc.t, 10)) { bad = true; break; }
      if (!bad && bomb && p.team === 'CT' && Math.hypot(q[0] - bomb.x, q[1] - bomb.z) < WSW.rBomb) bad = true;
      if (bad) { sDanger = q[2]; break; }
    }
    const stay = Math.min(sDanger - dm, this.exMode === 'move' && !F.cont ? Infinity : F.total - dm);
    this.fsInfo = { sDanger, total: F.total, stay, dm };   // (read by the scripted probes)
    if (stay < (this.fsItem === 'knife' ? 2 : sk.wsw[1])) return null;
    return { slot: 3, item: 'knife' };
  }

  // -------------------------------------------------------------- buying
  // ---- Deathmatch (sim.cfg.mode 'dm', free-for-all)
  // own side's gear only: a gun of the phase, a better pistol, armour (guns only: no grenades in this mode)
  dmBuy() {   // (everything is free; the phase decides what is unlocked: sim.dmPhase)
    const p = this.p, sim = this.sim, T = p.team === 'T', ph = sim.dmPhase();
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const own = (ids) => ids.filter(id => !WEAPONS[id].team || WEAPONS[id].team === p.team);
    let gun = null;
    if (ph >= 3) gun = Math.random() < 0.15 ? 'awp' : Math.random() < 0.8 ? (T ? 'ak47' : pick(['m4a4', 'm4a1s'])) : pick(own(['sg553', 'aug', 'galil', 'famas', 'p90']));
    else if (ph === 2) gun = pick(own(['ssg08', 'galil', 'famas', 'galil', 'famas', 'xm1014', 'nova', 'mag7', 'sawedoff']));
    else if (ph === 1) gun = pick(own(['mac10', 'mp9', 'mp7', 'ump45', 'p90', 'mp5sd', 'bizon']));
    if (gun && (!p.inv[1] || p.inv[1].id !== gun) && !(p.inv[1] && ph >= 3 && ['ak47', 'm4a4', 'm4a1s', 'awp'].includes(p.inv[1].id))) sim.buy(p, gun);
    const pistol = ph >= 1 && Math.random() < 0.35 ? 'revolver' : pick(own(['deagle', 'deagle', 'p250', 'tec9', 'fiveseven', 'cz75']));
    if (!p.inv[2] || p.inv[2].id === (T ? 'glock' : 'usp')) sim.buy(p, pistol);
    sim.buy(p, 'helmet');
  }
  // hunt: the enemy last seen (a few s), a shot heard, else roam the map's lanes
  dmGoal() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.lastSeenPos && t - this.lastSeen < 4) {
      const L = this.lastSeenPos;
      if (Math.hypot(L.x - p.pos.x, L.z - p.pos.z) > 2) return { goal: [L.x, L.z], mode: 'move', tol: 1.5, look: [L.x, L.z] };
    }
    if (this.alert && t < this.alertUntil + 3 && Math.hypot(this.alert.x - p.pos.x, this.alert.z - p.pos.z) > 3) return { goal: [this.alert.x, this.alert.z], mode: 'move', tol: 2, look: [this.alert.x, this.alert.z] };
    let R = this.dmRoam;
    if (!R || R.seq !== p.spawnSeq || t > R.until || Math.hypot(R.pt[0] - p.pos.x, R.pt[1] - p.pos.z) < 3) {
      sim.dmSpot(p);   // (builds sim.dmSpots once)
      const spots = sim.dmSpots || [];
      // somewhere 15-60 m away, nearer the latest fight the team heard of when there is one
      const c = this.team && this.team.contacts.length ? this.team.contacts[this.team.contacts.length - 1] : null;
      let best = null, bs = -Infinity;
      for (let i = 0; i < 8 && spots.length; i++) {
        const s = spots[Math.floor(Math.random() * spots.length)], d = Math.hypot(s[0] - p.pos.x, s[1] - p.pos.z);
        if (d < 12 * MK) continue;
        const sc = -Math.abs(d - 35 * MK) * 0.3 - (c && t - c.t < 10 ? Math.hypot(s[0] - c.x, s[1] - c.z) * 0.5 : 0) + Math.random() * 6;
        if (sc > bs) { bs = sc; best = s; }
      }
      R = this.dmRoam = { pt: best || [p.pos.x, p.pos.z], until: t + rnd(14, 24), seq: p.spawnSeq };
    }
    return { goal: R.pt, mode: 'move', tol: 2.5 };
  }

  buy() {
    const p = this.p, sim = this.sim, T = p.team === 'T';
    const plan = this.team.buyPlan();
    const ctHardBuy = !T && this.sk.sharp;
    const avail = (id) => { const W = WEAPONS[id]; return !!(W && W.price && (!W.team || W.team === p.team)); };
    const price = (id) => avail(id) ? WEAPONS[id].price : Infinity;
    const basicPistol = () => !p.inv[2] || p.inv[2].id === (T ? 'glock' : 'usp');   // (an upgraded pistol is never swapped for another)
    const get = (id) => !(id === 'defuser' && BOT_TUNING.kitPlan && this.team.kitCount() >= KIT_MAX) && (WEAPONS[id] ? avail(id) && p.money >= WEAPONS[id].price : true) && sim.buy(p, id);
    const first = (ids, reserve = 0) => { for (const id of ids) if (avail(id) && p.money >= price(id) + reserve && sim.buy(p, id)) return id; return null; };
    let mode = plan.mode;
    if ((mode === 'eco' || mode === 'half') && p.money >= 5600) mode = 'full';   // (fix 4: a rich bot rifles up in a half-buy too)
    if (mode === 'force' && p.money >= (T ? 4200 : 4700)) mode = 'full';
    if (plan.awpTo && plan.gifts.get(p.id) === plan.awpTo) this.awpGift(plan);
    if (mode !== 'pistol' && this.sniperBuy(plan, mode)) return;
    if (mode === 'pistol' && plan.pp && plan.pp.has(p.id)) {   // (buyPistol: the role's kit; whatever is left over buys one more flash)
      const K = plan.pp.get(p.id);
      for (const id of K.list) if (get(id)) bump('buy2.p.' + p.team + '.' + id);
      bump('buy2.role.' + p.team + '.' + K.role);
      return;
    }
    if (mode === 'pistol') {
      const r = Math.random();
      if (r < 0.4) get('kevlar');
      else if (r < 0.7) { first(T ? ['tec9', 'p250'] : ['fiveseven', 'p250']); get('flashbang'); }
      else { first(plan.deagleBy === p.id ? ['deagle'] : ['p250']); get(T ? 'hegrenade' : 'flashbang'); get('smokegrenade'); }
      if (!T && p.money >= 400 && Math.random() < 0.4) get('defuser');
      return;
    }
    if (mode === 'half') {   // run 4: half-buy: those who can afford it take an SMG + armour (+ a grenade), everyone else saves like on an eco
      if (p.money >= 1900 && !p.inv[1]) {
        const got = first(shuffle((T ? ['mac10', 'ump45', 'mp7'] : ['mp9', 'ump45', 'mp7', 'mp5sd']).slice()), 650);
        if (got) {
          bump('econ.halfSmg');
          if (p.armor < 100) get('kevlar');
          if (!T && p.money >= 400) get('defuser');
          if (p.money >= 300 && Math.random() < 0.6) get(T ? 'flashbang' : 'smokegrenade');
          return;
        }
      }
      mode = 'eco';
    }
    // a teammate who can't afford a rifle gets one dropped (bought before our own utility)
    const giftTo = plan.gifts && plan.gifts.get(p.id) !== plan.awpTo ? plan.gifts.get(p.id) : 0;
    const gift = () => {
      const q = giftTo && sim.players.get(giftTo);
      if (!q || q.inv[1] || !q.alive) return;
      const id = T ? 'ak47' : plan.sp ? 'm4a1s' : pick(['m4a4', 'm4a1s']);
      if (sim.buyDrop && p.money >= WEAPONS[id].price + 650 && sim.buyDrop(p, id, q)) BOT_STATS.gifts = (BOT_STATS.gifts || 0) + 1;
    };
    const blk = !T && plan.blocker === p.id;
    if (mode === 'eco' && plan.sp && !p.inv[1] && !giftTo && !(plan.recv.has(p.id))) { this.smartEco(plan, get, first); return; }
    if (mode === 'eco') {
      if (giftTo) gift();
      if (blk && p.money >= 500) get('incgrenade');
      if (p.inv[1]) {
        // saved a gun last round: arm up with it instead of a pure eco
        if (p.money >= 1000 && !p.helmet) get('helmet'); else if (p.money >= 650 && p.armor < 100) get('kevlar');
        if (!T && p.money >= 400) get('defuser');
        if (p.money >= 300 && Math.random() < 0.6) get(T ? 'flashbang' : 'smokegrenade');
        return;
      }
      if (plan.recv.has(p.id) && p.inv[1]) { if (p.money >= 1000) get('helmet'); else if (p.money >= 650) get('kevlar'); return; }
      if (plan.deagleBy === p.id && basicPistol() && first(['deagle', 'p250']) === 'deagle') bump('deagle.bought.eco');   // (the one who can afford it without hurting the next buy; never over a pistol already upgraded)
      if (p.money >= 1500 && Math.random() < 0.3) get('flashbang');
      return;
    }
    // a good gun on the floor within reach before buy time ends (dropped by a teammate, unclaimed): take it, keep the money
    const floor = !p.inv[1] && BOT_TUNING.dropRefund ? this.floorGun(1, mode === 'full' ? 4 : 2.2) : null, fromFloor = !!floor;
    if (floor) this.refundFor = { id: floor.id, ws: floor.ws, slot: 1 };   // (if someone else takes it while we can still buy: buy after all)
    if (fromFloor) stat('buyFromFloor');
    if (!p.inv[1] && !fromFloor && plan.sp) this.smartGun(plan, mode, first);
    if (!p.inv[1] && !fromFloor) {
      if (mode === 'full') {
        if (plan.awper === p.id) first(['awp'], 650);
        if (!p.inv[1] && p.money >= 7500 && Math.random() < 0.04) first([T ? 'g3sg1' : 'scar20'], 1000);
        if (!p.inv[1]) {
          const r = Math.random();
          const rifles = T ? (r < 0.15 ? ['sg553', 'ak47'] : ['ak47', 'sg553'])
            : ctHardBuy ? ['m4a1s'] : (r < 0.15 ? ['aug', 'm4a4', 'm4a1s'] : r < 0.57 ? ['m4a1s', 'm4a4'] : ['m4a4', 'm4a1s']);
          first(rifles, EQUIPMENT.kevlar.price);
        }
      }
      if (ctHardBuy && !p.inv[1]) first(CT_BUDGET_PRIMARIES, p.armor >= 70 ? 0 : EQUIPMENT.kevlar.price);
      if (!p.inv[1]) {
        // force-level guns, keeping money for armor
        const r = Math.random();
        const cheapRifle = T ? 'galil' : BOT_TUNING.noFamas && adv(this.sk) ? 'mp9' : 'famas';
        const smgs = T ? ['mac10', 'ump45', 'mp7', 'bizon', 'p90'] : ['mp9', 'ump45', 'mp7', 'mp5sd', 'bizon', 'p90'];
        const shotguns = T ? ['sawedoff', 'nova', 'xm1014'] : ['mag7', 'nova', 'xm1014'];
        let list;
        if (r < 0.05) list = ['negev', 'm249'];
        else if (r < 0.17) list = shuffle(shotguns.slice());
        else if (r < 0.6 && p.money >= price(cheapRifle) + 650) list = [cheapRifle];
        else if (r < 0.7 && p.money >= price('ssg08') + 650) list = ['ssg08'];
        else list = shuffle(smgs.slice());
        if (!first(list, 650)) first([cheapRifle, ...smgs], 650);
      }
    }
    if (giftTo) gift();
    const armed = !!p.inv[1] || fromFloor;
    const helmetCost = ctHardBuy && p.armor >= 100 ? HELMET_UPGRADE_COST : EQUIPMENT.helmet.price;
    if (plan.sp && armed && !this.wantHelmet(plan)) { if (p.armor < 100) get('kevlar'); }
    else if (p.money >= helmetCost && (p.armor < 100 || !p.helmet) && armed) get('helmet');
    else if (p.money >= 650 && p.armor < 100) get('kevlar');
    if (blk && mode === 'full' && this.sk.tac >= 1 && armed) {
      if (BOT_TUNING.ctLongSmoke && adv(this.sk) && !this.has('smokegrenade')) get('smokegrenade');
      if (!this.has('incgrenade')) get('incgrenade');
      if (this.has('incgrenade') && !this.has('hegrenade')) get('hegrenade');
    }
    if (!T && p.money >= 400 && (armed || Math.random() < 0.3)) get('defuser');
    const ot = otOn(sim);   // overtime: a bot that could not afford a primary still spends what it has (best pistol, then utility), nothing is kept back
    if (!armed && p.money >= (ot ? 300 : 900) && basicPistol() && (ot || (mode === 'force' ? Math.random() < 0.6 : plan.deagleBy === p.id))) { const got = first(!ot && this.wantFive(plan) && Math.random() < 0.5 ? ['fiveseven', 'deagle', 'p250'] : ['deagle', T ? 'tec9' : 'fiveseven', 'p250']); if (got === 'fiveseven') bump('buy2.' + (ot ? 'ot' : mode) + '.fiveseven'); if (got === 'deagle') bump('deagle.bought.' + (ot ? 'ot' : mode)); if (got && ot) bump('ot.poorPistol'); }
    // utility with whatever is left; CTs value smokes and incendiaries for holding chokes
    if (armed || ot) {
      for (const [id, pr] of this.utilOrder(plan)) if (p.money >= price(id) && Math.random() < pr) get(id);
    } else if (p.money >= 300 && Math.random() < 0.3) get('hegrenade');
  }

  // grenades with what is left: [item, chance] in buying order
  utilOrder(plan) {
    const p = this.p, order = p.team === 'T' ? [['smokegrenade', 0.7], ['flashbang', 0.8], ['molotov', 0.55], ['hegrenade', 0.55], ['flashbang', 0.4]]
      : plan.blocker === p.id ? [['incgrenade', 1], ['smokegrenade', 0.85], ['flashbang', 0.8], ['hegrenade', 0.5]]
        : [['smokegrenade', 0.8], ['incgrenade', 0.75], ['flashbang', 0.8], ['hegrenade', 0.5], ['flashbang', 0.35]];
    return plan.sp ? this.smartUtil(plan, order) : order;
  }
  // A primary a human threw down (sim.humanGuns), picked up after our own buy: the money kept for a gun, or spent on a pistol instead of one, now goes into armour, a kit and grenades.
  // (humans drop later than the bots, whose gifts are waited for before buying; a gun bought this round for which the gift is better was refunded by refundCheck)
  regearCheck() {
    const p = this.p, sim = this.sim, g = p.inv[1];
    if (!g || g === this.gearGun || sim.dm()) return;
    if (!sim.humanGuns.has(g)) { this.gearGun = g; return; }
    if (!sim.canBuy(p)) return;
    this.gearGun = g;
    this.regear();
  }
  regear() {
    const p = this.p, sim = this.sim, T = p.team === 'T', plan = this.team.buyPlan();
    const get = (id) => !(id === 'defuser' && BOT_TUNING.kitPlan && this.team.kitCount() >= KIT_MAX) && sim.buy(p, id);
    const last = sim.ot > 0 || sim.lastRoundOfHalf() || sim.matchPoint('T') || sim.matchPoint('CT');
    const saving = !last && p.money < 5600 && (plan.mode === 'eco' || plan.mode === 'half');
    // armour first, on an eco too (as with a gun saved from the last round); a pistol bought this round goes back when it pays for it
    const armour = () => {
      const want = !plan.sp || this.wantHelmet(plan) ? 'helmet' : 'kevlar';
      if (want === 'helmet' && !(p.helmet && p.armor >= 100) && get('helmet')) return true;
      return p.armor >= 100 || get('kevlar');
    };
    if (!armour()) {
      const b = (p.bought || []).find(x => WEAPONS[x.item] && WEAPONS[x.item].slot === 2 && x.ws === p.inv[2]);
      if (b && p.money + b.cost >= EQUIPMENT.kevlar.price && sim.sell(p, b.item)) { bump('regear.pistolBack'); armour(); }
    }
    if (!T && !p.defuser && p.money >= EQUIPMENT.defuser.price) get('defuser');
    // on an eco only what the next full buy does not need, but one grenade to go with the gun; else the usual list, less what he already carries
    const spare = () => saving ? p.money + sim.lossPay(p.team) - (T ? 3900 : 4100) : p.money, seen = {};
    for (const [id, pr] of this.utilOrder(plan)) {
      seen[id] = (seen[id] || 0) + 1;
      if ((p.nades[id] || 0) < seen[id] && spare() >= WEAPONS[id].price && Math.random() < pr) get(id);
    }
    if (saving && !sim.nadeCount(p) && Math.random() < 0.6) get(T ? 'flashbang' : 'smokegrenade');
    bump('regear.' + plan.mode);
  }

  // the AWP for the team's sniper: ours from the last round (then a rifle for us), or a new one we can well afford
  awpGift(plan) {
    const p = this.p, sim = this.sim, q = sim.players.get(plan.awpTo);
    if (!q || !q.alive || !q.brain || q.team !== p.team || (q.inv[1] && q.inv[1].id === 'awp') || !sim.canBuy(p)) return;
    const pass = plan.awpPass === p.id;
    if (pass) { if (!p.inv[1] || p.inv[1].id !== 'awp') return; sim.dropItem(p, 1, 0); }
    else if (!sim.buyDrop(p, 'awp', q)) return;
    const d = sim.drops[sim.drops.length - 1];
    if (!d || d.w !== 'awp' || d.noPick !== p.id) return;
    if (pass) { d.x = q.pos.x; d.z = q.pos.z; d.y = standHeight(d.x, d.z, q.pos.y); d.forId = q.id; d.forUntil = (sim.phase === 'freeze' ? sim.phaseEnd : sim.time) + 4; d.noPickUntil = sim.time + 5; }
    q.brain.clearPick(); q.brain.wantDrop = d.id; this.team.claims.set(d.id, q.id); q.brain.pickUntil = (sim.phase === 'freeze' ? sim.phaseEnd : sim.time) + 4;   // (also when he still has a Scout in his hands)
    bump(pass ? 'sniper.gift.pass' : 'sniper.gift.buy');
  }
  // the team's sniper: the AWP first and armour with what is left (then the usual buy goes on: returns false); no money for it: now and then one flash only, when even a lost round then pays
  // for the AWP; else a Scout, without armour if need be, on some ecos too
  sniperBuy(plan, mode) {
    const p = this.p, sim = this.sim, W = WEAPONS.ssg08;
    this.sniperEco = false;
    if (!BOT_TUNING.sniper || this.sk.tac < 1 || this.team.sniperId !== p.id) return false;
    if (plan.awper === p.id) { if ((!p.inv[1] || p.inv[1].id !== 'awp') && sim.buy(p, 'awp')) bump('sniper.awp.' + p.team); return false; }
    if (p.inv[1] || plan.gifts.has(p.id) || sim.drops.some(d => d.forId === p.id)) return false;
    if (plan.sniperEco === p.id) { this.sniperEco = true; sim.buy(p, 'flashbang'); bump('sniper.eco.' + p.team); return true; }
    if (BOT_TUNING.ctSniperRifle && p.team === 'CT' && adv(this.sk) && mode !== 'eco' && p.money >= WEAPONS.m4a1s.price + (p.armor >= 70 ? 0 : EQUIPMENT.kevlar.price)) { if (sim.buy(p, 'm4a1s')) bump('sniper.rifle'); return false; }
    if (p.money < W.price || (plan.save && mode === 'eco') || (mode === 'eco' && !(p.money - W.price + sim.lossPay(p.team) >= 2400 && Math.random() < 0.5))) return false;
    if (!sim.buy(p, 'ssg08')) return false;
    bump('sniper.scout.' + p.team + '.' + mode);
    const get = (id, c) => p.money >= c && sim.buy(p, id);
    if (mode !== 'eco' && p.armor < 70) get('kevlar', EQUIPMENT.kevlar.price);
    get('flashbang', 200); get('smokegrenade', 300);
    if (mode === 'full') { if (!p.helmet) get('helmet', EQUIPMENT.helmet.price); get('hegrenade', 300); if (p.team === 'CT' && this.team.kitCount() < KIT_MAX) get('defuser', 400); }
    return true;
  }
  // a CT against probable armour (enemy on a full buy or a force): the Five-SeveN goes through Kevlar and helmet, the Dual Berettas do not
  wantFive(plan) { return this.p.team === 'CT' && !!plan.sp && (plan.sp.foe.kind === 'full' || plan.sp.foe.kind === 'force'); }
  // buySmart, eco: only money that the next full buy does not need (what is left + the next loss bonus still pays rifle, Kevlar and a smoke), best use first: Dual Berettas to fight up close,
  // Kevlar, a flash
  smartEco(plan, get, first) {
    const p = this.p, sim = this.sim, T = p.team === 'T', last = plan.sp.last;
    const next = sim.lossPay(p.team), spare = () => last ? p.money : p.money + next - (T ? 3900 : 4100);
    const basic = !p.inv[2] || p.inv[2].id === (T ? 'glock' : 'usp');
    if (basic && spare() >= 700 && (plan.deagleBy === p.id || Math.random() < 0.6) && get('deagle')) bump('deagle.bought.eco');
    else if (basic && spare() >= 500 && this.wantFive(plan) && get('fiveseven')) bump('buy2.eco.fiveseven');
    else if (basic && spare() >= 300 && get('elite')) bump('buy2.eco.elite');
    if (spare() >= 650 && p.armor < 70 && get('kevlar')) bump('buy2.eco.kevlar');
    if (spare() >= 200 && get('flashbang')) bump('buy2.eco.flash');
    if (!T && spare() >= 400 && !p.defuser && plan.sp.roles.get(p.id) === 'support') get('defuser');
  }
  // buySmart: the primary for the job, the money and the enemy (see SMART_GUNS); null = nothing on the list affordable with Kevlar, the old lists decide
  smartGun(plan, mode, first) {
    const p = this.p, T = p.team === 'T', sp = plan.sp, role = sp.roles.get(p.id) || 'trade', kev = p.armor >= 70 ? 0 : EQUIPMENT.kevlar.price;
    if (plan.awper === p.id) first(['awp'], kev);
    const weak = sp.foe.kind === 'eco';
    let list = null;
    if (!p.inv[1]) {
      const G = !T && !adv(this.sk) ? SMART_CT_EASY : SMART_GUNS[p.team];
      list = weak && !sp.last && p.money < G.rich ? G.anti[role] || G.anti.any : G.rifle[role] || G.rifle.any;
      for (const [id, pr] of list) if (Math.random() < pr && first([id], kev)) break;
    }
    if (p.inv[1]) bump('buy2.gun.' + p.team + (weak ? '.anti.' : '.') + p.inv[1].id);
  }
  // a helmet stops a one-shot head kill only from pistols, SMGs, shotguns and the M4A4 / FAMAS; an AK-47 kills through it: a CT against a probable AK buy puts the 350 into utility unless there is plenty (Ts always take it: it won a little more in the bench)
  wantHelmet(plan) {
    const p = this.p, foe = plan.sp.foe.kind;
    if (p.helmet && p.armor >= 100) return true;
    if (foe === 'full' && p.team === 'CT') return p.money >= (p.armor >= 100 ? 350 : 1000) + 900;
    return true;
  }
  // grenades by job: [item, chance] in buying order (SMART_UTIL); the support man carries the full set, HE and fire first against a probable eco (no armour to soak it up)
  smartUtil(plan, order) {
    const p = this.p, sp = plan.sp;
    if (plan.blocker === p.id && p.team === 'CT') return order;   // (the Long holder's own list: incendiary first)
    const G = SMART_UTIL[p.team], L = G[sp.roles.get(p.id)] || G.trade || G.lane;
    return sp.foe.kind === 'eco' ? [['hegrenade', 0.8], ...L.filter(x => x[0] !== 'hegrenade')] : L;
  }

  // run 4 (econ): in the buy window of the first seconds, a bot with a lot of spare money buys a rifle for a teammate (bot or human) within 10 m who is still without a
  // primary and cannot afford one (the freeze-time gift plan missed him: a failed buy, a swap, a gun lost early); never on an eco, never for an AWPer's money
  lateGift() {
    const p = this.p, sim = this.sim, t = sim.time, T = p.team === 'T';
    this.nextLateGift = t + 1.5;
    const plan = this.team.buyPlan();
    if (plan.mode === 'eco' || plan.mode === 'pistol' || plan.mode === 'half' || !sim.canBuy(p)) return;
    const id = T ? 'ak47' : plan.sp ? 'm4a1s' : 'm4a4', W = WEAPONS[id];
    if (p.money < W.price + 2000 || (!p.inv[1] && p.money < W.price + 5200)) return;
    for (const q of sim.players.values()) {
      if (q === p || !q.alive || q.team !== p.team || q.inv[1] || q.money >= W.price + 650 || dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) > 10 * MK) continue;
      if (sim.drops.some(d => d.forId === q.id)) continue;
      if (sim.buyDrop && sim.buyDrop(p, id, q)) { bump('econ.lateGift'); BOT_STATS.gifts = (BOT_STATS.gifts || 0) + 1; return; }
    }
  }
  // A gun on the floor worth at least minVal that can be reached while buying is still on (not a gift for someone else,
  // not claimed by a teammate, not our own drop): claim it (the sim swaps guns only for the drop the brain asked for)
  floorGun(slot, minVal, skip) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const left = sim.phase === 'freeze' ? sim.phaseEnd - t + sim.cfg.buyTime : sim.liveStart + sim.cfg.buyTime - t;
    if (left <= 0 || !sim.drops.length) return null;
    let best = null, bv = -Infinity;
    for (const d of sim.drops) {
      const W = WEAPONS[d.w];
      if (d.kind !== 'gun' || !W || W.slot !== slot || d === skip || !d.ws || this.badDrops.has(d.id) || (d.forId && d.forId !== p.id) || (d.noPick === p.id && t < d.noPickUntil) || Math.abs(d.y - p.pos.y) > 3 * MK) continue;
      const owner = team.claims.get(d.id);
      if (owner && owner !== p.id && sim.players.get(owner)?.alive) continue;
      const v = this.lootVal(d.ws), dist = dist2(p.pos.x, p.pos.z, d.x, d.z);
      // (a gun a human threw down at the feet of a bot it is better for is his: nobody further away sells his own for it)
      if (sim.humanGuns.has(d.ws) && team.members().some(q => { const dq = dist2(q.pos.x, q.pos.z, d.x, d.z); return q !== p && dq < 4 * MK && dq < dist && gunValue(d.ws) > gunValue(q.inv[1]); })) continue;
      const need = (sim.phase === 'freeze' ? sim.phaseEnd - t : 0) + dist * 1.3 / (5 * MOVE) + 1.5;   // (nobody moves in freeze time)
      if (v < minVal || dist > 30 * MK || need > left) continue;
      if (v - dist * 0.01 > bv) { bv = v - dist * 0.01; best = d; }
    }
    if (!best) return null;
    if (this.wantDrop && this.wantDrop !== best.id) this.clearPick();
    this.wantDrop = best.id; team.claims.set(best.id, p.id);
    this.pickUntil = Math.max(t, sim.phase === 'freeze' ? sim.phaseEnd : t) + dist2(p.pos.x, p.pos.z, best.x, best.z) / 3 + 4;
    return best;
  }
  // During buy time: a gun bought this round (still unused in hand) is worse than / as good as one lying within reach ->
  // refund it (the sim's sell rules) and take the floor one, so the team doesn't waste money. If that drop is gone
  // before we get it (someone else took it) while we can still buy, buy again.
  refundCheck() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (t < this.nextRefund) return;
    this.nextRefund = t + 0.5;
    const R = this.refundFor;
    if (R && (!sim.drops.some(d => d.id === R.id) || this.wantDrop !== R.id)) {   // taken (by us or someone else) or given up
      if (p.inv[R.slot] === R.ws) { this.refundFor = null; stat('refundPicked'); }
      else if (p.inv[R.slot]) this.refundFor = null;   // armed some other way
      else if (sim.canBuy(p)) { this.refundFor = null; stat('refundRebuy'); this.buy(); }
      else if (sim.phase === 'live' && t > sim.liveStart + sim.cfg.buyTime) this.refundFor = null;   // (out of the buy zone: kept while buying is still on)
      return;
    }
    if (R || !p.bought || !p.bought.length || !sim.canBuy(p)) return;
    for (let k = p.bought.length - 1; k >= 0; k--) {
      const b = p.bought[k], W = WEAPONS[b.item];
      if (!W || !b.ws || (W.slot !== 1 && W.slot !== 2) || p.inv[W.slot] !== b.ws) continue;
      if (b.ws.mag !== (W.mag ?? 0) || b.ws.reserve !== (W.reserve ?? 0)) continue;   // fired / reloaded: not refundable
      const d = this.floorGun(W.slot, this.lootVal(b.ws) - 1e-6, b.prevDrop);
      if (!d) continue;
      if (sim.sell(p, b.item)) { this.refundFor = { id: d.id, ws: d.ws, slot: W.slot }; stat('refundForDrop'); }
      else this.clearPick();
      return;
    }
  }

  // kitPlan: a human bought a kit after us, the team now has too many: the bot that bought one this round hands it back (sim.sell: buy time only)
  kitRefund() {
    const p = this.p;
    if (!BOT_TUNING.kitPlan || p.team !== 'CT' || !p.defuser || !p.bought?.some(b => b.item === 'defuser') || this.team.kitCount() <= KIT_MAX) return;
    if (this.sim.sell(p, 'defuser')) bump('kit.refund');
  }
  // kitFetch: a fallen CT's kit on the floor: the nearest living CT bot without one goes for it when it is safe and pays off
  kitGoal() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!BOT_TUNING.kitFetch || p.team !== 'CT' || sim.dm()) return null;
    const b = sim.bomb && !sim.bomb.done && !sim.bomb.post ? sim.bomb : null;
    if (p.defuser) {
      if (this.kitFor) { this.kitFor = 0; bump('kit.fetched'); if (b && !b.defuser && team.retake?.go) team.assignRetake(b, team.retake, team.members()); }   // (the job may move to the kit)
      return null;
    }
    if (sim.phase !== 'live' || p.planting || p.defusing || this.utilGoal || this.saving || !sim.drops.length || (b && b.defuser) || (this.enemy && t - this.lastSeen < 1.5)) return null;
    if (t >= (this.kitAt || 0) || this.kitBomb !== b) {
      this.kitAt = t + 0.5; this.kitBomb = b;
      const was = this.kitFor; this.kitFor = 0;
      for (const d of sim.drops) {
        if (d.kind !== 'kit') continue;
        const d1 = dist2(p.pos.x, p.pos.z, d.x, d.z);
        if (d1 > 30 * MK || team.members(false).some(q => q !== p && !q.defuser && !(q.brain && (q.brain.saving || q.planting || q.defusing)) && dist2(q.pos.x, q.pos.z, d.x, d.z) < d1)) continue;   // (a mate closer to it that could go, the human included, has first call)
        if (!b && (d1 > (team.roles.get(p.id)?.roam ? 5 : 12 * MK) || Math.abs(d.y - p.pos.y) > 3 * MK || this.urgent() || [...team.recentEnemies(6)].some(c => dist2(c.x, c.z, d.x, d.z) < 15))) continue;
        const len = pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], [d.x, d.z, d.y]);
        if (!(len < Math.max(d1 * 1.6 + 3, 8))) continue;
        if (b) {   // worth it if the detour costs less than the kit saves (5 s) and the whole way plus the defuse still fits the clock
          const direct = pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], [b.x, b.z, b.y]), on = pathLenVia([d.x, d.z, d.y], [], [b.x, b.z, b.y]);
          if ((len + on - direct) / (5.2 * MOVE) > sim.cfg.defuseTime - sim.cfg.defuseKitTime - 1 || (len + on) / (5.2 * MOVE) + sim.cfg.defuseKitTime + 1 > b.explodeAt - t) continue;
        }
        this.kitFor = d.id;
        break;
      }
      if (this.kitFor && this.kitFor !== was) bump('kit.go' + (b ? '.retake' : ''));
    }
    const d = this.kitFor && sim.drops.find(x => x.id === this.kitFor);
    return d ? { goal: [d.x, d.z], gy: d.y, mode: 'move', tol: 0.4 } : null;
  }

  // -------------------------------------------------------------- perception
  scan() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.blind()) { this.visible = false; return; }
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const fwd = dirFromAngles(p.yaw, 0);
    const cosFov = Math.cos(this.viewFov());
    let best = null, bestScore = Infinity;
    const nY = BOT_TUNING.legAim && BOT_TUNING.aimVisible && this.sk.tac >= 1 ? 4 : 3;   // (legAim: the feet count as a sighting too)
    for (const q of sim.players.values()) {
      if (!q.alive || !sim.foe(p, q) || (q.prot && !q.prot.ends && sim.immune(q))) continue;   // (Deathmatch: everyone else, but nobody still standing under spawn protection)
      const dx = q.pos.x - eye[0], dz = q.pos.z - eye[2], dist = Math.hypot(dx, dz);
      if (dist > 110 * MK) continue;
      const cosA = (dx * fwd[0] + dz * fwd[2]) / (dist + 1e-6);
      const alerted = this.alertUntil > t && this.alert && Math.hypot(this.alert.x - q.pos.x, this.alert.z - q.pos.z) < 8;
      if (q !== this.enemy && cosA < cosFov && dist > 4 && !alerted) continue;
      const hb = hitboxes(q);
      for (let yi = 0; yi < nY; yi++) {
        const y = yi === 0 ? hb.headY : yi === 1 ? q.pos.y + (q.crouch ? 0.85 * CK : 1.1 * BK) : yi === 2 ? q.pos.y + 0.4 * BK : q.pos.y + LEG_FEET;
        if (sim.los(eye, [q.pos.x, y, q.pos.z])) {
          const score = dist - (q === this.enemy ? 8 : 0);
          if (score < bestScore) { bestScore = score; best = q; }
          if (this.team) { const C = this.team.seenBy.get(q.id); if (!C || C.by === p.id || t - C.t > 0.3) this.team.seenBy.set(q.id, { by: p.id, t, x: q.pos.x, z: q.pos.z }); }
          if (this.team) this.team.report('see', q.pos.x, q.pos.z, q.id, 1, q.vel.x, q.vel.z, q.pos.y);
          break;
        }
      }
    }
    if (best) {
      if (best !== this.enemy || t - this.lastSeen > 1.2) {
        if (best !== this.enemy) this.seenAt = t;
        else this.seenAt = t - this.sk.react * 0.5;
        // crosshair placement: an enemy appearing right where we were already aiming is shot sooner
        // and with less initial error (holding a choke pays off; applies to both teams)
        const [ey, ep] = anglesFromDir(best.pos.x - eye[0], best.pos.y + 1.4 * BK - eye[1], best.pos.z - eye[2]);
        const off = Math.hypot(wrapAngle(ey - p.yaw), ep - p.pitch);
        const pre = off < 0.15;
        if (pre && best !== this.enemy) this.seenAt = t - this.sk.react * 0.3;
        // human-ish reaction: some variance, slower for targets at the edge of view or far away
        const far = Math.hypot(best.pos.x - eye[0], best.pos.z - eye[2]) > 35;
        this.reactT = this.sk.react * rnd(0.8, 1.25) + Math.min(1.2, off) * this.sk.periph + (far ? this.sk.react * 0.25 : 0) + Math.max(0, p.flashUntil - t) * 0.8;   // (still a bit white after a flash)
        if (BOT_TUNING.swingReact && best !== this.enemy && !pre) {   // a wide swing: the target's sideways speed across our view (m/s) at < 30 m; a shoulder-wide walk-out barely counts
          const bx = best.pos.x - eye[0], bz = best.pos.z - eye[2], bd = Math.hypot(bx, bz) || 1;
          const lat = Math.abs((best.vel.x * bz - best.vel.z * bx) / bd);
          if (lat > 3 * MOVE && bd < 30) { this.reactT += this.sk.react * 0.35 * Math.min(1, (lat - 3 * MOVE) / (2 * MOVE)); bump('duel.swingLate'); }
        }
        // coop: a mate called this one out (seen by somebody else in the last 2 s, within 5 m of here): expected there, so sooner and closer on him
        const call = best !== this.enemy && this.team && coopOn(this.sk, 'call') ? this.team.seenBy.get(best.id) : null;
        const called = !!call && call.by !== p.id && t - call.t < 2 && dist2(call.x, call.z, best.pos.x, best.pos.z) < 5;
        if (called) { this.reactT = Math.max(0.13, this.reactT * 0.7); bump('coop.call'); }
        this.enemy = best;
        const a = Math.random() * Math.PI * 2, mag = this.sk.err * rnd(0.6, 1.4) * (pre ? 0.5 : 1) * (called ? 0.6 : 1);
        this.errYaw = Math.cos(a) * mag; this.errPitch = Math.sin(a) * mag * 0.6;
        const W = WEAPONS[sim.curWeaponId(p)];
        this.aimHead = Math.random() < (W.type !== 'sniper' ? this.sk.head : sim.curWeaponId(p) === 'ssg08' ? this.sk.scoutHead || 0 : 0);   // (a Scout body shot on armour does not kill)
        this.burstLeft = 0;
        if (BOT_TUNING.freshFight && this.sk.freshFight && !sim.dm()) { this.lastShotSeen = p.lastShot; if (t - p.lastShot > 0.15) this.burstPauseUntil = 0; }
        // a player holding an angle stays put (and crouches at range); movers strafe
        this.strafes = Math.random() < this.sk.strafe * (this.holding ? (this.ppSpot && sim.bomb ? 0 : 0.35) : 1);
      }
      this.visible = true; this.lastSeen = t;
      this.lastSeenPos = { x: best.pos.x, y: best.pos.y + 1.4 * BK, z: best.pos.z, id: best.id, spawnSeq: best.spawnSeq };
    } else this.visible = false;
  }

  // -------------------------------------------------------------- combat
  // Deagle as the primary-equivalent: no primary in hand's slot, the Desert Eagle out, in an eco / force / half-buy round or (overtime, where nobody saves) a buy that
  // afforded no primary (pistol rounds are not part of it); independent of the flag, so the counters can measure the same situation with the priority off
  dgEq(wid) {
    if (wid !== 'deagle' || this.p.inv[1]) return false;
    const k = this.team.roundKind();
    return k === 'eco' || k === 'force' || k === 'half' || (k !== 'pistol' && otOn(this.sim));
  }
  combat(dt) {
    const p = this.p, e = this.enemy, sim = this.sim, t = sim.time, c = p.ctl, sk = this.sk;
    const wid = sim.curWeaponId(p), W = WEAPONS[wid], ws = p.inv[p.slot];
    const hardAim = this.sk.sharp;
    // Track a moving target with the selected difficulty's aiming lag.
    const dx = e.pos.x - e.vel.x * sk.lag - p.pos.x, dz = e.pos.z - e.vel.z * sk.lag - p.pos.z;
    const dist = Math.hypot(dx, dz), speed = Math.hypot(p.vel.x, p.vel.z);
    const ranged = W.type === 'rifle' || W.type === 'mg' || W.type === 'sniper';
    let crouchToShoot = this.holding && ((!this.strafes && ranged && dist > 10 && speed < 1.5) ||
      (!!this.ppSpot?.crouch && !!sim.bomb && (!BOT_TUNING.ppSwing || dist2(p.pos.x, p.pos.z, this.ppSpot.pos[0], this.ppSpot.pos[1]) < 2.5)));   // (on the spot itself, not where he swung out to)
    if (crouchToShoot && BOT_TUNING.ppSwing && sim.bomb && p.team === 'T' && adv(sk)) {   // (only while the crouched eye still sees him: a look-out / swing point is picked for a standing one)
      const ce = [p.pos.x, p.pos.y + eyeHeight(true), p.pos.z];
      if (!sim.los(ce, [e.pos.x, hitboxes(e).headY, e.pos.z]) && !sim.los(ce, [e.pos.x, e.pos.y + 1.1 * BK * (e.crouch ? 0.7 : 1), e.pos.z])) crouchToShoot = false;
    }
    // If this tick can fire, calculate the aim from the same stance the shot will use.
    const stance = hardAim && !p.reloadEnd && ws?.mag > 0 ? crouchToShoot : p.crouch;
    const eye = [p.pos.x, p.pos.y + eyeHeight(stance), p.pos.z];
    const hb = hitboxes(e);
    // Deagle head priority (deagleHead, Normal / Hard): the Deagle is the primary-equivalent (eco / force round, or an overtime buy without a primary): head first
    // while the enemy is within 45 m and not moving faster than the tracking lag lets the head be hit (speed x lag <= 0.10 m, 0.14 once on it), else the chest as
    // before; a head shot waits for the cone to close (shotInacc <= the head's angular size x sk.dgGate) and stands still for it (see the fire gate below)
    const dgEq = this.dgEq(wid), dgf = dgEq && !!sk.dgGate && BOT_TUNING.deagleHead;
    let dgHead = false;
    if (dgf) {
      dgHead = Math.hypot(e.pos.x - eye[0], e.pos.z - eye[2]) <= 45 && Math.hypot(e.vel.x, e.vel.z) * sk.lag <= (this.dgOn ? 0.14 : 0.10) * MOVE;
      this.dgOn = dgHead;
    }
    const useHead = dgf ? dgHead : this.aimHead;
    let ty = useHead ? hb.headY : e.pos.y + sk.body * (e.crouch ? 0.7 : 1);
    // aimVisible (round3_fix, Normal / Hard): scan() counts the enemy as seen when head, chest OR legs has a line of sight; with only the head over a wall the body roll shot
    // the wall 40-100 times. Aim at a part that can actually be hit: the rolled one if visible, else the head / chest / legs that is (kept for 0.35 s so the aim does not flicker)
    // legAim (2026-11-11): the same, plus the feet as a last candidate, and an anti-flicker for the legs (a head / torso that bobs into view for < 0.15 s, e.g. a duck-peek, does not move the aim up)
    const la = BOT_TUNING.legAim && BOT_TUNING.aimVisible && sk.tac >= 1;
    let legMode = false;
    if (BOT_TUNING.aimVisible && sk.tac >= 1) {
      const lx = e.pos.x, lz = e.pos.z;
      if (sim.los(eye, [lx, ty, lz])) {
        if (la && this.aimAlt && this.aimAltFor === e.id && this.aimAlt - e.pos.y < LEG_TOP && sim.los(eye, [lx, this.aimAlt, lz])) {
          if (!this.legBack) this.legBack = t;
          if (t - this.legBack < 0.15) { ty = this.aimAlt; bump('leg.hold'); } else { this.aimAlt = 0; this.legBack = 0; }
        } else this.aimAlt = 0;
      } else {
        this.legBack = 0;
        let alt = this.aimAlt && t < this.aimAltUntil && this.aimAltFor === e.id ? this.aimAlt : 0;
        if (alt && !sim.los(eye, [lx, alt, lz])) alt = 0;
        if (!alt) for (let yi = 0; yi < (la ? 4 : 3); yi++) {
          const y = yi === 0 ? hb.headY : yi === 1 ? e.pos.y + (e.crouch ? 0.85 * CK : 1.1 * BK) : yi === 2 ? e.pos.y + 0.4 * BK : e.pos.y + LEG_FEET;
          if (y !== ty && sim.los(eye, [lx, y, lz])) { alt = y; this.aimAltUntil = t + 0.35; this.aimAltFor = e.id; break; }
        }
        if (alt) { ty = alt; this.aimAlt = alt; bump('aimVis.alt'); }
      }
      legMode = la && ty - e.pos.y < LEG_TOP;
    }
    const dy = ty - eye[1], dist3 = Math.hypot(dx, dy, dz);
    // (low shots go for one leg: the middle of the body is the gap between them)
    const low = ty - e.pos.y < LEG_TOP ? (p.id & 1 ? 1 : -1) * (RIG.HIP_X + 0.03) * BK : 0;
    const [tyaw, tpitch] = anglesFromDir(dx + low * Math.cos(e.yaw), dy, dz - low * Math.sin(e.yaw));
    const k = Math.exp(-dt / sk.errDecay);
    this.errYaw *= k; this.errPitch *= k;
    const wob = Math.sin(t * 3.1 + p.id) * 0.004;
    // sway (Beginner to Normal): a slow wander of the aim the bot does not notice, so it also fires while off the target (the other levels only fire once the aim is on it)
    const sw = sk.sway || 0, swY = sw && sw * (Math.sin(t * 1.7 + p.id * 2.1) + Math.sin(t * 2.9 + p.id * 4.7)) * 0.7, swP = sw && sw * (Math.sin(t * 2.3 + p.id * 3.3) - 1) * 0.35;   // (low rather than high: not into the head)
    // updateWeapon damps the hit punch once before it fires this tick.
    const hitDecay = hardAim && (p.hitY || p.hitP) ? Math.exp(-dt * HIT_PUNCH_BOT.back) : 0;
    const kickYaw = (p.punchY + p.hitY * hitDecay) * DEG;
    const kickPitch = (p.punchP + p.hitP * hitDecay) * DEG;
    const yaw = tyaw + this.errYaw + wob + swY + kickYaw * sk.comp;
    const pitch = tpitch + this.errPitch + swP - kickPitch * sk.comp;
    // a sniper (Hard / Expert) flicks onto somebody near his crosshair; somebody far off it (a flank, behind him) is a normal turn first, and the scope comes up only once he is nearly on him
    const sn = BOT_TUNING.sniper && sk.sharp && W.type === 'sniper', far = sn ? Math.abs(wrapAngle(tyaw - p.yaw)) : 0;
    if (sn && this.flkFor !== this.seenAt) { this.flkFor = this.seenAt; this.flkWide = far > 0.7; this.flkDone = false; bump(this.flkWide ? 'sniper.wide' : 'sniper.flick'); }
    if (sn && this.flkWide && far < 0.3) { this.flkWide = false; this.flkDone = true; }
    const fk = sn && !this.flkDone ? (this.flkWide ? 0.7 : 1.5) : 1;
    let ff = 0;
    if (BOT_TUNING.holdTrack && sk.trk && !sim.dm() && this.holding && speed < 1.5 && t - this.seenAt > this.reactT * 0.5) {   // (the target's angular speed as he sees it, on top of the turn towards it)
      ff = sk.trk * (dz * (e.vel.x - p.vel.x) - dx * (e.vel.z - p.vel.z)) / (dist * dist || 1);
    }
    this.turnTo(yaw, pitch, dt, sk.turn * fk, sk.maxTurn * fk, ff);

    const aimYaw = p.yaw - kickYaw, aimPitch = p.pitch + kickPitch;
    const err = Math.hypot(wrapAngle(aimYaw - tyaw - swY) * Math.cos(tpitch), aimPitch - tpitch - swP);
    const tol = Math.atan2(dgHead ? 0.095 : useHead || (this.aimAlt && ty === this.aimAlt && ty === hb.headY) ? 0.12 : legMode ? 0.09 : 0.24, dist3) + 0.003;   // (the Deagle head tap waits for a tighter aim than a rifle head: 0.095 m of the 0.145 m head)
    const dgLim = dgHead ? Math.min(0.15, Math.max(0.006, Math.atan2(HEAD_R, dist3) * sk.dgGate - 0.006)) : Infinity;   // (the head's angular radius x discipline, minus the standing cone)
    const ready = t - this.seenAt > this.reactT;

    const BS = this.blastState(), out = !!(BS && BS.retreat);   // backing out of the C4 blast (retreatFight)
    if (W.melee && BS && BS.go) {   // (a knife fight can't wait for the blast: out first / stay out, a stab only if it is right there)
      const S = out ? this.escPlan(BS.b, BS.rs) : null;
      if (S) this.navigate(S, W);
      if (ready && dist < 1.8) c.fire = true;
      return;
    }
    if (W.melee) {
      const d = Math.hypot(dx, dz) || 1;
      this.wish = { x: dx / d, z: dz / d, speed: W.speed, jump: false };
      // stab from behind or finish a weak target with the heavy attack, slash otherwise
      const behind = (Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz) / d < -0.5;
      if (ready && dist < 1.5 && (behind || e.hp <= 65)) c.alt = true;
      else if (dist < 1.8 && ready) c.fire = true;
      return;
    }
    if (ws && ws.mag === 0 && !p.reloadEnd) {
      // primary dry mid-fight: the pistol is out faster than a reload (like CS players do)
      const pis = p.inv[2];
      if (p.slot === 1 && pis && pis.mag > 0 && dist < 25) { this.pistolSwap = t; c.slot = 2; return; }
      if (ws.reserve > 0) c.rs++;
    }
    const loading = p.reloadEnd && !(W.shells && ws && ws.mag > 0);   // (loaded shell by shell: a shot breaks the reload off)
    if (loading || (ws && ws.mag === 0)) {
      // reloading in the open: back off out of sight while it finishes (on the way out of the blast: keep going out)
      if (out) { const S = this.escPlan(BS.b, BS.rs); if (S) this.navigate(S, W); }
      else if (!this.urgent()) this.backOff();
      return;
    }

    // snipers scope; sight rifles (AUG / SG 553) zoom for long shots
    const zoom = W.scope || (W.sight && dist > 18);
    if (sn && this.flkWide) c.scoped = false;
    else if (zoom && !this.sim.scopeBusy(p)) { if (!c.scoped) { c.scoped = true; this.scopeAt = t; } } else c.scoped = false;
    p.crouch = crouchToShoot;
    const steady = (W.type === 'pistol' && !dgf) || W.type === 'smg' || W.type === 'shotgun' || speed < W.speed * 0.36;   // (the Deagle holder counter-strafes: it shoots standing, like a rifle)
    const scopedOk = !zoom || c.scoped && t - this.scopeAt > (sk.scopeT || 0.3);
    // legAim: only the legs / feet are exposed (head and torso behind cover). A bolt-action gun takes the leg shot at once when it kills (an AWP leg shot = 86 hp, armour does not count on legs)
    // and otherwise after 0.3 s of the legs being the only thing on show (a duck-peek that opens the torso gets the better shot); an automatic gun fires 4-round bursts and goes quiet for 1.4 s after 9
    // rounds without damage (the spray climbs into the cover); the bot stands still for it (no strafe: the slit is a few cm)
    let legHold = false;
    if (legMode) {
      let L = this.leg;
      if (!L || L.id !== e.id || t - L.last > 1.2) { L = this.leg = { id: e.id, t0: t, last: t, miss: 0, dmg: p.dmgRound, mute: 0, awpW: false }; bump('leg.start'); if (ty - e.pos.y < 0.3) bump('leg.feetOnly'); }
      L.last = t;
      if (p.dmgRound !== L.dmg) { L.dmg = p.dmgRound; L.miss = 0; bump('leg.dmg'); }
      if (t < L.mute) { legHold = true; bump('leg.muteTick'); }
      else if (W.type === 'sniper' && W.rof > 0.9) {
        const kill = e.hp <= Math.floor(W.damage * 0.75);
        if (!kill && t - L.t0 < 0.3) { legHold = true; if (!L.awpW) { L.awpW = true; bump('leg.awpWait'); } }
        else if (ready && steady && scopedOk && err < tol && !p.reloadEnd && !L.awpShot) { L.awpShot = true; bump(kill ? 'leg.awpKillShot' : 'leg.awpShot'); }
      }
    }
    // a sniper's shot counts: the middle of the enemy in view is not enough, the barrel itself must be clear of the frame or corner beside him
    // (he waits for the aim to settle, for at most 0.6 s from the first blocked moment; a clear line, a shot or another enemy starts it afresh)
    let laneHold = false;
    if (!DUST2 && W.type === 'sniper') {
      if (this.laneFor !== this.seenAt || p.lastShot > this.laneT) { this.laneFor = this.seenAt; this.laneT = 0; }
      if (ready && steady && scopedOk && err < tol * (W.auto ? 1.5 : 1) && !loading && !legHold && t >= this.nextTap && t >= p.nextFire) {
        const h = Math.exp(-dt * HIT_PUNCH_BOT.back), d = dirFromAngles(p.yaw - (p.punchY + p.hitY * h) * DEG, p.pitch + (p.punchP + p.hitP * h) * DEG);
        if (!rayBlocked(eye[0], eye[1], eye[2], d[0], d[1], d[2], Math.max(0.1, dist3 - 0.4))) this.laneT = 0;
        else { this.laneT ||= t; laneHold = t - this.laneT < 0.6; bump(laneHold ? 'sniper.laneHold' : 'sniper.laneGiveUp'); }
      }
    }
    let firing = false;
    if (ready && steady && scopedOk && err < tol * (W.auto ? 1.5 : 1) && !loading && p.shotInacc <= dgLim && !legHold && !laneHold) {
      if (W.auto) {
        if (t >= this.burstPauseUntil) {
          if (this.burstLeft <= 0) this.burstLeft = dist < 9 ? 30 : Math.round(rnd(sk.burst[0], sk.burst[1]));
          if (legMode && this.burstLeft > LEG_BURST) { this.burstLeft = LEG_BURST; bump('leg.clamp'); }
          c.fire = true; firing = true;
        }
      } else if (t >= this.nextTap && t >= p.nextFire) {
        c.fs++; firing = true;
        this.nextTap = t + (W.type === 'pistol' ? (BOT_TUNING.pistolSpam && this.runGun(wid) ? (dist < 20 ? rnd(0.1, 0.16) : rnd(0.12, 0.22)) : rnd(0.08, 0.25)) : 0.05);
      }
    }
    if (p.lastShot !== this.lastShotSeen) {
      this.lastShotSeen = p.lastShot;
      if (W.auto && --this.burstLeft <= 0) { this.burstPauseUntil = t + rnd(0.2, 0.45) + (dist > 25 ? 0.2 : 0); this.duelBreak(e, W, dist, out); }
      if (legMode && this.leg) {
        const L = this.leg; bump('leg.shots'); L.awpShot = false;
        if (W.type !== 'sniper' && ++L.miss >= LEG_MISS) { L.mute = t + LEG_MUTE; L.miss = 0; bump('leg.mute'); }
      }
      if (dgEq) { bump('deagle.eq.shots'); if (dgf) bump(dgHead ? 'deagle.pri.shotsHead' : 'deagle.pri.shotsBody'); }   // (counters: Deagle-as-primary shots, with / without the head priority)
    }
    // hurt badly and losing the duel at range: break line of sight instead of standing in it
    if (p.hp <= 30 && t - this.lastDamaged < 0.4 && !firing && dist > 10 && !this.urgent() && !out && this.backOff()) return;
    // movement: stand still to shoot rifles, strafe between bursts
    const shooting = firing || t - p.lastShot < 0.12;
    // (a Deagle holder strafes only between shots, and not once the cone is nearly closed for a head shot: it stops for the tap)
    const stand = BOT_TUNING.stopFirst && sk.stopFirst && !sim.dm() && ranged && p.lastShot < this.seenAt && t - this.seenAt < this.reactT + 0.6;
    if (this.strafes && !stand && !legMode && (dgf ? !shooting && (!dgHead || p.shotInacc > dgLim * 1.8) : (!shooting || W.type === 'pistol' || W.type === 'smg'))) {
      if (t > this.strafeUntil) { this.strafeDir = -this.strafeDir; this.strafeUntil = t + rnd(0.25, 0.7); }
      this.wish = { x: Math.cos(p.yaw) * this.strafeDir, z: -Math.sin(p.yaw) * this.strafeDir, speed: moveSpeed(W, c.scoped), jump: false };
    } else if (BOT_TUNING.cStrafe && sk.tac >= 1 && !steady && !out && !(this.wish && this.wish.speed > 0) && speed > W.speed * 0.25 && t - this.seenAt > this.reactT - 0.2) {
      // counter-strafe: about to shoot while still sliding: push against the motion so the stop takes ~0.07 s instead of ~0.2 s of friction
      this.wish = { x: -p.vel.x / speed, z: -p.vel.z / speed, speed: Math.min(speed, W.speed), jump: false };
      bump('duel.cStrafe');
    }
    if (BOT_TUNING.pistolClose && !out && !legMode && this.runGun(wid)) this.pistolPush(W, dist, dx, dz);
    if (out) this.retreatFight(BS, W, dist, ready && err < tol * 2);
  }
  // duelDisc: against the better gun for this fight (an AK, a sniper rifle from afar, a rifle against a pistol / SMG) one burst, then behind the cover we came from and out again; most of the time
  // (sk.disc), the rest is a bold fight to the end. Not once he is badly hit, not with a mate shooting at him too, not when the clock or the bomb needs us.
  duelBreak(e, W, dist, out) {
    const p = this.p, sim = this.sim, t = sim.time, sk = this.sk;
    if (!BOT_TUNING.duelDisc || !sk.disc || out || this.disc || sim.phase !== 'live' || (sim.bomb && !sim.bomb.done) || this.urgent() || p.planting) return;
    if (this.discFor !== this.seenAt) { this.discFor = this.seenAt; this.discOn = Math.random() < sk.disc; this.discHp = e.hp; }
    if (!this.discOn || this.discHp - e.hp >= 60) return;
    const E = WEAPONS[sim.curWeaponId(e)], light = W.type === 'pistol' || W.type === 'smg' || W.type === 'shotgun';
    const worse = E.type === 'sniper' ? dist > 20 : E.type === 'rifle' && (light ? dist > 16 : dist > 10 && sim.curWeaponId(e) === 'ak47' && sim.curWeaponId(p) !== 'ak47');
    if (!worse || this.team.members().some(q => q !== p && q.brain.enemy === e && q.brain.visible)) return;
    this.retreat = null;
    const pt = this.retreatPoint();
    if (!pt || dist2(p.pos.x, p.pos.z, pt[0], pt[1]) > 5 || sim.los([e.pos.x, e.pos.y + 1.6 * BK, e.pos.z], [pt[0], heightAt(pt[0], pt[1]) + 1.5 * BK, pt[1]])) { bump('disc.noCover'); return; }
    this.disc = { pt, t0: t, until: t + rnd(1.1, 1.9) }; bump('disc.start');
  }
  discAct(dt) {
    const D = this.disc, p = this.p, t = this.sim.time, e = this.enemy, seen = e && this.visible;
    const d = dist2(p.pos.x, p.pos.z, D.pt[0], D.pt[1]);
    if (t > D.until || this.urgent() || (seen && (t - D.t0 > 1 || d < 0.7 || dist2(p.pos.x, p.pos.z, e.pos.x, e.pos.z) < 7))) { this.disc = null; return false; }
    const w = p.inv[p.slot], W = WEAPONS[this.sim.curWeaponId(p)];
    if (d > 0.5) this.navigate(D.pt, W); else this.wish = { x: 0, z: 0, speed: 0, jump: false };
    if (!seen && w && W.mag && w.mag < W.mag * 0.4 && w.reserve > 0 && !p.reloadEnd) p.ctl.rs++;
    if (this.lastSeenPos) this.lookAt(this.lastSeenPos, dt, 8);
    return true;
  }
  // pistolSpam: the two close-range pistols (fast, big mag, hardly any penalty on the run)
  runGun(wid) { return this.sk.tac >= 1 && (wid === 'elite' || wid === 'tec9'); }
  // ...are never shot from a standstill in the open: strafe, and close in on the last enemy when he is 9-24 m away (not when holding an angle, hurt, or on the plant / defuse)
  pistolPush(W, dist, dx, dz) {
    const p = this.p, t = this.sim.time, team = this.team;
    if (dist > 24 || p.planting || p.defusing || this.holding) return;
    if (t > this.strafeUntil) { this.strafeDir = -this.strafeDir; this.strafeUntil = t + rnd(0.25, 0.7); }
    const d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, go = dist > 9 && p.hp > 35 && !this.urgent() && team.aliveEnemies() === 1 ? 0.8 : 0;   // (with more enemies about, closing in walks into the next one's view: -15 points as T)
    let x = Math.cos(p.yaw) * this.strafeDir + fx * go, z = -Math.sin(p.yaw) * this.strafeDir + fz * go;
    const L = Math.hypot(x, z) || 1; x /= L; z /= L;
    if (!walkable(p.pos.x + x * 0.8 * MOVE, p.pos.z + z * 0.8 * MOVE)) return;
    this.wish = { x, z, speed: W.speed, jump: false };
    bump(go ? 'buy2.push' : 'buy2.strafe');
  }

  // half the view: less to the sides through a scope
  viewFov() { return BOT_TUNING.sniper && this.p.ctl.scoped && sniperOf(this.p) ? Math.min(0.9, this.sk.fov) : this.sk.fov; }
  // a sniper on his spot looks through the scope at the angle he holds (Normal and up), so the first shot does not wait for the zoom
  holdScope(c) {
    const p = this.p, W = WEAPONS[this.sim.curWeaponId(p)];
    const on = BOT_TUNING.sniper && adv(this.sk) && W && W.type === 'sniper' && p.slot === 1 && this.holding && this.angleHold && !this.sim.scopeBusy(p) && !this.throwing && !this.utilGoal && !this.blind() && Math.hypot(p.vel.x, p.vel.z) < 0.6;
    if (on && !c.scoped) this.scopeAt = this.sim.time;
    c.scoped = !!on;
  }
  turnTo(yaw, pitch, dt, rate, maxRate, ff = 0) {   // (ff: a turn that follows a moving target, rad/s, inside the same limit)
    const p = this.p;
    const f = Math.min(1, rate * dt), lim = maxRate * dt;
    let sy = wrapAngle(yaw - p.yaw) * f + ff * dt, sp = (pitch - p.pitch) * f;
    sy = Math.max(-lim, Math.min(lim, sy)); sp = Math.max(-lim, Math.min(lim, sp));
    p.yaw = wrapAngle(p.yaw + sy);
    p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch + sp));
  }
  lookAt(pt, dt, rate, maxRate = 8) {
    const p = this.p;
    const dx = pt.x - p.pos.x, dy = pt.y - (p.pos.y + eyeHeight(p.crouch)), dz = pt.z - p.pos.z;
    if (Math.hypot(dx, dz) < 0.2) return;
    const [y, pi] = anglesFromDir(dx, dy, dz);
    this.turnTo(y, pi, dt, rate, maxRate);
  }

  // -------------------------------------------------------------- objectives
  objective(dt) {
    const p = this.p, sim = this.sim, t = sim.time;
    this.planting = false; this.ppSpray = null;
    if (t - sim.liveStart < this.startDelay * (p.team === 'CT' ? pace(this.sk).goCT : 1)) return;
    const soloSupport = p.team !== 'CT' || !this.team.roles.get(p.id)?.roam;
    const postRetake = p.team === 'CT' && this.sk.tac >= 1 && sim.bomb && !sim.bomb.done && !sim.bomb.post;
    { const pf = this.plantFirst(); if (pf) return this.execute(pf, dt); }
    if (sim.phase === 'post') { const pl = this.postLoot(); if (pl) return this.execute(pl, dt); }
    if (sim.dm()) { const g = this.dmGoal(); if (g) this.execute(g, dt); return; }   // (Deathmatch: no team plan, hunt)
    const o = this.saveGoal() || this.kitGoal() || (postRetake ? this.lootRetakeGoal() || this.objectiveCT() : null) || this.laneBan(this.lootTradeGoal()) || (soloSupport && (this.laneBan(this.tradeGoal()) || this.laneBan(this.allyGoal()))) ||
      (p.team === 'T' ? this.laneBan(this.swingGoalT()) || this.c4PassGoal() || this.laneGate(() => this.doorGate(() => this.pickupGoal() || this.duoGoal() || this.objectiveT())) : this.midSmokeGate(this.midCross(this.pickupGoal() || this.duoGoal() || this.objectiveCT())));
    if (postRetake && o && BOT_TUNING.rtClear && !this.saving && !o.look) { const lk = this.rtLook(sim.bomb); if (lk) o.look = lk; }   // (the common post-plant spots are cleared on the way in)
    if (o) this.execute(this.guardMidGoal(o), dt);
  }

  // plantFirst (see BOT_TUNING): a plant goal at the nearer site for the C4 carrier, or null
  plantFirst() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (!BOT_TUNING.plantFirst || p.team !== 'T' || !p.c4 || sim.bomb || sim.dm() || (sim.phase !== 'live' && sim.phase !== 'post')) { this.pf1 = null; return null; }
    const G = coarse(), i = G.at(p.pos.x, p.pos.z, p.pos.y);
    if (i < 0) return null;
    let site = null, d = Infinity;
    for (const s of ['A', 'B']) { const z = PLANT_ZONES[s], j = G.at(z.x, z.z, z.y), dj = j >= 0 ? G.dist(j)[i] : Infinity; if (dj < d) { d = dj; site = s; } }
    if (!site || !(d < Infinity)) return null;
    if (sim.inSite(p)) d = 0;
    const left = sim.phaseEnd - t, need = d / (5.2 * MOVE) + sim.cfg.plantTime;
    let why = null;
    if (sim.phase === 'post') { if (p.planting || left > need + (this.pf1 ? -1 : 0.2)) why = 'post'; }   // (once on the way it keeps going while the plant can still about finish)
    else if (left < need + 7) why = 'clock';
    else { const ct = this.team.aliveEnemies(), ts = this.team.members(false).length; if (ct === 1 || (ct === 2 && ts >= 3)) why = 'lead'; }
    if (!why) { this.pf1 = null; return null; }
    if (!this.pf1 || this.pf1.site !== site || (this.plantArrive && t - this.plantArrive > 1.8 && !p.planting)) { this.pf1 = { site, spot: plantSpotIn(site) }; this.plantArrive = 0; bump('plantFirst.' + why); }
    return { goal: this.pf1.spot, gy: PLANT_ZONES[site].y, mode: 'plant', tol: 0.45, run: true };
  }

  // Lost cause (CT: no time left to defuse; anyone: the bomb is about to blow; T: the clock ran out
  // without a plant): keep the gun and get away.
  saveGoal() {
    const o = this.saveGoal0();
    if (this.sa && this.saTick !== this.sim.time) { if (this.sim.phase === 'post') { const g = this.savePost(); if (g) return g; } this.saveDrop(); }   // (nothing to save any more: back to the round)
    if (o || this.sk.tac < 1) return o;
    return (BOT_TUNING.saveActive && this.sim.phase === 'post' ? this.savePost() : null) || (BOT_TUNING.huntSave ? this.huntGoal() : null);
  }
  saveGoal0() {
    const p = this.p, sim = this.sim, t = sim.time, b = sim.bomb && !sim.bomb.done && !sim.bomb.post ? sim.bomb : null;
    let save = false;
    if (b) {
      if (this.saveKind === 'pre' || this.saveKind === 'time') { this.saving = false; this.saveKind = null; this.saveSpot = null; this.sh = null; }   // (the plant changes the picture)
      const left = b.explodeAt - t, dB = dist2(p.pos.x, p.pos.z, b.x, b.z);
      const defusedInTime = b.defuser && b.defuseEnd < b.explodeAt;
      if (p.team === 'T' && BOT_TUNING.retreatFight) { const g = this.retreatGoal(b); if (!g && this.sk.tac >= 1 && BOT_TUNING.ecoSave && BOT_TUNING.saveJudge && BOT_TUNING.saveActive && !this.defCont && this.saveMine(b)) return this.saveGo('post', b); return g && g.tol === 50 && this.sk.tac >= 1 && BOT_TUNING.huntSave ? this.huntGoal() || g : g; }   // (out of the blast already: a hunt goes on)
      // time needed to get out of the blast (the sim does damage by distance only, walls don't help): run before it is too late
      const clear = Math.min(10, Math.max(0, BLAST_SAFE + 4 - dB) / (4.5 * MOVE) * 1.3 + 3);
      if (b.defuser === p.id || defusedInTime) save = false;
      else if (p.team === 'CT') {
        const assigned = sim.players.get(this.team.retake?.defuser);
        const runner = assigned?.alive ? assigned : p;
        const travel = dist2(runner.pos.x, runner.pos.z, b.x, b.z) * (BOT_TUNING.defuseMargin && this.sk.tac >= 1 ? 1.3 : 1) / (5.5 * MOVE);
        save = left < (runner.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + travel + 0.3 || (BOT_TUNING.ecoSave && (BOT_TUNING.saveJudge && this.sk.tac >= 1 ? this.saveMine(b) : this.hopelessRetake(b, left)));
      }
      else save = left < clear + 1;
      if (save && BOT_TUNING.saveActive && this.sk.tac >= 1 && p.team === 'CT') return this.saveGo('post', b);
      if (save && dB > BLAST_SAFE + 2) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: null, tol: 50 };
      if (save) {
        if (!this.saving) { this.saving = true; this.saveKind = 'post'; BOT_STATS.saves = (BOT_STATS.saves || 0) + 1; this.saveSpot = null; bump('save.start.' + p.team + '.post'); }
        if (!this.saveSpot) this.saveSpot = this.hideSpot(b);
        if (this.saveSpot) return { goal: this.saveSpot, mode: 'hold', watch: [[b.x, b.z]], tol: 1.5, look: BOT_TUNING.saveSmart && this.sk.tac >= 1 ? this.clearLook('post') || undefined : undefined };   // (saveSmart: the corner ahead is cleared on the way out)
      }
      return null;
    }
    const LA = this.lastAwpDec();
    if (LA && (!LA.clutch || (sim.phaseEnd - t < 8 && !p.c4))) return this.saveGo('time', null);
    if (LA) return null;
    if (otOn(sim)) return null;   // overtime: no pre-plant gun save, no time-out save (the T keeps playing the clock, the CT keeps its angle)
    const pre = BOT_TUNING.ecoSave ? this.preSave() : null;
    if (pre) return pre;
    if (p.team === 'T' && !p.c4 && (sim.phaseEnd - t < 8 || (BOT_TUNING.ecoSave && sim.phaseEnd - t < 30 && this.team.members(false).length === 1 && this.team.aliveEnemies() >= 3 && gunValue(p.inv[1]) >= 2.3))) {
      const ct = this.team.aliveEnemies(), ts = this.team.members(false).length;
      if (ts <= ct && BOT_TUNING.saveActive && this.sk.tac >= 1 && gunValue(p.inv[1]) >= 2.3) return this.saveGo('time', null);
      if (ts <= ct && t - this.lastSeen > 3) {
        const smart = BOT_TUNING.saveSmart && this.sk.tac >= 1 && sim.phaseEnd - t >= 8;   // (a long clock save walks to a nook; the last 8 s stay where it stands)
        if (!this.saving) { this.saving = true; BOT_STATS.saves = (BOT_STATS.saves || 0) + 1; if (smart) { this.saveKind = 'time'; this.saveSpot = null; this.sh = null; } else bump('save.start.T.time'); }
        if (smart && this.saveKind === 'time') return this.saveSmartGoal('time');
        return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: this.lastSeenPos ? [[this.lastSeenPos.x, this.lastSeenPos.z]] : null, tol: 50 };
      }
    }
    return null;
  }

  // The last T, with an AWP / Scout, no bomb down, against 3 CTs: he keeps the gun for the next round but for 1 time in 10 (4-5 CTs: 1 in 25), when he plays for the win; always for the win on a round
  // with nothing to save for. Decided once a round. Against 1-2 CTs the usual rules decide (measured: waiting for a pick first, or watching the planted C4 from afar, won no more of them).
  lastAwpDec() {
    const p = this.p, sim = this.sim, team = this.team;
    if (!BOT_TUNING.lastAwp || !adv(this.sk) || p.team !== 'T' || sim.phase !== 'live' || sim.bomb || sim.time - sim.liveStart < 5 || !sniperOf(p) || team.members(false).length !== 1) return null;
    const n = team.aliveEnemies();
    if (n < 3) return null;
    if (!this.lastA) {
      this.lastA = { clutch: otOn(sim) || sim.lastRoundOfHalf() || sim.matchPoint('T') || sim.matchPoint('CT') || Math.random() < (n === 3 ? 0.1 : 0.04) };
      bump('lastAwp.v' + n + (this.lastA.clutch ? '.clutch' : '.save'));
    }
    return this.lastA;
  }

  // Pre-plant save: the round is lost on numbers (1v4+, 2v5), the gun is worth keeping (AWP / rifle) and the economy needs
  // it (not on the last round of a half / match point, not when the money plus loss bonus rebuys it anyway). CTs then
  // save; a lone T with the clock still long usually does (hard bots sometimes go for the pick). Decided once per
  // head-count: a kill re-decides (a 1v2 is playable again). Never with a human teammate alive.
  preSave() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const n = team.members(false).length, m = team.aliveEnemies(), key = n + 'v' + m + ':' + (p.inv[1] ? p.inv[1].id : '-');
    let D = this.saveDec;
    if (t - sim.liveStart <= 5) return null;
    if (BOT_TUNING.saveJudge && this.sk.tac >= 1) { if (!this.saveMine(null)) { if (this.saving && this.saveKind === 'pre') { this.saving = false; this.saveKind = null; this.sh = null; } return null; } D = this.saveDec = { key, save: true }; }
    if (!D || D.key !== key) {
      // (round1_fix, saveLate: a T pair 2v5 / lone T 1v4+ does not give the gun up in the first 40 s, nor while the C4 lies on the floor: the plant is still a win condition (two Ts at 100 HP with 99 s left and the
      // dropped bomb 20 m away ran home and lost on time with no CT dead). Not cached: the decision is made again every tick until it can be taken)
      if (BOT_TUNING.saveLate && this.sk.tac >= 1 && p.team === 'T' && ((n === 1 && m >= 4) || (n === 2 && m >= 5)) && (t - sim.liveStart < 40 || sim.drops.some(d => d.kind === 'c4'))) { if (this.slKey !== key) { this.slKey = key; bump('save.lateHold'); } return null; }
      // (round2_fix, ctSaveLate: the same for a CT pair 2v5 / lone CT 1v4+: saving before the plant denies nothing and hands the Ts a free plant - a CT 2v5 hid at 17 s and the Ts planted unopposed at 34 s)
      if (BOT_TUNING.ctSaveLate && this.sk.tac >= 1 && p.team === 'CT' && ((n === 1 && m >= 4) || (n === 2 && m >= 5)) && t - sim.liveStart < 40) { if (this.slKey !== key) { this.slKey = key; bump('save.lateHold'); bump('save.lateHold.CT'); } return null; }
      D = this.saveDec = { key, save: false };
      const W = p.inv[1] && WEAPONS[p.inv[1].id];
      const lost = (n === 1 && m >= 4) || (n === 2 && m >= 5);
      if (lost && W && gunValue(p.inv[1]) >= 2.3 && !team.members(false).some(q => !q.brain)) {
        const other = p.team === 'T' ? 'CT' : 'T';
        const last = sim.lastRoundOfHalf() || sim.matchPoint(p.team) || sim.matchPoint(other);
        const bonus = sim.lossPay(p.team);
        const covered = p.money + bonus >= (W.price || 0) + 1650;   // rebuys it (and armour) next round anyway
        const hard = this.sk.sharp;
        if (!last && !covered) D.save = p.team === 'CT' ? Math.random() < (hard ? 0.82 : 0.92) : sim.phaseEnd - t > 30 && Math.random() < (this.sk.tac < 1 ? 0.85 : hard ? 0.62 : 0.75);
        stat(D.save ? 'savePre' : W.type === 'sniper' ? 'clutchAwp' : 'clutch');
      }
    }
    if (!D.save) { if (this.saving && this.saveKind === 'pre') { this.saving = false; this.saveKind = null; this.sh = null; } return null; }
    if (BOT_TUNING.saveActive && this.sk.tac >= 1) return this.saveGo('pre', null);
    if (!this.saving) { this.saving = true; this.saveKind = 'pre'; this.saveSpot = null; this.sh = null; BOT_STATS.saves = (BOT_STATS.saves || 0) + 1; if (!(BOT_TUNING.saveSmart && this.sk.tac >= 1)) bump('save.start.' + p.team + '.pre'); }
    if (BOT_TUNING.saveSmart && this.sk.tac >= 1) return this.saveSmartGoal('pre');
    if (!this.saveSpot || t > this.saveSpotAt + 8) { this.saveSpot = this.hideSpot(null) || this.saveSpot; this.saveSpotAt = t; }
    if (!this.saveSpot) return null;
    const near = this.team.contacts.some(c => c.id && t - c.t < 8 && dist2(c.x, c.z, p.pos.x, p.pos.z) < 25);   // (quiet steps with enemies close)
    return { goal: this.saveSpot, mode: 'hold', watch: this.lastSeenPos ? [[this.lastSeenPos.x, this.lastSeenPos.z]] : null, tol: 1.5, walk: near };
  }
  // A save spot (spawns, hold spots) out of the enemies' sight: away from where they were seen / heard lately (and from
  // the bomb's blast when there is one), not visible from those places, as close as possible
  hideSpot(bomb, rs = BLAST_SAFE, avoid = null) {
    const p = this.p, t = this.sim.time, thr = [], cand = [];
    for (const c of this.team.contacts) if (c.id && t - c.t < 20) thr.push([c.x, standHeight(c.x, c.z, c.y) + 1.6 * BK, c.z]);
    // a T backing out of its bomb takes one of the site's exits towards the T side (TACTICS.ppExits) when one is far enough
    const ex = bomb && p.team === 'T' ? ((TACTICS.ppExits || {})[bomb.site] || []).filter(s => dist2(s[0], s[1], bomb.x, bomb.z) >= rs + 3) : [];
    // saveSmart: a quiet nook off the lines (nookSpot) instead of the spawns / hold positions (a T leaving its bomb through a site exit keeps the exit)
    this.saveNook = null;
    if (BOT_TUNING.saveSmart && !ex.length) {
      const n = this.nookSpot(bomb, rs, avoid);
      if (n) { this.saveNook = n; bump('save.spot.nook'); if (SPAWNS[p.team === 'T' ? 'T' : 'CT'].some(s => dist2(s[0], s[1], n.x, n.z) < 7)) bump('save.spot.atSpawn'); return [n.x, n.z]; }
      bump('save.spot.fallback');
    }
    for (const s of ex.length ? ex : SAVE_SPOTS) {
      if (bomb && dist2(s[0], s[1], bomb.x, bomb.z) < rs + (ex.length ? 3 : 4)) continue;
      const d = dist2(s[0], s[1], p.pos.x, p.pos.z);
      if (d > (bomb && p.team === 'T' ? 120 * MK : 60 * MK) && !ex.length) continue;   // (a hurt T needs a long way out)
      const eye = [s[0], heightAt(s[0], s[1]) + 1.6 * BK, s[1]];
      let pen = 0;
      for (const q of thr) {
        const dq = dist2(q[0], q[2], s[0], s[1]);
        if (dq < 14 * MK) pen += 40 * MK; else if (dq < 45 * MK && !wallBlocked(q, eye)) pen += 25 * MK;
        // ...and the way there should not run past them
        const vx = s[0] - p.pos.x, vz = s[1] - p.pos.z, L2 = vx * vx + vz * vz || 1, k = Math.max(0, Math.min(1, ((q[0] - p.pos.x) * vx + (q[2] - p.pos.z) * vz) / L2));
        if (dist2(p.pos.x + vx * k, p.pos.z + vz * k, q[0], q[2]) < 9) pen += 30 * MK;
      }
      if (ex.length) {   // (out of the blast: not back past the bomb - that way out is the longest)
        const vx = s[0] - p.pos.x, vz = s[1] - p.pos.z, L2 = vx * vx + vz * vz || 1, k = Math.max(0, Math.min(1, ((bomb.x - p.pos.x) * vx + (bomb.z - p.pos.z) * vz) / L2));
        if (dist2(p.pos.x + vx * k, p.pos.z + vz * k, bomb.x, bomb.z) < dist2(p.pos.x, p.pos.z, bomb.x, bomb.z) - 3) pen += 150;
      }
      cand.push([d + pen, s]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    // a T getting out of the blast: the real way there (A*) must not run back past the bomb either (round a wall the
    // straight line hides it: a T on the Short corner whose best exit is down Long would run through the site; a hurt T
    // whose radius outgrew every exit falls back on the save spots, some of them across the site) - the 8 best are
    // checked (once per retreat), an unsafe or unreachable one only when no other is left
    if (bomb && p.team === 'T' && cand.length > 1) {
      const dB = dist2(p.pos.x, p.pos.z, bomb.x, bomb.z), c = this.startCell();
      cand.length = Math.min(cand.length, 8);
      for (const q of cand) {
        const P = findPath(c[0], c[1], q[1][0], q[1][1]);
        if (!P) { q[0] += 2000; continue; }
        let len = 0, prev = c, back = false;
        const lim = dB - 3;   // (any dip more than 3 m closer to the bomb than we are now is the way back in)
        for (const w of P) {   // (closest approach along each string-pulled segment, not just its corners)
          const vx = w[0] - prev[0], vz = w[1] - prev[1], L2 = vx * vx + vz * vz, k = L2 ? Math.max(0, Math.min(1, ((bomb.x - prev[0]) * vx + (bomb.z - prev[1]) * vz) / L2)) : 0;
          if (dist2(prev[0] + vx * k, prev[1] + vz * k, bomb.x, bomb.z) < lim) back = true;
          len += Math.sqrt(L2); prev = w;
        }
        q[0] += (len - dist2(p.pos.x, p.pos.z, q[1][0], q[1][1])) * 0.5 + (back ? 1000 : 0);
      }
      cand.sort((a, b) => a[0] - b[0]);
    }
    return cand.length ? cand[0][1] : null;
  }
  // ---- smart save (saveSmart; the nook picks also apply to Easy, the hiding / quiet / ambush flow is Normal / Hard) ------------------------------------------------------------------
  // The nearest enemy sound / sight the team legitimately has (footsteps heard, a sighting, gunfire, a hit; fuzzed positions): { x, z, d, age, n = distinct enemies in the window }
  heardNear(maxAge = 6, maxD = 40) {
    const p = this.p, t = this.sim.time, ids = new Set();
    let best = null;
    for (const c of this.team.contacts) {
      if (!c.id || (c.kind !== 'step' && c.kind !== 'shot' && c.kind !== 'see' && c.kind !== 'hit')) continue;
      const age = t - c.t;
      if (age > maxAge) continue;
      const d = dist2(c.x, c.z, p.pos.x, p.pos.z);
      if (d > maxD) continue;
      ids.add(c.id);
      if (!best || d + age * 2 < best.d + best.age * 2) best = { x: c.x, z: c.z, d, age, kind: c.kind };
    }
    if (best) best.n = ids.size;
    return best;
  }
  // The best hiding place for this saver from the static nook table (saveNooks) and this round's intel: a cheap score for all of them (table quality, distance, a threat that
  // was seen / heard within 14 m or with a line to the spot, the straight way past one), then the real walk (A*) for the 4 best (length, a leg within 4.5 m of a threat). Not inside
  // the blast (+4 m); `avoid` = { x, z, not } a sound to get away from and the nook we hold now (a different one, 6+ m away). Returns the nook entry or null.
  nookSpot(bomb, rs = BLAST_SAFE, avoid = null) {
    const p = this.p, t = this.sim.time, N = saveNooks()[p.team], thr = [];
    for (const c of this.team.contacts) if (c.id && t - c.t < 20) thr.push([c.x, standHeight(c.x, c.z, c.y) + 1.6 * BK, c.z]);
    if (avoid) thr.push([avoid.x, heightAt(avoid.x, avoid.z) + 1.6 * BK, avoid.z]);
    const cand = [];
    for (const n of N) {
      if (avoid && avoid.not && dist2(n.x, n.z, avoid.not[0], avoid.not[1]) < 6) continue;
      if (bomb && dist2(n.x, n.z, bomb.x, bomb.z) < rs + 4) continue;
      const d = dist2(n.x, n.z, p.pos.x, p.pos.z);
      if (d > (avoid ? 30 * MK : 110 * MK)) continue;   // (a move away from a sound stays local: quiet, short, off the lines; the first pick may be across the map)
      const eye = [n.x, n.y + 1.1 * BK, n.z], vx = n.x - p.pos.x, vz = n.z - p.pos.z, L2 = vx * vx + vz * vz || 1;
      let pen = 0;
      for (const q of thr) {
        const dq = dist2(q[0], q[2], n.x, n.z);
        if (dq < 14 * MK) pen += 40; else if (dq < 45 * MK && !wallBlocked(q, eye)) pen += 18;
        const k = Math.max(0, Math.min(1, ((q[0] - p.pos.x) * vx + (q[2] - p.pos.z) * vz) / L2));
        if (dist2(p.pos.x + vx * k, p.pos.z + vz * k, q[0], q[2]) < 7) pen += 25;
      }
      cand.push([n.q + d * 0.06 + pen, n]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const c0 = this.startCell();
    let best = null;
    for (let i = 0; i < cand.length && i < 4; i++) {
      const [sc, n] = cand[i], P = findPath(c0[0], c0[1], n.x, n.z, p.pos.y);
      if (!P) continue;
      let len = 0, prev = c0, pen = 0;
      const hit = new Set(), dB = bomb ? dist2(p.pos.x, p.pos.z, bomb.x, bomb.z) : 0;
      for (const w of P) {
        const seg = [prev[0], prev[1], w[0], w[1]];
        len += dist2(prev[0], prev[1], w[0], w[1]);
        if (bomb && segD(bomb.x, bomb.z, seg) < dB - 3) pen += 80;   // (a way out of the blast must not run back past the bomb)
        thr.forEach((q, j) => { if (!hit.has(j) && segD(q[0], q[2], seg) < 4.5) { hit.add(j); pen += 20; } });
        prev = w;
      }
      if (avoid && len > 45 * MK) continue;
      const tot = sc + len * 0.04 + pen;
      if (!best || tot < best[0]) best = [tot, n];
    }
    return best ? best[1] : null;
  }
  // The first corner of the way ahead within maxD m (the nav path of the last navigate): the crosshair goes to the far side of it (3.5 m along the next leg), so the bot clears the angle
  // as it comes up to it instead of looking along its heading / at its feet. null = straight. { pt, d }
  cornerLook(maxD = 9) {
    const P = this.path, p = this.p;
    if (!P || this.pi >= P.length) return null;
    let ax = p.pos.x, az = p.pos.z, acc = 0, pdx = 0, pdz = 0, have = false;
    for (let i = this.pi; i < P.length && acc < maxD; i++) {
      const q = P[i];
      if (q[2] === 'J') return null;
      const sx = q[0] - ax, sz = q[1] - az, L = Math.hypot(sx, sz);
      if (L < 0.3) { ax = q[0]; az = q[1]; continue; }
      const dx = sx / L, dz = sz / L;
      if (have && pdx * dx + pdz * dz < 0.8) return { pt: [ax + dx * Math.min(3.5, L), az + dz * Math.min(3.5, L)], d: acc };
      if (!have && i === this.pi && L > 1.2 && this.wish && (this.wish.x || this.wish.z) && this.wish.x * dx + this.wish.z * dz < 0.8) return { pt: [ax + dx * Math.min(3.5, L), az + dz * Math.min(3.5, L)], d: 0 };
      pdx = dx; pdz = dz; have = true; acc += L; ax = q[0]; az = q[1];
    }
    return null;
  }
  // `look` for a moving save / retreat: a known threat first (the caller's), else the corner ahead within 9 m; counted per distinct corner
  clearLook(kind) {
    const c = this.cornerLook();
    if (!c) return null;
    const key = Math.round(c.pt[0]) + ',' + Math.round(c.pt[1]);
    if (this.clearKey !== key) { this.clearKey = key; bump('save.clear.' + kind); }
    return c.pt;
  }
  // Where the enemy must come round to find the nook we hold (nookApproach from the enemy spawn and both sites; up to 3 distinct points)
  nookWatch(n) {
    const enemy = this.p.team === 'T' ? 'CT' : 'T', starts = [SPAWNS[enemy][0], SITE_LABEL.A, SITE_LABEL.B], out = [];
    starts.forEach((s, i) => { const a = nookApproach(n, enemy + i, s); if (a && !out.some(o => dist2(o[0], o[1], a[0], a[1]) < 2)) out.push(a); });
    return out;
  }
  // The save flow of a Normal / Hard bot with a gun to keep and nobody to beat (pre-plant saves, a long 1-vs-3 clock save): a hiding place that is quiet and off the lines (nookSpot, picked
  // once), travel quietly if a recent report puts an enemy within footstep range; clear the corner ahead on the way.
  // At the nook, crouch and aim at the corner the enemy has to come around (nookWatch). Heard steps within
  // 4 s: stay put, crouched, the crosshair on the corner of the way the sound would take (`save.step`); two or more enemies close: a quiet move to another nook (twice per round);
  // a fight only through hiding() (sure / found). Everything is boxed by the round clock and the 2-reposition cap; nothing here reads an unseen enemy.
  saveSmartGoal(kind) {
    const p = this.p, t = this.sim.time;
    let H = this.sh;
    if (!H) H = this.sh = { st: 'go', repick: false, repos: 0, reposAt: -99, stepAt: -99, hearAt: -99, fighting: false, fought: -99, arrived: false, ap: null, apFor: null, hold: null, counted: false };
    const h = this.heardNear(8, 42);
    if (!this.saveSpot || H.repick) {
      const old = this.saveSpot;
      this.saveSpot = this.hideSpot(null, BLAST_SAFE, H.repick && h ? { x: h.x, z: h.z, not: old } : null) || old;
      this.saveSpotAt = t; H.repick = false; H.arrived = false; H.ap = null;
    }
    const spot = this.saveSpot;
    if (!spot) return null;
    if (!H.counted) { H.counted = true; bump('save.start.' + p.team + '.' + kind); }
    const dSpot = dist2(p.pos.x, p.pos.z, spot[0], spot[1]);
    if (!H.arrived && dSpot < 1.6) { H.arrived = true; bump('save.hide'); }
    if (H.arrived && dSpot > 3.5) H.arrived = false;
    // news while on the way: heard / seen within 12 m of the nook or the straight way to it -> another nook (away from the sound), at most 3 times, 4 s apart
    if (!H.arrived && h && h.age < 3 && t - H.reposAt > 4 && H.repos < 3) {
      const vx = spot[0] - p.pos.x, vz = spot[1] - p.pos.z, L2 = vx * vx + vz * vz || 1, k = Math.max(0, Math.min(1, ((h.x - p.pos.x) * vx + (h.z - p.pos.z) * vz) / L2));
      if (dist2(h.x, h.z, spot[0], spot[1]) < 12 * MK || dist2(p.pos.x + vx * k, p.pos.z + vz * k, h.x, h.z) < 6) { H.repick = true; H.repos++; H.reposAt = t; bump('save.repos.go'); }
    }
    // at the nook: the corner(s) the enemy has to come round
    if (H.arrived && !H.ap) { const n = this.saveNook; H.ap = n && n.x === spot[0] && n.z === spot[1] ? this.nookWatch(n) : []; }
    let watch = H.ap && H.ap.length ? H.ap : (this.lastSeenPos ? [[this.lastSeenPos.x, this.lastSeenPos.z]] : null), st = H.arrived ? 'hide' : 'go';
    if (H.arrived && h && h.age < 4) {
      // steps / shots / a sighting close by: stay down and aim where that way leads into the nook
      st = 'hold';
      if (t - H.stepAt > 6) { H.stepAt = t; bump('save.step'); const P = findPath(h.x, h.z, spot[0], spot[1], heightAt(h.x, h.z)); H.hold = null; if (P) for (let i = P.length - 1; i >= 0; i--) { const q = P[i], d = dist2(q[0], q[1], spot[0], spot[1]); if (d >= 3 && d <= 14 && !wallBlocked([spot[0], heightAt(spot[0], spot[1]) + 1.1 * BK, spot[1]], [q[0], heightAt(q[0], q[1]) + 1.55 * BK, q[1]])) { H.hold = [q[0], q[1]]; break; } } }
      if (H.hold) watch = [H.hold];
      // a group close by: not a place to be found in: a quiet move to another nook (twice)
      if (h.n >= 2 && h.d < 26 && t - H.reposAt > 6 && H.repos < 2) { H.repick = true; H.repos++; H.reposAt = t; bump('save.repos'); }
    }
    this.sh.st = st;
    const quiet = !H.arrived && this.team.enemyInFootstepRange(p.pos);
    const dtS = Math.min(0.2, t - (H.lt === undefined ? t : H.lt)); H.lt = t;
    if (!H.arrived) bump(quiet ? 'save.quiet.s' : 'save.run.s', dtS);   // (seconds of walking to the nook: shift-walk when an enemy could hear it, a run when nobody is near)
    return { goal: spot, mode: 'hold', watch, tol: 1.5, walk: quiet, crouch: H.arrived, look: H.arrived ? undefined : (this.clearLook(kind) || undefined) };
  }
  // a Normal / Hard bot with a save under way (pre / time): is it hiding (true) or taking the fight? Hidden unless it is found (hit in the last 2.5 s, an enemy within 9 m, one looking our way
  // within 26 m) or sure (a single enemy in view within 22 m, our crosshair on it or it is within 12 m: the first shot is ours). Counters save.fight.found / sure, once per episode
  smartHiding() {
    const p = this.p, e = this.enemy, t = this.sim.time, H = this.sh;
    if (!H) return false;
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1, f = dirFromAngles(e.yaw, 0);
    const looks = (f[0] * dx + f[2] * dz) / d > 0.85 && d < 26 * MK;
    const found = t - this.lastDamaged < 2.5 || d < 9 || looks || t - H.fought < 6;
    const ids = new Set(); for (const c of this.team.contacts) if (c.id && t - c.t < 3) ids.add(c.id);
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], [ty, tp] = anglesFromDir(e.pos.x - eye[0], e.pos.y + 1.2 * BK - eye[1], e.pos.z - eye[2]);
    const on = Math.abs(wrapAngle(ty - p.yaw)) < 0.17 && Math.abs(tp - p.pitch) < 0.2;
    const sure = ids.size <= 1 && ((d < 22 && (on || d < 12)) || (this.sa && this.saveFree(d)));
    if (found || sure) {
      if (found) H.fought = t;
      if (!H.fighting) { H.fighting = true; bump('save.fight.' + (found ? 'found' : 'sure')); }
      return false;
    }
    H.fighting = false;
    return true;
  }
  // a Normal / Hard bot is saving with the smart flow (flag on, tac >= 1, a gun-keeping save kind)
  smartSave() { return BOT_TUNING.saveSmart && this.sk.tac >= 1 && this.saving && (this.saveKind === 'pre' || this.saveKind === 'time' || this.saveKind === 'act'); }

  // ---- saveJudge / saveActive / huntSave (Normal / Hard) ----------------------------------------------------------------------------------------------------------------------------------
  // is THIS bot one of the savers when the team gives the round up (TeamBrain.saveCall)? It needs a gun worth keeping that its wallet does not simply replace; the others play on (they have nothing to lose).
  // A T with the C4 (or the nearest one to a loose C4) still tries a plant that looks free (the plant bonus for every T), else the bomb stays with the saver: 1v4 and worse only 6% of the rounds still saw a plant. A T alive at
  // time-out gets no loss money: the gun and the armour must be worth clearly more than that.
  saveMine(b) {
    const p = this.p, sim = this.sim, S = this.team.saveCall();
    if (!S.on || p.planting || p.defusing || !p.inv[1] || gunValue(p.inv[1]) < 2.3) return false;
    const T = p.team === 'T', W = WEAPONS[p.inv[1].id], price = W.price || 0, bonus = sim.lossPay(p.team);
    if (T && !b) {
      // (a loose C4 is fetched only while nobody is known to stand over it and it lies on our side; once saving, only when it is right here)
      const c4 = p.c4 ? null : sim.drops.find(d => d.kind === 'c4');
      let go = false;
      const G = coarse(), calm = (x, z, age, r) => ![...this.team.recentEnemies(age)].some(c => dist2(c.x, c.z, x, z) < r);
      if (p.c4) go = [PLANT_ZONES.A, PLANT_ZONES.B].some(z => { const i = G.at(p.pos.x, p.pos.z, p.pos.y), j = G.at(z.x, z.z, z.y); return i >= 0 && j >= 0 && G.dist(j)[i] < 32 * MK && calm(z.x, z.z, 12, 22 * MK); });   // (a plant that looks free is worth a try)
      else if (c4 && this.nearestTo(c4)) {
        const i = G.at(c4.x, c4.z, c4.y), me = G.at(p.pos.x, p.pos.z, p.pos.y), own = G.dist(G.at(SPAWNS.T[0][0], SPAWNS.T[0][1])), oth = G.dist(G.at(SPAWNS.CT[0][0], SPAWNS.CT[0][1]));
        go = i >= 0 && me >= 0 && own[i] < oth[i] + 8 * MK && G.dist(i)[me] < (this.sa ? 18 * MK : 45 * MK) && calm(c4.x, c4.z, this.sa ? 20 : 12, 30 * MK);
      }
      if (go && sim.phaseEnd - sim.time > 8) return false;
    }
    if (this.sa) return true;
    if (T && !b && price + (p.armor > 40 ? 650 : 0) < bonus + 700) { if (this.svNo !== sim.roundNum) { this.svNo = sim.roundNum; bump('save2.no.bonus'); } return false; }
    if (p.money + (T && !b ? 0 : bonus) >= price + BOT_TUNING.saveRich) { if (this.svNo !== sim.roundNum) { this.svNo = sim.roundNum; bump('save2.no.rich'); } return false; }
    return true;
  }
  saveDrop() {
    this.sa = null; this.clearPick();
    if (this.saveKind === 'act') { this.saving = false; this.saveKind = null; this.sh = null; this.saveSpot = null; }
  }
  // saveActive: the goal of a saver this tick. why = pre / post (bomb down) / time (the clock) / end (the round was just lost). b = the live bomb.
  saveGo(why, b) {
    const p = this.p, sim = this.sim, t = sim.time;
    let A = this.sa;
    if (!A) {
      A = this.sa = { why, next: 0, spot: -1, path: null, i: 0, arr: 0, dwell: 0, seen: [], near: null, w: null, wAt: -9, loot: 0, pickAt: -9, fought: -99 };
      this.saving = true; this.saveKind = 'act'; this.saveSpot = null;
      this.sh = { st: 'go', fighting: false, fought: -99 };
      BOT_STATS.saves = (BOT_STATS.saves || 0) + 1; bump('save2.start.' + p.team + '.' + why);
    }
    this.saTick = t;
    const G = coarse();
    if (t >= A.next) { A.next = t + 0.35 + Math.random() * 0.1; this.saveThink(A, b, G); }
    const gun = this.wantDrop && sim.drops.find(d => d.id === this.wantDrop);
    if (gun) return { goal: [gun.x, gun.z], gy: gun.y, mode: 'move', tol: 0.4, look: this.clearLook('act') || undefined };
    const N = A.near, seen = t - this.lastSeen < 4 || t - this.lastDamaged < 4, quiet = N && N.d < 42 && !seen, look = N && N.age < 3 && N.d < 20 ? [N.x, N.z] : null;
    if (A.spot < 0) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: look ? [look] : null, tol: 50 };
    const at = G.C[A.spot];
    if (!A.arr) {
      A.i = this.wayIdx(G, A.path, A.i);
      if (A.i >= A.path.length - 1 && dist2(at.x, at.z, p.pos.x, p.pos.z) < 1.1) { A.arr = t; A.dwell = t + rnd(3.5, 6); A.w = null; A.seen.push([A.spot, t]); if (A.seen.length > 6) A.seen.shift(); bump('save2.spot'); }
      else {
        let k = A.i, len = 0;   // (legs of ~9 m along the planned way: the near path search is cheap and keeps to the way that was weighed)
        while (k < A.path.length - 1 && len < 9) { len += dist2(G.C[A.path[k]].x, G.C[A.path[k]].z, G.C[A.path[k + 1]].x, G.C[A.path[k + 1]].z); k++; }
        if (!A.leg || k >= A.legK + 3 || k < A.legK || k === A.path.length - 1) { A.legK = k; A.leg = [G.C[A.path[k]].x, G.C[A.path[k]].z]; A.legY = G.C[A.path[k]].y; }
        const last = A.legK === A.path.length - 1;
        // (silent within earshot of a known enemy and on the short moves between corners; a run to get away while nobody is near, or when they have seen us anyway)
        return { goal: A.leg, gy: A.legY, mode: 'move', tol: last ? 0.7 : 1.5, look: look || this.clearLook('act') || undefined, spd: quiet || (A.patrol && !seen && !(b && b.explodeAt - t < 14 && dist2(p.pos.x, p.pos.z, b.x, b.z) < BLAST_SAFE)) ? 0.5 : undefined, sv: true };
      }
    }
    if (!A.w || t - A.wAt > 2.5) { A.w = this.saveWatch(A.spot, N && N.age < 8 ? N : null, b, G); A.wAt = t; }
    return { goal: [at.x, at.z], gy: at.y, mode: 'hold', watch: A.w.length ? A.w : look ? [look] : null, tol: 1.2, crouch: !!(N && N.age < 5 && N.d < 30) };
  }
  // how far along a planned way (cells) the body is: the furthest of the next cells it stands by (the fine path may cut a corner of the coarse one)
  wayIdx(G, way, i) {
    const p = this.p, n = Math.min(way.length - 1, i + 8);
    for (let k = n; k >= i; k--) if (dist2(G.C[way[k]].x, G.C[way[k]].z, p.pos.x, p.pos.z) < 2.6) return Math.min(way.length - 1, k + 1);
    return i;
  }
  // ~3 times a second: what is near, is this corner still good, where to next
  saveThink(A, b, G) {
    const p = this.p, t = this.sim.time, team = this.team, me = G.at(p.pos.x, p.pos.z, p.pos.y);
    if (me < 0) return;
    const D = G.dist(me);
    let near = null, cnt = 0;
    for (const c of team.recentEnemies(10)) {
      const i = G.at(c.x, c.z, c.y), d = i < 0 ? 99 : Math.min(D[i], 99), age = t - c.t;
      if (d < 30 && age < 5) cnt++;
      if (!near || d + age * 2 < near.d + near.age * 2) near = { x: c.x, z: c.z, i, d, age, id: c.id };
    }
    if (near) near.n = cnt;
    A.near = near;
    this.saveLoot(A, b, G, D);
    const fight = this.sh && this.sh.fought > A.fought + 0.1 && t - this.sh.fought > 1.2 && !(this.enemy && this.visible);
    let go = null;
    if (A.spot < 0) go = 'first';
    else if (b && dist2(G.C[A.spot].x, G.C[A.spot].z, b.x, b.z) < BLAST_SAFE) go = 'blast';
    else if (fight) { A.fought = this.sh.fought; go = 'relocate'; }   // (they know this corner now)
    else if (!A.arr) {
      if (near && near.age < 1.5 && t - A.pickAt > 1.5 && A.path.slice(A.i).some(j => G.dist(near.i)[j] < 9)) go = 'reroute';   // (news on the way ahead)
    } else if (near && near.age < 4 && near.d < 30) {
      // somebody close: down and still on the off-angle; slip away before a group, or when hurt, gets here
      if (t - A.pickAt > 4 && near.d > 10 && (near.n >= 2 || p.hp < 45)) go = 'slip';
      else if (A.dwell < t + 2) A.dwell = t + 2;
      if (A.held !== A.spot) { A.held = A.spot; bump('save2.hidden'); }
    } else if (t > A.dwell) go = 'patrol';
    if (!go) return;
    G.rays = 400;
    const N = this.savePick(A, b, G, me, go);
    G.rays = 1e9;
    A.pickAt = t;
    if (!N) { A.dwell = t + 2; if (A.spot < 0) { A.spot = me; A.path = [me]; A.i = 0; A.arr = t; A.w = null; } return; }
    A.spot = N.i; A.path = N.path; A.i = 0; A.leg = null; A.arr = 0; A.patrol = go === 'patrol'; bump('save2.go.' + go);
  }
  // the next corner: quiet (the saveNooks rating), with a second way out, ahead of where the known enemies can be by now, reached on a way that keeps clear of them, off the blast; near the other savers but not on them
  savePick(A, b, G, me, go) {
    const p = this.p, t = this.sim.time, team = this.team, q = G.q[p.team], pen = new Float32Array(G.N), thr = [];
    for (let j = 0; j < G.N; j++) pen[j] = 1 + Math.min(40, q[j]) / 25;   // (open ground and the lines everybody runs along cost more)
    for (const c of team.recentEnemies(20)) { const i = G.at(c.x, c.z, c.y); if (i >= 0) thr.push({ i, age: t - c.t, D: G.dist(i) }); }
    if (b) { const i = G.at(b.x, b.z, b.y); if (i >= 0) thr.push({ i, age: 2, D: G.dist(i), bomb: true }); }   // (Ts are at the bomb, seen or not)
    for (const T of thr) for (let j = 0; j < G.N; j++) {
      const d = T.D[j];
      if (d < 8) pen[j] += 9; else if (d < 15) pen[j] += 3;
      else if (T.age < 8 && d < 45 * MK && dist2(G.C[T.i].x, G.C[T.i].z, G.C[j].x, G.C[j].z) < 35 * MK && G.vis(T.i, j)) pen[j] += 2;
    }
    if (b) { const D = G.dist(G.at(b.x, b.z, b.y)), lim = Math.min(52 * MK, D[me] - 3); for (let j = 0; j < G.N; j++) if (D[j] < lim) pen[j] += 3; }   // (not back past the bomb and the Ts round it)
    const prev = new Int32Array(G.N), L = G.flood(me, pen, prev), real = G.dist(me);
    const sites = !b ? [PLANT_ZONES.A, PLANT_ZONES.B] : [];   // (no plant yet: the sites are where they are going, and the blast comes with it)
    const mates = team.members().filter(x => x !== p && x.brain.sa && x.brain.sa.spot >= 0).map(x => G.C[x.brain.sa.spot]);
    const left = b ? b.explodeAt - t : 99;
    let best = -1, bs = Infinity;
    for (let j = 0; j < G.N; j++) {
      if (!(q[j] < 40) || !(L[j] < Infinity) || (go !== 'first' && real[j] < 4)) continue;
      const c = G.C[j];
      if (b && (dist2(c.x, c.z, b.x, b.z) < BLAST_SAFE + 3 || (left < 20 && dist2(p.pos.x, p.pos.z, b.x, b.z) < BLAST_SAFE && real[j] / (4.6 * MOVE) > left + 4))) continue;
      if (go === 'patrol' && (real[j] > 24 * MK || real[j] < 6 * MK)) continue;
      let s = q[j] * 0.9 + L[j] * 0.3 + Math.random() * 3;
      for (const T of thr) {
        const m = T.D[j] - Math.min(36, 4 * T.age) * MOVE;
        if (m < 20 * MK) s += (20 * MK - Math.max(-5, m)) * 1.2;
        if (T.age < 8 && T.D[j] < 45 * MK && G.vis(T.i, j)) s += 12;
      }
      for (const z of sites) s += Math.max(0, 38 - dist2(z.x, z.z, c.x, c.z)) * 0.45;
      for (const m of mates) { const d = dist2(m.x, m.z, c.x, c.z); s += d < 4 ? 14 : d < 7 ? 5 : d < 20 ? -4 : Math.min(8, (d - 20) * 0.25); }
      for (const [k, at] of A.seen) if (t - at < 45 && G.dist(k)[j] < 5) s += 9;
      if (s < bs && G.exits(j) < 2) s += 7;
      if (s < bs) { bs = s; best = j; }
    }
    return best < 0 ? null : { i: best, path: G.way(prev, best) };
  }
  // where somebody coming for this corner shows up first: from the nearest known enemy, else from the bomb / both sites / their spawn
  saveWatch(spot, near, b, G) {
    G.rays = 1e9;
    const D = G.dist(spot), en = this.p.team === 'T' ? 'CT' : 'T', out = [];
    const from = near && near.i >= 0 ? [near.i] : (b ? [[b.x, b.z]] : [SITE_LABEL.A, SITE_LABEL.B, SPAWNS[en][0]]).map(s => G.at(s[0], s[1]));
    for (const i0 of from) {
      let i = i0;
      for (let k = 0; i >= 0 && k < 120; k++) {
        if (D[i] <= 16 * MK && (D[i] < 3 || G.vis(spot, i))) break;
        let nx = -1; for (const [j] of G.C[i].links) if (D[j] < D[nx < 0 ? i : nx]) nx = j;
        i = nx;
      }
      if (i >= 0 && D[i] >= 2 && !out.some(o => dist2(o[0], o[1], G.C[i].x, G.C[i].z) < 2)) out.push([G.C[i].x, G.C[i].z]);
    }
    return out;
  }
  // a clearly better gun on the floor that the team knows of (in view, or a mate died on it), close, quiet, out of the enemies' sight and with time to get clear of the bomb
  saveLoot(A, b, G, D) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const calm = (x, z, r) => ![...team.recentEnemies(9)].some(c => dist2(c.x, c.z, x, z) < r);
    if (this.wantDrop) {
      const d = sim.drops.find(x => x.id === this.wantDrop);
      if (d && t < this.pickUntil && this.dropWorth(d) && calm(d.x, d.z, 10) && !(this.enemy && this.visible)) return;
      if (!d && A.loot) bump('save2.loot');
      if (d) this.badDrops.add(d.id);
      A.loot = 0; this.clearPick(); A.spot = -1;
      return;
    }
    if (t < (A.lootAt || 0) || !calm(p.pos.x, p.pos.z, 22)) return;
    A.lootAt = t + 0.8;
    let best = null, bs = 0;
    for (const d of sim.drops) {
      if (d.kind !== 'gun' || d.forId || this.badDrops.has(d.id) || WEAPONS[d.w].slot !== 1) continue;
      const gain = this.lootVal(d.ws) - this.lootVal(p.inv[1]), o = team.claims.get(d.id);
      if (gain < 0.8 || (o && o !== p.id && sim.players.get(o)?.alive)) continue;
      const i = G.at(d.x, d.z, d.y), len = i < 0 ? 99 : D[i];
      if (len > 22 * MK || !calm(d.x, d.z, 20) || (b && (b.explodeAt - t < 6 + (len + Math.max(0, BLAST_SAFE + 4 - dist2(d.x, d.z, b.x, b.z))) / (4.2 * MOVE) || dist2(d.x, d.z, b.x, b.z) < 14))) continue;
      const s = gain * 10 - len * 0.4;
      if (s <= bs || !(team.deaths.some(x => dist2(x.x, x.z, d.x, d.z) < 3) || sim.los([p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], [d.x, d.y + 0.3, d.z]))) continue;
      bs = s; best = d; A.lootLen = len;
    }
    if (!best) return;
    this.wantDrop = best.id; team.claims.set(best.id, p.id); this.pickUntil = t + A.lootLen / 3.5 + 4; A.loot = 1; bump('save2.lootTry');
  }
  // a free kill while saving: one enemy known, healthy, not looking our way, in range of the gun (smartHiding asks when it is in view)
  saveFree(d) {
    const p = this.p, e = this.enemy, W = WEAPONS[this.sim.curWeaponId(p)];
    if (p.hp < 50 || d > 30 || !W || p.reloadEnd || (W.type !== 'rifle' && W.type !== 'sniper' && d > 15)) return false;
    if ([...this.team.recentEnemies(8)].some(c => c.id !== e.id && dist2(c.x, c.z, e.pos.x, e.pos.z) < 25)) return false;
    if (this.sa && this.sa.free !== e.id) { this.sa.free = e.id; bump('save2.free'); }
    return true;
  }
  // the 5 s after a lost round: a survivor with a gun still gets out of the way of whoever is known to be near
  savePost() {
    const p = this.p, sim = this.sim;
    if (sim.phase !== 'post' || this.sk.tac < 1 || this.team.roundWon() || gunValue(p.inv[1]) < 2.3 || sim.lastRoundOfHalf()) return null;
    if (this.sa) return this.saveGo('end', null);
    if (![...this.team.recentEnemies(7)].some(c => dist2(c.x, c.z, p.pos.x, p.pos.z) < 32)) return null;
    return this.saveGo('end', null);
  }
  // huntSave: the goal of a hunter. The leader walks the planned way with the crosshair on the next corner, the second stays 4-7 m behind him and covers where he does not look; slow and silent near the place.
  huntGoal() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (sim.phase === 'post') return this.huntPost();
    if (sim.phase !== 'live' || this.saving) return null;
    const H = team.huntEval(), P = H && H.pairs.find(x => x.ids.includes(p.id));
    if (!P || !P.path || this.trade || p.planting || p.defusing) return null;
    const G = coarse(), L = sim.players.get(P.ids[0]), S = sim.players.get(P.ids[1]);
    const hot = [...team.recentEnemies(5)].some(c => dist2(c.x, c.z, p.pos.x, p.pos.z) < 22);
    if (p === L) {
      P.i = this.wayIdx(G, P.path, P.i);
      let k = P.i, len = 0;
      while (k < P.path.length - 1 && len < 8) { len += dist2(G.C[P.path[k]].x, G.C[P.path[k]].z, G.C[P.path[k + 1]].x, G.C[P.path[k + 1]].z); k++; }
      const c = G.C[P.path[k]], end = G.C[P.tgt], look = this.clearLook('hunt') || [c.x, c.z];
      if (dist2(S.pos.x, S.pos.z, p.pos.x, p.pos.z) > 12 && t - P.t0 < 30) { if (!P.wait) P.wait = t; if (t - P.wait < 5) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [look], tol: 50 }; } else P.wait = 0;
      const slow = hot || G.dist(P.tgt)[P.path[P.i]] < 14;
      return { goal: [c.x, c.z], gy: c.y, mode: 'move', tol: 1.2, look: dist2(end.x, end.z, p.pos.x, p.pos.z) < 12 && k === P.path.length - 1 ? [end.x, end.z] : look, spd: slow ? 0.55 : undefined, sv: true };
    }
    const dl = dist2(L.pos.x, L.pos.z, p.pos.x, p.pos.z), f = dirFromAngles(L.yaw, 0);
    const look = [L.pos.x + f[0] * 9, L.pos.z + f[2] * 9];
    if (dl < 6 && Math.abs(L.pos.y - p.pos.y) < 1.5) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [look], tol: 50 };
    return { goal: [L.pos.x, L.pos.z], gy: L.pos.y, mode: 'move', tol: 4, look: dl < 14 ? look : undefined, spd: hot && dl < 9 ? 0.6 : undefined, sv: true };
  }
  // the 5 s after a won round: a loser seen or heard close by in the last seconds is still chased for his gun (two at most, healthy, never with the AWP)
  huntPost() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!team.roundWon() || p.hp < 50 || !p.inv[1] || sniperOf(p) || sim.lastRoundOfHalf() || sim.matchPoint(p.team)) return null;
    let best = null, bd = Math.min(24, (sim.phaseEnd - t) * 5 * MOVE + 12);
    for (const c of team.recentEnemies(5)) {
      const w = team.sg.get(c.id), d = dist2(c.x, c.z, p.pos.x, p.pos.z);
      if ((w && WEAPONS[w].slot !== 1) || d >= bd) continue;
      if (team.members().filter(q => q !== p && q.brain.ht === c.id && dist2(q.pos.x, q.pos.z, c.x, c.z) < d).length >= 2) continue;
      bd = d; best = c;
    }
    if (!best) { this.ht = null; return null; }
    if (this.ht !== best.id) { this.ht = best.id; bump('hunt.post'); }
    return { goal: [best.x, best.z], gy: best.y, mode: 'move', tol: 1.5, look: [best.x, best.z] };
  }

  // a teammate is shooting nearby: cover the angle they are firing at / move up to support them (committed for a few seconds)
  allyGoal() {
    const A = this.ally, p = this.p, sim = this.sim, t = sim.time;
    if (!A || t < A.start) return null;
    if (sim.bomb && !sim.bomb.done) { this.ally = null; return null; }
    const sh = sim.players.get(A.id);
    if (t > A.until || p.hp <= 35 || p.planting || p.defusing || p.c4 || this.urgent() || (A.kind === 'join' && (!sh || !sh.alive))
      || (A.kind === 'join' && !A.human && this.team.members(false).length < this.team.aliveEnemies() - 1)) { this.ally = null; return null; }   // over, or outnumbered: hold / fall back instead
    return { goal: A.pt, mode: 'hold', watch: [A.look], look: A.look, tol: A.kind === 'join' ? 3 : 1.2 };
  }

  // the c4 is about to go off with us in the blast radius: stop fighting and run (a T near its own bomb, or a CT that decided to save)
  fleeBlast() {
    const b = this.sim.bomb;
    if (!b || b.done || !BOT_TUNING.ecoSave) return false;
    const p = this.p, dB = dist2(p.pos.x, p.pos.z, b.x, b.z);
    if (p.team === 'T' && BOT_TUNING.retreatFight) {
      // only once staying any longer would kill us (sticky for this bomb: no turning back into the fight)
      const BS = this.blastState();
      if (!BS || BS.dB >= BS.rs) return false;
      return this.blastRun === b;   // (latched by blastState once the slack is gone)
    }
    if (dB > BLAST_SAFE || p.defusing || p.planting || b.defuser === p.id) return false;
    if (p.team === 'CT' && !this.saving) return false;
    return b.explodeAt - this.sim.time < Math.max(0, BLAST_SAFE + 2 - dB) / (5 * MOVE) + 2.5;
  }
  // C4 retreat state for this tick (a T with its bomb planted). rs: the radius to clear for our HP / armour (sim:
  // 500·e^(−d²/(2·14.5²)), ×0.6 with armour; 6 HP and 2 m of margin); need: seconds of running to get out of it (along the
  // escape path once there is one, else the straight line with a detour factor, at the speed of the gun in hand);
  // slack: what is left of the fuse after that and the tier's margin. go: the retreat is on - from RETREAT_T before the
  // blast a T outside the radius stays out and one inside leaves its spot once the slack is down to the tier's rhold
  // (sooner when the way out is long or it is hurt); a defuse that would finish in time is contested instead while the
  // slack allows (with hysteresis, so the bot doesn't flip between the bomb and the way out).
  blastState() {
    const sim = this.sim, t = sim.time, p = this.p, b = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    if (this.bsAt === t) return this.bs;
    this.bsAt = t; this.bs = null;
    if (!b || p.team !== 'T' || !BOT_TUNING.ecoSave || !BOT_TUNING.retreatFight) return null;
    // (the round can be over - last CT dead - with the C4 still ticking: it still kills, unless the next round starts first)
    if (sim.phase !== 'live' && b.explodeAt >= sim.phaseEnd) return null;
    // (in a fight it plans for the hit it may still take: 20 HP more than the usual 6 HP margin)
    const hot = (this.enemy && this.visible) || t - this.lastSeen < 2.5 || t - this.lastDamaged < 2.5;
    const hp = Math.max(1, p.hp - (hot ? 26 : 6)), k = p.armor > 0 ? 0.6 : 1;
    const rs = Math.min(52, 14.5 * Math.sqrt(2 * Math.log(Math.max(1.01, 500 * k / hp))) + 2);
    const dB = dist2(p.pos.x, p.pos.z, b.x, b.z), left = b.explodeAt - t;
    let need = 0;
    if (dB < rs) { const W = WEAPONS[sim.curWeaponId(p)]; need = this.escLen(b, rs, dB) / (Math.min(6.1 * MOVE, (W && W.speed) || 5 * MOVE) * 0.85) + 0.4; }
    const slack = left - need - this.sk.rmargin;
    const heard = this.team.defuseHeard;
    const start = this.sk.tac < 1 ? b.defuseStart : heard?.bomb === b ? heard.at : t;
    const defIn = this.knowsDefuse(b) && start + (this.sk.tac < 1 ? b.defuseEnd - start : sim.cfg.defuseKitTime) < b.explodeAt;
    const dk = defIn ? start : null;
    // (once given up for this defuse - or once running for good - it stays given up: no back and forth)
    if (!defIn || this.blastRun === b || this.defOff === dk) this.defCont = false;
    else { const c = slack > (this.defCont ? 0.5 : 1.5); if (this.defCont && !c) this.defOff = dk; this.defCont = c; }
    // latches for this bomb: the retreat once begun (running out lowers `need`, which must not send it back to its spot) and
    // the run once the slack is gone on the real way out (fleeBlast: no more fighting; not on the rough straight-line guess)
    if (dB < rs && slack < 0 && this.blastRun !== b && this.esc && this.esc.b === b && this.esc.path && !this.esc.off) { this.blastRun = b; stat('ret_run'); }
    const go = !this.defCont && (this.retreatOn === b || this.blastRun === b || slack < 2.5 || (left < RETREAT_T && (dB >= rs || slack < this.sk.rhold)));
    if (go) this.retreatOn = b;
    return (this.bs = { b, rs, dB, left, need, slack, go, retreat: go && dB < rs });
  }
  // metres of running left to get out of radius rs: along the escape path (a string-pulled polyline: from the nearest
  // point on it within 3 m to where it crosses the radius), else the straight distance with a detour factor
  escLen(b, rs, dB) {
    const p = this.p, E = this.esc, P = E && E.b === b ? E.path : null;
    if (P && P.length > 1) {
      let bi = -1, bd = 3, bx = 0, bz = 0;
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], c = P[i + 1], vx = c[0] - a[0], vz = c[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const k = Math.max(0, Math.min(1, ((p.pos.x - a[0]) * vx + (p.pos.z - a[1]) * vz) / L2)), x = a[0] + vx * k, z = a[1] + vz * k;
        const d = dist2(x, z, p.pos.x, p.pos.z);
        if (d < bd) { bd = d; bi = i; bx = x; bz = z; }
      }
      E.off = bi < 0;
      if (bi >= 0) {
        const X = polyOut(P, bi, bx, bz, b, rs);
        return bd + X.len;
      }
    }
    const line = (rs - dB) * 1.4 + 1;
    return b.explodeAt - this.sim.time < RETREAT_T + 6 ? Math.max(line, this.wayOut(b, rs) + 4) : line;
  }
  // metres to the nearest floor outside the radius, on the coarse grid: known while still on the post-plant spot, before there is an escape path. The straight-line guess is far too short where
  // the way out runs round a wall or past the bomb (Inferno's Pit): the bot would leave seconds too late. (Kept per cell and radius; no path search: those cost up to half a second without a JIT)
  wayOut(b, rs) {
    const p = this.p, G = coarse(), i = G.at(p.pos.x, p.pos.z, p.pos.y), W = this.wayO, R = Math.ceil(rs);
    if (i < 0) return 0;
    if (W && W.b === b && W.i === i && W.R === R) return W.len;
    const D = G.dist(i);
    let len = Infinity;
    for (let j = 0; j < G.N; j++) if (D[j] < len && dist2(G.C[j].x, G.C[j].z, b.x, b.z) >= R) len = D[j];
    if (!(len < Infinity)) len = 0;
    this.wayO = { b, i, R, len };
    return len;
  }
  // the spot to run to: hideSpot's exit, unless the way there leaves the radius more than 8 m later than the shortest way
  // out does (an exit across the site, a nook behind the bomb): then the nearest floor outside the radius
  escSpot(b, rs) {
    const p = this.p, S = this.hideSpot(b, rs), c = this.startCell(), P = S ? findPath(c[0], c[1], S[0], S[1]) : null;
    const X = P && polyOut([[c[0], c[1]], ...P], 0, c[0], c[1], b, rs + 3), len = X && X.pt ? X.len : Infinity;
    const G = coarse(), i = G.at(p.pos.x, p.pos.z, p.pos.y), D = i >= 0 ? G.dist(i) : null;
    let n = -1;
    if (D) for (let j = 0; j < G.N; j++) if (D[j] < (n < 0 ? len - 8 : D[n]) && dist2(G.C[j].x, G.C[j].z, b.x, b.z) >= rs + 3) n = j;
    return n < 0 ? S : [G.C[n].x, G.C[n].z];
  }
  // the way out: a T exit (TACTICS.ppExits, else a save spot) beyond the radius out of the enemies' sight (hideSpot) gives
  // the direction, the A* path to it (re-planned at most once a second when we are off it) the route. The bot falls back
  // to where that path leaves the radius (the edge) or a few metres further on where the bomb is in view, and holds
  // there, still in the fight (a defuse can be shot / contested from there).
  escPlan(b, rs) {
    const t = this.sim.time;
    if (!this.saving || this.saveKind !== 'post') { this.saving = true; this.saveKind = 'post'; this.saveSpot = null; BOT_STATS.saves = (BOT_STATS.saves || 0) + 1; stat('ret_start'); }
    if (this.saveSpot && dist2(this.saveSpot[0], this.saveSpot[1], b.x, b.z) < rs + 2 && t > this.saveSpotAt + 1) { this.saveSpot = null; this.saveSpotAt = t; }   // (hurt: the radius outgrew it)
    if (this.saveSpot && this.esc && this.esc.b === b && this.esc.off && t > this.esc.at + 1) this.saveSpot = null;   // (off the planned way: from here another way out may be the short one)
    if (!this.saveSpot) this.saveSpot = this.escSpot(b, rs);
    const S = this.saveSpot;
    let E = this.esc;
    if (!S) return null;
    if (!E || E.b !== b || E.spot !== S || (E.off && t > E.at + 1)) {
      const c = this.startCell(), P = findPath(c[0], c[1], S[0], S[1]);
      if (P) P.unshift([c[0], c[1]]);
      E = this.esc = { b, spot: S, path: P, at: t, off: false };
    }
    if (!E.path || E.path.length < 2) return S;
    if (E.rs !== rs) {   // (cached per radius: it grows when we are hit)
      E.rs = rs; E.edge = null;
      const bp = [b.x, b.y + 1, b.z];
      for (let m = 1; m <= 7; m += 2) {
        const X = polyOut(E.path, 0, E.path[0][0], E.path[0][1], b, rs + m);
        if (!X.pt) break;
        if (!E.edge) E.edge = X.pt;
        if (this.sim.los([X.pt[0], heightAt(X.pt[0], X.pt[1]) + 1.6 * BK, X.pt[1]], bp)) { E.edge = X.pt; break; }
      }
    }
    return E.edge || S;
  }
  // the T side of saveGoal with a bomb down: hold outside the radius, head out of it (crosshair on a known threat: it
  // backs out facing it), or nothing (post-plant play / contesting a defuse)
  retreatGoal(b) {
    const BS = this.blastState(), p = this.p, t = this.sim.time;
    if (!BS || !BS.go) return null;
    let look = null;
    if (this.lastSeenPos && t - this.lastSeen < 4) look = [this.lastSeenPos.x, this.lastSeenPos.z];
    else for (const c of this.team.contacts) if (c.id && t - c.t < 4 && dist2(c.x, c.z, p.pos.x, p.pos.z) < 30 * MK) look = [c.x, c.z];
    if (BS.dB >= BS.rs) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [look || [b.x, b.z]], tol: 50 };   // (out: hold, eyes on the site)
    const S = this.escPlan(b, BS.rs);
    if (!S) return null;
    // out at a run (no hurt walking), the crosshair on the threat / the bomb: backing out facing it
    const cl = !look && BOT_TUNING.saveSmart && this.sk.tac >= 1 ? this.clearLook('post') : null;   // (saveSmart: no known threat -> the corner within 9 m ahead is cleared first, else the bomb side as before)
    return { goal: S, mode: 'hold', watch: [look || [b.x, b.z]], look: look || cl || [b.x, b.z], tol: 1, run: true };
  }
  // fighting while backing out of the blast (combat): time in hand and a duel worth it -> stand and shoot (combat's own
  // movement); otherwise move out towards the save spot with the crosshair still on the target, stopping for a short
  // burst now and then while a little time is left (rifles can't hit on the move; pistols / SMGs / shotguns shoot on it)
  retreatFight(BS, W, dist, onTarget) {
    const p = this.p, t = this.sim.time, sk = this.sk;
    if (BS.slack > sk.rstand && (dist < 22 || p.hp >= 50)) { if (!this.rtStand) stat('ret_stand'); this.rtStand = true; return; }
    this.rtStand = false;
    const S = this.escPlan(BS.b, BS.rs);
    if (!S) return;
    const runGun = W.type === 'pistol' || W.type === 'smg' || W.type === 'shotgun';
    if (!runGun && onTarget && BS.slack > 0.6 && t >= this.rtNext) { this.rtStop = t + rnd(0.3, 0.45); this.rtNext = t + rnd(0.9, 1.4); stat('ret_tap'); }
    if (t < this.rtStop && BS.slack > 0.3) return;
    this.navigate(S, W); this.movedAt = t;
  }
  // a lost retake with a gun worth keeping: don't feed (the next round's economy needs it). Sticky once decided.
  hopelessRetake(b, left) {
    const p = this.p, team = this.team, sim = this.sim;
    if (left > 28 || gunValue(p.inv[1]) < 2.3 || p.defusing || otOn(sim)) return false;   // (overtime: a lost retake is still fought out)
    if (sim.lastRoundOfHalf() || sim.matchPoint('T') || sim.matchPoint('CT')) return false;   // nothing to save for
    const mates = team.members(false), n = mates.length;
    let m = team.aliveEnemies();
    if (mates.some(q => !q.brain)) return false;   // never abandon a human teammate
    // (round3_fix, hopelessHp: the enemies count by health - a 8 hp T is a fraction of a threat: a 73 hp CT stood in "save" for 28 s against 8 hp + 100 hp and the bomb blew up with it alive)
    if (BOT_TUNING.hopelessHp && this.sk.tac >= 1) { m = 0; for (const q of sim.players.values()) if (q.alive && q.team !== p.team) m += Math.min(1, Math.max(0.15, q.hp / 100)); m = Math.round(m + 0.25); }
    const avg = mates.reduce((s, q) => s + q.money, 0) / Math.max(1, n);
    const poor = avg < 3500;
    // Ts must actually be guarding the bomb (one within 25 m), otherwise a defuse is still on
    let guard = false;
    for (const q of this.sim.players.values()) if (q.alive && q.team !== p.team && dist2(q.pos.x, q.pos.z, b.x, b.z) < 25 * MK) { guard = true; break; }
    const hopeless = guard && ((n === 1 && m >= 3) || (n === 2 && m >= 4) || (poor && n === 1 && m >= 2));   // re-checked every call: trades or dead Ts clear it
    if (hopeless && !this.savingHop) { this.savingHop = true; BOT_STATS.saveHopeless = (BOT_STATS.saveHopeless || 0) + 1; }
    if (!hopeless) this.savingHop = false;
    return hopeless;
  }
  // run 4 (tradeDisc): a T whose teammate is being shot close by swings to just behind him, pre-aiming the shooter (the CT version lives in objectiveCT)
  swingGoalT() {
    const S = this.swing;
    if (!S) return null;
    const p = this.p, sim = this.sim, t = sim.time, k = sim.players.get(S.id);
    if (t > S.until || !k || !k.alive || p.hp <= 40 || sim.bomb || p.c4 || this.urgent()) { this.swing = null; return null; }
    if (S.hold) return { goal: t < S.pop ? S.hold : S.pt, mode: 'hold', watch: [S.look], look: S.look, tol: 0.7 };   // (flashPush)
    return { goal: S.pt, mode: 'hold', watch: [S.look], look: S.look, tol: S.blind ? 0.8 : 3.5 };
  }
  // run 4 (tradeDisc): a bot about to peek has a ready partner: the nearest teammate within 16 m (not fighting, not already covering) holds where he is and pre-aims
  // the same angle for secs; strict: without a partner there is no peek (returns false)
  peekPartner(watch, secs, strict) {
    if (!BOT_TUNING.tradeDisc || this.sk.tac < 1) return true;
    const p = this.p, team = this.team, t = this.sim.time;
    let best = null, bd = 16 * MK;
    for (const q of team.members()) {
      if (q === p) continue;
      const b = q.brain, r = team.roles.get(q.id);
      if (!b || q.hp <= 40 || q.planting || q.defusing || (BOT_TUNING.peekNoC4 && q.c4) || (b.swing && t < b.swing.until) || (b.enemy && b.visible) || (r && (r.flank || (r.block && !r.block.done) || r.roam || r.rush))) continue;
      const d = dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z);
      if (d < bd) { bd = d; best = q; }
    }
    if (!best) { if (strict) bump('trade.peekDeny'); return !strict; }
    best.brain.swing = { pt: [best.pos.x, best.pos.z], look: watch, until: t + secs, id: p.id, human: false };
    best.brain.swingAt = t;
    bump('trade.pairPeek');
    return true;
  }
  // a teammate just died close by: swing to where they fell, pre-aiming the killer
  tradeGoal() {
    const p = this.p, sim = this.sim, t = sim.time, T = this.trade;
    if (!T) return null;
    const killer = sim.players.get(T.id);
    if (t > T.until || !killer || !killer.alive || p.hp <= 35 || p.planting || p.defusing || this.urgent()) { this.trade = null; return null; }
    if (p.team === 'CT') {
      // (round3_fix, retakeNoTrade: with the bomb down a CT does not stand 4-6 s at a dead mate's spot - the retake clock is the only thing that matters)
      if (BOT_TUNING.retakeNoTrade && this.sk.tac >= 1 && sim.bomb && !sim.bomb.done) { this.trade = null; bump('retake.tradeSkip'); return null; }
      // anchors and CTs far away keep their spot and just watch the killer's side
      const role = this.team.roles.get(p.id);
      if (!sim.bomb && this.sk.tac >= 1 && dist2(p.pos.x, p.pos.z, T.at[0], T.at[1]) > BOT_TUNING.ctTradeR * MK) return null;
      const close = coopOn(this.sk, 'trade') && dist2(p.pos.x, p.pos.z, T.at[0], T.at[1]) < 14 * MK && [...this.team.recentEnemies(4)].length <= 2;   // (coop: an anchor trades a mate next to him)
      if ((role && role.anchor && !close && !this.sim.bomb) || dist2(p.pos.x, p.pos.z, T.at[0], T.at[1]) > (BOT_TUNING.tradeFast && this.sk.tac >= 1 ? 22 * MK : 16 * MK)) return null;
    }
    if (p.c4 && dist2(p.pos.x, p.pos.z, T.at[0], T.at[1]) > 12 * MK) return null;
    if (p.team === 'T' && sim.bomb && !sim.bomb.done) {
      // post-plant: the time is ours, keep the crossfire; with a player up and time left a teammate further out is traded
      // too (a pick), as long as someone else stays near the bomb
      const b = sim.bomb, n = this.team.members(false), guard = this.bombGuard(b);
      const adv = BOT_TUNING.ppPicks && this.tacRoll && n.length >= this.team.aliveEnemies() + 1 && b.explodeAt - t > RETREAT_T + 8 && !this.knowsDefuse(b) && guard;
      const d = dist2(p.pos.x, p.pos.z, T.at[0], T.at[1]);
      { const sw = T.st ? null : this.ppSwingGoal(b); if (sw) { this.trade = null; return sw; } }
      if (BOT_TUNING.ppClock && this.sk.tac >= 1) return this.ppTradeStep(b, T, killer, d);
      if (T.pk && !guard) { this.trade = null; return null; }   // (a long trade keeps needing a teammate on the bomb)
      if (d > (adv ? 18 * MK : 8 * MK)) return null;
      if (d > 8 * MK && !T.pk) { T.pk = true; stat('ppk_trade'); }
    }
    if (!T.counted) { T.counted = true; BOT_STATS.trades = (BOT_STATS.trades || 0) + 1; }
    return { goal: T.at, gy: T.y, mode: 'hold', watch: [T.look], look: T.look, tol: 2.5 };
  }

  // ppClock: a mate fell in the post-plant. The clock works for the Ts, so nobody walks to the body (the killer waits for exactly that, one by one): the nearest free mate takes one step
  // (<= 3.5 m) to where the killer's place is in view, pre-aimed, for a moment, and goes back; everybody else keeps the spot and turns to the killer (mateDied's alert).
  ppTradeStep(b, T, killer, d) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (T.st === undefined) {
      T.st = null;
      const K = [T.look[0], heightAt(T.look[0], T.look[1]) + 1.5 * BK, T.look[1]], eye = [p.pos.x, p.pos.y + 1.62 * BK, p.pos.z], n = team.members().length;
      if (d <= 14 * MK && n >= 2 && p.hp > 50 && dist2(T.look[0], T.look[1], p.pos.x, p.pos.z) < 30 * MK && !this.knowsDefuse(b) && wallBlocked(eye, K)
        && !team.members().some(q => q !== p && dist2(q.pos.x, q.pos.z, T.at[0], T.at[1]) < d)) {
        let best = null, bd = 3.6;
        for (let r = 1; r <= 3.5; r += 0.8) for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6, x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
          if (r >= bd || dist2(x, z, T.at[0], T.at[1]) < 1.5 || !walkable(x, z) || Math.abs(heightAt(x, z) - p.pos.y) > 0.5 || !lineWalkable(p.pos.x, p.pos.z, x, z) || wallBlocked([x, heightAt(x, z) + 1.62 * BK, z], K)) continue;
          bd = r; best = [x, z];
        }
        if (best) { T.st = best; T.stUntil = t + bd / 4 + 1.2; bump('pp2.tradeStep'); } else bump('pp2.tradeNoStep');
      } else bump('pp2.tradeHold');
    }
    if (!T.st || t > T.stUntil) { this.trade = null; return null; }
    return { goal: T.st, mode: 'hold', watch: [T.look], look: T.look, tol: 0.5 };
  }

  // Better gun on the floor: go and take it, as long as it's a short detour and nobody is shooting at us.
  dropWorth(d) {
    const W = WEAPONS[d.w];
    if (!W || !d.ws || (W.slot !== 1 && W.slot !== 2)) return false;
    const gain = this.lootGain(d);
    return gain > (W.slot === 1 ? 0.3 : 0.06);
  }
  clearPick() {
    if (this.wantDrop && this.team.claims.get(this.wantDrop) === this.p.id) this.team.claims.delete(this.wantDrop);
    this.wantDrop = 0;
  }
  pickupGoal() {
    if (BOT_TUNING.lootNeed && this.sk.tac >= 1) return this.lootGoal();
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const roamer = p.team === 'CT' && !!team.roles.get(p.id)?.roam;
    if (p.planting || p.defusing || this.utilGoal) return null;
    if (this.wantDrop) {
      const d = sim.drops.find(x => x.id === this.wantDrop);
      const distance = d && dist2(p.pos.x, p.pos.z, d.x, d.z);
      if (d && (!roamer || d.forId === p.id || distance <= 5) && t < this.pickUntil && this.dropWorth(d) &&
          !(this.enemy && t - this.lastSeen < 1.5) && !(distance > 2.5 && this.urgent())) return this.lootStep(d);
      if (d && t >= this.pickUntil) this.badDrops.add(d.id);
      if (!d) { BOT_STATS.pick = (BOT_STATS.pick || 0) + 1; }
      this.clearPick();
    }
    if (t < this.nextPickEval || !sim.drops.length) return null;
    this.nextPickEval = t + 0.5 + Math.random() * 0.3;
    // how far off our way we'll go: far when it's calm, a couple of metres when enemies are about
    const danger = t - this.lastSeen < 4 || (this.alert && t < this.alertUntil) || team.heat(p.pos.x, p.pos.z, 22, 6) > 0.5;
    const calm = t - sim.liveStart < sim.cfg.buyTime || (this.holding && team.heat(p.pos.x, p.pos.z, 35, 10) < 0.2);
    let maxDetour = danger ? 2.5 : calm ? 14 * MK : 8 * MK;
    if (this.urgent()) maxDetour = Math.min(maxDetour, 2.5);
    const goal = this.pathGoal;
    const dGoal = goal ? dist2(p.pos.x, p.pos.z, goal[0], goal[1]) : 0;
    // on an eco / pistol / force round the guns the enemies drop are the prize: worth a real detour once their owner is
    // down and nobody is shooting at us
    const poor = team.roundKind() !== 'full' && t - this.lastSeen > 1.5 && !this.urgent();
    let best = null, bs = -Infinity;
    for (const d of sim.drops) {
      if (d.kind !== 'gun' || this.badDrops.has(d.id) || Math.abs(d.y - p.pos.y) > 3 * MK || (d.forId && d.forId !== p.id)) continue;   // (a teammate's gift is not ours)
      const owner = team.claims.get(d.id);
      if (owner && owner !== p.id && sim.players.get(owner)?.alive) continue;
      if (!this.dropWorth(d)) continue;
      const d1 = dist2(p.pos.x, p.pos.z, d.x, d.z);
      const detour = goal ? d1 + dist2(d.x, d.z, goal[0], goal[1]) - dGoal : d1;
      const from = sim.players.get(d.noPick), loot = poor && !!from && from.team !== p.team && !from.alive;
      if (roamer && d.forId !== p.id && (d1 > 5 || detour > 4)) continue;
      if (detour > (loot ? Math.max(maxDetour, danger ? 7 : 18 * MK) : maxDetour) || d1 > 30 * MK) continue;
      if (roamer && team.heat(d.x, d.z, 10, 4) > 0.5) continue;
      const score = (gunValue(d.ws) - gunValue(p.inv[WEAPONS[d.w].slot])) * 10 - detour + (loot ? 12 : 0);
      if (score > bs) { bs = score; best = d; }
    }
    if (!best) return null;
    this.wantDrop = best.id; team.claims.set(best.id, p.id);
    this.pickUntil = t + dist2(p.pos.x, p.pos.z, best.x, best.z) / 3 + 3;
    return this.lootStep(best);
  }
  // ---- loot (lootNeed / lootSafe / lootRetake / lootPost) and the pair peek (gunTrade)
  // what a gun is worth to this bot: gunValue, but (shop, Normal and up): an AK with two magazines (one head shot through a helmet) is worth swapping an M4 for; a sniper rifle on the floor is left to the
  // team's sniper while he is close and without one, else anybody but an AK holder takes it, up to 3 of them on a CT team and 2 on a T team; the sniper keeps his Scout
  lootVal(ws) {
    const v = gunValue(ws), p = this.p, team = this.team;
    if (!ws || !BOT_TUNING.lootNeed || this.sk.tac < 1 || !team) return v;
    const shop = BOT_TUNING.shop && BOT_TUNING.sniper && adv(this.sk), held = ws === p.inv[1];
    if (ws.id === 'ak47') return shop && v > 4 && (held || ws.mag + ws.reserve >= 60) ? v + 0.5 : v;
    if (ws.id !== 'awp' && !(shop && ws.id === 'ssg08')) return v;
    if (!shop) return !held && team.members(false).filter(q => q !== p && q.inv[1] && q.inv[1].id === 'awp').length >= 2 ? Math.min(v, 3.4) : v;
    const awp = ws.id === 'awp';
    if (team.sniperId === p.id) return awp ? (v > 4 ? 5.6 : v) : held && v > 3 && team.roundKind() === 'full' ? 4.75 : v;
    if (held) return v;
    const s = this.sim.players.get(team.sniperId), g = s && s.inv[1] && s.inv[1].id;
    if (s && s.alive && s.team === p.team && (awp ? g !== 'awp' : !g) && dist2(s.pos.x, s.pos.z, p.pos.x, p.pos.z) < 14 * MK) return 0.2;
    return team.members(false).filter(q => q !== p && sniperOf(q)).length >= (p.team === 'CT' ? 3 : 2) ? 0.2 : v;
  }
  lootGain(d) { return this.lootVal(d.ws) - this.lootVal(this.p.inv[WEAPONS[d.w].slot]); }
  // the freshest enemy the team knows of (seen / shot / hit in the last 6 s, or a T memory mark) that has this spot in view; smoke blocks it like for everyone
  lootWatch(x, y, z) {
    const sim = this.sim, t = sim.time, team = this.team, tg = [x, y + 1.3 * BK, z];
    let best = null, ba = 6;
    const see = (c, age) => {
      const d = dist2(c.x, c.z, x, z);
      if (age < ba && d > 1.5 && d < 45 * MK && sim.los([c.x, (c.y ?? heightAt(c.x, c.z)) + 1.6 * BK, c.z], tg)) { ba = age; best = { x: c.x, z: c.z, y: c.y ?? heightAt(c.x, c.z), id: c.id, age }; }
    };
    for (const [id, c] of team.known) {
      const q = sim.players.get(id);
      if (q && q.alive && q.team !== this.p.team && (c.kind === 'see' || c.kind === 'hit' || c.kind === 'shot')) see(c, t - c.t);
    }
    if (!best && this.p.team === 'T' && BOT_TUNING.tMemory) for (const m of team.marks(0.4)) see(m, Math.min(5.5, t - m.t));
    return best;
  }
  // a cell within reach of the gun (the pickup reach is 1.8 m) that the enemy does not see: the covered side of the body
  lootCell(d, w) {
    const p = this.p, e = [w.x, w.y + 1.6 * BK, w.z];
    let best = null, bd = Infinity;
    const cx = Math.floor(d.x), cz = Math.floor(d.z);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx + 0.5, z = cz + dz + 0.5;
      if (Math.hypot(x - d.x, z - d.z) > 1.5 || !walkable(x, z)) continue;
      const y = standHeight(x, z, d.y), k = dist2(x, z, p.pos.x, p.pos.z);
      if (k >= bd || Math.abs(y - d.y) > 1 || !wallBlocked(e, [x, y + 1.6 * BK, z]) || !wallBlocked(e, [x, y + 0.9 * BK, z])) continue;
      bd = k; best = [x, z];
    }
    return best;
  }
  // the enemy that was in view a moment ago does not see the gun, or it can be reached from a side he does not see (asked 4 times a second)
  lootHidden(d) {
    const L = this.lastSeenPos, t = this.sim.time, H = this.lootHid;
    if (!L) return true;
    if (H && H.id === d.id && t < H.until) return H.v;
    const v = !this.sim.los([L.x, L.y + 0.2, L.z], [d.x, d.y + 1.3 * BK, d.z]) || (BOT_TUNING.lootSafe && !!this.lootCell(d, { x: L.x, y: L.y - 1.4 * BK, z: L.z }));
    this.lootHid = { id: d.id, v, until: t + 0.25 };
    return v;
  }
  // on a trade / support walk to a mate who just fell or is in a fight (those goals outrank the pickup and hold for 4-6 s, often right on top of the gun he dropped): a poorly armed bot takes the gun first
  lootTradeGoal() {
    if (!BOT_TUNING.lootTrade || !BOT_TUNING.lootNeed || this.sk.tac < 1 || (!this.trade && !this.ally && !this.swing) || gunValue(this.p.inv[1]) >= 3.3) return null;
    const had = this.wantDrop, o = this.lootGoal(9);
    if (o && this.wantDrop !== had) bump('loot.onTrade');
    return o;
  }
  // the walk onto the wanted gun (lootSafe): straight on when no known enemy has it in view, else from the covered side, else with a mate on that angle, else after a short wait, the crosshair on the angle all the way
  lootStep(d) {
    const p = this.p, sim = this.sim, t = sim.time, base = { goal: [d.x, d.z], gy: d.y, mode: 'move', tol: 0.4 };
    if (!BOT_TUNING.lootSafe || this.sk.tac < 1 || d.forId || sim.phase !== 'live') return base;
    let S = this.lootS;
    if (!S || S.id !== d.id || t - S.last > 2) { S = this.lootS = { id: d.id, ws: d.ws, next: 0, w: null, cell: null, wait: 0, pair: false, kind: '' }; bump('loot.go'); }
    S.last = t;
    if (t >= S.next) { S.next = t + 0.35; S.w = this.lootWatch(d.x, d.y, d.z); S.cell = S.w ? this.lootCell(d, S.w) : null; }
    const w = S.w, dd = dist2(p.pos.x, p.pos.z, d.x, d.z), note = (k) => { if (S.kind !== k) { S.kind = k; bump('loot.way.' + k); } };
    if (!w) { note('quiet'); return base; }
    const look = [w.x, w.z];
    if (S.cell) { note('covered'); return { goal: S.cell, gy: d.y, mode: 'move', tol: 0.3, look }; }
    if (!S.pair && t >= (S.pairNext || 0)) { S.pairNext = t + 0.6; S.pair = this.peekPartner(look, 3, true); if (S.pair) bump('loot.mateHolds'); }
    if (S.pair) { note('mate'); return { ...base, look }; }
    if (w.age > 3.5 || dd < 2.6 || (S.wait && t - S.wait > 2) || this.lootWatch(p.pos.x, p.pos.y, p.pos.z)) { note('peek'); return { ...base, look }; }
    if (!S.wait) { S.wait = t; bump('loot.wait'); }
    note('wait'); this.pickUntil = Math.max(this.pickUntil, t + dd / 3 + 2);
    return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [look], tol: 50 };
  }
  // the pickup choice (lootNeed): need over distance. maxD: an extra cap on the detour (the retake)
  lootGoal(maxD = 99) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const roamer = p.team === 'CT' && !!team.roles.get(p.id)?.roam;
    if (p.planting || p.defusing || this.utilGoal) return null;
    if (this.wantDrop) {
      const d = sim.drops.find(x => x.id === this.wantDrop), dd = d && dist2(p.pos.x, p.pos.z, d.x, d.z);
      const go = !(this.enemy && t - this.lastSeen < 1.5) || (dd < 8 && this.lootHidden(d));
      if (d && go && (!roamer || d.forId === p.id || dd <= 5) && t < this.pickUntil && this.dropWorth(d) && team.claims.get(d.id) === p.id && !(dd > 2.5 && this.urgent())) return this.lootStep(d);
      if (d && t >= this.pickUntil) this.badDrops.add(d.id);
      if (!d) { BOT_STATS.pick = (BOT_STATS.pick || 0) + 1; const ws = this.lootS && this.lootS.id === this.wantDrop && this.lootS.ws; if (ws) bump(ws === p.inv[1] || ws === p.inv[2] ? 'loot.got' : 'loot.gone'); }
      this.clearPick();
    }
    if (t < this.nextPickEval || !sim.drops.length) return null;
    this.nextPickEval = t + 0.35 + Math.random() * 0.15;
    const urgent = this.urgent(), seen = t - this.lastSeen < 1.5;
    const danger = t - this.lastSeen < 4 || (this.alert && t < this.alertUntil) || team.heat(p.pos.x, p.pos.z, 22, 6) > 0.5;
    const calm = t - sim.liveStart < sim.cfg.buyTime || (this.holding && team.heat(p.pos.x, p.pos.z, 35, 10) < 0.2);
    const goal = this.pathGoal, dGoal = goal ? dist2(p.pos.x, p.pos.z, goal[0], goal[1]) : 0;
    const L = [];
    for (const d of sim.drops) {
      if (d.kind !== 'gun' || this.badDrops.has(d.id) || Math.abs(d.y - p.pos.y) > 3 * MK || (d.forId && d.forId !== p.id) || !this.dropWorth(d)) continue;
      const d1 = dist2(p.pos.x, p.pos.z, d.x, d.z);
      if (d1 > 28 * MK) continue;
      const detour = goal && maxD > 50 ? d1 + dist2(d.x, d.z, goal[0], goal[1]) - dGoal : d1;
      if (roamer && d.forId !== p.id && (d1 > 5 || detour > 4 || team.heat(d.x, d.z, 10, 4) > 0.5)) continue;
      const gain = this.lootGain(d), need = WEAPONS[d.w].slot === 1 ? Math.min(1, Math.max(0, (gain - 0.6) / 2)) : 0;   // (0 = a small upgrade, 1 = a pistol against a rifle)
      let lim = danger ? (maxD < 50 ? 4 + 8 * need : 2.5 + 7 * need) : (calm ? 14 * MK : 8 * MK) + 12 * MK * need;
      if (seen) lim = Math.min(lim, 2.5 + 4 * need);
      if (urgent) lim = Math.min(lim, 2.5);
      if (p.c4) lim = Math.min(lim, 8 * MK);
      const far = danger && !seen && !urgent && need > 0.3 && !p.c4 ? lim + 2 + 5 * need : lim;   // (enemies about, but not looking at this gun: a longer way is fine - asked below)
      if (detour > Math.min(far, maxD)) continue;
      const o = team.claims.get(d.id), oq = o && o !== p.id ? sim.players.get(o) : null;
      if (oq && oq.alive && !(oq.brain && t > oq.brain.pickUntil) && (!oq.brain || oq.brain.wantDrop !== d.id || dist2(oq.pos.x, oq.pos.z, d.x, d.z) < 4 || oq.brain.lootGain(d) > gain - 0.5)) continue;   // (someone who gains clearly less gives it up)
      L.push({ d, gain, d1, lim: far, o: !!(oq && oq.alive), s: gain * 10 - detour, ask: detour > lim });
    }
    if (!L.length) return null;
    L.sort((a, b) => b.s - a.s);
    for (let i = 0; i < L.length && i < 3; i++) {
      const x = L[i], d = x.d;
      if (!team.gunKnown(d) || (seen && !this.lootHidden(d)) || (WEAPONS[d.w].slot === 1 && !d.forId && team.humanWants(d, p))) continue;
      if (x.ask) { const w = this.lootWatch(d.x, d.y, d.z); if (w && !this.lootCell(d, w)) continue; bump('loot.farSafe'); }
      // a needier mate close to it, with nobody in his view: his (for 3 s)
      if (WEAPONS[d.w].slot === 1 && !d.forId) {
        const t0 = this.lootLeft.get(d.id);
        if (t0 === undefined || t - t0 < 3) {
          const mate = team.members().some(q => { if (q === p || q.brain.wantDrop || (q.brain.enemy && q.brain.visible) || q.hp <= 20) return false;
            const k = dist2(q.pos.x, q.pos.z, d.x, d.z); return k < 12 && Math.abs(q.pos.y - d.y) < 3 && q.brain.lootGain(d) * 10 - k > x.gain * 10 - x.d1 + 4; });
          if (mate) { if (t0 === undefined) { this.lootLeft.set(d.id, t); bump('loot.leftToMate'); } continue; }
        }
      }
      if (x.d1 > 5) { const len = pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], [d.x, d.z]); if (!(len < Math.max(x.d1 * 1.5 + 2, Math.min(x.lim, maxD) + 3))) { this.badDrops.add(d.id); continue; } }   // (round a wall: not worth it)
      if (x.o) bump('loot.claimTaken');
      this.wantDrop = d.id; team.claims.set(d.id, p.id);
      this.pickUntil = t + x.d1 / 3 + 3;
      return this.lootStep(d);
    }
    return null;
  }
  // a CT with a bad gun on the way into a retake: a better one close by, with the time to spare (the defuse and the walk to the bomb first)
  lootRetakeGoal() {
    const p = this.p, b = this.sim.bomb, t = this.sim.time;
    if (!BOT_TUNING.lootRetake || !BOT_TUNING.lootNeed || !b || b.defuser || this.saving) return null;
    if (gunValue(p.inv[1]) >= 3.3 || this.urgent()) { if (this.wantDrop) this.clearPick(); return null; }
    const spare = b.explodeAt - t - ((p.defuser ? this.sim.cfg.defuseKitTime : this.sim.cfg.defuseTime) + dist2(p.pos.x, p.pos.z, b.x, b.z) * 1.3 / (5.5 * MOVE) + 3);
    const o = this.lootGoal(Math.min(10, spare * 2 * MOVE));
    if (o && this.lootRk !== this.sim.roundNum) { this.lootRk = this.sim.roundNum; bump('loot.retake'); }
    return o;
  }
  // in a fight with a gun that is empty, or hopeless at that range, and a clearly better one a step or two away: onto it, still shooting (called after combat)
  lootDive() {
    const p = this.p, sim = this.sim, t = sim.time, e = this.enemy;
    if (!e || p.planting || p.defusing || p.c4 || (t < this.diveNext && !this.diveFor)) return;
    const ws = p.inv[p.slot], W = WEAPONS[sim.curWeaponId(p)], far = dist2(p.pos.x, p.pos.z, e.pos.x, e.pos.z);
    const bad = W.melee || (ws && ws.mag === 0) || (W.type === 'shotgun' ? far > 14 : W.type === 'pistol' || W.type === 'smg' ? far > 24 : false);
    if (!bad) { this.diveFor = 0; return; }
    if (t >= this.diveNext) {
      this.diveNext = t + 0.25; this.diveFor = 0;
      let bd = 3.5;
      for (const d of sim.drops) {
        if (d.kind !== 'gun' || WEAPONS[d.w].slot !== 1 || Math.abs(d.y - p.pos.y) > 1.2 || (d.forId && d.forId !== p.id) || this.badDrops.has(d.id) || !(d.ws.mag > 0)) continue;
        const k = dist2(p.pos.x, p.pos.z, d.x, d.z), own = this.team.claims.get(d.id);
        if (k >= bd || this.lootGain(d) < 1.2 || (own && own !== p.id && sim.players.get(own)?.alive) || !lineWalkable(p.pos.x, p.pos.z, d.x, d.z)) continue;
        bd = k; this.diveFor = d.id;
      }
      if (this.diveFor) { if (this.wantDrop !== this.diveFor) { this.clearPick(); bump('loot.dive'); } this.wantDrop = this.diveFor; this.team.claims.set(this.diveFor, p.id); this.pickUntil = t + 2; }
    }
    const d = this.diveFor && sim.drops.find(x => x.id === this.diveFor);
    if (!d) { this.diveFor = 0; return; }
    const dx = d.x - p.pos.x, dz = d.z - p.pos.z, k = Math.hypot(dx, dz) || 1;
    this.wish = { x: dx / k, z: dz / k, speed: moveSpeed(W, false), jump: false };
  }
  // after the round (lootPost): the gun the team plan gives us (TeamBrain.postPlan); living enemies are still fought (combat comes first)
  postLoot() {
    if (!BOT_TUNING.lootPost || this.sk.tac < 1) return null;
    const p = this.p, sim = this.sim, team = this.team, d = team.postPlan().get(p.id);
    if (!d || !sim.drops.includes(d)) return null;
    { const BS = this.blastState(); if (BS && (BS.dB < BS.rs || dist2(d.x, d.z, BS.b.x, BS.b.z) < BS.rs)) return null; }   // (the C4 still ticks: out of the blast first, no gun from inside it)
    if (this.wantDrop !== d.id) { this.clearPick(); this.wantDrop = d.id; team.claims.set(d.id, p.id); this.pickUntil = sim.phaseEnd; bump('loot.post.go'); }
    return { goal: [d.x, d.z], gy: d.y, mode: 'move', tol: 0.4, run: true };
  }

  // gunTrade: the team is on an eco / force / half round, this bot has no rifle, and an enemy is known close by but out of view. Alone it would lose that duel, so it takes a mate along: both go to the last cell
  // before the corner, then swing one right behind the other (0.35-0.6 s) onto two different cells; whoever is left takes the rifle (lootNeed). Short walks and close corners only; never the C4 or a bomb in play.
  duoGoal() {
    if (!BOT_TUNING.gunTrade || this.sk.tac < 1) return null;
    const p = this.p, sim = this.sim, t = sim.time, D = this.duo || this.duoStart();
    if (!D) return null;
    const k = sim.players.get(D.id), pal = sim.players.get(D.a === p.id ? D.b : D.a), lead = D.a === p.id;
    const palOk = pal && pal.alive && pal.brain && pal.brain.duo === D;
    if (!k || !k.alive || t > D.until || sim.bomb || p.c4 || this.urgent() || (!D.go && !palOk)) {
      if (k && !k.alive) bump('eco2.duo.kill'); else if (!D.go) bump('eco2.duo.off');
      this.duo = null; return null;
    }
    const hold = { goal: D.hide, mode: 'hold', watch: [D.at], look: D.at, tol: lead ? 0.6 : 2.2 };
    if (!D.go) {
      const dp = dist2(pal.pos.x, pal.pos.z, p.pos.x, p.pos.z), dh = dist2(p.pos.x, p.pos.z, D.hide[0], D.hide[1]);
      if (lead && dp < 4.5 && dh < 1.2) { D.go = t; D.until = t + 4; bump('eco2.duo.swing'); }
      else if (t - D.t0 > 4) { D.until = 0; return null; }
      else return hold;
    }
    if (!lead && t < D.go + D.gap) return hold;
    return { goal: lead ? D.p1 : D.p2, mode: 'hold', watch: [D.at], look: D.at, tol: 0.5, run: true };
  }
  duoStart() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (t < this.duoNext || this.duoN >= 3) return null;
    this.duoNext = t + 0.4 + Math.random() * 0.2;
    const kind = team.roundKind();
    if ((kind !== 'eco' && kind !== 'force' && kind !== 'half') || sim.phase !== 'live' || sim.bomb || p.c4 || p.hp <= 25 || this.saving || this.urgent() || gunValue(p.inv[1]) >= 3.3) return null;
    const free = (q) => { const r = team.roles.get(q.id) || {}, b = q.brain; return b && !b.duo && !q.c4 && q.hp > 25 && !b.saving && !b.wantDrop && !(b.enemy && b.visible) && !q.reloadEnd && !b.throwing && !r.flank && !r.lurk && !r.bait && !r.pm && !(r.block && !r.block.done); };
    if (!free(p)) return null;
    let c = null, cs = 24 * MK;
    for (const [id, x] of team.known) {
      const q = sim.players.get(id), d = dist2(x.x, x.z, p.pos.x, p.pos.z);
      if (!q || !q.alive || t - x.t > 3 || (x.kind !== 'see' && x.kind !== 'hit' && x.kind !== 'shot') || d < 3 || d >= cs || Math.abs((x.y ?? p.pos.y) - p.pos.y) > 4) continue;
      cs = d; c = x;
    }
    if (!c) return null;
    let n = 0;
    for (const x of team.known.values()) if (t - x.t < 4 && x.id && sim.players.get(x.id)?.alive && dist2(x.x, x.z, c.x, c.z) < 9 * MK) n++;
    if (n > 2) return null;
    let pal = null, bd = 10 * MK;
    for (const q of team.members()) { const d = dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) + (gunValue(q.inv[1]) >= 3.3 ? 3 : 0); if (q !== p && d < bd && Math.abs(q.pos.y - p.pos.y) < 2 && free(q)) { bd = d; pal = q; } }
    if (!pal) { bump('eco2.duo.noMate'); return null; }
    const P = findPath(p.pos.x, p.pos.z, c.x, c.z, p.pos.y, c.y);
    if (!P || !P.length) return null;
    // along the way there: the first point that has the enemy in view is the corner, the one before it the cell to gather on
    const tg = [c.x, (c.y ?? heightAt(c.x, c.z)) + 1.4 * BK, c.z];
    let x = p.pos.x, z = p.pos.z, hide = [x, z], peek = null, len = 0;
    out: for (const w of P) {
      const l = Math.hypot(w[0] - x, w[1] - z), m = Math.max(1, Math.ceil(l)), sx = x, sz = z;
      for (let i = 1; i <= m; i++) {
        const a = sx + (w[0] - sx) * i / m, b = sz + (w[1] - sz) * i / m;
        len += l / m; x = a; z = b;
        if (len > 13 * MK) break out;
        if (sim.los([a, standHeight(a, b, p.pos.y) + 1.62 * BK, b], tg)) { peek = [a, b]; break out; }
        hide = [a, b];
      }
    }
    if (!peek) return null;
    const range = dist2(peek[0], peek[1], c.x, c.z);
    if (range > (gunValue(p.inv[1]) >= 2.3 ? 20 : 16)) { bump('eco2.duo.long'); return null; }   // (a pistol / SMG does not win a long angle)
    const role = team.roles.get(p.id);
    if (p.team === 'CT' && len > (role && role.anchor ? 4 : 9) * MK) return null;
    const p2 = losSpot(sim, peek[0], peek[1], 2.5, [c.x, c.z], 1, 8) || peek;
    this.duoN++; this.duo = { a: p.id, b: pal.id, id: c.id, at: [c.x, c.z], hide, p1: peek, p2, t0: t, until: t + 8, go: 0, gap: rnd(0.35, 0.6) };
    if (pal.hp > p.hp + 20) { this.duo.a = pal.id; this.duo.b = p.id; }   // (the healthier one goes first)
    pal.brain.duo = this.duo; pal.brain.duoN++;
    bump('eco2.duo.start'); bump('eco2.duo.start.' + p.team);
    return this.duo;
  }


  // goal: [x,z]; mode: move | hold | plant | defuse; watch: list of points; look: forced look point while moving
  execute(o, dt) {
    const p = this.p, sim = this.sim, t = sim.time, c = p.ctl;
    this.angleHold = false;   // (looking at an angle from a spot: holdScope)
    const gkey = o.goal[0] + ',' + o.goal[1];
    if (this.leakFix && (this.leakFix.g !== gkey || t > this.leakFix.until)) this.leakFix = null;
    // stepped off the spot to stop leaking a limb to a known enemy (threatLeak): stand there instead, carefully
    if (this.leakFix && this.leakFix.pt && o.mode === 'hold') o = { ...o, goal: this.leakFix.pt, precise: true, tol: Math.min(o.tol || 0.9, 0.6) };
    if (o.mode === 'hold' && this.sk.tac >= 1) { const G = this.wallGoal(o); if (G) o = { ...o, goal: G.pt, crouch: G.crouch, precise: false, hide: null, tol: 0.5 }; }   // (wallEvade / wallSafeHold: off the spot that is shot through its cover)
    if (BOT_TUNING.goalSpread && o.mode === 'hold' && !o.precise && this.sk.tac >= 1) { this.holdKey = o.goal[0] + ',' + o.goal[1]; const g2 = this.spreadGoal(o.goal, o.watch); if (g2) o = { ...o, goal: g2 }; }
    else this.holdKey = null;
    const { goal, mode, watch } = o;
    this.exMode = mode;
    const W = WEAPONS[sim.curWeaponId(p)];
    const dGoal = Math.hypot(goal[0] - p.pos.x, goal[1] - p.pos.z);
    this.holding = mode === 'hold' && dGoal <= (o.tol || 0.9) + 0.5;
    this.crouchHold = (!!o.crouch || !!(this.leakFix && this.leakFix.crouch)) && this.holding;   // (kept down across ticks: think() would stand it up before the scan)
    // Pickups and bomb interactions need to be reached on the right floor.
    const wrongLevel = o.gy !== undefined &&
      (mode === 'plant' || mode === 'move' || mode === 'defuse') &&
      Math.abs(o.gy - p.pos.y) > (mode === 'plant' ? PLANT_HEIGHT_TOLERANCE : 1.5);
    if (dGoal > (o.tol || 0.9) || wrongLevel) {
      this.navigate(goal, W, o.gy);
      if (o.precise && dGoal < 2.5 && this.wish.speed > 0) this.wish.speed = this.arriveSpeed(goal, dGoal, o.tol || 0.9);   // (no overshoot past the exact spot)
      else if ((mode === 'hold' || mode === 'plant') && !wrongLevel && dGoal < (mode === 'plant' ? 1 : (o.tol || 0.9) * MOVE) && Math.hypot(p.vel.x, p.vel.z) > 3.2 * MOVE) this.wish.speed = 0;   // (still at a run: let go 25% earlier, the body coasts 25% further; out of a plant's tolerance it would break the plant off)
      // jump-peek (Hard): the last couple of metres onto a peek spot at a run are a jump across the angle, once per spot
      if (o.jump && this.jumpedFor !== gkey && dGoal < 2.6 * MOVE && dGoal > 1.1 * MOVE && p.onGround && this.wish.speed > 3 * MOVE && Math.hypot(p.vel.x, p.vel.z) > 3.5 * MOVE && !this.urgent()) { this.wish.jump = true; this.jumpedFor = gkey; bump('speed.jumpPeek'); }
      // watchdog: 8 s without getting anywhere (longer than any fire / smoke wait) -> drop the goal and sidestep
      const gk = goal[0] + ',' + goal[1];
      if (t - this.wdLast > 1 || t - this.hazWait < 1 || (this.wdPos && this.wdPos.g !== gk)) this.wdPos = null;   // continuous goal-seeking only; fire / smoke waits are legitimate
      this.wdLast = t;
      // progress = getting closer to the goal (sidesteps that return to the same obstruction don't count)
      // (round1_fix, watchdogPath; Normal / Hard: along the path still to walk, so a legitimate detour - the CT rotation Mid Doors -> Mid -> Cat -> Short, 67 m round a wall - is not "no progress" for 8 s)
      let dProg = dGoal;
      if (BOT_TUNING.watchdogPath && this.sk.tac >= 1 && this.path && this.pi < this.path.length) {
        let w = this.path[this.pi], len = Math.hypot(w[0] - p.pos.x, w[1] - p.pos.z);
        for (let i = this.pi + 1; i < this.path.length; i++) { const n = this.path[i]; len += Math.hypot(n[0] - w[0], n[1] - w[1]); w = n; }
        dProg = len + Math.hypot(goal[0] - w[0], goal[1] - w[1]);
      }
      if (!this.wdPos || dProg < this.wdPos.d - 1) this.wdPos = { d: dProg, t, g: gk };
      else if (t - this.wdPos.t > 8) {
        this.wdPos = null; this.stuckN = 0; this.giveUpGoal(); BOT_STATS.watchdog = (BOT_STATS.watchdog || 0) + 1;
        const a = Math.random() * Math.PI * 2, r = rnd(2, 4), x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
        if (walkable(x, z) && lineWalkable(p.pos.x, p.pos.z, x, z) && this.fireFree(x, z, p.pos.y)) this.unstick = { pt: [Math.floor(x) + 0.5, Math.floor(z) + 0.5], until: t + 1 };
      }
      const wantsQuiet = o.walk || this.cl?.walk || (p.hp <= 35 && t - this.lastSeen < 10 && !this.urgent());
      if (o.quiet && !o.run && !this.urgent()) this.wish.speed = Math.min(this.wish.speed, moveSpeed(W, false) * PHYS.walkMul);   // (a look-out: always on Shift)
      else if (!o.run && wantsQuiet && this.team.enemyInFootstepRange(p.pos)) {
        this.wish.speed = Math.min(this.wish.speed, moveSpeed(W, false) * PHYS.walkMul);
      }
      else if (o.spd && !o.run && (o.sv || !this.urgent())) this.wish.speed *= o.spd;   // (batch D, rkSpeed: the retake legs at the pace that makes the groups arrive together)
      this.movedAt = t;
      const alertOn = this.alert && t < this.alertUntil;
      // the point the bot is watching on the way (pre-fire candidate): the alert, else the forced look / lookout / pre-aim
      const lk = this.lookNow = alertOn ? [this.alert.x, this.alert.z] : (o.look || this.lookout() || this.preAim());
      if (this.wish.speed > 0 && !alertOn && !this.pf) {
        if (lk) this.lookAt({ x: lk[0], y: (typeof lk[2] === 'number' ? lk[2] : heightAt(lk[0], lk[1])) + 1.5 * BK, z: lk[1] }, dt, 6);
        else this.lookAt({ x: p.pos.x + this.wish.x * 5, y: p.pos.y + 1.5 * BK, z: p.pos.z + this.wish.z * 5 }, dt, 5);
      }
      if (mode === 'plant') this.plantArrive = 0;
      return;
    }
    // arrived
    if (mode === 'plant') {
      this.planting = true;
      if (BOT_TUNING.plantSetup) { p.crouch = true; this.crouchHold = true; }   // (crouched over the C4: the plant spot was picked for that)
      // (the cell was checked at its centre: get onto it before pressing the button, and check the body where it really
      // stopped; a spot the body can't be got hidden on is traded for another cell, twice at most)
      if (o.precise && !p.planting) {
        if (this.nudgeTo(goal, gkey, dGoal)) { c.slot = 5; return; }
        if (Math.hypot(p.vel.x, p.vel.z) > 0.05) { c.slot = 5; return; }   // (still coasting: check where the body comes to rest)
        if (!this.plantBodyOk(goal)) {
          if ((this.plantBad || (this.plantBad = new Set())).size < 2) { this.plantBad.add(goal[0] + ',' + goal[1]); this.plantSpot = null; stat('plant_leakRepick'); c.slot = 5; return; }
          stat('plant_leakAccept');
        }
      }
      c.slot = 5;
      if (p.slot === 5) c.fire = true;
      // standing on the spot without the plant starting (not inside the site / not on the ground): pick another
      if (!this.plantArrive) this.plantArrive = t;
      if (p.planting) this.plantArrive = t;
      else if (t - this.plantArrive > 2) { this.plantSpot = null; this.plantArrive = 0; BOT_STATS.plantRetry = (BOT_STATS.plantRetry || 0) + 1; }
      this.lookAt({ x: p.pos.x + 1, y: p.pos.y, z: p.pos.z }, dt, 4);
    } else if (mode === 'defuse') {
      const b = sim.bomb;
      c.use = true;
      this.lookAt({ x: b.x, y: b.y, z: b.z }, dt, 6);
    } else if (o.lanes && o.lanes.length && !(this.alert && t < this.alertUntil) && !this.pf) {
      const LF = this.leakFix, lanes = LF && LF.lane && !o.lanes.includes(LF.lane) ? o.lanes.concat([LF.lane]) : o.lanes;   // (a lane we can't hide from: watched, not leaked to)
      this.angleHold = true;
      this.laneLook(lanes, o.covered, dt, goal, !!o.crouch || !!(BOT_TUNING.ctTrueAim && adv(this.sk) && LF && LF.crouch));
      if ((o.crouch || (LF && LF.crouch)) && !(this.enemy && this.visible)) p.crouch = true;
    } else if (watch && watch.length && !(this.alert && t < this.alertUntil) && !this.pf) {
      this.angleHold = true;
      if (!this.watch || t > this.nextWatch || !watch.includes(this.watch)) { this.watch = this.pickWatch(watch); this.nextWatch = t + rnd(2, 5); }
      this.lookAt({ x: this.watch[0], y: (typeof this.watch[2] === 'number' ? this.watch[2] : heightAt(this.watch[0], this.watch[1])) + (o.aimH || (this.sk.dgGate && BOT_TUNING.deagleHead && this.dgEq(sim.curWeaponId(p)) ? 1.62 * BK : this.sk.tac >= 1 ? HEAD_Y.stand : 1.5 * BK)), z: this.watch[1] }, dt, 4);   // (a Deagle holder pre-aims at head centre height)
      if ((o.crouch || (this.leakFix && this.leakFix.crouch)) && !(this.enemy && this.visible)) p.crouch = true;
    }
    if (mode === 'hold' && (o.precise || (o.hide && o.hide.length))) this.concealHold(o, goal, gkey, dGoal, dt);
    if (mode === 'hold' && BOT_TUNING.conceal && this.holding && !(this.enemy && this.visible)) this.threatLeak(o, goal, gkey);
  }
  // Holding still with an enemy the team knows about (intel of the last 2.5 s, 3-45 m away) that would see a part of us -
  // a hand, a foot, the muzzle - from where our eye can't see them back: crouch if that hides it (the main lane still in
  // view), else step to a point up to 0.8 m away that it doesn't see (kept for 4 s), else turn to face them (exposed on
  // purpose, not leaking). Twice a second at most; only from what the team legitimately knows.
  threatLeak(o, goal, gkey) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (t < this.thrAt || this.chk || this.pf || p.reloadEnd || Math.hypot(p.vel.x, p.vel.z) > 0.3 || !team.known.size) return;
    this.thrAt = t + rnd(0.4, 0.55);
    const reach = reachOf(WEAPONS[sim.curWeaponId(p)]), me = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    let E = null;
    for (const [id, c] of team.known) {
      const q = sim.players.get(id), d = dist2(c.x, c.z, p.pos.x, p.pos.z);
      if (!q || !q.alive || q.team === p.team || t - c.t > 2.5 || d > 45 * MK || d < 3) continue;
      const e = [c.x, standHeight(c.x, c.z, c.y) + 1.62 * BK, c.z];
      if (!wallBlocked(me, e) || sim.smokeBlocks(e, [p.pos.x, p.pos.y + 1 * BK, p.pos.z])) continue;   // (we see them too: a fair duel / a smoke between)
      if (silSeen(e, p.pos.x, p.pos.y, p.pos.z, p.crouch, p.yaw, reach)) { E = e; break; }
    }
    if (!E) return;
    stat('leak_threat');
    const main = o.lanes && o.lanes[0], LF = this.leakFix;
    if (!p.crouch && !silSeen(E, p.pos.x, p.pos.y, p.pos.z, true, p.yaw, reach) && (!main || laneSeen(main, p.pos.x, p.pos.z, true))) {
      this.leakFix = { g: gkey, crouch: true, pt: LF && LF.pt, until: t + 4 }; stat('leak_tCrouch'); return;
    }
    const tol = (o.tol || 0.9) + 0.6;
    for (const [dx, dz] of OFFS) {
      if (!dx && !dz) continue;
      const x = p.pos.x + dx, z = p.pos.z + dz, y = standHeight(x, z, p.pos.y);
      if (!walkable(x, z) || Math.abs(y - p.pos.y) > 0.3 || blockedAt(x, z, p.pos.y, 0.3) || dist2(x, z, goal[0], goal[1]) > tol || !lineWalkable(p.pos.x, p.pos.z, x, z)) continue;
      if (!silSeen(E, x, y, z, p.crouch, p.yaw, reach) && (!main || laneSeen(main, x, z, p.crouch))) { this.leakFix = { g: gkey, crouch: !!(LF && LF.crouch), pt: [x, z], until: t + 4 }; stat('leak_tStep'); return; }
    }
    this.alert = { x: E[0], y: E[1], z: E[2] }; this.alertUntil = t + 1.5;
    stat('leak_tFace');
  }
  // the last few cm onto an exact point (a budget per goal, given up when it makes no progress: a teammate / the wall is in
  // the way) -> true while stepping
  nudgeTo(goal, gkey, dGoal) {
    const p = this.p, t = this.sim.time;
    if (dGoal <= 0.12) return false;
    let N = this.nudges.get(gkey);
    if (!N) { N = { until: t + 2.5, d: dGoal, at: t }; this.nudges.set(gkey, N); if (this.nudges.size > 8) this.nudges.delete(this.nudges.keys().next().value); }
    if (t - N.at > 0.7) { if (dGoal > N.d - 0.05) N.until = 0; else { N.d = dGoal; N.at = t; } }
    if (t >= N.until) return false;
    const dx = goal[0] - p.pos.x, dz = goal[1] - p.pos.z;
    this.wish = { x: dx / dGoal, z: dz / dGoal, speed: this.arriveSpeed(goal, dGoal, 0.08), jump: false };
    return true;
  }
  // Walking onto an exact point with the shared movement (physics.js: below PHYS.stopSpeed friction takes ~10 m/s^2 off, and a
  // slow wish speed never beats it): push at a slow-walk speed and coast once the speed towards the point would carry us
  // there (v^2 / 2a), so the body stops on it instead of creeping or overshooting
  arriveSpeed(goal, d, tol) {
    const p = this.p, dx = goal[0] - p.pos.x, dz = goal[1] - p.pos.z, v = Math.max(0, (p.vel.x * dx + p.vel.z * dz) / (d || 1));
    const decel = PHYS.stopSpeed * PHYS.friction;
    if (v * v / (2 * decel) >= d - tol * 0.5) return 0;
    return (d > 1.2 ? 3.2 : 2.5) * MOVE;
  }
  // Holding a spot that is meant to hide the whole body from some lanes (o.hide): step onto the exact concealed point
  // (a slow walk, given up after a few seconds: a teammate may stand there), and every half second check the real body -
  // position, stance, the gun where it points now - against those lanes. Something showing (a hand, a foot, the
  // muzzle): crouch when that hides it and the watched lanes stay in view; else the leaking lane is added to the ones the
  // bot looks at (exposed on purpose, watching it, instead of leaking a limb to a lane it ignores).
  concealHold(o, goal, gkey, dGoal, dt) {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.enemy && this.visible) return;
    if (o.precise && dGoal <= (o.tol || 0.9) + 0.3 && this.nudgeTo(goal, gkey, dGoal)) return;
    if (!o.hide || !o.hide.length || t < this.leakAt || this.chk || this.pf || p.reloadEnd || Math.hypot(p.vel.x, p.vel.z) > 0.3) return;
    this.leakAt = t + rnd(0.45, 0.6);
    const reach = reachOf(WEAPONS[sim.curWeaponId(p)]);
    const seen = (cr, face) => this.concealSeenMemo(o.hide, p.pos.x, p.pos.y, p.pos.z, cr, face, reach);
    const L = seen(p.crouch, p.yaw);
    if (!L) return;
    stat('leak_seen');
    let LF = this.leakFix;
    if (LF && LF.g === gkey && LF.lane) return;   // (already watching it)
    if (!p.crouch && !o.crouch && !seen(true, p.yaw) && (o.lanes || []).every(x => laneSeen(x, p.pos.x, p.pos.z, true))) { this.leakFix = { g: gkey, crouch: true, pt: LF && LF.g === gkey ? LF.pt : null, until: t + 30 }; stat('leak_crouch'); return; }
    this.leakFix = LF = { g: gkey, crouch: !!(LF && LF.g === gkey && LF.crouch), pt: LF && LF.g === gkey ? LF.pt : null, lane: L, until: t + 30 };
    stat('leak_watch');
  }
  // concealSeen for this bot, remembered while its inputs stay exactly the same (a holding bot stands still: the check
  // twice a second used to redo the same 1-4k raycasts). The answer is a pure function of the map, the lane table, these
  // arguments and the concealment tuning (confSig), so a remembered answer is the one a new search would give. Per bot,
  // so per Sim: nothing is shared between Sim instances.
  concealSeenMemo(hide, x, y, z, cr, face, reach) {
    let M = this.concealMemo;
    const sig = confSig();
    if (!M || M.hide !== hide || M.x !== x || M.y !== y || M.z !== z || M.reach !== reach || M.sig !== sig) M = this.concealMemo = { hide, x, y, z, reach, sig, r: new Map() };
    const k = (cr ? 'c' : 's') + face;
    if (M.r.has(k)) return M.r.get(k);
    const L = concealSeen(hide, x, y, z, cr, face, reach);
    M.r.set(k, L);
    return L;
  }
  // Holding lanes: the crosshair sits on the main lane's edge at head height (no drifting into open space); now and then
  // a quick flick to the next lane this spot is exposed to (less often when a teammate already holds it), then back.
  // (An exposed lane nobody else holds is kept inside the field of view by turning just enough off the main one; a lane
  // too far round for that is what the periodic check is for.)
  laneLook(lanes, covered, dt, from, crouch) {
    const p = this.p, t = this.sim.time, eye = [p.pos.x, p.pos.y + eyeHeight(BOT_TUNING.ctTrueAim && adv(this.sk) ? crouch : p.crouch), p.pos.z], fov = this.viewFov() * 0.8;
    const st = BOT_TUNING.ctTrueAim && p.team === 'CT' && !this.sim.bomb && adv(this.sk) ? LANES.A.includes(lanes[0]) ? 'A' : 'B' : null;
    const ang = (L) => { const a = (st && wayAim(st, L, from[0], from[1], crouch)) || laneAim(L, from[0], from[1], crouch); return anglesFromDir(a.x - eye[0], a.y - eye[1], a.z - eye[2]); };
    const [y0, p0] = ang(lanes[0]);
    let yaw = y0;
    const out = [];
    for (let i = 1; i < lanes.length; i++) {
      const d = wrapAngle(ang(lanes[i])[0] - y0), mate = covered && covered.has(lanes[i]);
      if (Math.abs(d) <= fov) continue;
      if (!mate && Math.abs(d) < 2 * fov && yaw === y0) { yaw = wrapAngle(y0 + Math.sign(d) * (Math.abs(d) - fov + 0.05)); continue; }
      out.push(lanes[i]);
    }
    const C = this.chk;
    if (C && (t > C.until || !lanes.includes(C.L))) { this.chk = null; this.nextChk = t + rnd(3.5, 6.5) * (out.includes(C.L) && !(covered && covered.has(C.L)) ? 1 : 2.2); }
    else if (!C && lanes.length > 1 && t > this.nextChk) { const pool = out.length ? out : lanes.slice(1); this.chk = { L: pool[Math.floor(Math.random() * pool.length)], until: t + rnd(0.5, 0.85) }; }
    if (this.chk) { const [cy, cp] = ang(this.chk.L); this.turnTo(cy, cp, dt, 60, this.sk.flick); }
    else this.turnTo(yaw, p0, dt, 60, this.sk.flick);
  }
  // Crossing CT Mid early (TACTICS.ctPlan.midCross): the gap is in view from T Spawn / Suicide through Mid Doors. Without a
  // smoke there, a CT about to cross stops out of sight at the edge, smokes the doors itself from that lineup (or waits for
  // the teammate's smoke already on its way), then runs across under it. Only while Ts may be looking (early in the round or
  // fresh contacts in Mid); never for long when the team needs us across (a rotation), and an AWPer crosses for its angle.
  midCross(o) {
    const C = TACTICS.ctPlan.midCross, p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!o || o.gap || !C || !BOT_TUNING.midCross || !this.tacRoll || sim.bomb || this.saving || o.mode === 'defuse') return o;
    const [x0, , x1, z1] = C.strip, side = (x) => x < x0 ? -1 : x > x1 ? 1 : 0;
    const me = side(p.pos.x), gs = side(o.goal[0]);
    if (me === 0) return o;   // already in it: keep running
    { const r = team.roles.get(p.id); if (r && t < (team.jnGo[r.area] || 0)) { this.xw = null; return o; } }   // (ctJoin: the group is going in)
    if (this.xw && this.xw.side !== me) this.xw = null;
    const col = o.goal[0] >= SIZE / 2 - 8 * MK && o.goal[0] <= SIZE / 2 - 0.5 * MK && o.goal[1] > z1 + 0.5 && o.goal[1] < SIZE / 2 - 13 * MK;   // a Mid Doors / Mid job in that line of fire
    const W1 = p.inv[1] && WEAPONS[p.inv[1].id];
    const spots = C.wait[me > 0 ? 'E' : 'W'];
    let sp = spots[0], sd = Infinity;
    for (const s of spots) { const d = dist2(p.pos.x, p.pos.z, s[0], s[1]); if (d < sd) { sd = d; sp = s; } }
    // not about to cross (staying on this side, away from the gap, or an AWPer going for its Mid angle): any earlier
    // decision is void, the next approach decides again
    if ((!col && gs === me) || (W1 && W1.type === 'sniper') || sd > 7 * MK) { this.xw = null; return o; }   // (a goal on the other side or in the gap: the route crosses it)
    const el = t - sim.liveStart;
    const smoked = this.crossHidden(C);
    const hot = el < 25 * TK || team.recent(6).some(c => c.id && c.zone && C.zones.includes(c.zone.name));
    let X = this.xw;
    // (the Ts can look down Mid from about 4 s, just when the CTs from spawn get there)
    // go = true: run (no threat / timed out), 'smoke': run while the smoke hides the gap (it fading or not covering any more
    // before we are in it puts us back on hold; the timeouts below still count from t0, so this never waits for ever)
    // a teammate playing Mid forward is the cover: no smoke, cross at once ('cover'); it falls back to the smoke logic when he is gone
    const covered = hot && !col && team.midPlay();
    if (!X) { X = this.xw = { side: me, t0: t, go: !hot ? true : covered ? 'cover' : smoked ? 'smoke' : false, tries: 0 }; if (X.go === 'cover') { stat('xCovered'); bump('midNoSmoke.crossAtOnce'); } else if (!X.go) stat('xWait'); }
    if (X.go === 'cover' && !covered && hot) { X.go = smoked ? 'smoke' : false; stat('xReHold'); bump('midNoSmoke.coverLost'); }
    else if (X.go === false && covered) { X.go = 'cover'; stat('xCovered'); bump('midNoSmoke.crossAtOnce'); }
    if (X.go === 'smoke' && !smoked && hot) { X.go = false; stat('xReHold'); }
    if (X.go) return o;
    if (smoked || !hot) { X.go = smoked && hot ? 'smoke' : true; stat('xSmoked'); return o; }
    const role = team.roles.get(p.id), urgent = !!(role && (role.rotated || role.support || role.flank || team.gather));
    const u = this.utilGoal, ownCall = !!(u && u.key === 'Mid Doors:smoke');   // (our own default smoke: throw it from here instead)
    const mine = !col && this.has('smokegrenade') && (ownCall || !team.usedUtil('Mid Doors:smoke', 10)) && X.tries < 3;
    const coming = !ownCall && (team.usedUtil('Mid Doors:smoke', 6 * MK) || team.ownNades.some(n => t - n.t < 4 && dist2(n.x, n.z, C.target[0], C.target[1]) < 3));   // a teammate called / threw that smoke
    if ((!mine && !coming) || t - X.t0 > (urgent ? 3 : 7 * TK)) { X.go = true; stat('xGo'); return o; }   // no smoke for it (or it is late): run
    if (mine && !this.throwing && dist2(p.pos.x, p.pos.z, sp[0], sp[1]) < 0.45 && Math.hypot(p.vel.x, p.vel.z) < 0.6) {
      X.tries++;
      const tg = (C.waitTarget && C.waitTarget[me > 0 ? 'E' : 'W']) || C.target;   // (the lineup for this side's wait spots)
      if (this.startThrow('smokegrenade', { x: tg[0], y: heightAt(tg[0], tg[1]), z: tg[1] }, 'CT cross smoke')) { team.markUtil('Mid Doors:smoke'); if (ownCall) this.utilGoal = null; }
    }
    return { goal: sp, mode: 'hold', watch: C.watch, tol: 0.35 };
  }
  // is the crossing hidden from the T side of Mid by the smokes up right now? Every walkable cell of the gap (C.strip) at
  // crouched-torso, standing-torso and head height that a T-side viewpoint (C.from) sees past the walls must be inside a
  // cloud on that line. Only clouds that are formed and not about to fade count (the sim's smoke sphere test, stricter
  // timing). The wall-clear sight lines are static (built once); the cloud test is cached per set of live clouds.
  crossHidden(C) {
    const sim = this.sim, t = sim.time, team = this.team;
    const live = sim.smokes.filter(s => t - s.born >= 1 && s.until - t > 1.5 + 3.5 * TK);   // (the sim stops blocking 1.5 s before the end: ~3.5 s left to get across)
    if (!live.length) return false;
    const key = live.map(s => s.id).join(',');
    if (team.xCov && team.xCov.key === key) return team.xCov.ok;
    if (!XLINES) {
      XLINES = [];
      for (const a of C.from) {
        const e = [a[0], heightAt(a[0], a[1]) + 1.62 * BK, a[1]];
        for (let z = Math.floor(C.strip[1]); z < C.strip[3]; z++) for (let x = Math.floor(C.strip[0]); x <= C.strip[2]; x++) {
          if (!walkable(x + 0.5, z + 0.5)) continue;
          for (const h of [0.9 * BK, 1.3 * BK, 1.65 * BK]) { const tg = [x + 0.5, heightAt(x + 0.5, z + 0.5) + h, z + 0.5]; if (!wallBlocked(e, tg)) XLINES.push([e, tg]); }
        }
      }
    }
    const inCloud = (a, b) => live.some(s => smokeSegBlocks(a, b, s));   // (physics.js smoke volume, as the sim's sight test)
    const ok = XLINES.every(([e, tg]) => inCloud(e, tg));
    team.xCov = { key, ok };
    return ok;
  }
  // batch D, ctSiteHide (CT, Normal / Hard): the CT side of the closed cells. Where a written-off site's defenders / rotators used to walk to the spawn staging and wait there for the plant, they take a CLOSED
  // cell (hideCellsGen: sees the site floor, a small fan of approach points sees it) within 24 m of the site centre, crouched, watching the site: they pick people who come onto it (the planter first), are not
  // in view of a T the team saw / heard in the last 8 s, are 3 m apart (claimed in the team), and retake from there the moment the C4 is down. Returns a goal, or null (no table yet / no cell: the old fall-back).
  siteHideGoal(site) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!request(sim, 'hide:' + site, () => hideCellsGen(site)) || !HIDEC[site]) return null;
    const lostAt = team.lost[site];
    let H = this.shide;
    if (H && (H.site !== site || H.lostAt !== lostAt || t - H.t > 14 || !walkable(H.c.x, H.c.z))) { team.hideClaims && team.hideClaims.delete(H.key); H = this.shide = null; }
    if (!H) {
      const claims = team.hideClaims || (team.hideClaims = new Map()), ctr = center(SITES[site]);
      const th = team.recent(8).filter(c => c.id && dist2(c.x, c.z, ctr[0], ctr[1]) < 40 * MK);
      for (const [k, v] of claims) { const q = sim.players.get(v.id); if (!q || !q.alive || t - v.t > 30) claims.delete(k); }
      let best = null, bs = -Infinity; const rj = { far: 0, open: 0, taken: 0, seen: 0 };
      if (t < (this.shideFail || 0)) return null;   // (nothing found a moment ago: the old fall-back for now, no scan every tick)
      for (const c of HIDEC[site]) {
        const dC = dist2(c.x, c.z, ctr[0], ctr[1]), dMe = dist2(p.pos.x, p.pos.z, c.x, c.z);
        if (dC > 24 * MK || dMe > 26 * MK) { rj.far++; continue; }   // (explosive_fix1: 26 m, was 40: a rotator from the far side of the map ran through Mid into the Ts and died on the way in about half the picks)
        if (c.n > 0.5 * c.N) { rj.open++; continue; }
        let taken = false; for (const [, v] of claims) if (v.id !== p.id && dist2(v.x, v.z, c.x, c.z) < 3 * MK) { taken = true; break; }
        if (taken) { rj.taken++; continue; }
        let seen = false; for (const q of th) if (!wallBlocked([q.x, heightAt(q.x, q.z) + 1.62 * BK, q.z], [c.x, c.y + 1.0 * BK, c.z])) { seen = true; break; }
        if (seen) { rj.seen++; continue; }
        const sc = 3.2 * (1 - Math.min(1, c.spread / 110)) + 2 * (1 - c.n / Math.max(1, c.N)) - dMe / (14 * MK) - Math.abs(dC - 9 * MK) / (8 * MK) + Math.random() * 0.4;
        if (sc > bs) { bs = sc; best = c; }
      }
      if (!best || !findPath(p.pos.x, p.pos.z, best.x, best.z, p.pos.y)) { bump('siteHide.none'); for (const k in rj) if (rj[k]) bump('siteHide.rej.' + k, rj[k]); if (best) bump('siteHide.rej.nopath'); this.shideFail = t + 1.5; return null; }
      const key = best.x + ',' + best.z;
      claims.set(key, { id: p.id, x: best.x, z: best.z, t });
      H = this.shide = { site, lostAt, c: best, key, t };
      bump('siteHide.pick.' + site); bump('siteHide.fan', best.spread);
    }
    if (!H.arr && dist2(p.pos.x, p.pos.z, H.c.x, H.c.z) < 1.5) { H.arr = t; bump('siteHide.arrive'); }
    return { goal: [H.c.x, H.c.z], mode: 'hold', watch: [center(SITES[site])], tol: 0.7, crouch: true };
  }
  // ctHoldUp: see BOT_TUNING. The corner = the first point of the T's walk to us that we can see
  holdUp(role) {
    const p = this.p, team = this.team, sim = this.sim, t = sim.time, H = this.hu;
    if (!BOT_TUNING.ctHoldUp || !adv(this.sk)) return null;
    if (H) {
      if (t < team.jnGo[role.area]) { this.hu = null; return null; }   // (ctJoin: the group is going in)
      const q = sim.players.get(H.id);
      if (t < H.until && q && q.alive && p.hp > 25 && t - this.lastDamaged > 0.4 && !team.plantHeardNow() && !(this.enemy && this.visible && this.enemy.id !== H.id)) return { goal: H.at, mode: 'hold', watch: H.w, look: H.w[0], tol: 0.7 };
      this.hu = null; this.huAt = t + 3; return null;
    }
    if (t < this.huAt) return null;
    this.huAt = t + 0.12;
    if (this.holding || (this.enemy && this.visible) || this.throwing || this.utilGoal || role.roam || role.rush || t < team.jnGo[role.area] || p.hp <= 25 || Math.hypot(p.vel.x, p.vel.z) < 2 || team.plantHeardNow()) return null;
    let best = null, bd = 24;
    for (const c of team.recentEnemies(1.5)) {
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz), v = Math.hypot(c.vx || 0, c.vz || 0);
      if (d < 6 || d >= bd || Math.abs((c.y ?? p.pos.y) - p.pos.y) > 4 || v < 1.5 || (dx * c.vx + dz * c.vz) / (d * v) < 0.35) continue;
      bd = d; best = c;
    }
    if (!best) return null;
    this.huAt = t + 0.4;
    let y = standHeight(best.x, best.z, best.y), w = null, len = 0, a = [best.x, best.z];
    const eye = [p.pos.x, p.pos.y + eyeHeight(false), p.pos.z];
    for (const b of findPath(best.x, best.z, p.pos.x, p.pos.z, y, p.pos.y) || []) {
      len += dist2(a[0], a[1], b[0], b[1]); a = b; y = standHeight(b[0], b[1], y + 0.4);
      if (sim.los(eye, [b[0], y + 1.5 * BK, b[1]])) { w = [b[0], b[1], y]; break; }
    }
    if (!w || len < 1.5 || len > 22 || dist2(w[0], w[1], p.pos.x, p.pos.z) < 3.5) return null;   // (in view already, too far off, or he comes out right in front of us)
    this.hu = { id: best.id, at: [p.pos.x, p.pos.z], w: [w], until: t + 3 }; bump('holdUp');
    return { goal: this.hu.at, mode: 'hold', watch: this.hu.w, look: w, tol: 0.7 };
  }
  // ctLongSmoke: off to the nearer of the two places the smoke is thrown from (once, right from the start of the round)
  longSmoke(role) {
    const p = this.p, team = this.team, t = this.sim.time;
    if (this.sim.phase !== 'live') return;
    role.ls = false;
    if (t - this.sim.liveStart > 4 || !this.has('smokegrenade') || role.rotated || this.utilGoal || this.throwing || team.usedUtil('Long Doors:smoke', 14)) return;
    const l = LONG_SMOKES.slice().sort((a, b) => dist2(p.pos.x, p.pos.z, ...a.from) - dist2(p.pos.x, p.pos.z, ...b.from))[0];
    team.markUtil('Long Doors:smoke'); bump('longSmoke.go');
    this.setupGo({ l, id2: 'smokegrenade', tries: 0, done: null, at: 0, key: 'Long Doors:smoke', why: 'CT long smoke', until: t + 9 });
  }
  // ctJoin: the wait outside a site the Ts are on (TeamBrain.joinEval), eyes on the way in; null once the group goes
  joinGoal(role) {
    const J = this.team.jn[role.area], g = J && !J.go && J.G.get(this.p.id);
    return g ? { goal: g.pt, mode: 'hold', watch: g.w, tol: 0.6 } : null;
  }
  // ...and what it throws from there: an HE or an incendiary from a retake lineup (SETUPS.R) within 7 m, onto a T seen or heard on the site in the last 3 s
  joinUtil(site) {
    const p = this.p, team = this.team, t = this.sim.time, J = team.jn[site], g = J && J.G.get(p.id);
    if (!g || !g.at || !SETUPS.R || this.utilGoal || this.throwing || t < (this.rtuAt || 0) || (this.enemy && this.visible) || !(this.has('hegrenade') || this.has('incgrenade'))) return false;
    this.rtuAt = t + 0.4;
    const hot = [...team.recentEnemies(3)].filter(c => dist2(c.x, c.z, p.pos.x, p.pos.z) > 7);
    if (!hot.length) return false;
    let best = null, bs = 0;
    for (const key in SETUPS.R) if (key[0] === site) for (const l of SETUPS.R[key].list) {
      const id = l.k === 'fire' ? 'incgrenade' : l.k === 'he' ? 'hegrenade' : null, d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]);
      if (!id || !this.has(id) || d > 7 || Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) > 2) continue;
      const n = hot.filter(c => dist2(c.x, c.z, l.end[0], l.end[2]) < 4.5).length;
      if (!n || team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, l.end[0], l.end[2]) < 6) || (l.k === 'fire' && this.fireTargetVeto([l.end[0], l.end[2]], true))) continue;
      const s = l.s * n * (1 - d / 12);
      if (s > bs && pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], l.from) < d * 1.6 + 2) { bs = s; best = { l, id, d }; }
    }
    if (!best) return false;
    this.rtuStart(best.l, best.id, best.d, { why: 'CT join ' + best.l.k }); bump('join.util.' + best.l.k);
    return true;
  }
  // falling back from a lost site: rotators at once, the site's own defenders after fbDelay (fallback 'smart'). A visible
  // enemy is still fought first (turning away from a duel only gets shot in the back: tried, CT win 0.28 -> 0.19); the
  // bot heads for the fall-back spot as soon as that fight is over or the line of sight breaks.
  fallingBack(role) {
    const lostAt = role && this.team.lost[role.area], FB = BOT_TUNING.fallback;
    // (batch C, ctHoldSites) the last CT body of a written-off site stays on it (the defenders were outnumbered, but the site is not walked out of for free): it keeps its angle; the others fall back
    if (lostAt && BOT_TUNING.ctHoldSites && this.sk.tac >= 1 && !role.rotated && !this.team.otherOnSite(role.area, this.p, null)) { if (!this.holdLast) { this.holdLast = true; bump('hold.lastBody'); } return false; }
    this.holdLast = false;
    return !!lostAt && (FB === 'all' || ((FB === 'rotators' || FB === 'smart') && role.rotated) || (FB === 'smart' && this.sim.time - lostAt > this.fbDelay));
  }
  // ---- bot rework run 3: pistol Mid, T eco group, CT roam (the per-bot side; the team side is in TeamBrain) --------------------------------
  // the pistol-round Mid 5v5: stand on this slot's spot of the current stage, watching Mid
  pmGoal(slot) {
    const team = this.team, spot = team.pmSpot(slot), D = (TACTICS.pistolMid || {})[team.team];
    if (!spot || !D) return null;
    const he = this.heCell();
    if (he) return { goal: he, mode: 'hold', watch: D.watch, tol: 0.6 };
    return { goal: spot, mode: 'hold', watch: D.watch, tol: 1.2 };
  }
  // T eco group: the front bot waits (<= 4 s per stop: after each via-point and at the end of the route, before the site) until 80% of the
  // group is within 6 m. Returns true while waiting.
  ecoWait(role, via) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    { const H = team.hit; if (H && H.go && H.live === sim.liveStart && H.site === team.siteT() && H.ids.has(p.id)) return false; }   // (gathered at the stage already: in on the pop)
    if (t - sim.liveStart > 80 || this.urgent() || (this.enemy && this.visible) || t - this.lastDamaged < 3) return false;
    const IT = BOT_TUNING.idleT;
    // (idleT: no regrouping on the spawn patch itself - the group IS there; the wait starts once the front bot is 7.5 m out - and none after a release)
    if (IT && (this.noWait || (this.homePos && dist2(p.pos.x, p.pos.z, this.homePos[0], this.homePos[1]) < 7.5 * MK))) return false;
    // (idleT: a mate in the middle of the railing jump is going its own way: not waited for)
    const mates = team.members().filter(q => q !== p && (team.roles.get(q.id) || {}).eco && !(IT && q.brain.rj));
    if (!mates.length) return false;
    const key = via ? via[0] + ',' + via[1] : 'end';
    if (this.ecoDone === key) return false;
    const S = SITES[team.siteT()], T = via || center(S), dMe = dist2(p.pos.x, p.pos.z, T[0], T[1]);
    if (mates.some(q => dist2(q.pos.x, q.pos.z, T[0], T[1]) < dMe - 1)) return false;   // not in front: keeps walking
    const near = mates.filter(q => dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 6 * MK).length;
    if (near >= Math.ceil(mates.length * 0.8)) { this.ecoDone = key; return false; }
    if (this.ecoKey !== key) { this.ecoKey = key; this.ecoAt = t; bump('ecoGroup.wait'); if (IT) { let dB = Infinity; for (const q of mates) dB = Math.min(dB, dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z)); this.ecoSt = { near, dB }; } }
    if (t - this.ecoAt > 4 * TK) { this.ecoDone = key; bump('ecoGroup.waitTimeout'); return false; }
    // (idleT: nobody is closing in after 1.5 s - the mates are busy elsewhere or went another way: the wait is over)
    if (IT && this.ecoSt && t - this.ecoAt > 1.5) {
      let dB = Infinity; for (const q of mates) dB = Math.min(dB, dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z));
      if (near <= this.ecoSt.near && dB > this.ecoSt.dB - 1) { this.ecoDone = key; bump('ecoGroup.waitStale'); return false; }
    }
    return true;
  }
  // The squad leader advances the sweep after clearing the current leg and waiting for the others.
  roamGoal(role) {
    const R = role.roam, G = R.g, p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!team.roam || team.roam.ended) { role.roam = null; return null; }
    const gv = gunValue(p.inv[1]);
    if (R.gv >= 0 && gv > R.gv + 0.25) bump('ctRoam.pick');
    R.gv = gv;
    const live = G.ids.map(id => sim.players.get(id)).filter(q => q?.alive);
    const legs = G.legs, n = legs.length, L = G.cover?.leg || legs[G.i], pos = R.slot % 2 === 0 ? L.pos : L.alt;
    const distance = dist2(p.pos.x, p.pos.z, pos[0], pos[1]);
    if (!G.cover && n > 1 && p === live[0]) {
      if (distance < 2.4 && !G.at) { G.at = t; G.dwell = rnd(1.5, 3.5) / (pace(this.sk).peekRate >= 1.4 ? 1.3 : 1); }
      if (G.at && t - G.at > G.dwell) {
        const lag = live.some(q => {
          const mate = team.roles.get(q.id).roam.slot % 2 === 0 ? L.pos : L.alt;
          return dist2(q.pos.x, q.pos.z, mate[0], mate[1]) > 6 * MK;
        });
        const fight = live.some(q => t - q.brain.lastSeen < 2.5 || t - q.brain.lastDamaged < 3);
        if (!fight && (!lag || t - G.at > G.dwell + 4 * TK)) {
          G.i += G.dir;
          if (G.i >= n || G.i < 0) { G.dir = -G.dir; G.i += 2 * G.dir; }
          G.at = 0; bump('ctRoam.legs');
        }
      }
    }
    const separated = live.some(q => dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) > 8 * MK &&
      dist2(q.pos.x, q.pos.z, pos[0], pos[1]) > distance + 5 * MK);
    return { goal: pos, mode: 'hold', watch: L.watch, tol: L.tol ?? 1.6, spd: separated ? 0.65 : undefined };
  }

  // CT group play (TACTICS.rush.CT): stand on the play's spot with the group; a push ends some seconds after its fight
  // (or when its time is up / we're hurt), then it is back to the normal post
  rushGoal(role) {
    const R = role.rush, p = this.p, t = this.sim.time;
    if (R.kind === 'pm') { const o = this.team.pm && !this.team.pm.done ? this.pmGoal(R.slot) : null; if (!o) role.rush = null; return o; }   // (run 3: the pistol-round Mid 5v5)
    if (R.kind === 'push') {
      if (this.lastSeen > R.t0 && !R.fought) R.fought = t;
      if (t > R.until || p.hp <= 30 || (R.fought && t - this.lastSeen > 5 && t - R.fought > 5)) { role.rush = null; stat('rushEnd'); return null; }
    }
    return { goal: R.pos, mode: 'hold', watch: R.watch, tol: 1.2 };
  }
  knowsDefuse(bomb) {
    if (this.sk.tac < 1) return !!bomb.defuser;
    const t = this.sim.time;
    if (bomb.defuser && this.visible && this.enemy?.id === bomb.defuser) return true;
    const heard = this.team.defuseHeard;
    if (!heard || heard.bomb !== bomb || t - heard.at > this.sim.cfg.defuseTime) return false;
    const p = this.p, eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    if (!bomb.defuser && t - heard.at > 0.6 && this.sim.los(eye, [bomb.x, bomb.y + 0.6, bomb.z])) {
      const [yaw] = anglesFromDir(bomb.x - eye[0], bomb.y + 0.6 - eye[1], bomb.z - eye[2]);
      if (Math.abs(wrapAngle(yaw - p.yaw)) < this.sk.fov) return false;
    }
    return true;
  }

  // Post-plant (T): hold a spot from TACTICS.postPlantT that hides the body from most retake lanes, spread over
  // different angles for a crossfire (teammates claim spots, never two within 2.5 m), pre-aimed at head height on the
  // watched entries (or on the bomb from a fully hidden spot). Moves after a kill, when its lanes are smoked or after
  // being flashed; once the defuse starts and the bomb is out of view it goes to contest it.
  postPlant(bomb) {
    const p = this.p, sim = this.sim, t = sim.time, site = bomb.site;
    if (!this.ppList(site).length || !LANES[site]) return null;
    const contest = this.knowsDefuse(bomb);
    if (contest && t - this.lastSeen > 0.5) {
      const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], dB = dist2(p.pos.x, p.pos.z, bomb.x, bomb.z);
      const bp = [bomb.x, bomb.y + 0.8, bomb.z];
      const ammo = [1, 2].some(s => p.inv[s] && p.inv[s].mag + p.inv[s].reserve > 0);
      if (ammo && !wallBlocked(eye, bp) && sim.smokeBlocks(eye, bp) && dB < 25 * MK) {   // the defuser is in the smoke: spray it
        this.ppSpray = { x: bp[0], y: bp[1], z: bp[2] };
        return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[bomb.x, bomb.z]], aimH: 0.6, tol: 50 };
      }
      if (!sim.los(eye, bp)) { this.ppContest = true; return { goal: [bomb.x, bomb.z], mode: 'hold', watch: [[bomb.x, bomb.z]], aimH: 1.1, tol: 3.5 }; }
      // moved up to see the defuse: stay right there (going back to the spot would lose the bomb again)
      if (this.ppContest || (this.saving && this.saveKind === 'post')) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[bomb.x, bomb.z]], aimH: 1.1, tol: 50 };   // (or backed out of the blast with the bomb in view)
    } else this.ppContest = 0;
    let S = this.ppSpot;
    if (S && this.ppFor && this.ppFor !== bomb) {   // (claimed while covering the plant: still good for where the bomb really is?)
      this.ppFor = bomb;
      if (this.ppCheck(S, bomb) === null) { this.team.ppClaims.delete(S); this.ppSpot = S = null; this.ppRepo = 0; }
    }
    const div = this.ppDivOn(site), left = bomb.explodeAt - t;
    if (div && S) {
      const team = this.team;
      // a far spot is only held while another T is near the bomb (the defuse must be contestable): else a near spot
      if (S.role === 'far' && !this.nearKeeper(bomb, 16 * MK)) { team.ppClaims.delete(S); this.ppSpot = S = null; this.ppRepo = 0; this.ppFarBan = t + 8; stat('pp_farNear'); }   // (and no new far spot for 8 s: no release / re-pick every tick)
      // a 'time' T (a fifth of them) goes to a safe late position 30 s before the blast, while at least two other Ts stay
      else if (this.ppStyle === 'time' && !this.ppLate && left < 30 && left > RETREAT_T + 6 && !contest && S.role !== 'time' && team.members(false).length >= 3 && !this.ctNearBomb(bomb, 16 * MK)) {
        this.ppLate = true;
        const keep = S; team.ppClaims.delete(keep); this.ppPick(bomb, keep, true);
        if (this.ppSpot) bump('ppDiv.time'); else { this.ppSpot = S = keep; team.ppClaims.set(keep, p.id); }
        S = this.ppSpot; this.ppRepo = t + 2;
      }
    }
    if (S && this.ppMoves < 3 && !this.visible && t - this.lastSeen > 0.8 && S.role !== 'time') {
      const news = BOT_TUNING.tPlantMemory || BOT_TUNING.tPlantHide ? this.ppNews(S, bomb) : null;   // (batch D: a threat behind us / worse numbers; the 5 s spacing only holds back the old reasons)
      const why = t <= this.ppRepo ? (news === 'thr' ? news : null)
        : this.ppKill > this.ppAt + 0.5 && t - this.ppKill > 0.6 ? 'kill' : this.ppSmoked(S, site) ? 'smoke'
        : p.flashUntil > this.ppAt + 0.3 && t > p.flashUntil ? 'flash' : news;
      if (why) { this.ppMoves++; stat('pp_' + why); bump('tpm.repick.' + why); this.ppPick(bomb, S); S = this.ppSpot; }
    }
    if (!S) { if (t < this.ppRepo) return null; this.ppPick(bomb, null); S = this.ppSpot; }
    if (!S) return null;
    if (div && S.role !== 'peek' && S.role !== 'hide' && this.ppStyle === 'peek' && !contest) { const pk = this.ppPeekGoal(S, bomb); if (pk) return pk; }
    const C = this.ppConceal(S, bomb), pos = C.pos;   // (the exact point that hides the whole body from the lanes it doesn't watch)
    const eye = [pos[0], heightAt(pos[0], pos[1]) + eyeHeight(!!S.crouch), pos[1]];
    if (!contest) { const pb = this.ppProbeGoal(S, bomb); if (pb) return pb; }
    if (this.sk.post && !contest) { const w = this.ppWatch(S, bomb); if (w) return { goal: pos, mode: 'hold', lanes: null, covered: null, watch: w, aimH: 1.45 * BK, tol: 0.6, quiet: t < this.ppQuiet, crouch: S.crouch, hide: C.hide, precise: !!C.hide.length }; }
    let lanes = S.watch.map(w => laneBy(site, w)).filter(L => L && !sim.smokeBlocks(eye, [L.edge[0], heightAt(L.edge[0], L.edge[1]) + 1.6 * BK, L.edge[1]])).sort((a, b) => b.ctIn - a.ctIn);
    // (batch C, tPostFocus) the lane nearest to the freshest CT mark (a retaker seen coming in, or the last CT held on the site) is the one watched first
    if (BOT_TUNING.tPostFocus && this.sk.tac >= 1 && lanes.length > 1 && !contest) {
      let m = null; for (const k of this.team.marks(0.3)) if (!m || k.t > m.t) m = k;
      if (m) { const d = (L) => dist2(L.edge[0], L.edge[1], m.x, m.z); let near = lanes[0]; for (const L of lanes) if (d(L) < d(near)) near = L; if (near !== lanes[0] && d(near) < 20 * MK) { lanes = [near].concat(lanes.filter(x => x !== near)); bump('tpf.laneFirst'); } }
    }
    // (batch D, tPlantMemory) the lane the remembered CT's way enters the site by is watched first - added when the spot does not list it but its eye sees it (never a back to the threat)
    if (BOT_TUNING.tPlantMemory && this.sk.tac >= 1 && !contest && S.role !== 'hide') {
      const TH = this.team.thrCtx(bomb), EL = TH && TH.R.entry ? laneBy(site, TH.R.entry) : null;
      if (EL) {
        const i = lanes.indexOf(EL);
        if (i > 0) { lanes.splice(i, 1); lanes.unshift(EL); bump('tpm.laneFirst'); }
        else if (i < 0 && !sim.smokeBlocks(eye, [EL.edge[0], heightAt(EL.edge[0], EL.edge[1]) + 1.6 * BK, EL.edge[1]]) && laneSeen(EL, pos[0], pos[1], !!S.crouch)) { lanes.unshift(EL); bump('tpm.laneAdd'); }
      }
    }
    return { goal: pos, mode: 'hold', lanes: contest ? [] : lanes, covered: null, watch: [[bomb.x, bomb.z]], aimH: 1.1, tol: 0.6, crouch: S.crouch, hide: C.hide, precise: !!C.hide.length };   // (a defuse on: eyes on the bomb)
  }
  // Post-plant swing (T, Normal and up): with more Ts than CTs, a CT the team knows about who fights a mate, has just killed one or is at the site is not waited for on the spots one by one: the two nearest
  // free Ts go for him together (team.ppSw: one pair at a time), each to the nearest point with a view of him, from two sides when there is a choice; the nearer one waits up to 2 s for the other. The
  // others keep their spots, and a defuse the team knows of comes first (postPlant).
  ppSwingGoal(bomb) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!BOT_TUNING.ppSwing || !adv(this.sk)) return null;
    let G = team.ppSw;
    const end = () => { team.ppSw = null; team.ppSwNext = t + 1; return null; };
    if (G && (G.bomb !== bomb || t > G.until || !sim.players.get(G.id)?.alive)) { end(); G = null; }
    if (this.saving || this.knowsDefuse(bomb) || bomb.explodeAt - t < RETREAT_T + 3) return null;
    const fights = (q, id) => !!(q.brain && q.brain.visible && q.brain.enemy && q.brain.enemy.id === id);
    if (G) {
      if (!G.pts.has(p.id)) return null;
      const mem = team.members(false), c = [...team.recentEnemies(3)].find(o => o.id === G.id), m = mem.find(q => q !== p && G.pts.has(q.id)), help = mem.some(q => q !== p && fights(q, G.id));
      if (!c && t - G.ct > 3) return end();
      if (!help && ((!m && !G.solo) || mem.length < team.aliveEnemies())) return end();   // (alone, or no longer more than they are)
      if (c && c.t > G.ct) {
        G.ct = c.t;
        if (dist2(c.x, c.z, G.K[0], G.K[1]) > 3 * MK && t - G.at > 0.8) { G.K = [c.x, c.z, c.y]; G.at = t; for (const id of [...G.pts.keys()]) { const q = sim.players.get(id); if (q && q.alive) G.pts.set(id, this.ppSwingPt(q, c, G)); } if ([...G.pts.values()].some(v => !v)) return end(); }
      }
      let pt = G.pts.get(p.id);
      const d = dist2(p.pos.x, p.pos.z, pt[0], pt[1]);
      if (!G.go) {
        const o = m && G.pts.get(m.id), dm = o ? dist2(m.pos.x, m.pos.z, o[0], o[1]) : 0;
        if (help || !m || t - G.t0 > Math.min(5, 1 + (dm - d) / (6 * MOVE)) || Math.abs(d - dm) < 2) G.go = t;   // (the nearer one holds, aimed at the place, while the other closes in)
        else if (d < dm) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [G.K], look: G.K, tol: 50 };
      }
      if (d < 1 && G.go && t - Math.max(G.at, G.go) > 1.6) G.pts.set(p.id, pt = G.K);   // (he is not where he was: on to that place)
      return { goal: pt, gy: pt[2], mode: 'hold', watch: [G.K], look: G.K, tol: 0.6 };
    }
    if (t < (team.ppSwNext || 0)) return null;
    team.ppSwNext = t + 0.2;
    const mem = team.members(false), nT = mem.length, nCT = team.aliveEnemies(), C = [...team.recentEnemies(3)], kl = team.ppKiller;
    if (nT < 2 || nT <= nCT || !C.length) return null;
    const free = mem.filter(q => { const b = q.brain; return b && adv(b.sk) && q.hp > 35 && !b.saving && !b.visible && !b.throwing && !q.reloadEnd && !b.offAngle && !b.ppk && !(b.trade && b.trade.st); });
    let best = null, bs = Infinity, two = null;
    for (const c of C) {
      if (!walkable(c.x, c.z)) continue;
      const near = dist2(c.x, c.z, bomb.x, bomb.z) < 16 * MK, kill = !!(kl && kl.id === c.id && t - kl.t < 4), help = mem.some(q => fights(q, c.id));
      if (!near && !help && !kill) continue;
      if (nT < nCT + 2 && C.some(o => o !== c && dist2(o.x, o.z, c.x, c.z) < 10 * MK)) continue;   // (two of them together: only with two more of us)
      const L = free.map(q => [dist2(q.pos.x, q.pos.z, c.x, c.z), q]).filter(e => e[0] < (kill || near ? 45 : 26) * MK).sort((a, b) => a[0] - b[0] + (sniperOf(a[1]) - sniperOf(b[1])) * 60)   // (a sniper only when there is no other)
       .slice(0, nT - nCT >= 3 ? 3 : 2);
      if (!L.length || (L.length < 2 && !help && !(kill && t - kl.t < 2.5 && L[0][0] < 20 * MK && L[0][1].hp > 50))) continue;   // (alone: only to help, or to trade at once from close by)
      if (!near && nCT > 1 && !mem.some(q => !L.some(e => e[1] === q) && dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) < 22 * MK)) continue;   // (away from the C4: somebody stays with it)
      if (L[0][0] < bs) { bs = L[0][0]; best = c; two = L.map(e => e[1]); }
    }
    if (!best) return null;
    G = { bomb, id: best.id, K: [best.x, best.z, best.y], ct: best.t, at: t, t0: t, go: 0, until: t + 9 * TK, solo: two.length < 2, pts: new Map() };
    for (const q of two) { const pt = this.ppSwingPt(q, best, G); if (!pt) return null; G.pts.set(q.id, pt); }
    team.ppSw = G;
    bump('ppSwing'); if (two.length > 1) bump('ppSwing.pair');
    return G.pts.has(p.id) ? { goal: G.pts.get(p.id), gy: G.pts.get(p.id)[2], mode: 'hold', watch: [G.K], look: G.K, tol: 0.6 } : null;
  }
  // the nearest point (straight walk) from which q has a view of the CT's place, on another side than the partner's; none: the place itself; null: only a smoke is in the way
  ppSwingPt(q, c, G) {
    const K = [c.x, standHeight(c.x, c.z, c.y) + 1.45 * BK, c.z], P = q.pos;
    let o = null, best = null, bs = Infinity, sm = false;
    for (const [id, v] of G.pts) if (id !== q.id && v) o = v;
    const at = (x, z, r) => {
      if (dist2(x, z, c.x, c.z) < 4) return;
      const sc = r + (o && Math.abs(wrapAngle(yawTo(c.x, c.z, x, z) - yawTo(c.x, c.z, o[0], o[1]))) < 0.6 ? 2.5 : 0);
      if (sc >= bs || !walkable(x, z)) return;
      const y = r ? standHeight(x, z, P.y) : P.y, eye = [x, y + 1.62 * BK, z];
      if (Math.abs(y - P.y) > 1.5 || (r && !lineWalkable(P.x, P.z, x, z)) || wallBlocked(eye, K)) return;
      if (this.sim.smokeBlocks(eye, K)) { sm = true; return; }
      bs = sc; best = [x, z, y];
    };
    at(P.x, P.z, 0);
    for (const r of [1.5, 3, 5, 7.5]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; at(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, r); }
    return best || (sm ? null : [c.x, c.z, c.y]);
  }
  // Post-plant pick (T): with the advantage (two players up, or a CT the team knows to be on its own and no fewer Ts than
  // CTs) one T at a time leaves its spot to hunt a CT the team has fresh intel on (seen / heard in the last 3 s: a lone
  // CT, or one rotating through a lane, at its predicted position) - walking the last metres, pre-aimed. Never the last T,
  // not without a teammate near the bomb, not with a CT known close to it, not hurt, not with a sniper, not late (it is
  // back on its spot well before the retreat). Ends after the fight, when the intel runs dry or the time is up, on a
  // defuse or a CT near the bomb; then back to the post-plant spot (still claimed).
  ppPickGoal(bomb) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, left = bomb.explodeAt - t;
    const contest = this.knowsDefuse(bomb);
    let K = this.ppk;
    if (K) {
      const q = sim.players.get(K.id), su = team.suspects().find(o => o.id === K.id);
      if (su && su.t > K.ct) { K.goal = [su.x, su.z]; K.ct = su.t; }
      const dG = dist2(p.pos.x, p.pos.z, K.goal[0], K.goal[1]);
      const guard = this.bombGuard(bomb);   // (the teammate keeping the bomb died or left)
      const why = !q || !q.alive ? 'gone' : contest ? 'defuse' : !guard ? 'guard' : t - K.ct > 3.5 && dG > 4 ? 'stale' : left < RETREAT_T + 5 * TK ? 'time' : p.hp < 40 ? 'hurt' : t > K.until ? 'timeout'
        : this.lastSeen > K.t0 && !this.visible && t - this.lastSeen > 2 ? 'fought' : dG < 2 && t - K.ct > 1.5 ? 'empty' : this.ctNearBomb(bomb, 12 * MK) ? 'bomb' : null;
      if (why) { stat('ppk_end_' + why); this.ppk = null; if (team.ppPicker === p.id) team.ppPicker = 0; return null; }
      return { goal: K.goal, mode: 'hold', watch: [K.goal], look: K.goal, tol: 1.5, walk: dG < 12 };
    }
    if (!BOT_TUNING.ppPicks || !this.tacRoll || t < this.ppkNext || contest || left < RETREAT_T + 12 * TK || p.hp < 60 || this.saving || p.c4) return null;
    this.ppkNext = t + rnd(1.2, 2);
    if (team.ppPicker) { const o = sim.players.get(team.ppPicker); if (o && o.alive && o.brain && o.brain.ppk) return null; team.ppPicker = 0; }
    const W = WEAPONS[sim.curWeaponId(p)], W1 = p.inv[1] && WEAPONS[p.inv[1].id];
    if (!W || W.melee || W.type === 'sniper' || (W1 && W1.type === 'sniper')) return null;
    const mates = team.members(false), nT = mates.length, nCT = team.aliveEnemies();
    if (nT < 2 || nT < nCT || !this.bombGuard(bomb) || this.ctNearBomb(bomb, 14 * MK)) return null;
    const sus = team.suspects().filter(o => t - o.t < 3 && o.conf > 0.35);
    let best = null, bs = Infinity;
    for (const o of sus) {
      const d = dist2(p.pos.x, p.pos.z, o.x, o.z);
      if (d < 7 || d > 30 * MK || dist2(o.x, o.z, bomb.x, bomb.z) > 45 * MK || !walkable(o.x, o.z)) continue;
      const lone = !sus.some(u => u !== o && dist2(u.x, u.z, o.x, o.z) < 12 * MK);
      if (!(nT - nCT >= 2 || lone)) continue;
      // nearest wins, a lone CT first; a teammate already closer to it takes it
      if (mates.some(q => q !== p && q.brain && dist2(q.pos.x, q.pos.z, o.x, o.z) < d - 4)) continue;
      const sc = d - (lone ? 6 : 0);
      if (sc < bs) { bs = sc; best = o; }
    }
    if (!best || Math.random() > this.sk.ppk) return null;
    this.ppk = { id: best.id, goal: [best.x, best.z], ct: best.t, t0: t, until: t + rnd(7, 10) * TK };
    team.ppPicker = p.id; stat('ppk_start'); stat(nT - nCT >= 2 ? 'ppk_adv' : 'ppk_lone');
    return { goal: this.ppk.goal, mode: 'hold', watch: [this.ppk.goal], look: this.ppk.goal, tol: 1.5 };
  }
  // run 4: a T (not this one) that really keeps the bomb: alive within 16 m of it and not out on a pick (the one 'near' test of the far-spot rules)
  nearKeeper(bomb, r) {
    for (const q of this.team.members(false)) { if (q === this.p || dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) >= (r || 16 * MK)) continue; const B = q.brain; if (!B || !B.ppk) return q; }
    return null;
  }
  // ppDeny: the utility left after the plant buys clock. CTs seen / heard coming up to an entry of the site: a molotov in that entry (7 s they wait or burn), then an HE where the nearest of them
  // will be. One thing per entry at a time; thrown from the spot, never with an enemy in view.
  ppDeny(bomb) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, has = (id) => p.nades[id] > 0;
    this.ppdAt = t + 0.35;
    if (t - this.lastSeen < 0.6 || bomb.explodeAt - t < RETREAT_T - 3 || this.knowsDefuse(bomb) || !(has('molotov') || has('hegrenade'))) return false;
    const cs = []; for (const [id, c] of team.known) { const q = sim.players.get(id); if (q && q.alive && t - c.t < 2 && c.kind !== 'c4') cs.push([c.x + (c.vx || 0) * 1.2, c.z + (c.vz || 0) * 1.2, c]); }
    if (!cs.length) return false;
    const clear = (x, z, r) => !team.members(false).some(q => dist2(q.pos.x, q.pos.z, x, z) < r);
    for (const L of LANES[bomb.site] || []) {
      if (!(L.ctIn > 0)) continue;
      const U = ((TACTICS.plantUtil || {})[bomb.site] || []).find(u => u.lane === L.name), f = U ? U.fire : L.edge, d = dist2(f[0], f[1], p.pos.x, p.pos.z);
      const on = cs.filter(c => dist2(c[0], c[1], f[0], f[1]) < 9 * MK && dist2(c[0], c[1], bomb.x, bomb.z) > 5);
      if (!on.length || d < 6 || d > 30) continue;
      const k = 'ppd:' + L.name, tg = (x, z, dy = 0) => ({ x, y: heightAt(x, z) + dy, z });
      const burning = sim.fires.some(o => dist2(o.x, o.z, f[0], f[1]) < 4), smoked = sim.smokes.some(s => dist2(s.x, s.z, f[0], f[1]) < NADE.smokeRadius + 1);
      if (has('molotov') && !burning && !smoked && !team.usedUtil(k + ':f', 7) && clear(f[0], f[1], 4.5) && this.startThrow('molotov', tg(f[0], f[1]), 'T post deny molly')) { team.markUtil(k + ':f'); bump('pp2.deny.fire'); return true; }
      const c = on[0];
      if (has('hegrenade') && !team.usedUtil(k + ':h', 1.5) && walkable(c[0], c[1]) && dist2(c[0], c[1], p.pos.x, p.pos.z) > 7 && clear(c[0], c[1], 6) && this.startThrow('hegrenade', tg(c[0], c[1]), 'T post deny HE')) { team.markUtil(k + ':h'); bump('pp2.deny.he'); return true; }
    }
    this.nadeCd = Math.min(this.nadeCd, t + 0.5);   // (no line from here now: the usual 1.5 s pause would miss the next chance)
    return false;
  }
  // another T keeps the bomb: alive within 22 m of it and not out on a pick / a long trade itself
  bombGuard(bomb) {
    for (const q of this.team.members(false)) {
      if (q === this.p || dist2(q.pos.x, q.pos.z, bomb.x, bomb.z) >= 22 * MK) continue;
      const B = q.brain;
      if (!B || !(B.ppk || (B.trade && B.trade.pk))) return true;
    }
    return false;
  }
  // a CT the team knows (fresh intel) within r of the bomb
  ctNearBomb(bomb, r) {
    const t = this.sim.time;
    for (const [id, c] of this.team.known) { const q = this.sim.players.get(id); if (q && q.alive && t - c.t < 3 && dist2(c.x, c.z, bomb.x, bomb.z) < r) return true; }
    if (BOT_TUNING.tMemory && this.sk.tac >= 1 && this.p.team === 'T') for (const m of this.team.marks(0.5)) if (dist2(m.x, m.z, bomb.x, bomb.z) < r) return true;   // (misc 3)
    return false;
  }
  // take the best free post-plant spot (cur: the one being left, a re-position stays within 16 m)
  // (run 3, ppDiverse, Normal / Hard on a site with TACTICS.postPlantLoc: the spots carry an area tag (Long, Pit, Short, Ramp, CT road, Goose, Default, ...),
  // a role (hold / far: outside the site, covers an approach from the side; time: a safe late position), plantNear (the plant locations they suit) and
  // maxD; the pick favours the plant location, areas no teammate holds and this bot's own per-round area preference, and a far spot is only taken while
  // another T holds a spot near the bomb, so the defuse can always be contested. late = the 'time' pick: only time spots.)
  ppPick(bomb, cur, late) {
    const p = this.p, team = this.team, site = bomb.site, claims = team.ppClaims;
    for (const [s, id] of claims) { const q = this.sim.players.get(id); if (id === p.id || !q || !q.alive) claims.delete(s); }
    // (batch D) the numbers decide the stance (tPlantHide: an outnumbered T takes a closed cell), the remembered CT threat scores every spot by its view of that CT's way to the C4 (tPlantMemory)
    const stn = this.sk.tac >= 1 && (BOT_TUNING.tPlantHide || BOT_TUNING.tPlantSpread) ? team.ppStance() : 'spread';
    this.ppStn = stn;
    const TH = this.sk.tac >= 1 && BOT_TUNING.tPlantMemory ? team.thrCtx(bomb) : null;
    if (BOT_TUNING.tPlantHide && this.sk.tac >= 1 && !late && stn !== 'spread') {
      if (this.hidePick(bomb, cur, stn, TH)) return;
      if (cur && cur.hc && this.hideSees(cur.hc, bomb)) { this.ppSpot = cur; claims.set(cur, p.id); this.ppAt = this.sim.time; this.ppRepo = this.sim.time + 5; bump('tph.keep'); return; }   // (no better closed cell: stay in this one, never swap it for an exposed table spot)
    }
    const mine = [...claims.keys()], watched = new Set();
    for (const s of mine) for (const w of s.watch) watched.add(w);
    const div = this.ppDivOn(site);
    const t = this.sim.time;
    let loc = null, nearHeld = 0, farHeld = 0, areas = null, aliveT = 0;
    if (div) {
      loc = ppLoc(bomb); areas = new Map(); aliveT = team.members(false).length;
      for (const s of mine) { const a = s.area || s.name; areas.set(a, (areas.get(a) || 0) + 1); if (s.role === 'far') farHeld++; else { const hq = this.sim.players.get(claims.get(s)); if (hq && hq !== p && hq.alive && dist2(hq.pos.x, hq.pos.z, bomb.x, bomb.z) < 16 * MK && !(hq.brain && hq.brain.ppk)) nearHeld++; } }
      if (!this.ppStyle) { const x = Math.random(); this.ppStyle = x < 0.55 ? 'hold' : x < 0.8 ? 'peek' : 'time'; bump('ppDiv.style.' + this.ppStyle); }
      // (batch D, tPlantSpread) with the Ts ahead one healthy T takes the forward (peek) spot when no mate does: a lurk-trade / off-angle position
      if (BOT_TUNING.tPlantSpread && this.sk.tac >= 1 && stn === 'spread' && !this.tpsSet && aliveT >= 2) {
        this.tpsSet = true;
        if (this.ppStyle !== 'peek' && p.hp >= 70 && !p.c4 && !team.members().some(q => q !== p && q.brain && q.brain.ppStyle === 'peek')) { this.ppStyle = 'peek'; bump('tps.peek'); }
      }
      // (batch C, clutchT) the last T on a planted bomb holds the plant: no jiggle-peeking spot (an exposed angle), no safe late position
      if (BOT_TUNING.clutchT && this.sk.tac >= 1 && this.ppStyle !== 'hold' && team.members(false).length === 1) { this.ppStyle = 'hold'; bump('clutch.t.hold'); }
    }
    let best = null, bs = -Infinity;
    for (const s of this.ppList(site)) {
      if (s === cur || claims.has(s) || this.ppBan.has(s) || mine.some(o => dist2(o.pos[0], o.pos[1], s.pos[0], s.pos[1]) < 2.5 * MK)) continue;
      if (div) {
        if ((s.role === 'time') !== !!late) continue;
        if (s.role === 'peek' && this.ppStyle !== 'peek') continue;   // (an exposed spot: only for a bot that jiggles)
        if (s.role === 'far' && (nearHeld < 1 + (farHeld >= 1 ? 1 : 0) || aliveT < 3 || farHeld >= (BOT_TUNING.ppView && adv(this.sk) ? 1 : 2) || t < this.ppFarBan)) continue;   // (the bomb is never left without a T near it, one near keeper per far holder, at most two far holders)
      }
      const v = this.ppCheck(s, bomb);
      if (!v) continue;
      if (this.sk.post && !(this.ppAims(s, bomb) || { list: [] }).list.length) continue;   // (sees no way in)
      const dMe = dist2(p.pos.x, p.pos.z, s.pos[0], s.pos[1]);
      if (cur && dMe > (late ? 60 : 16) * MK) continue;
      const farWalk = div && (s.role === 'far' || s.role === 'time') ? Math.max(0, dMe - 25 * MK) : dMe;   // (a far spot: the walk counts only beyond 25 m)
      let sc = v + s.watch.reduce((a, w) => a + (watched.has(w) ? 0 : ((laneBy(site, w) || {}).ctIn || 0) * 1.5 + (bomb.exposed && bomb.exposed.has(w) ? 1.2 : 0)), 0) - farWalk / (8 * MK) + Math.random() * 0.8;   // (plant cover: the lanes that see the planter)
      if (this.ppSmoked(s, site)) sc -= 3;
      if (this.sk.post) sc += this.ppCover(s, bomb);
      if (TH) sc += this.thrBonusSpot(s, bomb, TH);   // (batch D, tPlantMemory)
      if (div) { const ar = s.area || s.name; sc += (s.plantNear ? (s.plantNear.includes(loc) ? 0.8 : -0.8) : 0) - 1.2 * (areas.get(ar) || 0) + (areas.has(ar) ? 0.4 : 0) + this.prefOf(ar) + (PP_ROLE_BONUS[s.role || 'hold'] || 0); }
      if (sc > bs) { bs = sc; best = s; }
    }
    this.ppSpot = best; this.ppAt = this.sim.time; this.ppRepo = this.sim.time + (best ? 5 : 2);
    if (best) { claims.set(best, p.id); if (div) bump('ppDiv.hold.' + (best.area || best.name)); }
    if (best && TH) { bump('tpm.pick'); const v = this.thrBonusSpot(best, bomb, TH); if (v < 0) bump('tpm.pick.noView'); else bump('tpm.pick.view'); }
    if (best && BOT_TUNING.tPlantHide && this.sk.tac >= 1 && stn !== 'spread') bump('tph.fallback.' + stn);   // (no closed cell found: the table pick above)
  }
  // ---- batch D: the view a point has of the remembered CT's way to the C4 (tPlantMemory) and the closed cells (tPlantHide)
  // 3.2 x the share of the way's points (beyond 5 m of the C4: every spot sees the C4's own surroundings) in view of the eye, +1 for a view of the place it was last, +1.8 when the spot watches the lane
  // the way enters by, -6 when it sees no point of the way and not the place: its back is to the threat
  thrBonusAt(px, pz, crouch, watch, TH) {
    const y = heightAt(px, pz), eye = [px, y + eyeHeight(crouch), pz], R = TH.R;
    let seen = 0, n = 0;
    for (let i = 1; i < R.pts.length; i++) { const q = R.pts[i]; n++; if (!wallBlocked(eye, [q[0], heightAt(q[0], q[1]) + 1.45 * BK, q[1]])) seen++; }
    const sK = dist2(px, pz, R.K[0], R.K[1]) < 60 * MK && !wallBlocked(eye, [R.K[0], standHeight(R.K[0], R.K[1], TH.k.y) + 1.45 * BK, R.K[1]]);
    let b = (n ? 3.2 * seen / n : 0) + (sK ? 1 : 0) + (R.entry && watch && watch.includes(R.entry) ? 1.8 : 0);
    if (n > 0 && seen === 0 && !sK) b -= 6;
    return b;
  }
  thrBonusSpot(s, bomb, TH) {
    const M = this.team.thrB || (this.team.thrB = new Map()), k = TH.key + '|' + s.name;
    let v = M.get(k);
    if (v !== undefined) return v;
    const C = this.ppConceal(s, bomb);
    v = this.thrBonusAt(C.pos[0], C.pos[1], !!s.crouch, s.watch, TH);
    if (M.size > 400) M.clear();
    M.set(k, v);
    return v;
  }
  // the C4 (a defuser kneeling over it: torso height, or the C4 itself) in view of a crouched eye at the cell
  hideSees(c, bomb) {
    const eye = [c.x, c.y + 1.2 * BK, c.z];
    return !wallBlocked(eye, [bomb.x, bomb.y + 0.9, bomb.z]) || !wallBlocked(eye, [bomb.x, bomb.y + 0.4, bomb.z]);
  }
  // tPlantHide: the closed cell for this stance ('tight': within 22 m of the C4; 'few': up to 34 m, the cell may be outside the site: the Pit, a ledge, a window): sees the C4, a small fan of approach points
  // sees it (spread, n of N), crouched, not in the C4's own corner, apart from the mates, reachable. Scored from the table computed at setup (hideCellsGen) + the C4 / defuser LOS (cached per bomb) + the
  // threat view. Returns true when the spot is taken (claimed, this.ppSpot set).
  hidePick(bomb, cur, stn, TH) {
    const p = this.p, team = this.team, sim = this.sim, site = bomb.site, claims = team.ppClaims, t = sim.time, few = stn === 'few';
    if (!request(sim, 'hide:' + site, () => hideCellsGen(site)) || !HIDEC[site]) { bump('tph.notReady'); return false; }
    let H = team.hideOk;
    if (!H || H.bomb !== bomb) {
      const list = [];
      for (const c of HIDEC[site]) { const d = dist2(c.x, c.z, bomb.x, bomb.z); if (d < 2.5 || d > 34 * MK || c.n > 0.6 * c.N || !this.hideSees(c, bomb)) continue; list.push({ c, d }); }
      H = team.hideOk = { bomb, list };
    }
    const mine = [...claims.keys()], cand = [];
    for (const { c, d } of H.list) {
      if (!few && d > 22 * MK) continue;
      if (cur && cur.hc === c) continue;
      const S = hideSpot(site, c, 'p');
      if (claims.has(S) || mine.some(o => dist2(o.pos[0], o.pos[1], c.x, c.z) < 2.5 * MK)) continue;
      const dMe = dist2(p.pos.x, p.pos.z, c.x, c.z);
      if (cur && dMe > 16 * MK) continue;
      let sc = 3.4 * (1 - Math.min(1, c.spread / 110)) + 2.2 * (1 - c.n / Math.max(1, c.N)) - Math.abs(d - (few ? 13 : 9) * MK) / (7 * MK) - dMe / (12 * MK);
      if (few) sc += 1.5 * (1 - c.n / Math.max(1, c.N));
      if (d < 3.5) sc -= 3;
      for (const o of mine) { const dd = dist2(o.pos[0], o.pos[1], c.x, c.z); if (dd < 6 * MK) sc -= 0.6; else if (dd < 16 * MK) sc += 0.2; }
      if (TH) sc += this.thrBonusAt(c.x, c.z, true, null, TH);
      sc += Math.random() * 0.5;
      cand.push([sc, c, S]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    let best = null;
    for (let i = 0; i < cand.length && i < 3 && !best; i++) if (findPath(p.pos.x, p.pos.z, cand[i][1].x, cand[i][1].z, p.pos.y)) best = cand[i];
    if (!best) { bump('tph.none.' + stn); return false; }
    const c = best[1], S = best[2], SR = SITES[site];
    this.ppSpot = S; this.ppAt = t; this.ppRepo = t + 5; claims.set(S, p.id);
    bump('tph.pick.' + stn); bump('tph.fan', c.spread); bump('tph.nvis', c.n); bump('tph.nall', c.N);
    if (!(c.x >= SR.x0 && c.x <= SR.x1 && c.z >= SR.z0 && c.z <= SR.z1)) bump('tph.out.' + stn);
    if (TH) { bump('tpm.pick'); if (this.thrBonusAt(c.x, c.z, true, null, TH) < 0) bump('tpm.pick.noView'); else bump('tpm.pick.view'); }
    return true;
  }
  // the news that makes a holding T pick again (postPlant): a fresh threat on a spot with its back to it (tPlantMemory), the numbers turning worse (tPlantHide)
  ppNews(S, bomb) {
    if (this.sk.tac < 1) return null;
    const team = this.team, t = this.sim.time;
    if (BOT_TUNING.tPlantMemory && t > this.ppAt + 1.2) {
      const TH = team.thrCtx(bomb);
      if (TH && this.thrSeenRev !== TH.rev) { this.thrSeenRev = TH.rev; if (this.thrBonusSpot(S, bomb, TH) < -2.5) return 'thr'; }
    }
    if ((BOT_TUNING.tPlantHide || BOT_TUNING.tPlantSpread) && this.ppStn) {
      const n = team.ppStance(), o = this.ppStn;
      if (n !== o && t <= this.ppRepo) { /* explosive_fix1: inside the 5 s spacing only 'thr' is acted on: keep the old stance so the change is still news after the window */ }
      else if (n !== o) { this.ppStn = n; if (BOT_TUNING.tPlantHide && (o === 'spread' || n === 'few') && n !== 'spread') return 'stance'; }
    }
    return null;
  }
  // (the role bonus of the pick: a far / time spot is a minority choice but must be able to win against the classic holds)
  // this bot's taste for a post-plant area this round (drawn lazily, then fixed)
  prefOf(area) {
    if (!this.ppPref) this.ppPref = new Map();
    let v = this.ppPref.get(area);
    if (v === undefined) { v = rnd(-0.6, 1); this.ppPref.set(area, v); }
    return v;
  }
  // a 'peek' T (a quarter of them): from its spot every 6-11 s it steps to the spot's peek cell for 1.2-2.2 s to look at the approach and comes back
  // Post-plant look-out (T, Normal and up, with the numbers level or better): a T does not sit on one point. Every few seconds he walks (Shift) to a point near his spot from which more of a CT way in is
  // seen, looks for a moment, and goes back or on to another spot; at most half of the Ts are out at once, one per way. A contact ends it (the swing or the hold takes over).
  ppProbeGoal(S, bomb) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (!BOT_TUNING.ppProbe || !adv(this.sk) || sniperOf(p)) return null;
    let K = this.ppPb;
    const goal = () => ({ goal: K.c.pos, gy: K.c.y, mode: 'hold', watch: [K.c.pt], look: K.c.pt, tol: 0.5, quiet: true });
    // on to another spot (its own count: the re-picks for a reason in postPlant keep theirs)
    const move = () => { if (S.role === 'time' || this.ppPbMoves >= 5) return; this.ppPbMoves++; this.ppPick(bomb, S); if (!this.ppSpot) { this.ppSpot = S; team.ppClaims.set(S, p.id); } bump('ppProbe.move'); };
    if (K) {
      if (!K.arr && dist2(p.pos.x, p.pos.z, K.c.pos[0], K.c.pos[1]) < 0.9) K.arr = t + rnd(1.4, 3);
      if (K.S === S && !(K.arr && t > K.arr) && t < K.until && t - this.lastSeen > 0.4 && t - this.lastDamaged > 1) return goal();
      this.ppPb = null; this.ppPbAt = t + rnd(3, 7); this.ppPbLast = K.c; this.ppQuiet = t + 5;
      if (K.arr && K.S === S && t - this.lastSeen > 2 && Math.random() < 0.4) move();
      return null;
    }
    const L = request(sim, 'probe:' + ppKey(S, bomb.site), () => ppProbeGen(S, bomb.site), 2);   // (worked out over the next 2 s, not in one tick)
    if (!this.ppPbAt) { this.ppPbAt = t + rnd(2, 6); return null; }
    if (!L || t < this.ppPbAt) return null;
    this.ppPbAt = t + 1;
    if (dist2(p.pos.x, p.pos.z, S.pos[0], S.pos[1]) > 3 || p.reloadEnd || p.hp < 40 || t - this.lastSeen < 2 || bomb.explodeAt - t < RETREAT_T + 6) return null;
    const mem = team.members(false), out = mem.filter(q => q !== p && q.brain && q.brain.ppPb);
    if (mem.length < 2 || mem.length < team.aliveEnemies() || out.length + 1 > mem.length / 2) return null;
    // a CT known of close by: he waits for him; further away: he looks that way, with a mate
    const cs = [...team.recentEnemies(2)], close = (x, z) => cs.some(k => dist2(k.x, k.z, x, z) < 12 * MK);
    if (close(p.pos.x, p.pos.z)) return null;
    let f = null; for (const k of cs) if (!f || k.t > f.t) f = k;
    const names = new Set(f ? [] : out.map(q => q.brain.ppPb.c.name)), C = L.filter(c => !names.has(c.name) && c !== this.ppPbLast && !close(c.pos[0], c.pos[1]));
    if (!C.length) { if (!L.length) { this.ppPbAt = t + rnd(6, 10); move(); } return null; }
    if (f) C.sort((a, b) => dist2(a.pt[0], a.pt[1], f.x, f.z) - dist2(b.pt[0], b.pt[1], f.x, f.z));
    K = this.ppPb = { S, c: f ? C[0] : pick(C.slice(0, 3)), until: t + 9, arr: 0 };
    bump('ppProbe');
    return goal();
  }
  peekCell(S) {
    // the nearest unclaimed exposed (role peek) spot within 12 m of the hold: where this jiggler steps out to
    let best = null, bd = 12 * MK;
    for (const o of TACTICS.postPlantT[this.team.siteT()] || []) { if (o.role !== 'peek' || this.team.ppClaims.has(o)) continue; const d = dist2(S.pos[0], S.pos[1], o.pos[0], o.pos[1]); if (d < bd && d > 1.5) { bd = d; best = o; } }
    return best;
  }
  ppPeekGoal(S, bomb) {
    const p = this.p, t = this.sim.time, left = bomb.explodeAt - t, K = this.ppPeek;
    if (K) {
      if (K.s === S && t < K.until && t - this.lastSeen > 0.3) return { goal: K.c.pos, mode: 'hold', watch: K.c.targets && K.c.targets.length ? K.c.targets : [[bomb.x, bomb.z]], aimH: 1.5 * BK, tol: 0.5, crouch: K.c.crouch };
      this.ppPeek = null; this.ppPeekAt = t + rnd(6, 11);
      return null;
    }
    if (!this.ppPeekAt) { this.ppPeekAt = t + rnd(4, 8); return null; }
    if (t < this.ppPeekAt) return null;
    if (left < RETREAT_T + 8 || t - this.lastSeen < 1.5 || p.hp < 50 || this.team.members(false).length < 2 || this.ctNearBomb(bomb, 10 * MK)) { this.ppPeekAt = t + 2; return null; }
    const c = this.peekCell(S);
    if (!c) { this.ppPeekAt = t + 6; return null; }
    this.ppPeek = { s: S, c, until: t + rnd(1.2, 2.2) }; bump('ppDiv.peek');
    return { goal: c.pos, mode: 'hold', watch: c.targets && c.targets.length ? c.targets : [[bomb.x, bomb.z]], aimH: 1.5 * BK, tol: 0.5, crouch: c.crouch };
  }
  // spot quality for this bomb (cached per plant): body hidden from the retake lanes it doesn't watch, the bomb (or a
  // watched lane) in view, close enough to deny the defuse; null = unusable
  ppCheck(s, bomb) {
    const team = this.team;
    if (s.hc) return this.hideSees(s.hc, bomb) ? 1 : null;   // (batch D: a closed cell is good while it sees the C4)
    if (!team.ppOk || team.ppOk.bomb !== bomb) team.ppOk = { bomb, m: new Map(), pos: new Map() };
    const M = team.ppOk.m;
    if (M.has(s)) return M.get(s);
    const C = this.ppConceal(s, bomb), [px, pz] = C.pos;   // (C.pending: still being worked out - scored, not cached)
    const e = exposure(bomb.site, s.pos[0], s.pos[1], s.crouch), y = heightAt(px, pz);
    let sc = 0, sees = false;
    for (const k in e) {
      const x = e[k], w = s.watch.includes(k), c = x.L.ctIn;
      // (a lane it should be hidden from counts as hidden only if the whole silhouette is, at the spot it really takes)
      const H = x.cls === 'H' && (w || C.hid.has(k));
      if (H) sc += c * 1.5;
      else if (w) { sc += x.cls === 'h' ? c : 0; if (x.see) sees = true; }
      else sc -= c * (x.cls === 'h' || x.cls === 'H' ? 0.5 : 2);
    }
    const bombView = !wallBlocked([px, y + eyeHeight(!!s.crouch), pz], [bomb.x, bomb.y + 0.4, bomb.z]);
    const d = dist2(px, pz, bomb.x, bomb.z);
    // (ppDiverse spots: maxD = their own distance limit; a far spot is not marked down for the distance; a time spot needs no view of the bomb)
    const maxD = (s.maxD || 26) * MK, v = s.role === 'time' ? (d > maxD ? null : sc + 0.5) : (!bombView && !sees) || d > maxD ? null : sc + (bombView ? 1.5 : 0) - (d > 18 * MK && s.role !== 'far' ? 1.5 : 0);
    if (!C.pending) M.set(s, v);
    return v;
  }
  ppAims(s, bomb) { return request(this.sim, aimKey(s, bomb.site), () => ppAimsGen(s, bomb.site), 0); }
  // the way in this T watches (sk.post): the likeliest one it sees, less when a mate already watches it or a smoke shuts it, more with a fresh CT mark near it. Kept for 2 s.
  // Now and then a short look at the next one that is out of its view. -> watch list for the hold, null: it sees none
  ppWatch(S, bomb) {
    const t = this.sim.time, team = this.team, M = team.ppMain || (team.ppMain = new Map()), sim = this.sim, A = this.ppAims(S, bomb);
    if (!A || !A.list.length) { M.delete(this.p.id); return null; }
    let W = this.ppW;
    if (!W || W.S !== S || t > W.next) {
      const eye = [A.pos[0], heightAt(A.pos[0], A.pos[1]) + eyeHeight(!!S.crouch), A.pos[1]], marks = team.marks(0.3), taken = new Set();
      for (const [id, name] of M) { const q = sim.players.get(id); if (id !== this.p.id && q && q.alive) taken.add(name); }
      let best = null, bs = -Infinity;
      for (const a of A.list) {
        const v = a.w * (taken.has(a.name) ? 0.55 : 1) + (marks.some(k => dist2(k.x, k.z, a.pt[0], a.pt[1]) < 16 * MK) ? 0.8 : 0) + (W && W.S === S && W.main === a ? 0.15 : 0)
          - (sim.smokeBlocks(eye, [a.pt[0], heightAt(a.pt[0], a.pt[1]) + 1.45 * BK, a.pt[1]]) ? 0.7 : 0);
        if (v > bs) { bs = v; best = a; }
      }
      W = this.ppW = { S, main: best, next: t + 2, alt: null, altEnd: 0, altAt: W && W.S === S ? W.altAt : t + rnd(3, 6) };
      M.set(this.p.id, best.name);
    }
    if (BOT_TUNING.ppProbe && adv(this.sk)) {   // (a CT the team knows of, in line of sight or coming by a way this spot sees)
      const eye = [A.pos[0], heightAt(A.pos[0], A.pos[1]) + eyeHeight(!!S.crouch), A.pos[1]];
      let c = null, near = false;
      for (const k of team.recentEnemies(2.5)) {
        if (dist2(k.x, k.z, this.p.pos.x, this.p.pos.z) > 32 * MK) continue;
        near = true;
        if (c && k.t <= c.t) continue;
        const q = [k.x, standHeight(k.x, k.z, k.y) + 1.45 * BK, k.z];
        if (!wallBlocked(eye, q) && !sim.smokeBlocks(eye, q)) c = k;
      }
      if (c) return [[c.x, c.z]];
      if (near) return [W.main.pt];
    }
    if (t > W.altAt) {
      const o = A.list.filter(a => a !== W.main && Math.abs(wrapAngle(a.yaw - W.main.yaw)) > this.sk.fov * 0.8);
      W.alt = o.length ? pick(o) : null; W.altEnd = t + rnd(0.7, 1.1); W.altAt = W.altEnd + rnd(3, 6);
    }
    return [W.alt && t < W.altEnd ? W.alt.pt : W.main.pt];
  }
  // how well a spot covers the retake (sk.post): the ways it sees that no mate watches; bad: sees none, or a way passes right behind its back that nobody watches
  ppCover(s, bomb) {
    const A = this.ppAims(s, bomb), M = this.team.ppMain, taken = new Set();
    if (!A) return 0;
    if (!A.list.length) return -6;
    if (M) for (const [id, name] of M) { const q = this.sim.players.get(id); if (id !== this.p.id && q && q.alive) taken.add(name); }
    let main = A.list[0], v = 0;
    for (const a of A.list) { if (a.w * (taken.has(a.name) ? 0.55 : 1) > main.w * (taken.has(main.name) ? 0.55 : 1)) main = a; }
    v = 2 * main.w * (taken.has(main.name) ? 0.55 : 1);
    if (A.back.some(b => b.name !== main.name && !taken.has(b.name) && Math.abs(wrapAngle(b.yaw - main.yaw)) > 1.75)) v -= 3;
    if (BOT_TUNING.ppView && adv(this.sk)) { let q = 0; for (const a of A.list) q += a.w * a.view * (taken.has(a.name) ? 0.5 : 1); v += 4 * q - 1.5; }   // (a spot with a clear view of a way before the CT is on the site)
    return v;
  }
  ppConceal(s, bomb) { return s.hc ? { pos: s.pos, hide: [], hid: new Set() } : ppConcealOf(this.sim, s, bomb.site); }
  // Plant spot (plant setup): the site cell (plantCells) whose crouched body the fewest CT retake lanes see a part of
  // (lanes cut by a live smoke don't count), not far from where we come in (from: the route's last point), not in fire;
  // a spot a CT we know about sees a part of the body from goes to the back (strict: it is a last resort). cur: the
  // current pick gets a small bonus (no flip-flopping on noise).
  pickPlant(site, from, cur, strict) {
    const p = this.p, sim = this.sim, cells = plantCells(sim, site);
    if (!cells || !cells.length) return plantSpotIn(site);
    const o = from || [p.pos.x, p.pos.z], zone = PLANT_ZONES[site];
    const lanes = (LANES[site] || []).filter(L => L.ctIn > 0);
    const smoked = new Set(lanes.filter(L => sim.smokeBlocks([L.edge[0], heightAt(L.edge[0], L.edge[1]) + 1.62 * BK, L.edge[1]], [zone.x, zone.y + 1, zone.z])).map(L => L.name));
    const bad = this.plantBad;
    const sc = cells.filter(c => !(bad && bad.has(c.x + ',' + c.z))).map(c => {
      let e = 0;
      for (const L of lanes) if (!c.hid.has(L.name) && !smoked.has(L.name)) e += L.ctIn;
      return [e * 1.6 + dist2(o[0], o[1], c.x, c.z) / (7 * MK) + Math.random() * 1.2 + (this.fireFree(c.x, c.z, c.y) ? 0 : 50) - (cur && c.x === cur[0] && c.z === cur[1] ? 0.6 : 0), c];
    }).sort((a, b) => a[0] - b[0]);
    if (!sc.length) return plantSpotIn(site);
    const thr = this.plantThreats(4);
    if (!thr.length) return [sc[0][1].x, sc[0][1].z];
    // cells in score order, each checked against the known CTs (seen: penalised), until the best checked score is no
    // worse than the next unchecked one (an unchecked cell is never taken as safe); at most 40 checks
    let best = null;
    for (let i = 0; i < sc.length && i < 40; i++) {
      if (best && best[0] <= sc[i][0]) break;
      const v = sc[i][0] + (this.plantSeenFrom(thr, sc[i][1].x, sc[i][1].z) ? (strict ? 100 : 5) : 0);
      if (!best || v < best[0]) best = [v, sc[i][1]];
    }
    return [best[1].x, best[1].z];
  }
  // the crouched body where it stands now hidden from every CT lane its plant cell is hidden from (sparse lane points, as
  // plantCells checked the cell)
  plantBodyOk(goal) {
    const p = this.p, site = this.siteFor, cells = site && plantCells(this.sim, site);   // (gated per Sim like every concealment result)
    const cell = cells && cells.find(c => c.x === goal[0] && c.z === goal[1]);
    if (!cell) return true;
    for (const n of cell.hid) { const L = laneBy(site, n); if (L && !laneHid(L, p.pos.x, p.pos.z, true, null)) return false; }
    return true;
  }
  // eye points of the CTs the team knows about (seen / heard in the last `age` s, still alive) and the one we see now
  plantThreats(age) {
    const sim = this.sim, t = sim.time, out = [];
    for (const [id, c] of this.team.known) { const q = sim.players.get(id); if (q && q.alive && q.team !== this.p.team && t - c.t < age) out.push([c.x, standHeight(c.x, c.z, c.y) + 1.62 * BK, c.z]); }
    if (this.enemy && this.visible && this.enemy.alive) out.push([this.enemy.pos.x, this.enemy.pos.y + eyeHeight(this.enemy.crouch), this.enemy.pos.z]);
    if (BOT_TUNING.tMemory && this.sk.tac >= 1 && this.p.team === 'T') {   // (misc 3: a CT the team still believes holds a spot sees a plant cell from it too)
      for (const m of this.team.marks(0.4)) if (!out.some(e => dist2(e[0], e[2], m.x, m.z) < 2.5)) out.push([m.x, standHeight(m.x, m.z, m.y) + 1.62 * BK, m.z]);
    }
    return out;
  }
  // does any of those eyes see a part of a crouched body at x,z (walls and smoke)
  plantSeenFrom(thr, x, z) {
    const sim = this.sim, y = heightAt(x, z);
    for (const e of thr) {
      if (dist2(e[0], e[2], x, z) > 60 * MK) continue;
      for (const s of silhouettePts(x, y, z, true, e[0], e[2], null)) if (!wallBlocked(e, s) && !sim.smokeBlocks(e, s)) return true;
    }
    return false;
  }
  // Covering the planter (plant setup): a post-plant spot (TACTICS.postPlantT, claimed like after the plant) checked for
  // the planned plant spot, preferring the lanes that see the planter; the exact concealed point, lanes pre-aimed.
  coverGoal(PC) {
    const sim = this.sim, t = sim.time, site = PC.site;
    if (!this.ppList(site).length || !LANES[site]) return null;
    if (this.ppFor !== PC || !this.ppSpot) {
      if (this.ppFor === PC && t < this.ppRepo) return null;
      if (this.ppSpot) this.team.ppClaims.delete(this.ppSpot);
      this.ppPick(PC, null); this.ppFor = PC;
      if (this.ppSpot) stat('plant_cover');
    }
    const S = this.ppSpot;
    if (!S) return null;
    const C = this.ppConceal(S, PC), pos = C.pos;
    const eye = [pos[0], heightAt(pos[0], pos[1]) + eyeHeight(!!S.crouch), pos[1]];
    if (this.sk.post) { const w = this.ppWatch(S, PC); if (w) return { goal: pos, mode: 'hold', lanes: null, covered: null, watch: w, aimH: 1.45 * BK, tol: 0.6, crouch: S.crouch, hide: C.hide, precise: !!C.hide.length }; }
    const lanes = S.watch.map(w => laneBy(site, w)).filter(L => L && !sim.smokeBlocks(eye, [L.edge[0], heightAt(L.edge[0], L.edge[1]) + 1.6 * BK, L.edge[1]]))
      .sort((a, b) => (PC.exposed.has(b.name) - PC.exposed.has(a.name)) || b.ctIn - a.ctIn);
    return { goal: pos, mode: 'hold', lanes, covered: null, watch: [[PC.x, PC.z]], aimH: 1.1, tol: 0.6, crouch: S.crouch, hide: C.hide, precise: !!C.hide.length };
  }
  // Plant setup utility (T, while the bomb is going down: the carrier close to its spot or planting): per CT retake lane
  // (TACTICS.plantUtil), lanes CTs are known in first, then the ones that see the plant spot: a smoke cutting the lane's
  // view of the planter, a molotov on the entry the CTs are coming through (never into our own smoke: it would fizzle,
  // and no smoke on our own fire), a flash over a lane contact is expected from (popping out of the planter's view).
  plantUtil() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, PC = team.plantCtx();
    if (!PC || PC.id === p.id || p.c4 || dist2(p.pos.x, p.pos.z, PC.x, PC.z) > 30 * MK) return false;
    const U = (TACTICS.plantUtil || {})[PC.site];
    if (!U) return false;
    const has = (id) => p.nades[id] > 0;
    const fresh = team.contacts.filter(c => c.id && t - c.t < 6);
    const near = (pts, pt, r) => pts.some(q => dist2(q[0], q[1], pt[0], pt[1]) < r);
    const smokeAt = (pt) => sim.smokes.some(s => dist2(s.x, s.z, pt[0], pt[1]) < NADE.smokeRadius + 1 && s.until - t > 4);
    const fireAt = (pt) => sim.fires.some(f => dist2(f.x, f.z, pt[0], pt[1]) < NADE.smokeRadius + NADE.fireRadius);
    const list = U.map(u => { const L = laneBy(PC.site, u.lane); return { u, L, hot: !!L && fresh.some(c => near(L.pts.concat([L.edge]), [c.x, c.z], 9 * MK)), exp: PC.exposed.has(u.lane) }; })
      .filter(o => o.L && (o.hot || o.exp)).sort((a, b) => (b.hot - a.hot) || (b.exp - a.exp) || b.L.ctIn - a.L.ctIn);
    for (const { u, L, hot } of list) {
      const kS = 'pu:' + u.lane + ':smoke', kF = 'pu:' + u.lane + ':fire', kL = 'pu:' + u.lane + ':flash';
      const smoked = smokeAt(u.smoke) || team.usedUtil(kS, 3), burning = fireAt(u.fire) || team.usedUtil(kF, 3);
      // CTs coming through it: burn the entry (if not smoked); else (or no molotov) smoke the line onto the planter
      if (hot && !smoked && !burning && has('molotov') && !team.usedUtil(kF, 7) && this.plantThrow('molotov', u.fire, u.fireFrom, 'plant molly', kF)) return true;
      if (!smoked && !burning && has('smokegrenade') && !team.usedUtil(kS, 14) && this.plantThrow('smokegrenade', u.smoke, u.smokeFrom, 'plant smoke', kS)) return true;
      if (hot && has('flashbang') && !team.usedUtil(kL, 5) && !smoked) {
        const pe = [PC.x, PC.y + 1.15 * BK, PC.z];
        const pt = L.pts.slice(1).reverse().concat([L.edge]).find(q => wallBlocked(pe, [q[0], heightAt(q[0], q[1]) + 2.2, q[1]]));
        if (pt && !(BOT_TUNING.tFlashSafe && adv(this.sk) && this.flashOwn(pt, kL)) && this.startThrow('flashbang', { x: pt[0], y: heightAt(pt[0], pt[1]) + 2.2, z: pt[1] }, 'plant flash')) { team.markUtil(kL); return true; }
      }
    }
    return false;
  }
  // tFlashSafe: a flash from here to 2.2 m above pt would blind one of us within 15 m for 0.5 s (key: the lane; looked at again after 0.6 s)
  flashOwn(pt, key) {
    const p = this.p, t = this.sim.time, F = this.foAt;
    if (t < (F.get(key) || 0)) return true;
    const ey = p.pos.y + eyeHeight(p.crouch), sol = planThrow('flashbang', p.pos.x, ey, p.pos.z, { x: pt[0], y: heightAt(pt[0], pt[1]) + 2.2, z: pt[1] }, (a, b) => this.sim.los(a, b));
    if (!sol) return false;   // (no way to throw it there: startThrow says so)
    const e = simulateThrow(p.pos.x, ey, p.pos.z, sol.yaw, sol.pitch, WEAPONS.flashbang.fuse, false, sol.str), end = [e.x, e.y, e.z];
    if (!this.team.members(false).some(q => dist2(q.pos.x, q.pos.z, e.x, e.z) < 15 * MK && blindDur(q.pos.x, q.pos.y, q.pos.z, q.crouch, q.yaw, q.pitch, end) > 0.5)) return false;
    F.set(key, t + 0.6); bump('plantFlash.own');
    return true;
  }
  // a throw from where we stand that the real grenade physics lands within 1.5 m of the target (planThrow alone accepts up to
  // 4 m for a smoke): starts it and returns true, else false
  exactThrow(id, target, why) {
    const p = this.p, sol = this.exactSol(id, target);
    if (!sol) return false;
    this.throwing = { id, target, yaw: sol.yaw, pitch: sol.pitch, t0: this.sim.time, primed: 0, why, str: sol.str, crouch: p.crouch, exact: true };   // (re-planned once at rest: updateThrow)
    return true;
  }
  exactSol(id, target) {
    const p = this.p, ey = p.pos.y + eyeHeight(p.crouch), sol = planThrow(id, p.pos.x, ey, p.pos.z, target);
    if (!sol) return null;
    const W = WEAPONS[id], n = simulateThrow(p.pos.x, ey, p.pos.z, sol.yaw, sol.pitch, W.nade === 'smoke' ? 5 : W.fuse, W.nade === 'fire', sol.str);
    return dist2(n.x, n.z, target.x, target.z) < 1.5 ? sol : null;
  }
  // throw it from here when the real grenade physics lands it within 1.5 m of the lineup target, else walk to the
  // nearest lineup cell (from, within 9 m, out of fire) and throw there
  plantThrow(id, tg, from, why, key) {
    const p = this.p, team = this.team, t = this.sim.time;
    const target = { x: tg[0], y: heightAt(tg[0], tg[1]), z: tg[1] };
    if (this.exactThrow(id, target, why)) { team.markUtil(key); return true; }
    this.nadeCd = t + 1;   // (no lineup from here: don't re-simulate the throw every tick)
    if (this.utilGoal || !from) return false;
    let best = null, bd = 9 * MK;
    for (const s of from) { const d = dist2(p.pos.x, p.pos.z, s[0], s[1]); if (d < bd && this.fireFree(s[0], s[1], heightAt(s[0], s[1]))) { bd = d; best = s; } }
    if (!best) return false;
    this.nadeCd = 0;
    this.utilGoal = { pos: best, id, target, key, why, until: t + bd / 4 + 2 };
    team.markUtil(key);
    stat('plant_lineupWalk');
    return true;
  }
  // every lane the spot watches is smoked off
  ppSmoked(s, site) {
    if (!s.watch.length || !this.sim.smokes.length) return false;
    const eye = [s.pos[0], heightAt(s.pos[0], s.pos[1]) + 1.4 * BK, s.pos[1]];
    return s.watch.every(w => { const L = laneBy(site, w); return !L || this.sim.smokeBlocks(eye, [L.edge[0], heightAt(L.edge[0], L.edge[1]) + 1.6 * BK, L.edge[1]]); });
  }
  // CT crossing a danger strip (e.g. CT Mid under the Mid Doors sightline) with a far enemy in view:
  // keep running instead of stopping for a long-range duel (AWPers take the shot)
  crossing() {
    const p = this.p, e = this.enemy;
    if (p.team !== 'CT' || !this.lookout() || !this.pathGoal || this.sim.bomb) return false;
    const W = WEAPONS[this.sim.curWeaponId(p)];
    if (W.type === 'sniper' || Math.hypot(this.pathGoal[0] - p.pos.x, this.pathGoal[1] - p.pos.z) < 3) return false;
    return Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 26 && this.sim.time - this.lastDamaged > 0.3;
  }
  // CTs moving through known danger strips watch the danger instead of their feet
  lookout() {
    if (this.p.team !== 'CT') return null;
    for (const l of TACTICS.lookouts) if (inR(l.r, this.p.pos.x, this.p.pos.z)) return l.at;
    return null;
  }
  // Pre-aim while moving: fresh team intel first, otherwise the common angle ahead (one the enemy
  // usually holds / comes from) that is in view and not already covered by a teammate.
  preAim() {
    const p = this.p, sim = this.sim, t = sim.time;
    if (t < this.nextLook) return this.lookPt;
    this.nextLook = t + 0.3 + Math.random() * 0.1;
    this.lookPt = null;
    let best = null, bs = 30 * MK;
    for (const c of this.team.contacts) {
      if (!c.id || t - c.t > 5) continue;
      const d = dist2(c.x, c.z, p.pos.x, p.pos.z);
      if (d > 3 && d < bs) { bs = d; best = BOT_TUNING.ctTrueAim && adv(this.sk) && !sim.dm() ? [c.x, c.z, c.y] : [c.x, c.z]; }
    }
    if (!best && BOT_TUNING.tMemory && p.team === 'T' && this.sk.tac >= 1) {   // (misc 3: the spot a CT was last seen holding, for as long as the team still believes it is there)
      let bd = 35 * MK, bm = null;
      const mx = this.wish.x, mz = this.wish.z;
      for (const m of this.team.marks(0.35)) {
        const d = dist2(m.x, m.z, p.pos.x, p.pos.z);
        if (d > 3 && d < bd && (!(mx || mz) || ((m.x - p.pos.x) * mx + (m.z - p.pos.z) * mz) / d > -0.3)) { bd = d; bm = m; }
      }
      if (bm) { best = [bm.x, bm.z]; if (this.memLk !== bm.id) { this.memLk = bm.id; bump('tmem.look'); } }
    }
    if (best) return (this.lookPt = best);
    const mx = this.wish.x, mz = this.wish.z;
    if (!mx && !mz) return null;
    const mates = this.team.members(false).filter(q => q !== p);
    const cands = [];
    for (const a of ANGLES[p.team] || []) {
      const dx = a[0] - p.pos.x, dz = a[1] - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 4 || d > 32 * MK) continue;
      const dot = (dx * mx + dz * mz) / d;
      if (dot < 0.35) continue;
      if (mates.some(q => dist2(q.pos.x, q.pos.z, a[0], a[1]) < 4)) continue;
      cands.push([(1 - dot) * 18 + d * 0.25 / MK, a]);
    }
    cands.sort((u, v) => u[0] - v[0]);
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    for (let i = 0; i < cands.length && i < 3; i++) {
      const a = cands[i][1];
      if (sim.los(eye, [a[0], heightAt(a[0], a[1]) + 1.4 * BK, a[1]])) return (this.lookPt = a);
    }
    return null;
  }
  // prefer the watch point nearest to fresh enemy info, otherwise cycle at random
  pickWatch(list) {
    if (!this.team || list.length < 2) return pick(list);
    let best = null, bs = 0.25;
    const mk = BOT_TUNING.tMemory && this.p.team === 'T' && this.sk.tac >= 1 ? this.team.marks(0.3) : null;   // (misc 3: a watch point near a CT the team still believes is there counts as hot)
    for (const w of list) {
      let h = this.team.heat(w[0], w[1], 18 * MK, 8);
      if (mk) for (const m of mk) if (dist2(w[0], w[1], m.x, m.z) < 12 * MK) h += m.conf * 0.9;
      if (h > bs) { bs = h; best = w; }
    }
    return best || pick(list);
  }
  // ---- tMemory (misc 3): the T side of the memory marks (TeamBrain.memNote)
  // A T that has a clear view of a remembered spot (within ~50 degrees of its crosshair, 3-26 m, no smoke) and sees nobody there for 0.5 s clears the mark for the whole team ('cleared')
  memLook() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (t < this.memAt) return;
    this.memAt = t + 0.25;
    const ms = team.marks(0.18);
    if (!ms.length || this.blind()) return;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], fwd = dirFromAngles(p.yaw, 0);
    for (const m of ms) {
      const dx = m.x - eye[0], dz = m.z - eye[2], d = Math.hypot(dx, dz);
      if (d < 3 || d > 26 * MK || (dx * fwd[0] + dz * fwd[2]) / d < 0.64 || !sim.los(eye, [m.x, standHeight(m.x, m.z, m.y) + 1.45 * BK, m.z])) { this.memSee.delete(m.id); continue; }
      const f = this.memSee.get(m.id);
      if (!f || f.t0 < m.t) this.memSee.set(m.id, { t0: t });
      else if (t - f.t0 >= 0.5) { team.memClear(m); this.memSee.delete(m.id); }
    }
  }
  // Before walking into the view of a remembered CT (the next ~12 m of the way to `goal` is in view of the mark): a teammate covers the spot first (peekPartner: it holds and pre-aims
  // it for 3.5 s while this T goes); with no partner the T waits up to 3 s at a stand (watching the mark) for a mate to come up, then goes alone. At most twice a round and once
  // per mark (again 10 s after fresh news of it); never in a rush, with the clock short, with the bomb down or with the C4.
  tGate(goal) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, role = team.roles.get(p.id);
    if (!BOT_TUNING.tradeDisc || !this.tacRoll || (role && role.rush) || sim.bomb || p.hp < 40 || sim.phaseEnd - t < 40 || this.urgent() || (this.swing && t < this.swing.until)) { this.gate = null; return null; }
    const G = this.gate;
    if (G) {
      if (t >= G.until) { this.gate = null; if (!G.paired) bump('tmem.gate.alone'); return null; }
      if (!G.paired && t >= G.next) { G.next = t + 0.5; if (this.peekPartner([G.pt[0], G.pt[1]], 3.5, true)) { G.paired = true; G.until = t + 0.1; this.gateLook = { pt: G.pt, until: t + 3.5 }; bump('tmem.gate.pairedLate'); } }
      return G.paired ? null : { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [G.pt], tol: 50 };
    }
    if (this.gateN >= 2) return null;
    let m = null, bd = 26 * MK;
    for (const k of team.marks(0.4)) { const d = dist2(k.x, k.z, p.pos.x, p.pos.z); if (d > 6 && d < bd && !(this.gates.has(k.id) && t - this.gates.get(k.id) < 10)) { bd = d; m = k; } }
    if (!m) return null;
    const my = standHeight(m.x, m.z, m.y) + 1.62 * BK, dx = goal[0] - p.pos.x, dz = goal[1] - p.pos.z, L = Math.hypot(dx, dz);
    if (L < 2) return null;
    let seen = false;
    for (let k = 1; k <= 4 && !seen; k++) { const f = Math.min(12 * MK, L) * k / 4 / L, x = p.pos.x + dx * f, z = p.pos.z + dz * f; seen = !wallBlocked([m.x, my, m.z], [x, heightAt(x, z) + 1.4 * BK, z]); }
    if (!seen) return null;
    this.gates.set(m.id, t); this.gateN++; bump('tmem.approach');
    if (this.peekPartner([m.x, m.z], 3.5, true)) { bump('tmem.gate.paired'); this.gateLook = { pt: [m.x, m.z], until: t + 3.5 }; return null; }
    this.gate = { id: m.id, pt: [m.x, m.z], until: t + (BOT_TUNING.execFast ? 1.8 : 3), next: t + 0.5, paired: false };
    bump('tmem.gate.wait');
    return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[m.x, m.z]], tol: 50 };
  }
  tGo(o) {
    if (!BOT_TUNING.tMemory || this.sk.tac < 1) return o;
    const DC = BOT_TUNING.defStage && this.team.plan && this.team.plan.def && this.team.plan.def.done;   // (a committed default: the hit is on, no memory gates on the way)
    const w = this.noWait || DC ? null : this.tGate(o.goal);
    if (w) { this.idleWhy = 'gate'; this.idleWhyAt = this.sim.time; return w; }
    if (this.gateLook && this.sim.time < this.gateLook.until && !o.look) return { ...o, look: this.gateLook.pt };
    return o;
  }

  carrierWait(role, goal) {
    const p = this.p, sim = this.sim, t = sim.time;
    if (this.sk.tac < 1 || !role || p.planting || this.noWait || sim.phaseEnd - t < 18 ||
        dist2(p.pos.x, p.pos.z, goal[0], goal[1]) < 2) return null;
    const mates = this.team.members(false).filter(q => {
      if (q === p) return false;
      const r = this.team.roles.get(q.id);
      if (!r) return dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 12 * MK;
      if (r.lurk || r.bait || r.awpT || r.noise) return false;
      if (role.grp !== undefined && r.grp !== undefined) return role.grp === r.grp;
      return !r.route.length || r.route.some(v => v[0] === goal[0] && v[1] === goal[1]);
    });
    const d = dist2(p.pos.x, p.pos.z, goal[0], goal[1]);
    if (!mates.length || mates.some(q => Math.abs(q.pos.y - p.pos.y) < 2 &&
      (dist2(q.pos.x, q.pos.z, goal[0], goal[1]) < d - 2 || dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) < 5 * MK))) return null;
    const key = goal.join(',');
    if (this.grpWait !== key) { this.grpWait = key; this.grpWaitAt = t; }
    if (t - this.grpWaitAt >= 2.5) return null;
    return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [goal], tol: 50 };
  }
  // The T's hold angle in the site (it was a random walkable cell watching the site's watchT points): 12 random cells (the first is the old pick), scored on what it
  // covers - the site's watch points in view (up to 3), the remembered CT spots in view (conf-weighted; the team's marks) - against how exposed it is: every CT hold position
  // (HOLDS[site], eyes at 1.62 m; the site is mostly in view of the holds in it, so the count is high for any cell) / mark seeing its torso beyond the second is a crossfire
  // (-0.35 each), and the walk from here (-0.04 / m). cur = the spot held now (a re-pick must beat it by 1.0). Returns { c, sc, seen, ex, poor } or null (no better spot).
  // poor = sees no watch point or is seen by 3/4 or more of the holds (and marks).
  // defPlay: the default post. Every 5-10 s (calm, hp > 60) a short info jiggle 2-3 m towards the lane (the step that shows the most of it),
  // and every ~15 s a new spot near the post; a CT heard / seen near the post's lane makes the next jiggle come sooner
  defPostGoal(D) {
    const p = this.p, t = this.sim.time, PR = pace(this.sk).peekRate;
    if (D.still) return null;
    if (!D.next) { D.next = t + rnd(4, 8) / PR; D.shift = t + rnd(12, 18); }
    if (D.peekUntil && t < D.peekUntil) return { goal: D.peek, mode: 'hold', watch: D.watch, tol: 0.6 };
    const calm = !(this.enemy && t - this.lastSeen < 3) && t - this.lastDamaged > 3 && p.hp > 60 && !p.reloadEnd;
    if (BOT_TUNING.defJiggle && t > D.next && calm && dist2(p.pos.x, p.pos.z, D.pos[0], D.pos[1]) < 1.6) {
      D.next = t + rnd(5, 10) / PR;
      const w = D.watch[0], dx = w[0] - D.pos[0], dz = w[1] - D.pos[1], d = Math.hypot(dx, dz) || 1, k = rnd(2, 3);
      const pk = losSpot(this.sim, D.pos[0] + dx / d * k, D.pos[1] + dz / d * k, 1.2, w);
      if (pk) { D.peek = pk; D.peekUntil = t + rnd(0.8, 1.5); bump('tDefault.jiggle'); return { goal: pk, mode: 'hold', watch: D.watch, tol: 0.6 }; }
    }
    if (t > D.shift && calm) {
      D.shift = t + rnd(12, 18);
      const v = losSpot(this.sim, (D.home || D.pos)[0], (D.home || D.pos)[1], 2.5, D.watch[0]);
      if (v) { D.pos = v; bump('tDefault.shift'); }
    }
    return null;
  }
  // siteSweep: the first non-carrier T on a quiet site (no CT seen there for 5 s) clears its corners (two unclaimed CT hold spots, gun on each); the
  // next holds a CT rotation exit off-angle for the pick; the rest (and a sweeper whose corners are clear) cover from a tAngle spot. A contact ends a job.
  sweepGoal(site) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    // (only after a default: its scouting is what says the site is quiet; in an exec the CTs are there, just hidden - the sweep cost those rounds 54% -> 43%)
    if (sim.bomb || !(team.plan && team.plan.def && team.plan.def.done)) return null;
    const SW = team.sweep && team.sweep.site === site && team.sweep.round === sim.liveStart ? team.sweep : (team.sweep = { site, round: sim.liveStart, n: 0, claimed: new Set(), exits: new Set() });
    let J = this.sweep && this.sweep.round === sim.liveStart && this.sweep.site === site ? this.sweep : null;
    if (!J) {
      if (dist2(p.pos.x, p.pos.z, ...center(SITES[site])) > 16 * MK) return null;
      const hot = [...team.recentEnemies(5)].some(c => (c.kind === 'see' || c.kind === 'hit') && (c.zone?.w[site] || 0) >= 0.7);
      if (hot) return null;
      const k = SW.n++, x = Math.random();
      const job = BOT_TUNING.sweepClear ? (k === 0 ? 'clear' : k === 1 ? (x < 0.7 ? 'hunt' : 'clear') : k === 2 ? (x < 0.5 ? 'hunt' : 'cover') : 'cover')
        : (k === 1 || (k === 2 && x < 0.4) ? 'hunt' : 'cover');   // (sweepClear off: no corner-clearing walks - they pulled Ts off the planter; the 2nd arrival (and sometimes the 3rd) hunts)
      J = this.sweep = { round: sim.liveStart, site, job, list: [], until: t + 25 };
      if (job === 'clear') {
        const corners = SPOTS[site].hold.concat((HOLDS[site] || []).map(h => h.pos)).filter(c => !SW.claimed.has(c[0] + ',' + c[1]));
        corners.sort((a, b) => dist2(a[0], a[1], p.pos.x, p.pos.z) - dist2(b[0], b[1], p.pos.x, p.pos.z));
        for (const c of corners.slice(0, 2)) { SW.claimed.add(c[0] + ',' + c[1]); J.list.push(c); }
      } else if (job === 'hunt') {
        const exits = SPOTS[site].watchT.filter(e => !SW.exits.has(e[0] + ',' + e[1]));
        const e = exits.length ? exits[Math.floor(Math.random() * exits.length)] : null;
        const sp = e ? losSpot(sim, e[0], e[1], 9 * MK, e, 4 * MK, 20) : null;
        if (sp) { SW.exits.add(e[0] + ',' + e[1]); J.spot = sp; J.exit = e; } else J.job = 'cover';
      }
      J.job0 = J.job; bump('sweep.' + J.job);
    }
    if (t > J.until || (this.enemy && this.visible) || t - this.lastDamaged < 1) J.job = 'cover';
    if (J.job === 'clear') {
      while (J.list.length && dist2(p.pos.x, p.pos.z, J.list[0][0], J.list[0][1]) < 3) J.list.shift();
      if (!J.list.length) { J.job = 'cover'; bump('sweep.cleared'); return null; }
      const c = J.list[0];
      this.idleWhy = 'sweep'; this.idleWhyAt = t;
      return { goal: c, mode: 'move', tol: 2.5, look: c };
    }
    if (J.job === 'hunt') {
      this.idleWhy = 'sweep'; this.idleWhyAt = t;
      return { goal: J.spot, mode: 'hold', watch: [J.exit], tol: 0.8 };
    }
    return null;
  }
  tAngle(site, cur) {
    const p = this.p, team = this.team, S = SITES[site], watch = SPOTS[site].watchT, holds = HOLDS[site] || [], marks = team.marks(0.4);
    const score = (c) => {
      const y = heightAt(c[0], c[1]), eye = [c[0], y + 1.62 * BK, c[1]];
      let seen = 0, ex = 0, cov = 0, sm = 0;
      for (const w of watch) if (!wallBlocked(eye, [w[0], heightAt(w[0], w[1]) + 1.5 * BK, w[1]])) seen++;
      for (const h of holds) if (!wallBlocked([h.pos[0], heightAt(h.pos[0], h.pos[1]) + 1.62 * BK, h.pos[1]], [c[0], y + 1.0 * BK, c[1]])) ex++;
      for (const m of marks) { const d = dist2(m.x, m.z, c[0], c[1]); if (d >= 3 && d <= 34 * MK && !wallBlocked(eye, [m.x, standHeight(m.x, m.z, m.y) + 1.45 * BK, m.z])) { cov += m.conf; sm++; } }
      const sc = 1.4 * Math.min(seen, 3) + 2.6 * cov - 0.35 * Math.max(0, ex + sm - 2) - 0.04 / MK * dist2(p.pos.x, p.pos.z, c[0], c[1]);
      return { c, sc, seen, ex: ex + sm, poor: seen === 0 || ex + sm >= 0.75 * (holds.length + marks.length) };
    };
    const cands = []; for (let i = 0; i < 12; i++) cands.push(score(randomWalkableIn(S)));
    let best = cands[0];
    for (const k of cands) if (k.sc > best.sc) best = k;
    if (cur) { const o = score(cur); if (best.sc < o.sc + 1.0) return null; }
    else { const f = cands[0]; bump('tmem.angle.pick'); bump('tmem.angle.scoreFirst', f.sc); bump('tmem.angle.scoreChosen', best.sc); bump('tmem.angle.seenFirst', f.seen); bump('tmem.angle.seenChosen', best.seen); bump('tmem.angle.exFirst', f.ex); bump('tmem.angle.exChosen', best.ex); if (f.poor) bump('tmem.angle.poorFirst'); if (best.poor) bump('tmem.angle.poorChosen'); if (marks.length) bump('tmem.angle.withMarks'); }
    return best;
  }

  objectiveT() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const bomb = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    const site = team.siteT();
    if (this.siteFor !== site) { this.siteFor = site; this.siteSpot = null; this.plantSpot = null; }
    const role = team.roles.get(p.id);
    if (bomb) {
      const sw = this.ppSwingGoal(bomb);
      if (sw) return sw;
      const pk = this.ppPickGoal(bomb);
      if (pk) return pk;
      const pp = BOT_TUNING.ppSpots ? this.postPlant(bomb) : null;
      if (pp) return pp;
      if (!this.guardSpot) this.guardSpot = randomWalkableIn({ x0: Math.floor(bomb.x - 7), z0: Math.floor(bomb.z - 7), x1: Math.ceil(bomb.x + 7), z1: Math.ceil(bomb.z + 7) });
      return { goal: this.guardSpot, mode: 'hold', watch: SPOTS[bomb.site].watchT };
    }
    if (role && role.def && !(sim.drops.some(d => d.kind === 'c4') && this.nearestTo(sim.drops.find(d => d.kind === 'c4')))) {
      if (TACTICS.midTake?.any && !role.midGo) {   // (his post lies beyond the ground to be taken first)
        if (this.utilGoal && this.utilGoal.setup) { const g = this.setupGoal(); if (g) return g; }
        if (this.setupWay(role)) { const g = this.setupGoal(); if (g) return g; }
        const w = this.midTakeWait(role); if (w) return w;
      }
      this.idleWhy = 'default'; this.idleWhyAt = t;
      if (BOT_TUNING.defPlay && this.sk.tac >= 1) { const dg = this.defPostGoal(role.def); if (dg) return dg; }
      return { goal: role.def.pos, mode: 'hold', watch: role.def.watch, tol: 1.2 };
    }
    { const DF = team.plan && team.plan.def;   // defStage: hold the stage until the team goes
      if (DF && DF.stageBy && (!DF.go || (role && role.goAt > t)) && role && role.stage && role.route.includes(role.stage) && dist2(p.pos.x, p.pos.z, role.stage[0], role.stage[1]) < 3) {
        const nx = role.route[role.route.indexOf(role.stage) + 1] || center(SITES[site]);
        this.idleWhy = 'defStage'; this.idleWhyAt = t;
        return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [nx], tol: 50 };
      } }
    const long = this.longOpening();
    if (long) {
      const goal = this.longOpeningGoal(long, role);
      if (goal) return goal;
    }
    if (role && role.noise) { const ng = this.noiseGoal(role); if (ng) { this.idleWhy = 'noise'; this.idleWhyAt = t; return ng; } }   // (smokeFireT fake-stay)
    if (role && BOT_TUNING.awpHoldT && role.awpT === undefined && !p.c4 && !this.c4p && sniperOf(p) && t - sim.liveStart > 0.3) this.planAwpT(role);   // (batch B: once per AWPer and round, after the C4 pass)
    if (role && role.awpT && BOT_TUNING.defStage && team.plan && team.plan.def && team.plan.def.done) { role.awpT = null; bump('tDefault.awpJoin'); }   // (the AWPer joins the committed hit)
    if (role && role.awpT) { const ao = this.awpTGoal(role); if (ao) { this.idleWhy = 'awpHold'; this.idleWhyAt = t; return ao; } }
    { const tpk = this.tunnelPick(role); if (tpk) return tpk; }
    // setups: a lineup to throw, then the hidden stage until the group goes
    const fd = sim.drops.find(d => d.kind === 'c4'), fetch = !!fd && !(fd.forId && fd.forId !== p.id && t < fd.forUntil) && this.nearestTo(fd);   // (a dropped bomb comes first)
    if (fetch && this.utilGoal && this.utilGoal.setup) this.utilGoal = null;
    if (this.utilGoal && this.utilGoal.setup) { const g = this.setupGoal(); if (g) return g; }
    { const H = team.hit;
      if (H && !fetch && !H.go && H.live === sim.liveStart && H.site === site && H.ids.has(p.id)) {
        const m = H.ids.get(p.id), S = SETUPS.T[site + ':' + m.l], s = S.stage[m.k % S.stage.length];
        this.idleWhy = 'defStage'; this.idleWhyAt = t;
        return { goal: s, mode: 'hold', watch: [S.first || center(SITES[site])], tol: 0.8 };
      }
      if (!fetch && !(H && H.live === sim.liveStart) && this.setupWay(role)) { const g = this.setupGoal(); if (g) return g; } }
    // approach route via points (dropped once passed)
    let via = null;
    if (role && role.route.length) {
      const v = this.laneVia(role.route[0]);
      if (dist2(p.pos.x, p.pos.z, v[0], v[1]) < 3) role.route.shift();
      via = this.laneVia(role.route[0]) || null;
    }
    // pistol round, Mid 5v5 (pistolMid): the approach, then this slot's spot of the stage until the team ends the fight
    if (role && role.pm) {
      if (!team.pm || team.pm.done) role.pm = null;
      else if (via) return { goal: via, mode: 'move', tol: 2.5 };
      else { this.idleWhy = 'pm'; this.idleWhyAt = t; return this.pmGoal(role.pm.slot); }
    }
    { const w = this.midTakeWait(role); if (w) return w; }
    // T eco group: the front bot regroups (<= 4 s per stop)
    if (role && role.eco && BOT_TUNING.ecoGroup && this.ecoWait(role, via)) { this.idleWhy = 'ecoWait'; this.idleWhyAt = t; return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: via ? [via] : SPOTS[site].watchT, tol: 50 }; }
    // walking to a plant-setup lineup (plantUtil): throw it from there
    if (this.utilGoal && !this.utilGoal.setup) {
      const u = this.utilGoal;
      if (t > u.until || !(p.nades[u.id] > 0) || p.c4) this.utilGoal = null;
      else if (dist2(p.pos.x, p.pos.z, u.pos[0], u.pos[1]) < 0.3 && Math.hypot(p.vel.x, p.vel.z) < 0.5) {
        this.utilGoal = null; this.nadeCd = 0;
        if (u.loose ? this.startThrow(u.id, u.target, u.why) : this.exactThrow(u.id, u.target, u.why)) { this.idleWhy = 'util'; this.idleWhyAt = t; return { goal: [p.pos.x, p.pos.z], mode: 'move', tol: 50 }; }   // (stand still, as validated: think hands over to the throw)
        this.nadeCd = t + 1; stat('plant_lineupMiss');
      } else return { goal: u.pos, mode: 'move', tol: 0.25, precise: true, look: [u.target.x, u.target.z] };
    }
    // T bait (planBait): the baiter holds the entry of the other site; the rest wait at their last via-point until the team has read the CTs (<= 31 s)
    { const BT = team.plan && team.plan.bait;
      if (BT && !BT.decided && role && !via && t - sim.liveStart < 31 && !(BOT_TUNING.baitDropped && this.sk.tac >= 1 && sim.drops.some(d => d.kind === 'c4'))) {   // (round3_fix, baitDropped: a bomb on the floor is fetched first)
        const rb = role.bait;
        if (rb) {
          if (!rb.fought && this.lastSeen > sim.liveStart) { rb.fought = t; bump('bait.fight'); }
          if (rb.fought && rb.util >= 1 && !rb.leaveAt) rb.leaveAt = t + rnd(8, 12);
          if (rb.leaveAt && t > rb.leaveAt && p.hp > 30) { role.bait = null; role.route = ((TACTICS.routes[BT.site === 'A' ? 'B' : 'A'][0] || {}).via || []).slice(); bump('bait.leave'); }   // (spent its utility and took its fight: back to the group)
          else { this.idleWhy = 'baiter'; this.idleWhyAt = t; return { goal: rb.pos, mode: 'hold', watch: SPOTS[rb.site].watchT, tol: 1.2 }; }
        } else if (role.bw) {
          if (!role.bwDone) { role.bwDone = true; bump('bait.wait'); }
          this.idleWhy = 'baitWait'; this.idleWhyAt = t;
          return { goal: role.bw, mode: 'hold', watch: SPOTS[site].watchT, tol: 2 };
        }
      } }
    if (p.c4) {
      const wait = this.carrierWait(role, via || this.plantSpot || center(SITES[site]));
      if (wait) { this.idleWhy = 'grpWait'; this.idleWhyAt = t; return wait; }
      const gy = PLANT_ZONES[site].y;
      if (!BOT_TUNING.plantSetup) {
        if (!this.plantSpot) this.plantSpot = plantSpotIn(site);
        return via ? { goal: via, mode: 'move', tol: 2.5 } : { goal: this.plantSpot, gy, mode: 'plant', tol: 0.45 };
      }
      if (!this.plantSpot) { this.plantSpot = this.pickPlant(site, role && role.route.length ? role.route[role.route.length - 1] : null); this.plantChk = false; this.plantRepicks = 0; }
      if (via) return { goal: via, mode: 'move', tol: 2.5 };
      const dS = dist2(p.pos.x, p.pos.z, this.plantSpot[0], this.plantSpot[1]);
      // closing in: pick once more with the latest intel (a CT seen on the way changes which corner is safe)
      if (!this.plantChk && dS < 9 * MK) { this.plantChk = true; const s2 = this.pickPlant(site, null, this.plantSpot); if (s2[0] !== this.plantSpot[0] || s2[1] !== this.plantSpot[1]) { this.plantSpot = s2; stat('plant_repickNear'); } }
      // on the spot, not planting yet: a CT we know of sees part of us here -> another spot it doesn't see (twice at
      // most, never late); with no such spot the plant goes ahead
      if (dS < 1.5 && !p.planting && this.plantRepicks < 2 && sim.phaseEnd - t > 15 && t >= this.plantGateAt) {
        this.plantGateAt = t + 0.3;
        const thr = this.plantThreats(1.5);
        if (thr.length && this.plantSeenFrom(thr, p.pos.x, p.pos.z)) {   // (where the body really is)
          const s2 = this.pickPlant(site, null, null, true);
          if (dist2(s2[0], s2[1], this.plantSpot[0], this.plantSpot[1]) > 1 && !this.plantSeenFrom(thr, s2[0], s2[1])) { this.plantRepicks++; this.plantSpot = s2; stat('plant_repickSeen'); }
          else { this.plantRepicks = 2; stat('plant_seenNoAlt'); }
        }
      }
      return { goal: this.plantSpot, gy, mode: 'plant', tol: 0.45, precise: true };
    }
    // dropped bomb: the nearest bot fetches it (a human T near it may not bother)
    const drop = sim.drops.find(d => d.kind === 'c4');
    if (drop && !(drop.forId && drop.forId !== p.id && t < drop.forUntil) && !(this.c4Ban && this.c4Ban.id === drop.id && t < this.c4Ban.until) && (this.nearestTo(drop) || dist2(p.pos.x, p.pos.z, drop.x, drop.z) < 6)) {
      // no progress towards it for C4_STALL seconds (an unreachable spot): drop it as a goal for this bot for a while, and let the next-nearest T fetch it
      const eff = dist2(p.pos.x, p.pos.z, drop.x, drop.z) + (Math.abs(drop.y - p.pos.y) > 1.5 ? 4 : 0), f = this.c4Fetch;
      if (!f || f.id !== drop.id || t - f.seen > 1.5) this.c4Fetch = { id: drop.id, best: eff, at: t, seen: t };
      else {
        f.seen = t;
        if (eff < f.best - 0.5) { f.best = eff; f.at = t; }
        else if (t - f.at > C4_STALL) { this.c4Ban = { id: drop.id, until: t + C4_BAN }; this.c4Fetch = null; this.path = null; this.pathGoal = null; stat('c4Fetch_stall'); }
      }
      if (!(this.c4Ban && this.c4Ban.id === drop.id && t < this.c4Ban.until)) return { goal: [drop.x, drop.z], gy: drop.y, mode: 'move', tol: 0.4 };
    }
    if (BOT_TUNING.siteSweep && this.sk.tac >= 1 && !p.c4 && !via) { const sw = this.sweepGoal(site); if (sw) return sw; }
    // the bomb is about to go down: cover the planter from a spot that watches the retake lanes onto it, body hidden
    const PC = BOT_TUNING.plantSetup && this.tacRoll ? team.plantCtx() : null;
    if (PC && PC.site === site && PC.id !== p.id && dist2(p.pos.x, p.pos.z, PC.x, PC.z) < 32 * MK && !(role && role.lurk && t - sim.liveStart < 45)) {
      const g = this.coverGoal(PC);
      if (g) return g;
    }
    // lurker: hold the other site's approach, then join the plant late
    if (role && role.lurk && t - sim.liveStart < 45) {
      if (!role.lurkWatch) role.lurkWatch = lurkWatch(role.lurk);
      this.idleWhy = 'lurk'; this.idleWhyAt = t;
      return { goal: role.lurk, mode: 'hold', watch: role.lurkWatch };
    }
    if (via && role.rush && t - sim.liveStart < 50 && !this.urgent()) {
      // a rush goes in together: the one in front waits (briefly) at each stretch for a strung-out group
      const mates = team.members().filter(q => q !== p && (team.roles.get(q.id) || {}).rush && (team.roles.get(q.id) || {}).grp === role.grp);
      const dMe = dist2(p.pos.x, p.pos.z, via[0], via[1]), key = via[0] + ',' + via[1];
      if (mates.length && !mates.some(q => dist2(q.pos.x, q.pos.z, via[0], via[1]) < dMe + 4 * MK) && mates.some(q => dist2(q.pos.x, q.pos.z, p.pos.x, p.pos.z) > 7 * MK)) {
        if (this.grpWait !== key) { this.grpWait = key; this.grpWaitAt = t; }
        if (t - this.grpWaitAt < (BOT_TUNING.execFast && this.sk.tac >= 1 ? 1.3 : 2.5) && !this.noWait) { this.idleWhy = 'grpWait'; this.idleWhyAt = t; return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [via], tol: 50 }; }
      }
    }
    if (via) { const aw = this.awpTrail(via); if (aw) return aw; return this.tGo({ goal: via, mode: 'move', tol: 2.5 }); }
    if (!this.siteSpot) {
      const A = BOT_TUNING.tAngle && this.sk.tac >= 1 ? this.tAngle(site, null) : null;   // (misc 3: the best of 12 cells for what it covers / how exposed it is)
      this.siteSpot = A ? A.c : randomWalkableIn(SITES[site]);
      this.siteAt = t; this.siteRev = team.memRev;
    } else if (BOT_TUNING.tAngle && BOT_TUNING.tMemory && this.sk.tac >= 1 && team.memRev !== this.siteRev && t - this.siteAt > 5 && t - this.lastSeen > 1 && dist2(p.pos.x, p.pos.z, this.siteSpot[0], this.siteSpot[1]) < 4) {
      this.siteRev = team.memRev;   // (news of a CT since the spot was taken: a better angle against it, if there is one)
      const A = this.tAngle(site, this.siteSpot);
      if (A) { this.siteSpot = A.c; this.siteAt = t; bump('tmem.angle.repick'); }
    }
    { const aw = this.awpTrail(this.siteSpot); if (aw) return aw; }
    return this.tGo({ goal: this.siteSpot, mode: 'hold', watch: SPOTS[site].watchT });
  }

  longOpeningGoal(play, role) {
    const p = this.p, sim = this.sim, t = sim.time, D = TACTICS.longOpening;
    const entry = p.id === play.entry, trader = p.id === play.trade;
    const lead = sim.players.get(play.entry);
    const pop = BOT_TUNING.longPop && this.sk.tac >= 1;
    // (longPop: the entry swings out of its covered spot just after the pop, the trade 0.35 s behind, the rest 0.8 s)
    const delay = entry ? (pop ? 0.05 : 0) : !lead?.alive ? 0 : trader ? (pop ? 0.35 : 0.45) : (pop ? 0.8 : 1);
    const entrySpot = pop ? D.cover : D.entry;
    const heldEntry = !entry && lead?.alive && dist2(lead.pos.x, lead.pos.z, ...entrySpot) < 1.35;
    const go = !play.popAt ? Infinity : !pop ? play.popAt : Math.min(play.goAt ?? play.popAt, play.popAt + 2);
    if (!play.popAt || t < go + delay || (heldEntry && t < go + 2.5)) {
      const lineup = p.id === play.thrower && (!play.popAt || (pop && play.dbl && !play.f2 && p.nades.flashbang > 0));
      let spot = lineup ? D.flashFrom : entry ? entrySpot : trader ? D.trade : D.wait;
      if (spot === D.wait && D.waitOut && !play.popAt) {   // (the rest wait outside the neck, one cell each, so the thrower can walk through to its lineup)
        const rest = [...play.ids].filter(id => id !== play.entry && id !== play.trade && id !== play.thrower);
        spot = D.waitOut[Math.max(0, rest.indexOf(p.id)) % D.waitOut.length];
      }
      return { goal: spot, mode: 'hold', watch: [D.exit], tol: lineup ? 0.22 : spot === D.cover ? 0.3 : 0.65, precise: lineup || spot === D.cover };   // (the entry parks exactly on its cover: half a metre off it Long sees it)
    }
    if (dist2(p.pos.x, p.pos.z, ...D.exit) > 1.25) return { goal: D.exit, mode: 'move', tol: 1.2, look: pop ? TACTICS.ctPlan.long.holds[trader ? 1 : 0].pos : D.flashTarget };   // (longPop: pre-aim the near Long holds while swinging)
    role.longDone = true;
    if (isLongEntry(role.route[0])) role.route.shift();
    bump('longOpening.exit.' + (entry ? 'entry' : trader ? 'trade' : 'team'));
    return null;
  }

  objectiveCT() {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    const bomb = sim.bomb && !sim.bomb.done ? sim.bomb : null;
    const role = team.roleOf(p, this.role);
    if (role.ls && !bomb) this.longSmoke(role);
    if (!bomb && team.joinHeld(p)) {
      if (this.utilGoal && !(this.utilGoal.setup && this.utilGoal.setup.rt)) this.utilGoal = null;
      if (this.swing && !this.swing.sp) this.swing = null;
    }
    if (bomb) { this.cl = null; return this.retakeCT(bomb); }   // (passive_fix1: the clutch state ends with the plant - a stale cl.walk halved the retake / defuse run speed)
    { const o = this.sniperMid(role); if (o) return o; }
    if (BOT_TUNING.sniperPlay && adv(this.sk) && sniperOf(p) && SN_SITE[role.area] && role.hold && !role.hold.safe && !(role.hold.name === 'Long AWP' && !role.rotated && p.lastShot < sim.liveStart && this.lastDamaged < sim.liveStart && !team.pressure('A', 4).n)) {
      // a sniper on a site: a closed-in spot, on an entry no other sniper there watches (the early Long duel first, for the one who has it)
      const others = team.members().filter(q => q !== p).map(q => team.roles.get(q.id)).filter(r => r && r.area === role.area && r.hold && r.hold.safe).map(r => r.hold);
      const sh = BOT_TUNING.awpMid && role.area === 'A' && role.home === 'mid' ? SN_SITE.A.filter(h => h.name.startsWith('Short')) : SN_SITE[role.area];   // (from Mid: he takes Short)
      const L = sh.filter(h => h !== this.snLast && !others.includes(h)), M = L.filter(h => !others.some(o => o.safe === h.safe));
      role.hold = this.snLast = pick(M.length ? M : L.length ? L : SN_SITE[role.area]); role.lane = null; bump('sniper.site.' + role.hold.name);
    }
    if (this.sk.tac >= 1 && t - sim.liveStart < MID_HOLD_TIME && role.area === 'mid' &&
        !role.rotated && !role.fall && !role.roam && !role.rush && !(this.utilGoal && this.utilGoal.setup)) return this.midDoorHold();
    if (this.utilGoal && this.utilGoal.setup) { const g = this.setupGoal(); if (g) return g; }
    if (this.utilGoal) {
      const u = this.utilGoal;
      if (t > u.until || !(this.p.nades[u.id] > 0)) this.utilGoal = null;
      else if (u.strict) {   // an early throw: stand on the lineup cell, still, and throw only when the real grenade physics lands it within 1.5 m
        if (dist2(p.pos.x, p.pos.z, u.pos[0], u.pos[1]) < 0.35 && Math.hypot(p.vel.x, p.vel.z) < 0.5) {
          this.utilGoal = null; this.nadeCd = 0;
          if (this.strictNow(u.id, u.target, u.why, u.eu)) return { goal: [p.pos.x, p.pos.z], mode: 'move', tol: 50 };   // (stand still: think hands over to the throw)
          this.nadeCd = t + 1; u.eu.tries++; stat('early_lineupMiss');
          if (u.eu.tries >= 2) u.eu.done = true;
          return null;
        }
        return { goal: u.pos, mode: 'move', tol: 0.25, precise: true, look: [u.target.x, u.target.z] };
      }
      else if (dist2(p.pos.x, p.pos.z, u.pos[0], u.pos[1]) < 0.6 && Math.hypot(p.vel.x, p.vel.z) < 1) {
        this.utilGoal = null;
        this.nadeCd = 0;
        if (!this.startThrow(u.id, u.target, u.why)) this.nadeCd = t + 1;
        return null;
      } else return { goal: u.pos, mode: 'move', tol: 0.5, look: [u.target.x, u.target.z] };
    }
    // peek-trade: a teammate (or the player) is being shot close by: swing to where they are, aiming at the shooter
    const S = this.swing;
    if (S) {
      const k = this.sim.players.get(S.id);
      if (t > S.until || !k || !k.alive || p.hp <= 40) this.swing = null;
      else if (!(team.lost[role.area])) return { goal: S.pt, mode: 'hold', watch: [S.look], look: S.look, tol: S.blind ? 0.8 : 3.5 };
    }
    // (batch C, clutchCT) the last CT against 2+ Ts before the plant plays the angle: no jobs / peeks / rushes, sound-driven walk and stops
    if (BOT_TUNING.clutchCT && this.sk.tac >= 1) { const o = this.clutchCT(role); if (o) return o; }
    { const o = this.joinGoal(role) || this.holdUp(role); if (o) return o; }
    // eco / pistol group play
    if (role.rush) { const o = this.rushGoal(role); if (o) return o; }
    if (role.roam) { const o = this.roamGoal(role); if (o) return o; }   // (run 3: CT roam)
    // back-fire flank: go round behind the committed Ts
    const F = role.flank;
    if (F) {
      if (t > F.until || p.hp <= 40 || (F.arrived && t - this.lastDamaged < 0.5)) { role.flank = null; BOT_STATS.flankEnd = (BOT_STATS.flankEnd || 0) + 1; }
      else {
        while (F.via.length && dist2(p.pos.x, p.pos.z, F.via[0][0], F.via[0][1]) < 3) F.via.shift();
        if (F.via.length) return { goal: F.via[0], mode: 'move', tol: 2.5 };
        if (!F.arrived) { F.arrived = t; if (dist2(p.pos.x, p.pos.z, F.fl.pos[0], F.fl.pos[1]) < 3) BOT_STATS.flankArrive = (BOT_STATS.flankArrive || 0) + 1; }
        return { goal: F.fl.pos, mode: 'hold', watch: F.fl.watch, tol: 0.8 };
      }
    }
    if (role.op) { const o = this.outpostGoal(role.op); if (o) return o; }
    // long blocker: hold the long corner (util first), then fall back to the site; calls for help when hit
    const blk = role.block;
    if (blk && !blk.done && blk.long) {   // Long control (ctLong): walk the loop (if any), then hold the spot until TeamBrain.longEval gives Long up; no timer
      if (blk.via && blk.via.length) {
        while (blk.via.length && dist2(p.pos.x, p.pos.z, blk.via[0][0], blk.via[0][1]) < 3) blk.via.shift();
        if (blk.via.length) return { goal: blk.via[0], mode: 'move', tol: 2.5 };
      }
      if (!blk.arrived && dist2(p.pos.x, p.pos.z, blk.pos[0], blk.pos[1]) < 2.5) {
        blk.arrived = t; bump('long.inPlace'); bump('long.inPlaceAtSum', Math.round(t - sim.liveStart));
        if (blk.door) { bump('long.doors.inPlace'); bump('long.doors.inPlaceAtSum', Math.round(t - sim.liveStart)); }   // (ctLongDoors: at the doors spot; the Ts need ~37 m from their spawn to the gap)
        else if (blk.stepAt) bump('long.fall1.inPlace');
      }
      return { goal: blk.pos, mode: 'hold', watch: blk.watch, tol: 0.7 };
    }
    if (blk && !blk.done) {
      if (!blk.thrown && !this.has('incgrenade') && !this.has('smokegrenade')) blk.thrown = true;
      const hurt = t - this.lastDamaged < 2 || (this.enemy && this.visible && team.pressure('A', 4).n >= 2);
      const heard = blk.thrown && team.heat(blk.pos[0], blk.pos[1], 26 * MK, 3) > 0.45;   // Ts coming up the long
      if (hurt || heard || t > blk.until || (blk.thrown && t - this.lastSeen < 0.5 && this.lastSeen > this.sim.liveStart)) {
        blk.done = true;
        if (hurt || heard || this.lastSeen > this.sim.liveStart) team.call('A', hurt ? 2.2 : 1.4, 1);
        BOT_STATS.blockFall = (BOT_STATS.blockFall || 0) + 1;
      } else return { goal: blk.pos, mode: 'hold', watch: blk.watch, tol: 0.7 };
    }
    // a pushed Mid player falls back to CT Mid
    if (role.fall && t < role.fall.until && !team.lost[role.area]) { const M = TACTICS.ctPlan.midFall; return { goal: M.pos, mode: 'hold', watch: M.watch, tol: 1 }; }
    // the site is being taken by several Ts: rotators regroup at once; its own defenders (fallback 'smart') first spend a
    // moment on it (a shot, the entry molly from ctUtility) and then fall back too instead of dying alone on it
    if (this.fallingBack(role)) {
      if (BOT_TUNING.ctSiteHide && this.sk.tac >= 1) { const o = this.siteHideGoal(role.area); if (o) return o; }   // (batch D: a closed cell inside / next to the site, not the spawn staging)
      const S = TACTICS.staging[role.area];
      if (!this.fallSpot || this.fallFor !== role.area) { this.fallSpot = pick(S.fallback); this.fallFor = role.area; }   // (re-picked when sent to the other site)
      return { goal: this.fallSpot, mode: 'hold', watch: S.watch, tol: 1 };
    }
    if (role.peek && !this.peekDone && BOT_TUNING.commit && team.pressure(role.area, 6).p > 1.2) { this.peekDone = true; role.peek = null; }   // the site is under attack: no wandering off
    if (role.peek && !this.peekDone) {
      const contact = this.lastSeen > sim.liveStart && t - this.lastSeen > 0.4;
      if (t > role.peekUntil || contact || t - this.lastDamaged < 0.5 || role.area !== role.peek.area) {
        this.peekDone = true;
        if (contact) { BOT_STATS.peekContacts++; if (role.peek.area !== 'mid') team.call(role.peek.area, 0.8, 1); }
      } else {
        if (this.peekJump === null) this.peekJump = this.jumpPeekRoll();   // (an early peek from the round plan; a passive peek rolled it already)
        return { goal: role.peek.pos, mode: 'hold', watch: role.peek.watch, tol: 0.7, jump: this.peekJump };
      }
    }
    // just fought from this spot (shot, got hit, saw someone): they know where we are and expect a re-peek, a grenade
    // or a pre-fire there -> re-hold the same lane from a different spot (or at least a step off the known one)
    if (BOT_TUNING.reposition && LANES[role.area] && this.holding && !this.visible && t - this.repoAt > pace(this.sk).repoMin && p.hp > 25) {
      const fought = Math.max(p.lastShot || -99, this.lastDamaged);   // (we gave our position away: fired or got hit)
      if (fought > sim.liveStart && fought > this.repoAt && t - fought > 1.2 && t - fought < 6 && team.pressure(role.area, 4).n < 2) {
        const used = new Set();
        for (const q of team.members()) { const r = team.roles.get(q.id); if (r && r.area === role.area && q !== p) used.add(r.hold); }
        const near = HOLDS[role.area].filter(h => h !== role.hold && !used.has(h) && !h.awpOnly && dist2(h.pos[0], h.pos[1], p.pos.x, p.pos.z) < 9 * MK && (!role.lane || holdLanes(role.area, h).some(x => x.L === role.lane)));
        this.repoAt = t; this.micro = null;
        // hit there (they know exactly where we are): another spot for the same lane; only shot from there: an off-angle step
        const a = holdAlts(role.area, role.hold, role.lane);
        if (near.length && (t - this.lastDamaged < 6 || !a.length)) { role.hold = pick(near); stat('ctShift'); }
        else if (a.length) { this.micro = { pos: pick(a), hold: role.hold, lane: role.lane, until: t + rnd(6, 10) }; this.microAt = this.micro.until; stat('ctShiftStep'); }
      }
    }
    if (BOT_TUNING.ctVariety && !this.cl) { const o = this.activePlay(role, team); if (o) return o; }   // (a clutching CT does not run the passivity watchdog: waiting out the clock is its win condition)
    if (role.hold && role.hold.name === 'Mid Doors AWP' && BOT_TUNING.awpHoldCT && team.midSmokes().length) { const alt = HOLDS.mid.find(h => h.awpOnly); if (alt) { role.hold = alt; bump('awpHoldCT.smokeFallback'); } }   // (the Doors lane is smoked: the Hollow hold behind it)
    if (role.area === 'mid' && this.sk.tac >= 1 && role.hold === HOLDS.mid[1]) return this.midGap();
    let goal = role.hold.pos, lanes = null;
    const covered = new Set();
    if (BOT_TUNING.laneHold && LANES[role.area]) {
      // micro-adjustments while it is quiet: a step to a nearby cell that keeps the lane (and nothing new) in view, then back
      if (this.micro && (t > this.micro.until || this.micro.hold !== role.hold || (this.micro.lane && this.micro.lane !== role.lane))) this.micro = null;
      if (!this.micro && this.holding && t > this.microAt && t - this.lastSeen > 3 && !p.reloadEnd && team.pressure(role.area, 8).p < 0.6) {   // (only while it is quiet)
        const MI = pace(this.sk).micro, ms = MI[0] / 4;   // (a faster bot also steps back sooner: the share of time spent off the hold stays the old one)
        this.microAt = t + rnd(MI[0], MI[1]) * (this.sk.tac < 1 ? 1.6 : 1);
        const a = holdAlts(role.area, role.hold, role.lane);
        if (a.length) this.micro = { pos: pick(a), hold: role.hold, lane: role.lane, until: t + rnd(3, 6) * ms };
      }
      if (this.micro) goal = this.micro.pos;
      // pre-aim the assigned lane; the hold's other exposed lanes get a quick check now and then
      const own = holdLanes(role.area, role.hold).map(x => x.L), main = role.lane || own[0];
      if (main) {
        lanes = [main].concat(own.filter(l => l !== main));
        for (const q of team.members()) { const r = team.roles.get(q.id); if (q !== p && r && r.area === role.area && r.lane) covered.add(r.lane); }   // (checked less often)
        // the T entries this hold hides from: the whole body (and the gun on the main lane) out of their view
        if (BOT_TUNING.conceal) {
          const C = ctConceal(sim, role.area, goal, lanes);
          if (C.ok) return { goal: C.pos, mode: 'hold', watch: role.hold.watch, tol: 0.7, lanes, covered, hide: C.hideL, precise: C.moved || C.hideL.length > 0 };
        }
      }
    }
    return { goal, mode: 'hold', watch: role.hold.watch, tol: 0.7, lanes, covered };
  }

  // his spot in the outpost: never a mate's, another one every 10-18 s while it is quiet
  outpostGoal(r) {
    const team = this.team, O = team.op, t = this.sim.time;
    if (!O || team.lost[TACTICS.outpost.site]) return null;
    if (!r.h || r.st !== O.state || (t > r.shift && !this.visible && t - this.lastSeen > 4 && t - this.lastDamaged > 4)) {
      const L = TACTICS.outpost[O.state], taken = team.members().map(q => q !== this.p && (team.roles.get(q.id) || {}).op).filter(Boolean).map(o => o.h);
      const free = L.filter(h => h !== r.h && !taken.includes(h)), fit = free.filter(h => !!h.awp === !!r.awp);
      r.h = pick(fit.length ? fit : free.length ? free : L); r.st = O.state; r.shift = t + rnd(10, 18);
    }
    return { goal: r.h.pos, mode: 'hold', watch: r.h.watch, tol: 0.6 };
  }

  // batch C (clutchCT): the last CT (no human on the team) against 2+ Ts, no plant yet, 12+ s on the clock. It stops being a Mid player / blocker / roamer / flanker, picks the site the pressure
  // points at (the hold of that site, kept for 4+ s; a second site only on clearly more pressure), and plays it: the passivity watchdog is off (the clock is its friend), it WALKS (silent) while a T
  // was heard / seen within 30 m in the last 3 s, and a fresh step within 16 m makes it stop, crouch and watch that spot for 2 s (5 s between two listens). Only what the team has heard / seen.
  clutchCT(role) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team;
    if (team.members(false).length !== 1 || team.aliveEnemies() < 2 || sim.phaseEnd - t < 12 || p.planting) { this.cl = null; return null; }
    let C = this.cl;
    if (!C) {
      C = this.cl = { t0: t, site: null, at: -99, sw: -99, walk: false, listenUntil: 0, nextListen: 0, lp: null };
      bump('clutch.ct.start'); bump('clutch.ct.n' + Math.min(4, team.aliveEnemies()));
      role.peek = null; role.job = null; role.roam = null; role.rush = null; role.flank = null; role.fake = null; role.fall = null; role.support = null; if (role.block) role.block.done = true;
    }
    if (t - C.at > 2.5) {
      C.at = t;
      const pa = team.pressure('A', 8), pb = team.pressure('B', 8);
      let s = C.site;
      if (!s) { s = pa.p > pb.p + 0.3 ? 'A' : pb.p > pa.p + 0.3 ? 'B' : (role.area === 'A' || role.area === 'B' ? role.area : (dist2(p.pos.x, p.pos.z, ...center(SITES.A)) < dist2(p.pos.x, p.pos.z, ...center(SITES.B)) ? 'A' : 'B')); }
      else { const cur = s === 'A' ? pa : pb, oth = s === 'A' ? pb : pa; if (oth.p > cur.p * 1.6 + 1.2 && t - C.sw > 4) s = s === 'A' ? 'B' : 'A'; }
      if (s !== C.site) {
        C.site = s; C.sw = t; role.area = s; role.rotated = s !== role.home; role.lockUntil = t + 1e6; role.hold = team.freeHold(s, new Set(), false, true); this.micro = null;
        bump('clutch.ct.site.' + s);
      }
    }
    let near = null;
    for (const c of team.contacts) { if (!c.id || t - c.t > 3) continue; const d = dist2(c.x, c.z, p.pos.x, p.pos.z); if (d < 30 && (!near || d < near.d)) near = { c, d }; }
    const wasWalk = C.walk; C.walk = !!near; if (C.walk && !wasWalk) bump('clutch.ct.walk');
    if (near && near.d < 16 && near.c.kind === 'step' && t - near.c.t < 1.2 && t >= C.nextListen && t >= C.listenUntil && !(this.enemy && this.visible)) { C.listenUntil = t + 2; C.nextListen = t + 7; C.lp = [near.c.x, near.c.z]; bump('clutch.ct.listen'); }
    if (t < C.listenUntil && C.lp && Math.hypot(p.vel.x, p.vel.z) < 6 * MOVE) return { goal: [p.pos.x, p.pos.z], mode: 'hold', crouch: true, watch: [C.lp], tol: 50 };
    return null;
  }
  // The things a CT does besides standing at its angle: the Mid job (take space / jiggle-peek), the fake rotate, and a
  // passivity watchdog that forces an action when nothing has happened for a (randomised) while
  activePlay(role, team) {
    const p = this.p, sim = this.sim, t = sim.time, el = t - sim.liveStart;
    const alive = team.members(false).length, enemies = team.aliveEnemies();
    const J = role.job;
    // fake rotate: show up at the other site for a while, then come home
    if (role.fake && BOT_TUNING.ctPassive) {
      const F = role.fake;
      if (t > F.until || p.hp <= 40 || team.lost[role.area] || role.rotated || team.rotation || team.pressure(role.area).p > 1) role.fake = null;   // real information beats the bluff
      else if (t > F.at) { if (!F.on) { F.on = true; BOT_STATS.fakeRot = (BOT_STATS.fakeRot || 0) + 1; } return { goal: F.hold.pos, mode: 'hold', watch: F.hold.watch, tol: 0.8 }; }
    }
    // 2vN: spend the grenades on the site we stay together on (smoke the entry lanes, burn the likely T spots)
    if (team.gather && this.tacRoll && this.gatherN > 0 && t >= this.nadeCd && !this.utilGoal && !(this.enemy && this.visible) && Object.keys(p.nades).length) {
      const site = team.gather.site, es = TACTICS.entries.filter(e => e.site === site);
      const e = es.length ? pick(es) : null;
      this.nadeCd = t + 2;
      if (e && this.has('smokegrenade') && !team.usedUtil(e.name + ':smoke', 10) && this.useEntryUtil('smokegrenade', e, e.smoke, 6 * MK, 'CT gather smoke')) { this.gatherN--; return null; }
      if (this.has('incgrenade')) {
        const pp = TACTICS.ctPlan.postPlant[site], q = pick(pp);
        if (!team.usedUtil('pp:' + Math.round(q[0] / 3) + ',' + Math.round(q[1] / 3), 10) && this.startThrow('incgrenade', { x: q[0], y: heightAt(q[0], q[1]), z: q[1] }, 'CT gather fire')) { team.markUtil('pp:' + Math.round(q[0] / 3) + ',' + Math.round(q[1] / 3)); this.gatherN--; return null; }
      }
      if (this.has('flashbang') && e && !team.usedUtil(e.name + ':flash', 8) && this.startThrow('flashbang', { x: e.pt[0], y: heightAt(e.pt[0], e.pt[1]) + 2.2, z: e.pt[1] }, 'CT gather flash')) { team.markUtil(e.name + ':flash'); this.gatherN--; return null; }
    }
    // the Mid job
    if (J && role.home === 'mid' && !role.rotated && BOT_TUNING.ctMidJob) {
      const covered = alive >= 3 && alive >= enemies - 1;   // numbers check: never push Mid alone / outnumbered
      if (J.kind === 'take') {
        if (p.hp <= 40 || el > 70 || team.lost.mid) { role.job = { ...J, kind: 'hold' }; BOT_STATS.midTakeEnd = (BOT_STATS.midTakeEnd || 0) + 1; }
        else if (!covered) { if (!J.pausedAt) J.pausedAt = t; }   // outnumbered right now: stand down (hold the angle); the paused time is credited back on recovery
        else if (BOT_TUNING.midPushReason && this.sk.tac >= 1 && !J.why && !(J.why = this.midReason())) { if (!J.blockedAt) { J.blockedAt = t; bump('midPush.block.take'); } if (!J.pausedAt) J.pausedAt = t; }   // (batch B: no reason to push = hold the Mid angle; asked again every tick)
        else {
          if (J.why && !J.whyN) { J.whyN = 1; bump('midPush.allow.take.' + J.why); }
          if (J.pausedAt) { if (J.until) J.until += t - J.pausedAt; J.pausedAt = 0; }
          if (!J.arrivedAt && dist2(p.pos.x, p.pos.z, J.pos[0], J.pos[1]) < 2.5) { J.arrivedAt = t; J.until = t + rnd(8, 16); BOT_STATS.midTake = (BOT_STATS.midTake || 0) + 1; }
          if (J.until && t > J.until) { role.job = { ...J, kind: 'hold' }; }   // done contesting: back to the CT Mid angle
          else return { goal: J.pos, mode: 'hold', watch: J.watch, tol: 0.8 };
        }
      } else if (J.kind === 'jiggle') {
        const PR = pace(this.sk).peekRate;   // (Easy: 1, the old timers exactly)
        if (J.peekUntil && t < J.peekUntil) return { goal: J.peekPos, mode: 'hold', watch: J.watch, tol: 0.7, jump: J.jump };
        if (!J.next) J.next = t + rnd(6, 12) / PR;
        if (t > J.next && covered && el > 5 && !(this.alert && t < this.alertUntil) && p.hp > 60 && !p.reloadEnd) {
          const near = HOLDS.mid.concat(TACTICS.ctPlan.midForward).filter(h => dist2(h.pos[0], h.pos[1], p.pos.x, p.pos.z) < 14 * MK && dist2(h.pos[0], h.pos[1], p.pos.x, p.pos.z) > 3);
          J.next = t + rnd(7, 14) / PR;
          if (near.length) { const h = pick(near); this.peekPartner(h.watch[0], 3.5, false); J.peekPos = h.pos; J.watch = h.watch; J.peekUntil = t + rnd(1.5, 2.8); J.jump = this.jumpPeekRoll(); BOT_STATS.jiggle = (BOT_STATS.jiggle || 0) + 1; bump('speed.jiggle'); return { goal: J.peekPos, mode: 'hold', watch: J.watch, tol: 0.7, jump: J.jump }; }
        }
      }
    }
    // passivity watchdog
    if (!BOT_TUNING.ctPassive || !this.tacRoll) return null;
    if (!this.actPos || dist2(p.pos.x, p.pos.z, this.actPos.x, this.actPos.z) > 3 || (this.enemy && this.visible) || t - this.lastDamaged < 3) { this.actPos = { x: p.pos.x, z: p.pos.z }; this.actAt = t; return null; }
    if (t - this.actAt < this.passN || el < 8 || p.hp <= 60 || this.utilGoal || p.reloadEnd || (role.block && !role.block.done) || team.recent(8).length) return null;
    const PC = pace(this.sk);
    this.actAt = t; this.passN = (role.home === 'mid' ? rnd(PC.passMid[0], PC.passMid[1]) : rnd(PC.pass[0], PC.pass[1])) * (team.style === 'ecoSave' ? 2.5 : 1);   // site holders act a bit sooner
    bump('speed.passAct');
    return this.passiveAction(role, team, alive, enemies);
  }
  passiveAction(role, team, alive, enemies) {
    const p = this.p, t = this.sim.time, x = Math.random();
    const siteMates = team.members().filter(q => (team.roles.get(q.id) || {}).area === role.area && !(team.roles.get(q.id) || {}).block).length;
    const bump = (k) => { BOT_STATS[k] = (BOT_STATS[k] || 0) + 1; };   // (top-level counters, not the util ones of stat())
    const isAwp = !!(p.inv[1] && WEAPONS[p.inv[1].id] && WEAPONS[p.inv[1].id].type === 'sniper');
    // 1) swap to another angle of the area (a faster bot swaps less and peeks more: the share moves to 2)
    if (x < 0.34 / pace(this.sk).peekRate || team.style === 'ecoSave') {
      const used = new Set(); for (const q of team.members()) { const r = team.roles.get(q.id); if (r && r.area === role.area && q.id !== p.id) used.add(r.hold); }
      for (let k = 0; k < 3; k++) { const h = team.freeHold(role.area, used, isAwp, !!role.rotated); if (h !== role.hold) { role.hold = h; break; } }
      bump('passRepo'); return null;
    }
    // 2) a shoulder peek / push for information (only with numbers, and a site keeps two players)
    if (x < 0.66 && !isAwp && alive >= 3 && alive >= enemies - 1 && (role.area === 'mid' || (siteMates >= 2 && !role.anchor))) {
      let pk = null;
      if (role.area === 'mid') {
        const f = pick(TACTICS.ctPlan.midForward); pk = { name: 'Mid push', area: 'mid', pos: f.pos, watch: f.watch };
        if (BOT_TUNING.midPushReason && this.sk.tac >= 1) { const w = this.midReason(); if (w) bump('midPush.allow.passive.' + w); else { bump('midPush.block.passive'); pk = null; } }   // (batch B)
      }
      else { const opts = TACTICS.peeks.filter(k => k.area === role.area && k.rifle); if (opts.length) pk = pick(opts); }
      if (pk && !this.peekPartner(pk.watch[0], 6, true)) pk = null;   // (run 4: never peek alone)
      if (pk) { role.peek = pk; role.peekUntil = t + rnd(6, 10); this.peekDone = false; this.peekJump = this.jumpPeekRoll(); bump('passPeek'); BOT_STATS.beh['speed.passPeek'] = (BOT_STATS.beh['speed.passPeek'] || 0) + 1; return null; }
    }
    // 3) take space with utility
    if (x < 0.86) {
      const es = TACTICS.entries.filter(e => e.site === role.area);
      if (es.length) {
        const e = pick(es), id = this.has('incgrenade') ? 'incgrenade' : this.has('smokegrenade') ? 'smokegrenade' : null;
        if (id && team.spend(id, role.area, null) && !team.usedUtil(e.name + ':' + WEAPONS[id].nade, 14) && this.useEntryUtil(id, e, id === 'incgrenade' ? e.fire : e.smoke, 8 * MK, 'CT take space')) { bump('passUtil'); return null; }
      }
    }
    // 4) the Mid player goes to help a site early (leaning on what the Ts have been doing)
    if (!isAwp && role.home === 'mid' && !role.rotated && !role.flank && !(role.lockUntil && t < role.lockUntil) && !(role.noSupportUntil && t < role.noSupportUntil)) {
      const m = memOf(this.sim), a = m.hist.A + 1, b = m.hist.B + 1, site = Math.random() < a / (a + b) ? 'A' : 'B';
      if (team.supportTo(p, site, 'passiveRot')) { bump('passRot'); return null; }
    }
    bump('passRepo');
    return null;
  }

  retakeCT(bomb) {
    const p = this.p, team = this.team;
    const R = team.retake;
    const dB = dist2(p.pos.x, p.pos.z, bomb.x, bomb.z);
    const go = !R || R.go || team.aliveEnemies() === 0;
    if (this.utilGoal && this.utilGoal.setup && this.utilGoal.setup.rt) {
      const J = this.utilGoal.setup;
      if (bomb.defuser || team.aliveEnemies() === 0 || (team.rt && team.rt.go && !J.go) || (this.enemy && this.visible)) this.utilGoal = null;
      else { const g = this.setupGoal(); if (g) return g; }
    } else if (this.rtuNext(bomb, dB)) { const g = this.setupGoal(); if (g) return g; }
    if (!go) {
      // on site already (hidden anchor): stay put until the team arrives
      if (dB < 14 * MK) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[bomb.x, bomb.z]], tol: 5 };
      const s = R.stage.get(p.id) || TACTICS.staging[bomb.site].spots[0];
      return { goal: s, mode: 'hold', watch: [[bomb.x, bomb.z]], tol: 1.2 };
    }
    const cover = R?.cover?.get(p.id);
    // Someone else is defusing: cover the assigned angle.
    if (bomb.defuser && bomb.defuser !== p.id) {
      if (cover) return { goal: cover.pos, mode: 'hold', watch: cover.watch, tol: 0.8 };
      if (!this.guardSpot) this.guardSpot = randomWalkableIn({ x0: Math.floor(bomb.x - 4), z0: Math.floor(bomb.z - 4), x1: Math.ceil(bomb.x + 4), z1: Math.ceil(bomb.z + 4) });
      return { goal: this.guardSpot, mode: 'hold', watch: SPOTS[bomb.site].watchCT, tol: 1.2 };
    }
    if (bomb.defuser === p.id) return { goal: [bomb.x, bomb.z], gy: bomb.y, mode: 'defuse', tol: 1.35 };
    // (batch C, clutchCT) the last CT against 2+ Ts plays the time: it waits crouched at its staging spot, watching the bomb, and starts the run so that it reaches the bomb with the defuse time + 9 s
    // to spare (path length / 6.5 m/s); a hit, or a T in view, ends the wait. The Ts that hunt it come to it; a run at once met every crossfire with 40 s on the clock.
    if (BOT_TUNING.clutchCT && this.sk.tac >= 1 && !(BOT_TUNING.ctNoWait && !team.hasHuman()) && R && R.go && dB > 8 && !bomb.defuser && team.members(false).length === 1 && team.aliveEnemies() === 2) {   // (batch D: ctNoWait - no waiting crouched at the staging for the clock)   // (1v2 only: against 3+ the save rules own the late window)
      const t = this.sim.time, need = (p.defuser ? this.sim.cfg.defuseKitTime : this.sim.cfg.defuseTime) + 9;
      if (!this.clr || this.clr.R !== R) this.clr = { R, eta: pathLenVia([p.pos.x, p.pos.z], [], [bomb.x, bomb.z]) / (5.2 * MOVE), n: 0 };
      if (t < bomb.explodeAt - need - this.clr.eta && t - this.lastDamaged > 2 && !(this.enemy && this.visible)) {
        if (!this.clr.n++) { bump('clutch.ct.wait'); }
        const s = R.stage.get(p.id) || TACTICS.staging[bomb.site].spots[0];
        return { goal: dist2(p.pos.x, p.pos.z, s[0], s[1]) < 30 * MK ? s : [p.pos.x, p.pos.z], mode: 'hold', watch: [[bomb.x, bomb.z]], tol: 1.2, crouch: true };
      }
      if (this.clr.n && !this.clr.go) { this.clr.go = true; bump('clutch.ct.go'); }
    }
    // (batch C, ctPostFight) the anchor that was alive on the site at the plant (not in the plan: it is within 14 m of the bomb) keeps its angle until the team arrives (0.6 s before the first group), a hit
    // or an enemy in view ends the wait; it never walks off to hide (the real saves are in saveGoal) - it used to run at the Ts the moment the retake started, alone
    if (BOT_TUNING.ctPostFight && this.sk.tac >= 1 && team.rkPlan && dB < 14 * MK && !team.rkPlan.assign.has(p.id) && R?.defuser !== p.id) {
      const t = this.sim.time, need = (p.defuser ? this.sim.cfg.defuseKitTime : this.sim.cfg.defuseTime) + 4;
      if (t < team.rkPlan.arrAt - 0.6 && bomb.explodeAt - t > need + 6 && t - this.lastDamaged > 1.5 && !(this.enemy && this.visible)) {
        if (!this.ppWait) { this.ppWait = true; bump('ppFight.anchorWait'); }
        return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [[bomb.x, bomb.z]], tol: 50 };
      }
      if (this.ppWait) { this.ppWait = false; bump('ppFight.anchorGo'); }
    }
    { const g = this.rtGoal(bomb, dB); if (g) return g; }   // (rtTogether: gather at the last covered point of the way in, go together)
    if (BOT_TUNING.ctSolo && adv(this.sk) && !team.rt && Number.isFinite(bomb.explodeAt) && team.members(false).length === 1 && team.aliveEnemies() > 0 && !bomb.defuser) { const g = this.soloRetake(bomb, dB); if (g) return g; }
    // (batch C, retakeSplit) the team plan: wait for this CT's start time (both groups arrive together), then walk its entry's via points; the last leg is the normal defuse run
    { const RP = team.rkPlan, P = RP && R && RP.assign.get(p.id);
      if (P && dB >= 14 * MK) {
        const t = this.sim.time;
        if (this.rkFor !== R) { this.rkFor = R; this.rkVia = P.via.map(v => v.slice()); bump('rkSplit.follow'); bump('rkSplit.follow.' + P.name); }
        if (!team.rt && t - R.goAt < P.delay) return { goal: [p.pos.x, p.pos.z], mode: 'hold', watch: [this.rkVia[0] || [bomb.x, bomb.z]], tol: 50 };
        while (this.rkVia.length && dist2(p.pos.x, p.pos.z, this.rkVia[0][0], this.rkVia[0][1]) < 3) this.rkVia.shift();
        if (this.rkVia.length) return { goal: this.rkVia[0], mode: 'move', tol: 2.5, spd: P.spd < 1 && !team.rt ? P.spd : undefined };
      } }
    if (cover && R.defuser && R.defuser !== p.id) return { goal: cover.pos, mode: 'hold', watch: cover.watch, tol: 0.8 };
    return { goal: [bomb.x, bomb.z], gy: bomb.y, mode: 'defuse' };
  }

  // ---- rtUtil: the grenades of a retake
  // is this CT in view of a place where a T may wait after the plant (not cleared yet)? Then it is no moment to have a grenade in hand
  rtuSeen(bomb) {
    if (!BOT_TUNING.rtUtil || !adv(this.sk)) return false;
    const p = this.p, team = this.team, t = this.sim.time, S = this.rtuS;
    if (S && S.b === bomb && t - S.t < 0.4 && dist2(p.pos.x, p.pos.z, S.x, S.z) < 0.6) return S.v;
    let R = team.rtPts;
    if (!R || R.bomb !== bomb) R = team.rtPts = { bomb, l: rtSpots(this.ppList(bomb.site), bomb), aim: new Map() };
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const v = team.aliveEnemies() > 0 && R.l.some(s => t >= s.clr && dist2(s.x, s.z, eye[0], eye[2]) < 40 * MK && this.sim.los([s.x, s.y + 1.25 * BK, s.z], eye));
    this.rtuS = { b: bomb, t, x: p.pos.x, z: p.pos.z, v };
    return v;
  }
  // the time by which it must be done with its grenades
  rtuEnd(bomb, dB) {
    const S = this.team.rt, p = this.p, cfg = this.sim.cfg;
    return S ? S.dl : bomb.explodeAt - (p.defuser ? cfg.defuseKitTime : cfg.defuseTime) - dB * 1.4 / (5 * MOVE) - 6;
  }
  // a lineup is taken by the one who walks to it; it is free again when the throw did not happen
  rtuTaken() {
    const team = this.team, bomb = this.sim.bomb;
    if (!team.rtu || team.rtu.bomb !== bomb) team.rtu = { bomb, l: [] };
    return team.rtu.l = team.rtu.l.filter(c => c.J.done === 'thrown' || (c.b.p.alive && ((c.b.utilGoal && c.b.utilGoal.setup === c.J) || (c.b.throwing && c.b.throwing.setup === c.J))));
  }
  // the next grenade from cover: the best lineup near here for one of those it carries (a flash goes when the team goes: rtuFlash)
  rtuNext(bomb, dB) {
    const p = this.p, team = this.team, t = this.sim.time;
    if (!BOT_TUNING.rtUtil || !adv(this.sk) || t < (this.rtuAt || 0) || t < this.nadeCd || this.utilGoal || this.throwing || !SETUPS.R) return false;
    this.rtuAt = t + 0.25;
    if (!team.retake || t < team.retake.t0 + 0.8 || (team.rt && (team.rt.go || team.rt.fl || (team.rt.first && t - team.rt.first > 4))) || dB < 12 * MK || bomb.defuser || this.saving || p.reloadEnd || team.aliveEnemies() === 0 || (this.enemy && this.visible) || t - this.lastDamaged < 1.2) return false;
    if (!(this.has('incgrenade') || this.has('hegrenade') || this.has('smokegrenade'))) return false;
    const left = this.rtuEnd(bomb, dB) - t, taken = this.rtuTaken(), hot = team.recent(6).filter(c => c.id), L = [];
    if (left < 2.5) return false;
    for (const key in SETUPS.R) if (key[0] === bomb.site) for (const l of SETUPS.R[key].list) {
      if (l.k === 'flash') continue;
      const id = l.k === 'smoke' ? 'smokegrenade' : l.k === 'fire' ? 'incgrenade' : 'hegrenade', d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]);
      if (!this.has(id) || d > 13 || Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) > 2 || d / (4 * MOVE) + 2 > left) continue;
      const pt = [l.end[0], l.end[2]], dE = dist2(pt[0], pt[1], bomb.x, bomb.z);
      if (l.k === 'smoke' && ((team.rt && !team.rt.first) || (team.retake.defuser === p.id && dE > 3.4))) continue;   // (18 s of cover: not before the team gathers; the one who defuses keeps his for the bomb)
      if (l.k === 'fire' && (dE < FIRE_CLEAR || this.onRetakeWay(pt, bomb))) continue;
      if (dE > 26 * MK || taken.some(c => { const e = c.J.l.end, dd = dist2(e[0], e[2], pt[0], pt[1]); return c.J.l.k === l.k ? dd < (l.k === 'he' ? 2.5 : 5) : (c.J.l.k === 'smoke' || l.k === 'smoke') && (c.J.l.k === 'fire' || l.k === 'fire') && dd < 6.5; })) continue;
      let s = l.s * (1 - d / 22) * (0.6 + 0.8 * Math.random());
      if (l.k === 'smoke') { if (dE < 3.4) s *= 1.6; } else { if (hot.some(c => dist2(c.x, c.z, pt[0], pt[1]) < 4.5)) s *= 3; s *= 1.3; }   // (known Ts first; the cloud stands the longest, so it goes last)
      L.push([s, l, id, d]);
    }
    for (const [, l, id, d] of L.sort((a, b) => b[0] - a[0]).slice(0, 3)) {
      const pt = [l.end[0], l.end[2]];
      if ((l.k === 'fire' && this.fireTargetVeto(pt, true)) || (l.k === 'smoke' && this.smokeTargetVeto(pt))) continue;
      if (l.k !== 'smoke' && team.members(false).some(q => q !== p && dist2(q.pos.x, q.pos.z, pt[0], pt[1]) < 6)) continue;
      const w = pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], l.from);
      if (w > d * 1.6 + 3 || w / (4 * MOVE) + 2 > left) continue;
      this.rtuStart(l, id, w);
      return true;
    }
    this.rtuAt = t + 0.6;
    return false;
  }
  rtuStart(l, id2, w, more) {
    const J = { l, id2, tries: 0, done: null, at: 0, rt: true, key: 'rtu', why: 'CT retake lineup ' + l.k, until: this.sim.time + w / (3.5 * MOVE) + 3, ...more };
    this.rtuTaken().push({ J, b: this });
    this.setupGo(J); bump('rtu.go.' + l.k);
    return J;
  }
  rtuBusy() { const u = this.utilGoal; return !!(this.throwing || (u && u.setup && u.setup.rt && this.sim.time <= u.until)); }
  // the flash the team goes in behind: the nearest lineup of this CT (null: none), not where another one already pops
  rtuFlash(bomb, not) {
    const p = this.p;
    if (!this.has('flashbang') || (this.enemy && this.visible) || this.rtuBusy() || this.blind()) return null;
    let best = null, bs = 0;
    for (const key in SETUPS.R) if (key[0] === bomb.site) for (const l of SETUPS.R[key].list) {
      if (l.k !== 'flash' || (not && dist2(l.end[0], l.end[2], not.end[0], not.end[2]) < 4)) continue;
      const d = dist2(p.pos.x, p.pos.z, l.from[0], l.from[1]);
      if (d > 9 || Math.abs(p.pos.y - heightAt(l.from[0], l.from[1])) > 2) continue;
      const s = l.s * (1 - d / 12);
      if (s > bs && pathLenVia([p.pos.x, p.pos.z, p.pos.y], [], l.from) < d * 1.6 + 2) { bs = s; best = l; }
    }
    return best && { l: best, s: bs, d: dist2(p.pos.x, p.pos.z, best.from[0], best.from[1]) };
  }

  // rtTogether: this CT's way to its gathering point (its entry's via points first), the wait there (watching the way in) and null once the team goes
  rtGoal(bomb, dB) {
    const p = this.p, team = this.team, S = team.rt;
    if (!S || S.go) return null;
    const g = S.G.get(p.id), P = team.rkPlan && team.rkPlan.assign.get(p.id);
    if (!g) return null;
    if (this.rtFor !== S) { this.rtFor = S; this.rtVia = (P ? P.via : []).slice(0, g.k).map(v => v.slice()); this.rtNext = null; }
    while (this.rtVia.length && dist2(p.pos.x, p.pos.z, this.rtVia[0][0], this.rtVia[0][1]) < 3) this.rtVia.shift();
    if (!g.at && this.rtVia.length) return { goal: this.rtVia[0], mode: 'move', tol: 2.5 };
    const nx = P && P.via[g.k] && dist2(P.via[g.k][0], P.via[g.k][1], p.pos.x, p.pos.z) > 2 ? P.via[g.k] : [bomb.x, bomb.z];
    return { goal: g.pt, mode: 'hold', watch: [nx], tol: 1.6 };
  }

  // ctSolo: see BOT_TUNING. The way in with the shortest walk, its last point the usual post-plant spots cannot see; go = the defuse, the walk from there and 4 s for the fight still fit
  soloRetake(bomb, dB) {
    const p = this.p, sim = this.sim, t = sim.time;
    let S = this.solo;
    if (!S || S.bomb !== bomb) {
      S = this.solo = { bomb, go: 0, w: null, via: [], rest: [], at: 0, fl: 0, fa: 0 };
      let b = Infinity;
      if (dB > 9 * MK) for (const e of RETAKE_ENTRIES[bomb.site]) {
        const L = pathLenVia([p.pos.x, p.pos.z, p.pos.y], e.via, [bomb.x, bomb.z, bomb.y]), W = L < b ? rtWay(p, e.via, bomb, this.ppList(bomb.site)) : null;
        if (W) { b = L; S.w = W; S.via = e.via.slice(0, W.k).map(v => v.slice()); S.rest = e.via.slice(W.k).map(v => v.slice()); }
      }
      if (S.w) { bump('solo.plan'); if (!S.w.k && dist2(S.w.pt[0], S.w.pt[1], p.pos.x, p.pos.z) < 0.5) S.go = t; }   // (in view of the site already: no waiting there)
    }
    if (!S.w) return null;
    if (!S.go) {
      const need = (p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime) + S.w.rest / (5 * MOVE) + 4;
      if (!S.at && dist2(p.pos.x, p.pos.z, S.w.pt[0], S.w.pt[1]) < 2) S.at = t;
      if (bomb.explodeAt - t < need || (S.at && t - this.lastDamaged < 1)) { S.go = t; bump('solo.go'); }
      else {
        while (S.via.length && dist2(p.pos.x, p.pos.z, S.via[0][0], S.via[0][1]) < 3) S.via.shift();
        if (!S.at && S.via.length) return { goal: S.via[0], mode: 'move', tol: 2.5 };
        const f = S.at && !S.fl && bomb.explodeAt - t < need + 3.2 && t >= S.fa ? (S.fa = t + 0.4, this.rtuFlash(bomb)) : null;
        if (f) { S.fl = t; this.rtuStart(f.l, 'flashbang', f.d, { go: true }); bump('solo.flash'); const g = this.setupGoal(); if (g) return g; }
        return { goal: S.w.pt, mode: 'hold', watch: S.look || (S.look = [S.rest[0] && dist2(S.rest[0][0], S.rest[0][1], S.w.pt[0], S.w.pt[1]) > 2 ? S.rest[0] : [bomb.x, bomb.z]]), tol: 1.6, crouch: true, walk: dB < 30 * MK };
      }
    }
    while (S.rest.length && dist2(p.pos.x, p.pos.z, S.rest[0][0], S.rest[0][1]) < 3) S.rest.shift();
    return S.rest.length && dB > 9 * MK ? { goal: S.rest[0], mode: 'move', tol: 2.5 } : null;
  }
  // rtDefuse: a running defuse is not broken off for a fight when the clock has no room for a second one (letting go loses the round for sure), nor for a T a covering mate already has in
  // view when more than half of it is done. A hopeless one (it ends after the blast) is.
  rtStick(b) {
    const p = this.p, sim = this.sim, t = sim.time, full = p.defuser ? sim.cfg.defuseKitTime : sim.cfg.defuseTime;
    if (this.sk.tac < 1 || b.defuseEnd > b.explodeAt || !(this.enemy && this.visible)) return false;
    let why = b.explodeAt - t < full + 1.2 ? 'clock' : null;
    if (!why && b.defuseEnd - t < full * 0.5) for (const q of this.team.members()) if (q !== p && q.brain.visible && q.brain.enemy === this.enemy && !q.reloadEnd) { why = 'covered'; break; }
    if (why && this.rtStk !== b.defuseStart) { this.rtStk = b.defuseStart; bump('rt2.stick.' + why); }
    return !!why;
  }
  // rtClear: where a retaking CT aims on the way in: the common post-plant spots (the spot table and the best closed corners that see this bomb: map knowledge, never where a T really is) that
  // are in view or about to be, nearest first, each mate another one; a spot looked at for 0.25 s with nobody there is cleared for the team for 9 s. Fresh contacts come first (preAim).
  rtLook(bomb) {
    const p = this.p, t = this.sim.time, team = this.team;
    if (t < (this.rtLkAt || 0)) return this.rtLk;
    this.rtLkAt = t + 0.12; this.rtLk = null;
    if (dist2(p.pos.x, p.pos.z, bomb.x, bomb.z) > 42 * MK) return null;
    for (const c of team.contacts) if (c.id && t - c.t < 2.5 && dist2(c.x, c.z, p.pos.x, p.pos.z) < 30 * MK) { const q = this.sim.players.get(c.id); if (q && q.alive) return null; }
    let R = team.rtPts;
    if (!R || R.bomb !== bomb) R = team.rtPts = { bomb, l: rtSpots(this.ppList(bomb.site), bomb), aim: new Map() };
    const eye = [p.pos.x, p.pos.y + 1.62 * BK, p.pos.z], v = Math.hypot(p.vel.x, p.vel.z), f = dirFromAngles(p.yaw, 0);
    const a2 = v > 1.5 ? [eye[0] + p.vel.x * 0.5, eye[1], eye[2] + p.vel.z * 0.5] : null;
    let best = null, bs = Infinity;
    for (const s of R.l) {
      if (t < s.clr) continue;
      const dx = s.x - eye[0], dz = s.z - eye[2], d = Math.hypot(dx, dz);
      if (d < 1.5 || d > 34 * MK) continue;
      const q = [s.x, s.y + 1.25 * BK, s.z], now = !wallBlocked(eye, q);
      if (!now && !(a2 && !wallBlocked(a2, q))) continue;
      const cos = (dx * f[0] + dz * f[2]) / d;
      if (now && cos > 0.96 && !this.visible) { s.seen += 0.12; if (s.seen >= 0.24) { s.clr = t + 9; s.seen = 0; bump('rt2.clear'); continue; } }
      let sc = d + (1 - cos) * 7 * MK + (now ? 0 : 4);
      for (const [id, o] of R.aim) if (id !== p.id && o.s === s && t - o.t < 0.5) sc += 12 * MK;
      if (sc < bs) { bs = sc; best = s; }
    }
    if (!best) return null;
    R.aim.set(p.id, { s: best, t });
    return (this.rtLk = [best.x, best.z]);
  }

  // short description of what the bot is doing (debug overlays / balance tests)
  state() {
    const p = this.p, sim = this.sim, team = this.team;
    if (!team || sim.phase !== 'live') return sim.phase;
    if (this.pf) return 'pf-' + this.pf.kind;
    if (p.team === 'T') { const r = team.roles.get(p.id); return sim.bomb ? 'postplant' : r && r.lurk ? 'lurk' : r && r.route.length ? 'route' : 'site'; }
    const r = team.roles.get(p.id);
    if (sim.bomb && !sim.bomb.done) return team.retake && team.retake.go ? 'retake' : 'stage';
    if (this.utilGoal) return 'util';
    if (this.swing && this.sim.time < this.swing.until) return 'swing';
    if (r && r.flank) return 'flank';
    if (r && r.job && r.job.kind === 'take') return 'mid-take';
    if (r && r.block && !r.block.done) return 'block';
    if (r && r.support) return 'support';
    if (r && r.peek && !this.peekDone) return 'peek ' + r.peek.name;
    if (r && team.lost[r.area]) return 'fallback';
    if (r && r.rotated) return 'rotated';
    return 'hold-' + (r ? r.area + ' ' + r.hold.pos.join(',') + (this.holding ? '' : ' moving') : '?');
  }

  nearestTo(d) {
    let best = null, bd = Infinity;
    for (const q of this.sim.players.values()) {
      if (!q.alive || q.team !== 'T' || !q.brain) continue;
      if (q.brain.c4Ban && q.brain.c4Ban.id === d.id && this.sim.time < q.brain.c4Ban.until) continue;   // (gave up on this fetch a moment ago)
      const dist = Math.hypot(q.pos.x - d.x, q.pos.z - d.z);
      if (dist < bd) { bd = dist; best = q; }
    }
    return best === this.p;
  }

  navigate(goal, W, gy) {
    const p = this.p, t = this.sim.time;
    const sameGoal = this.pathGoal && this.pathGoal[0] === goal[0] && this.pathGoal[1] === goal[1] && this.pathGy === gy;
    if (!sameGoal) this.noPathN = 0;
    if (this.rj) {   // (a jump in progress: never repath in the air; resolve a landing the maneuver did not see, drop a stale one)
      const R = this.rj, J = JUMPS[R.k] || JUMPS[0];
      if (R.phase === 'air' && p.onGround && t - R.jt > 0.12 && p.pos.z < J.landZ + 2.2 && Math.abs(p.pos.y - J.landY) < 0.45) { bump('railJump.ok'); this.rj = null; this.path = null; this.pathGoal = null; this.repathAt = 0; this.rjFails = 0; }
      else if (t - R.t0 > 14) this.rj = null;
    }
    if (!sameGoal || (t > this.repathAt && !(this.rj && this.rj.phase === 'air') && !(this.hop && this.hop.phase === 'run' && HOPS[this.hop.k].kind === 'crawl')) || (!this.path && t > this.noPathAt)) {
      // pushed off the walk grid (e.g. hugging a ledge): start from a walkable cell on our own level,
      // not the nearest one, which may be on top of the ledge
      const s = this.startCell();
      if (HOPS.length) shutHops(t < (this.hopBan || 0));
      this.path = findPath(s[0], s[1], goal[0], goal[1], p.pos.y, gy, this.laneAvoid() || (this.railOk && this.railWanted(goal, W) ? RAIL_OPTS : undefined));   // (p.pos.y: a bot on the CT passage's deck stays on it; gy: a goal on the deck is reached over it)
      if (!this.path && t < (this.hopBan || 0)) { this.hopBan = 0; bump('hop.onlyWay'); }   // (no other way out of here: try it again)
      if (this.path && (s[0] !== p.pos.x || s[1] !== p.pos.z)) this.path.unshift(s);
      this.pi = 0; this.pathGoal = goal; this.pathGy = gy; this.repathAt = t + 5;
      if (!this.path) {
        // no route to the goal (moved map geometry, goal on an unreachable cell): retry once, then give it up
        this.noPathAt = t + 0.5;
        if (++this.noPathN >= 2) { this.noPathN = 0; this.giveUpGoal(); BOT_STATS.noPath = (BOT_STATS.noPath || 0) + 1; }
      } else this.noPathN = 0;
    }
    if (!this.path) return;
    let wp = this.path[this.pi];
    while (wp && wp[2] !== 'J' && wp[2] !== 'hop' && Math.hypot(wp[0] - p.pos.x, wp[1] - p.pos.z) < (wp[2] === 'tight' ? 0.065 : 0.6)) wp = this.path[++this.pi];   // (a jump take-off is left by the maneuver, never by proximity)
    if (wp && wp[2] === 'J' && !(this.unstick && t < this.unstick.until) && this.railStep(wp, W)) return;
    if (wp && wp[2] === 'hop' && !(this.unstick && t < this.unstick.until)) {
      if (!this.hop || this.hop.k !== wp[3]) this.hop = { k: wp[3], phase: 'go', t0: t };
      this.wish = this.hopMove(W); return;
    }
    if (!wp) { wp = goal; }
    // sidestep target after getting stuck
    if (this.unstick && t < this.unstick.until) wp = this.unstick.pt;
    else this.unstick = null;
    if (p.team === 'CT' && this.sk.tac >= 1 && t >= this.sim.liveStart && !this.sim.bomb &&
        !this.saving && !fwdMid(p.pos.x, p.pos.z) && fwdMid(wp[0], wp[1]) && !this.midReason()) {
      this.hazWait = t;
      return;
    }
    const dx = wp[0] - p.pos.x, dz = wp[1] - p.pos.z, d = Math.hypot(dx, dz) || 1;
    this.wish = { x: dx / d, z: dz / d, speed: moveSpeed(W, false), jump: false };
    if (BOT_TUNING.bodyAvoid) this.bodySteer();
    // Tight waypoints need precise steering, but don't call for a quiet approach on their own.
    const tight = wp[2] === 'tight';
    if (!(this.unstick && t < this.unstick.until)) {
      // flames on the way: wait at the edge unless the clock (and our HP) says to run through
      if (this.sim.fires.length) {
        const fa = this.fireAhead(wp, 7);
        if (fa.len > 0 && (this.fireWorth(fa.len) || this.fireRash(fa.len))) this.fireCrossUntil = t + 1.5 + fa.len / 4;
        else if (fa.len > 0) {
          if (fa.first < 2.2) this.wish.speed = 0;
          if (fa.first < 2.2) { this.progPos = null; this.hazWait = t; return; }
        }
      }
      // enemy smoke ahead: some bots hold off for a few seconds, the rest push through at a careful walk
      if (this.sim.smokes.length && !this.urgent() && !(this.blastState() || {}).retreat) {   // (no waiting at a smoke on the way out of the blast)
        const sm = this.smokeAhead(wp);
        if (sm) {
          let dec = this.smokeDec.get(sm.id);
          if (!dec) { const PC = pace(this.sk); dec = { hold: Math.random() < PC.smokeHold, until: t + rnd(PC.smokeWait[0], PC.smokeWait[1]) }; this.smokeDec.set(sm.id, dec); if (this.smokeDec.size > 12) this.smokeDec.delete(this.smokeDec.keys().next().value); stat(dec.hold ? 'hz_smokeHold' : 'hz_smokePush'); }
          if (dec.hold && t < dec.until) { this.wish.speed = 0; this.progPos = null; this.hazWait = t; return; }
          this.wish.speed = Math.min(this.wish.speed, 2.6 * MOVE);
        }
      }
      this.noteZones(wp);
    }
    // no-progress detection: repath + hop, then sidestep to a free cell, then abandon the goal
    if (!this.progPos || t - this.progT > 0.75) {
      if (this.progPos && t - this.progT < 1.5 && Math.hypot(p.pos.x - this.progPos.x, p.pos.z - this.progPos.z) < (tight ? 0.12 : 0.35)) {
        this.stuckN++;
        this.repathAt = 0; this.wish.jump = this.stuckN % 2 === 1;
        if (this.stuckN >= 2) {
          let pt = null;
          for (let k = 0; k < 8 && !pt; k++) {
            const a = Math.random() * Math.PI * 2, r = rnd(1.2, 2.6);
            const x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
            if (walkable(x, z) && Math.abs(standHeight(x, z, p.pos.y) - p.pos.y) < 0.6 && lineWalkable(p.pos.x, p.pos.z, x, z)) pt = [Math.floor(x) + 0.5, Math.floor(z) + 0.5];
          }
          if (!pt) { const s = this.startCell(); if (s[0] !== p.pos.x || s[1] !== p.pos.z) pt = s; }
          if (pt) this.unstick = { pt, until: t + 0.7 };
        }
        if (this.stuckN >= 5) { this.stuckN = 0; this.giveUpGoal(); BOT_STATS.unstuck = (BOT_STATS.unstuck || 0) + 1; }
      } else this.stuckN = 0;
      this.progPos = { x: p.pos.x, z: p.pos.z }; this.progT = t;
    }
  }
  startCell() {
    const p = this.p, x = p.pos.x, z = p.pos.z;
    if (walkable(x, z)) return [x, z];
    let best = null, bd = Infinity;
    const cx = Math.floor(x), cz = Math.floor(z);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const gx = cx + dx, gz = cz + dz;
      if (gx < 1 || gz < 1 || gx >= SIZE - 1 || gz >= SIZE - 1 || !WALK[gz * SIZE + gx]) continue;
      if (Math.abs(standHeight(gx + 0.5, gz + 0.5, p.pos.y) - p.pos.y) > 0.6) continue;
      const d = (gx + 0.5 - x) ** 2 + (gz + 0.5 - z) ** 2;
      if (d < bd) { bd = d; best = [gx + 0.5, gz + 0.5]; }
    }
    return best || [x, z];
  }
  // ---- T Spawn railing jump (map.js JUMPS, findPath option jumps) -------------------------------------------------------------
  // Does this T take the railing shortcut to this goal? Only from the spawn side (south of the railing), northbound, with a weapon fast
  // enough for the jump window (JUMPS[0].minSpeed), healthy, not carrying the bomb, not urgent, no CT contact lately in Suicide / Top
  // Mid / the tunnel (a landing in front of the tunnel mouth is in line with Mid Doors), nothing burning at the landing, and with the
  // intent: Mid fight / Mid lurker (always), a Short route (this.railShort, half of the rounds).
  railWanted(goal, W) {
    const p = this.p, sim = this.sim, t = sim.time, J = JUMPS[0];
    if (!J || !BOT_TUNING.railJump || t < this.rjBan || p.team !== 'T' || p.c4 || p.hp <= 50 || p.pos.z < J.takeZ - 0.2 || p.pos.x < J.x0 - 1 || p.pos.x > 58 || goal[1] > J.landZ - 2) return false;
    if (moveSpeed(W, false) < J.minSpeed || this.urgent() || (this.enemy && this.visible) || sim.bomb) return false;
    const role = this.team.roles.get(p.id);
    if (!role) return false;
    if (this.railIntent(role) === 'no') return false;
    if (this.team.heat(43.5, 56, 22, 4) >= 0.8) { bump('railJump.heatNo'); return false; }
    if (sim.fires.some(f => dist2(f.x, f.z, 43.5, 69) < 8)) return false;
    return true;
  }
  // What the T is about to do, for the jump and the tunnel pick: 'mid' (the Mid fight plan, a Mid lurker: always), 'short' (a Short route: when
  // this bot rolled it for the round), 'no'. Read once per round (the plan and the first via do not change)
  railIntent(role) {
    if (this.railIntentV === null) {
      const P = this.team.plan, r0 = role.route && role.route[0];
      const toTunnel = !!r0 && Math.abs(r0[0] - 45.5) < 1.5 && Math.abs(r0[1] - 52.5) < 1.5;   // (the Top Mid via every Short / Mid route starts with)
      const midLurk = !!role.lurk && role.lurk[1] < SIZE / 2 + 2 * MK && role.lurk[0] > SIZE / 2 - 10 * MK && role.lurk[0] < SIZE / 2 + 4 * MK;
      this.railIntentV = (P && (P.rush === 'Mid fight' || P.rush === 'Pistol Mid') && toTunnel) || midLurk ? 'mid' : toTunnel ? (this.railShort ? 'short' : 'no') : 'no';
      // (round1_fix, pmCarrier: the pistol Mid group goes over the east road TOGETHER with the bomb carrier, who may not jump: the 1-2 m wide tunnel lane z 57-67 is in line with all five CT hold spots (38-42 m) and the jumpers
      // were shot there while the carrier arrived alone at Top Mid)
      if (BOT_TUNING.pmCarrier && P && P.rush === 'Pistol Mid') this.railIntentV = 'no';
    }
    return this.railIntentV;
  }
  // Tunnel pick (T, Mid plans, Normal / Hard): the first T of the Mid plan at the tunnel mouth holds the lane's first cell for 6-10 s watching
  // Mid Doors / the far end for a CT peek (longer by 3 s on a contact, 12 s at most), the Ts behind it wait on the flat way, then everybody goes on.
  tunnelPick(role) {
    const p = this.p, sim = this.sim, t = sim.time, team = this.team, M = TUNNEL_PICK;
    if (!role || this.sk.rail <= 0 || !BOT_TUNING.railJump) return null;
    if (BOT_TUNING.pmNoPick && team.plan && team.plan.rush === 'Pistol Mid') return null;   // (round1_fix: the holder of the x=43 lane is in line with every CT hold spot and died first in 14 of 14 Hard pistol rounds: the group goes together)
    // a holder who is hurt (<= 40 HP) ends the pick before anything else, so the waiters are released and tpHold is cleared
    const stopAll = sim.bomb || this.urgent() || p.hp <= 40 || t - sim.liveStart > 40;
    if (stopAll && team.tp && team.tp.id === p.id && !team.tp.done) { team.tp.done = true; this.tpHold = false; bump('tunnelPick.end'); return null; }
    if (stopAll) return null;
    const mouth = inRect(TUNNEL_MOUTH, p.pos.x, p.pos.z);
    let tp = team.tp;
    if (tp && !tp.done && (t > tp.t0 + 12 || !(sim.players.get(tp.id) || {}).alive || team.members().length < 3)) { tp.done = true; if (this.tpHold) this.tpHold = false; }
    // (idleT: the pick is over when its time is up even if the holder is too busy (a fight, a flash) to say so, and when the holder never got onto its cell or left it: the
    // waiters behind it must not stand there for a holder that is not holding)
    if (tp && !tp.done && BOT_TUNING.idleT) {
      const H = sim.players.get(tp.id);
      if (t > tp.until + 0.6) { tp.done = true; bump('tunnelPick.expired'); }
      else if (tp.id !== p.id && t > tp.t0 + 3 && H && dist2(H.pos.x, H.pos.z, M.pos[0], M.pos[1]) > 5) { tp.done = true; bump('tunnelPick.stale'); }
    }
    if (!tp) {
      if (!mouth || p.pos.z < SIZE / 2 + 14 * MK || this.railIntent(role) !== 'mid' || team.members().length < 3) return null;
      tp = team.tp = { id: p.id, t0: t, until: t + rnd(6, 10), fought: false, done: false };
      bump('tunnelPick.try');
    }
    if (tp.done) { this.tpHold = false; return null; }
    if (tp.id === p.id) {
      if (!tp.fought && team.recent(3).some(c => c.id && c.zone && M.zones.includes(c.zone.name))) { tp.fought = true; tp.until = Math.min(tp.t0 + 12, Math.max(tp.until, t + 3)); bump('tunnelPick.contact'); }
      if (t > tp.until || p.hp <= 40) { tp.done = true; this.tpHold = false; bump('tunnelPick.end'); return null; }
      if (!this.tpHold) { this.tpHold = true; bump('tunnelPick.hold'); }
      this.idleWhy = 'tpHold'; this.idleWhyAt = t;
      return { goal: M.pos, mode: 'hold', watch: M.watch, aimH: 1.5 * BK, tol: 0.6 };
    }
    if (mouth && p.pos.z > SIZE / 2 + 18.5 * MK && this.railIntent(role) === 'mid') {
      if (BOT_TUNING.idleT) {   // (a waiter waits at most 8 s of its own, and never after a release)
        if (this.noWait || this.tpSkip) return null;
        if (!this.tpWaitAt) this.tpWaitAt = t;
        else if (t - this.tpWaitAt > 8) { this.tpSkip = true; bump('tunnelPick.waitCap'); return null; }
      }
      if (!this.tpWait) { this.tpWait = true; bump('tunnelPick.wait'); }
      this.idleWhy = 'tpWait'; this.idleWhyAt = t;
      return { goal: M.wait[p.id % M.wait.length], mode: 'hold', watch: M.waitWatch, tol: 1 };
    }
    return null;
  }
  // The maneuver at a 'J' waypoint (a take-off cell): back to the run-up (z 76.6 on the chosen column), a straight run north, the jump at
  // z <= 72 + d at speed, then land on the flat way. A failure bans the shortcut for this bot for a while (the long way stays). Always
  // handles the tick (returns true), so the generic steering never aims at the take-off cell.
  railStep(wp, W) {
    const p = this.p, sim = this.sim, t = sim.time, J = JUMPS[wp[3]] || JUMPS[0];
    let R = this.rj;
    if (!R || R.k !== wp[3]) {
      const col = [43.5, 44.5, 45.5, 46.5];   // (different columns so a group does not all take off from one cell)
      R = this.rj = { k: wp[3], x: col[Math.floor(Math.random() * col.length)], phase: 'go', t0: t, jt: 0, hops: 0 };
      bump('railJump.start');
    }
    const stop = (why, ban) => {
      this.rj = null; this.rjBan = t + ban; this.path = null; this.pathGoal = null; this.repathAt = 0;
      this.wish = { x: 0, z: 0, speed: 0, jump: false };
      bump('railJump.' + why);
      return true;
    };
    const north = () => { const k = Math.max(-0.3, Math.min(0.3, (R.x - p.pos.x) * 1.5)), L = Math.hypot(k, 1); return { x: k / L, z: -1 / L }; };
    const sp = Math.hypot(p.vel.x, p.vel.z), ws = moveSpeed(W, false);
    if (R.phase !== 'air') {
      if ((this.enemy && this.visible) || this.team.heat(43.5, 56, 22, 4) >= 0.8 || sim.fires.some(f => dist2(f.x, f.z, R.x, J.landZ) < 6)) return stop('abortDanger', 8);
      if (this.urgent() || p.hp <= 40 || ws < J.minSpeed) return stop('abortUrgent', 8);
      if (t - R.t0 > 9) return stop('abortTimeout', 30);
    }
    // (idleT: the run-up is a straight dash with no path-finding: a body that stops getting closer for 1.6 s (stuck on something, pinned) gives the shortcut up at once instead of
    // pushing on until the 9 s timeout - the long way is taken)
    if (BOT_TUNING.idleT && R.phase !== 'air') {
      const prog = R.phase === 'go' ? Math.hypot(R.x - p.pos.x, J.runZ - p.pos.z) : -p.pos.z;   // (smaller / more negative = further along)
      if (R.pBest === undefined || R.pPhase !== R.phase || prog < R.pBest - 0.4) { R.pBest = prog; R.pPhase = R.phase; R.pT = t; }
      else if (t - R.pT > 1.6) return stop('abortBlocked', 20);
    }
    if (R.phase === 'go') {
      const dx = R.x - p.pos.x, dz = J.runZ - p.pos.z, d = Math.hypot(dx, dz);
      if ((p.pos.z >= J.runZ - 0.5 && Math.abs(dx) < 0.5) || d < 0.25) R.phase = 'run';
      else { this.wish = { x: dx / d, z: dz / d, speed: Math.min(ws, d < 2 ? 2.5 : ws), jump: false }; return true; }
    }
    if (R.phase === 'run') {
      const v = north();
      this.wish = { x: v.x, z: v.z, speed: ws, jump: false };
      if (p.onGround && p.pos.z <= J.takeZ - 1 + J.d) {   // (z 72 + d: the railing's south edge is z 72)
        if (sp >= 4.6) { this.wish.jump = true; R.phase = 'air'; R.jt = t; bump('railJump.taken'); return true; }
        if (p.pos.z <= J.takeZ - 1 + J.d - 0.35) return stop('abortSlow', 20);   // (no speed for the jump: take the long way)
      }
      return true;
    }
    // in the air / landing
    const v = north();
    this.wish = { x: v.x, z: v.z, speed: ws, jump: false };
    if (p.onGround && t - R.jt > 0.12) {
      if (p.pos.z < J.landZ + 2.2 && Math.abs(p.pos.y - J.landY) < 0.45) {   // on the flat way
        bump('railJump.ok'); this.rj = null; this.path = null; this.pathGoal = null; this.repathAt = 0; this.rjFails = 0;
        return true;
      }
      if (p.pos.y > J.landY + 0.8 && p.pos.z > J.landZ + 1 && p.pos.z < J.takeZ - 0.6 && R.hops < 2) {   // standing on the railing: hop on north, the flat way is a free drop
        R.hops++; R.jt = t; this.wish.jump = true; bump('railJump.onRail'); return true;
      }
      if (t - R.jt > 0.5) { this.rjFails++; return stop('fail', this.rjFails >= 2 ? 60 : 12); }
    } else if (t - R.jt > 2.5) { this.rjFails++; return stop('fail', 60); }
    return true;
  }
  // forget randomly chosen spots so the objective picks fresh ones
  giveUpGoal() {
    this.siteSpot = null; this.guardSpot = null; this.plantSpot = null; this.fallSpot = null; this.saveSpot = null;
    this.path = null; this.pathGoal = null;
    if (this.wantDrop) { this.badDrops.add(this.wantDrop); this.clearPick(); }
    if (this.utilGoal) this.utilGoal = null;
    this.micro = null;
    if (this.ppk) { stat('ppk_end_nopath'); this.ppk = null; if (this.team && this.team.ppPicker === this.p.id) this.team.ppPicker = 0; }
    if (this.ppSpot) { this.ppBan.add(this.ppSpot); if (this.team) this.team.ppClaims.delete(this.ppSpot); this.ppSpot = null; this.ppRepo = this.sim.time + 1; }   // (an unreachable post-plant spot)
    const r = this.team && this.team.roles.get(this.p.id);
    if (r && this.p.team === 'CT' && r.hold && HOLDS[r.area]) {
      if (r.peek && !this.peekDone) this.peekDone = true;
      else { const o = HOLDS[r.area].filter(h => h !== r.hold && !h.awpOnly); if (o.length) r.hold = pick(o); }
    }
    if (r && this.p.team === 'T' && r.route && r.route.length) r.route.shift();
  }
}
// internals for the headless test tooling (never used by the game)
export const BOT_DEBUG = { wayAim, laneAim, tWay, holdLanes, rtWay, RETAKE_ENTRIES, ctWays, SKILLS, coarse, hideCellsGen, HIDEC, thrRoute, fanAt, apprPts, spawnDist, exposure, laneHid, laneSeen, conceal, plantCells, LANES, HOLDS, saveNooks, nookApproach };
