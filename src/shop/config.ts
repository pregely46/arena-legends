import type { Difficulty } from '../sim/config';

/**
 * Valores económicos (configurables). Todo se mide en Monedas de Arena (coins) y Gemas de Arena (gems).
 * Las gemas sólo se ganan jugando: no hay compra con dinero real en esta versión (ni botones de pago).
 */
export const ECON = {
  /** Regalo único al crear la cuenta local (y a los jugadores que vienen de v0.6). */
  starter: { coins: 500, gems: 0 },
  match: {
    win: 40, loss: 15, draw: 20, rankedWin: 60, rankedLoss: 20,
    /** Partidas más cortas que esto no dan monedas (evita reiniciar una y otra vez). */
    minSeconds: 20,
    diff: { easy: 0.75, normal: 1, hard: 1.1 } as Record<Difficulty, number>,
  },
  levelUp: 100,
  /** Reto diario 75–150 y semanal 300–600, según el valor de XP del reto (v0.6). */
  challenge: { daily: [75, 150, 40, 60], weekly: [300, 600, 200, 400] } as Record<'daily' | 'weekly', number[]>,
  /** Logros: 50–500 monedas según su XP. */
  achievement: { min: 50, max: 500, perXp: 1.5 },
  rankUp: { coins: 150 },
  mastery: { coins: 60 },
  /** Gemas: sólo hitos. */
  gems: { rankPromotion: { gold: 5, platinum: 10, diamond: 15, master: 25, legend: 50 } as Record<string, number>, levelEvery: 10, levelGems: 5, masteryMilestone: { 10: 5, 20: 10 } as Record<number, number>, hardAch: 5 },
  /** Logros «difíciles» que dan gemas además de monedas. */
  hardAch: ['rankDiamond', 'rankMaster', 'rankLegend', 'wins100', 'streak10', 'level50', 'hardWins10', 'mastery10', 'challenges25'],
  historyMax: 100, opsMax: 200, claimedMax: 600,
};
