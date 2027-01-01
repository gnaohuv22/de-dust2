// The model viewer (models.html): every weapon's first-person model, turned by hand. It takes the guns from models.js alone,
// so neither the map nor the game is loaded. The light is the view model's (viewmodel.js: makeEnv and the ViewModel
// constructor), the tone curve the game's (world.js buildWorld): keep the copies below in step with them.
import * as THREE from 'three';
import { WEAPONS, BUY_MENU, spareAmmo, accurateRange } from '../shared/weapons.js';
import { SHELL } from '../shared/reload.js';
import { KNIVES, KNIFE_MODELS } from '../shared/knives.js';
import { SKINS, canPaint, skinsOf } from '../shared/skins.js';
import { paintGun, freeSkin, loadSkin, skinReady } from './skins.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('view');

// ------------------------------------------------------------------ the list: buy menu order, one group per class
const CLASS = { pistol: ['Pistols', 'Pistol'], smg: ['SMGs', 'SMG'], rifle: ['Rifles', 'Rifle'], sniper: ['Sniper rifles', 'Sniper rifle'], shotgun: ['Shotguns', 'Shotgun'],
  mg: ['Machine guns', 'Machine gun'], knife: ['Knives', 'Knife'], grenade: ['Grenades', 'Grenade'], c4: ['Bomb', 'Bomb'] };
const ALIAS = { knife: 'karambit', c4: 'bomb', elite: 'beretta dualies', hegrenade: 'frag', incgrenade: 'fire', molotov: 'fire', deagle: 'deagle', usp: 'silencer', m4a1s: 'silencer' };
const bought = BUY_MENU.flatMap(c => c.items), rank = (id) => { const i = bought.indexOf(id); return i < 0 ? 999 : i; };
const NAME = (id) => id === 'knife' ? KNIVES.karambit.name : WEAPONS[id].name;
const IDS = Object.keys(CLASS).flatMap(t => t === 'knife' ? KNIFE_MODELS : Object.keys(WEAPONS).filter(id => WEAPONS[id].type === t).sort((a, b) => rank(a) - rank(b)));
const TW = 168, TH = 88;   // thumbnail pixels
const row = {}, thumb = {};
let shownIds = IDS;
for (const t in CLASS) {
  const sec = document.createElement('section'), h = document.createElement('h2');
  h.textContent = CLASS[t][0]; sec.append(h);
  for (const id of IDS) if (WEAPONS[id].type === t) {
    const b = row[id] = document.createElement('button'), c = thumb[id] = document.createElement('canvas'), s = document.createElement('span');
    c.width = TW; c.height = TH; s.textContent = NAME(id);
    b.type = 'button'; b.tabIndex = -1; b.dataset.id = id; b.append(c, s); b.onclick = () => select(id);
    sec.append(b);
  }
  $('groups').append(sec);
}
$('find').addEventListener('input', () => {
  const words = $('find').value.toLowerCase().split(/\s+/).filter(Boolean);
  shownIds = IDS.filter(id => { const W = WEAPONS[id], text = `${id} ${W.name} ${W.name.replace(/[^a-z0-9]/gi, '')} ${CLASS[W.type].join(' ')} ${ALIAS[id] || ''}`.toLowerCase(); return words.every(w => text.includes(w)); });
  for (const id of IDS) row[id].hidden = !shownIds.includes(id);
  for (const sec of $('groups').children) sec.hidden = !sec.querySelector('button:not([hidden])');
  $('none').hidden = !!shownIds.length; $('none').textContent = shownIds.length ? '' : `No model matches “${$('find').value}”.`;
  tabStop();
});
// one row takes the Tab key: the chosen one, or the first of a search that hides it
function tabStop() { const at = shownIds.includes(cur) ? cur : shownIds[0]; for (const id of IDS) row[id].tabIndex = id === at ? 0 : -1; }

// ------------------------------------------------------------------ skins: the player's own choice, the same as in the main menu (game.js: settings)
const SAVE = 'csd2settings', saved = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
let worn = skinsOf(saved().skins);
const skinOf = (id) => worn[id] || '', cards = {};
for (const f of ['', ...Object.keys(SKINS)]) {
  const b = cards[f] = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('span');
  c.width = TW; c.height = TH; s.textContent = SKINS[f] || 'Default'; b.type = 'button'; b.append(c, s); $('skins').append(b);
  b.onclick = () => {
    const old = skinOf(cur); if (old === f) return;
    worn = skinsOf({ ...worn, [cur]: f });
    try { localStorage.setItem(SAVE, JSON.stringify({ ...saved(), skins: worn })); } catch { /* storage off: for this visit only */ }
    pressed(); if (now) { dress(now, now.skin = f); draw(); if (old) freeSkin(old); ask(cur); }
  };
}
const pressed = () => { for (const f in cards) cards[f].setAttribute('aria-pressed', String(f === skinOf(cur))); };
function dress(m, f) { if (!skinReady(f)) loadSkin(f).then(() => { if (m === now) draw(); }); for (const g of m.guns) paintGun(g, f); }

// ------------------------------------------------------------------ figures, as weapons.js has them
function figures(id) {
  const W = WEAPONS[id], f = [], add = (k, v) => f.push([k, v]);
  if (W.price) add('Price', '$' + W.price.toLocaleString('en-US'));
  if (W.melee) { add('Slash', `${W.damage}, then ${W.comboDamage}`); add('Stab', W.heavy.damage); add('From behind', `${W.backstab} / ${W.heavy.backstab}`); }
  else if (W.nade === 'fire') add('Burn damage', `${W.damage} per second`);
  else if (W.damage) add('Damage', W.pellets ? `${W.damage} × ${W.pellets}` : W.damage);
  if (W.mag) {
    add('Armor penetration', Math.round(W.pen * 100) + '%');
    add('Rate of fire', Math.round(60 / W.rof) + ' RPM');
    add('Mode', W.revolver ? 'Double action' : (W.auto ? 'Automatic' : W.pellets && W.rof > 0.5 ? 'Pump action' : W.scope ? 'Bolt action' : 'Semi-automatic') + (W.burst ? ', burst' : ''));
    add(W.shells ? 'Shells' : 'Magazine', `${W.mag} + ${spareAmmo(W, W.reserve)}${W.shells ? '' : ' mags'}`);
    add('Reload', W.shells ? `${SHELL.per} s per shell` : W.reload + ' s');
    add('Accurate range', Math.round(accurateRange(W)) + ' m');
  }
  if (W.radius) add('Blast radius', W.radius + ' m');
  if (W.fuse) add('Fuse', W.fuse + ' s');
  if (W.max) add('Carry limit', W.max);
  if (W.reward) add('Kill reward', '$' + W.reward.toLocaleString('en-US'));
  return f;
}
function describe(id) {
  const W = WEAPONS[id];
  $('name').textContent = NAME(id);
  $('cls').textContent = [CLASS[W.type][1], W.team ? `${W.team} only` : '', W.silenced && 'silenced', (W.scope && 'scope') || (W.sight && 'sight')].filter(Boolean).join(' · ');
  $('figs').replaceChildren(...figures(id).map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), e = document.createElement('dd'); t.textContent = k; e.textContent = v; d.append(t, e); return d; }));
  canvas.setAttribute('aria-label', `3D model: ${NAME(id)}`);
}

// ------------------------------------------------------------------ scene
let renderer = null, gunInstance = null, gunView = null;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.01, 40), pivot = new THREE.Group();
scene.add(pivot);
{
  scene.add(new THREE.HemisphereLight('#fff6e6', '#8a7458', 0.9));
  const d = new THREE.DirectionalLight('#fff3dc', 2.2); d.position.set(1, 2, 1.2); scene.add(d);
}
function makeEnv() {
  const s = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 32, 16), cols = [], pos = geo.attributes.position;
  const top = new THREE.Color('#cfe0f5'), hor = new THREE.Color('#f1dcb4'), bot = new THREE.Color('#6b5236'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; c.copy(hor).lerp(y > 0 ? top : bot, Math.pow(Math.abs(y), y > 0 ? 0.7 : 0.4)); cols.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.5, 4.5) }));
  sun.position.set(5, 7, 3); s.add(sun);
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s, 0.03).texture;
  pm.dispose(); s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}
function makeRenderer() {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float peak = max( max( color.r, color.g ), color.b );
  if ( peak > 0.8 ) {
    float k = 0.8 + 0.2 * ( 1.0 - exp( - ( peak - 0.8 ) / 0.2 ) );
    color = mix( color * ( k / peak ), vec3( k ), clamp( ( peak - 0.8 ) * 0.35, 0.0, 0.5 ) );
  }
  return color;
}`);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });   // (the backgrounds are the page's)
  renderer.toneMapping = THREE.CustomToneMapping;
  scene.environment = makeEnv();
}

// a model centred on its own box: g = the group to turn, r = how far it reaches from its upright axis, h = half its height
const built = {};
function model(id) {
  if (built[id]) return built[id];
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const gun = gunInstance(id, true), guns = [gun]; body.add(gun);
  if (KNIFE_MODELS.includes(id)) gun.rotation.x = gunView(id)?.moves ? -Math.PI / 2 : 1.15;   // (they stand in their own space: laid flat, point to the left)
  if (WEAPONS[id].dual) {   // the pair, the left one ahead so that both show from the side
    const two = gunInstance(id, true); two.position.set(-0.07, 0.09, -0.17); body.add(two); guns.push(two);
  }
  const box = new THREE.Box3().setFromObject(body, true), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  body.position.sub(c);
  return built[id] = { g, guns, r: Math.hypot(s.x, s.z) / 2, h: s.y / 2 };
}
// the distance from which the model fits into the picture however far it is turned at this pitch (its box, 24 steps round)
const COS = [], SIN = []; for (let i = 0; i < 24; i++) { COS.push(Math.cos(i * Math.PI / 12)); SIN.push(Math.sin(i * Math.PI / 12)); }
function fit(m, pitch, aspect) {
  const tv = Math.tan(camera.fov * Math.PI / 360) / 1.16, tu = tv * aspect, cp = Math.cos(pitch), sp = Math.sin(pitch); let d = 0;
  for (let i = 0; i < 24; i++) {
    const x = m.r * Math.abs(COS[i]), z = m.r * SIN[i], z1 = z * cp + m.h * sp, z2 = z * cp - m.h * sp;
    d = Math.max(d, x / tu + Math.max(z1, z2), Math.abs(m.h * cp - z * sp) / tv + z1, Math.abs(-m.h * cp - z * sp) / tv + z2);
  }
  return d;
}

// ------------------------------------------------------------------ view: eased towards where the pointer has put it
// the resting angles [yaw, pitch]: a gun muzzle right and a little towards the eye, its ejection port in sight
const REST = { knife: [-1.2, 0.12], grenade: [-0.6, 0.2], c4: [0.5, 0.65] }, GUN_REST = [-1.95, 0.16], rest = (id) => REST[WEAPONS[id].type] || GUN_REST;
const PMAX = Math.PI / 2, calm = matchMedia('(prefers-reduced-motion: reduce)');
const to = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }, at = { ...to };
let cur = null, now = null, auto = !calm.matches, raf = 0, last = 0, W = 1, H = 1;
function wake() { if (!raf && now) { last = 0; raf = requestAnimationFrame(frame); } }
function draw() {
  pivot.rotation.set(at.pitch, at.yaw, 0);
  camera.position.z = fit(now, at.pitch, camera.aspect);
  pivot.position.set(at.x, at.y, 0);
  camera.zoom = at.zoom; camera.updateProjectionMatrix();   // (magnified, not nearer: the eye never ends up inside the model)
  renderer.render(scene, camera);
}
function frame(t) {
  if (auto && last && t - last < 14) { raf = requestAnimationFrame(frame); return; }   // (turning by itself: 60 pictures a second do, whatever the screen's rate)
  const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60, k = 1 - Math.exp(-dt * 16); last = t; raf = 0;
  if (auto) to.yaw += dt * 0.45;
  let off = 0;
  for (const n in at) { const d = to[n] - at[n]; off = Math.max(off, Math.abs(d)); at[n] = Math.abs(d) < 1e-4 ? to[n] : at[n] + d * k; }
  draw();
  if (auto || off > 1e-4) raf = requestAnimationFrame(frame);
}
function setAuto(on) { auto = on; $('spin').setAttribute('aria-pressed', on); wake(); }
function clampPan() { const m = now ? now.r + now.h : 1; to.x = Math.max(-m, Math.min(m, to.x)); to.y = Math.max(-m, Math.min(m, to.y)); }
const turn = (dx, dy) => { to.yaw += dx; to.pitch = Math.max(-PMAX, Math.min(PMAX, to.pitch + dy)); setAuto(false); };
const zoom = (f) => { to.zoom = Math.max(0.6, Math.min(8, to.zoom * f)); wake(); };
function pan(dx, dy) { const s = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / (H * to.zoom); to.x += dx * s; to.y -= dy * s; clampPan(); wake(); }
function reset(jump) {
  const [yaw, pitch] = rest(cur);
  at.yaw -= Math.round((at.yaw - yaw) / (2 * Math.PI)) * 2 * Math.PI;   // home the short way round
  to.yaw = yaw; to.pitch = pitch; to.zoom = 1; to.x = to.y = 0;
  if (jump) Object.assign(at, to);
  wake();
}
function resize() {
  W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false);
  camera.aspect = W / H; if (now) draw();   // (at once: a resized canvas is empty)
}

// ------------------------------------------------------------------ choosing a model
function select(id, keepHash) {
  if (id === cur) return;
  const first = !cur; cur = id;
  for (const i of IDS) if (i === id) row[i].setAttribute('aria-current', 'true'); else row[i].removeAttribute('aria-current');
  const focus = $('groups').contains(document.activeElement);
  tabStop(); if (focus) row[id].focus({ preventScroll: true });
  row[id].scrollIntoView({ block: first ? 'center' : 'nearest' });
  $('skinSide').hidden = !canPaint(id); pressed(); $('skins').scrollTop = 0;
  describe(id); document.title = `${WEAPONS[id].name} · Model viewer · Dust 2`;
  if (!keepHash) history.replaceState(null, '', '#' + id);   // (no history entry per model: Back leaves the page)
  if (gunInstance) show();
}
function show() {
  try {
    if (now) pivot.remove(now.g);
    const old = now && now.skin; now = null; now = model(cur); pivot.add(now.g);
    now.skin = canPaint(cur) ? skinOf(cur) : ''; dress(now, now.skin); if (old && old !== now.skin) freeSkin(old);
    if (canPaint(cur)) for (const f in cards) { cards[f].firstChild.getContext('2d').clearRect(0, 0, TW, TH); ask(cur, f); }
    $('msg').hidden = true; reset(true); draw();
    stage.dataset.shown = cur;
  } catch (e) { now = null; renderer.clear(); console.error(cur, e); say(`${WEAPONS[cur].name} could not be built.`); }
}
function say(text) { $('msg').textContent = text; $('msg').hidden = false; }
function step(n) {
  if (!shownIds.length) return;
  const i = shownIds.indexOf(cur);
  select(shownIds[i < 0 ? (n > 0 ? 0 : shownIds.length - 1) : (i + n + shownIds.length) % shownIds.length]);
}
const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)).toLowerCase(); return IDS.includes(id) ? id : null; };
addEventListener('hashchange', () => { const id = fromHash(); if (id) select(id, true); });

// ------------------------------------------------------------------ input
const ptr = new Map(); let gap = 0, midX = 0, midY = 0;
const pair = () => { const [a, b] = [...ptr.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button > 0 }); canvas.classList.add('drag');
  if (e.button === 1) e.preventDefault();   // (no autoscroll)
  if (ptr.size === 2) [gap, midX, midY] = pair();
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 2) { const [g, x, y] = pair(); if (gap > 0 && g > 0) zoom(g / gap); pan(x - midX, y - midY); gap = g; midX = x; midY = y; setAuto(false); }
  else if (ptr.size === 1 && (dx || dy)) p.pan ? pan(dx, dy) : turn(dx * 0.009, dy * 0.009);
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { ptr.delete(e.pointerId); if (!ptr.size) canvas.classList.remove('drag'); });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-Math.max(-240, Math.min(240, e.deltaMode ? e.deltaY * 33 : e.deltaY)) * 0.0014)); }, { passive: false });
canvas.addEventListener('dblclick', () => cur && reset());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('spin').onclick = () => setAuto(!auto); $('reset').onclick = () => reset();
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const typing = e.target === $('find'), k = e.key;
  if (typing) {
    if (k === 'Escape') { $('find').value = ''; $('find').dispatchEvent(new Event('input')); return; }
    if (k === 'Enter' && shownIds.length) { select(shownIds[0]); return; }
    if (k !== 'ArrowUp' && k !== 'ArrowDown') return;   // (left and right move the caret)
  }
  const h = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, v = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
  if (e.shiftKey && !typing && (h || v)) turn(h * 0.2, v * 0.2);
  else if (h || v) step(h || v);
  else if (k === '+' || k === '=') zoom(1.2);
  else if (k === '-') zoom(1 / 1.2);
  else if (k === 'r' || k === 'R') reset();
  else return;
  e.preventDefault();
});
const BG = 'dust2.viewer.bg';
function setBg(v) { stage.dataset.bg = v; for (const b of document.querySelectorAll('.bgs button')) b.setAttribute('aria-pressed', b.dataset.v === v); try { localStorage.setItem(BG, v); } catch { /* storage off */ } }
for (const b of document.querySelectorAll('.bgs button')) b.onclick = () => setBg(b.dataset.v);
{ let v = null; try { v = localStorage.getItem(BG); } catch { /* storage off */ } setBg(['dark', 'neutral', 'light'].includes(v) ? v : 'neutral'); }

// ------------------------------------------------------------------ thumbnails
// Rows in sight get theirs one at a time when the page is idle: drawn into a corner of the same canvas, copied out, and the
// chosen model drawn over it before the browser shows anything.
// A skin's card asks for 'gun|skin'; what is left of a gun no longer on show is dropped.
const want = new Set(); let queued = false;
function ask(id, f) { want.add(f === undefined ? id : id + '|' + f); if (!queued) { queued = true; idle(pump); } }
const idle = typeof requestIdleCallback === 'function' ? (f) => requestIdleCallback(f, { timeout: 500 }) : (f) => setTimeout(f, 60);
function drawThumb(id, f = canPaint(id) ? skinOf(id) : '', to = thumb[id]) {
  const m = model(id), pr = renderer.getPixelRatio(), [yaw, pitch] = rest(id), [w, h] = [TW / pr, TH / pr], g = to.getContext('2d');
  if (now) pivot.remove(now.g);
  try {
    dress(m, f); pivot.add(m.g); pivot.position.set(0, 0, 0); pivot.rotation.set(pitch, yaw, 0);
    camera.aspect = TW / TH; camera.zoom = m.r > 2.5 * m.h ? 1.2 : 1.1; camera.position.z = fit(m, pitch, camera.aspect); camera.updateProjectionMatrix();
    renderer.setViewport(0, 0, w, h); renderer.render(scene, camera);
    g.clearRect(0, 0, TW, TH); g.drawImage(canvas, 0, canvas.height - TH, TW, TH, 0, 0, TW, TH);
  } finally {
    pivot.remove(m.g); renderer.setViewport(0, 0, W, H); camera.aspect = W / H;
    if (m === now) dress(m, skinOf(cur)); if (f && !(now && skinOf(cur) === f)) freeSkin(f);   // (large textures: only those of the gun on show stay)
    if (now) { pivot.add(now.g); draw(); } else renderer.clear();
  }
}
function pump() {
  queued = false;
  if (ptr.size) { queued = true; setTimeout(pump, 300); return; }   // not under a drag
  for (const w of want) if (w.includes('|') && !w.startsWith(cur + '|')) want.delete(w);
  const id = [...want].find(w => w.includes('|')) || [...want][0]; if (!id) return;
  const [gun, f] = id.split('|'), skin = f ?? (canPaint(gun) ? skinOf(gun) : '');
  if (!skinReady(skin)) { queued = true; loadSkin(skin).then(pump); return; }
  want.delete(id);
  try { f === undefined ? drawThumb(gun) : drawThumb(gun, f, cards[f].firstChild); } catch (e) { console.warn('thumbnail', id, e); }
  if (want.size) { queued = true; idle(pump); }
}
function watchRows() {
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); want.add(e.target.dataset.id); }
    if (want.size && !queued) { queued = true; idle(pump); }
  }, { root: $('groups') });
  for (const id of IDS) io.observe(row[id]);
}

// ------------------------------------------------------------------ start: the list and the figures at once, the models when they are in
setAuto(auto);
select(fromHash() || 'ak47');
globalThis.boot = { n: 0, d: 0, add() { this.n++; }, done() { this.d++; say(`Loading models… ${this.d} / ${this.n}`); } };   // (glb.js and knife.js report to it)
try {
  makeRenderer();
  ({ gunInstance } = await import('./models.js')); ({ gunView } = await import('./guns/index.js'));
  new ResizeObserver(resize).observe(stage); resize();
  show(); wake(); watchRows();
  canvas.addEventListener('webglcontextrestored', () => { scene.environment = makeEnv(); if (now) draw(); });
} catch (e) {
  console.error(e);
  say(renderer ? 'The models could not be loaded. Reload the page to try again.' : 'This page needs WebGL, which is not available in this browser.');
}
