// Practice range, the player's side: the menu (N) that places bots and dummies where the crosshair points, and the damage board beside
// every dummy. The rules are in shared/lab.js
import * as THREE from 'three';
import { WEAPONS, BUY_MENU } from '../shared/weapons.js';
import { BODY } from '../shared/body.js';

const PART = { head: 'HEAD', chest: 'CHEST', stomach: 'STOMACH', legs: 'LEGS', arms: 'ARMS' };
const $ = (id) => document.getElementById(id);

export class Lab {
  constructor(game) { this.game = game; this.boards = new Map(); this.key = ''; }
  send(m) { this.game.conn.send({ t: 'cmd', c: 'lab', ...m }); }
  // the menu's buttons
  bind() {
    const gun = $('labGun');
    if (!gun.options.length) for (const c of BUY_MENU) {
      const list = c.items.filter(id => WEAPONS[id]?.mag); if (!list.length) continue;
      const g = document.createElement('optgroup'); g.label = c.cat; gun.append(g);
      for (const id of list) g.append(new Option(WEAPONS[id].name, id));
    }
    for (const b of document.querySelectorAll('#labMenu [data-lab]')) b.onclick = () => this.press(b.dataset.lab);
    gun.onchange = () => { this.send({ op: 'cfg', w: gun.value }); gun.blur(); };
    $('labClose').onclick = () => this.game.resume();
  }
  press(what) {
    const C = this.game.snap?.lab; if (!C) return;
    if (what === 'dummy' || what === 'bot') this.send({ op: 'add', kind: what });
    else if (what === 'move') this.send({ op: 'cfg', move: C.move === 'move' ? 'still' : 'move' });
    else if (what === 'shoot') this.send({ op: 'cfg', shoot: !C.shoot });
    else if (what === 'armor') this.send({ op: 'cfg', armor: !C.armor });
    else this.send({ op: what });
  }
  // keys 1 - 8 press the buttons in their order
  keyDown(e) {
    const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code), b = m && document.querySelectorAll('#labMenu [data-lab]')[m[1] - 1];
    if (b) { e.preventDefault(); if (!e.repeat) this.press(b.dataset.lab); }
  }
  // once a frame
  update(cam) {
    const s = this.game.snap, C = s?.lab, seen = new Set();
    if (C) {
      const n = s.players.filter(p => p.lab).length, key = JSON.stringify([C, n]);
      if (key !== this.key) {
        this.key = key;
        const set = (k, on, text) => { const b = document.querySelector(`#labMenu [data-lab="${k}"]`); b.setAttribute('aria-pressed', String(on)); b.querySelector('span').textContent = text; };
        set('move', C.move === 'move', C.move === 'move' ? 'Moving' : 'Standing still'); set('shoot', C.shoot, C.shoot ? 'Shooting: on' : 'Shooting: off'); set('armor', C.armor, C.armor ? 'Armour: on' : 'Armour: off');
        $('labGun').value = C.w; $('labCount').textContent = n + ' / 10';
      }
      for (const p of s.players) if (p.lab?.k === 'dummy') { seen.add(p.id); this.board(p, cam, s.time); }
    }
    for (const [id, b] of this.boards) if (!seen.has(id)) { this.drop(b); this.boards.delete(id); }
  }
  board(p, cam, now) {
    let b = this.boards.get(p.id);
    if (!b) {
      const c = document.createElement('canvas'); c.width = 384; c.height = 232;
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
      b = { c, map, key: '', s: new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })) };
      b.s.renderOrder = 900; this.game.scene.add(b.s); this.boards.set(p.id, b);
    }
    // beside the dummy on the right as the player sees it, no smaller on the screen than can be read
    const dx = p.x - cam.position.x, dz = p.z - cam.position.z, d = Math.hypot(dx, dz) || 1, zoom = Math.tan(cam.fov * Math.PI / 360) / 0.74, w = Math.max(1.05, d * 0.3 * zoom);
    b.s.scale.set(w, w * 232 / 384, 1);
    const off = w / 2 + 0.5; b.s.position.set(p.x - dz / d * off, p.y + 1.25 * BODY, p.z + dx / d * off);
    const L = p.lab, H = L.h, fresh = H && now - H.at < 0.25, key = JSON.stringify([L, fresh, p.armor, p.name]);
    if (key === b.key) return;
    b.key = key;
    const g = b.c.getContext('2d'), text = (t, x, y, font, col, align = 'left') => { g.font = font; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, y); };
    g.clearRect(0, 0, 384, 232);
    g.fillStyle = 'rgba(12,14,18,0.82)'; g.fillRect(0, 0, 384, 232);
    g.fillStyle = H?.dn ? '#ff5a4a' : fresh ? '#ffffff' : '#f0c674'; g.fillRect(0, 0, 6, 232);
    text(p.name, 22, 32, 'bold 22px Arial', '#e9dcc0'); text(p.armor ? 'ARMOUR + HELMET' : 'NO ARMOUR', 366, 31, 'bold 15px Arial', '#9fb4c8', 'right');
    if (!H) text('Shoot me', 22, 100, '28px Arial', '#aaaaaa');
    else {
      text('-' + H.d, 22, 106, 'bold 66px Arial', H.p === 'head' ? '#ff6a5a' : '#ffffff');
      text(PART[H.p] || String(H.p).toUpperCase(), 366, 74, 'bold 26px Arial', H.p === 'head' ? '#ff6a5a' : '#f0c674', 'right'); text(H.m.toFixed(1) + ' m', 366, 104, '22px Arial', '#bbbbbb', 'right');
      text(`${H.s} in ${H.n} hit${H.n > 1 ? 's' : ''}`, 22, 146, 'bold 24px Arial', '#ffffff');
      text(H.dn ? `KILLED${H.n > 1 ? ' in ' + H.t.toFixed(2) + ' s' : ''}` : `${H.hp} HP left`, 366, 146, 'bold 20px Arial', H.dn ? '#ff5a4a' : '#7be07a', 'right');
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(22, 160, 344, 9); g.fillStyle = H.hp > 50 ? '#7be07a' : H.hp > 25 ? '#f0c35a' : '#ff5a4a'; g.fillRect(22, 160, 344 * H.hp / 100, 9);
    }
    text(`Total ${L.tot}  ·  ${L.hits} hit${L.hits === 1 ? '' : 's'}  ·  ${L.downs} kill${L.downs === 1 ? '' : 's'}`, 22, 208, '22px Arial', '#c9bfa6');
    b.map.needsUpdate = true;
  }
  drop(b) { this.game.scene.remove(b.s); b.map.dispose(); b.s.material.dispose(); }
  dispose() { for (const b of this.boards.values()) this.drop(b); this.boards.clear(); }
}
