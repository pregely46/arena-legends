import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, CLASSES, Difficulty } from '../src/sim/config';
import { AiController, PROFILES } from '../src/sim/ai';
import { Match, emptyInput } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';
import { playAi } from './aiSim';

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];

test('las dificultades no cambian vida ni daño: sólo el comportamiento', () => {
  for (const d of DIFFS) {
    const m = new Match({ a: 'warrior', b: 'mage' });
    new AiController(1, d);
    assert.equal(m.fighters[0].maxHp, CLASSES.warrior.hp);
    assert.equal(m.fighters[1].maxHp, CLASSES.mage.hp);
  }
  const keys = Object.keys(PROFILES.easy).sort();
  for (const d of DIFFS) assert.deepEqual(Object.keys(PROFILES[d]).sort(), keys);
  assert.ok(keys.every(k => !/hp|dam|health/i.test(k)), 'ningún rasgo de IA toca vida/daño');
  assert.ok(PROFILES.easy.reaction > PROFILES.normal.reaction && PROFILES.normal.reaction > PROFILES.hard.reaction);
});

test('la IA no reacciona al instante: tarda al menos su tiempo de reacción en responder a un cambio', () => {
  for (const d of DIFFS) {
    const m = new Match({ a: 'warrior', b: 'mage' });
    const ai = new AiController(1, d, 5);
    // se avanza hasta que empiece el combate con el rival quieto
    for (let i = 0; i < 60 * 3.2; i++) m.step([{ ...emptyInput(), free: true }, ai.think(m)]);
    // el rival "salta" de sitio de golpe: la IA debe seguir apuntando al sitio viejo durante `reaction`
    const old = { x: m.fighters[0].x, y: m.fighters[0].y };
    m.fighters[0].x = 900; m.fighters[0].y = 560;
    let firstReact = -1;
    for (let i = 0; i < 60; i++) {
      const inp = ai.think(m);
      m.step([{ ...emptyInput(), free: true }, inp]);
      if (Math.hypot(inp.ax - 900, inp.ay - 560) < Math.hypot(inp.ax - old.x, inp.ay - old.y) && firstReact < 0) firstReact = i / 60;
    }
    assert.ok(firstReact >= PROFILES[d].reaction - 0.05, `${d}: reaccionó en ${firstReact}s (mín ${PROFILES[d].reaction})`);
  }
});

test('IA contra IA: todas las combinaciones de clase y dificultad terminan sin estados inválidos', () => {
  for (const a of ['warrior', 'mage'] as const) for (const b of ['warrior', 'mage'] as const) for (const d of DIFFS) {
    const o = playAi(a, d, b, d, 7);
    assert.equal(o.maxInvalid, 0, `${a}/${b}/${d}`);
    assert.notEqual(o.reason, 'none', `${a} vs ${b} (${d}) no terminó`);
    assert.ok(o.time > 3 && o.time <= 180.1);
  }
});

test('la IA nunca se sale de la arena ni queda dentro de una columna', () => {
  const m = new Match({ a: 'warrior', b: 'mage' });
  const r = new MatchRunner(m, null, [new AiController(0, 'hard', 3), new AiController(1, 'hard', 4)]);
  const F = ARENA.floor;
  for (let i = 0; i < 60 * 60 && m.state !== 'ended'; i++) {
    r.advance(1 / 60, null);
    for (const f of m.fighters) {
      assert.ok(f.x >= F.x0 + f.cls.radius - 1e-6 && f.x <= F.x1 - f.cls.radius + 1e-6 && f.y >= F.y0 + f.cls.radius - 1e-6 && f.y <= F.y1 - f.cls.radius + 1e-6);
      for (const c of ARENA.columns) assert.ok(Math.hypot(f.x - c.x, f.y - c.y) >= c.r + f.cls.radius - 1e-6);
    }
  }
});

test('la IA cumple las mismas reglas: no lanza habilidades en reutilización ni en la cuenta atrás', () => {
  const m = new Match({ a: 'mage', b: 'warrior' });
  const ais = [new AiController(0, 'hard', 1), new AiController(1, 'hard', 2)];
  const r = new MatchRunner(m, null, ais);
  let casts = 0;
  const used: Record<string, number> = {};
  for (let i = 0; i < 60 * 40 && m.state !== 'ended'; i++) {
    const ev = r.advance(1 / 60, null);
    for (const e of ev) {
      if (e.type === 'cast' || e.type === 'swing' || e.type === 'projectile') { if (m.countdownLeft > 0) assert.fail('acción en la cuenta atrás'); casts++; }
      if (e.type === 'cast' && e.slot) { const k = `${e.who}${e.slot}`; used[k] = (used[k] ?? 0) + 1; }
    }
  }
  assert.ok(casts > 5);
  for (const f of m.fighters) {
    for (const s of Object.keys(f.cd) as (keyof typeof f.cd)[]) assert.ok(f.cd[s] >= 0);
  }
  // la ultimate (cd 40, inicial 14) no puede haberse usado más de 1 vez en 40 s
  assert.ok((used['0ult'] ?? 0) <= 1 && (used['1ult'] ?? 0) <= 1);
});

test('dificultad: Difícil vence a Fácil con claridad (misma clase, mismas estadísticas)', () => {
  for (const c of ['warrior', 'mage'] as const) {
    let hardWins = 0, easyWins = 0;
    for (let s = 1; s <= 8; s++) {
      const o = playAi(c, 'hard', c, 'easy', s);
      if (o.winner === 0) hardWins++; else if (o.winner === 1) easyWins++;
      const o2 = playAi(c, 'easy', c, 'hard', s + 100);
      if (o2.winner === 1) hardWins++; else if (o2.winner === 0) easyWins++;
    }
    assert.ok(hardWins >= easyWins + 6, `${c}: difícil ${hardWins} vs fácil ${easyWins}`);
  }
});

test('el Mago de la IA usa su teletransporte sólo hacia lugares válidos', () => {
  let blinks = 0;
  for (let s = 1; s <= 6; s++) {
    const m = new Match({ a: 'warrior', b: 'mage' });
    const r = new MatchRunner(m, null, [new AiController(0, 'hard', s), new AiController(1, 'hard', s + 50)]);
    for (let i = 0; i < 60 * 60 && m.state !== 'ended'; i++) {
      for (const e of r.advance(1 / 60, null)) {
        if (e.type === 'blink') {
          blinks++;
          assert.ok(e.x2! >= ARENA.floor.x0 && e.x2! <= ARENA.floor.x1 && e.y2! >= ARENA.floor.y0 && e.y2! <= ARENA.floor.y1);
          for (const c of ARENA.columns) assert.ok(Math.hypot(e.x2! - c.x, e.y2! - c.y) >= c.r + 20);
        }
      }
    }
  }
  assert.ok(blinks > 0, 'la IA nunca usó el teletransporte');
});
