// The automatic resolution must settle instead of stepping up and down, on fast, borderline and slow devices.
import { Scaler } from '../src/render/scaler';
const old = () => { let lo = 0, hi = 0; const o = { scale: 1, tick(f: number, t: number, min: number) { if (f < t * 0.9) { lo++; hi = 0; } else if (f > t * 0.97) { hi++; lo = 0; } else lo = hi = 0; if (lo >= 2 && o.scale > min) { o.scale = Math.max(min, o.scale * Math.min(0.94, Math.max(0.8, Math.sqrt(f / t)))); lo = 0; } else if (hi >= 8 && o.scale < 1) { o.scale = Math.min(1, o.scale + 0.05); hi = 4; } } }; return o; };
let bad = 0; const minutes = 10;
for (const [name, ms] of [['fast', 9], ['borderline', 17], ['slow', 24], ['very slow', 45]] as const) {
  const run = (s: { scale: number; tick(f: number, t: number, m: number): void }) => { let n = 0, r = 7, ok = 0; for (let i = 0; i < minutes * 120; i++) { r = (r * 16807) % 2147483647; const load = ms * (1 + 0.08 * Math.sin(i / 40) + 0.04 * (r / 2147483647 - 0.5)); const fps = Math.min(60, 1000 / (load * (0.25 + 0.75 * s.scale ** 2))); if (fps > 54) ok++; const w = s.scale; s.tick(fps, 60, 0.62); if (s.scale !== w) n++; } return { n, ok: ok / minutes / 120, end: s.scale }; };
  const a = run(old()), b = run(new Scaler()); console.log(name.padEnd(11), 'changes in', minutes, 'min: before', a.n, 'now', b.n, '| smooth', (b.ok * 100).toFixed(0) + '%', '(before', (a.ok * 100).toFixed(0) + '%)', 'final scale', b.end.toFixed(2)); if (b.n > 10 || b.ok < a.ok - 0.02) bad++;
}
const s = new Scaler(); s.tick(30, 60, 0.62); s.tick(30, 60, 0.62); const d = s.scale; for (let i = 0; i < 600; i++) s.tick(60, 60, 0.62); if (!(d < 1 && s.scale === 1)) { console.error('does not recover', d, s.scale); bad++; }
if (bad) { console.error('SCALE FAILED'); process.exit(1); } console.log('scale ok');
