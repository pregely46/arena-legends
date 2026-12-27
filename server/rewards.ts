/** Recompensas por partida online: las decide SOLO el servidor (el cliente nunca envía XP ni monedas). La base además las topa. */
export type Outcome = 'win' | 'loss' | 'draw';
const BASE: Record<Outcome, { xp: number; coins: number }> = { win: { xp: 60, coins: 30 }, draw: { xp: 35, coins: 15 }, loss: { xp: 25, coins: 10 } };
/** Menos de este tiempo con abandono/desconexión: la partida se guarda pero NO cuenta (evita regalar victorias abandonando al instante). */
export const MIN_COUNTED_SEC = 15;
/** Monedas del regalo de bienvenida (una sola vez por cuenta, validado en la base). */
export const WELCOME_COINS = 300;

export function rewardFor(outcome: Outcome, kind: 'casual' | 'ranked'): { xp: number; coins: number } {
  const b = BASE[outcome], k = kind === 'ranked' ? 1.25 : 1;
  return { xp: Math.round(b.xp * k), coins: Math.round(b.coins * k) };
}
export const outcomeOf = (winner: number, side: 0 | 1): Outcome => (winner < 0 ? 'draw' : winner === side ? 'win' : 'loss');
