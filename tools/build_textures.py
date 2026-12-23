"""Turns CC0 Poly Haven sources into the game's textures.
Normal maps carry roughness in the blue channel (normal z is rebuilt in the shader)."""
import cv2, numpy as np, sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
# out name: (source, size, saturation, brightness, tint rgb, normal strength)
T = {
 'rock':     ('rock_face_03', 1024, .28, 1.0, (.98, 1, 1.03), 1.2),
 'cliff':    ('marble_cliff_01', 1024, .22, .62, (.97, 1, 1.02), 1.0),
 'mossrock': ('aerial_rocks_02', 1024, .75, .95, (1, 1, 1), 1.0),
 'leaves':   ('forest_leaves_02', 1024, .85, .85, (1, 1, 1), 1.0),
 'grass':    ('leafy_grass', 1024, .9, .8, (.95, 1.03, .9), 1.0),
 'soil':     ('forest_ground_04', 512, .8, .9, (1, 1, 1), 1.0),
 'asphalt':  ('asphalt_02', 1024, .5, 1.0, (1, 1, 1.01), 1.0),
 'bark':     ('bark_brown_02', 512, .7, .85, (1, 1, 1), 1.0),
 'barkpine': ('pine_bark', 512, .75, .95, (1, 1, 1), 1.0),
 'barkplane': ('japanese_sycamore', 512, .8, .8, (1.02, 1, .93), 1.0),
 'gravel':   ('grass_path_2', 1024, .8, .72, (1, 1, .97), 1.0),
 'plaster':  ('painted_plaster_wall', 1024, .15, 1.12, (1, 1, 1), 1.0),
 'plasterold': ('worn_plaster_wall', 1024, .35, 1.25, (1.03, 1, .95), 1.0),
 'stonewall': ('old_stone_wall', 1024, .6, .95, (1, 1, 1), 1.0),
 'ashlar':   ('japanese_stone_wall', 1024, .5, 1.15, (1.03, 1, .95), 1.0),
 'rooftile': ('clay_roof_tiles_02', 1024, .72, .82, (1, 1, 1), 1.0),
 'slate':    ('grey_roof_tiles', 512, .5, .95, (1, 1, 1), 1.0),
 'cobble':   ('cobblestone_floor_08', 1024, .55, .85, (1, 1, .97), 1.0),
 'concrete': ('concrete_layers_02', 1024, .4, 1.05, (1, 1, .98), 1.0),
}
ONLY = sys.argv[3:]                # names to rebuild; everything when left out
if ONLY: T = {k: v for k, v in T.items() if k in ONLY}
def rd(p): return cv2.imread(p, cv2.IMREAD_COLOR).astype(np.float32) / 255
for k, (s, size, sat, br, tint, ns) in T.items():
    d = rd(f'{SRC}/{s}_d.jpg'); g = d.mean(2, keepdims=True)
    d = (g + (d - g) * sat) * br * np.array(tint[::-1], np.float32)
    sm = np.tile(cv2.resize(d, (64, 64), interpolation=cv2.INTER_AREA), (3, 3, 1)); low = cv2.resize(cv2.GaussianBlur(sm, (0, 0), 9), (d.shape[1] * 3, d.shape[0] * 3))[d.shape[0]:2*d.shape[0], d.shape[1]:2*d.shape[1]]
    d = d * (low.mean((0, 1)) / np.maximum(low, .02)) ** .65          # hide tiling
    n = rd(f'{SRC}/{s}_n.jpg'); a = rd(f'{SRC}/{s}_a.jpg')
    nx, ny = (n[..., 2] - .5) * ns + .5, (n[..., 1] - .5) * ns + .5
    ao = a[..., 2]; d *= (.55 + .45 * ao)[..., None]
    nr = np.dstack([a[..., 1], ny, nx])
    for nm, im, q in ((k, d, 84), (k + '_n', nr, 90)):
        im = cv2.resize(np.clip(im, 0, 1), (size, size), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{OUT}/{nm}.webp', (im * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
if ONLY: sys.exit()
# Tiling noise: r = soft clouds, g = finer clouds, b = cells, a unused
rs = np.random.default_rng(7); N = 256
def tn(beta, seed):
    r = np.random.default_rng(seed).normal(size=(N, N)); f = np.fft.fftfreq(N); fx, fy = np.meshgrid(f, f); m = np.hypot(fx, fy); m[0, 0] = 1
    x = np.real(np.fft.ifft2(np.fft.fft2(r) * m ** -beta * (m < .42))); rk = x.ravel().argsort().argsort().reshape(N, N) / N ** 2; return .5 * rk + .5 * np.clip((x - x.mean()) / x.std() / 5 + .5, 0, 1)
pts = rs.random((160, 2)); yy, xx = np.mgrid[0:N, 0:N] / N; w = np.full((N, N), 9.)
for p in pts:
    dx = np.abs(xx - p[0]); dy = np.abs(yy - p[1]); w = np.minimum(w, np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)))
cv2.imwrite(f'{OUT}/noise.png', (np.dstack([w / w.max(), tn(1.1, 2), tn(1.9, 1)]) * 255).astype(np.uint8))
# Water normals: sum of directional ripples, tileable
hgt = np.zeros((512, 512)); yy, xx = np.mgrid[0:512, 0:512] / 512 * 2 * np.pi; r = np.random.default_rng(3)
for i in range(130):
    k = r.uniform(2, 46); th = r.normal(.5, .75); kx, ky = round(k * np.cos(th)), round(k * np.sin(th)); 
    if kx == 0 and ky == 0: continue
    hgt += np.sin(kx * xx + ky * yy + r.uniform(0, 6.3)) / (np.hypot(kx, ky) ** 1.25)
gy, gx = np.gradient(hgt); s = 9
cv2.imwrite(f'{OUT}/water_n.webp', np.clip(np.dstack([np.full_like(gx, .5) + hgt * .12, .5 - gy * s * .5, .5 - gx * s * .5]) * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])
