import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, Input, emptyInput } from '../src/sim/match';
import { FIGHTER_IDS, ARENA_IDS, SLOTS } from '../src/sim/config';

/** Entradas pseudoaleatorias reproducibles (para ejercitar todas las habilidades). */
function script(seed: number): (tick: number, side: number) => Input {
  let s = seed >>> 0;
  const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const memo = new Map<string, Input>();
  return (tick, side) => {
    const key = tick + ':' + side;
    let i = memo.get(key);
    if (!i) {
      i = emptyInput();
      i.mx = Math.floor(rnd() * 3) - 1; i.my = Math.floor(rnd() * 3) - 1; i.basic = rnd() < 0.3;
      if (rnd() < 0.08) i.press[SLOTS[1 + Math.floor(rnd() * 6)]!] = true;
      if (rnd() < 0.01) i.lockToggle = true;
      memo.set(key, i);
    }
    return i;
  };
}
const run = (m: Match, f: (t: number, s: number) => Input, from: number, to: number): void => {
  for (let t = from; t < to; t++) { m.step([f(t, 0), f(t, 1)]); m.drain(); }
};

test('la simulación es determinista: mismas entradas, mismo estado', () => {
  for (const a of FIGHTER_IDS) {
    const f = script(7), m1 = new Match({ a, b: 'mage' }), m2 = new Match({ a, b: 'mage' });
    run(m1, f, 0, 900); run(m2, f, 0, 900);
    assert.deepEqual(m1.exportState(-1), m2.exportState(-1), a);
  }
});

test('exportar e importar el estado reproduce el resto del combate (6 clases × 3 arenas, espejos incluidos)', () => {
  for (const arena of ARENA_IDS) for (const a of FIGHTER_IDS) for (const b of [a, FIGHTER_IDS[(FIGHTER_IDS.indexOf(a) + 2) % 6]!]) {
    const f = script(a.length * 31 + b.length);
    const live = new Match({ a, b, arena });
    run(live, f, 0, 420);                      // pasa la cuenta atrás y entra en combate
    const snap = JSON.parse(JSON.stringify(live.exportState(-1)));   // pasa por JSON, como en la red
    const copy = new Match({ a, b, arena });
    copy.importState(snap);
    assert.deepEqual(copy.exportState(-1), live.exportState(-1), `${arena} ${a}-${b}: copia inmediata`);
    run(live, f, 420, 1400); run(copy, f, 420, 1400);
    assert.deepEqual(copy.exportState(-1), live.exportState(-1), `${arena} ${a}-${b}: tras 980 pasos`);
  }
});

test('el estado exportado es compacto', () => {
  const m = new Match({ a: 'mage', b: 'archer' });
  run(m, script(3), 0, 600);
  const n = JSON.stringify(m.exportState(3)).length;
  assert.ok(n < 4500, `tamaño ${n} B`);
});

test('importar un estado con el rival en otra arena no rompe la geometría global', () => {
  const a = new Match({ a: 'warrior', b: 'mage', arena: 'sanctuary' }), b = new Match({ a: 'warrior', b: 'mage', arena: 'coliseum' });
  a.step([emptyInput(), emptyInput()]); b.step([emptyInput(), emptyInput()]); a.step([emptyInput(), emptyInput()]);
  assert.equal(a.fighters[0].x, 640 - 380);
});

test('con redondeo de red (milésimas) la copia se mantiene a menos de 12 px del original un segundo después (un umbral de tiempo puede cambiar un paso; la red corrige antes)', () => {
  let worst = 0;
  for (const a of FIGHTER_IDS) {
    const f = script(11), live = new Match({ a, b: 'rogue' });
    run(live, f, 0, 420);
    const copy = new Match({ a, b: 'rogue' });
    copy.importState(JSON.parse(JSON.stringify(live.exportState(3))));
    run(live, f, 420, 480); run(copy, f, 420, 480);
    for (let i = 0; i < 2; i++) worst = Math.max(worst, Math.hypot(live.fighters[i].x - copy.fighters[i].x, live.fighters[i].y - copy.fighters[i].y));
  }
  assert.ok(worst < 12, `peor desviación ${worst.toFixed(3)} px`);
});
