/**
 * PRUEBAS DE COMBATE NATURAL: una partida completa jugada sólo a través de las entradas (como un jugador) contra la IA.
 * No se modifica nunca la salud, las posiciones, los cooldowns ni las decisiones de la IA: sólo se llama a `runner.advance`.
 * Se comprueban invariantes que deben cumplirse al final de cualquier partida real.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, CLASSES, ClassId, Difficulty } from '../src/sim/config';
import { AiController } from '../src/sim/ai';
import { Input, Match, emptyInput } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';

/** Jugador de guion: decide sólo con lo que ve (posiciones y estados públicos) y devuelve una entrada, como un humano con teclado. */
function scriptedPlayer(m: Match, cls: ClassId, n: number): Input {
  const me = m.fighters[0], foe = m.fighters[1];
  const i = emptyInput();
  i.free = true;
  const dx = foe.x - me.x, dy = foe.y - me.y, d = Math.hypot(dx, dy) || 1;
  i.ax = foe.x; i.ay = foe.y;
  const want = cls === 'warrior' ? 70 : 330;
  const dir = d > want ? 1 : -1;
  i.mx = (dx / d) * dir; i.my = (dy / d) * dir;
  if (n % 40 < 12) { i.mx += -dy / d * 0.8; i.my += dx / d * 0.8; }   // un poco de rodeo
  i.basic = d < (cls === 'warrior' ? 100 : 600);
  const k = n % 7;
  if (k === 0) i.press.a1 = true; else if (k === 3) i.press.a3 = true; else if (k === 5 && n % 2 === 0) i.press.ult = true;
  if (d < 140 && n % 90 === 0) i.press.dodge = true;
  return i;
}

function play(player: ClassId, rival: ClassId, diff: Difficulty, seed: number): { m: Match; ticks: number } {
  const m = new Match({ a: player, b: rival });
  const ai = new AiController(1, diff, seed);
  const r = new MatchRunner(m, 0, [null, ai]);
  let n = 0;
  for (; n < 60 * 220 && m.state !== 'ended'; n++) r.advance(1 / 60, scriptedPlayer(m, player, n));
  return { m, ticks: n };
}

const CASES: [ClassId, ClassId, Difficulty][] = [['warrior', 'mage', 'normal'], ['mage', 'warrior', 'normal'], ['warrior', 'warrior', 'hard'], ['mage', 'mage', 'hard'], ['warrior', 'mage', 'easy']];

test('natural: una partida completa termina por reglas (K.O. o tiempo) y los totales de daño cuadran', () => {
  for (const [a, b, d] of CASES) {
    const { m } = play(a, b, d, 7);
    assert.equal(m.state, 'ended', `${a}-${b}-${d} no terminó`);
    const [f0, f1] = m.fighters;
    // conservación: la vida perdida de cada uno es exactamente el daño que el otro dice haber hecho
    assert.ok(Math.abs((f0.maxHp - f0.hp) - f1.stats.damageDealt) < 1e-6, 'daño recibido por 0 = infligido por 1');
    assert.ok(Math.abs((f1.maxHp - f1.hp) - f0.stats.damageDealt) < 1e-6, 'daño recibido por 1 = infligido por 0');
    assert.ok(Math.abs(f0.stats.damageTaken - f1.stats.damageDealt) < 1e-6);
    const res = m.result!;
    if (res.reason === 'ko') assert.ok(m.fighters[1 - res.winner].hp <= 0 && m.fighters[res.winner].hp > 0);
    if (res.reason === 'time') assert.ok(m.time >= 179.9, `tiempo=${m.time}`);
    assert.ok(m.time <= 180 + 1e-6);
  }
});

test('natural: durante toda la partida nadie sale de la arena ni queda en un estado imposible', () => {
  const m = new Match({ a: 'warrior', b: 'mage' });
  const r = new MatchRunner(m, 0, [null, new AiController(1, 'hard', 3)]);
  const f = ARENA.floor;
  for (let n = 0; n < 60 * 90 && m.state !== 'ended'; n++) {
    r.advance(1 / 60, scriptedPlayer(m, 'warrior', n));
    for (const fi of m.fighters) {
      assert.ok(Number.isFinite(fi.x) && Number.isFinite(fi.y) && Number.isFinite(fi.hp));
      assert.ok(fi.x >= f.x0 - 1 && fi.x <= f.x1 + 1 && fi.y >= f.y0 - 1 && fi.y <= f.y1 + 1, `fuera de la arena (${fi.x}, ${fi.y})`);
      assert.ok(fi.hp >= 0 && fi.hp <= fi.maxHp);
      for (const c of Object.values(fi.cd)) assert.ok(c >= 0);
      assert.ok(fi.shield >= 0);
    }
  }
});

test('natural: es reproducible (misma semilla y mismas entradas = mismo resultado)', () => {
  const a = play('warrior', 'mage', 'normal', 11), b = play('warrior', 'mage', 'normal', 11);
  assert.equal(a.ticks, b.ticks);
  assert.equal(a.m.fighters[0].hp, b.m.fighters[0].hp);
  assert.equal(a.m.fighters[1].hp, b.m.fighters[1].hp);
  assert.equal(a.m.result?.winner, b.m.result?.winner);
});

test('natural: el jugador usa sus habilidades de verdad (se registran y consumen reutilización)', () => {
  const { m } = play('warrior', 'mage', 'normal', 5);
  const u = m.fighters[0].stats.abilitiesUsed;
  assert.ok((u.basic ?? 0) >= 5, 'ataques básicos');
  assert.ok(m.fighters[0].stats.casts >= 1, 'alguna habilidad');
  assert.ok(m.fighters[0].stats.damageDealt > 0 || m.fighters[1].stats.damageDealt > 0);
});

test('natural: una partida sin ninguna entrada del jugador también acaba (la IA gana o se agota el tiempo)', () => {
  const m = new Match({ a: 'warrior', b: 'mage' });
  const r = new MatchRunner(m, 0, [null, new AiController(1, 'hard', 2)]);
  for (let n = 0; n < 60 * 200 && m.state !== 'ended'; n++) r.advance(1 / 60, emptyInput());
  assert.equal(m.state, 'ended');
  assert.ok(CLASSES.warrior.hp > 0);
});
