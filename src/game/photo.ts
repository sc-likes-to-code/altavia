import * as THREE from 'three';
import { isTouch, settings } from '../core/settings';
import { clamp, wrapPi } from '../core/math';
import type { Look } from '../render/pipeline';
import { MOODS } from '../world/sky';
import { HALF } from '../world/route';
import type { Game } from './game';

/** Where the camera stands and looks, in metres from the middle of the car: forwards, sideways, up. */
interface Shot { id: string; label: string; at: number[]; to: number[]; fov: number; dof: number; roll?: number; /** Measured along the road instead of from the car's nose. */ road?: boolean }
export const SHOTS: Shot[] = [
  { id: 'front', label: 'Front corner', at: [5.0, 2.9, 0.95], to: [0.15, 0, 0.5], fov: 36, dof: 0.35 },
  { id: 'rear', label: 'Rear corner', at: [-5.0, 2.8, 1.15], to: [-0.1, 0, 0.55], fov: 36, dof: 0.35 },
  { id: 'side', label: 'Side on', at: [0, 5.9, 0.8], to: [0, 0, 0.52], fov: 44, dof: 0.35 },
  { id: 'head', label: 'Head on', at: [7.2, 0.35, 0.62], to: [0, 0, 0.62], fov: 27, dof: 0.6 },
  { id: 'low', label: 'Low and wide', at: [3.3, 1.75, 0.27], to: [0.2, 0.1, 0.72], fov: 64, dof: 0, roll: 0.05 },
  { id: 'wheel', label: 'Front wheel', at: [2.75, 2.35, 0.5], to: [1.0, 0.75, 0.42], fov: 40, dof: 1 },
  { id: 'above', label: 'From above', at: [-2.4, 2.2, 8.6], to: [0.7, 0, 0], fov: 44, dof: 0 },
  { id: 'seat', label: 'Driver’s seat', at: [], to: [], fov: 70, dof: 0 },
  { id: 'verge', label: 'Long lens', at: [23, 4.9, 1.25], to: [0, 0, 0.62], fov: 13, dof: 0.9, road: true },
  { id: 'scene', label: 'Scenery', at: [-14.5, 2.6, 3.7], to: [12, 0, 1.5], fov: 60, dof: 0, road: true },
];
const N: Look = { sat: 1, con: 1, tone: [1, 1, 1], shade: [0, 0, 0], vig: 0, grain: 0 };
export const LOOKS: Record<string, { label: string; look: Look | null }> = {
  natural: { label: 'Natural', look: null }, vivid: { label: 'Vivid', look: { ...N, sat: 1.32, con: 1.09 } }, warm: { label: 'Warm film', look: { ...N, sat: 0.94, con: 0.97, tone: [1.05, 0.995, 0.88], shade: [0.055, 0.025, 0.02], vig: 0.2, grain: 0.022 } },
  cool: { label: 'Cold morning', look: { ...N, sat: 0.82, con: 1.05, tone: [0.93, 1, 1.07], shade: [0, 0.015, 0.05], vig: 0.1 } }, cinema: { label: 'Cinema', look: { ...N, sat: 0.92, con: 1.1, tone: [1.06, 1, 0.92], shade: [0, 0.035, 0.055], vig: 0.35, grain: 0.012 } },
  faded: { label: 'Old postcard', look: { ...N, sat: 0.66, con: 0.84, tone: [1.04, 0.99, 0.86], shade: [0.1, 0.075, 0.085], vig: 0.25, grain: 0.03 } }, mono: { label: 'Black and white', look: { ...N, sat: 0, con: 1.1, vig: 0.2, grain: 0.03 } }, noir: { label: 'Noir', look: { ...N, sat: 0, con: 1.42, tone: [0.97, 0.98, 1], vig: 0.7, grain: 0.045 } }, sepia: { label: 'Sepia', look: { ...N, sat: 0, con: 1, tone: [1.05, 0.93, 0.74], shade: [0.055, 0.03, 0.01], vig: 0.35, grain: 0.03 } },
};
export const SHAPES: Record<string, { label: string; a: number }> = { full: { label: 'Screen', a: 0 }, wide: { label: '16:9', a: 16 / 9 }, film: { label: '21:9', a: 21 / 9 }, classic: { label: '3:2', a: 1.5 }, square: { label: '1:1', a: 1 }, feed: { label: '4:5', a: 0.8 }, story: { label: '9:16', a: 9 / 16 } };
export type Edge = 'none' | 'caption' | 'border';
const LIM = 27, SET = ['front', 'rear', 'wheel', 'scene'];

export class PhotoMode {
  x = 0; y = 1.2; z = 5; yaw = 0; pitch = 0; roll = 0; fov = 38; dof = 0; focus = 6; exp = 1; speed = 0; steer = 0; others = true; mood = ''; look = 'natural'; shape = 'full'; edge: Edge = 'none'; big = false; grid = false; from: 'pause' | 'results' = 'pause'; shot = ''; side = 1; busy = false; /** Size the picture is drawn at while it is taken. */ size: { w: number; h: number } | null = null;
  private steer0 = 0; private lights0: boolean | null = null; private home = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 50 }; private glide: { t: number; a: number[]; b: number[] } | null = null; private e = new THREE.Euler(); private v = new THREE.Vector3(); private w = new THREE.Vector3(); onChange = () => {};
  constructor(private G: Game) {}
  private pose() { return [this.x, this.y, this.z, this.yaw, this.pitch, this.fov, this.roll]; }
  enter(from: 'pause' | 'results') {
    const G = this.G, c = G.cam, e = this.e.setFromQuaternion(c.quaternion, 'YXZ'); this.from = from; Object.assign(this, { x: c.position.x, y: c.position.y, z: c.position.z, yaw: e.y, pitch: e.x, roll: 0, fov: Math.min(c.fov, 60), dof: 0, focus: c.position.distanceTo(G.car.root.position), exp: 1, speed: 0, others: true, mood: '', shot: '', look: 'natural', glide: null }); this.home = { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, fov: this.fov }; this.steer = this.steer0 = G.v.steer; this.lights0 = G.lightsManual;
  }
  leave() { const G = this.G; G.v.steer = this.steer0; G.lightsManual = this.lights0; if (this.mood) void G.sky.set(G.mood, 0.5); this.mood = ''; G.pipe.look = null; G.pipe.pan = null; G.pipe.dof = 0; G.traffic.group.visible = true; }
  /** Works out a ready-made view. Null means the one you arrived with. */
  place(id: string, side: number) {
    const G = this.G, R = G.world.route, v = G.v, P = G.car.root.position, S = SHOTS.find(q => q.id === id)!; const K = v.c.len / 4.3, h = S.road ? R.heading(v.s) : v.h, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
    if (id === 'seat') { const c = v.c.cam.cock; G.car.root.updateMatrixWorld(true); G.car.body.localToWorld(this.v.set(c[0], c[1], c[2])); return { x: this.v.x, y: this.v.y, z: this.v.z, yaw: -v.h, pitch: Math.atan(v.slopeP) - 0.09, fov: S.fov, dof: 0, roll: -Math.atan(v.slopeR), focus: 4, off: 0 }; }
    const put = (a: number[], o: THREE.Vector3) => { if (S.road) { const s = clamp(v.s + a[0], 12, R.length - 12), L = R.limits(s), l = a[0] > 0 && a[1] ? (side > 0 ? L[1] - 0.8 : L[0] + 0.8) : clamp(v.l * 0.4 + a[1] * side, L[0] + 0.6, L[1] - 0.6), q = { x: 0, y: 0, z: 0 }; R.pos(s, l, q); return a[0] === 0 ? o.set(P.x, P.y + a[2], P.z) : o.set(q.x, R.surface(s, clamp(l, -HALF, HALF)) + a[2], q.z); } const f = a[0] * K, r = a[1] * side; return o.set(P.x + fx * f + rx * r, P.y + a[2] + f * v.slopeP, P.z + fz * f + rz * r); };
    const at = put(S.at, this.v).clone(), to = put(S.to, this.w), x0 = at.x, z0 = at.z; G.rig.keep(at, 0.35, false, v.s); this.lift(at); const dx = to.x - at.x, dy = to.y - at.y, dz = to.z - at.z, D = Math.hypot(dx, dz), full = Math.hypot(D, dy); const port = G.cam.aspect < 1 && !S.road ? 1.32 : 1;
    return { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, D), fov: Math.min(80, S.fov * port), dof: S.dof, roll: (S.roll || 0) * side, focus: S.id === 'scene' ? 14 : Math.max(0.8, full - (S.road ? 1.6 : 0.9)), off: Math.hypot(at.x - x0, at.z - z0) };
  }
  private lift(p: { x: number; y: number; z: number }) { const R = this.G.world.route, q = R.project(p.x, p.z, this.G.v.s), g = Math.abs(q.l) < HALF + 1 ? R.surface(q.s, q.l) : R.ground(q.s, q.l, p.x, p.z); p.y = clamp(p.y, g + 0.18, g + 18); const t = R.inside('tunnel', q.s, 1); if (t) p.y = Math.min(p.y, g + 4.2); }
  /** Goes to a ready-made view. Asking for the same one again crosses to the other side of the car. */
  go(id: string, now = false) {
    let side = this.side; if (this.shot === id) side = -side; else if (id !== 'seat') { const a = this.place(id, 1), b = this.place(id, -1); side = a.off <= b.off + 0.3 ? 1 : -1; } const q = this.place(id, side); this.side = side; this.shot = id; this.dof = q.dof; this.focus = q.focus; const a = this.pose(), b = [q.x, q.y, q.z, q.yaw, q.pitch, q.fov, q.roll]; b[3] = a[3] + wrapPi(b[3] - a[3]); this.set(b); this.glide = now || settings.reducedMotion || id === 'seat' ? null : { t: 0, a, b }; if (this.glide) this.set(a); this.onChange();
  }
  reset() { const h = this.home, a = this.pose(), b = [h.x, h.y, h.z, a[3] + wrapPi(h.yaw - a[3]), h.pitch, h.fov, 0]; this.shot = ''; this.dof = 0; this.glide = settings.reducedMotion ? null : { t: 0, a, b }; if (!this.glide) this.set(b); this.onChange(); }
  private set(b: number[]) { [this.x, this.y, this.z, this.yaw, this.pitch, this.fov, this.roll] = b; }
  move(dx: number, dy: number, f: number, r: number, u: number) {
    if (this.busy) return; this.glide = null; this.yaw -= dx * 0.0035 * this.fov / 50; this.pitch = clamp(this.pitch - dy * 0.0035 * this.fov / 50, -1.45, 1.45); if (!f && !r && !u) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.x += -s * f + c * r; this.z += -c * f - s * r; this.y += u; const car = this.G.car.root.position, d = Math.hypot(this.x - car.x, this.z - car.z); if (d > LIM) { this.x = car.x + (this.x - car.x) * LIM / d; this.z = car.z + (this.z - car.z) * LIM / d; } this.lift(this); this.shot = '';
  }
  zoom(k: number) { this.glide = null; this.fov = clamp(this.fov * k, 10, 90); this.onChange(); }
  /** Focuses on whatever is at this point of the screen (pixels). */
  aim(px: number, py: number) { const d = this.G.pipe.depthAt(px / innerWidth, 1 - py / innerHeight) || Math.hypot(this.x - this.G.car.root.position.x, this.z - this.G.car.root.position.z); this.focus = clamp(d, 0.4, 200); if (this.dof < 0.05) this.dof = 0.6; this.G.sound.ui('move'); this.onChange(); }
  setMood(m: string) { this.mood = m; void this.G.sky.set(m || this.G.mood, 0.5); }
  moods() { return Object.keys(MOODS).map(k => [k, MOODS[k].label] as [string, string]); }
  /** Before the car is posed. */
  pre() { this.G.v.steer = this.steer; }
  /** Puts the camera and the picture settings in place. */
  apply(dt: number) {
    const G = this.G, c = G.cam, p = G.pipe; if (this.glide) { const g = this.glide; g.t = Math.min(1, g.t + dt / 0.55); const k = 1 - (1 - g.t) ** 3; this.set(g.a.map((q, i) => q + (g.b[i] - q) * k)); if (g.t >= 1) this.glide = null; }
    c.position.set(this.x, this.y, this.z); c.quaternion.setFromEuler(this.e.set(this.pitch, this.yaw, this.roll, 'YXZ')); c.fov = this.fov; c.near = 0.06; c.updateProjectionMatrix(); c.updateMatrixWorld(); p.dof = this.dof; p.focus = this.focus; p.motionBlur = 0; p.look = LOOKS[this.look].look; G.car.spin(this.speed);
    p.pan = this.speed > 0.01 ? { by: this.v.set(Math.sin(G.v.h), G.v.slopeP, -Math.cos(G.v.h)).multiplyScalar(this.speed * 0.8).clone(), car: G.car.root, half: this.w.set(G.v.c.wid / 2 + 0.1, 0.68, G.v.c.len / 2).clone() } : null;
    if (!this.others) { G.traffic.group.visible = false; for (const r of G.race?.rivals || []) r.m.root.visible = false; } else G.traffic.group.visible = true;
  }
  /** The part of the screen that ends up in the picture, in CSS pixels. */
  frame() { const W = innerWidth, H = innerHeight, a = SHAPES[this.shape].a; if (!a) return { x: 0, y: 0, w: W, h: H }; const w = Math.min(W, H * a), h = w / a; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }
  private long() { const q = this.G.qname, m = Math.min(this.G.r.capabilities.maxTextureSize, 4096); return Math.min(m, this.big ? (isTouch || q === 'low' || q === 'medium' ? 2560 : 3840) : 1920); }
  /** Draws the scene at picture size into its own canvas. */
  private grab(long: number) {
    const G = this.G, c = G.cam, f = this.frame(), a = f.w / f.h, w = Math.round(a >= 1 ? long : long * a), h = Math.round(a >= 1 ? long / a : long), fov = c.fov, asp = c.aspect, sc = G.pipe.scale; c.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * f.h / innerHeight) * 180 / Math.PI; c.aspect = a; c.updateProjectionMatrix(); G.pipe.dofK = innerHeight / f.h; G.pipe.scale = 1; this.size = { w, h };
    const out = document.createElement('canvas'); out.width = w; out.height = h; try { for (let i = 0; i < 3; i++) G.draw(0); out.getContext('2d')!.drawImage(G.canvas, 0, 0, w, h); } finally { this.size = null; G.pipe.dofK = 1; G.pipe.scale = sc; c.fov = fov; c.aspect = asp; c.updateProjectionMatrix(); G.draw(0); } return out;
  }
  caption() { const G = this.G, y = Math.round(G.world.route.roadY(G.v.s)); return { a: G.world.route.stageAt(G.v.s).name, b: `${G.v.c.name}, ${settings.units === 'mph' ? `${Math.round(y * 3.281)} ft` : `${y} m`} above the lake` }; }
  /** Adds the caption or the white border. */
  private finish(p: HTMLCanvasElement) {
    if (this.edge === 'none') return p; const c = document.createElement('canvas'), t = this.caption(), u = Math.min(p.width, p.height), B = this.edge === 'border', m = B ? Math.round(u * 0.035) : 0, foot = B ? Math.round(u * 0.14) : 0; c.width = p.width + m * 2; c.height = p.height + m + (B ? foot : 0); const g = c.getContext('2d')!; if (B) { g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(p, m, m); if (!B) { const k = g.createLinearGradient(0, c.height * 0.72, 0, c.height); k.addColorStop(0, '#0000'); k.addColorStop(1, '#000b'); g.fillStyle = k; g.fillRect(0, 0, c.width, c.height); }
    const x = B ? m : u * 0.045, y = B ? p.height + m + foot * 0.5 : c.height - u * 0.062, big = u * 0.052, sm = u * 0.026; g.fillStyle = B ? '#14191b' : '#fff'; g.textBaseline = 'middle'; g.font = `700 ${big}px "Barlow Condensed", sans-serif`; g.fillText(t.a, x, y - sm * 0.55); g.font = `500 ${sm}px Barlow, sans-serif`; g.globalAlpha = 0.8; g.fillText(t.b, x, y + big * 0.62); g.globalAlpha = 1; g.textAlign = 'right'; g.font = `700 ${big}px "Barlow Condensed", sans-serif`; g.fillText('ALTAVIA', c.width - x, y); return c;
  }
  /** Takes the picture that is framed on screen. */
  take() { return this.finish(this.grab(this.long())); }
  /** Four views of the car on one sheet. */
  sheet() {
    const was = this.pose(), keep = [this.dof, this.focus, this.side] as const, shot = this.shot, cells: HTMLCanvasElement[] = []; for (const id of SET) { this.shot = ''; this.go(id, true); this.apply(0); cells.push(this.grab(this.long() / 2)); } this.set(was); [this.dof, this.focus, this.side] = keep; this.shot = shot; this.apply(0); this.onChange(); const w = cells[0].width, h = cells[0].height, m = Math.round(Math.min(w, h) * 0.02), c = document.createElement('canvas'); c.width = w * 2 + m; c.height = h * 2 + m; const g = c.getContext('2d')!; g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, c.width, c.height); cells.forEach((q, i) => g.drawImage(q, (i & 1) * (w + m), (i >> 1) * (h + m))); return this.finish(c);
  }
  /** What the driver sees right now, without stopping. */
  quick() { const s = this.shape, e = this.edge, b = this.big; this.shape = 'full'; this.edge = 'none'; this.big = false; const c = this.take(); this.shape = s; this.edge = e; this.big = b; return c; }
  async save(c: HTMLCanvasElement) {
    const G = this.G, b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) { G.ui.toast('The picture could not be saved', 'bad'); return; } const name = `altavia-${G.world.route.stageAt(G.v.s).id}-${Date.now() % 1e7}.png`, file = new File([b], name, { type: 'image/png' });
    if (isTouch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'ALTAVIA' }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); G.ui.toast(`Photo saved, ${c.width} × ${c.height}`, 'good');
  }
}
