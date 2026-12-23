import { isTouch } from '../core/settings';
import * as THREE from 'three';
import { settings } from '../core/settings';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math';
import type { CarModel } from '../car/model';
import type { Vehicle } from '../car/physics';
import type { Route } from '../world/route';

export const CAMS = ['Chase', 'Far chase', 'Bonnet', 'Bumper', 'Driver’s seat', 'Roadside'];
/** All the views of a moving car. Inside views are bolted to the body so they move with it. */
export class CameraRig {
  mode = 0; private yaw = 0; private px = 0; private py = 0; private pz = 0; private init = true; private fov = 62; private shake = 0; private t = 0; private side = new THREE.Vector3(); private sideS = -1e9; private look = new THREE.Vector3(); private v = new THREE.Vector3(); private w = new THREE.Vector3(); crash = 0; private crashA = 0; orbit = { on: false, a: 0.6, h: 0.35, d: 5.4, ty: 0.55, f: 0, g: 0, rx: 0, ry: 0 }; private kick = 0; private yp = 0; private q = new THREE.Quaternion();
  constructor(public cam: THREE.PerspectiveCamera, private R: Route) {}
  private at = -1;
  reset() { this.init = true; this.cine = null; this.crash = 0; this.sideS = -1e9; }
  bump(v: number) { this.shake = Math.min(1, this.shake + v); }
  /** Looking out of the rear camera on the tail of the car. */
  rear = false; /** A fixed trackside camera that films the car crossing the line. */ private cine: THREE.Vector3 | null = null;
  /** Sitting in the parked car from the garage, whatever view is used for driving. */ seat = false;
  /** The cabin is still on its way: until it is here, the driver's seat looks out over the bonnet. */ wait = false;
  get inside() { return !this.orbit.on && !this.cine && !this.rear && this.crash <= 0 && (this.seat || this.mode === 4 && !this.wait); }
  get onBody() { return !this.orbit.on && !this.cine && this.crash <= 0 && (this.rear || this.seat || this.mode >= 2 && this.mode <= 4); }
  /** Puts the trackside camera a little way down the road from the car. */
  film(line: number, s: number) { const R = this.R, p = { x: 0, y: 0, z: 0 }; s = line + 9.5 + Math.max(0, Math.round((s - line - 9.5) / 7)) * 7; /* between two flags */ const l = Math.min(4.75, R.limits(s)[1] - 0.75); R.pos(s, l, p); this.cine = new THREE.Vector3(p.x, R.surface(s, l) + 0.75, p.z); this.fov = 24; }
  cut() { this.cine = null; this.init = true; }
  startCrash() { this.crash = 2.4; this.crashA = 0; }
  update(v: Vehicle, m: CarModel, dt: number, look: { x: number; y: number }, back: boolean) {
    this.at = v.s; const c = this.cam, S = settings, root = m.root.position, kmh = v.kmh; this.t += dt; if (!isFinite(root.x)) return; const still = S.reducedMotion;
    this.rear = false; const base = S.fov; let fov = base; let near = 0.18; const lx = look.x, ly = look.y;
    if (this.orbit.on) { const o = this.orbit, a = o.a + v.h, ch = Math.cos(o.h), fx = root.x + Math.sin(v.h) * o.f + Math.cos(v.h) * o.g, fz = root.z - Math.cos(v.h) * o.f + Math.sin(v.h) * o.g; this.v.set(fx + Math.sin(a) * ch * o.d, root.y + o.ty + Math.sin(o.h) * o.d, fz - Math.cos(a) * ch * o.d); this.keep(this.v, 0.25, true); { const h = this.R.heading(v.s), sx = Math.sin(h), cz = Math.cos(h), dx = this.v.x - fx, dz = this.v.z - fz, lat = dx * cz + dz * sx, al = dx * sx - dz * cz, D = ch * o.d, w = Math.sqrt(Math.max(al * al, D * D - lat * lat)), k = smooth(0, 0.4 * D, Math.abs(al)) * (w - Math.abs(al)) * Math.sign(al); this.v.x += sx * k; this.v.z -= cz * k; } if (this.init) { c.position.copy(this.v); this.look.set(fx, root.y + o.ty, fz); } c.position.lerp(this.v, 1 - Math.exp(-5 * dt)); this.look.lerp(this.w.set(fx, root.y + o.ty, fz), 1 - Math.exp(-7 * dt)); c.lookAt(this.look); c.rotateX(-o.rx); c.rotateY(-o.ry); fov = 38; this.init = false; near = 0.06; this.yaw = v.h; }
    else if (this.cine) { c.position.copy(this.cine); const d = this.cine.distanceTo(root); this.w.set(root.x, root.y + 0.8 + smooth(5, 26, d) * 1.9, root.z); c.lookAt(this.w); fov = clamp(620 / Math.max(6, d), 24, 66); this.init = true; }
    else if (this.crash > 0) { this.crash -= dt; this.crashA += dt * 0.35; const a = v.h + 2.2 + this.crashA; this.v.set(root.x + Math.sin(a) * 6, root.y + 1.5, root.z - Math.cos(a) * 6); this.keep(this.v, 0.5); c.position.lerp(this.v, 1 - Math.exp(-3 * dt)); c.lookAt(root.x, root.y + 0.6, root.z); fov = 48; if (this.crash <= 0) this.init = true; }
    else if ((this.rear = back)) { // the camera above the number plate
      m.root.updateMatrixWorld(true); c.position.copy(m.root.localToWorld(this.v.set(0, 0.98, m.c.len / 2 + 0.06))); m.root.getWorldQuaternion(this.q); c.quaternion.copy(this.q); c.rotateY(Math.PI + clamp(-lx, -1.2, 1.2)); c.rotateX(-0.12 - ly * 0.4); fov = c.aspect < 1 ? 88 : 68; near = 0.05; if (this.fov < fov - 3 || this.fov > fov + 3) this.fov = fov; this.init = true; this.yaw = v.h; this.sideS = -1e9; }
    else if (this.mode === 5 && !this.seat) { if (this.sideS < v.s - 26 || this.sideS > v.s + 130) { const ahead = 34 + kmh * 0.42, s = v.s + ahead, l = this.R.limits(s), sd = this.R.curv(s) > 0 ? -1 : 1, p = { x: 0, y: 0, z: 0 }; this.R.pos(s, sd < 0 ? l[0] + 0.7 : l[1] - 0.7, p); this.side.set(p.x, this.R.surface(s, 0) + 0.9 + Math.random() * 1.4, p.z); this.sideS = s; } c.position.copy(this.side); c.lookAt(root.x, root.y + 0.7, root.z); const d = this.side.distanceTo(root); fov = clamp(560 / Math.max(6, d), 14, 62); }
    else if (this.mode >= 2 || this.seat) {
      const mode = this.seat ? 4 : this.mode === 4 && this.wait ? 2 : this.mode, K = m.c.cam, p = mode === 2 ? K.hood : mode === 4 ? K.cock : [0, 0.52, -m.c.len / 2 - 0.12]; m.root.updateMatrixWorld(true); this.v.set(p[0], p[1], p[2]); const b = mode === 3 ? m.root : m.body; b.localToWorld(this.v); c.position.copy(this.v); b.getWorldQuaternion(this.q); c.quaternion.copy(this.q);
      const lean = this.seat ? 0 : mode === 4 ? clamp(-v.steer * 0.35 - v.r * 0.06, -0.22, 0.22) : 0; this.yp = damp(this.yp, clamp(-lx, -2.4, 2.4) + lean, 12, dt); if (this.seat) c.rotateY(c.aspect < 1 ? -0.1 : -Math.min(400, innerWidth * 0.44) / innerWidth * 1.05 - 0.2); c.rotateY(this.yp); c.rotateX(-ly * 0.6 + (this.seat ? c.aspect < 1 ? -0.46 : -0.3 : mode === 4 ? -0.07 : -0.03)); if (this.seat) fov = c.aspect < 1 ? 96 : 70; else fov = base + 4 + smooth(80, 280, kmh) * 9; near = 0.05; this.init = true; this.yaw = v.h;
    } else {
      const far = this.mode === 1, [D, H] = m.c.cam.chase, port = c.aspect < 1 ? 1.25 : 1; const slide = v.u > 3 ? clamp(Math.atan2(v.v, v.u), -0.6, 0.6) : 0; const dir = v.h + slide * 0.55; if (this.init) { this.yaw = v.h; this.init = false; this.py = root.y; this.kick = 0; } this.yaw += wrapPi(dir - this.yaw) * (1 - Math.exp(-(5.2 + kmh * 0.012) * dt)); this.kick = damp(this.kick, clamp(v.ax * 0.028, -0.42, 0.34), 4, dt); this.py = damp(this.py, root.y, 13, dt);
      const a = this.yaw + lx, d = (D + (far ? 2.4 : 0) + this.kick + smooth(60, 260, kmh) * 0.35) * port, h = (H + (far ? 0.75 : 0)) * (1 + (port - 1) * 0.5) + ly * 3.2; this.v.set(root.x - Math.sin(a) * d, this.py + h, root.z + Math.cos(a) * d); this.keep(this.v, 0.45); c.position.copy(this.v); const ah = 3.2 + smooth(0, 200, kmh) * 2.5, k = Math.abs(lx) > 0.02 ? 1 - smooth(0.2, 1.2, Math.abs(lx)) : 1; const py = clamp(v.slopeP, -0.2, 0.2) * ah; c.lookAt(root.x + Math.sin(this.yaw) * ah * k, this.py + (c.aspect < 1 ? (isTouch ? -0.62 : 0.45) : 0.92) + py * 0.8, root.z - Math.cos(this.yaw) * ah * k); fov = base * (c.aspect < 1 ? 1.12 : 1) + smooth(70, 290, kmh) * 15; if (!still) c.rotateZ(clamp(-v.ay * 0.0016, -0.02, 0.02));
    }
    this.shake = damp(this.shake, 0, 4.5, dt); if (!still && !this.orbit.on && !this.cine && (this.mode !== 5 || this.rear)) { const amp = S.camShake * (this.shake * 0.05 + smooth(110, 300, kmh) * 0.0028 + v.shoulder * smooth(5, 30, v.speed) * 0.007 + v.scrape * 0.01) * (this.mode >= 2 ? 0.6 : 1), t = this.t; if (amp > 1e-4) { c.rotateX(amp * (Math.sin(t * 47) + Math.sin(t * 71.3) * 0.6)); c.rotateY(amp * (Math.sin(t * 53.1 + 1) + Math.sin(t * 83) * 0.5)); } }
    this.fov = damp(this.fov, fov, this.mode === 5 ? 6 : 5, dt); if (Math.abs(c.fov - this.fov) > 0.01 || c.near !== near) { c.fov = this.fov; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  /** Keeps the camera on our side of walls, above ground and below tunnel roofs. */
  keep(p: THREE.Vector3, pad: number, loose = false, at = this.at) { const R = this.R, q = R.project(p.x, p.z, at), L = R.limits(q.s), tun = R.inside('tunnel', q.s, 1); const l = clamp(q.l, L[0] + pad, L[1] - pad + (loose && R.soft(q.s) ? 0.6 : 0)); if (loose) p.y += Math.min(1.4, Math.abs(l - q.l) * 0.12);      // no room to stand back: look from higher up instead
    if (l !== q.l) { const h = R.heading(q.s); p.x += Math.cos(h) * (l - q.l); p.z += Math.sin(h) * (l - q.l); } const g = R.surface(q.s, l); p.y = Math.max(p.y, g + 0.28); for (const o of R.solids.near(p.x, p.z)) if (o.box && o.kg === undefined && R.solids.holds(o, p.x, p.z, 0.4)) { const b = o.box, s = Math.sin(b.h), c = Math.cos(b.h), dx = p.x - o.x, dz = p.z - o.z, a = dx * s - dz * c, e = dx * c + dz * s, ea = b.a + 0.4 - Math.abs(a), ee = b.b + 0.4 - Math.abs(e); if (ea < ee) { const k = ea * (a < 0 ? -1 : 1); p.x += s * k; p.z -= c * k; } else { const k = ee * (e < 0 ? -1 : 1); p.x += c * k; p.z += s * k; } } if (tun) p.y = Math.min(p.y, g + 4.2); void lerp; }
}
