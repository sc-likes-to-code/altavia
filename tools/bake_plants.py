"""Side views of ground plants for one 4x2 card atlas."""
from bakelib import *
from mathutils import Matrix
rs = np.random.default_rng(11)
def scatter(names, n, w, d, smin, smax, tilt=.12):
    src = [o for o in bpy.data.objects if o.type == 'MESH' and any(o.name.startswith(k) for k in names)]
    for o in bpy.data.objects: o.hide_render = True
    out = []
    for i in range(n):
        o = src[rs.integers(len(src))]; c = bpy.data.objects.new('i', o.data); bpy.context.collection.objects.link(c); u = rs.uniform(-1, 1); c.location = (u * w / 2, rs.uniform(-d, d) / 2, 0); s = rs.uniform(smin, smax) * (1 - .35 * abs(u)); c.scale = (s,) * 3; c.rotation_euler = (rs.normal(0, tilt), rs.normal(0, tilt) + u * .2, rs.uniform(0, 6.28)); out.append(c)
    return out
def go(i, model, names, n, w, d, s0, s1, size, ao=.12, tilt=.12):
    load(model, ao); scatter(names, n, w, d, s0, s1, tilt); shoot((0, 0, size * .47), (0, -1, .22), (0, 0, 1), size, f'{OUT}/plant_{i}.png')
which = sys.argv[3]
if which == 'a':
    go(0, 'grass_medium_02', ['grass_medium_02_d', 'grass_medium_02_e', 'grass_medium_02_c'], 46, .85, .35, .9, 1.35, 1.05, .1)
    go(1, 'grass_medium_01', ['grass_medium_01_large'], 70, .75, .3, 1.6, 2.6, .95, .1)
if which == 'b':
    go(2, 'fern_02', ['fern_02_b', 'fern_02_c'], 2, .2, .1, .85, 1, 1.15, .2, .05)
    go(3, 'shrub_01', ['shrub_01'], 16, .5, .5, .9, 1.3, 1.0, .15, .06)
if which == 'c':
    go(4, 'shrub_02', ['shrub_02_a', 'shrub_02_c'], 5, .7, .5, .6, .85, 1.7, .2)
    go(5, 'periwinkle_plant', ['periwinkle_plant_01', 'periwinkle_plant_02', 'periwinkle_plant_03'], 16, .6, .3, .8, 1.25, .85, .1)
if which == 'd':
    go(6, 'shrub_04', ['shrub_04'], 18, .3, .3, 1.4, 2.0, .72, .15, .06)
    go(7, 'nettle_plant', ['nettle_plant_tall', 'nettle_plant_medium'], 40, .32, .16, 1, 1.5, .42, .06)
