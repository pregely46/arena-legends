import { CLASSES, ClassId, FIGHTER_IDS, RULES, SLOTS } from '../sim/config';

/**
 * Indicadores comparativos de cada clase (0 a 5) calculados a partir de los datos REALES de combate (config.ts),
 * no escritos a mano: así la pantalla de selección siempre coincide con el comportamiento de la clase.
 */
export interface ClassIndicators { damage: number; defense: number; mobility: number; control: number; range: number }
const clamp5 = (v: number): number => Math.max(1, Math.min(5, Math.round(v)));

/** Alcance máximo (px) entre las habilidades ofensivas de la clase. */
export function maxReach(id: ClassId): number {
  let best = 0;
  for (const s of SLOTS) {
    const a = CLASSES[id].abilities[s]; if (!a || s === 'a2' && a.kind !== 'projectile') continue;
    if (a.kind === 'projectile' && a.speed && a.life) best = Math.max(best, a.speed * Math.min(a.life, RULES.maxProjectileLife));
    else if (a.kind === 'zone' || a.kind === 'rain') best = Math.max(best, a.range ?? 0);
    else if (a.kind === 'melee' || a.kind === 'flurry') best = Math.max(best, a.range ?? 0);
    else if (a.kind === 'nova' || a.kind === 'fury') best = Math.max(best, a.radius ?? 0);
  }
  return best;
}
/** Puntuación de control: aturdir e inmovilizar pesan más que ralentizar, debilitar, envenenar, poner trampas o cubrirse con humo. */
export function controlCount(id: ClassId): number {
  let n = 0;
  for (const s of SLOTS) {
    const a = CLASSES[id].abilities[s]; if (!a) continue;
    n += (a.stun ? 1.5 : 0) + (a.root ? 1.5 : 0) + (a.slow ? 0.8 : 0) + (a.weaken ? 0.8 : 0) + (a.poison ? 0.6 : 0) + (a.trap ? 1 : 0) + (a.smoke ? 0.8 : 0);
  }
  return n;
}
/** Alcance del ataque básico (px): es el que se usa todo el tiempo, por eso pesa tanto como el mejor alcance. */
function basicReach(id: ClassId): number {
  const a = CLASSES[id].abilities.basic;
  if (!a) return 0;
  if (a.kind === 'projectile' && a.speed && a.life) return a.speed * Math.min(a.life, RULES.maxProjectileLife);
  return a.range ?? a.radius ?? 0;
}
export function indicators(id: ClassId): ClassIndicators {
  const c = CLASSES[id];
  const reach = (basicReach(id) + maxReach(id)) / 2;
  return {
    damage: c.ratings.dano, defense: c.ratings.defensa, mobility: c.ratings.movilidad,
    control: clamp5(controlCount(id) * 0.55 + 0.9), range: clamp5(reach < 120 ? 1 : reach < 220 ? 2 : reach < 420 ? 3 : reach < 640 ? 4 : 5),
  };
}
/** Dificultad de uso: 1 sencilla, 2 media, 3 exigente. */
export const USE_DIFFICULTY: Record<string, 1 | 2 | 3> = { warrior: 1, barbarian: 1, mage: 2, archer: 2, assassin: 3, rogue: 3 };
export const ALL_INDICATORS = Object.fromEntries(FIGHTER_IDS.map(id => [id, indicators(id)])) as Record<string, ClassIndicators>;
