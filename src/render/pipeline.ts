import * as THREE from 'three';
import { U } from './shared';
import type { Quality } from '../core/settings';

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const pass = (fs: string, uniforms: Record<string, any>, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });

export interface Grade { exposure: number; contrast: number; sat: number; tint: THREE.Color; lift: THREE.Color; bloom: number; vignette: number; rays: number }

/** A finish laid over the picture in photo mode: saturation, contrast, colour of the light and colour of the shadows. */
export interface Look { sat: number; con: number; tone: [number, number, number]; shade: [number, number, number]; vig: number; grain: number }

export class Pipeline {
  look: Look | null = null; /** Shows the picture as a mirror would. */ flip = false; /** Metres the world slides past in a photo with speed blur, and the car that stays sharp. */ pan: { by: THREE.Vector3; car: THREE.Object3D; half: THREE.Vector3 } | null = null; dofK = 1;
  scale = 1; w = 1; h = 1;
  grade: Grade = { exposure: 1, contrast: 1.04, sat: 1.06, tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0), bloom: 0.05, vignette: 0.28, rays: 0.35 };
  /** Rain on the windscreen, for views from the driver's seat. */ wet: { car: THREE.Object3D; amount: number; clock: number; stroke: number; period: number } | null = null; motionBlur = 0; /** The view has jumped: no blur from the last picture. */ cut = false; dof = 0; focus = 8; blurSafe = 7; expo = 1; flash = 0; damage = 0;
  private rt!: THREE.WebGLRenderTarget; private hist!: THREE.WebGLRenderTarget; private ao!: THREE.WebGLRenderTarget; private bl: THREE.WebGLRenderTarget[] = []; private rays!: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private qs = new THREE.Scene();
  private mHist; private mAO; private mDown; private mUp; private mRays; private mComp;
  private prevVP = new THREE.Matrix4(); private vp = new THREE.Matrix4(); private frame = 0;
  q!: Quality;

  constructor(public r: THREE.WebGLRenderer) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.mHist = pass(/* glsl */`varying vec2 vUv; uniform sampler2D tC, tD; uniform float n, f; uniform vec2 px;
      float lin(float d){ return n * f / (f - d * (f - n)); }
      void main(){ vec3 c = clamp(texture2D(tC, vUv).rgb, 0., 60.); if (any(isnan(c))) c = vec3(0.); gl_FragColor = vec4(c, lin(texture2D(tD, vUv).r)); }`, { tC: { value: null }, tD: { value: null }, n: { value: 1 }, f: { value: 1 }, px: { value: new THREE.Vector2() } });
    this.mAO = pass(/* glsl */`varying vec2 vUv; uniform highp sampler2D tD; uniform vec2 px, tan_; uniform float near, far;
      float Z(vec2 u){ return near * far / (far - textureLod(tD, u, 0.).r * (far - near)); } // the exact depth: the rounded copy in the last picture turns smooth bodywork into dots up close
      vec3 P(vec2 u){ float z = Z(u); return vec3((u * 2. - 1.) * tan_ * z, -z); }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){ float z = Z(vUv); if (z > 160.) { gl_FragColor = vec4(1.); return; }
        vec3 p = P(vUv); vec3 dx1 = P(vUv + vec2(px.x, 0.)) - p, dx2 = p - P(vUv - vec2(px.x, 0.)), dy1 = P(vUv + vec2(0., px.y)) - p, dy2 = p - P(vUv - vec2(0., px.y));
        vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
        float R = 1.3 + z * .012, a = ign(gl_FragCoord.xy) * 6.2832, occ = 0.; float rs = R / (z * tan_.y) * .5; rs = min(rs, .18);
        const float N = float(TAPS);
        for (float i = 0.; i < N; i++) { float r = (i + .5) / N, t = a + i * 2.39996; vec2 o = vec2(cos(t) * tan_.y / tan_.x, sin(t)) * r * rs; vec3 d = P(vUv + o) - p; float L = length(d); occ += max(dot(n, d / (L + .001)) - .06, 0.) * smoothstep(R * 1.6, R * .3, L); }
        gl_FragColor = vec4(vec3(pow(clamp(1. - occ / N * 2.1, 0., 1.), 1.3)), 1.); }`, { tD: { value: null }, px: { value: new THREE.Vector2() }, tan_: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1 } }, { TAPS: 10 });
    this.mDown = pass(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s(vec2 o){ vec3 c = textureLod(t, vUv + o * px, 0.).rgb; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.9, 3.2, l); c = min(c, vec3(24.)); c /= 1. + l * .05; } return c; }
      void main(){ vec3 c = s(vec2(0.)) * .125 + (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.))) * .0625 + (s(vec2(-2., -2.)) + s(vec2(2., 2.)) + s(vec2(-2., 2.)) + s(vec2(2., -2.))) * .03125 + (s(vec2(-1.)) + s(vec2(1.)) + s(vec2(-1., 1.)) + s(vec2(1., -1.))) * .125; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = pass(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, vUv + vec2(i, j) * px).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mRays = pass(/* glsl */`varying vec2 vUv; uniform sampler2D tH; uniform vec2 sun; uniform float far; float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){ vec2 d = (sun - vUv) / 28. * .9; vec2 u = vUv + d * ign(gl_FragCoord.xy); vec3 c = vec3(0.); float w = 1.;
        for (int i = 0; i < 28; i++) { vec4 h = textureLod(tH, clamp(u, .001, .999), 1.); c += min(h.rgb, vec3(4.)) * step(far * .55, h.a) * w; w *= .955; u += d; } gl_FragColor = vec4(c / 28., 1.); }`, { tH: { value: null }, sun: { value: new THREE.Vector2() }, far: { value: 1 } });
    this.mComp = pass(/* glsl */`varying vec2 vUv; uniform sampler2D tC, tH, tA, tB, tR; uniform vec2 px, hpx, sun, tan_; uniform float exposure, contrast, sat, bloom, vig, rays, time, mb, dof, focus, safe, sharp, flash, grain; uniform vec3 tint, lift; uniform mat4 reproj, toCar; uniform float flip, dofK, lookOn, panOn; uniform vec2 lookA; uniform vec3 tone, shade, half_; uniform vec4 glass; uniform mat3 toGlass;
      // The windscreen in rain, in directions fixed to the car: glass = how much water, clock, place in the wiper's stroke (0 to 1), seconds a stroke takes.
      const vec2 WA = vec2(-.20, -.24), WB = vec2(.50, -.24); const float W0 = .10, W1 = 2.62, WR = .50;
      float since(vec2 p, vec2 at){ vec2 d = p - at; float r = length(d), f = (atan(d.y, d.x) - W0) / (W1 - W0); if (r < .07 || r > WR || f <= 0. || f >= 1.) return 9.; float t = acos(1. - 2. * f) / 6.28319, q = glass.z; return (q >= 1. - t ? q - 1. + t : q >= t ? q - t : q + t) * glass.w; }
      float blade(vec2 p, vec2 at){ float a = mix(W0, W1, .5 - .5 * cos(glass.z * 6.28319)); vec2 d = p - at, n = vec2(cos(a), sin(a)); float x = dot(d, n), y = abs(d.x * n.y - d.y * n.x), w = x > .10 ? .0075 : .004; return smoothstep(w + .0022, w - .0012, y) * step(0., x) * step(x, WR); }
      vec3 drops(vec2 p, float t){ vec3 o = vec3(0.); for (int k = 0; k < 2; k++) { float s = k == 0 ? 27. : 58.; vec2 g = p * s + float(k) * 31.7, id = floor(g), f = fract(g) - .5; vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453); if (h.x > glass.x * .8) continue; float R = (.13 + .24 * h.z) * smoothstep(0., .10, t - h.y * 1.7) * (.75 + .25 * sin(glass.y * .7 + h.x * 40.)); vec2 d = f - (h.yz - .5) * .36; d.y *= .86 + .1 * h.x; float m = smoothstep(R, R * .72, length(d)) * step(.02, R); o.xy = mix(o.xy, d / max(R, .02), m); o.z = max(o.z, m); } return o; }
      bool inCar(vec2 u, float z){ vec3 p = (toCar * vec4((u * 2. - 1.) * tan_ * z, -z, 1.)).xyz; return all(lessThan(abs(p - vec3(0., half_.y, 0.)), half_ + vec3(.06, -.03, .08))); }
      vec3 aces(vec3 c){ const mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c = A * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(B * c, 0., 1.); }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      vec3 S(vec2 u){ return texture2D(tC, u).rgb; }
      float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      vec3 fx(vec2 u){
        vec3 m = S(u);
        #ifdef FXAA
        #define T(c) (L(c) / (1. + L(c)))
        vec3 nw = S(u + vec2(-1., -1.) * px), ne = S(u + vec2(1., -1.) * px), sw = S(u + vec2(-1., 1.) * px), se = S(u + vec2(1., 1.) * px);
        float a = T(nw), b = T(ne), c = T(sw), d = T(se), e = T(m); float mn = min(e, min(min(a, b), min(c, d))), mx = max(e, max(max(a, b), max(c, d)));
        if (mx - mn > .035) { vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float rd = max((a + b + c + d) * .03125, .0078); float rc = 1. / (min(abs(dir.x), abs(dir.y)) + rd); dir = clamp(dir * rc, -8., 8.) * px;
          vec3 r1 = .5 * (S(u + dir * (1. / 3. - .5)) + S(u + dir * (2. / 3. - .5))), r2 = r1 * .5 + .25 * (S(u - dir * .5) + S(u + dir * .5)); float l = T(r2); m = (l < mn || l > mx) ? r1 : r2; }
        #endif
        return m; }
      void main(){
        vec2 u = vec2(mix(vUv.x, 1. - vUv.x, flip), vUv.y); float z = textureLod(tH, u, 0.).a; vec3 wd = vec3(0.); float wb = 0.;
        if (glass.x > .02 && z > 1.45) { vec3 d = toGlass * vec3((u * 2. - 1.) * tan_, -1.); if (d.z < -.2) { vec2 p = d.xy / -d.z; wd = drops(p, min(since(p, WA), since(p, WB))) * smoothstep(1.9, 1.5, abs(p.x)); wb = max(blade(p, WA), blade(p, WB)); vec2 v = u - wd.xy * wd.z * vec2(.030, .045); if (textureLod(tH, v, 0.).a > 1.45) u = v; } }
        vec3 c = fx(u); float j = ign(gl_FragCoord.xy); bool slid = false;
        if (sharp > .01) { vec3 b = .25 * (S(u + vec2(px.x, 0.)) + S(u - vec2(px.x, 0.)) + S(u + vec2(0., px.y)) + S(u - vec2(0., px.y))); vec3 d = c - b; c = max(c + clamp(d, -c * .35, c * .5) * sharp, 0.); }
        if (mb > .01 && z > safe) { float zz = z; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; zz = min(zz, textureLod(tH, u + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 3. : 6.), 0.).a); } zz = max(zz, safe); vec4 q = reproj * vec4((u * 2. - 1.) * tan_ * zz, -zz, 1.); vec2 v = (u - (q.xy / q.w * .5 + .5)) * mb; float m = length(v); v *= min(1., .015 / max(m, 1e-5)); vec3 a = c; float w = 1.; for (int i = 1; i < 8; i++) { vec2 s = u - v * (float(i) + (j - .5) * .7) / 7.; float sz = textureLod(tH, s, 0.).a; if (sz < safe) continue; a += S(s); w++; } c = a / w; }
        if (panOn > .5 && !inCar(u, z)) { vec4 q = reproj * vec4((u * 2. - 1.) * tan_ * z, -z, 1.); vec2 v = u - (q.xy / q.w * .5 + .5); if (q.w < .05) v = vec2(0.); float m = length(v); v *= min(1., .11 / max(m, 1e-5)); if (m > .0015) { slid = true; vec3 a = c; float w = 1.; for (int i = 0; i < 26; i++) { vec2 s = u + v * ((float(i) + j) / 26. - .5); if (inCar(s, textureLod(tH, s, 0.).a)) continue; a += min(S(s), vec3(30.)); w++; } c = a / w; } }
        if (dof > .01 && !slid) { float coc = clamp(abs(z - focus) / max(z, .3) * dof, 0., 1.); vec3 a = c; float w = 1.; for (int i = 0; i < 40; i++) { float r = sqrt((float(i) + .5) / 40.), t = float(i) * 2.39996 + j; vec2 s = u + vec2(cos(t) * tan_.y / tan_.x, sin(t)) * r * coc * .022 * dofK; float sz = textureLod(tH, s, 0.).a; float sc = clamp(abs(sz - focus) / max(sz, .3) * dof, 0., 1.); float k = (sz > z - .4 ? 1. : sc) * smoothstep(r * .5, r * .5 + .15, max(sc, .02) + (sz > z ? coc : 0.)); vec3 q = min(S(s), vec3(20.)); k *= 1. + .25 * min(L(q), 6.); a += q * k; w += k; } c = a / w; }
        #ifdef AO
        { float a = 0., w = 0.; for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec2 s = u + (vec2(x, y) - 1.) * hpx * 1.3; float sz = textureLod(tH, s, 0.).a; float k = exp(-abs(sz - z) / (z * .04 + .05)) + 1e-4; a += texture2D(tA, s).r * k; w += k; } a /= w; float lum = L(c); c *= mix(vec3(1.), vec3(a) + (1. - a) * vec3(.06, .045, .03), 1. - smoothstep(1.2, 4., lum)); }
        #endif
        #ifdef BLOOM
        c += texture2D(tB, u).rgb * bloom;
        #endif
        #ifdef RAYS
        c += texture2D(tR, u).rgb * rays;
        #endif
        if (wd.z > 0.) c *= 1. + wd.z * (.35 * smoothstep(.2, 1., wd.y) - .42 * smoothstep(.55, 1., length(wd.xy)) + .5 * smoothstep(.30, .0, length(wd.xy - vec2(-.35, .45)))); c *= 1. - .94 * wb;
        c *= exposure * tint; c += lift;
        vec2 q = u - .5; c *= 1. - vig * dot(q, q) * 1.9;
        c = aces(c * 1.12);
        c = pow(c, vec3(1. / 2.2)); c = mix(vec3(.5), c, contrast); float l = L(c); c = mix(vec3(l), c, sat + .12 * (1. - l)); c = clamp(c, 0., 1.);
        if (lookOn > .5) { float g = L(c); c = mix(vec3(g), c, lookA.x); c = (c - .5) * lookA.y + .5; c = clamp(c * tone + shade * (1. - g) * (1. - g), 0., 1.); }
        { vec3 h = fract(vec3(gl_FragCoord.xyx) * vec3(.1031, .1030, .0973)); h += dot(h, h.yzx + 33.33); vec2 w = fract((h.xx + h.yz) * h.zy); c += (w.x + w.y - 1.) * (grain * .6 + 1. / 255.); } c = mix(c, vec3(1.), flash);
        gl_FragColor = vec4(c, 1.); }`,
      { tC: { value: null }, tH: { value: null }, tA: { value: null }, tB: { value: null }, tR: { value: null }, px: { value: new THREE.Vector2() }, hpx: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector2() }, tan_: { value: new THREE.Vector2() },
        exposure: { value: 1 }, contrast: { value: 1 }, sat: { value: 1 }, bloom: { value: 0 }, vig: { value: 0 }, rays: { value: 0 }, time: { value: 0 }, mb: { value: 0 }, dof: { value: 0 }, focus: { value: 8 }, safe: { value: 7 }, sharp: { value: 0 }, flash: { value: 0 }, grain: { value: 0.012 }, tint: { value: new THREE.Color(1, 1, 1) }, lift: { value: new THREE.Color(0, 0, 0) }, reproj: { value: new THREE.Matrix4() }, toCar: { value: new THREE.Matrix4() }, flip: { value: 0 }, dofK: { value: 1 }, lookOn: { value: 0 }, panOn: { value: 0 }, lookA: { value: new THREE.Vector2(1, 1) }, tone: { value: new THREE.Vector3(1, 1, 1) }, shade: { value: new THREE.Vector3() }, half_: { value: new THREE.Vector3(1, 1, 1) }, glass: { value: new THREE.Vector4() }, toGlass: { value: new THREE.Matrix3() } });
  }

  configure(q: Quality) {
    this.q = q; const d = this.mComp.defines; for (const k of ['AO', 'BLOOM', 'RAYS', 'FXAA']) delete d[k];
    if (q.ao) d.AO = 1; if (q.bloom) d.BLOOM = 1; if (q.rays) d.RAYS = 1; if (q.msaa < 2) d.FXAA = 1; this.mComp.needsUpdate = true;
    this.mAO.defines.TAPS = q.ao > 1 ? 16 : 8; this.mAO.needsUpdate = true; this.w = 0;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const W = Math.max(2, Math.round(cssW * dpr)), H = Math.max(2, Math.round(cssH * dpr));
    if (this.r.domElement.width !== W || this.r.domElement.height !== H) this.r.setSize(cssW, cssH, false), this.r.setPixelRatio(1), this.r.domElement.width = W, this.r.domElement.height = H, this.r.setViewport(0, 0, W, H), this.r.setSize(W, H, false);
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale)); if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.disposeTargets();
    const HF = THREE.HalfFloatType, o = { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: HF, samples: this.q.msaa, depthTexture: dt, depthBuffer: true });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    this.hist = new THREE.WebGLRenderTarget(hw, hh, { type: HF, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter, magFilter: THREE.LinearFilter });
    this.ao = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.rays = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), o);
    let bw = hw, bh = hh; this.bl = []; for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bl.push(new THREE.WebGLRenderTarget(bw, bh, o)); }
    this.frame = 0;
  }
  private tm = new THREE.Matrix4();
  /** Distance to whatever is at a point of the last picture (0 to 1 from the left and from the bottom), or 0 if the device will not say. */
  depthAt(x: number, y: number) { if (!this.hist) return 0; const b = new Uint16Array(4), H = this.hist; try { this.r.readRenderTargetPixels(H, Math.min(H.width - 1, Math.max(0, Math.round(x * H.width))), Math.min(H.height - 1, Math.max(0, Math.round(y * H.height))), 1, 1, b); } catch { return 0; } const d = THREE.DataUtils.fromHalfFloat(b[3]); return isFinite(d) ? d : 0; }
  private disposeTargets() { if (!this.rt) return; this.rt.depthTexture?.dispose(); for (const t of [this.rt, this.hist, this.ao, this.rays, ...this.bl]) t.dispose(); U.uHist.value = null; }
  private run(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.cam); }

  render(scene: THREE.Scene, bg: THREE.Scene, bgCam: THREE.PerspectiveCamera, cam: THREE.PerspectiveCamera, sunDir: THREE.Vector3) {
    const r = this.r, q = this.q; r.autoClear = false;
    U.uSSR.value = this.frame > 1 ? q.ssr : 0; if (!U.uHist.value) U.uHist.value = this.hist.texture;
    r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(bg, bgCam); r.clearDepth(); r.render(scene, cam);
    // History (used by reflections next frame, AO, bloom and depth effects)
    const ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * cam.aspect;
    this.mHist.uniforms.tC.value = this.rt.texture; this.mHist.uniforms.tD.value = this.rt.depthTexture; this.mHist.uniforms.n.value = cam.near; this.mHist.uniforms.f.value = cam.far; this.run(this.mHist, this.hist);
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    U.uHistVP.value.copy(this.vp); U.uHistCam.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(U.uHistFwd.value);
    if (q.ao) { const u = this.mAO.uniforms; u.tD.value = this.rt.depthTexture; u.near.value = cam.near; u.px.value.set(1 / this.hist.width, 1 / this.hist.height); u.tan_.value.set(tx, ty); u.far.value = cam.far; this.run(this.mAO, this.ao); }
    if (q.bloom) {
      let src = this.hist; for (let i = 0; i < this.bl.length; i++) { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.run(this.mDown, this.bl[i]); src = this.bl[i]; }
      for (let i = this.bl.length - 1; i > 0; i--) { const u = this.mUp.uniforms; u.t.value = this.bl[i].texture; u.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.run(this.mUp, this.bl[i - 1]); }
    }
    const sv = new THREE.Vector4(sunDir.x, sunDir.y, sunDir.z, 0).applyMatrix4(this.vp); const vis = sv.w > 0 ? Math.max(0, 1 - Math.max(Math.abs(sv.x / sv.w), Math.abs(sv.y / sv.w)) / 2.2) : 0;
    const su = [sv.x / sv.w * 0.5 + 0.5, sv.y / sv.w * 0.5 + 0.5];
    if (q.rays && vis > 0) { const u = this.mRays.uniforms; u.tH.value = this.hist.texture; u.sun.value.set(su[0], su[1]); u.far.value = cam.far; this.run(this.mRays, this.rays); }
    const u = this.mComp.uniforms, g = this.grade;
    u.tC.value = this.rt.texture; u.tH.value = this.hist.texture; u.tA.value = this.ao.texture; u.tB.value = this.bl[0].texture; u.tR.value = this.rays.texture; u.px.value.set(1 / this.w, 1 / this.h); u.hpx.value.set(1 / this.hist.width, 1 / this.hist.height); u.tan_.value.set(tx, ty);
    u.exposure.value = g.exposure * this.expo; u.contrast.value = g.contrast; u.sat.value = g.sat; u.tint.value.copy(g.tint); u.lift.value.copy(g.lift); u.bloom.value = g.bloom; u.vig.value = g.vignette; u.rays.value = q.rays ? g.rays * vis * vis : 0; u.flash.value = this.flash;
    u.mb.value = this.frame > 1 ? this.motionBlur : 0; u.safe.value = this.blurSafe; u.dof.value = this.dof; u.focus.value = this.focus; u.sharp.value = this.scale < 0.98 ? 0.45 : 0.18;
    u.flip.value = this.flip ? 1 : 0; u.dofK.value = this.dofK; const k = this.look; u.lookOn.value = k ? 1 : 0; u.grain.value = k ? 0.012 + k.grain : 0.012; if (k) { u.lookA.value.set(k.sat, k.con); u.tone.value.fromArray(k.tone); u.shade.value.fromArray(k.shade); u.vig.value = g.vignette + k.vig; }
    { const w = this.wet; u.glass.value.set(w ? w.amount : 0, w ? w.clock : 0, w ? w.stroke : 0, w ? w.period : 1); if (w && w.amount > 0.02) { w.car.updateMatrixWorld(true); u.toGlass.value.setFromMatrix4(this.tm.copy(w.car.matrixWorld).invert().multiply(cam.matrixWorld)); } }
    u.panOn.value = this.pan ? 1 : 0; if (this.pan) { const a = this.pan; a.car.updateMatrixWorld(true); u.toCar.value.copy(a.car.matrixWorld).invert().multiply(cam.matrixWorld); u.half_.value.copy(a.half); u.mb.value = 0; this.tm.copy(cam.matrixWorld); this.tm.elements[12] -= a.by.x; this.tm.elements[13] -= a.by.y; this.tm.elements[14] -= a.by.z; this.prevVP.multiplyMatrices(cam.projectionMatrix, this.tm.invert()); }
    if (this.cut) { this.prevVP.copy(this.vp); this.cut = false; } u.reproj.value.multiplyMatrices(this.prevVP, cam.matrixWorld); this.prevVP.copy(this.vp);
    this.run(this.mComp, null); this.frame++;
  }
}
