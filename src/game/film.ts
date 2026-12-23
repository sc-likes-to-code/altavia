import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { Driver, type Line } from '../car/driver';
import type { CarModel } from '../car/model';
import type { Vehicle } from '../car/physics';
import type { Route } from '../world/route';

const LANE = 1.85, SPEED = 27; interface View { a: number; x: number; h: number; fov: number; /** What it looks at: metres ahead of the car, to its right and up. */ ta: number; tx: number; ty: number }
const mix = (a: View, b: View, k: number) => Object.fromEntries(Object.keys(a).map(q => [q, lerp((a as any)[q], (b as any)[q], k)])) as unknown as View;
/** Seconds, first and last view. The camera moves from one to the other. No views means a camera standing at the roadside. */
const SHOTS: [number, View?, View?][] = [
  [4.2, { a: 6.4, x: 2.7, h: 1.25, fov: 46, ta: 0, tx: 0.9, ty: 0.6 }, { a: 5.3, x: 2.3, h: 0.8, fov: 43, ta: 0, tx: 0.45, ty: 0.6 }],
  [3.6],
  [3.2, { a: 2.6, x: -2.35, h: 0.5, fov: 46, ta: 0.7, tx: 0, ty: 0.5 }, { a: 1.5, x: -2.5, h: 0.42, fov: 42, ta: 0.95, tx: 0, ty: 0.42 }],
  [3.8, { a: -6.6, x: -2.2, h: 1.3, fov: 50, ta: 1, tx: -0.6, ty: 0.8 }, { a: -5, x: 0.9, h: 0.7, fov: 52, ta: 2, tx: 0, ty: 0.85 }],
  [4.6, { a: -8, x: -0.6, h: 2, fov: 52, ta: 5, tx: 0, ty: 0.8 }, { a: -14, x: -2.4, h: 5.6, fov: 50, ta: 9, tx: 0, ty: 0 }],
];

/** The live film behind "Press any key": the player's own car driving beside the lake, cut like a trailer. */
export class Film {
  i = 0; private t = 0; private d: Driver; private from: number; private post = new THREE.Vector3(); private p = { x: 0, y: 0, z: 0 }; private look = new THREE.Vector3(); fresh = true;
  constructor(private R: Route, private line: Line) { const s = R.stages[0]; this.from = s.s0 + (s.s1 - s.s0) * 0.42; this.d = this.driver(); }
  private driver() { return new Driver(this.line, { lat: 0.6, brk: 0.6, top: 60, race: false }); }
  start(v: Vehicle) { this.i = 0; this.t = 0; this.fresh = true; this.d = this.driver(); v.place(this.from, LANE, SPEED); }
  /** Drives on, and cuts to the next shot when its time is up. */
  drive(v: Vehicle, dt: number) { this.t += dt; if (this.t > SHOTS[this.i][0]) { this.t = 0; this.fresh = true; this.i++; if (this.i >= SHOTS.length) this.start(v); if (!SHOTS[this.i][1]) this.stand(v.s + 54); } return this.d.drive(v, dt, 1e3, 0, SPEED); }
  private put(s: number, l: number, h: number, out: THREE.Vector3) { const R = this.R, [a, b] = R.limits(s); l = clamp(l, a + 0.5, b - 0.5); R.pos(s, l, this.p); return out.set(this.p.x, R.surface(s, l) + h, this.p.z); }
  private stand(s: number) { this.put(s, 9, 0.75, this.post); }
  shoot(c: THREE.PerspectiveCamera, v: Vehicle, m: CarModel) {
    const [T, a, b] = SHOTS[this.i], r = m.root.position, tall = c.aspect < 1 ? 1.45 : 1; let fov: number; const k = clamp(this.t / T), e = k * k * (3 - 2 * k);
    if (a && b) { const w = mix(a, b, e), h = this.R.heading(v.s), sx = Math.sin(h), cz = Math.cos(h); this.put(v.s + w.a, v.l + w.x, w.h, c.position); const tx = tall > 1 ? 0 : w.tx; this.look.set(r.x + sx * w.ta + cz * tx, r.y + w.ty, r.z - cz * w.ta + sx * tx); fov = w.fov * tall; } else { c.position.copy(this.post); this.look.set(r.x, r.y + 0.7, r.z); fov = clamp(540 / Math.max(6, this.post.distanceTo(r)), 20, 62) * (tall > 1 ? 1.2 : 1); }
    c.lookAt(this.look); c.fov = Math.min(88, fov); c.near = 0.1; c.updateProjectionMatrix(); c.updateMatrixWorld(); const cut = this.fresh; this.fresh = false; return cut;
  }
}
