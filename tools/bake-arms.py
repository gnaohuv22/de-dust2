# Builds public/assets/weapons/arms.glb: the first-person right arm (js/arms.js mirrors it for the left one) from "First Person arms" by
# DJMaesen (CC-BY-4.0, see public/licenses/first-person-arms.txt), with its own 19-bone skeleton and one base colour per team.
# usage: python -I tools/bake-arms.py <first_person_arms.glb>   (needs numpy, Pillow with WebP)
# Space of the result: metres, wrist at the origin, fingers along -Z, index finger up (+Y), palm facing -X. Every bone's Z axis points back
# along the bone, X is the hinge and +X rotation closes the finger (Y = palm side). node.extras: len = bone length, pads = palm-side
# skin points [z, depth] (bone space) that js/arms.js brings into contact with the held object.
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'weapons', 'arms.glb')
SLEEVE = {'T': '#5d4c33', 'CT': '#2a3a52'}   # the team colours of js/viewmodel.js
GLOVE = {'T': (.052, .047, .041), 'CT': (.043, .046, .051)}   # linear, mid tone of the leather
SIZE = 1024
SCALE = .0086   # cm to m, and the hand (broad: 10 cm over the knuckles) down to the size of the guns' grips
SLIM = .9       # the jacket's sleeve is wide: a little narrower, less of the screen covered
LONG = 1.14     # the forearm, along its axis
STRETCH = 2.6   # the upper arm, along its axis: the open end stays behind the camera

raw = open(SRC, 'rb').read(); jn, = struct.unpack_from('<I', raw, 12); G = json.loads(raw[20:20 + jn]); BIN = raw[28 + jn:]
def acc(i):
    a = G['accessors'][i]; v = G['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    r = np.frombuffer(BIN, t, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return r.reshape(-1, k) if k > 1 else r
def image(i):
    v = G['bufferViews'][G['images'][G['textures'][i]['source']]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(BIN[o:o + v['byteLength']])).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
unit = lambda v: v / np.linalg.norm(v)
lin = lambda c: np.asarray(c, np.float32) ** 2.2
enc = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)

# ---- the right arm out of the shared mesh, into the hand's own space
q = G['meshes'][0]['primitives'][0]; at = q['attributes']; names = [G['nodes'][j]['name'] for j in G['skins'][0]['joints']]
bind = np.linalg.inv(acc(G['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)); J = {n.rsplit('_', 1)[0]: k for k, n in enumerate(names)}
P, N, U = (acc(at[k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); W = np.zeros((len(P), len(names))); np.add.at(W, (np.arange(len(P))[:, None].repeat(4, 1), acc(at['JOINTS_0']).astype(int)), acc(at['WEIGHTS_0']))
F = acc(q['indices']).astype(int).reshape(-1, 3); keep = np.where(P[:, 0] < 0)[0]; new = np.full(len(P), -1); new[keep] = np.arange(len(keep)); F = new[F[(new[F] >= 0).all(1)]]; P, N, U, W = P[keep], N[keep], U[keep], W[keep]
pos = lambda n: bind[J[n]][:3, 3]
wrist = pos('R_wrist'); fwd = unit(pos('R_middle1') - wrist); s = pos('R_point1') - pos('R_pink1'); up = unit(s - s @ fwd * fwd)
A = np.stack([np.cross(up, -fwd), up, -fwd])   # rows: the hand's X (back of the hand), Y, Z axes in the source
assert A[0] @ bind[J['R_middle1']][:3, 1] > .5, 'the back of the hand must be +X'
to = lambda v: (np.asarray(v) - wrist) @ A.T * SCALE
P = to(P); N = N @ A.T
def frame(z, x):
    z = unit(z); x = unit(x - x @ z * z); return np.stack([x, np.cross(z, x), z], 1)   # columns
bones = []   # name, parent, position, rotation (columns), extras
def bone(name, parent, p, R, **ex): bones.append([name, parent, np.asarray(p, float), R, ex]); return len(bones) - 1
elbow, shoulder = to(pos('R_elbow')), to(pos('R_arm')); flen, ulen = np.linalg.norm(elbow), np.linalg.norm(shoulder - elbow)
fz, uz = unit(elbow), unit(shoulder - elbow); Rf = frame(fz, np.array([1., 0, 0])); Ru = frame(uz, np.array([1., 0, 0]))
def half(R):   # half way between the hand and the forearm: the wrist's own bone, so that a hard bend stays round
    a = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)); ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (2 * np.sin(a)); a /= 2
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
hand = bone('hand', -1, [0, 0, 0], np.eye(3)); mid = bone('mid', -1, [0, 0, 0], half(Rf)); fore = bone('fore', -1, [0, 0, 0], Rf, len=flen); arm = bone('arm', fore, elbow, Ru, len=ulen * STRETCH)
src = {}   # source joint -> new bone
for n in ('R_wrist', 'R_palm'): src[J[n]] = hand
src[J['R_elbow']] = fore; src[J['R_arm']] = arm
for name, s in (('thumb', 'thumb'), ('index', 'point'), ('middle', 'middle'), ('ring', 'ring'), ('pinky', 'pink')):
    par = hand
    for k in (1, 2, 3):
        b = bind[J[f'R_{s}{k}']]; p = to(b[:3, 3]); z = p - to(pos(f'R_{s}{k + 1}')) if k < 3 else A @ b[:3, 2]
        par = bone(f'{name}{k}', par, p, frame(z, -(A @ b[:3, 0]))); src[J[f'R_{s}{k}']] = par
W2 = np.zeros((len(P), len(bones)))
for j, k in src.items(): W2[:, k] += W[:, j]
W = W2 / W2.sum(1, keepdims=True)
# the wrist: hand -> mid -> forearm over 6 cm along the forearm
t = P @ fz; m = W[:, hand] + W[:, fore]; u = smooth(-.026, .036, t); W[:, hand] = m * np.maximum(0, 1 - 2 * u); W[:, mid] = m * (1 - np.abs(2 * u - 1)); W[:, fore] = m * np.maximum(0, 2 * u - 1)
# narrower sleeve, longer upper arm
e = (P - elbow) @ uz; near_u = (e > 0) & (t > flen - .03); c = np.where(near_u[:, None], elbow + e[:, None] * uz, np.clip(t, 0, flen)[:, None] * fz); k = 1 - (1 - SLIM) * smooth(.0, .05, t); sleeve = t > 0
P = np.where(sleeve[:, None], c + (P - c) * k[:, None], P); e2 = np.maximum(0, (P - elbow) @ uz); P += (e2 * (STRETCH - 1) * W[:, arm])[:, None] * uz
dl = flen * (LONG - 1); P += (dl * np.clip((P @ fz - .03) / (flen - .03), 0, 1))[:, None] * fz; elbow = elbow + dl * fz; flen *= LONG; bones[arm][2] = elbow; bones[fore][4]['len'] = flen
nu = N @ uz; N = np.where((W[:, arm] > .5)[:, None], N - nu[:, None] * uz * (1 - 1 / STRETCH), N); N /= np.linalg.norm(N, axis=1, keepdims=True)
# palm-side skin points of every finger bone, and of the palm itself (hand space)
name1 = lambda b: b[0].endswith('1')
v = P[W[:, hand] + W[:, 4] > .5]; palm = []   # (4: thumb1, the ball of the thumb)
for z in (-.03, -.05, -.07, -.085):
    for y in (-.032, -.016, 0, .016):
        near = v[(np.abs(v[:, 2] - z) < .012) & (np.abs(v[:, 1] - y) < .009)]
        if len(near): palm.append([round(float(np.percentile(near[:, 0], 6)), 5), y, z])
bones[hand][4]['palm'] = palm; print('palm', palm)
for b in bones[4:]:
    k = bones.index(b); v = (P[W[:, k] > .45] - b[2]) @ b[3]; kids = [c for c in bones if c[1] == k]; ln = float(np.linalg.norm(kids[0][2] - b[2])) if kids else float(-v[:, 2].min()); pads = []
    for f in ((.75, .95) if name1(b) else (.2, .5, .8) if kids else (.2, .45, .7, .92)):
        near = v[(np.abs(v[:, 2] + f * ln) < .2 * ln) & (np.abs(v[:, 0]) < .006)]; d = float(np.percentile(near[:, 1], 92)) if len(near) else .008; pads.append([round(-f * ln, 5), round(d, 5)])
    if not kids: pads[-1][1] = round(pads[-1][1] * .7, 5)
    b[4].update(len=ln, pads=pads)

# ---- textures: every UV piece is skin, glove or sleeve
par = np.arange(len(P))
def root(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for a, b, c in F: par[root(b)] = root(a); par[root(c)] = root(a)
piece = np.array([root(a) for a in F[:, 0]]); base, orm, nrm = (np.asarray(image(k), np.float32) / 255 for k in (0, 1, 2)); B = lin(base); lum = B @ np.array([.3, .6, .1], np.float32)
lay = Image.new('L', (SIZE, SIZE), 0); dr = ImageDraw.Draw(lay)
for r in np.unique(piece):
    f = F[piece == r]; uv = U[f].mean(1); px = B[np.clip((uv[:, 1] * SIZE).astype(int), 0, SIZE - 1), np.clip((uv[:, 0] * SIZE).astype(int), 0, SIZE - 1)].mean(0)
    kind = 1 if px[0] > .12 and px[0] > px[2] * 1.6 else 3 if W[f][..., [fore, arm]].sum(-1).mean() > .5 else 2
    print('uv piece', len(f), ['', 'skin', 'glove', 'sleeve'][kind], np.round(px, 3))
    for tri in U[f]: dr.polygon([tuple(p * SIZE) for p in tri], fill=kind)
lay = np.asarray(lay).copy(); full = lay.copy()
for _ in range(90):   # the gutters belong to the nearest piece
    z = full == 0
    if not z.any(): break
    for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): full = np.where((full == 0), np.roll(full, d, ax), full)
mask = lambda k: np.asarray(Image.fromarray(((full == k) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)), np.float32)[..., None] / 255
blur = lambda a, r: np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
ao = orm[..., 0]; skin, glove, slv = mask(1), mask(2), mask(3)
L = np.sqrt(np.clip(lum, 0, 1)); inS = full == 3; inG = full == 2; mS, mG = np.median(L[lay == 3]), np.median(L[lay == 2]); print('median', mS, mG)
fold = np.clip(L / mS, .3, 1.9); shade_s = (.38 + .62 * np.clip(fold, 0, 1.6)) * (.35 + .65 * ao ** 1.4) ; shade_s /= np.median(shade_s[lay == 3])
ny = nrm[..., 1] * 2 - 1; shade_s = np.clip(shade_s * (1 + .10 * ny), .16, 1.7)
seam = np.clip((L - blur(L, 6)) * 6, -.5, .8); shade_g = (.62 + 7.5 * np.clip(L - .02, 0, .16)) * (.45 + .55 * ao) * (1 + seam); shade_g = np.clip(shade_g / np.median(shade_g[lay == 2]), .25, 3)
def colour(team):
    c = B * 1.04 * skin + np.array(GLOVE[team], np.float32) * shade_g[..., None] * glove + lin(hexc(SLEEVE[team])) * shade_s[..., None] * slv; return enc(c)
rough = np.clip(orm[..., 1:2] * .83, 0, 1); R2 = (np.clip(rough * .9, .42, .8) * skin + np.clip(rough * .95, .38, .9) * glove + np.clip(.45 + rough * .55, .6, .97) * slv)
def webp(a, q):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6); return b.getvalue()
images = [webp(colour('T'), 84), webp(colour('CT'), 84), webp(np.concatenate([ao[..., None], R2, np.zeros_like(R2)], -1), 78), webp(nrm, 88)]

# ---- the file
g = {'asset': {'version': '2.0', 'generator': 'tools/bake-arms.py', 'copyright': 'First Person arms by DJMaesen, CC-BY-4.0, https://sketchfab.com/3d-models/first-person-arms-e3c42c05b22944e5839deb8e003f0987 (modified)'},
     'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'skins': [], 'materials': [], 'textures': [], 'images': [], 'accessors': [], 'bufferViews': [], 'buffers': []}; blob = bytearray()
def view(b, target=None):
    while len(blob) % 4: blob.append(0)
    g['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})}); blob.extend(b); return len(g['bufferViews']) - 1
def accessor(a, kind, comp, target=None, mm=False, norm=False):
    g['accessors'].append({'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {}), **({'normalized': True} if norm else {})}); return len(g['accessors']) - 1
def quat(R):
    w = np.sqrt(max(0, 1 + np.trace(R))) / 2
    if w > 1e-3: return [float(v) for v in ((R[2, 1] - R[1, 2]) / (4 * w), (R[0, 2] - R[2, 0]) / (4 * w), (R[1, 0] - R[0, 1]) / (4 * w), w)]
    v, V = np.linalg.eigh(R); return [float(x) for x in V[:, -1]] + [0.]
for i in images: g['images'].append({'bufferView': view(i), 'mimeType': 'image/webp'}); g['textures'].append({'extensions': {'EXT_texture_webp': {'source': len(g['images']) - 1}}})
for k, team in enumerate(('T', 'CT')): g['materials'].append({'name': 'arms_' + team, 'pbrMetallicRoughness': {'baseColorTexture': {'index': k}, 'metallicRoughnessTexture': {'index': 2}, 'metallicFactor': 0}, 'normalTexture': {'index': 3}, 'occlusionTexture': {'index': 2}})
o = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o, 1); w4[w4 < .004] = 0; w4 /= w4.sum(1, keepdims=True); o[w4 == 0] = 0; w8 = np.round(w4 * 255); w8[:, 0] += 255 - w8.sum(1)
g['meshes'].append({'name': 'arm', 'primitives': [{'attributes': {'POSITION': accessor(P.astype(np.float32), 'VEC3', 5126, 34962, True), 'NORMAL': accessor(N.astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(U.astype(np.float32), 'VEC2', 5126, 34962),
    'JOINTS_0': accessor(o.astype(np.uint8), 'VEC4', 5121, 34962), 'WEIGHTS_0': accessor(w8.astype(np.uint8), 'VEC4', 5121, 34962, norm=True)}, 'indices': accessor(F.astype(np.uint16).ravel(), 'SCALAR', 5123, 34963), 'material': 0}]})
ib = []
for name, par_, p, R, ex in bones:
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = p; ib.append(np.linalg.inv(M).T.astype(np.float32).ravel())   # column major
    pr = bones[par_] if par_ >= 0 else None; lp = pr[3].T @ (p - pr[2]) if pr else p; lR = pr[3].T @ R if pr else R
    kids = [i for i, c in enumerate(bones) if c[1] == len(g['nodes'])]
    g['nodes'].append({'name': name, 'translation': [round(float(v), 6) for v in lp], 'rotation': quat(lR), **({'children': kids} if kids else {}), **({'extras': ex} if ex else {})})
g['nodes'].append({'name': 'arm_rig', 'children': [i for i, b in enumerate(bones) if b[1] < 0]})   # the joints' common root (glTF 2.0, 3.7.3.2), no joint itself
g['skins'].append({'joints': list(range(len(bones))), 'skeleton': len(bones), 'inverseBindMatrices': accessor(np.array(ib), 'MAT4', 5126)}); g['nodes'].append({'name': 'arm_mesh', 'mesh': 0, 'skin': 0}); g['scenes'][0]['nodes'] = [len(bones), len(bones) + 1]
while len(blob) % 4: blob.append(0)
g['buffers'].append({'byteLength': len(blob)}); js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
for b in bones: print(b[0], np.round(b[2] * 100, 2), 'len', round(b[4].get('len', 0) * 100, 2), 'pads', b[4].get('pads'))
print('arms.glb', os.path.getsize(OUT) // 1024, 'KB', len(P), 'verts', len(F), 'tris', 'images', [len(i) // 1024 for i in images])
if len(sys.argv) > 2:   # debug: the images as PNG
    for k, n in enumerate(('T', 'CT', 'orm', 'n')): Image.open(io.BytesIO(images[k])).convert('RGB').save(os.path.join(sys.argv[2], f'arms_{n}.png'))
