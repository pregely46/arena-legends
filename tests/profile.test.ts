import test from 'node:test';
import assert from 'node:assert/strict';
import { applyResult, loadProfile, MatchInput, newProfile, nextRank, previewDelta, rankOf, ratingDelta, saveProfile, sanitizeProfile, RANKS, PROFILE_KEY, KV, expectedScore } from '../src/game/profile';

const mi = (o: Partial<MatchInput> = {}): MatchInput => ({ id: 'm' + Math.random(), ranked: true, player: 'warrior', rival: 'mage', diff: 'normal', winner: 0, time: 60, dealt: 500, taken: 300, interrupts: 1, projFired: 0, projHit: 0, meleeThrown: 10, meleeHit: 6, ...o });
const mem = (): KV & { d: Record<string, string> } => { const d: Record<string, string> = {}; return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

test('rangos: umbrales exactos', () => {
  const t: [number, string][] = [[0, 'Bronce'], [999, 'Bronce'], [1000, 'Plata'], [1299, 'Plata'], [1300, 'Oro'], [1599, 'Oro'], [1600, 'Platino'], [1899, 'Platino'], [1900, 'Diamante'], [2199, 'Diamante'], [2200, 'Maestro'], [2499, 'Maestro'], [2500, 'Gladiador'], [3200, 'Gladiador']];
  for (const [r, n] of t) assert.equal(rankOf(r).name, n, String(r));
  assert.equal(nextRank(2600), null); assert.equal(nextRank(1000)!.name, 'Oro');
});
test('inicio en 1000 y primera victoria/derrota normal', () => {
  const p = newProfile(); assert.equal(p.rating, 1000);
  assert.ok(ratingDelta(1000, 'normal', 'W') > 0); assert.ok(ratingDelta(1000, 'normal', 'L') < 0);
  assert.ok(ratingDelta(1000, 'hard', 'W') > ratingDelta(1000, 'easy', 'W'));
  assert.ok(Math.abs(ratingDelta(1000, 'hard', 'L')) < Math.abs(ratingDelta(1000, 'easy', 'L')));
});
test('farmear la IA fácil no llega a rangos altos; difícil sí es la única vía a Gladiador', () => {
  const cap = (diff: 'easy' | 'normal' | 'hard'): number => { const p = newProfile(); for (let i = 0; i < 3000; i++) applyResult(p, mi({ diff, id: 'f' + i })); return p.rating; };
  const e = cap('easy'), n = cap('normal'), h = cap('hard');
  assert.ok(rankOf(e).min < 1600, `fácil ${e}`); assert.equal(rankOf(e).name, 'Oro');
  assert.ok(n < 2200 && rankOf(n).name === 'Diamante', `normal ${n}`);
  assert.equal(rankOf(h).name, 'Gladiador');
});
test('empate vale medio punto y el rating no baja de 0', () => {
  assert.equal(ratingDelta(1400, 'normal', 'D'), 0); assert.ok(ratingDelta(1000, 'normal', 'D') > 0 && ratingDelta(1800, 'normal', 'D') < 0);
  assert.equal(ratingDelta(0, 'hard', 'L'), 0);
  const p = newProfile(); p.rating = 5; assert.ok(ratingDelta(p.rating, 'easy', 'L') >= -5);
  assert.ok(expectedScore(1000, 1000) === 0.5);
});
test('ascenso y descenso se informan', () => {
  const p = newProfile(); p.rating = 1299;
  const o = applyResult(p, mi({ diff: 'hard' }));
  assert.equal(o.promoted, true); assert.equal(o.rankAfter.name, 'Oro'); assert.ok(o.delta > 0);
  p.rating = 1305;
  const o2 = applyResult(p, mi({ diff: 'easy', winner: 1 }));
  assert.equal(o2.demoted, true); assert.equal(o2.rankAfter.name, 'Plata');
});
test('no se registra dos veces la misma partida', () => {
  const p = newProfile(); const m = mi({ id: 'x1' });
  const a = applyResult(p, m); const b = applyResult(p, m);
  assert.equal(a.duplicate, false); assert.equal(b.duplicate, true); assert.equal(b.delta, a.delta);
  assert.equal(p.played, 1); assert.equal(p.history.length, 1); assert.equal(p.wins, 1);
});
test('casual cuenta en estadísticas pero no mueve el ranking', () => {
  const p = newProfile(); applyResult(p, mi({ ranked: false }));
  assert.equal(p.rating, 1000); assert.equal(p.played, 1); assert.equal(p.rankedPlayed, 0);
});
test('rachas, mejor valoración, historial acotado', () => {
  const p = newProfile();
  for (let i = 0; i < 3; i++) applyResult(p, mi());
  assert.equal(p.streak, 3); applyResult(p, mi({ winner: 1 })); assert.equal(p.streak, -1); assert.equal(p.bestStreak, 3);
  assert.ok(p.bestRating >= p.rating);
  for (let i = 0; i < 80; i++) applyResult(p, mi());
  assert.equal(p.history.length, 30); assert.ok(p.recent.length <= 60);
});
test('guardar y cargar conserva todo; datos dañados → perfil válido', () => {
  const s = mem(); const p = newProfile(); applyResult(p, mi({ id: 'a' })); applyResult(p, mi({ id: 'b', winner: 1 }));
  assert.equal(saveProfile(s, p), true);
  const q = loadProfile(s); assert.deepEqual(q, p);
  for (const bad of ['{{{', 'null', '[]', '"x"', '{"v":2,"rating":"abc","history":[1,null,{"id":5}]}', '{"v":1}']) {
    s.d[PROFILE_KEY] = bad; const z = loadProfile(s);
    assert.equal(z.v, 2); assert.ok(Number.isFinite(z.rating) && z.rating >= 0); assert.ok(Array.isArray(z.history));
  }
  assert.equal(loadProfile(null).rating, 1000);
});
test('valores fuera de rango o con tipos erróneos se corrigen', () => {
  const z = sanitizeProfile({ v: 2, rating: 1e12, played: -5, wins: 'x', byClass: { warrior: { played: 'q' } }, history: [{ id: 'z', player: 'warrior', rival: 'mage', diff: 'hard', result: 'W' }, { id: 'q', player: 'orc', rival: 'mage', diff: 'hard', result: 'W' }] });
  assert.ok(z.rating <= 5000); assert.equal(z.played, 0); assert.equal(z.wins, 0); assert.equal(z.byClass.warrior.played, 0); assert.equal(z.history.length, 1);
});
test('migra estadísticas v0.1 sin ranking', () => {
  const s = mem(); s.d['arenaLegends.stats.v1'] = JSON.stringify({ played: 7, wins: 4, losses: 2, draws: 1, damageDealt: 900, byClass: { warrior: { played: 7, wins: 4, losses: 2, draws: 1, damage: 900 } } });
  const p = loadProfile(s); assert.equal(p.played, 7); assert.equal(p.rating, 1000); assert.equal(p.byClass.warrior.wins, 4);
});
test('vista previa de puntos coherente con el cálculo', () => {
  const [w, l] = previewDelta(1000, 'normal'); assert.equal(w, ratingDelta(1000, 'normal', 'W')); assert.equal(l, ratingDelta(1000, 'normal', 'L'));
  assert.equal(RANKS.length, 7);
});

// ------------------------------------------------------------------ abandono de clasificatorias (v0.3)
import { abandonCost, abandonInput, clearPending, loadPending, resolvePending, sanitizePending, savePending, PENDING_KEY } from '../src/game/profile';

const fakeKV = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
};
const pend = { id: 'abc', player: 'warrior' as const, rival: 'mage' as const, diff: 'normal' as const, startedAt: 1_000_000 };

test('abandonar una clasificatoria cuenta como derrota y resta puntos', () => {
  const p = newProfile();
  const o = applyResult(p, abandonInput(pend, 20));
  assert.equal(o.result, 'L');
  assert.ok(o.delta < 0, 'resta puntos');
  assert.equal(p.rankedLosses, 1); assert.equal(p.losses, 1); assert.equal(p.wins, 0);
  assert.equal(p.history[0].abandoned, true);
  assert.equal(o.delta, abandonCost(1000, 'normal'));
});
test('abandono: aunque se indique ganador 0, sigue siendo derrota', () => {
  const p = newProfile();
  const o = applyResult(p, { ...abandonInput(pend, 5), winner: 0 });
  assert.equal(o.result, 'L');
});
test('el abandono no se registra dos veces (mismo id) ni tras un resultado normal', () => {
  const p = newProfile();
  applyResult(p, abandonInput(pend, 5));
  const r1 = p.rating;
  const o2 = applyResult(p, abandonInput(pend, 5));
  assert.equal(o2.duplicate, true); assert.equal(p.rating, r1); assert.equal(p.played, 1);
  const q = newProfile();
  applyResult(q, { ...abandonInput(pend, 60), abandoned: false, winner: 0 });
  const rq = q.rating;
  assert.equal(applyResult(q, abandonInput(pend, 61)).duplicate, true); assert.equal(q.rating, rq);
});
test('abandonar nunca baja la valoración de 0', () => {
  const p = newProfile(); p.rating = 3;
  applyResult(p, abandonInput(pend, 1));
  assert.ok(p.rating >= 0);
});
test('partida pendiente: guardar, leer, validar y borrar', () => {
  const kv = fakeKV();
  assert.equal(loadPending(kv), null);
  savePending(kv, pend);
  assert.deepEqual(loadPending(kv), pend);
  clearPending(kv);
  assert.equal(loadPending(kv), null);
  kv.m.set(PENDING_KEY, '{"id":5,"player":"x"}');
  assert.equal(loadPending(kv), null, 'datos dañados se ignoran');
  assert.equal(sanitizePending('hola'), null);
  assert.equal(sanitizePending({ ...pend, diff: 'imposible' }), null);
});
test('cerrar o recargar en plena clasificatoria: al volver cuenta como derrota, una sola vez', () => {
  const kv = fakeKV(); const p = newProfile();
  savePending(kv, pend);
  const o = resolvePending(kv, p, 1_000_000 + 33_000)!;
  assert.ok(o && o.result === 'L' && o.delta < 0);
  assert.equal(p.rankedLosses, 1);
  assert.equal(p.history[0].time, 33);
  assert.equal(resolvePending(kv, p), null, 'ya no hay pendiente');
  assert.equal(p.played, 1);
});
test('si la partida ya se había registrado, el pendiente sobrante no penaliza otra vez', () => {
  const kv = fakeKV(); const p = newProfile();
  applyResult(p, { ...abandonInput(pend, 40), abandoned: false, winner: 0 });
  const r = p.rating;
  savePending(kv, pend);   // quedó sin borrar por un cierre justo después de registrar
  assert.equal(resolvePending(kv, p), null);
  assert.equal(p.rating, r); assert.equal(p.played, 1);
});
test('reiniciar no es una vía de escape: una clasificatoria nueva tiene otro id y la anterior sigue pendiente hasta resolverse', () => {
  const kv = fakeKV(); const p = newProfile();
  savePending(kv, pend);                                  // empezó la partida 'abc'
  const o = resolvePending(kv, p)!;                       // se la abandona (reinicio/cierre)
  assert.equal(o.result, 'L');
  savePending(kv, { ...pend, id: 'def' });                // la "nueva" partida
  assert.equal(p.rankedLosses, 1);
});
test('el perfil conserva la marca de abandono al guardarse y cargarse', () => {
  const p = newProfile(); applyResult(p, abandonInput(pend, 9));
  const back = sanitizeProfile(JSON.parse(JSON.stringify(p)));
  assert.equal(back.history[0].abandoned, true);
});
