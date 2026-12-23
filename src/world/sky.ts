import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { hdr, json, tex } from '../core/assets';
import { isTouch } from '../core/settings';
import { U } from '../render/shared';
import type { Pipeline } from '../render/pipeline';

export interface Mood { label: string; sky: string; el: number; az: number; sun: number; sunCol: number; env: number; exposure: number; fog: number; fogCol: number; fogSun: number; wet: number; sat: number; contrast: number; tint: number; rays: number; lamps: number; bg: number; lift?: number }
/** az: compass bearing of the sun in degrees (0 = the direction the road starts in, positive to the right). */
export const MOODS: Record<string, Mood> = {
  morning:   { label: 'Morning', sky: 'morning', el: 22, az: -48, sun: 4.6, sunCol: 0xffdcb0, env: 1.25, exposure: 1.0, fog: 0.00030, fogCol: 0xa9bdd0, fogSun: 0xffdcb4, wet: 0.12, sat: 1.08, contrast: 1.05, tint: 0xfffaf4, rays: 0.5, lamps: 0, bg: 1.15 },
  day:       { label: 'Midday', sky: 'day', el: 46, az: -70, sun: 5.6, sunCol: 0xfff3e0, env: 1.3, exposure: 0.95, fog: 0.000085, fogCol: 0x9db8d6, fogSun: 0xe8eef2, wet: 0, sat: 1.06, contrast: 1.06, tint: 0xffffff, rays: 0.2, lamps: 0, bg: 1.45 },
  afterrain: { label: 'After rain', sky: 'afterrain', el: 25, az: -52, sun: 4.5, sunCol: 0xffe4c4, env: 1.22, exposure: 1.38, fog: 0.00019, fogCol: 0x71848f, fogSun: 0xb9aa94, wet: 0.85, sat: 1.04, contrast: 1.12, tint: 0xfafbff, rays: 0.55, lamps: 0.15, bg: 1.5 },
  golden:    { label: 'Golden hour', sky: 'golden', el: 13, az: -40, sun: 5.0, sunCol: 0xffb878, env: 1.75, exposure: 1.38, fog: 0.00019, fogCol: 0xc0a08c, fogSun: 0xffbe78, wet: 0.5, sat: 0.96, contrast: 1.05, tint: 0xfff6ee, rays: 0.8, lamps: 0.45, bg: 1.45 },
  dusk:      { label: 'Dusk', sky: 'dusk', el: 12, az: -38, sun: 1.5, sunCol: 0xffb088, env: 1.5, exposure: 1.42, fog: 0.00026, fogCol: 0x475064, fogSun: 0xc48a70, wet: 0.4, sat: 0.82, contrast: 1.05, tint: 0xf6fcf0, rays: 0.4, lamps: 1, bg: 1.1 },
  night:     { label: 'Night', sky: 'night', el: 28, az: -45, sun: 1.05, sunCol: 0x9fbcff, env: 4.2, exposure: 2.05, fog: 0.00036, fogCol: 0x131d2f, fogSun: 0x2c405e, wet: 0.35, sat: 0.95, contrast: 1.04, tint: 0xf2f6ff, rays: 0.1, lamps: 1.25, bg: 1.0 },
  overcast:  { label: 'Overcast', sky: 'overcast', el: 50, az: -40, sun: 0.75, sunCol: 0xdfe8f2, env: 1.45, exposure: 1.3, fog: 0.00065, fogCol: 0x99a4ae, fogSun: 0xaeb8c0, wet: 0.7, sat: 0.98, contrast: 1.05, tint: 0xf8fbff, rays: 0, lamps: 0.6, bg: 1.15 },
};

const SKY_FS = /* glsl */`varying vec3 vD; uniform sampler2D a, b; uniform float mixAB, rotA, rotB, crop, gA, gB, haze, flash; uniform vec3 uFogCol, uFogSun, uSunDir, uSunCol; uniform float disc, cover;
vec3 dec(vec3 c){ c = pow(c, vec3(2.2)); return c / max(1. - c, .02); }
vec3 smp(sampler2D t, vec3 d, float rot){ float u = atan(d.x, -d.z) / 6.2831853 + .5 - rot; float v = acos(clamp(d.y, -1., 1.)) / 3.14159265; vec2 uv = vec2(u, 1. - min(v / crop, .995)); vec2 dx = vec2(dFdx(vD.x), 0.); return dec(textureLod(t, uv, 0.).rgb); }
void main(){ vec3 d = normalize(vD); d.y = max(d.y, -.02); d = normalize(d); vec3 c = smp(a, d, rotA) * gA; if (mixAB > .001) c = mix(c, smp(b, d, rotB) * gB, mixAB);
  float s = max(dot(d, uSunDir), 0.); c = min(c, vec3(mix(60., .05, smoothstep(0., .45, cover)))); c = mix(c, uFogCol * (1.5 + d.y * .8 + .5 * sin(d.x * 5. + d.z * 3.) * d.y), cover); c += uSunCol * disc * pow(1. - cover, 3.) * (smoothstep(.99975, .99992, s) * 14. + pow(s, 900.) * 1.2 + pow(s, 60.) * .10);
  vec3 f = mix(uFogCol, uFogSun, .75 * pow(s, 6.) + .25 * s * s * s); c = mix(c, f, haze * exp(-max(d.y, 0.) * 11.)); c += flash * vec3(.7, .8, 1.) * (.4 + d.y);
  gl_FragColor = vec4(c, 1.); }`;

export class Sky {
  bg = new THREE.Scene(); bgCam = new THREE.PerspectiveCamera(60, 1, 200, 60000); sun = new SunLight(0xffffff, 3);
  sunDir = new THREE.Vector3(); mood!: Mood; cur = ''; lamps = 0; wetBase = 0; private meta: any; private dome: THREE.Mesh; private mat: THREE.ShaderMaterial;
  private pm: THREE.PMREMGenerator; private envs = new Map<string, THREE.Texture>(); private busy = false; private target = ''; private raw = new Map<string, THREE.DataTexture>();
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private pipe: Pipeline) {
    this.pm = new THREE.PMREMGenerator(r);
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fragmentShader: SKY_FS, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      uniforms: { a: { value: null }, b: { value: null }, mixAB: { value: 0 }, rotA: { value: 0 }, rotB: { value: 0 }, crop: { value: 0.53 }, gA: { value: 1 }, gB: { value: 1 }, haze: { value: 0.75 }, flash: { value: 0 }, disc: { value: 1 }, cover: { value: 0 }, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uSunDir: U.uSunDir, uSunCol: U.uSunCol } });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.bg.add(this.dome);
    this.sun.castShadow = true; scene.add(this.sun); scene.environmentRotation = new THREE.Euler();
  }
  private skyTex(name: string) { return tex(`sky/${name}${isTouch ? '_m' : ''}.webp`, { srgb: false, repeat: true, size: 4096, aniso: 1 }).then(t => { t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }); }
  private async env(name: string) {
    let e = this.envs.get(name); if (e) return e; const h = await hdr(`sky/${name}.hdr`); h.mapping = THREE.EquirectangularReflectionMapping; e = this.pm.fromEquirectangular(h).texture; h.dispose(); this.envs.set(name, e); return e;
  }
  /** Fraction of a turn that puts the panorama's sun at the mood's bearing. */
  private rot(m: Mood) { return (0.5 + m.az / 360) - this.meta[m.sky].u; }
  async set(name: string, fade = 0) {
    if (this.busy) { this.target = name; return; } if (name === this.cur) return; this.busy = true;
    this.meta ??= await json('sky/meta.json'); const m = MOODS[name]; const [t, e] = await Promise.all([this.skyTex(m.sky), this.env(m.sky)]);
    const u = this.mat.uniforms, from = this.mood, rot = this.rot(m);
    if (!from || fade <= 0) { u.a.value = t; u.rotA.value = rot; u.gA.value = m.bg; u.mixAB.value = 0; this.mood = m; this.applyEnv(e, m); this.apply(m, m, 1); }
    else {
      u.b.value = t; u.rotB.value = rot; u.gB.value = m.bg; const t0 = performance.now(); let swapped = false;
      await new Promise<void>(res => { const step = () => { const k = Math.min(1, (performance.now() - t0) / (fade * 1000)), q = k * k * (3 - 2 * k); u.mixAB.value = q; this.apply(from, m, q); if (k > 0.5 && !swapped) { swapped = true; this.applyEnv(e, m); } if (k < 1) requestAnimationFrame(step); else res(); }; step(); });
      u.a.value = t; u.rotA.value = rot; u.gA.value = m.bg; u.mixAB.value = 0; this.mood = m;
    }
    this.cur = name; this.busy = false; if (this.target && this.target !== name) { const q = this.target; this.target = ''; this.set(q, fade); } else this.target = '';
  }
  private applyEnv(e: THREE.Texture, m: Mood) { this.scene.environment = e; this.scene.environmentRotation.set(0, -this.rot(m) * Math.PI * 2 - Math.PI / 2 + Math.PI / 2, 0); this.envI = m.env; this.shine(0); }
  private ca = new THREE.Color(); private cb = new THREE.Color();
  private mix(a: number, b: number, k: number, out: THREE.Color) { return out.copy(this.ca.set(a)).lerp(this.cb.set(b), k); }
  private full = 1; private envI = 1;
  /** Direct light, less what the clouds hold back. */
  private shine(cover: number) { this.sun.intensity = this.full * (1 - 0.8 * cover); U.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.25); this.scene.environmentIntensity = this.envI * (1 - 0.45 * cover); }
  private apply(a: Mood, b: Mood, k: number) {
    const L = (x: number, y: number) => x + (y - x) * k; const el = L(a.el, b.el) * Math.PI / 180, az = L(a.az, b.az) * Math.PI / 180;
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); U.uSunDir.value.copy(this.sunDir); this.sun.position.copy(this.sunDir);
    this.mix(a.sunCol, b.sunCol, k, this.sun.color); this.full = L(a.sun, b.sun);
    this.mix(a.fogCol, b.fogCol, k, U.uFogCol.value); this.mix(a.fogSun, b.fogSun, k, U.uFogSun.value); U.uFogDen.value = L(a.fog, b.fog); this.envI = L(a.env, b.env); this.shine(0);
    const g = this.pipe.grade; g.exposure = L(a.exposure, b.exposure); g.sat = L(a.sat, b.sat); g.contrast = L(a.contrast, b.contrast); g.rays = L(a.rays, b.rays); this.mix(a.tint, b.tint, k, g.tint); this.lamps = L(a.lamps, b.lamps); this.wetBase = L(a.wet, b.wet);
  }
  set flash(v: number) { this.mat.uniforms.flash.value = v; }
  shadow(size: number, dist: number) { const s = this.sun.shadow; if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); (s as any).map = null; } s.camera.far = dist; s.camera.near = 1; s.bias = -0.0006; s.normalBias = Math.min(0.14, dist / size * 1.1); s.radius = 1.6; }
  update(cam: THREE.PerspectiveCamera) { const cover = this.mat.uniforms.cover.value = this.lamps > 0.9 ? U.uRain.value * 0.96 : 0; this.shine(cover); const b = this.bgCam; b.fov = cam.fov; b.aspect = cam.aspect; b.near = 100; b.far = 60000; b.position.copy(cam.position); b.quaternion.copy(cam.quaternion); b.updateProjectionMatrix(); b.updateMatrixWorld(); }
}
