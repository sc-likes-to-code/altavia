/** The road, described as an engineer would: [length in metres, turn in degrees] (positive = right). */
export type Feature = { s0: number; s1: number; kind: string };
export interface Stage { id: string; name: string; to: string; tagline: string; segs: [number, number][] }

export const STAGES: Stage[] = [
  { id: 'lago', name: 'Lago d’Argento', to: 'Bosco Antico', tagline: 'Lakeside road under the cliffs',
    segs: [[220, 0], [150, 38], [90, 0], [170, -52], [120, 12], [160, 48], [60, 0], [190, -58], [110, 0], [150, 34], [130, -20], [120, 44], [80, 0], [170, -46], [120, 0], [170, 40], [130, -30], [150, 22], [110, 0]] },
  { id: 'bosco', name: 'Bosco Antico', to: 'Borgo Sant’Elia', tagline: 'Old forest, galleria and gorge',
    segs: [[150, -40], [90, 10], [150, 56], [90, 0], [160, -62], [110, 20], [140, 40], [380, -24], [120, 34], [90, 0], [260, 0], [90, -20], [140, -46], [100, 14], [150, 52], [120, 0]] },
  { id: 'borgo', name: 'Borgo Sant’Elia', to: 'Gola Nera', tagline: 'Village square and the long viaduct',
    segs: [[170, -34], [110, 0], [160, 26], [220, -10], [180, 22], [140, -40], [120, 0], [160, 46], [100, 0], [440, -34], [120, 20], [150, 44], [100, -10], [160, -48], [120, 30], [260, 0]] },
  { id: 'gola', name: 'Gola Nera', to: 'Passo dell’Aquila', tagline: 'Black rock, short tunnels, high bridges',
    segs: [[140, 30], [150, -52], [80, 0], [170, 58], [130, -34], [240, -8], [150, 46], [90, 0], [160, -60], [120, 24], [260, 10], [90, 0], [150, -48], [170, 56], [110, 0], [140, -44], [130, 36], [280, -12], [80, 0], [160, 54], [150, -58], [120, 20], [150, 44], [300, -14], [130, -40], [160, 50], [120, -28], [160, 0]] },
  { id: 'passo', name: 'Passo dell’Aquila', to: 'Colli di Vigna', tagline: 'Up through the last pines to the snow',
    segs: [[180, 40], [120, -20], [150, -74], [140, 0], [150, 78], [170, 0], [160, -70], [90, 0], [150, 72], [200, -12], [150, -76], [130, 10], [150, 70], [110, 0], [170, -58], [120, 30], [320, 0], [150, 44], [160, -62], [240, 14], [150, 56], [180, -30], [400, 8], [160, -48], [140, 40], [150, -36], [160, 28]] },
  { id: 'vigne', name: 'Colli di Vigna', to: 'Riva Sant’Orso', tagline: 'Fast sweepers down through the vineyards',
    segs: [[260, 0], [220, -40], [180, 34], [300, 0], [240, 48], [200, -52], [160, 0], [260, 44], [180, -30], [280, -36], [340, 0], [220, 50], [200, -44], [180, 22], [260, 0], [240, -48], [220, 56], [160, -20]] },
  { id: 'costa', name: 'Riva Sant’Orso', to: 'Porto Sant’Orso', tagline: 'Lights on the water, home by dark',
    segs: [[180, -46], [160, 40], [120, 0], [200, 38], [170, -56], [140, 24], [260, 0], [180, -40], [160, 52], [120, -18], [240, 0], [170, -48], [150, 44], [200, 10], [160, -52], [130, 34], [180, 0], [170, 46], [150, -30], [280, -14], [160, 24], [240, 10], [360, 0]] },
];

/** Elevation of the road surface above the lake, as [fraction of the stage, metres]. */
export const ELEVATION: Record<string, [number, number][]> = {
  lago: [[0, 15], [0.25, 13], [0.45, 20], [0.7, 17], [1, 34]],
  bosco: [[0.25, 52], [0.5, 66], [0.62, 72], [0.75, 74], [1, 88]],
  borgo: [[0.2, 92], [0.4, 93], [0.6, 102], [0.8, 104], [1, 118]],
  gola: [[0.12, 124], [0.3, 138], [0.5, 150], [0.7, 168], [0.88, 182], [1, 196]],
  passo: [[0.1, 212], [0.2, 236], [0.3, 262], [0.4, 288], [0.5, 314], [0.6, 336], [0.72, 350], [0.85, 352], [1, 338]],
  vigne: [[0.12, 318], [0.25, 290], [0.38, 262], [0.5, 238], [0.62, 214], [0.75, 184], [0.88, 156], [1, 126]],
  costa: [[0.1, 100], [0.2, 72], [0.3, 46], [0.4, 26], [0.5, 15], [0.65, 18], [0.8, 11], [1, 12]],
};

/** Scenery parameters, as [fraction of stage, values]. */
export interface Env { cliff: number; lake: number; slopeR: number; treeR: number; treeL: number; autumn: number; conifer: number; canopy: number; flat: number; bench: number; vine: number }
export const ENV: Record<string, [number, Partial<Env>][]> = {
  lago: [
    [0, { cliff: 11, lake: 1, slopeR: 0.55, treeR: 0.7, treeL: 0.35, autumn: 0.35, conifer: 0.2, canopy: 0.35, flat: 0, bench: 0, vine: 0 }],
    [0.2, { cliff: 16, treeL: 0.2 }], [0.35, { cliff: 6, treeR: 1, treeL: 0.6, canopy: 0.6 }],
    [0.5, { cliff: 18, treeL: 0.12, canopy: 0.1 }], [0.7, { cliff: 9, treeL: 0.5, canopy: 0.5 }], [0.9, { cliff: 7, treeL: 0.8, canopy: 0.7, autumn: 0.5 }]],
  bosco: [
    [0.05, { cliff: 5, lake: 1, bench: 38, slopeR: 0.4, treeR: 1.3, treeL: 1.2, autumn: 0.6, conifer: 0.3, canopy: 1 }],
    [0.3, { cliff: 8, bench: 55, conifer: 0.55 }], [0.42, { cliff: 14, treeL: 0.8, canopy: 0.5, bench: 20 }],
    [0.66, { cliff: 9, treeL: 0.7, canopy: 0.3, bench: 10 }], [0.9, { cliff: 4, bench: 45, conifer: 0.45, treeL: 1, canopy: 0.8 }]],
  borgo: [
    [0.06, { cliff: 3, bench: 30, slopeR: 0.35, treeR: 0.7, treeL: 0.5, autumn: 0.4, conifer: 0.4, canopy: 0.3 }],
    [0.14, { cliff: 0, flat: 1, bench: 16, treeR: 0.25, treeL: 0.12, canopy: 0 }], [0.33, { cliff: 0, flat: 1 }],
    [0.4, { cliff: 9, flat: 0, bench: 6, treeR: 1, treeL: 0.6, canopy: 0.4, slopeR: 0.5 }],
    [0.6, { cliff: 6, lake: 1, treeL: 0.3, conifer: 0.6 }], [0.85, { cliff: 15, treeL: 0.2, conifer: 0.7, canopy: 0.15 }], [1, { cliff: 8 }]],
  gola: [
    [0.06, { cliff: 14, lake: 0.4, bench: 5, slopeR: 0.75, treeR: 0.6, treeL: 0.35, autumn: 0.45, conifer: 0.5, canopy: 0.25 }],
    [0.25, { cliff: 22, slopeR: 0.9, treeL: 0.2 }], [0.5, { cliff: 18, treeR: 0.7, treeL: 0.4, canopy: 0.4 }],
    [0.75, { cliff: 24, conifer: 0.75, treeL: 0.25 }], [0.95, { cliff: 9, treeR: 0.9, treeL: 0.7, bench: 12, slopeR: 0.6, canopy: 0.5 }]],
  passo: [
    [0.08, { cliff: 6, lake: 0, bench: 26, slopeR: 0.45, treeR: 1.1, treeL: 1, autumn: 0.2, conifer: 0.95, canopy: 0.7 }],
    [0.35, { cliff: 9, treeR: 0.8, treeL: 0.7, conifer: 1, canopy: 0.4 }], [0.55, { cliff: 11, treeR: 0.28, treeL: 0.22, autumn: 0.05, canopy: 0, slopeR: 0.6 }],
    [0.72, { cliff: 5, treeR: 0.07, treeL: 0.05, bench: 40, slopeR: 0.38 }], [0.9, { cliff: 7, treeR: 0.4, treeL: 0.35, bench: 30 }]],
  vigne: [
    [0.06, { cliff: 3, bench: 45, slopeR: 0.3, treeR: 0.7, treeL: 0.6, conifer: 0.6, autumn: 0.5, canopy: 0.3, vine: 0 }],
    [0.17, { cliff: 0, conifer: 0, treeR: 0.3, treeL: 0.2, slopeR: 0.2, bench: 60, canopy: 0.1, vine: 1 }],
    [0.45, { cliff: 0, vine: 1 }], [0.52, { cliff: 2, vine: 0, treeR: 0.9, treeL: 0.8, canopy: 0.6 }], [0.6, { cliff: 0, vine: 1, treeR: 0.25, treeL: 0.2, canopy: 0 }],
    [0.88, { cliff: 0, vine: 1 }], [0.96, { cliff: 5, vine: 0, bench: 20, slopeR: 0.45, treeR: 0.8, treeL: 0.6 }]],
  costa: [
    [0.08, { cliff: 9, lake: 1, bench: 4, conifer: 0.15, autumn: 0.3, canopy: 0.4, slopeR: 0.55 }],
    [0.3, { cliff: 13, treeL: 0.3, bench: 0 }], [0.5, { cliff: 7, treeR: 0.8, treeL: 0.4 }], [0.7, { cliff: 4, treeL: 0.35, flat: 0 }],
    [0.79, { cliff: 0, flat: 1, bench: 14, treeR: 0.25, treeL: 0.12, canopy: 0 }], [1, { cliff: 0, flat: 0.6 }]],
};

/** Built structures, in stage fractions; resolved to metres by Route. */
export const FEATURES: { stage: string; f0: number; f1: number; kind: 'tunnel' | 'viaduct' | 'arch' | 'village' }[] = [
  { stage: 'bosco', f0: 0.432, f1: 0.565, kind: 'tunnel' },
  { stage: 'bosco', f0: 0.655, f1: 0.745, kind: 'arch' },
  { stage: 'borgo', f0: 0.125, f1: 0.335, kind: 'village' },
  { stage: 'borgo', f0: 0.565, f1: 0.715, kind: 'viaduct' },
  { stage: 'gola', f0: 0.115, f1: 0.165, kind: 'tunnel' },
  { stage: 'gola', f0: 0.205, f1: 0.268, kind: 'arch' },
  { stage: 'gola', f0: 0.395, f1: 0.47, kind: 'tunnel' },
  { stage: 'gola', f0: 0.605, f1: 0.685, kind: 'viaduct' },
  { stage: 'gola', f0: 0.815, f1: 0.89, kind: 'tunnel' },
  { stage: 'passo', f0: 0.575, f1: 0.635, kind: 'arch' },
  { stage: 'passo', f0: 0.905, f1: 0.95, kind: 'tunnel' },
  { stage: 'vigne', f0: 0.505, f1: 0.555, kind: 'viaduct' },
  { stage: 'costa', f0: 0.25, f1: 0.315, kind: 'tunnel' },
  { stage: 'costa', f0: 0.785, f1: 0.905, kind: 'village' },
];
/** Light through the day on the full journey: [stage, fraction of the stage, mood]. */
export const JOURNEY: [string, number, string][] = [['lago', 0, 'afterrain'], ['bosco', 0.05, 'day'], ['gola', 0.05, 'overcast'], ['passo', 0.3, 'day'], ['vigne', 0.02, 'golden'], ['costa', 0, 'dusk'], ['costa', 0.62, 'night']];
