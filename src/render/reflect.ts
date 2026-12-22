import * as THREE from 'three';
/** Live reflections for car paint: one cube face per frame, never the whole scene at once. */
export class Reflector {
  rt?: THREE.WebGLCubeRenderTarget; on = { value: 0 }; tex = { value: null as THREE.CubeTexture | null }; private cams: THREE.PerspectiveCamera[] = []; private i = 0; private warm = 0; every = 1; private f = 0; private none = new THREE.CubeTexture();
  constructor(private r: THREE.WebGLRenderer) {
    const D: [number, number, number, number, number, number][] = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]];
    for (const d of D) { const c = new THREE.PerspectiveCamera(90, 1, 0.6, 420); c.up.set(d[3], d[4], d[5]); c.lookAt(d[0], d[1], d[2]); c.userData.q = c.quaternion.clone(); this.cams.push(c); }
  }
  size(n: number) { if (this.rt?.width === n) return; this.rt?.dispose(); this.rt = undefined; this.tex.value = null; this.on.value = 0; this.warm = 0; if (n) { this.rt = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.tex.value = this.rt.texture as any; } }
  update(scene: THREE.Scene, sky: { bg: THREE.Scene; bgCam: THREE.PerspectiveCamera }, p: THREE.Vector3, hide: THREE.Object3D[]) {
    if (!this.rt || this.f++ % this.every) return; const r = this.r, vis = hide.map(o => o.visible); for (const o of hide) o.visible = false; const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const n = this.warm < 6 ? 6 : 1, old = r.getRenderTarget(); r.autoClear = false; const own = this.tex.value; this.tex.value = this.none; // nothing may read the cube while it is being drawn
    for (let k = 0; k < n; k++) { const f = this.i, c = this.cams[f]; this.i = (f + 1) % 6; c.position.copy(p); c.updateMatrixWorld(); const b = sky.bgCam; b.fov = 90; b.aspect = 1; b.position.copy(p); b.quaternion.copy(c.quaternion); b.updateProjectionMatrix(); b.updateMatrixWorld(); this.rt.texture.generateMipmaps = f === 5; r.setRenderTarget(this.rt, f); r.clear(); r.render(sky.bg, b); r.clearDepth(); r.render(scene, c); this.warm++; }
    this.tex.value = own; r.setRenderTarget(old); r.shadowMap.autoUpdate = sh; hide.forEach((o, i) => { o.visible = vis[i]; }); if (this.warm >= 6) this.on.value = 1;
  }
}
