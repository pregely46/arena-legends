/**
 * Diagnóstico de balance: ¿por qué duran lo que duran los combates? (herramienta de análisis, no una prueba)
 *   npx tsx tests/balance_diag.ts [partidas]
 * Mide por emparejamiento: duración, distancia media, % de tiempo en alcance cuerpo a cuerpo, % de ventanas de 5 s
 * sin daño (estancamiento), daño por habilidad, DPS real, golpes recibidos por minuto y tiempo hasta el primer daño.
 */
import { CLASSES, ClassId, Difficulty } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Match } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';

interface Acc { n: number; time: number; dist: number; melee: number; idle: number; windows: number; first: number; dmg: Record<string, number>; hits: number; timeouts: number }
export function diag(a: ClassId, da: Difficulty, b: ClassId, db: Difficulty, n: number): Acc {
  const acc: Acc = { n, time: 0, dist: 0, melee: 0, idle: 0, windows: 0, first: 0, dmg: {}, hits: 0, timeouts: 0 };
  for (let g = 0; g < n; g++) {
    const swap = g % 2 === 1, seed = 1 + g;
    const first = swap ? b : a, second = swap ? a : b;
    const m = new Match({ a: first, b: second });
    const ais = swap ? [new AiController(0, db, seed), new AiController(1, da, seed + 1000)] : [new AiController(0, da, seed), new AiController(1, db, seed + 1000)];
    const r = new MatchRunner(m, null, ais);
    let ticks = 0, distSum = 0, meleeTicks = 0, lastDmg = 0, win5 = 0, idle5 = 0, firstDmg = -1;
    for (let i = 0; i < 60 * 200 && m.state !== 'ended'; i++) {
      const ev = r.advance(1 / 60, null);
      if (m.state === 'fighting') {
        ticks++;
        const [f0, f1] = m.fighters;
        const d = Math.hypot(f0.x - f1.x, f0.y - f1.y); distSum += d; if (d < 110) meleeTicks++;
      }
      for (const e of ev) if (e.type === 'damage' && (e.amount ?? 0) > 0) {
        const src = m.fighters[e.who ?? 0], key = `${src.cls.id[0].toUpperCase()}:${e.slot ?? '?'}`;
        acc.dmg[key] = (acc.dmg[key] ?? 0) + (e.amount ?? 0); acc.hits++;
        lastDmg = m.time; if (firstDmg < 0) firstDmg = m.time;
      }
      if (m.state === 'fighting' && Math.floor(m.time) % 5 === 4 && Math.abs(m.time - Math.floor(m.time)) < 1 / 60 + 1e-9) { win5++; if (m.time - lastDmg >= 5) idle5++; }
    }
    acc.time += m.time; acc.dist += distSum / Math.max(1, ticks); acc.melee += meleeTicks / Math.max(1, ticks);
    acc.windows += win5; acc.idle += idle5; acc.first += Math.max(0, firstDmg);
    if (m.result?.reason === 'time') acc.timeouts++;
  }
  return acc;
}

if (process.argv[1]?.endsWith('balance_diag.ts')) {
  const n = Number(process.argv[2] ?? 60);
  const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
  const pairs: [ClassId, ClassId][] = [['warrior', 'warrior'], ['mage', 'mage'], ['warrior', 'mage']];
  console.log(`n=${n}  dur=duración media  dist=distancia media  mel=%tiempo<110px  idle=%ventanas 5s sin daño  1er=1.er daño  hits/min  DPS total`);
  for (const [a, b] of pairs) for (const d of diffs) {
    const r = diag(a, d, b, d, n);
    const dmgTot = Object.values(r.dmg).reduce((x, y) => x + y, 0);
    const top = Object.entries(r.dmg).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => `${k}=${Math.round(v / dmgTot * 100)}%`).join(' ');
    console.log(`${(CLASSES[a].name.slice(0, 3) + '-' + CLASSES[b].name.slice(0, 3)).padEnd(8)} ${d.padEnd(6)} dur=${(r.time / n).toFixed(1).padStart(5)}s dist=${(r.dist / n).toFixed(0).padStart(4)} mel=${(r.melee / n * 100).toFixed(0).padStart(3)}% idle=${(r.idle / Math.max(1, r.windows) * 100).toFixed(0).padStart(3)}% 1er=${(r.first / n).toFixed(1).padStart(4)}s hits/min=${(r.hits / (r.time / 60)).toFixed(1).padStart(5)} DPS=${(dmgTot / r.time).toFixed(0).padStart(3)}  timeouts=${Math.round(r.timeouts / n * 100)}%  | ${top}`);
  }
}
