import * as THREE from 'three';
import { clamp, damp, wrapPi } from '../core/math';
import { settings } from '../core/settings';
import { CarModel } from '../car/model';
import { Vehicle } from '../car/physics';
import { Build, CARS, stock } from '../car/specs';
import type { Route } from '../world/route';

/* Two people on one road. The browsers talk to each other directly; a public PeerJS server only introduces them. */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PRE = 'altavia-v1-';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ABC[b % 32]).join('');
export const cleanCode = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const cleanName = (t: unknown) => (typeof t === 'string' ? t.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 14) : '') || 'Friend';
const num = (x: unknown, a: number, b: number) => (typeof x === 'number' && isFinite(x) ? clamp(x, a, b) : 0);
/** Whatever arrives from the other side is untrusted: keep only fields we know, of the right kind and size. */
function cleanBuild(car: number, raw: any): Build { const b: any = { ...stock(CARS[car]) }; if (raw && typeof raw === 'object') for (const k of Object.keys(b)) { const v = raw[k]; if (typeof v !== typeof b[k]) continue; if (k === 'num') b[k] = Math.round(num(v, 0, 99)); else if (typeof v === 'number') b[k] = num(v, -10, 10); else if (typeof v === 'boolean') b[k] = v; else if (typeof v === 'string' && /^[#\w \-]{0,24}$/.test(v)) b[k] = v; } return b; }

export type LinkState = 'off' | 'opening' | 'waiting' | 'joining' | 'on' | 'error';
export interface Go { mode: 'journey' | 'race'; stage: string; s: number; time: string; weather: string; journey: boolean }
export interface LinkHooks { state(s: LinkState, note?: string): void; hello(name: string, car: number, build: Build): void; car(car: number, build: Build): void; go(g: Go): void; ready(): void; start(late: number): void; done(t: number): void }

export class Link {
  state: LinkState = 'off'; note = ''; host = false; code = ''; rtt = 0.08; private peer: any; private ev: any; private st: any; private timer = 0; private clock = 0; private bestRtt = 9; private samples = 0; heard = 0; onState?: (d: number[]) => void;
  constructor(private hooks: LinkHooks) {}
  private set(s: LinkState, note = '') { this.state = s; this.note = note; this.hooks.state(s, note); }
  private async open(id?: string) {
    this.close(); this.set('opening'); const { Peer } = await import('peerjs'); let opt: any = { debug: 0 }; const q = import.meta.env.DEV ? new URLSearchParams(location.search).get('broker') : null; if (q) { const [host, port] = q.split(':'); opt = { ...opt, host, port: +port, path: '/', secure: false }; }
    const p = (this.peer = id ? new Peer(id, opt) : new Peer(opt)); return p;
  }
  private fail(e: any) {
    const t = e?.type; if (this.state === 'on' && (t === 'network' || t === 'disconnected' || t === 'server-error' || t === 'socket-error')) return;   // the introduction is over, the direct link lives on
    this.drop(); this.set('error', t === 'peer-unavailable' ? 'Nobody is waiting under that code. Check it with your friend.' : t === 'unavailable-id' ? 'That code is taken. Create a new one.' : t === 'browser-incompatible' ? 'This browser cannot connect to other players.' : 'Could not reach the meeting server. Check your connection and try again.');
  }
  async create() { try { this.host = true; this.code = newCode(); const code = this.code, p = await this.open(PRE + code); if (this.peer !== p) return; this.host = true; this.code = code; p.on('open', () => this.set('waiting')); p.on('error', (e: any) => this.peer === p && this.fail(e)); p.on('connection', (c: any) => { if (this.ev && this.st && this.state === 'on') { c.on('open', () => c.close()); return; } this.take(c); }); } catch (e) { this.fail(e); } }
  async join(raw: string) {
    const code = cleanCode(raw); if (code.length !== 6) { this.set('error', 'A code has six letters or numbers.'); return; }
    try { const p = await this.open(); if (this.peer !== p) return; this.host = false; this.code = code; this.set('joining'); p.on('error', (e: any) => this.peer === p && this.fail(e)); p.on('open', () => { this.take(p.connect(PRE + code, { label: 'ev', reliable: true, serialization: 'json' })); this.take(p.connect(PRE + code, { label: 'st', reliable: false, serialization: 'json' })); }); clearTimeout(this.late); this.late = setTimeout(() => { if (this.peer === p && this.state === 'joining') { this.drop(); this.set('error', 'Found your friend, but the two networks would not connect. Try another Wi-Fi or mobile data.'); } }, 20000) as any; } catch (e) { this.fail(e); }
  }
  private late = 0;
  private take(c: any) {
    if (c.label === 'ev') this.ev = c; else if (c.label === 'st') this.st = c; else return; c.on('data', (d: any) => { this.heard = performance.now(); try { if (c.label === 'ev') this.event(d); else this.fast(d); } catch (e) { console.warn('Ignored a bad message', e); } }); c.on('open', () => this.up()); c.on('close', () => { if (this.ev === c && this.state === 'on') { this.drop(); this.set('off', 'Your friend has left'); } });
  }
  private up() { if (!this.ev?.open || !this.st?.open || this.state === 'on') return; clearTimeout(this.late); this.heard = performance.now(); this.bestRtt = 9; this.samples = 0; this.set('on'); this.hello(); const ping = () => { this.fastSend({ p: performance.now() }); if (performance.now() - this.heard > 12000) { this.drop(); this.set('off', 'The connection to your friend was lost'); } }; ping(); this.timer = setInterval(ping, 700) as any; addEventListener('pagehide', this.bye); }
  private bye = () => this.close();
  hello() { this.send({ k: 'hello', name: settings.name, car: settings.car, build: { ...settings.builds[CARS[settings.car].id], ...settings.driver } }); }
  send(m: any) { if (this.ev?.open) this.ev.send(m); }
  private fastSend(m: any) { if (this.st?.open && (this.st.dataChannel?.bufferedAmount ?? 0) < 4000) this.st.send(m); }
  pose(d: number[]) { this.fastSend({ s: d }); }
  private event(m: any) {
    if (!m || typeof m !== 'object') return; const H = this.hooks, car = [0, 1, 2].includes(m.car) ? m.car : 0;
    if (m.k === 'hello') H.hello(cleanName(m.name), car, cleanBuild(car, m.build)); else if (m.k === 'car') H.car(car, cleanBuild(car, m.build)); else if (m.k === 'ready') H.ready(); else if (m.k === 'done') H.done(num(m.t, 0, 7200));
    else if (m.k === 'go' && !this.host) H.go({ mode: m.mode === 'race' ? 'race' : 'journey', stage: String(m.stage).slice(0, 12), s: num(m.s, 0, 1e5), time: String(m.time).slice(0, 12), weather: String(m.weather).slice(0, 12), journey: !!m.journey }); else if (m.k === 'start' && !this.host) H.start(this.rtt / 2);
  }
  private fast(m: any) {
    if (!m || typeof m !== 'object') return; if (typeof m.p === 'number') this.fastSend({ q: m.p, r: performance.now() }); else if (typeof m.q === 'number') { const now = performance.now(), rt = (now - m.q) / 1000; if (rt < 0 || rt > 5) return; this.rtt = damp(this.rtt, rt, 1, 0.5); if (rt < this.bestRtt * 1.15 || this.samples++ < 3) { this.bestRtt = Math.min(rt, this.bestRtt); this.clock = m.r + (rt * 500) - now; } }
    else if (Array.isArray(m.s) && m.s.length === 18 && m.s.every((x: any) => typeof x === 'number' && isFinite(x))) this.onState?.(m.s);
  }
  /** Seconds since the other side took a sample stamped t (their clock, ms). */
  age(t: number) { return (performance.now() + this.clock - t) / 1000; }
  private drop() { clearInterval(this.timer); clearTimeout(this.late); removeEventListener('pagehide', this.bye); const p = this.peer; this.peer = this.ev = this.st = undefined; try { p?.destroy(); } catch { /* already gone */ } }
  close() { this.drop(); if (this.state !== 'off') this.set('off'); }
}

/** The other driver's car: placed where it should be right now, not where it was when the message left. */
export class Friend {
  v!: Vehicle; m!: CarModel; seen = false; head = 0; away = false; private last: number[] | null = null; private got = 0; private n = 0; private sendT = 0; private load = 0;
  constructor(private link: Link, private R: Route, private scene: THREE.Scene, public name: string, private rich: number) { link.onState = d => { if (!this.last || d[0] > this.last[0]) { this.last = d; this.got = performance.now(); } }; }
  async setCar(car: number, b: Build) { const id = ++this.load, c = CARS[car], m = new CarModel(c, this.rich); await m.load([1, 2]); if (id !== this.load) { m.dispose(); return false; } m.dress(b); m.makeFar(); this.m?.dispose(); this.m = m; this.v = new Vehicle(c, this.R, 120); this.v.damageOn = false; this.scene.add(m.root); m.root.visible = false; this.seen = false; return true; }
  /** Sends our own car about thirty times a second. */
  tell(v: Vehicle, dt: number, head: number) { this.sendT += dt; if (this.sendT < 0.032) return; this.sendT = 0; const q = (x: number, k = 1000) => Math.round(x * k) / k; this.link.pose([Math.round(performance.now()), q(v.x), q(v.y), q(v.z), q(v.h, 1e4), q(v.u, 100), q(v.v, 100), q(v.r), q(v.steer), q(v.brake, 100), v.gear, q(v.pitch, 1e4), q(v.roll, 1e4), q(v.slopeP, 1e4), q(v.slopeR, 1e4), q(Math.max(...v.slip), 100), q(head, 10), q(v.s, 10)]); }
  step(dt: number) {
    const d = this.last, v = this.v; if (!d || !v) return; const age = clamp(this.link.age(d[0]), 0, 0.4); this.away = performance.now() - this.got > 1500; if (this.away) d[5] = d[6] = d[7] = 0; const h = d[4] + d[7] * age, mid = d[4] + d[7] * age * 0.5, fx = Math.sin(mid), fz = -Math.cos(mid); const tx = d[1] + (fx * d[5] - fz * d[6]) * age, tz = d[3] + (fz * d[5] + fx * d[6]) * age, ty = d[2] + d[5] * d[13] * age;
    const far = Math.hypot(tx - v.x, tz - v.z); if (!this.seen || far > 12) { v.x = tx; v.y = ty; v.z = tz; v.h = h; v.s = d[17]; this.seen = true; } else { const kx = Math.sin(v.h) * v.u + Math.cos(v.h) * v.v, kz = -Math.cos(v.h) * v.u + Math.sin(v.h) * v.v; v.x = damp(v.x + kx * dt, tx, 11, dt); v.z = damp(v.z + kz * dt, tz, 11, dt); v.y = damp(v.y, ty, 14, dt); v.h += v.r * dt; v.h += wrapPi(h - v.h) * (1 - Math.exp(-11 * dt)); }
    v.u = d[5]; v.v = d[6]; v.r = d[7]; v.steer = damp(v.steer, d[8], 16, dt); v.brake = d[9]; v.gear = clamp(Math.round(d[10]), -1, 8); v.pitch = damp(v.pitch, d[11], 12, dt); v.roll = damp(v.roll, d[12], 12, dt); v.slopeP = damp(v.slopeP, d[13], 12, dt); v.slopeR = damp(v.slopeR, d[14], 12, dt); this.head = d[16]; for (let i = 0; i < 4; i++) { v.slip[i] = i > 1 ? d[15] : 0; v.w[i] = v.u / (i < 2 ? v.c.Rf : v.c.Rr); } const p = this.R.project(v.x, v.z, v.s); v.s = p.s; v.l = p.l; this.n++; v.impacts.length = 0;
  }
  dispose() { this.load++; this.link.onState = undefined; this.m?.dispose(); }
}
