/**
 * v0.10.1 (ART-03): ¿se atasca algún luchador contra las columnas de Ruinas (o de las otras arenas) en la SIMULACIÓN?
 * IA contra IA, semillas fijas, sólo lectura (no modifica la simulación). Un «atasco» = un luchador cuya IA ordenó moverse sin pausa durante 1,2 s y que
 * recorrió < 12 px EN TOTAL (si recorre camino pero no avanza, es la IA oscilando, no un bloqueo), estando a ≤ 70 px del borde de una columna y sin estar aturdido/inmovilizado/preparando.
 *   npx tsx tests/stuck_columns.ts [partidas=40] [easy|normal|hard]
 */
import { ARENAS, ArenaId, ClassId, Difficulty, FIGHTER_IDS } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Match } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';
const N = Number(process.argv[2] ?? 40); const diff = (process.argv[3] ?? 'normal') as Difficulty;
const ids = FIGHTER_IDS as ClassId[];
for (const arena of ['coliseum', 'ruins', 'sanctuary'] as ArenaId[]) {
  let osc = 0, stuck = 0, frames = 0, nearFrames = 0, matches = 0; const worst: string[] = [];
  for (let g = 0; g < N; g++) {
    const a = ids[g % ids.length], b = ids[(g * 5 + 1) % ids.length]; matches++;
    const m = new Match({ a, b, arena });
    const ais = [new AiController(0, diff, g + 1), new AiController(1, diff, g + 1001)]; const mv = [0, 0]; const raw: [number, number][][] = [[], []];
    ais.forEach((ai, k) => { const th = ai.think.bind(ai); ai.think = (mm: Match) => { const inp = th(mm); mv[k] = Math.hypot(inp.mx, inp.my); raw[k].push([inp.mx, inp.my]); if (raw[k].length > 8) raw[k].shift(); return inp; }; });
    const r = new MatchRunner(m, null, ais);
    const intent = [0, 0, ] as number[]; const intentRun = [0, 0]; void intent; void intentRun;
    const hist: { x: number; y: number }[][] = [[], []]; const mvHist: number[][] = [[], []]; const run = [0, 0];
    for (let i = 0; i < 60 * 120 && m.state !== 'ended'; i++) {
      r.advance(1 / 60, null); frames++;
      for (let k = 0; k < 2; k++) {
        const f = m.fighters[k]; hist[k].push({ x: f.x, y: f.y }); if (hist[k].length > 72) hist[k].shift();
        const near = ARENAS[arena].columns.some(c => Math.hypot(f.x - c.x, f.y - c.y) - c.r < 70);
        const free = !(f.stunT > 0 || f.rootT > 0 || f.cast || f.dash || f.recover > 0 || f.dead || f.slowMul * (f.slowT > 0 ? 1 : 0) > 0 && f.slowMul < 0.2);
                if (near && free) nearFrames++;
        mvHist[k].push(mv[k] > 0.3 ? 1 : 0); if (mvHist[k].length > 72) mvHist[k].shift();
        if (near && free && hist[k].length === 72 && mvHist[k].every(v => v === 1)) {
          const d = Math.hypot(hist[k][71].x - hist[k][0].x, hist[k][71].y - hist[k][0].y);
          // la IA ordenó moverse durante TODO el lapso (1,2 s) y el luchador no avanzó
          let path = 0; for (let q = 1; q < 72; q++) path += Math.hypot(hist[k][q].x - hist[k][q - 1].x, hist[k][q].y - hist[k][q - 1].y);
          if (d < 12 && path >= 40 && run[k] === 0) osc++;
          if (d < 12 && path < 12) { run[k]++; if (run[k] === 1) { stuck++; if (process.env.DUMP && worst.length === 0) console.log('últimas órdenes (mx,my):', raw[k].map(v => `(${v[0].toFixed(2)},${v[1].toFixed(2)})`).join(' '));
            if (worst.length < 3) { const foe = m.fighters[1 - k]; const cn = ARENAS[arena].columns.map(c => Math.hypot(f.x - c.x, f.y - c.y) - c.r).reduce((u, v) => Math.min(u, v), 1e9); const fl = ARENAS[arena].floor; worst.push(`${a}v${b} t=${m.time.toFixed(1)}s f${k} (${f.x.toFixed(0)},${f.y.toFixed(0)}) camino=${path.toFixed(0)} col=${cn.toFixed(0)} pared=${Math.min(f.x - fl.x0, fl.x1 - f.x, f.y - fl.y0, fl.y1 - f.y).toFixed(0)} rival=${Math.hypot(foe.x - f.x, foe.y - f.y).toFixed(0)} slowMul=${f.slowT > 0 ? f.slowMul.toFixed(2) : '-'} rec=${f.recover.toFixed(2)} mv=${mv[k].toFixed(2)}`); } } } else run[k] = 0;
        }
      }
    }
  }
  console.log(`${arena.padEnd(10)} partidas ${matches} · cuadros ${frames} · cuadros cerca de columna y libres ${nearFrames} · bloqueos ${stuck} · ventanas de 1,2 s oscilando sin avanzar ${osc}${worst.length ? ' · ' + worst.join(' | ') : ''}`);
}
