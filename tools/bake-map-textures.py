# Builds public/assets/env/tex/*.webp (the map's surfaces) from the CC0 downloads listed in public/licenses/environment.txt and the
# graffiti and the cliff colours of the original map textures.   usage: python -I tools/bake-map-textures.py <download folder>   (needs numpy, Pillow)
# <download folder>, all at 1K (Poly Haven's JPG / glTF / HDR downloads, names unchanged):
#   yellow_plaster/ sandstone_blocks_05/ green_metal_rust/ gravelly_sand/ wood_planks/ pavement_02/   <name>_diff_1k.jpg, _nor_gl_1k.jpg, _arm_1k.jpg
#   large_castle_door/  large_castle_door_1k.gltf, large_castle_door.bin, textures/*.jpg          sky/  qwantani_noon_puresky_1k.hdr
# Every *_d is colour x ambient occlusion, *_n an OpenGL tangent-space normal map. World-projected tiles: block, plaster, sand, pave;
# the rest replaces one material of de_dust2.mtl in its own texture coordinates.
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

DL = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')
OLD, OUT = os.path.join(ROOT, 'dust2', 'textures'), os.path.join(ROOT, 'env', 'tex')
need = [f'{n}/{n}_{k}_1k.jpg' for n in ('yellow_plaster', 'sandstone_blocks_05', 'green_metal_rust', 'gravelly_sand', 'wood_planks', 'pavement_02') for k in ('diff', 'nor_gl', 'arm')] + \
    [f'large_castle_door/{f}' for f in ('large_castle_door_1k.gltf', 'large_castle_door.bin', *(f'textures/large_castle_door_{k}_1k.jpg' for k in ('diff', 'nor_gl', 'arm')))] + ['sky/qwantani_noon_puresky_1k.hdr']
lost = [f for f in need if not os.path.exists(os.path.join(DL, f))]
if lost: sys.exit('Missing in ' + DL + ': ' + ', '.join(lost))
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

lin = lambda c: np.asarray(c, np.float32) ** 2.2
enc = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
def load(p, size=None):
    im = Image.open(p).convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255
def old(i): return load(os.path.join(OLD, f'de_dust2_material_{i}.png'))
def tex(n):   # colour x AO (linear), normal -1..1
    p = os.path.join(DL, n, n)
    return lin(load(p + '_diff_1k.jpg')) * load(p + '_arm_1k.jpg')[..., :1] ** 0.8, load(p + '_nor_gl_1k.jpg') * 2 - 1
def resize(a, w, h, f=Image.LANCZOS):
    return np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32), 'F').resize((w, h), f)) for k in range(a.shape[2])], -1) if a.ndim == 3 \
        else np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), f))
def blur(a, r, wrap=True):   # gaussian, periodic
    if a.ndim == 3: return np.stack([blur(a[..., k], r, wrap) for k in range(a.shape[2])], -1)
    P = 0 if wrap else int(r * 3) + 1
    b = np.pad(a, P, mode='edge') if P else a
    fy, fx = np.fft.fftfreq(b.shape[0])[:, None], np.fft.rfftfreq(b.shape[1])[None]
    b = np.fft.irfft2(np.fft.rfft2(b) * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy)), b.shape)
    return (b[P:-P, P:-P] if P else b).astype(np.float32)
def noise(h, w, r):   # periodic, mean 0, deviation 1
    n = blur(rng.standard_normal((h, w)).astype(np.float32), r); return (n - n.mean()) / n.std()
def tint(c, target, keep=1.0):   # move the mean of a linear image to an sRGB colour (0..255); keep < 1 flattens its contrast
    t = lin(np.array(target) / 255); m = c.reshape(-1, 3).mean(0)
    return np.maximum(0, t + (c * (t / m) - t) * keep)
def tile(a, nx, ny, w, h):   # repeat an image nx x ny times into w x h
    return resize(np.tile(a, (ny, nx, 1)), w, h)
def n_of(height, s):   # normal map of a height field (pixels), y up
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2 * s; gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2 * s
    n = np.stack([-gx, gy, np.ones_like(gx)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def add_n(a, b): r = np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1); return r / np.linalg.norm(r, axis=-1, keepdims=True)
def mix(a, b, m): m = m[..., None] if a.ndim == 3 and m.ndim == 2 else m; return a * (1 - m) + b * m
def step(e0, e1, x): t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def save(name, a, alpha=None, q=88):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if alpha is not None: im.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8)))
    p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=q, method=6, alpha_quality=90); print(f'{name:10} {im.size} {os.path.getsize(p) // 1024} KB')
def save_d(name, c, alpha=None, q=86): save(name + '_d', enc(c), alpha, q)
def save_n(name, n, q=86): save(name + '_n', n * 0.5 + 0.5, None, q)

# ---- world-projected tiles
block, block_n = tex('sandstone_blocks_05'); plaster, plaster_n = tex('yellow_plaster'); sand, sand_n = tex('gravelly_sand'); pave, pave_n = tex('pavement_02')
wood, wood_n = tex('wood_planks'); metal, metal_n = tex('green_metal_rust')
block = tint(block, (196, 166, 128), 0.85); save_d('block', block); save_n('block', block_n)
# plaster: warm ochre-sand instead of olive, the stains stay
g = plaster.mean(-1, keepdims=True); plaster = tint(plaster * 0.55 + g * np.array([1.12, 1.0, 0.8]) * 0.45, (214, 182, 138), 0.8); save_d('plaster', plaster); save_n('plaster', plaster_n)
g = sand.mean(-1, keepdims=True); sand = tint(sand * 0.6 + g * np.array([1.1, 1.0, 0.86]) * 0.4, (206, 168, 122), 0.8); save_d('sand', sand); save_n('sand', sand_n)
g = pave.mean(-1, keepdims=True); pave = tint(pave * 0.22 + g * np.array([1.06, 1.0, 0.92]) * 0.78, (184, 160, 130), 0.9); save_d('pave', pave); save_n('pave', pave_n)

# ---- the cobbled path: where the paving shows through the sand (material 5: runs along v, sand on both sides)
H = W = 256; u = (np.arange(W) + 0.5) / W; wob = blur(noise(H, W, 10), 1) * 0.045 + noise(H, W, 3) * 0.02
uu = u[None] + wob; m = step(0.13, 0.24, uu) * (1 - step(0.66, 0.9, uu)); save('path', np.repeat(np.clip(m * 0.9, 0, 1)[..., None], 3, -1), None, 80)

# ---- cornice (0): a moulding with dentils, 2.44 x 0.81 m
W, H = 1024, 340; y = (np.arange(H) + 0.5) / H; x = (np.arange(W) + 0.5) / W
prof = np.interp(y, [0, .02, .10, .13, .24, .27, .30, .60, .63, .70, .78, .84, .97, 1], [.35, .9, 1, .74, .70, .82, .45, .45, .62, .66, .5, .34, .26, .22])
hgt = np.repeat(prof[:, None], W, 1).astype(np.float32); cells = 8; fx = (x * cells) % 1
dent = step(.06, .12, fx) * (1 - step(.56, .62, fx)); band = step(.29, .31, y) * (1 - step(.55, .57, y)); hgt += (dent[None] * band[:, None] * 0.33).astype(np.float32)
arc = np.sqrt(np.maximum(0, 0.25 - ((x * 16) % 1 - 0.5) ** 2)) * 2; hgt -= (arc[None] * (step(.79, .82, y) * (1 - step(.9, .93, y)))[:, None] * 0.10).astype(np.float32)
hgt = blur(hgt, 1.6) + noise(H, W, 5) * 0.012 + noise(H, W, 1.2) * 0.005
b = tile(block[60:140, 480:760], 3, 1, W, H); bl = b.mean(-1, keepdims=True); base = np.array([1.0, 1.0, 1.0]) * (0.72 + 0.28 * bl / bl.mean())
ao = np.clip(1 + (hgt - blur(hgt, 14)) * 2.6, 0.38, 1.18); save_d('trim', tint(base * ao[..., None], (190, 161, 124))); save_n('trim', n_of(hgt, 38))

# ---- cliff (11): the colours of the old rock, new relief: strata and grit, 5 x 10 m
W, H = 1024, 2048; o = lin(old(11)); low = blur(resize(o, W, H, Image.BICUBIC), 7)
yy = np.arange(H)[:, None] / H; warp = noise(H, W, 60) * 0.018 + noise(H, W, 22) * 0.006
strata = np.zeros((H, W), np.float32); bands = np.cumsum(rng.uniform(0.012, 0.055, 60)); bands = np.concatenate([[0], bands[bands < 0.98], [1]]); lv = rng.uniform(0, 1, len(bands)); lv[-1] = lv[0]
strata = np.interp((yy + warp) % 1, bands, lv).astype(np.float32); edge = np.interp((yy + warp) % 1, np.sort(np.concatenate([bands, bands[1:] - 0.004])), np.repeat(lv, 2)[:-1]).astype(np.float32)
hgt = blur(edge, 1.5) * 0.8 + strata * 0.3 + noise(H, W, 26) * 0.10 + noise(H, W, 9) * 0.05 + noise(H, W, 2.5) * 0.02
grit = tile(sand, 2, 4, W, H).mean(-1); grit = grit / blur(grit, 30); ao = np.clip(1 + (hgt - blur(hgt, 16)) * 1.5, 0.45, 1.3)
c = low * (ao * (0.55 + 0.45 * grit))[..., None]; g = c.mean(-1, keepdims=True); c = tint(c * 0.7 + g * np.array([1.1, 1.0, 0.85]) * 0.3, (164, 122, 92))
save_d('rock', resize(c, 768, 1536)); save_n('rock', resize(add_n(n_of(hgt, 26), tile(sand_n, 2, 4, W, H)), 768, 1536))

# ---- wood: planks turned upright, crate frames as separate boards
def boards(w, h, rot, sc, off=0):   # a piece of the plank texture at sc x its real size, optionally upright
    a, n = wood, wood_n
    if rot: a = np.rot90(a); n = np.rot90(n); n = np.stack([-n[..., 1], n[..., 0], n[..., 2]], -1)
    a, n = np.roll(a, off, (0, 1)), np.roll(n, off, (0, 1)); s = 1024 * sc; nx, ny = max(1, round(w / s)), max(1, round(h / s))
    return tile(a, nx, ny, w, h), tile(n, nx, ny, w, h)
class Panel:
    def __init__(s, w, h, rot=True, sc=0.7, dark=0.55, off=0):
        s.c, s.n = boards(w, h, rot, sc, off); s.c = s.c * dark; s.z = np.zeros((h, w), np.float32); s.w, s.h = w, h
        s.X, s.Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5)
    def bar(s, x0, y0, x1, y1, wd, z=1.0, light=1.0, off=0):   # one board from (x0,y0) to (x1,y1), wd px wide
        L = np.hypot(x1 - x0, y1 - y0); tx, ty = (x1 - x0) / L, (y1 - y0) / L
        a = (s.X - x0) * tx + (s.Y - y0) * ty; b = -(s.X - x0) * ty + (s.Y - y0) * tx
        m = np.clip(wd / 2 - np.abs(b) + .5, 0, 1) * np.clip(a + .5, 0, 1) * np.clip(L - a + .5, 0, 1)
        iv = np.clip(((b / wd + .5) * 100 + 14 + 120 * (off % 8)).astype(int), 0, 1023); iu = ((a * 1.15 + off * 211) % 1024).astype(int)
        cc = wood[iv, iu]; nn = wood_n[iv, iu]; nn = np.stack([nn[..., 0] * tx + nn[..., 1] * ty, -nn[..., 0] * ty + nn[..., 1] * tx, nn[..., 2]], -1)
        s.c = mix(s.c, cc * light, m); s.n = mix(s.n, nn, m); s.z = np.maximum(s.z, m * z)
        for q in (0.035, 0.965):   # nails
            for k in (-0.25, 0.25):
                nx, ny = x0 + tx * L * q - ty * wd * k, y0 + ty * L * q + tx * wd * k; d = np.hypot(s.X - nx, s.Y - ny) / (wd * 0.05); s.c = mix(s.c, s.c * 0.25, np.clip(1.3 - d, 0, 1))
    def done(s, name, mean, relief, keep=1.0, out=None):
        z = blur(s.z, 1.0, False); ao = np.clip(1 + (z - blur(z, s.w * 0.022, False)) * 0.75, 0.4, 1.1); worn = 1 + noise(s.h, s.w, s.w * 0.05) * 0.06
        c = tint(s.c * (ao * worn)[..., None], mean, keep); n = add_n(s.n, n_of(z, relief)); o = out or s.w; k = round(o * s.h / s.w)
        save_d(name, resize(c, o, k)); save_n(name, resize(n, o, k))
S = 1024; w = 118; p = Panel(S, S, True, 0.62, 0.5)
p.bar(60, 60, S - 60, S - 60, w * 0.92, 0.75, 0.92, 1); p.bar(S - 60, 60, 60, S - 60, w * 0.92, 0.95, 0.96, 2)
for a in ((w / 2, 0, w / 2, S), (S - w / 2, 0, S - w / 2, S)): p.bar(*a, w, 1.2, 1.0, int(a[0]) % 5)
for a in ((w, w / 2, S - w, w / 2), (w, S - w / 2, S - w, S - w / 2)): p.bar(*a, w, 1.15, 1.04, 3 + int(a[1]) % 3)
p.done('crate', (168, 132, 92), 9)
p = Panel(S, S, True, 0.62, 0.42, 300)
for a in ((w / 2, 0, w / 2, S), (S - w / 2, 0, S - w / 2, S)): p.bar(*a, w, 1.2, 0.95, 1 + int(a[0]) % 5)
for a in ((w, w / 2, S - w, w / 2), (w, S - w / 2, S - w, S - w / 2)): p.bar(*a, w, 1.15, 0.98, 2 + int(a[1]) % 3)
p.done('crate2', (152, 118, 82), 9, 1.0, 512)
p = Panel(S, S, True, 1.0, 1.0, 500); p.done('plank', (172, 138, 100), 4, 1.0, 512)
p = Panel(S, S, False, 1.0, 1.0, 150); p.done('ply', (176, 144, 104), 4, 1.0, 512)

# ---- military crates (20 side, 21 lid, 31 side with hazard tape), 1.63 m
def mil(name, kind):
    S = 1024; c = tile(metal, 1, 1, S, S); n = tile(metal_n, 1, 1, S, S); X, Y = np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S); z = np.zeros((S, S), np.float32)
    box = lambda x0, x1, y0, y1, e=.008: step(x0 - e, x0 + e, X) * (1 - step(x1 - e, x1 + e, X)) * step(y0 - e, y0 + e, Y) * (1 - step(y1 - e, y1 + e, Y))
    low = 0.80 if kind != 'lid' else 1.1
    for k in (0.08, 0.36, 0.64, 0.92): z += box(k - .035, k + .035, -.1, low) * 1.0
    if kind == 'lid':
        z = np.maximum(z, box(-.1, 1.1, -.1, .07) + box(-.1, 1.1, .93, 1.1))
        for a in (.14, .86):
            for b in (.14, .86): z = np.maximum(z, box(a - .05, a + .05, b - .03, b + .03) * 1.6)
    else:
        z = np.maximum(z, box(-.1, 1.1, -.1, .05)); z = np.maximum(z, box(-.1, 1.1, .74, .82) * 1.4)
        for a in (.22, .78): z = np.maximum(z, box(a - .045, a + .045, .10, .24) * 1.5); z = np.maximum(z, box(a - .02, a + .02, .24, .30) * 1.9)
    c = tint(c, (118, 122, 92)); st = np.zeros((S, S), np.float32)
    if kind == 'tape':
        band = box(-.1, 1.1, .60, .72, .003); s = step(.47, .53, (X * 6 + Y * 6) % 1) * (1 - step(.97, 1.0, (X * 6 + Y * 6) % 1)); wear = np.clip(1.1 - np.clip(noise(S, S, 5) - 1.1, 0, 1) * 1.6, 0, 1)
        c = mix(c, mix(np.broadcast_to(lin([.80, .62, .10]), c.shape), np.broadcast_to(lin([.10, .10, .09]), c.shape), s) * (0.8 + 0.2 * (c / c.mean())), band * wear)
    if kind != 'lid':   # skids: the open base below the box
        gap = box(-.1, 1.1, .86, 1.1); foot = sum(box(a - .09, a + .09, .86, 1.1) for a in (.12, .5, .88)); c = c * (1 - gap * (1 - np.clip(foot, 0, 1)) * 0.93)[..., None]; z -= gap * (1 - np.clip(foot, 0, 1)) * 1.5
    z = blur(z, 2.0); ao = np.clip(1 + (z - blur(z, 18)) * 0.45, 0.4, 1.15); chips = np.clip((z - blur(z, 5)) * 3, 0, 1) * step(.2, 1.4, noise(S, S, 3)); c = mix(c * ao[..., None], np.broadcast_to(lin([.52, .47, .38]), c.shape), chips * 0.55)
    dust = step(-.6, 2.4, noise(S, S, 26) + noise(S, S, 6) * .5) * 0.24 * np.clip(1 + z, .2, 1); c = mix(c, np.broadcast_to(lin([.76, .64, .48]), c.shape), dust)
    save_d(name, resize(c, 512, 512)); save_n(name, resize(add_n(n, n_of(z, 7)), 512, 512))
mil('mil', 'side'); mil('miltop', 'lid'); mil('miltape', 'tape')

# ---- graffiti: what differs between an old marked texture and its plain twin, enlarged with clean edges
def graffiti(marked, plain, w, h, soft=0.10, gain=3.2, cb=1.6):
    a, b = old(marked), old(plain); H, W = a.shape[:2]; b = np.tile(b, (1, -(-W // b.shape[1]), 1))[:H, :W]; d = np.abs(a - b).max(-1)
    if marked == 8:   # its right half is another wall: there the paint is what stays dark when the stones' grain is blurred away
        k = W // 2; g = blur(a.mean(-1), 1.0, False); d[:, k:] = (np.clip((.45 - g) * 2.4, 0, 1) * ((np.arange(H) < H * .64) & (np.arange(H) > H * .13))[:, None] * (np.arange(W) < W * .94))[:, k:]
    big = resize(blur(d, 0.55, False), w, h, Image.BICUBIC); al = step(soft, soft + 0.16, big + noise(h, w, 1.2) * 0.012)
    c = lin(a); wt = np.clip((d - soft) * gain, 0, 1)[..., None] + 1e-4; c = blur(c * wt, cb, False) / blur(wt, cb, False); return resize(c, w, h, Image.BICUBIC), al
# ---- gates (7 and its marked twins): the castle door rendered from the front, fitted to the arch of the map's door leaves
def render_door():
    D = os.path.join(DL, 'large_castle_door'); g = json.load(open(D + '/large_castle_door_1k.gltf')); buf = open(D + '/large_castle_door.bin', 'rb').read()
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        r = np.frombuffer(buf, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return r.reshape(-1, n) if n > 1 else r
    dif, nor, arm = (load(f'{D}/textures/large_castle_door_{k}_1k.jpg') for k in ('diff', 'nor_gl', 'arm'))
    P = 512; x0, x1, y0, y1 = -1.05, 0.97, -0.03, 2.94; W, H = int((x1 - x0) * P), int((y1 - y0) * P)
    Z = np.full((H, W), -9., np.float32); C = np.zeros((H, W, 3), np.float32); N = np.zeros((H, W, 3), np.float32); N[..., 2] = 1
    pick = lambda t, u, v: t[np.clip(((v % 1) * 1024).astype(int), 0, 1023), np.clip(((u % 1) * 1024).astype(int), 0, 1023)]
    for nd in g['nodes']:   # (the leaves' opening angle is left out: closed)
        for p in g['meshes'][nd['mesh']]['primitives']:
            V = acc(p['attributes']['POSITION']) + np.array(nd.get('translation', [0, 0, 0])); NN = acc(p['attributes']['NORMAL']); UV = acc(p['attributes']['TEXCOORD_0'])
            for t in acc(p['indices']).reshape(-1, 3):
                q, n, uv = V[t], NN[t], UV[t]; sx, sy = (q[:, 0] - x0) * P, (y1 - q[:, 1]) * P; A = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0])
                if abs(A) < 1e-6 or n[:, 2].mean() < -0.2: continue
                ax, bx, ay, by = max(0, int(sx.min())), min(W, int(sx.max()) + 2), max(0, int(sy.min())), min(H, int(sy.max()) + 2)
                if ax >= bx or ay >= by: continue
                X, Y = np.meshgrid(np.arange(ax, bx) + .5, np.arange(ay, by) + .5)
                w1 = ((X - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (Y - sy[0])) / A; w2 = ((sx[1] - sx[0]) * (Y - sy[0]) - (X - sx[0]) * (sy[1] - sy[0])) / A; w0 = 1 - w1 - w2
                z = w0 * q[0, 2] + w1 * q[1, 2] + w2 * q[2, 2]; m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4) & (z > Z[ay:by, ax:bx])
                if not m.any(): continue
                k = np.stack([w0[m], w1[m], w2[m]], -1); u, v = (k @ uv).T; nn = k @ n; e1, e2, d1, d2 = q[1] - q[0], q[2] - q[0], uv[1] - uv[0], uv[2] - uv[0]; r = d1[0] * d2[1] - d1[1] * d2[0]
                if abs(r) > 1e-12:
                    T, B = (e1 * d2[1] - e2 * d1[1]) / r, (e2 * d1[0] - e1 * d2[0]) / r; T /= np.linalg.norm(T) + 1e-9; B /= np.linalg.norm(B) + 1e-9; s = pick(nor, u, v) * 2 - 1; nn = s[:, :1] * T - s[:, 1:2] * B + s[:, 2:] * nn
                nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; Z[ay:by, ax:bx][m] = z[m]; N[ay:by, ax:bx][m] = nn; C[ay:by, ax:bx][m] = lin(pick(dif, u, v)) * pick(arm, u, v)[:, :1]
    hole = (Z < -8) & (np.abs(np.arange(H)[:, None] - H * .47) < H * .1); C[hole] = 0.004; A = (Z > -8) | hole; return C, N, A.astype(np.float32), Z
def remap(a, sx, sy):   # bilinear lookup at pixel positions
    H, W = a.shape[:2]; sx = np.clip(sx, 0, W - 1.001); sy = np.clip(sy, 0, H - 1.001); x0, y0 = sx.astype(int), sy.astype(int); fx, fy = sx - x0, sy - y0
    if a.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy
dc, dn, da, dz = render_door(); DH, DW = da.shape; dc = blur(dc, 0.8, False)
W, H = 1024, 852; X, Y = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); V = 1 - Y; t = np.abs(X - .5) / .505
arch = .47 + .535 * (1 - np.clip(t, 0, 1) ** 2.4) ** (1 / 2.4)   # height of the arch over x, a little outside the leaves' outline
top = 1 - np.argmax(da > .5, 0) / DH; bottom = 0.03; sx = 2 + X * (DW - 10); st = blur(np.interp(sx[0], np.arange(DW), top)[None], 6, False)[0][None]
y0 = .5; sv = np.where(V < y0, V, y0 + (V - y0) * (st - .004 - y0) / np.maximum(arch - y0, .02)); sv = bottom + sv * (1 - bottom); sy = (1 - sv) * (DH - 1)
# the ring handles are round: take them out before the stretch, put them back unstretched
hc, hn = dc.copy(), dn.copy(); hy0, hy1 = int(DH * .592), int(DH * .672)
for xa, xb in ((int(DW * .375), int(DW * .475)), (int(DW * .53), int(DW * .625))): hc[hy0:hy1, xa:xb] = dc[hy0 + (hy1 - hy0) + 8:hy1 + (hy1 - hy0) + 8, xa:xb]; hn[hy0:hy1, xa:xb] = dn[hy0 + (hy1 - hy0) + 8:hy1 + (hy1 - hy0) + 8, xa:xb]
gate, gn = remap(hc, sx, sy), remap(hn, sx, sy); k = H / DH * 1.15
for xa, xb in ((int(DW * .375), int(DW * .475)), (int(DW * .53), int(DW * .625))):
    pw, ph = int((xb - xa) * k), int((hy1 - hy0) * k); px, py = int((xa + xb) / 2 / DW * W - pw / 2), int((hy0 + hy1) / 2 / DH * H - ph / 2)
    zz = resize(dz[hy0:hy1, xa:xb], pw, ph); base = np.median(zz); m = blur(step(.006, .014, zz - base), .8, False)
    gate[py:py + ph, px:px + pw] = mix(gate[py:py + ph, px:px + pw], resize(dc[hy0:hy1, xa:xb], pw, ph), m); gn[py:py + ph, px:px + pw] = mix(gn[py:py + ph, px:px + pw], resize(dn[hy0:hy1, xa:xb], pw, ph), m)
al = step(-.004, .004, arch - V); rim = np.clip((arch - V) / .05, 0, 1); gate = gate * (.45 + .55 * rim)[..., None]; gate = gate * (lin(np.array([128, 98, 72]) / 255) / (gate * al[..., None]).sum((0, 1)) * al.sum())
gn[..., 0] *= 1 / 1.5; gn /= np.linalg.norm(gn, axis=-1, keepdims=True)
save_n('gate', mix(np.broadcast_to(np.array([0, 0, 1.], np.float32), gn.shape), gn, al)); save_d('gate7', gate, al)
for i in (23, 26, 28, 29, 30):
    c, m = graffiti(i, 7, W, H, soft=.07); save_d(f'gate{i}', mix(gate, c * (.7 + .3 * np.clip(gate / gate.mean(), 0, 2)), m * .92), al)

# ---- shuttered window (4), 3.25 x 6.10 m, with a stone arch and sill
W, H = 768, 1440; X, Y = np.meshgrid(np.arange(W) + .5, np.arange(H) + .5); M = W / 3.25
wx0, wx1, wy0, wy1 = W * 16.5 / 128, W * 110.5 / 128, H * 21 / 240, H * 98.5 / 240; u = (X - wx0) / (wx1 - wx0); v = (Y - wy0) / (wy1 - wy0); src = .60
inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1); a = remap(da, 2 + u * (DW - 10), v * src * (DH - 1)) * inside; wc, wn = remap(dc, 2 + u * (DW - 10), v * src * (DH - 1)), remap(dn, 2 + u * (DW - 10), v * src * (DH - 1)); a = step(.35, .65, blur(a.astype(np.float32), 1, False))
wc = wc * (lin(np.array([112, 88, 68]) / 255) / (wc * a[..., None]).sum((0, 1)) * a.sum())
cx, cy = (wx0 + wx1) / 2, wy0 + (wy1 - wy0) * 1.02; ang = np.arctan2(X - cx, cy - Y); R = blur(a, .26 * M / 2.2, False); ring = step(.045, .075, R) * (Y < wy0 + (wy1 - wy0) * .30); sill = (np.abs(X - cx) < (wx1 - wx0) * .56) * (np.abs(Y - (wy1 + .07 * M)) < .075 * M)
st = np.clip(ring + sill, 0, 1) * (1 - a); j = np.abs(((ang * 7.5 + .5) % 1) - .5); seam = np.where(sill > 0, np.abs((((X - cx) / (.62 * M)) % 1) - .5), .5 - j); hs = np.clip((.5 - np.abs(seam - 0) if False else .5 - seam) * 0 + st, 0, 1); gap = np.clip(1 - np.where(sill > 0, .5 - seam, j) / .03, 0, 1) * st
stone = tile(block[70:135, 300:700], 3, 5, W, H); stone = tint(stone / blur(stone.mean(-1), 40)[..., None], (204, 176, 138), .7); hs = blur((st - gap * .8).astype(np.float32), 1.6, False); ns = n_of(hs + noise(H, W, 3) * .015, 5)
c = mix(stone * (1 - gap * .55)[..., None], wc, a); n = mix(ns, wn, a); alpha = np.clip(st + a, 0, 1); shade = blur(a, 5, False) * (1 - a); c = c * (1 - shade * .7)[..., None]
save_d('window4', c, blur(alpha.astype(np.float32), .7, False)); save_n('window4', mix(np.broadcast_to(np.array([0, 0, 1.], np.float32), n.shape), n, alpha))

# ---- marks on plain walls and floors: 8, 13, 14, 16, 27 on the wall (1), 15 on the plaster (10), 25 on the path (5)
for i, w, h, cb in ((8, 1024, 960, 1.6), (13, 1024, 384, .5), (14, 1024, 384, .5), (16, 512, 960, 1.6), (27, 512, 960, 1.6)): c, m = graffiti(i, 1, w, h, soft=.09, cb=cb); save_d(f'mark{i}', c, m * .95)
for i, p, w, h in ((15, 10, 768, 576), (25, 5, 768, 768)): c, m = graffiti(i, p, w, h, soft=.09); save_d(f'mark{i}', c, m * .95)

# ---- sky: upper half of the HDRI (rows down to 3 degrees below the horizon), square-root coded, dithered
b = open(os.path.join(DL, 'sky', 'qwantani_noon_puresky_1k.hdr'), 'rb').read(); i = b.index(b'\n\n') + 2; p = b.index(b'\n', i) + 1; w, h = 1024, 512; e = np.zeros((h, w, 4), np.uint8)
for y in range(h):
    p += 4
    for c in range(4):
        x = 0
        while x < w:
            n = b[p]; p += 1
            if n > 128: n -= 128; e[y, x:x + n, c] = b[p]; p += 1
            else: e[y, x:x + n, c] = np.frombuffer(b, np.uint8, n, p); p += n
            x += n
sky = (e[..., :3] + .5) * np.ldexp(1.0, e[..., 3].astype(int) - 136)[..., None]; s = np.sqrt(np.clip(sky[:272] / 1.5, 0, 1)).astype(np.float32); s = resize(s, 1024, 272)
im = Image.fromarray(np.clip(s * 255 + rng.uniform(0, 1, s.shape), 0, 255).astype(np.uint8)); im.save(os.path.join(OUT, 'sky.webp'), 'WEBP', lossless=True, method=6); print('sky', os.path.getsize(os.path.join(OUT, 'sky.webp')) // 1024, 'KB')
