import * as THREE from 'three';
import { fbm, noise, smooth } from '../core/math';
import { std, SSR_GLSL } from '../render/shared';
import { nrm, tex } from '../core/assets';
import { HALF, Route } from './route';

export const CH = 96;                       // chunk length in metres
const LAT = [4.3, 4.62, 5.0, 5.5, 6.2, 7.1, 8.2, 9.6, 11.4, 13.6, 16.4, 20, 24.5, 30, 37, 45, 54];

/** How far out rock gets its finest layer, in metres; set by the quality level. */
export const DETAIL = { value: 90 };
/** Lays textures on a surface from its two most suitable sides, so nothing smears on a slope. `pick` reads a colour, `tilt` a normal map (xyz = push, w = roughness). */
const PROJECT = /* glsl */`uniform float uDet; vec2 hzP; vec4 haze(float k){ return texture2D(uNoise, hzP * k); } vec3 pjP, pjX, pjY; int pjA, pjB; float pjW;
      vec2 side(vec3 p, int a){ return a == 0 ? p.zy : a == 2 ? p.xy : p.xz; }
      void project(vec3 p, vec3 n){ pjP = p; pjX = dFdx(p); pjY = dFdy(p); vec3 a = abs(n); a.y *= 1.08; pjA = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2; int l = a.x < a.y && a.x < a.z ? 0 : a.y < a.z ? 1 : 2; pjB = 3 - pjA - l; if (pjA == l) pjB = (pjA + 1) % 3; vec2 w = max(vec2(a[pjA], a[pjB]) - .5, vec2(.001, 0.)); w = w * w; float k = w.y / (w.x + w.y), lo = uDet < 60. ? .36 : .14; pjW = uDet < 1. ? 0. : clamp((k - lo) * .5 / (.5 - lo), 0., 1.); }
      vec4 pick(sampler2D t, float k){ vec4 c = textureGrad(t, side(pjP, pjA) * k, side(pjX, pjA) * k, side(pjY, pjA) * k); if (pjW > .01) c = mix(c, textureGrad(t, side(pjP, pjB) * k + .37, side(pjX, pjB) * k, side(pjY, pjB) * k), pjW); return c; }
      // the cliff scan has an upright grain: right on a face, wrong on top of one, so tops take a second scan
      vec4 grain(sampler2D t, sampler2D top, float k, int a){ return a == 1 ? textureGrad(top, side(pjP, 1) * k, side(pjX, 1) * k, side(pjY, 1) * k) : textureGrad(t, side(pjP, a) * k, side(pjX, a) * k, side(pjY, a) * k); }
      vec4 pick2(sampler2D t, sampler2D top, float k){ vec4 c = grain(t, top, k, pjA); if (pjW > .01) c = mix(c, grain(t, top, k, pjB), pjW); return c; }
      vec3 push(vec2 n, int a){ n = n * 2. - 1.; return a == 0 ? vec3(0., n.y, n.x) : a == 2 ? vec3(n.x, n.y, 0.) : vec3(n.x, 0., n.y); }
      vec4 tilt(sampler2D t, float k){ vec4 c = textureGrad(t, side(pjP, pjA) * k, side(pjX, pjA) * k, side(pjY, pjA) * k); c = vec4(push(c.rg, pjA), c.b); if (pjW > .01) { vec4 d = textureGrad(t, side(pjP, pjB) * k + .37, side(pjX, pjB) * k, side(pjY, pjB) * k); c = mix(c, vec4(push(d.rg, pjB), d.b), pjW); } return c; }
      vec4 tilt2(sampler2D t, sampler2D top, float k){ vec4 c = grain(t, top, k, pjA); c = vec4(push(c.rg, pjA), c.b); if (pjW > .01) { vec4 d = grain(t, top, k, pjB); c = mix(c, vec4(push(d.rg, pjB), d.b), pjW); } return c; }`;

export async function terrainMaterial() {
  const [r, rn, c, cn, l, ln, g, gn, s, sn, v, vn] = await Promise.all([tex('tex/rock.webp'), nrm('tex/rock_n.webp'), tex('tex/cliff.webp'), nrm('tex/cliff_n.webp'), tex('tex/leaves.webp'), nrm('tex/leaves_n.webp'), tex('tex/grass.webp'), nrm('tex/grass_n.webp'), tex('tex/mossrock.webp'), nrm('tex/mossrock_n.webp'), tex('tex/gravel.webp', { aniso: 8 }), nrm('tex/gravel_n.webp')]);
  return std({ color: 0xffffff, roughness: 0.95, metalness: 0 }, {
    key: 'terrain', uniforms: { tR: { value: r }, tRn: { value: rn }, tC: { value: c }, tCn: { value: cn }, tL: { value: l }, tLn: { value: ln }, tG: { value: g }, tGn: { value: gn }, tS: { value: s }, tSn: { value: sn }, tV: { value: v }, tVn: { value: vn }, uDet: DETAIL },
    vPars: 'attribute vec4 aSplat; varying vec4 vSp; varying vec3 vWN;', vMain: 'vSp = aSplat; vWN = normal;',
    fPars: /* glsl */`uniform sampler2D tR, tRn, tC, tCn, tL, tLn, tG, tGn, tS, tSn, tV, tVn; varying vec4 vSp; varying vec3 vWN; vec3 gN; float gR, gFar; ${PROJECT}`,
    color: /* glsl */`{
      vec3 N = normalize(vWN), wp = vWP; float dist = length(wp - cameraPosition); project(wp, N); hzP = wp.xz + wp.y * vec2(.71, .53); float mac = haze(.0045).r, mac2 = haze(.031).g, mac3 = haze(.21).g;
      float steep = 1. - N.y; float rock = smoothstep(.24, .42, steep + (mac2 - .5) * .34 + (mac3 - .5) * .16 + vSp.x * .5); vec3 col = vec3(0.), wn = N; float ro = .9, snowy = 0., far = smoothstep(110., 420., dist) * vSp.z * (1. - smoothstep(.5, .75, steep)); bool near_ = dist < uDet, lite = uDet < 1.;
      // flat ground: leaves near trees, grass in the open, mossy stone between, gravel along the road
      float gw = clamp(vSp.y + (mac - .5) * 1.6 + (mac3 - .5) * .5, 0., 1.), sw = smoothstep(.62, .78, mac2 + steep * .7 + (mac3 - .5) * .2), vw = smoothstep(.42, .8, vSp.w + (mac3 - .5) * .7 + (mac2 - .5) * .5);
      if (rock < .99 && far < .97) {
        vec3 a2 = pick(tG, .23).rgb; col = mix(pick(tL, .27).rgb, a2 * vec3(1., 1.02, .85), gw); vec4 n1 = lite ? tilt(tLn, .27) : mix(tilt(tLn, .27), tilt(tGn, .23), gw); col = mix(col, col * vec3(.76, .98, .62), .5 * gw);
        if (sw > .03) { col = mix(col, pick(tS, .15).rgb * .95, sw); if (!lite) n1 = mix(n1, tilt(tSn, .15), sw); }
        if (vw > .03) { col = mix(col, pick(tV, .42).rgb * .8, vw); if (!lite) n1 = mix(n1, tilt(tVn, .42), vw); }
        if (dist < 34. && !lite) { float k = 1. - smoothstep(12., 34., dist); vec3 f = pick(tG, .97).rgb; col *= mix(1., clamp(dot(f, vec3(.33)) * 13., .5, 1.7), k * .6); }
        wn = normalize(N + n1.xyz * 1.15); ro = n1.w;
      }
      if (rock > .01 && far < .97) {
        // two sizes of the same scan, so neither the tiling nor the blur shows
        vec3 big = lite ? vec3(.133) : pick2(tC, tR, .034).rgb, mid = pick2(tC, tR, .127).rgb, fine = vec3(.152); vec4 nb = lite ? vec4(0.) : tilt2(tCn, tRn, .034), nm = tilt2(tCn, tRn, .127), nf = vec4(0., 0., 0., nm.w); if (near_) { float k = smoothstep(uDet, uDet * .6, dist); fine = mix(fine, pick(tR, .41).rgb, k); nf = mix(nf, tilt(tRn, .41), k); }
        vec3 rc = mid * clamp(big * 7.5, .45, 1.5); rc = mix(rc, fine * .9, .35); rc *= mix(1., clamp(dot(fine, vec3(.33)) * 6.6, .5, 1.6), .55); rc *= .72 + .62 * mac2; rc *= mix(vec3(.93, .98, 1.06), vec3(1.16, 1.02, .84), mac);
        vec3 rn = normalize(N + nb.xyz * 1.5 + nm.xyz * 1.05 + nf.xyz * .7); snowy = rn.y - N.y;
        float lichen = smoothstep(.55, .72, mac3 + (mac2 - .5) * .7); rc = mix(rc, vec3(.20, .195, .13) * (.6 + fine.g * 2.6), lichen * .38);
        float moss = smoothstep(.42, .72, rn.y * .72 + mac2 * .5 + (mac3 - .5) * .35) * .85; if (moss > .02) rc = mix(rc, (lite ? vec3(.16, .15, .09) : pick(tS, .15).rgb) * vec3(.66, .78, .42), moss);
        col = mix(col, rc, rock); wn = normalize(mix(wn, rn, rock)); ro = mix(ro, nm.w * .6 + nf.w * .4, rock);
      }
      // distant slopes read as forest canopy
      float tn = haze(.021).b, tn2 = texture2D(uNoise, wp.xz * .0065).g;
      vec3 can = mix(vec3(.035, .055, .022), vec3(.085, .10, .035), tn); can = mix(can, vec3(.16, .115, .03), smoothstep(.56, .72, tn2) * .7); vec3 cl = texture2D(uNoise, wp.xz * .047 + wp.y * .03).rgb, cl2 = texture2D(uNoise, wp.zx * .118 + wp.y * .07).rgb; can *= .35 + .9 * cl.b * (.55 + .9 * cl2.g); vec4 m1 = haze(.0021), m2 = haze(.0058);
      { float open_ = smoothstep(.60, .70, m2.r + (tn - .5) * .16) * smoothstep(.62, .35, steep); can = mix(can, vec3(.105, .125, .04) * (.75 + .5 * tn2), open_ * .8); can *= .62 + .8 * m1.g; } col = mix(col, can, far); gFar = smoothstep(110., 420., dist); wn = normalize(mix(wn, N + vec3(cl.r + cl2.r - 1., .15, cl.g + cl2.b - 1.) * 1.3 + (vec3(m1.r, .5, m1.g) - .5) * 1.7 + (vec3(m2.g, .5, m2.r) - .5) * 1.5, far));
      col *= .8 + .48 * mac; col = mix(col, col * vec3(.8, .77, .72), vSp.w * (1. - vw * .6));
      float wet = uWet * (1. - rock * .4); col *= 1. - .38 * wet; ro = mix(ro, ro * .62, wet); ro = mix(ro, .97, gFar);
      { float ln = mix(620., 322., uSnow) + (mac - .5) * 60. + (mac2 - .5) * 34. + (mac3 - .5) * 22.; float sn = smoothstep(ln, ln + 46., wp.y) * smoothstep(.60, .40, steep + (mac2 - .5) * .3 + (mac3 - .5) * .22 - snowy * .75); sn = max(sn * .97, 0.); col = mix(col, vec3(.70, .76, .86) * (.9 + .2 * mac2), sn); ro = mix(ro, .62, sn); wn = normalize(mix(wn, N, sn * .7)); }
      diffuseColor.rgb = col; gN = wn; gR = ro; }`,
    rough: 'roughnessFactor = clamp(gR, .2, 1.);', normal: 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);', ibl: 'radiance *= 1. - .85 * gFar;', out: 'outgoingLight -= reflectedLight.directSpecular * gFar * .92;',
  });
}

/** Strip of land either side of the road for one chunk, in road coordinates. */
export function corridor(route: Route, s0: number, s1: number, side: number): THREE.BufferGeometry | null {
  const rows = Math.round((s1 - s0) / 3) + 1, cols = LAT.length; const P = new Float32Array(rows * cols * 3), S = new Float32Array(rows * cols * 4); const o = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < rows; i++) {
    const s = s0 + (s1 - s0) * i / (rows - 1); const k = route.curv(s) * side; const tr = side > 0 ? route.e('treeR', s) : route.e('treeL', s), fl = route.e('flat', s);
    const br = route.onBridge(s);
    for (let j = 0; j < cols; j++) {
      let l = LAT[j]; if (k > 0.004) l = Math.min(l, 0.72 / k); l *= side; route.pos(s, l, o); if (br && j < 6) { const f = j / 6 * 7.1; route.pos(s, side * 7.1, o); const y = o.y; route.pos(s, side * f, o); o.y = y; } const q = i * cols + j; const a = Math.abs(l);
      if (route.inside('tunnel', s)) o.y += route.tunnelHill(s, l);
      if (j === cols - 1) o.y -= 1.6;
      P[q * 3] = o.x; P[q * 3 + 1] = o.y; P[q * 3 + 2] = o.z;
      S[q * 4] = 0; S[q * 4 + 1] = Math.min(1, 0.35 + 0.9 * noise(o.x / 34, o.z / 34) + (tr < 0.4 ? 0.5 : 0) + fl * 0.6); S[q * 4 + 2] = 1; S[q * 4 + 3] = 1 - smooth(4.4, 7, a);
    }
  }
  const I: number[] = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1; if (side > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aSplat', new THREE.BufferAttribute(S, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/** Static quadtree-like terrain beyond the corridor. Runs in slices so loading stays responsive. */
export async function farTerrain(route: Route, mat: THREE.Material, scale: number, tick: () => Promise<void>) {
  const grp = new THREE.Group(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < route.n; i += 4) { x0 = Math.min(x0, route.x[i]); x1 = Math.max(x1, route.x[i]); z0 = Math.min(z0, route.z[i]); z1 = Math.max(z1, route.z[i]); }
  const M = 3000, T = 512; x0 = Math.floor((x0 - M) / T) * T; z0 = Math.floor((z0 - M) / T) * T; x1 += M; z1 += M; let last = performance.now();
  const cs: [number, number][] = []; for (let i = 0; i < route.n; i += 12) cs.push([route.x[i], route.z[i]]);
  for (let tx = x0; tx < x1; tx += T) for (let tz = z0; tz < z1; tz += T) {
    let d = 1e9; for (const [a, b] of cs) { const dx = Math.max(tx - a, 0, a - tx - T), dz = Math.max(tz - b, 0, b - tz - T); d = Math.min(d, dx * dx + dz * dz); } d = Math.sqrt(d); if (d > M) continue;
    const cell = d < 60 ? 10.24 * (scale > 0.8 ? 1 : 1.6) : d < 500 ? 21.333 : d < 1300 ? 42.667 : 85.333; const n = Math.round(T / cell), w = n + 3, st = T / n;
    route.focus(tx + T / 2, tz + T / 2, 1900); const P = new Float32Array(w * w * 3), S = new Float32Array(w * w * 4), L = new Float32Array(w * w); let low = true;
    for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) {
      const q = i * w + j; const ii = Math.min(Math.max(i - 1, 0), n), jj = Math.min(Math.max(j - 1, 0), n), x = tx + ii * st, z = tz + jj * st; const skirt = ii !== i - 1 || jj !== j - 1;
      let y = route.far(x, z); const inf = route.lastInfo(); const al = Math.abs(inf.l); L[q] = al; if (al < 56) y -= 1.1;
      if (y > -8) low = false; if (skirt) y -= st * 0.6 + 3;
      P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; const sl = inf.s; const t = inf.l > 0 ? route.e('treeR', sl) : route.e('treeL', sl); void t;
      S[q * 4] = 0; S[q * 4 + 1] = 0.4 + 0.8 * fbm(x / 90, z / 90, 2); S[q * 4 + 2] = 1 - smooth(420, 620, y); S[q * 4 + 3] = 0;
    }
    if (low) continue; const I: number[] = [];
    for (let i = 0; i < w - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, e = c + 1; if (Math.max(L[a], L[b], L[c], L[e]) < 50 && L[a] + L[b] + L[c] + L[e] < 150) continue; I.push(a, b, c, b, e, c); }
    if (!I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aSplat', new THREE.BufferAttribute(S, 4)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = d < 60; m.renderOrder = 1; m.matrixAutoUpdate = false; grp.add(m);
    if (performance.now() - last > 40) { await tick(); last = performance.now(); }
  }
  return grp;
}

export async function waterMesh(size = 14000) {
  const wn = await nrm('tex/water_n.webp', { aniso: 8 });
  const m = std({ color: 0x0b2a30, roughness: 0.08, metalness: 0 }, {
    key: 'water', uniforms: { tW: { value: wn } },
    fPars: `uniform sampler2D tW; vec3 gW; ${SSR_GLSL}`,
    color: /* glsl */`{ vec2 p = vWP.xz; float d = length(vWP - cameraPosition); vec2 a = texture2D(tW, p * .045 + uTime * vec2(.012, .008)).rg - .5, b = texture2D(tW, p.yx * .017 - uTime * vec2(.006, .009)).rg - .5, c = texture2D(tW, p * .0035 + uTime * .0016).rg - .5, e = texture2D(tW, p * .16 + uTime * vec2(-.03, .02)).rg - .5;
      float f1 = 1. - smoothstep(40., 400., d), f2 = 1. - smoothstep(300., 2500., d); float chop = .55 + .9 * texture2D(uNoise, p * .0007 + uTime * .0004).r;
      vec2 n = (a * f1 * 1.1 + e * f1 * f1 * .6 + b * f2 * 1. + c * .8) * chop * .42; gW = normalize(vec3(n.x, 1., n.y)); }`,
    rough: 'roughnessFactor = .07 + .16 * smoothstep(100., 3000., length(vWP - cameraPosition));', normal: 'normal = normalize((viewMatrix * vec4(gW, 0.)).xyz);',
    ibl: /* glsl */`{ vec3 V = normalize(vWP - cameraPosition); vec3 R = reflect(V, gW); R.y = abs(R.y); vec4 h = ssr(vWP, R, .15, 260.); radiance = mix(radiance * vec3(.62, .74, .78), h.rgb, h.a); }`,
    out: 'outgoingLight += vec3(.014, .062, .066) * (uSunCol * .8 + .35) * (1. - pow(1. - max(dot(normalize(cameraPosition - vWP), vec3(0., 1., 0.)), 0.), 3.));',
  });
  const g = new THREE.PlaneGeometry(size, size, 8, 8); g.rotateX(-Math.PI / 2); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh;
}
export { HALF };
