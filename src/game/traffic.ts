import * as THREE from 'three';
import { clamp, damp, smooth, wrapPi } from '../core/math';
import { CarModel } from '../car/model';
import { collide, Vehicle } from '../car/physics';
import { Build, CARS, CarSpec, stock } from '../car/specs';
import type { Livery } from '../car/livery';
import { LANE, Route } from '../world/route';

const base = (id: string, o: Partial<CarSpec>): CarSpec => ({ ...CARS[0], id, maker: '', rim: '#2b2d30', caliper: '#d8a015', trim: '#c4231a', ...o });
type Look = [paint: string, livery: Livery, second: string, rim: string, finish: Build['finish']];
/** Racing cars out on the road: a mid-engined wedge, a long-nosed GT and a closed prototype. */
export const KINDS: { spec: CarSpec; looks: Look[]; plates: string }[] = [
  { spec: base('strale', { mass: 1320, len: 4.55, wid: 1.99, wb: 2.66, tf: 1.64, tr: 1.62, Rf: 0.34, Rr: 0.355, ax: [1.36, -1.3], cyl: 10, spokes: 'twin' }), looks: [['#c4231a', 'corsa', '#f2efe6', '#2b2d30', 'gloss'], ['#1c6fb0', 'shards', '#f0681c', '#d8d9d6', 'metallic'], ['#e8e6df', 'chequer', '#c4231a', '#7a1a14', 'gloss'], ['#6fae2c', 'shards', '#17191c', '#17191c', 'metallic']], plates: 'TO' },
  { spec: base('ardito', { mass: 1380, len: 4.6, wid: 1.98, wb: 2.72, tf: 1.63, tr: 1.61, Rf: 0.34, Rr: 0.35, ax: [1.42, -1.3], cyl: 8, spokes: 'ten' }), looks: [['#16345c', 'heritage', '#e2641b', '#a07c3a', 'metallic'], ['#d9a400', 'corsa', '#17191c', '#2b2d30', 'gloss'], ['#17191c', 'shards', '#c79a3c', '#a07c3a', 'pearl'], ['#7fb6cf', 'heritage', '#e2641b', '#d8d9d6', 'gloss']], plates: 'MI' },
  { spec: base('zefiro', { mass: 1080, len: 4.78, wid: 2.0, wb: 2.95, tf: 1.66, tr: 1.64, Rf: 0.345, Rr: 0.355, ax: [1.5, -1.45], cyl: 6, spokes: 'turbine' }), looks: [['#e8e6df', 'corsa', '#1f4e8c', '#2b2d30', 'pearl'], ['#0f3a30', 'chequer', '#d8c48a', '#a07c3a', 'metallic'], ['#e2641b', 'shards', '#f2efe6', '#17191c', 'gloss']], plates: 'BG' },
];
/** A traffic car follows its lane on rails until something hits it; then it slides like a real one. */
class Mover extends Vehicle {
  dir = 1; cruise = 18; loose = 0; model!: CarModel; hornT = 0; private v0 = 0; constructor(c: CarSpec, R: Route) { super(c, R, 60); this.damageOn = false; }
  start(s: number, dir: number, cruise: number) { this.dir = dir; this.cruise = cruise; this.loose = 0; this.place(s, dir * LANE, cruise); this.h = wrapPi(this.R.heading(s) + (dir < 0 ? Math.PI : 0)); this.v0 = cruise; this.repair(); }
  hit(...a: Parameters<Vehicle['hit']>) { const J = super.hit(...a); if (J > 0) this.loose = Math.max(this.loose, clamp(J / this.mass, 0.6, 3)); return J; }
  move(dt: number, gap: number, gv: number, wet: number) {
    this.impacts.length = 0; const R = this.R;
    if (this.loose > 0) { this.loose -= dt * (this.speed < 1.5 ? 1 : 0.25); const f = 6.2 * (1 - wet * 0.25) * dt, sp = this.speed; const k = sp > f ? 1 - f / sp : 0; const vx = this.vx * k, vz = this.vz * k; this.r = damp(this.r, 0, 1.6, dt); this.h = wrapPi(this.h + this.r * dt); this.u = Math.sin(this.h) * vx - Math.cos(this.h) * vz; this.v = Math.cos(this.h) * vx + Math.sin(this.h) * vz; this.x += vx * dt; this.z += vz * dt; const p = R.project(this.x, this.z, this.s); this.s = p.s; this.l = p.l; const L = R.limits(p.s), m = this.c.wid / 2 + 0.25, l = clamp(p.l, L[0] + m, L[1] - m); if (l !== p.l) { const h = R.heading(p.s); this.x += Math.cos(h) * (l - p.l); this.z += Math.sin(h) * (l - p.l); this.l = l; this.v *= 0.4; this.u *= 0.9; } this.y = R.surface(this.s, this.l); this.brake = 1; for (let i = 0; i < 4; i++) this.w[i] = this.u / this.c.Rf; return; }
    const k = Math.abs(R.curv(this.s + this.dir * this.u * 0.8)), vmax = Math.min(this.cruise, Math.sqrt(3.4 / Math.max(k, 1e-4))); let t = vmax; if (gap < 70) t = Math.min(t, Math.max(0, gv + (gap - 7 - Math.max(0, gv) * 0.9) * 0.55)); const a = clamp((t - this.u) * 0.9, -6.5, 2); this.u = Math.max(0, this.u + a * dt); this.brake = damp(this.brake, a < -0.8 ? 1 : 0, 9, dt); this.throttle = a > 0 ? 0.4 : 0; void this.v0;
    this.s += this.dir * this.u * dt; const want = this.dir * LANE; const o = { x: 0, y: 0, z: 0 }; this.l = damp(this.l, want, 1.1, dt); R.pos(this.s, this.l, o); this.x = o.x; this.z = o.z; this.y = R.surface(this.s, this.l); const th = wrapPi(R.heading(this.s) + (this.dir < 0 ? Math.PI : 0)); this.h = wrapPi(this.h + wrapPi(th - this.h) * (1 - Math.exp(-4 * dt))); this.v = 0; this.r = this.dir * R.curv(this.s) * this.u; this.steer = clamp(this.dir * R.curv(this.s) * this.c.wb * 1.05, -0.5, 0.5); const g = R.grade(this.s) * this.dir; this.slopeP = g; this.slopeR = ((R.surface(this.s, this.l + 0.4) - R.surface(this.s, this.l - 0.4)) / 0.8) * this.dir; this.ax = a; this.pitch = damp(this.pitch, a * 0.004, 6, dt); this.roll = damp(this.roll, this.u * this.r * 0.006, 5, dt); for (let i = 0; i < 4; i++) this.w[i] = this.u / this.c.Rf;
  }
}
export class Traffic {
  cars: Mover[] = []; private pool: Mover[] = []; density = 1; group = new THREE.Group(); enabled = true; near: { pass: number; miss: number } = { pass: 0, miss: 0 }; private seen = new Set<Mover>();
  constructor(private R: Route, private rich: number) {}
  async load(n: number) { for (let i = 0; i < n; i++) { const n0 = i % 3, k = KINDS[n0], look = k.looks[Math.floor(i / 3) % k.looks.length], v = new Mover(k.spec, this.R), m = new CarModel(k.spec, this.rich); await m.load(this.rich ? [0, 1, 2] : [1, 2]); m.dress({ ...stock(k.spec), paint: look[0], livery: look[1], stripeCol: look[2], rim: look[3], finish: look[4], num: (i * 37 + 5) % 98 + 1, plate: `${k.plates} ${(i * 7919 + 3407) % 9000 + 1000}` }); m.u.uDirt.value = 0.05; m.root.visible = false; m.makeFar(); v.model = m; this.group.add(m.root); this.pool.push(v); } }
  clear() { for (const c of this.cars) { c.model.root.visible = false; this.pool.push(c); } this.cars.length = 0; }
  private spawn(s: number, dir: number) { const i = (Math.random() * this.pool.length) | 0, v = this.pool.splice(i, 1)[0]; if (!v) return; v.start(s, dir, 18 + Math.random() * 5); v.model.root.visible = true; this.cars.push(v); }
  /** Shows each car with as much detail as the camera can see. near: below 1 for a long lens; still: photos and replays, where there is time for more. */
  look(cam: THREE.Vector3, near: number, still: boolean) { for (const c of this.cars) { const m = c.model, d = m.root.position.distanceTo(cam) * near; m.detail(d, this.rich > 1 || still ? 70 : 42, this.rich > 1 ? 32 : this.rich || still ? 16 : 0, 99); m.root.visible = d < 480; m.shadow.visible = d < 120; } }
  /** Fills the road around the player and keeps everyone apart. others: player and rivals. */
  update(dt: number, p: Vehicle, others: Vehicle[], wet: number, head: number) {
    const R = this.R, max = this.enabled ? Math.round(this.density * 7) : 0; for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i], d = c.s - p.s; if (d < -140 || d > 520 || c.s < 12 || c.s > R.length - 25 || (max === 0 && Math.abs(d) > 60)) { c.model.root.visible = false; this.seen.delete(c); this.pool.push(c); this.cars.splice(i, 1); } }
    if (this.cars.length < max && this.pool.length && Math.random() < dt * 1.3) { const s = p.s + 230 + Math.random() * 240, dir = Math.random() < 0.6 ? -1 : 1; if (s < R.length - 60 && s > 30 && !this.cars.some(c => c.dir === dir && Math.abs(c.s - s) < 45)) this.spawn(s, dir); }
    for (const c of this.cars) {
      let gap = 1e3, gv = 0; const chk = (o: Vehicle) => { if (o === c) return; const d = (o.s - c.s) * c.dir; if (d > 0 && d < 70 && Math.abs(o.l - c.l) < 1.75) { const g = d - (o.c.len + c.c.len) / 2; if (g < gap) { gap = g; gv = o.u * Math.cos(o.h - c.h); } } }; for (const o of this.cars) chk(o); for (const o of others) chk(o); c.move(dt, gap, gv, wet); for (const o of others) if (!o.ghost && Math.abs(o.s - c.s) < 7 && collide(o, c, dt)) c.loose = Math.max(c.loose, 0.8);
      const d = c.s - p.s; if (c.dir < 0 && Math.abs(d) < 3 && !this.seen.has(c)) { this.seen.add(c); this.near.pass++; const w = Math.abs(c.l - p.l) - (c.c.wid + p.c.wid) / 2; if (w < 0.55 && w > 0 && p.speed > 22 && c.loose <= 0) this.near.miss++; } if (Math.abs(d) > 20) this.seen.delete(c);
      const m = c.model; m.sync(c, dt); m.lights(head);
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const a = this.cars[i], b = this.cars[j]; if ((a.loose > 0 || b.loose > 0) && Math.abs(a.s - b.s) < 6) collide(a, b, dt); } void smooth;
  }
}
