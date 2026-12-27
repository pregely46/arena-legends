import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DedupeWindow, GESTURE_ANIM, ReactionGate, VoicePool, gestureCurve, mulberry32, nextVariant, reactionEligible, type Variant } from '../src/game/pilotCore';
import { Match, emptyInput } from '../src/sim/match';
import { MatchRunner } from '../src/sim/runner';
import { AiController } from '../src/sim/ai';

test('nextVariant nunca repite la anterior y llega a las tres', () => {
  const r = mulberry32(1); let last: Variant | -1 = -1; const seen = new Set<number>(); let prev = -2;
  for (let i = 0; i < 400; i++) { const v = nextVariant(last, r()); assert.notEqual(v, prev); seen.add(v); prev = v; last = v; }
  assert.equal(seen.size, 3);
  for (const rr of [0, 0.49, 0.5, 0.999]) for (const l of [0, 1, 2] as Variant[]) assert.notEqual(nextVariant(l, rr), l);
});

test('las tres variantes usan animaciones distintas del atlas (A = la base)', () => {
  for (const c of ['warrior', 'archer'] as const) { assert.equal(GESTURE_ANIM[c][0], 'basic'); assert.equal(new Set(GESTURE_ANIM[c]).size, 3); }
});

test('la curva del gesto empieza y termina en cero y las variantes difieren', () => {
  for (const c of ['warrior', 'archer'] as const) for (const v of [0, 1, 2] as Variant[]) {
    for (const t of [0, 1]) { const g = gestureCurve(c, v, t); assert.ok(Math.abs(g.lunge) < 1e-9 && Math.abs(g.lift) < 1e-9 && Math.abs(g.tilt) < 1e-9 && Math.abs(g.stretch) < 1e-9, `${c}${v}@${t}`); }
    for (let t = 0; t <= 1; t += 0.05) { const g = gestureCurve(c, v, t); assert.ok(Math.abs(g.lunge) <= 10 && Math.abs(g.lift) <= 8 && Math.abs(g.tilt) <= 0.12, 'acotada: no deforma ni desplaza de más'); }
    const sig = (vv: Variant): string => [0.2, 0.4, 0.6].map(t => JSON.stringify(gestureCurve(c, vv, t))).join('|');
    assert.notEqual(sig(v), sig(((v + 1) % 3) as Variant));
  }
});

test('reacciones: 20 % de los golpes válidos y 1,5 s mínimo por luchador', () => {
  const g = new ReactionGate(0.2, 1.5);
  assert.equal(g.try(0, 10, 0.5), false, 'r ≥ p no suena');
  assert.equal(g.try(0, 10, 0.1), true);
  assert.equal(g.try(0, 11.4, 0.0), false, 'dentro de 1,5 s no suena aunque salga el sorteo');
  assert.equal(g.try(1, 11.4, 0.0), true, 'el otro luchador tiene su propia pausa');
  assert.equal(g.try(0, 11.5, 0.0), true);
  const r = mulberry32(5), g2 = new ReactionGate(); let n = 0; const N = 20000;
  for (let i = 0; i < N; i++) if (g2.try(0, i * 10, r())) n++;       // golpes muy espaciados: sólo manda la probabilidad
  assert.ok(Math.abs(n / N - 0.2) < 0.012, `proporción ${n / N}`);
});

test('qué golpes pueden provocar una reacción', () => {
  assert.equal(reactionEligible({ type: 'hit', amount: 20 }), true);
  assert.equal(reactionEligible({ type: 'hit', amount: 0 }), false, 'bloqueado del todo');
  assert.equal(reactionEligible({ type: 'swing', amount: 20 }), false, 'un tajo al aire no es un golpe');
  assert.equal(reactionEligible({ type: 'damage', amount: 5, text: 'poison' }), false, 'daño periódico');
  assert.equal(reactionEligible({ type: 'hit', amount: 3, text: 'poison' }), false);
});

test('un golpe repetido no suena dos veces', () => {
  const d = new DedupeWindow(60);
  assert.equal(d.fresh('a', 1000), true); assert.equal(d.fresh('a', 1010), false); assert.equal(d.fresh('b', 1010), true); assert.equal(d.fresh('a', 1200), true);
});

test('el presupuesto de voces corta la más antigua', () => {
  const killed: number[] = []; const p = new VoicePool<number>(3, h => killed.push(h));
  for (let i = 0; i < 10; i++) p.add(i, i);
  assert.equal(p.size, 3); assert.deepEqual(killed, [0, 1, 2, 3, 4, 5, 6]);
  p.remove(8); assert.equal(p.size, 2); p.clear(); assert.equal(p.size, 0);
});

test('aislamiento: la simulación y la progresión no importan el piloto', () => {
  for (const dir of ['src/sim', 'src/meta', 'src/shop', 'server', 'src/net']) {
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!/\.(ts|tsx)$/.test(f)) continue;
      assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /pilot/i, `${dir}/${f}`);
    }
  }
});

test('la simulación es idéntica en dos corridas con las mismas entradas (el piloto no puede alterarla: no la importa)', () => {
  const run = (): string => {
    const m = new Match({ a: 'warrior', b: 'archer', mode: 'duel', arena: 'coliseum' });
    const r = new MatchRunner(m, 0, [null, new AiController(1, 'normal', 1234)]);
    const out: string[] = [];
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 50 === 5) r.press(0, 'basic');
      for (const e of r.advance(1 / 60, emptyInput())) out.push(`${i}:${e.type}:${e.who ?? ''}:${e.slot ?? ''}:${e.amount ?? ''}`);
    }
    assert.ok(out.length > 20);
    return out.join('\n');
  };
  assert.equal(run(), run());
});
