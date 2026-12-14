/**
 * Pruebas de equilibrio (de regresión): no fijan porcentajes exactos; vigilan que no reaparezcan los problemas
 * medidos en v0.2 (combates de 15 s, persecuciones de 100 s, mirror con ganador casi fijo, dificultades sin orden).
 * Usan IA contra IA con semillas fijas, así que son reproducibles. Los números completos salen de `tests/balance.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchup } from './balance';

const N = 40;
test('balance: ningún emparejamiento en Normal/Difícil es un duelo relámpago ni una persecución interminable', () => {
  for (const [a, b] of [['warrior', 'warrior'], ['mage', 'mage'], ['warrior', 'mage']] as const) {
    for (const d of ['normal', 'hard'] as const) {
      const r = matchup(a, d, b, d, N), t = r.time / r.games;
      assert.ok(t >= 28 && t <= 100, `${a}-${b} ${d}: duración media ${t.toFixed(1)} s`);
      assert.ok(r.timeouts / r.games <= 0.1, `${a}-${b} ${d}: ${(r.timeouts / r.games * 100).toFixed(0)} % llegan al tiempo máximo`);
    }
  }
});
test('balance: en los espejos de Normal/Difícil ninguna posición de salida gana casi siempre', () => {
  for (const c of ['warrior', 'mage'] as const) for (const d of ['normal', 'hard'] as const) {
    const w = matchup(c, d, c, d, 60).winsA / 60;
    assert.ok(w > 0.28 && w < 0.72, `${c} ${d}: A gana ${(w * 100).toFixed(0)} %`);
  }
});
test('balance: la IA difícil le gana a la fácil con holgura y la normal a la fácil (misma clase; medido con 100 partidas: Mago 77 %, Guerrero 100 %)', () => {
  for (const c of ['warrior', 'mage'] as const) {
    assert.ok(matchup(c, 'hard', c, 'easy', 40).winsA / 40 >= 0.8, `${c}: difícil vs fácil`);
    assert.ok(matchup(c, 'normal', c, 'easy', 40).winsA / 40 >= 0.62, `${c}: normal vs fácil`);
  }
});
test('balance: en Difícil ninguna clase domina el cruce Guerrero–Mago', () => {
  const w = matchup('warrior', 'hard', 'mage', 'hard', 60).winsA / 60;
  assert.ok(w > 0.3 && w < 0.7, `Guerrero gana ${(w * 100).toFixed(0)} %`);
});
