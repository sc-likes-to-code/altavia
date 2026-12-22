import * as THREE from 'three';
import { glb } from '../core/assets';
import { clamp, smooth, TAU } from '../core/math';
import { std } from '../render/shared';
import { CarU, carMaterials, carUniforms, dress, Mats } from './materials';
import type { Vehicle } from './physics';
import type { Build, CarSpec } from './specs';

const files = new Map<string, Promise<THREE.Group>>(); const file = (n: string) => { let p = files.get(n); if (!p) files.set(n, p = glb(`models/${n}.glb`).then((g: any) => g.scene)); return p; };
const CORNERS = ['FL', 'FR', 'RL', 'RR'];
let blobMat: THREE.Material, blobGeo: THREE.BufferGeometry, discTex: THREE.Texture;
function blob(c: CarSpec) { blobGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); blobMat ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; void main(){ vec2 d = max(abs(q) - vec2(.52, .70), 0.) / vec2(.48, .30); float a = 1. - smoothstep(0., 1., length(d)); gl_FragColor = vec4(0., 0., 0., a * a * .82); }' }); const m = new THREE.Mesh(blobGeo, blobMat); m.scale.set(c.wid * 1.5, 1, c.len * 1.32); m.position.y = 0.015; m.renderOrder = 1; return m; }
function blurTex() { if (discTex) return discTex; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const dx = (x - 127.5) / 127.5, dy = (y - 127.5) / 127.5, r = Math.hypot(dx, dy), i = (y * 256 + x) * 4; const v = 120 + 50 * Math.sin(r * 38) + 30 * Math.sin(r * 91 + 1); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = r > 0.99 ? 0 : r < 0.26 ? 235 : 235 * (0.72 - 0.42 * (r - 0.26) / 0.7); } g.putImageData(im, 0, 0); discTex = new THREE.CanvasTexture(c); return discTex; }

/** The visible car. Levels: 0 full detail, 1 rivals and traffic nearby, 2 in the distance. */
export class CarModel {
  root = new THREE.Group(); body = new THREE.Group(); u: CarU = carUniforms(); mats: Mats; private lv: { b: THREE.Group; w: THREE.Object3D[]; s: THREE.Object3D[]; k: THREE.Object3D[]; st?: THREE.Object3D; wing?: THREE.Object3D; cabin?: THREE.Object3D }[] = []; level = -1; private blurs: THREE.Mesh[] = []; private blurMat: THREE.MeshStandardMaterial; private build?: Build; private rims?: THREE.Group; private roots: THREE.Object3D[] = []; ang = [0, 0, 0, 0]; head = 0; brakeL = 0; readonly shadow;
  constructor(public c: CarSpec, rich: number, dash?: { gauges: THREE.Texture; nav: THREE.Texture }) { this.mats = carMaterials(c, this.u, rich, dash); this.root.add(this.body); this.shadow = blob(c); this.root.add(this.shadow); this.root.rotation.order = 'YXZ'; this.body.rotation.order = 'YXZ'; this.blurMat = std({ map: blurTex(), transparent: true, depthWrite: false, roughness: 0.4, metalness: 0.7, opacity: 0, side: THREE.DoubleSide }, { key: 'wheelblur' }) as any; const R = c.Rf * 0.77, geo = new THREE.CircleGeometry(R, 32).rotateY(Math.PI / 2); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, this.blurMat); m.renderOrder = 2; this.blurs.push(m); } }
  async load(levels: number[]) {
    const S = await Promise.all(levels.map(l => file(`${this.c.id}_${l}`))); levels.forEach((l, i) => { if (this.lv[l]) return; const g = S[i].clone(true), b = new THREE.Group(), L: any = { b, w: [], s: [], k: [] }; const hold = new THREE.Group(); hold.name = 'wheels'; const nodes = new Map<string, THREE.Object3D>();
      g.updateMatrixWorld(true); const nm = /^(body|cabin|steering|wing|(wheel|brake|spokes)(FL|FR|RL|RR))$/; g.traverse(o => { if (nm.test(o.name) && !nodes.has(o.name)) nodes.set(o.name, o); }); g.traverse((o: any) => { if (!o.isMesh) return; const id = o.material.name; o.material = this.mats[id] || this.mats.black; const see = id === 'glass' || id === 'lens'; o.castShadow = l < 2 ? ['paint', 'tyre', 'rim', 'blacktrim', 'gap', 'black', 'headliner'].includes(id) && !/cabin/.test(o.parent?.name) : ['paint', 'tyre'].includes(id); o.receiveShadow = !see; if (see) o.renderOrder = 3; });
      for (const [k, o] of nodes) { const wp = new THREE.Vector3(); o.getWorldPosition(wp); if (k.startsWith('wheel')) { L.w[CORNERS.indexOf(k.slice(-2))] = o; hold.add(o); o.position.copy(wp); } else if (k.startsWith('spokes')) { L.s[CORNERS.indexOf(k.slice(-2))] = o; hold.add(o); o.position.copy(wp); } else if (k.startsWith('brake')) { L.k[CORNERS.indexOf(k.slice(-2))] = o; hold.add(o); o.position.copy(wp); } else { b.add(o); if (k === 'steering') L.st = o; if (k === 'wing') L.wing = o; if (k === 'cabin') L.cabin = o; } }
      for (const o of [...L.w, ...L.s, ...L.k]) if (o) o.rotation.order = 'YXZ'; if (L.st) { const h = new THREE.Group(); h.position.copy(L.st.position); h.rotation.x = -0.36; L.st.position.set(0, 0, 0); h.add(L.st); b.add(h); } b.userData.wheels = hold; b.visible = hold.visible = false; this.body.add(b); this.root.add(hold); this.lv[l] = L; this.roots[l] = hold; });
    this.show(levels[0]); if (this.build) this.dress(this.build);
  }
  has(l: number) { return !!this.lv[l]; }
  show(l: number) { if (l === this.level || !this.lv[l]) return; this.lv.forEach((L, i) => { if (L) { L.b.visible = i === l; this.roots[i].visible = i === l; } }); this.level = l; const L = this.lv[l]; for (let i = 0; i < 4; i++) { this.roots[l].add(this.blurs[i]); if (L.w[i]) this.blurs[i].position.copy(L.w[i].position).x += (i & 1 ? 1 : -1) * this.c.Rf * 0.30; } }
  dress(b: Build) { this.build = b; dress(this.mats, this.u, b); for (const L of this.lv) if (L?.wing) L.wing.visible = b.wing; this.blurMat.color.set(b.rim).multiplyScalar(1.1); void this.spokes(b.spokes); this.body.position.y = -b.ride * 0.012; }
  private async spokes(id: string) {
    const back = id === this.c.spokes; if (!back) { const g = await file('wheels'); this.rims = g; } if (this.build?.spokes !== id) return;
    for (const L of this.lv) if (L) L.s.forEach((o, i) => { if (!o) return; let alt = o.getObjectByName('alt'); if (alt) o.remove(alt); for (const m of o.children) m.visible = back; if ((o as any).isMesh) (o as THREE.Mesh).layers.set(back ? 0 : 31); if (!back) { alt = this.rims!.getObjectByName('rim_' + id)!.clone(true); alt.name = 'alt'; const k = (i < 2 ? this.c.Rf : this.c.Rr) / 0.33; const w = L.w[i]; void w; alt.position.set((i & 1 ? 1 : -1) * (this.offs(i) - 0.1), 0, 0); alt.scale.set(1, k, k); if (i & 1) alt.rotation.y = Math.PI; alt.traverse((m: any) => { if (m.isMesh) { m.material = this.mats[m.material.name] || this.mats.rim; m.castShadow = true; } }); o.add(alt); } });
  }
  private offs(i: number) { const w = { serano: [0.245, 0.305], vento: [0.255, 0.335], classica: [0.205, 0.225] }[this.c.id] || [0.2, 0.2]; return w[i < 2 ? 0 : 1] / 2 * 0.8; }
  cockpit(on: boolean) { for (const L of this.lv) if (L?.cabin) L.cabin.visible = true; this.shadow.visible = true; void on; }
  /** Copies the simulated car into the scene. */
  sync(v: Vehicle, dt: number, lead = 0) {
    const r = this.root, fx = Math.sin(v.h), fz = -Math.cos(v.h); r.position.set(v.x + (fx * v.u - fz * v.v) * lead, v.y, v.z + (fz * v.u + fx * v.v) * lead); r.rotation.set(Math.atan(v.slopeP), -(v.h + v.r * lead), Math.atan(v.slopeR)); this.body.rotation.set(-v.pitch * -1, 0, v.roll * 1); this.body.position.y = (this.build ? -this.build.ride * 0.012 : 0) + clamp(v.heave, -0.05, 0.05);
    const L = this.lv[this.level]; if (!L) return; const fast = smooth(14, 34, Math.max(...v.w.map(Math.abs))), cap = 0.42;
    for (let i = 0; i < 4; i++) { const st = Math.abs(v.w[i] * dt) , w = Math.sign(v.w[i]) * Math.min(st, cap); this.ang[i] = (this.ang[i] - w) % TAU; const steer = i < 2 ? -v.steer * (1 + (i & 1 ? 1 : -1) * v.steer * 0.12) : 0, sag = clamp((v.fz[i] - v.mass * 2.45) * 0.0000022, -0.02, 0.02); for (const o of [L.w[i], L.s[i]]) if (o) o.rotation.set(this.ang[i], steer, (i & 1 ? 1 : -1) * -0.018); if (L.k[i]) L.k[i].rotation.y = steer; this.blurs[i].rotation.y = steer; void sag; }
    this.blurMat.opacity = fast * 0.85; const hide = fast > 0.97; for (const b of this.blurs) b.visible = fast > 0.02; void hide; if (L.st) L.st.rotation.z = -v.steer * 7.5;
    const D = v.dmg; this.u.uDmg.value.set(D.front, D.rear, D.left, D.right); this.brakeL += ((v.brake > 0.04 && v.gear >= 0 ? 1 : 0) - this.brakeL) * Math.min(1, dt * 25);
  }
  lights(head: number) { this.head = head; this.u.uHeadL.value = head; this.u.uTailL.value = 0.25 + head * 0.9 + this.brakeL * 6.5; }
  dispose() { this.root.removeFromParent(); for (const k in this.mats) this.mats[k].dispose(); }
}
