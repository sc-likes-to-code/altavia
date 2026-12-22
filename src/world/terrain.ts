import * as THREE from 'three';
import { fbm, noise, smooth } from '../core/math';
import { std, SSR_GLSL } from '../render/shared';
import { nrm, tex } from '../core/assets';
import { HALF, Route } from './route';

export const CH = 96;                       // chunk length in metres
const LAT = [4.3, 4.62, 5.0, 5.5, 6.2, 7.1, 8.2, 9.6, 11.4, 13.6, 16.4, 20, 24.5, 30, 37, 45, 54];

export async function terrainMaterial() {
  const [r, rn, c, cn, l, ln, g, gn, s, sn] = await Promise.all([tex('tex/rock.webp'), nrm('tex/rock_n.webp'), tex('tex/cliff.webp'), nrm('tex/cliff_n.webp'), tex('tex/leaves.webp'), nrm('tex/leaves_n.webp'), tex('tex/grass.webp'), nrm('tex/grass_n.webp'), tex('tex/mossrock.webp'), nrm('tex/mossrock_n.webp')]);
  return std({ color: 0xffffff, roughness: 0.95, metalness: 0 }, {
    key: 'terrain', uniforms: { tR: { value: r }, tRn: { value: rn }, tC: { value: c }, tCn: { value: cn }, tL: { value: l }, tLn: { value: ln }, tG: { value: g }, tGn: { value: gn }, tS: { value: s }, tSn: { value: sn } },
    vPars: 'attribute vec4 aSplat; varying vec4 vSp; varying vec3 vWN;', vMain: 'vSp = aSplat; vWN = normal;',
    fPars: /* glsl */`uniform sampler2D tR, tRn, tC, tCn, tL, tLn, tG, tGn, tS, tSn; varying vec4 vSp; varying vec3 vWN; vec3 gN; float gR, gFar;
      vec3 un(vec4 t){ vec2 n = t.rg * 2. - 1.; return vec3(n, sqrt(max(.05, 1. - dot(n, n)))); }`,
    color: /* glsl */`{
      vec3 N = normalize(vWN), wp = vWP; float dist = length(wp - cameraPosition); float mac = texture2D(uNoise, wp.xz * .0045).r, mac2 = texture2D(uNoise, wp.xz * .031).g;
      float steep = 1. - N.y; float rock = smoothstep(.24, .42, steep + (mac2 - .5) * .28 + vSp.x * .5); vec2 g = wp.xz * .26;
      // flat ground: leaves near trees, grass in the open, mossy stone between
      vec4 a1 = texture2D(tL, g), a2 = texture2D(tG, g * .8), a3 = texture2D(tS, wp.xz * .14); float gw = clamp(vSp.y + (mac - .5) * 1.6, 0., 1.), sw = smoothstep(.62, .78, mac2 + steep * .7);
      vec3 col = mix(a1.rgb, a2.rgb * vec3(1., 1.02, .85), gw); vec4 n1 = mix(texture2D(tLn, g), texture2D(tGn, g * .8), gw); col = mix(col, a3.rgb * .9, sw); n1 = mix(n1, texture2D(tSn, wp.xz * .14), sw);
      vec3 nw = un(n1); vec3 wn = normalize(vec3(N.x + nw.x * .9, N.y, N.z - nw.y * .9)); float ro = n1.b;
      if (rock > .01) {
        vec3 w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z; vec2 ux = wp.zy * vec2(.11), uz = wp.xy * vec2(.11), uy = wp.xz * .1;
        vec3 cx = texture2D(tC, ux).rgb, cz = texture2D(tC, uz).rgb, cy = texture2D(tR, uy).rgb; vec4 mx = texture2D(tCn, ux), mz = texture2D(tCn, uz), my = texture2D(tRn, uy);
        vec3 rc = cx * w.x + cz * w.z + cy * w.y; rc *= .75 + .6 * texture2D(uNoise, wp.xz * .02 + wp.y * .013).g; rc = mix(rc, rc * vec3(1.1, 1., .86), mac);
        vec3 rx = un(mx), rz = un(mz), ry = un(my); vec3 rn = normalize(N + vec3(0., rx.y, rx.x) * w.x * 1.1 + vec3(rz.x, rz.y, 0.) * w.z * 1.1 + vec3(ry.x, 0., ry.y) * w.y);
        float moss = smoothstep(.45, .8, rn.y * .7 + mac2 * .6) * .75; rc = mix(rc, a3.rgb * vec3(.62, .72, .4), moss);
        col = mix(col, rc, rock); wn = normalize(mix(wn, rn, rock)); ro = mix(ro, mx.b * w.x + mz.b * w.z + my.b * w.y, rock);
      }
      // distant slopes read as forest canopy
      float far = smoothstep(110., 420., dist) * vSp.z * (1. - smoothstep(.5, .75, steep)); float tn = texture2D(uNoise, wp.xz * .021).b, tn2 = texture2D(uNoise, wp.xz * .0065).g;
      vec3 can = mix(vec3(.035, .055, .022), vec3(.085, .10, .035), tn); can = mix(can, vec3(.16, .115, .03), smoothstep(.56, .72, tn2) * .7); vec3 cl = texture2D(uNoise, wp.xz * .047 + wp.y * .03).rgb, cl2 = texture2D(uNoise, wp.zx * .118 + wp.y * .07).rgb; can *= .35 + .9 * cl.b * (.55 + .9 * cl2.g); col = mix(col, can, far); gFar = smoothstep(110., 420., dist); wn = normalize(mix(wn, N + vec3(cl.r + cl2.r - 1., .15, cl.g + cl2.b - 1.) * 1.5, far));
      col = mix(col, col * vec3(.72, .98, .55), .55 * gw * (1. - rock)); col *= .78 + .5 * mac; float road = vSp.w; col = mix(col, col * vec3(.72, .68, .62), road);
      float wet = uWet * (1. - rock * .4); col *= 1. - .38 * wet; ro = mix(ro, ro * .62, wet); ro = mix(ro, .97, gFar);
      { float ln = mix(620., 322., uSnow) + (mac - .5) * 60. + (mac2 - .5) * 34.; float sn = smoothstep(ln, ln + 46., wp.y) * smoothstep(.62, .34, steep + (mac2 - .5) * .12); sn = max(sn * .97, 0.); col = mix(col, vec3(.70, .76, .86) * (.9 + .2 * mac2), sn); ro = mix(ro, .62, sn); wn = normalize(mix(wn, N, sn * .7)); }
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
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = d < 60; m.matrixAutoUpdate = false; grp.add(m);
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
