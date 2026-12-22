import * as THREE from 'three';
import { Route } from './world/route';
import { Pipeline } from './render/pipeline';
import { QUALITY, settings } from './core/settings';
import { MOODS, Sky } from './world/sky';
import { corridor, farTerrain, terrainMaterial, waterMesh } from './world/terrain';
import { roadChunk, roadMaterial } from './world/road';
import { nrm } from './core/assets';
import { U } from './render/shared';
(async () => {
  const canvas = document.querySelector('canvas')!; const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
  const q = new URLSearchParams(location.search); const pipe = new Pipeline(r); pipe.configure({ ...QUALITY[(q.get('q') || 'high') as 'high'], msaa: 0 });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 6000); const route = new Route(); const sky = new Sky(r, scene, pipe);
  U.uNoise.value = await nrm('tex/noise.png'); await sky.set(q.get('m') || 'afterrain'); sky.shadow(2048, 190); U.uWet.value = sky.wetBase;
  const [tm, rm, w] = await Promise.all([terrainMaterial(), roadMaterial(), waterMesh()]); scene.add(w);
  const S = +(q.get('s') || 100); for (let s = Math.max(0, S - 200); s < Math.min(route.length, S + 1200); s += 96) { const e = Math.min(route.length, s + 96); for (const sd of [-1, 1]) { const m = new THREE.Mesh(corridor(route, s, e, sd)!, tm); m.receiveShadow = m.castShadow = true; scene.add(m); } const m = new THREE.Mesh(roadChunk(route, s, e), rm); m.receiveShadow = true; scene.add(m); }
  const t0 = performance.now(); scene.add(await farTerrain(route, tm, 1, async () => {})); console.log('far', performance.now() - t0);
  const o = { x: 0, y: 0, z: 0 }; route.pos(S, +(q.get('l') || 1.8), o); cam.position.set(o.x, o.y + +(q.get('h') || 1.9), o.z); route.pos(S + 30, 1, o); cam.lookAt(o.x, o.y + 1.4, o.z);
  const fr = () => { pipe.resize(innerWidth, innerHeight, 1); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); sky.update(cam); U.uTime.value += .016; r.info.reset(); pipe.render(scene, sky.bg, sky.bgCam, cam, sky.sunDir); };
  for (let i = 0; i < 4; i++) { const t = performance.now(); fr(); r.getContext().finish(); console.log('frame', performance.now() - t, r.info.render.triangles, r.info.render.calls); }
  (window as any).ready = true; void settings; void MOODS;
})();
