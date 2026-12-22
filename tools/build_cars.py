"""Builds the three hero cars. usage: build_cars.py OUT_DIR [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from carparts import *; from glbio import Glb
OUT = sys.argv[1] if len(sys.argv) > 1 else ''; which = sys.argv[2:] or ['serano']; Q = float(os.environ.get('Q', 1))

def arch_cut(car, body, x, r, z, wide):
    c = np.array([x, 0, z]); d = np.hypot(body.P[:, 0] - x, body.P[:, 2] - z) - r; body = body.refine((np.abs(d) < .03) & (body.P[:, 1] > .5)); d = np.hypot(body.P[:, 0] - x, body.P[:, 2] - z) - r; d = np.where(body.P[:, 1] > .5, d, .1); _, body, E = body.split(d)
    if E is not None: car.add('paint', walls(E, .012, None, facing=-1), True); car.add('black', walls(E, .30, (0, -1, 0), facing=-1), True)
    # wheel well liner
    a = np.linspace(-.35, math.pi + .35, 26); G = np.stack([np.stack([x + np.cos(a) * r * 1.0, np.full(26, y), z + np.sin(a) * r * 1.0], -1) for y in (wide, wide - .34)]); m = grid(G); m = m if np.mean((m.N * (m.P - c)).sum(1)) < 0 else m.flip(); car.add('black', m, True); P = np.vstack([G[1], [[x, wide - .34, z]]]); t = M(P, np.zeros_like(P), [[i, i + 1, 26] for i in range(25)]).flatn(); car.add('black', t + t.flip(), True); return body
def headliner(car, B, feats, x1, x0, z, mat='headliner'):
    m = B.mesh.offset(-.018); d = np.minimum.reduce([x1 - m.P[:, 0], m.P[:, 0] - x0, m.P[:, 2] - z]); _, m, _ = m.split(d)
    for f in feats: _, m, _ = m.split(f.dist(m) - .012)
    car.add(mat, m.flip(), True)
def glasswork(car, body, feats, band=.02, inset=.004):
    for ft in feats:
        g, body, E = body.cutout(ft); car.add('black', walls(E, .012), True)
        if len(g.T): d = ft.dist(g); gl, se, _ = g.split(d + band); car.add('glass', gl.offset(-inset), True); car.add('seal', se.offset(-inset * .6), True)
    return body
def recess(car, body, ft, depth, mat, wall='black', dirn=None):
    g, body, E = body.cutout(ft, 2); car.add(wall, walls(E, depth, dirn), True)
    if len(g.T): car.add(mat, M(g.P + (np.asarray(dirn) * depth if dirn is not None else -g.N * depth), g.N, g.T, g.U), True)
    return body
def projector(car, o, n, r, mat='headlight'):
    R = frame(n, [0, 0, 1]); L = lambda p, k=28: (lambda m: m if m.N[-1][2] > 0 else m.flip())(lathe(p, k, 'z')); car.add('chrome', L([(r * 1.25, .0), (r * 1.2, .008), (r, .004), (r * .96, -.02), (r * .9, -.03)]).xf(R, o), True); car.add(mat, L([(r * .92, -.028), (r * .8, -.006), (r * .5, .008), (0, .014)]).xf(R, o), True)

def serano():
    car = Car(); FX, RX = 1.225, -1.225
    spec = dict(front=2.235, rear=-2.25, kf=.15, kr=.09, end_c=(.30, .50), nseg=[5, 9, 9, 10, 9, 9], dense=[(FX, .5, 1.2), (RX, .5, 1.0), (2.1, .25, 2.2), (-2.1, .25, 2.2), (.75, .35, .9)],
        keys=[({-2.2: .72, -1.8: .80, -1.225: .85, -.7: .815, .6: .81, 1.225: .83, 1.8: .78, 2.2: .72}, {-2.25: .22, -1.9: .17, -1.2: .145, 1.2: .135, 1.9: .135, 2.25: .15}),
              ({-2.2: .82, -1.8: .885, -1.225: .925, -.75: .865, 0: .85, .6: .855, 1.225: .895, 1.7: .865, 2.2: .82}, {-2.25: .36, -1.2: .30, 1.2: .28, 2.25: .28}),
              ({-2.2: .835, -1.8: .90, -1.225: .945, -.75: .888, 0: .868, .6: .872, 1.225: .912, 1.7: .872, 2.2: .815}, {-2.25: .60, -1.8: .60, -1.225: .575, -.5: .54, .6: .52, 1.225: .54, 2.25: .46}),
              ({-2.2: .73, -1.8: .79, -1.225: .85, -.75: .83, -.2: .815, .5: .805, .85: .80, 1.225: .775, 1.7: .715, 2.2: .655}, {-2.25: .775, -1.9: .825, -1.225: .878, -.75: .890, -.2: .902, .5: .888, .85: .866, 1.225: .832, 1.55: .800, 1.8: .765, 2.0: .722, 2.25: .645}),
              ({-2.2: .55, -1.8: .60, -1.4: .665, -1.0: .72, -.6: .725, -.1: .725, .3: .725, .6: .715, .85: .64, 1.225: .57, 1.7: .54, 2.2: .5}, {-2.25: .825, -1.9: .878, -1.5: .935, -1.1: 1.00, -.75: 1.055, -.3: 1.085, .1: 1.06, .4: .995, .65: .915, .85: .862, 1.225: .782, 1.6: .722, 1.9: .672, 2.25: .612}),
              ({-2.2: .32, -1.8: .36, -1.3: .45, -.8: .52, -.3: .555, .1: .57, .45: .56, .8: .44, 1.225: .34, 2.2: .3}, {-2.25: .835, -1.9: .902, -1.6: .967, -1.2: 1.08, -.8: 1.182, -.4: 1.238, -.1: 1.245, .15: 1.205, .45: 1.08, .7: .955, .88: .878, 1.225: .795, 1.6: .727, 1.9: .675, 2.25: .615}),
              ({-3: 0, 3: 0}, {-2.25: .84, -1.9: .914, -1.6: .988, -1.2: 1.108, -.8: 1.215, -.4: 1.277, -.15: 1.288, .1: 1.262, .4: 1.145, .7: .995, .93: .878, 1.225: .805, 1.6: .737, 1.9: .683, 2.25: .622})],
        xf=lambda y, z: 2.235 - .50 * np.abs(y / .9) ** 2.7 - .95 * np.clip(z - .42, 0, 1) ** 1.6 - .30 * np.clip(.34 - z, 0, 1) ** 1.3, xr=lambda y, z: -2.25 + .30 * np.abs(y / .92) ** 3.0 + .55 * np.clip(z - .60, 0, 1) ** 1.4 + .75 * np.clip(.40 - z, 0, 1) ** 1.5)
    B = Body(spec, 200, Q); body = B.mesh; car.hull = B
    SIDE = dict(o=(0, 0, 0), n=(0, 1, .12), up=(0, 0, 1)); side = lambda P, **k: Feature((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-x, z) for x, z in P], **k)     # drawn as (x, z)
    body = arch_cut(car, body, FX, .358, .328, .90); body = arch_cut(car, body, RX, .368, .334, .92)
    # glass: side window, windscreen, rear window
    sw = side([(.62, .925), (.30, 1.075), (.05, 1.155), (-.25, 1.188), (-.62, 1.165), (-.98, 1.065), (-1.17, .975), (-1.12, .945), (-.7, .93), (0, .925)], face=.12)
    ws = Feature((.55, 0, 1.08), (.62, 0, .8), (-.8, 0, .62), [(0, -.262), (.36, -.245), (.60, -.185), (.655, -.13), (.60, .09), (.535, .235), (.30, .262), (0, .27), (-.30, .262), (-.535, .235), (-.60, .09), (-.655, -.13), (-.60, -.185), (-.36, -.245)], face=.25)
    rw = Feature((-1.05, 0, 1.13), (-.42, 0, .9), (.9, 0, .42), [(0, -.34), (.27, -.325), (.40, -.25), (.445, -.05), (.455, .16), (.40, .245), (0, .265), (-.40, .245), (-.455, .16), (-.445, -.05), (-.40, -.25), (-.27, -.325)], face=.25)
    body = glasswork(car, body, [sw, ws, rw])
    # lamps
    h0 = B.ray((2.75, .67, 1.13), (-.86, 0, -.5)); hln = nz(h0[1] + np.array([.25, .0, .05])); hl = Feature(h0[0], hln, (-.7, 0, .6), [(.104 * math.cos(a), .128 * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]], near=.3, face=.05); body = lens(car, body, hl, .003, 'paint'); hp, hn = h0[0] + np.array([-.045, .0, -.012]), nz([.95, .10, .22])
    cup = -nz(hn * .8 + hln * .4); g, _, E = B.mesh.cutout(hl, 2); bw = walls(E, .10, cup, facing=-1); car.add('lampbowl', bw + bw.flip(), True); car.add('lampbowl', M(g.P + cup * .10, np.tile(-cup, (len(g.P), 1)), g.T, g.U), True); projector(car, hp + hn * .0, hn, .052)
    for a in range(4): t = a * math.pi / 2 + math.pi / 4; R = frame(hn, [0, 0, 1]); c = hp + R @ np.array([math.cos(t) * .078, math.sin(t) * .078, .004]); car.add('drl', box((0, 0, 0), (.030, .018, .012), .004).xf(R, c), True)
    tail = Feature((-2.2, 0, .775), (-1, 0, .28), (0, 0, 1), [(-.80, -.022), (-.66, -.024), (-.50, -.010), (0, -.008), (.50, -.010), (.66, -.024), (.80, -.022), (.81, .004), (.80, .024), (.66, .022), (.50, .009), (0, .008), (-.50, .009), (-.66, .022), (-.80, .024), (-.81, .004)], near=.5, face=.02)
    band = Feature((-2.2, 0, .775), (-1, 0, .28), (0, 0, 1), [(-.835, -.046), (-.60, -.062), (0, -.058), (.60, -.062), (.835, -.046), (.85, .004), (.835, .042), (.60, .044), (0, .038), (-.60, .044), (-.835, .042), (-.85, .004)], near=.5, face=.02)
    bp, body, E = body.cutout(band, 2); car.add('black', walls(E, .02), True); g, bp, E = bp.cutout(tail, 2); car.add('black', walls(E, .03), True); car.add('seal', bp.offset(-.010), True); car.add('tail', g.offset(-.006), True)
    df = Feature((-2.2, 0, .235), (-1, 0, -.12), (0, 0, 1), [(-.60, -.085), (.60, -.085), (.66, -.03), (.62, .105), (.36, .125), (.30, .165), (-.30, .165), (-.36, .125), (-.62, .105), (-.66, -.03)], near=.5, face=.03); body = recess(car, body, df, .05, 'blacktrim', 'black', (1, 0, 0))
    [car.add('blacktrim', box((-2.12, y, .235), (.15, .012, .15), .004), y > 0) for y in (0, .10, .20)]
    # intakes and grilles
    ci = Feature((2.2, 0, .27), (1, 0, 0), (0, 0, 1), [(-.36, -.06), (.36, -.06), (.385, -.052), (.43, .035), (.425, .052), (.40, .058), (-.40, .058), (-.425, .052), (-.43, .035), (-.385, -.052)], face=.1, near=.5); body = recess(car, body, ci, .09, 'mesh', 'black', (-1, 0, 0))
    si = Feature((2.1, .63, .30), (.93, .36, 0), (0, 0, 1), [(-.115, -.07), (.10, -.07), (.125, -.06), (.150, .05), (.14, .078), (.115, .085), (-.12, .055), (-.145, .042), (-.15, .02), (-.135, -.058)], face=.1, near=.4); body = recess(car, body, si, .08, 'mesh', 'black', nz((-1, -.2, 0)))
    ro = Feature((-2.15, .66, .43), (-.92, .38, 0), (0, 0, 1), [(-.022, -.10), (-.012, -.107), (.012, -.107), (.022, -.10), (.034, .09), (.028, .104), (-.004, .108), (-.016, .10)], face=.1, near=.4); body = recess(car, body, ro, .05, 'mesh', 'black', (1, 0, 0))
    eg = Feature((-1.72, 0, .95), (-.42, 0, .9), (.9, 0, .42), [(-.40, -.10), (.40, -.10), (.43, .0), (.40, .10), (-.40, .10), (-.43, 0)], face=.3, near=.3); body = recess(car, body, eg, .035, 'black')
    for i in range(7): v = -.082 + i * .027; o = eg.o + eg.v * v; h = B.ray(o + np.array([0, 0, .5]), (0, 0, -1)); y = np.linspace(-.405, .405, 25); P = [B.ray((o[0], abs(yy), 2), (0, 0, -1)) for yy in y]; car.add('blacktrim', tube([(p[0][0], yy, p[0][2] - .004) for p, yy in zip(P, y)], .0065, 6))
    # panel gaps
    door = side([(.615, .895), (.64, .72), (.635, .40), (.60, .265), (.45, .232), (-.42, .232), (-.56, .26), (-.64, .40), (-.735, .56), (-.76, .70), (-.735, .93), (-.735, 1.13), (-.3, 1.195), (.2, 1.13), (.5, .985)], face=.1); hood = Feature((1.4, 0, .8), (.2, 0, 1), (1, 0, -.2), [(-.60, -.42), (-.565, -.45), (0, -.485), (.565, -.45), (.60, -.42), (.55, 0), (.47, .38), (.40, .47), (0, .52), (-.40, .47), (-.47, .38), (-.55, 0)], face=.35)
    lid = Feature((-1.75, 0, .92), (-.3, 0, 1), (1, 0, .3), [(-.60, -.33), (0, -.375), (.60, -.33), (.625, -.27), (.555, .20), (.50, .245), (0, .27), (-.50, .245), (-.555, .20), (-.625, -.27)], face=.3); front_b = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-1.59, .13), (-1.60, .45), (-1.63, .60), (-1.70, .735)], near=.22); rear_b = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(1.60, .13), (1.63, .45), (1.70, .66), (1.80, .735)], near=.22); fuel = Feature((.98, .7, .87), (.1, .55, .83), (-1, 0, 0), [(.062 * math.cos(a), .062 * math.sin(a)) for a in np.linspace(0, TAU, 12)[:-1]], near=.2)
    body, W = shut(body, [door, hood, lid, front_b, rear_b, fuel, groove((-2.2, 0, .5), (-1, 0, 0), (0, 0, 1), [(-.80, .20), (-.60, .165), (-.34, .19), (.34, .19), (.60, .165), (.80, .20)], near=.5)]); car.add('gap', W, True); car.add('paint', body, True)
    inner(car, B, [(FX, .33, .358), (RX, .334, .368)], (.95, -1.75), .86, [ci.dist, si.dist, lambda m: np.linalg.norm(m.P - hp, axis=1) - .19])
    headliner(car, B, [sw, ws, rw], .96, -1.45, .86)
    lip(car, spec['xr'], .868, .028, .60, -1, .014, .22, 'seal')
    # sills, splitter, diffuser
    car.add('blacktrim', box((0, .845, .155), (1.62, .07, .07), .025), True); lip(car, spec['xf'], .16, .022, .80, 1); car.add('blacktrim', box((-2.04, 0, .25), (.30, 1.10, .12), .03)); [car.add('blacktrim', box((-2.08, y, .185), (.18, .012, .07), .004), y > 0) for y in (0, .14, .28)]; car.add('gap', box((0, 0, .15), (4.0, 1.5, .03)))
    # exhaust finishers: one bright rounded frame each side with two bores in shadow behind it
    fr = [(.135, -.022), (.118, -.040), (-.112, -.040), (-.132, -.024), (-.140, .018), (-.124, .038), (.128, .038), (.142, .020)]; F0 = np.array([[-2.215, .475 + a, .285 + b] for a, b in fr]); car.add('chrome', tube(np.vstack([F0, F0[:1]]), .0085, 8), True); car.add('gap', M(F0 + [.03, 0, 0], np.tile([-1., 0, 0], (len(F0), 1)), np.array([[0, i, i + 1] for i in range(1, len(F0) - 1)] + [[0, i + 1, i] for i in range(1, len(F0) - 1)])), True)
    for z in (.205, .240, .275, .310): car.add('blacktrim', box((-2.175, 0, z), (.05, .60, .011), .004))
    car.add('chrome', box((-2.205, 0, .345), (.012, .56, .006), .002))
    for y in (.413, .535): pr = [(.028, -.10), (.028, 0), (.031, .008), (.033, .006), (.033, -.02), (.033, -.12)]; m = lathe(pr, 24, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (-2.200, y, .285)); car.add('steel', m + m.flip(), True); car.add('gap', lathe([(.028, .05), (0, .05)], 18, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (-2.200, y, .285)), True)
    mirror_set(car, B, (.50, .79, .93), 1.); handle(car, B, -.50, .735); plate_set(car, B, 2.235, -2.245, .33, .535); wipers(car, B, .80)
    badge(car, B, (2.6, 0, .60), (-1, 0, 0), .032); text_rear(car, B, .672, .62, .046)
    cabin(car, dict(dash=.46, w=.66, top=.855, ys=.355, wheel=(.30, .355, .775), seat=-.28, floor=.24, mir=.24)); car.add('leather', box((-.95, 0, .66), (.5, 1.2, .3), .08), node='cabin')
    car.add('blacktrim', wing(1.50, .26, (-1.98, 0, 1.12)), node='wing'); car.add('blacktrim', box((-1.93, .46, 1.02), (.13, .014, .22), .004), True, node='wing')
    W = dict(kind='Y', n=7, dish=.035); wheel(car, 'wheelFL', (FX, .775, .330), .330, .252, .245, 1, W, .178, 1); wheel(car, 'wheelFR', (FX, -.775, .330), .330, .252, .245, -1, W, .178, 1); wheel(car, 'wheelRL', (RX, .765, .337), .337, .258, .305, 1, W, .178, -1); wheel(car, 'wheelRR', (RX, -.765, .337), .337, .258, .305, -1, W, .178, -1)
    return car, pivots(FX, RX, .775, .765, .330, .337, (.30, .355, .775))

def lip(car, xf, z, out, w, sg, th=.018, run=.30, mat='blacktrim'):
    """Splitter that follows the bumper in plan."""
    y = np.linspace(-w, w, 41); x = xf(y, np.full(41, z)) + sg * out; e = np.stack([x, y, np.full(41, z)], 1); i = e - [sg * run, 0, 0]; d = np.array([0, 0, th]); m = grid(np.stack([i, e, e - d, i - d], 0)[[0, 1, 1, 2, 2, 3]]).flatn(); car.add(mat, m if (m.N[:len(m.N) // 5, 2].mean() > 0) else m.flip())
def mirror_set(car, B, at, s):
    x, y, z = at; h = B.ray((x, 2, z - .03), (0, -1, 0)); y0 = h[0][1] if h else y; c = np.array([x - .01, y0 + .155 * s, z + .055]); a = np.linspace(0, TAU, 25); t = np.linspace(0, 1, 12); G = []
    for q in t: r = math.sqrt(max(0, 1 - (1 - q) ** 2.2)) if q < 1 else 1; G.append(np.stack([np.full(25, c[0] + .095 - q * .135), c[1] + np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75 * .108 * r * s, c[2] + np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .8 * .068 * r * s + .004 * q], -1))
    m = grid(np.array(G)); m = m if np.mean((m.N * (m.P - c)).sum(1)) > 0 else m.flip(); car.add('paint', m, True); L = G[-1]; P = np.vstack([L * [1, 1, 1] + [.012, 0, 0], [[c[0] - .028, c[1], c[2]]]]); T = np.array([[i, i + 1, 25] for i in range(24)]); g = M(P, np.tile([-1., 0, 0], (26, 1)), T); f = np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]]); g = g if f[0] < 0 else M(g.P, g.N, T[:, ::-1]); car.add('mirror', g, True); R = grid(np.stack([L, L + [.012, 0, 0], (L - c) * [1, .9, .88] + c + [.012, 0, 0]])); car.add('blacktrim', R + R.flip(), True); car.add('blacktrim', tube(spline([(x + .02, y0 - .03, z - .02), (x + .015, y0 + .05, z + .008), (x + .01, y0 + .10 * s, z + .03)], 5), np.linspace(.024, .017, 11), 10), True)
def handle(car, B, x, z):
    P = [B.ray((x + d, 2, z + .004 * math.sin(i)), (0, -1, 0)) for i, d in enumerate(np.linspace(-.105, .105, 9))]; k = np.sin(np.linspace(0, math.pi, 9)) ** .5; car.add('paint', tube([p[0] + p[1] * (.004 + .020 * kk) for p, kk in zip(P, k)], .0098, 8), True)
def plate_set(car, B, xf, xr, zf, zr):
    for sx, z in ((1, zf), (-1, zr)):
        h = B.ray((sx * 3, 0, z), (-sx, 0, 0)); 
        if not h: continue
        n = nz([sx, 0, max(-.25, min(.35, h[1][2]))]); R = frame(n, [0, 0, 1]); c = h[0] + n * .012; car.add('blacktrim', box((0, 0, -.004), (.54, .125, .012), .004).xf(R, c)); w, hh = .26, .055; car.add('plate', M([[-w, -hh, .004], [w, -hh, .004], [w, hh, .004], [-w, hh, .004]], np.tile([0, 0, 1.], (4, 1)), [[0, 1, 2], [0, 2, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]]).xf(R, c))
def wipers(car, B, x):
    for y0, y1, dx in ((.50, -.06, 0), (-.04, -.58, .0)):
        P = []
        for t in np.linspace(0, 1, 10): y = y0 + (y1 - y0) * t; h = B.ray((x + .03 - .10 * t * (1.3 - t) + dx, abs(y), 2), (0, 0, -1)); P.append(np.array([h[0][0], y, h[0][2]]) + h[1] * [1, np.sign(y), 1] * .012)
        car.add('black', tube(P, .0055, 6)); car.add('black', tube([np.array(p) + [.0, 0, -.006] for p in P[4:]], .008, 6))
def badge(car, B, o, d, r):
    h = B.ray(o, d); R = frame(h[1], [0, 0, 1]); P = [(r * .86 * math.cos(a), r * 1.12 * math.sin(a) - (.22 * r if math.sin(a) < -.5 else 0)) for a in np.linspace(0, TAU, 21)[:-1]]; car.add('chrome', plate(P, .003, (R, h[0]))); car.add('badge', plate([(a * .84, b * .84) for a, b in P], .0042, (R, h[0])))
def text_rear(car, B, z, w=.30, hgt=.034):
    pts = [B.ray((-3, abs(y), z + v), (1, 0, 0)) for v in (-hgt / 2, hgt / 2) for y in np.linspace(w / 2, -w / 2, 9)]; ys = list(np.linspace(w / 2, -w / 2, 9)) * 2; P = np.array([np.array([p[0][0], y, p[0][2]]) + p[1] * [1, np.sign(y) or 1, 1] * .003 for p, y in zip(pts, ys)]).reshape(2, 9, 3).transpose(1, 0, 2); m = grid(P); car.add('script', m if m.N[0][0] < 0 else M(m.P, -m.N, m.T[:, ::-1], m.U))
SY = lambda P: P + [(-x, y) for x, y in P[::-1] if x > 1e-6]
def vento():
    car = Car(); FX, RX = 1.36, -1.29; TF, TR = 2.29, -2.27
    spec = dict(front=TF, rear=TR, kf=.06, kr=.03, end_c=(.36, .40), nseg=[5, 9, 9, 4, 9, 9, 9], dense=[(FX, .5, 1.2), (RX, .5, 1.0), (2.1, .25, 2.2), (-2.1, .25, 2.2), (.9, .35, .9)],
        keys=[({-2.25: .78, -1.3: .90, -.6: .86, .6: .86, 1.36: .86, 2.0: .80, 2.25: .74}, {-2.25: .30, -1.9: .19, -1.3: .12, 1.4: .11, 2.25: .12}),
              ({-2.2: .88, -1.3: .965, -.7: .895, 0: .88, .7: .895, 1.36: .93, 1.9: .88, 2.25: .80}, {-2.25: .42, -1.6: .30, -.6: .25, 1.4: .25, 2.25: .23}),
              ({-2.2: .895, -1.7: .96, -1.3: .985, -.7: .915, 0: .885, .7: .90, 1.36: .95, 1.8: .90, 2.25: .78}, {-2.25: .64, -1.3: .60, -.5: .56, .6: .50, 1.36: .52, 2.25: .37}),
              ({-2.2: .82, -1.3: .895, -.7: .86, 0: .84, .7: .835, 1.1: .83, 1.36: .82, 1.8: .77, 2.25: .69}, {-2.25: .82, -1.8: .885, -1.3: .905, -.7: .875, 0: .84, .5: .815, .9: .80, 1.36: .785, 1.7: .705, 2.0: .60, 2.25: .49}),
              ({-2.2: .762, -1.3: .838, -.7: .835, 0: .818, .7: .795, 1.1: .775, 1.36: .755, 1.8: .705, 2.25: .625}, {-2.25: .838, -1.8: .905, -1.3: .928, -.7: .898, 0: .858, .5: .832, .9: .815, 1.36: .797, 1.7: .715, 2.0: .608, 2.25: .497}),
              ({-2.2: .55, -1.8: .62, -1.3: .71, -.8: .735, -.3: .735, .2: .73, .6: .715, 1.0: .65, 1.36: .56, 2.2: .5}, {-2.25: .855, -1.8: .905, -1.3: .935, -.8: .965, -.3: .985, .1: .965, .5: .895, .8: .825, 1.0: .785, 1.36: .735, 1.7: .66, 2.0: .572, 2.25: .485}),
              ({-2.2: .3, -1.3: .42, -.8: .47, -.3: .50, .1: .51, .5: .50, .9: .42, 1.36: .34, 2.2: .3}, {-2.25: .875, -1.8: .925, -1.3: .985, -.8: 1.06, -.4: 1.112, -.1: 1.122, .2: 1.08, .5: .99, .8: .87, 1.05: .785, 1.36: .722, 1.7: .65, 2.0: .568, 2.25: .487}),
              ({-3: 0, 3: 0}, {-2.25: .88, -1.8: .935, -1.3: 1.005, -.8: 1.09, -.4: 1.148, -.1: 1.158, .2: 1.118, .5: 1.03, .8: .905, 1.08: .79, 1.36: .73, 1.7: .656, 2.0: .574, 2.25: .492})],
        xf=lambda y, z: TF - .44 * np.abs(y / .9) ** 2.2 - 1.3 * np.clip(z - .40, 0, 1) ** 1.5 - .5 * np.clip(.30 - z, 0, 1) ** 1.2, xr=lambda y, z: TR + .20 * np.abs(y / .95) ** 2.6 + .30 * np.clip(.80 - z, 0, 1) ** 1.1 + .4 * np.clip(.40 - z, 0, 1))
    B = Body(spec, 200, Q); body = B.mesh; car.hull = B; side = lambda P, **k: Feature((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-x, z) for x, z in P], **k)
    body = arch_cut(car, body, FX, .368, .338, .93); body = arch_cut(car, body, RX, .385, .350, .95)
    sw = side([(.86, .862), (.60, .955), (.25, 1.045), (-.12, 1.082), (-.42, 1.058), (-.66, .975), (-.70, .93), (-.62, .895), (0, .868), (.6, .845)], face=.12); ws = Feature((.62, 0, .965), (.36, 0, .93), (-.93, 0, .36), SY([(0, -.43), (.36, -.41), (.63, -.34), (.685, -.27), (.655, -.05), (.555, .28), (.50, .385), (.28, .42)]), face=.25)
    body = glasswork(car, body, [sw, ws])
    # engine cover: smoked glass between slats
    eg = Feature((-1.02, 0, 1.04), (-.16, 0, 1), (1, 0, .16), SY([(0, -.52), (.30, -.50), (.40, -.42), (.46, .15), (.44, .36), (.20, .42)]), face=.3, near=.3); body = recess(car, body, eg, .05, 'black'); louvres(car, B, eg.o, eg.v, np.linspace(-.42, .32, 7), .40, r=.011, dz=.004)
    # slim headlights and vertical nose intakes
    h0 = B.ray((3.0, .63, 1.02), (-.86, 0, -.40)); hn = nz(h0[1] + np.array([.2, 0, .1])); hl = Feature(h0[0], hn, (-.75, 0, .6), [(-.16, -.070), (-.02, -.030), (.13, -.045), (.165, .02), (.15, .115), (.10, .10), (.04, .035), (-.08, .0), (-.17, -.03)], near=.35, face=.05); body = bucket(car, B, body, hl, .07, nz(-hn * .9), lip='black')
    for u, v in ((-.055, -.022), (.02, -.006), (.09, .012)): q = B.ray(hl.o + hl.u * u * 1. + hl.v * v + hn * .4, -hn); car.add('headlight', box((0, 0, 0), (.042, .026, .02), .006).xf(frame(nz([1, .1, .2]), [0, 0, 1]), q[0] - hn * .035), True)
    q = [B.ray(hl.o + hl.u * u + hl.v * v + hn * .4, -hn)[0] - hn * .012 for u, v in ((-.14, -.045), (-.04, -.012), (.06, .012), (.115, .055), (.128, .095))]; car.add('drl', tube(spline(q, 4), .0052, 6), True)
    si = Feature((2.15, .60, .285), (.92, .38, 0), (0, 0, 1), [(-.21, -.10), (.10, -.10), (.155, -.05), (.165, .13), (.13, .145), (.06, .075), (-.20, .035), (-.235, .0)], face=.1, near=.45); body = recess(car, body, si, .13, 'mesh', 'black', nz((-1, -.12, 0)))
    for u in (-.06, .055): c = si.o + si.u * u; h = B.ray(c + si.n * .6, -si.n); car.add('blacktrim', box((0, 0, 0), (.055, .012, .17), .004).xf(None, h[0] + [-.045, 0, -.012]), True)
    # flank intake behind the door
    fi = side([(-.74, .80), (-.60, .70), (-.66, .50), (-.80, .40), (-.90, .44), (-.90, .62), (-.86, .79)], face=.1); body = recess(car, body, fi, .11, 'mesh', 'black', nz((-.55, -1, 0)))
    # rear fascia
    rf = Feature((-2.2, 0, .67), (-1, 0, 0), (0, 0, 1), SY([(0, -.11), (.52, -.11), (.74, -.06), (.80, .02), (.79, .10), (.70, .115), (0, .10)]), face=.05, near=.5); body = recess(car, body, rf, .05, 'mesh', 'black', (1, 0, 0))
    for k in (-1, 1):
        for a, b, c in (((.30, .70), (.56, .70), (.74, .745)), ((.44, .70), (.60, .655), (.74, .64))): P = [B.ray((-3, y, z), (1, 0, 0))[0] * [1, k, 1] + [.006, 0, 0] for y, z in (a, b, c)]; car.add('tail', tube(np.array([P[0] + (P[1] - P[0]) * t for t in np.linspace(0, 1, 6)] + [P[1] + (P[2] - P[1]) * t for t in np.linspace(.2, 1, 5)]), .0115, 6))
    rl = Feature((-2.1, .70, .43), (-1, .1, 0), (0, 0, 1), [(-.12, -.06), (.10, -.03), (.13, .06), (.10, .085), (-.10, .055)], face=.05, near=.5); body = recess(car, body, rl, .08, 'mesh', 'black', (1, 0, 0))
    door = side([(.86, .835), (.90, .70), (.86, .42), (.76, .27), (.60, .215), (-.30, .215), (-.46, .27), (-.58, .44), (-.60, .60), (-.70, .82), (-.70, .97), (-.42, 1.085), (-.1, 1.11), (.3, 1.06), (.62, .965)], face=.1); hood = Feature((1.62, 0, .7), (.25, 0, 1), (1, 0, -.25), SY([(0, -.50), (.52, -.45), (.56, -.38), (.44, .25), (.36, .36), (0, .42)]), face=.3); deck = Feature((-1.4, 0, .97), (-.2, 0, 1), (1, 0, .2), SY([(0, -.60), (.62, -.55), (.66, -.45), (.60, .30), (.52, .62), (.30, .80), (0, .83)]), face=.3)
    fb = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-1.70, .12), (-1.735, .40), (-1.78, .56), (-1.84, .66)], near=.25); rb = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(1.66, .14), (1.70, .45), (1.76, .66), (1.84, .78)], near=.25); crease = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-1.00, .47), (-.5, .40), (.1, .375), (.62, .40)], near=.3)
    body, W = shut(body, [door, hood, deck, fb, rb]); car.add('gap', W, True); car.add('paint', body, True)
    inner(car, B, [(FX, .338, .368), (RX, .35, .385)], (1.05, -.75), .82, [si.dist, fi.dist, rf.dist, lambda m: np.linalg.norm(m.P - h0[0], axis=1) - .22]); headliner(car, B, [sw, ws], 1.05, -.72, .83)
    car.add('blacktrim', box((0, .865, .135), (1.75, .07, .075), .022), True); lip(car, spec['xf'], .125, .03, .86, 1, .016, .34); car.add('blacktrim', box((-1.96, 0, .25), (.36, 1.30, .13), .03)); [car.add('blacktrim', box((-2.02, y, .175), (.26, .012, .09), .004), y > 0) for y in (0, .17, .34, .51)]; car.add('gap', box((0, 0, .14), (4.05, 1.55, .03)))
    for y in (.09, .21): pipe(car, -2.21, y, .46, .056)
    mirror_set(car, B, (.72, .79, .90), .95); handle(car, B, -.42, .69); plate_set(car, B, TF, TR, .20, .555); wipers(car, B, 1.02); badge(car, B, (2.7, 0, .52), (-1, 0, -.1), .030); text_rear(car, B, .815, .34)
    cabin(car, dict(dash=.78, w=.66, top=.80, ys=.36, wheel=(.62, .36, .735), seat=.02, floor=.17, mir=.235)); car.add('leather', box((-.66, 0, .60), (.10, 1.35, .68), .04), node='cabin')
    D = dict(kind='twin', n=5, dish=.045); [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, (.80 if k[0] == 'F' else .785) * (1 if k[1] == 'L' else -1), .338 if k[0] == 'F' else .352), *((.338, .262, .255) if k[0] == 'F' else (.352, .272, .335)), 1 if k[1] == 'L' else -1, D, .19, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]
    car.add('blacktrim', wing(1.62, .30, (-2.08, 0, 1.13)), node='wing'); [car.add('blacktrim', box((-2.03, .52, 1.015), (.15, .014, .24), .004), True, node='wing')]; return car, pivots(FX, RX, .80, .785, .338, .352, (.62, .36, .735))

def wing(w, c, at, k=9):
    """Aerofoil across the car with end plates."""
    t = np.linspace(0, 1, k); up = [(-x * c, .030 * c / .3 * math.sqrt(x) * (1 - x) * 2.2 + x * .055) for x in t]; lo = [(-x * c, -.028 * c / .3 * math.sqrt(x) * (1 - x) * 1.2 + x * .050) for x in t[::-1]]; P = np.array(up + lo) + [c / 2, 0]; y = np.linspace(-w / 2, w / 2, 21); G = np.stack([np.stack([P[:, 0] - .10 * (abs(b) / w * 2) ** 2 * 0, np.full(len(P), b), P[:, 1] - .03 * (abs(b) / w * 2) ** 3], 1) for b in y]); m = grid(G); m = m if m.N[k // 2][2] > 0 else m.flip(); e = box((0, 0, .0), (c * 1.02, .012, .13), .004); return (m + e.xf(None, (0, w / 2, 0)) + e.xf(None, (0, -w / 2, 0))).xf(None, at)

def classica():
    car = Car(); FX, RX = 1.24, -1.16; TF, TR = 2.17, -2.13
    spec = dict(front=TF, rear=TR, kf=.13, kr=.10, end_c=(.42, .58), nseg=[5, 9, 9, 10, 9, 9], dense=[(FX, .5, 1.2), (RX, .5, 1.0), (2.0, .25, 2.2), (-2.0, .25, 2.2), (.45, .35, .9)],
        keys=[({-2.1: .62, -1.16: .72, 0: .70, 1.24: .72, 2.1: .60}, {-2.15: .30, -1.7: .22, -1.1: .19, 1.2: .185, 1.7: .20, 2.15: .30}),
              ({-2.1: .72, -1.6: .80, -1.16: .845, -.6: .80, 0: .785, .6: .795, 1.24: .83, 1.7: .79, 2.1: .72}, {-2.15: .42, -1.1: .34, 1.2: .33, 2.15: .40}),
              ({-2.1: .755, -1.6: .83, -1.16: .872, -.6: .838, 0: .825, .6: .83, 1.24: .856, 1.7: .81, 2.1: .73}, {-2.15: .64, -1.16: .60, -.4: .585, .6: .59, 1.24: .60, 2.15: .56}),
              ({-2.1: .66, -1.6: .73, -1.16: .775, -.6: .775, 0: .765, .4: .755, .7: .745, 1.24: .735, 1.7: .69, 2.1: .61}, {-2.15: .79, -1.8: .84, -1.4: .875, -1.16: .885, -.7: .87, 0: .855, .5: .85, .9: .85, 1.24: .848, 1.6: .815, 1.9: .755, 2.15: .69}),
              ({-2.1: .48, -1.6: .56, -1.16: .64, -.7: .675, -.2: .68, .15: .675, .45: .655, .75: .56, 1.24: .50, 2.1: .44}, {-2.15: .815, -1.8: .875, -1.4: .925, -1.1: .97, -.7: 1.02, -.3: 1.035, .0: 1.00, .25: .93, .45: .875, .7: .852, 1.24: .815, 1.6: .765, 1.9: .70, 2.15: .64}),
              ({-2.1: .28, -1.5: .38, -1.1: .46, -.7: .515, -.3: .53, 0: .53, .3: .50, .6: .40, 1.24: .30, 2.1: .26}, {-2.15: .825, -1.8: .905, -1.5: .98, -1.1: 1.10, -.75: 1.19, -.45: 1.212, -.2: 1.19, .05: 1.08, .3: .945, .5: .88, .8: .852, 1.24: .81, 1.6: .755, 1.9: .69, 2.15: .63}),
              ({-3: 0, 3: 0}, {-2.15: .83, -1.8: .92, -1.5: 1.005, -1.1: 1.135, -.75: 1.232, -.45: 1.256, -.2: 1.238, .05: 1.14, .3: .985, .53: .885, .8: .868, 1.24: .826, 1.6: .77, 1.9: .70, 2.15: .635})],
        xf=lambda y, z: TF - .46 * np.abs(y / .85) ** 2.5 - 1.5 * np.clip(z - .54, 0, 1) ** 1.6 - 1.4 * np.clip(.50 - z, 0, 1) ** 1.6, xr=lambda y, z: TR + .26 * np.abs(y / .87) ** 2.8 + .35 * np.clip(z - .70, 0, 1) + .9 * np.clip(.52 - z, 0, 1) ** 1.5)
    B = Body(spec, 200, Q); body = B.mesh; car.hull = B; side = lambda P, **k: Feature((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-x, z) for x, z in P], **k)
    body = arch_cut(car, body, FX, .345, .315, .84); body = arch_cut(car, body, RX, .345, .315, .855)
    sw = side([(.28, .895), (.05, 1.03), (-.15, 1.125), (-.40, 1.16), (-.70, 1.145), (-.80, 1.05), (-.84, .925), (-.80, .905), (-.4, .895), (0, .885)], face=.12); qw = side([(-.905, .93), (-.875, 1.05), (-.835, 1.10), (-1.05, 1.045), (-1.27, .955), (-1.22, .925), (-1.05, .92)], face=.12)
    ws = Feature((.17, 0, 1.075), (.62, 0, .82), (-.82, 0, .62), SY([(0, -.225), (.34, -.21), (.55, -.155), (.60, -.10), (.56, .08), (.49, .20), (.28, .228)]), face=.25); rw = Feature((-1.22, 0, 1.10), (-.34, 0, .94), (.94, 0, .34), SY([(0, -.33), (.25, -.31), (.37, -.24), (.41, -.02), (.42, .19), (.36, .265), (0, .285)]), face=.25)
    body = glasswork(car, body, [sw, qw, ws, rw])
    for ft in (sw, qw, ws, rw):               # bright window trim
        P = ft.L; n = len(P); pts = []; 
        for u, v in P[::2]:
            o = ft.o + ft.u * u + ft.v * v; h = B.ray(o + ft.n * .55, -ft.n) if o[1] + ft.n[1] * .55 >= 0 else None
            if h: pts.append(h[0] + h[1] * .001)
            elif pts and ft.n[1] == 0: h = B.ray((o + ft.n * .55) * [1, -1, 1], -ft.n * [1, -1, 1]); pts.append((h[0] + h[1] * .001) * [1, -1, 1]) if h else None
        if len(pts) > 5: pts.append(pts[0]); car.add('chrome', tube(pts, .0055, 5), ft.n[1] > .5)
    # round lamps behind faired covers
    h0 = B.ray((3.0, .575, 1.10), (-.90, 0, -.38)); hn = nz(h0[1] + np.array([.35, 0, .05])); hl = Feature(h0[0], hn, (-.7, 0, .6), ell(.098, .135), near=.3, face=.05); body = bucket(car, B, body, hl, .10, nz([-1, -.05, -.12]), 'lampbowl', 'chrome'); hp = h0[0] + [-.05, 0, -.022]; projector(car, hp, nz([1, .05, .08]), .062)
    q = [B.ray(hl.o + hl.u * a + hl.v * b + hn * .4, -hn) for a, b in ell(.101, .138, 25)]; q = [p[0] + p[1] * .002 for p in q]; car.add('chrome', tube(q + q[:1], .0055, 6), True)
    gr = Feature((2.12, 0, .505), (1, 0, 0), (0, 0, 1), SY([(0, -.075), (.36, -.07), (.43, -.045), (.455, .0), (.43, .045), (.36, .062), (0, .066)]), face=.05, near=.5); body = recess(car, body, gr, .07, 'mesh', 'chrome', (-1, 0, 0)); [car.add('chrome', tube([(p[0][0] - .02, y, p[0][2]) for y in np.linspace(-.42, .42, 21) for p in [B.ray((3, abs(y), .505 + z), (-1, 0, 0))]], .0035, 5)) for z in (-.036, 0, .036)]
    for k in (.50, .64): c = B.ray((-3, k, .70), (1, 0, 0)); R = frame(nz(c[1] + np.array([-1.2, 0, 0])), [0, 0, 1]); L = lambda pr: (lambda m: m if m.N[-1][2] > 0 else m.flip())(lathe(pr, 26, 'z')); car.add('chrome', L([(.060, -.02), (.060, .012), (.055, .018), (.050, .010)]).xf(R, c[0]), True); car.add('tail', L([(.050, .010), (.044, .020), (.022, .026), (0, .027)]).xf(R, c[0]), True)
    # slim chrome quarter bumpers
    for f, z, ys in ((1, .435, (.30, .79)), (-1, .50, (.0, .80))):
        P = []; 
        for y in np.linspace(*ys, 16): h = B.ray((f * 3, y, z), (-f, 0, 0)); P.append(h[0] + np.array([f * .030, 0, 0]) + h[1] * [0, .02, 0])
        P = np.array(P); T = nz(np.gradient(P, axis=0)); n = nz(np.cross(T, [0, 0, 1.])); n = np.where((n @ [f, .3, 0])[:, None] < 0, -n, n); pr = [(0, -.036), (.014, -.030), (.020, 0), (.014, .030), (0, .036), (-.008, 0)]; G = np.stack([P + n * a + [0, 0, b] for a, b in pr + pr[:1]], 1); m = grid(G); m = m if np.mean((m.N * np.repeat(n, len(pr) + 1, 0)).sum(1)) > 0 else m.flip(); car.add('chrome', m, True)
    door = side([(.335, .87), (.36, .70), (.35, .44), (.29, .33), (.15, .295), (-.62, .295), (-.75, .34), (-.82, .50), (-.86, .70), (-.875, .92), (-.835, 1.06), (-.72, 1.165), (-.4, 1.185), (-.1, 1.155), (.12, 1.02)], face=.1); hood = Feature((1.15, 0, .84), (.08, 0, 1), (1, 0, -.08), SY([(0, -.62), (.52, -.55), (.56, -.45), (.48, .40), (.40, .60), (0, .70)]), face=.35); lid = Feature((-1.86, 0, .92), (-.25, 0, 1), (1, 0, .25), SY([(0, -.20), (.42, -.18), (.46, -.12), (.44, .14), (.38, .19), (0, .21)]), face=.3); fuel = Feature((-1.45, .70, .9), (-.05, .5, .85), (1, 0, 0), ell(.05, .05, 13), near=.2)
    vents = [Feature((1.02 - .055 * i, 0, .84), (.05, 0, 1), (1, 0, 0), [(.20, -.012), (.40, -.012), (.40, .012), (.20, .012)], face=.35, near=.2) for i in range(4)]; body = recess(car, body, vents[0], .02, 'black'); [body := recess(car, body, v, .02, 'black') for v in vents[1:]]
    sv = [side([(.50 + .045 * i, .66), (.518 + .045 * i, .66), (.535 + .045 * i, .52), (.517 + .045 * i, .52)], face=.1) for i in range(4)]; [body := recess(car, body, v, .03, 'black') for v in sv]
    body, W = shut(body, [door, hood, lid, fuel]); car.add('gap', W, True); car.add('paint', body, True)
    inner(car, B, [(FX, .315, .345), (RX, .315, .345)], (.62, -1.5), .84, [gr.dist, lambda m: np.linalg.norm(m.P - hp, axis=1) - .19]); headliner(car, B, [sw, qw, ws, rw], .62, -1.5, .85)
    st = side([(1.24 - .37, .31), (0, .31), (-.79, .31)]); P = [B.ray((x, 3, .315), (0, -1, 0)) for x in np.linspace(.84, -.76, 20)]; car.add('chrome', tube([p[0] + p[1] * .002 for p in P], .008, 6), True); car.add('gap', box((0, 0, .20), (3.7, 1.3, .03)))
    for y in (.30, .42): pipe(car, -2.10, y, .315, .032)
    mirror_set(car, B, (.30, .74, .93), .72); handle(car, B, -.66, .735); plate_set(car, B, TF, TR, .345, .60); wipers(car, B, .48); badge(car, B, (2.7, 0, .635), (-1, 0, 0), .026); text_rear(car, B, .775, .26, .028)
    cabin(car, dict(dash=.20, w=.60, top=.865, ys=.33, wheel=(.02, .33, .785), seat=-.52, floor=.27, mir=.20, ss=.94)); D = dict(kind='star', n=5, dish=.03); [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, (.735 if k[0] == 'F' else .745) * (1 if k[1] == 'L' else -1), .315), .315, .205, .205 if k[0] == 'F' else .225, 1 if k[1] == 'L' else -1, D, .135, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]
    return car, pivots(FX, RX, .735, .745, .315, .315, (.02, .33, .785))
def wheels():
    """Every rim design, built once at a common size; the game scales them to each car."""
    car = Car(); car.hull = None
    for n, d in dict(y=dict(kind='Y', n=7, dish=.035), twin=dict(kind='twin', n=5, dish=.045), star=dict(kind='star', n=5, dish=.03), turbine=dict(kind='turbine', n=9, dish=.03), mesh=dict(kind='mesh', n=14, dish=.05), ten=dict(kind='plain', n=10, dish=.04)).items(): spokes(lambda mt, m: car.add(mt, m, node='rim_' + n), d, .33, .255, .25)
    return car, {}
def everyday(L, W, H, hood, belt, xc, x1, x2, x3, fo, ro, R, ygh, van=False, clad=False, tailw=.10):
    """Ordinary traffic: described by its silhouette. xc cowl, x1/x2 roof ends, x3 foot of the rear screen."""
    car = Car(); f, r = L / 2, -L / 2; FX, RX = f - fo, r + ro; h = W / 2; mid = (x1 + x2) / 2; cab = lambda a, b: {r - .1: b if x3 > r + .3 else a, x3 - .06: b if x3 > r + .3 else a, x3 + .12: a, x1 - .1: a, xc + .02: b, f: b}
    zt = lambda d, e: {r - .05: (belt - .03 if x3 > r + .3 else H * (.60 if not van else .68)) - d * .2, x3: (belt + .02 if not van else H * .74) - d * .2, x2 - .02: H - .05 - d * .8, mid: H - d, x1: H - .035 - d, (x1 + xc) / 2: (H + hood) / 2 + .03 - d * 1.3, xc: hood + .05 - d * .15, (xc + f) / 2: hood - .01 - d * .15, f - .10: hood - .10 - d * .15, f: hood - .18 - d * .15}
    spec = dict(front=f, rear=r, kf=.09, kr=.07, end_c=(.50, .52), nseg=[4, 7, 7, 8, 8, 8], dense=[(FX, .45, 1.2), (RX, .45, 1.), (f - .15, .25, 2), (r + .15, .25, 2)],
        keys=[({r: h - .16, 0: h - .09, f: h - .17}, {r: .30, 0: .20, f: .26}), ({r: h - .06, RX: h - .005, 0: h - .03, FX: h - .005, f: h - .10}, {r: .42, 0: .34, f: .38}), ({r: h - .05, RX: h, 0: h - .015, FX: h, f: h - .11}, {r: .66, 0: .60, f: .58}),
              ({r: h - .11, RX: h - .06, 0: h - .055, FX: h - .08, f: h - .20}, {r: min(belt - .02, zt(0, 0)[r - .05] - .11), min(x3, r + .3): belt - .03, 0: belt - .02, xc: belt - .04, (xc + f) / 2: hood - .045, f: hood - .2}), (cab(h - .13, h - .30), {k: (v * .45 + .55 * (belt - .02) if r + .2 < k < xc else v) for k, v in zt(.02, 0).items()}), (cab(h - .27, h - .48), zt(.045, 0)), ({-9: 0, 9: 0}, zt(0, 0))],
        xf=lambda y, z: f - .28 * np.abs(y / h) ** 3 - .9 * np.clip(z - .62, 0, 1) ** 1.6 - .3 * np.clip(.4 - z, 0, 1), xr=lambda y, z: r + .14 * np.abs(y / h) ** 3 + tailw * np.clip(z - .80, 0, 2) + .3 * np.clip(.4 - z, 0, 1))
    B = Body(spec, 150, Q); body = B.mesh; car.hull = B; side = lambda P, **k: Feature((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-x, z) for x, z in P], **k); ar = R + .035
    body = arch_cut(car, body, FX, ar, R, h - .01); body = arch_cut(car, body, RX, ar, R, h - .01); t = H - .115; b = belt + .015; xe = x3 + .10 if not van else x1 - .75; split = .02 if not van else -9
    A = lambda z, a, c, za, zc: a + (c - a) * (z - za) / (zc - za); front_top = x1 - .24; bot = xc - .34
    fw = side([(bot, b), (front_top, t), (max(split, xe) + .04, t + .01), (max(split, xe) + .04, b)], face=.1, sharp=True); gl = [fw]
    if not van: gl.append(side([(split - .04, b), (split - .04, t + .01), (x2 + .05, t - .02), (x3 + .22, b + .06), (x3 + .24, b)], face=.1, sharp=True))
    c = np.array([(xc + x1) / 2, 0, (hood + H) / 2 + .03]); up = nz([x1 - xc, 0, H - hood - .06]); n = np.array([up[2], 0, -up[0]]); half = np.hypot(x1 - xc, H - hood - .06) / 2 - .075; gl.append(Feature(c, n, up, SY([(0, -half), (h - .22, -half + .02), (h - .19, -half + .08), (h - .31, half - .05), (h - .36, half), (0, half + .012)]), face=.2, near=.4))
    up = nz([x2 - x3, 0, H - belt - .05]); n = np.array([-up[2], 0, up[0]]); half = np.hypot(x2 - x3, H - belt - .05) / 2 - .06; c = np.array([(x2 + x3) / 2, 0, (H + belt) / 2]); gl.append(Feature(c, n, up, SY([(0, -half), (h - .24, -half), (h - .20, -half + .05), (h - .30, half - .05), (h - .35, half), (0, half)]), face=.1, near=.4)); body = glasswork(car, body, gl)
    h0 = B.ray((f + .5, h - .27, hood - .13), (-1, 0, 0)); hn = nz([.8, .55, .15]); hl = Feature(h0[0], hn, (0, 0, 1), [(-.17, -.055), (.12, -.06), (.15, .03), (.12, .055), (-.14, .06), (-.17, .02)], near=.3, face=.02); body = bucket(car, B, body, hl, .06, nz([-1, -.2, 0]), lip='black'); q = B.ray(hl.o + hn * .4, -hn); projector(car, q[0] - hn * .03, nz([1, .15, .05]), .042)
    tl = Feature((r, h - .10, belt - .10 if not van else .95), nz([-.85, .53, 0]), (0, 0, 1), [(-.09, -.13), (.09, -.13), (.10, .10), (.06, .15), (-.08, .13)] if van or x3 < r + .3 else [(-.16, -.06), (.14, -.06), (.15, .06), (-.16, .05)], near=.4, face=-.2); g, body, E = body.cutout(tl, 2); car.add('black', walls(E, .02), True); car.add('tail', g.offset(-.003), True)
    gr = Feature((f, 0, .42), (1, 0, 0), (0, 0, 1), SY([(0, -.07), (.48, -.07), (.55, -.02), (.52, .07), (0, .08)]), face=.05, near=.5); body = recess(car, body, gr, .05, 'mesh', 'black', (-1, 0, 0)); d0 = max(split, xe); doors = [side([(bot + .06, b - .04), (bot + .10, .60), (bot + .02, .36), (bot - .12, .30), (d0 + .02, .30), (d0 + .01, b), (d0 + .01, t + .04), (front_top - .02, t + .04)], face=.1)]
    if not van: doors.append(side([(split - .01, .30), (RX + ar + .10, .30), (RX + ar + .02, .5), (RX + ar - .10, b - .05), (x3 + .19, b), (x2 + .03, t + .03), (split - .01, t + .04)], face=.1))
    body, G = shut(body, doors + [Feature(((xc + f) / 2, 0, hood), (.1, 0, 1), (1, 0, 0), SY([(0, -(f - xc) / 2 + .05), (h - .20, -(f - xc) / 2 + .09), (h - .25, (f - xc) / 2 - .16), (0, (f - xc) / 2 - .10)]), face=.3)]); car.add('gap', G, True); car.add('paint', body, True); inner(car, B, [(FX, R, ar), (RX, R, ar)], (xc - .05, r + .2 if not van else x1 - .9), belt - .02, [gr.dist, lambda m: np.linalg.norm(m.P - h0[0], axis=1) - .17]); headliner(car, B, gl, xc - .05, r + .15, belt)
    for y in (0,): car.add('blacktrim', box((0, h - .05, .24), (FX - RX - 2 * ar - .02, .07, .13), .03), True); car.add('gap', box((0, 0, .22), (L - .5, W - .4, .04)))
    if clad:
        for x in (FX, RX): a = np.linspace(-.1, math.pi + .1, 24); car.add('blacktrim', tube([(x + math.cos(q) * (ar + .02), h - .012, R + math.sin(q) * (ar + .02)) for q in a], .028, 6), True)
        [car.add('blacktrim', tube([B.ray((x, h - .36, 3), (0, 0, -1))[0] + [0, 0, .035 * math.sin(math.pi * i / 13) ** .3] for i, x in enumerate(np.linspace(x2 + .1, x1 - .15, 14))], .013, 6), True)]
    mirror_set(car, B, (bot + .02, h - .1, b + .05), .95); [handle(car, B, x, belt - .12) for x in ([split + .14, x3 + .55] if not van else [xe + .14])]; plate_set(car, B, f, r, .40, .62 if x3 < r + .3 else .55); xs = xc - 1.28; [seat(car, x, y, .32, 1., 'leather2') for x in ([xs, xs - .85] if not van else [xs]) for y in (-.36, .36)]; car.add('leather', box((xc - .42, 0, belt - .10), (.40, W - .3, .20), .05), node='cabin'); S_ = lambda m: car.add('leather', m.xf(None, (xc - .72, .36, belt - .06)), node='steering'); S_(tube([(0, .18 * math.cos(q), .18 * math.sin(q)) for q in np.linspace(0, TAU, 25)], .015, 6)); S_(box((0, 0, 0), (.02, .34, .04)))
    D = dict(kind='plain', n=8 if clad else 6, dish=.02); [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, (h - .125) * (1 if k[1] == 'L' else -1), R), R, R * .66, .205, 1 if k[1] == 'L' else -1, D, .14, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]; return car, pivots(FX, RX, h - .125, h - .125, R, R, (xc - .72, .36, belt - .06))
hatch = lambda: everyday(3.70, 1.66, 1.49, .93, .95, .86, .10, -1.42, -1.72, .70, .62, .295, 0)
estate = lambda: everyday(4.62, 1.84, 1.58, 1.0, 1.02, 1.05, .28, -1.98, -2.20, .90, .92, .345, 0, clad=True)
van = lambda: everyday(4.85, 1.90, 1.96, 1.12, 1.14, 1.72, 1.08, -2.30, -2.38, .82, .98, .325, 0, van=True, tailw=.05)
CARS = dict(hatch=hatch, estate=estate, van=van, serano=serano, vento=vento, classica=classica, wheels=wheels)
if __name__ == '__main__':
    for n in which:
        car, piv = CARS[n](); fo = car.hull.folds() if car.hull else np.zeros((0, 3)); print(n, 'folds', len(fo), fo[::max(1, len(fo) // 8)].round(2).tolist()); g = Glb(); car.export(g, '', piv); g.save(f'{OUT}/{n}_raw.glb'); print(n, car.tris())
