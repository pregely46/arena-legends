import { ARENA_IDS, FIGHTER_IDS } from '../sim/config';
import type { Profile } from './profile';
import type { Progress } from './progress';
import { masteryInfo, levelInfo } from './xp';
import { LEGEND_MIN, RANKS } from './ranks';

/**
 * Logros permanentes. Cada uno se evalúa sobre datos reales (perfil + contadores de eventos de combate) después de
 * cada partida; nunca se desbloquean por pulsar botones. Textos: `ach.<id>.n` y `ach.<id>.d` (con {n}).
 */
export interface AchCtx { profile: Profile; progress: Progress }
export interface AchDef { id: string; icon: string; target: number; xp: number; value: (c: AchCtx) => number; cls?: string }

const cnt = (k: string) => (c: AchCtx): number => c.progress.counters[k] ?? 0;
const classWins = (cls: (typeof FIGHTER_IDS)[number]) => (c: AchCtx): number => c.profile.byClass[cls].wins;
const best = (min: number) => (c: AchCtx): number => (c.profile.bestPoints >= min ? 1 : 0);
const classIcon: Record<string, string> = { warrior: 'sword', mage: 'staff', assassin: 'dagger', archer: 'bow', barbarian: 'axe', rogue: 'bolt' };

export const ACHIEVEMENTS: readonly AchDef[] = [
  { id: 'firstWin', icon: 'sword', target: 1, xp: 40, value: c => c.profile.wins },
  { id: 'firstRanked', icon: 'medal', target: 1, xp: 40, value: c => c.profile.rankedPlayed },
  { id: 'firstRankUp', icon: 'arrowUp', target: 1, xp: 60, value: cnt('promotions') },
  { id: 'play10', icon: 'fist', target: 10, xp: 40, value: c => c.profile.played },
  { id: 'play50', icon: 'fist', target: 50, xp: 80, value: c => c.profile.played },
  { id: 'wins10', icon: 'trophy', target: 10, xp: 50, value: c => c.profile.wins },
  { id: 'wins50', icon: 'trophy', target: 50, xp: 100, value: c => c.profile.wins },
  { id: 'wins100', icon: 'trophy', target: 100, xp: 200, value: c => c.profile.wins },
  { id: 'rankGold', icon: 'shield', target: 1, xp: 80, value: best(RANKS[2].min) },
  { id: 'rankDiamond', icon: 'gem', target: 1, xp: 150, value: best(RANKS[4].min) },
  { id: 'rankMaster', icon: 'crown', target: 1, xp: 200, value: best(RANKS[5].min) },
  { id: 'rankLegend', icon: 'flame', target: 1, xp: 400, value: best(LEGEND_MIN) },
  { id: 'lowHpWin', icon: 'heart', target: 1, xp: 60, value: cnt('lowHpWins') },
  { id: 'flawless', icon: 'shield', target: 1, xp: 80, value: cnt('flawlessWins') },
  { id: 'interruptUlt', icon: 'eye', target: 1, xp: 70, value: cnt('ultInterrupts') },
  { id: 'dodgeBig', icon: 'boot', target: 1, xp: 70, value: cnt('bigDodges') },
  { id: 'streak3', icon: 'flame', target: 3, xp: 50, value: c => c.profile.bestStreak },
  { id: 'streak10', icon: 'flame', target: 10, xp: 200, value: c => c.profile.bestStreak },
  ...FIGHTER_IDS.map((cls): AchDef => ({ id: `master_${cls}`, icon: classIcon[cls], target: 10, xp: 100, cls, value: classWins(cls) })),
  { id: 'rankedWins10', icon: 'medal', target: 10, xp: 100, value: c => c.profile.rankedWins },
  { id: 'hardWin', icon: 'skull', target: 1, xp: 70, value: c => c.profile.byDifficulty.hard.wins },
  { id: 'hardWins10', icon: 'skull', target: 10, xp: 150, value: c => c.profile.byDifficulty.hard.wins },
  { id: 'level10', icon: 'star', target: 10, xp: 60, value: c => levelInfo(c.progress.xp).level },
  { id: 'level25', icon: 'star', target: 25, xp: 120, value: c => levelInfo(c.progress.xp).level },
  { id: 'level50', icon: 'star', target: 50, xp: 250, value: c => levelInfo(c.progress.xp).level },
  { id: 'mastery10', icon: 'laurel', target: 10, xp: 150, value: c => Math.max(...FIGHTER_IDS.map(k => masteryInfo(c.progress.mastery[k].xp).level)) },
  { id: 'allArenas', icon: 'tower', target: ARENA_IDS.length, xp: 60, value: c => ARENA_IDS.filter(a => c.profile.byArena[a].played > 0).length },
  { id: 'allClasses', icon: 'masks', target: FIGHTER_IDS.length, xp: 80, value: c => FIGHTER_IDS.filter(k => c.profile.byClass[k].played > 0).length },
  { id: 'challenges5', icon: 'scroll', target: 5, xp: 60, value: cnt('challenges') },
  { id: 'challenges25', icon: 'scroll', target: 25, xp: 150, value: cnt('challenges') },
  { id: 'dodge100', icon: 'boot', target: 100, xp: 100, value: c => c.profile.dodges },
  { id: 'interrupt50', icon: 'eye', target: 50, xp: 100, value: c => c.profile.interrupts },
  { id: 'damage10k', icon: 'bolt', target: 10000, xp: 100, value: c => Math.floor(c.profile.damageDealt) },
];
export const ACH_BY_ID: Record<string, AchDef> = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));
