"""Racing parts shared by every car: splitter, dive planes, arch flares, skirts, diffuser, wing, vents, tow hooks."""
from carparts import *
XZ = np.array([[1., 0, 0], [0, 0, 1], [0, 1, 0]])          # draws a plate in the x/z plane, thickness along y
SY = lambda P: P + [(-x, y) for x, y in P[::-1] if x > 1e-6]
def face(P, Q, out): m = grid(np.stack([P, Q], 1)); return m if np.mean((m.N * out).sum(1)) > 0 else m.flip()
def slab(A, C, th, up=(0, 0, 1)):
    """Thin plate between two edge curves; its top follows them."""
    A, C = np.asarray(A, float), np.asarray(C, float); u = nz(np.asarray(up, float)); d = u * th; o = nz((C - A).mean(0)); m = face(A, C, u) + face(A - d, C - d, -u) + face(C, C - d, o) + face(A, A - d, -o)
    for i, s in ((0, -1), (-1, 1)): t = nz(A[min(i + 1, len(A) - 1) if i == 0 else -1] - A[0 if i == 0 else -2]) * s; m = m + face(np.array([A[i], C[i]]), np.array([A[i] - d, C[i] - d]), t)
    return m
def fin(L, y, th=.008): return plate(L, th, (XZ, (0, y - th / 2, 0)))
def surf(B, x, y, z, d): h = B.ray(np.array([x, y, z]) - np.asarray(d, float) * 3, d); return h
def splitter(car, xf, z, out, w, node='aero', run=.42, fence=.07, stays=True, B=None):
    y = np.linspace(-w, w, 45); e = np.stack([xf(y, np.full(45, z)) + out * (1 - .35 * np.abs(y / w) ** 6), y, np.full(45, z)], 1); car.add('carbon', slab(e - [run, 0, 0], e, .014), node=node); x = e[-1][0]; car.add('carbon', fin([(x - run * .9, z - .004), (x + .004, z - .004), (x - .02, z + fence * .45), (x - run * .55, z + fence), (x - run * .9, z + fence)], w - .004), True, node=node)
    if stays and B:
        for yy in (.30,): h = surf(B, 0, yy, z + .16, (-1, 0, 0)); q = xf(np.array([yy]), np.array([z]))[0] + out * .7; car.add('chrome', tube([h[0] - [.01, 0, 0], (q, yy, z)], .0055, 7), True, node=node)
def canard(car, B, cx, z0, z1, a0=28, a1=74, w=.085, node='aero'):
    A, C = [], []
    for t in np.linspace(0, 1, 15):
        a = math.radians(a0 + (a1 - a0) * t); z = z0 + (z1 - z0) * t ** 1.7; h = surf(B, cx, 0, z, (-math.cos(a), -math.sin(a), 0))
        if not h: continue
        n = nz(h[1] * [1, 1, 0]); k = min(1, .30 + 1.6 * t) * (1 - .25 * t ** 6); A.append(h[0] - n * .012); C.append(h[0] + n * w * k)
    A, C = np.array(A), np.array(C); m = slab(A, C, .007); car.add('carbon', m, True, node=node); e = C[-5:]; car.add('carbon', slab(e, e + [0, 0, .035], .006, (e[-1] - A[-1])), True, node=node)
def flare(car, B, x, z, r, out=.032, w=.075, mat='paint', node='aero', a0=.02, a1=None):
    """Widened wheel arch laid over the body."""
    k = 44; G = []
    for a in np.linspace(a0, math.pi - a0 if a1 is None else a1, k):
        c, s = math.cos(a), math.sin(a); e = max(0, min(1, min(a - a0, (math.pi - a0 if a1 is None else a1) - a) / .30)) ** .6; o = out * (.35 + .65 * e); row = []
        for d, q in ((w, -.004), (w * .72, .30), (w * .42, .72), (w * .16, .95), (.004, 1.), (-.006, .9)):
            h = B.ray((x + c * (r + max(d, .012)), 2, z + s * (r + max(d, .012))), (0, -1, 0)); y = (h[0][1] if h else 0) + (q * o if q > 0 else q); row.append((x + c * (r + d), y, z + s * (r + d)))
        row.append((row[-1][0], row[-1][1] - .05, row[-1][2])); G.append(row)
    G = np.array(G); y = G[..., 1]; ref = y[:, 3:4]; y[:, :3] = np.maximum(y[:, :3], ref - np.array([.075, .045, .018])); m = grid(G); m = m if m.N.reshape(k, 7, 3)[k // 2][2][1] > 0 else m.flip(); car.add(mat, m, True, node=node)
def skirt(car, B, x0, x1, z, out=.075, node='aero', up=.11):
    xs = np.linspace(x0, x1, 26); y = np.array([(lambda h: h[0][1] if h else .8)(B.ray((x, 2, z + .05), (0, -1, 0))) for x in xs]); t = np.linspace(0, 1, 26); k = .45 + .55 * t; C = np.stack([xs, y + out * k, np.full(26, z)], 1); A = np.stack([xs, y - .10, np.full(26, z)], 1); car.add('carbon', slab(A, C, .013), True, node=node)
    xe, ye = xs[-1], C[-1][1]; car.add('carbon', fin([(xe, z - .012), (xe, z + up), (xe + .05, z + up), (xe + .24, z + .012), (xe + .26, z - .012)], ye - .006, .009), True, node=node); car.add('carbon', slab(C[:-1] - [0, .012, 0], C[:-1], .010).xf(None, (0, 0, .010)), True, node=node)
def diffuser(car, x0, x1, w, z0, z1, n=4, node='body', drop=.035):
    y = np.linspace(-w, w, 9); A = np.stack([np.full(9, x0), y, np.full(9, z0)], 1); C = np.stack([np.full(9, x1), y, np.full(9, z1)], 1); car.add('carbon', slab(A, C, .012), node=node); n = 3; ys = [0] + [w * (i + 1) / n for i in range(n)]; zb = z0 + (z1 - z0) * .30   # few, shallow strakes between two end plates, so the tail reads as one shape
    for q in ys: end = q > w - .01; L = [(x0, z0), (x1, z1 - .005), (x1 - .02, z1 - .03), (x1 - .005, z0 + (z1 - z0) * .45), (x1 + .16, z0 - drop * .6), (x0 - .03, z0 - drop * .6)] if end else [(x0, z0), (x1 + .02, z1 - .008), (x1 + .03, z1 - .03), (x1 + .10, zb), (x1 + .20, z0 - drop * .4), (x0 - .03, z0 - drop * .4)]; car.add('carbon' if end else 'blacktrim', fin(L, min(q, w - .005), .009), q > 0, node=node)
def aerofoil(w, c, k=11, tw=.03, th=.12):
    t = np.linspace(0, 1, k) ** 1.4; up = [(-x * c, c * (th * 2.2 * math.sqrt(x) * (1 - x) * .45 + x * .16)) for x in t]; lo = [(-x * c, c * (-th * 2.6 * math.sqrt(x) * (1 - x) + x * .145)) for x in t[::-1]]; P = np.array(up + lo) + [c / 2, 0]; y = np.linspace(-w / 2, w / 2, 25); G = np.stack([np.stack([P[:, 0], np.full(len(P), b), P[:, 1] - tw * (abs(b) / w * 2) ** 2.5], 1) for b in y]); m = grid(G); return m if m.N[12 * len(P) + k // 2][2] > 0 else m.flip()
def ribbon(path, w, y, th=.012):
    p = np.asarray(path, float); T = nz(np.gradient(p, axis=0)); n = np.stack([-T[:, 1], T[:, 0]], 1); w = np.broadcast_to(np.asarray(w, float), (len(p),))[:, None] / 2; P = lambda q: np.stack([q[:, 0], np.full(len(q), y + th / 2), q[:, 1]], 1); return slab(P(p + n * w), P(p - n * w), th, (0, 1, 0))
def gtwing(car, w, c, at, foot, y=.42, neck=True, node='wing', plate_h=.24):
    """Wing hung from above on swan-neck mounts, with a second element and shaped end plates."""
    x, z = at; car.add('carbon', aerofoil(w, c).xf(None, (x, 0, z)), node=node); car.add('carbon', aerofoil(w, c * .30, 7, .03, .10).xf(frame((.42, 0, .9), (1, 0, 0)) @ np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.]]) if False else None, (x - c * .60, 0, z + c * .235)), node=node); h = plate_h; L = [(x + c * .62, z - h * .30), (x + c * .66, z + h * .02), (x + c * .30, z + h * .40), (x - c * .80, z + h * .52), (x - c * .86, z + h * .30), (x - c * .74, z - h * .48), (x + c * .30, z - h * .48)]; car.add('carbon', fin(L, w / 2, .010), True, node=node); car.add('caliper', fin([(x - c * .30, z + h * .33), (x - c * .74, z + h * .44), (x - c * .76, z + h * .34), (x - c * .30, z + h * .22)], w / 2 + .003, .010), True, node=node); fx, fz = foot
    if neck: P = spline([(fx, fz - .03), (fx - .015, fz + (z - fz) * .55), (x + c * .72, z + .045), (x + c * .34, z + .075), (x + c * .06, z + .030)], 7); car.add('carbon', ribbon(P, np.interp(np.linspace(0, 1, len(P)), [0, .3, .7, 1], [.17, .09, .045, .10]), y), True, node=node)
    else: car.add('carbon', fin([(fx + .09, fz - .03), (fx - .09, fz - .03), (x - c * .25, z), (x + c * .25, z)], y, .012), True, node=node)
def gills(car, body, B, x, y, n=5, dx=.042, w=.17, tilt=0.):
    """A row of slots over the wheel, to let the air out."""
    for i in range(n):
        h = B.ray((x - i * dx, y + tilt * i, 3), (0, 0, -1)); f = Feature(h[0], h[1], (1, 0, 0), [(-w / 2, -.009), (w / 2, -.009), (w / 2, .009), (-w / 2, .009)], near=.06, face=.3, round_n=4); g, body, E = body.cutout(f, 2); car.add('black', walls(E, .026, nz((-.7, 0, -1))), True); car.add('black', M(g.P + nz((-.7, 0, -1)) * .026, g.N, g.T, g.U), True)
    return body
def blades(car, B, o, v, vs, y0, y1, mat='carbon', w=.05, tilt=.018, both=True):
    for q in vs:
        p = np.asarray(o, float) + np.asarray(v, float) * q; ys = np.linspace(y0, y1, 12); P = np.array([(lambda h: h[0])(B.ray((p[0], abs(a), 3), (0, 0, -1))) * [1, np.sign(a) or 1, 1] for a in ys]); car.add(mat, slab(P + [w / 2, 0, -.006 - tilt], P + [-w / 2, 0, -.002 + tilt * .4], .005), both)
def hook(car, B, y, z, x0, node='aero', r=.030):
    """Yellow tow ring. It stands on the nose at (y, z), wherever the bodywork is there; x0 is used where nothing is behind it."""
    h = B.ray((3.2, abs(y), z), (-1, 0, 0)); x = float(h[0][0]) if h is not None else x0; print('hook', round(x, 3), x0); c = np.array([x - .012 + r, y, z]); a = np.linspace(0, TAU, 21); car.add('caliper', tube(np.stack([c[0] + np.cos(a) * r, np.full(21, c[1]), c[2] + np.sin(a) * r], 1), .0065, 7), node=node)
def scoop(car, B, x0, x1, w, h, node='aero', mat='carbon'):
    G = []; k = 17
    for t in np.linspace(0, 1, 12):
        x = x0 + (x1 - x0) * t; b = B.ray((x, 0, 3), (0, 0, -1))[0][2]; H = h * (1 - t ** 2.2) + .001; W = w / 2 * (1 - .35 * t); a = np.linspace(0, math.pi, k); c, s = np.cos(a), np.sin(a); G.append(np.stack([np.full(k, x), np.sign(c) * np.abs(c) ** .6 * W, b - .01 + np.abs(s) ** .6 * (H + .01)], 1))
    G = np.array(G); m = grid(G); m = m if m.N.reshape(12, k, 3)[2][k // 2][2] > 0 else m.flip(); car.add(mat, m, node=node); c = G[0].mean(0) + [-.02, 0, 0]; P = np.vstack([(G[0] - c) * [1, .88, .86] + c + [-.004, 0, -.002], [c]]); T = [[i, i + 1, k] for i in range(k - 1)]; car.add('gap', M(P + [.012, 0, 0], np.tile([1., 0, 0], (k + 1, 1)), T) + M(P + [.012, 0, 0], np.tile([1., 0, 0], (k + 1, 1)), np.array(T)[:, ::-1]), node=node)
def sharkfin(car, B, x0, x1, h, node='body', mat='carbon'):
    xs = np.linspace(x0, x1, 14); b = np.array([B.ray((x, 0, 3), (0, 0, -1))[0][2] for x in xs]); zt = b[0] + .01 + h * np.linspace(0, 1, 14) ** .55; zt = np.minimum(np.maximum(zt, b + .01), b[0] + h); lo = np.stack([xs, np.full(14, .006), b - .02], 1); hi = np.stack([xs, np.full(14, .006), zt], 1); car.add(mat, slab(lo, hi, .012, (0, 1, 0)), node=node)
def pins(car, B, at, node='aero'):
    for x, y in at: h = B.ray((x, y, 3), (0, 0, -1)); L = lathe([(.017, 0), (.017, .004), (.013, .006), (.005, .006), (.005, .016), (0, .017)], 14, 'z'); L = L if L.N[-1][2] > 0 else L.flip(); car.add('chrome', L.xf(frame(h[1], (1, 0, 0)), h[0]), True, node=node)
def cage(car, x0, x1, top, w, zf, zb, node='cabin', r=.019, mat='steel'):
    """Roll cage: main hoop, front legs and door bars."""
    hoop = lambda x, W, H, b: spline([(x, W, b), (x, W, H - .16), (x, W * .80, H - .02), (x, 0, H), (x, -W * .80, H - .02), (x, -W, H - .16), (x, -W, b)], 6); car.add(mat, tube(hoop(x1, w, top, zb), r, 8), node=node); car.add(mat, tube(spline([(x0, w * 1.02, zf), (x0 - .28, w * .92, top - .10), (x1 + .25, w * .80, top - .01), (x1, w * .78, top - .02)], 7), r, 8), True, node=node); car.add(mat, tube([(x1, w * .8, top - .06), (x1, -w * .85, zb + .1)], r * .85, 8), node=node); car.add(mat, tube([(x1, w, zb + .42), (x0 - .06, w * 1.02, zb + .10)], r * .85, 8), True, node=node)
