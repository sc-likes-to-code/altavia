import * as THREE from 'three';
import { clamp, noise, rng, smooth, TAU } from '../core/math';
import { glb, nrm, tex } from '../core/assets';
import { std } from '../render/shared';
import type { Quality } from '../core/settings';
import { HALF, Route } from './route';
import { CH } from './terrain';

/** One placed thing: type index, matrix, tint, bounding radius. Matrices live in one flat array per chunk. */
export interface Placed { n: number; type: Uint8Array; m: Float32Array; c: Float32Array }
interface Kind { name: string; near: number; far: number; shadow: boolean; cap: number; grass?: boolean; lod0: THREE.InstancedMesh[]; lod1: THREE.InstancedMesh[]; sh: THREE.InstancedMesh[] }

const LEAF_V = /* glsl */`attribute vec3 _sway; varying vec2 vLeaf; uniform float uFar;`;
const LEAF_M = /* glsl */`{ vec3 ip = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z); float t = uTime * 1.1 + ip.x * .13 + ip.z * .17; float g = .6 + .4 * sin(t * .37 + ip.x * .02); float a = _sway.x * g;
  transformed.x += a * .16 * (sin(t + _sway.y * 6.28) + .5 * sin(t * 2.7 + _sway.y * 20.)) * (.3 + position.y * .05); transformed.z += a * .12 * sin(t * 1.3 + _sway.y * 9.); transformed.y += a * .05 * sin(t * 2.1 + _sway.y * 14.); vLeaf = vec2(_sway.z, _sway.y); }`;

/** Where (if anywhere) a farm stands in this chunk. */
export function farmAt(route: Route, ci: number) { const s = ci * CH + 48; if (s > route.length - 100 || route.e('vine', s) < 0.85 || ci % 5 !== 1) return null; const l = ci % 2 ? 31 : -29; return { s, l }; }
/** One four-metre length of trained vines: leaf cards on both sides of a wire. */
function vineGeo() {
  const P: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], I: number[] = [], r = rng(99); const card = (x: number, y: number, z: number, w: number, h: number, yaw: number, lean: number, c: number) => { const k = P.length / 3, cx = Math.cos(yaw), sx = Math.sin(yaw), u0 = [0.012, 0.525, 0.27][c], u1 = [0.215, 0.725, 0.46][c], v0 = [0.03, 0.16, 0.05][c], v1 = [0.44, 0.44, 0.46][c]; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + sx * lean * (b - 0.5) + cx * a * w / 2, y + b * h, z - sx * a * w / 2 + cx * lean * (b - 0.5)); const nx = sx * 0.7, nz = cx * 0.7; N.push(nx, 0.72, nz); U.push(a < 0 ? u0 : u1, b ? v0 : v1); S.push(0.25 + b * 0.5, r(), 0.35 + b * 0.6); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < 4; i++) { const z = -1.5 + i + (r() - 0.5) * 0.3; card(0.12, 0.5 + r() * 0.12, z, 1.5, 1.35, Math.PI / 2 + (r() - 0.5) * 0.5, 0.25, i % 3); card(-0.12, 0.45 + r() * 0.15, z + 0.4, 1.5, 1.35, -Math.PI / 2 + (r() - 0.5) * 0.5, 0.25, (i + 1) % 3); if (i % 2) card(0, 0.75, z, 0.9, 1.05, 0, 0.1, 2); }
  const mk = (p: number[], n: number[], u: number[], s: number[], ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('_sway', new THREE.Float32BufferAttribute(s, 3)); g.setIndex(ix); return g; };
  const pp: number[] = [], pn: number[] = [], pu: number[] = [], ps: number[] = [], pi: number[] = []; for (const [z, w, h] of [[-1.95, 0.045, 1.95], [0.4, 0.03, 0.75], [1.5, 0.03, 0.75], [-0.8, 0.03, 0.75]]) for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), k = pp.length / 3; for (const [q, y] of [[-1, -0.4], [1, -0.4], [1, h], [-1, h]]) { pp.push(s * w + c * q * w, y, z + c * w - s * q * w); pn.push(s, 0, c); pu.push((q + 1) * 0.05, y * 0.5); ps.push(0, 0, 1); } pi.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return [{ g: mk(P, N, U, S, I), mat: 'leaf' }, { g: mk(pp, pn, pu, ps, pi), mat: 'bark' }];
}
export class Scatter {
  group = new THREE.Group(); kinds: Kind[] = []; index: Record<string, number> = {}; private mats: Record<string, THREE.Material> = {}; private q!: Quality;
  private last = new THREE.Vector3(1e9, 0, 0); private lastYaw = 9; stats = 0;

  async load() {
    const [fol, rocks, leaf, plant, bark, barkN, pine, pineN, plane, planeN] = await Promise.all([glb('models/foliage.glb'), glb('models/rocks.glb'), tex('tex/foliage.webp', { repeat: false, size: 2048, aniso: 8 }), tex('tex/plants.webp', { repeat: false, size: 2048 }), tex('tex/bark.webp'), nrm('tex/bark_n.webp'), tex('tex/barkpine.webp'), nrm('tex/barkpine_n.webp'), tex('tex/barkplane.webp'), nrm('tex/barkplane_n.webp')]);
    const leafMat = (map: THREE.Texture, trans: number, up: number, ground = false) => std({ map, roughness: 0.72, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.38 }, {
      vPars: LEAF_V, vMain: LEAF_M, fPars: 'varying vec2 vLeaf;',
      color: /* glsl */`{ vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP))), vd = normalize(cameraPosition - vWP); diffuseColor.a *= smoothstep(.06, .34, abs(dot(fn, vd))); vec2 du = dFdx(vMapUv) * 2048., dv = dFdy(vMapUv) * 1024.; diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(du, du), dot(dv, dv)))) * .27; float ll = dot(texture2D(map, vMapUv, -1.).rgb, vec3(.3, .6, .1)); ${ground ? '{ vec2 q = fract(vMapUv * vec2(4., 2.)); float e = abs(q.x - .5) * 2. + (texture2D(uNoise, vWP.xz * .9 + vWP.y).g - .5) * .5; diffuseColor.a *= smoothstep(1., .72, e) * smoothstep(1.02, .7, e * e * .75 + q.y * .55); } diffuseColor.rgb *= clamp(pow(ll / .095, .45), .75, 1.5) * (1. + .9 * smoothstep(.06, .015, ll));' : 'diffuseColor.rgb *= clamp(pow(ll / .095, .9), .3, 1.9);'} float ao = vLeaf.x; diffuseColor.rgb *= mix(.24, 1.1, ao * ao * .5 + ao * .5); diffuseColor.rgb *= .86 + .28 * vLeaf.y; diffuseColor.rgb *= 1. - .22 * uWet; float up = inverseTransformDirection(normalize(vNormal), viewMatrix).y, pn = texture2D(uNoise, vWP.xz * .37 + vWP.y * .21).g; float sn = smoothstep(300., 352., vWP.y) * uSnow * smoothstep(.5, .9, ao) * smoothstep(.15, .8, up + (pn - .5) * 1.3) * smoothstep(.03, .13, ll); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .76, .85), sn * .6); }`,
      rough: 'roughnessFactor = mix(.78, .5, uWet);', normal: `normal = normalize(vNormal + vec3(0., ${up.toFixed(2)}, 0.));`,
      ibl: 'irradiance *= mix(.35, 1.05, vLeaf.x); radiance *= .55 * vLeaf.x;',
      out: /* glsl */`outgoingLight -= reflectedLight.directSpecular * .86; { vec3 V = normalize(vWP - cameraPosition); float b = pow(max(dot(V, uSunDir), 0.), 3.) * 1.15 + .26 * max(dot(V, uSunDir), 0.) + .06; outgoingLight += diffuseColor.rgb * vec3(1.02, 1.1, .5) * uSunCol * b * ${trans.toFixed(2)} * vLeaf.x * vLeaf.x; }`,
    });
    const m = this.mats; m.leaf = leafMat(leaf, 1.0, 0); m.plant = leafMat(plant, 0.75, 0.4, true);
    const trunk = (map: THREE.Texture, n: THREE.Texture, gain: number) => std({ map, normalMap: n, color: new THREE.Color(gain, gain, gain), roughness: 1 }, { key: 'trunk', vPars: 'attribute vec3 _sway;', color: /* glsl */`{ vec3 fn = inverseTransformDirection(normalize(vNormal), viewMatrix); vec4 a = texture2D(uNoise, vWP.xz * .9 + vWP.y * .37), b = texture2D(uNoise, vWP.zy * .11 + vWP.x * .13); float moss = smoothstep(.5, .85, a.g * .7 + b.r * .4 + fn.y * .35 - fn.z * .12); diffuseColor.rgb *= .72 + .56 * b.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .1, .035) * (.5 + a.b), moss * .6); diffuseColor.rgb *= 1. - .4 * uWet; }`, out: 'outgoingLight -= reflectedLight.directSpecular * .8;' });
    m.bark = trunk(bark, barkN, 2.3); m.barkpine = trunk(pine, pineN, 1.7); m.barkplane = trunk(plane, planeN, 0.92);
    const names = ['mountain', 'cliffB', 'blocks', 'faceA', 'faceB', 'boulder', 'mossy']; const T = await Promise.all(names.flatMap(n => [tex(`tex/r_${n}.webp`), nrm(`tex/r_${n}_n.webp`)]));
    names.forEach((n, i) => { m[n] = std({ map: T[i * 2], normalMap: T[i * 2 + 1], roughness: 1, color: 0xffffff }, { key: 'rock', vPars: 'varying vec3 vN2;', vMain: `{ mat3 im = mat3(instanceMatrix); vN2 = im * objectNormal; }`, fPars: 'varying vec3 vN2;',
      color: /* glsl */`{ vec3 n = normalize(vN2); float k = texture2D(uNoise, vWP.xz * .07 + vWP.y * .03).g, k2 = texture2D(uNoise, vWP.zy * .31 + vWP.x * .1).b; float moss = smoothstep(.52, .8, n.y * .62 + k * .62 + (k2 - .5) * .25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .085, .022) * (.6 + k2 * .9), moss * .78); diffuseColor.rgb *= .82 + .5 * k; diffuseColor.rgb *= 1. - .34 * uWet; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .78, .87), smoothstep(306., 352., vWP.y) * uSnow * smoothstep(.45, .72, n.y + (k - .5) * .5)); }`,
      rough: 'roughnessFactor = mix(roughnessFactor, roughnessFactor * .6, uWet);' }); });
    const geo: Record<string, { g: THREE.BufferGeometry; mat: string }[]> = {};
    for (const src of [fol, rocks]) for (const nd of src.scene.children) {
      nd.updateMatrixWorld(true); const L: { g: THREE.BufferGeometry; mat: string }[] = []; nd.traverse((o: any) => { if (o.isMesh) { const g = o.geometry as THREE.BufferGeometry; L.push({ g: bake(g, o.matrixWorld), mat: o.material.name }); } }); geo[nd.name] = L;
    }
    geo.vine = vineGeo();
    const add = (name: string, o: Partial<Kind>, g0: string, g1?: string) => {
      const k: Kind = { name, near: 50, far: 900, shadow: true, cap: 400, lod0: [], lod1: [], sh: [], ...o }; this.index[name] = this.kinds.length; this.kinds.push(k);
      const mk = (L: { g: THREE.BufferGeometry; mat: string }[], cap: number, mat?: THREE.Material) => L.map(p => { const im = new THREE.InstancedMesh(p.g, mat ?? m[p.mat], cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; this.group.add(im); return im; });
      k.lod0 = mk(geo[g0], Math.min(k.cap, k.grass ? k.cap : 260)); if (g1) k.lod1 = mk(geo[g1], k.cap);
      for (const im of k.lod0) im.receiveShadow = true; for (const im of k.lod1) { im.receiveShadow = false; im.castShadow = k.shadow; }
      if (k.shadow && g1) { const leafy = geo[g1].some(p => p.mat === 'leaf'); if (leafy) k.sh = geo[g1].map((p, i) => { const src = k.lod0[Math.min(i, k.lod0.length - 1)]; const mt = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, map: p.mat === 'leaf' ? leaf : null, alphaTest: p.mat === 'leaf' ? 0.4 : 0, side: THREE.DoubleSide }); const im = new THREE.InstancedMesh(p.g, mt, 1); im.instanceMatrix = src.instanceMatrix; im.castShadow = true; im.frustumCulled = false; im.count = 0; this.group.add(im); return im; }); else for (const im of k.lod0) im.castShadow = true; }
    };
    for (const t of ['broadA', 'broadB', 'broadC', 'firA', 'firB', 'cypress', 'umbrella', 'olive']) add(t, { near: 48, far: 950, cap: 1400 }, t + '_0', t + '_1');
    for (const t of ['bushA', 'bushB', 'bushC']) add(t, { near: 150, far: 150, shadow: false, cap: 1500 }, t);
    for (const t of ['mountain', 'cliffB', 'blocks', 'faceA', 'faceB']) add(t, { near: 85, far: 700, cap: 160 }, t + '_0', t + '_1');
    for (const t of ['mountain', 'cliffB', 'blocks', 'faceA', 'faceB']) { const L: number[] = []; for (const { g } of geo[t + '_1']) { const a = g.getAttribute('position'), k = Math.max(1, Math.floor(a.count / 220)); for (let i = 0; i < a.count; i += k) L.push(a.getX(i), a.getY(i), a.getZ(i)); } this.hull[t] = new Float32Array(L); }
    for (const t of ['mossy0', 'mossy1', 'mossy2', 'boulder']) add(t, { near: 40, far: 260, cap: 420 }, t + '_0', t + '_1');
    for (let i = 0; i < 8; i++) add('plant' + i, { near: 62, far: 62, shadow: false, cap: 2600, grass: true }, 'plant' + i);
    add('vine', { near: 260, far: 260, shadow: false, cap: 3600, grass: true }, 'vine');
    this.group.matrixAutoUpdate = false;
  }
  configure(q: Quality) {
    this.q = q; const a2c = q.msaa >= 2; for (const n of ['leaf', 'plant']) { const m = this.mats[n] as THREE.MeshStandardMaterial; m.alphaToCoverage = a2c; m.alphaTest = a2c ? 0.36 : 0.46; m.needsUpdate = true; } this.last.x = 1e9;
  }

  private hull: Record<string, Float32Array> = {};
  /** How far a cliff rock leans into the space above the road, in metres. */
  lean(route: Route, name: string, m: ArrayLike<number>, s: number) { const H = this.hull[name]; let d = 0; for (let i = 0; i < H.length; i += 3) { const a = H[i], b = H[i + 1], c = H[i + 2], x = m[0] * a + m[4] * b + m[8] * c + m[12], y = m[1] * a + m[5] * b + m[9] * c + m[13], z = m[2] * a + m[6] * b + m[10] * c + m[14]; const q = route.project(x, z, s), h = y - route.roadY(q.s); if (h > 0 && h < 6 && q.l > -8) d = Math.max(d, route.limits(q.s)[1] + 0.75 - q.l); } return d; }
  /** Deterministic planting for one chunk. */
  plant(route: Route, ci: number, density: number, grass: number): Placed {
    const r = rng(ci * 7919 + 13), T: number[] = [], M: number[] = [], C: number[] = []; const s0 = ci * CH, o = { x: 0, y: 0, z: 0 }, mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const put = (name: string, s: number, l: number, scale: number, sink = 0, yaw = r() * TAU, tilt = 0.04, tint?: THREE.Color, sy = 1, tries = 0): void => {
      if (s < 2 || s > route.length + 80) return; route.pos(s, l, o); if (route.inside('tunnel', s)) o.y += route.tunnelHill(s, l); if (o.y < 0.5) return;
      // ground plants need ground: none on faces too steep to hold soil
      if (name[0] === 'p') { const y = o.y, k = { x: 0, y: 0, z: 0 }; route.pos(s, l + 0.7, k); const a = Math.abs(k.y - y); route.pos(s, l - 0.7, k); const g = Math.max(a, Math.abs(k.y - y)) / 0.7; if (g > 0.85) return; sink += g * 0.16; }
      if (name[0] === 'b' && name[1] === 'u') { const y = o.y, k = { x: 0, y: 0, z: 0 }; route.pos(s, l + 0.8, k); const a = Math.abs(k.y - y); route.pos(s, l - 0.8, k); const g = Math.max(a, Math.abs(k.y - y)) / 0.8; if (g > 0.95) return; sink += g * scale * 0.55; } // shrubs sit down into a slope, and none hang off a face
      if (/^(broad|fir|cyp|umb|oliv|mossy|boulder)/.test(name)) { const q = route.project(o.x, o.z), m = route.limits(q.s), big = /mossy|boulder/.test(name) ? 0.55 * scale : 0.4; if (!route.inside('tunnel', q.s) && q.l > m[0] - big && q.l < m[1] + big + (route.soft(q.s) ? 0.7 : 0)) return; }      // nothing solid where a car can reach it
      q.setFromEuler(e.set((r() - 0.5) * tilt, yaw, (r() - 0.5) * tilt)); mt.compose(p.set(o.x, o.y - sink, o.z), q, sc.set(scale, scale * sy, scale)); if (this.hull[name]) { const d = this.lean(route, name, mt.elements, s); if (d > 0) { if (tries < 5) put(name, s, l + d + 0.1, scale, sink, yaw, tilt, tint, sy, tries + 1); return; } } T.push(this.index[name]); for (let i = 0; i < 16; i++) M.push(mt.elements[i]); const c = tint ?? col.setRGB(1, 1, 1); C.push(c.r, c.g, c.b);
    };
    const leafTint = (au: number, s: number, l: number) => { const k = noise(s / 60, l / 40) * 0.5 + 0.5, v = 0.82 + r() * 0.36; if (r() < au * (0.35 + 0.9 * k)) { const h = r(); return h < 0.62 ? col.setRGB(1.5 * v, 1.08 * v, 0.42 * v) : h < 0.88 ? col.setRGB(1.55 * v, 0.72 * v, 0.36 * v) : col.setRGB(1.3 * v, 0.46 * v, 0.36 * v); } { const w = r(); return col.setRGB((0.56 + 0.34 * w) * v, (0.74 + 0.14 * w) * v, (0.66 - 0.1 * w + r() * 0.14) * v); } };
    const wood = (x: number, z: number, au: number, con: number) => { const y = route.far(x, z), inf = route.lastInfo(); if (Math.abs(inf.l) < 58 || y < 1.5 || y > 440) return; const k = r() < con ? (r() < 0.6 ? 'firA' : 'firB') : ['broadA', 'broadB', 'broadC'][(r() * 3) | 0], sz = 0.85 + r() * 0.55; mt.compose(p.set(x, y - 0.9, z), q.setFromEuler(e.set(0, r() * TAU, 0)), sc.set(sz, sz, sz)); T.push(this.index[k]); for (let i = 0; i < 16; i++) M.push(mt.elements[i]); const c = k[0] === 'f' ? col.setRGB(0.8, 0.88, 0.82) : leafTint(au, x, z); C.push(c.r, c.g, c.b); };
    const mid = s0 + CH / 2, vine = route.e('vine', mid), snow = smooth(300, 350, route.roadY(mid)), fm = farmAt(route, ci); grass *= 1 - 0.85 * snow;
    // --- vineyards: rows running up from the road, pitched to the ground
    if (vine > 0.3) { const step = density < 0.7 ? 3.4 : 2.6; for (const side of [1, -1]) for (let s = Math.ceil(s0 / step) * step; s < s0 + CH; s += step) {
      if (route.e('vine', s) < 0.5 || route.gorge(s) > 0.2 || struct(s, side * 12) || noise(s / 120 + side * 4, 2.2) < -0.42 || s % 78 < step) continue; const kk = route.curv(s) * side, h = route.heading(s);
      for (let l0 = HALF + 5.4; l0 < 54; l0 += 4) { if (kk > 0 && l0 + 2 > 0.7 / kk) break; const l = side * l0; if (fm && Math.sign(fm.l) === side && Math.abs(s - fm.s - 5) < 17 && l0 > 17) break; route.pos(s, l - 2, o); const ya = o.y; route.pos(s, l + 2, o); const yb = o.y; route.pos(s, l, o); const v = 0.95 + r() * 0.35, au = noise(s / 40 + 3, l / 18) * 0.5 + 0.5;
        q.setFromEuler(e.set(Math.atan2(ya - yb, 4), -h + Math.PI / 2, 0, 'YXZ')); e.order = 'XYZ'; mt.compose(p.set(o.x, (ya + yb) / 2 - 0.05, o.z), q, sc.set(1, 0.9 + r() * 0.16, 1.03)); T.push(this.index.vine); for (let i = 0; i < 16; i++) M.push(mt.elements[i]); if (r() < 0.2 + au * 0.6) C.push(2.1 * v, 1.3 * v, 0.45 * v); else C.push(1.15 * v, 1.2 * v, 0.6 * v); } } }
    function struct(s: number, l: number) { if (route.inside('village', s, 6) && Math.abs(l) < 46) return true; if ((route.inside('arch', s, 4) || route.inside('viaduct', s, 4)) && Math.abs(l) < 16) return true; const t = route.inside('tunnel', s, 14); if (t && Math.abs(l) < 15) return true; return false; }
    // --- trees
    for (const side of [1, -1]) {
      const tr = route.e(side > 0 ? 'treeR' : 'treeL', mid), n = Math.round(tr * 62 * density);
      for (let i = 0; i < n; i++) {
        const s = s0 + r() * CH, u = r(), l = side * (HALF + 3.4 + Math.pow(u, 1.55) * 118); const al = Math.abs(l), cliff = route.e('cliff', s), con = route.e('conifer', s), can = route.e('canopy', s); if (struct(s, l)) continue;
        if (side > 0 && cliff > 6 && al < HALF + 1.3 + 3.5 + cliff * 0.42 + 1 && al > HALF + 4) continue; if (al < 9.5 && r() > can * 0.85) continue; if (vine > 0.3 && al < 56 && al > 9) continue; if (noise(s / 38 + side * 9, l / 30) < -0.28) continue;
        const x = r(), edge = al < 13; let k: string; if (x < con * (edge ? 0.4 : 0.9)) k = r() < 0.6 ? 'firA' : 'firB'; else k = r() < 0.4 ? 'broadA' : r() < 0.6 ? 'broadB' : 'broadC';
        const sz = 0.74 + r() * 0.5; put(k, s, l, sz, 0.35, undefined, 0.09, k[0] === 'f' ? col.setRGB(0.86 + r() * 0.3, 0.9 + r() * 0.2, 0.86 + r() * 0.2) : leafTint(route.e('autumn', s), s, l));
      }
      // big trees right behind the verge, in loose groups so the views stay open between them
      const na = Math.round(9 * density); for (let i = 0; i < na; i++) { const s = s0 + (i + 0.15 + r() * 0.7) * CH / na, can = route.e('canopy', s), g = noise(s / 46 + side * 3.3, 8.1); if (g < (side > 0 ? 0.1 : -0.02) - can * 1.1 || struct(s, side * 9) || route.gorge(s) > 0.2) continue; const cl = side > 0 ? route.e('cliff', s) : 0; if (cl > 7) continue; const x = r(), con = route.e('conifer', s); put(x < con * 0.35 ? 'firB' : x < 0.62 ? 'broadA' : 'broadC', s, side * (HALF + 3.3 + r() * 2.6), 0.62 + r() * 0.34, 0.35, undefined, 0.1, x < con * 0.35 ? col.setRGB(0.95, 1, 0.92) : leafTint(route.e('autumn', s), s, side * 9)); }
      // undergrowth: low shrubs packed along the foot of the slope
      const nu = Math.round(74 * density); for (let i = 0; i < nu; i++) { const s = s0 + r() * CH, al = HALF + (side > 0 ? 1.7 : 2.4) + Math.pow(r(), 1.7) * 8, l = side * al; if (noise(s / 13 + side * 7, al / 5) < -0.3 || (vine > 0.5 && al > HALF + 3.6) || struct(s, l) || route.gorge(s) > 0.4) continue; put(['bushA', 'bushB', 'bushC'][(r() * 3) | 0], s, l, 0.3 + r() * 0.42, 0.06, undefined, 0.3, leafTint(route.e('autumn', s) * 0.4, s, l)); }
      // hedge-line bushes
      const nb = Math.round((10 + tr * 15) * density); for (let i = 0; i < nb; i++) { const s = s0 + r() * CH, al = HALF + 2.9 + Math.pow(r(), 1.8) * 26, l = side * al; if (struct(s, l) || vine > 0.5) continue; if (side > 0 && route.e('cliff', s) > 9 && al < HALF + 4) continue; put(['bushA', 'bushB', 'bushC'][(r() * 3) | 0], s, l, 0.7 + r() * 0.9, 0.12, undefined, 0.2, leafTint(route.e('autumn', s) * 0.45, s, l)); }
    }
    // cypress and pines by the lake
    if (route.e('lake', mid) > 0.5 && ['lago', 'costa'].includes(route.stageAt(mid).id) && noise(ci * 1.7, 3) > -0.1) { const n = 2 + ((r() * 4) | 0), sb = s0 + r() * CH; for (let i = 0; i < n; i++) put('cypress', sb + i * (4 + r() * 2), -(HALF + 4.2 + r() * 1.6), 0.7 + r() * 0.35, 0.3, undefined, 0.02); if (r() < 0.6) put('umbrella', s0 + r() * CH, -(HALF + 6 + r() * 4), 0.75 + r() * 0.3, 0.3); }
    // cypress avenue among the vines
    if (vine > 0.8 && noise(ci * 0.9, 12) > -0.15) for (let s = s0 + 6; s < s0 + CH; s += 12) if (!struct(s, -9)) put('cypress', s, noise(ci * 0.5, 3) > 0 ? HALF + 4.4 : -(HALF + 4.4), 0.62 + r() * 0.2, 0.3, undefined, 0.02);
    // --- the wooded slopes beyond
    { const n = Math.round(150 * density), au = route.e('autumn', mid), con = 0.25 + route.e('conifer', mid) * 0.6; for (let i = 0; i < n; i++) { const s = s0 + r() * CH, sd = r() < 0.74 ? 1 : -1, l = sd * (62 + Math.pow(r(), 1.35) * 330), h = route.heading(s); route.pos(s, 0, o); const x = o.x + Math.cos(h) * l, z = o.z + Math.sin(h) * l; if (noise(x / 95, z / 95) < -0.22) continue; wood(x, z, au, con); } }
    // --- cliffs: scanned faces set into the slope, all looking at the road
    for (let s = s0; s < s0 + CH;) {
      const cl = route.e('cliff', s); if (cl < 5 || struct(s, 8)) { s += 8; continue; }
      const k = r(), h = route.heading(s), big = cl > 9; const name = big ? (k < 0.36 ? 'mountain' : k < 0.72 ? 'cliffB' : k < 0.86 ? 'blocks' : 'faceA') : k < 0.35 ? 'blocks' : k < 0.7 ? 'faceA' : 'faceB';
      const W: Record<string, number> = { mountain: 9.4, cliffB: 17, blocks: 7.4, faceA: 4.6, faceB: 2.6 }, D: Record<string, number> = { mountain: 2.3, cliffB: 2.6, blocks: 1.8, faceA: 1.6, faceB: 0.9 };
      const sz = { mountain: 1.0 + r() * 0.35, cliffB: 1.0 + r() * 0.35, blocks: 1.1 + r() * 0.5, faceA: 1.5 + r() * 0.7, faceB: 1.8 + r() * 0.8 }[name]!; const w = W[name] * sz;
      if (r() < 0.78) { const l = HALF + 1.9 + D[name] * sz * 0.72 + r() * 0.7 + route.e('flat', s) * 15; put(name, s + w / 2, l + (route.curv(s) < 0 ? 0.4 : 0), sz, 0.7 + r() * 0.9, -h - Math.PI / 2 + (r() - 0.5) * 0.3, 0.12); if (big && r() < 0.7) put(r() < 0.5 ? 'cliffB' : 'mountain', s + w / 2 + (r() - 0.5) * 6, l + 4 + r() * 3.5, 1.1 + r() * 0.5, 2 + r() * 2, -h - Math.PI / 2 + (r() - 0.5) * 0.5, 0.2); }
      s += w * (0.72 + r() * 0.4);
    }
    // --- loose rock
    const nr = Math.round((14 + route.e('cliff', mid) * 1.2) * density); for (let i = 0; i < nr; i++) { const s = s0 + r() * CH, side = r() < 0.72 ? 1 : -1, l = side * (HALF + 1.75 + Math.pow(r(), 2.2) * 24); if (struct(s, l)) continue; const near = Math.abs(l) < HALF + 3; put(r() < 0.22 ? 'boulder' : 'mossy' + ((r() * 3) | 0), s, l, near ? 0.16 + r() * 0.3 : 0.3 + r() * r() * 1.5, 0.1, undefined, 1.0); }
    // --- ground cover, dense by the verge
    const ng = Math.round(1150 * grass); for (let i = 0; i < ng; i++) {
      const s = s0 + r() * CH, side = r() < 0.55 ? 1 : -1, al = HALF + 0.55 + Math.pow(r(), 1.7) * 17, l = side * al; if (al < 6 && side < 0 && r() < 0.35) continue; if (struct(s, l) && !(route.inside('arch', s, 4) || route.inside('viaduct', s, 4))) continue; if (route.gorge(s) > 0.5) continue;
      const c = noise(s / 17 + side * 5, l / 9), d = noise(s / 41, l / 23 + 7); let t: number; const x = r(); if (c > 0.22) t = x < 0.75 ? 0 : 4; else if (c < -0.25) t = x < 0.55 ? 2 : x < 0.8 ? 7 : 3; else t = x < 0.52 ? 1 : x < 0.8 ? 0 : x < 0.9 ? 6 : 3; if (d > 0.18 && x < 0.42) t = 5;
      const v = 0.8 + r() * 0.4, au = route.e('autumn', s); put('plant' + t, s, l, (al < 6.3 ? 0.7 : 1.0) + r() * 0.6, 0.03, undefined, 0.16, t < 2 ? col.setRGB(v * (0.8 + au * 0.24 * r()), v * 0.86, v * 0.72) : col.setRGB(v, v, v * 0.95));
    }
    return { n: T.length, type: Uint8Array.from(T), m: Float32Array.from(M), c: Float32Array.from(C) };
  }

  /** Refills instance pools around the camera. Cheap enough to run every few metres. */
  rear = false;
  update(cam: THREE.Camera, chunks: Iterable<Placed>, force = false) {
    const cp = cam.position, d = cam.getWorldDirection(new THREE.Vector3()), yaw = Math.atan2(d.x, d.z); let dy = Math.abs(yaw - this.lastYaw); if (dy > Math.PI) dy = TAU - dy;
    if (!force && cp.distanceToSquared(this.last) < 36 && dy < 0.12) return; this.last.copy(cp); this.lastYaw = yaw;
    const K = this.kinds, draw = this.q.draw, dn = 0.55 + 0.45 * draw; const a = new Int32Array(K.length), b = new Int32Array(K.length); const hl = Math.hypot(d.x, d.z) || 1, dx0 = d.x / hl, dz0 = d.z / hl;
    for (const ch of chunks) for (let i = 0; i < ch.n; i++) {
      const o = i * 16, x = ch.m[o + 12] - cp.x, y = ch.m[o + 13] - cp.y, z = ch.m[o + 14] - cp.z, t = ch.type[i], k = K[t]; const D = Math.sqrt(x * x + y * y + z * z), fw = x * dx0 + z * dz0; if (!(this.rear && fw < -D * 0.6 && D < 150)) { if (fw < -22 && D > 24) continue; if (D > 60 && fw < D * 0.35) continue; }
      const near = k.near * dn, far = k.far * draw; let L = k.lod0, n = a; if (D > near) { if (!k.lod1.length || D > far) continue; L = k.lod1; n = b; } let idx = n[t]; if (idx >= L[0].instanceMatrix.count) continue; n[t]++;
      for (const im of L) { (im.instanceMatrix.array as Float32Array).set(ch.m.subarray(o, o + 16), idx * 16); (im.instanceColor!.array as Float32Array).set(ch.c.subarray(i * 3, i * 3 + 3), idx * 3); }
    }
    let tris = 0; K.forEach((k, i) => { for (const [L, n] of [[k.lod0, a[i]], [k.lod1, b[i]]] as const) for (const im of L) { im.count = n; im.visible = n > 0; if (n) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor!.clearUpdateRanges(); im.instanceColor!.addUpdateRange(0, n * 3); im.instanceColor!.needsUpdate = true; tris += n * (im.geometry.index!.count / 3); } } for (const im of k.sh) { im.count = a[i]; im.visible = a[i] > 0; } }); this.stats = tris;
  }
}
/** Applies a node transform (quantized meshes carry one) so instances can use the geometry directly. */
function bake(g: THREE.BufferGeometry, m: THREE.Matrix4) {
  const p = g.getAttribute('position'), P = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(P, 3)); for (const n of Object.keys(g.attributes)) if (n !== 'position') h.setAttribute(n, plain(g.getAttribute(n))); h.setIndex(g.index); return h;
}
function plain(a: any) { const F = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) F[i * a.itemSize + j] = a.getComponent(i, j); return new THREE.BufferAttribute(F, a.itemSize); }
export { clamp, smooth };
