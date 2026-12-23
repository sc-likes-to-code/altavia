import type { Game } from '../game/game';
import { Clip, VIEWS } from '../game/replay';
import { fmt } from '../game/race';
import { isTouch, settings } from '../core/settings';
import { canShare, give } from '../core/save';
import { btn, h, icon, seg } from './dom';

const SPEEDS: [number, string][] = [[0.25, '¼'], [0.5, '½'], [1, '1×'], [2, '2×']];
/** The controls around a replay: running order, timeline with the moments worth seeing, cameras, and saving a clip. */
export class ReplayUI {
  private tower = h('div.tower', { role: 'group', 'aria-label': 'Follow a car' }); private line = h('input', { type: 'range', min: 0, max: 1, step: 0.001, 'aria-label': 'Place in the replay' }) as HTMLInputElement; private ticks = h('div.ticks'); private clock = h('span.num.clk'); private play = h('button.btn.pp', { type: 'button', 'data-first': true, onclick: () => this.toggle() }); private cams = h('div.cams'); private spd = h('div'); private card = h('div.clip'); private lamp = h('button.rec', { type: 'button', onclick: () => { this.until = 0; } }); private save = btn('Save best moment', () => { void this.best(); }, '.pri'); private rec = btn('Record', () => { void this.record(1e9); });
  private clip?: Clip; private until = 0; private last = 0; private shown = ''; private t = 0; private video?: string; private from = 0;
  constructor(private G: Game, private el: HTMLElement) {
    this.line.oninput = () => { this.R?.seek(this.pos(+this.line.value)); this.wake(); this.draw(true); }; addEventListener('keydown', e => this.key(e)); for (const n of ['pointermove', 'pointerdown', 'keydown']) addEventListener(n, () => this.wake(), { passive: true });
  }
  private get R() { return this.G.replay; }
  private pos(k: number) { const T = this.R!.tape; return T.start + (T.end - T.start) * k; }
  open() {
    const R = this.R; if (!R) return; this.shown = ''; this.wake(); if (this.from !== R.tape.end) { this.from = R.tape.end; this.drop(); } R.onEnd = () => this.wake(); const T = R.tape, len = T.end - T.start;
    this.ticks.replaceChildren(...R.marks.filter(m => m.kind !== 'start').map(m => h(`button${m === R.best ? '.star' : ''}`, { type: 'button', title: m.text, 'aria-label': `${m.text}, ${fmt(Math.max(0, m.t))}`, 'data-k': m.kind, 'data-s': 'move', style: `left:${((m.t - T.start) / len * 100).toFixed(2)}%`, onclick: () => { R.seek(m.t - 2.5); R.playing = true; this.draw(true); } }))); const film = !!Clip.type();
    this.el.replaceChildren(this.tower, this.lamp, h('div.top', null, btn('Photo', () => { R.playing = false; this.G.enterPhoto(); }, '.ph', 'cam'), btn('Close', () => { void this.close(); }, '', 'close')), this.card, h('div.panel.dock', null, h('div.time', null, this.play, h('div.bar', null, this.ticks, this.line), this.clock), h('div.row.c', null, this.cams, this.spd), h('div.row.a', null, btn('Best moment', () => { R.seek(R.best.t - 4); R.playing = true; this.draw(true); }, '', 'star'), film ? this.save : null, film ? this.rec : null, isTouch ? null : h('p.dim.keys', null, 'Space plays and pauses, left and right skip, 1 to 6 picks a camera')))); this.pick(); this.draw(true);
  }
  private pick() { const R = this.R!; this.cams.replaceChildren(...VIEWS.map(([v, t], i) => h('button.chip', { type: 'button', 'data-s': 'move', 'aria-pressed': String(R.view === v), 'aria-keyshortcuts': String(i + 1), onclick: () => { R.shootFrom(v); this.shown = ''; this.pick(); } }, t))); this.spd.replaceChildren(seg(SPEEDS, R.speed, v => { R.speed = v; }, 'Speed')); }
  private toggle() { const R = this.R!; if (!R.playing && R.at >= R.tape.end - 0.05) R.seek(R.tape.start); R.playing = !R.playing; this.draw(true); }
  private wake() { this.last = performance.now(); this.el.classList.remove('idle'); }
  /** Escape, or the back button of a gamepad: first puts the clip away, then leaves. */
  back() { if (this.card.classList.contains('on')) this.drop(); else void this.close(); }
  async close() { if (this.clip) { this.until = 0; await this.endClip(); } this.drop(); await this.G.unwatch(); }
  private drop() { if (this.video) URL.revokeObjectURL(this.video); this.video = undefined; this.card.replaceChildren(); this.card.classList.remove('on'); }
  /** Runs on every picture. */
  frame() { const R = this.R; if (!R) return; if (this.clip && (R.at >= this.until || !R.playing)) void this.endClip(); const now = performance.now(); if (now - this.t > 90) { this.t = now; this.draw(false); } this.el.classList.toggle('idle', R.playing && now - this.last > 3400 && !this.card.classList.contains('on')); }
  private draw(all: boolean) {
    const R = this.R!, T = R.tape; if (all || document.activeElement !== this.line || R.playing) this.line.value = String((R.at - T.start) / (T.end - T.start)); this.line.style.setProperty('--v', `${+this.line.value * 100}%`); const c = fmt(Math.max(0, R.at)).slice(0, -1); if (this.clock.textContent !== c) this.clock.textContent = c; const p = R.playing ? 'pause' : 'play'; if (this.play.dataset.i !== p) { this.play.dataset.i = p; this.play.replaceChildren(icon(p)); this.play.setAttribute('aria-label', p === 'pause' ? 'Pause' : 'Play'); }
    if (this.clip) this.lamp.textContent = `Recording ${this.clip.secs.toFixed(0)} s, stop`; this.lamp.classList.toggle('on', !!this.clip); this.save.toggleAttribute('disabled', !!this.clip); this.rec.toggleAttribute('disabled', !!this.clip);
    const O = T.order(R.at), k = `${O.join()}.${R.who}`; if (k === this.shown) return; this.shown = k; this.tower.style.display = T.reels.length > 1 ? '' : 'none'; this.tower.replaceChildren(...O.map((n, i) => h(`button${T.reels[n].me ? '.me' : ''}`, { type: 'button', 'data-s': 'move', 'aria-pressed': String(n === R.who), onclick: () => { R.follow(n); this.shown = ''; this.pick(); this.draw(true); } }, h('span.pos', { 'data-p': String(i + 1) }, String(i + 1)), T.reels[n].name))); (this.el.querySelector('.ph') as HTMLElement).style.display = R.mine ? '' : 'none';
  }
  // ---- clips
  /** Goes back to the best moment and films it from start to finish. */
  private async best() { const R = this.R!; R.speed = 1; this.pick(); R.seek(R.best.t - 4.6); await this.record(Math.min(R.best.t + 3.2, R.tape.end - 0.05)); }
  private async record(until: number) { const R = this.R!, G = this.G; if (this.clip) return; if (R.at >= R.tape.end - 1) R.seek(R.tape.start); this.drop(); R.playing = true; await Promise.race([G.sound.start(), new Promise(r => setTimeout(r, 900))]); /* a clip without sound is better than none */ await new Promise(r => setTimeout(r, 160)); if (this.R !== R) return; try { this.clip = G.clip = new Clip(G.canvas, G.sound.tap(), `altavia-${G.world.route.stageAt(R.v.s).id}-${Date.now() % 1e7}`); this.until = until; this.last = 0; } catch { G.ui.toast('This browser could not record the video', 'bad'); } this.draw(true); }
  private async endClip() {
    const c = this.clip; if (!c) return; this.clip = this.G.clip = undefined; let f: File; try { f = await c.stop(); } catch { this.G.ui.toast('The video could not be made', 'bad'); return; } if (!f.size || !this.R) return; this.R.playing = false; this.video = URL.createObjectURL(f); const v = h('video', { src: this.video, loop: true, playsinline: true, controls: true, 'aria-label': 'Your clip' }) as HTMLVideoElement; v.muted = true; v.autoplay = !settings.reducedMotion; const share = canShare(f);
    this.card.replaceChildren(v, h('div.acts', null, h('button.btn.pri', { type: 'button', 'data-first': true, onclick: () => { void give(f, false); this.G.ui.toast('Clip saved', 'good'); } }, 'Save clip'), share ? btn('Share', () => { void give(f, true); }) : null, btn('Discard', () => this.drop()))); this.card.classList.add('on'); this.wake(); if (!isTouch) (this.card.querySelector('.pri') as HTMLElement).focus({ preventScroll: true });
  }
  private key(e: KeyboardEvent) {
    const R = this.R; if (this.G.screen !== 'replay' || !R || e.ctrlKey || e.metaKey || e.altKey) return; const on = document.activeElement as HTMLElement, k = e.code; if (k === 'Escape') { e.preventDefault(); this.back(); return; } if (k === 'Space' && !(on?.tagName === 'BUTTON' && on !== this.play)) { e.preventDefault(); if (!e.repeat) this.toggle(); return; }
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && on?.tagName !== 'VIDEO') { e.preventDefault(); R.seek(R.at + (k === 'ArrowLeft' ? -3 : 3)); this.draw(true); return; } const n = /^(?:Digit|Numpad)([1-6])$/.exec(k); if (n) { R.shootFrom(VIEWS[+n[1] - 1][0]); this.shown = ''; this.pick(); }
  }
}
