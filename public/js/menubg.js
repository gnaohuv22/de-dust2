// Living background for the main menu: slow camera moves at eye level inside the map (rendered with
// its own small three.js renderer on its own canvas), drifting dust motes, and a procedural skyline fallback
// for the Low quality preset / no WebGL. Capped to ~30 fps, paused while the tab is hidden, fully disposed
// when a match starts (the game owns the main canvas and its own renderer).
import * as THREE from 'three';
import { buildWorld, makeRadarCanvas } from './world.js';
import { heightAt } from '../shared/map.js';
import { scaleMapPoint } from '../shared/map-mesh.js';
import { DUST2 } from '../shared/map-id.js';
import { HERE } from '../shared/map.js';

// (from: where the camera stands, at: what it looks at)
export const AREAS = DUST2 ? [
  { id: 'long', name: 'Long A', from: [72.8, 46.5], at: [73.5, 32], lore: 'The long lane. One angle, one AWP, one very bad decision.' },
  { id: 'mid', name: 'Mid', from: [43.6, 50], at: [43.5, 38], lore: 'Everything crosses Mid sooner or later. Smoke it, flash it, or lose it.' },
  { id: 'btun', name: 'B Tunnels', from: [20.2, 42.25], at: [27, 42.85], lore: 'Dark, narrow and loud. Footsteps carry further than you think.' },
  { id: 'a', name: 'A Site', from: [66.6, 20.75], at: [70.2, 14.9], lore: 'Default plant, goose watching, ramp rushing. A matter of timing.' },
  { id: 'b', name: 'B Site', from: [23.8, 24], at: [18.5, 17], lore: 'Boxes, windows and doors: five ways in, one way to hold.' },
  { id: 'ct', name: 'CT Tunnel', from: [52, 26.7], at: [45, 27.5], lore: 'Quiet before the rotation. Somebody always forgets the kit.' },
  { id: 'tsp', name: 'T Spawn', from: [42.25, 74.25], at: [32.8, 74.1], lore: 'Buy fast, decide faster. The round starts here.' },
].map(area => ({ ...area, from: scaleMapPoint(...area.from), at: scaleMapPoint(...area.at) })) : HERE.AREAS;

export const TODS = [
  { id: 'noon', label: 'High noon', sky: ['#5089d2', '#a2c4e8', '#e9e5da'], sunCol: '#ffe6be', sunI: 3.4, hemi: ['#e4d2b8', '#c08850'], hemiI: 1.1, fog: '#dcd3bf', exp: 1.0,
    ridge: ['#c8a574', '#a98456', '#7b5d3a'], glow: 'rgba(255,240,200,0.55)', tint: 'rgba(255,214,140,0.03)' },
  { id: 'golden', label: 'Golden hour', sky: ['#4a6fb0', '#e0b890', '#f6cb8c'], sunCol: '#ffb464', sunI: 3.0, hemi: ['#e8b888', '#b07040'], hemiI: 1.0, fog: '#d9b68c', exp: 1.0,
    ridge: ['#d8a066', '#a9693c', '#6b3f26'], glow: 'rgba(255,190,100,0.65)', tint: 'rgba(255,150,50,0.08)' },
  { id: 'dusk', label: 'Dusk', sky: ['#2c3e7a', '#b57a8a', '#f09a60'], sunCol: '#ff9055', sunI: 2.1, hemi: ['#b88a9c', '#7a4a3c'], hemiI: 0.85, fog: '#9a6f7c', exp: 0.95,
    ridge: ['#a46a58', '#6e4244', '#3e2430'], glow: 'rgba(255,120,70,0.6)', tint: 'rgba(120,40,90,0.10)' },
  { id: 'dawn', label: 'Cold dawn', sky: ['#6a8ccf', '#d0c8d8', '#f4d8c0'], sunCol: '#ffd6b8', sunI: 2.6, hemi: ['#d4cdd8', '#a8826a'], hemiI: 1.05, fog: '#c9c6cf', exp: 1.0,
    ridge: ['#c3a38a', '#9a7d6c', '#6a5256'], glow: 'rgba(255,220,190,0.5)', tint: 'rgba(120,150,255,0.06)' },
];

const pick = (a, key) => {
  let i = Math.floor(Math.random() * a.length);
  try {
    const last = +localStorage.getItem(key);
    if (a.length > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (a.length - 1))) % a.length;
    localStorage.setItem(key, String(i));
  } catch { /* storage unavailable */ }
  return a[i];
};

function disposeScene(scene) {
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) {
      for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
      m.dispose();
    }
  });
}

// quality: 'low' (no 3D), 'medium', 'high'. host: element that receives the canvases (placed first).
export function createMenuBackground(host, dustCanvas, quality) {
  const area = pick(AREAS, 'csd2mmArea');
  const tod = pick(TODS, 'csd2mmTod');
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { area, tod, mode: 'fallback', ready: false };
  let disposed = false, raf = 0, lastT = 0, clock = 0, running = false;
  let canvas = null, renderer = null, scene = null, camera = null;
  let loadTimer = 0, needSize = true, drawn = false, pendingInit = false;
  const a0 = Math.random() * Math.PI * 2;
  const scale = quality === 'high' ? 0.7 : 0.5;
  const [fromX, fromZ] = area.from, [focusX, focusZ] = area.at;
  const eyeY = heightAt(fromX, fromZ) + 1.73, focusY = heightAt(focusX, focusZ) + 1.35;
  const distance = Math.hypot(focusX - fromX, focusZ - fromZ);
  const sideX = (fromZ - focusZ) / distance, sideZ = (focusX - fromX) / distance;

  // ---------- dust motes (2D, half resolution)
  const dctx = dustCanvas.getContext('2d');
  const motes = [];
  for (let i = 0; i < 70; i++) motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, vx: 0.01 + Math.random() * 0.03, vy: -0.004 + Math.random() * 0.008, a: 0.15 + Math.random() * 0.4, p: Math.random() * 6.28 });
  function sizeDust() {
    dustCanvas.width = Math.max(2, Math.floor(innerWidth / 2)); dustCanvas.height = Math.max(2, Math.floor(innerHeight / 2));
  }
  function drawDust(dt) {
    const w = dustCanvas.width, h = dustCanvas.height;
    dctx.clearRect(0, 0, w, h);
    dctx.fillStyle = '#ffe9c0';
    for (const m of motes) {
      if (!reduced) {
        m.x += m.vx * dt; m.y += (m.vy + Math.sin(clock * 0.6 + m.p) * 0.004) * dt;
        if (m.x > 1.02) { m.x = -0.02; m.y = Math.random(); }
        if (m.y < -0.02) m.y = 1.02; else if (m.y > 1.02) m.y = -0.02;
      }
      dctx.globalAlpha = reduced ? m.a * 0.8 : m.a * (0.6 + 0.4 * Math.sin(clock * 1.3 + m.p));
      dctx.beginPath(); dctx.arc(m.x * w, m.y * h, m.r, 0, 6.2832); dctx.fill();
    }
    dctx.globalAlpha = 1;
  }

  // ---------- procedural skyline (Low quality / failure fallback), drawn once per size
  function drawSkyline() {
    const w = canvas.width, h = canvas.height, g = canvas.getContext('2d');
    const [top, mid, hor] = tod.sky;
    const sg = g.createLinearGradient(0, 0, 0, h * 0.78);
    sg.addColorStop(0, top); sg.addColorStop(0.55, mid); sg.addColorStop(1, hor);
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    const sx = w * (0.58 + 0.2 * (a0 / 6.3)), sy = h * 0.42;
    const rg = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.7);
    rg.addColorStop(0, tod.glow); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    let seed = Math.floor(a0 * 1000) + 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const layers = [[0.62, 0.05, 0], [0.7, 0.07, 1], [0.8, 0.09, 2]];
    for (const [base, amp, li] of layers) {
      g.fillStyle = tod.ridge[li];
      g.beginPath(); g.moveTo(0, h);
      let y = h * base;
      const step = Math.max(6, w / 90);
      for (let x = 0; x <= w + step; x += step) { y += (rnd() - 0.5) * h * amp * 0.5; y = Math.min(h * (base + amp), Math.max(h * (base - amp), y)); g.lineTo(x, y); }
      g.lineTo(w, h); g.closePath(); g.fill();
      // flat-roofed sandstone buildings with arch doorways
      let x = rnd() * w * 0.1;
      while (x < w) {
        const bw = w * (0.03 + rnd() * 0.06), bh = h * (0.04 + rnd() * 0.08 * (li + 1) / 3);
        const by = h * (base + amp * 0.6) - (li === 2 ? 0 : 0);
        g.fillRect(x, by - bh, bw, bh + h * 0.3);
        if (rnd() < 0.3) { g.beginPath(); g.arc(x + bw / 2, by - bh, bw * 0.32, Math.PI, 0); g.fill(); }
        if (rnd() < 0.2) g.fillRect(x + bw * 0.4, by - bh - h * 0.05, bw * 0.12, h * 0.05);
        g.save(); g.fillStyle = 'rgba(20,10,0,0.35)';
        g.beginPath(); g.moveTo(x + bw * 0.3, by); g.lineTo(x + bw * 0.3, by - bh * 0.35); g.arc(x + bw * 0.5, by - bh * 0.35, bw * 0.2, Math.PI, 0); g.lineTo(x + bw * 0.7, by); g.fill();
        g.restore();
        x += bw + w * rnd() * 0.05;
      }
    }
    const fg = g.createLinearGradient(0, h * 0.8, 0, h); fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(10,6,2,0.65)');
    g.fillStyle = fg; g.fillRect(0, 0, w, h);
  }

  // ---------- 3D
  function initGL() {
    canvas = document.createElement('canvas'); canvas.className = 'mm-gl';
    host.prepend(canvas);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.08, 600);
    const world = buildWorld(scene, renderer);
    world.sun.castShadow = false;
    renderer.shadowMap.enabled = false;
    renderer.toneMappingExposure = tod.exp;
    world.sun.color.set(tod.sunCol); world.sun.intensity = tod.sunI;
    scene.fog.color.set(tod.fog);
    scene.traverse((o) => {
      if (o.isHemisphereLight) { o.color.set(tod.hemi[0]); o.groundColor.set(tod.hemi[1]); o.intensity = tod.hemiI; }
      const u = o.material && o.material.uniforms;
      if (u && u.top && u.mid && u.hor) { u.top.value.set(tod.sky[0]); u.mid.value.set(tod.sky[1]); u.hor.value.set(tod.sky[2]); u.sunCol.value.set(tod.sunCol); if (u.photo) u.photo.value = tod.id === 'noon' ? 1 : 0; }
    });
    placeCamera(0);
  }
  function placeCamera(t) {
    const drift = Math.sin(t * 0.13) * 0.32;
    camera.position.set(fromX + sideX * drift, eyeY, fromZ + sideZ * drift);
    camera.lookAt(focusX + sideX * drift * 0.4, focusY, focusZ + sideZ * drift * 0.4);
  }
  function resize() {
    needSize = false; drawn = false;
    const w = innerWidth, h = innerHeight;
    if (renderer) {
      renderer.setSize(Math.max(2, Math.floor(w * scale)), Math.max(2, Math.floor(h * scale)), false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    } else if (canvas) {
      canvas.width = w; canvas.height = h; drawSkyline();
    }
    sizeDust();
  }
  const onResize = () => { needSize = true; if (!running) { resize(); drawDust(0); } };

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - lastT < 31) return;
    const dt = Math.min(0.1, (now - lastT) / 1000 || 0.033); lastT = now;
    clock += dt;
    if (needSize) resize();
    if (reduced && drawn) return;   // reduced motion: one still frame, no continuous GPU work
    drawn = true;
    if (renderer && state.ready) {
      if (!reduced) placeCamera(clock);
      renderer.render(scene, camera);
    }
    drawDust(dt);
  }
  const onVis = () => {
    if (document.hidden) pause();
    else if (!disposed) { start(); if (pendingInit) { pendingInit = false; loadTimer = setTimeout(loadGL, 120); } }
  };
  function start() { if (disposed || running) return; running = true; lastT = 0; raf = requestAnimationFrame(frame); }
  function pause() { running = false; cancelAnimationFrame(raf); raf = 0; }

  // fallback canvas first (instant), then the heavy world build after the menu has painted
  function initFallback() {
    canvas = document.createElement('canvas'); canvas.className = 'mm-gl';
    host.prepend(canvas); state.mode = 'fallback';
  }
  sizeDust();
  if (quality === 'low') {
    initFallback(); resize(); state.ready = true; requestAnimationFrame(() => canvas && canvas.classList.add('on'));
  } else {
    initFallback(); resize();   // skyline shows while the map builds
    requestAnimationFrame(() => canvas && canvas.classList.add('on'));
    loadTimer = setTimeout(loadGL, 120);
  }
  function loadGL() {
    {
      if (disposed) return;
      if (document.hidden) { pendingInit = true; return; }   // build the map only while the tab is visible
      const sky = canvas; canvas = null;
      try {
        initGL(); resize();
        state.mode = 'gl'; state.ready = true;
        canvas.classList.add('on');
        renderer.render(scene, camera);
        requestAnimationFrame(() => { if (sky.parentNode) sky.parentNode.removeChild(sky); });
      } catch (e) {
        console.warn('menu background: 3D unavailable, using skyline', e);
        teardownGL(); canvas = sky; state.mode = 'fallback'; state.ready = true;
      }
    }
  }
  function teardownGL() {
    if (scene) { disposeScene(scene); scene = null; }
    if (renderer) {
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* ignore */ }
      renderer = null;
    }
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
  }
  document.addEventListener('visibilitychange', onVis);
  addEventListener('resize', onResize);
  if (!document.hidden) start();

  return {
    state, area, tod,
    dispose() {
      if (disposed) return;
      disposed = true; pause(); clearTimeout(loadTimer);
      document.removeEventListener('visibilitychange', onVis); removeEventListener('resize', onResize);
      teardownGL();
      for (const c of host.querySelectorAll('canvas.mm-gl')) c.remove();
      dctx.clearRect(0, 0, dustCanvas.width, dustCanvas.height);
    },
  };
}

let radar = null;
// cached top-down map image for the "featured area" card
export function getRadar() { return radar || (radar = makeRadarCanvas(4)); }
