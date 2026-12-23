// Turns a full-detail car GLB into levels of detail. usage: node pack_car.mjs raw.glb outPrefix "err:keep,err:keep,…" [stage]
// Each part is simplified on its own, with normals weighted in, so highlights stay smooth.
import { NodeIO } from '@gltf-transform/core'; import { weld } from '@gltf-transform/functions'; import { MeshoptSimplifier as Z } from 'meshoptimizer';
const [, , src, out, levels] = process.argv; await Z.ready; const io = new NodeIO(); let k = 0;
// parts with fine silhouettes keep more, hidden ones less
const W = { paint: 1, glass: 1, tyre: 1.3, rim: 1.1, black: 2.2, gap: 2.2, seal: 2, blacktrim: 1.4, leather: 1.6, leather2: 1.6, headliner: 3, lampbowl: 2.5, disc: 1.5, caliper: 1.5, carpet: 3, chrome: 1.2, carbon: 1.2 };
/** Gives the low edge of the bodywork two sets of normals, one for the side and one for the floor, where they meet at a sharp corner. */
function crease(p, top = .42) {
  const P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL').getArray(), I = p.getIndices().getArray(), at = new Map(), F = [], key = i => `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`; const ids = new Array(P.length / 3);
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]); F.push([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); if (P[a + 1] < top) for (let k = 0; k < 3; k++) { const i = I[t + k], h = ids[i] ??= key(i); (at.get(h) || at.set(h, []).get(h)).push(t / 3); } }
  const unit = f => { const l = Math.hypot(...f); return l > 1e-12 ? f.map(x => x / l) : null; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const extra = [], J = new Uint32Array(I); let n = P.length / 3; const made = new Map();
  for (let t = 0; t < F.length; t++) { if (P[I[t * 3] * 3 + 1] >= top) continue; const f = unit(F[t]); if (!f) continue; for (let k = 0; k < 3; k++) { const i = I[t * 3 + k], N0 = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]; if (dot(f, N0) > .86) continue; const s = [0, 0, 0]; for (const q of at.get(ids[i])) { const g = unit(F[q]); if (g && dot(g, f) > .8) for (let c = 0; c < 3; c++) s[c] += F[q][c]; } const m = unit(s) || f, h = `${i}:${m.map(x => Math.round(x * 50))}`; let j = made.get(h); if (j === undefined) { made.set(h, j = n++); extra.push([i, m]); } J[t * 3 + k] = j; } }
  if (!extra.length) return; for (const s of p.listSemantics()) { const a = p.getAttribute(s), w = a.getElementSize(), A = a.getArray(), B = new Float32Array(n * w); B.set(A); extra.forEach(([i, m], e) => { for (let c = 0; c < w; c++) B[(A.length / w + e) * w + c] = s === 'NORMAL' ? m[c] : A[i * w + c]; }); p.setAttribute(s, a.clone().setArray(B)); } p.setIndices(p.getIndices().clone().setArray(J));
}
for (const lv of levels.split(',')) {
  const [err, drop = ''] = lv.split(':'); const E = +err, doc = await io.read(src); await doc.transform(weld()); let n = 0; const by = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; if (drop.split('+').some(d => d && node.getName().startsWith(d))) { node.dispose(); continue; }
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial()?.getName() || ''; if (drop.split('+').includes(mat)) { p.dispose(); continue; } if (mat === 'paint' && node.getName().startsWith('body')) crease(p);
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices(), idx = new Uint32Array(I.getArray()), pos = new Float32Array(P.getArray()), nor = new Float32Array(N.getArray()); const e = E * (W[mat] || 1);
      const [r] = Z.simplifyWithAttributes(idx, pos, 3, nor, 3, mat === 'paint' || mat === 'glass' ? [e * 9, e * 9, e * 9].map(v => Math.min(.05, v)) : [.004, .004, .004], null, 0, e, ['ErrorAbsolute', 'Prune']);
      const [remap, cnt] = Z.compactMesh(r); if (!r.length) { p.dispose(); continue; }
      for (const s of p.listSemantics()) { if (s.startsWith('TEX') && !/plate|script|gauges|nav/.test(mat)) { p.setAttribute(s, null); continue; } const a = p.getAttribute(s), w = a.getElementSize(), A = a.getArray(), B = new Float32Array(cnt * w); for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < w; c++) B[remap[i] * w + c] = A[i * w + c]; p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(B)); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(r)); n += r.length / 3; by[mat] = (by[mat] || 0) + r.length / 3;
    }
  }
  const { prune } = await import('@gltf-transform/functions'); await doc.transform(prune({ keepAttributes: true })); await io.write(`${out}_${k}.glb`, doc); console.log(`${out.split('/').pop()}_${k}`, n, 'tris', Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 9).map(e => e.join(':')).join(' ')); k++;
}
