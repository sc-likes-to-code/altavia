// Turns a full-detail car GLB into levels of detail. usage: node pack_car.mjs raw.glb outPrefix "err:keep,err:keep,…" [stage]
// Each part is simplified on its own, with normals weighted in, so highlights stay smooth.
import { NodeIO } from '@gltf-transform/core'; import { weld } from '@gltf-transform/functions'; import { MeshoptSimplifier as Z } from 'meshoptimizer';
const [, , src, out, levels] = process.argv; await Z.ready; const io = new NodeIO(); let k = 0;
// parts with fine silhouettes keep more, hidden ones less
const W = { paint: 1, glass: 1, tyre: 1.3, rim: 1.1, black: 2.2, gap: 2.2, seal: 2, blacktrim: 1.4, leather: 1.6, leather2: 1.6, headliner: 3, lampbowl: 2.5, disc: 1.5, caliper: 1.5, carpet: 3, chrome: 1.2 };
for (const lv of levels.split(',')) {
  const [err, drop = ''] = lv.split(':'); const E = +err, doc = await io.read(src); await doc.transform(weld()); let n = 0; const by = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; if (drop.split('+').some(d => d && node.getName().startsWith(d))) { node.dispose(); continue; }
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial()?.getName() || '', P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices(); if (drop.split('+').includes(mat)) { p.dispose(); continue; }
      const idx = new Uint32Array(I.getArray()), pos = new Float32Array(P.getArray()), nor = new Float32Array(N.getArray()); const e = E * (W[mat] || 1);
      const [r] = Z.simplifyWithAttributes(idx, pos, 3, nor, 3, mat === 'paint' || mat === 'glass' ? [e * 9, e * 9, e * 9].map(v => Math.min(.05, v)) : [.004, .004, .004], null, 0, e, ['ErrorAbsolute', 'Prune']);
      const [remap, cnt] = Z.compactMesh(r); if (!r.length) { p.dispose(); continue; }
      for (const s of p.listSemantics()) { if (s.startsWith('TEX') && !/plate|script|gauges|nav/.test(mat)) { p.setAttribute(s, null); continue; } const a = p.getAttribute(s), w = a.getElementSize(), A = a.getArray(), B = new Float32Array(cnt * w); for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < w; c++) B[remap[i] * w + c] = A[i * w + c]; p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(B)); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(r)); n += r.length / 3; by[mat] = (by[mat] || 0) + r.length / 3;
    }
  }
  const { prune } = await import('@gltf-transform/functions'); await doc.transform(prune({ keepAttributes: true })); await io.write(`${out}_${k}.glb`, doc); console.log(`${out.split('/').pop()}_${k}`, n, 'tris', Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 9).map(e => e.join(':')).join(' ')); k++;
}
