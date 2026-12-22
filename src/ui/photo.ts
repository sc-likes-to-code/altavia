import type { Game } from '../game/game';
import { Edge, LOOKS, SHAPES, SHOTS } from '../game/photo';
import { isTouch, settings } from '../core/settings';
import { btn, h, icon, range, seg, sw, tabs } from './dom';

const TABS = ['Angle', 'Lens', 'Look', 'Frame', 'Scene'];
/** Everything on screen in photo mode: the frame, the tabs of choices and the ways to move the camera. */
export class PhotoUI {
  private tab = 0; private box = h('div.row'); private view = h('div#frame', null, h('i.g'), h('div.cap', null, h('b'), h('span'), h('em', null, 'ALTAVIA'))); private ring = h('div#ring'); private mv = [0, 0]; private up = 0; private keys = new Set<string>(); private last = ''; private hidden = false; private pads: boolean[] = [];
  constructor(private G: Game, private el: HTMLElement) { G.photo.onChange = () => { if (G.screen === 'photo') this.fill(); }; this.pointer(); this.keyboard(); G.onFrame.push(dt => this.step(dt)); }
  open() {
    const G = this.G; this.hidden = false; this.last = ''; this.mv = [0, 0]; this.up = 0;
    const lift = (t: string, d: number, l: string) => { const b = h('button.btn', { type: 'button', 'aria-label': l }, t); b.onpointerdown = () => { this.up = d; }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => { this.up = 0; }; return b; };
    this.el.replaceChildren(this.view, this.ring, h('div.move', null, this.stick(), h('div', null, lift('↑', 1, 'Camera up'), lift('↓', -1, 'Camera down'))),
      h('div.top', null, h('button.btn.pri', { type: 'button', 'data-first': true, 'data-s': 'move', onclick: () => G.snap() }, icon('cam'), 'Take photo'), btn('Four views', () => G.snap(true)), btn('Hide panel', () => this.hide(true)), btn('Close', () => G.leavePhoto())),
      h('button.btn.back', { type: 'button', onclick: () => this.hide(false) }, 'Show panel'),
      h('div.panel.dock', null, tabs(TABS, () => this.tab, i => { this.tab = i; this.fill(); }), this.box, isTouch ? null : h('p.dim.keys', null, 'Drag to look, click to focus, wheel to zoom. W A S D moves, E and Q raise and lower. 1 to 0 picks an angle, Enter takes the photo, H hides this panel.'))); this.fill(); this.hide(false);
  }
  private hide(on: boolean) { this.hidden = on; this.el.classList.toggle('bare', on); }
  private chips(L: [string, string][], cur: string, pick: (id: string) => void) { return L.map(([id, t]) => h('button.chip', { type: 'button', 'data-s': 'move', 'aria-pressed': String(id === cur), onclick: () => { pick(id); this.fill(); } }, t)); }
  private fill() {
    const p = this.G.photo, x = this.box.scrollLeft; const f = (t: string, a: number, b: number, s: number, v: number, set: (v: number) => void) => h('label', null, t, range(a, b, s, v, set, t)); const g = (t: string, ...k: HTMLElement[]) => h('div.grp2', null, h('span', null, t), ...k);
    const R: (() => HTMLElement[])[] = [
      () => [...this.chips(SHOTS.map(s => [s.id, s.label] as [string, string]), p.shot, id => p.go(id)), h('button.chip', { type: 'button', onclick: () => p.reset() }, 'Where I came in'), h('button.chip', { type: 'button', onclick: () => { if (p.shot && p.shot !== 'seat') p.go(p.shot); }, disabled: !p.shot || p.shot === 'seat' || null }, 'Other side')],
      () => [f('Zoom', 12, 90, 1, 102 - p.fov, v => { p.fov = 102 - v; }), f('Background blur', 0, 1.5, 0.05, p.dof, v => { p.dof = v; }), f('Focus distance', 0, 1, 0.005, Math.log(p.focus / 0.4) / Math.log(500), v => { p.focus = 0.4 * 500 ** v; if (p.dof < 0.05) p.dof = 0.6; }), f('Speed blur', 0, 1, 0.02, p.speed, v => { p.speed = v; }), f('Tilt', -0.6, 0.6, 0.01, p.roll, v => { p.roll = v; }), f('Brightness', 0.4, 2.2, 0.05, p.exp, v => { p.exp = v; })],
      () => this.chips(Object.keys(LOOKS).map(k => [k, LOOKS[k].label] as [string, string]), p.look, id => { p.look = id; }),
      () => [g('Shape', seg(Object.keys(SHAPES).map(k => [k, SHAPES[k].label] as [string, string]), p.shape, v => { p.shape = v; }, 'Shape')), g('Edge', seg([['none', 'Plain'], ['caption', 'Caption'], ['border', 'White border']], p.edge, v => { p.edge = v as Edge; }, 'Edge')), g('Size', seg([[0, 'Normal'], [1, 'Large']], p.big ? 1 : 0, v => { p.big = !!v; }, 'Size')), g('Guide lines', sw(p.grid, v => { p.grid = v; }, 'Guide lines'))],
      () => [g('Time of day', seg([['', 'As it is'], ...p.moods()], p.mood, v => p.setMood(v), 'Time of day')), g('Headlights', sw(this.G.lightsOn, v => { this.G.lightsManual = v; }, 'Headlights')), g('Other cars', sw(p.others, v => { p.others = v; }, 'Other cars')), f('Front wheels', -1, 1, 0.05, p.steer / this.G.v.c.lock, v => { p.steer = v * this.G.v.c.lock; })],
    ]; this.box.replaceChildren(...R[this.tab]()); this.box.scrollLeft = x;
  }
  /** Keeps the frame on screen in step with the choices. */
  frame() { const p = this.G.photo, f = p.frame(), k = [f.x | 0, f.y | 0, f.w | 0, f.h | 0, p.edge, p.grid].join(); if (k === this.last) return; this.last = k; const s = this.view.style, t = p.caption(); s.left = `${f.x}px`; s.top = `${f.y}px`; s.width = `${f.w}px`; s.height = `${f.h}px`; s.setProperty('--u', `${Math.min(f.w, f.h) / 100}px`); this.view.className = `${p.edge}${p.grid ? ' grid' : ''}${p.shape === 'full' ? ' all' : ''}`; const c = this.view.lastChild as HTMLElement; c.children[0].textContent = t.a; c.children[1].textContent = t.b; }
  private stick() { const pad = h('div.pad', { 'aria-label': 'Move camera' }, h('i')), nub = pad.firstChild as HTMLElement; let id = -1; pad.onpointerdown = e => { id = e.pointerId; try { pad.setPointerCapture(id); } catch { /* finger already lifted */ } }; pad.onpointermove = e => { if (e.pointerId !== id) return; const r = pad.getBoundingClientRect(), q = r.width / 2, c = (v: number) => Math.max(-1, Math.min(1, v / (q * 0.8))); this.mv = [c(e.clientX - r.left - q), c(e.clientY - r.top - q)]; nub.style.transform = `translate(${this.mv[0] * q * 0.55}px,${this.mv[1] * q * 0.55}px)`; }; pad.onpointerup = pad.onpointercancel = () => { id = -1; this.mv = [0, 0]; nub.style.transform = ''; }; return pad; }
  private pointer() {
    const G = this.G, c = G.canvas, pts = new Map<number, [number, number]>(); let pd = 0, moved = 0, t0 = 0, many = false; const on = () => G.screen === 'photo';
    c.addEventListener('pointerdown', e => { if (!on()) return; if (!pts.size) { moved = 0; many = false; t0 = performance.now(); } pts.set(e.pointerId, [e.clientX, e.clientY]); pd = 0; if (pts.size > 1) many = true; });
    addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || !on()) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); if (pts.size === 1 && moved > 6) G.photo.move(dx, dy, 0, 0, 0); p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) G.photo.zoom(pd / d); pd = d; } });
    const up = (e: PointerEvent) => { if (!pts.delete(e.pointerId) || pts.size || !on() || e.type === 'pointercancel') return; if (!many && moved <= 6 && performance.now() - t0 < 450) { G.photo.aim(e.clientX, e.clientY); const s = this.ring.style; s.left = `${e.clientX}px`; s.top = `${e.clientY}px`; this.ring.classList.remove('on'); void this.ring.offsetWidth; this.ring.classList.add('on'); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { if (on()) G.photo.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: true });
  }
  private keyboard() {
    const G = this.G; addEventListener('keydown', e => { if (G.screen !== 'photo' || e.ctrlKey || e.metaKey || e.altKey) return; this.keys.add(e.code); if (e.repeat) return; const p = G.photo, d = /^Digit(\d)$/.exec(e.code), L = Object.keys(LOOKS), onBtn = (e.target as HTMLElement)?.tagName === 'BUTTON'; if (d) p.go(SHOTS[(+d[1] + 9) % 10].id); else if (e.code === 'Enter' && !onBtn) void G.snap(); else if (e.code === 'KeyH') this.hide(!this.hidden); else if (e.code === 'KeyG') { p.grid = !p.grid; this.fill(); } else if (e.code === 'KeyF') { if (p.shot && p.shot !== 'seat') p.go(p.shot); } else if (e.code === 'KeyL') { p.look = L[(L.indexOf(p.look) + (e.shiftKey ? L.length - 1 : 1)) % L.length]; this.fill(); } }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  private step(dt: number) {
    const G = this.G; if (G.screen !== 'photo') { this.keys.clear(); return; } const K = this.keys, k = (a: string, b: string) => (K.has(a) ? 1 : 0) - (K.has(b) ? 1 : 0), s = dt * (K.has('ShiftLeft') ? 7 : 2.6); let f = k('KeyW', 'KeyS') - this.mv[1], r = k('KeyD', 'KeyA') + this.mv[0], u = k('KeyE', 'KeyQ') + this.up, yx = 0, yy = 0;
    const g = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected); if (g) { const a = (i: number) => { const v = g.axes[i] || 0; return Math.abs(v) < 0.14 ? 0 : v; }, b = (i: number) => g.buttons[i]?.value || 0; r += a(0); f -= a(1); yx = a(2) * dt * 420; yy = a(3) * dt * 420; u += b(7) - b(6); const now = [2, 3].map(i => b(i) > 0.5); if (now[0] && !this.pads[0]) void G.snap(); if (now[1] && !this.pads[1]) G.photo.go(SHOTS[(SHOTS.findIndex(q => q.id === G.photo.shot) + 1) % SHOTS.length].id); this.pads = now; }
    if (f || r || u || yx || yy) G.photo.move(yx, yy, f * s, r * s, u * s); void settings;
  }
}
