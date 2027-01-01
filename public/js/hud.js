// DOM heads-up display: vitals, ammo, timer, killfeed, radar, buy menu, scoreboard,
// canvas crosshair (customisable), sniper scope overlay, flash / smoke screen overlays.
import { WEAPONS, BUY_MENU, GRENADES, itemInfo, fireModeLabel, DM_PHASES, dmAllowed, spareAmmo, accurateRange } from '../shared/weapons.js';
import { makeRadarCanvas } from './world.js';
import { iconHtml } from './icons.js';
import { KNIVES, knifeOf, weaponModel } from '../shared/knives.js';
import { SIZE, CALLOUTS as PLACES, calloutAt, HERE } from '../shared/map.js';
import { DUST2 } from '../shared/map-id.js';
import { LEGACY_GROW } from '../shared/map-mesh.js';
import { MAP_ID, MAPS } from '../shared/map-id.js';

const $ = (id) => document.getElementById(id);
// per-frame HUD writes only touch the DOM when the value changed (each write costs a style / layout pass)
const shown = new Map();
const setText = (id, v) => { v = String(v); if (shown.get(id) !== v) { shown.set(id, v); $(id).textContent = v; } };
const setHtml = (id, v) => { if (shown.get(id) !== v) { shown.set(id, v); $(id).innerHTML = v; } };
const setWidth = (id, v) => { const k = id + '.w'; if (shown.get(k) !== v) { shown.set(k, v); $(id).style.width = v; } };
const setStyle = (id, prop, v) => { const k = id + '.' + prop; if (shown.get(k) !== v) { shown.set(k, v); $(id).style[prop] = v; } };
const setClass = (id, cls, on) => { const k = id + '!' + cls; if (shown.get(k) !== on) { shown.set(k, on); $(id).classList.toggle(cls, on); } };
const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CALLOUTS = DUST2 ? PLACES : PLACES.filter((c, i) => PLACES.findIndex(d => d[0] === c[0]) === i);   // (labels: a long place has several points, one name is enough)
// small callouts only appear as your location, not as radar labels (they would overlap)
const RADAR_SKIP = new Set(DUST2 ? ['Goose', 'Side Pit', 'Stairs', 'Big Box', 'Back Site', 'Xbox', 'A Car', 'A Long', 'Mid Doors', 'Jump boxes', 'A Default', 'Blue', 'B Tunnel', 'Tunnels', 'T Ramp', 'Top Mid', 'Pit', 'B Plat', 'A Short']
  : HERE.QUIET);
// the kill cards' signs (24 x 24): a bullet, and for a headshot a skull
const KC_KILL = '<path d="M12 1c3 2.6 4.5 5.800 4.500 9.200V14h-9v-3.800C7.500 6.800 9 3.600 12 1zM7.500 15.500h9V21h-9zM6.500 22h11v1.500h-11z"/>';
const KC_HEAD = '<path fill-rule="evenodd" d="M12 1.500c5.500 0 9.500 3.800 9.500 9 0 3.300-1.500 5.700-3.700 7.100V21.500c0 .6-.4 1-1 1H14.600v-2.700h-1.500v2.700h-2.200v-2.700H9.400v2.700H7.200c-.6 0-1-.4-1-1v-3.900C4 16.200 2.500 13.800 2.500 10.500c0-5.200 4-9 9.500-9zM8.200 9.200a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM15.800 9.200a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 14.200l-1.300 2.700h2.600z"/>';
const kcSvg = (d, c) => `<svg viewBox="0 0 24 24"${c ? ` class="${c}"` : ''}>${d}</svg>`;
// kill feed signs: how the kill was made
const KF_SIGN = {
  bl: ['killer was flashed', '<path fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M2 12.500C4.500 8 8 6 12 6s7.500 2 10 6.500C19.500 17 16 19 12 19S4.500 17 2 12.500z"/><circle cx="12" cy="12.500" r="3.200"/><path stroke="#000" stroke-width="5" d="M4.500 21.500l15-18"/><path stroke="currentColor" stroke-width="2.400" stroke-linecap="round" d="M4.500 21.500l15-18"/>'],
  air: ['in the air', '<path d="M23.500 2C16 1.500 7 2.500.5 8c4.500 1 9 .7 13-.8C10.500 9.700 7 11.200 3 12c3.700 1.500 8 1.200 11.800-.8C12.600 13.700 10 15.400 6.800 16.500c3.300 1 7 .4 10-1.800-1.200 2.500-2.800 4.500-5.300 6.300C18.500 20 23.500 13 23.500 2z"/>'],
  ns: ['no scope', '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.200"/><path fill="none" stroke="currentColor" stroke-width="1.900" d="M12 .8v8M12 15.200v8M.8 12h8M15.200 12h8"/><path stroke="#000" stroke-width="5" d="M3.500 20.500l17-17"/><path stroke="currentColor" stroke-width="2.400" stroke-linecap="round" d="M3.500 20.500l17-17"/>'],
  sm: ['through smoke', '<circle cx="6" cy="15.500" r="4.800"/><circle cx="11" cy="8.500" r="5.500"/><circle cx="17.500" cy="11" r="4.500"/><circle cx="18.500" cy="16.500" r="4.200"/><circle cx="12" cy="16.500" r="5"/><path fill="none" stroke="#000" stroke-width="1.700" stroke-linecap="round" d="M8 9.500a3.200 3.200 0 1 1 4.500 2.500M14.500 17.500a3 3 0 1 1 3.500-3M4.500 16.500a2.300 2.300 0 1 1 3.500 1.500"/>'],
  wb: ['through a wall', '<path d="M4.500 1h6.700v4H4.500zM12.800 1h6.700v4h-6.700zM4.500 6.500h3v2.700h-3zM9 6.500h6.500v2.700H9zM17 6.500h2.500v2.700H17zM4.500 16.300h3v1.700h-3zM9 16.300h6.500v1.700H9zM17 16.300h2.500v1.700H17zM4.500 19.500h6.700v3.500H4.500zM12.800 19.500h6.700v3.500h-6.700z"/><path d="M0 11.600h18V9.300l6 3.400-6 3.400v-2.300H0z"/>'],
  hs: ['headshot', KC_HEAD],
};
// Deathmatch standing: the most kills first, ties by the fewer deaths (as sim.dmEnd picks the winner)
const dmRank = (players) => [...players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
// scoreboard, round history: how a round was won (24 x 24)
const ROUND_WHY = {
  elim: ['the enemy team eliminated', KC_HEAD],
  bomb: ['the bomb went off', '<path d="M12 1l2.200 6 5.800-3-2 6.200 5.500 2.300-5.700 2 2.700 6-6-2.700L12 23l-2.300-5.400-6.200 2.900 2.900-6.200L1 12.200l5.600-2.200L4 4l5.900 3z"/>'],
  defuse: ['the bomb defused', '<path d="M5 1.500l4 1 4 9.500 1.500-1.500L18 2.500l3 1-3 9.500-3 2.500 4 6-3.500 2.500-4-7.500-4 7.500L4 21.500l4.500-7L7 12z"/>'],
  time: ['time ran out', '<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.300 4v7l5.200 3.200 1.400-2.200-4-2.400V6z"/>'],
};
const TEAM_NAME = { CT: 'Counter-Terrorists', T: 'Terrorists' };
// one column per round, a team's row has a sign in the rounds it won (in the colour of the side it then played); gaps
// where the sides swap and where overtime starts
function roundHistory(snap, order) {
  const hist = snap.hist || [], len = snap.maxRounds, ot = snap.otLen || 6, n = Math.max(len + (snap.ot || 0) * ot, hist.length);
  const gapAfter = (r) => r < len ? r === Math.floor(len / 2) : (r - len) % Math.floor(ot / 2) === 0;
  let cols = '';
  for (let r = 1; r <= n; r++) {
    const h = hist[r - 1], sign = (t) => h && h[0] === t ? `<svg class="${h[1]}" viewBox="0 0 24 24">${ROUND_WHY[h[2]][1]}</svg>` : '';
    const tip = h ? ` title="Round ${r} · ${TEAM_NAME[h[1]]} · ${ROUND_WHY[h[2]][0]}"` : '';
    cols += `<div class="${r === snap.round && !h ? 'now' : ''}${r < n && gapAfter(r) ? ' gap' : ''}"${tip}><span>${sign(order[0])}</span><em>${r}</em><span>${sign(order[1])}</span></div>`;
  }
  return `<div class="sbHist">${cols}</div>`;
}
// what a player carries, as icons: main gun and pistol, grenades, then bomb, kit and armour
function loadout(p) {
  const name = (id) => esc(WEAPONS[id]?.name || id);
  const guns = [p.i1, p.i2].map((w, i) => w ? iconHtml(w[0], i ? 13 : 17, i && p.i1 ? '#9c9584' : '#eee7d6', name(w[0])) : '').join('');
  let nades = '';
  if (p.g) for (const id of GRENADES) for (let i = 0; i < (p.g[id] || 0); i++) nades += iconHtml(id, 15, NADE_COLOR[id], name(id));
  const gear = (p.c4 ? iconHtml('c4', 15, '#ff6a4a', 'carrying the bomb') : '') + (p.defuser ? iconHtml('kit', 15, '#7fc0ff', 'defuse kit') : '') +
    (p.armor > 0 ? iconHtml(p.helmet ? 'helmet' : 'vest', 14, '#c9d2da', p.helmet ? 'kevlar and helmet' : 'kevlar') : '');
  return [guns, nades, gear];
}
// shop items whose icon goes by another name
const SHOP_ICON = { kevlar: 'vest', helmet: 'helmet', defuser: 'kit' };
function itemCard({ id, it, price, why }) {
  const bar = (label, v, max, text) => `<span>${label}</span><i style="--v:${Math.round(100 * Math.min(1, v / max))}%"></i><b>${text}</b>`;
  let st = '';
  if (it.mag) st = bar('Damage', it.damage * (it.pellets || 1), 120, it.pellets ? `${it.damage}×${it.pellets}` : it.damage) + bar('Fire rate', 60 / it.rof, 1000, Math.round(60 / it.rof) + ' rpm') +
    bar('Armor pen', it.pen, 1, Math.round(it.pen * 100) + '%') + bar('Range', accurateRange(it), 60, Math.round(accurateRange(it)) + ' m') +
    bar('Magazine', it.mag, 60, `${it.mag} / ${spareAmmo(it, it.reserve)}`) + bar('Kill reward', it.reward, 900, '$' + it.reward);
  else if (it.nade === 'he') st = bar('Damage', it.damage, 120, it.damage) + bar('Radius', it.radius, 12, it.radius.toFixed(1) + ' m');
  const art = iconHtml(SHOP_ICON[id] || id, it.mag ? 40 : 46, '#f3ead8');
  return `<div class="art">${art}<span>${it.name}${price ? ' · $' + price : ''}</span>${why ? `<span style="color:${why === 'Owned' ? '#8ee07a' : '#ff8a70'};font-weight:400">${why}</span>` : ''}</div><div class="st">${st}</div>`;
}
const kfSign = (e, k) => e[k] ? `<i class="ks ${k}" title="${KF_SIGN[k][0]}">${kcSvg(KF_SIGN[k][1])}</i>` : '';
const KC_MAX = 5, KC_STEP = 12;   // cards side by side at most, degrees between two
const NADE_SHORT = { hegrenade: 'HE', flashbang: 'Flash', smokegrenade: 'Smoke', molotov: 'Molotov', incgrenade: 'Incendiary' };
const NADE_COLOR = { hegrenade: '#9fbf4a', flashbang: '#e8ecf0', smokegrenade: '#b9bfb0', molotov: '#ff8c3a', incgrenade: '#ff6a4a' };

export const XH_DEFAULT = { style: 'classic', color: '#4cff4c', size: 6, thick: 2, gap: 3, dot: true, dotSize: 2, outline: true, outlineW: 1, alpha: 1, tstyle: false, recoil: false };

// Draws a crosshair centred on (cx, cy) in canvas pixels. gap = extra dynamic spread in px.
export function drawCrosshair(g, cx, cy, xh, spread = 0, scale = 1) {
  const col = xh.color, a = xh.alpha, ring = xh.style === 'circle' || xh.style === 'dcircle', o = Math.max(1, Math.round((xh.outlineW || 1) * scale));
  const th = Math.max(1, Math.round(xh.thick * scale)), len = Math.round(xh.size * scale);
  const gap = Math.round((xh.gap + (xh.style === 'classic' || xh.style === 'dcircle' ? spread : 0)) * scale);
  const ox = Math.round(cx - th / 2), oy = Math.round(cy - th / 2);
  const rects = []; let dot = null;
  if (xh.style !== 'dot' && !ring && len > 0) {
    if (!xh.tstyle) rects.push([ox, oy - gap - len, th, len]);
    rects.push([ox, oy + th + gap, th, len], [ox - gap - len, oy, len, th], [ox + th + gap, oy, len, th]);
  }
  if (xh.dot || xh.style === 'dot') {
    const d = Math.max(1, Math.round(xh.dotSize * scale));
    dot = [Math.round(cx - d / 2) + d / 2, Math.round(cy - d / 2) + d / 2, d / 2];   // (on whole pixels, like the lines)
  }
  const disc = (r) => { g.beginPath(); g.arc(dot[0], dot[1], r, 0, 7); g.fill(); };
  g.globalAlpha = a;
  if (ring) {
    const r = Math.max(0, gap + len) + th, d = xh.dot && Math.max(1, Math.round(xh.dotSize * scale)) & 1 ? 0.5 : 0; cx += d; cy += d;   // (round an odd dot, which has no whole pixel in the middle)
    g.lineWidth = th;
    if (xh.outline) { g.strokeStyle = '#000'; g.lineWidth = th + 2 * o; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.lineWidth = th; }
    g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  }
  if (xh.outline) { g.fillStyle = '#000'; for (const [x, y, w, h] of rects) g.fillRect(x - o, y - o, w + 2 * o, h + 2 * o); if (dot) disc(dot[2] + o); }
  g.fillStyle = col;
  for (const [x, y, w, h] of rects) g.fillRect(x, y, w, h);
  if (dot) { const [x, y, r] = dot; if (r > 1) disc(r); else g.fillRect(x - r, y - r, 2 * r, 2 * r); }   // (one or two pixels can not be round: a circle there is only a blur)
  g.globalAlpha = 1;
}

export class Hud {
  constructor() {
    this.el = $('hud');
    this.radarBg = makeRadarCanvas(3);
    this.radarCtx = $('radarCanvas').getContext('2d');
    this.bPhase = 0; this.bT = 0; this.dKey = [-1, -1, -1]; this.dStr = ['', '', '']; this.bombSpotted = false; this.c4Seen = null; this.mA = 1;   // C4 pulse phase / cached distance labels
    this.centerUntil = 0;
    this.centerOn = true;   // the first tick clears #center left over from the last match
    this.lastMoney = null;
    this.moneyDeltaUntil = 0;
    this.xh = { ...XH_DEFAULT };
    this.chCanvas = $('chCanvas'); this.chCtx = this.chCanvas.getContext('2d'); this.chKey = '';
    this.scCanvas = $('scopeCanvas'); this.scCtx = this.scCanvas.getContext('2d'); this.scKey = ''; this.scopeOn = false; this.scopeAt = 0;
    this.ammoKey = ''; this.slotKey = '';
    this.noticeUntil = 0; this.buyCat = -1; this.buyLists = [];
    this.refundMode = false;
    this.lab = false;   // practice range: everything is free and without a clock
  }
  show(v) { this.el.classList.toggle('hidden', !v); if (!v) this.burnOff(); }
  setCrosshair(xh) { this.xh = { ...XH_DEFAULT, ...xh }; this.xhKey = JSON.stringify(this.xh); this.chKey = ''; }

  vitals(me, snap, now, cur, watching = false, myId = me.id) {   // watching: me is the player the death cam / spectator view follows
    if ((!me.alive || watching) && this.burnT) this.burnOff();   // no flames over the death cam / spectating
    setText('hp', me.alive ? me.hp : 0);
    setWidth('hpBar', (me.alive ? me.hp : 0) + '%');
    $('hpBox').classList.toggle('low', me.alive && me.hp <= 25);
    setText('armor', me.armor);
    setWidth('armorBar', me.armor + '%');
    setText('armorLbl', me.helmet ? '⛑' : '◈');
    if (this.lastMoney !== null && me.money !== this.lastMoney) {
      const d = me.money - this.lastMoney;
      $('moneyDelta').textContent = (d > 0 ? '+$' : '-$') + Math.abs(d);
      $('moneyDelta').style.color = d > 0 ? '#8ee07a' : '#ff6a5a';
      this.moneyDeltaUntil = now + 2.5;
    }
    if (now > this.moneyDeltaUntil && this.moneyDeltaUntil !== -1) { $('moneyDelta').textContent = ''; this.moneyDeltaUntil = -1; }
    this.lastMoney = me.money;
    setText('money', this.lab ? '∞' : me.money);
    setClass('moneyBox', 'hidden', !!snap.cfg && snap.cfg.mode === 'dm');   // (Deathmatch: everything is free)
    this.ammo(me, cur, !!snap.cfg && (snap.cfg.mode === 'dm' || this.lab));
    const ic = [];
    if (me.c4) ic.push('<span class="c4">C4</span>');
    if (me.defuser) ic.push('<span class="kit">DEFUSE KIT</span>');
    setHtml('icons', ic.join(''));
    // weapon slots (right side)
    const nades = me.g ? GRENADES.filter(g => me.g[g] > 0) : [];
    let gk = '';
    if (me.g) for (const k in me.g) gk += k + ':' + me.g[k] + ',';
    const sk = (me.i1 && me.i1[0]) + '|' + (me.i2 && me.i2[0]) + '|' + me.kn + '|' + me.c4 + '|' + cur.slot + '|' + cur.nade + '|' + gk;
    if (sk !== this.slotKey) {
      this.slotKey = sk;
      const sl = [];
      const row = (n, label, on) => sl.push(`<div class="${on ? 'on' : ''}"><b>${n}</b>${label}</div>`);
      if (me.i1) row(1, WEAPONS[me.i1[0]].name, cur.slot === 1);
      if (me.i2) row(2, WEAPONS[me.i2[0]].name, cur.slot === 2);
      row(3, KNIVES[knifeOf(me.kn)].name, cur.slot === 3);
      if (nades.length) {
        const pills = nades.map(g => `<span class="np${cur.slot === 4 && cur.nade === g ? ' sel' : ''}" style="--c:${NADE_COLOR[g]}">${NADE_SHORT[g]}${me.g[g] > 1 ? ' ×' + me.g[g] : ''}</span>`).join('');
        row(4, pills, cur.slot === 4);
      }
      if (me.c4) row(5, 'C4', cur.slot === 5);
      $('slots').innerHTML = sl.join('');
    }
    // top bar
    const dm = !!snap.cfg && snap.cfg.mode === 'dm';
    setClass('topBar', 'dm', dm);
    if (dm) {
      const ranked = dmRank(snap.players), at = ranked.findIndex(p => p.id === myId), mine = ranked[at], other = ranked[at === 0 ? 1 : 0];
      setText('aliveCT', mine ? '#' + (at + 1) : ''); setText('sCT', mine ? mine.kills : '');
      setText('sT', other ? other.kills : ''); setText('aliveT', other ? other.name : '');
    } else {
      setText('sT', snap.score.T); setText('sCT', snap.score.CT);
      let aT = 0, aCT = 0;
      for (const p of snap.players) if (p.alive) p.team === 'T' ? aT++ : aCT++;
      setText('aliveT', '●'.repeat(aT)); setText('aliveCT', '●'.repeat(aCT));
    }
    const tm = $('timer');
    if (snap.bomb && snap.bomb.st === 'planted' && snap.phase === 'live') {
      // last 10 s: the clock shows the countdown with one decimal (no 'C4' label) and pulses red (CS hides the fuse until then)
      const crit = snap.bomb.left <= 10;
      setText('timer', crit ? Math.max(0, snap.bomb.left).toFixed(1) : 'C4'); tm.classList.add('bomb'); tm.classList.toggle('crit', crit);
    }
    else { tm.classList.remove('bomb', 'crit'); setText('timer', this.lab ? '∞' : snap.phase === 'freeze' || snap.phase === 'live' ? fmtTime(snap.left) : '0:00'); }
    setText('roundInfo', snap.phase === 'gameover' ? 'MATCH OVER' : roundLabel(snap, true));
  }

  // ammo panel: big mag count, reserve, and a row of rounds
  ammo(me, cur, endless = false) {   // endless: the spare ammo never runs out (Deathmatch)
    const W = WEAPONS[cur.wid] || {};
    const mag = me.w === cur.wid ? me.mag : (cur.slot === 1 && me.i1 ? me.i1[1] : cur.slot === 2 && me.i2 ? me.i2[1] : 0);
    const res = me.w === cur.wid ? me.res : (cur.slot === 1 && me.i1 ? me.i1[2] : cur.slot === 2 && me.i2 ? me.i2[2] : 0);
    const reloading = me.rl >= 0 && me.w === cur.wid;   // (no PRESS R then)
    const key = [cur.wid, mag, res, reloading, cur.slot === 4 && me.g ? me.g[cur.wid] : 0, cur.burst, endless, me.kn].join('|');
    if (key === this.ammoKey) return;
    this.ammoKey = key;
    $('wname').textContent = (W.melee ? KNIVES[knifeOf(me.kn)].name : W.name) || '';
    // fire mode next to the weapon name; switchable guns (Glock / FAMAS) are highlighted
    const fm = $('fmode'), label = fireModeLabel(W, cur.burst);
    fm.textContent = label;
    fm.className = label ? (W.burst ? 'sw' : '') + (cur.burst ? ' burst' : '') : 'hidden';
    fm.title = W.burst ? 'RMB: switch fire mode' : '';
    if (W.mag) {
      $('ammo').innerHTML = `<span class="${mag <= W.mag * 0.25 ? 'lowammo' : ''}">${mag}</span><small> / ${endless ? '∞' : spareAmmo(W, res) + (W.shells ? '' : ' mag')}</small>`;
      const n = Math.min(W.mag, 40), filled = Math.round(mag / W.mag * n);
      let h = '';
      for (let i = 0; i < n; i++) h += `<i class="${i < filled ? '' : 'e'}"></i>`;
      $('rounds').innerHTML = h;
      $('rounds').className = W.mag > 25 ? 'thin' : '';
    } else if (W.type === 'grenade') {
      $('ammo').innerHTML = `<span>${me.g ? me.g[cur.wid] || 0 : 0}</span><small> ×</small>`;
      $('rounds').innerHTML = '';
    } else { $('ammo').innerHTML = ''; $('rounds').innerHTML = ''; }
    $('reloadLbl').textContent = !reloading && W.mag && mag === 0 && res > 0 ? 'PRESS R' : '';
  }

  center(html, dur, now) { $('center').innerHTML = html; this.centerUntil = now + dur; this.centerOn = true; }
  // short notice such as "Switched to burst-fire mode"
  notice(text, now, dur = 1.8) { const n = $('notice'); n.textContent = text; n.style.opacity = 1; this.noticeUntil = now + dur; }
  tick(now) {
    if (this.centerOn && now > this.centerUntil) { $('center').innerHTML = ''; this.centerOn = false; }
    if (this.noticeUntil && now > this.noticeUntil) { $('notice').style.opacity = 0; this.noticeUntil = 0; }
  }
  // spawn protection: s = seconds left (0 = none), ending = the player has moved, turned or shot
  protect(s, ending) {
    setClass('prot', 'hidden', !(s > 0));
    if (!(s > 0)) return;
    setClass('prot', 'ending', !!ending);
    setText('protT', s > 1 ? Math.ceil(s) : s.toFixed(1));
  }
  hint(text) { if (shown.get('hint') !== text) { shown.set('hint', text); $('hint').textContent = text; } }
  progress(label, frac) {
    const show = frac !== null && frac >= 0;
    setClass('progress', 'hidden', !show);
    setClass('progressLbl', 'hidden', !show);
    if (show) { const w = (Math.min(1, frac) * 100) + '%'; if (shown.get('progress.w') !== w) { shown.set('progress.w', w); $('progress').firstElementChild.style.width = w; } setText('progressLbl', label); }
  }

  // canvas crosshair, redrawn only when something visible changes
  // dot: the red dot of a rifle's sight instead; it grows and blurs while the shot would be inaccurate
  crosshair(spread, visible, ox = 0, oy = 0, dot = false) {
    const c = this.chCanvas;
    setStyle('chCanvas', 'display', visible ? 'block' : 'none');
    if (!visible) { this.chKey = ''; return; }
    const dpr = window.devicePixelRatio || 1, S = 320;
    if (c.width !== Math.round(S * dpr)) { c.width = c.height = Math.round(S * dpr); c.style.width = c.style.height = S + 'px'; this.chKey = ''; }
    const key = Math.round(spread) + '|' + Math.round(ox) + '|' + Math.round(oy) + '|' + (dot ? 'dot' : this.xhKey || (this.xhKey = JSON.stringify(this.xh)));
    if (key === this.chKey) return;
    this.chKey = key;
    const g = this.chCtx;
    g.clearRect(0, 0, c.width, c.height);
    const x = c.width / 2 + Math.round(ox * dpr), y = c.height / 2 + Math.round(oy * dpr);
    if (!dot) { drawCrosshair(g, x, y, this.xh, Math.min(spread, 110), dpr); return; }
    const blur = Math.min(10, spread * 0.12);
    g.save();
    g.shadowColor = 'rgba(255,40,30,0.9)'; g.shadowBlur = (6 + blur) * dpr;
    g.fillStyle = `rgba(255,45,35,${Math.max(0.45, 1 - blur / 16).toFixed(2)})`;
    g.beginPath(); g.arc(x, y, (3 + blur * 0.45) * dpr, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // sniper scope: dark surround, lens vignette, reticle that blurs/thickens while inaccurate
  // kind 'sight' (AUG / SG 553): no black surround, just a soft vignette (its red dot: crosshair)
  scope(on, spreadPx = 0, now = 0, kind = 'scope') {
    const c = this.scCanvas;
    if (on && !this.scopeOn) this.scopeAt = now;
    this.scopeOn = on;
    setClass('scopeCanvas', 'hidden', !on);
    if (!on) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; this.scKey = ''; }
    const anim = Math.min(1, (now - this.scopeAt) / 0.12);
    const blur = kind === 'sight' ? 0 : Math.min(10, spreadPx * 0.12);
    const key = [kind, W, H, anim.toFixed(2), blur.toFixed(1)].join('|');
    if (key === this.scKey) return;
    this.scKey = key;
    const g = this.scCtx, cx = W / 2, cy = H / 2;
    if (kind === 'sight') { this.drawSight(g, W, H, anim, dpr); return; }
    const R = H * 0.47 * (1.12 - 0.12 * (1 - Math.pow(1 - anim, 3)));
    g.clearRect(0, 0, W, H);
    // surround
    g.fillStyle = '#000';
    g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, cy, R, 0, Math.PI * 2, true); g.fill();
    // lens: slight tint + vignette toward the rim
    const vg = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R);
    vg.addColorStop(0, 'rgba(10,25,40,0.04)'); vg.addColorStop(0.75, 'rgba(0,0,0,0.18)'); vg.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = vg; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // lens glint
    const gl = g.createRadialGradient(cx - R * 0.45, cy - R * 0.5, 0, cx - R * 0.45, cy - R * 0.5, R * 0.6);
    gl.addColorStop(0, 'rgba(255,255,255,0.05)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // reticle
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    if (blur > 0.3) g.filter = `blur(${blur.toFixed(1)}px)`;
    const thin = Math.max(1, Math.round(dpr)), thick = Math.max(3, Math.round(4 * dpr));
    const alpha = Math.max(0.35, 1 - blur / 14);
    g.fillStyle = `rgba(0,0,0,${alpha})`;
    g.fillRect(cx - R, cy - thin / 2, 2 * R, thin);
    g.fillRect(cx - thin / 2, cy - R, thin, 2 * R);
    const inner = R * 0.42;
    g.fillRect(cx - R, cy - thick / 2, R - inner, thick); g.fillRect(cx + inner, cy - thick / 2, R - inner, thick);
    g.fillRect(cx - thick / 2, cy + inner, thick, R - inner);
    g.fillRect(cx - thick / 2, cy - R, thick, R - inner);
    g.restore();
  }

  // rifle sight: darkened edges and a thin housing ring around a clear lens
  drawSight(g, W, H, anim, dpr) {
    const cx = W / 2, cy = H / 2, ease = 1 - Math.pow(1 - anim, 3);
    const R = H * 0.44 * (1.15 - 0.15 * ease);
    g.clearRect(0, 0, W, H);
    const vg = g.createRadialGradient(cx, cy, R * 0.82, cx, cy, Math.hypot(cx, cy));
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.12, 'rgba(0,0,0,0.55)'); vg.addColorStop(1, 'rgba(0,0,0,0.78)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    const tint = g.createRadialGradient(cx, cy, R * 0.2, cx, cy, R);
    tint.addColorStop(0, 'rgba(120,170,200,0.03)'); tint.addColorStop(1, 'rgba(10,20,30,0.22)');
    g.fillStyle = tint; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(15,15,15,0.85)'; g.lineWidth = Math.max(3, 7 * dpr);
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = Math.max(1, dpr);
    g.beginPath(); g.arc(cx, cy, R - 4 * dpr, 0, Math.PI * 2); g.stroke();
  }

  // flashbang whiteout: white wash + a frozen afterimage of the moment of the flash
  flash(white, after) {
    setStyle('flashWhite', 'opacity', white.toFixed(3));
    setStyle('flashImg', 'opacity', after.toFixed(3));
  }

  // kind 'hit' (red) or 'fire' (orange burn, lighter: it ticks five times a second)
  damageFlash(amount, kind = 'hit') {
    const d = $('damage'), fire = kind === 'fire', rgb = fire ? '255,110,20' : '255,0,0';
    d.style.transition = 'none';
    d.style.boxShadow = `inset 0 0 ${120 + amount * 2}px rgba(${rgb},${fire ? 0.45 : Math.min(0.8, 0.25 + amount / 100)})`;
    requestAnimationFrame(() => { d.style.transition = `box-shadow ${fire ? 0.35 : 0.6}s`; d.style.boxShadow = `inset 0 0 160px rgba(${rgb},0)`; });
    if (fire) this.burning();
  }
  // standing in fire: flames on the screen while burn ticks keep coming (they arrive every 0.2 s), fading ~0.45 s after the last
  burning() {
    $('burnOv').classList.add('on');
    clearTimeout(this.burnT);
    this.burnT = setTimeout(() => { this.burnT = 0; $('burnOv').classList.remove('on'); }, 450);
  }
  // instant clear (death, leaving the match): no fade, and a pending timeout can't touch a later burn
  burnOff() {
    clearTimeout(this.burnT); this.burnT = 0;
    const el = $('burnOv'); el.style.transition = 'none'; el.classList.remove('on');
    void el.offsetWidth; el.style.transition = '';
  }  // low-health vignette strength 0..1 (pulses via CSS)
  lowHealth(k) {
    const v = Math.max(0, Math.min(1, k)).toFixed(2);
    if (shown.get('lowHp') === v) return;
    shown.set('lowHp', v);
    const el = $('lowHp'); el.style.opacity = v; el.classList.toggle('on', v !== '0.00');   // the pulse animation only runs while visible
  }
  // the damage panel after a death (null: hidden)
  deathPanel(html) {
    const el = $('deathPanel');
    el.classList.toggle('hidden', !html); el.innerHTML = html || '';
  }
  // the arrow that stays up on the body view, pointing at where the shot came from (null: none)
  deathArrow(angle) {
    const a = angle === null ? null : (-angle).toFixed(2);
    if (shown.get('deathArrow') === a) return;
    shown.set('deathArrow', a);
    const el = $('deathArrow');
    el.classList.toggle('hidden', a === null);
    if (a !== null) el.style.transform = `rotate(${a}rad)`;
  }
  damageDir(angle) {
    const a = document.createElement('div');
    a.className = 'dmgArc';
    a.style.transform = `rotate(${angle}rad)`;
    $('dmgDir').appendChild(a);
    a.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200 }).onfinish = () => a.remove();
  }
  killfeed(e, players, myId) {
    if (e.v === myId) this.burnOff();   // died (in the fire or not): the death cam starts clean
    const P = (id) => players.get(id);
    const k = P(e.k), v = P(e.v);
    const div = document.createElement('div');
    div.className = 'kf' + (e.k === myId || e.v === myId ? ' mine' : '');
    const fell = e.w === 'fall' || e.w === 'world', vic = v ? `<span class="${v.team}">${esc(v.name)}</span>` : '';
    const wname = e.w === 'c4' ? 'C4' : e.w === 'suicide' ? 'suicide' : (WEAPONS[e.w]?.name || e.w);
    // "Victim fell to death" for falls; signs before the weapon: the killer flashed / in the air; after it: no scope, through smoke / a wall, headshot
    div.innerHTML = fell ? `${vic}<span class="w">fell to death</span>` :
      (k && e.k !== e.v ? `<span class="${k.team}">${esc(k.name)}</span>` : '') +
      `${kfSign(e, 'bl')}${kfSign(e, 'air')}<span class="w">${e.w === 'c4' || WEAPONS[e.w] || e.w === 'knife' ? iconHtml(weaponModel(e.w, k?.kn), e.w === 'knife' ? 22 : GRENADES.includes(e.w) ? 19 : 16, '#eee7d6', esc(wname)) : esc(wname)}</span>${kfSign(e, 'ns')}${kfSign(e, 'sm')}${kfSign(e, 'wb')}${kfSign(e, 'hs')}` + vic;
    const kf = $('killfeed');
    kf.appendChild(div);
    while (kf.children.length > 6) kf.firstChild.remove();
    setTimeout(() => div.remove(), 7000);
  }
  // my kills of this life, oldest first (true: a headshot): a card each up to KC_MAX, then one card with their number. Empty: put away
  killStreak(kills) {
    const box = $('killCards'), n = kills.length, was = [...box.children].filter(c => !c.gone);
    const away = (c, frames, ms) => { c.gone = true; c.animate(frames, { duration: ms, easing: 'ease-in', fill: 'forwards' }).onfinish = () => c.remove(); };
    const card = (cls, html) => { const c = document.createElement('div'); c.className = 'kc' + cls; c.innerHTML = html; box.appendChild(c); return c; };
    const deal = (c, a) => c.animate([{ transform: `rotate(${a}deg) translateY(70px) scale(0.8)`, opacity: 0 }, { transform: `rotate(${a}deg) translateY(-12px) scale(1.14)`, opacity: 1, offset: 0.55 }, { transform: `rotate(${a}deg)`, opacity: 1 }], { duration: 330, easing: 'ease-out' });
    if (!n) { for (const c of was) away(c, [{ opacity: 1 }, { transform: 'translateY(90px)', opacity: 0 }], 350); return; }
    if (n > KC_MAX) {
      let c = was.find(x => x.classList.contains('sum'));
      for (const x of was) if (x !== c) away(x, [{ opacity: 1 }, { transform: 'rotate(0deg)', opacity: 0 }], 180);   // the hand closes into one card
      const hs = kills.filter(Boolean).length, html = `<b>${n}</b>${hs ? `<span>${kcSvg(KC_HEAD)}${hs}</span>` : ''}`;
      if (c) { c.innerHTML = html; c.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' }); } else deal(card(' sum', html), 0);
      return;
    }
    for (let i = was.length; i < n; i++) { const d = kills[i] ? KC_HEAD : KC_KILL; was.push(card(kills[i] ? ' hs' : '', kcSvg(d))); was[i].isNew = true; }
    was.forEach((c, i) => { const a = (i - (n - 1) / 2) * KC_STEP; c.style.setProperty('--a', a + 'deg'); if (c.isNew) { c.isNew = false; deal(c, a); } });
  }
  chat(html) {
    const log = $('chatLog');
    const d = document.createElement('div'); d.innerHTML = html; log.appendChild(d);
    while (log.children.length > 12) log.firstChild.remove();
    setTimeout(() => d.remove(), 10000);
  }
  chatMsg(e) { this.chat(`<span style="color:${e.team === 'T' ? '#f0c060' : '#7fb8ff'}">${esc(e.name)}</span>: ${esc(e.text)}`); }
  // the line at the bottom while dead; team: whose player it is about, hint: the keys (small, under it)
  spectate(text, team = '', hint = '') {
    const key = text ? text + '|' + team + '|' + hint : null;
    if (this._spec === key) return;
    this._spec = key; const s = $('spec'); s.className = text ? team : 'hidden';
    s.textContent = text || ''; if (text && hint) { const h = document.createElement('small'); h.textContent = hint; s.append(h); }
  }
  fps(v) { $('fps').textContent = v + ' fps'; }

  // ------------------------------------------------------------------ C4 icons (radar + map overview)
  // Bomb icon centred on (x, y); s = half-width in px. led = blinking LED lit. All plain canvas paths, no allocations.
  bombIcon(g, x, y, s, led) {
    g.save(); g.translate(x, y); g.scale(s / 7, s / 7); g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-2, -5); g.quadraticCurveTo(-3, -9.5, 2, -9); g.lineWidth = 3.4; g.strokeStyle = '#000'; g.stroke();   // wire
    g.lineWidth = 1.5; g.strokeStyle = '#ffb02e'; g.stroke();
    g.fillStyle = '#000'; g.fillRect(-8.6, -6.6, 17.2, 13.2);       // outline
    g.fillStyle = '#f4efe2'; g.fillRect(-7.6, -5.6, 15.2, 11.2);
    g.fillStyle = '#2e3436'; g.fillRect(-6.4, -4.4, 12.8, 8.8);     // body
    g.fillStyle = '#566'; g.fillRect(-6.4, 1.8, 12.8, 1.1);          // strap
    g.fillStyle = '#071007'; g.fillRect(-5.2, -3.4, 7.6, 3.6);      // timer window
    g.fillStyle = '#ff4430';
    g.fillRect(-4.4, -2.5, 1.5, 1.8); g.fillRect(-2.5, -2.5, 1.5, 1.8); g.fillRect(-0.6, -2.5, 1.5, 1.8);   // timer segments
    g.fillStyle = led ? '#ff2a1a' : '#601812';
    g.beginPath(); g.arc(4.1, -1.4, 1.5, 0, 7); g.fill();            // LED
    if (led) { g.globalAlpha = (0.35) * this.mA; g.beginPath(); g.arc(4.1, -1.4, 3.2, 0, 7); g.fill(); }
    g.restore();
  }
  // C4 on the ground (pulsing, amber ring) or planted (red rings pulsing faster as the timer runs down, blue arc while defusing)
  bombMark(g, x, y, s, planted, bomb) {
    const ph = this.bPhase;
    g.save();
    if (planted) {
      g.strokeStyle = '#ff2a1a'; g.lineWidth = Math.max(1.5, s * 0.22);
      g.globalAlpha = ((1 - ph) * 0.9) * this.mA; g.beginPath(); g.arc(x, y, s * (1.2 + ph * 1.8), 0, 7); g.stroke();
      g.globalAlpha = (0.6) * this.mA; g.lineWidth = Math.max(1, s * 0.15); g.beginPath(); g.arc(x, y, s * 1.35, 0, 7); g.stroke();
      if (bomb && bomb.def && bomb.dp >= 0) {
        g.globalAlpha = (1) * this.mA; g.lineWidth = Math.max(2, s * 0.3); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x, y, s * 1.55, 0, 7); g.stroke();
        g.strokeStyle = '#4aa8ff'; g.beginPath(); g.arc(x, y, s * 1.55, -1.5708, -1.5708 + 6.2832 * Math.min(1, bomb.dp)); g.stroke();
      }
      g.globalAlpha = (1) * this.mA;
      this.bombIcon(g, x, y, s, ph < 0.25);
    } else {
      const p = 0.5 + 0.5 * Math.sin(performance.now() / 260);
      g.strokeStyle = '#ffb02e'; g.lineWidth = Math.max(1, s * 0.2); g.globalAlpha = (0.3 + 0.5 * p) * this.mA;
      g.beginPath(); g.arc(x, y, s * (1.3 + 0.35 * p), 0, 7); g.stroke(); g.globalAlpha = (1) * this.mA;
      this.bombIcon(g, x, y, s * (1 + 0.08 * p), p > 0.6);
    }
    g.restore();
  }
  bombLabel(g, text, x, y, k) {
    g.font = `700 ${10 * k}px Bahnschrift, Segoe UI, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 * k; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(text, x, y); g.fillStyle = '#fff'; g.fillText(text, x, y);
  }
  // opacity of the CT's last-seen C4 marker: solid while seen (and 3 s after), then fades to a faint last-known mark
  c4Alpha(age) { return age <= 3 ? 1 : Math.max(0.3, 1 - (age - 3) / 1.5 * 0.7); }

  // C4 on the radar in screen space: at its place when inside the circle, otherwise clamped to the edge with a pointer + distance
  radarBomb(g, myPos, cx, cy, half, scale, cs, sn, u, planted, b, slot) {
    const dx = (b.x - myPos.x) * scale, dz = (b.z - myPos.z) * scale;
    let sx = cx + dx * cs - dz * sn, sy = cy + dx * sn + dz * cs;
    const vx = sx - cx, vy = sy - cy, d = Math.hypot(vx, vy), lim = half - 17 * u;
    if (d <= lim) { this.bombMark(g, sx, sy, 7 * u, planted, planted ? b : null); return; }
    const k = lim / d, ang = Math.atan2(vy, vx);
    sx = cx + vx * k; sy = cy + vy * k;
    g.save(); g.translate(cx, cy); g.rotate(ang);
    g.beginPath(); g.moveTo(half - 1.5 * u, 0); g.lineTo(half - 10 * u, -4.5 * u); g.lineTo(half - 10 * u, 4.5 * u); g.closePath();
    g.fillStyle = planted ? '#ff2a1a' : '#ffb02e'; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = '#000'; g.stroke();
    g.restore();
    this.bombMark(g, sx, sy, 5.2 * u, planted, planted ? b : null);
    const m = Math.round(Math.hypot(b.x - myPos.x, b.z - myPos.z));
    if (this.dKey[slot] !== m) { this.dKey[slot] = m; this.dStr[slot] = m + 'm'; }
    this.bombLabel(g, this.dStr[slot], cx + vx * (lim - 13 * u) / d, cy + vy * (lim - 13 * u) / d, u * 0.9);
  }

  // me = the viewed player (the local player, or the one being spectated while dead); myPos/myYaw their position and heading
  radar(snap, me, myPos, myYaw, visibleIds) {
    const g = this.radarCtx, cv = g.canvas, W = cv.width, H = cv.height, S = Math.min(W, H);
    const u = S / 200, scale = 2.4 * u / LEGACY_GROW, cx = W / 2, cy = H / 2, half = S / 2;   // u: px per design pixel, scale: px per metre
    const now = performance.now(), dt = Math.min(0.1, (now - (this.bT || now)) / 1000); this.bT = now;
    const bomb = snap.bomb && snap.bomb.st === 'planted' ? snap.bomb : null;
    if (bomb) { this.bPhase += dt / (0.12 + 0.88 * Math.min(1, Math.max(0, bomb.left / 40))); this.bPhase -= Math.floor(this.bPhase); }
    g.save();
    g.clearRect(0, 0, W, H);
    g.translate(cx, cy);
    g.rotate(myYaw);
    g.translate(-myPos.x * scale, -myPos.z * scale);
    g.globalAlpha = 0.92;
    g.drawImage(this.radarBg, 0, 0, SIZE * scale, SIZE * scale);
    g.globalAlpha = 1;
    for (const s of snap.smokes || []) { g.fillStyle = 'rgba(210,210,205,0.75)'; g.beginPath(); g.arc(s.x * scale, s.z * scale, 3.4 * scale, 0, 7); g.fill(); }
    for (const f of snap.fires || []) { g.fillStyle = 'rgba(255,120,40,0.7)'; g.beginPath(); g.arc(f.x * scale, f.z * scale, 2.6 * scale, 0, 7); g.fill(); }
    const tView = me.team === 'T', dm = snap.cfg && snap.cfg.mode === 'dm';
    let carrier = null;
    for (const p of snap.players) {
      if (p.id === me.id || !p.alive) continue;
      if (p.team === me.team && !dm) {
        g.fillStyle = p.team === 'T' ? '#f0c060' : '#5aa0ff'; g.beginPath(); g.arc(p.x * scale, p.z * scale, 3.5 * u, 0, 7); g.fill();
        if (tView && p.c4) carrier = p;
      } else if (visibleIds.has(p.id)) { g.fillStyle = '#ff3030'; g.beginPath(); g.arc(p.x * scale, p.z * scale, 3.5 * u, 0, 7); g.fill(); }
    }
    g.restore();
    // callout labels stay upright while the map rotates
    const cs = Math.cos(myYaw), sn = Math.sin(myYaw);
    g.font = `600 ${8.5 * u}px Bahnschrift, Segoe UI, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [name, nx, nz] of CALLOUTS) {
      if (RADAR_SKIP.has(name)) continue;
      const dx = (nx - myPos.x) * scale, dz = (nz - myPos.z) * scale;
      const sx = cx + dx * cs - dz * sn, sy = cy + dx * sn + dz * cs;
      if (Math.hypot(sx - cx, sy - cy) > half - 12 * u) continue;
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(name, sx + 0.7, sy + 0.7);
      g.fillStyle = 'rgba(255,240,210,0.78)'; g.fillText(name, sx, sy);
    }
    // the T carrying the C4 (visible to the T team)
    if (carrier) {
      const dx = (carrier.x - myPos.x) * scale, dz = (carrier.z - myPos.z) * scale;
      const sx = cx + dx * cs - dz * sn, sy = cy + dx * sn + dz * cs;
      if (Math.hypot(sx - cx, sy - cy) < half - 6 * u) this.bombIcon(g, sx + 6 * u, sy - 6 * u, 4.2 * u, false);
    }
    // dropped C4 (T only) and planted C4 (CT once spotted), clamped to the edge when out of range
    let slot = 0;
    if (tView) for (const d of snap.drops) if (d.kind === 'c4' && slot < 2) this.radarBomb(g, myPos, cx, cy, half, scale, cs, sn, u, false, d, slot++);
    if (bomb && (this.bombSpotted || tView)) this.radarBomb(g, myPos, cx, cy, half, scale, cs, sn, u, true, bomb, 2);
    // CT: last place the team saw the carried or dropped C4, fading once out of sight for 3 s
    const c4 = !tView && !bomb && this.c4Seen;
    if (c4) { g.globalAlpha = this.mA = this.c4Alpha((performance.now() - c4.at) / 1000); this.radarBomb(g, myPos, cx, cy, half, scale, cs, sn, u, false, c4, 0); g.globalAlpha = this.mA = 1; }
    // me
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = u * 0.8;
    g.beginPath(); g.moveTo(cx, cy - 7 * u); g.lineTo(cx + 5 * u, cy + 5 * u); g.lineTo(cx - 5 * u, cy + 5 * u); g.closePath(); g.fill(); g.stroke();
    if (me.alive && me.c4) this.bombIcon(g, cx + 11 * u, cy + 2 * u, 4.2 * u, false);
    const loc = me.alive ? calloutAt(myPos.x, myPos.z, myPos.y) : '';
    if ($('location').textContent !== loc) $('location').textContent = loc;
  }

  // ------------------------------------------------------------------ map overview (M)
  overview(open, snap, me, myPos, myYaw, visibleIds) {   // me = the viewed player (the spectated one while dead)
    $('overview').classList.toggle('hidden', !open);
    if (!open) return;
    const c = $('overviewCanvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const css = Math.round(Math.min(innerWidth, innerHeight) * 0.92), S = Math.round(css * dpr);
    if (c.width !== S) { c.width = c.height = S; c.style.width = c.style.height = css + 'px'; }
    const g = c.getContext('2d'), pad = 26 * dpr, k = (S - 2 * pad) / SIZE;
    const X = (x) => pad + x * k, Y = (z) => pad + z * k;
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(10,10,12,0.88)'; g.fillRect(0, 0, S, S);
    g.drawImage(this.radarBg, pad, pad, SIZE * k, SIZE * k);
    // coordinate ruler every 8 m (matches the map inspector's grid)
    g.font = `${10 * dpr}px Consolas, monospace`; g.fillStyle = '#d9c9a3'; g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
    for (let v = 0; v <= SIZE; v += 8) {
      g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(v, X(v), pad - 4 * dpr);
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(v, pad - 4 * dpr, Y(v));
      g.beginPath(); g.moveTo(X(v), pad); g.lineTo(X(v), S - pad); g.moveTo(pad, Y(v)); g.lineTo(S - pad, Y(v)); g.stroke();
    }
    for (const sm of snap.smokes || []) { g.fillStyle = 'rgba(210,210,205,0.7)'; g.beginPath(); g.arc(X(sm.x), Y(sm.z), 3.4 * k, 0, 7); g.fill(); }
    for (const f of snap.fires || []) { g.fillStyle = 'rgba(255,120,40,0.65)'; g.beginPath(); g.arc(X(f.x), Y(f.z), 2.6 * k, 0, 7); g.fill(); }
    // callouts
    g.font = `600 ${11 * dpr}px Bahnschrift, Segoe UI, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [name, cx, cz] of CALLOUTS) {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(name, X(cx) + dpr, Y(cz) + dpr);
      g.fillStyle = 'rgba(255,240,210,0.9)'; g.fillText(name, X(cx), Y(cz));
    }
    const dot = (x, z, col, r, label) => {
      g.fillStyle = col; g.beginPath(); g.arc(X(x), Y(z), r * dpr, 0, 7); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = dpr; g.stroke();
      if (label) { g.font = `${10 * dpr}px Bahnschrift, Segoe UI, Arial`; g.fillStyle = col; g.fillText(label, X(x), Y(z) - 11 * dpr); }
    };
    for (const p of snap.players) {
      if (p.id === me.id || !p.alive) continue;
      if (p.team === me.team) dot(p.x, p.z, p.team === 'T' ? '#f0c060' : '#5aa0ff', 5, p.name);
      else if (visibleIds.has(p.id)) dot(p.x, p.z, '#ff3030', 5);
    }
    if (me.team === 'T') {
      for (const p of snap.players) if (p.c4 && p.alive && p.team === 'T' && p.id !== me.id) this.bombIcon(g, X(p.x) + 8 * dpr, Y(p.z) - 8 * dpr, 5 * dpr, false);
      for (const d of snap.drops) if (d.kind === 'c4') { this.bombMark(g, X(d.x), Y(d.z), 8 * dpr, false, null); this.bombLabel(g, 'C4', X(d.x), Y(d.z) - 17 * dpr, dpr); }
    }
    const c4 = me.team !== 'T' && !(snap.bomb && snap.bomb.st === 'planted') && this.c4Seen;
    if (c4) { g.globalAlpha = this.mA = this.c4Alpha((performance.now() - c4.at) / 1000); this.bombMark(g, X(c4.x), Y(c4.z), 8 * dpr, false, null); this.bombLabel(g, 'C4', X(c4.x), Y(c4.z) - 17 * dpr, dpr); g.globalAlpha = this.mA = 1; }
    if (snap.bomb && snap.bomb.st === 'planted' && (this.bombSpotted || me.team === 'T')) {
      this.bombMark(g, X(snap.bomb.x), Y(snap.bomb.z), 9 * dpr, true, snap.bomb);
      this.bombLabel(g, Math.ceil(snap.bomb.left) + 's', X(snap.bomb.x), Y(snap.bomb.z) - 19 * dpr, dpr);
    }
    if (me.alive) {
      g.save(); g.translate(X(myPos.x), Y(myPos.z)); g.rotate(-myYaw);
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = dpr;
      g.beginPath(); g.moveTo(0, -10 * dpr); g.lineTo(7 * dpr, 7 * dpr); g.lineTo(-7 * dpr, 7 * dpr); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  // ------------------------------------------------------------------ buy menu
  // number-key navigation: buySelect(i) opens category i (-1 = none), buyPick(n) = key n
  buySelect(i) { this.buyCat = i; $('buyGrid').dataset.sig = ''; }
  buyPick(n) {
    if (this.buyCat < 0) { if (n <= this.buyLists.length) this.buySelect(n - 1); return null; }
    const id = (this.buyLists[this.buyCat] || [])[n - 1];
    if (id) this.buySelect(-1);
    return id || null;
  }

  setRefundMode(active) {
    this.refundMode = active;
    $('buyRefund').setAttribute('aria-pressed', String(active));
  }

  // the strip under the shop: the item pointed at (else the gun in hand) with its figures
  buyInfo() {
    const x = this.shop && (this.shop[this.infoId] || this.shop[this.ownGun]), el = $('buyInfo');
    const html = !x ? '' : itemCard(x);
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }

  renderBuy(me, canBuy, buyLeft, onBuy, onSell, reason = '', dmPh = -1) {   // dmPh: the Deathmatch phase (everything free, some guns locked), -1 otherwise
    $('buyMoney').textContent = this.lab || dmPh >= 0 ? '∞' : me.money;
    if ($('buyReason').textContent !== reason) $('buyReason').textContent = reason;
    const tb = $('buyTimerBox'), left = Math.ceil(buyLeft);
    $('buyTimer').textContent = this.lab ? '∞' : canBuy ? left : '-'; tb.classList.toggle('low', canBuy && left <= 5); tb.classList.toggle('off', !canBuy);
    const grid = $('buyGrid');
    const sig = JSON.stringify([me.money, me.i1, me.i2, me.armor, me.helmet, me.defuser, canBuy, me.team, me.g, this.buyCat, this.refundMode, dmPh]);
    if (grid.dataset.sig === sig) return;
    grid.dataset.sig = sig;
    grid.innerHTML = '';
    const nadeTotal = me.g ? Object.values(me.g).reduce((a, b) => a + b, 0) : 0;
    this.buyLists = [];
    this.shop = {};
    this.ownGun = me.i1 ? me.i1[0] : me.i2 ? me.i2[0] : null;
    const menu = dmPh < 0 ? BUY_MENU : BUY_MENU.filter(c => c.cat !== 'Grenades');   // (Deathmatch: guns only)
    grid.style.gridTemplateColumns = `repeat(${menu.length}, minmax(0, 1fr))`;
    menu.forEach((cat, ci) => {
      const col = document.createElement('div'); col.className = 'buyCat' + (this.buyCat === ci ? ' sel' : '');
      col.innerHTML = `<h3><b>${ci + 1}</b>${cat.cat}</h3>`;
      const list = [];
      for (const id of cat.items) {
        const it = itemInfo(id);
        if (!it || (it.team && it.team !== me.team && !(this.lab && it.slot))) continue;   // other team's guns are hidden, like CS
        list.push(id);
        let price = it.price;
        if (id === 'helmet' && me.armor >= 100) price = 350;
        const locked = dmPh >= 0 && !dmAllowed(id, dmPh);
        if (dmPh >= 0 || this.lab) price = 0;
        const have = me.g ? me.g[id] || 0 : 0;
        const nadeFull = it.type === 'grenade' && (have >= it.max || nadeTotal >= 4 || (it.nade === 'fire' && me.g && (me.g.molotov || me.g.incgrenade)));
        const held = (me.i1 && me.i1[0] === id) || (me.i2 && me.i2[0] === id) || (id === 'kevlar' && me.armor >= 100) ||
          (id === 'helmet' && me.helmet && me.armor >= 100) || (id === 'defuser' && me.defuser);
        const owned = held || nadeFull;
        const canRefund = canBuy && (held || have > 0);
        const canPurchase = canBuy && me.money >= price && !owned && !locked;
        // why it can not be bought (shown with its figures)
        const why = this.refundMode || canPurchase ? '' : owned ? (it.type === 'grenade' ? 'Grenade limit reached' : 'Owned') : !canBuy ? '' : locked ? `Locked (now: ${DM_PHASES[dmPh].name})` : `Need $${price - me.money} more`;
        this.shop[id] = { id, it, price, why };
        const tag = locked ? 'LOCKED' : have && it.type === 'grenade' ? '✓' + (it.max > 1 ? ' ×' + have : '') : held ? '✓' : dmPh >= 0 || this.lab ? '' : '$' + price;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'buyItem' + (held || have ? ' owned' : '');
        b.innerHTML = `<b>${list.length}</b><em>${it.name}</em><span>${tag}</span>` +
          iconHtml(SHOP_ICON[id] || id, it.mag ? (it.slot === 1 ? 24 : 22) : 25, '#f3ead8');
        if (!(this.refundMode ? canRefund : canPurchase || held)) b.classList.add('off');
        b.onclick = () => {
          if (this.refundMode) { if (canRefund) onSell(id); }
          else if (canPurchase) onBuy(id);
        };
        // Handle the press before the browser can open a native menu and consume the release.
        b.onmousedown = (e) => {
          if (e.button !== 2) return;
          e.preventDefault();
          if (canRefund) onSell(id);
        };
        b.onmouseenter = b.onfocus = () => { this.infoId = id; this.buyInfo(); };
        col.appendChild(b);
      }
      this.buyLists.push(list);
      grid.appendChild(col);
    });
    this.buyInfo();
  }

  // Beside the figures: each teammate's money and what they carry, the team total and what a loss pays next round
  // (snap.loss, from the sim's economy for this match length). Deathmatch: the phase; practice range: nothing.
  renderBuyTeam(snap, me) {
    const mates = snap.players.filter(p => p.team === me.team);
    const lossPay = (snap.loss && snap.loss[me.team]) || 0;
    const dm = snap.cfg && snap.cfg.mode === 'dm';
    $('buyDropReq').classList.toggle('hidden', dm || this.lab);   // (Deathmatch: no teammates to drop a gun)
    const sig = JSON.stringify([mates.map(p => [p.id, p.money, p.alive, p.i1 && p.i1[0], p.i2 && p.i2[0], p.g, p.armor > 0, p.helmet, p.defuser, p.c4]), lossPay, dm, snap.dmPh, this.lab]);
    const el = $('buyTeam');
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    if (this.lab) { el.innerHTML = ''; return; }
    if (dm) { const ph = snap.dmPh || 0; el.innerHTML = `<span class="sum">Phase ${ph + 1}/4 · ${DM_PHASES[ph].name}</span>`; return; }
    const total = mates.reduce((a, p) => a + p.money, 0);
    el.innerHTML = mates.map(p => {
      const [guns, nades, gear] = p.alive ? loadout(p) : ['', '', ''];
      return `<div class="tm${p.alive ? '' : ' dead'}"><b>${esc(p.name)}</b><span class="mo">$${p.money}</span><span>${guns}</span><span>${nades}</span><span>${gear}</span></div>`;
    }).join('') + `<span class="sum">Team $${total} · a loss pays +$${lossPay}</span>`;
  }

  // CS:GO-style Tab scoreboard. sbStats: Map id -> { a: assists, mvp } counted by the client from events;
  // net: connection.stats() for my own ping. Rendered through setHtml, so the DOM only changes with the data.
  renderScoreboard(snap, myId, sbStats, net) {
    const dm = !!snap.cfg && snap.cfg.mode === 'dm';
    setClass('sbPanel', 'dm', dm);
    if (dm) return this.renderDmBoard(snap, myId, sbStats, net);
    const me = snap.players.find(q => q.id === myId);
    const myTeam = me && me.team;
    const st = (id) => (sbStats && sbStats.get(id)) || { a: 0, mvp: 0 };
    const ping = (p) => p.bot ? 'BOT' : p.id !== myId ? '' : !net ? '' : net.local ? '0' : net.ping == null ? '' : Math.round(net.ping);
    const team = (t) => {
      const list = snap.players.filter(p => p.team === t)
        .sort((a, b) => b.kills - a.kills || st(b.id).a - st(a.id).a || a.deaths - b.deaths || a.id - b.id);
      const mine = myTeam === t, alive = list.filter(p => p.alive).length;
      const rows = list.map(p => {
        const s = st(p.id);
        // teammates' money, gear, bomb and kit are visible, enemies' are not (like CS)
        const [guns, nades, gear] = mine && p.alive ? loadout(p) : ['', '', ''];
        const mvp = s.mvp ? `<span class="sbMvp" title="round MVPs">★${s.mvp > 1 ? s.mvp : ''}</span>` : '';
        return `<tr class="${p.alive ? '' : 'dead'}${p.id === myId ? ' me' : ''}">` +
          `<td class="st">${p.alive ? '' : kcSvg(KC_HEAD)}</td>` +
          `<td class="nm"><span class="n">${esc(p.name)}</span>${mvp}</td>` +
          `<td class="wp">${guns}</td><td class="ut">${nades}</td><td class="gr">${gear}</td>` +
          `<td class="mo">${mine ? '$' + p.money : ''}</td>` +
          `<td class="k">${p.kills}</td><td>${s.a}</td><td>${p.deaths}</td>` +
          `<td class="ex">${p.kills > 0 ? Math.min(100, Math.round(100 * (p.hk || 0) / p.kills)) + '%' : '–'}</td>` +   // team kills lower K, not HS
          `<td class="ex">${p.adr || 0}</td><td class="pg">${ping(p)}</td></tr>`;
      }).join('') || '<tr class="empty"><td colspan="12">no players</td></tr>';
      const money = mine ? `<span class="ec">Team $${list.reduce((a, p) => a + p.money, 0)}${snap.loss ? ` · a loss pays +$${snap.loss[t]}` : ''}</span>` : '';
      return `<div class="sbTeam ${t}"><div class="sbBar"><b class="sc">${snap.score[t]}</b><span class="tn">${TEAM_NAME[t]}</span>` +
        `${money}<span class="al">${alive}/${list.length} alive</span></div>` +
        `<table class="sb"><thead><tr><th class="st"></th><th class="nm">Name</th><th class="wp">Weapons</th><th class="ut">Utility</th><th class="gr">Gear</th><th class="mo">Money</th>` +
        `<th>K</th><th>A</th><th>D</th><th class="ex" title="headshot kills">HS%</th><th class="ex" title="average damage per round">ADR</th>` +
        `<th class="pg">Ping</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    };
    const live = snap.phase === 'freeze' || snap.phase === 'live';
    const clock = this.lab ? '∞' : snap.bomb && snap.bomb.st === 'planted' && snap.phase === 'live' ? '<span class="c4">C4</span>' : fmtTime(live ? snap.left : 0);
    const phase = { freeze: 'Buy time', live: 'Round live', post: 'Round over', gameover: 'Match over', warmup: 'Warmup' }[snap.phase] || '';
    // my team on top, like CS
    const order = myTeam === 'T' ? ['T', 'CT'] : ['CT', 'T'];
    setHtml('sbPanel',
      `<div class="sbTop"><span class="sCT">${snap.score.CT}</span><div class="mid"><div class="clk">${clock}</div>` +
      `<div class="rd">${roundLabel(snap)}${phase ? ' · ' + phase : ''}</div></div><span class="sT">${snap.score.T}</span></div>` +
      (this.lab ? '' : roundHistory(snap, order)) + team(order[0]) + team(order[1]) +
      `<div class="sbFoot">${MAPS[MAP_ID].file}${this.lab ? '' : ` · bots ${snap.cfg.quota}/team · ${esc(snap.cfg.difficulty === 'ultra' ? 'ultra instinct' : snap.cfg.difficulty)}`}</div>`);
  }

  // Deathmatch leaderboard (Tab, and the whole time after the match): one list for everybody, the phases of the match on a
  // bar, and at the end the three best on a podium. best weapon / streak: counted from the kill events (sbStats)
  renderDmBoard(snap, myId, sbStats, net) {
    const st = (id) => (sbStats && sbStats.get(id)) || {};
    const ranked = dmRank(snap.players), over = snap.phase === 'gameover', top = ranked[0];
    const at = ranked.findIndex(p => p.id === myId), me = ranked[at];
    const weapon = (p, h) => {
      const wk = st(p.id).wk, id = wk && Object.keys(wk).sort((a, b) => wk[b] - wk[a])[0];
      if (!id) return '';
      return iconHtml(weaponModel(id, p.kn), h, '#e9e2d0', esc((WEAPONS[id]?.name || 'Knife') + ' · ' + wk[id] + (wk[id] > 1 ? ' kills' : ' kill')));
    };
    const kd = (p) => (p.kills / Math.max(1, p.deaths)).toFixed(2);
    const len = (snap.cfg && snap.cfg.dmTime) || 0, ph = snap.dmPh || 0;
    const done = over ? DM_PHASES.length : len && snap.phase === 'live' ? (len - snap.left) / len * DM_PHASES.length : 0;
    const phases = DM_PHASES.map((P, i) => `<div class="${!over && i === ph ? 'on' : ''}"><i style="width:${Math.round(100 * Math.max(0, Math.min(1, done - i)))}%"></i><span>${esc(P.name)}</span></div>`).join('');
    const podium = !over ? '' : `<div class="dmPodium">${[1, 0, 2].filter(i => ranked[i]).map(i => {
      const p = ranked[i];
      return `<div class="p${i + 1}${p.id === myId ? ' me' : ''}"><b class="rk">${i + 1}</b><span class="n">${esc(p.name)}</span><strong>${p.kills}<small>kills</small></strong><span class="w">${weapon(p, 18)}</span><em>K/D ${kd(p)}</em></div>`;
    }).join('')}</div>`;
    const rows = ranked.map((p, i) => {
      const s = st(p.id), ping = p.bot ? 'BOT' : p.id !== myId || !net ? '' : net.local ? '0' : net.ping == null ? '' : Math.round(net.ping);
      const share = top && top.kills > 0 ? Math.max(0, p.kills) / top.kills * 100 : 0;
      return `<tr class="${p.alive || over ? '' : 'dead'}${p.id === myId ? ' me' : ''}">` +
        `<td class="rk"><b class="r${i + 1}">${i + 1}</b></td>` +
        `<td class="nm" style="--share:${share.toFixed(0)}%">${esc(p.name)}${s.run >= 3 ? `<i title="kills without dying">${s.run} streak</i>` : ''}</td>` +
        `<td class="wp">${weapon(p, 15)}</td><td class="k">${p.kills}</td><td>${p.deaths}</td><td class="ex">${s.a || 0}</td><td>${kd(p)}</td>` +
        `<td class="ex">${p.kills > 0 ? Math.min(100, Math.round(100 * (p.hk || 0) / p.kills)) + '%' : '–'}</td><td class="pg">${ping}</td></tr>`;
    }).join('');
    const gap = me && top ? top.kills - me.kills : 0, next = ranked[1];
    const standing = !me ? '' : at === 0 ? (over ? 'You won' : !next || me.kills > next.kills ? `You lead${next ? ' by ' + (me.kills - next.kills) : ''}` : `Level with ${esc(next.name)}`) : `You: #${at + 1} of ${ranked.length} · ${gap ? gap + (gap > 1 ? ' kills' : ' kill') + ' behind ' : 'level with '}${esc(top.name)}`;
    setHtml('sbPanel',
      `<div class="dmHead"><div><h2>Deathmatch</h2><small>${MAPS[MAP_ID].file} · ${ranked.length} players</small></div>` +
      `<div class="dmClk">${over ? (top ? `${esc(top.name)} wins` : 'Match over') : fmtTime(snap.phase === 'live' ? snap.left : 0)}<small>${over ? 'final standings' : 'time left'}</small></div></div>` +
      `<div class="dmPhases">${phases}</div>${podium}` +
      `<table class="dmT"><thead><tr><th class="rk">#</th><th class="nm">Player</th><th class="wp" title="the weapon with the most kills">Best weapon</th><th>K</th><th>D</th><th class="ex">A</th><th>K/D</th>` +
      `<th class="ex" title="headshot kills">HS%</th><th class="pg">Ping</th></tr></thead><tbody>${rows}</tbody></table>` +
      `<div class="dmFoot">${standing}</div>`);
  }
}
// "Round 7 / 30", "OT2 · Round 2 / 6" (overtime periods count their own rounds), with the last-round-of-half note
function roundLabel(snap, note = false) {
  if (snap.cfg && snap.cfg.mode === 'lab') return 'Practice range';
  if (snap.cfg && snap.cfg.mode === 'dm') return `Deathmatch · phase ${(snap.dmPh || 0) + 1}/4: ${DM_PHASES[snap.dmPh || 0].name}`;
  const len = snap.ot ? snap.otLen : snap.maxRounds, r = snap.ot ? snap.round - snap.maxRounds - (snap.ot - 1) * snap.otLen : snap.round;
  const half = Math.floor(len / 2);
  return `${snap.ot ? 'OT' + snap.ot + ' · ' : ''}Round ${r} / ${len}` + (note && r === half ? ' · last round of half' : '');
}
export { fmtTime, roundLabel };
