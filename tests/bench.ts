// Medición del coste de la simulación (solo lógica, sin render). Uso: npx tsx tests/bench.ts
import { AiController } from '../src/sim/ai';
import { Match } from '../src/sim/match';
const N = 30;
let steps = 0;
const t0 = performance.now();
for (let g = 0; g < N; g++) {
  const m = new Match({ a: 'warrior', b: 'mage' });
  const a0 = new AiController(0, 'hard', g), a1 = new AiController(1, 'hard', g + 1000);
  for (let i = 0; i < 60 * 200 && m.state !== 'ended'; i++) { m.step([a0.think(m), a1.think(m)]); steps++; }
}
const ms = performance.now() - t0;
console.log(`partidas=${N} pasos=${steps} total=${ms.toFixed(0)} ms  ->  ${(ms / steps * 1000).toFixed(1)} µs por paso (incluye 2 IA)`);
