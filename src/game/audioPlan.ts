/**
 * Plan de audio (v0.5.2): qué muestras reales se superponen a cada sonido del juego. Módulo puro (sin Web Audio ni Phaser) para poder probarlo.
 * Los sonidos siguen disparándose desde los mismos eventos de la simulación (golpe, esquiva, paso…); aquí sólo se decide qué muestra suena.
 * Si las muestras no están disponibles (no cargaron o no se compiló audio), se usa el sonido sintetizado completo (`synth` pasa a 1).
 */
export type GroupRef = string | string[];
export interface Layer {
  /** Grupos de muestras que suenan a la vez; un arreglo interno = elegir UNO al azar. `@step` = pisada según la arena. */
  g: GroupRef[];
  /** Volumen de la muestra (1 = pico normalizado a -3 dBFS). */
  gain: number;
  /** Rango de velocidad (tono) aleatorio, para evitar repetición. */
  rate?: [number, number];
  /** Cuánto de la síntesis original se conserva debajo de la muestra (0 = reemplazo total). */
  synth: number;
  /** Profundidad (0-1) con que baja la música un instante para que el efecto se oiga. */
  duck?: number;
}

export const LAYERS: Record<string, Layer> = {
  // impactos de arma contra armadura (armor_* = «Armor Impact From Sword», Dragon Studio; resto Kenney)
  hit: { g: [['armor', 'plateM', 'plateL', 'metalM']], gain: 0.85, rate: [0.93, 1.08], synth: 0.3, duck: 0.12 },
  bigHit: { g: ['metalH', ['armor', 'plateH']], gain: 1, rate: [0.9, 1.0], synth: 0.35, duck: 0.3 },
  bash: { g: ['plateH', 'punchH'], gain: 1, rate: [0.85, 0.95], synth: 0.4, duck: 0.3 },
  ambushHit: { g: ['metalH', 'chop'], gain: 1, rate: [0.95, 1.05], synth: 0.4, duck: 0.3 },
  magicHit: { g: [['glassL', 'softM']], gain: 0.5, rate: [0.9, 1.1], synth: 0.8, duck: 0.08 },
  metal: { g: [['metalM', 'metalL']], gain: 0.8, rate: [0.95, 1.15], synth: 0.35 },
  guard: { g: ['plateM'], gain: 0.8, rate: [0.9, 1.05], synth: 0.4, duck: 0.15 },
  shieldBreak: { g: ['glassH', 'metalM'], gain: 0.8, rate: [0.92, 1.08], synth: 0.5, duck: 0.2 },
  interrupt: { g: ['plateL'], gain: 0.6, rate: [1.0, 1.2], synth: 0.6 },
  ko: { g: ['punchH', 'plateH'], gain: 1, rate: [0.7, 0.8], synth: 0.6, duck: 0.4 },
  // pasos (según la superficie de la arena) y saltos
  step: { g: ['@step'], gain: 0.55, rate: [0.9, 1.12], synth: 0 },
  stepHeavy: { g: ['@step'], gain: 0.9, rate: [0.7, 0.85], synth: 0.5 },
  leapHop: { g: ['cloth'], gain: 0.8, rate: [0.9, 1.0], synth: 0.5 },
  leapLand: { g: ['softM'], gain: 0.8, rate: [0.9, 1.1], synth: 0.5 },
  warLeap: { g: ['belt'], gain: 0.8, rate: [0.85, 1.0], synth: 0.8 },
  warLand: { g: ['softH', 'punchH'], gain: 1, rate: [0.7, 0.85], synth: 0.6, duck: 0.35 },
  explosion: { g: ['softH'], gain: 0.7, rate: [0.65, 0.8], synth: 1, duck: 0.3 },
  // esquivas y movimientos
  roll: { g: [['cloth', 'belt']], gain: 0.8, rate: [0.9, 1.15], synth: 0.3 },
  evade: { g: ['cloth'], gain: 0.7, rate: [0.95, 1.2], synth: 0.7 },
  shadow: { g: ['cloth'], gain: 0.5, rate: [0.8, 1.0], synth: 0.8 },
  charge: { g: ['cloth'], gain: 0.7, rate: [0.8, 0.95], synth: 0.8 },
  // ataques de filo y arco
  daggerSwing: { g: ['slice'], gain: 0.5, rate: [1.05, 1.3], synth: 0.6 },
  daggerThrow: { g: ['slice'], gain: 0.45, rate: [1.1, 1.35], synth: 0.6 },
  stab: { g: ['slice', 'metalL'], gain: 0.55, rate: [1.0, 1.2], synth: 0.5 },
  flurryStart: { g: ['draw'], gain: 0.6, rate: [0.95, 1.1], synth: 0.7 },
  flurryHit: { g: ['metalL'], gain: 0.6, rate: [1.0, 1.25], synth: 0.4 },
  bowDraw: { g: ['creak'], gain: 0.6, rate: [1.1, 1.5], synth: 0.5 },
  arrowStick: { g: ['woodL'], gain: 0.8, rate: [0.95, 1.15], synth: 0.4 },
  // trampas
  trapPlace: { g: ['latch'], gain: 0.9, rate: [0.95, 1.1], synth: 0.4 },
  trapSnap: { g: ['latch', 'metalL'], gain: 1, rate: [0.9, 1.05], synth: 0.5, duck: 0.15 },
};

/** Superficie de pisada de cada arena (prefijo del grupo de pasos). */
export const SURFACE_STEP: Record<string, string> = { coliseum: 'stepR', ruins: 'stepC', sanctuary: 'stepS' };

/** Elige una variante del grupo distinta de la última usada (si hay más de una). `rnd` ∈ [0,1). */
export function pickVariant(keys: readonly string[], last: string | undefined, rnd: number): string | undefined {
  if (!keys.length) return undefined;
  const pool = keys.length > 1 ? keys.filter(k => k !== last) : keys;
  return pool[Math.min(pool.length - 1, Math.floor(rnd * pool.length))];
}

/** Agrupa las claves de muestras `prefijo_N` por prefijo. */
export function groupSamples(keys: readonly string[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const k of keys) { const p = k.replace(/_\d+$/, ''); (m.get(p) ?? m.set(p, []).get(p)!).push(k); }
  return m;
}

/** Decodifica un `data:` URI en bytes. */
export function dataUriBytes(uri: string): Uint8Array {
  const bin = atob(uri.slice(uri.indexOf(',') + 1));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
