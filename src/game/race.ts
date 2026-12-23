import { clamp, lerp, rng } from '../core/math';
import type { StageInfo } from '../world/route';
import type { CarModel } from '../car/model';
import { Driver, Line } from '../car/driver';
import { Vehicle } from '../car/physics';
import { CARS, power } from '../car/specs';

export type Mode = 'journey' | 'trial' | 'race';
export type Level = 'club' | 'expert' | 'maestro';
export const LEVELS: Record<Level, { label: string; k: number; note: string }> = { club: { label: 'Club', k: 0.64, note: 'Rivals leave plenty in reserve' }, expert: { label: 'Expert', k: 0.82, note: 'Clean, quick and hard to pass' }, maestro: { label: 'Maestro', k: 0.96, note: 'They know every stone of this road' } };
export const NAMES = ['L. Ferrante', 'G. Aldini', 'M. Corvi', 'S. Bellandi', 'R. Tessaro', 'E. Vanzetti', 'P. Morandi', 'C. Lisci'];
export const fmt = (t: number, sign = false) => { if (!isFinite(t) || t > 9e8) return '–:––.––'; const a = Math.abs(t), m = Math.floor(a / 60), s = a - m * 60; return (sign ? (t < 0 ? '−' : '+') : '') + (m || !sign ? `${m}:${s < 10 ? '0' : ''}` : '') + s.toFixed(2); };

export interface Rival { v: Vehicle; m: CarModel; d: Driver; name: string; done: number; pass: number; remote?: boolean; /** Not on the podium. */ hide?: boolean }
/** Runs an AI car round the rest of the field without ramming anyone. */
export function rivalStep(r: Rival, field: Vehicle[], dt: number, k: number, cap: number) {
  const v = r.v; let gap = 1e3, gv = 0, bias = 0; for (const o of field) { if (o === v) continue; const d = o.s - v.s; if (d > -4.5 && d < 45 && Math.abs(o.u) < 200) { const ahead = d > 3.5, close = Math.abs(o.l - v.l) < 1.95; if (ahead && o.u < v.u + 3 && d < 6 + v.u * 0.9) { const room = o.l > 0 ? -1 : 1; bias = room * 2.35 - (Math.abs(o.l) < 0.4 ? 0 : 0); if (close) { const g = d - 4.6; if (g < gap) { gap = g; gv = Math.max(0, o.u); } } } else if (!ahead && Math.abs(o.l - v.l) < 2.3) bias = o.l > v.l ? -1.5 : 1.5; } }
  r.d.bias = bias ? clamp(bias - r.d.line.at(r.d.line.l, v.s + 12) * 0.8, -3.6, 3.6) : 0; void k; return r.d.drive(v, dt, gap, gv, cap);
}
export class Race {
  rivals: Rival[] = []; t = -3.6; state: 'grid' | 'run' | 'done' = 'grid'; place = 1; stage!: StageInfo; splits: number[] = []; finish = 0; /** Waiting for the other driver to load. */ hold = false; s0 = 0; s1 = 0;
  constructor(public line: Line) {}
  setup(stage: StageInfo, n: number, level: Level, make: (car: number, i: number) => { v: Vehicle; m: CarModel }, wet: number, playerCar: number, /** Championship: who starts where. */ grid?: string[], roster?: string[]) {
    this.stage = stage; this.s0 = Math.max(70, stage.s0 + 46); this.s1 = Math.min(stage.s1 - 30, this.line.R.length - 330); const r = rng(stage.s1 | 0), L = LEVELS[level]; for (let i = 0; i < n; i++) { const name = roster ? roster[i + 1] : NAMES[(i * 3 + (stage.s0 | 0)) % NAMES.length], car = playerCar === 2 ? 2 : (i * 2 + playerCar) % 3 === 2 ? playerCar : (i + playerCar) % 2, { v, m } = make(car, i), c = CARS[car], form = r(), k = L.k * lerp(0.965, 1.035, roster ? form * 0.62 + 0.38 * (1 - i / (n - 1)) : form) * c.ai * v.grip * (1 - wet * 0.2); v.aids.mode = 'sport'; const d = new Driver(this.line, { lat: c.mu * k, brk: 0.82 * k, top: 60 + 32 * L.k, race: true }); const slot = grid ? grid.indexOf(name) : i; v.place(this.s0 - 9 * slot, slot & 1 ? -1.5 : 1.5, 0); this.rivals.push({ v, m, d, name, done: 0, pass: 0 }); void power; } this.state = 'grid'; this.t = -3.6; this.finish = 0;
  }
  gridSlot(n: number) { return { s: this.s0 - 9 * n, l: n & 1 ? -1.5 : 1.5 }; }
  standings(player: { name: string; s: number; done: number }) { return [{ name: player.name, me: true, s: player.s, done: player.done }, ...this.rivals.map(r => ({ name: r.name, me: false, s: r.v.s, done: r.done }))].sort((a, b) => a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.s - a.s); }
}
/** Best runs and the ghost that replays them. Stored on the device. */
export interface GhostRun { t: number; car: number; d: number[]; splits: number[] }
const K = 'altavia.runs.v1'; let runs: Record<string, GhostRun> = {}; try { runs = JSON.parse(localStorage.getItem(K) || '{}'); } catch { /* storage blocked */ }
export const best = (id: string) => runs[id]; export const clearRuns = () => { runs = {}; honours = {}; try { localStorage.removeItem(K); localStorage.removeItem(HK); } catch { /* storage blocked */ } };
export function saveRun(id: string, r: GhostRun) { const b = runs[id]; if (b && b.t <= r.t) return false; runs[id] = r; try { localStorage.setItem(K, JSON.stringify(runs)); } catch { /* storage full */ } return true; }
/** Best finishing place on each road at each level. */
const HK = 'altavia.honours.v1'; let honours: Record<string, number> = {}; try { honours = JSON.parse(localStorage.getItem(HK) || '{}'); } catch { /* storage blocked */ }
export const honour = (stage: string, level: Level) => honours[`${stage}.${level}`] || 0;
/** Saves a place and says whether it beats the old one. */
export function saveHonour(stage: string, level: Level, place: number) { const k = `${stage}.${level}`, was = honours[k] || 0; if (was && was <= place) return false; honours[k] = place; try { localStorage.setItem(HK, JSON.stringify(honours)); } catch { /* storage full */ } return true; }
/** Gold times in the GT-S on a dry road, from the computer driver at a brisk pace (tests/targets.ts). The other cars, and wet roads, scale evenly. */
const GOLD: Record<string, number> = { lago: 64.5, bosco: 59.5, borgo: 61.5, gola: 108.5, passo: 122, vigne: 87.5, costa: 91.5 }, CAR_K = [1, 0.97, 1.15];
export const MEDALS = ['gold', 'silver', 'bronze'] as const;
/** Times to beat for gold, silver and bronze, rounded to a tenth. */
export const targets = (stage: string, car: number, wet: boolean) => [1, 1.055, 1.14].map(k => Math.round((GOLD[stage] ?? 90) * CAR_K[car] * (wet ? 1.072 : 1) * k * 10) / 10);
/** 0, 1 or 2 for a medal, 3 for none. */
export const medalFor = (t: number, goal: number[]) => { const i = goal.findIndex(g => t <= g); return i < 0 ? 3 : i; };
export class Trial {
  t = -3.6; state: 'grid' | 'run' | 'done' = 'grid'; rec: number[] = []; splits: number[] = []; marks: number[]; s0: number; s1: number; private n = 0; ghost?: GhostRun; delta = 0; hasDelta = false; key: string; dirty = false; goal: number[];
  constructor(public stage: StageInfo, public car: number, wet: boolean, roadEnd: number) { this.s0 = Math.max(70, stage.s0 + 46); this.s1 = Math.min(stage.s1 - 30, roadEnd - 330); this.key = `${stage.id}.${car}${wet ? '.wet' : ''}`; this.ghost = best(this.key); this.goal = targets(stage.id, car, wet); this.marks = [1, 2, 3, 4].map(i => lerp(this.s0, this.s1, i / 4)); }
  /** Ten samples a second: distance, offset, heading relative to the road. */
  step(v: Vehicle, dh: number) { while (this.n * 0.1 <= this.t) { this.rec.push(+v.s.toFixed(1), +v.l.toFixed(2), +dh.toFixed(3)); this.n++; } while (this.splits.length < 4 && v.s >= this.marks[this.splits.length]) { this.splits.push(this.t); return this.splits.length; } if (this.ghost) { const g = this.ghost.d, N = g.length / 3; let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (g[m * 3] < v.s) lo = m + 1; else hi = m; } const a = Math.max(0, lo - 1), s0 = g[a * 3], s1 = g[lo * 3]; this.delta = this.t - (a + (s1 > s0 ? (v.s - s0) / (s1 - s0) : 0)) * 0.1; this.hasDelta = true; } return 0; }
  at(t: number) { const g = this.ghost; if (!g || t < 0) return null; const i = t * 10, a = Math.floor(i), N = g.d.length / 3; if (a >= N - 1) return null; const f = i - a, L = (k: number) => lerp(g.d[a * 3 + k], g.d[a * 3 + 3 + k], f); return { s: L(0), l: L(1), dh: L(2), v: (g.d[a * 3 + 3] - g.d[a * 3]) * 10 }; }
}
