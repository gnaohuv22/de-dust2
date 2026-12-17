// Touch controls for phones and tablets, laid out like the usual mobile shooters (PUBG Mobile / CoD Mobile):
//  - left thumb: a floating joystick anywhere on the left, a second FIRE button above it
//  - right thumb: drag anywhere to look; FIRE (drag on it to aim while shooting), a context ALT button above it
//    (SCOPE / BURST / LOB / STAB / FAN), JUMP and DUCK on the edge, RELOAD beside FIRE, a USE pill that appears only
//    when there is something to pick up or defuse
//  - bottom centre: the weapon bar. Tap a gun to draw it; the throwable card readies the selected grenade (tap again
//    to put it away), its ▴ tab or a long press opens the grenade picker; ⤓ on the gun in hand drops it
//  - the HUD itself: tap the radar for the full map, the money for the shop, the score bar for the scoreboard
// Turns itself on with a coarse pointer (phone / tablet) or at the first real touch; a desktop with a mouse never sees it.
import { WEAPONS } from '../shared/weapons.js';
import { inBuyZone } from '../shared/map.js';

const LOOK = 4.5;          // screen px of drag -> mouse counts (then the normal sensitivity applies)
const STICK_R = 60;        // joystick travel, px
const GRAB = 1.75;         // a touch this many radii from the joystick's centre takes it; every other touch looks
const DEAD = 0.18;         // joystick dead zone
const WALK = 0.6;          // below this deflection the player walks (Shift)
const TAP_PX = 12, TAP_MS = 350, LONG_MS = 420;

const NADE_COLOR = { hegrenade: '#e8584a', flashbang: '#f2f2f2', smokegrenade: '#9fb2c0', molotov: '#ff9a3a', incgrenade: '#ff9a3a' };
const NADE_SHORT = { hegrenade: 'HE', flashbang: 'FLASH', smokegrenade: 'SMOKE', molotov: 'MOLLY', incgrenade: 'INC' };

// ---------------------------------------------------------------- icons (plain strokes, currentColor)
const ico = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  fire: ico('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
  scope: ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6"/>'),
  burst: ico('<circle cx="6" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="18" cy="12" r="2" fill="currentColor"/>'),
  lob: ico('<path d="M3 19c3-11 13-15 18-6"/><path d="M21 13l-.5-4.5M21 13l-4.4-.6"/>'),
  stab: ico('<path d="M4 20l9-9"/><path d="M13 11l7-7-1.5 6.5L13 11z" fill="currentColor"/><path d="M6 14l4 4"/>'),
  fan: ico('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="7.5" r="1.4"/><circle cx="16.3" cy="13.4" r="1.4"/><circle cx="7.7" cy="13.4" r="1.4"/>'),
  view: ico('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  jump: ico('<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>'),
  duck: ico('<path d="M6 6l6 6 6-6"/><path d="M5 18h14"/>'),
  reload: ico('<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4v4.5h-4.5"/>'),
  pause: ico('<path d="M9 6v12M15 6v12"/>'),
  drop: ico('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  hand: ico('<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7s-5-2-6.5-4.5L3 13.5a1.5 1.5 0 0 1 2.5-1.5L8 15"/>'),
  cut: ico('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M7.8 16.2L17 5M16.2 16.2L7 5"/>'),
};
// weapon silhouettes (filled), 64 x 24
const sil = (d) => `<svg viewBox="0 0 64 24" fill="currentColor"><path d="${d}"/></svg>`;
const GUN = {
  pistol: sil('M14 6h32v6H30l-2 3h-4l-3 7h-7l3-10h-3z'),
  smg: sil('M6 8h42v5h-6l-1 4h-5v5h-5v-5h-5l-2 3H10l3-6H6z'),
  rifle: sil('M2 10l10-2h38V6h3v2h9v3H44l-3 3h-5l-1 8h-6l1-8H20l-7 6H4l5-8H2z'),
  sniper: sil('M1 11l10-2h40V7h4v2h8v2.5H44l-3 3h-6l-1 7h-6l1-7H19l-7 6H4l5-8H1zM20 3h14v4H20z'),
  shotgun: sil('M2 10h56v4H34v3H20l-6 6H5l6-9H2zM34 15h14v3H34z'),
  mg: sil('M2 10l10-2h40V6h3v2h7v3H44l-3 3H24v6h-9v-6h-2l-6 5H3l4-7H2z'),
  knife: sil('M6 14l2-3h16l3-2h32l-8 7H27l-3-2z'),
  c4: sil('M10 6h44v14H10zM14 9h10v3H14zM28 9h22v1.5H28zM28 13h22v1.5H28zM28 17h22v1H28z'),
  grenade: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 7a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM10 3h5v3h-5zM15 3.5l4 2.5-1 1.2-3.5-2z"/></svg>',
};
const gunIcon = (id) => { const W = WEAPONS[id]; return W ? GUN[W.type] || GUN.rifle : ''; };

const CSS = `
#touchUi { position: fixed; inset: 0; z-index: 12; touch-action: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; font-family: system-ui, sans-serif; }
#touchUi.hidden { display: none; }
#touchUi .tb { position: absolute; width: var(--s); height: var(--s); transform: translate(50%, 50%); border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.32); background: radial-gradient(circle at 50% 40%, rgba(40,40,40,0.35), rgba(0,0,0,0.45));
  color: rgba(255,255,255,0.88); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  touch-action: none; box-shadow: 0 2px 8px rgba(0,0,0,0.35); }
#touchUi .tb svg { width: 46%; height: 46%; filter: drop-shadow(0 1px 1px #000); }
#touchUi .tb em { font: 700 calc(var(--u) * 0.2)/1 system-ui, sans-serif; letter-spacing: .06em; font-style: normal; text-shadow: 0 1px 2px #000; opacity: .9; }
#touchUi .tb.on { background: rgba(255,200,90,0.4); border-color: #ffd27a; color: #fff; }
#touchUi .tb.lit { border-color: #ffd27a; color: #ffd27a; }
#touchUi .tb.sm { --s: var(--sm); }
#touchUi .tb.lg { --s: var(--lg); border-color: rgba(255,110,90,0.7); }
#touchUi .tb.lg svg { width: 42%; height: 42%; }
#touchUi .tb.lft { transform: translate(-50%, 50%); }
#touchUi .tb.top { transform: translate(50%, -50%); }
#touchUi .tb.pulse { animation: tPulse .8s infinite alternate; }
#touchUi .off { display: none !important; }
@keyframes tPulse { to { border-color: #ff6a4a; color: #ff9a7a; } }
#touchUi .pill { position: absolute; transform: translate(50%, 50%); height: calc(var(--u) * 0.95); padding: 0 calc(var(--u) * 0.35) 0 calc(var(--u) * 0.2);
  border-radius: 999px; border: 2px solid #ffd27a; background: rgba(20,16,8,0.6); color: #ffd27a; display: flex; align-items: center; gap: 6px;
  font: 700 calc(var(--u) * 0.26)/1 system-ui, sans-serif; letter-spacing: .05em; text-shadow: 0 1px 2px #000; white-space: nowrap; }
#touchUi .pill svg { width: calc(var(--u) * 0.55); height: calc(var(--u) * 0.55); }
#touchUi .pill.on { background: rgba(255,200,90,0.45); color: #fff; }
#tWeap { position: absolute; bottom: 6px; transform: translateX(-50%); display: flex; gap: calc(var(--cu) * 0.15); align-items: flex-end; }
#tWeap .wc { position: relative; height: calc(var(--cu) * 1.1); width: calc(var(--cu) * 2.3); border-radius: 8px;
  background: linear-gradient(180deg, rgba(0,0,0,0.25), rgba(0,0,0,0.55)); border: 1.5px solid rgba(255,255,255,0.18);
  color: rgba(255,255,255,0.6); display: flex; flex-direction: column; align-items: center; justify-content: center; }
#tWeap .wc.n { width: calc(var(--cu) * 1.2); }
#tWeap .wc.g { width: calc(var(--cu) * 1.5); }
#tWeap .wc svg { width: 82%; height: 50%; pointer-events: none; }
#tWeap .wc.n svg, #tWeap .wc.g svg { width: 70%; }
#tWeap .wc b { font: 700 calc(var(--cu) * 0.24)/1.1 system-ui, sans-serif; letter-spacing: .03em; white-space: nowrap; max-width: 96%; overflow: hidden; pointer-events: none; }
#tWeap .wc b small { font-weight: 500; opacity: .7; }
#tWeap .wc.on { color: #fff; border-color: #ffd27a; background: linear-gradient(180deg, rgba(255,200,90,0.18), rgba(0,0,0,0.6));
  height: calc(var(--cu) * 1.3); box-shadow: 0 0 12px rgba(255,210,122,0.25); }
#tWeap .wc.low b span { color: #ff6a4a; }
#tWeap .wc i.rl { position: absolute; left: 6px; right: 6px; bottom: 3px; height: 3px; background: rgba(255,255,255,0.15); border-radius: 2px; overflow: hidden; }
#tWeap .wc i.rl u { display: block; height: 100%; width: 0; background: #ffd27a; }
#tWeap .wc .dp { position: absolute; right: -8px; top: -12px; width: calc(var(--cu) * 0.62); height: calc(var(--cu) * 0.62); border-radius: 50%;
  background: rgba(0,0,0,0.65); border: 1.5px solid rgba(255,255,255,0.4); color: #fff; display: flex; align-items: center; justify-content: center; }
#tWeap .wc .dp svg { width: 62%; height: 62%; }
#tWeap .wc .ntab { position: absolute; left: 50%; top: calc(var(--cu) * -0.5); transform: translateX(-50%); width: calc(var(--cu) * 0.95); height: calc(var(--cu) * 0.48);
  border-radius: 8px 8px 0 0; background: rgba(0,0,0,0.55); border: 1.5px solid rgba(255,255,255,0.25); border-bottom: 0; color: #fff;
  font: 700 calc(var(--cu) * 0.3)/calc(var(--cu) * 0.48) system-ui, sans-serif; text-align: center; }
#tWeap .wc .ct { position: absolute; right: 4px; top: 3px; font: 700 calc(var(--cu) * 0.22)/1 system-ui, sans-serif; color: #fff; pointer-events: none; }
#tWeap .wc .ng { color: var(--c); display: contents; }
#tPick { position: absolute; bottom: calc(100% + var(--cu) * 0.6); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column-reverse; gap: 6px; }
#tPick div { min-width: calc(var(--cu) * 2.6); height: calc(var(--cu) * 0.95); padding: 0 10px; border-radius: 10px; display: flex; align-items: center; gap: 8px;
  background: rgba(0,0,0,0.72); border: 1.5px solid rgba(255,255,255,0.25); color: #fff; font: 700 calc(var(--cu) * 0.26)/1 system-ui, sans-serif; white-space: nowrap; }
#tWeap #tPick div svg { width: calc(var(--cu) * 0.55); height: calc(var(--cu) * 0.55); color: var(--c); flex: none; }
#tPick div.sel { border-color: #ffd27a; background: rgba(60,45,15,0.85); }
#tPick div small { margin-left: auto; opacity: .7; }
#touchStick { position: absolute; width: ${STICK_R * 2}px; height: ${STICK_R * 2}px; margin: -${STICK_R}px 0 0 -${STICK_R}px; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.3); background: rgba(0,0,0,0.2); pointer-events: none; }
#touchStick i { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; background: rgba(255,255,255,0.45); }
#touchStick.idle { opacity: .55; }
#touchStick.walk i { background: rgba(255,210,122,0.6); }
body.touch #slots, body.touch #ammoBox { display: none; }
body.touch #radar { width: min(200px, 28vmin); height: min(200px, 28vmin); }
body.touch #radar::after { content: ''; position: absolute; right: 13%; bottom: 13%; width: 10px; height: 10px; border: 2px solid rgba(255,255,255,0.75);
  border-left: 0; border-top: 0; border-radius: 0 0 3px 0; pointer-events: none; }
body.touch #location { top: calc(min(200px, 28vmin) + 16px); width: min(200px, 28vmin); }
body.touch #moneyBox { top: calc(min(200px, 28vmin) + 40px); }
body.touch #moneyBox.canbuy { border-left: 3px solid #8ee07a; animation: tBuy 1s infinite alternate; }
body.touch #moneyBox.canbuy::after { content: 'SHOP ›'; margin-left: 10px; padding: 2px 7px; border-radius: 4px; background: #8ee07a; color: #10200c;
  font-size: 12px; letter-spacing: .06em; text-shadow: none; vertical-align: 3px; }
@keyframes tBuy { to { box-shadow: 0 0 14px rgba(142,224,122,0.45); } }
body.touch #hpBox { transform: scale(0.8); transform-origin: left bottom; }
body.touch #hint { bottom: calc(var(--tbar, 60px) + 60px); }
body.touch #chatInput { pointer-events: auto; }
#rotateMsg { position: fixed; inset: 0; z-index: 1000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  background: #0d0b08; color: #e9dcc0; font: 600 18px/1.4 system-ui, sans-serif; text-align: center; padding: 24px; touch-action: none; }
#rotateMsg.hidden { display: none; }
#rotateMsg svg { width: 96px; height: 96px; color: #ffd27a; animation: tRot 2s ease-in-out infinite; }
#rotateMsg small { font-weight: 400; font-size: 14px; opacity: .7; }
@keyframes tRot { 0%, 20% { transform: rotate(0); } 50%, 80% { transform: rotate(-90deg); } 100% { transform: rotate(0); } }
`;

// buttons: centre from the right (r) / left (l) edge and the bottom (b) / top (t), in units of --u
const BUTTONS = [
  { id: 'fire', icon: 'fire', r: 2.75, b: 2.35, cls: 'lg', hold: 'fire', look: true },
  { id: 'fire2', icon: 'fire', l: 1.2, b: 3.4, hold: 'fire' },
  { id: 'alt', icon: 'scope', label: 'SCOPE', r: 2.45, b: 4.5, hold: 'alt' },
  { id: 'jump', icon: 'jump', r: 0.9, b: 2.75, key: 'Space' },
  { id: 'duck', icon: 'duck', r: 0.9, b: 0.95, toggle: 'KeyC' },
  { id: 'reload', icon: 'reload', r: 4.45, b: 3.25, cls: 'sm', key: 'KeyR' },
  { id: 'pause', icon: 'pause', r: 0.75, t: 0.75, cls: 'sm', act: 'pause' },
];

const $ = (id) => document.getElementById(id);
const within = (el, x, y) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};

export class TouchControls {
  constructor(game) {
    this.g = game;
    this.active = matchMedia('(pointer: coarse)').matches;
    this.mx = 0; this.my = 0; this.walk = false;
    this.stickId = null; this.lookIds = new Map();   // pointerId -> {x, y, x0, y0, t0}
    this.triedFs = false; this.pickOpen = false; this.layoutN = 0; this.barKey = '';
    if (!$('touchCss')) { const st = document.createElement('style'); st.id = 'touchCss'; st.textContent = CSS; document.head.appendChild(st); }

    const el = this.el = document.createElement('div');
    el.id = 'touchUi'; el.className = 'hidden';
    el.innerHTML = `<div id="touchStick" class="idle"><i></i></div><div id="tWeap"></div>`;
    this.stick = el.firstChild; this.bar = el.querySelector('#tWeap');
    this.btns = {};
    for (const d of BUTTONS) {
      const b = document.createElement('div');
      b.className = 'tb' + (d.cls ? ' ' + d.cls : '') + (d.l != null ? ' lft' : '') + (d.t != null ? ' top' : '');
      b.innerHTML = ICON[d.icon] + (d.label ? `<em>${d.label}</em>` : '');
      if (d.r != null) b.style.right = `calc(var(--u) * ${d.r})`; else b.style.left = `calc(var(--u) * ${d.l})`;
      if (d.b != null) b.style.bottom = `calc(var(--u) * ${d.b})`; else b.style.top = `calc(var(--u) * ${d.t})`;
      this.btns[d.id] = b; this.wireButton(b, d);
      el.appendChild(b);
    }
    // context USE pill: PICK UP / SWAP / DEFUSE
    const use = this.use = document.createElement('div');
    use.className = 'pill off'; use.style.right = 'calc(var(--u) * 3.3)'; use.style.bottom = 'calc(var(--u) * 5.75)';
    this.wireButton(use, { key: 'KeyE', holdKey: true });
    el.appendChild(use);
    document.body.appendChild(el);
    // landscape only: in portrait a "turn your device" screen covers the game
    const rot = this.rot = document.createElement('div');
    rot.id = 'rotateMsg'; rot.className = 'hidden';
    rot.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>' +
      '<div>Turn your device sideways to play<br><small>The game runs in landscape only</small></div>';
    rot.addEventListener('pointerdown', (e) => { e.preventDefault(); this.fullscreen(true); });
    document.body.appendChild(rot);

    this.offs = [];
    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); this.offs.push(() => t.removeEventListener(ev, fn, opt)); };
    on(el, 'pointerdown', (e) => this.down(e));
    on(el, 'pointermove', (e) => this.move(e));
    on(el, 'pointerup', (e) => this.up(e));
    on(el, 'pointercancel', (e) => this.up(e, true));
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(this.bar, 'pointerdown', (e) => this.barDown(e));
    on(this.bar, 'pointerup', () => this.barUp());
    on(this.bar, 'pointercancel', () => { clearTimeout(this.longT); this.barPress = null; });
    on(window, 'resize', () => this.layout());
    // the scoreboard is a full-screen overlay above these controls: a tap anywhere on it closes it
    const sb = $('scoreboard');
    if (sb) on(sb, 'pointerdown', (e) => { if (e.pointerType !== 'mouse') { e.preventDefault(); sb.classList.add('hidden'); } });
    // a real touch anywhere turns the controls on (a touchscreen laptop reports a fine pointer)
    on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch' && !this.active) { this.active = true; this.update(); } }, true);
    this.layout();
  }

  layout() {
    const W = window.innerWidth, H = window.innerHeight, m = Math.min(W, H);
    const u = Math.max(34, Math.min(62, m * 0.115));
    const st = this.el.style;
    st.setProperty('--u', u + 'px');
    st.setProperty('--s', Math.round(u * 1.35) + 'px');
    st.setProperty('--lg', Math.round(u * 1.9) + 'px');
    st.setProperty('--sm', Math.round(u * 1.05) + 'px');
    // the weapon bar sits centred in the gap between the health box and the FIRE / reload buttons
    const hr = $('hpBox')?.getBoundingClientRect();
    const left = (hr && hr.width ? hr.right : Math.min(200, W * 0.25)) + 10, right = W - u * 3.8;
    const cu = Math.max(26, Math.min(u, (right - left) / 9.4));
    st.setProperty('--cu', cu + 'px');
    this.bar.style.left = ((left + right) / 2) + 'px';
    document.body.style.setProperty('--tbar', Math.round(cu * 1.3) + 'px');
    if (this.stickId == null) this.placeStick();
  }
  // the joystick is fixed under the left thumb, bottom-left above the health box (it never follows the finger)
  placeStick() {
    const W = window.innerWidth, H = window.innerHeight;
    this.base = { x: Math.max(STICK_R + 40, Math.min(W * 0.2, 230)), y: H - STICK_R - Math.max(70, H * 0.13) };
    const s = this.stick.style;
    s.left = this.base.x + 'px'; s.top = this.base.y + 'px';
    this.stick.firstChild.style.transform = ''; this.stick.classList.add('idle'); this.stick.classList.remove('walk');
  }

  inPlay() { const g = this.g; return this.active && g.running && !g.ui && !g.inspector.on && !this.portrait; }
  isPortrait() { return window.innerHeight > window.innerWidth; }

  fullscreen(force) {
    if (this.triedFs && !force) return;
    this.triedFs = true;
    const d = document.documentElement;
    if (document.fullscreenElement) { screen.orientation?.lock?.('landscape').catch(() => {}); return; }
    try {
      const p = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen && d.webkitRequestFullscreen();
      if (p && p.then) p.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    } catch { /* no fullscreen (iPhone Safari) */ }
  }
  closePicker() { if (this.pickOpen) { this.pickOpen = false; this.barKey = ''; } }

  // ---------------------------------------------------------------- free area: HUD taps, joystick, look
  down(e) {
    e.preventDefault();
    const g = this.g;
    g.sfx.resume(); this.fullscreen();
    if (e.target !== this.el) return;   // buttons and the weapon bar handle their own
    this.closePicker();
    const x = e.clientX, y = e.clientY;
    // the HUD is tappable: radar -> full map, money -> shop, score bar -> scoreboard (any tap closes it)
    const sb = $('scoreboard');
    if (sb && !sb.classList.contains('hidden')) { sb.classList.add('hidden'); return; }
    if (within($('radar'), x, y)) { g.mapOpen = !g.mapOpen; return; }
    if (within($('moneyBox'), x, y)) { if (this.canBuy()) g.openBuy(); else g.hud.notice('The shop is closed here', g.time); return; }
    if (within($('topBar'), x, y)) { sb && sb.classList.remove('hidden'); return; }
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const rec = { x, y, x0: x, y0: y, t0: performance.now() };
    if (this.stickId == null && Math.hypot(x - this.base.x, y - this.base.y) < STICK_R * GRAB) {
      this.stickId = e.pointerId; this.stickRec = rec;
      this.stick.classList.remove('idle');
      this.stickTo(x, y);
    } else this.lookIds.set(e.pointerId, rec);
  }
  move(e) {
    if (e.pointerId === this.stickId) {
      this.stickTo(e.clientX, e.clientY);
      return;
    }
    const last = this.lookIds.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last.x = e.clientX; last.y = e.clientY;
    if (this.inPlay()) this.g.look(dx * LOOK, dy * LOOK);
  }
  up(e, cancel) {
    let rec;
    if (e.pointerId === this.stickId) { rec = this.stickRec; this.stickId = null; this.setStick(0, 0); this.placeStick(); }
    else { rec = this.lookIds.get(e.pointerId); this.lookIds.delete(e.pointerId); }
    // a quick tap anywhere on the open full map closes it
    if (!cancel && rec && this.g.mapOpen && Math.hypot(e.clientX - rec.x0, e.clientY - rec.y0) < TAP_PX && performance.now() - rec.t0 < TAP_MS) this.g.mapOpen = false;
  }
  // the knob follows the finger up to the rim of the fixed base and stays there past it
  stickTo(px, py) {
    let dx = (px - this.base.x) / STICK_R, dy = (py - this.base.y) / STICK_R;
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    this.setStick(dx, dy);
  }
  setStick(x, y) {
    const l = Math.hypot(x, y);
    this.stick.firstChild.style.transform = `translate(${x * STICK_R}px, ${y * STICK_R}px)`;
    if (l < DEAD) { this.mx = 0; this.my = 0; this.walk = false; } else { this.mx = x; this.my = -y; this.walk = l < WALK; }
    this.stick.classList.toggle('walk', this.walk);
  }

  // ---------------------------------------------------------------- round buttons
  wireButton(b, d) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.g.sfx.resume(); this.fullscreen(); this.closePicker();
      try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (d.look) this.lookIds.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
      b.classList.add('on');
      this.press(d, true);
    });
    const release = (e) => {
      this.lookIds.delete(e.pointerId);
      if (!b.classList.contains('on')) return;
      b.classList.remove('on');
      this.press(d, false);
    };
    b.addEventListener('pointermove', (e) => { if (d.look) this.move(e); });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);   // the button was hidden while held
  }
  press(d, down) {
    const g = this.g;
    if (d.hold === 'fire') { down ? g.mouseButton(0) : g.mouseUp(0); return; }
    if (d.hold === 'alt') {
      if (g.me && !g.me.alive) { if (down) { g.keyDown(fakeKey('KeyV')); g.keys.delete('KeyV'); } return; }   // dead: first-person / chase view
      down ? g.mouseButton(2) : g.mouseUp(2); return;
    }
    if (d.toggle) { if (down) { if (g.keys.has(d.toggle)) g.keys.delete(d.toggle); else g.keys.add(d.toggle); } return; }
    if (d.act === 'pause') { if (down) g.openPause(); return; }
    if (down) g.keyDown(fakeKey(d.key));
    else if (d.holdKey || d.key === 'Space') g.keyUp(fakeKey(d.key));
    else g.keys.delete(d.key);
  }

  // ---------------------------------------------------------------- weapon bar
  barDown(e) {
    e.preventDefault(); e.stopPropagation();
    this.g.sfx.resume(); this.fullscreen();
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const a = t.dataset.a, g = this.g;
    if (a === 'drop') { g.keyDown(fakeKey('KeyG')); g.keys.delete('KeyG'); return; }
    if (a === 'tab') { this.pickOpen = !this.pickOpen; this.barKey = ''; return; }
    if (a === 'pick') { this.selectNade(t.dataset.id); this.closePicker(); return; }
    this.closePicker();
    if (a === 'slot') { g.setSlot(+t.dataset.s); return; }
    if (a === 'nade') {   // a long press opens the picker, a tap readies / puts away the grenade (on release)
      this.barPress = true;
      clearTimeout(this.longT);
      this.longT = setTimeout(() => { if (this.barPress) { this.barPress = false; this.pickOpen = true; this.barKey = ''; } }, LONG_MS);
    }
  }
  barUp() {
    clearTimeout(this.longT);
    if (!this.barPress) return;
    this.barPress = false;
    const g = this.g;
    if (g.slot === 4) g.setSlot(g.hasSlot(g.lastSlot) && g.lastSlot !== 4 ? g.lastSlot : 3);
    else g.setSlot(4);
  }
  selectNade(id) {
    const g = this.g;
    if (!g.ownedNades().includes(id)) return;
    g.nadeSel = id;
    if (g.slot !== 4) g.setSlot(4);
  }
  renderBar() {
    const g = this.g, me = g.me;
    if (!me || !me.alive) { if (this.barKey !== 'dead') { this.barKey = 'dead'; this.bar.innerHTML = ''; } return; }
    const wid = g.curWeapon(), reloading = me.rl >= 0 && me.w === wid;
    const own = g.ownedNades(), sel = own.includes(g.nadeSel) ? g.nadeSel : (own.includes(me.ng) ? me.ng : own[0]);
    const key = [me.i1 && me.i1.join(','), me.i2 && me.i2.join(','), me.c4, g.slot, sel, own.map(n => me.g[n]).join(','), me.w, me.mag, me.res,
      reloading ? Math.round(me.rl * 20) : -1, g.curBurst(), this.pickOpen].join('|');
    if (key === this.barKey) return;
    this.barKey = key;
    const card = (s, id, cls, body) => {
      const on = g.slot === s;
      return `<div class="wc ${cls}${on ? ' on' : ''}" data-a="slot" data-s="${s}">${gunIcon(id)}${body}` +
        (on && reloading ? `<i class="rl"><u style="width:${Math.min(100, me.rl * 100).toFixed(0)}%"></u></i>` : '') +
        (on && (s === 1 || s === 2 || s === 5) ? `<span class="dp" data-a="drop">${ICON.drop}</span>` : '') + `</div>`;
    };
    const gun = (s, it) => {
      const W = WEAPONS[it[0]], [mag, res] = me.w === it[0] ? [me.mag, me.res] : [it[1], it[2]];
      const low = W.mag && mag <= W.mag * 0.25, here = g.slot === s;
      return card(s, it[0], low ? 'low' : '', `<b><span>${reloading && here ? '···' : mag}</span><small> / ${res}${here && g.curBurst() ? ' · B' : ''}</small></b>`);
    };
    let h = '';
    if (me.i1) h += gun(1, me.i1);
    if (me.i2) h += gun(2, me.i2);
    h += card(3, 'knife', 'n', '');
    if (me.c4) h += card(5, 'c4', 'n', '<b>C4</b>');
    if (own.length) {
      const total = own.reduce((n, id) => n + me.g[id], 0);
      h += `<div class="wc g${g.slot === 4 ? ' on' : ''}" data-a="nade" style="--c:${NADE_COLOR[sel]}"><span class="ng">${GUN.grenade}</span>` +
        `<b>${NADE_SHORT[sel]}</b><span class="ct">${total}</span>` +
        (own.length > 1 ? `<span class="ntab" data-a="tab">${this.pickOpen ? '▾' : '▴'}</span>` : '') +
        (this.pickOpen ? `<div id="tPick">${own.map(id => `<div data-a="pick" data-id="${id}" class="${id === sel ? 'sel' : ''}" style="--c:${NADE_COLOR[id]}">${GUN.grenade}${WEAPONS[id].name}<small>×${me.g[id]}</small></div>`).join('')}</div>` : '') +
        `</div>`;
    }
    this.bar.innerHTML = h;
  }

  // ---------------------------------------------------------------- per frame
  canBuy() {
    const g = this.g, s = g.snap, me = g.me;
    return !!(s && me && me.alive && s.buyLeft > 0 && (s.phase === 'freeze' || inBuyZone(me.team, g.body.x, g.body.z)));
  }
  update() {
    const g = this.g;
    this.portrait = this.active && g.running && this.isPortrait();
    this.rot.classList.toggle('hidden', !this.portrait);
    if (this.portrait && !this.wasPortrait) { g.keys.clear(); g.fireHeld = false; g.altHeld = false; g.useHeld = false; }
    this.wasPortrait = this.portrait;
    const play = this.inPlay();
    document.body.classList.toggle('touch', this.active && g.running);
    this.el.classList.toggle('hidden', !play);
    if (!play) {
      if (this.stickId != null || this.lookIds.size) { this.stickId = null; this.lookIds.clear(); this.placeStick(); }
      this.mx = 0; this.my = 0; this.walk = false; this.closePicker();
      return;
    }
    if (++this.layoutN % 30 === 1) this.layout();   // the health box size settles after the HUD fills in
    const me = g.me, alive = !!(me && me.alive), s = g.snap;
    const W = WEAPONS[g.curWeapon()] || {};
    $('moneyBox').classList.toggle('canbuy', this.canBuy());

    // context ALT button
    let alt = null;
    if (!alive) alt = ['view', 'VIEW'];
    else if (W.type === 'grenade') alt = ['lob', 'LOB'];
    else if (W.melee) alt = ['stab', 'STAB'];
    else if (W.revolver) alt = ['fan', 'FAN'];
    else if (W.burst) alt = ['burst', g.curBurst() ? 'AUTO' : 'BURST'];
    else if (W.scope || W.sight) alt = ['scope', 'SCOPE'];
    const ab = this.btns.alt;
    ab.classList.toggle('off', !alt);
    if (alt && ab.dataset.k !== alt[1]) { ab.dataset.k = alt[1]; ab.innerHTML = ICON[alt[0]] + `<em>${alt[1]}</em>`; }
    ab.classList.toggle('lit', alive && g.scopeLevel > 0);

    for (const id of ['jump', 'duck', 'fire2']) this.btns[id].classList.toggle('off', !alive);
    this.btns.duck.classList.toggle('lit', g.keys.has('KeyC'));
    // reload: only with a magazine gun; pulses when the magazine is empty
    const empty = alive && !!W.mag && me.w === g.curWeapon() && me.mag === 0 && me.res > 0;
    this.btns.reload.classList.toggle('off', !alive || !W.mag);
    this.btns.reload.classList.toggle('pulse', empty);
    const fe = this.btns.fire, fk = alive ? 'f' : 'n';
    if (fe.dataset.k !== fk) { fe.dataset.k = fk; fe.innerHTML = ICON.fire + (alive ? '' : '<em>NEXT</em>'); }

    // context USE pill
    let use = null;
    if (alive && s) {
      if (me.team === 'CT' && s.bomb && s.bomb.st === 'planted' && g.bombDist() < 1.8) use = ['cut', 'HOLD · DEFUSE'];
      else { const d = g.nearDrop(); if (d) use = ['hand', (me['i' + WEAPONS[d.w].slot] ? 'SWAP · ' : 'PICK UP · ') + WEAPONS[d.w].name]; }
    }
    if (use || this.use.classList.contains('on')) {
      this.use.classList.remove('off');
      if (use && this.use.dataset.k !== use[1]) { this.use.dataset.k = use[1]; this.use.innerHTML = ICON[use[0]] + use[1]; }
    } else this.use.classList.add('off');

    this.renderBar();
  }

  // the controls shown on the hints instead of the keyboard keys
  hint(h) {
    if (!this.active || !h) return h;
    return h.replace('Hold LMB', 'Hold FIRE').replace('press 5 for C4', 'tap the C4 below')
      .replace(/Press B to buy/g, 'Tap your money to buy').replace(/Press E to /g, 'Tap the button to ').replace(' · J to ask for a drop', '');
  }

  dispose() {
    for (const f of this.offs) f();
    clearTimeout(this.longT);
    this.el.remove(); this.rot.remove();
    document.body.classList.remove('touch');
    $('moneyBox')?.classList.remove('canbuy');
  }
}

function fakeKey(code) {
  return { code, repeat: false, ctrlKey: false, target: document.body, preventDefault() {} };
}
