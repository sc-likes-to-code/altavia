import * as THREE from 'three';
import { clamp, damp, smooth, wrapPi } from '../core/math';
import { CarModel } from '../car/model';
import { collide, Vehicle } from '../car/physics';
import { CARS, CarSpec, stock } from '../car/specs';
import { LANE, Route } from '../world/route';

const base = (id: string, o: Partial<CarSpec>): CarSpec => ({ ...CARS[0], id, maker: '', spokes: 'plain', rim: '#7d8084', caliper: '#333333', trim: '#3a3632', ...o });
export const KINDS: { spec: CarSpec; paints: string[]; plates: string }[] = [
  { spec: base('hatch', { mass: 960, len: 3.7, wid: 1.66, wb: 2.38, tf: 1.41, tr: 1.41, Rf: 0.295, Rr: 0.295, ax: [1.15, -1.23], cyl: 4 }), paints: ['#c9d3d6', '#a8412f', '#d8c48a', '#3f6f78', '#e6e2d8', '#7f9c7a'], plates: 'TO' },
  { spec: base('estate', { mass: 1650, len: 4.62, wid: 1.84, wb: 2.8, tf: 1.59, tr: 1.59, Rf: 0.345, Rr: 0.345, ax: [1.41, -1.39], cyl: 4 }), paints: ['#2d3b4a', '#6c7072', '#1c1e21', '#e2e0da', '#4c5a48', '#8a5a3c'], plates: 'MI' },
  { spec: base('van', { mass: 1900, len: 4.85, wid: 1.9, wb: 3.05, tf: 1.65, tr: 1.65, Rf: 0.325, Rr: 0.325, ax: [1.605, -1.445], cyl: 4 }), paints: ['#e8e6df', '#d9d4c5', '#3d5c86', '#b8b23e'], plates: 'BG' },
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
  async load(n: number) { for (let i = 0; i < n; i++) { const k = KINDS[[0, 1, 0, 2, 1][i % 5]], v = new Mover(k.spec, this.R), m = new CarModel(k.spec, this.rich); await m.load(this.rich ? [0, 1] : [1]); m.dress({ ...stock(k.spec), paint: k.paints[(i * 7 + 2) % k.paints.length], finish: i % 3 ? 'gloss' : 'metallic', plate: `${k.plates} ${(i * 7919 + 3407) % 9000 + 1000}` }); m.u.uDirt.value = 0.12; m.root.visible = false; m.makeFar(); v.model = m; this.group.add(m.root); this.pool.push(v); } }
  clear() { for (const c of this.cars) { c.model.root.visible = false; this.pool.push(c); } this.cars.length = 0; }
  private spawn(s: number, dir: number) { const i = (Math.random() * this.pool.length) | 0, v = this.pool.splice(i, 1)[0]; if (!v) return; v.start(s, dir, (v.c.id === 'van' ? 15 : 17) + Math.random() * 5); v.model.root.visible = true; this.cars.push(v); }
  /** Fills the road around the player and keeps everyone apart. others: player and rivals. */
  update(dt: number, p: Vehicle, others: Vehicle[], wet: number, head: number, lead: number, camPos: THREE.Vector3) {
    const R = this.R, max = this.enabled ? Math.round(this.density * 7) : 0; for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i], d = c.s - p.s; if (d < -140 || d > 520 || c.s < 12 || c.s > R.length - 25 || (max === 0 && Math.abs(d) > 60)) { c.model.root.visible = false; this.seen.delete(c); this.pool.push(c); this.cars.splice(i, 1); } }
    if (this.cars.length < max && this.pool.length && Math.random() < dt * 1.3) { const s = p.s + 230 + Math.random() * 240, dir = Math.random() < 0.6 ? -1 : 1; if (s < R.length - 60 && s > 30 && !this.cars.some(c => c.dir === dir && Math.abs(c.s - s) < 45)) this.spawn(s, dir); }
    for (const c of this.cars) {
      let gap = 1e3, gv = 0; const chk = (o: Vehicle) => { if (o === c) return; const d = (o.s - c.s) * c.dir; if (d > 0 && d < 70 && Math.abs(o.l - c.l) < 1.75) { const g = d - (o.c.len + c.c.len) / 2; if (g < gap) { gap = g; gv = o.u * Math.cos(o.h - c.h); } } }; for (const o of this.cars) chk(o); for (const o of others) chk(o); c.move(dt, gap, gv, wet); for (const o of others) if (!o.ghost && Math.abs(o.s - c.s) < 7 && collide(o, c, dt)) c.loose = Math.max(c.loose, 0.8);
      const d = c.s - p.s; if (c.dir < 0 && Math.abs(d) < 3 && !this.seen.has(c)) { this.seen.add(c); this.near.pass++; const w = Math.abs(c.l - p.l) - (c.c.wid + p.c.wid) / 2; if (w < 0.55 && w > 0 && p.speed > 22 && c.loose <= 0) this.near.miss++; } if (Math.abs(d) > 20) this.seen.delete(c);
      const m = c.model; m.sync(c, dt, c.loose > 0 ? 0 : 0); void lead; m.lights(head); const dist = m.root.position.distanceTo(camPos); if (dist > (this.rich > 1 ? 70 : 42)) m.showFar(true); else { m.showFar(false); if (m.has(0)) m.show(dist < (this.rich > 1 ? 32 : 16) ? 0 : 1); } m.root.visible = dist < 480; m.shadow.visible = dist < 120;
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const a = this.cars[i], b = this.cars[j]; if ((a.loose > 0 || b.loose > 0) && Math.abs(a.s - b.s) < 6) collide(a, b, dt); } void smooth;
  }
}
