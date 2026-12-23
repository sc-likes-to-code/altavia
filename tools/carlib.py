"""Car body modeller. x = forward, y = left (we model y>=0 and mirror), z = up. Metres."""
import numpy as np, math
from scipy.interpolate import PchipInterpolator
TAU = 2 * math.pi
def nz(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def curve(d):
    k = sorted(d); return PchipInterpolator(k, [d[a] for a in k], extrapolate=False), k[0], k[-1]
class F:                                   # 1D feature curve with clamped ends
    def __init__(s, d): s.f, s.a, s.b = curve(d)
    def __call__(s, x): return s.f(np.clip(x, s.a, s.b))
def spline(P, n, closed=False, alpha=.5):
    """Centripetal Catmull-Rom through P (k,d); n samples per segment (int or list)."""
    P = np.asarray(P, float); k = len(P); m = k if closed else k - 1; out = []
    for i in range(m):
        p1, p2 = P[i], P[(i + 1) % k]; p0 = P[(i - 1) % k] if closed or i else 2 * p1 - p2; p3 = P[(i + 2) % k] if closed or i < k - 2 else 2 * p2 - p1
        t = [0]; [t.append(t[-1] + max(np.linalg.norm(b - a), 1e-6) ** alpha) for a, b in ((p0, p1), (p1, p2), (p2, p3))]; c = n[i] if hasattr(n, '__len__') else n; u = np.linspace(t[1], t[2], c, endpoint=False)[:, None]
        A1 = (t[1] - u) / (t[1] - t[0]) * p0 + (u - t[0]) / (t[1] - t[0]) * p1; A2 = (t[2] - u) / (t[2] - t[1]) * p1 + (u - t[1]) / (t[2] - t[1]) * p2; A3 = (t[3] - u) / (t[3] - t[2]) * p2 + (u - t[2]) / (t[3] - t[2]) * p3
        B1 = (t[2] - u) / (t[2] - t[0]) * A1 + (u - t[0]) / (t[2] - t[0]) * A2; B2 = (t[3] - u) / (t[3] - t[1]) * A2 + (u - t[1]) / (t[3] - t[1]) * A3; out.append((t[2] - u) / (t[2] - t[1]) * B1 + (u - t[1]) / (t[2] - t[1]) * B2)
    if not closed: out.append(P[-1:])
    return np.concatenate(out)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)

class M:
    """Triangle soup with shared vertices: P positions, N normals, T triangles, U uv."""
    def __init__(s, P=None, N=None, T=None, U=None):
        s.P = np.zeros((0, 3)) if P is None else np.asarray(P, float); s.N = np.zeros((0, 3)) if N is None else np.asarray(N, float); s.T = np.zeros((0, 3), int) if T is None else np.asarray(T, int).reshape(-1, 3); s.U = np.zeros((len(s.P), 2)) if U is None else np.asarray(U, float)
    def copy(s): return M(s.P.copy(), s.N.copy(), s.T.copy(), s.U.copy())
    def __add__(s, o): return M(np.vstack([s.P, o.P]), np.vstack([s.N, o.N]), np.vstack([s.T, o.T + len(s.P)]), np.vstack([s.U, o.U]))
    def mirror(s): return M(s.P * [1, -1, 1], s.N * [1, -1, 1], s.T[:, ::-1], s.U)
    def both(s): return s + s.mirror()
    def both2(s): return s + s.flip()
    def xf(s, R=None, t=(0, 0, 0), k=1):
        R = np.eye(3) if R is None else np.asarray(R, float); k = np.broadcast_to(np.asarray(k, float), (3,)); return M((s.P * k) @ R.T + t, nz(s.N / k) @ R.T, s.T if np.prod(k) * np.linalg.det(R) > 0 else s.T[:, ::-1], s.U)
    def flip(s): return M(s.P, -s.N, s.T[:, ::-1], s.U)
    def offset(s, d): return M(s.P + s.N * d, s.N, s.T, s.U)
    def clean(s):
        if not len(s.T): return M()
        u, inv = np.unique(s.T, return_inverse=True); return M(s.P[u], s.N[u], inv.reshape(-1, 3), s.U[u])
    def renormal(s, blend=1.):
        k = np.round(s.P / 1e-5).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); f = np.cross(s.P[s.T[:, 1]] - s.P[s.T[:, 0]], s.P[s.T[:, 2]] - s.P[s.T[:, 0]]); A = np.zeros((inv.max() + 1, 3)); [np.add.at(A, inv[s.T[:, i]], f) for i in range(3)]; s.N = nz(nz(A)[inv] * blend + s.N * (1 - blend)); return s
    def flatn(s):
        P = s.P[s.T].reshape(-1, 3); f = nz(np.cross(P[1::3] - P[0::3], P[2::3] - P[0::3])); return M(P, np.repeat(f, 3, 0), np.arange(len(P)).reshape(-1, 3), s.U[s.T].reshape(-1, 2))
    def refine(s, near):
        """Quarters triangles where near(vertex) is true for any corner."""
        hit = near[s.T].any(1)
        if not hit.any(): return s
        E = np.sort(np.stack([s.T[:, [0, 1]], s.T[:, [1, 2]], s.T[:, [2, 0]]], 1), 2); key = E[..., 0].astype(np.int64) * len(s.P) + E[..., 1]; u = np.unique(key[hit]); at = np.searchsorted(u, key).clip(0, len(u) - 1); mk = u[at] == key; ids = np.where(mk, at + len(s.P), -1); c = mk.sum(1)
        A, B = u // len(s.P), u % len(s.P); P = np.vstack([s.P, (s.P[A] + s.P[B]) / 2]); N = np.vstack([s.N, nz(s.N[A] + s.N[B])]); U = np.vstack([s.U, (s.U[A] + s.U[B]) / 2]); out = [s.T[c == 0]]; f = lambda *q: out.append(np.stack(q, 1))
        T, m = s.T[c == 3], ids[c == 3]; f(T[:, 0], m[:, 0], m[:, 2]); f(m[:, 0], T[:, 1], m[:, 1]); f(m[:, 2], m[:, 1], T[:, 2]); f(m[:, 0], m[:, 1], m[:, 2])
        def turn(sel, k): r = np.arange(sel.sum())[:, None]; o = (k[:, None] + np.arange(3)) % 3; return s.T[sel][r, o], ids[sel][r, o]
        T, m = turn(c == 1, np.argmax(mk[c == 1], 1)); f(T[:, 0], m[:, 0], T[:, 2]); f(m[:, 0], T[:, 1], T[:, 2])          # neighbours are split to match, so no cracks
        T, m = turn(c == 2, (np.argmin(mk[c == 2], 1) + 1) % 3); f(m[:, 0], T[:, 1], m[:, 1]); f(T[:, 0], m[:, 0], m[:, 1]); f(T[:, 0], m[:, 1], T[:, 2])
        return M(P, N, np.vstack(out), U)
    def cutout(s, ft, levels=1):
        """split() along a feature after refining the mesh round its outline."""
        for r in (.035, .014)[:levels]: s = s.refine(np.abs(ft.dist(s)) < r)
        return s.split(ft.dist(s))
    def split(s, d):
        """Cuts along d = 0. Returns (part with d<0, part with d>=0, boundary edges of the first part as pairs of (P,N))."""
        d = np.where(np.abs(d) < 1e-7, 1e-7, d); D = d[s.T]; neg = D < 0; c = neg.sum(1); ins = s.T[c == 3]; outs = s.T[c == 0]; mix = np.nonzero((c == 1) | (c == 2))[0]
        if not len(mix): return M(s.P, s.N, ins, s.U).clean(), M(s.P, s.N, outs, s.U).clean(), None
        T = s.T[mix]; ng = neg[mix]; lone = np.where(c[mix] == 1, np.argmax(ng, 1), np.argmin(ng, 1)); r = np.arange(len(T)); a, b, e = T[r, lone], T[r, (lone + 1) % 3], T[r, (lone + 2) % 3]
        def cut(i, j): t = (d[i] / (d[i] - d[j]))[:, None]; return s.P[i] + (s.P[j] - s.P[i]) * t, nz(s.N[i] + (s.N[j] - s.N[i]) * t), s.U[i] + (s.U[j] - s.U[i]) * t
        p1, n1, u1 = cut(a, b); p2, n2, u2 = cut(a, e); n0 = len(s.P); k = len(T); P = np.vstack([s.P, p1, p2]); N = np.vstack([s.N, n1, n2]); U = np.vstack([s.U, u1, u2]); i1 = n0 + r; i2 = n0 + k + r; tri = np.stack([a, i1, i2], 1); q1 = np.stack([i1, b, e], 1); q2 = np.stack([i1, e, i2], 1); L = ng[r, lone]
        I = np.vstack([ins, tri[L], q1[~L], q2[~L]]); O = np.vstack([outs, tri[~L], q1[L], q2[L]]); E = np.where(L[:, None], np.stack([i1, i2], 1), np.stack([i2, i1], 1)); return M(P, N, I, U).clean(), M(P, N, O, U).clean(), (P[E[:, 0]], N[E[:, 0]], P[E[:, 1]], N[E[:, 1]])
def walls(E, depth, dirn=None, taper=0., facing=1):
    """Extrudes boundary edges inwards; facing=1 faces the hole."""
    if E is None: return M()
    a, na, b, nb = E; da = -na * depth if dirn is None else np.broadcast_to(np.asarray(dirn) * depth, a.shape); db = -nb * depth if dirn is None else np.broadcast_to(np.asarray(dirn) * depth, a.shape); P = np.vstack([a, b, b + db, a + da]); k = len(a); r = np.arange(k); f = nz(np.cross(b - a, da)); T = np.vstack([np.stack([r, r + k, r + 2 * k], 1), np.stack([r, r + 2 * k, r + 3 * k], 1)]); m = M(P, np.tile(f, (4, 1)), T).renormal(); return m if facing > 0 else m.flip()

class Feature:
    """A closed outline drawn on a plane; dist() is the signed distance (negative inside) of surface points seen along the plane normal."""
    def __init__(s, o, n, up, pts, round_n=8, sharp=False, near=.6, face=.05):
        s.o = np.asarray(o, float); s.n = nz(n); s.v = nz(np.asarray(up, float) - s.n * np.dot(up, s.n)); s.u = np.cross(s.v, s.n); P = np.asarray(pts, float); s.L = P if sharp else spline(P, round_n, True); s.near = near; s.face = face
    def uv(s, P): d = P - s.o; return np.stack([d @ s.u, d @ s.v], 1)
    def dist(s, m):
        q = s.uv(m.P); d = poly_sd(q, s.L); ok = (m.N @ s.n > s.face) & (np.abs((m.P - s.o) @ s.n) < s.near); return np.where(ok, d, np.maximum(d, .05))
def poly_sd(q, L):
    lo, hi = L.min(0) - .15, L.max(0) + .15; near = np.all((q > lo) & (q < hi), 1); out = np.full(len(q), .3); Q = q[near]
    if not len(Q): return out
    a = L; b = np.roll(L, -1, 0); e = b - a; w = Q[:, None] - a[None]; h = np.clip((w * e).sum(2) / np.maximum((e * e).sum(1), 1e-12), 0, 1); d = np.sqrt((((w - e * h[..., None]) ** 2).sum(2)).min(1)); c1 = Q[:, None, 1] >= a[None, :, 1]; c2 = Q[:, None, 1] < b[None, :, 1]; cr = e[:, 0] * w[..., 1] - e[:, 1] * w[..., 0]; flips = (c1 & c2 & (cr > 0)) | (~c1 & ~c2 & (cr < 0)); out[near] = np.where(flips.sum(1) % 2 == 1, -d, d); return out
def line_d(q, L):
    a, b = L[:-1], L[1:]; e = b - a; out = np.full(len(q), 1.); sg = np.ones(len(q)); lo, hi = L.min(0) - .1, L.max(0) + .1; nr = np.all((q > lo) & (q < hi), 1); Q = q[nr]
    if len(Q): w = Q[:, None] - a[None]; h = np.clip((w * e).sum(2) / np.maximum((e * e).sum(1), 1e-12), 0, 1); D = ((w - e * h[..., None]) ** 2).sum(2); i = D.argmin(1); r = np.arange(len(Q)); cr = e[i, 0] * w[r, i, 1] - e[i, 1] * w[r, i, 0]; out[nr] = np.sqrt(D[r, i]) * np.where(cr < 0, -1, 1)
    return out

# ---------- primitives ----------
def grid(P, closed_u=False, uvs=None):
    """P (a,b,3) -> smooth mesh; normal = d/da x d/db."""
    a, b = P.shape[:2]; du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    if closed_u: du[0] = du[-1] = (P[1] - P[-2]) / 2
    N = nz(np.cross(du, dv)); I = np.arange(a * b).reshape(a, b); T = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); U = np.stack(np.meshgrid(np.linspace(0, 1, a), np.linspace(0, 1, b), indexing='ij'), -1) if uvs is None else uvs; return M(P.reshape(-1, 3), N.reshape(-1, 3), T, U.reshape(-1, 2))
def lathe(prof, n=48, axis='y', crease=35):
    """prof [(r, h)]; splits normals at creases. Axis y by default (wheel axle)."""
    prof = np.asarray(prof, float); out = M(); runs = []; cur = [0]
    for i in range(1, len(prof) - 1):
        cur.append(i); a, b = nz(prof[i] - prof[i - 1]), nz(prof[i + 1] - prof[i])
        if a @ b < math.cos(math.radians(crease)): runs.append(cur); cur = [i]
    cur.append(len(prof) - 1); runs.append(cur); t = np.linspace(0, TAU, n + 1)
    for r in runs:
        p = prof[r]; G = np.stack([p[:, None, 0] * np.cos(t), np.broadcast_to(p[:, None, 1], (len(p), n + 1)), p[:, None, 0] * np.sin(t)], -1); m = grid(G); out = out + m
    return out if axis == 'y' else out.xf([[0, 1, 0], [1, 0, 0], [0, 0, 1]]) if axis == 'x' else out.xf([[1, 0, 0], [0, 0, 1], [0, 1, 0]])
def tube(path, r, n=10, closed=False):
    p = np.asarray(path, float); T = nz(np.gradient(p, axis=0)); u = nz(np.cross(T[0], [.12, .3, .95])); G = []; r = np.broadcast_to(np.asarray(r, float), (len(p),))
    for i in range(len(p)): u = nz(u - T[i] * (u @ T[i])); v = np.cross(T[i], u); a = np.linspace(0, TAU, n + 1)[:, None]; G.append(p[i] + (u * np.cos(a) + v * np.sin(a)) * r[i])
    m = grid(np.array(G)); return m.flip() if (m.N[0] @ (m.P[0] - p[0])) < 0 else m
def box(c, s, bevel=.0, R=None):
    """Bevelled box: smooth rounded edges when bevel > 0."""
    s = np.asarray(s, float) / 2; b = min(bevel, s.min() * .98)
    if b <= 0:
        out = M(); 
        for ax in range(3):
            for sg in (-1, 1): u, v = (ax + 1) % 3, (ax + 2) % 3; P = np.zeros((4, 3)); P[:, ax] = sg * s[ax]; P[:, u] = [-s[u], s[u], s[u], -s[u]]; P[:, v] = [-s[v], -s[v], s[v], s[v]]; N = np.zeros((4, 3)); N[:, ax] = sg; out = out + M(P, N, [[0, 1, 2], [0, 2, 3]] if sg > 0 else [[0, 2, 1], [0, 3, 2]], P[:, [u, v]])
    else:
        out = M(); k = 3; e = np.concatenate([-1 + 0 * np.arange(k), np.array([]), 0 * np.arange(k) + 1]); th = np.concatenate([np.linspace(-math.pi / 4, 0, k), np.linspace(0, math.pi / 4, k)])
        for ax in range(3):
            for sg in (-1, 1):
                u, v = (ax + 1) % 3, (ax + 2) % 3; G = np.zeros((2 * k, 2 * k, 3)); NN = np.zeros_like(G); tu, tv = np.meshgrid(np.tan(th), np.tan(th), indexing='ij'); su, sv = np.meshgrid(e, e, indexing='ij'); n = nz(np.stack([np.ones_like(tu), tu, tv], -1)); G[..., ax] = sg * (s[ax] - b + b * n[..., 0]); G[..., u] = su * (s[u] - b) + b * n[..., 1]; G[..., v] = sv * (s[v] - b) + b * n[..., 2]; NN[..., ax] = sg * n[..., 0]; NN[..., u] = n[..., 1]; NN[..., v] = n[..., 2]; m = grid(G); m.N = NN.reshape(-1, 3); fn = np.cross(m.P[m.T[:, 1]] - m.P[m.T[:, 0]], m.P[m.T[:, 2]] - m.P[m.T[:, 0]]); bad = (fn * m.N[m.T[:, 0]]).sum(1) < 0; m.T[bad] = m.T[bad][:, ::-1]; out = out + m
    return out.xf(R, c)
def plate(L2, th, frame=None, bevel=0.):
    """Extruded 2D outline (fan-triangulated from its centroid, so roughly star-shaped)."""
    L = np.asarray(L2, float); n = len(L); c = L.mean(0); area = np.sum(L[:, 0] * np.roll(L[:, 1], -1) - np.roll(L[:, 0], -1) * L[:, 1]); L = L if area > 0 else L[::-1]; P = np.vstack([np.c_[L, np.full(n, th)], [[*c, th]]]); T = [[i, (i + 1) % n, n] for i in range(n)]; top = M(P, np.tile([0, 0, 1.], (n + 1, 1)), T, P[:, :2]); bot = M(P * [1, 1, 0], np.tile([0, 0, -1.], (n + 1, 1)), np.array(T)[:, ::-1], P[:, :2]); Q = np.stack([np.c_[np.vstack([L, L[:1]]), np.zeros(n + 1)], np.c_[np.vstack([L, L[:1]]), np.full(n + 1, th)]], 1); sd = grid(Q); m = top + bot + sd; return m if frame is None else m.xf(frame[0], frame[1])
def frame(n, up): n = nz(n); v = nz(np.asarray(up, float) - n * np.dot(up, n)); return np.stack([np.cross(v, n), v, n], 1)

# ---------- body ----------
class Body:
    def __init__(s, spec, nx=170, k=1.):
        s.spec = spec; q = lambda n: max(2, int(round(n * k))); K = spec['keys']; f = [(F(a), F(b)) for a, b in K]; s.f = f; xf, xr = spec['front'], spec['rear']; x1, x0 = xf + .02, xr - .02
        # stations: denser at the wheels, ends and screens
        t = np.linspace(x0, x1, 4000); w = 1 + sum(a * np.exp(-((t - c) / r) ** 2) for c, r, a in spec.get('dense', [])); W = np.cumsum(w); X = np.interp(np.linspace(W[0], W[-1], q(nx)), W, t); nseg = [q(n) for n in spec['nseg']]; s.nseg = nseg; rows = []
        for x in X:
            pts = np.array([[float(a(x)), float(b(x))] for a, b in f]); pts = np.vstack([pts, [[-pts[-2][0], pts[-2][1]]]]); c = spline(pts, nseg + [1]); c = c[:sum(nseg) + 1]; fl = np.linspace(0, 1, 6)[:-1, None]; c = np.vstack([np.c_[c[0][0] * fl, np.full(5, c[0][1])], c]); rows.append(np.c_[np.full(len(c), x), c])
        G = np.array(rows); ec = spec['end_c']; rr = 1 - np.linspace(0, 1, q(20))[1:] ** 1.0
        def cap(ring, z0): return [np.c_[ring[:, 0], ring[:, 1] * a, z0 + (ring[:, 2] - z0) * a] for a in rr]
        G = np.concatenate([np.array(cap(G[0], ec[1]))[::-1], G, np.array(cap(G[-1], ec[0]))]); y, z = G[..., 1], G[..., 2]; G[..., 0] = smin(G[..., 0], spec['xf'](y, z), spec['kf']); G[..., 0] = -smin(-G[..., 0], -spec['xr'](y, z), spec['kr'])
        # stations squeezed together by the bumper faces only make slivers: thin them, keeping x monotone at the flank
        keep = [0]; mid = G.shape[1] // 2
        for i in range(1, len(G)):
            st = G[i] - G[keep[-1]]
            if np.linalg.norm(st, axis=1).max() > .007 and (i < 20 * k or i > len(G) - 20 * k or np.median(st[:, 0]) > .002): keep.append(i)
        G = G[keep]; ne = min(q(20) + q(30), len(G) // 3)
        def even(H):                        # same surface, but every column spaced alike, so rows cannot bunch or cross
            L = np.concatenate([np.zeros((1, H.shape[1])), np.cumsum(np.linalg.norm(np.diff(H, axis=0), axis=2), 0)]); tot = np.maximum(L[-1], 1e-9); u = (L / tot).mean(1); u = .5 * u + .5 * np.linspace(0, 1, len(u)); return np.stack([np.stack([np.interp(u * tot[j], L[:, j], H[:, j, c]) for c in range(3)], 1) for j in range(H.shape[1])], 1)
        G = np.concatenate([even(G[:ne]), G[ne:-ne], even(G[-ne:])])
        if 'post' in spec: G = spec['post'](G)
        G[:, -1, 1] = 0; s.G = G; m = grid(G); 
        # the seam at y = 0 must stay smooth
        N = m.N.reshape(G.shape); N[:, -1, 1] = 0; m.N = nz(N.reshape(-1, 3)); s.mesh = m if m.N[(G.shape[0] // 2) * G.shape[1] + G.shape[1] - 1][2] > 0 else m.flip()
    def folds(s):
        """Triangles whose winding disagrees with their normals: each one is a crease in the loft."""
        m = s.mesh; f = np.cross(m.P[m.T[:, 1]] - m.P[m.T[:, 0]], m.P[m.T[:, 2]] - m.P[m.T[:, 0]]); a = np.linalg.norm(f, axis=1); d = (f * m.N[m.T].mean(1)).sum(1) / np.maximum(a, 1e-12); return m.P[m.T[(d < .2) & (a > 2e-7)][:, 0]]
    def ray(s, o, d):
        """First hit of a ray with the untrimmed body (y>=0 half)."""
        m = s.mesh; o = np.asarray(o, float); d = nz(d); a, b, c = m.P[m.T[:, 0]], m.P[m.T[:, 1]], m.P[m.T[:, 2]]; e1, e2 = b - a, c - a; h = np.cross(d, e2); det = (e1 * h).sum(1); det = np.where(np.abs(det) < 1e-12, 1e-12, det); q = o - a; u = (q * h).sum(1) / det; r = np.cross(q, e1); v = (r @ d) / det; t = (e2 * r).sum(1) / det; ok = (u > -1e-4) & (v > -1e-4) & (u + v < 1.0001) & (t > 1e-4)
        if not ok.any(): return None
        i = np.nonzero(ok)[0][np.argmin(t[ok])]; T = m.T[i]; n = nz(m.N[T[0]] * (1 - u[i] - v[i]) + m.N[T[1]] * u[i] + m.N[T[2]] * v[i]); return o + d * t[i], n
class Car:
    def __init__(s): s.parts = {}
    def add(s, mat, m, both=False, node='body'):
        if both: m = m.both()
        s.parts.setdefault(node, {}).setdefault(mat, []).append(m)
    def tris(s): return {n: sum(len(m.T) for L in p.values() for m in L) for n, p in s.parts.items()}
    def export(s, glb, prefix='', pivots=None):
        for node, mats in s.parts.items():
            pv = np.array((pivots or {}).get(node, (0, 0, 0)), float); prims = []
            for mat, L in mats.items():
                m = L[0]
                for x in L[1:]: m = m + x
                m = m.clean(); Pp = m.P - pv; prims.append((mat, np.stack([-Pp[:, 1], Pp[:, 2], -Pp[:, 0]], 1), np.stack([-m.N[:, 1], m.N[:, 2], -m.N[:, 0]], 1), m.U, m.T, {}))
            glb.add(prefix + node, prims, [-pv[1], pv[2], -pv[0]])
