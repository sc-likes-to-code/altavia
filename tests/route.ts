// The road must never cross itself, tighten below what the terrain can follow, or climb too steeply.
import { Route } from '../src/world/route';
const R = new Route(); let bad = 0; const deg = 180 / Math.PI;
for (const s of R.stages) { let g = 0, k = 0; for (let x = s.s0; x < s.s1; x += 4) { g = Math.max(g, Math.abs(R.grade(x))); k = Math.max(k, Math.abs(R.curv(x))); } console.log(s.id.padEnd(6), 'from', s.s0, 'len', s.s1 - s.s0, 'max grade', (g * 100).toFixed(1) + '%', 'min radius', (1 / k).toFixed(0), 'heading', (R.heading(s.s0) * deg).toFixed(0), '->', (R.heading(s.s1) * deg).toFixed(0), 'end x,z', R.x[s.s1 / 2 | 0].toFixed(0), R.z[s.s1 / 2 | 0].toFixed(0)); if (g > 0.12 || 1 / k < 74) { bad++; console.log('  too steep or too tight'); } }
let near = 1e9, at = [0, 0]; for (let i = 0; i < R.n; i += 20) for (let j = i + 450; j < R.n; j += 20) { const d = Math.hypot(R.x[i] - R.x[j], R.z[i] - R.z[j]); if (d < near) { near = d; at = [i * 2, j * 2]; } } console.log('length', R.length, 'closest approach of parts over 900 m apart', near.toFixed(0), 'm at', at.join(' / ')); if (near < 300) bad++;
for (const b of R.built) { let k = 0; for (let x = b.s0; x < b.s1; x += 4) k = Math.max(k, Math.abs(R.curv(x))); console.log(b.kind.padEnd(8), R.stageAt(b.s0).id, b.s0, b.s1 - b.s0, 'm, radius', (1 / k).toFixed(0)); }
if (bad) { console.error('ROUTE FAILED'); process.exit(1); }
