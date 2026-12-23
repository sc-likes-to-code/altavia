import { clamp, damp, fbm, lerp, noise, ridged, smooth, wrapPi } from '../core/math';
import { Solids } from './solids';
import { ELEVATION, ENV, Env, FEATURES, STAGES } from './routeData';

export const DS = 2;            // metres between centreline samples
export const HALF = 4.3;        // paved half width
export const LANE = 1.85;       // lane centre offset
export const LAKE_Y = 0;
const ENV_KEYS: (keyof Env)[] = ['cliff', 'lake', 'slopeR', 'treeR', 'treeL', 'autumn', 'conifer', 'canopy', 'flat', 'bench', 'vine'];

export interface Built { s0: number; s1: number; kind: 'tunnel' | 'viaduct' | 'arch' | 'village' }
export interface StageInfo { id: string; name: string; to: string; tagline: string; s0: number; s1: number }

export class Route {
  n: number; length: number;
  x: Float32Array; y: Float32Array; z: Float32Array; h: Float32Array; k: Float32Array; bank: Float32Array;
  env: Record<keyof Env, Float32Array> = {} as any;
  stages: StageInfo[] = []; built: Built[] = []; solids = new Solids();
  private grid = new Map<number, number[]>(); private cell = 48;
  private coarse: Float32Array; private cosH: Float32Array; private sinH: Float32Array; private nc: number;

  constructor() {
    // Curvature from the segment list, then smoothed so corners open and close like real clothoids.
    const kRaw: number[] = []; let acc = 0, s = 0;
    for (const st of STAGES) {
      const s0 = s;
      for (const [len, deg] of st.segs) {
        const kk = (deg * 1.32 * Math.PI / 180) / len; acc += len;
        while (kRaw.length * DS < acc) kRaw.push(kk);
        s = acc;
      }
      this.stages.push({ id: st.id, name: st.name, to: st.to, tagline: st.tagline, s0, s1: s });
    }
    this.length = acc; const n = this.n = kRaw.length + 1; kRaw.push(0);
    const R = 14; const kern: number[] = []; let ks = 0;
    for (let i = -R; i <= R; i++) { const w = Math.exp(-(i * i) / (2 * 36)); kern.push(w); ks += w; }
    this.k = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = 0; for (let j = -R; j <= R; j++) v += kern[j + R] * kRaw[clamp(i + j, 0, n - 1)]; this.k[i] = v / ks; }

    this.x = new Float32Array(n); this.z = new Float32Array(n); this.y = new Float32Array(n); this.h = new Float32Array(n); this.bank = new Float32Array(n);
    // Heading 0 looks along -Z; positive turns right (towards +X).
    let hx = 0, px = 0, pz = 0;
    for (let i = 0; i < n; i++) {
      this.x[i] = px; this.z[i] = pz; this.h[i] = hx;
      const hm = hx + this.k[i] * DS * 0.5; px += Math.sin(hm) * DS; pz -= Math.cos(hm) * DS; hx += this.k[i] * DS;
    }
    // Elevation: monotone-ish cubic through the control points, then smoothed.
    const pts: [number, number][] = [];
    for (const st of this.stages) for (const [f, y] of ELEVATION[st.id]) pts.push([lerp(st.s0, st.s1, f), y]);
    const yr = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++) {
      const ss = i * DS; while (j < pts.length - 2 && ss > pts[j + 1][0]) j++;
      yr[i] = lerp(pts[j][1], pts[j + 1][1], smooth(pts[j][0], pts[j + 1][0], ss)) + 1.6 * noise(ss / 190, 4.2);
    }
    const RY = 45; let run = 0;
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? this.y.slice() : yr; run = 0;
      for (let i = -RY; i <= RY; i++) run += src[clamp(i, 0, n - 1)];
      for (let i = 0; i < n; i++) { this.y[i] = run / (2 * RY + 1); run += src[clamp(i + RY + 1, 0, n - 1)] - src[clamp(i - RY, 0, n - 1)]; }
    }
    for (let i = 0; i < n; i++) this.bank[i] = clamp(-this.k[i] * 5.2, -0.055, 0.055);

    for (const key of ENV_KEYS) {
      const pt: [number, number][] = [];
      for (const st of this.stages) for (const [f, e] of ENV[st.id]) if (e[key] !== undefined) pt.push([lerp(st.s0, st.s1, f), e[key]!]);
      const a = this.env[key] = new Float32Array(n);
      for (let i = 0, j = 0; i < n; i++) { const ss = i * DS; while (j < pt.length - 2 && ss > pt[j + 1][0]) j++; a[i] = lerp(pt[j][1], pt[Math.min(j + 1, pt.length - 1)][1], smooth(pt[j][0], pt[Math.min(j + 1, pt.length - 1)][0], ss)); }
    }
    for (const f of FEATURES) { const st = this.stages.find(q => q.id === f.stage)!; this.built.push({ s0: Math.round(lerp(st.s0, st.s1, f.f0) / 4) * 4, s1: Math.round(lerp(st.s0, st.s1, f.f1) / 4) * 4, kind: f.kind }); }

    // town streets are laid level from side to side, like their pavements
    for (let i = 0; i < n; i++) for (const b of this.built) if (b.kind === 'village') this.bank[i] *= 1 - smooth(b.s0 - 60, b.s0 - 4, i * DS) * (1 - smooth(b.s1 + 4, b.s1 + 60, i * DS));
    for (let i = 0; i < n; i += 2) { const key = this.key(this.x[i], this.z[i]); let l = this.grid.get(key); if (!l) this.grid.set(key, l = []); l.push(i); }
    // Coarse samples (with straight run-outs at both ends) drive the far terrain.
    const step = 16, c: number[] = [];
    for (let e = 60; e > 0; e--) c.push(this.x[0] - Math.sin(this.h[0]) * e * 40, this.z[0] + Math.cos(this.h[0]) * e * 40, 0);
    for (let i = 0; i < n; i += step) c.push(this.x[i], this.z[i], i);
    for (let e = 1; e <= 60; e++) c.push(this.x[n - 1] + Math.sin(this.h[n - 1]) * e * 40, this.z[n - 1] - Math.cos(this.h[n - 1]) * e * 40, n - 1);
    this.coarse = new Float32Array(c); this.nc = c.length / 3; this.cosH = new Float32Array(this.nc); this.sinH = new Float32Array(this.nc); for (let i = 0; i < this.nc; i++) { this.cosH[i] = Math.cos(this.h[c[i * 3 + 2]]); this.sinH[i] = Math.sin(this.h[c[i * 3 + 2]]); }
  }
  private key(x: number, z: number) { return Math.floor(x / this.cell) * 73856093 + Math.floor(z / this.cell) * 19349663; }

  stageAt(s: number) { for (const st of this.stages) if (s < st.s1) return st; return this.stages[this.stages.length - 1]; }
  inside(kind: Built['kind'], s: number, pad = 0) { for (const b of this.built) if (b.kind === kind && s > b.s0 - pad && s < b.s1 + pad) return b; return null; }

  private f(a: Float32Array, s: number) { const t = clamp(s / DS, 0, this.n - 1.001), i = t | 0; return a[i] + (a[i + 1] - a[i]) * (t - i); }
  e(key: keyof Env, s: number) { return this.f(this.env[key], s); }
  curv(s: number) { return this.f(this.k, s); }
  heading(s: number) { return this.f(this.h, s); }
  roadY(s: number) { return this.f(this.y, s); }
  grade(s: number) { return (this.roadY(s + 3) - this.roadY(s - 3)) / 6; }
  /** World position at distance s, lateral offset l (right positive), on the ground. */
  pos(s: number, l: number, out: { x: number; y: number; z: number }) {
    const h = this.heading(s); let ex = 0;
    if (s > this.length) ex = s - this.length; else if (s < 0) ex = s;
    out.x = this.f(this.x, s) + Math.cos(h) * l + Math.sin(h) * ex; out.z = this.f(this.z, s) + Math.sin(h) * l - Math.cos(h) * ex;
    out.y = this.ground(s, l, out.x, out.z); return out;
  }
  /** Project a world point to road coordinates. */
  project(x: number, z: number, hint = -1): { s: number; l: number } {
    let best = 1e18, bi = 0;
    if (hint >= 0) {
      const c = clamp(Math.round(hint / DS), 0, this.n - 1);
      for (let i = Math.max(0, c - 14); i <= Math.min(this.n - 1, c + 14); i++) { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    }
    if (hint < 0 || best > 900) {
      best = 1e18; const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = this.grid.get((cx + a) * 73856093 + (cz + b) * 19349663); if (!l) continue;
        for (const i of l) { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
      }
      if (best > 1e17) { for (let i = 0; i < this.n; i += 8) { const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } }
    }
    const h = this.h[bi], dx = x - this.x[bi], dz = z - this.z[bi];
    const along = dx * Math.sin(h) - dz * Math.cos(h), l = dx * Math.cos(h) + dz * Math.sin(h);
    const kk = this.k[bi];
    return { s: bi * DS + along / Math.max(0.3, 1 - kk * l), l };
  }

  /** The open square of a village, on the right of the road. */
  plaza(v: Built) { const a = v.s0 + (v.s1 - v.s0) * 0.45; return { a, b: a + 62 }; }
  /** Free width each side before something solid. */
  limits(s: number): [number, number] {
    const t = this.inside('tunnel', s, 14);
    if (t) { const e = smooth(t.s0 - 14, t.s0 - 1, s) * (1 - smooth(t.s1 + 1, t.s1 + 14, s)); return [-lerp(5.24, 4.53, e), lerp(5.9, 4.53, e)]; }
    if (this.inside('viaduct', s, 4) || this.inside('arch', s, 4)) return [-5.2, 5.2];
    const v = this.inside('village', s, 0);
    if (v) { const e = smooth(v.s0, v.s0 + 14, s) * (1 - smooth(v.s1 - 14, v.s1, s)), q = this.plaza(v); return [-lerp(5.24, 8.62, e), s > q.a - 3 && s < q.b + 3 ? 31.2 : lerp(5.9, 8.62, e)]; }
    return [-5.24, 5.9];
  }
  /** Where a stone wall holds up the hill (or keeps cars out of the vines) on the right. */
  rightWall(s: number) { if (this.inside('tunnel', s, 6) || this.inside('arch', s, 8) || this.inside('viaduct', s, 8) || this.inside('village', s, 12)) return false; return (this.e('cliff', s) > 6.5 && noise(s / 90, 31) > -0.05) || this.e('vine', s) > 0.5; }
  /** Is the right-hand edge an earth bank rather than masonry? */
  soft(s: number) { return !this.rightWall(s) && !this.inside('tunnel', s, 14) && !this.inside('arch', s, 4) && !this.inside('viaduct', s, 4) && !this.inside('village', s, 0); }

  /** Height relative to the road for the natural slopes. d = metres outside the paved edge. */
  private natural(side: number, d: number, x: number, z: number, roadY: number, cliff: number, lake: number, slopeR: number, flat: number, bench: number) {
    if (side > 0) {
      const v = Math.max(0, d - 1.3 - flat * 44), cw = 3.5 + cliff * 0.42;
      const n1 = fbm(x / 23, z / 23, 3), n2 = fbm(x / 140 + 9, z / 140, 4);
      let h = cliff * (0.78 + 0.75 * n1) * smooth(0, cw, v);
      const M = 420 + 260 * n2; const up = Math.max(0, v - cw * 0.45) * slopeR * (1 + 0.7 * n2);
      h += M * (1 - Math.exp(-up / M));
      h += (n1 * (7 - 5 * smooth(60, 300, v)) + n2 * 30) * smooth(8, 90, v) + ridged(x / 520, z / 520, 4) * 330 * smooth(160, 1100, v);
      return h + (1 - flat) * (0.13 * smooth(0.85, 1.15, d) - 0.2 * smooth(0, 0.1, d) * (1 - smooth(0.85, 1.1, d)) + 0.25 * smooth(1.1, 2, d)) - 0.45 * flat * smooth(0, 0.3, d);
    }
    const u = Math.max(0, d - 1.5 - flat * 17);
    const n1 = fbm(x / 27 + 40, z / 27, 3), n2 = fbm(x / 170, z / 170 + 30, 4);
    const b = bench * (0.8 + 0.7 * n2), v = Math.max(0, u - b);
    // A wooded terrace first, then the land falls to the water.
    let h = (n1 * 3.4 - 1.4) * smooth(1, 16, Math.min(u, b)) - Math.min(u, b) * 0.09 - 0.45 * flat * smooth(0, 0.3, d);
    const bed = -(roadY + 14);
    h -= v * (0.62 + 0.3 * n2) + 2.2 * smooth(0, 5, v) * (0.8 + 1.2 * n1) - n1 * 3.2 * smooth(4, 30, v);
    h = Math.max(h, bed);
    const far = v - (1250 + 420 * n2);   // the opposite shore
    if (far > 0) h = Math.max(h, bed + far * 0.3 * (0.8 + 0.8 * n2) + 190 * (0.5 + fbm(x / 700, z / 700, 3)) * smooth(0, 900, far));
    return h;
  }

  /** How deep the valley under a bridge is at s. */
  gorge(s: number) {
    let g = 0;
    for (const b of this.built) if (b.kind === 'arch' || b.kind === 'viaduct') {
      const m = b.kind === 'arch' ? 44 : 34; g = Math.max(g, m * smooth(b.s0 - 3, b.s0 + 34, s) * (1 - smooth(b.s1 - 34, b.s1 + 3, s)));
    }
    return g;
  }
  /** Rock cover over a tunnel at s. */
  cover(s: number) {
    for (const b of this.built) if (b.kind === 'tunnel' && s >= b.s0 && s <= b.s1) return 9.5 + 16 * smooth(b.s0, b.s0 + 50, s) * (1 - smooth(b.s1 - 50, b.s1, s));
    return 0;
  }

  /** Drivable surface height (ignores hill over tunnels and gorges under bridges). */
  surface(s: number, l: number) {
    const b = this.f(this.bank, s), y = this.f(this.y, s);
    const ll = clamp(l, -6, 6); let h = y + ll * b;
    if (l > HALF && !this.inside('tunnel', s)) h += 0.12 * smooth(HALF, HALF + 0.35, l); else if (l < -HALF && this.inside('village', s)) h += 0.12 * smooth(HALF, HALF + 0.35, -l);
    return h;
  }
  /** Terrain height at road coordinates. */
  ground(s: number, l: number, x: number, z: number) {
    const a = Math.abs(l), y = this.f(this.y, s);
    if (a <= HALF) return this.surface(s, l);
    const side = Math.sign(l), d = a - HALF; const b = this.f(this.bank, s);
    let h = y + side * Math.min(a, 6) * b * (1 - smooth(6, 14, a)) + this.natural(side, d, x, z, y, this.e('cliff', s), this.e('lake', s), this.e('slopeR', s), this.e('flat', s), this.e('bench', s));
    const g = this.gorge(s); if (g > 0) h -= g * (1 - 0.6 * smooth(30, 160, a) * (side > 0 ? 1 : 0)) * smooth(HALF + 0.2, HALF + 2, a);
    return h;
  }
  /** Is s on a bridge span, clear of its abutments? */
  onBridge(s: number) { return this.gorge(s) > 1.5; }
  /** Terrain (what you see from outside): tunnels are covered, gorges are open. */
  private info = { s: 0, l: 0, d: 0 }; private near: Int32Array | null = null;
  /** Limits far() to the stretch of road that matters around a point. Call before sampling a tile. */
  focus(x: number, z: number, r: number) { const c = this.coarse, n = this.nc, D = new Float32Array(n); let m = 1e9; for (let i = 0; i < n; i++) { D[i] = Math.hypot(x - c[i * 3], z - c[i * 3 + 1]); if (D[i] < m) m = D[i]; } const L: number[] = []; for (let i = 0; i < n; i++) if (D[i] < m + r) L.push(i); this.near = Int32Array.from(L); }
  far(x: number, z: number) {
    const c = this.coarse, N = this.near, n = N ? N.length : this.nc; let best = 1e18, bi = 0, w = 0, yy = 0, cl = 0, lk = 0, sl = 0, fl = 0, be = 0, sd = 0; const E = this.env;
    for (let u = 0; u < n; u++) {
      const i = N ? N[u] : u, dx = x - c[i * 3], dz = z - c[i * 3 + 1], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; }
      const q = 1 / (d2 + 400), ww = q * q * q, j = c[i * 3 + 2]; w += ww; yy += ww * this.y[j]; cl += ww * E.cliff[j]; lk += ww * E.lake[j]; sl += ww * E.slopeR[j]; fl += ww * E.flat[j]; be += ww * E.bench[j]; const r = dx * this.cosH[i] + dz * this.sinH[i]; sd += ww * r / (Math.abs(r) + 40);
    }
    const idx = c[bi * 3 + 2]; let s = idx * DS, l: number;
    const dNear = Math.sqrt(best);
    if (dNear < 260) { const p = this.project(x, z, s); s = p.s; l = p.l; if (Math.abs(l) > dNear + 20) l = Math.sign(l) * dNear; }
    else { const h = this.h[idx]; l = Math.sign((x - c[bi * 3]) * Math.cos(h) + (z - c[bi * 3 + 1]) * Math.sin(h)) * dNear; }
    this.info.s = s; this.info.l = l; this.info.d = dNear;
    const a = Math.abs(l), y = yy / w;
    const nearH = a < 170 ? this.ground(s, l, x, z) + this.tunnelHill(s, l) : 0; if (a < 70) return nearH;
    const t = smooth(70, 170, a), side = Math.sign(l) || 1;
    // Between two bends the land has to go over from one road's uphill side to the other's downhill side; a sudden change would stand there as a sheer wall.
    const N2 = (q: number) => this.natural(q, a - HALF, x, z, y, cl / w, lk / w, sl / w, fl / w, be / w); const own = smooth(110, 330, a), k = (side > 0 ? 1 : 0) * (1 - own) + own * smooth(-0.75, 0.75, sd / w); const farH = y + (k > 0.995 ? N2(1) : k < 0.005 ? N2(-1) : N2(1) * k + N2(-1) * (1 - k));
    const H = lerp(nearH, farH, t); return dNear > 1500 && H > 30 ? 30 + (H - 30) * (1 - smooth(1500, 2950, dNear)) : H; // the land sinks before its edge, and the mountains behind take over
  }
  lastInfo() { return this.info; }
  /** Extra height that buries the tunnel under the hill. */
  tunnelHill(s: number, l: number) {
    const c = this.cover(s); if (!c) return 0;
    const a = Math.abs(l);
    return c * (l < 0 ? 1 - smooth(11, 46, a) : 1 - smooth(16, 80, a));
  }
}
export { wrapPi, damp };
