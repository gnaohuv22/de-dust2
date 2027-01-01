// Client game: input, local movement prediction, camera + recoil, rendering of other
// players/drops/bomb, and turning simulation events into effects, sounds and HUD.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { runIdleWarm } from './idlewarm.js';
import { interpreted, SLOW_JS, SLOW_JS_FIX } from './jit.js';
import { PlayerModel, gunInstance, warmGun, hasGunTemplate, setPlayerContrast } from './models.js';
import { ViewModel } from './viewmodel.js';
import { Effects, SMOKE_FULL } from './effects.js';
import { Volumetrics } from './volumetrics.js';
import { Sfx, say } from './audio.js';
import { Hud, XH_DEFAULT } from './hud.js';
import { NameTags } from './nametags.js';
import { showStats } from './netstats.js';
import { Inspector } from './inspector.js';
import { knifeOf, knifeModel, weaponModel } from '../shared/knives.js';
import { skinsOf } from '../shared/skins.js';
import { paintGun, loadSkin } from './skins.js';
import { WEAPONS, GRENADES, HIT_PUNCH, computeSpread, moveSpeed, fireModeNotice, punchRecoverAfter, boltTime, viewJolt, joltFirst } from '../shared/weapons.js';
import { PHYS, TAG, tagMul, moveBody, pushOutOfBodies, canStand, tucked, eyeHeight, wrapAngle, smokeSegBlocks, smokeSolid, ceilingAt, groundAt } from '../shared/physics.js';
import { Lab } from './lab.js';
import { cleanXh } from './xhcode.js';
import { raycast, siteAt, inBuyZone, floorSurfaceAt, wallSurface, SPAWNS } from '../shared/map.js';
import { LEGACY_GROW, BREAKS, setBroken } from '../shared/map-mesh.js';
import { BODY, MOVE } from '../shared/body.js';
import { dropYaw } from '../shared/sim.js';
import { BOT_TUNING } from '../shared/bot.js';

const DEG = Math.PI / 180;
const BASE_VFOV = 73.74;   // CS's own (106 degrees across on a 16:9 screen): what the sensitivity and the scopes' zoom are measured from
// one physical Esc can arrive both as pointer-lock loss and as a keydown (Firefox): ignore the second
const ESC_DEBOUNCE = 350;
const STRIDE = 1.92 * BODY;   // metres between two footstep sounds
// dead: the view stays on my own body for DEATH_HOLD s, looking where the shot came from, and goes on to a teammate by itself. A watched
// teammate who dies is shown the same way (a click moves on at once); an enemy is never watched, and Deathmatch has no spectating at all. A Terrorist with no
// teammate left alive gets an overview of the bombsite instead, once the C4 is planted (a CT without one: the round is over)
const DEATH_HOLD = 1.8;
const DM_PANEL = 4;   // Deathmatch: seconds the damage panel stays up after the respawn (which comes quickly)
const VIEW_PUNCH = 0.5;   // share of the recoil the view shows; the rest is up to the player (Follow recoil and the AUG / SG 553 dot show where the shots go)
const JOLT_W = 30, JOLT_Z = 0.6;   // the jolt of a shot: a damped spring at its peak after 0.04 s, still after 0.2 s
// the player's own field of view: settings.fov is across a 16:9 screen, the height of the view is what counts on any other
export const hipVFov = () => settings.fov === 106 ? BASE_VFOV : 2 * Math.atan(Math.tan(settings.fov / 2 * DEG) * 9 / 16) / DEG;
// settings.aspect: the picture is drawn that narrow and stretched over the whole screen, as CS players do: everybody is wider, less is seen at the sides
const ASPECTS = { '4:3': 4 / 3, '16:10': 16 / 10 };
export const viewAspect = () => Math.min(ASPECTS[settings.aspect] || Infinity, window.innerWidth / window.innerHeight);
const zoomVFov = (h) => 2 * Math.atan(Math.tan(h / 2 * DEG) / (4 / 3)) / DEG;

// Sound occlusion 0..1 between the listener's ear and a source: three rays, to the source and to points 1.2 m
// either side of it, so a sound just round a corner is only partly muffled; a thin door blocks half as much.
function soundOcclusion(ear, pos) {
  const tx = pos[0] - ear[0], tz = pos[2] - ear[2], h = Math.hypot(tx, tz) || 1;
  const sx = -tz / h * 1.2, sz = tx / h * 1.2, ty = pos[1] + 0.4;
  let k = 0;
  for (const s of [0, 1, -1]) {
    const dx = tx + sx * s, dy = ty - ear[1], dz = tz + sz * s, d = Math.hypot(dx, dy, dz);
    if (d < 0.5) continue;
    const hit = raycast(ear[0], ear[1], ear[2], dx / d, dy / d, dz / d, d - 0.3);
    if (hit) k += hit.density < 0.5 ? 0.5 : 1;
  }
  return k / 3;
}

// Reverb send for a sound made at pos: under a roof (the tunnels, Mid Doors, the B building) it rings, out in
// the open streets only a short tail is left. Cached per half-metre cell and height band.
// What counts is what a sound meets on its way up: 11 rays, straight up and on two cones, 9 m long. (Not ceilingAt: that is the ceiling for
// bodies, which Inferno has as an invisible lid over most of its streets, and one beam overhead is no roof either.)
const ROOM = new Map(), UP = [[0, 1, 0]];
for (const [el, off] of [[75, 0], [58, 0.5]]) for (let i = 0; i < 5; i++) { const a = (i + off) / 5 * 2 * Math.PI, c = Math.cos(el * DEG); UP.push([Math.cos(a) * c, Math.sin(el * DEG), Math.sin(a) * c]); }
function roomReverb(pos) {
  const key = Math.floor(pos[0] * 2) + ',' + Math.floor(pos[2] * 2) + ',' + Math.floor(pos[1]);
  let v = ROOM.get(key);
  if (v === undefined) {
    let n = 0; for (const d of UP) if (raycast(pos[0], pos[1], pos[2], d[0], d[1], d[2], 9)) n++;
    v = 0.07 + 0.35 * Math.min(1, Math.max(0, (n / UP.length - 0.45) / 0.45));
    ROOM.set(key, v);
  }
  return v;
}

export const settings = Object.assign({ sens: 2.0, zoomSens: 1.0, dpi: 800, fov: 106, aspect: 'native', vmFov: 62, vol: 0.5, voice: true, name: '',
  quality: 'medium', renderScale: 1, dynRes: true, clearTracers: true, playerContrast: true, fpsCap: '60', fullscreen: true },
  JSON.parse(localStorage.getItem('csd2settings') || '{}'));
settings.knife = knifeOf(settings.knife);   // (the panel: knifepanel.js)
settings.skins = skinsOf(settings.skins);   // (the panel: skinpanel.js)
delete settings.shadows;   // replaced by the graphics quality presets
// crosshair settings (older saves only stored a colour in `ch`)
settings.xh = cleanXh({ ...(settings.ch ? { color: settings.ch } : {}), ...(settings.xh || {}) }, XH_DEFAULT);
settings.xhSaved = (Array.isArray(settings.xhSaved) ? settings.xhSaved : []).map(x => cleanXh(x || {}, XH_DEFAULT));   // the player's own (the panel: xhpanel.js)
delete settings.ch;
// the keys the page takes from the browser in full screen (not Tab nor the Windows key: Alt+Tab keeps working)
const HELD_KEYS = ['Escape', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => 'Key' + c), ...'0123456789'.split('').map(c => 'Digit' + c)];
export const saveSettings = () => localStorage.setItem('csd2settings', JSON.stringify(settings));

// Graphics presets. shadows: 'dynamic' = soft sun shadows redrawn shadowHz times a second (players cast a simplified
// shadow: body parts + the gun's main block), 'static' = the map's shadows drawn once into a sharp shadow map (cheap), 0 = none.
// shadowSize: shadow map resolution (the frustum is fitted to the map, world.js). lights: muzzle / explosion / fire point
// lights. normals: normal maps when available. aa: MSAA (needs a new match).
// vol: volumetric smoke, blasts and fire (volumetrics.js): share of the full size, steps along a ray, steps of the shadow rays; without it: sprites.
export const QUALITY = {
  low: { shadows: 0, lights: false, normals: false, aa: false, maxPR: 1, holes: 64 },
  medium: { shadows: 'static', lights: false, normals: true, aa: true, maxPR: 1, shadowSize: 3072 },
  high: { shadows: 'dynamic', lights: true, normals: true, aa: true, maxPR: 1.5, shadowSize: 4096, shadowHz: 30, vol: [0.5, 64, 10] },
};
// first-person guns built (and their shaders compiled) while the match loads, then the rest in idle time, most bought first
const WARM_NOW = ['knife', 'glock', 'usp', 'p2000', 'c4'];
const WARM_IDLE = ['p90', 'ak47', 'm4a4', 'm4a1s', 'awp', 'deagle', 'galil', 'famas', 'p250', 'tec9', 'fiveseven', 'cz75', 'mac10', 'mp9', 'ump45',
  'hegrenade', 'flashbang', 'smokegrenade', 'molotov', 'incgrenade', 'ssg08', 'mp7', 'sg553', 'aug', 'elite', 'revolver', 'mp5sd',
  'bizon', 'nova', 'xm1014', 'mag7', 'sawedoff', 'negev', 'm249', 'g3sg1', 'scar20'];
export const WARM_GUNS = [...WARM_NOW, ...WARM_IDLE];
const quality = () => QUALITY[settings.quality] || QUALITY.medium;

// display refresh rate, so dynamic resolution knows what "smooth" means: measured while the page still loads, hence from the short
// gaps between animation frames, not from their average
let displayHz = 60;
{
  const gaps = [], t0 = performance.now(); let last = 0;
  const count = (t) => { if (last) gaps.push(t - last); last = t; if (t - t0 < 1500) requestAnimationFrame(count); else if (gaps.length > 12) displayHz = 1000 / gaps.sort((a, b) => a - b)[gaps.length >> 2]; };
  requestAnimationFrame(count);
}

export class Game {
  constructor(conn, { onExit }) {
    this.conn = conn; this.myId = conn.myId; this.onExit = onExit;
    this.canvas = document.getElementById('view');
    // MSAA is fixed when the WebGL context is created, so it follows the quality chosen at match start
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: quality().aa, powerPreference: 'high-performance' });
    this.dynScale = 1; this.slowN = 0; this.fastN = 0; this.raisedAt = -99; this.noRaiseUntil = 0; this.noLowerUntil = 0; this.lowFrom = null;
    r.autoClear = false;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    // the camera inside a smoke: a flat grey over the world and the gun, under the teammates' name labels (render())
    this.smokeK = 0; this.smokeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.smokeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#a8a49c', transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.smokeQuad.position.z = -1; this.smokeQuad.frustumCulled = false;
    this.camera = new THREE.PerspectiveCamera(hipVFov(), viewAspect(), 0.05, 700);
    this.camera.rotation.order = 'YXZ';
    this.world = buildWorld(this.scene, r);
    this.staticObjs = new Set(this.scene.children);   // the map: the only shadow casters in a static shadow map
    this.vm = new ViewModel(r);
    this.fx = new Effects(this.scene, { lights: quality().lights });
    this.sfx = new Sfx(); this.sfx.setVolume(settings.vol);
    this.sfx.occluder = (pos) => soundOcclusion(this.sfx.listenerPos, pos);
    this.sfx.roomAt = roomReverb;
    this.vm.onSound = (name, id) => this.sfx.reloadPart(name, null, 0, id);
    this.hud = new Hud(); this.hud.setCrosshair(settings.xh);
    this.models = new Map(); this.dropMeshes = new Map(); this.nadeMeshes = new Map(); this.bombMesh = null;
    this.nadeSel = null; this.altHeld = false; this.nextCrackle = 0; this.as = 0;
    this.inspector = new Inspector(this); this.startInspector = false; this.mapOpen = false;
    this.dmgGiven = new Map(); this.dmgTaken = new Map();
    // scoreboard extras the snapshot does not carry, counted from the event stream: assists (41+ damage
    // to a victim someone else killed) and round MVPs
    this.streak = []; this.hud.killStreak(this.streak);   // my kills since I last died, this round (true: a headshot), the cards at the bottom
    this.sbStats = new Map(); this.dmgOn = new Map(); this.roundKills = new Map(); this.planter = 0; this.defuser = 0;
    this.flashStart = -99; this.flashDur = 0; this.captureFlash = false;
    this.flashCtx = document.getElementById('flashImg').getContext('2d');

    this.body = { x: 64, y: 2, z: 110, vx: 0, vy: 0, vz: 0, onGround: true };
    this.yaw = 0; this.pitch = 0; this.punchP = 0; this.punchY = 0; this.lastShotT = -9; this.shotInacc = 0;
    this.recP = 0; this.recY = 0; this.jolt = [0, 0, 0, 0, 0, 0]; this.specShotT = -9;   // recoil shown by the view; the jolt of the shots: pitch, yaw, roll and their speeds (degrees)
    // being hit (mirrors the sim): aim punch shown in full on the view, tagging slows the local movement
    this.hitP = 0; this.hitY = 0; this.tagUntil = 0; this.lastAliveRound = 0;
    this.deadNow = new Set();   // kills seen since the last snapshot (events run ahead of it)
    this.eye = PHYS.eyeStand; this.viewY = 0; this.landDip = 0;   // camera dip after a landing that hurt
    this.bannerUntil = 0;   // a halftime / overtime banner holds the centre text over the next round's banner
    this.keys = new Set(); this.fireHeld = false; this.useHeld = false; this.jumpQueued = false;
    this.fs = 0; this.rs = 0; this.ds = 0; this.us = 0;
    this.slot = 2; this.lastSlot = 3; this.scopeLevel = 0; this.rezoom = 0; this.rezoomAt = 0;
    this.pendingPickup = null;
    this.ss = -1; this.snap = null; this.me = null; this.players = new Map();
    this.ui = null; // null | 'pause' | 'buy' | 'chat'
    this.lockLostAt = -1e9; this.escAt = -1e9;   // performance.now() of the last pointer-lock loss / handled Esc
    this.mouseDX = 0; this.mouseDY = 0; this.stepAcc = 0; this.deathT = -99;   // (long ago: who joins while dead spectates at once)
     this.specId = 0; this.rv = { p: null, x: 0, z: 0, yaw: 0 }; this.rvT = null; this.rvX = 0; this.rvZ = 0; this.rvYaw = 0;
    // death view / spectating: what killed me (deathInfo) and the view I died with, first-person (false) or chase (true) view of a
    // teammate, which model is hidden because the camera sits in its head, smoothed view state
    this.deathInfo = null; this.hitDir = new Map(); this.mateDeath = null; this.panelUntil = 0; this.panelDirty = false;
    this.specChase = false; this.specViewId = 0; this.specJoin = false; this.specShot = null; this.specPitch = 0; this.specEye = PHYS.eyeStand;
    this.specYawPrev = 0; this.specPitchPrev = 0; this.specVM = false; this.specScope = null;
    this.visibleEnemies = new Set(); this.nextVis = 0; this.lastBombBeep = Infinity; this.lastSend = 0;
    this.time = 0; this.fpsAcc = 0; this.fpsN = 0; this.myTeam = null;
    this.tmpV = new THREE.Vector3(); this.tmpV2 = new THREE.Vector3();

    this.seen = new Set(); this.dseen = new Set(); this.nseen = new Set(); this.spreadBase = new Map(); this.sbEl = document.getElementById('scoreboard');
    this.shadowT = -1; this.slowSec = 0;
    this.applyGraphics(false);   // the preset only: the first shadow bake / frame waits for the shaders (warmUp)
    this.hud.show(true);
    this.bind();
    this.running = true;
    window.__game = this;
    // compile the shaders before the first frame (in parallel where the browser can, instead of ~40 programs compiled one by one
    // inside the first render) with every gun built, and draw everything once (warmDraw); then start the loop
    this.frameN = 0;
    this.warmUp().catch((e) => console.warn('shader warm-up', e)).then(() => {
      if (!this.running) return;
      this.bakeShadows();
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    });
    this.idleWarm();   // (a fallback: warmUp built every gun already, so the queue is normally empty)
  }

  // ------------------------------------------------------------------ shader / gun warm-up
  async warmUp() {
    const r = this.renderer, sets = [];
    const vmGuns = new THREE.Group(), tp = new THREE.Group();
    await Promise.all([...new Set(Object.values(settings.skins))].map(loadSkin));   // (my guns' finishes: painted and uploaded below, behind the loading screen)
    // every gun, first- and third-person (~0.4 s on a desktop): building them later, mid-round, is what made the first rounds stutter
    for (const id of new Set([...WARM_NOW, knifeModel(settings.knife), ...WARM_IDLE])) { try { vmGuns.add(paintGun(gunInstance(id, true), settings.skins[id])); tp.add(paintGun(gunInstance(id), settings.skins[id])); } catch (e) { console.warn('warm', id, e); } }
    const pms = ['T', 'CT'].map((team) => { const pm = new PlayerModel(team, ''); pm.setWeapon('ak47'); tp.add(pm.root); return pm; });   // the characters
    try { sets.push(r.compile(this.scene, this.camera)); } catch (e) { console.warn(e); }
    try { sets.push(r.compile(tp, this.camera, this.scene)); } catch (e) { console.warn(e); }
    try { sets.push(r.compile(vmGuns, this.vm.camera, this.vm.scene)); } catch (e) { console.warn(e); }
    await this.programsReady(sets, 5000);
    if (this.running) { try { this.warmDraw(tp, vmGuns); } catch (e) { console.warn('warm draw', e); } }
    for (const pm of pms) pm.dispose();
  }
  // Draw everything once into a single pixel while the loading screen is up: every hidden effect, both characters and every gun,
  // with the shadow pass. Compiling a shader is not the whole cost: Safari (iPad / iPhone / Mac) and some GPU drivers only finish
  // a material's GPU state, and upload its textures, the first time it is really drawn, which used to cost a hitch each time
  // something showed up for the first time in the first minute of play.
  warmDraw(tp, vmGuns) {
    const r = this.renderer, fx = this.fx, undo = [];
    const set = (o, k, v) => { undo.push([o, k, o[k]]); o[k] = v; };
    // one of each short-lived effect, far under the map (they fade out before the round starts)
    const P = new THREE.Vector3(0, -400, 0), N = new THREE.Vector3(0, 1, 0);
    try {
      fx.muzzle(P); fx.impact(P, N, 0); fx.impact(P, N, 1); fx.heExplosion(P); fx.fireBreak(P, false); fx.flashBurst(P);
      fx.smokePop(P); fx.dropMag(P); fx.tracer(P, new THREE.Vector3(0, -399, 0));
    } catch (e) { console.warn('fx warm', e); }
    try { fx.vol?.warm(this.camera); } catch (e) { console.warn('volumetrics warm', e); }
    this.scene.add(tp); this.vm.scene.add(vmGuns);
    for (const root of [this.scene, this.vm.scene]) root.traverse((o) => {
      if (!o.visible) set(o, 'visible', true);
      if (o.frustumCulled) set(o, 'frustumCulled', false);
      if (o.isInstancedMesh && o.count === 0) set(o, 'count', 1);
      const g = o.geometry;
      if (g && g.drawRange.count === 0) set(g.drawRange, 'count', Infinity);
      if (g && g.isInstancedBufferGeometry && !g.instanceCount) set(g, 'instanceCount', 1);
    });
    if (r.shadowMap.enabled) r.shadowMap.needsUpdate = true;
    r.setScissorTest(true); r.setScissor(0, 0, 1, 1);
    try {
      r.clear(); r.render(this.scene, this.camera);
      r.clearDepth(); r.render(this.vm.scene, this.vm.camera); r.render(this.smokeQuad, this.smokeCam);
    } finally {
      r.setScissorTest(false);
      for (let i = undo.length - 1; i >= 0; i--) { const [o, k, v] = undo[i]; o[k] = v; }
      this.scene.remove(tp); this.vm.scene.remove(vmGuns);
      fx.clearHoles();
    }
  }
  // resolves once every program of the compiled materials has linked (KHR_parallel_shader_compile), or at once without it
  programsReady(sets, maxMs) {
    const r = this.renderer;
    if (!r.extensions.has('KHR_parallel_shader_compile')) return Promise.resolve();
    const mats = []; for (const s of sets) for (const m of s) mats.push(m);
    const t0 = performance.now();
    return new Promise((res) => {
      const poll = () => {
        if (!this.running || performance.now() - t0 > maxMs) { res(); return; }
        for (let i = mats.length - 1; i >= 0; i--) { const p = r.properties.get(mats[i]).currentProgram; if (!p || p.isReady()) mats.splice(i, 1); }
        if (mats.length) setTimeout(poll, 8); else res();
      };
      poll();
    });
  }
  // the other first-person guns (built once, then cloned on every switch), with their shaders compiled against the view model's
  // lights; a gun the player buys is built at once (prewarm) since the switch to it follows. The queue (idlewarm.js) builds one gun
  // per idle slot with >= 8 ms left, mostly on the loading screen and in buy time (forced slots allowed there), never forced in live play,
  // where it keeps to about 4 ms per frame.
  idleWarm() {
    this.warmStats = runIdleWarm({
      queue: WARM_IDLE.filter(id => WEAPONS[id] && !hasGunTemplate(id, true)),
      build: (id) => { if (!WEAPONS[id] || hasGunTemplate(id, true)) return false; this.prewarm(id); return true; },
      isLive: () => !!this.snap && this.snap.phase === 'live',
      frameNo: () => this.frameN,
      alive: () => this.running,
    });
  }
  prewarm(id) {
    if (!id || hasGunTemplate(id, true) || !WEAPONS[id]) return;
    try {
      warmGun(id, false);
      const g = gunInstance(id, true);
      this.renderer.compile(g, this.vm.camera, this.vm.scene);
    } catch (e) { console.warn('warm', id, e); }
  }

  // ------------------------------------------------------------------ input
  bind() {
    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); (this.unbind ||= []).push(() => t.removeEventListener(ev, fn, opt)); };
    on(window, 'resize', () => this.applyResolution());
    // Esc while the pointer is locked never reaches the page as a keydown in Chrome/Edge: the browser
    // eats it to release the lock and we only get pointerlockchange. Firefox may deliver the keydown as
    // well (before or after the change), so the two paths debounce each other (see escKey()).
    on(document, 'pointerlockchange', () => {
      if (document.pointerLockElement === this.canvas) { if (this.ui === 'pause') this.closeUi(); return; }
      const now = performance.now();
      this.lockLostAt = now;
      this.fireHeld = false; this.useHeld = false; this.altHeld = false; this.vm.inspectHeld = false;
      if (this.ui === 'chat') { this.closeChat(); return; }   // Esc while typing = cancel the chat, not pause
      if (!this.ui && now - this.escAt > ESC_DEBOUNCE) this.openPause();
    });
    on(this.canvas, 'mousedown', (e) => {
      this.sfx.resume();
      if (document.pointerLockElement !== this.canvas) { if (!this.ui || this.ui === 'pause') this.lock(); return; }
      this.holdKeys();   // (full screen left while the mouse stayed locked)
      this.mouseButton(e.button);
    });
    on(window, 'mouseup', (e) => this.mouseUp(e.button));
    on(document, 'mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.look(e.movementX, e.movementY);
    });
    on(window, 'wheel', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      if (this.inspector.on) { this.inspector.wheel(e.deltaY); return; }
      const board = document.getElementById('sbPanel');   // a leaderboard taller than the window (a big Deathmatch): the wheel scrolls it
      if (!this.sbEl.classList.contains('hidden') && board.scrollHeight > board.clientHeight) { board.scrollTop += Math.sign(e.deltaY) * 75; return; }
      this.cycleSlot(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    // Ctrl is crouch: no browser shortcut may fire during a match (Ctrl+S / D / R / W…), nor Ctrl+wheel zoom. Text boxes keep copy and paste.
    on(window, 'wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false, capture: true });
    // this.keys: what the fingers hold down, menu or not (updateLocal asks for no open menu). Windows repeats only the key pressed last, so a held
    // key that was forgotten (menu opened, pointer lock lost) stayed dead until pressed again: A of Ctrl + A, say. Only a lost window forgets them.
    // Never conclude from e.ctrlKey / e.shiftKey that Ctrl or Shift is up: locking the keyboard (holdKeys) makes the browser forget that they are held.
    const first = (e) => {   // (called by the listener at the top of index.html)
      const typing = e.target.matches?.('input[type=number], input[type=text]');
      if (e.type === 'keyup') { this.keys.delete(e.code); if (e.key === 'Meta') this.keys.clear(); }   // (macOS sends no keyup of a letter while Cmd is down)
      else {
        if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyW' || !typing)) e.preventDefault();
        if (!typing) { if (e.code) this.keys.add(e.code); else this.typingTool(e); }
      }
    };
    window.keysFirst = first;
    (this.unbind ||= []).push(() => { if (window.keysFirst === first) window.keysFirst = null; });
    on(document, 'visibilitychange', () => { if (document.hidden) this.keys.clear(); });
    on(window, 'keydown', (e) => this.keyDown(e));
    on(window, 'keyup', (e) => this.keyUp(e));
    on(window, 'beforeunload', (e) => { if (this.running) { e.preventDefault(); e.returnValue = ''; } });
    on(window, 'blur', () => { this.keys.clear(); this.fireHeld = false; this.useHeld = false; this.altHeld = false; this.vm.inspectHeld = false; });

    const chat = document.getElementById('chatInput');
    on(chat, 'keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') { const t = chat.value.trim(); if (t) this.conn.send({ t: 'chat', text: t }); this.closeChat(); }
      if (e.code === 'Escape') { e.preventDefault(); this.escAt = performance.now(); this.closeChat(); }
    });
    document.getElementById('buyClose').onclick = () => this.resume();
    document.getElementById('buyRefund').onclick = () => this.hud.setRefundMode(!this.hud.refundMode);
    document.getElementById('buyRebuy').onclick = () => this.rebuy();
    document.getElementById('buyDropReq').onclick = () => this.requestDrop();
    this.lab = new Lab(this); this.lab.bind();
  }

  // a mouse button pressed while playing
  mouseButton(button) {
    if (this.inspector.on) return;
    if (button === 0) {
      if (this.me && !this.me.alive) { this.cycleSpec(1); return; }
      this.fireHeld = true; this.fGuard = false; if (!this.defuseLocked()) this.fs++;   // (defuse lock: the press is not even sent; inspecting stays allowed)
    } else if (button === 2) {
      if (this.me && !this.me.alive) { this.cycleSpec(-1); return; }
      const W = WEAPONS[this.curWeapon()];
      if (W.type === 'grenade') this.altHeld = true;
      else if (W.melee || W.revolver) { this.altHeld = true; if (!this.defuseLocked()) this.as++; }   // heavy knife stab / R8 hammer fanning
      else if (W.burst) this.as++;   // Glock / FAMAS: toggle burst fire (the sim flips the mode and emits 'mode')
      else this.toggleScope();
    }
  }
  mouseUp(button) { if (button === 0) this.fireHeld = false; if (button === 2) this.altHeld = false; }
  // turn the view by a mouse movement (counts)
  look(dx, dy) {
    const mx = Math.max(-300, Math.min(300, dx)), my = Math.max(-300, Math.min(300, dy));
    const zf = this.scopeLevel > 0 ? Math.tan(this.camera.fov / 2 * DEG) / Math.tan(BASE_VFOV / 2 * DEG) : 1;   // (the FOV setting leaves the sensitivity alone)
    const k = settings.sens * 0.022 * DEG * zf * (this.scopeLevel > 0 ? settings.zoomSens : 1);
    this.yaw = wrapAngle(this.yaw - mx * k);
    this.pitch = Math.max(-89 * DEG, Math.min(89 * DEG, this.pitch - my * k));
    this.mouseDX += mx; this.mouseDY += my;
  }
  cycleSlot(dir) {
    const order = [1, 2, 3, 4, 5].filter(s => this.hasSlot(s));
    const i = order.indexOf(this.slot);
    this.setSlot(order[(i + dir + order.length) % order.length]);
  }
  // letters typed by a program instead of the keyboard: a Vietnamese input tool (UniKey) takes W A S D away and sends these, and its usual switch is Ctrl + Shift
  typingTool(e) {
    if (this.toolTold || this.ui || !/^[^\x00-\x7f]$/.test(e.key)) return;
    this.toolTold = true; this.hud.notice('Vietnamese typing is on and swallows W A S D: switch UniKey to English', this.time);
  }
  keyUp(e) {
    if (e.code === 'KeyE') this.useHeld = false;
    if (e.code === 'KeyF') this.vm.inspectHeld = false;
    if (e.code === 'Tab') { e.preventDefault(); document.getElementById('scoreboard').classList.add('hidden'); }
  }

  // Esc that reached the page as a keydown, i.e. the pointer was not locked (menu open, or the lock
  // was already released): toggles the pause menu, closes the buy menu outright.
  escKey(e) {
    e.preventDefault();
    if (e.repeat) return;
    const now = performance.now();
    // the browser already spent this Esc on releasing the pointer lock (pointerlockchange handled it)
    if (now - this.lockLostAt < ESC_DEBOUNCE) return;
    // still locked: the browser is about to release it and pointerlockchange will open the menu; in full screen the
    // page holds Esc (holdKeys), so it releases the mouse itself
    const locked = document.pointerLockElement === this.canvas;
    if (locked && !(this.held && document.fullscreenElement)) return;
    this.escAt = now;   // (before the release: its pointerlockchange must not open the menu a second time)
    if (locked) document.exitPointerLock();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (this.ui === 'chat') this.closeChat();
    else if (this.ui) this.resume();   // pause (any tab: match / crosshair / settings) or buy menu
    else this.openPause();
  }
  // back to the game. Re-locking needs a user gesture and Esc is not one, so after Esc the lock
  // request usually fails and the HUD shows "Click to play" until the next click on the view
  resume() { this.closeUi(); this.lock(); }

  keyDown(e) {
    if (e.code === 'Escape') { this.escKey(e); return; }
    if (this.ui === 'chat') return;
    if (e.target.matches && e.target.matches('input[type=number], input[type=text]')) return;   // typing in a settings box
    if (['Tab', 'Space', 'KeyB', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyR', 'KeyG', 'KeyE', 'KeyY', 'KeyM', 'KeyF', 'KeyN', 'F2'].includes(e.code)) e.preventDefault();
    if (e.code === 'Tab') { document.getElementById('scoreboard').classList.remove('hidden'); return; }
    if (e.code === 'KeyB' && (!this.ui || this.ui === 'buy')) { if (!e.repeat) this.ui === 'buy' ? this.resume() : this.openBuy(); return; }
    if (e.code === 'KeyN' && this.inLab() && !this.inspector.on && (!this.ui || this.ui === 'lab')) { if (!e.repeat) this.ui === 'lab' ? this.resume() : this.openLab(); return; }
    if (this.ui === 'lab') { this.lab.keyDown(e); return; }
    if (this.ui === 'buy') { this.buyKey(e); return; }
    if (this.ui) return;
    if (e.repeat) return;
    if (e.code === 'F2') { this.inspector.toggle(); return; }
    if (this.inspector.on) { this.inspector.key(e.code); return; }
    switch (e.code) {
      case 'KeyM': this.mapOpen = !this.mapOpen; break;
      case 'KeyV': if (this.me && !this.me.alive) this.specChase = !this.specChase; break;   // spectating: first-person <-> chase view
      case 'KeyF': this.vm.inspectHeld = true; if (!this.scopeLevel) this.vm.inspect(); break;   // (held: a finger spin goes on)
      case 'Space': if (this.me && !this.me.alive) { if (this.rvT) this.specChase = !this.specChase; } else this.jumpQueued = true; break;   // (not while I still look at my own body: a late jump)
      case 'Digit1': this.setSlot(1); break;
      case 'Digit2': this.setSlot(2); break;
      case 'Digit3': this.setSlot(3); break;
      case 'Digit4': if (this.slot === 4) this.cycleNade(); else this.setSlot(4); break;
      case 'Digit5': this.setSlot(5); break;
      case 'KeyQ': this.setSlot(this.hasSlot(this.lastSlot) ? this.lastSlot : 3); break;
      case 'KeyR': if (!this.defuseLocked()) this.rs++; break;   // (no reload is started while the defuse is held)
      case 'KeyG': if (this.dm()) this.hud.notice('No weapon drops in Deathmatch', this.time); else this.ds++; break;
      case 'KeyE': this.useHeld = true; this.us++; break;
      case 'KeyY': case 'Enter': this.openChat(); break;
      case 'KeyJ': this.requestDrop(); break;
    }
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { const q = this.canvas.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch { /* no gesture */ } });
    } catch { /* pointer lock unavailable */ }
    this.holdKeys();
  }
  // Ctrl+W closes the tab, and a page gets that key only in full screen with the keyboard locked (Chrome / Edge on localhost
  // or https; elsewhere the "leave site?" question is all there is). Esc is held too, so pausing stays in full screen.
  holdKeys() {
    const kb = navigator.keyboard;
    if (!kb?.lock) return;
    if (!settings.fullscreen) {
      if (this.held) { this.held = false; kb.unlock(); document.exitFullscreen?.().catch(() => {}); }
      return;
    }
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});   // (needs a click or a key)
    if (this.held && document.fullscreenElement) return;   // (locked already. Every shot comes by here, and locking again clears the browser's Ctrl and Shift)
    this.held = true;
    kb.lock(HELD_KEYS).catch(() => {});
  }
  openPause() {
    this.ui = 'pause';
    for (const id of ['quotaVal', 'diffSel2']) document.getElementById(id).closest('.row').classList.toggle('hidden', this.inLab());   // (the practice menu places the bots there)
    document.getElementById('pauseMenu').classList.remove('hidden');
    if (this.snap) { document.getElementById('quotaVal').textContent = this.snap.cfg.quota; document.getElementById('diffSel2').value = this.snap.cfg.difficulty; }
  }
  openLab() {   // the practice menu: beside the view, which stays where it was (bots go where the crosshair points)
    this.ui = 'lab';
    document.exitPointerLock?.();
    document.getElementById('labMenu').classList.remove('hidden');
    this.fireHeld = false;
  }
  openBuy() {
    if (!this.me || !this.me.alive) return;
    this.ui = 'buy';
    document.exitPointerLock?.();   // (iPhone / iPad Safari has no pointer lock at all)
    document.getElementById('buyMenu').classList.remove('hidden');
    this.fireHeld = false;
    this.hud.buySelect(-1);
    this.hud.setRefundMode(false);
    this.hud.infoId = null;
  }
  // CS-style number keys in the buy menu: first a category, then an item; 0 / Backspace goes back
  // (Esc closes the whole menu, see escKey)
  buyKey(e) {
    const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (m) {
      e.preventDefault();
      const n = +m[1];
      if (n === 0) { this.hud.buySelect(-1); return; }
      const id = this.hud.buyPick(n);
      if (id) this.conn.send({ t: this.hud.refundMode ? 'sell' : 'buy', item: id });
    } else if (e.code === 'Backspace') {
      e.preventDefault();
      this.hud.buySelect(-1);
    } else if (e.code === 'KeyR' && !e.repeat) { e.preventDefault(); this.rebuy(); }
    else if (e.code === 'KeyJ' && !e.repeat) { e.preventDefault(); this.requestDrop(); }
  }
  // over the teammates' heads (nametags.js); nobody is a teammate in Deathmatch
  updateNameTags(cam) {
    const tags = this.nameTags || (this.nameTags = new NameTags(document.getElementById('nameTags')));
    tags.begin();
    const s = this.snap, me = this.me;
    if (s && me && !this.dm()) {
      const w = window.innerWidth, h = window.innerHeight, v = this.tmpName || (this.tmpName = new THREE.Vector3());
      const zoom = Math.tan(cam.fov * DEG / 2) / 0.74;
      for (const p of s.players) {
        const m = p.team === me.team && p.id !== this.myId && p.alive ? this.models.get(p.id) : null;
        if (!m || !m.root.visible) continue;
        const d = m.root.position.distanceTo(cam.position);
        m.head.getWorldPosition(v); v.y += 0.4 * BODY;   // just over the hair, wherever the head is (a crouch too)
        v.applyMatrix4(cam.matrixWorldInverse);
        if (v.z > -0.2) continue;   // behind the eyes
        v.applyMatrix4(cam.projectionMatrix);
        if (Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.3) continue;
        tags.show(p, (v.x + 1) / 2 * w, (1 - v.y) / 2 * h, d * zoom);
      }
    }
    tags.end();
  }
  // ask the team for a primary (sim.requestDrop): the gun is the last primary I bought, else the team rifle
  requestDrop() {
    const me = this.me;
    if (!me || !me.alive) return;
    if (this.dm()) { this.hud.notice('No weapon drops in Deathmatch', this.time); return; }
    if (this.inLab()) return;
    if (me.i1) { this.hud.notice('You already have a primary', this.time); return; }
    this.conn.send({ t: 'dropreq', w: this.prefPrimary || undefined });
  }
  // buy again what I bought last round (in that order; items still owned are refused by the sim and skipped)
  rebuy() {
    const list = this.lastBuys || [];
    if (!list.length) { this.hud.notice('Nothing to rebuy yet', this.time); return; }
    for (const item of list) this.conn.send({ t: 'buy', item });
  }
  closeUi() {
    this.ui = null;
    for (const id of ['pauseMenu', 'buyMenu', 'labMenu']) document.getElementById(id).classList.add('hidden');
    // a menu button that keeps focus would be "clicked" again by Space (jump) while playing
    const a = document.activeElement;
    if (a && a !== document.body && a.closest && a.closest('#pauseMenu, #buyMenu, #labMenu')) a.blur();
  }
  openChat() {
    this.ui = 'chat';
    const c = document.getElementById('chatInput');
    c.classList.remove('hidden'); c.value = ''; setTimeout(() => c.focus(), 0);
    this.fireHeld = false;
  }
  closeChat() {
    const c = document.getElementById('chatInput');
    c.blur(); c.classList.add('hidden'); this.ui = null;
  }

  ownedNades() { const g = this.me && this.me.g; return g ? GRENADES.filter(id => g[id] > 0) : []; }
  hasSlot(s) {
    const me = this.me;
    if (!me) return s === 3;
    return s === 3 || (s === 1 && !!me.i1) || (s === 2 && !!me.i2) || (s === 4 && this.ownedNades().length > 0) || (s === 5 && me.c4);
  }
  setSlot(s) {
    if (!this.hasSlot(s) || s === this.slot) return;
    if (s === 4) { const own = this.ownedNades(); if (!own.includes(this.nadeSel)) this.nadeSel = own.includes(this.me.ng) ? this.me.ng : own[0]; }
    this.lastSlot = this.slot; this.slot = s; this.scopeLevel = 0; this.rezoom = 0;
  }
  cycleNade() {
    const own = this.ownedNades();
    if (own.length < 2) return;
    this.nadeSel = own[(own.indexOf(this.nadeSel) + 1) % own.length];
    if (this.fireHeld || this.altHeld) this.fGuard = true;   // (like the sim: the button still held does not pull the next one's pin)
  }
  curWeapon() {
    const me = this.me;
    if (!me) return 'knife';
    if (this.slot === 1 && me.i1) return me.i1[0];
    if (this.slot === 2 && me.i2) return me.i2[0];
    if (this.slot === 4 && this.nadeSel && me.g && me.g[this.nadeSel] > 0) return this.nadeSel;
    if (this.slot === 5 && me.c4) return 'c4';
    return 'knife';
  }
  // is the gun in my hand in burst mode? (4th field of the snapshot's i1 / i2)
  curBurst() {
    const me = this.me, it = me && (this.slot === 1 ? me.i1 : this.slot === 2 ? me.i2 : null);
    return !!(it && it[3] && WEAPONS[it[0]]?.burst);
  }
  // the scope is locked unless the gun is idle: while it is drawn, reloaded, its bolt worked, or a bomb defused (the sim's scopeBusy; inspecting is simply cut short)
  scopeBusy() {
    const me = this.me, wid = this.curWeapon(), held = this.slot + wid + this.ss;
    if (this.heldGun !== held) { this.heldGun = held; this.scopeFrom = this.time + (WEAPONS[wid].deploy || 0.5); }
    return this.time < this.scopeFrom || (!!me && me.w === wid && me.rl >= 0) || this.defuseLocked();
  }
  toggleScope() {
    const W = WEAPONS[this.curWeapon()];
    if ((!W.scope && !W.sight) || this.scopeBusy()) return;   // sight = AUG / SG 553 light zoom
    this.rezoom = 0; this.vm.inspT = -1;   // (zooming ends an inspect)
    this.scopeLevel = (this.scopeLevel + 1) % (W.zoom.length + 1);
    this.sfx.zoom();
  }
  // players the dead local player may watch: living teammates only, nobody in Deathmatch
  dm() { return this.snap?.cfg?.mode === 'dm'; }   // Deathmatch: free-for-all, nobody is a teammate
  inLab() { return this.snap?.cfg?.mode === 'lab'; }   // practice range
  specCandidates() {
    if (this.dm() || this.inLab()) return [];
    return this.snap.players.filter(p => p.alive && p.id !== this.myId && p.team === this.me.team);
  }
  cycleSpec(dir) {
    if (!this.snap || !this.me || this.time - this.deathT < DEATH_HOLD) return;   // (a shot fired too late must not skip my own death)
    const alive = this.specCandidates();
    if (!alive.length) return;
    if (this.mateDeath) { this.specId = this.nearestSpec().id; this.mateDeath = null; return; }   // enough of this body: the nearest teammate
    const i = alive.findIndex(p => p.id === this.specId);
    const n = alive.length;
    this.specId = alive[i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n].id;
  }
  // the planted C4 a dead Terrorist may watch over once the whole team is down
  siteBomb() { return !this.dm() && this.me.team === 'T' && this.snap.bomb && !this.specCandidates().length ? this.snap.bomb : null; }
  // a fixed camera above the bombsite, picked once per bomb: the side and height from which most of the ground around the C4 is in sight
  siteCamera(cam, b) {
    const key = `${b.x},${b.y},${b.z}`;
    if (this.siteView?.key !== key) {
      const tx = b.x, ty = b.y + 0.5, tz = b.z, from = b.y + 1.6;   // (the rays start above the low boxes round a plant spot)
      const sees = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); return !raycast(ax, ay, az, dx / L, dy / L, dz / L, L - 0.1); };
      let best = null;
      for (const el of [0.85, 0.65]) for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, dx = Math.cos(el) * Math.sin(a), dy = Math.sin(el), dz = Math.cos(el) * Math.cos(a);
        const hit = raycast(tx, from, tz, dx, dy, dz, 13), d = hit ? Math.max(0.5, hit.t - 0.4) : 13;
        const x = tx + dx * d, y = from + dy * d, z = tz + dz * d;
        let score = d * 0.4 + (sees(x, y, z, tx, ty, tz) ? 40 : 0);   // (the C4 itself in sight comes first)
        for (const r of [3, 6]) for (let j = 0; j < 8; j++) { const g = j / 8 * Math.PI * 2; if (sees(x, y, z, tx + Math.cos(g) * r, ty + 0.5, tz + Math.sin(g) * r)) score++; }
        if (!best || score > best.score) best = { key, score, x, y, z };
      }
      this.siteView = best;
    }
    const v = this.siteView;
    cam.position.set(v.x, v.y, v.z); cam.lookAt(b.x, b.y + 0.5, b.z);
  }
  nearestSpec() {
    const me = this.players.get(this.mateDeath?.id) || this.me;   // (nearest to the body on the screen)
    let best = null, bd = Infinity;
    for (const p of this.specCandidates()) {
      const d = (p.x - me.x) * (p.x - me.x) + (p.z - me.z) * (p.z - me.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ------------------------------------------------------------------ graphics
  applyResolution() {
    const r = this.renderer, Q = quality();
    const pr = Math.max(0.35, Math.min(window.devicePixelRatio || 1, Q.maxPR) * settings.renderScale * this.dynScale);
    if (Math.abs(r.getPixelRatio() - pr) > 1e-3) r.setPixelRatio(pr);
    const a = viewAspect(), h = window.innerHeight;
    r.setSize(Math.round(h * a), h, false);   // (the page stretches the canvas over the window)
    if (this.camera.aspect !== a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  }
  // (re)apply the quality preset; also used when it is changed mid-match (MSAA excepted)
  applyGraphics(bake = true) {
    const r = this.renderer, Q = quality(), sun = this.world.sun;
    if (this.fx) { this.fx.smokeLow = Q === QUALITY.low; this.fx.setHoleCap(Q.holes || 160); }   // fewer puffs per smoke cloud (new clouds), fewer holes on Low
    this.applyResolution(); setPlayerContrast(settings.playerContrast);
    const type = Q.shadows === 'dynamic' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;   // static map shadows: 4-tap filtering hides the stair-stepped edges for a few % of fill cost
    const recompile = r.shadowMap.enabled !== !!Q.shadows || r.shadowMap.type !== type;
    r.shadowMap.enabled = !!Q.shadows;
    r.shadowMap.type = type;
    r.shadowMap.autoUpdate = false;   // static: baked once (bakeShadows); dynamic: redrawn at Q.shadowHz by render()
    this.shadowT = -1;
    const size = Math.min(Q.shadowSize || 2048, r.capabilities.maxTextureSize);
    if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (this.fx.lightsOn !== Q.lights) this.fx.setLights(Q.lights);
    const vol = Q.vol && Volumetrics.able(r);
    if (!vol) this.fx.setVolumetrics(null);
    else {
      if (!this.fx.vol) this.fx.setVolumetrics(new Volumetrics(r, this.scene, this.fx.scene, sun, { still: this.staticObjs, bodies: () => [...this.models.values()].map(m => m.root), extras: () => { const a = []; for (const b of this.lab?.boards.values() || []) a.push(b.s); return a; } }));
      this.fx.vol.setQuality(...Q.vol);
    }
    this.scene.traverse(o => {
      if (!o.material) return;
      const normals = Q.normals;
      for (const m of [].concat(o.material)) {
        if (m.userData.normalMap === undefined) m.userData.normalMap = m.normalMap || null;
        const nm = normals ? m.userData.normalMap : null;
        if (m.normalMap !== nm) { m.normalMap = nm; m.needsUpdate = true; }
        if (recompile) m.needsUpdate = true;
      }
    });
    if (bake) this.bakeShadows();
  }
  // static shadows: draw the shadow map once with only the map in the scene (players, drops and
  // effects would otherwise leave frozen shadows behind)
  bakeShadows() {
    const r = this.renderer;
    if (!r.shadowMap.enabled || quality().shadows !== 'static') return;
    const hidden = [];
    for (const o of this.scene.children) if (!this.staticObjs.has(o) && o.visible) { o.visible = false; hidden.push(o); }
    r.shadowMap.needsUpdate = true;
    r.clear(); r.render(this.scene, this.camera);
    for (const o of hidden) o.visible = true;
  }
  // dynamic resolution: lower the render scale while the frame rate stays under the display rate and
  // creep back up when there is headroom (stop trying for a while if going up drops frames right away). Two steps down that bring
  // no frames: the processor sets the pace, not the graphics card, so the sharp picture comes back for the next half minute
  autoResolution(fps) {
    if (!settings.dynRes) { if (this.dynScale !== 1) { this.dynScale = 1; this.applyResolution(); } return; }
    if (this.time < 4 || document.hidden) return;   // shaders are still compiling during the first seconds
    const target = Math.min(60, displayHz);
    if (fps < target * 0.88) {
      this.fastN = 0;
      if (++this.slowN >= 2 && this.time > this.noLowerUntil) {
        this.slowN = 0; this.lowFrom ||= { scale: this.dynScale, fps };
        if (this.lowFrom.scale - this.dynScale > 0.15) {
          if (fps < this.lowFrom.fps * 1.08) { this.dynScale = this.lowFrom.scale; this.lowFrom = null; this.noLowerUntil = this.time + 30; this.applyResolution(); return; }
          this.lowFrom = { scale: this.dynScale, fps };
        }
        if (this.dynScale <= 0.5) return;
        if (this.time - this.raisedAt < 5) this.noRaiseUntil = this.time + 60;
        this.dynScale = Math.max(0.5, +(this.dynScale - 0.1).toFixed(2)); this.applyResolution();
      }
    } else {
      this.slowN = 0; this.lowFrom = null;
      if (fps >= target * 0.97 && ++this.fastN >= 16 && this.dynScale < 1 && this.time > this.noRaiseUntil) {
        this.fastN = 0; this.raisedAt = this.time;
        this.dynScale = Math.min(1, +(this.dynScale + 0.05).toFixed(2)); this.applyResolution();
      }
    }
  }

  // one-time hint (never an automatic preset change): frames have stayed well under the target for ~8 s with the render
  // scale already at its floor (or dynamic resolution off), on Medium / High
  slowHint(fps) {
    if (!Game.slowJsTold && !settings.slowJsOk && this.time > 6 && !document.hidden && !this.ui && interpreted()) {   // (once per visit)
      Game.slowJsTold = true; this.hud.notice(SLOW_JS, this.time, 8); this.hud.chat(`<i style="color:#f0c674">${SLOW_JS} ${SLOW_JS_FIX}</i>`);
    }
    if (settings.slowHintShown || settings.quality === 'low' || this.time < 10 || document.hidden || this.ui) { this.slowSec = 0; return; }
    const target = Math.min(60, displayHz);
    const floor = !settings.dynRes || this.dynScale <= 0.5 + 1e-6 || this.time < this.noLowerUntil;
    this.slowSec = fps < target * 0.75 && floor ? this.slowSec + 0.5 : Math.max(0, this.slowSec - 1);
    if (this.slowSec < 8) return;
    settings.slowHintShown = true; saveSettings();
    const msg = 'Your PC is struggling with this graphics preset. Switch to Low? (Esc → Settings → Quality)';
    this.hud.notice(msg, this.time, 8);
    this.hud.chat(`<i style="color:#f0c674">${msg}</i>`);
  }

  // ------------------------------------------------------------------ main loop
  frame(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this.frame(t));
    this.frameN++;
    // cap at 60 fps on high-refresh screens (default; settings.fpsCap 'display' draws every animation frame): skip animation
    // frames that come too early (wall clock, since the rAF timestamp does not always advance on frames that draw nothing)
    const FRAME = 1000 / 60, wall = performance.now(), since = wall - (this.capT ?? -1e9);
    if (settings.fpsCap !== 'display') {
      if (since < FRAME - 1) return;
      this.capT = since < FRAME * 2 ? this.capT + FRAME : wall;
    }
    const real = Math.max(0, Math.min(0.25, (now - this.last) / 1000));   // rAF time can be slightly behind performance.now()
    const dt = real * (this.conn.rate ?? 1);   // (offline on a machine too slow to simulate in real time: everything slows down together)
    this.last = now; this.time += dt;
    // frame rate from the wall clock (dt is clamped, so summing it would read 20 fps on a slow machine)
    this.fpsN++; this.fpsT ??= wall;
    if (wall - this.fpsT > 500) {
      const fps = this.fpsN * 1000 / (wall - this.fpsT);
      this.autoResolution(fps);
      this.slowHint(fps);
      showStats(Math.round(fps), this.conn.stats ? this.conn.stats() : { local: true }, settings.renderScale * this.dynScale);
      this.fpsT = wall; this.fpsN = 0;
    }

    for (const m of this.conn.poll(real)) {
      if (m.t === 'ev') for (const e of m.list) this.onEvent(e);
      else if (m.t === 'snap') this.onSnap(m);
      else if (m.t === 'disconnected') { this.hud.center('Disconnected from server', 5, this.time); setTimeout(() => this.exit(), 2500); this.running = false; return; }
    }
    if (!this.snap || !this.me) { this.render(); return; }
    if (this.startInspector && this.me.alive) { this.startInspector = false; this.inspector.enable(true); }
    if (this.inspector.on) {
      // free camera: the player stands still, the world keeps simulating
      this.sendInput();
      this.updateWorldObjects(dt);
      this.inspector.update(dt);
      this.hud.crosshair(0, true);
      this.clearSpecView();
      this.fx.overlayFull = false;   // no smoke overlay in the free camera: draw the puffs
      this.fx.update(dt, this.camera, this.inspector.top ? this.inspector.topCam : this.camera);
      this.render();
      this.mouseDX = 0; this.mouseDY = 0;
      return;
    }
    this.updateLocal(dt);
    this.sendInput();
    this.updateWorldObjects(dt);
    this.updateCamera(dt);
    this.updateHud(dt);
    this.fx.update(dt, this.camera);
    this.camera.updateMatrixWorld();
    this.updateNameTags(this.camera);   // last: after everything that moves the camera (the view model's dip too)
    this.render();
    this.mouseDX = 0; this.mouseDY = 0;
  }

  render() {
    const r = this.renderer, Q = quality();
    // dynamic shadows: the shadow map is redrawn Q.shadowHz times a second (the light and every caster's shape stay the same
    // between redraws; a moving player's shadow steps at that rate), not on every frame
    if (r.shadowMap.enabled && Q.shadows === 'dynamic') {
      const dt = this.time - this.shadowT;
      if (this.shadowT < 0 || dt < 0 || dt >= 1 / (Q.shadowHz || 60) - 1e-3) { r.shadowMap.needsUpdate = true; this.shadowT = this.time; }
    }
    const insp = this.inspector.on, cam = insp && this.inspector.top ? this.inspector.topCam : this.camera, vol = this.fx.vol;
    vol?.prepare(cam, this.fx.overlayFull && !insp);
    r.clear();
    r.render(this.scene, cam);
    vol?.finish();
    if (((this.me && this.me.alive && this.scopeLevel === 0) || this.specVM) && !insp) {
      r.clearDepth();
      r.render(this.vm.scene, this.vm.camera);
    }
    if (this.smokeK > 0 && !insp) {
      this.smokeQuad.material.opacity = this.smokeK; r.render(this.smokeQuad, this.smokeCam);
    }
    // flashbang afterimage: grab this frame while the drawing buffer is still valid
    if (this.captureFlash) {
      this.captureFlash = false;
      const c = this.flashCtx.canvas;
      c.width = Math.round(innerWidth / 2); c.height = Math.round(innerHeight / 2);
      try { this.flashCtx.drawImage(this.canvas, 0, 0, c.width, c.height); } catch { /* ignore */ }
    }
  }

  // I spawned: the death view is over. Deathmatch counts damage per life, and leaves the panel of the last one up a moment
  newLife() {
    if (this.dm()) {
      if (this.deathInfo) { this.hud.deathPanel(this.deathPanel()); this.panelUntil = this.time + DM_PANEL; }
      this.dmgGiven.clear(); this.dmgTaken.clear();
    } else {
      this.panelUntil = 0; this.hud.deathPanel(null);
      if (this.inLab()) { this.dmgGiven.clear(); this.dmgTaken.clear(); }   // (one endless round: per life as well)
    }
    this.deathInfo = null; this.mateDeath = null; this.panelDirty = false;
  }

  // What is broken on the map (a bit per thing): the walls of the prediction and the picture. burst: the thing that breaks right now
  breakUp(mask, burst = 0, dir = null) {
    setBroken(mask);
    if (!this.world.setBroken(mask, burst, dir)) return;
    this.bakeShadows();
    if (!burst) return;
    const b = BREAKS[burst - 1], mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
    this.fx.breakUp(b, dir || [1, 0, 0]);
    for (const [t, rate, vol] of [[0, 0.7, 1.6], [0.06, 0.55, 1.4], [0.42, 0.8, 1], [0.55, 0.62, 1.1], [0.7, 0.95, 0.6]]) this.sfx.play('impact.' + b.kind, mid, vol, { t, rate, vary: 0.06 });
  }
  onSnap(s) {
    if (BREAKS.length) this.breakUp(s.br || 0);
    this.snap = s; this.hud.lab = s.cfg?.mode === 'lab';
    this.players = new Map(s.players.map(p => [p.id, p]));
    this.deadNow.clear();
    const me = this.me = this.players.get(this.myId);
    if (!me) return;
    if (me.team !== this.myTeam) {
      this.myTeam = me.team;
      for (const m of this.models.values()) { this.scene.remove(m.root); m.dispose(); }
      this.models.clear();
    }
    if (me.ss !== this.ss) {
      this.ss = me.ss;
      this.newLife();
      Object.assign(this.body, { x: me.x, y: me.y, z: me.z, vx: 0, vy: 0, vz: 0, onGround: true });
      this.viewY = me.y;
      this.yaw = me.yaw; this.pitch = 0; this.punchP = 0; this.punchY = 0; this.shotInacc = 0; this.recP = this.recY = 0; this.jolt.fill(0);
      this.slot = me.slot; this.scopeLevel = 0; this.rezoom = 0; this.specId = 0; this.vm.id = null; this.vm.fullDraw = true;   // fresh view model on every spawn: the whole draw
      this.hitP = this.hitY = 0; this.tagUntil = 0; this.body.stam = 0;   // like the sim's spawn()
    }
    if (this.slot === 4 && !this.ownedNades().includes(this.nadeSel)) this.nadeSel = this.ownedNades().includes(me.ng) ? me.ng : this.ownedNades()[0];
    if (!this.hasSlot(this.slot)) { this.slot = me.slot; this.scopeLevel = 0; }
    const pickup = this.pendingPickup;
    this.pendingPickup = null;
    if (pickup) {
      const p = this.players.get(pickup.id);
      const activeSlot = pickup.id === this.myId ? this.slot : p?.slot;
      if (p?.alive && p.ss === pickup.ss && activeSlot === pickup.slot &&
          p['i' + activeSlot]?.[0] === pickup.w && (p.id === this.myId || p.id === this.specViewId)) {
        this.vm.setWeapon(pickup.w, p.team, true, p.id === this.myId ? settings.skins[pickup.w] : p.sk);
      }
    }
  }

  inSite() { return siteAt(this.body.x, this.body.y, this.body.z); }
  bombDist() { const b = this.snap.bomb; return b ? Math.hypot(b.x - this.body.x, b.y - this.body.y, b.z - this.body.z) : Infinity; }
  // holding the defuse (the sim's rule: E held by a CT at the planted bomb, on the ground / already the defuser): the sim ignores fire, throws and new reloads, so
  // the client does not start them either (no pin / reload / swing animation, no sound, no counter); inspecting, switching and dropping are not affected
  defuseLocked() {
    const s = this.snap, me = this.me;
    if (!BOT_TUNING.defuseLock || !this.useHeld || !me || !me.alive || me.team !== 'CT' || !s || !s.bomb || s.bomb.st !== 'planted') return false;
    return s.bomb.def === me.id || (!s.bomb.def && this.bombDist() < 1.8 && this.body.onGround);   // (a second CT beside the defuser is not locked: the sim only locks the defuser)
  }

  // mirror of the sim's plantFireGuard (sim.js updateWeapon / update): a fire button that is held when a plant / defuse lock ends or is cancelled (carried in, or pressed during the
  // lock) fires nothing until it is released and pressed again. The server does the real work (no shot / swing / throw event exists, so no sound, muzzle, recoil or counter);
  // the client only keeps the grenade "primed" pose off meanwhile. fGuard: guarded now; fgLock: the lock was on last frame
  updateFireGuard(locked) {
    const held = this.fireHeld || this.altHeld;
    if (!BOT_TUNING.plantFireGuard) { this.fGuard = false; this.fgLock = locked; return; }
    if (!locked && this.fgLock && held) this.fGuard = true;
    if (!held) this.fGuard = false;
    this.fgLock = locked;
  }

  updateLocal(dt) {
    const me = this.me, s = this.snap, b = this.body;
    const wid = this.curWeapon(), W = WEAPONS[wid];
    // crouched where the head would hit a roof slab on standing up: stay crouched until there is room (physics.js canStand)
    // (the plant predicate = the sim's updatePlant start rule: C4 out, fire held, in a site, on the ground, live; plantCrouch: the sim keeps the planter crouched for the whole
    // plant, so the body / eye / hitbox here are crouched too, whatever the keys say; the stance follows the keys again the frame the plant ends)
    const planting = wid === 'c4' && this.fireHeld && this.inSite() && s.phase === 'live' && b.onGround;
    const held = (k) => !this.ui && this.keys.has(k);
    const crouch = held('KeyC') || held('ControlLeft') || held('ControlRight') || (this.crouch && !canStand(b.x, b.z, b.y, b.onGround)) || (planting && BOT_TUNING.plantCrouch);
    const walk = held('ShiftLeft') || held('ShiftRight');
    this.crouch = crouch; this.walk = walk;
    const defusing = this.useHeld && me.team === 'CT' && s.bomb && s.bomb.st === 'planted' && this.bombDist() < 1.8;
    this.updateFireGuard(planting || this.defuseLocked());
    const canMove = me.alive && s.phase !== 'freeze' && !planting && !defusing;
    let wx = 0, wz = 0;
    if (canMove && !this.ui) {
      const f = (held('KeyW') ? 1 : 0) - (held('KeyS') ? 1 : 0);
      const rt = (held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0);
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      wx = -sy * f + cy * rt; wz = -cy * f - sy * rt;
      const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
    }
    const speed = moveSpeed(W, this.scopeLevel > 0) * (crouch ? (b.onGround ? PHYS.crouchMul : PHYS.walkMul) : walk ? PHYS.walkMul : 1) * tagMul(this.tagUntil - this.time);
    const jump = this.jumpQueued && canMove && b.onGround;
    this.jumpQueued = false;
    b.crouch = crouch;   // (head height for the roof slabs, as the sim uses p.crouch)
    if (me.alive) {
      // fixed sub-steps for consistent physics
      let rem = dt;
      const bodies = this.otherBodies();   // (player collision: the other living players where we see them)
      while (rem > 1e-4) { const st = Math.min(rem, 1 / 120); moveBody(b, { x: wx, z: wz, speed: wx || wz ? speed : 0, jump: jump && rem === dt }, st); pushOutOfBodies(b, bodies); rem -= st; if (b.landed > 6) this.sfx.land(null, floorSurfaceAt(b.x, b.z, b.y)); }
      const hs = Math.hypot(b.vx, b.vz);
      if (b.onGround && hs > 3.4 * MOVE && !crouch) { this.stepAcc += hs * dt; if (this.stepAcc > STRIDE) { this.stepAcc %= STRIDE; this.sfx.step(null, 0.18, floorSurfaceAt(b.x, b.z, b.y)); } }
    }
    // the stance seen and hit: a crouch begun in the air keeps it standing (this.crouch / b.crouch stay the physical one)
    this.low = crouch && !tucked(b);
    // eye height & step smoothing
    this.eye += (eyeHeight(this.low) - this.eye) * Math.min(1, dt * 12);
    if (!b.onGround) this.eye = Math.min(this.eye, Math.max(PHYS.eyeCrouch, ceilingAt(b.x, b.z, b.y) - b.y - 0.15));   // never through a lintel / roof
    if (this.landDip) { this.landDip *= Math.exp(-dt * 6); if (this.landDip < 0.002) this.landDip = 0; }
    // (the view only: a step up eases in, and so does a grounded step down of at most stepH, e.g. the risers of the Lower Tunnels
    // stairs; a drop off a ledge (airborne) still follows the body at once)
    const dv = b.y - this.viewY;
    if (b.onGround && (dv > 0 ? dv < 1.2 : -dv <= PHYS.stepH * MOVE)) this.viewY += dv * Math.min(1, dt * 16 * MOVE);   // (steps come MOVE times as fast: without it the view snaps down on stairs)
    else this.viewY = b.y;
    // recoil recovery mirrors the sim
    if (this.time - this.lastShotT > punchRecoverAfter(W)) { const k = Math.exp(-dt * 7); this.punchP *= k; this.punchY *= k; }
    if (this.hitP || this.hitY) { const k = Math.exp(-dt * HIT_PUNCH.back); this.hitP *= k; this.hitY *= k; if (Math.abs(this.hitP) + Math.abs(this.hitY) < 0.05) this.hitP = this.hitY = 0; }
    { const k = 1 - Math.exp(-dt * 60); this.recP += (this.punchP * VIEW_PUNCH - this.recP) * k; this.recY += (this.punchY * VIEW_PUNCH - this.recY) * k; }
    this.stepJolt(dt);
    if (W.inacc) this.shotInacc *= Math.exp(-dt / W.inacc.recover);
    const busy = this.scopeBusy();   // (asked every frame: it also notices a new gun in the hands)
    if (busy && this.scopeLevel > 0) this.scopeLevel = 0;
    if (this.rezoom && this.time >= this.rezoomAt && !busy) { if (WEAPONS[wid].scope && me.alive) this.scopeLevel = this.rezoom; this.rezoom = 0; }
    if (!me.alive) this.scopeLevel = 0;
  }

  // a shot jolts the view: up, a little to a random side and a touch of roll; on the screen a zoomed view jolts as much as an
  // open one, half as much through a rifle's sight. Only the picture moves (weapons.js viewJolt)
  addJolt(id, first, scoped) {
    const W = WEAPONS[id], z = Math.tan(this.camera.fov / 2 * DEG) / Math.tan(BASE_VFOV / 2 * DEG), a = viewJolt(id, first) * Math.min(1, z) * (scoped && W.sight ? 0.5 : 1) * 2 * JOLT_W, j = this.jolt;
    const side = W.type === 'pistol' ? 0.5 : 1;   // (a pistol kicks mostly straight up: random yaw and roll on every shot read as shaking)
    j[3] += a; j[4] += side * a * (0.2 + 0.4 * Math.random()) * (Math.random() < 0.5 ? -1 : 1); j[5] += side * a * (0.3 + 0.5 * Math.random()) * (Math.random() < 0.5 ? -1 : 1);
  }
  stepJolt(dt) {
    const j = this.jolt;
    if (!j[3] && !j[4] && !j[5] && !j[0]) return;
    for (let t = Math.min(dt, 0.1); t > 0; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      for (let i = 0; i < 3; i++) { j[i + 3] += (-JOLT_W * JOLT_W * j[i] - 2 * JOLT_Z * JOLT_W * j[i + 3]) * h; j[i] += j[i + 3] * h; }
    }
    if (Math.abs(j[0]) + Math.abs(j[1]) + Math.abs(j[2]) < 0.002 && Math.abs(j[3]) + Math.abs(j[4]) + Math.abs(j[5]) < 0.05) j.fill(0);
  }

  // the other living players as collision bodies, at the positions their models are drawn (what we walk into)
  otherBodies() {
    const out = [], s = this.snap;
    if (!s) return out;
    for (const p of s.players) {
      if (!p.alive || p.id === this.myId) continue;
      const m = this.models.get(p.id), r = m && m.root.position;
      out.push(r ? { x: r.x, y: r.y, z: r.z, crouch: !!p.crouch } : { x: p.x, y: p.y, z: p.z, crouch: !!p.crouch });
    }
    return out;
  }

  sendInput() {
    if (!this.conn.local && this.time - this.lastSend < 1 / 61) return;
    this.lastSend = this.time;
    const b = this.body;
    this.conn.send({
      t: 'in', p: [r2(b.x), r2(b.y), r2(b.z)], v: [r2(b.vx), r2(b.vy), r2(b.vz)], g: b.onGround,
      yaw: r3(this.yaw), pitch: r3(this.pitch), c: this.low, w: this.walk,
      f: this.fireHeld && !this.ui, a: this.altHeld && !this.ui, nt: this.nadeSel, fs: this.fs, as: this.as, rs: this.rs, sl: this.slot, sc: this.scopeLevel > 0,
      u: this.useHeld && !this.ui, ds: this.ds, us: this.us, ss: this.ss,
      ct: Math.round(performance.now()),   // when this position was sampled (LAN: lets the others interpolate it on time)
      vt: this.conn.renderTime ? this.conn.renderTime() : undefined,   // LAN: when the others were drawn (lag compensation)
    });
  }

  // ------------------------------------------------------------------ world objects
  // another player's reload has got to a stage (models.js cues): heard where they stand, the used magazine falls
  reloadCue(id, name) {
    if (id === this.myId || id === this.specViewId) return;   // (the view model plays these)
    const p = this.players.get(id), pos = this.posOf(id); if (!p || !p.alive) return;
    if (name === 'dropmag') this.fx.dropMag(new THREE.Vector3(pos[0], pos[1] - 0.4, pos[2])); else this.sfx.reloadAt(name, pos, p.w);
  }
  updateWorldObjects(dt) {
    this.world.update?.(dt);
    const s = this.snap, me = this.me;
    const seen = this.seen; seen.clear();
    for (const p of s.players) {
      seen.add(p.id);
      let m = this.models.get(p.id);
      if (!m || m.team !== p.team) {
        if (m) { this.scene.remove(m.root); m.dispose(); }
        m = new PlayerModel(p.team, p.name);
        m.root.position.set(p.x, p.y, p.z);
        this.models.set(p.id, m); this.scene.add(m.root);
        m.stepAcc = 0;
        m.cue = (name) => this.reloadCue(p.id, name);
      }
      const isMe = p.id === this.myId;
      m.root.visible = (!isMe || !p.alive) && (p.id !== this.specViewId || !p.alive);   // the model we look through is hidden
      // LAN: living remote players come from the connection's jitter buffer (interpolated a little in the past);
      // offline (and as a fallback) the model eases towards the latest snapshot
      const iv = !isMe && p.alive && this.conn.view ? this.conn.view.sample(p.id) : null;
      if (iv) { m.root.position.set(iv.x, iv.y, iv.z); m.root.rotation.y = iv.yaw; }
      else {
        // the easing trails a runner by its time constant: aim ahead by it, so the drawn body and the (thin) hitbox stay together
        const lead = !p.alive || isMe ? 0 : dt > 1e-4 ? dt / Math.expm1(dt * 18) : 1 / 18;
        const tgt = this.tmpV.set(p.x + p.vx * lead, p.y, p.z + p.vz * lead);
        const dist = m.root.position.distanceTo(tgt);
        if (dist > 4 || isMe) m.root.position.copy(tgt);
        else {
          const y = m.root.position.y;
          m.root.position.lerp(tgt, 1 - Math.exp(-dt * 18));
          m.root.position.y = y + (p.y - y) * (1 - Math.exp(-dt * 30));   // (no lead for the height, steps and landings would overshoot: a faster easing)
        }
        if (p.alive) m.root.rotation.y += wrapAngle(p.yaw - m.root.rotation.y) * Math.min(1, dt * 18);
      }
      const speed = Math.hypot(p.vx, p.vz);
      // LAN: the server's (lag-compensated) hitbox switches between standing and crouched at once; the remote model's
      // crouch blend runs fast and starts a little early (history just ahead of the render time) so it is about half-way
      // when the hitbox switches: the visible head is off the hittable one for ~15 ms (one frame) instead of ~70 ms
      const ca = iv ? this.conn.view.crouchAt(p.id, 0.008) : null;
      if (ca != null) m.cr += ((ca ? 1 : 0) - m.cr) * Math.min(1, dt * 30);
      m.setWeapon(weaponModel(p.w, p.kn), p.sk); m.setSafe(p.alive && p.im > 0);
      m.update(dt, { speed, crouch: ca != null ? ca : p.crouch, pitch: iv ? iv.pitch : p.pitch, alive: p.alive, c4: p.c4, y: iv ? iv.y : p.y, reload: p.rl, empty: p.mag <= 0, dry: !!p.re, shells: p.rn, primed: p.pr, hp: p.hp });
      if (!isMe && p.alive && speed > 3.4 * MOVE && !p.crouch) {
        m.stepAcc += speed * dt;
        if (m.stepAcc > STRIDE) { m.stepAcc %= STRIDE; this.sfx.step([p.x, p.y + 0.1, p.z], 0.55, floorSurfaceAt(p.x, p.z, p.y), p.team === me.team); }
      }
    }
    for (const [id, m] of this.models) if (!seen.has(id)) { this.scene.remove(m.root); m.dispose(); this.models.delete(id); }

    // dropped weapons
    const dseen = this.dseen; dseen.clear();
    for (const d of s.drops) {
      dseen.add(d.id);
      let mesh = this.dropMeshes.get(d.id);
      if (!mesh) {
        mesh = paintGun(gunInstance(d.w), d.sk);
        if (d.kind === 'nade') mesh.scale.setScalar(1.3);   // (as big as in flight: easier to spot)
        const b = this.dropBox(d.w);
        mesh.userData.mid = (b.min.z + b.max.z) / 2 * mesh.scale.z;   // its middle lies on (x, z), where the sim aims E
        this.scene.add(mesh); this.dropMeshes.set(d.id, mesh);
      }
      const U = mesh.userData;
      if (U.x !== d.x || U.z !== d.z || (d.ft && U.t0 !== d.t0)) {   // new on the floor, or thrown again by an HE
        U.x = d.x; U.z = d.z; U.t0 = d.ft ? d.t0 : U.t0;
        const yaw = dropYaw(d.id), roll = d.kind === 'gun' || d.kind === 'nade' ? Math.PI / 2 : 0;   // guns and grenades lie on their side, the C4 and the kit flat
        U.yaw = yaw; mesh.rotation.set(0, yaw, roll);
        U.lie = d.kind === 'gun' ? this.dropLie(d, yaw) : null;
        U.fly = d.ft ? { t: Math.max(0, s.time - d.t0), T: d.ft, x: d.fx, y: d.fy, z: d.fz, yaw, roll } : null;
      }
      const lie = U.lie, rest = d.y + (d.kind === 'c4' ? 0.04 : d.kind === 'kit' ? 0.025 : d.kind === 'nade' ? 0.045 : 0.05) + (lie ? lie.up : 0), F = U.fly;
      const put = (x, y, z, yaw) => mesh.position.set(x - Math.sin(yaw) * U.mid, y, z - Math.cos(yaw) * U.mid);
      if (!F) { put(d.x, rest, d.z, U.yaw); if (lie && lie.tilt) { mesh.quaternion.premultiply(lie.tilt); lie.tilt = null; } continue; }
      // thrown (from the hands, or by a blast): an arc to the resting spot with one tumble, ending in the resting pose
      F.t += dt;
      const k = Math.min(1, F.t / F.T), u = 1 - k;
      put(F.x + (d.x - F.x) * k, F.y + (rest - F.y) * k + PHYS.gravity * F.T * F.T / 2 * k * u, F.z + (d.z - F.z) * k, F.yaw + u * 3);
      mesh.rotation.set(u * Math.PI * 2, F.yaw + u * 3, F.roll);
      if (k >= 1) U.fly = null;
    }
    for (const [id, m] of this.dropMeshes) if (!dseen.has(id)) { this.scene.remove(m); this.dropMeshes.delete(id); }

    // grenades in flight, smoke clouds, fires
    const nseen = this.nseen; nseen.clear();
    for (const g of s.nades || []) {
      nseen.add(g.id);
      let mesh = this.nadeMeshes.get(g.id);
      if (!mesh) {
        mesh = gunInstance(g.w); mesh.scale.setScalar(1.3);
        if (mesh.userData.pin) mesh.userData.pin.visible = false;   // the pin was pulled before the throw
        mesh.position.set(g.x, g.y, g.z);
        this.scene.add(mesh); this.nadeMeshes.set(g.id, mesh);
      }
      mesh.position.lerp(this.tmpV.set(g.x, g.y, g.z), 1 - Math.exp(-dt * 30));
      const spd = Math.hypot(g.vx, g.vy, g.vz);
      mesh.rotation.x += spd * dt * 2; mesh.rotation.z += spd * dt;
      if (g.w === 'molotov' && this.time >= (mesh.userData.nextEmber || 0)) {
        mesh.userData.nextEmber = this.time + 0.055;
        this.fx.fireTrail(mesh.position);
      }
    }
    for (const [id, m] of this.nadeMeshes) if (!nseen.has(id)) { this.scene.remove(m); this.nadeMeshes.delete(id); }
    this.fx.syncSmokes(s.smokes || [], dt);
    this.fx.syncFires(s.fires || [], dt);
    if (s.fires && s.fires.length && this.time > this.nextCrackle) {
      this.nextCrackle = this.time + 0.8 + Math.random() * 0.15;
      let f = null, nearest = 44;
      for (const item of s.fires) {
        const c = this.camera.position, d = Math.hypot(item.x - c.x, item.y - c.y, item.z - c.z);
        if (d < nearest) { f = item; nearest = d; }
      }
      if (f) this.sfx.fireCrackle([f.x, f.y + 0.3, f.z]);
    }

    // planted bomb
    const b = s.bomb;
    if (b && b.st !== 'done') {
      if (!this.bombMesh) {
        this.bombMesh = gunInstance('c4');
        // the blinking LED sits on the model's indicator (guns/c4.js userData.led / ledR)
        const bu = this.bombMesh.userData;
        this.bombLed = new THREE.Mesh(new THREE.SphereGeometry(bu.ledR || 0.018, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2020' }));
        this.bombLed.position.fromArray(bu.led || [-0.04, 0.06, 0.06]);
        this.bombMesh.add(this.bombLed);
        this.bombMesh.rotation.y = Math.random() * 6.28;
        this.scene.add(this.bombMesh);
      }
      this.bombMesh.position.set(b.x, b.y + 0.04, b.z);
      const urgent = b.left <= 10;
      const interval = urgent ? 0.25 : b.left <= 20 ? 0.5 : 1;
      // Align the beats to the fuse so the pace changes on 20 and 10 and late frames never pile up beeps.
      const beatAt = Math.ceil(b.left / interval) * interval;
      if (s.phase === 'live' && b.left > 0 && beatAt < this.lastBombBeep) {
        this.lastBombBeep = beatAt;
        this.sfx.beep([b.x, b.y + 0.3, b.z], urgent);
        this.bombLed.visible = true; this.ledOff = this.time + 0.08;
      }
      if (this.time > this.ledOff) this.bombLed.visible = false;
    } else if (this.bombMesh && !b) { this.scene.remove(this.bombMesh); this.bombMesh = null; }

    // who can my team see (for radar)
    if (this.time > this.nextVis) {
      this.nextVis = this.time + 0.2;
      this.visibleEnemies.clear();
      const eyes = s.players.filter(p => p.alive && (this.dm() ? p.id === this.myId : p.team === me.team));
      // the planted bomb only shows on a CT's radar once someone on the team has seen it
      if (!(s.bomb && s.bomb.st === 'planted')) this.bombSpotted = false;
      else if (me.team !== 'CT') this.bombSpotted = true;
      else if (!this.bombSpotted) {
        const bp = [s.bomb.x, s.bomb.y + 0.15, s.bomb.z];
        this.bombSpotted = eyes.some(p => {
          const a = [p.x, p.y + PHYS.eyeStand, p.z], dx = bp[0] - a[0], dy = bp[1] - a[1], dz = bp[2] - a[2], d = Math.hypot(dx, dy, dz);
          return d < 25 * LEGACY_GROW && !raycast(a[0], a[1], a[2], dx / d, dy / d, dz / d, d);
        });
      }
      this.hud.bombSpotted = this.bombSpotted;
      for (const q of s.players) {
        if (!q.alive || (this.dm() ? q.id === this.myId : q.team === me.team)) continue;
        for (const p of eyes) {
          const a = [p.x, p.y + PHYS.eyeStand, p.z], bq = [q.x, q.y + PHYS.eyeStand * 0.8, q.z];
          const dx = bq[0] - a[0], dy = bq[1] - a[1], dz = bq[2] - a[2], d = Math.hypot(dx, dy, dz);
          if (raycast(a[0], a[1], a[2], dx / d, dy / d, dz / d, d)) continue;
          if ((s.smokes || []).some(k => smokeSolid(k.age, k.left) && smokeSegBlocks(a, bq, k))) continue;
          this.visibleEnemies.add(q.id); break;
        }
      }
      this.trackC4(s, me, eyes);
    }
  }

  // CT radar: where the team last saw the C4 (carried, dropped or planted). Shown solid while seen,
  // fades after 3 s out of sight; cleared once a CT looks at the last-known spot and it is gone.
  trackC4(s, me, eyes) {
    if (me.team !== 'CT' || s.phase === 'freeze') { this.c4Seen = null; this.hud.c4Seen = null; return; }
    const planted = s.bomb && s.bomb.st === 'planted';
    const sees = (x, y, z) => eyes.some(p => {
      const a = [p.x, p.y + PHYS.eyeStand, p.z], b = [x, y, z], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz);
      return d < 25 * LEGACY_GROW && !raycast(a[0], a[1], a[2], dx / d, dy / d, dz / d, d) && !(s.smokes || []).some(k => smokeSolid(k.age, k.left) && smokeSegBlocks(a, b, k));
    });
    let pos = null;
    if (planted) { if (sees(s.bomb.x, s.bomb.y + 0.15, s.bomb.z)) pos = s.bomb; }
    else {
      const carrier = s.players.find(p => p.alive && p.c4);
      if (carrier) { if (this.visibleEnemies.has(carrier.id)) pos = carrier; }
      else for (const d of s.drops) if (d.kind === 'c4' && sees(d.x, d.y + 0.15, d.z)) { pos = d; break; }
    }
    if (pos) this.c4Seen = { x: pos.x, y: pos.y ?? 0, z: pos.z, planted: !!planted, t: this.time };
    else if (this.c4Seen && (this.c4Seen.planted !== !!planted ||
      this.time - this.c4Seen.t > 1 && sees(this.c4Seen.x, this.c4Seen.y + 0.15, this.c4Seen.z))) this.c4Seen = null;
    this.hud.c4Seen = this.c4Seen ? { ...this.c4Seen, at: performance.now() - (this.time - this.c4Seen.t) * 1000 } : null;
  }

  // stop looking through another player (respawn, free camera): show their model again, drop the spectator view model
  clearSpecView() {
    if (this.specViewId) { const pm = this.models.get(this.specViewId); if (pm) pm.root.visible = true; this.specViewId = 0; this.vm.id = null; this.specJoin = false; }
    this.specVM = false; this.specScope = null;
  }
  updateCamera(dt) {
    const me = this.me, cam = this.camera;
    const wid = this.curWeapon(), W = WEAPONS[wid];
    let fov = hipVFov();
    let body = null;   // the death on the screen (deathInfo / mateDeath)
    let fp = null;   // player whose first-person view we are showing
    this.rvT = null;   // player the radar follows while dead
    if (me.alive) {
      cam.position.set(this.body.x, this.viewY + this.eye - this.landDip, this.body.z);
      cam.rotation.set(this.pitch + (this.recP + this.hitP + this.jolt[0]) * DEG, this.yaw - (this.recY + this.hitY + this.jolt[1]) * DEG, this.jolt[2] * DEG);   // half the recoil, the whole hit flinch, the jolt
      if (this.scopeLevel > 0 && W.zoom) fov = zoomVFov(W.zoom[this.scopeLevel - 1]);
      this.hud.spectate(null);
    } else {
      const since = this.time - this.deathT;
      let target = null;
      // the body on the screen: a watched teammate who has just died, else my own. With nobody left to watch it stays there
      const moveOn = since >= DEATH_HOLD, mate = this.mateDeath && this.players.get(this.mateDeath.id);
      const hold = mate && (this.time - this.mateDeath.t < DEATH_HOLD || !this.specCandidates().length && !this.siteBomb());
      if (moveOn && !hold && !this.dm() && !this.inLab()) {
        target = this.players.get(this.specId);
        if (!target || !target.alive || target.id === this.myId || target.team !== me.team) {
          target = this.nearestSpec();
          this.specId = target ? target.id : 0; this.mateDeath = null;
        }
      }
      if (target) {
        const m = this.models.get(target.id);
        this.rvT = target; this.rvX = m ? m.root.position.x : target.x; this.rvZ = m ? m.root.position.z : target.z; this.rvYaw = m ? m.root.rotation.y : target.yaw;
        const tw = WEAPONS[target.w], tname = tw ? tw.name : target.w;
        if (this.specChase) {
          const pos = m ? m.root.position : this.tmpV.set(target.x, target.y, target.z);
          const eyeP = this.tmpV2.set(pos.x, pos.y + (target.crouch ? 1.2 : 1.65), pos.z);
          const yaw = target.yaw, pitch = target.pitch * 0.7;
          const dir = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
          const hit = raycast(eyeP.x, eyeP.y, eyeP.z, dir[0], dir[1], dir[2], 3);
          const d = hit ? Math.max(0.3, hit.t - 0.3) : 3;
          cam.position.set(eyeP.x + dir[0] * d, eyeP.y + dir[1] * d + 0.2, eyeP.z + dir[2] * d);
          cam.rotation.set(pitch, yaw, 0);
        } else {
          fp = target;
          if (this.specViewId !== target.id) {   // new target: snap the smoothed view state
            this.specPitch = this.specPitchPrev = target.pitch; this.specEye = eyeHeight(target.crouch);
            this.specYawPrev = m ? m.root.rotation.y : target.yaw;
          }
          this.specPitch += (target.pitch - this.specPitch) * Math.min(1, dt * 20);
          this.specEye += (eyeHeight(target.crouch) - this.specEye) * Math.min(1, dt * 12);
          const yaw = m ? m.root.rotation.y : target.yaw;
          if (m) cam.position.set(m.root.position.x, m.root.position.y + this.specEye, m.root.position.z);
          else cam.position.set(target.x, target.y + this.specEye, target.z);
          cam.rotation.set(this.specPitch + this.jolt[0] * DEG, yaw - this.jolt[1] * DEG, this.jolt[2] * DEG);
        }
        this.hud.spectate(`Spectating ${target.name}  ·  ${target.hp} HP  ·  ${tname}`, target.team, `${this.specCandidates().length > 1 ? 'LMB / RMB  next player  ·  ' : ''}Space  ${this.specChase ? 'first person' : 'third person'}`);
      } else if (hold) {
        this.rvT = mate; this.rvX = mate.x; this.rvZ = mate.z; this.rvYaw = 0;
        this.deathCamera(cam, this.time - this.mateDeath.t, mate, this.mateDeath); body = this.mateDeath;
        this.hud.spectate(this.mateDeath.text, mate.team);
      } else if (moveOn && this.siteBomb()) {
        this.siteCamera(cam, this.snap.bomb);
        this.hud.spectate(`Bombsite ${this.snap.bomb.site}${this.snap.bomb.st === 'planted' ? '  ·  C4 planted' : ''}`);
      } else {
        this.deathCamera(cam, since); body = this.deathInfo;
        this.hud.spectate(this.dm() || this.inLab() ? 'Respawning…' : since < DEATH_HOLD || !this.snap.round ? null : this.specCandidates().length || this.siteBomb() ? null : 'No one to spectate');
      }
    }
    // the line from the body towards the shooter, while the camera is on the body
    const from = body?.from;
    if (this.deathRay) this.deathRay.visible = !!from;
    this.hud.deathArrow(from ? wrapAngle(Math.atan2(-from[0], -from[1]) - cam.rotation.y) : null);
    // hide the model the camera sits in (and show the previous one again)
    const fid = fp ? fp.id : 0;
    if (this.specViewId !== fid) {
      const prev = this.models.get(this.specViewId);
      if (prev) prev.root.visible = true;
      this.specViewId = fid;
      this.specJoin = true; this.jolt.fill(0);
      this.vm.id = null;   // rebuild: no reload / recoil / melee state carries over between players (or back to mine)
    }
    if (fp) { const fm = this.models.get(fid); if (fm) fm.root.visible = false; }
    // a scoped target: matching zoom + scope overlay instead of the view model
    this.specScope = null;
    if (fp && fp.scoped) {
      const fw = WEAPONS[fp.w];
      if (fw && fw.zoom) { fov = zoomVFov(fw.zoom[0]); this.specScope = fw.sight ? 'sight' : 'scope'; }
    }
    this.specVM = !!fp && !this.specScope;
    this.fx.shakeCamera(cam);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = this.scopeLevel > 0 || this.specScope ? fov : cam.fov + (fov - cam.fov) * Math.min(1, dt * 20); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const fwd = this.tmpV.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.sfx.setListener(cam.position, fwd);
    this.lab.update(cam);
    // view model
    if (me.alive) {
      this.vm.setWeapon(weaponModel(wid, settings.knife), me.team, false, settings.skins[wid]);
      if (this.vm.camera.fov !== settings.vmFov) this.vm.camera.fov = settings.vmFov;
      const planting = me.pl >= 0;
      const primed = W.type === 'grenade' && !this.ui && !this.defuseLocked() && (me.pr || ((this.fireHeld || this.altHeld) && !this.fGuard));
      this.vm.update(dt, {
        moveSpeed: Math.hypot(this.body.vx, this.body.vz), mouseDX: this.mouseDX, mouseDY: this.mouseDY,
        reload: me.w === wid ? me.rl : -1, empty: (this.slot === 1 ? me.i1 : this.slot === 2 ? me.i2 : null)?.[1] <= 0, dry: !!me.re, shells: me.rn, planting, crouch: this.low, aspect: cam.aspect, onGround: this.body.onGround, primed, hammer: me.hm,
      });
      cam.rotation.x += this.vm.camPitch; cam.rotation.z += this.vm.camRoll;   // subtle dip / roll from reloads and landings
    } else if (fp) {
      // the spectated player's weapon as a first-person view model (mouse sway from their view turning)
      // (a snapshot older than the latest shot must not swap the gun back)
      const ss = this.specShot, fw = ss && ss.id === fp.id && this.time - ss.t < 0.1 ? ss.w : fp.w;
      if (this.vm.throwT >= 0.45 || !this.vm.id) this.vm.setWeapon(weaponModel(fw, fp.kn), fp.team, false, fw === fp.w ? fp.sk : '');   // let a throw play out before the next weapon comes up
      if (this.specJoin) { this.specJoin = false; if (fp.rl >= 0) this.vm.joinRk = true; }   // joining a reload in progress: do not replay the stages already passed
      if (this.vm.camera.fov !== settings.vmFov) this.vm.camera.fov = settings.vmFov;
      const yaw = cam.rotation.y, kk = 2 * 0.022 * DEG;
      const dx = -wrapAngle(yaw - this.specYawPrev) / kk, dy = -(this.specPitch - this.specPitchPrev) / kk;
      this.specYawPrev = yaw; this.specPitchPrev = this.specPitch;
      this.vm.update(dt, {
        moveSpeed: Math.hypot(fp.vx, fp.vz), mouseDX: dx, mouseDY: dy,
        reload: fp.rl, empty: fp.mag <= 0, dry: !!fp.re, shells: fp.rn, planting: fp.pl >= 0, crouch: fp.crouch, aspect: cam.aspect, onGround: true, primed: !!fp.pr, hammer: fp.hm,
      });
    }
    // deep inside a formed smoke the puffs are not drawn (Effects.drawSmokes), so the overlay is fully opaque there
    const sd = this.fx.smokeDepth(cam.position);
    this.fx.overlayFull = sd >= SMOKE_FULL;
    this.smokeK = this.fx.overlayFull ? 1 : sd * 0.97;
  }

  // dead, not spectating: behind and above the body (mine, or the teammate's I was watching), looking the way the shot came from (a slow orbit if nothing shot me)
  deathCamera(cam, since, me = this.me, info = this.deathInfo) {
    const from = info?.from;
    if (!me.ss) { const [x, z] = SPAWNS[me.team][0]; me = { x, y: groundAt(x, z), z }; }   // never spawned (joined mid-round): look at my team's spawn
    const px = me.x, py = me.y + 1.3, pz = me.z;
    let ux, uz;
    if (from) { ux = from[0]; uz = from[1]; }
    else { const a = since * 0.3 + this.yaw; ux = -Math.sin(a); uz = -Math.cos(a); }
    // wanted spot, pulled in where a wall or a ceiling is in the way
    let dx = -ux * 3 + uz * 0.6, dy = 1.5, dz = -uz * 3 - ux * 0.6;
    const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
    const hit = raycast(px, py, pz, dx, dy, dz, L);
    const d = hit ? Math.max(0.25, hit.t - 0.25) : L;
    cam.position.set(px + dx * d, py + dy * d, pz + dz * d);
    cam.lookAt(px + ux * 2.5, me.y + 0.9, pz + uz * 2.5);
    // ease out of the first-person view I died in
    if (info?.pos && since < 0.45) {
      const k = since / 0.45, e = 1 - k * k * (3 - 2 * k);
      cam.position.lerp(info.pos, e); cam.quaternion.slerp(info.quat, e);
    }
  }
  // the red line in the world from where I fell towards where the shot came from (a few metres: the direction, not the spot)
  showDeathRay(me, dir, len) {
    if (!this.deathRay) {
      const g = new THREE.BoxGeometry(0.03, 0.03, 1); g.translate(0, 0, 0.5);
      this.deathRay = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff3326', transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
      this.scene.add(this.deathRay);
    }
    const r = this.deathRay;
    r.position.set(me.x, me.y + 1.1, me.z);
    r.lookAt(me.x + dir[0], me.y + 1.1 + dir[1], me.z + dir[2]);
    r.scale.z = len;
    r.visible = false;
  }
  // the damage panel of this life: who killed me, and what I gave to and took from each opponent
  deathPanel() {
    const info = this.deathInfo, ids = new Set([...this.dmgTaken.keys(), ...this.dmgGiven.keys()].filter(id => !this.inLab() || this.players.has(id)));   // (practice range: not the removed ones)
    const cell = (r) => r ? `<b>${r.dmg}</b> in ${r.hits} hit${r.hits > 1 ? 's' : ''}` : '–';
    const rows = [...ids].sort((a, b) => (b === info?.id) - (a === info?.id)).map((id) => {
      const p = this.players.get(id);
      return `<tr${id === info?.id ? ' class="killer"' : ''}><td class="${p?.team || ''}">${p ? escapeHtml(p.name) : '?'}</td><td class="given">${cell(this.dmgGiven.get(id))}</td><td class="taken">${cell(this.dmgTaken.get(id))}</td></tr>`;
    }).join('');
    return (info ? `<div class="who">${info.text}</div>` : '') + (rows ? `<table><tr><th></th><th>Dealt</th><th>Taken</th></tr>${rows}</table>` : '');
  }

  updateHud(dt) {
    const me = this.me, s = this.snap, hud = this.hud, t = this.time;
    hud.tick(t);
    const wid = this.curWeapon(), W = WEAPONS[wid];
    const burst = this.curBurst();
    // the damage panel: up while I am dead (in Deathmatch a few seconds longer)
    if (!me.alive) { if (this.panelDirty) { this.panelDirty = false; hud.deathPanel(this.deathPanel()); } }
    else if (this.panelUntil && t >= this.panelUntil) { this.panelUntil = 0; hud.deathPanel(null); }
    // dead: the HUD shows the watched player (spectating): their health, armour, weapons and ammo; the money stays mine
    const sp = !me.alive && this.rvT ? this.rvT : null;
    if (sp) hud.vitals(sp.team === me.team ? sp : { ...sp, money: me.money }, s, t, { slot: sp.slot, wid: sp.w, nade: sp.ng, burst: !!sp.fm }, true, this.myId);
    else hud.vitals(me, s, t, { slot: this.slot, wid, nade: this.nadeSel, burst });
    const scoped = this.scopeLevel > 0;
    // current inaccuracy in screen pixels (crosshair spread, scope blur); a burst-mode Glock opens it up
    const focal = (window.innerHeight / 2) / Math.tan(this.camera.fov / 2 * DEG);
    let spreadPx = 0;
    if (W.inacc) {
      const sp = computeSpread(W, { crouch: this.low, scoped, speed: Math.hypot(this.body.vx, this.body.vz), onGround: this.body.onGround, shotInacc: this.shotInacc, mode: burst ? 'burst' : null });
      // (the standing, still, unfired spread depends only on the weapon and the zoom: computed once)
      const bk = wid + (scoped ? '+' : '');
      let base = this.spreadBase.get(bk);
      if (base === undefined) this.spreadBase.set(bk, base = computeSpread(W, { crouch: false, scoped, speed: 0, onGround: true, shotInacc: 0 }));
      spreadPx = Math.max(0, Math.tan(sp) - Math.tan(base)) * focal * 0.9;
    }
    // snipers get the black scope overlay, AUG / SG 553 a red-dot sight with a vignette
    if (me.alive) hud.scope(scoped, spreadPx, t, W.sight ? 'sight' : 'scope');
    else hud.scope(!!this.specScope, 0, t, this.specScope || 'scope');   // spectating a scoped player
    // the view only shows a part of the recoil: the dot of the AUG / SG 553 sight, and optionally the crosshair, move to where the bullets go
    const dot = me.alive ? scoped && !!W.sight : this.specScope === 'sight';
    let ox = 0, oy = 0;
    if (me.alive && W.recoil && (dot || settings.xh.recoil)) { ox = Math.tan((this.punchY - this.recY - this.jolt[1]) * DEG) * focal * (window.innerWidth / window.innerHeight / this.camera.aspect); oy = -Math.tan((this.punchP - this.recP - this.jolt[0]) * DEG) * focal; }
    // Low health is indicated by the red vignette.
    const lowHp = me.alive && me.hp <= 25;
    hud.lowHealth(lowHp ? 1 - me.hp / 30 : 0);
    hud.crosshair(dot && !me.alive ? 0 : spreadPx, dot || (me.alive && W.type !== 'sniper' && !this.ui), ox, oy, dot);
    // flashbang: full white for the first part, then the white and the afterimage fade out
    const fe = t - this.flashStart, fd = this.flashDur;
    if (me.alive && fe < fd) {
      const hold = fd * 0.4, k = fe < hold ? 1 : 1 - (fe - hold) / (fd - hold);
      const strength = Math.min(1, fd / 2.2);
      hud.flash(Math.min(1, k * 1.4) * strength, Math.max(0, k) * 0.85 * strength);
      this.sfx.setMuffle(Math.max(0, k) * strength, dt);   // hearing goes with the sight and comes back with it
    } else { hud.flash(0, 0); this.sfx.setMuffle(0, dt); }
    // hints / progress
    const site = this.inSite();
    const dm = this.dm(), buyLeft = dm ? (me.bl || 0) : s.buyLeft;   // (Deathmatch: own timer from the spawn, anywhere on the map)
    const canBuy = me.alive && buyLeft > 0 && (dm || this.inLab() || s.phase === 'freeze' || inBuyZone(me.team, this.body.x, this.body.z));
    hud.protect(me.alive ? me.im || 0 : 0, me.ie);
    let hint = '';
    if (!me.alive) hint = '';
    else if (this.inLab() && canBuy) hint = 'N: bots and dummies · B: buy';
    if (document.pointerLockElement !== this.canvas && !this.ui) hint = 'Click to play';
    hud.hint(hint);
    if (me.pl >= 0) hud.progress('Planting the bomb…', me.pl);
    else if (s.bomb && s.bomb.def === this.myId) hud.progress('Defusing…', s.bomb.dp);
    else hud.progress('', null);
    // radar / map follow the local player, or the player being watched while dead (own corpse, north up, if nobody)
    const rv = this.rv, vt = !me.alive && this.rvT ? this.rvT : null;
    if (me.alive) { rv.p = me; rv.x = this.body.x; rv.y = this.body.y; rv.z = this.body.z; rv.yaw = this.yaw; }
    else if (vt) { rv.p = vt; rv.x = this.rvX; rv.y = vt.y; rv.z = this.rvZ; rv.yaw = this.rvYaw; }
    else { rv.p = me; rv.x = me.x; rv.y = me.y; rv.z = me.z; rv.yaw = 0; }
    hud.radar(s, rv.p, rv, rv.yaw, this.visibleEnemies);
    hud.overview(this.mapOpen && !this.ui, s, rv.p, rv, rv.yaw, this.visibleEnemies);
    if (this.ui === 'buy') {
      if (!me.alive) { this.closeUi(); }
      else {
        const reason = canBuy ? '' : buyLeft <= 0 ? (dm ? 'Buy time is over (buy again after your next respawn)' : 'Buy time is over') : 'You are outside your buy zone';
        hud.renderBuy(me, canBuy, buyLeft, (id) => this.conn.send({ t: 'buy', item: id }), (id) => this.conn.send({ t: 'sell', item: id }), reason, dm ? (s.dmPh || 0) : -1);
        hud.renderBuyTeam(s, me);
      }
    }
    const sb = this.sbEl;
    if (s.phase === 'gameover') sb.classList.remove('hidden');
    else if (this.prevPhase === 'gameover') sb.classList.add('hidden');
    if (!sb.classList.contains('hidden')) hud.renderScoreboard(s, this.myId, this.sbStats, this.conn.stats ? this.conn.stats() : null);
    this.prevPhase = s.phase;
  }

  // ------------------------------------------------------------------ events
  // how a dropped gun lies on uneven ground (stairs, a ramp): like a stick, on the two highest points either side of its middle
  dropBox(w) {
    let b = (this.gunEnds ||= new Map()).get(w);
    if (!b) this.gunEnds.set(w, b = new THREE.Box3().setFromObject(gunInstance(w)));
    return b;
  }
  dropLie(d, yaw) {
    const b = this.dropBox(d.w), c = (b.min.z + b.max.z) / 2;
    const dx = Math.sin(yaw), dz = Math.cos(yaw), P = [];   // (its long axis, local z, on the ground)
    for (let i = 0; i <= 16; i++) { const s = b.min.z + (b.max.z - b.min.z) * i / 16, g = groundAt(d.x + dx * (s - c), d.z + dz * (s - c), 0.001, d.y + 0.2); if (Math.abs(g - d.y) < 0.66) P.push([s, g - d.y]); }
    if (P.length < 2 || P.every(q => Math.abs(q[1]) < 0.02)) return { up: 0, tilt: null };
    let m = 0, up = 0, top = -Infinity;
    for (const A of P) for (const B of P) if (A[0] <= c && B[0] > c) { const k = (B[1] - A[1]) / (B[0] - A[0]), h = A[1] + k * (c - A[0]); if (h > top + 1e-6) { top = h; m = k; up = h - k * c; } }
    if (top === -Infinity) return { up: 0, tilt: null };
    return { up, tilt: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-dz, 0, dx), Math.atan(m)) };
  }
  posOf(id) { const p = this.players.get(id); return p ? [p.x, p.y + PHYS.eyeStand, p.z] : null; }
  onEvent(e) {
    const me = this.me, t = this.time, hud = this.hud, mine = e.id === this.myId;
    const voice = settings.voice;
    switch (e.type) {
      case 'shot': {
        const W = WEAPONS[e.w];
        let from;
        if (mine) {
          this.addJolt(e.w, joltFirst(W, t - this.lastShotT), this.scopeLevel > 0);
          this.punchP = e.rp[0]; this.punchY = e.rp[1]; this.lastShotT = t;
          this.vm.fire(e); this.sfx.gun(e.w, null, e.id); this.sfx.lowAmmo(e.w, e.left);
          // the sim sends its inaccuracy after the shot (burst / fan / Negev settle all change it)
          this.shotInacc = e.si ?? Math.min(this.shotInacc + W.inacc.fire, W.inacc.fireMax);
          // bolt-action snipers unscope after a shot and re-zoom; auto snipers and sights stay zoomed
          const out = W.scope && !W.auto && this.scopeLevel > 0;
          if (out) { this.rezoom = this.scopeLevel; this.scopeLevel = 0; this.rezoomAt = t + boltTime(W); }
          this.scopeFrom = Math.max(this.scopeFrom || 0, t + boltTime(W));
          from = this.vm.muzzleWorld(this.camera, new THREE.Vector3(), out ? 'out' : this.scopeLevel > 0 ? 'in' : '', out ? hipVFov() : undefined);
        } else {
          const m = this.models.get(e.id);
          if (m) m.shot();   // third-person bolt / pump / slide cycle
          if (e.id === this.specViewId) {   // spectated first-person: the view model animates the shot (also while scoped)
            const sp = this.players.get(e.id);
            if (sp) { this.vm.setWeapon(e.w, sp.team); this.specShot = { id: e.id, w: e.w, t: this.time }; }   // events run ahead of the snapshot: make sure the right gun fires
            this.vm.fire(e);
            this.addJolt(e.w, joltFirst(W, t - this.specShotT), !!this.specScope); this.specShotT = t;
            this.sfx.lowAmmo(e.w, e.left);
          }
          if (e.id === this.specViewId && this.specVM) {   // flash and tracer come from the view model
            from = this.vm.muzzleWorld(this.camera, new THREE.Vector3());
          } else {
            from = m ? m.muzzleWorld(new THREE.Vector3(), e.lh) : new THREE.Vector3(...e.o);
            this.fx.muzzle(from, e.ends[0], e.w);
          }
          this.sfx.gun(e.w, e.id === this.specViewId && this.specVM ? null : e.o, e.id);
        }
        this.bulletSounds(e, mine || e.id === this.specViewId);
        // clear tracers: every one of your bullets draws its path, which stays for a moment, and enemy fire is traced more often;
        // otherwise CS-like random tracers, only the short streak. A sniper's line is a bit stronger, a silenced gun's or a pellet's fainter
        const clear = settings.clearTracers;
        const look = (mine ? 1 : 0.85) * (W.type === 'sniper' ? 1.25 : W.silenced ? 0.7 : e.ends.length > 1 ? 0.6 : 1), stay = !clear ? 0 : (mine ? 0.42 : 0.34) * (W.type === 'sniper' ? 1.5 : 1);
        let bled = 0, cut = 0;
        for (const end of e.ends) {
          const to = new THREE.Vector3(end[0], end[1], end[2]);
          if (cut++ < 3) this.fx.vol?.shot(from, to);
          const tr = clear ? (mine ? 1 : W.silenced ? 0.4 : 0.8)
            : W.type === 'sniper' ? 1 : W.type === 'mg' ? 0.8 : W.silenced ? 0.25 : mine ? 0.45 : 0.6;
          if (Math.random() < tr) this.fx.tracer(from, to, look, stay);
          this.fx.impact(to, new THREE.Vector3(end[3], end[4], end[5]), end[6]);
          if (end[6] === 1 && bled++ < 2) this.blood(end, [end[0] - e.o[0], end[1] - e.o[1], end[2] - e.o[2]]);   // (two stains a shot are enough for pellets)
          if (end[7]) for (const h of end[7]) this.fx.impact(new THREE.Vector3(h[0], h[1], h[2]), new THREE.Vector3(h[3], h[4], h[5]), 0);   // wallbang: holes on both sides
        }
        break;
      }
      case 'knife':
        if (mine) this.vm.knife(e.heavy, e.combo);
        else {
          const m = this.models.get(e.id); if (m) m.attack(e.heavy);
          if (e.id === this.specViewId) { const sp = this.players.get(e.id); if (sp) this.vm.setWeapon(knifeModel(sp.kn), sp.team); this.vm.knife(e.heavy, e.combo); }
        }
        this.sfx.knife(mine ? null : this.posOf(e.id), e.heavy);
        break;
      case 'knife_hit':
        if (e.flesh) { this.sfx.knifeFlesh(mine ? null : this.posOf(e.id), e.heavy); if (mine || e.id === this.specViewId) this.vm.knifeImpact(); }
        else {
          // (which way is right for him: my camera's right, or level and square to the line from him to the wall)
          const at = new THREE.Vector3(e.x, e.y, e.z), q = mine ? null : this.posOf(e.id), right = new THREE.Vector3();
          if (q) right.set(q[2] - e.z, 0, e.x - q[0]); else right.setFromMatrixColumn(this.camera.matrixWorld, 0);
          this.fx.knifeMark(at, new THREE.Vector3(...e.n), right, e.heavy);
          this.sfx.knifeWall([e.x, e.y, e.z]);
        }
        break;
      case 'hit': {
        // per-round damage report (given / taken), HP actually lost
        const acc = (map, id) => { const r = map.get(id) || { dmg: 0, hits: 0 }; r.dmg += e.ad ?? e.d; r.hits++; map.set(id, r); };
        if (e.a && e.a !== e.v) {   // for assists
          let m = this.dmgOn.get(e.v); if (!m) this.dmgOn.set(e.v, m = new Map());
          m.set(e.a, (m.get(e.a) || 0) + (e.ad ?? e.d));
        }
        if (e.a === this.myId && e.v !== this.myId) { acc(this.dmgGiven, e.v); this.panelDirty = true; }
        else if (e.v === this.myId && e.a && e.a !== this.myId) { acc(this.dmgTaken, e.a); this.panelDirty = true; }
        if (e.dir) this.hitDir.set(e.v, e.dir); else this.hitDir.delete(e.v);   // (the last one is the killing one: the body falls with it)
        if ((e.k === 'knife' || e.k === 'he') && e.dir) { const q = this.players.get(e.v); if (q) this.blood([q.x, q.y + 1.15, q.z], e.dir); }   // (bullets bleed from their 'shot')
        if (e.k === 'fire') {   // (5 ticks a second: every other one is heard, each body on its own)
          const B = this.burnAt ||= new Map();
          if (t - (B.get(e.v) ?? -9) > 0.36 || t < B.get(e.v)) { B.set(e.v, t); this.sfx.burning(e.v === this.myId ? null : this.posOf(e.v)); }
        }
        if (e.v === this.myId) {
          hud.damageFlash(e.d, e.k === 'fire' ? 'fire' : 'hit');
          if (e.k === 'fall') { this.landDip = Math.max(this.landDip, Math.min(0.45, 0.12 + e.d / 120)); }   // hard landing: the view dips
          else if (e.part === 'head') this.sfx.headshot(null);
          else if (e.k !== 'fire') this.sfx.hitFlesh(null);   // (fire: above)
          const a = this.players.get(e.a);
          if (a && me && e.dir && e.a !== this.myId) { const rel = wrapAngle(Math.atan2(-(a.x - this.body.x), -(a.z - this.body.z)) - this.yaw); hud.damageDir(-rel); }
          // aim punch and tagging exactly as the sim applied them (the sim adds the same punch to my next shot)
          if (e.ap) { this.hitP = Math.min(HIT_PUNCH.sum, this.hitP + e.ap[0]); this.hitY += e.ap[1]; }
          if (e.tg) { this.tagUntil = t + TAG.time; this.body.vx *= TAG.cut; this.body.vz *= TAG.cut; }
        } else if (e.part === 'head') { if (e.a === this.myId) this.sfx.myHeadshot(); else this.sfx.headshot(this.posOf(e.v)); }
        break;
      }
      case 'kill': {
        hud.killfeed(e, this.players, this.myId);
        this.countKill(e);
        this.lastAliveCue(e);
        if (e.k === this.myId && e.v !== this.myId) this.sfx.killDing();
        if (e.v === this.myId) this.newStreak();
        else if (e.k === this.myId && me && me.alive && !this.deadNow.has(this.myId) && (this.dm() || this.players.get(e.v)?.team !== me.team)) { this.streak.push(!!e.hs); hud.killStreak(this.streak); }
        const vm = this.models.get(e.v), kp = this.players.get(e.k), vp = this.players.get(e.v), dir = e.w === 'suicide' || e.w === 'world' ? undefined : this.hitDir.get(e.v);   // (no hit killed them: no direction)
        this.hitDir.delete(e.v);
        const flat = dir && Math.hypot(dir[0], dir[2]) > 0.2;   // (a blast from right below or a shot from straight above pushes nowhere)
        if (vm) {   // the victim falls the way the killing bullet was flying (without one: away from the killer)
          if (flat) vm.deathInfo(dir[0], dir[2], e.hs);
          else if (vp && kp && kp !== vp) vm.deathInfo(vp.x - kp.x, vp.z - kp.z, e.hs);
          else vm.deathInfo(0, 0, e.hs);
        }
        if (dir && vp) this.blood([vp.x, vp.y + (e.hs ? 1.6 : 1.1), vp.z], dir, true);
        const rayLen = (by, at) => by ? Math.min(7, Math.max(1, Math.hypot(by.x - at.x, by.z - at.z) - 0.5)) : 7;
        // the teammate I am watching: the camera leaves his eyes and holds on his body, as it does on mine
        if (vp && me && !me.alive && e.v === this.specId && this.rvT?.id === e.v && !this.mateDeath) {
          const by = e.k && e.k !== e.v ? kp : null, h = flat ? Math.hypot(dir[0], dir[2]) : 1;
          this.mateDeath = { id: e.v, t, from: flat ? [-dir[0] / h, -dir[2] / h] : null, pos: this.camera.position.clone(), quat: this.camera.quaternion.clone(),
            text: by ? `${vp.name} was killed by ${by.name}  ·  ${WEAPONS[e.w]?.name || e.w}${e.hs ? '  ·  headshot' : ''}` : `${vp.name} died` };
          if (flat) this.showDeathRay(vp, [-dir[0], -dir[1], -dir[2]], rayLen(by, vp));
        }
        if (e.v === this.myId) {
          const by = e.k && e.k !== e.v ? kp : null;
          const text = by ? `Killed by <span class="${by.team}">${escapeHtml(by.name)}</span> · ${WEAPONS[e.w]?.name || e.w}${e.ns ? ' · no scope' : ''}${e.hs ? ' · headshot' : ''}${e.wb ? ' · through a wall' : ''}${e.sm ? ' · through smoke' : ''}` : e.w === 'fall' ? 'You fell to your death' : 'You died';
          // where it came from: against the flight of the bullet; the line runs a few metres that way
          const info = this.deathInfo = { id: by ? e.k : 0, text, from: null, pos: this.camera.position.clone(), quat: this.camera.quaternion.clone() };
          if (flat) {
            const h = Math.hypot(dir[0], dir[2]);
            info.from = [-dir[0] / h, -dir[2] / h];
            this.showDeathRay(me, [-dir[0], -dir[1], -dir[2]], rayLen(by, me));
          }
          this.panelDirty = true; this.panelUntil = 0; this.mateDeath = null;
          this.deathT = t; this.specId = 0; this.specChase = false; this.fireHeld = false; this.altHeld = false; this.scopeLevel = 0; this.flashDur = 0;
          const k = this.players.get(e.k);
          hud.center(k && e.k !== e.v ? `Killed by <span style="color:${k.team === 'T' ? '#f0c060' : '#7fb8ff'}">${escapeHtml(k.name)}</span><small>${WEAPONS[e.w]?.name || e.w}${e.ns ? ' · no scope' : ''}${e.hs ? ' · headshot' : ''}${e.wb ? ' · through a wall' : ''}${e.sm ? ' · through smoke' : ''}</small>` : e.w === 'fall' ? 'You fell to your death' : 'You died', DEATH_HOLD, t);
        }
        break;
      }
      case 'reload': {
        if (mine) { this.scopeLevel = 0; this.rezoom = 0; }   // (what is heard comes from the animations)
        break;
      }
      case 'pin': this.sfx.pin(mine ? null : this.posOf(e.id)); break;
      case 'throw':
        if (mine) {
          this.vm.throw(e.low); this.sfx.throwNade(null);
          // like CS: go back to the previous weapon after a throw
          if (this.lastSlot !== 4 && this.hasSlot(this.lastSlot)) { const ls = this.lastSlot; this.lastSlot = 4; this.slot = ls; }
        } else { if (e.id === this.specViewId) this.vm.throw(e.low); this.sfx.throwNade(this.posOf(e.id)); }
        break;
      case 'bounce': this.sfx.bounce([e.x, e.y, e.z], e.w); break;
      case 'break': this.breakUp(e.br, e.k, e.d); break;
      case 'det': {
        const p = new THREE.Vector3(e.x, e.y, e.z), at = [e.x, e.y, e.z];
        if (e.k === 'he') {
          this.fx.heExplosion(p); this.sfx.heBlast(at);
          const dist = p.distanceTo(this.camera.position);
          this.fx.startShake(dist, false);
          if (me?.alive) this.sfx.blast(dist);
        } else if (e.k === 'flash') { this.fx.flashBurst(p); this.sfx.flashBang(at); }
        else if (e.k === 'smoke') { this.fx.smokePop(p); this.sfx.smokeHiss(at); }
        else if (e.k === 'fire') { this.fx.setFireCells(e.fid, e.cells); this.fx.fireBreak(p, false); this.sfx.fireIgnition(at, e.w === 'molotov'); }
        else if (e.k === 'fizzle') { this.fx.fireBreak(p, true); this.sfx.fireFizzle(at); }
        break;
      }
      case 'flashed':
        if (e.v === this.myId) {
          // stack with an ongoing flash: keep whichever ends later
          if (this.time + e.dur > this.flashStart + this.flashDur) { this.flashStart = this.time; this.flashDur = e.dur; this.captureFlash = true; }
          if (e.dur > 1.2) this.sfx.tinnitus(e.dur * 0.8);
        }
        break;
      case 'mode':   // fire-mode toggle (Glock / FAMAS)
        if (mine) { this.sfx.fireMode(e.burst); hud.notice(fireModeNotice(WEAPONS[e.w], e.burst), t); }
        break;
      case 'hammer': this.sfx.hammer(mine ? null : this.posOf(e.id)); break;   // R8 cocking before the shot
      case 'sell': if (mine) { this.scopeLevel = 0; const rb = this.roundBuys || [], i = rb.lastIndexOf(e.item); if (i >= 0) rb.splice(i, 1); } break;
      case 'buy': if (mine) { (this.roundBuys || (this.roundBuys = [])).push(e.item); if (WEAPONS[e.item]?.slot === 1) this.prefPrimary = e.item; }
        if (mine) { this.prewarm(e.item); if (e.slot) { this.lastSlot = this.slot; this.slot = e.slot; this.scopeLevel = 0; } } break;
      case 'pickup':
        this.sfx.pickup(mine ? null : this.posOf(e.id));
        if (e.slot && (mine || e.id === this.specViewId)) {
          this.pendingPickup = e;
          if (mine && me?.ss === e.ss) {
            if (this.slot !== e.slot) this.lastSlot = this.slot;
            this.slot = e.slot;
            this.scopeLevel = 0; this.rezoom = 0;
            this.heldGun = '';   // (drawn, also when it is the same kind of gun)
          }
        }
        break;
      case 'lab': if (mine) hud.notice(e.text, t); break;
      case 'match_start': this.newStreak(); if (this.inLab()) break; this.sbStats.clear(); this.lastAliveRound = 0; hud.center('MATCH STARTED', 3, t); break;
      case 'round_start': this.newStreak(); this.hitDir.clear(); if (this.roundBuys && this.roundBuys.length) this.lastBuys = this.roundBuys; this.roundBuys = []; this.dmgGiven.clear(); this.dmgTaken.clear(); this.dmgOn.clear(); this.roundKills.clear(); this.planter = this.defuser = 0; if (!(t < this.bannerUntil)) hud.center(this.inLab() ? 'PRACTICE RANGE' : this.dm() ? 'DEATHMATCH' : `ROUND ${e.round}`, 3, t); this.fx.clearHoles(); this.rezoom = 0; break;
      case 'live': if (this.inLab()) break; hud.center('GO GO GO!', 1.5, t); if (voice) say('Go go go'); break;
      case 'round_end': {
        if (this.snap) this.lastAliveRound = this.snap.round;   // no "last one alive" over the win banner (the C4 blast kills come after round_end)
        const txt = e.winner === 'T' ? 'TERRORISTS WIN' : 'COUNTER-TERRORISTS WIN';
        const why = { elim: 'All enemies eliminated', bomb: 'Target bombed', defuse: 'Bomb defused', time: 'Time ran out' }[e.reason];
        // round-end panel: winner, reason, MVP and my reward (the sim's pay map; the money counter also shows the delta)
        const mvp = e.mvp ? this.players.get(e.mvp) : null;
        const pay = e.pay && me ? e.pay[me.id] : undefined;
        const payTxt = pay === undefined ? '' : pay === 0 ? 'No loss bonus — you survived the time-out' : `+$${pay} ${me.team === e.winner ? 'round win' : 'loss bonus'}`;
        hud.center(`<span style="color:${e.winner === 'T' ? '#f0c060' : '#7fb8ff'}">${txt}</span><small>${why}</small>` +
          (mvp ? `<small class="mvp">★ MVP: ${escapeHtml(mvp.name)}${e.mvpKills ? ` · ${e.mvpKills} kill${e.mvpKills > 1 ? 's' : ''}` : ''}</small>` : '') +
          (e.fact ? `<small class="fact">${this.factText(e.fact, e.winner)}</small>` : '') +
          (payTxt ? `<small class="pay">${payTxt}</small>` : ''), 4.5, t);
        if (voice) say(e.winner === 'T' ? 'Terrorists win' : 'Counter-Terrorists win');
        this.sfx.roundSting(me && me.team === e.winner);
        this.damageReport();
        this.roundMvp(e);
        break;
      }
      case 'plant_start': this.sfx.keypad(mine ? null : this.posOf(e.id)); break;
      case 'planted': if (e.post) { const q = this.players.get(e.id); hud.chat(`<i style="color:#aaa">${escapeHtml(q ? q.name : '?')} planted the bomb after the round</i>`); break; }
        this.planter = e.id; hud.center('<span style="color:#ff5040">THE BOMB HAS BEEN PLANTED</span>', 3, t); if (voice) say('The bomb has been planted'); this.lastBombBeep = Infinity; break;
      case 'defuse_start': this.sfx.defuse(mine ? null : this.posOf(e.id)); break;
      case 'defused': this.defuser = e.id; hud.center('<span style="color:#7fb8ff">THE BOMB HAS BEEN DEFUSED</span>', 3, t); if (voice) say('The bomb has been defused'); break;
      case 'explode': {
        const p = new THREE.Vector3(e.x, e.y, e.z);
        this.fx.explosion(p); this.sfx.explosion([e.x, e.y, e.z]);
        const dist = p.distanceTo(this.camera.position);
        this.fx.startShake(dist, true);
        this.sfx.blast(dist, true);
        break;
      }
      case 'halftime': hud.center((e.ot ? 'OVERTIME HALFTIME' : 'HALFTIME') + '<small>Switching sides</small>', 4, t); this.bannerUntil = t + 4; if (voice) say('Halftime. Switching sides.'); break;
      case 'overtime': {
        const h = Math.floor(e.rounds / 2);
        hud.center(`OVERTIME${e.n > 1 ? ' ' + e.n : ''}<small>${e.score.CT} : ${e.score.T} — MR${h}: first to ${h + 1} of ${e.rounds} · $${e.money.toLocaleString()} each</small>`, 5, t);
        this.bannerUntil = t + 5;
        if (voice) say('Overtime');
        break;
      }
      case 'dmphase':
        hud.center(`PHASE ${e.n + 1}: ${escapeHtml(e.name.toUpperCase())}<small>${escapeHtml(e.note)}</small>`, 4, t);
        this.bannerUntil = t + 4;
        if (voice) say(e.name);
        break;
      case 'gameover': {
        if (e.dm) {
          const mine = me && e.dm.id === this.myId;
          hud.center(`${mine ? 'YOU WIN THE DEATHMATCH' : escapeHtml(e.dm.name) + ' WINS'}<small>${e.dm.kills} kills · ${e.dm.deaths} deaths${me && !mine ? ` — you: ${me.kills} / ${me.deaths}` : ''} — new match in 10s</small>`, 9, t);
          if (voice) say(mine ? 'you win' : 'match over');
          break;
        }
        const w = e.winner === 'draw' ? 'DRAW' : e.winner === 'T' ? 'TERRORISTS WIN THE MATCH' : 'COUNTER-TERRORISTS WIN THE MATCH';
        hud.center(`${w}<small>${e.score.CT} : ${e.score.T}${e.ot ? ` after ${e.ot} overtime${e.ot > 1 ? 's' : ''}` : ''} — new match starts in 10s</small>`, 9, t);
        if (voice) say(w.toLowerCase());
        break;
      }
      case 'chat': if (!e.tm || (me && me.team === e.team)) { hud.chatMsg(e); if (e.co && voice && e.id !== this.myId) say(e.text); } break;   // (co: a bot callout, spoken)   // (tm: team-only lines, e.g. drop requests)
      case 'money': if (e.id === this.myId) for (const [amt, why] of e.items) hud.chat(`<span style="color:${amt > 0 ? '#9be07a' : amt < 0 ? '#ff6b5b' : '#bbb'}">${amt < 0 ? '-' : '+'}$${Math.abs(amt)}</span>: ${escapeHtml(why)}`); break;
      case 'dropreq': if (mine && !e.by) hud.notice(`No teammate can afford to drop you a gun (${WEAPONS[e.w]?.name || '?'})`, t, 2.5); break;
      case 'join': if (!e.bot) hud.chat(`<i style="color:#aaa">${escapeHtml(e.name)} joined ${e.team}</i>`); break;
      case 'leave': hud.chat(`<i style="color:#aaa">${escapeHtml(e.name)} left</i>`); break;
      case 'team': { if (mine) this.newStreak(); const p = this.players.get(e.id); if (p) hud.chat(`<i style="color:#aaa">${escapeHtml(p.name)} joined ${e.team}</i>`); break; }
      case 'info': hud.chat(`<i style="color:#aaa">${escapeHtml(e.text)}</i>`); break;
    }
  }

  // blood thrown out of a hit at p along d (a stain stays the round; in Deathmatch 30 - 60 s)
  blood(p, d, big = false) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    this.fx.bloodSplat(p[0], p[1], p[2], d[0] / l, d[1] / l, d[2] / l, big, this.dm() ? 30 + Math.random() * 30 : Infinity);
  }

  // the win panel's line about the round (sim.roundFact)
  factText(f, winner) {
    const p = this.players.get(f.id), who = p ? `<b class="${p.team}">${escapeHtml(p.name)}</b>` : 'Someone', n = f.n, s = n > 1 ? 's' : '';
    return { flawless: `${winner === 'T' ? 'Terrorists' : 'Counter-Terrorists'} won without losing a single player`, spent: `${who} spent $${n} this round`, nades: `${who} threw ${n} grenade${s} this round`,
      hs: `${who} got ${n} headshot kill${s} this round`, dmg: `${who} dealt ${n} damage this round`, knife: `${who} got ${n > 1 ? n + ' kills' : 'a kill'} with the knife`,
      smoke: `${who} got ${n > 1 ? n + ' kills' : 'a kill'} through smoke`, wall: `${who} got ${n > 1 ? n + ' kills' : 'a kill'} through a wall` }[f.k] || '';
  }
  newStreak() { if (this.streak.length) this.hud.killStreak(this.streak = []); }
  sbStat(id) { let r = this.sbStats.get(id); if (!r) this.sbStats.set(id, r = { a: 0, mvp: 0 }); return r; }
  countKill(e) {
    const team = (id) => this.players.get(id)?.team;
    const vt = team(e.v), dmg = this.dmgOn.get(e.v), dm = this.dm(), foe = (id) => !!team(id) && id !== e.v && (dm || team(id) !== vt);
    if (dmg) for (const [id, d] of dmg) if (id !== e.k && d >= 41 && foe(id)) this.sbStat(id).a++;
    if (e.k && foe(e.k)) {
      const r = this.sbStat(e.k); r.run = (r.run || 0) + 1;
      if (WEAPONS[e.w] || e.w === 'knife') { r.wk ||= {}; r.wk[e.w] = (r.wk[e.w] || 0) + 1; }
    }
    this.sbStat(e.v).run = 0;
    this.dmgOn.delete(e.v);
    if (e.k && foe(e.k)) this.roundKills.set(e.k, (this.roundKills.get(e.k) || 0) + 1);
  }
  // a shot at my end: the bullet passing my head, and the wall or floor it hits near me; for my own sniper rifle also the empty case
  bulletSounds(e, own) {
    const c = this.camera.position, W = WEAPONS[e.w], o = e.o;
    for (let i = 0; i < Math.min(2, e.ends.length); i++) {   // (two pellets are enough)
      const p = e.ends[i], dx = p[0] - o[0], dy = p[1] - o[1], dz = p[2] - o[2], L = Math.hypot(dx, dy, dz) || 1;
      const t = ((c.x - o[0]) * dx + (c.y - o[1]) * dy + (c.z - o[2]) * dz) / L;
      if (!own && i === 0 && t > 4 && t < L + 0.5) {
        const q = [o[0] + dx / L * t, o[1] + dy / L * t, o[2] + dz / L * t];
        if (Math.hypot(q[0] - c.x, q[1] - c.y, q[2] - c.z) < 2.6) this.sfx.whiz(q);
      }
      if (p[6] !== 0 || Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z) > 26) continue;
      const wall = raycast(p[0] + p[3] * 0.1, p[1] + p[4] * 0.1, p[2] + p[5] * 0.1, -p[3], -p[4], -p[5], 0.3);
      if (wall) this.sfx.impact([p[0], p[1], p[2]], wallSurface(wall.material));
    }
    if (own && W.type === 'sniper') this.sfx.casing(floorSurfaceAt(c.x, c.z, c.y - PHYS.eyeStand), (W.auto ? 0.42 : 0.95) + Math.random() * 0.2);   // (a bolt throws it out later)
  }
  // "last one alive" cue: the kill that leaves me alone on my team against living enemies (once per round)
  lastAliveCue(e) {
    const me = this.me, s = this.snap;
    this.deadNow.add(e.v);
    if (!me || !me.alive || this.deadNow.has(this.myId) || !s || this.lastAliveRound === s.round) return;
    if (this.dm() || this.players.get(e.v)?.team !== me.team) return;   // only a teammate's death can leave me alone (no cue on my own kills when solo)
    let mates = 0, foes = 0;
    for (const p of this.players.values()) { if (!p.alive || this.deadNow.has(p.id) || p.id === this.myId) continue; p.team === me.team ? mates++ : foes++; }
    if (mates > 0 || foes === 0) return;
    this.lastAliveRound = s.round;
    this.hud.notice(`You are the last one alive — 1 v ${foes}`, this.time, 3);
  }
  // CS-style MVP: the planter of a bomb that exploded, the defuser, else the winner with the most kills
  roundMvp(e) {
    // the sim names the MVP (planter / defuser / most round kills on the winning team); older servers don't, so count it here
    let id = e.mvp !== undefined ? e.mvp : e.reason === 'bomb' ? this.planter : e.reason === 'defuse' ? this.defuser : 0;
    if (!id && e.mvp === undefined) {
      let best = 0;
      for (const [k, n] of this.roundKills) if (n > best && this.players.get(k)?.team === e.winner) { best = n; id = k; }
    }
    if (!id || !this.players.has(id)) return;
    this.sbStat(id).mvp++;
    const p = this.players.get(id);
    this.hud.chat(`<span style="color:#f0c674">★ Round MVP: ${escapeHtml(p.name)}</span>`);
  }

  damageReport() {
    const name = (id) => { const p = this.players.get(id); return p ? escapeHtml(p.name) : '?'; };
    const line = (label, col, id, r) => {
      const p = this.players.get(id);
      return `<span style="color:${col}">${label}</span> ${name(id)}: <b>${r.dmg}</b> in ${r.hits} hit${r.hits > 1 ? 's' : ''}${p && !p.alive ? ' (dead)' : ''}`;
    };
    let total = 0;
    for (const [id, r] of this.dmgGiven) { total += r.dmg; this.hud.chat(line('Damage given to', '#8ee07a', id, r)); }
    for (const [id, r] of this.dmgTaken) this.hud.chat(line('Damage taken from', '#ff7a6a', id, r));
    this.hud.chat(`<span style="color:#f0c674">Round damage: ${total}</span>`);
  }

  exit() {
    this.running = false;
    for (const u of this.unbind || []) u();
    this.conn.close();
    navigator.keyboard?.unlock?.();   // (the menu keeps the browser's keys)
    this.hud.show(false);
    document.getElementById('nameTags').replaceChildren();   // (the next match starts with none)
    this.hud.deathPanel(null); this.hud.deathArrow(null);
    this.closeUi();
    document.getElementById('scoreboard').classList.add('hidden');
    try { document.exitPointerLock(); } catch { /* ignore */ }
    try { this.sfx.ctx.close(); } catch { /* ignore */ }
    this.lab.dispose();
    this.smokeQuad.geometry.dispose(); this.smokeQuad.material.dispose();
    this.fx.dispose();
    if (BREAKS.length) setBroken(0);
    this.world.dispose();
    this.vm.dispose();   // the first-person arms and guns: a renderer does not free shared textures itself
    this.renderer.dispose();
    this.onExit && this.onExit();
  }
}

function r2(v) { return Math.round(v * 100) / 100; }
function r3(v) { return Math.round(v * 1000) / 1000; }
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
