import type { Difficulty } from '../sim/config';
import type { Result } from './ranks';

/**
 * Experiencia y niveles (v0.6). Independiente del rango: sólo mide cuánto jugaste. No da ventajas en combate.
 * Toda la curva está en `XP_CFG`.
 */
export const XP_CFG = {
  maxLevel: 100,
  /** Coste de pasar del nivel L al L+1: base + lineal·(L−1) + cuadrático·(L−1)². Crece despacio: los primeros niveles vuelan. */
  base: 70, linear: 8, quad: 0.06,
  /** XP por partida. */
  match: { played: 30, win: 40, draw: 15, ranked: 20, hardWin: 15, normalWin: 6, newClassDay: 25, perMinute: 2, maxMinutes: 5 },
  /** Máximo de XP por partida sin retos ni logros (evita abusar de partidas larguísimas). */
  cap: 160,
  /** Maestría de clase. */
  mastery: { played: 15, win: 25, ranked: 10, max: 20, base: 40, step: 20 },
};
export const xpToNext = (level: number): number => Math.round(XP_CFG.base + XP_CFG.linear * (level - 1) + XP_CFG.quad * (level - 1) ** 2);
/** XP acumulado necesario para ALCANZAR un nivel (nivel 1 = 0). */
const CUM: number[] = [0, 0];
for (let l = 1; l < XP_CFG.maxLevel; l++) CUM[l + 1] = CUM[l] + xpToNext(l);
export const xpForLevel = (level: number): number => CUM[Math.min(XP_CFG.maxLevel, Math.max(1, level))];

export interface LevelInfo { level: number; into: number; need: number; frac: number; total: number; maxed: boolean }
export function levelInfo(xp: number): LevelInfo {
  const total = Math.max(0, Math.floor(xp));
  let level = 1;
  while (level < XP_CFG.maxLevel && total >= CUM[level + 1]) level++;
  if (level >= XP_CFG.maxLevel) return { level, into: 0, need: 0, frac: 1, total, maxed: true };
  const into = total - CUM[level], need = xpToNext(level);
  return { level, into, need, frac: into / need, total, maxed: false };
}

export interface MatchXpInput { result: Result; ranked: boolean; diff: Difficulty; time: number; abandoned: boolean; firstOfClassToday: boolean }
export interface XpPart { key: string; xp: number }
/** XP de una partida terminada, desglosado (el abandono no da XP). */
export function matchXp(m: MatchXpInput): { total: number; parts: XpPart[] } {
  const c = XP_CFG.match, parts: XpPart[] = [];
  if (m.abandoned) return { total: 0, parts };
  parts.push({ key: 'played', xp: c.played });
  if (m.result === 'W') parts.push({ key: 'win', xp: c.win }); else if (m.result === 'D') parts.push({ key: 'draw', xp: c.draw });
  if (m.result === 'W' && m.diff === 'hard') parts.push({ key: 'hardWin', xp: c.hardWin });
  else if (m.result === 'W' && m.diff === 'normal') parts.push({ key: 'normalWin', xp: c.normalWin });
  if (m.ranked) parts.push({ key: 'ranked', xp: c.ranked });
  const minutes = Math.min(c.maxMinutes, Math.floor(m.time / 60));
  if (minutes > 0) parts.push({ key: 'time', xp: minutes * c.perMinute });
  if (m.firstOfClassToday) parts.push({ key: 'newClass', xp: c.newClassDay });
  const sum = parts.reduce((a, p) => a + p.xp, 0);
  const total = Math.min(XP_CFG.cap, sum);
  if (total < sum) parts.push({ key: 'cap', xp: total - sum });
  return { total, parts };
}

// ------------------------------------------------------------------ maestría de clase
export const masteryToNext = (level: number): number => XP_CFG.mastery.base + XP_CFG.mastery.step * (level - 1);
export interface MasteryInfo { level: number; into: number; need: number; frac: number; maxed: boolean }
export function masteryInfo(xp: number): MasteryInfo {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (level < XP_CFG.mastery.max && left >= masteryToNext(level)) { left -= masteryToNext(level); level++; }
  if (level >= XP_CFG.mastery.max) return { level, into: 0, need: 0, frac: 1, maxed: true };
  return { level, into: left, need: masteryToNext(level), frac: left / masteryToNext(level), maxed: false };
}
export function matchMasteryXp(result: Result, ranked: boolean, abandoned: boolean): number {
  if (abandoned) return 0;
  const m = XP_CFG.mastery;
  return m.played + (result === 'W' ? m.win : 0) + (ranked ? m.ranked : 0);
}
