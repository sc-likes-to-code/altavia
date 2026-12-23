import type { Livery } from './livery';
export interface CarSpec {
  id: string; name: string; maker: string; year: string; blurb: string; layout: string; engine: string; cyl: number; bank: 'flat' | 'v' | 'inline';
  mass: number; front: number; wb: number; tf: number; tr: number; cg: number; izz: number; Rf: number; Rr: number; ax: [number, number]; len: number; wid: number;
  ai: number; mu: number; ap: number; kp: number; cf: number; cr: number; rollF: number;
  idle: number; red: number; torque: [number, number][]; peak: number; gears: number[]; rev: number; final: number; shift: number; drive: [number, number]; lsd: number; ie: number;
  brake: number; bias: number; cda: number; cl: number; lock: number; stiff: number;
  cam: { hood: [number, number, number]; cock: [number, number, number]; chase: [number, number] };
  sound: { base: number; bright: number; rasp: number; turbo: number }; paint: string; paints?: string[]; caliper: string; trim: string; rim: string; spokes: string;
}
export const CARS: CarSpec[] = [
  { id: 'serano', maker: 'Serano', name: 'GT-S', year: '2026', blurb: 'Rear engine, 9,000 rpm and a chassis that talks all the time.', layout: 'Rear engine, rear drive', engine: '4.0 flat-six', cyl: 6, bank: 'flat',
    mass: 1435, front: 0.4, wb: 2.45, tf: 1.58, tr: 1.55, cg: 0.44, izz: 2050, Rf: 0.33, Rr: 0.337, ax: [1.225, -1.225], len: 4.5, wid: 1.89, ai: 0.86, mu: 1.22, ap: 0.118, kp: 0.095, cf: 1.0, cr: 1.14, rollF: 0.60,
    idle: 900, red: 9000, peak: 470, torque: [[0, 0.42], [1000, 0.55], [2500, 0.74], [4000, 0.88], [6200, 1], [7500, 0.97], [8500, 0.91], [9000, 0.86], [9400, 0.3]], gears: [3.55, 2.35, 1.72, 1.34, 1.09, 0.91, 0.76], rev: 3.3, final: 3.9, shift: 0.07, drive: [0, 1], lsd: 420, ie: 0.11,
    brake: 1.35, bias: 0.60, cda: 0.66, cl: 0.75, lock: 0.60, stiff: 1.15, cam: { hood: [0, 1.02, -0.72], cock: [-0.355, 1.06, 0.135], chase: [5.0, 1.72] }, sound: { base: 1, bright: 1, rasp: 0.55, turbo: 0 }, paint: '#15375c', caliper: '#d8a015', trim: '#5b2a1c', rim: '#9a9ea3', spokes: 'y' },
  { id: 'vento', maker: 'Serano', name: 'Vento R', year: '2026', blurb: 'Mid-mounted V10, all-wheel drive, no patience.', layout: 'Mid engine, all-wheel drive', engine: '5.2 V10', cyl: 10, bank: 'v',
    mass: 1540, front: 0.43, wb: 2.65, tf: 1.66, tr: 1.62, cg: 0.41, izz: 2150, Rf: 0.338, Rr: 0.352, ax: [1.36, -1.29], len: 4.58, wid: 1.97, ai: 0.86, mu: 1.3, ap: 0.112, kp: 0.09, cf: 1.0, cr: 1.10, rollF: 0.57,
    idle: 950, red: 8600, peak: 600, torque: [[0, 0.45], [1000, 0.6], [2500, 0.78], [4500, 0.92], [6500, 1], [7800, 0.98], [8600, 0.9], [9000, 0.3]], gears: [3.13, 2.19, 1.65, 1.29, 1.03, 0.84, 0.69], rev: 2.9, final: 3.75, shift: 0.055, drive: [0.3, 0.7], lsd: 520, ie: 0.12,
    brake: 1.45, bias: 0.61, cda: 0.7, cl: 1.4, lock: 0.56, stiff: 1.35, cam: { hood: [0, 0.94, -1.05], cock: [-0.36, 0.985, -0.115], chase: [5.15, 1.6] }, sound: { base: 1.08, bright: 1.25, rasp: 0.7, turbo: 0 }, paint: '#d9a400', caliper: '#1b1c1e', trim: '#26272a', rim: '#2b2d30', spokes: 'twin' },
  { id: 'classica', maker: 'Serano', name: 'Classica 2900', year: '1974', blurb: 'Thin pillars, chrome, a straight-six that sings and a rear axle that slides.', layout: 'Front engine, rear drive', engine: '2.9 straight-six', cyl: 6, bank: 'inline',
    mass: 1120, front: 0.52, wb: 2.4, tf: 1.46, tr: 1.47, cg: 0.47, izz: 1550, Rf: 0.315, Rr: 0.315, ax: [1.24, -1.16], len: 4.3, wid: 1.74, ai: 0.8, mu: 1.02, ap: 0.15, kp: 0.115, cf: 1.0, cr: 1.03, rollF: 0.60,
    idle: 850, red: 7400, peak: 292, torque: [[0, 0.45], [1000, 0.62], [2500, 0.86], [4200, 1], [5600, 0.97], [6800, 0.88], [7400, 0.8], [7800, 0.3]], gears: [2.95, 1.92, 1.40, 1.1, 0.88], rev: 3, final: 4.1, shift: 0.24, drive: [0, 1], lsd: 160, ie: 0.16,
    brake: 1.08, bias: 0.64, cda: 0.66, cl: -0.12, lock: 0.66, stiff: 0.72, cam: { hood: [0, 1.06, -0.36], cock: [-0.33, 1.065, 0.415], chase: [4.9, 1.65] }, sound: { base: 0.9, bright: 0.75, rasp: 0.85, turbo: 0 }, paint: '#0e3b2c', caliper: '#6a6c6e', trim: '#7a4a26', rim: '#a9abac', spokes: 'star' },
];
export const torqueAt = (c: CarSpec, rpm: number) => { const T = c.torque; let i = 0; while (i < T.length - 2 && rpm > T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; return c.peak * Math.max(0, a[1] + (b[1] - a[1]) * Math.min(1.5, (rpm - a[0]) / (b[0] - a[0]))); };
export const power = (c: CarSpec) => { let p = 0; for (let r = 1000; r <= c.red; r += 100) p = Math.max(p, torqueAt(c, r) * r / 9549); return p; };   // kW
/** Upgrades and set-up from the garage. Everything defaults to standard. */
/** The person at the wheel, the same in every car. Colours count only when `mine` is on; otherwise they follow the car. */
export interface Driver { hat: 'auto' | 'full' | 'open'; art: string; mine: boolean; helm: string; helm2: string; suit: string; trim2: string; glove: string; visor: string }
export const DRIVER: Driver = { hat: 'auto', art: 'auto', mine: false, helm: '#f2efe6', helm2: '#c4231a', suit: '#16181d', trim2: '#c4231a', glove: '#1a1b1e', visor: 'auto' };
export type Build = { paint: string; finish: 'gloss' | 'metallic' | 'pearl' | 'satin' | 'matte'; stripe: 'none' | 'single' | 'twin' | 'side'; stripeCol: string; rim: string; spokes: string; caliper: string; trim: string; tint: number; wing: boolean; plate: string; ride: number; stage: number; tyre: 'road' | 'sport' | 'wet'; aero: number; grip: number; final: number; bias: number; kit: 'road' | 'race'; livery: Livery; num: number } & Driver
const LOOK: Record<string, Partial<Build>> = { serano: { livery: 'corsa', stripeCol: '#f0681c', num: 27, spokes: 'y' }, vento: { livery: 'shards', stripeCol: '#17191c', num: 8 }, classica: { livery: 'heritage', stripeCol: '#f2efe6', num: 72 } };
export const stock = (c: CarSpec): Build => ({ kit: 'race', livery: 'none', num: 27, paint: c.paint, finish: 'metallic', stripe: 'none', stripeCol: '#f2efe6', rim: c.rim, spokes: c.spokes, caliper: c.caliper, trim: c.trim, tint: 0.35, wing: true, plate: 'ALTAVIA', ride: 0, stage: 0, tyre: 'sport', aero: 0, grip: 0, final: 0, bias: 0, ...DRIVER, ...LOOK[c.id] });
/** A build saved before the race parts existed keeps its choices and gets the new look. */
export const upgrade = (c: CarSpec, b?: Partial<Build>): Build => b && !b.kit ? { ...stock(c), ...b, kit: 'race', wing: true, livery: b.stripe && b.stripe !== 'none' ? 'none' : stock(c).livery, stripeCol: b.stripe && b.stripe !== 'none' ? b.stripeCol! : stock(c).stripeCol } : { ...stock(c), ...(b || {}) };
