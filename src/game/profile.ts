import { Difficulty, FIGHTER_IDS } from '../sim/config';

/** Los seis luchadores jugables. */
export type ClassId = (typeof FIGHTER_IDS)[number];

/**
 * Perfil local: ranking clasificatorio contra IA + estadísticas. Todo es local y se valida al cargar.
 * Sin lógica de Phaser ni del navegador: se prueba en Node. No da ninguna ventaja en el juego.
 */

export interface RankDef { id: string; name: string; min: number; color: number; css: string }
export const RANKS: RankDef[] = [
  { id: 'bronze', name: 'Bronce', min: 0, color: 0xb87333, css: '#d98a4a' },
  { id: 'silver', name: 'Plata', min: 1000, color: 0xc4ccd6, css: '#d6dde6' },
  { id: 'gold', name: 'Oro', min: 1300, color: 0xf2c24a, css: '#ffd25a' },
  { id: 'platinum', name: 'Platino', min: 1600, color: 0x6fe0d0, css: '#7ff0e0' },
  { id: 'diamond', name: 'Diamante', min: 1900, color: 0x74b8ff, css: '#8ec8ff' },
  { id: 'master', name: 'Maestro', min: 2200, color: 0xc07aff, css: '#d09aff' },
  { id: 'gladiator', name: 'Gladiador', min: 2500, color: 0xff5a3a, css: '#ff7a5a' },
];
export const START_RATING = 1000;
export const K_FACTOR = 24;
/** Valoración (oculta) de cada IA: ganarle a la fácil nunca lleva a los rangos altos. */
export const OPPONENT_RATING: Record<Difficulty, number> = { easy: 900, normal: 1400, hard: 1900 };
export const HISTORY_MAX = 30;
const RECENT_MAX = 60;

export type Result = 'W' | 'L' | 'D';
export const rankOf = (rating: number): RankDef => { let r = RANKS[0]; for (const k of RANKS) if (rating >= k.min) r = k; return r; };
export const rankIndex = (rating: number): number => RANKS.indexOf(rankOf(rating));
export const nextRank = (rating: number): RankDef | null => RANKS[rankIndex(rating) + 1] ?? null;
export const expectedScore = (rating: number, opp: number): number => 1 / (1 + Math.pow(10, (opp - rating) / 400));
export const SCORE: Record<Result, number> = { W: 1, D: 0.5, L: 0 };

/** Puntos que se ganan o pierden (entero). */
export function ratingDelta(rating: number, diff: Difficulty, result: Result): number {
  const d = Math.round(K_FACTOR * (SCORE[result] - expectedScore(rating, OPPONENT_RATING[diff])));
  return Math.max(-rating, d) || 0;
}
/** Vista previa para la pantalla de selección: [si gana, si pierde]. */
export const previewDelta = (rating: number, diff: Difficulty): [number, number] => [ratingDelta(rating, diff, 'W'), ratingDelta(rating, diff, 'L')];

export interface HistoryEntry {
  id: string; t: number; ranked: boolean; player: ClassId; rival: ClassId; diff: Difficulty; result: Result;
  dealt: number; taken: number; time: number; before: number; after: number;
  /** La partida se abandonó (o se cerró la página) y se contó como derrota. */
  abandoned?: boolean;
}
export interface ClassRec { played: number; wins: number; losses: number; draws: number; damage: number }
export interface Profile {
  v: 2;
  rating: number; bestRating: number;
  played: number; wins: number; losses: number; draws: number;
  rankedPlayed: number; rankedWins: number; rankedLosses: number; rankedDraws: number;
  streak: number; bestStreak: number;
  damageDealt: number; damageTaken: number; totalTime: number; fastestWin: number;
  interrupts: number; projFired: number; projHit: number; meleeThrown: number; meleeHit: number;
  byClass: Record<ClassId, ClassRec>;
  byDifficulty: Record<Difficulty, { played: number; wins: number }>;
  history: HistoryEntry[];
  recent: string[];
}

const emptyClass = (): ClassRec => ({ played: 0, wins: 0, losses: 0, draws: 0, damage: 0 });
export const newProfile = (): Profile => ({
  v: 2, rating: START_RATING, bestRating: START_RATING, played: 0, wins: 0, losses: 0, draws: 0,
  rankedPlayed: 0, rankedWins: 0, rankedLosses: 0, rankedDraws: 0, streak: 0, bestStreak: 0,
  damageDealt: 0, damageTaken: 0, totalTime: 0, fastestWin: 0, interrupts: 0, projFired: 0, projHit: 0, meleeThrown: 0, meleeHit: 0,
  byClass: Object.fromEntries(FIGHTER_IDS.map(c => [c, emptyClass()])) as Record<ClassId, ClassRec>,
  byDifficulty: { easy: { played: 0, wins: 0 }, normal: { played: 0, wins: 0 }, hard: { played: 0, wins: 0 } },
  history: [], recent: [],
});

export interface MatchInput {
  id: string; ranked: boolean; player: ClassId; rival: ClassId; diff: Difficulty; winner: number; time: number;
  dealt: number; taken: number; interrupts: number; projFired: number; projHit: number; meleeThrown: number; meleeHit: number; t?: number;
  /** Abandono voluntario (o partida interrumpida): siempre cuenta como derrota. */
  abandoned?: boolean;
}
export interface Outcome {
  duplicate: boolean; ranked: boolean; result: Result; before: number; after: number; delta: number;
  rankBefore: RankDef; rankAfter: RankDef; promoted: boolean; demoted: boolean;
}

/** Aplica el resultado de una partida. Un mismo `id` nunca se registra dos veces. */
export function applyResult(p: Profile, m: MatchInput): Outcome {
  const result: Result = m.abandoned ? 'L' : m.winner === 0 ? 'W' : m.winner === 1 ? 'L' : 'D';
  const before = p.rating;
  if (p.recent.includes(m.id)) {
    const h = p.history.find(x => x.id === m.id);
    const b = h ? h.before : before, a = h ? h.after : before;
    return { duplicate: true, ranked: m.ranked, result, before: b, after: a, delta: a - b, rankBefore: rankOf(b), rankAfter: rankOf(a), promoted: false, demoted: false };
  }
  p.recent.push(m.id); if (p.recent.length > RECENT_MAX) p.recent.splice(0, p.recent.length - RECENT_MAX);
  p.played++;
  if (result === 'W') p.wins++; else if (result === 'L') p.losses++; else p.draws++;
  p.damageDealt += m.dealt; p.damageTaken += m.taken; p.totalTime += m.time;
  p.interrupts += m.interrupts; p.projFired += m.projFired; p.projHit += m.projHit; p.meleeThrown += m.meleeThrown; p.meleeHit += m.meleeHit;
  if (result === 'W' && (p.fastestWin === 0 || m.time < p.fastestWin)) p.fastestWin = m.time;
  const c = p.byClass[m.player];
  c.played++; c.damage += m.dealt; if (result === 'W') c.wins++; else if (result === 'L') c.losses++; else c.draws++;
  const d = p.byDifficulty[m.diff]; d.played++; if (result === 'W') d.wins++;
  if (result === 'W') { p.streak = p.streak > 0 ? p.streak + 1 : 1; p.bestStreak = Math.max(p.bestStreak, p.streak); } else if (result === 'L') p.streak = p.streak < 0 ? p.streak - 1 : -1; else p.streak = 0;
  let delta = 0;
  if (m.ranked) {
    delta = ratingDelta(p.rating, m.diff, result);
    p.rating = Math.max(0, p.rating + delta); p.bestRating = Math.max(p.bestRating, p.rating);
    p.rankedPlayed++; if (result === 'W') p.rankedWins++; else if (result === 'L') p.rankedLosses++; else p.rankedDraws++;
  }
  p.history.unshift({ id: m.id, t: m.t ?? Date.now(), ranked: m.ranked, player: m.player, rival: m.rival, diff: m.diff, result, dealt: Math.round(m.dealt), taken: Math.round(m.taken), time: Math.round(m.time * 10) / 10, before, after: p.rating, ...(m.abandoned ? { abandoned: true } : {}) });
  if (p.history.length > HISTORY_MAX) p.history.length = HISTORY_MAX;
  const rb = rankOf(before), ra = rankOf(p.rating);
  return { duplicate: false, ranked: m.ranked, result, before, after: p.rating, delta: p.rating - before, rankBefore: rb, rankAfter: ra, promoted: RANKS.indexOf(ra) > RANKS.indexOf(rb), demoted: RANKS.indexOf(ra) < RANKS.indexOf(rb) };
}

// ------------------------------------------------------------------ validación y almacenamiento
const num = (v: unknown, def: number, lo = 0, hi = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
const int = (v: unknown, def: number, lo = 0, hi = 1e9): number => Math.round(num(v, def, lo, hi));
const isClass = (v: unknown): v is ClassId => (FIGHTER_IDS as readonly unknown[]).includes(v);
const isDiff = (v: unknown): v is Difficulty => v === 'easy' || v === 'normal' || v === 'hard';

/** Devuelve un perfil válido a partir de cualquier cosa leída del almacenamiento (datos dañados → valores por defecto). */
export function sanitizeProfile(raw: unknown): Profile {
  const p = newProfile();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return p;
  const r = raw as Record<string, unknown>;
  if (r.v !== 2) return p;
  p.rating = int(r.rating, START_RATING, 0, 5000); p.bestRating = Math.max(p.rating, int(r.bestRating, p.rating, 0, 5000));
  for (const k of ['played', 'wins', 'losses', 'draws', 'rankedPlayed', 'rankedWins', 'rankedLosses', 'rankedDraws', 'bestStreak', 'interrupts', 'projFired', 'projHit', 'meleeThrown', 'meleeHit'] as const) p[k] = int(r[k], 0);
  p.streak = int(r.streak, 0, -100000, 100000);
  for (const k of ['damageDealt', 'damageTaken', 'totalTime', 'fastestWin'] as const) p[k] = num(r[k], 0);
  const bc = (r.byClass ?? {}) as Record<string, Record<string, unknown>>;
  for (const c of FIGHTER_IDS as readonly ClassId[]) { const x = bc[c] ?? {}; p.byClass[c] = { played: int(x.played, 0), wins: int(x.wins, 0), losses: int(x.losses, 0), draws: int(x.draws, 0), damage: num(x.damage, 0) }; }
  const bd = (r.byDifficulty ?? {}) as Record<string, Record<string, unknown>>;
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) { const x = bd[d] ?? {}; p.byDifficulty[d] = { played: int(x.played, 0), wins: int(x.wins, 0) }; }
  if (Array.isArray(r.history)) {
    for (const h of r.history.slice(0, HISTORY_MAX)) {
      if (!h || typeof h !== 'object') continue;
      const x = h as Record<string, unknown>;
      if (typeof x.id !== 'string' || !isClass(x.player) || !isClass(x.rival) || !isDiff(x.diff) || (x.result !== 'W' && x.result !== 'L' && x.result !== 'D')) continue;
      p.history.push({ id: x.id.slice(0, 40), t: num(x.t, 0, 0, 4e12), ranked: x.ranked === true, player: x.player, rival: x.rival, diff: x.diff, result: x.result, dealt: int(x.dealt, 0), taken: int(x.taken, 0), time: num(x.time, 0, 0, 1e5), before: int(x.before, p.rating, 0, 5000), after: int(x.after, p.rating, 0, 5000), ...(x.abandoned === true ? { abandoned: true } : {}) });
    }
  }
  if (Array.isArray(r.recent)) p.recent = r.recent.filter((x): x is string => typeof x === 'string').slice(-RECENT_MAX).map(s => s.slice(0, 40));
  return p;
}

/** Migra las estadísticas de la v0.1 (sin ranking): se conservan los totales, el ranking empieza de cero. */
export function migrateV1(raw: unknown): Profile {
  const p = newProfile();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Record<string, unknown>;
  for (const k of ['played', 'wins', 'losses', 'draws'] as const) p[k] = int(r[k], 0);
  for (const k of ['damageDealt', 'damageTaken', 'totalTime', 'fastestWin'] as const) p[k] = num(r[k], 0);
  const bc = (r.byClass ?? {}) as Record<string, Record<string, unknown>>;
  for (const c of FIGHTER_IDS as readonly ClassId[]) { const x = bc[c] ?? {}; p.byClass[c] = { played: int(x.played, 0), wins: int(x.wins, 0), losses: int(x.losses, 0), draws: int(x.draws, 0), damage: num(x.damage, 0) }; }
  const bd = (r.byDifficulty ?? {}) as Record<string, Record<string, unknown>>;
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) { const x = bd[d] ?? {}; p.byDifficulty[d] = { played: int(x.played, 0), wins: int(x.wins, 0) }; }
  return p;
}

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const PROFILE_KEY = 'arenaLegends.profile.v2';
const V1_KEY = 'arenaLegends.stats.v1';

export function loadProfile(store: KV | null): Profile {
  if (!store) return newProfile();
  try {
    const raw = store.getItem(PROFILE_KEY);
    if (raw) return sanitizeProfile(JSON.parse(raw));
    const old = store.getItem(V1_KEY);
    if (old) return migrateV1(JSON.parse(old));
  } catch { /* datos dañados: perfil nuevo */ }
  return newProfile();
}
export function saveProfile(store: KV | null, p: Profile): boolean {
  try { store?.setItem(PROFILE_KEY, JSON.stringify(p)); return !!store; } catch { return false; }
}

// ------------------------------------------------------------------ derivados para mostrar
export const winPct = (p: Profile): number => (p.played > 0 ? Math.round((p.wins / p.played) * 100) : 0);
export function mostUsedClass(p: Profile): ClassId | null {
  let best: ClassId | null = null, n = 0;
  for (const c of FIGHTER_IDS) if (p.byClass[c].played > n) { n = p.byClass[c].played; best = c; }
  return best;
}
export const accuracy = (p: Profile): number | null => { const t = p.projFired + p.meleeThrown; return t > 0 ? Math.round(((p.projHit + p.meleeHit) / t) * 100) : null; };

// ------------------------------------------------------------------ partida clasificatoria en curso (anti-evasión de derrotas)
/**
 * Mientras una clasificatoria está en juego se guarda esto. Si la página se cierra o se recarga sin terminar la
 * partida, al volver a abrir el juego se cuenta como derrota. Al terminar (o al abandonar con confirmación) se borra.
 */
export interface PendingMatch { id: string; player: ClassId; rival: ClassId; diff: Difficulty; startedAt: number }
export const PENDING_KEY = 'arenaLegends.pending.v1';

export function sanitizePending(raw: unknown): PendingMatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || r.id.length === 0 || !isClass(r.player) || !isClass(r.rival) || !isDiff(r.diff)) return null;
  return { id: r.id.slice(0, 40), player: r.player, rival: r.rival, diff: r.diff, startedAt: num(r.startedAt, 0, 0, 4e12) };
}
export function savePending(store: KV | null, p: PendingMatch): void { try { store?.setItem(PENDING_KEY, JSON.stringify(p)); } catch { /* sin almacenamiento */ } }
export function loadPending(store: KV | null): PendingMatch | null {
  try { const raw = store?.getItem(PENDING_KEY); return raw ? sanitizePending(JSON.parse(raw)) : null; } catch { return null; }
}
export function clearPending(store: KV | null): void { try { store?.setItem(PENDING_KEY, ''); } catch { /* sin almacenamiento */ } }

/** Entrada de derrota por abandono para una partida clasificatoria (las estadísticas de daño las aporta quien llama). */
export function abandonInput(m: { id: string; player: ClassId; rival: ClassId; diff: Difficulty }, time: number, st?: Partial<MatchInput>): MatchInput {
  return { id: m.id, ranked: true, player: m.player, rival: m.rival, diff: m.diff, winner: 1, time, dealt: 0, taken: 0, interrupts: 0, projFired: 0, projHit: 0, meleeThrown: 0, meleeHit: 0, ...st, abandoned: true };
}
/** Puntos que costaría abandonar ahora. */
export const abandonCost = (rating: number, diff: Difficulty): number => ratingDelta(rating, diff, 'L');

/**
 * Al abrir el juego: si quedó una clasificatoria sin terminar, se registra como derrota por abandono y se borra el
 * pendiente. Devuelve el resultado para avisar al jugador (o null si no había nada).
 */
export function resolvePending(store: KV | null, p: Profile, now = Date.now()): Outcome | null {
  const pend = loadPending(store);
  if (!pend) return null;
  clearPending(store);
  const o = applyResult(p, abandonInput(pend, Math.max(0, (now - pend.startedAt) / 1000)));
  if (!o.duplicate) saveProfile(store, p);
  return o.duplicate ? null : o;
}
