import test from 'node:test';
import assert from 'node:assert/strict';
import { GRACE, applyGrace, newGrace } from '../src/game/inputGrace';

test('diagonal: soltar las dos flechas con unos ms de diferencia conserva la diagonal y detiene de inmediato', () => {
  const g = newGrace();
  assert.deepEqual(applyGrace(g, 1, -1, 0), { mx: 1, my: -1 });
  // se suelta una flecha: durante la tolerancia sigue la diagonal
  assert.deepEqual(applyGrace(g, 1, 0, 0.016), { mx: 1, my: -1 });
  // se suelta la otra dentro de la tolerancia: parada inmediata (nunca se mueve de más)
  assert.deepEqual(applyGrace(g, 0, 0, 0.032), { mx: 0, my: 0 });
});
test('diagonal → un solo eje sostenido: el cambio se retrasa como máximo la tolerancia', () => {
  const g = newGrace();
  applyGrace(g, -1, 1, 0);
  assert.deepEqual(applyGrace(g, -1, 0, 0.01), { mx: -1, my: 1 });
  assert.deepEqual(applyGrace(g, -1, 0, 0.01 + GRACE + 0.001), { mx: -1, my: 0 });
  assert.deepEqual(applyGrace(g, -1, 0, 0.5), { mx: -1, my: 0 });
});
test('sin diagonales no hay ningún retraso ni cambio', () => {
  const g = newGrace();
  for (const [mx, my] of [[1, 0], [0, 0], [0, -1], [-1, 0], [0, 1]]) assert.deepEqual(applyGrace(g, mx, my, Math.random()), { mx, my });
});
test('tras una parada se puede arrancar otra diagonal normalmente', () => {
  const g = newGrace();
  applyGrace(g, 1, 1, 0); applyGrace(g, 0, 1, 0.01); applyGrace(g, 0, 0, 0.02);
  assert.deepEqual(applyGrace(g, 0, 1, 0.1), { mx: 0, my: 1 });
});
