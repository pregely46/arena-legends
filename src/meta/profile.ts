import { ARENA_IDS, ArenaId, Difficulty, FIGHTER_IDS } from '../sim/config';
import { POINTS_MAX, RankInfo, Result, migrateRating, pointsDelta, rankInfo } from './ranks';

export { RANKS, nextRank, previewDelta, rankIndex, rankInfo, rankOf, recommendedDiff } from './ranks';
export type { RankDef, RankInfo, Result } from './ranks';

/** Los seis luchadores jugables. */
export type ClassId = (typeof FIGHTER_IDS)[number];

/**
 * Perfil local v3: puntos clasificatorios contra IA + estadísticas. Todo es local y se valida al cargar.
 * Sin lógica de Phaser ni del navegador: se prueba en Node. No da ninguna ventaja en el juego.
 * (La experiencia, maestría, logros, retos y cosméticos están en `progress.ts`.)
 */
export const HISTORY_MAX = 100;
const RECENT_MAX = 80;

export interface HistoryEntry {
  id: string; t: number; ranked: boolean; player: ClassId; rival: ClassId; diff: Difficulty; result: Result;
  dealt: number; taken: number; time: number; before: number; after: number;
  /** v0.6: arena y XP ganada (los registros viejos no los tienen). */
  arena?: ArenaId; xp?: number;
  /** La partida se abandonó (o se cerró la página) y se contó como derrota. */
  abandoned?: boolean;
}
export interface ClassRec { played: number; wins: number; losses: number; draws: number; damage: number }
export interface Profile {
  v: 3;
  /** Puntos clasificatorios (0 = Bronce III) y los más altos alcanzados. */
  points: number; bestPoints: number;
  played: number; wins: number; losses: number; draws: number;
  rankedPlayed: number; rankedWins: number; rankedLosses: number; rankedDraws: number;
  streak: number; bestStreak: number;
  damageDealt: number; damageTaken: number; totalTime: number; fastestWin: number;
  interrupts: number; dodges: number; projFired: number; projHit: number; meleeThrown: number; meleeHit: number;
  byClass: Record<ClassId, ClassRec>;
  byDifficulty: Record<Difficulty, { played: number; wins: number }>;
  byArena: Record<ArenaId, { played: number; wins: number }>;
  /** Marcas de tiempo (ms) de la primera y la última partida. */
  firstPlayed: number; lastPlayed: number;
  history: HistoryEntry[];
  recent: string[];
}

const emptyClass = (): ClassRec => ({ played: 0, wins: 0, losses: 0, draws: 0, damage: 0 });
export const newProfile = (): Profile => ({
  v: 3, points: 0, bestPoints: 0, played: 0, wins: 0, losses: 0, draws: 0,
  rankedPlayed: 0, rankedWins: 0, rankedLosses: 0, rankedDraws: 0, streak: 0, bestStreak: 0,
  damageDealt: 0, damageTaken: 0, totalTime: 0, fastestWin: 0, interrupts: 0, dodges: 0, projFired: 0, projHit: 0, meleeThrown: 0, meleeHit: 0,
  byClass: Object.fromEntries(FIGHTER_IDS.map(c => [c, emptyClass()])) as Record<ClassId, ClassRec>,
  byDifficulty: { easy: { played: 0, wins: 0 }, normal: { played: 0, wins: 0 }, hard: { played: 0, wins: 0 } },
  byArena: Object.fromEntries(ARENA_IDS.map(a => [a, { played: 0, wins: 0 }])) as Record<ArenaId, { played: number; wins: number }>,
  firstPlayed: 0, lastPlayed: 0,
  history: [], recent: [],
});

export interface MatchInput {
  id: string; ranked: boolean; player: ClassId; rival: ClassId; diff: Difficulty; winner: number; time: number; arena?: ArenaId;
  dealt: number; taken: number; interrupts: number; dodges?: number; projFired: number; projHit: number; meleeThrown: number; meleeHit: number; t?: number;
  /** Abandono voluntario (o partida interrumpida): siempre cuenta como derrota. */
  abandoned?: boolean;
}
export interface Outcome {
  duplicate: boolean; ranked: boolean; result: Result; before: number; after: number; delta: number;
  rankBefore: RankInfo; rankAfter: RankInfo; promoted: boolean; demoted: boolean;
  /** Cambio de división dentro del mismo rango (sólo cuando no hay cambio de rango). */
  divisionUp: boolean; divisionDown: boolean;
}

export const outcomeOf = (m: { abandoned?: boolean; winner: number }): Result => (m.abandoned ? 'L' : m.winner === 0 ? 'W' : m.winner === 1 ? 'L' : 'D');
const divKey = (i: RankInfo): number => i.index * 10 + (4 - i.division);

/** Aplica el resultado de una partida. Un mismo `id` nunca se registra dos veces. */
export function applyResult(p: Profile, m: MatchInput): Outcome {
  const result: Result = outcomeOf(m);
  const before = p.points;
  if (p.recent.includes(m.id)) {
    const h = p.history.find(x => x.id === m.id);
    const b = h ? h.before : before, a = h ? h.after : before;
    return { duplicate: true, ranked: m.ranked, result, before: b, after: a, delta: a - b, rankBefore: rankInfo(b), rankAfter: rankInfo(a), promoted: false, demoted: false, divisionUp: false, divisionDown: false };
  }
  p.recent.push(m.id); if (p.recent.length > RECENT_MAX) p.recent.splice(0, p.recent.length - RECENT_MAX);
  const now = m.t ?? Date.now();
  if (!p.firstPlayed) p.firstPlayed = now;
  p.lastPlayed = now;
  p.played++;
  if (result === 'W') p.wins++; else if (result === 'L') p.losses++; else p.draws++;
  p.damageDealt += m.dealt; p.damageTaken += m.taken; p.totalTime += m.time;
  p.interrupts += m.interrupts; p.dodges += m.dodges ?? 0; p.projFired += m.projFired; p.projHit += m.projHit; p.meleeThrown += m.meleeThrown; p.meleeHit += m.meleeHit;
  if (result === 'W' && (p.fastestWin === 0 || m.time < p.fastestWin)) p.fastestWin = m.time;
  const c = p.byClass[m.player];
  c.played++; c.damage += m.dealt; if (result === 'W') c.wins++; else if (result === 'L') c.losses++; else c.draws++;
  const d = p.byDifficulty[m.diff]; d.played++; if (result === 'W') d.wins++;
  if (m.arena) { const ar = p.byArena[m.arena]; ar.played++; if (result === 'W') ar.wins++; }
  if (result === 'W') { p.streak = p.streak > 0 ? p.streak + 1 : 1; p.bestStreak = Math.max(p.bestStreak, p.streak); } else if (result === 'L') p.streak = p.streak < 0 ? p.streak - 1 : -1; else p.streak = 0;
  if (m.ranked) {
    p.points = Math.min(POINTS_MAX, Math.max(0, p.points + pointsDelta(p.points, m.diff, result)));
    p.bestPoints = Math.max(p.bestPoints, p.points);
    p.rankedPlayed++; if (result === 'W') p.rankedWins++; else if (result === 'L') p.rankedLosses++; else p.rankedDraws++;
  }
  p.history.unshift({ id: m.id, t: now, ranked: m.ranked, player: m.player, rival: m.rival, diff: m.diff, result, dealt: Math.round(m.dealt), taken: Math.round(m.taken), time: Math.round(m.time * 10) / 10, before, after: p.points, ...(m.arena ? { arena: m.arena } : {}), ...(m.abandoned ? { abandoned: true } : {}) });
  if (p.history.length > HISTORY_MAX) p.history.length = HISTORY_MAX;
  const rb = rankInfo(before), ra = rankInfo(p.points);
  return {
    duplicate: false, ranked: m.ranked, result, before, after: p.points, delta: p.points - before, rankBefore: rb, rankAfter: ra,
    promoted: ra.index > rb.index, demoted: ra.index < rb.index,
    divisionUp: ra.index === rb.index && divKey(ra) > divKey(rb), divisionDown: ra.index === rb.index && divKey(ra) < divKey(rb),
  };
}

// ------------------------------------------------------------------ validación y almacenamiento
const num = (v: unknown, def: number, lo = 0, hi = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
const int = (v: unknown, def: number, lo = 0, hi = 1e9): number => Math.round(num(v, def, lo, hi));
const isClass = (v: unknown): v is ClassId => (FIGHTER_IDS as readonly unknown[]).includes(v);
const isDiff = (v: unknown): v is Difficulty => v === 'easy' || v === 'normal' || v === 'hard';
const isArena = (v: unknown): v is ArenaId => (ARENA_IDS as readonly unknown[]).includes(v);

/**
 * Devuelve un perfil v3 válido a partir de cualquier cosa leída del almacenamiento (datos dañados → valores por defecto).
 * Acepta también el formato v2 (v0.5): la valoración vieja se convierte con `migrateRating` y todo lo demás se conserva.
 */
export function sanitizeProfile(raw: unknown): Profile {
  const p = newProfile();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return p;
  const r = raw as Record<string, unknown>;
  const v2 = r.v === 2;
  if (r.v !== 3 && !v2) return p;
  if (v2) {
    p.points = migrateRating(int(r.rating, 1000, 0, 5000), int(r.rankedPlayed, 0));
    p.bestPoints = Math.max(p.points, migrateRating(int(r.bestRating, 1000, 0, 5000), int(r.rankedPlayed, 0)));
  } else {
    p.points = int(r.points, 0, 0, POINTS_MAX); p.bestPoints = Math.max(p.points, int(r.bestPoints, p.points, 0, POINTS_MAX));
  }
  for (const k of ['played', 'wins', 'losses', 'draws', 'rankedPlayed', 'rankedWins', 'rankedLosses', 'rankedDraws', 'bestStreak', 'interrupts', 'dodges', 'projFired', 'projHit', 'meleeThrown', 'meleeHit'] as const) p[k] = int(r[k], 0);
  p.streak = int(r.streak, 0, -100000, 100000);
  for (const k of ['damageDealt', 'damageTaken', 'totalTime', 'fastestWin'] as const) p[k] = num(r[k], 0);
  p.firstPlayed = num(r.firstPlayed, 0, 0, 4e12); p.lastPlayed = num(r.lastPlayed, 0, 0, 4e12);
  const bc = (r.byClass ?? {}) as Record<string, Record<string, unknown>>;
  for (const c of FIGHTER_IDS as readonly ClassId[]) { const x = bc[c] ?? {}; p.byClass[c] = { played: int(x.played, 0), wins: int(x.wins, 0), losses: int(x.losses, 0), draws: int(x.draws, 0), damage: num(x.damage, 0) }; }
  const bd = (r.byDifficulty ?? {}) as Record<string, Record<string, unknown>>;
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) { const x = bd[d] ?? {}; p.byDifficulty[d] = { played: int(x.played, 0), wins: int(x.wins, 0) }; }
  const ba = (r.byArena ?? {}) as Record<string, Record<string, unknown>>;
  for (const a of ARENA_IDS as readonly ArenaId[]) { const x = ba[a] ?? {}; p.byArena[a] = { played: int(x.played, 0), wins: int(x.wins, 0) }; }
  if (Array.isArray(r.history)) {
    for (const h of r.history.slice(0, HISTORY_MAX)) {
      if (!h || typeof h !== 'object') continue;
      const x = h as Record<string, unknown>;
      if (typeof x.id !== 'string' || !isClass(x.player) || !isClass(x.rival) || !isDiff(x.diff) || (x.result !== 'W' && x.result !== 'L' && x.result !== 'D')) continue;
      const mv = (n: unknown): number => (v2 ? migrateRating(int(n, 1000, 0, 5000), x.ranked === true ? 1 : 0) : int(n, p.points, 0, POINTS_MAX));
      const e: HistoryEntry = { id: x.id.slice(0, 40), t: num(x.t, 0, 0, 4e12), ranked: x.ranked === true, player: x.player, rival: x.rival, diff: x.diff, result: x.result, dealt: int(x.dealt, 0), taken: int(x.taken, 0), time: num(x.time, 0, 0, 1e5), before: mv(x.before), after: mv(x.after) };
      if (isArena(x.arena)) e.arena = x.arena;
      if (typeof x.xp === 'number') e.xp = int(x.xp, 0, 0, 100000);
      if (x.abandoned === true) e.abandoned = true;
      if (v2 && e.ranked) { e.before = 0; e.after = 0; } // los puntos viejos de cada partida no se pueden trasladar con exactitud
      p.history.push(e);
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
export const PROFILE_KEY = 'arenaLegends.profile.v3';
export const PROFILE_V2_KEY = 'arenaLegends.profile.v2';
const V1_KEY = 'arenaLegends.stats.v1';

/** Lee JSON de la clave; si está dañado lo aparta en `<clave>.corrupt` (para no perderlo del todo) y devuelve undefined. */
export function readJson(store: KV, key: string): unknown {
  let raw: string | null = null;
  try { raw = store.getItem(key); } catch { return undefined; }
  if (!raw) return undefined;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' ? v : undefined; } catch { try { store.setItem(key + '.corrupt', raw.slice(0, 200000)); } catch { /* sin espacio */ } return undefined; }
}
/** Guarda JSON conservando la versión anterior en `<clave>.bak` (la usa la recuperación si el principal se daña). */
export function writeJson(store: KV | null, key: string, v: unknown): boolean {
  if (!store) return false;
  try {
    const prev = store.getItem(key);
    if (prev) store.setItem(key + '.bak', prev);
    store.setItem(key, JSON.stringify(v));
    return true;
  } catch { return false; }
}

/** Carga el perfil: v3 → copia de seguridad → v2 (v0.5, se migra sin borrarlo) → v1 → perfil nuevo. */
export function loadProfile(store: KV | null): Profile {
  if (!store) return newProfile();
  const fresh = newProfile();
  for (const key of [PROFILE_KEY, PROFILE_KEY + '.bak']) {
    const raw = readJson(store, key);
    if (raw !== undefined && (raw as { v?: unknown }).v === 3) return sanitizeProfile(raw);
  }
  const v2 = readJson(store, PROFILE_V2_KEY);
  if (v2 !== undefined) { const p = sanitizeProfile(v2); if (p.v === 3 && (p.played > 0 || p.points > 0)) return p; }
  const old = readJson(store, V1_KEY);
  if (old !== undefined) return migrateV1(old);
  return fresh;
}
export function saveProfile(store: KV | null, p: Profile): boolean { return writeJson(store, PROFILE_KEY, p); }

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
export const abandonCost = (points: number, diff: Difficulty): number => pointsDelta(points, diff, 'L');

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
