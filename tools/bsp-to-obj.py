"""Converts a Counter-Strike 1.6 map (GoldSrc BSP v30, textures inside the file) and the models placed in it to the kind of files the game reads.

    python -I tools/bsp-to-obj.py <cstrike folder> <map name> <output folder>

Writes <map>.obj (map units, 1 unit = 1 inch, z up, like de_dust2.obj), <map>.mtl, textures/*.png, light.png (the baked light of all faces),
light.bin (float32: the light.png u, v of every corner, in the order of the obj's f lines; -1, -1 = no baked light) and map.json (spawns, zones,
ladders, counts). Groups in the obj: world, <class>_<n> (a brush entity), hidden_<n> (faces nobody sees but that may block), prop_<model>_<n>.
"""
import collections, json, math, re, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

root, name, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
(out / 'textures').mkdir(parents=True, exist_ok=True)
data = (root / 'maps' / f'{name}.bsp').read_bytes()
if struct.unpack_from('<i', data)[0] != 30: sys.exit('not a GoldSrc BSP (version 30)')
LUMPS = 'entities planes textures vertices visibility nodes texinfo faces lighting clipnodes leaves marks edges surfedges models'.split()
lump = {n: struct.unpack_from('<ii', data, 4 + 8 * i) for i, n in enumerate(LUMPS)}

def records(n, form):
    at, size = lump[n]
    return list(struct.iter_unpack(form, data[at:at + size - size % struct.calcsize(form)]))

vertices, edges, surfedges = records('vertices', '<3f'), records('edges', '<2H'), [r[0] for r in records('surfedges', '<i')]
texinfo, faces, models = records('texinfo', '<8fIi'), records('faces', '<HHiHH4Bi'), records('models', '<9f7i')
light_at, light_size = lump['lighting']
text = data[lump['entities'][0]:sum(lump['entities'])].split(b'\0')[0].decode('latin1')
entities = [dict(re.findall(r'"([^"]*)"\s*"([^"]*)"', block)) for block in re.findall(r'\{([^{}]*)\}', re.sub(r'"[^"]*"', lambda m: m[0].replace('{', '\1').replace('}', '\2'), text))]
entities = [{k: v.replace('\1', '{').replace('\2', '}') for k, v in e.items()} for e in entities]

materials, sizes = {}, {}
def save_texture(material, w, h, pixels, palette, masked):
    rgb = np.frombuffer(palette, np.uint8).reshape(-1, 3)
    index = np.frombuffer(pixels, np.uint8).reshape(h, w)
    image = rgb[np.minimum(index, len(rgb) - 1)]
    if masked:   # the last colour is the hole; give it the average colour of the rest, or its blue shows at the edges
        hole = index == 255
        image = image.copy()
        if (~hole).any(): image[hole] = image[~hole].mean(0)
        image = np.dstack([image, np.where(hole, 0, 255).astype(np.uint8)])
    Image.fromarray(image).save(out / 'textures' / f'{material}.png', optimize=True)
    materials[material] = {'masked': bool(masked), 'holes': float((index == 255).mean()) if masked else 0}

def file_name(texture): return re.sub(r'[^a-z0-9_-]', '', texture.lower().replace('{', 'cut_').replace('!', 'water_').replace('~', 'glow_').replace('+', 'anim_'))

at = lump['textures'][0]
textures = []
for i in range(struct.unpack_from('<i', data, at)[0]):
    offset = struct.unpack_from('<i', data, at + 4 + 4 * i)[0]
    if offset < 0: textures.append(('missing', 64, 64)); continue
    p = at + offset
    label = data[p:p + 16].split(b'\0')[0].decode('latin1')
    w, h, m0, m1, m2, m3 = struct.unpack_from('<6I', data, p + 16)
    textures.append((label, w, h))
    if not m0: print('texture not in the BSP:', label); continue
    colours = struct.unpack_from('<H', data, p + m3 + w * h // 64)[0]
    save_texture(file_name(label), w, h, data[p + m0:p + m0 + w * h], data[p + m3 + w * h // 64 + 2:][:3 * colours], label.startswith('{'))

obj, corners_light, counts = [], [], collections.Counter()
vertex_index, uv_index = {}, {}
def ref(point, uv):
    a = tuple(round(v, 3) for v in point); b = tuple(round(v, 5) for v in uv)
    if a not in vertex_index: vertex_index[a] = len(vertex_index) + 1; lines_v.append('v %g %g %g' % a)
    if b not in uv_index: uv_index[b] = len(uv_index) + 1; lines_vt.append('vt %g %g' % b)
    return f'{vertex_index[a]}/{uv_index[b]}'
lines_v, lines_vt = [], []

# The baked light: every face has its own small picture, one dot per 16 units. All go into one sheet, with a border of one dot.
rects = []
def light_rect(face, points):
    info = texinfo[face[4]]
    if face[9] < 0 or info[9] & 1: return None
    s = [math.fsum(p[k] * info[k] for k in range(3)) + info[3] for p in points]; t = [math.fsum(p[k] * info[4 + k] for k in range(3)) + info[7] for p in points]
    s0, t0 = math.floor(min(s) / 16), math.floor(min(t) / 16)
    w, h = math.ceil(max(s) / 16) - s0 + 1, math.ceil(max(t) / 16) - t0 + 1
    if face[9] + w * h * 3 > light_size: return None
    rect = {'w': w, 'h': h, 'offset': face[9], 'st': [((a / 16 - s0 + 0.5), (b / 16 - t0 + 0.5)) for a, b in zip(s, t)]}
    rects.append(rect); return rect

groups = collections.OrderedDict()   # (group, material) -> [(refs, light rect)]
HIDDEN = {'sky': None, 'aaatrigger': None, 'clip': None, 'null': None, 'origin': None}
zones = collections.defaultdict(list)
def box(model): return [round(v, 1) for v in models[model][:6]]
def add_brushes(model, group, move=(0, 0, 0), hidden=False):
    first, count = models[model][14:16]
    for face in faces[first:first + count]:
        label, w, h = textures[texinfo[face[4]][8]]
        if label.lower() in HIDDEN: counts['dropped ' + label.lower()] += 1; continue
        points = [vertices[edges[e][0] if e >= 0 else edges[-e][1]] for e in surfedges[face[2]:face[2] + face[3]]]
        info = texinfo[face[4]]
        material = file_name(label)
        unseen = hidden or materials[material]['holes'] == 1
        rect = None if unseen else light_rect(face, points)
        # the BSP lists the corners clockwise; the obj wants them the other way round
        refs = [ref([p[k] + move[k] for k in range(3)], ((sum(p[k] * info[k] for k in range(3)) + info[3]) / w, -(sum(p[k] * info[4 + k] for k in range(3)) + info[7]) / h)) for p in points]
        if rect: rect['st'] = rect['st'][::-1]
        groups.setdefault((f'hidden_{model}' if unseen else group, material), []).append((refs[::-1], rect))
        counts['faces'] += 1; counts['triangles'] += len(refs) - 2

add_brushes(0, 'world')
TRIGGERS = {'func_bomb_target': 'bombsites', 'func_buyzone': 'buyzones', 'func_ladder': 'ladders', 'func_water': 'water'}
for e in entities:
    model, kind = e.get('model', ''), e.get('classname', '')
    if not model.startswith('*'): continue
    n, origin = int(model[1:]), [float(v) for v in e.get('origin', '0 0 0').split()]
    if kind in TRIGGERS: zones[TRIGGERS[kind]].append({'box': box(n), **({'team': e['team']} if 'team' in e else {})}); continue
    if kind.startswith('trigger_') or kind == 'func_hostage_rescue': continue
    see_through = e.get('rendermode', '0') != '0' and float(e.get('renderamt', '0') or 0) == 0
    add_brushes(n, f'{kind}_{n}', origin, see_through)

# --- models (studio model version 10)
def turn(angles):   # radians, x y z
    (sr, sp, sy), (cr, cp, cy) = [math.sin(a) for a in angles], [math.cos(a) for a in angles]
    return np.array([[cp * cy, sr * sp * cy - cr * sy, cr * sp * cy + sr * sy], [cp * sy, sr * sp * sy + cr * cy, cr * sp * sy - sr * cy], [-sp, sr * cp, cr * cp]])

def studio(path):
    d = path.read_bytes()
    if d[:4] != b'IDST' or struct.unpack_from('<i', d, 4)[0] != 10: raise ValueError(f'{path.name}: not a version 10 model')
    i = lambda at: struct.unpack_from('<i', d, at)[0]
    td = d if i(180) else path.with_name(path.stem + 'T.mdl').read_bytes()   # (its textures can be in a file of their own)
    j = lambda at: struct.unpack_from('<i', td, at)[0]
    sequence = i(168); anim = i(sequence + 124)
    bones = []
    for b in range(i(140)):
        at = i(144) + 112 * b
        parent, value, scale = i(at + 32), struct.unpack_from('<6f', d, at + 64), struct.unpack_from('<6f', d, at + 88)
        pose = list(value)
        for k, off in enumerate(struct.unpack_from('<6H', d, anim + 12 * b)):
            if off and d[anim + 12 * b + off]: pose[k] += struct.unpack_from('<h', d, anim + 12 * b + off + 2)[0] * scale[k]
        r, p = turn(pose[3:]), np.array(pose[:3])
        if parent >= 0: r, p = bones[parent][0] @ r, bones[parent][0] @ p + bones[parent][1]
        bones.append((r, p))
    skins = []
    for t in range(j(180)):
        at = j(184) + 80 * t
        label = td[at:at + 64].split(b'\0')[0].decode('latin1'); flags, w, h, pixels = struct.unpack_from('<4i', td, at + 64)
        material = f'{file_name(path.stem)}_{t}'
        save_texture(material, w, h, td[pixels:pixels + w * h], td[pixels + w * h:pixels + w * h + 768], flags & 0x40)
        skins.append((material, w, h))
    skinref = struct.unpack_from(f'<{j(192)}h', td, j(200))
    polygons = []
    for part in range(i(204)):
        model = i(i(208) + 76 * part + 72)   # (body 0)
        points = [bones[d[i(model + 84) + v]] for v in range(i(model + 80))]
        points = [r @ np.array(struct.unpack_from('<3f', d, i(model + 88) + 12 * v)) + p for v, (r, p) in enumerate(points)]
        for m in range(i(model + 72)):
            at = i(model + 76) + 20 * m; command = i(at + 4); material, w, h = skins[skinref[i(at + 8)]]
            while (n := struct.unpack_from('<h', d, command)[0]):
                command += 2
                run = [struct.unpack_from('<4h', d, command + 8 * k) for k in range(abs(n))]; command += 8 * abs(n)
                for k in range(2, len(run)):
                    tri = [run[0], run[k - 1], run[k]] if n < 0 else [run[k - 2], run[k - 1], run[k]] if k % 2 == 0 else [run[k - 1], run[k - 2], run[k]]
                    # (GoldSrc draws clockwise fronts: turn them round)
                    polygons.append((material, [(points[c[0]], (c[2] / w, -c[3] / h)) for c in tri][::-1]))
    return polygons

loaded, placed = {}, []
for n, e in enumerate(entities):
    model = e.get('model', '')
    if not model.endswith('.mdl') or e.get('classname', '').startswith('info_player'): continue
    path = root / model
    if model not in loaded: loaded[model] = studio(path)
    pitch, yaw, roll = [math.radians(float(v)) for v in e.get('angles', '0 0 0').split()]
    r, origin = turn([roll, -pitch, yaw]), np.array([float(v) for v in e['origin'].split()])
    for material, corners in loaded[model]:
        groups.setdefault((f'prop_{file_name(path.stem)}_{n}', material), []).append(([ref(r @ p + origin, uv) for p, uv in corners], None))
        counts['prop triangles'] += 1
    placed.append({'model': path.stem, 'at': [round(float(v), 1) for v in origin], 'yaw': round(math.degrees(yaw), 1)})

# pack the light into one sheet, tallest first
WIDE = 1024
x = y = row = 1
for r in sorted(rects, key=lambda r: (-r['h'], -r['w'])):
    if x + r['w'] + 1 > WIDE: x, y, row = 1, y + row + 1, 0
    r['x'], r['y'], row = x, y, max(row, r['h']); x += r['w'] + 1
high = 2 ** math.ceil(math.log2(y + row + 1)); sheet = np.zeros((high, WIDE, 3), np.uint8)
for r in rects:
    a = np.frombuffer(data, np.uint8, r['w'] * r['h'] * 3, light_at + r['offset']).reshape(r['h'], r['w'], 3)
    sheet[r['y'] - 1:r['y'] + r['h'] + 1, r['x'] - 1:r['x'] + r['w'] + 1] = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge')
Image.fromarray(sheet).save(out / 'light.png', optimize=True)

lines = []
for (group, material), polygons in sorted(groups.items(), key=lambda g: (g[0][0] != 'world', g[0][0], g[0][1])):
    lines += [f'g {group}', f'usemtl {material}']
    for refs, r in polygons:
        lines.append('f ' + ' '.join(refs))
        for k in range(len(refs)): corners_light += [(r['x'] + r['st'][k][0]) / WIDE, (r['y'] + r['st'][k][1]) / high] if r else [-1, -1]
(out / f'{name}.obj').write_text('\n'.join([f'mtllib {name}.mtl', *lines_v, *lines_vt, *lines]) + '\n', newline='\n')
used = {m for _, m in groups}
(out / f'{name}.mtl').write_text(''.join(f'newmtl {m}\nmap_Kd textures/{m}.png\n' for m in sorted(used)), newline='\n')
for m in materials.keys() - used: (out / 'textures' / f'{m}.png').unlink()
np.array(corners_light, '<f4').tofile(out / 'light.bin')
spawns = {team: [{'at': [float(v) for v in e['origin'].split()], 'yaw': float(e.get('angles', '0 0 0').split()[1])} for e in entities if e.get('classname') == kind] for team, kind in (('CT', 'info_player_start'), ('T', 'info_player_deathmatch'))}
sun = next((e for e in entities if e.get('classname') == 'light_environment'), {})
(out / 'map.json').write_text(json.dumps({'spawns': spawns, **zones, 'props': placed, 'sun': sun, 'cutout': sorted(m for m in used if materials[m]['masked'])}, indent=1), newline='\n')
print(dict(counts), '| materials', len(used), '| vertices', len(vertex_index), '| light', WIDE, high, '| models', len(loaded), 'placed', len(placed))
print({k: [z['box'] for z in v] for k, v in zones.items()})
