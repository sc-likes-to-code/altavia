import * as THREE from 'three';
import { clamp, rng, TAU } from '../core/math';
import { Build } from './build';
import type { Route } from './route';
import type { Solid } from './solids';

type C3 = [number, number, number]; type Mats = Record<string, THREE.Material>;
/** What each loose thing weighs, how wide it is to a car bumper, and where its middle is. */
interface Kind { kg: number; r: number; mid: number; low: number; make(b: Build): void }
const pot = (seed: number) => (b: Build) => { const r = rng(seed); b.tint = [0.75, 0.42, 0.28]; b.lathe('rooftile', 0, 0, 0, [[0, 0.01], [0.2, 0], [0.3, 0.45], [0.33, 0.47], [0.33, 0.53], [0.27, 0.53], [0.25, 0.46], [0, 0.46]], 12); for (let k = 0; k < 26; k++) { const a = r() * TAU, q = r() * 0.3, y = 0.5 + r() * 0.5, z = 0.08 + r() * 0.08, c = r(); b.tint = c < 0.7 ? [0.07, 0.14, 0.035] : c < 0.86 ? [0.6, 0.06, 0.1] : [0.7, 0.55, 0.2]; const x0 = Math.sin(a) * q, z0 = Math.cos(a) * q, d = r() * 3, A: C3 = [x0 - z * Math.cos(d), y - z, z0 - z * Math.sin(d)], B: C3 = [x0 + z * Math.cos(d), y - z * 0.6, z0 + z * Math.sin(d)], C: C3 = [x0 + z * Math.cos(d), y + z, z0 + z * Math.sin(d) - 0.03], D: C3 = [x0 - z * Math.cos(d), y + z * 0.8, z0 - z * Math.sin(d) - 0.03]; b.quad('paint', A, B, C, D); b.quad('paint', B, A, D, C); } };
const umbrella = (c: C3) => (b: Build) => { b.tint = [0.4, 0.26, 0.14]; b.lathe('wood', 0, 0, 0, [[0.03, 0], [0.03, 2.5]], 6); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, e = (k + 1) / 8 * TAU, R = 1.45; b.tint = c; const A: C3 = [Math.sin(a) * R, 2.1, Math.cos(a) * R], B: C3 = [Math.sin(e) * R, 2.1, Math.cos(e) * R]; b.tri('paint', A, B, [0, 2.65, 0]); b.tri('paint', B, A, [0, 2.6, 0]); b.quad('paint', [A[0], 1.92, A[2]], [B[0], 1.92, B[2]], B, A); } };
export const KINDS: Record<string, Kind> = {
  table: { kg: 32, r: 0.4, mid: 0.4, low: 0.4, make: b => { b.tint = [0.7, 0.68, 0.64]; b.lathe('ashlar', 0, 0.72, 0, [[0, 0], [0.42, 0], [0.42, 0.035], [0, 0.036]], 16); b.tint = [1, 1, 1]; b.lathe('iron', 0, 0, 0, [[0.24, 0], [0.22, 0.03], [0.03, 0.06], [0.03, 0.72]], 10); } },
  chair: { kg: 7, r: 0.24, mid: 0.42, low: 0.2, make: b => { b.tint = [0.36, 0.21, 0.1]; b.box('wood', 0, 0.44, 0, 0.42, 0.03, 0.42, ''); b.box('wood', 0, 0.7, -0.19, 0.4, 0.2, 0.025, ''); b.tint = [1, 1, 1]; for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) b.box('iron', x, 0, z, 0.025, z < 0 ? 0.9 : 0.44, 0.025); } },
  shadeA: { kg: 14, r: 0.07, mid: 1.3, low: 0.35, make: umbrella([0.75, 0.68, 0.55]) }, shadeB: { kg: 14, r: 0.07, mid: 1.3, low: 0.35, make: umbrella([0.5, 0.08, 0.07]) },
  potA: { kg: 55, r: 0.33, mid: 0.35, low: 0.3, make: pot(11) }, potB: { kg: 55, r: 0.33, mid: 0.35, low: 0.3, make: pot(29) },
  bench: { kg: 48, r: 0.5, mid: 0.45, low: 0.3, make: b => { b.tint = [0.36, 0.2, 0.1]; for (let k = 0; k < 4; k++) b.box('wood', 0, 0.42, -0.18 + k * 0.12, 1.7, 0.035, 0.09, ''); for (let k = 0; k < 3; k++) b.box('wood', 0, 0.56 + k * 0.13, -0.27 - k * 0.03, 1.7, 0.09, 0.03, ''); b.tint = [1, 1, 1]; for (const x of [-0.7, 0.7]) { b.box('iron', x, 0, 0.12, 0.05, 0.42, 0.06); b.box('iron', x, 0, -0.27, 0.05, 0.92, 0.05); b.box('iron', x, 0.36, -0.07, 0.05, 0.05, 0.42); } } },
  marker: { kg: 6, r: 0.07, mid: 0.5, low: 0.06, make: b => { b.tint = [0.9, 0.9, 0.88]; b.box('paint', 0, 0, 0, 0.1, 0.95, 0.07); b.tint = [0.04, 0.04, 0.04]; b.box('paint', 0, 0.68, 0, 0.106, 0.2, 0.076); b.tint = [1, 0.32, 0.05]; b.box('reflect', 0, 0.74, 0.04, 0.05, 0.09, 0.01, ''); } },
};
export interface Spot { kind: string; x: number; y: number; z: number; yaw: number }
class Item implements Solid {
  vx = 0; vz = 0; vy = 0; r: number; kg: number; box?: { a: number; b: number; h: number }; off = false; home: Spot; y: number; q = new THREE.Quaternion(); w = new THREE.Vector3(); awake = false; moved = false; still = 0; cool = 0; s = -1;
  constructor(public set: PropSet, public k: Kind, public name: string, public i: number, public x: number, public z: number, h: Spot) { this.home = h; this.y = h.y; this.r = k.r; this.kg = k.kg; if (name === 'bench') this.box = { a: 0.22, b: 0.85, h: -h.yaw }; this.q.setFromAxisAngle(UP, h.yaw); }
  /** Thrown by a car: it takes the push, hops and tumbles. */
  knock = (dvx: number, dvz: number, sp: number) => {
    if (this.off) return; const n = Math.hypot(dvx, dvz) || 1, k = 1.02 + Math.random() * 0.22; this.vx += dvx * k + (Math.random() - 0.5) * n * 0.16; this.vz += dvz * k + (Math.random() - 0.5) * n * 0.16; const side = (Math.random() < 0.5 ? -1 : 1) * (this.name[0] === 's' ? 0.55 : 0.12) * n; this.vx += -dvz / n * side; this.vz += dvx / n * side; const v = Math.hypot(this.vx, this.vz), top = sp * 1.35 + 2; if (v > top) { this.vx *= top / v; this.vz *= top / v; } this.vy = Math.max(this.vy, Math.min(5.5, n * (0.1 + Math.random() * 0.16)));
    const t = Math.min(11, n * 0.62 / Math.max(0.5, this.k.mid * 1.6)); this.w.set(dvz / n * t, (Math.random() - 0.5) * t * 0.8, -dvx / n * t); this.awake = true; this.moved = true; this.still = 0; this.off = true; this.cool = this.name[0] === 's' ? 0.9 : 0.16; if (!this.set.live.includes(this)) this.set.live.push(this); this.set.onKnock?.(this.name, n);
  };
}
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3();
/** Loose furniture that shares meshes: one instanced draw per material and kind. */
export class PropSet {
  group = new THREE.Group(); items: Item[] = []; live: Item[] = []; onKnock?: (name: string, v: number) => void; private meshes = new Map<string, THREE.InstancedMesh[]>();
  constructor(private R: Route, spots: Spot[], mats: Mats, cull = true) {
    const by = new Map<string, Spot[]>(); for (const s of spots) { const l = by.get(s.kind); if (l) l.push(s); else by.set(s.kind, [s]); }
    for (const [name, L] of by) { const k = KINDS[name], b = new Build(); k.make(b); const ms = b.geometries().map(([m, g]) => { const im = new THREE.InstancedMesh(g, mats[m], L.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = cull; im.name = 'prop'; this.group.add(im); return im; }); this.meshes.set(name, ms); L.forEach((h, i) => { const it = new Item(this, k, name, i, h.x, h.z, h); this.items.push(it); R.solids.add(it); this.write(it); }); for (const im of ms) { im.computeBoundingSphere(); im.boundingSphere!.radius += 25; } }
  }
  /** The body turns about its middle; the mesh has its origin at the foot. */
  private write(o: Item) { P.set(0, -o.k.mid, 0).applyQuaternion(o.q); P.x += o.x; P.y += o.y + o.k.mid; P.z += o.z; M.compose(P, o.q, ONE); for (const im of this.meshes.get(o.name)!) { im.setMatrixAt(o.i, M); im.instanceMatrix.needsUpdate = true; } }
  update(dt: number) {
    if (!dt) return; const R = this.R;
    for (let n = this.live.length - 1; n >= 0; n--) {
      const o = this.live[n]; if (o.cool > 0 && (o.cool -= dt) <= 0) o.off = false;
      const p = R.project(o.x, o.z, o.s < 0 ? -1 : o.s), L = R.limits(p.s), h = R.heading(p.s); o.s = p.s; o.vy -= 9.81 * dt; let x = o.x + o.vx * dt, z = o.z + o.vz * dt; o.y += o.vy * dt;
      const l = p.l + (o.vx * Math.cos(h) + o.vz * Math.sin(h)) * dt, m = 0.25, c = clamp(l, L[0] + m, L[1] - m + (R.soft(p.s) ? 1.5 : 0)); if (c !== l && o.y < R.surface(p.s, p.l) + 2.5) { const vn = o.vx * Math.cos(h) + o.vz * Math.sin(h); o.vx -= Math.cos(h) * vn * 1.35; o.vz -= Math.sin(h) * vn * 1.35; x += Math.cos(h) * (c - l); z += Math.sin(h) * (c - l); }
      // how low its lowest point sits, given how far it has tipped over
      V.copy(UP).applyQuaternion(o.q); const tip = Math.abs(V.y), reach = V.y > 0 ? o.k.mid * tip + o.k.low * (1 - tip) : o.k.mid * 0.9 * tip + o.k.low * (1 - tip), floor = R.surface(p.s, c) + reach - o.k.mid;
      if (o.y < floor) { o.y = floor; if (o.vy < -0.8) { o.vy *= -0.28; o.w.multiplyScalar(0.72); } else o.vy = 0; const f = Math.exp(-dt * 3.4), sp = Math.hypot(o.vx, o.vz), g = Math.max(0, sp - 3.2 * dt) / Math.max(sp, 1e-3); o.vx *= g * f; o.vz *= g * f; o.w.multiplyScalar(Math.exp(-dt * 4)); if (tip < 0.98 && tip > 0.04) { P.crossVectors(UP, V).normalize().multiplyScalar((tip > 0.8 && V.y > 0 ? -1 : 1) * 9 * dt); o.w.add(P); } }
      const w = o.w.length(); if (w > 1e-4) o.q.premultiply(Q.setFromAxisAngle(P.copy(o.w).divideScalar(w), w * dt)).normalize(); R.solids.move(o, x, z); o.still = Math.hypot(o.vx, o.vz) < 0.12 && w < 0.7 && Math.abs(o.vy) < 0.2 ? o.still + dt : 0; this.write(o);
      if (o.still > 0.35 || o.y < -40) { o.vx = o.vz = o.vy = 0; o.awake = false; o.off = false; o.w.set(0, 0, 0); if (o.name !== 'marker') { o.box = undefined; o.r = Math.max(o.k.r, 0.25); } this.live.splice(n, 1); }
    }
  }
  /** Puts everything back where it belongs. far: only things at least this far from (x, z). */
  tidy(x = 0, z = 0, far = 0) { for (const o of this.items) if (o.moved && (!far || Math.hypot(o.x - x, o.z - z) > far)) { this.R.solids.move(o, o.home.x, o.home.z); o.y = o.home.y; o.vx = o.vy = o.vz = 0; o.w.set(0, 0, 0); o.q.setFromAxisAngle(UP, o.home.yaw); o.moved = o.awake = o.off = false; o.s = -1; o.r = o.k.r; if (o.name === 'bench') o.box = { a: 0.22, b: 0.85, h: -o.home.yaw }; const i = this.live.indexOf(o); if (i >= 0) this.live.splice(i, 1); this.write(o); } }
}
/** The reflector posts along the hill side of the open road. */
export function markers(R: Route): Spot[] {
  const L: Spot[] = [], o = { x: 0, y: 0, z: 0 }; for (let s = 32; s < R.length; s += 32) if (!R.rightWall(s) && !R.inside('tunnel', s, 16) && !R.inside('village', s, 6) && !R.inside('arch', s, 4) && !R.inside('viaduct', s, 4)) { R.pos(s, 0, o); const h = R.heading(s); L.push({ kind: 'marker', x: o.x + Math.cos(h) * 5.45, y: R.surface(s, 5), z: o.z + Math.sin(h) * 5.45, yaw: -h }); } return L;
}
