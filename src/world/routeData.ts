/** The road, described as an engineer would: [length in metres, turn in degrees] (positive = right). */
export type Feature = { s0: number; s1: number; kind: string };
export interface Stage { id: string; name: string; to: string; tagline: string; segs: [number, number][] }

export const STAGES: Stage[] = [
  { id: 'lago', name: 'Lago d’Argento', to: 'Bosco Antico', tagline: 'Lakeside road under the cliffs',
    segs: [[220, 0], [150, 38], [90, 0], [170, -52], [120, 12], [160, 48], [60, 0], [190, -58], [110, 0], [150, 34], [130, -20], [120, 44], [80, 0], [170, -46], [120, 0], [170, 40], [130, -30], [150, 22], [110, 0]] },
  { id: 'bosco', name: 'Bosco Antico', to: 'Borgo Sant’Elia', tagline: 'Old forest, galleria and gorge',
    segs: [[150, -40], [90, 10], [150, 56], [90, 0], [160, -62], [110, 20], [140, 40], [380, -24], [120, 34], [90, 0], [260, 0], [90, -20], [140, -46], [100, 14], [150, 52], [120, 0]] },
  { id: 'borgo', name: 'Borgo Sant’Elia', to: 'Belvedere', tagline: 'Village square and the long viaduct',
    segs: [[170, -34], [110, 0], [160, 26], [220, -10], [180, 22], [140, -40], [120, 0], [160, 46], [100, 0], [440, -34], [120, 20], [150, 44], [100, -10], [160, -48], [120, 30], [260, 0]] },
];

/** Elevation of the road surface above the lake, as [fraction of the stage, metres]. */
export const ELEVATION: Record<string, [number, number][]> = {
  lago: [[0, 15], [0.25, 13], [0.45, 20], [0.7, 17], [1, 34]],
  bosco: [[0.25, 52], [0.5, 66], [0.62, 72], [0.75, 74], [1, 88]],
  borgo: [[0.2, 92], [0.4, 93], [0.6, 102], [0.8, 104], [1, 118]],
};

/** Scenery parameters, as [fraction of stage, values]. */
export interface Env { cliff: number; lake: number; slopeR: number; treeR: number; treeL: number; autumn: number; conifer: number; canopy: number; flat: number; bench: number }
export const ENV: Record<string, [number, Partial<Env>][]> = {
  lago: [
    [0, { cliff: 11, lake: 1, slopeR: 0.55, treeR: 0.7, treeL: 0.35, autumn: 0.35, conifer: 0.2, canopy: 0.35, flat: 0, bench: 0 }],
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
};

/** Built structures, in stage fractions; resolved to metres by Route. */
export const FEATURES: { stage: string; f0: number; f1: number; kind: 'tunnel' | 'viaduct' | 'arch' | 'village' }[] = [
  { stage: 'bosco', f0: 0.432, f1: 0.565, kind: 'tunnel' },
  { stage: 'bosco', f0: 0.655, f1: 0.745, kind: 'arch' },
  { stage: 'borgo', f0: 0.125, f1: 0.335, kind: 'village' },
  { stage: 'borgo', f0: 0.565, f1: 0.715, kind: 'viaduct' },
];
