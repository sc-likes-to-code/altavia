import { clamp } from '../core/math';
/**
 * Trades resolution for frame rate. Called about twice a second.
 * It drops quickly when the game runs slowly, but only steps back up after half a minute of smooth running,
 * and each step up that fails doubles that wait (to four minutes at most). Stepping up eagerly makes the
 * picture bounce between two sizes, and every change costs a hitch.
 */
export class Scaler {
  scale = 1; private low = 0; private good = 0; private wait = 60; private raised = false;
  reset() { this.scale = 1; this.low = this.good = 0; this.wait = 60; this.raised = false; }
  tick(fps: number, target: number, min: number) {
    if (fps < target * 0.9) { this.low++; this.good = 0; } else { this.low = 0; if (fps > target * 0.97) this.good++; }
    if (this.low >= 2 && this.scale > min) {
      if (this.raised) this.wait = Math.min(480, this.wait * 2);
      this.raised = false; this.low = 0; this.scale = Math.max(min, this.scale * clamp(Math.sqrt(fps / target), 0.8, 0.92));
    } else if (this.scale < 1 && this.good >= this.wait) { this.scale = Math.min(1, this.scale + 0.08); this.good = 0; this.raised = true; }
  }
}
