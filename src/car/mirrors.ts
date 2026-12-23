import * as THREE from 'three';
/** What the driver sees behind the car, shared by the cabin mirror and both door mirrors. */
export const REAR = { tRear: { value: null as THREE.Texture | null }, uRearOn: { value: 0 }, uRearVP: { value: new THREE.Matrix4() }, uCarM: { value: new THREE.Matrix3() }, uMN: { value: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)] }, uMC: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uFlank: { value: new THREE.Color() } };
/** Shader pieces that turn a plain glass into a working mirror; needs vOP (place on the car) and vWP. */
export const MIRROR = {
  pars: /* glsl */`uniform sampler2D tRear; uniform float uRearOn; uniform mat4 uRearVP; uniform mat3 uCarM; uniform vec3 uMN[3], uMC[3], uFlank;`,
  out: /* glsl */`if (uRearOn > .5) { int i = vOP.x < -.45 ? 0 : vOP.x > .45 ? 1 : 2; vec3 N = normalize((i == 0 ? uMN[0] : i == 1 ? uMN[1] : uMN[2]) + (vOP - (i == 0 ? uMC[0] : i == 1 ? uMC[1] : uMC[2])) * (i == 2 ? .35 : 1.5)), V = normalize(vWP - cameraPosition) * uCarM, d = reflect(V, N); vec4 c = uRearVP * vec4(uCarM * d, 0.); vec2 q = clamp(c.xy / max(c.w, .01) * .5 + .5, .002, .998); vec3 r = texture2D(tRear, q).rgb * .86;
    if (i == 2) { vec2 a = abs(vec2(d.x, d.y + .035) / d.z) - vec2(.30, .105) + .05; float e = length(max(a, 0.)) + min(max(a.x, a.y), 0.) - .05; r = mix(r * vec3(.86, .9, .9), diffuseColor.rgb * 0. + uFogCol * .012, smoothstep(-.004, .004, e)); }
    else { float s = i == 0 ? -d.x : d.x; r = mix(uFlank * uFogCol * (.45 + .5 * smoothstep(-.1, .06, d.y)), r, smoothstep(-.004, .004, s - .012 - .05 * smoothstep(-.12, -.02, d.y) * 0.)); }
    outgoingLight = r; }`,
};
