import * as THREE from 'three';
import { smooth } from '../core/math';
import { nrm, tex } from '../core/assets';
import { SSR_GLSL, std } from '../render/shared';
import { HALF, Route } from './route';

export async function roadMaterial() {
  const [a, an] = await Promise.all([tex('tex/asphalt.webp', { aniso: 12 }), nrm('tex/asphalt_n.webp', { aniso: 8 })]);
  return std({ color: 0xffffff, roughness: 0.9, metalness: 0 }, {
    key: 'road', uniforms: { tA: { value: a }, tAn: { value: an } },
    vPars: 'attribute vec4 aRoad; varying vec4 vR; varying vec3 vWN;', vMain: 'vR = aRoad; vWN = normal;',
    fPars: /* glsl */`uniform sampler2D tA, tAn; varying vec4 vR; varying vec3 vWN; vec3 gN; float gR, gPud; vec3 gEm; ${SSR_GLSL}`,
    // vR: x lateral metres, y distance along road, z indoor (tunnel), w open sky 0..1
    color: /* glsl */`{
      float l = vR.x, s = vR.y; vec2 uv = vec2(l, s) * .235; float dist = length(vWP - cameraPosition);
      vec4 nz = texture2D(uNoise, vec2(l * .045, s * .011)), nz2 = texture2D(uNoise, vec2(l * .19, s * .13)), nz3 = texture2D(uNoise, vec2(l, s) * .024);
      vec3 c = texture2D(tA, uv).rgb; vec4 nr = texture2D(tAn, uv); vec3 c2 = texture2D(tA, uv.yx * .37 + .31).rgb; c = mix(c, c2, .35);
      c = c * .80 + .012; c *= .74 + .52 * nz.r; c *= mix(vec3(1.06, 1.01, .95), vec3(.96, 1., 1.05), nz3.g);
      // polished wheel tracks, dark centre strip
      float al = abs(l), lc = abs(al - 1.85), tr = exp(-pow((lc - .75) / .34, 2.)); c *= 1. + .13 * tr; c *= 1. - .16 * exp(-lc * lc * 5.) * nz2.g;
      // resurfaced patches with sealed joints
      vec2 pc = vec2(floor((l + 4.3) / 2.15), floor(s / 23.)); float pr = fract(sin(dot(pc, vec2(12.98, 78.23))) * 43758.5); if (pr > .86) { vec2 f = vec2(fract((l + 4.3) / 2.15), fract(s / 23.)); float e = min(min(f.x, 1. - f.x) * 2.15, min(f.y, 1. - f.y) * 23. - 3.); c *= mix(1., .74, smoothstep(0., .03, e)); c *= 1. - .5 * smoothstep(.05, .015, abs(e)); }
      float ro = .55 + .42 * nr.b; vec2 bump = (nr.rg * 2. - 1.) * (1. - smoothstep(25., 90., dist));
      // grime and leaf litter gathering at the edges
      float ed = smoothstep(3.55, 4.3, al + (nz2.g - .5) * .5); c = mix(c, vec3(.062, .052, .036) * (.6 + nz2.r), ed * .55 * (1. - vR.z));
      // markings, worn by traffic and time
      float px = fwidth(l) * .8, ps = fwidth(s); float wear = smoothstep(.16, .42, nz2.r * .7 + nz2.g * .5 + (texture2D(tA, uv * 1.7).g - .12) * .8); float edge = smoothstep(.062 + px, .062 - px * .3, abs(al - 3.62));
      float dash = smoothstep(.06 + px, .06 - px * .3, abs(l)) * smoothstep(0., .04 + ps, 2.25 - abs(mod(s, 9.) - 4.5)); float mk = max(edge, dash) * mix(.55, 1., wear);
      c = mix(c, vec3(.62, .61, .57) * (.82 + .25 * nz2.r), mk * .92); ro = mix(ro, .55, mk);
      // water: thin film everywhere when wet, standing puddles in the dips
      float low = nz.g * .62 + nz3.r * .38 + .10 * tr + .07 * smoothstep(2.6, 4.2, al) - .02; float lvl = uWet * (1. - vR.z); float pud = smoothstep(.0, .05, low - mix(1.05, .47, lvl)) * smoothstep(.02, .2, lvl);
      float film = lvl * (1. - .35 * tr); c *= 1. - .48 * max(film, pud); ro = mix(ro, .36, film * .8); ro = mix(ro, .035, pud); bump *= 1. - pud * .985; bump *= 1. - .35 * film;
      // rain landing: small rings, a few centimetres wide, that open and fade within half a second
      if (uRain > .01 && dist < 24.) { vec2 rip = vec2(0.); for (int k = 0; k < 2; k++) { vec2 g = vWP.xz * (k == 0 ? 6.5 : 10.) + float(k) * 7.3; vec2 id = floor(g), f = fract(g) - .5; vec3 h = fract(sin(vec3(dot(id, vec2(41.3, 289.1)), dot(id, vec2(127.1, 31.7)), dot(id, vec2(74.7, 157.3)))) * 4375.5453); float cl = uTime * (1.5 + h.x) + h.y * 9., t = fract(cl); vec2 o = f - (fract(h.xz * 7. + floor(cl) * .618) - .5) * .5; float r = length(o); rip += o / (r + 1e-3) * sin((r - t * .30) * 44.) * exp(-pow((r - t * .30) * 15., 2.)) * (1. - t) * (1. - t) * smoothstep(.5, .32, r); } bump += rip * uRain * max(pud, film * .55) * smoothstep(24., 5., dist) * .75; }
      vec3 N = normalize(vWN); vec3 T = normalize(cross(N, vec3(0., 0., 1.))); vec3 B = cross(N, T); gN = normalize(N + (T * bump.x - B * bump.y) * .75); gR = ro; gPud = max(pud, film * .45); gEm = vec3(0.);
      diffuseColor.rgb = c; }`,
    rough: 'roughnessFactor = clamp(gR, .03, 1.);', normal: 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);',
    ibl: /* glsl */`{ radiance = mix(radiance, min(radiance, uFogCol * 2.), uRain); float sky = mix(1., .06, vR.z); irradiance *= mix(sky, sky * vR.w, .6); radiance *= mix(sky * vR.w, sky, .25);
      if (gPud > .04) { vec3 V = normalize(vWP - cameraPosition), R = reflect(V, normalize(mix(vWN, gN, .4))); vec4 h = ssr(vWP + vWN * .02, R, gR, 90.); radiance = mix(radiance, h.rgb, h.a * smoothstep(.04, .3, gPud)); } }`,
    out: '{ vec3 g = reflectedLight.directSpecular; float k = 1.1 * max(g.r, max(g.g, g.b)); outgoingLight -= g * k / (1. + k); } if (vR.z > .01) outgoingLight += diffuseColor.rgb * vec3(1., .74, .46) * vR.z * (.55 + .5 * pow(.5 + .5 * cos(vR.y * 6.2832 / 12.), 3.));', indoor: 'vR.z * .8',
  });
}

export function roadChunk(route: Route, s0: number, s1: number) {
  const L = [-HALF, -3.9, -3.2, -1.85, 0, 1.85, 3.2, 3.9, HALF], n = Math.round((s1 - s0) / 2), P: number[] = [], A: number[] = [], I: number[] = []; const o = { x: 0, y: 0, z: 0 };
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; const t = indoor(route, s), op = 1 - 0.62 * route.e('canopy', s); for (const l of L) { route.pos(s, l, o); P.push(o.x, o.y + 0.004, o.z); A.push(l, s, t, op); } }
  const w = L.length; for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function indoor(route: Route, s: number) { for (const b of route.built) if (b.kind === 'tunnel' && s > b.s0 - 4 && s < b.s1 + 4) return smooth(b.s0 - 1, b.s0 + 16, s) * (1 - smooth(b.s1 - 16, b.s1 + 1, s)); return 0; }

/** Sweeps a 2D profile (lateral, height) along the road. uv.x runs round the profile in metres, uv.y along the road. */
export function sweep(route: Route, s0: number, s1: number, step: number, prof: [number, number][], opt: { flat?: boolean; close?: boolean; yOff?: (s: number) => number; attr?: (s: number) => number; absolute?: boolean } = {}) {
  const P: number[] = [], UV: number[] = [], I: number[] = [], A: number[] = [], n = Math.max(1, Math.round((s1 - s0) / step)); const pts = opt.close ? [...prof, prof[0]] : prof; const o = { x: 0, y: 0, z: 0 };
  /* courses of stone lie along the wall; counted from a round hundred so far-off numbers stay exact */ const s00 = Math.floor(s0 / 100) * 100, dup = opt.flat !== false; const cols: [number, number, number][] = []; let u = 0;
  pts.forEach((p, i) => { if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); cols.push([p[0], p[1], u]); if (dup && i > 0 && i < pts.length - 1) cols.push([p[0], p[1], u]); });
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n, h = route.heading(s), y = route.roadY(s) + (opt.yOff ? opt.yOff(s) : 0); route.pos(s, 0, o); const cx = o.x, cz = o.z, bk = route.bank[Math.round(Math.min(Math.max(s / 2, 0), route.n - 1))];
    for (const c of cols) { P.push(cx + Math.cos(h) * c[0], y + c[1] + (opt.absolute ? 0 : Math.max(-6, Math.min(6, c[0])) * bk), cz + Math.sin(h) * c[0]); if (opt.attr) UV.push(c[2], s); else UV.push(s - s00, -c[2]); if (opt.attr) A.push(opt.attr(s)); }
  }
  const w = cols.length; for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j += dup ? 2 : 1) { const a = i * w + j; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); if (opt.attr) g.setAttribute('aIn', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}
