// Every wheel of every car in the game must have the size its physics says, at every level of detail.
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { metres } from '../src/car/model';
import { CARS } from '../src/car/specs';
import { KINDS } from '../src/game/traffic';
(globalThis as any).self = globalThis; (globalThis as any).ProgressEvent ??= class {}; (globalThis as any).createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
await MeshoptDecoder.ready; const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); let bad = 0, n = 0;
for (const c of [...CARS, ...KINDS.map(k => k.spec)]) for (const l of [0, 1, 2]) {
  const f = `public/models/${c.id}_${l}.glb`; if (!existsSync(f)) continue; const b = readFileSync(f), s = metres((await L.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '')).scene as any); s.updateMatrixWorld(true);
  for (const k of ['FL', 'FR', 'RL', 'RR']) { const w = s.getObjectByName('wheel' + k); if (!w) { console.error(c.id, l, k, 'missing'); bad++; continue; } const q = new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()), want = 2 * (k[0] === 'F' ? c.Rf : c.Rr); n++; if (Math.abs(q.y - want) > 0.03 || Math.abs(q.z - want) > 0.03) { console.error(c.id, l, k, 'is', q.y.toFixed(2), 'm, should be', want.toFixed(2)); bad++; } }
  const box = new THREE.Box3().setFromObject(s).getSize(new THREE.Vector3()); if (Math.abs(box.z - c.len) > 0.4) { console.error(c.id, l, 'length', box.z.toFixed(2), 'should be', c.len); bad++; }
}
if (bad || n < 60) { console.error('WHEELS FAILED', bad, n); process.exit(1); } console.log(n, 'wheels ok');
