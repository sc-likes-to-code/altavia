"""Draws the ALTAVIA wordmark from Barlow Condensed Bold (OFL), with a mountain road cut through the letters.
Prints the svg used by the opening. usage: python3 tools/wordmark.py > src/ui/word.svg"""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
F = TTFont('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff'); G = F.getGlyphSet(); C = F.getBestCmap()
K = {'AL': 0, 'LT': -34, 'TA': -38, 'AV': -34, 'VI': 0, 'IA': 0}; x = 0; W = 'ALTAVIA'; out = []; H = 700
for i, ch in enumerate(W):
    g = G[C[ord(ch)]]; p = SVGPathPen(G, ntos=lambda v: f'{v:.0f}'); g.draw(TransformPen(p, (1, 0, 0, -1, x, H))); out.append(p.getCommands()); x += g.width + K.get(W[i:i + 2], 0)
P = [(-90, 664), (340, 606), (820, 494), (1300, 396), (1740, 372), (2110, 440), (2480, 330), (2760, 60), (2860, -160)]  # the way the road climbs


def spline(t):
    n = len(P) - 1; i = min(int(t * n), n - 1); u = t * n - i; q = [P[max(0, min(n, i + k))] for k in (-1, 0, 1, 2)]
    return [0.5 * (2 * q[1][a] + (q[2][a] - q[0][a]) * u + (2 * q[0][a] - 5 * q[1][a] + 4 * q[2][a] - q[3][a]) * u * u + (3 * q[1][a] - q[0][a] - 3 * q[2][a] + q[3][a]) * u ** 3) for a in (0, 1)]


def edge(t, k):
    a, b = spline(max(0, t - .004)), spline(min(1, t + .004)); dx, dy = b[0] - a[0], b[1] - a[1]; n = (dx * dx + dy * dy) ** .5; c = spline(t); w = wide(t) * k
    return c[0] - dy / n * w, c[1] + dx / n * w


def wide(t): return 50 * (1 - t) ** 1.15 + 9
def strip(a, b, k, n): return 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in [edge(a + (b - a) * i / n, k) for i in range(n + 1)] + [edge(b - (b - a) * i / n, -k) for i in range(n + 1)]) + 'z'


road = strip(0, 1, 1, 44); dash = ''; t = .035
while t < .93: L = .034 * (1 - t) + .008; dash += strip(t, t + L, .13, 3); t += L * 1.75
print(f'<svg class="wm" viewBox="0 -10 {x:.0f} 720" role="img" aria-label="ALTAVIA"><defs><mask id="wmk" maskUnits="userSpaceOnUse" x="-100" y="-100" width="{x + 200:.0f}" height="900"><path fill="#fff" d="M-100-100h{x + 200:.0f}v900H-100z"/><path class="wmr" fill="#000" d="{road}"/></mask></defs><g mask="url(#wmk)">' + ''.join(f'<path style="--i:{i}" d="{d}"/>' for i, d in enumerate(out)) + f'</g><path class="wmd" fill="#ffcf33" d="{dash}"/></svg>')
