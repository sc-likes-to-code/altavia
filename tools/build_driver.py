"""Sculpts the person at the wheel: race suit, harness, neck support, gloves and two helmets. usage: build_driver.py OUT.glb
Axes while building: x forward, y to the driver's left, z up; the origin is the base of the neck. The game bends the figure with eight joints."""
import sys, os, json, math
OUT = sys.argv[1]; sys.argv = [sys.argv[0], '/tmp']; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from skimage.measure import marching_cubes
import build_cockpits as K; from carlib import M, nz, grid, lathe, tube, frame, box, spline; from glbio import Glb
pi, TAU = math.pi, math.tau; A = lambda *v: np.array(v, float); smn = K.smn; cap = K.cap_sd
def ell(P, c, r): q = (P - c) / r; k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / r, axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
SUIT, BELT, RUBBER, SHELL, VISOR, CARBON, GLOVE, METAL, KNIT = range(9)
TORSO, HEAD, UL, UR, FL, FR, HL, HR = range(8)
# ---------- the pose it is built in ----------
TILT, RIM, RHO = .36, .178, .0155; WC = A(.625, 0, -.125); UP, FO = .292, .266
Rw = np.stack([A(math.cos(TILT), 0, -math.sin(TILT)), A(0, 1, 0), A(math.sin(TILT), 0, math.cos(TILT))], 1)          # wheel axes in the car
h2w = np.stack([A(0, 1, 0), A(-1, 0, 0), A(0, 0, 1)], 1)                                                               # hand axes (out, to driver, along rim) in wheel axes
hand_pt = lambda q: WC + Rw @ (h2w @ A(*q) + A(0, RIM, 0))
SH = A(-.004, .172, -.052); WR = hand_pt((.062, .118, -.040))
def elbow(S, W, a, b, pole):
    d = W - S; L = np.linalg.norm(d); L = min(L, a + b - .002); u = d / np.linalg.norm(d); t = (a * a - b * b + L * L) / (2 * L); h = math.sqrt(max(a * a - t * t, 0)); p = pole - u * (pole @ u); return S + u * t + p / np.linalg.norm(p) * h
EL = elbow(SH, WR, UP, FO, A(-.15, .50, -1.))
MY = A(1, -1, 1)
# ---------- cloth: folds where the suit bends ----------
def folds(P):
    out = 0; rs = np.random.RandomState(4)
    for f, a in ((26, .0026), (47, .0016), (83, .0008)):
        k = nz(rs.normal(size=3) * [1, .5, 1.3]) * f; w = rs.normal(size=3) * f * .33; w2 = rs.normal(size=3) * f * .21; s = np.sin(P @ k + 1.7 * np.sin(P @ w + 1) + 1.1 * np.sin(P @ w2)); out = out + a * (1 - np.abs(s)) ** 2
    return out
def limb(P, a, b, ra, rb, bend, amp=.0052, n=7):
    """Tapered limb with cloth rings that gather toward the bend."""
    d = b - a; L = np.linalg.norm(d); u = d / L; q = P - a; t = np.clip(q @ u / L, 0, 1); e = q - np.outer(q @ u, u); v = nz(np.cross(u, A(.3, .1, 1))); w = np.cross(u, v); an = np.arctan2(e @ w, e @ v); r = ra + (rb - ra) * t; g = np.exp(-((t - bend) / .30) ** 2); s = np.sin(t * n * TAU + 1.6 * np.sin(an) + .9 * np.sin(2 * an + 7 * t)); return np.linalg.norm(q - np.outer(t * L, u), axis=1) - (r + amp * g * (1 - np.abs(s)) ** 1.5)
def torso(P, fine=True):
    y = np.abs(P[:, 1]); Q = np.c_[P[:, 0], y, P[:, 2]]; d = ell(Q, A(.006, 0, -.150), A(.122, .172, .165)); d = smn(d, ell(Q, A(.040, .075, -.130), A(.075, .085, .085)), .045); d = smn(d, ell(Q, A(.045, 0, -.300), A(.122, .156, .150)), .06); d = smn(d, ell(Q, A(.095, 0, -.425), A(.150, .176, .115)), .06)
    d = smn(d, cap(Q, A(-.022, .0, -.018), A(-.012, .150, -.044), .058, .060), .040); d = smn(d, cap(Q, A(.115, .092, -.445), A(.545, .150, -.330), .086, .064), .035); d = smn(d, cap(Q, A(.545, .150, -.330), A(.74, .135, -.470), .064, .052), .02)
    z = P[:, 2] + .24 * (P[:, 0] - .05); d = d - .0035 * np.exp(-((z + .352) / .020) ** 6) * (P[:, 0] < .22)                                     # waist belt
    c = np.linalg.norm(np.c_[np.hypot((P[:, 0] - .004) / 1.08, P[:, 1]) - .066, (P[:, 2] - .036 + .35 * (P[:, 0] - .0)) / 1.7], axis=1) - .0115; d = smn(d, c, .012)            # stand-up collar
    return d - folds(P) * np.clip((-.02 - P[:, 2]) / .08, .25, 1) if fine else d
neck = lambda P: cap(P, A(-.012, 0, -.02), A(.018, 0, .150), .058, .056)
def arms(P, fine=True):
    y = np.abs(P[:, 1]); Q = np.c_[P[:, 0], y, P[:, 2]]; a = 1. if fine else 0; u = limb(Q, SH, EL, .060, .047, 1., .0058 * a); f = limb(Q, EL, WR, .047, .0335, 0., .0056 * a, 8); return u, f
def body(P):
    u, f = arms(P); return smn(torso(P), smn(u, f, .018), .030)
def coarse(P):
    u, f = arms(P, False); return smn(torso(P, False), smn(u, f, .018), .030)
# ---------- meshing ----------
def mc(sd, lo, hi, step):
    n = np.ceil((A(*hi) - A(*lo)) / step).astype(int); g = [lo[i] + np.arange(n[i]) * step for i in range(3)]; P = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3); s = np.concatenate([sd(q) for q in np.array_split(P, 12)]); V, T, _, _ = marching_cubes(s.reshape(n), 0, spacing=(step,) * 3); V = V + A(*lo); return shade(V, T, sd)
def grad(sd, V, e=.0012): return nz(np.stack([sd(V + d) - sd(V - d) for d in np.eye(3) * e], 1))
def shade(V, T, sd):
    N = grad(sd, V); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); ok = (f * N[T].mean(1)).sum(1) >= 0; T = np.where(ok[:, None], T, T[:, ::-1]); return M(V, N, T)
def hit(sd, o, d, far=.6):
    """Walks in from outside until it meets the surface."""
    o = np.atleast_2d(o).astype(float); d = nz(np.atleast_2d(d).astype(float)); t = np.full(len(o), far)
    for _ in range(90): t = t - np.clip(sd(o + d * t[:, None]), -.01, .05) * .8
    return o + d * t[:, None]
def strap(sd, rows, w, lift, th, nx=5):
    """Webbing laid on the body. rows: (origin, outward direction, sideways) per step."""
    out = []; e = np.linspace(-.5, .5, nx)
    pts = np.array([hit(sd, o + np.outer(e * w, s), np.tile(d, (nx, 1))) for o, d, s in rows]); k = np.ones(5) / 5
    for i in range(nx): pts[:, i] = np.stack([np.convolve(np.pad(pts[:, i, c], 2, 'edge'), k, 'valid') for c in range(3)], 1)
    D = np.array([nz(d) for _, d, _ in rows])[:, None]; top = pts + D * (lift + th); G = np.concatenate([(pts[:, :1] + D * (lift - .004)), top[:, :1] - D * 0, top[:, 1:-1], top[:, -1:], pts[:, -1:] + D * (lift - .004)], 1); m = grid(G); mid = len(G) // 2 * G.shape[1] + G.shape[1] // 2; return m if m.N[mid] @ D[len(G) // 2, 0] > 0 else m.flip()
Lp = []                                                                                                                 # (where, material, mesh, joint or weight function)
def add(where, mat, m, w): Lp.append((where, mat, m, w))
def skin(P):
    """Which joints pull each point of the suit."""
    y = np.abs(P[:, 1]); Q = np.c_[P[:, 0], y, P[:, 2]]; W = np.zeros((len(P), 8)); ax = nz(EL - SH); t = (Q - SH) @ ax; near = np.exp(-np.maximum(arms(P, False)[0], 0) / .02); a = np.clip((t + .035) / .085, 0, 1); a = a * a * (3 - 2 * a); inarm = np.minimum(*arms(P, False)) < torso(P, False) + .012 * a; a = np.where(inarm, a, a * np.clip(near * .0 + 1 - (torso(P, False) * -1 + .0) / .03, 0, 0) * 0); fx = nz(WR - EL); s = (Q - EL) @ nz(ax + fx); b = np.clip((s + .032) / .064, 0, 1); b = b * b * (3 - 2 * b); L = P[:, 1] > 0
    for side, (u, f) in ((L, (UL, FL)), (~L, (UR, FR))): W[side, u] = (a * (1 - b))[side]; W[side, f] = (a * b)[side]
    h = np.clip((P[:, 2] - .045) / .07, 0, 1) * (a <= 0); W[:, HEAD] = h; W[:, TORSO] = 1 - W[:, 1:].sum(1); return W
one = lambda j: (lambda P: np.eye(8)[np.full(len(P), j)])
both = lambda l, r: (lambda P: np.eye(8)[np.where(P[:, 1] > 0, l, r)])
def main():
    st = .0062; b = mc(lambda P: np.maximum(body(P), P[:, 0] - .70), (-.20, -.36, -.60), (.72, .36, .10), st); add('suit', SUIT, b, skin); add('suit', KNIT, mc(neck, (-.10, -.08, .02), (.10, .08, .17), .006), skin)
    # epaulettes and name tape
    for s in (1, -1):
        rows = [(A(-.012, s * y, -.09), A(-.06, s * .22 * (y / .16) ** 2, 1), A(1, 0, 0)) for y in np.linspace(.095, .185, 7)]; add('suit', BELT, strap(coarse, rows, .042, .0066, .0022), one(TORSO))
    # harness: over the shoulders to the buckle, and round the hips
    zb = -.318
    def over(y0, y1, a0, z1, n):
        R = []; m = int(n * .45)
        for q in np.linspace(a0, 0, m): R.append((A(-.012, y0, -.085), A(math.cos(q), 0, math.sin(q)), A(0, 1, 0)))
        for q in np.linspace(0, 1, n - m + 1)[1:]: R.append((A(-.012, y0 + (y1 - y0) * q ** 1.2, -.085 + (z1 + .085) * q), A(1, 0, .10 * q), A(0, 1, 0)))
        return R
    for s in (1, -1):
        add('hans', BELT, strap(coarse, over(s * .076, s * .026, 2.25, zb + .02, 26), .050, .0205, .0030), one(TORSO)); add('plain', BELT, strap(coarse, over(s * .076, s * .026, 2.25, zb + .02, 26), .050, .0085, .0030), one(TORSO)); add('hans', CARBON, strap(coarse, over(s * .078, s * .064, 2.35, -.135, 20), .064, .0085, .0095, 7), one(TORSO))
        rows = [(A(.03, 0, -.335 - .020 * q), A(math.cos(q * 1.75), s * math.sin(q * 1.75), .10), A(-.1, 0, 1)) for q in np.linspace(.08, 1, 14)]; add('suit', BELT, strap(coarse, rows, .044, .0085, .0030), one(TORSO))
        a = hit(coarse, A(-.012, s * .060, -.205), A(1, 0, .04))[0]
        add('suit', METAL, box((0, 0, 0), (.007, .058, .024), .003).xf(None, a + A(.016, 0, 0)), one(TORSO))
    c = hit(coarse, A(0, 0, zb), A(1, 0, .12))[0] + A(.010, 0, 0); F = frame(nz(A(1, 0, .22)), [0, 0, 1]); disc = lambda pr: (lambda m: m if m.N[int(np.argmax(m.P[:, 2]))][2] > 0 else m.flip())(lathe(pr, 28, 'z')); add('suit', RUBBER, disc([(.036, -.008), (.036, .008), (.032, .012), (.024, .012)]).xf(F, c), one(TORSO)); add('suit', METAL, disc([(.024, .012), (.022, .017), (0, .018)]).xf(F, c), one(TORSO))
    # neck support behind the helmet
    an = np.linspace(-1.95, 1.95, 41); rows = []
    for r, z in ((.092, .020), (.098, .010), (.108, .012), (.117, .052), (.121, .078), (.117, .083), (.112, .078), (.103, .040), (.092, .020)): k = np.clip((np.abs(an) - 1.35) / .6, 0, 1); rows.append(np.stack([-.004 - np.cos(an) * r * 1.02, np.sin(an) * r, z - k * (z - .030) * .75 - .012], 1))
    g = grid(np.array(rows)); i = 3 * 41 + 20; add('hans', CARBON, g if g.N[i][0] < 0 else g.flip(), one(TORSO))
    # gloves
    m, kn = K.hand(RHO, .0030); to = lambda q: q.xf(h2w, (0, RIM, 0)).xf(Rw, WC); dr = nz(A(.30, .92, -.30)); c0 = A(.0585, .112, -.0385); u = nz(np.cross(dr, A(0, 0, 1))); v = np.cross(dr, u); a = np.linspace(0, TAU, 25); cuff = grid(np.stack([c0 + dr * t + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * r for t, r in ((-.014, .0255), (-.012, .0300), (.010, .0335), (.045, .0390), (.047, .0370), (.030, .0300))])); cuff = cuff if ((cuff.P - c0) * cuff.N).sum(1).mean() > 0 else cuff.flip(); band = grid(np.stack([c0 + dr * t + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * r for t, r in ((-.0095, .0290), (-.008, .0340), (.008, .0368), (.0095, .0320))])); band = band if ((band.P - c0) * band.N).sum(1).mean() > 0 else band.flip()
    for mt, q in ((GLOVE, m), (GLOVE, cuff), (BELT, band)): q = to(q); add('suit', mt, q, one(HL)); add('suit', mt, q.mirror(), one(HR))
    # ---------- full-face helmet ----------
    H = A(.028, 0, .186); az = lambda P: np.arctan2(P[:, 1], P[:, 0] - H[0] + .02)
    def shell(P):
        q = P - H; y = np.abs(q[:, 1]); d = ell(q, A(-.012, 0, .014), A(.137, .117, .122)); d = smn(d, ell(q, A(.004, 0, -.040), A(.137, .110, .088)), .035); d = smn(d, ell(np.c_[q[:, 0], y, q[:, 2]], A(.058, .0, -.070), A(.098, .083, .052)), .035); d = np.maximum(d, -(q[:, 2] + .112 + .10 * q[:, 0])); lip = q[:, 2] - .030; d = d - .0075 * np.where(lip > 0, np.exp(-(lip / .007) ** 2), np.exp(-(lip / .040) ** 2)) * np.clip((-.050 - q[:, 0]) / .055, 0, 1) ** 1.5           # rear lip
        rib = (q[:, 0] - .055) / .012; d = d - .0085 * np.exp(-((y - .042) / .014) ** 4) * np.where(rib > 0, np.exp(-rib ** 2), np.exp(-(rib / 5.5) ** 2)) * np.clip((q[:, 2] - .05) / .02, 0, 1); sweep = q[:, 2] + .048 + .32 * (q[:, 0] + .02); d = d + .0022 * np.exp(-(sweep / .006) ** 2) * np.clip((y - .06) / .03, 0, 1) * np.clip((-.01 - q[:, 0]) / .02 + 1, 0, 1); return d
    def port(P, g=0.):
        x = np.abs(az(P)) * .118; z = P[:, 2] - H[2] - .012 - .010 * (x / .14) ** 2; a = np.abs(np.c_[x, z]) - A(.152, .042) + .024; return np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - .024 - g
    def slot(P): q = P - H; y = np.abs(q[:, 1]); a = np.abs(np.c_[y - .022, q[:, 2] + .078]) - A(.018, .0075) + .006; d = np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - .006; b = np.abs(np.c_[y - .040, q[:, 2] - .118 - .0]) - A(.0075, .012); return np.where(q[:, 0] > .05, np.where(q[:, 2] > .06, 9, d), 9)
    f = mc(shell, H - A(.19, .14, .13), H + A(.18, .14, .155), .0040); keep = port(f.P); f = f.refine(np.abs(keep) < .006); vis, sh, _ = f.split(port(f.P)); d = slot(sh.P); sh = sh.refine(np.abs(d) < .005); hol, sh, _ = sh.split(slot(sh.P)); sh = sh.split(-port(sh.P, .0022))[0]
    add('full', SHELL, sh, one(HEAD)); vis = M(vis.P + vis.N * (.0016 - .0040 * np.clip(1 + port(vis.P) / .004, 0, 1)[:, None]), vis.N, vis.T); add('full', VISOR, vis, one(HEAD)); add('full', RUBBER, M(hol.P - hol.N * .006, hol.N, hol.T), one(HEAD)); inn = f.offset(-.0030); add('full', RUBBER, inn.split(np.abs(port(inn.P)) - .012)[0], one(HEAD)); add('full', RUBBER, inn.split(slot(inn.P) - .006)[0].offset(.0004), one(HEAD))
    for s in (1, -1):
        p = hit(shell, H + A(-.030, 0, .004), A(0, s, 0), .3)[0]; n = grad(shell, p[None])[0]; add('full', RUBBER, disc([(.0190, -.004), (.0190, .003), (.0165, .0052), (.0060, .0052)]).xf(frame(n, [0, 0, 1]), p), one(HEAD)); add('full', METAL, disc([(.0060, .0052), (.0050, .0072), (0, .0072)]).xf(frame(n, [0, 0, 1]), p), one(HEAD))
        q0 = hit(shell, H + A(-.052, 0, -.052), A(-.25, s, 0), .3)[0]; q1 = A(-.078, s * .094, .052); add('hans', BELT, tube(spline(np.array([q0, q0 * .5 + q1 * .5 + A(-.008, s * .006, 0), q1]), 5), .0045, 6), lambda P, a=q0, b=q1: (lambda k: np.eye(8)[TORSO] * (1 - k) + np.eye(8)[HEAD] * k)(np.clip(((P - b) @ (a - b)) / ((a - b) @ (a - b)), 0, 1)[:, None])); add('full', METAL, disc([(.0085, -.003), (.0085, .003), (.006, .0045), (0, .005)]).xf(frame(grad(shell, q0[None])[0], [0, 0, 1]), q0), one(HEAD))
    r = np.array([hit(shell, H + A(-.006, 0, -.104), A(math.cos(t), math.sin(t), 0), .3)[0] for t in np.linspace(0, TAU, 41)]); add('full', RUBBER, tube(r + A(0, 0, -.004), .0055, 6), one(HEAD))
    under = grid(np.stack([r * 1. + A(0, 0, -.004), (r - H) * [.62, .62, 1] + H + A(0, 0, .004)])); add('full', RUBBER, under if under.N[:, 2].mean() < 0 else under.flip(), one(HEAD))
    # ---------- open helmet, goggles and a knitted mask ----------
    def dome(P): q = P - H; d = ell(q, A(-.010, 0, .012), A(.138, .122, .126)); d = smn(d, ell(q, A(-.018, 0, -.040), A(.122, .114, .080)), .03); return np.maximum(d, -(q[:, 2] + .090 - .20 * q[:, 0]))
    def face(P): q = P - H; y = np.abs(q[:, 1]); Q = np.c_[q[:, 0], y, q[:, 2]]; d = ell(q, A(.008, 0, -.012), A(.103, .080, .115)); d = smn(d, ell(q, A(.052, 0, -.082), A(.050, .046, .036)), .03); d = smn(d, cap(q, A(.100, 0, .010), A(.112, 0, -.028), .0100, .0150), .024); d = smn(d, ell(Q, A(.082, .034, -.022), A(.026, .024, .020)), .018); return smn(d, cap(q, A(-.01, 0, -.17), A(.0, 0, -.05), .060, .060), .02)
    def brow(P): x = np.abs(az(P)) * .125; z = P[:, 2] - H[2]; a = np.c_[x - .118, z - .046]; return np.linalg.norm(np.maximum(a + .03, 0), axis=1) + np.minimum((a + .03).max(1), 0) - .03
    f = mc(dome, H - A(.17, .14, .12), H + A(.15, .14, .155), .0040); f = f.refine(np.abs(brow(f.P)) < .006); _, sh, _ = f.split(brow(f.P)); add('open', SHELL, sh, one(HEAD)); add('open', RUBBER, sh.offset(-.012).flip(), one(HEAD)); add('open', KNIT, mc(lambda P: np.maximum(face(P), -(P[:, 0] - H[0] + .02)), H - A(.03, .10, .19), H + A(.15, .10, .11), .0040), one(HEAD))
    e = f.split(np.abs(brow(f.P)) - .0042)[0]; add('open', RUBBER, e.offset(.0024), one(HEAD)); e = f.split(np.maximum(np.abs(f.P[:, 2] - H[2] + .076 - .20 * (f.P[:, 0] - H[0])) - .0055, -brow(f.P)))[0]; add('open', RUBBER, e.offset(.0020), one(HEAD))
    def gog(P): q = P - H; y = np.abs(q[:, 1]); x = np.c_[y - .039, q[:, 2] - .008]; a = np.abs(x) - A(.036, .030) + .024; return np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - .024
    def goggle(P): q = P - H; y = np.abs(q[:, 1]); two = gog(P); br = np.maximum(y - .02, np.abs(q[:, 2] - .016) - .008); return smn(np.maximum(np.maximum(smn(two, br, .008), q[:, 0] - .124 + 4.6 * y * y), .070 - q[:, 0]), np.full(len(P), 9.), .001)
    g = mc(goggle, H + A(.05, -.10, -.05), H + A(.14, .10, .06), .0030); g = g.refine(np.abs(gog(g.P) + .0065) < .004); L_, fr, _ = g.split(np.maximum(gog(g.P) + .0065, .6 - g.N[:, 0])); add('open', METAL, fr, one(HEAD)); add('open', VISOR, L_, one(HEAD))
    t = np.linspace(.82, TAU - .82, 40); mix = lambda P: np.minimum(dome(P), face(P)); pts = [hit(mix, H + A(-.01, 0, .012 + .012 * (1 - math.cos(q)) * .5), A(math.cos(q), math.sin(q), 0), .3)[0] for q in t]; pts = np.array(pts); n = nz((pts - H) * [1, 1, 0]); w = A(0, 0, .011); s = grid(np.stack([pts - w, pts - w + n * .003, pts + w + n * .003, pts + w])); add('open', BELT, s if (s.N * np.tile(n, (4, 1))).sum(1).mean() > 0 else s.flip(), one(HEAD))
    # ---------- occlusion from the shape itself, then write ----------
    hans_b = lambda P: np.where(P[:, 2] > -.02, np.abs(np.hypot(P[:, 0] + .004, P[:, 1]) - .11) - .012 + np.maximum(np.abs(P[:, 2] - .04) - .035, 0) * 1. + np.maximum(P[:, 0] - .03, 0), 9)
    def ao(P, N, where):
        hd = (lambda q: np.minimum(dome(q), face(q))) if where == 'open' else shell; sd = lambda q: np.minimum(coarse(q), hd(q)); o = np.ones(len(P))
        for h, k in ((.012, .30), (.030, .32), (.065, .34), (.13, .34)): o *= 1 - k * np.clip(1 - np.maximum(sd(P + N * h), 0) / h, 0, 1)
        return np.clip(o * 1.12, .05, 1)
    g = Glb(); T3 = np.array([[0, -1., 0], [0, 0, 1.], [-1., 0, 0]]); npz = {}
    for i, (where, mat, m, w) in enumerate(Lp):
        W = w(m.P); a = ao(m.P, m.N, where); npz[f'{i}'] = dict(where=where, mat=mat, P=(m.P @ T3.T).astype('f4'), N=(nz(m.N) @ T3.T).astype('f4'), T=m.T.astype('u4'), W=W.astype('f4'), C=np.c_[a, np.full(len(a), mat / 16), np.zeros(len(a)), np.ones(len(a))].astype('f4'))
    write(npz); t3 = lambda p: [round(float(x), 4) for x in T3 @ p]; json.dump(dict(neck=t3(A(-.004, 0, .055)), head=t3(H), shoulder=t3(SH * MY), elbow=t3(EL * MY), wrist=t3(WR * MY), wheel=t3(WC), tilt=TILT, rim=RIM), open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/car/pilot.json'), 'w'))
def write(D):
    """Plain GLB with joints and weights per point; one mesh per outfit part."""
    import struct; B = bytearray(); J = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[])
    def acc(a, ty, ct, **k): B.extend(b'\0' * (-len(B) % 4)); J['bufferViews'].append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes)); B.extend(a.tobytes()); J['accessors'].append(dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=ty, **k)); return len(J['accessors']) - 1
    for part in ('suit', 'hans', 'plain', 'full', 'open'):
        L = [d for d in D.values() if d['where'] == part]; o = np.cumsum([0] + [len(d['P']) for d in L]); c = lambda k: np.concatenate([d[k] for d in L]); P, N, W, C = c('P'), c('N'), c('W'), c('C'); T = np.concatenate([d['T'] + o[i] for i, d in enumerate(L)]); j = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255); q[:, 0] += 255 - q.sum(1)
        at = dict(POSITION=acc(P, 'VEC3', 5126, min=P.min(0).tolist(), max=P.max(0).tolist()), NORMAL=acc(N, 'VEC3', 5126), COLOR_0=acc(np.round(np.clip(C, 0, 1) * 255).astype('u1'), 'VEC4', 5121, normalized=True), JOINTS_0=acc(j.astype('u1'), 'VEC4', 5121), WEIGHTS_0=acc(q.astype('u1'), 'VEC4', 5121, normalized=True)); J['meshes'].append(dict(primitives=[dict(attributes=at, indices=acc(T.reshape(-1).astype('u4'), 'SCALAR', 5125))])); J['nodes'].append(dict(name=part, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1); print(part, len(P), len(T))
    J['buffers'] = [dict(byteLength=len(B))]; js = json.dumps(J).encode(); js += b' ' * (-len(js) % 4); B.extend(b'\0' * (-len(B) % 4)); open(OUT, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(B)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))
if __name__ == '__main__': main()
