import { ARENA } from './config';

/**
 * Navegación simple para la IA: rejilla sobre el suelo de la arena con las columnas como obstáculos y un campo de distancias
 * (Dijkstra con 8 vecinos) hacia un punto. Sirve para rodear columnas sin quedarse atascado detrás de ellas.
 * Sólo usa la geometría pública de la arena; no conoce el futuro de la partida.
 */
export class NavField {
  readonly cell: number;
  private nx: number; private ny: number; private x0: number; private y0: number;
  private blocked: Uint8Array;
  private dist: Float32Array;

  constructor(cell = 24, clearance = 52) {
    const f = ARENA.floor;
    this.cell = cell; this.x0 = f.x0; this.y0 = f.y0;
    this.nx = Math.ceil((f.x1 - f.x0) / cell); this.ny = Math.ceil((f.y1 - f.y0) / cell);
    this.blocked = new Uint8Array(this.nx * this.ny);
    this.dist = new Float32Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.x0 + (i + 0.5) * cell, y = this.y0 + (j + 0.5) * cell;
      for (const c of ARENA.columns) if (Math.hypot(x - c.x, y - c.y) < clearance) this.blocked[j * this.nx + i] = 1;
    }
  }
  private idx(x: number, y: number): number {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.x0) / this.cell)));
    const j = Math.max(0, Math.min(this.ny - 1, Math.floor((y - this.y0) / this.cell)));
    return j * this.nx + i;
  }
  /** Calcula el campo de distancias (en píxeles) hacia (tx, ty). */
  build(tx: number, ty: number): void {
    const n = this.nx * this.ny, d = this.dist;
    d.fill(1e9);
    // cola de prioridad simple: con pesos 1 y √2 alcanza con dos pasadas de relajación por barrido (rejilla pequeña)
    let start = this.idx(tx, ty);
    if (this.blocked[start]) { // el objetivo está dentro de una zona vedada: usa la celda libre más cercana
      let best = -1, bd = 1e9;
      for (let k = 0; k < n; k++) if (!this.blocked[k]) { const x = this.x0 + ((k % this.nx) + 0.5) * this.cell, y = this.y0 + (Math.floor(k / this.nx) + 0.5) * this.cell, dd = Math.hypot(x - tx, y - ty); if (dd < bd) { bd = dd; best = k; } }
      start = best;
    }
    d[start] = 0;
    const heap: number[] = [start]; const key = (k: number): number => d[k];
    const push = (k: number): void => { heap.push(k); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (key(heap[p]) <= key(heap[i])) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = (): number => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && key(heap[l]) < key(heap[m])) m = l; if (r < heap.length && key(heap[r]) < key(heap[m])) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const c = this.cell, D = c * Math.SQRT2;
    while (heap.length) {
      const k = pop(); const i = k % this.nx, j = (k / this.nx) | 0; const dk = d[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= this.nx || b >= this.ny) continue;
        const q = b * this.nx + a; if (this.blocked[q]) continue;
        if (di && dj && (this.blocked[j * this.nx + a] || this.blocked[b * this.nx + i])) continue; // no se corta por las esquinas
        const nd = dk + (di && dj ? D : c);
        if (nd < d[q]) { d[q] = nd; push(q); }
      }
    }
  }
  /** Distancia por camino hasta el objetivo desde (x, y). */
  at(x: number, y: number): number { return this.dist[this.idx(x, y)]; }
}
