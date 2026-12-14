/**
 * Simulaciones de balance reproducibles (IA contra IA, mismas reglas, sin trampas).
 *   npx tsx tests/balance.ts [partidas por enfrentamiento] [json]
 * Para cada pareja de clases (G-G, M-M, G-M) y dificultad se alternan posiciones de salida y semillas.
 */
import { CLASSES, ClassId, Difficulty, SLOTS, SlotId } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Match } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';

interface Row { games: number; winsA: number; winsB: number; draws: number; time: number; dmgA: number; dmgB: number; timeouts: number; uses: Record<string, number>; interrupts: number; ko: number }
const emptyRow = (): Row => ({ games: 0, winsA: 0, winsB: 0, draws: 0, time: 0, dmgA: 0, dmgB: 0, timeouts: 0, uses: {}, interrupts: 0, ko: 0 });

/** `a` ocupa el lado `sideA` (posición de salida 0 o 1). Devuelve el resultado visto desde a. */
export function sim(a: ClassId, da: Difficulty, b: ClassId, db: Difficulty, seed: number, swap: boolean): { w: 'a' | 'b' | 'd'; time: number; dmgA: number; dmgB: number; usesA: Partial<Record<SlotId, number>>; usesB: Partial<Record<SlotId, number>>; reason: string; intA: number; intB: number } {
  const first = swap ? b : a, second = swap ? a : b;
  const m = new Match({ a: first, b: second });
  const ais = swap ? [new AiController(0, db, seed), new AiController(1, da, seed + 1000)] : [new AiController(0, da, seed), new AiController(1, db, seed + 1000)];
  const r = new MatchRunner(m, null, ais);
  for (let i = 0; i < 60 * 200 && m.state !== 'ended'; i++) r.advance(1 / 60, null);
  const ia = swap ? 1 : 0, ib = 1 - ia;
  const win = m.result?.winner ?? -1;
  const w = win === -1 ? 'd' : win === ia ? 'a' : 'b';
  const fa = m.fighters[ia], fb = m.fighters[ib];
  return { w, time: m.time, dmgA: fa.stats.damageDealt, dmgB: fb.stats.damageDealt, usesA: fa.stats.abilitiesUsed, usesB: fb.stats.abilitiesUsed, reason: m.result?.reason ?? '', intA: fa.stats.interrupts, intB: fb.stats.interrupts };
}

export function matchup(a: ClassId, da: Difficulty, b: ClassId, db: Difficulty, n: number, seed0 = 1): Row {
  const row = emptyRow();
  for (let g = 0; g < n; g++) {
    const o = sim(a, da, b, db, seed0 + g, g % 2 === 1);
    row.games++; row.time += o.time; row.dmgA += o.dmgA; row.dmgB += o.dmgB;
    if (o.w === 'a') row.winsA++; else if (o.w === 'b') row.winsB++; else row.draws++;
    if (o.reason === 'time') row.timeouts++; else if (o.reason === 'ko') row.ko++;
    row.interrupts += o.intA + o.intB;
    for (const [k, v] of Object.entries(o.usesA)) row.uses[`A:${k}`] = (row.uses[`A:${k}`] ?? 0) + (v ?? 0);
    for (const [k, v] of Object.entries(o.usesB)) row.uses[`B:${k}`] = (row.uses[`B:${k}`] ?? 0) + (v ?? 0);
  }
  return row;
}

if (process.argv[1]?.endsWith('balance.ts')) {
  const n = Number(process.argv[2] ?? 40);
  const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
  const out: Record<string, unknown>[] = [];
  const pairs: [ClassId, ClassId][] = [['warrior', 'warrior'], ['mage', 'mage'], ['warrior', 'mage']];
  console.log(`Partidas por celda: ${n} (posiciones de salida alternadas, semillas 1..${n})\n`);
  console.log('Pareja        Dif A/B        Gana A  Gana B  Empate  Dur.media  Dmg A  Dmg B  Tiempo agotado');
  for (const [a, b] of pairs) {
    for (const d of diffs) {
      const r = matchup(a, d, b, d, n);
      const nm = `${CLASSES[a].name.slice(0, 3)}-${CLASSES[b].name.slice(0, 3)}`;
      console.log(`${nm.padEnd(13)} ${(d + '/' + d).padEnd(13)} ${String(Math.round(r.winsA / r.games * 100)).padStart(5)}%  ${String(Math.round(r.winsB / r.games * 100)).padStart(5)}%  ${String(Math.round(r.draws / r.games * 100)).padStart(5)}%  ${(r.time / r.games).toFixed(1).padStart(8)}s  ${String(Math.round(r.dmgA / r.games)).padStart(5)}  ${String(Math.round(r.dmgB / r.games)).padStart(5)}  ${String(Math.round(r.timeouts / r.games * 100)).padStart(5)}%`);
      const uses = Object.fromEntries(Object.entries(r.uses).map(([k, v]) => [k, +(v / r.games).toFixed(2)]));
      out.push({ a, b, diff: d, ...r, usesPerGame: uses });
    }
  }
  console.log('\nUso medio de habilidades por partida (Guerrero vs Mago, Normal):');
  const r = matchup('warrior', 'normal', 'mage', 'normal', n);
  for (const s of SLOTS) console.log(`  ${s.padEnd(6)} G:${(((r.uses[`A:${s}`] ?? 0) / r.games)).toFixed(2).padStart(6)}   M:${(((r.uses[`B:${s}`] ?? 0) / r.games)).toFixed(2).padStart(6)}`);
  console.log('\nGuerrero (A) vs Mago (B) entre dificultades distintas — % de victorias del Guerrero:');
  console.log('            Mago fácil  Mago normal  Mago difícil');
  for (const da of diffs) console.log(`G ${da.padEnd(8)} ${diffs.map(db => `${Math.round(matchup('warrior', da, 'mage', db, n).winsA / n * 100)}%`.padStart(11)).join('  ')}`);
  if (process.argv[3] === 'json') console.log(JSON.stringify(out));
}
