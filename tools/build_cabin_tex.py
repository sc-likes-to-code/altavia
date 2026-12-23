"""Leather grain and rosewood for the interiors, from CC0 Poly Haven scans. usage: build_cabin_tex.py SRC OUT
leather.webp: red and green hold the slope, blue the height. SRC holds NAME_d.jpg, NAME_n.jpg and NAME_r.jpg."""
import cv2, numpy as np, sys
S, O = sys.argv[1:3]; rd = lambda n: cv2.imread(f'{S}/{n}.jpg').astype(np.float32) / 255
n = rd('leather_white_n')[..., ::-1]; d = cv2.cvtColor(rd('leather_white_d'), cv2.COLOR_BGR2GRAY); k = min(n.shape[:2]) // 2; n, d = n[:k * 2, :k * 2], d[:k * 2, :k * 2]; n = cv2.resize(n, (512, 512), interpolation=cv2.INTER_AREA); d = cv2.resize(d, (512, 512), interpolation=cv2.INTER_AREA)
xy = n[..., :2] - n[..., :2].mean((0, 1)); xy /= max(np.abs(xy).std() * 6, 1e-4); flat = lambda a, s: a - cv2.GaussianBlur(np.tile(a, (3, 3)), (0, 0), s)[512:1024, 512:1024]; h = flat(d, 18); h = np.clip(.5 + h / (h.std() * 6), 0, 1); out = np.dstack([h, np.clip(.5 + xy[..., 1], 0, 1), np.clip(.5 + xy[..., 0], 0, 1)]); cv2.imwrite(f'{O}/leather.webp', (out * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
w = rd('rosewood_veneer1_d'); w = cv2.resize(w, (768, 768), interpolation=cv2.INTER_AREA); w = np.clip((w - w.mean((0, 1))) * 1.15 + w.mean((0, 1)) * .95, 0, 1); cv2.imwrite(f'{O}/wood.webp', (w * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
