// The crosshair editor (main menu sheet and pause menu): a large preview on pictures of the map, where the crosshair opens up as it does in a
// match (running, holding the mouse button to fire an AK-47), pictured presets, the player's own saved crosshairs, and crosshair codes.
import { drawCrosshair, XH_DEFAULT } from './hud.js';
import { hipVFov } from './game.js';
import { cleanXh, encodeXh, decodeXh } from './xhcode.js';
import { WEAPONS, computeSpread } from '../shared/weapons.js';

const COLORS = { Green: '#4cff4c', White: '#ffffff', Cyan: '#00ffff', Pink: '#ff3bd4', Yellow: '#ffff40', Red: '#ff4040', Orange: '#ffa020' };
const base = { dot: false, outline: true, outlineW: 1, tstyle: false };
const PRESETS = {   // (the shape only: colour, opacity and recoil stay the player's)
  'Classic': { ...base, style: 'classic', dot: true, dotSize: 2, size: 6, thick: 2, gap: 3 },
  'Small static': { ...base, style: 'static', size: 4, thick: 2, gap: 2 },
  'Tight': { ...base, style: 'static', size: 5, thick: 1, gap: 1 },
  'Long thin': { ...base, style: 'static', size: 12, thick: 1, gap: 4 },
  'T-style': { ...base, style: 'static', size: 7, thick: 2, gap: 3, tstyle: true },
  'Dot': { ...base, style: 'dot', dot: true, dotSize: 4 },
  'Circle + dot': { ...base, style: 'circle', dot: true, dotSize: 2, size: 0, thick: 2, gap: 9 },
  'Dynamic circle': { ...base, style: 'dcircle', dot: true, dotSize: 2, size: 0, thick: 2, gap: 6 },
};
const SCENES = { Sand: 'sand', Tunnel: 'tunnel', Rock: 'rock' };
const MAX_SAVED = 12, AK = WEAPONS.ak47, TW = 84, TH = 52;   // (CSS pixels of a small picture)

// get / set(xh): the crosshair in use; saved / setSaved(list): the player's own
export function createXhPanel(el, { get, set, saved, setSaved }) {
  const make = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; parent.append(e); return e; };
  const button = (parent, text, fn, cls = 'secondary small') => { const b = make('button', cls, parent, text); b.onclick = fn; return b; };
  const seg = (parent, label, items, pick) => {   // one of several: { text: value }
    const g = make('div', 'xhSeg', parent), bs = {}; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
    for (const [t, v] of Object.entries(items)) bs[v] = button(g, t, () => pick(v), '');
    return (v) => { for (const k in bs) bs[k].setAttribute('aria-pressed', String(k === String(v))); };
  };
  const left = make('div', 'xhLeft', el), right = make('div', 'xhRight', el);

  // ---- changes, each of which can be undone (a drag of a slider is one change)
  const past = []; let gesture = null;
  function keep(key) { if (key && key === gesture) return; gesture = key; past.push([{ ...get() }, [...saved()]]); if (past.length > 60) past.shift(); }
  const edit = (patch, key = null) => { keep(key); set({ ...get(), ...patch }); sync(); };

  // ---- preview
  const stage = make('div', 'xhStage', left), view = make('canvas', '', stage), tools = make('div', 'xhTools', left);
  view.tabIndex = 0; view.setAttribute('role', 'button'); view.setAttribute('aria-label', 'Crosshair preview: hold to fire');
  make('span', 'xhHint', stage, 'Hold the mouse button to fire');
  let scene = 'sand', zoom = 1, running = false, firing = false, speed = 0, shot = 0, kick = 0, nextShot = 0, last = 0, raf = 0;
  const pics = {}, real = document.createElement('canvas');
  const picture = (n) => { if (!pics[n]) { const i = pics[n] = new Image(); i.onload = () => wake(); i.src = `assets/crosshair/${n}.webp`; } return pics[n]; };
  const setScene = seg(tools, 'Background', SCENES, (v) => { scene = v; setScene(v); wake(); });
  const setMove = seg(tools, 'Movement', { Standing: 'stand', Running: 'run' }, (v) => { running = v === 'run'; setMove(v); wake(); });
  const setZoom = seg(tools, 'Magnification', { 'Real size': 1, '2×': 2, '4×': 4 }, (v) => { zoom = +v; setZoom(v); wake(); });
  setScene(scene); setMove('stand'); setZoom(1);
  const hold = (on) => { firing = on; if (on) wake(); };
  view.onpointerdown = (e) => { if (e.button) return; view.setPointerCapture(e.pointerId); hold(true); };
  view.onpointerup = view.onpointercancel = view.onlostpointercapture = view.onblur = () => hold(false);
  view.onkeydown = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); hold(true); } };
  view.onkeyup = () => hold(false);
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0; if (!view.offsetParent) { firing = false; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // the spread of an AK-47 as game.js shows it
    const goal = running ? AK.speed : 0, d = goal - speed; speed += Math.sign(d) * Math.min(Math.abs(d), AK.speed * dt / 0.2);
    shot *= Math.exp(-dt / AK.inacc.recover); kick *= Math.exp(-dt / 0.16);
    if (firing && now >= nextShot) { nextShot = now + AK.rof * 1000; shot = Math.min(shot + AK.inacc.fire, AK.inacc.fireMax); kick += 9; }
    if (shot < 1e-4) shot = 0; if (kick < 0.3) kick = 0;
    draw();
    if (firing || shot || kick || speed !== goal) raf = requestAnimationFrame(frame);
  }
  function draw() {
    const xh = get(), dpr = window.devicePixelRatio || 1, w = Math.round(stage.clientWidth * dpr), h = Math.round(stage.clientHeight * dpr); if (!w || !h) return;
    if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    const g = view.getContext('2d'), p = picture(scene);
    g.fillStyle = '#6b6455'; g.fillRect(0, 0, w, h);
    if (p.complete && p.naturalWidth) { const k = Math.max(dpr, w / p.naturalWidth, h / p.naturalHeight) * zoom; g.drawImage(p, w / 2 - p.naturalWidth * k / 2, h / 2 - p.naturalHeight * k / 2, p.naturalWidth * k, p.naturalHeight * k); }
    const at = (speed, shotInacc) => Math.tan(computeSpread(AK, { crouch: false, scoped: false, speed, onGround: true, shotInacc }));
    const spread = Math.min(110, (at(speed, shot) - at(0, 0)) * (innerHeight / 2) / Math.tan(hipVFov() * Math.PI / 360) * 0.9);
    // drawn at its real size, then magnified pixel by pixel: what is seen is what the match shows
    const S = Math.round(160 * dpr) * 2; if (real.width !== S) real.width = real.height = S;
    const r = real.getContext('2d'); r.clearRect(0, 0, S, S); drawCrosshair(r, S / 2, S / 2, xh, spread, dpr);
    g.imageSmoothingEnabled = false;
    g.drawImage(real, Math.round(w / 2) - S / 2 * zoom, Math.round(h / 2) - S / 2 * zoom - Math.round(xh.recoil ? kick * dpr : 0) * zoom, S * zoom, S * zoom);
    g.imageSmoothingEnabled = true;
  }
  new ResizeObserver(wake).observe(stage);

  // ---- presets and saved crosshairs
  function thumb(c, xh) {
    const dpr = window.devicePixelRatio || 1; c.width = Math.round(TW * dpr / 2) * 2; c.height = Math.round(TH * dpr / 2) * 2;
    drawCrosshair(c.getContext('2d'), c.width / 2, c.height / 2, xh, 0, dpr);
  }
  const tile = (parent, name, fn) => { const b = button(parent, '', fn, 'xhTile'); b.pic = make('canvas', '', b); if (name) make('span', '', b, name); return b; };
  const same = (a, b) => Object.keys(b).every(k => a[k] === b[k]);
  make('h4', 'xhHead', left, 'Presets'); const grid = make('div', 'xhTiles', left), tiles = {};
  for (const [n, p] of Object.entries(PRESETS)) tiles[n] = tile(grid, n, () => edit(p));
  make('h4', 'xhHead', left, 'My crosshairs'); const mine = make('div', 'xhTiles', left);
  function drawMine() {
    const list = saved(), xh = get(); mine.replaceChildren();
    list.forEach((s, i) => {
      const box = make('div', 'xhMine', mine), b = tile(box, '', () => edit(s)); thumb(b.pic, s);
      b.setAttribute('aria-label', `Use saved crosshair ${i + 1}`); b.setAttribute('aria-pressed', String(same(xh, s)));
      const x = button(box, '✕', () => { keep(); setSaved(saved().filter((_, j) => j !== i)); sync(); }, 'xhDel'); x.title = 'Delete'; x.setAttribute('aria-label', `Delete saved crosshair ${i + 1}`);
    });
    if (list.length < MAX_SAVED && !list.some(s => same(xh, s))) button(mine, '+ Save current', () => { keep(); setSaved([...saved(), { ...get() }]); sync(); }, 'xhTile xhAdd');
  }

  // ---- controls
  const rows = {}, row = (name, label, parent = right) => { const r = rows[name] = make('div', 'xhRow', parent); r.lab = make('label', '', r, label); return r; };
  const named = (r, c, id) => { c.id = id; r.lab.htmlFor = id; return c; };
  const sliders = [], checks = [];
  function slider(name, label, min, max, step, read, write, show = (v) => v) {
    const r = row(name, label), i = named(r, make('input', '', r), 'xh-' + name), v = make('span', 'val', r);
    i.type = 'range'; i.min = min; i.max = max; i.step = step;
    i.oninput = () => edit(write(+i.value), name); i.onchange = () => { gesture = null; };
    sliders.push(() => { const n = read(get()); i.value = n; v.textContent = show(n); });
  }
  function check(name, label, text, read = (xh) => xh[name], write = (on) => ({ [name]: on })) {
    const r = row(name, label), w = make('label', 'xhCheck', r), i = named(r, make('input', '', w), 'xh-' + name); i.type = 'checkbox'; make('span', '', w, text);
    i.onchange = () => edit(write(i.checked)); checks.push(() => { i.checked = !!read(get()); });
  }
  const shape = (s) => s === 'dot' ? 'dot' : s === 'circle' || s === 'dcircle' ? 'circle' : 'cross', dyn = (s) => s === 'classic' || s === 'dcircle';
  const styleOf = (sh, on) => sh === 'dot' ? 'dot' : sh === 'circle' ? (on ? 'dcircle' : 'circle') : on ? 'classic' : 'static';
  make('h4', 'xhHead', right, 'Shape');
  let wasDyn = dyn(get().style);   // (kept while the shape is a dot)
  const setShape = seg(row('shape', 'Type'), 'Type', { Cross: 'cross', Circle: 'circle', Dot: 'dot' }, (v) => { if (v !== shape(get().style)) edit({ style: styleOf(v, wasDyn) }); });
  slider('size', 'Length', 0, 20, 1, (xh) => xh.size, (size) => ({ size }));
  slider('radius', 'Radius', 0, 30, 1, (xh) => Math.max(0, xh.gap + xh.size), (v) => ({ gap: Math.min(16, v), size: Math.max(0, v - 16) }));
  slider('thick', 'Thickness', 1, 6, 1, (xh) => xh.thick, (thick) => ({ thick }));
  slider('gap', 'Gap', -2, 16, 1, (xh) => xh.gap, (gap) => ({ gap }));
  check('tstyle', 'T-style', 'no line at the top');
  check('dot', 'Center dot', 'show');
  slider('dotSize', 'Dot size', 1, 8, 1, (xh) => xh.dotSize, (dotSize) => ({ dotSize }));
  const off = make('div', 'xhNote', right); off.append('The dot sits half a pixel off the middle of the lines. ');
  button(off, 'Fix', () => { const xh = get(); edit({ dotSize: xh.dotSize < 8 ? xh.dotSize + 1 : 7 }); });
  make('h4', 'xhHead', right, 'Look');
  const sw = make('div', 'xhSwatches', row('color', 'Color')), dots = {};
  for (const [n, c] of Object.entries(COLORS)) { const b = dots[c] = button(sw, '', () => edit({ color: c }), ''); b.style.background = c; b.title = n; b.setAttribute('aria-label', n); }
  const own = make('input', '', sw); own.type = 'color'; own.title = 'Any color'; own.setAttribute('aria-label', 'Any color'); own.oninput = () => edit({ color: own.value }, 'color'); own.onchange = () => { gesture = null; };
  slider('alpha', 'Opacity', 0.2, 1, 0.05, (xh) => xh.alpha, (alpha) => ({ alpha }), (v) => Math.round(v * 100) + '%');
  slider('outlineW', 'Outline', 0, 3, 1, (xh) => xh.outline ? xh.outlineW : 0, (v) => v ? { outline: true, outlineW: v } : { outline: false }, (v) => v || 'off');
  make('h4', 'xhHead', right, 'Movement');
  check('dynamic', 'Dynamic', 'opens when you move or fire', (xh) => dyn(xh.style), (on) => ({ style: styleOf(shape(get().style), on) }));
  check('recoil', 'Follow recoil', 'moves to where the bullets go');

  // ---- codes
  make('h4', 'xhHead', right, 'Crosshair code');
  const codes = make('div', 'xhCode', right), box = make('input', '', codes), say = make('div', 'xhSay', right);
  box.type = 'text'; box.spellcheck = false; box.autocomplete = 'off'; box.maxLength = 80; box.placeholder = 'Paste a DUST or CS2 code'; box.setAttribute('aria-label', 'Crosshair code'); say.setAttribute('role', 'status');
  const tell = (t, bad) => { say.textContent = t; say.classList.toggle('bad', !!bad); };
  function use() {
    if (!box.value.trim()) { box.focus(); return; }
    const r = decodeXh(box.value, get(), screen.height);
    if (!r) { tell('This is not a valid crosshair code.', true); return; }
    edit(r.xh); tell(r.near ? 'Loaded. This game does not have that CS2 shape: the nearest one is used.' : r.cs ? 'Loaded from Counter-Strike, sized for your screen.' : 'Crosshair loaded.');
  }
  button(codes, 'Use', use);
  box.oninput = () => tell('');
  box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); use(); } };
  button(codes, 'Copy mine', async () => {
    box.value = encodeXh(get());
    try { await navigator.clipboard.writeText(box.value); tell('Copied.'); } catch { box.select(); tell('Press Ctrl+C to copy the code.'); }   // (no clipboard on a plain http LAN address)
  });
  const foot = make('div', 'xhFoot', right);
  const undo = button(foot, 'Undo', () => { const p = past.pop(); if (!p) return; gesture = null; set(p[0]); setSaved(p[1]); sync(); });
  button(foot, 'Reset to default', () => edit({ ...XH_DEFAULT, color: get().color }));

  function sync() {
    const xh = get(), sh = shape(xh.style), cross = sh === 'cross', dot = xh.dot || sh === 'dot', dpr = window.devicePixelRatio || 1;
    if (sh !== 'dot') wasDyn = dyn(xh.style);
    setShape(sh); for (const f of sliders) f(); for (const f of checks) f();
    for (const [n, on] of Object.entries({ dynamic: sh !== 'dot', size: cross, radius: sh === 'circle', thick: sh !== 'dot', gap: cross, tstyle: cross, dot: sh !== 'dot', dotSize: dot })) rows[n].hidden = !on;
    const px = (v) => Math.max(1, Math.round(v * dpr)) & 1; off.hidden = !(cross && dot && px(xh.thick) !== px(xh.dotSize));
    for (const c in dots) dots[c].setAttribute('aria-pressed', String(c === xh.color.toLowerCase()));
    own.value = xh.color; own.classList.toggle('on', !(xh.color.toLowerCase() in dots));
    for (const n in tiles) { const p = PRESETS[n]; thumb(tiles[n].pic, { ...xh, ...p, alpha: 1 }); tiles[n].setAttribute('aria-pressed', String(same(xh, p))); }
    drawMine(); undo.disabled = !past.length; wake();
  }
  sync();
  return { sync };
}
