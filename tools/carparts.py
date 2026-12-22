"""Parts shared by all cars: panel work, lamps, wheels, brakes, cabin."""
from carlib import *
def shut(body, feats, w=.0045, depth=.022):
    """Cuts a real gap along each outline (Feature or (Feature, polyline))."""
    W = M()
    for ft in feats:
        f = ft.dist if isinstance(ft, Feature) else ft; body = body.refine(np.abs(f(body)) < .012); a, b, _ = body.split(f(body)); body = a + b; _, body, E = body.split(np.minimum(np.abs(f(body)), .04) - w / 2)
        if E is not None: W = W + walls(E, depth, facing=-1)
    return body, W
def groove(o, n, up, pts, rn=8, near=.6, face=.05, sharp=False):
    """Open panel line as a distance function."""
    ft = Feature(o, n, up, pts, 1, True, near, face); L = np.asarray(pts, float) if sharp else spline(pts, rn)
    def f(m): q = ft.uv(m.P); d = line_d(q, L); ok = (m.N @ ft.n > ft.face) & (np.abs((m.P - ft.o) @ ft.n) < ft.near); return np.where(ok, d, 1.)
    return f
def tyre(R, rim, w):
    """Tyre with shoulder blocks and tread grooves. Axle along y, centred."""
    h = w / 2; s = R - rim; prof = [(rim - .012, h * .74), (rim, h * .86), (rim + s * .18, h * .97), (rim + s * .45, h * 1.02), (rim + s * .7, h * .985), (R - .012, h * .9), (R - .003, h * .8)]; gr = []
    for c in (.62, .22): gr += [(R, h * (c + .055)), (R - .008, h * (c + .04)), (R - .008, h * (c - .04)), (R, h * (c - .055))]
    half = prof + gr; full = half + [(r, -y) for r, y in half[::-1]]; m = lathe(full, 56, crease=50); return m if (m.N[0] @ (m.P[0] * [1, 0, 1])) > -1 and np.mean((m.N * (m.P * [1, 0, 1])).sum(1)) > 0 else m.flip()
def wheel(car, name, pos, R, rim, w, side, design, disc=.18, cal=0.):
    """side = +1 for the left. Builds the wheel (spins), and the brake (does not)."""
    h = w / 2; A = lambda mat, m: car.add(mat, (m if side > 0 else m.mirror()).xf(None, pos), node=name); A('tyre', tyre(R, rim, w)); ro = h * .80
    lip = lathe([(rim + .004, h * .86), (rim - .004, h * .885), (rim - .014, h * .86), (rim - .02, h * .72), (rim - .032, h * .55), (rim - .036, -h * .5), (rim - .02, -h * .72), (rim + .002, -h * .84)], 56, crease=60); lip = lip if np.mean((lip.N * (lip.P * [1, 0, 1])).sum(1)) < 0 else lip.flip(); A('rim', lip); back = lathe([(rim + .0, -h * .84), (rim - .024, -h * .6), (rim - .04, h * .5), (rim - .03, h * .7)], 40); back = back if np.mean((back.N * (back.P * [1, 0, 1])).sum(1)) > 0 else back.flip(); A('black', back)
    C = lambda mat, m: car.add(mat, (m if side > 0 else m.mirror()).xf(None, pos), node=name.replace('wheel', 'spokes')); spokes(C, design, R, rim, w)
    # drilled brake disc
    yd = h * .1; D = lathe([(.075, yd), (.08, yd + .012), (disc, yd + .012), (disc + .002, yd), (disc, yd - .012), (.08, yd - .012)], 48); D = D if np.mean((D.N * (D.P - [0, yd, 0])).sum(1)) > 0 else D.flip(); A('disc', D); hat = lathe([(.08, yd + .012), (.074, yd + .03), (0, yd + .032)], 24); A('steel', hat if hat.N[-1][1] > 0 else hat.flip())
    a = np.linspace(-.62, .62, 12) + (math.pi if cal < 0 else 0) + .25; prof = [(disc - .062, yd + .02), (disc - .058, yd + .046), (disc - .01, yd + .052), (disc + .018, yd + .044), (disc + .024, yd + .01), (disc + .02, yd - .03)]; G = np.stack([np.stack([np.cos(a) * r, np.full(12, y), np.sin(a) * r], -1) for r, y in prof], 1); m = grid(G); m = m if np.mean(m.N[:, 1]) > 0 else m.flip(); ends = M()
    for e in (0, -1): P = G[e]; q = np.vstack([P, P.mean(0)]); T = [[i, i + 1, len(P)] for i in range(len(P) - 1)]; t = M(q, np.zeros_like(q), T).flatn(); ends = ends + t + t.flip()
    cc = (m + ends); car.add('caliper', (cc if side > 0 else cc.mirror()).xf(None, pos), node=name.replace('wheel', 'brake'))
def spokes(A, design, R, rim, w):
    h = w / 2; ro = h * .80; kind = design['kind']; n = design['n']; hub = design.get('hub', .068); dish = design.get('dish', .03); sp = M()
    def spoke(a0, a1, r0, r1, w0, w1, th, y0, y1, bow=.0):
        k = 9; t = np.linspace(0, 1, k); a = a0 + (a1 - a0) * t; r = r0 + (r1 - r0) * t; y = y0 + (y1 - y0) * t + bow * np.sin(t * math.pi); W = (w0 + (w1 - w0) * t ** .8) / 2; c = np.stack([np.cos(a) * r, y, np.sin(a) * r], 1); tn = nz(np.gradient(c, axis=0)); sd = nz(np.cross(tn, [0, 1., 0])); up = np.cross(sd, tn); up = np.where((up @ [0, 1, 0])[:, None] < 0, -up, up)
        sec = [(-1, -th, 0), (-1, -.005, 0), (-.8, 0, 0), (.8, 0, 0), (1, -.005, 0), (1, -th, 0)]; G = np.stack([c + sd * (W * q[0])[:, None] + up * q[1] for q in sec], 1); m = grid(np.repeat(G, 1, 1)).flatn(); fn = m.N; return m if np.mean((fn * up.mean(0)).sum(1)) > 0 else m.flip()
    for i in range(n):
        a = i / n * TAU
        if kind == 'Y': sp = sp + spoke(a, a, hub * .7, rim * .56, .036, .034, .03, ro - dish, ro - .012, .004) + spoke(a, a + .27 * 7 / n, rim * .53, rim - .014, .03, .020, .026, ro - .013, ro + .002) + spoke(a, a - .27 * 7 / n, rim * .53, rim - .014, .03, .020, .026, ro - .013, ro + .002)
        elif kind == 'twin': sp = sp + spoke(a - .05, a - .10, hub * .7, rim - .014, .022, .022, .028, ro - dish, ro, .006) + spoke(a + .05, a + .10, hub * .7, rim - .014, .022, .022, .028, ro - dish, ro, .006)
        elif kind == 'turbine': sp = sp + spoke(a, a + .42, hub * .7, rim - .014, .026, .038, .026, ro - dish, ro, .006)
        elif kind == 'star': sp = sp + spoke(a, a, hub * .7, rim - .014, .080, .046, .032, ro - dish, ro - .004, .008)
        elif kind == 'mesh': sp = sp + spoke(a, a + .30, hub * .7, rim - .014, .015, .013, .02, ro - dish, ro, .004) + spoke(a, a - .30, hub * .7, rim - .014, .015, .013, .02, ro - dish - .004, ro - .004, .004)
        elif kind == 'fuchs': sp = sp + spoke(a, a, hub * .6, rim - .03, .050, .085, .03, ro - .02, ro - .006, .008)
        else: sp = sp + spoke(a, a, hub * .7, rim - .014, .045, .032, .03, ro - dish, ro, .004)
    A('rim', sp); yb = ro - dish; c0 = lathe([(hub, yb - .04), (hub, yb - .004), (hub - .008, yb + .003), (.034, yb + .004), (.032, yb + .012), (.028, yb + .015), (0, yb + .016)], 28); c0 = c0 if c0.N[-1][1] > 0 else c0.flip(); A('rim', c0); em = lathe([(.022, yb + .0162), (0, yb + .0168)], 20); A('badge', em if em.N[-1][1] > 0 else em.flip())
    for i in range(5): a = i / 5 * TAU + .3; b = lathe([(.0085, 0), (.0085, .012), (.005, .015), (0, .015)], 8); b = b if b.N[-1][1] > 0 else b.flip(); A('chrome', b.xf(None, (math.cos(a) * hub * .72, yb - .004, math.sin(a) * hub * .72)))
def rounded(w, h, r, k=5):
    P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)): P += [(cx + r * math.cos(math.radians(a0 + 90 * i / k)), cy + r * math.sin(math.radians(a0 + 90 * i / k))) for i in range(k + 1)]
    return P
def seat(car, x, y, z, s=1., mat='leather', node='cabin'):
    A = lambda mt, m, R=None, t=(0, 0, 0): car.add(mt, m.xf(R, np.array(t) * s, s).xf(None, (x, y, z)), node=node); rec = math.radians(18); Ry = np.array([[math.cos(rec), 0, -math.sin(rec)], [0, 1, 0], [math.sin(rec), 0, math.cos(rec)]]); A(mat, box((0, 0, 0), (.46, .34, .12), .045), None, (0, 0, .06)); [A(mat, box((0, 0, 0), (.46, .10, .17), .045), None, (0, k * .205, .08)) for k in (-1, 1)]
    A('leather2', box((0, 0, 0), (.11, .32, .54), .045), Ry, (-.31, 0, .38)); [A(mat, box((0, 0, 0), (.17, .10, .50), .045), Ry, (-.28, k * .195, .36)) for k in (-1, 1)]; A(mat, box((0, 0, 0), (.10, .30, .20), .045), Ry, (-.425, 0, .73)); A('black', box((0, 0, 0), (.42, .36, .06), .02), None, (0, 0, -.02))
def cabin(car, c):
    """Dashboard, binnacle, wheel, seats, console, floor. c: dict of positions."""
    A = lambda mt, m, node='cabin': car.add(mt, m, node=node); xd, w, zt = c['dash'], c['w'], c['top']; k = 26; y = np.linspace(-w, w, k)
    prof = np.array([(.34, -.03), (.25, -.005), (.15, .012), (.05, .008), (.01, -.02), (.0, -.06), (.03, -.12), (.035, -.2), (.10, -.30), (.16, -.42)]); G = np.stack([np.stack([xd + px - .05 * (np.abs(y) / w) ** 3 * 0, y, zt + pz - .018 * (np.abs(y) / w) ** 2 * np.ones(k)], -1) for px, pz in spline(prof, 3)]); m = grid(G); A('leather', m if m.N[k // 2][2] > 0 else m.flip()); A('leather2', box((xd + .028, 0, zt - .145), (.03, w * 1.86, .075), .012)); A('trim', box((xd + .012, 0, zt - .108), (.03, w * 1.84, .008), .003))
    ys = c['ys']; b = xd - .015
    # instruments: hooded binnacle, live screen
    A('leather', grid(np.stack([np.stack([b + .16 - s_ * .20 * np.ones(20), ys + .19 * np.cos(a) , zt - .055 + .085 * np.sin(a) + .006 * s_], -1) for s_ in np.linspace(0, 1, 6) for a in [np.linspace(-.25, math.pi + .25, 20)]]))); A('leather', grid(np.stack([np.stack([b + .16 - s_ * .20 * np.ones(20), ys + .19 * np.cos(a) , zt - .055 + .085 * np.sin(a) + .006 * s_], -1) for s_ in np.linspace(0, 1, 6) for a in [np.linspace(-.25, math.pi + .25, 20)]])).flip())
    q = lambda cx, cy, cz, ww, hh, tilt, mt: A(mt, M([[cx, cy + ww / 2, cz - hh / 2], [cx, cy - ww / 2, cz - hh / 2], [cx + tilt, cy - ww / 2, cz + hh / 2], [cx + tilt, cy + ww / 2, cz + hh / 2]], np.tile(nz([-hh, 0, tilt]), (4, 1)), [[0, 1, 2], [0, 2, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]])); q(b + .02, ys, zt - .035, .34, .12, .004, 'gauges'); A('black', box((b + .045, ys, zt - .04), (.03, .37, .15), .01)); q(xd - .012, 0, zt - .035, .26, .125, .004, 'nav'); A('black', box((xd + .004, 0, zt - .035), (.022, .275, .14), .008))
    for k2 in (-1, 1):
        for y0 in (.62, .17): v = lathe([(.042, 0), (.042, .012), (.034, .016), (.03, .006), (0, .004)], 20, 'x'); A('trim', v.xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (xd - .004, k2 * y0 * w / .68, zt - .185))); 
    # steering wheel is its own node so it can turn: rim in the y/z plane, tilted later in the game
    R = .178; t = np.linspace(0, TAU, 45); p = np.stack([0 * t, R * np.cos(t), np.where(np.sin(t) < -.82, -.82 * R - .0 * t, R * np.sin(t))], 1); S = lambda mt, m: car.add(mt, m.xf(None, c['wheel']), node='steering'); S('leather', tube(p, .0155, 10)); hb = lathe([(.058, .0), (.055, .022), (.04, .03), (0, .032)], 24, 'x'); hb = hb.xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]]); S('leather2', hb); S('badge', lathe([(.02, .0325), (0, .034)], 16, 'x').xf([[-1, 0, 0], [0, 1, 0], [0, 0, -1]]))
    for a in (0, math.pi, -math.pi / 2): d = np.array([0, math.cos(a), math.sin(a)]); r1 = .17 if a >= 0 else .14; S('trim', box((-.006, *(d[1:] * (r1 + .04) / 2)), (.012, *(np.abs(d[1:]) * (r1 - .04) + (1 - np.abs(d[1:])) * .034)), .004))
    for k2 in (-1, 1): S('black', box((.028, k2 * .115, .03), (.006, .035, .10), .003))
    A('black', tube([np.array(c['wheel']) + [.01, 0, 0], np.array(c['wheel']) + [.22, 0, -.06]], .032, 10)); xs = c['seat']; [seat(car, xs, k2 * abs(ys), c['floor'] + .10, c.get('ss', 1.)) for k2 in (-1, 1)]
    A('leather', box((xs + .18, 0, c['floor'] + .16), (1.15, .19, .30), .035)); A('trim', box((xs + .28, 0, c['floor'] + .312), (.55, .13, .012), .004)); A('black', box((xs + .42, 0, c['floor'] + .36), (.035, .035, .10), .012)); A('trim', lathe([(0, .0), (.022, .008), (.026, .028), (.018, .044), (0, .048)], 16, 'z').xf(None, (xs + .42, 0, c['floor'] + .40)))
    A('carpet', box((xs + .25, 0, c['floor'] - .02), (2.0, w * 2, .04))); [A('leather', box((xs + .22, k2 * (w - .02), c['floor'] + .30), (1.25, .07, .50), .03)) for k2 in (-1, 1)]; [A('trim', box((xs + .32, k2 * (w - .06), c['floor'] + .44), (.42, .035, .035), .012)) for k2 in (-1, 1)]; A('leather', box((xs - .55, 0, c['floor'] + .28), (.10, w * 1.9, .62), .04)); q(xs + .62, 0, zt + c.get('mir', .21), .19, .045, .01, 'mirror'); A('black', box((xs + .632, 0, zt + c.get('mir', .21)), (.02, .205, .058), .008))
def bucket(car, B, body, ft, depth, dirn, mat='lampbowl', lip='paint', taper=.0):
    """Lamp: glass cover flush with the body over an open bowl."""
    body = lens(car, body, ft, .003, lip); g, _, E = B.mesh.cutout(ft, 2); b = walls(E, depth, dirn, facing=-1); car.add(mat, b + b.flip(), True); car.add(mat, M(g.P + np.asarray(dirn) * depth, np.tile(-np.asarray(dirn), (len(g.P), 1)), g.T, g.U), True); return body
def inner(car, B, wells, cab, z, feats):
    """Dark shell under the skin, so gaps and openings never show daylight."""
    m = B.mesh.offset(-.024); _, m, _ = m.split(np.minimum.reduce([np.hypot(m.P[:, 0] - x, m.P[:, 2] - zz) - r + .013 for x, zz, r in wells])); _, m, _ = m.split(np.where((m.P[:, 0] < cab[0]) & (m.P[:, 0] > cab[1]), z - m.P[:, 2], .1)); _, m, _ = m.split(np.minimum.reduce([f(m) for f in feats])); car.add('gap', m, True)
def louvres(car, B, o, up, vs, w, mat='blacktrim', r=.0065, dz=-.004):
    for v in vs:
        q = np.asarray(o) + np.asarray(up) * v; y = np.linspace(-w, w, 25); P = [B.ray((q[0], abs(yy), 2), (0, 0, -1)) for yy in y]; car.add(mat, tube([(p[0][0], yy, p[0][2] + dz) for p, yy in zip(P, y)], r, 6))
def pivots(FX, RX, yf, yr, zf, zr, wheel):
    p = {f'{a}{k}': (FX if k[0] == 'F' else RX, (yf if k[0] == 'F' else yr) * (1 if k[1] == 'L' else -1), zf if k[0] == 'F' else zr) for k in ('FL', 'FR', 'RL', 'RR') for a in ('wheel', 'brake', 'spokes')}; p['steering'] = wheel; return p
def pipe(car, x, y, z, r=.047, both=True, mat='chrome'):
    R = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]]; k = r / .047; m = lathe([(.040 * k, -.10), (.040 * k, 0), (.044 * k, .012), (.047 * k, .010), (.047 * k, -.02), (.047 * k, -.12)], 26, 'x').xf(R, (x, y, z)); car.add(mat, m + m.flip(), both); car.add('gap', lathe([(.04 * k, .08), (0, .08)], 20, 'x').xf(R, (x, y, z)), both)
def ell(a, b, n=17): return [(a * math.cos(t), b * math.sin(t)) for t in np.linspace(0, TAU, n)[:-1]]
def lens(car, body, ft, proud=.002, lip='black'):
    g, body, E = body.cutout(ft, 2); car.add(lip, walls(E, .05), True); car.add('lens', g.offset(proud), True); return body
