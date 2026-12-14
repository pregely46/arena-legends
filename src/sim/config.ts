/**
 * Todos los valores de balance y de reglas, en un solo lugar y sin dependencias del motor gráfico.
 * Se ajustan después de probar el equilibrio (ver PROJECT_STATUS.md).
 */
export type ClassId = 'warrior' | 'mage' | 'dummy';
export type SlotId = 'basic' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | 'dodge';
export const SLOTS: SlotId[] = ['basic', 'a1', 'a2', 'a3', 'a4', 'ult', 'dodge'];
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface Column { x: number; y: number; r: number }

/** El Coliseo Antiguo. Simétrico por rotación de 180° alrededor del centro. */
export const ARENA = {
  w: 1280,
  h: 720,
  floor: { x0: 130, y0: 112, x1: 1150, y1: 628 },
  center: { x: 640, y: 370 },
  columns: [
    { x: 640 - 235, y: 370 - 135, r: 30 },
    { x: 640 + 235, y: 370 + 135, r: 30 },
    { x: 640 + 235, y: 370 - 135, r: 30 },
    { x: 640 - 235, y: 370 + 135, r: 30 },
    { x: 640, y: 370 - 190, r: 30 },
    { x: 640, y: 370 + 190, r: 30 },
  ] as Column[],
  spawns: [
    { x: 640 - 430, y: 370 },
    { x: 640 + 430, y: 370 },
  ],
};

export const RULES = {
  fixedDt: 1 / 60,
  roundTime: 180,
  countdown: 3,
  /** Tras terminar un efecto de control (aturdir/inmovilizar) no se puede volver a controlar durante este tiempo. */
  ccImmunity: 1.2,
  /** Si se interrumpe un hechizo, su reutilización queda en este factor de la original. */
  interruptCdFactor: 0.4,
  /** Pausa mínima entre habilidades (segundos). */
  gcd: 0.18,
  /** Una pulsación se recuerda este tiempo si el personaje está ocupado. */
  inputBuffer: 0.14,
  fighterRadius: 20,
  /** Reutilización inicial de las definitivas (no se abre con definitiva). */
  ultInitialCd: 14,
  maxProjectileLife: 2,
  /** Distancia (px) de las habilidades de área cuando no hay objetivo fijado: delante del personaje. */
  defaultAimDistance: 280,
  /** Rendimiento decreciente de controles (aturdir/inmovilizar): duración relativa del 1.º, 2.º y 3.º seguidos. */
  drFactors: [1, 0.5, 0.25],
  /** Segundos sin recibir controles para que el rendimiento decreciente se reinicie. */
  drWindow: 8,
};

export type AbilityKind =
  | 'melee' // arco frontal
  | 'projectile'
  | 'dash' // carga
  | 'blink' // teletransporte
  | 'nova' // explosión alrededor (con inmovilización)
  | 'guard' // reducción de daño
  | 'shield' // absorción
  | 'fury' // círculo completo con preparación
  | 'zone' // zona marcada que explota
  | 'roll'; // esquiva

export interface AbilityDef {
  id: string;
  slot: SlotId;
  kind: AbilityKind;
  name: string;
  desc: string;
  cooldown: number;
  /** Preparación visible antes del efecto (s). */
  windup: number;
  /** Fracción de la velocidad de movimiento mientras se prepara. */
  castMove: number;
  damage?: number;
  damageMin?: number;
  range?: number;
  arcDeg?: number;
  radius?: number;
  speed?: number;
  life?: number;
  stun?: number;
  root?: number;
  /** Ralentización posterior (o por impacto): duración (s) y multiplicador de velocidad. */
  slow?: { dur: number; mul: number };
  reduction?: number;
  absorb?: number;
  duration?: number;
  distance?: number;
  /** Se bloquea si el personaje está inmovilizado (desplazamientos). */
  needsMove?: boolean;
  /** Tiempo para volver a actuar tras el efecto. */
  recover?: number;
  /** Etiqueta para los efectos visuales. */
  fx: string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  tagline: string;
  hp: number;
  speed: number;
  radius: number;
  /** Para la pantalla de selección (0 a 5). */
  ratings: { movilidad: number; dano: number; defensa: number };
  style: string;
  abilities: Partial<Record<SlotId, AbilityDef>>;
}

const dodge = (): AbilityDef => ({
  id: 'dodge', slot: 'dodge', kind: 'roll', name: 'Esquiva', desc: 'Rodás rápido en la dirección de movimiento. Sin invulnerabilidad: sirve para cambiar de posición, no para ignorar el golpe.',
  cooldown: 4, windup: 0, castMove: 0, distance: 150, speed: 820, needsMove: true, recover: 0.05, fx: 'roll',
});

export const WARRIOR: ClassDef = {
  id: 'warrior', name: 'Guerrero', tagline: 'Acero y presión', hp: 1700, speed: 250, radius: RULES.fighterRadius,
  ratings: { movilidad: 3, dano: 4, defensa: 5 },
  style: 'Cuerpo a cuerpo. Cierra la distancia, mantiene la presión y reserva el aturdimiento para cortar hechizos.',
  abilities: {
    basic: { id: 'cut', slot: 'basic', kind: 'melee', name: 'Corte', desc: 'Tajo en arco frontal.', cooldown: 0.65, windup: 0.11, castMove: 0.75, damage: 26, range: 84, arcDeg: 120, recover: 0, fx: 'slash' },
    a1: { id: 'power', slot: 'a1', kind: 'melee', name: 'Golpe poderoso', desc: 'Tajo pesado con preparación breve. 95 de daño.', cooldown: 5, windup: 0.26, castMove: 0.4, damage: 95, range: 98, arcDeg: 100, recover: 0.1, fx: 'heavy' },
    a2: { id: 'charge', slot: 'a2', kind: 'dash', name: 'Carga', desc: 'Embestida en la dirección en que corrés. 60 de daño y ralentiza 1,5 s si choca con el enemigo. Las columnas y paredes la detienen.', cooldown: 8, windup: 0, castMove: 0, damage: 60, distance: 300, speed: 1050, needsMove: true, recover: 0.12, slow: { dur: 1.5, mul: 0.6 }, fx: 'charge' },
    a3: { id: 'stun', slot: 'a3', kind: 'melee', name: 'Impacto aturdidor', desc: 'Golpe de escudo: 40 de daño y aturde 1 s. Interrumpe hechizos.', cooldown: 12, windup: 0.14, castMove: 0.5, damage: 40, range: 88, arcDeg: 90, stun: 1, recover: 0.05, fx: 'bash' },
    a4: { id: 'guard', slot: 'a4', kind: 'guard', name: 'Defensa de acero', desc: 'Recibís 60% menos de daño durante 3 s.', cooldown: 18, windup: 0, castMove: 1, reduction: 0.6, duration: 3, recover: 0, fx: 'guard' },
    ult: { id: 'fury', slot: 'ult', kind: 'fury', name: 'Furia del campeón', desc: 'Tras una preparación visible de 0,7 s, ataque circular de 180 de daño.', cooldown: 40, windup: 0.7, castMove: 0.35, damage: 180, radius: 128, recover: 0.2, fx: 'fury' },
    dodge: dodge(),
  },
};

export const MAGE: ClassDef = {
  id: 'mage', name: 'Mago', tagline: 'Arcano y control', hp: 1000, speed: 217, radius: RULES.fighterRadius,
  ratings: { movilidad: 4, dano: 5, defensa: 2 },
  style: 'A distancia. Mantiene la separación, usa las columnas y castiga a quien no esquiva.',
  abilities: {
    basic: { id: 'missile', slot: 'basic', kind: 'projectile', name: 'Proyectil arcano', desc: 'Pequeño proyectil hacia el objetivo. Lo bloquean las columnas.', cooldown: 0.7, windup: 0.08, castMove: 0.9, damage: 35, speed: 640, radius: 8, life: 1.1, recover: 0, fx: 'arcane' },
    a1: { id: 'fireball', slot: 'a1', kind: 'projectile', name: 'Bola de fuego', desc: 'Prepara 0,7 s y lanza una bola de 120 de daño. Un aturdimiento la interrumpe.', cooldown: 5, windup: 0.7, castMove: 0.4, damage: 120, speed: 470, radius: 15, life: 1.6, recover: 0.1, fx: 'fire' },
    a2: { id: 'blink', slot: 'a2', kind: 'blink', name: 'Teletransportación', desc: 'Salto instantáneo en la dirección en que corrés (hasta 260 px). Nunca termina dentro de un obstáculo.', cooldown: 10, windup: 0, castMove: 1, distance: 260, needsMove: true, recover: 0.05, fx: 'blink' },
    a3: { id: 'nova', slot: 'a3', kind: 'nova', name: 'Nova de hielo', desc: 'Explosión de hielo: 40 de daño, inmoviliza 1,5 s y luego ralentiza 1,5 s (puede seguir lanzando hechizos). Las columnas la frenan.', cooldown: 12, windup: 0.14, castMove: 0.5, damage: 40, radius: 135, root: 1.5, slow: { dur: 1.5, mul: 0.65 }, recover: 0.05, fx: 'nova' },
    a4: { id: 'barrier', slot: 'a4', kind: 'shield', name: 'Barrera arcana', desc: 'Escudo que absorbe 160 de daño durante 4 s como máximo.', cooldown: 18, windup: 0, castMove: 1, absorb: 160, duration: 4, recover: 0, fx: 'barrier' },
    ult: { id: 'storm', slot: 'ult', kind: 'zone', name: 'Tormenta elemental', desc: 'Marca una zona sobre el objetivo (hasta 440 px). Tras 1,2 s explota: hasta 220 de daño en el centro. Se puede escapar.', cooldown: 40, windup: 0.18, castMove: 0.6, damage: 220, damageMin: 120, range: 440, radius: 118, duration: 1.2, recover: 0.1, fx: 'storm' },
    dodge: dodge(),
  },
};

export const DUMMY: ClassDef = {
  id: 'dummy', name: 'Muñeco de entrenamiento', tagline: 'Objetivo', hp: 3000, speed: 0, radius: 24,
  ratings: { movilidad: 0, dano: 0, defensa: 0 }, style: 'Objetivo inmóvil.', abilities: {},
};

export const CLASSES: Record<ClassId, ClassDef> = { warrior: WARRIOR, mage: MAGE, dummy: DUMMY };

/** Teclas por defecto (mano derecha: flechas; mano izquierda: habilidades). */
export const KEYS: Record<Exclude<SlotId, 'basic'>, string> = { a1: 'S', a2: 'D', a3: 'F', a4: 'Q', ult: 'R', dodge: 'ESPACIO' };
