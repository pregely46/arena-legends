import { ClassId, Difficulty } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Match } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';

export interface Outcome { winner: number; reason: string; time: number; hp: [number, number]; maxInvalid: number }

/** Juega una partida completa IA contra IA a paso fijo. */
export function playAi(a: ClassId, da: Difficulty, b: ClassId, db: Difficulty, seed: number): Outcome {
  const m = new Match({ a, b });
  const r = new MatchRunner(m, null, [new AiController(0, da, seed), new AiController(1, db, seed + 1000)]);
  let invalid = 0;
  for (let i = 0; i < 60 * 200 && m.state !== 'ended'; i++) {
    r.advance(1 / 60, null);
    for (const f of m.fighters) {
      const bad = !Number.isFinite(f.x) || !Number.isFinite(f.hp) || f.hp < 0 || f.hp > f.maxHp;
      if (bad) invalid++;
    }
  }
  return { winner: m.result?.winner ?? -2, reason: m.result?.reason ?? 'none', time: m.time, hp: [m.fighters[0].hp, m.fighters[1].hp], maxInvalid: invalid };
}
