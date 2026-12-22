import type * as THREE from 'three';
import { settings } from '../core/settings';
import type { Route } from '../world/route';
import { LEGS } from '../world/gate';
import type { Effects } from './effects';
import type { Sound } from './audio';

export type Cheer = 'gold' | 'silver' | 'bronze' | 'best' | 'none';
const PAL: Record<Cheer, number> = { gold: 1, silver: 2, bronze: 3, best: 0, none: 0 };
/** How much of everything each result earns. rain: seconds of falling confetti. */
const SHOW: Record<Cheer, { shots: number; rockets: number; every: number; rain: number; cheer: number }> = { gold: { shots: 3, rockets: 26, every: 0.62, rain: 30, cheer: 0.24 }, silver: { shots: 2, rockets: 7, every: 1.1, rain: 9, cheer: 0.15 }, bronze: { shots: 2, rockets: 4, every: 1.4, rain: 6, cheer: 0.12 }, best: { shots: 2, rockets: 3, every: 1.2, rain: 5, cheer: 0.09 }, none: { shots: 0, rockets: 0, every: 1, rain: 0, cheer: 0 } };

/** Confetti, fireworks and noise at the finish line. Runs on game time, so slow motion slows it too. */
export class Party {
  kind: Cheer = 'none'; private s = 0; private t = 0; private shots = 0; private rockets = 0; private next = 0; private rain = 0; private acc = 0; private o = { x: 0, y: 0, z: 0 };
  constructor(private R: Route, private fx: Effects, private sound: Sound) {}
  start(kind: Cheer, s: number) { const c = SHOW[kind]; this.kind = kind; this.s = s; this.t = 0; this.shots = c.shots; this.rockets = c.rockets; this.next = 0.9; this.rain = c.rain; this.acc = 0; this.sound.fanfare(kind === 'gold' ? 1 : kind === 'silver' ? 2 : kind === 'bronze' ? 3 : kind === 'best' ? 0 : 4); if (c.cheer) this.sound.cheer(c.cheer, kind === 'gold' ? 9 : 6); if (c.shots) this.cannons(); }
  stop() { this.kind = 'none'; }
  /** Two cannons at the foot of the arch, aimed up over the road. */
  cannons() {
    const first = this.t < 0.1; this.shots--; this.sound.pop(); const n = Math.round(120 * this.fx.level * (settings.reducedMotion ? 0.35 : 1)), P = this.fx.parts, h = this.R.heading(this.s), fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h); for (const s of first ? [this.s, this.s + 17] : [this.s]) for (const l of LEGS) { this.R.pos(s, l, this.o); const y = this.R.surface(s, l) + (s === this.s ? 2.2 : 0.8), d = l < 0 ? 1 : -1; for (let i = 0; i < n; i++) { const a = d * (1.5 + Math.random() * 6.5), f = (Math.random() - 0.35) * 9, u = 6 + Math.random() * 8.5; P.add(5, this.o.x, y, this.o.z, rx * a + fx * f, u, rz * a + fz * f, 0.07 + Math.random() * 0.06, 0, 1, 4.5 + Math.random() * 3, this.mix()); } }
  }
  private mix() { return Math.random() < 0.45 ? 0 : PAL[this.kind]; }
  private rocket() {
    this.rockets--; const R = this.R, s = Math.max(20, this.s - 42 - Math.random() * 48), l = (Math.random() - 0.5) * 30, P = this.fx.parts; R.pos(s, l, this.o); const x = this.o.x, z = this.o.z, y = R.surface(this.s, 0) + 15 + Math.random() * 13, n = Math.round(135 * Math.max(0.6, this.fx.level)), v = 11 + Math.random() * 8, pal = Math.random() < 0.5 ? PAL[this.kind] : 0, two = Math.random() < 0.4;
    for (let i = 0; i < n; i++) { const c = Math.random() * 2 - 1, a = Math.random() * 6.2832, q = Math.sqrt(1 - c * c), k = v * (two && i & 1 ? 0.5 : 0.9 + Math.random() * 0.16); P.add(6, x, y, z, Math.cos(a) * q * k, c * k, Math.sin(a) * q * k, 0.5, -0.1, 1, 1.5 + Math.random() * 1.1, pal); } this.sound.firework(Math.hypot(s - this.s, l, 40));
  }
  step(dt: number, at: THREE.Vector3) {
    if (this.kind === 'none' || dt <= 0) return; const c = SHOW[this.kind]; this.t += dt; if (this.shots > 0 && this.t > (c.shots - this.shots) * 0.55) this.cannons(); if (this.rockets > 0 && !settings.reducedMotion && this.t > this.next) { this.rocket(); this.next = this.t + c.every * (0.5 + Math.random()) * (this.t > 9 ? 2.6 : 1); }
    // a light fall of paper over the cars
    if (this.t < this.rain) { this.acc += dt * 34 * this.fx.level * (this.kind === 'gold' ? 1.4 : 0.8) * (settings.reducedMotion ? 0.3 : 1); while (this.acc > 1) { this.acc--; const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * 8.5; this.fx.parts.add(5, at.x + Math.cos(a) * r, at.y + 5 + Math.random() * 2.5, at.z + Math.sin(a) * r, Math.random() - 0.5, -0.6, Math.random() - 0.5, 0.06 + Math.random() * 0.05, 0, 1, 5 + Math.random() * 2, this.mix()); } }
  }
}
