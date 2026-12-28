// Name tags over the teammates: what they carry (icons), the name, a health bar. DOM canvases, drawn at exactly the pixels
// they cover, so they stay sharp at every range: further off they get smaller, never paler. Always plain to see (over walls
// and smoke); the flash, burn and scope layers of the HUD lie above them.
import { iconCanvas, iconWidth } from './icons.js';

const NADE_COLOR = { hegrenade: '#b5d65a', flashbang: '#ffffff', smokegrenade: '#c9cfc0', molotov: '#ff9a45', incgrenade: '#ff7a55' };
// 1 up to 4 m, then smaller with the range, down to 0.6 (about 22 m)
export const tagScale = (d) => Math.max(0.6, Math.min(1, Math.pow(4 / Math.max(d, 0.1), 0.3)));

function paint(c, p, k) {
  const gun = p.i1 ? p.i1[0] : p.i2 ? p.i2[0] : null;
  const px = (v) => Math.max(1, Math.round(v * k));
  const icons = [];   // [id, height, colour]
  if (gun) icons.push([gun, px(16), '#f4efe2']);
  if (p.g) for (const id in NADE_COLOR) for (let i = 0; i < (p.g[id] || 0); i++) icons.push([id, px(14), NADE_COLOR[id]]);
  if (p.c4) icons.push(['c4', px(13), '#ff6a4a']);
  if (p.defuser) icons.push(['kit', px(14), '#7fc0ff']);
  if (p.armor > 0) icons.push([p.helmet ? 'helmet' : 'vest', px(12), '#c9d2da']);
  const gap = px(3), widths = icons.map(([id, h]) => iconWidth(id, h)), row = widths.reduce((a, w) => a + w + gap, -gap);
  const iconH = icons.length ? Math.max(...icons.map(i => i[1])) : 0, font = `700 ${px(17)}px "Segoe UI", Arial, sans-serif`;
  const o = Math.max(1, Math.round(k));   // the outline: thin, a device pixel or two
  const g = c.getContext('2d');
  g.font = font;
  const barW = px(50), barH = px(4), nameH = px(19);
  const W = Math.ceil(Math.max(row, g.measureText(p.name).width, barW)) + 4 + 2 * o, H = o + iconH + gap + nameH + gap + barH;
  c.width = W; c.height = H;   // (also clears it and resets the context)
  let x = Math.round((W - row) / 2);
  icons.forEach(([id, h, col], i) => {
    const dark = iconCanvas(id, h, '#000000'), y = o + iconH - h;
    g.globalAlpha = 0.35;   // (the eight copies lie over one another: about solid right at the edge)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) g.drawImage(dark, x + dx * o, y + dy * o);
    g.globalAlpha = 1;
    g.drawImage(iconCanvas(id, h, col), x, y); x += widths[i] + gap;
  });
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const ny = o + iconH + gap + px(15);
  g.lineWidth = 2 * o; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(p.name, W / 2, ny);
  g.fillStyle = p.team === 'T' ? '#ffcf5a' : '#86c5ff';
  g.fillText(p.name, W / 2, ny);
  const bx = Math.round((W - barW) / 2), by = H - barH;
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(bx, by, barW, barH);
  g.fillStyle = p.hp > 50 ? '#7be07a' : p.hp > 25 ? '#f0c35a' : '#ff5a4a'; g.fillRect(bx, by, Math.round(barW * Math.max(0, p.hp) / 100), barH);
}

export class NameTags {
  constructor(box) { this.box = box; this.tags = new Map(); this.frame = 0; }
  begin() { this.frame++; }
  // p: the snapshot player; (sx, sy): the point over the head on the screen, CSS px; d: range in metres (through a scope: as it looks)
  show(p, sx, sy, d) {
    let t = this.tags.get(p.id);
    if (!t) { t = { el: document.createElement('canvas'), key: '', pos: '' }; this.box.appendChild(t.el); this.tags.set(p.id, t); }
    const dpr = window.devicePixelRatio || 1;
    const k = Math.round(Math.max(0.9, Math.min(1.8, window.innerHeight / 1000)) * tagScale(d) * dpr * 20) / 20;
    const key = `${p.name}|${p.team}|${p.hp}|${p.i1?.[0]}|${p.i2?.[0]}|${p.g ? Object.entries(p.g).join() : ''}|${p.c4}|${p.defuser}|${p.armor > 0}|${p.helmet}|${k}|${dpr}`;
    if (t.key !== key) {
      t.key = key; paint(t.el, p, k); t.pos = '';
      t.el.style.width = t.el.width / dpr + 'px'; t.el.style.height = t.el.height / dpr + 'px';
    }
    // on whole device pixels: a canvas laid between two is blurred
    const x = Math.round(sx * dpr - t.el.width / 2) / dpr, y = Math.round(sy * dpr - t.el.height) / dpr;
    const pos = `translate(${x}px, ${y}px)`;
    if (t.pos !== pos) { t.pos = pos; t.el.style.transform = pos; }
    t.el.hidden = false; t.frame = this.frame;
  }
  end() {
    for (const [id, t] of this.tags) if (t.frame !== this.frame) {
      if (this.frame - t.frame > 600) { t.el.remove(); this.tags.delete(id); } else t.el.hidden = true;
    }
  }
}
