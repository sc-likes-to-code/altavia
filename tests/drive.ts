import { Route } from '../src/world/route'; import { CARS, power } from '../src/car/specs'; import { Vehicle } from '../src/car/physics'; import { Driver, Line } from '../src/car/driver';
const R = new Route(), t0 = performance.now(), line = new Line(R); console.log('line', (performance.now() - t0).toFixed(0) + 'ms', 'route', R.length); let bad = 0; const check = (n: string, ok: boolean, v: any) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, v); };
// a dead straight, flat road for the figures
class Flat { n = 5000; length = 1e4; project(x: number, z: number) { return { s: -z, l: x }; } heading() { return 0; } grade() { return 0; } surface() { return 0; } limits() { return [-1e3, 1e3]; } inside() { return null; } onBridge() { return true; } pos(s: number, l: number, o: any) { o.x = l; o.z = -s; o.y = 0; } }
const F = new Flat() as any, z = { steer: 0, throttle: 0, brake: 0, hand: 0 };
for (const c of CARS) {
  const v = new Vehicle(c, F); v.aids.mode = 'track'; v.place(0, 0); let t = 0, t100 = 0, t200 = 0; while (t < 60) { v.update(1 / 60, { ...z, throttle: 1 }); t += 1 / 60; if (!t100 && v.kmh > 100) t100 = t; if (!t200 && v.kmh > 200) t200 = t; } const top = v.kmh; const s0 = -v.z;
  v.place(0, 0, 27.78); let tb = 0; while (v.u > 0.3 && tb < 10) { v.update(1 / 60, { ...z, brake: 1 }); tb += 1 / 60; } const stop = -v.z; console.log(`\n${c.name}: ${power(c).toFixed(0)} kW, 0-100 ${t100.toFixed(2)}s, 0-200 ${t200.toFixed(1)}s, top ${top.toFixed(0)} km/h, 100-0 ${stop.toFixed(1)} m`); void s0;
  check('0-100', t100 > 2.4 && t100 < 7.6, t100); check('stop', stop > 28 && stop < 48, stop); check('straight', Math.abs(v.x) < 0.3, v.x);
  // steady cornering, step steer, lift-off in a bend, parked
  for (const kmh of [60, 100, 160]) { v.place(0, 0, kmh / 3.6); let mx = 0, br = 0; for (let i = 0; i < 240; i++) { v.update(1 / 60, { ...z, steer: 1, throttle: 0.35 }); mx = Math.max(mx, Math.abs(v.ay)); br = Math.max(br, Math.abs(Math.atan2(v.v, v.u))); } check(`full lock ${kmh}`, mx / 9.81 > 0.75 && mx / 9.81 < 1.9 && br < 0.35, `${(mx / 9.81).toFixed(2)} g, slide ${(br * 57.3).toFixed(1)}°, ${v.kmh.toFixed(0)} km/h`); }
  v.aids.esc = v.aids.tcs = false; v.aids.assist = 0; v.place(0, 0, 22); let sl = 0; for (let i = 0; i < 180; i++) { v.update(1 / 60, { ...z, steer: 0.75, throttle: i < 40 ? 0.3 : 1 }); sl = Math.max(sl, Math.abs(Math.atan2(v.v, v.u))); } console.log(`     aids off, power in a bend: slide ${(sl * 57.3).toFixed(0)}°`);
  v.aids.esc = v.aids.tcs = true; v.aids.assist = 0.5; v.place(0, 0, 0); for (let i = 0; i < 120; i++) v.update(1 / 60, { ...z, brake: 0 }); check('parked', v.speed < 0.05 && !isNaN(v.x), v.speed);
  v.place(0, 0, 0); for (let i = 0; i < 180; i++) v.update(1 / 60, { ...z, brake: 1 }); check('reverses', v.u < -1.5, v.u);
}
// full route at two paces
for (const c of CARS) for (const k of [{ lat: 0.62, brk: 0.5, top: 28, race: false }, { lat: c.mu * c.ai, brk: 0.82, top: 90, race: true }]) {
  const v = new Vehicle(c, R, 120), d = new Driver(line, k); v.aids.mode = k.race ? 'sport' : 'tour'; v.wet = 0; v.place(20, 1.85, 5); let t = 0, hits = 0, off = 0, mx = 0, err = 0, n = 0; while (v.s < R.length - 60 && t < 900) { v.update(1 / 60, d.drive(v, 1 / 60)); hits += v.impacts.length; off = Math.max(off, Math.abs(v.l)); mx = Math.max(mx, v.kmh); if (!k.race) { err += Math.abs(v.l - 1.85); n++; } t += 1 / 60; if (isNaN(v.x)) break; }
  check(`${c.id} ${k.race ? 'race' : 'cruise'}`, v.s > R.length - 61 && hits < 3 && off < 4.4, `${t.toFixed(0)}s, avg ${(v.s / t * 3.6).toFixed(0)} km/h, max ${mx.toFixed(0)}, hits ${hits}, widest ${off.toFixed(2)} m${n ? `, lane error ${(err / n).toFixed(2)}` : ''}`);
}
// slam into the wall
{ const v = new Vehicle(CARS[0], R); v.place(300, 2, 30); v.h += 0.35; let vm = 0; for (let i = 0; i < 180; i++) { v.update(1 / 60, { ...z, throttle: 0.5 }); vm = Math.max(vm, ...v.impacts.map(q => q.v)); } check('wall', vm > 4 && Math.abs(v.l) < 5.2 && v.speed < 32, `impact ${vm.toFixed(1)} m/s, l ${v.l.toFixed(2)}, ${v.kmh.toFixed(0)} km/h, dmg ${JSON.stringify(v.dmg)}`); }
{ const v = new Vehicle(CARS[0], R); v.place(300, 2, 20); const t = performance.now(); for (let i = 0; i < 6000; i++) v.update(1 / 60, { ...z, throttle: 0.3 }); console.log('cost per frame', ((performance.now() - t) / 6000 * 1000).toFixed(0) + ' µs'); }
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
