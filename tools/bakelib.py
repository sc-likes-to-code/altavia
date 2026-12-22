"""Shared helpers for baking CC0 scans to foliage cards (albedo with soft occlusion, plus alpha)."""
import bpy, bmesh, sys, math, os, numpy as np
from mathutils import Vector
SRC, OUT = sys.argv[1], sys.argv[2]
def load(n, AO=.35, reset=True):
    if reset: bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{n}/{n}.gltf')
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False; s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'; s.cycles.transparent_max_bounces = 24; s.cycles.max_bounces = 2; s.render.image_settings.color_mode = 'RGBA'; s.render.filter_size = 1.1
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        ci = b.inputs['Base Color']; ai = b.inputs['Alpha']; col = ci.links[0].from_socket if ci.links else None; al = ai.links[0].from_socket if ai.links else None
        em = nt.nodes.new('ShaderNodeEmission'); ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = AO; ao.samples = 6
        if col: nt.links.new(col, ao.inputs['Color'])
        else: ao.inputs['Color'].default_value = ci.default_value
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[0].default_value = .62
        if col: nt.links.new(col, mx.inputs[6])
        nt.links.new(ao.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], em.inputs['Color'])
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); ms = nt.nodes.new('ShaderNodeMixShader')
        if al: nt.links.new(al, ms.inputs[0])
        else: ms.inputs[0].default_value = 1
        nt.links.new(tr.outputs[0], ms.inputs[1]); nt.links.new(em.outputs[0], ms.inputs[2]); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); nt.links.new(ms.outputs[0], out.inputs['Surface'])
def cut(o, test):
    """New object holding only the faces whose centre passes test(centres Nx3)."""
    me = o.data; n = len(me.polygons); c = np.empty(n * 3, np.float32); me.polygons.foreach_get('center', c); keep = test(c.reshape(-1, 3))
    d = o.copy(); d.data = me.copy(); bpy.context.collection.objects.link(d); bm = bmesh.new(); bm.from_mesh(d.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(~keep)[0]], context='FACES'); bm.to_mesh(d.data); bm.free(); return d
def centres(o):
    n = len(o.data.polygons); c = np.empty(n * 3, np.float32); o.data.polygons.foreach_get('center', c); return c.reshape(-1, 3)
def shoot(center, direction, up, size, path, res=512):
    s = bpy.context.scene; s.render.resolution_x = s.render.resolution_y = res; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = size; c.clip_end = 100
    o = bpy.data.objects.new('c', c); d = Vector(direction).normalized(); o.location = Vector(center) + d * 20; z = d; x = Vector(up).cross(z).normalized(); y = z.cross(x)
    from mathutils import Matrix
    o.rotation_euler = Matrix((x, y, z)).transposed().to_euler(); s.collection.objects.link(o); s.camera = o; s.render.filepath = path; bpy.ops.render.render(write_still=True)
