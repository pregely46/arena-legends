import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA } from '../src/sim/config';
import { NavField } from '../src/sim/nav';
import { overlapsColumn, segmentBlocked } from '../src/sim/geometry';
import { AiController } from '../src/sim/ai';
import { Match, emptyInput } from '../src/sim/match';

test('navegación: el camino rodea las columnas (nunca atraviesa un obstáculo) y no es absurdamente más largo', () => {
  const nav = new NavField();
  const tx = 880, ty = 370;
  nav.build(tx, ty);
  // desde un punto cualquiera libre, siguiendo la bajada del campo se llega al objetivo sin pisar columnas
  for (const [sx, sy] of [[210, 370], [210, 200], [400, 560], [700, 160], [1100, 600]]) {
    let x = sx, y = sy, steps = 0;
    while (Math.hypot(x - tx, y - ty) > 30 && steps++ < 200) {
      let best = nav.at(x, y), bx = x, by = y;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, nx = x + Math.cos(a) * 24, ny = y + Math.sin(a) * 24;
        if (overlapsColumn(nx, ny, 20)) continue;
        const d = nav.at(nx, ny); if (d < best - 1e-6) { best = d; bx = nx; by = ny; }
      }
      if (bx === x && by === y) break;
      x = bx; y = by;
    }
    assert.ok(Math.hypot(x - tx, y - ty) <= 40, `desde (${sx},${sy}) se queda atascado en (${x.toFixed(0)},${y.toFixed(0)})`);
  }
  // detrás de una columna el camino es más largo que la línea recta, pero no mucho más
  const c = ARENA.columns[2]; const behind = { x: c.x + 100, y: c.y };
  nav.build(c.x - 100, c.y);
  assert.ok(segmentBlocked(c.x + 100, c.y, c.x - 100, c.y, 0));
  const direct = 200, path = nav.at(behind.x, behind.y);
  assert.ok(path > direct && path < direct * 2.2, `camino ${path.toFixed(0)} vs recto ${direct}`);
});

test('IA del Guerrero: llega a un rival quieto detrás de una columna sin quedarse atascada', () => {
  for (const d of ['easy', 'normal', 'hard'] as const) {
    const m = new Match({ a: 'warrior', b: 'mage' });
    const ai = new AiController(0, d, 11);
    const c = ARENA.columns[1];
    m.fighters[1].x = m.fighters[1].px = c.x + 90; m.fighters[1].y = m.fighters[1].py = c.y;
    m.fighters[0].x = m.fighters[0].px = c.x - 90; m.fighters[0].y = m.fighters[0].py = c.y;
    let near = 1e9;
    for (let i = 0; i < 60 * 14; i++) {
      const fo = { ...emptyInput(), free: true };
      m.step([ai.think(m), fo]);
      m.fighters[1].hp = m.fighters[1].maxHp; m.fighters[0].hp = m.fighters[0].maxHp;
      if (m.state === 'fighting') near = Math.min(near, Math.hypot(m.fighters[0].x - m.fighters[1].x, m.fighters[0].y - m.fighters[1].y));
    }
    assert.ok(near < 110, `${d}: el Guerrero sólo llegó a ${near.toFixed(0)} px de un rival quieto`);
  }
});

test('la IA sólo usa información observable: cambia de decisión únicamente tras su tiempo de reacción (no conoce el futuro)', () => {
  // dos partidas idénticas salvo la posición FUTURA del rival: hasta que pase `reaction`, la IA decide igual
  const run = (jump: boolean): number[] => {
    const m = new Match({ a: 'warrior', b: 'mage' }); const ai = new AiController(0, 'hard', 3);
    const out: number[] = [];
    for (let i = 0; i < 60 * 3.1; i++) m.step([{ ...emptyInput(), free: true }, { ...emptyInput(), free: true }]);
    const t0 = m.time;
    for (let i = 0; i < 20; i++) {
      if (jump && m.time - t0 > 0.1) { m.fighters[1].x = m.fighters[1].px = 900; m.fighters[1].y = m.fighters[1].py = 200; }
      const inp = ai.think(m); out.push(Math.round(inp.mx * 100) + Math.round(inp.my * 100) * 1000);
      m.step([inp, { ...emptyInput(), free: true }]);
    }
    return out;
  };
  const a = run(false), b = run(true);
  assert.deepEqual(a.slice(0, 5), b.slice(0, 5), 'la IA reaccionó antes de poder haber visto el cambio');
});
