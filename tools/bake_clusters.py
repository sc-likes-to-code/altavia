"""Cuts chunks out of scanned CC0 trees and renders them to foliage cards."""
from bakelib import *
rs = np.random.default_rng(5); 
which = sys.argv[3]
if which == 'fir':
    load('fir_tree_01', .25); o = bpy.data.objects['fir_tree_01_a_LOD0']
    for x in bpy.data.objects: x.hide_render = True
    c = centres(o); print('z', c[:, 2].min(), c[:, 2].max()); ax = c[np.abs(c[:, 2] - 2) < .3].mean(0)
    k = 0
    for h, L in ((9.5, 3.0), (11.5, 2.7), (13.2, 2.3), (15.2, 1.7)):
        best, bn = 0, 0        # densest sector
        r = c - ax; rad = np.hypot(r[:, 0], r[:, 1]); an = np.arctan2(r[:, 1], r[:, 0]); hh = c[:, 2] - h + rad * .12
        for t in np.linspace(-3.14, 3.14, 48):
            m = (np.abs(hh) < .4) & (np.abs(np.angle(np.exp(1j * (an - t)))) < .33) & (rad > .3); q = m.sum() * (rad[m].max() if m.any() else 0)
            if q > bn: bn, best = q, t
        t = best
        def test(p):
            r = p - ax; rad = np.hypot(r[:, 0], r[:, 1]); d = np.array([math.cos(t), math.sin(t)]); along = r[:, 0] * d[0] + r[:, 1] * d[1]; side = np.abs(-r[:, 0] * d[1] + r[:, 1] * d[0])
            return (np.abs(p[:, 2] - h + rad * .12) < .42) & (along > .02) & (side < .18 + along * .42)
        d = cut(o, test); d.hide_render = False; dv = Vector((math.cos(t), math.sin(t), 0)); ctr = Vector((ax[0], ax[1], h - L * .06)) + dv * L * .5
        shoot(ctr, (0, 0, 1), dv, L, f'{OUT}/fir_{k}.png'); d.hide_render = True; k += 1
else:
    name, R, n = {'broad': ('jacaranda_tree', 1.5, 4), 'small': ('tree_small_02', .62, 4), 'olive': ('island_tree_01', .6, 4)}[which]
    load(name, R * .35); o = next(x for x in bpy.data.objects if x.type == 'MESH')
    for x in bpy.data.objects: x.hide_render = True
    mi = [i for i, m in enumerate(o.data.materials) if 'leaves' in m.name][0]; mat = np.empty(len(o.data.polygons), np.int32); o.data.polygons.foreach_get('material_index', mat); c = centres(o); lv = c[mat == mi]; mid = lv.mean(0)
    cand = lv[rs.choice(len(lv), 260, replace=False)]; den = np.array([(np.linalg.norm(lv[::23] - p, axis=1) < R * .8).sum() for p in cand]); order = np.argsort(-den); pick = []
    for i in order:
        if all(np.linalg.norm(cand[i] - q) > R * 1.6 for q in pick): pick.append(cand[i])
        if len(pick) == n: break
    for k, p in enumerate(pick):
        f = rs.uniform(.75, 1.05, 64)
        def test(q):
            r = q - p; a = np.arctan2(r[:, 2], np.hypot(r[:, 0], r[:, 1])); b = np.arctan2(r[:, 1], r[:, 0]); lim = R * (.86 + .16 * np.sin(b * 3 + k) * np.cos(a * 4 + k * 2)); return np.linalg.norm(r, axis=1) < lim
        d = cut(o, test); d.hide_render = False; out = Vector(p - mid); out.z *= .4; shoot(p, out + Vector((0, 0, .55 * out.length)), (0, 0, 1), R * 2.15, f'{OUT}/{which}_{k}.png'); d.hide_render = True
