import * as THREE from 'three';
import { isTouch, settings } from '../core/settings';
import { clamp, lerp, rng, smooth } from '../core/math';
import type { CarModel } from '../car/model';
import type { Vehicle } from '../car/physics';
import type { Game } from './game';
import type { Mark, Reel, Tape } from './tape';

/** A camera that travels with the car: metres ahead, to one side and up, and the point it looks at. */
interface Ride { a: number; x: number; h: number; fov: number; ta: number; ty: number }
const R1 = (a: number, x: number, h: number, fov: number, ta: number, ty: number): Ride => ({ a, x, h, fov, ta, ty });
const RIDES: Record<string, [Ride, Ride]> = {
  nose: [R1(7.4, 2.2, 0.75, 42, 0, 0.6), R1(5.4, 1.5, 0.55, 46, 0, 0.55)], wheel: [R1(3.1, 2.3, 0.45, 46, 0.7, 0.5), R1(1.7, 2.5, 0.4, 42, 0.95, 0.42)],
  tail: [R1(-7, 1.9, 1.15, 48, 1.5, 0.8), R1(-5.4, 1.1, 0.75, 50, 2, 0.8)], crane: [R1(-9, 0.6, 1.6, 50, 5, 0.8), R1(-13, 1.6, 4.3, 48, 8, 0.2)], side: [R1(1.6, 4.9, 0.8, 52, 0.2, 0.6), R1(-1.4, 4.5, 1.05, 50, 0.2, 0.6)],
};
export type View = 'tv' | 'post' | 'heli' | 'chase' | 'hood' | 'seat';
export const VIEWS: [View, string][] = [['tv', 'TV'], ['post', 'Trackside'], ['heli', 'Helicopter'], ['chase', 'Chase'], ['hood', 'Bonnet'], ['seat', 'Driver’s seat']];
interface Cut { t0: number; t1: number; kind: string; p?: THREE.Vector3; side: number }
const PAT = ['post', 'tail', 'post', 'heli', 'wheel', 'post', 'side', 'crane', 'post', 'nose', 'heli'];

/** Shows a tape again, filmed like a race on television. */
export class Replay {
  at: number; speed = 1; playing = true; view: View = 'tv'; who: number; marks: Mark[]; best: Mark; private cuts: Cut[] = []; private cur = -1; private jumped = true; private look = new THREE.Vector3(); private q = { x: 0, y: 0, z: 0 }; private hx = 0; onEnd = () => {};
  constructor(private G: Game, public tape: Tape) { this.at = tape.start; this.who = tape.reels.findIndex(r => r.me); this.marks = tape.marks(); this.best = this.marks.reduce((a, b) => b.score > a.score ? b : a); this.edit(); }
  get reel() { return this.tape.reels[this.who]; } get v(): Vehicle { return this.reel.v; } get mine() { return this.reel.me; }
  get model(): CarModel { return this.mine ? this.G.car : this.G.race!.rivals.find(r => r.v === this.v)!.m; }
  follow(i: number) { this.who = i; if (!this.mine && this.view === 'seat') this.view = 'tv'; this.edit(); this.jumped = true; }
  shootFrom(k: View) { this.view = k; if (k === 'seat' && !this.mine) this.who = this.tape.reels.findIndex(r => r.me); this.edit(); this.jumped = true; }
  seek(t: number) { this.at = clamp(t, this.tape.start, this.tape.end); this.jumped = true; }
  /** Moves the tape on. Returns the seconds that passed on it. */
  tick(dt: number) { if (!this.playing) return 0; const d = Math.min(dt * this.speed, this.tape.end - this.at); this.at += d; if (this.at >= this.tape.end - 1e-3) { this.playing = false; this.onEnd(); } return d; }
  /** Puts every car in its place, with the bumps that happened in the last moment. */
  pose(dt: number) { for (const r of this.tape.reels) { this.tape.pose(r, this.at); if (dt > 0 && !this.jumped) for (const h of r.hits) if (h.t > this.at - dt && h.t <= this.at) r.v.impacts.push(h.i); } }

  // ---- choosing the shots
  private s(t: number) { return this.tape.get(this.reel, 21, t); }
  private put(s: number, l: number, h: number, out: THREE.Vector3) { const R = this.G.world.route; s = clamp(s, 4, R.length - 4); const [a, b] = R.limits(s); l = clamp(l, a + 0.6, b - 0.6); R.pos(s, l, this.q); return out.set(this.q.x, R.surface(s, l) + h, this.q.z); }
  /** Can a camera at the roadside see the car at this moment, along the road and not through the hill? */
  private sees(p: THREE.Vector3, t: number) { const R = this.G.world.route, s = this.s(t), l = this.tape.get(this.reel, 22, t); R.pos(s, l, this.q); const x = this.q.x, z = this.q.z; for (const f of [0.25, 0.5, 0.75]) { const o = R.project(lerp(x, p.x, f), lerp(z, p.z, f), s), L = R.limits(o.s); if (o.l > L[1] + (R.soft(o.s) ? 0.6 : 0.1) || o.l < L[0] - 5) return false; } return true; }
  private roof(s: number) { const R = this.G.world.route; return !!R.inside('tunnel', s, 24) || R.e('canopy', s) > 0.62; }
  /** Plans every shot from the first second to the last, so that a moment always looks the same however you get to it. */
  private edit() {
    this.cuts = []; this.cur = -1; if (this.view !== 'tv' && this.view !== 'post' && this.view !== 'heli') return; const T = this.tape, end = T.end, r = rng(((this.s(T.start) | 0) + this.who * 77) | 0), fin = T.done(this.reel), R = this.G.world.route; let t = T.start, i = 0, flip = 1;
    if (this.view === 'heli') { this.cuts.push({ t0: t, t1: 1e9, kind: 'heli', side: 1 }); return; }
    const post = (t0: number): Cut | null => { const s = this.s(t0); for (let lead = 3 + r() * 1.2; lead > 1.1; lead -= 0.7) { const sp = this.s(t0 + lead); if (sp - s < 24) return null; const k = R.curv(sp), side = Math.abs(k) > 0.004 ? (k > 0 ? -1 : 1) : (flip = -flip), L = R.limits(sp), p = this.put(sp, side < 0 ? L[0] + 0.75 : Math.min(L[1] - 0.75, 6.2), 0.6 + r() * 1.7, new THREE.Vector3()); if (!this.sees(p, t0) || !this.sees(p, t0 + lead * 0.5)) continue; let t1 = t0 + lead; const u = T.get(this.reel, 4, t1); while (t1 < t0 + 9 && this.s(t1) < sp + 14 + u * 0.35) t1 += 0.1; return { t0, t1, kind: 'post', p, side }; } return null; };
    if (this.view === 'tv') { this.cuts.push({ t0: t, t1: 1.4, kind: this.s(t) < 420 ? 'crane' : 'nose', side: 1 }); t = 1.4; }
    while (t < end) {
      if (fin && t >= fin - 4.6 && t < fin) { const s = T.s1 + 11; this.cuts.push({ t0: t, t1: fin + 2.6, kind: 'line', p: this.put(s, Math.min(4.1, R.limits(s)[1] - 0.75), 0.8, /* inside the legs of the gate */ new THREE.Vector3()), side: 1 }); t = fin + 2.6; continue; }
      let k = this.view === 'post' ? 'post' : PAT[i++ % PAT.length]; if (k === 'heli' && (this.roof(this.s(t)) || this.roof(this.s(t + 5)))) k = 'crane'; /* the road begins here: nothing to see behind the cars */ if (this.s(t) < 420) k = i % 3 === 0 ? 'crane' : i % 3 === 1 ? 'side' : 'tail'; let c = k === 'post' ? post(t) : null; if (!c) { if (k === 'post') k = this.view === 'post' ? 'crane' : 'tail'; const l = T.get(this.reel, 22, t + 2); c = { t0: t, t1: t + (this.view === 'post' ? 2 : 3.4 + r() * 1.6), kind: k, side: l > 0.4 ? -1 : l < -0.4 ? 1 : (flip = -flip) }; }
      if (fin && c.t0 < fin - 4.6 && c.t1 > fin - 5.4) c.t1 = fin - 4.6; this.cuts.push(c); t = c.t1;
    }
  }
  // ---- filming
  /** Sets up the picture. True when it has just cut to another camera. */
  shoot(c: THREE.PerspectiveCamera, dt: number) {
    const G = this.G, v = this.v, m = this.model, r = m.root.position, tall = c.aspect < 1; let cut = this.jumped; this.jumped = false; G.pipe.dof = 0;
    if (this.view === 'chase' || this.view === 'hood' || this.view === 'seat') { if (cut) G.rig.reset(); G.rig.mode = this.view === 'chase' ? 0 : this.view === 'hood' ? 2 : 4; G.rig.update(v, m, dt, G.input.look, false); return cut; }
    G.rig.mode = 0; let i = this.cur; if (i < 0 || this.at < this.cuts[i].t0 || this.at >= this.cuts[i].t1) { i = this.cuts.findIndex(q => this.at < q.t1); if (i < 0) i = this.cuts.length - 1; if (i !== this.cur) cut = true; this.cur = i; } const q = this.cuts[i], k = clamp((this.at - q.t0) / Math.max(0.5, Math.min(12, q.t1 - q.t0))); let fov: number;
    if (q.p) { c.position.copy(q.p); this.look.set(r.x, r.y + 0.65, r.z); const d = q.p.distanceTo(r); fov = clamp(q.kind === 'line' ? 660 / d : lerp(430, 640, smooth(8, 70, d)) / Math.max(5, d), 8, q.kind === 'line' ? 62 : 58); if (!isTouch && (G.qname === 'high' || G.qname === 'ultra') && d > 14) { G.pipe.dof = 0.3; G.pipe.focus = d - 1; } }
    else if (q.kind === 'heli') { // over the road, a little behind, and lower where there is a roof
      const R = G.world.route, back = 17 + Math.sin(this.at * 0.11) * 5, tun = R.inside('tunnel', v.s, 40), low = tun ? smooth(tun.s0 - 40, tun.s0 - 6, v.s) * (1 - smooth(tun.s1 + 22, tun.s1 + 40, v.s)) : 0; const s = clamp(lerp(this.s(this.at - 0.5), this.s(this.at + 0.5), 0.5) - lerp(back, 7.5, low), 4, R.length - 4), l = lerp(q.side * 5.5 * Math.sin(this.at * 0.17 + 1), 0, low); R.pos(s, l, this.q); c.position.set(this.q.x, R.surface(s, clamp(l, -4, 4)) + lerp(19, 3.2, low), this.q.z); this.look.set(r.x, r.y, r.z); fov = lerp(38, 56, low);
    } else { const [a, b] = RIDES[q.kind], e = k * k * (3 - 2 * k), w = (n: keyof Ride) => lerp(a[n], b[n], e), R = G.world.route, h = R.heading(v.s), L = R.limits(v.s + w('a')), l = v.l + w('x') * q.side, side = l < L[0] + 0.6 || l > L[1] - 0.6 ? clamp(l, L[0] + 0.6, L[1] - 0.6) : l; this.put(v.s + w('a'), side, w('h'), c.position); this.look.set(r.x + Math.sin(h) * w('ta'), r.y + w('ty'), r.z - Math.cos(h) * w('ta')); fov = w('fov'); }
    c.lookAt(this.look); if (!settings.reducedMotion && (q.p || q.kind === 'heli')) { this.hx += dt; const a = 0.0011 * Math.min(1, fov / 24); c.rotateX(a * (Math.sin(this.hx * 1.9) + Math.sin(this.hx * 4.3) * 0.5)); c.rotateY(a * (Math.sin(this.hx * 1.5 + 1) + Math.sin(this.hx * 3.7) * 0.5)); }
    c.fov = Math.min(88, fov * (tall ? 1.4 : 1)); c.near = q.p || q.kind === 'heli' ? 0.3 : 0.08; c.updateProjectionMatrix(); c.updateMatrixWorld(); return cut;
  }
}

/** Films the canvas, with sound, into a video that can be kept or sent. */
export class Clip {
  private rec: MediaRecorder; private bits: Blob[] = []; t0 = performance.now(); private done: Promise<File>; ext: string;
  static type() { if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return ''; return ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) ?? ''; }
  private out = document.createElement('canvas'); private g = this.out.getContext('2d', { alpha: false })!;
  /** The video has its own frame: no longer than 1920 and even on both sides, which every encoder takes, whatever the screen is. */
  constructor(private canvas: HTMLCanvasElement, sound: MediaStream | null, name: string) { const k = Math.min(1, 1920 / Math.max(canvas.width, canvas.height)), o = this.out; o.width = Math.round(canvas.width * k / 2) * 2; o.height = Math.round(canvas.height * k / 2) * 2; const type = Clip.type(), s = o.captureStream(60); for (const t of sound?.getAudioTracks() ?? []) s.addTrack(t); this.ext = type.includes('mp4') ? 'mp4' : 'webm'; this.rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: Math.min(18e6, Math.max(5e6, o.width * o.height * 7)) }); this.rec.ondataavailable = e => { if (e.data.size) this.bits.push(e.data); }; this.done = new Promise((ok, no) => { this.rec.onstop = () => { s.getVideoTracks().forEach(t => t.stop()); ok(new File(this.bits, `${name}.${this.ext}`, { type: type.split(';')[0] })); }; this.rec.onerror = () => no(Error('recording failed')); }); this.done.catch(() => {}); this.rec.start(500); }
  /** Right after a picture is drawn, while it is still there. */
  take() { this.g.drawImage(this.canvas, 0, 0, this.out.width, this.out.height); }
  get secs() { return (performance.now() - this.t0) / 1000; }
  stop() { if (this.rec.state !== 'inactive') this.rec.stop(); return this.done; }
}
