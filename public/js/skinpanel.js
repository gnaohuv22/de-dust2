// The gun skins sheet of the main menu. First a tile for every gun, shown in the skin it wears; a click opens that gun: large, turning
// slowly (dragging turns it by hand), beside a tile of the same gun in every skin. One renderer off the page draws all of it: it is made
// when the sheet is first seen, the small pictures come one at a time and are kept, and it draws only while the sheet is on the screen.
import * as THREE from 'three';
import { toneMapping } from './world.js';
import { makeEnv } from './viewmodel.js';
import { gunInstance } from './models.js';
import { paintGun, freeSkin, loadSkin, skinReady } from './skins.js';
import { WEAPONS } from '../shared/weapons.js';
import { SKINS, SKIN_GUNS } from '../shared/skins.js';

const GROUPS = { pistol: 'Pistols', smg: 'SMGs', rifle: 'Rifles', sniper: 'Snipers', shotgun: 'Heavy', mg: 'Heavy' }, ORDER = Object.keys(GROUPS);
const GUNS = [...SKIN_GUNS].sort((a, b) => ORDER.indexOf(WEAPONS[a].type) - ORDER.indexOf(WEAPONS[b].type));
const TW = 320, TH = 160;   // pixels of a small picture

// el: the empty element to fill; get() -> { gun: skin }, set(skins): a new choice
export function createSkinPanel(el, { get, set }) {
  const make = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; parent.append(e); return e; };
  const tile = (parent, title) => { const b = make('button', 'skTile', parent), c = make('canvas', '', b); c.width = TW; c.height = TH; b.cap = make('span', '', b, title); b.sub = make('small', '', b); b.pic = c; return b; };
  // ---- all guns
  const home = make('div', '', el), bar = make('div', 'skBar', home), chips = {}, tiles = {}; let group = '';
  for (const g of ['', ...new Set(Object.values(GROUPS))]) { chips[g] = make('button', 'secondary small', bar, g || 'All guns'); chips[g].onclick = () => { group = g; sync(); }; }
  const info = make('span', 'skInfo', bar), none = make('button', 'secondary small', bar, 'Remove all skins'), grid = make('div', 'skGrid', home);
  grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Guns');
  for (const id of GUNS) { tiles[id] = tile(grid, WEAPONS[id].name); tiles[id].onclick = () => show(id); }
  none.onclick = () => { set({}); sync(); };
  // ---- one gun
  const one = make('div', '', el), head = make('div', 'skBar', one), back = make('button', 'secondary small', head, '\u2190 All guns'), prev = make('button', 'secondary small', head, 'Previous gun'), next = make('button', 'secondary small', head, 'Next gun');
  make('span', 'skInfo', head); const all = make('button', 'secondary small', head, 'Use on all guns');
  const body = make('div', 'skOne', one), stage = make('div', 'knStage skStage', body), view = make('canvas', '', stage), name = make('b', 'knName', stage), list = make('div', 'skGrid', body), cards = {};
  view.setAttribute('role', 'img'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Skins');
  for (const f of ['', ...Object.keys(SKINS)]) { cards[f] = tile(list, SKINS[f] || 'Default'); cards[f].onclick = () => { const s = { ...get() }; if (f) s[cur] = f; else delete s[cur]; set(s); sync(); }; }
  const shown = () => GUNS.filter(id => !group || GROUPS[WEAPONS[id].type] === group);
  const step = (n) => { const l = shown(); show(l[(l.indexOf(cur) + n + l.length) % l.length]); };
  back.onclick = () => { const id = cur; show(null); tiles[id].focus({ preventScroll: true }); tiles[id].scrollIntoView({ block: 'nearest' }); };
  one.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back.onclick(); } });   // (back to the guns first, then out of the sheet)
  prev.onclick = () => step(-1); next.onclick = () => step(1);
  all.onclick = () => { const f = get()[cur]; if (f) { set(Object.fromEntries(GUNS.map(id => [id, f]))); sync(); } };

  let r = null, scene, cam, pivot, gun = null, gunId = '', wears = '', on = false, last = 0, time = 0, turn = null, cur = null;
  const pics = new Map();   // 'gun|skin' -> its small picture
  function show(id) { cur = id; turn = null; time = 0; sync(); (el.closest('.mm-sheet') || el).scrollTop = 0; list.scrollTop = 0; if (id && !one.contains(document.activeElement)) back.focus({ preventScroll: true }); }
  function sync() {
    const s = get(), n = Object.keys(s).length, l = shown();
    home.hidden = !!cur; one.hidden = !cur;
    for (const g in chips) chips[g].setAttribute('aria-pressed', String(g === group));
    info.textContent = `${n} of ${GUNS.length} guns with a skin`; none.disabled = !n;
    for (const id of GUNS) { const t = tiles[id], f = s[id] || ''; t.hidden = !l.includes(id); t.classList.toggle('worn', !!f); t.sub.textContent = SKINS[f] || 'Default'; }
    if (cur) {
      const f = s[cur] || '';
      name.textContent = WEAPONS[cur].name; view.setAttribute('aria-label', `${WEAPONS[cur].name}, ${SKINS[f] || 'no skin'}`); all.disabled = !f;
      for (const k in cards) cards[k].setAttribute('aria-pressed', String(k === f));
    }
    wanted();
  }
  // the small pictures on the page: those that are there are put up at once, the rest waits for frame(), in the order of the skins (each is drawn up once)
  let queue = [];
  function wanted() {
    const s = get(), want = cur ? Object.keys(cards).map(f => [cards[f].pic, cur, f]) : shown().map(id => [tiles[id].pic, id, s[id] || '']);
    queue = [];
    for (const [c, id, f] of want) {
      const key = id + '|' + f; if (c.dataset.has === key) continue;
      const p = pics.get(key), g = c.getContext('2d'); g.clearRect(0, 0, TW, TH); c.dataset.has = p ? key : '';
      if (p) g.drawImage(p, 0, 0); else queue.push([c, id, f, key]);
    }
    if (!cur) { const first = [...new Set(queue.map(q => q[2]))]; queue.sort((a, b) => first.indexOf(a[2]) - first.indexOf(b[2])); }
  }
  // the camera round a gun seen from its left side: w / h of the picture, room round it
  function aim(size, aspect, room) { const h = Math.max(size.y, size.z / aspect) * 0.5 * room; cam.left = -h * aspect; cam.right = h * aspect; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix(); }
  function centred(id) {
    const g = gunInstance(id, true), b = new THREE.Box3().setFromObject(g), o = new THREE.Group(); o.userData.size = b.getSize(new THREE.Vector3());
    g.position.sub(b.getCenter(new THREE.Vector3())); o.add(g); o.userData.gun = g; return o;
  }
  function size(w, h) { if (r.domElement.width !== w || r.domElement.height !== h) r.setSize(w, h, false); }
  function small([c, id, f, key]) {
    const o = centred(id); paintGun(o.userData.gun, f);
    if (gun) pivot.remove(gun);
    pivot.add(o); pivot.rotation.y = 0.12; aim(o.userData.size, TW / TH, 1.1); size(TW, TH); r.render(scene, cam); pivot.remove(o);
    if (gun) pivot.add(gun);
    const p = document.createElement('canvas'); p.width = TW; p.height = TH; p.getContext('2d').drawImage(r.domElement, 0, 0); pics.set(key, p);
    c.getContext('2d').drawImage(p, 0, 0); c.dataset.has = key;
    if (f && f !== wears && queue[0]?.[2] !== f) freeSkin(f);   // (large textures: only the big gun's stay)
  }
  function big(dt) {
    const f = get()[cur] || '';
    if (gunId !== cur) { if (gun) pivot.remove(gun); gun = centred(cur); gunId = cur; pivot.add(gun); wears = null; }
    if (wears !== f) { const old = wears; paintGun(gun.userData.gun, f); wears = f; if (old) freeSkin(old); }
    const pr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(stage.clientWidth * pr), h = Math.round(stage.clientHeight * pr); if (!w || !h) return;
    time += dt; pivot.rotation.y = turn ?? Math.sin(time * 0.7) * 0.45;
    aim(gun.userData.size, w / h, 1.16); size(w, h); r.render(scene, cam);
    if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    const g = view.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(r.domElement, 0, 0);
  }
  function start() {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); toneMapping(r);
    scene = new THREE.Scene(); scene.environment = makeEnv(r).texture;
    scene.add(new THREE.HemisphereLight('#fff6e6', '#8a7458', 1)); const d = new THREE.DirectionalLight('#fff3dc', 2.4); d.position.set(-3, 2.5, -1); scene.add(d);
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 8); cam.position.set(-3, 0.5, 0); cam.lookAt(0, 0, 0);
    pivot = new THREE.Group(); scene.add(pivot);
  }
  view.onpointerdown = (e) => { view.setPointerCapture(e.pointerId); turn ??= pivot?.rotation.y || 0; };
  view.onpointermove = (e) => { if (e.buttons & 1 && turn !== null) turn += e.movementX * 0.01; };
  function frame(now) {
    if (!on) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); if (dt < 0.012) return;
    last = now;
    for (const f of new Set(queue.slice(0, 6).map(q => q[2]))) loadSkin(f);
    if (queue.length && skinReady(queue[0][2])) { const q = queue.shift(); try { small(q); } catch (e) { console.warn('skin picture', q[3], e); } }
    if (cur) big(dt);
  }
  // on the screen or not: the browser tells (as in knifepanel.js)
  new IntersectionObserver((l) => {
    const v = l[l.length - 1].isIntersecting; if (v === on) return;
    on = v; if (!on) return;
    try { if (!r) start(); } catch (e) { console.warn('skin preview', e); on = false; return; }
    wears = null; sync(); last = performance.now(); requestAnimationFrame(frame);
  }).observe(el);
  sync();
  return { sync, open() { show(null); } };
}
