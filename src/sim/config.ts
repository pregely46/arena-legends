/**
 * Todos los valores de balance y de reglas, en un solo lugar y sin dependencias del motor gráfico.
 * Se ajustan después de probar el equilibrio (ver PROJECT_STATUS.md).
 */
export type ClassId = 'warrior' | 'mage' | 'assassin' | 'archer' | 'barbarian' | 'rogue' | 'dummy';
/** Los seis combatientes jugables, en el orden de la pantalla de selección. */
export const FIGHTER_IDS: Exclude<ClassId, 'dummy'>[] = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue'];
export type SlotId = 'basic' | 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | 'dodge';
export const SLOTS: SlotId[] = ['basic', 'a1', 'a2', 'a3', 'a4', 'ult', 'dodge'];
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface Column { x: number; y: number; r: number }

export type ArenaId = 'coliseum' | 'ruins' | 'sanctuary';
export interface ArenaDef {
  id: ArenaId; name: string; tagline: string; w: number; h: number;
  floor: { x0: number; y0: number; x1: number; y1: number };
  center: { x: number; y: number };
  columns: Column[];
  spawns: { x: number; y: number }[];
}
const C = { x: 640, y: 370 };
/** Refleja un obstáculo por rotación de 180° alrededor del centro: todas las arenas son justas para ambos lados. */
const rot = (c: Column): Column => ({ x: 2 * C.x - c.x, y: 2 * C.y - c.y, r: c.r });
const sym = (cs: Column[]): Column[] => [...cs, ...cs.map(rot)];

/** Tres escenarios 1 contra 1. Cada uno es simétrico por rotación de 180° (mismas oportunidades de cobertura para los dos lados). */
export const ARENAS: Record<ArenaId, ArenaDef> = {
  /** El Coliseo Antiguo: seis columnas macizas; cobertura equilibrada y rutas largas. */
  coliseum: {
    id: 'coliseum', name: 'Coliseo Antiguo', tagline: 'Seis columnas, rutas abiertas', w: 1280, h: 720,
    floor: { x0: 130, y0: 112, x1: 1150, y1: 628 }, center: C,
    columns: [
      { x: 640 - 235, y: 370 - 135, r: 30 }, { x: 640 + 235, y: 370 + 135, r: 30 },
      { x: 640 + 235, y: 370 - 135, r: 30 }, { x: 640 - 235, y: 370 + 135, r: 30 },
      { x: 640, y: 370 - 190, r: 30 }, { x: 640, y: 370 + 190, r: 30 },
    ],
    spawns: [{ x: 640 - 430, y: 370 }, { x: 640 + 430, y: 370 }],
  },
  /** Ruinas del Reino: muralla derruida en diagonal (tres bloques) y dos pilares caídos; el centro queda abierto pero los flancos se cierran. */
  ruins: {
    id: 'ruins', name: 'Ruinas del Reino', tagline: 'Muralla rota y flancos cerrados', w: 1280, h: 720,
    floor: { x0: 130, y0: 112, x1: 1150, y1: 628 }, center: C,
    columns: sym([
      { x: 640 - 120, y: 370 - 150, r: 34 }, { x: 640 - 170, y: 370 - 105, r: 24 }, { x: 640 - 215, y: 370 - 62, r: 20 },
      { x: 640 - 330, y: 370 + 150, r: 26 },
    ]),
    spawns: [{ x: 640 - 440, y: 370 }, { x: 640 + 440, y: 370 }],
  },
  /** Santuario de Hielo: un gran cristal central y cuatro agujas; suelo más estrecho y vertical, favorece el juego corto. */
  sanctuary: {
    id: 'sanctuary', name: 'Santuario de Hielo', tagline: 'Cristal central y pasillos', w: 1280, h: 720,
    floor: { x0: 190, y0: 112, x1: 1090, y1: 628 }, center: C,
    columns: [
      { x: 640, y: 370, r: 52 },
      ...sym([{ x: 640 - 250, y: 370 - 150, r: 24 }, { x: 640 - 120, y: 370 + 175, r: 22 }]),
    ],
    spawns: [{ x: 640 - 380, y: 370 }, { x: 640 + 380, y: 370 }],
  },
};
export const ARENA_IDS: ArenaId[] = ['coliseum', 'ruins', 'sanctuary'];

/** Arena activa. Es un objeto único que se modifica en el lugar (`useArena`) para que la geometría, la navegación y las pruebas lean siempre lo mismo. */
export const ARENA: ArenaDef = { ...ARENAS.coliseum, columns: [...ARENAS.coliseum.columns] };
export function useArena(id: ArenaId = 'coliseum'): ArenaDef {
  if (ARENA.id !== id) Object.assign(ARENA, { ...ARENAS[id], columns: [...ARENAS[id].columns] });
  return ARENA;
}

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
  /** Veneno: daño por segundo y por acumulación, máximo de acumulaciones, duración (se renueva al aplicar) y paso de cálculo. */
  poisonDps: 7, poisonMax: 5, poisonDur: 5, poisonTick: 0.5,
  /** Furia del Bárbaro: ganancia por daño causado y recibido, bonus máximo de daño (a 100 de furia) y caída por segundo tras 3 s sin combate. */
  rageDealt: 0.12, rageTaken: 0.08, rageMaxBonus: 0.3, rageDecay: 4,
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
  | 'roll' // esquiva
  | 'leap' // salto: no choca con el rival al volar y aterriza (con daño en área opcional)
  | 'retreat' // desplazamiento alejándose del rival
  | 'trap' // trampa visible en el suelo
  | 'smoke' // nube de humo (cobertura contra proyectiles o niebla asfixiante)
  | 'ambush' // desaparece y golpea el punto marcado
  | 'flurry' // se pega al rival y encadena golpes rápidos (canalizado)
  | 'buff' // potenciación temporal
  | 'rain'; // lluvia de proyectiles sobre una zona marcada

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
  // ---- v0.5 ----
  /** Golpes extra del mismo ataque cuerpo a cuerpo (cada uno con el daño completo) separados por `gap` segundos. */
  combo?: { hits: number; gap: number };
  /** Acumulaciones de veneno que aplica al impactar. */
  poison?: number;
  /** El impacto ignora la reducción de daño y los escudos del objetivo. */
  pierce?: boolean;
  /** Multiplicador de daño si el objetivo está vulnerable (aturdido, inmovilizado, ralentizado o preparando una habilidad). */
  bonusVuln?: number;
  /** Debilitar: el objetivo hace menos daño durante `dur` segundos. */
  weaken?: { dur: number; mul: number };
  /** Aceleración propia tras usar la habilidad. */
  haste?: { dur: number; mul: number };
  /** Blink/ráfaga: si el rival está dentro de este alcance y a la vista, se aparece pegado a él (por detrás). */
  toward?: number;
  /** Ráfaga canalizada: número de golpes e intervalo (s). */
  hits?: number; interval?: number;
  /** Humo: 'cover' bloquea proyectiles enemigos; 'choke' ralentiza al rival y protege a su dueño. */
  smoke?: 'cover' | 'choke';
  /** Distancia hacia delante a la que se coloca una trampa o nube (0 = sobre el personaje). */
  place?: number;
  /** Trampa: tiempo de armado (s), vida (s) y máximo simultáneo. */
  trap?: { arm: number; life: number; max: number };
  /** Lluvia: pulsos y separación (s); `duration` es el aviso previo. */
  pulses?: number; gap?: number;
  /** Daño extra por acumulación de veneno (consume las acumulaciones). */
  perStack?: number;
  /** Potenciación: duración y multiplicadores. */
  buff?: { dur: number; dmgMul: number; speedMul: number; cdRate: number };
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
  // ---- v0.5: pantalla de selección ----
  role?: string;
  strengths?: string[]; weaknesses?: string[]; tips?: string[];
  /** Mecánica propia de clase: furia acumulable (Bárbaro). */
  rage?: boolean;
}

const dodge = (): AbilityDef => ({
  id: 'dodge', slot: 'dodge', kind: 'roll', name: 'Esquiva', desc: 'Rodás rápido en la dirección de movimiento. Sin invulnerabilidad: sirve para cambiar de posición, no para ignorar el golpe.',
  cooldown: 4, windup: 0, castMove: 0, distance: 150, speed: 820, needsMove: true, recover: 0.05, fx: 'roll',
});

export const WARRIOR: ClassDef = {
  id: 'warrior', name: 'Guerrero', tagline: 'Acero y presión', hp: 1700, speed: 250, radius: RULES.fighterRadius,
  ratings: { movilidad: 3, dano: 4, defensa: 5 },
  style: 'Cuerpo a cuerpo. Cierra la distancia, mantiene la presión y reserva el aturdimiento para cortar hechizos.',
  role: 'Tanque ofensivo',
  strengths: ['La mayor vida y defensa: aguanta y castiga de cerca', 'Impacto aturdidor corta hechizos'], weaknesses: ['Lento para cerrar distancia sin Carga', 'Sufre contra rivales que lo golpean de lejos'],
  tips: ['Cerrá la distancia con Carga, castigá con Golpe poderoso y reservá el Impacto aturdidor para cortar hechizos.', 'Defensa de acero antes de entrar en la zona de una Lluvia o de una Nova.'],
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
  role: 'Control a distancia',
  strengths: ['Proyectiles potentes y control de zona', 'Escape con Teletransportación y Barrera arcana'], weaknesses: ['Poca vida: cae rápido bajo presión cuerpo a cuerpo', 'Sus defensas se agotan con las reutilizaciones largas'],
  tips: ['Mantené la distancia, usá las columnas como cobertura, inmovilizá con Nova de hielo y escapá con Teletransportación.', 'La Bola de fuego se interrumpe con un aturdimiento: lanzala fuera de su alcance.'],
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

export const ASSASSIN: ClassDef = {
  id: 'assassin', name: 'Asesino', tagline: 'Sombra y filo', hp: 1200, speed: 275, radius: RULES.fighterRadius,
  ratings: { movilidad: 5, dano: 5, defensa: 1 }, role: 'Daño explosivo',
  style: 'Cuerpo a cuerpo veloz. Entra por sorpresa, castiga a quien está controlado o preparando algo y se retira antes del contragolpe.',
  strengths: ['Mucha movilidad y daño en ráfaga', 'Castiga aturdimientos, inmovilizaciones y lanzamientos'], weaknesses: ['Poca vida', 'Sin protección sostenida: si lo atrapan, cae rápido'],
  tips: ['Paso sombrío te pone detrás del rival: aprovechá para Puñalada letal.', 'La Danza se interrumpe con un aturdimiento o si el rival rueda lejos.'],
  abilities: {
    basic: { id: 'twin', slot: 'basic', kind: 'melee', name: 'Corte doble', desc: 'Dos tajos rápidos seguidos de 20 de daño cada uno.', cooldown: 0.6, windup: 0.08, castMove: 0.85, damage: 20, range: 72, arcDeg: 110, combo: { hits: 2, gap: 0.1 }, recover: 0, fx: 'slash' },
    a1: { id: 'lethal', slot: 'a1', kind: 'melee', name: 'Puñalada letal', desc: 'Estocada de 95 de daño; ×1,8 si el rival está aturdido, inmovilizado, ralentizado o preparando una habilidad.', cooldown: 5, windup: 0.28, castMove: 0.4, damage: 95, range: 76, arcDeg: 70, bonusVuln: 1.8, recover: 0.08, fx: 'stab' },
    a2: { id: 'shadowstep', slot: 'a2', kind: 'blink', name: 'Paso sombrío', desc: 'Te teletransportás detrás del rival si está a menos de 340 px y a la vista; si no, saltás 240 px hacia donde corrés. Acelera 1,2 s.', cooldown: 10, windup: 0, castMove: 1, distance: 240, toward: 340, needsMove: true, recover: 0.05, haste: { dur: 1.2, mul: 1.25 }, fx: 'shadow' },
    a3: { id: 'cripple', slot: 'a3', kind: 'melee', name: 'Golpe incapacitante', desc: 'Tajo a un tendón: 30 de daño, aturde 0,7 s y ralentiza 1,5 s.', cooldown: 13, windup: 0.16, castMove: 0.5, damage: 30, range: 76, arcDeg: 80, stun: 0.7, slow: { dur: 1.5, mul: 0.6 }, recover: 0.05, fx: 'bash' },
    a4: { id: 'evasion', slot: 'a4', kind: 'guard', name: 'Evasión', desc: 'Esquivás casi todo: 85% menos de daño durante 1,1 s y corrés más rápido 1,5 s. Purga el veneno.', cooldown: 14, windup: 0, castMove: 1, reduction: 0.85, duration: 1.1, haste: { dur: 1.5, mul: 1.3 }, recover: 0, fx: 'evade' },
    ult: { id: 'dance', slot: 'ult', kind: 'flurry', name: 'Danza de las sombras', desc: 'Te pegás al rival (si está a menos de 340 px) y lanzás 6 tajos de 40 de daño en 0,84 s. Se interrumpe con un aturdimiento y falla si el rival se aleja.', cooldown: 40, windup: 0.3, castMove: 0.2, damage: 40, range: 104, hits: 6, interval: 0.14, toward: 340, recover: 0.15, fx: 'dance' },
    dodge: dodge(),
  },
};

export const ARCHER: ClassDef = {
  id: 'archer', name: 'Arquero', tagline: 'Precisión y distancia', hp: 1150, speed: 248, radius: RULES.fighterRadius,
  ratings: { movilidad: 3, dano: 4, defensa: 2 }, role: 'Fuego físico a distancia',
  style: 'A distancia. Flechas rápidas y exactas, control por inmovilización y cobertura de humo; recompensa la anticipación.',
  strengths: ['Flechas más veloces y de más alcance que los hechizos', 'Ignora escudos y defensas con la flecha perforante'], weaknesses: ['Sin escudo propio ni aturdimiento', 'Débil si lo alcanzan: pocas formas de escapar de un cuerpo a cuerpo'],
  tips: ['Inmovilizá y luego disparás la perforante.', 'La lluvia avisa dónde cae: lanzala sobre quien está inmovilizado.'],
  abilities: {
    basic: { id: 'shot', slot: 'basic', kind: 'projectile', name: 'Disparo de flecha', desc: 'Flecha veloz de 28 de daño. Las columnas la detienen.', cooldown: 0.8, windup: 0.14, castMove: 0.8, damage: 28, speed: 780, radius: 7, life: 1.3, recover: 0, fx: 'arrow' },
    a1: { id: 'pierce', slot: 'a1', kind: 'projectile', name: 'Flecha perforante', desc: 'Tensa 0,45 s y dispara una flecha de 80 de daño que ignora guardias y escudos. Las columnas la detienen.', cooldown: 7.5, windup: 0.45, castMove: 0.4, damage: 80, speed: 900, radius: 8, life: 1.3, pierce: true, recover: 0.1, fx: 'arrowPierce' },
    a2: { id: 'leap', slot: 'a2', kind: 'leap', name: 'Salto evasivo', desc: 'Salto de 250 px en la dirección en que corrés. Sin daño; las columnas lo detienen.', cooldown: 7, windup: 0, castMove: 0, distance: 250, speed: 900, needsMove: true, recover: 0.05, fx: 'leap' },
    a3: { id: 'snare', slot: 'a3', kind: 'projectile', name: 'Flecha inmovilizadora', desc: 'Flecha de 20 de daño que inmoviliza 1,1 s (puede seguir atacando). Las columnas la detienen.', cooldown: 13, windup: 0.3, castMove: 0.5, damage: 20, speed: 720, radius: 8, life: 1.2, root: 1.1, recover: 0.05, fx: 'arrowSnare' },
    a4: { id: 'curtain', slot: 'a4', kind: 'smoke', name: 'Cortina de humo', desc: 'Nube de 95 px de radio a 150 px delante tuyo durante 3,2 s: detiene los proyectiles enemigos que la cruzan. Purga el veneno.', cooldown: 20, windup: 0, castMove: 1, radius: 95, duration: 3.2, smoke: 'cover', place: 150, recover: 0, fx: 'smoke' },
    ult: { id: 'rain', slot: 'ult', kind: 'rain', name: 'Lluvia de flechas', desc: 'Marca una zona (hasta 460 px). Tras 1 s caen 4 oleadas de 42 de daño cada 0,35 s. El círculo avisa: se puede salir.', cooldown: 40, windup: 0.2, castMove: 0.6, damage: 42, range: 460, radius: 135, duration: 1, pulses: 4, gap: 0.35, recover: 0.1, fx: 'rain' },
    dodge: dodge(),
  },
};

export const BARBARIAN: ClassDef = {
  id: 'barbarian', name: 'Bárbaro', tagline: 'Furia y destrucción', hp: 1450, speed: 238, radius: RULES.fighterRadius,
  ratings: { movilidad: 3, dano: 5, defensa: 3 }, role: 'Poder destructivo', rage: true,
  style: 'Cuerpo a cuerpo de golpes lentos y devastadores. Cuanto más pelea, más furia acumula (hasta +30% de daño).',
  strengths: ['El mayor daño en área', 'Furia: crece al dar y recibir daño'], weaknesses: ['Sus ataques fuertes se ven venir (preparación larga)', 'Defensa corta frente a la del Guerrero'],
  tips: ['Salto de guerra para cerrar distancia y Rugido para cortar hechizos.', 'Golpe devastador: acertalo cuando el rival está ralentizado o inmovilizado.'],
  abilities: {
    basic: { id: 'axe', slot: 'basic', kind: 'melee', name: 'Hachazo', desc: 'Tajo ancho de 36 de daño (arco de 140°).', cooldown: 0.8, windup: 0.18, castMove: 0.6, damage: 36, range: 92, arcDeg: 140, recover: 0, fx: 'slash' },
    a1: { id: 'devastate', slot: 'a1', kind: 'melee', name: 'Golpe devastador', desc: 'Preparación larga y visible de 0,55 s; 130 de daño en un arco de 150°.', cooldown: 8, windup: 0.55, castMove: 0.25, damage: 130, range: 108, arcDeg: 150, recover: 0.25, fx: 'devastate' },
    a2: { id: 'warleap', slot: 'a2', kind: 'leap', name: 'Salto de guerra', desc: 'Saltás 290 px; al aterrizar: 60 de daño en área (95 px) y ralentiza 1,2 s.', cooldown: 10, windup: 0, castMove: 0, distance: 290, speed: 800, radius: 95, damage: 60, slow: { dur: 1.2, mul: 0.65 }, needsMove: true, recover: 0.2, fx: 'warleap' },
    a3: { id: 'roar', slot: 'a3', kind: 'nova', name: 'Rugido intimidante', desc: 'Onda de 165 px: 15 de daño, aturde 0,5 s (interrumpe hechizos) y el rival hace 30% menos de daño durante 4 s.', cooldown: 15, windup: 0.3, castMove: 0.4, damage: 15, radius: 165, stun: 0.5, weaken: { dur: 4, mul: 0.7 }, recover: 0.05, fx: 'roar' },
    a4: { id: 'resist', slot: 'a4', kind: 'guard', name: 'Resistencia salvaje', desc: 'Recibís 40% menos de daño durante 4 s. Purga el veneno.', cooldown: 20, windup: 0, castMove: 1, reduction: 0.4, duration: 4, recover: 0, fx: 'resist' },
    ult: { id: 'frenzy', slot: 'ult', kind: 'buff', name: 'Frenesí berserker', desc: 'Durante 7 s: +30% de daño, +18% de velocidad y las habilidades se recargan 35% más rápido. Llena la furia.', cooldown: 50, windup: 0.35, castMove: 0.5, buff: { dur: 7, dmgMul: 1.3, speedMul: 1.18, cdRate: 1.35 }, recover: 0.05, fx: 'frenzy' },
    dodge: dodge(),
  },
};

export const ROGUE: ClassDef = {
  id: 'rogue', name: 'Pícaro', tagline: 'Veneno y engaño', hp: 1200, speed: 260, radius: RULES.fighterRadius,
  ratings: { movilidad: 4, dano: 3, defensa: 3 }, role: 'Desgaste y control',
  style: 'Desgasta con veneno acumulable, planta trampas visibles y marca el ritmo; su definitiva cobra cada acumulación de veneno.',
  strengths: ['Daño progresivo que ignora defensas', 'Trampas y humo para controlar el espacio'], weaknesses: ['Daño directo bajo', 'Las trampas se ven: rodarlas o saltarlas las anula'],
  tips: ['Envenená 3 o más veces antes de la Emboscada.', 'Las defensivas del rival purgan el veneno: guardá la definitiva para cuando se gaste la suya.'],
  abilities: {
    basic: { id: 'venom', slot: 'basic', kind: 'melee', name: 'Corte envenenado', desc: 'Tajo rápido de 18 de daño que aplica 1 acumulación de veneno.', cooldown: 0.6, windup: 0.1, castMove: 0.85, damage: 18, range: 70, arcDeg: 100, poison: 1, recover: 0, fx: 'slash' },
    a1: { id: 'toxic', slot: 'a1', kind: 'projectile', name: 'Daga tóxica', desc: 'Lanza una daga de 42 de daño con 2 acumulaciones de veneno. Las columnas la detienen.', cooldown: 6, windup: 0.2, castMove: 0.6, damage: 42, speed: 740, radius: 8, life: 1.1, poison: 2, recover: 0.05, fx: 'dagger' },
    a2: { id: 'retreat', slot: 'a2', kind: 'retreat', name: 'Retirada astuta', desc: 'Retrocede 230 px lejos del rival y corre 30% más rápido durante 1,5 s.', cooldown: 9, windup: 0, castMove: 0, distance: 230, speed: 760, haste: { dur: 1.5, mul: 1.3 }, recover: 0.05, fx: 'retreat' },
    a3: { id: 'trap', slot: 'a3', kind: 'trap', name: 'Trampa debilitante', desc: 'Coloca una trampa visible 80 px delante (armada tras 0,7 s, dura 14 s, máx. 2): inmoviliza 0,9 s, ralentiza 2,5 s, debilita (−25% de daño 3 s) y envenena. Rodar o saltar sobre ella no la activa.', cooldown: 11, windup: 0.25, castMove: 0.5, radius: 36, place: 80, trap: { arm: 0.7, life: 14, max: 2 }, root: 0.9, slow: { dur: 2.5, mul: 0.55 }, weaken: { dur: 3, mul: 0.75 }, poison: 1, recover: 0.05, fx: 'trap' },
    a4: { id: 'bomb', slot: 'a4', kind: 'smoke', name: 'Bomba de humo', desc: 'Nube de 115 px sobre vos durante 3,5 s: recibís 35% menos de daño dentro, detiene los proyectiles enemigos que la cruzan y el rival que entra queda ralentizado. Purga el veneno.', cooldown: 18, windup: 0, castMove: 1, radius: 115, duration: 3.5, smoke: 'choke', place: 0, reduction: 0.35, slow: { dur: 0.4, mul: 0.65 }, recover: 0, fx: 'smoke' },
    ult: { id: 'ambush', slot: 'ult', kind: 'ambush', name: 'Emboscada mortal', desc: 'Marcás al rival; tras 0,55 s aparecés en esa posición: 100 de daño +32 por acumulación de veneno (las consume). Si el rival se aleja del marcador, fallás y quedás expuesto.', cooldown: 38, windup: 0.55, castMove: 0.5, damage: 100, perStack: 32, radius: 105, recover: 0.2, fx: 'ambush' },
    dodge: dodge(),
  },
};

export const DUMMY: ClassDef = {
  id: 'dummy', name: 'Muñeco de entrenamiento', tagline: 'Objetivo', hp: 3000, speed: 0, radius: 24,
  ratings: { movilidad: 0, dano: 0, defensa: 0 }, style: 'Objetivo inmóvil.', abilities: {},
};

export const CLASSES: Record<ClassId, ClassDef> = { warrior: WARRIOR, mage: MAGE, assassin: ASSASSIN, archer: ARCHER, barbarian: BARBARIAN, rogue: ROGUE, dummy: DUMMY };

/** Teclas por defecto (mano derecha: flechas; mano izquierda: habilidades). */
export const KEYS: Record<Exclude<SlotId, 'basic'>, string> = { a1: 'S', a2: 'D', a3: 'F', a4: 'Q', ult: 'R', dodge: 'ESPACIO' };
