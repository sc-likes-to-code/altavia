"""Bakes ambient occlusion into vertex colours. usage: bake_ao.py in.glb out.glb  (bpy)"""
import sys, bpy, numpy as np, json, struct
from mathutils.bvhtree import BVHTree
sys.path.insert(0, __file__.rsplit('/', 1)[0]); a, b = sys.argv[1:3]
D = open(a, 'rb').read(); jl = struct.unpack('<I', D[12:16])[0]; J = json.loads(D[20:20 + jl]); BIN = bytearray(D[28 + jl:]); CT = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3)
def acc(i): A = J['accessors'][i]; V = J['bufferViews'][A['bufferView']]; n = NC[A['type']]; dt = np.dtype(CT[A['componentType']]); st = V.get('byteStride', dt.itemsize * n); o = V.get('byteOffset', 0) + A.get('byteOffset', 0); return np.lib.stride_tricks.as_strided(np.frombuffer(BIN, dt, offset=o, count=1).copy() if False else np.ndarray((A['count'], n), dt, bytes(BIN), o, (st, dt.itemsize)), (A['count'], n)).copy()
prims = []
for nd in J['nodes']:
    if 'mesh' not in nd: continue
    t = np.array(nd.get('translation', (0, 0, 0)))
    for p in J['meshes'][nd['mesh']]['primitives']: prims.append([nd.get('name', ''), J['materials'][p['material']]['name'], acc(p['attributes']['POSITION']).astype(float) + t, acc(p['attributes']['NORMAL']).astype(float), acc(p['indices']).reshape(-1, 3), p])
see = {'glass', 'lens'}; V = []; F = []; n = 0
for nm, mt, P, N, I, p in prims:
    if mt in see or nm.startswith(('wing', 'aero', 'road', 'rim_')): continue
    V.append(P); F.append(I + n); n += len(P)
V = np.vstack(V); g = np.array([[-6, 0, -6], [6, 0, -6], [6, 0, 6], [-6, 0, 6]], float); F = np.vstack(F + [np.array([[n, n + 1, n + 2], [n, n + 2, n + 3]])]); tree = BVHTree.FromPolygons(np.vstack([V, g]).tolist(), F.tolist()); K = 40; k = np.arange(K) + .5; ph = k * 2.399963; r = np.sqrt(k / K); H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1); REACH = .9
for nm, mt, P, N, I, p in prims:
    out = np.ones(len(P)); up = np.where(np.abs(N[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]]); T = np.cross(up, N); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; B = np.cross(N, T); key = {}
    if mt not in see and not nm.startswith('rim_'):
        for i in range(len(P)):
            h = 0.; o = P[i] + N[i] * .006; d = T[i] * H[:, :1] + B[i] * H[:, 1:2] + N[i] * H[:, 2:]
            for q in d: _, _, _, ds = tree.ray_cast(o, q, REACH); h += 1 if ds is None else min(1, ds / REACH) ** 1.5
            out[i] = h / K
    c = np.clip(out * 1.05, 0, 1); C = (np.stack([c, c, c, np.ones_like(c)], 1) * 255).round().astype('u1'); o = len(BIN); BIN += C.tobytes(); J['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=C.nbytes, target=34962)); J['accessors'].append(dict(bufferView=len(J['bufferViews']) - 1, componentType=5121, normalized=True, count=len(C), type='VEC4')); p['attributes']['COLOR_0'] = len(J['accessors']) - 1
J['buffers'][0]['byteLength'] = len(BIN); js = json.dumps(J).encode(); js += b' ' * (-len(js) % 4); BIN += b'\0' * (-len(BIN) % 4); open(b, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(BIN)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(BIN), b'BIN\0') + bytes(BIN)); print(b.split('/')[-1], sum(len(q[2]) for q in prims), 'verts')
