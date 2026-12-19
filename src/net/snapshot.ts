/**
 * Estado «compacto» (v0.8.4): de cada luchador sólo viajan los campos que difieren del luchador RECIÉN CREADO de la partida (ambos lados
 * lo calculan igual: misma clase, misma arena, mismo código). Un luchador en reposo tiene ~50 campos en 0/null/[]/false: no hace falta enviarlos.
 * Pura: sin Phaser, sin DOM, sin red. La expansión devuelve exactamente el estado original (comprobado en tests/snapshot.test.ts).
 */
import { Match, MatchSnapshot } from '../sim/match';
import type { ClassId, ArenaId } from '../sim/config';

export type FighterState = MatchSnapshot['f'][0];
type Rec = Record<string, unknown>;

/** Luchadores recién creados (estado de referencia) de una partida. */
export function baseFighters(a: ClassId, b: ClassId, arena: ArenaId): FighterState[] {
  return new Match({ a, b, arena }).exportState(3).f;
}

const same = (x: unknown, y: unknown): boolean => (x !== null && typeof x === 'object' ? JSON.stringify(x) === JSON.stringify(y) : x === y);

/** Quita de cada luchador lo que coincide con la referencia. */
export function compactState(st: MatchSnapshot, base: FighterState[]): MatchSnapshot {
  const f = st.f.map((fi, i) => {
    const b = base[i] as unknown as Rec, o: Rec = {};
    for (const [k, v] of Object.entries(fi as unknown as Rec)) if (!same(v, b[k])) o[k] = v;
    return o;
  });
  return { ...st, f } as unknown as MatchSnapshot;
}

/** Inversa de `compactState`. */
export function expandState(st: MatchSnapshot, base: FighterState[]): MatchSnapshot {
  const f = (st.f as unknown as Rec[]).map((d, i) => ({ ...(base[i] as unknown as Rec), ...d }));
  return { ...st, f } as unknown as MatchSnapshot;
}
