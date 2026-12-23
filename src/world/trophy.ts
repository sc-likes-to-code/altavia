import * as THREE from 'three';
import { std } from '../render/shared';
import type { Route } from './route';

const METAL = [0xf2b63a, 0xd5dade, 0xc98046];
/** The championship cup on its plinth, standing beside the car that won it. */
export class Trophy {
  group = new THREE.Group(); private bin: { dispose(): void }[] = [];
  constructor(R: Route, s: number, l: number, place: number) {
    const keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, o = { x: 0, y: 0, z: 0 }; R.pos(s, l, o); const G = this.group; G.position.set(o.x, R.surface(s, l), o.z); G.rotation.y = -R.heading(s) + Math.PI;
    const metal = keep(std({ color: METAL[place - 1], metalness: 1, roughness: 0.16, side: THREE.DoubleSide }, { key: 'cup' })), dark = keep(std({ color: 0x14100d, roughness: 0.3 }, { key: 'cupbase' })), stone = keep(std({ color: 0xe9e6dd, roughness: 0.55 }, { key: 'cupstone' }));
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, k = 1) => { const q = new THREE.Mesh(keep(g), m); q.position.y = y; q.scale.setScalar(k); q.castShadow = q.receiveShadow = true; G.add(q); return q; };
    add(new THREE.BoxGeometry(0.52, 0.62, 0.52), stone, 0.31); add(new THREE.BoxGeometry(0.58, 0.05, 0.58), stone, 0.645); add(new THREE.CylinderGeometry(0.15, 0.17, 0.11, 40), dark, 0.725);
    // the cup itself, turned from one outline, inside and out
    const P = [[0.125, 0], [0.13, 0.012], [0.1, 0.03], [0.045, 0.06], [0.026, 0.1], [0.024, 0.14], [0.044, 0.158], [0.044, 0.172], [0.026, 0.19], [0.04, 0.215], [0.085, 0.25], [0.118, 0.3], [0.132, 0.36], [0.134, 0.42], [0.142, 0.47], [0.16, 0.5], [0.163, 0.508], [0.157, 0.51], [0.136, 0.47], [0.126, 0.4], [0.11, 0.31], [0.07, 0.25], [0, 0.235]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(new THREE.SplineCurve(P).getPoints(90), 64), metal, 0.78, 1.25);
    for (const d of [1, -1]) { const c = new THREE.CatmullRomCurve3([[0.13, 0.45], [0.2, 0.485], [0.255, 0.44], [0.235, 0.35], [0.165, 0.29], [0.1, 0.285]].map(([x, y]) => new THREE.Vector3(x * d, y, 0))); add(new THREE.TubeGeometry(c, 36, 0.0115, 10), metal, 0.78, 1.25); }
    const t = keep(this.plate(place)), m = keep(std({ map: t, roughness: 0.35, metalness: 0.2 }, { key: 'cupplate' })); for (const f of [1, -1]) { const q = add(new THREE.PlaneGeometry(0.4, 0.4), m, 0.34); q.position.z = 0.262 * f; if (f < 0) q.rotation.y = Math.PI; q.castShadow = false; }
  }
  private plate(n: number) { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#17479e'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f5f3ec'; g.lineWidth = 6; g.strokeRect(12, 12, 232, 232); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 128px "Barlow Condensed", sans-serif'; g.fillText(String(n), 128, 98); g.font = '700 42px "Barlow Condensed", sans-serif'; g.fillText('CAMPIONATO', 128, 194); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  dispose() { this.group.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
