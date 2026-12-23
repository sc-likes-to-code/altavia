"""Bakes soft shadowing into a cockpit, with the roof in place, then drops the roof. usage: bake_kit.py in.glb out.glb  (bpy)"""
import sys, bpy, numpy as np, json, struct
from mathutils.bvhtree import BVHTree
a, b = sys.argv[1:3]; D = open(a, 'rb').read(); jl = struct.unpack('<I', D[12:16])[0]; J = json.loads(D[20:20 + jl]); BIN = bytearray(D[28 + jl:]); CT = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4); RAW = bytes(BIN)
def acc(i): A = J['accessors'][i]; V = J['bufferViews'][A['bufferView']]; n = NC[A['type']]; dt = np.dtype(CT[A['componentType']]); st = V.get('byteStride', dt.itemsize * n); return np.ndarray((A['count'], n), dt, RAW, V.get('byteOffset', 0) + A.get('byteOffset', 0), (st, dt.itemsize)).copy()
prims = []
for nd in J['nodes']:
    if 'mesh' in nd:
        for p in J['meshes'][nd['mesh']]['primitives']: prims.append([nd.get('name', ''), J['materials'][p['material']]['name'], acc(p['attributes']['POSITION']).astype(float) + np.array(nd.get('translation', (0, 0, 0))), acc(p['attributes']['NORMAL']).astype(float), acc(p['indices']).reshape(-1, 3), p])
fine = {'stitch', 'lens', 'icons', 'dial', 'crest', 'needle', 'needlew', 'ambient', 'glass'}
def tree(f):
    V, F, n = [], [], 0
    for nm, mt, P, N, I, p in prims:
        if mt in fine or not f(nm): continue
        V.append(P); F.append(I + n); n += len(P)
    return BVHTree.FromPolygons(np.vstack(V).tolist(), np.vstack(F).tolist())
still = ('cabin', 'body', 'lever'); T0 = tree(lambda n: n in still); T1 = tree(lambda n: n in still or n in ('steering', 'padL', 'padR')); T2 = tree(lambda n: n.startswith(('hand', 'steering'))); K = 32; k = np.arange(K) + .5; ph = k * 2.399963; r = np.sqrt(k / K); H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
for nm, mt, P, N, I, p in prims:
    if nm == 'body': continue
    out = np.ones(len(P)); up = np.where(np.abs(N[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]]); T = np.cross(up, N); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; B = np.cross(N, T); R = .50 if not nm.startswith('hand') else .12; tr = T2 if nm.startswith('hand') else T1 if nm in ('steering', 'padL', 'padR') else T0
    if mt not in fine and not nm.startswith(('arm', 'n_')):
        W = T[:, None] * H[None, :, :1] + B[:, None] * H[None, :, 1:2] + N[:, None] * H[None, :, 2:]; O = P + N * .0022; cast = tr.ray_cast; Ol, Wl = O.tolist(), W.tolist()
        for i in range(len(P)):
            h = 0.; o = Ol[i]
            for q in Wl[i]: d = cast(o, q, R)[3]; h += 1 if d is None else (d / R) ** .8
            out[i] = h / K
    c = np.clip(out * 1.06, 0, 1); C = (np.stack([c, c, c, np.ones_like(c)], 1) * 255).round().astype('u1'); o = len(BIN); BIN += C.tobytes(); J['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=C.nbytes, target=34962)); J['accessors'].append(dict(bufferView=len(J['bufferViews']) - 1, componentType=5121, normalized=True, count=len(C), type='VEC4')); p['attributes']['COLOR_0'] = len(J['accessors']) - 1
keep = [i for i, nd in enumerate(J['nodes']) if nd.get('name') != 'body']; J['scenes'][0]['nodes'] = keep
J['buffers'][0]['byteLength'] = len(BIN); js = json.dumps(J).encode(); js += b' ' * (-len(js) % 4); BIN += b'\0' * (-len(BIN) % 4); open(b, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(BIN)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(BIN), b'BIN\0') + bytes(BIN)); print(b.split('/')[-1], sum(len(q[2]) for q in prims), 'verts')
