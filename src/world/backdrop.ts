import * as THREE from 'three';
import { fbm, noise, ridged, rng, smooth, TAU } from '../core/math';
import { std, U } from '../render/shared';
import { Build } from './build';
import { Route } from './route';
import { Mats } from './structures';

/** Ring of high mountains around the whole route, drawn behind everything. */
export function mountains(cx: number, cz: number) {
  const A = 420, R = 46, r0 = 3600, r1 = 17000; const P = new Float32Array(A * R * 3), I: number[] = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) {
    const a = i / A * TAU, t = j / (R - 1), rad = r0 + (r1 - r0) * Math.pow(t, 1.35), x = Math.cos(a) * rad, z = Math.sin(a) * rad, q = j * A + i;
    const range = 0.62 + 0.55 * fbm(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7, 3); const wx = x + 900 * noise(x / 2600, z / 2600), wz = z + 900 * noise(x / 2600 + 9, z / 2600 + 4);
    const h = smooth(0, 0.34, t) * range * (520 + 2900 * Math.pow(ridged(wx / 4300, wz / 4300, 6) * 0.98, 2.1) * (0.35 + 0.65 * smooth(0.05, 0.6, t))) + 260 * fbm(x / 1100, z / 1100, 4) * smooth(0, 0.2, t) - 60 * (1 - t);
    P[q * 3] = x; P[q * 3 + 1] = h; P[q * 3 + 2] = z; if (j < R - 1) { const n = (i + 1) % A, b = j * A + n, c = q + A, d = c - i + n; I.push(q, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({ uniforms: { uSunDir: U.uSunDir, uSunCol: U.uSunCol, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogDen: U.uFogDen, uNoise: U.uNoise, uSnow: U.uSnow },
    vertexShader: 'varying vec3 vN, vP, vW; void main(){ vN = normal; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vN, vP, vW; uniform vec3 uSunDir, uSunCol, uFogCol, uFogSun; uniform float uFogDen, uSnow; uniform sampler2D uNoise;
      void main(){ vec3 n = normalize(vN); vec2 p = vP.xz; float a = texture2D(uNoise, p * .00021 + vP.y * .0002).g, b = texture2D(uNoise, p * .0011 + vP.y * .0009).g, c = texture2D(uNoise, vec2(p.x + p.y, vP.y * 2.) * .0016).b;
        float e = texture2D(uNoise, p * .0052 + vP.y * .004).g, g2 = texture2D(uNoise, p.yx * .019).r; n = normalize(n + (vec3(b, a, c) - .5) * vec3(1.5, .3, 1.5) + (vec3(e, .5, g2) - .5) * vec3(.9, 0., .9)); float h = vP.y + (a - .5) * 700. + (b - .5) * 260.; float st = 1. - n.y;
        vec3 forest = mix(vec3(.020, .034, .020), vec3(.050, .055, .024), b) * (.45 + 1.1 * e * (.5 + g2)), rock = mix(vec3(.10, .098, .10), vec3(.19, .175, .16), c); forest = mix(forest, vec3(.10, .055, .018) * (.5 + e), smoothstep(.56, .74, c) * .45 * (1. - uSnow)); vec3 col = mix(forest, vec3(.07, .075, .04) * (.6 + .8 * e), smoothstep(650., 1000., h + (e - .5) * 260.)); col = mix(col, rock, max(smoothstep(850., 1350., h), smoothstep(.42, .62, st)));
        float snow = smoothstep(1350. - 830. * uSnow, 1900. - 980. * uSnow, h + n.z * 120.) * smoothstep(.72, .42, st); col = mix(col, vec3(.74, .79, .88), snow);
        float d = max(dot(n, uSunDir), 0.); vec3 amb = mix(uFogCol, vec3(.35, .5, .8) * dot(uFogCol, vec3(.33)) * 2., .5) * .75; vec3 o = col * (uSunCol * d * 2.7 + amb * (.65 + .35 * n.y));
        vec3 v = normalize(vW - cameraPosition); float L = length(vW - cameraPosition); float s = max(dot(v, uSunDir), 0.); vec3 f = mix(uFogCol, uFogSun, .75 * pow(s, 6.) + .25 * s * s * s); f *= .78; float od = L * (.000034 + uFogDen * .19) * mix(1.25, .45, smoothstep(0., 2400., vP.y)); o = mix(o, f, 1. - exp(-od));
        gl_FragColor = vec4(o, 1.); }` });
  const m = new THREE.Mesh(g, mat); m.position.set(cx, 0, cz); m.frustumCulled = false; return m;
}

/** Island with a small castle, boats and jetties: things to look at across the water. */
export function lakeLife(route: Route, mats: Mats, from = 0, span = 2300, castle = true) {
  const G = new THREE.Group(), r = rng(77 + from), o = { x: 0, y: 0, z: 0 }; const boats: THREE.Object3D[] = [];
  route.pos(900, 0, o); const h = route.heading(900); const ix = o.x + Math.sin(h) * 420 - Math.cos(h) * 330, iz = o.z - Math.cos(h) * 420 - Math.sin(h) * 330;
  // island
  if (castle) { const N = 40, M = 14, P: number[] = [], I: number[] = [], S: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = i / N * TAU, t = j / M, R = 62 * (1 + 0.28 * noise(Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4)) * t; const x = Math.cos(a) * R * 1.5, z = Math.sin(a) * R; const y = 13 * Math.pow(Math.max(0, 1 - t), 0.55) - 3.2 * smooth(0.7, 1, t) + 2.4 * fbm(x / 14, z / 14, 3) * (1 - smooth(0.0, 0.3, 1 - t) * 0); P.push(x, y, z); S.push(0, 0.6, 1, 0); if (j < M && i < N) { const q = j * (N + 1) + i; I.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSplat', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I); g.computeVertexNormals(); const land = new THREE.Mesh(g, mats.terrain); land.position.set(ix, 0, iz); G.add(land);
  const b = new Build(); b.at(ix, 0, iz, 0.5); const cren = (x: number, y: number, z: number, w: number, d: number) => { for (let k = 0; k < Math.round(w / 1.6); k++) for (const s of [-1, 1]) b.box('stonewall', x - w / 2 + 0.6 + k * 1.6, y, z + s * (d / 2 - 0.25), 0.85, 0.95, 0.5); for (let k = 0; k < Math.round(d / 1.6); k++) for (const s of [-1, 1]) b.box('stonewall', x + s * (w / 2 - 0.25), y, z - d / 2 + 0.6 + k * 1.6, 0.5, 0.95, 0.85); };
  const block = (x: number, z: number, w: number, d: number, y0: number, h2: number) => { b.tint = [1.1, 1.04, 0.94]; b.box('stonewall', x, y0, z, w, h2, d); b.tint = [1.2, 1.15, 1.05]; b.box('ashlar', x, y0 + h2 - 0.3, z, w + 0.7, 0.5, d + 0.7, ''); cren(x, y0 + h2 + 0.2, z, w + 0.6, d + 0.6); for (let yy = y0 + 5; yy < y0 + h2 - 3; yy += 4.2) for (let k = 0; k < Math.floor(w / 4); k++) for (const s of [-1, 1]) { b.tint = [r(), r(), 0]; b.box('window', x - w / 2 + 2 + k * 4, yy, z + s * (d / 2 + 0.01), 0.8, 1.7, 0.05, ''); } };
  block(0, 0, 26, 17, 5, 15); block(-15, 6, 8.5, 8.5, 3, 27); block(15, -5, 7.5, 7.5, 3, 20); block(6, 13, 30, 7, 2, 9); b.tint = [1, 0.95, 0.9]; for (let k = 0; k < 4; k++) { b.at(-15, 31.3, 6, k * Math.PI / 2); b.tri('rooftile', [-3.6, 0, 3.6], [3.6, 0, 3.6], [0, 5, 0]); b.pop(); } b.pop(); G.add(b.meshes(mats, false)); }
  // sailing boats
  const sail = std({ color: 0xf2efe6, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x2a2823 }, { key: 'sail' }), hull = std({ color: 0xffffff, roughness: 0.35 }, { key: 'plainx' }), wood = std({ color: 0x5a3216, roughness: 0.5 }, { key: 'plainx' });
  const hg = (() => { const p: number[] = [], ix2: number[] = []; const n = 12, m = 7; for (let i = 0; i <= n; i++) { const t = i / n, w = 1.15 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)), 0.7) * (t > 0.98 ? 0 : 1); for (let j = 0; j <= m; j++) { const a = (j / m - 0.5) * Math.PI; p.push(Math.sin(a) * w, -Math.cos(a) * 0.55 + 0.62 + 0.3 * t * t, (t - 0.5) * 7.5); if (i < n && j < m) { const q = i * (m + 1) + j; ix2.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } } } const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); x.setIndex(ix2); x.computeVertexNormals(); return x; })();
  const sg = (() => { const p: number[] = [], ix2: number[] = []; const n = 8; for (let i = 0; i <= n; i++) { const t = i / n, y = 1.5 + t * 8; for (let j = 0; j <= 4; j++) { const u = j / 4, L = 3.4 * (1 - t); p.push(0.75 * Math.sin(u * 2.8) * (1 - t * 0.6), y, 0.4 - u * L); if (i < n && j < 4) { const q = i * 5 + j; ix2.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } } } const base = p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, y = 1.1 + t * 7; for (let j = 0; j <= 4; j++) { const u = j / 4; p.push(0.6 * Math.sin(u * 2.8) * (1 - t), y, 0.6 + 2.9 * (1 - t) - u * 2.6 * (1 - t)); if (i < n && j < 4) { const q = base + i * 5 + j; ix2.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } } } const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); x.setIndex(ix2); x.computeVertexNormals(); return x; })();
  const mast = new THREE.CylinderGeometry(0.05, 0.07, 9.6, 6).translate(0, 5.2, 0.5), dk = new THREE.BoxGeometry(1.5, 0.06, 5.4).translate(0, 0.72, -0.4); hull.side = THREE.DoubleSide;
  for (let i = 0; i < 9; i++) { const s = from + 60 + r() * span; route.pos(s, 0, o); const hh = route.heading(s), d = 90 + r() * 420; const B = new THREE.Group(); B.add(new THREE.Mesh(hg, hull), new THREE.Mesh(sg, sail), new THREE.Mesh(mast, wood), new THREE.Mesh(dk, wood)); const x = o.x - Math.cos(hh) * d, z = o.z - Math.sin(hh) * d; if (route.far(x, z) > -3) continue; B.position.set(x, 0, z); B.rotation.y = r() * TAU; B.scale.setScalar(1 + r() * 0.7); B.userData = { p: r() * TAU, v: 0.4 + r() * 0.7, x, z }; boats.push(B); G.add(B); }
  return { group: G, update(t: number) { for (const B of boats) { const u = B.userData; const k = t * u.v * 0.05 + u.p; B.position.set(u.x + Math.sin(k) * 24, 0.05 + Math.sin(t * 0.9 + u.p) * 0.07, u.z + Math.cos(k) * 24); B.rotation.set(Math.sin(t * 0.7 + u.p) * 0.03, k + Math.PI / 2, 0.09 + Math.sin(t * 0.6 + u.p) * 0.04); } } };
}
