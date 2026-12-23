"""Builds the three hero cars. usage: build_cars.py OUT_DIR [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from aero import *; from glbio import Glb
OUT = sys.argv[1] if len(sys.argv) > 1 else ''; which = sys.argv[2:] or ['serano']; Q = float(os.environ.get('Q', 1))

def arch_cut(car, body, x, r, z, wide, deep=.34, inb=.5):
    c = np.array([x, 0, z]); d = np.hypot(body.P[:, 0] - x, body.P[:, 2] - z) - r; body = body.refine((np.abs(d) < .03) & (body.P[:, 1] > inb)); d = np.hypot(body.P[:, 0] - x, body.P[:, 2] - z) - r; d = np.where(body.P[:, 1] > inb, d, .1); _, body, E = body.split(d)
    if E is not None: car.add('paint', walls(E, .012, None, facing=-1), True); car.add('black', walls(E, .30, (0, -1, 0), facing=-1), True)
    # wheel well liner
    a = np.linspace(-.35, math.pi + .35, 26); G = np.stack([np.stack([x + np.cos(a) * r * 1.0, np.full(26, y), z + np.sin(a) * r * 1.0], -1) for y in (wide, wide - deep)]); m = grid(G); m = m if np.mean((m.N * (m.P - c)).sum(1)) < 0 else m.flip(); car.add('black', m, True); P = np.vstack([G[1], [[x, wide - deep, z]]]); t = M(P, np.zeros_like(P), [[i, i + 1, 26] for i in range(25)]).flatn(); car.add('black', t + t.flip(), True); return body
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
    ci = Feature((2.2, 0, .27), (1, 0, 0), (0, 0, 1), [(-.38, -.085), (.38, -.085), (.41, -.075), (.445, .055), (.44, .078), (.41, .088), (-.41, .088), (-.44, .078), (-.445, .055), (-.41, -.075)], face=.1, near=.5); body = recess(car, body, ci, .09, 'mesh', 'black', (-1, 0, 0))
    si = Feature((2.1, .63, .30), (.93, .36, 0), (0, 0, 1), [(-.125, -.10), (.10, -.10), (.13, -.085), (.165, .085), (.155, .125), (.125, .135), (-.13, .085), (-.155, .07), (-.16, .02), (-.145, -.085)], face=.1, near=.4); body = recess(car, body, si, .08, 'mesh', 'black', nz((-1, -.2, 0)))
    ro = Feature((-2.15, .66, .43), (-.92, .38, 0), (0, 0, 1), [(-.05, -.12), (-.035, -.13), (.03, -.13), (.045, -.12), (.055, .11), (.045, .13), (-.02, .135), (-.04, .12)], face=.1, near=.4); body = recess(car, body, ro, .05, 'mesh', 'black', (1, 0, 0))
    eg = Feature((-1.72, 0, .95), (-.42, 0, .9), (.9, 0, .42), [(-.40, -.10), (.40, -.10), (.43, .0), (.40, .10), (-.40, .10), (-.43, 0)], face=.3, near=.3); body = recess(car, body, eg, .035, 'black')
    for i in range(7): v = -.082 + i * .027; o = eg.o + eg.v * v; h = B.ray(o + np.array([0, 0, .5]), (0, 0, -1)); y = np.linspace(-.405, .405, 25); P = [B.ray((o[0], abs(yy), 2), (0, 0, -1)) for yy in y]; car.add('blacktrim', tube([(p[0][0], yy, p[0][2] - .004) for p, yy in zip(P, y)], .0065, 6))
    vf = Feature((1.60, 0, .735), (.25, 0, 1), (1, 0, -.25), SY([(0, -.13), (.27, -.115), (.35, -.06), (.375, .05), (.33, .10), (0, .125)]), face=.3, near=.2); body = recess(car, body, vf, .05, 'black', 'black', (-.35, 0, -1)); blades(car, B, vf.o, vf.v, (-.085, -.035, .015, .065), -.35, .35, 'blacktrim', .034, .014, both=False); body = gills(car, body, B, FX + .10, .705)
    # panel gaps
    door = side([(.615, .895), (.64, .72), (.635, .40), (.60, .265), (.45, .232), (-.42, .232), (-.56, .26), (-.64, .40), (-.735, .56), (-.76, .70), (-.735, .93), (-.735, 1.13), (-.3, 1.195), (.2, 1.13), (.5, .985)], face=.1); hood = Feature((1.4, 0, .8), (.2, 0, 1), (1, 0, -.2), [(-.60, -.42), (-.565, -.45), (0, -.485), (.565, -.45), (.60, -.42), (.55, 0), (.47, .38), (.40, .47), (0, .52), (-.40, .47), (-.47, .38), (-.55, 0)], face=.35)
    lid = Feature((-1.75, 0, .92), (-.3, 0, 1), (1, 0, .3), [(-.60, -.33), (0, -.375), (.60, -.33), (.625, -.27), (.555, .20), (.50, .245), (0, .27), (-.50, .245), (-.555, .20), (-.625, -.27)], face=.3); front_b = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-1.59, .13), (-1.60, .45), (-1.63, .60), (-1.70, .735)], near=.22); rear_b = groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(1.60, .13), (1.63, .45), (1.70, .66), (1.80, .735)], near=.22); fuel = Feature((.98, .7, .87), (.1, .55, .83), (-1, 0, 0), [(.062 * math.cos(a), .062 * math.sin(a)) for a in np.linspace(0, TAU, 12)[:-1]], near=.2)
    body, W = shut(body, [door, hood, lid, front_b, rear_b, fuel, groove((-2.2, 0, .5), (-1, 0, 0), (0, 0, 1), [(-.80, .20), (-.60, .165), (-.34, .19), (.34, .19), (.60, .165), (.80, .20)], near=.5)]); car.add('gap', W, True); car.add('paint', body, True)
    inner(car, B, [(FX, .33, .358), (RX, .334, .368)], (.95, -1.75), .86, [ci.dist, si.dist, lambda m: np.linalg.norm(m.P - hp, axis=1) - .19])
    headliner(car, B, [sw, ws, rw], .96, -1.45, .86)
    lip(car, spec['xr'], .868, .028, .60, -1, .014, .22, 'seal')
    # sills, splitter, diffuser
    car.add('carbon', box((0, .845, .155), (1.62, .07, .07), .025), True); lip(car, spec['xf'], .16, .022, .80, 1, mat='carbon'); car.add('blacktrim', box((-2.04, 0, .25), (.30, 1.10, .12), .03)); diffuser(car, -1.72, -2.20, .60, .125, .205, 4); car.add('gap', box((0, 0, .15), (4.0, 1.5, .03)))
    # exhaust finishers: one bright rounded frame each side with two bores in shadow behind it
    fr = [(.135, -.022), (.118, -.040), (-.112, -.040), (-.132, -.024), (-.140, .018), (-.124, .038), (.128, .038), (.142, .020)]; F0 = np.array([[-2.215, .475 + a, .285 + b] for a, b in fr]); car.add('chrome', tube(np.vstack([F0, F0[:1]]), .0085, 8), True); car.add('gap', M(F0 + [.03, 0, 0], np.tile([-1., 0, 0], (len(F0), 1)), np.array([[0, i, i + 1] for i in range(1, len(F0) - 1)] + [[0, i + 1, i] for i in range(1, len(F0) - 1)])), True)
    for z in (.205, .240, .275, .310): car.add('blacktrim', box((-2.175, 0, z), (.05, .60, .011), .004))
    car.add('chrome', box((-2.205, 0, .345), (.012, .56, .006), .002))
    for y in (.413, .535): pr = [(.028, -.10), (.028, 0), (.031, .008), (.033, .006), (.033, -.02), (.033, -.12)]; m = lathe(pr, 24, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (-2.200, y, .285)); car.add('steel', m + m.flip(), True); car.add('gap', lathe([(.028, .05), (0, .05)], 18, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (-2.200, y, .285)), True)
    mirror_set(car, B, (.50, .79, .93), 1.); handle(car, B, -.50, .735); plate_set(car, B, 2.235, -2.245, .385, .535); wipers(car, B, .80)
    badge(car, B, (2.6, 0, .60), (-1, 0, 0), .032); text_rear(car, B, .672, .62, .046)
    cabin(car, dict(dash=.46, w=.66, top=.855, ys=.355, wheel=(.30, .355, .775), seat=-.28, floor=.24, mir=.24)); car.add('leather', box((-.95, 0, .66), (.5, 1.2, .3), .08), node='cabin')
    race(car, B, spec, FX, RX, .33, .334, (.358, .368), zs=.125, ws=.86, can=((1.15, .36, .43, 28, 57), (1.15, .47, .55, 30, 57)), sk=(.80, -.80, .115)); gtwing(car, 1.72, .30, (-2.02, 1.235), (-1.70, .925)); scoop(car, B, -.02, -.62, .30, .070); hook(car, (2.23, -.52, .155)); pins(car, B, [(1.80, .40)])
    W = dict(kind='Y', n=7, dish=.035); wheel(car, 'wheelFL', (FX, .775, .330), .330, .264, .245, 1, W, .192, 1); wheel(car, 'wheelFR', (FX, -.775, .330), .330, .264, .245, -1, W, .192, 1); wheel(car, 'wheelRL', (RX, .765, .337), .337, .270, .305, 1, W, .192, -1); wheel(car, 'wheelRR', (RX, -.765, .337), .337, .270, .305, -1, W, .192, -1)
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
    for sx, z in ((1, zf), (-1, zr)):      # the front one makes way for the race kit
        h = B.ray((sx * 3, 0, z), (-sx, 0, 0)); 
        if not h: continue
        node = 'road' if sx > 0 else 'body'; n = nz([sx, 0, max(-.25, min(.35, h[1][2]))]); R = frame(n, [0, 0, 1]); c = h[0] + n * .012; car.add('blacktrim', box((0, 0, -.004), (.54, .125, .012), .004).xf(R, c), node=node); w, hh = .26, .055; car.add('plate', M([[-w, -hh, .004], [w, -hh, .004], [w, hh, .004], [-w, hh, .004]], np.tile([0, 0, 1.], (4, 1)), [[0, 1, 2], [0, 2, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]]).xf(R, c), node=node)
def wipers(car, B, x):
    for y0, y1, dx in ((.50, -.06, 0), (-.04, -.58, .0)):
        P = []
        for t in np.linspace(0, 1, 10): y = y0 + (y1 - y0) * t; h = B.ray((x + .03 - .10 * t * (1.3 - t) + dx, abs(y), 2), (0, 0, -1)); P.append(np.array([h[0][0], y, h[0][2]]) + h[1] * [1, np.sign(y), 1] * .012)
        car.add('black', tube(P, .0055, 6)); car.add('black', tube([np.array(p) + [.0, 0, -.006] for p in P[4:]], .008, 6))
def badge(car, B, o, d, r):
    h = B.ray(o, d); R = frame(h[1], [0, 0, 1]); P = [(r * .86 * math.cos(a), r * 1.12 * math.sin(a) - (.22 * r if math.sin(a) < -.5 else 0)) for a in np.linspace(0, TAU, 21)[:-1]]; car.add('chrome', plate(P, .003, (R, h[0]))); car.add('badge', plate([(a * .84, b * .84) for a, b in P], .0042, (R, h[0])))
def text_rear(car, B, z, w=.30, hgt=.034):
    pts = [B.ray((-3, abs(y), z + v), (1, 0, 0)) for v in (-hgt / 2, hgt / 2) for y in np.linspace(w / 2, -w / 2, 9)]; ys = list(np.linspace(w / 2, -w / 2, 9)) * 2; P = np.array([np.array([p[0][0], y, p[0][2]]) + p[1] * [1, np.sign(y) or 1, 1] * .003 for p, y in zip(pts, ys)]).reshape(2, 9, 3).transpose(1, 0, 2); m = grid(P); car.add('script', m if m.N[0][0] < 0 else M(m.P, -m.N, m.T[:, ::-1], m.U))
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
    ci = Feature((2.2, 0, .235), (1, 0, .1), (0, 0, 1), SY([(0, -.075), (.30, -.075), (.36, -.055), (.385, .03), (.35, .055), (0, .062)]), face=.05, near=.5); body = recess(car, body, ci, .10, 'mesh', 'black', (-1, 0, 0)); ns = Feature((1.86, .235, .62), (.42, 0, 1), (1, 0, -.42), [(-.10, -.10), (.13, -.075), (.115, .05), (.03, .085), (-.10, .06)], face=.2, near=.25); body = recess(car, body, ns, .06, 'black', 'black', (-.6, 0, -1)); blades(car, B, ns.o, ns.v, (-.05, .02), .14, .33); body = gills(car, body, B, FX + .10, .74)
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
    inner(car, B, [(FX, .338, .368), (RX, .35, .385)], (1.05, -.75), .82, [si.dist, fi.dist, rf.dist, ci.dist, lambda m: np.linalg.norm(m.P - h0[0], axis=1) - .22]); headliner(car, B, [sw, ws], 1.05, -.72, .83)
    car.add('carbon', box((0, .865, .135), (1.75, .07, .075), .022), True); lip(car, spec['xf'], .125, .03, .86, 1, .016, .34, 'carbon'); car.add('blacktrim', box((-1.93, 0, .315), (.32, 1.50, .11), .03)); diffuser(car, -1.64, -2.17, .80, .105, .262, 5); car.add('gap', box((0, 0, .14), (4.05, 1.55, .03)))
    for y in (.09, .21): pipe(car, -2.21, y, .46, .056)
    mirror_set(car, B, (.72, .79, .90), .95); handle(car, B, -.42, .69); plate_set(car, B, TF, TR, .335, .592); wipers(car, B, 1.02); badge(car, B, (2.7, 0, .52), (-1, 0, -.1), .030); text_rear(car, B, .815, .34)
    cabin(car, dict(dash=.78, w=.66, top=.80, ys=.36, wheel=(.62, .36, .735), seat=.02, floor=.17, mir=.235)); car.add('leather', box((-.66, 0, .60), (.10, 1.35, .68), .04), node='cabin')
    D = dict(kind='twin', n=5, dish=.045); [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, (.80 if k[0] == 'F' else .785) * (1 if k[1] == 'L' else -1), .338 if k[0] == 'F' else .352), *((.338, .271, .255) if k[0] == 'F' else (.352, .283, .335)), 1 if k[1] == 'L' else -1, D, .20, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]
    race(car, B, spec, FX, RX, .338, .350, (.368, .385), zs=.105, ws=.90, can=((1.25, .30, .37, 28, 54), (1.25, .41, .48, 30, 54)), sk=(.90, -.80, .095)); gtwing(car, 1.80, .34, (-2.10, 1.24), (-1.72, .905), .46); scoop(car, B, -.06, -.52, .34, .085); hook(car, (2.27, -.50, .155)); pins(car, B, [(2.0, .52)]); return car, pivots(FX, RX, .80, .785, .338, .352, (.62, .36, .735))

def race(car, B, spec, FX, RX, zf, zr, ar, zs, ws, can, sk, fl=(.030, .038), out=.075):
    """The race kit: wide arches, splitter, dive planes and side blades."""
    flare(car, B, FX, zf, ar[0], fl[0]); flare(car, B, RX, zr, ar[1], fl[1]); splitter(car, spec['xf'], zs, out, ws, B=B); [canard(car, B, *c) for c in can]; skirt(car, B, *sk)
def ducktail(car, B, x0, x1, w, h, mat='paint', node='wing'):
    y = np.linspace(-w, w, 31); G = []
    for t in np.linspace(0, 1, 10): x = x0 + (x1 - x0) * t; G.append([(x + .10 * (abs(b) / w) ** 3 * t, b, B.ray((max(x, x1 + .05) + .10 * (abs(b) / w) ** 3 * t, abs(b), 3), (0, 0, -1))[0][2] + .002 + h * t ** 1.8 * (1 - .35 * (abs(b) / w) ** 6)) for b in y])
    G = np.array(G); m = grid(G); car.add(mat, m if m.N.reshape(10, 31, 3)[3][15][2] > 0 else m.flip(), node=node); e = G[-1]; lo = e - np.stack([np.full(31, -.045), 0 * y, np.full(31, h + .05)], 1); car.add(mat, face(e, lo, (-1, 0, 0)), node=node); car.add('carbon', slab(e + [.012, 0, .010], e + [-.010, 0, .010], .012), node=node)
    for s in (0, -1): c = G[:, s]; b = c.copy(); b[:, 2] = np.minimum(c[:, 2], G[0, s, 2]) - .05; car.add(mat, face(c, b, (0, -1 if s == 0 else 1, 0)), node=node)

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
    for k in (.50, .64): c = B.ray((-3, k, .70), (1, 0, 0)); R = frame(nz(c[1] + np.array([-1.2, 0, 0])), [0, 0, 1]); L = lambda pr: (lambda m: m if m.N[:, 2].mean() > 0 else m.flip())(lathe(pr, 26, 'z')); car.add('chrome', L([(.060, -.02), (.060, .012), (.055, .018), (.050, .010)]).xf(R, c[0]), True); car.add('tail', L([(.050, .010), (.044, .020), (.022, .026), (0, .027)]).xf(R, c[0]), True)
    # slim chrome quarter bumpers
    for f, z, ys in ((1, .435, (.30, .79)), (-1, .50, (.0, .80))):
        P = []; 
        for y in np.linspace(*ys, 16): h = B.ray((f * 3, y, z), (-f, 0, 0)); P.append(h[0] + np.array([f * .030, 0, 0]) + h[1] * [0, .02, 0])
        P = np.array(P); T = nz(np.gradient(P, axis=0)); n = nz(np.cross(T, [0, 0, 1.])); n = np.where((n @ [f, .3, 0])[:, None] < 0, -n, n); pr = [(0, -.036), (.014, -.030), (.020, 0), (.014, .030), (0, .036), (-.008, 0)]; G = np.stack([P + n * a + [0, 0, b] for a, b in pr + pr[:1]], 1); m = grid(G); m = m if np.mean((m.N * np.repeat(n, len(pr) + 1, 0)).sum(1)) > 0 else m.flip(); car.add('chrome', m, True, node='road')
    door = side([(.335, .87), (.36, .70), (.35, .44), (.29, .33), (.15, .295), (-.62, .295), (-.75, .34), (-.82, .50), (-.86, .70), (-.875, .92), (-.835, 1.06), (-.72, 1.165), (-.4, 1.185), (-.1, 1.155), (.12, 1.02)], face=.1); hood = Feature((1.15, 0, .84), (.08, 0, 1), (1, 0, -.08), SY([(0, -.62), (.52, -.55), (.56, -.45), (.48, .40), (.40, .60), (0, .70)]), face=.35); lid = Feature((-1.86, 0, .92), (-.25, 0, 1), (1, 0, .25), SY([(0, -.20), (.42, -.18), (.46, -.12), (.44, .14), (.38, .19), (0, .21)]), face=.3); fuel = Feature((-1.45, .70, .9), (-.05, .5, .85), (1, 0, 0), ell(.05, .05, 13), near=.2)
    vents = [Feature((1.02 - .055 * i, 0, .84), (.05, 0, 1), (1, 0, 0), [(.20, -.012), (.40, -.012), (.40, .012), (.20, .012)], face=.35, near=.2) for i in range(4)]; body = recess(car, body, vents[0], .02, 'black'); [body := recess(car, body, v, .02, 'black') for v in vents[1:]]
    sv = [side([(.50 + .045 * i, .66), (.518 + .045 * i, .66), (.535 + .045 * i, .52), (.517 + .045 * i, .52)], face=.1) for i in range(4)]; [body := recess(car, body, v, .03, 'black') for v in sv]
    body, W = shut(body, [door, hood, lid, fuel]); car.add('gap', W, True); car.add('paint', body, True)
    inner(car, B, [(FX, .315, .345), (RX, .315, .345)], (.62, -1.5), .84, [gr.dist, lambda m: np.linalg.norm(m.P - hp, axis=1) - .19]); headliner(car, B, [sw, qw, ws, rw], .62, -1.5, .85)
    st = side([(1.24 - .37, .31), (0, .31), (-.79, .31)]); P = [B.ray((x, 3, .315), (0, -1, 0)) for x in np.linspace(.84, -.76, 20)]; car.add('chrome', tube([p[0] + p[1] * .002 for p in P], .008, 6), True); car.add('gap', box((0, 0, .20), (3.7, 1.3, .03)))
    for y in (.30, .42): pipe(car, -2.10, y, .315, .032)
    mirror_set(car, B, (.30, .74, .93), .72); handle(car, B, -.66, .735); plate_set(car, B, TF, TR, .345, .60); wipers(car, B, .48); badge(car, B, (2.7, 0, .635), (-1, 0, 0), .026); text_rear(car, B, .775, .26, .028)
    race(car, B, spec, FX, RX, .315, .315, (.345, .345), zs=.175, ws=.72, can=(), sk=(.80, -.72, .175, .05), fl=(.052, .066), out=.05); ducktail(car, B, -1.70, -2.10, .60, .085)
    y = np.linspace(-.74, .74, 41); x = spec['xf'](y, np.full(41, .30)); top = np.stack([x - .012, y, np.full(41, .315)], 1); low = np.stack([x + .035, y, np.full(41, .180)], 1); car.add('paint', slab(top, low, .012, (1, 0, .4)), node='aero')
    for yy in (.20, .42): c = B.ray((3, yy, .53), (-1, 0, 0))[0] + [.045, 0, 0]; L = lambda pr: (lambda m: m if m.N[-1][2] > 0 else m.flip())(lathe(pr, 26, 'z')); R = frame((1, 0, .02), (0, 0, 1)); car.add('chrome', L([(.030, -.085), (.062, -.055), (.080, -.01), (.082, .006), (.077, .012), (.073, .004)]).both2().xf(R, c), True, node='aero'); car.add('headlight', L([(.073, .002), (.055, .012), (.025, .018), (0, .019)]).both2().xf(R, c), True, node='aero')
    hook(car, (2.10, -.62, .30)); pins(car, B, [(1.72, .34)]); P = [B.ray((.62, abs(b), 3), (0, 0, -1)) for b in np.linspace(-.50, .50, 17)]; q = [p[0] * [1, 0, 1] + [0, b, 0] + p[1] * [1, 0, 1] * .003 for p, b in zip(P, np.linspace(-.50, .50, 17))]; car.add('leather2', slab(np.array(q) + [.017, 0, .003], np.array(q) - [.017, 0, -.003], .004), node='aero')
    for i in (0, 1): car.add('chrome', tube(spline([(.55, .70, .215 + i * 0), (.35, .80, .225), (-.10, .855, .235), (-.52, .875, .235)], 6) + [0, 0, .062 * i], .026, 9), True, node='aero'); car.add('gap', lathe([(.024, .004), (0, .004)], 14, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (-.519, .875, .235 + .062 * i)), True, node='aero')
    cabin(car, dict(dash=.20, w=.60, top=.865, ys=.33, wheel=(.02, .33, .785), seat=-.52, floor=.27, mir=.20, ss=.94)); D = dict(kind='star', n=5, dish=.03); [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, (.735 if k[0] == 'F' else .745) * (1 if k[1] == 'L' else -1), .315), .315, .218, .205 if k[0] == 'F' else .225, 1 if k[1] == 'L' else -1, D, .135, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]
    return car, pivots(FX, RX, .735, .745, .315, .315, (.02, .33, .785))
def wheels():
    """Every rim design, built once at a common size; the game scales them to each car."""
    car = Car(); car.hull = None
    for n, d in dict(y=dict(kind='Y', n=7, dish=.035), twin=dict(kind='twin', n=5, dish=.045), star=dict(kind='star', n=5, dish=.03), turbine=dict(kind='turbine', n=9, dish=.03), mesh=dict(kind='mesh', n=14, dish=.05), ten=dict(kind='plain', n=10, dish=.04)).items(): spokes(lambda mt, m: car.add(mt, m, node='rim_' + n), d, .33, .264, .25)
    return car, {}
def racer(c):
    """The racing cars met on the road. c describes one car: loft, glass, openings, lamps and aero."""
    car = Car(); FX, RX, TF, TR, Rf, Rr, W = (c[k] for k in ('FX', 'RX', 'TF', 'TR', 'Rf', 'Rr', 'W')); spec = dict(front=TF, rear=TR, kf=c.get('kf', .05), kr=.03, end_c=c['end_c'], nseg=c['nseg'], dense=[(FX, .5, 1.2), (RX, .5, 1.), (TF - .15, .25, 2.2), (TR + .15, .25, 2.2), (c['cowl'][0], .35, .9)], keys=c['keys'], xf=c['xf'], xr=c['xr']); B = Body(spec, 170, Q); body = B.mesh; car.hull = B; side = lambda P, **k: Feature((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-x, z) for x, z in P], **k); af, ar = Rf + .032, Rr + .034; zg = .33
    body = arch_cut(car, body, FX, af, Rf, W - .05, c.get('deep', .34), c.get('inb', .5)); body = arch_cut(car, body, RX, ar, Rr, W - .04, c.get('deep', .34), c.get('inb', .5))
    (x0, z0), (x1, z1), wb, wt = c['cowl'], c['roof'], c['wb'], c['wt']; up = nz([x1 - x0, 0, z1 - z0]); h = math.hypot(x1 - x0, z1 - z0) / 2 - .02; ws = Feature(((x0 + x1) / 2, 0, (z0 + z1) / 2), (-up[2], 0, up[0]) if up[0] > 0 else (up[2], 0, -up[0]), up, SY([(0, -h), (wb * .55, -h + .015), (wb * .92, -h + .075), (wb, -h + .14), ((wb + wt) / 2 + .02, .02), (wt + .02, h - .08), (wt - .06, h - .012), (0, h)]), face=.2, near=.35)
    sw = side(c['sw'], face=.16, near=.8); gl = [sw, ws]
    if 'rw' in c: (a0, b0), (a1, b1), qb, qt = c['rw']; up = nz([a1 - a0, 0, b1 - b0]); k = math.hypot(a1 - a0, b1 - b0) / 2; gl.append(Feature(((a0 + a1) / 2, 0, (b0 + b1) / 2), (-up[2], 0, up[0]), up, SY([(0, -k), (qb * .8, -k + .01), (qb, -k + .06), (qt + .02, k - .07), (qt - .05, k), (0, k + .01)]), face=.2, near=.3))
    body = glasswork(car, body, gl)
    if 'slats' in c: o, v, hw, hh = c['slats']; n = (-v[2], 0, v[0]); e = Feature(o, n, v, SY([(0, -hh), (hw * .85, -hh + .01), (hw, -hh + .08), (hw * .86, hh - .06), (hw * .70, hh), (0, hh)]), face=.3, near=.3); body = recess(car, body, e, .05, 'black'); blades(car, B, o, e.v, np.linspace(-hh + .06, hh - .05, 6), -hw * .86, hw * .86, both=False, w=.09, tilt=.022)
    # nose: main opening, corner ducts, bonnet outlets, slots over the wheels
    z, hw, hh = c['grille']; ci = Feature((TF, 0, z), (1, 0, .05), (0, 0, 1), SY([(0, -hh), (hw * .84, -hh), (hw * .97, -hh * .7), (hw, hh * .35), (hw * .88, hh * .9), (0, hh)] if not c.get('smile') else [(0, -hh), (hw * .70, -hh), (hw * .86, -hh * .7), (hw, hh * .75), (hw * .92, hh), (0, hh * .62)]), face=.05, near=.5); body = recess(car, body, ci, .10, 'mesh', 'black', (-1, 0, 0)); z, y, w, hh = c['duct']; si = Feature((TF - .1, y, z), (.90, .43, 0), (0, 0, 1), [(-w, -hh), (w * .6, -hh), (w * .9, -hh * .7), (w, hh * .9), (w * .8, hh), (-w * .5, hh * .55), (-w, hh * .1)], face=.1, near=.5); body = recess(car, body, si, .12, 'mesh', 'black', nz((-1, -.15, 0)))
    x, y, z, w, l = c['vent']; vn = nz(B.ray((x, y, 3), (0, 0, -1))[1]); vf = Feature((x, y, B.ray((x, y, 3), (0, 0, -1))[0][2]), vn * [1, 0, 1], (1, 0, 0), SY([(0, -l), (w * .8, -l * .92), (w, -l * .5), (w * .86, l * .8), (0, l)]) if y == 0 else [(-w, -l), (w * .8, -l * .8), (w, l * .5), (w * .3, l), (-w, l * .8)], face=.2, near=.15); body = recess(car, body, vf, .05, 'black', 'black', (-.5, 0, -1)); blades(car, B, vf.o, vf.v, (-l * .45, l * .25), y - w * .70, y + w * .70, both=y != 0, w=.038, tilt=.012); body = gills(car, body, B, FX + .12, c['gy'], 6, .044, .19)
    if 'flank' in c: fi = side(c['flank'], face=.1); body = recess(car, body, fi, .10, 'mesh', 'black', nz((-.55, -1, 0)))
    # lamps: glass cover, three beams and a light blade
    x, y, z = c['lamp']; h0 = B.ray((TF + .6, y, z + .30), (-.86, 0, -.36)); hn = nz(h0[1] + np.array([.2, 0, .1])); hl = Feature(h0[0], hn, (-.7, 0, .7), c['lens'], near=.15, face=.04); body = bucket(car, B, body, hl, .07, nz(-hn * .9), lip='black'); at = lambda u, v, d: (lambda q: q[0] - hn * d if q else None)(B.ray(hl.o + hl.u * u + hl.v * v + hn * .4, -hn))
    for u, v in c['beams']: q = at(u, v, .035); car.add('headlight', box((0, 0, 0), (.044, .030, .02), .007).xf(frame(nz([1, .1, .2]), [0, 0, 1]), q), True)
    car.add('drl', tube(spline([at(u, v, .010) for u, v in c['drl']], 4), .0062, 6), True)
    # tail: black panel with a light blade, mesh below
    z, hw, hh = c['tail']; tp = Feature((TR, 0, z), (-1, 0, .1), (0, 0, 1), SY([(0, -hh), (hw * .8, -hh), (hw, -hh * .2), (hw * .98, hh * .8), (hw * .8, hh), (0, hh * .9)]), face=.03, near=.6); body = recess(car, body, tp, .045, 'mesh', 'black', (1, 0, 0)); 
    for P in c['tails']: car.add('tail', tube(spline([B.ray((TR - 1, y, z), (1, 0, 0))[0] + [.004, 0, 0] for y, z in P], 5), .0125, 6), True)
    for y, z, r in c['pipes']: pipe(car, TR + .06, y, z, r, y > 0)
    body, G = shut(body, [side(c['door'], face=.1, near=.8)] + [groove((0, .8, 0), (0, 1, 0), (0, 0, 1), [(-a, b) for a, b in P], near=.4) for P in c['lines']]); car.add('gap', G, True); car.add('paint', body, True); inner(car, B, [(FX, Rf, af), (RX, Rr, ar)], (x0 - .02, c['bulk']), z0 - .02, [ci.dist, si.dist, tp.dist, lambda m: np.linalg.norm(m.P - h0[0], axis=1) - .21] + ([fi.dist] if 'flank' in c else [])); headliner(car, B, gl, x0 - .05, c['bulk'], z0 + .02)
    # aero
    gc = c['zs']; car.add('gap', box((0, 0, gc + .02), (TF - TR - .5, 2 * W - .45, .03))); flare(car, B, FX, Rf, af, .030, node='body'); flare(car, B, RX, Rr, ar, .036, node='body'); splitter(car, spec['xf'], gc, .085, W - .07, 'body', B=B); [canard(car, B, *q, node='body') for q in c['can']]; skirt(car, B, FX - af - .06, RX + ar + .04, gc + .005, .07, 'body'); car.add('carbon', box(((FX + RX) / 2, W - .13, gc + .05), (FX - RX - af - ar - .04, .10, .085), .02), True); diffuser(car, TR + .52, TR + .02, W - .24, gc + .005, gc + .15, 5); gtwing(car, *c['wing'], node='body')
    if 'scoop' in c: scoop(car, B, *c['scoop'], node='body')
    if 'fin' in c: sharkfin(car, B, *c['fin'])
    hook(car, (TF - .03, -W * .55, gc + .06), 'body'); mirror_set(car, B, c['mir'], .92)
    # cockpit: cage, seat, driver
    dx, dz, sx, fz = c['cab']; car.add('leather', box((dx, 0, dz), (.34, 2 * wb - .12, .17), .05), node='cabin'); cage(car, dx + .02, sx - .42, c['roof'][1] - .075, wt * .92, fz + .1, fz + .1); s = .34 if wt > .42 else .25; seat(car, sx, s, fz, .95, 'black'); car.add('leather', box((sx - .20, s, fz + .42), (.24, .40, .46), .09), node='cabin'); [car.add('leather', tube(spline([(sx - .16, s + k * .19, fz + .58), (sx + .10, s + k * .20, fz + .42), (dx - .30, s + k * .13, dz + .01)], 5), .042, 8), node='cabin') for k in (-1, 1)]
    hz = min(fz + .83, c['roof'][1] - .20); car.add('leather2', (lambda m: m if np.mean((m.N * m.P).sum(1)) > 0 else m.flip())(lathe([(.128 * math.sin(a), -.142 * math.cos(a)) for a in np.linspace(.25, math.pi, 13)], 20, 'z')).xf(None, (sx - .19, s, hz)), node='cabin'); a = np.linspace(-1.15, 1.15, 13); V = np.stack([np.stack([sx - .19 + np.cos(a) * r, s + np.sin(a) * r, np.full(13, hz + q)], 1) for q, r in ((-.035, .131), (.01, .134), (.052, .124))]); m = grid(V); m = m if m.N[6][0] > 0 else m.flip(); car.add('seal', m, node='cabin')
    S_ = lambda m: car.add('leather', m.xf(None, (dx - .30, s, dz + .02)), node='steering'); S_(tube([(0, .15 * math.cos(q), .11 * math.sin(q)) for q in np.linspace(0, TAU, 21)], .014, 6)); S_(box((0, 0, 0), (.03, .22, .10), .01))
    wy = (W - .165, W - .175); D = c['rim']; [wheel(car, f'wheel{k}', (FX if k[0] == 'F' else RX, wy[0 if k[0] == 'F' else 1] * (1 if k[1] == 'L' else -1), Rf if k[0] == 'F' else Rr), *((Rf, Rf * .80, .27) if k[0] == 'F' else (Rr, Rr * .80, .30)), 1 if k[1] == 'L' else -1, D, .195, 1 if k[0] == 'F' else -1) for k in ('FL', 'FR', 'RL', 'RR')]; return car, pivots(FX, RX, wy[0], wy[1], Rf, Rr, (dx - .30, s, dz + .02))
def strale():
    """Mid-engined wedge: short nose, cab forward, high flat tail."""
    f, r = 2.28, -2.27; return racer(dict(FX=1.36, RX=-1.30, TF=f, TR=r, Rf=.340, Rr=.355, W=.985, inb=.62, end_c=(.36, .44), nseg=[4, 8, 8, 4, 8, 8, 8], cowl=(1.10, .800), roof=(.18, 1.085), wb=.635, wt=.50, bulk=-.62,
        keys=[({-2.25: .80, -1.3: .92, -.5: .84, .6: .86, 1.36: .88, 2.25: .76}, {-2.25: .30, -1.9: .18, -1.3: .11, 1.4: .10, 2.25: .11}),
              ({-2.2: .91, -1.3: .985, -.6: .885, .4: .90, 1.36: .955, 1.9: .91, 2.25: .82}, {-2.25: .42, -1.5: .30, -.4: .24, 1.4: .24, 2.25: .21}),
              ({-2.2: .92, -1.7: .975, -1.3: .99, -.6: .90, .3: .89, 1.36: .965, 1.8: .92, 2.25: .80}, {-2.25: .66, -1.3: .62, -.4: .52, .6: .46, 1.36: .50, 2.25: .33}),
              ({-2.2: .86, -1.3: .91, -.7: .86, 0: .84, .7: .845, 1.36: .85, 1.8: .80, 2.25: .70}, {-2.25: .86, -1.8: .91, -1.3: .915, -.7: .87, 0: .82, .6: .785, 1.0: .775, 1.36: .765, 1.7: .665, 2.0: .555, 2.25: .43}),
              ({-2.2: .80, -1.3: .85, -.7: .81, 0: .80, .7: .79, 1.1: .77, 1.36: .745, 1.8: .70, 2.25: .62}, {-2.25: .875, -1.8: .925, -1.3: .93, -.7: .885, 0: .845, .6: .815, 1.0: .79, 1.36: .775, 1.7: .675, 2.0: .56, 2.25: .435}),
              ({-2.2: .55, -1.8: .60, -1.3: .68, -.8: .72, -.3: .73, .3: .735, .7: .72, 1.1: .68, 1.36: .56, 2.2: .5}, {-2.25: .885, -1.8: .92, -1.3: .935, -.8: .945, -.3: .955, .2: .92, .6: .855, 1.0: .795, 1.36: .725, 1.7: .635, 2.0: .535, 2.25: .425}),
              ({-2.2: .3, -1.3: .40, -.8: .46, -.3: .50, .2: .51, .6: .52, 1.0: .46, 1.36: .34, 2.2: .3}, {-2.25: .89, -1.8: .925, -1.3: .97, -.8: 1.035, -.3: 1.075, .1: 1.06, .45: .985, .8: .885, 1.1: .795, 1.36: .725, 1.7: .635, 2.0: .535, 2.25: .425}),
              ({-3: 0, 3: 0}, {-2.25: .895, -1.8: .93, -1.3: .985, -.8: 1.06, -.3: 1.11, .1: 1.10, .45: 1.02, .8: .91, 1.12: .80, 1.36: .73, 1.7: .64, 2.0: .54, 2.25: .43})],
        xf=lambda y, z: f - .52 * np.abs(y / .92) ** 2.0 - 1.1 * np.clip(z - .36, 0, 1) ** 1.4 - .4 * np.clip(.24 - z, 0, 1), xr=lambda y, z: r + .16 * np.abs(y / .97) ** 3 + .34 * np.clip(.84 - z, 0, 1) ** 1.1 + .3 * np.clip(.36 - z, 0, 1),
        sw=[(.84, .872), (.66, .928), (.35, 1.00), (.02, 1.045), (-.28, 1.035), (-.58, .955), (-.60, .915), (-.50, .885), (0, .866), (.6, .850)], slats=((-1.0, 0, 1.03), (.97, 0, .16), .42, .42), grille=(.235, .46, .065), duct=(.30, .66, .17, .105), vent=(1.66, .24, 0, .13, .11), gy=.79, flank=[(-.70, .80), (-.52, .66), (-.60, .44), (-.76, .34), (-.88, .40), (-.88, .62), (-.84, .79)],
        lamp=(1.95, .66, .55), lens=[(-.17, -.055), (-.02, -.030), (.13, -.040), (.17, .015), (.16, .075), (.05, .035), (-.08, .022), (-.18, -.015)], beams=[(-.07, -.012), (.015, .0), (.09, .012)], drl=[(-.15, -.045), (-.02, -.018), (.10, -.026), (.145, .018), (.145, .062)], tail=(.70, .86, .115), tails=[[(.30, .755), (.60, .765), (.84, .775)], [(.84, .775), (.80, .69), (.62, .665)]], pipes=[(0, .56, .062), (.15, .56, .062)],
        door=[(.92, .81), (.96, .66), (.92, .40), (.80, .24), (.62, .19), (-.26, .19), (-.42, .26), (-.50, .44), (-.52, .60), (-.62, .84), (-.62, .97), (-.36, 1.06), (0, 1.09), (.4, 1.02), (.75, .925)], lines=[[(1.74, .10), (1.76, .34), (1.80, .52), (1.86, .62)], [(-1.68, .12), (-1.72, .45), (-1.78, .70), (-1.86, .88)]],
        zs=.125, can=((1.2, .27, .33, 28, 54), (1.2, .37, .44, 30, 54)), wing=(1.84, .33, (-2.12, 1.235), (-1.72, .92), .46), scoop=(.02, -.46, .30, .075), mir=(.86, .80, .87), cab=(.70, .72, .10, .14), rim=dict(kind='twin', n=5, dish=.045)))
def ardito():
    """Front-engined GT: long bonnet, cab set back, fastback tail."""
    f, r = 2.32, -2.28; return racer(dict(FX=1.42, RX=-1.30, TF=f, TR=r, Rf=.340, Rr=.350, W=.98, end_c=(.40, .50), nseg=[4, 8, 8, 6, 8, 8, 8], cowl=(.42, .925), roof=(-.30, 1.215), wb=.70, wt=.52, bulk=-1.30,
        keys=[({-2.25: .76, -1.3: .90, -.5: .84, .6: .84, 1.42: .88, 2.3: .74}, {-2.25: .28, -1.9: .18, -1.3: .13, 1.4: .11, 2.3: .12}),
              ({-2.2: .87, -1.3: .975, -.6: .88, .4: .87, 1.42: .945, 1.95: .90, 2.3: .82}, {-2.25: .42, -1.4: .32, -.4: .27, 1.4: .27, 2.3: .25}),
              ({-2.2: .885, -1.7: .965, -1.3: .985, -.6: .90, .2: .875, .7: .885, 1.42: .96, 1.9: .915, 2.3: .82}, {-2.25: .66, -1.3: .62, -.4: .56, .6: .54, 1.42: .58, 2.3: .48}),
              ({-2.2: .80, -1.8: .85, -1.3: .885, -.7: .845, 0: .82, .6: .81, 1.42: .83, 1.9: .77, 2.3: .68}, {-2.25: .86, -1.8: .915, -1.3: .935, -.7: .915, 0: .895, .6: .875, 1.0: .865, 1.42: .855, 1.8: .775, 2.1: .69, 2.3: .61}),
              ({-2.2: .72, -1.8: .76, -1.3: .79, -.7: .775, 0: .765, .5: .755, 1.0: .73, 1.42: .72, 1.9: .67, 2.3: .60}, {-2.25: .875, -1.8: .935, -1.3: .965, -.7: .945, 0: .925, .5: .90, 1.0: .88, 1.42: .865, 1.8: .785, 2.1: .695, 2.3: .615}),
              ({-2.2: .52, -1.7: .58, -1.2: .66, -.7: .70, -.2: .705, .2: .70, .5: .62, 1.0: .50, 1.42: .47, 2.3: .42}, {-2.25: .885, -1.8: .945, -1.4: 1.00, -1.0: 1.04, -.6: 1.055, -.2: 1.035, .15: .975, .5: .915, 1.0: .885, 1.42: .845, 1.8: .775, 2.1: .69, 2.3: .61}),
              ({-2.2: .30, -1.7: .38, -1.2: .46, -.7: .52, -.3: .535, .05: .53, .4: .46, 1.0: .30, 2.3: .26}, {-2.25: .89, -1.8: .965, -1.4: 1.065, -1.0: 1.145, -.6: 1.19, -.3: 1.19, 0: 1.10, .3: .985, .5: .93, 1.0: .895, 1.42: .855, 1.8: .785, 2.1: .695, 2.3: .612}),
              ({-3: 0, 3: 0}, {-2.25: .895, -1.8: .975, -1.4: 1.085, -1.0: 1.175, -.6: 1.225, -.3: 1.23, 0: 1.145, .3: 1.02, .52: .935, 1.0: .91, 1.42: .87, 1.8: .795, 2.1: .70, 2.3: .615})],
        xf=lambda y, z: f - .42 * np.abs(y / .90) ** 2.3 - 1.3 * np.clip(z - .56, 0, 1) ** 1.5 - .4 * np.clip(.28 - z, 0, 1), xr=lambda y, z: r + .20 * np.abs(y / .95) ** 2.8 + .30 * np.clip(.86 - z, 0, 1) ** 1.1 + .35 * np.clip(.38 - z, 0, 1),
        sw=[(.26, .950), (.02, 1.055), (-.24, 1.135), (-.60, 1.155), (-.95, 1.105), (-1.22, 1.01), (-1.26, .975), (-1.10, .965), (-.6, .955), (0, .938)], rw=((-1.62, 1.035), (-1.02, 1.175), .46, .42), grille=(.365, .60, .145), smile=False, duct=(.33, .72, .10, .12), vent=(1.18, .27, 0, .15, .15), gy=.76, flank=[(.92, .72), (.80, .70), (.70, .52), (.74, .36), (.84, .34), (.90, .50)],
        lamp=(1.95, .66, .64), lens=[(-.13, -.10), (.02, -.09), (.13, -.03), (.16, .06), (.12, .12), (.02, .06), (-.10, .01), (-.15, -.05)], beams=[(-.07, -.045), (.01, -.022), (.08, .025)], drl=[(-.125, -.085), (.02, -.078), (.115, -.025), (.145, .055), (.118, .10)], tail=(.72, .80, .085), tails=[[(.40, .745), (.62, .755), (.80, .765)], [(.40, .70), (.62, .70), (.80, .725)]], pipes=[(.46, .36, .056), (.60, .36, .056)],
        door=[(.33, .915), (.40, .74), (.40, .44), (.30, .27), (.12, .21), (-.74, .21), (-.88, .28), (-.95, .46), (-.98, .66), (-1.12, .86), (-1.22, .975), (-1.05, 1.12), (-.62, 1.19), (-.2, 1.165), (.08, 1.06)], lines=[[(1.82, .11), (1.84, .44), (1.88, .64), (1.94, .74)], [(-1.70, .14), (-1.74, .50), (-1.80, .76), (-1.88, .90)]],
        zs=.130, can=((1.3, .40, .47, 30, 57), (1.3, .52, .60, 32, 57)), wing=(1.80, .32, (-2.18, 1.30), (-1.86, .945), .44), mir=(.20, .80, .985), cab=(.02, .84, -.62, .17), rim=dict(kind='ten', n=10, dish=.045)))
def zefiro():
    """Closed prototype: high wings, low nose, narrow cockpit and a fin."""
    f, r = 2.40, -2.38; return racer(dict(FX=1.50, RX=-1.45, TF=f, TR=r, Rf=.345, Rr=.355, W=.995, end_c=(.24, .50), deep=.25, inb=.72, nseg=[4, 7, 8, 8, 8, 9, 9], cowl=(.98, .690), roof=(.16, 1.005), wb=.50, wt=.36, bulk=-.80, kf=.04,
        keys=[({-2.35: .84, -1.45: .92, 0: .84, 1.5: .90, 2.35: .82}, {-2.35: .26, -1.9: .16, -1.4: .10, 1.5: .09, 2.35: .10}),
              ({-2.35: .95, -1.45: .985, -.3: .93, .4: .93, 1.5: .97, 2.35: .90}, {-2.35: .40, -1.45: .28, 0: .22, 1.5: .24, 2.35: .18}),
              ({-2.35: .96, -1.45: .995, -.5: .95, .3: .93, 1.5: .985, 2.35: .90}, {-2.35: .60, -1.45: .56, 0: .40, .6: .40, 1.5: .52, 2.35: .28}),
              ({-2.35: .92, -1.45: .93, -.5: .90, .3: .88, 1.5: .915, 2.35: .82}, {-2.35: .74, -1.9: .80, -1.45: .815, -.8: .72, -.1: .59, .6: .58, 1.1: .69, 1.5: .755, 1.85: .69, 2.15: .52, 2.35: .36}),
              ({-2.35: .70, -1.45: .69, -.5: .72, .3: .72, 1.5: .66, 2.35: .62}, {-2.35: .755, -1.9: .825, -1.45: .845, -.8: .76, -.1: .63, .6: .61, 1.1: .715, 1.5: .785, 1.85: .715, 2.15: .535, 2.35: .365}),
              ({-2.35: .46, -1.45: .47, -.6: .53, .2: .55, .8: .53, 1.5: .44, 2.35: .42}, {-2.35: .73, -1.9: .745, -1.45: .745, -.8: .72, -.1: .70, .5: .66, 1.0: .60, 1.5: .535, 1.9: .465, 2.35: .345}),
              ({-2.35: .18, -1.6: .22, -.9: .31, -.3: .38, .2: .395, .6: .38, 1.0: .32, 1.5: .24, 2.35: .20}, {-2.35: .735, -1.9: .77, -1.45: .83, -.9: .92, -.3: .985, .15: .965, .5: .865, .8: .745, 1.05: .645, 1.5: .54, 1.9: .465, 2.35: .345}),
              ({-3: 0, 3: 0}, {-2.35: .74, -1.9: .785, -1.45: .86, -.9: .965, -.3: 1.035, .1: 1.03, .45: .935, .75: .80, 1.0: .685, 1.5: .55, 1.9: .47, 2.35: .35})],
        xf=lambda y, z: f - .34 * np.abs(y / .92) ** 2.6 - .9 * np.clip(z - .32, 0, 1) ** 1.4 - .3 * np.clip(.20 - z, 0, 1), xr=lambda y, z: r + .10 * np.abs(y / .97) ** 3 + .30 * np.clip(.74 - z, 0, 1) ** 1.1 + .25 * np.clip(.34 - z, 0, 1),
        sw=[(.68, .770), (.45, .850), (.18, .925), (-.12, .950), (-.42, .925), (-.62, .865), (-.58, .815), (-.3, .775), (.1, .752), (.45, .745)], slats=((-1.22, 0, .905), (.985, 0, .17), .20, .32), grille=(.215, .42, .055), duct=(.245, .72, .12, .075), vent=(1.92, .30, 0, .12, .10), gy=.79, flank=[(-.30, .56), (-.10, .52), (-.06, .36), (-.20, .26), (-.62, .26), (-.72, .36), (-.66, .58)],
        lamp=(2.0, .80, .52), lens=[(-.085, -.13), (.05, -.13), (.085, -.06), (.085, .09), (.05, .14), (-.04, .13), (-.075, .05)], beams=[(-.015, -.075), (.0, .0), (.005, .075)], drl=[(-.070, -.10), (-.062, -.02), (-.055, .05), (-.022, .115), (.045, .122)], tail=(.60, .90, .09), tails=[[(.62, .64), (.76, .65), (.90, .66)], [(.90, .66), (.91, .60), (.88, .55)]], pipes=[(.0, .52, .060)],
        door=[(.72, .71), (.74, .62), (.66, .44), (.50, .30), (.02, .26), (-.03, .40), (-.08, .56), (-.36, .66), (-.62, .76), (-.68, .87), (-.45, .97), (-.1, 1.0), (.25, .95), (.5, .86)], lines=[[(1.90, .10), (1.92, .30), (1.95, .48), (2.0, .60)], [(-1.86, .12), (-1.90, .45), (-1.95, .80)]],
        zs=.112, can=((1.35, .22, .28, 26, 52),), wing=(1.86, .30, (-2.30, 1.06), (-1.98, .775), .30), fin=(-.55, -2.10, .10), mir=(.86, .80, .74), cab=(.62, .60, .02, .11), rim=dict(kind='turbine', n=9, dish=.03)))
CARS = dict(strale=strale, ardito=ardito, zefiro=zefiro, serano=serano, vento=vento, classica=classica, wheels=wheels)
if __name__ == '__main__':
    for n in which:
        car, piv = CARS[n](); fo = car.hull.folds() if car.hull else np.zeros((0, 3)); print(n, 'folds', len(fo), fo[::max(1, len(fo) // 8)].round(2).tolist()); g = Glb(); car.export(g, '', piv); g.save(f'{OUT}/{n}_raw.glb'); print(n, car.tris())
