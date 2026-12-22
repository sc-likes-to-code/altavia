"""Sky panoramas (CC0, Poly Haven) -> compressed display sky (upper hemisphere) + small HDR for lighting."""
import cv2, numpy as np, sys, os, json
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
# name: (source, target median luminance, colour grade rgb, saturation, sun clamp)
S = {
 'morning':   ('kloppenheim_06', .42, (1.04, 1, .97), 1.05),
 'day':       ('kloofendal_48d_partly_cloudy', .5, (.98, 1.0, 1.0), .78),
 'afterrain': ('citrus_orchard', .36, (1.04, .99, .95), .62),
 'golden':    ('belfast_sunset', .34, (1.12, .95, .88), 1.12),
 'dusk':      ('qwantani_dusk_2', .16, (1.02, .92, 1.08), 1.25),
 'night':     ('kloppenheim_02', .012, (.72, .88, 1.25), 1.0),
 'overcast':  ('kloofendal_overcast', .40, (.97, 1, 1.03), .7),
}
meta = {}
for k, (s, med, tint, sat) in S.items():
    p = f'{SRC}/{s}_puresky_4k.hdr'; p = p if os.path.exists(p) else f'{SRC}/{s}_puresky_1k.hdr'
    a = np.maximum(cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32), 0); H, W = a.shape[:2]
    up = a[:H // 2]; e = med / np.median(up.mean(2)); a *= e; g = a.mean(2, keepdims=True); a = np.maximum(g + (a - g) * sat, 0) * np.array(tint[::-1], np.float32)
    lum = a.mean(2); sm = cv2.GaussianBlur(np.minimum(lum, 60), (0, 0), W / 200); y, x = np.unravel_index(sm[:H // 2 + 4].argmax(), sm[:H // 2 + 4].shape)
    # mirror the horizon downwards so nothing dark shows below it
    crop = a[:int(H * .53)]
    c = np.minimum(crop, 40); enc = (c / (1 + c)) ** (1 / 2.2)
    enc += (np.random.default_rng(1).random(enc.shape) - .5) / 255
    for w, sfx in ((4096, ''), (2048, '_m')):
        im = cv2.resize(enc, (w, int(w * enc.shape[0] / W)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{OUT}/{k}{sfx}.webp', np.clip(im * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88 if sfx else 84])
    env = cv2.resize(np.minimum(a, 9), (256, 128), interpolation=cv2.INTER_AREA)
    hz = a[int(H * .485):int(H * .5)]; hc = np.minimum(hz, 4).mean((0, 1)); cx = int(x); ds = np.minimum(np.roll(hz, W // 2 - cx, 1)[:, W // 2 - W // 16:W // 2 + W // 16], 5).mean((0, 1))
    # ground half: dim, neutral bounce
    env[66:] = (np.minimum(a[:H // 2], 3).mean((0, 1)) * np.array([.16, .2, .2]))
    cv2.imwrite(f'{OUT}/{k}.hdr', env.astype(np.float32))
    meta[k] = dict(u=round(float((x + .5) / W), 4), el=round(float(90 - (y + .5) / H * 180), 1), horizon=[round(float(v), 4) for v in hc[::-1]], sunside=[round(float(v), 4) for v in ds[::-1]], crop=.53)
json.dump(meta, open(f'{OUT}/meta.json', 'w'), indent=1); print(json.dumps(meta))
