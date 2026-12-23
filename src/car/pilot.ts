import * as THREE from 'three';
import { glb } from '../core/assets';
import { clamp, damp } from '../core/math';
import { enhance } from '../render/shared';
import { CarU, F_PARS, IBL, REFL, V_MAIN, V_PARS } from './materials';
import type { Vehicle } from './physics';
import type { Build, CarSpec } from './specs';
import { stock } from './specs';
import pose from './pilot.json';

const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
/** Joints of the figure as it was sculpted. Left and right: 0 is the left arm. */
const side = (a: number[], i: number) => new THREE.Vector3(i ? a[0] : -a[0], a[1], a[2]);
const REST = { neck: v3(pose.neck), S: [0, 1].map(i => side(pose.shoulder, i)), E: [0, 1].map(i => side(pose.elbow, i)), W: [0, 1].map(i => side(pose.wrist, i)), wheel: v3(pose.wheel) };
const UP = REST.S[0].distanceTo(REST.E[0]), FO = REST.E[0].distanceTo(REST.W[0]), TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pose.tilt), TILTI = TILT.clone().invert();
/** Which way each upper arm and forearm pointed. */
const WAS = [REST.S.map((s, i) => REST.E[i].clone().sub(s).normalize()), REST.E.map((e, i) => REST.W[i].clone().sub(e).normalize())];
/** The wrists as seen from the wheel, before it is tilted. */
const GRIP = REST.W.map(w => w.clone().sub(REST.wheel).applyQuaternion(TILTI));
/** Where the base of the neck and the hub of the steering wheel are in each car, how far out the hands hold the rim, the size of the figure and the gear lever, if a hand goes there. */
interface Seat { at: [number, number, number]; hub: [number, number, number]; rim: number; k: number; lever?: [number, number, number] }
export const SEATS: Record<string, Seat> = {
  serano: { at: [-0.355, 0.865, 0.300], hub: [-0.355, 0.775, -0.300], rim: 0.178, k: 0.95 }, vento: { at: [-0.36, 0.790, 0.008], hub: [-0.36, 0.735, -0.560], rim: 0.178, k: 0.92 }, classica: { at: [-0.33, 0.865, 0.580], hub: [-0.33, 0.785, -0.020], rim: 0.178, k: 0.95, lever: [0, 0.735, 0.100] },
  strale: { at: [-0.34, 0.718, 0.085], hub: [-0.34, 0.740, -0.400], rim: 0.15, k: 0.92 }, ardito: { at: [-0.34, 0.832, 0.800], hub: [-0.34, 0.860, 0.280], rim: 0.15, k: 0.95 }, zefiro: { at: [-0.25, 0.655, 0.160], hub: [-0.25, 0.620, -0.320], rim: 0.15, k: 0.90 },
};
const parts = new Map<string, THREE.BufferGeometry>(); let file: Promise<THREE.Group> | undefined;
/** One outfit at one level of detail as a single shape. */
function outfit(g: THREE.Group, old: boolean, lod: number) {
  const id = `${old}${lod}`; let G = parts.get(id); if (G) return G; const P: number[] = [], N: number[] = [], C: number[] = [], J: number[] = [], W: number[] = [], ix: number[] = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(); g.updateMatrixWorld(true);
  for (const n of old ? ['suit', 'plain', 'open'] : ['suit', 'hans', 'full']) { let o: any = null; g.traverse((q: any) => { if (q.isMesh && (q.name === `${n}_${lod}` || q.parent?.name === `${n}_${lod}`)) o = q; }); if (!o) continue; const q = o.geometry as THREE.BufferGeometry, a = q.attributes, k = P.length / 3; nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position as any, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal as any, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i), 1); for (let c = 0; c < 4; c++) { J.push((a.skinIndex as any).getComponent(i, c)); W.push((a.skinWeight as any).getComponent(i, c)); } } const x = q.index!; for (let i = 0; i < x.count; i++) ix.push(x.getX(i) + k); }
  G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); G.setIndex(ix); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.1, -0.25), 0.9); parts.set(id, G); return G;
}
/** The lettering on the visor strip, chest and sleeves. */
let word: THREE.Texture | undefined;
function lettering() { if (word) return word; const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '700 74px "Alta Wide", "Alta", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALTAVIA', 256, 52, 490); word = new THREE.CanvasTexture(c); word.anisotropy = 8; return word; }

const PARS = /* glsl */`varying float vId; uniform vec3 uSuit, uTrim, uHelm, uHelm2, uGloveC, uBeltC, uVis; uniform float uArt, uOld, uLit; uniform vec3 uHd; uniform sampler2D tWord; uniform float uCab; float pR, pM, pCloth, pSheen;
float band(float d, float w){ float a = fwidth(d) + 1e-5; return smoothstep(w + a, w - a, abs(d)); }
float above(float d){ float a = fwidth(d) + 1e-5; return smoothstep(-a, a, d); }
float wordAt(vec2 q, vec2 size){ q = q / size + .5; if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) return 0.; return texture2D(tWord, q).r; }`;
/** Each material of the figure is told apart by a number on its points. */
const LOOKS = /* glsl */`{
  float id = floor(vId * 16. + .5); vec3 p = vOP, h = vOP - uHd, c; pR = .9; pM = 0.; pCloth = 0.; pSheen = 0.; float ax = abs(p.x);
  if (id < .5) { // race suit: dark body, coloured flanks and sleeves with a fine piping
    float arm = smoothstep(.168, .180, ax + max(0., -p.y - .05) * .12), under = ax + p.y * .16 - .118; float inTorso = step(p.y, -.075) * step(-.36, p.y) * (1. - arm);
    float flank = above(under) * inTorso, pipe = band(under, .0032) * inTorso; float yp = band(p.y + .085 - ax * .28, .0032) * step(ax, .105) * step(p.z, .02);
    float along = -p.z, sl = arm * band(along - .150, .030), sp = arm * max(band(along - .188, .004), band(along - .112, .004));
    c = mix(uSuit, uTrim, max(flank, sl)); c = mix(c, vec3(.78), max(max(pipe, yp), sp) * .9);
    float w = 0.; if (vON.z < -.35 && ax < .2) w = wordAt(vec2(-p.x, p.y + .158), vec2(.074, .017)); c = mix(c, vec3(.86), w);
    pCloth = 1.; pSheen = .5; pR = .86;
  } else if (id < 1.5) { c = uBeltC; pCloth = 2.; pR = .72; }
  else if (id < 2.5) { c = vec3(.014); pR = .55; }
  else if (id < 3.5) { // painted helmet
    float a = atan(h.x, -h.z), s = abs(h.x), top = h.y; c = uHelm;
    if (uArt < .5) { float q = s - .030 - .012 * smoothstep(.1, -.12, h.z); c = mix(uHelm2, c, above(q)); c = mix(c, vec3(.9), band(q - .008, .0035)); float f = top + .052 + .55 * h.z; c = mix(c, uHelm2, band(f, .016) * step(.05, s)); c = mix(c, vec3(.9), band(f - .023, .0028) * step(.05, s)); }
    else if (uArt < 1.5) { float q = top - .052 - .42 * h.z; c = mix(uHelm2, c, above(q)); c = mix(c, vec3(.9), band(q, .0045)); c = mix(c, uHelm2, band(q - .030, .006)); }
    else if (uArt < 2.5) { float z = abs(fract((h.z * .8 + top * .55 + s * .35) * 7.5) - .5) - .25; c = mix(c, uHelm2, above(z) * smoothstep(-.06, -.055, -top + .02)); c = mix(c, vec3(.9), band(s, .010)); }
    else if (uArt < 3.5) { float q = s - .024; c = mix(uHelm2, c, above(q)); c = mix(c, uHelm2, band(s - .038, .0035)); } // the plain old way: one stripe and two lines
    else if (uArt < 4.5) { float q = top - .035 - .10 * h.z; c = mix(c, uHelm2, band(q - .040, .013)); c = mix(c, uHelm2, band(q - .068, .0055)); c = mix(c, uHelm2, band(q + .095, .012)); }
    else if (uArt < 5.5) { float v = (top - .052) / .021, u = a * 3.8197; vec2 w = fwidth(vec2(v, u)) + 1e-4; if (abs(a) > 2.9) w.y = .05; vec2 t = clamp((abs(fract(vec2(v, u) * .5) - .5) - .25) / w, -.5, .5); float k = .5 - 2. * t.x * t.y; c = mix(c, uHelm2, k * smoothstep(-w.x, w.x, v) * smoothstep(2. + w.x, 2. - w.x, v)); c = mix(c, uHelm2, band(v + .35, .13) + band(v - 2.35, .13)); }
    pR = .16; pM = .05;
  } else if (id < 4.5) { float fz = pow(1. - abs(dot(normalize(vViewPosition), normalize(vNormal))), 1.5); c = mix(uVis, uVis.brg * vec3(.9, .8, 1.3) + vec3(.02, .0, .06), fz * (1. - uOld) * .8); pR = .05; pM = .86; float st = h.y - .0365 - .75 * h.x * h.x; if (uOld < .5) { float k = above(st); c = mix(c, uHelm2 * .9 + .01, k); pM *= 1. - k; pR = mix(pR, .3, k); c = mix(c, vec3(.92), wordAt(vec2(-h.x, st - .0095), vec2(.082, .0135)) * step(h.z, 0.)); } }
  else if (id < 5.5) { vec2 q = (abs(vON.y) > .6 ? p.xz : abs(vON.x) > .6 ? p.zy : p.xy) * 190.; float t = step(mod(floor(q.x) + floor(q.y), 4.), 1.5), k = 1. - smoothstep(.25, .9, max(length(dFdx(q)), length(dFdy(q)))); c = vec3(mix(.022, mix(.010, .05, t), k)); pR = .24; }
  else if (id < 6.5) { c = uGloveC; pR = .55; pCloth = 3.; }
  else if (id < 7.5) { c = uOld > .5 ? vec3(.60, .47, .25) : vec3(.62); pR = .22; pM = 1.; }
  else { c = uOld > .5 ? mix(uTrim, vec3(.05), .45) : vec3(.045); pCloth = 4.; pR = .95; pSheen = .4; }
  if (pCloth > .5) { vec2 q = abs(vON.x) > .6 ? p.zy : p.xy; float f = pCloth > 3.5 ? 260. : pCloth > 2.5 ? 40. : pCloth > 1.5 ? 420. : 60.; vec4 n = texture2D(uNoise, q * f * .11); float k = 1. - smoothstep(.2, 1., fwidth(q.x * f * .11) * 9.); c *= .88 + .24 * mix(.5, n.g, k); if (pCloth > 3.5) c *= 1. - .10 * k * (.5 + .5 * sin(p.y * 1400.)); }
  diffuseColor.rgb = c; }`;
function material(u: CarU, own: Record<string, { value: any }>, live: boolean) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); if (live) (m as any).defines = { ...(m as any).defines, USE_LIVE: '' }; m.name = 'driver';
  return enhance(m, { vPars: V_PARS + 'varying float vId;', vMain: V_MAIN + 'transformed = position; vId = color.g;', fPars: F_PARS + PARS, color: LOOKS, rough: 'roughnessFactor = pR; metalnessFactor = pM;', ibl: IBL + 'radiance *= .85;', out: 'outgoingLight += (diffuseColor.rgb * (1. - .5 * metalnessFactor) + .004) * uFogCol * (uCab * 2.2 + .12 * uOpen) * uLit * (.25 + .75 * vAO) * (.75 + .45 * inverseTransformDirection(normal, viewMatrix).y); outgoingLight += diffuseColor.rgb * uFogCol * pSheen * .5 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.) * vAO;', uniforms: { ...REFL, ...u, ...own }, key: 'driver2' + (live ? 'L' : 'S') });
}
/** Helmet designs, in the order the shader numbers them. */
export const ARTS = [['stripe', 'Stripe'], ['swoop', 'Swoop'], ['flash', 'Flash'], ['lines', 'Lines'], ['bands', 'Bands'], ['chequer', 'Chequer'], ['plain', 'Plain']] as const;
export interface Outfit { suit: string; trim: string; helm: string; helm2: string; glove: string; belt: string; visor: string; art: number; open: boolean }
const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11, hex = (c: THREE.Color) => '#' + c.getHexString();
/** What the driver wears: chosen in the garage, or taken from the colours of the car. me: the player, who always gets the dark suit. */
export function outfitFor(id: string, b: Build, me: boolean): Outfit {
  const old = id === 'classica', paint = new THREE.Color(b.paint), second = new THREE.Color(b.livery === 'none' && b.stripe === 'none' ? '#e9e6dd' : b.stripeCol); if (Math.abs(lum(paint) - lum(second)) < 0.03 && Math.abs(paint.r - second.r) + Math.abs(paint.b - second.b) < 0.1) second.set(lum(paint) > 0.25 ? '#17191c' : '#e9e6dd');
  const bright = lum(second) > lum(paint) ? second : paint, dark = bright === second ? paint : second, n = me ? 0 : b.num % SUITS.length; const trim = n === 1 ? dark : lum(bright) < 0.03 ? new THREE.Color('#c9cdd0') : bright;
  const o: Outfit = old ? { suit: '#6a604a', trim: hex(dark), helm: '#e9e3d2', helm2: hex(paint), glove: '#7d4f2a', belt: '#2b2622', visor: '#8a5a1c', art: 3, open: true } : { suit: SUITS[n], trim: hex(trim), helm: hex(bright), helm2: hex(dark), glove: n === 1 ? '#c4231a' : '#1a1b1e', belt: me ? '#a3170f' : ['#a3170f', '#1a1b1e', '#d8a015', '#1a1b1e', '#1f4e8c'][n], visor: ['#b9742c', '#5d7fa6', '#3a3d42', '#a08a3a'][b.num % 4], art: b.num % 3, open: false };
  if (b.mine) { o.helm = b.helm; o.helm2 = b.helm2; o.suit = b.suit; o.trim = b.trim2; o.glove = b.glove; if (b.visor[0] === '#') o.visor = b.visor; } const k = ARTS.findIndex(a => a[0] === b.art); if (k >= 0) o.art = k; if (b.hat !== 'auto') o.open = b.hat === 'open'; return o;
}
const SUITS = ['#16181d', '#e4e1d8', '#1b2a45', '#8f1a14', '#2c2f35'], q0 = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1);

/** The person at the wheel. Hands stay on the rim, elbows bend to follow, and the head looks into the corner. */
export class Pilot {
  root = new THREE.Group(); private bones = Array.from({ length: 8 }, () => new THREE.Bone()); private skel: THREE.Skeleton; private mesh: THREE.SkinnedMesh[] = []; private src?: THREE.Group; private open: boolean; private mat: THREE.MeshStandardMaterial; private seat: Seat;
  readonly own = { uSuit: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() }, uHelm: { value: new THREE.Color() }, uHelm2: { value: new THREE.Color() }, uGloveC: { value: new THREE.Color() }, uBeltC: { value: new THREE.Color() }, uVis: { value: new THREE.Color() }, uArt: { value: 0 }, uOld: { value: 0 }, uLit: { value: 1.25 }, uHd: { value: v3(pose.head) }, tWord: { value: lettering() } };
  private look = 0; private nod = 0; private roll = 0; private lat = 0; private lon = 0; private u0 = 0; private gear = 1; private shift = 9; private wheel = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  constructor(private c0: CarSpec, u: CarU, live: boolean) { const c = c0;
    this.open = c.id === 'classica'; this.seat = SEATS[c.id] || SEATS.serano; this.mat = material(u, this.own, live); this.root.name = 'driver'; if (c.id === 'classica') this.own.uLit.value = 2.3; /* its small windows let in little light */ const at = [REST.neck.clone().setY(-0.3), REST.neck, REST.S[0], REST.S[1], REST.E[0], REST.E[1], REST.W[0], REST.W[1]];
    this.skel = new THREE.Skeleton(this.bones, at.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))); this.root.position.set(...this.seat.at); this.root.scale.setScalar(this.seat.k); this.wheel.set(...this.seat.hub).sub(this.root.position).divideScalar(this.seat.k); this.place();
  }
  async load(levels: number[]) {
    const g = this.src = await (file ??= glb('models/driver.glb').then((x: any) => x.scene)); for (const l of levels) { if (this.mesh[l]) continue; const m = new THREE.SkinnedMesh(outfit(g, this.open, l), this.mat); m.name = 'driver' + l; m.bindMode = 'detached'; m.bind(this.skel, new THREE.Matrix4()); /* joints are kept in the figure's own axes; the mesh itself carries them into the world */ m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; this.root.add(m); this.mesh[l] = m; }
    this.pose(0);
  }
  show(l: number) { this.mesh.forEach((m, i) => { if (m) m.visible = i === l; }); }
  /** Middle of the head in the car's own axes, and its size: enough to show someone in there from far away. */
  readonly head = new THREE.Vector4(); private place() { const p = v3(pose.head).multiplyScalar(this.seat.k).add(this.root.position); this.head.set(p.x, p.y, p.z, 0.145 * this.seat.k); }
  /** Puts on the suit and the helmet. */
  dress(b: Build, me: boolean) {
    const o = this.own, w = outfitFor(this.c0.id, { ...stock(this.c0), ...b }, me); o.uSuit.value.set(w.suit); o.uTrim.value.set(w.trim); o.uHelm.value.set(w.helm); o.uHelm2.value.set(w.helm2); o.uGloveC.value.set(w.glove); o.uBeltC.value.set(w.belt); o.uVis.value.set(w.visor); o.uArt.value = w.art; o.uOld.value = w.open ? 1 : 0;
    if (w.open !== this.open) { this.open = w.open; if (this.src) this.mesh.forEach((m, l) => { if (m) m.geometry = outfit(this.src!, w.open, l); }); }
  }
  /** Places the joints for a given turn of the wheel in radians. */
  private pose(turn: number, reach = 0) {
    const B = this.bones, hold = clamp(turn, -1.25, 1.25), lean = this.roll, dr = this.seat.rim / this.seat.k - pose.rim; q0.setFromEuler(this.e.set(this.lon * 0.012, 0, lean)); this.a.copy(REST.neck).setY(-0.3); B[0].matrixWorld.compose(this.a, q0, one);
    const torso = (p: THREE.Vector3, out: THREE.Vector3) => out.copy(p).sub(this.a).applyQuaternion(q0).add(this.a); const neck = torso(REST.neck, this.b); this.q.setFromEuler(this.e.set(this.nod, this.look, lean * 0.4 + this.look * 0.10, 'YXZ')); B[1].matrixWorld.compose(neck, this.q, one);
    for (let i = 0; i < 2; i++) {
      const S = torso(REST.S[i], new THREE.Vector3()), W = new THREE.Vector3().copy(GRIP[i]), hq = new THREE.Quaternion().setFromAxisAngle(Z, hold); W.x += i ? dr : -dr; W.applyQuaternion(hq).applyQuaternion(TILT).add(this.wheel); hq.premultiply(TILT).multiply(TILTI);
      if (i && reach > 0 && this.seat.lever) { const L = this.seat.lever; this.c.set(L[0], L[1], L[2]).sub(this.root.position).divideScalar(this.root.scale.x); this.c.y += 0.04; this.c.z += 0.10; W.lerp(this.c, reach); W.y += 0.05 * Math.sin(reach * Math.PI); hq.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0.3, 1.1)), reach); }
      { const w = this.c.copy(W).sub(S), far = w.length() - (UP + FO) * 0.985; if (far > 0) { S.addScaledVector(w.normalize(), Math.min(far, 0.09)); } } // shoulder follows a long reach
      const d = W.clone().sub(S), L0 = d.length(), L = Math.min(L0, UP + FO - 0.003), t = (UP * UP - FO * FO + L * L) / (2 * L), h = Math.sqrt(Math.max(0, UP * UP - t * t)); d.divideScalar(L0); const pole = new THREE.Vector3(i ? 0.5 : -0.5, -1, 0.15); pole.addScaledVector(d, -pole.dot(d)).normalize(); const E = S.clone().addScaledVector(d, t).addScaledVector(pole, h), aim = (from: THREE.Vector3, to: THREE.Vector3, was: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(was, to.clone().sub(from).normalize());
      B[2 + i].matrixWorld.compose(S, aim(S, E, WAS[0][i]), one); B[4 + i].matrixWorld.compose(E, aim(E, W, WAS[1][i]), one); B[6 + i].matrixWorld.compose(W, hq, one);
    }
  }
  /** Turns the head to a fixed angle, to look at whoever is choosing the helmet. */ gaze?: number;
  update(v: Vehicle, dt: number) {
    const turn = -v.steer * 7.5; if (dt > 0) { const lon = clamp((v.u - this.u0) / Math.max(dt, 1e-3), -14, 14); this.u0 = v.u; this.lon = damp(this.lon, Math.abs(lon) > 13.9 ? 0 : lon, 6, dt); this.lat = damp(this.lat, clamp(v.r * v.u, -14, 14), 6, dt); }
    this.look = damp(this.look, this.gaze ?? clamp(-v.steer * 2.1 - this.lat * 0.012, -0.55, 0.55), 5, dt); this.roll = damp(this.roll, clamp(this.lat * 0.0065, -0.08, 0.08), 7, dt); this.nod = clamp(this.lon * 0.010, -0.09, 0.07) + clamp(v.heave ?? 0, -0.03, 0.03) * 0.7; if (v.gear !== this.gear) { if (v.gear > 0 && this.gear > 0) this.shift = 0; this.gear = v.gear; } this.shift += dt;
    this.pose(turn, this.seat.lever ? Math.sin(clamp(this.shift / 0.7) * Math.PI) ** 0.7 : 0);
  }
  dispose() { this.mat.dispose(); this.skel.dispose(); this.root.removeFromParent(); }
}
