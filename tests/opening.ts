// The opening draws the road's height from a saved profile. It must match the road, and every place needs its pictures. WRITE=1 saves it again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Route } from '../src/world/route';
const R = new Route(), N = 160, f = 'src/ui/profile.json'; let top = 1; for (let i = 0; i <= 2000; i++) top = Math.max(top, R.roadY(R.length * i / 2000));
const now = { km: +(R.length / 1000).toFixed(1), h: Array.from({ length: N + 1 }, (_, i) => +(R.roadY(Math.min(R.length - 1, R.length * i / N)) / top * 100).toFixed(1)), at: R.stages.map(s => ({ id: s.id, name: s.name, tagline: s.tagline, a: +(s.s0 / R.length).toFixed(4) })) };
if (process.env.WRITE) writeFileSync(f, JSON.stringify(now) + '\n'); const was = JSON.parse(readFileSync(f, 'utf8')); let bad = 0; const no = (t: string) => { bad++; console.error('FAIL', t); };
if (was.km !== now.km || was.h.length !== N + 1 || was.h.some((h: number, i: number) => Math.abs(h - now.h[i]) > 0.6)) no('height profile is out of date'); if (JSON.stringify(was.at) !== JSON.stringify(now.at)) no('places are out of date');
for (const s of R.stages) for (const k of ['', '_m']) if (!existsSync(`public/shots/${s.id}${k}.webp`)) no(`no picture for ${s.id}${k}`);
if (bad) process.exit(1); console.log('opening ok', now.km, 'km');
