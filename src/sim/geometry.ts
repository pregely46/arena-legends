import { ARENA, Column } from './config';

export interface Vec { x: number; y: number }

export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(bx - ax, by - ay);
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const angDiff = (a: number, b: number): number => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** Distancia de un punto a un segmento. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** ¿Alguna columna corta el segmento A-B? (línea de visión y de tiro) */
export function segmentBlocked(ax: number, ay: number, bx: number, by: number, pad = 0, columns: Column[] = ARENA.columns): boolean {
  for (const c of columns) if (distToSegment(c.x, c.y, ax, ay, bx, by) < c.r + pad) return true;
  return false;
}

/** Zona jugable para el centro de un círculo de radio r. */
export function insideFloor(x: number, y: number, r: number): boolean {
  const f = ARENA.floor;
  return x >= f.x0 + r && x <= f.x1 - r && y >= f.y0 + r && y <= f.y1 - r;
}

export function overlapsColumn(x: number, y: number, r: number, columns: Column[] = ARENA.columns): boolean {
  for (const c of columns) if (dist(x, y, c.x, c.y) < c.r + r) return true;
  return false;
}

/** Empuja un círculo fuera de paredes y columnas. Devuelve true si tuvo que moverlo. */
export function resolveStatic(p: Vec, r: number, columns: Column[] = ARENA.columns): boolean {
  let moved = false;
  const f = ARENA.floor;
  const x = clamp(p.x, f.x0 + r, f.x1 - r), y = clamp(p.y, f.y0 + r, f.y1 - r);
  if (x !== p.x || y !== p.y) { p.x = x; p.y = y; moved = true; }
  for (const c of columns) {
    const dx = p.x - c.x, dy = p.y - c.y;
    const d = Math.hypot(dx, dy), min = c.r + r;
    if (d < min) {
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
      p.x = c.x + nx * min; p.y = c.y + ny * min; moved = true;
    }
  }
  return moved;
}

export const wrapAngleTo = (from: number, to: number, maxStep: number): number => {
  const d = angDiff(from, to);
  return from + clamp(d, -maxStep, maxStep);
};

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
