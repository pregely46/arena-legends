import { FIGHTER_IDS } from '../sim/config';
import { ACHIEVEMENTS, ACH_BY_ID } from './achievements';
import { ChallengeDone, ChallengeEvent, Period, advancePeriod, dayKey, rollPeriod, sanitizePeriod } from './challenges';
import { COSMETICS, COS_BY_ID, DEFAULTS, CosKind, metUnlocks } from './cosmetics';
import { ClassId, KV, MatchInput, Outcome, Profile, applyResult, outcomeOf, readJson, writeJson } from './profile';
import type { MatchSummary } from './types';
import { LevelInfo, MasteryInfo, XpPart, levelInfo, masteryInfo, matchMasteryXp, matchXp } from './xp';

/**
 * Progresión del jugador (v0.6): identidad, XP, maestría de clase, logros, retos y cosméticos.
 * Es independiente del rango. Todo local; sin lógica de Phaser ni del navegador (se prueba en Node).
 */
export interface MasteryRec { xp: number; streak: number; bestStreak: number }
export interface Progress {
  v: 1;
  name: string;
  /** Cosmético equipado de cada tipo. */
  equipped: Record<CosKind, string>;
  xp: number;
  mastery: Record<ClassId, MasteryRec>;
  /** Contadores de eventos de combate para los logros (victorias perfectas, esquivas potentes…). */
  counters: Record<string, number>;
  /** Logros desbloqueados: id → fecha (ms). */
  ach: Record<string, number>;
  /** Cosméticos desbloqueados y cuáles ya se vieron (para el aviso «nuevo»). */
  owned: string[]; seen: string[];
  daily: Period; weekly: Period;
  /** Clases usadas hoy (para la bonificación de probar otra clase). */
  classDay: { day: string; classes: string[] };
  tutorialDone: boolean;
  created: number;
  /** Partidas ya recompensadas (evita cobrar dos veces ante recargas o errores de interfaz). */
  recent: string[];
}
const RECENT_MAX = 80;
export const NAME_MAX = 16;

export function newProgress(now = Date.now()): Progress {
  const g: Progress = {
    v: 1, name: '', equipped: { ...DEFAULTS }, xp: 0,
    mastery: Object.fromEntries(FIGHTER_IDS.map(c => [c, { xp: 0, streak: 0, bestStreak: 0 }])) as Record<ClassId, MasteryRec>,
    counters: {}, ach: {}, owned: [], seen: [],
    daily: rollPeriod(null, 'daily', now), weekly: rollPeriod(null, 'weekly', now),
    classDay: { day: dayKey(now), classes: [] }, tutorialDone: false, created: now, recent: [],
  };
  g.owned = COSMETICS.filter(c => c.unlock.t === 'default').map(c => c.id);
  g.seen = [...g.owned];
  return g;
}

/** Limpia el nombre: sin caracteres de control, sin espacios sobrantes, máximo 16 caracteres. */
export const cleanName = (s: unknown): string => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '');

// ------------------------------------------------------------------ validación
const num = (v: unknown, def = 0, lo = 0, hi = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
export function sanitizeProgress(raw: unknown, now = Date.now()): Progress {
  const g = newProgress(now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return g;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return g;
  g.name = cleanName(r.name);
  g.xp = Math.floor(num(r.xp, 0, 0, 1e8));
  g.tutorialDone = r.tutorialDone === true;
  g.created = num(r.created, now, 0, 4e12);
  const m = (r.mastery ?? {}) as Record<string, Record<string, unknown>>;
  for (const c of FIGHTER_IDS) { const x = m[c] ?? {}; g.mastery[c] = { xp: Math.floor(num(x.xp, 0, 0, 1e7)), streak: Math.floor(num(x.streak, 0, 0, 1e5)), bestStreak: Math.floor(num(x.bestStreak, 0, 0, 1e5)) }; }
  if (r.counters && typeof r.counters === 'object') for (const [k, v] of Object.entries(r.counters as Record<string, unknown>)) if (/^[a-zA-Z]{1,24}$/.test(k)) g.counters[k] = Math.floor(num(v, 0, 0, 1e8));
  if (r.ach && typeof r.ach === 'object') for (const [k, v] of Object.entries(r.ach as Record<string, unknown>)) if (ACH_BY_ID[k]) g.ach[k] = num(v, 1, 1, 4e12);
  const ids = (a: unknown): string[] => (Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && !!COS_BY_ID[x]) : []);
  g.owned = [...new Set([...g.owned, ...ids(r.owned)])];
  g.seen = [...new Set([...g.seen, ...ids(r.seen).filter(x => g.owned.includes(x))])];
  const eq = (r.equipped ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(DEFAULTS) as CosKind[]) { const id = eq[k]; if (typeof id === 'string' && COS_BY_ID[id]?.kind === k && g.owned.includes(id)) g.equipped[k] = id; }
  g.daily = sanitizePeriod(r.daily) ?? g.daily; g.weekly = sanitizePeriod(r.weekly) ?? g.weekly;
  const cd = (r.classDay ?? {}) as Record<string, unknown>;
  if (typeof cd.day === 'string' && Array.isArray(cd.classes)) g.classDay = { day: cd.day.slice(0, 12), classes: cd.classes.filter((x): x is string => typeof x === 'string').slice(0, 6) };
  if (Array.isArray(r.recent)) g.recent = r.recent.filter((x): x is string => typeof x === 'string').slice(-RECENT_MAX).map(s => s.slice(0, 40));
  return g;
}

/** Al abrir el juego: renueva los retos si cambió el día/semana y registra cosméticos ya ganados (p. ej. tras migrar). */
export function refreshProgress(g: Progress, p: Profile, now = Date.now()): void {
  g.daily = rollPeriod(g.daily, 'daily', now); g.weekly = rollPeriod(g.weekly, 'weekly', now);
  if (g.classDay.day !== dayKey(now)) g.classDay = { day: dayKey(now), classes: [] };
  for (const id of metUnlocks(p, g)) if (!g.owned.includes(id)) g.owned.push(id);
}
export const equip = (g: Progress, id: string): boolean => {
  const c = COS_BY_ID[id];
  if (!c || !g.owned.includes(id)) return false;
  g.equipped[c.kind] = id; if (!g.seen.includes(id)) g.seen.push(id);
  return true;
};
export const markSeen = (g: Progress, ids: string[]): void => { for (const id of ids) if (g.owned.includes(id) && !g.seen.includes(id)) g.seen.push(id); };
export const unseenCount = (g: Progress): number => g.owned.filter(id => !g.seen.includes(id)).length;

// ------------------------------------------------------------------ aplicar una partida
export interface Report {
  /** La partida ya se había recompensado: no se suma nada. */
  duplicate: boolean;
  outcome: Outcome;
  xp: { total: number; matchXp: number; parts: XpPart[]; before: LevelInfo; after: LevelInfo; levels: number[] };
  mastery: { cls: ClassId; gain: number; before: MasteryInfo; after: MasteryInfo };
  challenges: ChallengeDone[];
  achievements: string[];
  cosmetics: string[];
}
const LOW_HP = 0.15;

/**
 * Registra una partida terminada (casual o clasificatoria; el entrenamiento nunca llega aquí): estadísticas, puntos,
 * XP, maestría, retos, logros y cosméticos. Un mismo `id` nunca se recompensa dos veces.
 */
export function applyMatch(p: Profile, g: Progress, s: MatchSummary, now = Date.now()): Report {
  const input: MatchInput = {
    id: s.id, ranked: s.ranked, player: s.player, rival: s.rival, diff: s.diff, arena: s.arena, winner: s.winner, time: s.time, t: s.t ?? now,
    dealt: s.dealt, taken: s.taken, interrupts: s.interrupts, dodges: s.dodges, projFired: s.projFired, projHit: s.projHit, meleeThrown: s.meleeThrown, meleeHit: s.meleeHit,
    ...(s.abandoned ? { abandoned: true } : {}),
  };
  const lvBefore = levelInfo(g.xp);
  const mBefore = masteryInfo(g.mastery[s.player].xp);
  const dup = p.recent.includes(s.id) || g.recent.includes(s.id);
  const outcome = applyResult(p, input);
  const empty: Report = {
    duplicate: true, outcome,
    xp: { total: 0, matchXp: 0, parts: [], before: lvBefore, after: lvBefore, levels: [] },
    mastery: { cls: s.player, gain: 0, before: mBefore, after: mBefore }, challenges: [], achievements: [], cosmetics: [],
  };
  if (dup) return empty;
  g.recent.push(s.id); if (g.recent.length > RECENT_MAX) g.recent.splice(0, g.recent.length - RECENT_MAX);
  refreshProgress(g, p, now);
  const result = outcomeOf(s), won = result === 'W';
  const abandoned = !!s.abandoned;
  const bump = (k: string, n = 1): void => { g.counters[k] = (g.counters[k] ?? 0) + n; };

  // maestría de la clase
  const mr = g.mastery[s.player];
  if (won) { mr.streak++; mr.bestStreak = Math.max(mr.bestStreak, mr.streak); } else mr.streak = 0;
  const mGain = matchMasteryXp(result, s.ranked, abandoned);
  mr.xp += mGain;

  // XP de la partida
  const first = !g.classDay.classes.includes(s.player);
  if (!abandoned && first) g.classDay.classes.push(s.player);
  const mx = matchXp({ result, ranked: s.ranked, diff: s.diff, time: s.time, abandoned, firstOfClassToday: first });
  let xpTotal = mx.total; // partida + retos
  if (p.history[0]?.id === s.id) p.history[0].xp = mx.total;

  const done: ChallengeDone[] = [];
  const unlockedAch: string[] = [];
  if (!abandoned) {
    // contadores de eventos
    if (won && s.taken <= 0) bump('flawlessWins');
    if (won && s.hpFrac > 0 && s.hpFrac <= LOW_HP) bump('lowHpWins');
    if (s.ultInterrupts > 0) bump('ultInterrupts', s.ultInterrupts);
    if (s.bigDodges > 0) bump('bigDodges', s.bigDodges);
    if (outcome.promoted) bump('promotions');
    // retos
    const ev: ChallengeEvent = { result, ranked: s.ranked, cls: s.player, diff: s.diff, arena: s.arena, dodges: s.dodges, interrupts: s.interrupts, dealt: s.dealt, hpFrac: s.hpFrac };
    done.push(...advancePeriod(g.daily, 'daily', ev), ...advancePeriod(g.weekly, 'weekly', ev));
    for (const d of done) { xpTotal += d.xp; bump('challenges'); }
    g.xp += xpTotal; // la XP de partida y de retos se suma antes de evaluar los logros de nivel
    // logros (el XP de un logro puede completar otro de nivel: se repite hasta que no haya más)
    for (let guard = 0; guard < 4; guard++) {
      let any = false;
      for (const a of ACHIEVEMENTS) {
        if (g.ach[a.id] || a.value({ profile: p, progress: g }) < a.target) continue;
        g.ach[a.id] = now; unlockedAch.push(a.id); g.xp += a.xp; any = true;
      }
      if (!any) break;
    }
  }
  // el total mostrado incluye retos y logros
  const gained = g.xp - lvBefore.total; // partida + retos + logros
  const after = levelInfo(g.xp);
  const levels: number[] = []; for (let l = lvBefore.level + 1; l <= after.level; l++) levels.push(l);

  // cosméticos
  const owned: string[] = [];
  for (const id of metUnlocks(p, g)) if (!g.owned.includes(id)) { g.owned.push(id); owned.push(id); }
  return {
    duplicate: false, outcome,
    xp: { total: gained, matchXp: mx.total, parts: mx.parts, before: lvBefore, after, levels },
    mastery: { cls: s.player, gain: mGain, before: mBefore, after: masteryInfo(mr.xp) },
    challenges: done, achievements: unlockedAch, cosmetics: owned,
  };
}

// ------------------------------------------------------------------ almacenamiento
export const PROGRESS_KEY = 'arenaLegends.progress.v1';
/** Carga la progresión (principal → copia → nueva). Los cosméticos y retos se ajustan al cargar. */
export function loadProgress(store: KV | null, p: Profile, now = Date.now()): Progress {
  let g: Progress | null = null;
  if (store) for (const key of [PROGRESS_KEY, PROGRESS_KEY + '.bak']) {
    const raw = readJson(store, key);
    if (raw !== undefined && (raw as { v?: unknown }).v === 1) { g = sanitizeProgress(raw, now); break; }
  }
  g ??= newProgress(now);
  refreshProgress(g, p, now);
  return g;
}
export const saveProgress = (store: KV | null, g: Progress): boolean => writeJson(store, PROGRESS_KEY, g);
