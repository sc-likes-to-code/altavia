// The person at the wheel: gloves stay on the rim through a full turn, sleeves stay joined to them, and no sign or cheer is left in Italian.
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { ARTS, outfitFor, Pilot, SEATS } from '../src/car/pilot';
import { CARS, DRIVER, stock, upgrade } from '../src/car/specs';
import { KINDS } from '../src/game/traffic';
import { carUniforms } from '../src/car/materials';
import pose from '../src/car/pilot.json';
(globalThis as any).document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
let bad = 0; const fail = (...a: unknown[]) => { bad++; console.log('FAIL', ...a); };
for (const c of [...CARS, ...KINDS.map(k => k.spec)]) {
  if (!SEATS[c.id]) { fail('no seat for', c.id); continue; } const p = new Pilot(c, carUniforms(), false) as any, seat = SEATS[c.id], hub = new THREE.Vector3(...seat.hub).sub(new THREE.Vector3(...seat.at)).divideScalar(seat.k), back = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pose.tilt); let gap = 0, off = 0;
  for (const deg of [-31, -20, -10, -4, 0, 4, 10, 20, 31]) for (const g of [-0.6, 0, 0.6]) {
    const v: any = { steer: deg * Math.PI / 180, u: 20, r: g, gear: 2, heave: 0 }; for (let i = 0; i < 90; i++) p.update(v, 1 / 60);
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, rest = (a: number[]) => new THREE.Vector3(a[0] * s, a[1], a[2]), W = p.bones[6 + i].matrixWorld, F = p.bones[4 + i].matrixWorld, at = new THREE.Vector3().setFromMatrixPosition(W);
      const cuff = rest(pose.wrist).sub(rest(pose.elbow)).applyMatrix4(F); gap = Math.max(gap, cuff.distanceTo(at));                                            // end of the sleeve against the glove
      const palm = new THREE.Vector3(pose.rim * s, 0, 0).applyQuaternion(back.clone().invert()).add(new THREE.Vector3(...pose.wheel)).sub(rest(pose.wrist)).applyMatrix4(W).sub(hub).applyQuaternion(back); off = Math.max(off, Math.abs(Math.hypot(palm.x, palm.y) - seat.rim / seat.k), Math.abs(palm.z)); } }
  console.log(c.id.padEnd(9), 'sleeve gap', (gap * 1000).toFixed(1), 'mm, glove off the rim', (off * 1000).toFixed(1), 'mm'); if (gap > 0.012) fail(c.id, 'sleeve and glove part'); if (off > 0.006) fail(c.id, 'hand leaves the wheel');
}
// Choices from the garage: they win over the colours of the car, only when switched on, in every car.
for (const c of CARS) { const b = stock(c), auto = outfitFor(c.id, b, true), eq = (t: string, a: unknown, e: unknown) => { if (a !== e) fail(c.id, t, a, 'expected', e); }; eq('usual helmet', auto.open, c.id === 'classica'); eq('colours follow the car', outfitFor(c.id, { ...b, suit: '#123456', visor: '#654321' }, true).suit, auto.suit); eq('visor follows the car', outfitFor(c.id, { ...b, visor: '#654321' }, true).visor, auto.visor);
  const own = outfitFor(c.id, { ...b, mine: true, helm: '#111111', helm2: '#222222', suit: '#333333', trim2: '#444444', glove: '#555555', visor: '#666666', hat: 'open', art: 'bands' }, true); eq('own choices', [own.helm, own.helm2, own.suit, own.trim, own.glove, own.visor, own.open, ARTS[own.art][0]].join(), '#111111,#222222,#333333,#444444,#555555,#666666,true,bands'); eq('full face', outfitFor(c.id, { ...b, hat: 'full' }, true).open, false); eq('unknown design', outfitFor(c.id, { ...b, art: 'nonsense' }, true).art, auto.art);
  const old = upgrade(c, { paint: '#ffffff', kit: 'race' }); for (const k in DRIVER) eq('a car saved before drivers existed: ' + k, (old as any)[k], (DRIVER as any)[k]);
  const p = new Pilot(c, carUniforms(), false); p.dress({ ...b, hat: 'open' }, true); p.dress({ ...b, hat: 'full' }, true); if (!(p.head.y > 0.7 && p.head.y < 1.2)) fail(c.id, 'head is out of place'); }
const src = ['src/ui/ui.ts', 'src/world/gate.ts', 'src/world/structures.ts', 'src/car/livery.ts', 'src/game/race.ts'].map(f => readFileSync(f, 'utf8')).join('\n');
for (const w of ['Vittoria', 'Secondo', 'Terzo', 'Primo tempo', 'Arrivo', 'Oro!', 'Argento!', 'Bronzo', 'Via!', 'TRAGUARDO', 'PARTENZA', 'PANORAMICO', 'CORSE', 'OLIO', 'GOMME', 'FRENI', "'Maestro'"]) if (src.includes(w)) fail('still in Italian:', w);
console.log(bad ? 'pilot FAILED' : 'pilot ok'); process.exit(bad ? 1 : 0);
