// Map inspector: noclip free camera with live grid coordinates, the layout region under the
// crosshair (names match the carve/ramp/crate/wall calls in shared/map.js), a 1 m cell grid with
// coordinate labels, region labels and a top-down view. Toggle with F2 (offline games) or start
// it from the main menu. P copies what you are looking at so it can be pasted as feedback.
import { PHYS } from '../shared/physics.js';
import * as THREE from 'three';
import { SIZE, H, M, MAT, REGIONS, regionsAt, raycast, calloutAt, heightAt, isSolid } from '../shared/map.js';
import { nearestNode } from '../shared/map-nav.js';
import { LEGACY_GROW } from '../shared/map-mesh.js';

const MAT_NAME = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [v, k.toLowerCase()]));
const $ = (id) => document.getElementById(id);

function textSprite(text, { size = 26, color = '#fff', bg = 'rgba(0,0,0,0.55)', scale = 0.012 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `bold ${size}px Consolas, monospace`;
  const w = Math.ceil(g.measureText(text).width) + 12, h = size + 10;
  c.width = w; c.height = h;
  g.font = `bold ${size}px Consolas, monospace`;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 6, h / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(w * scale, h * scale, 1); s.renderOrder = 20;
  return s;
}

export class Inspector {
  constructor(game) {
    this.g = game;
    this.on = false; this.top = false;
    this.pos = new THREE.Vector3();
    this.speed = 10 * LEGACY_GROW; this.zoom = 1; this.center = new THREE.Vector2(SIZE / 2, SIZE / 2);
    this.topCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
    this.group = null; this.nextInfo = 0; this.info = null; this.toastUntil = 0;
    this.v = new THREE.Vector3();
  }

  toggle() { this.on ? this.disable() : this.enable(); }
  // abovePlayer: started from the main menu, where the game camera has not been placed yet
  enable(abovePlayer = false) {
    if (!this.group) this.build();
    this.on = true;
    const me = this.g.me;
    if (abovePlayer && me) this.pos.set(me.x, me.y + 4, me.z);
    else this.pos.copy(this.g.camera.position);
    this.group.visible = true;
    $('inspector').classList.remove('hidden');
    $('hud').classList.add('inspecting');
    this.g.fireHeld = false; this.g.altHeld = false; this.g.scopeLevel = 0;
  }
  disable() {
    this.on = false; this.top = false; if (this.group) this.roofs();
    this.setFog(true);
    if (this.group) this.group.visible = false;
    $('inspector').classList.add('hidden');
    $('hud').classList.remove('inspecting');
  }

  // grid lines on every floor cell, coordinate labels every 8 m, region names, aim highlights
  build() {
    const G = this.group = new THREE.Group();
    const pos = [], col = [];
    const minor = new THREE.Color('#ffffff'), major = new THREE.Color('#ffd34d');
    const top = (x, z) => heightAt(Math.min(SIZE - 1e-3, Math.max(0, x)), Math.min(SIZE - 1e-3, Math.max(0, z))) + 0.03;
    const seg = (x0, z0, x1, z1, c) => {
      pos.push(x0, top(x0 + (x1 - x0) * 0.01, z0 + (z1 - z0) * 0.01), z0, x1, top(x1 - (x1 - x0) * 0.01, z1 - (z1 - z0) * 0.01), z1);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    };
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      const i = z * SIZE + x;
      if (isSolid(M[i])) continue;
      seg(x, z + 0.02, x + 1, z + 0.02, z % 4 === 0 ? major : minor);
      seg(x + 0.02, z, x + 0.02, z + 1, x % 4 === 0 ? major : minor);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45 }));
    G.add(this.grid);
    this.coordLabels = new THREE.Group();
    for (let z = 0; z < SIZE; z += 4) for (let x = 0; x < SIZE; x += 4) {
      if (isSolid(M[z * SIZE + x]) || (x % 8 && z % 8)) continue;
      const s = textSprite(`${x},${z}`, { size: 22, color: '#ffd34d', scale: 0.011 * LEGACY_GROW });
      s.position.set(x + 0.15, H[z * SIZE + x] + 0.35, z + 0.15);
      this.coordLabels.add(s);
    }
    G.add(this.coordLabels);
    this.regionLabels = new THREE.Group();
    const seen = new Set();
    for (const r of REGIONS) {
      if (r.kind !== 'floor' && r.kind !== 'ramp') continue;
      const key = r.name;
      if (seen.has(key)) continue;
      seen.add(key);
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      const s = textSprite(r.name, { size: 30, color: '#9fe8ff', bg: 'rgba(0,30,50,0.65)', scale: 0.016 * LEGACY_GROW });
      s.position.set(cx, heightAt(cx, cz) + PHYS.eyeStand, cz);
      this.regionLabels.add(s);
    }
    G.add(this.regionLabels);
    // aimed region (yellow box) and aimed cell (cyan square)
    this.regionBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffe14d', depthTest: false, transparent: true }));
    this.regionBox.renderOrder = 15;
    this.cellBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.05, 1)), new THREE.LineBasicMaterial({ color: '#3ff4ff', depthTest: false, transparent: true }));
    this.cellBox.renderOrder = 16;
    G.add(this.regionBox, this.cellBox);
    this.g.scene.add(G);
  }

  key(code) {
    switch (code) {
      case 'KeyG': this.grid.visible = !this.grid.visible; this.coordLabels.visible = this.grid.visible; return true;
      case 'KeyL': this.regionLabels.visible = !this.regionLabels.visible; return true;
      case 'KeyR': { const r = this.g.world.roof; if (r) { r.visible = !r.visible; this.roofs(); this.g.bakeShadows(); } return true; }
      case 'KeyT':
        this.top = !this.top; this.roofs();
        if (this.top) this.center.set(this.pos.x, this.pos.z);
        return true;
      case 'KeyP': this.copy(); return true;
      case 'Equal': case 'NumpadAdd': this.speed = Math.min(60, this.speed * 1.5); return true;
      case 'Minus': case 'NumpadSubtract': this.speed = Math.max(1, this.speed / 1.5); return true;
      case 'KeyF':
        // drop the player at the camera position (offline only) to test walking there
        if (this.g.conn.place && this.info && this.info.cell) {
          const [x, z] = this.info.cell;
          const node = nearestNode(x + 0.5, z + 0.5, 0.8, this.info.h);
          if (node) {
            this.g.conn.place({ x: node.x, y: node.y, z: node.z });
            this.toast(`Player moved to ${node.x},${node.z}`);
          }
        }
        return true;
    }
    return false;
  }
  wheel(dy) {
    if (this.top) this.zoom = Math.min(1.6, Math.max(0.15, this.zoom * (dy > 0 ? 1.15 : 1 / 1.15)));
    else this.speed = Math.min(60, Math.max(1, this.speed * (dy > 0 ? 1 / 1.2 : 1.2)));
  }

  update(dt) {
    const g = this.g, k = g.keys, cam = g.camera;
    const fast = k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1;
    const sp = this.speed * fast * dt;
    const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const u = (k.has('Space') ? 1 : 0) - (k.has('ControlLeft') || k.has('KeyC') ? 1 : 0);
    this.setFog(!this.top);
    if (this.top) {
      // pan in map axes (screen up = north = -z)
      const half = SIZE / 2 * this.zoom;
      this.center.x += r * sp * 1.5 * this.zoom * 2; this.center.y -= f * sp * 1.5 * this.zoom * 2;
      const a = innerWidth / innerHeight, tc = this.topCam;
      tc.left = -half * a; tc.right = half * a; tc.top = half; tc.bottom = -half;
      tc.position.set(this.center.x, 200, this.center.y); tc.up.set(0, 0, -1); tc.lookAt(this.center.x, 0, this.center.y);
      tc.updateProjectionMatrix(); tc.updateMatrixWorld();
    } else {
      const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw), cp = Math.cos(g.pitch), spi = Math.sin(g.pitch);
      this.pos.x += (-sy * cp * f + cy * r) * sp;
      this.pos.y += (spi * f + u) * sp;
      this.pos.z += (-cy * cp * f - sy * r) * sp;
      cam.position.copy(this.pos);
      cam.rotation.set(g.pitch, g.yaw, 0);
      if (cam.fov !== 73.74) { cam.fov = 73.74; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    }
    if (g.time >= this.nextInfo) { this.nextInfo = g.time + 0.08; this.aim(); }
  }

  // the roofs over the buildings and tunnels: not in the top-down view, and off together with the ceilings
  roofs() { const w = this.g.world; if (w.top) w.top.visible = !this.top && w.roof.visible; }

  // fog would wash out the top-down view (the camera is 200 m up)
  setFog(on) {
    const sc = this.g.scene;
    if (!on && sc.fog) { this.savedFog = sc.fog; sc.fog = null; }
    else if (on && !sc.fog && this.savedFog) sc.fog = this.savedFog;
  }

  // what is under the crosshair: a cell, its height/material, the layout regions covering it
  aim() {
    let cx, cz, hit = null;
    if (this.top) { cx = Math.floor(this.center.x); cz = Math.floor(this.center.y); }
    else {
      const cam = this.g.camera, d = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion);
      hit = raycast(cam.position.x, cam.position.y, cam.position.z, d.x, d.y, d.z, 250);
      if (hit) { cx = Math.floor(hit.x - hit.nx * 0.01); cz = Math.floor(hit.z - hit.nz * 0.01); }
    }
    const inside = cx >= 0 && cz >= 0 && cx < SIZE && cz < SIZE;
    const info = this.info = { cell: inside ? [cx, cz] : null };
    if (inside) {
      const i = cz * SIZE + cx;
      info.h = hit?.y ?? H[i]; info.mat = hit ? `material_${hit.material}` : MAT_NAME[M[i]];
      info.regions = regionsAt(cx, cz);
      info.callout = isSolid(M[i]) ? '' : calloutAt(cx + 0.5, cz + 0.5, info.h);
      this.cellBox.visible = true; this.cellBox.position.set(cx + 0.5, info.h + 0.03, cz + 0.5);
      const r = info.regions.find(q => q.kind === 'floor' || q.kind === 'ramp') || info.regions[0];
      if (r) {
        const hy = typeof r.h === 'number' ? r.h : heightAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
        this.regionBox.visible = true;
        this.regionBox.scale.set(r.x1 - r.x0, 3, r.z1 - r.z0);
        this.regionBox.position.set((r.x0 + r.x1) / 2, hy + 1.5, (r.z0 + r.z1) / 2);
      } else this.regionBox.visible = false;
    } else { this.cellBox.visible = false; this.regionBox.visible = false; }
    this.render();
  }

  describe() {
    const i = this.info, p = this.pos;
    const lines = [];
    if (i.cell) {
      lines.push(`cell ${i.cell[0]},${i.cell[1]}  h=${+i.h.toFixed(2)}  ${i.mat}${i.callout ? '  · ' + i.callout : ''}`);
      for (const r of i.regions.slice(0, 4)) lines.push(`${r.kind} "${r.name}" x ${r.x0}-${r.x1}, z ${r.z0}-${r.z1}`);
    } else lines.push('(sky / outside the map)');
    lines.push(this.top ? `top view centre ${this.center.x.toFixed(1)},${this.center.y.toFixed(1)}` : `camera ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
    return lines;
  }
  render() {
    const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const lines = this.describe();
    $('inspInfo').innerHTML = lines.map((l, k) => `<div class="${k === 0 ? 'main' : ''}">${esc(l)}</div>`).join('');
    $('inspSpeed').textContent = `speed ${this.speed.toFixed(0)} m/s${this.top ? ' · zoom ' + (1 / this.zoom).toFixed(1) + 'x' : ''}`;
    if (this.g.time > this.toastUntil) $('inspToast').textContent = '';
  }
  copy() {
    const text = this.describe().join('\n');
    try { navigator.clipboard.writeText(text).then(() => this.toast('Copied to clipboard'), () => this.toast('Clipboard blocked: select the text above')); } catch { this.toast('Clipboard unavailable'); }
  }
  toast(t) { $('inspToast').textContent = t; this.toastUntil = this.g.time + 2; }
}
