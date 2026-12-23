import { Level, NAMES } from './race';

/** The seven rounds follow the road from the lake to the harbour, and the day from its first light to the night. */
export const ROUNDS: { id: string; time: string; weather: 'clear' | 'rain'; note: string }[] = [
  { id: 'lago', time: 'morning', weather: 'clear', note: 'Morning' }, { id: 'bosco', time: 'afterrain', weather: 'clear', note: 'After rain' }, { id: 'borgo', time: 'day', weather: 'clear', note: 'Midday' }, { id: 'gola', time: 'day', weather: 'rain', note: 'Heavy rain' },
  { id: 'passo', time: 'golden', weather: 'clear', note: 'Golden hour' }, { id: 'vigne', time: 'dusk', weather: 'clear', note: 'Dusk' }, { id: 'costa', time: 'night', weather: 'clear', note: 'Night' },
];
export const POINTS = [25, 18, 15, 12, 10, 8];
export const ME = 'You';
export interface Season { level: Level; names: string[]; /** Who finished where, round by round. */ order: string[][] }
export interface Row { name: string; me: boolean; pts: number; gain: number; /** Places won since the round before; below zero, places lost. */ up: number }
const K = 'altavia.season.v1'; let store: { now?: Season; cups: Partial<Record<Level, number>> } = { cups: {} }; try { store = { cups: {}, ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { /* storage blocked */ }
const save = () => { try { localStorage.setItem(K, JSON.stringify(store)); } catch { /* storage full */ } };
export const season = () => store.now; export const cup = (l: Level) => store.cups[l] || 0;
export const startSeason = (level: Level, rivals: number) => { store.now = { level, names: [ME, ...NAMES.slice(0, rivals)], order: [] }; save(); return store.now; };
export const dropSeason = () => { store.now = undefined; save(); }; export const clearSeasons = () => { store = { cups: {} }; save(); };
/** Points so far. Level on points: more wins first, then more second places and so on, then the better last race. */
export function table(q: Season, rounds = q.order.length): Row[] {
  const at = (n: number) => { const O = q.order.slice(0, n), rows = q.names.map((name, i) => { const p = O.map(o => o.indexOf(name)); return { name, i, p, pts: p.reduce((a, x) => a + (POINTS[x] ?? 0), 0), c: q.names.map((_, k) => p.filter(x => x === k).length) }; }); return rows.sort((a, b) => { if (a.pts !== b.pts) return b.pts - a.pts; for (let k = 0; k < a.c.length; k++) if (a.c[k] !== b.c[k]) return b.c[k] - a.c[k]; return (a.p[n - 1] ?? a.i) - (b.p[n - 1] ?? b.i); }); };
  const now = at(rounds), was = rounds > 1 ? at(rounds - 1) : now; return now.map((r, i) => ({ name: r.name, me: r.name === ME, pts: r.pts, gain: rounds ? POINTS[r.p[rounds - 1]] ?? 0 : 0, up: was.findIndex(w => w.name === r.name) - i }));
}
export const over = (q: Season) => q.order.length >= ROUNDS.length;
/** Whoever leads the championship starts from the back. For the first round that is you. */
export const grid = (q: Season) => q.order.length ? table(q).map(r => r.name).reverse() : [...q.names.slice(1), ME];
/** Files one finished race, and the trophy after the last one. */
export function score(q: Season, order: string[]) { q.order.push(order); if (over(q)) { const p = table(q).findIndex(r => r.me) + 1, b = store.cups[q.level]; if (p <= 3 && (!b || p < b)) store.cups[q.level] = p; } save(); }
