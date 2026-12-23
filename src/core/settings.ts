export interface Quality { name: string; dpr: number; msaa: number; shadow: number; shadowDist: number; ssr: number; ao: number; bloom: boolean; rays: boolean; draw: number; density: number; tex: number; grass: number }
export type QName = 'low' | 'medium' | 'high' | 'ultra';
export const QUALITY: Record<QName, Quality> = {
  low: { name: 'Low', dpr: 1, msaa: 2, shadow: 1024, shadowDist: 90, ssr: 0, ao: 0, bloom: true, rays: false, draw: 0.55, density: 0.5, tex: 512, grass: 0.25 },
  medium: { name: 'Medium', dpr: 1.35, msaa: 4, shadow: 1024, shadowDist: 130, ssr: 1, ao: 0, bloom: true, rays: true, draw: 0.75, density: 0.75, tex: 1024, grass: 0.5 },
  high: { name: 'High', dpr: 1.75, msaa: 4, shadow: 2048, shadowDist: 190, ssr: 2, ao: 1, bloom: true, rays: true, draw: 1, density: 1, tex: 1024, grass: 1 },
  ultra: { name: 'Ultra', dpr: 2, msaa: 4, shadow: 4096, shadowDist: 260, ssr: 2, ao: 2, bloom: true, rays: true, draw: 1.35, density: 1.15, tex: 2048, grass: 1.5 },
};
export const isTouch = typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

/** Phones have small, very dense screens: draw them sharper, and let the frame rate decide how much of that a phone can keep. */
export const DENSE: Partial<Record<QName, number>> = isTouch ? { low: 1.5, medium: 2 } : {};

export interface Settings {
  quality: QName | 'auto'; dynamicRes: boolean; fpsCap: number; showFps: boolean; motionBlur: number; bloom: boolean; brightness: number; fov: number;
  time: string; weather: string; journey: boolean; traffic: number;
  units: 'kmh' | 'mph'; hud: 'full' | 'minimal' | 'off'; mapRotate: boolean; style: boolean; mirror: 'on' | 'reverse' | 'off';
  steerMode: 'slider' | 'buttons' | 'tilt' | 'wheel'; swapSides: boolean; controlSize: number; controlOpacity: number; steerSens: number; vibration: boolean; autoThrottle: boolean;
  gearbox: 'auto' | 'manual'; driveMode: 'comfort' | 'tour' | 'sport' | 'track'; abs: boolean; tcs: boolean; esc: boolean; steerAssist: number; damage: 'full' | 'visual' | 'off'; crashCam: boolean;
  master: number; engine: number; ambience: number; music: number; camera: number; reducedMotion: boolean; camShake: number; car: number; name: string; builds: Record<string, any>; driver: Record<string, any>; keys: Record<string, string>;
}
export const DEFAULTS: Settings = {
  quality: 'auto', dynamicRes: true, fpsCap: 0, showFps: false, motionBlur: 0.22, bloom: true, brightness: 1, fov: 62,
  time: 'afterrain', weather: 'clear', journey: true, traffic: 1,
  units: 'kmh', hud: 'full', mapRotate: true, style: true, mirror: 'reverse',
  steerMode: 'slider', swapSides: false, controlSize: 1, controlOpacity: 0.9, steerSens: 1, vibration: true, autoThrottle: false,
  gearbox: 'auto', driveMode: 'tour', abs: true, tcs: true, esc: true, steerAssist: 0.5, damage: 'full', crashCam: true,
  master: 0.8, engine: 0.8, ambience: 0.8, music: 0.5, camera: 0, reducedMotion: false, camShake: 0.7, car: 0, name: '', builds: {}, driver: {}, keys: {},
};
const KEY = 'altavia.settings.v1';
export const settings: Settings = structuredClone(DEFAULTS);
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in s) if (k in settings) (settings as any)[k] = s[k]; } catch { /* first run or storage blocked */ }
if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) settings.reducedMotion = true;
type L = (k: keyof Settings) => void; const ls: L[] = [];
export const onSetting = (f: L) => { ls.push(f); };
export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; saveSettings(); for (const f of ls) f(k); }
/** The player's own values while a friend's choices are in force; these are what gets saved. */
export const own: { v?: Partial<Settings> } = {};
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify({ ...settings, ...own.v })); } catch { /* private mode */ } }

export function autoQuality(gl: WebGL2RenderingContext): QName {
  const ext = gl.getExtension('WEBGL_debug_renderer_info'); const name = (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '') + '';
  const mem = (navigator as any).deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
  if (isTouch) return /Apple GPU|Adreno \(TM\) (7[3-9]|8)\d|Mali-G7[1-9]|Immortalis|Xclipse/i.test(name) && cores >= 6 ? 'medium' : mem <= 3 ? 'low' : 'medium';
  if (/RTX|RX (6|7|9)\d{3}|M[1-9] (Pro|Max|Ultra)|Arc/i.test(name)) return 'ultra';
  if (/Intel|UHD|Iris|HD Graphics/i.test(name)) return 'medium';
  return 'high';
}
