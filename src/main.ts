import * as THREE from 'three';
import { Pipeline } from './render/pipeline';
import { QUALITY } from './core/settings';
import { Sky } from './world/sky';
import { World } from './world/world';
import { U } from './render/shared';
(async () => {
  const canvas = document.querySelector('canvas')!; const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
  const q = new URLSearchParams(location.search); const pipe = new Pipeline(r); const Q = { ...QUALITY[(q.get('q') || 'high') as 'high'], msaa: +(q.get('aa') || 0) }; pipe.configure(Q);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 6000); const sky = new Sky(r, scene, pipe); await sky.set('afterrain'); sky.shadow(2048, 190); U.uWet.value = sky.wetBase;
  const w = new World(scene, sky); let t = performance.now(); await w.load(Q, async () => {}); console.log('load', performance.now() - t); const R = w.route;
  (window as any).view = async (qs: string) => { const q = new URLSearchParams(qs); const S = +(q.get('s') || 100); await sky.set(q.get('m') || 'afterrain'); U.uWet.value = +(q.get('wet') || sky.wetBase); w.stream(S, 99);
    const o = { x: 0, y: 0, z: 0 }; R.pos(S, +(q.get('l') || 1.8), o); cam.position.set(o.x, R.roadY(S) + +(q.get('h') || 1.9), o.z); const a = +(q.get('a') || 0) * Math.PI / 180 + R.heading(S + 15); cam.lookAt(o.x + Math.sin(a) * 30, cam.position.y + +(q.get('p') || -0.5), o.z - Math.cos(a) * 30);
    const fr = () => { pipe.resize(innerWidth, innerHeight, 1); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); sky.update(cam); w.update(cam, S, .016); r.info.reset(); pipe.render(scene, sky.bg, sky.bgCam, cam, sky.sunDir); };
    for (let i = 0; i < 3; i++) fr(); return `tris ${r.info.render.triangles} calls ${r.info.render.calls} scatter ${w.scatter.stats}`; };
  (window as any).ready = true;
})();
