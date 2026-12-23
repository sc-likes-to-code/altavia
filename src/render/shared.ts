import * as THREE from 'three';

// House convention: normal maps carry xy in RG and roughness in B; z is rebuilt here.
{ const C = THREE.ShaderChunk as any;
  // shadow edges: the same few samples for every pixel, so soft shade on shiny paint shows no weave
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replaceAll('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'float phi = 0.6;');
 
  C.normal_fragment_maps = C.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 0. ); mapN.z = sqrt( max( .05, 1. - dot( mapN.xy, mapN.xy ) ) );');
  if (!C.normal_fragment_maps.includes('mapN.z = sqrt')) console.error('normal map convention patch failed');
  C.roughnessmap_fragment += '\n#ifdef USE_NORMALMAP_TANGENTSPACE\n roughnessFactor *= texture2D( normalMap, vNormalMapUv ).b;\n#endif'; }

/** Uniforms every material shares. Updated once per frame. */
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uWind: { value: new THREE.Vector2(0.7, 0.35) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.2) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) },
  uFogCol: { value: new THREE.Color(0.6, 0.7, 0.8) }, uFogSun: { value: new THREE.Color(1, 0.8, 0.5) },
  uFogDen: { value: 0.0004 }, uFogH: { value: 0.012 }, uFogBase: { value: 0 },
  uHist: { value: null as THREE.Texture | null }, uHistVP: { value: new THREE.Matrix4() }, uHistCam: { value: new THREE.Vector3() }, uHistFwd: { value: new THREE.Vector3() }, uSSR: { value: 0 },
  uHeadPos: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uHeadDir: { value: new THREE.Vector3(0, 0, -1) }, uHead: { value: 0 },
  uTail: { value: new THREE.Vector4(0, 0, 0, 0) }, uTailDir: { value: new THREE.Vector3(0, 0, 1) },
  uNoise: { value: null as THREE.Texture | null },
  uLamps: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) }, uLampCol: { value: new THREE.Color(1, 0.62, 0.28) },
};

export const FOG_GLSL = /* glsl */`
uniform vec3 uFogCol, uFogSun, uSunDir; uniform float uFogDen, uFogH, uFogBase;
vec3 airFog(vec3 col, vec3 wp, float indoor){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 v = d / max(L, .001);
  float y0 = max(cameraPosition.y - uFogBase, 0.), dy = d.y;
  float k = uFogH * dy; float integ = abs(k) > .001 ? (1. - exp(-k)) / k : 1.;
  float od = uFogDen * L * (1. + 3.2 * exp(-uFogH * y0) * integ);
  od /= 1. + .3 * od;                                  // the far shore keeps some shape in the haze
  float f = (1. - exp(-od)) * (1. - indoor);
  float s = max(dot(v, uSunDir), 0.); vec3 fc = mix(uFogCol, uFogSun, .75 * pow(s, 6.) + .25 * s * s * s);
  return mix(col, fc, f);
}`;

export const HEAD_GLSL = /* glsl */`
uniform vec3 uHeadPos[2]; uniform vec3 uHeadDir; uniform float uHead; uniform vec4 uTail; uniform vec3 uTailDir; uniform vec4 uLamps[8]; uniform vec3 uLampCol;
vec3 localLights(vec3 wp, vec3 n){
  vec3 c = vec3(0.);
  if (uHead > .01) for (int i = 0; i < 2; i++) {
    vec3 d = wp - uHeadPos[i]; float r2 = dot(d, d); vec3 l = d / sqrt(r2);
    float ca = dot(l, uHeadDir); vec3 rt = normalize(cross(uHeadDir, vec3(0., 1., 0.))); float up = l.y - uHeadDir.y;
    float beam = smoothstep(.80, .985, ca) * (1. - smoothstep(-.012, .03, up) * .93), nl = max(dot(n, -l), 0.);
    c += vec3(1., .97, .9) * uHead * beam * 430. / (r2 + 30.) * (nl * .85 + .08);
    // main beam: carries down the road and catches trees, walls and rock at the next bend
    float far = smoothstep(.90, .998, ca) * smoothstep(6., 26., sqrt(r2)) * (1. - smoothstep(.02, .22, up) * .9);
    c += vec3(1., .96, .88) * uHead * far * 44. / (sqrt(r2) + 22.) * exp(-r2 / 40000.) * (nl * .4 + .3);
  }
  if (uTail.w > .01) { vec3 d = wp - uTail.xyz; float r2 = dot(d, d); vec3 l = d / sqrt(r2); c += vec3(1., .03, .015) * uTail.w * smoothstep(-.1, .7, dot(l, uTailDir)) / (r2 + 1.2) * (max(dot(n, -l), 0.) * .8 + .1); }
  for (int i = 0; i < 8; i++) { vec4 q = uLamps[i]; if (q.w <= 0.) continue; vec3 d = q.xyz - wp; float r2 = dot(d, d); if (r2 > 900.) continue; float w = 1. - r2 / 900.; c += uLampCol * q.w * w * w / (r2 + 2.5) * (max(dot(n, d / sqrt(r2)), 0.) * .8 + .2); }
  return c;
}`;

/** Screen-space reflection against last frame (rgb = colour, a = view depth). */
export const SSR_GLSL = /* glsl */`
uniform sampler2D uHist; uniform mat4 uHistVP; uniform vec3 uHistCam, uHistFwd; uniform float uSSR;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec4 ssr(vec3 wp, vec3 dir, float rough, float maxD){
  if (uSSR < .5) return vec4(0.);
  float N = uSSR > 1.5 ? 26. : 14.; float j = .5 + (.5 * ign(gl_FragCoord.xy) - .25) * smoothstep(0., .1, rough); float t0 = 0.; vec2 lu = vec2(-1.); // last point seen in front of the scene: used when a ray finds nothing, so misses match hits
  for (float i = 0.; i < N; i++) {
    float f = (i + j) / N, t = maxD * f * f + .12;
    vec3 p = wp + dir * t; vec4 c = uHistVP * vec4(p, 1.); if (c.w < .1) return vec4(0.);
    vec2 uv = c.xy / c.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0.) break;
    float z = dot(p - uHistCam, uHistFwd), sz = textureLod(uHist, uv, 0.).a; float dz = z - sz;
    if (dz > 0.) {
      if (dz > (sz < 9. ? (t - t0) * .9 + .12 : (t - t0) * 1.6 + .6 + sz * .02)) { t0 = t; continue; }
      float a = t0, b = t; for (int k = 0; k < 5; k++) { float m = .5 * (a + b); vec3 q = wp + dir * m; vec4 e = uHistVP * vec4(q, 1.); vec2 w = e.xy / e.w * .5 + .5; if (dot(q - uHistCam, uHistFwd) > textureLod(uHist, w, 0.).a) { b = m; uv = w; } else a = m; }
      vec2 edge = smoothstep(vec2(0.), vec2(.14, .05), uv) * smoothstep(vec2(0.), vec2(.14, .10), 1. - uv);
      return vec4(min(textureLod(uHist, uv, rough * 9. + min(b * .02, 1.2)).rgb, vec3(12.)), edge.x * edge.y);
    }
    t0 = t; lu = uv;
  }
  if (lu.x < 0.) return vec4(0.);
  vec2 ed = smoothstep(vec2(0.), vec2(.14, .05), lu) * smoothstep(vec2(0.), vec2(.14, .10), 1. - lu);
  return vec4(min(textureLod(uHist, lu, rough * 9. + 1.2).rgb, vec3(12.)), ed.x * ed.y);
}`;

export interface Patch {
  /** GLSL before main() in the vertex / fragment shader. */
  vPars?: string; fPars?: string;
  /** Replaces #include <begin_vertex> tail; `transformed` is the local position. */
  vMain?: string;
  /** Runs after map_fragment; may edit diffuseColor. */
  color?: string;
  /** Runs after roughness; may edit roughnessFactor / metalnessFactor. */
  rough?: string;
  /** Runs after normal maps; may edit `normal` (view space). */
  normal?: string;
  /** Runs after image-based lighting; may edit radiance / irradiance. */
  ibl?: string;
  /** Runs on outgoingLight before output. */
  out?: string;
  indoor?: string;
  uniforms?: Record<string, { value: any }>;
  key?: string;
}
let uid = 0;
/** Adds atmosphere, headlights and lamps (plus optional custom code) to a standard material. */
export function enhance<T extends THREE.Material>(m: T, p: Patch = {}): T {
  const key = p.key ?? 'e' + uid++;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, p.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime; uniform vec2 uWind;\n${p.vPars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vWP = (modelMatrix * q).xyz; }`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime, uWet, uRain, uSnow; uniform vec3 uSunCol; uniform sampler2D uNoise;\n${FOG_GLSL}\n${HEAD_GLSL}\n${p.fPars || ''}`);
    if (p.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${p.color}`);
    if (p.rough) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.rough}`);
    if (p.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal}`);
    if (p.ibl) f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${p.ibl}`);
    f = f.replace('#include <opaque_fragment>', `
      { vec3 wn = inverseTransformDirection(normal, viewMatrix); outgoingLight += localLights(vWP, wn) * (diffuseColor.rgb * (1. - .5 * metalnessFactor) + .02); }
      ${p.out || ''}
      if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = vec3(0.); outgoingLight = clamp(outgoingLight, 0., 80.); // one bad pixel would bloom into a coloured blob
      outgoingLight = airFog(outgoingLight, vWP, ${p.indoor || '0.'});
      #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', '');
    sh.fragmentShader = f;
  };
  return m;
}
export function std(params: THREE.MeshStandardMaterialParameters, patch: Patch = {}) { return enhance(new THREE.MeshStandardMaterial(params), patch); }
