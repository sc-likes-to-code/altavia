import * as THREE from 'three';
import type { Build, CarSpec } from './specs';

/** Race liveries, drawn once on a canvas and projected on the body: right flank, left flank and top, 5 m long. */
export const LIVERIES = [['none', 'None'], ['corsa', 'Racing'], ['shards', 'Shards'], ['heritage', 'Heritage'], ['chequer', 'Chequer']] as const;
export type Livery = typeof LIVERIES[number][0];
const K = 409.6, MID = 1024, LEFT = 533, TOP = 1476;
/** Where the number goes: door [forward, height, radius], bonnet [forward, radius]. */
const SPOT: Record<string, { door: number[]; hood: number[]; sill: number; tail: number[] }> = {
  serano: { door: [-0.02, 0.56, 0.25], hood: [1.18, 0.2], sill: 0.27, tail: [-1.93, 0.42] }, vento: { door: [0.1, 0.53, 0.23], hood: [1.34, 0.19], sill: 0.25, tail: [-1.95, 0.4] }, classica: { door: [-0.24, 0.6, 0.23], hood: [1.2, 0.21], sill: 0.36, tail: [-1.8, 0.36] },
  strale: { door: [0.14, 0.52, 0.23], hood: [1.38, 0.17], sill: 0.24, tail: [-1.96, 0.36] }, ardito: { door: [-0.36, 0.6, 0.24], hood: [1.62, 0.2], sill: 0.27, tail: [-1.95, 0.36] }, zefiro: { door: [0.32, 0.44, 0.16], hood: [1.42, 0.2], sill: 0.3, tail: [-2.09, 0.32] },
};
const NAMES = ['VALLE OIL', 'LARIO TYRES', 'ROSSI BRAKES', 'BORGO COFFEE', 'ALTAVIA GT', 'SERANO RACING'];
const light = (h: string) => { const c = new THREE.Color(h); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.22; };
const F = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';

export function paintLivery(c: CarSpec, b: Build, size: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d')!, k = size / 2048, P = SPOT[c.id] || SPOT.serano; const A = b.stripeCol, dark = light(b.paint) ? '#101215' : '#f3f1ea', ink = light(A) ? '#101215' : '#f6f4ee', no = String(b.num); g.textAlign = 'center'; g.textBaseline = 'middle';
  /** Draws in metres. f = 1: front to the right; -1: front to the left. Text always reads the right way. */
  const flank = (f: 1 | -1, draw: (p: (...q: number[]) => void, t: (s: string, x: number, y: number, h: number, col: string, max?: number, skew?: number) => void, disc: (x: number, y: number, r: number) => void) => void) => {
    const y0 = f > 0 ? 0 : LEFT; g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.beginPath(); g.rect(0, y0 + 1, 2048, LEFT - 2); g.clip(); g.setTransform(f * K * k, 0, 0, -K * k, MID * k, (y0 + 1.3 * K) * k);
    draw((...q) => { g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.closePath(); g.fill(); }, (s, x, y, h, col, max = 9, skew = 0) => { g.save(); g.translate(x, y); g.scale(f, -1); g.transform(1, 0, -skew, 1, 0, 0); g.scale(0.01, 0.01); g.font = `700 ${h * 100}px ${F}`; g.fillStyle = col; g.fillText(s, 0, h * 5, max * 100); g.restore(); }, (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); g.restore();
  };
  const top = (draw: () => void) => { g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.beginPath(); g.rect(0, LEFT * 2 + 1, 2048, 2048 - LEFT * 2); g.clip(); g.setTransform(K * k, 0, 0, K * k, MID * k, TOP * k); draw(); g.restore(); };
  /** On the bonnet, read from the front. */
  const nose = (s: string, x: number, h: number, col: string) => { g.save(); g.translate(x, 0); g.rotate(-Math.PI / 2); g.scale(0.01, 0.01); g.font = `700 ${h * 100}px ${F}`; g.fillStyle = col; g.fillText(s, 0, h * 5); g.restore(); };
  const [dx, dy, dr] = P.door, [hx, hr] = P.hood, id = b.livery; const both = (d: Parameters<typeof flank>[1]) => { flank(1, d); flank(-1, d); }; const roundel = (disc: (x: number, y: number, r: number) => void, t: any) => { g.fillStyle = '#101215'; disc(dx, dy, dr + 0.012); g.fillStyle = '#f4f2ea'; disc(dx, dy, dr); t(no, dx, dy, dr * (no.length > 1 ? 1.45 : 1.65), '#101215'); }; const hood = () => { g.fillStyle = '#101215'; g.beginPath(); g.arc(hx, 0, hr + 0.012, 0, 7); g.fill(); g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(hx, 0, hr, 0, 7); g.fill(); nose(no, hx, hr * (no.length > 1 ? 1.45 : 1.65), '#101215'); };
  const bar = (x0: number, x1: number, y: number, w: number) => g.fillRect(x0, y - w / 2, x1 - x0, w); const n0 = NAMES[b.num % 4], n1 = NAMES[(b.num + 1) % 4], sl = P.sill;
  if (id === 'corsa') {
    both((p, t, disc) => { g.fillStyle = A; p(2.5, 0.1, 2.5, sl + 0.03, 1.1, sl + 0.05, -0.55, sl + 0.13, -1.25, 0.98, -2.5, 1.2, -2.5, 0.1); g.fillStyle = dark; p(1.1, sl + 0.075, -0.60, sl + 0.155, -1.29, 0.99, -1.35, 1.0, -0.63, sl + 0.185, 1.1, sl + 0.092); p(-1.45, 1.02, -1.53, 1.04, -0.98, 0.2, -0.9, 0.2); roundel(disc, t); t(b.num % 2 ? 'ALTAVIA GT' : 'SERANO RACING', 0.05, sl - 0.045, 0.105, ink, 1.4, 0.2); t(n0, P.tail[0], 0.62, 0.10, ink, P.tail[1], 0.2); });
    top(() => { g.fillStyle = A; bar(-2.5, 2.5, 0.0, 0.52); g.fillStyle = dark; for (const s of [-1, 1]) bar(-2.5, 2.5, s * 0.295, 0.022); hood(); });
  } else if (id === 'shards') {
    both((p, t) => { g.fillStyle = A; p(2.5, 1.2, 1.55, 1.2, 0.70, 0.1, 2.5, 0.1); p(0.62, 0.1, 0.92, 0.1, 1.42, 0.78, 1.18, 0.78); p(0.40, 0.1, 0.53, 0.1, 0.86, 0.55, 0.76, 0.55); p(0.22, 0.1, 0.30, 0.1, 0.50, 0.38, 0.44, 0.38); g.fillStyle = dark; p(-2.5, 1.2, -1.75, 1.2, -1.05, 0.1, -2.5, 0.1); p(-1.62, 1.1, -1.50, 1.1, -0.86, 0.1, -0.97, 0.1); p(1.62, 1.1, 1.68, 1.1, 0.92, 0.1, 0.85, 0.1); t(no, dx - 0.12, dy + 0.01, dr * 2.1, '#101215', 9, 0.18); t(no, dx - 0.135, dy + 0.025, dr * 2.1, '#f6f4ee', 9, 0.18); t(n1, P.tail[0], 0.62, 0.10, light(b.paint) ? '#f3f1ea' : '#101215', P.tail[1], 0.18); t('ALTAVIA', -0.35, sl - 0.03, 0.09, dark, 0.8, 0.18); });
    top(() => { g.fillStyle = A; g.beginPath(); for (const [x, y] of [[2.5, -1.2], [1.55, -1.2], [1.05, 0], [1.55, 1.2], [2.5, 1.2]]) g.lineTo(x, y); g.fill(); g.fillStyle = dark; for (const o of [0, 0.16]) { g.beginPath(); for (const [x, y] of [[1.5 - o, -1.2], [1.42 - o, -1.2], [0.92 - o, 0], [1.42 - o, 1.2], [1.5 - o, 1.2], [1.0 - o, 0]]) g.lineTo(x, y); g.fill(); } g.beginPath(); for (const [x, y] of [[-2.5, -1.2], [-1.75, -1.2], [-1.35, 0], [-1.75, 1.2], [-2.5, 1.2]]) g.lineTo(x, y); g.fill(); nose(no, hx + 0.02, hr * 1.9, ink); });
  } else if (id === 'heritage') {
    both((p, t, disc) => { g.fillStyle = A; p(2.5, sl - 0.045, 2.5, sl + 0.035, -2.5, sl + 0.035, -2.5, sl - 0.045); p(2.5, sl + 0.06, 2.5, sl + 0.075, -2.5, sl + 0.075, -2.5, sl + 0.06); roundel(disc, t); t(c.id === 'classica' ? 'SERANO RACING' : 'ALTAVIA', dx, sl - 0.003, 0.068, ink, 1.2); });
    top(() => { g.fillStyle = A; bar(-2.5, 2.5, 0, 0.36); for (const s of [-1, 1]) bar(-2.5, 2.5, s * 0.225, 0.03); hood(); });
  } else if (id === 'chequer') {
    const q = 0.105; both((p, t, disc) => { for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) { if ((i + j) & 1) continue; const x = -2.42 + i * q, y = 0.06 + j * q, w = q * Math.min(1, Math.max(0, 1.5 - (i - 6 + j * 0.35) / 7)); if (w <= 0.01) continue; g.fillStyle = A; g.fillRect(x + (q - w) / 2, y + (q - w) / 2, w, w); } roundel(disc, t); t('ALTAVIA GT', 0.02, sl - 0.03, 0.10, dark, 1.2, 0.2); });
    top(() => { for (let i = 0; i < 24; i++) for (let j = -9; j < 9; j++) { if ((i + j) & 1) continue; const w = q * Math.min(1, Math.max(0, 1.5 - (i - 4) / 7)); if (w <= 0.01) continue; g.fillStyle = A; g.fillRect(-2.42 + i * q + (q - w) / 2, j * q + (q - w) / 2, w, w); } g.fillStyle = A; bar(1.75, 2.5, 0, 2.4); g.fillStyle = dark; bar(1.70, 1.725, 0, 2.4); hood(); });
  }
  return cv;
}
const cache = new Map<string, { t: THREE.CanvasTexture; n: number }>();
const key = (c: CarSpec, b: Build, size: number) => [c.id, b.livery, b.num, b.stripeCol, light(b.paint), size].join();
/** A shared livery texture. Give it back with freeLivery. */
export function getLivery(c: CarSpec, b: Build, size: number) { const k = key(c, b, size); let e = cache.get(k); if (!e) { const t = new THREE.CanvasTexture(paintLivery(c, b, size)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; t.name = k; cache.set(k, e = { t, n: 0 }); } e.n++; return e.t; }
export function freeLivery(t?: THREE.Texture | null) { const e = t && cache.get(t.name); if (!e || --e.n > 0) return; e.t.dispose(); cache.delete(t!.name); }
/** Looks the livery up at a point of the body, in metres. */
export const LIVERY = /* glsl */`uniform sampler2D tLiv; uniform float uLiv;
vec4 livery(vec3 p, vec3 n){ vec3 a = abs(n), dx = dFdx(p), dy = dFdy(p); const float K = .2; float f = p.x > 0. ? -1. : 1.; /* over the back wheels the edge follows the width of the car, because the slope of the body is too uneven there for a clean line */ if (mix(a.x - .60, (abs(p.x) - uLiv * .87) * 4., smoothstep(.85, 1.35, p.z)) > 0.) return textureGrad(tLiv, vec2(.5 + f * p.z * K, 1. - (p.x > 0. ? 0. : ${(LEFT / 2048).toFixed(6)}) - (1.3 - p.y) * K), vec2(f * dx.z, dx.y) * K, vec2(f * dy.z, dy.y) * K); return textureGrad(tLiv, vec2(.5 - p.z * K, 1. - ${(TOP / 2048).toFixed(6)} - p.x * K), -vec2(dx.z, dx.x) * K, -vec2(dy.z, dy.x) * K); }`;
