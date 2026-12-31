"""Packs a map made by bsp-to-obj.py into the files the game loads (see public/shared/map-mesh.js and public/js/world2.js).

    python -I tools/bake-map.py <folder of bsp-to-obj.py> <map name> <output folder>
    then MAP=<id> node tools/bake-nav.mjs; for a new map, or new roofs, also trim-roofs.mjs and this once more

    solid.bin   triangles that stop bodies and bullets (metres), with their kind of surface
    view.bin    what is drawn: one indexed mesh for the map (the roofs last), one for the models placed in it
    tiles.webp  the map's textures, 256 x 256 each, and props.webp, those of the models, 512 x 512
    light.webp  the baked light (its sun part is added by bake-sun.mjs, from luxels.f32)
    map.json    spawns, zones, ladders in metres, texture tables
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image

src, name, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
INCH, SIZE = 0.0254, 144
# What is special about each map (named by the output folder)
MAPS = {
    'mirage': {
        'mid': (500, 100), 'floor': 88,       # map units: the middle of the 144 m grid, the lowest street
        'rules': [
            ('wood', ('wood', 'plywood', 'crat', 'box', 'prodibeam', 'd2door', 'doort', 'shelf', 'cxdrd', 'cxbooksa', 'miwoodmtrim', 'plywood', 'hwwall', 'benchside', 'maniak', 'divan', 'sopa', 'cart', 'de_mdoor', 'pi_art', 'gob')),
            ('metal', ('metal', 'mtl', 'rats_', 'barrel', 'pi_grnmetal', 'tv', 'light_big', 'fence', 'wire', 'zmah', 'gmdu', 'cg_buildfnc', 'babfl', 'van', 'apc')),
            ('glass', ('glass', 'b_break')), ('cloth', ('tarp', 'csgodust182', 'csgodust230')),
            ('tile', ('cxmarble', 'cxmrbla', 'pi_floorst', 'tilefloor', 'marble')),
            ('sand', ('dirt', 'sand', 'mground')),
        ],
        'stones': ('de_mfence01',),   # (a stone trim)
        # the sheets over the hole in the Ladder Room, the shutter of the Market window, the boards between the top of the Underpass ladder and
        # the Window room (they wear the sheets' texture)
        'breaks': {'func_breakable_6': 'metal', 'func_breakable_2': 'wood', 'func_breakable_1': 'wood'}, 'made_of': {'func_breakable_1': 'wood'},
        # both ladders, the window of Market both ways once its shutter is shot, and the hole above the Window room, crouched, down onto its floor
        'hops': [
            {'kind': 'ladder', 'from': [87.45, 98, 5.08], 'to': [88, 96.4, 8.33], 'dir': [1, 0], 'top': 9.144, 'cost': 14},
            {'kind': 'ladder', 'from': [59.1, 52.8, 5.08], 'to': [56.8, 53, 7.82], 'dir': [0, 1], 'top': 8.534, 'cost': 14},
            {'kind': 'jump', 'from': [35.6, 57.2, 5.08], 'to': [35.6, 53.2, 5.08], 'dir': [0, -1], 'run': 0.8, 'part': 2, 'cost': 3},
            {'kind': 'jump', 'from': [35.6, 52.4, 5.08], 'to': [35.6, 56.6, 5.08], 'dir': [0, 1], 'run': 0.95, 'part': 2, 'cost': 3},
            {'kind': 'drop', 'from': [54.75, 57.9, 7.92], 'to': [54.75, 60.6, 5.08], 'dir': [0, 1], 'part': 3, 'cost': 5},
        ],
        'fences': ('func_illusionary_12',),   # the iron fence between Palace Alley and T Ramp
        'grass': ('cut_kano_grass1b',),
        'rods': ('mtl054',),                  # the railing at the end of Catwalk
        'open': ('hidden_12', 'hidden_18'),   # (illusionary)
        'boxes': ('hidden_13',),              # the box in the shape of the van
        'roofs': (14, 19, 123, 118), 'roof': 'cxmarblec',
    },
}
MAP = {'stones': (), 'breaks': {}, 'made_of': {}, 'hops': [], 'fences': (), 'grass': (), 'rods': (), 'open': (), 'boxes': (), **MAPS[out.name]}
MID, FLOOR = MAP['mid'], MAP['floor']
def metres(p): return [SIZE / 2 + (p[0] - MID[0]) * INCH, (p[2] - FLOOR) * INCH, SIZE / 2 - (p[1] - MID[1]) * INCH]

# kinds of surface (map-mesh.js KINDS)
STONE, TILE, WOOD, METAL, SAND, GLASS, CLOTH, ROOF = range(8)
NAMES = ('stone', 'tile', 'wood', 'metal', 'sand', 'glass', 'cloth', 'roof')
RULES = [(NAMES.index(kind), words) for kind, words in MAP['rules']]
def surface(m):
    if m.startswith(MAP['stones']): return STONE
    for kind, words in RULES:
        if any(w in m for w in words): return kind
    return STONE
LOWEST = 4    # a new roof lies as high as the lowest of the walls around it; so many cells of them (an eighth of a metre each) may be lower still
BREAKS = list(MAP['breaks'])   # what a shot or a blast takes away until the next round, numbered from 1, and what it is made of
GRATE = 0.4      # more holes than this in a texture: bullets and eyes go through, bodies do not
NOT_SOLID = ('func_illusionary',)
FENCES, PASS = MAP['fences'], MAP['grass']   # but these stop bodies; and these textures stop nothing
RODS = MAP['rods']   # pieces of these made of nothing but strips under 20 cm wide are a frame of pipes: as a grille

points, uvs, faces, group, material = [], [], [], '', ''
for line in open(src / f'{name}.obj'):
    a = line.split()
    if a[0] == 'v': points.append(metres([float(v) for v in a[1:]]))
    elif a[0] == 'vt': uvs.append((float(a[1]), float(a[2])))
    elif a[0] == 'g': group = a[1]
    elif a[0] == 'usemtl': material = a[1]
    elif a[0] == 'f': faces.append((group, material, [tuple(int(v) - 1 for v in r.split('/')) for r in a[1:]]))
light = np.fromfile(src / 'light.bin', '<f4').reshape(-1, 2)
info = json.loads((src / 'map.json').read_text())
P = np.array(points)

holes = {}
def image(m):
    im = Image.open(src / 'textures' / f'{m}.png'); holes[m] = 0 if im.mode != 'RGBA' else float((np.asarray(im)[..., 3] == 0).mean()); return im
used = {m for g, m, _ in faces if not g.startswith('hidden')}
layers = {'tiles': sorted({m for g, m, _ in faces if not g.startswith(('prop', 'hidden'))}), 'props': sorted({m for g, m, _ in faces if g.startswith('prop')})}
sheets = {}
for sheet, cell in (('tiles', 256), ('props', 512)):
    names = layers[sheet]; cols = 16 if cell == 256 else 4; rows = math.ceil(len(names) / cols)
    rgb = np.zeros((rows * cell, cols * cell, 4), np.uint8)
    for i, m in enumerate(names):
        im = image(m).convert('RGBA')
        a = np.asarray(im.convert('RGB').resize((cell, cell), Image.LANCZOS)); k = np.asarray(im.getchannel('A').resize((cell, cell), Image.LANCZOS))
        rgb[i // cols * cell:(i // cols + 1) * cell, i % cols * cell:(i % cols + 1) * cell] = np.dstack([a, k])
    # colour and holes in two pictures: a browser spoils the colour of see-through dots when it hands them out
    Image.fromarray(rgb[..., :3]).save(out / f'{sheet}.webp', quality=88, method=6)
    Image.fromarray(rgb[..., 3]).save(out / f'{sheet}_a.webp', lossless=True, method=6)
    sheets[sheet] = {'cell': cell, 'cols': cols, 'names': names, 'cut': [i for i, m in enumerate(names) if holes[m] > 0.02], 'mean': [[round(float(v), 1) for v in np.asarray(image(m).convert('RGB').resize((1, 1), Image.BOX))[0, 0]] for m in names]}

def normal(ix):
    p = P[ix]; n = np.zeros(3)
    for k in range(2, len(ix)): n += np.cross(p[k - 1] - p[0], p[k] - p[0])
    l = np.linalg.norm(n); return n / l if l > 1e-9 else None

# --- solid
def frames():   # the faces of the RODS pieces (faces that share corners)
    own = [i for i, (g, m, _) in enumerate(faces) if m in RODS and g == 'world']; up = {}
    key = lambda r: tuple(np.round(P[r[0]], 3))
    def top(a):
        while up.setdefault(a, a) != a: a = up[a]
        return a
    for i in own:
        for r in faces[i][2][1:]: up[top(key(r))] = top(key(faces[i][2][0]))
    def width(i):
        p = P[[r[0] for r in faces[i][2]]]; p = p - p.mean(0); w = p @ np.linalg.svd(p)[2].T; return np.ptp(w, 0)[1]
    broad = {top(key(faces[i][2][0])) for i in own if width(i) > 0.2}
    return {i for i in own if top(key(faces[i][2][0])) not in broad}
rods = frames(); print('faces of pipe frames', len(rods))
tris, kinds, parts = [], [], []
part = lambda g: BREAKS.index(g) + 1 if g in BREAKS else 0
corner = 0; view = {'tiles': [], 'props': []}
index = {s: {m: i for i, m in enumerate(layers[s])} for s in layers}
for at, (g, m, refs) in enumerate(faces):
    lm = light[corner:corner + len(refs)]; corner += len(refs)
    ix = [r[0] for r in refs]; n = normal(ix)
    if n is None: continue
    hidden = g.startswith('hidden')
    if not hidden: view['props' if g.startswith('prop') else 'tiles'].append((m, refs, n, lm, g))
    if g.startswith('prop') or m in PASS or g.startswith(NOT_SOLID) and g not in FENCES or g in MAP['open']: continue
    through = hidden and g not in MAP['boxes'] or not hidden and holes[m] > GRATE or at in rods
    kind = (NAMES.index(MAP['made_of'][g]) if g in MAP['made_of'] else surface(m)) | (128 if through else 0)
    for k in range(2, len(ix)):
        t = P[[ix[0], ix[k - 1], ix[k]]]
        if np.linalg.norm(np.cross(t[1] - t[0], t[2] - t[0])) > 1e-6: tris.append(t); kinds.append(kind); parts.append(part(g))
def pack(path, meta, arrays):   # u32 length of the header, the header (json), then the arrays, each on a 4-byte boundary
    body, at = b'', 0
    for key, a in arrays.items():
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); meta.setdefault('arrays', {})[key] = [a.dtype.str[1:], at, a.size]; body += b; at += len(b)
    head = json.dumps(meta, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    path.write_bytes(len(head).to_bytes(4, 'little') + head + body); return round(path.stat().st_size / 1e6, 2)
# --- roofs: the map has none where no player can look: the top of a house is a hole, or shows the rooms below. Seen from straight above, such
# a place shows no face that looks up. A ceiling there gets a roof right on it. A hole gets one flat roof, cut along the walls around it and
# as high as the lowest of them: no edge of it stands above a wall. The walls around that go up further get a back. Where the hole runs on
# out of the map there is nothing to see: only a lid that stops grenades.
def roofs():
    C, HOUSE, GAP, BACK, JUMP = 0.125, 6.5, 8, 2.5, 2.5; x0, z0, x1, z1 = MAP['roofs']   # (HOUSE: crates and garden walls carry no roof)
    W, H = int((x1 - x0) / C), int((z1 - z0) / C); top = np.full((H, W), -9.0); up = np.zeros((H, W), bool); wall = np.full((H, W), -9.0); foot = np.full((H, W), 99.0); floor = np.full((H, W), -9.0)   # (foot: how far down the walls there reach, floor: the highest one, under a ceiling too)
    cx = x0 + (np.arange(W) + .5) * C; cz = z0 + (np.arange(H) + .5) * C
    cell = lambda x, z: (int((z - z0) / C), int((x - x0) / C)); inside = lambda i, j: 0 <= i < H and 0 <= j < W
    sides, ceilings, floors = [], [], []   # walls: [row of view, its line on the ground (a, b), its cells]
    for row in view['tiles']:
        m, refs, n, lm, g = row
        if holes[m] > 0.02 or g.startswith(NOT_SOLID): continue
        p = P[[r[0] for r in refs]]
        if abs(n[1]) < 0.3:
            if not HOUSE < p[:, 1].max() < 25: continue
            at = set()
            for a, b in zip(p, np.roll(p, -1, 0)):
                k = max(2, int(math.hypot(b[0] - a[0], b[2] - a[2]) / 0.03) + 1)
                for q in a + (b - a) * np.linspace(0, 1, k)[:, None]:
                    c = cell(q[0], q[2])
                    if inside(*c): wall[c] = max(wall[c], q[1]); foot[c] = min(foot[c], q[1]); at.add(c)
            u = np.array([-n[2], n[0]]); s = p[:, [0, 2]] @ u; sides.append((row, p[s.argmin()][[0, 2]], p[s.argmax()][[0, 2]], at)); continue
        if n[1] < 0: ceilings.append((row, p))
        else: floors.append(p)
        for k in range(2, len(p)):
            a, b, c = p[0], p[k - 1], p[k]; d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(d) < 1e-9: continue
            q = np.array([a, b, c]); j0, j1 = np.searchsorted(cx, [q[:, 0].min(), q[:, 0].max()]); i0, i1 = np.searchsorted(cz, [q[:, 2].min(), q[:, 2].max()])
            if j0 >= j1 or i0 >= i1: continue
            X, Z = np.meshgrid(cx[j0:j1], cz[i0:i1]); u = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / d; v = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / d
            y = u * a[1] + v * b[1] + (1 - u - v) * c[1]; hit = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
            if n[1] > 0: floor[i0:i1, j0:j1][hit] = np.maximum(floor[i0:i1, j0:j1], y)[hit]
            hit &= y > top[i0:i1, j0:j1]
            top[i0:i1, j0:j1][hit] = y[hit]; up[i0:i1, j0:j1][hit] = n[1] > 0
    lit = np.asarray(Image.open(src / 'light.png').convert('L')).astype(float); bright = lambda l: lit[min(lit.shape[0] - 1, int(l[1] * lit.shape[0])), min(lit.shape[1] - 1, int(l[0] * lit.shape[1]))]
    sun = max((l for m, refs, n, lm, g in view['tiles'] if n[1] > 0.9 for l in lm if l[0] >= 0), key=bright)
    rows, more = [], []
    def face(m, corners, n, lm, uv):
        ids = []
        for q, t in zip(corners, uv): uvs.append(tuple(t)); more.append(tuple(q)); ids.append((len(P) + len(more) - 1, len(uvs) - 1))
        q = np.array(corners, float) - corners[0]
        if np.cross(q, np.roll(q, -1, 0)).sum(0) @ n < 0: ids.reverse(); lm = lm[::-1]
        rows.append((m, ids, np.array(n, float), list(lm), 'roof'))
    flat = lambda corners, n: face(MAP['roof'], corners, n, [sun] * len(corners), [(q[0] / 2.6, q[2] / 2.6) for q in corners])
    over = np.full((H, W), -9.0)   # how high the new roof is
    # the holes, each between its own walls and ceilings
    roofed = ~up & (top > HOUSE); hole = ~up & ~roofed & (wall < HOUSE)
    # what lies out of the map: everything a disk of two metres can roll to from the edge of the grid (a narrower gap in a wall lets nothing in)
    def grown(a, r): a = np.pad(a, r); return np.logical_or.reduce([np.roll(a, (i, j), (0, 1)) for i in range(-r, r + 1) for j in range(-r, r + 1) if i * i + j * j <= r * r])[r:-r, r:-r]
    room = ~grown(~hole, GAP); reach = np.zeros((H, W), bool); reach[[0, -1]] = room[[0, -1]]; reach[:, [0, -1]] |= room[:, [0, -1]]
    while True:
        next_ = reach.copy()
        for a, r in ((next_, room), (next_[::-1], room[::-1]), (next_.T, room.T), (next_.T[::-1], room.T[::-1])):
            for i in range(1, len(a)): a[i] |= a[i - 1] & r[i]
        if (next_ == reach).all(): break
        reach = next_
    outside = grown(reach, GAP) & hole
    lab = np.where(hole, 0, -1); bare = np.zeros((H, W), bool); spots = []
    for i, j in np.argwhere(lab == 0):
        if lab[i, j]: continue
        lab[i, j] = len(spots) + 1; spot = [(i, j)]; edge = {}; free = False
        for a, b in spot:
            for c in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if not inside(*c): free = True   # (out of the map)
                elif hole[c] and outside[c] != outside[i, j]: edge.setdefault(c, 99.0)
                elif lab[c] == 0: lab[c] = len(spots) + 1; spot.append(c)
                elif wall[c] >= HOUSE: edge[c] = wall[c]
                elif roofed[c]: edge[c] = top[c]
                elif up[c]: edge[c] = top[c] if top[c] > HOUSE else 98.0; bare[c] = True   # (a roof of the map itself)
        free = free or bool(outside[i, j]) or len(spot) * C * C < 2 and any(v == 99 for v in edge.values()); spots.append((spot, edge, free))
    # the ceilings (they stop grenades themselves)
    rims, drawn = [], []
    def rim(p):
        for a, b in zip(p, np.roll(p, -1, 0)):
            n = max(2, int(math.dist(a, b) / 0.03)); rims.append((None, a[[0, 2]], b[[0, 2]], {cell(q[0], q[2]) for q in a + (b - a) * np.linspace(0, 1, n)[:, None]}))
    for row, p in ceilings:
        c = p.mean(0); seen = False
        for q in [c, *(c + (p - c) * 0.8)]:
            at = cell(q[0], q[2]); seen = seen or inside(*at) and not up[at] and q[1] > top[at] - 0.03 and (q[1] > HOUSE or lab[at] > 0 and spots[lab[at] - 1][2])
        if not seen: continue
        flat([(x, y + 0.02, z) for x, y, z in p], -row[2]); drawn.append((p, row[2]))
        if p[:, 1].max() > HOUSE: rim(p)
    for p in floors:
        i0, j0 = cell(p[:, 0].min(), p[:, 2].min()); i1, j1 = cell(p[:, 0].max(), p[:, 2].max())
        if bare[max(0, i0 - 1):i1 + 2, max(0, j0 - 1):j1 + 2].any(): rim(p)
    over[roofed] = top[roofed]; walls = sides; sides = sides + rims
    near = {}
    for k, s in enumerate(sides):
        for c in s[3]: near.setdefault(c, []).append(k)
    high, meet = {}, {}   # how high each roof is; where two of them meet at a wall that does not reach down to the lower one: both that low
    for number, (spot, edge, free) in enumerate(spots, 1):
        y = sorted(v for v in edge.values() if v < 98)
        if y and len(spot) >= 16: high[number] = float(y[min(LOWEST, len(y) // 4)]) - 0.02
        for i, j in edge if not free else ():
            for n in {int(n) for n in lab[max(0, i - 1):i + 2, max(0, j - 1):j + 2].flat if n > 0 and n != number and not spots[n - 1][2]}: meet.setdefault((number, n), []).append(float(foot[i, j]))
    while True:
        low = {a: high[b] for (a, b), feet in meet.items() if a in high and b in high and high[a] > high[b] + 0.05 and sum(y > high[b] + 0.3 for y in feet) > LOWEST}
        if not low: break
        high.update(low)
    holed, solid, lids = 0, [], []
    by_wall = np.pad(wall >= HOUSE, 48)
    for ax in (0, 1): c = np.cumsum(by_wall, ax); by_wall = np.roll(c, -48, ax) - np.roll(c, 48, ax) > 0
    by_wall = by_wall[48:-48, 48:-48]
    for number, (spot, edge, free) in enumerate(spots, 1):
        if number not in high: continue
        at = np.array(spot); y = high[number]
        if free:
            left = (lab == number) & by_wall   # (no further than 6 m from a wall)
            for i, j in np.argwhere(left):
                if not left[i, j]: continue
                j1 = j
                while j1 < W and left[i, j1]: j1 += 1
                i1 = i + 1
                while i1 < H and left[i1, j:j1].all(): i1 += 1
                left[i:i1, j:j1] = False; a, b, c, d = x0 + j * C, z0 + i * C, x0 + j1 * C, z0 + i1 * C; lids.append([(a, y, b), (c, y, b), (c, y, d), (a, y, d)])
            continue
        over[at[:, 0], at[:, 1]] = y; holed += len(spot) * C * C
        around = sorted({k for i, j in edge for k in near.get((i, j), ())}); L = np.array([[*sides[k][1], *sides[k][2]] for k in around])
        gaps = [(x0 + max(j, b) * C, z0 + i * C, x0 + max(j, b) * C, z0 + (i + 1) * C) for i, j in spot for b in (j - 1, j + 1) if inside(i, b) and edge.get((i, b)) == 99]
        if gaps: L = np.vstack([L, gaps])
        L = L[np.abs(L[:, 3] - L[:, 1]) > 1e-4]; L = np.where((L[:, 3] > L[:, 1])[:, None], L, L[:, [2, 3, 0, 1]])   # (x, z of the lower end, then of the upper)
        L = np.unique(L.round(3), axis=0)
        lo, hi = z0 + at[:, 0].min() * C - C, z0 + at[:, 0].max() * C + 2 * C; cuts = {lo, hi, *L[:, 1], *L[:, 3]}
        ends = np.array([[*sides[k][1], *sides[k][2]] for k in around]); cuts |= {*ends[:, 1], *ends[:, 3]} | {z0 + max(i, a) * C for i, j in spot for a in (i - 1, i + 1) if edge.get((a, j)) == 99}
        d = L[:, 2:] - L[:, :2]
        for k in range(len(L)):   # (where two walls cross)
            e = L[:, :2] - L[k, :2]; det = d[k, 0] * d[:, 1] - d[k, 1] * d[:, 0]; ok = np.abs(det) > 1e-6
            t = np.where(ok, (e[:, 0] * d[:, 1] - e[:, 1] * d[:, 0]) / np.where(ok, det, 1), -1); u = np.where(ok, (e[:, 0] * d[k, 1] - e[:, 1] * d[k, 0]) / np.where(ok, det, 1), -1)
            cuts |= set(L[k, 1] + t[(t > 0) & (t < 1) & (u > 0) & (u < 1)] * d[k, 1])
        cuts = sorted(c for c in cuts if lo <= c <= hi); cuts = [c for k, c in enumerate(cuts) if not k or c - cuts[k - 1] > 2e-3]
        X = lambda k, z: L[k, 0] + (z - L[k, 1]) / (L[k, 3] - L[k, 1]) * (L[k, 2] - L[k, 0])
        open_ = {}   # bands of the hole between the same two walls: (left, right) -> where it began
        def close(k, z): a, b = k; s = open_.pop(k); flatten.append((a, b, s, z))
        flatten = []
        for a, b in zip(cuts, cuts[1:]):
            mid = (a + b) / 2; cross = [k for k in range(len(L)) if L[k, 1] <= mid <= L[k, 3]]; cross.sort(key=lambda k: X(k, mid)); now = set()
            i = int((mid - z0) / C)
            for l, r in zip(cross, cross[1:]):
                xl, xr = X(l, mid), X(r, mid)
                if xr - xl < 0.01: continue
                own = [lab[i, j] for j in {int((x - x0) / C) for x in np.linspace(xl, xr, max(3, int((xr - xl) / 0.06)))} if inside(i, j) and lab[i, j] > 0]
                own = own or [lab[c] for x in (xl, xr) for e in (-1, 0, 1) for f in (-1, 0, 1) if inside(*(c := (i + e, int(((xl + xr) / 2 - x0) / C) + f))) and lab[c] > 0 and b - a < C]   # (a band thinner than a cell)
                if own and max(set(own), key=own.count) == number: now.add((l, r))
            for k in [k for k in open_ if k not in now]: close(k, a)
            for k in now: open_.setdefault(k, a)
        for k in list(open_): close(k, cuts[-1])
        for l, r, a, b in flatten:
            q = [(X(l, a), y, a), (X(r, a), y, a), (X(r, b), y, b), (X(l, b), y, b)]; q = [c for k, c in enumerate(q) if math.dist(c, q[k - 1]) > 1e-3]
            if len(q) > 2: solid.append((q, len(rows))); flat(q, (0, 1, 0))
    # nobody walks on these roofs, and who steps onto one falls through it and out of the map: where a wall before one is low enough to jump
    # over, a fence that stops only bodies
    base = np.full((H, W), -9.0)
    for number, (spot, _, free) in enumerate(spots, 1):
        if number in high: base[tuple(np.transpose(spot))] = high[number]
    base[~by_wall] = -9; fences = []
    for ax in (0, 1):   # (the highest floor within 3 m)
        for r in (1, 2, 4, 8, 9): floor = np.maximum(floor, np.maximum(np.roll(floor, r, ax), np.roll(floor, -r, ax)))
    for di, dj in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        after = np.roll(base, (-di, -dj), (0, 1)); before = np.maximum.reduce([np.roll(wall, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1)])
        need = (base < 0) & (after > 0) & (np.maximum(before, after) < floor + JUMP); need[[0, -1]] = need[:, [0, -1]] = False
        for i, j in np.argwhere(need):
            if not need[i, j]: continue
            k = 1; go = (1, 0) if dj else (0, 1)
            while need[i + k * go[0], j + k * go[1]] and after[i + k * go[0], j + k * go[1]] == after[i, j]: need[i + k * go[0], j + k * go[1]] = False; k += 1
            y = after[i, j] - 0.1; a = (x0 + (j + max(dj, 0)) * C, z0 + (i + max(di, 0)) * C); b = (a[0] + (k * C if di else 0), a[1] + (k * C if dj else 0))
            fences.append([(a[0], y, a[1]), (b[0], y, b[1]), (b[0], y + 6, b[1]), (a[0], y + 6, a[1])])
    # the backs of the walls above the new roofs
    backs = 0   # (a little inside: another wall may stand right behind)
    for row, a, b, at in walls:
        m, refs, n, lm, g = row; p = P[[r[0] for r in refs]]; l = math.dist(a, b); lows = []
        for t in np.linspace(0, 1, max(2, int(l / 0.25)) + 1)[1:-1] if l > 0.05 else ():
            for off in (0.08, 0.16, 0.24):
                c = cell(a[0] + (b[0] - a[0]) * t - n[0] * off, a[1] + (b[1] - a[1]) * t - n[2] * off)
                if inside(*c) and over[c] > 0: lows.append(over[c]); break
                if inside(*c) and up[c]: break
        if not lows or p[:, 1].max() - min(lows) < 0.05: continue
        if p[:, 1].max() - min(lows) > BACK and not any(inside(*c) and over[c] > min(lows) + 0.5 for t in (0.2, 0.5, 0.8) for off in (0.1, 0.25) for c in [cell(a[0] + (b[0] - a[0]) * t + n[0] * off, a[1] + (b[1] - a[1]) * t + n[2] * off)]): continue   # (no room behind it: a tall front, which would be a wall in the air)
        low = min(lows) - 0.05; q = [np.array([*p[k], *uvs[refs[k][1]], *lm[k]]) for k in range(len(refs))]; cut = []
        for c, d in zip(q, q[1:] + q[:1]):
            if c[1] >= low: cut.append(c)
            if (c[1] < low) != (d[1] < low): cut.append(c + (d - c) * (low - c[1]) / (d[1] - c[1]))
        if len(cut) > 2: backs += 1; face(m, [c[:3] + n * 0.03 for c in cut], -n, [tuple(c[5:7]) for c in cut], [c[3:5] for c in cut])
    # a roof on a ceiling that ends a little above the next one, where the map has no wall
    shut = 0
    for p, n in drawn:
        c = p.mean(0)
        for a, b in zip(p, np.roll(p, -1, 0)):
            l = math.hypot(b[0] - a[0], b[2] - a[2])
            if l < 0.05: continue
            o = np.array([b[2] - a[2], 0, a[0] - b[0]]) / l; o = o if o @ (a - c) > 0 else -o; steps = max(1, round(l / 0.25)); low = []
            for t in (np.arange(steps) + 0.5) / steps:
                q = a + (b - a) * t; at = [cell(q[0] + o[0] * d, q[2] + o[2] * d) for d in (0.02, 0.2)]
                y = over[at[1]] if all(inside(*e) for e in at) else -9; low.append(y if max(0, q[1] - BACK) < y < q[1] - 0.1 and not (wall[at[0]] > q[1] - 0.1 and foot[at[0]] < y + 0.1) else 0)
            i = 0
            while i < steps:
                j = i
                while j < steps and abs(low[j] - low[i]) < 0.01: j += 1
                if low[i]:
                    u, v = a + (b - a) * (i / steps), a + (b - a) * (j / steps); shut += 1
                    q = [(u[0], low[i] - 0.05, u[2]), (v[0], low[i] - 0.05, v[2]), (v[0], v[1] + 0.02, v[2]), (u[0], u[1] + 0.02, u[2])]
                    face(MAP['roof'], q, o, [sun] * 4, [((r[0] * o[2] - r[2] * o[0]) / 2.6, r[1] / 2.6) for r in q])
                i = j
    # tools/trim-roofs.mjs lists the faces that a player would see
    file = src / 'roofs-trim.json'; seen = np.array(json.loads(file.read_text()) if file.exists() else []).reshape(-1, 3); at = np.array(more)
    def shows(row):
        q = at[[r[0] - len(P) for r in row[1]]]; return any((np.abs(seen - q[[0, k - 1, k]].mean(0)).max(1) < 0.004).any() for k in range(2, len(q)))
    slim = lambda q: np.ptp(np.array(q), 0)[[0, 2]].min() < 0.3; solid = [q for q, i in solid if not (slim(q) and len(seen) and shows(rows[i]))]
    if len(seen): whole = len(rows); rows = [r for r in rows if not shows(r)]; print('faces left out:', whole - len(rows))
    else: print('no faces left out yet: run bake-nav.mjs and trim-roofs.mjs, then this again')
    print('roofs: on ceilings', round(roofed.sum() * C * C), 'and over holes', round(holed), 'square metres,', len(solid), 'faces over holes,', backs, 'backs of walls,', shut, 'steps,', len(rows), 'in all,', len(lids), 'lids,', len(fences), 'fences')
    return rows, np.array(more), solid + lids, fences
roof, more, lids, fences = roofs(); P = np.vstack([P, more])
for t, kind in [(t, ROOF) for t in lids] + [(t, ROOF | 128) for t in fences]:   # solid too, or a grenade goes through them and out of the map; a kind of their own: no floor to walk on
    for k in range(2, len(t)): tris.append(np.array([t[0], t[k - 1], t[k]])); kinds.append(kind); parts.append(0)

tris = np.array(tris, '<f4')
print('solid.bin', len(tris), 'triangles', pack(out / 'solid.bin', {}, {'tri': tris.reshape(-1), 'kind': np.array(kinds, 'u1'), 'part': np.array(parts, 'u1')}), 'MB')

# --- view
def mesh(rows, sheet):
    keys, pos, nor, uv, lit, idx = {}, [], [], [], [], []
    runs = []   # where the indices of the things that break lie: [thing, first, count]
    for m, refs, n, lm, g in rows:
        layer = index[sheet][m]; here = []
        q = tuple(np.round(n * 127).astype(int)); sway = 0
        # keep the texture coordinates near zero (they are drawn with less precision than they are stored)
        shift = np.floor(np.array([uvs[t] for _, t in refs]).mean(0))
        for (v, t), l in zip(refs, lm):
            u = uvs[t]; key = (v, t, q, layer, float(l[0]), float(l[1]), tuple(shift))
            if key not in keys:
                keys[key] = len(pos); pos.append(P[v]); nor.append((*q, layer)); uv.append((u[0] - shift[0], u[1] - shift[1])); lit.append(l if l[0] >= 0 else (0, 0))
            here.append(keys[key])
        for k in range(2, len(here)): idx += [here[0], here[k - 1], here[k]]
        if part(g): runs.append([part(g), len(idx) - 3 * (len(here) - 2), 3 * (len(here) - 2)])
    breaks[sheet] = runs
    nor = np.array(nor); packed = np.zeros((len(nor), 4), 'u1'); packed[:, :3] = (nor[:, :3] + 128).clip(0, 255); packed[:, 3] = nor[:, 3]
    return {f'{sheet}_pos': np.array(pos, '<f4').reshape(-1), f'{sheet}_nl': packed.reshape(-1), f'{sheet}_uv': np.array(uv, '<f4').reshape(-1),
            f'{sheet}_lm': (np.array(lit) * 65535).round().clip(0, 65535).astype('<u2').reshape(-1), f'{sheet}_idx': np.array(idx, '<u4')}
# see-through faces last: they need another shader
cut = {s: set(sheets[s]['cut']) for s in sheets}
arrays, meta, breaks = {}, {}, {}
for s in ('tiles', 'props'):
    rows = sorted(view[s], key=lambda r: index[s][r[0]] in cut[s]) + (roof if s == 'tiles' else [])
    solid = sum(len(r[1]) - 2 for r in view[s] if index[s][r[0]] not in cut[s])
    arrays.update(mesh(rows, s)); meta[s] = {'solid': solid * 3, 'count': len(arrays[f'{s}_idx']) - (3 * sum(len(r[1]) - 2 for r in roof) if s == 'tiles' else 0), 'breaks': breaks[s]}
print('view.bin', meta, pack(out / 'view.bin', meta, arrays), 'MB')

Image.open(src / 'light.png').save(out / 'light.webp', lossless=True, method=6)
box = lambda b: (lambda a, c: {'x0': round(a[0], 3), 'y0': round(a[1], 3), 'z0': round(c[2], 3), 'x1': round(c[0], 3), 'y1': round(c[1], 3), 'z1': round(a[2], 3)})(metres(b[:3]), metres(b[3:]))
json.dump({'spawns': {t: [[round(v, 3) for v in metres(s['at'])] + [round(math.radians(s['yaw']), 3)] for s in l] for t, l in info['spawns'].items()},
    'sites': [box(z['box']) for z in info['bombsites']], 'buy': [box(z['box']) for z in info['buyzones']], 'ladders': [box(z['box']) for z in info.get('ladders', [])], 'hops': MAP['hops'],
    'breaks': [{**dict(zip(('x0', 'y0', 'z0', 'x1', 'y1', 'z1'), [round(float(v), 3) for v in (*T.min((0, 1)), *T.max((0, 1)))])), 'kind': MAP['breaks'][BREAKS[i]]} for i, T in ((i, tris[np.array(parts) == i + 1]) for i in range(len(BREAKS)))],
    'sun': info['sun'], 'sheets': sheets}, open(out / 'map.json', 'w', newline='\n'), indent=None, separators=(',', ':'))
print('floor range', P[:, 1].min(), P[:, 1].max(), {f.name: round(f.stat().st_size / 1e6, 2) for f in sorted(out.iterdir()) if f.is_file()})
