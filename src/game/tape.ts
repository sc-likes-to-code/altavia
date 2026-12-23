import type { Impact, Vehicle } from '../car/physics';
import { lerp } from '../core/math';

/** One reading of a car: place, movement, controls, body, tyres and damage. */
const N = 30, EVERY = 0.045, LONGEST = 720;
export interface Reel { name: string; me: boolean; v: Vehicle; d: Float32Array; hits: { t: number; i: Impact }[] }
export interface Mark { t: number; kind: 'start' | 'pass' | 'slide' | 'hit' | 'speed' | 'finish'; text: string; score: number }
/** Everything the cars did in one race or run, about twenty readings a second, so that it can be shown again. */
export class Tape {
  t: Float64Array = new Float64Array(2048); n = 0; now: number; on = true; private ox: number; private oz: number; reels: Reel[]; private next = -1e9;
  constructor(cars: { name: string; me: boolean; v: Vehicle }[], start: number, public s0: number, public s1: number) { this.now = start; const v = cars[0].v; this.ox = v.x; this.oz = v.z; this.reels = cars.map(c => ({ ...c, d: new Float32Array(2048 * N), hits: [] })); }
  get start() { return this.t[0]; } get end() { return this.t[Math.max(0, this.n - 1)]; }
  rec(dt: number) {
    if (!this.on) return; this.now += dt; for (const r of this.reels) for (const i of r.v.impacts) r.hits.push({ t: this.now, i: { ...i } }); if (this.now < this.next) return; this.next = this.now + EVERY; if (this.now - this.start > LONGEST && this.n) { this.on = false; return; }
    if (this.n === this.t.length) { const t = new Float64Array(this.n * 2); t.set(this.t); this.t = t; for (const r of this.reels) { const d = new Float32Array(this.n * 2 * N); d.set(r.d); r.d = d; } }
    this.t[this.n] = this.now; for (const r of this.reels) { const v = r.v, a = v.lag, fx = Math.sin(v.h), fz = -Math.cos(v.h); r.d.set([v.x + (fx * v.u - fz * v.v) * a - this.ox, v.y, v.z + (fz * v.u + fx * v.v) * a - this.oz, v.h + v.r * a, v.u, v.v, v.r, v.steer, v.brake, v.throttle, v.gear, v.rpm, v.pitch, v.roll, v.heave, v.slopeP, v.slopeR, Math.max(v.slip[0], v.slip[1]), Math.max(v.slip[2], v.slip[3]), (v.w[0] + v.w[1]) / 2, (v.w[2] + v.w[3]) / 2, v.s, v.l, v.scrape, v.scrapeSide, v.shoulder, v.dmg.front, v.dmg.rear, v.dmg.left, v.dmg.right], this.n * N); } this.n++;
  }
  /** The reading at or just before a moment. */
  at(t: number) { let lo = 0, hi = this.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.t[m] <= t) lo = m; else hi = m - 1; } return lo; }
  /** One value at a moment: 4 is forward speed, 21 the distance along the road, 22 the place across it. */
  get(r: Reel, k: number, t: number) { const i = this.at(t), j = Math.min(this.n - 1, i + 1), T = this.t, f = j > i ? Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i]))) : 0; return lerp(r.d[i * N + k], r.d[j * N + k], f); }
  /** Puts a car back where it was. A car that was lifted onto the road does not slide there. */
  pose(r: Reel, t: number) {
    const i = this.at(t), j = Math.min(this.n - 1, i + 1), T = this.t, d = r.d, a = i * N, b = j * N; let f = j > i ? Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i]))) : 0; if (Math.abs(d[b] - d[a]) + Math.abs(d[b + 2] - d[a + 2]) > 14) f = f > 0.5 ? 1 : 0; const q = (k: number) => lerp(d[a + k], d[b + k], f), v = r.v;
    v.x = q(0) + this.ox; v.y = q(1); v.z = q(2) + this.oz; v.h = q(3); v.u = q(4); v.v = q(5); v.r = q(6); v.steer = q(7); v.brake = q(8); v.throttle = q(9); v.gear = d[a + 10]; v.rpm = q(11); v.pitch = q(12); v.roll = q(13); v.heave = q(14); v.slopeP = q(15); v.slopeR = q(16); v.slip[0] = v.slip[1] = q(17); v.slip[2] = v.slip[3] = q(18); v.w[0] = v.w[1] = q(19); v.w[2] = v.w[3] = q(20); v.s = q(21); v.l = q(22); v.scrape = q(23); v.scrapeSide = d[a + 24]; v.shoulder = q(25); v.dmg.front = q(26); v.dmg.rear = q(27); v.dmg.left = q(28); v.dmg.right = q(29); v.dmg.engine = 0; v.impacts.length = 0;
  }
  /** When a car crossed the line, or 0. */
  done(r: Reel) { for (let i = 0; i < this.n; i++) if (r.d[i * N + 21] >= this.s1) return this.t[i]; return 0; }
  private fin?: number[]; /** Everyone, first to last, at a moment. */
  order(t: number) { const F = this.fin ??= this.reels.map(r => this.done(r)), i = this.at(t), k = (n: number) => F[n] && F[n] <= t ? 1e7 - F[n] : this.reels[n].d[i * N + 21]; return this.reels.map((_, n) => n).sort((a, b) => k(b) - k(a)); }
  /** The moments worth seeing again, in order. The highest score is the best one. */
  marks(): Mark[] {
    const M: Mark[] = [{ t: 0, kind: 'start', text: 'Start', score: 0.5 }], me = this.reels.find(r => r.me)!, fin = this.done(me), S = (r: Reel, i: number) => r.d[i * N + 21]; let slide = 0, side = 0, top = 0, topT = 0;
    for (let i = 1; i < this.n; i++) { const t = this.t[i], u = me.d[i * N + 4], w = me.d[i * N + 5], b = u > 10 ? Math.abs(Math.atan2(w, u)) : 0; if (fin && t > fin) break; if (b > 0.2) { slide += t - this.t[i - 1]; side = Math.max(side, b); } else { if (slide > 0.7) M.push({ t: t - slide * 0.6, kind: 'slide', text: 'Slide', score: 1.2 + Math.min(2.4, slide) + side }); slide = side = 0; } if (u > top) { top = u; topT = t; } }
    for (const r of this.reels) { if (r.me) continue; let ahead = S(r, 0) > S(me, 0), last = -9; for (let i = 1; i < this.n; i++) { const t = this.t[i]; if (fin && t > fin) break; const now = S(r, i) > S(me, i) + (ahead ? 0 : 4); if (ahead && S(r, i) < S(me, i) - 4) { if (t > 5 && t - last > 4) { const p = this.order(t).indexOf(this.reels.indexOf(me)) + 1, near = Math.abs(r.d[i * N + 22] - me.d[i * N + 22]) < 2.4 ? 0.8 : 0; M.push({ t: t - 0.6, kind: 'pass', text: p === 1 ? 'Into the lead' : `Past ${r.name}`, score: 2.6 + near + (p === 1 ? 2.2 : 0) + t / 400 }); } last = t; ahead = false; } else if (!ahead && now) { ahead = true; last = t; } } }
    let h = -9; for (const q of me.hits) if (q.i.v > 4 && q.i.kind !== 'prop' && q.t - h > 2) { h = q.t; M.push({ t: q.t, kind: 'hit', text: 'Hit', score: Math.min(3.4, q.i.v * 0.22) }); } if (topT) M.push({ t: topT, kind: 'speed', text: 'Top speed', score: 1 });
    if (fin) { const gap = Math.min(...this.reels.filter(r => !r.me).map(r => { const d = this.done(r); return d ? Math.abs(d - fin) : 99; }), 99); M.push({ t: fin, kind: 'finish', text: 'Finish', score: 2.4 + 3.4 * Math.max(0, 1 - gap) + (this.order(fin)[0] === this.reels.indexOf(me) && this.reels.length > 1 ? 1.2 : 0) }); } M.sort((a, b) => a.t - b.t); /* several places gained at once count as one moment */ return M.filter((m, i) => m.kind !== 'pass' || !M.some((o, j) => o.kind === 'pass' && j !== i && Math.abs(o.t - m.t) < 1.5 && (o.score > m.score || o.score === m.score && j < i)));
  }
}
