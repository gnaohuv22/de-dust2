# Builds public/assets/weapons/<id>.glb for the weapons drawn with downloaded models (public/licenses/weapons.txt, pistols.txt): turned, scaled and moved
# into the game's gun space (metres, muzzle to -Z, origin 6.5 cm above the grip centre), one node per moving part with its pivot as the node's
# origin, textures resized to WebP, DirectX normal maps turned into OpenGL ones.
# usage: python -I tools/bake-weapons.py <folder with the unpacked .glb files> [--list] [--out folder] [id ...]   (needs numpy, Pillow)
#        --list (pistols only) writes nothing: it prints every loose piece of the source with its box in gun space, to choose the parts from
import fnmatch, heapq, io, json, math, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw

ARG = sys.argv[1:]; LIST = '--list' in ARG; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'weapons')
if LIST: ARG.remove('--list')
if '--out' in ARG: i = ARG.index('--out'); OUT = ARG[i + 1]; del ARG[i:i + 2]
SRC = ARG[0] if ARG else '.'
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

# file; at = the source point (metres) that becomes `to`; rot, scale (across, up, along: the guns are a little stouter than the real ones, which look thin through a 62 degree view); parts: name -> (source nodes, pivot in gun space); the other nodes are the body.
# move = extra offset of a node before that (source metres); size = texture size (colour, normal, metal + rough); paint = recolours the colour map, rough = least roughness of what is not metal
def black_furniture(a, name):   # wood to black polymer, like the Nova's (the grain stays as a faint texture)
    w = np.clip((a.max(-1) - a.min(-1) - .06) / .08, 0, 1)[..., None]; g = a.mean(-1, keepdims=True); m = np.median(g[w > .9]); return a * (1 - w) + w * (.155 + (g - m) * .35) * np.array([1, 1, 1.03])
def amber(a, name):   # brown glass and dark fuel: lighter and warmer, so the bottle reads against the ground
    return a if name == 'Fabric' else np.clip(a * np.array([2.2, 1.85, .95]) + np.array([.045, .02, 0]), 0, 1)
W = {
  'ak47': dict(file='AK47', at=(-.0025, -.093, .293), to=(0, -.065, 0), scale=(1.3, 1.15, 1.05), parts={'mag': (['Magazine'], (0, -.012, -.18)), 'bolt': (['Ejection_Port'], (.025, .051, -.2))}, size=(1024, 1024, 512)),
  'nova': dict(file='Shotgun', at=(-.001, -.04, .49), to=(0, -.05, 0), scale=(1.2, 1.02, .88), parts={'pump': (['Fore_Stock'], (0, -.02, -.48))}, size=(1024, 1024, 512), paint=black_furniture, rough=.62),
  'hegrenade': dict(file='FragGrenadeModel', at=(0, .041, 0), to=(0, -.008, 0), rot=ry(-math.pi / 2), parts={'pin': (['Pin'], (0, .03, 0))}, size=(512, 512, 256)),
  'flashbang': dict(file='Flashbang', at=(-.002, -.029, .007), to=(0, 0, 0), rot=ry(-math.pi / 2), parts={'pin': (['Pin'], (0, .04, 0))}, size=(512, 512, 256)),
  'smokegrenade': dict(file='Smoke_Grenade', at=(-.003, -.05, .009), to=(0, 0, 0), rot=ry(-math.pi / 2), parts={'pin': (['Pin'], (0, .04, 0))}, size=(512, 512, 256)),
  'molotov': dict(file='Molotov_Cocktail', at=(0, .008, 0), to=(0, .027, 0), rot=rx(math.radians(13.6)), parts={}, size=(512, 512, 256), paint=amber),
}

# ---- pistols: one downloaded model each, often a single mesh or many materials, cut into the moving parts and drawn with ONE material.
# A selector picks triangles of the source: 'name' (of the node or of any node above it, * and ? allowed), 12 (node index), or dict(...) whose terms must all hold:
#   node = name / index or a list of them; mat = material name(s); joint = the bone(s) that move it most (skinned meshes); box = ((x0, y0, z0), (x1, y1, z1)) in GUN space (metres, as
#   --list prints them), by = 'isl' (default: loose pieces lying wholly in the box), 'tri' (triangles whose centre is in it) or 'tex' (paint only: the very texels in it);
#   tris = (least, most) triangles of the loose piece; skip = a selector (or a list) that is taken out again. A list of selectors = any of them.
# Entry: file; base = node whose own axes replace the scene's (models stored turned); rot, at, to, scale as above (rot first, then scale; `at` is measured before both);
#   drop = selectors removed; parts = {name: (selectors, pivot in gun space)}, in order, the rest is 'body'; pose = [(selectors, dict(move=, rot=, about=))] moves pieces after they were picked; copy = the same, but doubles them before the parts are picked;
#   add = extra simple shapes: dict(part=, lathe=[(z, radius), ...], at=(x, y), seg=) or dict(part=, box=(lo, hi)), with color, rough, metal, noise, or like= a selector: one spot of the model's own texture there (no new texture, nothing has to be packed);
#   cull = True: what can never be seen goes (from outside, also with the slide back, the magazine out, and into the empty well), alone = parts seen from everywhere on their own (cylinder);
#   whole = [selectors] that keep every face in spite of cull; after the cull, slim = metres: points of flat faces and straight edges are left out as long as nothing moves more than that;
#   thin = [(selectors, metres)]: the stronger way, for round parts too: vertices are merged where the surface moves by less than that (1e-4 .. 3e-4);
#   split = {name: (selectors, pivot)}: parts cut out of another one only after cull and thin (what a part hides from outside stays away, what it leaves open must be kept with `whole`);
#   pack = True: the used pieces of all textures are laid out anew in one (always so with several materials or `add`), texel = [(selectors, weight)] gives parts more or less of it;
#   size = (colour, normal, metal + rough), q = WebP quality of the three, ao = how much of the occlusion map goes into the colour, nrm = 'gl' / 'dx' overrules the guess;
#   paint = [(selectors or None, dict(...))], in order: gain, add, set (with k = strength), sat; rough, rgain, rmin, rmax; metal; flat = 0..1 (smooths the normal map); heal = True (filled from around), extrude = d (one 'tex' box: colour, gloss and relief are drawn along z between the strips d wide in front of and behind it, which takes lettering off a profile); fn = f(colour, position).
#   double = True: both sides of every face are drawn (only for models with single sheets).
def pins(a, p): return np.where(((np.ptp(a, axis=-1) < .08) & (a.mean(-1) > .36))[:, None], .27, a)   # shiny pins to dark steel
# the USP's screwed-on suppressor, (z, radius) from the back of the thread to the bottom of the bore; the grooves are the thread ring's
SUPPRESSOR = [(-.128, .0072), (-.1368, .0072), (-.1368, .0122), (-.138, .0137), *[(z - d, r) for z in (-.1395, -.1425, -.1455) for d, r in ((0, .0137), (.0003, .013), (.0011, .013), (.0014, .0137))],
  (-.1485, .0137), (-.149, .013), (-.1505, .013), (-.151, .0148), (-.1522, .0158), (-.2955, .0158), (-.2992, .0142), (-.3, .0134), (-.3, .0054), (-.284, .005), (-.284, 0)]
def well(y, r): return [dict(box=((-x, y, a), (x, y + .002, b)), color='#070707', rough=.9) for x, a, b in r]   # the dark end of a grip without inner walls, seen while the magazine is out
def bore(a, p, r=.0056): return np.where((np.hypot(p[:, 0], p[:, 1] - .045) < r)[:, None], .02, a)   # the hole in the muzzle
def dots(a, p): return np.minimum(a, .66)   # white sight dots, not glaring
def port(a, p):   # the CZ's slide has no ejection port: a dark frame round the bright breech, with wear and soft edges
    e = np.minimum(np.minimum(p[:, 2] + .0462, -.0098 - p[:, 2]), np.minimum(p[:, 1] - .0508, p[:, 0] - .0032))[:, None]; f = lambda d: np.clip((e - d) / .0005 + .5, 0, 1); g = a.mean(-1, keepdims=True)
    for d, c in ((0, .05), (.0008, .12), (.0016, .3 + (g - .22) * .5)): a = a * (1 - f(d)) + c * f(d)
    return a
def dim(top, k=.1): return lambda a, p: a * (np.minimum(m := a.mean(-1, keepdims=True), top + (m - top) * k) / np.maximum(m, 1e-4))   # what is lighter than `top` comes down close to it
def lift(k, top=.3): return lambda a, p: a + k * np.clip(1 - a.mean(-1, keepdims=True) / top, 0, 1)   # black comes up by k, nothing changes from `top` on
def calm(k): return lambda a, p: (m := a.mean(0)) + (a - m) * k   # less contrast in a mended patch
def worn(a, p): v = a.mean(-1, keepdims=True); return a * (np.where(v > .36, .36 + (v - .36) * .45, v + .05 * (1 - v / .36)) / np.maximum(v, 1e-3))   # black steel with pale edges: the black lighter, the edges calmer
PIST = {
  'glock': dict(file='glock', rot=ry(math.pi), at=(0, .06, -.035), to=(0, .045, 0), scale=(1.2, 1.12, 1.1), cull=True,
    drop=[dict(joint='G18_bullet_08'), dict(joint='G18_mag_02', tris=(300, 600))],   # the cartridges
    parts={'slide': (dict(joint=['G18_slide_04', 'G18_selectfire_05']), (0, .045, -.043)), 'mag': (dict(joint='G18_mag_02'), (0, .04, 0)), 'trigger': (dict(joint='G18_trigger_03'), (0, .014, -.03))},
    paint=[(dict(joint='G18_handle_01', box=((-.02, .01, -.042), (.02, .034, -.026)), by='tex'), dict(fn=pins, rmin=.5))]),
  'deagle': dict(file='deagle', base='RootNode', rot=ry(math.pi), at=(0, 729.2, -376.6), to=(0, .045, 0), scale=1.54e-4 * np.array((1.22, 1.16, 1.12)), drop=['Scope', '50ae*'], cull=True,
    parts={'slide': ('slide_lp*', (0, .045, 0)), 'mag': ('mag_lp*', (0, .035, .02)), 'hammer': ('hammer_lp*', (0, .0114, .0605)), 'trigger': ('trigger_lp*', (0, .008, -.021))},
    add=[dict(box=((-.0088, .0215, -.1705), (.0088, .0325, -.12)), like='hammer_lp*')],   # what is under the barrel: no daylight through the gap in the flanks while the slide is back
    # the bright marks the scope mounts left in the two rail notches; steel a little darker and duller, black a little lighter
    paint=[([dict(node='body_lp*', box=((-.011, .051, z), (.011, .0565, z + .008)), by='tex') for z in (-.1735, -.1004)], dict(set=(.3, .3, .31), k=.8, rough=.55)),
      (None, dict(gain=.68, add=.06, rmin=.4)), ([dict(node='slide_lp*', box=((-.03, 0, .056), (.03, .064, .08)), by='tex'), dict(node='body_lp*', box=((-.03, -.12, -.05), (.03, .005, .06)), by='tex')], dict(gain=.85, rmin=.5)), (None, dict(fn=lift(.07)))]),
  'usp': dict(file='usp', rot=ry(math.pi), at=(0, 315.6, -81), to=(0, .045, 0), scale=4.4e-4 * np.array((1.03, 1.1, 1.05)), drop=['Bullet_low'], cull=True, alone=['hammer'], ao=.35,
    parts={'slide': ('Slide_low', (0, .045, -.043)), 'mag': ('Magazine_low', (0, .02, .02)), 'hammer': ('Hammer_low', (0, .027, .049)), 'trigger': ('Trigger_low', (0, .012, -.03))},
    pose=[('Magazine_low', dict(move=(0, .0009, 0)))], add=[dict(lathe=SUPPRESSOR, at=(0, .045), seg=36, color='#2b2c2f', rough=.62, metal=.25, noise=.16), *well(-.0812, ((.0134, .0175, .056), (.0112, .0143, .0175), (.0085, .012, .0143), (.005, .0108, .012)))],
    # a little lighter all over, the black frame more; the bright plate under the barrel dull
    paint=[(None, dict(add=.035, rmin=.42)), (['Main_low', 'Magazine_low'], dict(add=.03)), (dict(node='Main_low', box=((-.012, .0, -.13), (.012, .03, -.07)), by='tex'), dict(fn=lambda a, p: np.minimum(a, .22), rmin=.55)), (dict(box=((-.006, .039, -.301), (.006, .051, -.27)), by='tex'), dict(fn=bore, rmin=.8, metal=0)), (dict(node='Slide_low', box=((-.03, .056, .03), (.03, .07, .06)), by='tex'), dict(fn=dots))]),
  'p2000': dict(file='p2000', rot=ry(math.pi), at=(-.0165, .615, -.336), to=(0, .045, 0), scale=.092 * np.array((1.15, 1.08, 1.05)), cull=True, alone=['hammer'], ao=.6,
    drop=[dict(node='Small', tris=(640, 640)), dict(node='Small', tris=(150, 150))],   # the cartridge, and the USP's safety lever: the P2000 has none
    parts={'mag': (dict(node='Slide', tris=(600, 700)), (0, .02, .02)), 'slide': (['Slide', dict(node='Small', tris=(126, 126)), dict(node='Small', box=((-.03, .05, -.2), (.03, .07, .1)))], (0, .045, -.043)),
      'hammer': (dict(node='Small', tris=(136, 136)), (0, .026, .0525)), 'trigger': (dict(node='Small', tris=(316, 316)), (0, .01, -.03))},
    pose=[(dict(node='Slide', tris=(600, 700)), dict(move=(0, .0009, 0))), ([dict(node='Slide', skip=dict(node='Slide', tris=(600, 700))), dict(node='Small', tris=(126, 126)), dict(node='Small', box=((-.03, .05, -.2), (.03, .07, .1)))], dict(move=(0, -.0006, 0))),
      (dict(node='Barrel', box=((-.0125, .0262, -.1275), (.0125, .0348, -.1135)), by='tri'), dict(top=.0276))],   # the front of the frame ends under the slide's nose: it would stand up in front of the barrel while the slide is back
    add=[dict(lathe=[(-.118, .0064), (-.118, 0)], at=(0, .045), seg=12, color='#070707', rough=.9), *[dict(part='mag', box=(a, b), color='#262729', rough=.6) for a, b in (((-.009, -.0815, .009), (.009, -.074, .0135)), ((-.0105, -.0795, .0505), (.0105, -.0744, .0527)))], dict(part='slide', box=((-.0116, .024, -.064), (-.0106, .05, -.002)), color='#3a3a3c', rough=.6),
      *[dict(part='slide', box=(a, b), color='#1c1c1d', rough=.8) for a, b in (((-.0128, .0385, -.002), (.0128, .0395, .05)), ((-.0128, .0268, .012), (-.012, .0385, .056)), ((.012, .0268, .012), (.0128, .0385, .056)))]],   # bottom of the bore; the magazine's steps in front and at the back; the slide's inner wall behind the port, its roof and sides at the back
    # USP lettering filled in, steel slide lighter than the frame, muzzle bored
    paint=[*[(dict(node=n, box=((x0, y0, z0), (x1, y1, z1)), by='tex'), dict(extrude=.002)) for n, x0, x1, y0, y1, z0, z1 in (('Slide', -.03, 0, .036, .0535, -.1175, -.0855), ('Slide', -.03, 0, .036, .0535, -.062, -.04), ('Barrel', -.03, 0, -.0568, -.049, .013, .0397), ('Barrel', 0, .03, -.0568, -.049, .013, .0397), ('Barrel', -.03, 0, .0185, .0235, .047, .0557))],
      (dict(node='Slide', skip=dict(node='Slide', tris=(600, 700))), dict(gain=1.15, add=.05, metal=.55, rmin=.42)), (dict(node='Slide', box=((-.03, .02, .0545), (.03, .07, .07)), by='tex'), dict(gain=.74, rmin=.55)), (dict(node='Slide', tris=(600, 700)), dict(gain=.7, rmin=.5, metal=.5)), (dict(node='Small', tris=(316, 316)), dict(gain=.6)), (dict(node='Barrel'), dict(add=.04, rmin=.5)), (dict(node='Barrel', box=((-.03, -.1, -.1), (.03, .01, .1)), by='tex'), dict(flat=.35, rmin=.62)),
      (dict(box=((-.01, .035, -.14), (.01, .055, -.105)), by='tex'), dict(fn=lambda a, p: bore(a, p, .0062), rmin=.8)), (dict(node='Slide', box=((-.0125, .02, .0496), (.0125, .0486, .0512)), by='tex'), dict(set=(.1, .1, .105), rough=.75))]),
  'cz75': dict(file='cz75', rot=ry(math.pi / 2), at=(31, 22.41, -84.02), to=(0, .045, 0), scale=.0091 * np.array((1.15, 1.08, 1)), cull=True, alone=['hammer'],
    # one mesh: the hammer and the slide are cut out by boxes; a second spare magazine, turned round, becomes the body of the one in the grip
    copy=[(dict(box=((-.03, -.12, -.13), (.03, .0125, -.062)), by='tri'), dict(rot=rx(-.09) @ ry(math.pi), about=(0, -.1058, -.111), move=(0, .0218, .148)))],
    parts={'hammer': (dict(box=((-.0052, .037, .036), (.0052, .06, .06)), by='tri'), (0, .037, .0355)), 'mag': ([dict(box=((-.03, -.1, -.02), (.03, .042, .062))), dict(box=((-.03, -.1, 0), (.03, -.0817, .07)), by='tri'), dict(box=((-.03, -.1, 0), (.03, -.0813, .0118)), by='tri')], (0, .02, .02)),
      'slide': ([dict(box=b, by='tri', skip=dict(box=((-.0075, .0385, -.13), (.0075, .0515, 0)), by='tri')) for b in (((-.03, .0425, -.0978), (.03, .08, .045)), ((-.03, .02, -.1382), (.03, .08, -.0977)))], (0, .045, -.043))},   # skip: the barrel's bore
    add=[dict(lathe=[(-.05, 0), (-.05, .0079), (-.139, .0079), (-.139, .006)], at=(0, .045), color='#2c2c2d', rough=.5, metal=.35, noise=.5), dict(lathe=[(-.17, .0075), (-.1848, .0075), (-.1848, .0059), (-.172, .0057), (-.172, 0)], at=(0, .045), seg=20, color='#0b0b0b', rough=.9), dict(part='slide', lathe=[(-.1355, .0109), (-.1355, .0076)], at=(0, .045), seg=16, color='#0c0c0c', rough=.9), *[dict(part='slide', box=((-x, y0, -.09), (x, y1, .0335)), color='#1c1c1d', rough=.8) for x, y0, y1 in ((.0128, .0428, .0455), (.0112, .0455, .0475), (.007, .0475, .054))], *well(-.0813, ((.0145, .0245, .0605), (.012, .0185, .0245), (.0085, .014, .0185), (.0062, .0118, .014)))],   # barrel inside the slide, its bore, what closes the slide's nose around it, and a core for the hollow slide
    paint=[(None, dict(gain=.88, add=.085, metal=.35, rmin=.45)), (dict(box=((.0029, .0505, -.0465), (.03, .07, -.0095)), by='tex'), dict(fn=port, rough=.42)), (dict(box=((-.0085, -.0822, .02), (.0085, -.0812, .054)), by='tex'), dict(set=(.02, .02, .02)))]),
  # the joke label and the engraving behind it go; bright chamber and pins to dark steel; slide a little lighter than the frame, as on the real one
  'p250': dict(file='p250', at=(.0014, .5365, .299), to=(0, .045, 0), scale=.096 * np.array((1.12, 1.08, 1.08)), drop=['Bullet_low'], cull=True, slim=.00006, nrm='gl', q=(86, 82, 80),
    parts={'slide': (['Upper_low', 'Front_sight_low', 'Rear_sight_low', 'Pusher_low', 'Screws_low'], (0, .045, -.043)), 'mag': (['Mag_low', 'Mag_cap_low'], (0, .035, .0068)), 'hammer': ('Hammer_low', (0, .031, .046)), 'trigger': ('Trigger_low', (0, .011, -.03))}, texel=[(['Rear_sight_low', 'Front_sight_low'], 1.7)],
    paint=[(dict(node='Lower_low', box=((.01, .0212, -.0325), (.025, .0278, .0125)), by='tex'), dict(heal=True, fn=calm(.4), flat=1, metal=0, rmin=.6)), (['Lower_low', 'Mag_cap_low'], dict(gain=1.35, add=.165)), (['Trigger_low', 'Hammer_low', 'Detacher*', 'Bolt_release_low', 'MagRelease_low', 'Screws_low'], dict(add=.13)),
      ('Upper_low', dict(fn=dim(.3))), ('Upper_low', dict(gain=1.3, add=.055)), ('Mag_low', dict(gain=1.3)), (['Barrel_low', 'Spring_rod_low', 'Pusher_low'], dict(gain=.72, rough=.42)), ('Back_low', dict(set=.2)), (dict(node='Upper_low', box=((-.0045, .038, .02), (.0045, .054, .0535)), by='tex'), dict(fn=dim(.24))), (dict(node='Upper_low', box=((-.03, .02, .046), (.03, .061, .06)), by='tex'), dict(gain=.72, rmin=.55)), (None, dict(rmin=.38))]),
  # by triangle count: 128 the barrel, 280 the chamber, 72 the pins of the rear sight, 22 the grooves of the slide
  'fiveseven': dict(file='fiveseven', rot=ry(math.pi / 2), at=(11.15, 42.11, -42.272), to=(0, .045, 0), scale=.00955 * np.array((1.2, 1.1, 1.04)), cull=True, whole=[dict(node='Slide', box=((-.02, .036, -.0718), (.02, .06, -.0676)), by='tri')], slim=.00006, nrm='dx', q=(82, 78, 76),   # whole: the wall behind the gap round the chamber
    parts={'slide': ('Slide', (0, .045, -.043)), 'mag': ('Mag', (0, .035, .0072)), 'trigger': ('Trigger', (0, .01, -.02))},
    paint=[([dict(node='FN57', tris=(128, 128)), dict(node='FN57', tris=(280, 280))], dict(gain=.62, rough=.42)), (dict(node=['FN57', 'Safety', 'Trigger'], skip=[dict(node='FN57', tris=(128, 128)), dict(node='FN57', tris=(280, 280))]), dict(gain=.85, add=.015, fn=dim(.27), metal=0)),
      (dict(node='Slide', tris=(72, 72)), dict(gain=.35)), (dict(node='Slide', tris=(22, 22)), dict(gain=.75)), ('Slide', dict(gain=1.15, add=.035, metal=.85)), ('Mag', dict(add=.03, metal=.5)), (None, dict(rmin=.42))]),
  'tec9': dict(file='tec9', base='RootNode', rot=ry(math.pi), at=(0, 1640.6, -1373), to=(0, .045, 0), scale=5.97e-5 * np.array((1.06, 1.06, 1.02)), cull=True, slim=.00006, alone=['bolt'], pack=True, nrm='dx', q=(82, 78, 76),
    parts={'bolt': ('injector', (-.0262, .0593, -.0862)), 'mag': (['mag', '9mm'], (0, .03, -.093)), 'trigger': ('trigger', (0, .01, -.03))},
    paint=[(None, dict(gain=1.25, add=.03, rmin=.42)), ('body', dict(fn=lift(.14)))]),
  'elite': dict(file='elite', base='Group063', rot=rx(math.radians(-65)), at=(.0105, -4.3164, 3.4528), to=(0, .045, 0), scale=.01333 * np.array((1.22, 1.14, 1.1)), drop=['Group033'], cull=True, thin=[(None, 1e-4)], q=(78, 76, 74),   # one of the two guns, without its suppressor
    parts={'slide': (['Group031', 'Group028', 'LP Parts Slide Right*', 'LP Parts Slide Left*', 'LP Parts Front Sight*'], (0, .045, 0)), 'mag': ('Group029', (0, .02, .02))},
    pose=[('LP Parts Elite Hammer', dict(rot=rx(.95), about=(0, .0218, .046)))],   # cocked, clear of the slide when that comes back (the view model does not move it)
    paint=[(dict(mat='Material_142'), dict(add=.17, rmin=.5)), (dict(node='LP Magazine Stock Pad*'), dict(add=.09)), (dict(mat=['Material_46', 'Material_143', 'Material_140']), dict(add=.035, rmin=.4)), (dict(mat='Material_145'), dict(gain=1.12, rmin=.36))]),
  'revolver': dict(file='revolver', at=(0, .0148, .03), to=(0, .06, 0), scale=(1.18, 1.18, 1.12), drop=['Flashlight', 'RedDotScope', 'Rail'], cull=True, alone=['cyl', 'crane', 'hammer'], whole=['Cylinder_Rev*'], q=(78, 76, 74),
    parts={'cyl': (['Cylinder', 'Ratchet'], (0, .0425, -.0336)), 'crane': ('Crane', (-.0032, .0098, -.075)), 'hammer': ('Hammer', (0, .021, .0138))}, split={'rounds': (['Bullet*', 'Case*'], (0, .0425, -.0336))},
    thin=[('Bullet*', 2.5e-4), ('Case*', 1.6e-4), (['Cylinder_Rev*', 'Ratchet*', 'Revolver_body_*', 'Trigger*', 'Hammer*', 'Crane_*'], 1.3e-4)], paint=[(None, dict(add=.045, rmin=.32)),
      (['Revolver_body_*', 'Crane_*', 'Cylinder_Rev*'], dict(fn=worn)),
      (dict(node='Revolver_body_*', box=((-.0046, .0165, -.0042), (.0046, .066, .0405)), by='tex'), dict(set=(.09, .09, .095), k=.85, rough=.75, metal=0))]),   # the bare walls of the hammer slot
}

def load(p):
    b = open(p, 'rb').read(); n, = struct.unpack_from('<I', b, 12); g = json.loads(b[20:20 + n]); B = b[28 + n:]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        r = np.frombuffer(B, t, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return r.reshape(-1, k) if k > 1 else r
    def image(t):
        v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(B[o:o + v['byteLength']])), g['images'][g['textures'][t['index']]['source']].get('name')
    def mat(nd):
        if 'matrix' in nd: return np.array(nd['matrix'], float).reshape(4, 4).T
        x, y, z, w = nd.get('rotation', [0, 0, 0, 1]); M = np.eye(4); M[:3, 3] = nd.get('translation', [0, 0, 0])
        M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', [1, 1, 1])); return M
    out = []; g['world'] = {}; g['over'] = {}   # world matrix of every node; its own index and name, then those of the nodes above it
    def go(i, M, over):
        nd = g['nodes'][i]; M = M @ mat(nd); g['world'][i] = M; g['over'][i] = over = [i, nd.get('name', '')] + over
        if 'mesh' in nd: out.append((nd.get('name', ''), M, g['meshes'][nd['mesh']]['primitives'], i))
        for c in nd.get('children', []): go(c, M, over)
    for r in g['scenes'][g.get('scene', 0)]['nodes']: go(r, np.eye(4), [])
    return g, acc, image, out

# is the green channel of a normal map up (OpenGL)? A real height field has no curl: the right sign leaves less of it.
def green_up(im):
    a = np.asarray(im.convert('RGB').resize((1024, 1024), Image.BOX), np.float32) / 127.5 - 1; z = np.maximum(a[..., 2], .2); p, q = -a[..., 0] / z, a[..., 1] / z
    curl = lambda s: np.abs(np.diff(p, axis=0)[:, :-1] - s * np.diff(q, axis=1)[:-1]).mean()
    return curl(1), curl(-1)
def webp(im, s, q=88):
    im = im if im.size == (s, s) else im.resize((s, s), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=90); return b.getvalue()

def gltf():   # an empty GLB: its JSON, its bytes, and what adds a vertex array or a texture to them
    J = {'asset': {'version': '2.0', 'generator': 'tools/bake-weapons.py'}, 'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}]}; blob = bytearray()
    def view(b, target=None):
        while len(blob) % 4: blob.append(0)
        J['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})}); blob.extend(b); return len(J['bufferViews']) - 1
    def accessor(a, kind, comp, target, mm=False):
        J['accessors'].append({'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {})}); return len(J['accessors']) - 1
    def tex(im, size, q=88): J['images'].append({'bufferView': view(webp(im, size, q)), 'mimeType': 'image/webp'}); J['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(J['images']) - 1}}}); return {'index': len(J['textures']) - 1}
    return J, blob, accessor, tex
def save(wid, J, blob):
    while len(blob) % 4: blob.append(0)
    J['buffers'].append({'byteLength': len(blob)}); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    p = os.path.join(OUT, wid + '.glb'); open(p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)); print(wid, os.path.getsize(p) // 1024, 'KB')

def bake(wid):
    c = W[wid]; g, acc, image, nodes = load(os.path.join(SRC, c['file'] + '.glb')); s = np.array(c.get('scale', (1, 1, 1)), float); R = c.get('rot'); R = np.eye(3) if R is None else R
    at, to = np.array(c['at']), np.array(c['to']); groups = {}
    for name, M, prims, _ in nodes:
        part = next((k for k, (ns, _) in c['parts'].items() if name in ns), 'body'); piv = np.array(c['parts'][part][1] if part != 'body' else (0, 0, 0)); mv = np.array(c.get('move', {}).get(name, (0, 0, 0)))
        for q in prims:
            A = q['attributes']; P = acc(A['POSITION']) @ M[:3, :3].T + M[:3, 3]; P = (P + mv - at) @ R.T * s + to; N = acc(A['NORMAL']) @ np.linalg.inv(M[:3, :3]) @ R.T / s; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
            G = groups.setdefault((part, q['material']), dict(P=[], N=[], U=[], I=[], k=0, piv=piv)); G['P'].append(P - piv); G['N'].append(N); G['U'].append(acc(A['TEXCOORD_0'])); G['I'].append(acc(q['indices']).astype(np.uint32) + G['k']); G['k'] += len(P)
    J, blob, accessor, tex = gltf()
    sz = c['size']; used = sorted({m for _, m in groups}); mats = {}
    for m in used:
        src = g['materials'][m]; pb = src['pbrMetallicRoughness']; o = {}
        im, _ = image(pb['baseColorTexture']); im = im.convert('RGBA' if im.mode == 'RGBA' and np.asarray(im)[..., 3].min() < 250 else 'RGB')
        if 'paint' in c: a = np.asarray(im, np.float32) / 255; a = a.copy(); a[..., :3] = np.clip(c['paint'](a[..., :3], src['name']), 0, 1); im = Image.fromarray((a * 255 + .5).astype(np.uint8))
        o['baseColorTexture'] = tex(im, sz[0])
        if 'metallicRoughnessTexture' in pb: a, _ = image(pb['metallicRoughnessTexture']); a = np.asarray(a.convert('RGB')).copy(); a[..., 0] = 255; a[..., 1] = np.maximum(a[..., 1], c.get('rough', 0) * 255 * (a[..., 2] < 128)); o['metallicRoughnessTexture'] = tex(Image.fromarray(a), sz[2])
        for k in ('metallicFactor', 'roughnessFactor', 'baseColorFactor'):
            if k in pb: o[k] = pb[k]
        d = {'name': src['name'], 'pbrMetallicRoughness': o}
        if 'normalTexture' in src:
            im, nm = image(src['normalTexture']); up, down = green_up(im); flip = down < up; a = np.asarray(im.convert('RGB')).copy(); print('  normal', nm, 'curl GL %.4f DX %.4f' % (up, down), 'flipped' if flip else 'kept')
            if flip: a[..., 1] = 255 - a[..., 1]
            d['normalTexture'] = tex(Image.fromarray(a), sz[1])
        if src.get('alphaMode'): d['alphaMode'] = src['alphaMode']
        mats[m] = len(J['materials']); J['materials'].append(d)
    for (part, m), G in sorted(groups.items(), key=lambda e: (e[0][0] != 'body', e[0])):
        P, N, U, I = (np.concatenate(G[k]) for k in 'PNUI')
        J['meshes'].append({'primitives': [{'attributes': {'POSITION': accessor(P.astype(np.float32), 'VEC3', 5126, 34962, True), 'NORMAL': accessor(N.astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(U.astype(np.float32), 'VEC2', 5126, 34962)}, 'indices': accessor(I.astype(np.uint16) if len(P) < 65536 else I, 'SCALAR', 5123 if len(P) < 65536 else 5125, 34963), 'material': mats[m]}]})
        J['nodes'].append({'name': part if m == used[0] or part != 'body' else 'body_' + g['materials'][m]['name'], 'mesh': len(J['meshes']) - 1, 'translation': [float(v) for v in G['piv']]}); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
        print('  %-8s %5d tris  box' % (part, len(I) // 3), np.round(P.min(0) + G['piv'], 3).tolist(), np.round(P.max(0) + G['piv'], 3).tolist())
    save(wid, J, blob)

# ---- pistols
def source(c):   # every triangle of the file in gun space: V, N, U per vertex; T and node, mat, joint, isl (loose piece) per triangle
    g, acc, image, nodes = load(os.path.join(SRC, c['file'] + '.glb')); W = g['world']; s = np.array(c.get('scale', (1, 1, 1)), float) * np.ones(3); R = np.eye(3) if c.get('rot') is None else c['rot']; at, to = np.array(c.get('at', (0, 0, 0)), float), np.array(c.get('to', (0, 0, 0)), float)
    base = next((i for i, o in g['over'].items() if c.get('base') in (i, o[1])), None) if 'base' in c else None; B = np.eye(4) if base is None else np.linalg.inv(W[base]); K = {k: [] for k in 'VNUTnmj'}; n = 0
    for name, M, prims, i in nodes:
        if base is not None and base not in g['over'][i]: continue
        M = B @ M; skin = g['nodes'][i].get('skin')
        for q in prims:
            A = q['attributes']; p = acc(A['POSITION']).astype(float); nn = acc(A['NORMAL']).astype(float); I = (acc(q['indices']).astype(np.int64) if 'indices' in q else np.arange(len(p))).reshape(-1, 3); jt = np.full(len(I), -1)
            if skin is not None:   # rest pose
                sk = g['skins'][skin]; IB = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); JM = np.stack([B @ W[j] @ b for j, b in zip(sk['joints'], IB)]); j, w = acc(A['JOINTS_0']).astype(int), acc(A['WEIGHTS_0']).astype(float); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
                X = np.einsum('vk,vkab->vab', w, JM[j]); p = np.einsum('vab,vb->va', X[:, :3, :3], p) + X[:, :3, 3]; nn = np.einsum('vab,vb->va', X[:, :3, :3], nn); jt = np.array(sk['joints'])[j[np.arange(len(j)), w.argmax(1)]][I[:, 0]]
            else:
                if np.linalg.det(M[:3, :3]) < 0: I = I[:, ::-1]
                p = p @ M[:3, :3].T + M[:3, 3]; nn = nn @ np.linalg.inv(M[:3, :3])
            p = (p - at) @ R.T * s + to; nn = nn @ R.T / s; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
            for k, v in zip('VNUTnmj', (p, nn, acc(A['TEXCOORD_0']).astype(float), I + n, np.full(len(I), i), np.full(len(I), q['material']), jt)): K[k].append(v)
            n += len(p)
    S = {k: np.concatenate(v) for k, v in K.items()}; S.update(g=g, image=image, extra=[]); S['isl'] = pieces(S['V'], S['T'], S['n']); boxes(S); return S
def find(par, a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
def join(ids, T):   # connected triangles: ids = what two corners share, T = corners
    par = list(range(int(ids.max()) + 1))
    for a, b, c in ids[T].tolist(): a, b, c = find(par, a), find(par, b), find(par, c); par[b] = a; par[c] = a
    return np.unique([find(par, a) for a in ids[T[:, 0]].tolist()], return_inverse=True)[1]
def pieces(V, T, node):
    vn = np.zeros(len(V)); vn[T.ravel()] = np.repeat(node, 3); return join(np.unique(np.c_[np.round(V * 1e6), vn], axis=0, return_inverse=True)[1].ravel(), T)
def boxes(S):
    k = S['isl'].max() + 1; S['lo'] = np.full((k, 3), np.inf); S['hi'] = -S['lo']; X = S['V'][S['T']]; np.minimum.at(S['lo'], S['isl'], X.min(1)); np.maximum.at(S['hi'], S['isl'], X.max(1)); S['cnt'] = np.bincount(S['isl'], minlength=k)
def pick(S, s, texel=False):   # selector -> which triangles
    m = np.zeros(len(S['T']), bool)
    if s is None: return ~m
    if isinstance(s, list):
        for x in s: m |= pick(S, x, texel)
        return m
    if not isinstance(s, dict): s = dict(node=s)
    many = lambda v: v if isinstance(v, (list, tuple)) else [v]; like = lambda n, v: any(n == x if isinstance(x, int) else isinstance(n, str) and fnmatch.fnmatchcase(n, x) for x in many(v)); m = ~m; g = S['g']
    if 'node' in s: ok = [i for i, o in g['over'].items() if any(like(n, s['node']) for n in o)]; m &= np.isin(S['n'], ok)
    if 'mat' in s: m &= np.isin(S['m'], [i for i, x in enumerate(g['materials']) if like(x.get('name', ''), s['mat'])])
    if 'joint' in s: m &= np.isin(S['j'], [i for i, o in g['over'].items() if like(o[1], s['joint'])])
    if 'tris' in s: n = S['cnt'][S['isl']]; m &= (n >= s['tris'][0]) & (n <= s['tris'][1])
    if 'box' in s:
        lo, hi = (np.array(x, float) for x in s['box']); by = s.get('by', 'isl')
        if by == 'isl': m &= ((S['lo'] >= lo) & (S['hi'] <= hi)).all(1)[S['isl']]
        elif by == 'tri': C = S['V'][S['T']].mean(1); m &= ((C >= lo) & (C <= hi)).all(1)
        elif not texel: raise ValueError("by = 'tex' only paints")
    if 'skip' in s: m &= ~pick(S, s['skip'], texel)
    return m
def shape(S, a, part):   # an extra lathe or box, with a small plain texture of its own
    i = len(S['g']['materials']) + len(S['extra']); rng = np.random.default_rng(i); z = sum(np.asarray(Image.fromarray(rng.random((n, n)).astype(np.float32)).resize((256, 256), Image.BICUBIC)) for n in (8, 32, 128)) / 3 - .5; z = z[..., None] * a.get('noise', .15)
    col = np.array([int(a.get('color', '#202123')[k:k + 2], 16) for k in (1, 3, 5)]) / 255; u8 = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)); S['extra'] += [] if 'like' in a else [dict(name='add', col=u8(col * (1 + z)), mr=u8(np.concatenate([z * 0 + 1, a.get('rough', .5) + z, z * 0 + a.get('metal', 0)], 2)), nrm=Image.new('RGB', (256, 256), (128, 128, 255)), ns=1)]
    v, nn, u, t = [], [], [], []
    if 'lathe' in a:
        L = np.array(a['lathe'], float); D = np.diff(L, axis=0); H = np.maximum(np.hypot(*D.T), 1e-9); F = np.c_[-D[:, 1], D[:, 0]] / H[:, None]; F *= 1 if L[-1, 0] > L[0, 0] else -1; n = a.get('seg', 24); th = np.linspace(0, 2 * np.pi, n + 1); s = np.r_[0, np.cumsum(H)]; R = L[:, 1].max(); x, y = a.get('at', (0, 0))   # F = (nz, nr) of each ring
        for k in range(len(D)):
            for e in (0, 1):
                f = F[k]; o = k - 1 + 2 * e
                if 0 <= o < len(F) and f @ F[o] > .8: f = f + F[o]; f = f / np.linalg.norm(f)
                z0, r = L[k + e]; v.append(np.c_[x + r * np.cos(th), y + r * np.sin(th), th * 0 + z0]); nn.append(np.c_[f[1] * np.cos(th), f[1] * np.sin(th), th * 0 + f[0]]); u.append(np.c_[th * R, th * 0 + s[k + e]] / .1)
            b = 2 * k * (n + 1); q = np.arange(n); t.append(np.r_[np.c_[b + q, b + q + 1, b + n + 1 + q], np.c_[b + q + 1, b + n + 2 + q, b + n + 1 + q]])
    else:
        lo, hi = (np.array(x, float) for x in a['box'])
        for ax in range(3):
            for e in (0, 1):
                f = np.zeros(3); f[ax] = 2 * e - 1; o, w = [k for k in range(3) if k != ax]; q = np.array([lo, lo, lo, lo]); q[:, ax] = (lo, hi)[e][ax]; q[[1, 2], o] = hi[o]; q[[2, 3], w] = hi[w]; b = 4 * len(v); v.append(q); nn.append(np.tile(f, (4, 1))); u.append(q[:, [o, w]] / .1); t.append(np.array([[0, 1, 2], [0, 2, 3]]) + b)
    v, nn, u, t = (np.concatenate(k) for k in (v, nn, u, t)); X = v[t]; keep = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) > 1e-12; t = t[keep]; X = X[keep]; back = np.einsum('ij,ij->i', np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), nn[t].mean(1)) < 0; t[back] = t[back][:, ::-1]
    if 'like' in a: q = np.flatnonzero(pick(S, a['like'])); X = S['U'][S['T'][q]]; q = q[np.argmax(np.abs(np.linalg.det(X[:, 1:] - X[:, :1])))]; i = S['m'][q]; u = u * 0 + S['U'][S['T'][q]].mean(0)
    k = len(S['V']); isl = S['isl'].max() + 1 if len(S['isl']) else 0
    for key, x in zip('VNUTnmj', (v, nn, u, t + k, np.full(len(t), -1), np.full(len(t), i), np.full(len(t), -1))): S[key] = np.concatenate([S[key], x])
    S['isl'] = np.r_[S['isl'], np.full(len(t), isl)]; S['part'] = np.r_[S['part'], np.full(len(t), part)]
def take(S, m):   # keep only the triangles m
    for k in ('T', 'n', 'm', 'j', 'isl', 'part'): S[k] = S[k][m]
# what is seen from outside: the faces are sampled every 0.35 mm and thrown at a depth map from 160 directions; a face counts when a fair share of its samples is in front
def seen(S, off, double):
    X = S['V'][S['T']]; keep = np.array([o is not None for o in off])[S['part']]; F = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); ar = np.linalg.norm(F, axis=1) / 2; F = F / np.maximum(ar[:, None] * 2, 1e-15); O = np.array([(0, 0, 0) if o is None else o for o in off], float)
    n = np.where(keep, np.ceil(ar / .00035 ** 2).astype(int) + 4, 0); t = np.repeat(np.arange(len(X)), n); r = np.random.default_rng(1).random((len(t), 2)); a = np.sqrt(r[:, :1]); b = r[:, 1:]; Q = X[t, 0] * (1 - a) + X[t, 1] * a * (1 - b) + X[t, 2] * a * b + O[S['part'][t]]; Q -= (Q.min(0) + Q.max(0)) / 2; ok = np.zeros(len(X), bool); C = .0008; G = int(np.linalg.norm(Q, axis=1).max() * 2 / C) + 4
    for k in range(160):
        y = 1 - 2 * (k + .5) / 160; h = k * 2.399963; q = math.sqrt(1 - y * y); d = np.array([q * math.cos(h), y, q * math.sin(h)]); u = np.cross(d, (0, 0, 1.)); u /= np.linalg.norm(u); w = np.cross(d, u); f = F @ d; front = np.abs(f) > .03 if double else f > .03; i = np.nonzero(front[t])[0]; A = Q[i]
        cell = ((A @ u) / C + G / 2).astype(int) * G + ((A @ w) / C + G / 2).astype(int); dep = A @ d; z = np.full(G * G, -9.); np.maximum.at(z, cell, dep); z = z.reshape(G, G); e = z.copy(); e[1:-1] = np.maximum(e[1:-1], np.minimum(z[:-2], z[2:])); e[:, 1:-1] = np.maximum(e[:, 1:-1], np.minimum(z[:, :-2], z[:, 2:]))
        vis = dep > e.ravel()[cell] - .0012; ok |= np.bincount(t[i][vis], minlength=len(X)) > .03 * n
    return ok
def cull(S, names, c):
    off = lambda **k: [k.get(p, (0, 0, 0)) for p in names]; D = c.get('double', False); poses = [off()]; free = [*c.get('alone', []), *(['mag'] if 'mag' in names else [])]
    if 'slide' in names: poses.append(off(slide=(0, 0, .035)))
    if 'mag' in names: poses.append(off(mag=None))
    if c.get('alone'): poses.append(off(**{p: None for p in c['alone']}))
    ok = np.zeros(len(S['T']), bool)
    for o in poses: ok |= seen(S, o, D)
    for p in free: ok |= seen(S, [(0, 0, 0) if q == p else None for q in names], D)
    if 'whole' in c: ok |= pick(S, c['whole'])
    print('  culled', int((~ok).sum()), 'of', len(ok), 'triangles', {p: int((~ok & (S['part'] == i)).sum()) for i, p in enumerate(names)}); take(S, ok)
# points that carry nothing (flat, or in line on an edge or a seam) are drawn into a neighbour while the surface moves less than `tol` metres, the texture less than half a texel and the light less than 5 degrees
def slim(S, tol):
    was = len(S['T']); out = []
    def near(p, a, b, c):   # the closest point of a triangle: its weights
        e, f, h = b - a, c - a, p - a; d1, d2 = e @ h, f @ h
        if d1 <= 0 and d2 <= 0: return 1, 0, 0
        h = p - b; d3, d4 = e @ h, f @ h
        if d3 >= 0 and d4 <= d3: return 0, 1, 0
        vc = d1 * d4 - d3 * d2
        if vc <= 0 and d1 >= 0 and d3 <= 0: v = d1 / (d1 - d3); return 1 - v, v, 0
        h = p - c; d5, d6 = e @ h, f @ h
        if d6 >= 0 and d5 <= d6: return 0, 0, 1
        vb = d5 * d2 - d1 * d6
        if vb <= 0 and d2 >= 0 and d6 <= 0: w = d2 / (d2 - d6); return 1 - w, 0, w
        va = d3 * d6 - d5 * d4
        if va <= 0 and d4 - d3 >= 0 and d5 - d6 >= 0: w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return 0, 1 - w, w
        d = va + vb + vc; return 1 - (vb + vc) / d, vb / d, vc / d
    for part in np.unique(S['part']):
        sel = np.nonzero(S['part'] == part)[0]; used, T = np.unique(S['T'][sel], return_inverse=True); T = T.reshape(-1, 3); V, N, U = S['V'][used], S['N'][used], S['U'][used]
        att = np.unique(np.c_[np.round(V * 1e7), np.round(N * 1e3), np.round(U * 1e6)], axis=0, return_index=True, return_inverse=True); T = att[2].ravel()[T]; V, N, U = V[att[1]], N[att[1]], U[att[1]]; first = used[att[1]]   # one vertex per place, normal and UV
        P = np.unique(np.round(V * 1e7), axis=0, return_inverse=True)[1].ravel(); at = [set() for _ in range(P.max() + 1)]; err = np.zeros(len(at)); T = [list(t) for t in T.tolist()]; live = [True] * len(T); face = lambda t: np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
        for i, t in enumerate(T):
            for a in t: at[P[a]].add(i)
        def move(p, q):   # what p -> q would cost, and which vertex becomes which
            to = {}; ring = at[p]; gone = [i for i in ring if any(P[a] == q for a in T[i])]
            for i in gone:
                a = next(a for a in T[i] if P[a] == p); b = next(b for b in T[i] if P[b] == q)
                if to.setdefault(a, b) != b: return None
            rest = [i for i in ring if i not in gone]; own = {a for i in ring for a in T[i] if P[a] == p}
            if own - set(to) or len(gone) > 2 or (len(gone) == 1 and len(ring) < 2): return None
            link = lambda k: {P[a] for i in at[k] for a in T[i]} - {k}; opens = {x for x in link(p) if sum(any(P[a] == x for a in T[i]) for i in ring) == 1}
            if (opens and q not in opens) or len(link(p) & link(q)) != len(gone): return None
            x = V[next(iter(own))]; cost = 0; best = {}
            for i in rest:
                o = T[i]; t = [to.get(a, a) for a in o]; f, h = face(o), face(t); l = np.linalg.norm(h)
                if l < 1e-13 or f @ h < .94 * l * np.linalg.norm(f): return None
                w = near(x, *V[t]); d = np.linalg.norm(x - np.dot(w, V[t])); a = next(a for a in o if P[a] == p)
                if d < best.get(a, (9,))[0]: best[a] = (d, w, t)
            for a in own:
                if a not in best: return None
                d, w, t = best[a]; n = np.dot(w, N[t])
                if d + err[p] > tol or np.abs(np.dot(w, U[t]) - U[a]).max() > .0005 or n @ N[a] < .996 * np.linalg.norm(n): return None
                cost = max(cost, d)
            return cost + err[p], q, to, gone, rest
        for _ in range(12):
            todo = []; n = 0
            for p in range(len(at)):
                if at[p]:
                    m = [m for q in {P[a] for i in at[p] for a in T[i]} - {p} if (m := move(p, q))]
                    if m: m = min(m, key=lambda m: (m[0], m[1])); todo.append((m[0], p, m[1]))
            still = set()
            for _, p, q in sorted(todo):
                if p in still or q in still or not (m := move(p, q)): continue
                cost, q, to, gone, rest = m; still |= {P[a] for i in at[p] for a in T[i]}; err[q] = max(err[q], cost); n += 1
                for i in gone:
                    live[i] = False
                    for a in T[i]: at[P[a]].discard(i)
                for i in rest: T[i] = [to.get(a, a) for a in T[i]]; at[q].add(i)
                at[p] = set()
            if not n: break
        k = [i for i in range(len(T)) if live[i]]; S['T'][sel[k]] = first[np.array([T[i] for i in k])]; out.append(sel[k])
    m = np.zeros(was, bool); m[np.concatenate(out)] = True; take(S, m); print('  slimmed', was, 'to', len(S['T']), 'triangles')
# fewer triangles where nobody can tell: vertices slide along an edge onto their neighbour as long as every removed vertex stays within `tol` metres of the new surface, its texels
# within 3 tol of where they were and its normal within 6 degrees; outlines, texture seams and hard edges only shorten along themselves
def thin(S, m, tol):
    T = S['T'][m]; used, t = np.unique(T, return_inverse=True); X, N, U = (S[k][used] for k in 'VNU'); t = np.array(t).reshape(-1, 3); part = np.zeros(len(used)); part[t.ravel()] = np.repeat(S['part'][m] * 1000 + S['n'][m], 3)
    row, w = np.unique(np.c_[np.round(X * 1e7), np.round(N, 3), np.round(U, 6), part], axis=0, return_index=True, return_inverse=True)[1:]; X, N, U = X[row], N[row], U[row]; W = np.array(w).ravel()[t].tolist(); P = np.unique(np.c_[np.round(X * 1e7), part[row]], axis=0, return_inverse=True)[1].ravel().tolist()
    x = X[np.array(W)]; ar = np.linalg.norm(np.cross(x[:, 1] - x[:, 0], x[:, 2] - x[:, 0]), axis=1); live = [a > 1e-14 and len({P[k] for k in q}) == 3 for a, q in zip(ar, W)]; u = U[np.array(W)]; e, f = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; per = math.sqrt(ar.sum() / max(np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum(), 1e-12))   # metres per unit of u, v
    at = [set() for _ in range(max(P) + 1)]; gone = [[] for _ in W]
    for i, q in enumerate(W):
        if live[i]:
            for k in q: at[P[k]].add(i)
    def ring(a): return {P[k] for i in at[a] for k in W[i]} - {a}
    def test(a, b):   # what moving a onto b costs (up to 1 is allowed) and the triangles it leaves
        A = at[a]; E = A & at[b]
        if not E or len(E) > 2 or len(ring(a) & ring(b)) != len(E): return None
        if len(E) == 1 or any(len(at[a] & at[c]) == 1 for c in ring(a)):   # an outline: only along it
            if len(E) != 1: return None
        to = {}
        for i in E:
            q = {P[k]: k for k in W[i]}
            if to.setdefault(q[a], q[b]) != q[b]: return None
        keep = [i for i in A if i not in E]
        if not keep: return None
        new = []
        for i in keep:
            q = []
            for k in W[i]:
                if P[k] == a: k = to.get(k, -1)
                if k < 0: return None
                q.append(k)
            new.append(q)
        n = np.array(new); x0 = X[np.array([W[i] for i in keep])]; x1 = X[n]; e1, e2 = x1[:, 1] - x1[:, 0], x1[:, 2] - x1[:, 0]; c0 = np.cross(x0[:, 1] - x0[:, 0], x0[:, 2] - x0[:, 0]); c1 = np.cross(e1, e2); l0 = np.sqrt((c0 * c0).sum(1)); l1 = np.sqrt((c1 * c1).sum(1))
        if (l1 < 1e-11).any() or ((c0 * c1).sum(1) < .9 * l0 * l1).any(): return None
        s = np.array([*{k for i in A for k in W[i] if P[k] == a}, *{k for i in A for k in gone[i]}]); d = X[s][:, None] - x1[None, :, 0]; n1 = c1 / l1[:, None]; h = (d * n1).sum(2); v = (np.cross(d, e2[None]) * n1).sum(2) / l1; z = (np.cross(e1[None], d) * n1).sum(2) / l1; B = np.stack([1 - v - z, v, z], 2); B = np.maximum(B, 0); B /= B.sum(2, keepdims=True)
        q = np.einsum('ijk,jkl->ijl', B, x1) - X[s][:, None]; uv = np.einsum('ijk,jkl->ijl', B, U[n]) - U[s][:, None]; nn = np.einsum('ijk,jkl->ijl', B, N[n]); nn /= np.maximum(np.sqrt((nn * nn).sum(2, keepdims=True)), 1e-9)
        c = np.maximum(np.maximum(np.sqrt((q * q).sum(2)) / tol, np.sqrt((uv * uv).sum(2)) * per / (3 * tol)), (1 - (nn * N[s][:, None]).sum(2)) / .0055); j = c.argmin(1); return c[np.arange(len(s)), j].max(), keep, new, E, s, j
    heap = []; age = [0] * len(at)
    def ask(a):
        age[a] += 1; best = min(((r[0], b) for b in ring(a) for r in [test(a, b)] if r and r[0] <= 1), default=None)
        if best: heapq.heappush(heap, (best[0], a, best[1], age[a]))
    for a in range(len(at)):
        if at[a]: ask(a)
    while heap:
        _, a, b, g = heapq.heappop(heap)
        if g != age[a]: continue
        r = test(a, b)
        if not r or r[0] > 1: continue
        _, keep, new, E, s, j = r; near = ring(a)
        for i in E:
            for k in W[i]: at[P[k]].discard(i)
            live[i] = False
        for i in keep: at[a].discard(i); gone[i] = []
        for i, q in zip(keep, new):
            W[i] = q
            for k in q: at[P[k]].add(i)
        for k, l in zip(s.tolist(), j.tolist()): gone[keep[l]].append(k)
        age[a] += 1
        for c in near | {b}:
            if at[c]: ask(c)
    # back into the gun, with vertices of its own
    o = len(S['V']); S['V'], S['N'], S['U'] = np.r_[S['V'], X], np.r_[S['N'], N], np.r_[S['U'], U]; S['T'][m] = np.array(W) + o; i = np.nonzero(m)[0]; ok = np.ones(len(S['T']), bool); ok[i[~np.array(live)]] = False; print('  thinned', len(i), 'to', sum(live), 'triangles'); take(S, ok)
# the maps of a source material, its factors worked in: colour, occlusion / rough / metal, normal (OpenGL)
def maps(S, i, c):
    g = S['g']; n = len(g['materials'])
    if i >= n: return S['extra'][i - n]
    m = g['materials'][i]; pb = m.get('pbrMetallicRoughness', {}); f = pb.get('baseColorFactor', [1, 1, 1, 1])[:3]; one = lambda v: Image.new('RGB', (64, 64), tuple(int(x * 255 + .5) for x in v))
    col = S['image'](pb['baseColorTexture'])[0].convert('RGB') if 'baseColorTexture' in pb else one((1, 1, 1))
    if min(f) < .999: col = Image.fromarray((np.asarray(col, np.float32) * np.array(f, np.float32) ** (1 / 2.2) + .5).astype(np.uint8))
    a = np.asarray(S['image'](pb['metallicRoughnessTexture'])[0].convert('RGB') if 'metallicRoughnessTexture' in pb else one((1, 1, 1))).copy(); a[..., 0] = 255
    if 'occlusionTexture' in m: o = S['image'](m['occlusionTexture'])[0].convert('RGB'); a[..., 0] = np.asarray(o if o.size == (a.shape[1], a.shape[0]) else o.resize((a.shape[1], a.shape[0]), Image.LANCZOS))[..., 0]
    a[..., 1] = a[..., 1] * float(pb.get('roughnessFactor', 1)); a[..., 2] = a[..., 2] * float(pb.get('metallicFactor', 1)); nrm = one((.5, .5, 1))
    if 'normalTexture' in m:
        nrm = S['image'](m['normalTexture'])[0].convert('RGB')
        if S['flip']: b = np.asarray(nrm).copy(); b[..., 1] = 255 - b[..., 1]; nrm = Image.fromarray(b)
    return dict(name=m.get('name', ''), col=col, mr=Image.fromarray(a), nrm=nrm, ns=m.get('normalTexture', {}).get('scale', 1))
def turned(S, ms, c):   # do the normal maps have their green channel the DirectX way? one answer for the whole gun
    if 'nrm' in c: return c['nrm'] == 'dx'
    g = S['g']['materials']; r = {g[m].get('name'): green_up(S['image'](g[m]['normalTexture'])[0].convert('RGB')) for m in ms if m < len(g) and 'normalTexture' in g[m]}; up, down = np.sum([*r.values(), (0, 0)], 0); print('  normal maps: curl as OpenGL %.4f, as DirectX %.4f,' % (up, down), 'flipped' if down < up else 'kept'); return down < up
def level(a, s):   # normal map: strength, back to unit length
    v = np.asarray(a, np.float32) / 127.5 - 1; v = v * np.array([s, s, 1], np.float32); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
# lays the used pieces (charts) of all textures out in one square of Z texels, each at the same texels per metre times its weight; charts that share texels stay together
def pack(S, M, Z, c):
    T, U = S['T'], S['U']; vm = np.zeros(len(U)); vm[T.ravel()] = np.repeat(S['m'], 3); ch = join(np.unique(np.c_[np.round(U * 32768), vm], axis=0, return_inverse=True)[1].ravel(), T); wt = np.ones(len(T)); size = {m: np.array(x['nrm'].size if x['nrm'].size[0] > 64 else x['col'].size, float) for m, x in M.items()}
    for s, w in c.get('texel', []): wt[pick(S, s)] = w
    Q = U[T] * np.array([size[m] for m in S['m']])[:, None]; X = S['V'][T]; A3 = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) / 2; e, f = Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]; AU = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2
    k = ch.max() + 1; lo = np.full((k, 2), 1e9); hi = -lo; np.minimum.at(lo, ch, Q.min(1)); np.maximum.at(hi, ch, Q.max(1)); mt = np.zeros(k, int); mt[ch] = S['m']; sh = np.array([size[m] for m in mt]); sh = np.floor((lo + hi) / 2 / sh) * sh; Q -= sh[ch][:, None]; lo -= sh; hi -= sh
    par = list(range(k)); ar = np.prod(hi - lo + .5, axis=1)
    for a in range(k):
        o = np.prod(np.maximum(np.minimum(hi, hi[a]) - np.maximum(lo, lo[a]), 0), axis=1); 
        for b in np.nonzero((o > .5 * np.minimum(ar, ar[a])) & (mt == mt[a]))[0].tolist(): par[find(par, b)] = find(par, a)
    ch = np.unique([find(par, a) for a in ch.tolist()], return_inverse=True)[1]; k = ch.max() + 1; lo = np.full((k, 2), 1e9); hi = -lo; np.minimum.at(lo, ch, Q.min(1)); np.maximum.at(hi, ch, Q.max(1)); mt = np.zeros(k, int); mt[ch] = S['m']; w = np.zeros(k); np.maximum.at(w, ch, wt)
    sc = np.sqrt(np.bincount(ch, A3) / np.maximum(np.bincount(ch, AU), 1e-6)) * w; own = [np.nonzero(ch == i)[0] for i in range(k)]; C = 4; G = Z // C; PAD = 3; D = 1.25 * Z / math.sqrt((np.bincount(ch, AU) * sc ** 2).sum())
    while True:   # texels per metre go down until everything fits
        r = np.minimum(sc * D, 1.5); wh = np.ceil((hi - lo) * r[:, None]).astype(int) + 2 * PAD + 1; occ = np.zeros((G, G)); org = np.zeros((k, 2), int); masks = {}; fit = wh.max() <= Z
        for i in np.argsort(-(wh[:, 0] * wh[:, 1])).tolist() if fit else []:
            im = Image.new('L', tuple(wh[i].tolist())); d = ImageDraw.Draw(im)
            for q in ((Q[own[i]] - lo[i]) * r[i] + PAD).reshape(-1, 6).tolist(): d.polygon(q, fill=255); d.line(q + q[:2], fill=255, width=2 * PAD)
            m = np.asarray(im) > 0; masks[i] = m; h, b = -(-m.shape[0] // C), -(-m.shape[1] // C); z = np.zeros((h * C, b * C), bool); z[:m.shape[0], :m.shape[1]] = m; z = z.reshape(h, C, b, C).any((1, 3)); y = np.fft.irfft2(np.fft.rfft2(occ) * np.conj(np.fft.rfft2(z, (G, G))), (G, G))[:G - h + 1, :G - b + 1] < .5
            if not y.any(): fit = False; break
            j = int(y.argmax()); j = (j // y.shape[1], j % y.shape[1]); occ[j[0]:j[0] + h, j[1]:j[1] + b] += z; org[i] = (j[1] * C, j[0] * C)
        if fit: break
        D *= .965
    print('  packed', k, 'charts,', '%.0f texels per 10 cm,' % (D / 10), '%d%% full' % (occ.mean() * 100)); out = {x: np.zeros((Z, Z, 3), np.uint8) for x in ('col', 'mr', 'nrm')}
    for i in range(k):
        y, x = masks[i].shape; m = M[mt[i]]; o = org[i]
        for role in out:
            im = m[role]; f = np.array(im.size) / size[mt[i]]; a = (lo[i] - PAD / r[i]) * f; b = a + np.array([x, y]) / r[i] * f; p, q = np.floor(a).astype(int), np.ceil(b).astype(int) + 1; full = (p >= 0).all() and (q <= im.size).all(); 
            cr = im.crop((*p.tolist(), *q.tolist())) if full else Image.fromarray(np.asarray(im)[np.arange(p[1], q[1]) % im.size[1]][:, np.arange(p[0], q[0]) % im.size[0]])
            z = np.asarray(cr.resize((x, y), Image.LANCZOS, box=(*(a - p).tolist(), *(b - p).tolist())))
            if role == 'nrm' and m['ns'] != 1: z = ((level(z, m['ns']) + 1) * 127.5 + .5).astype(np.uint8)
            out[role][o[1]:o[1] + y, o[0]:o[0] + x][masks[i]] = z[masks[i]]
    N = U.copy(); N[T.ravel()] = (((Q - lo[ch][:, None]) * r[ch][:, None, None] + PAD + org[ch][:, None]) / Z).reshape(-1, 2); S['U'] = N; return out
def raster(Q, Z, grow=4):   # which triangle and where in it, for every texel; grown a little past the edges
    ids = np.full((Z, Z), -1, np.int32); bc = np.zeros((Z, Z, 3), np.float32); best = np.full((Z, Z), -9., np.float32)
    for i, q in enumerate(Q):
        x0, y0 = np.maximum(np.floor(q.min(0) - 1), 0).astype(int); x1, y1 = np.minimum(np.ceil(q.max(0) + 1), Z).astype(int); d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
        if x1 <= x0 or y1 <= y0 or abs(d) < 1e-9: continue
        X = np.arange(x0, x1) + .5; Y = (np.arange(y0, y1) + .5)[:, None]; b = [((q[(k + 1) % 3, 0] - X) * (q[(k + 2) % 3, 1] - Y) - (q[(k + 2) % 3, 0] - X) * (q[(k + 1) % 3, 1] - Y)) / d for k in range(3)]; s = np.min([b[k] * abs(d) / max(math.hypot(*(q[(k + 2) % 3] - q[(k + 1) % 3])), 1e-9) for k in range(3)], 0); w = best[y0:y1, x0:x1]; m = (s > -.75) & (s > w)
        w[m] = s[m]; ids[y0:y1, x0:x1][m] = i; bc[y0:y1, x0:x1][m] = np.stack(b, -1)[m]
    for _ in range(grow):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)): m = (ids < 0) & (np.roll(ids, st, ax) >= 0); ids[m] = np.roll(ids, st, ax)[m]; bc[m] = np.roll(bc, st, ax)[m]
    return ids, bc
def heal(a, m):   # the texels m from the ones around them, inwards
    a = a.copy(); todo = m.copy()
    while todo.any() and not todo.all():
        s = np.zeros_like(a); n = np.zeros(a.shape[:2])
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)): k = ~np.roll(todo, st, ax); s += np.roll(a, st, ax) * k[..., None]; n += k
        e = todo & (n > 0); a[e] = s[e] / n[e][:, None]; todo &= ~e
    return a

def fill(maps, m, at, src, z0, z1):   # the texels m from those of the two strips src that lie at nearly the same x and y, one running into the other from z0 to z1
    A = at[m]; w = np.array([1, 1, .04]); i = []; t = np.clip((A[:, 2:] - z0) / (z1 - z0), 0, 1)
    for s in src: B = at[s][None]; i.append(np.concatenate([np.argpartition(((A[k:k + 500, None] - B) ** 2 * w).sum(-1), 6, axis=1)[:, :6] for k in range(0, len(A), 500)]))
    for a in maps: a[m] = a[src[0]][i[0]].mean(1) * (1 - t) + a[src[1]][i[1]].mean(1) * t
def bake_pistol(wid):
    c = PIST[wid]; S = source(c); g = S['g']; nm = lambda v: v if isinstance(v, list) else [v]
    if LIST:
        for i in dict.fromkeys(S['n'].tolist()):
            print('  node', i, '/'.join(str(x) for x in g['over'][i][1:4:2]), sorted({g['materials'][m].get('name') for m in S['m'][S['n'] == i].tolist()}))
            for k in sorted(set(S['isl'][S['n'] == i].tolist()), key=lambda k: -S['cnt'][k]): j = {g['nodes'][x].get('name') for x in S['j'][S['isl'] == k].tolist() if x >= 0}; print('    %5d tris' % S['cnt'][k], np.round(S['lo'][k], 4).tolist(), np.round(S['hi'][k], 4).tolist(), *sorted(j))
        return
    for m, o in [(pick(S, nm(s)), o) for s, o in c.get('copy', [])]:   # doubled triangles, moved: pieces of their own for the selectors below
        v, t = np.unique(S['T'][m], return_inverse=True); r = np.array(o.get('rot', np.eye(3))); ab = np.array(o.get('about', (0, 0, 0)), float); S['T'] = np.r_[S['T'], t.reshape(-1, 3) + len(S['V'])]; S['V'] = np.r_[S['V'], (S['V'][v] - ab) @ r.T + ab + np.array(o.get('move', (0, 0, 0)))]; S['N'] = np.r_[S['N'], S['N'][v] @ r.T]; S['U'] = np.r_[S['U'], S['U'][v]]
        for k in 'nmj': S[k] = np.r_[S[k], S[k][m]]
        S['isl'] = np.r_[S['isl'], np.full(m.sum(), S['isl'].max() + 1)]; boxes(S)
    names = ['body', *c['parts']]; S['part'] = np.zeros(len(S['T']), int); free = np.ones(len(S['T']), bool); gone = pick(S, nm(c.get('drop', [])))
    for i, p in enumerate(names[1:], 1): m = pick(S, nm(c['parts'][p][0])) & free & ~gone; S['part'][m] = i; free &= ~m
    moves = [(pick(S, nm(s)), o) for s, o in c.get('pose', [])]
    for m, o in moves:   # the moved triangles get vertices of their own
        v = np.unique(S['T'][m]); new = np.zeros(len(S['V']), int); new[v] = np.arange(len(v)) + len(S['V']); S['T'][m] = new[S['T'][m]]; r = np.array(o.get('rot', np.eye(3))); ab = np.array(o.get('about', (0, 0, 0)), float); P = (S['V'][v] - ab) @ r.T + ab + np.array(o.get('move', (0, 0, 0))); P[:, 1] = np.minimum(P[:, 1], o.get('top', np.inf)); S['V'] = np.r_[S['V'], P]; S['N'] = np.r_[S['N'], S['N'][v] @ r.T]; S['U'] = np.r_[S['U'], S['U'][v]]
    take(S, ~gone); none = [p for i, p in enumerate(names) if not (S['part'] == i).any()]
    if none: sys.exit('  no triangles for %s: check the selectors (--list prints the pieces)' % ', '.join(none))
    for a in c.get('add', []): shape(S, a, names.index(a.get('part', 'body')))
    boxes(S)
    if c.get('cull'): cull(S, names, c)
    if c.get('slim'): slim(S, c['slim'])
    for x, tol in c.get('thin', []): thin(S, pick(S, x), tol)
    for p, x in c.get('split', {}).items(): S['part'][pick(S, nm(x[0]))] = len(names); names.append(p); c['parts'][p] = x
    sz = c.get('size', (1024, 1024, 512)); Z = sz[0]; ms = sorted(set(S['m'].tolist())); S['flip'] = turned(S, ms, c); M = {m: maps(S, m, c) for m in ms}
    if len(M) > 1 or c.get('pack'): out = pack(S, M, Z, c)
    else: m = next(iter(M.values())); out = {k: np.asarray(m[k].resize((Z, Z), Image.LANCZOS)) for k in ('col', 'mr', 'nrm')}; out['nrm'] = ((level(out['nrm'], m['ns']) + 1) * 127.5 + .5).astype(np.uint8)
    # painting, texel by texel: which face it lies on and where on the gun
    T, U = S['T'], S['U']; Q = U[T]; ids, bc = raster((Q - np.floor(Q.mean(1, keepdims=True))) * Z, Z); on = ids >= 0; at = np.einsum('ijk,ijkl->ijl', bc, S['V'][T][ids]); col = out['col'].astype(np.float32) / 255; mr = out['mr'].astype(np.float32) / 255; nr = level(out['nrm'], 1)
    if c.get('ao'): col *= 1 - c['ao'] * (1 - mr[..., :1])
    for s, o in c.get('paint', []):
        m = np.zeros((Z, Z), bool)
        for x in nm(s):
            k = pick(S, x, True)[ids] & on
            if isinstance(x, dict) and x.get('by') == 'tex': k &= ((at >= np.array(x['box'][0])) & (at <= np.array(x['box'][1]))).all(-1)
            m |= k
        if not m.any(): print('  paint: nothing at', s); continue
        if o.get('heal'): col = heal(col, m); mr = heal(mr, m)
        if o.get('extrude'): lo, hi = np.array(x['box']); d = np.array((0, 0, o['extrude'])); near = lambda a, b: pick(S, {k: v for k, v in x.items() if k != 'box'}, True)[ids] & on & ((at >= a) & (at < b)).all(-1); fill([col, mr, nr], m, at, [near(lo - d, (hi[0], hi[1], lo[2])), near((lo[0], lo[1], hi[2]), hi + d)], lo[2], hi[2])
        k = o.get('k', 1); a = col[m]
        if 'sat' in o: a = a.mean(-1, keepdims=True) * (1 - o['sat']) + a * o['sat']
        a = a * np.array(o.get('gain', 1)) + np.array(o.get('add', 0))
        if 'set' in o: a = a * (1 - k) + k * np.array(o['set'])
        if 'fn' in o: a = o['fn'](a, at[m])
        col[m] = np.clip(a, 0, 1); r = mr[m]
        if 'rough' in o: r[:, 1] = r[:, 1] * (1 - k) + k * o['rough']
        r[:, 1] = np.clip(r[:, 1] * o.get('rgain', 1), o.get('rmin', 0), o.get('rmax', 1))
        if 'metal' in o: r[:, 2] = o['metal']
        mr[m] = r
        if 'flat' in o: nr[m] = nr[m] * (1 - o['flat']) + np.array([0, 0, 1]) * o['flat']
    # nothing is drawn from the rest of the texture: one flat colour there keeps the file small
    col[~on] = np.median(col[on], 0); mr[~on] = np.median(mr[on], 0); nr[~on] = (0, 0, 1); mr[..., 0] = 1; nr /= np.maximum(np.linalg.norm(nr, axis=-1, keepdims=True), 1e-6); u8 = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8))
    print('  colour median', np.round(np.median(col[on], 0), 3).tolist(), 'rough %.2f' % np.median(mr[on][:, 1]), 'metal %.2f' % mr[on][:, 2].mean(), 'texture used %d%%' % (on.mean() * 100))
    J, blob, accessor, tex = gltf(); qs = c.get('q', (88, 88, 88)); J['materials'].append({'name': wid, 'pbrMetallicRoughness': {'baseColorTexture': tex(u8(col), sz[0], qs[0]), 'metallicRoughnessTexture': tex(u8(mr), sz[2], qs[2])}, 'normalTexture': tex(u8(nr / 2 + .5), sz[1], qs[1]), **({'doubleSided': True} if c.get('double') else {})})
    for i, p in enumerate(names):
        t = T[S['part'] == i]; piv = np.array(c['parts'][p][1] if i else (0, 0, 0), float)
        if not len(t): print('  no triangles for', p); continue
        v, I = np.unique(t, return_inverse=True); rows, inv = np.unique(np.c_[S['V'][v] - piv, S['N'][v], U[v]].astype(np.float32).round(6), axis=0, return_inverse=True); I = inv.ravel()[I.ravel()]
        V, N, W2 = (np.ascontiguousarray(rows[:, a]).astype(np.float32) for a in (slice(0, 3), slice(3, 6), slice(6, 8)))
        J['meshes'].append({'primitives': [{'attributes': {'POSITION': accessor(V, 'VEC3', 5126, 34962, True), 'NORMAL': accessor(N, 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(W2, 'VEC2', 5126, 34962)}, 'indices': accessor(I.astype(np.uint16) if len(V) < 65536 else I.astype(np.uint32), 'SCALAR', 5123 if len(V) < 65536 else 5125, 34963), 'material': 0}]})
        J['nodes'].append({'name': p, 'mesh': len(J['meshes']) - 1, 'translation': piv.tolist()}); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1); print('  %-8s %5d tris %5d verts  box' % (p, len(t), len(V)), np.round(V.min(0) + piv, 4).tolist(), np.round(V.max(0) + piv, 4).tolist())
    save(wid, J, blob)

if __name__ == '__main__':
    for wid in ARG[1:] or [*W, *PIST]: print(wid); (bake if wid in W else bake_pistol)(wid)
