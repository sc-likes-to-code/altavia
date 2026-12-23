"""Builds the detailed interiors seen from the driver's seat: one design per hero car. usage: build_cockpits.py OUT_DIR [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_cars as bc; from carparts import *; from glbio import Glb
OUT = sys.argv[1]; which = sys.argv[2:] or ['serano', 'vento', 'classica']; pi = math.pi; UP = np.array([0, 0, 1.])
# ---------- helpers ----------
def fr(tilt=0., yaw=0.):
    """Local axes: x to the driver's right, y up, z towards the driver. Tilt leans the face up, yaw turns it to the driver."""
    o = np.array([-math.cos(tilt), 0, math.sin(tilt)]); u = np.array([math.sin(tilt), 0, math.cos(tilt)]); r = np.array([0, -1., 0]); c, s = math.cos(yaw), math.sin(yaw); Z = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]); return np.stack([Z @ r, Z @ u, Z @ o], 1)
def out_(m, d=(0, 0, 1)): return m if (m.N @ np.asarray(d, float)).mean() >= 0 else m.flip()
def L(prof, n=36, crease=30):
    m = lathe(prof, n, 'z', crease); f = np.cross(m.P[m.T[:, 1]] - m.P[m.T[:, 0]], m.P[m.T[:, 2]] - m.P[m.T[:, 0]]); bad = (f * m.N[m.T].mean(1)).sum(1) < 0; m.T[bad] = m.T[bad][:, ::-1]; a = [k for k in range(len(m.P))]; r = np.hypot(m.P[:, 0], m.P[:, 1]); i = int(np.argmax(r)); return m if m.N[i] @ np.array([m.P[i, 0], m.P[i, 1], 0]) + m.N[i, 2] >= 0 else m.flip()
def loop(w, h, r, k=6): P = np.array(rounded(w, h, r, k)); return np.vstack([P, P[:1]])
def ringtube(P2, r, z=0., n=6): P = np.c_[P2, np.full(len(P2), z)]; return tube(P, r, n)
def dome(P2, h, z=0., p=4, k=8, uv=None):
    """Softly domed panel with outline P2 (closed)."""
    c = P2[:-1].mean(0); t = np.linspace(0, 1, k) ** .7; G = np.stack([np.c_[c + (P2 - c) * a, np.full(len(P2), z + h * (1 - a ** p))] for a in t]); m = grid(G); m.N[:len(P2)] = [0, 0, 1]; m = out_(m)
    if uv is not None: lo, hi = P2.min(0), P2.max(0); q = (m.P[:, :2] - lo) / (hi - lo); m.U = np.stack([uv[0] + q[:, 0] * uv[2], uv[1] + q[:, 1] * uv[3]], 1)
    return m
def slab(P2, th, z=0., h=.0, bev=.0015):
    """Extruded outline with a small rounded edge and slightly domed face."""
    c = P2[:-1].mean(0); Q = lambda d: c + (P2 - c) * (1 - d / np.maximum(np.linalg.norm(P2 - c, axis=1), 1e-6))[:, None]; side = np.stack([np.c_[P2, np.full(len(P2), z)], np.c_[P2, np.full(len(P2), z + th - bev)], np.c_[Q(bev * .3), np.full(len(P2), z + th - bev * .3)], np.c_[Q(bev), np.full(len(P2), z + th)]]); s = grid(side); r = nz(np.c_[P2 - c, np.zeros(len(P2))]); s = s if (s.N[:len(P2)] * r).sum(1).mean() > 0 else s.flip(); return s + dome(Q(bev), h, z + th)
def quad(w, h, z=0., uv=(0, 0, 1, 1), n=1):
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, n + 1), np.linspace(-h / 2, h / 2, n + 1), indexing='ij'); return out_(grid(np.stack([x, y, np.full_like(x, z)], -1), uvs=np.stack([uv[0] + (x / w + .5) * uv[2], uv[1] + (y / h + .5) * uv[3]], -1)))
def disc(r, z, uv, n=40):
    a = np.linspace(0, TAU, n + 1); P = np.vstack([np.c_[np.cos(a) * r, np.sin(a) * r, np.full(n + 1, z)], [[0, 0, z]]]); U = np.stack([uv[0] + (P[:, 0] / r * .5 + .5) * uv[2], uv[1] + (P[:, 1] / r * .5 + .5) * uv[3]], 1); return M(P, np.tile([0, 0, 1.], (n + 2, 1)), [[i, i + 1, n + 1] for i in range(n)], U)
def ribbon(path, hw, e=.012, depth=.03, crown=0., nx=9, wob=None, taper=None):
    """Padded slab that follows a path of (x, z) points, across y from -hw to hw, with soft edges. The face looks to the left of the path direction."""
    p = np.asarray(path, float); T = nz(np.gradient(p, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1); a = np.linspace(0, pi / 2, 5); ys = np.concatenate([[-hw - e], -hw - e * np.cos(a[:-1]), np.linspace(-hw, hw, nx), hw + e * np.sin(a[1:]), [hw + e]]); ds = np.concatenate([[-depth], -e + e * np.sin(a[:-1]), np.zeros(nx), -e + e * np.cos(a[1:]), [-depth]]); ds = ds + crown * np.clip(1 - (ys / hw) ** 2, 0, 1); G = []
    for i in range(len(p)): k = 1 if taper is None else taper[i]; d = ds + (wob[i] * np.clip(1 - (np.abs(ys) / hw) ** 6, 0, 1) if wob is not None else 0); q = p[i] + N[i] * d[:, None]; G.append(np.stack([q[:, 0], ys * k, q[:, 1]], 1))
    m = grid(np.array(G)); mid = len(p) // 2 * len(ys) + len(ys) // 2; ok = m.N[mid] @ np.array([N[len(p) // 2][0], 0, N[len(p) // 2][1]]) > 0; return m if ok else m.flip()
def stitch(P, Nn, L0=.0085, gap=.0045, r=.0011, lift=.0004):
    """Thread along a path: short raised dashes."""
    P = np.asarray(P, float); Nn = np.broadcast_to(np.asarray(Nn, float), P.shape); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = lambda t, A: np.array([np.interp(t, s, A[:, k]) for k in range(3)]); out = M(); n = int(s[-1] / (L0 + gap)); Ps, Ns, Ts = [], [], []
    for i in range(n):
        a = i * (L0 + gap); p0, p1 = at(a, P), at(a + L0, P); nn = nz(at(a + L0 / 2, Nn)); d = nz(p1 - p0); sd = np.cross(d, nn); k = len(Ps) * 8
        V = [p0 - nn * r * .3, p1 - nn * r * .3, p0 + d * .0012 + sd * r, p1 - d * .0012 + sd * r, p0 + d * .0012 + nn * (r + lift), p1 - d * .0012 + nn * (r + lift), p0 + d * .0012 - sd * r, p1 - d * .0012 - sd * r]; NN = [-d, d, sd, sd, nn, nn, -sd, -sd]; Ps.append(V); Ns.append(NN); Ts.append(np.array([[2, 3, 5], [2, 5, 4], [4, 5, 7], [4, 7, 6], [0, 2, 4], [0, 4, 6], [1, 5, 3], [1, 7, 5]]) + k)
    if not n: return out
    m = M(np.vstack(Ps), np.vstack(Ns), np.vstack(Ts)); f = np.cross(m.P[m.T[:, 1]] - m.P[m.T[:, 0]], m.P[m.T[:, 2]] - m.P[m.T[:, 0]]); bad = (f * m.N[m.T].mean(1)).sum(1) < 0; m.T[bad] = m.T[bad][:, ::-1]; return m
ICON = lambda i: ((i % 8) / 8, 1 - (i // 8 + 1) / 4, 1 / 8, 1 / 4)
CELL = dict(rpm=(0, 1 / 3, .5, 2 / 3), spd=(.5, 1 / 3, .5, 2 / 3), fuel=(0, 0, .25, 1 / 3), oil=(.25, 0, .25, 1 / 3), alt=(.5, 0, .25, 1 / 3), g=(.75, 0, .25, 1 / 3))
class Kit(Car):
    def __init__(s, c): super().__init__(); s.c = c; s.piv = {}; s.occ = []
    def add(s, mat, m, *a, node=None, **kw): super().add(mat, m, *a, node=node or s.home, **kw)
    home = 'cabin'
    def at(s, mat, m, R, t, node='cabin'): s.add(mat, m.xf(R, t), node=node)
    def dial(s, name, p, r, tilt, yaw=0., bezel='chrome', needle='needle', depth=.012, glass=True, hub=.16, ln=.86):
        """Round instrument: bezel, dark cone, printed face and a needle that really turns."""
        R = fr(tilt, yaw); A = lambda mt, m: s.at(mt, m, R, p); A(bezel, L([(r * 1.10, -.010), (r * 1.10, .003), (r * 1.06, .0062), (r * 1.01, .0045), (r * .985, .000)], 48)); q = lathe([(r * .99, .001), (r * .95, -depth)], 48, 'z'); A('black', q if (q.N[0] @ q.P[0]) < 0 else q.flip()); A('dial', disc(r * .955, -depth, CELL[name]))
        if glass: A('lens', dome(np.c_[np.cos(np.linspace(0, TAU, 37)), np.sin(np.linspace(0, TAU, 37))] * r * .99, .002, .0008))
        n = np.array([[-.030, -r * .20], [.030, -r * .20], [.010, r * ln], [-.010, r * ln]]) * [r * 1.1, 1]; n = np.vstack([n, n[:1]]); N0 = 'n_' + name; s.add(needle, slab(n, .0016, 0, 0, .0004).xf(fr(), p), node=N0); s.add('black', L([(r * hub, 0), (r * hub * .96, .0035), (r * hub * .7, .0048), (0, .005)], 24).xf(fr(), p), node=N0); s.piv[N0] = tuple(p); s.c.setdefault('dials', {})[N0] = (tilt, yaw, depth)
    def vent(s, p, w, h, tilt, yaw=0., slats=5, rim='trim', r=.010):
        R = fr(tilt, yaw); A = lambda mt, m: s.at(mt, m, R, p); O = loop(w, h, r); A(rim, ringtube(O, .0028, .002)); wl = np.stack([np.c_[O, np.full(len(O), .002)], np.c_[O, np.full(len(O), -.035)]]); g = grid(wl); g = g if (g.N[:, :2] * g.P[:, :2]).sum(1).mean() < 0 else g.flip(); A('black', g); A('gap', quad(w, h, -.034))
        for i in range(slats): y = (i + .5) / slats * h - h / 2; A('blacktrim', box((0, y, -.010), (w - .004, .0022, .020), .0008, None).xf(np.array([[1, 0, 0], [0, .94, -.34], [0, .34, .94]]), (0, -y * .06, 0)))
        for x in (-w / 4, w / 4): A('blacktrim', box((x, 0, -.024), (.0022, h - .004, .012), .0006))
        A(rim, box((0, 0, .0015), (.010, .012, .004), .0014))
    def knob(s, p, r, h, tilt, yaw=0., mat='trim', cap='black', node='cabin'):
        R = fr(tilt, yaw); a = np.linspace(0, TAU, 73); k = 1 + .025 * np.sign(np.sin(a * 24)); G = np.stack([np.c_[np.cos(a) * r * k * f, np.sin(a) * r * k * f, np.full(73, z)] for f, z in ((1.02, 0), (1, h * .85), (.97, h * .97))]); m = grid(G); m = m if (m.N[:73, :2] * m.P[:73, :2]).sum(1).mean() > 0 else m.flip(); s.at(mat, m, R, p, node); s.at(mat, L([(r * .97, h * .97), (r * .90, h), (r * .74, h), (r * .72, h * .94)], 36), R, p, node); s.at(cap, L([(r * .72, h * .94), (0, h * .95)], 24), R, p, node); s.at('needlew', box((0, r * .82, h + .0003), (.0016, r * .22, .0008)), R, p, node)
    def btn(s, p, w, h, R, icon=None, mat='black', th=.0035, node='cabin', k=.8, r=.0025):
        s.at(mat, slab(loop(w, h, r, 3), th, 0, .0004, .0008), R, p, node); a = min(w, h) * k
        if icon is not None: s.at('icons', quad(a, a, th + .0007, ICON(icon)), R, p, node)
def halfwidth(B):
    m = B.mesh; ok = (m.P[:, 1] > .3); P, T = m.P, m.T[ok[m.T].all(1)]; H = {}
    def f(x, z):
        k = (round(x, 4), round(z, 4))
        if k not in H: a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; d = (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (b[:, 2] - a[:, 2]); d = np.where(np.abs(d) < 1e-12, 1e-12, d); u = ((x - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (z - a[:, 2])) / d; v = ((b[:, 0] - a[:, 0]) * (z - a[:, 2]) - (x - a[:, 0]) * (b[:, 2] - a[:, 2])) / d; q = (u > -.001) & (v > -.001) & (u + v < 1.001); y = a[:, 1] + (b[:, 1] - a[:, 1]) * u + (c[:, 1] - a[:, 1]) * v; H[k] = float(y[q].max()) if q.any() else .75
        return H[k]
    return f
# ---------- the driver's hands ----------
def cap_sd(P, a, b, ra, rb): a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; h = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - h[:, None] * d, axis=1) - (ra + (rb - ra) * h)
def smn(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def hand(rho, step=.0017):
    """Left hand at nine o'clock in wheel axes: r outwards, f towards the driver, a along the rim. Smooth union of capsules, meshed."""
    from skimage.measure import marching_cubes
    lo, hi = np.array([-.05, -.06, -.085]), np.array([.095, .150, .085]); n = ((hi - lo) / step).astype(int); g = [lo[i] + np.arange(n[i]) * step for i in range(3)]; P = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3)
    W = np.array([.047, .082, -.026]); F = []; kn = []
    for i, (a, rr, ln) in enumerate(((.031, .0100, 1.0), (.0105, .0104, 1.06), (-.0105, .0101, 1.0), (-.030, .0088, .86))):
        d = rho + rr - .001; K = np.array([rho + rr * 1.35 + .004, .012 - i * .001, a]); A = np.array([.006 + .004 * ln, -d - .003, a - .002]); Bp = np.array([-d - .001, -.010 * ln, a - .004]); C = np.array([-d + .004, .015 * ln, a - .006]); kn.append(K); f = np.minimum(np.minimum(cap_sd(P, K, A, rr * 1.12, rr * 1.03), cap_sd(P, A, Bp, rr * 1.03, rr * .97)), cap_sd(P, Bp, C, rr * .97, rr * .86)); F.append(f)
    s = F[0]
    for f in F[1:]: s = smn(s, f, .0028)
    pal = None
    for K in kn: q = cap_sd(P, W * .72 + K * .28, K + [.0015, .003, 0], .0165, .0125); pal = q if pal is None else smn(pal, q, .010)
    pal = smn(pal, cap_sd(P, W, [.034, .040, -.004], .0215, .0185), .012); s = smn(s, pal, .005)
    d = rho + .011; th = np.minimum(cap_sd(P, [.034, .050, .004], [.012, d + .011, .030], .0165, .0125), cap_sd(P, [.012, d + .011, .030], [-.002, d + .002, .062], .0122, .0098)); s = smn(s, th, .007)
    s = smn(s, cap_sd(P, W, [.060, .118, -.040], .0235, .0255), .010); s = np.maximum(s, (P - np.array([.066, .130, -.045])) @ nz(np.array([.30, .92, -.30])))   # wrist cut square
    for K in kn: s = np.maximum(s, -(np.linalg.norm((P - (K + [.0125, .004, 0])) * [1, 1, 1], axis=1) - .0052)) if False else s
    V, T, _, _ = marching_cubes(s.reshape(n), 0, spacing=(step,) * 3); V = V + lo; N = np.zeros_like(V); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); [np.add.at(N, T[:, k], f) for k in range(3)]; N = nz(N); c = V.mean(0)
    if ((V - c) * N).sum(1).mean() < 0: N = -N; T = T[:, ::-1]
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * N[T].mean(1)).sum() < 0: T = T[:, ::-1]
    return M(V, N, T), kn
def hands(k, wp, R, rho):
    """Both gloves as nodes that turn with the wheel, with sleeves that follow them to the elbow."""
    m, kn = hand(rho); ax = np.array([[0, -1., 0], [1., 0, 0], [0, 0, 1.]]).T; to = lambda q: q.xf(np.stack([[0, 1., 0], [-1., 0, 0], [0, 0, 1.]], 1), (0, R, 0))
    # knuckle vents and wrist strap, as on a driving glove
    extra = M(); strap = M()
    for K in kn: o = np.array(K) + [.0112, .0065, 0]; n = nz(np.array([.92, .38, 0])); extra = extra + L([(.0046, 0), (.0040, .0008), (0, .0009)], 14).xf(frame(n, [0, 0, 1]), o - n * .0002)
    c0, dr = np.array([.0585, .112, -.0385]), nz(np.array([.30, .92, -.30])); u = nz(np.cross(dr, [0, 0, 1.])); v = np.cross(dr, u); a = np.linspace(0, TAU, 33); G = np.stack([c0 + dr * t + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * rr for t, rr in ((-.012, .0262), (-.011, .0282), (.011, .0285), (.012, .0262))]); g = grid(G); strap = g if ((g.P - c0) * g.N).sum(1).mean() > 0 else g.flip()
    st = c0 + u * .0290; bt = L([(.007, 0), (.0065, .0015), (0, .002)], 16).xf(frame(u, dr), st)
    for sg, nm in ((1, 'handL'), (-1, 'handR')):
        f = (lambda q: to(q)) if sg > 0 else (lambda q: to(q).mirror())
        k.add('glove', f(m).xf(None, wp), node=nm); k.add('gap', f(extra).xf(None, wp), node=nm); k.add('glove2', f(strap).xf(None, wp), node=nm); k.add('trim', f(bt).xf(None, wp), node=nm); k.piv[nm] = tuple(wp)
    # sleeve: unit length along local +z(three) from the wrist; the game points it at the elbow
    a = np.linspace(0, TAU, 29); rows = []
    for t, r in ((-.02, .024), (-.022, .029), (-.012, .0325), (.012, .0325), (.02, .0305), (.10, .036), (.14, .035), (.20, .040), (.24, .039), (.32, .045), (.38, .044), (.6, .050), (1.0, .056)): w = .0016 * np.sin(a * 3 + t * 31) + .0010 * np.sin(a * 5 - t * 57); rows.append(np.stack([np.full(29, -t * .34), np.cos(a) * (r + w), np.sin(a) * (r + w) * .94], 1))
    s = grid(np.array(rows)); s = s if (s.N[:, 1:] * s.P[:, 1:]).sum(1).mean() > 0 else s.flip()
    for nm in ('armL', 'armR'): k.add('sleeve', s, node=nm); k.piv[nm] = (0, 0, 0)
    w0 = np.array([.066, .130, -.045]); k.c['wrist'] = [float(-(R + w0[0])), float(w0[2]), float(w0[1])]                     # three.js axes, left hand, relative to the wheel centre
# ---------- the interiors ----------
def build(car, c):
    B = car.hull; k = Kit(c); A = lambda mt, m, node='cabin': k.add(mt, m, node=node); st = c['style']; gt, vt, cl = st == 'gt', st == 'vento', st == 'classica'; xd, zt, ys, fl = c['xd'], c['zt'], c['ys'], c['floor']; wp = np.array(c['wheel']); ws, sw = c['ws'], c['sw']; Yb = halfwidth(B); pad = 'suede' if vt else 'leather'
    # foot of the windscreen, seen from inside
    LL = ws.L[ws.L[:, 1] < 0]; ug = np.linspace(0, np.abs(LL[:, 0]).max() * .985, 24); lowv = np.array([LL[np.abs(np.abs(LL[:, 0]) - u) < .03][:, 1].min() for u in ug])
    def foot(y): v = np.interp(abs(y), ug, lowv); q = ws.o + ws.u * abs(y) * np.sign(ws.u[1]) + ws.v * v + ws.n * .5; h = B.ray(q, -ws.n); return (h[0] if h is not None else q - ws.n * .5) + np.array([.030, 0, -.020])
    yE = Yb(xd + .10, zt - .02) - .022; ny = 61; y = np.linspace(-yE, yE, ny); F0 = np.array([foot(min(abs(v), ug[-1])) for v in y]); wrap = c.get('wrap', .035); xf = xd - wrap * (np.abs(y) / yE) ** 4; crown = -.014 * (np.abs(y) / yE) ** 2
    cut = .174 if not cl else .148; sides = [y < ys - cut, y > ys + cut]
    lay = lambda P: np.stack([np.stack([p[0], y, p[1]], 1) for p in P])
    def sheet(rows, mat, n=4):
        G = lay(rows); S_ = np.stack([spline(G[:, j], n) for j in range(ny)], 1); m = grid(S_); i = len(S_) // 2 * ny + ny // 2; m = m if m.N[i] @ np.array([-1, 0, .6]) > 0 else m.flip()
        if mat == pad: d = np.maximum(np.abs(m.P[:, 1] - ys) - cut, m.P[:, 0] - xd - .085); m = m.refine(np.abs(d) < .03); d = np.maximum(np.abs(m.P[:, 1] - ys) - cut, m.P[:, 0] - xd - .085); _, m, _ = m.split(d)   # opening for the instruments
        A(mat, m); return S_
    z = zt + crown; top = [(F0[:, 0], F0[:, 2]), (F0[:, 0] * .55 + xf * .45, F0[:, 2] * .35 + z * .65 - .004), (xf + .07, z + .001), (xf + .022, z), (xf + .004, z - .010), (xf, z - .024), (xf + .008, z - .036), (xf + .026, z - .042)]
    S0 = sheet(top, pad); A('gap', grid(lay([(F0[:, 0] + .03, F0[:, 2] + .012), (F0[:, 0] - .004, F0[:, 2] - .002)])))
    # seam and stitching along the top roll
    j = 13; seam = S0[j]; nn = nz(np.stack([np.zeros(ny), np.zeros(ny), np.ones(ny)], 1)); [(A('stitch', stitch(seam[q] + [d, 0, .0006], nn[q])), A('seal', tube(seam[q] + [0, 0, -.0006], .0012, 5))) for d in (-.0055, .0055) for q in sides]
    # defroster slot and corner speakers
    A('blacktrim', tube(np.stack([F0[8:-8, 0] - .055, y[8:-8], F0[8:-8, 2] * .72 + z[8:-8] * .28 - .003], 1), .0075, 6)); A('gap', tube(np.stack([F0[8:-8, 0] - .057, y[8:-8], F0[8:-8, 2] * .72 + z[8:-8] * .28 + .0015], 1), .0045, 6))
    fa = [(xf + .026, z - .042), (xf + .027, z - .060), (xf + .028, z - .080), (xf + .027, z - .100), (xf + .026, z - .118)]; S1 = sheet(fa, 'inlay', 2)
    A('trim', tube(np.stack([xf + .0245, y, z - .118], 1), .0028, 6)); A('ambient', (lambda T_: tube(T_[sides[0]], .0016, 5) + tube(T_[sides[1]], .0016, 5))(np.stack([xf + .0225, y, z - .0425], 1)))
    lo = [(xf + .026, z - .120), (xf + .004, z - .126), (xf - .004, z - .145), (xf + .002, z - .19), (xf + .028, z - .25), (xf + .060, z - .285), (xf + .085, z - .295)]; S2 = sheet(lo, 'leather2'); q = S2[10]; A('stitch', stitch(q + [-.0012, 0, .0004], [-1, 0, .3])); A('carpet', out_(grid(lay([(xf + .085, z - .294), (xf + .12, z - .36), (xf + .20, np.full(ny, fl + .10)), (xf + .10, np.full(ny, fl))])), (-1, 0, 0)))
    # vents
    vt0 = lambda yy: (float(np.interp(yy, y, xf)) + .024, yy, float(np.interp(yy, y, z)) - .080)
    if gt: [k.vent(vt0(v), w, .054, .03, yw) for v, w, yw in ((yE - .088, .105, .16), (-.272, .100, .05), (-yE + .088, .105, -.16))]
    if vt:
        for v, yw in ((yE - .085, .16), (-.262, .05), (-.375, .05), (-yE + .085, -.16)):
            p = vt0(v); R = fr(.03, yw); H = np.array([[math.cos(a) * .052, math.sin(a) * .034] for a in np.linspace(0, TAU, 7)]); H = np.array([[-.050, -.012], [-.030, -.031], [.036, -.031], [.052, .010], [.034, .031], [-.034, .031], [-.050, -.012]]); O = np.vstack([H[i] + (H[i + 1] - H[i]) * t for i in range(6) for t in (.08, .5, .92)] + [H[0] + (H[1] - H[0]) * .08]); k.at('carbon', ringtube(O, .0042, .002, 6), R, p); g = grid(np.stack([np.c_[O, np.full(len(O), .002)], np.c_[O * .9, np.full(len(O), -.03)]])); g = g if (g.N[:, :2] * g.P[:, :2]).sum(1).mean() < 0 else g.flip(); k.at('black', g, R, p); k.at('gap', dome(O * .9, 0, -.029), R, p); [k.at('blacktrim', box((0, h, -.010), (.088 - abs(h) * .9, .0022, .018), .0008), R, p) for h in (-.018, -.006, .006, .018)]
    if cl:
        for v, yw in ((yE - .075, .1), (-yE + .075, -.1)):
            p = vt0(v); R = fr(.05, yw); k.at('chrome', L([(.036, -.004), (.036, .003), (.033, .006), (.029, .003), (.028, -.006)], 36), R, p); k.at('gap', disc(.029, -.005, (0, 0, 1, 1)), R, p); [k.at('blacktrim', box((h, 0, -.001), (.0025, 2 * math.sqrt(.028 ** 2 - h * h), .008), .0008), R, p) for h in np.linspace(-.02, .02, 6)]; k.at('chrome', L([(.006, 0), (.006, .004), (0, .005)], 16), R, p)
    # instruments
    gx = xd - .012; tl = .30
    if not cl:
        W_, U_, D_ = (.186, .083, .066) if gt else (.188, .072, .056); a = np.linspace(-.42, pi + .42, 49); sup = lambda t, w, u, d, e=2.6: np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / e) * w, np.where(np.sin(t) > 0, np.abs(np.sin(t)) ** (2 / e) * u, np.sin(t) * d)], 1); cz = zt - .012 if gt else zt - .016; rows = []
        for dx, g in ((.20, .90), (.09, .98), (.02, 1.0), (-.030, 1.0), (-.044, .992), (-.050, .972), (-.046, .952), (-.030, .944), (.050, .925)): q = sup(a, W_ * g, U_ * g, D_ * g); lean = .30 * q[:, 1]; rows.append(np.stack([gx + dx + lean * (1 if dx < .1 else .3), ys + q[:, 0], cz + q[:, 1]], 1))
        G = np.array(rows); m = grid(G[:5]); m = m if m.N[2 * 49 + 24][2] > 0 else m.flip(); A('carbon' if vt else 'leather', m); m = grid(G[4:7]); m = m if m.N[49 + 24] @ np.array([-1, 0, 0]) > 0 else m.flip(); A('leather' if gt else 'carbon', m); m = grid(G[6:]); m = m if m.N[49 + 24][2] < 0 else m.flip(); A('black', m); s_ = G[3] * .5 + G[4] * .5; ns = nz(np.stack([-np.full(49, .3), np.cos(a), np.maximum(np.sin(a), 0)], 1)); [A('stitch', stitch(G[3] + np.array([d, 0, 0]) + ns * [0, .0010, .0010], ns)) for d in (.004, .014)] if gt else None
        bk = np.vstack([sup(np.linspace(-.42, pi + .42, 40), W_ * .94, U_ * .94, D_ * .94)]); bk = np.vstack([bk, bk[:1]]); k.at('black', dome(bk, 0, 0), fr(tl), (gx + (.050 if gt else .034), ys, cz))
        if gt:
            for nm, dy, r, dz in (('rpm', 0, .061, .001), ('spd', .110, .046, -.008), ('fuel', -.110, .046, -.008)): k.dial(nm, np.array([gx + .022 + dz * .3, ys + dy, cz + dz]), r, tl, -dy * 1.2)
            k.at('gauges', quad(.048, .036, 0, (0, 0, 1, 1)), fr(tl), np.array([gx + .022, ys, cz + .001]) + fr(tl) @ np.array([0, -.027, -.0105]))
        else:
            xs = np.linspace(-1, 1, 25); H = np.stack([np.stack([xs * .168, np.full(25, h), .020 * xs ** 2], 1) for h in np.linspace(-.054, .058, 5)], 1); U = np.stack(np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5), indexing='ij'), -1); m = out_(grid(H, uvs=U)); k.at('gauges', m, fr(tl), (gx + .018, ys, cz + .004)); k.at('trim', ringtube(loop(.344, .120, .012), .0022, .006), fr(tl), (gx + .020, ys, cz + .004))
    else:
        A('black', box((xd + .055, ys, zt - .055), (.004, .30, .150), .001)); A('black', box((xd + .040, ys, zt - .115), (.06, .30, .004), .001))
        for nm, dy, r, dz in (('rpm', .068, .055, .010), ('spd', -.068, .055, .010)): k.dial(nm, np.array([xd + .010, ys + dy, zt - .066 + dz]), r, .16, depth=.012, needle='needlew')
        k.at('gauges', quad(.040, .016, 0, (0, 0, 1, 1)), fr(.16), np.array([xd + .010, ys - .068, zt - .056]) + fr(.16) @ np.array([0, -.026, -.0112]))
        for nm, yy in (('fuel', .150), ('oil', .062), ('alt', -.026)): k.dial(nm, np.array([xd + .013, yy - .02, zt - .080]), .033, .10, .12, needle='needlew')
        cow = np.linspace(.12, pi - .12, 41); rows = [np.stack([np.full(41, xd + dx), ys + np.cos(cow) * w, zt - .066 + np.sin(cow) ** .8 * h + .01], 1) for dx, w, h in ((.16, .15, .080), (.05, .158, .092), (-.020, .160, .096), (-.032, .157, .093), (-.034, .151, .087), (-.02, .147, .083), (.02, .143, .079))]; G = np.array(rows); m = grid(G[:4]); m = m if m.N[41 + 20][2] > 0 else m.flip(); A('leather', m); m = grid(G[3:5]); m = m if m.N[20] @ np.array([-1, 0, 0]) > 0 else m.flip(); A('leather', m); m = grid(G[4:]); m = m if m.N[41 + 20][2] < 0 else m.flip(); A('black', m); ns = nz(np.stack([-np.full(41, .2), np.cos(cow), np.sin(cow)], 1)); A('stitch', stitch(G[2] + ns * .0010, ns))
    # altimeter on the dash top: the car is called to the mountains
    if not cl: p = np.array([xd + .055, -.0, zt + .022]); k.dial('alt', p, .030, .36, .26, depth=.007); R = fr(.36, .26); k.at(pad if gt else 'carbon', L([(.031, -.052), (.037, -.030), (.0375, -.006), (.036, .002), (.033, .003)], 40), R, p)
    # centre screen
    sc = np.array([xd - .036, -.045, zt - .088]); R = fr(.17, .15); ww, hh = (.262, .148) if not cl else (.176, .098); sc = sc if not cl else np.array([xd - .004, -.135, zt - .074]); R = R if not cl else fr(.10, .12)
    if cl: ww, hh = .118, .070
    O = loop(ww + .014, hh + .014, .012); k.at('black', slab(O, .012, -.012, 0, .003), R, sc); k.at('trim' if not cl else 'chrome', ringtube(loop(ww + .017, hh + .017, .013), .0019, -.004), R, sc); k.at('nav', quad(ww, hh, .0008), R, sc)
    if gt:
        kp = np.array([xd - .012, -.045, zt - .188]); R = fr(.42, .15); k.at('blacktrim', slab(loop(.268, .034, .008), .010, -.010, 0, .003), R, kp)
        for i, ic in enumerate((0, 1, 2, 3, 4, 5)): k.btn(kp + R @ np.array([-.0625 + i * .025, 0, 0]), .0225, .021, R, ic, 'black', .0045)
        for sx in (-1, 1): k.knob(kp + R @ np.array([sx * .110, 0, 0]), .0155, .016, .42, .15)
    if vt:
        kp = np.array([xd - .018, -.045, zt - .190]); R = fr(.50, .10)
        k.at('carbon', slab(loop(.250, .046, .010), .010, -.010, 0, .003), R, kp)
        for i, ic in enumerate((0, 2, 3, 1, 8)): q = kp + R @ np.array([-.080 + i * .040, 0, 0]); k.at('trim', tube(np.array([[-.011, -.013, 0], [-.011, -.013, .012], [-.011, .013, .012], [-.011, .013, 0]]), .0016, 5), R, q); k.at('trim', tube(np.array([[.011, -.013, 0], [.011, -.013, .012], [.011, .013, .012], [.011, .013, 0]]), .0016, 5), R, q); k.at('trim', L([(.005, 0), (.0042, .003), (.0032, .004), (.0036, .016), (0, .017)], 14).xf(np.array([[1, 0, 0], [0, .93, .37], [0, -.37, .93]])), R, q); k.at('icons', quad(.012, .012, .0006, ICON(ic)), R, q + R @ np.array([0, -.0165, 0]))
    if cl:
        for i in range(5): q = np.array([xd + .013, -.232 - i * .030, zt - .076]); R = fr(.05); k.at('chrome', L([(.0078, 0), (.0070, .0030), (.0045, .0036)], 20), R, q); k.at('chrome', L([(.0026, .002), (.0036, .018), (.0030, .021), (0, .022)], 12).xf(np.array([[1, 0, 0], [0, .94, -.34 if i % 2 else .34], [0, .34 if i % 2 else -.34, .94]])), R, q); k.at('icons', quad(.011, .011, .0004, ICON((8, 1, 3, 2, 9)[i])), R, q + R @ np.array([0, -.020, 0]))
    # console
    x0 = xd - .012; cf = fl + (.375 if not vt else .36); xs = c['seat']; pth = spline(np.array([(x0 + .045, zt - .150), (x0 - .004, zt - .215), (x0 - .050, cf + .055), (x0 - .115, cf + .012), (x0 - .22, cf), (xs + .16, cf - .004)]), 8); pth = pth[::-1] if False else pth; hw = .108 if not cl else .085
    A('leather', ribbon(pth[::-1], hw, .020, .34)); top_ = pth[len(pth) // 5 * 1:]; off = lambda P, d: P + np.stack([-np.gradient(P[:, 1]), np.gradient(P[:, 0])], 1) / np.linalg.norm(np.gradient(P, axis=0), axis=1)[:, None] * -d
    A('inlay2', ribbon(off(top_, .0035)[::-1], hw - .026, .004, .006)); [A('trim', tube(np.c_[off(top_, .0035)[:, 0], np.full(len(top_), s_ * (hw - .0215)), off(top_, .0035)[:, 1]], .0018, 5)) for s_ in (-1, 1)]; [A('stitch', stitch(np.c_[off(pth, .0006)[:, 0], np.full(len(pth), s_ * (hw + .003)), off(pth, .0006)[:, 1]], [0, 0, 1])) for s_ in (-1, 1)]
    zc = lambda x: float(np.interp(x, off(top_, .0035)[::-1, 0], off(top_, .0035)[::-1, 1])); flat = np.stack([[0, -1., 0], [1., 0, 0], [0, 0, 1.]], 1)
    arm = spline(np.array([(xs - .30, cf + .060), (xs - .08, cf + .072), (xs + .10, cf + .070), (xs + .150, cf + .058), (xs + .165, cf + .030)]), 6); A('leather2', ribbon(arm, hw - .012, .018, .07, .004)); [A('stitch', stitch(np.c_[arm[:, 0], np.full(len(arm), s_ * .012), arm[:, 1] + .0046], [0, 0, 1])) for s_ in (-1, 1)]
    if gt:
        gx_ = x0 - .165; g0 = np.array([gx_, 0, zc(gx_)]); k.at('trim', slab(loop(.062, .104, .012), .003, 0, 0, .001), flat, g0); m = L([(.036, .003), (.034, .010), (.028, .016), (.030, .022), (.020, .030), (.021, .035), (.012, .046), (.009, .056)], 4 * 8); k.add('leather', m.xf(flat, g0), node='lever'); k.add('trim', L([(.0075, .05), (.0070, .075)], 18).xf(flat, g0), node='lever'); k.add('trim', L([(.014, .072), (.0165, .078), (.0165, .080)], 24).xf(flat, g0), node='lever'); k.add('leather', L([(.0165, .080), (.0205, .092), (.0215, .106), (.0190, .118), (.0110, .1245), (0, .126)], 28).xf(flat, g0), node='lever'); k.add('icons', disc(.0085, .1264, ICON(16)).xf(flat, g0), node='lever'); k.piv['lever'] = tuple(g0)
        for i, ic in enumerate((9, 10, 11, 12)): q = np.array([x0 - .255 - (i // 2) * .030, (-.028 if i % 2 else .028), 0]); q[2] = zc(q[0]); k.btn(q, .040, .024, flat, ic)
        q = np.array([x0 - .335, 0, 0]); q[2] = zc(q[0]); k.add('trim', L([(.030, 0), (.029, .004), (.026, .005)], 36).xf(flat, q)); g = L([(.026, .005), (.0255, .016), (.023, .019), (.012, .0195), (0, .018)], 36); k.add('black', g.xf(flat, q)); k.add('needlew', box((0, .019, .0195), (.002, .008, .0008)).xf(flat, q)); k.add('icons', quad(.016, .016, .0202, ICON(13)).xf(flat, q))
    if vt:
        q = np.array([x0 - .150, 0, 0]); q[2] = zc(q[0]); k.add('trim', L([(.027, 0), (.0265, .004), (.022, .006), (.021, .003)], 36).xf(flat, q)); k.add('red', L([(.021, .003), (.0205, .007), (.016, .0085), (0, .009)], 32).xf(flat, q)); k.add('icons', quad(.026, .026, .0094, ICON(17)).xf(flat, q)); gu = lambda s_: np.array([[s_ * .032, -.030, .002], [s_ * .032, -.028, .022], [s_ * .030, .022, .034], [s_ * .030, .034, .018], [s_ * .030, .036, .002]]); [k.add('red', tube(spline(gu(s_), 4), .0026, 6).xf(flat, q)) for s_ in (-1, 1)]; k.add('red', tube(np.array([[-.030, .022, .034], [0, .022, .036], [.030, .022, .034]]), .0026, 6).xf(flat, q))
        for i, ic in enumerate((18, 19, 20)): q = np.array([x0 - .215 - i * .034, 0, 0]); q[2] = zc(q[0]); k.btn(q, .070, .028, flat, ic, 'blacktrim', .006, k=.9)
        for i, ic in enumerate((9, 12)): q = np.array([x0 - .325, (-.028 if i else .028), 0]); q[2] = zc(q[0]); k.btn(q, .040, .024, flat, ic)
    if cl:
        gx_ = x0 - .19; g0 = np.array([gx_, 0, zc(gx_)]); k.at('chrome', slab(loop(.070, .100, .008), .0035, 0, 0, .001), flat, g0); [k.at('gap', box((v, 0, .0037), (.0095, .074, .0006)), flat, g0) for v in (-.021, 0, .021)]; k.at('gap', box((0, 0, .0037), (.050, .0095, .0006)), flat, g0); k.add('chrome', L([(.0052, -.01), (.0044, .10)], 16).xf(flat, g0), node='lever'); k.add('wood', L([(.006, .098), (.012, .102), (.0195, .114), (.0215, .126), (.0185, .139), (.010, .1465), (0, .148)], 32).xf(flat, g0), node='lever'); k.add('icons', disc(.009, .1484, ICON(16)).xf(flat, g0), node='lever'); k.piv['lever'] = tuple(g0)
        q = np.array([x0 - .30, .03, 0]); q[2] = zc(q[0]); k.add('chrome', tube(np.array([q + [0, 0, 0], q + [-.05, 0, .035], q + [-.10, 0, .055]]), .006, 10)); k.add('leather', tube(np.array([q + [-.10, 0, .055], q + [-.13, 0, .064], q + [-.21, 0, .082], q + [-.222, 0, .084]]), [.009, .0125, .0120, .006], 14))
    # steering wheel, square to the car: the game tilts it
    S_ = lambda mt, m, node='steering': k.add(mt, m.xf(fr(), wp), node=node); Rw = .182 if not cl else .190; t = np.linspace(0, TAU, 121)
    if vt: rad = 1 / (np.abs(np.cos(t)) ** 3.4 + np.abs(np.sin(t)) ** 3.4) ** (1 / 3.4) * Rw * .955; P = np.stack([np.cos(t) * rad, np.clip(np.sin(t) * rad, -.140, .150), 0 * t], 1)
    else: P = np.stack([np.cos(t) * Rw, np.sin(t) * Rw, 0 * t], 1)
    if gt: P[:, 1] = np.maximum(P[:, 1], -.158)
    if not cl:
        grip = np.exp(-((np.abs(np.arctan2(P[:, 1], np.abs(P[:, 0]))) - .02) / .42) ** 2); rr = .0152 + .0022 * grip; hi_ = np.abs(np.arctan2(P[:, 1], np.abs(P[:, 0]))) < .62; m = tube(P, rr, 16); lab = np.repeat(hi_, 17); per = lab[m.T].all(1); a_, b_ = M(m.P, m.N, m.T[per], m.U).clean(), M(m.P, m.N, m.T[~per], m.U).clean(); S_('perf' if gt else 'suede', a_); S_('leather' if gt else 'carbon', b_)
        inn = nz(-P * [1, 1, 0]); S_('stitch', stitch(P + inn * (rr[:, None] + .0002) + [0, 0, .0022], inn, .006, .004, .0009)); S_('stitch', stitch(P + inn * (rr[:, None] + .0002) - [0, 0, .0022], inn, .006, .004, .0009))
        for sg in (-1, 1):
            for a_ in (-.62, .62): i = int(np.argmin(np.hypot(np.arctan2(P[:, 1], P[:, 0] * sg) - a_, 0))); S_('trim' if gt else 'red', tube(np.array([P[max(i - 1, 0)], P[i], P[min(i + 1, 120)]]) * [1, 1, 1] , rr[i] + .0009, 16) if False else L([(rr[i] + .0010, -.0022), (rr[i] + .0010, .0022)], 24).xf(frame(nz(P[(i + 1) % 120] - P[i - 1]), [0, 0, 1]), P[i]))
        if vt: S_('red', L([(.0166, -.006), (.0166, .006)], 24).xf(frame([1, 0, 0], [0, 0, 1]), (0, .150, 0)))
        hub = np.array([(-.052, .040), (0, .050), (.052, .040), (.066, .010), (.056, -.030), (.030, -.056), (0, -.062), (-.030, -.056), (-.056, -.030), (-.066, .010)]) * (1 if gt else .92); hub = spline(hub, 5, True); hub = np.vstack([hub, hub[:1]]); S_('leather' if gt else 'suede', dome(hub, .016, .010, 5, 12)); S_('leather' if gt else 'blacktrim', (lambda g: g if (g.N[:, :2] * g.P[:, :2]).sum(1).mean() > 0 else g.flip())(grid(np.stack([np.c_[hub * 1.0, np.full(len(hub), .0105)], np.c_[hub * 1.02, np.full(len(hub), .004)], np.c_[hub * .9, np.full(len(hub), -.045)]])))); S_('trim', ringtube(hub * 1.015, .0016, .0085)); S_('trim', L([(.0185, .0245), (.0180, .0275), (.0165, .0280)], 32)); S_('crest', disc(.0168, .0276, (0, 0, 1, 1)))
        # spokes: satin plates with switch pods set into them
        for sg in (-1, 1):
            X = np.linspace(.050, .172, 9); w0 = np.interp(X, [.05, .09, .172], [.030, .022, .017]); cy = np.interp(X, [.05, .172], [-.004, .004]); rows = [np.stack([X * sg, cy + w0 * q, .006 - .012 * ((X - .05) / .122) ** 1.5 + dz], 1) for q, dz in ((-1.05, -.010), (-1, -.002), (-.92, 0), (.92, 0), (1, -.002), (1.05, -.010))]; S_('trim' if gt else 'carbon', out_(grid(np.array(rows))))
            pod = loop(.060, .034, .008); pc = np.array([sg * .100, .0005, .003]); S_('black', slab(pod, .005, 0, .001, .0015).xf(None, pc)); ics = ((21, 22, 23, 24) if sg < 0 else (25, 26, 27, 28)); Rb = np.eye(3); Bn = lambda q, w_, h_, ic: (S_('blacktrim', slab(loop(w_, h_, .003, 3), .003, .0056, .0004, .0008).xf(None, q)), S_('icons', quad(min(w_, h_) * .86, min(w_, h_) * .86, .0095, ICON(ic)).xf(None, q))); [Bn(pc + [dx * .0142, dy * .0078, 0], .0262, .0140, ics[i]) for i, (dx, dy) in enumerate(((-1, 1), (1, 1), (-1, -1), (1, -1)))]
        lw = [(.020, -.050), (.016, -.100), (.014, -.146 if gt else -.132)]
        for sg in (-1, 1): X = np.linspace(-.050, -.150 if gt else -.134, 8); off_ = np.interp(X, [-.15, -.05], [.020, .030]); S_('trim' if gt else 'carbon', out_(grid(np.stack([np.stack([sg * (off_ + w_), X, .004 - .008 * ((X + .05) / -.1) + dz], 1) for w_, dz in ((-.009, -.007), (-.0075, 0), (.0075, 0), (.009, -.007))]))))
        # drive-mode dial on the wheel
        md = np.array([.050, -.082, .002]); S_('trim', L([(.0150, -.004), (.0150, .004), (.0135, .006)], 28).xf(None, md)); S_('red' if vt else 'black', L([(.0135, .006), (.0125, .014), (.010, .0155), (0, .0155)], 28).xf(None, md)); S_('needlew', box((0, .0080, .0158), (.0016, .0060, .0006)).xf(None, md))
        if vt:
            xs_ = np.linspace(-.060, .060, 13); S_('black', box((0, .1505, .0155), (.140, .010, .006), .002)); [S_('shift', quad(.0072, .0044, .0188, (i / 13, 0, 1 / 13, 1)).xf(None, (x, .1505, 0))) for i, x in enumerate(xs_)]
        for sg, nm in ((-1, 'padL'), (1, 'padR')):
            q = np.array([(.058, -.010), (.098, -.006), (.140, .014), (.150, .050), (.146, .078), (.128, .074), (.112, .040), (.086, .022), (.058, .016)]); q = spline(q, 5, True); q = np.vstack([q, q[:1]]) * [sg, 1]; m = slab(q, .004, -.034, 0, .0012); k.add('carbon' if vt else 'trim', (m + dome(q, 0, -.034).flip()).xf(fr(), wp), node=nm); k.add('icons', quad(.016, .016, -.0296, ICON(30 if sg < 0 else 31)).xf(fr(), wp + fr() @ np.array([sg * .134, .054, 0])), node=nm); k.piv[nm] = tuple(wp)
    else:
        S_('wood', tube(P, .0118, 14)); [S_('chrome', L([(.0026, 0), (.0022, .0010), (0, .0012)], 8).xf(None, (math.cos(a_) * Rw, math.sin(a_) * Rw, .0114))) for a_ in np.linspace(0, TAU, 25)[:-1]]
        for a_ in (0, pi, -pi / 2):
            ca, sa = math.cos(a_), math.sin(a_); Rz = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]); X = np.linspace(.030, Rw - .006, 14); w_ = np.interp(X, [.03, .10, Rw], [.021, .013, .0165]); zz = -.030 + .030 * ((X - .03) / (Rw - .036)) ** .8; S_('trim', out_(grid(np.stack([np.stack([X, w_ * q, zz + dz], 1) for q, dz in ((-1, -.003), (-.94, 0), (.94, 0), (1, -.003))]))).xf(Rz)); [S_('gap', L([(r_, 0), (0, .0001)], 20).xf(None, (x_, 0, float(np.interp(x_, X, zz)) + .0006)).xf(Rz)) or S_('chrome', L([(r_ + .0010, -.0004), (r_ + .0006, .0010), (r_, .0004)], 20).xf(None, (x_, 0, float(np.interp(x_, X, zz)) + .0003)).xf(Rz)) for x_, r_ in ((.068, .0085), (.096, .0072), (.121, .0062), (.143, .0062))]
        S_('trim', L([(.040, -.034), (.039, -.026), (.034, -.023)], 40)); S_('black', L([(.034, -.023), (.031, -.012), (.022, -.0085)], 36)); S_('chrome', L([(.0225, -.010), (.0215, -.0075), (.0195, -.0068)], 32)); S_('crest', disc(.0196, -.0070, (0, 0, 1, 1)))
    # column and stalks
    Rt = lambda p: np.array(p); A('blacktrim', tube(np.array([wp + [.020, 0, -.010], wp + [.05, 0, -.022], wp + [.20, 0, -.075]]), [.036, .040, .046], 20))
    for sg in (-1, 1): p0 = wp + np.array([.045, sg * .030, -.012]); A('blacktrim' if not cl else 'chrome', tube(np.array([p0, p0 + [-.006, sg * .05, .008], p0 + [-.010, sg * .095, .016], p0 + [-.011, sg * .112, .018]]), [.0055, .0050, .0065, .0050] if not cl else [.0028, .0026, .0030, .0052], 10))
    # doors
    xa, xb = xd + .085, xs - .30; nx = 26; X = np.linspace(xa, xb, nx); LS = sw.L; sl = LS[LS[:, 1] < np.median(LS[:, 1]) + .02]; uz = np.array([[-p[0], p[1]] for p in LS]); belt = np.array([min([p[1] for p in uz if abs(p[0] - x) < .05] or [zt + .05]) for x in X]); belt = np.convolve(np.r_[[belt[0]] * 3, belt, [belt[-1]] * 3], np.ones(7) / 7, 'valid') + .006
    def door(rows, mat):
        G = np.array([[[x, Yb(x, b + dz if dz > -9 else fl) - ins, b + dz if dz > -9 else fl] for x, b in zip(X, belt)] for dz, ins in rows]); S3 = np.stack([spline(G[:, j], 4) for j in range(nx)], 1); m = grid(S3); m = m if m.N[:, 1].mean() < 0 else m.flip(); k.add(mat, m, True); return S3
    D0 = door([(.012, .006), (.004, .030), (-.010, .050), (-.040, .064), (-.090, .060), (-.120, .054)], pad); D1 = door([(-.120, .052), (-.128, .060), (-.180, .070), (-.235, .066), (-.262, .056)], 'leather2'); D2 = door([(-.262, .054), (-.270, .058), (-.36, .060), (-.46, .052), (-9.1, .070)], 'leather')
    sm = D0[11]; k.add('stitch', stitch(sm + [0, -.0006, .0002], [0, -.8, .6]), True); k.add('ambient', tube(D1[0] + [0, -.0035, 0], .0016, 5), True); k.add('trim', tube(D1[0] + [0, -.0030, -.004], .0022, 6), True); [k.add('stitch', stitch(D1[i] + [0, -.0008, 0], [0, -1, 0]), True) for i in ((5, 12) if not cl else (5,))]
    if cl:                                                                                    # wooden door capping
        k.add('wood', (lambda m: m if m.N[:, 2].mean() > 0 else m.flip())(grid(np.stack([D0[2] + [0, .010, .008], D0[2] + [0, -.004, .010], D0[4] + [0, -.012, .002], D0[7] + [0, -.008, 0]]))), True)
    ax = np.linspace(xd - .16, xs - .06, 14); yb = np.array([Yb(x, float(np.interp(x, X[::-1], belt[::-1])) - .24) for x in ax]); az = np.array([float(np.interp(x, X[::-1], belt[::-1])) - .235 for x in ax]); az = az + np.r_[.030, .012, np.zeros(12)]; sec = [(-.052, -.045), (-.060, -.006), (-.072, .006), (-.104, .010), (-.126, .002), (-.130, -.018), (-.116, -.040), (-.075, -.060)]; G = np.stack([np.stack([ax, yb + a_, az + b_], 1) for a_, b_ in sec]); m = grid(np.stack([spline(G[:, j], 3) for j in range(14)], 1)); m = m if m.N[:, 2].mean() > 0 else m.flip(); k.add('leather', m, True); e = G[:, 0]; k.add('leather', M(np.vstack([e, e.mean(0)]), np.tile([1., 0, 0], (9, 1)), [[i, i + 1, 8] for i in range(7)] + [[i + 1, i, 8] for i in range(7)]), True)
    for i in range(3): q = np.array([ax[2] - .030 * i - .01, yb[3] - .092, az[4] + .0105]); k.add('black', slab(loop(.030, .022, .004, 3), .005, 0, .001, .001).xf(flat, q), True); k.add('trim', box((0, .006, .0062), (.024, .003, .002), .0008).xf(flat, q), True)
    hx = np.linspace(xd - .20, xd - .36, 9); hy = np.array([Yb(x, belt[8] - .17) for x in hx]) - .066 - .034 * np.sin(np.linspace(0, pi, 9)) ** .5; k.add('trim' if not cl else 'chrome', tube(np.stack([hx, hy, np.full(9, belt[8] - .165)], 1), .0066, 10), True)
    q = np.array([xd - .10, Yb(xd - .10, belt[5] - .40) - .062, belt[5] - .40]); k.add('speaker', disc(.070, .004, (0, 0, 1, 1)).xf(frame([0, -1., .05], [0, 0, 1]), q), True); k.add('trim', L([(.074, 0), (.073, .005), (.069, .004)], 44).xf(frame([0, -1., .05], [0, 0, 1]), q), True)
    q = np.array([xd + .070, yE - .075, float(z[4]) + .004]); k.add('speaker', disc(.030, .003, (0, 0, .5, .5)).xf(frame([-.25, -.2, 1.], [1, 0, 0]), q), True); k.add('trim', L([(.033, -.002), (.0325, .004), (.0295, .003)], 36).xf(frame([-.25, -.2, 1.], [1, 0, 0]), q), True)
    # seats: pleated centres, piped bolsters
    z0 = fl + .10; sp = spline(np.array([(xs + .245, z0 + .055), (xs + .225, z0 + .120), (xs + .10, z0 + .128), (xs - .08, z0 + .098), (xs - .19, z0 + .105), (xs - .255, z0 + .19), (xs - .305, z0 + .36), (xs - .365, z0 + .56), (xs - .415, z0 + .66)]), 12)[::-1]; ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sp, axis=0), axis=1))]; pl = -.0045 * np.exp(-((np.mod(ln, .052) - .026) / .006) ** 2)
    for sy in (-1, 1):
        y0 = sy * abs(ys); T_ = lambda m: m.xf(None, (0, y0, 0)); A('perf2', T_(ribbon(sp, .125, .010, .05, .0, 11, pl))); bol = off(sp[::-1], -.012)[::-1]
        for s2 in (-1, 1): r = np.interp(np.linspace(0, 1, len(sp)), [0, .08, .3, .5, .62, .92, 1], [.022, .044, .056, .040, .044, .050, .028]); pp = np.c_[bol[:, 0], np.full(len(bol), y0 + s2 * .172), bol[:, 1] + .010]; A('leather', tube(pp, r, 14)); ed = np.c_[sp[:, 0], np.full(len(sp), y0 + s2 * .134), sp[:, 1]]; A('leather2', tube(ed + [0, 0, .003], .0032, 6))
        A('leather', box((0, 0, 0), (.085, .27, .175), .035, None).xf(np.array([[.97, 0, -.24], [0, 1, 0], [.24, 0, .97]]), (xs - .455, y0, z0 + .765))); A('crest', disc(.020, 0, (0, 0, 1, 1)).xf(fr(.24), (xs - .4125, y0, z0 + .785))); [A('trim', tube(np.array([[xs - .43, y0 + s2 * .05, z0 + .64], [xs - .455, y0 + s2 * .05, z0 + .71]]), .006, 8)) for s2 in (-1, 1)]; A('black', box((xs - .02, y0, z0 - .03), (.46, .40, .10), .02)); A('black', box((xs - .36, y0, z0 + .33), (.05, .34, .60), .02).xf(None, (-.03, 0, 0)))
        bz = np.array([[xs - .43, y0 + sy * .13, z0 + .70], [xs - .33, y0 + sy * .06, z0 + .52], [xs - .24, y0 - sy * .04, z0 + .30], [xs - .10, y0 - sy * .16, z0 + .13]]) + [.035, 0, 0]; bz = spline(bz, 8)
    # floor, bulkhead, pedals
    A('carpet', out_(grid(np.stack([np.stack([np.full(9, x), np.linspace(-.82, .82, 9), np.full(9, fl)], 1) for x in np.linspace(xb - .1, xd + .20, 14)])), (0, 0, 1))); A('carpet', out_(grid(np.stack([np.stack([np.full(13, xb - .02 - .10 * t), np.linspace(-.78, .78, 13), np.full(13, fl + t * (zt - fl + .02))], 1) for t in np.linspace(0, 1, 6)])), (1, 0, 0)))
    for dy, w_, h_ in ((-.075, .045, .15), (.015, .075, .070), (.095, .065, .070))[:3 if cl else 2]: q = np.array([xd + .105, ys + dy, fl + .13]); R = fr(.60); k.at('trim', slab(loop(w_, h_, .008), .005, 0, .001, .0012), R, q); [k.at('black', box((0, v, .0060), (w_ * .7, .006, .002), .0008), R, q) for v in np.linspace(-h_ * .33, h_ * .33, 4)]
    # mirror, aimed at the driver so that it shows the road behind
    vt_ = ws.L[:, 1].max(); ym = .080; h = B.ray(ws.o + ws.v * (vt_ - (.045 if not vt else .25)) + np.array([0, ym, 0]) + ws.n * .5, -ws.n)[0]; mp = h + np.array([-.075, 0, -.070 if not vt else -.040]); eye = np.array(c['eye']); n = nz(nz(eye - mp) + nz(np.array([-1, 0, -.05]))); R = np.stack([nz(np.cross(UP, n)), nz(np.cross(n, np.cross(UP, n))), n], 1); mw, mh = (.232, .062) if not cl else (.205, .052); O = loop(mw, mh, .022 if not cl else .026, 8); k.at('black' if not cl else 'chrome', slab(O * 1.045, .022, -.0225, 0, .004), R, mp); k.at('mirror', dome(O * .985, 0, .0002, 4, 4), R, mp); A('black', tube(np.array([mp - n * .02, mp - n * .05 + [0, 0, .02], h + [-.004, 0, -.004]]), [.011, .009, .016], 12)); k.c['mirror'] = [[-mp[1], mp[2], -mp[0]], [-n[1], n[2], -n[0]]]
    # window surrounds and roof lining trim
    shell = B.mesh.offset(-.015); keep = (shell.P[:, 0] > xb - .5) & (shell.P[:, 0] < F0[:, 0].max() + .12) & (shell.P[:, 2] > zt - .05); shell = M(shell.P, shell.N, shell.T[keep[shell.T].all(1)], shell.U).clean()
    for ft in (ws, sw):
        d = ft.dist(shell); near = np.abs(d) < .06; m = shell.refine(near); m = m.refine(np.abs(ft.dist(m)) < .03); d = ft.dist(m); _, m, _ = m.split(.034 - d if False else d - .030); d = ft.dist(m)
        a_, b_, _ = shell.refine(near).split(ft.dist(shell.refine(near)) - .020); d2 = ft.dist(a_); _, r_, _ = a_.split(d2 + .016); o_ = sw if ft is ws else ws; r_ = r_.refine(np.abs(o_.dist(r_)) < .04); _, r_, _ = r_.split(o_.dist(r_) + .012); k.add('frit', r_.flip(), True) if not vt else None
        L3 = ft.L[::2]; L3 = np.vstack([L3, L3[:1]]); ring = [];
        for u_, v_ in L3:
            if ft is ws and (ft.u[1] * u_ < -.001 if ft.u[1] else 0): pass
            q = ft.o + ft.u * u_ + ft.v * v_; s_ = 1 if q[1] >= 0 else -1; h = B.ray(q * [1, s_, 1] + ft.n * [1, s_, 1] * .5, -ft.n * [1, s_, 1]); inn = h is not None and (sw if ft is ws else ws).dist(M(np.array([h[0]] * 3), np.array([h[1]] * 3), [[0, 1, 2]]))[0] < -.006; ring.append((h[0] - h[1] * .017) * [1, s_, 1] if h is not None and not inn else None)
        runs = [[]]
        for p in ring: runs[-1].append(p) if p is not None else runs.append([])
        for run in runs:
            if len(run) > 2: k.add('blacktrim' if not cl else 'chrome', tube(np.array(run), .0075 if not cl else .0060, 8), ft is sw)
    if not vt:                                                                               # sun visors
        for sy in (-1, 1):
            G = []
            for t in np.linspace(0, 1, 5): v = vt_ + .030 + t * .085; row = [B.ray(ws.o + ws.v * v * [1, 0, 1] + np.array([0, abs(yy), 0]) + ws.n * .5, -ws.n) for yy in np.linspace(.14, .14 + .40, 11)]; G.append([(q[0] - q[1] * .030) * [1, sy, 1] for q in row])
            m = grid(np.array(G)); m = m if m.N[:, 2].mean() < 0 else m.flip(); A('headliner', m.offset(.0064) + m.offset(-.010).flip()); G = np.array(G); [A('headliner', tube(q, .0062, 8)) for q in (np.vstack([G[0], G[1:, -1], G[-1][::-1], G[1:-1, 0][::-1], G[:1, 0]]),)]
    q = B.ray((float(h[0][0]) if False else mp[0] - .16, 0, 2), (0, 0, -1))[0]; A('blacktrim', box((0, 0, 0), (.13, .12, .022), .008).xf(None, q + [0, 0, -.030])); [A('ambient', L([(.009, 0), (0, .001)], 16).xf(frame([0, 0, -1.], [1, 0, 0]), q + [0, s_ * .032, -.0415])) for s_ in (-1, 1)]
    hands(k, wp, Rw if not vt else Rw * .955, .0174 if not cl else .0118); return k
def main():
    import json; D = dict(
        serano=dict(style='gt', xd=.455, zt=.862, ys=.355, floor=.24, wheel=(.290, .355, .775), seat=-.30, eye=(-.135, .355, 1.060)),
        vento=dict(style='vento', xd=.70, zt=.812, ys=.36, floor=.17, wheel=(.535, .36, .735), seat=-.04, eye=(.115, .36, .985)),
        classica=dict(style='classica', xd=.20, zt=.880, ys=.33, floor=.27, wheel=(.030, .33, .790), seat=-.54, eye=(-.415, .33, 1.065)))
    for n in which:
        feats = {}; gw = bc.glasswork
        def grab(car, body, fs, *a, **kw): feats['f'] = fs; return body
        bc.glasswork = grab; Q0 = bc.Q; bc.Q = 1
        cab = {}; real = bc.Body
        class Stop(Exception): pass
        def after(car, body, fs, *a, **kw): cab['car'] = car; feats['f'] = fs; raise Stop
        bc.glasswork = after
        try: bc.CARS[n]()
        except Stop: pass
        bc.glasswork = gw; bc.Q = Q0; sw, ws = feats['f'][0], feats['f'][2 if n == 'classica' else 1]; c = D[n]; c.update(sw=sw, ws=ws); k = build(cab['car'], c); k.home = 'body'; bc.headliner(k, k_hull(cab['car']), feats['f'], c['xd'] + .5, c['seat'] - 1.1, c['zt']); g = Glb(); k.export(g, '', k.piv); g.save(f'{OUT}/{n}_kit_raw.glb'); print(n, {a: b for a, b in k.tris().items()})
        T3 = lambda p: [round(float(-p[1]), 4), round(float(p[2]), 4), round(float(-p[0]), 4)]; info = dict(eye=T3(c['eye']), wheel=T3(c['wheel']), wrist=c['wrist'], mirror=c['mirror'][0], lever=T3(k.piv['lever']) if 'lever' in k.piv else None, dials={a: [*T3(k.piv[a]), *b] for a, b in c['dials'].items()}); J = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/car/cockpits.json'); A = json.load(open(J)) if os.path.exists(J) else {}; A[n] = info; json.dump(A, open(J, 'w'), indent=1)
def k_hull(car): return car.hull
if __name__ == '__main__': main()
