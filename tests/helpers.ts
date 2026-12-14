import { ARENA, ClassId } from '../src/sim/config';
import { Input, Match, SimEvent, emptyInput } from '../src/sim/match';

export const mk = (a: ClassId = 'warrior', b: ClassId = 'mage', mode: 'duel' | 'training' = 'duel'): Match => new Match({ a, b, mode });

/** Avanza `secs` segundos simulados. `fn` produce las entradas de cada paso. */
export function run(m: Match, secs: number, fn?: (m: Match, i: number) => [Partial<Input>, Partial<Input>]): SimEvent[] {
  const ev: SimEvent[] = [];
  const n = Math.round(secs / m.dt);
  for (let i = 0; i < n; i++) {
    const [a, b] = fn ? fn(m, i) : [{}, {}];
    // el cursor se queda donde estaba si el paso no lo mueve (como un ratón real)
    const keep = (k: number): Partial<Input> => ({ ax: m.fighters[k].aimX, ay: m.fighters[k].aimY });
    m.step([{ ...emptyInput(), free: true, ...keep(0), ...a }, { ...emptyInput(), free: true, ...keep(1), ...b }]);
    ev.push(...m.drain());
  }
  return ev;
}
export const startFight = (m: Match): void => { run(m, 3.1); if (m.state !== 'fighting') throw new Error('no empezó'); };
export const place = (m: Match, i: number, x: number, y: number): void => { m.fighters[i].x = x; m.fighters[i].y = y; };
export const aimAt = (m: Match, from: number): Partial<Input> => ({ ax: m.fighters[1 - from].x, ay: m.fighters[1 - from].y });
export { ARENA };
