// The knife panel (main menu: a sheet; pause menu: a tab): a card for every knife of shared/knives.js and, above them, the chosen one
// in the hand, played by the game's own view model. Its renderer is made when the panel is first seen and kept (a browser allows only
// a few WebGL contexts); it draws only while the panel is on the screen.
import * as THREE from 'three';
import { ViewModel } from './viewmodel.js';
import { toneMapping } from './world.js';
import { gunInstance } from './models.js';
import { gunView } from './guns/index.js';
import { KNIVES, knifeModel } from '../shared/knives.js';

const REST = { moveSpeed: 0, mouseDX: 0, mouseDY: 0, reload: -1, empty: false, dry: false, shells: 0, planting: false, crouch: false, aspect: 16 / 9, onGround: true, primed: false, hammer: false };
const ACTS = { draw: 'Draw', inspect: 'Inspect', slash: 'Slash', stab: 'Stab' };
const CARD = [176, 84];   // pixels of a card's picture

// el: the empty element to fill; get() -> the chosen knife, pick(k): another one was clicked, team() -> 'T' | 'CT', sound(name, id)
export function createKnifePanel(el, { get, pick, team, sound }) {
  const make = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.append(e); return e; };
  const stage = make('div', 'knStage', el), canvas = make('canvas', '', stage), name = make('b', 'knName', stage), acts = make('div', 'knActs', stage), grid = make('div', 'knGrid', el), cards = {};
  canvas.setAttribute('role', 'img');
  for (const [a, text] of Object.entries(ACTS)) { const b = make('button', 'secondary small', acts, text); b.type = 'button'; b.onclick = () => play(a); }
  grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Knives');
  for (const k in KNIVES) {
    const b = cards[k] = make('button', 'knCard', grid), c = make('canvas', '', b); b.type = 'button'; [c.width, c.height] = CARD;
    make('span', '', b, KNIVES[k].name); b.onclick = () => { if (get() === k) { play('draw'); return; } pick(k); sync(); };
  }
  let r = null, vm = null, shown = null, on = false, last = 0, todo = null, idle = 0, queue = [];

  function sync() {
    const k = get(); name.textContent = KNIVES[k].name; canvas.setAttribute('aria-label', KNIVES[k].name + ' in the hand');
    for (const c in cards) cards[c].setAttribute('aria-pressed', String(c === k));
  }
  // 'draw' starts over from an empty hand; the others wait until the draw is over
  function play(a) { todo = a; if (a === 'draw' && vm) vm.id = null; }
  function step(dt) {
    const id = knifeModel(get()), t = team();
    if (shown !== id || !vm.id) { shown = id; idle = 0; vm.id = null; vm.fullDraw = true; if (todo !== 'draw') todo = 'inspect'; else todo = null; }
    vm.setWeapon(id, t);
    vm.update(dt, REST);
    const free = vm.dk >= 1 && vm.drawT >= 1 && !vm.melee && vm.inspT < 0;
    idle = free ? idle + dt : 0;
    if (!todo || todo === 'draw' || vm.dk < 1 || vm.drawT < 1 || vm.melee || todo === 'inspect' && idle < 0.25) return;
    if (todo === 'inspect') vm.inspect(); else vm.knife(todo === 'stab', false);
    todo = null;
  }
  function start() {
    r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    toneMapping(r);
    vm = new ViewModel(r); vm.onSound = (n, id) => sound(n, id);
    queue = Object.keys(KNIVES);
  }
  function size() {
    const w = stage.clientWidth, h = Math.round(w * 9 / 16), pr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || canvas.width === Math.round(w * pr) && size.w === w) return;
    size.w = w; r.setPixelRatio(pr); r.setSize(w, h, false);
  }
  // a card's picture: the model from its side, point to the left, drawn by the same renderer
  function picture(k) {
    const id = knifeModel(k), g = gunInstance(id, true), body = new THREE.Group(), sc = new THREE.Scene(); sc.environment = vm.scene.environment;
    sc.add(new THREE.HemisphereLight('#fff6e6', '#8a7458', 1)); const d = new THREE.DirectionalLight('#fff3dc', 2.4); d.position.set(3, 2, 1); sc.add(d);
    g.rotation.x = gunView(id)?.moves ? -Math.PI / 2 : 1.15; body.add(g); sc.add(body); body.rotation.y = 0.12;
    const box = new THREE.Box3().setFromObject(body, true), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), a = CARD[0] / CARD[1];
    const hh = Math.max(s.y, s.z / a) * 0.54, cam = new THREE.OrthographicCamera(-hh * a, hh * a, hh, -hh, 0.01, 4); cam.position.set(c.x - 1, c.y, c.z); cam.lookAt(c);
    d.position.x = -3;
    const old = new THREE.Vector2(), pr = r.getPixelRatio(); r.getSize(old);
    r.setPixelRatio(1); r.setSize(...CARD, false); r.setClearColor(0, 0); r.render(sc, cam);
    const x = cards[k].firstChild.getContext('2d'); x.clearRect(0, 0, ...CARD); x.drawImage(canvas, 0, 0);
    r.setPixelRatio(pr); r.setSize(old.x, old.y, false);
  }
  function frame(now) {
    if (!on) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); if (dt < 0.012) return;   // (60 a second are enough)
    last = now;
    if (queue.length) { const k = queue.shift(); try { picture(k); } catch (e) { console.warn('knife picture', k, e); } }
    size(); step(dt);
    r.render(vm.scene, vm.camera);
  }
  // on the screen or not (another tab, the sheet closed, a match started): the browser tells
  new IntersectionObserver((list) => {
    const v = list[list.length - 1].isIntersecting; if (v === on) return;
    on = v; if (!on) return;
    try { if (!r) start(); } catch (e) { console.warn('knife preview', e); stage.hidden = true; on = false; return; }
    sync(); shown = null; last = performance.now(); requestAnimationFrame(frame);
  }).observe(stage);
  sync();
  return { sync };
}
