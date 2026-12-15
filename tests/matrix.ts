/**
 * Matriz de equilibrio v0.5: las 36 combinaciones ORDENADAS de los seis combatientes (A ocupa siempre la salida izquierda, B la derecha;
 * las dos diagonales opuestas permiten ver el sesgo de posición), IA contra IA con semillas fijas (reproducible).
 *
 *   npx tsx tests/matrix.ts [partidas por celda=60] [normal|hard|easy] [coliseum|ruins|sanctuary] [--write]
 *
 * No fuerza ningún porcentaje: sólo mide. Con --write guarda docs/BALANCE_RESULTS_v0.5.txt y .json (sólo con la configuración por defecto).
 */
import { writeFileSync } from 'node:fs';
import { ArenaId, CLASSES, ClassId, Difficulty, FIGHTER_IDS, SLOTS } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Match, Stats } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';

type Id = Exclude<ClassId, 'dummy'>;
export interface Cell {
  a: Id; b: Id; games: number; winsA: number; winsB: number; draws: number; time: number; timeouts: number;
  dmgA: number; dmgB: number; hpLeftWinner: number;
  /** Suma de estadísticas por lado. */
  sA: Record<string, number>; sB: Record<string, number>;
  usesA: Record<string, number>; usesB: Record<string, number>;
}
const NUM: (keyof Stats)[] = ['damageDealt', 'damageTaken', 'blocked', 'casts', 'meleeThrown', 'meleeHit', 'projFired', 'projHit', 'interrupts', 'dotDamage', 'trapHits', 'ccTime', 'distMoved', 'coverTime', 'projBlockedCol', 'projBlockedSmoke', 'poisonApplied'];

export function cell(a: Id, b: Id, n: number, diff: Difficulty, arena: ArenaId = 'coliseum', seed0 = 1): Cell {
  const c: Cell = { a, b, games: 0, winsA: 0, winsB: 0, draws: 0, time: 0, timeouts: 0, dmgA: 0, dmgB: 0, hpLeftWinner: 0, sA: {}, sB: {}, usesA: {}, usesB: {} };
  for (let g = 0; g < n; g++) {
    const seed = seed0 + g;
    const m = new Match({ a, b, arena });
    const r = new MatchRunner(m, null, [new AiController(0, diff, seed), new AiController(1, diff, seed + 1000)]);
    for (let i = 0; i < 60 * 200 && m.state !== 'ended'; i++) r.advance(1 / 60, null);
    const [fa, fb] = m.fighters;
    c.games++; c.time += m.time;
    const w = m.result?.winner ?? -1;
    if (w === 0) c.winsA++; else if (w === 1) c.winsB++; else c.draws++;
    if (m.result?.reason === 'time') c.timeouts++;
    if (w >= 0) c.hpLeftWinner += m.fighters[w].hp / m.fighters[w].maxHp;
    c.dmgA += fa.stats.damageDealt; c.dmgB += fb.stats.damageDealt;
    for (const k of NUM) { c.sA[k] = (c.sA[k] ?? 0) + (fa.stats[k] as number); c.sB[k] = (c.sB[k] ?? 0) + (fb.stats[k] as number); }
    for (const s of SLOTS) { c.usesA[s] = (c.usesA[s] ?? 0) + (fa.stats.abilitiesUsed[s] ?? 0); c.usesB[s] = (c.usesB[s] ?? 0) + (fb.stats.abilitiesUsed[s] ?? 0); }
  }
  return c;
}

const pct = (x: number, n: number): number => Math.round((x / n) * 100);

if (process.argv[1]?.endsWith('matrix.ts')) {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const n = Number(args[0] ?? 60), diff = (args[1] ?? 'normal') as Difficulty, arena = (args[2] ?? 'coliseum') as ArenaId;
  const write = process.argv.includes('--write');
  const cells: Cell[] = [];
  const t0 = Date.now();
  for (const a of FIGHTER_IDS) for (const b of FIGHTER_IDS) cells.push(cell(a, b, n, diff, arena));
  const get = (a: Id, b: Id): Cell => cells.find(c => c.a === a && c.b === b)!;
  const out: string[] = [];
  const P = (s = ''): void => { out.push(s); console.log(s); };
  P(`MATRIZ DE EQUILIBRIO v0.5 — IA ${diff}, arena ${arena}, ${n} partidas por celda (semillas 1..${n}), ${cells.length} combinaciones ordenadas`);
  P(`A = salida izquierda, B = salida derecha. Celda = % de victorias de la FILA (A) / % de empates. Tiempo de cálculo ${((Date.now() - t0) / 1000).toFixed(0)} s.\n`);
  P('Fila \\ Col   ' + FIGHTER_IDS.map(id => CLASSES[id].name.slice(0, 8).padStart(9)).join(' '));
  for (const a of FIGHTER_IDS) P(CLASSES[a].name.slice(0, 12).padEnd(13) + FIGHTER_IDS.map(b => { const c = get(a, b); return `${pct(c.winsA, c.games)}%`.padStart(4) + (c.draws ? `/${pct(c.draws, c.games)}`.padEnd(5) : '     '); }).join(''));
  P('\nDuración media (s) por celda:');
  for (const a of FIGHTER_IDS) P(CLASSES[a].name.slice(0, 12).padEnd(13) + FIGHTER_IDS.map(b => (get(a, b).time / get(a, b).games).toFixed(0).padStart(9)).join(' '));

  // fuerza de cada clase: contra las seis, en ambas posiciones (neutraliza el sesgo de salida)
  P('\nRESUMEN POR CLASE (contra las 6, ambas posiciones, incluidos espejos)');
  P('Clase        Victoria  Empate  Dur.(s)  Daño/part  Cobertura(s)  Recorrido(px)  CC sufrido(s)  Veneno  Interr.');
  const rows: Record<string, unknown>[] = [];
  for (const id of FIGHTER_IDS) {
    let w = 0, d = 0, g = 0, t = 0, dmg = 0, cov = 0, dist = 0, cc = 0, dot = 0, intr = 0;
    for (const o of FIGHTER_IDS) {
      const c1 = get(id, o), c2 = get(o, id);
      w += c1.winsA + c2.winsB; d += c1.draws + c2.draws; g += c1.games + c2.games; t += c1.time + c2.time;
      dmg += c1.dmgA + c2.dmgB; cov += c1.sA.coverTime + c2.sB.coverTime; dist += c1.sA.distMoved + c2.sB.distMoved; cc += c1.sB.ccTime + c2.sA.ccTime; dot += c1.sA.dotDamage + c2.sB.dotDamage; intr += c1.sA.interrupts + c2.sB.interrupts;
    }
    P(`${CLASSES[id].name.padEnd(12)} ${(pct(w, g) + '%').padStart(7)}  ${(pct(d, g) + '%').padStart(6)}  ${(t / g).toFixed(0).padStart(6)}  ${(dmg / g).toFixed(0).padStart(9)}  ${(cov / g).toFixed(1).padStart(11)}  ${(dist / g).toFixed(0).padStart(13)}  ${(cc / g).toFixed(1).padStart(13)}  ${(dot / g).toFixed(0).padStart(6)}  ${(intr / g).toFixed(2).padStart(6)}`);
    rows.push({ id, winPct: pct(w, g), drawPct: pct(d, g), time: +(t / g).toFixed(1), dmg: +(dmg / g).toFixed(0), cover: +(cov / g).toFixed(1), dist: +(dist / g).toFixed(0), ccTaken: +(cc / g).toFixed(1), dot: +(dot / g).toFixed(0), interrupts: +(intr / g).toFixed(2) });
  }
  const worst = [...cells].filter(c => c.a !== c.b).sort((x, y) => Math.abs(y.winsA - y.winsB) - Math.abs(x.winsA - x.winsB)).slice(0, 5);
  P('\nEnfrentamientos más desparejos (distintas clases):');
  for (const c of worst) P(`  ${CLASSES[c.a].name} vs ${CLASSES[c.b].name}: ${pct(c.winsA, c.games)}% - ${pct(c.winsB, c.games)}%`);
  P('\nESPEJOS (sesgo de posición: gana la salida izquierda):');
  for (const id of FIGHTER_IDS) { const c = get(id, id); P(`  ${CLASSES[id].name.padEnd(10)} izq ${pct(c.winsA, c.games)}%  der ${pct(c.winsB, c.games)}%  empate ${pct(c.draws, c.games)}%  ${(c.time / c.games).toFixed(0)} s`); }
  P('\nUSO MEDIO DE HABILIDADES POR PARTIDA (contra las 6 clases, ambos lados)');
  P('Clase        ' + SLOTS.map(s => s.padStart(6)).join(' '));
  for (const id of FIGHTER_IDS) {
    let g = 0; const u: Record<string, number> = {};
    for (const o of FIGHTER_IDS) { const c1 = get(id, o), c2 = get(o, id); g += c1.games + c2.games; for (const s of SLOTS) u[s] = (u[s] ?? 0) + c1.usesA[s] + c2.usesB[s]; }
    P(CLASSES[id].name.padEnd(13) + SLOTS.map(s => (u[s] / g).toFixed(1).padStart(6)).join(' '));
  }
  P('\nAprovechamiento de obstáculos (proyectiles propios detenidos por columnas por partida; segundos con cobertura entre ambos):');
  for (const id of FIGHTER_IDS) {
    let g = 0, pb = 0, ps = 0, tr = 0;
    for (const o of FIGHTER_IDS) { const c1 = get(id, o), c2 = get(o, id); g += c1.games + c2.games; pb += c1.sA.projBlockedCol + c2.sB.projBlockedCol; ps += c1.sA.projBlockedSmoke + c2.sB.projBlockedSmoke; tr += c1.sA.trapHits + c2.sB.trapHits; }
    P(`  ${CLASSES[id].name.padEnd(10)} flechas/hechizos contra columnas ${(pb / g).toFixed(2)}  detenidos por humo rival ${(ps / g).toFixed(2)}  trampas activadas ${(tr / g).toFixed(2)}`);
  }
  if (write) {
    writeFileSync(new URL(`../docs/BALANCE_RESULTS_v0.5_${diff}_${arena}.txt`, import.meta.url), out.join('\n') + '\n');
    writeFileSync(new URL(`../docs/BALANCE_RESULTS_v0.5_${diff}_${arena}.json`, import.meta.url), JSON.stringify({ diff, arena, n, rows, cells: cells.map(c => ({ a: c.a, b: c.b, games: c.games, winsA: c.winsA, winsB: c.winsB, draws: c.draws, time: +(c.time / c.games).toFixed(1), timeouts: c.timeouts })) }));
  }
}
