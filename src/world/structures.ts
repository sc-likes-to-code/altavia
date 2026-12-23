import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nrm, tex } from '../core/assets';
import { clamp, noise, smooth } from '../core/math';
import { std } from '../render/shared';
import { Build } from './build';
import { HALF, Route } from './route';
import { indoor, sweep } from './road';

export type Mats = Record<string, THREE.MeshStandardMaterial>;
const WETS = 'diffuseColor.rgb *= 1. - .3 * uWet; ';
/** Materials for everything man-made. uvs are in metres; `k` is repeats per metre. */
export async function structureMaterials(): Promise<Mats> {
  const m: Mats = {}; const names = ['stonewall', 'ashlar', 'concrete', 'cobble', 'plaster', 'plasterold', 'rooftile', 'slate'];
  const k: Record<string, number> = { stonewall: 0.42, ashlar: 0.4, concrete: 0.3, cobble: 0.5, plaster: 0.33, plasterold: 0.3, rooftile: 0.55, slate: 0.45 };
  await Promise.all(names.map(async n => { const [a, b] = await Promise.all([tex(`tex/${n}.webp`), nrm(`tex/${n}_n.webp`)]);
    m[n] = std({ map: a, normalMap: b, roughness: 1, vertexColors: true }, { key: 's_' + k[n], color: `{ float k = texture2D(uNoise, vWP.xz * .05 + vWP.y * .04).r; float k2 = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * .35) * .22).g; diffuseColor.rgb *= .74 + .3 * k + .2 * k2; ${WETS} }`, rough: 'roughnessFactor = mix(roughnessFactor, roughnessFactor * .55, uWet);' });
    m[n].onBeforeCompile = wrapUV(m[n].onBeforeCompile, k[n]); m[n].customProgramCacheKey = () => 's_' + n; }));
  m.steel = std({ color: 0x8d9296, roughness: 0.42, metalness: 0.85, side: THREE.DoubleSide, vertexColors: true }, { key: 'steel', color: '{ float k = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 3.) * .13).g; diffuseColor.rgb *= .72 + .5 * k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22, .11, .05), smoothstep(.72, .9, k) * .4); }', rough: 'roughnessFactor *= .8 + .5 * texture2D(uNoise, vWP.xz * .2).g;' });
  m.iron = std({ color: 0x1a1c1d, roughness: 0.55, metalness: 0.6, vertexColors: true }, { key: 'plain' });
  m.paint = std({ color: 0xffffff, roughness: 0.55, metalness: 0, vertexColors: true }, { key: 'plain' });
  m.wood = std({ color: 0xffffff, roughness: 0.75, metalness: 0, vertexColors: true }, { key: 'wood', color: 'diffuseColor.rgb *= .75 + .5 * texture2D(uNoise, vec2((vWP.x + vWP.z) * 1.3, vWP.y * .15)).g;' });
  m.glow = std({ color: 0x111111, roughness: 0.4, vertexColors: true }, { key: 'glow', uniforms: { uOn: lampOn }, fPars: 'uniform float uOn;', out: 'outgoingLight += vColor.rgb * uOn * vec3(9., 6., 3.);' });
  m.tunlamp = std({ color: 0x222222 }, { key: 'tunlamp', out: 'outgoingLight += vec3(9.5, 7.6, 5.2);', indoor: '.9' });
  m.reflect = std({ color: 0xffffff, roughness: 0.25, vertexColors: true }, { key: 'reflect', out: '{ vec3 d = vWP - uHeadPos[0]; float a = smoothstep(.93, 1., dot(normalize(d), uHeadDir)); outgoingLight += vColor.rgb * uHead * a * 5.; }' });
  m.lining = std({ map: m.concrete.map, normalMap: m.concrete.normalMap, roughness: 0.85, color: 0xffffff }, { key: 'lining', vPars: 'attribute float aIn; varying float vIn; varying vec2 vUM;', vMain: 'vIn = aIn; vUM = uv;', fPars: 'varying float vIn; varying vec2 vUM; float gPan;',
    color: /* glsl */`{ float hh = min(vUM.x, 20.38 - vUM.x), along = vUM.y, aw = fwidth(along) + .006, hw = fwidth(hh) + .006; vec4 n1 = texture2D(uNoise, vec2(along * .09, hh * .13)), n2 = texture2D(uNoise, vec2(along * .61, hh * .045 + floor(along / 1.5) * .17));
      gPan = smoothstep(.36 - hw, .36, hh) * smoothstep(3., 3. - hw, hh); float id = fract(sin(dot(vec2(floor(along / 1.5), hh > 1.62 ? 1. : 0.) + step(10., vUM.x) * 7., vec2(12.98, 78.23))) * 43758.5);
      vec3 con = diffuseColor.rgb * (.62 + .5 * n1.g); con *= 1. - .45 * smoothstep(.55, .85, n2.g) * smoothstep(9., 3., hh); con *= mix(1., .5, smoothstep(5.5, 9.5, hh)); float js = abs(fract(along / 6. + .5) - .5) * 6.; con *= .5 + .5 * smoothstep(.02, .02 + aw, js);
      vec3 pan = vec3(.60, .59, .545) * (.93 + .1 * id) * mix(vec3(1.), vec3(.22, .4, .62), smoothstep(2.58 - hw, 2.58, hh) * smoothstep(2.84, 2.84 - hw, hh) * .8); float jv = abs(fract(along / 1.5 + .5) - .5) * 1.5, jh = abs(hh - 1.62); pan *= .35 + .65 * smoothstep(.004, .004 + aw, jv) * smoothstep(.004, .004 + hw, jh);
      float gr = smoothstep(1.5, .3, hh) * (.35 + .9 * n1.g) + .55 * smoothstep(.52, .86, n2.g) * smoothstep(.2, 2.4, hh); pan = mix(pan, vec3(.11, .1, .085), clamp(gr * .62, 0., .85)); diffuseColor.rgb = mix(con, pan, gPan); }`,
    rough: 'roughnessFactor = mix(roughnessFactor, .34, gPan);', normal: 'normal = normalize(mix(normal, normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), gPan * .92));',
    ibl: '{ float k = mix(1., .05, vIn); irradiance *= k; radiance *= k; }', indoor: 'vIn * .8',
    out: '{ float c = pow(.5 + .5 * cos(vUM.y * 6.2832 / 12.), 4.); float h = smoothstep(0., 7., vUM.x) * smoothstep(19., 12., vUM.x); outgoingLight += diffuseColor.rgb * vec3(1., .76, .5) * vIn * (.30 + .5 * h + 1.3 * c * h); }' });
  m.lining.onBeforeCompile = wrapUV(m.lining.onBeforeCompile, 0.22); m.lining.side = THREE.DoubleSide;
  m.sign = std({ map: signAtlas(), roughness: 0.45, metalness: 0.1, vertexColors: true }, { key: 'sign', out: '{ vec3 d = vWP - uHeadPos[0]; float a = smoothstep(.9, 1., dot(normalize(d), uHeadDir)); outgoingLight += diffuseColor.rgb * uHead * a * 1.6; }' });
  return m;
}
export const lampOn = { value: 0 };
function wrapUV(f: any, k: number) { return (sh: any, r: any) => { f(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv *= ${k.toFixed(3)};\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv *= ${k.toFixed(3)};\n#endif`); }; }

/* ---------------- signs: a 4x4 atlas drawn once ---------------- */
const CELL = 256;
export const SIGN: Record<string, number> = { left: 0, right: 1, s50: 2, s70: 3, s90: 4, bend: 5, tunnel: 6, rocks: 7, town1: 8, town2: 9, deer: 10, view: 11, km: 12, plain: 13, town3: 14, pass: 15 };
function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = CELL * 4; const g = c.getContext('2d')!; g.fillStyle = '#8a8d8f'; g.fillRect(0, 0, c.width, c.height);
  const cell = (n: string, f: () => void) => { const i = SIGN[n]; g.save(); g.translate((i % 4) * CELL, (i >> 2) * CELL); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); f(); g.restore(); };
  const chev = (d: number) => () => { g.fillStyle = '#16181a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#f2f2ee'; g.translate(128, 128); g.scale(d, 1); g.beginPath(); g.moveTo(-50, -96); g.lineTo(22, -96); g.lineTo(84, 0); g.lineTo(22, 96); g.lineTo(-50, 96); g.lineTo(12, 0); g.fill(); };
  cell('left', chev(-1)); cell('right', chev(1));
  for (const v of [50, 70, 90]) cell('s' + v, () => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#c3161c'; g.lineWidth = 34; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = '700 118px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('' + v, 128, 136); });
  const tri = (f: () => void) => () => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#c3161c'; g.lineWidth = 30; g.lineJoin = 'round'; g.beginPath(); g.moveTo(128, 26); g.lineTo(240, 226); g.lineTo(16, 226); g.closePath(); g.stroke(); g.fillStyle = g.strokeStyle = '#111'; f(); };
  cell('bend', tri(() => { g.lineWidth = 16; g.beginPath(); g.moveTo(112, 206); g.bezierCurveTo(112, 160, 150, 160, 146, 126); g.stroke(); g.beginPath(); g.moveTo(146, 92); g.lineTo(168, 130); g.lineTo(122, 130); g.fill(); }));
  cell('rocks', tri(() => { g.beginPath(); g.moveTo(62, 204); g.lineTo(110, 120); g.lineTo(122, 204); g.fill(); for (const [x, y, r] of [[142, 146, 11], [160, 172, 13], [142, 194, 12], [178, 198, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }));
  cell('deer', tri(() => { g.beginPath(); g.ellipse(128, 164, 34, 15, -0.2, 0, 7); g.fill(); g.lineWidth = 7; for (const [a, b, d, e] of [[104, 172, 92, 204], [114, 176, 116, 206], [146, 168, 168, 194], [154, 164, 180, 176], [156, 152, 168, 122], [168, 122, 158, 104], [168, 122, 180, 104]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); } }));
  cell('tunnel', () => { g.fillStyle = '#0f4c9c'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(12, 12, 232, 232); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(44, 206); g.lineTo(44, 128); g.arc(128, 128, 84, Math.PI, 0); g.lineTo(212, 206); g.fill(); g.fillStyle = '#0f4c9c'; g.beginPath(); g.moveTo(76, 206); g.lineTo(76, 130); g.arc(128, 130, 52, Math.PI, 0); g.lineTo(180, 206); g.fill(); });
  const board = (a: string, b: string, bg = '#f6f6f2', fg = '#111') => () => { g.fillStyle = bg; g.fillRect(0, 0, 256, 256); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(9, 70, 238, 116); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 46px "Arial Narrow", Arial, sans-serif'; g.fillText(a, 128, 110, 220); g.fillText(b, 128, 154, 220); };
  cell('town1', board('BORGO', 'SANT’ELIA')); cell('town2', board('GOLA NERA', '2 km', '#0f4c9c', '#fff')); cell('town3', board('PORTO', 'SANT’ORSO')); cell('pass', board('PASSO', 'DELL’AQUILA', '#6b4a24', '#fff')); cell('view', board('SCENIC', 'VIEWPOINT', '#6b4a24', '#fff')); cell('km', board('ROUTE 38', 'ALTAVIA', '#0f4c9c', '#fff'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function sign(b: Build, name: string, x: number, y: number, z: number, yaw: number, shape: 'round' | 'tri' | 'rect', w: number, h = w) {
  const i = SIGN[name], u0 = (i % 4) / 4, v0 = 1 - ((i >> 2) + 1) / 4, S = 1 / 4; const trim = h < w * 0.8 ? 0.27 : 0; b.at(x, y, z, yaw); b.tint = [1, 1, 1]; const px = (a: number) => u0 + S * (a + 0.5), py = (a: number) => v0 + S * (trim + (1 - 2 * trim) * (a + 0.5));
  if (shape === 'rect') { b.quad('sign', [-w / 2, -h / 2, 0.02], [w / 2, -h / 2, 0.02], [w / 2, h / 2, 0.02], [-w / 2, h / 2, 0.02], [px(-0.5), py(-0.5), px(0.5), py(0.5)]); b.tint = [0.45, 0.46, 0.47]; b.box('paint', 0, -h / 2, 0, w, h, 0.03, ''); }
  else { const n = shape === 'tri' ? 3 : 28; const pt = (k: number, r: number): [number, number] => { const a = k / n * Math.PI * 2 + (shape === 'tri' ? Math.PI / 2 : 0); return shape === 'tri' ? ([[0, 0.42], [-0.47, -0.4], [0.47, -0.4]][k % 3] as [number, number]) : [Math.cos(a) * r, Math.sin(a) * r]; };
    for (let k = 0; k < n; k++) { const a = pt(k, 0.49), c = pt(k + 1, 0.49); b.quad('sign', [0, 0, 0.02], [a[0] * w, a[1] * w, 0.02], [c[0] * w, c[1] * w, 0.02], [0, 0, 0.02], undefined); patchUV(b, [[px(0), py(0)], [px(a[0]), py(a[1])], [px(c[0]), py(c[1])], [px(0), py(0)]]); b.tint = [0.4, 0.41, 0.42]; b.tri('paint', [0, 0, 0], [c[0] * w, c[1] * w, 0], [a[0] * w, a[1] * w, 0]); b.tint = [1, 1, 1]; } }
  b.pop();
}
function patchUV(b: any, uv: number[][]) { const q = b.get('sign'); const k = q.u.length - 8; uv.forEach((p, i) => { q.u[k + i * 2] = p[0]; q.u[k + i * 2 + 1] = p[1]; }); }

/* ---------------- roadside furniture, per chunk ---------------- */
export function leftStyle(route: Route, s: number): 'none' | 'steel' | 'wall' { if (route.inside('tunnel', s, 3) || route.inside('arch', s, 1) || route.inside('viaduct', s, 1) || route.inside('village', s, 2)) return 'none'; return noise(s / 260, 71) > 0.02 ? 'wall' : 'steel'; }
export function rightStyle(route: Route, s: number): 'none' | 'wall' { return route.rightWall(s) ? 'wall' : 'none'; }
const P2: [number, number][] = [[-5.37, 0.4], [-5.3, 0.45], [-5.3, 0.52], [-5.38, 0.57], [-5.38, 0.61], [-5.3, 0.66], [-5.3, 0.73], [-5.37, 0.78]];

export function roadside(route: Route, s0: number, s1: number, mats: Mats): THREE.Group {
  const G = new THREE.Group(), o = { x: 0, y: 0, z: 0 }, bag = new Map<string, THREE.BufferGeometry[]>(); const add = (g: THREE.BufferGeometry, m: string, cast = true) => { if (!g.getAttribute('color')) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3)); void cast; let L = bag.get(m); if (!L) bag.set(m, L = []); L.push(g); };
  const runs = (f: (s: number) => string) => { const R: [number, number, string][] = []; let a = s0, k = f(s0 + 0.5); for (let s = s0 + 2; s <= s1; s += 2) { const q = s >= s1 ? '' : f(s + 0.5); if (q !== k) { if (k !== 'none') R.push([a, s, k]); a = s; k = q; } } return R; };
  const b = new Build(); const place = (s: number, l: number, f: () => void, side = 0) => { route.pos(s, 0, o); const h = route.heading(s); b.at(o.x + Math.cos(h) * l, route.surface(s, clamp(l, -5, 5)) + (side ? 0 : 0), o.z + Math.sin(h) * l, -h); f(); b.pop(); };
  for (const [a, e, k] of runs(s => leftStyle(route, s))) {
    if (k === 'steel') { add(sweep(route, a, e, 3, P2, { flat: false }), 'steel'); for (let s = a; s < e; s += 4) place(s, -5.46, () => { b.tint = [0.85, 0.86, 0.88]; b.box('steel', 0, -0.4, 0, 0.09, 1.16, 0.14); if (Math.round(s / 4) % 3 === 0) { b.tint = [1, 0.35, 0.05]; b.box('reflect', 0.13, 0.52, 0.05, 0.02, 0.09, 0.06, ''); } }); }
    else { const e2 = (s: number) => 0.03 * noise(s / 2.3, 5); add(sweep(route, a, e, 3, [[-5.36, -1.4], [-5.38, 0.62], [-5.82, 0.62], [-5.95, -2.6]], { yOff: e2 }), 'stonewall'); add(sweep(route, a, e, 3, [[-5.31, 0.6], [-5.31, 0.74], [-5.89, 0.74], [-5.89, 0.6], [-5.31, 0.6]], { yOff: e2 }), 'ashlar'); for (const s of [a, e]) place(s, -5.6, () => { b.tint = [1, 1, 1]; b.box('ashlar', 0, -0.6, 0, 0.62, 1.5, 0.62); b.box('ashlar', 0, 0.9, 0, 0.72, 0.1, 0.72); }); }
  }
  for (const [a, e] of runs(s => rightStyle(route, s))) add(sweep(route, a, e, 3, [[6.55, -0.5], [6.5, 0.95], [6.42, 1.0], [6.0, 1.0], [5.95, 0.95], [5.88, -0.6]], { yOff: s => 0.05 * noise(s / 3.1, 8) + 0.22 * noise(s / 40, 2) }), 'stonewall');
  // concrete drain on the hill side
  for (const [a, e] of runs(s => route.inside('tunnel', s, 0) || route.inside('village', s, 1) || route.inside('arch', s, 2) || route.inside('viaduct', s, 2) ? 'none' : 'k')) add(sweep(route, a, e, 3, [[5.12, -0.12], [5.12, 0.13], [5.0, 0.14], [4.86, 0.0], [4.5, -0.03], [4.28, 0.012], [4.28, -0.2]]), 'concrete', false);
  // posts, chevrons, signs
  for (let s = Math.ceil(s0 / 32) * 32; s < s1; s += 32) if (rightStyle(route, s) === 'none' && !route.inside('tunnel', s, 4) && !route.inside('village', s, 6) && !route.inside('arch', s, 4) && !route.inside('viaduct', s, 4)) { /* marker posts can be knocked over, so they live in props.ts */ }
  const post = (h: number) => { b.tint = [0.75, 0.76, 0.78]; b.lathe('steel', 0, -0.4, -0.05, [[0.035, 0], [0.035, h + 0.4]], 6); };
  for (let s = Math.ceil(s0 / 12) * 12; s < s1; s += 12) { const k = route.curv(s); if (Math.abs(k) > 0.0052 && Math.abs(route.curv(s - 60)) > 0.0008) { if (route.inside('tunnel', s, 4) || route.inside('village', s, 4) || route.inside('arch', s, 4) || route.inside('viaduct', s, 4)) continue; const side = k > 0 ? -1 : 1; if (Math.round(s / 12) % 2) continue; place(s, side < 0 ? -6.25 : 7.05, () => { post(1.75); sign(b, k > 0 ? 'right' : 'left', 0, 1.45, 0, 0, 'rect', 0.62, 0.62); }); } }
  for (const st of route.stages) {
    const at = (s: number, l: number, h: number, f: () => void) => { if (s >= s0 && s < s1 && !route.inside('village', s, 4)) place(s, l, () => { post(h); f(); }); };
    at(st.s0 + 60, 6.9, 2.5, () => sign(b, 'km', 0, 2.2, 0, 0, 'rect', 1.3, 0.6)); at(st.s0 + 230, 6.9, 2.6, () => sign(b, 's90', 0, 2.3, 0, 0, 'round', 0.72)); at(st.s0 + 420, 6.9, 2.6, () => sign(b, 'bend', 0, 2.3, 0, 0, 'tri', 0.9)); at(st.s0 + 1100, 6.9, 2.6, () => sign(b, st.id === 'bosco' || st.id === 'passo' ? 'deer' : 'rocks', 0, 2.3, 0, 0, 'tri', 0.9));
    if (st.id === 'passo') at(st.s0 + (st.s1 - st.s0) * 0.78, 6.9, 2.9, () => sign(b, 'pass', 0, 2.3, 0, 0, 'rect', 2.0, 0.92));
  }
  for (const q of route.built) { const at = (s: number, l: number, f: () => void) => { if (s >= s0 && s < s1) place(s, l, f); };
    if (q.kind === 'tunnel') at(q.s0 - 130, 6.9, () => { post(2.8); sign(b, 'tunnel', 0, 2.4, 0, 0, 'rect', 0.85, 0.85); }); if (q.kind === 'village') { at(q.s0 - 40, 6.9, () => { post(2.6); sign(b, q.s0 > 9000 ? 'town3' : 'town1', 0, 2.1, 0, 0, 'rect', 1.7, 0.78); }); at(q.s0 - 90, 6.9, () => { post(2.6); sign(b, 's50', 0, 2.3, 0, 0, 'round', 0.72); }); if (q.s0 < 9000) at(q.s1 + 30, 6.9, () => { post(2.6); sign(b, 'town2', 0, 2.1, 0, 0, 'rect', 1.7, 0.78); }); } if (q.kind === 'viaduct') at(q.s0 - 60, 6.9, () => { post(2.6); sign(b, 'view', 0, 2.1, 0, 0, 'rect', 1.7, 0.78); }); }
  for (const [m, g] of b.geometries()) add(g, m); for (const [m, L] of bag) { const g = mergeGeometries(L)!; g.computeBoundingSphere(); for (const q of L) q.dispose(); const x = new THREE.Mesh(g, mats[m]); x.castShadow = m !== 'concrete' && m !== 'reflect' && m !== 'sign'; x.receiveShadow = true; x.matrixAutoUpdate = false; G.add(x); } return G;
}

/* ---------------- one-off structures ---------------- */
const arch = (w: number, spring: number, rise: number, n: number): [number, number][] => { const P: [number, number][] = [[-w, -0.3], [-w, spring]]; for (let i = 1; i < n; i++) { const a = Math.PI * (1 - i / n); P.push([Math.cos(a) * w, spring + Math.sin(a) * rise]); } P.push([w, spring], [w, -0.3]); return P; };
export function tunnel(route: Route, s0: number, s1: number, mats: Mats) {
  const G = new THREE.Group(); const a = Math.floor(s0 / 3) * 3 - 0.6, e = Math.ceil(s1 / 3) * 3 + 0.6; const g = sweep(route, a, e, 3, arch(5.55, 2.7, 3.7, 14), { flat: false, attr: s => indoor(route, s), absolute: true }); const m = new THREE.Mesh(g, mats.lining); m.castShadow = true; m.receiveShadow = true; G.add(m);
  for (const sd of [-1, 1]) { const p: [number, number][] = [[4.2, -0.3], [4.22, -0.01], [4.55, 0], [4.55, 0.24], [4.62, 0.3], [5.6, 0.3]]; const w = new THREE.Mesh(sweep(route, a, e, 3, sd > 0 ? [...p].reverse() : p.map(q => [-q[0], q[1]] as [number, number]), { attr: s => indoor(route, s) }), mats.lining); w.receiveShadow = true; G.add(w); }
  // roof over the bore so daylight cannot leak in from above
  const roof = new THREE.Mesh(sweep(route, a, e, 6, [[-12, 6.9], [12, 6.9]], { absolute: true }), new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, colorWrite: false, depthWrite: false })); roof.castShadow = true; G.add(roof);
  // the hillside above the road, joining the ground on either side
  { const P: number[] = [], A: number[] = [], I: number[] = [], p = { x: 0, y: 0, z: 0 }, L = [-4.3, -2.2, 0, 2.2, 4.3]; let n = 0; for (let s = Math.ceil(s0 / 3) * 3; s <= s1; s += 3, n++) for (const l of L) { route.pos(s, l, p); P.push(p.x, p.y + route.tunnelHill(s, l), p.z); A.push(0, 0.7, 1, 0); } for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) { const q = i * 5 + j; I.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('aSplat', new THREE.Float32BufferAttribute(A, 4)); h.setIndex(I); h.computeVertexNormals(); const top = new THREE.Mesh(h, mats.terrain); top.receiveShadow = true; G.add(top); }
  const b = new Build(), o = { x: 0, y: 0, z: 0 };
  for (let s = Math.ceil(s0 / 12) * 12; s < s1; s += 12) for (const l of [-2.7, 2.7]) { route.pos(s, 0, o); const h = route.heading(s); b.at(o.x + Math.cos(h) * l, route.roadY(s), o.z + Math.sin(h) * l, -h); b.tint = [0.5, 0.5, 0.5]; b.box('steel', 0, 5.72, 0, 0.34, 0.14, 1.7, ''); b.box('tunlamp', 0, 5.66, 0, 0.24, 0.07, 1.56, 't'); b.pop(); }
  // portals
  for (const [s, dir] of [[a, 1], [e, -1]] as const) {
    route.pos(s, 0, o); const h = route.heading(s); b.at(o.x, route.roadY(s), o.z, dir > 0 ? -h : Math.PI - h); b.tint = [1, 1, 1]; const W = 10.5, H = 8.6, n = 22, z = 0.55, zb = -1.2;
    const hole = arch(5.55, 2.7, 3.7, n).slice(1, -1); const ring = arch(6.35, 2.7, 4.5, n).slice(1, -1);
    b.quad('ashlar', [-W, -3, z], [-5.55, -3, z], [-5.55, 2.7, z], [-W, 2.7, z]); b.quad('ashlar', [5.55, -3, z], [W, -3, z], [W, 2.7, z], [5.55, 2.7, z]);
    for (let i = 0; i < hole.length - 1; i++) { const p = hole[i], q = hole[i + 1]; const xa = -W + 2 * W * i / (hole.length - 1), xb = -W + 2 * W * (i + 1) / (hole.length - 1); const ya = i === 0 ? 2.7 : H, yb = i === hole.length - 2 ? 2.7 : H; if (i === 0) b.flat('ashlar', [p[0], p[1], z], [q[0], q[1], z], [xb, H, z], [-W, 2.7, z]); else if (i === hole.length - 2) b.flat('ashlar', [p[0], p[1], z], [q[0], q[1], z], [W, 2.7, z], [xa, H, z]); else b.flat('ashlar', [p[0], p[1], z], [q[0], q[1], z], [xb, yb, z], [xa, ya, z]); const r = ring[i], t = ring[i + 1]; b.tint = [1.15, 1.12, 1.05]; b.quad('ashlar', [p[0], p[1], z + 0.22], [q[0], q[1], z + 0.22], [t[0], t[1], z + 0.22], [r[0], r[1], z + 0.22]); b.quad('ashlar', [r[0], r[1], z + 0.22], [t[0], t[1], z + 0.22], [t[0], t[1], z - 0.1], [r[0], r[1], z - 0.1]); b.quad('ashlar', [q[0], q[1], z + 0.22], [p[0], p[1], z + 0.22], [p[0], p[1], zb], [q[0], q[1], zb]); b.tint = [1, 1, 1]; }
    b.tri('ashlar', [-W, 2.7, z], [-W + 2 * W / (hole.length - 1), H, z], [-W, H, z]); b.tri('ashlar', [W, 2.7, z], [W, H, z], [W - 2 * W / (hole.length - 1), H, z]);
    for (const x of [-5.95, 5.95]) { b.tint = [1.15, 1.12, 1.05]; b.box('ashlar', x, -1, z, 0.8, 3.7, 0.44); } b.tint = [1.1, 1.08, 1.02]; b.box('ashlar', 0, H, z - 0.7, W * 2 + 0.5, 0.42, 2.0, ''); b.box('ashlar', 0, H + 0.42, z - 0.8, W * 2, 0.7, 1.5); b.box('ashlar', 0, 7.0, z + 0.22, 1.0, 1.5, 0.3, '');
    for (const x of [-W, W]) { b.box('ashlar', x, -3, z - 0.4, 1.5, H + 3.6, 1.7); b.box('ashlar', x, H + 0.6, z - 0.4, 1.8, 0.35, 2.0, ''); const sg = Math.sign(x); b.tint = [1, 1, 1]; for (let q = 0; q < 6; q++) b.box('stonewall', x + sg * (1.2 + q * 1.6), -6, z - 1.2 - q * 0.5, 1.7, 13.5 - q * 1.5, 1.1); }
    b.pop();
  }
  G.add(b.meshes(mats)); return G;
}

/** Deck, parapets and lamps shared by both bridges. */
function deck(route: Route, s0: number, s1: number, mat: string, mats: Mats, thick: number, G: THREE.Group) {
  const add = (g: THREE.BufferGeometry, m: string) => { g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3)); const x = new THREE.Mesh(g, mats[m]); x.castShadow = x.receiveShadow = true; G.add(x); };
  add(sweep(route, s0, s1, 3, [[5.95, 0.12], [-5.95, 0.12], [-5.95, -thick], [5.95, -thick], [5.95, 0.12]].map(p => [p[0], p[1] - 0.2] as [number, number])), mat);
  for (const sd of [-1, 1]) { const f = (P: [number, number][]) => sd > 0 ? P : P.map(p => [-p[0], p[1]] as [number, number]).reverse(); add(sweep(route, s0, s1, 3, f([[5.95, -0.3], [5.95, 0.96], [5.4, 0.96], [5.4, 0.16], [4.45, 0.16], [4.35, 0.12], [4.35, -0.1]])), mat); add(sweep(route, s0, s1, 3, f([[6.08, 0.94], [6.08, 1.08], [5.28, 1.08], [5.28, 0.94], [6.08, 0.94]])), 'ashlar'); add(sweep(route, s0, s1, 3, f([[6.2, -0.5], [6.2, -0.2], [5.9, -0.2]])), 'ashlar'); }
}
export function viaduct(route: Route, s0: number, s1: number, mats: Mats, big: boolean) {
  const G = new THREE.Group(), b = new Build(), o = { x: 0, y: 0, z: 0 }; const mat = big ? 'concrete' : 'stonewall'; deck(route, s0 - 2, s1 + 2, big ? 'concrete' : 'ashlar', mats, big ? 1.1 : 0.9, G);
  const gy = (s: number, l: number) => { route.pos(s, l, o); return o.y; }; const w3 = (s: number, l: number, y: number): [number, number, number] => { const h = route.heading(s); route.pos(s, 0, o); return [o.x + Math.cos(h) * l, y, o.z + Math.sin(h) * l]; };
  const top = (s: number) => route.roadY(s) - (big ? 1.2 : 1.0);
  if (big) {
    // one concrete arch with slender spandrel columns
    const m = (s0 + s1) / 2, hs = (s1 - s0) * 0.36, rise = 34; const yc = route.roadY(m) - 3.4; const ya = (s: number) => yc - rise * Math.pow((s - m) / hs, 2) * 0.92;
    b.flip = true; const N = 40; for (const l0 of [-4.4, 1.6]) for (let i = 0; i < N; i++) { const a = m - hs + 2 * hs * i / N, c = m - hs + 2 * hs * (i + 1) / N; const t = 1.7 + 1.1 * Math.abs(i / N * 2 - 1), l1 = l0 + 2.8; const A = (s: number, l: number, u: number) => w3(s, l, ya(s) + u); b.quad(mat, A(c, l1, 0), A(a, l1, 0), A(a, l1, t), A(c, l1, t)); b.quad(mat, A(a, l0, 0), A(c, l0, 0), A(c, l0, t), A(a, l0, t)); b.quad(mat, A(a, l1, t), A(a, l0, t), A(c, l0, t), A(c, l1, t)); b.quad(mat, A(a, l0, 0), A(a, l1, 0), A(c, l1, 0), A(c, l0, 0)); } b.flip = false;
    for (let s = s0 + 8; s < s1 - 4; s += 11.5) { const inA = Math.abs(s - m) < hs - 2; for (const l of [-3, 3]) { const y0 = inA ? ya(s) + 1.2 : gy(s, l) - 2, y1 = top(s); if (y1 - y0 < 0.8) continue; const p = w3(s, l, y0); b.at(p[0], p[1], p[2], -route.heading(s)); b.box(mat, 0, 0, 0, 1.5, y1 - y0 + 0.4, 0.85, 'tb'); b.pop(); } const p = w3(s, 0, top(s) - 0.7); if (route.roadY(s) - (inA ? ya(s) : gy(s, 0)) > 4) { b.at(p[0], p[1], p[2], -route.heading(s)); b.box(mat, 0, 0, 0, 9, 1.0, 1.1, ''); b.pop(); } }
  } else {
    // stone arches on tall piers
    const n = Math.round((s1 - s0) / 25), sp = (s1 - s0) / n, pw = 2.1, r = sp / 2 - pw, L = 4.9; const K = 12; b.flip = true;
    for (let i = 0; i < n; i++) { const c = s0 + sp * (i + 0.5); const ty = (s: number) => top(s), iy = (u: number) => top(c) - 1.4 - r + Math.sqrt(Math.max(0, r * r - u * u));
      for (let k = 0; k < K; k++) { const a = c + -Math.cos(k / K * Math.PI) * r, e = c - Math.cos((k + 1) / K * Math.PI) * r; for (const sd of [-1, 1]) { const A = w3(a, sd * L, iy(a - c)), B = w3(e, sd * L, iy(e - c)), C = w3(e, sd * L, ty(e)), D = w3(a, sd * L, ty(a)); if (sd > 0) b.flat('stonewall', B, A, D, C, [[e, B[1]], [a, A[1]], [a, D[1]], [e, C[1]]]); else b.flat('stonewall', A, B, C, D, [[a, A[1]], [e, B[1]], [e, C[1]], [a, D[1]]]);
          const R = 0.9, na = [(a - c) / r, Math.sqrt(Math.max(0, 1 - ((a - c) / r) ** 2))], ne = [(e - c) / r, Math.sqrt(Math.max(0, 1 - ((e - c) / r) ** 2))]; const l2 = sd * (L + 0.14); const a2 = w3(a, l2, iy(a - c)), b2 = w3(e, l2, iy(e - c)), c2 = w3(e + ne[0] * R, l2, iy(e - c) + ne[1] * R), d2 = w3(a + na[0] * R, l2, iy(a - c) + na[1] * R); b.tint = [1.2, 1.17, 1.1]; if (sd > 0) b.quad('ashlar', b2, a2, d2, c2); else b.quad('ashlar', a2, b2, c2, d2); b.tint = [1, 1, 1]; }
        const a0 = w3(a, -L - 0.14, iy(a - c)), a1 = w3(a, L + 0.14, iy(a - c)), e0 = w3(e, -L - 0.14, iy(e - c)), e1 = w3(e, L + 0.14, iy(e - c)); b.quad('stonewall', a0, a1, e1, e0); } } b.flip = false;
    for (let i = 0; i <= n; i++) { const s = s0 + sp * i; const yT = top(s), yS = yT - 1.4 - r; let y0 = 1e9; for (const l of [-6, 0, 6]) y0 = Math.min(y0, gy(s, l === 0 ? 5 : l)); y0 -= 3; const h = Math.max(yS - y0, 0.5); route.pos(s, 0, o); b.at(o.x, 0, o.z, -route.heading(s)); const steps = Math.max(1, Math.ceil(h / 9));
      for (let q = 0; q < steps; q++) { const f = q / steps, g = 1 + 0.16 * (1 - f) * Math.min(1, h / 20); b.box('stonewall', 0, y0 + h * f, 0, L * 2 * g, h / steps, pw * 2 * g, 'tb'); if (q) b.box('ashlar', 0, y0 + h * f - 0.2, 0, L * 2 * g + 0.5, 0.35, pw * 2 * g + 0.5, ''); }
      b.box('ashlar', 0, yS - 0.35, 0, L * 2 + 0.6, 0.5, pw * 2 + 0.6, ''); for (const sd of [-1, 1]) { b.box('stonewall', sd * (L + 0.001), yS, 0, 0.02, yT - yS, pw * 2, 'tb'); b.box('ashlar', sd * (L + 0.35), yS + 0.1, 0, 0.7, yT - yS + 0.1, 1.7); } b.pop(); }
  }
  // lamps
  for (let s = s0 + 14, i = 0; s < s1; s += 28, i++) for (const sd of big ? [i % 2 ? 1 : -1] : [-1, 1]) { route.pos(s, 0, o); const h = route.heading(s); b.at(o.x + Math.cos(h) * sd * 5.68, route.roadY(s) + 1.05, o.z + Math.sin(h) * sd * 5.68, -h); lantern(b, 2.6); b.pop(); }
  G.add(b.meshes(mats)); return G;
}
/** Cast-iron street lantern; base at the origin. */
export function lantern(b: Build, h: number) {
  b.tint = [1, 1, 1]; b.lathe('iron', 0, 0, 0, [[0.14, 0], [0.14, 0.12], [0.08, 0.2], [0.06, 0.6], [0.075, 0.66], [0.045, 0.72], [0.035, h], [0.07, h + 0.03], [0.09, h + 0.08], [0.02, h + 0.1]], 8); b.box('iron', 0, h + 0.08, 0, 0.24, 0.03, 0.24, '');
  b.tint = [1, 1, 1]; b.lathe('glow', 0, h + 0.11, 0, [[0.09, 0], [0.16, 0.34]], 4); b.lathe('iron', 0, h + 0.45, 0, [[0.21, 0], [0.18, 0.04], [0.05, 0.18], [0.03, 0.22], [0.035, 0.27], [0, 0.3]], 4);
}
export { HALF, smooth };
