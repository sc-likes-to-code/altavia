import * as THREE from 'three';

type V3 = [number, number, number];
/** Collects static geometry per material, in world space, with uvs in metres and a vertex tint. */
export class Build {
  private b = new Map<string, { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }>(); M = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; tint: V3 = [1, 1, 1]; /** Reverses winding of quads while set. */ flip = false;
  push(m?: THREE.Matrix4) { this.st.push(this.M.clone()); if (m) this.M.multiply(m); return this; }
  pop() { this.M.copy(this.st.pop()!); return this; }
  at(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) { return this.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)); }
  private get(m: string) { let q = this.b.get(m); if (!q) this.b.set(m, q = { p: [], n: [], u: [], c: [], i: [] }); return q; }
  private v = new THREE.Vector3();
  private vert(q: any, p: V3, n: V3, u: number, w: number) { const v = this.v; v.set(...p).applyMatrix4(this.M); q.p.push(v.x, v.y, v.z); v.set(...n).transformDirection(this.M); q.n.push(v.x, v.y, v.z); q.u.push(u, w); q.c.push(...this.tint); }
  /** Counter-clockwise quad seen from the front. */
  quad(m: string, a: V3, b: V3, c: V3, d: V3, uv?: [number, number, number, number]) {
    if (this.flip) { const t = a; a = b; b = t; const s = c; c = d; d = s; if (uv) uv = [uv[2], uv[1], uv[0], uv[3]]; }
    const q = this.get(m), k = q.p.length / 3; const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; const n: V3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const L = Math.hypot(...n) || 1; n[0] /= L; n[1] /= L; n[2] /= L;
    const w = Math.hypot(...e), h = Math.hypot(...f); const [u0, v0, u1, v1] = uv ?? [0, 0, w, h]; this.vert(q, a, n, u0, v0); this.vert(q, b, n, u1, v0); this.vert(q, c, n, u1, v1); this.vert(q, d, n, u0, v1); q.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Quad with uvs projected from local x/y, so masonry courses stay level round arches. */
  flat(m: string, a: V3, b: V3, c: V3, d: V3, uv?: number[][]) { this.quad(m, a, b, c, d); if (this.flip) { let t = a; a = b; b = t; t = c; c = d; d = t; if (uv) uv = [uv[1], uv[0], uv[3], uv[2]]; } const q = this.get(m), k = q.u.length - 8; [a, b, c, d].forEach((p, i) => { q.u[k + i * 2] = uv ? uv[i][0] : p[0]; q.u[k + i * 2 + 1] = uv ? uv[i][1] : p[1]; }); }
  tri(m: string, a: V3, b: V3, c: V3) { const q = this.get(m), k = q.p.length / 3; const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n: V3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const L = Math.hypot(...n) || 1; n[0] /= L; n[1] /= L; n[2] /= L; const ax = Math.abs(n[0]) > 0.7; for (const p of [a, b, c]) this.vert(q, p, n, ax ? p[2] : p[0], p[1]); q.i.push(k, k + 1, k + 2); }
  /** Box centred on x/z with its base at y. skip: letters of faces to leave out (t b f k l r). */
  box(m: string, x: number, y: number, z: number, w: number, h: number, d: number, skip = 'b') {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h;
    if (!skip.includes('f')) this.quad(m, [a, y, e], [b, y, e], [b, t, e], [a, t, e]); if (!skip.includes('k')) this.quad(m, [b, y, c], [a, y, c], [a, t, c], [b, t, c]);
    if (!skip.includes('r')) this.quad(m, [b, y, e], [b, y, c], [b, t, c], [b, t, e]); if (!skip.includes('l')) this.quad(m, [a, y, c], [a, y, e], [a, t, e], [a, t, c]);
    if (!skip.includes('t')) this.quad(m, [a, t, e], [b, t, e], [b, t, c], [a, t, c]); if (!skip.includes('b')) this.quad(m, [a, y, c], [b, y, c], [b, y, e], [a, y, e]);
  }
  /** Turned (lathe) shape: [radius, height] pairs from bottom to top. */
  lathe(m: string, x: number, y: number, z: number, prof: [number, number][], sides = 12) {
    const q = this.get(m), k = q.p.length / 3; let L = 0;
    prof.forEach((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)]; const nr = b[1] - a[1], ny = -(b[0] - a[0]), l = Math.hypot(nr, ny) || 1; if (i) L += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]); for (let s = 0; s <= sides; s++) { const t = s / sides * Math.PI * 2; this.vert(q, [x + Math.sin(t) * p[0], y + p[1], z + Math.cos(t) * p[0]], [Math.sin(t) * nr / l, ny / l, Math.cos(t) * nr / l], t * Math.max(p[0], 0.1), L); } });
    for (let i = 0; i < prof.length - 1; i++) for (let s = 0; s < sides; s++) { const a = k + i * (sides + 1) + s, b = a + 1, c = a + sides + 1, d = c + 1; q.i.push(a, b, d, a, d, c); }
  }
  geometries() { const out: [string, THREE.BufferGeometry][] = []; for (const [m, q] of this.b) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); g.setIndex(q.i); g.computeBoundingSphere(); out.push([m, g]); } return out; }
  meshes(mats: Record<string, THREE.Material>, cast = true) { const G = new THREE.Group(); for (const [m, g] of this.geometries()) { if (!mats[m]) { console.error('no material', m); continue; } const x = new THREE.Mesh(g, mats[m]); x.castShadow = cast; x.receiveShadow = true; x.matrixAutoUpdate = false; G.add(x); } return G; }
}
