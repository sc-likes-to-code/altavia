"""Grows the game's trees and bushes from baked foliage cards. Output: foliage.glb (raw), foliage atlas."""
import numpy as np, cv2, sys, math
from glbio import Glb, normals
BAKE, OUT, TEX = sys.argv[1], sys.argv[2], sys.argv[3]
TAU = 2 * math.pi
# ---------- atlases ----------
def atlas(cells, path, cols=4, res=512):
    rows = -(-len(cells) // cols); A = np.zeros((rows * res, cols * res, 4), np.float32)
    for i, (f, g) in enumerate(cells):
        a = cv2.imread(f'{BAKE}/{f}.png', -1).astype(np.float32) / 255; a = a[:, ::-1] if g.get('flip') else a; a = cv2.resize(a, (res, res), interpolation=cv2.INTER_AREA)
        rgb, al = a[..., :3], a[..., 3:]; m = rgb.mean(2, keepdims=True); rgb = np.maximum(m + (rgb - m) * g.get('sat', 1), 0) * np.array(g.get('tint', (1, 1, 1))[::-1]) * g.get('gain', 1)
        tw = np.clip((rgb[..., 2:] / np.maximum(rgb[..., 1:2], 1e-3) - 1.02) / .22, 0, 1) if g.get('twig') else 0; rgb = rgb * (1 - tw) + rgb.mean(2, keepdims=True) * np.array((.40, .46, .52)) * tw; rgb = rgb * al; w = al.copy(); acc = rgb.copy(); ww = w.copy()           # bleed colour under the alpha
        for s in (2, 6, 18, 50): acc += cv2.GaussianBlur(rgb, (0, 0), s) * .02 / s; ww += cv2.GaussianBlur(w, (0, 0), s)[..., None] * .02 / s
        rgb = acc / np.maximum(ww, 1e-6); e = 6; al[:e] = al[-e:] = 0; al[:, :e] = al[:, -e:] = 0; al = np.clip((al - .08) * 1.15, 0, 1)
        if g.get('ground'): pass
        y, x = i // cols * res, i % cols * res; A[y:y + res, x:x + res] = np.dstack([rgb, al])
    cv2.imwrite(path, (np.clip(A, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88]); print(path, A.shape)
G = dict(gain=1.3, tint=(1, 1, .74), sat=.74, twig=1)
atlas([('small_0', G), ('small_1', G), ('small_2', G), ('small_3', G), ('fir_0', dict(gain=.95, tint=(.9, 1, .85))), ('fir_1', dict(gain=.95, tint=(.9, 1, .85))), ('fir_0', dict(gain=.8, tint=(.9, 1, .9), flip=1)), ('olive_0', dict(gain=1.05, sat=.8))], f'{TEX}/foliage.webp')
atlas([('plant_0', dict(gain=1.25, tint=(1, 1, .8), ground=1)), ('plant_1', dict(gain=1.35, tint=(1.05, 1, .7), ground=1)), ('plant_2', dict(gain=1.25, ground=1)), ('plant_3', dict(gain=.9, sat=.85, ground=1)), ('plant_4', dict(gain=1.1, ground=1)), ('plant_5', dict(gain=1.05, sat=.85, ground=1)), ('plant_6', dict(gain=1.0, ground=1)), ('plant_7', dict(gain=1.3, tint=(1.1, 1, .7), ground=1))], f'{TEX}/plants.webp')
# ---------- geometry helpers ----------
def nz(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
class Mesh:
    def __init__(s): s.P, s.N, s.U, s.W, s.I, s.n = [], [], [], [], [], 0
    def add(s, P, N, U, W, I): s.P.append(P); s.N.append(N); s.U.append(U); s.W.append(W); s.I.append(np.asarray(I) + s.n); s.n += len(P)
    def prim(s, m): return (m, *(np.concatenate(a) for a in (s.P, s.N, s.U)), np.concatenate(s.I), dict(_SWAY=np.concatenate(s.W)))
def tube(M, pts, rad, sides, sway, vscale=.62):
    pts = np.asarray(pts, float); n = len(pts); T = np.gradient(pts, axis=0); u = nz(np.cross(T[0], [.3, .1, .9])) if abs(nz(T[0])[2]) < .9 else np.array([1., 0, 0]); P, N, U, W = [], [], [], []; L = 0
    for i in range(n):
        t = nz(T[i]); u = nz(u - t * u.dot(t)); v = np.cross(t, u)
        if i: L += np.linalg.norm(pts[i] - pts[i - 1])
        for k in range(sides + 1): a = k / sides * TAU; d = u * math.cos(a) + v * math.sin(a); P.append(pts[i] + d * rad[i]); N.append(d); U.append((k / sides * max(1, round(rad[0] * TAU / .9)), L * vscale)); W.append((sway[i], 0, .8))
    I = [q for i in range(n - 1) for k in range(sides) for q in ((i * (sides + 1) + k, i * (sides + 1) + k + 1, (i + 1) * (sides + 1) + k), (i * (sides + 1) + k + 1, (i + 1) * (sides + 1) + k + 1, (i + 1) * (sides + 1) + k))]
    M.add(np.array(P), np.array(N), np.array(U), np.array(W), I)
def cell(i, cols=4, rows=2): c, r = i % cols, i // cols; return c / cols, 1 - (r + 1) / rows, 1 / cols, 1 / rows
def card(M, c, right, up, w, h, ci, crown, sway, phase, ao, bend=.12, seg=2, spher=.75, flip=False, pivot=.5):
    right, up = nz(right), nz(up); n = nz(np.cross(right, up)); u0, v0, du, dv = cell(ci); P, N, U, W = [], [], [], []
    for j in range(seg + 1):
        for i in (0, .5, 1) if seg > 1 else (0, 1):
            x, y = i - .5, j / seg - pivot; p = c + right * x * w + up * y * h - n * bend * w * (4 * x * x + .5 * (y * y) * 4) * .5; out = nz(p - crown[0]) if crown else np.array([0, 0, 1.]); nn = nz(out * spher + n * np.sign(n.dot(out) or 1) * (1 - spher)); P.append(p); N.append(nn); U.append((u0 + du * ((1 - i) if flip else i), v0 + dv * (j / seg))); W.append((sway, phase, ao(p) if callable(ao) else ao))
    k = 3 if seg > 1 else 2; I = [q for j in range(seg) for i in range(k - 1) for q in ((j * k + i, j * k + i + 1, (j + 1) * k + i), (j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i))]
    M.add(np.array(P), np.array(N), np.array(U), np.array(W), I)
def curve(a, b, sag, n, rs, wob=.12):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); o = rs.normal(0, wob * L, 3) * [1, 1, .4]; t = np.linspace(0, 1, n)[:, None]; return a + (b - a) * t + (o + np.array([0, 0, sag * L])) * (4 * t * (1 - t)) * .5
YUP = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
# ---------- species ----------
def broad(seed, H=13., spread=4.4, lumps=12, cards=13, lod=0, base=.30, cells=(0, 1, 2, 3), csize=1.62, r0=.26, bark='bark'):
    rs = np.random.default_rng(seed); T, F = Mesh(), Mesh(); lean = rs.normal(0, .5, 2); top = np.array([lean[0], lean[1], H * .72]); trunk = curve((0, 0, -.6), top, 0, 9, rs, .05); rad = r0 * np.linspace(1, .28, 9); rad[0] *= 1.7; rad[1] *= 1.12
    tube(T, trunk if lod == 0 else trunk[::4], rad if lod == 0 else rad[::4], 9 if lod == 0 else 5, np.linspace(0, .25, 9) if lod == 0 else np.linspace(0, .25, 9)[::4])
    cc = np.array([lean[0] * .8, lean[1] * .8, H * (base + 1) / 2]); hz = H * (1 - base) / 2; C = []
    for k in range(lumps):
        z = -1 + 2 * (k + .5) / lumps; a = k * 2.39996 + rs.uniform(-.3, .3); r = math.sqrt(max(0, 1 - z * z)) ** .75 * rs.uniform(.62, .86); C.append(cc + np.array([math.cos(a) * r * spread, math.sin(a) * r * spread, z * hz * .74 + rs.normal(0, .3)]))
    C.append(cc + np.array([0, 0, hz * .35]))
    ao = lambda p: float(np.clip(.38 + .62 * (np.linalg.norm((p - cc) / [spread * 1.05, spread * 1.05, hz * 1.05]) ** 1.6) * (.82 + .18 * (p[2] - cc[2]) / hz), .2, 1))
    for c in C:
        i = int(np.clip((c[2] - 2) / H * 9, 2, 7)); 
        if lod == 0: b = curve(trunk[i], c, -.1, 5, rs, .08); tube(T, b, np.linspace(rad[i] * .62, .035, 5), 5, np.linspace(.1, .5, 5))
        R = spread * rs.uniform(.33, .55); n = cards if lod == 0 else 5; sz = csize if lod == 0 else csize * 2.2
        for q in range(n):
            z = 1 - 2 * (q + .5) / n; a = q * 2.39996 + rs.uniform(0, 6.28) * .3; d = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z * .85 + .1]); p = c + d * R * rs.uniform(.55, 1.0) * (1 if lod == 0 else .6); o = nz(nz(p - cc) + d * .8 + rs.normal(0, .35, 3)); up = nz(np.array([0, 0, 1.]) - o * o[2] + rs.normal(0, .25, 3)); right = np.cross(up, o); s = sz * rs.uniform(.8, 1.2)
            card(F, p, right, up, s, s, cells[rs.integers(len(cells))], (cc - [0, 0, hz * .4],), .55, rs.random(), ao, .16, 1, .66, rs.random() < .5)
    return [T.prim(bark), F.prim('leaf')]
def fir(seed, H=18., R=3.1, lod=0, start=.09):
    rs = np.random.default_rng(seed); T, F = Mesh(), Mesh(); z = np.linspace(-.6, H, 7 if lod == 0 else 3); tube(T, np.stack([rs.normal(0, .03, len(z)), rs.normal(0, .03, len(z)), z], 1), np.maximum(.2 * H / 18 * (1 - (z + .6) / (H + .8)) ** .8, .015) * np.where(z < 0, 1.6, 1), 7 if lod == 0 else 4, np.clip(z / H, 0, 1) ** 2 * .3)
    h = H * start; ph = 0
    while h < H - .4:
        t = (h / H - start) / (1 - start); L = R * (1 - t) ** .82 * (.35 + .65 * min(1, t * 9 + .45)) + .3; n = (9 if t < .75 else 6) if lod == 0 else 5; ph += .9
        for k in range(n):
            a = k / n * TAU + ph + rs.normal(0, .22); l = L * rs.uniform(.78, 1.15); droop = -.34 + .55 * t + rs.normal(0, .07); d = nz(np.array([math.cos(a), math.sin(a), droop])); side = np.array([-math.sin(a), math.cos(a), 0.]); o = np.array([0, 0, h + rs.uniform(-.15, .15)]); ao = lambda p: float(np.clip(.34 + .66 * (np.hypot(p[0], p[1]) / (L + .1)) ** .8, .2, 1)); w = max(l * .82, .7) * (1 if lod == 0 else 1.5)
            card(F, o, side + np.array([0, 0, rs.normal(0, .25)]), d, w, l * 1.08, 4 + rs.integers(3), (np.array([0, 0, h - l * .75]),), .35 * t + .25, rs.random(), ao, .22, 2 if lod == 0 else 1, .8, rs.random() < .5, .02)
        h += (.47 - .19 * t) * (1 if lod == 0 else 2.9)
    return [T.prim('barkpine'), F.prim('leaf')]
def cypress(seed, H=11., R=.95, lod=0):
    rs = np.random.default_rng(seed); T, F = Mesh(), Mesh(); z = np.linspace(-.4, H * .8, 3); tube(T, np.stack([z * 0, z * 0, z], 1), np.linspace(.17, .03, 3), 6 if lod == 0 else 4, z * 0 + .1); n = 300 if lod == 0 else 46
    for k in range(n):
        t = (k + .5) / n; h = .35 + t * (H - .5); r = R * math.sin(math.pi * min(1, (t * .93 + .07)) ** .62) ** .75; a = k * 2.39996; r *= .84 + .3 * math.sin(a * 2 + h * 1.9) * math.sin(h * 3.1 + a) + rs.uniform(-.08, .12); o = np.array([math.cos(a), math.sin(a), .1]); p = np.array([o[0] * r * .62, o[1] * r * .62, h]); s = (1.0 if lod == 0 else 2.2) * (1 - .45 * t); card(F, p, np.cross([0, 0, 1.], o), np.array([-o[0] * .12, -o[1] * .12, 1.]), s * .8, s * 1.7, 4 + rs.integers(3), (np.array([0, 0, h - .4]),), .22 * t + .05, rs.random(), .4 + .55 * rs.random(), .2, 1, .7, rs.random() < .5)
    return [T.prim('bark'), F.prim('leaf')]
def umbrella(seed, H=12., spread=4.8, lod=0):
    rs = np.random.default_rng(seed); T, F = Mesh(), Mesh(); top = np.array([rs.normal(0, .9), rs.normal(0, .9), H * .74]); tr = curve((0, 0, -.5), top, 0, 8, rs, .06); rad = np.linspace(.3, .17, 8); rad[0] = .42; tube(T, tr if lod == 0 else tr[::7], rad if lod == 0 else rad[::7], 9 if lod == 0 else 5, np.linspace(0, .15, 8) if lod == 0 else np.array([0, .15])); n = 17; cc = top + [0, 0, 1.6]
    for k in range(n):
        r = math.sqrt((k + .5) / n) * spread; a = k * 2.39996; c = top + np.array([math.cos(a) * r, math.sin(a) * r, 2.5 * (1 - (r / spread) ** 2 * .75)])
        if lod == 0: tube(T, curve(tr[-1 - k % 2], c - [0, 0, .5], -.12, 4, rs, .05), np.linspace(.09, .03, 4), 4, np.linspace(.15, .4, 4))
        for q in range(10 if lod == 0 else 3):
            b = q * 2.39996 + k; e = rs.uniform(.15, 1.); d = np.array([math.cos(b) * math.sqrt(1 - e * e * .8), math.sin(b) * math.sqrt(1 - e * e * .8), e * .7]); p = c + d * [1.1, 1.1, .8]; o = nz(d + [0, 0, .5]); up = nz(np.array([0, 0, 1.]) - o * o[2] + rs.normal(0, .3, 3)); s = 2.0 * rs.uniform(.8, 1.2) * (1 if lod == 0 else 1.7); card(F, p, np.cross(up, o), up, s, s, [4, 5, 6, 7][rs.integers(4)] if q % 3 else 7, (cc - [0, 0, 5.],), .3, rs.random(), float(np.clip(.45 + .55 * (p[2] - top[2]) / 3, .3, 1)), .15, 2 if lod == 0 else 1, .75)
    return [T.prim('barkpine'), F.prim('leaf')]
def bush(seed, R=1.0, H=1.3, n=20, cells=(0, 1, 2, 3)):
    rs = np.random.default_rng(seed); F = Mesh(); cc = np.array([0, 0, H * .25])
    for k in range(n):
        z = (k + .5) / n; a = k * 2.39996; r = math.sqrt(1 - z * z * .9); o = np.array([math.cos(a) * r, math.sin(a) * r, z * .9]); p = cc + o * [R * .68, R * .68, H * .55]; oo = nz(o + rs.normal(0, .3, 3)); up = nz(np.array([0, 0, 1.]) - oo * oo[2]); s = R * 1.35 * rs.uniform(.8, 1.2); card(F, p, np.cross(up, oo), up, s, s, cells[rs.integers(len(cells))], (cc - [0, 0, .5],), .25, rs.random(), float(.42 + .55 * z), .16, 1, .75, rs.random() < .5)
    return [F.prim('leaf')]
def tuft(ci, w, h, n, seed, lean=.18):
    rs = np.random.default_rng(seed); F = Mesh()
    for k in range(n):
        a = k / n * math.pi + rs.normal(0, .15); d = np.array([math.cos(a), math.sin(a), 0]); m = np.array([-d[1], d[0], 0]); u0, v0, du, dv = cell(ci); P, N, U, W = [], [], [], []; off = m * rs.normal(0, w * .1); tl = m * rs.normal(0, lean) * h
        for j in (0, 1):
            for i in (0, 1): P.append(off + d * (i - .5) * w + np.array([0, 0, j * h - .03]) + tl * j); N.append(nz(np.array([0, 0, 1.]) + d * (i - .5) * .7)); U.append((u0 + du * i, v0 + dv * j)); W.append((j * .8, rs.random(), .5 + .5 * j))
        F.add(np.array(P), np.array(N), np.array(U), np.array(W), [(0, 1, 2), (1, 3, 2)])
    return [F.prim('plant')]
g = Glb()
def put(name, prims):
    q = [(m, YUP(P), YUP(N), U, I, X) for m, P, N, U, I, X in prims]; g.add(name, q); print(name, sum(len(p[4]) for p in prims), end=' ')
for l in (0, 1):
    put(f'broadA_{l}', broad(3, 13.5, 4.9, 14, 30, l, bark='barkplane')); put(f'broadB_{l}', broad(8, 11., 5.2, 13, 30, l, .22)); put(f'broadC_{l}', broad(15, 16.5, 4.7, 16, 28, l, .32, r0=.3, bark='barkplane')); put(f'firA_{l}', fir(2, 19., 3.2, l)); put(f'firB_{l}', fir(5, 14.5, 2.8, l, .05)); put(f'cypress_{l}', cypress(4, 11.5, 1.25, l)); put(f'umbrella_{l}', umbrella(6, 12.5, 4.8, l)); put(f'olive_{l}', broad(21, 6., 2.6, 8, 18, l, .32, (7, 7, 7, 1), 1.35, .22))
put('bushA', bush(1)); put('bushB', bush(2, 1.25, 1.1, 20, (7, 7, 1))); put('bushC', bush(3, .8, 1.6, 18))
for i, (ci, w, h, n) in enumerate([(0, 1.15, 1.15, 3), (1, .95, .95, 3), (2, 1.15, 1.15, 3), (3, 1., 1., 3), (4, 1.6, 1.6, 3), (5, .85, .85, 3), (6, .9, .9, 3), (7, .7, .7, 3)]): put(f'plant{i}', tuft(ci, w, h, n, i))
g.save(OUT); print()
