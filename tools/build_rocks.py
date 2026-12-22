"""Reduces CC0 rock scans to game LODs and regrades them to one alpine palette."""
import bpy, sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from glbio import Glb, normals
SRC, OUT, TEX = sys.argv[1:4]; g = Glb()
R = {'mountainside': ('mountain', [(None, 4200, 900)], 1024), 'namaqualand_cliff_02': ('cliffB', [(None, 4200, 900)], 1024), 'namaqualand_cliff_01': ('blocks', [(None, 2400, 500)], 1024), 'rock_face_01': ('faceA', [(None, 2200, 460)], 1024),
     'rock_face_02': ('faceB', [(None, 2000, 420)], 1024), 'boulder_01': ('boulder', [(None, 900, 200)], 512), 'rock_moss_set_01': ('mossy', [('rock_moss_set_01_rock01', 700, 160), ('rock_moss_set_01_rock04', 700, 160), ('rock_moss_set_01_rock05', 700, 160)], 1024)}
for n, (mat, items, size) in R.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{n}/{n}.gltf')
    for k, (oname, *lods) in enumerate(items):
        o = bpy.data.objects[oname] if oname else next(x for x in bpy.data.objects if x.type == 'MESH')
        for l, target in enumerate(lods):
            d = o.copy(); d.data = o.data.copy(); bpy.context.collection.objects.link(d); w = d.modifiers.new('w', 'WELD'); w.merge_threshold = .0005; m = d.modifiers.new('d', 'DECIMATE'); tris = sum(len(p.vertices) - 2 for p in d.data.polygons); m.ratio = target / tris; m.use_collapse_triangulate = True
            me = d.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); L = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', L); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); UV = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', UV); UV = UV.reshape(-1, 2); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T)
            VN = normals(V, L[T].reshape(-1, 3)); key = np.column_stack([L, np.round(UV * 8192).astype(int)]); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P = V[L[first]]; N = VN[L[first]]; c = (V.min(0) + V.max(0)) / 2; P = P - [c[0], c[1], V[:, 2].min()]
            yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); UVf = UV[first].copy(); g.add(f'{mat}{k if len(items) > 1 else ""}_{l}', [(mat, yup(P), yup(N), UVf, inv.reshape(-1)[T].reshape(-1, 3), {})]); print(mat, k, l, len(T) // 3, (V.max(0) - V.min(0)).round(1))
    t = f'{SRC}/{n}/textures/'; f = lambda s: next(t + x for x in os.listdir(t) if s in x); d = cv2.imread(f('diff')).astype(np.float32) / 255; nn = cv2.imread(f('nor_gl')).astype(np.float32) / 255; a = cv2.imread(f('arm') if any('arm' in x for x in os.listdir(t)) else f('rough')).astype(np.float32) / 255
    lin = d ** 2.2; m = lin.mean(2, keepdims=True); sat = .5 if mat in ('mossy', 'faceB') else .3; lin = m + (lin - m) * sat; lin *= .17 / lin.mean(); lin *= np.array([1.03, 1., .985]); d = np.clip(lin, 0, 1) ** (1 / 2.2) * (.5 + .5 * a[..., 2:3]); nr = np.dstack([a[..., 1], nn[..., 1], nn[..., 2]])
    for s, im, q in (('', d, 84), ('_n', nr, 88)): cv2.imwrite(f'{TEX}/r_{mat}{s}.webp', (np.clip(cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA), 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
g.save(OUT)
