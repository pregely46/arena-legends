import { ARENA_IDS, FIGHTER_IDS } from '../sim/config';
import type { ClassId, Result } from './profile';

/**
 * Retos diarios y semanales (locales, sin servidor). Se generan de forma determinista a partir de la fecha del
 * dispositivo, así que recargar la página no cambia los retos. Limitación conocida: si el jugador cambia el reloj
 * del dispositivo hacia adelante obtiene retos nuevos; hacia atrás no (nunca se retrocede de periodo).
 * El progreso sólo avanza con partidas reales terminadas (nunca con pulsaciones de botones).
 */
export interface ChallengeEvent {
  result: Result; ranked: boolean; cls: ClassId; diff: 'easy' | 'normal' | 'hard'; arena: string;
  dodges: number; interrupts: number; dealt: number; hpFrac: number;
}
export type Scope = 'daily' | 'weekly';
interface ChDef {
  id: string; scope: Scope; target: number; xp: number;
  /** El reto elige una clase al azar (y su texto la menciona). */
  cls?: boolean;
  /** Cuánto suma una partida (por defecto 1 cuando `when` se cumple). */
  gain?: (e: ChallengeEvent, cls?: ClassId) => number;
  /** Para retos de «distintos»: la clave que cuenta una vez (clase, arena…); sólo suma si `when` se cumple. */
  key?: (e: ChallengeEvent) => string;
  when?: (e: ChallengeEvent, cls?: ClassId) => boolean;
}
const win = (e: ChallengeEvent): boolean => e.result === 'W';
export const CHALLENGE_DEFS: readonly ChDef[] = [
  // diarios
  { id: 'win', scope: 'daily', target: 3, xp: 60, when: win },
  { id: 'play', scope: 'daily', target: 2, xp: 40 },
  { id: 'playAs', scope: 'daily', target: 2, xp: 50, cls: true, when: (e, c) => e.cls === c },
  { id: 'winAs', scope: 'daily', target: 1, xp: 60, cls: true, when: (e, c) => win(e) && e.cls === c },
  { id: 'complete', scope: 'daily', target: 3, xp: 50 },
  { id: 'variety', scope: 'daily', target: 3, xp: 60, key: e => e.cls },
  { id: 'dodge', scope: 'daily', target: 8, xp: 55, gain: e => e.dodges },
  { id: 'interrupt', scope: 'daily', target: 3, xp: 55, gain: e => e.interrupts },
  { id: 'damage', scope: 'daily', target: 800, xp: 45, gain: e => e.dealt },
  { id: 'ranked', scope: 'daily', target: 1, xp: 50, when: e => e.ranked },
  { id: 'healthyWin', scope: 'daily', target: 1, xp: 60, when: e => win(e) && e.hpFrac >= 0.5 },
  // semanales
  { id: 'wWin', scope: 'weekly', target: 15, xp: 250, when: win },
  { id: 'wAllClasses', scope: 'weekly', target: FIGHTER_IDS.length, xp: 400, key: e => e.cls, when: win },
  { id: 'wRanked', scope: 'weekly', target: 5, xp: 250, when: e => e.ranked && win(e) },
  { id: 'wHard', scope: 'weekly', target: 3, xp: 250, when: e => e.diff === 'hard' && win(e) },
  { id: 'wArenas', scope: 'weekly', target: ARENA_IDS.length, xp: 200, key: e => e.arena },
  { id: 'wPlay', scope: 'weekly', target: 25, xp: 200 },
  { id: 'wInterrupt', scope: 'weekly', target: 15, xp: 200, gain: e => e.interrupts },
  { id: 'wDodge', scope: 'weekly', target: 40, xp: 200, gain: e => e.dodges },
];
export const CHALLENGE_BY_ID: Record<string, ChDef> = Object.fromEntries(CHALLENGE_DEFS.map(d => [d.id, d]));
export const PER_PERIOD = 3;

export interface ChallengeInst { id: string; cls?: ClassId; value: number; done: boolean; keys?: string[] }
export interface Period { key: string; items: ChallengeInst[] }

// ------------------------------------------------------------------ periodos
const p2 = (n: number): string => String(n).padStart(2, '0');
/** Clave del día local («2026-12-15»). */
export const dayKey = (now: number): string => { const d = new Date(now); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
/** Clave de la semana local que empieza el lunes («2026-12-14» = lunes de esa semana). */
export function weekKey(now: number): string {
  const d = new Date(now); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d.getTime());
}
/** Momento (ms) en que se renuevan los retos: medianoche local (diarios) o lunes 00:00 local (semanales). */
export function nextReset(scope: Scope, now: number): number {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (scope === 'daily') d.setDate(d.getDate() + 1);
  else d.setDate(d.getDate() + (7 - ((d.getDay() + 6) % 7)));
  return d.getTime();
}

function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Genera los retos de un periodo (determinista por clave). */
export function generatePeriod(scope: Scope, key: string): Period {
  const r = rng(`${scope}:${key}`);
  const pool = CHALLENGE_DEFS.filter(d => d.scope === scope);
  const items: ChallengeInst[] = [];
  const bag = [...pool];
  while (items.length < PER_PERIOD && bag.length) {
    const d = bag.splice(Math.floor(r() * bag.length), 1)[0];
    items.push({ id: d.id, ...(d.cls ? { cls: FIGHTER_IDS[Math.floor(r() * FIGHTER_IDS.length)] } : {}), value: 0, done: false });
  }
  return { key, items };
}
/** Renueva un periodo si cambió la fecha. Nunca retrocede (cambiar el reloj hacia atrás no da retos nuevos). */
export function rollPeriod(cur: Period | null, scope: Scope, now: number): Period {
  const key = scope === 'daily' ? dayKey(now) : weekKey(now);
  if (cur && cur.key >= key) return cur;
  return generatePeriod(scope, key);
}

export interface ChallengeDone { id: string; scope: Scope; cls?: ClassId; xp: number }
/** Aplica una partida a los retos del periodo; devuelve los que se completaron ahora. */
export function advancePeriod(p: Period, scope: Scope, e: ChallengeEvent): ChallengeDone[] {
  const out: ChallengeDone[] = [];
  for (const it of p.items) {
    if (it.done) continue;
    const d = CHALLENGE_BY_ID[it.id]; if (!d) continue;
    if (d.when && !d.when(e, it.cls)) continue;
    if (d.key) { const k = d.key(e); it.keys ??= []; if (!it.keys.includes(k)) it.keys.push(k); it.value = it.keys.length; }
    else it.value += d.gain ? d.gain(e, it.cls) : 1;
    it.value = Math.min(d.target, Math.round(it.value));
    if (it.value >= d.target) { it.done = true; out.push({ id: it.id, scope, ...(it.cls ? { cls: it.cls } : {}), xp: d.xp }); }
  }
  return out;
}
export const challengeTarget = (id: string): number => CHALLENGE_BY_ID[id]?.target ?? 1;
export const challengeXp = (id: string): number => CHALLENGE_BY_ID[id]?.xp ?? 0;

/** Valida un periodo leído del almacenamiento. */
export function sanitizePeriod(raw: unknown): Period | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || !Array.isArray(r.items)) return null;
  const items: ChallengeInst[] = [];
  for (const x of r.items.slice(0, 6)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const d = typeof o.id === 'string' ? CHALLENGE_BY_ID[o.id] : undefined;
    if (!d) continue;
    const it: ChallengeInst = { id: d.id, value: Math.max(0, Math.min(d.target, Math.round(typeof o.value === 'number' && Number.isFinite(o.value) ? o.value : 0))), done: o.done === true };
    if (d.cls) it.cls = (FIGHTER_IDS as readonly unknown[]).includes(o.cls) ? (o.cls as ClassId) : FIGHTER_IDS[0];
    if (Array.isArray(o.keys)) it.keys = o.keys.filter((k): k is string => typeof k === 'string').slice(0, 10);
    if (it.value >= d.target) it.done = true;
    items.push(it);
  }
  return items.length ? { key: r.key.slice(0, 12), items } : null;
}
