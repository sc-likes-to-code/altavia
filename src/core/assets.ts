import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const base = import.meta.env.BASE_URL;
const texL = new THREE.TextureLoader(); const cache = new Map<string, Promise<THREE.Texture>>();
export let maxTex = 1024; export const setMaxTex = (n: number) => { maxTex = n; };
let total = 0, done = 0; let cb: (f: number) => void = () => {};
export const onProgress = (f: typeof cb) => { cb = f; };
export function track<T>(p: Promise<T>): Promise<T> { total++; return p.finally(() => { done++; cb(done / total); }); }

/** Loads an image, shrinking it for low-memory devices. */
export function tex(name: string, o: { srgb?: boolean; repeat?: boolean; aniso?: number; size?: number; flipY?: boolean } = {}): Promise<THREE.Texture> {
  const id = name + JSON.stringify(o); let p = cache.get(id);
  if (!p) cache.set(id, p = track((async () => {
    const lim = o.size ?? maxTex; let t: THREE.Texture;
    const img: HTMLImageElement = await new THREE.ImageLoader().loadAsync(base + name);
    if (img.width > lim) { const k = lim / Math.max(img.width, img.height); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); t = new THREE.CanvasTexture(c); }
    else { t = new THREE.Texture(img); t.needsUpdate = true; }
    t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso ?? 4; if (o.flipY === false) t.flipY = false; return t;
  })()));
  return p;
}
export const nrm = (name: string, o = {}) => tex(name, { srgb: false, ...o });
export const hdr = (name: string) => track(new HDRLoader().loadAsync(base + name));
const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
export const glb = (name: string) => track(gl.loadAsync(base + name));
export const json = (name: string) => track(fetch(base + name).then(r => r.json()));
void texL;
