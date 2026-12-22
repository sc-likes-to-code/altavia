import { clamp } from '../core/math';

/** Something a car can hit. Discs have a radius; boxes also have half sizes and a heading (same convention as cars). */
export interface Solid { x: number; z: number; r: number; box?: { a: number; b: number; h: number }; /** Kilograms if it can be knocked over; undefined if it is bolted down. */ kg?: number; /** Called with the velocity change it receives. */ knock?: (vx: number, vz: number, hard: number) => void; vx?: number; vz?: number; off?: boolean }
const CELL = 12;
/** Everything solid that stands on or beside the road, looked up by position. */
export class Solids {
  private g = new Map<number, Solid[]>(); private none: Solid[] = []; count = 0;
  private key(a: number, b: number) { return (a + 4096) * 8192 + b + 4096; }
  private cells(o: Solid, f: (k: number) => void) { const r = (o.box ? Math.hypot(o.box.a, o.box.b) : o.r) + 3; for (let a = Math.floor((o.x - r) / CELL); a <= Math.floor((o.x + r) / CELL); a++) for (let b = Math.floor((o.z - r) / CELL); b <= Math.floor((o.z + r) / CELL); b++) f(this.key(a, b)); }
  add(o: Solid) { this.count++; this.cells(o, k => { const l = this.g.get(k); if (l) l.push(o); else this.g.set(k, [o]); }); return o; }
  remove(o: Solid) { this.count--; this.cells(o, k => { const l = this.g.get(k), i = l ? l.indexOf(o) : -1; if (i >= 0) l!.splice(i, 1); }); }
  /** Moves a loose object. */
  move(o: Solid, x: number, z: number) { this.remove(o); o.x = x; o.z = z; this.add(o); }
  /** Solids that a car centred here could be touching. */
  near(x: number, z: number) { return this.g.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? this.none; }
  /** Is this point inside a solid, give or take pad? */
  holds(o: Solid, x: number, z: number, pad = 0) { const dx = x - o.x, dz = z - o.z; if (!o.box) return dx * dx + dz * dz < (o.r + pad) ** 2; const s = Math.sin(o.box.h), c = Math.cos(o.box.h); return Math.abs(dx * s - dz * c) < o.box.a + pad && Math.abs(dx * c + dz * s) < o.box.b + pad; }
}
export interface Touch { nx: number; nz: number; pen: number; px: number; py: number }
/** Oriented car body (half length hl, half width hw) against a solid. The normal points at the car; px/py is the contact in car space. */
export function touch(o: Solid, x: number, z: number, h: number, hl: number, hw: number, out: Touch): boolean {
  const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, dx = o.x - x, dz = o.z - z, a = dx * fx + dz * fz, b = dx * rx + dz * rz;
  if (!o.box) {      // the car's corners are rounded, so a clipped post is glanced off
    const q = 0.42, R = o.r + q; hl -= q; hw -= q; const ca = clamp(a, -hl, hl), cb = clamp(b, -hw, hw), ea = ca - a, eb = cb - b, d = Math.hypot(ea, eb); if (d > R) return false; let na: number, nb: number, pen: number;
    if (d > 1e-4) { na = ea / d; nb = eb / d; pen = R - d; } else if (hw - Math.abs(b) < hl - Math.abs(a)) { na = 0; nb = b > 0 ? -1 : 1; pen = hw - Math.abs(b) + R; } else { na = a > 0 ? -1 : 1; nb = 0; pen = hl - Math.abs(a) + R; }
    out.nx = na * fx + nb * rx; out.nz = na * fz + nb * rz; out.pen = pen; out.px = ca - na * q; out.py = cb - nb * q; return true;
  }
  const B = o.box, gx = Math.sin(B.h), gz = -Math.cos(B.h), sx = -gz, sz = gx; let best = 1e9, bx = 0, bz = 0, mine = false;
  for (let i = 0; i < 4; i++) { const ux = i === 0 ? fx : i === 1 ? rx : i === 2 ? gx : sx, uz = i === 0 ? fz : i === 1 ? rz : i === 2 ? gz : sz, D = dx * ux + dz * uz; const p = Math.abs(fx * ux + fz * uz) * hl + Math.abs(rx * ux + rz * uz) * hw + Math.abs(gx * ux + gz * uz) * B.a + Math.abs(sx * ux + sz * uz) * B.b - Math.abs(D); if (p <= 0) return false; if (p < best - 1e-6) { best = p; const k = D > 0 ? -1 : 1; bx = ux * k; bz = uz * k; mine = i < 2; } }
  out.nx = bx; out.nz = bz; out.pen = best; const na = bx * fx + bz * fz, nb = bx * rx + bz * rz;
  if (mine) { // one of our faces meets a corner of the box
    const u = bx * gx + bz * gz, w = bx * sx + bz * sz, wx = o.x + gx * B.a * Math.sign(u) * (Math.abs(u) > 0.02 ? 1 : 0) + sx * B.b * Math.sign(w) * (Math.abs(w) > 0.02 ? 1 : 0) - x, wz = o.z + gz * B.a * Math.sign(u) * (Math.abs(u) > 0.02 ? 1 : 0) + sz * B.b * Math.sign(w) * (Math.abs(w) > 0.02 ? 1 : 0) - z; out.px = clamp(wx * fx + wz * fz, -hl, hl); out.py = clamp(wx * rx + wz * rz, -hw, hw);
  } else { out.px = Math.abs(na) > 0.02 ? -Math.sign(na) * hl : 0; out.py = Math.abs(nb) > 0.02 ? -Math.sign(nb) * hw : 0; }
  return true;
}
