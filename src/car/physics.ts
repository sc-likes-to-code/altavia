import { clamp, damp, lerp, smooth, TAU, wrapPi } from '../core/math';
import { HALF, Route } from '../world/route';
import { touch, Touch } from '../world/solids';
import { Build, CarSpec, torqueAt } from './specs';

export interface Controls { steer: number; throttle: number; brake: number; hand: number; up?: boolean; down?: boolean }
export interface Aids { abs: boolean; tcs: boolean; esc: boolean; assist: number; auto: boolean; mode: 'comfort' | 'tour' | 'sport' | 'track' }
export interface Impact { kind: 'wall' | 'car' | 'post' | 'prop' | 'bank'; v: number; side: number; front: number; x: number; z: number }
const G = 9.81, RHO = 1.2;
/** Tyre force shape: rises to 1 at slip 1, then falls gently as the tyre slides. */
const curve = (r: number) => r < 1 ? r * (1.52 - 0.04 * r - 0.48 * r * r * r) / 1.0 : 0.86 + 0.14 * Math.exp(-(r - 1) * 0.75);

/** One car on the road. x/z in metres, h = heading (0 looks along -Z, positive is right). */
export class Vehicle {
  x = 0; y = 0; z = 0; h = 0; u = 0; v = 0; r = 0; s = 0; l = 0;
  w = [0, 0, 0, 0]; steer = 0; rpm = 900; gear = 1; shiftT = 0; clutch = 1; throttle = 0; brake = 0; hand = 0;
  ax = 0; ay = 0; fz = [0, 0, 0, 0]; slip = [0, 0, 0, 0]; sx = [0, 0, 0, 0]; sy = [0, 0, 0, 0]; spin = [0, 0, 0, 0];
  pitch = 0; roll = 0; heave = 0; private pv = 0; private rv = 0; private hv = 0; private py = NaN; slopeP = 0; slopeR = 0;
  wet = 0; dmg = { front: 0, rear: 0, left: 0, right: 0, engine: 0, align: 0 }; damageOn = true; impacts: Impact[] = []; abs = 0; tcs = 0; esc = 0; shoulder = 0; scrape = 0; scrapeSide = 0; draft = 0; limiter = false; odo = 0; power = 1; grip = 1; ghost = false;
  aids: Aids = { abs: true, tcs: true, esc: true, assist: 0.5, auto: true, mode: 'tour' };
  mass: number; cl: number; cda: number; final: number; bias: number; tyreWet: number; private hold = 0; private acc = 0; private lastUp = false; private lastDown = false; private fx_ = [0, 0, 0, 0];
  constructor(public c: CarSpec, public R: Route, public hz = 240) { this.mass = c.mass; this.cl = c.cl; this.cda = c.cda; this.final = c.final; this.bias = c.bias; this.tyreWet = 0.2; }
  tune(b: Build) {
    const c = this.c; this.power = 1 + b.stage * 0.09; this.mass = c.mass * (1 - 0.012 * b.stage); const ty = b.tyre; this.grip = (ty === 'road' ? 0.95 : ty === 'wet' ? 0.94 : 1) * (1 + 0.025 * b.grip); this.tyreWet = ty === 'wet' ? 0.08 : ty === 'road' ? 0.17 : 0.2;
    this.cl = c.cl + b.aero * 0.55 - (b.wing ? 0 : c.id === 'classica' ? 0.12 : 0.45); this.cda = c.cda * (1 + b.aero * 0.04 - (b.wing ? 0 : 0.05)); this.final = c.final * (1 + b.final * 0.05); this.bias = clamp(c.bias + b.bias * 0.02, 0.45, 0.75);
  }
  get speed() { return Math.hypot(this.u, this.v); }
  get kmh() { return this.speed * 3.6; }
  place(s: number, l: number, speed = 0) { const o = { x: 0, y: 0, z: 0 }; this.R.pos(s, l, o); this.x = o.x; this.z = o.z; this.h = this.R.heading(s); this.s = s; this.l = l; this.y = this.R.surface(s, l); this.py = NaN; this.u = speed; this.v = this.r = this.steer = this.pitch = this.roll = this.heave = this.pv = this.rv = this.hv = this.ax = this.ay = 0; for (let i = 0; i < 4; i++) this.w[i] = speed / (i < 2 ? this.c.Rf : this.c.Rr); this.throttle = this.brake = 0; this.gear = 1; if (speed > 1) while (this.gear < this.c.gears.length && this.rpmAt(this.gear, speed) > this.c.red * 0.62) this.gear++; this.rpm = Math.max(this.c.idle, this.rpmAt(this.gear, speed)); this.shiftT = 0; this.scrape = 0; }
  repair() { for (const k in this.dmg) (this.dmg as any)[k] = 0; }
  ratio(g: number) { return (g < 0 ? -this.c.rev : g === 0 ? 0 : this.c.gears[g - 1]) * this.final; }
  rpmAt(g: number, sp: number) { return Math.abs(this.ratio(g)) * sp / this.c.Rr * 60 / TAU; }
  shiftTo(g: number) { if (g === this.gear || this.shiftT > 0) return false; if (g > this.c.gears.length || g < -1) return false; if (g > 0 && this.gear > g && this.rpmAt(g, Math.abs(this.u)) > this.c.red * 1.03) return false; if (g < 0 && this.u > 1.5) return false; if (g > 0 && this.u < -1.5) return false; this.gear = g; this.shiftT = this.c.shift * (this.aids.mode === 'comfort' ? 1.8 : this.aids.mode === 'track' ? 0.8 : 1.15); return true; }

  update(dt: number, ctl: Controls) { this.impacts.length = 0; this.acc = Math.min(this.acc + dt, 0.1); const h = 1 / this.hz; this.pre(dt, ctl); while (this.acc >= h) { this.step(h, ctl); this.acc -= h; } this.scrape = damp(this.scrape, 0, 10, dt); }
  /** Left-over time since the last physics step, for smooth drawing. */
  get lag() { return this.acc; }

  /** Gear changes and pedal shaping, once per frame. */
  private pre(dt: number, q: Controls) {
    const c = this.c, up = !!q.up && !this.lastUp, dn = !!q.down && !this.lastDown; this.lastUp = !!q.up; this.lastDown = !!q.down; let th = q.throttle, br = q.brake; const sp = this.u;
    if (this.aids.auto) {
      if (this.gear < 0) { [th, br] = [br, th]; if (q.throttle > 0.05 && sp > -1.2) { this.gear = 1; this.shiftT = 0.12; } }
      else if (q.brake > 0.1 && sp < 0.6 && q.throttle < 0.05) { this.hold += dt; if (this.hold > 0.22) { this.gear = -1; this.shiftT = 0.12; } } else this.hold = 0;
      if (this.gear > 0 && this.shiftT <= 0) {
        const m = this.aids.mode, t = this.throttle, up_ = c.red * (m === 'track' ? 0.985 : m === 'sport' ? lerp(0.62, 0.97, smooth(0.15, 0.7, t)) : m === 'tour' ? lerp(0.46, 0.95, smooth(0.3, 0.95, t)) : lerp(0.36, 0.86, smooth(0.45, 1, t)));
        const dn_ = c.red * (m === 'track' ? 0.62 : m === 'sport' ? lerp(0.42, 0.55, Math.max(t, this.brake)) : m === 'tour' ? lerp(0.24, 0.46, Math.max(smooth(0.4, 1, t), this.brake * 0.8)) : lerp(0.18, 0.34, t)); const rr = this.rpmAt(this.gear, Math.abs(sp)); const spinning = Math.max(this.sx[2], this.sx[3]) > 1.4;
        if (rr > up_ && this.gear < c.gears.length && !spinning && !(this.brake > 0.2) && Math.abs(this.ay) < 9.5) this.shiftTo(this.gear + 1); else if (rr < dn_ && this.gear > 1 && this.rpmAt(this.gear - 1, sp) < up_ * 0.93) this.shiftTo(this.gear - 1);
      }
      if (up && this.gear > 0) this.shiftTo(this.gear + 1); if (dn && this.gear > 1) this.shiftTo(this.gear - 1);
    } else { if (up) this.shiftTo(this.gear + 1); if (dn) this.shiftTo(this.gear - 1); if (this.gear < 0) { /* pedals keep their meaning in reverse */ } }
    const map = this.aids.mode === 'comfort' ? 1.5 : this.aids.mode === 'tour' ? 1.2 : 1; this.throttle = damp(this.throttle, Math.pow(clamp(th), map), 16, dt); this.brake = damp(this.brake, clamp(br), 20, dt); this.hand = q.hand;
  }

  private step(dt: number, q: Controls) {
    const c = this.c, m = this.mass, R = this.R, L = c.wb, b = c.front * L, a = L - b; const sp = this.speed, au = Math.abs(this.u);
    // --- road under the car
    const p = R.project(this.x, this.z, this.s); this.s = p.s; this.l = p.l; const rh = R.heading(p.s), dh = wrapPi(this.h - rh), ch = Math.cos(dh), sh = Math.sin(dh), gr = R.grade(p.s), bk = (R.surface(p.s, p.l + 0.4) - R.surface(p.s, p.l - 0.4)) / 0.8; const gu = gr * ch + bk * sh, gv = -gr * sh + bk * ch; this.slopeP = gu; this.slopeR = gv;
    // --- steering: the wheel moves at a human rate; at speed the lock shrinks to what the tyres can use
    const mu0 = c.mu * this.grip * (1 - this.wet * this.tyreWet) * (1 - 0.1 * this.dmg.align); const need = L * mu0 * G / Math.max(sp * sp, 4) + c.ap * (1.02 + 0.5 * (1 - this.aids.assist)); const lim = Math.min(c.lock, need * (this.aids.assist > 0.02 ? 1 : 1.6)); let tgt = q.steer * lim;
    const beta = au > 3 ? Math.atan2(this.v, au) : 0; if (this.u > 4 && this.aids.assist > 0) { const k = smooth(0.045, 0.16, Math.abs(beta)) * this.aids.assist * 1.25; tgt += (beta + this.r * a / Math.max(this.u, 5) * 0.35) * k; } tgt = clamp(tgt + this.dmg.align * 0.012, -c.lock, c.lock); const rate = lerp(4.2, 2.4, smooth(5, 45, sp)); this.steer += clamp(damp(this.steer, tgt, 22, dt) - this.steer, -rate * dt, rate * dt);
    // --- loads
    const down = 0.5 * RHO * this.cl * this.u * this.u, W = m * G; const dl = m * this.ax * c.cg / L, df = m * this.ay * c.cg * c.rollF / c.tf, dr = m * this.ay * c.cg * (1 - c.rollF) / c.tr; const F = (W * b / L + down * 0.42 - dl) / 2, Rr = (W * a / L + down * 0.58 + dl) / 2;
    const fz = this.fz; fz[0] = Math.max(60, F + df); fz[1] = Math.max(60, F - df); fz[2] = Math.max(60, Rr + dr); fz[3] = Math.max(60, Rr - dr);       // FL FR RL RR; turning right loads the left side
    // --- engine and gearbox
    if (this.shiftT > 0) this.shiftT -= dt; const G_ = this.ratio(this.gear), wd = c.drive[0] > 0 ? (this.w[0] + this.w[1]) * 0.5 * c.drive[0] + (this.w[2] + this.w[3]) * 0.5 * c.drive[1] : (this.w[2] + this.w[3]) * 0.5; const wr = wd * G_ * 60 / TAU; const closed = this.shiftT <= 0 && this.gear !== 0; let th = this.throttle; this.limiter = false;
    let launch = c.idle + th * (c.red * 0.42 - c.idle); const slipping = closed && wr < launch; const tgtRpm = closed ? Math.max(c.idle * 0.95, slipping ? launch : wr) : this.gear === 0 ? c.idle + th * (c.red - c.idle) : clamp(Math.abs(this.ratio(this.gear) * wd * 60 / TAU), c.idle, c.red); this.rpm = damp(this.rpm, tgtRpm, slipping ? 14 : 45, dt); if (this.rpm > c.red) { th *= clamp(1 - (this.rpm - c.red) / 180); this.limiter = true; }
    if (this.tcs > 0) th *= 1 - this.tcs; th *= 1 - this.esc * 0.6; let Te = th * torqueAt(c, this.rpm) * this.power * (1 - 0.35 * this.dmg.engine); const drag = c.peak * (0.05 + 0.11 * this.rpm / c.red) * (1 - th) * (slipping ? 0 : 1); Te -= drag; if (this.gear > 0 && au < 0.2 && th < 0.02) Te = 0; const Td = closed ? Te * G_ * 0.92 : 0;
    // --- wheels
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), ht = c.tf / 2, hr = c.tr / 2; let Fu = 0, Fv = 0, Mz = 0; let mxS = 0, absOn = 0; const ie = closed && !slipping ? c.ie * G_ * G_ : 0; const Tb = this.brake * c.brake * m * G * c.Rf; const diffF = clamp((this.w[0] - this.w[1]) * 60, -160, 160), diffR = clamp((this.w[2] - this.w[3]) * (c.lsd * 0.35), -c.lsd, c.lsd);
    for (let i = 0; i < 4; i++) {
      const f = i < 2, rt = i & 1 ? 1 : -1, xi = f ? a : -b, yi = rt * (f ? ht : hr), rad = f ? c.Rf : c.Rr; const ui = this.u - this.r * yi, vi = this.v + this.r * xi; const cc = f ? cs : 1, ss = f ? sn : 0; const uw = ui * cc + vi * ss, vw = -ui * ss + vi * cc;
      const wl = p.l + yi * ch + xi * sh; const off = Math.abs(wl) > HALF + 0.15 && !R.inside('tunnel', p.s) && !R.inside('village', p.s) && !R.onBridge(p.s) ? 1 : 0; let mu = mu0 * (f ? c.cf : c.cr) * (off ? 0.62 : 1); const Fz = fz[i], F0 = m * G / 4; mu *= 1 - 0.10 * (Fz / F0 - 1); mu = Math.max(0.35, mu);
      const den = Math.max(Math.abs(uw), 2.6); const kap = (this.w[i] * rad - uw) / den, sx = kap / c.kp, sy = vw / den / (c.ap * (1 + 0.12 * (Fz / F0 - 1))); const rho = Math.hypot(sx, sy) + 1e-6, fr = mu * Fz * curve(rho); const Fx = fr * sx / rho, Fy = -fr * sy / rho; this.sx[i] = sx; this.sy[i] = sy; this.slip[i] = rho * smooth(1.5, 6, sp + Math.abs(this.w[i] * rad) * 0.3);
      // wheel spin, solved implicitly so it is stable at any speed
      const share = f ? c.drive[0] / 2 : c.drive[1] / 2; let T = Td * share; if (!f || c.drive[0]) { const d = f ? diffF : diffR; T += rt < 0 ? -d : d; } const I = 1.15 + ie * share; const K = fr / rho / c.kp * rad * rad / den / I; const dn = 1 + dt * K * 1.15; let w = this.w[i] + dt * (T - Fx * rad) / I / dn;
      let tb = Tb * (f ? this.bias : 1 - this.bias) / 2; if (!f && this.hand > 0) tb += this.hand * m * G * 0.42 * rad; if (this.aids.abs && this.brake > 0.05 && au > 2.5 && !(this.hand > 0 && !f)) { const over = -sx - 0.95 * Math.sqrt(Math.max(0.12, 1 - Math.min(1, sy * sy * 0.7))); if (over > 0) { tb *= clamp(1 - over * 2.6); absOn = 1; } } tb += Math.abs(uw) > 0.5 ? 0.013 * Fz * rad * (off ? 4.5 : 1) : 0;
      const db = tb * dt / I / dn; w = Math.abs(w) <= db ? 0 : w - Math.sign(w) * db; this.w[i] = w; this.spin[i] = (this.spin[i] + w * dt) % (TAU * 1000);
      if (!f || c.drive[0]) { mxS = Math.max(mxS, sx); } this.fx_[i] = Fx; const fu = Fx * cc - Fy * ss, fv = Fx * ss + Fy * cc; Fu += fu; Fv += fv; Mz += xi * fv - yi * fu; if (off) this.shoulder = Math.min(1, this.shoulder + dt * 8);
    }
    this.shoulder = Math.max(0, this.shoulder - dt * 3); this.abs = damp(this.abs, absOn, 12, dt);
    { const lim = this.aids.mode === 'track' ? 1.25 : this.aids.mode === 'sport' ? 1.0 : 0.8; const lat = Math.min(1, Math.max(Math.abs(this.sy[2]), Math.abs(this.sy[3]))), t = this.aids.tcs && this.gear !== 0 ? clamp((mxS - lim * Math.sqrt(1 - 0.6 * lat * lat)) * 1.5, 0, 0.95) : 0; this.tcs = damp(this.tcs, t, t > this.tcs ? 60 : 9, dt); }
    // --- stability control: a small yaw moment, as if braking one wheel
    { let e = 0; if (this.aids.esc && this.u > 7 && this.hand < 0.1) { const lo = this.aids.mode === 'track' ? 0.22 : this.aids.mode === 'sport' ? 0.13 : 0.07; const rmax = mu0 * G / this.u, want = clamp(this.u * Math.tan(q.steer * lim) / (L + 0.0032 * this.u * this.u), -rmax, rmax); const er = this.r - want, o = Math.sign(er) * Math.max(0, Math.abs(er) - lo) * (er * this.r > 0 ? 1 : 0.35); e = clamp(Math.abs(o) * 3.4); Mz -= clamp(o * 9, -2.4, 2.4) * c.izz; } this.esc = damp(this.esc, e, 14, dt); }
    // --- body
    Fu -= 0.5 * RHO * this.cda * (1 - 0.35 * this.draft) * this.u * au * (1 + 0.15 * this.dmg.front) + m * G * gu; Fv -= m * G * gv; if (sp < 0.4 && (this.brake > 0.1 || (this.aids.auto && this.throttle < 0.02)) && Math.abs(gu) < 0.5) { Fu = -this.u * m * 30; Fv = -this.v * m * 30; }
    const ax = Fu / m, ay = Fv / m; this.ax = damp(this.ax, ax + G * gu, 14, dt); this.ay = damp(this.ay, ay + G * gv, 14, dt); this.u += (ax + this.v * this.r) * dt; this.v += (ay - this.u * this.r) * dt; this.r += Mz / c.izz * dt;
    if (sp < 3.2) { const k = 1 - smooth(1.2, 3.2, sp), rk = this.u * Math.tan(this.steer) / L; this.r = lerp(this.r, rk, Math.min(1, k * dt * 25)); this.v = lerp(this.v, rk * b, Math.min(1, k * dt * 25)); }
    this.h = wrapPi(this.h + this.r * dt); const fx = Math.sin(this.h), fzz = -Math.cos(this.h); this.x += (fx * this.u - fzz * this.v) * dt; this.z += (fzz * this.u + fx * this.v) * dt; this.odo += sp * dt;
    this.walls(dt); this.objects(dt);
    // --- springs: pitch, roll and heave of the body over its wheels
    const S = c.stiff * (this.aids.mode === 'comfort' ? 0.75 : this.aids.mode === 'track' ? 1.35 : this.aids.mode === 'sport' ? 1.15 : 1), kP = 150 * S, dP = 15 * Math.sqrt(S), rough = Math.min(sp, 45) * (0.0055 + 0.03 * this.shoulder); const bump = Math.sin(this.odo * 1.9) * Math.sin(this.odo * 0.61 + 1) * rough, bump2 = Math.sin(this.odo * 2.7 + 2) * Math.sin(this.odo * 0.83) * rough;
    this.pv += (-kP * (this.pitch - this.ax * 0.0042 / S) - dP * this.pv + bump * 1.4) * dt; this.pitch += this.pv * dt; this.rv += (-kP * (this.roll - this.ay * 0.0052 / S) - dP * this.rv + bump2 * 1.8) * dt; this.roll += this.rv * dt;
    const gy = R.surface(this.s, this.l); if (!(Math.abs(this.py - gy) < 2)) { this.py = gy; this.heave = this.hv = 0; } this.py = gy; this.hv += (-190 * S * this.heave - 17 * this.hv + bump * 6 - down / m * 0.25) * dt; this.heave += this.hv * dt; this.y = gy;
  }

  /** Walls, parapets and guard rails: contact is tested at the four corners. */
  private walls(dt: number) {
    if (this.ghost) return; const c = this.c, hl = c.len / 2 - 0.12, hw = c.wid / 2; const lim = this.R.limits(this.s), rh = this.R.heading(this.s), dh = this.h - rh, ch = Math.cos(dh), sh = Math.sin(dh); if (Math.abs(this.l) + hl + 0.3 < Math.min(-lim[0], lim[1])) return;
    let pen = 0, px = 0, py = 0, side = 0; const soft = this.l > 0 && this.R.soft?.(this.s);
    for (const fx of [hl, -hl]) for (const fy of [-hw, hw]) { const l = this.l + fx * sh + fy * ch; if (l < lim[0] && lim[0] - l > pen) { pen = lim[0] - l; px = fx; py = fy; side = -1; } else if (l > lim[1] && l - lim[1] > pen) { pen = l - lim[1]; px = fx; py = fy; side = 1; } }
    if (!pen) return; if (side > 0 && soft) { this.bank(pen, px, py, dt); if (pen < 0.75) return; pen -= 0.75; }
    const nx = -side * Math.cos(rh), nz = -side * Math.sin(rh);        // wall normal, pointing back to the road
    pen = Math.min(pen, 0.02 + this.speed * dt * 1.05);        // ease out of the wall, never teleport
    this.x += nx * pen; this.z += nz * pen; this.l -= side * pen; this.hit(nx, nz, px, py, 0, 0, Infinity, 'wall', dt, side);
  }
  /** The earth bank on the hill side: it gives a little, drags at the car and pushes it back. */
  private bank(pen: number, px: number, py: number, dt: number) {
    const rh = this.R.heading(this.s), dh = this.h - rh, ch = Math.cos(dh), sh = Math.sin(dh), out = this.u * sh + this.v * ch + this.r * (px * ch - py * sh); if (out > 2.2 && !this.dug) this.impacts.push({ kind: 'bank', v: out * 0.55, side: Math.sign(py), front: Math.sign(px), x: this.x + Math.sin(this.h) * px + Math.cos(this.h) * py, z: this.z - Math.cos(this.h) * px + Math.sin(this.h) * py }); this.dug = 0.4;
    const a = (out > 0 ? out * 9 : out * 2) + pen * 70, k = a * dt; this.u -= k * sh; this.v -= k * ch; this.r -= k * (px * ch - py * sh) * 0.55 * this.mass / this.c.izz; const drag = Math.exp(-dt * (0.5 + pen * 1.6)); this.u *= drag; this.v *= drag; this.shoulder = Math.min(1, this.shoulder + dt * 10);
  }
  private dug = 0; private hitT: Touch = { nx: 0, nz: 0, pen: 0, px: 0, py: 0 };
  /** Lamp posts, bollards, fountains and anything loose on the pavement. */
  private objects(dt: number) {
    this.dug = Math.max(0, this.dug - dt); const S = this.R.solids; if (this.ghost || !S?.count) return; const L = S.near(this.x, this.z), T = this.hitT; if (!L.length) return; const hl = this.c.len / 2 - 0.06, hw = this.c.wid / 2;
    for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; if (!o || o.off || !touch(o, this.x, this.z, this.h, hl, hw, T)) continue;
      if (o.kg === undefined) { this.x += T.nx * T.pen; this.z += T.nz * T.pen; this.hit(T.nx, T.nz, T.px, T.py, 0, 0, Infinity, o.box ? 'wall' : 'post', dt); this.r = clamp(this.r, -6, 6); }
      else { const J = this.hit(T.nx, T.nz, T.px, T.py, o.vx ?? 0, o.vz ?? 0, o.kg, 'prop', dt); o.knock?.(-T.nx * J / o.kg, -T.nz * J / o.kg, this.speed); }
    }
  }
  /** Impulse at body point (px forward, py right) along world normal n against something moving at (ovx, ovz). Returns the impulse. */
  hit(nx: number, nz: number, px: number, py: number, ovx: number, ovz: number, om: number, kind: Impact['kind'], dt: number, side = 0) {
    const fx = Math.sin(this.h), fz = -Math.cos(this.h), rx = -fz, rz = fx; const nu = nx * fx + nz * fz, nv = nx * rx + nz * rz; const ou = ovx * fx + ovz * fz, ov = ovx * rx + ovz * rz; const vu = this.u - this.r * py - ou, vv = this.v + this.r * px - ov, vn = vu * nu + vv * nv; if (vn >= 0) return 0;
    const arm = px * nv - py * nu, im = 1 / this.mass + (om === Infinity ? 0 : 1 / om) + arm * arm / this.c.izz; const e = 0.12 + 0.18 * smooth(2, 9, -vn); const J = -(1 + e) * vn / im; const tu = -nv, tv = nu, vt = vu * tu + vv * tv, at = px * tv - py * tu, imt = 1 / this.mass + (om === Infinity ? 0 : 1 / om) + at * at / this.c.izz; const Jt = clamp(-vt / imt, -J * 0.32, J * 0.32) * (kind === 'wall' || kind === 'post' ? 1 : 0.6);
    this.u += (nu * J + tu * Jt) / this.mass; this.v += (nv * J + tv * Jt) / this.mass; this.r += (arm * J * 0.75 + at * Jt * 0.4) / this.c.izz; const sp = -vn; if (kind !== 'prop') this.scrape = Math.max(this.scrape, clamp(Math.abs(vt) / 25) * clamp(0.25 + sp)); const sp0 = sp * (om < 400 ? 0.1 + om / 600 : 1); this.scrapeSide = side || Math.sign(py);
    if (sp > 0.9) { this.impacts.push({ kind, v: sp0, side: Math.sign(py), front: Math.sign(px), x: this.x + fx * px + rx * py, z: this.z + fz * px + rz * py }); if (this.damageOn) { const d = Math.min(0.6, Math.max(0, sp0 - 2.2) * 0.028), D = this.dmg; if (d > 0) { if (Math.abs(nu) > 0.5 || Math.abs(px) > 1.4) { if (px > 0) D.front = Math.min(1, D.front + d); else D.rear = Math.min(1, D.rear + d); } if (py > 0) D.right = Math.min(1, D.right + d * 0.8); else D.left = Math.min(1, D.left + d * 0.8); if (px > 0) { D.engine = Math.min(1, D.engine + d * 0.4 * Math.abs(nu)); D.align = clamp(D.align + d * 0.5 * (py > 0 ? 1 : -1), -1, 1); } } } }
    return J;
  }
  get vx() { return Math.sin(this.h) * this.u + Math.cos(this.h) * this.v; }
  get vz() { return -Math.cos(this.h) * this.u + Math.sin(this.h) * this.v; }
}
/** Car against car: each is three discs along its length. */
export function collide(a: Vehicle, b: Vehicle, dt: number) {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 30) return false; const ra = a.c.wid / 2, rb = b.c.wid / 2; let best = 0, nx = 0, nz = 0, pa = 0, pb = 0;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const oa = i * (a.c.len / 2 - ra), ob = j * (b.c.len / 2 - rb); const x = b.x + Math.sin(b.h) * ob - a.x - Math.sin(a.h) * oa, z = b.z - Math.cos(b.h) * ob - a.z + Math.cos(a.h) * oa, d = Math.hypot(x, z), p = ra + rb - d; if (p > best && d > 1e-3) { best = p; nx = x / d; nz = z / d; pa = oa; pb = ob; } }
  if (!best) return false; const t = a.mass + b.mass, sa = b.mass / t; a.x -= nx * best * sa; a.z -= nz * best * sa; b.x += nx * best * (1 - sa); b.z += nz * best * (1 - sa);
  const side = (q: Vehicle, n: number[]) => n[0] * Math.cos(q.h) + n[1] * Math.sin(q.h); const fw = (q: Vehicle, n: number[]) => n[0] * Math.sin(q.h) - n[1] * Math.cos(q.h); const av = [a.vx, a.vz], bv = [b.vx, b.vz];
  a.hit(-nx, -nz, pa + fw(a, [nx, nz]) * ra, side(a, [nx, nz]) * ra, bv[0], bv[1], b.mass, 'car', dt); b.hit(nx, nz, pb + fw(b, [-nx, -nz]) * rb, side(b, [-nx, -nz]) * rb, av[0], av[1], a.mass, 'car', dt); return true;
}
