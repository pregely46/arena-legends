/**
 * Filtro VISUAL del rival en partidas en línea (v0.8.7, experimental). Sin Phaser ni DOM.
 *
 * Por qué existe: el rival se dibuja adelantado ≈ 1 RTT con su última entrada conocida (predicción) y, cuando llega la verdad, el error se
 * corrige en pocos pasos: con RTT alto eso se ve como «saltos» (ver AUDITORIA_MULTIJUGADOR.md). Este filtro no corrige nada de la simulación:
 * sólo suaviza LA POSICIÓN CON LA QUE SE DIBUJA al rival (sombra, nombre, anillo, objetivo y efectos incluidos), con un filtro crítico de 2.º orden
 * (SmoothDamp: sin rebote, velocidad continua).
 *
 * Reglas de seguridad (probadas en tests/viewfilter.test.ts):
 *   · Sólo es presentación: nunca escribe en `Match`/`Predictor`; el estado del filtro vive aparte. No toca controles, alcance, daño ni colisiones.
 *   · Es un filtro paso-bajo del recorrido real, así que en las esquinas podría «cortar camino» por una columna: la salida se vuelve a empujar fuera de
 *     paredes y columnas con la misma geometría de la simulación.
 *   · El retraso máximo respecto de la posición predicha está acotado (`maxLag`).
 *   · Se reinicia (la salida = destino) con teletransportes/saltos grandes, al terminar la partida, en pausa y tras reconectar; mientras el rival
 *     embiste/rueda/salta el filtro sigue pero con una constante corta (sin tirón al empezar ni arrastre al terminar).
 */
import { resolveStatic } from '../sim/geometry';

export type SmoothMode = 'a' | 'b' | 'c' | 'd';
/** Constante de tiempo (s) de cada estrategia: A = sistema actual (sin filtro), B = 120 ms, C = 200 ms. */
export const SMOOTH_T: Record<SmoothMode, number> = { a: 0, b: 0.12, c: 0.2, d: 0 };   // d = automática: la constante la decide `autoT(RTT)` en cada cuadro
export const SMOOTH_LABEL: Record<SmoothMode, string> = { a: 'A actual', b: 'B filtro 120 ms', c: 'C filtro 200 ms', d: 'D automático según RTT' };
/** Estrategia D (v0.8.8, experimental): sin filtro con red buena y hasta 120 ms con RTT alto. Los bancos (docs/FLUIDEZ_V08_8.md) muestran que por debajo de ≈ 100 ms de RTT
 *  el sistema actual ya es suave (≈ 5 % de cuadros con salto) y el filtro cuesta precisión sin aportar casi nada, y que desde ≈ 200 ms el filtro baja los saltos del 18–30 % al 2 %. */
export const AUTO = { rttOff: 90, rttFull: 200, tFull: 0.12 };
export function autoT(rtt: number | null): number {
  if (rtt === null || !(rtt > AUTO.rttOff)) return 0;
  return AUTO.tFull * Math.min(1, (rtt - AUTO.rttOff) / (AUTO.rttFull - AUTO.rttOff));
}

/** Lee la estrategia de la URL (`?suav=a|b|c`). Sin parámetro (o inválido) → A. No se persiste: cada enlace elige la suya. */
export function parseSmoothMode(search: string): SmoothMode {
  const m = /[?&]suav=([a-z]+)/i.exec(search);
  const v = m ? m[1]!.toLowerCase() : 'a';
  return v === 'b' || v === 'c' ? v : v === 'd' || v === 'auto' ? 'd' : 'a';
}
/** Estrategia EFECTIVA de una partida: en clasificatorias SIEMPRE A, aunque la URL pida otra (una opción experimental no puede afectar a la competición por accidente). */
export function effectiveSmooth(search: string, kind: 'private' | 'casual' | 'ranked' | string): SmoothMode {
  return kind === 'ranked' ? 'a' : parseSmoothMode(search);
}

export interface FilterOpts {
  /** Un salto de la posición destino mayor que esto (px entre dos actualizaciones) es un teletransporte / corrección real: se reinicia. */
  jumpPx: number;
  /** Retraso máximo (px) de lo dibujado respecto del destino. */
  maxLag: number;
}
export const DEFAULT_FILTER: FilterOpts = { jumpPx: 110, maxLag: 70 };

/**
 * Cómo se dibuja al rival en este cuadro:
 *   · 'snap'  — sin filtro (muerto, partida terminada, en pausa): se ve exactamente donde está.
 *   · 'fast'  — embistiendo / rodando / saltando: el movimiento ES la habilidad y se ve rápido, pero SIN un tirón al empezar: el filtro sigue activo con una constante corta (`FAST_T`).
 *   · 'normal'— el resto (carrera, reposo, empujes).
 * Los teletransportes no necesitan modo: son un salto de posición mayor que `jumpPx` y reinician el filtro.
 */
export type PeerMode = 'normal' | 'fast' | 'snap';
export const FAST_T = 0.05;
export const peerMode = (f: { dash: unknown; dead: boolean }, ended: boolean, paused: boolean): PeerMode => (f.dead || ended || paused ? 'snap' : f.dash ? 'fast' : 'normal');

export class PeerViewFilter {
  x = 0; y = 0; vx = 0; vy = 0;
  private init = false;
  private lx = 0; private ly = 0;
  /** Cuántas veces se reinició (para pruebas y métricas). */
  resets = 0;
  constructor(public T: number, readonly opts: FilterOpts = DEFAULT_FILTER) {}

  get active(): boolean { return this.T > 0; }
  /** Cambia la constante de forma continua (estrategia D): la velocidad y la posición del filtro se conservan, así que no hay tirón. */
  setT(t: number): void { this.T = Math.max(0, t); }

  reset(x: number, y: number): void { this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.lx = x; this.ly = y; this.init = true; this.resets++; this.byp = false; }
  private byp = false;
  private fastLeft = 0;
  /** El rival acaba de usar una habilidad de desplazamiento (carga, rodada, teletransporte). Sus habilidades NO se predicen: el evento llega con el estado del servidor,
   *  cuando la posición predicha ya se está corrigiendo hacia el destino; durante `sec` el filtro usa la constante corta para no quedar atrás. */
  notifyDisplacement(sec = 0.45): void { this.fastLeft = sec; }

  /**
   * Avanza el filtro `dt` segundos hacia el destino (tx, ty) (la posición ya interpolada que se dibujaría sin filtro).
   * `mode`: ver PeerMode (normal / fast: habilidad de desplazamiento / snap: sin filtro). `radius`: radio del luchador para no atravesar columnas.
   * Devuelve la posición a dibujar.
   */
  update(tx: number, ty: number, dt: number, mode: PeerMode, radius: number): { x: number; y: number } {
    if (!this.active || !(dt > 0)) { this.x = tx; this.y = ty; this.lx = tx; this.ly = ty; return this; }
    if (mode === 'snap') {   // mientras dura, la salida es el destino; se cuenta un solo reinicio por tramo
      if (!this.byp) this.resets++;
      this.x = tx; this.y = ty; this.vx = 0; this.vy = 0; this.lx = tx; this.ly = ty; this.init = true; this.byp = true; return this;
    }
    this.byp = false;
    if (this.fastLeft > 0) { this.fastLeft -= dt; if (mode === 'normal') mode = 'fast'; }
    if (!this.init || Math.hypot(tx - this.lx, ty - this.ly) > this.opts.jumpPx) { this.reset(tx, ty); return this; }
    this.lx = tx; this.ly = ty;
    dt = Math.min(dt, 0.1);
    const w = 2 / (mode === 'fast' ? Math.min(this.T, FAST_T) : this.T), k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const chx = this.x - tx, chy = this.y - ty;
    const tmx = (this.vx + w * chx) * dt, tmy = (this.vy + w * chy) * dt;
    this.vx = (this.vx - w * tmx) * e; this.vy = (this.vy - w * tmy) * e;
    this.x = tx + (chx + tmx) * e; this.y = ty + (chy + tmy) * e;
    // retraso acotado
    const lag = Math.hypot(this.x - tx, this.y - ty);
    const maxLag = Math.max(this.opts.maxLag, 420 * this.T);   // el tope sigue a la constante: con 200 ms el retraso normal en carrera ya es ≈ 55 px
    if (lag > maxLag) { const s = maxLag / lag; this.x = tx + (this.x - tx) * s; this.y = ty + (this.y - ty) * s; }
    // sin atravesar paredes ni columnas (la salida es un suavizado del recorrido real y podría cortar una esquina)
    const p = { x: this.x, y: this.y };
    if (resolveStatic(p, radius)) {
      resolveStatic(p, radius);   // dos pasadas: empujar fuera de una columna junto a la pared puede sacar de la pared
      const q = { x: p.x, y: p.y };
      if (resolveStatic(q, radius) && Math.hypot(q.x - p.x, q.y - p.y) > 0.5) { this.x = tx; this.y = ty; this.vx = 0; this.vy = 0; }   // sin solución (hueco entre columna y pared): se dibuja donde lo predice la simulación
      else { this.x = p.x; this.y = p.y; }
    }
    return this;
  }
}
