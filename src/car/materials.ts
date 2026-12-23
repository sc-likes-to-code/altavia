import * as THREE from 'three';
import { enhance, Patch } from '../render/shared';
import type { Build, CarSpec } from './specs';
import { MIRROR, REAR } from './mirrors';
import { freeLivery, getLivery, LIVERY } from './livery';

export interface CarU { [k: string]: { value: any } }
export const REFL = { uCube: { value: null as THREE.CubeTexture | null }, uCubeOn: { value: 0 }, uOpen: { value: 1 }, uCab: { value: 0.2 }, uSeat: { value: 0 } };
export const carUniforms = (): CarU => ({ uDmg: { value: new THREE.Vector4(0, 0, 0, 0) }, uScratch: { value: 0 }, uPaint: { value: new THREE.Color() }, uFlip: { value: new THREE.Color() }, uFlake: { value: 0.5 }, uStripe: { value: 0 }, uStripeCol: { value: new THREE.Color() }, tLiv: { value: null }, uLiv: { value: 0 }, uBand: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeadL: { value: 0 }, uTailL: { value: 0.3 }, uDirt: { value: 0.03 }, uInd: { value: new THREE.Vector2() }, uMir: { value: new THREE.Vector4(0.95, 1, 0.11, 0.07) } });

export const V_PARS = /* glsl */`attribute vec4 color; varying float vAO; varying vec3 vOP, vON; uniform vec4 uDmg;
float hsh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 crumple(vec3 p){ if (uDmg.x + uDmg.y + uDmg.z + uDmg.w < .001) return p; float n = vns(p * 3.1), m = vns(p * 7.7 + 3.) - .5;
  float f = uDmg.x * smoothstep(-1.2, -2.2, p.z), b = uDmg.y * smoothstep(1.2, 2.2, p.z), l = uDmg.z * smoothstep(-.45, -.9, p.x), r = uDmg.w * smoothstep(.45, .9, p.x);
  p.z += f * (.08 + .20 * n) - b * (.08 + .20 * n); p.x += l * (.03 + .09 * n) - r * (.03 + .09 * n); p += (f + b + l + r) * m * vec3(.045, .06, .045); return p; }`;
export const V_MAIN = 'vAO = color.r; vOP = position; vON = normal; transformed = crumple(transformed);';
export const F_PARS = 'varying float vAO; varying vec3 vOP, vON; uniform samplerCube uCube; uniform float uCubeOn, uOpen;';
/** Occlusion, plus the live cube instead of the sky map where we have one. */
export const IBL = /* glsl */`{ float ao = vAO * mix(.35, 1., uOpen), tun = clamp((.7 - uOpen) / .7, 0., 1.); irradiance *= ao; irradiance += vec3(1., .82, .6) * tun * vAO * (.5 + .45 * inverseTransformDirection(normal, viewMatrix).y) * 1.3; // tunnel lamps overhead
  #ifdef USE_LIVE
  if (uCubeOn > .5) { vec3 V = normalize(vWP - cameraPosition), Nw = inverseTransformDirection(normal, viewMatrix), Rw = reflect(V, Nw); vec3 lc = textureLod(uCube, Rw, sqrt(material.roughness) * 6.5).rgb; radiance = lc;
    #ifdef USE_CLEARCOAT
    vec3 Cw = inverseTransformDirection(clearcoatNormal, viewMatrix), Rc = reflect(V, Cw); clearcoatRadiance = textureLod(uCube, Rc, material.clearcoatRoughness * 7.).rgb;
    #endif
  } else
  #endif
  { radiance *= mix(.18, 1., uOpen); radiance += vec3(1., .82, .6) * tun * .16;
    #ifdef USE_CLEARCOAT
    clearcoatRadiance *= mix(.18, 1., uOpen);
    #endif
  }
  float so = clamp(pow(vAO, .7) * 1.15 - .05, 0., 1.); radiance *= so;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= so;
  #endif
}`;
export type Mats = Record<string, THREE.Material>;
const cvs = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function plateTex(text: string) { const c = cvs(512, 108), g = c.getContext('2d')!; g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, 512, 108); g.fillStyle = '#17409a'; g.fillRect(0, 0, 46, 108); g.fillRect(466, 0, 46, 108); g.fillStyle = '#f3d34a'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.beginPath(); g.arc(23 + Math.cos(a) * 12, 34 + Math.sin(a) * 12, 1.9, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.font = '700 24px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('AV', 23, 86); g.fillStyle = '#14171c'; g.font = '700 78px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif'; g.fillText(text.toUpperCase().slice(0, 9), 256, 82, 400); g.strokeStyle = '#8a8a84'; g.lineWidth = 3; g.strokeRect(1, 1, 510, 106); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function scriptTex(text: string) { const c = cvs(512, 64), g = c.getContext('2d')!; g.fillStyle = '#fff'; g.font = '600 46px "Barlow Condensed", system-ui, sans-serif'; g.textAlign = 'center'; (g as any).letterSpacing = '16px'; g.fillText(text.toUpperCase(), 262, 49, 480); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

/** Light that bounces around inside the cabin; stronger when you sit in it, as your eyes adjust. */
const CABIN = new Set(['leather', 'leather2', 'headliner', 'carpet', 'blacktrim', 'trim', 'black', 'seal']);
/** Builds the full material set of one car. rich: clear coat and live reflections. */
export function carMaterials(c: CarSpec, u: CarU, rich: number, dash?: { gauges: THREE.Texture; nav: THREE.Texture }): Mats {
  const airy = c.id === 'classica' ? '2.2' : '1.0', live = rich > 0, tag = live ? 'L' : 'S'; const mk = (id: string, m: THREE.Material, p: Patch = {}) => { if (live) (m as any).defines = { ...(m as any).defines, USE_LIVE: '' }; m.name = id; return enhance(m, { ...p, vPars: V_PARS + (p.vPars || ''), vMain: V_MAIN + (p.vMain || ''), fPars: F_PARS + (p.fPars || ''), ibl: IBL + (p.ibl || ''), uniforms: { ...REFL, ...u, ...(p.uniforms || {}) }, key: `car-${id}-${tag}${p.key || ''}` }); };
  const s = (id: string, color: number | string, rough: number, metal = 0, p: Patch = {}, extra: any = {}) => mk(id, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }), CABIN.has(id) ? { ...p, fPars: 'uniform float uCab;' + (p.fPars || ''), out: `outgoingLight += (diffuseColor.rgb + .006) * uFogCol * uCab * ${airy} * (.35 + .65 * vAO) * (.75 + .45 * inverseTransformDirection(normal, viewMatrix).y);` + (p.out || ''), key: airy + (p.key || '') } : p);
  const grain: Patch = { fPars: 'float g3(vec3 p){ vec4 a = texture2D(uNoise, p.xz * 1.9), b = texture2D(uNoise, p.xy * 1.9); return mix(a.b, b.b, smoothstep(.5, .8, abs(vON.z))); }' };
  const base: any = { color: 0xffffff, metalness: 0.68, roughness: 0.34 }; const paintMat = live ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshStandardMaterial({ ...base, roughness: 0.3 });
  const paint = mk('paint', paintMat, {
    fPars: /* glsl */`uniform vec3 uPaint, uFlip, uStripeCol; uniform float uFlake, uStripe, uDirt, uScratch; uniform vec4 uDmg; float gDirt; ${LIVERY}`,
    color: /* glsl */`{ vec3 V = normalize(cameraPosition - vWP), Nw = inverseTransformDirection(normalize(vNormal), viewMatrix); float nv = max(dot(V, Nw), 0.); vec3 c = mix(uFlip, uPaint, smoothstep(0., .75, nv));
      float ax = abs(vOP.x), aa = fwidth(ax) + 1e-4, st = 0.; float topw = smoothstep(.25, .45, abs(vON.y) + abs(vON.z) * .9);
      if (uStripe > 2.5) st = smoothstep(aa, 0., abs(vOP.y - .315 - .012 * vOP.z) - .035) * smoothstep(.5, .7, abs(vON.x)); else if (uStripe > 1.5) st = smoothstep(aa, 0., abs(ax - .175) - .105) * topw; else if (uStripe > .5) st = smoothstep(aa, 0., ax - .20) * topw; c = mix(c, uStripeCol, st); if (uLiv > .5) { vec4 L = livery(vOP, vON); c = c * (1. - L.a) + L.rgb; }
      vec4 n1 = texture2D(uNoise, vOP.zy * .9 + vOP.x * .3), n2 = texture2D(uNoise, vOP.xz * 2.3); float low = smoothstep(.62, .16, vOP.y); gDirt = clamp(uDirt * (low * 1.5 + .25) * (.35 + n1.r * 1.3) * (.6 + .8 * n2.g), 0., .9); c = mix(c, vec3(.115, .095, .072), gDirt);
      float dz = uDmg.x * smoothstep(-1.2, -2.1, vOP.z) + uDmg.y * smoothstep(1.2, 2.1, vOP.z) + uDmg.z * smoothstep(-.5, -.85, vOP.x) + uDmg.w * smoothstep(.5, .85, vOP.x); float sc = smoothstep(.62, .72, texture2D(uNoise, vec2(vOP.z * .35, vOP.y * 5.)).r + dz * .42 - .12) * step(.02, dz); c = mix(c, vec3(.30, .30, .31), sc * .85); gDirt = max(gDirt, sc * .8); diffuseColor.rgb = c; }`,
    rough: 'roughnessFactor = mix(roughnessFactor, .85, gDirt); metalnessFactor *= 1. - gDirt;',
    normal: /* glsl */`{ vec2 q = (abs(vON.y) > .6 ? vOP.xz : abs(vON.x) > .6 ? vOP.zy : vOP.xy) * 37.; float k = uFlake * (1. - smoothstep(.02, .11, max(length(dFdx(q)), length(dFdy(q))))); if (k > .001) { vec3 fl = texture2D(uNoise, q).rgb * .5 + texture2D(uNoise, mat2(.8, .6, -.6, .8) * q * 1.37).rgb * .5 - .5; normal = normalize(normal + fl * k * .16); } }`,
    ibl: (live ? `clearcoatRadiance *= (1. - gDirt * .92) * 1.45; irradiance *= .82;` : `radiance *= 1. - gDirt * .8;`), key: 'v5' + rich,
  });
  const glass = mk('glass', new THREE.MeshStandardMaterial({ color: 0x050708, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), { out: 'float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.) * .75; if (!gl_FrontFacing) { outgoingLight *= .15; diffuseColor.a *= .4; } else diffuseColor.a = clamp(diffuseColor.a + fr, 0., 1.); outgoingLight = outgoingLight * 1.35;' });
  const lens = mk('lens', new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.03, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), { out: 'diffuseColor.a = .05 + pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.) * .6;' });
  const M: Mats = {
    paint, glass, lens, black: s('black', 0x0d0e0f, 0.75, 0, c.id === 'vento' ? { fPars: 'uniform float uSeat;', color: 'if (uSeat > .5 && vOP.y > .82 && vOP.z < -.6 && vOP.z > -1.2 && abs(vOP.x) < .8) discard;', key: 'wip' } : {}), /* its wipers would poke through the glass from inside */ gap: s('gap', 0x030303, 1), seal: s('seal', 0x08090a, 0.35), blacktrim: s('blacktrim', 0x131416, 0.42, 0, { ...grain, rough: 'roughnessFactor += (g3(vOP) - .5) * .15;' }),
    tyre: s('tyre', 0x141414, 0.86, 0, { uniforms: {}, fPars: 'uniform float uDirt; uniform vec4 uBand;', key: 'bd', color: '{ float rr = length(vOP.yz); vec4 n = texture2D(uNoise, vec2(atan(vOP.y, vOP.z) * 1.3, vOP.x * 2.)); diffuseColor.rgb *= .8 + .5 * n.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .058, .045), uDirt * n.r * .6); if (abs(vON.x) > .7 && rr > .285 && rr < .3 && fract(atan(vOP.y, vOP.z) * 1.6) < .42) diffuseColor.rgb += .05 * step(.45, n.b); if (uBand.w < 1.) { float ba = fwidth(rr) + .0004, an = fract(atan(vOP.y, vOP.z) / 6.28318 * 2.); diffuseColor.rgb = mix(diffuseColor.rgb, uBand.rgb, (1. - smoothstep(.0045, .0045 + ba, abs(rr - uBand.w))) * step(.6, abs(vON.x)) * step(.09, an) * step(an, .91) * (.75 + .3 * n.g)); } }' }),
    rim: s('rim', c.rim, 0.28, 0.85), disc: s('disc', 0x8a8c8e, 0.32, 0.95, { rough: '{ float r = length(vOP.yz), a = atan(vOP.y, vOP.z); roughnessFactor += .12 * sin(r * 1400.); vec2 q = vec2(fract(a * 5.73 + floor(r * 46.) * .5) - .5, fract(r * 46.) - .5); if (length(q * vec2(r * .175 * 46., 1.)) < .17 && abs(vON.x) > .7) { metalnessFactor = 0.; diffuseColor.rgb *= .05; } }' }), carbon: (() => { const m = live ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 }); return mk('carbon', m, { color: /* glsl */`{ vec2 q = (abs(vON.y) > .6 ? vOP.xz : abs(vON.x) > .6 ? vOP.zy : vOP.xy) * 150.; vec2 i = floor(q), f = fract(q); float t = step(mod(i.x + i.y, 4.), 1.5), s = t > .5 ? sin(f.x * 3.1416) : sin(f.y * 3.1416), k = 1. - smoothstep(.25, .9, max(length(dFdx(q)), length(dFdy(q)))); diffuseColor.rgb = mix(vec3(.007), vec3(.062), mix(.45, mix(.16, 1., t) * (.5 + .5 * s), k)); }` }); })(), steel: s('steel', 0x55585a, 0.5, 0.8), caliper: s('caliper', c.caliper, 0.35, 0.1), chrome: s('chrome', 0xd5d8da, 0.07, 1), badge: s('badge', 0xc59a3c, 0.25, 0.9), trim: s('trim', 0x9b9ea1, 0.3, 0.9),
    leather: s('leather', 0x17181a, 0.62, 0, { ...grain, rough: 'roughnessFactor += (g3(vOP * 2.) - .5) * .35;' }), leather2: s('leather2', c.trim, 0.58, 0, { ...grain, rough: 'roughnessFactor += (g3(vOP * 2.) - .5) * .35;' }), carpet: s('carpet', 0x0c0c0d, 1), headliner: s('headliner', 0x8f8a7f, 0.95),
    mesh: s('mesh', 0x08090a, 0.6, 0, { color: '{ vec2 q = abs(vON.x) > .7 ? vOP.zy : vOP.xy; q *= vec2(55., 64.); q.x += floor(q.y) * .5; vec2 f = fract(q) - .5; float h = smoothstep(.34, .42, max(abs(f.x) * .9 + abs(f.y) * .5, abs(f.y))); float far = smoothstep(4., 12., length(vWP - cameraPosition)); diffuseColor.rgb = mix(vec3(.001), vec3(.035), mix(h, .3, far)); }' }),
    lampbowl: s('lampbowl', 0x5c6064, 0.3, 0.6), mirror: s('mirror', 0xf2f5f6, 0.02, 1, { vMain: 'vAO = 1.;', fPars: MIRROR.pars + 'uniform vec4 uMir; float gRim;', normal: /* glsl */`{ vec2 m = vec2(abs(vOP.x) - uMir.x, vOP.y - uMir.y); gRim = 0.; if (uRearOn < .5 && abs(vOP.x) > .45) { gRim = smoothstep(.80, .90, length(m / uMir.zw)); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, rt = normalize(cross(up, normal)); normal = normalize(normal + up * m.y * 5.5 + rt * m.x * sign(vOP.x) * 2.2); } }`, out: MIRROR.out + 'outgoingLight *= 1. - .93 * gRim;', uniforms: REAR, key: 'ao3' }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), plate: s('plate', 0xffffff, 0.45, 0, { fPars: 'uniform float uHeadL;', out: 'outgoingLight += diffuseColor.rgb * uHeadL * .11;' }), script: s('script', 0xe6eaec, 0.4, 0.25, {}, { transparent: true, alphaTest: 0.35 }),
    headlight: s('headlight', 0xdfe6ec, 0.12, 0, { fPars: 'uniform float uHeadL;', out: 'outgoingLight += vec3(1., .97, .92) * (uHeadL * 9. + .02);' }), drl: s('drl', 0xffffff, 0.2, 0, { fPars: 'uniform float uHeadL;', out: 'outgoingLight += vec3(.92, .96, 1.) * (1.6 + uHeadL * 2.5);' }),
    tail: s('tail', 0x5a0605, 0.15, 0, { fPars: 'uniform float uTailL; uniform vec2 uInd;', out: 'outgoingLight += vec3(1., .035, .012) * uTailL * mix(1., .72 + .5 * abs(fract(vOP.x * 52.) - .5) * 2., 1. - smoothstep(.12, .4, fwidth(vOP.x * 52.)));' }),
    gauges: s('gauges', 0x000000, 0.2, 0, { fPars: 'uniform sampler2D tS; varying vec2 vU2;', vPars: 'varying vec2 vU2;', vMain: 'vU2 = uv;', out: 'outgoingLight = outgoingLight * .4 + pow(texture2D(tS, vU2).rgb, vec3(2.2)) * 1.1;', uniforms: { tS: { value: dash?.gauges ?? null } } }), nav: s('nav', 0x000000, 0.2, 0, { fPars: 'uniform sampler2D tS; varying vec2 vU2;', vPars: 'varying vec2 vU2;', vMain: 'vU2 = uv;', out: 'outgoingLight = outgoingLight * .4 + pow(texture2D(tS, vU2).rgb, vec3(2.2)) * 1.0;', uniforms: { tS: { value: dash?.nav ?? null } } }),
  };
  (M.script as THREE.MeshStandardMaterial).alphaMap = null; (M.script as THREE.MeshStandardMaterial).map = scriptTex(c.maker); (M.script as any).map.repeat.set(1, 1);
  return M;
}
const col = (h: string) => new THREE.Color(h);
/** The coloured ring on the tyre wall tells the rubber: yellow for sport, blue for wet, none for road. */
const BAND = { road: '', sport: '#e8b400', wet: '#2f7fd6' };
/** Applies a garage build to a material set. */
export function dress(M: Mats, u: CarU, b: Build, c: CarSpec, size: number) {
  const old = u.tLiv.value; u.uLiv.value = b.livery === 'none' ? 0 : c.wid / 2; u.tLiv.value = b.livery === 'none' ? null : getLivery(c, b, size); freeLivery(old); const bc = new THREE.Color(BAND[b.tyre] || '#000'); u.uBand.value.set(bc.r, bc.g, bc.b, BAND[b.tyre] ? c.Rf - 0.024 : 1);
  const p = M.paint as THREE.MeshPhysicalMaterial, base = col(b.paint); u.uPaint.value.copy(base); const F = { gloss: [0.0, 0.42, 0, 1, 0.02], metallic: [0.45, 0.34, 0.55, 1, 0.025], pearl: [0.35, 0.4, 0.8, 1, 0.02], satin: [0.45, 0.42, 0.12, 0.35, 0.35], matte: [0.1, 0.62, 0, 0, 0.6] }[b.finish] as number[]; p.metalness = F[0]; p.roughness = F[1]; u.uFlake.value = F[2]; if ('clearcoat' in p) { p.clearcoat = Math.max(0.02, F[3]); p.clearcoatRoughness = F[4]; } else (p as any).roughness = Math.max(0.16, F[1] * (F[3] > 0.5 ? 0.6 : 1));
  const hsl = { h: 0, s: 0, l: 0 }; base.getHSL(hsl); u.uFlip.value.setHSL(b.finish === 'pearl' ? (hsl.h + 0.09) % 1 : hsl.h, Math.min(1, hsl.s * 1.05), hsl.l * (b.finish === 'metallic' ? 0.55 : b.finish === 'pearl' ? 0.8 : 0.9)); u.uStripe.value = { none: 0, single: 1, twin: 2, side: 3 }[b.stripe]; u.uStripeCol.value.set(b.stripeCol);
  (M.rim as THREE.MeshStandardMaterial).color.set(b.rim); (M.caliper as THREE.MeshStandardMaterial).color.set(b.caliper); (M.leather2 as THREE.MeshStandardMaterial).color.set(b.trim); M.glass.opacity = c.id === 'classica' ? 0.04 + b.tint * 0.5 : 0.10 + b.tint * 0.6; const pl = M.plate as THREE.MeshStandardMaterial; if (pl.userData.t !== b.plate) { pl.map?.dispose(); pl.map = plateTex(b.plate || 'ALTAVIA'); pl.userData.t = b.plate; pl.needsUpdate = true; }
}
