import { rng } from '../core/math';
import { CARS } from '../car/specs';
import { MOODS } from '../world/sky';
import { fmt, type Level, targets } from './race';

/** One day's challenge. Everything follows from the date, so everyone gets the same one. */
export interface Day { n: number; stage: string; car: number; time: string; weather: string; kind: 'time' | 'race' | 'style'; level: Level }
export const KINDS: Record<Day['kind'], { name: string; what: string }> = { time: { name: 'Beat the clock', what: 'One car on an empty road. Three times to beat.' }, race: { name: 'From the back', what: 'You start last, behind four rivals. Finish on the podium.' }, style: { name: 'Style run', what: 'Slides and clean corners build a chain. Hit something and it is lost.' } };
/** The day on this player's own calendar, counted from 1970. */
export const today = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); export const dateOf = (n: number) => new Date(n * 864e5);
export const dayName = (n: number, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => dateOf(n).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
const ROADS = ['lago', 'bosco', 'borgo', 'gola', 'passo', 'vigne', 'costa'], SKIES: [string, string][] = [['morning', 'clear'], ['day', 'clear'], ['afterrain', 'clear'], ['golden', 'clear'], ['dusk', 'clear'], ['night', 'clear'], ['overcast', 'clear'], ['overcast', 'rain'], ['night', 'rain'], ['dusk', 'rain']];
/** Deals a list out in a new order each round, never the same card twice running. */
function deal<T>(L: T[], n: number, salt: number): T { const mix = (b: number) => { const r = rng((b + 1) * 7919 + salt), a = [...L]; for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }, b = Math.floor(n / L.length), a = mix(b); if (a[0] === mix(b - 1).at(-1)) [a[0], a[1]] = [a[1], a[0]]; return a[n % L.length]; }
export function daily(n: number): Day { const r = rng(n * 104729 + 17), q = r(), [time, weather] = deal(SKIES, n, 31); return { n, stage: deal(ROADS, n, 11), car: deal([0, 1, 2], n, 53), time, weather, kind: deal(['time', 'race', 'style'] as const as any, n, 71), level: q < 0.3 ? 'club' : q < 0.8 ? 'expert' : 'maestro' }; }
export const isWet = (d: Day) => (d.weather === 'rain' ? 1 : MOODS[d.time].wet) > 0.4;
/** Points a steady computer driver takes home on each road in the GT-S, with no slides at all (checked by tests/daily.ts). */
const FLOW: Record<string, number> = { lago: 1640, bosco: 580, borgo: 830, gola: 2100, passo: 1720, vigne: 1130, costa: 1900 };
/** What gold, silver and bronze take: seconds, a place, or points. */
export const goals = (d: Day) => d.kind === 'time' ? targets(d.stage, d.car, isWet(d)) : d.kind === 'race' ? [1, 2, 3] : [3.2, 1.8, 0.75].map(p => Math.round((FLOW[d.stage] ?? 1400) * [1, 1, 0.45][d.car] * p / 50) * 50);
/** Style runs: seconds during which points count. */
export const clock = (d: Day) => Math.round(targets(d.stage, d.car, isWet(d))[2] * 1.25 / 5) * 5;
export const medalOf = (d: Day, g: number[], v: number) => { const i = g.findIndex(x => d.kind === 'style' ? v >= x : v <= x); return i < 0 ? 3 : i; };
export const say = (d: Day, v: number) => d.kind === 'time' ? fmt(v) : d.kind === 'race' ? ['', '1st', '2nd', '3rd'][v] ?? `${v}th` : `${Math.round(v).toLocaleString('en')} points`;
export const sky = (d: Day) => d.weather === 'rain' ? `${{ overcast: 'Daylight', night: 'Night', dusk: 'Dusk' }[d.time] ?? MOODS[d.time].label}, rain` : MOODS[d.time].label;

// ---- results, kept on this device
export interface Done { v: number; m: number; tries: number }
const KEY = 'altavia.daily.v1'; let kept: Record<string, Done> = {}; try { const q = JSON.parse(localStorage.getItem(KEY) || 'null'); if (q && typeof q === 'object') kept = q; } catch { /* nothing kept */ } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode */ } };
export const done = (n: number): Done | undefined => kept[n]; export const clearDaily = () => { kept = {}; save(); };
/** Files a result. True when it is the best of the day. */
export function file(d: Day, v: number, m: number) { const o = kept[d.n], up = !o || (d.kind === 'style' ? v > o.v : v < o.v); kept[d.n] = up ? { v, m, tries: (o?.tries ?? 0) + 1 } : { ...o, tries: o.tries + 1 }; for (const k of Object.keys(kept)) if (+k < d.n - 400) delete kept[k]; save(); return up; }
/** Days in a row with a finished challenge. Today still counts as open. */
export function streak(n: number) { let k = 0, i = kept[n] ? n : n - 1; while (kept[i]) { k++; i--; } return k; }

// ---- telling others
export function message(d: Day, road: string, r: Done, url: string) { const s = streak(d.n); return [`ALTAVIA, daily challenge, ${dayName(d.n)}`, `${KINDS[d.kind].name}: ${road}, ${CARS[d.car].name}, ${sky(d).toLowerCase()}`, `${['🥇 ', '🥈 ', '🥉 '][r.m] ?? ''}${say(d, r.v)}${s > 1 ? `, ${s} days in a row` : ''}`, url].join('\n'); }
export async function card(d: Day, road: string, r: Done, picture: string) {
  const c = document.createElement('canvas'), W = c.width = 1200, H = c.height = 630, g = c.getContext('2d')!, im = new Image(); im.src = picture; await Promise.all([im.decode().catch(() => {}), document.fonts?.load('700 90px "Alta Wide"').catch(() => {}), document.fonts?.load('600 30px Alta').catch(() => {})]); g.fillStyle = '#14191b'; g.fillRect(0, 0, W, H); if (im.width) { const k = Math.max(W / im.width, H / im.height); g.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); } let q = g.createLinearGradient(0, 0, W * 0.8, 0); q.addColorStop(0, '#0b1012f0'); q.addColorStop(0.55, '#0b1012b0'); q.addColorStop(1, '#0b101200'); g.fillStyle = q; g.fillRect(0, 0, W, H); q = g.createLinearGradient(0, H * 0.6, 0, H); q.addColorStop(0, '#0b101200'); q.addColorStop(1, '#0b1012c0'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const t = (s: string, x: number, y: number, f: string, col = '#fff', max = W - x - 60) => { g.fillStyle = col; g.font = f; g.fillText(s, x, y, max); return Math.min(max, g.measureText(s).width); }, w = '"Alta Wide", sans-serif', a = 'Alta, sans-serif'; g.textBaseline = 'alphabetic'; t('ALTAVIA', 64, 96, `700 40px ${w}`); t(`Daily challenge, ${dayName(d.n)}`, 64, 140, `500 27px ${a}`, '#dfe4e2'); t(road, 64, 300, `700 66px ${w}`); t(`${CARS[d.car].name}, ${sky(d).toLowerCase()}`, 64, 346, `500 30px ${a}`, '#dfe4e2');
  let x = 64; if (r.m < 3) { const y = 474, R = 50; const m = ['#f4bd34', '#cdd4da', '#cf8648'][r.m]; g.fillStyle = m; g.beginPath(); g.arc(x + R, y, R, 0, 7); g.fill(); g.strokeStyle = '#ffffff8c'; g.lineWidth = 3; g.beginPath(); g.arc(x + R, y, R - 8, 0, 7); g.stroke(); g.textAlign = 'center'; t(String(r.m + 1), x + R, y + 19, `700 52px ${w}`, '#14191b'); g.textAlign = 'left'; x += R * 2 + 28; } t(say(d, r.v), x, 502, `700 84px ${w}`, r.m === 0 ? '#ffcf33' : '#fff'); const s = streak(d.n); t(`${KINDS[d.kind].name}${s > 1 ? `, ${s} days in a row` : ''}`, 64, 578, `600 28px ${a}`); return c;
}
