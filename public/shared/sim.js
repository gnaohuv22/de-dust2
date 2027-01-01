// Authoritative game simulation: rounds, economy, weapons, damage, C4 and bots.
// Runs in the browser for offline play and inside server.js for LAN games.
import { SIZE, SPAWNS, SPAWN_LOOK, siteAt, inBuyZone, heightAt, standHeight, raycast, DECK, SPOTS, TACTICS, WALK } from './map.js';
import { DM_PHASES, dmAllowed } from './weapons.js';
import { knifeOf } from './knives.js';
import { skinsOf } from './skins.js';
import { WEAPONS, EQUIPMENT, GRENADES, MAX_GRENADES, NADE, recoilAt, recoilNoise, boltTime, damageAt, shotEase, punchRecoverAfter, HIT_PUNCH, HIT_PUNCH_BOT, computeSpread, moveSpeed, throwVelocity, heDamage, HE_TEAM_DAMAGE, wallPen, penDamageMul, PEN_MAX_SURFACES, BOT_WALLBANG_DAMAGE, reloaded } from './weapons.js';
import { wrapAngle, PHYS, TAG, tagMul, moveBody, eyeHeight, dirFromAngles, hitPlayer, stepNade, nadeFloor, fallSpeed, fallDamage, penetrate, pushOutOfBodies, smokeSegBlocks, smokeSolid, smokeDepthAt, SMOKE_HOLE, smokeHoleRadius, SMOKE, blockedAt, groundAt } from './physics.js';
import { RUN_SPEED, BODY } from './body.js';
import { LEGACY_GROW, STEP_HEIGHT, floorLevels, meshGround, BREAKS, isBroken, setBroken } from './map-mesh.js';
import { PROPS } from './props.js';
import { reloadTable, insertTime, shellsFor, SHELL, SHELL_IN } from './reload.js';
import { LAB_MAX, LAB_DEFAULTS, LabBrain, labGuns, labEquip, labWhole, labPlace, labSpot, labHit, labSnap } from './lab.js';
import { Bot, teamBrain, teamIntel, botKillHook, botFlashHook, BOT_TUNING, DIFFICULTIES } from './bot.js';

const DEG = Math.PI / 180;
const BOT_NAMES = ['Albert', 'Crusher', 'Dusty', 'Elvis', 'Finn', 'Gunner', 'Hank', 'Ivan', 'Jojo', 'Kurt', 'Lazlo', 'Moe',
  'Ned', 'Ozzy', 'Pip', 'Quinn', 'Rex', 'Sid', 'Tex', 'Ulf', 'Vlad', 'Wade', 'Yuri', 'Zed'];

export const DEFAULTS = {
  freezeTime: 15, roundTime: 115, bombTime: 40, plantTime: 3.2, defuseTime: 10, defuseKitTime: 5,
  buyTime: 20, roundEndDelay: 7, maxRounds: 16, startMoney: 800, maxMoney: 16000,
  quota: 5, difficulty: 'normal', friendlyFire: false, nadeFriendlyFire: true,   // (nadeFriendlyFire: HE and fire hurt teammates too; bullets / knife follow friendlyFire)
  otRounds: 6, otMoney: 10000,   // overtime: MR3 periods with $10,000 at the start of every OT half (otRounds 0 = a draw stays a draw)
  penetration: true,             // bullets go through thin cover (wallbangs); false = every obstacle stops them
  // mode 'dm' = Deathmatch, free-for-all: 5 CT + 5 T but everyone shoots everyone (each side still buys its own gear, all of
  // it free; the clock is split in four phases that unlock more guns: pistols, light, medium, heavy: DM_PHASES), no bomb and no rounds: a dead player respawns after dmRespawn s at a spawn
  // point away from the others, may buy for dmBuyTime s after each spawn (anywhere), and the match runs dmTime s: most kills wins.
  // Guns only: no grenades, and no gun ever lies on the floor (none dropped on death, by G or when another one is bought);
  // the spare ammo never runs out, but guns still have to be reloaded
  mode: 'classic', dmTime: 600, dmRespawn: 2, dmBuyTime: 15, dmFreeze: 5,
  dmProtect: 10, dmProtectEnd: 0.5,   // spawn protection: no damage for up to dmProtect s; it ends dmProtectEnd s after the player moves, turns or shoots
};
// mode 'lab' = practice range: no rounds, no C4, everything is free anywhere and at any time (the grenade limits stay), the spare ammo never
// runs out, whoever dies is back after dmRespawn s with their gear; bots and dummies come only by the player's command (lab.js)
export const MODES = ['classic', 'dm', 'lab'];

// Round money by match length (a half = maxRounds / 2). A lost round pays lossBase + lossStep x the team's loss count (at most
// lossMax); the count starts each half at startLosses, goes up by one per loss and down by one per win.
//   standard  CS2 Competitive / Premier (MR12; MR15 too): losing the pistol round pays $1,900, then up to $3,400
//   short     halves of 5-8 rounds, like Valve's Short Competitive: the count starts at 2 ($2,400), one save is enough to recover
//   quick     halves of 1-4 rounds: no room to save at all, so a lost pistol round already pays for a rifle and armour
const ECONOMY = {
  standard: { id: 'standard', win: 3250, winBomb: 3500, lossBase: 1400, lossStep: 500, lossMax: 4, startLosses: 1 },
  short: { id: 'short', win: 3250, winBomb: 3500, lossBase: 1400, lossStep: 500, lossMax: 4, startLosses: 2 },
  quick: { id: 'quick', win: 4000, winBomb: 4250, lossBase: 3600, lossStep: 500, lossMax: 1, startLosses: 0 },
};
export const PLANT_LOSS_BONUS = 600;   // every T, when the round is lost with the bomb planted
export const CT_KILL_BONUS = 50;       // every CT, per Terrorist the team eliminated (win or lose)
export const economyFor = (maxRounds) => { const h = Math.floor(maxRounds / 2); return h <= 4 ? ECONOMY.quick : h <= 8 ? ECONOMY.short : ECONOMY.standard; };

const defaultPistol = (team) => team === 'T' ? 'glock' : 'usp';
// burst = this gun's fire-mode toggle (Glock / FAMAS); it travels with the weapon when dropped
const newWeapon = (id) => ({ id, mag: WEAPONS[id].mag ?? 0, reserve: WEAPONS[id].reserve ?? 0, burst: false });

// Weapon pick-up reach (horizontal m; also 1.5 m vertically), the same for humans (E / auto) and bots
export const PICKUP_RADIUS = 1.8;
const USE_REACH = 2.6;   // E on the one the crosshair is on: a gun thrown forward (2.2 m) is still in reach
export const AUTO_PICKUP_RADIUS = 1.0;   // a human walking over a gun takes it only this close (E still reaches PICKUP_RADIUS)
// the volume floor depth of a smoke popped at (x, y, z): a deck cell within the cloud's reach at the pop height (the deck, or A Short beside it) -> SMOKE.deckDrop
function smokeDropAt(x, y, z) {
  const cx = Math.floor(x), cz = Math.floor(z), R = Math.ceil(SMOKE.r) + 1;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const dh = DECK.get((cz + dz) * SIZE + cx + dx);
    if (dh !== undefined && Math.abs(dh - y) < 0.6 && Math.hypot(cx + dx + 0.5 - x, cz + dz + 0.5 - z) < SMOKE.r + 0.7) return SMOKE.deckDrop;
  }
  return SMOKE.drop;
}

// The 1 m cells whose centre a prop stands on, and whether a point is close to a prop at all (fires, below)
const isProp = m => m >= 40 && m <= 42;
const propCells = new Set(), nearProp = (x, z) => PROPS.some(p => Math.abs(p.x - x) < 3.2 && Math.abs(p.z - z) < 3.2);
for (const p of PROPS) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const x = Math.floor(p.x) + i, z = Math.floor(p.z) + k; if (floorLevels(x + 0.5, z + 0.5).some(l => isProp(l.material))) propCells.add(z * SIZE + x); }

// Things on the floor. Each lies along dropYaw (the client turns its model the same way), so E can take the one the crosshair is on:
// it counts as a stick DROP_HALF long either side of its middle, and the crosshair may miss it by AIM_SLACK.
export const dropYaw = (id) => (id * 2.39996) % (Math.PI * 2);
const DROP_HALF = { pistol: 0.11, smg: 0.3, rifle: 0.45, sniper: 0.56, shotgun: 0.5, mg: 0.52, grenade: 0.07, kit: 0.15, c4: 0.15 }, AIM_SLACK = 0.2;
export function aimedDrop(drops, eye, yaw, pitch, ok, slack = AIM_SLACK) {
  const [fx, fy, fz] = dirFromAngles(yaw, pitch);
  let best = null, bd = slack;
  for (const d of drops) {
    if (!ok(d)) continue;
    const half = DROP_HALF[WEAPONS[d.w]?.type] ?? DROP_HALF[d.kind], a = dropYaw(d.id), n = Math.ceil(half / 0.04);
    for (let i = -n; i <= n; i++) {
      const x = d.x + Math.sin(a) * half * i / n - eye[0], y = d.y + 0.06 - eye[1], z = d.z + Math.cos(a) * half * i / n - eye[2];
      const along = x * fx + y * fy + z * fz, off = Math.hypot(x - fx * along, y - fy * along, z - fz * along), L = Math.hypot(x, y, z);
      if (along > 0 && off < bd && !raycast(eye[0], eye[1], eye[2], x / L, y / L, z / L, L - 0.1)) { bd = off; best = d; }
    }
  }
  return best;
}
const MAX_DROPS = 64;
const BLAST = { radius: 6, push: 3.2 };   // an HE throws what lies within radius m of it, up to push m (the closer the farther)

// a fresh drop flies from the hands to its resting spot (x, y, z are the resting spot from the start; nobody picks it up before it lands)
const DROP_TOSS_VY = 3;
const dropFlightTime = (h) => Math.min(1.2, (DROP_TOSS_VY + Math.sqrt(DROP_TOSS_VY * DROP_TOSS_VY + 2 * PHYS.gravity * Math.max(0, h))) / PHYS.gravity);
const FIRE_RAYS = [0.35, STEP_HEIGHT + 0.05];   // heights at which flames spread (fireCells)

const newRoundStats = () => ({ spent: 0, nades: 0, hs: 0, knife: 0, smoke: 0, wall: 0 });   // one player's round, for roundFact

export class Sim {
  constructor(opts = {}) {
    this.cfg = { ...DEFAULTS, ...opts };
    if (!MODES.includes(this.cfg.mode)) this.cfg.mode = 'classic';
    if (this.lab()) this.cfg.startMoney = this.cfg.maxMoney;
    this.labCfg = { ...LAB_DEFAULTS };
    if (this.dm()) this.cfg.friendlyFire = true;   // (everyone is an enemy: bullets hit anyone)
    this.eco = economyFor(this.cfg.maxRounds);
    this.players = new Map();
    this.events = [];
    this.lost = { T: 0, CT: 0 };   // players lost this round, by the team they died for
    this.untold = null;   // the round_end event of this tick, its fact still open (update)
    this.time = 0; this.tickLen = 1 / 60;
    this.nextId = 1;
    this.phase = 'warmup';
    this.phaseEnd = 0;
    this.roundNum = 0;
    this.score = { T: 0, CT: 0 };
    this.history = [];   // one [winner, the side it played then, reason] per round; winner goes with the team through a side swap (scoreboard)
    this.resetLosses();
    this.ot = 0; this.otBase = { T: 0, CT: 0 }; this.swapRound = 0;   // overtime period (0 = regulation), score when it began, first round after the last side swap
    this.bomb = null;
    this.drops = [];
    this.nextDropId = 1;
    this.humanGuns = new WeakSet();   // primaries a human threw down: a bot that gets one buys again around it (Bot.regear)
    this.nades = []; this.smokes = []; this.fires = []; this.nextNadeId = 1;
    this.plan = { site: 'A' };
    this.botNameIdx = Math.floor(Math.random() * BOT_NAMES.length);
    this.mend();
    this.lagComp = null;   // LAN server only (LagComp below); offline play never rewinds
  }

  emit(e) { this.events.push(e); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  // ------------------------------------------------------------- players
  addPlayer({ name, team, kn, sk, bot = false, lab = null }) {
    const id = this.nextId++;
    if (team !== 'T' && team !== 'CT') team = this.autoTeam();
    const p = {
      id, name: String(name || 'Player').slice(0, 16), team, bot,
      kn: knifeOf(kn),   // which knife the others see (looks only: shared/knives.js)
      sk: skinsOf(sk),   // the finish of each gun in his hands (looks only: shared/skins.js)
      alive: false, hp: 0, armor: 0, helmet: false, defuser: false, money: this.cfg.startMoney,
      pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, onGround: true,
      yaw: 0, pitch: 0, crouch: false, walk: false,
      inv: { 1: null, 2: newWeapon(defaultPistol(team)), 3: newWeapon('knife') }, c4: false, slot: 2,
      nades: {}, nadeSel: null, primed: 0, primeMode: 0, flashUntil: 0,
      nextFire: 0, pickupRackUntil: 0, reloadEnd: 0, reloadStart: 0, reloadIn: 0, reloadN: 0, reloadEmpty: false, cutReload: false, early: null, shotInacc: 0, recoilIdx: 0, recoilN: [0, 0], punchP: 0, punchY: 0, lastShot: -9,
      burstLeft: 0, hammerAt: 0, dualSide: 0,
      ctl: { fire: false, alt: false, fs: 0, as: 0, rs: 0, slot: 2, nt: null, scoped: false, use: false, ds: 0, us: 0 },
      done: { fs: 0, as: 0, rs: 0, ds: 0, us: 0 }, synced: false,
      planting: 0, defusing: 0, kills: 0, deaths: 0, spawnSeq: 0, lastAttacker: 0, deathPos: null,
      dmgRound: 0, dmgTotal: 0, rs: newRoundStats(), rounds: 0, knifeAt: 0, lastSlash: -9,
      // being hit: aim punch (degrees, decays on its own, added to the shot direction and the view) and tagging (slowed until)
      hitP: 0, hitY: 0, tagUntil: 0, hsKills: 0, killsRound: 0,
      airTop: 0, wasAir: false,   // fall damage: highest point since the feet left the ground
    };
    if (lab) { p.lab = lab; p.brain = new LabBrain(this, p); }
    else if (bot) p.brain = new Bot(this, p, this.cfg.difficulty);
    this.players.set(id, p);
    this.emit({ type: 'join', id, name: p.name, team, bot });
    if (this.phase === 'freeze' || lab) this.spawn(p, true);
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.alive) this.dropOnDeath(p);
    this.players.delete(id);
    this.emit({ type: 'leave', id, name: p.name });
    this.checkRoundEnd();
  }

  autoTeam() {
    const c = { T: 0, CT: 0 }, h = { T: 0, CT: 0 };
    for (const p of this.players.values()) { c[p.team]++; if (!p.bot) h[p.team]++; }
    if (h.T !== h.CT) return h.T < h.CT ? 'T' : 'CT';
    if (c.T !== c.CT) return c.T < c.CT ? 'T' : 'CT';
    return Math.random() < 0.5 ? 'T' : 'CT';
  }

  setTeam(p, team) {
    if (p.team === team || (team !== 'T' && team !== 'CT')) return;
    if (p.alive) this.kill(p, null, 'suicide', false);
    p.team = team;
    p.inv = { 1: null, 2: newWeapon(defaultPistol(team)), 3: newWeapon('knife') };
    p.slot = 2; p.c4 = false; p.defuser = false; p.nades = {}; p.nadeSel = null;
    this.emit({ type: 'team', id: p.id, team });
    if (this.lab()) { p.kept = false; for (const q of this.players.values()) if (q.lab) q.team = team === 'T' ? 'CT' : 'T'; return; }   // (still the other side)
    this.fillBots();
  }

  fillBots() {
    if (this.lab()) return;
    for (const team of ['T', 'CT']) {
      const list = [...this.players.values()].filter(p => p.team === team);
      const humans = list.filter(p => !p.bot).length;
      const bots = list.filter(p => p.bot);
      const want = Math.max(0, this.cfg.quota - humans);
      for (let i = bots.length; i < want; i++) {
        const name = 'BOT ' + BOT_NAMES[this.botNameIdx++ % BOT_NAMES.length];
        this.addPlayer({ name, team, bot: true });
      }
      const extra = bots.sort((a, b) => a.alive - b.alive).slice(0, Math.max(0, bots.length - want));
      for (const b of extra) this.removePlayer(b.id);
    }
  }

  humans() { return [...this.players.values()].filter(p => !p.bot); }

  // ------------------------------------------------------------- match/round flow
  startMatch() {
    this.score = { T: 0, CT: 0 };
    this.history = [];
    this.resetLosses();
    this.roundNum = 0;
    this.ot = 0; this.otBase = { T: 0, CT: 0 }; this.swapRound = 0;
    for (const p of this.players.values()) {
      p.money = this.cfg.startMoney; p.kills = 0; p.deaths = 0; p.dmgTotal = 0; p.rounds = 0; p.hsKills = 0;
      p.alive = false; p.armor = 0; p.helmet = false; p.defuser = false; p.kept = false;
    }
    this.emit({ type: 'match_start' });
    this.startRound();
  }

  // One thing about the round for the win panel, picked at random from those worth telling: { k, n, id? } (null: nothing to tell)
  roundFact(winner) {
    const all = [...this.players.values()], out = [], won = all.filter(p => p.team === winner);
    if (won.length > 1 && !this.lost[winner]) out.push({ k: 'flawless', n: won.length });
    const top = (k, of, least) => { let b = null; for (const p of all) if (of(p) >= least && (!b || of(p) > of(b))) b = p; if (b) out.push({ k, n: of(b), id: b.id }); };
    top('spent', p => p.rs.spent, 1000); top('nades', p => p.rs.nades, 2); top('hs', p => p.rs.hs, 2); top('dmg', p => p.dmgRound, 100);
    top('knife', p => p.rs.knife, 1); top('smoke', p => p.rs.smoke, 1); top('wall', p => p.rs.wall, 1);
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  }

  // What breaks on this map (map-mesh.js BREAKS): bit k - 1 of broken = thing k is gone until the next round
  mend() { this.broken = 0; this.wear = BREAKS.map(() => 0); setBroken(0); }
  chip(part, dmg, dir) {
    if (isBroken(part) || (this.wear[part - 1] += dmg) < BREAK_HP) return;
    this.broken |= 1 << (part - 1); setBroken(this.broken);
    this.emit({ type: 'break', k: part, br: this.broken, d: dir ? dir.map(r2) : null });
  }

  startRound() {
    this.roundNum++;
    this.mend();
    this.bomb = null;
    this.lost = { T: 0, CT: 0 };
    this.tDown = 0;   // Terrorists eliminated by the CTs this round (CT_KILL_BONUS)
    this.drops = [];
    this.nades = []; this.smokes = []; this.fires = [];
    this.phase = 'freeze';
    this.phaseEnd = this.time + (this.lab() ? 0 : this.dm() ? this.cfg.dmFreeze : this.cfg.freezeTime);
    this.plan = { site: Math.random() < 0.5 ? 'A' : 'B' };
    const used = { T: 0, CT: 0 };
    const order = { T: shuffle([...SPAWNS.T.keys()]), CT: shuffle([...SPAWNS.CT.keys()]) };
    for (const p of this.players.values()) {
      p.dmgRound = 0; p.killsRound = 0; p.rs = newRoundStats();
      const k = order[p.team][used[p.team]++ % SPAWNS[p.team].length];
      if (this.dm()) { p.alive = false; p.respawnAt = 0; this.spawn(p, false, this.dmSpot(p)); }   // (a fresh start for everyone, spread over the map)
      else this.spawn(p, false, SPAWNS[p.team][k]);
    }
    const ts = [...this.players.values()].filter(p => p.team === 'T');
    if (ts.length && !this.dm() && !this.lab()) ts[Math.floor(Math.random() * ts.length)].c4 = true;
    this.teamAtStart = { T: ts.length, CT: [...this.players.values()].filter(p => p.team === 'CT').length };
    let ctRole = 0;
    for (const p of this.players.values()) if (p.brain) p.brain.roundStart(p.team === 'CT' ? ctRole++ : 0);
    this.emit({ type: 'round_start', round: this.roundNum });
  }

  spawn(p, late, spot) {
    if (!spot) spot = SPAWNS[p.team][Math.floor(Math.random() * SPAWNS[p.team].length)];
    if (!p.alive && p.kept) {   // (practice range: back with what they had)
      p.kept = false; p.primed = 0;
      for (const s of [1, 2]) if (p.inv[s]) p.inv[s] = { ...newWeapon(p.inv[s].id), burst: p.inv[s].burst };
      if (p.armor > 0 || p.helmet) p.armor = 100;
      if (!this.hasSlot(p, p.slot)) p.slot = p.inv[1] ? 1 : p.inv[2] ? 2 : 3;
    } else if (!p.alive) {
      p.inv = { 1: null, 2: newWeapon(defaultPistol(p.team)), 3: newWeapon('knife') };
      p.armor = 0; p.helmet = false; p.defuser = false; p.nades = {}; p.nadeSel = null;
      p.slot = 2;
    } else {
      // survivors keep their guns and get them restocked (CS refills magazine + reserve every round)
      for (const s of [1, 2]) {
        const ws = p.inv[s], W = ws && WEAPONS[ws.id];
        if (W) { ws.mag = W.mag ?? 0; ws.reserve = W.reserve ?? 0; }
      }
      if (!this.hasSlot(p, p.slot)) p.slot = p.inv[1] ? 1 : 2;
    }
    p.alive = true; p.hp = 100; p.c4 = false; p.bought = [];   // purchase log: what can still be refunded
    p.spawnT = this.time; p.respawnAt = 0;
    p.prot = this.dm() ? { until: this.time + this.cfg.dmProtect, ends: false, base: null } : null;
    if (this.dm()) { p.armor = 100; p.helmet = true; this.dmGiveKit(p); }   // (Deathmatch: every spawn comes with kevlar + helmet and the last chosen loadout)
    const [x, z] = spot;
    p.pos = { x, y: groundAt(x, z, PHYS.radius, heightAt(x, z)), z };
    p.vel = { x: 0, y: 0, z: 0 }; p.onGround = true;
    const look = this.dm() ? [SIZE / 2, SIZE / 2] : SPAWN_LOOK[p.team] || [SIZE / 2, SIZE / 2];
    p.yaw = Math.atan2(-(look[0] - x), -(look[1] - z)); p.pitch = 0;
    p.reloadEnd = 0; p.planting = 0; p.defusing = 0; p.primed = 0; p.flashUntil = 0; p.knifeAt = 0; p.recoilIdx = 0; p.recoilN[0] = p.recoilN[1] = 0; p.punchP = 0; p.punchY = 0; p.shotInacc = 0;
    p.burstLeft = 0; p.hammerAt = 0; p.hitP = 0; p.hitY = 0; p.tagUntil = 0; p.airTop = p.pos.y; p.wasAir = false; p.fireGuard = false; p.dlk = 0;
    p.nextFire = this.time + 0.3;
    p.pickupRackUntil = 0; p.cutReload = false;
    if (p.lab) { labEquip(this, p, newWeapon); labPlace(p); }
    p.spawnSeq++;
    p.ctl.slot = p.slot;
    if (late && p.brain) p.brain.roundStart(0);
  }

  // lossStreak = how the teams are doing (bots read it), lossCount = the economy's counter, lastLoss = what the last lost round paid
  resetLosses() {
    const n = this.eco.startLosses;
    this.lossStreak = { T: 0, CT: 0 }; this.lossCount = { T: n, CT: n }; this.lastLoss = { T: 0, CT: 0 };
  }
  // Money for a player with the reasons, like the CS chat lines ("+$300: Award for ..."): items = [[amount, text], ...].
  // Only humans get the chat event (bots have no chat feed to read)
  award(p, amt, why) {
    if (this.lab()) return;
    p.money = Math.max(0, Math.min(this.cfg.maxMoney, p.money + amt));
    this.moneyNote(p, [[amt, why]]);
  }
  moneyNote(p, items) { if (!p.bot && items.length) this.emit({ type: 'money', id: p.id, items }); }
  // what the team's next lost round pays each player
  lossPay(team) { const E = this.eco; return E.lossBase + E.lossStep * Math.min(E.lossMax, this.lossCount[team]); }

  endRound(winner, reason) {
    if (this.phase !== 'live' && this.phase !== 'freeze') return;
    this.phase = 'post';
    this.phaseEnd = this.time + this.cfg.roundEndDelay;
    this.score[winner]++;
    this.history = [...this.history, [winner, winner, reason]];   // (a new array each time: the LAN delta compares by value)
    const loser = winner === 'T' ? 'CT' : 'T';
    this.lossStreak[winner] = Math.max(0, this.lossStreak[winner] - 1);
    this.lossStreak[loser] = Math.min(this.lossStreak[loser] + 1, 5);
    const winMoney = reason === 'bomb' || reason === 'defuse' ? this.eco.winBomb : this.eco.win;
    const lossMoney = this.lastLoss[loser] = this.lossPay(loser);
    this.lossCount[loser] = Math.min(this.lossCount[loser] + 1, this.eco.lossMax);
    this.lossCount[winner] = Math.max(0, this.lossCount[winner] - 1);
    const pay = {};   // what every player gets for the round (shown on the round-end panel)
    const WIN_WHY = { elim: 'eliminating the enemy team', bomb: 'the bomb detonating', defuse: 'defusing the bomb', time: 'running down the clock' };
    for (const p of this.players.values()) {
      const items = [];
      if (p.team === winner) items.push([winMoney, 'Team award for winning by ' + WIN_WHY[reason]]);
      // CS rule: Ts still alive when the clock runs out (no plant) saved their guns and get no loss bonus
      else if (reason === 'time' && p.team === 'T' && p.alive) items.push([0, 'No income for surviving the time-out without a plant']);
      else {
        items.push([lossMoney, 'Income for losing the round']);
        if (p.team === 'T' && this.bomb) items.push([PLANT_LOSS_BONUS, 'Team award for planting the bomb']);
      }
      if (p.team === 'CT' && this.tDown) items.push([CT_KILL_BONUS * this.tDown, `Team award for eliminating ${this.tDown} Terrorist${this.tDown > 1 ? 's' : ''}`]);
      const m = items.reduce((a, x) => a + x[0], 0);
      pay[p.id] = m;
      p.money = Math.min(p.money + m, this.cfg.maxMoney);
      this.moneyNote(p, items);
      p.defusing = 0; p.rounds++;
      if (p.team !== 'T') p.planting = 0;   // (a plant under way goes on: the C4 can still be planted after the round, for the planter's award)
    }
    // MVP like CS: the planter of a bomb that goes off, the defuser, else the winner with the most kills this round
    let mvp = reason === 'bomb' ? (this.bomb && this.bomb.planter) || 0 : reason === 'defuse' ? (this.bomb && this.bomb.defuser) || 0 : 0;
    if (!mvp || !this.players.has(mvp)) {
      mvp = 0; let best = 0;
      for (const p of this.players.values()) if (p.team === winner && p.killsRound > best) { best = p.killsRound; mvp = p.id; }
    }
    const mp = this.players.get(mvp);
    this.emit(this.untold = { type: 'round_end', winner, reason, score: { ...this.score }, mvp, mvpKills: mp ? mp.killsRound : 0, pay, fact: null });
  }

  // Match format. Regulation: cfg.maxRounds rounds (MR12 = 24), sides swap at half, first past half wins. A draw goes
  // to overtime periods of cfg.otRounds (MR3 = 6 rounds, sides swap after 3, everyone gets cfg.otMoney and a fresh
  // loadout at the start of each OT half, first to 4 of the period wins, 3-3 means another period). Round numbers keep
  // counting through overtime; the period's own score is score - otBase.
  periodStart() { return this.ot ? this.cfg.maxRounds + (this.ot - 1) * this.cfg.otRounds : 0; }
  periodLen() { return this.ot ? this.cfg.otRounds : this.cfg.maxRounds; }
  halfLen() { return Math.floor(this.periodLen() / 2); }
  roundInPeriod() { return this.roundNum - this.periodStart(); }
  periodWins(team) { return this.score[team] - this.otBase[team]; }
  pistolRound() { return !this.ot && !this.dm() && !this.lab() && (this.roundNum === 1 || this.roundNum === this.halfLen() + 1); }   // OT halves start with $10,000, not a pistol round
  lastRoundOfHalf() { const r = this.roundInPeriod(); return r === this.halfLen() || r === this.periodLen(); }
  matchPoint(team) { return this.periodWins(team) === this.halfLen(); }   // one more round win takes the match

  nextRoundOrHalf() {
    const half = this.halfLen(), len = this.periodLen(), r = this.roundInPeriod();
    const wT = this.periodWins('T'), wCT = this.periodWins('CT');
    if (wT > half || wCT > half || (r >= len && (wT !== wCT || !(this.cfg.otRounds > 0)))) {
      const w = this.score.T === this.score.CT ? 'draw' : this.score.T > this.score.CT ? 'T' : 'CT';
      this.phase = 'gameover';
      this.phaseEnd = this.time + 10;
      this.emit({ type: 'gameover', winner: w, score: { ...this.score }, ot: this.ot });
      return;
    }
    if (r >= len) {
      // tied after regulation (or after an OT period): another overtime period, same sides, fresh money
      this.ot++; this.otBase = { ...this.score };
      this.newHalf(false, this.cfg.otMoney);
      this.emit({ type: 'overtime', n: this.ot, score: { ...this.score }, rounds: this.cfg.otRounds, money: this.cfg.otMoney });
    } else if (r === half) {
      this.newHalf(true, this.ot ? this.cfg.otMoney : this.cfg.startMoney);
      this.emit({ type: 'halftime', score: { ...this.score }, ot: this.ot });
    }
    this.startRound();
  }

  // a new half: everyone respawns with a fresh loadout and the half's start money; swap = change sides
  newHalf(swap, money) {
    for (const p of this.players.values()) {
      if (swap) p.team = p.team === 'T' ? 'CT' : 'T';
      p.alive = false; p.money = money; p.c4 = false;
    }
    if (swap) {
      this.score = { T: this.score.CT, CT: this.score.T };
      this.history = this.history.map(([w, side, why]) => [w === 'T' ? 'CT' : 'T', side, why]);
      this.otBase = { T: this.otBase.CT, CT: this.otBase.T };
      this.swapRound = this.roundNum + 1;   // bots forget the opponent they read in the previous half
    }
    this.resetLosses();
  }

  // Deathmatch spawn: the candidate spot (both spawns, the sites' hold spots) farthest from every living player, skipping any a
  // living player can see; a little randomness among the good ones so the same spot does not come up every time
  dmSpot(p) {
    if (!this.dmSpots) {
      const raw = [...SPAWNS.T, ...SPAWNS.CT, ...(SPOTS.A?.hold || []), ...(SPOTS.B?.hold || [])];
      for (const site of ['A', 'B']) for (const r of TACTICS.routes?.[site] || []) raw.push(...(r.via || []));   // (the T routes: Long, Short, Mid, the tunnels)
      for (const site of ['A', 'B']) raw.push(...(TACTICS.lurk?.[site] || []));
      for (const h of TACTICS.ctPlan?.long?.holds || []) raw.push(h.pos);
      this.dmSpots = raw.filter(s => Array.isArray(s) && isFinite(s[0]) && isFinite(s[1]) && WALK[Math.floor(s[1]) * SIZE + Math.floor(s[0])] === 1);
    }
    const live = [...this.players.values()].filter(q => q.alive && q !== p);
    let best = null, bestSc = -Infinity;
    for (const s of this.dmSpots) {
      const [x, z] = s, y = heightAt(x, z);
      let near = Infinity, seen = false;
      for (const q of live) {
        near = Math.min(near, Math.hypot(q.pos.x - x, q.pos.z - z));
        if (!seen && Math.hypot(q.pos.x - x, q.pos.z - z) < 87 && this.los([q.pos.x, q.pos.y + 1.6 * BODY, q.pos.z], [x, y + 1.4 * BODY, z])) seen = true;
      }
      const sc = Math.min(near, 58) - (seen ? 72 : 0) + Math.random() * 11;
      if (sc > bestSc) { bestSc = sc; best = s; }
    }
    return best ? [best[0], best[1]] : SPAWNS[p.team][0];
  }
  // Deathmatch over: the most kills wins (ties: fewer deaths)
  dmEnd() {
    const ranked = [...this.players.values()].sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));
    const top = ranked[0];
    this.phase = 'gameover';
    this.phaseEnd = this.time + 10;
    this.emit({ type: 'gameover', winner: top ? top.team : 'draw', score: { ...this.score }, ot: 0, dm: top ? { id: top.id, name: top.name, kills: top.kills, deaths: top.deaths } : null });
  }

  checkRoundEnd() {
    if (this.phase !== 'live' || this.dm() || this.lab()) return;   // (Deathmatch: no rounds, the clock ends the match)
    const alive = { T: 0, CT: 0 };
    for (const p of this.players.values()) if (p.alive) alive[p.team]++;
    if (this.bomb) {
      if (alive.CT === 0 && this.teamAtStart.CT > 0) this.endRound('T', 'elim');
    } else {
      if (alive.T === 0 && this.teamAtStart.T > 0) this.endRound('CT', 'elim');
      else if (alive.CT === 0 && this.teamAtStart.CT > 0) this.endRound('T', 'elim');
    }
  }

  // ------------------------------------------------------------- inputs
  handleMessage(id, m) {
    const p = this.players.get(id);
    if (!p || !m) return;
    switch (m.t) {
      case 'in': this.applyInput(p, m); break;
      case 'buy': this.buy(p, m.item); break;
      case 'sell': this.sell(p, m.item); break;
      case 'chat': this.emit({ type: 'chat', id, name: p.name, team: p.team, text: String(m.text || '').slice(0, 120) }); break;
      case 'dropreq': this.requestDrop(p, m.w); break;
      case 'cmd': this.command(p, m); break;
    }
  }

  applyInput(p, m) {
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    p.ackSeq = m.ss;   // (the life this input belongs to)
    if (m.ss === p.spawnSeq && p.alive && this.phase !== 'freeze' && Array.isArray(m.p)) {
      p.pos.x = num(m.p[0], p.pos.x); p.pos.y = num(m.p[1], p.pos.y); p.pos.z = num(m.p[2], p.pos.z);
      if (Array.isArray(m.v)) { p.vel.x = num(m.v[0]); p.vel.y = num(m.v[1]); p.vel.z = num(m.v[2]); }
      p.onGround = !!m.g;
    }
    p.yaw = num(m.yaw, p.yaw); p.pitch = Math.max(-1.55, Math.min(1.55, num(m.pitch, p.pitch)));
    p.crouch = !!m.c || (p.crouch && blockedAt(p.pos.x, p.pos.z, p.pos.y, p.onGround ? PHYS.stepH : PHYS.airStepCrouch, PHYS.radius - 0.01)); p.walk = !!m.w;   // (stays crouched where there is no room to stand; 1 cm of slack: the position arrives rounded)
    if (p.planting && BOT_TUNING.plantCrouch) p.crouch = true;   // (plantCrouch: the planter can not stand up mid-plant)
    const c = p.ctl;
    if (!p.synced) { p.done.fs = num(m.fs); p.done.as = num(m.as); p.done.rs = num(m.rs); p.done.ds = num(m.ds); p.done.us = num(m.us); p.synced = true; }
    c.fire = !!m.f; c.alt = !!m.a; c.fs = num(m.fs); c.as = num(m.as); c.rs = num(m.rs); c.slot = num(m.sl, c.slot); c.scoped = !!m.sc;
    c.nt = GRENADES.includes(m.nt) ? m.nt : null;
    c.use = !!m.u; c.ds = num(m.ds); c.us = num(m.us);
  }

  command(p, m) {
    if (m.c === 'lab') { this.labCommand(p, m); return; }
    if (this.lab() && !['team', 'restart'].includes(m.c)) return;
    switch (m.c) {
      case 'team': this.setTeam(p, m.team); break;
      case 'quota': this.cfg.quota = Math.max(0, Math.min(10, m.v | 0)); this.fillBots(); break;
      case 'addbot': this.cfg.quota = Math.min(10, this.cfg.quota + 1); this.fillBots(); break;
      case 'kickbot': this.cfg.quota = Math.max(0, this.cfg.quota - 1); this.fillBots(); break;
      case 'difficulty':
        if (DIFFICULTIES.includes(m.v)) {
          this.cfg.difficulty = m.v;
          for (const q of this.players.values()) if (q.brain) q.brain.setSkill(m.v);
        }
        break;
      case 'restart': this.startMatch(); break;
    }
    this.emit({ type: 'info', text: `${p.name}: ${m.c}${m.v !== undefined ? ' ' + m.v : ''}${m.team ? ' ' + m.team : ''}` });
  }

  // practice range: op 'add' (kind 'bot' or 'dummy', where the player looks), 'del' (the one looked at), 'clear', 'cfg' (move, shoot, w, armor: for all bots)
  labCommand(p, m) {
    if (!this.lab() || p.bot) return;
    const units = [...this.players.values()].filter(q => q.lab), tell = (text) => this.emit({ type: 'lab', id: p.id, text });
    if (m.op === 'add') {
      if (!p.alive) return;
      if (units.length >= LAB_MAX) { tell(`At most ${LAB_MAX} bots and dummies`); return; }
      const at = labSpot(this, p), dummy = m.kind === 'dummy';
      if (!at) { tell('No room there'); return; }
      const no = this.labNo = (this.labNo || 0) + 1;
      this.addPlayer({ name: dummy ? 'Dummy ' + no : 'BOT ' + BOT_NAMES[this.botNameIdx++ % BOT_NAMES.length], team: p.team === 'T' ? 'CT' : 'T', bot: true, lab: { kind: dummy ? 'dummy' : 'bot', ...at, hit: null, total: 0, hits: 0, downs: 0 } });
    } else if (m.op === 'del') {
      const f = dirFromAngles(p.yaw, p.pitch); let best = null, least = 0.12;   // (rad off the crosshair)
      for (const q of units) {
        const dx = q.pos.x - p.pos.x, dy = q.pos.y + BODY - p.pos.y - eyeHeight(p.crouch), dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz) || 1;
        const off = Math.acos(Math.max(-1, Math.min(1, (dx * f[0] + dy * f[1] + dz * f[2]) / d))) - Math.atan2(0.5, d);
        if (off < least) { least = off; best = q; }
      }
      if (best) this.removePlayer(best.id); else tell('Look at the one to remove');
    } else if (m.op === 'clear') for (const q of units) this.removePlayer(q.id);
    else if (m.op === 'reset') for (const q of units) { Object.assign(q.lab, { hit: null, total: 0, hits: 0, downs: 0 }); if (q.lab.kind === 'dummy') labWhole(q); }
    else if (m.op === 'cfg') {
      const C = this.labCfg, w = C.w, armor = C.armor;
      if (['still', 'move'].includes(m.move)) C.move = m.move;
      if (typeof m.shoot === 'boolean') C.shoot = m.shoot;
      if (typeof m.armor === 'boolean') C.armor = m.armor;
      if (labGuns().includes(m.w)) C.w = m.w;
      if (C.w !== w || C.armor !== armor) for (const q of units) if (q.alive && (q.lab.kind === 'bot' || C.armor !== armor)) labEquip(this, q, newWeapon);
    }
  }

  lab() { return this.cfg.mode === 'lab'; }
  free() { return this.dm() || this.lab(); }   // nothing costs money, and the spare ammo never runs out
  dm() { return this.cfg.mode === 'dm'; }
  // Deathmatch phase 0-3 (pistols, light, medium, heavy): the live clock split in four equal parts
  dmPhase() {
    if (this.phase !== 'live') return this.phase === 'gameover' ? DM_PHASES.length - 1 : 0;
    return Math.max(0, Math.min(DM_PHASES.length - 1, Math.floor((this.time - this.liveStart) / this.cfg.dmTime * DM_PHASES.length)));
  }
  // are a and b enemies? (Deathmatch: anyone else is)
  foe(a, b) { return a !== b && (a.team !== b.team || this.cfg.mode === 'dm'); }

  // Deathmatch spawn protection (p.prot: until = when it runs out, ends = the player has acted, base = how it stood at first)
  immune(p) { return !!p.prot && this.time < p.prot.until; }
  updateProtect(p) {
    const S = p.prot, c = p.ctl;
    if (!S) return;
    if (this.time >= S.until) { p.prot = null; return; }
    if (S.ends || this.phase !== 'live' || (!p.brain && p.ackSeq !== p.spawnSeq)) return;   // (a human: only from the first input of this life on, the ones before still carry the old view)
    const B = S.base || (S.base = { yaw: p.yaw, pitch: p.pitch, fs: c.fs, as: c.as }), W = WEAPONS[this.curWeaponId(p)];
    const turned = Math.hypot(wrapAngle(p.yaw - B.yaw), p.pitch - B.pitch) > 0.05;   // (3 degrees: a nudge of the mouse does not count)
    const shot = c.fire || c.fs !== B.fs || ((W.melee || W.revolver) && (c.alt || c.as !== B.as));
    if (turned || shot || Math.hypot(p.vel.x, p.vel.z) > 0.5 || p.vel.y > 1) { S.ends = true; S.until = Math.min(S.until, this.time + this.cfg.dmProtectEnd); }
  }

  canBuy(p) {
    if (!p.alive) return false;
    if (this.lab()) return !p.lab;
    if (this.dm()) return (this.phase === 'freeze' || this.phase === 'live') && this.time - (p.spawnT || 0) <= this.cfg.dmBuyTime;   // (anywhere, for a while after each spawn)
    if (this.phase === 'freeze') return true;
    if (this.phase !== 'live' || this.time > this.liveStart + this.cfg.buyTime) return false;
    return inBuyZone(p.team, p.pos.x, p.pos.z);
  }

  buy(p, item) {
    if (!this.canBuy(p)) return false;
    const W = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null, E = Object.hasOwn(EQUIPMENT, item) ? EQUIPMENT[item] : null;   // own keys only: 'toString' etc. must not be buyable
    if (W && this.dm() && !dmAllowed(item, this.dmPhase())) return false;   // (Deathmatch: not unlocked yet, or a grenade)
    if (W && W.type === 'grenade') {
      if (W.team && W.team !== p.team && !this.lab()) return false;
      const have = p.nades[item] || 0;
      const cost = this.free() ? 0 : W.price;
      if (p.money < cost || !this.canCarry(p, item)) return false;
      p.nades[item] = have + 1;
      p.money -= cost; p.rs.spent += cost; (p.bought || (p.bought = [])).push({ item, cost });
      if (!p.nadeSel) p.nadeSel = item;
      this.emit({ type: 'buy', id: p.id, item, slot: 0 });
      return true;
    }
    if (W && W.price) {
      if (W.team && W.team !== p.team && !this.lab()) return false;
      const cost = this.free() ? 0 : W.price;
      if (p.money < cost) return false;
      const cur = p.inv[W.slot];
      if (cur && cur.id === item) return false;
      let prevDrop = null;
      if (cur && this.dm()) { if (p.slot === W.slot) p.slot = 3; }   // (the old gun is gone, not on the floor; slot 3: so that switchTo draws the new one)
      else if (cur) { this.dropItem(p, W.slot, 0.6); prevDrop = this.drops.find(d => d.ws === cur) || null; }
      const ws = p.inv[W.slot] = newWeapon(item);
      p.money -= cost; p.rs.spent += cost; (p.bought || (p.bought = [])).push({ item, cost, ws, prev: cur || null, prevDrop });
      this.switchTo(p, W.slot);
      p.ctl.slot = W.slot;
    } else if (E) {
      let cost = E.price;
      if (item === 'kevlar') { if (p.armor >= 100) return false; }
      else if (item === 'helmet') { if (p.armor >= 100 && p.helmet) return false; if (p.armor >= 100) cost = 350; }
      else if (item === 'defuser') { if (p.team !== 'CT' || p.defuser) return false; }
      if (this.free()) cost = 0;
      if (p.money < cost) return false;
      p.money -= cost; p.rs.spent += cost; (p.bought || (p.bought = [])).push({ item, cost, armor: p.armor, helmet: p.helmet });
      if (item === 'kevlar') p.armor = 100;
      if (item === 'helmet') { p.armor = 100; p.helmet = true; }
      if (item === 'defuser') p.defuser = true;
    } else return false;
    this.emit({ type: 'buy', id: p.id, item, slot: W ? W.slot : 0 });
    this.dmKeepKit(p);
    return true;
  }
  // Deathmatch: the loadout a player chose is remembered and given back on every respawn (no need to buy again).
  // Taken from what the player holds right after a buy / refund in the buy window (a gun picked up later does not count)
  dmKeepKit(p) {
    if (!this.dm()) return;
    const T = p.team, i2 = p.inv[2] && p.inv[2].id;
    p.dmKit = { 1: p.inv[1] ? p.inv[1].id : null, 2: i2 && i2 !== defaultPistol(T) ? i2 : null, team: T };
  }
  dmGiveKit(p) {
    const K = p.dmKit, ph = this.dmPhase();
    if (!K || K.team !== p.team) return;   // (a side switch: the old side's guns are not ours)
    for (const s of [1, 2]) if (K[s] && dmAllowed(K[s], ph)) p.inv[s] = newWeapon(K[s]);
    p.slot = p.inv[1] ? 1 : 2;
  }

  // Refund something bought this round (right-click in the buy menu, like CS): only while buying is still
  // allowed, and only items still in hand (a dropped or replaced gun is gone). Returns true on success.
  sell(p, item) {
    if (!this.canBuy(p) || !p.bought) return false;
    const k = p.bought.map(b => b.item).lastIndexOf(item);
    if (k < 0) return false;
    const b = p.bought[k], W = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null;
    if (W && W.type === 'grenade') {
      if (!(p.nades[item] > 0)) return false;
      if (--p.nades[item] <= 0) delete p.nades[item];
      if (!(p.nades[p.nadeSel] > 0)) p.nadeSel = this.pickNade(p);
    } else if (W) {
      // only the very gun that was bought, unused (a fired or reloaded gun can't be cashed in for fresh ammo), and
      // only if the gun it replaced is still on the floor to take back (no duplicating the default pistol; Deathmatch: it just comes back)
      const cur = p.inv[W.slot];
      if (!cur || cur !== b.ws || cur.mag !== (W.mag ?? 0) || cur.reserve !== (W.reserve ?? 0)) return false;
      if (b.prev && !this.dm()) {
        const di = this.drops.indexOf(b.prevDrop);
        if (di < 0) return false;
        this.drops.splice(di, 1);
      }
      p.inv[W.slot] = b.prev;
      const s = p.inv[1] ? 1 : 2;
      this.switchTo(p, s); p.ctl.slot = s;
    } else {
      if (item === 'defuser') { if (!p.defuser) return false; p.defuser = false; }
      // armor never goes back up (no free repairs); a kevlar can't be refunded under a helmet bought after it
      else if (item === 'kevlar') {
        if (p.armor < 100 || p.bought.some((x, i) => i > k && x.item === 'helmet')) return false;
        p.armor = Math.min(p.armor, b.armor); p.helmet = p.helmet && b.helmet;
      } else if (item === 'helmet') {
        if (!p.helmet || p.armor < 100) return false;   // damaged armor can't be cashed in
        p.helmet = b.helmet; if (b.armor < 100) p.armor = b.armor;   // back to what it was before (full set: armor goes too)
      }
      else return false;
    }
    p.money = Math.min(this.cfg.maxMoney, p.money + b.cost);  p.rs.spent -= b.cost;
    p.bought.splice(k, 1);
    this.emit({ type: 'sell', id: p.id, item });
    this.dmKeepKit(p);
    return true;
  }

  // Buy a gun and drop it at a teammate's feet (bots buying for a poor teammate in freeze time)
  buyDrop(p, item, mate) {
    const W = WEAPONS[item];
    if (!W || !W.price || W.type === 'grenade' || !mate || mate.team !== p.team || !mate.alive) return false;
    if (!this.canBuy(p) || (W.team && W.team !== p.team) || p.money < W.price) return false;
    p.money -= W.price; p.rs.spent += W.price;
    const d = { id: this.nextDropId++, kind: 'gun', w: item, ws: newWeapon(item), x: mate.pos.x, y: standHeight(mate.pos.x, mate.pos.z, mate.pos.y), z: mate.pos.z, noPick: p.id, noPickUntil: this.time + 5, forId: mate.id, forUntil: this.time + 4 };
    this.drops.push(d);
    this.capDrops();
    this.emit({ type: 'buy', id: p.id, item, slot: 0 });
    return true;
  }

  // A player without a primary asks the team for a drop (J / the buy menu): the richest bot teammate who can still buy
  // and afford the gun (w = the requester's preferred primary, else the team's rifle) buys it and drops it at the
  // requester's feet (reserved for them, buyDrop). Team-only chat lines say who asked and who answered.
  requestDrop(p, w) {
    if (this.free() || !p.alive || p.inv[1] || !this.canBuy(p)) return;
    if (this.time < (p.dropReqUntil || 0)) return;
    p.dropReqUntil = this.time + 3;
    const W0 = Object.hasOwn(WEAPONS, w || '') ? WEAPONS[w] : null;
    const item = W0 && W0.slot === 1 && W0.price && (!W0.team || W0.team === p.team) ? w : p.team === 'T' ? 'ak47' : 'm4a1s';
    const price = WEAPONS[item].price;
    const say = (q, text) => this.emit({ type: 'chat', id: q.id, name: q.name, team: q.team, text, tm: 1 });
    say(p, `I need a drop (${WEAPONS[item].name})`);
    if (this.drops.some(d => d.forId === p.id && this.time < d.forUntil)) return;
    let giver = null;
    for (const q of this.players.values()) {
      if (q === p || !q.bot || !q.alive || q.team !== p.team || q.money < price || !this.canBuy(q)) continue;
      if (!giver || q.money > giver.money) giver = q;
    }
    if (giver && this.buyDrop(giver, item, p)) { say(giver, `Dropping you one: ${WEAPONS[item].name}`); this.emit({ type: 'dropreq', id: p.id, by: giver.id, w: item }); }
    else this.emit({ type: 'dropreq', id: p.id, by: 0, w: item });
  }

  // ------------------------------------------------------------- weapons
  hasSlot(p, s) { return s === 4 ? this.nadeCount(p) > 0 : s === 5 ? p.c4 : !!p.inv[s]; }
  nadeCount(p) { let n = 0; for (const k in p.nades) n += p.nades[k]; return n; }
  canCarry(p, id) { const W = WEAPONS[id]; return (p.nades[id] || 0) < W.max && this.nadeCount(p) < MAX_GRENADES && !(W.nade === 'fire' && (p.nades.molotov || p.nades.incgrenade)); }
  pickNade(p, pref) {
    if (pref && p.nades[pref] > 0) return pref;
    return GRENADES.find(g => p.nades[g] > 0) || null;
  }

  switchTo(p, slot, pickup = false) {
    if (slot === p.slot && !pickup) return;
    if (!this.hasSlot(p, slot)) return;
    p.slot = slot;
    p.cutReload = false; p.reloadEnd = 0; p.planting = 0; p.primed = 0; p.burstLeft = 0; p.hammerAt = 0;
    if (slot === 4) p.nadeSel = this.pickNade(p, p.ctl.nt || p.nadeSel);
    const id = this.curWeaponId(p);
    const ready = this.time + (WEAPONS[id].deploy || 0.5);
    p.nextFire = Math.max(p.nextFire, ready);
    p.pickupRackUntil = pickup ? ready : 0; if (pickup) p.scopeFrom = ready;
  }

  curWeaponId(p) {
    if (p.slot === 5) return 'c4';
    if (p.slot === 4) return p.nadeSel || 'hegrenade';
    return p.inv[p.slot] ? p.inv[p.slot].id : 'knife';
  }

  // No looking through a scope or sight unless the gun is idle: not while it is drawn, reloaded, its bolt worked, or a bomb defused (game.js scopeBusy: the same rule)
  scopeBusy(p) { return !!p.reloadEnd || !!p.defusing || this.time < (p.scopeFrom || 0); }

  startReload(p) {
    const ws = p.inv[p.slot];
    if (!ws || p.slot > 2 || p.reloadEnd || this.time < p.pickupRackUntil) return;
    const W = WEAPONS[ws.id];
    if (ws.mag >= W.mag || ws.reserve <= 0) return;
    p.burstLeft = 0; p.hammerAt = 0;
    const n = p.reloadN = W.shells ? shellsFor(W, ws) : 0;   // shells to load, one by one
    p.reloadStart = this.time; p.reloadEnd = this.time + reloadTable(ws.id, n).dur; p.reloadEmpty = ws.mag <= 0; p.cutReload = false;
    p.reloadIn = this.time + (W.shells ? SHELL.open + SHELL.per * SHELL_IN : insertTime(ws.id));   // when the (next) rounds are in the gun
    this.emit({ type: 'reload', id: p.id, w: ws.id, empty: p.reloadEmpty, n });   // empty: the action stands open, else it is pulled back by hand
  }

  updateWeapon(p, dt) {
    const c = p.ctl, t = this.time;
    if (c.slot !== p.slot) this.switchTo(p, c.slot);
    if (!this.hasSlot(p, p.slot)) { p.slot = p.inv[1] ? 1 : p.inv[2] ? 2 : 3; p.primed = 0; }
    if (p.slot === 4) {
      // change grenade type while holding one (key 4 cycles on the client)
      const want = this.pickNade(p, c.nt || p.nadeSel);
      if (want !== p.nadeSel) {
        // (the pin was out: that grenade is put away unthrown, and the button still held does not pull the next one's pin)
        if (p.primed) { p.primed = 0; if (!p.brain) p.fireGuard = true; }
        p.nadeSel = want;
        p.nextFire = Math.max(p.nextFire, t + WEAPONS[want].deploy);
      }
    }
    const wid = this.curWeaponId(p), W = WEAPONS[wid], ws = p.inv[p.slot];
    const held = p.slot + wid + p.spawnSeq;
    if (p.heldGun !== held) { p.heldGun = held; p.scopeFrom = t + (W.deploy || 0.5); }   // (another gun in the hands: it is drawn first)
    if (c.scoped && this.scopeBusy(p)) c.scoped = false;
    // defuseLock: a player holding the defuse (the bomb's defuser, E still held) can not fire, swing, pull a pin / throw or START a reload; the presses made meanwhile are
    // consumed (no queue), inspecting (client only), switching, dropping, the burst toggle and a reload already running are not touched. E released = the lock is off this very tick.
    const dlock = BOT_TUNING.defuseLock && p.defusing && c.use;

    // recoil / inaccuracy recovery
    if (t - p.lastShot > punchRecoverAfter(W)) {
      const k = Math.exp(-dt * 7);
      p.punchP *= k; p.punchY *= k; p.recoilIdx *= k; p.recoilN[0] *= k; p.recoilN[1] *= k;
      if (p.recoilIdx < 0.15) p.recoilIdx = 0;
    }
    if (W.inacc) p.shotInacc *= Math.exp(-dt / W.inacc.recover);
    if (p.hitP || p.hitY) { const k = Math.exp(-dt * (p.bot ? HIT_PUNCH_BOT : HIT_PUNCH).back); p.hitP *= k; p.hitY *= k; if (Math.abs(p.hitP) + Math.abs(p.hitY) < 0.05) p.hitP = p.hitY = 0; }
    if (wid !== 'c4') p.planting = 0;   // the C4 left the hands mid-plant (dropped with G): no stuck "planting" state

    // the rounds count once they are in the gun (switching away after that keeps them); the action is still worked before it can fire
    if (p.reloadEnd && p.reloadIn && t >= p.reloadIn) {
      if (W.shells) { ws.mag++; ws.reserve--; p.reloadIn = ws.mag < W.mag && ws.reserve > 0 ? p.reloadIn + SHELL.per : 0; }
      else { [ws.mag, ws.reserve] = reloaded(W, ws); p.reloadIn = 0; }
      if (this.free()) ws.reserve = W.reserve;   // (the spare ammo never runs out)
    }
    if (p.reloadEnd && t >= p.reloadEnd) p.reloadEnd = 0;
    if (c.rs !== p.done.rs) { p.done.rs = c.rs; if (!dlock) this.startReload(p); }
    if (c.ds !== p.done.ds) {
      p.done.ds = c.ds;
      if (p.slot === 1 || p.slot === 2 || p.slot === 5) { this.dropItem(p, p.slot, 2.2); if (this.curWeaponId(p) !== wid) return; }   // the rest of this tick belongs to the gun that is now on the floor
    }

    const newPress = c.fs !== p.done.fs, altPress = c.as !== p.done.as;
    p.done.fs = c.fs; p.done.as = c.as;
    // a click that came before the gun was ready counts as long as the button stays down (as in CS): the shot leaves the moment it is ready.
    // (dropped clicks made a quick finger shoot slower than a slow one). Not with another weapon than the one it was meant for
    if (newPress) p.early = wid; else if (!c.fire || p.early !== wid) p.early = null;
    // fire guard (plantFireGuard, humans): a button held through a plant / a defuse lock (see update() and dlk below; carried in or pressed during it) fires nothing when that ends; over on a fresh press or both buttons up
    if (p.fireGuard && (newPress || (!c.fire && !c.alt))) p.fireGuard = false;
    // RMB on a Glock / FAMAS toggles burst fire (allowed in freeze time and while reloading, like CS)
    if (altPress && W.burst && ws) {
      ws.burst = !ws.burst;
      this.emit({ type: 'mode', id: p.id, w: wid, burst: ws.burst });
    }
    if (dlock) {
      p.dlk = 1;   // (a defuse lock is running: the button state when it ends decides the guard below, whether it was carried in or pressed during the lock)
      p.knifeAt = 0; p.burstLeft = 0; p.hammerAt = 0; p.primed = 0; return;   // (no swing in flight, no burst / hammer / pin carried through the defuse)
    }
    if (p.dlk) { if ((c.fire || c.alt) && BOT_TUNING.plantFireGuard && !p.brain) p.fireGuard = true; p.dlk = 0; }   // (the defuse ended / was cancelled with a fire button still down, carried in or pressed during it)
    if (p.fireGuard) p.early = null;
    if (p.fireGuard && wid !== 'c4') return;   // (guarded: no shot, swing, hammer, pin or throw until the button is released and pressed again; the C4 may still restart a plant)
    if (p.knifeAt && t >= p.knifeAt) { p.knifeAt = 0; if (wid === 'knife') this.knifeHit(p, W, true); }
    if (this.phase === 'freeze' || this.phase === 'gameover') { p.early = null; p.knifeAt = 0; p.burstLeft = 0; p.hammerAt = 0; return; }
    if (W.melee) {
      // held buttons keep swinging, like CS; RMB wins if both are down
      if (t < p.nextFire || p.knifeAt) return;
      if (c.alt || altPress) this.knife(p, W, true);
      else if (c.fire || newPress) this.knife(p, W, false);
      return;
    }

    if (wid === 'c4') { this.updatePlant(p, c.fire || newPress); return; }
    if (W.type === 'grenade') { this.updateGrenade(p, wid, newPress); return; }
    if (W.revolver) { this.updateRevolver(p, W, ws, newPress, altPress); return; }
    p.hammerAt = 0;
    if (!ws) return;
    if (p.burstLeft > 0 && !W.burst) p.burstLeft = 0;
    // rest of a 3-round burst: fires on its own, one shot every burst.gap seconds
    if (p.burstLeft > 0) {
      if (t < p.nextFire || p.reloadEnd) return;
      if (ws.mag <= 0) { p.burstLeft = 0; p.nextFire = t + W.burst.cool; return; }
      this.shoot(p, W, ws, 'burst');
      return;
    }
    const burst = !!(W.burst && ws.burst);
    // loaded shell by shell: a press breaks the reload off and fires at once (an empty gun: as soon as the first shell is in)
    if (p.reloadEnd && W.shells && newPress) p.cutReload = true;
    if (!W.shells) p.cutReload = false;
    if (p.cutReload && ws.mag > 0) p.reloadEnd = 0;
    const want = p.cutReload || newPress || (W.auto && !burst ? c.fire : p.early === wid);
    if (!want || t < p.nextFire || p.reloadEnd) return;
    p.cutReload = false; p.early = null;
    if (ws.mag <= 0) { this.dryFire(p, ws); return; }
    if (burst) p.burstLeft = W.burst.n;
    this.shoot(p, W, ws, burst ? 'burst' : null);
  }

  dryFire(p, ws) {
    p.nextFire = this.time + 0.25;
    if (ws.reserve > 0) this.startReload(p);
  }

  // R8: LMB (tap or hold) pulls the hammer back, the accurate shot leaves after W.revolver.hammer;
  // RMB (hold) fans the hammer: fast, inaccurate shots
  updateRevolver(p, W, ws, newPress, altPress) {
    const c = p.ctl, t = this.time, R = W.revolver;
    if (p.hammerAt) {
      if (t < p.hammerAt) return;
      p.hammerAt = 0;
      if (ws.mag > 0 && !p.reloadEnd) this.shoot(p, W, ws, null);
      return;
    }
    if (t < p.nextFire || p.reloadEnd) return;
    const fan = c.alt || altPress, prime = c.fire || newPress;
    if (!fan && !prime) return;
    if (ws.mag <= 0) { this.dryFire(p, ws); return; }
    if (fan) { this.shoot(p, W, ws, 'fan'); return; }
    p.hammerAt = t + R.hammer; p.nextFire = p.hammerAt;
    this.emit({ type: 'hammer', id: p.id });
  }

  // Hold LMB (long throw), RMB (short lob) or both (medium) to pull the pin; release to throw.
  updateGrenade(p, wid, newPress) {
    const c = p.ctl, t = this.time, held = c.fire || c.alt;
    if (!p.primed) {
      if (!(held || newPress) || t < p.nextFire) return;
      p.primed = t; p.primeMode = 0;
      this.emit({ type: 'pin', id: p.id });
    }
    if (held) { p.primeMode |= (c.fire ? 1 : 0) | (c.alt ? 2 : 0); return; }
    const mode = p.primeMode || 1;
    this.throwNade(p, wid, mode === 1 ? 1 : mode === 2 ? 0.3 : 0.62);
  }

  throwNade(p, wid, strength) {
    const W = WEAPONS[wid], t = this.time;
    p.nades[wid]--;
    if (p.nades[wid] <= 0) delete p.nades[wid];
    // (keep no more purchase records than he still holds: a thrown one is not refunded with a picked-up one)
    for (let i = (p.bought?.length || 0) - 1, n = (p.bought || []).filter(b => b.item === wid).length - (p.nades[wid] || 0); i >= 0 && n > 0; i--) if (p.bought[i].item === wid) { p.bought.splice(i, 1); n--; }
    p.primed = 0;
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const f = dirFromAngles(p.yaw, p.pitch);
    const h = raycast(eye[0], eye[1], eye[2], f[0], f[1], f[2], 0.6);
    const off = h ? Math.max(0, h.t - 0.15) : 0.45;
    const v = throwVelocity(p.yaw, p.pitch, strength, p.vel);
    this.nades.push({
      id: this.nextNadeId++, w: wid, kind: W.nade, owner: p.id, team: p.team,
      x: eye[0] + f[0] * off, y: eye[1] + f[1] * off - 0.05, z: eye[2] + f[2] * off,
      vx: v[0], vy: v[1], vz: v[2], born: t, at: t + W.fuse, rest: false,
    });
    p.nextFire = t + 0.45;
    p.rs.nades++;
    this.emit({ type: 'throw', id: p.id, w: wid, ...(strength < 0.5 && { low: 1 }) });
    if (!(p.nades[wid] > 0)) {
      const next = this.pickNade(p);
      if (next) p.nadeSel = next;
      else { p.slot = p.inv[1] ? 1 : p.inv[2] ? 2 : 3; p.ctl.slot = p.slot; p.nadeSel = null; }
    }
  }

  updateNades(dt) {
    const t = this.time;
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const g = this.nades[i];
      const hit = stepNade(g, dt);
      if (hit && hit.spd > 1.2) this.emit({ type: 'bounce', w: g.w, x: r2(g.x), y: r2(g.y), z: r2(g.z) });
      let det;
      if (g.kind === 'smoke') det = (g.rest && t - g.born > WEAPONS[g.w].fuse) || t - g.born > 6;
      else if (g.kind === 'fire') det = (hit && hit.ny > 0.7) || t >= g.at;
      else det = t >= g.at;
      if (g.y < -30) { this.nades.splice(i, 1); continue; }
      if (det) { this.nades.splice(i, 1); this.detonate(g); }
    }
    this.smokes = this.smokes.filter(s => t < s.until);
    for (const s of this.smokes) if (s.holes) {
      s.holes = s.holes.filter(h => t - h[4] < SMOKE_HOLE.time);
      for (const h of s.holes) h[3] = smokeHoleRadius(t - h[4]);
      if (!s.holes.length) s.holes = null;
    }
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if (t >= f.until) { this.fires.splice(i, 1); this.emit({ type: 'fire_out', fid: f.id }); continue; }
      if (t < f.nextTick) continue;
      f.nextTick = t + 0.2;
      const W = WEAPONS[f.w], owner = this.players.get(f.owner) || null;
      for (const q of this.players.values()) {
        if (!q.alive || Math.abs(q.pos.y - f.y) > 1.2) continue;
        if (!f.set.has(Math.floor(q.pos.z) * SIZE + Math.floor(q.pos.x))) continue;
        if (owner && q !== owner && q.team === owner.team && !this.cfg.friendlyFire && !this.cfg.nadeFriendlyFire) continue;
        this.damage(q, owner, W.damage * 0.2, 'chest', W, null, 'fire');
        if (q.alive && q.team === 'T' && owner?.brain && owner.team === 'CT' && this.phase === 'live' && !this.bomb) {
          teamBrain(this, 'CT').noteLongBurn(f, q);
        }
      }
    }
  }

  // fire cell under a position (bots use this to step out of flames)
  fireAt(x, y, z) {
    const k = Math.floor(z) * SIZE + Math.floor(x);
    for (const f of this.fires) if (Math.abs(y - f.y) < 1.2 && f.set.has(k)) return f;
    return null;
  }

  detonate(g) {
    const t = this.time, W = WEAPONS[g.w], owner = this.players.get(g.owner) || null;
    const ev = { type: 'det', w: g.w, k: g.kind, x: r2(g.x), y: r2(g.y), z: r2(g.z) };
    let effectY = g.y;
    if (g.kind === 'he') {
      this.emit(ev);
      for (const s of this.smokes) {   // it blows a hole into a cloud (physics.js SMOKE_HOLE)
        const d = smokeDepthAt({ ...s, holes: null }, g.x, g.y, g.z), o = [g.x, g.y + 0.15, g.z];
        if (d > 0 || (d > -SMOKE_HOLE.reach && [1.2, 3].some(h => !raycastSeg(o, [s.x, s.y + h, s.z])))) (s.holes ||= []).push([g.x, g.y, g.z, smokeHoleRadius(0), t]);
      }
      for (const q of this.players.values()) {
        if (!q.alive) continue;
        if (owner && q !== owner && q.team === owner.team && !this.cfg.friendlyFire && !this.cfg.nadeFriendlyFire) continue;
        // (distance to the nearest point between the feet and the eyes: one at the feet does the full damage)
        const cy = q.pos.y + BODY, ny = Math.max(q.pos.y, Math.min(q.pos.y + eyeHeight(q.crouch), g.y)), d = Math.hypot(q.pos.x - g.x, ny - g.y, q.pos.z - g.z);
        if (d > W.radius) continue;
        const o = [g.x, g.y + 0.15, g.z];
        if (![q.pos.y + 0.3, cy, q.pos.y + 1.6 * BODY].some(y => !raycastSeg(o, [q.pos.x, y, q.pos.z]))) continue;
        const dmg = heDamage(d) * (owner && q !== owner && !this.foe(owner, q) ? HE_TEAM_DAMAGE : 1);
        if (dmg < 1) continue;
        const l = Math.hypot(q.pos.x - g.x, cy - g.y, q.pos.z - g.z), dir = l > 0.01 ? [(q.pos.x - g.x) / l, (cy - g.y) / l, (q.pos.z - g.z) / l] : null;
        this.damage(q, owner, dmg, 'chest', W, dir, 'he');
      }
      this.blowDrops(g);
      BREAKS.forEach((b, i) => {   // (it breaks what it reaches: nothing but the thing itself may stand between)
        const near = [Math.max(b.x0, Math.min(b.x1, g.x)), Math.max(b.y0, Math.min(b.y1, g.y)), Math.max(b.z0, Math.min(b.z1, g.z))], mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
        const v = [mid[0] - g.x, mid[1] - g.y, mid[2] - g.z], l = Math.hypot(...v) || 1, wall = raycastSeg([g.x, g.y + 0.15, g.z], mid);
        if (!wall || wall.part === i + 1) this.chip(i + 1, heDamage(Math.hypot(near[0] - g.x, near[1] - g.y, near[2] - g.z)) * 2, v.map(x => x / l));
      });
      for (const q of this.players.values()) if (q.brain && q.alive) q.brain.hearAt(g, 30 * LEGACY_GROW);
    } else if (g.kind === 'flash') {
      this.emit(ev);
      for (const q of this.players.values()) {
        if (!q.alive) continue;
        const eye = [q.pos.x, q.pos.y + eyeHeight(q.crouch), q.pos.z];
        const dx = g.x - eye[0], dy = g.y - eye[1], dz = g.z - eye[2], d = Math.hypot(dx, dy, dz);
        if (d > 45) continue;
        if (d > 0.3 && raycast(eye[0], eye[1], eye[2], dx / d, dy / d, dz / d, d - 0.1)) continue;
        const f = dirFromAngles(q.yaw, q.pitch);
        const dot = d > 0.3 ? (f[0] * dx + f[1] * dy + f[2] * dz) / d : 1;
        const af = dot > 0.55 ? 1 : dot > -0.3 ? 0.45 : 0.12;
        const df = Math.max(0.25, Math.min(1, 1 - (d - 4) / 40));
        const dur = 4.8 * af * df;
        if (dur < 0.3) continue;
        q.flashUntil = Math.max(q.flashUntil, t + dur);
        this.emit({ type: 'flashed', v: q.id, dur: r2(dur), by: g.owner });
        if (!this.lab()) botFlashHook(this, q, this.players.get(g.owner), dur);
      }
    } else if (g.kind === 'smoke') {
      this.emit(ev);
      const sy = nadeFloor(g.x, g.y, g.z);
      effectY = sy;
      const s = { id: g.id, x: g.x, y: sy, z: g.z, dr: smokeDropAt(g.x, sy, g.z), born: t, until: t + NADE.smokeTime };
      this.smokes.push(s);
      for (const f of this.fires) {
        if (Math.hypot(f.x - s.x, f.z - s.z) < NADE.smokeRadius + NADE.fireRadius * 0.6 && Math.abs(f.y - s.y) < 3) f.until = t;   // (not from a roof)
      }
    } else if (g.kind === 'fire') {
      const gy = nadeFloor(g.x, g.y, g.z);
      const smoked = this.smokes.some(s => Math.hypot(s.x - g.x, s.z - g.z) < NADE.smokeRadius && Math.abs(s.y - gy) < 3);
      if (g.y - gy > 1.5 || smoked) { this.emit({ ...ev, k: 'fizzle' }); return; }
      const cells = this.fireCells(g.x, gy, g.z), fy = this.fireFloor(g.x, gy, g.z);
      if (!cells.length) { this.emit({ ...ev, k: 'fizzle' }); return; }
      effectY = fy;
      const f = { id: g.id, w: g.w, owner: g.owner, x: g.x, y: fy, z: g.z, until: t + NADE.fireTime, nextTick: t, cells, set: new Set(cells.map(c => c[1] * SIZE + c[0])) };
      this.fires.push(f);
      this.emit({ ...ev, y: r2(fy), fid: f.id, cells });
    }
    if (g.team === 'T' && this.phase === 'live' && !this.bomb && BOT_TUNING.supportRotate) teamBrain(this, 'CT').noteSiteUtility(g, effectY);
  }

  // where a molotov that breaks at (x, y, z) burns: on the street beside a barrel, a car or sandbags, not on top of them
  fireFloor(x, y, z) {
    if (!nearProp(x, z)) return y;
    const levels = floorLevels(x, z), top = levels.findLast(l => l.y < y + 0.05);
    return isProp(top?.material) ? levels.findLast(l => l.material < 40 && l.y < top.y)?.y ?? y : y;
  }

  // flood fill floor cells around a molotov: flames stay on one level and don't pass walls (fire on the CT passage's deck spreads over deck
  // cells and the ground cells within the step of it, never into the passage under it; fire in the passage never reaches the deck)
  fireCells(x, y, z) {
    const R = NADE.fireRadius, out = [], seen = new Set(), top = y;
    y = this.fireFloor(x, y, z);
    // the floor the flames of a cell stand on, null where the cell can't burn
    const floorOf = (ix, iz) => {
      if (ix < 1 || iz < 1 || ix >= SIZE - 1 || iz >= SIZE - 1 || propCells.has(iz * SIZE + ix)) return null;
      const px = ix + 0.5, pz = iz + 0.5, floor = groundAt(px, pz, 0.05, y + 0.05);
      return Math.abs(floor - y) > 0.6 || blockedAt(px, pz, floor, 0.02, 0.05, 0.32) ? null : floor;
    };
    // flames get from one point to another under a hanging door (the lower ray) or over a stair step (the higher one)
    const open = (px, pz, dx, dz, d, heights) => d < 1e-6 || heights.some(h => { const wall = raycast(px, h, pz, dx / d, 0, dz / d, d); return !wall || Math.abs(wall.ny) >= 0.6; });
    // The fire starts in the cell of the break. Close to a wall, a ledge or a prop the middle of that cell can lie inside the wall, behind it
    // or on another level: then it starts in the cells around that can burn and that the break can see, nearest first (in a gap behind sandbags
    // it can see none: it splashes over them)
    const from = (ix, iz, rays = FIRE_RAYS) => {
      const dx = ix + 0.5 - x, dz = iz + 0.5 - z, d = Math.hypot(dx, dz), floor = d < 2.6 ? floorOf(ix, iz) : null;
      return floor !== null && open(x, z, dx, dz, d, rays.map(h => Math.max(top + h, floor + FIRE_RAYS[0]))) ? [d, ix, iz] : null;
    };
    const cx = Math.floor(x), cz = Math.floor(z), own = y === top && from(cx, cz), near = own ? [own] : [];
    for (const rays of [FIRE_RAYS, [1]]) if (!near.length) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const c = from(cx + i, cz + k, rays); if (c) near.push(c); }
    const q = near.sort((a, b) => a[0] - b[0]).map(([, ix, iz]) => [ix, iz]);
    for (const [ix, iz] of q) seen.add(iz * SIZE + ix);
    while (q.length) {
      const [ix, iz] = q.shift(), floor = floorOf(ix, iz);
      if (floor === null) continue;
      out.push([ix, iz]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz, k = nz * SIZE + nx;
        if (seen.has(k) || Math.hypot(nx + 0.5 - x, nz + 0.5 - z) > R || !open(ix + 0.5, iz + 0.5, dx, dz, 1, FIRE_RAYS.map(h => floor + h))) continue;
        seen.add(k); q.push([nx, nz]);
      }
    }
    return out;
  }

  // mode: null (normal), 'burst' (a shot of a 3-round burst) or 'fan' (R8 secondary)
  shoot(p, W, ws, mode = null) {
    const t = this.time;
    const scoped = !!((W.scope || W.sight) && p.ctl.scoped);
    // the gun was ready between two ticks: its next shot counts from there, or every gap would be rounded up to whole ticks (MP9 0.083 s, not 0.07)
    const at = t - p.nextFire < this.tickLen ? Math.min(t, p.nextFire) : t;
    p.nextFire = at + (mode === 'fan' ? W.revolver.fanRof : scoped && W.scopedRof ? W.scopedRof : W.rof);
    if (mode === 'burst') {
      p.burstLeft = Math.max(0, p.burstLeft - 1);
      p.nextFire = at + (p.burstLeft > 0 ? W.burst.gap : W.burst.cool);
    }
    ws.mag--;
    const spd = Math.hypot(p.vel.x, p.vel.z);
    const spread = computeSpread(W, { crouch: p.crouch, scoped, speed: spd, onGround: p.onGround, shotInacc: p.shotInacc, mode });
    const yaw = p.yaw - (p.punchY + p.hitY) * DEG, pitch = p.pitch + (p.punchP + p.hitP) * DEG;   // recoil + aim punch from being hit
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const base = dirFromAngles(yaw, pitch);
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const up = cross(right, base);
    const ends = [];
    const pellets = W.pellets || 1;
    const hitAcc = new Map();
    const rw = this.rewound(p);   // LAN lag compensation: the others where this shooter saw them (null = as they are now)
    for (let k = 0; k < pellets; k++) {
      let sp = spread * Math.random();
      if (W.pellets) sp = spread + W.pelletSpread * Math.sqrt(Math.random());
      const th = Math.random() * Math.PI * 2;
      const a = Math.tan(sp) * Math.cos(th), b = Math.tan(sp) * Math.sin(th);
      const d = norm([base[0] + right[0] * a + up[0] * b, base[1] + right[1] * a + up[1] * b, base[2] + right[2] * a + up[2] * b]);
      const end = this.trace(p, eye, d, 400, W, hitAcc, rw);
      ends.push(end);
    }
    if (rw && this.lagComp.debug) for (const vid of hitAcc.keys()) this.lagComp.log(this, p, this.players.get(vid), rw);
    for (const [vid, h] of hitAcc) this.damage(this.players.get(vid), p, h.parts, h.part, W, h.dir, h.wb ? 'wb' : undefined, h.sm);
    const idx = Math.floor(p.recoilIdx);
    const [rp, ry] = recoilAt(W, idx), rn = recoilNoise(W, p.recoilN);
    // burst shots kick less (FAMAS) / more controllably (Glock); fanning the R8 kicks harder
    const kick = mode === 'burst' ? W.burst.recoil : mode === 'fan' ? W.revolver.fanRecoil : scoped && W.scopedRecoil ? W.scopedRecoil : 1;
    p.punchP = (rp + rn[0]) * kick; p.punchY = (ry + rn[1]) * kick; p.recoilIdx += 1;
    const steady = scoped && W.scopedFire ? W.scopedFire : 1;
    const fireAdd = W.inacc.fire * (mode === 'burst' ? W.burst.fire : steady) * shotEase(W, idx);
    p.shotInacc = Math.max(Math.min(p.shotInacc, W.inacc.fireMax), Math.min(p.shotInacc + fireAdd, W.inacc.fireMax * steady));
    if (W.settle && p.recoilIdx >= W.settle.after) p.shotInacc = Math.min(p.shotInacc, W.settle.inacc);   // Negev laser
    p.lastShot = t; p.scopeFrom = Math.max(p.scopeFrom || 0, t + boltTime(W));
    const ev = { type: 'shot', id: p.id, w: ws.id, o: eye.map(r2), ends, rp: [r2(p.punchP), r2(p.punchY)], si: r3(p.shotInacc), left: ws.mag };
    if (mode) ev.m = mode;
    if (W.dual) ev.lh = p.dualSide = p.dualSide ? 0 : 1;   // Dual Berettas alternate hands
    this.emit(ev);
    if (this.chips) { for (const c of this.chips) this.chip(...c); this.chips = null; }   // (after the shot: its marks belong on the whole sheet)
    // bots hear gunfire (players' teams too); silenced weapons only carry a short distance
    for (const q of this.players.values()) {
      if (!q.alive || !this.foe(q, p)) continue;
      const d = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
      if (W.silenced && d > 14 * LEGACY_GROW) continue;
      if (q.brain) { q.brain.hear(p); q.brain.shotNear(p, eye, ends); }   // (shotNear: rounds passing close through a smoke, bot-side only)
      else if (d < 65) teamIntel(this, q, 'shot', p, 0.6);
    }
  }

  // One bullet (or pellet) with wall penetration. It stops at the first player it meets; an obstacle in the way is
  // shot through while the weapon's budget (wallPen: metres of crate-grade material, PEN_DENSITY per material) covers
  // the distance travelled inside it, for at most PEN_MAX_SURFACES surfaces, each cutting the damage (penDamageMul).
  // Returns the end point for the shot event, [x, y, z, nx, ny, nz, kind (0 wall / 1 player / 2 nothing), holes?]
  // where holes lists the entry and exit points ([x, y, z, nx, ny, nz]) of every surface the bullet went through.
  // rw (lag compensation): id -> rewound { pos, crouch, yaw, run }, null = not hittable then (dead / another life), missing = as now
  trace(p, eye, d, maxT, W, acc, rw = null) {
    let chipped = 0;   // (a sheet has two sides and overlaps the next one: one bullet counts once)
    const budget = this.cfg.penetration === false ? 0 : wallPen(W), holes = [];
    let o = eye, left = maxT, travelled = 0, mul = 1, used = 0;
    for (let s = 0; ; s++) {
      const wall = raycast(o[0], o[1], o[2], d[0], d[1], d[2], left);
      let bestT = wall ? wall.t : left, best = null;
      for (const q of this.players.values()) {
        if (q === p || !q.alive) continue;
        if (q.team === p.team && !this.cfg.friendlyFire) continue;
        const r = rw ? rw.get(q.id) : undefined;
        if (r === null) continue;
        const h = hitPlayer(r || q, o, d, bestT);
        if (h) { bestT = h.t; best = { q, part: h.part }; }
      }
      const end = [o[0] + d[0] * bestT, o[1] + d[1] * bestT, o[2] + d[2] * bestT].map(r2);
      if (best) {
        const dmg = damageAt(W, travelled + bestT) * mul *
          (s > 0 && p.bot ? BOT_WALLBANG_DAMAGE : 1);
        const prev = acc.get(best.q.id);
        const sm = this.smokeBlocks(eye, [end[0], end[1], end[2]]);   // (the bullet crossed a smoke cloud on its way to the victim)
        // (a shotgun's pellets each count for the part they hit: the sum is kept in terms of the part that is reported)
        if (prev) { prev.parts[best.part] = (prev.parts[best.part] || 0) + dmg; if (best.part === 'head') prev.part = 'head'; if (s) prev.wb = true; if (sm) prev.sm = true; }
        else acc.set(best.q.id, { parts: { [best.part]: dmg }, part: best.part, dir: d, wb: s > 0, sm });
        end.push(0, 0, 0, 1);
      } else if (!wall) end.push(0, 0, 0, 2);
      else end.push(wall.nx, wall.ny, wall.nz, 0);
      if (holes.length) end.push(holes);
      if (!best && wall?.part && wall.part !== chipped) { chipped = wall.part; (this.chips ||= []).push([wall.part, damageAt(W, travelled + bestT) * mul, d]); }
      if (best || !wall || s >= PEN_MAX_SURFACES || used >= budget) return end;
      const ex = penetrate(wall, d, budget - used);
      if (!ex) return end;
      used += ex.cost; mul *= penDamageMul(used, budget);
      holes.push([wall.x, wall.y, wall.z, wall.nx, wall.ny, wall.nz].map(r2), [ex.x, ex.y, ex.z, ex.nx, ex.ny, ex.nz].map(r2));
      const step = wall.t + ex.len + 0.02;   // carry on just past the exit hole
      travelled += step; left -= step;
      if (left <= 0) return end;
      o = [ex.x + d[0] * 0.02, ex.y + d[1] * 0.02, ex.z + d[2] * 0.02];
    }
  }

  // LAN lag compensation: a human's bullets and knife are judged against the other players where its client drew them
  // (LagComp below, set by server.js). Bots act on server time and offline play has no lagComp: null = as they are now.
  rewound(p) { return this.lagComp && !p.bot ? this.lagComp.view(this, p) : null; }

  // primary slashes land at once; the heavy stab lands after its wind-up (knifeAt)
  knife(p, W, heavy) {
    const t = this.time;
    p.nextFire = t + (heavy ? W.heavy.rof : W.rof);
    const combo = !heavy && t - p.lastSlash < 0.85;
    if (!heavy) p.lastSlash = t;
    this.emit({ type: 'knife', id: p.id, heavy, combo });
    if (heavy) p.knifeAt = t + W.heavy.windup;
    else this.knifeHit(p, W, false, combo);
  }

  knifeHit(p, W, heavy, combo = false) {
    const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z];
    const f = dirFromAngles(p.yaw, p.pitch);
    const range = heavy ? W.heavy.range : W.range;
    let best = null, bd = range, bestYaw = 0;
    const rw = this.rewound(p);   // LAN lag compensation (see shoot)
    for (const q of this.players.values()) {
      if (q === p || !q.alive || q.team === p.team) continue;
      const r = rw ? rw.get(q.id) : undefined;
      if (r === null) continue;
      const qp = r ? r.pos : q.pos;
      const c = [qp.x - eye[0], qp.y + 1.1 * BODY - eye[1], qp.z - eye[2]];
      const dist = Math.hypot(c[0], c[2]);
      if (dist > bd || Math.abs(c[1]) > 1.4 * BODY) continue;
      const dot = (c[0] * f[0] + c[2] * f[2]) / (dist * Math.hypot(f[0], f[2]) + 1e-6);
      if (dot < (heavy ? 0.85 : 0.75)) continue;
      if (!this.los(eye, [qp.x, qp.y + 1.1 * BODY, qp.z])) continue;
      best = q; bd = dist; bestYaw = r ? r.yaw : q.yaw;
    }
    if (best) {
      if (rw && this.lagComp.debug) this.lagComp.log(this, p, best, rw);
      const qf = dirFromAngles(bestYaw, 0);
      const back = (qf[0] * f[0] + qf[2] * f[2]) > 0.5;
      const dmg = heavy ? (back ? W.heavy.backstab : W.heavy.damage) : back ? W.backstab : combo ? W.comboDamage : W.damage;
      this.damage(best, p, dmg, 'chest', W, f, 'knife');
      this.emit({ type: 'knife_hit', id: p.id, heavy, back, flesh: true });
      return;
    }
    const wall = raycast(eye[0], eye[1], eye[2], f[0], f[1], f[2], range);
    if (wall) this.emit({ type: 'knife_hit', id: p.id, heavy, flesh: false, x: r2(wall.x), y: r2(wall.y), z: r2(wall.z), n: [wall.nx, wall.ny, wall.nz] });
    if (wall?.part) this.chip(wall.part, heavy ? W.heavy.damage : W.damage, f);
  }

  // kind: undefined = bullet, 'wb' (bullet through a wall), 'knife', 'he', 'fire'. Bullets, knives and HE blasts tag
  // (slow) and aim-punch the victim, armour halves the punch; fire ticks only burn.
  damage(v, a, dmg, part, W, dir, kind, sm = false) {
    if (!v || !v.alive || this.immune(v)) return;
    // (bullets: raw damage per hit part, a shotgun's pellets can land on several; armour covers each part on its own)
    const parts = typeof dmg === 'object' ? dmg : { [part]: dmg };
    let d = 0, soak = 0, armored = false;
    for (const k in parts) {
      const x = parts[k] * partMul(k, W);
      if (v.armor > 0 && k !== 'legs' && (k !== 'head' || v.helmet)) { armored = true; d += x * W.pen; soak += x * (1 - W.pen) * 0.5; }
      else d += x;
    }
    if (armored) v.armor = Math.max(0, Math.round(v.armor - soak));
    d = Math.max(1, Math.round(d));
    const lost = Math.min(d, v.hp);
    v.hp -= d;
    v.lastAttacker = a ? a.id : 0;
    if (a && this.foe(a, v)) { a.dmgRound += lost; a.dmgTotal += lost; }
    const ev = { type: 'hit', a: a ? a.id : 0, v: v.id, d, ad: lost, part, hp: Math.max(0, v.hp), dir: dir ? dir.map(r2) : null };
    if (kind) ev.k = kind;
    if (kind !== 'fire') {
      const F = v.bot ? HIT_PUNCH_BOT : HIT_PUNCH;
      const kp = Math.min(F.one, F.base + d * F.per) * (armored ? F.armor : 1), ky = (Math.random() * 2 - 1) * F.side * kp;
      v.hitP = Math.min(F.sum, v.hitP + kp); v.hitY += ky;
      v.tagUntil = this.time + TAG.time; v.vel.x *= TAG.cut; v.vel.z *= TAG.cut;
      ev.ap = [r2(kp), r2(ky)]; ev.tg = 1;
    }
    this.emit(ev);
    if (v.lab && labHit(this, v, a, d, part, a ? dist3(a.pos, v.pos) : 0)) return;   // (a dummy never falls)
    if (v.brain && a) v.brain.damaged(a, dir, kind);   // (dir / kind: the bullet's direction and type, a real sensor for the bot)
    else if (a && a.team !== v.team && !this.lab()) teamIntel(this, v, 'hit', a, 1, kind);
    if (v.hp <= 0) this.kill(v, a, W ? (W === WEAPONS.knife ? 'knife' : wid(W)) : 'world', part === 'head', kind === 'wb', sm, kind !== 'he' && kind !== 'fire');
  }

  // weapon: a WEAPONS id, 'knife', 'c4', 'fall' (fall damage), 'world' (out of the map), 'suicide'; wb = through a wall, own = by the killer's own shot or stab
  kill(v, a, weapon, hs, wb = false, sm = false, own = false) {
    v.alive = false; v.hp = 0; v.deaths++;
    v.planting = 0; v.defusing = 0; v.reloadEnd = 0;
    v.deathPos = { ...v.pos }; this.lost[v.team]++;
    if (a && a !== v) {
      if (this.foe(a, v)) { if (hs) a.rs.hs++; if (weapon === 'knife') a.rs.knife++; if (sm) a.rs.smoke++; if (wb) a.rs.wall++; a.kills++; a.killsRound++; if (v.team === 'T' && a.team === 'CT') this.tDown++; if (hs) a.hsKills++; if (!this.dm()) { const KW = WEAPONS[weapon]; this.award(a, KW?.reward ?? 300, 'Award for neutralizing an enemy with the ' + (KW?.name || weapon)); } if (this.dm()) this.score[a.team]++; }
      else { a.kills--; this.award(a, -300, 'Penalty for killing a teammate'); }
    }
    if (this.lab()) v.kept = !v.lab;
    if (this.free()) v.respawnAt = this.time + this.cfg.dmRespawn;
    if (this.bomb && this.bomb.defuser === v.id) { this.bomb.defuser = 0; }
    this.dropOnDeath(v);
    const ev = { type: 'kill', k: a ? a.id : 0, v: v.id, w: weapon, hs: !!hs };
    if (wb) ev.wb = true;
    if (sm) ev.sm = true;   // killed through a smoke
    if (own && a && a !== v) {   // the killer was in the air (a real jump or drop, not a step down) / blind from a flash (however little of it is left)
      if (!a.onGround && a.pos.y - groundAt(a.pos.x, a.pos.z, PHYS.radius, a.pos.y) > 0.2) ev.air = true;
      if (a.flashUntil > this.time) ev.bl = true;
      if (WEAPONS[weapon]?.scope && !a.ctl.scoped) ev.ns = true;   // a sniper rifle fired without its scope
    }
    this.emit(ev);
    if (!this.lab()) botKillHook(this, v, a, weapon, hs);
    this.checkRoundEnd();
  }

  dropOnDeath(p) {
    if (this.lab()) return;
    if (p.inv[1]) this.dropItem(p, 1, 0);
    else if (p.inv[2] && p.inv[2].id !== defaultPistol(p.team)) this.dropItem(p, 2, 0);
    if (p.c4) this.dropItem(p, 5, 0);
    if (p.defuser) this.dropKit(p);
    this.dropNade(p);
  }

  // a dead CT's defuse kit stays on the floor (kind 'kit'), a step to his side so that it does not lie inside the gun
  dropKit(p) {
    if (this.dm() || !p.defuser) return;
    p.defuser = false;
    this.dropBeside(p, 'kit', 'defuser', -Math.PI / 2);
  }
  // and one grenade, to the other side: the first he carries, in the order of the 4 key (kind 'nade')
  dropNade(p) {
    const w = this.pickNade(p);
    if (this.dm() || !w) return;
    if (--p.nades[w] <= 0) delete p.nades[w];
    p.nadeSel = this.pickNade(p);
    this.dropBeside(p, 'nade', w, Math.PI / 2);
  }
  dropBeside(p, kind, w, turn) {
    const r = dirFromAngles(p.yaw + turn, 0), off = raycast(p.pos.x, p.pos.y + 0.3, p.pos.z, r[0], 0, r[2], 0.8) ? 0 : 0.45;
    const x = p.pos.x + r[0] * off, z = p.pos.z + r[2] * off;
    const d = { id: this.nextDropId++, kind, w, x, y: standHeight(x, z, p.pos.y), z, noPick: p.id, noPickUntil: this.time + 1.0 };
    this.tossDrop(d, p);
    this.drops.push(d);
    this.capDrops();
  }
  // the oldest things go first, never the C4
  capDrops() { while (this.drops.length > MAX_DROPS) this.drops.splice(this.drops.findIndex(d => d.kind !== 'c4'), 1); }

  // The first floor below a straight flight from (x, z), as far out as somebody could walk to it: up a flight of stairs step by step, not on the floor under
  // them, nor on a ledge or inside a prop, and never where there is no floor. base: the floor the flight starts over; top: its height;
  // f: direction. y stays undefined when there is no such spot.
  landing(x, z, base, top, f, far) {
    const h = raycast(x, top, z, f[0], 0, f[2], far + 0.5);
    const low = raycast(x, base + 0.3, z, f[0], 0, f[2], far + 0.5), stop = isProp(low?.material) ? Math.min(low.t, h?.t ?? Infinity) : h?.t;   // (the props are lower than the throw: it falls short of them, not into them)
    const dist = stop !== undefined ? Math.max(0, stop - 0.5) : far;
    let k = 0, up = base, y;
    for (let i = 1, n = Math.ceil(dist / 0.1); i <= n; i++) {
      const s = dist * i / n, sx = x + f[0] * s, sz = z + f[2] * s, g = meshGround(sx, sz, 0.001, top);
      if (!Number.isFinite(g) || g > up + STEP_HEIGHT) continue;
      up = Math.max(base, g);
      if (!blockedAt(sx, sz, g, PHYS.stepH, 0.05, 0.3)) { k = s; y = g; }
    }
    return { x: x + f[0] * k, z: z + f[2] * k, y };
  }

  // an HE going off throws what lies on the floor away from it (never the C4: it must not end up somewhere awkward)
  blowDrops(g) {
    const t = this.time, o = [g.x, g.y + 0.15, g.z];
    for (const d of this.drops) {
      if (d.kind === 'c4') continue;
      let { x, y, z } = d;
      if (t < d.land) {   // still in the air: from where it is now
        const T = d.land - d.t0, k = Math.max(0, (t - d.t0) / T);
        x = d.fx + (d.x - d.fx) * k; z = d.fz + (d.z - d.fz) * k; y = d.fy + (d.y - d.fy) * k + PHYS.gravity * T * T / 2 * k * (1 - k);
      }
      const dist = Math.hypot(x - g.x, y - g.y, z - g.z);
      if (dist >= BLAST.radius || raycastSeg(o, [x, y + 0.2, z])) continue;
      const s = 1 - dist / BLAST.radius, h = Math.hypot(x - g.x, z - g.z), a = dropYaw(d.id);
      const f = h > 0.05 ? [(x - g.x) / h, 0, (z - g.z) / h] : [Math.sin(a), 0, Math.cos(a)];
      const to = this.landing(x, z, d.y, Math.max(y, d.y) + 1, f, 0.4 + BLAST.push * s);
      d.fx = x; d.fy = y + 0.05; d.fz = z; d.t0 = t; d.land = t + 0.3 + 0.45 * s;   // (higher and longer the closer)
      if (to.y !== undefined) { d.x = to.x; d.y = to.y; d.z = to.z; }   // (else it only hops where it was going to lie)
    }
  }

  dropItem(p, slot, throwDist) {
    if (this.dm()) return;   // (Deathmatch: nothing is ever dropped)
    let x = p.pos.x, z = p.pos.z, y;
    if (throwDist > 0) {
      const f = dirFromAngles(p.yaw, 0);
      const eyeY = p.pos.y + eyeHeight(p.crouch);
      ({ x, z, y } = this.landing(x, z, p.pos.y, eyeY - 0.3, f, throwDist));
    }
    y ??= standHeight(x, z, p.pos.y);   // (a drop on the CT passage's deck lies on the deck, one in the passage under it on the passage floor)
    let d;
    if (slot === 5) {
      if (!p.c4) return;
      p.c4 = false; p.planting = 0; d = { id: this.nextDropId++, kind: 'c4', w: 'c4', x, y, z };   // a plant in progress ends with the C4 on the floor
    } else {
      const ws = p.inv[slot];
      if (!ws) return;
      p.inv[slot] = null; d = { id: this.nextDropId++, kind: 'gun', w: ws.id, ws, x, y, z, sk: p.sk[ws.id] };   // (it keeps his finish on the floor; whoever takes it sees his own)
    }
    d.noPick = p.id; d.noPickUntil = this.time + 1.0;
    if (throwDist > 0 && slot === 1 && !p.bot) { d.own = true; p.lastThrow = d.id; this.humanGuns.add(d.ws); }   // (a primary a human threw down himself, see ownGun)
    if (throwDist > 0) d.noPickAway = true;   // a gun we threw / swapped out by buying is not walked back up until we have stepped out of reach (E still takes it)
    if (p.passTo) { if (slot === 5) { d.forId = p.passTo; d.forUntil = this.time + 6; } p.passTo = 0; }   // (batch B awpGiveC4: the bot that drops the C4 for a named mate reserves it for him, giftReserve)
    this.tossDrop(d, p);
    this.drops.push(d);
    if (p.slot === slot) { p.slot = p.inv[1] ? 1 : p.inv[2] ? 2 : 3; p.nextFire = Math.max(p.nextFire, this.time + 0.5); p.pickupRackUntil = 0; p.reloadEnd = 0; p.cutReload = false; p.burstLeft = 0; p.hammerAt = 0; }
    this.capDrops();
  }

  // where a drop leaves the hands and when it lands (only the picture and the pickup delay: it lies at x, y, z from the start)
  tossDrop(d, p) {
    const f = dirFromAngles(p.yaw, 0);
    d.fx = p.pos.x + f[0] * 0.3; d.fz = p.pos.z + f[2] * 0.3; d.fy = p.pos.y + eyeHeight(p.crouch) - 0.6;
    d.t0 = this.time; d.land = this.time + dropFlightTime(d.fy - d.y);
  }

  // a human's own gun on the floor: he threw another one after it (a gift for a mate), so this is the one he comes back for
  ownGun(d, p) { return !!d.own && d.noPick === p.id && !!p.lastThrow && d.id !== p.lastThrow; }

  updatePickups(p) {
    if (p.ctl.us !== p.done.us) {   // (E a moment early, or on a gun still in the air, is not lost)
      p.useUntil = this.time + 0.5;
      if (!p.bot) for (const d of this.drops) if (d.land > this.time && Math.hypot(d.x - p.pos.x, d.z - p.pos.z) < USE_REACH) p.useUntil = Math.max(p.useUntil, d.land + 0.1);
    }
    p.done.us = p.ctl.us;
    const usePress = this.time < (p.useUntil || 0), reach = usePress && !p.bot ? USE_REACH : PICKUP_RADIUS;
    // everything within reach, nearest first
    let near = null;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i], dd = Math.hypot(d.x - p.pos.x, d.z - p.pos.z);
      if (d.noPickAway && d.noPick === p.id && (dd > 3.5 || this.ownGun(d, p) || (dd > AUTO_PICKUP_RADIUS + 0.3 && this.time > d.noPickUntil + 0.5))) d.noPickAway = false;   // (3.5 m: past where a thrown gun lands)
      if (dd <= reach && Math.abs(d.y - p.pos.y) <= 1.5) (near || (near = [])).push(i);
    }
    if (!near) return;
    if (near.length > 1) near.sort((a, b) => Math.hypot(this.drops[a].x - p.pos.x, this.drops[a].z - p.pos.z) - Math.hypot(this.drops[b].x - p.pos.x, this.drops[b].z - p.pos.z));
    // E (humans): the one the crosshair is on, else the gun closest to it, else the nearest gun; walking over still takes what fits, as without E
    let aimed = null;
    if (usePress && !p.bot) {
      const L = near.map(i => this.drops[i]).filter(d => !(d.forId && d.forId !== p.id && this.time < d.forUntil) &&   // (only what he can take: the rest is not in the way)
        (d.kind === 'kit' ? p.team === 'CT' && !p.defuser : d.kind === 'c4' ? p.team === 'T' : d.kind !== 'nade' || this.canCarry(p, d.w)));
      const eye = [p.pos.x, p.pos.y + eyeHeight(p.crouch), p.pos.z], b = this.bomb;
      const mine = L.filter(d => this.ownGun(d, p));
      aimed = aimedDrop(L, eye, p.yaw, p.pitch, () => true);
      if (aimed && aimed.id === p.lastThrow) aimed = aimedDrop(mine, eye, p.yaw, p.pitch, () => true, 0.35) || aimed;   // (they lie on top of each other)
      if (!aimed && p.slot !== 5 && !p.planting && !p.defusing && !(b && p.team === 'CT' && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 2.5)) {   // (E at the bomb is for the bomb)
        const f = dirFromAngles(p.yaw, 0);
        let guns = L.filter(d => d.kind === 'gun');
        if (mine.length) guns = guns.filter(d => d.id !== p.lastThrow);
        aimed = aimedDrop(guns, eye, p.yaw, p.pitch, () => true, 0.8) || guns.find(d => { const x = d.x - p.pos.x, z = d.z - p.pos.z, D = Math.hypot(x, z); return D <= PICKUP_RADIUS || x * f[0] + z * f[2] > 0.5 * D; }) || null;
      }
    }
    if (aimed) near.sort((a, b) => (this.drops[b] === aimed) - (this.drops[a] === aimed));
    for (const i of near) {
      const d = this.drops[i], use = d === aimed;
      if (this.time < d.land) continue;   // (still in the air; a gift laid at the feet has no land time)
      if (d.noPick === p.id && this.time < d.noPickUntil && !use) continue;
      if (use) p.useUntil = 0;
      if (d.noPickAway && d.noPick === p.id && !use) continue;
      if (!p.bot && !use && Math.hypot(d.x - p.pos.x, d.z - p.pos.z) > (this.ownGun(d, p) ? PICKUP_RADIUS : AUTO_PICKUP_RADIUS)) continue;   // (back to his own gun: as far as a bot reaches)
      // (round3_fix, giftReserve: a gun bought for a teammate stays his for 4 s - a bystander with an empty slot walking past took 2 of 7 gifts; Easy bots keep the old rule)
      if (d.forId && d.forId !== p.id && this.time < d.forUntil && BOT_TUNING.giftReserve && !(p.brain && p.brain.sk.tac < 1)) continue;
      if (d.kind === 'c4') {
        if (p.team !== 'T') continue;
        p.c4 = true;
      } else if (d.kind === 'kit') {
        if (p.team !== 'CT' || p.defuser) continue;
        p.defuser = true;
      } else if (d.kind === 'nade') {
        if (!this.canCarry(p, d.w)) continue;
        p.nades[d.w] = (p.nades[d.w] || 0) + 1;
        p.nadeSel ||= d.w;
      } else {
        const slot = WEAPONS[d.w].slot;
        const equip = use || p.slot === slot;
        if (p.inv[slot]) {
          // humans swap with E; bots swap only for the drop their brain asked for
          if (p.bot ? !(p.brain && p.brain.wantDrop === d.id) : !use) continue;
          // take it off the floor before dropping ours: dropItem may shift the (capped) list
          this.drops.splice(i, 1);
          this.dropItem(p, slot, 0);
        } else this.drops.splice(i, 1);
        p.inv[slot] = d.ws; if (slot === 1) p.lastThrow = 0;   // (he has a gun again: nothing on the floor is 'his' any more)
        if (equip) {
          this.switchTo(p, slot, true);
          p.ctl.slot = slot;
          p.ctl.scoped = false;
          if (!p.bot && (p.ctl.fire || p.ctl.alt)) p.fireGuard = true;
        }
        this.emit({ type: 'pickup', id: p.id, w: d.w, slot: equip ? slot : 0, ss: p.spawnSeq });
        return;
      }
      this.drops.splice(i, 1);
      this.emit({ type: 'pickup', id: p.id, w: d.w });
      return;
    }
  }

  // ------------------------------------------------------------- bomb
  inSite(p) {
    return siteAt(p.pos.x, p.pos.y, p.pos.z);
  }

  updatePlant(p, holding) {
    const site = this.inSite(p);
    // (after the round is decided the C4 can still be planted, in the round-end delay: the planter's award only, the round is
    // not played on and the bomb never goes off: the next round clears it)
    if (holding && (this.phase === 'live' || this.phase === 'post') && !this.bomb && site && p.onGround) {
      if (!p.planting) { p.planting = this.time; this.emit({ type: 'plant_start', id: p.id }); }
      if (BOT_TUNING.plantCrouch) p.crouch = true;   // (the whole plant is done crouched: the stance returns to the input once it ends / is cancelled)
      if (this.time - p.planting >= this.cfg.plantTime) {
        p.planting = 0; p.c4 = false;
        p.slot = p.inv[1] ? 1 : 2; p.ctl.slot = p.slot;
        const post = this.phase === 'post';
        this.bomb = { x: p.pos.x, y: p.pos.y, z: p.pos.z, site, explodeAt: post ? Infinity : this.time + this.cfg.bombTime, defuser: 0, defuseStart: 0, defuseEnd: 0, planter: p.id, post };
        this.award(p, 300, 'Award for planting the bomb' + (post ? ' after the round' : ''));
        this.emit({ type: 'planted', id: p.id, site, x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z), ...(post ? { post: 1 } : null) });
      }
    } else p.planting = 0;
  }

  updateBomb() {
    const b = this.bomb;
    if (!b || b.done) return;
    if (this.time >= b.explodeAt) {
      b.done = true;
      this.emit({ type: 'explode', x: b.x, y: b.y, z: b.z });
      // the round ends "target bombed" ($3500) before the blast damage: a last CT dying in it must not turn this
      // into an elimination win ($3250) through kill() -> checkRoundEnd()
      if (this.phase === 'live') this.endRound('T', 'bomb');
      for (const q of this.players.values()) {
        if (!q.alive) continue;
        const d = Math.hypot(q.pos.x - b.x, q.pos.y + BODY - b.y, q.pos.z - b.z);
        let dmg = 500 * Math.exp(-(d * d) / (2 * 14.5 * 14.5));
        if (q.armor > 0) dmg *= 0.6;
        if (dmg >= 1) {
          q.hp -= Math.round(dmg);
          const bx = q.pos.x - b.x, by = q.pos.y + 1 - b.y, bz = q.pos.z - b.z, bl = Math.hypot(bx, by, bz) || 1;
          this.emit({ type: 'hit', a: 0, v: q.id, d: Math.round(dmg), part: 'chest', hp: Math.max(0, q.hp), dir: [r2(bx / bl), r2(by / bl), r2(bz / bl)], k: 'c4' });
          if (q.hp <= 0) this.kill(q, null, 'c4', false);
        }
      }
      return;
    }
    // defusing
    if (this.phase !== 'live') return;
    if (b.defuser) {
      const d = this.players.get(b.defuser);
      if (!d || !d.alive || !d.ctl.use || dist3(d.pos, b) > 2.0) { b.defuser = 0; if (d) d.defusing = 0; }
      else if (this.time >= b.defuseEnd) {
        b.done = true; d.defusing = 0;
        this.award(d, 300, 'Award for defusing the bomb');
        this.emit({ type: 'defused', id: d.id });
        this.endRound('CT', 'defuse');
      }
    } else {
      let candidate = null;
      for (const q of this.players.values()) {
        if (q.alive && q.team === 'CT' && q.ctl.use && q.onGround && dist3(q.pos, b) < 1.8 &&
            (!candidate || (this.cfg.difficulty !== 'beginner' && candidate.brain && q.brain && !candidate.defuser && q.defuser))) candidate = q;
      }
      if (candidate) {
        const q = candidate;
        b.defuser = q.id; b.defuseStart = this.time;
        b.defuseEnd = this.time + (q.defuser ? this.cfg.defuseKitTime : this.cfg.defuseTime);
        q.defusing = this.time;
        teamBrain(this, 'T').hearDefuse(b);
        this.emit({ type: 'defuse_start', id: q.id, kit: q.defuser });
      }
    }
  }

  // line of sight for bots: walls and fully formed smoke clouds block it
  los(a, b) {
    if (raycastSeg(a, b)) return false;
    return !this.smokeBlocks(a, b);
  }

  // smoke volume: physics.js SMOKE (a ground-hugging blanket, the same one the client renders and spots with)
  smokeBlocks(a, b) {
    const t = this.time;
    for (const s of this.smokes) {
      if (!smokeSolid(t - s.born, s.until - t)) continue;
      if (smokeSegBlocks(a, b, s)) return true;
    }
    return false;
  }

  // the other living players as collision bodies (pushOutOfBodies)
  bodiesExcept(p) {
    const out = [];
    for (const q of this.players.values()) if (q !== p && q.alive) out.push({ x: q.pos.x, y: q.pos.y, z: q.pos.z, crouch: !!q.crouch });
    return out;
  }

  // ------------------------------------------------------------- main loop
  update(dt) {
    this.time += dt; this.tickLen = dt;
    const t = this.time;
    if (this.phase === 'warmup') {
      if (this.players.size) this.startMatch();
      return;
    }
    if (this.phase === 'freeze' && t >= this.phaseEnd) {
      this.phase = 'live'; this.liveStart = t; this.phaseEnd = t + (this.lab() ? 1e6 : this.dm() ? this.cfg.dmTime : this.cfg.roundTime);
      this.emit({ type: 'live' });
    } else if (this.phase === 'live' && this.dm() && t >= this.phaseEnd) {
      this.dmEnd();
    } else if (this.phase === 'live' && !this.bomb && t >= this.phaseEnd) {
      this.endRound('CT', 'time');
    } else if (this.phase === 'post' && t >= this.phaseEnd) {
      this.nextRoundOrHalf();
    } else if (this.phase === 'gameover' && t >= this.phaseEnd) {
      this.startMatch();
    }

    if (this.dm()) {   // a new Deathmatch phase: announce it, and everyone alive may buy again for dmBuyTime s
      const ph = this.dmPhase();
      if (this.phase === 'freeze') this.dmPh = 0;
      else if (this.phase === 'live' && ph !== this.dmPh) {
        this.dmPh = ph;
        for (const p of this.players.values()) if (p.alive) { p.spawnT = t; if (p.brain) p.brain.bought = false; }
        this.emit({ type: 'dmphase', n: ph, name: DM_PHASES[ph].name, note: DM_PHASES[ph].note });
      }
    }
    if (this.free() && (this.phase === 'live' || this.phase === 'freeze')) {   // Deathmatch respawns (a player who joined mid-match too)
      for (const p of this.players.values()) {
        if (p.alive) continue;
        if (!p.respawnAt) p.respawnAt = t + this.cfg.dmRespawn;
        else if (t >= p.respawnAt) { this.spawn(p, true, this.dm() ? this.dmSpot(p) : undefined); this.emit({ type: 'respawn', id: p.id }); }
      }
    }
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      if (p.brain) {
        let wish = p.brain.think(dt);
        const canMove = this.phase !== 'freeze' && !p.planting && !p.defusing;
        const tm = tagMul(p.tagUntil - t);   // tagged: slowed for a moment after being hit
        if (tm < 1 && wish.speed > 0) wish = { ...wish, speed: wish.speed * tm };
        // crouched: the same speed cap the client gives a human; a wish that is already slower stays
        if (p.crouch && wish.speed > 0) { const cap = moveSpeed(WEAPONS[this.curWeaponId(p)], p.ctl.scoped) * (p.onGround ? PHYS.crouchMul : PHYS.walkMul) * tm; if (wish.speed > cap) wish = { ...wish, speed: cap }; }
        const b = { x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z, onGround: p.onGround, stam: p.stam || 0, crouch: !!p.crouch, hang: p.hang, slips: p.slips, stuck: p.stuck, wall: p.wall, jam: p.jam, dodge: p.dodge, last: p.last };
        moveBody(b, canMove ? wish : { x: 0, z: 0, speed: 0, jump: false }, dt);
        pushOutOfBodies(b, this.bodiesExcept(p));   // (player collision: no walking through another model)
        p.pos.x = b.x; p.pos.y = b.y; p.pos.z = b.z; p.vel.x = b.vx; p.vel.y = b.vy; p.vel.z = b.vz; p.onGround = b.onGround; p.stam = b.stam; p.hang = b.hang; p.slips = b.slips; p.stuck = b.stuck; p.wall = b.wall; p.jam = b.jam; p.dodge = b.dodge; p.last = b.last;
      }
      if (p.pos.y < -20) { this.kill(p, null, 'world', false); continue; }
      this.updateProtect(p);
      this.updateFall(p);
      if (!p.alive) continue;
      const wasPlanting = p.planting;
      this.updateWeapon(p, dt);
      if (p.alive && !p.lab) this.updatePickups(p);
      // plantFireGuard: the plant ended (completed, or cancelled by a switch / drop / leaving the spot) with the fire button still down: that press was the plant's, it fires nothing
      if (wasPlanting && !p.planting && p.alive && BOT_TUNING.plantFireGuard && !p.brain && (p.ctl.fire || p.ctl.alt)) p.fireGuard = true;
    }
    this.updateNades(dt);
    this.updateBomb();
    if (this.untold) { this.untold.fact = this.roundFact(this.untold.winner); this.untold = null; }   // (last: the blast that ends a round may still take some of the winners)
  }

  // Fall damage (bots and humans alike, from the positions the sim holds): the height lost since the feet left the
  // ground (the apex of a jump counts) gives the landing speed, physics.js fallDamage turns it into damage. Armour
  // doesn't help and there is no tagging or aim punch, like CS.
  updateFall(p) {
    if (!p.onGround) { if (p.pos.y > p.airTop) p.airTop = p.pos.y; p.wasAir = true; return; }
    if (p.wasAir) {
      p.wasAir = false;
      const dmg = fallDamage(fallSpeed(p.airTop - p.pos.y));
      if (dmg > 0 && !this.immune(p)) {
        const lost = Math.min(dmg, p.hp);
        p.hp -= dmg;
        this.emit({ type: 'hit', a: 0, v: p.id, d: dmg, ad: lost, part: 'legs', hp: Math.max(0, p.hp), dir: null, k: 'fall' });
        if (p.hp <= 0) this.kill(p, null, 'fall', false);
      }
    }
    p.airTop = p.pos.y;
  }

  // ------------------------------------------------------------- network snapshot
  snapshot() {
    const t = this.time;
    const players = [];
    for (const p of this.players.values()) {
      const ws = p.inv[p.slot];
      players.push({
        id: p.id, name: p.name, team: p.team, bot: p.bot, alive: p.alive, hp: p.hp, armor: p.armor, helmet: p.helmet,
        dr: p.dmgRound, adr: Math.round(p.dmgTotal / Math.max(1, p.rounds)), hk: p.hsKills,
        defuser: p.defuser, money: p.money, kills: p.kills, deaths: p.deaths, ss: p.spawnSeq,
        ...(this.dm() && p.alive ? { bl: r2(Math.max(0, (p.spawnT || 0) + this.cfg.dmBuyTime - t)) } : {}),   // (Deathmatch: own buy time left after the spawn)
        ...(this.dm() ? { im: p.alive && this.immune(p) ? r2(p.prot.until - t) : 0, ie: p.prot && p.prot.ends ? 1 : 0 } : {}),   // (spawn protection: seconds left; ie = running out, the player has acted. Always sent: a delta snapshot cannot take a field away)
        x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z), vx: r2(p.vel.x), vz: r2(p.vel.z),
        yaw: r3(p.yaw), pitch: r3(p.pitch), crouch: p.crouch, slot: p.slot, w: this.curWeaponId(p), kn: p.kn, sk: p.sk[this.curWeaponId(p)] || '',
        mag: ws ? ws.mag : 0, res: ws ? ws.reserve : 0,
        // [id, mag, reserve, burst mode 0/1]
        i1: p.inv[1] ? [p.inv[1].id, p.inv[1].mag, p.inv[1].reserve, p.inv[1].burst ? 1 : 0] : null,
        i2: p.inv[2] ? [p.inv[2].id, p.inv[2].mag, p.inv[2].reserve, p.inv[2].burst ? 1 : 0] : null,
        fm: ws && ws.burst ? 1 : 0, hm: p.hammerAt ? 1 : 0,   // current gun in burst mode / R8 hammer being pulled
        c4: p.c4, scoped: !!p.ctl.scoped,
        g: Object.keys(p.nades).length ? { ...p.nades } : null, ng: p.nadeSel, pr: p.primed ? 1 : 0,
        rn: p.reloadN, re: p.reloadEmpty ? 1 : 0,   // shells of this reload (guns loaded shell by shell), and whether it began empty
        ...(p.lab ? { lab: labSnap(p, r2) } : {}),
        rl: p.reloadEnd ? r3((t - p.reloadStart) / (p.reloadEnd - p.reloadStart)) : -1,
        pl: p.planting ? r2((t - p.planting) / this.cfg.plantTime) : -1,
      });
    }
    let bomb = null;
    if (this.bomb) {
      const b = this.bomb;
      bomb = { st: b.done ? 'done' : 'planted', x: r2(b.x), y: r2(b.y), z: r2(b.z), site: b.site, left: b.post ? 0 : r2(Math.max(0, b.explodeAt - t)),
        def: b.defuser, dp: b.defuser ? r2((t - b.defuseStart) / (b.defuseEnd - b.defuseStart)) : -1 };
    }
    return {
      t: 'snap', time: r2(t), phase: this.phase, left: r2(Math.max(0, this.phaseEnd - t)), round: this.roundNum,
      score: this.score, players, bomb, maxRounds: this.cfg.maxRounds, ot: this.ot, otLen: this.cfg.otRounds,
      buyLeft: this.phase === 'freeze' ? r2(this.cfg.buyTime + this.phaseEnd - t) : this.lab() ? 999 : this.phase === 'live' ? r2(Math.max(0, this.liveStart + this.cfg.buyTime - t)) : 0,
      drops: this.drops.map(d => ({ id: d.id, kind: d.kind, w: d.w, x: r2(d.x), y: r2(d.y), z: r2(d.z), ...(d.ws ? { mag: d.ws.mag, res: d.ws.reserve } : null), ...(d.sk ? { sk: d.sk } : null), ...(d.forId && t < d.forUntil ? { f: d.forId } : null), ...(t < d.land ? { fx: r2(d.fx), fy: r2(d.fy), fz: r2(d.fz), t0: r2(d.t0), ft: r2(d.land - d.t0) } : null) })),
      loss: { T: this.lossPay('T'), CT: this.lossPay('CT') },   // what losing this round pays
      nades: this.nades.map(g => ({ id: g.id, w: g.w, x: r2(g.x), y: r2(g.y), z: r2(g.z), vx: r2(g.vx), vy: r2(g.vy), vz: r2(g.vz) })),
      smokes: this.smokes.map(s => ({ id: s.id, x: r2(s.x), y: r2(s.y), z: r2(s.z), dr: s.dr, age: r2(t - s.born), left: r2(s.until - t), holes: s.holes ? s.holes.map(h => [r2(h[0]), r2(h[1]), r2(h[2]), r2(h[3])]) : undefined })),
      fires: this.fires.map(f => ({ id: f.id, x: r2(f.x), y: r2(f.y), z: r2(f.z), left: r2(f.until - t), cells: f.cells })),
      cfg: { quota: this.cfg.quota, difficulty: this.cfg.difficulty, mode: this.cfg.mode, ...(this.dm() ? { dmTime: this.cfg.dmTime } : {}) },
      ...(this.dm() ? { dmPh: this.dmPhase() } : {}),
      ...(this.broken ? { br: this.broken } : {}),
      ...(this.free() ? {} : { hist: this.history }),
      ...(this.lab() ? { lab: { ...this.labCfg } } : {}),
    };
  }
}

// ---------------------------------------------------------------- LAN lag compensation
// The server keeps per player a short history of hitbox states on its own clock (ms): a human at the moment its client
// sampled the position (the moment the other clients interpolate it at), a bot at the tick time. Every LAN input
// carries `vt`, the server time the sender's interpolation buffer was showing; that human's bullets and knife are then
// traced against the others' hitboxes (body.js capsules: position, facing, crouch, run) at that time, interpolated between
// samples and clamped to [now - maxRewind, now]. Walls, smoke and the shooter's own (authoritative) position are
// current; damage, wallbangs and every other rule are unchanged. A death or respawn is a discontinuity: a target that
// was dead, or not yet in its current life, at that time cannot be hit. Grenades are never rewound.
const LERP_SLEW = 150, LERP_TOL = 20;   // ms per second / ms (LagComp.setView)
const TICK_WAIT = 1000 / 60;            // ms an input may wait for the tick that uses it (LagComp.view)
export class LagComp {
  constructor({ maxRewind = 200, keep = 400, debug = false } = {}) {
    this.maxRewind = Math.max(0, maxRewind); this.keep = Math.max(keep, this.maxRewind + 100);
    this.debug = debug; this.now = 0;   // now: server time (ms) of the tick being simulated (set by the server loop)
    this.hist = new Map();   // id -> [[t, x, y, z, yaw, crouch, alive, spawnSeq], ...] oldest first
    this.vt = new Map();     // human id -> { t: render time of its latest input (server ms), at: when that input arrived }
    this.ref = new Map();    // human id -> { lerp, at }: its slowly following render lag (see setView)
  }
  // a client input: vt = server time its view showed the others at; absent / invalid (older clients) = no rewind.
  // cap = server time the input arrived (not client-supplied). An honest client's lag behind it (cap - vt: link +
  // interpolation delay) only drifts slowly, so it is held to a reference that follows at most LERP_SLEW ms per
  // second, +-LERP_TOL (uplink jitter): a forged vt cannot pick a favourable older moment shot by shot (backtracking).
  setView(id, vt, cap) {
    const known = typeof cap === 'number' && isFinite(cap);
    if (typeof vt !== 'number' || !isFinite(vt)) {
      // once a client has sent render times, leaving one out does not switch compensation off (that would let it
      // alternate between "now" and its full lag shot by shot): its steady lag is used instead
      const r0 = this.ref.get(id);
      if (!r0 || !known) { this.vt.delete(id); return; }
      vt = cap - r0.lerp;
    }
    if (known) {
      const lerp = Math.max(0, Math.min(this.maxRewind, cap - vt));
      let r = this.ref.get(id);
      if (!r) this.ref.set(id, r = { lerp, at: cap });
      const step = LERP_SLEW * Math.max(0, Math.min(1, (cap - r.at) / 1000));
      r.lerp += Math.max(-step, Math.min(step, lerp - r.lerp)); r.at = Math.max(r.at, cap);
      vt = cap - Math.max(r.lerp - LERP_TOL, Math.min(r.lerp + LERP_TOL, lerp));
    }
    this.vt.set(id, { t: vt, at: known ? cap : this.now });
  }
  forget(id) { this.vt.delete(id); this.hist.delete(id); this.ref.delete(id); }
  // after every tick: tickT = its server time (ms), sampled(id) = when a human's current position was sampled
  record(sim, tickT, sampled) {
    for (const p of sim.players.values()) {
      let h = this.hist.get(p.id);
      if (!h) this.hist.set(p.id, h = []);
      const last = h[h.length - 1];
      let t = p.bot ? tickT : sampled(p.id) ?? tickT;
      if (last && (last[6] !== p.alive || last[7] !== p.spawnSeq)) t = Math.max(tickT, last[0] + 0.01);   // died / respawned on this tick
      else if (last && t <= last[0]) continue;   // no newer sample
      h.push([t, p.pos.x, p.pos.y, p.pos.z, p.yaw, p.crouch, p.alive, p.spawnSeq, Math.hypot(p.vel.x, p.vel.z) > RUN_SPEED]);
      while (h.length > 2 && h[1][0] < tickT - this.keep) h.shift();
    }
    if (this.hist.size > sim.players.size) for (const id of this.hist.keys()) if (!sim.players.has(id)) this.forget(id);
  }
  // id -> rewound state of every other living player for shooter p (see Sim.trace), or null (no rewind)
  view(sim, p) {
    const v = this.vt.get(p.id);
    if (!v || !this.maxRewind) return null;
    // a shot more than a tick after its input arrived (held fire, cooldowns, wind-ups, a stalled or withheld uplink):
    // that input's view moves on with the server clock, so the rewind never exceeds the lag validated at arrival
    // (+ one tick of waiting for the simulation step)
    const vt = v.t + Math.max(0, this.now - v.at - TICK_WAIT);
    const at = Math.min(this.now, Math.max(this.now - this.maxRewind, vt));   // never in the future, never past the clamp
    const m = new Map();
    m.ms = this.now - at;
    for (const q of sim.players.values()) if (q !== p && q.alive) m.set(q.id, this.stateAt(q, at));
    return m;
  }
  // { pos, crouch, yaw, run } of q at server time t; undefined = as now (t is not older than its newest sample);
  // null = dead or in an earlier life then
  stateAt(q, t) {
    const h = this.hist.get(q.id);
    if (!h || !h.length || t >= h[h.length - 1][0]) return undefined;
    let i = h.length - 1;
    while (i > 0 && h[i][0] > t) i--;
    const A = h[i], B = h[i + 1];   // A at or before t (or the oldest sample), B after it
    if (!A[6] || A[7] !== q.spawnSeq) return null;
    if (t <= A[0] || B[7] !== A[7]) return { pos: { x: A[1], y: A[2], z: A[3] }, crouch: A[5], yaw: A[4], run: A[8] };
    // a jump of more than 6 m between samples is a teleport: like the clients, show the newer place
    if (Math.abs(B[1] - A[1]) + Math.abs(B[3] - A[3]) > 6) return { pos: { x: B[1], y: B[2], z: B[3] }, crouch: B[5], yaw: B[4], run: B[8] };
    const k = (t - A[0]) / (B[0] - A[0]);
    let dy = B[4] - A[4];
    dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
    return { pos: { x: A[1] + (B[1] - A[1]) * k, y: A[2] + (B[2] - A[2]) * k, z: A[3] + (B[3] - A[3]) * k }, crouch: A[5], yaw: A[4] + dy * k, run: A[8] };
  }
  // --lagcomp-debug: one line per rewound hit (rewound vs current hitbox) and a 'lagcomp' event for the clients
  log(sim, p, q, rw) {
    const r = rw.get(q.id), f = (v) => v.toFixed(2), cur = [q.pos.x, q.pos.y, q.pos.z];
    const was = r ? [r.pos.x, r.pos.y, r.pos.z] : cur;
    console.log(`[lagcomp] ${p.name} hit ${q.name}: rewound ${rw.ms.toFixed(1)} ms, hitbox at ${was.map(f).join(',')}${r && r.crouch ? ' (crouched)' : ''}` +
      `, now at ${cur.map(f).join(',')}${q.crouch ? ' (crouched)' : ''}, ${Math.hypot(was[0] - cur[0], was[1] - cur[1], was[2] - cur[2]).toFixed(2)} m apart`);
    sim.emit({ type: 'lagcomp', id: p.id, v: q.id, ms: r2(rw.ms), was: was.map(r2), now: cur.map(r2), cr: !!(r && r.crouch) });
  }
}

// ---------------------------------------------------------------- helpers
const partMul = (part, W) => part === 'head' ? (W && W.hs) || 4 : part === 'stomach' ? 1.25 : part === 'legs' ? 0.75 : 1;
function wid(W) { for (const k in WEAPONS) if (WEAPONS[k] === W) return k; return 'world'; }

// tunnel roof slab height per cell (0 = none) for the penetration march (map.js keeps its own copy for raycast)
const BREAK_HP = 90;   // three or four rifle rounds, one HE grenade close by
function r2(v) { return Math.round(v * 100) / 100; }
function r3(v) { return Math.round(v * 1000) / 1000; }
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dist3(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
function raycastSeg(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz);
  if (d < 1e-3) return null;
  return raycast(a[0], a[1], a[2], dx / d, dy / d, dz / d, d - 0.05);
}
export function segSphere(a, b, c, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const fx = a[0] - c[0], fy = a[1] - c[1], fz = a[2] - c[2];
  const L = dx * dx + dy * dy + dz * dz || 1e-9;
  const k = Math.max(0, Math.min(1, -(fx * dx + fy * dy + fz * dz) / L));
  const px = fx + dx * k, py = fy + dy * k, pz = fz + dz * k;
  return px * px + py * py + pz * pz < r * r;
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export { PHYS };
