import type { Game } from '../game/game';
import { isTouch, settings } from '../core/settings';
import { h } from './dom';
import P from './profile.json';
import WORD from './word.svg?raw';

const N = P.h.length - 1, wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** A picture of a place on the road, taken in the game. */
export const shot = (id: string, small = false) => `${import.meta.env.BASE_URL}shots/${id}${small ? '_m' : ''}.webp`;
let marks = 0;
/** The wordmark: letters with the road cut through them. */
export const word = () => { const id = `wm${++marks}`; return h('div.mark', { html: WORD.replace(/wmk/g, id) }); };
/** The road's height from end to end, with one place picked out. */
export const profile = (id = '') => { const i = P.at.findIndex(s => s.id === id), a = Math.round((P.at[i]?.a ?? 0) * N), b = i < 0 ? 0 : Math.round((P.at[i + 1]?.a ?? 1) * N); const line = (p: number, q: number) => P.h.slice(p, q + 1).map((y, k) => `${k ? 'L' : 'M'}${((p + k) / N * 1000).toFixed(1)} ${(97 - y * 0.94).toFixed(1)}`).join(''); return h('div.mini', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="${line(0, N)}"/>${b > a ? `<path class="on" d="${line(a, b)}"/>` : ''}</svg>` }); };

/** Everything before the menu. Loading is a drive along the real height profile of the road past pictures of its places,
 *  then the last picture comes alive as a short film, and any key starts the engine. */
export class Opening {
  el = document.getElementById('load')!; on = true; private at = 0; private shown = 'lago'; private since = performance.now(); private timer = 0; private want = 'lago'; private ride?: Animation[]; private ready = false; private q = (s: string) => this.el.querySelector(s) as HTMLElement;
  constructor(private G: Game, private done: () => void) {
    this.q('.go span').textContent = isTouch ? 'Tap to start' : 'Press any key'; this.el.addEventListener('click', () => this.press()); addEventListener('keydown', this.key, true); void this.fetch();
  }
  /** Brings the pictures in one after the other, so they never hold up the road itself for long. */
  private got = new Set(['lago']); private async fetch() { for (const s of P.at.slice(1)) { if (!this.on) return; const i = new Image(); i.src = shot(s.id); try { await i.decode(); this.got.add(s.id); } catch { return; } } }
  progress(f: number) {
    f = Math.min(1, f); if (!this.on || f <= this.at) return; const from = this.now(), ms = Math.max(350, Math.min(1100, (f - from) * 3200)); this.at = f; this.q('.prof').setAttribute('aria-valuenow', String(Math.round(f * 100))); this.q('.km b').textContent = (P.km * f).toFixed(1); [...this.el.querySelectorAll('.hill > i')].forEach((e, i) => e.classList.toggle('on', P.at[i].a <= f + 0.001)); this.drive(from, f, ms);
    const st = [...P.at].reverse().find(s => s.a <= f)!; this.want = st.id; this.next();
  }
  /** Whole path as key frames, so the browser can keep it moving while the game is busy building the road. */
  private drive(a: number, b: number, ms: number) {
    const box = this.q('.hill').getBoundingClientRect(), k = box.height / Math.max(1, box.width), n = Math.max(2, Math.ceil((b - a) * N) + 1), y = (p: number) => { const i = Math.min(N - 1, Math.max(0, p * N) | 0); return P.h[i] + (P.h[i + 1] - P.h[i]) * (p * N - i); }, at = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); this.ride?.forEach(r => r.cancel()); const o: KeyframeAnimationOptions = { duration: ms, fill: 'forwards', easing: 'linear' };
    this.ride = [this.q('.rider').animate(at.map(p => ({ transform: `translate(${p * 100}%, ${-y(p)}%)` })), o), this.q('.car').animate(at.map(p => ({ transform: `rotate(${-Math.atan((y(Math.min(1, p + 0.008)) - y(Math.max(0, p - 0.008))) / 100 / (Math.min(1, p + 0.008) - Math.max(0, p - 0.008)) * k)}rad)` })), o), this.q('.done').animate([a, b].map(p => ({ transform: `translateX(${(p - 1) * 100}%)` })), o), this.q('.done > div').animate([a, b].map(p => ({ transform: `translateX(${(1 - p) * 100}%)` })), o)]; this.leg = [a, b];
  }
  private leg = [0, 0]; private now() { const t = this.ride?.[0]?.effect?.getComputedTiming().progress; return t == null ? this.leg[1] : this.leg[0] + (this.leg[1] - this.leg[0]) * t; }
  /** Each place stays long enough to be seen. */
  private next() { if (this.want === this.shown || !this.on || this.ready) return; clearTimeout(this.timer); const left = 1500 - (performance.now() - this.since); if (left > 0 || !this.got.has(this.want)) { this.timer = setTimeout(() => this.next(), Math.max(200, left)) as any; return; } this.picture(this.want); }
  private picture(id: string) { this.shown = id; this.since = performance.now(); const box = this.q('.shots'), old = [...box.children], e = h('img', { src: shot(id), alt: '' }), st = P.at.find(s => s.id === id)!; box.append(e); void e.getBoundingClientRect(); e.classList.add('on'); setTimeout(() => old.forEach(o => o.remove()), 1000); const w = this.q('.where'); w.replaceChildren(h('b', null, st.name), h('span', null, st.tagline)); }
  /** The road is ready: back to the lake, where the picture starts to move. */
  async reveal() {
    if (this.ready) return; this.progress(1); this.ready = true; clearTimeout(this.timer); if (settings.reducedMotion) { this.end(); return; } if (this.shown !== 'lago') this.picture('lago'); await wait(1150); if (!this.on) return; this.G.startFilm(); await wait(120); if (!this.on) return; this.el.classList.add('film'); this.open = true; this.q('.go').focus({ preventScroll: true });
  }
  private open = false; private key = (e: KeyboardEvent) => { if (!this.on || !this.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|Tab|Shift.*|Control.*|Alt.*|Meta.*|OS.*|Print.*|Audio.*|Media.*)$/.test(e.code)) return; e.preventDefault(); e.stopImmediatePropagation(); this.press(); };
  /** Any key, tap or controller button. */
  press() { if (!this.on || !this.open) return; void this.G.sound.start(); this.G.ignite(); this.end(); }
  /** Loading failed: nothing more moves. */
  stop() { this.on = false; clearTimeout(this.timer); removeEventListener('keydown', this.key, true); }
  /** Where the wordmark stood, so that the one in the menu can carry on from there. */
  mark?: DOMRect;
  end() { if (!this.on) return; const film = this.open; this.on = false; this.G.film = null; removeEventListener('keydown', this.key, true); clearTimeout(this.timer); if (film) this.mark = this.q('.mark').getBoundingClientRect(); this.el.classList.remove('on'); this.ride?.forEach(r => r.cancel()); this.q('.shots').replaceChildren(); this.done(); }
}
