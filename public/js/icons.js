// Flat icons for the name tags and the Deathmatch leaderboard. Guns: the side view of the game's own model (muzzle to the
// left), so every gun has its sign and a changed model changes it too. Utility and gear: drawn here, on a 24 x 24 grid.
import * as THREE from 'three';
import { gunInstance, isDual } from './models.js';
import { gunView } from './guns/index.js';
import { WEAPONS } from '../shared/weapons.js';

// d: filled; cut: taken out of it again (holes, bands)
const DRAWN = {
  hegrenade: { d: 'M12 7a8 8 0 1 1-.01 0zM9 3.500h6V8H9zM14 2.500l5.500 2.500v9l-2.500 1V7l-3-1.500z', cut: 'M5 14h14v1.600H5z' },
  flashbang: { d: 'M7.500 8h9v15h-9zM9.500 4h5v4h-5zM13.500 2l5 2.500V13l-2 .800V6l-3-1.200z', cut: 'M9.200 11h2.200v2.600H9.200zM12.800 11H15v2.600h-2.200zM9.200 15.200h2.200v2.600H9.200zM12.800 15.200H15v2.600h-2.200zM9.200 19.400h2.200V22H9.200zM12.800 19.400H15V22h-2.200z' },
  smokegrenade: { d: 'M6 7.500C6 6.500 8.500 6 12 6s6 .500 6 1.500V22c0 .600-.400 1-1 1H7c-.600 0-1-.400-1-1zM9 3h6v3H9zM14 1.500l5.500 2V11l-2 .600V5L14 4z', cut: 'M6 10.500h12v2H6zM6 18h12v2H6z' },
  molotov: { d: 'M9 10.500l1.500-1.700V6h3v2.800L15 10.500c.700.800 1 1.500 1 2.500v9c0 .600-.400 1-1 1H9c-.600 0-1-.400-1-1v-9c0-1 .300-1.700 1-2.500zM10.200 5c-2-1.500-1.500-3.500.800-5 0 1.500 1 1.800 2 2.600 1.200-.400 1.400-1.300 1.300-2.100 1.700 1.700 2 3.600.200 4.700z', cut: 'M8 15h8v4.500H8z' },
  incgrenade: { d: 'M7 7h10v16H7zM9.500 3.500h5V7h-5zM13.500 1.500l5.500 2.500V12l-2 .700V5.500L13.500 4z', cut: 'M12 10c1 2.500 3.500 3.500 3.500 6.500 0 2.200-1.600 3.700-3.500 3.700s-3.500-1.500-3.500-3.700c0-1.500.800-2.500 1.700-3.300.100 1 .500 1.600 1.200 1.900-.400-2 0-3.600.600-5.100z' },
  c4: { d: 'M2 7h20v15H2zM6 2h2v5H6zM6 2h9v2H6zM13 2h2v5h-2z', cut: 'M4.500 9.500h15v4h-15zM5 15.500h3V18H5zM10.500 15.500h3V18h-3zM16 15.500h3V18h-3z' },
  kit: { d: 'M5 1.500l4 1 4 9.500 1.500-1.500L18 2.500l3 1-3 9.500-3 2.500 4 6-3.500 2.500-4-7.500-4 7.500L4 21.500l4.500-7L7 12z', cut: 'M11.500 12.500a1.300 1.300 0 1 0 .01 0z' },
  vest: { d: 'M6 2h3.500c.300 1.800 1.200 2.800 2.500 2.800S14.200 3.800 14.500 2H18l1 6 2.500 2v3.500L19 14v8H5v-8l-2.500-.500V10L5 8z', cut: 'M5 16h14v1.500H5z' },
  helmet: { d: 'M12 3c6 0 9.500 4.500 9.500 11v2.500h-3L17 21h-3v-5.500H6L2.500 16.500V14C2.500 7.500 6 3 12 3z', cut: '' },
};
const drawn = new Map(), guns = new Map(), cache = new Map();

function shape(id) {
  const D = DRAWN[id];
  if (D) {
    let S = drawn.get(id);
    if (!S) drawn.set(id, S = { x: 0, y: 0, w: 24, h: 24, d: new Path2D(D.d), cut: D.cut ? new Path2D(D.cut) : null });
    return S;
  }
  let S = guns.get(id);
  if (!S) guns.set(id, S = silhouette(id));
  return S;
}

// every triangle of the model, flattened onto its side (z to the right, y up), all wound the same way so that they add up
function silhouette(id) {
  const g = gunInstance(id), path = new Path2D(), v = new THREE.Vector3();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  g.position.set(0, 0, 0); g.rotation.set(WEAPONS[id]?.skin && !gunView(id)?.swing ? -Math.PI / 2 : 0, 0, 0); g.updateMatrixWorld(true);   // (the knives stand blade up)
  const add = (dz, dy) => g.traverseVisible(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count, P = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const x = v.z + dz, y = -(v.y + dy);
      P[2 * i] = x; P[2 * i + 1] = y;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    for (let i = 0; i + 2 < n; i += 3) {
      const a = idx ? idx.getX(i) : i; let b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      const area = (P[2 * b] - P[2 * a]) * (P[2 * c + 1] - P[2 * a + 1]) - (P[2 * b + 1] - P[2 * a + 1]) * (P[2 * c] - P[2 * a]);
      if (area < 0) { const t = b; b = c; c = t; }
      path.moveTo(P[2 * a], P[2 * a + 1]); path.lineTo(P[2 * b], P[2 * b + 1]); path.lineTo(P[2 * c], P[2 * c + 1]); path.closePath();
    }
  });
  add(0, 0);
  if (isDual(id)) add(0.11, -0.05);   // the second pistol behind the first, a little lower
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, d: path, cut: null };
}

// how wide the icon of `id` is when drawn h pixels high
export function iconWidth(id, h) { const S = shape(id); return Math.ceil(h * S.w / S.h); }

// a ready bitmap of it, h device pixels high (cached: the paths of the guns have thousands of triangles). Drawn four times
// as big and scaled down, which keeps thin parts (barrels, sights) sharp.
export function iconCanvas(id, h, color) {
  const key = id + '|' + h + '|' + color;
  let c = cache.get(key);
  if (c) return c;
  const S = shape(id), w = iconWidth(id, h), SS = 4, big = document.createElement('canvas');
  big.width = w * SS; big.height = h * SS;
  const b = big.getContext('2d'), k = h * SS / S.h;
  b.setTransform(k, 0, 0, k, -S.x * k, -S.y * k);
  b.fillStyle = color; b.fill(S.d);
  if (S.cut) { b.globalCompositeOperation = 'destination-out'; b.fill(S.cut); }
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, w, h);
  cache.set(key, c);
  return c;
}

// the same for the DOM, h CSS pixels high on the page. The picture goes into a style rule of its own (once), so that the
// HTML that names it stays short: the scoreboard builds its HTML every frame.
const rules = new Set();
let sheet = null;
export function iconHtml(id, h, color = '#f1ead8', title = '') {
  if (WEAPONS[id]?.melee) h = Math.min(h, Math.round(3 * h * h / iconWidth(id, h)));   // a straight knife as high as the curved ones would be twice as long as a rifle
  const px = Math.round(h * Math.min(2, window.devicePixelRatio || 1)), cls = `ic-${id}-${px}-${color.slice(1)}`;
  if (!rules.has(cls)) {
    rules.add(cls);
    if (!sheet) document.head.appendChild(sheet = document.createElement('style'));
    sheet.appendChild(document.createTextNode(`.${cls}{background-image:url(${iconCanvas(id, px, color).toDataURL()})}`));
  }
  return `<i class="ic ${cls}" style="width:${Math.round(iconWidth(id, px) * h / px)}px;height:${h}px" title="${title}"></i>`;
}
