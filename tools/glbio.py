"""Minimal GLB writer: named meshes with arbitrary float attributes. Geometry is compressed afterwards by pack.mjs."""
import json, struct, numpy as np
class Glb:
    def __init__(s): s.bin = bytearray(); s.j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[]); s.mats = {}
    def acc(s, a, target, idx=False):
        a = np.ascontiguousarray(a.astype(np.uint32 if idx else np.float32)); off = len(s.bin); s.bin += a.tobytes()
        while len(s.bin) % 4: s.bin.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=off, byteLength=a.nbytes, target=target)); n = 1 if a.ndim == 1 else a.shape[1]
        d = dict(bufferView=len(s.j['bufferViews']) - 1, componentType=5125 if idx else 5126, count=len(a), type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[n])
        if not idx and n == 3: d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def mat(s, name):
        if name not in s.mats: s.mats[name] = len(s.mats); s.j['materials'].append(dict(name=name))
        return s.mats[name]
    def add(s, name, prims, translation=None):
        """prims: list of (material, positions, normals, uvs|None, indices, {extra attributes})"""
        ps = []
        for m, P, N, UV, I, X in prims:
            if len(I) == 0: continue
            at = dict(POSITION=s.acc(P, 34962), NORMAL=s.acc(N, 34962))
            if UV is not None: at['TEXCOORD_0'] = s.acc(UV, 34962)
            for k, v in (X or {}).items(): at[k] = s.acc(v, 34962)
            ps.append(dict(attributes=at, indices=s.acc(np.asarray(I).ravel(), 34963, True), material=s.mat(m)))
        s.j['meshes'].append(dict(name=name, primitives=ps)); nd = dict(name=name, mesh=len(s.j['meshes']) - 1)
        if translation is not None: nd['translation'] = [float(v) for v in translation]
        s.j['nodes'].append(nd); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1)
    def save(s, path):
        s.j['buffers'] = [dict(byteLength=len(s.bin))]; js = json.dumps(s.j).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(s.bin)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(s.bin), b'BIN\0') + s.bin)
def normals(P, I):
    n = np.zeros_like(P); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); [np.add.at(n, I[:, k], f) for k in range(3)]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
