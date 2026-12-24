# Builds public/assets/env/props.glb (barrel, covered car, sandbag, palm: one mesh each, colour x AO + normal map as WebP) from the CC0
# downloads listed in public/licenses/environment.txt, and prints the car's collision heights for public/shared/props.js.
# usage: python -I tools/bake-map-props.py <download folder>   (needs numpy, Pillow)
# <download folder>:  barrel_03/ covered_car/   Poly Haven's 1K glTF download (<name>_1k.gltf, <name>.bin, textures/*.jpg)
#   x_sand/  the unpacked Simple Sandbags (sandbag_model.obj, sandbag_diffuse.png, sandbag_normal.png)
#   x_palm/  the unpacked Palm Tree v2 (palm_tree.obj, diffus.tga, normal.tga)
import io, json, os, struct, sys
import numpy as np
from PIL import Image

DL = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'env', 'props.glb')
lin = lambda c: np.asarray(c, np.float32) ** 2.2
enc = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
load = lambda p, mode='RGB': np.asarray(Image.open(p).convert(mode), np.float32) / 255
def webp(a, size, q=86):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im = im.resize(size, Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=92); return b.getvalue()

def gltf(name):
    D = os.path.join(DL, name); g = json.load(open(f'{D}/{name}_1k.gltf')); bufs = [open(os.path.join(D, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        r = np.frombuffer(bufs[v['buffer']], t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return r.reshape(-1, n) if n > 1 else r
    P, N, U, I, k = [], [], [], [], 0
    for nd in g['nodes']:
        for p in g['meshes'][nd['mesh']]['primitives']:
            v = acc(p['attributes']['POSITION']) + np.array(nd.get('translation', [0, 0, 0]), np.float32); P.append(v); N.append(acc(p['attributes']['NORMAL'])); U.append(acc(p['attributes']['TEXCOORD_0'])); I.append(acc(p['indices']).astype(np.uint32) + k); k += len(v)
    tex = {m: load(f'{D}/textures/{name}_{m}_1k.jpg') for m in ('diff', 'nor_gl', 'arm')}
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I), tex
def obj(path, scale):
    V, T, N, F = [], [], [], []
    for l in open(path, errors='replace'):
        s = l.split()
        if not s: continue
        if s[0] == 'v': V.append([float(x) * scale for x in s[1:4]])
        elif s[0] == 'vt': T.append([float(s[1]), 1 - float(s[2])])
        elif s[0] == 'vn': N.append([float(x) for x in s[1:4]])
        elif s[0] == 'f':
            q = [tuple(int(x) - 1 for x in c.split('/')) for c in s[1:]]; F += [(q[0], q[i - 1], q[i]) for i in range(2, len(q))]
    ids, I = {}, []
    for f in F:
        for c in f: I.append(ids.setdefault(c, len(ids)))
    k = list(ids); return tuple(np.array([A[c[j]] for c in k], np.float32) for j, A in ((0, V), (2, N), (1, T))) + (np.array(I, np.uint32),)

meshes = []   # name, P, N, U, I, colour webp, normal webp
P, N, U, I, t = gltf('barrel_03'); c = lin(t['diff']) * t['arm'][..., :1]; g = c.mean(-1, keepdims=True)
c = (c * .8 + g * .2) * 1.55; meshes.append(('barrel', P, N, U, I, webp(enc(c), (512, 512)), webp(t['nor_gl'], (512, 512))))
P, N, U, I, t = gltf('covered_car'); c = lin(t['diff']) * t['arm'][..., :1] ** .8; g = c.mean(-1, keepdims=True); m = np.median(g[g > np.percentile(g, 40)])
c = (g * .75 + c * .25) / m * lin([.70, .62, .50]); c = np.minimum(c, .75); meshes.append(('car', P, N, U, I, webp(enc(c), (1024, 1024)), webp(t['nor_gl'], (1024, 1024))))
# the heights of the cover, front to back and side to side (upper surface seen from above)
x0, x1, z0, z1 = P[:, 0].min(), P[:, 0].max(), P[:, 2].min(), P[:, 2].max(); R = 160; h = np.zeros((R, R), np.float32)
for a, b, d in P[I].reshape(-1, 3, 3):
    k = int(max(np.ptp([a[0], b[0], d[0]]), np.ptp([a[2], b[2], d[2]])) / .01) + 2; r, q = np.meshgrid(np.linspace(0, 1, k), np.linspace(0, 1, k)); o = r + q <= 1; r, q = r[o], q[o]
    v = a * r[:, None] + b * q[:, None] + d * (1 - r - q)[:, None]; np.maximum.at(h, (np.minimum(R - 1, ((v[:, 2] - z0) / (z1 - z0) * R).astype(int)), np.minimum(R - 1, ((v[:, 0] - x0) / (x1 - x0) * R).astype(int))), v[:, 1])
nx, nz = 5, 9; H = [[round(float(np.percentile(h[max(0, int(i * R / (nz - 1)) - 5):int(i * R / (nz - 1)) + 6, max(0, int(j * R / (nx - 1)) - 5):int(j * R / (nx - 1)) + 6], 60)), 2) for j in range(nx)] for i in range(nz)]
print('car box', [round(float(v), 3) for v in (x0, x1, z0, z1)], 'heights', json.dumps(H))
P, N, U, I = obj(os.path.join(DL, 'x_sand', 'sandbag_model.obj'), .01); s = 0.62 / np.ptp(P[:, 2]); ctr = (P.max(0) + P.min(0)) / 2; ctr[1] = P[:, 1].min(); P = (P - ctr) * s; print('sandbag size', np.ptp(P, 0))
c = lin(load(os.path.join(DL, 'x_sand', 'sandbag_diffuse.png'))); c = c * (lin([.72, .62, .46]) / c.reshape(-1, 3).mean(0)); meshes.append(('sandbag', P, N, U, I, webp(enc(c), (256, 256)), webp(load(os.path.join(DL, 'x_sand', 'sandbag_normal.png')), (256, 256))))
P, N, U, I = obj(os.path.join(DL, 'x_palm', 'palm_tree.obj'), .02); c = load(os.path.join(DL, 'x_palm', 'diffus.tga'), 'RGBA'); P[:, 1] -= P[:, 1].min(); print('palm size', np.ptp(P, 0), 'alpha', c[..., 3].mean())
a = c[..., 3:]; rgb = np.asarray(Image.fromarray((c[..., :3] * 255).astype(np.uint8)), np.float32) / 255; body = lin(rgb) * np.array([2.0, 1.9, 1.7])
fill = np.where(a > .5, body, 0); w = (a > .5).astype(np.float32)
for _ in range(24):   # bleed the leaf colour under the transparent texels (no dark fringe in the mipmaps)
    s2 = sum(np.roll(fill * w, d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); w2 = sum(np.roll(w, d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); new = (w == 0) & (w2 > 0); fill = np.where(new, s2 / np.maximum(w2, 1e-6), fill); w = np.where(new, 1, w)
meshes.append(('palm', P, N, U, I, webp(np.concatenate([enc(fill), a], -1), (1024, 1024)), webp(load(os.path.join(DL, 'x_palm', 'normal.tga')), (512, 512))))

J = {'asset': {'version': '2.0'}, 'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}], 'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [], 'accessors': [], 'bufferViews': [], 'buffers': []}; blob = bytearray()
def view(b, target=None):
    while len(blob) % 4: blob.append(0)
    J['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})}); blob.extend(b); return len(J['bufferViews']) - 1
def accessor(a, kind, comp, target, mm=False):
    J['accessors'].append({'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {})}); return len(J['accessors']) - 1
for k, (name, P, N, U, I, d, n) in enumerate(meshes):
    for b in (d, n): J['images'].append({'bufferView': view(b), 'mimeType': 'image/webp'}); J['textures'].append({'extensions': {'EXT_texture_webp': {'source': len(J['images']) - 1}}})
    J['materials'].append({'name': name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 2 * k}, 'metallicFactor': 0}, 'normalTexture': {'index': 2 * k + 1}})
    ix = I.astype(np.uint16) if len(P) < 65536 else I
    J['meshes'].append({'name': name, 'primitives': [{'attributes': {'POSITION': accessor(P.astype(np.float32), 'VEC3', 5126, 34962, True), 'NORMAL': accessor(N.astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(U.astype(np.float32), 'VEC2', 5126, 34962)}, 'indices': accessor(ix, 'SCALAR', 5123 if ix.dtype == np.uint16 else 5125, 34963), 'material': k}]}); J['nodes'].append({'name': name, 'mesh': k})
    print(name, len(P), 'verts', len(I) // 3, 'tris', len(d) // 1024, '+', len(n) // 1024, 'KB', 'box', np.round(P.min(0), 2), np.round(P.max(0), 2))
while len(blob) % 4: blob.append(0)
J['buffers'].append({'byteLength': len(blob)}); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)); print('props.glb', os.path.getsize(OUT) // 1024, 'KB')
