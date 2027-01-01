// Crosshairs as text: this game's own codes (DUST-...), and the share codes of CS:GO and CS2 read into the nearest crosshair this game can draw.
// The CS layouts: github.com/akiver/csgo-sharecode (doc/code_layout.md).
const DIGITS = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789';
const STYLES = ['classic', 'static', 'dot', 'circle', 'dcircle'];
const RANGE = { size: [0, 20], thick: [1, 6], gap: [-2, 16], dotSize: [1, 8], outlineW: [1, 3] };   // what the editor offers
const FLAGS = ['dot', 'outline', 'tstyle', 'recoil'];

// a number written in base 57, the least significant digit first <-> its bytes, the most significant first
function toBytes(text, n) {
  let v = 0n; for (const c of [...text].reverse()) { const d = DIGITS.indexOf(c); if (d < 0) return null; v = v * 57n + BigInt(d); }
  const b = []; for (let i = 0; i < n; i++) { b.unshift(Number(v & 255n)); v >>= 8n; }
  return v ? null : b;
}
function toText(bytes, n) {
  let v = 0n, s = ''; for (const b of bytes) v = v << 8n | BigInt(b);
  for (let i = 0; i < n; i++) { s += DIGITS[Number(v % 57n)]; v /= 57n; }
  return s;
}
const sum = (b) => b.slice(1).reduce((a, x) => a + x, 0) & 255, hex = (r, g, b) => '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');

// every value in its range and of its kind; whatever is missing comes from `base`
export function cleanXh(xh, base) {
  const o = { ...base };
  if (STYLES.includes(xh.style)) o.style = xh.style;
  if (/^#[0-9a-f]{6}$/i.test(xh.color)) o.color = xh.color.toLowerCase();
  for (const k in RANGE) if (Number.isFinite(xh[k])) o[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], Math.round(xh[k])));
  if (Number.isFinite(xh.alpha)) o.alpha = Math.min(1, Math.max(0.2, Math.round(xh.alpha * 20) / 20));
  for (const k of FLAGS) if (k in xh) o[k] = !!xh[k];
  return o;
}

export function encodeXh(xh) {
  const c = parseInt(xh.color.slice(1), 16);
  const b = [0, 1, STYLES.indexOf(xh.style), FLAGS.reduce((a, k, i) => a | (xh[k] ? 1 << i : 0), 0), c >> 16, c >> 8 & 255, c & 255, Math.round(xh.alpha * 100), xh.size, xh.thick, xh.gap + 64, xh.dotSize, xh.outlineW];
  b[0] = sum(b);
  return 'DUST-' + toText(b, 18);
}

// text -> { xh, cs, near } or null. cs: it was a Counter-Strike code, near: its shape does not exist here. screenH: height of the screen the CS sizes are converted for
export function decodeXh(text, base, screenH = 1080) {
  text = text.trim();
  if (/^DUST-\w{18}$/.test(text)) {
    const b = toBytes(text.slice(5), 13); if (!b || b[0] !== sum(b) || b[1] !== 1 || !STYLES[b[2]]) return null;
    const xh = { style: STYLES[b[2]], color: hex(b[4], b[5], b[6]), alpha: b[7] / 100, size: b[8], thick: b[9], gap: b[10] - 64, dotSize: b[11], outlineW: b[12] };
    FLAGS.forEach((k, i) => { xh[k] = !!(b[3] >> i & 1); });
    return { xh: cleanXh(xh, base), cs: false, near: false };
  }
  let c = null;
  if (/^CS\w{44}$/.test(text)) {
    const b = toBytes(text.slice(2), 32); if (!b || b[0] !== sum(b) || b[1] !== 1) return null;
    c = { h: b[2] | b[3] << 8, style: b[4] & 31, recoil: b[4] & 32, dot: b[4] & 64, t: b[4] & 128, rgb: b.slice(5, 8), a: b[8], thick: b[13] & 63, outline: b[13] >> 6, gap: (b[14] | b[15] << 8) << 16 >> 16, size: b[16] };
  } else if (/^CSGO(-?\w{5}){5}$/.test(text)) {
    const b = toBytes(text.slice(4).replaceAll('-', ''), 18); if (!b || b[0] !== sum(b)) return null;
    if (b[1] === 1) return { xh: cleanXh(old(b, screenH), base), cs: true, near: false };
    if (b[1] !== 3 && b[1] !== 4) return null;
    const bits = b[10] | b[11] << 8 | b[12] << 16 | b[13] << 24;
    c = { h: b[14] | b[15] << 8, style: b[2] & 15, recoil: b[2] & 16, dot: b[2] & 64, t: b[2] & 128, rgb: b.slice(3, 6), a: b[6], thick: bits >>> 23 & 31, outline: b[1] === 3 ? b[2] & 32 : bits >>> 28 & 3, gap: b[7], size: b[8] };
  }
  if (!c || !c.h) return null;
  // sizes are pixels of a screen `h` high
  const k = screenH / Math.max(240, c.h), thick = Math.max(1, c.thick * k), round = [1, 3, 8].includes(c.style);
  const style = c.style === 6 ? 'dot' : c.style === 1 ? 'dcircle' : round ? 'circle' : [4, 5, 9].includes(c.style) ? 'static' : 'classic';
  return { xh: cleanXh({ style, color: hex(...c.rgb), alpha: c.a / 255, thick, dotSize: thick, dot: c.dot || style === 'dot', outline: c.outline, outlineW: 1, tstyle: c.t, recoil: c.recoil,
    size: round ? 0 : c.size * k, gap: (round ? c.gap || c.size : c.gap) * k }, base), cs: true, near: c.style > 6 };
}
// codes from before September 2026: sizes in tenths of a unit, 480 units to the height of the screen
function old(b, screenH) {
  const k = screenH / 480, s8 = (x) => x << 24 >> 24, thick = Math.max(1, b[12] / 10 * k), F = b[13] >> 4, style = b[13] >> 1 & 7;
  const col = [[250, 50, 50], [50, 250, 50], [250, 250, 50], [50, 50, 250], [50, 250, 250]][b[10] & 7] || [b[4], b[5], b[6]];
  return { style: style === 1 || style === 4 ? 'static' : 'classic', color: hex(...col), alpha: F & 4 ? b[7] / 255 : 200 / 255, size: b[14] / 10 * k, thick, dotSize: thick, gap: 4 + s8(b[2]) / 10,
    dot: F & 1, tstyle: F & 8, outline: b[10] & 8, outlineW: b[3] / 2, recoil: b[8] & 128 };
}
