// Menu wiring: offline (in-tab simulation) or LAN (server.js) games.
import { Game, settings, saveSettings, QUALITY, WARM_GUNS, hipVFov, viewAspect } from './game.js';
import { warmGun, hasGunTemplate, setPlayerContrast } from './models.js';
import { loadSounds } from './audio.js';
import { drawCrosshair, XH_DEFAULT } from './hud.js';
import { openLocal, WsConnection } from './net.js';
import { interpreted, SLOW_JS, SLOW_JS_FIX } from './jit.js';
import { createMenuBackground, getRadar } from './menubg.js';
import { SIZE } from '../shared/map.js';

const $ = (id) => document.getElementById(id);
let game = null, leaveTimer = 0;
loadSounds();

// every asset is in (the imports above waited for the map, its textures and the knife model): drop the boot screen
{ const b = $('boot'); if (b) { b.classList.add('gone'); setTimeout(() => b.remove(), 400); } }
// while the menu is up, build the gun models (first- and third-person) one per idle moment, so starting a match only has to
// compile them; a match that starts first builds whatever is left on its loading screen
{
  const ids = WARM_GUNS.slice();
  const idle = typeof requestIdleCallback === 'function' ? (cb) => requestIdleCallback(cb, { timeout: 200 }) : (cb) => setTimeout(cb, 30);
  const step = () => {
    if (game || !ids.length) return;
    const id = ids.shift();
    try { if (!hasGunTemplate(id, true)) warmGun(id, true); if (!hasGunTemplate(id)) warmGun(id); } catch (e) { console.warn('warm', id, e); }
    idle(step);
  };
  idle(step);
}

$('nameInput').value = settings.name || 'Player' + Math.floor(Math.random() * 900 + 100);
$('serverInput').value = location.host || 'localhost:8080';

fetch('/api/info').then(r => r.json()).then(info => {
  const addrs = info.ips.map(ip => `http://${ip}:${info.port}`).join('  ·  ');
  $('openLan').querySelector('small').textContent = `Server online · ${info.players} connected`;
  $('lanStatus').innerHTML = `LAN server online (${info.players} connected). Friends on your network can open: <b>${addrs || location.origin}</b>`;
}).catch(() => {
  $('lanStatus').style.color = '#c99';
  $('lanStatus').textContent = 'No LAN server detected on this host. Start one with "node server.js" to play LAN.';
});

const getName = () => { const n = $('nameInput').value.trim() || 'Player'; settings.name = n; saveSettings(); return n; };
const getTeam = () => $('teamSel').value === 'auto' ? undefined : $('teamSel').value;

function startGame(conn) {
  if (game) { conn.close && conn.close(); return false; }
  cancelJoin();   // a match is already starting (double Enter / click)
  placeXh(false);
  hideMenu();
  game = new Game(conn, { onExit: () => { game = null; showMenu(); syncSettingsUi(); } });
  syncSettingsUi();
  game.lock();
  game.sfx.resume();
  return true;
}

let opening = false;
async function playLocal(opts) {
  if (game || opening) return false;
  opening = true;
  try { return startGame(await openLocal({ name: getName(), team: getTeam(), ...opts })); }
  finally { opening = false; }
}
$('playOffline').onclick = () => playLocal({
  quota: +$('quotaSel').value, difficulty: $('diffSel').value, maxRounds: +$('roundsSel').value,
  mode: $('modeSel').value, dmTime: DM_MIN[$('roundsSel').value] * 60,
});

// map inspector: an empty offline match with a free camera
$('inspectMap').onclick = async () => {
  if (await playLocal({ quota: 0, difficulty: 'beginner', maxRounds: 30, roundTime: 1e6 })) game.startInspector = true;
};
$('openModels').onclick = () => { location.href = 'models.html'; };

let joining = false, joinToken = 0, joinConn = null;
// dismissing the LAN sheet (or starting another match) abandons a connection that is still being set up
function cancelJoin() {
  if (!joining) return;
  joinToken++; joining = false; $('joinLan').disabled = false;
  if (joinConn) { joinConn.close(); joinConn = null; }
  $('lanStatus').style.color = '#9c9'; $('lanStatus').textContent = 'Connection cancelled.';
}
$('joinLan').onclick = async () => {
  if (joining || game) return;
  const host = $('serverInput').value.trim() || location.host;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + host.replace(/^\w+:\/\//, '').replace(/\/$/, '') + '/ws';
  $('lanStatus').style.color = '#9c9';
  $('lanStatus').textContent = 'Connecting to ' + url + ' …';
  const conn = new WsConnection(url, { name: getName(), team: getTeam() });
  const token = ++joinToken; joinConn = conn; joining = true; $('joinLan').disabled = true;
  try {
    await conn.ready;
    if (token !== joinToken || game) { conn.close(); return; }   // cancelled / another match started meanwhile
    joinConn = null; joining = false; $('joinLan').disabled = false;
    $('lanStatus').textContent = 'Connected.';
    startGame(conn);
  } catch (e) {
    if (token !== joinToken) return;
    $('lanStatus').style.color = '#e88';
    $('lanStatus').textContent = e.message;
  } finally {
    if (token === joinToken) { joining = false; joinConn = null; $('joinLan').disabled = false; }
  }
};

// ------------------------------------------------------------- pause menu
const cmd = (m) => game && game.conn.send({ t: 'cmd', ...m });
$('resumeBtn').onclick = () => { if (!game) return; game.closeUi(); game.lock(); };
$('teamT').onclick = () => { cmd({ c: 'team', team: 'T' }); $('resumeBtn').onclick(); };
$('teamCT').onclick = () => { cmd({ c: 'team', team: 'CT' }); $('resumeBtn').onclick(); };
const quota = (d) => {
  if (!game || !game.snap) return;
  const v = Math.max(0, Math.min(10, game.snap.cfg.quota + d));
  cmd({ c: 'quota', v });
  $('quotaVal').textContent = v;
};
$('botMinus').onclick = () => quota(-1);
$('botPlus').onclick = () => quota(1);
$('diffSel2').onchange = () => cmd({ c: 'difficulty', v: $('diffSel2').value });
$('restartBtn').onclick = () => { cmd({ c: 'restart' }); $('resumeBtn').onclick(); };
$('leaveBtn').onclick = () => game && game.exit();

// ------------------------------------------------------------- settings
// every control with data-set="key" edits settings[key]; controls sharing a key (slider + number box,
// main menu + pause menu) stay in sync, and data-show="name" elements display derived values
const QUALITY_INFO = {
  low: 'no shadows or dynamic lights, no anti-aliasing, lighter textures and details (for weak laptops)',
  medium: 'sharp static shadows, no dynamic lights',
  high: 'soft moving shadows (30 Hz), muzzle lights, 3D smoke, explosions and fire that light up the map (needs a strong GPU)',
};
const SHOW = {
  cm360: () => `≈ ${(360 / (settings.sens * 0.022) / settings.dpi * 2.54).toFixed(1)} cm / 360° at ${settings.dpi} DPI`,
  renderScale: () => Math.round(settings.renderScale * 100) + '%',
  vmFov: () => settings.vmFov,
  fov: () => settings.fov + '°',
  aspectInfo: () => {
    const a = viewAspect(), k = innerWidth / innerHeight / a;
    return k > 1.005 ? `players look ${Math.round(k * 100 - 100)}% wider; ${Math.round(2 * Math.atan(Math.tan(hipVFov() * Math.PI / 360) * a) * 180 / Math.PI)}° seen across` : settings.aspect === 'native' ? '4:3 makes players look wider, but shows less at the sides' : 'no effect: the window is not wider than that';
  },
  qualityInfo: () => {
    const aaNow = game && game.renderer.getContextAttributes().antialias;
    const aaNote = game && aaNow !== QUALITY[settings.quality].aa ? ' · anti-aliasing changes from the next match' : '';
    return QUALITY_INFO[settings.quality] + aaNote;
  },
};
const APPLY = {
  vol: () => game && game.sfx.setVolume(settings.vol),
  quality: () => game && game.applyGraphics(),
  playerContrast: () => setPlayerContrast(settings.playerContrast),
  renderScale: () => game && game.applyResolution(),
  aspect: () => game && game.applyResolution(),
  dynRes: () => { if (game && !settings.dynRes) { game.dynScale = 1; game.applyResolution(); } },
};
const setCtrls = [...document.querySelectorAll('[data-set]')];
function syncSettingsUi(skip) {
  for (const el of setCtrls) {
    if (el === skip) continue;
    const v = settings[el.dataset.set];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = typeof v === 'number' && el.type === 'number' ? +v.toFixed(2) : v;
  }
  for (const el of document.querySelectorAll('[data-show]')) el.textContent = SHOW[el.dataset.show]();
}
for (const el of setCtrls) {
  const key = el.dataset.set, live = el.type === 'range' || el.type === 'number';
  el.addEventListener(live ? 'input' : 'change', () => {
    let v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : parseFloat(el.value);
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return;   // half-typed number
      v = Math.min(+el.max || Infinity, Math.max(+el.min || 0, v));
    }
    settings[key] = v; saveSettings();
    if (APPLY[key]) APPLY[key]();
    syncSettingsUi(el);
  });
  // tidy the number box (clamped, rounded) once editing is done
  if (el.type === 'number') el.addEventListener('change', () => syncSettingsUi());
}
syncSettingsUi();

// ------------------------------------------------------------- pause menu tabs
for (const b of document.querySelectorAll('.tabs button')) {
  b.onclick = () => {
    for (const o of document.querySelectorAll('.tabs button')) o.classList.toggle('on', o === b);
    for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t.id === b.dataset.tab);
    if (b.dataset.tab === 'tabXh') drawXhPreview();
  };
}

// ------------------------------------------------------------- crosshair editor
const XH_COLORS = ['#4cff4c', '#ffffff', '#00ffff', '#ff3bd4', '#ffff40', '#ff4040', '#ffa020'];
const XH_PRESETS = {
  dot: { style: 'dot', dot: true, dotSize: 4, outline: true },
  classicdot: { style: 'classic', dot: true, dotSize: 2, size: 6, thick: 2, gap: 3, tstyle: false },
  static: { style: 'static', dot: true, dotSize: 2, size: 4, thick: 1, gap: 2, tstyle: false },
  circle: { style: 'circle', dot: true, dotSize: 3, size: 3, thick: 1, gap: 6 },
};
const xhInputs = { xhSize: 'size', xhThick: 'thick', xhGap: 'gap', xhAlpha: 'alpha', xhDotSize: 'dotSize' };
const xhChecks = { xhDot: 'dot', xhOutline: 'outline', xhT: 'tstyle', xhRecoil: 'recoil' };
function applyXh() {
  saveSettings();
  if (game) game.hud.setCrosshair(settings.xh);
  syncXhUi(); drawXhPreview();
}
function syncXhUi() {
  const xh = settings.xh;
  $('xhStyle').value = xh.style;
  $('xhColor').value = xh.color;
  for (const [id, k] of Object.entries(xhInputs)) { $(id).value = xh[k]; $(id + 'V').textContent = k === 'alpha' ? xh[k].toFixed(2) : xh[k]; }
  for (const [id, k] of Object.entries(xhChecks)) $(id).checked = !!xh[k];
  for (const sw of $('xhSwatches').children) sw.classList.toggle('on', sw.dataset.c.toLowerCase() === xh.color.toLowerCase());
}
function drawXhPreview() {
  const c = $('xhPreview'), dpr = window.devicePixelRatio || 1;
  if (c.width !== 200 * dpr) { c.width = c.height = 200 * dpr; }
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  // show the dynamic style slightly opened up so the movement spread is visible
  drawCrosshair(g, c.width / 2, c.height / 2, settings.xh, settings.xh.style === 'classic' ? 6 : 0, dpr * 1.5);
}
// there is one editor: it sits in the pause menu and visits the main menu's sheet while no match is running
const xhWrap = document.querySelector('#tabXh .xhWrap');
function placeXh(inMenu) { $(inMenu ? 'xhMenuHost' : 'tabXh').append(xhWrap); if (inMenu) { syncXhUi(); drawXhPreview(); } }
for (const el of xhWrap.querySelectorAll('.row input, .row select')) {   // (accessible names: the label before each control)
  let l = el.previousElementSibling;
  while (l && l.tagName !== 'LABEL') l = l.previousElementSibling;
  if (l) el.setAttribute('aria-label', el.id === 'xhDotSize' ? 'Center dot size' : l.textContent.trim());
}
for (const col of XH_COLORS) {
  const sw = document.createElement('span');
  sw.style.background = col; sw.dataset.c = col;
  sw.onclick = () => { settings.xh.color = col; applyXh(); };
  $('xhSwatches').appendChild(sw);
}
$('xhStyle').onchange = () => { settings.xh.style = $('xhStyle').value; applyXh(); };
$('xhColor').oninput = () => { settings.xh.color = $('xhColor').value; applyXh(); };
for (const [id, k] of Object.entries(xhInputs)) $(id).oninput = () => { settings.xh[k] = +$(id).value; applyXh(); };
for (const [id, k] of Object.entries(xhChecks)) $(id).onchange = () => { settings.xh[k] = $(id).checked; applyXh(); };
for (const b of document.querySelectorAll('[data-preset]')) b.onclick = () => { Object.assign(settings.xh, XH_PRESETS[b.dataset.preset]); applyXh(); };
$('xhReset').onclick = () => { settings.xh = { ...XH_DEFAULT, color: settings.xh.color }; applyXh(); };
syncXhUi();

// ------------------------------------------------------------- main menu: living background, player card, tips, sheets
const html = document.documentElement;
const AUTOSTART = new URLSearchParams(location.search).get('autostart') === 'offline';
if (!AUTOSTART) html.classList.remove('autostart');   // the inline head script only guesses; the exact check is here

const mm = $('mainMenu');
$('lanStatus').setAttribute('role', 'status');
let bg = null, tipTimer = 0, tipIdx = Math.floor(Math.random() * 1000);
const bgQuality = () => (QUALITY[settings.quality] ? settings.quality : 'medium');
function stopBg() { if (bg) { bg.dispose(); bg = null; } }
function startBg() {
  stopBg();
  bg = createMenuBackground($('mmStage'), $('mmDust'), bgQuality());
  const a = bg.area, t = bg.tod;
  $('mmNow').innerHTML = `Now showing<b>${a.name} <em>&middot; ${t.label}</em></b>`;
  $('mmAreaName').textContent = a.name; $('mmAreaTod').textContent = t.label; $('mmAreaLore').textContent = a.lore;
  $('mmTint').style.background = t.tint;
  $('mmPin').style.left = (a.at[0] / SIZE * 100) + '%'; $('mmPin').style.top = (a.at[1] / SIZE * 100) + '%';
  const cv = $('mmMapCv'), g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height); g.drawImage(getRadar(), 0, 0, cv.width, cv.height);
}

const TIPS = [
  'Right-click an item in the buy menu to sell it back during freeze time for a full refund.',
  'Hold the bomb button on a site to plant; stand still for 3.2 seconds. Defusing with a kit halves the time.',
  'Smoke Mid Doors to cut the map in half; flash for your teammate, not for yourself.',
  'Walk with Shift to stay silent. Bots and humans both listen for footsteps.',
  'Crouch to tighten your first shot; spray control is a pattern you can learn.',
  'SMGs stay accurate on the run and hit hardest within 8 metres; past 20 metres a rifle wins.',
  'Through the AUG and SG 553 sight the gun kicks far less, and the red dot shows where the next bullet goes.',
  'Buying the same gear as your team keeps the economy healthy: full-buy together, save together.',
  'Long A, Pit, Goose, Car: learn the callouts and your teammates will know where you are.',
  'Throw an HE where an enemy will run, not where he stands. Utility is timing.',
  'The M key opens the map overview, and F2 starts the free-fly map inspector in an offline match.',
  'Scoped rifles and snipers have two zoom levels; right-click again to cycle.',
  'Pick up a dropped weapon with E, and drop yours for a teammate with G.',
  'Low on money? An eco round saves cash for a full buy next round.',
  'Dust 2 lore: every long-range duel here has ended at least once with someone shouting "B!".',
  'Bots get smarter on Hard: they flash, smoke and rotate. Try Easy to practise your aim first.',
];
function showTip(step) {
  const el = $('mmTipText');
  tipIdx = (tipIdx + step + TIPS.length) % TIPS.length;
  el.classList.remove('in');
  setTimeout(() => { el.textContent = TIPS[tipIdx]; el.classList.add('in'); }, el.textContent ? 260 : 0);
}
$('mmTipNext').onclick = () => { showTip(1); startTips(); };
// a browser that only interprets the game's JavaScript: say so, and how to change it
setTimeout(() => {
  if (settings.slowJsOk || !interpreted()) return;
  const box = $('mmSlow'); box.querySelector('b').textContent = SLOW_JS; box.querySelector('span').textContent = SLOW_JS_FIX; box.hidden = false;
  box.querySelector('button').onclick = () => { box.hidden = true; settings.slowJsOk = true; saveSettings(); };
}, 1500);
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
// auto-rotation pauses while the tip is hovered/focused and is off entirely with reduced motion (use the next button)
function startTips() {
  clearInterval(tipTimer);
  if (!REDUCED) tipTimer = setInterval(() => { if (!document.hidden && !mm.querySelector('.mm-tip:hover, .mm-tip:focus-within')) showTip(1); }, 9000);
}

// procedural emblem: seeded from the name + a re-rollable salt, tinted by the chosen team
let avatarSalt = 0;
try { avatarSalt = +localStorage.getItem('csd2avatar') || Math.floor(Math.random() * 1e6); localStorage.setItem('csd2avatar', String(avatarSalt)); } catch { avatarSalt = 1; }
function drawAvatar() {
  const c = $('mmAvatar'), g = c.getContext('2d'), S = c.width, team = $('teamSel').value;
  let h = 2166136261 ^ avatarSalt;
  for (const ch of $('nameInput').value) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hue = team === 'CT' ? 212 + rnd() * 14 : team === 'T' ? 30 + rnd() * 14 : Math.floor(rnd() * 360);
  const c1 = `hsl(${hue} 55% 32%)`, c2 = `hsl(${hue} 60% 14%)`, fg = `hsl(${(hue + 20) % 360} 85% 74%)`, fg2 = `hsl(${hue} 70% 55%)`;
  const bgG = g.createLinearGradient(0, 0, S, S); bgG.addColorStop(0, c1); bgG.addColorStop(1, c2);
  g.clearRect(0, 0, S, S); g.fillStyle = bgG; g.fillRect(0, 0, S, S);
  g.save(); g.translate(S / 2, S / 2); g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 3;
  for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(-S, i * 18 - S / 2); g.lineTo(S, i * 18 + S / 2); g.stroke(); }
  g.strokeStyle = fg; g.fillStyle = fg; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
  const kind = Math.floor(rnd() * 6), R = S * 0.3;
  if (kind === 0) { for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-R, -R * 0.5 + i * R * 0.6); g.lineTo(0, -R * 0.05 + i * R * 0.6); g.lineTo(R, -R * 0.5 + i * R * 0.6); g.stroke(); } }
  else if (kind === 1) { g.beginPath(); g.arc(0, 0, R * 0.7, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -R * 1.15); g.lineTo(0, -R * 0.35); g.moveTo(0, R * 1.15); g.lineTo(0, R * 0.35); g.moveTo(-R * 1.15, 0); g.lineTo(-R * 0.35, 0); g.moveTo(R * 1.15, 0); g.lineTo(R * 0.35, 0); g.stroke(); }
  else if (kind === 2) { const n = 5 + Math.floor(rnd() * 3); g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R * 0.45 : R * 1.05, an = i * Math.PI / n - Math.PI / 2; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); g.fill(); }
  else if (kind === 3) { for (let i = 0; i < 3; i++) { const r = R * (1.1 - i * 0.35); g.strokeStyle = i % 2 ? fg2 : fg; g.beginPath(); g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); g.stroke(); } }
  else if (kind === 4) { g.beginPath(); g.moveTo(0, -R * 1.1); g.lineTo(R, R * 0.8); g.lineTo(-R, R * 0.8); g.closePath(); g.stroke(); g.fillStyle = fg2; g.beginPath(); g.arc(0, R * 0.15, R * 0.22, 0, 7); g.fill(); }
  else { g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.fillStyle = fg2; g.beginPath(); g.arc(0, 0, R * 0.45, 0, 7); g.fill(); g.beginPath(); g.moveTo(-R * 1.2, R * 1.2); g.lineTo(R * 1.2, -R * 1.2); g.stroke(); }
  g.restore();
  g.fillStyle = fg; const pips = 1 + Math.floor(rnd() * 4);
  for (let i = 0; i < pips; i++) { g.beginPath(); g.arc(12 + i * 13, S - 12, 4, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, S - 3, S - 3);
}
$('mmReroll').onclick = () => { avatarSalt = Math.floor(Math.random() * 1e6); try { localStorage.setItem('csd2avatar', String(avatarSalt)); } catch { /* ignore */ } drawAvatar(); };
$('nameInput').addEventListener('input', drawAvatar);

// team segmented control drives the (kept) #teamSel select, and the accent colour of the whole menu
function syncTeam() {
  const v = $('teamSel').value;
  mm.dataset.team = v;
  for (const b of document.querySelectorAll('#mmTeamSeg button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  drawAvatar();
}
for (const b of document.querySelectorAll('#mmTeamSeg button')) b.onclick = () => { $('teamSel').value = b.dataset.v; syncTeam(); };
$('teamSel').addEventListener('change', syncTeam);

const DIFF = { beginner: 'Beginner', easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' };
const DM_MIN = { 6: 5, 16: 10, 24: 12, 30: 15 };   // Deathmatch: the match length select picks minutes instead of rounds
const RND_TXT = { 6: 'Quick (6 rounds)', 16: 'Short (MR8 · 16 rounds)', 24: 'Competitive (MR12 · 24 rounds)', 30: 'Long (MR15 · 30 rounds)' };
function syncSummary() {
  const n = $('quotaSel').value, dm = $('modeSel').value === 'dm', lab = $('modeSel').value === 'lab';
  for (const id of ['quotaSel', 'diffSel', 'roundsSel']) $(id).disabled = lab;
  const r = +$('roundsSel').value;
  for (const o of $('roundsSel').options) o.textContent = dm ? `${DM_MIN[o.value]} minutes` : RND_TXT[o.value];
  $('playSummary').textContent = lab ? 'Practice range · everything free · place bots and dummies with N, read the damage beside them' : dm
    ? `Deathmatch · ${n * 2} players, everyone vs everyone · ${DIFF[$('diffSel').value]} · ${DM_MIN[r]} min: pistols → light → medium → heavy, all free`
    : `${n} v ${n} vs bots · ${DIFF[$('diffSel').value]} · ${r} rounds (MR${Math.floor(r / 2)}, overtime MR3)`;
}
for (const id of ['modeSel', 'quotaSel', 'diffSel', 'roundsSel']) $(id).addEventListener('change', syncSummary);

// sheets (LAN / settings / crosshair / controls)
let sheet = null, sheetFrom = null;
const shell = mm.querySelector('.mm-shell');
function openSheet(id) {
  closeSheet(true);
  if (id === 'sheetXh') placeXh(true);
  sheet = $(id); sheetFrom = document.activeElement;
  sheet.classList.remove('hidden'); shell.inert = true;
  (sheet.querySelector('input, select') || sheet.querySelector('button')).focus({ preventScroll: true });
}
function closeSheet(quiet) {
  if (!sheet) return;
  if (sheet.id === 'sheetLan') cancelJoin();
  sheet.classList.add('hidden'); shell.inert = false;
  if (!quiet && sheetFrom && sheetFrom.focus) sheetFrom.focus({ preventScroll: true });
  sheet = null; sheetFrom = null;
}
for (const b of mm.querySelectorAll('[data-sheet]')) b.onclick = () => openSheet(b.dataset.sheet);
for (const w of mm.querySelectorAll('[data-sheet-root]')) {
  w.addEventListener('mousedown', (e) => { if (e.target === w) closeSheet(); });
  w.querySelector('[data-close]').onclick = () => closeSheet();
}
mm.addEventListener('keydown', (e) => {
  if (!sheet) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(); }
  else if (e.key === 'Tab') {   // keep Tab inside the open dialog
    const f = [...sheet.querySelectorAll('input, select, button')].filter(x => !x.disabled && x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
});
// sheet rows use plain <label> text: expose it as the accessible name of the control in the same row
for (const el of mm.querySelectorAll('.mm-sheet .row [data-set]')) {
  const lab = el.closest('.row').querySelector('label');
  if (lab && !el.getAttribute('aria-label')) el.setAttribute('aria-label', lab.textContent.trim());
}
// Up/Down/Home/End walk the button column
$('mmNav').addEventListener('keydown', (e) => {
  const bs = [...$('mmNav').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  let n = -1;
  if (e.key === 'ArrowDown') n = (i + 1) % bs.length; else if (e.key === 'ArrowUp') n = (i - 1 + bs.length) % bs.length;
  else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = bs.length - 1;
  if (n >= 0) { e.preventDefault(); bs[n].focus(); }
});

// graphics preset change: swap the background between the 3D flythrough and the static skyline
for (const el of document.querySelectorAll('select[data-set="quality"]')) el.addEventListener('change', () => { if (!game && bg) startBg(); });

function showMenu() {
  clearTimeout(leaveTimer);
  html.classList.remove('autostart');
  shell.inert = false;
  mm.classList.remove('hidden', 'leaving', 'entering');
  void mm.offsetWidth; mm.classList.add('entering');
  syncTeam(); syncSummary();
  startBg(); showTip(1); startTips();
  $('playOffline').focus({ preventScroll: true });
}
function hideMenu() {
  closeSheet(true); shell.inert = true;   // no keyboard input reaches the menu while it fades out
  stopBg(); clearInterval(tipTimer);
  clearTimeout(leaveTimer);
  if (html.classList.contains('autostart')) { mm.classList.add('hidden'); return; }
  mm.classList.add('leaving');
  leaveTimer = setTimeout(() => mm.classList.replace('leaving', 'hidden'), 400);
}

// ?autostart=offline — skip the menu (handy for quick testing)
if (AUTOSTART) $('playOffline').onclick();
else showMenu();
