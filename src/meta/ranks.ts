import type { Difficulty } from '../sim/config';

/**
 * Rangos y puntos competitivos (v0.6). Todo es local y contra la IA: no hay servidor ni jugadores reales.
 * Sin dependencias de Phaser ni del navegador (se prueba en Node). Los nombres se traducen con `t('rank.<id>')`.
 */
export interface RankDef {
  id: string; min: number; color: number; css: string;
  /** Los cinco primeros rangos se dividen en III · II · I (la I es la más alta). */
  divisions: boolean;
}
export const RANKS: readonly RankDef[] = [
  { id: 'bronze', min: 0, color: 0xb87333, css: '#d98a4a', divisions: true },
  { id: 'silver', min: 500, color: 0xc4ccd6, css: '#d6dde6', divisions: true },
  { id: 'gold', min: 1000, color: 0xf2c24a, css: '#ffd25a', divisions: true },
  { id: 'platinum', min: 1500, color: 0x6fe0d0, css: '#7ff0e0', divisions: true },
  { id: 'diamond', min: 2000, color: 0x74b8ff, css: '#8ec8ff', divisions: true },
  { id: 'master', min: 2500, color: 0xc07aff, css: '#d09aff', divisions: false },
  { id: 'legend', min: 3000, color: 0xff5a3a, css: '#ff8a5a', divisions: false },
];
export const RANK_IDS = RANKS.map(r => r.id);
export const LEGEND_MIN = 3000;
/** Los puntos nunca bajan de 0 ni suben de este tope técnico. */
export const POINTS_MAX = 9999;

export interface RankInfo {
  index: number; rank: RankDef;
  /** 3, 2 o 1 en los rangos con divisiones; 0 si el rango no tiene. */
  division: number;
  /** Puntos donde empieza este nivel (rango o división) y donde empieza el siguiente (null si es el último). */
  floor: number; ceil: number | null;
  /** Avance 0..1 hasta el siguiente nivel (1 en el máximo). */
  frac: number;
  /** Siguiente nivel (división o rango), o null en el máximo. */
  next: { index: number; division: number; min: number } | null;
  /** Clave de etiqueta corta, p. ej. «gold-2». */
  tag: string;
}
const DIV_WIDTH = (i: number): number => ((RANKS[i + 1]?.min ?? 0) - RANKS[i].min) / 3;

/** Información completa de rango/división para una cantidad de puntos. */
export function rankInfo(points: number): RankInfo {
  const pts = Math.max(0, Math.floor(points));
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (pts >= RANKS[i].min) index = i;
  const rank = RANKS[index];
  if (!rank.divisions) {
    const nx = RANKS[index + 1];
    return { index, rank, division: 0, floor: rank.min, ceil: nx ? nx.min : null, frac: nx ? (pts - rank.min) / (nx.min - rank.min) : 1, next: nx ? { index: index + 1, division: nx.divisions ? 3 : 0, min: nx.min } : null, tag: rank.id };
  }
  const w = DIV_WIDTH(index);
  const cut = (k: number): number => (k >= 3 ? RANKS[index + 1].min : Math.round(rank.min + k * w));
  const step = pts >= cut(2) ? 2 : pts >= cut(1) ? 1 : 0; // 0 → III, 1 → II, 2 → I
  const division = 3 - step;
  const floor = cut(step), ceil = cut(step + 1);
  const next = step === 2 ? { index: index + 1, division: RANKS[index + 1].divisions ? 3 : 0, min: ceil } : { index, division: division - 1, min: ceil };
  return { index, rank, division, floor, ceil, frac: (pts - floor) / (ceil - floor), next, tag: `${rank.id}-${division}` };
}
export const rankOf = (points: number): RankDef => rankInfo(points).rank;
export const rankIndex = (points: number): number => rankInfo(points).index;
export const nextRank = (points: number): RankDef | null => RANKS[rankIndex(points) + 1] ?? null;
export const ROMAN = ['', 'I', 'II', 'III'] as const;

// ------------------------------------------------------------------ puntos por partida
export type Result = 'W' | 'L' | 'D';
/** Dificultad de la IA que corresponde a cada rango (la clasificatoria la elige sola): Bronce y Plata fácil, Oro y Platino normal, el resto difícil. */
export const RECOMMENDED_DIFF: readonly Difficulty[] = ['easy', 'easy', 'normal', 'normal', 'hard', 'hard', 'hard'];
export const recommendedDiff = (points: number): Difficulty => RECOMMENDED_DIFF[rankIndex(points)];
const DIFF_ORDER: Record<Difficulty, number> = { easy: 0, normal: 1, hard: 2 };
/** Contra una IA débil no se sube más allá de estos puntos: no se llega a lo alto farmeando la IA fácil. */
export const DIFF_CAP: Record<Difficulty, number> = { easy: 1000, normal: 2000, hard: Infinity };
export const WIN_POINTS = 25;
/** Derrota por rango (Bronce a Platino −15; más arriba cuesta más: subir de Maestro a Leyenda es un reto serio). */
export const LOSS_POINTS: readonly number[] = [15, 15, 15, 15, 18, 20, 20];

/**
 * Puntos de una clasificatoria. Victoria +25, derrota −15 (más alto el rango, más cuesta); empate 0.
 * Contra una IA más débil que la del rango, ganar no da puntos una vez superado el tope de esa IA (fácil 1000, normal 2000); contra una más fuerte, +20 % (y −20 % al perder).
 * El abandono es una derrota. Nunca baja de 0.
 */
export function pointsDelta(points: number, diff: Difficulty, result: Result): number {
  const idx = rankIndex(points);
  const rel = DIFF_ORDER[diff] - DIFF_ORDER[RECOMMENDED_DIFF[idx]];
  if (result === 'D') return 0;
  if (result === 'W') {
    if (points >= DIFF_CAP[diff]) return 0;
    return Math.round(rel > 0 ? WIN_POINTS * 1.2 : WIN_POINTS);
  }
  const loss = LOSS_POINTS[idx] * (rel > 0 ? 0.8 : 1);
  return -Math.min(points, Math.round(loss)) || 0;
}
/** Vista previa para la pantalla de selección: [si gana, si pierde]. */
export const previewDelta = (points: number, diff: Difficulty): [number, number] => [pointsDelta(points, diff, 'W'), pointsDelta(points, diff, 'L')];

/** Partidas aproximadas hasta una meta con una proporción de victorias dada (sirve para documentar la dificultad de Leyenda). */
export function matchesToReach(from: number, to: number, winRate: number): number {
  let pts = from, n = 0;
  while (pts < to && n < 100000) {
    const diff = recommendedDiff(pts), ev = winRate * pointsDelta(pts, diff, 'W') + (1 - winRate) * pointsDelta(pts, diff, 'L');
    if (ev <= 0) return Infinity;
    pts += ev; n++;
  }
  return n;
}

/** Migración v0.5 → v0.6: la valoración antigua (umbrales 0/1000/1300/1600/1900/2200/2500) se reparte linealmente en los nuevos (0/500/…/3000). */
export const OLD_RANK_MINS = [0, 1000, 1300, 1600, 1900, 2200, 2500] as const;
export function migrateRating(old: number, rankedPlayed: number): number {
  if (!(rankedPlayed > 0)) return 0;
  const r = Math.max(0, old);
  let i = 0;
  for (let k = 0; k < OLD_RANK_MINS.length; k++) if (r >= OLD_RANK_MINS[k]) i = k;
  if (i >= OLD_RANK_MINS.length - 1) return Math.min(POINTS_MAX, RANKS[i].min + Math.round(Math.min(r - OLD_RANK_MINS[i], 500) * 0.5));
  const f = (r - OLD_RANK_MINS[i]) / (OLD_RANK_MINS[i + 1] - OLD_RANK_MINS[i]);
  return Math.round(RANKS[i].min + f * (RANKS[i + 1].min - RANKS[i].min));
}
