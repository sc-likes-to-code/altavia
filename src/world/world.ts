import * as THREE from 'three';
import type { Quality } from '../core/settings';
import { nrm } from '../core/assets';
import { smooth } from '../core/math';
import { U } from '../render/shared';
import { farVillages, lakeLife, mountains } from './backdrop';
import { roadChunk, roadMaterial } from './road';
import { Route } from './route';
import { farmAt, Placed, Scatter } from './scatter';
import type { Sky } from './sky';
import { lampOn, Mats, roadside, structureMaterials, tunnel, viaduct } from './structures';
import { CH, corridor, DETAIL, farTerrain, terrainMaterial, waterMesh } from './terrain';
import { markers, PropSet, Spot } from './props';
import { farm, village, windowMaterial } from './village';

interface Chunk { i: number; g: THREE.Group; p: Placed }
export class World {
  route = new Route(); props: PropSet[] = []; scatter = new Scatter(); mats!: Mats; group = new THREE.Group(); chunks = new Map<number, Chunk>(); private q!: Quality; private rm!: THREE.Material; private water!: THREE.Mesh; private lives: { group: THREE.Group; update(t: number): void; s0: number; s1: number }[] = []; private peaks!: THREE.Mesh; /** Lights that come and go, such as those round the finishing line. */ extra: { x: number; y: number; z: number; s: number; k?: number }[] = []; private lampPos: { x: number; y: number; z: number; s: number; k?: number }[] = []; private dirty = true; far!: THREE.Group; private fixed: { g: THREE.Object3D; s0: number; s1: number }[] = [];
  constructor(private scene: THREE.Scene, private sky: Sky) { scene.add(this.group); }
  async load(q: Quality, tick: () => Promise<void>) {
    this.q = q; const R = this.route; U.uNoise.value = await nrm('tex/noise.png');
    const [tm, rm, w, mats] = await Promise.all([terrainMaterial(), roadMaterial(), waterMesh(), structureMaterials(), this.scatter.load()]); this.rm = rm; this.water = w; this.mats = mats; mats.terrain = tm as any; mats.window = windowMaterial() as any; await tick();
    this.scene.add(w); this.far = await farTerrain(R, tm, q.draw, tick); this.scene.add(this.far);
    const post = new PropSet(R, markers(R), mats, false); this.scene.add(post.group); this.props.push(post);
    for (const b of R.built) { const spots: Spot[] = []; R.focus(R.x[b.s0 / 2 | 0], R.z[b.s0 / 2 | 0], 1900); const g = b.kind === 'tunnel' ? tunnel(R, b.s0, b.s1, mats) : b.kind === 'village' ? village(R, b.s0, b.s1, mats, q.density < 0.9, spots) : viaduct(R, b.s0, b.s1, mats, b.kind === 'arch'); if (spots.length) { const ps = new PropSet(R, spots, mats); g.add(ps.group); this.props.push(ps); } this.scene.add(g); this.fixed.push({ g, s0: b.s0, s1: b.s1 }); await tick();
      const o = { x: 0, y: 0, z: 0 }; const L = (s: number, l: number, h: number) => { R.pos(s, l, o); this.lampPos.push({ x: o.x, y: R.roadY(s) + h, z: o.z, s }); }; if (b.kind === 'village') for (let s = b.s0 + 10; s < b.s1 - 6; s += 21) { L(s, -5.35, 3.6); L(s + 10, 5.35, 3.6); } if (b.kind === 'viaduct') for (let s = b.s0 + 14; s < b.s1; s += 28) { L(s, -5.68, 3.7); L(s, 5.68, 3.7); } if (b.kind === 'arch') for (let s = b.s0 + 14, i = 0; s < b.s1; s += 28, i++) L(s, i % 2 ? 5.68 : -5.68, 3.7); }
    const co = R.stages.find(s => s.id === 'costa')!; this.lives = [[0, 2300, 1], [co.s0 + 1500, 2500, 0]].map(([a, n, c]) => { R.focus(R.x[a / 2 | 0], R.z[a / 2 | 0], 5000); const l = lakeLife(R, mats, a, n, !!c); this.scene.add(l.group); return { ...l, s0: a - 900, s1: a + n + 1000 }; }); this.scene.add(farVillages(R)); this.peaks = mountains(0, 0); this.sky.bg.add(this.peaks); this.scatter.group && this.scene.add(this.scatter.group); this.configure(q); await tick();
  }
  configure(q: Quality) { this.q = q; DETAIL.value = q.grass < 0.3 ? 0.1 : q.grass < 0.7 ? 45 : q.grass > 1.2 ? 140 : 90; this.scatter.configure(q); for (const c of this.chunks.values()) this.drop(c); this.chunks.clear(); this.dirty = true; }
  private drop(c: Chunk) { this.group.remove(c.g); c.g.traverse((o: any) => o.geometry?.dispose()); }
  private make(i: number): Chunk {
    const R = this.route, s0 = i * CH, s1 = Math.min(R.length, s0 + CH), g = new THREE.Group();
    for (const sd of [-1, 1]) { const m = new THREE.Mesh(corridor(R, s0, s1, sd)!, this.mats.terrain); m.castShadow = m.receiveShadow = true; m.renderOrder = 1; /* after the trees and the road, so hidden ground costs nothing */ m.matrixAutoUpdate = false; g.add(m); }
    const rd = new THREE.Mesh(roadChunk(R, s0, s1), this.rm); rd.receiveShadow = true; rd.matrixAutoUpdate = false; g.add(rd); g.add(roadside(R, s0, s1, this.mats)); const fm = farmAt(R, i); if (fm) g.add(farm(R, fm.s, fm.l, this.mats, i)); this.group.add(g); R.focus(R.x[s0 / 2 | 0], R.z[s0 / 2 | 0], 1900); return { i, g, p: this.scatter.plant(R, i, this.q.density, this.q.grass) };
  }
  /** Keeps chunks alive around s. budget: how many may be built this call. */
  stream(s: number, budget = 1) {
    const c = Math.floor(s / CH), n = Math.ceil(this.route.length / CH), a = Math.max(0, c - 3), b = Math.min(n - 1, c + Math.round(10 * this.q.draw) + 1); for (const [i, k] of this.chunks) if (i < a - 1 || i > b + 1) { this.drop(k); this.chunks.delete(i); this.dirty = true; }
    for (let d = 0; d <= n && budget > 0; d++) for (const i of d ? [c + d, c - d] : [c]) if (i >= a && i <= b && !this.chunks.has(i) && budget > 0) { this.chunks.set(i, this.make(i)); budget--; this.dirty = true; } return budget;
  }
  /** Moves whatever has been knocked over, and tidies up once nobody is looking. */
  private tidyT = 0; knock(dt: number, at: { x: number; z: number }) { for (const p of this.props) if (p.live.length) p.update(dt); this.tidyT += dt; if (this.tidyT > 5) { this.tidyT = 0; for (const p of this.props) p.tidy(at.x, at.z, 420); } }
  tidy() { for (const p of this.props) p.tidy(); }
  update(cam: THREE.PerspectiveCamera, s: number, dt: number) {
    U.uTime.value += dt; for (const l of this.lives) if ((l.group.visible = s > l.s0 && s < l.s1)) l.update(U.uTime.value); { const m = this.route.n >> 1, c = cam.position; this.peaks.position.set(c.x + (this.route.x[m] - c.x) * 0.16, 0, c.z + (this.route.z[m] - c.z) * 0.16); U.uSnow.value = smooth(205, 318, this.route.roadY(s)); } this.water.position.set(Math.round(cam.position.x / 50) * 50, 0, Math.round(cam.position.z / 50) * 50); this.scatter.update(cam, this.placed(), this.dirty); this.dirty = false;
    const R = 900 * this.q.draw + 300; for (const f of this.fixed) f.g.visible = s > f.s0 - R && s < f.s1 + R * 0.7;
    lampOn.value = this.sky.lamps; const L = U.uLamps.value; if (this.sky.lamps > 0.02) { const nr = (this.extra.length ? this.extra.concat(this.lampPos) : this.lampPos).filter(p => Math.abs(p.s - s) < 60).map(p => ({ p, d: (p.x - cam.position.x) ** 2 + (p.z - cam.position.z) ** 2 })).sort((a, b) => a.d - b.d); for (let i = 0; i < 8; i++) { const k = nr[i]; if (k && k.d < 3600) L[i].set(k.p.x, k.p.y, k.p.z, this.sky.lamps * 7 * (k.p.k ?? 1) * smooth(3600, 2200, k.d)); else L[i].w = 0; } } else for (const l of L) l.w = 0;
  }
  private *placed() { for (const c of this.chunks.values()) yield c.p; }
}
