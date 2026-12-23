import { clamp } from '../core/math';

/** What the score needs to know about this instant, besides the car itself. */
export interface Around { /** Bend of the road here, 1 / radius, with its sign. */ k: number; /** Close passes of oncoming cars so far. */ miss: number; /** Place in a race, or 0. */ place: number; /** Metres of air between you and the nearest rival alongside. */ beside: number; /** Nobody at the wheel, or no points to be had. */ idle: boolean }
interface Moving { u: number; v: number; speed: number; shoulder: number; draft: number; impacts: { kind: string; v: number }[] }
/** Points for driving well: slides, close passes, clean corners, slipstreams and overtakes make a chain. Drive calmly for a moment and it is yours; hit something and it is gone. */
export const HOLD = 3.5, STEPS = [0, 2, 4, 7, 11];
export class Style {
  total = 0; pot = 0; n = 0; left = 0; what = ''; best = 0; /** Something just happened: a chain kept or lost, for the display. */ note: { kind: 'kept' | 'lost'; pts: number; id: number } = { kind: 'kept', pts: 0, id: 0 };
  private slide = 0; private side = 0; private tow = 0; private close = 0; private miss = -1; private place = 0; private turn = 0; private turnT = 0; private g = 0; private clean = true;
  get mult() { let m = 1; while (m < STEPS.length && this.n >= STEPS[m]) m++; return m; } get worth() { return Math.round(this.pot * this.mult / 5) * 5; } get live() { return this.pot > 0; }
  private rate(p: number, what: string) { this.pot += p; this.what = what; this.left = HOLD; } private add(p: number, what: string) { this.rate(p, what); this.n++; }
  /** Takes the chain home. */
  bank() { this.stopAll(); const p = this.worth; this.pot = this.n = this.left = 0; if (p <= 0) return; this.total += p; this.best = Math.max(this.best, p); this.note = { kind: 'kept', pts: p, id: this.note.id + 1 }; }
  drop() { this.stopAll(); this.clean = false; const p = this.worth; this.pot = this.n = this.left = 0; if (p > 0) this.note = { kind: 'lost', pts: p, id: this.note.id + 1 }; }
  private stopAll() { this.slide = this.side = this.tow = this.close = 0; }
  step(dt: number, v: Moving, a: Around) {
    if (v.impacts.some(i => i.kind !== 'prop' && i.v > (i.kind === 'car' ? 3.5 : 2)) /* rubbing doors is racing */) this.drop(); if (this.miss < 0 || a.miss < this.miss) this.miss = a.miss; if (a.idle) { this.miss = a.miss; this.place = 0; this.turn = 0; this.stopAll(); if (this.pot > 0 && (this.left -= dt) <= 0) this.bank(); return; }
    const b = v.u > 9 ? Math.abs(Math.atan2(v.v, v.u)) : 0, road = v.shoulder < 0.3; if (a.miss > this.miss) { this.miss = a.miss; this.add(150, 'Close pass'); }
    if (b > 0.17 && road) { this.slide += dt; if (this.slide > 0.35) this.rate(Math.min(b, 0.8) * v.speed * dt * 14, 'Slide'); } else { if (this.slide > 0.8) this.n++; this.slide = 0; }
    if (a.place) { if (!this.place) this.place = a.place; /* only a place you never held before counts */ if (a.place < this.place) { this.add(200 * (this.place - a.place), a.place === 1 ? 'Into the lead' : 'Overtake'); this.place = a.place; } if (a.beside < 0.9 && v.speed > 16) { this.close += dt; if (this.close > 0.4) this.rate(70 * dt, 'Side by side'); } else { if (this.close > 1) this.n++; this.close = 0; } if (v.draft > 0.35 && v.speed > 22) { this.tow += dt; if (this.tow > 0.8) this.rate(45 * dt, 'Slipstream'); } else { if (this.tow > 1.6) this.n++; this.tow = 0; } }
    const k = Math.abs(a.k), d = Math.sign(a.k); if (this.turn && (k < 1 / 460 || d !== this.turn)) { const g = this.g / Math.max(0.01, this.turnT); if (this.clean && this.turnT > 0.9 && g > 5) this.add(Math.round(clamp(40 + (g - 5) * 34, 40, 220) / 5) * 5, g > 8.5 ? 'Fast corner' : 'Clean corner'); this.turn = 0; } if (!this.turn && k > 1 / 330) { this.turn = d; this.turnT = this.g = 0; this.clean = true; } if (this.turn) { this.turnT += dt; this.g += v.speed * v.speed * k * dt; if (v.shoulder > 0.5 || v.u < 8) this.clean = false; }
    if (this.pot > 0 && (this.left -= dt) <= 0) this.bank();
  }
}
// ---- the best so far, kept on this device
const KEY = 'altavia.style.v1'; let kept: { chain: number; road: Record<string, number> } = { chain: 0, road: {} }; try { const q = JSON.parse(localStorage.getItem(KEY) || 'null'); if (q && typeof q.chain === 'number' && q.road) kept = q; } catch { /* nothing kept */ } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode */ } };
export const bestChain = () => kept.chain, bestStyle = (id: string) => kept.road[id] ?? 0;
/** True when it beats what was there. */
export const keepChain = (p: number) => { if (p <= kept.chain) return false; kept.chain = p; save(); return true; }; export const keepStyle = (id: string, p: number) => { if (p <= (kept.road[id] ?? 0)) return false; kept.road[id] = p; save(); return true; }; export const clearStyle = () => { kept = { chain: 0, road: {} }; save(); };
