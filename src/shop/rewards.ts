import { FIGHTER_IDS } from '../sim/config';
import { ACH_BY_ID } from '../meta/achievements';
import { unlockMet } from '../meta/cosmetics';
import type { Profile } from '../meta/profile';
import type { Progress, Report } from '../meta/progress';
import { RANKS } from '../meta/ranks';
import type { MatchSummary } from '../meta/types';
import { levelInfo, masteryInfo } from '../meta/xp';
import { ECON } from './config';
import { awardItem, grant, grantStarter } from './economy';
import type { ShopState } from './state';
import type { Item } from './types';

/**
 * Recompensas en monedas y gemas, integradas con la progresión de v0.6 (no hay un segundo sistema de niveles ni de logros).
 * Cada recompensa tiene un id determinista: ante una recarga, un reintento o la migración nunca se cobra dos veces.
 * Sin monedas: entrenamiento (ni siquiera llega aquí), abandono voluntario y partidas inválidas (demasiado cortas).
 */
export interface RewardLine { id: string; reason: 'match' | 'level' | 'rank' | 'ach' | 'challenge' | 'mastery'; coins: number; gems: number; /** dato para mostrar (logro, nivel, rango…) */ ref?: string }

const lerp = (lo: number, hi: number, x0: number, x1: number, x: number): number => Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0 || 1))));
export const challengeCoins = (scope: 'daily' | 'weekly', xp: number): number => { const [lo, hi, x0, x1] = ECON.challenge[scope]; return lerp(lo, hi, x0, x1, xp); };
export const achievementCoins = (xp: number): number => Math.min(ECON.achievement.max, Math.max(ECON.achievement.min, Math.round((xp * ECON.achievement.perXp) / 10) * 10));
export const achievementGems = (id: string): number => (ECON.hardAch.includes(id) ? ECON.gems.hardAch : 0);

/** Monedas de la partida en sí (0 si abandono o partida inválida). */
export function matchCoins(s: Pick<MatchSummary, 'winner' | 'ranked' | 'diff' | 'time' | 'abandoned'>): number {
  if (s.abandoned || s.time < ECON.match.minSeconds) return 0;
  const M = ECON.match;
  const base = s.winner === 0 ? (s.ranked ? M.rankedWin : M.win) : s.winner === 1 ? (s.ranked ? M.rankedLoss : M.loss) : M.draw;
  return Math.round(base * (M.diff[s.diff] ?? 1));
}

/** Líneas de recompensa de una partida ya registrada por `applyMatch`. */
export function planMatchRewards(s: MatchSummary, r: Report, g: Progress): RewardLine[] {
  if (r.duplicate) return [];
  const out: RewardLine[] = [];
  const mc = matchCoins(s);
  if (mc > 0) out.push({ id: `match:${s.id}`, reason: 'match', coins: mc, gems: 0 });
  if (s.abandoned) return out;
  for (const lv of r.xp.levels) out.push({ id: `level:${lv}`, reason: 'level', coins: ECON.levelUp, gems: lv % ECON.gems.levelEvery === 0 ? ECON.gems.levelGems : 0, ref: String(lv) });
  if (r.outcome.promoted) {
    const idx = r.outcome.rankAfter.index; const id = RANKS[idx]?.id ?? '';
    out.push({ id: `rank:${idx}`, reason: 'rank', coins: ECON.rankUp.coins, gems: ECON.gems.rankPromotion[id] ?? 0, ref: id });
  }
  for (const a of r.achievements) out.push({ id: `ach:${a}`, reason: 'ach', coins: achievementCoins(ACH_BY_ID[a]?.xp ?? 50), gems: achievementGems(a), ref: a });
  const dk = g.daily.key, wk = g.weekly.key;
  for (const c of r.challenges) out.push({ id: `chal:${c.scope}:${c.scope === 'daily' ? dk : wk}:${c.id}${c.cls ? '.' + c.cls : ''}`, reason: 'challenge', coins: challengeCoins(c.scope, c.xp), gems: 0, ref: c.id });
  for (let n = r.mastery.before.level + 1; n <= r.mastery.after.level; n++) out.push({ id: `mastery:${r.mastery.cls}:${n}`, reason: 'mastery', coins: ECON.mastery.coins, gems: ECON.gems.masteryMilestone[n] ?? 0, ref: `${r.mastery.cls}:${n}` });
  return out;
}

/** Entrega las líneas al estado (idempotente). Devuelve las que se entregaron ahora y los totales. */
export function applyLines(s: ShopState, lines: RewardLine[], now = Date.now()): { lines: RewardLine[]; coins: number; gems: number } {
  const done: RewardLine[] = []; let coins = 0, gems = 0;
  for (const l of lines) if (grant(s, l.id, l.coins, l.gems, l.reason, now)) { done.push(l); coins += l.coins; gems += l.gems; }
  return { lines: done, coins, gems };
}

/**
 * Entrega con efecto retroactivo (migración desde v0.6 y cada arranque): el regalo inicial, y lo que el jugador ya había ganado
 * (niveles, logros, hitos de maestría y rangos) como si lo hubiera cobrado en su momento. Es de una sola vez por id.
 */
export function retroactive(s: ShopState, p: Profile, g: Progress, now = Date.now()): number {
  const before = s.coins + s.gems; grantStarter(s, now);
  if (s.claimed.includes('retro:v07')) return s.coins + s.gems - before;
  const lv = levelInfo(g.xp).level;
  for (let n = 2; n <= lv; n++) grant(s, `level:${n}`, ECON.levelUp, n % ECON.gems.levelEvery === 0 ? ECON.gems.levelGems : 0, 'level', now);
  for (const [id] of Object.entries(g.ach)) { const a = ACH_BY_ID[id]; if (a) grant(s, `ach:${id}`, achievementCoins(a.xp), achievementGems(id), 'ach', now); }
  for (const c of FIGHTER_IDS) for (let n = 2; n <= masteryInfo(g.mastery[c].xp).level; n++) grant(s, `mastery:${c}:${n}`, ECON.mastery.coins, ECON.gems.masteryMilestone[n] ?? 0, 'mastery', now);
  for (let i = 1; i < RANKS.length; i++) if (p.bestPoints >= RANKS[i].min) grant(s, `rank:${i}`, ECON.rankUp.coins, ECON.gems.rankPromotion[RANKS[i].id] ?? 0, 'rank', now);
  grant(s, 'retro:v07', 0, 0, 'retro', now);
  return s.coins + s.gems - before;
}

/** Objetos de recompensa cuya condición ya se cumple (el conjunto sólo crece: no se pierden al bajar de rango). */
export function syncRewardItems(s: ShopState, p: Profile, g: Progress, catalog: readonly Item[], now = Date.now()): string[] {
  const out: string[] = [];
  for (const it of catalog) if (it.acquire.how === 'reward' && it.available && !s.owned.includes(it.id) && unlockMet(it.acquire.unlock, p, g)) if (awardItem(s, it, now)) out.push(it.id);
  return out;
}
