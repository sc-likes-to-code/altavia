import * as THREE from 'three';
import { Pipeline } from './render/pipeline';
import { QUALITY } from './core/settings';
import { Sky } from './world/sky';
import { World } from './world/world';
import { U } from './render/shared';
import { CarModel } from './car/model'; import { CARS, stock } from './car/specs'; import { Vehicle } from './car/physics'; import { REFL } from './car/materials'; import { Reflector } from './render/reflect';
(async () => {
  const canvas = document.querySelector('canvas')!; const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
  const q = new URLSearchParams(location.search); const pipe = new Pipeline(r); const Q = { ...QUALITY[(q.get('q') || 'high') as 'high'], msaa: +(q.get('aa') || 0) }; pipe.configure(Q);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 6000); const sky = new Sky(r, scene, pipe); await sky.set('afterrain'); sky.shadow(2048, 190); U.uWet.value = sky.wetBase;
  const w = new World(scene, sky); let t = performance.now(); await w.load(Q, async () => {}); console.log('load', performance.now() - t); const R = w.route;
  const rf = new Reflector(r); rf.size(128); REFL.uCube = rf.tex as any; REFL.uCubeOn = rf.on; const cars: any = {}; const lvl = +(q.get('lod') || 0); for (const c of CARS) { const m = new CarModel(c, 2); await m.load([lvl]); const b = stock(c); if (q.get('b')) Object.assign(b, JSON.parse(q.get('b')!)); m.dress(b); m.root.visible = false; scene.add(m.root); cars[c.id] = m; }
  (window as any).view = async (qs: string) => { const q = new URLSearchParams(qs); const S = +(q.get('s') || 100); await sky.set(q.get('m') || 'afterrain'); U.uWet.value = +(q.get('wet') || sky.wetBase); w.stream(S, 99);
    const o = { x: 0, y: 0, z: 0 }; R.pos(S, +(q.get('l') || 1.8), o); cam.position.set(o.x, R.roadY(S) + +(q.get('h') || 1.9), o.z); const a = +(q.get('a') || 0) * Math.PI / 180 + R.heading(S + 15); cam.lookAt(o.x + Math.sin(a) * 30, cam.position.y + +(q.get('p') || -0.5), o.z - Math.cos(a) * 30);
    const cid = q.get('car'); let cv: any; for (const k in cars) cars[k].root.visible = k === cid; if (cid) { const m = cars[cid], v = cv = new Vehicle(m.c, R); v.place(S, 1.85, +(q.get('v') || 0)); v.steer = +(q.get('st') || 0); m.sync(v, .016); m.lights(+(q.get('hl') || .1)); m.u.uDirt.value = +(q.get('dirt') || .03); const f = +(q.get('dmg') || 0); m.u.uDmg.value.set(f, 0, f * .7, 0); const d = +(q.get('d') || 5.2), a = +(q.get('a') || 0) * Math.PI / 180 + v.h, tx = v.x + Math.sin(v.h) * +(q.get('f') || 0), tz = v.z - Math.cos(v.h) * +(q.get('f') || 0); cam.position.set(tx + Math.sin(a) * d, v.y + +(q.get('h') || 1.3), tz - Math.cos(a) * d); cam.lookAt(tx, v.y + +(q.get('p') || .55), tz); if (q.get('cock')) { const k = m.c.cam.cock, o = new THREE.Vector3(...k); m.root.updateMatrixWorld(); m.body.localToWorld(o); cam.position.copy(o); const t = new THREE.Vector3(k[0], k[1] - .12, k[2] - 1); m.body.localToWorld(t); cam.lookAt(t); } cam.fov = +(q.get('fov') || 40); cam.near = .06; } else { cam.fov = 62; cam.near = .25; }
    const fr = () => { pipe.resize(innerWidth, innerHeight, 1); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); sky.update(cam); w.update(cam, S, .016); if (cid) rf.update(scene, sky, new THREE.Vector3(cv.x, cv.y + .9, cv.z), Object.values(cars).map((m: any) => m.root)); r.info.reset(); pipe.render(scene, sky.bg, sky.bgCam, cam, sky.sunDir); };
    for (let i = 0; i < 2; i++) fr(); return `tris ${r.info.render.triangles} calls ${r.info.render.calls} scatter ${w.scatter.stats}`; };
  (window as any).ready = true;
})();
