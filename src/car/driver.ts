import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import { DS, LANE, Route } from '../world/route';
import type { Controls, Vehicle } from './physics';

/** Racing line and corner speeds, worked out once per route. */
export class Line {
  l: Float32Array; k: Float32Array; private cache = new Map<string, Float32Array>();
  constructor(public R: Route) {
    const n = R.n, l = this.l = new Float32Array(n), W = 2.7;       // half width a car's centre may use
    // relax towards the straightest path the road allows, coarse to fine
    const nx = (i: number) => Math.cos(R.h[i]), nz = (i: number) => Math.sin(R.h[i]);
    for (const st of [16, 8, 4, 2]) { for (let it = 0; it < 90; it++) for (let i = st; i < n - st; i += st) { const a = i - st, b = i + st; const mx = (R.x[a] + nx(a) * l[a] + R.x[b] + nx(b) * l[b]) / 2 - R.x[i], mz = (R.z[a] + nz(a) * l[a] + R.z[b] + nz(b) * l[b]) / 2 - R.z[i]; l[i] = clamp(lerp(l[i], mx * nx(i) + mz * nz(i), 0.8), -W, W); } for (let i = 0; i < n; i++) { const a = Math.floor(i / st) * st, b = Math.min(n - 1, a + st); l[i] = lerp(l[a], l[b], (i - a) / st); } }
    for (let p = 0; p < 6; p++) for (let i = 1; i < n - 1; i++) l[i] = (l[i - 1] + 2 * l[i] + l[i + 1]) / 4;
    this.k = this.curv(l);
  }
  private curv(l: Float32Array) { const R = this.R, n = R.n, k = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(1, Math.min(n - 2, i)), d2 = (l[a + 1] - 2 * l[a] + l[a - 1]) / (DS * DS); k[i] = R.k[i] / (1 - R.k[i] * l[i]) + d2; } for (let p = 0; p < 8; p++) for (let i = 1; i < n - 1; i++) k[i] = (k[i - 1] + 2 * k[i] + k[i + 1]) / 4; return k; }
  /** Highest sensible speed at each sample for a lateral and braking grip in g. */
  speeds(lat: number, brk: number, top: number, race: boolean) {
    const key = `${lat.toFixed(2)}${brk.toFixed(2)}${top | 0}${race}`; let v = this.cache.get(key); if (v) return v; const n = this.R.n, K = race ? this.k : this.R.k; v = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = Math.min(top, Math.sqrt(lat * 9.81 / Math.max(1e-4, Math.abs(K[i])))); for (let i = n - 2; i >= 0; i--) { const g = (this.R.y[i + 1] - this.R.y[i]) / DS; v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * DS * 9.81 * Math.max(0.2, brk + g))); } this.cache.set(key, v); return v;
  }
  at(a: Float32Array, s: number) { const t = clamp(s / DS, 0, this.R.n - 1.01), i = t | 0; return a[i] + (a[i + 1] - a[i]) * (t - i); }
}

export interface Skill { lat: number; brk: number; top: number; race: boolean; look?: number }
/** Drives a Vehicle through its pedals and steering wheel, exactly as a person would. */
export class Driver {
  bias = 0; private i = 0; private st = 0; private off = 0; stuck = 0; target = 0; lane = LANE; out: Controls = { steer: 0, throttle: 0, brake: 0, hand: 0 };
  constructor(public line: Line, public skill: Skill) {}
  /** aheadGap: metres to a slower car in our path (or Infinity) and its speed. */
  drive(v: Vehicle, dt: number, aheadGap = Infinity, aheadV = 0, cap = Infinity): Controls {
    const L = this.line, R = L.R, k = this.skill, sp = Math.max(0, v.u), V = L.speeds(k.lat, k.brk, k.top, k.race), o = this.out; const la = 4.5 + sp * 0.42; this.off = damp(this.off, this.bias, 1.6, dt); const want = (s: number) => clamp((k.race ? L.at(L.l, s) : this.lane) + this.off, -3.1, 3.1);
    // aim at a point down the road, corrected by path curvature
    const s2 = v.s + la, p = { x: 0, y: 0, z: 0 }; R.pos(s2, want(s2), p); const ang = wrapPi(Math.atan2(p.x - v.x, -(p.z - v.z)) - v.h), d = Math.hypot(p.x - v.x, p.z - v.z); const kap = 2 * Math.sin(ang) / Math.max(d, 3); let del = kap * (v.c.wb + 0.0035 * sp * sp); const beta = sp > 3 ? Math.atan2(v.v, v.u) : 0; del += beta * 0.35 - (v.r - kap * sp) * 0.05;
    const mu = v.c.mu * v.grip * (1 - v.wet * v.tyreWet), lim = Math.min(v.c.lock, v.c.wb * mu * 9.81 / Math.max(sp * sp, 4) + v.c.ap * (1.02 + 0.5 * (1 - v.aids.assist))); this.st = damp(this.st, clamp(del / lim, -1, 1), 14, dt); o.steer = this.st;
    let vt = Math.min(cap, L.at(V, v.s + sp * 0.12 + 1), L.at(V, v.s + sp * 0.45)); if (aheadGap < 60) { const safe = Math.max(0, aheadGap - 3 - aheadV * 0.35); vt = Math.min(vt, Math.sqrt(aheadV * aheadV + 2 * k.brk * 5 * safe)); } this.target = vt; const e = vt - sp; this.i = clamp(this.i + e * dt * 0.05, -0.2, 0.5);
    const a = e * 0.55 + this.i; o.throttle = clamp(a + 0.12 * smooth(4, 20, sp)) * (1 - 0.65 * smooth(0.55, 1, Math.abs(this.st)) * smooth(6, 14, sp)); o.brake = e < -0.7 ? clamp(-e * 0.22) : 0; if (o.brake > 0.05) o.throttle = 0; if (Math.abs(beta) > 0.12) o.throttle *= 0.4; o.hand = 0; this.stuck = sp < 1.2 && vt > 3 ? this.stuck + dt : 0; return o;
  }
}
