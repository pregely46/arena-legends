/**
 * Piloto de música, animación y sonido de combate (v0.10.1-piloto): lógica PURA (sin Phaser, sin Web Audio, sin DOM).
 * Todo lo de aquí decide sólo PRESENTACIÓN a partir de eventos que la simulación ya emite; la simulación nunca importa este archivo.
 */
export type Variant = 0 | 1 | 2;
export const VARIANTS: readonly Variant[] = [0, 1, 2];
export const VARIANT_LETTER = ['A', 'B', 'C'] as const;
export type PilotClass = 'warrior' | 'archer';
export const PILOT_CLASSES: readonly string[] = ['warrior', 'archer'];
export const isPilotClass = (c: string | undefined): c is PilotClass => c === 'warrior' || c === 'archer';

/** Generador con semilla (presentación reproducible en pruebas; NO es el de la simulación). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Siguiente variante: elige entre las dos que NO acaban de sonar (nunca repite la anterior). `r` en [0,1). */
export function nextVariant(last: Variant | -1, r: number): Variant {
  if (last < 0) return Math.min(2, Math.floor(r * 3)) as Variant;
  const others = VARIANTS.filter(v => v !== last);
  return others[Math.min(1, Math.floor(r * 2))];
}

/**
 * Animación del atlas que se usa como GESTO de cada variante del ataque básico (el rig no tiene tres animaciones de básico:
 * se reutilizan poses ya horneadas del mismo luchador). La A es siempre la animación base.
 */
export const GESTURE_ANIM: Record<PilotClass, readonly [string, string, string]> = {
  warrior: ['basic', 'bash', 'heavy'],     // corte horizontal · golpe corto de revés (compacto) · tajo diagonal pesado (desde arriba)
  archer: ['basic', 'snare', 'pierce'],    // suelta firme · suelta rápida (cuerpo ladeado) · suelta con apoyo largo
};

/** Deformación visual ligera (sólo sprite, nunca la posición simulada): empuje hacia delante, elevación, inclinación y estiramiento. */
export interface GestureCurve { lunge: number; lift: number; tilt: number; stretch: number }
/** Curva en el tiempo t∈[0,1] de la variante: se evalúa por fotograma y es continua en 0 y 1 (vuelve a cero). */
export function gestureCurve(cls: PilotClass, v: Variant, t: number): GestureCurve {
  const x = Math.min(1, Math.max(0, t));
  const bell = Math.sin(Math.PI * x);                           // 0 → 1 → 0
  const snap = x < 0.3 ? -x / 0.3 : x < 0.5 ? -1 + 2 * (x - 0.3) / 0.2 : 1 - (x - 0.5) / 0.5;   // primero hacia atrás, luego sale hacia delante y se asienta
  if (cls === 'warrior') {
    if (v === 0) return { lunge: 9 * bell, lift: 0, tilt: 0.05 * bell, stretch: 0.03 * bell };
    if (v === 1) return { lunge: 7 * snap, lift: 0, tilt: -0.07 * bell, stretch: -0.02 * bell };
    return { lunge: 8 * bell * bell, lift: -7 * Math.sin(Math.PI * Math.min(1, x * 1.6)) * (1 - x), tilt: 0.11 * bell, stretch: 0.06 * bell };
  }
  if (v === 0) return { lunge: -5 * Math.sin(Math.PI * Math.min(1, x * 1.4)) * (1 - x), lift: 0, tilt: -0.03 * bell, stretch: 0 };   // retroceso corto: suelta firme
  if (v === 1) return { lunge: -3 * bell, lift: 0, tilt: -0.09 * bell, stretch: -0.03 * bell };                                    // rápida: se encoge y se ladea
  return { lunge: -8 * bell, lift: 2 * bell, tilt: 0.04 * bell, stretch: 0.03 * bell };                                           // apoyo largo
}

/** ¿Un evento `hit` es daño directo válido para una reacción de voz? (no falla, no bloqueado del todo, no daño periódico). */
export function reactionEligible(e: { type: string; amount?: number; text?: string }): boolean {
  return e.type === 'hit' && (e.amount ?? 0) > 0 && e.text !== 'poison';
}

/** Compuerta de reacciones: probabilidad `p` por golpe válido y pausa mínima `gap` por luchador (tiempo de partida, no de reloj). */
export class ReactionGate {
  private readonly last = new Map<number, number>();
  constructor(readonly p = 0.2, readonly gap = 1.5) {}
  /** `r` = número aleatorio ya sorteado para este golpe. La pausa sólo se consume si la reacción suena. */
  try(fighter: number, now: number, r: number): boolean {
    const l = this.last.get(fighter);
    if (l !== undefined && now - l < this.gap) return false;
    if (r >= this.p) return false;
    this.last.set(fighter, now); return true;
  }
  reset(): void { this.last.clear(); }
}

/** Evita sonar dos veces el mismo golpe confirmado (evento repetido por reenvío/corrección): clave = tiempo (ms) + atacante + objetivo + habilidad. */
export class DedupeWindow {
  private readonly seen = new Map<string, number>();
  constructor(readonly ms = 60) {}
  /** true = es nuevo y hay que sonar; false = repetido. */
  fresh(key: string, nowMs: number): boolean {
    for (const [k, t] of this.seen) if (nowMs - t > this.ms * 4) this.seen.delete(k);
    const t = this.seen.get(key);
    if (t !== undefined && nowMs - t <= this.ms) return false;
    this.seen.set(key, nowMs); return true;
  }
}

/** Presupuesto de voces: cuántas se pueden sostener a la vez; la más antigua cede su lugar. */
export class VoicePool<T> {
  private readonly live: { h: T; t: number }[] = [];
  constructor(readonly max: number, private readonly kill: (h: T) => void) {}
  get size(): number { return this.live.length; }
  add(h: T, t: number): void {
    this.live.push({ h, t });
    while (this.live.length > this.max) { const o = this.live.shift()!; this.kill(o.h); }
  }
  remove(h: T): void { const i = this.live.findIndex(v => v.h === h); if (i >= 0) this.live.splice(i, 1); }
  clear(): void { for (const v of this.live) this.kill(v.h); this.live.length = 0; }
}
